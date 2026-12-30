#!/usr/bin/env python3
"""工业级 2D 游戏资产自动化后处理管线。

仅依赖 Python 3.11 标准库 + Pillow + NumPy，无需 OpenCV / SciPy。
支持：
  - 白底/暖米白底单体资产去背（prop / npc / hamster / hamster-wheel）
  - 右下角固定“AI生成”水印双保险安全清除 + 孤立噪点连通域过滤
  - 外边界泛洪保护主体内部白色区域（白袍、白墙、白肚皮、眼睛高光）
  - 局部前景色外推 + 抗锯齿 Alpha 投影 + 正则化反向颜色去混合（零白边毛刺）
  - 紧致裁剪（Auto-Trim + 可配安全边距）与高分 PNG / WebP 输出
  - 横版场景底图裁角标 + 等比 Lanczos 精调输出（scene-bg）
  - QA 双底对比拼图（棋盘格 + 盛唐夜空深蓝紫底 #251d2e）
"""

from __future__ import annotations

import argparse
import io
import math
import os
import sys
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import numpy as np
from PIL import Image, ImageDraw, ImageFont


# 盛唐夜空 QA 对比底色
TANG_NIGHT_BG = (37, 29, 46)  # #251d2e

# 固定右下角服务端角标经验归一化区间（实测 1024x1024 位于 x:[0.833..0.971], y:[0.943..0.976]）
EXACT_WM_X0 = 0.828
EXACT_WM_X1 = 0.988
EXACT_WM_Y0 = 0.938
EXACT_WM_Y1 = 0.988

# 广义右下角水印警戒区（策略 ①：该区域内不与主连通域连通的孤立前景直接置透明）
WARN_WM_X0 = 0.72
WARN_WM_Y0 = 0.90


@dataclass
class ComponentInfo:
    """连通域基础统计信息。"""

    label: int
    area: int
    bbox: tuple[int, int, int, int]  # (x0, y0, x1, y1)，闭区间
    centroid: tuple[float, float]  # (cx, cy)


@dataclass
class ProcessResult:
    """单个资产处理结果与 QA 元数据。"""

    src_path: Path
    mode: str
    src_size: tuple[int, int]
    out_size: tuple[int, int]
    outputs: dict[str, Path]
    qa_image: Image.Image | None
    stats: dict[str, Any]


# ---------------------------------------------------------------------------
# 纯 NumPy / Scanline 形态学与连通域算子（零 SciPy / OpenCV 依赖）
# ---------------------------------------------------------------------------


def binary_dilate(mask: np.ndarray, radius: int = 1, connectivity: int = 8) -> np.ndarray:
    """纯 NumPy 二值膨胀。"""
    if radius <= 0:
        return mask.copy()
    h, w = mask.shape
    out = mask.copy()
    for _ in range(radius):
        p = np.pad(out, 1, mode="constant", constant_values=False)
        if connectivity == 8:
            out = (
                p[:-2, :-2]
                | p[:-2, 1:-1]
                | p[:-2, 2:]
                | p[1:-1, :-2]
                | p[1:-1, 1:-1]
                | p[1:-1, 2:]
                | p[2:, :-2]
                | p[2:, 1:-1]
                | p[2:, 2:]
            )
        else:
            out = p[:-2, 1:-1] | p[1:-1, :-2] | p[1:-1, 1:-1] | p[1:-1, 2:] | p[2:, 1:-1]
    if out.shape != (h, w):
        raise RuntimeError("binary_dilate shape mismatch")
    return out


def binary_erode(mask: np.ndarray, radius: int = 1, connectivity: int = 8) -> np.ndarray:
    """纯 NumPy 二值腐蚀（边界外视作 False）。"""
    if radius <= 0:
        return mask.copy()
    out = mask.copy()
    for _ in range(radius):
        p = np.pad(out, 1, mode="constant", constant_values=False)
        if connectivity == 8:
            out = (
                p[:-2, :-2]
                & p[:-2, 1:-1]
                & p[:-2, 2:]
                & p[1:-1, :-2]
                & p[1:-1, 1:-1]
                & p[1:-1, 2:]
                & p[2:, :-2]
                & p[2:, 1:-1]
                & p[2:, 2:]
            )
        else:
            out = p[:-2, 1:-1] & p[1:-1, :-2] & p[1:-1, 1:-1] & p[1:-1, 2:] & p[2:, 1:-1]
    return out


def flood_fill_from_seeds(
    cand_mask: np.ndarray,
    seed_mask: np.ndarray,
    connectivity: int = 4,
) -> np.ndarray:
    """扫描线（Scanline Span）种子泛洪，返回从 seed_mask 出发在 cand_mask 内连通的布尔掩码。

    严格受 cand_mask 边界约束，保证主体内部封闭的白色区域（白袍、白墙、白肚皮、高光）绝不被穿透。
    """
    h, w = cand_mask.shape
    visited = np.zeros((h, w), dtype=bool)
    if h == 0 or w == 0:
        return visited

    valid_seeds = seed_mask & cand_mask
    if not valid_seeds.any():
        return visited

    stack: list[tuple[int, int]] = []
    sy, sx = np.where(valid_seeds)
    for y, x in zip(sy.tolist(), sx.tolist()):
        if not visited[y, x]:
            visited[y, x] = True
            stack.append((y, x))

    diag = connectivity == 8
    while stack:
        y, x = stack.pop()
        lx = x
        while lx > 0 and cand_mask[y, lx - 1] and not visited[y, lx - 1]:
            lx -= 1
            visited[y, lx] = True
        rx = x
        while rx + 1 < w and cand_mask[y, rx + 1] and not visited[y, rx + 1]:
            rx += 1
            visited[y, rx] = True

        span_l = max(0, lx - (1 if diag else 0))
        span_r = min(w - 1, rx + (1 if diag else 0))

        for ny in (y - 1, y + 1):
            if 0 <= ny < h:
                row_cand = cand_mask[ny]
                row_vis = visited[ny]
                nx = span_l
                while nx <= span_r:
                    if row_cand[nx] and not row_vis[nx]:
                        row_vis[nx] = True
                        stack.append((ny, nx))
                        # 跳过本段连续未访问候选像素（不提前置 visited），待该段出栈时统一横向展开
                        nx += 1
                        while nx <= span_r and row_cand[nx] and not row_vis[nx]:
                            nx += 1
                    else:
                        nx += 1

    return visited


def flood_fill_from_border(cand_mask: np.ndarray, connectivity: int = 4) -> np.ndarray:
    """扫描线（Scanline Span）边界泛洪，返回连通到画布四边的布尔掩码。"""
    h, w = cand_mask.shape
    border_seeds = np.zeros((h, w), dtype=bool)
    if h > 0 and w > 0:
        border_seeds[0, :] = True
        border_seeds[-1, :] = True
        border_seeds[:, 0] = True
        border_seeds[:, -1] = True
    return flood_fill_from_seeds(cand_mask, border_seeds, connectivity=connectivity)


def label_connected_components(
    mask: np.ndarray, connectivity: int = 8
) -> tuple[np.ndarray, list[ComponentInfo]]:
    """基于行游程（Run-Length）+ Union-Find 的快速连通域标记。

    在 1024x1024 图像上通常仅需 20~50ms，返回 (labels[H,W] int32, 按 area 降序排列的 ComponentInfo 列表)。
    """
    h, w = mask.shape
    labels = np.zeros((h, w), dtype=np.int32)
    if not mask.any():
        return labels, []

    diag = connectivity == 8
    # parent / stats 按 1-based 临时标签存储
    parent: list[int] = [0]
    area: list[int] = [0]
    xmin: list[int] = [0]
    ymin: list[int] = [0]
    xmax: list[int] = [0]
    ymax: list[int] = [0]
    sum_x: list[float] = [0.0]
    sum_y: list[float] = [0.0]

    def find(a: int) -> int:
        root = a
        while parent[root] != root:
            root = parent[root]
        while parent[a] != root:
            nxt = parent[a]
            parent[a] = root
            a = nxt
        return root

    def union(a: int, b: int) -> int:
        ra = find(a)
        rb = find(b)
        if ra == rb:
            return ra
        # 小树挂大树
        if area[ra] < area[rb]:
            ra, rb = rb, ra
        parent[rb] = ra
        area[ra] += area[rb]
        sum_x[ra] += sum_x[rb]
        sum_y[ra] += sum_y[rb]
        if xmin[rb] < xmin[ra]:
            xmin[ra] = xmin[rb]
        if ymin[rb] < ymin[ra]:
            ymin[ra] = ymin[rb]
        if xmax[rb] > xmax[ra]:
            xmax[ra] = xmax[rb]
        if ymax[rb] > ymax[ra]:
            ymax[ra] = ymax[rb]
        return ra

    def new_label(y: int, x0: int, x1: int) -> int:
        lbl = len(parent)
        length = x1 - x0 + 1
        parent.append(lbl)
        area.append(length)
        xmin.append(x0)
        ymin.append(y)
        xmax.append(x1)
        ymax.append(y)
        # 等差求和：sum(x0..x1) = length * (x0 + x1) / 2
        sum_x.append(length * (x0 + x1) * 0.5)
        sum_y.append(length * float(y))
        return lbl

    prev_runs: list[tuple[int, int, int]] = []  # (x0, x1, label)
    # 暂存每行游程及其临时标签，第二遍直接按根标签回填
    all_row_runs: list[list[tuple[int, int, int]]] = []

    # 找出所有包含前景像素的行
    row_has_fg = np.flatnonzero(mask.any(axis=1))
    prev_y = -2
    run_idx = 0

    for y in row_has_fg:
        y_int = int(y)
        row = mask[y_int]
        # 提取本行全部连续 True 游程（利用 diff 向量化定位起止点）
        padded = np.empty(w + 2, dtype=np.int8)
        padded[0] = 0
        padded[1:-1] = row
        padded[-1] = 0
        diff = np.diff(padded)
        starts = np.flatnonzero(diff == 1)
        ends = np.flatnonzero(diff == -1) - 1

        cur_runs: list[tuple[int, int, int]] = []
        cur_row_records: list[tuple[int, int, int]] = []

        if y_int == prev_y + 1 and prev_runs:
            p_idx = 0
            p_len = len(prev_runs)
            for s, e in zip(starts.tolist(), ends.tolist()):
                # 推进前一行游程指针直到可能重叠的位置
                while p_idx < p_len and prev_runs[p_idx][1] + (1 if diag else 0) < s:
                    p_idx += 1
                j = p_idx
                cur_lbl = 0
                while j < p_len and prev_runs[j][0] - (1 if diag else 0) <= e:
                    plbl = prev_runs[j][2]
                    if cur_lbl == 0:
                        cur_lbl = new_label(y_int, s, e)
                        cur_lbl = union(plbl, cur_lbl)
                    else:
                        cur_lbl = union(cur_lbl, plbl)
                    j += 1
                if cur_lbl == 0:
                    cur_lbl = new_label(y_int, s, e)
                cur_runs.append((s, e, cur_lbl))
                cur_row_records.append((s, e, cur_lbl))
        else:
            for s, e in zip(starts.tolist(), ends.tolist()):
                cur_lbl = new_label(y_int, s, e)
                cur_runs.append((s, e, cur_lbl))
                cur_row_records.append((s, e, cur_lbl))

        all_row_runs.append(cur_row_records)
        prev_runs = cur_runs
        prev_y = y_int

    # 将临时根标签重映射为连续的 1..K（按面积降序排序，主连通域固定为 1）
    root_map: dict[int, int] = {}
    roots_info: list[tuple[int, int, tuple[int, int, int, int], tuple[float, float]]] = []
    for lbl in range(1, len(parent)):
        if parent[lbl] == lbl:
            a = area[lbl]
            if a > 0:
                roots_info.append(
                    (
                        lbl,
                        a,
                        (xmin[lbl], ymin[lbl], xmax[lbl], ymax[lbl]),
                        (sum_x[lbl] / a, sum_y[lbl] / a),
                    )
                )

    roots_info.sort(key=lambda t: -t[1])
    for new_id, (root_lbl, _, _, _) in enumerate(roots_info, start=1):
        root_map[root_lbl] = new_id

    # 回填 labels 矩阵
    for y_int, records in zip(row_has_fg.tolist(), all_row_runs):
        row_lbl = labels[y_int]
        for s, e, tmp_lbl in records:
            row_lbl[s : e + 1] = root_map[find(tmp_lbl)]

    comps = [
        ComponentInfo(
            label=new_id,
            area=a,
            bbox=bb,
           centroid=cent,
        )
        for new_id, (_, a, bb, cent) in enumerate(roots_info, start=1)
    ]
    return labels, comps


# ---------------------------------------------------------------------------
# 背景采样、水印抑制、阴影清理与连通域筛选
# ---------------------------------------------------------------------------


def estimate_background_color(rgb: np.ndarray) -> tuple[np.ndarray, float]:
    """自动采样四角与外框边缘像素估算背景色及背景噪声基准。"""
    h, w, _ = rgb.shape
    cs = max(8, min(16, h // 32, w // 32))
    # 采样四角以及上下左右四条外边 1px 细边（优先四角，防止某条边紧贴前景拉偏）
    corners = np.concatenate(
        [
            rgb[:cs, :cs].reshape(-1, 3),
            rgb[:cs, -cs:].reshape(-1, 3),
            rgb[-cs:, :cs].reshape(-1, 3),
            rgb[-cs:, -cs:].reshape(-1, 3),
        ],
        axis=0,
    )
    bg_rgb = np.median(corners, axis=0).astype(np.float32)

    # 仅保留与四角中位数接近的外边像素以估算背景噪声分布
    border = np.concatenate([rgb[0, :], rgb[-1, :], rgb[:, 0], rgb[:, -1]], axis=0)
    d_border = np.linalg.norm(border - bg_rgb, axis=1)
    clean_border = border[d_border < 25.0]
    if len(clean_border) >= 20:
        bg_noise = float(np.percentile(np.linalg.norm(clean_border - bg_rgb, axis=1), 99))
    else:
        bg_noise = float(np.percentile(np.linalg.norm(corners - bg_rgb, axis=1), 99))
    return bg_rgb, bg_noise


def suppress_corner_watermark(rgb: np.ndarray, bg_rgb: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """精确抑制右下角服务端固定“AI生成”角标，避免其通过 1px 抗锯齿或阴影粘连到主连通域。

    原理：
      服务端角标为半透明白色文字+六边形图标，无论叠在纯白、暖米白还是浅灰阴影上，
      其核心像素均呈现低饱和度、高亮度（高于背景或接近纯白），不会命中深黑轮胎、绿草丛等实体前景。
    """
    h, w, _ = rgb.shape
    out = rgb.copy()

    x0 = int(round(w * EXACT_WM_X0))
    x1 = int(round(w * EXACT_WM_X1))
    y0 = int(round(h * EXACT_WM_Y0))
    y1 = int(round(h * EXACT_WM_Y1))

    roi = out[y0:y1, x0:x1]
    lum = roi.mean(axis=2)
    sat = roi.max(axis=2) - roi.min(axis=2)
    bg_lum = float(bg_rgb.mean())

    # 判定角标区内属于“半透明白色水印”的像素：
    # 1) 亮度接近或高于背景（例如暖米白底上纯白字比背景更白）
    # 2) 叠加在灰色阴影上的白色字（亮度 >= 165 且低饱和度 <= 40）
    brighter_than_bg = (roi[:, :, 0] >= bg_rgb[0] - 12) & (roi[:, :, 1] >= bg_rgb[1] - 12) & (roi[:, :, 2] >= bg_rgb[2] - 12)
    white_over_shadow = (lum >= max(165.0, bg_lum - 60.0)) & (sat <= 38.0)
    wm_pixels = (brighter_than_bg & (lum >= bg_lum - 8.0) & (sat <= 35.0)) | white_over_shadow

    # 将角标像素小半径膨胀 1px，连同水印抗锯齿外圈一并置回背景色，彻底断绝与主连通域粘连
    wm_dilated = binary_dilate(wm_pixels, radius=1, connectivity=8)
    # 保护极暗实体像素（如车轮深黑橡胶 lum < 105）不被膨胀侵蚀
    dark_solid = (lum < 105.0) | (sat > 45.0)
    wm_clean = wm_pixels | (wm_dilated & (~dark_solid))

    roi[wm_clean] = bg_rgb
    out[y0:y1, x0:x1] = roi

    full_wm_mask = np.zeros((h, w), dtype=bool)
    full_wm_mask[y0:y1, x0:x1] = wm_clean
    return out, full_wm_mask


def build_bottom_shadow_mask(
    rgb: np.ndarray,
    bg_rgb: np.ndarray,
    dist: np.ndarray,
    ext_bg_core: np.ndarray,
    core_bg_thresh: float,
    mode: str = "npc",
) -> np.ndarray:
    """识别角色/载具底部外围无描边包裹的淡灰/淡褐/土黄地面水彩投影（含两轮间底边封闭三角投影）。

    约束保护：
      - 仅作用于图像底部区域（y >= 0.85 * H）
      - 仅作用于实体轮廓描边外部（outside_solid），绝不穿透描边伤及白袍、白肚皮、鞋底、轮胎、建筑石阶
      - npc 模式采用保守实心描边阈值 + 闭运算（不腐蚀），严格保护人物白袍褶皱；
        hamster / hamster-wheel 模式区分纯黑橡胶胎（lum < 44）与浓灰贴地阴影（lum >= 46, sat < 35），
        并允许从画布底边非纯黑投影种子向内泛洪，彻底打通“左右轮胎 + 底边阴影”围成的死胡同。
    """
    h, w, _ = rgb.shape
    lum = rgb.mean(axis=2)
    sat = rgb.max(axis=2) - rgb.min(axis=2)

    if mode in ("hamster", "hamster-wheel"):
        # 黑色橡胶轮胎与深黑轮廓描边极暗（lum < 44，dist > 340）或鲜明彩色（sat > 105）
        # 轮下最深的浓灰水彩投影约 lum ~55-80、dist ~260-315 且低饱和度（sat < 30），
        # 因此高对比阈值设为 dist > 335，确保浓灰投影不会误筑墙阻断底边泛洪
        solid = (lum < 44.0) | (sat > 105.0) | (dist > 335.0)
        solid_closed = binary_erode(binary_dilate(solid, radius=2, connectivity=8), radius=2, connectivity=8)
        passable = (~solid_closed) & ((lum >= 46.0) | ext_bg_core)
    else:
        # npc 模式保守保护白袍与细描边褶皱（绝不做开运算腐蚀）
        solid = (lum < 110.0) | (sat > 42.0) | (dist > 195.0)
        solid_closed = binary_erode(binary_dilate(solid, radius=3, connectivity=8), radius=3, connectivity=8)
        passable = (~solid_closed) & ((lum >= 98.0) | ext_bg_core)

    # 种子点：画布四边背景 + 画布四边上所有可穿透的浅色/投影边界（打通轮胎与底边夹住的阴影死胡同）
    seeds = ext_bg_core.copy()
    seeds[0, :] |= passable[0, :]
    seeds[-1, :] |= passable[-1, :]
    seeds[:, 0] |= passable[:, 0]
    seeds[:, -1] |= passable[:, -1]

    outside_solid = flood_fill_from_seeds(passable, seeds, connectivity=4)

    y_bottom_start = int(round(h * 0.85))
    bottom_slice = slice(y_bottom_start, h)

    if mode in ("hamster", "hamster-wheel"):
        # 清除底部无描边中浅灰/浓灰地面投影及后轮旁低对比度淡土黄扬尘水彩，绝不碰纯黑轮胎（lum < 46）
        is_shadow_tone = (
            outside_solid[bottom_slice]
            & (~ext_bg_core[bottom_slice])
            & (lum[bottom_slice] >= 46.0)
            & (
                (sat[bottom_slice] <= 68.0)
                | ((sat[bottom_slice] <= 118.0) & (lum[bottom_slice] >= 110.0) & (dist[bottom_slice] <= 245.0))
            )
        )
    else:
        is_shadow_tone = (
            outside_solid[bottom_slice]
            & (~ext_bg_core[bottom_slice])
            & (lum[bottom_slice] >= 98.0)
            & (sat[bottom_slice] <= 54.0)
        )

    shadow_cand = np.zeros((h, w), dtype=bool)
    shadow_cand[bottom_slice] = is_shadow_tone
    if not shadow_cand.any():
        return shadow_cand

    # 膨胀 1px 清除阴影毛边，同时严格不侵蚀深色实心主体
    shadow_dilated = binary_dilate(shadow_cand, radius=1, connectivity=8) & outside_solid
    if mode in ("hamster", "hamster-wheel"):
        shadow_final = shadow_cand | (shadow_dilated & (lum >= 46.0) & (sat <= 115.0))
    else:
        shadow_final = shadow_cand | (shadow_dilated & (lum >= 92.0) & (sat <= 48.0))
    return shadow_final


def find_enclosed_wheel_holes(
    rgb: np.ndarray,
    dist: np.ndarray,
    ext_bg_core: np.ndarray,
    core_bg_thresh: float,
) -> np.ndarray:
    """仅在 hamster / hamster-wheel 模式下，安全找出车轮辐条与车架下半部的封闭纯背景孔洞。

    严格限定在 y >= 0.73 * H 且色距 <= core_bg_thresh、面积 >= 90px 的内部纯背景洞，
    绝不触及上方仓鼠白肚皮、白脸颊、眼睛高光、车灯等任何实体白色区域。
    """
    h, w, _ = rgb.shape
    y_start = int(round(h * 0.73))
    cand = (dist <= core_bg_thresh) & (~ext_bg_core)
    cand[:y_start, :] = False
    if not cand.any():
        return np.zeros((h, w), dtype=bool)

    labels, comps = label_connected_components(cand, connectivity=4)
    holes_mask = np.zeros((h, w), dtype=bool)
    if not comps:
        return holes_mask

    lum = rgb.mean(axis=2)
    dark_struct = lum < 145.0

    for c in comps:
        if c.area < 90:
            continue
        x0, y0, x1, y1 = c.bbox
        # 校验孔洞外沿紧邻暗色轮胎/辐条/车架（避免误伤独立亮色部件）
        rx0 = max(0, x0 - 3)
        ry0 = max(y_start, y0 - 3)
        rx1 = min(w - 1, x1 + 3)
        ry1 = min(h - 1, y1 + 3)
        if dark_struct[ry0 : ry1 + 1, rx0 : rx1 + 1].mean() >= 0.12:
            holes_mask |= labels == c.label

    return holes_mask


def find_enclosed_bg_holes(
    rgb: np.ndarray,
    bg_rgb: np.ndarray,
    dist: np.ndarray,
    ext_bg_core: np.ndarray,
    thresh: float,
    enabled: bool = True,
) -> np.ndarray:
    """透明化建筑门洞、彩帛环内、肢体/兵器间隙等被轮廓完全围合的纯背景封闭孔洞。

    防误挖保护：
      真正的背景孔洞内部色值高度均匀（接近 bg_rgb 且色度标准差很低），且边界紧贴深色墨线描边；
      人物白袍、建筑白墙等内部浅色区域通常带有暖调/阴影笔触、标准差较高或色距偏离纯背景，因此不被误挖。
    """
    if not enabled:
        return np.zeros(rgb.shape[:2], dtype=bool)
    h, w, _ = rgb.shape
    cand = (dist <= max(thresh, 16.0)) & (~ext_bg_core)
    if not cand.any():
        return np.zeros((h, w), dtype=bool)

    labels, comps = label_connected_components(cand, connectivity=4)
    holes_mask = np.zeros((h, w), dtype=bool)
    if not comps:
        return holes_mask

    lum = rgb.mean(axis=2)
    dark_ink = lum < 130.0

    for c in comps:
        if c.area < 120:
            continue
        x0, y0, x1, y1 = c.bbox
        comp_mask = labels == c.label
        comp_rgb = rgb[comp_mask]
        # 真正的背景洞极度平坦均匀且贴近纯背景色（白度接近 bg_rgb 且无明显暖黄/青灰笔触）
        mean_dist = float(np.linalg.norm(comp_rgb.mean(axis=0) - bg_rgb))
        std_rgb = float(comp_rgb.std())
        if mean_dist > thresh + 2.0 or std_rgb > 8.5:
            continue

        # 检查孔洞外沿 3px 邻域是否有足够数量的实体描边像素（按绝对像素数而非 bbox 面积比，兼容牌坊大门洞）
        rx0 = max(0, x0 - 3)
        ry0 = max(0, y0 - 3)
        rx1 = min(w - 1, x1 + 3)
        ry1 = min(h - 1, y1 + 3)
        if int(dark_ink[ry0 : ry1 + 1, rx0 : rx1 + 1].sum()) >= 80:
            holes_mask |= comp_mask

    return holes_mask


def bbox_min_distance(a: tuple[int, int, int, int], b: tuple[int, int, int, int]) -> float:
    """计算两个闭区间外接框 (x0,y0,x1,y1) 之间的最小欧氏距离。"""
    dx = max(0, max(a[0] - b[2], b[0] - a[2]))
    dy = max(0, max(a[1] - b[3], b[1] - a[3]))
    return math.hypot(dx, dy)


def component_pixel_min_distance(
    labels: np.ndarray,
    main_label: int,
    comp_bbox: tuple[int, int, int, int],
    search_margin: int = 24,
) -> float:
    """计算非主连通域外接框到主连通域像素的精确最小距离（在局部窗口内计算，极快）。"""
    h, w = labels.shape
    x0, y0, x1, y1 = comp_bbox
    rx0 = max(0, x0 - search_margin)
    ry0 = max(0, y0 - search_margin)
    rx1 = min(w - 1, x1 + search_margin)
    ry1 = min(h - 1, y1 + search_margin)

    patch = labels[ry0 : ry1 + 1, rx0 : rx1 + 1]
    my, mx = np.where(patch == main_label)
    if len(mx) == 0:
        return float(search_margin + 1)

    # 在局部窗口内取该连通域像素坐标（只取外边界采样即可，极少开销）
    oy, ox = np.where((patch > 0) & (patch != main_label))
    if len(ox) == 0:
        return 0.0
    # 坐标还原到全局并计算最小距离（分块防内存膨胀）
    ox_g = ox + rx0
    oy_g = oy + ry0
    mx_g = mx + rx0
    my_g = my + ry0

    # 限制采样步长避免极端情况大矩阵广播
    if len(ox_g) * len(mx_g) > 200_000:
        ox_g = ox_g[::2]
        oy_g = oy_g[::2]
        mx_g = mx_g[::2]
        my_g = my_g[::2]
    dx = ox_g[:, None] - mx_g[None, :]
    dy = oy_g[:, None] - my_g[None, :]
    return float(np.sqrt(np.min(dx * dx + dy * dy)))


def filter_foreground_components(
    fg_mask: np.ndarray,
    min_area_ratio: float = 0.00025,
    near_dist: float = 16.0,
    tiny_edge_dist: float = 5.0,
    connectivity: int = 8,
) -> tuple[np.ndarray, dict[str, Any]]:
    """双保险连通域过滤：清除右下角孤立水印与孤立噪点，保留主连通域及贴近主体的有效小部件。"""
    h, w = fg_mask.shape
    total_px = float(h * w)
    labels, comps = label_connected_components(fg_mask, connectivity=connectivity)

    if not comps:
        return fg_mask, {"total_components": 0, "kept_components": 0, "removed_components": 0}

    # 广义右下角警戒区判定函数
    wm_x = int(round(w * WARN_WM_X0))
    wm_y = int(round(h * WARN_WM_Y0))

    # 选主连通域：优先选不全落在右下角警戒区内的最大连通域
    main_comp = comps[0]
    for c in comps:
        x0, y0, x1, y1 = c.bbox
        if not (x0 >= wm_x and y0 >= wm_y):
            main_comp = c
            break

    main_label = main_comp.label
    min_area_px = max(16.0, total_px * min_area_ratio)
    # 贴近主连通域的微小小部件（如草尖点、灯笼流苏断节）允许较小面积
    tiny_area_px = max(8.0, total_px * 0.00004)

    keep_mask = np.zeros((h, w), dtype=bool)
    keep_mask |= labels == main_label

    kept_count = 1
    removed_wm_zone = 0
    removed_noise = 0
    kept_minor = 0

    for c in comps:
        if c.label == main_label:
            continue
        x0, y0, x1, y1 = c.bbox
        area_ratio = c.area / total_px

        # 双保险策略 ①：右下角警戒区内与主连通域不连通的孤立前景直接置透明
        in_wm_zone = (x0 >= wm_x and y0 >= wm_y)
        if in_wm_zone:
            removed_wm_zone += 1
            continue

        # 双保险策略 ②：剔除贴近画布外缘的飞溅墨点/尘点杂块（保留大部件如灯笼与紧贴草尖）
        near_canvas_edge = (x0 < int(w * 0.22)) or (x1 > int(w * 0.80)) or (y0 < int(h * 0.06))
        if near_canvas_edge and area_ratio < 0.0008:
            d_pix = component_pixel_min_distance(labels, main_label, c.bbox, search_margin=12)
            cw_c = x1 - x0 + 1
            ch_c = y1 - y0 + 1
            # 下半部边缘孤立小点或 1~6px 极扁平断裂杂丝（如甩尾石子）直接剔除
            lower_side_speck = (y0 >= int(h * 0.60)) and (
                (c.area < 500 and d_pix > 1.0) or (min(cw_c, ch_c) <= 6 and c.area < 180)
            )
            if d_pix > 4.0 or lower_side_speck:
                removed_noise += 1
                continue

        # 双保险策略 ③：按面积占比 + 距主连通域距离精准保留有效小部件（小灯笼、花丛、脚边小猫等）
        if area_ratio >= min_area_ratio:
            d_box = bbox_min_distance(main_comp.bbox, c.bbox)
            if d_box <= max(near_dist * 2.5, 40.0):
                keep_mask |= labels == c.label
                kept_count += 1
                kept_minor += 1
                continue

        if c.area >= tiny_area_px:
            d_pix = component_pixel_min_distance(labels, main_label, c.bbox, search_margin=int(near_dist) + 8)
            if d_pix <= tiny_edge_dist or (d_pix <= near_dist and c.area >= min_area_px * 0.6):
                keep_mask |= labels == c.label
                kept_count += 1
                kept_minor += 1
                continue

        removed_noise += 1

    stats = {
        "total_components": len(comps),
        "kept_components": kept_count,
        "kept_minor": kept_minor,
        "removed_wm_zone": removed_wm_zone,
        "removed_noise": removed_noise,
        "main_area": main_comp.area,
        "main_bbox": main_comp.bbox,
    }
    return keep_mask, stats


# ---------------------------------------------------------------------------
# 工业级柔边 Alpha 估计 + 局部前景外推 + 反向颜色去混合（Color Decontamination）
# ---------------------------------------------------------------------------


def soft_alpha_and_decontaminate(
    rgb: np.ndarray,
    bg_rgb: np.ndarray,
    ext_bg_core: np.ndarray,
    dist: np.ndarray,
    edge_band: int = 3,
    alpha_cutoff: float = 0.06,
) -> tuple[np.ndarray, dict[str, Any]]:
    """对紧邻外背景的边缘带执行局部前景投影 Alpha 估计与正则化反向去混合。

    保证：
      1. 主体内部（非 edge_band）的像素 100% 保持 alpha=255 与原始 RGB，绝不挖空白袍/白墙。
      2. 仅在紧邻外背景 1~edge_band px 过渡带内，由内向外传播局部真实前景色 F_hat，
         通过线性投影求真实抗锯齿 alpha 并做 un-premultiply，彻底消除深色背景下的白边毛刺。
    """
    h, w, _ = rgb.shape

    # 1. 计算前景像素到 ext_bg_core 的逐层步距（0 = 外背景，1 = 最外抗锯齿层，2 = 次外层，...）
    step_dist = np.full((h, w), 255, dtype=np.uint8)
    cur_bg = ext_bg_core.copy()
    fg_valid = ~ext_bg_core
    for step in range(1, edge_band + 2):
        nxt_bg = binary_dilate(cur_bg, radius=1, connectivity=8)
        ring = nxt_bg & (~cur_bg) & fg_valid
        step_dist[ring] = step
        cur_bg = nxt_bg

    # 确定不透明前景像素（第 2 层及以内的实心前景 + 细线局部高对比核心）
    sure_fg = fg_valid & (step_dist >= 2)
    # 补充保护 1px 极细结构（如仓鼠胡须、灯笼细流苏）：在 3x3 邻域中 dist 局部突出且高对比度
    # 即使处于 step_dist == 1 也可作为自身或邻域参考，防止被抹断
    edge_mask = fg_valid & (step_dist == 1)
    # 实际参与柔边去白边的带宽：取 step_dist ∈ [1, edge_band]
    band_mask = fg_valid & (step_dist <= edge_band)

    # 2. 由内向外传播确定前景色 F_hat（迭代 3x3 邻域均值外推）
    fg_est = rgb.copy()
    known = sure_fg.copy()

    # 若某个像素在 step_dist == 1..edge_band 周围完全没有 sure_fg（孤立 1px 细线），
    # 先用高对比度核心点（dist > 90）兜底
    if not known.any():
        known = fg_valid & (dist > 40.0)

    for _ in range(edge_band + 3):
        unknown_band = band_mask & (~known)
        if not unknown_band.any():
            break
        p_val = np.pad(fg_est, ((1, 1), (1, 1), (0, 0)), mode="edge")
        p_k = np.pad(known.astype(np.float32), ((1, 1), (1, 1)), mode="constant", constant_values=0.0)

        # 8 邻域加权平均（正交邻居权重 1.0，对角邻居权重 0.7）
        w_sum = (
            p_k[:-2, 1:-1]
            + p_k[1:-1, :-2]
            + p_k[1:-1, 2:]
            + p_k[2:, 1:-1]
            + 0.7
            * (
                p_k[:-2, :-2]
                + p_k[:-2, 2:]
                + p_k[2:, :-2]
                + p_k[2:, 2:]
            )
        )
        c_sum = (
            p_val[:-2, 1:-1] * p_k[:-2, 1:-1, None]
            + p_val[1:-1, :-2] * p_k[1:-1, :-2, None]
            + p_val[1:-1, 2:] * p_k[1:-1, 2:, None]
            + p_val[2:, 1:-1] * p_k[2:, 1:-1, None]
            + 0.7
            * (
                p_val[:-2, :-2] * p_k[:-2, :-2, None]
                + p_val[:-2, 2:] * p_k[:-2, 2:, None]
                + p_val[2:, :-2] * p_k[2:, :-2, None]
                + p_val[2:, 2:] * p_k[2:, 2:, None]
            )
        )
        fill = unknown_band & (w_sum > 0.0)
        if not fill.any():
            break
        fg_est[fill] = c_sum[fill] / w_sum[fill, None]
        known[fill] = True

    # 2.5 针对无实心内部邻居的 1px 极细结构（如仓鼠胡须、灯笼细流苏）：
    #     在其 5x5 邻域的有效前景中取 dist 最大的脊点像素颜色作为 F_hat，彻底消除细线外圈白毛刺
    still_unknown = band_mask & (~known)
    if still_unknown.any():
        uy, ux = np.where(still_unknown)
        best_dist = dist[uy, ux].copy()
        best_col = rgb[uy, ux].copy()
        for dy in range(-2, 3):
            for dx in range(-2, 3):
                if dy == 0 and dx == 0:
                    continue
                ny = np.clip(uy + dy, 0, h - 1)
                nx = np.clip(ux + dx, 0, w - 1)
                valid_nb = fg_valid[ny, nx]
                better = valid_nb & (dist[ny, nx] > best_dist)
                if better.any():
                    best_dist[better] = dist[ny[better], nx[better]]
                    best_col[better] = rgb[ny[better], nx[better]]
        fg_est[uy, ux] = best_col
        known[uy, ux] = True

    # 3. 在 band_mask 内执行线性投影 Alpha 估计
    alpha = np.zeros((h, w), dtype=np.float32)
    alpha[fg_valid] = 1.0

    clean_rgb = rgb.copy()

    ys, xs = np.where(band_mask)
    if len(ys) > 0:
        c_pix = rgb[ys, xs]  # (N, 3)
        f_hat = fg_est[ys, xs]  # (N, 3)

        u = c_pix - bg_rgb[None, :]
        v = f_hat - bg_rgb[None, :]
        v_norm2 = np.sum(v * v, axis=1)
        uv = np.sum(u * v, axis=1)

        # 有效前景参考色与背景色有足够区分度时，使用精确投影公式
        valid_proj = (v_norm2 >= 225.0) & (uv > 0.0)
        a_proj = np.zeros(len(ys), dtype=np.float32)
        a_proj[valid_proj] = np.clip(uv[valid_proj] / v_norm2[valid_proj], 0.0, 1.0)

        # 当局部前景色本身极接近背景色（极浅色边缘，如浅灰瓦片高光），回退到色距软斜坡
        fallback = ~valid_proj
        if fallback.any():
            d_fb = dist[ys[fallback], xs[fallback]]
            a_proj[fallback] = np.clip((d_fb - 10.0) / 48.0, 0.0, 1.0)

        # 细线保护：对于 step_dist == 1 且自身色距很高（dist > 70）但邻域无实心前景的孤立细胡须/流苏，
        # 避免因 f_hat==c_pix 产生过亮灰边，同时保证 alpha 不被过度削透明
        # 如果 f_hat 与 c_pix 极其接近且处于 step_dist==1，说明可能回退到了自身，用更深的邻域参考限制
        # 先赋予投影 alpha
        alpha_edge = a_proj.copy()

        # 对极低 alpha 噪点直接截断为 0，对 >= 0.985 收敛为 1.0
        alpha_edge[alpha_edge < alpha_cutoff] = 0.0
        alpha_edge[alpha_edge > 0.985] = 1.0

        alpha[ys, xs] = alpha_edge

        # 4. 正则化反向颜色去混合（Regularized Color Decontamination / Un-premultiply）
        # 已知 C = a * F + (1 - a) * B => F = (C - (1 - a) * B) / a
        nz = alpha_edge > 0.0
        if nz.any():
            a_nz = alpha_edge[nz]
            c_nz = c_pix[nz]
            fh_nz = f_hat[nz]

            a_safe = np.maximum(a_nz, 0.08)[:, None]
            f_unpremul = np.clip((c_nz - (1.0 - a_nz[:, None]) * bg_rgb[None, :]) / a_safe, 0.0, 255.0)

            # 当 alpha 较低时，直接除法会放大噪点或残余色偏，按 alpha 平滑混入干净邻近前景色 F_hat
            # alpha <= 0.20 -> 完全采用干净 F_hat；alpha >= 0.72 -> 完全采用 un-premultiply 精确反解色
            blend_w = np.clip((a_nz - 0.20) / 0.52, 0.0, 1.0)[:, None]
            f_clean = blend_w * f_unpremul + (1.0 - blend_w) * fh_nz

            # 额外防白边保险：若反解后的颜色亮度仍明显高于局部前景参考且处于半透明区（a < 0.75），
            # 说明存在非线形 gamma 混合残余白晕，向 F_hat 拉回以彻底消除白边
            lum_clean = f_clean.mean(axis=1)
            lum_hat = fh_nz.mean(axis=1)
            semi = (a_nz < 0.75) & (lum_clean > lum_hat + 18.0) & (lum_hat < float(bg_rgb.mean()) - 30.0)
            if semi.any():
                f_clean[semi] = 0.25 * f_clean[semi] + 0.75 * fh_nz[semi]

            clean_rgb[ys[nz], xs[nz]] = np.clip(np.round(f_clean), 0, 255).astype(np.uint8)

    # 5. 清理完全透明像素的 RGB（统一置 0，减小 PNG/WebP 体积并防双线性采样渗白）
    transparent = alpha <= 0.0
    clean_rgb[transparent] = 0

    rgba = np.dstack([clean_rgb, np.clip(np.round(alpha * 255.0), 0, 255).astype(np.uint8)])
    stats = {
        "edge_pixels": int(len(ys)),
        "semi_transparent_pixels": int(((alpha > 0.0) & (alpha < 1.0)).sum()),
        "opaque_pixels": int((alpha >= 1.0).sum()),
        "transparent_pixels": int(transparent.sum()),
    }
    return rgba, stats


# ---------------------------------------------------------------------------
# 紧致裁剪与完整单体资产管线
# ---------------------------------------------------------------------------


def auto_trim_rgba(rgba: np.ndarray, padding: int = 6, alpha_threshold: int = 5) -> np.ndarray:
    """按有效 alpha 包围盒紧致裁剪，并四周保留指定透明安全边距。"""
    h, w, _ = rgba.shape
    valid = rgba[:, :, 3] > alpha_threshold
    if not valid.any():
        return rgba

    ys, xs = np.where(valid)
    x0, x1 = int(xs.min()), int(xs.max())
    y0, y1 = int(ys.min()), int(ys.max())

    cropped = rgba[y0 : y1 + 1, x0 : x1 + 1]
    if padding <= 0:
        return cropped

    ch, cw, _ = cropped.shape
    out = np.zeros((ch + 2 * padding, cw + 2 * padding, 4), dtype=np.uint8)
    out[padding : padding + ch, padding : padding + cw] = cropped
    return out


def process_cutout_asset(
    src_path: Path,
    mode: str,
    core_bg_thresh: float = 14.0,
    edge_band: int = 3,
    min_area_ratio: float = 0.00025,
    near_dist: float = 14.0,
    padding: int = 6,
    keep_shadow: bool = False,
    clear_holes: bool = True,
    clear_wheel_holes: bool = True,
    crop_wheels: bool = False,
) -> tuple[Image.Image, dict[str, Any], dict[str, Image.Image]]:
    """单体白底/米白底资产去背、去水印、去白边与紧致裁剪主流程。"""
    im = Image.open(src_path).convert("RGB")
    rgb = np.array(im, dtype=np.uint8)
    h, w, _ = rgb.shape

    # 1. 采样实际背景色（纯白 #FFFFFF / 微暖米白 #FAF6F0 / #F2E9DE 均自适应）
    bg_rgb, bg_noise = estimate_background_color(rgb)
    eff_core_thresh = max(core_bg_thresh, bg_noise + 6.0)

    # 2. 右下角固定角标特征预抑制（防止水印借道阴影或 1px 边缘粘连主体）
    rgb_clean, wm_suppressed = suppress_corner_watermark(rgb.astype(np.float32), bg_rgb)

    # 3. 计算颜色距离并做保守外背景泛洪（保护主体内部白袍、白墙、白肚皮、眼睛高光）
    dist = np.linalg.norm(rgb_clean - bg_rgb[None, None, :], axis=2)
    ext_bg_core = flood_fill_from_border(dist <= eff_core_thresh, connectivity=4)

    # 4. 角色/仓鼠/道具模式可选清除底部外围无描边水彩地面投影
    shadow_px = 0
    if mode in ("prop", "npc", "hamster", "hamster-wheel") and not keep_shadow:
        shadow_mask = build_bottom_shadow_mask(rgb_clean, bg_rgb, dist, ext_bg_core, eff_core_thresh, mode="npc" if mode == "prop" else mode)
        shadow_px = int(shadow_mask.sum())
        ext_bg_core = ext_bg_core | shadow_mask

    # 4.2 对 prop / npc 模式透明化被描边围合的纯背景孔洞（牌坊门洞、彩帛环、肢体与兵器间隙等）
    if mode in ("prop", "npc"):
        bg_holes = find_enclosed_bg_holes(rgb_clean, bg_rgb, dist, ext_bg_core, eff_core_thresh, enabled=clear_holes)
        if bg_holes.any():
            shadow_px += int(bg_holes.sum())
            ext_bg_core = ext_bg_core | bg_holes

    # 4.5 仓鼠自行车模式可选透明化车轮辐条与下半部车架间的纯背景封闭孔洞
    wheel_holes_px = 0
    if mode in ("hamster", "hamster-wheel") and clear_wheel_holes:
        wheel_holes = find_enclosed_wheel_holes(rgb_clean, dist, ext_bg_core, eff_core_thresh)
        wheel_holes_px = int(wheel_holes.sum())
        ext_bg_core = ext_bg_core | wheel_holes

    fg_raw = ~ext_bg_core

    # 5. 双保险连通域分析（4/8 邻域纯 NumPy Run-Length 标记）：
    #    清除右下角警戒区孤立前景 + 边缘孤立噪点，保留主连通域及贴近主体的灯笼/草丛/小猫等小部件
    fg_filtered, comp_stats = filter_foreground_components(
        fg_raw,
        min_area_ratio=min_area_ratio,
        near_dist=near_dist,
        connectivity=8,
    )

    # 被剔除的孤立块直接归入外背景，防止其残留干扰边缘带
    ext_bg_final = ext_bg_core | (~fg_filtered)

    # 6. 柔边 Alpha Matting + 反向颜色去混合（Color Decontamination）
    rgba, mat_stats = soft_alpha_and_decontaminate(
        rgb_clean,
        bg_rgb,
        ext_bg_final,
        dist,
        edge_band=edge_band,
    )

    # 7. 紧致裁剪并留透明安全边距
    trimmed = auto_trim_rgba(rgba, padding=padding)
    trimmed_img = Image.fromarray(trimmed, mode="RGBA")

    info: dict[str, Any] = {
        "bg_rgb": [round(float(v), 1) for v in bg_rgb],
        "bg_noise": round(bg_noise, 2),
        "eff_core_thresh": round(eff_core_thresh, 2),
        "wm_suppressed_px": int(wm_suppressed.sum()),
        "shadow_removed_px": shadow_px,
        "wheel_holes_px": wheel_holes_px,
        "src_bbox": comp_stats.get("main_bbox"),
        "components": comp_stats,
        "matting": mat_stats,
    }

    extra_crops: dict[str, Image.Image] = {}

    # 8. hamster-wheel 特殊模式：输出底边接触点、估算前后轮圆心/半径，并按需裁出前后轮
    if mode == "hamster-wheel":
        wheel_info = analyze_hamster_wheels(trimmed, crop_wheels=crop_wheels)
        info["wheel_alignment"] = wheel_info["alignment"]
        extra_crops = wheel_info["crops"]

    return trimmed_img, info, extra_crops


def analyze_hamster_wheels(
    trimmed_rgba: np.ndarray, crop_wheels: bool = False
) -> dict[str, Any]:
    """分析 hamster-wheel 资产的主体包围盒、底边接触点与前后轮圆心/半径。"""
    h, w, _ = trimmed_rgba.shape
    alpha = trimmed_rgba[:, :, 3]
    valid = alpha > 128
    ys, xs = np.where(valid)
    if len(xs) == 0:
        return {"alignment": {}, "crops": {}}

    x0, x1 = int(xs.min()), int(xs.max())
    y0, y1 = int(ys.min()), int(ys.max())

    # 底边接触点（在底部 24px 带内查找左侧/右侧着地点中心）
    bottom_band = valid[max(0, y1 - 24) : y1 + 1, :]
    by, bx = np.where(bottom_band)
    mid_x = (x0 + x1) // 2
    left_pts = bx[bx < mid_x]
    right_pts = bx[bx >= mid_x]
    left_contact = (
        (int(round(left_pts.mean())), y1) if len(left_pts) else (x0, y1)
    )
    right_contact = (
        (int(round(right_pts.mean())), y1) if len(right_pts) else (x1, y1)
    )

    # 基于下半部（y >= 0.65*H）暗色轮胎像素估算左（后）右（前）车轮外接框与圆心
    rgb = trimmed_rgba[:, :, :3].astype(np.float32)
    lum = rgb.mean(axis=2)
    sat = rgb.max(axis=2) - rgb.min(axis=2)
    tire_mask = valid & (lum < 95.0) & (sat < 55.0)
    lower_start = int(round(h * 0.65))
    lower_tire = tire_mask[lower_start:, :]

    alignment: dict[str, Any] = {
        "trimmed_size": (w, h),
        "subject_bbox": (x0, y0, x1, y1),
        "bottom_contact_left": left_contact,
        "bottom_contact_right": right_contact,
    }

    crops: dict[str, Image.Image] = {}
    if lower_tire.any():
        ty, tx = np.where(lower_tire)
        ty = ty + lower_start
        # 沿水平轴找左右两轮的分界谷底（车架中部）
        col_counts = lower_tire.sum(axis=0)
        search_l = int(w * 0.30)
        search_r = int(w * 0.72)
        split_x = search_l + int(np.argmin(col_counts[search_l:search_r]))

        for wheel_name, side_cond in (("rear_wheel", tx < split_x), ("front_wheel", tx >= split_x)):
            wx = tx[side_cond]
            wy = ty[side_cond]
            if len(wx) > 80:
                wx0, wx1 = int(wx.min()), int(wx.max())
                wy0, wy1 = int(wy.min()), int(wy.max())
                cx = (wx0 + wx1) * 0.5
                cy = (wy0 + wy1) * 0.5
                radius = max(wx1 - wx0, wy1 - wy0) * 0.5
                alignment[wheel_name] = {
                    "center": (round(cx, 1), round(cy, 1)),
                    "radius": round(radius, 1),
                    "bbox": (wx0, wy0, wx1, wy1),
                }
                if crop_wheels:
                    pad = 4
                    cx0 = max(0, wx0 - pad)
                    cy0 = max(0, wy0 - pad)
                    cx1 = min(w, wx1 + 1 + pad)
                    cy1 = min(h, wy1 + 1 + pad)
                    # 仅保留圆心附近轮胎/辐条像素（可选，这里做矩形裁切保留完整轮子细节）
                    crops[wheel_name] = Image.fromarray(trimmed_rgba[cy0:cy1, cx0:cx1], mode="RGBA")

    return {"alignment": alignment, "crops": crops}


# ---------------------------------------------------------------------------
# 横版场景背景图处理（mode=scene-bg）
# ---------------------------------------------------------------------------


def encode_webp_adaptive(
    img: Image.Image,
    target_quality: int = 85,
    min_kb: float | None = None,
    max_kb: float | None = 150.0,
) -> tuple[bytes, int]:
    """按目标质量编码 WebP；若设置了 max_kb 上限且超出，自动小步微调质量以控制体积。"""
    q = target_quality
    buf = io.BytesIO()
    img.save(buf, format="WEBP", quality=q, method=6)
    data = buf.getvalue()

    if max_kb is not None and len(data) > max_kb * 1024:
        for try_q in (82, 80, 78, 75):
            buf = io.BytesIO()
            img.save(buf, format="WEBP", quality=try_q, method=6)
            cand = buf.getvalue()
            if len(cand) <= max_kb * 1024:
                return cand, try_q
            data = cand
            q = try_q
    return data, q


def process_scene_bg(
    src_path: Path,
    crop_bottom: int = 52,
    target_width: int = 1280,
    target_height: int = 720,
    webp_quality: int = 85,
) -> tuple[Image.Image, dict[str, Any]]:
    """横版场景底图处理：底部裁去角标后等比 Lanczos 精调至目标分辨率（居中裁宽，零拉伸畸变）。"""
    im = Image.open(src_path).convert("RGB")
    src_w, src_h = im.size

    # 1. 底部裁去 52px 彻底清除右下角固定角标
    kept_h = max(1, src_h - crop_bottom)
    cropped = im.crop((0, 0, src_w, kept_h))

    # 2. 等比缩放 + 居中裁切至目标尺寸（保证月亮正圆、建筑垂直线笔直、地平线比例协调）
    cw, ch = cropped.size
    target_ratio = target_width / float(target_height)
    cur_ratio = cw / float(ch)

    if cur_ratio > target_ratio:
        # 先等比缩放到目标高度，再居中裁宽
        scale = target_height / float(ch)
        scaled_w = max(target_width, int(round(cw * scale)))
        resized = cropped.resize((scaled_w, target_height), Image.Resampling.LANCZOS)
        left = (scaled_w - target_width) // 2
        out_img = resized.crop((left, 0, left + target_width, target_height))
    else:
        # 先等比缩放到目标宽度，再居中裁高（偏下保留街道透视）
        scale = target_width / float(cw)
        scaled_h = max(target_height, int(round(ch * scale)))
        resized = cropped.resize((target_width, scaled_h), Image.Resampling.LANCZOS)
        top = (scaled_h - target_height) // 2
        out_img = resized.crop((0, top, target_width, top + target_height))

    info = {
        "src_size": (src_w, src_h),
        "cropped_bottom_px": crop_bottom,
        "after_crop_size": (cw, ch),
        "out_size": out_img.size,
        "aspect_mode": "uniform_scale_center_crop_lanczos",
    }
    return out_img, info


# ---------------------------------------------------------------------------
# QA 双底对比拼图生成（棋盘格 + 盛唐夜空深蓝紫色底 #251d2e）
# ---------------------------------------------------------------------------


def make_checkerboard(width: int, height: int, cell: int = 16) -> Image.Image:
    """生成灰白棋盘格背景图。"""
    yy, xx = np.indices((height, width))
    pattern = ((xx // cell) + (yy // cell)) % 2 == 0
    arr = np.empty((height, width, 3), dtype=np.uint8)
    arr[pattern] = (212, 212, 216)
    arr[~pattern] = (168, 168, 174)
    return Image.fromarray(arr, mode="RGB")


def render_cutout_qa_pair(cutout_img: Image.Image, panel_size: int = 640) -> Image.Image:
    """将单张透明成品图分别贴在棋盘格和盛唐夜空深蓝紫底（#251d2e）上并排展示。"""
    w, h = cutout_img.size
    scale = min((panel_size - 24) / max(1, w), (panel_size - 24) / max(1, h))
    disp_w = max(1, int(round(w * scale)))
    disp_h = max(1, int(round(h * scale)))
    resized = cutout_img.resize((disp_w, disp_h), Image.Resampling.LANCZOS)

    ox = (panel_size - disp_w) // 2
    oy = (panel_size - disp_h) // 2

    left_bg = make_checkerboard(panel_size, panel_size, cell=16)
    left_bg.paste(resized, (ox, oy), resized)

    right_bg = Image.new("RGB", (panel_size, panel_size), TANG_NIGHT_BG)
    right_bg.paste(resized, (ox, oy), resized)

    gap = 8
    pair = Image.new("RGB", (panel_size * 2 + gap, panel_size), (28, 28, 34))
    pair.paste(left_bg, (0, 0))
    pair.paste(right_bg, (panel_size + gap, 0))
    return pair


def load_ui_font(size: int = 18) -> ImageFont.ImageFont | ImageFont.FreeTypeFont:
    """加载清晰的系统字体用于 QA 标题，失败时回退到 Pillow 默认字体。"""
    candidates = [
        "/System/Library/Fonts/PingFang.ttc",
        "/System/Library/Fonts/STHeiti Medium.ttc",
        "/System/Library/Fonts/Helvetica.ttc",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    ]
    for path in candidates:
        if os.path.exists(path):
            try:
                return ImageFont.truetype(path, size=size)
            except OSError:
                continue
    return ImageFont.load_default()


def build_qa_sheet(results: list[ProcessResult], output_path: Path) -> None:
    """生成所有资产的 QA 双底对比总览图 qa_sheet.png。"""
    cutout_results = [r for r in results if r.qa_image is not None]
    scene_results = [r for r in results if r.mode == "scene-bg"]
    if not cutout_results and not scene_results:
        return

    panel_size = 640
    header_h = 38
    row_gap = 14
    margin = 16
    sheet_w = panel_size * 2 + 8 + margin * 2

    scene_row_h = 0
    if scene_results:
        # 每张场景图占一行预览（宽 960 等比居中）
        scene_row_h = 380

    total_h = margin + len(cutout_results) * (panel_size + header_h + row_gap) + len(scene_results) * (scene_row_h + header_h + row_gap)
    sheet = Image.new("RGB", (sheet_w, total_h), (20, 20, 26))
    draw = ImageDraw.Draw(sheet)
    font = load_ui_font(18)

    cur_y = margin
    for r in cutout_results:
        # 标题栏
        draw.rectangle([margin, cur_y, sheet_w - margin, cur_y + header_h - 4], fill=(42, 42, 54))
        label_text = (
            f"{r.src_path.name}  |  mode={r.mode}  |  "
            f"{r.src_size[0]}x{r.src_size[1]} -> {r.out_size[0]}x{r.out_size[1]}  |  "
            f"LEFT: Checkerboard   RIGHT: Tang Night #251d2e"
        )
        draw.text((margin + 12, cur_y + 7), label_text, fill=(240, 240, 246), font=font)
        cur_y += header_h

        assert r.qa_image is not None
        sheet.paste(r.qa_image, (margin, cur_y))
        cur_y += panel_size + row_gap

    for r in scene_results:
        draw.rectangle([margin, cur_y, sheet_w - margin, cur_y + header_h - 4], fill=(42, 42, 54))
        webp_kb = r.stats.get("webp_kb", 0.0)
        label_text = (
            f"{r.src_path.name}  |  mode=scene-bg  |  "
            f"{r.src_size[0]}x{r.src_size[1]} (crop -{r.stats.get('cropped_bottom_px', 52)}px) -> "
            f"{r.out_size[0]}x{r.out_size[1]}  |  WebP q={r.stats.get('webp_quality', 85)} ({webp_kb:.1f} KB)"
        )
        draw.text((margin + 12, cur_y + 7), label_text, fill=(240, 240, 246), font=font)
        cur_y += header_h

        out_path = r.outputs.get("png")
        if out_path and out_path.exists():
            sc_im = Image.open(out_path).convert("RGB")
            avail_w = sheet_w - 2 * margin
            scale = min(avail_w / sc_im.width, scene_row_h / sc_im.height)
            dw = int(round(sc_im.width * scale))
            dh = int(round(sc_im.height * scale))
            sc_disp = sc_im.resize((dw, dh), Image.Resampling.LANCZOS)
            ox = margin + (avail_w - dw) // 2
            oy = cur_y + (scene_row_h - dh) // 2
            sheet.paste(sc_disp, (ox, oy))
        cur_y += scene_row_h + row_gap

    sheet.save(output_path, format="PNG", optimize=True)


# ---------------------------------------------------------------------------
# CLI 入口与批量调度
# ---------------------------------------------------------------------------


IMAGE_EXTS = {".png", ".jpg", ".jpeg", ".webp"}


def infer_mode(path: Path) -> str:
    """根据文件名关键词自动推断处理模式。"""
    name = path.stem.lower()
    if any(k in name for k in ("scene", "bg", "background", "street", "changan")):
        return "scene-bg"
    if "wheel" in name:
        return "hamster-wheel"
    if "hamster" in name:
        return "hamster"
    if any(k in name for k in ("npc", "libai", "char", "hero")):
        return "npc"
    return "prop"


def collect_inputs(paths: list[str]) -> list[Path]:
    """收集所有待处理图片路径（支持文件与目录）。"""
    files: list[Path] = []
    for raw in paths:
        p = Path(raw)
        if p.is_dir():
            for child in sorted(p.iterdir()):
                if child.is_file() and child.suffix.lower() in IMAGE_EXTS:
                    files.append(child)
        elif p.is_file():
            files.append(p)
        else:
            print(f"[WARN] 输入路径不存在，已跳过: {p}", file=sys.stderr)
    return files


def save_asset_outputs(
    src_path: Path,
    mode: str,
    output_dir: Path,
    args: argparse.Namespace,
) -> ProcessResult:
    """处理单个资产并写出 PNG / WebP 文件。"""
    t0 = time.perf_counter()
    stem = src_path.stem
    # 若文件名未带明确后缀且指定了模式，保持原文件名 stem 输出，避免重复拼接
    out_stem = stem

    with Image.open(src_path) as probe:
        src_size = probe.size

    outputs: dict[str, Path] = {}
    qa_img: Image.Image | None = None
    stats: dict[str, Any] = {}

    if mode == "scene-bg":
        out_img, info = process_scene_bg(
            src_path,
            crop_bottom=args.crop_bottom,
            target_width=args.scene_width,
            target_height=args.scene_height,
            webp_quality=args.scene_webp_quality,
        )
        png_path = output_dir / f"{out_stem}.png"
        webp_path = output_dir / f"{out_stem}.webp"

        out_img.save(png_path, format="PNG", optimize=True)
        webp_bytes, used_q = encode_webp_adaptive(
            out_img,
            target_quality=args.scene_webp_quality,
            max_kb=150.0,
        )
        webp_path.write_bytes(webp_bytes)

        outputs["png"] = png_path
        outputs["webp"] = webp_path
        info["webp_quality"] = used_q
        info["webp_kb"] = round(len(webp_bytes) / 1024.0, 1)
        info["png_kb"] = round(png_path.stat().st_size / 1024.0, 1)
        stats = info
        out_size = out_img.size
    else:
        cutout_img, info, extra_crops = process_cutout_asset(
            src_path,
            mode=mode,
            core_bg_thresh=args.core_bg_thresh,
            edge_band=args.edge_band,
            min_area_ratio=args.min_area_ratio,
            near_dist=args.near_dist,
            padding=args.padding,
            keep_shadow=args.keep_shadow,
            clear_holes=(not args.keep_holes),
            clear_wheel_holes=(not args.keep_wheel_holes),
            crop_wheels=(args.crop_wheels and mode == "hamster-wheel"),
        )
        png_path = output_dir / f"{out_stem}.png"
        webp_path = output_dir / f"{out_stem}.webp"

        cutout_img.save(png_path, format="PNG", optimize=True)
        cutout_img.save(webp_path, format="WEBP", quality=args.webp_quality, method=6)

        outputs["png"] = png_path
        outputs["webp"] = webp_path
        info["png_kb"] = round(png_path.stat().st_size / 1024.0, 1)
        info["webp_kb"] = round(webp_path.stat().st_size / 1024.0, 1)

        for crop_name, crop_img in extra_crops.items():
            cp = output_dir / f"{out_stem}_{crop_name}.png"
            crop_img.save(cp, format="PNG", optimize=True)
            outputs[crop_name] = cp

        qa_img = render_cutout_qa_pair(cutout_img, panel_size=640) if not args.no_qa_sheet else None
        stats = info
        out_size = cutout_img.size

    elapsed = time.perf_counter() - t0
    stats["elapsed_s"] = round(elapsed, 3)
    return ProcessResult(
        src_path=src_path,
        mode=mode,
        src_size=src_size,
        out_size=out_size,
        outputs=outputs,
        qa_image=qa_img,
        stats=stats,
    )


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="2D 游戏资产自动化后处理管线（去背 / 去水印 / 柔边去白边 / 场景底图裁切 / QA 双底拼图）"
    )
    parser.add_argument("inputs", nargs="+", help="输入图片文件或目录路径（可传多个）")
    parser.add_argument("-o", "--output-dir", required=True, help="输出目录路径")
    parser.add_argument(
        "--mode",
        choices=["auto", "prop", "npc", "hamster", "hamster-wheel", "scene-bg"],
        default="auto",
        help="资产处理模式（默认 auto 按文件名推断）",
    )
    parser.add_argument("--core-bg-thresh", type=float, default=14.0, help="外背景核心泛洪色距阈值（默认 14.0）")
    parser.add_argument("--edge-band", type=int, default=3, help="轮廓柔边抗锯齿与去白边带宽（像素，默认 3）")
    parser.add_argument("--min-area-ratio", type=float, default=0.00025, help="非主连通域最小面积占比阈值（默认 0.00025）")
    parser.add_argument("--near-dist", type=float, default=14.0, help="有效小部件距主连通域距离阈值（像素，默认 14.0）")
    parser.add_argument("--padding", type=int, default=6, help="紧致裁剪安全透明边距（像素，默认 6）")
    parser.add_argument("--webp-quality", type=int, default=90, help="单体透明 WebP 质量（默认 90）")
    parser.add_argument("--keep-shadow", action="store_true", help="保留 npc/hamster/prop 底部无描边水彩地面投影")
    parser.add_argument("--keep-holes", action="store_true", help="保留 prop/npc 内部封闭纯背景孔洞")
    parser.add_argument("--keep-wheel-holes", action="store_true", help="保留 hamster/hamster-wheel 车轮辐条间封闭白底")
    parser.add_argument("--crop-wheels", action="store_true", help="hamster-wheel 模式下额外裁出前后轮透明 PNG")
    parser.add_argument("--crop-bottom", type=int, default=52, help="scene-bg 底部裁切像素（默认 52）")
    parser.add_argument("--scene-width", type=int, default=1280, help="scene-bg 输出宽度（默认 1280）")
    parser.add_argument("--scene-height", type=int, default=720, help="scene-bg 输出高度（默认 720）")
    parser.add_argument("--scene-webp-quality", type=int, default=85, help="scene-bg WebP 质量（默认 85，自动控制 <=150KB）")
    parser.add_argument("--no-qa-sheet", action="store_true", help="不生成 QA 双底对比拼图")
    parser.add_argument("--qa-filename", default="qa_sheet.png", help="QA 拼图输出文件名（默认 qa_sheet.png）")
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    files = collect_inputs(args.inputs)
    if not files:
        print("[ERROR] 未找到任何可处理的图片文件。", file=sys.stderr)
        return 1

    output_dir = Path(args.output_dir)
    output_dir.mkdir(parents=True, exist_ok=True)

    results: list[ProcessResult] = []
    for src in files:
        mode = infer_mode(src) if args.mode == "auto" else args.mode
        res = save_asset_outputs(src, mode, output_dir, args)
        results.append(res)

        out_summary = ", ".join(f"{k}={v.name}" for k, v in res.outputs.items())
        print(f"[OK] {src.name} ({res.mode}) {res.src_size[0]}x{res.src_size[1]} -> {res.out_size[0]}x{res.out_size[1]} | {out_summary} | {res.stats['elapsed_s']}s")
        if res.mode == "scene-bg":
            print(
                f"     crop_bottom=-{res.stats['cropped_bottom_px']}px | "
                f"PNG={res.stats['png_kb']}KB | WebP q={res.stats['webp_quality']} ({res.stats['webp_kb']}KB)"
            )
        else:
            c = res.stats["components"]
            m = res.stats["matting"]
            print(
                f"     bg={res.stats['bg_rgb']} (noise={res.stats['bg_noise']}, thresh={res.stats['eff_core_thresh']}) | "
                f"wm_suppressed={res.stats['wm_suppressed_px']}px | shadow_removed={res.stats['shadow_removed_px']}px"
            )
            print(
                f"     comps: total={c['total_components']} kept={c['kept_components']} (minor={c['kept_minor']}) "
                f"removed_wm_zone={c['removed_wm_zone']} removed_noise={c['removed_noise']} | "
                f"edge_px={m['edge_pixels']} semi_alpha_px={m['semi_transparent_pixels']} | "
                f"PNG={res.stats['png_kb']}KB WebP={res.stats['webp_kb']}KB"
            )
            if "wheel_alignment" in res.stats:
                wa = res.stats["wheel_alignment"]
                print(
                    f"     [hamster-wheel] bbox={wa.get('subject_bbox')} "
                    f"contact_L={wa.get('bottom_contact_left')} contact_R={wa.get('bottom_contact_right')} "
                    f"rear_wheel={wa.get('rear_wheel')} front_wheel={wa.get('front_wheel')}"
                )

    if not args.no_qa_sheet:
        qa_path = output_dir / args.qa_filename
        build_qa_sheet(results, qa_path)
        print(f"[QA] 双底对比拼图已生成: {qa_path} ({qa_path.stat().st_size / 1024.0:.1f} KB)")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
