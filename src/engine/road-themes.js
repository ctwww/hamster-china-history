// 通用工业级三段式景深路面渲染器 + 可声明复用氛围层
// 沉淀自《13 盛唐长安》标杆站，供其余 23 站通过 scene.json 声明式直接复用
import { STAGE_W, STAGE_H, GROUND_Y } from './viewport.js';

// ============================================================================
// 确定性世界坐标伪随机哈希与色彩插值工具（零闪烁、严格随 scrollX 1.0x 同步）
// ============================================================================

function roadHash(cell, salt = 1) {
  let n = Math.imul(cell ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(salt + 17, 0xc2b2ae35);
  n ^= n >>> 13;
  n = Math.imul(n, 0x5bd1e995);
  n ^= n >>> 15;
  return (n >>> 0) / 4294967296;
}

function clamp01(v) {
  return Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));
}

// 严格正周期取模，消除 IEEE-754 边界极小负值导致的周期漂移与接缝
function posMod(v, m) {
  if (!Number.isFinite(v) || !Number.isFinite(m) || m <= 0) return 0;
  const r = ((v % m) + m) % m;
  return r >= m ? 0 : r;
}

function lerpChannel(a, b, t) {
  return Math.round(a + (b - a) * t);
}

function rgbStr(rgb, alpha = 1) {
  if (alpha >= 0.999) return `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha.toFixed(3)})`;
}

function lerpRgb(dayRgb, nightRgb, t) {
  return [
    lerpChannel(dayRgb[0], nightRgb[0], t),
    lerpChannel(dayRgb[1], nightRgb[1], t),
    lerpChannel(dayRgb[2], nightRgb[2], t),
  ];
}

const TWO_PI = Math.PI * 2;
const LANE_ROWS = Object.freeze([556, 560, 566, 574, 585, 600, 620]);
const EARTH_RUT_OFFSETS = Object.freeze([-148, 128]);
const RAIL_YS = Object.freeze([567, 581]);
const LEAF_COLORS = Object.freeze([
  [196, 62, 42],
  [224, 108, 48],
  [232, 164, 58],
  [164, 44, 34],
]);

// 轻量级径向辉光/柔雾 Sprite 预烘焙缓存：消除热循环内高频 createRadialGradient 与路径光栅化，数学上与线性叠光等价
const radialGlowSpriteCache = new Map();
const RADIAL_GLOW_CACHE_MAX = 32;

function getRadialGlowSprite(key, size, innerRadius, stops) {
  const cached = radialGlowSpriteCache.get(key);
  if (cached) return cached;
  if (typeof document === 'undefined') return null;
  if (radialGlowSpriteCache.size >= RADIAL_GLOW_CACHE_MAX) {
    const oldestKey = radialGlowSpriteCache.keys().next().value;
    if (oldestKey !== undefined) radialGlowSpriteCache.delete(oldestKey);
  }
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const g = c.getContext('2d');
  const half = size * 0.5;
  const grad = g.createRadialGradient(half, half, innerRadius, half, half, half);
  for (let i = 0; i < stops.length; i++) {
    grad.addColorStop(stops[i][0], stops[i][1]);
  }
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  radialGlowSpriteCache.set(key, c);
  return c;
}

// 预设径向 Sprite 定义（惰性一次性烘焙，全主题复用）
function getRoadGlowSprite(variant) {
  switch (variant) {
    case 'stone':
      return getRadialGlowSprite('road:stone', 64, 1, [
        [0, 'rgba(255, 194, 102, 1)'],
        [0.5, 'rgba(238, 126, 52, 0.5)'],
        [1, 'rgba(220, 92, 34, 0)'],
      ]);
    case 'earth':
      return getRadialGlowSprite('road:earth', 64, 1.2, [
        [0, 'rgba(255, 206, 128, 0.08)'],
        [0.55, 'rgba(224, 152, 76, 0.04)'],
        [1, 'rgba(200, 120, 50, 0)'],
      ]);
    case 'river':
      return getRadialGlowSprite('road:river', 64, 0.8, [
        [0, 'rgba(255, 212, 132, 1)'],
        [0.55, 'rgba(238, 160, 82, 0.42)'],
        [1, 'rgba(210, 120, 48, 0)'],
      ]);
    case 'snow-ice':
      return getRadialGlowSprite('road:snow-ice', 64, 0.8, [
        [0, 'rgba(196, 222, 252, 1)'],
        [1, 'rgba(130, 168, 214, 0)'],
      ]);
    case 'snow-ember':
      return getRadialGlowSprite('road:snow-ember', 64, 0.8, [
        [0, 'rgba(255, 166, 86, 1)'],
        [1, 'rgba(220, 96, 40, 0)'],
      ]);
    case 'rail':
      return getRadialGlowSprite('road:rail', 64, 1, [
        [0, 'rgba(255, 206, 112, 1)'],
        [0.52, 'rgba(232, 142, 58, 0.45)'],
        [1, 'rgba(200, 96, 36, 0)'],
      ]);
    default:
      return null;
  }
}

function getAtmosphereGlowSprite(kind) {
  switch (kind) {
    case 'dust-band':
      return getRadialGlowSprite('atm:dust-band', 64, 4, [
        [0, 'rgba(255, 218, 148, 0.068)'],
        [0.55, 'rgba(240, 192, 118, 0.032)'],
        [1, 'rgba(220, 166, 98, 0)'],
      ]);
    case 'dust-mote':
      return getRadialGlowSprite('atm:dust-mote', 32, 0.2, [
        [0, 'rgba(255, 224, 152, 1)'],
        [0.42, 'rgba(248, 198, 114, 0.46)'],
        [1, 'rgba(228, 166, 86, 0)'],
      ]);
    case 'mist-band':
      return getRadialGlowSprite('atm:mist-band', 64, 3, [
        [0, 'rgba(232, 240, 242, 1)'],
        [0.55, 'rgba(216, 228, 232, 0.48)'],
        [1, 'rgba(206, 220, 226, 0)'],
      ]);
    case 'spark':
      return getRadialGlowSprite('atm:spark', 32, 0.5, [
        [0, 'rgba(255, 232, 146, 1)'],
        [0.45, 'rgba(244, 118, 42, 0.48)'],
        [1, 'rgba(210, 56, 20, 0)'],
      ]);
    case 'snow-soft':
      return getRadialGlowSprite('atm:snow-soft', 32, 0.4, [
        [0, 'rgba(244, 248, 255, 1)'],
        [1, 'rgba(220, 234, 252, 0)'],
      ]);
    default:
      return null;
  }
}

// ============================================================================
// 5 套经典中国历史朝代路面主题配置与别名映射
// ============================================================================

export const ROAD_THEME_NAMES = Object.freeze([
  'stone-imperial',
  'earth',
  'boardwalk-river',
  'snow-cobble',
  'modern-rail',
  'indoor-palace',
  'watercolor-stone',
  'watercolor-earth',
  'watercolor-boardwalk',
]);

export const ROAD_THEME_PRESETS = Object.freeze({
  // 温润青石御道：秦汉唐宋皇城通用（街沿青苔咬合 + 透视工字错缝石板 + 暖光反光）
  'stone-imperial': Object.freeze({
    id: 'stone-imperial',
    label: '温润青石御道',
    topFeatherDay: [96, 92, 74],
    topFeatherNight: [36, 34, 38],
    walkDay: [[118, 108, 96], [132, 120, 106], [148, 134, 116]],
    walkNight: [[44, 38, 46], [52, 44, 52], [60, 52, 60]],
    curbDay: [[178, 164, 142], [136, 124, 110], [72, 64, 60]],
    curbNight: [[92, 78, 76], [68, 58, 64], [26, 22, 30]],
    roadDay: [[136, 124, 110], [164, 150, 132], [152, 138, 122], [112, 100, 90]],
    roadNight: [[62, 52, 56], [82, 68, 68], [74, 61, 64], [44, 37, 44]],
    nearDay: [[104, 94, 86], [66, 58, 56], [36, 32, 34], [20, 18, 22]],
    nearNight: [[42, 35, 42], [24, 20, 28], [15, 13, 21], [10, 9, 15]],
  }),

  // 苍茫黄土古道：三皇五帝 / 夏商 / 春秋战国 / 大秦直道 / 大漠丝路（车辙压痕 + 碎石草边 + 扬尘暖光）
  earth: Object.freeze({
    id: 'earth',
    label: '苍茫黄土古道',
    topFeatherDay: [122, 98, 68],
    topFeatherNight: [48, 38, 28],
    walkDay: [[134, 108, 76], [148, 120, 84], [164, 134, 94]],
    walkNight: [[54, 42, 30], [64, 50, 35], [74, 58, 40]],
    curbDay: [[168, 136, 92], [126, 98, 66], [74, 56, 38]],
    curbNight: [[86, 66, 44], [62, 48, 32], [32, 24, 18]],
    roadDay: [[144, 116, 80], [176, 142, 98], [160, 126, 84], [116, 88, 58]],
    roadNight: [[66, 52, 36], [88, 68, 46], [76, 58, 40], [46, 36, 26]],
    nearDay: [[108, 82, 54], [68, 52, 34], [38, 28, 20], [22, 16, 12]],
    nearNight: [[46, 36, 24], [26, 20, 15], [16, 12, 10], [10, 8, 7]],
  }),

  // 江岸木栈与湿润青石：赤壁 / 兰亭 / 隋运河 / 北宋汴京 / 明江南（水岸石阶 + 微波暖倒影 + 湿润木石质感）
  'boardwalk-river': Object.freeze({
    id: 'boardwalk-river',
    label: '江岸木栈青石',
    topFeatherDay: [78, 92, 84],
    topFeatherNight: [28, 38, 44],
    walkDay: [[96, 104, 98], [112, 118, 110], [126, 128, 118]],
    walkNight: [[36, 46, 50], [44, 56, 60], [54, 66, 70]],
    curbDay: [[154, 144, 126], [112, 102, 88], [62, 58, 52]],
    curbNight: [[82, 78, 74], [58, 56, 56], [26, 28, 32]],
    roadDay: [[104, 102, 94], [126, 118, 104], [114, 108, 98], [82, 84, 80]],
    roadNight: [[44, 52, 58], [64, 68, 70], [54, 60, 64], [32, 38, 44]],
    nearDay: [[82, 84, 78], [50, 54, 52], [28, 32, 34], [16, 20, 22]],
    nearNight: [[32, 40, 46], [18, 24, 30], [12, 16, 22], [8, 12, 16]],
  }),

  // 落雪寒石古道：明清甲申落雪 / 乱世寒冬（冷青雪石 + 积雪路牙 + 冷月微反光）
  'snow-cobble': Object.freeze({
    id: 'snow-cobble',
    label: '落雪寒石古道',
    topFeatherDay: [142, 156, 172],
    topFeatherNight: [64, 78, 98],
    walkDay: [[132, 144, 158], [148, 160, 174], [166, 178, 192]],
    walkNight: [[54, 66, 84], [64, 78, 98], [78, 92, 112]],
    curbDay: [[204, 216, 228], [156, 170, 186], [84, 96, 112]],
    curbNight: [[132, 148, 168], [86, 102, 124], [38, 48, 64]],
    roadDay: [[110, 122, 138], [134, 146, 162], [122, 134, 150], [82, 94, 110]],
    roadNight: [[48, 58, 76], [68, 82, 102], [58, 70, 90], [34, 42, 58]],
    nearDay: [[84, 96, 112], [50, 60, 74], [28, 34, 46], [16, 20, 28]],
    nearNight: [[34, 44, 60], [20, 26, 38], [13, 17, 26], [8, 11, 18]],
  }),

  // 晚清民国铁轨 / 柏油石子路：京张铁轨 / 石库门有轨电车 / 北大红楼 / 抗战（铁轨枕木 + 老式石砖路牙 + 暖灯倒影）
  'modern-rail': Object.freeze({
    id: 'modern-rail',
    label: '近代铁轨石子路',
    topFeatherDay: [92, 88, 84],
    topFeatherNight: [34, 34, 40],
    walkDay: [[118, 114, 108], [132, 126, 118], [146, 138, 128]],
    walkNight: [[46, 44, 48], [54, 52, 56], [62, 58, 62]],
    curbDay: [[164, 158, 148], [122, 118, 112], [68, 66, 66]],
    curbNight: [[86, 82, 82], [62, 60, 64], [28, 28, 32]],
    roadDay: [[102, 98, 94], [122, 116, 110], [112, 108, 104], [80, 78, 78]],
    roadNight: [[46, 44, 50], [64, 60, 64], [56, 54, 58], [34, 34, 40]],
    nearDay: [[78, 76, 76], [48, 48, 50], [26, 26, 30], [14, 15, 18]],
    nearNight: [[34, 34, 40], [20, 20, 26], [12, 13, 18], [8, 9, 13]],
  }),

  // 宫殿室内御书房 / 大殿（深褐手绘木地板 + 朱红金边织锦宫毯 + 清晨窗格暖阳斜光）
  'indoor-palace': Object.freeze({
    id: 'indoor-palace',
    label: '宫殿室内木地板与织锦宫毯',
    topFeatherDay: [92, 64, 48],
    topFeatherNight: [46, 32, 26],
    walkDay: [[128, 92, 66], [142, 104, 74], [156, 118, 86]],
    walkNight: [[64, 46, 36], [76, 54, 42], [88, 64, 50]],
    curbDay: [[164, 126, 86], [122, 88, 58], [68, 46, 32]],
    curbNight: [[96, 70, 48], [72, 52, 36], [38, 26, 20]],
    roadDay: [[136, 98, 70], [162, 122, 88], [148, 110, 78], [98, 70, 50]],
    roadNight: [[68, 48, 36], [88, 64, 48], [78, 56, 42], [48, 34, 26]],
    nearDay: [[92, 66, 48], [58, 42, 30], [34, 24, 18], [20, 14, 10]],
    nearNight: [[42, 30, 22], [24, 18, 14], [14, 10, 8], [8, 6, 5]],
  }),

  // 吉卜力暖阳通透水彩青石板路（清透暖杏青石 + 柔和蓝紫水彩投影与树影光斑）
  'watercolor-stone': Object.freeze({
    id: 'watercolor-stone',
    label: '暖阳水彩青石长街',
    topFeatherDay: [148, 146, 134],
    topFeatherNight: [66, 68, 76],
    walkDay: [[168, 162, 148], [184, 176, 160], [198, 188, 168]],
    walkNight: [[64, 62, 68], [76, 72, 78], [88, 82, 88]],
    curbDay: [[206, 196, 176], [166, 156, 140], [108, 100, 92]],
    curbNight: [[104, 98, 96], [78, 72, 74], [42, 38, 44]],
    roadDay: [[184, 176, 160], [206, 196, 176], [192, 182, 164], [142, 134, 122]],
    roadNight: [[74, 70, 76], [92, 86, 92], [82, 76, 84], [52, 48, 56]],
    nearDay: [[136, 128, 118], [88, 82, 78], [48, 44, 46], [24, 22, 26]],
    nearNight: [[48, 44, 52], [28, 26, 34], [16, 15, 22], [10, 9, 14]],
  }),

  // 通透水彩高原/古道黄土路（明朗暖金赭石 + 柔和蓝紫水彩云影与嫩草缘）
  'watercolor-earth': Object.freeze({
    id: 'watercolor-earth',
    label: '通透水彩古道黄土',
    topFeatherDay: [164, 138, 98],
    topFeatherNight: [66, 52, 38],
    walkDay: [[178, 152, 108], [194, 166, 120], [210, 180, 132]],
    walkNight: [[68, 54, 40], [80, 64, 48], [94, 74, 54]],
    curbDay: [[202, 172, 118], [158, 130, 88], [102, 80, 54]],
    curbNight: [[98, 76, 52], [72, 56, 38], [38, 28, 20]],
    roadDay: [[186, 156, 108], [214, 182, 128], [198, 166, 114], [142, 112, 74]],
    roadNight: [[76, 60, 42], [98, 78, 54], [84, 66, 46], [52, 40, 28]],
    nearDay: [[138, 110, 74], [90, 70, 48], [48, 36, 24], [24, 18, 12]],
    nearNight: [[50, 38, 26], [28, 22, 16], [16, 12, 10], [10, 8, 6]],
  }),

  // 曲江春堤水彩青石水岸（清透春水倒影 + 暖阳石堤 + 嫩青春草影）
  'watercolor-boardwalk': Object.freeze({
    id: 'watercolor-boardwalk',
    label: '春堤水彩青石水岸',
    topFeatherDay: [132, 156, 138],
    topFeatherNight: [46, 62, 64],
    walkDay: [[164, 168, 152], [180, 182, 166], [196, 194, 174]],
    walkNight: [[54, 66, 70], [66, 78, 82], [78, 90, 94]],
    curbDay: [[208, 200, 180], [168, 160, 142], [108, 104, 96]],
    curbNight: [[96, 94, 92], [72, 70, 72], [38, 40, 44]],
    roadDay: [[178, 176, 160], [204, 198, 178], [190, 184, 164], [138, 140, 128]],
    roadNight: [[64, 72, 78], [84, 92, 94], [74, 80, 84], [46, 52, 58]],
    nearDay: [[128, 134, 124], [82, 88, 84], [44, 48, 50], [22, 26, 28]],
    nearNight: [[42, 50, 56], [24, 30, 36], [14, 18, 24], [8, 12, 16]],
  }),
});

const ROAD_THEME_ALIASES = Object.freeze({
  stone: 'stone-imperial',
  imperial: 'stone-imperial',
  palace: 'stone-imperial',
  plaza: 'stone-imperial',
  dirt: 'earth',
  desert: 'earth',
  silkroad: 'earth',
  boardwalk: 'boardwalk-river',
  river: 'boardwalk-river',
  canal: 'boardwalk-river',
  jiangnan: 'boardwalk-river',
  snow: 'snow-cobble',
  winter: 'snow-cobble',
  cobble: 'snow-cobble',
  rail: 'modern-rail',
  tram: 'modern-rail',
  modern: 'modern-rail',
  asphalt: 'modern-rail',
  indoor: 'indoor-palace',
  hall: 'indoor-palace',
  watercolor: 'watercolor-stone',
});

export const ATMOSPHERE_PRESETS = Object.freeze([
  'dust',
  'petals',
  'snow',
  'sparks',
  'leaves',
  'mist',
]);

export function normalizeRoadThemeConfig(theme) {
  if (!theme) return { preset: 'stone-imperial' };
  if (typeof theme === 'string') {
    const key = theme.trim().toLowerCase();
    const mapped = ROAD_THEME_PRESETS[key]
      ? key
      : (ROAD_THEME_ALIASES[key] || 'stone-imperial');
    return { preset: mapped };
  }
  if (typeof theme === 'object') {
    const rawKey = String(theme.preset || theme.type || theme.style || 'stone-imperial').trim().toLowerCase();
    const mapped = ROAD_THEME_PRESETS[rawKey]
      ? rawKey
      : (ROAD_THEME_ALIASES[rawKey] || 'stone-imperial');
    return { ...theme, preset: mapped };
  }
  return { preset: 'stone-imperial' };
}

// 根据主题、param（0..1 昼夜/情绪推进）与 mood 计算统一色温
function resolveThemeColorBias(preset, mood, night) {
  if (mood === 'dawn' && preset !== 'snow-cobble') {
    // 朝霞破晓：叠加一层金红暖意
    return {
      tint: [255, 196, 132],
      tintAlpha: 0.08 + night * 0.08,
      laneGlowRgb: [255, 198, 118],
      laneGlowAlpha: 0.11 + night * 0.10,
    };
  }
  if (preset === 'snow-cobble') {
    return {
      tint: [190, 214, 242],
      tintAlpha: 0.04 + night * 0.05,
      laneGlowRgb: [194, 220, 248],
      laneGlowAlpha: 0.10 + night * 0.09,
    };
  }
  if (preset === 'earth') {
    return {
      tint: [246, 194, 116],
      tintAlpha: 0.06 + night * 0.08,
      laneGlowRgb: [248, 196, 118],
      laneGlowAlpha: 0.09 + night * 0.11,
    };
  }
  if (preset === 'boardwalk-river') {
    return {
      tint: [220, 212, 182],
      tintAlpha: 0.04 + night * 0.06,
      laneGlowRgb: [255, 204, 128],
      laneGlowAlpha: 0.08 + night * 0.13,
    };
  }
  if (preset === 'modern-rail') {
    return {
      tint: [255, 198, 118],
      tintAlpha: 0.04 + night * 0.08,
      laneGlowRgb: [255, 194, 102],
      laneGlowAlpha: 0.08 + night * 0.14,
    };
  }
  // stone-imperial 默认暖橙宫灯色温
  return {
    tint: [255, 196, 112],
    tintAlpha: 0.04 + night * 0.09,
    laneGlowRgb: [255, 194, 108],
    laneGlowAlpha: 0.07 + night * 0.14,
  };
}

// ============================================================================
// 三段式通用景深路面渲染器
// 第一段 y = 536..554：街沿 AO 咬合与草石/石阶/雪沿过渡（无缝托住 streetGrounding）
// 第二段 y = 556..620：前景主角骑行车道（承托 y = 572 的仓鼠）
// 第三段 y = 620..720：暗调过渡衔接底部古卷时间轴
// ============================================================================

// 手绘水彩质感地面 & 宫殿室内御书房地板（替代旧版数码灰棕马路，让水彩建筑与人物真正“长”在同一幅画里）
function _drawPainterlyWatercolorGround(ctx, presetId, scrollX, stageW, stageH, night, mood, time) {
  const isIndoor = presetId === 'indoor-palace';
  const isEarth = presetId === 'watercolor-earth';
  const isRiver = presetId === 'watercolor-boardwalk';

  ctx.save();

  // 1. 柔和顶缘空气融合带（y = 532..556，抹平远景/建筑与地面的硬切线）
  const topGrad = ctx.createLinearGradient(0, 532, 0, 558);
  if (isIndoor) {
    topGrad.addColorStop(0, 'rgba(92, 62, 44, 0)');
    topGrad.addColorStop(0.55, `rgba(116, 82, 58, ${(0.52 - night * 0.14).toFixed(3)})`);
    topGrad.addColorStop(1, `rgba(138, 100, 72, ${(0.94 - night * 0.25).toFixed(3)})`);
  } else if (isEarth) {
    topGrad.addColorStop(0, 'rgba(182, 152, 104, 0)');
    topGrad.addColorStop(0.55, `rgba(196, 166, 118, ${(0.58 - night * 0.24).toFixed(3)})`);
    topGrad.addColorStop(1, `rgba(212, 180, 128, ${(0.95 - night * 0.35).toFixed(3)})`);
  } else if (isRiver) {
    topGrad.addColorStop(0, 'rgba(138, 170, 158, 0)');
    topGrad.addColorStop(0.55, `rgba(164, 180, 166, ${(0.56 - night * 0.22).toFixed(3)})`);
    topGrad.addColorStop(1, `rgba(186, 188, 170, ${(0.94 - night * 0.32).toFixed(3)})`);
  } else {
    topGrad.addColorStop(0, 'rgba(176, 174, 162, 0)');
    topGrad.addColorStop(0.55, `rgba(188, 182, 168, ${(0.56 - night * 0.22).toFixed(3)})`);
    topGrad.addColorStop(1, `rgba(202, 194, 176, ${(0.95 - night * 0.34).toFixed(3)})`);
  }
  ctx.fillStyle = topGrad;
  ctx.fillRect(0, 532, stageW, 26);

  // 2. 主地面水彩底色渐变（y = 554..stageH，清透暖阳明度而非死板暗棕）
  const groundGrad = ctx.createLinearGradient(0, 554, 0, stageH);
  if (isIndoor) {
    groundGrad.addColorStop(0, night > 0.5 ? '#583d2e' : '#9c7252');
    groundGrad.addColorStop(0.28, night > 0.5 ? '#6e4e3a' : '#b28660');
    groundGrad.addColorStop(0.72, night > 0.5 ? '#4c3426' : '#855c3f');
    groundGrad.addColorStop(1, night > 0.5 ? '#281a14' : '#4a3122');
  } else if (isEarth) {
    groundGrad.addColorStop(0, night > 0.5 ? '#5c4a36' : '#d2b47e');
    groundGrad.addColorStop(0.32, night > 0.5 ? '#725c44' : '#e0c492');
    groundGrad.addColorStop(0.74, night > 0.5 ? '#52402e' : '#bc9b68');
    groundGrad.addColorStop(1, night > 0.5 ? '#281e16' : '#6f563a');
  } else if (isRiver) {
    groundGrad.addColorStop(0, night > 0.5 ? '#48565a' : '#bcc2ae');
    groundGrad.addColorStop(0.32, night > 0.5 ? '#5a666a' : '#d2ceb6');
    groundGrad.addColorStop(0.74, night > 0.5 ? '#424c52' : '#a8a894');
    groundGrad.addColorStop(1, night > 0.5 ? '#222a30' : '#62685e');
  } else {
    groundGrad.addColorStop(0, night > 0.5 ? '#52505a' : '#ccc6b6');
    groundGrad.addColorStop(0.32, night > 0.5 ? '#68646e' : '#dfd6c2');
    groundGrad.addColorStop(0.74, night > 0.5 ? '#4e4a54' : '#b8b09e');
    groundGrad.addColorStop(1, night > 0.5 ? '#26242c' : '#6f695e');
  }
  ctx.fillStyle = groundGrad;
  ctx.fillRect(0, 554, stageW, stageH - 554);

  if (isIndoor) {
    // 宫殿室内：暖朱红金边御道织锦宫毯 + 手绘宽木地板缝 + 斜射清晨窗光斑
    const carpetGrad = ctx.createLinearGradient(0, 558, 0, 610);
    carpetGrad.addColorStop(0, 'rgba(156, 52, 40, 0.78)');
    carpetGrad.addColorStop(0.5, 'rgba(176, 62, 48, 0.84)');
    carpetGrad.addColorStop(1, 'rgba(136, 42, 34, 0.76)');
    ctx.fillStyle = carpetGrad;
    ctx.fillRect(0, 559, stageW, 48);

    // 宫毯上下鎏金回纹双细边
    ctx.fillStyle = 'rgba(232, 194, 114, 0.62)';
    ctx.fillRect(0, 561, stageW, 2);
    ctx.fillRect(0, 603, stageW, 2);
    ctx.fillStyle = 'rgba(232, 194, 114, 0.28)';
    ctx.fillRect(0, 565, stageW, 1);
    ctx.fillRect(0, 599, stageW, 1);

    // 宫毯周期菱形锦纹（96px 整周期）
    const patStep = 96;
    const patOff = -posMod(scrollX, patStep);
    ctx.strokeStyle = 'rgba(244, 212, 138, 0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = patOff - patStep; x < stageW + patStep; x += patStep) {
      const cx = x + patStep * 0.5;
      ctx.moveTo(cx, 574);
      ctx.lineTo(cx + 16, 583);
      ctx.lineTo(cx, 592);
      ctx.lineTo(cx - 16, 583);
      ctx.closePath();
    }
    ctx.stroke();

    // 殿内斜射晨光暖斑（清透温暖，增强室内宫殿空气感）
    const beamStep = 320;
    const beamOff = -posMod(scrollX, beamStep);
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (let x = beamOff - beamStep; x < stageW + beamStep; x += beamStep) {
      const bx = x + 90;
      const g = ctx.createRadialGradient(bx, 582, 12, bx, 582, 130);
      g.addColorStop(0, 'rgba(255, 224, 158, 0.20)');
      g.addColorStop(0.55, 'rgba(255, 206, 132, 0.08)');
      g.addColorStop(1, 'rgba(255, 200, 120, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(bx, 582, 130, 26, 0, 0, TWO_PI);
      ctx.fill();
    }
    ctx.restore();
  } else {
    // 室外吉卜力水彩手绘青石/古道：清透蓝紫水彩斑驳云影与暖阳斑光（绝不生硬）
    const patchStep = 160; // 1280 / 160 = 8 整周期
    const firstPatch = Math.floor(scrollX / patchStep) - 1;
    const lastPatch = Math.ceil((scrollX + stageW) / patchStep) + 1;

    // 柔和蓝紫水彩树影/云影（demo2_A 同款冷暖光影交织）
    for (let cell = firstPatch; cell <= lastPatch; cell++) {
      const cx = cell * patchStep - scrollX;
      const h1 = roadHash(cell, 41);
      const h2 = roadHash(cell, 53);
      if (h1 > 0.34) {
        const sx = cx + 30 + h2 * 90;
        const sy = 562 + h1 * 38;
        const rx = 42 + h2 * 48;
        const ry = 8 + h1 * 7;
        ctx.fillStyle = `rgba(92, 108, 146, ${(0.10 + night * 0.06).toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(sx, sy, rx, ry, 0, 0, TWO_PI);
        ctx.fill();
      }
      if (h2 < 0.55) {
        const lx = cx + 16 + h1 * 110;
        const ly = 570 + h2 * 30;
        const lrx = 34 + h1 * 38;
        ctx.fillStyle = `rgba(255, 238, 194, ${(0.16 - night * 0.08).toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(lx, ly, lrx, 6.5, 0, 0, TWO_PI);
        ctx.fill();
      }
    }

    // 极柔和手绘水彩石板/土径笔触线（极低透明度，绝不抢戏、不显数码网格）
    const slabStep = 128;
    const baseOff = -posMod(scrollX, slabStep);
    ctx.strokeStyle = isEarth
      ? `rgba(116, 86, 52, ${(0.14 - night * 0.04).toFixed(3)})`
      : `rgba(88, 92, 104, ${(0.13 - night * 0.03).toFixed(3)})`;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    for (let r = 0; r < LANE_ROWS.length - 1; r++) {
      const y0 = LANE_ROWS[r];
      const y1 = LANE_ROWS[r + 1];
      const stagger = (r % 2) * 64;
      ctx.moveTo(0, y1);
      ctx.lineTo(stageW, y1);
      for (let bx = baseOff + stagger - slabStep; bx < stageW + slabStep * 1.5; bx += slabStep) {
        ctx.moveTo(bx, y0);
        ctx.lineTo(bx - 8, y1);
      }
    }
    ctx.stroke();

    // 路肩零星柔和水彩苔草/落瓣点缀
    if (!isEarth) {
      ctx.fillStyle = isRiver ? 'rgba(104, 152, 108, 0.28)' : 'rgba(116, 142, 106, 0.24)';
      ctx.beginPath();
      for (let cell = firstPatch; cell <= lastPatch; cell++) {
        const bx = cell * patchStep - scrollX;
        const h1 = roadHash(cell, 73);
        if (h1 > 0.42) {
          const gx = bx + h1 * 120;
          ctx.moveTo(gx + 14, 555);
          ctx.ellipse(gx, 555, 14 + h1 * 12, 2.8, 0, 0, TWO_PI);
        }
      }
      ctx.fill();
    }
  }

  // 3. 底部柔和水彩暗角收边（y = 640..stageH，温柔托起底部古卷目录栏）
  const botGrad = ctx.createLinearGradient(0, 628, 0, stageH);
  botGrad.addColorStop(0, 'rgba(36, 26, 20, 0)');
  botGrad.addColorStop(0.65, 'rgba(36, 26, 20, 0.36)');
  botGrad.addColorStop(1, 'rgba(28, 20, 15, 0.72)');
  ctx.fillStyle = botGrad;
  ctx.fillRect(0, 628, stageW, stageH - 628);

  ctx.restore();
}

export function drawThemedRoad(ctx, scrollX = 0, kit = {}, theme = 'stone-imperial') {
  if (!ctx) return;

  const cfg = normalizeRoadThemeConfig(theme);
  if (
    cfg.preset === 'indoor-palace'
    || cfg.preset === 'watercolor-stone'
    || cfg.preset === 'watercolor-earth'
    || cfg.preset === 'watercolor-boardwalk'
  ) {
    const stageW = kit?.STAGE_W || STAGE_W;
    const stageH = kit?.STAGE_H || STAGE_H;
    const mood = kit?.mood || 'prosperous';
    const time = Number.isFinite(kit?.time) ? kit.time : 0;
    const rawParam = Number.isFinite(kit?.param) ? kit.param : 0.5;
    const night = clamp01(cfg.nightOverride !== undefined ? cfg.nightOverride : rawParam);
    _drawPainterlyWatercolorGround(ctx, cfg.preset, Number.isFinite(scrollX) ? scrollX : 0, stageW, stageH, night, mood, time);
    return;
  }

  const preset = ROAD_THEME_PRESETS[cfg.preset] || ROAD_THEME_PRESETS['stone-imperial'];
  const stageW = kit?.STAGE_W || STAGE_W;
  const stageH = kit?.STAGE_H || STAGE_H;
  const mood = kit?.mood || 'prosperous';
  const time = Number.isFinite(kit?.time) ? kit.time : 0;
  const rawParam = Number.isFinite(kit?.param) ? kit.param : 0.5;
  const night = clamp01(cfg.nightOverride !== undefined ? cfg.nightOverride : rawParam);
  const sx = Number.isFinite(scrollX) ? scrollX : 0;

  const bias = resolveThemeColorBias(preset.id, mood, night);
  const vpX = stageW * 0.5;
  const vpY = 400; // 低机位电影摄影机地平线灭点
  const laneRows = LANE_ROWS;

  ctx.save();

  // ==========================================================================
  // 第一段：y = 536..554 街沿 AO 咬合与草石过渡（无缝托住 streetGrounding）
  // ==========================================================================

  // 0. 街北沿顶部有机接地过渡带（y = 536..545）：柔化院墙、灌木树篱与路肩的横切硬边
  const topFeather = ctx.createLinearGradient(0, 536, 0, 545);
  topFeather.addColorStop(0, rgbStr(lerpRgb(preset.topFeatherDay, preset.topFeatherNight, night), 0));
  topFeather.addColorStop(0.45, rgbStr(lerpRgb(preset.topFeatherDay, preset.topFeatherNight, night), 0.48 + night * 0.08));
  topFeather.addColorStop(1, rgbStr(lerpRgb(preset.walkDay[0], preset.walkNight[0], night), 0.94));
  ctx.fillStyle = topFeather;
  ctx.fillRect(0, 536, stageW, 9);

  // 1. y = 542..555 街沿路肩 / 人行步道基底
  const walkGrad = ctx.createLinearGradient(0, 542, 0, 555);
  walkGrad.addColorStop(0, rgbStr(lerpRgb(preset.walkDay[0], preset.walkNight[0], night)));
  walkGrad.addColorStop(0.68, rgbStr(lerpRgb(preset.walkDay[1], preset.walkNight[1], night)));
  walkGrad.addColorStop(1, rgbStr(lerpRgb(preset.walkDay[2], preset.walkNight[2], night)));
  ctx.fillStyle = walkGrad;
  ctx.fillRect(0, 542, stageW, 13);

  // 2. 街沿双层接触暗影（上层承接院墙树篱 AO，下层贴边压实根部消除悬浮贴纸感）
  const curbUpperAo = ctx.createLinearGradient(0, 536, 0, 543);
  curbUpperAo.addColorStop(0, `rgba(16, 12, 16, ${(0.08 + night * 0.08).toFixed(3)})`);
  curbUpperAo.addColorStop(0.55, `rgba(16, 12, 16, ${(0.22 + night * 0.10).toFixed(3)})`);
  curbUpperAo.addColorStop(1, 'rgba(16, 12, 16, 0)');
  ctx.fillStyle = curbUpperAo;
  ctx.fillRect(0, 536, stageW, 7);

  const curbShadow = ctx.createLinearGradient(0, 541, 0, 551);
  curbShadow.addColorStop(0, `rgba(14, 10, 15, ${(0.35 + night * 0.14).toFixed(3)})`);
  curbShadow.addColorStop(0.5, `rgba(16, 11, 15, ${(0.17 + night * 0.08).toFixed(3)})`);
  curbShadow.addColorStop(1, 'rgba(14, 10, 15, 0)');
  ctx.fillStyle = curbShadow;
  ctx.fillRect(0, 541, stageW, 10);

  // 3. 主题专属街沿微纹理（严格按 scrollX 1.0x 同步滚动，零闪烁）
  _drawThemeCurbDetails(ctx, preset.id, sx, stageW, night, time);

  // 4. 凸起路牙本体（y = 550..555）与上缘微高光
  const curbGrad = ctx.createLinearGradient(0, 550, 0, 555);
  curbGrad.addColorStop(0, rgbStr(lerpRgb(preset.curbDay[0], preset.curbNight[0], night)));
  curbGrad.addColorStop(0.55, rgbStr(lerpRgb(preset.curbDay[1], preset.curbNight[1], night)));
  curbGrad.addColorStop(1, rgbStr(lerpRgb(preset.curbDay[2], preset.curbNight[2], night)));
  ctx.fillStyle = curbGrad;
  ctx.fillRect(0, 550, stageW, 5);

  const curbTopHighlight = preset.id === 'snow-cobble'
    ? `rgba(224, 238, 255, ${(0.22 + night * 0.08).toFixed(3)})`
    : `rgba(255, 232, 186, ${(0.14 + night * 0.08).toFixed(3)})`;
  ctx.fillStyle = curbTopHighlight;
  ctx.fillRect(0, 550, stageW, 1.3);

  // ==========================================================================
  // 第二段：y = 556..620 前景主角骑行车道（承托 y = 572 仓鼠主角）
  // ==========================================================================

  const roadGrad = ctx.createLinearGradient(0, 555, 0, 620);
  roadGrad.addColorStop(0, rgbStr(lerpRgb(preset.roadDay[0], preset.roadNight[0], night)));
  roadGrad.addColorStop(0.24, rgbStr(lerpRgb(preset.roadDay[1], preset.roadNight[1], night)));
  roadGrad.addColorStop(0.58, rgbStr(lerpRgb(preset.roadDay[2], preset.roadNight[2], night)));
  roadGrad.addColorStop(1, rgbStr(lerpRgb(preset.roadDay[3], preset.roadNight[3], night)));
  ctx.fillStyle = roadGrad;
  ctx.fillRect(0, 555, stageW, 65);

  // 路牙下沿落入主车道的接触暗影（y = 555..560）
  const curbDrop = ctx.createLinearGradient(0, 555, 0, 560);
  curbDrop.addColorStop(0, `rgba(12, 9, 16, ${(0.40 + night * 0.14).toFixed(3)})`);
  curbDrop.addColorStop(1, 'rgba(12, 9, 16, 0)');
  ctx.fillStyle = curbDrop;
  ctx.fillRect(0, 555, stageW, 5);

  // 主车道中段主题环境光带（托起 y ≈ 572 仓鼠主角与单车轮廓）
  const laneGlow = ctx.createLinearGradient(0, 557, 0, 616);
  laneGlow.addColorStop(0, rgbStr(bias.laneGlowRgb, 0));
  laneGlow.addColorStop(0.38, rgbStr(bias.laneGlowRgb, bias.laneGlowAlpha));
  laneGlow.addColorStop(0.76, rgbStr(bias.laneGlowRgb, bias.laneGlowAlpha * 0.68));
  laneGlow.addColorStop(1, rgbStr(bias.laneGlowRgb, 0));
  ctx.fillStyle = laneGlow;
  ctx.fillRect(0, 557, stageW, 59);

  // 主题专属主车道透视肌理（工字石板 / 车辙碎石 / 湿润木栈水波 / 寒石薄雪 / 铁轨枕木）
  _drawThemeLaneSurface(ctx, preset.id, cfg, sx, stageW, night, mood, time, vpX, vpY, laneRows);

  // 主角骑行轨迹带（y = 564..588）柔和包浆微光，聚焦仓鼠主角
  const trackSheen = ctx.createLinearGradient(0, 564, 0, 588);
  const sheenRgb = preset.id === 'snow-cobble' ? [216, 232, 250] : [255, 234, 192];
  const sheenAlpha = preset.id === 'snow-cobble'
    ? (0.07 + night * 0.06)
    : (0.075 + night * 0.065);
  trackSheen.addColorStop(0, rgbStr(sheenRgb, 0));
  trackSheen.addColorStop(0.5, rgbStr(sheenRgb, sheenAlpha));
  trackSheen.addColorStop(1, rgbStr(sheenRgb, 0));
  ctx.fillStyle = trackSheen;
  ctx.fillRect(0, 564, stageW, 24);

  // ==========================================================================
  // 第三段：y = 620..720 近景暗调过渡带（自然衔接底部古卷时间轴 HUD）
  // ==========================================================================

  const nearGrad = ctx.createLinearGradient(0, 620, 0, stageH);
  nearGrad.addColorStop(0, rgbStr(lerpRgb(preset.nearDay[0], preset.nearNight[0], night)));
  nearGrad.addColorStop(0.28, rgbStr(lerpRgb(preset.nearDay[1], preset.nearNight[1], night)));
  nearGrad.addColorStop(0.68, rgbStr(lerpRgb(preset.nearDay[2], preset.nearNight[2], night)));
  nearGrad.addColorStop(1, rgbStr(lerpRgb(preset.nearDay[3], preset.nearNight[3], night)));
  ctx.fillStyle = nearGrad;
  ctx.fillRect(0, 620, stageW, Math.max(0, stageH - 620));

  // 近景透视暗纹向底部渐隐（消除 y = 620 横向硬折痕）
  _drawThemeNearFade(ctx, preset.id, cfg, sx, stageW, night, vpX, vpY);

  // 极克制的全局色温薄膜，统一该朝代空气色调
  if (bias.tintAlpha > 0.005) {
    ctx.fillStyle = rgbStr(bias.tint, bias.tintAlpha * 0.5);
    ctx.fillRect(0, 542, stageW, 82);
  }

  ctx.restore();
}

// ============================================================================
// 各主题第一段（y = 536..555）街沿有机咬合细节
// ============================================================================

function _drawThemeCurbDetails(ctx, presetId, scrollX, stageW, night, time) {
  // 严格对齐 STAGE_W (1280) 整周期的世界坐标步长，避免任何平铺接缝
  const cellStep = 40;
  const firstCell = Math.floor(scrollX / cellStep) - 1;
  const lastCell = Math.ceil((scrollX + stageW) / cellStep) + 1;

  ctx.save();

  if (presetId === 'stone-imperial') {
    // 盛唐/皇城青石御道：温润暖土树池碎晕 + 青苔咬合簇 + 细密步道石板缝 + 路牙倒角高光（按色/透明度分桶批处理）
    const dr = lerpChannel(136, 78, night);
    const dg = lerpChannel(104, 54, night);
    const db = lerpChannel(66, 36, night);
    const mr = lerpChannel(76, 36, night);
    const mg = lerpChannel(116, 62, night);
    const mb = lerpChannel(58, 40, night);
    const mossA = (0.30 + night * 0.10).toFixed(3);
    const goldA = (0.06 + night * 0.14).toFixed(3);
    const dirtBuckets = [[], [], [], []];
    const mossItems = [];
    const goldItems = [];

    for (let cell = firstCell; cell <= lastCell; cell++) {
      const baseX = cell * cellStep - scrollX;
      if (baseX + cellStep < -24 || baseX > stageW + 24) continue;
      const h1 = roadHash(cell, 1);
      const h2 = roadHash(cell, 2);
      const h3 = roadHash(cell, 3);
      const h4 = roadHash(cell, 4);

      dirtBuckets[Math.min(3, (h2 * 4) | 0)].push(baseX + h1 * cellStep, 541.5 + h2 * 4.5, 8 + h3 * 12, 2.4 + h4 * 2.6);

      if (h3 > 0.22) {
        const mRad = 2.6 + h2 * 3.6;
        mossItems.push(baseX + h4 * cellStep, 542.5 + h1 * 5.0, mRad * 1.45, mRad * 0.52);
      }

      if (h2 > 0.68) {
        goldItems.push(baseX + h1 * 30, 547 + h4 * 4, 4.5 + h3 * 5);
      }
    }

    const dirtAlphas = [0.26, 0.30, 0.34, 0.38];
    for (let bi = 0; bi < 4; bi++) {
      const arr = dirtBuckets[bi];
      if (!arr.length) continue;
      ctx.fillStyle = `rgba(${dr}, ${dg}, ${db}, ${dirtAlphas[bi].toFixed(3)})`;
      ctx.beginPath();
      for (let k = 0; k < arr.length; k += 4) {
        ctx.moveTo(arr[k] + arr[k + 2], arr[k + 1]);
        ctx.ellipse(arr[k], arr[k + 1], arr[k + 2], arr[k + 3], 0, 0, TWO_PI);
      }
      ctx.fill();
    }

    if (mossItems.length) {
      ctx.fillStyle = `rgba(${mr}, ${mg}, ${mb}, ${mossA})`;
      ctx.beginPath();
      for (let k = 0; k < mossItems.length; k += 4) {
        ctx.moveTo(mossItems[k] + mossItems[k + 2], mossItems[k + 1]);
        ctx.ellipse(mossItems[k], mossItems[k + 1], mossItems[k + 2], mossItems[k + 3], 0, 0, TWO_PI);
      }
      ctx.fill();
    }

    if (goldItems.length) {
      ctx.fillStyle = `rgba(255, 214, 138, ${goldA})`;
      ctx.beginPath();
      for (let k = 0; k < goldItems.length; k += 3) {
        ctx.moveTo(goldItems[k] + goldItems[k + 2], goldItems[k + 1]);
        ctx.ellipse(goldItems[k], goldItems[k + 1], goldItems[k + 2], 1.1, 0, 0, TWO_PI);
      }
      ctx.fill();
    }

    const walkStep = 64; // 1280 / 64 = 20 整周期
    const walkOff = -posMod(scrollX, walkStep);
    ctx.strokeStyle = `rgba(28, 22, 24, ${(0.22 + night * 0.08).toFixed(3)})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = walkOff; x < stageW + walkStep; x += walkStep) {
      if (x < -2 || x > stageW + 2) continue;
      ctx.moveTo(x, 542);
      ctx.lineTo(x, 551);
    }
    ctx.stroke();

    const firstCurb = Math.floor(scrollX / walkStep) - 1;
    const lastCurb = Math.ceil((scrollX + stageW) / walkStep) + 1;
    const curbHiBuckets = [[], [], []];
    const curbDarkRects = [];
    const curbMossBuckets = [[], []];
    for (let idx = firstCurb; idx <= lastCurb; idx++) {
      const cx = idx * walkStep - scrollX;
      if (cx + 56 < 0 || cx - 8 > stageW) continue;
      const ch1 = roadHash(idx, 11);
      const ch2 = roadHash(idx, 17);
      const ch3 = roadHash(idx, 23);
      curbHiBuckets[Math.min(2, (ch3 * 3) | 0)].push(cx + 5 + ch1 * 12, 549.6, 24 + ch2 * 24, 1.5);
      curbDarkRects.push(cx - 1.2, 549.5, 2.4, 5.8);
      curbMossBuckets[ch2 > 0.5 ? 1 : 0].push(cx - 2.4, 546.5 + ch1 * 2.2, 5.0 + ch3 * 3.8, 2.6);
    }

    const hiAlphas = [0.16, 0.19, 0.22];
    for (let bi = 0; bi < 3; bi++) {
      const arr = curbHiBuckets[bi];
      if (!arr.length) continue;
      ctx.fillStyle = `rgba(255, 232, 184, ${(0.15 + night * 0.12 + hiAlphas[bi]).toFixed(3)})`;
      ctx.beginPath();
      for (let k = 0; k < arr.length; k += 4) {
        ctx.rect(arr[k], arr[k + 1], arr[k + 2], arr[k + 3]);
      }
      ctx.fill();
    }

    if (curbDarkRects.length) {
      ctx.fillStyle = `rgba(18, 13, 18, ${(0.34 + night * 0.10).toFixed(3)})`;
      ctx.beginPath();
      for (let k = 0; k < curbDarkRects.length; k += 4) {
        ctx.rect(curbDarkRects[k], curbDarkRects[k + 1], curbDarkRects[k + 2], curbDarkRects[k + 3]);
      }
      ctx.fill();
    }

    const cmr = lerpChannel(72, 34, night);
    const cmg = lerpChannel(106, 56, night);
    const cmb = lerpChannel(54, 38, night);
    const cmAlphas = [0.285, 0.355];
    for (let bi = 0; bi < 2; bi++) {
      const arr = curbMossBuckets[bi];
      if (!arr.length) continue;
      ctx.fillStyle = `rgba(${cmr}, ${cmg}, ${cmb}, ${(cmAlphas[bi]).toFixed(3)})`;
      ctx.beginPath();
      for (let k = 0; k < arr.length; k += 4) {
        ctx.rect(arr[k], arr[k + 1], arr[k + 2], arr[k + 3]);
      }
      ctx.fill();
    }
  } else if (presetId === 'earth') {
    // 苍茫黄土古道：风化土坎 + 碎石砾 + 稀疏旱草簇（循环外算色 + 离屏剔除 + 批处理）
    const tuftStep = 40; // 1280 / 40 = 32 整周期
    const firstTuft = Math.floor(scrollX / tuftStep) - 1;
    const lastTuft = Math.ceil((scrollX + stageW) / tuftStep) + 1;
    const sr = lerpChannel(94, 42, night);
    const sg = lerpChannel(70, 30, night);
    const sb = lerpChannel(44, 22, night);
    const gr = lerpChannel(118, 66, night);
    const gg = lerpChannel(124, 68, night);
    const gb = lerpChannel(64, 38, night);
    const pr = lerpChannel(184, 102, night);
    const pg = lerpChannel(154, 80, night);
    const pb = lerpChannel(112, 56, night);
    const soilBuckets = [[], [], []];
    const pebbleBuckets = [[], []];
    const grassBuckets = [[], []];

    for (let cell = firstTuft; cell <= lastTuft; cell++) {
      const baseX = cell * tuftStep - scrollX;
      if (baseX + tuftStep < -24 || baseX > stageW + 24) continue;
      const h1 = roadHash(cell, 31);
      const h2 = roadHash(cell, 37);
      const h3 = roadHash(cell, 41);
      const h4 = roadHash(cell, 43);

      soilBuckets[Math.min(2, (h1 * 3) | 0)].push(baseX + h2 * tuftStep, 545 + h3 * 4.5, 10 + h4 * 12, 2.2 + h1 * 2.0);

      if (h3 > 0.34) {
        const gx = baseX + h1 * tuftStep;
        const gy = 549.5 + h2 * 2.2;
        const bladeCount = 3 + Math.floor(h4 * 3);
        const targetGrass = grassBuckets[h2 > 0.5 ? 1 : 0];
        for (let b = 0; b < bladeCount; b++) {
          const spread = (b - (bladeCount - 1) * 0.5) * 2.8;
          const bh = 5 + roadHash(cell, 50 + b) * 5.5;
          targetGrass.push(gx, gy, gx + spread * 0.6, gy - bh * 0.6, gx + spread, gy - bh);
        }
      }

      if (h2 > 0.42) {
        const rx = baseX + h4 * tuftStep;
        const ry = 551.5 + h1 * 2.5;
        const r = 1.4 + h3 * 2.2;
        pebbleBuckets[h1 > 0.5 ? 1 : 0].push(rx, ry, r * 1.2, r * 0.72);
      }
    }

    const soilAlphas = [0.27, 0.33, 0.39];
    for (let bi = 0; bi < 3; bi++) {
      const arr = soilBuckets[bi];
      if (!arr.length) continue;
      ctx.fillStyle = `rgba(${sr}, ${sg}, ${sb}, ${soilAlphas[bi].toFixed(3)})`;
      ctx.beginPath();
      for (let k = 0; k < arr.length; k += 4) {
        ctx.moveTo(arr[k] + arr[k + 2], arr[k + 1]);
        ctx.ellipse(arr[k], arr[k + 1], arr[k + 2], arr[k + 3], 0, 0, TWO_PI);
      }
      ctx.fill();
    }

    ctx.lineWidth = 1.25;
    const grassAlphas = [0.585, 0.71];
    for (let bi = 0; bi < 2; bi++) {
      const arr = grassBuckets[bi];
      if (!arr.length) continue;
      ctx.strokeStyle = `rgba(${gr}, ${gg}, ${gb}, ${grassAlphas[bi].toFixed(3)})`;
      ctx.beginPath();
      for (let k = 0; k < arr.length; k += 6) {
        ctx.moveTo(arr[k], arr[k + 1]);
        ctx.quadraticCurveTo(arr[k + 2], arr[k + 3], arr[k + 4], arr[k + 5]);
      }
      ctx.stroke();
    }

    const pebAlphas = [0.512, 0.638];
    for (let bi = 0; bi < 2; bi++) {
      const arr = pebbleBuckets[bi];
      if (!arr.length) continue;
      ctx.fillStyle = `rgba(${pr}, ${pg}, ${pb}, ${pebAlphas[bi].toFixed(3)})`;
      ctx.beginPath();
      for (let k = 0; k < arr.length; k += 4) {
        ctx.moveTo(arr[k] + arr[k + 2], arr[k + 1]);
        ctx.ellipse(arr[k], arr[k + 1], arr[k + 2], arr[k + 3], 0, 0, TWO_PI);
      }
      ctx.fill();
    }
  } else if (presetId === 'boardwalk-river') {
    // 江岸木栈与湿润青石：水岸石阶缝 + 湿润青苔 + 随时间轻晃的水际波纹（批处理合并）
    const stoneStep = 64; // 1280 / 64 = 20 整周期
    const firstStone = Math.floor(scrollX / stoneStep) - 1;
    const lastStone = Math.ceil((scrollX + stageW) / stoneStep) + 1;
    const mr = lerpChannel(54, 28, night);
    const mg = lerpChannel(104, 56, night);
    const mb = lerpChannel(78, 46, night);
    const wr = lerpChannel(198, 248, night);
    const wg = lerpChannel(222, 206, night);
    const wb = lerpChannel(214, 136, night);
    const mossEllipses = [];
    const seamRects = [];
    const waveEllipses = [];

    for (let cell = firstStone; cell <= lastStone; cell++) {
      const bx = cell * stoneStep - scrollX;
      if (bx + stoneStep < -24 || bx > stageW + 24) continue;
      const h1 = roadHash(cell, 61);
      const h2 = roadHash(cell, 67);
      const h3 = roadHash(cell, 71);

      if (h1 > 0.26) {
        mossEllipses.push(bx + h2 * stoneStep, 543.5 + h3 * 4.5, 7 + h1 * 10, 2.0 + h2 * 1.8);
      }
      seamRects.push(bx - 1.1, 542, 2.2, 12.5);
      const waveShift = Math.sin(time * 2.2 + cell * 0.9) * 3.5;
      waveEllipses.push(bx + stoneStep * 0.5 + waveShift, 547.5 + h1 * 2.5, 14 + h2 * 10);
    }

    if (mossEllipses.length) {
      ctx.fillStyle = `rgba(${mr}, ${mg}, ${mb}, ${(0.28 + night * 0.08).toFixed(3)})`;
      ctx.beginPath();
      for (let k = 0; k < mossEllipses.length; k += 4) {
        ctx.moveTo(mossEllipses[k] + mossEllipses[k + 2], mossEllipses[k + 1]);
        ctx.ellipse(mossEllipses[k], mossEllipses[k + 1], mossEllipses[k + 2], mossEllipses[k + 3], 0, 0, TWO_PI);
      }
      ctx.fill();
    }

    if (seamRects.length) {
      ctx.fillStyle = `rgba(18, 26, 28, ${(0.30 + night * 0.08).toFixed(3)})`;
      ctx.beginPath();
      for (let k = 0; k < seamRects.length; k += 4) {
        ctx.rect(seamRects[k], seamRects[k + 1], seamRects[k + 2], seamRects[k + 3]);
      }
      ctx.fill();
    }

    if (waveEllipses.length) {
      ctx.fillStyle = `rgba(${wr}, ${wg}, ${wb}, ${(0.12 + night * 0.14).toFixed(3)})`;
      ctx.beginPath();
      for (let k = 0; k < waveEllipses.length; k += 3) {
        ctx.moveTo(waveEllipses[k] + waveEllipses[k + 2], waveEllipses[k + 1]);
        ctx.ellipse(waveEllipses[k], waveEllipses[k + 1], waveEllipses[k + 2], 1.15, 0, 0, TWO_PI);
      }
      ctx.fill();
    }
  } else if (presetId === 'snow-cobble') {
    // 落雪寒石古道：严格按 STAGE_W 整周期连续起伏的蓬松雪檐 + 柔和冷青石缝（彻底消灭波点雪斑与非周期断层）
    const period = stageW;
    const scrollMod = posMod(scrollX, period);
    const sampleStep = 16; // 1280 / 16 = 80 整周期采样点
    const snowCycles = 8; // 1280 / 160 = 8 整周期起伏
    const kFreq = (Math.PI * 2 * snowCycles) / period;

    const evalSnowRidge = (sx) => (
      Math.sin(sx * kFreq + 0.6) * 1.35
      + Math.sin(sx * kFreq * 2 + 2.1) * 0.65
      + Math.cos(sx * kFreq * 3 - 0.8) * 0.35
    );

    // 1) 连续起伏积雪檐底部冷蓝影（无缝循环全宽）
    ctx.beginPath();
    ctx.moveTo(0, 553.5);
    for (let sx = 0; sx <= stageW; sx += sampleStep) {
      const worldX = sx + scrollMod;
      const topY = 547.6 + evalSnowRidge(worldX) * 0.85;
      ctx.lineTo(sx, topY + 2.2);
    }
    ctx.lineTo(stageW, 553.5);
    ctx.closePath();
    ctx.fillStyle = `rgba(136, 166, 202, ${(0.28 + night * 0.14).toFixed(3)})`;
    ctx.fill();

    // 2) 连续起伏蓬松雪檐主体（柔和垂直渐变，告别孤立波点椭圆）
    const snowCurbGrad = ctx.createLinearGradient(0, 545.5, 0, 553.2);
    snowCurbGrad.addColorStop(0, `rgba(232, 242, 254, ${(0.56 + (1 - night) * 0.20).toFixed(3)})`);
    snowCurbGrad.addColorStop(0.55, `rgba(206, 222, 242, ${(0.44 + (1 - night) * 0.16).toFixed(3)})`);
    snowCurbGrad.addColorStop(1, 'rgba(164, 188, 218, 0)');
    ctx.beginPath();
    ctx.moveTo(0, 553.2);
    for (let sx = 0; sx <= stageW; sx += sampleStep) {
      const worldX = sx + scrollMod;
      const topY = 547.4 + evalSnowRidge(worldX);
      ctx.lineTo(sx, topY);
    }
    ctx.lineTo(stageW, 553.2);
    ctx.closePath();
    ctx.fillStyle = snowCurbGrad;
    ctx.fill();

    // 3) 细密寒石路牙缝（64px 整周期对齐 STAGE_W，合并单次绘制）
    const snowCurbStep = 64;
    const firstSnowCurb = Math.floor(scrollX / snowCurbStep) - 1;
    const lastSnowCurb = Math.ceil((scrollX + stageW) / snowCurbStep) + 1;
    ctx.fillStyle = `rgba(24, 34, 48, ${(0.30 + night * 0.10).toFixed(3)})`;
    ctx.beginPath();
    for (let cell = firstSnowCurb; cell <= lastSnowCurb; cell++) {
      const bx = cell * snowCurbStep - scrollX;
      if (bx + 2 < 0 || bx - 2 > stageW) continue;
      ctx.rect(bx - 1.0, 549.8, 2.0, 5.2);
    }
    ctx.fill();
  } else if (presetId === 'modern-rail') {
    // 晚清民国铁轨/柏油石子路：规整老式花岗岩条石路牙 + 铸铁排水口/老砖缝（批处理合并）
    const curbBlockStep = 64; // 1280 / 64 = 20 整周期
    const firstBlock = Math.floor(scrollX / curbBlockStep) - 1;
    const lastBlock = Math.ceil((scrollX + stageW) / curbBlockStep) + 1;
    const seamRects = [];
    const hiBuckets = [[], []];
    const stainEllipses = [];

    for (let cell = firstBlock; cell <= lastBlock; cell++) {
      const bx = cell * curbBlockStep - scrollX;
      if (bx + curbBlockStep < -16 || bx > stageW + 16) continue;
      const h1 = roadHash(cell, 97);
      const h2 = roadHash(cell, 101);

      seamRects.push(bx - 1.3, 542.5, 2.6, 12.2);
      hiBuckets[h2 > 0.5 ? 1 : 0].push(bx + 4, 549.7, curbBlockStep - 10, 1.4);

      if (h1 > 0.62) {
        stainEllipses.push(bx + 18 + h2 * 28, 546.5, 6 + h1 * 6);
      }
    }

    if (seamRects.length) {
      ctx.fillStyle = `rgba(22, 22, 26, ${(0.36 + night * 0.08).toFixed(3)})`;
      ctx.beginPath();
      for (let k = 0; k < seamRects.length; k += 4) {
        ctx.rect(seamRects[k], seamRects[k + 1], seamRects[k + 2], seamRects[k + 3]);
      }
      ctx.fill();
    }

    const hiAlphas = [0.152, 0.178];
    for (let bi = 0; bi < 2; bi++) {
      const arr = hiBuckets[bi];
      if (!arr.length) continue;
      ctx.fillStyle = `rgba(244, 224, 186, ${(0.14 + night * 0.10 + hiAlphas[bi]).toFixed(3)})`;
      ctx.beginPath();
      for (let k = 0; k < arr.length; k += 4) {
        ctx.rect(arr[k], arr[k + 1], arr[k + 2], arr[k + 3]);
      }
      ctx.fill();
    }

    if (stainEllipses.length) {
      ctx.fillStyle = `rgba(24, 22, 26, ${(0.26 + night * 0.10).toFixed(3)})`;
      ctx.beginPath();
      for (let k = 0; k < stainEllipses.length; k += 3) {
        ctx.moveTo(stainEllipses[k] + stainEllipses[k + 2], stainEllipses[k + 1]);
        ctx.ellipse(stainEllipses[k], stainEllipses[k + 1], stainEllipses[k + 2], 1.8, 0, 0, TWO_PI);
      }
      ctx.fill();
    }
  }

  ctx.restore();
}

// ============================================================================
// 各主题第二段（y = 556..620）前景主角骑行车道核心肌理
// ============================================================================

function _drawThemeLaneSurface(ctx, presetId, cfg, scrollX, stageW, night, mood, time, vpX, vpY, laneRows) {
  ctx.save();

  if (presetId === 'stone-imperial') {
    // 1) 低机位透视工字错缝青石板（严格按 STAGE_W 整周期 128px 对齐，灭点放射纵缝 + 暖金倒角亮缘 + 横向透视砖阶）
    const slabStep = 128; // 1280 / 128 = 10 整周期
    const baseOff = -posMod(scrollX, slabStep);

    for (let r = 0; r < laneRows.length - 1; r++) {
      const y0 = laneRows[r];
      const y1 = laneRows[r + 1];
      const k0 = (y0 - vpY) / (556 - vpY);
      const k1 = (y1 - vpY) / (556 - vpY);
      const stagger = (r % 2) * (slabStep * 0.5);
      const depthRatio = r / (laneRows.length - 1);
      const lineAlpha = 0.11 + depthRatio * 0.09 + night * 0.04;

      ctx.strokeStyle = `rgba(26, 20, 24, ${lineAlpha.toFixed(3)})`;
      ctx.lineWidth = 1.05 + depthRatio * 0.45;
      ctx.beginPath();
      for (let bx = baseOff + stagger - slabStep; bx < stageW + slabStep * 1.5; bx += slabStep) {
        ctx.moveTo(vpX + (bx - vpX) * k0, y0);
        ctx.lineTo(vpX + (bx - vpX) * k1, y1);
      }
      ctx.stroke();

      // 青石倒角受光亮缘
      ctx.strokeStyle = `rgba(255, 228, 178, ${(0.045 + depthRatio * 0.045 + night * 0.035).toFixed(3)})`;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      for (let bx = baseOff + stagger - slabStep; bx < stageW + slabStep * 1.5; bx += slabStep) {
        ctx.moveTo(vpX + (bx - vpX) * k0 + 1.4, y0 + 0.5);
        ctx.lineTo(vpX + (bx - vpX) * k1 + 1.6, y1 - 0.5);
      }
      ctx.stroke();

      // 横向砖阶
      ctx.strokeStyle = `rgba(28, 22, 26, ${(lineAlpha * 0.88).toFixed(3)})`;
      ctx.lineWidth = 0.85 + depthRatio * 0.35;
      ctx.beginPath();
      ctx.moveTo(0, y1);
      ctx.lineTo(stageW, y1);
      ctx.stroke();
    }

    // 2) 暖橙灯火在青石御道上的流动倒影光斑（预烘焙径向 Sprite + 严格离屏剔除，零每帧 createRadialGradient）
    const glowFactor = Math.max(night, mood === 'dawn' ? 0.55 : 0);
    if (glowFactor > 0.15) {
      const glowSprite = getRoadGlowSprite('stone');
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const span = stageW + 180;
      for (let i = 0; i < 10; i++) {
        const rxRad = 64 + (i % 3) * 18;
        const bandY = 564 + (i % 4) * 11;
        const speedRatio = i % 2 === 0 ? 1.0 : 0.95;
        const rx = ((i * 163 - scrollX * speedRatio) % span + span) % span - 90;
        if (rx + rxRad <= 0 || rx - rxRad >= stageW) continue;
        const ryRad = 8 + (i % 3) * 2.5;
        const pulse = 0.88 + 0.12 * Math.sin(i * 1.9 + scrollX * 0.012 + time * 1.4);
        if (glowSprite) {
          ctx.globalAlpha = Math.min(1, 0.18 * glowFactor * pulse);
          ctx.drawImage(glowSprite, rx - rxRad, bandY - ryRad, rxRad * 2, ryRad * 2);
        } else {
          const g = ctx.createRadialGradient(rx, bandY, 2, rx, bandY, rxRad);
          g.addColorStop(0, `rgba(255, 194, 102, ${(0.18 * glowFactor * pulse).toFixed(3)})`);
          g.addColorStop(0.5, `rgba(238, 126, 52, ${(0.09 * glowFactor * pulse).toFixed(3)})`);
          g.addColorStop(1, 'rgba(220, 92, 34, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.ellipse(rx, bandY, rxRad, ryRad, 0, 0, TWO_PI);
          ctx.fill();
        }
      }
      ctx.restore();
    }
  } else if (presetId === 'earth') {
    // 1) 苍茫黄土双道透视车辙压痕（采用透视剪切局部坐标系 + 全宽平滑渐变，彻底消灭垂直切痕硬缝）
    const rutOffsets = EARTH_RUT_OFFSETS;
    const y0 = 556;
    const y1 = 620;
    const k0 = (y0 - vpY) / (556 - vpY);
    const k1 = (y1 - vpY) / (556 - vpY);
    const shearXBase = 1;
    const scaleY = k1 / k0;
    const localH = (y1 - y0) / scaleY;

    const drawPerspectiveRut = (baseCenter, halfTopW, stops) => {
      const topX = vpX + (baseCenter - vpX) * k0;
      const botX = vpX + (baseCenter - vpX) * k1;
      const shearX = (botX - topX) / (y1 - y0);
      ctx.save();
      ctx.translate(topX, y0);
      ctx.transform(shearXBase, 0, shearX, scaleY, 0, 0);
      const grad = ctx.createLinearGradient(-halfTopW, 0, halfTopW, 0);
      for (const [pos, col] of stops) {
        grad.addColorStop(pos, col);
      }
      ctx.fillStyle = grad;
      ctx.fillRect(-halfTopW, 0, halfTopW * 2, localH);
      ctx.restore();
    };

    for (let rIdx = 0; rIdx < rutOffsets.length; rIdx++) {
      const baseCenter = vpX + rutOffsets[rIdx];

      // 车辙深褐压实沟槽（两端严格归零，无缝融入黄土路面）
      drawPerspectiveRut(baseCenter, 28, [
        [0, 'rgba(66, 44, 24, 0)'],
        [0.24, `rgba(68, 46, 26, ${(0.20 + night * 0.08).toFixed(3)})`],
        [0.52, `rgba(52, 34, 18, ${(0.30 + night * 0.10).toFixed(3)})`],
        [0.78, `rgba(68, 46, 26, ${(0.16 + night * 0.06).toFixed(3)})`],
        [1, 'rgba(66, 44, 24, 0)'],
      ]);

      // 车辙右侧压实亮土棱受光带（独立柔和渐变，无断崖硬边）
      drawPerspectiveRut(baseCenter + 12, 22, [
        [0, 'rgba(216, 178, 122, 0)'],
        [0.45, `rgba(216, 178, 122, ${(0.13 + (1 - night) * 0.08).toFixed(3)})`],
        [1, 'rgba(216, 178, 122, 0)'],
      ]);
    }

    // 2) 随 scrollX 1.0x 滚动的细密土纹压痕与散落碎石颗粒（64px 整周期对齐 STAGE_W，批处理减少 draw call）
    const treadStep = 64; // 1280 / 64 = 20 整周期
    const firstTread = Math.floor(scrollX / treadStep) - 1;
    const lastTread = Math.ceil((scrollX + stageW) / treadStep) + 1;
    const treads = [];
    const pebBuckets = [[], []];
    const pbr = lerpChannel(186, 98, night);
    const pbg = lerpChannel(154, 76, night);
    const pbb = lerpChannel(108, 52, night);

    for (let cell = firstTread; cell <= lastTread; cell++) {
      const bx = cell * treadStep - scrollX;
      if (bx + treadStep < -40 || bx > stageW + 40) continue;
      const h1 = roadHash(cell, 121);
      const h2 = roadHash(cell, 127);
      const h3 = roadHash(cell, 131);

      // 车辙内横向压纹
      const ty = 564 + h1 * 48;
      const tk = (ty - vpY) / (556 - vpY);
      const rutIdx = Math.abs(cell) % 2 === 0 ? 0 : 1;
      const rx = vpX + (vpX + rutOffsets[rutIdx] - vpX) * tk;
      treads.push(rx - 10 * tk, ty, rx + 12 * tk, ty + 2.2);

      // 车道散落细碎石砾
      if (h2 > 0.35) {
        const px = vpX + (bx - vpX) * tk;
        const pr = (1.1 + h3 * 1.9) * tk;
        pebBuckets[h1 > 0.5 ? 1 : 0].push(px, ty, pr * 1.35, pr * 0.68);
      }
    }

    if (treads.length) {
      ctx.strokeStyle = `rgba(58, 38, 22, ${(0.18 + night * 0.06).toFixed(3)})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let k = 0; k < treads.length; k += 4) {
        ctx.moveTo(treads[k], treads[k + 1]);
        ctx.lineTo(treads[k + 2], treads[k + 3]);
      }
      ctx.stroke();
    }

    const pAlphas = [0.39, 0.49];
    for (let bi = 0; bi < 2; bi++) {
      const arr = pebBuckets[bi];
      if (!arr.length) continue;
      ctx.fillStyle = `rgba(${pbr}, ${pbg}, ${pbb}, ${pAlphas[bi].toFixed(3)})`;
      ctx.beginPath();
      for (let k = 0; k < arr.length; k += 4) {
        ctx.moveTo(arr[k] + arr[k + 2], arr[k + 1]);
        ctx.ellipse(arr[k], arr[k + 1], arr[k + 2], arr[k + 3], 0, 0, TWO_PI);
      }
      ctx.fill();
    }

    // 3) 扬尘暖阳漫射光斑（预烘焙径向 Sprite + 严格离屏剔除，零每帧 createRadialGradient）
    const dustGlowSprite = getRoadGlowSprite('earth');
    const dustStrength = 1 + night * 1.125; // 原逻辑 0.08 + night * 0.09 精确正比于 (0.08 + 0.04)
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const span = stageW + 220;
    for (let i = 0; i < 7; i++) {
      const rxRad = 78 + (i % 3) * 26;
      const dy = 566 + (i % 3) * 14;
      const speedRatio = i % 2 === 0 ? 1.0 : 0.92;
      const dx = ((i * 211 - scrollX * speedRatio - time * 14) % span + span) % span - 110;
      if (dx + rxRad <= 0 || dx - rxRad >= stageW) continue;
      const ryRad = 9 + (i % 2) * 4;
      if (dustGlowSprite) {
        ctx.globalAlpha = Math.min(1, dustStrength);
        ctx.drawImage(dustGlowSprite, dx - rxRad, dy - ryRad, rxRad * 2, ryRad * 2);
      } else {
        const g = ctx.createRadialGradient(dx, dy, 3, dx, dy, rxRad);
        g.addColorStop(0, `rgba(255, 206, 128, ${(0.08 + night * 0.09).toFixed(3)})`);
        g.addColorStop(0.55, `rgba(224, 152, 76, ${(0.04 + night * 0.05).toFixed(3)})`);
        g.addColorStop(1, 'rgba(200, 120, 50, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(dx, dy, rxRad, ryRad, 0, 0, TWO_PI);
        ctx.fill();
      }
    }
    ctx.restore();
  } else if (presetId === 'boardwalk-river') {
    // 1) 温润古渡湿润青石岸：大幅柔化透视纵缝（消除粗硬斜黑条），突出横向湿润青石肌理与细腻水光
    const plankStep = 64; // 1280 / 64 = 20 整周期
    const baseOff = -posMod(scrollX, plankStep);
    const sheenStep = 96; // 1280 / 96 整周期取样
    const sheenOff = -posMod(scrollX, sheenStep);
    const shr = lerpChannel(208, 250, night);
    const shg = lerpChannel(224, 214, night);
    const shb = lerpChannel(214, 158, night);

    for (let r = 0; r < laneRows.length - 1; r++) {
      const y0 = laneRows[r];
      const y1 = laneRows[r + 1];
      const k0 = (y0 - vpY) / (556 - vpY);
      const k1 = (y1 - vpY) / (556 - vpY);
      const stagger = (r % 2) * (plankStep * 0.5);
      const depthRatio = r / (laneRows.length - 1);

      // 横向湿润青石板光泽微带（先铺水润横向肌理，观感温润柔和）
      const bandMidY = (y0 + y1) * 0.52;
      const wetSheen = ctx.createLinearGradient(0, y0, 0, y1);
      const sheenA = (0.032 + depthRatio * 0.022 + night * 0.018).toFixed(3);
      wetSheen.addColorStop(0, 'rgba(210, 222, 212, 0)');
      wetSheen.addColorStop(0.52, `rgba(210, 222, 212, ${sheenA})`);
      wetSheen.addColorStop(1, 'rgba(210, 222, 212, 0)');
      ctx.fillStyle = wetSheen;
      ctx.fillRect(0, y0 + 1, stageW, Math.max(1, y1 - y0 - 2));

      // 横向温润石阶错缝（以横向分层为主导，削弱斜向切割感）
      ctx.strokeStyle = `rgba(28, 36, 38, ${(0.082 + depthRatio * 0.048 + night * 0.022).toFixed(3)})`;
      ctx.lineWidth = 0.78 + depthRatio * 0.28;
      ctx.beginPath();
      ctx.moveTo(0, y1);
      ctx.lineTo(stageW, y1);
      ctx.stroke();

      // 极克制柔和的透视纵缝（alpha 约减半并收细线宽，彻底告别斜向硬黑条）
      ctx.strokeStyle = `rgba(26, 36, 38, ${(0.052 + depthRatio * 0.036 + night * 0.018).toFixed(3)})`;
      ctx.lineWidth = 0.72 + depthRatio * 0.24;
      ctx.beginPath();
      for (let bx = baseOff + stagger - plankStep; bx < stageW + plankStep * 1.5; bx += plankStep) {
        ctx.moveTo(vpX + (bx - vpX) * k0, y0);
        ctx.lineTo(vpX + (bx - vpX) * k1, y1);
      }
      ctx.stroke();

      // 温润青石微润受光边缘
      ctx.strokeStyle = `rgba(218, 228, 218, ${(0.026 + depthRatio * 0.022 + night * 0.016).toFixed(3)})`;
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      for (let bx = baseOff + stagger - plankStep; bx < stageW + plankStep * 1.5; bx += plankStep) {
        ctx.moveTo(vpX + (bx - vpX) * k0 + 1.2, y0 + 0.5);
        ctx.lineTo(vpX + (bx - vpX) * k1 + 1.4, y1 - 0.5);
      }
      ctx.stroke();

      // 横向石板细微湿润水痕反光（确定性世界坐标，零闪烁）
      ctx.strokeStyle = `rgba(${shr}, ${shg}, ${shb}, ${(0.048 + depthRatio * 0.036 + night * 0.032).toFixed(3)})`;
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      for (let sx = sheenOff + (r % 2) * 32 - sheenStep; sx < stageW + sheenStep; sx += sheenStep) {
        const px0 = vpX + (sx - vpX) * k0;
        const px1 = vpX + (sx + 34 - vpX) * k0;
        if (px1 < 0 || px0 > stageW) continue;
        ctx.moveTo(px0, bandMidY);
        ctx.lineTo(px1, bandMidY + 0.3);
      }
      ctx.stroke();
    }

    // 2) 自然错落的水岸细波纹与暖黄灯火微反光（按 alpha 分桶批处理 + 预烘焙光晕 + 离屏剔除）
    const rippleStep = 64;
    const firstRipple = Math.floor(scrollX / rippleStep) - 1;
    const lastRipple = Math.ceil((scrollX + stageW) / rippleStep) + 1;
    const rwr = lerpChannel(196, 255, night);
    const rwg = lerpChannel(220, 210, night);
    const rwb = lerpChannel(210, 140, night);
    const rippleBuckets = [[], [], [], []];

    ctx.save();
    ctx.lineCap = 'round';
    for (let cell = firstRipple; cell <= lastRipple; cell++) {
      const x = cell * rippleStep - scrollX;
      if (x + 64 < -8 || x - 8 > stageW) continue;
      const h1 = roadHash(cell, 203);
      const h2 = roadHash(cell, 211);
      const wave = Math.sin(time * 2.1 + cell * 1.1) * 3.2;
      const wy = 594 + h1 * 18;
      const len = 28 + h2 * 26;
      rippleBuckets[Math.min(3, (h2 * 4) | 0)].push(x + wave, wy, x + len * 0.5 + wave, wy - 1.1, x + len + wave, wy + 0.3);
    }

    ctx.lineWidth = 1.05;
    const ripOffsets = [0.015, 0.035, 0.055, 0.075];
    for (let bi = 0; bi < 4; bi++) {
      const arr = rippleBuckets[bi];
      if (!arr.length) continue;
      ctx.strokeStyle = `rgba(${rwr}, ${rwg}, ${rwb}, ${(0.09 + ripOffsets[bi] + night * 0.12).toFixed(3)})`;
      ctx.beginPath();
      for (let k = 0; k < arr.length; k += 6) {
        ctx.moveTo(arr[k], arr[k + 1]);
        ctx.quadraticCurveTo(arr[k + 2], arr[k + 3], arr[k + 4], arr[k + 5]);
      }
      ctx.stroke();
    }

    // 温润暖灯水岸倒影光晕（预烘焙径向 Sprite + 严格离屏剔除，零每帧 createRadialGradient）
    const riverGlowSprite = getRoadGlowSprite('river');
    const lampReflectAlpha = 0.085 + night * 0.15;
    ctx.globalCompositeOperation = 'lighter';
    const span = stageW + 180;
    for (let i = 0; i < 9; i++) {
      const rw = 46 + (i % 3) * 18;
      const rx = posMod(i * 173 - scrollX * 0.96, span) - 90;
      if (rx + rw <= 0 || rx - rw >= stageW) continue;
      const ry = 562 + (i % 5) * 10;
      const shimmer = 0.82 + 0.18 * Math.sin(time * 2.8 + i * 1.4);
      const rh = 3.0 + (i % 2) * 1.6;
      if (riverGlowSprite) {
        ctx.globalAlpha = Math.min(1, lampReflectAlpha * shimmer);
        ctx.drawImage(riverGlowSprite, rx - rw, ry - rh, rw * 2, rh * 2);
      } else {
        const g = ctx.createRadialGradient(rx, ry, 1, rx, ry, rw);
        g.addColorStop(0, `rgba(255, 212, 132, ${(lampReflectAlpha * shimmer).toFixed(3)})`);
        g.addColorStop(0.55, `rgba(238, 160, 82, ${(lampReflectAlpha * 0.42 * shimmer).toFixed(3)})`);
        g.addColorStop(1, 'rgba(210, 120, 48, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(rx, ry, rw, rh, 0, 0, TWO_PI);
        ctx.fill();
      }
    }
    ctx.restore();
  } else if (presetId === 'snow-cobble') {
    // 1) 冷青寒石透视工字错缝路面（128px 整周期对齐 STAGE_W）
    const slabStep = 128; // 1280 / 128 = 10 整周期
    const baseOff = -posMod(scrollX, slabStep);

    for (let r = 0; r < laneRows.length - 1; r++) {
      const y0 = laneRows[r];
      const y1 = laneRows[r + 1];
      const k0 = (y0 - vpY) / (556 - vpY);
      const k1 = (y1 - vpY) / (556 - vpY);
      const stagger = (r % 2) * (slabStep * 0.5);
      const depthRatio = r / (laneRows.length - 1);
      const lineAlpha = 0.13 + depthRatio * 0.09 + night * 0.05;

      ctx.strokeStyle = `rgba(24, 34, 48, ${lineAlpha.toFixed(3)})`;
      ctx.lineWidth = 1.05 + depthRatio * 0.45;
      ctx.beginPath();
      for (let bx = baseOff + stagger - slabStep; bx < stageW + slabStep * 1.5; bx += slabStep) {
        ctx.moveTo(vpX + (bx - vpX) * k0, y0);
        ctx.lineTo(vpX + (bx - vpX) * k1, y1);
      }
      ctx.stroke();

      // 寒石霜雪受光亮棱
      ctx.strokeStyle = `rgba(218, 234, 255, ${(0.07 + depthRatio * 0.06 + night * 0.04).toFixed(3)})`;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      for (let bx = baseOff + stagger - slabStep; bx < stageW + slabStep * 1.5; bx += slabStep) {
        ctx.moveTo(vpX + (bx - vpX) * k0 + 1.4, y0 + 0.5);
        ctx.lineTo(vpX + (bx - vpX) * k1 + 1.5, y1 - 0.5);
      }
      ctx.stroke();

      ctx.strokeStyle = `rgba(26, 36, 52, ${(lineAlpha * 0.86).toFixed(3)})`;
      ctx.lineWidth = 0.85 + depthRatio * 0.35;
      ctx.beginPath();
      ctx.moveTo(0, y1);
      ctx.lineTo(stageW, y1);
      ctx.stroke();
    }

    // 2) 严格按 STAGE_W 整周期连续起伏的薄霜残雪带（彻底消灭孤立实心波点雪斑与非周期接缝）
    const period = stageW;
    const scrollMod = posMod(scrollX, period);
    const sampleStep = 32; // 1280 / 32 = 40 整周期采样点
    const kFreq = (Math.PI * 2 * 6) / period;

    const drawContinuousFrostRibbon = (baseTop, thickness, waveAmp, phaseOff, topAlpha, midAlpha) => {
      const grad = ctx.createLinearGradient(0, baseTop - waveAmp, 0, baseTop + thickness + waveAmp);
      grad.addColorStop(0, 'rgba(210, 228, 248, 0)');
      grad.addColorStop(0.35, `rgba(210, 228, 248, ${topAlpha.toFixed(3)})`);
      grad.addColorStop(0.62, `rgba(226, 238, 252, ${midAlpha.toFixed(3)})`);
      grad.addColorStop(1, 'rgba(180, 204, 232, 0)');

      ctx.beginPath();
      ctx.moveTo(0, baseTop + thickness);
      for (let sx = 0; sx <= stageW; sx += sampleStep) {
        const wx = sx + scrollMod;
        const y = baseTop + Math.sin(wx * kFreq + phaseOff) * waveAmp + Math.sin(wx * kFreq * 2 - phaseOff * 0.7) * (waveAmp * 0.45);
        ctx.lineTo(sx, y);
      }
      ctx.lineTo(stageW, baseTop + thickness);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();
    };

    const frostBoost = 1 - night * 0.35;
    // 路牙下沿连续薄雪带
    drawContinuousFrostRibbon(556.5, 11, 1.4, 0.5, 0.16 * frostBoost, 0.22 * frostBoost);
    // 近景路缘连续薄霜积雪带
    drawContinuousFrostRibbon(604.0, 15, 2.0, 2.3, 0.14 * frostBoost, 0.20 * frostBoost);

    // 3) 冷月冰面微反光 + 乱世/寒夜远处零星孤灯暖橘对比反光（预烘焙 Sprite + 离屏剔除）
    const iceSprite = getRoadGlowSprite('snow-ice');
    const emberSprite = getRoadGlowSprite('snow-ember');
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const span = stageW + 180;
    for (let i = 0; i < 8; i++) {
      const isEmber = mood === 'turbulent' && i % 3 === 0 && night > 0.25;
      const rw = isEmber ? 48 : 66;
      const rx = ((i * 187 - scrollX * 0.98) % span + span) % span - 90;
      if (rx + rw <= 0 || rx - rw >= stageW) continue;
      const ry = 564 + (i % 4) * 12;
      const pulse = 0.88 + 0.12 * Math.sin(time * 2.1 + i * 1.7);
      const rh = isEmber ? 5.5 : 8;
      const sp = isEmber ? emberSprite : iceSprite;
      const effA = isEmber ? (0.14 * night * pulse) : (0.12 + night * 0.12 * pulse);
      if (sp) {
        ctx.globalAlpha = Math.min(1, effA);
        ctx.drawImage(sp, rx - rw, ry - rh, rw * 2, rh * 2);
      } else {
        const g = ctx.createRadialGradient(rx, ry, 1, rx, ry, rw);
        if (isEmber) {
          g.addColorStop(0, `rgba(255, 166, 86, ${(0.14 * night * pulse).toFixed(3)})`);
          g.addColorStop(1, 'rgba(220, 96, 40, 0)');
        } else {
          g.addColorStop(0, `rgba(196, 222, 252, ${(0.12 + night * 0.12 * pulse).toFixed(3)})`);
          g.addColorStop(1, 'rgba(130, 168, 214, 0)');
        }
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(rx, ry, rw, rh, 0, 0, TWO_PI);
        ctx.fill();
      }
    }
    ctx.restore();
  } else if (presetId === 'modern-rail') {
    // 1) 支持双模式：cfg.rails === true 绘制真实双排钢轨+深褐防腐枕木+压实碎石道床；默认绘制更克制的近代微湿石子马路
    const showRails = cfg.rails === true || cfg.rails === 'rail' || cfg.rails === 'tram';

    if (showRails) {
      // (a) 压实碎石道床（y = 556..592，上下柔和消融入路面，无生硬横切线）
      const bedR0 = lerpChannel(78, 36, night);
      const bedG0 = lerpChannel(72, 34, night);
      const bedB0 = lerpChannel(68, 38, night);
      const bedR1 = lerpChannel(74, 34, night);
      const bedG1 = lerpChannel(68, 32, night);
      const bedB1 = lerpChannel(64, 36, night);
      const bedR2 = lerpChannel(64, 30, night);
      const bedG2 = lerpChannel(58, 28, night);
      const bedB2 = lerpChannel(56, 34, night);
      const bedGrad = ctx.createLinearGradient(0, 556, 0, 592);
      bedGrad.addColorStop(0, `rgba(${bedR0}, ${bedG0}, ${bedB0}, 0)`);
      bedGrad.addColorStop(0.16, `rgba(${bedR1}, ${bedG1}, ${bedB1}, 0.72)`);
      bedGrad.addColorStop(0.50, `rgba(${bedR2}, ${bedG2}, ${bedB2}, 0.84)`);
      bedGrad.addColorStop(0.84, `rgba(${bedR1}, ${bedG1}, ${bedB1}, 0.66)`);
      bedGrad.addColorStop(1, `rgba(${bedR0}, ${bedG0}, ${bedB0}, 0)`);
      ctx.fillStyle = bedGrad;
      ctx.fillRect(0, 556, stageW, 36);

      // (b) 道床细密碎石道碴（40px 整周期对齐 STAGE_W，循环外算色 + 2 组批处理替代 128 次独立绘制）
      const ballastStep = 40; // 1280 / 40 = 32 整周期
      const firstBallast = Math.floor(scrollX / ballastStep) - 1;
      const lastBallast = Math.ceil((scrollX + stageW) / ballastStep) + 1;
      const lsr = lerpChannel(152, 82, night);
      const lsg = lerpChannel(146, 80, night);
      const lsb = lerpChannel(140, 84, night);
      const dsr = lerpChannel(42, 20, night);
      const dsg = lerpChannel(38, 20, night);
      const dsb = lerpChannel(38, 24, night);
      const lightBallast = [];
      const darkBallast = [];

      for (let cell = firstBallast; cell <= lastBallast; cell++) {
        const bx = cell * ballastStep - scrollX;
        if (bx + ballastStep < -8 || bx > stageW + 8) continue;
        for (let k = 0; k < 4; k++) {
          const h1 = roadHash(cell, 223 + k * 5);
          const h2 = roadHash(cell, 229 + k * 7);
          const h3 = roadHash(cell, 233 + k * 11);
          const gx = bx + (k + h1) * (ballastStep * 0.25);
          const gy = 559 + h2 * 30;
          const target = h3 > 0.48 ? lightBallast : darkBallast;
          target.push(gx, gy, 2.4 + h3 * 2.2, 1.3 + h1 * 0.9);
        }
      }

      if (darkBallast.length) {
        ctx.fillStyle = `rgba(${dsr}, ${dsg}, ${dsb}, 0.34)`;
        ctx.beginPath();
        for (let k = 0; k < darkBallast.length; k += 4) {
          ctx.rect(darkBallast[k], darkBallast[k + 1], darkBallast[k + 2], darkBallast[k + 3]);
        }
        ctx.fill();
      }
      if (lightBallast.length) {
        ctx.fillStyle = `rgba(${lsr}, ${lsg}, ${lsb}, 0.28)`;
        ctx.beginPath();
        for (let k = 0; k < lightBallast.length; k += 4) {
          ctx.rect(lightBallast[k], lightBallast[k + 1], lightBallast[k + 2], lightBallast[k + 3]);
        }
        ctx.fill();
      }

      // (c) 规整深褐防腐木枕（循环外复用唯一垂直渐变 + 批处理合并全部枕木，35 个渐变降为 1 个！）
      const tieStep = 40;
      const tieOff = -posMod(scrollX, tieStep);
      const tieTop = 560;
      const tieBot = 588;
      const tieBodyTop = lerpChannel(74, 34, night);
      const tieBodyMid = lerpChannel(56, 26, night);
      const tieBodyBot = lerpChannel(38, 18, night);
      const tieGrad = ctx.createLinearGradient(0, tieTop, 0, tieBot);
      tieGrad.addColorStop(0, `rgba(${tieBodyTop}, ${Math.round(tieBodyTop * 0.72)}, ${Math.round(tieBodyTop * 0.54)}, 0.88)`);
      tieGrad.addColorStop(0.55, `rgba(${tieBodyMid}, ${Math.round(tieBodyMid * 0.70)}, ${Math.round(tieBodyMid * 0.54)}, 0.90)`);
      tieGrad.addColorStop(1, `rgba(${tieBodyBot}, ${Math.round(tieBodyBot * 0.68)}, ${Math.round(tieBodyBot * 0.56)}, 0.86)`);

      const tieXs = [];
      for (let bx = tieOff - tieStep; bx < stageW + tieStep * 1.5; bx += tieStep) {
        if (bx + 20 < 0 || bx - 20 > stageW) continue;
        tieXs.push(bx);
      }

      if (tieXs.length) {
        // 枕木底部接触暗影（单次批处理）
        ctx.fillStyle = `rgba(14, 12, 16, ${(0.34 + night * 0.10).toFixed(3)})`;
        ctx.beginPath();
        for (let ti = 0; ti < tieXs.length; ti++) {
          const bx = tieXs[ti];
          const xL = bx - 7.5;
          ctx.moveTo(xL + 1, tieTop + 2);
          ctx.lineTo(xL + 16, tieTop + 2);
          ctx.lineTo(bx + 11.25, tieBot + 2);
          ctx.lineTo(bx - 11.25, tieBot + 2);
          ctx.closePath();
        }
        ctx.fill();

        // 防腐深褐木枕本体（共享 1 个 tieGrad，单次批处理）
        ctx.fillStyle = tieGrad;
        ctx.beginPath();
        for (let ti = 0; ti < tieXs.length; ti++) {
          const bx = tieXs[ti];
          const xL = bx - 7.5;
          ctx.moveTo(xL, tieTop);
          ctx.lineTo(xL + 15, tieTop);
          ctx.lineTo(bx + 9.25, tieBot);
          ctx.lineTo(bx - 9.25, tieBot);
          ctx.closePath();
        }
        ctx.fill();

        // 枕木顶面细微木纹受光亮边（单次批处理）
        ctx.fillStyle = `rgba(${lerpChannel(132, 68, night)}, ${lerpChannel(104, 54, night)}, ${lerpChannel(76, 42, night)}, ${(0.24 + night * 0.06).toFixed(3)})`;
        ctx.beginPath();
        for (let ti = 0; ti < tieXs.length; ti++) {
          ctx.rect(tieXs[ti] - 6.0, tieTop + 0.8, 12, 1.4);
        }
        ctx.fill();

        // 双轨下方铁垫板扣件暗影（单次批处理）
        ctx.fillStyle = `rgba(22, 20, 24, ${(0.46 + night * 0.08).toFixed(3)})`;
        ctx.beginPath();
        for (let ti = 0; ti < tieXs.length; ti++) {
          const bx = tieXs[ti];
          ctx.rect(bx - 6.5, 565.5, 13, 3.2);
          ctx.rect(bx - 7.5, 579.5, 15, 3.4);
        }
        ctx.fill();
      }

      // (d) 双道冷银灰金属钢轨（y = 567 与 y = 581，稳稳承托 21 蒸汽机车、22 有轨电车与单车车轮）
      const railYs = RAIL_YS;
      for (let rIdx = 0; rIdx < railYs.length; rIdx++) {
        const ry = railYs[rIdx];
        const isNearRail = rIdx === 1;
        const railH = isNearRail ? 3.4 : 2.8;

        // 钢轨底影
        ctx.fillStyle = `rgba(16, 18, 24, ${(0.62 + night * 0.12).toFixed(3)})`;
        ctx.fillRect(0, ry - railH * 0.5 + 0.8, stageW, railH + 1.0);

        // 冷灰钢轨轨腰
        const webGrad = ctx.createLinearGradient(0, ry - railH * 0.5, 0, ry + railH * 0.5);
        webGrad.addColorStop(0, `rgba(${lerpChannel(178, 128, night)}, ${lerpChannel(188, 138, night)}, ${lerpChannel(202, 154, night)}, 0.92)`);
        webGrad.addColorStop(0.52, `rgba(${lerpChannel(96, 62, night)}, ${lerpChannel(104, 68, night)}, ${lerpChannel(116, 78, night)}, 0.92)`);
        webGrad.addColorStop(1, `rgba(${lerpChannel(48, 28, night)}, ${lerpChannel(52, 32, night)}, ${lerpChannel(60, 38, night)}, 0.90)`);
        ctx.fillStyle = webGrad;
        ctx.fillRect(0, ry - railH * 0.5, stageW, railH);

        // 钢轨顶面冷银灰金属亮反光线
        const topHighlight = ctx.createLinearGradient(0, ry - railH * 0.5, 0, ry - railH * 0.5 + 1.25);
        topHighlight.addColorStop(0, `rgba(236, 244, 254, ${(0.76 - night * 0.10).toFixed(3)})`);
        topHighlight.addColorStop(1, `rgba(184, 198, 214, ${(0.44 - night * 0.08).toFixed(3)})`);
        ctx.fillStyle = topHighlight;
        ctx.fillRect(0, ry - railH * 0.5, stageW, 1.15);

        // 鱼尾板接缝节律（160px 整周期对齐 1280，随 scrollX 1.0x 同步，合并单次绘制）
        const jointStep = 160;
        const jointOff = -posMod(scrollX, jointStep);
        ctx.fillStyle = `rgba(26, 28, 34, ${(0.50 + night * 0.10).toFixed(3)})`;
        ctx.beginPath();
        for (let jx = jointOff; jx < stageW + jointStep; jx += jointStep) {
          if (jx + 2 < 0 || jx - 2 > stageW) continue;
          ctx.rect(jx - 1.2, ry - railH * 0.5, 2.4, railH);
        }
        ctx.fill();
      }
    } else {
      // 默认近代石子/老式城市马路（如 23 站五四街头）：克制细密微湿石子肌理 + 极淡道路标线
      const dashStep = 80; // 1280 / 80 = 16 整周期
      const dashOff = -posMod(scrollX, dashStep);
      ctx.strokeStyle = `rgba(232, 220, 192, ${(0.16 - night * 0.04).toFixed(3)})`;
      ctx.lineWidth = 1.8;
      ctx.setLineDash([26, 38]);
      ctx.beginPath();
      for (let x = dashOff - dashStep; x < stageW + dashStep; x += dashStep) {
        ctx.moveTo(x, 586);
        ctx.lineTo(x + dashStep, 586);
      }
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // 2) 微湿石子路颗粒（64px 整周期对齐 STAGE_W，批处理合并单次绘制）
    const gritStep = 64; // 1280 / 64 = 20 整周期
    const firstGrit = Math.floor(scrollX / gritStep) - 1;
    const lastGrit = Math.ceil((scrollX + stageW) / gritStep) + 1;
    const gritBuckets = [[], []];
    for (let cell = firstGrit; cell <= lastGrit; cell++) {
      const bx = cell * gritStep - scrollX;
      if (bx + gritStep < -24 || bx > stageW + 24) continue;
      const h1 = roadHash(cell, 181);
      const h2 = roadHash(cell, 191);
      const gy = 594 + h2 * 22;
      const gk = (gy - vpY) / (556 - vpY);
      gritBuckets[h1 > 0.5 ? 1 : 0].push(vpX + (bx - vpX) * gk, gy, 2.0 * gk, 1.0 * gk);
    }
    const gritAlphas = [0.092, 0.138];
    for (let bi = 0; bi < 2; bi++) {
      const arr = gritBuckets[bi];
      if (!arr.length) continue;
      ctx.fillStyle = `rgba(182, 178, 174, ${gritAlphas[bi].toFixed(3)})`;
      ctx.beginPath();
      for (let k = 0; k < arr.length; k += 4) {
        ctx.rect(arr[k], arr[k + 1], arr[k + 2], arr[k + 3]);
      }
      ctx.fill();
    }

    // 3) 暖黄钨丝路灯 / 石库门灯火在钢轨与微湿路面上的拉长倒影光斑（预烘焙 Sprite + 严格离屏剔除）
    const railGlowSprite = getRoadGlowSprite('rail');
    const lampStrength = 0.10 + night * 0.18;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const span = stageW + 200;
    for (let i = 0; i < 8; i++) {
      const rw = 58 + (i % 3) * 20;
      const lx = posMod(i * 197 - scrollX * 0.98, span) - 100;
      if (lx + rw <= 0 || lx - rw >= stageW) continue;
      const ly = 566 + (i % 4) * 11;
      const pulse = 0.88 + 0.12 * Math.sin(time * 2.8 + i * 1.6);
      const rh = 7.0 + (i % 2) * 2.2;
      if (railGlowSprite) {
        ctx.globalAlpha = Math.min(1, lampStrength * pulse);
        ctx.drawImage(railGlowSprite, lx - rw, ly - rh, rw * 2, rh * 2);
      } else {
        const g = ctx.createRadialGradient(lx, ly, 2, lx, ly, rw);
        g.addColorStop(0, `rgba(255, 206, 112, ${(lampStrength * pulse).toFixed(3)})`);
        g.addColorStop(0.52, `rgba(232, 142, 58, ${(lampStrength * 0.45 * pulse).toFixed(3)})`);
        g.addColorStop(1, 'rgba(200, 96, 36, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(lx, ly, rw, rh, 0, 0, TWO_PI);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  ctx.restore();
}

// ============================================================================
// 各主题第三段（y = 620..720）近景暗调透视暗纹渐隐
// ============================================================================

function _drawThemeNearFade(ctx, presetId, cfg, scrollX, stageW, night, vpX, vpY) {
  const kNear0 = (620 - vpY) / (556 - vpY);
  const kNear1 = (672 - vpY) / (556 - vpY);

  ctx.save();

  if (presetId === 'earth') {
    const nearRutGrad = ctx.createLinearGradient(0, 620, 0, 678);
    nearRutGrad.addColorStop(0, `rgba(54, 34, 18, ${(0.18 + night * 0.06).toFixed(3)})`);
    nearRutGrad.addColorStop(1, 'rgba(54, 34, 18, 0)');
    ctx.strokeStyle = nearRutGrad;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    for (const off of [-148, 128]) {
      ctx.moveTo(vpX + off * kNear0, 620);
      ctx.lineTo(vpX + off * kNear1, 678);
    }
    ctx.stroke();
  } else if (presetId === 'modern-rail' && (cfg?.rails === true || cfg?.rails === 'rail' || cfg?.rails === 'tram')) {
    const nearTieGrad = ctx.createLinearGradient(0, 620, 0, 676);
    nearTieGrad.addColorStop(0, `rgba(18, 18, 22, ${(0.16 + night * 0.05).toFixed(3)})`);
    nearTieGrad.addColorStop(1, 'rgba(18, 18, 22, 0)');
    ctx.strokeStyle = nearTieGrad;
    ctx.lineWidth = 2.0;
    const tieStep = 40; // 与车道枕木严格同周期对齐 STAGE_W
    const tieOff = -posMod(scrollX, tieStep);
    ctx.beginPath();
    for (let bx = tieOff - tieStep; bx < stageW + tieStep * 2; bx += tieStep) {
      ctx.moveTo(vpX + (bx - vpX) * kNear0, 620);
      ctx.lineTo(vpX + (bx - vpX) * kNear1, 676);
    }
    ctx.stroke();
  } else {
    const seamColor = presetId === 'snow-cobble'
      ? `rgba(22, 30, 44, ${(0.13 + night * 0.05).toFixed(3)})`
      : presetId === 'boardwalk-river'
        ? `rgba(18, 26, 28, ${(0.075 + night * 0.03).toFixed(3)})`
        : `rgba(26, 20, 24, ${(0.12 + night * 0.04).toFixed(3)})`;
    const nearSeamGrad = ctx.createLinearGradient(0, 620, 0, 672);
    nearSeamGrad.addColorStop(0, seamColor);
    nearSeamGrad.addColorStop(1, 'rgba(20, 18, 22, 0)');
    ctx.strokeStyle = nearSeamGrad;
    ctx.lineWidth = presetId === 'boardwalk-river' ? 1.0 : 1.4;
    const slabStep = presetId === 'boardwalk-river' ? 64 : 128; // 与车道石板/木栈严格同周期对齐 STAGE_W
    const baseOff = -posMod(scrollX, slabStep);
    ctx.beginPath();
    for (let bx = baseOff - slabStep; bx < stageW + slabStep * 2; bx += slabStep) {
      ctx.moveTo(vpX + (bx - vpX) * kNear0, 620);
      ctx.lineTo(vpX + (bx - vpX) * kNear1, 672);
    }
    ctx.stroke();
  }

  ctx.restore();
}

// ============================================================================
// 通用声明式氛围层（供 scene.json 的 atmosphereExtras 直接复用）
// 支持 6 套预设：'dust' 沙尘 / 'petals' 花瓣 / 'snow' 飞雪 / 'sparks' 火星 / 'leaves' 红枫落叶 / 'mist' 江南晨雾
// 支持传入单个字符串、配置对象 { preset, alpha, density, ... } 或数组组合
// ============================================================================

export function drawThemedAtmosphere(ctx, kit = {}, preset = 'dust') {
  if (!ctx || !preset) return;
  if (Array.isArray(preset)) {
    for (let i = 0; i < preset.length; i++) {
      drawThemedAtmosphere(ctx, kit, preset[i]);
    }
    return;
  }

  const cfg = typeof preset === 'string'
    ? { preset: preset.trim().toLowerCase() }
    : {
      ...preset,
      preset: String(preset.preset || preset.type || 'dust').trim().toLowerCase(),
    };

  const stageW = kit?.STAGE_W || STAGE_W;
  const stageH = kit?.STAGE_H || STAGE_H;
  const groundY = kit?.GROUND_Y || GROUND_Y;
  const time = Number.isFinite(kit?.time) ? kit.time : 0;
  const scrollX = Number.isFinite(kit?.scrollX) ? kit.scrollX : 0;
  const param = Number.isFinite(kit?.param) ? kit.param : 0.5;

  if (typeof cfg.minParam === 'number' && param < cfg.minParam) return;
  let strength = (typeof cfg.alpha === 'number' && Number.isFinite(cfg.alpha)) ? cfg.alpha : 1;
  if (typeof cfg.minParam === 'number') {
    strength *= clamp01((param - cfg.minParam) / 0.25);
  }
  if (typeof cfg.maxParam === 'number') {
    strength *= clamp01((cfg.maxParam - param) / 0.25);
  }
  if (strength <= 0.005) return;

  const density = (typeof cfg.density === 'number' && cfg.density > 0) ? cfg.density : 1;
  const speedScale = (typeof cfg.speed === 'number' && cfg.speed > 0) ? cfg.speed : 1;

  ctx.save();
  switch (cfg.preset) {
    case 'dust':
      _drawDustAtmosphere(ctx, { stageW, stageH, groundY, time, scrollX, strength, density, speedScale });
      break;
    case 'petals':
      _drawPetalsAtmosphere(ctx, { stageW, stageH, groundY, time, scrollX, strength, density, speedScale });
      break;
    case 'snow':
      _drawSnowAtmosphere(ctx, { stageW, stageH, groundY, time, scrollX, strength, density, speedScale });
      break;
    case 'sparks':
      _drawSparksAtmosphere(ctx, { stageW, stageH, groundY, time, scrollX, strength, density, speedScale });
      break;
    case 'leaves':
      _drawLeavesAtmosphere(ctx, { stageW, stageH, groundY, time, scrollX, strength, density, speedScale });
      break;
    case 'mist':
      _drawMistAtmosphere(ctx, { stageW, stageH, groundY, time, scrollX, strength, density, speedScale });
      break;
    default:
      break;
  }
  ctx.restore();
}

function _drawDustAtmosphere(ctx, { stageW, stageH, groundY, time, scrollX, strength, density, speedScale }) {
  const count = Math.max(12, Math.round(26 * density));
  const spanX = stageW + 180;

  ctx.save();
  // 1. 轻柔暖金横向空气尘烟缕（预烘焙柔雾 Sprite + 离屏剔除，零每帧 createRadialGradient）
  const bandSprite = getAtmosphereGlowSprite('dust-band');
  for (let i = 0; i < 4; i++) {
    const bandW = 280 + i * 70;
    const rad = bandW * 0.55;
    const rawX = stageW + 120 - ((time * (38 + i * 12) * speedScale + scrollX * (0.35 + i * 0.1) + i * 310) % (stageW + bandW + 240));
    const cx = ((rawX % (stageW + bandW + 240)) + (stageW + bandW + 240)) % (stageW + bandW + 240) - bandW * 0.5;
    if (cx + rad <= 0 || cx - rad >= stageW) continue;
    const y = groundY - 120 + i * 38 + Math.sin(time * 0.9 + i) * 10;
    const ry = 22 + i * 5;
    if (bandSprite) {
      ctx.globalAlpha = Math.min(1, strength);
      ctx.drawImage(bandSprite, cx - rad, y - ry, rad * 2, ry * 2);
    } else {
      const g = ctx.createRadialGradient(cx, y, 10, cx, y, rad);
      g.addColorStop(0, `rgba(255, 218, 148, ${(0.068 * strength).toFixed(3)})`);
      g.addColorStop(0.55, `rgba(240, 192, 118, ${(0.032 * strength).toFixed(3)})`);
      g.addColorStop(1, 'rgba(220, 166, 98, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(cx, y, rad, ry, 0, 0, TWO_PI);
      ctx.fill();
    }
  }

  // 2. 柔和暖金半透明浮尘光晕（screen + 预烘焙暖金径向 Sprite + 严格离屏剔除，消除 26 次/帧 createRadialGradient）
  const moteSprite = getAtmosphereGlowSprite('dust-mote');
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'screen';
  for (let i = 0; i < count; i++) {
    const depth = (i % 5) / 4;
    const parallax = 0.28 + depth * 0.68;
    const speed = (20 + depth * 32 + (i % 3) * 8) * speedScale;
    const rx = (((i * 149 - time * speed - scrollX * parallax) % spanX) + spanX) % spanX - 90;
    const ry = ((i * 83 + Math.sin(time * (0.8 + depth * 0.6) + i) * 24) % (stageH - 110) + (stageH - 110)) % (stageH - 110) + 52;
    const coreR = 1.1 + depth * 1.9;
    const haloR = coreR * 3.1;
    if (rx + haloR <= 0 || rx - haloR >= stageW || ry + haloR <= 0 || ry - haloR >= stageH) continue;
    const twinkle = 0.72 + 0.28 * Math.sin(time * (1.2 + (i % 4) * 0.35) + i * 1.7);
    const peakA = (0.14 + depth * 0.16) * twinkle * strength;
    if (peakA <= 0.005) continue;

    if (moteSprite) {
      ctx.globalAlpha = Math.min(1, peakA);
      ctx.drawImage(moteSprite, rx - haloR, ry - haloR, haloR * 2, haloR * 2);
    } else {
      const g = ctx.createRadialGradient(rx, ry, 0.2, rx, ry, haloR);
      g.addColorStop(0, `rgba(255, 224, 152, ${peakA.toFixed(3)})`);
      g.addColorStop(0.42, `rgba(248, 198, 114, ${(peakA * 0.46).toFixed(3)})`);
      g.addColorStop(1, 'rgba(228, 166, 86, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(rx, ry, haloR, 0, TWO_PI);
      ctx.fill();
    }
  }
  ctx.restore();
}

function _drawPetalsAtmosphere(ctx, { stageW, stageH, time, scrollX, strength, density, speedScale }) {
  const count = Math.max(8, Math.round(16 * density));
  const petalSpan = stageW + 160;
  const styleA = `rgba(250, 196, 198, ${(0.58 * strength).toFixed(3)})`;
  const styleB = `rgba(242, 162, 174, ${(0.54 * strength).toFixed(3)})`;

  for (let p = 0; p < count; p++) {
    const depth = (p % 4) / 3;
    const pParallax = 0.42 + depth * 0.42;
    const vx = (24 + depth * 18 + (p % 3) * 8) * speedScale;
    const vy = (18 + depth * 10 + (p % 3) * 4) * speedScale;
    const rawX = stageW + 80 - ((time * vx + scrollX * pParallax + p * 137) % petalSpan);
    const px = ((rawX % petalSpan) + petalSpan) % petalSpan - 80;
    const py = ((p * 67 + time * vy) % (stageH - 110)) + Math.sin(time * 1.9 + p * 1.1) * 20;
    const rx = (3.8 + depth * 2.4);
    if (px + rx < -4 || px - rx > stageW + 4 || py + rx < -4 || py - rx > stageH + 4) continue;
    const rot = time * (1.1 + depth * 0.5) + p * 0.9;
    const flip = 0.45 + 0.55 * Math.abs(Math.sin(time * 2.2 + p * 1.3));
    const ry = rx * 0.56 * flip;

    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(rot);
    ctx.fillStyle = p % 3 === 0 ? styleA : styleB;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, TWO_PI);
    ctx.fill();
    ctx.restore();
  }
}

function _drawSnowAtmosphere(ctx, { stageW, stageH, time, scrollX, strength, density, speedScale }) {
  const count = Math.max(18, Math.round(42 * density));
  const spanX = stageW + 160;
  const spanY = stageH + 60;
  const softSprite = getAtmosphereGlowSprite('snow-soft');
  const hardFlakes = [];

  for (let i = 0; i < count; i++) {
    const depth = (i % 6) / 5;
    const parallax = 0.20 + depth * 0.65;
    const fallSpeed = (22 + depth * 36 + (i % 4) * 6) * speedScale;
    const windSpeed = (28 + depth * 28) * speedScale;
    const sway = Math.sin(time * (1.2 + (i % 3) * 0.4) + i * 1.3) * (14 + depth * 14);

    const rawX = i * 119 - time * windSpeed - scrollX * parallax + sway;
    const x = ((rawX % spanX) + spanX) % spanX - 80;
    const y = ((i * 73 + time * fallSpeed) % spanY) - 30;
    const r = 1.2 + depth * 2.6;
    const pad = depth > 0.72 ? r * 1.5 : r;
    if (x + pad <= 0 || x - pad >= stageW || y + pad <= 0 || y - pad >= stageH) continue;
    const alpha = (0.34 + depth * 0.42) * strength;
    if (alpha <= 0.005) continue;

    if (depth > 0.72 && softSprite) {
      ctx.globalAlpha = Math.min(1, alpha);
      ctx.drawImage(softSprite, x - pad, y - pad, pad * 2, pad * 2);
    } else if (depth > 0.72) {
      const g = ctx.createRadialGradient(x, y, 0.4, x, y, pad);
      g.addColorStop(0, `rgba(244, 248, 255, ${alpha.toFixed(3)})`);
      g.addColorStop(1, 'rgba(220, 234, 252, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, pad, 0, TWO_PI);
      ctx.fill();
    } else {
      hardFlakes.push(x, y, r, alpha);
    }
  }

  if (hardFlakes.length) {
    ctx.fillStyle = `rgba(236, 244, 255, ${(0.55 * strength).toFixed(3)})`;
    ctx.beginPath();
    for (let k = 0; k < hardFlakes.length; k += 4) {
      ctx.moveTo(hardFlakes[k] + hardFlakes[k + 2], hardFlakes[k + 1]);
      ctx.arc(hardFlakes[k], hardFlakes[k + 1], hardFlakes[k + 2], 0, TWO_PI);
    }
    ctx.fill();
  }
}

function _drawSparksAtmosphere(ctx, { stageW, stageH, groundY, time, scrollX, strength, density, speedScale }) {
  const count = Math.max(14, Math.round(28 * density));
  const spanX = stageW + 160;
  const riseSpan = Math.max(320, groundY + 60);
  const sparkSprite = getAtmosphereGlowSprite('spark');
  const cores = [];

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < count; i++) {
    const depth = (i % 5) / 4;
    const parallax = 0.25 + depth * 0.55;
    const riseSpeed = (30 + depth * 44 + (i % 3) * 10) * speedScale;
    const driftSpeed = (20 + depth * 24) * speedScale;

    const rise = (time * riseSpeed + i * 47.3) % riseSpan;
    const life = rise / riseSpan;
    const lifeAlpha = Math.sin(life * Math.PI);
    const flicker = 0.74 + 0.26 * Math.sin(time * (9 + (i % 4) * 2.5) + i * 1.9);
    const alpha = lifeAlpha * flicker * (0.55 + depth * 0.40) * strength;
    if (alpha <= 0.01) continue;

    const rawX = i * 139 - time * driftSpeed - scrollX * parallax + Math.sin(time * 3.2 + i) * 18;
    const x = ((rawX % spanX) + spanX) % spanX - 80;
    const y = groundY + 20 - rise;
    const r = 1.3 + depth * 2.2;
    const haloR = r * 4.2;
    if (x + haloR <= 0 || x - haloR >= stageW || y + haloR <= 0 || y - haloR >= stageH) continue;

    if (sparkSprite) {
      ctx.globalAlpha = Math.min(1, alpha);
      ctx.drawImage(sparkSprite, x - haloR, y - haloR, haloR * 2, haloR * 2);
    } else {
      const g = ctx.createRadialGradient(x, y, 0.5, x, y, haloR);
      g.addColorStop(0, `rgba(255, 232, 146, ${alpha.toFixed(3)})`);
      g.addColorStop(0.45, `rgba(244, 118, 42, ${(alpha * 0.48).toFixed(3)})`);
      g.addColorStop(1, 'rgba(210, 56, 20, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, haloR, 0, TWO_PI);
      ctx.fill();
    }

    cores.push(x, y, r * 0.72, Math.min(1, alpha * 1.15));
  }

  if (cores.length) {
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(255, 246, 204, 1)';
    for (let k = 0; k < cores.length; k += 4) {
      ctx.globalAlpha = cores[k + 3];
      ctx.beginPath();
      ctx.arc(cores[k], cores[k + 1], cores[k + 2], 0, TWO_PI);
      ctx.fill();
    }
  }
  ctx.restore();
}

function _drawLeavesAtmosphere(ctx, { stageW, stageH, time, scrollX, strength, density, speedScale }) {
  const count = Math.max(10, Math.round(18 * density));
  const spanX = stageW + 180;
  const colors = LEAF_COLORS;
  const fillStyles = colors.map((c) => `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${(0.68 * strength).toFixed(3)})`);

  for (let i = 0; i < count; i++) {
    const depth = (i % 4) / 3;
    const parallax = 0.45 + depth * 0.48;
    const vx = (32 + depth * 24 + (i % 3) * 8) * speedScale;
    const vy = (24 + depth * 14 + (i % 3) * 5) * speedScale;
    const rawX = stageW + 90 - ((time * vx + scrollX * parallax + i * 157) % spanX);
    const x = ((rawX % spanX) + spanX) % spanX - 90;
    const y = ((i * 89 + time * vy) % (stageH - 100)) + Math.sin(time * 2.1 + i) * 22;
    const size = 4.6 + depth * 3.4;
    if (x + size < -4 || x - size > stageW + 4 || y + size < -4 || y - size > stageH + 4) continue;
    const rot = time * (1.3 + depth * 0.5) + i * 1.1;
    const flip = 0.35 + 0.65 * Math.abs(Math.cos(time * 2.5 + i * 1.4));

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.scale(1, flip);
    ctx.fillStyle = fillStyles[i % fillStyles.length];
    ctx.beginPath();
    ctx.moveTo(-size, 0);
    ctx.quadraticCurveTo(-size * 0.2, -size * 0.75, size, 0);
    ctx.quadraticCurveTo(-size * 0.2, size * 0.75, -size, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

function _drawMistAtmosphere(ctx, { stageW, groundY, time, scrollX, strength, density, speedScale }) {
  const bands = Math.max(4, Math.round(6 * density));
  const span = stageW + 460;
  const mistSprite = getAtmosphereGlowSprite('mist-band');

  for (let i = 0; i < bands; i++) {
    const depth = i / Math.max(1, bands - 1);
    const parallax = 0.10 + depth * 0.22;
    const driftSpeed = (8 + depth * 10) * speedScale;
    const rawX = i * 270 - scrollX * parallax - time * driftSpeed;
    const x = ((rawX % span) + span) % span - 230;
    const rx = 240 + (i % 3) * 85;
    if (x + rx <= 0 || x - rx >= stageW) continue;
    const y = groundY - 130 + (i % 3) * 44 + Math.sin(time * 0.55 + i * 1.3) * 10;
    const ry = 28 + (i % 2) * 14;
    const breath = 0.84 + 0.16 * Math.sin(time * 0.7 + i * 1.1);
    const alpha = (0.095 + (1 - Math.abs(depth - 0.5)) * 0.065) * breath * strength;
    if (alpha <= 0.005) continue;

    if (mistSprite) {
      ctx.globalAlpha = Math.min(1, alpha);
      ctx.drawImage(mistSprite, x - rx, y - ry, rx * 2, ry * 2);
    } else {
      const g = ctx.createRadialGradient(x, y, rx * 0.08, x, y, rx);
      g.addColorStop(0, `rgba(232, 240, 242, ${alpha.toFixed(3)})`);
      g.addColorStop(0.55, `rgba(216, 228, 232, ${(alpha * 0.48).toFixed(3)})`);
      g.addColorStop(1, 'rgba(206, 220, 226, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, 0, 0, TWO_PI);
      ctx.fill();
    }
  }
}
