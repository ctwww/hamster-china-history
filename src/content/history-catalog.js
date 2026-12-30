// 《仓鼠骑游中国史》全史总目库聚合入口（四类统一铁律重编版）
// 结构：20 个一级朝代/时期（DYNASTIES） → 321 个二级纯粹原子历史事件（HISTORY_EVENT_CATALOG）
// 分卷模块（src/content/catalog/）：
//   - dynasties.js           : 20 个一级朝代/时期
//   - part1-ancient.js       : 朝代 01～09（上古～东汉，104 事件，锚定 7 主站）
//   - part2-medieval.js      : 朝代 10～16（三国～元，105 事件，锚定 9 主站）
//   - part3-late-imperial.js : 朝代 17～18（明～清，52 事件，锚定 4 主站）
//   - part4-modern.js        : 朝代 19～20（晚清与民国、抗战与新中国，60 事件，锚定 5 主站）
// 考据原则：
// 1. 零「event」标签：每个二级节点即是一件完整历史事件，具备清晰的起承转合与因果脉络（causedBy / ledTo）；
// 2. 每个事件内包含 3~5 条具体考据条目，严格限定为「person（人）」「object（物）」「scene（景）」三类；
// 3. 每条考据均附真实权威中国国家级/省级博物馆或专题纪念馆官方网址；
// 4. 全部 25 个已上线站点（01-sanhuang ~ 25-kaiguo）100% 精准锚定，支持直达巡游；
// 5. 纯零依赖原生 ESM 模块，兼容浏览器直载与 Node 校验。

import { DYNASTIES } from './catalog/dynasties.js';
import { PART1_ANCIENT_EVENTS } from './catalog/part1-ancient.js';
import { PART2_MEDIEVAL_EVENTS } from './catalog/part2-medieval.js';
import { PART3_LATE_IMPERIAL_EVENTS } from './catalog/part3-late-imperial.js';
import { PART4_MODERN_EVENTS } from './catalog/part4-modern.js';

export { DYNASTIES };

export const HISTORY_EVENT_CATALOG = [
  ...PART1_ANCIENT_EVENTS,
  ...PART2_MEDIEVAL_EVENTS,
  ...PART3_LATE_IMPERIAL_EVENTS,
  ...PART4_MODERN_EVENTS,
];

// ============================================================================
// 零依赖纯查询辅助函数（方便目录树、时间轴、站点直达与统计面板调用）
// ============================================================================

const DYNASTY_MAP = new Map(DYNASTIES.map((d) => [d.id, d]));
const EVENT_MAP = new Map(HISTORY_EVENT_CATALOG.map((ev) => [ev.id, ev]));
const STATION_EVENT_MAP = new Map(
  HISTORY_EVENT_CATALOG.filter((ev) => Boolean(ev.linkedStationId)).map((ev) => [ev.linkedStationId, ev])
);

export function getDynastyById(dynastyId) {
  return DYNASTY_MAP.get(dynastyId) || null;
}

export function getEventsByDynasty(dynastyId) {
  return HISTORY_EVENT_CATALOG.filter((ev) => ev.dynastyId === dynastyId);
}

export function getEventById(eventId) {
  return EVENT_MAP.get(eventId) || null;
}

export function getEventByStationId(stationId) {
  return STATION_EVENT_MAP.get(stationId) || null;
}

export function getCatalogStats() {
  const byDynasty = {};
  const byMood = { prosperous: 0, turbulent: 0, dawn: 0 };
  const byCategory = { person: 0, object: 0, scene: 0 };
  let readyEvents = 0;
  let plannedEvents = 0;
  let totalItems = 0;
  const uniqueMuseums = new Set();

  for (const d of DYNASTIES) {
    byDynasty[d.id] = { name: d.name, fullName: d.fullName, act: d.act, count: 0, readyCount: 0 };
  }
  for (const ev of HISTORY_EVENT_CATALOG) {
    if (byDynasty[ev.dynastyId]) {
      byDynasty[ev.dynastyId].count += 1;
      if (ev.status === 'ready') byDynasty[ev.dynastyId].readyCount += 1;
    }
    if (ev.status === 'ready') readyEvents += 1;
    else plannedEvents += 1;
    if (ev.mood && Object.prototype.hasOwnProperty.call(byMood, ev.mood)) {
      byMood[ev.mood] += 1;
    }
    for (const item of ev.items || []) {
      totalItems += 1;
      if (item.category && Object.prototype.hasOwnProperty.call(byCategory, item.category)) {
        byCategory[item.category] += 1;
      }
      if (item.museum?.url) uniqueMuseums.add(item.museum.url);
    }
  }

  return {
    dynastyCount: DYNASTIES.length,
    eventCount: HISTORY_EVENT_CATALOG.length,
    readyEvents,
    plannedEvents,
    totalItems,
    byCategory,
    byMood,
    uniqueMuseumCount: uniqueMuseums.size,
    byDynasty,
  };
}
