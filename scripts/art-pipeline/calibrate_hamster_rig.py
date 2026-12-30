#!/usr/bin/env python3
"""《仓鼠骑游中国史》2D 骨骼自动标定与四相位踩踏动画 QA 验收脚本。

仅依赖 Python 3.11 标准库 + Pillow + NumPy，零 OpenCV / SciPy / 网络依赖。
核心能力：
  1. 自动测量 4 张抠好白底的透明拆件 PNG 的真实不透明包围盒、宽高比、质心与底部触地位置；
  2. 对 part-wheel.png 执行正圆度与偏心率校验，锚定标准轮半径 r（默认 24，可调）；
  3. 对 part-bike-frame.png 通过红色主区域、前后叉外伸端点、车座/车把上部区间与五通链盘中下区间
     进行颜色与轮廓启发式分析，推算符合 hamster-rig.js 协议的局部坐标系（两轮触地线 y=0、两轮中点 x=0）；
  4. 支持通过 JSON override 文件或 --set key.path=value 命令行参数微调任意数值并即时重渲染 QA 图；
  5. 严格按 hamster-rig.js 的 8 层渲染顺序合成 4 个连续踩踏相位的 2x2 QA 验收大图，
     配盛唐夜空青石板底色 #2b242c、y=0 红虚线、轮轴十字准星与踏板圆周轨迹虚线圆；
  6. 当真实拆件尚未就位时，支持 --dry-run 与 --mock-test，使用内置合成占位拆件在
     /tmp/hamster-rig-qa/mock_test/ 完成端到端自测验证。
"""

from __future__ import annotations

import argparse
import copy
import json
import math
import os
import sys
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import numpy as np
from PIL import Image, ImageDraw, ImageFont


# ---------------------------------------------------------------------------
# 全局常量与默认路径
# ---------------------------------------------------------------------------

REPO_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_PARTS_DIR = REPO_ROOT / "assets" / "hamster" / "processed"
DEFAULT_QA_OUT = Path("/tmp/hamster-rig-qa/rig_qa_4phase.png")
DEFAULT_MOCK_DIR = Path("/tmp/hamster-rig-qa/mock_test")

PART_FILENAMES: dict[str, str] = {
    "body": "part-hamster-body.png",
    "frame": "part-bike-frame.png",
    "wheel": "part-wheel.png",
    "foot": "part-foot.png",
}

# 盛唐夜空青石板 QA 底色 #2b242c
TANG_SLATE_BG = (43, 36, 44)
PANEL_BORDER_COLOR = (86, 74, 92)
HEADER_BG = (28, 23, 30)

# 与 hamster-rig.js 渲染顺序 100% 一致的 8 层协议
STANDARD_LAYER_ORDER: list[str] = [
    "groundShadow",
    "farFootAndPedal",
    "wheels",
    "frame",
    "chainAndNearCrank",
    "bodyAndRibbon",
    "nearFootAndPedal",
    "headlampGlow",
]

# 4 个连续踩踏相位定义（角度制：Canvas 顺时针为正）
FOUR_PHASES: list[dict[str, Any]] = [
    {
        "index": 1,
        "title": "Frame 1 | Phase 0°",
        "pedalAngle": 0.0,
        "wheelAngle": 0.0,
        "desc": "近脚在前 · 远脚在后",
    },
    {
        "index": 2,
        "title": "Frame 2 | Phase 90°",
        "pedalAngle": 90.0,
        "wheelAngle": 155.0,
        "desc": "近脚踩到底 · 远脚抬到顶",
    },
    {
        "index": 3,
        "title": "Frame 3 | Phase 180°",
        "pedalAngle": 180.0,
        "wheelAngle": 310.0,
        "desc": "近脚在后 · 远脚在前",
    },
    {
        "index": 4,
        "title": "Frame 4 | Phase 270°",
        "pedalAngle": 270.0,
        "wheelAngle": 465.0,
        "desc": "近脚抬到顶 · 远脚踩到底",
    },
]


@dataclass
class LoadedPart:
    """加载并裁剪后的透明拆件及其视觉特征。"""

    name: str
    path: Path
    cropped_image: Image.Image
    rgba: np.ndarray  # 紧致裁剪后的 RGBA 数组 (H, W, 4)
    features: dict[str, Any]


# ---------------------------------------------------------------------------
# 基础字体、颜色空间与图像合成工具
# ---------------------------------------------------------------------------


def load_ui_font(size: int = 16) -> ImageFont.ImageFont | ImageFont.FreeTypeFont:
    """加载清晰的中文字体用于 QA 标注，失败时回退 Pillow 默认字体。"""
    candidates = [
        "/System/Library/Fonts/PingFang.ttc",
        "/System/Library/Fonts/STHeiti Medium.ttc",
        "/System/Library/Fonts/Hiragino Sans GB.ttc",
        "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    ]
    for path in candidates:
        if os.path.exists(path):
            try:
                return ImageFont.truetype(path, size=size)
            except OSError:
                continue
    return ImageFont.load_default()


def rgb_to_hsv(rgb: np.ndarray) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """纯 NumPy 将 uint8/float RGB 数组转换为 HSV（H∈[0,360), S∈[0,1], V∈[0,1]）。"""
    arr = rgb.astype(np.float32) / 255.0
    r = arr[..., 0]
    g = arr[..., 1]
    b = arr[..., 2]

    cmax = np.maximum(np.maximum(r, g), b)
    cmin = np.minimum(np.minimum(r, g), b)
    delta = cmax - cmin

    h = np.zeros_like(cmax)
    nz = delta > 1e-6
    mask_r = nz & (cmax == r)
    mask_g = nz & (cmax == g) & (~mask_r)
    mask_b = nz & (~mask_r) & (~mask_g)

    h[mask_r] = (60.0 * ((g[mask_r] - b[mask_r]) / delta[mask_r])) % 360.0
    h[mask_g] = 60.0 * ((b[mask_g] - r[mask_g]) / delta[mask_g] + 2.0)
    h[mask_b] = 60.0 * ((r[mask_b] - g[mask_b]) / delta[mask_b] + 4.0)

    s = np.where(cmax > 1e-6, delta / np.maximum(cmax, 1e-6), 0.0)
    v = cmax
    return h, s, v


def alpha_composite_at(
    canvas: Image.Image,
    patch: Image.Image,
    dest_x: float,
    dest_y: float,
) -> None:
    """安全将 RGBA 贴图合成到画布指定左上角（自动裁剪越界区域，兼容负坐标）。"""
    if patch.mode != "RGBA":
        patch = patch.convert("RGBA")
    cw, ch = canvas.size
    pw, ph = patch.size
    dx = int(round(dest_x))
    dy = int(round(dest_y))

    # 计算源与目标的交集矩形
    sx0 = max(0, -dx)
    sy0 = max(0, -dy)
    sx1 = min(pw, cw - dx)
    sy1 = min(ph, ch - dy)
    if sx1 <= sx0 or sy1 <= sy0:
        return

    tx0 = dx + sx0
    ty0 = dy + sy0
    tx1 = dx + sx1
    ty1 = dy + sy1

    sub_patch = patch if (sx0 == 0 and sy0 == 0 and sx1 == pw and sy1 == ph) else patch.crop((sx0, sy0, sx1, sy1))
    dst_region = canvas.crop((tx0, ty0, tx1, ty1))
    blended = Image.alpha_composite(dst_region, sub_patch)
    canvas.paste(blended, (tx0, ty0))


def rotate_rgba_cw(img: Image.Image, angle_deg: float) -> Image.Image:
    """按 Canvas 2D 约定绕中心顺时针旋转 angle_deg 度（Pillow 正角为逆时针，故取负）。"""
    if abs(angle_deg) < 1e-4:
        return img
    return img.rotate(
        -angle_deg,
        resample=Image.Resampling.BICUBIC,
        expand=True,
    )


def paste_rotated_centered(
    canvas: Image.Image,
    img: Image.Image,
    cx: float,
    cy: float,
    angle_deg: float = 0.0,
    scale_x: float = 1.0,
    scale_y: float = 1.0,
) -> None:
    """以 (cx, cy) 为中心缩放并顺时针旋转后合成到 RGBA 画布。"""
    w = max(1, int(round(img.width * scale_x)))
    h = max(1, int(round(img.height * scale_y)))
    work = img if (w == img.width and h == img.height) else img.resize((w, h), Image.Resampling.LANCZOS)
    rotated = rotate_rgba_cw(work, angle_deg)
    alpha_composite_at(canvas, rotated, cx - rotated.width * 0.5, cy - rotated.height * 0.5)


def attenuate_rgba(img: Image.Image, rgb_mult: float = 0.68, alpha_mult: float = 0.72) -> Image.Image:
    """对远侧肢体贴图进行暗化与半透明衰减，增强 2D 前后层次感。"""
    arr = np.array(img.convert("RGBA"), dtype=np.float32)
    arr[..., :3] = np.clip(arr[..., :3] * rgb_mult, 0.0, 255.0)
    arr[..., 3] = np.clip(arr[..., 3] * alpha_mult, 0.0, 255.0)
    return Image.fromarray(arr.astype(np.uint8), mode="RGBA")


def fill_mask_holes_scanline(mask: np.ndarray) -> np.ndarray:
    """纯 NumPy 逐行左右包络填充，消除车轮内部辐条/轮圈空洞以获取实心外轮廓。"""
    h, w = mask.shape
    filled = np.zeros((h, w), dtype=bool)
    has_fg = mask.any(axis=1)
    for y in np.flatnonzero(has_fg):
        xs = np.flatnonzero(mask[y])
        if len(xs) > 0:
            filled[y, int(xs[0]) : int(xs[-1]) + 1] = True
    return filled


def extract_boundary_points(mask: np.ndarray) -> np.ndarray:
    """提取二值前景掩码的外边界像素坐标 (N, 2) -> (x, y)。"""
    if not mask.any():
        return np.zeros((0, 2), dtype=np.float32)
    p = np.pad(mask, 1, mode="constant", constant_values=False)
    eroded = p[:-2, 1:-1] & p[2:, 1:-1] & p[1:-1, :-2] & p[1:-1, 2:]
    edge = mask & (~eroded)
    ey, ex = np.where(edge)
    if len(ex) == 0:
        ey, ex = np.where(mask)
    return np.stack([ex.astype(np.float32), ey.astype(np.float32)], axis=1)


def compute_eccentricity_from_points(xs: np.ndarray, ys: np.ndarray) -> float:
    """通过二维点云协方差矩阵特征值计算几何偏心率 e ∈ [0, 1)（正圆接近 0）。"""
    if len(xs) < 4:
        return 1.0
    dx = xs.astype(np.float64) - float(xs.mean())
    dy = ys.astype(np.float64) - float(ys.mean())
    cxx = float(np.mean(dx * dx))
    cyy = float(np.mean(dy * dy))
    cxy = float(np.mean(dx * dy))
    trace = cxx + cyy
    det_term = math.sqrt(max(0.0, (cxx - cyy) ** 2 + 4.0 * cxy * cxy))
    lam1 = 0.5 * (trace + det_term)
    lam2 = 0.5 * (trace - det_term)
    if lam1 <= 1e-9:
        return 1.0
    ratio = max(0.0, min(1.0, lam2 / lam1))
    return math.sqrt(max(0.0, 1.0 - ratio))


# ---------------------------------------------------------------------------
# 拆件加载与通用不透明区域测量
# ---------------------------------------------------------------------------


def measure_opaque_bounds(rgba: np.ndarray, alpha_threshold: int = 16) -> tuple[int, int, int, int] | None:
    """测量与 art-loader.js measureImageOpaqueBounds 一致的真实有效不透明包围盒 (x0, y0, x1, y1)。"""
    valid = rgba[:, :, 3] > alpha_threshold
    if not valid.any():
        return None
    ys, xs = np.where(valid)
    return int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())


def analyze_common_features(
    full_img: Image.Image,
    cropped_img: Image.Image,
    crop_box: tuple[int, int, int, int],
    alpha_threshold: int = 16,
) -> tuple[np.ndarray, dict[str, Any]]:
    """测量单张透明拆件的有效不透明包围盒、宽高比、质心与底部触地位置。"""
    rgba = np.array(cropped_img.convert("RGBA"), dtype=np.uint8)
    h, w, _ = rgba.shape
    mask = rgba[:, :, 3] > alpha_threshold
    ys, xs = np.where(mask)
    if len(xs) == 0:
        raise ValueError("拆件图像完全透明，无法提取有效前景")

    opaque_px = int(len(xs))
    cx = float(xs.mean())
    cy = float(ys.mean())
    centroid_norm = [round(cx / max(1.0, float(w)), 4), round(cy / max(1.0, float(h)), 4)]

    # 底部触地分析：统计最底 5%（至少 3px）高度带内的有效像素分布
    band_h = max(3, int(round(h * 0.05)))
    y_band_start = max(0, h - band_h)
    bot_mask = mask[y_band_start:, :]
    by, bx = np.where(bot_mask)
    if len(bx) > 0:
        bottom_y = int(by.max() + y_band_start)
        bottom_x_mean = float(bx.mean())
        bottom_x_span = [int(bx.min()), int(bx.max())]
    else:
        bottom_y = int(ys.max())
        bottom_pts = xs[ys >= bottom_y - 1]
        bottom_x_mean = float(bottom_pts.mean())
        bottom_x_span = [int(bottom_pts.min()), int(bottom_pts.max())]

    x0, y0, x1, y1 = crop_box
    features: dict[str, Any] = {
        "sourceSize": [int(full_img.width), int(full_img.height)],
        "cropBox": [x0, y0, x1 - x0 + 1, y1 - y0 + 1],
        "opaqueSize": [int(w), int(h)],
        "aspectRatio": round(float(w) / max(1.0, float(h)), 4),
        "opaquePixels": opaque_px,
        "fillRatio": round(opaque_px / max(1.0, float(w * h)), 4),
        "centroid": [round(cx, 2), round(cy, 2)],
        "centroidNorm": centroid_norm,
        "bottomContact": {
            "x": round(bottom_x_mean, 2),
            "xNorm": round(bottom_x_mean / max(1.0, float(w)), 4),
            "xSpan": bottom_x_span,
            "y": bottom_y,
            "yNorm": round(bottom_y / max(1.0, float(h - 1)), 4),
        },
    }
    return rgba, features


def load_single_part(name: str, path: Path) -> LoadedPart:
    """加载单个透明拆件 PNG，自动按有效不透明区域裁剪并测量特征。"""
    if not path.exists():
        raise FileNotFoundError(f"找不到拆件文件: {path}")
    with Image.open(path) as raw:
        full_img = raw.convert("RGBA")
    full_arr = np.array(full_img, dtype=np.uint8)
    bbox = measure_opaque_bounds(full_arr, alpha_threshold=16)
    if bbox is None:
        raise ValueError(f"拆件 {path} 无有效不透明像素")
    x0, y0, x1, y1 = bbox
    cropped = full_img.crop((x0, y0, x1 + 1, y1 + 1))
    rgba, features = analyze_common_features(full_img, cropped, bbox)
    return LoadedPart(name=name, path=path, cropped_image=cropped, rgba=rgba, features=features)


# ---------------------------------------------------------------------------
# 专项视觉特征分析：车轮 / 车架 / 仓鼠身体 / 小腿与布鞋
# ---------------------------------------------------------------------------


def analyze_wheel_part(part: LoadedPart, wheel_radius: float) -> dict[str, Any]:
    """验证 part-wheel.png 的正圆度与偏心率，并估算外接圆半径与质心偏心量。"""
    rgba = part.rgba
    h, w, _ = rgba.shape
    mask = rgba[:, :, 3] > 32
    ys, xs = np.where(mask)
    if len(xs) < 16:
        raise ValueError("part-wheel.png 有效像素过少，无法进行正圆度分析")

    # 1. 填洞得到实心外轮廓，排除辐条/轮圈内空洞对圆度与偏心率的干扰
    filled = fill_mask_holes_scanline(mask)
    fy_all, fx_all = np.where(filled)
    cx = float(fx_all.mean())
    cy = float(fy_all.mean())

    outer_edge = extract_boundary_points(filled)
    radii = np.hypot(outer_edge[:, 0] - cx, outer_edge[:, 1] - cy)
    r_outer = float(np.percentile(radii, 99.0))
    r_mean = float(radii.mean())
    r_min = float(np.percentile(radii, 1.0))
    r_std = float(radii.std())

    # 2. 几何圆度与二阶中心矩偏心率（基于实心外轮廓点云，正圆接近 0）
    aspect_circularity = min(float(w), float(h)) / max(1.0, float(max(w, h)))
    eccentricity = compute_eccentricity_from_points(outer_edge[:, 0], outer_edge[:, 1])
    radial_cv = r_std / max(1e-6, r_mean)
    center_offset_ratio = math.hypot(cx - (w - 1) * 0.5, cy - (h - 1) * 0.5) / max(1.0, r_outer)

    # 3. 36 个角度扇区上的外轮廓最大半径极差，准确捕捉局部缺口或椭圆畸变
    angles = np.arctan2(outer_edge[:, 1] - cy, outer_edge[:, 0] - cx)
    sector_max_r: list[float] = []
    for k in range(36):
        a0 = -math.pi + (2.0 * math.pi * k) / 36.0
        a1 = -math.pi + (2.0 * math.pi * (k + 1)) / 36.0
        in_sec = (angles >= a0) & (angles < a1)
        if in_sec.any():
            sector_max_r.append(float(radii[in_sec].max()))
    sector_ratio = (min(sector_max_r) / max(sector_max_r)) if len(sector_max_r) >= 12 and max(sector_max_r) > 0 else 0.0

    is_circular = (
        aspect_circularity >= 0.92
        and eccentricity <= 0.18
        and radial_cv <= 0.10
        and sector_ratio >= 0.88
    )

    part.features["wheel"] = {
        "aspectCircularity": round(aspect_circularity, 4),
        "eccentricity": round(eccentricity, 4),
        "radialCV": round(radial_cv, 4),
        "sectorRadiusRatio": round(sector_ratio, 4),
        "outerRadiusPx": round(r_outer, 2),
        "meanBoundaryRadiusPx": round(r_mean, 2),
        "minBoundaryRadiusPx": round(r_min, 2),
        "centerOffsetRatio": round(center_offset_ratio, 4),
        "isCircular": bool(is_circular),
        "targetRadius": round(float(wheel_radius), 2),
    }
    return part.features["wheel"]


def detect_red_frame_mask(rgba: np.ndarray) -> np.ndarray:
    """识别空车架中的朱红/复古红主钢管区域（排除深褐皮革车座、银灰车把与暗金属链盘）。"""
    alpha_ok = rgba[:, :, 3] > 32
    rgb = rgba[:, :, :3]
    h, s, v = rgb_to_hsv(rgb)

    r = rgb[..., 0].astype(np.float32)
    g = rgb[..., 1].astype(np.float32)
    b = rgb[..., 2].astype(np.float32)

    # 红色钢管色相紧贴 0°（[0..14°] 或 [340..360°]）且高饱和度、红通道显著压制绿蓝通道
    strict_hue_red = ((h <= 14.5) | (h >= 340.0)) & (s >= 0.42) & (v >= 0.34)
    channel_red = (r >= 105.0) & ((r - g) >= 45.0) & ((r - b) >= 45.0) & (r >= g * 1.45)
    return alpha_ok & (strict_hue_red | channel_red)


def analyze_frame_part(part: LoadedPart) -> dict[str, Any]:
    """通过颜色/轮廓启发式分析空复古迷你红车架的关键几何特征点（车架裁剪图像坐标系）。"""
    rgba = part.rgba
    h, w, _ = rgba.shape
    fg = rgba[:, :, 3] > 32
    red_mask = detect_red_frame_mask(rgba)

    fg_count = int(fg.sum())
    red_count = int(red_mask.sum())
    red_ratio = red_count / max(1.0, float(fg_count))

    # 若红像素充足（>= 6% 前景），以红管架为主骨架定位前后叉；否则回退至全前景
    struct_mask = red_mask if red_count >= max(80, int(fg_count * 0.06)) else fg
    sy, sx = np.where(struct_mask)
    if len(sx) < 20:
        sy, sx = np.where(fg)

    # 1. 后叉（左下外伸端点）与前叉（右下外伸端点）
    #    先定位结构骨架最底端 10% 窄带（真正的前后叉脚末端），避开上方挡泥板圆弧干扰
    y_min_s, y_max_s = int(sy.min()), int(sy.max())
    struct_h = max(1, y_max_s - y_min_s + 1)
    tip_band = sy >= (y_max_s - max(8.0, struct_h * 0.10))
    lx, ly = sx[tip_band], sy[tip_band]
    if len(lx) < 12 or (int(lx.max()) - int(lx.min())) < struct_h * 0.4:
        lower_band = sy >= (y_max_s - max(12.0, struct_h * 0.22))
        lx, ly = sx[lower_band], sy[lower_band]
    if len(lx) < 12:
        lx, ly = sx, sy

    x_min_l, x_max_l = int(lx.min()), int(lx.max())
    span_l = max(1, x_max_l - x_min_l)

    rear_sel = lx <= (x_min_l + max(6.0, span_l * 0.14))
    front_sel = lx >= (x_max_l - max(6.0, span_l * 0.14))

    rear_axle_fx = float(np.median(lx[rear_sel]))
    rear_axle_fy = float(np.percentile(ly[rear_sel], 55))
    front_axle_fx = float(np.median(lx[front_sel]))
    front_axle_fy = float(np.percentile(ly[front_sel], 55))

    axle_span_fx = max(10.0, front_axle_fx - rear_axle_fx)
    axle_mid_fy = 0.5 * (rear_axle_fy + front_axle_fy)

    rgb = rgba[:, :, :3].astype(np.float32)
    hue, sat, val = rgb_to_hsv(rgb)
    lum = rgb.mean(axis=2)

    # 2. 车座检测：立管上方左中区间（x ∈ [0.16..0.58]*W, y ∈ [0..0.46]*H），寻找深褐/暗色皮革块
    seat_x0, seat_x1 = int(round(w * 0.16)), int(round(w * 0.58))
    seat_y0, seat_y1 = 0, int(round(h * 0.46))
    seat_roi_fg = fg[seat_y0:seat_y1, seat_x0:seat_x1]
    seat_roi_nonred = seat_roi_fg & (~red_mask[seat_y0:seat_y1, seat_x0:seat_x1])
    seat_roi_rgb = rgb[seat_y0:seat_y1, seat_x0:seat_x1]
    seat_roi_lum = lum[seat_y0:seat_y1, seat_x0:seat_x1]
    # 皮革坐垫：暖褐/暗色，亮度中低，红通道不低于蓝通道
    leather_cand = seat_roi_nonred & (seat_roi_lum < 168.0) & (seat_roi_rgb[..., 0] >= seat_roi_rgb[..., 2] - 4.0)

    if int(leather_cand.sum()) >= max(25, int(w * h * 0.0012)):
        ssy, ssx = np.where(leather_cand)
        seat_fx = float(ssx.mean() + seat_x0)
        seat_fy = float(ssy.mean() + seat_y0)
        seat_source = "detected_leather"
    else:
        mid_cols = (sx >= rear_axle_fx + 0.14 * axle_span_fx) & (sx <= rear_axle_fx + 0.58 * axle_span_fx)
        if mid_cols.any():
            top_idx = int(np.argmin(sy[mid_cols]))
            seat_fx = float(sx[mid_cols][top_idx])
            seat_fy = float(sy[mid_cols][top_idx]) - h * 0.04
        else:
            seat_fx = rear_axle_fx + 0.34 * axle_span_fx
            seat_fy = h * 0.26
        seat_source = "heuristic_frame_top"

    # 3. 车把检测：前上方右中区间（头管上方，x ∈ [0.50..1.0]*W, y ∈ [0..0.36]*H），优先银灰/暗色非红握把
    hb_x0, hb_x1 = int(round(w * 0.50)), w
    hb_y0, hb_y1 = 0, int(round(h * 0.36))
    hb_roi_fg = fg[hb_y0:hb_y1, hb_x0:hb_x1]
    hb_roi_nonred = hb_roi_fg & (~red_mask[hb_y0:hb_y1, hb_x0:hb_x1])

    if int(hb_roi_nonred.sum()) >= max(25, int(w * h * 0.0012)):
        hy, hx = np.where(hb_roi_nonred)
        hx_g = hx.astype(np.float32) + hb_x0
        hy_g = hy.astype(np.float32) + hb_y0
        # 过滤底部零星头管墨线点，聚焦车把主体与握持中段
        upper_grip = hy_g <= np.percentile(hy_g, 72)
        hx_u = hx_g[upper_grip] if upper_grip.any() else hx_g
        hy_u = hy_g[upper_grip] if upper_grip.any() else hy_g
        left_grip = hx_u <= np.percentile(hx_u, 60)
        handlebar_fx = float(np.median(hx_u[left_grip])) if left_grip.any() else float(np.median(hx_u))
        handlebar_fy = float(np.median(hy_u[left_grip])) if left_grip.any() else float(np.median(hy_u))
        handlebar_source = "detected_upper_nonred"
    else:
        right_upper = (sx >= rear_axle_fx + 0.55 * axle_span_fx) & (sy <= axle_mid_fy)
        if right_upper.any():
            ru_x = sx[right_upper]
            ru_y = sy[right_upper]
            top_i = int(np.argmin(ru_y))
            stem_top_x = float(ru_x[top_i])
            stem_top_y = float(ru_y[top_i])
            dx_stem = stem_top_x - front_axle_fx
            dy_stem = stem_top_y - front_axle_fy
            ext = 0.22
            handlebar_fx = stem_top_x + dx_stem * ext - axle_span_fx * 0.05
            handlebar_fy = max(4.0, stem_top_y + dy_stem * ext)
        else:
            handlebar_fx = rear_axle_fx + 0.72 * axle_span_fx
            handlebar_fy = h * 0.14
        handlebar_source = "heuristic_fork_extrapolate"

    # 4. 五通链盘中下区间检测（后轴与前轴之间，x ∈ [rear+0.28*span, rear+0.70*span], y ∈ [0.42..0.94]*H）
    bb_x0 = max(0, int(round(rear_axle_fx + 0.28 * axle_span_fx)))
    bb_x1 = min(w, int(round(rear_axle_fx + 0.70 * axle_span_fx)))
    bb_y0 = max(0, int(round(max(h * 0.42, min(seat_fy + h * 0.12, h * 0.65)))))
    bb_y1 = min(h, int(round(h * 0.94)))

    bb_roi_fg = fg[bb_y0:bb_y1, bb_x0:bb_x1] if bb_x1 > bb_x0 and bb_y1 > bb_y0 else np.zeros((1, 1), dtype=bool)
    bb_roi_lum = lum[bb_y0:bb_y1, bb_x0:bb_x1] if bb_roi_fg.size > 1 else np.zeros((1, 1), dtype=np.float32)
    bb_roi_sat = sat[bb_y0:bb_y1, bb_x0:bb_x1] if bb_roi_fg.size > 1 else np.zeros((1, 1), dtype=np.float32)
    chainring_cand = bb_roi_fg & (~red_mask[bb_y0:bb_y1, bb_x0:bb_x1] if bb_roi_fg.size > 1 else False) & (bb_roi_sat < 0.36) & (bb_roi_lum < 155.0)

    if int(chainring_cand.sum()) >= max(20, int(w * h * 0.0010)):
        by, bx = np.where(chainring_cand)
        bb_fx = float(bx.mean() + bb_x0)
        bb_fy = float(by.mean() + bb_y0)
        bb_radius_px = max(4.0, 0.25 * (float(bx.max() - bx.min()) + float(by.max() - by.min())))
        bb_source = "detected_chainring"
    else:
        sub_red = red_mask[bb_y0:bb_y1, bb_x0:bb_x1] if bb_x1 > bb_x0 and bb_y1 > bb_y0 else np.zeros((1, 1), dtype=bool)
        if int(sub_red.sum()) >= 20:
            by, bx = np.where(sub_red)
            bb_fx = float(np.median(bx) + bb_x0)
            bb_fy = float(np.percentile(by, 65) + bb_y0)
        else:
            bb_fx = rear_axle_fx + 0.50 * axle_span_fx
            bb_fy = min(h * 0.85, axle_mid_fy - h * 0.14)
        bb_radius_px = axle_span_fx * 0.09
        bb_source = "heuristic_mid_lower"

    # 5. 车灯候选点：前叉中上段高光/圆形亮块，若无则按车把下方、前轮上方推算
    hl_x0 = max(0, int(round(min(front_axle_fx, handlebar_fx) - w * 0.04)))
    hl_x1 = w
    hl_y0 = max(0, int(round(handlebar_fy + h * 0.08)))
    hl_y1 = min(h, int(round(front_axle_fy - h * 0.10)))
    hl_detected = False
    if hl_y1 > hl_y0 + 8 and hl_x1 > hl_x0 + 8:
        hl_fg = fg[hl_y0:hl_y1, hl_x0:hl_x1]
        hl_lum = lum[hl_y0:hl_y1, hl_x0:hl_x1]
        hl_cand = hl_fg & (~red_mask[hl_y0:hl_y1, hl_x0:hl_x1]) & (hl_lum > 165.0)
        if int(hl_cand.sum()) >= max(20, int(w * h * 0.0012)):
            ly_h, lx_h = np.where(hl_cand)
            headlamp_fx = float(lx_h.mean() + hl_x0)
            headlamp_fy = float(ly_h.mean() + hl_y0)
            hl_detected = True
        else:
            headlamp_fx = 0.55 * handlebar_fx + 0.45 * front_axle_fx + axle_span_fx * 0.04
            headlamp_fy = 0.58 * handlebar_fy + 0.42 * front_axle_fy
    else:
        headlamp_fx = 0.55 * handlebar_fx + 0.45 * front_axle_fx + axle_span_fx * 0.04
        headlamp_fy = 0.58 * handlebar_fy + 0.42 * front_axle_fy

    fx_min, fx_max = int(sx.min()), int(sx.max())

    analysis = {
        "redRatio": round(red_ratio, 4),
        "structBbox": [fx_min, y_min_s, fx_max, y_max_s],
        "rearAxlePx": [round(rear_axle_fx, 2), round(rear_axle_fy, 2)],
        "frontAxlePx": [round(front_axle_fx, 2), round(front_axle_fy, 2)],
        "axleSpanPx": round(axle_span_fx, 2),
        "seatPx": [round(seat_fx, 2), round(seat_fy, 2)],
        "seatSource": seat_source,
        "handlebarPx": [round(handlebar_fx, 2), round(handlebar_fy, 2)],
        "handlebarSource": handlebar_source,
        "bbPx": [round(bb_fx, 2), round(bb_fy, 2)],
        "bbRadiusPx": round(bb_radius_px, 2),
        "bbSource": bb_source,
        "headlampPx": [round(headlamp_fx, 2), round(headlamp_fy, 2)],
        "headlampSource": "detected_bright" if hl_detected else "heuristic_fork_front",
        "axleMidY": round(axle_mid_fy, 2),
    }
    part.features["frame"] = analysis
    return analysis


def analyze_body_part(part: LoadedPart) -> dict[str, Any]:
    """分析坐姿仓鼠身体拆件：定位右侧前伸爪子高度与底臀落座区间。"""
    rgba = part.rgba
    h, w, _ = rgba.shape
    mask = rgba[:, :, 3] > 32

    # 1. 右侧前伸区域（最右 18% 宽度带）用于估算前爪垂直高度
    right_x0 = max(0, int(round(w * 0.82)))
    right_mask = mask[:, right_x0:]
    ry, rx = np.where(right_mask)
    if len(ry) >= 10:
        paw_y_norm = float(np.median(ry) / max(1.0, float(h - 1)))
        paw_reach_x = float(rx.max() + right_x0)
    else:
        paw_y_norm = 0.64
        paw_reach_x = float(w - 1)

    # 2. 臀部坐垫支撑区（中左底部 x ∈ [0.18..0.60]*W 的下轮廓）
    hip_x0 = int(round(w * 0.18))
    hip_x1 = max(hip_x0 + 1, int(round(w * 0.60)))
    hip_cols = mask[:, hip_x0:hip_x1]
    col_bottoms: list[int] = []
    for col in range(hip_cols.shape[1]):
        ys_c = np.where(hip_cols[:, col])[0]
        if len(ys_c) > 0:
            col_bottoms.append(int(ys_c.max()))
    seat_support_y_norm = (
        float(np.percentile(col_bottoms, 25)) / max(1.0, float(h - 1))
        if col_bottoms
        else 0.86
    )

    # 3. 脑后帽带锚点参考（冠帽后沿偏左外侧，让飘带在深底上也清晰可见）
    ribbon_x_norm = 0.25
    ribbon_y_norm = 0.06

    info = {
        "pawYNorm": round(paw_y_norm, 4),
        "pawReachXNorm": round(paw_reach_x / max(1.0, float(w - 1)), 4),
        "seatSupportYNorm": round(seat_support_y_norm, 4),
        "ribbonAnchorNorm": [ribbon_x_norm, ribbon_y_norm],
    }
    part.features["body"] = info
    return info


def analyze_foot_part(part: LoadedPart) -> dict[str, Any]:
    """分析仓鼠短毛小腿+小布鞋拆件，自动推算腿根到布鞋底的主轴方向角。"""
    rgba = part.rgba
    h, w, _ = rgba.shape
    mask = rgba[:, :, 3] > 32
    ys, xs = np.where(mask)
    if len(xs) < 12:
        raise ValueError("part-foot.png 有效像素过少")

    # 取顶部 22% 像素作为小腿起点，底部 25% 像素作为小布鞋鞋底端
    top_sel = ys <= np.percentile(ys, 22)
    bot_sel = ys >= np.percentile(ys, 75)

    top_c = np.array([float(xs[top_sel].mean()), float(ys[top_sel].mean())], dtype=np.float64)
    bot_c = np.array([float(xs[bot_sel].mean()), float(ys[bot_sel].mean())], dtype=np.float64)
    vec = bot_c - top_c
    if float(np.hypot(vec[0], vec[1])) < 1e-3:
        native_angle_deg = 65.0
    else:
        native_angle_deg = math.degrees(math.atan2(float(vec[1]), float(vec[0])))

    # 布鞋底锚点在有效框内的归一化位置（旋转时锁死在踏板轴心）
    shoe_anchor_x_norm = float(np.clip(bot_c[0] / max(1.0, float(w - 1)), 0.25, 0.85))
    shoe_anchor_y_norm = float(np.clip(bot_c[1] / max(1.0, float(h - 1)), 0.55, 0.94))

    info = {
        "topCentroidPx": [round(float(top_c[0]), 2), round(float(top_c[1]), 2)],
        "bottomShoeCentroidPx": [round(float(bot_c[0]), 2), round(float(bot_c[1]), 2)],
        "nativeAxisAngleDeg": round(native_angle_deg, 2),
        "shoeAnchorNorm": [round(shoe_anchor_x_norm, 4), round(shoe_anchor_y_norm, 4)],
    }
    part.features["foot"] = info
    return info


# ---------------------------------------------------------------------------
# 骨骼坐标系标定与 Override 合并引擎
# ---------------------------------------------------------------------------


def _clamp(val: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, val))


def calibrate_rig(
    parts: dict[str, LoadedPart],
    wheel_radius: float = 24.0,
    scale: float = 1.0,
    wheelbase_ratio: float | None = None,
) -> dict[str, Any]:
    """结合 4 张拆件的视觉特征自动标定 hamster-rig.js 协议 rig.json 配置。"""
    r = float(wheel_radius)
    wheel_info = analyze_wheel_part(parts["wheel"], r)
    frame_info = analyze_frame_part(parts["frame"])
    body_info = analyze_body_part(parts["body"])
    foot_info = analyze_foot_part(parts["foot"])

    # 1. 轴距与两轮中心（硬约束：两轮中点 x=0，两轮触地线 y=0 => y = -r）
    if wheelbase_ratio is not None:
        wheelbase = r * float(wheelbase_ratio)
    else:
        # 根据车架两轴跨度与车架结构高度比自适应推算紧凑迷你车轴距（典型 3.35r ~ 3.85r）
        f_bbox = frame_info["structBbox"]
        struct_h = max(1.0, float(f_bbox[3] - f_bbox[1] + 1))
        span_h_ratio = frame_info["axleSpanPx"] / struct_h
        wb_factor = _clamp(span_h_ratio * 2.55, 3.35, 3.85)
        wheelbase = round(r * wb_factor, 1)

    rear_wx = -wheelbase * 0.5
    front_wx = wheelbase * 0.5
    wheel_y = -r

    # 2. 车架坐标映射：将车架图像的前后叉端点精准映射至前后轮轴心
    fw_px, fh_px = parts["frame"].features["opaqueSize"]
    rear_ax_x, rear_ax_y = frame_info["rearAxlePx"]
    front_ax_x, front_ax_y = frame_info["frontAxlePx"]
    axle_mid_x = 0.5 * (rear_ax_x + front_ax_x)
    axle_mid_y = 0.5 * (rear_ax_y + front_ax_y)

    s_frame = wheelbase / max(10.0, frame_info["axleSpanPx"])
    frame_w = round(fw_px * s_frame, 1)
    frame_h = round(fh_px * s_frame, 1)

    def frame_px_to_local(fx: float, fy: float) -> tuple[float, float]:
        """将车架裁剪图像素坐标转换到局部坐标系（以两轮触地线 y=0、两轮中点 x=0 为基准）。"""
        lx = (fx - axle_mid_x) * s_frame
        ly = wheel_y + (fy - axle_mid_y) * s_frame
        return lx, ly

    # 车架中心在局部坐标系下的位置（确保前/后叉末端与两轮轴心精确重合）
    frame_cx, frame_cy = frame_px_to_local(fw_px * 0.5, fh_px * 0.5)

    # 3. 映射车座、五通、车把与车灯，并做合理人体/车身几何安全夹紧
    seat_x, seat_y = frame_px_to_local(*frame_info["seatPx"])
    seat_x = round(_clamp(seat_x, rear_wx * 0.72, 0.0), 1)
    seat_y = round(_clamp(seat_y, -r * 3.05, -r * 2.15), 1)

    bb_x, bb_y = frame_px_to_local(*frame_info["bbPx"])
    bb_x = round(_clamp(bb_x, -wheelbase * 0.14, wheelbase * 0.28), 1)
    # 五通位于两轮轴上方与车座下方之间，确保曲柄踩到底时离地有充足安全间隙
    bb_y = round(_clamp(bb_y, seat_y + r * 0.42, -r * 1.28), 1)

    # 曲柄半径：匹配仓鼠短圆小腿比例（约 0.40r ~ 0.46r，并受车座-五通间距约束）
    seat_to_bb = max(12.0, bb_y - seat_y)
    crank_r = round(_clamp(min(r * 0.44, seat_to_bb * 0.46), 8.0, 12.5), 1)
    chainring_r = round(_clamp(frame_info["bbRadiusPx"] * s_frame * 0.95, r * 0.30, r * 0.48), 1)

    hb_x, hb_y = frame_px_to_local(*frame_info["handlebarPx"])
    hb_x = round(_clamp(hb_x, 2.0, front_wx * 0.68), 1)
    hb_y = round(_clamp(hb_y, -r * 3.95, seat_y - r * 0.58), 1)

    hl_x, hl_y = frame_px_to_local(*frame_info["headlampPx"])
    hl_x = round(_clamp(hl_x, hb_x + 4.0, front_wx + r * 0.35), 1)
    hl_y = round(_clamp(hl_y, hb_y + 8.0, wheel_y - r * 0.65), 1)

    # 4. 仓鼠身体双锚点求解：前爪贴合车把 + 臀部稳坐车座 + 严守原图宽高比
    bw_px, bh_px = parts["body"].features["opaqueSize"]
    body_aspect = float(bw_px) / max(1.0, float(bh_px))
    # 坐姿体高与轮径/车架高度保持绘本萌系黄金比例（典型 5.0r ~ 5.7r）
    target_body_h = round(_clamp(max(r * 5.25, frame_h * 1.48), r * 4.8, r * 6.0), 1)
    target_body_w = round(target_body_h * body_aspect, 1)

    paw_y_norm = body_info["pawYNorm"]
    seat_y_norm = body_info["seatSupportYNorm"]

    # 优先让仓鼠前爪纵坐标对齐车把纵坐标（略偏低 2px 呈自然握持感）
    body_y_from_paw = (hb_y + 2.0) - (paw_y_norm - 0.5) * target_body_h
    # 同时检验臀部支撑点是否稳坐车座顶面（允许略下压 6px 让短腿自然垂向踏板）
    body_y_from_seat = (seat_y + 6.0) - (seat_y_norm - 0.5) * target_body_h
    body_y = round(0.65 * body_y_from_paw + 0.35 * body_y_from_seat, 1)
    # 防止仓鼠底部压穿五通或高悬脱离车座
    body_y = round(_clamp(body_y, seat_y - target_body_h * 0.52, bb_y - target_body_h * 0.30), 1)

    # 水平位置：让右侧前爪（约 0.90 宽度处，不含最尖胡须）自然落在车把握持区附近
    paw_x_norm = min(0.92, body_info["pawReachXNorm"] * 0.92)
    body_x = round((hb_x - 2.0) - (paw_x_norm - 0.5) * target_body_w, 1)
    body_x = round(_clamp(body_x, rear_wx * 0.52, hb_x - target_body_w * 0.14), 1)

    # 5. 小腿与小布鞋尺寸及双侧髋部锚点（短萌比例，贴合仓鼠圆润短腿）
    foot_aspect = parts["foot"].features["aspectRatio"]
    foot_h = round(_clamp(r * 0.96, 19.0, 26.0), 1)
    foot_w = round(foot_h * foot_aspect, 1)
    native_foot_angle = foot_info["nativeAxisAngleDeg"]
    # 让小腿自然斜向前下方踩踏（目标腿向量基准角 76°），计算默认角度补偿
    foot_rot_offset = round(76.0 - native_foot_angle, 1)

    near_hip_x = round(body_x + target_body_w * 0.06, 1)
    near_hip_y = round(min(body_y + target_body_h * 0.34, seat_y + 5.0), 1)
    far_hip_x = round(near_hip_x + 7.0, 1)
    far_hip_y = round(near_hip_y - 2.0, 1)

    # 6. 飘动帽带锚点（自动贴合仓鼠后脑/冠帽上沿偏左处）
    ribbon_x = round(body_x + (body_info["ribbonAnchorNorm"][0] - 0.5) * target_body_w, 1)
    ribbon_y = round(body_y + (body_info["ribbonAnchorNorm"][1] - 0.5) * target_body_h, 1)
    ribbon_len = round(_clamp(target_body_w * 0.36, 28.0, 48.0), 1)

    rig: dict[str, Any] = {
        "version": "1.0",
        "coordinateSystem": {
            "origin": "midpoint_between_wheels_at_ground_line",
            "yAxis": "up_negative",
            "angleUnit": "degrees",
            "rotationDirection": "clockwise_forward",
        },
        "scale": round(float(scale), 4),
        "rearWheel": {"x": round(rear_wx, 1), "y": round(wheel_y, 1), "r": round(r, 1)},
        "frontWheel": {"x": round(front_wx, 1), "y": round(wheel_y, 1), "r": round(r, 1)},
        "frame": {
            "x": round(frame_cx, 1),
            "y": round(frame_cy, 1),
            "w": frame_w,
            "h": frame_h,
            "rotation": 0.0,
        },
        "bb": {
            "x": bb_x,
            "y": bb_y,
            "crankR": crank_r,
            "chainringR": chainring_r,
        },
        "seat": {"x": seat_x, "y": seat_y},
        "body": {
            "x": body_x,
            "y": body_y,
            "w": target_body_w,
            "h": target_body_h,
            "rotation": 0.0,
            "pedalBobAmp": 1.2,
            "pedalTiltDeg": 1.6,
        },
        "foot": {
            "x": bb_x,
            "y": bb_y,
            "w": foot_w,
            "h": foot_h,
            "rotationOffset": foot_rot_offset,
            "nativeAxisAngleDeg": round(native_foot_angle, 2),
            "shoeAnchorNorm": foot_info["shoeAnchorNorm"],
            "nearHip": {"x": near_hip_x, "y": near_hip_y},
            "farHip": {"x": far_hip_x, "y": far_hip_y},
            "farAlpha": 0.72,
            "farBrightness": 0.66,
            "anchor": "pedal",
        },
        "handlebar": {"x": hb_x, "y": hb_y},
        "headlamp": {"x": hl_x, "y": hl_y, "glowR": round(_clamp(r * 1.35, 26.0, 40.0), 1)},
        "ribbon": {
            "x": ribbon_x,
            "y": ribbon_y,
            "length": ribbon_len,
            "width": 5.2,
            "color": "#262228",
            "trimColor": "#e6c06c",
        },
        "layerOrder": list(STANDARD_LAYER_ORDER),
        "parts": dict(PART_FILENAMES),
        "analysis": {
            "wheel": wheel_info,
            "frame": frame_info,
            "body": {
                **parts["body"].features,
                **body_info,
            },
            "foot": {
                **parts["foot"].features,
                **foot_info,
            },
            "partSizes": {
                k: {
                    "opaqueSize": p.features["opaqueSize"],
                    "aspectRatio": p.features["aspectRatio"],
                    "centroid": p.features["centroid"],
                    "bottomContact": p.features["bottomContact"],
                }
                for k, p in parts.items()
            },
        },
    }
    return rig


def deep_merge_dict(base: dict[str, Any], patch: dict[str, Any]) -> dict[str, Any]:
    """递归合并 override 字典到目标配置中。"""
    out = copy.deepcopy(base)
    for k, v in patch.items():
        if isinstance(v, dict) and isinstance(out.get(k), dict):
            out[k] = deep_merge_dict(out[k], v)
        else:
            out[k] = copy.deepcopy(v)
    return out


def parse_scalar_value(raw: str) -> Any:
    """将 --set key=val 的字符串值解析为 bool / int / float / str。"""
    text = raw.strip()
    low = text.lower()
    if low == "true":
        return True
    if low == "false":
        return False
    if low == "null":
        return None
    try:
        if "." not in text and "e" not in low:
            return int(text)
        return float(text)
    except ValueError:
        return text


def apply_dot_overrides(rig: dict[str, Any], assignments: list[str]) -> dict[str, Any]:
    """应用形如 body.x=-10.5 的命令行点路径覆盖。"""
    out = copy.deepcopy(rig)
    for expr in assignments:
        if "=" not in expr:
            raise ValueError(f"--set 参数格式错误（应为 key.path=value）: {expr}")
        key_path, raw_val = expr.split("=", 1)
        keys = [k.strip() for k in key_path.split(".") if k.strip()]
        if not keys:
            raise ValueError(f"--set 参数键名为空: {expr}")
        cur: dict[str, Any] = out
        for k in keys[:-1]:
            nxt = cur.get(k)
            if not isinstance(nxt, dict):
                nxt = {}
                cur[k] = nxt
            cur = nxt
        cur[keys[-1]] = parse_scalar_value(raw_val)
    return out


def validate_rig_invariants(rig: dict[str, Any]) -> list[str]:
    """校验标定结果的几何与协议完整性，返回告警列表（空列表表示完美通过）。"""
    warnings: list[str] = []
    rw = rig["rearWheel"]
    fw = rig["frontWheel"]
    if abs((rw["y"] + rw["r"])) > 0.25:
        warnings.append(f"后轮底部未贴合 y=0（y+r={rw['y'] + rw['r']:.2f}）")
    if abs((fw["y"] + fw["r"])) > 0.25:
        warnings.append(f"前轮底部未贴合 y=0（y+r={fw['y'] + fw['r']:.2f}）")
    if abs(rw["x"] + fw["x"]) > 0.25:
        warnings.append(f"两轮中点未对齐 x=0（midX={(rw['x'] + fw['x']) * 0.5:.2f}）")
    if fw["x"] <= rw["x"]:
        warnings.append("前轮 x 必须大于后轮 x")
    if rig["bb"]["crankR"] <= 2.0:
        warnings.append(f"曲柄半径过小: {rig['bb']['crankR']}")
    w_info = rig.get("analysis", {}).get("wheel", {})
    if w_info and not w_info.get("isCircular", True):
        warnings.append(
            f"车轮拆件圆度略偏离正圆（aspect={w_info.get('aspectCircularity')}, "
            f"ecc={w_info.get('eccentricity')}, sectorRatio={w_info.get('sectorRadiusRatio')}）"
        )
    return warnings


# ---------------------------------------------------------------------------
# 四相位踩踏动画 QA 渲染器（严格对齐 hamster-rig.js 图层顺序）
# ---------------------------------------------------------------------------


def draw_dashed_line(
    draw: ImageDraw.ImageDraw,
    p0: tuple[float, float],
    p1: tuple[float, float],
    color: tuple[int, ...],
    width: int = 2,
    dash: float = 10.0,
    gap: float = 6.0,
) -> None:
    """绘制任意角度虚线段。"""
    dx = p1[0] - p0[0]
    dy = p1[1] - p0[1]
    dist = math.hypot(dx, dy)
    if dist < 1e-3:
        return
    ux, uy = dx / dist, dy / dist
    pos = 0.0
    while pos < dist:
        end = min(dist, pos + dash)
        draw.line(
            [
                (p0[0] + ux * pos, p0[1] + uy * pos),
                (p0[0] + ux * end, p0[1] + uy * end),
            ],
            fill=color,
            width=width,
        )
        pos += dash + gap


def draw_dashed_circle(
    draw: ImageDraw.ImageDraw,
    cx: float,
    cy: float,
    radius: float,
    color: tuple[int, ...],
    width: int = 2,
    segments: int = 36,
    duty: float = 0.55,
) -> None:
    """绘制踏板圆周轨迹等 QA 虚线圆。"""
    if radius <= 1.0:
        return
    step = (2.0 * math.pi) / segments
    for i in range(segments):
        a0 = i * step
        a1 = a0 + step * duty
        pts: list[tuple[float, float]] = []
        for s in range(6):
            a = a0 + (a1 - a0) * (s / 5.0)
            pts.append((cx + math.cos(a) * radius, cy + math.sin(a) * radius))
        draw.line(pts, fill=color, width=width)


def draw_crosshair(
    draw: ImageDraw.ImageDraw,
    cx: float,
    cy: float,
    arm: float,
    color: tuple[int, ...],
    width: int = 2,
) -> None:
    """绘制高对比轮轴十字准星。"""
    draw.line([(cx - arm, cy), (cx + arm, cy)], fill=color, width=width)
    draw.line([(cx, cy - arm), (cx, cy + arm)], fill=color, width=width)
    r = max(3, int(round(arm * 0.42)))
    draw.ellipse([cx - r, cy - r, cx + r, cy + r], outline=color, width=max(1, width - 1))


def hex_to_rgb(hex_str: str, fallback: tuple[int, int, int]) -> tuple[int, int, int]:
    """解析 #RRGGBB 颜色字符串。"""
    s = hex_str.strip().lstrip("#")
    if len(s) == 6:
        try:
            return (int(s[0:2], 16), int(s[2:4], 16), int(s[4:6], 16))
        except ValueError:
            return fallback
    return fallback


def composite_headlamp_glow(
    canvas: Image.Image,
    lx: float,
    ly: float,
    radius: float,
) -> Image.Image:
    """以预乘 Alpha 加法混合精确复现 Canvas globalCompositeOperation='lighter' 暖黄车灯光晕。"""
    cw, ch = canvas.size
    r = max(8, int(round(radius)))
    x0 = int(round(lx)) - r
    y0 = int(round(ly)) - r
    x1 = x0 + r * 2
    y1 = y0 + r * 2

    # 计算与画布的交集区域
    cx0 = max(0, x0)
    cy0 = max(0, y0)
    cx1 = min(cw, x1)
    cy1 = min(ch, y1)
    if cx1 <= cx0 or cy1 <= cy0:
        return canvas

    gx = (np.arange(cx0, cx1, dtype=np.float32) - float(lx))[None, :]
    gy = (np.arange(cy0, cy1, dtype=np.float32) - float(ly))[:, None]
    dist = np.hypot(gx, gy) / max(1.0, float(r))
    t = np.clip(1.0 - dist, 0.0, 1.0)

    # 柔和三段高斯型衰减，中心暖白金、中圈琥珀光、边缘平滑消散至 0
    intensity = np.where(t > 0.0, (t ** 2.35), 0.0)
    dst = np.array(canvas, dtype=np.float32)
    roi = dst[cy0:cy1, cx0:cx1]

    roi[..., 0] = np.clip(roi[..., 0] + intensity * 215.0, 0.0, 255.0)
    roi[..., 1] = np.clip(roi[..., 1] + intensity * 168.0, 0.0, 255.0)
    roi[..., 2] = np.clip(roi[..., 2] + intensity * 72.0, 0.0, 255.0)
    dst[cy0:cy1, cx0:cx1] = roi
    return Image.fromarray(dst.astype(np.uint8), mode="RGBA")


def draw_ribbon_layer(
    canvas: Image.Image,
    rig: dict[str, Any],
    pedal_deg: float,
    wheel_deg: float,
    zoom: float,
    body_dy: float,
) -> None:
    """绘制随骑行相位向后飘动的冠帽软带/飘带。"""
    rib = rig["ribbon"]
    sx = rib["x"] * zoom
    sy = (rib["y"] + body_dy) * zoom
    length = float(rib.get("length", 32.0)) * zoom
    width = max(3, int(round(float(rib.get("width", 5.5)) * zoom)))
    main_col = hex_to_rgb(str(rib.get("color", "#262228")), (38, 34, 40))
    trim_col = hex_to_rgb(str(rib.get("trimColor", "#e6c06c")), (230, 192, 108))

    # 随踩踏与轮转相位形成柔和行波
    phase = math.radians(pedal_deg * 1.0 + wheel_deg * 0.18)
    wave1 = math.sin(phase) * length * 0.16
    wave2 = math.sin(phase - 1.1) * length * 0.24

    # 主飘带与副飘带（唐代小幞头双软脚意象）
    overlay = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)

    for idx, (len_k, ang_deg, w_scale) in enumerate(((1.0, 168.0, 1.0), (0.76, 154.0, 0.78))):
        seg_l = length * len_k
        rad = math.radians(ang_deg)
        ux, uy = math.cos(rad), math.sin(rad)
        nx, ny = -uy, ux

        p0 = (sx, sy + idx * width * 0.45)
        p1 = (sx + ux * seg_l * 0.45 + nx * wave1 * 0.5, sy + uy * seg_l * 0.45 + ny * wave1 * 0.5)
        p2 = (sx + ux * seg_l + nx * wave2, sy + uy * seg_l + ny * wave2)

        w0 = width * 0.55 * w_scale
        w1 = width * 0.48 * w_scale
        w2 = width * 0.22 * w_scale

        poly = [
            (p0[0] + nx * w0, p0[1] + ny * w0),
            (p1[0] + nx * w1, p1[1] + ny * w1),
            (p2[0] + nx * w2, p2[1] + ny * w2),
            (p2[0] - nx * w2, p2[1] - ny * w2),
            (p1[0] - nx * w1, p1[1] - ny * w1),
            (p0[0] - nx * w0, p0[1] - ny * w0),
        ]
        draw.polygon(poly, fill=(*main_col, 240), outline=(*trim_col, 235))
        draw.line([p0, p1, p2], fill=(*trim_col, 230), width=max(1, int(round(zoom * 0.75))))

    canvas.alpha_composite(overlay)


def draw_foot_and_pedal_layer(
    canvas: Image.Image,
    foot_img: Image.Image,
    rig: dict[str, Any],
    hip_local: tuple[float, float],
    pedal_local: tuple[float, float],
    zoom: float,
    origin_x: float,
    origin_y: float,
    is_far: bool,
    body_dy: float,
) -> None:
    """绘制近侧/远侧小腿+布鞋与对应曲柄踏板，确保鞋底严丝合缝踩实踏板不悬空。"""
    foot_cfg = rig["foot"]
    bb = rig["bb"]

    def to_px(pt: tuple[float, float]) -> tuple[float, float]:
        return (origin_x + pt[0] * zoom, origin_y + pt[1] * zoom)

    bb_px = to_px((bb["x"], bb["y"]))
    pedal_px = to_px(pedal_local)
    hip_px = to_px((hip_local[0], hip_local[1] + body_dy))

    fw = max(4.0, float(foot_cfg["w"]) * zoom)
    fh = max(4.0, float(foot_cfg["h"]) * zoom)
    resized_foot = foot_img.resize((max(1, int(round(fw))), max(1, int(round(fh)))), Image.Resampling.LANCZOS)

    if is_far:
        resized_foot = attenuate_rgba(
            resized_foot,
            rgb_mult=float(foot_cfg.get("farBrightness", 0.66)),
            alpha_mult=float(foot_cfg.get("farAlpha", 0.72)),
        )

    # 根据髋部 -> 踏板向量计算小腿目标旋转角，结合拆件自身主轴角自动校正
    hip_angle_deg = math.degrees(math.atan2(pedal_px[1] - hip_px[1], pedal_px[0] - hip_px[0]))
    native_deg = float(foot_cfg.get("nativeAxisAngleDeg", 65.0))
    rot_offset = float(foot_cfg.get("rotationOffset", 0.0))
    # 限制小腿极端仰角，保持绘本踩踏姿态柔和自然
    clamped_hip_angle = _clamp(hip_angle_deg, 25.0, 155.0)
    final_rot_deg = (clamped_hip_angle - native_deg) + rot_offset

    rotated_foot = rotate_rgba_cw(resized_foot, final_rot_deg)

    # 将鞋底锚点（默认底部布鞋中心）锁死在踏板中心，旋转时绝不漂浮脱节
    ax_norm, ay_norm = foot_cfg.get("shoeAnchorNorm", [0.55, 0.78])
    anchor_rel_x = (ax_norm - 0.5) * fw
    anchor_rel_y = (ay_norm - 0.5) * fh
    rad = math.radians(final_rot_deg)
    rot_ax_x = anchor_rel_x * math.cos(rad) - anchor_rel_y * math.sin(rad)
    rot_ax_y = anchor_rel_x * math.sin(rad) + anchor_rel_y * math.cos(rad)

    # 鞋底略抬 1.5px 贴合踏板上表面
    foot_cx = pedal_px[0] - rot_ax_x
    foot_cy = pedal_px[1] - rot_ax_y - 1.2 * zoom
    alpha_composite_at(
        canvas,
        rotated_foot,
        foot_cx - rotated_foot.width * 0.5,
        foot_cy - rotated_foot.height * 0.5,
    )

    # 绘制对应侧曲柄臂与踏板横板（踏板盖在鞋底接触线上强化踩实感）
    layer = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(layer)
    if is_far:
        crank_col = (106, 98, 92, 215)
        pedal_fill = (42, 36, 33, 225)
        pedal_edge = (22, 18, 16, 225)
    else:
        crank_col = (176, 166, 154, 255)
        pedal_fill = (46, 39, 34, 255)
        pedal_edge = (232, 214, 186, 220)

    crank_w = max(2, int(round(3.0 * zoom)))
    draw.line([bb_px, pedal_px], fill=(32, 26, 22, 220), width=crank_w + 2)
    draw.line([bb_px, pedal_px], fill=crank_col, width=crank_w)

    pw = 11.5 * zoom
    ph = 3.8 * zoom
    draw.rounded_rectangle(
        [pedal_px[0] - pw * 0.5, pedal_px[1] - ph * 0.5, pedal_px[0] + pw * 0.5, pedal_px[1] + ph * 0.5],
        radius=max(1.0, ph * 0.42),
        fill=pedal_fill,
        outline=pedal_edge,
        width=max(1, int(round(zoom * 0.55))),
    )
    canvas.alpha_composite(layer)


def render_phase_scene(
    parts: dict[str, LoadedPart],
    rig: dict[str, Any],
    pedal_deg: float,
    wheel_deg: float,
    panel_size: tuple[int, int],
    zoom: float = 2.2,
    show_guides: bool = True,
) -> Image.Image:
    """在盛唐夜空青石板底色上按 hamster-rig.js 严格图层顺序渲染单帧骑行骨骼。"""
    pw, ph = panel_size

    # 根据当前 rig 的整体上下左右包围范围自适应微调缩放与原点，保证头顶/帽带/地影完整不裁切
    rw = rig["rearWheel"]
    fw = rig["frontWheel"]
    bb = rig["bb"]
    fr = rig["frame"]
    bd = rig["body"]
    hl = rig["headlamp"]
    rib = rig["ribbon"]

    est_min_x = min(rw["x"] - rw["r"], bd["x"] - bd["w"] * 0.5, rib["x"] - rib.get("length", 32.0)) - 18.0
    est_max_x = max(fw["x"] + fw["r"], hl["x"] + hl.get("glowR", 32.0) * 0.6, bd["x"] + bd["w"] * 0.5) + 18.0
    est_min_y = min(bd["y"] - bd["h"] * 0.5, rib["y"] - 16.0) - 14.0
    est_max_y = 14.0

    top_margin_px = 46.0
    bot_margin_px = 48.0
    side_margin_px = 28.0
    avail_w = max(80.0, pw - side_margin_px * 2)
    avail_h = max(80.0, ph - top_margin_px - bot_margin_px)
    span_x = max(120.0, est_max_x - est_min_x)
    span_y = max(120.0, est_max_y - est_min_y)
    eff_zoom = min(float(zoom), avail_w / span_x, avail_h / span_y)

    mid_x = 0.5 * (est_min_x + est_max_x)
    origin_x = pw * 0.5 - mid_x * eff_zoom
    origin_y = ph - bot_margin_px

    def to_px(lx: float, ly: float) -> tuple[float, float]:
        return (origin_x + lx * eff_zoom, origin_y + ly * eff_zoom)

    # 底层背景：盛唐夜空青石板色 #2b242c
    canvas = Image.new("RGBA", (pw, ph), (*TANG_SLATE_BG, 255))

    # 底层参考线（地面线 y=0 红虚线 + 中心线 + 踏板轨迹虚线圆）
    if show_guides:
        guide_bg = Image.new("RGBA", (pw, ph), (0, 0, 0, 0))
        gd = ImageDraw.Draw(guide_bg)
        # x=0 中轴淡参考线
        draw_dashed_line(gd, (origin_x, 42), (origin_x, ph - 26), (130, 118, 145, 70), width=1, dash=6, gap=6)
        # y=0 地面参考红虚线
        draw_dashed_line(gd, (16, origin_y), (pw - 16, origin_y), (235, 84, 78, 225), width=2, dash=12, gap=6)
        # 踏板圆周轨迹虚线圆
        bb_px = to_px(bb["x"], bb["y"])
        crank_px = bb["crankR"] * eff_zoom
        draw_dashed_circle(gd, bb_px[0], bb_px[1], crank_px, (245, 206, 98, 205), width=2, segments=32, duty=0.56)
        canvas.alpha_composite(guide_bg)

    # 预处理 4 个拆件的紧致透明贴图
    wheel_img = parts["wheel"].cropped_image
    frame_img = parts["frame"].cropped_image
    body_img = parts["body"].cropped_image
    foot_img = parts["foot"].cropped_image

    # 微弱踩踏起伏（与 hamster-rig.js pedalBob 保持同向物理感，幅度克制便于审视贴合精度）
    body_dy = -abs(math.sin(math.radians(pedal_deg))) * float(bd.get("pedalBobAmp", 1.2))
    body_rot = float(bd.get("rotation", 0.0)) + math.sin(math.radians(pedal_deg)) * float(bd.get("pedalTiltDeg", 1.6))

    rad_p = math.radians(pedal_deg)
    near_pedal = (bb["x"] + math.cos(rad_p) * bb["crankR"], bb["y"] + math.sin(rad_p) * bb["crankR"])
    far_pedal = (bb["x"] + math.cos(rad_p + math.pi) * bb["crankR"], bb["y"] + math.sin(rad_p + math.pi) * bb["crankR"])

    near_hip = (float(rig["foot"]["nearHip"]["x"]), float(rig["foot"]["nearHip"]["y"]))
    far_hip = (float(rig["foot"]["farHip"]["x"]), float(rig["foot"]["farHip"]["y"]))

    # =========================================================================
    # 严格按 hamster-rig.js 渲染顺序逐层合成：
    # 1. 地影 -> 2. 远侧暗化腿+远侧踏板 -> 3. 后轮旋转+前轮旋转 -> 4. 车架
    # -> 5. 链盘+近侧曲柄 -> 6. 仓鼠身体+飘动帽带 -> 7. 近侧腿+近侧踏板 -> 8. 车灯暖晕
    # =========================================================================

    # Layer 1: 地影（贴合 y=0 触地线）
    l_shadow = Image.new("RGBA", (pw, ph), (0, 0, 0, 0))
    sd = ImageDraw.Draw(l_shadow)
    sh_cx, sh_cy = to_px((rw["x"] + fw["x"]) * 0.5, 2.0)
    sh_rx = (abs(fw["x"] - rw["x"]) * 0.5 + max(rw["r"], fw["r"]) * 0.88) * eff_zoom
    sh_ry = max(5.5, 6.2 * eff_zoom)
    sd.ellipse([sh_cx - sh_rx, sh_cy - sh_ry, sh_cx + sh_rx, sh_cy + sh_ry], fill=(10, 7, 10, 128))
    sd.ellipse(
        [sh_cx - sh_rx * 0.72, sh_cy - sh_ry * 0.55, sh_cx + sh_rx * 0.72, sh_cy + sh_ry * 0.55],
        fill=(6, 4, 7, 90),
    )
    canvas.alpha_composite(l_shadow)

    # Layer 2: 远侧暗化腿 + 远侧踏板
    draw_foot_and_pedal_layer(
        canvas, foot_img, rig, far_hip, far_pedal, eff_zoom, origin_x, origin_y, is_far=True, body_dy=body_dy
    )

    # Layer 3: 后轮旋转 + 前轮旋转
    wheel_layer = Image.new("RGBA", (pw, ph), (0, 0, 0, 0))
    for w_cfg in (rw, fw):
        w_diam = max(8, int(round(w_cfg["r"] * 2.0 * eff_zoom)))
        w_cx, w_cy = to_px(w_cfg["x"], w_cfg["y"])
        paste_rotated_centered(
            wheel_layer,
            wheel_img,
            w_cx,
            w_cy,
            angle_deg=wheel_deg,
            scale_x=w_diam / max(1, wheel_img.width),
            scale_y=w_diam / max(1, wheel_img.height),
        )
    canvas.alpha_composite(wheel_layer)

    # Layer 4: 车架
    frame_layer = Image.new("RGBA", (pw, ph), (0, 0, 0, 0))
    f_cx, f_cy = to_px(fr["x"], fr["y"])
    paste_rotated_centered(
        frame_layer,
        frame_img,
        f_cx,
        f_cy,
        angle_deg=float(fr.get("rotation", 0.0)),
        scale_x=(fr["w"] * eff_zoom) / max(1, frame_img.width),
        scale_y=(fr["h"] * eff_zoom) / max(1, frame_img.height),
    )
    canvas.alpha_composite(frame_layer)

    # Layer 5: 链条 + 五通链盘 + 近侧曲柄
    chain_layer = Image.new("RGBA", (pw, ph), (0, 0, 0, 0))
    cd = ImageDraw.Draw(chain_layer)
    rw_px = to_px(rw["x"], rw["y"])
    bb_px = to_px(bb["x"], bb["y"])
    near_p_px = to_px(near_pedal[0], near_pedal[1])
    cr_px = max(4.0, float(bb.get("chainringR", 8.0)) * eff_zoom)

    chain_w = max(1, int(round(1.6 * eff_zoom)))
    cd.line([(rw_px[0], rw_px[1] - 3.5 * eff_zoom), (bb_px[0], bb_px[1] - cr_px * 0.76)], fill=(62, 54, 48, 235), width=chain_w)
    cd.line([(rw_px[0], rw_px[1] + 3.5 * eff_zoom), (bb_px[0], bb_px[1] + cr_px * 0.76)], fill=(62, 54, 48, 235), width=chain_w)

    cd.ellipse(
        [bb_px[0] - cr_px, bb_px[1] - cr_px, bb_px[0] + cr_px, bb_px[1] + cr_px],
        fill=(96, 86, 78, 245),
        outline=(44, 34, 28, 255),
        width=max(1, int(round(1.4 * eff_zoom))),
    )
    inner_r = cr_px * 0.62
    cd.ellipse(
        [bb_px[0] - inner_r, bb_px[1] - inner_r, bb_px[0] + inner_r, bb_px[1] + inner_r],
        outline=(176, 162, 144, 210),
        width=max(1, int(round(1.1 * eff_zoom))),
    )
    hub_r = cr_px * 0.30
    cd.ellipse(
        [bb_px[0] - hub_r, bb_px[1] - hub_r, bb_px[0] + hub_r, bb_px[1] + hub_r],
        fill=(218, 202, 178, 255),
        outline=(54, 42, 34, 255),
        width=1,
    )

    crank_w = max(2, int(round(3.0 * eff_zoom)))
    cd.line([bb_px, near_p_px], fill=(40, 32, 26, 240), width=crank_w + 2)
    cd.line([bb_px, near_p_px], fill=(184, 174, 160, 255), width=crank_w)
    canvas.alpha_composite(chain_layer)

    # Layer 6: 仓鼠身体 + 飘动帽带
    body_layer = Image.new("RGBA", (pw, ph), (0, 0, 0, 0))
    b_cx, b_cy = to_px(bd["x"], bd["y"] + body_dy)
    paste_rotated_centered(
        body_layer,
        body_img,
        b_cx,
        b_cy,
        angle_deg=body_rot,
        scale_x=(bd["w"] * eff_zoom) / max(1, body_img.width),
        scale_y=(bd["h"] * eff_zoom) / max(1, body_img.height),
    )
    canvas.alpha_composite(body_layer)
    draw_ribbon_layer(canvas, rig, pedal_deg, wheel_deg, eff_zoom, body_dy)

    # Layer 7: 近侧腿 + 近侧踏板
    draw_foot_and_pedal_layer(
        canvas, foot_img, rig, near_hip, near_pedal, eff_zoom, origin_x, origin_y, is_far=False, body_dy=body_dy
    )

    # Layer 8: 车灯暖晕（预乘 Alpha 加法叠加，通透柔和不遮挡车把）
    hl_px = to_px(hl["x"], hl["y"])
    glow_r_px = float(hl.get("glowR", 32.0)) * eff_zoom
    canvas = composite_headlamp_glow(canvas, hl_px[0], hl_px[1], glow_r_px)

    # 顶层 TA 验收准星叠加（轮轴十字、踏板点、锚点标尺、文字角标）
    if show_guides:
        fg_guide = Image.new("RGBA", (pw, ph), (0, 0, 0, 0))
        fd = ImageDraw.Draw(fg_guide)
        font_sm = load_ui_font(12)
        font_tag = load_ui_font(14)

        # 轮轴十字准星（青色后轮、琥珀前轮）+ 理论触地外圆参考圈
        for w_cfg, col, tag in ((rw, (82, 224, 240, 235), "R"), (fw, (255, 198, 92, 235), "F")):
            wcx, wcy = to_px(w_cfg["x"], w_cfg["y"])
            wr = w_cfg["r"] * eff_zoom
            draw_crosshair(fd, wcx, wcy, max(8.0, eff_zoom * 3.8), col, width=2)
            fd.ellipse([wcx - wr, wcy - wr, wcx + wr, wcy + wr], outline=(*col[:3], 95), width=1)
            fd.text((wcx + 7, wcy - 14), tag, fill=col, font=font_sm)

        # 五通中心小十字 + 近/远踏板圆点标记
        draw_crosshair(fd, bb_px[0], bb_px[1], max(6.0, eff_zoom * 2.4), (245, 206, 98, 230), width=2)
        pr_dot = max(3, int(round(eff_zoom * 1.5)))
        fd.ellipse(
            [near_p_px[0] - pr_dot, near_p_px[1] - pr_dot, near_p_px[0] + pr_dot, near_p_px[1] + pr_dot],
            fill=(108, 240, 148, 245),
            outline=(22, 30, 24, 245),
        )
        far_p_px = to_px(far_pedal[0], far_pedal[1])
        fd.ellipse(
            [far_p_px[0] - pr_dot, far_p_px[1] - pr_dot, far_p_px[0] + pr_dot, far_p_px[1] + pr_dot],
            fill=(240, 132, 118, 225),
            outline=(30, 20, 20, 225),
        )

        # 车座/车把/车灯锚点微标记
        for pt_key, col in (
            ("seat", (222, 164, 126, 220)),
            ("handlebar", (130, 212, 255, 230)),
            ("headlamp", (255, 226, 120, 230)),
        ):
            px, py = to_px(rig[pt_key]["x"], rig[pt_key]["y"])
            r_m = 3
            fd.ellipse([px - r_m, py - r_m, px + r_m, py + r_m], outline=col, width=2)

        # y=0 地面线标注
        fd.text((16, origin_y + 8), "y = 0  ground line", fill=(248, 118, 110, 235), font=font_sm)

        # 底部右侧图例
        fd.text((pw - 266, origin_y + 8), "● 近踏板(绿)  ● 远踏板(红)  ◌ 曲柄圆", fill=(196, 188, 206, 220), font=font_sm)

        # 顶部相位信息栏
        fd.rectangle([0, 0, pw, 36], fill=(28, 23, 31, 230))
        fd.line([(0, 36), (pw, 36)], fill=(94, 82, 102, 220), width=1)
        phase_label = f"pedal={pedal_deg:.0f}°  |  wheel={wheel_deg:.0f}°"
        fd.text((14, 9), phase_label, fill=(248, 236, 206, 255), font=font_tag)

        canvas.alpha_composite(fg_guide)

    return canvas


def build_4phase_qa_sheet(
    parts: dict[str, LoadedPart],
    rig: dict[str, Any],
    output_path: Path,
    zoom: float = 2.2,
    show_guides: bool = True,
    is_mock: bool = False,
) -> Path:
    """渲染 4 个连续踩踏相位并合成为 2x2 QA 验收大图。"""
    panel_w = 680
    panel_h = 540
    gap = 14
    margin = 18
    banner_h = 64

    sheet_w = margin * 2 + panel_w * 2 + gap
    sheet_h = banner_h + margin * 2 + panel_h * 2 + gap
    sheet = Image.new("RGB", (sheet_w, sheet_h), HEADER_BG)
    draw = ImageDraw.Draw(sheet)

    font_title = load_ui_font(20)
    font_sub = load_ui_font(14)
    font_panel = load_ui_font(14)

    rw = rig["rearWheel"]
    fw = rig["frontWheel"]
    wb = abs(fw["x"] - rw["x"])
    w_an = rig.get("analysis", {}).get("wheel", {})
    mock_tag = "  [MOCK TEST]" if is_mock else ""
    title = f"《仓鼠骑游中国史》2D 骨骼标定 · 四相位踩踏 QA 验收拼图{mock_tag}"
    subtitle = (
        f"r={rw['r']:.1f}px | 轴距={wb:.1f}px | scale={rig['scale']} | "
        f"bb=({rig['bb']['x']:.1f}, {rig['bb']['y']:.1f}, crankR={rig['bb']['crankR']:.1f}) | "
        f"wheel ecc={w_an.get('eccentricity', 0.0):.3f} | 底色=#2b242c | "
        f"图层: 地影→远腿→双轮→车架→链盘→身+带→近腿→灯晕"
    )
    draw.text((margin, 11), title, fill=(250, 238, 212), font=font_title)
    draw.text((margin, 39), subtitle, fill=(186, 176, 196), font=font_sub)

    for idx, phase in enumerate(FOUR_PHASES):
        row = idx // 2
        col = idx % 2
        px = margin + col * (panel_w + gap)
        py = banner_h + margin + row * (panel_h + gap)

        panel = render_phase_scene(
            parts=parts,
            rig=rig,
            pedal_deg=float(phase["pedalAngle"]),
            wheel_deg=float(phase["wheelAngle"]),
            panel_size=(panel_w, panel_h),
            zoom=zoom,
            show_guides=show_guides,
        )
        sheet.paste(panel.convert("RGB"), (px, py))
        draw.rectangle([px, py, px + panel_w - 1, py + panel_h - 1], outline=PANEL_BORDER_COLOR, width=2)

        # 右上角中文相位姿态说明条（预留充足字体宽度冗余，右对齐绝不贴边或溢出）
        badge_txt = f"{phase['title']} · {phase['desc']}"
        tb = draw.textbbox((0, 0), badge_txt, font=font_panel)
        tw = int(math.ceil((tb[2] - tb[0]) * 1.12)) + 26
        bx1 = px + panel_w - 10
        bx0 = max(px + 220, bx1 - tw)
        draw.rectangle([bx0, py + 6, bx1, py + 30], fill=(38, 32, 42))
        draw.text((bx0 + 12, py + 9), badge_txt, fill=(242, 206, 126), font=font_panel)

    output_path.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(output_path, format="PNG", optimize=True)
    return output_path


# ---------------------------------------------------------------------------
# 内置合成占位拆件生成器（用于 --dry-run 缺失真图兜底与 --mock-test 自测）
# ---------------------------------------------------------------------------


def generate_mock_parts(mock_dir: Path) -> dict[str, LoadedPart]:
    """在临时目录生成 4 张高仿真透明合成占位拆件并加载，完整检验标定与 QA 渲染管线。"""
    mock_dir.mkdir(parents=True, exist_ok=True)

    # 1. part-wheel.png：512x512 透明底正圆复古车轮（带气门嘴与 8 辐条，便于观察 4 帧旋转）
    w_path = mock_dir / PART_FILENAMES["wheel"]
    im_w = Image.new("RGBA", (512, 512), (0, 0, 0, 0))
    dw = ImageDraw.Draw(im_w)
    cx, cy, r_out = 256, 256, 200
    # 外胎
    dw.ellipse([cx - r_out, cy - r_out, cx + r_out, cy + r_out], fill=(44, 38, 36, 255), outline=(24, 20, 18, 255), width=6)
    # 复古米白轮圈
    r_rim = 166
    dw.ellipse([cx - r_rim, cy - r_rim, cx + r_rim, cy + r_rim], fill=(0, 0, 0, 0), outline=(226, 214, 190, 255), width=18)
    # 透明挖空内胎与外胎之间环（保留轮辐）
    r_inner = 148
    # 先清空内圈再画辐条，保证轮子中间是真实透明的
    mask_ring = Image.new("L", (512, 512), 0)
    dm = ImageDraw.Draw(mask_ring)
    dm.ellipse([cx - r_out, cy - r_out, cx + r_out, cy + r_out], fill=255)
    dm.ellipse([cx - r_inner, cy - r_inner, cx + r_inner, cy + r_inner], fill=0)
    im_w.putalpha(mask_ring)
    dw = ImageDraw.Draw(im_w)
    # 内圈复古米白边线
    dw.ellipse([cx - r_rim, cy - r_rim, cx + r_rim, cy + r_rim], outline=(222, 208, 182, 255), width=16)
    # 8 根复古辐条
    for k in range(8):
        ang = math.radians(k * 45.0)
        x2 = cx + math.cos(ang) * (r_inner - 4)
        y2 = cy + math.sin(ang) * (r_inner - 4)
        dw.line([(cx, cy), (x2, y2)], fill=(196, 186, 170, 255), width=8)
    # 亮金色气门嘴标记（清晰展示旋转角度变化）
    dw.line([(cx, cy - r_inner), (cx, cy - r_inner - 26)], fill=(238, 194, 82, 255), width=10)
    # 朱红轮毂
    dw.ellipse([cx - 34, cy - 34, cx + 34, cy + 34], fill=(166, 48, 36, 255), outline=(44, 28, 22, 255), width=6)
    dw.ellipse([cx - 12, cy - 12, cx + 12, cy + 12], fill=(244, 232, 208, 255))
    im_w.save(w_path, format="PNG")

    # 2. part-bike-frame.png：512x420 透明底复古迷你红车架（空架，含红管架、车座、弯把、链盘）
    f_path = mock_dir / PART_FILENAMES["frame"]
    im_f = Image.new("RGBA", (512, 420), (0, 0, 0, 0))
    df = ImageDraw.Draw(im_f)
    red_main = (196, 52, 38, 255)
    red_dark = (122, 30, 22, 255)
    ink = (48, 30, 22, 255)

    # 关键骨架坐标（车架像素）：后轴(92, 326)，前轴(418, 326)，五通(242, 276)
    # 立管顶(190, 148)，头管顶(364, 122)
    rear_ax = (92, 326)
    front_ax = (418, 326)
    seat_top = (190, 148)
    bb_pt = (242, 276)
    head_top = (364, 122)

    # 前后迷你红色挡泥板弧
    df.arc([36, 260, 152, 376], start=200, end=345, fill=ink, width=22)
    df.arc([36, 260, 152, 376], start=200, end=345, fill=red_main, width=14)
    df.arc([362, 260, 474, 372], start=195, end=340, fill=ink, width=22)
    df.arc([362, 260, 474, 372], start=195, end=340, fill=red_main, width=14)

    def draw_tube(p0: tuple[int, int], p1: tuple[int, int], width: int = 22) -> None:
        df.line([p0, p1], fill=ink, width=width + 10)
        df.line([p0, p1], fill=red_dark, width=width)
        df.line([p0, p1], fill=red_main, width=max(6, width - 8))

    # 后上叉、后下叉、立管、弯梁主梁、下管、前叉、头管
    draw_tube(rear_ax, seat_top, width=16)
    draw_tube(rear_ax, bb_pt, width=16)
    draw_tube(bb_pt, seat_top, width=22)
    draw_tube(seat_top, head_top, width=22)
    draw_tube(bb_pt, (378, 182), width=22)
    draw_tube((378, 182), front_ax, width=18)
    draw_tube((358, 108), (378, 182), width=24)

    # 深褐色复古弹簧车座（位于立管顶上方）
    df.line([seat_top, (184, 122)], fill=(104, 68, 44, 255), width=14)
    df.rounded_rectangle([126, 98, 242, 132], radius=16, fill=(116, 68, 42, 255), outline=ink, width=6)
    df.rounded_rectangle([138, 104, 224, 118], radius=7, fill=(148, 92, 58, 255))

    # 银灰微后掠高挑弯把 + 棕色握把 + 小铜铃
    df.line([head_top, (356, 76), (318, 72), (288, 86)], fill=ink, width=18)
    df.line([head_top, (356, 76), (318, 72), (288, 86)], fill=(214, 206, 192, 255), width=10)
    df.line([(312, 74), (282, 88)], fill=(96, 56, 36, 255), width=16)
    df.pieslice([332, 48, 368, 80], start=180, end=360, fill=(232, 188, 86, 255), outline=ink, width=4)

    # 五通暗金属小链盘
    df.ellipse([bb_pt[0] - 32, bb_pt[1] - 32, bb_pt[0] + 32, bb_pt[1] + 32], fill=(92, 84, 78, 255), outline=ink, width=6)
    df.ellipse([bb_pt[0] - 12, bb_pt[1] - 12, bb_pt[0] + 12, bb_pt[1] + 12], fill=(214, 200, 178, 255))

    im_f.save(f_path, format="PNG")

    # 3. part-hamster-body.png：460x520 透明底坐姿仓鼠（头+圆身+唐风红金袍+双前爪前伸）
    b_path = mock_dir / PART_FILENAMES["body"]
    im_b = Image.new("RGBA", (460, 520), (0, 0, 0, 0))
    db = ImageDraw.Draw(im_b)
    fur = (238, 178, 108, 255)
    fur_light = (252, 232, 202, 255)
    b_ink = (66, 40, 26, 255)
    robe_red = (182, 48, 38, 255)
    gold = (242, 206, 114, 255)

    # 小白绒球短尾
    db.ellipse([18, 344, 72, 396], fill=(248, 240, 224, 255), outline=b_ink, width=6)
    # 远侧耳与近侧耳
    db.ellipse([212, 22, 278, 92], fill=(226, 158, 92, 255), outline=b_ink, width=7)
    db.ellipse([98, 26, 168, 98], fill=(238, 176, 112, 255), outline=b_ink, width=7)
    db.ellipse([114, 42, 152, 82], fill=(244, 174, 164, 255))
    # 圆润无颈糯米团身体轮廓
    db.ellipse([48, 64, 346, 468], fill=fur, outline=b_ink, width=8)
    # 大圆腮帮与奶白面颊
    db.ellipse([142, 166, 344, 286], fill=fur_light)
    # 下半身盛唐红金小袍
    db.pieslice([52, 210, 340, 466], start=350, end=195, fill=robe_red, outline=b_ink, width=7)
    db.rectangle([72, 336, 316, 360], fill=(82, 50, 34, 255), outline=b_ink, width=4)
    db.rectangle([182, 332, 218, 364], fill=gold, outline=b_ink, width=4)
    # 交领金边
    db.line([(162, 276), (218, 326), (274, 272)], fill=gold, width=10)
    # 眼睛、粉鼻、微笑嘴
    db.ellipse([212, 148, 244, 184], fill=(32, 20, 14, 255))
    db.ellipse([224, 154, 234, 164], fill=(255, 255, 255, 255))
    db.ellipse([288, 144, 316, 178], fill=(32, 20, 14, 255))
    db.ellipse([298, 150, 306, 159], fill=(255, 255, 255, 255))
    db.ellipse([264, 178, 292, 198], fill=(234, 128, 122, 255), outline=b_ink, width=4)
    db.arc([244, 192, 274, 220], start=10, end=170, fill=b_ink, width=5)
    db.arc([272, 192, 300, 220], start=10, end=170, fill=b_ink, width=5)
    # 盛唐黑色小幞头
    db.ellipse([112, 34, 268, 92], fill=(42, 38, 44, 255), outline=b_ink, width=6)
    db.ellipse([166, 40, 196, 64], fill=gold)
    # 右侧双前爪（前伸作扶车把状）
    db.ellipse([326, 264, 412, 314], fill=(224, 164, 102, 255), outline=b_ink, width=6)
    db.pieslice([68, 260, 242, 380], start=320, end=70, fill=robe_red, outline=b_ink, width=7)
    db.ellipse([338, 286, 434, 344], fill=(244, 194, 134, 255), outline=b_ink, width=7)
    db.ellipse([398, 298, 432, 332], fill=(246, 176, 166, 255))
    im_b.save(b_path, format="PNG")

    # 4. part-foot.png：256x256 透明底仓鼠短毛小腿 + 小布鞋
    ft_path = mock_dir / PART_FILENAMES["foot"]
    im_ft = Image.new("RGBA", (256, 256), (0, 0, 0, 0))
    dft = ImageDraw.Draw(im_ft)
    # 左上到右下：短毛小腿 + 圆头复古小布鞋
    dft.line([(68, 52), (138, 152)], fill=b_ink, width=64)
    dft.line([(68, 52), (138, 152)], fill=fur, width=48)
    # 小布鞋主体与米白鞋底
    dft.ellipse([96, 126, 218, 214], fill=(78, 52, 38, 255), outline=b_ink, width=8)
    dft.rounded_rectangle([94, 184, 220, 212], radius=12, fill=(238, 226, 204, 255), outline=b_ink, width=6)
    dft.line([(162, 138), (192, 164)], fill=(214, 174, 98, 255), width=7)
    im_ft.save(ft_path, format="PNG")

    return load_all_parts(mock_dir)


def load_all_parts(parts_dir: Path) -> dict[str, LoadedPart]:
    """从指定目录加载全部 4 张透明拆件。"""
    parts: dict[str, LoadedPart] = {}
    for key, filename in PART_FILENAMES.items():
        parts[key] = load_single_part(key, parts_dir / filename)
    return parts


# ---------------------------------------------------------------------------
# CLI 参数解析与主流程
# ---------------------------------------------------------------------------


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="《仓鼠骑游中国史》2D 骨骼自动标定与四相位踩踏动画 QA 验收工具",
        formatter_class=argparse.ArgumentDefaultsHelpFormatter,
    )
    parser.add_argument(
        "--parts-dir",
        type=Path,
        default=DEFAULT_PARTS_DIR,
        help="包含 4 张透明拆件 PNG 的目录",
    )
    parser.add_argument(
        "--rig-out",
        type=Path,
        default=None,
        help="rig.json 输出路径（默认 <parts-dir>/rig.json）",
    )
    parser.add_argument(
        "--qa-out",
        type=Path,
        default=DEFAULT_QA_OUT,
        help="四相位 2x2 QA 拼图输出路径",
    )
    parser.add_argument(
        "--from-rig",
        type=Path,
        default=None,
        help="直接加载已有 rig.json，应用 override 后重渲染 QA 图（跳过视觉重新推算）",
    )
    parser.add_argument(
        "--wheel-radius",
        type=float,
        default=24.0,
        help="标准车轮半径 r（局部坐标系像素）",
    )
    parser.add_argument(
        "--scale",
        type=float,
        default=1.0,
        help="全局缩放系数 scale",
    )
    parser.add_argument(
        "--wheelbase-ratio",
        type=float,
        default=None,
        help="可选：强制指定轴距与轮半径的比值（默认按车架比例自适应推算）",
    )
    parser.add_argument(
        "--override",
        type=Path,
        default=None,
        help="JSON 覆盖文件路径，深度合并微调任意 rig 数值",
    )
    parser.add_argument(
        "--set",
        dest="set_items",
        action="append",
        default=[],
        metavar="KEY.PATH=VALUE",
        help="命令行微调任意字段（可重复多次，如 --set body.x=-12 --set bb.crankR=11）",
    )
    parser.add_argument(
        "--qa-zoom",
        type=float,
        default=2.2,
        help="QA 验收拼图渲染放大倍数",
    )
    parser.add_argument(
        "--no-guides",
        action="store_true",
        help="隐藏 QA 参考线（y=0 红虚线、轮轴十字与踏板虚线圆）",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="预演模式：不覆盖正式目录 rig.json；若拆件尚未存在则自动启用内置合成占位拆件在临时目录自测",
    )
    parser.add_argument(
        "--mock-test",
        action="store_true",
        help="使用内置合成占位拆件在 /tmp/hamster-rig-qa/mock_test/ 运行端到端自测与断言校验",
    )
    return parser.parse_args(argv)


def print_part_diagnostics(parts: dict[str, LoadedPart], rig: dict[str, Any]) -> None:
    """在终端打印清晰的拆件测量与骨骼标定摘要。"""
    print("=== 拆件有效不透明区域视觉特征测量 ===")
    for key in ("body", "frame", "wheel", "foot"):
        f = parts[key].features
        ow, oh = f["opaqueSize"]
        sw, sh = f["sourceSize"]
        bc = f["bottomContact"]
        print(
            f"  - {key:<5s} ({PART_FILENAMES[key]}): src={sw}x{sh} -> opaque={ow}x{oh} "
            f"(aspect={f['aspectRatio']:.3f}, fill={f['fillRatio']:.3f}), "
            f"centroid={f['centroid']}, bottomContact=({bc['x']:.1f}, {bc['y']})"
        )

    w_info = rig["analysis"]["wheel"]
    status = "PASS (接近正圆)" if w_info["isCircular"] else "WARN (偏心率偏高)"
    print(
        f"=== 车轮正圆度检验: {status} ===\n"
        f"  aspectCircularity={w_info['aspectCircularity']:.4f}, "
        f"eccentricity={w_info['eccentricity']:.4f}, "
        f"radialCV={w_info['radialCV']:.4f}, "
        f"sectorRadiusRatio={w_info['sectorRadiusRatio']:.4f}, "
        f"target r={w_info['targetRadius']:.1f}"
    )

    fr_an = rig["analysis"]["frame"]
    print(
        "=== 车架启发式视觉分析 ===\n"
        f"  redRatio={fr_an['redRatio']:.3f}, axleSpanPx={fr_an['axleSpanPx']:.1f}, "
        f"rearAxlePx={fr_an['rearAxlePx']}, frontAxlePx={fr_an['frontAxlePx']}\n"
        f"  seat={fr_an['seatPx']} ({fr_an['seatSource']}), "
        f"handlebar={fr_an['handlebarPx']} ({fr_an['handlebarSource']}), "
        f"bb={fr_an['bbPx']} ({fr_an['bbSource']})"
    )


def run_mock_self_test(args: argparse.Namespace) -> int:
    """端到端模拟自测：生成合成占位拆件 -> 标定 -> override 验证 -> 4 相位 QA 渲染 -> 断言校验。"""
    out_dir = DEFAULT_MOCK_DIR
    out_dir.mkdir(parents=True, exist_ok=True)
    parts = generate_mock_parts(out_dir)

    rig = calibrate_rig(
        parts=parts,
        wheel_radius=args.wheel_radius,
        scale=args.scale,
        wheelbase_ratio=args.wheelbase_ratio,
    )

    # 演示并验证 JSON / CLI override 生效
    override_applied = False
    if args.override is not None:
        patch_data = json.loads(args.override.read_text(encoding="utf-8"))
        rig = deep_merge_dict(rig, patch_data)
        override_applied = True
    if args.set_items:
        rig = apply_dot_overrides(rig, args.set_items)
        override_applied = True

    warnings = validate_rig_invariants(rig)
    print_part_diagnostics(parts, rig)

    rig_path = args.rig_out if args.rig_out is not None else (out_dir / "rig.json")
    qa_path = args.qa_out if args.qa_out != DEFAULT_QA_OUT else (out_dir / "rig_qa_4phase.png")

    rig_path.parent.mkdir(parents=True, exist_ok=True)
    rig_path.write_text(json.dumps(rig, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    build_4phase_qa_sheet(
        parts=parts,
        rig=rig,
        output_path=qa_path,
        zoom=args.qa_zoom,
        show_guides=(not args.no_guides),
        is_mock=True,
    )

    # 关键断言校验
    assert rig["rearWheel"]["y"] + rig["rearWheel"]["r"] == 0.0, "后轮底边未贴合 y=0"
    assert rig["frontWheel"]["y"] + rig["frontWheel"]["r"] == 0.0, "前轮底边未贴合 y=0"
    assert abs(rig["rearWheel"]["x"] + rig["frontWheel"]["x"]) < 1e-6, "两轮中点未居中 x=0"
    assert rig["analysis"]["wheel"]["isCircular"], "合成正圆车轮未通过圆度检验"
    assert rig["layerOrder"] == STANDARD_LAYER_ORDER, "图层顺序协议不一致"
    assert rig_path.exists() and rig_path.stat().st_size > 100, "rig.json 写入异常"
    assert qa_path.exists() and qa_path.stat().st_size > 10_000, "QA 拼图写入异常"

    # 额外验证 --set override 链路（不污染主 rig.json）
    probe = apply_dot_overrides(rig, ["body.x=-15.5", "bb.crankR=11.0"])
    assert probe["body"]["x"] == -15.5 and probe["bb"]["crankR"] == 11.0, "CLI --set override 校验失败"

    print(f"\n[MOCK PASS] 模拟自测全部通过（override_applied={override_applied}）")
    print(f"  - mock rig.json : {rig_path}")
    print(f"  - mock QA 2x2   : {qa_path} ({qa_path.stat().st_size / 1024.0:.1f} KB)")
    if warnings:
        for w in warnings:
            print(f"  [WARN] {w}")
    return 0


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)

    if args.mock_test:
        return run_mock_self_test(args)

    parts_dir: Path = args.parts_dir
    missing = [parts_dir / fname for fname in PART_FILENAMES.values() if not (parts_dir / fname).exists()]

    if missing:
        if args.dry_run:
            print("[INFO] 以下真实拆件尚未存在，自动切换至内置合成占位拆件执行 --dry-run 自测：")
            for p in missing:
                print(f"       missing: {p}")
            return run_mock_self_test(args)
        print("[ERROR] 缺少以下必要透明拆件 PNG：", file=sys.stderr)
        for p in missing:
            print(f"  - {p}", file=sys.stderr)
        print("提示：可先运行 --mock-test 或 --dry-run 验证标定管线。", file=sys.stderr)
        return 2

    # 正常模式或真图就位的 --dry-run
    parts = load_all_parts(parts_dir)
    if args.from_rig is not None:
        rig = json.loads(args.from_rig.read_text(encoding="utf-8"))
        if args.wheel_radius != 24.0:
            rig["rearWheel"]["r"] = round(args.wheel_radius, 1)
            rig["frontWheel"]["r"] = round(args.wheel_radius, 1)
            rig["rearWheel"]["y"] = round(-args.wheel_radius, 1)
            rig["frontWheel"]["y"] = round(-args.wheel_radius, 1)
        if args.scale != 1.0:
            rig["scale"] = round(args.scale, 4)
    else:
        rig = calibrate_rig(
            parts=parts,
            wheel_radius=args.wheel_radius,
            scale=args.scale,
            wheelbase_ratio=args.wheelbase_ratio,
        )

    if args.override is not None:
        patch_data = json.loads(args.override.read_text(encoding="utf-8"))
        rig = deep_merge_dict(rig, patch_data)
    if args.set_items:
        rig = apply_dot_overrides(rig, args.set_items)

    warnings = validate_rig_invariants(rig)
    print_part_diagnostics(parts, rig)

    if args.dry_run:
        qa_path = args.qa_out if args.qa_out != DEFAULT_QA_OUT else Path("/tmp/hamster-rig-qa/rig_qa_4phase_dryrun.png")
        build_4phase_qa_sheet(
            parts=parts,
            rig=rig,
            output_path=qa_path,
            zoom=args.qa_zoom,
            show_guides=(not args.no_guides),
            is_mock=False,
        )
        print(f"\n[DRY-RUN] 未修改正式 {args.rig_out or (parts_dir / 'rig.json')}；QA 预览图已生成: {qa_path}")
        print(json.dumps({k: v for k, v in rig.items() if k != "analysis"}, ensure_ascii=False, indent=2))
        return 0

    rig_out: Path = args.rig_out if args.rig_out is not None else (parts_dir / "rig.json")
    rig_out.parent.mkdir(parents=True, exist_ok=True)
    rig_out.write_text(json.dumps(rig, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    build_4phase_qa_sheet(
        parts=parts,
        rig=rig,
        output_path=args.qa_out,
        zoom=args.qa_zoom,
        show_guides=(not args.no_guides),
        is_mock=False,
    )

    print("\n[OK] 骨骼标定与四相位 QA 拼图已完成：")
    print(f"  - rig.json : {rig_out}")
    print(f"  - QA 2x2   : {args.qa_out} ({args.qa_out.stat().st_size / 1024.0:.1f} KB)")
    if warnings:
        print("  [校验告警]")
        for w in warnings:
            print(f"    * {w}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
