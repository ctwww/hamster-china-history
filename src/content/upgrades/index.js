// 声明式全站工业级升级插件入口（原生浏览器 ESM 兼容，零构建即可在 dev-server.mjs 与 esbuild 双链路运行）
//
// 使用规范：
// 1. 每新建一个站点升级文件（如 ./01-sanhuang.js），在下方对应幕次槽位新增一行静态 import 即可；
// 2. 站点升级文件内调用 registerStationUpgrade(stationId, patchOrFactory) 注册增量升级；
// 3. 13-tang-changan（已完成标杆站）与 25-kaiguo（明确排除不升级）受硬保护，绝不在此覆盖！
//
// 推荐各站 scene.json 路面与氛围搭配速查：
// - stone-imperial（温润青石御道）：12-zhenguan、14-an-lushan、15-beisong、17-ming-zhenghe、20-qing-liyuan
// - earth（苍茫黄土古道）：01-sanhuang、02-xiashang、03-xizhou、04-zhanguo、05-qin、06-xihan、07-donghan、10-dunhuang
// - boardwalk-river（江岸木栈与湿润青石）：08-chibi、09-lanting、11-sui、15-beisong、18-ming-jiangnan
// - snow-cobble（落雪寒石古道）：19-jiashen
// - modern-rail（晚清民国铁轨/柏油石子路）：21-wanqing、22-xinhai、23-wusi、24-kangzhan

import {
  compileRegistry,
  registerStation,
  registerStationPatch,
} from '../../core/registry.js';

// ============================================================================
// 显式静态 import 槽位清单（全部 23 站：01~24 去掉 13；明确排除 25-kaiguo！）
// 新增某站升级脚本后，取消对应行注释即可自动生效。
// ============================================================================

// --- 第一幕 · 礼乐初兴与列国纷争 ---
import './01-sanhuang.js';
import './02-xiashang.js';
import './03-xizhou.js';
import './04-zhanguo.js';

// --- 第二幕 · 帝国一统与汉魏沧桑 ---
import './05-qin.js';
import './06-xihan.js';
import './07-donghan.js';
import './08-chibi.js';
import './09-lanting.js';
import './10-dunhuang.js';

// --- 第三幕 · 盛唐绝唱与宋元风云（13-tang-changan 已完成标杆，不在此列） ---
import './11-sui.js';
import './12-zhenguan.js';
import './14-an-lushan.js';
import './15-beisong.js';
import './16-songyang.js';

// --- 第四幕 · 紫禁风华与王朝周期 ---
import './17-ming-zhenghe.js';
import './18-ming-jiangnan.js';
import './19-jiashen.js';
import './20-qing-liyuan.js';

// --- 第五幕 · 千年变局、战火与觉醒 ---
import './21-wanqing.js';
import './22-xinhai.js';
import './23-wusi.js';
import './24-kangzhan.js';

// --- 第六幕 · 换了人间 ---
// [EXCLUDED] 25-kaiguo 明确跳过，严禁升级或修改！

// --- 全 6 幕 25 经典主站人物独白与交互对话增量补丁（仅按 label 无损挂载 monologue + dialogue） ---
import './monologues-classic.js';

// ============================================================================
// 核心深合并与保护逻辑
// ============================================================================

export const EXCLUDED_UPGRADE_STATIONS = Object.freeze([
  '13-tang-changan',
  '25-kaiguo',
]);

const EXCLUDED_SET = new Set(EXCLUDED_UPGRADE_STATIONS);

export const UPGRADE_STATION_SLOTS = Object.freeze([
  '01-sanhuang',
  '02-xiashang',
  '03-xizhou',
  '04-zhanguo',
  '05-qin',
  '06-xihan',
  '07-donghan',
  '08-chibi',
  '09-lanting',
  '10-dunhuang',
  '11-sui',
  '12-zhenguan',
  '14-an-lushan',
  '15-beisong',
  '16-songyang',
  '17-ming-zhenghe',
  '18-ming-jiangnan',
  '19-jiashen',
  '20-qing-liyuan',
  '21-wanqing',
  '22-xinhai',
  '23-wusi',
  '24-kangzhan',
]);

// 工业级 scene.json 升级站默认前景御道仓鼠车道参数
export const DEFAULT_UPGRADE_HAMSTER_LANE = Object.freeze({
  laneY: 572,
  scale: 1.06,
});

function isPlainObject(val) {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

function isPositiveFinite(val) {
  return typeof val === 'number' && Number.isFinite(val) && val > 0;
}

// 深合并 hamster 配置：完整保留原站服饰与配件，自动补全 laneY: 572 与 scale: 1.06（允许 patch 显式覆盖）
export function mergeUpgradeHamster(baseHamster, patchHamster) {
  const base = isPlainObject(baseHamster) ? baseHamster : {};
  const patch = isPlainObject(patchHamster) ? patchHamster : {};
  const mergedRig = (isPlainObject(base.rig) || isPlainObject(patch.rig))
    ? { ...(base.rig || {}), ...(patch.rig || {}) }
    : undefined;

  const merged = {
    ...base,
    laneY: DEFAULT_UPGRADE_HAMSTER_LANE.laneY,
    scale: DEFAULT_UPGRADE_HAMSTER_LANE.scale,
    ...patch,
  };
  if (mergedRig) merged.rig = mergedRig;
  return merged;
}

// 追加或替换 tags（默认去重追加保留原有核心标签；传 replaceTags: true 时整体替换）
export function mergeUpgradeTags(baseTags, patchTags, replaceTags = false) {
  if (replaceTags && Array.isArray(patchTags)) {
    return [...new Set(patchTags.filter(Boolean))];
  }
  if (!Array.isArray(patchTags) || !patchTags.length) {
    return Array.isArray(baseTags) ? [...baseTags] : [];
  }
  return [...new Set([...(baseTags || []), ...patchTags].filter(Boolean))];
}

// 追加或按 label 原位更新 hotspots（幂等防重复；传 replaceHotspots: true 时整体替换）
export function mergeUpgradeHotspots(baseHotspots, patch, replaceHotspots = false) {
  if (replaceHotspots && Array.isArray(patch?.hotspots)) {
    return [...patch.hotspots];
  }
  const result = Array.isArray(baseHotspots) ? baseHotspots.map((h) => ({ ...h })) : [];
  const incoming = [
    ...(Array.isArray(patch?.hotspots) ? patch.hotspots : []),
    ...(Array.isArray(patch?.extraHotspots) ? patch.extraHotspots : []),
  ];
  if (!incoming.length) return result;

  for (const item of incoming) {
    if (!item || typeof item !== 'object') continue;
    const label = typeof item.label === 'string' ? item.label.trim() : '';
    const existingIdx = label ? result.findIndex((h) => h && h.label === label) : -1;
    if (existingIdx !== -1) {
      result[existingIdx] = { ...result[existingIdx], ...item };
    } else {
      result.push({ ...item });
    }
  }
  return result;
}

// 更新 controls（支持仅传 controls: [{ hint: '...' }]、controlHint / controlsHint 精准更新 controls[0].hint）
export function mergeUpgradeControls(baseControls, patch) {
  const hasBase = Array.isArray(baseControls) && baseControls.length > 0;
  const merged = hasBase ? baseControls.map((c) => ({ ...c })) : [];

  if (Array.isArray(patch?.controls) && patch.controls.length > 0) {
    for (let i = 0; i < patch.controls.length; i++) {
      const nextCtrl = patch.controls[i];
      if (!nextCtrl || typeof nextCtrl !== 'object') continue;
      if (i < merged.length) {
        merged[i] = { ...merged[i], ...nextCtrl };
      } else {
        merged.push({ ...nextCtrl });
      }
    }
  }

  const directHint = typeof patch?.controlsHint === 'string'
    ? patch.controlsHint
    : (typeof patch?.controlHint === 'string' ? patch.controlHint : null);

  if (directHint !== null) {
    if (merged.length > 0) {
      merged[0] = { ...merged[0], hint: directHint };
    } else {
      merged.push({ type: 'range', hint: directHint });
    }
  }

  return merged;
}

// 将单个升级补丁纯函数式深合并到基础站点对象上
export function mergeStationUpgrade(baseStation, patch) {
  if (!baseStation || !patch || typeof patch !== 'object') return baseStation;
  const next = { ...baseStation };

  next.hamster = mergeUpgradeHamster(baseStation.hamster, patch.hamster);

  if (Array.isArray(patch.tags) || patch.replaceTags) {
    next.tags = mergeUpgradeTags(baseStation.tags, patch.tags, Boolean(patch.replaceTags));
  }

  if (Array.isArray(patch.hotspots) || Array.isArray(patch.extraHotspots) || patch.replaceHotspots) {
    const shouldReplace = patch.replaceHotspots !== undefined
      ? Boolean(patch.replaceHotspots)
      : (Array.isArray(patch.hotspots) && patch.hotspots.length > 0 && !Array.isArray(patch.extraHotspots));
    next.hotspots = mergeUpgradeHotspots(baseStation.hotspots, patch, shouldReplace);
  }

  if (typeof patch.region === 'string' && patch.region.trim()) {
    next.region = patch.region.trim();
  }
  if (typeof patch.dwell === 'string' && patch.dwell.trim()) {
    next.dwell = patch.dwell.trim();
  }
  if (typeof patch.quote === 'string' && patch.quote.trim()) {
    next.quote = patch.quote.trim();
  }
  if (Array.isArray(patch.controls) || typeof patch.controlHint === 'string' || typeof patch.controlsHint === 'string') {
    next.controls = mergeUpgradeControls(baseStation.controls, patch);
  }
  if (isPositiveFinite(patch.panoramaWidth)) {
    next.panoramaWidth = patch.panoramaWidth;
  }
  if (isPositiveFinite(patch.tourWeight)) {
    next.tourWeight = patch.tourWeight;
  }
  if (typeof patch.lengthTier === 'string' && patch.lengthTier.trim()) {
    next.lengthTier = patch.lengthTier.trim();
  }
  if (Array.isArray(patch.beats) && patch.beats.length > 0) {
    next.beats = [...patch.beats];
  } else if (Array.isArray(patch.extraBeats) && patch.extraBeats.length > 0) {
    const beats = [...(baseStation.beats || [])];
    for (const b of patch.extraBeats) {
      if (!b) continue;
      const idx = b.id ? beats.findIndex((item) => item && item.id === b.id) : -1;
      if (idx !== -1) beats[idx] = { ...beats[idx], ...b };
      else beats.push({ ...b });
    }
    next.beats = beats;
  }
  if (Array.isArray(patch.cast) && patch.cast.length > 0) {
    next.cast = [...(baseStation.cast || []), ...patch.cast];
  }

  return next;
}

// ============================================================================
// 升级注册表：既通过 registerStationPatch 接入主注册表，又保证深合并完整幂等
// ============================================================================

const registeredUpgrades = new Map();
const preCastHotspotLabels = new Map();
const castInjectedHotspotLabels = new Map();
let upgradesFlushed = false;

function isExcludedStation(stationId) {
  return !stationId || typeof stationId !== 'string' || EXCLUDED_SET.has(stationId);
}

function buildIdempotentRegistryPatch(resolvedPatch) {
  // 仅透传幂等标量字段给 registerStationPatch，避免二次 compileRegistry 时 extraHotspots/extraBeats 重复追加
  const scalarPatch = {};
  if (typeof resolvedPatch.quote === 'string' && resolvedPatch.quote.trim()) {
    scalarPatch.quote = resolvedPatch.quote.trim();
  }
  if (isPositiveFinite(resolvedPatch.panoramaWidth)) {
    scalarPatch.panoramaWidth = resolvedPatch.panoramaWidth;
  }
  if (isPositiveFinite(resolvedPatch.tourWeight)) {
    scalarPatch.tourWeight = resolvedPatch.tourWeight;
  }
  if (typeof resolvedPatch.lengthTier === 'string' && resolvedPatch.lengthTier.trim()) {
    scalarPatch.lengthTier = resolvedPatch.lengthTier.trim();
  }
  return scalarPatch;
}

function stripUnchangedCastHotspots(station, merged, resolvedPatch) {
  const injected = castInjectedHotspotLabels.get(station.id);
  if (!injected || !injected.size || !Array.isArray(merged.hotspots)) return merged;
  const patchLabels = new Set([
    ...(Array.isArray(resolvedPatch?.hotspots) ? resolvedPatch.hotspots : []),
    ...(Array.isArray(resolvedPatch?.extraHotspots) ? resolvedPatch.extraHotspots : []),
  ].map((h) => h?.label).filter(Boolean));

  // 移除由 casts.js patch 注入且未被本次升级改写的条目，避免下一次 compileRegistry() 时 casts.js 重复追加
  const filtered = merged.hotspots.filter((h) => !(h && injected.has(h.label) && !patchLabels.has(h.label)));
  return { ...merged, hotspots: filtered };
}

function applySingleUpgradeToStation(stationId, patchOrFactory) {
  if (isExcludedStation(stationId)) return false;
  const stations = compileRegistry();
  const baseStation = stations.find((s) => s && s.id === stationId);
  if (!baseStation) return false;

  const resolved = typeof patchOrFactory === 'function' ? patchOrFactory(baseStation) : patchOrFactory;
  if (!resolved || typeof resolved !== 'object') return false;

  const merged = stripUnchangedCastHotspots(baseStation, mergeStationUpgrade(baseStation, resolved), resolved);
  registerStation({ ...merged, override: true });
  return true;
}

/**
 * 注册单个站点的声明式工业级升级补丁（支持对象或 (baseStation) => patch 工厂函数）
 * @param {string} stationId 目标站点 ID（13-tang-changan 与 25-kaiguo 受保护跳过）
 * @param {object | Function} patchOrFactory 升级补丁对象或工厂函数
 */
export function registerStationUpgrade(stationId, patchOrFactory) {
  if (isExcludedStation(stationId) || !patchOrFactory) return false;

  const list = registeredUpgrades.get(stationId) || [];
  list.push(patchOrFactory);
  registeredUpgrades.set(stationId, list);

  // 同步登记至主注册表 patch 通道（仅放幂等标量字段，完整深合并由 applySingleUpgradeToStation 写回）
  if (typeof patchOrFactory === 'object') {
    const scalarPatch = buildIdempotentRegistryPatch(patchOrFactory);
    if (Object.keys(scalarPatch).length > 0) {
      registerStationPatch(stationId, scalarPatch);
    }
  } else {
    // 工厂函数：先以空壳标明已挂载 patch 通道，实际深合并将在 flush 时执行
    registerStationPatch(stationId, {});
  }

  // 若初始化 flush 已完成（运行期动态追加升级），立即生效并刷新编译态
  if (upgradesFlushed) {
    applySingleUpgradeToStation(stationId, patchOrFactory);
  }

  return true;
}

// 在 stations/index.js 中先于 applyAllStationCasts() 统一深合并静态升级，保证 casts.js 补丁零重复
export function applyAllStationUpgrades() {
  if (upgradesFlushed) return;
  const stations = compileRegistry();
  for (const [stationId, patchList] of registeredUpgrades.entries()) {
    if (isExcludedStation(stationId)) continue;
    const baseStation = stations.find((s) => s && s.id === stationId);
    if (!baseStation) continue;

    let current = baseStation;
    for (const patchOrFactory of patchList) {
      const resolved = typeof patchOrFactory === 'function' ? patchOrFactory(current) : patchOrFactory;
      if (resolved && typeof resolved === 'object') {
        current = mergeStationUpgrade(current, resolved);
      }
    }
    registerStation({ ...current, override: true });
  }
  upgradesFlushed = true;
}

// 记录 casts.js 注入前各站已有 hotspot 标签，供 recordPostCastHotspotDelta 精确计算 casts.js 增量
export function capturePreCastHotspotSnapshot(stations) {
  preCastHotspotLabels.clear();
  castInjectedHotspotLabels.clear();
  for (const st of stations || []) {
    if (!st?.id) continue;
    preCastHotspotLabels.set(st.id, new Set((st.hotspots || []).map((h) => h?.label).filter(Boolean)));
  }
}

export function recordPostCastHotspotDelta(stations) {
  castInjectedHotspotLabels.clear();
  for (const st of stations || []) {
    if (!st?.id) continue;
    const preSet = preCastHotspotLabels.get(st.id);
    if (!preSet) continue;
    const delta = new Set();
    for (const h of st.hotspots || []) {
      if (h?.label && !preSet.has(h.label)) {
        delta.add(h.label);
      }
    }
    castInjectedHotspotLabels.set(st.id, delta);
  }
}

export function getRegisteredUpgrades() {
  return Array.from(registeredUpgrades.keys());
}
