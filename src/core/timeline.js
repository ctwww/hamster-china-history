// 体验优先的沉浸式自动巡游调度器 + 站内微剧情节拍器（Beats）
// 以舒适观感为先（基准滚动节奏 84 px/s，不强行塞入硬时长），按当前范围（全史 / 单朝代专题）内各站真实长卷长度、
// 起止停驻缓冲与首末站仪式驻留自然计算总时长与 _accBoundaries，支持任意数量事件与 1.0x / 1.5x / 2.0x 倍速
import { STAGE_W } from '../engine/viewport.js';

export const COMFORTABLE_SCROLL_SPEED = 84; // 基准舒适滚动速度（逻辑像素/秒）
export const MIN_COMFORTABLE_SPEED = 72;
export const MAX_COMFORTABLE_SPEED = 96;
export const INTRO_TOUR_SEC = 12; // 首站开篇从容驻留（秒）
export const FINALE_EXTRA_SEC = 25; // 末站压轴礼赞驻留（秒）
const DEFAULT_PANORAMA_W = 7680;
const MIN_TRAVEL_REF = 1280; // 2 屏短站位移基准
const MAX_TRAVEL_REF = 8960; // 8 屏宏篇长卷位移基准

export class TourScheduler {
  constructor(stations) {
    this.allStations = Array.isArray(stations) ? [...stations] : [];
    this.scope = 'all'; // 'all' 全史巡游 | 'dynasty' 单朝代专题巡游
    this.dynastyId = null;
    this.stations = [];
    this._globalIndexMap = [];
    this.active = false;
    this.paused = false;
    this.speed = 1;
    this.elapsed = 0;
    this.stationDurations = [];
    this.stationScrollSpeeds = [];
    this._stationSegments = [];
    this._accBoundaries = [];
    this.totalDuration = 0;
    this.stationLocalProgress = 0; // 当前站 0..1 微剧情进度
    this.activeBeatIdx = 0;
    this.recomputeDurations(this.allStations);
  }

  _buildGlobalIndexMap(subset) {
    const indexById = new Map();
    for (let i = 0; i < this.allStations.length; i++) {
      const st = this.allStations[i];
      if (st && st.id) indexById.set(st.id, i);
    }
    return subset.map((st, localIdx) => {
      if (st && st.id && indexById.has(st.id)) return indexById.get(st.id);
      if (st && typeof st.index === 'number' && Number.isInteger(st.index) && st.index >= 0) {
        return st.index;
      }
      return localIdx;
    });
  }

  // 根据当前 scope / dynastyId 过滤出目标站点子集
  _resolveScopedStations(scope, dynastyId = null, customStations = null) {
    if (Array.isArray(customStations)) {
      return [...customStations];
    }
    if (scope !== 'dynasty') {
      return [...this.allStations];
    }
    if (!dynastyId) {
      return [...this.allStations];
    }
    const filtered = this.allStations.filter((st) => (
      st && (st.dynastyId === dynastyId || st.dynastyName === dynastyId)
    ));
    return filtered;
  }

  // 将子集局部索引换算为全史站点索引（全史模式下与局部索引一致）
  resolveGlobalStationIndex(localIdx) {
    if (!this.stations.length) return 0;
    const clamped = Math.max(0, Math.min(this.stations.length - 1, Math.floor(Number(localIdx) || 0)));
    if (clamped < this._globalIndexMap.length) {
      return this._globalIndexMap[clamped];
    }
    return clamped;
  }

  // 将全史站点索引或站点 ID 换算为当前巡游子集中的局部索引
  resolveLocalStationIndex(stationRef) {
    if (!this.stations.length) return 0;
    if (typeof stationRef === 'string') {
      const idx = this.stations.findIndex((s) => s && s.id === stationRef);
      return idx !== -1 ? idx : 0;
    }
    const num = Number(stationRef);
    if (!Number.isFinite(num)) return 0;
    const floored = Math.floor(num);
    // 全史模式或单朝代模式下优先识别落在当前子集范围内的局部索引
    if (floored >= 0 && floored < this.stations.length) {
      return floored;
    }
    // 超出局部索引范围时，检查是否为全史索引并映射到子集内位置
    const mappedPos = this._globalIndexMap.indexOf(floored);
    if (mappedPos !== -1) return mappedPos;
    return Math.max(0, Math.min(this.stations.length - 1, floored));
  }

  // 体验优先的自然节奏计算：按每站真实可滚动距离（panoramaWidth - STAGE_W）匹配舒适滚速（72~96 px/s），
  // 叠加每站 6~10s 起止停驻缓冲、首站开篇 12s 与末站压轴 25s，自然汇总总时长与 _accBoundaries
  recomputeDurations(stations) {
    const list = Array.isArray(stations) ? stations : [];
    this.stations = list;
    this._globalIndexMap = this._buildGlobalIndexMap(list);

    if (!this.stations.length) {
      this.stationDurations = [];
      this.stationScrollSpeeds = [];
      this._stationSegments = [];
      this._accBoundaries = [];
      this.totalDuration = 0;
      this.elapsed = 0;
      this.stationLocalProgress = 0;
      return;
    }

    const count = this.stations.length;
    const durations = [];
    const scrollSpeeds = [];
    const segments = [];
    const boundaries = [];

    let acc = 0;
    for (let idx = 0; idx < count; idx++) {
      const st = this.stations[idx];
      const pano = (typeof st?.panoramaWidth === 'number' && Number.isFinite(st.panoramaWidth) && st.panoramaWidth > 0)
        ? st.panoramaWidth
        : DEFAULT_PANORAMA_W;
      const travel = Math.max(0, Math.max(STAGE_W, pano) - STAGE_W);

      // 按长卷长度平滑调节滚动速度：围绕基准 84 px/s，短卷略轻快、宏篇长卷略从容，稳落在 72~96 px/s 舒适区间
      const lengthRatio = Math.max(0, Math.min(1, (travel - MIN_TRAVEL_REF) / (MAX_TRAVEL_REF - MIN_TRAVEL_REF)));
      const rawWeight = (typeof st?.tourWeight === 'number' && Number.isFinite(st.tourWeight) && st.tourWeight > 0)
        ? st.tourWeight
        : 1.1;
      const weightFactor = 1 - Math.max(-0.04, Math.min(0.06, (rawWeight - 1.1) * 0.03));
      const speedFactor = 1.12 - lengthRatio * 0.08;
      const scrollSpeed = Math.max(
        MIN_COMFORTABLE_SPEED,
        Math.min(MAX_COMFORTABLE_SPEED, COMFORTABLE_SCROLL_SPEED * speedFactor * weightFactor),
      );

      // 每站 6~10s 从容起止停驻缓冲（双节拍站追加 0.5s 转场呼吸），叠加首站 12s 开篇与末站 25s 压轴驻留
      const hasMultiBeats = Array.isArray(st?.beats) && st.beats.length > 1;
      const dwellSec = st?.isFlash
        ? 6
        : Math.min(10, 6 + lengthRatio * 2.5 + (hasMultiBeats ? 0.5 : 0));
      const introExtra = idx === 0 ? INTRO_TOUR_SEC : 0;
      const finaleExtra = idx === count - 1 ? FINALE_EXTRA_SEC : 0;

      const scrollSec = travel > 0 ? travel / scrollSpeed : 0;
      const dur = introExtra + dwellSec + scrollSec + finaleExtra;

      durations.push(dur);
      scrollSpeeds.push(scrollSpeed);
      segments.push({
        lead: introExtra + dwellSec * 0.35,
        scroll: scrollSec,
        tail: dwellSec * 0.65 + finaleExtra,
        total: dur,
      });

      acc += dur;
      boundaries.push(acc);
    }

    this.stationDurations = durations;
    this.stationScrollSpeeds = scrollSpeeds;
    this._stationSegments = segments;
    this._accBoundaries = boundaries;
    this.totalDuration = Number.isFinite(acc) ? acc : 0;
  }

  // 切换巡游范围（'all' 全史巡游 | 'dynasty' 单朝代专题巡游），并按过滤后的站点子集重算全部时长与边界
  setScope(scope = 'all', dynastyId = null, customStations = null) {
    const normalizedScope = scope === 'dynasty' ? 'dynasty' : 'all';
    const nextDynastyId = normalizedScope === 'dynasty' ? (dynastyId || this.dynastyId || null) : null;
    const scopedStations = this._resolveScopedStations(normalizedScope, nextDynastyId, customStations);

    this.scope = normalizedScope;
    this.dynastyId = nextDynastyId;
    this.recomputeDurations(scopedStations);
    this.elapsed = 0;
    this.stationLocalProgress = 0;
    this.activeBeatIdx = 0;
    return this.stations;
  }

  getScopeInfo() {
    return {
      scope: this.scope,
      dynastyId: this.dynastyId,
      count: this.stations.length,
      totalDuration: this.totalDuration,
      stations: this.stations,
    };
  }

  _activateFromLocalIndex(localIdx, onSwitchStation) {
    if (!this.stations.length) return false;
    const clamped = Math.max(0, Math.min(this.stations.length - 1, localIdx));
    this.active = true;
    this.paused = false;
    this.stationLocalProgress = 0;
    this.activeBeatIdx = 0;

    // 根据当前所在站点位置反推当前范围内已走过时长，方便随时从任意站开启沉浸巡游
    let prefix = 0;
    for (let i = 0; i < clamped && i < this.stationDurations.length; i++) {
      prefix += this.stationDurations[i];
    }
    this.elapsed = Number.isFinite(prefix) ? prefix : 0;

    const globalIdx = this.resolveGlobalStationIndex(clamped);
    if (typeof onSwitchStation === 'function') {
      onSwitchStation(globalIdx, {
        fromTour: true,
        localIdx: clamped,
        globalStationIdx: globalIdx,
        station: this.stations[clamped],
        scope: this.scope,
        dynastyId: this.dynastyId,
      });
    }
    return true;
  }

  // 兼容旧签名 start(stationIdx, onSwitchStation)，同时支持第 3 参数 options 或单对象参数切换全史/单朝代巡游
  start(stationIdxOrOpts = 0, onSwitchStation, options = null) {
    let stationRef = 0;
    let cb = onSwitchStation;
    let opts = options;

    if (stationIdxOrOpts && typeof stationIdxOrOpts === 'object') {
      stationRef = stationIdxOrOpts.stationIdx ?? stationIdxOrOpts.stationId ?? 0;
      cb = typeof onSwitchStation === 'function' ? onSwitchStation : stationIdxOrOpts.onSwitchStation;
      opts = stationIdxOrOpts;
    } else {
      stationRef = stationIdxOrOpts;
    }

    if (opts && (opts.scope || opts.dynastyId || Array.isArray(opts.stations))) {
      const targetScope = opts.scope || (opts.dynastyId ? 'dynasty' : this.scope);
      const changed = this.setScope(targetScope, opts.dynastyId ?? null, opts.stations ?? null);
      if (!changed.length) return false;
    } else if (!this.stations.length && this.allStations.length) {
      this.setScope('all', null);
    }

    if (!this.stations.length) return false;
    const localIdx = this.resolveLocalStationIndex(stationRef);
    return this._activateFromLocalIndex(localIdx, cb);
  }

  // 启动单朝代专题巡游：按目标朝代过滤站点子集，重新计算舒适滚速（~84 px/s）、总时长与 _accBoundaries
  startDynastyTour(dynastyId, startStation = 0, onSwitchStation = null) {
    if (!dynastyId) return false;
    const subset = this.setScope('dynasty', dynastyId);
    if (!subset.length) {
      this.stop();
      return false;
    }
    const localIdx = this.resolveLocalStationIndex(startStation);
    return this._activateFromLocalIndex(localIdx, onSwitchStation);
  }

  stop() {
    this.active = false;
    this.paused = false;
  }

  togglePause() {
    if (!this.active) return false;
    this.paused = !this.paused;
    return this.paused;
  }

  cycleSpeed() {
    const speeds = [1, 1.5, 2];
    const idx = speeds.indexOf(this.speed);
    this.speed = speeds[(idx + 1) % speeds.length];
    return this.speed;
  }

  jumpToStation(stationIdx) {
    if (!this._accBoundaries || !this._accBoundaries.length || !this.stations.length) return;
    const clamped = this.resolveLocalStationIndex(stationIdx);
    let prefix = 0;
    for (let i = 0; i < clamped && i < this.stationDurations.length; i++) {
      prefix += this.stationDurations[i];
    }
    this.elapsed = Number.isFinite(prefix) ? prefix : 0;
    this.stationLocalProgress = 0;
    this.activeBeatIdx = 0;
  }

  // 每帧推进巡游，返回当前应处的 stationIdx（全史索引，兼容旧调用方）、tourLocalIdx、站内进度 0..1 与 beat 索引
  update(dt, currentIdx) {
    if (!this.active || this.paused || !this.stations.length) {
      const safeLocal = this.stations.length ? this.resolveLocalStationIndex(currentIdx) : 0;
      const safeGlobal = this.stations.length ? this.resolveGlobalStationIndex(safeLocal) : 0;
      return {
        stationChanged: false,
        stationIdx: safeGlobal,
        globalStationIdx: safeGlobal,
        tourLocalIdx: safeLocal,
        station: this.stations[safeLocal] || null,
        scope: this.scope,
        dynastyId: this.dynastyId,
        localProgress: this.stationLocalProgress,
        beatIdx: this.activeBeatIdx,
        finished: false,
      };
    }

    const safeDt = (typeof dt === 'number' && Number.isFinite(dt) && dt > 0) ? dt : 0;
    const safeSpeed = (typeof this.speed === 'number' && Number.isFinite(this.speed) && this.speed > 0) ? this.speed : 1;
    const step = safeDt * safeSpeed;
    this.elapsed += step;

    const lastLocalIdx = this.stations.length - 1;
    const lastGlobalIdx = this.resolveGlobalStationIndex(lastLocalIdx);

    if (this.elapsed >= this.totalDuration) {
      this.elapsed = this.totalDuration;
      this.active = false;
      this.stationLocalProgress = 1;
      const lastBeat = Math.max(0, (this.stations[lastLocalIdx]?.beats?.length || 1) - 1);
      this.activeBeatIdx = lastBeat;
      return {
        stationChanged: false,
        stationIdx: lastGlobalIdx,
        globalStationIdx: lastGlobalIdx,
        tourLocalIdx: lastLocalIdx,
        station: this.stations[lastLocalIdx] || null,
        scope: this.scope,
        dynastyId: this.dynastyId,
        localProgress: 1,
        beatIdx: lastBeat,
        finished: true,
      };
    }

    // 定位当前巡游落在哪一站
    let targetLocalIdx = 0;
    let prevAcc = 0;
    for (let i = 0; i < this._accBoundaries.length; i++) {
      if (this.elapsed <= this._accBoundaries[i]) {
        targetLocalIdx = i;
        break;
      }
      prevAcc = this._accBoundaries[i];
      targetLocalIdx = i;
    }
    targetLocalIdx = Math.max(0, Math.min(lastLocalIdx, targetLocalIdx));

    const localElapsed = Math.max(0, this.elapsed - prevAcc);
    const seg = this._stationSegments[targetLocalIdx];
    let localProgress = 0;
    if (seg && seg.scroll > 0) {
      if (localElapsed <= seg.lead) {
        localProgress = 0;
      } else if (localElapsed >= seg.lead + seg.scroll) {
        localProgress = 1;
      } else {
        localProgress = (localElapsed - seg.lead) / seg.scroll;
      }
    } else if (seg && seg.total > 0) {
      localProgress = Math.min(1, Math.max(0, localElapsed / seg.total));
    }
    localProgress = Math.min(1, Math.max(0, Number.isFinite(localProgress) ? localProgress : 0));
    this.stationLocalProgress = localProgress;

    const st = this.stations[targetLocalIdx];
    const beats = st?.beats || [];
    let beatIdx = 0;
    for (let i = 0; i < beats.length; i++) {
      const start = beats[i].start ?? (i / Math.max(1, beats.length));
      if (localProgress >= start) beatIdx = i;
    }
    this.activeBeatIdx = beatIdx;

    const targetGlobalIdx = this.resolveGlobalStationIndex(targetLocalIdx);
    const stationChanged = this.scope === 'all'
      ? targetLocalIdx !== currentIdx
      : (targetGlobalIdx !== currentIdx && targetLocalIdx !== currentIdx);

    return {
      stationChanged,
      stationIdx: targetGlobalIdx,
      globalStationIdx: targetGlobalIdx,
      tourLocalIdx: targetLocalIdx,
      station: st || null,
      scope: this.scope,
      dynastyId: this.dynastyId,
      localProgress,
      beatIdx,
      finished: false,
    };
  }

  getClockText() {
    const fmt = (sec) => {
      const s = (typeof sec === 'number' && Number.isFinite(sec)) ? Math.max(0, Math.floor(sec)) : 0;
      const m = Math.floor(s / 60);
      const r = s % 60;
      return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
    };
    return `${fmt(this.elapsed)} / ${fmt(this.totalDuration)}`;
  }

  getGlobalPercent() {
    if (!Number.isFinite(this.totalDuration) || this.totalDuration <= 0) return 0;
    const pct = (this.elapsed / this.totalDuration) * 100;
    return Number.isFinite(pct) ? Math.max(0, Math.min(100, pct)) : 0;
  }
}
