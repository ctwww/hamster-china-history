// 中央内容注册表：支持「一级目录：朝代（Dynasty） → 二级目录：历史事件（Event）」两级架构、
// 零侵入新增站点、声明式插队（insertAfter）、快闪事件、站内节拍补丁、服饰/音乐插件与人/物/景舞台归口
import { getStationLayoutDefaults } from '../content/station-lengths.js';
import {
  DYNASTIES as CATALOG_DYNASTIES,
  HISTORY_EVENT_CATALOG as CATALOG_EVENTS,
} from '../content/history-catalog.js';
import { resolveSpecificMuseumLink } from '../content/museum-deep-links.js';

function isPositiveFinite(val) {
  return typeof val === 'number' && Number.isFinite(val) && val > 0;
}

function isNonEmptyString(val) {
  return typeof val === 'string' && val.trim().length > 0;
}

function uniqStringList(list) {
  if (!list) return [];
  const raw = Array.isArray(list) ? list : [list];
  const seen = new Set();
  const out = [];
  for (const item of raw) {
    if (!isNonEmptyString(item)) continue;
    const trimmed = item.trim();
    if (seen.has(trimmed)) continue;
    seen.add(trimmed);
    out.push(trimmed);
  }
  return out;
}

// 兼容旧六幕结构，确保现有 HUD、海报与旧站点插件 100% 无缝工作
export const ACTS = [
  { key: 'I', num: 1, name: '礼乐初兴与列国纷争', range: '上古 — 前221' },
  { key: 'II', num: 2, name: '帝国一统与汉魏沧桑', range: '前221 — 589' },
  { key: 'III', num: 3, name: '盛唐绝唱与宋元风云', range: '581 — 1368' },
  { key: 'IV', num: 4, name: '紫禁风华与王朝周期', range: '1368 — 1839' },
  { key: 'V', num: 5, name: '千年变局、战火与觉醒', range: '1840 — 1945' },
  { key: 'VI', num: 6, name: '换了人间', range: '1949' },
];

// 20 个一级朝代默认兜底（当 history-catalog.js 正常导出 DYNASTIES 时直接复用之）
const FALLBACK_DYNASTIES = [
  { id: '01-xinshiqi', num: 1, name: '上古·三皇五帝', fullName: '新石器时代与古史传说时代', era: '新石器时代', range: '约前5000—前2070', act: 1, accentColor: '#9c6e46', summary: '文明初曙、稻作彩陶与治水立国。' },
  { id: '02-xia', num: 2, name: '夏', fullName: '夏朝与二里头青铜初兴', era: '早期国家', range: '约前2070—前1600', act: 1, accentColor: '#7a6845', summary: '家天下初启与二里头青铜礼器萌芽。' },
  { id: '03-shang', num: 3, name: '商', fullName: '商朝与殷墟甲骨青铜文明', era: '青铜与甲骨', range: '约前1600—前1046', act: 1, accentColor: '#566b64', summary: '殷墟甲骨刻辞与后母戊鼎青铜巅峰。' },
  { id: '04-xizhou', num: 4, name: '西周', fullName: '西周礼乐王朝', era: '礼乐与分封', range: '前1046—前771', act: 1, accentColor: '#3f6370', summary: '周公制礼作乐，奠定中华人文秩序。' },
  { id: '05-chunqiu', num: 5, name: '春秋', fullName: '春秋争霸与礼崩乐坏', era: '诸侯争霸', range: '前770—前476', act: 1, accentColor: '#5c6b53', summary: '礼崩乐坏与尊王攘夷的列国风云。' },
  { id: '06-zhanguo', num: 6, name: '战国', fullName: '战国变法与百家争鸣', era: '百家争鸣', range: '前475—前221', act: 1, accentColor: '#8b4528', summary: '诸子百家思想爆发与都江堰千秋工程。' },
  { id: '07-qin', num: 7, name: '秦', fullName: '大秦帝国', era: '大一统初建', range: '前221—前207', act: 2, accentColor: '#7a2520', summary: '书同文、车同轨、郡县制与万里长城。' },
  { id: '08-xihan', num: 8, name: '西汉', fullName: '大汉王朝（西汉）', era: '丝路开通', range: '前202—公元8', act: 2, accentColor: '#a63429', summary: '张骞通西域、霍去病封狼居胥与史记传世。' },
  { id: '09-donghan', num: 9, name: '东汉', fullName: '东汉王朝', era: '造纸与科艺高峰', range: '25—220', act: 2, accentColor: '#8c6f3e', summary: '蔡伦造纸、张衡地动仪与汉末风云。' },
  { id: '10-sanguo', num: 10, name: '三国', fullName: '三国鼎立时代', era: '鼎足风云', range: '220—280', act: 2, accentColor: '#b5482e', summary: '赤壁烈火与三分天下英雄史诗。' },
  { id: '11-liangjin', num: 11, name: '两晋', fullName: '西晋与东晋', era: '魏晋风度', range: '266—420', act: 2, accentColor: '#568072', summary: '兰亭雅集、山水诗画与衣冠南渡。' },
  { id: '12-nanbeichao', num: 12, name: '南北朝', fullName: '南北朝对峙与民族融合', era: '石窟艺术', range: '420—589', act: 2, accentColor: '#c28340', summary: '敦煌莫高窟、云冈龙门与孝文帝改革。' },
  { id: '13-sui', num: 13, name: '隋', fullName: '隋朝大一统', era: '再造一统', range: '581—618', act: 3, accentColor: '#637a88', summary: '大运河贯通南北、赵州桥与科举创立。' },
  { id: '14-tang', num: 14, name: '唐', fullName: '大唐王朝', era: '盛唐气象', range: '618—907', act: 3, accentColor: '#d49a38', summary: '贞观之治、长安万国来朝与安史转折。' },
  { id: '15-wudai-song', num: 15, name: '五代与两宋', fullName: '五代十国与两宋风雅', era: '风雅宋韵', range: '907—1279', act: 3, accentColor: '#5f8486', summary: '清明上河图、活字印刷、宋词与崖山悲歌。' },
  { id: '16-yuan', num: 16, name: '元', fullName: '大元帝国', era: '海陆通衢', range: '1271—1368', act: 3, accentColor: '#466c88', summary: '大都急递铺、元曲杂剧与景德镇青花。' },
  { id: '17-ming', num: 17, name: '明', fullName: '大明王朝', era: '紫禁风华与晚明实学', range: '1368—1644', act: 4, accentColor: '#b3382c', summary: '郑和下西洋、紫禁城营建与甲申之变。' },
  { id: '18-qing', num: 18, name: '清', fullName: '清朝前中期', era: '典籍大成与梨园国粹', range: '1644—1840', act: 4, accentColor: '#9e3830', summary: '四库全书编纂与徽班进京京剧成型。' },
  { id: '19-jindai', num: 19, name: '晚清与民国', fullName: '近代变局与共和新潮', era: '千年变局与觉醒', range: '1840—1949', act: 5, accentColor: '#4c6578', summary: '洋务实业、辛亥共和与五四觉醒。' },
  { id: '20-xinzhongguo', num: 20, name: '抗战与新中国', fullName: '全民族抗战与新中国成立', era: '烽火新生与换了人间', range: '1931—至今', act: 6, accentColor: '#b32820', summary: '全民族抗战胜利与开国大典新纪元。' },
];

export const DYNASTIES = (Array.isArray(CATALOG_DYNASTIES) && CATALOG_DYNASTIES.length > 0)
  ? CATALOG_DYNASTIES.map((d) => ({
      ...d,
      era: d.era || d.fullName || '',
      fullName: d.fullName || d.era || d.name || '',
    }))
  : FALLBACK_DYNASTIES;

const extraCatalogEvents = [];
export const HISTORY_EVENT_CATALOG = Array.isArray(CATALOG_EVENTS) ? CATALOG_EVENTS : [];

// 已上线 25 站 → 20 个一级朝代的精确映射表
const STATION_DYNASTY_MAP = Object.freeze({
  '01-sanhuang': '01-xinshiqi',
  '02-xiashang': '03-shang',
  '03-xizhou': '04-xizhou',
  '04-zhanguo': '06-zhanguo',
  '05-qin': '07-qin',
  '06-xihan': '08-xihan',
  '07-donghan': '09-donghan',
  '08-chibi': '10-sanguo',
  '09-lanting': '11-liangjin',
  '10-dunhuang': '12-nanbeichao',
  '11-sui': '13-sui',
  '12-zhenguan': '14-tang',
  '13-tang-changan': '14-tang',
  '14-an-lushan': '14-tang',
  '15-beisong': '15-wudai-song',
  '16-songyang': '15-wudai-song',
  '17-ming-zhenghe': '17-ming',
  '18-ming-jiangnan': '17-ming',
  '19-jiashen': '17-ming',
  '20-qing-liyuan': '18-qing',
  '21-wanqing': '19-jindai',
  '22-xinhai': '19-jindai',
  '23-wusi': '19-jindai',
  '24-kangzhan': '20-xinzhongguo',
  '25-kaiguo': '20-xinzhongguo',
});

// 各一级朝代对应的默认幕次与基准排序年（供无显式 yearSort 时稳定排序）
const DYNASTY_DEFAULT_ACT = Object.freeze({
  '01-xinshiqi': 1,
  '02-xia': 1,
  '03-shang': 1,
  '04-xizhou': 1,
  '05-chunqiu': 1,
  '06-zhanguo': 1,
  '07-qin': 2,
  '08-xihan': 2,
  '09-donghan': 2,
  '10-sanguo': 2,
  '11-liangjin': 2,
  '12-nanbeichao': 2,
  '13-sui': 3,
  '14-tang': 3,
  '15-wudai-song': 3,
  '16-yuan': 3,
  '17-ming': 4,
  '18-qing': 4,
  '19-jindai': 5,
  '20-xinzhongguo': 6,
});

const DYNASTY_BASE_YEAR_SORT = Object.freeze({
  '01-xinshiqi': -5000,
  '02-xia': -2070,
  '03-shang': -1600,
  '04-xizhou': -1046,
  '05-chunqiu': -770,
  '06-zhanguo': -475,
  '07-qin': -221,
  '08-xihan': -202,
  '09-donghan': 25,
  '10-sanguo': 208,
  '11-liangjin': 353,
  '12-nanbeichao': 366,
  '13-sui': 581,
  '14-tang': 627,
  '15-wudai-song': 960,
  '16-yuan': 1271,
  '17-ming': 1368,
  '18-qing': 1644,
  '19-jindai': 1840,
  '20-xinzhongguo': 1931,
});

const STAGE_HOTSPOT_CATEGORIES = new Set(['person', 'object', 'scene']);

// 统一热点分类判定（与 HUD 口径保持 100% 一致）
export function resolveHotspotCategory(spot) {
  if (!spot || typeof spot !== 'object') return 'object';
  if (['person', 'object', 'scene', 'event'].includes(spot.category)) {
    return spot.category;
  }
  const kind = String(spot.kind || '');
  if (/人物|群星|群像|帝王|名臣/.test(kind)) return 'person';
  if (/事件|典故|佳话|大朝会|盟誓|战役|变法|起义|仪式/.test(kind)) return 'event';
  if (/地标|城|宫|诗史|史实|江山|建筑/.test(kind)) return 'scene';
  return 'object';
}

// 从中文或数字年代标签解析排序键（公元前为负，公元后为正）
export function parseYearSort(yearLabel, fallback = 0) {
  if (typeof yearLabel === 'number' && Number.isFinite(yearLabel)) return yearLabel;
  const text = String(yearLabel || '').trim();
  if (!text) return fallback;
  const bceMatch = text.match(/(?:公元前|约前|前)\s*(\d{1,5})/);
  if (bceMatch) return -Number(bceMatch[1]);
  const bceEn = text.match(/\bBC\s*(\d{1,5})\b/i);
  if (bceEn) return -Number(bceEn[1]);
  const numMatch = text.match(/(\d{2,5})/);
  if (numMatch) return Number(numMatch[1]);
  return fallback;
}

export function resolveStationDynastyId(station) {
  if (!station || typeof station !== 'object') return DYNASTIES[0].id;
  if (isNonEmptyString(station.dynastyId)) {
    const exact = DYNASTIES.find((d) => d.id === station.dynastyId);
    if (exact) return exact.id;
  }
  if (isNonEmptyString(station.id) && STATION_DYNASTY_MAP[station.id]) {
    return STATION_DYNASTY_MAP[station.id];
  }
  // 按同幕次优先匹配对应朝代
  const act = Number(station.act);
  if (Number.isFinite(act)) {
    const actMatch = DYNASTIES.find((d) => d.act === act);
    if (actMatch) return actMatch.id;
  }
  return DYNASTIES[0].id;
}

export function getDynastyById(dynastyId) {
  if (!isNonEmptyString(dynastyId)) return null;
  return DYNASTIES.find((d) => d.id === dynastyId) || null;
}

const state = {
  acts: ACTS,
  dynasties: DYNASTIES,
  catalogEvents: HISTORY_EVENT_CATALOG,
  stations: [],
  flashEvents: [],
  patches: new Map(),
  outfits: new Map(),
  accessories: new Map(),
  glossary: [],
  compiledList: [],
  compiled: false,
};

export function registerCatalogEvents(entries) {
  if (!Array.isArray(entries)) return;
  for (const entry of entries) {
    if (!entry || !isNonEmptyString(entry.id)) continue;
    if (!extraCatalogEvents.some((e) => e.id === entry.id)) {
      extraCatalogEvents.push({ ...entry });
    }
  }
  state.compiled = false;
}

export function getHistoryEventCatalog() {
  if (!extraCatalogEvents.length) return HISTORY_EVENT_CATALOG;
  const merged = [...HISTORY_EVENT_CATALOG];
  for (const extra of extraCatalogEvents) {
    const idx = merged.findIndex((e) => e && e.id === extra.id);
    if (idx !== -1) merged[idx] = { ...merged[idx], ...extra };
    else merged.push(extra);
  }
  return merged;
}

export function registerStation(def) {
  if (!def || !def.id) throw new Error('Station definition requires an id');
  const idx = state.stations.findIndex((s) => s.id === def.id);
  if (idx !== -1) {
    if (def.override) {
      state.stations[idx] = { ...state.stations[idx], ...def };
      state.compiled = false;
    }
    return;
  }
  state.stations.push({ ...def });
  state.compiled = false;
}

export function registerFlashEvent(def) {
  if (!def || !def.id) throw new Error('FlashEvent definition requires an id');
  if (state.flashEvents.some((e) => e.id === def.id)) return;
  state.flashEvents.push({ ...def });
  state.compiled = false;
}

export function registerStationPatch(stationId, patch) {
  if (!stationId || !patch) return;
  const list = state.patches.get(stationId) || [];
  list.push(patch);
  state.patches.set(stationId, list);
  state.compiled = false;
}

export function registerOutfit(id, drawFn) {
  state.outfits.set(id, drawFn);
}

export function getOutfit(id) {
  return state.outfits.get(id) || null;
}

export function registerAccessory(id, drawFn) {
  state.accessories.set(id, drawFn);
}

export function getAccessory(id) {
  return state.accessories.get(id) || null;
}

export function registerGlossary(entries) {
  if (Array.isArray(entries)) {
    state.glossary.push(...entries);
  }
}

export function getGlossary() {
  return state.glossary;
}

// 按 insertAfter 锚点执行拓扑插队，保证扩展站点精准落到目标位置
function insertWithAnchors(baseList, extras) {
  const result = [...baseList];
  const queue = [...extras];
  let guard = 0;
  const maxGuard = Math.max(200, extras.length * 4 + 50);
  while (queue.length > 0 && guard < maxGuard) {
    guard++;
    const item = queue.shift();
    if (item.insertAfter) {
      const anchorIdx = result.findIndex((s) => s.id === item.insertAfter);
      if (anchorIdx !== -1) {
        result.splice(anchorIdx + 1, 0, item);
        continue;
      }
      // 如果锚点还在队列中，延后一轮再插
      if (queue.some((q) => q.id === item.insertAfter)) {
        queue.push(item);
        continue;
      }
    }
    if (item.insertBefore) {
      const anchorIdx = result.findIndex((s) => s.id === item.insertBefore);
      if (anchorIdx !== -1) {
        result.splice(anchorIdx, 0, item);
        continue;
      }
    }
    result.push(item);
  }
  return result;
}

// 查找历史事件目录中与指定站点绑定的条目（优先 linkedStationId，其次同 id）
function findCatalogEntryForStation(stationId, catalogList) {
  if (!stationId || !Array.isArray(catalogList)) return null;
  return catalogList.find((e) => e && e.linkedStationId === stationId)
    || catalogList.find((e) => e && e.id === stationId)
    || null;
}

// 从多条事件高亮与目录元数据中汇总去重外链，确保考据链接与博物馆入口不丢失
function collectOverviewLinks(eventHighlights, catalogEntry) {
  const seen = new Set();
  const out = [];
  const pushLink = (name, url, source = 'archive') => {
    if (!isNonEmptyString(url)) return;
    const key = `${url.trim()}::${(name || '').trim()}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push([isNonEmptyString(name) ? name.trim() : '延伸阅读', url.trim(), source]);
  };
  for (const h of eventHighlights || []) {
    for (const pair of h?.links || []) {
      if (Array.isArray(pair) && pair.length >= 2) {
        const resolved = resolveSpecificMuseumLink(pair[0], h?.label || '', pair[1]);
        pushLink(resolved.name, resolved.url, 'highlight');
      }
    }
  }
  for (const item of catalogEntry?.items || []) {
    if (item?.museum?.url) {
      const resolved = resolveSpecificMuseumLink(item.museum.name || `${item.label} · 馆藏`, item.label || '', item.museum.url);
      pushLink(resolved.name, resolved.url, 'museum');
    }
  }
  return out;
}

// 规范化史籍原典引文（支持 { text, source } 对象或纯字符串）
function normalizeClassicQuote(...candidates) {
  for (const c of candidates) {
    if (!c) continue;
    if (typeof c === 'object') {
      const text = isNonEmptyString(c.text) ? c.text.trim() : '';
      const source = isNonEmptyString(c.source) ? c.source.trim() : '';
      if (text) return { text, source };
    } else if (isNonEmptyString(c)) {
      return { text: c.trim(), source: '' };
    }
  }
  return null;
}

// 将同站的原 category==='event' 热点、站点显式 eventOverview 与 history-catalog 融合为结构化事件导览
function buildEventOverview(st, eventHighlights, catalogEntry) {
  const explicit = (st.eventOverview && typeof st.eventOverview === 'object') ? st.eventOverview : {};
  const firstHighlight = eventHighlights[0] || null;
  const classicQuote = normalizeClassicQuote(
    explicit.classicQuote,
    catalogEntry?.classicQuote,
    st.classicQuote,
  );

  const extractHighlightSection = (pattern) => {
    for (const h of eventHighlights) {
      for (const sec of h?.sections || []) {
        if (Array.isArray(sec) && sec.length >= 2 && pattern.test(String(sec[0] || ''))) {
          if (isNonEmptyString(sec[1])) return sec[1].trim();
        }
      }
    }
    return '';
  };

  const background = [
    explicit.background,
    catalogEntry?.overview,
    st.overview,
    firstHighlight?.lead,
    firstHighlight?.sections?.[0]?.[1],
    st.quote,
    st.dwell,
    st.subtitle,
  ].find(isNonEmptyString)?.trim() || '';

  const impact = [
    explicit.impact,
    catalogEntry?.impact,
    st.impact,
    extractHighlightSection(/为什么重要|意义|影响|转折|余波|结果/),
    st.quote,
    st.dwell,
  ].find(isNonEmptyString)?.trim() || '';

  const causedBy = uniqStringList([
    ...(Array.isArray(explicit.causedBy) ? explicit.causedBy : (explicit.causedBy ? [explicit.causedBy] : [])),
    ...(Array.isArray(st.causedBy) ? st.causedBy : (st.causedBy ? [st.causedBy] : [])),
    ...(Array.isArray(catalogEntry?.causedBy) ? catalogEntry.causedBy : (catalogEntry?.causedBy ? [catalogEntry.causedBy] : [])),
  ]);

  const ledTo = uniqStringList([
    ...(Array.isArray(explicit.ledTo) ? explicit.ledTo : (explicit.ledTo ? [explicit.ledTo] : [])),
    ...(Array.isArray(st.ledTo) ? st.ledTo : (st.ledTo ? [st.ledTo] : [])),
    ...(Array.isArray(catalogEntry?.ledTo) ? catalogEntry.ledTo : (catalogEntry?.ledTo ? [catalogEntry.ledTo] : [])),
  ]);

  const links = collectOverviewLinks(eventHighlights, catalogEntry);

  return {
    background,
    impact,
    classicQuote,
    causedBy,
    ledTo,
    highlights: eventHighlights,
    links,
  };
}

// 将站点内热点严格执行「事件归导览，卷内仅留人/物/景」归口（多次重编译 100% 幂等）
function partitionStationHotspots(st, catalogEntry) {
  const stageHotspots = [];
  const eventHighlights = [];
  const seenStage = new Set();
  const seenEvent = new Set();

  const pushEventHighlight = (item) => {
    if (!item || typeof item !== 'object') return;
    const key = isNonEmptyString(item.label) ? item.label.trim() : JSON.stringify(item);
    if (seenEvent.has(key)) return;
    seenEvent.add(key);
    eventHighlights.push({
      ...item,
      category: 'event',
    });
  };

  // 先保留站点显式声明的 eventHighlights（防止 override 重编译丢失原事件考据）
  for (const h of st.eventHighlights || []) {
    pushEventHighlight(h);
  }

  for (const rawSpot of st.hotspots || []) {
    if (!rawSpot || typeof rawSpot !== 'object') continue;
    const cat = resolveHotspotCategory(rawSpot);
    if (cat === 'event') {
      pushEventHighlight(rawSpot);
      continue;
    }
    const normalizedCat = STAGE_HOTSPOT_CATEGORIES.has(cat) ? cat : 'object';
    const key = isNonEmptyString(rawSpot.label) ? `${normalizedCat}::${rawSpot.label.trim()}` : '';
    if (key && seenStage.has(key)) continue;
    if (key) seenStage.add(key);
    stageHotspots.push({
      ...rawSpot,
      category: normalizedCat,
    });
  }

  const eventOverview = buildEventOverview(st, eventHighlights, catalogEntry);
  return { stageHotspots, eventHighlights, eventOverview };
}

export function compileRegistry() {
  if (state.compiled) return state.compiledList;

  const catalogList = getHistoryEventCatalog();

  const base = state.stations
    .filter((s) => !s.insertAfter && !s.insertBefore)
    .sort((a, b) => {
      if (a.act !== b.act) return a.act - b.act;
      return String(a.id).localeCompare(String(b.id), 'en', { numeric: true });
    });
  const anchored = state.stations.filter((s) => s.insertAfter || s.insertBefore);
  const ordered = insertWithAnchors(base, anchored);

  // 合并所有针对已有站点的 patch（例如给某个朝代追加新历史事件 beat 或事件导览信息）
  const merged = ordered.map((st) => {
    const patches = state.patches.get(st.id);
    if (!patches || patches.length === 0) return st;
    const copy = { ...st, beats: [...(st.beats || [])] };
    for (const p of patches) {
      if (Array.isArray(p.extraBeats)) copy.beats.push(...p.extraBeats);
      if (Array.isArray(p.hotspots)) {
        copy.hotspots = p.hotspots;
      }
      if (Array.isArray(p.extraHotspots)) {
        copy.hotspots = [...(copy.hotspots || []), ...p.extraHotspots];
      }
      if (Array.isArray(p.eventHighlights)) {
        copy.eventHighlights = [...(copy.eventHighlights || []), ...p.eventHighlights];
      }
      if (p.eventOverview && typeof p.eventOverview === 'object') {
        copy.eventOverview = { ...(copy.eventOverview || {}), ...p.eventOverview };
      }
      if (isNonEmptyString(p.dynastyId)) copy.dynastyId = p.dynastyId.trim();
      if (typeof p.yearSort === 'number' && Number.isFinite(p.yearSort)) copy.yearSort = p.yearSort;
      if (isNonEmptyString(p.overview)) copy.overview = p.overview.trim();
      if (isNonEmptyString(p.impact)) copy.impact = p.impact.trim();
      if (Array.isArray(p.causedBy)) copy.causedBy = p.causedBy;
      if (Array.isArray(p.ledTo)) copy.ledTo = p.ledTo;
      if (Array.isArray(p.cast)) {
        copy.cast = [...(copy.cast || []), ...p.cast];
      }
      if (p.hamster && typeof p.hamster === 'object') {
        copy.hamster = { ...(copy.hamster || {}), ...p.hamster };
      }
      if (p.hamsterPatch && typeof p.hamsterPatch === 'object') {
        copy.hamster = { ...(copy.hamster || {}), ...p.hamsterPatch };
      }
      if (p.region) copy.region = p.region;
      if (p.dwell) copy.dwell = p.dwell;
      if (Array.isArray(p.tags)) copy.tags = p.tags;
      if (Array.isArray(p.controls)) copy.controls = p.controls;
      if (p.quote) copy.quote = p.quote;
      if (p.audio) copy.audio = p.audio;
      if (isPositiveFinite(p.panoramaWidth)) copy.panoramaWidth = p.panoramaWidth;
      if (isPositiveFinite(p.tourWeight)) copy.tourWeight = p.tourWeight;
      if (typeof p.lengthTier === 'string' && p.lengthTier) copy.lengthTier = p.lengthTier;
    }
    return copy;
  });

  // 若有快闪事件，按 insertAfter 挂载到对应站点后面（或作为轻站参与巡游）
  const flashByAfter = new Map();
  for (const fe of state.flashEvents) {
    const key = fe.insertAfter || '__end__';
    const arr = flashByAfter.get(key) || [];
    arr.push({
      ...fe,
      isFlash: true,
      act: fe.act || 1,
      tourWeight: fe.tourWeight || 0.35,
      dwell: fe.quote || fe.description || '',
      beats: fe.beats || [],
      hotspots: fe.hotspots || [],
    });
    flashByAfter.set(key, arr);
  }

  const finalList = [];
  for (const st of merged) {
    finalList.push(st);
    const attached = flashByAfter.get(st.id);
    if (attached) {
      for (const fe of attached) {
        finalList.push({ ...fe, act: st.act });
      }
    }
  }
  const tailFlash = flashByAfter.get('__end__');
  if (tailFlash) finalList.push(...tailFlash);

  // 编号、映射一级朝代、归口人/物/景舞台热点、融合事件导览并标准化 beats
  let mainCounter = 0;
  state.compiledList = finalList.map((st, idx) => {
    if (!st.isFlash) mainCounter++;
    const dynastyId = resolveStationDynastyId(st, idx);
    const dynasty = getDynastyById(dynastyId) || DYNASTIES[0];
    const resolvedAct = Number.isFinite(Number(st.act))
      ? Number(st.act)
      : (dynasty?.act || DYNASTY_DEFAULT_ACT[dynastyId] || 1);
    const actInfo = ACTS.find((a) => a.num === resolvedAct) || ACTS[0];
    const catalogEntry = findCatalogEntryForStation(st.id, catalogList);

    const layoutDefaults = st.isFlash
      ? { panoramaWidth: 2560, tourWeight: 0.35, tier: 'S' }
      : getStationLayoutDefaults(st.id);
    const panoramaWidth = isPositiveFinite(st.panoramaWidth)
      ? st.panoramaWidth
      : layoutDefaults.panoramaWidth;
    const tourWeight = isPositiveFinite(st.tourWeight)
      ? st.tourWeight
      : layoutDefaults.tourWeight;
    const lengthTier = (typeof st.lengthTier === 'string' && st.lengthTier)
      ? st.lengthTier
      : layoutDefaults.tier;

    const yearSort = (typeof st.yearSort === 'number' && Number.isFinite(st.yearSort))
      ? st.yearSort
      : (typeof catalogEntry?.yearSort === 'number' && Number.isFinite(catalogEntry.yearSort))
        ? catalogEntry.yearSort
        : parseYearSort(st.yearLabel, (DYNASTY_BASE_YEAR_SORT[dynastyId] ?? 0) + idx * 0.01);

    const normalizedBeats = (st.beats && st.beats.length > 0)
      ? st.beats
      : [{
          id: 'main',
          label: st.mood === 'turbulent' ? '历史风云' : '盛世风貌',
          mood: st.mood || 'prosperous',
          audioId: st.audio?.main || null,
          paramTarget: st.defaultParam ?? 0.5,
        }];

    const { stageHotspots, eventHighlights, eventOverview } = partitionStationHotspots(st, catalogEntry);

    return {
      ...st,
      act: resolvedAct,
      dynastyId,
      dynastyName: dynasty?.name || actInfo.name,
      catalogEventId: catalogEntry?.id || st.catalogEventId || null,
      catalogTitle: catalogEntry?.title || st.catalogTitle || '',
      yearSort,
      panoramaWidth,
      tourWeight,
      lengthTier,
      index: idx,
      displayNo: st.isFlash ? `⚡${mainCounter}` : String(mainCounter).padStart(2, '0'),
      mainNumber: mainCounter,
      actName: actInfo.name,
      actKey: actInfo.key,
      beats: normalizedBeats,
      stageHotspots,
      hotspots: stageHotspots,
      eventHighlights,
      eventOverview,
    };
  });

  state.compiled = true;
  return state.compiledList;
}

export function getTimelineStations() {
  if (!state.compiled) return compileRegistry();
  return state.compiledList;
}

// ============================================================================
// 两级目录查询 API（一级目录：20 朝代 → 二级目录：160+ 历史事件）
// ============================================================================

// 将某个一级朝代 ID 解析到 DYNASTIES 中的规范条目（精确匹配 → 编号前缀 → 幕次兜底）
function resolveDynastyForId(rawDynastyId, actFallback) {
  if (isNonEmptyString(rawDynastyId)) {
    const exact = DYNASTIES.find((d) => d.id === rawDynastyId);
    if (exact) return exact;
    const prefix = rawDynastyId.split('-')[0];
    if (prefix) {
      const byPrefix = DYNASTIES.find((d) => d.id.startsWith(`${prefix}-`));
      if (byPrefix) return byPrefix;
    }
  }
  const act = Number(actFallback);
  if (Number.isFinite(act)) {
    const byAct = DYNASTIES.find((d) => d.act === act);
    if (byAct) return byAct;
  }
  return DYNASTIES[0];
}

// 将已编译站点转换为统一的二级事件标准结构（自动融合 history-catalog 元数据）
function buildReadyEventRecord(st, catalogEntry) {
  const dynasty = resolveDynastyForId(st.dynastyId, st.act);
  const eventHighlights = Array.isArray(st.eventHighlights) ? st.eventHighlights : [];
  const eventOverview = st.eventOverview || buildEventOverview(st, eventHighlights, catalogEntry);

  // 融合舞台上的人/物/景与 catalog 中附带的馆藏博物馆外链条目，方便搜索与详情展示
  const MUSEUM_LINK_RE = /博物馆|博物院|纪念馆|美术馆|陈列馆|遗址|故宫|数字敦煌|馆藏|museum/i;
  const stageItems = (st.stageHotspots || st.hotspots || []).map((spot, spotIdx) => {
    const links = (Array.isArray(spot.links) ? spot.links : []).map((pair) => {
      if (!Array.isArray(pair) || pair.length < 2) return pair;
      const r = resolveSpecificMuseumLink(pair[0], spot.label || '', pair[1]);
      return [r.name, r.url];
    });
    const museumPair = links.find((pair) => Array.isArray(pair) && pair.length >= 2 && MUSEUM_LINK_RE.test(`${pair[0] || ''} ${pair[1] || ''}`));
    return {
      category: resolveHotspotCategory(spot),
      label: spot.label || '',
      brief: spot.lead || spot.sections?.[0]?.[1] || '',
      lead: spot.lead || '',
      sections: spot.sections || [],
      links,
      museum: museumPair
        ? { name: museumPair[0] || '', url: museumPair[1] || '' }
        : null,
      stationId: st.id,
      spotIndex: spotIdx,
      source: 'station',
    };
  });

  const catalogItems = Array.isArray(catalogEntry?.items)
    ? catalogEntry.items.map((item) => ({
        ...item,
        stationId: st.id,
        source: 'catalog',
      }))
    : [];

  const yearLabel = st.yearLabel || catalogEntry?.yearLabel || dynasty.range || '';

  return {
    id: st.id,
    eventId: st.id,
    catalogEventId: catalogEntry?.id || st.catalogEventId || null,
    stationId: st.id,
    linkedStationId: st.id,
    dynastyId: dynasty.id,
    dynastyName: dynasty.name,
    dynastyNum: dynasty.num,
    act: st.act,
    actKey: st.actKey,
    title: (catalogEntry?.title && catalogEntry.title.trim()) || st.title || st.id,
    stationTitle: st.title || '',
    catalogTitle: catalogEntry?.title || '',
    subtitle: st.subtitle || '',
    yearLabel,
    yearSort: (typeof catalogEntry?.yearSort === 'number' && Number.isFinite(catalogEntry.yearSort))
      ? catalogEntry.yearSort
      : (typeof st.yearSort === 'number' && Number.isFinite(st.yearSort) ? st.yearSort : parseYearSort(yearLabel, st.index * 100)),
    region: st.region || catalogEntry?.region || '',
    mood: st.mood || catalogEntry?.mood || 'prosperous',
    overview: eventOverview.background,
    impact: eventOverview.impact,
    classicQuote: eventOverview.classicQuote || normalizeClassicQuote(catalogEntry?.classicQuote, st?.classicQuote),
    causedBy: eventOverview.causedBy,
    ledTo: eventOverview.ledTo,
    status: 'ready',
    stationIndex: st.index,
    displayNo: st.displayNo,
    quote: st.quote || st.dwell || '',
    tags: Array.isArray(st.tags) ? [...st.tags] : [],
    items: [...stageItems, ...catalogItems],
    eventHighlights,
    eventOverview,
    station: st,
  };
}

// 将规划中的历史事件目录条目转换为统一结构
function buildPlannedEventRecord(entry) {
  const dynasty = resolveDynastyForId(entry.dynastyId, entry.act);
  const yearLabel = entry.yearLabel || dynasty.range || '';
  const yearSort = (typeof entry.yearSort === 'number' && Number.isFinite(entry.yearSort))
    ? entry.yearSort
    : parseYearSort(yearLabel, DYNASTY_BASE_YEAR_SORT[dynasty.id] ?? 0);
  const items = Array.isArray(entry.items)
    ? entry.items.map((item) => {
        const resolvedMuseum = item?.museum?.url
          ? (() => {
              const r = resolveSpecificMuseumLink(item.museum.name || '', item.label || '', item.museum.url);
              return { name: r.name, url: r.url };
            })()
          : item?.museum;
        return {
          ...item,
          category: STAGE_HOTSPOT_CATEGORIES.has(item?.category) ? item.category : 'object',
          museum: resolvedMuseum,
          stationId: null,
          source: 'catalog',
        };
      })
    : [];

  return {
    id: entry.id,
    eventId: entry.id,
    catalogEventId: entry.id,
    stationId: null,
    linkedStationId: null,
    dynastyId: dynasty.id,
    dynastyName: dynasty.name,
    dynastyNum: dynasty.num,
    act: dynasty.act || DYNASTY_DEFAULT_ACT[dynasty.id] || 1,
    actKey: (ACTS.find((a) => a.num === (dynasty.act || DYNASTY_DEFAULT_ACT[dynasty.id])) || ACTS[0]).key,
    title: entry.title || entry.id,
    catalogTitle: entry.title || '',
    subtitle: entry.subtitle || '',
    yearLabel,
    yearSort,
    region: entry.region || '',
    mood: entry.mood || 'prosperous',
    overview: entry.overview || '',
    impact: entry.impact || '',
    classicQuote: normalizeClassicQuote(entry.classicQuote),
    causedBy: uniqStringList(entry.causedBy),
    ledTo: uniqStringList(entry.ledTo),
    status: 'planned',
    stationIndex: -1,
    displayNo: '',
    quote: entry.quote || '',
    tags: Array.isArray(entry.tags) ? [...entry.tags] : [],
    items,
    eventHighlights: [],
    eventOverview: {
      background: entry.overview || '',
      impact: entry.impact || '',
      classicQuote: normalizeClassicQuote(entry.classicQuote),
      causedBy: uniqStringList(entry.causedBy),
      ledTo: uniqStringList(entry.ledTo),
      highlights: [],
      links: collectOverviewLinks([], entry),
    },
    station: null,
  };
}

// 构建全量二级事件索引（已上线站点 + 目录规划事件智能去重合并）
function buildEventIndex() {
  const stations = getTimelineStations();
  const catalogList = getHistoryEventCatalog();
  const matchedCatalogIds = new Set();

  const readyEvents = [];
  for (const st of stations) {
    const catalogEntry = findCatalogEntryForStation(st.id, catalogList);
    if (catalogEntry?.id) matchedCatalogIds.add(catalogEntry.id);
    readyEvents.push(buildReadyEventRecord(st, catalogEntry));
  }

  const plannedEvents = [];
  for (const entry of catalogList) {
    if (!entry || !isNonEmptyString(entry.id)) continue;
    if (matchedCatalogIds.has(entry.id)) continue;
    if (isNonEmptyString(entry.linkedStationId) && stations.some((s) => s.id === entry.linkedStationId)) {
      continue;
    }
    plannedEvents.push(buildPlannedEventRecord(entry));
  }

  const byId = new Map();
  const aliasToId = new Map();
  const allEvents = [...readyEvents, ...plannedEvents];

  for (const ev of allEvents) {
    byId.set(ev.id, ev);
    if (ev.catalogEventId) aliasToId.set(ev.catalogEventId, ev.id);
    if (ev.stationId) aliasToId.set(ev.stationId, ev.id);
  }

  return { stations, readyEvents, plannedEvents, allEvents, byId, aliasToId };
}

export function getStationsByDynasty(dynastyId) {
  const stations = getTimelineStations();
  if (!isNonEmptyString(dynastyId)) return [];
  const targetDynasty = resolveDynastyForId(dynastyId);
  return stations.filter((st) => resolveDynastyForId(st.dynastyId, st.act).id === targetDynasty.id);
}

/**
 * 获取全部 20 个一级朝代及其挂载的二级历史事件列表
 * @param {object} [options]
 * @param {string[]|Set<string>} [options.visitedEventIds] 已到访事件/站点 ID 集合，用于统计每朝代 visitedCount
 */
export function getDynastiesWithEvents(options = {}) {
  const { readyEvents, plannedEvents } = buildEventIndex();
  const visitedRaw = options?.visitedEventIds;
  const visitedSet = visitedRaw instanceof Set
    ? visitedRaw
    : new Set(Array.isArray(visitedRaw) ? visitedRaw : []);

  const readyByDynasty = new Map();
  for (const ev of readyEvents) {
    const arr = readyByDynasty.get(ev.dynastyId) || [];
    arr.push(ev);
    readyByDynasty.set(ev.dynastyId, arr);
  }

  const plannedByDynasty = new Map();
  for (const ev of plannedEvents) {
    const arr = plannedByDynasty.get(ev.dynastyId) || [];
    arr.push(ev);
    plannedByDynasty.set(ev.dynastyId, arr);
  }

  return DYNASTIES.map((dynasty) => {
    const dReady = readyByDynasty.get(dynasty.id) || [];
    const dPlanned = plannedByDynasty.get(dynasty.id) || [];
    const combined = [...dReady, ...dPlanned].sort((a, b) => {
      const ya = Number.isFinite(a.yearSort) ? a.yearSort : 0;
      const yb = Number.isFinite(b.yearSort) ? b.yearSort : 0;
      if (ya !== yb) return ya - yb;
      if (a.status !== b.status) return a.status === 'ready' ? -1 : 1;
      return (a.stationIndex >= 0 ? a.stationIndex : 9999) - (b.stationIndex >= 0 ? b.stationIndex : 9999);
    });

    const stations = dReady
      .slice()
      .sort((a, b) => a.stationIndex - b.stationIndex)
      .map((ev) => ev.station)
      .filter(Boolean);

    let visitedCount = 0;
    for (const ev of dReady) {
      if (
        visitedSet.has(ev.id)
        || visitedSet.has(ev.stationId)
        || (ev.catalogEventId && visitedSet.has(ev.catalogEventId))
      ) {
        visitedCount++;
      }
    }

    return {
      ...dynasty,
      events: combined,
      readyEvents: dReady.slice().sort((a, b) => a.stationIndex - b.stationIndex),
      plannedEvents: dPlanned,
      stations,
      readyCount: dReady.length,
      totalCount: combined.length,
      visitedCount,
    };
  });
}

/**
 * 按二级事件 ID（已上线 station.id 或规划事件 catalogEvent.id）查询完整导览信息
 */
export function getEventCatalogItem(eventId) {
  if (!isNonEmptyString(eventId)) return null;
  const { byId, aliasToId } = buildEventIndex();
  if (byId.has(eventId)) return byId.get(eventId);
  const canonical = aliasToId.get(eventId);
  return canonical ? (byId.get(canonical) || null) : null;
}

/**
 * 按二级事件 ID 查找对应已上线站点；若该事件尚未上线则返回 null
 */
export function findStationByEventId(eventId) {
  if (!isNonEmptyString(eventId)) return null;
  const stations = getTimelineStations();
  const direct = stations.find((s) => s.id === eventId);
  if (direct) return direct;
  const item = getEventCatalogItem(eventId);
  if (item && item.stationId) {
    return stations.find((s) => s.id === item.stationId) || null;
  }
  return null;
}

/**
 * 跨 20 朝代、160+ 历史事件、所有人/物/景名称与博物馆名称的实时关键词检索
 * @param {string} query
 * @returns {{ events: Array, items: Array }}
 */
export function searchHistoryAtlas(query) {
  const raw = String(query || '').trim();
  if (!raw) return { events: [], items: [] };

  const tokens = raw.toLowerCase().split(/\s+/).filter(Boolean);
  if (!tokens.length) return { events: [], items: [] };

  const { allEvents } = buildEventIndex();
  const matchedEvents = [];
  const matchedItems = [];
  const seenItemKeys = new Set();

  const scoreText = (haystack, token, exactWeight = 10, prefixWeight = 6, containsWeight = 3) => {
    if (!haystack) return 0;
    const idx = haystack.indexOf(token);
    if (idx === -1) return 0;
    if (haystack === token) return exactWeight;
    if (idx === 0) return prefixWeight;
    return containsWeight;
  };

  for (const ev of allEvents) {
    const titleL = String(ev.title || '').toLowerCase();
    const catalogTitleL = String(ev.catalogTitle || '').toLowerCase();
    const subL = String(ev.subtitle || '').toLowerCase();
    const dynastyL = String(ev.dynastyName || '').toLowerCase();
    const yearL = String(ev.yearLabel || '').toLowerCase();
    const regionL = String(ev.region || '').toLowerCase();
    const overviewL = String(ev.overview || '').toLowerCase();
    const impactL = String(ev.impact || '').toLowerCase();
    const quoteL = String(ev.quote || '').toLowerCase();
    const classicQuoteL = ev.classicQuote
      ? `${ev.classicQuote.text || ''} ${ev.classicQuote.source || ''}`.toLowerCase()
      : '';
    const tagsL = (ev.tags || []).join(' ').toLowerCase();
    const highlightsL = (ev.eventHighlights || [])
      .map((h) => `${h?.label || ''} ${h?.lead || ''}`)
      .join(' ')
      .toLowerCase();

    let score = 0;
    let allMatched = true;
    let matchReason = '';

    for (const tk of tokens) {
      let tkScore = 0;
      let reason = '';
      const sTitle = Math.max(
        scoreText(titleL, tk, 40, 28, 18),
        scoreText(catalogTitleL, tk, 40, 28, 18),
      );
      if (sTitle > tkScore) { tkScore = sTitle; reason = '事件标题'; }
      const sDynasty = scoreText(dynastyL, tk, 26, 20, 14);
      if (sDynasty > tkScore) { tkScore = sDynasty; reason = '所属朝代'; }
      const sYear = scoreText(yearL, tk, 20, 16, 12);
      if (sYear > tkScore) { tkScore = sYear; reason = '年代'; }
      const sRegion = scoreText(regionL, tk, 18, 14, 10);
      if (sRegion > tkScore) { tkScore = sRegion; reason = '地域'; }
      const sTags = scoreText(tagsL, tk, 16, 12, 8);
      if (sTags > tkScore) { tkScore = sTags; reason = '关键词标签'; }
      const sHighlights = scoreText(highlightsL, tk, 16, 12, 9);
      if (sHighlights > tkScore) { tkScore = sHighlights; reason = '事件脉络节点'; }
      const sSub = scoreText(subL, tk, 14, 10, 7);
      if (sSub > tkScore) { tkScore = sSub; reason = '副标题'; }
      const sOver = scoreText(overviewL, tk, 10, 8, 5);
      if (sOver > tkScore) { tkScore = sOver; reason = '事件始末'; }
      const sImpact = scoreText(impactL, tk, 10, 8, 5);
      if (sImpact > tkScore) { tkScore = sImpact; reason = '历史影响'; }
      const sClassicQuote = scoreText(classicQuoteL, tk, 14, 10, 7);
      if (sClassicQuote > tkScore) { tkScore = sClassicQuote; reason = '史籍原典'; }
      const sQuote = scoreText(quoteL, tk, 8, 6, 4);
      if (sQuote > tkScore) { tkScore = sQuote; reason = '题记'; }

      if (tkScore <= 0) {
        allMatched = false;
        break;
      }
      score += tkScore;
      if (!matchReason) matchReason = reason;
    }

    if (allMatched) {
      if (ev.status === 'ready') score += 6;
      matchedEvents.push({
        id: ev.id,
        eventId: ev.eventId,
        catalogEventId: ev.catalogEventId,
        stationId: ev.stationId,
        dynastyId: ev.dynastyId,
        dynastyName: ev.dynastyName,
        title: ev.title,
        yearLabel: ev.yearLabel,
        yearSort: ev.yearSort,
        region: ev.region,
        mood: ev.mood,
        status: ev.status,
        stationIndex: ev.stationIndex,
        overview: ev.overview,
        impact: ev.impact,
        matchReason,
        _score: score,
      });
    }

    // 同步检索该事件下所有人 / 物 / 景考据条目与博物馆外链名称
    for (const item of ev.items || []) {
      const labelL = String(item.label || '').toLowerCase();
      const briefL = String(item.brief || item.lead || '').toLowerCase();
      const museumNameL = String(item.museum?.name || '').toLowerCase();
      const museumUrlL = String(item.museum?.url || '').toLowerCase();
      const catLabel = item.category === 'person' ? '人物' : item.category === 'scene' ? '场景地标' : '文物器物';

      let itemScore = 0;
      let itemAllMatched = true;
      for (const tk of tokens) {
        let tkScore = 0;
        const sLabel = scoreText(labelL, tk, 45, 30, 20);
        if (sLabel > tkScore) tkScore = sLabel;
        const sMuseum = scoreText(museumNameL, tk, 36, 26, 18);
        if (sMuseum > tkScore) tkScore = sMuseum;
        const sBrief = scoreText(briefL, tk, 14, 10, 6);
        if (sBrief > tkScore) tkScore = sBrief;
        const sUrl = scoreText(museumUrlL, tk, 8, 6, 4);
        if (sUrl > tkScore) tkScore = sUrl;
        // 支持直接搜「博物馆」「馆藏」命中全部带博物馆外链的条目
        if (item.museum?.url && ('博物馆'.includes(tk) || '馆藏'.includes(tk) || 'museum'.includes(tk))) {
          tkScore = Math.max(tkScore, 12);
        }
        if (tkScore <= 0) {
          itemAllMatched = false;
          break;
        }
        itemScore += tkScore;
      }

      if (itemAllMatched) {
        const dedupKey = `${ev.id}::${item.label || ''}::${item.museum?.url || ''}`;
        if (seenItemKeys.has(dedupKey)) continue;
        seenItemKeys.add(dedupKey);
        if (ev.status === 'ready') itemScore += 5;
        matchedItems.push({
          stationId: ev.stationId,
          eventId: ev.id,
          eventTitle: ev.title,
          dynastyId: ev.dynastyId,
          dynastyName: ev.dynastyName,
          yearLabel: ev.yearLabel,
          category: item.category || 'object',
          categoryLabel: catLabel,
          label: item.label || '',
          brief: item.brief || item.lead || '',
          museum: item.museum || null,
          status: ev.status,
          stationIndex: ev.stationIndex,
          spotIndex: typeof item.spotIndex === 'number' ? item.spotIndex : -1,
          _score: itemScore,
        });
      }
    }
  }

  matchedEvents.sort((a, b) => (b._score - a._score) || (a.yearSort - b.yearSort));
  matchedItems.sort((a, b) => (b._score - a._score) || (a.stationIndex - b.stationIndex));

  return {
    events: matchedEvents.map(({ _score, ...rest }) => rest),
    items: matchedItems.map(({ _score, ...rest }) => rest),
  };
}
