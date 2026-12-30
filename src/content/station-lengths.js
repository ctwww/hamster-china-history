// 全 25 站动态游览长度（L/M/S 三档）与巡游权重配置表
// 基准屏宽 STAGE_W = 1280px：L 宏篇大站 7~8 屏、M 标准中站 4~5 屏、S 精炼短站 2~3 屏

const SCREEN_W = 1280;

export const STATION_TIERS = Object.freeze({
  L: Object.freeze({
    label: '宏篇大站',
    screens: '7~8',
    panoramaRange: Object.freeze([7 * SCREEN_W, 8 * SCREEN_W]),
    stations: Object.freeze([
      Object.freeze({ id: '13-tang-changan', screens: 8, panoramaWidth: 8 * SCREEN_W, tourWeight: 2.0 }),
      Object.freeze({ id: '15-beisong', screens: 8, panoramaWidth: 8 * SCREEN_W, tourWeight: 1.9 }),
      Object.freeze({ id: '08-chibi', screens: 7, panoramaWidth: 7 * SCREEN_W, tourWeight: 1.8 }),
      Object.freeze({ id: '25-kaiguo', screens: 7, panoramaWidth: 7 * SCREEN_W, tourWeight: 1.8 }),
      Object.freeze({ id: '05-qin', screens: 7, panoramaWidth: 7 * SCREEN_W, tourWeight: 1.7 }),
    ]),
  }),
  M: Object.freeze({
    label: '标准中站',
    screens: '4~5',
    panoramaRange: Object.freeze([4 * SCREEN_W, 5 * SCREEN_W]),
    stations: Object.freeze([
      Object.freeze({ id: '02-xiashang', screens: 5, panoramaWidth: 5 * SCREEN_W, tourWeight: 1.15 }),
      Object.freeze({ id: '04-zhanguo', screens: 5, panoramaWidth: 5 * SCREEN_W, tourWeight: 1.2 }),
      Object.freeze({ id: '06-xihan', screens: 5, panoramaWidth: 5 * SCREEN_W, tourWeight: 1.2 }),
      Object.freeze({ id: '12-zhenguan', screens: 5, panoramaWidth: 5 * SCREEN_W, tourWeight: 1.2 }),
      Object.freeze({ id: '14-an-lushan', screens: 5, panoramaWidth: 5 * SCREEN_W, tourWeight: 1.25 }),
      Object.freeze({ id: '16-songyang', screens: 5, panoramaWidth: 5 * SCREEN_W, tourWeight: 1.15 }),
      Object.freeze({ id: '17-ming-zhenghe', screens: 5, panoramaWidth: 5 * SCREEN_W, tourWeight: 1.2 }),
      Object.freeze({ id: '18-ming-jiangnan', screens: 5, panoramaWidth: 5 * SCREEN_W, tourWeight: 1.15 }),
      Object.freeze({ id: '19-jiashen', screens: 4, panoramaWidth: 4 * SCREEN_W, tourWeight: 1.05 }),
      Object.freeze({ id: '21-wanqing', screens: 5, panoramaWidth: 5 * SCREEN_W, tourWeight: 1.2 }),
      Object.freeze({ id: '24-kangzhan', screens: 5, panoramaWidth: 5 * SCREEN_W, tourWeight: 1.2 }),
    ]),
  }),
  S: Object.freeze({
    label: '精炼短站',
    screens: '2~3',
    panoramaRange: Object.freeze([2 * SCREEN_W, 3 * SCREEN_W]),
    stations: Object.freeze([
      Object.freeze({ id: '01-sanhuang', screens: 3, panoramaWidth: 3 * SCREEN_W, tourWeight: 0.65 }),
      Object.freeze({ id: '03-xizhou', screens: 3, panoramaWidth: 3 * SCREEN_W, tourWeight: 0.70 }),
      Object.freeze({ id: '07-donghan', screens: 3, panoramaWidth: 3 * SCREEN_W, tourWeight: 0.65 }),
      Object.freeze({ id: '09-lanting', screens: 2, panoramaWidth: 2 * SCREEN_W, tourWeight: 0.55 }),
      Object.freeze({ id: '10-dunhuang', screens: 3, panoramaWidth: 3 * SCREEN_W, tourWeight: 0.75 }),
      Object.freeze({ id: '11-sui', screens: 3, panoramaWidth: 3 * SCREEN_W, tourWeight: 0.65 }),
      Object.freeze({ id: '20-qing-liyuan', screens: 3, panoramaWidth: 3 * SCREEN_W, tourWeight: 0.70 }),
      Object.freeze({ id: '22-xinhai', screens: 3, panoramaWidth: 3 * SCREEN_W, tourWeight: 0.70 }),
      Object.freeze({ id: '23-wusi', screens: 3, panoramaWidth: 3 * SCREEN_W, tourWeight: 0.70 }),
    ]),
  }),
});

export const DEFAULT_STATION_LAYOUT = Object.freeze({
  tier: 'M',
  screens: 5,
  panoramaWidth: 5 * SCREEN_W,
  tourWeight: 1.0,
});

// 按站点 ID 建立快速查询索引
const STATION_LAYOUT_MAP = new Map();
for (const [tierKey, tierGroup] of Object.entries(STATION_TIERS)) {
  for (const item of tierGroup.stations) {
    STATION_LAYOUT_MAP.set(item.id, Object.freeze({
      tier: tierKey,
      screens: item.screens,
      panoramaWidth: item.panoramaWidth,
      tourWeight: item.tourWeight,
    }));
  }
}

// 获取指定站点的默认长卷尺寸、巡游权重与长度分级（未知扩展站回落至标准中站）
export function getStationLayoutDefaults(stationId) {
  const found = stationId ? STATION_LAYOUT_MAP.get(stationId) : null;
  return found ? { ...found } : { ...DEFAULT_STATION_LAYOUT };
}
