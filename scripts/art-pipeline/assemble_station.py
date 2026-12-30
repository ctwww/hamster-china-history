#!/usr/bin/env python3
"""《仓鼠骑游中国史》工业级单站自动装配与全检脚本。

仅依赖 Python 3.11 标准库 + Pillow + NumPy，无需 OpenCV / SciPy / Node 第三方包。

功能概览：
  1. 第 25 站保护红线：默认拒绝 `--station 25-kaiguo`，防止误覆盖压轴站（除非显式传入 `--allow-finale`）。
  2. 原图批量预处理（`--process-raw`）：自动调用同目录 `process_assets.py`，对
     `art-raw/<stationId>/` 下的原图批量抠图、去水印、裁剪、输出到 `assets/stations/<stationId>/`
     并生成双底 QA 拼图。
  3. 资产完整性校验：检查 `assets/stations/<stationId>/scene.json` 引用的
     `sky` / `farPanorama` / `streetGrounding` / `props` / `npcs` / `far` / `layers` / `foreground`
     文件 100% 存在且能被 Pillow 正常解码，并通过 NumPy 检查像素非空健康度。
  4. 巡游与 Tag 同步校验：核对站点所有带 `patrolId` 的热点在 `scene.json` 中均存在对应的
     `patrolId` 物件，且 `scene.json` 与热点中均无遗留 `%` 取模瞬移写法。
  5. 四维热点校验：解析站点基础配置、casts.js 与 upgrades 升级插件，统计
     `person / object / scene / event` 四类数量，并校验所有热点坐标严格落在 `0 .. panoramaWidth` 内。
"""

from __future__ import annotations

import argparse
import ast
import json
import math
import operator
import re
import subprocess
import sys
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any

import numpy as np
from PIL import Image, UnidentifiedImageError


# ---------------------------------------------------------------------------
# 常量与数据结构
# ---------------------------------------------------------------------------

PROTECTED_FINALE_IDS = frozenset({"25-kaiguo", "25"})
IMAGE_EXTS = (".png", ".webp", ".jpg", ".jpeg")
RAW_IMAGE_EXTS = {".png", ".jpg", ".jpeg", ".webp"}

VALID_CATEGORIES = ("person", "object", "scene", "event")
DEFAULT_PANORAMA_WIDTH = 7680

# 与 src/ui/hud.js L706-711 严格一致的旧热点 category 回退推断规则
RE_PERSON_KIND = re.compile(r"人物|群星|群像|帝王|名臣")
RE_EVENT_KIND = re.compile(r"事件|典故|佳话|大朝会|盟誓|战役|变法|起义|仪式|革命|觉醒|转折")
RE_SCENE_KIND = re.compile(r"地标|城|宫|诗史|史实|江山|建筑|工程")

# 仅允许基础四则算术的安全 AST 运算符
_SAFE_BINOPS: dict[type[ast.operator], Any] = {
    ast.Add: operator.add,
    ast.Sub: operator.sub,
    ast.Mult: operator.mul,
    ast.Div: operator.truediv,
}
_SAFE_UNARYOPS: dict[type[ast.unaryop], Any] = {
    ast.UAdd: operator.pos,
    ast.USub: operator.neg,
}


@dataclass
class Issue:
    """单条质检记录。"""

    level: str  # "FAIL" | "WARN" | "INFO" | "PASS"
    code: str
    message: str
    context: dict[str, Any] = field(default_factory=dict)


@dataclass
class HotspotRecord:
    """解析后的站点热点结构。"""

    label: str
    category: str
    inferred_category: bool
    kind: str
    source_file: str
    pos: tuple[float, float] | None = None
    anchor_layer: str | None = None
    anchor_x: float | None = None
    anchor_y: float | None = None
    patrol_id: str | None = None
    has_modulo_drift: bool = False
    raw_drift: str | None = None


@dataclass
class StationMeta:
    """从 JS 源码与配置中汇总解析出的站点元数据。"""

    station_id: str
    panorama_width: int
    panorama_sources: dict[str, int] = field(default_factory=dict)
    hotspots: list[HotspotRecord] = field(default_factory=list)
    upgrade_patrols: list[dict[str, Any]] = field(default_factory=list)
    source_files: list[str] = field(default_factory=list)


@dataclass
class CheckSectionResult:
    """单项红线校验结果。"""

    name: str
    passed: bool
    summary: str
    issues: list[Issue] = field(default_factory=list)
    metrics: dict[str, Any] = field(default_factory=dict)


# ---------------------------------------------------------------------------
# 轻量级 JS 词法与对象提取工具（纯 Python，零外部依赖）
# ---------------------------------------------------------------------------


def strip_js_comments_preserve_strings(src: str) -> str:
    """移除 JS 注释但完整保留字符串字面量与字符偏移（替换为空格维持结构清晰）。"""
    out: list[str] = []
    i = 0
    n = len(src)
    in_quote: str | None = None

    while i < n:
        ch = src[i]
        nxt = src[i + 1] if i + 1 < n else ""

        if in_quote is not None:
            out.append(ch)
            if ch == "\\" and i + 1 < n:
                out.append(nxt)
                i += 2
                continue
            if ch == in_quote:
                in_quote = None
            i += 1
            continue

        if ch in ("'", '"', "`"):
            in_quote = ch
            out.append(ch)
            i += 1
            continue

        if ch == "/" and nxt == "/":
            while i < n and src[i] != "\n":
                out.append(" ")
                i += 1
            continue

        if ch == "/" and nxt == "*":
            out.append("  ")
            i += 2
            while i < n:
                if src[i] == "*" and i + 1 < n and src[i + 1] == "/":
                    out.append("  ")
                    i += 2
                    break
                out.append("\n" if src[i] == "\n" else " ")
                i += 1
            continue

        out.append(ch)
        i += 1

    return "".join(out)


def find_matching_delim(text: str, open_idx: int, open_ch: str, close_ch: str) -> int:
    """从 open_idx（指向 open_ch）出发寻找配对闭合符号索引，跳过字符串字面量。"""
    depth = 0
    i = open_idx
    n = len(text)
    in_quote: str | None = None

    while i < n:
        ch = text[i]
        if in_quote is not None:
            if ch == "\\" and i + 1 < n:
                i += 2
                continue
            if ch == in_quote:
                in_quote = None
            i += 1
            continue

        if ch in ("'", '"', "`"):
            in_quote = ch
            i += 1
            continue

        if ch == open_ch:
            depth += 1
        elif ch == close_ch:
            depth -= 1
            if depth == 0:
                return i
        i += 1
    return -1


def split_top_level_items(array_body: str) -> list[str]:
    """按顶层逗号切分 JS 数组/对象内部元素，正确处理嵌套括号与字符串。"""
    items: list[str] = []
    cur_start = 0
    depth_brace = 0
    depth_bracket = 0
    depth_paren = 0
    in_quote: str | None = None
    i = 0
    n = len(array_body)

    while i < n:
        ch = array_body[i]
        if in_quote is not None:
            if ch == "\\" and i + 1 < n:
                i += 2
                continue
            if ch == in_quote:
                in_quote = None
            i += 1
            continue

        if ch in ("'", '"', "`"):
            in_quote = ch
        elif ch == "{":
            depth_brace += 1
        elif ch == "}":
            depth_brace = max(0, depth_brace - 1)
        elif ch == "[":
            depth_bracket += 1
        elif ch == "]":
            depth_bracket = max(0, depth_bracket - 1)
        elif ch == "(":
            depth_paren += 1
        elif ch == ")":
            depth_paren = max(0, depth_paren - 1)
        elif ch == "," and depth_brace == 0 and depth_bracket == 0 and depth_paren == 0:
            piece = array_body[cur_start:i].strip()
            if piece:
                items.append(piece)
            cur_start = i + 1
        i += 1

    tail = array_body[cur_start:].strip()
    if tail:
        items.append(tail)
    return items


def extract_top_level_property_slice(obj_text: str, prop_name: str) -> tuple[int, int] | None:
    """在 JS 对象字面量 `{ ... }` 的顶层查找指定属性名的值起止区间。"""
    # 定位最外层 { ... } 内部
    lbrace = obj_text.find("{")
    if lbrace == -1:
        return None
    rbrace = find_matching_delim(obj_text, lbrace, "{", "}")
    if rbrace == -1:
        return None

    body = obj_text[lbrace + 1 : rbrace]
    depth_brace = 0
    depth_bracket = 0
    depth_paren = 0
    in_quote: str | None = None
    i = 0
    n = len(body)
    prop_pat = re.compile(rf"(?:^|[,{{\s])(?:{re.escape(prop_name)}|['\"]{re.escape(prop_name)}['\"])\s*:\s*")

    while i < n:
        ch = body[i]
        if in_quote is not None:
            if ch == "\\" and i + 1 < n:
                i += 2
                continue
            if ch == in_quote:
                in_quote = None
            i += 1
            continue

        if ch in ("'", '"', "`"):
            in_quote = ch
            i += 1
            continue

        if depth_brace == 0 and depth_bracket == 0 and depth_paren == 0:
            m = prop_pat.match(body, i)
            if m:
                val_start = lbrace + 1 + m.end()
                # 跳过值前空白
                while val_start < len(obj_text) and obj_text[val_start].isspace():
                    val_start += 1
                if val_start >= len(obj_text):
                    return None
                first_ch = obj_text[val_start]
                if first_ch in "{[":
                    close_ch = "}" if first_ch == "{" else "]"
                    val_end = find_matching_delim(obj_text, val_start, first_ch, close_ch)
                    if val_end != -1:
                        return (val_start, val_end + 1)
                # 扫描到顶层逗号或结束
                j = val_start
                iq: str | None = None
                db = dbk = dp = 0
                while j < len(obj_text):
                    c = obj_text[j]
                    if iq is not None:
                        if c == "\\" and j + 1 < len(obj_text):
                            j += 2
                            continue
                        if c == iq:
                            iq = None
                        j += 1
                        continue
                    if c in ("'", '"', "`"):
                        iq = c
                    elif c == "{":
                        db += 1
                    elif c == "}":
                        if db == 0:
                            break
                        db -= 1
                    elif c == "[":
                        dbk += 1
                    elif c == "]":
                        dbk = max(0, dbk - 1)
                    elif c == "(":
                        dp += 1
                    elif c == ")":
                        dp = max(0, dp - 1)
                    elif c == "," and db == 0 and dbk == 0 and dp == 0:
                        break
                    j += 1
                return (val_start, j)

        if ch == "{":
            depth_brace += 1
        elif ch == "}":
            depth_brace = max(0, depth_brace - 1)
        elif ch == "[":
            depth_bracket += 1
        elif ch == "]":
            depth_bracket = max(0, depth_bracket - 1)
        elif ch == "(":
            depth_paren += 1
        elif ch == ")":
            depth_paren = max(0, depth_paren - 1)
        i += 1

    return None


def safe_eval_numeric_expr(expr: str) -> float | None:
    """安全求值简单算术数字表达式（如 `1280 + 418`、`0.56`、`5120 / 2`）。"""
    cleaned = expr.strip()
    if not cleaned:
        return None
    # 允许末尾多余逗号或括号空白
    try:
        tree = ast.parse(cleaned, mode="eval")
    except SyntaxError:
        return None

    def _eval(node: ast.AST) -> float:
        if isinstance(node, ast.Expression):
            return _eval(node.body)
        if isinstance(node, ast.Constant) and isinstance(node.value, (int, float)) and not isinstance(node.value, bool):
            return float(node.value)
        if isinstance(node, ast.UnaryOp) and type(node.op) in _SAFE_UNARYOPS:
            return float(_SAFE_UNARYOPS[type(node.op)](_eval(node.operand)))
        if isinstance(node, ast.BinOp) and type(node.op) in _SAFE_BINOPS:
            right = _eval(node.right)
            if isinstance(node.op, ast.Div) and right == 0:
                raise ValueError("division by zero")
            return float(_SAFE_BINOPS[type(node.op)](_eval(node.left), right))
        raise ValueError(f"unsupported AST node: {type(node).__name__}")

    try:
        val = _eval(tree)
        return val if math.isfinite(val) else None
    except Exception:
        return None


def unquote_js_string(raw: str) -> str | None:
    """解析单/双引号 JS 字符串字面量。"""
    s = raw.strip()
    if len(s) >= 2 and s[0] == s[-1] and s[0] in ("'", '"'):
        inner = s[1:-1]
        # 反转义常见转义字符
        inner = inner.replace("\\'", "'").replace('\\"', '"').replace("\\\\", "\\")
        return inner
    return None


def infer_hotspot_category(kind: str) -> str:
    """与 src/ui/hud.js 保持 100% 一致的 category 推断规则。"""
    if RE_PERSON_KIND.search(kind):
        return "person"
    if RE_EVENT_KIND.search(kind):
        return "event"
    if RE_SCENE_KIND.search(kind):
        return "scene"
    return "object"


def detect_modulo_drift_in_hotspot(hotspot_src: str) -> tuple[bool, str | None]:
    """检测热点对象中是否存在遗留的 `%` 取模瞬移 drift 写法。"""
    drift_slice = extract_top_level_property_slice(hotspot_src, "drift")
    if drift_slice is not None:
        expr = hotspot_src[drift_slice[0] : drift_slice[1]].strip()
        if "%" in expr:
            return True, expr
    # 同时检查 anchor 内部是否嵌套了 drift
    anchor_slice = extract_top_level_property_slice(hotspot_src, "anchor")
    if anchor_slice is not None:
        anchor_src = hotspot_src[anchor_slice[0] : anchor_slice[1]]
        nested_drift = extract_top_level_property_slice(anchor_src, "drift")
        if nested_drift is not None:
            expr = anchor_src[nested_drift[0] : nested_drift[1]].strip()
            if "%" in expr:
                return True, expr
    return False, None


def parse_single_hotspot(hotspot_src: str, source_file: str) -> HotspotRecord | None:
    """将单个 JS 热点对象源码解析为 HotspotRecord。"""
    label_slice = extract_top_level_property_slice(hotspot_src, "label")
    label = unquote_js_string(hotspot_src[label_slice[0] : label_slice[1]]) if label_slice else None
    if not label:
        return None

    kind_slice = extract_top_level_property_slice(hotspot_src, "kind")
    kind = (unquote_js_string(hotspot_src[kind_slice[0] : kind_slice[1]]) or "") if kind_slice else ""

    cat_slice = extract_top_level_property_slice(hotspot_src, "category")
    explicit_cat = unquote_js_string(hotspot_src[cat_slice[0] : cat_slice[1]]) if cat_slice else None
    if explicit_cat in VALID_CATEGORIES:
        category = explicit_cat
        inferred = False
    else:
        category = infer_hotspot_category(kind)
        inferred = True

    # 解析 pos: [rx, ry]
    pos_val: tuple[float, float] | None = None
    pos_slice = extract_top_level_property_slice(hotspot_src, "pos")
    if pos_slice is not None:
        pos_text = hotspot_src[pos_slice[0] : pos_slice[1]].strip()
        if pos_text.startswith("[") and pos_text.endswith("]"):
            parts = split_top_level_items(pos_text[1:-1])
            if len(parts) >= 2:
                rx = safe_eval_numeric_expr(parts[0])
                ry = safe_eval_numeric_expr(parts[1])
                if rx is not None and ry is not None:
                    pos_val = (rx, ry)

    # 解析 anchor: { layer, x, y, patrolId, drift }
    anchor_layer: str | None = None
    anchor_x: float | None = None
    anchor_y: float | None = None
    patrol_id: str | None = None
    anchor_slice = extract_top_level_property_slice(hotspot_src, "anchor")
    if anchor_slice is not None:
        anchor_text = hotspot_src[anchor_slice[0] : anchor_slice[1]]
        layer_sl = extract_top_level_property_slice(anchor_text, "layer")
        if layer_sl is not None:
            anchor_layer = unquote_js_string(anchor_text[layer_sl[0] : layer_sl[1]])

        x_sl = extract_top_level_property_slice(anchor_text, "x")
        if x_sl is not None:
            anchor_x = safe_eval_numeric_expr(anchor_text[x_sl[0] : x_sl[1]])

        y_sl = extract_top_level_property_slice(anchor_text, "y")
        if y_sl is not None:
            anchor_y = safe_eval_numeric_expr(anchor_text[y_sl[0] : y_sl[1]])

        pid_sl = extract_top_level_property_slice(anchor_text, "patrolId")
        if pid_sl is not None:
            patrol_id = unquote_js_string(anchor_text[pid_sl[0] : pid_sl[1]])

    has_mod, raw_drift = detect_modulo_drift_in_hotspot(hotspot_src)

    return HotspotRecord(
        label=label,
        category=category,
        inferred_category=inferred,
        kind=kind,
        source_file=source_file,
        pos=pos_val,
        anchor_layer=anchor_layer,
        anchor_x=anchor_x,
        anchor_y=anchor_y,
        patrol_id=patrol_id,
        has_modulo_drift=has_mod,
        raw_drift=raw_drift,
    )


def parse_hotspots_array(array_text: str, source_file: str) -> list[HotspotRecord]:
    """解析 JS 热点数组字面量 `[ {...}, {...} ]`。"""
    s = array_text.strip()
    if not (s.startswith("[") and s.endswith("]")):
        return []
    records: list[HotspotRecord] = []
    for item_src in split_top_level_items(s[1:-1]):
        if not item_src.startswith("{"):
            continue
        rec = parse_single_hotspot(item_src, source_file)
        if rec is not None:
            records.append(rec)
    return records


def extract_station_blocks_from_js(
    js_text: str,
    station_id: str,
    source_file: str,
) -> list[tuple[str, str]]:
    """从单个 JS 文件中提取与 `station_id` 相关的所有对象字面量块。

    返回 `(kind_tag, object_literal_text)` 列表，其中 `kind_tag` 标识来源类型：
      - `"station"`: `registerStation({ id: '<stationId>', ... })`
      - `"patch"`:   `registerStationPatch('<stationId>', { ... })`
      - `"upgrade"`: `registerStationUpgrade('<stationId>', { ... })`
      - `"cast"`:    `casts.js` 中的 `'<stationId>': { ... }`
    """
    clean = strip_js_comments_preserve_strings(js_text)
    escaped = re.escape(station_id)
    results: list[tuple[str, str]] = []

    # 1. registerStationPatch('<id>', { ... }) / registerStationUpgrade('<id>', { ... })
    patch_re = re.compile(
        rf"\b(registerStationPatch|registerStationUpgrade)\s*\(\s*['\"]{escaped}['\"]\s*,\s*\{{"
    )
    for m in patch_re.finditer(clean):
        brace_idx = m.end() - 1
        end_idx = find_matching_delim(clean, brace_idx, "{", "}")
        if end_idx != -1:
            results.append(("patch", clean[brace_idx : end_idx + 1]))

    # 2. registerStation({ ... id: '<id>' ... })
    reg_re = re.compile(r"\bregisterStation\s*\(\s*\{")
    id_val_re = re.compile(rf"^['\"]{escaped}['\"]$")
    for m in reg_re.finditer(clean):
        brace_idx = m.end() - 1
        end_idx = find_matching_delim(clean, brace_idx, "{", "}")
        if end_idx != -1:
            block = clean[brace_idx : end_idx + 1]
            id_slice = extract_top_level_property_slice(block, "id")
            if id_slice is not None and id_val_re.match(block[id_slice[0] : id_slice[1]].strip()):
                results.append(("station", block))

    # 3. casts.js 字典条目：'<id>': { ... }
    if Path(source_file).name == "casts.js":
        cast_re = re.compile(rf"['\"]{escaped}['\"]\s*:\s*\{{")
        for m in cast_re.finditer(clean):
            brace_idx = m.end() - 1
            end_idx = find_matching_delim(clean, brace_idx, "{", "}")
            if end_idx != -1:
                results.append(("cast", clean[brace_idx : end_idx + 1]))

    return results


def parse_station_lengths(project_root: Path) -> dict[str, int]:
    """从 src/content/station-lengths.js 解析各站默认 panoramaWidth。"""
    lengths_file = project_root / "src" / "content" / "station-lengths.js"
    widths: dict[str, int] = {}
    if not lengths_file.is_file():
        return widths
    text = strip_js_comments_preserve_strings(lengths_file.read_text(encoding="utf-8"))
    pat = re.compile(
        r"id\s*:\s*['\"]([0-9a-zA-Z_-]+)['\"][^}]*?panoramaWidth\s*:\s*([0-9\s\*]+)"
    )
    for m in pat.finditer(text):
        sid = m.group(1)
        val = safe_eval_numeric_expr(m.group(2))
        if val is not None and val > 0:
            widths[sid] = int(round(val))
    return widths


def collect_station_meta(project_root: Path, station_id: str) -> StationMeta:
    """汇总扫描全仓库 JS 配置中关于目标站点的宽度、热点与巡游声明。"""
    src_root = project_root / "src" / "content"
    candidate_files: list[Path] = []

    # 1. 基础站点文件（act*.js 及 act*/*.js）
    stations_dir = src_root / "stations"
    if stations_dir.is_dir():
        for p in sorted(stations_dir.rglob("*.js")):
            if p.name != "index.js":
                candidate_files.append(p)

    # 2. casts.js
    casts_file = src_root / "casts.js"
    if casts_file.is_file():
        candidate_files.append(casts_file)

    # 3. upgrades/<stationId>.js（优先精准定位，再补充扫描其余文件防止命名变体）
    upgrades_dir = src_root / "upgrades"
    upgrade_file = upgrades_dir / f"{station_id}.js"
    if upgrade_file.is_file():
        candidate_files.append(upgrade_file)
    elif upgrades_dir.is_dir():
        for p in sorted(upgrades_dir.glob("*.js")):
            if p.name != "index.js":
                candidate_files.append(p)

    # 4. extensions/*.js
    ext_dir = src_root / "extensions"
    if ext_dir.is_dir():
        for p in sorted(ext_dir.glob("*.js")):
            if p.name != "index.js":
                candidate_files.append(p)

    layout_defaults = parse_station_lengths(project_root)
    meta = StationMeta(
        station_id=station_id,
        panorama_width=layout_defaults.get(station_id, DEFAULT_PANORAMA_WIDTH),
    )

    # 先处理基础站，再处理 casts，再处理 upgrades，最后处理 extensions（与运行时合并顺序一致）
    def _priority(p: Path) -> tuple[int, str]:
        parts = set(p.parts)
        if "stations" in parts:
            return (1, str(p))
        if p.name == "casts.js":
            return (2, str(p))
        if "upgrades" in parts:
            return (3, str(p))
        return (4, str(p))

    candidate_files.sort(key=_priority)

    merged_hotspots: list[HotspotRecord] = []

    for file_path in candidate_files:
        text = file_path.read_text(encoding="utf-8")
        if station_id not in text:
            continue
        rel_path = str(file_path.relative_to(project_root))
        blocks = extract_station_blocks_from_js(text, station_id, rel_path)
        if not blocks:
            continue

        meta.source_files.append(rel_path)
        for kind_tag, block in blocks:
            # 提取 panoramaWidth
            pw_slice = extract_top_level_property_slice(block, "panoramaWidth")
            if pw_slice is not None:
                pw_val = safe_eval_numeric_expr(block[pw_slice[0] : pw_slice[1]])
                if pw_val is not None and pw_val > 0:
                    pw_int = int(round(pw_val))
                    meta.panorama_width = pw_int
                    meta.panorama_sources[rel_path] = pw_int

            # 提取 patrols 清单（来自 upgrade 插件）
            patrols_slice = extract_top_level_property_slice(block, "patrols")
            if patrols_slice is not None:
                meta.upgrade_patrols.extend(parse_hotspots_array(block[patrols_slice[0] : patrols_slice[1]], rel_path))

            # 检查是否显式声明 replaceHotspots: true
            replace_slice = extract_top_level_property_slice(block, "replaceHotspots")
            replace_flag = False
            if replace_slice is not None:
                raw_flag = block[replace_slice[0] : replace_slice[1]].strip().lower()
                replace_flag = raw_flag == "true"

            hs_slice = extract_top_level_property_slice(block, "hotspots")
            extra_slice = extract_top_level_property_slice(block, "extraHotspots")
            replace_arr_slice = extract_top_level_property_slice(block, "replaceHotspots")

            incoming: list[HotspotRecord] = []
            if replace_arr_slice is not None and block[replace_arr_slice[0] : replace_arr_slice[1]].strip().startswith("["):
                incoming.extend(parse_hotspots_array(block[replace_arr_slice[0] : replace_arr_slice[1]], rel_path))
                replace_flag = True
            if hs_slice is not None:
                incoming.extend(parse_hotspots_array(block[hs_slice[0] : hs_slice[1]], rel_path))
            if extra_slice is not None:
                incoming.extend(parse_hotspots_array(block[extra_slice[0] : extra_slice[1]], rel_path))

            if not incoming:
                continue

            if kind_tag == "station":
                merged_hotspots = list(incoming)
            elif replace_flag:
                merged_hotspots = list(incoming)
            else:
                # 与 upgrades/index.js mergeUpgradeHotspots 一致：按 label 原位更新或追加
                for item in incoming:
                    idx = next((i for i, h in enumerate(merged_hotspots) if h.label == item.label), -1)
                    if idx != -1:
                        merged_hotspots[idx] = item
                    else:
                        merged_hotspots.append(item)

    meta.hotspots = merged_hotspots
    return meta


# ---------------------------------------------------------------------------
# 红线 4：第 25 站保护红线
# ---------------------------------------------------------------------------


def guard_finale_station(station_id: str, allow_finale: bool) -> CheckSectionResult:
    """绝不允许 `--station 25-kaiguo` 在未显式授权时被误传入覆盖或自动装配。"""
    normalized = station_id.strip().lower()
    if normalized in PROTECTED_FINALE_IDS and not allow_finale:
        return CheckSectionResult(
            name="第 25 站保护红线",
            passed=False,
            summary="已阻断：第 25 站（25-kaiguo）为受保护压轴站，默认按原样保留，禁止覆盖或自动装配。",
            issues=[
                Issue(
                    level="FAIL",
                    code="FINALE_PROTECTED",
                    message=(
                        "第 25 站（25-kaiguo）受硬保护红线拦截：默认按原样保留，绝不允许误覆盖。"
                        "如确需显式质检或装配，请追加参数 `--allow-finale`。"
                    ),
                    context={"station": station_id},
                )
            ],
        )

    if normalized in PROTECTED_FINALE_IDS and allow_finale:
        return CheckSectionResult(
            name="第 25 站保护红线",
            passed=True,
            summary="已通过（显式传入 --allow-finale 解锁放行）。",
            issues=[
                Issue(
                    level="WARN",
                    code="FINALE_OVERRIDE_ACTIVE",
                    message="检测到 --allow-finale，已显式放行第 25 站操作，请谨慎核对所有写入与校验结果。",
                    context={"station": station_id},
                )
            ],
        )

    return CheckSectionResult(
        name="第 25 站保护红线",
        passed=True,
        summary=f"通过：目标站点 `{station_id}` 非第 25 站受保护对象。",
    )


# ---------------------------------------------------------------------------
# 原图批量预处理（--process-raw）
# ---------------------------------------------------------------------------


def _infer_raw_group(img_path: Path, raw_root: Path) -> tuple[str, str]:
    """根据原图相对路径与文件名推断 (process_assets_mode, relative_output_subdir)。

    返回 mode ∈ {"scene-bg", "npc", "prop", "hamster", "hamster-wheel"}，
    以及输出目录相对于 `assets/stations/<stationId>/` 的子路径（空串表示站点根目录）。
    """
    rel = img_path.relative_to(raw_root)
    top_dir = rel.parts[0].lower() if len(rel.parts) > 1 else ""
    stem = img_path.stem.lower()

    if top_dir in ("bg", "sky", "background", "far-panorama"):
        return ("scene-bg", "")
    if top_dir in ("npc", "npcs", "cast", "chars", "characters"):
        return ("npc", "npcs")
    if top_dir in ("prop", "props"):
        return ("prop", "props")
    if top_dir in ("grounding", "street-grounding", "street"):
        return ("prop", "props")
    if top_dir in ("fg", "foreground"):
        return ("prop", "foreground")
    if top_dir in ("hamster",):
        return ("hamster", "hamster")

    # 根目录平铺文件：按文件名前缀/关键词精准路由
    if stem.startswith(("bg-", "bg_", "sky-", "sky_", "far-panorama", "scene-bg")) or stem in ("bg", "sky", "panorama"):
        return ("scene-bg", "")
    if "wheel" in stem and "hamster" in stem:
        return ("hamster-wheel", "hamster")
    if stem.startswith(("npc-", "npc_", "char-", "person-")):
        return ("npc", "npcs")
    if stem.startswith(("fg-", "foreground-")):
        return ("prop", "foreground")
    return ("prop", "props")


def run_process_raw(
    project_root: Path,
    station_id: str,
    *,
    padding: int = 6,
    webp_quality: int = 90,
    keep_shadow: bool = False,
    no_qa_sheet: bool = False,
) -> tuple[bool, list[str]]:
    """自动调用同目录 `process_assets.py` 对 `art-raw/<stationId>/` 批量抠图、去水印、裁剪并生成 QA 拼图。"""
    logs: list[str] = []
    raw_dir = project_root / "art-raw" / station_id
    out_dir = project_root / "assets" / "stations" / station_id
    processor = Path(__file__).resolve().parent / "process_assets.py"

    if not processor.is_file():
        logs.append(f"[FAIL] 未找到同目录后处理脚本: {processor}")
        return False, logs

    if not raw_dir.is_dir():
        logs.append(f"[FAIL] 原图目录不存在: {raw_dir}")
        return False, logs

    raw_images = sorted(
        p for p in raw_dir.rglob("*") if p.is_file() and p.suffix.lower() in RAW_IMAGE_EXTS
    )
    if not raw_images:
        logs.append(f"[FAIL] 原图目录中未找到任何图片文件: {raw_dir}")
        return False, logs

    # 按 (mode, out_subdir) 分组批量调用 process_assets.py
    grouped: dict[tuple[str, str], list[Path]] = {}
    for img in raw_images:
        key = _infer_raw_group(img, raw_dir)
        grouped.setdefault(key, []).append(img)

    out_dir.mkdir(parents=True, exist_ok=True)
    all_ok = True

    for (mode, rel_subdir), files in grouped.items():
        target_dir = out_dir / rel_subdir if rel_subdir else out_dir
        target_dir.mkdir(parents=True, exist_ok=True)

        cmd = [
            sys.executable,
            str(processor),
            *[str(p) for p in files],
            "--output-dir",
            str(target_dir),
            "--mode",
            mode,
            "--padding",
            str(padding),
            "--webp-quality",
            str(webp_quality),
            "--qa-filename",
            f"qa_{mode}_sheet.png" if rel_subdir == "" and mode != "scene-bg" else ("qa_bg_sheet.png" if mode == "scene-bg" else "qa_sheet.png"),
        ]
        if keep_shadow:
            cmd.append("--keep-shadow")
        if no_qa_sheet:
            cmd.append("--no-qa-sheet")

        logs.append(
            f"[RAW] 调用 process_assets.py | mode={mode} | count={len(files)} -> {target_dir.relative_to(project_root)}"
        )
        proc = subprocess.run(cmd, capture_output=True, text=True, check=False)
        if proc.stdout.strip():
            for line in proc.stdout.strip().splitlines():
                logs.append(f"      {line}")
        if proc.returncode != 0:
            all_ok = False
            logs.append(f"[FAIL] process_assets.py 执行失败 (exit={proc.returncode})")
            if proc.stderr.strip():
                for line in proc.stderr.strip().splitlines():
                    logs.append(f"      [stderr] {line}")

    return all_ok, logs


# ---------------------------------------------------------------------------
# 红线 1：资产完整性校验
# ---------------------------------------------------------------------------


def resolve_asset_file(station_dir: Path, raw_path: str, fallback_subdir: str = "") -> list[Path]:
    """按与 src/engine/art-loader.js 一致的规则生成候选本地文件路径。"""
    trimmed = raw_path.strip()
    if not trimmed:
        return []
    # 跳过外链 URL
    if re.match(r"^[a-z]+://", trimmed, re.IGNORECASE):
        return []
    cleaned = trimmed.lstrip("/")
    base_candidates: list[Path] = []
    if "/" in cleaned or cleaned.startswith((".", "..")) or not fallback_subdir:
        base_candidates.append(station_dir / cleaned)
    else:
        base_candidates.append(station_dir / cleaned)
        base_candidates.append(station_dir / fallback_subdir / cleaned)

    file_candidates: list[Path] = []
    for p in base_candidates:
        if p.suffix.lower() in IMAGE_EXTS:
            file_candidates.append(p)
        else:
            for ext in IMAGE_EXTS:
                file_candidates.append(Path(f"{p}{ext}"))
    # 去重保序
    seen: set[str] = set()
    uniq: list[Path] = []
    for c in file_candidates:
        key = str(c)
        if key not in seen:
            seen.add(key)
            uniq.append(c)
    return uniq


def verify_image_with_pillow_numpy(img_path: Path) -> tuple[bool, dict[str, Any], str | None]:
    """使用 Pillow 完整解码图像并用 NumPy 检查像素基本健康度。"""
    try:
        with Image.open(img_path) as im:
            im.load()
            width, height = im.size
            mode = im.mode
            fmt = im.format or img_path.suffix.lstrip(".").upper()

            if width <= 0 or height <= 0:
                return False, {"path": str(img_path)}, "图像尺寸为 0"

            # 为加速大图像素统计，超过 2048px 的维度做等比抽样检查
            sample_im = im
            if max(width, height) > 2048:
                sample_im = im.copy()
                sample_im.thumbnail((1024, 1024))
            arr = np.asarray(sample_im)

            alpha_coverage = 1.0
            if arr.ndim == 3 and arr.shape[2] == 4:
                alpha = arr[:, :, 3]
                alpha_coverage = float(np.count_nonzero(alpha > 16) / max(1, alpha.size))
                if alpha_coverage <= 0.0001:
                    return (
                        False,
                        {
                            "path": str(img_path),
                            "size": [width, height],
                            "mode": mode,
                            "alpha_coverage": 0.0,
                        },
                        "图像 Alpha 通道完全透明（疑似空贴图）",
                    )
            elif arr.size > 0:
                std_val = float(np.std(arr))
                if std_val == 0.0:
                    return (
                        False,
                        {"path": str(img_path), "size": [width, height], "mode": mode},
                        "图像所有像素值完全一致（疑似纯色损坏图）",
                    )

            size_kb = round(img_path.stat().st_size / 1024.0, 1)
            return (
                True,
                {
                    "path": str(img_path),
                    "size": [width, height],
                    "mode": mode,
                    "format": fmt,
                    "size_kb": size_kb,
                    "alpha_coverage": round(alpha_coverage, 4),
                },
                None,
            )
    except (UnidentifiedImageError, OSError, ValueError) as exc:
        return False, {"path": str(img_path)}, f"Pillow 解码失败: {exc}"


def collect_scene_asset_references(scene_data: dict[str, Any]) -> list[dict[str, str]]:
    """从 scene.json 的全部 8 个区块中提取所有引用资产记录。"""
    refs: list[dict[str, str]] = []
    declared_props = scene_data.get("props") if isinstance(scene_data.get("props"), dict) else {}
    declared_npcs = scene_data.get("npcs") if isinstance(scene_data.get("npcs"), dict) else {}

    def _extract_raw_str(entry: Any) -> str | None:
        if isinstance(entry, str) and entry.strip():
            return entry.strip()
        if isinstance(entry, dict) and isinstance(entry.get("src"), str) and entry["src"].strip():
            return entry["src"].strip()
        return None

    # 1. sky
    sky_raw = _extract_raw_str(scene_data.get("sky"))
    if sky_raw:
        refs.append({"section": "sky", "key": "sky", "raw_path": sky_raw, "fallback_dir": ""})

    # 2. farPanorama
    fp_raw = _extract_raw_str(scene_data.get("farPanorama"))
    if fp_raw:
        refs.append({"section": "farPanorama", "key": "farPanorama", "raw_path": fp_raw, "fallback_dir": ""})

    # 3. streetGrounding
    grounding = scene_data.get("streetGrounding")
    if isinstance(grounding, dict):
        for k, v in grounding.items():
            raw = _extract_raw_str(v)
            if raw:
                refs.append({"section": "streetGrounding", "key": str(k), "raw_path": raw, "fallback_dir": ""})

    # 4. props
    for k, v in declared_props.items():
        raw = _extract_raw_str(v)
        if raw:
            refs.append({"section": "props", "key": str(k), "raw_path": raw, "fallback_dir": "props"})

    # 5. npcs
    for k, v in declared_npcs.items():
        raw = _extract_raw_str(v)
        if raw:
            refs.append({"section": "npcs", "key": str(k), "raw_path": raw, "fallback_dir": "npcs"})

    # 6. far
    far_cfg = scene_data.get("far")
    if isinstance(far_cfg, dict):
        far_src = _extract_raw_str(far_cfg)
        if far_src:
            refs.append({"section": "far", "key": "__bg", "raw_path": far_src, "fallback_dir": "far"})
        far_items = far_cfg.get("items") if isinstance(far_cfg.get("items"), list) else []
        for idx, item in enumerate(far_items):
            if not isinstance(item, dict):
                continue
            raw_src = _extract_raw_str(item)
            if raw_src:
                refs.append({"section": "far", "key": str(item.get("asset") or f"item[{idx}]"), "raw_path": raw_src, "fallback_dir": "far"})
            elif isinstance(item.get("asset"), str) and item["asset"].strip():
                asset_key = item["asset"].strip()
                if asset_key not in declared_props and asset_key not in declared_npcs:
                    refs.append({"section": "far", "key": asset_key, "raw_path": asset_key, "fallback_dir": "props"})
    elif isinstance(far_cfg, list):
        for idx, item in enumerate(far_cfg):
            if not isinstance(item, dict):
                continue
            raw_src = _extract_raw_str(item)
            if raw_src:
                refs.append({"section": "far", "key": str(item.get("asset") or f"item[{idx}]"), "raw_path": raw_src, "fallback_dir": "far"})

    # 7. layers
    layers = scene_data.get("layers")
    if isinstance(layers, list):
        for l_idx, layer in enumerate(layers):
            if not isinstance(layer, dict):
                continue
            layer_id = str(layer.get("id") or f"layer[{l_idx}]")
            is_npc_layer = bool(re.search(r"npc|cast|char|person", layer_id, re.IGNORECASE)) or layer.get("zOrder") == "on-road"
            default_dir = "npcs" if is_npc_layer else "props"
            items = layer.get("items") if isinstance(layer.get("items"), list) else []
            for i_idx, item in enumerate(items):
                if not isinstance(item, dict):
                    continue
                raw_src = _extract_raw_str(item)
                if raw_src:
                    refs.append({"section": "layers", "key": f"{layer_id}[{i_idx}]", "raw_path": raw_src, "fallback_dir": default_dir})
                elif isinstance(item.get("asset"), str) and item["asset"].strip():
                    asset_key = item["asset"].strip()
                    if asset_key not in declared_props and asset_key not in declared_npcs:
                        refs.append({"section": "layers", "key": f"{layer_id}.{asset_key}", "raw_path": asset_key, "fallback_dir": default_dir})

    # 8. foreground
    fg_cfg = scene_data.get("foreground")
    if isinstance(fg_cfg, dict):
        fg_src = _extract_raw_str(fg_cfg)
        if fg_src:
            refs.append({"section": "foreground", "key": "__bg", "raw_path": fg_src, "fallback_dir": "foreground"})
        fg_items = fg_cfg.get("items") if isinstance(fg_cfg.get("items"), list) else []
        for idx, item in enumerate(fg_items):
            if not isinstance(item, dict):
                continue
            raw_src = _extract_raw_str(item)
            if raw_src:
                refs.append({"section": "foreground", "key": str(item.get("asset") or f"item[{idx}]"), "raw_path": raw_src, "fallback_dir": "foreground"})
            elif isinstance(item.get("asset"), str) and item["asset"].strip():
                asset_key = item["asset"].strip()
                if asset_key not in declared_props and asset_key not in declared_npcs:
                    refs.append({"section": "foreground", "key": asset_key, "raw_path": asset_key, "fallback_dir": "foreground"})
    elif isinstance(fg_cfg, list):
        for idx, item in enumerate(fg_cfg):
            if not isinstance(item, dict):
                continue
            raw_src = _extract_raw_str(item)
            if raw_src:
                refs.append({"section": "foreground", "key": str(item.get("asset") or f"item[{idx}]"), "raw_path": raw_src, "fallback_dir": "foreground"})

    return refs


def check_assets_integrity(station_dir: Path) -> CheckSectionResult:
    """校验 scene.json 全部 8 大区块引用的文件 100% 存在且能被 Pillow 正常解码。"""
    issues: list[Issue] = []
    scene_path = station_dir / "scene.json"

    if not scene_path.is_file():
        issues.append(
            Issue(
                level="FAIL",
                code="SCENE_JSON_MISSING",
                message=f"未找到场景清单文件: {scene_path}",
                context={"scene_path": str(scene_path)},
            )
        )
        return CheckSectionResult(
            name="1. 资产完整性校验",
            passed=False,
            summary="失败：缺少 scene.json。",
            issues=issues,
        )

    try:
        scene_data = json.loads(scene_path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        issues.append(
            Issue(
                level="FAIL",
                code="SCENE_JSON_INVALID",
                message=f"scene.json 解析失败: {exc}",
                context={"scene_path": str(scene_path)},
            )
        )
        return CheckSectionResult(
            name="1. 资产完整性校验",
            passed=False,
            summary="失败：scene.json 格式非法。",
            issues=issues,
        )

    if not isinstance(scene_data, dict):
        issues.append(
            Issue(
                level="FAIL",
                code="SCENE_JSON_NOT_OBJECT",
                message="scene.json 根节点必须是 JSON 对象。",
            )
        )
        return CheckSectionResult(
            name="1. 资产完整性校验",
            passed=False,
            summary="失败：scene.json 根节点非对象。",
            issues=issues,
        )

    refs = collect_scene_asset_references(scene_data)
    if not refs:
        issues.append(
            Issue(
                level="FAIL",
                code="SCENE_NO_ASSETS",
                message="scene.json 未声明任何有效资产引用。",
            )
        )
        return CheckSectionResult(
            name="1. 资产完整性校验",
            passed=False,
            summary="失败：scene.json 未引用任何资产。",
            issues=issues,
        )

    # 检查核心区块是否有声明
    present_sections = {r["section"] for r in refs}
    if "sky" not in present_sections:
        issues.append(Issue(level="WARN", code="MISSING_SKY_REF", message="scene.json 未配置 sky 贴图（将回落代码绘制天空）。"))

    decoded_cache: dict[str, dict[str, Any]] = {}
    missing_count = 0
    decode_fail_count = 0
    section_counts: dict[str, int] = {}

    for ref in refs:
        sec = ref["section"]
        section_counts[sec] = section_counts.get(sec, 0) + 1
        candidates = resolve_asset_file(station_dir, ref["raw_path"], ref["fallback_dir"])
        found_path = next((c for c in candidates if c.is_file()), None)

        if found_path is None:
            missing_count += 1
            issues.append(
                Issue(
                    level="FAIL",
                    code="ASSET_FILE_MISSING",
                    message=f"[{sec}] 资产文件缺失: `{ref['raw_path']}` (key={ref['key']})",
                    context={"section": sec, "key": ref["key"], "raw_path": ref["raw_path"]},
                )
            )
            continue

        cache_key = str(found_path.resolve())
        if cache_key not in decoded_cache:
            ok, info, err = verify_image_with_pillow_numpy(found_path)
            decoded_cache[cache_key] = {"ok": ok, "info": info, "err": err}
        entry = decoded_cache[cache_key]
        if not entry["ok"]:
            decode_fail_count += 1
            issues.append(
                Issue(
                    level="FAIL",
                    code="ASSET_DECODE_FAILED",
                    message=f"[{sec}] 资产解码失败: {found_path.name} — {entry['err']}",
                    context={"section": sec, "key": ref["key"], **entry["info"]},
                )
            )

    passed = missing_count == 0 and decode_fail_count == 0
    unique_ok = sum(1 for v in decoded_cache.values() if v["ok"])
    total_kb = round(sum(v["info"].get("size_kb", 0.0) for v in decoded_cache.values() if v["ok"]), 1)
    summary = (
        f"通过：共核验 {len(refs)} 处引用（{unique_ok} 个唯一图片文件，合计 {total_kb} KB），100% 存在并解码正常。"
        if passed
        else f"失败：共 {len(refs)} 处引用，缺失 {missing_count} 个、解码失败 {decode_fail_count} 个。"
    )
    return CheckSectionResult(
        name="1. 资产完整性校验",
        passed=passed,
        summary=summary,
        issues=issues,
        metrics={
            "total_refs": len(refs),
            "unique_files": len(decoded_cache),
            "unique_ok": unique_ok,
            "missing_count": missing_count,
            "decode_fail_count": decode_fail_count,
            "total_kb": total_kb,
            "sections": section_counts,
        },
    )


# ---------------------------------------------------------------------------
# 红线 2：巡游与 Tag 同步校验
# ---------------------------------------------------------------------------


def _iter_scene_items(scene_data: dict[str, Any]) -> list[tuple[str, dict[str, Any]]]:
    """收集 scene.json 中所有物件条目 (layer_label, item_dict)。"""
    collected: list[tuple[str, dict[str, Any]]] = []

    for key in ("far", "foreground"):
        sec = scene_data.get(key)
        if isinstance(sec, dict) and isinstance(sec.get("items"), list):
            for item in sec["items"]:
                if isinstance(item, dict):
                    collected.append((key, item))
        elif isinstance(sec, list):
            for item in sec:
                if isinstance(item, dict):
                    collected.append((key, item))

    layers = scene_data.get("layers")
    if isinstance(layers, list):
        for idx, layer in enumerate(layers):
            if isinstance(layer, dict) and isinstance(layer.get("items"), list):
                lid = str(layer.get("id") or f"layers[{idx}]")
                for item in layer["items"]:
                    if isinstance(item, dict):
                        collected.append((lid, item))
    return collected


def check_patrol_and_tag_sync(
    scene_data: dict[str, Any] | None,
    station_meta: StationMeta,
) -> CheckSectionResult:
    """校验热点 patrolId 与 scene.json 巡游物件 100% 同步，且无任何遗留 `%` 瞬移写法。"""
    issues: list[Issue] = []

    scene_patrol_map: dict[str, list[dict[str, Any]]] = {}
    modulo_violations: list[str] = []

    if scene_data is not None:
        for layer_label, item in _iter_scene_items(scene_data):
            item_desc = f"{layer_label}:{item.get('patrolId') or item.get('id') or item.get('asset') or 'unknown'}"

            # 1. 检查 scene.json 物件配置中是否存在遗留 `%` 瞬移表达式
            for k, v in item.items():
                if isinstance(v, str) and "%" in v:
                    modulo_violations.append(f"{item_desc}.{k}={v!r}")
                    issues.append(
                        Issue(
                            level="FAIL",
                            code="SCENE_MODULO_TELEPORT",
                            message=f"scene.json 物件 `{item_desc}` 字段 `{k}` 包含遗留 `%` 瞬移写法: {v}",
                            context={"item": item_desc, "field": k, "value": v},
                        )
                    )
                elif isinstance(v, dict):
                    for nk, nv in v.items():
                        if isinstance(nv, str) and "%" in nv:
                            modulo_violations.append(f"{item_desc}.{k}.{nk}={nv!r}")
                            issues.append(
                                Issue(
                                    level="FAIL",
                                    code="SCENE_MODULO_TELEPORT",
                                    message=f"scene.json 物件 `{item_desc}` 嵌套字段 `{k}.{nk}` 包含遗留 `%` 瞬移写法: {nv}",
                                    context={"item": item_desc, "field": f"{k}.{nk}", "value": nv},
                                )
                            )

            # 2. 收集 patrolId 物件
            pid = item.get("patrolId")
            if isinstance(pid, str) and pid.strip():
                clean_pid = pid.strip()
                scene_patrol_map.setdefault(clean_pid, []).append(item)
                # 校验巡游参数合法性
                patrol_cfg = item.get("patrol") if isinstance(item.get("patrol"), dict) else item
                speed = patrol_cfg.get("speed", patrol_cfg.get("driftSpeed"))
                rng = patrol_cfg.get("range", patrol_cfg.get("driftRange"))
                if patrol_cfg.get("enabled") is False:
                    issues.append(
                        Issue(
                            level="FAIL",
                            code="SCENE_PATROL_DISABLED",
                            message=f"scene.json 物件 `{item_desc}` 声明了 patrolId=`{clean_pid}` 但巡游被显式禁用。",
                        )
                    )
                else:
                    if speed is not None and (not isinstance(speed, (int, float)) or speed <= 0):
                        issues.append(
                            Issue(
                                level="FAIL",
                                code="SCENE_PATROL_INVALID_SPEED",
                                message=f"scene.json 物件 `{item_desc}` 的巡游速度非法: {speed}",
                            )
                        )
                    if rng is not None and (not isinstance(rng, (int, float)) or rng <= 0):
                        issues.append(
                            Issue(
                                level="FAIL",
                                code="SCENE_PATROL_INVALID_RANGE",
                                message=f"scene.json 物件 `{item_desc}` 的巡游幅度非法: {rng}",
                            )
                        )

        # 检查重复 patrolId
        for pid, entries in scene_patrol_map.items():
            if len(entries) > 1:
                issues.append(
                    Issue(
                        level="FAIL",
                        code="DUPLICATE_SCENE_PATROL_ID",
                        message=f"scene.json 中存在 {len(entries)} 个重复的 patrolId=`{pid}`，将导致 Tag 绑定歧义。",
                        context={"patrolId": pid, "count": len(entries)},
                    )
                )

    # 3. 核对热点中的 `%` 瞬移写法与 patrolId 映射
    hotspot_patrol_ids: list[tuple[str, str]] = []
    for hs in station_meta.hotspots:
        if hs.has_modulo_drift:
            modulo_violations.append(f"{hs.label}: {hs.raw_drift}")
            issues.append(
                Issue(
                    level="FAIL",
                    code="HOTSPOT_MODULO_TELEPORT",
                    message=f"热点 `{hs.label}` ({hs.source_file}) 存在遗留 `%` 瞬移 drift 写法: {hs.raw_drift}，请改用 patrol.js 统一 patrolId。",
                    context={"hotspot": hs.label, "source": hs.source_file, "drift": hs.raw_drift},
                )
            )
        if hs.patrol_id:
            hotspot_patrol_ids.append((hs.label, hs.patrol_id))
            if scene_data is not None and hs.patrol_id not in scene_patrol_map:
                issues.append(
                    Issue(
                        level="FAIL",
                        code="MISSING_SCENE_PATROL_OBJECT",
                        message=f"热点 `{hs.label}` 绑定了 patrolId=`{hs.patrol_id}`，但在 scene.json 中未找到对应的 patrolId 物件。",
                        context={"hotspot": hs.label, "patrolId": hs.patrol_id},
                    )
                )

    # 提示 scene.json 中尚未绑定热点 Tag 的巡游物件（不阻断，供策划核对）
    if scene_data is not None:
        bound_pids = {pid for _, pid in hotspot_patrol_ids}
        for pid in sorted(scene_patrol_map.keys()):
            if pid not in bound_pids:
                issues.append(
                    Issue(
                        level="WARN",
                        code="UNBOUND_SCENE_PATROL",
                        message=f"scene.json 存在巡游物件 patrolId=`{pid}`，当前未绑定到任何热点 Tag。",
                        context={"patrolId": pid},
                    )
                )

    missing_cnt = sum(1 for i in issues if i.code == "MISSING_SCENE_PATROL_OBJECT")
    if scene_data is None and (hotspot_patrol_ids or station_meta.upgrade_patrols):
        issues.append(
            Issue(
                level="FAIL",
                code="SCENE_JSON_MISSING_FOR_PATROL",
                message=(
                    f"站点存在 {len(hotspot_patrol_ids)} 个带 patrolId 的热点，"
                    "但缺少 scene.json，无法校验对应的 patrolId 物件。"
                ),
                context={"hotspot_patrol_ids": [pid for _, pid in hotspot_patrol_ids]},
            )
        )
        missing_cnt = len(hotspot_patrol_ids)

    passed = len(modulo_violations) == 0 and missing_cnt == 0 and not any(i.level == "FAIL" for i in issues)
    summary = (
        f"通过：{len(hotspot_patrol_ids)} 个巡游热点 Tag 与 scene.json 中 {len(scene_patrol_map)} 个 patrolId 物件 100% 同步，零 `%` 瞬移残留。"
        if passed
        else f"失败：缺失 patrolId 对应物件 {missing_cnt} 处，遗留 `%` 瞬移写法 {len(modulo_violations)} 处。"
    )
    return CheckSectionResult(
        name="2. 巡游与 Tag 同步校验",
        passed=passed,
        summary=summary,
        issues=issues,
        metrics={
            "hotspot_patrol_count": len(hotspot_patrol_ids),
            "scene_patrol_count": len(scene_patrol_map),
            "missing_scene_patrols": missing_cnt,
            "modulo_violations": len(modulo_violations),
        },
    )


# ---------------------------------------------------------------------------
# 红线 3：四维热点校验
# ---------------------------------------------------------------------------


def check_hotspots_4d(
    station_meta: StationMeta,
    scene_data: dict[str, Any] | None,
) -> CheckSectionResult:
    """统计 person / object / scene / event 四类热点数量，并校验所有坐标落在 0 .. panoramaWidth 内。"""
    issues: list[Issue] = []
    panorama_w = station_meta.panorama_width

    if scene_data is not None:
        scene_pw = scene_data.get("panoramaWidth")
        if isinstance(scene_pw, (int, float)) and scene_pw > 0:
            if int(round(scene_pw)) != panorama_w:
                issues.append(
                    Issue(
                        level="FAIL",
                        code="PANORAMA_WIDTH_MISMATCH",
                        message=f"scene.json panoramaWidth ({int(round(scene_pw))}) 与站点配置 ({panorama_w}) 不一致。",
                        context={"scene_panoramaWidth": int(round(scene_pw)), "station_panoramaWidth": panorama_w},
                    )
                )
            panorama_w = int(round(scene_pw))

    counts: dict[str, int] = {cat: 0 for cat in VALID_CATEGORIES}
    inferred_count = 0
    oob_count = 0

    if not station_meta.hotspots:
        issues.append(
            Issue(
                level="FAIL",
                code="NO_HOTSPOTS_FOUND",
                message=f"未从仓库 JS 文件中解析到站点 `{station_meta.station_id}` 的任何热点定义。",
            )
        )
        return CheckSectionResult(
            name="3. 四维热点校验",
            passed=False,
            summary="失败：未解析到热点。",
            issues=issues,
            metrics={"panoramaWidth": panorama_w, "total": 0, "counts": counts},
        )

    for hs in station_meta.hotspots:
        counts[hs.category] = counts.get(hs.category, 0) + 1
        if hs.inferred_category:
            inferred_count += 1

        # 检查 pos: [rx, ry]
        if hs.pos is not None:
            rx, ry = hs.pos
            if not (0.0 <= rx <= 1.0):
                oob_count += 1
                issues.append(
                    Issue(
                        level="FAIL",
                        code="HOTSPOT_POS_X_OOB",
                        message=f"热点 `{hs.label}` pos[0]={rx} 超出 [0, 1]（折算像素 {rx * panorama_w:.1f}px / {panorama_w}px）。",
                        context={"hotspot": hs.label, "pos_x": rx, "panoramaWidth": panorama_w},
                    )
                )
            if not (0.0 <= ry <= 1.0):
                oob_count += 1
                issues.append(
                    Issue(
                        level="FAIL",
                        code="HOTSPOT_POS_Y_OOB",
                        message=f"热点 `{hs.label}` pos[1]={ry} 超出 [0, 1]。",
                        context={"hotspot": hs.label, "pos_y": ry},
                    )
                )

        # 检查 anchor.x / anchor.y
        if hs.anchor_x is not None:
            if not (0.0 <= hs.anchor_x <= float(panorama_w)):
                oob_count += 1
                issues.append(
                    Issue(
                        level="FAIL",
                        code="HOTSPOT_ANCHOR_X_OOB",
                        message=f"热点 `{hs.label}` anchor.x={hs.anchor_x} 超出 0 .. {panorama_w} 范围。",
                        context={"hotspot": hs.label, "anchor_x": hs.anchor_x, "panoramaWidth": panorama_w},
                    )
                )
            # 若同时存在 pos[0]，核对一致性（容差按 4 位小数舍入放宽至 8px）
            if hs.pos is not None and 0.0 <= hs.pos[0] <= 1.0 and 0.0 <= hs.anchor_x <= float(panorama_w):
                expected_px = hs.pos[0] * panorama_w
                if abs(expected_px - hs.anchor_x) > 8.0:
                    issues.append(
                        Issue(
                            level="WARN",
                            code="HOTSPOT_POS_ANCHOR_DRIFT",
                            message=(
                                f"热点 `{hs.label}` pos[0]*panoramaWidth ({expected_px:.1f}) "
                                f"与 anchor.x ({hs.anchor_x:.1f}) 偏差超过 8px。"
                            ),
                            context={"hotspot": hs.label, "expected_px": round(expected_px, 1), "anchor_x": hs.anchor_x},
                        )
                    )

        if hs.anchor_y is not None and not (0.0 <= hs.anchor_y <= 1.0):
            oob_count += 1
            issues.append(
                Issue(
                    level="FAIL",
                    code="HOTSPOT_ANCHOR_Y_OOB",
                    message=f"热点 `{hs.label}` anchor.y={hs.anchor_y} 超出 [0, 1] 范围。",
                    context={"hotspot": hs.label, "anchor_y": hs.anchor_y},
                )
            )

        if hs.pos is None and hs.anchor_x is None:
            oob_count += 1
            issues.append(
                Issue(
                    level="FAIL",
                    code="HOTSPOT_MISSING_COORDS",
                    message=f"热点 `{hs.label}` 既无 pos 也无 anchor.x 坐标。",
                )
            )

    # 四维覆盖检查
    missing_cats = [cat for cat in VALID_CATEGORIES if counts[cat] == 0]
    if missing_cats:
        issues.append(
            Issue(
                level="FAIL",
                code="MISSING_4D_CATEGORIES",
                message=f"四维热点未全覆盖，缺失维度: {', '.join(missing_cats)}。",
                context={"missing": missing_cats, "counts": counts},
            )
        )

    if counts["event"] > 3:
        issues.append(
            Issue(
                level="WARN",
                code="EVENT_COUNT_HIGH",
                message=f"经典事件（event）数量为 {counts['event']}（常规推荐每站 1–3 处）。",
                context={"event_count": counts["event"]},
            )
        )

    # 同步检查 scene.json 中 layers / far 物件 X 坐标是否在 0 .. panoramaWidth 内（foreground 允许左右边缘负坐标掠过）
    if scene_data is not None:
        for layer_label, item in _iter_scene_items(scene_data):
            if layer_label == "foreground":
                continue
            ix = item.get("x")
            if isinstance(ix, (int, float)) and (ix < 0 or ix > panorama_w):
                issues.append(
                    Issue(
                        level="WARN",
                        code="SCENE_ITEM_X_OOB",
                        message=f"scene.json 物件 `{layer_label}:{item.get('asset') or item.get('id')}` 的 x={ix} 超出 0 .. {panorama_w}。",
                    )
                )

    passed = not any(i.level == "FAIL" for i in issues)
    dist_str = " / ".join(f"{k}={counts[k]}" for k in VALID_CATEGORIES)
    summary = (
        f"通过：共 {len(station_meta.hotspots)} 处热点（{dist_str}），panoramaWidth={panorama_w}px，全部坐标合法。"
        if passed
        else f"失败：共 {len(station_meta.hotspots)} 处热点（{dist_str}），越界 {oob_count} 处，缺失维度 {len(missing_cats)} 类。"
    )
    return CheckSectionResult(
        name="3. 四维热点校验",
        passed=passed,
        summary=summary,
        issues=issues,
        metrics={
            "panoramaWidth": panorama_w,
            "total": len(station_meta.hotspots),
            "counts": counts,
            "inferred_categories": inferred_count,
            "oob_count": oob_count,
            "missing_categories": missing_cats,
        },
    )


# ---------------------------------------------------------------------------
# CLI 入口与报告打印
# ---------------------------------------------------------------------------


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="《仓鼠骑游中国史》工业级单站自动装配与四重红线全检工具"
    )
    parser.add_argument(
        "--station",
        required=True,
        help="目标站点 ID（例如 01-sanhuang、13-tang-changan、19-jiashen）",
    )
    parser.add_argument(
        "--process-raw",
        action="store_true",
        help="先自动调用同目录 process_assets.py 对 art-raw/<stationId>/ 批量抠图、去水印、裁剪并输出至 assets/stations/<stationId>/",
    )
    parser.add_argument(
        "--allow-finale",
        action="store_true",
        help="显式解锁第 25 站（25-kaiguo）保护红线（默认严格禁止覆盖）",
    )
    parser.add_argument(
        "--project-root",
        default="",
        help="可选：显式指定项目根目录（默认按脚本位置自动推导）",
    )
    parser.add_argument(
        "--json-report",
        default="",
        help="可选：将完整质检报告导出为 JSON 文件路径",
    )
    parser.add_argument(
        "--strict-warnings",
        action="store_true",
        help="将 WARN 也视为失败",
    )
    parser.add_argument("--padding", type=int, default=6, help="透传给 process_assets.py 的裁剪安全边距（默认 6）")
    parser.add_argument("--webp-quality", type=int, default=90, help="透传给 process_assets.py 的 WebP 质量（默认 90）")
    parser.add_argument("--keep-shadow", action="store_true", help="透传给 process_assets.py：保留底部地面投影")
    parser.add_argument("--no-qa-sheet", action="store_true", help="透传给 process_assets.py：跳过生成 QA 拼图")
    return parser.parse_args(argv)


def print_report(
    station_id: str,
    sections: list[CheckSectionResult],
    raw_logs: list[str],
) -> None:
    """输出清晰的结构化中文质检报告。"""
    bar = "=" * 72
    print(bar)
    print(f"单站工业级质检报告 | station = {station_id}")
    print(bar)

    if raw_logs:
        print("\n[预处理 · process_assets.py 调度日志]")
        for line in raw_logs:
            print(f"  {line}")
        print()

    all_passed = True
    for idx, sec in enumerate(sections, start=1):
        tag = "PASS" if sec.passed else "FAIL"
        if not sec.passed:
            all_passed = False
        print(f"[{tag}] {sec.name}")
        print(f"       {sec.summary}")
        for iss in sec.issues:
            print(f"       - [{iss.level}] ({iss.code}) {iss.message}")

    print("-" * 72)
    if all_passed:
        print(f"总结论：[PASS] 站点 `{station_id}` 通过全部 4 项工业级红线校验。")
    else:
        failed_names = [s.name for s in sections if not s.passed]
        print(f"总结论：[FAIL] 站点 `{station_id}` 存在未通过红线：{', '.join(failed_names)}。")
    print(bar)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    station_id = args.station.strip()
    project_root = (
        Path(args.project_root).resolve()
        if args.project_root
        else Path(__file__).resolve().parents[2]
    )

    sections: list[CheckSectionResult] = []
    raw_logs: list[str] = []

    # 优先执行红线 4：第 25 站保护拦截（绝不允许误传覆盖）
    finale_res = guard_finale_station(station_id, args.allow_finale)
    if not finale_res.passed:
        sections.append(finale_res)
        print_report(station_id, sections, raw_logs)
        if args.json_report:
            report_path = Path(args.json_report)
            report_path.parent.mkdir(parents=True, exist_ok=True)
            report_path.write_text(
                json.dumps({"stationId": station_id, "passed": False, "sections": [asdict(s) for s in sections]}, ensure_ascii=False, indent=2),
                encoding="utf-8",
            )
        return 2

    # 若启用 --process-raw，先执行批量原图预处理
    raw_ok = True
    if args.process_raw:
        raw_ok, raw_logs = run_process_raw(
            project_root,
            station_id,
            padding=args.padding,
            webp_quality=args.webp_quality,
            keep_shadow=args.keep_shadow,
            no_qa_sheet=args.no_qa_sheet,
        )

    station_dir = project_root / "assets" / "stations" / station_id
    scene_path = station_dir / "scene.json"
    scene_data: dict[str, Any] | None = None
    if scene_path.is_file():
        try:
            loaded = json.loads(scene_path.read_text(encoding="utf-8"))
            if isinstance(loaded, dict):
                scene_data = loaded
        except json.JSONDecodeError:
            scene_data = None

    station_meta = collect_station_meta(project_root, station_id)

    # 执行全部 4 项红线校验
    assets_res = check_assets_integrity(station_dir)
    patrol_res = check_patrol_and_tag_sync(scene_data, station_meta)
    hotspots_res = check_hotspots_4d(station_meta, scene_data)

    # 报告中按 1 → 2 → 3 → 4 顺序呈现
    sections.extend([assets_res, patrol_res, hotspots_res, finale_res])
    print_report(station_id, sections, raw_logs)

    all_passed = raw_ok and all(s.passed for s in sections)
    if args.strict_warnings:
        has_warn = any(iss.level == "WARN" for s in sections for iss in s.issues)
        if has_warn:
            all_passed = False
            print("[FAIL] --strict-warnings 已启用，存在 WARN 条目。")

    if args.json_report:
        report_path = Path(args.json_report)
        report_path.parent.mkdir(parents=True, exist_ok=True)
        payload = {
            "stationId": station_id,
            "projectRoot": str(project_root),
            "rawProcessed": bool(args.process_raw),
            "rawOk": raw_ok,
            "passed": all_passed,
            "sourceFiles": station_meta.source_files,
            "sections": [asdict(s) for s in sections],
        }
        report_path.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")

    return 0 if all_passed else 1


if __name__ == "__main__":
    raise SystemExit(main())
