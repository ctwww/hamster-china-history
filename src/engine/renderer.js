// 工业级电影景深 + 图层融合 TA 管线（Layer Integration & Atmospheric Blending Pipeline）：
// L0a 极缓流动夜空满月 → L0b 独立远山城垣移动视差长卷 → L1 远方宫阙剪影与空气透视薄雾
// → L1.5 地平线空气透视雾带（抹平远山切线与院墙后方留白）
// → L2a 街后建筑与接地缝合长卷（底座 14px 渐进接地 AO + 氛围边缘柔化）
// → L2.8 动态流动水波与倒影过渡带 → L3 透视路面御道 → L3.5 水岸边缘浸润反光带
// → L3.8 环境氛围粒子（纸页/红叶/花瓣/飞雪/烟尘掠过人物身后）→ L2b 路旁历史人物长卷 → L4 动态事件层 → L5 真·仓鼠演出骨骼/精修贴图（+Rim Light）
// → L6 高速前景掠过剪影 → L7 高空礼花/火花粒子 → L8 宣纸/统一电影级调色与柔光晕染 → L9 水墨转场
import { STAGE_W, STAGE_H, GROUND_Y } from './viewport.js';
import { drawRoad, drawNearSceneryTile, drawAtmosphereOverlay, drawTree } from './painter.js';
import { drawThemedRoad, drawThemedAtmosphere } from './road-themes.js';
import { HamsterBikeRig } from './hamster-rig.js';
import { drawHistoricalCast } from './characters.js';
import { ParticleSystem } from './particles.js';
import { loadStationCustomArt, measureImageOpaqueBounds } from './art-loader.js';
import { DEFAULT_PANORAMA_W } from '../core/store.js';
import { computePatrolState, resolveEffectiveFlipX, hasPatrol, normalizePatrolConfig } from './patrol.js';

// 交叉渐变平滑过渡采样点（smoothstep 曲线，消除接缝折痕）
const SMOOTH_GRADIENT_STOPS = [
  [0, 0],
  [0.15, 0.061],
  [0.35, 0.282],
  [0.5, 0.5],
  [0.65, 0.718],
  [0.85, 0.939],
  [1, 1],
];

const farPanoramaCache = new Map();
const streetGroundingCache = new Map();
const EDGE_FEATHER_CACHE_MAX = 32;
const HORIZON_MIST_BANDS = Object.freeze([
  { baseX: 280, yRatio: 0.48, rx: 320, ry: 22, phase: 0.4, speed: 0.35, scale: 0.55 },
  { baseX: 940, yRatio: 0.64, rx: 360, ry: 26, phase: 2.3, speed: -0.28, scale: 0.45 },
]);
const WATER_RIPPLE_ROWS = Object.freeze([0.12, 0.26, 0.42, 0.60, 0.78]);

function decodeImageSafely(img, timeoutMs = 250) {
  if (!img || typeof img.decode !== 'function') return Promise.resolve(img);
  let timer = null;
  const timeoutPromise = new Promise((resolve) => {
    timer = setTimeout(() => resolve(img), timeoutMs);
  });
  const decodePromise = img.decode()
    .catch(() => {})
    .then(() => img);
  return Promise.race([decodePromise, timeoutPromise]).then((resolved) => {
    if (timer !== null) clearTimeout(timer);
    return resolved;
  });
}

function createLayerCanvas(w = STAGE_W, h = STAGE_H) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function createEmptyCustomArt() {
  return {
    bg: null,
    mid: null,
    chars: null,
    fg: null,
    sceneManifest: null,
    props: {},
    npcs: {},
    skyImage: null,
    farImages: {},
    fgImages: {},
    streetGroundingImages: {},
    hasSceneAssets: false,
    hasMidAssets: false,
    hasFarAssets: false,
    hasFarPanorama: false,
    hasFgAssets: false,
  };
}

// 纯字符串路径归一化（零外部依赖）：折叠 ./ 与 ../ 段，支持跨站共享资产如 ../../shared/grounding/xxx.png
export function normalizeAssetPath(rawPath) {
  if (!rawPath || typeof rawPath !== 'string') return '';
  const trimmed = rawPath.trim();
  if (!trimmed) return '';
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) return trimmed;

  const suffixIdx = trimmed.search(/[?#]/);
  const pathPart = suffixIdx >= 0 ? trimmed.slice(0, suffixIdx) : trimmed;
  const suffix = suffixIdx >= 0 ? trimmed.slice(suffixIdx) : '';

  const isRootRelative = pathPart.startsWith('/');
  const hadDotPrefix = pathPart.startsWith('./') || pathPart.startsWith('../');
  const rawSegments = pathPart.split('/');
  const stack = [];

  for (const seg of rawSegments) {
    if (!seg || seg === '.') continue;
    if (seg === '..') {
      if (stack.length > 0 && stack[stack.length - 1] !== '..') {
        stack.pop();
      } else if (!isRootRelative) {
        stack.push('..');
      }
    } else {
      stack.push(seg);
    }
  }

  let normalized = stack.join('/');
  if (isRootRelative) {
    normalized = `/${normalized}`;
  } else if (hadDotPrefix && !normalized.startsWith('.')) {
    normalized = `./${normalized}`;
  }
  return `${normalized}${suffix}`;
}

// 相对于 ./assets/stations/<stationId>/ 解析站内或跨站共享资产路径
export function resolveStationAssetPath(stationId, rawSrc) {
  if (!rawSrc || typeof rawSrc !== 'string') return '';
  const trimmed = rawSrc.trim();
  if (!trimmed) return '';
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) return trimmed;
  if (trimmed.startsWith('/')) return normalizeAssetPath(trimmed);
  if (trimmed.startsWith('./assets/') || trimmed.startsWith('assets/')) {
    return normalizeAssetPath(trimmed.startsWith('./') ? trimmed : `./${trimmed}`);
  }
  const base = `./assets/stations/${stationId || ''}`.replace(/\/+$/, '');
  return normalizeAssetPath(`${base}/${trimmed.replace(/^\/+/, '')}`);
}

function hasImageExtension(p) {
  return /\.(png|webp|jpe?g)$/i.test(p);
}

function buildStationAssetUrls(stationId, rawSrc) {
  if (!rawSrc || typeof rawSrc !== 'string') return [];
  const trimmed = rawSrc.trim();
  if (!trimmed) return [];
  const resolved = resolveStationAssetPath(stationId, trimmed);
  if (!resolved) return [];
  if (hasImageExtension(resolved)) return [resolved];
  return [`${resolved}.png`, `${resolved}.webp`];
}

function buildFarPanoramaUrls(stationId, rawSrc) {
  return buildStationAssetUrls(stationId, rawSrc);
}

function loadLightImage(urls, cacheMap = farPanoramaCache) {
  if (!urls || !urls.length) return Promise.resolve(null);
  const cacheKey = urls.join('|');
  if (cacheMap.has(cacheKey)) return cacheMap.get(cacheKey);

  const p = (async () => {
    for (const url of urls) {
      try {
        const img = await new Promise((resolve, reject) => {
          const el = new Image();
          el.decoding = 'async';
          el.onload = () => decodeImageSafely(el).then(resolve);
          el.onerror = reject;
          el.src = url;
        });
        if (img) return img;
      } catch {
        // 尝试下一个候选格式
      }
    }
    return null;
  })();

  cacheMap.set(cacheKey, p);
  return p;
}

function createSmoothAlphaGradient(ctx, width, invert = false) {
  const grad = ctx.createLinearGradient(0, 0, width, 0);
  for (const [pos, val] of SMOOTH_GRADIENT_STOPS) {
    const a = invert ? 1 - val : val;
    grad.addColorStop(pos, `rgba(0, 0, 0, ${a.toFixed(3)})`);
  }
  return grad;
}

// 兼容旧调用签名的薄包装，统一转发至 patrol.js 单一事实来源
export function computeSmoothPatrol(item, time) {
  const patrol = normalizePatrolConfig(item);
  if (!patrol) return { dx: 0, flipX: false };
  const state = computePatrolState(time, patrol);
  const flipX = patrol.turnOnPatrol
    ? resolveEffectiveFlipX(item.flipX, patrol.nativeFacingDir, state.facingDir)
    : Boolean(item.flipX);
  return { dx: state.offsetX, flipX, walkFactor: state.walkFactor, facingDir: state.facingDir };
}

function clamp01(v, fallback = 0) {
  if (!Number.isFinite(v)) return fallback;
  return Math.max(0, Math.min(1, v));
}

// 归一化水平边缘羽化配置（仅作用于 behind-road 建筑项，融化 90° 垂直刀切边）
function normalizeEdgeFeather(rawFeather, zOrder, drawW) {
  if (zOrder !== 'behind-road' || !rawFeather) return null;
  const maxSide = Math.max(0, Math.floor(Math.max(1, drawW) * 0.45));
  if (maxSide < 2) return null;

  let left = 0;
  let right = 0;
  if (typeof rawFeather === 'number' && Number.isFinite(rawFeather) && rawFeather > 0) {
    left = Math.min(maxSide, Math.round(rawFeather));
    right = left;
  } else if (typeof rawFeather === 'object') {
    const base = Number.isFinite(rawFeather.px)
      ? rawFeather.px
      : (Number.isFinite(rawFeather.width) ? rawFeather.width : 0);
    const rawL = Number.isFinite(rawFeather.left) ? rawFeather.left : base;
    const rawR = Number.isFinite(rawFeather.right) ? rawFeather.right : base;
    if (rawL > 0) left = Math.min(maxSide, Math.round(rawL));
    if (rawR > 0) right = Math.min(maxSide, Math.round(rawR));
  }

  if (left <= 0 && right <= 0) return null;
  return { left, right };
}

// 解析 #rgb / #rrggbb / rgb() / rgba() 为标准分量，严格防 NaN
function parseColorComponents(color) {
  if (!color || typeof color !== 'string') return null;
  const trimmed = color.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('#')) {
    let hex = trimmed.slice(1);
    if (hex.length === 3) hex = hex.split('').map((c) => c + c).join('');
    if (hex.length !== 6 || !/^[0-9a-f]{6}$/i.test(hex)) return null;
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    return { r, g, b, a: 1 };
  }
  const m = trimmed.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/i);
  if (m) {
    const r = Math.max(0, Math.min(255, Math.round(Number(m[1]) || 0)));
    const g = Math.max(0, Math.min(255, Math.round(Number(m[2]) || 0)));
    const b = Math.max(0, Math.min(255, Math.round(Number(m[3]) || 0)));
    const a = m[4] !== undefined ? clamp01(Number(m[4]), 1) : 1;
    return { r, g, b, a };
  }
  const rgbTuple = trimmed.match(/^(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})$/);
  if (rgbTuple) {
    return {
      r: Math.max(0, Math.min(255, Number(rgbTuple[1]))),
      g: Math.max(0, Math.min(255, Number(rgbTuple[2]))),
      b: Math.max(0, Math.min(255, Number(rgbTuple[3]))),
      a: 1,
    };
  }
  return null;
}

function scaleColorAlpha(color, scale, maxAlpha = 1) {
  if (!color || typeof color !== 'string') return null;
  if (!Number.isFinite(scale) || scale <= 0.002) return null;
  const c = parseColorComponents(color);
  if (!c) return color.trim() || null;
  const a = Math.max(0, Math.min(maxAlpha, c.a * scale));
  if (a <= 0.002) return null;
  return `rgba(${c.r}, ${c.g}, ${c.b}, ${a.toFixed(3)})`;
}

// ============================================================================
// L8 电影级国风调色预设（6 套：multiply / soft-light / screen 精细三层光学统一 + 0.04~0.07 宣纸柔光晕染）
// ============================================================================

export const COLOR_GRADE_PRESETS = Object.freeze({
  // 上古 / 盛唐暖金晨曦柔光
  'warm-dawn': Object.freeze({
    id: 'warm-dawn',
    label: '暖金晨曦柔光',
    multiply: 'rgba(232, 206, 174, 0.08)',
    softLight: 'rgba(255, 214, 152, 0.14)',
    screen: 'rgba(255, 232, 186, 0.045)',
    vignette: 'rgba(34, 22, 14, 0.16)',
    halationColor: 'rgba(255, 224, 168, 1)',
    halationAlpha: 0.055,
  }),
  // 大秦 / 赤壁血色残阳史诗暖红暗角
  'crimson-epic': Object.freeze({
    id: 'crimson-epic',
    label: '血色残阳史诗',
    multiply: 'rgba(218, 152, 132, 0.10)',
    softLight: 'rgba(236, 118, 72, 0.16)',
    screen: 'rgba(255, 174, 108, 0.045)',
    vignette: 'rgba(42, 12, 12, 0.22)',
    halationColor: 'rgba(255, 178, 118, 1)',
    halationAlpha: 0.06,
  }),
  // 东晋兰亭 / 南宋 / 明江南清雅青绿烟岚柔雾
  'celadon-mist': Object.freeze({
    id: 'celadon-mist',
    label: '青绿烟岚柔雾',
    multiply: 'rgba(182, 212, 204, 0.08)',
    softLight: 'rgba(164, 212, 198, 0.14)',
    screen: 'rgba(212, 238, 232, 0.045)',
    vignette: 'rgba(16, 34, 38, 0.16)',
    halationColor: 'rgba(208, 234, 226, 1)',
    halationAlpha: 0.055,
  }),
  // 盛唐长安上元暖金灯火辉光
  'golden-tang': Object.freeze({
    id: 'golden-tang',
    label: '上元暖金灯火',
    multiply: 'rgba(226, 190, 146, 0.08)',
    softLight: 'rgba(255, 196, 104, 0.16)',
    screen: 'rgba(255, 214, 132, 0.055)',
    vignette: 'rgba(30, 18, 28, 0.18)',
    halationColor: 'rgba(255, 216, 134, 1)',
    halationAlpha: 0.065,
  }),
  // 安史之乱 / 甲申落雪冷灰残阳沧桑电影调
  'ash-tragic': Object.freeze({
    id: 'ash-tragic',
    label: '冷灰残阳沧桑',
    multiply: 'rgba(166, 174, 188, 0.11)',
    softLight: 'rgba(154, 168, 186, 0.15)',
    screen: 'rgba(218, 194, 168, 0.04)',
    vignette: 'rgba(14, 16, 22, 0.24)',
    halationColor: 'rgba(196, 204, 214, 1)',
    halationAlpha: 0.05,
  }),
  // 晚清 / 民国 / 五四温润怀旧暖棕胶片调
  'sepia-republic': Object.freeze({
    id: 'sepia-republic',
    label: '怀旧暖棕胶片',
    multiply: 'rgba(214, 194, 164, 0.10)',
    softLight: 'rgba(224, 188, 138, 0.14)',
    screen: 'rgba(246, 226, 192, 0.045)',
    vignette: 'rgba(28, 20, 16, 0.20)',
    halationColor: 'rgba(242, 218, 176, 1)',
    halationAlpha: 0.055,
  }),
});

// ============================================================================
// L1.5 地平线空气透视雾带色板（按 mood / roadTheme 自动适配盛唐暖金、乱世冷灰、江南青烟、大漠赭黄）
// ============================================================================

export const HORIZON_MIST_PALETTES = Object.freeze({
  prosperous: Object.freeze({
    id: 'prosperous',
    topColor: 'rgba(232, 188, 130, 0)',
    midColor: 'rgba(228, 180, 122, 0.24)',
    bottomColor: 'rgba(176, 126, 86, 0.34)',
    bandColor: 'rgba(248, 214, 158, 0.14)',
    alpha: 0.88,
  }),
  turbulent: Object.freeze({
    id: 'turbulent',
    topColor: 'rgba(128, 138, 154, 0)',
    midColor: 'rgba(116, 126, 142, 0.30)',
    bottomColor: 'rgba(64, 70, 84, 0.40)',
    bandColor: 'rgba(164, 174, 188, 0.12)',
    alpha: 0.92,
  }),
  jiangnan: Object.freeze({
    id: 'jiangnan',
    topColor: 'rgba(182, 212, 204, 0)',
    midColor: 'rgba(176, 206, 198, 0.28)',
    bottomColor: 'rgba(112, 146, 144, 0.34)',
    bandColor: 'rgba(214, 236, 230, 0.16)',
    alpha: 0.90,
  }),
  desert: Object.freeze({
    id: 'desert',
    topColor: 'rgba(218, 178, 126, 0)',
    midColor: 'rgba(208, 162, 106, 0.28)',
    bottomColor: 'rgba(148, 102, 62, 0.38)',
    bandColor: 'rgba(240, 202, 142, 0.15)',
    alpha: 0.92,
  }),
  dawn: Object.freeze({
    id: 'dawn',
    topColor: 'rgba(248, 208, 148, 0)',
    midColor: 'rgba(244, 198, 136, 0.26)',
    bottomColor: 'rgba(188, 132, 86, 0.34)',
    bandColor: 'rgba(255, 226, 168, 0.15)',
    alpha: 0.88,
  }),
});

export function normalizeColorGradeConfig(rawGrade, rawHalation = undefined) {
  let base = null;
  let strength = 1;
  let customMultiply = null;
  let customSoftLight = null;
  let customScreen = null;
  let customVignette = null;
  let customHalation = null;

  if (typeof rawGrade === 'string') {
    const key = rawGrade.trim().toLowerCase();
    if (key && COLOR_GRADE_PRESETS[key]) {
      base = COLOR_GRADE_PRESETS[key];
    } else if (parseColorComponents(rawGrade)) {
      // 允许直接传入自定义主色值，自动派生克制三层电影调色
      const c = parseColorComponents(rawGrade);
      customMultiply = `rgba(${Math.round(c.r * 0.85)}, ${Math.round(c.g * 0.85)}, ${Math.round(c.b * 0.85)}, 0.08)`;
      customSoftLight = scaleColorAlpha(rawGrade, 0.15, 0.28);
      customScreen = scaleColorAlpha(rawGrade, 0.045, 0.12);
    }
  } else if (rawGrade && typeof rawGrade === 'object') {
    const presetKey = typeof rawGrade.preset === 'string' ? rawGrade.preset.trim().toLowerCase() : '';
    if (presetKey && COLOR_GRADE_PRESETS[presetKey]) {
      base = COLOR_GRADE_PRESETS[presetKey];
    }
    if (Number.isFinite(rawGrade.strength)) {
      strength = Math.max(0, Math.min(2.0, rawGrade.strength));
    }
    if (typeof rawGrade.multiply === 'string' && rawGrade.multiply.trim()) customMultiply = rawGrade.multiply.trim();
    if (typeof rawGrade.softLight === 'string' && rawGrade.softLight.trim()) customSoftLight = rawGrade.softLight.trim();
    if (typeof rawGrade.screen === 'string' && rawGrade.screen.trim()) customScreen = rawGrade.screen.trim();
    if (rawGrade.vignette === false) {
      customVignette = false;
    } else if (typeof rawGrade.vignette === 'string' && rawGrade.vignette.trim()) {
      customVignette = rawGrade.vignette.trim();
    } else if (Number.isFinite(rawGrade.vignette) && rawGrade.vignette > 0) {
      customVignette = `rgba(18, 14, 18, ${Math.min(0.65, rawGrade.vignette).toFixed(3)})`;
    }
    if (rawGrade.halation !== undefined) {
      customHalation = rawGrade.halation;
    } else if (typeof rawGrade.halationColor === 'string' || Number.isFinite(rawGrade.halationAlpha)) {
      customHalation = {
        color: rawGrade.halationColor,
        alpha: rawGrade.halationAlpha,
      };
    }
  }

  const halationSource = rawHalation !== undefined ? rawHalation : customHalation;
  const resolveHalation = (src, fallbackColor, fallbackAlpha, hasGradeLayer) => {
    if (src === false || src === 0) return null;
    if (typeof src === 'string' && src.trim()) {
      const a = Math.max(0.04, Math.min(0.07, fallbackAlpha));
      return { color: src.trim(), alpha: a, explicit: false };
    }
    if (typeof src === 'number' && Number.isFinite(src)) {
      const a = Math.max(0, Math.min(0.35, src));
      return a > 0.002 ? { color: fallbackColor, alpha: a, explicit: true } : null;
    }
    if (src && typeof src === 'object') {
      const col = (typeof src.color === 'string' && src.color.trim()) ? src.color.trim() : fallbackColor;
      const hasExplicitA = Number.isFinite(src.alpha);
      const rawA = hasExplicitA ? src.alpha : fallbackAlpha;
      const a = hasExplicitA ? Math.max(0, Math.min(0.35, rawA)) : Math.max(0.04, Math.min(0.07, rawA));
      return a > 0.002 ? { color: col, alpha: a, explicit: hasExplicitA } : null;
    }
    if (!hasGradeLayer) return null;
    const a = Math.max(0.04, Math.min(0.07, fallbackAlpha));
    return { color: fallbackColor, alpha: a, explicit: false };
  };

  const hasGradeLayer = Boolean(base || customMultiply || customSoftLight || customScreen);
  if (!hasGradeLayer && halationSource === undefined) {
    return null;
  }

  const customDerivedHalation = customSoftLight
    ? (scaleColorAlpha(customSoftLight, 1, 1) || 'rgba(255, 224, 168, 1)')
    : 'rgba(255, 224, 168, 1)';
  const defaultHalationColor = base?.halationColor || customDerivedHalation;
  const defaultHalationAlpha = Number.isFinite(base?.halationAlpha) ? base.halationAlpha : 0.055;
  const halation = resolveHalation(halationSource, defaultHalationColor, defaultHalationAlpha, hasGradeLayer);

  if (!base && !customMultiply && !customSoftLight && !customScreen) {
    return {
      preset: null,
      strength,
      multiply: null,
      softLight: null,
      screen: null,
      vignette: null,
      halation,
    };
  }

  const effStrength = strength;
  const multiply = scaleColorAlpha(customMultiply || base?.multiply || null, effStrength, 0.32);
  const softLight = scaleColorAlpha(customSoftLight || base?.softLight || null, effStrength, 0.36);
  const screen = scaleColorAlpha(customScreen || base?.screen || null, effStrength, 0.20);
  const vignette = customVignette === false
    ? null
    : scaleColorAlpha(customVignette || base?.vignette || null, effStrength, 0.55);

  return {
    preset: base?.id || 'custom',
    strength: effStrength,
    multiply,
    softLight,
    screen,
    vignette,
    halation,
  };
}

export function normalizeHorizonMistConfig(rawMist, context = {}) {
  if (rawMist === false || rawMist === null) return null;
  const hasBaseMist = Boolean(context.hasBaseMist);
  const defaultY = hasBaseMist ? 384 : 392;
  const defaultHeight = hasBaseMist ? 164 : 172;

  if (rawMist === undefined) {
    // 未配置新字段的纯代码旧站（如 25-kaiguo 等）保持零侵入
    if (!context.hasSceneBackdrop) return null;
    return {
      auto: true,
      y: defaultY,
      height: defaultHeight,
      topColor: null,
      midColor: null,
      bottomColor: null,
      bandColor: null,
      alpha: hasBaseMist ? 0.78 : 0.92,
      parallax: 0.16,
      shimmer: true,
      peakPos: hasBaseMist ? 0.56 : 0.66,
    };
  }

  if (typeof rawMist === 'string') {
    const trimmed = rawMist.trim();
    if (!trimmed) return null;
    return {
      auto: false,
      y: defaultY,
      height: defaultHeight,
      topColor: scaleColorAlpha(trimmed, 0, 1) || 'rgba(220, 190, 150, 0)',
      midColor: scaleColorAlpha(trimmed, 0.68, 0.85) || trimmed,
      bottomColor: scaleColorAlpha(trimmed, 1.0, 0.90) || trimmed,
      bandColor: scaleColorAlpha(trimmed, 0.36, 0.45),
      alpha: 1.0,
      parallax: 0.16,
      shimmer: true,
      peakPos: hasBaseMist ? 0.56 : 0.66,
    };
  }

  if (typeof rawMist === 'object') {
    const y = Number.isFinite(rawMist.y) ? rawMist.y : defaultY;
    const height = (Number.isFinite(rawMist.height) && rawMist.height > 4)
      ? Math.min(360, rawMist.height)
      : defaultHeight;
    const alpha = Number.isFinite(rawMist.alpha) ? clamp01(rawMist.alpha, 1) : 1.0;
    const parallax = (Number.isFinite(rawMist.parallax) && rawMist.parallax >= 0) ? rawMist.parallax : 0.16;
    const baseColor = (typeof rawMist.color === 'string' && rawMist.color.trim()) ? rawMist.color.trim() : null;
    const topColor = (typeof rawMist.topColor === 'string' && rawMist.topColor.trim())
      ? rawMist.topColor.trim()
      : (baseColor ? (scaleColorAlpha(baseColor, 0, 1) || 'rgba(220, 190, 150, 0)') : null);
    const midColor = (typeof rawMist.midColor === 'string' && rawMist.midColor.trim())
      ? rawMist.midColor.trim()
      : (baseColor ? scaleColorAlpha(baseColor, 0.68, 0.85) : null);
    const bottomColor = (typeof rawMist.bottomColor === 'string' && rawMist.bottomColor.trim())
      ? rawMist.bottomColor.trim()
      : (baseColor ? scaleColorAlpha(baseColor, 1.0, 0.90) : null);
    const bandColor = (typeof rawMist.bandColor === 'string' && rawMist.bandColor.trim())
      ? rawMist.bandColor.trim()
      : (baseColor ? scaleColorAlpha(baseColor, 0.36, 0.45) : null);
    if (alpha <= 0.005) return null;
    return {
      auto: !baseColor && !topColor && !midColor && !bottomColor,
      y,
      height,
      topColor,
      midColor,
      bottomColor,
      bandColor,
      alpha,
      parallax,
      shimmer: rawMist.shimmer !== false,
      peakPos: Number.isFinite(rawMist.peakPos) ? Math.max(0.25, Math.min(0.88, rawMist.peakPos)) : (hasBaseMist ? 0.56 : 0.66),
    };
  }

  return null;
}

export function normalizeWaterStripConfig(rawWater) {
  if (!rawWater || rawWater === false || typeof rawWater !== 'object') return null;
  const y = Number.isFinite(rawWater.y) ? rawWater.y : 518;
  const height = (Number.isFinite(rawWater.height) && rawWater.height > 4)
    ? Math.min(240, rawWater.height)
    : 56;
  const topColor = (typeof rawWater.topColor === 'string' && rawWater.topColor.trim())
    ? rawWater.topColor.trim()
    : 'rgba(42, 72, 76, 0.0)';
  const midColor = (typeof rawWater.midColor === 'string' && rawWater.midColor.trim())
    ? rawWater.midColor.trim()
    : 'rgba(46, 84, 88, 0.42)';
  const bottomColor = (typeof rawWater.bottomColor === 'string' && rawWater.bottomColor.trim())
    ? rawWater.bottomColor.trim()
    : 'rgba(34, 58, 64, 0.62)';
  const shimmerColor = (typeof rawWater.shimmerColor === 'string' && rawWater.shimmerColor.trim())
    ? rawWater.shimmerColor.trim()
    : 'rgba(255, 224, 152, 0.28)';
  const rippleColor = (typeof rawWater.rippleColor === 'string' && rawWater.rippleColor.trim())
    ? rawWater.rippleColor.trim()
    : (scaleColorAlpha(shimmerColor, 0.56, 0.65) || 'rgba(218, 232, 224, 0.20)');
  const reflectionColor = (typeof rawWater.reflectionColor === 'string' && rawWater.reflectionColor.trim())
    ? rawWater.reflectionColor.trim()
    : (scaleColorAlpha(bottomColor, 0.55, 0.55) || 'rgba(18, 32, 36, 0.32)');
  const parallax = (Number.isFinite(rawWater.parallax) && rawWater.parallax > 0) ? rawWater.parallax : 0.92;
  const flowSpeed = Number.isFinite(rawWater.flowSpeed) ? rawWater.flowSpeed : 28;
  const alpha = Number.isFinite(rawWater.alpha) ? clamp01(rawWater.alpha, 1) : 1;
  const density = (Number.isFinite(rawWater.density) && rawWater.density > 0)
    ? Math.max(0.3, Math.min(2.4, rawWater.density))
    : 1.0;
  const layer = (rawWater.layer === 'behind-road' || rawWater.layer === 'over-road' || rawWater.layer === 'auto')
    ? rawWater.layer
    : 'auto';
  if (alpha <= 0.005) return null;

  return {
    y,
    height,
    topColor,
    midColor,
    bottomColor,
    shimmerColor,
    rippleColor,
    reflectionColor,
    parallax,
    flowSpeed,
    alpha,
    density,
    shoreBlend: rawWater.shoreBlend !== false,
    layer,
  };
}

export function normalizeGroundBlendConfig(rawBlend, zOrder = 'behind-road') {
  if (rawBlend === false || rawBlend === null || rawBlend === 0) return null;

  if (rawBlend === undefined) {
    if (zOrder !== 'behind-road') return null;
    return { height: 14, alpha: 0.22, offsetY: 0, widthRatio: 0.96, color: null, bottomEdgeAo: true };
  }

  let height = 14;
  let alpha = 0.26;
  let offsetY = 0;
  let widthRatio = 0.96;
  let color = null;
  let bottomEdgeAo = true;

  if (rawBlend === true) {
    alpha = 0.26;
  } else if (typeof rawBlend === 'number' && Number.isFinite(rawBlend)) {
    alpha = rawBlend;
  } else if (typeof rawBlend === 'string') {
    color = rawBlend.trim() || null;
    alpha = 0.28;
  } else if (typeof rawBlend === 'object') {
    if (Number.isFinite(rawBlend.height) && rawBlend.height > 0) height = Math.max(2, Math.min(48, rawBlend.height));
    if (Number.isFinite(rawBlend.alpha)) alpha = rawBlend.alpha;
    if (Number.isFinite(rawBlend.offsetY)) offsetY = rawBlend.offsetY;
    if (Number.isFinite(rawBlend.widthRatio) && rawBlend.widthRatio > 0) {
      widthRatio = Math.max(0.4, Math.min(1.2, rawBlend.widthRatio));
    }
    if (typeof rawBlend.color === 'string' && rawBlend.color.trim()) color = rawBlend.color.trim();
    if (rawBlend.bottomEdgeAo === false) bottomEdgeAo = false;
  }

  alpha = clamp01(alpha, 0);
  if (alpha <= 0.005) return null;
  return { height, alpha, offsetY, widthRatio, color, bottomEdgeAo };
}

export function normalizeAtmosphereSoftness(rawSoftness, hasDepthTint = false, zOrder = 'behind-road') {
  if (rawSoftness === false || rawSoftness === null || rawSoftness === 0) return 0;
  if (rawSoftness === undefined) {
    return (zOrder === 'behind-road' && hasDepthTint) ? 0.22 : 0;
  }
  if (rawSoftness === true) {
    return (zOrder === 'behind-road' && hasDepthTint) ? 0.28 : 0;
  }
  if (typeof rawSoftness === 'number' && Number.isFinite(rawSoftness)) {
    return (zOrder === 'behind-road' && hasDepthTint) ? clamp01(rawSoftness, 0) : 0;
  }
  return 0;
}

// 确定性世界空间水波哈希（零闪烁，严格随 scrollX 与 parallax 同步）
function waterHash(cell, salt = 1) {
  let n = Math.imul(cell ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(salt + 31, 0xc2b2ae35);
  n ^= n >>> 13;
  n = Math.imul(n, 0x5bd1e995);
  n ^= n >>> 15;
  return (n >>> 0) / 4294967296;
}

function resolveHorizonMistPaletteForMood(mood, roadThemePreset = '', colorGradePreset = '') {
  if (mood === 'dawn') return HORIZON_MIST_PALETTES.dawn;
  if (mood === 'turbulent') {
    if (colorGradePreset === 'crimson-epic') {
      return {
        topColor: 'rgba(176, 102, 82, 0)',
        midColor: 'rgba(148, 76, 62, 0.30)',
        bottomColor: 'rgba(66, 30, 28, 0.42)',
        bandColor: 'rgba(218, 126, 84, 0.14)',
        alpha: 0.92,
      };
    }
    return HORIZON_MIST_PALETTES.turbulent;
  }
  if (colorGradePreset === 'celadon-mist' || roadThemePreset === 'boardwalk-river') {
    return HORIZON_MIST_PALETTES.jiangnan;
  }
  if (roadThemePreset === 'earth') {
    return HORIZON_MIST_PALETTES.desert;
  }
  return HORIZON_MIST_PALETTES.prosperous;
}

function parseColorToRgba(color, alphaScale = 1) {
  if (!color || typeof color !== 'string') return `rgba(255, 196, 110, ${(0.28 * alphaScale).toFixed(3)})`;
  const c = parseColorComponents(color);
  if (c) {
    const a = Math.max(0, Math.min(1, c.a * alphaScale));
    return `rgba(${c.r}, ${c.g}, ${c.b}, ${a.toFixed(3)})`;
  }
  return color.trim();
}

export class StageRenderer {
  constructor(viewport) {
    this.viewport = viewport;
    this.ctx = viewport.ctx;
    this.particles = new ParticleSystem();
    this.hamster = new HamsterBikeRig();

    this.skyCanvas = createLayerCanvas();
    this.farPanoramaCanvas = createLayerCanvas();
    this.farCanvas = createLayerCanvas();
    this.midCanvas = createLayerCanvas();
    // 声明式资产长卷双缓冲：back 绘于路面之后（建筑/牌坊），front 绘于路面之上（人物立绘不被路面截断）
    this.midBackCanvas = createLayerCanvas();
    this.midFrontCanvas = createLayerCanvas();
    this.roadCanvas = createLayerCanvas(STAGE_W, 180);
    this.nearCanvas = createLayerCanvas(STAGE_W, 130);
    this.depthFgCanvas = createLayerCanvas(STAGE_W, 220);

    // 无缝拼接与景深叠色复用离屏缓冲（按需创建，避免重复分配显存）
    this._skyScratch = null;
    this._farPanoScratch = null;
    this._seamStripA = null;
    this._seamStripB = null;
    this._groundingScratch = null;
    this._groundingStripA = null;
    this._groundingStripB = null;
    this._hedgeBlockScratch = null;
    this._edgeFeatherScratch = null;
    this._groundingMistCanvas = null;
    this._groundingMistLayer = null;
    this._fgTintScratch = null;
    this._tintedSpriteCache = new WeakMap();
    // edgeFeather 预烘焙缓存（切站时清空释放显存，上限 32 条 LRU 防膨胀）
    this._edgeFeatherCache = new Map();
    this._edgeFeatherSourceIds = new WeakMap();
    this._edgeFeatherNextId = 1;

    // midBackCanvas 精准脏块缓存状态（仅当站切换、进入新块、资产就绪或 param 量化桶变化时重绘）
    this._backAssetVersion = 0;
    this._backBlockCacheKey = '';
    this._backBlockVersions = [];
    this._frontBlockHasContent = [];
    this._frontBlockHasPatrol = [];
    this._frontBlockVersions = [];
    this._frontStaticCacheKey = '';

    // 街道无缝缝合层（L2-ground）编译配置与预构建无缝条带
    this._streetGrounding = null;
    this._streetGroundingTiles = { wall: null, hedge: null };

    // 图层融合 TA 管线编译态配置（L1.5 地平线雾带 / L2.8-L3.5 动态水波带 / L8 电影调色与柔光）
    this._horizonMist = null;
    this._waterStrip = null;
    this._colorGrade = null;
    this._roadThemePreset = '';

    this.customArt = createEmptyCustomArt();
    this.currentStationId = null;
    this.lastCacheKey = '';
    this._stationLoadSeq = 0;

    // 预编译后的声明式场景物件列表与多平面视差参数（支持 6.5 层电影多平面景深：L2 中远景/中近景多速视差 + L4.5 近景掠影 + L6 超前景画框）
    this._sceneBackItems = [];
    this._sceneFrontItems = [];
    this._sceneFarItems = [];
    this._sceneFgItems = [];
    this._sceneParallaxLayers = [];
    this._sceneUltraFgItems = [];
    this._ultraFgTileW = STAGE_W;
    this._ultraFgParallax = 1.48;
    this._ultraFgAlpha = 0.56;
    this._midParallaxTileCache = new WeakMap();
    this._patrolMap = new Map();
    this._fgTileW = STAGE_W;
    this._skyParallax = 0;
    this._hasFarPanorama = false;
    this._farPanoramaParallax = 0.15;
    this._farPanoramaAlpha = 1;
    this._farPanoramaAlphaNight = null;
    this._farParallax = 0.18;
    this._syncedPanoramaFor = null;

    // 有限长卷：中景建筑与历史人物合并绘制在同一张世界坐标长卷上（与路面同速推进，绝不循环重复！）
    this._panW = DEFAULT_PANORAMA_W;
    this._blocks = Math.ceil(DEFAULT_PANORAMA_W / STAGE_W);
    this._animFrame = 0;

    // 电影级水墨晕染转场动画状态
    this.transitionAlpha = 0;
    this.transitionPhase = 0; // 0=无, 1=淡入墨幕, 2=晕开散去
  }

  async preload() {
    await this.hamster.preload();
    // 预加载幕末考官「太史老爷爷」水彩立绘（优先 WebP，失败自动回退 PNG）
    if (!this.elderImg) {
      this.elderImg = await new Promise((resolve) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => {
          const fb = new Image();
          fb.onload = () => resolve(fb);
          fb.onerror = () => resolve(null);
          fb.src = './assets/ui/quiz-elder.png';
        };
        img.src = './assets/ui/quiz-elder.webp';
      });
    }
  }

  resize() {
    this.viewport.resize();
  }

  stageToScreen(sx, sy) {
    return this.viewport.stageToScreen(sx, sy);
  }

  triggerInkTransition() {
    this.transitionAlpha = 0.72;
    this.transitionPhase = 2;
  }

  getPanoramaWidth(st) {
    return this.customArt?.sceneManifest?.panoramaWidth || st?.panoramaWidth || DEFAULT_PANORAMA_W;
  }

  // 单一数据源巡游查询：支持传入 patrolId 字符串（供 HUD 题签实时跟踪）或 patrolCfg 对象，与渲染层 0.0px 同步
  getPatrolOffset(patrolCfg, time) {
    if (!patrolCfg) return 0;
    if (typeof patrolCfg === 'string') {
      const entry = this._patrolMap?.get(patrolCfg);
      if (!entry || !entry.patrol) return 0;
      return computePatrolState(time, entry.patrol).offsetX;
    }
    if (!hasPatrol(patrolCfg)) return 0;
    return computePatrolState(time, patrolCfg).offsetX;
  }

  _hasStreetGroundingAssets() {
    const sg = this._streetGrounding;
    if (!sg) return false;
    return Boolean(
      sg.baseMist
      || this._streetGroundingTiles?.wall
      || this._streetGroundingTiles?.hedge
      || this.customArt?.streetGroundingImages?.wall
      || this.customArt?.streetGroundingImages?.hedge
    );
  }

  _useSceneManifestMid() {
    return Boolean(
      this.customArt?.sceneManifest
      && (this.customArt.hasMidAssets || this._hasStreetGroundingAssets())
    );
  }

  _useSceneManifestFar() {
    return Boolean(this.customArt?.sceneManifest && this.customArt.hasFarAssets);
  }

  _useSceneManifestFg() {
    return Boolean(this.customArt?.sceneManifest && this.customArt.hasFgAssets);
  }

  async setStation(station, hooks = null) {
    if (!station) return;
    const seq = ++this._stationLoadSeq;
    this.currentStationId = station.id;
    this.transitionAlpha = 0.55;
    this.transitionPhase = 2;

    // 切站瞬间清空上一站定制资产，避免异步加载期间串站
    this.customArt = createEmptyCustomArt();
    this._sceneBackItems = [];
    this._sceneFrontItems = [];
    this._sceneFarItems = [];
    this._sceneFgItems = [];
    this._sceneParallaxLayers = [];
    this._sceneUltraFgItems = [];
    this._ultraFgTileW = STAGE_W;
    this._ultraFgParallax = 1.48;
    this._ultraFgAlpha = 0.56;
    this._patrolMap.clear();
    this._fgTileW = STAGE_W;
    this._skyParallax = 0;
    this._hasFarPanorama = false;
    this._farPanoramaParallax = 0.15;
    this._farPanoramaAlpha = 1;
    this._farPanoramaAlphaNight = null;
    this._farParallax = 0.18;
    this._streetGrounding = null;
    this._streetGroundingTiles = { wall: null, hedge: null };
    this._horizonMist = null;
    this._waterStrip = null;
    this._colorGrade = null;
    this._roadThemePreset = '';
    this._groundingMistCanvas = null;
    this._groundingMistLayer = null;
    this._syncedPanoramaFor = null;
    this.lastCacheKey = '';
    // 切站时立即释放上一站 edgeFeather 烘焙显存、清空旧站离屏中景画布并重置脏块版本（彻底杜绝跨站人物/建筑残影）
    this._edgeFeatherCache.clear();
    this._backAssetVersion++;
    this._backBlockCacheKey = '';
    this._backBlockVersions = [];
    this._frontBlockHasContent = [];
    this._frontBlockHasPatrol = [];
    this._frontBlockVersions = [];
    this._frontStaticCacheKey = '';
    this.midBackCanvas?.getContext('2d')?.clearRect(0, 0, this.midBackCanvas.width, this.midBackCanvas.height);
    this.midFrontCanvas?.getContext('2d')?.clearRect(0, 0, this.midFrontCanvas.width, this.midFrontCanvas.height);
    this.midCanvas?.getContext('2d')?.clearRect(0, 0, this.midCanvas.width, this.midCanvas.height);
    hooks?.store?.setPanoramaWidth?.(null);
    hooks?.ui?.setFarParallax?.(0.18);

    const custom = await loadStationCustomArt(station.id);
    if (seq !== this._stationLoadSeq || this.currentStationId !== station.id) return;

    this.customArt = custom;
    if (!custom.streetGroundingImages) custom.streetGroundingImages = {};
    this._compileSceneManifest(custom);
    this._syncedPanoramaFor = null;
    hooks?.store?.setPanoramaWidth?.(custom.sceneManifest?.panoramaWidth || null);
    hooks?.ui?.setFarParallax?.(this._farParallax);
    this.lastCacheKey = '';

    // 不修改 art-loader.js，按需异步加载 L0b 独立远山城垣长卷（farPanorama）
    const fpCfg = this._getFarPanoramaConfig(custom.sceneManifest);
    if (fpCfg?.src && !custom.farImages?.__farPanorama) {
      this._ensureFarPanoramaLoaded(station.id, seq, fpCfg.src);
    }

    // 不修改 art-loader.js，按需并发异步加载街道无缝缝合层（streetGrounding: wall + hedge）
    const sgCfg = this._streetGrounding;
    if (sgCfg && (sgCfg.wall?.src || sgCfg.hedge?.src)) {
      this._ensureStreetGroundingLoaded(station.id, seq, custom, sgCfg);
    }
  }

  _getFarPanoramaConfig(manifest) {
    if (!manifest?.farPanorama) return null;
    if (typeof manifest.farPanorama === 'string') {
      return { src: manifest.farPanorama };
    }
    return (typeof manifest.farPanorama === 'object') ? manifest.farPanorama : null;
  }

  _ensureFarPanoramaLoaded(stationId, seq, rawSrc) {
    const urls = buildFarPanoramaUrls(stationId, rawSrc);
    if (!urls.length) return;
    loadLightImage(urls).then((img) => {
      if (!img) return;
      if (seq !== this._stationLoadSeq || this.currentStationId !== stationId) return;
      if (!this.customArt.farImages) this.customArt.farImages = {};
      this.customArt.farImages.__farPanorama = img;
      this.customArt.hasFarPanorama = true;
      this.customArt.hasSceneAssets = true;
      this._hasFarPanorama = true;

      // 异步就绪后同步一次 L0b 视差参数与 L1 默认视差（若 manifest 未显式指定则默认 0.24x）
      const manifest = this.customArt.sceneManifest;
      const fpCfg = this._getFarPanoramaConfig(manifest);
      if (fpCfg) {
        if (typeof fpCfg.parallax === 'number' && Number.isFinite(fpCfg.parallax)) {
          this._farPanoramaParallax = fpCfg.parallax;
        }
        if (typeof fpCfg.alpha === 'number' && Number.isFinite(fpCfg.alpha)) {
          this._farPanoramaAlpha = fpCfg.alpha;
        }
        if (typeof fpCfg.alphaNight === 'number' && Number.isFinite(fpCfg.alphaNight)) {
          this._farPanoramaAlphaNight = fpCfg.alphaNight;
        }
        const farCfg = (manifest?.far && !Array.isArray(manifest.far)) ? manifest.far : null;
        if (manifest?.farParallax == null && farCfg?.parallax == null) {
          this._farParallax = 0.24;
        }
        if (manifest?.horizonMist === undefined && !this._horizonMist) {
          this._horizonMist = normalizeHorizonMistConfig(undefined, {
            hasSceneBackdrop: true,
            hasBaseMist: Boolean(this._streetGrounding?.baseMist),
          });
        }
      }
      this._backAssetVersion++;
      this._backBlockCacheKey = '';
      this._frontStaticCacheKey = '';
      this.lastCacheKey = '';
    });
  }

  _getStreetGroundingConfig(manifest) {
    const raw = manifest?.streetGrounding;
    if (!raw || typeof raw !== 'object') return null;

    const normalizeStrip = (entry, defaults) => {
      if (!entry || entry === false) return null;
      if (typeof entry === 'string') {
        const src = entry.trim();
        return src ? { ...defaults, src } : null;
      }
      if (typeof entry !== 'object') return null;
      const src = typeof entry.src === 'string' ? entry.src.trim() : '';
      const y = Number.isFinite(entry.y) ? entry.y : defaults.y;
      const height = (Number.isFinite(entry.height) && entry.height > 0) ? entry.height : defaults.height;
      const parallax = (Number.isFinite(entry.parallax) && entry.parallax > 0) ? entry.parallax : defaults.parallax;
      const alpha = Number.isFinite(entry.alpha) ? Math.max(0, Math.min(1, entry.alpha)) : defaults.alpha;
      const seamless = entry.seamless !== false;
      const seamlessBlend = Number.isFinite(entry.seamlessBlend) ? Math.max(0, entry.seamlessBlend) : defaults.seamlessBlend;
      const tint = this._resolveDepthTint(entry.tint ?? null, 'prosperous', false);
      const tileWidth = (Number.isFinite(entry.tileWidth) && entry.tileWidth > 0) ? entry.tileWidth : null;
      const trimBounds = entry.trimBounds !== false;
      return { src, y, height, parallax, alpha, seamless, seamlessBlend, tint, tileWidth, trimBounds };
    };

    const wall = normalizeStrip(raw.wall, {
      src: '',
      y: 556,
      height: 156,
      parallax: 1.0,
      alpha: 0.94,
      seamless: true,
      seamlessBlend: 96,
      tint: null,
      tileWidth: null,
      trimBounds: true,
    });

    const hedge = normalizeStrip(raw.hedge, {
      src: '',
      y: 558,
      height: 56,
      parallax: 1.0,
      alpha: 0.96,
      seamless: true,
      seamlessBlend: 96,
      tint: null,
      tileWidth: null,
      trimBounds: true,
    });

    let baseMist = null;
    if (raw.baseMist && typeof raw.baseMist === 'object') {
      const m = raw.baseMist;
      baseMist = {
        y: Number.isFinite(m.y) ? m.y : 495,
        height: (Number.isFinite(m.height) && m.height > 0) ? m.height : 64,
        topColor: typeof m.topColor === 'string' && m.topColor.trim() ? m.topColor.trim() : 'rgba(218, 162, 102, 0)',
        midColor: typeof m.midColor === 'string' && m.midColor.trim() ? m.midColor.trim() : '',
        bottomColor: typeof m.bottomColor === 'string' && m.bottomColor.trim() ? m.bottomColor.trim() : 'rgba(46, 34, 30, 0.52)',
        alpha: Number.isFinite(m.alpha) ? Math.max(0, Math.min(1, m.alpha)) : 1.0,
        parallax: (Number.isFinite(m.parallax) && m.parallax > 0) ? m.parallax : 1.0,
      };
    }

    if (!wall && !hedge && !baseMist) return null;
    return { wall, hedge, baseMist };
  }

  _resolveGroundingImage(slot, slotCfg, custom) {
    if (!slotCfg) return null;
    if (custom?.streetGroundingImages?.[slot]) return custom.streetGroundingImages[slot];
    const props = custom?.props;
    if (props) {
      if (slotCfg.asset && props[slotCfg.asset]) return props[slotCfg.asset];
      if (slotCfg.src && props[slotCfg.src]) return props[slotCfg.src];
    }
    return null;
  }

  _resolveGroundingUrls(stationId, rawSrc, slotCfg = null, custom = null) {
    const direct = buildStationAssetUrls(stationId, rawSrc);
    if (direct.length) return direct;
    // 若 src 填的是 props 字典键名且未直接命中已加载图像，回溯解析其声明的原始共享路径
    const propEntry = (slotCfg?.src && custom?.sceneManifest?.props?.[slotCfg.src])
      || (slotCfg?.asset && custom?.sceneManifest?.props?.[slotCfg.asset]);
    const fallbackRaw = typeof propEntry === 'string' ? propEntry : propEntry?.src;
    return fallbackRaw ? buildStationAssetUrls(stationId, fallbackRaw) : [];
  }

  _ensureStreetGroundingLoaded(stationId, seq, custom, sgCfg) {
    if (!sgCfg) return;
    for (const slot of ['wall', 'hedge']) {
      const slotCfg = sgCfg[slot];
      if (!slotCfg?.src && !slotCfg?.asset) continue;
      // 若 props 字典或本槽已预加载同路径贴图则直接复用
      const preloaded = this._resolveGroundingImage(slot, slotCfg, custom);
      if (preloaded) {
        if (!this.customArt.streetGroundingImages) this.customArt.streetGroundingImages = {};
        this.customArt.streetGroundingImages[slot] = preloaded;
        this._buildStreetGroundingTile(slot);
        this._backAssetVersion++;
        this._backBlockCacheKey = '';
        this._frontStaticCacheKey = '';
        this.lastCacheKey = '';
        continue;
      }
      const urls = this._resolveGroundingUrls(stationId, slotCfg.src, slotCfg, custom);
      if (!urls.length) continue;
      loadLightImage(urls, streetGroundingCache).then((img) => {
        if (!img) return;
        if (seq !== this._stationLoadSeq || this.currentStationId !== stationId) return;
        if (!this.customArt.streetGroundingImages) this.customArt.streetGroundingImages = {};
        this.customArt.streetGroundingImages[slot] = img;
        this._buildStreetGroundingTile(slot);
        this._backAssetVersion++;
        this._backBlockCacheKey = '';
        this._frontStaticCacheKey = '';
        this.lastCacheKey = '';
      });
    }
  }

  // 通用尺寸无缝单瓦片构建器：按源画布真实宽高做 smoothstep + lighter 精确交叉融合，绝不横向拉伸变形
  _buildSeamlessStripFromSource(sourceCanvas, targetCanvas, blendW, srcW, srcH) {
    const clampedBlend = Math.max(0, Math.min(Math.floor(srcW * 0.45), Math.round(blendW || 0)));
    const period = Math.max(16, srcW - clampedBlend);
    if (targetCanvas.width !== period || targetCanvas.height !== srcH) {
      targetCanvas.width = period;
      targetCanvas.height = srcH;
    }

    const tctx = targetCanvas.getContext('2d');
    tctx.save();
    tctx.globalCompositeOperation = 'source-over';
    tctx.clearRect(0, 0, period, srcH);
    tctx.drawImage(sourceCanvas, 0, 0, period, srcH, 0, 0, period, srcH);

    if (clampedBlend >= 4) {
      // 右端 [period..srcW] 乘以 (1 - t)
      const stripR = this._ensureScratchCanvas('_groundingStripA', clampedBlend, srcH);
      const rctx = stripR.getContext('2d');
      rctx.save();
      rctx.globalCompositeOperation = 'source-over';
      rctx.clearRect(0, 0, clampedBlend, srcH);
      rctx.drawImage(sourceCanvas, period, 0, clampedBlend, srcH, 0, 0, clampedBlend, srcH);
      rctx.globalCompositeOperation = 'destination-in';
      rctx.fillStyle = createSmoothAlphaGradient(rctx, clampedBlend, true);
      rctx.fillRect(0, 0, clampedBlend, srcH);
      rctx.restore();

      // 左端 [0..blendW] 乘以 t
      const stripL = this._ensureScratchCanvas('_groundingStripB', clampedBlend, srcH);
      const lctx = stripL.getContext('2d');
      lctx.save();
      lctx.globalCompositeOperation = 'source-over';
      lctx.clearRect(0, 0, clampedBlend, srcH);
      lctx.drawImage(sourceCanvas, 0, 0, clampedBlend, srcH, 0, 0, clampedBlend, srcH);
      lctx.globalCompositeOperation = 'destination-in';
      lctx.fillStyle = createSmoothAlphaGradient(lctx, clampedBlend, false);
      lctx.fillRect(0, 0, clampedBlend, srcH);
      lctx.restore();

      // lighter 精确合成：Out = t * L + (1 - t) * R，透明与半透明边缘均不出现暗缝
      tctx.clearRect(0, 0, clampedBlend, srcH);
      tctx.globalCompositeOperation = 'source-over';
      tctx.drawImage(stripL, 0, 0);
      tctx.globalCompositeOperation = 'lighter';
      tctx.drawImage(stripR, 0, 0);
    }

    tctx.restore();
    return period;
  }

  _buildStreetGroundingTile(slot) {
    const cfg = this._streetGrounding?.[slot];
    const img = this.customArt?.streetGroundingImages?.[slot];
    if (!cfg || !img) {
      if (this._streetGroundingTiles) this._streetGroundingTiles[slot] = null;
      return null;
    }

    const nw = img.naturalWidth || img.width || 0;
    const nh = img.naturalHeight || img.height || 0;
    if (!nw || !nh) {
      this._streetGroundingTiles[slot] = null;
      return null;
    }

    let bounds = cfg.trimBounds !== false ? measureImageOpaqueBounds(img) : null;
    if (!bounds || bounds.sw < 16 || bounds.sh < 8) {
      bounds = { sx: 0, sy: 0, sw: nw, sh: nh };
    }

    const drawH = Math.max(8, Math.round(cfg.height));
    const drawW = cfg.tileWidth
      ? Math.max(64, Math.round(cfg.tileWidth))
      : Math.max(64, Math.round(drawH * (bounds.sw / Math.max(1, bounds.sh))));

    const scratch = this._ensureScratchCanvas('_groundingScratch', drawW, drawH);
    const g = scratch.getContext('2d');
    g.save();
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, drawW, drawH);
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, bounds.sx, bounds.sy, bounds.sw, bounds.sh, 0, 0, drawW, drawH);
    // 支持 tint 微暗后退（source-atop 仅作用于不透明像素，不污染透明背景）
    if (cfg.tint) {
      g.globalCompositeOperation = 'source-atop';
      g.fillStyle = cfg.tint;
      g.fillRect(0, 0, drawW, drawH);
      g.globalCompositeOperation = 'source-over';
    }
    g.restore();

    const blendW = cfg.seamless === false
      ? 0
      : Math.max(0, Math.min(Math.floor(drawW * 0.42), Math.round(cfg.seamlessBlend ?? 96)));
    const tileCanvas = createLayerCanvas(1, 1);
    const period = this._buildSeamlessStripFromSource(scratch, tileCanvas, blendW, drawW, drawH);

    const tile = {
      canvas: tileCanvas,
      period,
      drawW,
      drawH,
      y: cfg.y,
      topY: Math.round(cfg.y - drawH),
      alpha: cfg.alpha,
      parallax: cfg.parallax ?? 1.0,
      isL1World: Math.abs((cfg.parallax ?? 1.0) - 1.0) < 0.001,
    };
    if (!this._streetGroundingTiles) this._streetGroundingTiles = { wall: null, hedge: null };
    this._streetGroundingTiles[slot] = tile;
    return tile;
  }

  _buildGroundingMistCanvas() {
    const mist = this._streetGrounding?.baseMist;
    if (!mist || mist.alpha <= 0.005) {
      this._groundingMistCanvas = null;
      return null;
    }
    const h = Math.max(1, Math.ceil(mist.height));
    const c = this._ensureScratchCanvas('_groundingMistCanvas', 16, h);
    const g = c.getContext('2d');
    g.clearRect(0, 0, c.width, h);
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, mist.topColor);
    if (mist.midColor) {
      grad.addColorStop(0.5, mist.midColor);
    }
    grad.addColorStop(1, mist.bottomColor);
    g.fillStyle = grad;
    g.fillRect(0, 0, c.width, h);
    return {
      canvas: c,
      y: mist.y,
      height: mist.height,
      alpha: mist.alpha,
      parallax: mist.parallax ?? 1.0,
      isL1World: Math.abs((mist.parallax ?? 1.0) - 1.0) < 0.001,
    };
  }

  _drawGroundingStripInRange(ctx, tile, x0, x1, phaseOffset = 0, targetTopY = tile.topY) {
    if (!tile || !tile.canvas || tile.period <= 0 || tile.alpha <= 0.005) return;
    const period = tile.period;
    const rawMod = ((phaseOffset % period) + period) % period;
    const normOff = rawMod >= period ? 0 : rawMod;
    const startX = Math.floor(x0 - normOff);
    const drawTopY = Math.round(targetTopY);
    ctx.save();
    ctx.globalAlpha = tile.alpha;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    for (let x = startX; x < x1; x += period) {
      ctx.drawImage(tile.canvas, x, drawTopY, period, tile.canvas.height);
    }
    ctx.restore();
  }

  // 街边灌木树篱带绘制（支持 clearHedgeFront 局部羽化避让，如大明宫含元殿正中龙尾道石阶露台阶而不被树篱遮挡）
  _drawGroundingHedgeForBlock(ctx, hedgeTile, entries, bx0, bx1) {
    if (!hedgeTile || !hedgeTile.canvas || hedgeTile.period <= 0 || hedgeTile.alpha <= 0.005) return;

    const clearItems = [];
    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      if (!entry?.raw?.clearHedgeFront) continue;
      if (entry.maxX < bx0 || entry.minX > bx1) continue;
      clearItems.push(entry);
    }

    if (!clearItems.length) {
      this._drawGroundingStripInRange(ctx, hedgeTile, 0, STAGE_W, bx0);
      return;
    }

    const scratch = this._ensureScratchCanvas('_hedgeBlockScratch', STAGE_W, hedgeTile.drawH);
    const hctx = scratch.getContext('2d');
    hctx.clearRect(0, 0, STAGE_W, hedgeTile.drawH);
    this._drawGroundingStripInRange(hctx, hedgeTile, 0, STAGE_W, bx0, 0);

    // 仅在独立灌木缓冲上做 destination-out 软羽化，绝不擦伤底层已绘制的建筑石阶像素
    hctx.save();
    hctx.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < clearItems.length; i++) {
      const entry = clearItems[i];
      const cfg = entry.raw.clearHedgeFront;
      const localCenterX = entry.x - bx0;
      let clearW = Math.min(entry.drawW * 0.36, 240);
      let offsetX = 0;
      let feather = 48;
      let keepAlpha = 0;

      if (cfg === 'full' || cfg === 'all') {
        clearW = entry.drawW;
        feather = 42;
      } else if (typeof cfg === 'object') {
        if (Number.isFinite(cfg.width) && cfg.width > 0) {
          clearW = cfg.width;
        } else if (Number.isFinite(cfg.widthRatio) && cfg.widthRatio > 0) {
          clearW = entry.drawW * Math.min(1, cfg.widthRatio);
        }
        if (Number.isFinite(cfg.offsetX)) offsetX = cfg.offsetX;
        if (Number.isFinite(cfg.feather) && cfg.feather >= 0) feather = cfg.feather;
        if (Number.isFinite(cfg.keepAlpha)) keepAlpha = Math.max(0, Math.min(1, cfg.keepAlpha));
      }

      const cL = localCenterX + offsetX - clearW * 0.5;
      const cR = localCenterX + offsetX + clearW * 0.5;
      const zoneL = Math.max(0, cL - feather);
      const zoneR = Math.min(STAGE_W, cR + feather);
      if (zoneR <= zoneL) continue;

      const eraseAlpha = 1 - keepAlpha;
      if (eraseAlpha <= 0.005) continue;

      hctx.save();
      hctx.beginPath();
      hctx.rect(zoneL, 0, zoneR - zoneL, hedgeTile.drawH);
      hctx.clip();

      if (feather > 0 && cL > zoneL) {
        const lg = hctx.createLinearGradient(cL - feather, 0, cL, 0);
        lg.addColorStop(0, 'rgba(0, 0, 0, 0)');
        lg.addColorStop(1, `rgba(0, 0, 0, ${eraseAlpha.toFixed(3)})`);
        hctx.fillStyle = lg;
        hctx.fillRect(cL - feather, 0, feather, hedgeTile.drawH);
      }

      const midL = Math.max(zoneL, cL);
      const midR = Math.min(zoneR, cR);
      if (midR > midL) {
        hctx.fillStyle = `rgba(0, 0, 0, ${eraseAlpha.toFixed(3)})`;
        hctx.fillRect(midL, 0, midR - midL, hedgeTile.drawH);
      }

      if (feather > 0 && cR < zoneR) {
        const rg = hctx.createLinearGradient(cR, 0, cR + feather, 0);
        rg.addColorStop(0, `rgba(0, 0, 0, ${eraseAlpha.toFixed(3)})`);
        rg.addColorStop(1, 'rgba(0, 0, 0, 0)');
        hctx.fillStyle = rg;
        hctx.fillRect(cR, 0, feather, hedgeTile.drawH);
      }

      hctx.restore();
    }
    hctx.restore();

    ctx.drawImage(scratch, 0, hedgeTile.topY);
  }

  // L2a + L2-ground 统一分块渲染：严格按 baseMist → wall → 主建筑(_sceneBackItems) → hedge 四层有机咬合
  _drawSceneBackBlocks(ctx, time, param, mood, fromBlock, toBlock) {
    const mistLayer = this._groundingMistLayer || (this._streetGrounding?.baseMist
      ? (this._groundingMistLayer = this._buildGroundingMistCanvas())
      : null);
    const wallTile = (this._streetGroundingTiles?.wall && this._streetGroundingTiles.wall.isL1World)
      ? this._streetGroundingTiles.wall
      : null;
    const hedgeTile = (this._streetGroundingTiles?.hedge && this._streetGroundingTiles.hedge.isL1World)
      ? this._streetGroundingTiles.hedge
      : null;
    const entries = this._sceneBackItems;

    for (let b = fromBlock; b < toBlock; b++) {
      const bx0 = b * STAGE_W;
      const bx1 = bx0 + STAGE_W;
      ctx.save();
      ctx.translate(bx0, 0);
      ctx.beginPath();
      ctx.rect(0, 0, STAGE_W, STAGE_H);
      ctx.clip();
      ctx.clearRect(0, 0, STAGE_W, STAGE_H);

      // 1. 路北暮色接地暖雾带（柔和过渡远山冷色与街道暖色）
      if (mistLayer && mistLayer.isL1World && mistLayer.canvas) {
        ctx.save();
        ctx.globalAlpha = mistLayer.alpha;
        ctx.drawImage(mistLayer.canvas, 0, mistLayer.y, STAGE_W, mistLayer.height);
        ctx.restore();
      }

      // 2. 连绵盛唐院墙与木构连廊无缝条（1.0x 填补建筑间空隙，底边紧贴 wall.y）
      if (wallTile) {
        this._drawGroundingStripInRange(ctx, wallTile, 0, STAGE_W, bx0);
      }

      // 3. 现有主建筑层（酒楼、牌坊、大雁塔、胡饼摊、石拱桥、含元殿稳立于院墙之上）
      for (let i = 0; i < entries.length; i++) {
        const entry = entries[i];
        if (entry.maxX < bx0 || entry.minX > bx1) continue;
        this._drawSceneItem(ctx, entry, entry.x - bx0, entry.y, time, param, mood);
      }

      // 4. 街边低矮灌木树篱与太湖石带（压住建筑基座与牌坊柱脚，自动避让 clearHedgeFront 石阶）
      if (hedgeTile) {
        this._drawGroundingHedgeForBlock(ctx, hedgeTile, entries, bx0, bx1);
      }

      ctx.restore();
    }
  }

  // 兼容未来显式配置非 1.0x 视差的接地条带（默认 1.0x 已烘焙进 midBackCanvas，零视差错位）
  _drawParallaxGroundingSlot(ctx, slot, scroll) {
    const tile = this._streetGroundingTiles?.[slot];
    if (!tile || tile.isL1World) return;
    this._drawGroundingStripInRange(ctx, tile, 0, STAGE_W, scroll * tile.parallax);
  }

  _ensureScratchCanvas(propName, w = STAGE_W, h = STAGE_H) {
    let c = this[propName];
    if (!c) {
      c = createLayerCanvas(w, h);
      this[propName] = c;
    } else if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
    }
    return c;
  }

  // 按需只增不减扩容离屏缓冲，避免不同尺寸建筑交替绘制时反复触发画布重分配
  _ensureGrowableScratchCanvas(propName, minW, minH) {
    const w = Math.max(1, Math.ceil(minW));
    const h = Math.max(1, Math.ceil(minH));
    let c = this[propName];
    if (!c) {
      c = createLayerCanvas(w, h);
      this[propName] = c;
    } else if (c.width < w || c.height < h) {
      c.width = Math.max(c.width, w);
      c.height = Math.max(c.height, h);
    }
    return c;
  }

  // 将 1280px 单屏画布构建为无缝循环单瓦片：使用 lighter 精确线性交叉融合，同时兼容不透明天空与透明背景远山长卷
  _buildSeamlessTileFromSource(sourceCanvas, targetCanvas, blendW) {
    const clampedBlend = Math.max(0, Math.min(Math.floor(STAGE_W * 0.45), Math.round(blendW || 0)));
    const period = STAGE_W - clampedBlend;
    if (targetCanvas.width !== period || targetCanvas.height !== STAGE_H) {
      targetCanvas.width = period;
      targetCanvas.height = STAGE_H;
    }

    const tctx = targetCanvas.getContext('2d');
    tctx.save();
    tctx.globalCompositeOperation = 'source-over';
    tctx.clearRect(0, 0, period, STAGE_H);
    tctx.drawImage(sourceCanvas, 0, 0, period, STAGE_H, 0, 0, period, STAGE_H);

    if (clampedBlend >= 4) {
      // 右端 [period..STAGE_W] 乘以 (1 - t)
      const stripR = this._ensureScratchCanvas('_seamStripA', clampedBlend, STAGE_H);
      const rctx = stripR.getContext('2d');
      rctx.save();
      rctx.globalCompositeOperation = 'source-over';
      rctx.clearRect(0, 0, clampedBlend, STAGE_H);
      rctx.drawImage(sourceCanvas, period, 0, clampedBlend, STAGE_H, 0, 0, clampedBlend, STAGE_H);
      rctx.globalCompositeOperation = 'destination-in';
      rctx.fillStyle = createSmoothAlphaGradient(rctx, clampedBlend, true);
      rctx.fillRect(0, 0, clampedBlend, STAGE_H);
      rctx.restore();

      // 左端 [0..blendW] 乘以 t
      const stripL = this._ensureScratchCanvas('_seamStripB', clampedBlend, STAGE_H);
      const lctx = stripL.getContext('2d');
      lctx.save();
      lctx.globalCompositeOperation = 'source-over';
      lctx.clearRect(0, 0, clampedBlend, STAGE_H);
      lctx.drawImage(sourceCanvas, 0, 0, clampedBlend, STAGE_H, 0, 0, clampedBlend, STAGE_H);
      lctx.globalCompositeOperation = 'destination-in';
      lctx.fillStyle = createSmoothAlphaGradient(lctx, clampedBlend, false);
      lctx.fillRect(0, 0, clampedBlend, STAGE_H);
      lctx.restore();

      // lighter 精确合成：Out = t * L + (1 - t) * R，全透明/半透明边缘均不出现暗缝
      tctx.clearRect(0, 0, clampedBlend, STAGE_H);
      tctx.globalCompositeOperation = 'source-over';
      tctx.drawImage(stripL, 0, 0);
      tctx.globalCompositeOperation = 'lighter';
      tctx.drawImage(stripR, 0, 0);
    }

    tctx.restore();
    return period;
  }

  _resolveDepthTint(depthTint, mood, isFg = false) {
    if (depthTint === false || depthTint === null || depthTint === undefined || depthTint === 0) {
      return null;
    }
    if (depthTint === true) {
      if (isFg) return 'rgba(12, 9, 18, 0.42)';
      if (mood === 'turbulent') return 'rgba(32, 34, 44, 0.22)';
      if (mood === 'dawn') return 'rgba(54, 38, 30, 0.16)';
      return 'rgba(22, 18, 36, 0.18)';
    }
    if (typeof depthTint === 'number' && Number.isFinite(depthTint)) {
      const a = Math.max(0, Math.min(0.85, depthTint));
      if (a <= 0.005) return null;
      if (isFg) return `rgba(12, 9, 18, ${a.toFixed(3)})`;
      if (mood === 'turbulent') return `rgba(32, 34, 44, ${a.toFixed(3)})`;
      if (mood === 'dawn') return `rgba(54, 38, 30, ${a.toFixed(3)})`;
      return `rgba(22, 18, 36, ${a.toFixed(3)})`;
    }
    if (typeof depthTint === 'string') {
      const trimmed = depthTint.trim();
      return trimmed || null;
    }
    if (typeof depthTint === 'object' && depthTint.color) {
      return typeof depthTint.alpha === 'number'
        ? parseColorToRgba(depthTint.color, depthTint.alpha)
        : depthTint.color;
    }
    return null;
  }

  // 使用 source-atop 预着色透明贴图并按 (img, bounds, tint) 缓存，既不污染透明背景又零每帧重复开销
  _getTintedSprite(img, bounds, tintColor) {
    const integrated = this._getIntegratedSprite(img, bounds, { tintColor });
    return integrated ? integrated.canvas : null;
  }

  _resolveGroundBlendRgb(gb, mood) {
    if (gb?.color) {
      const c = parseColorComponents(gb.color);
      if (c) return [c.r, c.g, c.b];
    }
    if (mood === 'turbulent') return [18, 20, 28];
    if (mood === 'dawn') return [38, 22, 16];
    return [26, 18, 14];
  }

  _resolveAtmosphereWrapColor(mood) {
    const gradeId = this._colorGrade?.preset || '';
    if (gradeId === 'celadon-mist' || this._roadThemePreset === 'boardwalk-river') {
      return 'rgba(182, 212, 206, 1)';
    }
    if (gradeId === 'crimson-epic') return 'rgba(218, 126, 88, 1)';
    if (mood === 'turbulent') return 'rgba(128, 140, 156, 1)';
    if (mood === 'dawn') return 'rgba(248, 210, 148, 1)';
    if (this._roadThemePreset === 'earth') return 'rgba(218, 178, 126, 1)';
    return 'rgba(232, 190, 134, 1)';
  }

  // 统一建筑级离屏精灵合成缓存：一次性完成边缘微柔焦 + depthTint 后退着色 + 空气透视光雾包裹 + 底边 14px 压暗（零每帧开销）
  _getIntegratedSprite(img, bounds, opts = {}) {
    if (!img || !bounds) return null;
    const tintColor = opts.tintColor || null;
    const softness = clamp01(opts.softness, 0);
    const bottomAo = opts.bottomAo || null;
    const bottomAoColor = opts.bottomAoColor || null;
    const drawH = Number.isFinite(opts.drawH) && opts.drawH > 0 ? opts.drawH : bounds.sh;
    const wrapColor = (softness > 0.01 && opts.wrapColor) ? opts.wrapColor : null;

    if (!tintColor && softness <= 0.01 && !bottomAo) return null;

    let perImg = this._tintedSpriteCache.get(img);
    if (!perImg) {
      perImg = new Map();
      this._tintedSpriteCache.set(img, perImg);
    }

    const aoSig = bottomAo
      ? `${bottomAo.height.toFixed(1)}:${bottomAo.alpha.toFixed(3)}:${bottomAoColor || ''}`
      : '';
    const key = `ig:${bounds.sx}:${bounds.sy}:${bounds.sw}:${bounds.sh}:${tintColor || ''}:${softness.toFixed(3)}:${wrapColor || ''}:${aoSig}`;
    if (perImg.has(key)) return perImg.get(key);

    const maxDim = 1024;
    const ratio = Math.min(1, maxDim / Math.max(1, bounds.sw, bounds.sh));
    const coreW = Math.max(1, Math.round(bounds.sw * ratio));
    const coreH = Math.max(1, Math.round(bounds.sh * ratio));
    const padPx = softness > 0.01 ? 4 : 0;
    const cw = coreW + padPx * 2;
    const ch = coreH + padPx * 2;

    const c = createLayerCanvas(cw, ch);
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';

    // 1. 氛围边缘融合（atmosphereSoftness）：底层 8 向微偏移轻柔焦，仅软化最外圈 1.2~2.2px 抠图轮廓，主体内部瓦片雕花保持 100% 锐利
    if (softness > 0.01) {
      const r = 0.75 + softness * 1.45;
      const diag = r * 0.707;
      const offsets = [
        [-r, 0], [r, 0], [0, -r], [0, r],
        [-diag, -diag], [diag, -diag], [-diag, diag], [diag, diag],
      ];
      const haloAlpha = Math.min(0.15, softness * 0.21);
      g.save();
      g.globalAlpha = haloAlpha;
      for (let i = 0; i < offsets.length; i++) {
        g.drawImage(
          img,
          bounds.sx,
          bounds.sy,
          bounds.sw,
          bounds.sh,
          padPx + offsets[i][0],
          padPx + offsets[i][1],
          coreW,
          coreH,
        );
      }
      g.restore();
    }

    // 2. 绘制清晰主体像素
    g.drawImage(img, bounds.sx, bounds.sy, bounds.sw, bounds.sh, padPx, padPx, coreW, coreH);

    // 3. source-atop 仅作用于不透明主体像素（绝不污染透明背景、桥洞或拱门）
    g.globalCompositeOperation = 'source-atop';
    if (tintColor) {
      g.fillStyle = tintColor;
      g.fillRect(0, 0, cw, ch);
    }

    // 空气透视边缘/顶部光雾包裹：令街后高大城楼与院墙自然柔和退后半步
    if (wrapColor) {
      const topWrapA = Math.min(0.16, softness * 0.28);
      const botWrapA = topWrapA * 0.35;
      const wg = g.createLinearGradient(0, padPx, 0, padPx + coreH);
      wg.addColorStop(0, scaleColorAlpha(wrapColor, topWrapA, 0.25) || 'rgba(0, 0, 0, 0)');
      wg.addColorStop(0.65, scaleColorAlpha(wrapColor, topWrapA * 0.65, 0.18) || 'rgba(0, 0, 0, 0)');
      wg.addColorStop(1, scaleColorAlpha(wrapColor, botWrapA, 0.12) || 'rgba(0, 0, 0, 0)');
      g.fillStyle = wg;
      g.fillRect(0, padPx, cw, coreH);
    }

    // 底边 14px 渐进式底脚内收 AO：精确压暗建筑自身底缘，消除与树篱/土壤交界处的亮边硬切
    if (bottomAo && bottomAo.alpha > 0.005 && bottomAoColor) {
      const aoPx = Math.max(2, Math.min(coreH * 0.22, (bottomAo.height / Math.max(1, drawH)) * coreH));
      const aoTop = Math.max(0, padPx + coreH - aoPx);
      const aoPeak = Math.min(0.42, bottomAo.alpha * 1.28);
      const ag = g.createLinearGradient(0, aoTop, 0, ch);
      ag.addColorStop(0, 'rgba(0, 0, 0, 0)');
      ag.addColorStop(0.55, scaleColorAlpha(bottomAoColor, aoPeak * 0.46, 0.45) || 'rgba(0, 0, 0, 0)');
      ag.addColorStop(0.92, scaleColorAlpha(bottomAoColor, aoPeak, 0.45) || 'rgba(0, 0, 0, 0)');
      ag.addColorStop(1, scaleColorAlpha(bottomAoColor, aoPeak * 0.85, 0.45) || 'rgba(0, 0, 0, 0)');
      g.fillStyle = ag;
      g.fillRect(0, aoTop, cw, ch - aoTop);
    }

    g.globalCompositeOperation = 'source-over';

    const sprite = {
      canvas: c,
      padXRatio: coreW > 0 ? padPx / coreW : 0,
      padYRatio: coreH > 0 ? padPx / coreH : 0,
    };
    perImg.set(key, sprite);
    return sprite;
  }

  _resolveSceneItemImage(custom, item, fallbackDicts) {
    if (!item) return null;
    for (const dict of fallbackDicts) {
      if (!dict) continue;
      if (item.asset && dict[item.asset]) return dict[item.asset];
      if (item.src && dict[item.src]) return dict[item.src];
    }
    return null;
  }

  _prepareSceneEntry(item, img, layerDefaults = {}, zOrder = 'behind-road') {
    if (!item || !img) return null;
    const trim = item.trimBounds !== false;
    const bounds = trim
      ? measureImageOpaqueBounds(img)
      : { sx: 0, sy: 0, sw: img.naturalWidth || img.width, sh: img.naturalHeight || img.height };
    if (!bounds || !bounds.sw || !bounds.sh) return null;

    const uniformScale = item.scale ?? layerDefaults.scale ?? 1;
    const scaleX = item.scaleX ?? uniformScale;
    const scaleY = item.scaleY ?? uniformScale;
    const drawW = typeof item.width === 'number'
      ? item.width
      : (typeof item.height === 'number' ? item.height * (bounds.sw / bounds.sh) : bounds.sw * scaleX);
    const drawH = typeof item.height === 'number'
      ? item.height
      : (typeof item.width === 'number' ? item.width * (bounds.sh / bounds.sw) : bounds.sh * scaleY);

    const anchorX = item.anchorX ?? layerDefaults.anchorX ?? 0.5;
    const anchorY = item.anchorY ?? layerDefaults.anchorY ?? 1.0;
    const x = typeof item.x === 'number' ? item.x : 0;
    const y = typeof item.y === 'number' ? item.y : (zOrder === 'on-road' ? 552 : GROUND_Y + 4);

    const glows = Array.isArray(item.glow) ? item.glow : (item.glow ? [item.glow] : []);
    const maxGlowR = glows.reduce((acc, g) => Math.max(acc, (g?.r || 120) * 1.2), 0);
    const patrol = normalizePatrolConfig(item);
    // 巡游人物往返会向左或向右走出 range，左右包围盒均留足 range 边距防止跨块裁剪
    const patrolPad = patrol ? patrol.range : 0;
    const pad = Math.max(24, maxGlowR) + patrolPad;

    const resolvedDepthTint = item.depthTint !== undefined
      ? item.depthTint
      : (layerDefaults.depthTint !== undefined ? layerDefaults.depthTint : (zOrder === 'behind-road' ? true : null));
    const hasDepthTint = Boolean(
      resolvedDepthTint !== false
      && resolvedDepthTint !== null
      && resolvedDepthTint !== undefined
      && resolvedDepthTint !== 0
      && (typeof resolvedDepthTint !== 'number' || resolvedDepthTint > 0.005)
    );
    const rawGroundBlend = item.groundBlend !== undefined ? item.groundBlend : layerDefaults.groundBlend;
    const rawAtmosphereSoftness = item.atmosphereSoftness !== undefined
      ? item.atmosphereSoftness
      : layerDefaults.atmosphereSoftness;
    const rawEdgeFeather = item.edgeFeather !== undefined ? item.edgeFeather : layerDefaults.edgeFeather;

    return {
      raw: item,
      img,
      bounds,
      drawW,
      drawH,
      scaleX: drawW / bounds.sw,
      scaleY: drawH / bounds.sh,
      anchorX,
      anchorY,
      x,
      y,
      flipX: Boolean(item.flipX),
      alpha: item.alpha ?? layerDefaults.alpha ?? 1,
      depthAlpha: item.depthAlpha ?? layerDefaults.depthAlpha ?? 1,
      depthTint: resolvedDepthTint,
      hasDepthTint,
      groundBlend: normalizeGroundBlendConfig(rawGroundBlend, zOrder),
      atmosphereSoftness: normalizeAtmosphereSoftness(rawAtmosphereSoftness, hasDepthTint, zOrder),
      edgeFeather: normalizeEdgeFeather(rawEdgeFeather, zOrder, drawW),
      rotation: item.rotation ?? 0,
      shadow: item.shadow !== undefined ? item.shadow : layerDefaults.shadow,
      glows,
      bobAmp: item.bobAmp ?? layerDefaults.bobAmp ?? 0,
      bobFreq: item.bobFreq ?? layerDefaults.bobFreq ?? 2.2,
      swayAmp: item.swayAmp ?? layerDefaults.swayAmp ?? 0,
      swayFreq: item.swayFreq ?? layerDefaults.swayFreq ?? 1.6,
      patrol,
      driftSpeed: patrol ? patrol.speed : 0,
      driftRange: patrol ? patrol.range : 240,
      phase: item.phase ?? (x * 0.017 + y * 0.009),
      minParam: item.minParam,
      maxParam: item.maxParam,
      zOrder,
      minX: x - drawW * anchorX - pad,
      maxX: x + drawW * (1 - anchorX) + pad,
    };
  }

  _resolveZOrder(layer, item) {
    const explicit = String(item?.zOrder || layer?.zOrder || '').trim().toLowerCase();
    if (explicit === 'on-road' || explicit === 'above-road' || explicit === 'front-road') return 'on-road';
    if (explicit === 'foreground' || explicit === 'near-fg' || explicit === 'behind-hamster-fg') return 'foreground';
    if (explicit === 'behind-road') return 'behind-road';
    if (/npc|cast|char|person/i.test(layer?.id || '')) return 'on-road';
    if (/^fg[-_]|foreground/i.test(layer?.id || '')) return 'foreground';
    return 'behind-road';
  }

  _compileSceneManifest(custom) {
    this._sceneBackItems = [];
    this._sceneFrontItems = [];
    this._sceneFarItems = [];
    this._sceneFgItems = [];
    this._sceneParallaxLayers = [];
    this._sceneUltraFgItems = [];
    this._ultraFgTileW = STAGE_W;
    this._ultraFgParallax = 1.48;
    this._ultraFgAlpha = 0.56;
    this._patrolMap.clear();
    this._fgTileW = STAGE_W;
    this._skyParallax = 0;
    this._hasFarPanorama = false;
    this._farPanoramaParallax = 0.15;
    this._farPanoramaAlpha = 1;
    this._farPanoramaAlphaNight = null;
    this._farParallax = 0.18;
    this._streetGrounding = null;
    this._streetGroundingTiles = { wall: null, hedge: null };
    this._horizonMist = null;
    this._waterStrip = null;
    this._colorGrade = null;
    this._roadThemePreset = '';
    this._groundingMistCanvas = null;
    this._groundingMistLayer = null;
    this._backAssetVersion++;
    this._backBlockCacheKey = '';
    this._backBlockVersions = [];
    this._frontBlockHasContent = [];
    this._frontBlockHasPatrol = [];
    this._frontBlockVersions = [];
    this._frontStaticCacheKey = '';

    const manifest = custom?.sceneManifest;
    if (!manifest) return;

    const skyCfg = (manifest.sky && typeof manifest.sky === 'object') ? manifest.sky : null;
    this._skyParallax = (typeof skyCfg?.parallax === 'number' && skyCfg.parallax > 0) ? skyCfg.parallax : 0;

    const fpCfg = this._getFarPanoramaConfig(manifest);
    this._hasFarPanorama = Boolean(fpCfg && custom.farImages?.__farPanorama);
    this._farPanoramaParallax = (typeof fpCfg?.parallax === 'number' && Number.isFinite(fpCfg.parallax))
      ? fpCfg.parallax
      : 0.15;
    this._farPanoramaAlpha = (typeof fpCfg?.alpha === 'number' && Number.isFinite(fpCfg.alpha))
      ? fpCfg.alpha
      : 1;
    this._farPanoramaAlphaNight = (typeof fpCfg?.alphaNight === 'number' && Number.isFinite(fpCfg.alphaNight))
      ? fpCfg.alphaNight
      : null;

    const farCfg = (manifest.far && !Array.isArray(manifest.far)) ? manifest.far : null;
    this._farParallax = manifest.farParallax ?? farCfg?.parallax ?? (this._hasFarPanorama ? 0.24 : 0.18);

    // 1. 编译远景物件
    const farItems = Array.isArray(manifest.far)
      ? manifest.far
      : (Array.isArray(manifest.far?.items) ? manifest.far.items : []);
    for (const item of farItems) {
      if (!item) continue;
      const img = this._resolveSceneItemImage(custom, item, [custom.farImages, custom.props, custom.npcs]);
      const entry = this._prepareSceneEntry(
        item,
        img,
        { alpha: 0.86, shadow: false, depthTint: false, groundBlend: false, atmosphereSoftness: 0 },
        'behind-road',
      );
      if (entry) this._sceneFarItems.push(entry);
    }

    // 2. 编译中景长卷物件（支持多平面视差：0.20~0.98x 中远/中近景独立视差层 + 1.0x 建筑主层 + 1.0x 人物层 + >1.0x 前景掠影层）
    const layers = Array.isArray(manifest.layers) ? manifest.layers : [];
    const parallaxBuckets = new Map();
    let maxFgX = 0;
    for (const layer of layers) {
      if (!layer || !Array.isArray(layer.items)) continue;
      const layerParallax = (typeof layer.parallax === 'number' && Number.isFinite(layer.parallax))
        ? layer.parallax
        : null;
      for (const item of layer.items) {
        if (!item) continue;
        const zOrder = this._resolveZOrder(layer, item);
        const img = this._resolveSceneItemImage(custom, item, [custom.npcs, custom.props, custom.fgImages]);
        const entry = this._prepareSceneEntry(item, img, layer, zOrder);
        if (!entry) continue;
        if (zOrder === 'foreground') {
          entry.fgParallax = (typeof item.parallax === 'number' && Number.isFinite(item.parallax))
            ? item.parallax
            : (layerParallax ?? 1.15);
          entry.fgLayerAlpha = (typeof layer.alpha === 'number' && Number.isFinite(layer.alpha)) ? layer.alpha : 1;
          this._sceneFgItems.push(entry);
          if (entry.x > maxFgX) maxFgX = entry.x;
          continue;
        }
        if (zOrder === 'on-road') {
          this._sceneFrontItems.push(entry);
        } else if (layerParallax !== null && layerParallax >= 0.2 && layerParallax < 0.99) {
          const pKey = layerParallax.toFixed(3);
          let bucket = parallaxBuckets.get(pKey);
          if (!bucket) {
            bucket = {
              id: layer.id || `mid-parallax-${pKey}`,
              parallax: layerParallax,
              tileWidth: layer.tileWidth || 0,
              depthAlpha: (typeof layer.depthAlpha === 'number' && Number.isFinite(layer.depthAlpha)) ? layer.depthAlpha : 1,
              maxX: 0,
              items: [],
            };
            parallaxBuckets.set(pKey, bucket);
          }
          bucket.items.push(entry);
          if (entry.x > bucket.maxX) bucket.maxX = entry.x;
        } else {
          this._sceneBackItems.push(entry);
        }
        const patrolKey = entry.raw?.patrolId || entry.raw?.id;
        if (patrolKey && (zOrder === 'on-road' || entry.patrol)) {
          this._patrolMap.set(patrolKey, entry);
        }
      }
    }
    this._sceneParallaxLayers = Array.from(parallaxBuckets.values())
      .sort((a, b) => a.parallax - b.parallax)
      .map((bucket) => ({
        ...bucket,
        tileWidth: bucket.tileWidth || Math.max(STAGE_W, Math.ceil((bucket.maxX + 420) / STAGE_W) * STAGE_W),
      }));

    // 3. 编译高视差前景物件（兼容 manifest.foreground 与 manifest.layers[zOrder="foreground"]）
    const fgCfg = (manifest.foreground && !Array.isArray(manifest.foreground)) ? manifest.foreground : null;
    const fgItems = Array.isArray(manifest.foreground)
      ? manifest.foreground
      : (Array.isArray(manifest.foreground?.items) ? manifest.foreground.items : []);
    for (let i = 0; i < this._sceneFgItems.length; i++) {
      if (this._sceneFgItems[i].x > maxFgX) maxFgX = this._sceneFgItems[i].x;
    }
    for (const item of fgItems) {
      if (!item) continue;
      const img = this._resolveSceneItemImage(custom, item, [custom.fgImages, custom.props, custom.npcs]);
      const entry = this._prepareSceneEntry(
        item,
        img,
        { shadow: false, depthTint: false, groundBlend: false, atmosphereSoftness: 0, alpha: fgCfg?.alpha ?? 1 },
        'on-road',
      );
      if (entry) {
        entry.fgParallax = (typeof item.parallax === 'number' && Number.isFinite(item.parallax))
          ? item.parallax
          : (fgCfg?.parallax ?? manifest?.foregroundParallax ?? 1.15);
        entry.fgLayerAlpha = (typeof fgCfg?.alpha === 'number' && Number.isFinite(fgCfg.alpha)) ? fgCfg.alpha : 1;
        this._sceneFgItems.push(entry);
        if (entry.x > maxFgX) maxFgX = entry.x;
      }
    }
    if (fgCfg?.tileWidth) {
      this._fgTileW = fgCfg.tileWidth;
    } else if (maxFgX > STAGE_W) {
      this._fgTileW = manifest.panoramaWidth || Math.ceil((maxFgX + 360) / STAGE_W) * STAGE_W;
    } else {
      this._fgTileW = STAGE_W;
    }

    // 3.5 编译 L6 超前景画框掠影层（1.45x~1.55x 极速掠过左右画面边缘，严格位于仓鼠之后但留空画面中央绝不挡脸）
    const ufgCfg = (manifest.ultraForeground && !Array.isArray(manifest.ultraForeground)) ? manifest.ultraForeground : null;
    const ufgItems = Array.isArray(manifest.ultraForeground)
      ? manifest.ultraForeground
      : (Array.isArray(manifest.ultraForeground?.items) ? manifest.ultraForeground.items : []);
    let maxUfgX = 0;
    for (const item of ufgItems) {
      if (!item) continue;
      const img = this._resolveSceneItemImage(custom, item, [custom.fgImages, custom.props, custom.npcs]);
      const entry = this._prepareSceneEntry(
        item,
        img,
        { shadow: false, depthTint: false, groundBlend: false, atmosphereSoftness: 0, alpha: ufgCfg?.alpha ?? 0.56 },
        'on-road',
      );
      if (entry) {
        this._sceneUltraFgItems.push(entry);
        if (entry.x > maxUfgX) maxUfgX = entry.x;
      }
    }
    this._ultraFgParallax = (typeof ufgCfg?.parallax === 'number' && Number.isFinite(ufgCfg.parallax)) ? ufgCfg.parallax : 1.48;
    this._ultraFgAlpha = (typeof ufgCfg?.alpha === 'number' && Number.isFinite(ufgCfg.alpha)) ? ufgCfg.alpha : 0.56;
    this._ultraFgTileW = ufgCfg?.tileWidth || Math.max(STAGE_W, Math.ceil((maxUfgX + 360) / STAGE_W) * STAGE_W);

    // 4. 编译街道无缝缝合层（L2-ground：baseMist + wall + hedge）
    this._streetGrounding = this._getStreetGroundingConfig(manifest);
    this._groundingMistLayer = null;
    if (this._streetGrounding) {
      if (this._streetGrounding.baseMist) {
        this._groundingMistLayer = this._buildGroundingMistCanvas();
      }
      if (custom.streetGroundingImages?.wall) {
        this._buildStreetGroundingTile('wall');
      }
      if (custom.streetGroundingImages?.hedge) {
        this._buildStreetGroundingTile('hedge');
      }
    }

    // 5. 编译图层融合 TA 管线配置（L1.5 地平线空气透视雾带 / L2.8-L3.5 动态水波带 / L8 电影调色与柔光）
    const rawRoadTheme = manifest.roadTheme;
    const roadThemeStr = typeof rawRoadTheme === 'string'
      ? rawRoadTheme.trim().toLowerCase()
      : String(rawRoadTheme?.preset || rawRoadTheme?.type || rawRoadTheme?.style || '').trim().toLowerCase();
    if (/boardwalk|river|canal|jiangnan/.test(roadThemeStr)) {
      this._roadThemePreset = 'boardwalk-river';
    } else if (/earth|dirt|desert|silkroad/.test(roadThemeStr)) {
      this._roadThemePreset = 'earth';
    } else if (/snow|winter|cobble/.test(roadThemeStr)) {
      this._roadThemePreset = 'snow-cobble';
    } else if (/rail|tram|modern|asphalt/.test(roadThemeStr)) {
      this._roadThemePreset = 'modern-rail';
    } else if (roadThemeStr) {
      this._roadThemePreset = 'stone-imperial';
    } else {
      this._roadThemePreset = '';
    }

    const hasSceneBackdrop = Boolean(
      this._useSceneManifestMid()
      || this._hasFarPanorama
      || this._useSceneManifestFar()
    );
    this._horizonMist = normalizeHorizonMistConfig(manifest.horizonMist, {
      hasSceneBackdrop,
      hasBaseMist: Boolean(this._streetGrounding?.baseMist),
    });
    this._waterStrip = normalizeWaterStripConfig(manifest.waterStrip);
    this._colorGrade = normalizeColorGradeConfig(
      manifest.atmosphere?.colorGrade,
      manifest.atmosphere?.halation,
    );
  }

  _drawSkyLayer(sctx, st, kit, mood) {
    const custom = this.customArt;
    const manifest = custom.sceneManifest;
    const skyImg = custom.skyImage || custom.bg;

    if (this.skyCanvas.width !== STAGE_W || this.skyCanvas.height !== STAGE_H) {
      this.skyCanvas.width = STAGE_W;
      this.skyCanvas.height = STAGE_H;
    }
    sctx.clearRect(0, 0, STAGE_W, STAGE_H);

    if (skyImg) {
      const skyCfg = (manifest?.sky && typeof manifest.sky === 'object') ? manifest.sky : {};
      const heightRatio = skyCfg.heightRatio ?? 1.0;
      const offsetY = skyCfg.offsetY ?? 0;
      const skyAlpha = skyCfg.alpha ?? 1.0;
      const drawH = Math.max(1, Math.round(STAGE_H * heightRatio));

      // 先在单屏缓冲绘制完整天空，再按需做交叉渐变无缝瓦片（避免滚动接缝出现生硬竖线）
      const scratch = this._ensureScratchCanvas('_skyScratch', STAGE_W, STAGE_H);
      const g = scratch.getContext('2d');
      g.clearRect(0, 0, STAGE_W, STAGE_H);

      if (offsetY > 0 || offsetY + drawH < STAGE_H) {
        const fallback = g.createLinearGradient(0, 0, 0, STAGE_H);
        fallback.addColorStop(0, mood === 'turbulent' ? '#241e22' : mood === 'dawn' ? '#24476e' : '#182038');
        fallback.addColorStop(1, mood === 'turbulent' ? '#4a3730' : mood === 'dawn' ? '#d8a878' : '#3a2c2b');
        g.fillStyle = fallback;
        g.fillRect(0, 0, STAGE_W, STAGE_H);
      }

      g.save();
      g.imageSmoothingEnabled = true;
      g.imageSmoothingQuality = 'high';
      g.globalAlpha = Math.max(0, Math.min(1, skyAlpha));
      g.drawImage(skyImg, 0, offsetY, STAGE_W, drawH);
      g.restore();

      // 天空底部与地面之间做柔和渐隐过渡，避免产生生硬水平接缝
      if (skyCfg.blendBottom !== false && offsetY + drawH < STAGE_H) {
        const seamY = Math.max(0, offsetY + drawH - 36);
        const blend = g.createLinearGradient(0, seamY, 0, offsetY + drawH + 24);
        blend.addColorStop(0, 'rgba(30, 22, 24, 0)');
        blend.addColorStop(1, mood === 'turbulent' ? 'rgba(62, 48, 42, 0.72)' : 'rgba(54, 40, 36, 0.55)');
        g.fillStyle = blend;
        g.fillRect(0, seamY, STAGE_W, 64);
      }

      const defaultBlend = this._skyParallax > 0 ? 140 : 0;
      const blendW = skyCfg.seamless === false ? 0 : (skyCfg.seamlessBlend ?? defaultBlend);
      if (this._skyParallax > 0 && blendW > 0) {
        this._buildSeamlessTileFromSource(scratch, this.skyCanvas, blendW);
      } else {
        sctx.drawImage(scratch, 0, 0);
      }
      return;
    }

    if (st.drawSkyLayer) {
      st.drawSkyLayer(sctx, kit);
    } else {
      const bg = sctx.createLinearGradient(0, 0, 0, GROUND_Y);
      bg.addColorStop(0, mood === 'turbulent' ? '#362d2a' : mood === 'dawn' ? '#265382' : '#4a6c7a');
      bg.addColorStop(1, mood === 'turbulent' ? '#9c694e' : mood === 'dawn' ? '#f6d8a4' : '#d7c39c');
      sctx.fillStyle = bg;
      sctx.fillRect(0, 0, STAGE_W, STAGE_H);
    }
  }

  // L0b 独立青绿远山城垣移动视差长卷（透明背景 PNG，经交叉渐变无缝平铺于天空与远宫之间）
  _drawFarPanoramaLayer() {
    const custom = this.customArt;
    const fpImg = custom.farImages?.__farPanorama;
    if (!fpImg || !custom.sceneManifest?.farPanorama) {
      this._hasFarPanorama = false;
      const fpctx = this.farPanoramaCanvas.getContext('2d');
      fpctx.clearRect(0, 0, this.farPanoramaCanvas.width, this.farPanoramaCanvas.height);
      return;
    }

    this._hasFarPanorama = true;
    const fpCfg = this._getFarPanoramaConfig(custom.sceneManifest) || {};
    const heightRatio = fpCfg.heightRatio ?? 1.0;
    const offsetY = fpCfg.y ?? fpCfg.offsetY ?? 0;
    const drawH = Math.max(1, Math.round(STAGE_H * heightRatio));
    const blendW = fpCfg.seamless === false ? 0 : (fpCfg.seamlessBlend ?? 120);

    const scratch = this._ensureScratchCanvas('_farPanoScratch', STAGE_W, STAGE_H);
    const g = scratch.getContext('2d');
    g.clearRect(0, 0, STAGE_W, STAGE_H);
    g.save();
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    g.drawImage(fpImg, 0, offsetY, STAGE_W, drawH);
    g.restore();

    this._buildSeamlessTileFromSource(scratch, this.farPanoramaCanvas, blendW);
  }

  _drawFarLayer(fctx, st, kit, mood) {
    fctx.clearRect(0, 0, STAGE_W, STAGE_H);
    const custom = this.customArt;
    const manifest = custom.sceneManifest;
    const farCfg = (manifest?.far && !Array.isArray(manifest.far)) ? manifest.far : {};

    if (this._useSceneManifestFar()) {
      if (farCfg.keepCodeFar && st.drawFarLayer) {
        st.drawFarLayer(fctx, kit);
      }
      const farBg = custom.farImages?.__bg;
      if (farBg) {
        fctx.save();
        fctx.imageSmoothingEnabled = true;
        fctx.imageSmoothingQuality = 'high';
        fctx.globalAlpha = farCfg.alpha ?? 0.9;
        const drawH = Math.round(STAGE_H * (farCfg.heightRatio ?? 1.0));
        fctx.drawImage(farBg, 0, farCfg.offsetY ?? 0, STAGE_W, drawH);
        fctx.restore();
      }
      for (const entry of this._sceneFarItems) {
        this._drawSceneItem(fctx, entry, entry.x, entry.y, kit.time, kit.param, mood);
        if (entry.raw.tile) {
          if (entry.x < STAGE_W * 0.5) {
            this._drawSceneItem(fctx, entry, entry.x + STAGE_W, entry.y, kit.time, kit.param, mood);
          }
          if (entry.x > STAGE_W * 0.5) {
            this._drawSceneItem(fctx, entry, entry.x - STAGE_W, entry.y, kit.time, kit.param, mood);
          }
        }
      }
      // 远景空气透视薄雾，托出建筑与远山的层次感
      if (farCfg.mist !== false) {
        const mistAlpha = farCfg.mistAlpha ?? (mood === 'turbulent' ? 0.34 : 0.26);
        const mistColor = farCfg.mistColor || (
          mood === 'turbulent'
            ? `rgba(116, 128, 146, ${mistAlpha})`
            : mood === 'dawn'
              ? `rgba(246, 206, 152, ${mistAlpha})`
              : `rgba(182, 134, 118, ${mistAlpha})`
        );
        const mistTop = farCfg.mistTop ?? (GROUND_Y - 190);
        const mg = fctx.createLinearGradient(0, mistTop, 0, GROUND_Y + 18);
        mg.addColorStop(0, 'rgba(0, 0, 0, 0)');
        mg.addColorStop(1, mistColor);
        fctx.fillStyle = mg;
        fctx.fillRect(0, mistTop, STAGE_W, GROUND_Y + 18 - mistTop);
      }
      return;
    }

    if (st.drawFarLayer) {
      st.drawFarLayer(fctx, kit);
    }
  }

  _rebuildLayerCaches(st, param, mood, time) {
    const kit = { STAGE_W, STAGE_H, GROUND_Y, param, mood, time, scrollX: 0 };
    const roadCfg = typeof st.road === 'function' ? st.road(kit) : (st.road || {});

    // L0a 天空星月
    const sctx = this.skyCanvas.getContext('2d');
    this._drawSkyLayer(sctx, st, kit, mood);

    // L0b 独立青绿远山城垣移动视差长卷
    this._drawFarPanoramaLayer();

    // L1 远景宫阙 / 远景建筑层
    const fctx = this.farCanvas.getContext('2d');
    this._drawFarLayer(fctx, st, kit, mood);

    // L2 中景世界坐标长卷（同步 sceneManifest.panoramaWidth，确保 6400px 等自定义长卷尺寸精准）
    this._panW = this.getPanoramaWidth(st);
    this._blocks = Math.ceil(this._panW / STAGE_W);

    if (this._useSceneManifestMid()) {
      if (this.midBackCanvas.width !== this._panW) this.midBackCanvas.width = this._panW;
      if (this.midBackCanvas.height !== STAGE_H) this.midBackCanvas.height = STAGE_H;
      if (this.midFrontCanvas.width !== this._panW) this.midFrontCanvas.width = this._panW;
      if (this.midFrontCanvas.height !== STAGE_H) this.midFrontCanvas.height = STAGE_H;

      const bctx = this.midBackCanvas.getContext('2d');
      const frctx = this.midFrontCanvas.getContext('2d');
      this._drawSceneBackBlocks(bctx, time, param, mood, 0, this._blocks);
      this._drawSceneMidBlocks(frctx, this._sceneFrontItems, time, param, mood, 0, this._blocks);

      // 预统计每个人物分块是否包含巡游动画（patrol）：静态块仅切站/换参数时画一次，60fps 零重复清屏重绘
      this._frontBlockHasPatrol = new Array(this._blocks).fill(false);
      for (let b = 0; b < this._blocks; b++) {
        const bx0 = b * STAGE_W;
        const bx1 = bx0 + STAGE_W;
        for (let i = 0; i < this._sceneFrontItems.length; i++) {
          const entry = this._sceneFrontItems[i];
          if (entry.patrol && entry.maxX >= bx0 && entry.minX <= bx1) {
            this._frontBlockHasPatrol[b] = true;
            break;
          }
        }
      }

      // 刚整卷重建完毕：同步标记所有 back/front 静态块版本，避免切站后第 2 帧立即重复重绘
      const backParamBucket = Math.round(param * 30);
      const backBlockVer = `${this.currentStationId || ''}:${this._backAssetVersion}:${backParamBucket}:${mood}`;
      this._backBlockVersions = new Array(this._blocks).fill(backBlockVer);
      this._frontBlockVersions = new Array(this._blocks).fill(backBlockVer);
      const initFirst = 0;
      const initLast = Math.min(this._blocks, 2);
      this._backBlockCacheKey = `${backBlockVer}:${initFirst}..${initLast}`;
      this._frontStaticCacheKey = `${backBlockVer}:${initFirst}..${initLast}`;
    } else {
      if (this.midCanvas.width !== this._panW) this.midCanvas.width = this._panW;
      if (this.midCanvas.height !== STAGE_H) this.midCanvas.height = STAGE_H;
      const mctx = this.midCanvas.getContext('2d');
      this._drawMidBlocks(mctx, st, kit, time, 0, this._blocks);
    }

    // L3 路面
    const rctx = this.roadCanvas.getContext('2d');
    rctx.clearRect(0, 0, STAGE_W, 180);
    rctx.save();
    rctx.translate(0, -(GROUND_Y - 6));
    drawRoad(rctx, 0, roadCfg);
    rctx.restore();

    // L6 近景宫灯柱与花灌丛
    const nctx = this.nearCanvas.getContext('2d');
    nctx.clearRect(0, 0, STAGE_W, 130);
    if (this.customArt.fg) {
      nctx.drawImage(this.customArt.fg, 0, 0, STAGE_W, 130);
    } else if (!st.hideDefaultNear) {
      nctx.save();
      nctx.translate(0, -(GROUND_Y - 48));
      drawNearSceneryTile(nctx, { era: st.act, mood });
      nctx.restore();
    }

    // L6.5 电影级近景暗调景深掠过层（低垂柳枝/古松梢剪影，骑行时以 1.85x 极速掠过，瞬间拉出大片景深！）
    const dctx = this.depthFgCanvas.getContext('2d');
    dctx.clearRect(0, 0, STAGE_W, 220);
    if (st.depthForeground !== false) {
      this._buildDepthForeground(dctx, mood);
    }
  }

  // 声明式场景长卷分块绘制：仅重绘落入当前块包围盒的物件，兼顾跨界建筑完整与低开销
  _drawSceneMidBlocks(ctx, entries, time, param, mood, fromBlock, toBlock) {
    if (!this._frontBlockHasContent || this._frontBlockHasContent.length < toBlock) {
      const next = new Array(Math.max(toBlock, this._blocks || 0)).fill(false);
      if (this._frontBlockHasContent) {
        for (let k = 0; k < this._frontBlockHasContent.length; k++) {
          next[k] = this._frontBlockHasContent[k];
        }
      }
      this._frontBlockHasContent = next;
    }

    for (let b = fromBlock; b < toBlock; b++) {
      const bx0 = b * STAGE_W;
      const bx1 = bx0 + STAGE_W;
      let hasVisibleEntry = false;
      for (let i = 0; i < entries.length; i++) {
        const entry = entries[i];
        if (entry.maxX < bx0 || entry.minX > bx1) continue;
        hasVisibleEntry = true;
        break;
      }

      // 若该块本帧无人物且上一帧也为空，跳过该块裁剪与清屏
      if (!hasVisibleEntry) {
        if (this._frontBlockHasContent[b]) {
          ctx.save();
          ctx.translate(bx0, 0);
          ctx.beginPath();
          ctx.rect(0, 0, STAGE_W, STAGE_H);
          ctx.clip();
          ctx.clearRect(0, 0, STAGE_W, STAGE_H);
          ctx.restore();
          this._frontBlockHasContent[b] = false;
        }
        continue;
      }

      ctx.save();
      ctx.translate(bx0, 0);
      ctx.beginPath();
      ctx.rect(0, 0, STAGE_W, STAGE_H);
      ctx.clip();
      ctx.clearRect(0, 0, STAGE_W, STAGE_H);

      for (let i = 0; i < entries.length; i++) {
        const entry = entries[i];
        if (entry.maxX < bx0 || entry.minX > bx1) continue;
        this._drawSceneItem(ctx, entry, entry.x - bx0, entry.y, time, param, mood);
      }
      ctx.restore();
      this._frontBlockHasContent[b] = true;
    }
  }

  // 建筑底座 14px 渐进式地面接触融合压暗带（椭圆柔裁剪 + 垂直渐进暗带，把底脚自然压进树篱与土壤中）
  _drawGroundBlendAo(ctx, entry, drawX, targetY, visAlpha, mood) {
    const gb = entry.groundBlend;
    if (!gb || gb.alpha <= 0.005) return;
    const baseY = targetY + entry.drawH * (1 - entry.anchorY) + gb.offsetY;
    const gbW = Math.max(20, entry.drawW * gb.widthRatio);
    const gbH = gb.height;
    const peakA = gb.alpha * visAlpha;
    if (!Number.isFinite(baseY) || !Number.isFinite(gbW) || !Number.isFinite(gbH) || peakA <= 0.005) return;

    const [r, g, b] = this._resolveGroundBlendRgb(gb, mood);
    const topY = baseY - gbH * 0.72;
    const botY = baseY + gbH * 0.28;
    const centerY = baseY - gbH * 0.10;
    const ellRx = Math.max(12, gbW * 0.52);
    const ellRy = Math.max(6, gbH * 0.62);

    ctx.save();
    ctx.beginPath();
    ctx.ellipse(drawX, centerY, ellRx, ellRy, 0, 0, Math.PI * 2);
    ctx.clip();

    const grad = ctx.createLinearGradient(0, topY, 0, botY);
    grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0)`);
    grad.addColorStop(0.56, `rgba(${r}, ${g}, ${b}, ${(peakA * 0.52).toFixed(3)})`);
    grad.addColorStop(0.80, `rgba(${r}, ${g}, ${b}, ${peakA.toFixed(3)})`);
    grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
    ctx.fillStyle = grad;
    ctx.fillRect(drawX - ellRx - 2, topY, (ellRx + 2) * 2, Math.max(2, botY - topY));
    ctx.restore();
  }

  // edgeFeather 羽化贴图预烘焙缓存：同一建筑同尺寸仅做一次 destination-in 遮罩合成，后续 1 次 drawImage 零合成开销
  _getEdgeFeatherSprite(sourceObj, bounds, dstW, dstH, edgeFeather) {
    if (!sourceObj || !edgeFeather || dstW <= 4 || dstH <= 4) return null;
    let srcId = this._edgeFeatherSourceIds.get(sourceObj);
    if (!srcId) {
      srcId = this._edgeFeatherNextId++;
      this._edgeFeatherSourceIds.set(sourceObj, srcId);
    }
    const bSig = bounds ? `${bounds.sx}:${bounds.sy}:${bounds.sw}:${bounds.sh}` : 'full';
    const key = `${srcId}:${bSig}:${dstW.toFixed(2)}:${dstH.toFixed(2)}:${edgeFeather.left}:${edgeFeather.right}`;
    const existing = this._edgeFeatherCache.get(key);
    if (existing) {
      // 刷新 LRU 顺序
      this._edgeFeatherCache.delete(key);
      this._edgeFeatherCache.set(key, existing);
      return existing;
    }

    if (this._edgeFeatherCache.size >= EDGE_FEATHER_CACHE_MAX) {
      const oldestKey = this._edgeFeatherCache.keys().next().value;
      if (oldestKey !== undefined) this._edgeFeatherCache.delete(oldestKey);
    }

    const sw = Math.max(1, Math.ceil(dstW));
    const sh = Math.max(1, Math.ceil(dstH));
    const c = createLayerCanvas(sw, sh);
    const sctx = c.getContext('2d');
    sctx.save();
    sctx.globalCompositeOperation = 'source-over';
    sctx.imageSmoothingEnabled = true;
    sctx.imageSmoothingQuality = 'high';

    if (bounds) {
      sctx.drawImage(sourceObj, bounds.sx, bounds.sy, bounds.sw, bounds.sh, 0, 0, dstW, dstH);
    } else {
      sctx.drawImage(sourceObj, 0, 0, sourceObj.width, sourceObj.height, 0, 0, dstW, dstH);
    }

    // destination-in 水平渐变遮罩：左 0→1、中段 1、右 1→0，彻底融化 90° 垂直刀切边
    sctx.globalCompositeOperation = 'destination-in';
    const leftRatio = Math.min(0.49, edgeFeather.left / dstW);
    const rightRatio = Math.min(0.49, edgeFeather.right / dstW);
    const maskGrad = sctx.createLinearGradient(0, 0, dstW, 0);
    if (leftRatio > 0.001) {
      maskGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
      maskGrad.addColorStop(leftRatio * 0.35, 'rgba(0, 0, 0, 0.28)');
      maskGrad.addColorStop(leftRatio, 'rgba(0, 0, 0, 1)');
    } else {
      maskGrad.addColorStop(0, 'rgba(0, 0, 0, 1)');
    }
    if (rightRatio > 0.001) {
      const rStart = Math.max(leftRatio, 1 - rightRatio);
      maskGrad.addColorStop(rStart, 'rgba(0, 0, 0, 1)');
      maskGrad.addColorStop(1 - rightRatio * 0.35, 'rgba(0, 0, 0, 0.28)');
      maskGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    } else {
      maskGrad.addColorStop(1, 'rgba(0, 0, 0, 1)');
    }
    sctx.fillStyle = maskGrad;
    sctx.fillRect(0, 0, dstW, dstH);
    sctx.restore();

    this._edgeFeatherCache.set(key, c);
    return c;
  }

  // 渲染单个声明式透明资产物件（支持接触地影、底座 14px 接地 AO、后退景深/边缘柔化、呼吸起伏、微风摇曳、暖色灯火脉动光晕）
  _drawSceneItem(ctx, entry, targetX, targetY, time, param, mood, layerTintOverride = null, layerAlphaScale = 1) {
    const { raw, img, bounds, drawW, drawH, scaleX, scaleY, anchorX, anchorY, flipX, phase } = entry;

    // 可选按站内互动参数（如白昼/上元夜）淡入淡出，并叠加景深透明微调
    let visAlpha = entry.alpha * (entry.depthAlpha ?? 1) * layerAlphaScale;
    if (typeof entry.minParam === 'number') {
      visAlpha *= Math.max(0, Math.min(1, (param - entry.minParam) / 0.18));
    }
    if (typeof entry.maxParam === 'number') {
      visAlpha *= Math.max(0, Math.min(1, (entry.maxParam - param) / 0.18));
    }
    if (visAlpha <= 0.005) return;

    const patrolState = entry.patrol ? computePatrolState(time, entry.patrol) : null;
    const effectiveBobAmp = entry.bobAmp
      ? (patrolState ? entry.bobAmp * (0.45 + 0.55 * patrolState.walkFactor) : entry.bobAmp)
      : 0;
    const bobY = effectiveBobAmp ? Math.sin(time * entry.bobFreq + phase) * effectiveBobAmp : 0;
    const swayRad = entry.swayAmp ? Math.sin(time * entry.swayFreq + phase) * (entry.swayAmp * Math.PI / 180) : 0;
    const driftX = patrolState ? patrolState.offsetX : 0;
    const effectiveFlipX = (patrolState && entry.patrol.turnOnPatrol)
      ? resolveEffectiveFlipX(flipX, entry.patrol.nativeFacingDir, patrolState.facingDir)
      : flipX;
    const drawX = targetX + driftX;
    const drawY = targetY + bobY;

    // 1. 柔和接触地影（固定贴地，不随人物呼吸浮空）
    if (entry.shadow) {
      const shCfg = typeof entry.shadow === 'object' ? entry.shadow : {};
      const rx = shCfg.rx ?? Math.max(16, drawW * 0.34);
      const ry = shCfg.ry ?? Math.max(5, Math.min(14, drawW * 0.042));
      const shAlpha = (shCfg.alpha ?? (mood === 'turbulent' ? 0.38 : 0.32)) * visAlpha;
      const shY = targetY + (shCfg.offsetY ?? -2);
      const shColor = shCfg.color || '16, 10, 14';
      ctx.save();
      ctx.translate(drawX, shY);
      ctx.scale(1, ry / Math.max(1, rx));
      const sg = ctx.createRadialGradient(0, 0, rx * 0.12, 0, 0, rx);
      sg.addColorStop(0, `rgba(${shColor}, ${shAlpha.toFixed(3)})`);
      sg.addColorStop(0.68, `rgba(${shColor}, ${(shAlpha * 0.45).toFixed(3)})`);
      sg.addColorStop(1, `rgba(${shColor}, 0)`);
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 1.5 底座 14px 渐进式地面接触融合压暗（behind-road 建筑/地标，把底脚压进土壤与花丛）
    if (entry.groundBlend) {
      this._drawGroundBlendAo(ctx, entry, drawX, targetY, visAlpha, mood);
    }

    // 2. 透明绘本贴图主体（支持后退空气透视 depthTint、轻度氛围边缘融合 atmosphereSoftness 与底边 14px 内收 AO）
    const isFgOverride = Boolean(layerTintOverride);
    const tintColor = this._resolveDepthTint(
      raw.tint !== undefined ? raw.tint : (layerTintOverride ?? entry.depthTint),
      mood,
      isFgOverride,
    );
    const allowGroundEdgeAo = Boolean(
      entry.groundBlend
      && entry.groundBlend.bottomEdgeAo !== false
      && entry.zOrder === 'behind-road'
      && !isFgOverride
    );
    const allowAtmosphereSoft = Boolean(
      entry.atmosphereSoftness > 0.01
      && tintColor
      && entry.zOrder === 'behind-road'
      && !isFgOverride
    );
    const gbRgb = entry.groundBlend ? this._resolveGroundBlendRgb(entry.groundBlend, mood) : null;
    const bottomAoColor = allowGroundEdgeAo && gbRgb ? `rgb(${gbRgb[0]}, ${gbRgb[1]}, ${gbRgb[2]})` : null;

    const integratedSprite = this._getIntegratedSprite(img, bounds, {
      tintColor,
      bottomAo: allowGroundEdgeAo ? entry.groundBlend : null,
      bottomAoColor,
      softness: allowAtmosphereSoft ? entry.atmosphereSoftness : 0,
      wrapColor: allowAtmosphereSoft ? this._resolveAtmosphereWrapColor(mood) : null,
      drawH,
    });

    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, visAlpha));
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    // 巡游转身时围绕物件中心 anchorX = 0.5 翻转，确保零位置跳变
    const patrolCenterFix = (patrolState && effectiveFlipX && anchorX !== 0.5) ? (1 - 2 * anchorX) * drawW : 0;
    ctx.translate(drawX + patrolCenterFix, drawY);
    const rot = entry.rotation + swayRad;
    if (rot) ctx.rotate(rot);
    if (effectiveFlipX) ctx.scale(-1, 1);

    const padW = (integratedSprite && integratedSprite.canvas) ? drawW * integratedSprite.padXRatio : 0;
    const padH = (integratedSprite && integratedSprite.canvas) ? drawH * integratedSprite.padYRatio : 0;
    const dstX = -drawW * anchorX - padW;
    const dstY = -drawH * anchorY - padH;
    const dstW = drawW + padW * 2;
    const dstH = drawH + padH * 2;

    // 水平边缘羽化（edgeFeather）：预烘焙按 (源, 尺寸, leftPx, rightPx) 缓存，后续重绘零 destination-in 合成开销
    const edgeFeather = entry.edgeFeather;
    if (edgeFeather && entry.zOrder === 'behind-road' && dstW > 4 && dstH > 4) {
      const featheredCanvas = (integratedSprite && integratedSprite.canvas)
        ? this._getEdgeFeatherSprite(integratedSprite.canvas, null, dstW, dstH, edgeFeather)
        : this._getEdgeFeatherSprite(img, bounds, dstW, dstH, edgeFeather);
      if (featheredCanvas) {
        ctx.drawImage(
          featheredCanvas,
          0,
          0,
          featheredCanvas.width,
          featheredCanvas.height,
          dstX,
          dstY,
          dstW,
          dstH,
        );
      }
    } else if (integratedSprite && integratedSprite.canvas) {
      ctx.drawImage(
        integratedSprite.canvas,
        0,
        0,
        integratedSprite.canvas.width,
        integratedSprite.canvas.height,
        dstX,
        dstY,
        dstW,
        dstH,
      );
    } else {
      ctx.drawImage(
        img,
        bounds.sx,
        bounds.sy,
        bounds.sw,
        bounds.sh,
        dstX,
        dstY,
        dstW,
        dstH,
      );
    }
    ctx.restore();

    // 3. 暖色灯火脉动光晕（lighter 叠加，让建筑窗灯与宫灯在柔和后退的同时依然温暖通透）
    if (entry.glows.length) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < entry.glows.length; i++) {
        const g = entry.glows[i];
        if (!g) continue;
        let gStrength = visAlpha;
        if (typeof g.minParam === 'number') {
          gStrength *= Math.max(0, Math.min(1, (param - g.minParam) / 0.25));
        }
        if (gStrength <= 0.005) continue;

        const pulseAmp = g.pulseAmp ?? 0.14;
        const pulseFreq = g.pulseFreq ?? 2.6;
        const pulse = 1 + Math.sin(time * pulseFreq + phase + i * 1.3) * pulseAmp;
        const gx = drawX + (g.x ?? 0) * scaleX * (effectiveFlipX ? -1 : 1);
        const gy = drawY + (g.y ?? 0) * scaleY;
        const r = Math.max(8, (g.r ?? 120) * pulse * ((scaleX + scaleY) * 0.5));
        const baseColor = g.color || 'rgba(255, 190, 95, 0.28)';

        const rg = ctx.createRadialGradient(gx, gy, r * 0.06, gx, gy, r);
        rg.addColorStop(0, parseColorToRgba(baseColor, gStrength * pulse));
        rg.addColorStop(0.55, parseColorToRgba(baseColor, gStrength * pulse * 0.42));
        rg.addColorStop(1, parseColorToRgba(baseColor, 0));
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.arc(gx, gy, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  // L6 声明式前景高速掠过层：支持 1.42x~1.5x 高视差与 depthBlurAlpha / tint 暗调前景剪影
  _drawSceneForeground(ctx, scroll, time, param, mood) {
    const manifest = this.customArt.sceneManifest;
    const fgCfg = (manifest?.foreground && !Array.isArray(manifest.foreground)) ? manifest.foreground : {};
    const parallax = fgCfg.parallax ?? manifest?.foregroundParallax ?? 1.42;
    const tileW = Math.max(STAGE_W, this._fgTileW || STAGE_W);
    const depthBlurAlpha = (typeof fgCfg.depthBlurAlpha === 'number' && Number.isFinite(fgCfg.depthBlurAlpha))
      ? Math.max(0, Math.min(1, fgCfg.depthBlurAlpha))
      : 1;
    const fgTint = this._resolveDepthTint(fgCfg.tint ?? null, mood, true);

    const fgBg = this.customArt.fgImages?.__bg;
    if (fgBg) {
      const fgBgAlpha = depthBlurAlpha * (fgCfg.alpha ?? 1);
      if (fgBgAlpha > 0.005) {
        const drawH = Math.max(1, Math.round(STAGE_H * (fgCfg.heightRatio ?? 1.0)));
        const offsetY = fgCfg.y ?? fgCfg.offsetY ?? 0;
        const drawW = fgCfg.tileWidth || Math.max(STAGE_W, Math.round(drawH * ((fgBg.naturalWidth || fgBg.width) / Math.max(1, fgBg.naturalHeight || fgBg.height))));
        const srcSprite = fgTint
          ? this._getTintedSprite(fgBg, {
            sx: 0,
            sy: 0,
            sw: fgBg.naturalWidth || fgBg.width || STAGE_W,
            sh: fgBg.naturalHeight || fgBg.height || STAGE_H,
          }, fgTint)
          : fgBg;

        if (srcSprite) {
          const rawMod = ((scroll * parallax) % drawW + drawW) % drawW;
          const startX = Math.floor(rawMod >= drawW ? 0 : -rawMod);
          const drawTopY = Math.round(offsetY);
          ctx.save();
          ctx.globalAlpha = fgBgAlpha;
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          for (let x = startX; x < STAGE_W; x += drawW) {
            ctx.drawImage(srcSprite, x, drawTopY, drawW, drawH);
          }
          ctx.restore();
        }
      }
    }

    for (let i = 0; i < this._sceneFgItems.length; i++) {
      const entry = this._sceneFgItems[i];
      const patrolPad = entry.patrol ? entry.patrol.range : 0;
      const itemParallax = entry.fgParallax ?? parallax;
      const itemTileW = Math.max(STAGE_W, Math.ceil((entry.x + 360) / STAGE_W) * STAGE_W, tileW);
      const effectiveAlpha = depthBlurAlpha * (entry.fgLayerAlpha ?? 1);
      if (entry.raw.worldSpace) {
        const sx = entry.x - scroll * itemParallax;
        if (sx + entry.drawW + patrolPad < -160 || sx - entry.drawW - patrolPad > STAGE_W + 160) continue;
        this._drawSceneItem(ctx, entry, sx, entry.y, time, param, mood, fgTint, effectiveAlpha);
      } else {
        const rawX = ((entry.x - scroll * itemParallax) % itemTileW + itemTileW) % itemTileW;
        const leftPad = entry.drawW * entry.anchorX + 60 + patrolPad;
        const rightPad = entry.drawW * (1 - entry.anchorX) + 60 + patrolPad;
        if (rawX + rightPad > 0 && rawX - leftPad < STAGE_W) {
          this._drawSceneItem(ctx, entry, rawX, entry.y, time, param, mood, fgTint, effectiveAlpha);
        }
        if (rawX - itemTileW + rightPad > 0) {
          this._drawSceneItem(ctx, entry, rawX - itemTileW, entry.y, time, param, mood, fgTint, effectiveAlpha);
        }
      }
    }
  }

  // 为宽幅中远景连续天际线构建无接缝循环瓦片（左右 88px 线性交叉融合，彻底消灭横幅硬切缝与天空空隙）
  _getSeamlessParallaxTile(img, blendW = 88) {
    if (!img) return null;
    const sw = img.naturalWidth || img.width || 0;
    const sh = img.naturalHeight || img.height || 0;
    if (sw < 64 || sh < 32) return null;
    const clampedBlend = Math.max(0, Math.min(Math.floor(sw * 0.32), Math.round(blendW)));
    const key = `${sw}x${sh}:${clampedBlend}`;
    let map = this._midParallaxTileCache.get(img);
    if (map && map.has(key)) return map.get(key);
    if (!map) {
      map = new Map();
      this._midParallaxTileCache.set(img, map);
    }

    const period = sw - clampedBlend;
    const out = createLayerCanvas(period, sh);
    const tctx = out.getContext('2d');
    tctx.imageSmoothingEnabled = true;
    tctx.imageSmoothingQuality = 'high';
    tctx.drawImage(img, 0, 0, period, sh, 0, 0, period, sh);

    if (clampedBlend >= 4) {
      const stripR = this._ensureScratchCanvas('_midSeamStripA', clampedBlend, sh);
      const rctx = stripR.getContext('2d');
      rctx.save();
      rctx.globalCompositeOperation = 'source-over';
      rctx.clearRect(0, 0, clampedBlend, sh);
      rctx.drawImage(img, period, 0, clampedBlend, sh, 0, 0, clampedBlend, sh);
      rctx.globalCompositeOperation = 'destination-in';
      rctx.fillStyle = createSmoothAlphaGradient(rctx, clampedBlend, true);
      rctx.fillRect(0, 0, clampedBlend, sh);
      rctx.restore();

      const stripL = this._ensureScratchCanvas('_midSeamStripB', clampedBlend, sh);
      const lctx = stripL.getContext('2d');
      lctx.save();
      lctx.globalCompositeOperation = 'source-over';
      lctx.clearRect(0, 0, clampedBlend, sh);
      lctx.drawImage(img, 0, 0, clampedBlend, sh, 0, 0, clampedBlend, sh);
      lctx.globalCompositeOperation = 'destination-in';
      lctx.fillStyle = createSmoothAlphaGradient(lctx, clampedBlend, false);
      lctx.fillRect(0, 0, clampedBlend, sh);
      lctx.restore();

      tctx.clearRect(0, 0, clampedBlend, sh);
      tctx.globalCompositeOperation = 'source-over';
      tctx.drawImage(stripL, 0, 0);
      tctx.globalCompositeOperation = 'lighter';
      tctx.drawImage(stripR, 0, 0);
      tctx.globalCompositeOperation = 'source-over';
    }

    const result = { canvas: out, period, height: sh };
    map.set(key, result);
    return result;
  }

  // L2/L2.5 多平面中远景与中近景独立视差层（位于 0.22x 远山与 1.0x 主景之间，以 0.42x/0.72x 视差平铺填平景深断层）
  _drawParallaxMidLayer(ctx, plane, scroll, time, param, mood) {
    if (!plane || !plane.items?.length) return;
    const tileW = Math.max(STAGE_W, plane.tileWidth || STAGE_W);
    const scrollPx = scroll * plane.parallax;
    const rawMod = ((scrollPx % tileW) + tileW) % tileW;
    // 实体空气透视着色：仅用极克制柔和色温退后（绝不降低不透明度让远山穿透屋顶产生“海市蜃楼”悬空感）
    const aerialTint = plane.depthTint ?? (
      plane.parallax <= 0.52
        ? (mood === 'turbulent' ? 'rgba(84, 88, 100, 0.12)' : 'rgba(222, 208, 190, 0.11)')
        : (mood === 'turbulent' ? 'rgba(60, 58, 68, 0.08)' : 'rgba(218, 200, 178, 0.07)')
    );
    const planeAlpha = Math.max(0.92, plane.depthAlpha ?? 0.96);

    for (let i = 0; i < plane.items.length; i++) {
      const entry = plane.items[i];
      const tint = entry.raw.tint !== undefined ? entry.raw.tint : aerialTint;
      // 宽幅连续正交天际线模式（seamlessTile: true）：零空隙、零接缝无缝平铺整幅水平面
      if (entry.raw.seamlessTile) {
        const blendW = entry.raw.seamlessBlend ?? 88;
        const tiled = this._getSeamlessParallaxTile(entry.img, blendW);
        if (!tiled) continue;
        const drawW = typeof entry.raw.tileDrawW === 'number' && entry.raw.tileDrawW > 0
          ? entry.raw.tileDrawW
          : Math.round(entry.drawW);
        const drawH = typeof entry.raw.tileDrawH === 'number' && entry.raw.tileDrawH > 0
          ? entry.raw.tileDrawH
          : Math.round(drawW * (tiled.height / Math.max(1, tiled.period)));
        const drawTopY = Math.round(entry.y - drawH * entry.anchorY);
        const mod = ((scrollPx % drawW) + drawW) % drawW;
        const startX = Math.floor(mod >= drawW ? 0 : -mod);
        const tintedCanvas = tint ? this._getTintedSprite(tiled.canvas, {
          sx: 0, sy: 0, sw: tiled.period, sh: tiled.height,
        }, tint) : null;
        const srcObj = tintedCanvas || tiled.canvas;
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, planeAlpha * (entry.alpha ?? 1)));
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        for (let x = startX; x < STAGE_W; x += drawW) {
          ctx.drawImage(srcObj, x, drawTopY, drawW, drawH);
        }
        ctx.restore();
        continue;
      }

      const rawX = ((entry.x - rawMod) % tileW + tileW) % tileW;
      const leftPad = entry.drawW * entry.anchorX + 80;
      const rightPad = entry.drawW * (1 - entry.anchorX) + 80;
      if (rawX + rightPad > 0 && rawX - leftPad < STAGE_W) {
        this._drawSceneItem(ctx, entry, rawX, entry.y, time, param, mood, tint, planeAlpha);
      }
      if (rawX - tileW + rightPad > 0) {
        this._drawSceneItem(ctx, entry, rawX - tileW, entry.y, time, param, mood, tint, planeAlpha);
      }
    }
  }

  // L6 超前景电影画框层（1.45x~1.55x 极速掠过画面最左右边缘，严格位于仓鼠之后但留空中央绝不挡脸）
  _drawSceneUltraForeground(ctx, scroll, time, param, mood) {
    if (!this._sceneUltraFgItems.length) return;
    const tileW = Math.max(STAGE_W, this._ultraFgTileW || STAGE_W);
    const parallax = this._ultraFgParallax || 1.48;
    const baseAlpha = this._ultraFgAlpha ?? 0.56;
    const ufgTint = mood === 'turbulent' ? 'rgba(20, 18, 28, 0.28)' : 'rgba(28, 20, 18, 0.20)';

    for (let i = 0; i < this._sceneUltraFgItems.length; i++) {
      const entry = this._sceneUltraFgItems[i];
      const rawX = ((entry.x - scroll * parallax) % tileW + tileW) % tileW;
      const leftPad = entry.drawW * entry.anchorX + 80;
      const rightPad = entry.drawW * (1 - entry.anchorX) + 80;
      if (rawX + rightPad > 0 && rawX - leftPad < STAGE_W) {
        this._drawSceneItem(ctx, entry, rawX, entry.y, time, param, mood, ufgTint, baseAlpha);
      }
      if (rawX - tileW + rightPad > 0) {
        this._drawSceneItem(ctx, entry, rawX - tileW, entry.y, time, param, mood, ufgTint, baseAlpha);
      }
    }
  }

  // L1.5 地平线空气透视雾带：位于 L0b/L1 远山城垣之上、L2 院墙之前，抹平远山切线与屋顶后方留白
  _drawHorizonMist(ctx, scroll, mood, time = 0) {
    const mist = this._horizonMist;
    if (!mist || mist.alpha <= 0.005) return;

    const palette = resolveHorizonMistPaletteForMood(
      mood,
      this._roadThemePreset,
      this._colorGrade?.preset || '',
    );
    const topColor = mist.topColor || palette.topColor;
    const midColor = mist.midColor || palette.midColor;
    const bottomColor = mist.bottomColor || palette.bottomColor;
    const bandColor = mist.bandColor || palette.bandColor;
    const totalAlpha = clamp01(mist.alpha * (mist.auto ? (palette.alpha ?? 1) : 1), 1);
    if (totalAlpha <= 0.005) return;

    const y0 = Number.isFinite(mist.y) ? mist.y : 386;
    const h = Number.isFinite(mist.height) && mist.height > 4 ? mist.height : 168;
    const peak = Number.isFinite(mist.peakPos) ? mist.peakPos : 0.62;
    const safeTime = Number.isFinite(time) ? time : 0;
    const safeScroll = Number.isFinite(scroll) ? scroll : 0;

    ctx.save();
    // 1. 三段平滑高斯钟形空气透视渐变（上沿轻柔溶入天空，中下段抹平远山切线，底部在路沿前彻底消散）
    const grad = ctx.createLinearGradient(0, y0, 0, y0 + h);
    grad.addColorStop(0, topColor || 'rgba(220, 190, 150, 0)');
    grad.addColorStop(Math.max(0.18, peak * 0.56), midColor || 'rgba(220, 186, 142, 0.24)');
    grad.addColorStop(peak, bottomColor || 'rgba(176, 132, 96, 0.34)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.globalAlpha = totalAlpha;
    ctx.fillStyle = grad;
    ctx.fillRect(0, y0, STAGE_W, h);

    // 2. 极缓慢无缝水平飘动的山岚云气丝带（严格按 STAGE_W 周期循环，零跳变）
    if (mist.shimmer !== false && bandColor) {
      const period = STAGE_W;
      const drift = ((safeScroll * (mist.parallax ?? 0.16)) % period + period) % period;
      for (let i = 0; i < HORIZON_MIST_BANDS.length; i++) {
        const b = HORIZON_MIST_BANDS[i];
        const cxRaw = (b.baseX - drift + safeTime * b.speed * 6) % period;
        const cx = (cxRaw + period) % period;
        const cy = y0 + h * b.yRatio + Math.sin(safeTime * 0.4 + b.phase) * 4;
        const bandAlpha = totalAlpha * b.scale;
        const bandCol = scaleColorAlpha(bandColor, bandAlpha, 0.35);
        if (!bandCol) continue;

        // 镜像跨边绘制，保证水平 0/1280 零接缝
        for (const dx of [0, -period, period]) {
          const px = cx + dx;
          if (px + b.rx < 0 || px - b.rx > STAGE_W) continue;
          ctx.save();
          ctx.translate(px, cy);
          ctx.scale(1, b.ry / Math.max(1, b.rx));
          const bg = ctx.createRadialGradient(0, 0, b.rx * 0.08, 0, 0, b.rx);
          bg.addColorStop(0, bandCol);
          bg.addColorStop(0.6, scaleColorAlpha(bandCol, 0.42, 0.25) || 'rgba(0, 0, 0, 0)');
          bg.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = bg;
          ctx.beginPath();
          ctx.arc(0, 0, b.rx, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
    }
    ctx.restore();
  }

  // L2.8 动态半透明水波与倒影过渡带（绘于 L2 建筑/桥梁/战船之后、L3 路面之前）
  _drawWaterStripBody(ctx, scroll, time = 0, param = 0.5) {
    const ws = this._waterStrip;
    if (!ws || ws.alpha <= 0.005 || ws.layer === 'over-road') return;

    const safeScroll = Number.isFinite(scroll) ? scroll : 0;
    const safeTime = Number.isFinite(time) ? time : 0;
    const nightT = clamp01(param, 0.5);
    const { y, alpha, parallax, flowSpeed, density } = ws;
    // 保证水岸具有 50..68px 的饱满纵深，不再缩成窄暗缝
    const effectiveH = Math.max(56, Math.min(72, ws.height < 54 ? ws.height + 10 : ws.height));

    // 增强中段水色丰满度，确保水面在路面之上露出段即呈现通透层次
    const boostColor = (col, minAlpha, scale = 1.25) => {
      const c = parseColorComponents(col);
      if (!c) return col;
      const a = Math.max(minAlpha, Math.min(0.86, c.a * scale));
      return `rgba(${c.r}, ${c.g}, ${c.b}, ${a.toFixed(3)})`;
    };
    const midRich = boostColor(ws.midColor, 0.40, 1.24);
    const deepMid = scaleColorAlpha(ws.bottomColor, 0.88, 0.78) || ws.bottomColor;
    const bottomRich = boostColor(ws.bottomColor, 0.54, 1.15);

    ctx.save();

    // 1. 垂直多段柔和渐变水体基底（上沿透明融入远景/船体，中段饱满展开，下沿柔和衔接路岸）
    const baseGrad = ctx.createLinearGradient(0, y, 0, y + effectiveH);
    baseGrad.addColorStop(0, ws.topColor);
    baseGrad.addColorStop(0.24, midRich);
    baseGrad.addColorStop(0.60, deepMid);
    baseGrad.addColorStop(1, bottomRich);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, y, STAGE_W, effectiveH);

    // 1.5 水面天光水平反光镜面带（位于水体上中段，打破死暗缝观感）
    const sheenTop = y + effectiveH * 0.16;
    const sheenH = effectiveH * 0.34;
    const sheenCol = scaleColorAlpha(ws.rippleColor, 0.48 * alpha, 0.32);
    if (sheenCol) {
      const sg = ctx.createLinearGradient(0, sheenTop, 0, sheenTop + sheenH);
      sg.addColorStop(0, 'rgba(0, 0, 0, 0)');
      sg.addColorStop(0.5, sheenCol);
      sg.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = sg;
      ctx.fillRect(0, sheenTop, STAGE_W, sheenH);
    }

    // 极轻微的夜色深邃度响应（不改变主色相，不发灰）
    if (nightT > 0.05) {
      ctx.fillStyle = `rgba(12, 22, 34, ${(nightT * 0.08 * alpha).toFixed(3)})`;
      ctx.fillRect(0, y + effectiveH * 0.12, STAGE_W, effectiveH * 0.88);
    }

    // 2. 建筑/桥拱/船体在水面上的柔和暗倒影带（随水波轻微左右荡漾）
    const worldRefScroll = safeScroll * parallax;
    const refCellW = 152;
    const firstRef = Math.floor((worldRefScroll - refCellW) / refCellW);
    const lastRef = Math.ceil((worldRefScroll + STAGE_W + refCellW) / refCellW);
    const refCol = scaleColorAlpha(ws.reflectionColor, alpha * 0.72, 0.55);
    if (refCol) {
      for (let cell = firstRef; cell <= lastRef; cell++) {
        const h1 = waterHash(cell, 11);
        if (h1 < 0.18) continue;
        const h2 = waterHash(cell, 17);
        const h3 = waterHash(cell, 23);
        const sway = Math.sin(safeTime * (1.6 + h2 * 0.8) + h3 * Math.PI * 2) * 3.5;
        const rx = 42 + h2 * 56;
        const ry = 5 + h3 * 6.5;
        const sx = cell * refCellW + (0.18 + h1 * 0.64) * refCellW - worldRefScroll + sway;
        const sy = y + effectiveH * (0.24 + h3 * 0.48);
        ctx.save();
        ctx.translate(sx, sy);
        ctx.scale(1, ry / Math.max(1, rx));
        const rg = ctx.createRadialGradient(0, 0, rx * 0.1, 0, 0, rx);
        rg.addColorStop(0, refCol);
        rg.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.arc(0, 0, rx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // 3. 五层透视手绘国风工笔水波丝纹（加密水体中上段露出区，严格世界坐标连续流动，零闪烁）
    ctx.lineCap = 'round';
    const rippleRows = WATER_RIPPLE_ROWS;
    for (let row = 0; row < rippleRows.length; row++) {
      const depthT = row / (rippleRows.length - 1);
      const rowY = y + effectiveH * rippleRows[row];
      const rowEnvelope = 0.48 + 0.52 * Math.sin(Math.min(1, depthT * 0.85 + 0.12) * Math.PI);
      const rowFlow = flowSpeed * (0.64 + depthT * 0.56);
      const cellW = Math.round(68 + row * 14);
      const perCell = Math.max(1, Math.min(3, Math.round((1.65 + (row < 3 ? 0.35 : 0.15)) * density)));
      const flowScroll = safeScroll * parallax + safeTime * rowFlow;
      const firstCell = Math.floor((flowScroll - cellW) / cellW);
      const lastCell = Math.ceil((flowScroll + STAGE_W + cellW) / cellW);

      for (let cell = firstCell; cell <= lastCell; cell++) {
        for (let k = 0; k < perCell; k++) {
          const salt = row * 11 + k * 19 + 3;
          const h1 = waterHash(cell, salt);
          const h2 = waterHash(cell, salt + 1);
          const h3 = waterHash(cell, salt + 2);
          const x0 = cell * cellW + (k + 0.12 + h1 * 0.72) * (cellW / perCell) - flowScroll;
          const len = 24 + h2 * (36 + row * 7);
          if (x0 + len < -8 || x0 > STAGE_W + 8) continue;

          const py = rowY + (h3 - 0.5) * 5.2;
          const wavePhase = safeTime * (1.8 + h2 * 0.9) + h1 * Math.PI * 2;
          const pulse = 0.58 + 0.42 * Math.sin(wavePhase);
          const strokeCol = scaleColorAlpha(ws.rippleColor, alpha * rowEnvelope * pulse * 0.96, 0.72);
          if (!strokeCol) continue;

          const arcY = py - (1.1 + depthT * 1.35) * (0.62 + 0.38 * Math.cos(wavePhase * 0.7));
          ctx.strokeStyle = strokeCol;
          ctx.lineWidth = 0.85 + depthT * 0.62;
          ctx.beginPath();
          ctx.moveTo(x0, py);
          ctx.quadraticCurveTo(x0 + len * 0.5, arcY, x0 + len, py + (h3 - 0.5) * 0.9);
          ctx.stroke();

          // 伴随短副水纹：营造国风手绘双勾水丝层次
          if (h2 > 0.36) {
            const subCol = scaleColorAlpha(ws.rippleColor, alpha * rowEnvelope * pulse * 0.56, 0.52);
            if (subCol) {
              const sx0 = x0 + len * 0.20;
              const slen = len * 0.58;
              const spy = py + 2.4 + depthT * 1.2;
              ctx.strokeStyle = subCol;
              ctx.lineWidth = 0.7 + depthT * 0.38;
              ctx.beginPath();
              ctx.moveTo(sx0, spy);
              ctx.quadraticCurveTo(sx0 + slen * 0.5, spy - 0.8, sx0 + slen, spy + 0.3);
              ctx.stroke();
            }
          }
        }
      }
    }

    // 4. 暖色灯火倒影光带与碎金水星闪光（lighter 叠光，让江面灯火倒影在 50..68px 水体中清晰温润）
    const glintCellW = 96;
    const glintScroll = safeScroll * parallax + safeTime * flowSpeed * 0.68;
    const firstGlint = Math.floor((glintScroll - glintCellW) / glintCellW);
    const lastGlint = Math.ceil((glintScroll + STAGE_W + glintCellW) / glintCellW);

    // 推导柔和暖色灯火倒影色（保留站定 shimmerColor 色相并向暖金灯火倾斜）
    const shimParsed = parseColorComponents(ws.shimmerColor);
    const warmRefRgb = shimParsed
      ? [
        Math.min(255, Math.round(shimParsed.r * 0.65 + 255 * 0.35)),
        Math.min(255, Math.round(shimParsed.g * 0.72 + 204 * 0.28)),
        Math.min(255, Math.round(shimParsed.b * 0.68 + 120 * 0.32)),
      ]
      : [255, 206, 128];

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let cell = firstGlint; cell <= lastGlint; cell++) {
      const h1 = waterHash(cell, 41);
      const h2 = waterHash(cell, 47);
      const h3 = waterHash(cell, 53);
      const gx = cell * glintCellW + (0.14 + h1 * 0.72) * glintCellW - glintScroll;
      const gy = y + effectiveH * (0.18 + h2 * 0.66);
      if (gx < -76 || gx > STAGE_W + 76) continue;

      const twinkle = 0.42 + 0.58 * (0.5 + 0.5 * Math.sin(safeTime * (1.9 + h3 * 1.8) + h1 * 12));
      const rowEdge = Math.sin(Math.max(0.10, Math.min(0.90, (gy - y) / Math.max(1, effectiveH))) * Math.PI);
      const barW = 28 + h2 * 44;
      const barH = 2.0 + h3 * 1.8;

      // 柔和暖色灯火水面椭圆光晕倒影
      const haloA = alpha * rowEdge * twinkle * (0.20 + nightT * 0.10);
      const haloRx = barW * 0.68;
      const haloRy = 4.2 + h3 * 3.0;
      const hg = ctx.createRadialGradient(gx, gy, 1, gx, gy, haloRx);
      hg.addColorStop(0, `rgba(${warmRefRgb[0]}, ${warmRefRgb[1]}, ${warmRefRgb[2]}, ${haloA.toFixed(3)})`);
      hg.addColorStop(0.55, `rgba(${warmRefRgb[0]}, ${Math.max(0, warmRefRgb[1] - 28)}, ${Math.max(0, warmRefRgb[2] - 24)}, ${(haloA * 0.42).toFixed(3)})`);
      hg.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.ellipse(gx, gy, haloRx, haloRy, 0, 0, Math.PI * 2);
      ctx.fill();

      // 水平细长波光高光条
      const peakCol = scaleColorAlpha(ws.shimmerColor, alpha * rowEdge * twinkle * 1.12, 0.65);
      if (peakCol) {
        const bg = ctx.createLinearGradient(gx - barW * 0.5, gy, gx + barW * 0.5, gy);
        bg.addColorStop(0, 'rgba(0, 0, 0, 0)');
        bg.addColorStop(0.5, peakCol);
        bg.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = bg;
        ctx.fillRect(gx - barW * 0.5, gy - barH * 0.5, barW, barH);

        // 细碎高光水星点
        if (h3 > 0.45) {
          const dotR = 1.5 + h1 * 1.5;
          const dotCol = scaleColorAlpha(ws.shimmerColor, alpha * rowEdge * twinkle * 1.25, 0.78);
          if (dotCol) {
            const dg = ctx.createRadialGradient(gx, gy, 0.2, gx, gy, dotR * 2.4);
            dg.addColorStop(0, dotCol);
            dg.addColorStop(1, 'rgba(0, 0, 0, 0)');
            ctx.fillStyle = dg;
            ctx.beginPath();
            ctx.arc(gx, gy, dotR * 2.4, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    }
    ctx.restore();

    ctx.restore();
  }

  // L3.5 水岸边缘浸润反光带（绘于 L3 路面之后、L2b 人物之前，消除河面到青石/木栈路肩的生硬切线）
  _drawWaterStripShoreBlend(ctx, scroll, time = 0) {
    const ws = this._waterStrip;
    if (!ws || ws.alpha <= 0.005 || ws.layer === 'behind-road' || !ws.shoreBlend) return;

    const effectiveH = Math.max(56, Math.min(72, ws.height < 54 ? ws.height + 10 : ws.height));
    const bottomY = ws.y + effectiveH;
    if (!Number.isFinite(bottomY) || bottomY < 530) return;

    const safeScroll = Number.isFinite(scroll) ? scroll : 0;
    const safeTime = Number.isFinite(time) ? time : 0;
    const bandTop = Math.max(536, Math.min(bottomY - 24, 546));
    const bandH = Math.max(24, Math.min(38, bottomY - bandTop + 14));

    ctx.save();
    // 1. 上下柔和消散的水岸湿润青石反光膜（让水色自然浸润路肩，构成 50..68px 完整水岸过渡）
    const wetCol = scaleColorAlpha(ws.midColor, ws.alpha * 0.36, 0.34);
    if (wetCol) {
      const wg = ctx.createLinearGradient(0, bandTop, 0, bandTop + bandH);
      wg.addColorStop(0, 'rgba(0, 0, 0, 0)');
      wg.addColorStop(0.38, wetCol);
      wg.addColorStop(0.72, scaleColorAlpha(wetCol, 0.55, 0.22) || 'rgba(0, 0, 0, 0)');
      wg.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = wg;
      ctx.fillRect(0, bandTop, STAGE_W, bandH);
    }

    // 2. 路肩边缘双层拍岸微浪丝纹 + 柔和暖色灯火岸边倒影
    const lapScroll = safeScroll * ws.parallax + safeTime * ws.flowSpeed * 0.55;
    const lapCellW = 128;
    const firstLap = Math.floor((lapScroll - lapCellW) / lapCellW);
    const lastLap = Math.ceil((lapScroll + STAGE_W + lapCellW) / lapCellW);
    ctx.globalCompositeOperation = 'lighter';
    for (let cell = firstLap; cell <= lastLap; cell++) {
      const h1 = waterHash(cell, 71);
      const h2 = waterHash(cell, 79);
      const h3 = waterHash(cell, 83);
      const lx = cell * lapCellW + (0.10 + h1 * 0.54) * lapCellW - lapScroll;
      const lw = 36 + h2 * 50;
      if (lx + lw < -12 || lx > STAGE_W + 12) continue;

      for (let layer = 0; layer < 2; layer++) {
        const ly = bandTop + bandH * (0.24 + layer * 0.28 + h2 * 0.22);
        const pulse = 0.46 + 0.54 * Math.sin(safeTime * (1.8 + h1 + layer * 0.4) + h2 * 9);
        const col = scaleColorAlpha(
          layer === 0 ? ws.shimmerColor : ws.rippleColor,
          ws.alpha * pulse * (layer === 0 ? 0.42 : 0.34),
          0.34,
        );
        if (!col) continue;
        const lg = ctx.createLinearGradient(lx, ly, lx + lw, ly);
        lg.addColorStop(0, 'rgba(0, 0, 0, 0)');
        lg.addColorStop(0.5, col);
        lg.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = lg;
        ctx.fillRect(lx, ly, lw, layer === 0 ? 2.0 : 1.4);
      }

      // 岸边暖灯微光倒影晕
      if (h3 > 0.35) {
        const gx = lx + lw * 0.5;
        const gy = bandTop + bandH * (0.35 + h2 * 0.28);
        const pulse = 0.55 + 0.45 * Math.sin(safeTime * (2.1 + h3) + h1 * 7);
        const rx = 26 + h1 * 22;
        const ry = 3.2 + h2 * 2.0;
        const rg = ctx.createRadialGradient(gx, gy, 1, gx, gy, rx);
        rg.addColorStop(0, `rgba(255, 214, 134, ${(ws.alpha * pulse * 0.16).toFixed(3)})`);
        rg.addColorStop(1, 'rgba(255, 190, 96, 0)');
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.ellipse(gx, gy, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // L8 声明式全画统一电影级调色（colorGrade）+ 宣纸柔光晕染（Subtle Film Halation）+ 氛围叠色与暗角
  _drawSceneAtmosphere(ctx, param, mood = 'prosperous', time = 0) {
    const atm = this.customArt?.sceneManifest?.atmosphere;
    const cg = this._colorGrade;
    if (!atm && !cg) return;

    const safeTime = Number.isFinite(time) ? time : 0;

    // 1. 电影级三通道全局色彩统一（multiply → soft-light → screen，将多批次贴图融进同一盏天光下）
    if (cg && cg.strength > 0.005) {
      if (cg.multiply) {
        ctx.save();
        ctx.globalCompositeOperation = 'multiply';
        ctx.fillStyle = cg.multiply;
        ctx.fillRect(0, 0, STAGE_W, STAGE_H);
        ctx.restore();
      }
      if (cg.softLight) {
        ctx.save();
        ctx.globalCompositeOperation = 'soft-light';
        ctx.fillStyle = cg.softLight;
        ctx.fillRect(0, 0, STAGE_W, STAGE_H);
        ctx.restore();
      }
      if (cg.screen) {
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        ctx.fillStyle = cg.screen;
        ctx.fillRect(0, 0, STAGE_W, STAGE_H);
        ctx.restore();
      }
    }

    // 2. 宣纸柔光晕染（Subtle Film Halation）：顶部天光色 0.04~0.07 极克制柔和漫射全画
    if (cg?.halation && cg.halation.alpha > 0.002) {
      const hal = cg.halation;
      const breath = 0.94 + 0.06 * Math.sin(safeTime * 0.55);
      const baseA = hal.explicit
        ? Math.max(0, Math.min(0.35, hal.alpha))
        : Math.max(0.04, Math.min(0.07, hal.alpha));
      const effA = baseA * breath;
      if (effA > 0.002) {
        ctx.save();
        ctx.globalCompositeOperation = 'screen';

        // 顶部天光超大半径径向柔和漫射（覆盖天空、远山、建筑、路面、人物与仓鼠）
        const topGlow = ctx.createRadialGradient(
          STAGE_W * 0.5,
          -STAGE_H * 0.12,
          STAGE_W * 0.05,
          STAGE_W * 0.5,
          STAGE_H * 0.14,
          STAGE_H * 0.92,
        );
        topGlow.addColorStop(0, scaleColorAlpha(hal.color, effA * 1.15, 0.16) || 'rgba(0, 0, 0, 0)');
        topGlow.addColorStop(0.52, scaleColorAlpha(hal.color, effA * 0.72, 0.10) || 'rgba(0, 0, 0, 0)');
        topGlow.addColorStop(1, scaleColorAlpha(hal.color, 0, 0.01) || 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = topGlow;
        ctx.fillRect(0, 0, STAGE_W, STAGE_H);

        // 全画极薄宣纸天光柔雾纱，抹平远近图层对比锐度差
        const veil = ctx.createLinearGradient(0, 0, 0, STAGE_H);
        veil.addColorStop(0, scaleColorAlpha(hal.color, effA * 0.85, 0.12) || 'rgba(0, 0, 0, 0)');
        veil.addColorStop(0.58, scaleColorAlpha(hal.color, effA * 0.45, 0.08) || 'rgba(0, 0, 0, 0)');
        veil.addColorStop(1, scaleColorAlpha(hal.color, effA * 0.22, 0.05) || 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = veil;
        ctx.fillRect(0, 0, STAGE_W, STAGE_H);
        ctx.restore();
      }
    }

    // 3. 预设专属电影暗角（若同时存在手写 atm.vignette，则柔和分配权重防止双重压黑）
    if (cg?.vignette) {
      const hasManualVig = Boolean(atm && typeof atm.vignette === 'number' && atm.vignette > 0.005);
      ctx.save();
      ctx.globalAlpha = hasManualVig ? 0.55 : 1.0;
      const cvg = ctx.createRadialGradient(
        STAGE_W * 0.5,
        STAGE_H * 0.48,
        STAGE_W * 0.28,
        STAGE_W * 0.5,
        STAGE_H * 0.5,
        STAGE_W * 0.70,
      );
      cvg.addColorStop(0, 'rgba(0, 0, 0, 0)');
      cvg.addColorStop(1, cg.vignette);
      ctx.fillStyle = cvg;
      ctx.fillRect(0, 0, STAGE_W, STAGE_H);
      ctx.restore();
    }

    if (!atm) return;

    if (atm.tint || atm.tintNight) {
      ctx.save();
      if (atm.tint && atm.tintNight) {
        const t = Math.max(0, Math.min(1, param));
        ctx.globalAlpha = 1 - t;
        ctx.fillStyle = atm.tint;
        ctx.fillRect(0, 0, STAGE_W, STAGE_H);
        ctx.globalAlpha = t;
        ctx.fillStyle = atm.tintNight;
        ctx.fillRect(0, 0, STAGE_W, STAGE_H);
      } else {
        ctx.fillStyle = atm.tint || atm.tintNight;
        ctx.fillRect(0, 0, STAGE_W, STAGE_H);
      }
      ctx.restore();
    }

    if (typeof atm.vignette === 'number' && atm.vignette > 0.005) {
      const v = Math.min(0.85, atm.vignette);
      ctx.save();
      const vg = ctx.createRadialGradient(
        STAGE_W * 0.5,
        STAGE_H * 0.48,
        STAGE_W * 0.28,
        STAGE_W * 0.5,
        STAGE_H * 0.5,
        STAGE_W * 0.68,
      );
      vg.addColorStop(0, 'rgba(12, 8, 14, 0)');
      vg.addColorStop(1, `rgba(12, 8, 14, ${v.toFixed(3)})`);
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, STAGE_W, STAGE_H);
      ctx.restore();
    }
  }

  // 绘制世界坐标长卷的指定块区间：每块 translate 到块内坐标，站点函数通过 kit.block 绘制不同内容
  _drawMidBlocks(mctx, st, kit, time, fromBlock, toBlock) {
    const mood = kit.mood;
    for (let b = fromBlock; b < toBlock; b++) {
      const blockKit = { ...kit, block: b, blockX: b * STAGE_W };
      mctx.save();
      mctx.translate(b * STAGE_W, 0);
      mctx.beginPath();
      mctx.rect(0, 0, STAGE_W, STAGE_H);
      mctx.clip();
      mctx.clearRect(0, 0, STAGE_W, STAGE_H);

      if (this.customArt.mid) {
        mctx.drawImage(this.customArt.mid, 0, 0, STAGE_W, STAGE_H);
      } else if (st.cinematicCastTile) {
        // 垂直切片站：建筑与 6 头身人物同绘于长卷块内（kit.block 驱动逐块不同内容）
        if (st.drawMidTile) st.drawMidTile(mctx, blockKit);
        st.cinematicCastTile(mctx, time, GROUND_Y, kit.param, blockKit);
      } else if (st.drawMidTile) {
        st.drawMidTile(mctx, blockKit);
      } else if (!this.customArt.bg && st.drawBackground) {
        st.drawBackground(mctx, blockKit);
      }

      if (this.customArt.chars) {
        mctx.drawImage(this.customArt.chars, 0, GROUND_Y - 210, STAGE_W, 210);
      }

      // 旧站历史人物并入长卷：块 0 完整人物与名签，后续块错峰站位、不重复同一名签（街区群像）
      if (st.cast && st.cast.length && !st.cinematicCastTile) {
        const jitter = b === 0 ? 0 : ((b * 173) % 260) - 120;
        const crowd = st.cast.map((c) => ({
          ...c,
          x: c.x + jitter,
          badge: b === 0 ? c.badge : undefined,
          scale: (c.scale ?? 1) * (b === 0 ? 1 : 0.92),
        }));
        drawHistoricalCast(mctx, crowd, GROUND_Y - 14, time + b * 1.7, mood);
      }

      mctx.restore();
    }
  }

  _buildDepthForeground(ctx, mood) {
    ctx.save();
    ctx.globalAlpha = mood === 'turbulent' ? 0.36 : 0.28;
    const sway = mood === 'turbulent' ? 1.2 : 0.5;
    // 画面左右边缘两簇轻柔低垂的暗调前景枝叶剪影，绝不遮挡中心仓鼠与人物
    drawTree(ctx, 42, 760, { type: mood === 'turbulent' ? 'maple' : 'willow', scale: 1.55, sway });
    drawTree(ctx, 1235, 765, { type: 'pine', scale: 1.45, sway: -sway * 0.6 });
    ctx.restore();
  }

  _drawTiled(ctx, canvas, offsetX, y = 0) {
    if (!canvas) return;
    const tileW = canvas.width || STAGE_W;
    const rawMod = ((offsetX % tileW) + tileW) % tileW;
    const startX = Math.floor(rawMod >= tileW ? 0 : -rawMod);
    const drawY = Math.round(y);
    // 整数像素起始 + 精确瓦片宽，彻底消除透明图层 1px 重叠竖线与浮点双线性接缝
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    for (let x = startX; x < STAGE_W; x += tileW) {
      ctx.drawImage(canvas, x, drawY, tileW, canvas.height);
    }
    ctx.restore();
  }

  // L7 天气与情绪粒子渲染：将 ash / dust 硬边圆点柔化为径向晕光（消灭 04/24 站天空深灰黑圆点），其余模式透传原绘制
  _drawParticles(ctx, dt) {
    const mode = this.particles.mode;
    if (mode !== 'ash' && mode !== 'dust') {
      this.particles.draw(ctx);
      return;
    }
    const items = this.particles.items;
    if (!items || !items.length) return;

    ctx.save();
    for (let i = 0; i < items.length; i++) {
      const p = items[i];
      if (mode === 'dust') {
        const r = Math.max(2.6, p.r * 2.2);
        const g = ctx.createRadialGradient(p.x, p.y, 0.2, p.x, p.y, r);
        g.addColorStop(0, 'rgba(255, 224, 152, 0.26)');
        g.addColorStop(0.52, 'rgba(244, 198, 120, 0.11)');
        g.addColorStop(1, 'rgba(232, 176, 94, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // ash：火星画柔暖余烬光晕，暗灰烬改为极轻柔烟尘软晕，杜绝深灰黑圆点脏屏幕
        const baseAlpha = Math.max(0, Math.min(1, p.alpha ?? 0.6));
        if (p.ember) {
          const r = Math.max(3.6, p.r * 2.4);
          const a = baseAlpha * 0.72;
          const g = ctx.createRadialGradient(p.x, p.y, 0.2, p.x, p.y, r);
          g.addColorStop(0, `rgba(255, 214, 132, ${a.toFixed(3)})`);
          g.addColorStop(0.45, `rgba(244, 126, 56, ${(a * 0.46).toFixed(3)})`);
          g.addColorStop(1, 'rgba(210, 68, 28, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
          ctx.fill();
        } else {
          const r = Math.max(4.5, p.r * 2.8);
          const a = baseAlpha * 0.24;
          const g = ctx.createRadialGradient(p.x, p.y, 0.3, p.x, p.y, r);
          g.addColorStop(0, `rgba(136, 120, 108, ${a.toFixed(3)})`);
          g.addColorStop(0.55, `rgba(104, 92, 86, ${(a * 0.42).toFixed(3)})`);
          g.addColorStop(1, 'rgba(78, 70, 66, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    ctx.restore();
  }

  // 角色环境光边缘染色（Ambient Rim Light）：让角色与历史人物真正融进当前朝代光影中！
  _drawAmbientRimLight(ctx, x, y, radius, mood, time) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    if (mood === 'turbulent') {
      // 乱世冷月光左缘 + 车灯暖晕
      const rg = ctx.createRadialGradient(x, y, 4, x, y, radius);
      rg.addColorStop(0, 'rgba(180, 206, 232, 0.14)');
      rg.addColorStop(1, 'rgba(120, 150, 190, 0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
    } else if (mood === 'dawn') {
      // 1949 朝霞金红暖光
      const rg = ctx.createRadialGradient(x, y, 4, x, y, radius);
      rg.addColorStop(0, 'rgba(255, 214, 130, 0.22)');
      rg.addColorStop(1, 'rgba(255, 160, 80, 0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // 盛世灯火柔和暖橙环境光
      const fl = 0.9 + 0.1 * Math.sin(time * 4);
      const rg = ctx.createRadialGradient(x, y, 4, x, y, radius * fl);
      rg.addColorStop(0, 'rgba(255, 198, 110, 0.18)');
      rg.addColorStop(1, 'rgba(235, 120, 48, 0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(x, y, radius * fl, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 工业级 scene.json 资产驱动站点默认将仓鼠落在前景御道车道（y = 572, scale = 1.06）；未升级旧站及 25 站保持原车道零破坏
  _resolveEffectiveHamsterLane(state, st) {
    const hamsterCfg = st?.hamster || {};
    const hasExplicitLaneY = typeof hamsterCfg.laneY === 'number' && Number.isFinite(hamsterCfg.laneY);
    const hasExplicitScale = typeof hamsterCfg.scale === 'number' && Number.isFinite(hamsterCfg.scale) && hamsterCfg.scale > 0;
    const isUpgradedScene = Boolean(this.customArt?.hasSceneAssets) && st?.id !== '25-kaiguo';
    const laneY = hasExplicitLaneY
      ? hamsterCfg.laneY
      : (isUpgradedScene ? 572 : (state?.bikeY || 540));
    const scale = hasExplicitScale
      ? hamsterCfg.scale
      : (isUpgradedScene ? 1.06 : (state?.bikeScale || 1.0));
    return { laneY, scale };
  }

  // 水墨晕染切站转场幕
  _drawInkTransition(ctx, dt) {
    if (this.transitionAlpha <= 0.005) return;
    this.transitionAlpha = Math.max(0, this.transitionAlpha - dt * 1.65);
    ctx.save();
    ctx.fillStyle = `rgba(22, 18, 15, ${this.transitionAlpha * 0.68})`;
    ctx.fillRect(0, 0, STAGE_W, STAGE_H);
    // 柔和宣纸水墨晕开圆环
    const progress = 1 - this.transitionAlpha / 0.72;
    const r = 180 + progress * 920;
    const ig = ctx.createRadialGradient(STAGE_W * 0.5, STAGE_H * 0.52, r * 0.45, STAGE_W * 0.5, STAGE_H * 0.52, r);
    ig.addColorStop(0, 'rgba(22, 18, 15, 0)');
    ig.addColorStop(1, `rgba(22, 18, 15, ${this.transitionAlpha * 0.5})`);
    ctx.fillStyle = ig;
    ctx.fillRect(0, 0, STAGE_W, STAGE_H);
    ctx.restore();
  }

  render(state, time, dt) {
    const st = state.currentStation;
    if (!st) return;

    const param = state.currentParam;
    const mood = state.currentMood;
    const qParam = Math.round(param * 20) / 20;
    const manifest = this.customArt.sceneManifest;
    const sgImages = this.customArt.streetGroundingImages || {};
    const sgReadyBits = `${Number(Boolean(sgImages.wall))}:${Number(Boolean(sgImages.hedge))}`;
    const manifestKey = manifest
      ? `m1:${Number(this.customArt.hasSceneAssets)}:${Object.keys(this.customArt.props).length}:${Object.keys(this.customArt.npcs).length}:${Number(this.customArt.hasFarAssets)}:${Number(Boolean(this.customArt.farImages?.__farPanorama))}:${Number(Boolean(this.customArt.fgImages?.__bg))}:${Number(this.customArt.hasFgAssets)}:${sgReadyBits}`
      : 'm0';
    const cacheKey = `${st.id}:${qParam}:${mood}:${Boolean(this.customArt.bg)}:${manifestKey}`;

    if (cacheKey !== this.lastCacheKey) {
      const targetPanW = manifest?.panoramaWidth || null;
      if (this._syncedPanoramaFor !== cacheKey && typeof state.setPanoramaWidth === 'function') {
        state.setPanoramaWidth(targetPanW);
        this._syncedPanoramaFor = cacheKey;
      }
      this._rebuildLayerCaches(st, param, mood, time);
      this.lastCacheKey = cacheKey;
    }

    const scroll = state.distance;
    const ctx = this.ctx;
    const useSceneMid = this._useSceneManifestMid();
    const useSceneFg = this._useSceneManifestFg();
    this.viewport.beginFrame();

    // L0a: 极缓流动夜空与满月层（支持 0.025x~0.03x 无缝循环平铺，静止站 0x 保持 100% 兼容）
    if (this._skyParallax > 0) {
      const skyPeriod = this.skyCanvas.width || STAGE_W;
      const skyMod = ((scroll * this._skyParallax) % skyPeriod + skyPeriod) % skyPeriod;
      const skyStartX = Math.floor(skyMod >= skyPeriod ? 0 : -skyMod);
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      for (let x = skyStartX; x < STAGE_W; x += skyPeriod) {
        ctx.drawImage(this.skyCanvas, x, 0, skyPeriod, this.skyCanvas.height);
      }
      ctx.restore();
    } else {
      ctx.drawImage(this.skyCanvas, 0, 0);
    }

    // L0b: 独立青绿远山城垣移动视差长卷层（0.14x~0.16x 无缝循环平铺，透出夜空与满月形成真实相对运动视差）
    if (this._hasFarPanorama) {
      const fpPeriod = this.farPanoramaCanvas.width || STAGE_W;
      const fpMod = ((scroll * this._farPanoramaParallax) % fpPeriod + fpPeriod) % fpPeriod;
      const fpStartX = Math.floor(fpMod >= fpPeriod ? 0 : -fpMod);
      const clampedParam = Math.max(0, Math.min(1, param));
      const fpAlpha = this._farPanoramaAlphaNight !== null
        ? (this._farPanoramaAlpha + (this._farPanoramaAlphaNight - this._farPanoramaAlpha) * clampedParam)
        : this._farPanoramaAlpha;
      if (fpAlpha > 0.005) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, fpAlpha));
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        for (let x = fpStartX; x < STAGE_W; x += fpPeriod) {
          ctx.drawImage(this.farPanoramaCanvas, x, 0, fpPeriod, this.farPanoramaCanvas.height);
        }
        ctx.restore();
      }
    }

    // L1: 远方宫阙剪影与空气透视薄雾层（0.18x~0.24x 视差循环）
    this._drawTiled(ctx, this.farCanvas, scroll * (this._farParallax || 0.18), 0);

    // L1.5: 地平线空气透视雾带（位于 L0b/L1 远山城垣之上、L2 街道院墙之前，抹平远山切线与屋顶后方留白）
    this._drawHorizonMist(ctx, scroll, mood, time);

    // L2 / L2.5: 多平面中远景（0.42x）与中近景（0.72x）独立视差建筑/林木层（填平远山 0.22x 到主景 1.0x 的空间断层）
    if (this._sceneParallaxLayers.length > 0) {
      for (let i = 0; i < this._sceneParallaxLayers.length; i++) {
        this._drawParallaxMidLayer(ctx, this._sceneParallaxLayers[i], scroll, time, param, mood);
      }
    }

    // 增量脏块刷新：
    // - midBackCanvas（建筑+院墙+树篱）按 (stationId, assetVersion, paramBucket, mood, blockRange) 精准缓存，彻底消除每 2 帧 30Hz 无意义整屏重绘
    // - midFrontCanvas（路旁人物层）每帧刷新可见块以保持 60fps 丝滑巡游与 0.0px 题签同步
    this._animFrame++;
    const shouldUpdateLegacyMid = this._animFrame % 2 === 0 && this._blocks > 0;
    let firstBlock = 0;
    let lastBlock = 0;
    if (this._blocks > 0) {
      firstBlock = Math.max(0, Math.floor(scroll / STAGE_W));
      lastBlock = Math.min(this._blocks, firstBlock + 2);
    }

    // 街道无缝缝合层：若某站显式配置了非 1.0x 视差 wall，则在主建筑前以对应视差无缝平铺
    if (useSceneMid) {
      this._drawParallaxGroundingSlot(ctx, 'wall', scroll);
    }

    if (useSceneMid) {
      // L2a: 道路之后的中景世界坐标建筑长卷（含 1.0x 街道无缝缝合层 baseMist → wall → 主建筑 → hedge）
      if (lastBlock > firstBlock) {
        const backParamBucket = Math.round(param * 30);
        const backBlockVer = `${st.id}:${this._backAssetVersion}:${backParamBucket}:${mood}`;
        const rangeCacheKey = `${backBlockVer}:${firstBlock}..${lastBlock}`;
        if (rangeCacheKey !== this._backBlockCacheKey) {
          if (this._backBlockVersions.length < this._blocks) {
            this._backBlockVersions = new Array(this._blocks).fill('');
          }
          const bctx = this.midBackCanvas.getContext('2d');
          let runStart = -1;
          for (let b = firstBlock; b <= lastBlock; b++) {
            const isDirty = b < lastBlock && this._backBlockVersions[b] !== backBlockVer;
            if (isDirty) {
              if (runStart < 0) runStart = b;
            } else if (runStart >= 0) {
              this._drawSceneBackBlocks(bctx, time, param, mood, runStart, b);
              for (let k = runStart; k < b; k++) {
                this._backBlockVersions[k] = backBlockVer;
              }
              runStart = -1;
            }
          }
          this._backBlockCacheKey = rangeCacheKey;
        }
      }
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(this.midBackCanvas, -scroll, 0);
      ctx.restore();
      // 若显式配置了非 1.0x 视差 hedge，则在主建筑之后、路面之前以对应视差无缝平铺
      this._drawParallaxGroundingSlot(ctx, 'hedge', scroll);
    } else {
      // 兼容原有站：中景世界坐标长卷（建筑与人物同绘）
      if (shouldUpdateLegacyMid && lastBlock > firstBlock) {
        const mctx = this.midCanvas.getContext('2d');
        const kit = { STAGE_W, STAGE_H, GROUND_Y, param, mood, time, scrollX: 0 };
        this._drawMidBlocks(mctx, st, kit, time, firstBlock, lastBlock);
      }
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(this.midCanvas, -scroll, 0);
      ctx.restore();
    }

    // L2.8: 动态半透明水波与倒影过渡带（绘于 L2 建筑/桥梁/战船下方、L3 路面之前）
    this._drawWaterStripBody(ctx, scroll, time, param);

    // L3: 无限滚动路面（优先垂直切片专属路面；其次 sceneManifest.roadTheme 通用工业级主题路面；其余站用默认路面）
    if (st.cinematicRoad) {
      ctx.save();
      st.cinematicRoad(ctx, scroll, { STAGE_W, STAGE_H, GROUND_Y, param, mood, time });
      ctx.restore();
    } else if (manifest?.roadTheme) {
      ctx.save();
      drawThemedRoad(ctx, scroll, { STAGE_W, STAGE_H, GROUND_Y, param, mood, time }, manifest.roadTheme);
      ctx.restore();
    } else {
      this._drawTiled(ctx, this.roadCanvas, scroll * 1.0, GROUND_Y - 6);
    }

    // L3.5: 水岸边缘浸润反光带（柔化河面与路面路肩的交界切线，稳托 L2b 人物与 L5 仓鼠）
    this._drawWaterStripShoreBlend(ctx, scroll, time);

    // L3.8: 环境氛围粒子（paper / leaves / petals / snow / ash / dust 等非庆典高空类粒子绘于人物与仓鼠身后，绝不糊在张衡等历史人物眉眼或主角脸上）
    const beat = state.currentBeat;
    const pMode = (beat && beat.particles) || (typeof st.particles === 'function' ? st.particles(param) : st.particles || 'none');
    this.particles.setMode(pMode);
    this.particles.update(dt);
    const isForegroundParticle = this.particles.mode === 'fireworks' || this.particles.mode === 'sparks';
    if (!isForegroundParticle) {
      this._drawParticles(ctx, dt);
    }

    // L2b: 路面之上的中景世界坐标人物层（稳踩青石路面之上，绝不被路面截断双脚；含 patrol 巡游的块每帧刷新，纯静态人物块命中版本缓存零重绘！）
    if (useSceneMid && this._sceneFrontItems.length > 0) {
      if (lastBlock > firstBlock) {
        const frontVer = `${st.id}:${this._backAssetVersion}:${Math.round(param * 30)}:${mood}`;
        const frontRangeKey = `${frontVer}:${firstBlock}..${lastBlock}`;
        if (frontRangeKey !== this._frontStaticCacheKey) {
          if (this._frontBlockVersions.length < this._blocks) {
            this._frontBlockVersions = new Array(this._blocks).fill('');
          }
          const frctx = this.midFrontCanvas.getContext('2d');
          for (let b = firstBlock; b < lastBlock; b++) {
            if (this._frontBlockHasPatrol[b] || this._frontBlockVersions[b] !== frontVer) {
              this._drawSceneMidBlocks(frctx, this._sceneFrontItems, time, param, mood, b, b + 1);
              this._frontBlockVersions[b] = frontVer;
            }
          }
          this._frontStaticCacheKey = frontRangeKey;
        }
      }
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(this.midFrontCanvas, -scroll, 0);
      ctx.restore();
    }

    // L4: 站内动态历史事件层（孔明灯、牡丹花瓣、潼关狼烟、五星红旗升旗与礼花等；未自定义时自动复用声明式 atmosphereExtras）
    if (st.drawDynamicOverlay) {
      st.drawDynamicOverlay(ctx, { STAGE_W, STAGE_H, GROUND_Y, time, scrollX: scroll, param, mood });
    } else if (manifest?.atmosphereExtras) {
      drawThemedAtmosphere(ctx, { STAGE_W, STAGE_H, GROUND_Y, time, scrollX: scroll, param, mood }, manifest.atmosphereExtras);
    }

    // L4.5: 装饰性前景掠过层（移至仓鼠之前绘制，保证主角仓鼠永远稳居最顶层；已升级声明式场景不叠画旧程序化灰石灌木）
    if (useSceneFg) {
      this._drawSceneForeground(ctx, scroll, time, param, mood);
    } else if (st.cinematicForeground) {
      ctx.save();
      st.cinematicForeground(ctx, { STAGE_W, STAGE_H, GROUND_Y, param, mood, time, scrollX: scroll });
      ctx.restore();
    } else if (!useSceneMid) {
      this._drawTiled(ctx, this.nearCanvas, scroll * 1.24, GROUND_Y - 48);
      this._drawTiled(ctx, this.depthFgCanvas, scroll * 1.85, STAGE_H - 220);
    }

    // L4.8: 装饰性超前景电影画框掠影层（1.48x 极速掠过左右边缘，营造电影摄影台景深，置于仓鼠与幕末考官之下绝不遮脸）
    if (this._sceneUltraFgItems.length > 0) {
      this._drawSceneUltraForeground(ctx, scroll, time, param, mood);
    }

    // L4.9: 幕末考官「太史老爷爷」（动态避让场景最右端全部人物与建筑，独立站在开阔路尾迎候，绘于所有景物/人物之上、仓鼠之下！）
    const effectiveLane = this._resolveEffectiveHamsterLane(state, st);
    this._drawQuizElder(ctx, state, st, scroll, this.getPanoramaWidth(st), effectiveLane, time);

    // L5: 真·仓鼠「阿仓」+ 专属迷你单车（绝对实体最顶层，绝不被任何柱子/前景/人物遮挡！）
    const hamsterState = (effectiveLane.laneY !== state.bikeY || effectiveLane.scale !== state.bikeScale)
      ? { ...state, bikeY: effectiveLane.laneY, bikeScale: effectiveLane.scale }
      : state;
    this.hamster.draw(ctx, hamsterState, time);
    this._drawAmbientRimLight(ctx, state.bikeX || 340, effectiveLane.laneY - 90, 92, mood, time);

    // L7: 高空庆典与火花粒子（仅 fireworks / sparks 保留在仓鼠之后正常绽放，如开国大典礼花、赤壁火星）
    if (isForegroundParticle) {
      this._drawParticles(ctx, dt);
    }

    // L8: 宣纸颗粒与沧桑/朝霞氛围层 + 全画统一电影级调色与宣纸柔光晕染（sceneManifest.atmosphere）
    drawAtmosphereOverlay(ctx, mood, time);
    if (manifest?.atmosphere || this._colorGrade) {
      this._drawSceneAtmosphere(ctx, param, mood, time);
    }

    // L9: 电影级水墨晕染切站转场
    this._drawInkTransition(ctx, dt);
  }

  // 动态为幕末「太史老爷爷」挑选本站卷尾最右侧无人物/建筑重叠的干净站位，彻底避免被末尾角色或楼阁遮挡
  _resolveQuizElderWorldX(panW) {
    const defaultX = Math.max(STAGE_W * 0.72, panW - 190);
    const fronts = this._sceneFrontItems || [];
    const backs = this._sceneBackItems || [];
    if (!fronts.length && !backs.length) return defaultX;

    const lo = Math.max(STAGE_W * 0.56, panW - 680);
    const hi = Math.max(lo, panW - 92);
    const defaultHalfW = 68;
    const padFront = 30;
    const padBack = 28;

    const hitsList = (x, list, pad) => {
      const l = x - defaultHalfW;
      const r = x + defaultHalfW;
      for (let i = 0; i < list.length; i++) {
        const e = list[i];
        if (e.maxX + pad > l && e.minX - pad < r) return true;
      }
      return false;
    };

    // 第 1 轮：优先找最右侧既不压任何人物（_sceneFrontItems）也不压建筑（_sceneBackItems）的开阔空位
    for (let x = hi; x >= lo; x -= 8) {
      if (!hitsList(x, fronts, padFront) && !hitsList(x, backs, padBack)) {
        return x;
      }
    }
    // 第 2 轮：若右端布景较满，至少保证 100% 避开全部历史人物（绝不与末尾 NPC 叠站）
    for (let x = hi; x >= lo; x -= 8) {
      if (!hitsList(x, fronts, padFront)) {
        return x;
      }
    }
    return defaultX;
  }

  // 计算幕末考官「太史老爷爷」当前帧的舞台坐标与命中热区（仅在抵达卷尾区间、且老爷爷进入右半屏时出现）
  _getQuizElderLayout(state, st) {
    if (!st) return null;
    const panW = this.getPanoramaWidth(st);
    const scroll = Math.max(0, state?.distance || 0);
    const travel = Math.max(0, panW - STAGE_W);
    const worldX = this._resolveQuizElderWorldX(panW);
    // 仅在骑近该站位前 520px 内现身，避免长卷刚开局或中段提前露面
    if (travel > 0 && scroll < Math.max(0, worldX - STAGE_W - 140)) return null;
    const sx = worldX - scroll;
    if (sx < STAGE_W * 0.42 || sx > STAGE_W + 120) return null;
    const effectiveLane = this._resolveEffectiveHamsterLane(state, st);
    const footY = effectiveLane.laneY + 4;
    const drawH = 216;
    const drawW = this.elderImg ? drawH * (this.elderImg.width / Math.max(1, this.elderImg.height)) : 120;
    return {
      worldX,
      sx,
      footY,
      drawW,
      drawH,
      left: sx - drawW * 0.5,
      top: footY - drawH,
    };
  }

  getElderHitBox(state) {
    const layout = this._getQuizElderLayout(state, state?.currentStation);
    if (!layout) return null;
    return {
      left: layout.left - 18,
      right: layout.left + layout.drawW + 18,
      top: layout.top - 36,
      bottom: layout.footY + 14,
    };
  }

  _drawQuizElder(ctx, state, st, scroll, panW, effectiveLane, time) {
    if (!this.elderImg || !st) return;
    const layout = this._getQuizElderLayout(state, st);
    if (!layout) return;

    const { sx, footY, drawW, drawH } = layout;
    const bob = Math.sin(time * 2.1) * 1.8;
    const earned = Boolean(state?.earnedBadge || this._elderEarnedSet?.has?.(st.id));
    const badgeName = st._quizBadgeName || '专属徽章';

    ctx.save();
    // 1. 柔和接地影
    ctx.fillStyle = 'rgba(26, 18, 12, 0.34)';
    ctx.beginPath();
    ctx.ellipse(sx, footY + 2, drawW * 0.34, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    // 2. 老爷爷手提暖黄灯笼的柔和环境光晕
    const lx = sx - drawW * 0.16;
    const ly = footY - drawH * 0.44 + bob;
    const glow = ctx.createRadialGradient(lx, ly, 4, lx, ly, 76);
    glow.addColorStop(0, 'rgba(255, 224, 146, 0.42)');
    glow.addColorStop(0.5, 'rgba(255, 198, 108, 0.14)');
    glow.addColorStop(1, 'rgba(255, 198, 108, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(lx, ly, 76, 0, Math.PI * 2);
    ctx.fill();

    // 3. 太史老爷爷水彩立绘
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(this.elderImg, sx - drawW * 0.5, footY - drawH + bob, drawW, drawH);

    // 4. 头顶古卷考官题签（未过关显示「太史老爷爷 · 点击答题」，已过关呈金印「已获徽章」；使用通用矢量符避免部分系统 emoji 渲染方框）
    const tagY = footY - drawH - 22 + bob * 0.6;
    const tagText = earned ? `✓ 已获「${badgeName}」` : '✦ 太史老爷爷 · 点击答题';
    ctx.font = '600 13px "Noto Serif SC", "Songti SC", serif';
    const tw = ctx.measureText(tagText).width;
    const pw = tw + 22;
    const ph = 26;
    const px = Math.max(12, Math.min(STAGE_W - pw - 12, sx - pw * 0.5));
    const py = Math.max(18, tagY - ph * 0.5);

    ctx.fillStyle = earned ? 'rgba(252, 243, 218, 0.94)' : 'rgba(252, 246, 232, 0.94)';
    ctx.strokeStyle = earned ? 'rgba(186, 132, 42, 0.85)' : 'rgba(176, 62, 46, 0.78)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(px, py, pw, ph, 13);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = earned ? '#7c4c12' : '#8f291c';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(tagText, px + pw * 0.5, py + ph * 0.5 + 0.5);
    ctx.restore();
  }
}
