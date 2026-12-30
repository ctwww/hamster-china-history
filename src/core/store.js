// 全局运行时状态中心：统一驱动骑行物理、两级朝代/事件切换、参数变化、事件节拍、人/物/景图鉴与存档
import { loadProgress, saveProgress, requestPersistentStorage, decodeSaveCode } from './storage.js';
import { STAGE_W } from '../engine/viewport.js';
import { resolveStationHamsterSkin } from '../content/hamster-skins.js';
import {
  DYNASTIES,
  getDynastyById,
  getDynastiesWithEvents,
  getEventCatalogItem,
  findStationByEventId,
  resolveHotspotCategory,
  resolveStationDynastyId,
} from './registry.js';

// 每站默认世界长卷总宽：6 屏 × 1280（站点显式声明或注册表补全的 panoramaWidth 优先）
export const DEFAULT_PANORAMA_W = 7680;
export const DEFAULT_BIKE_LANE_Y = 540;
export const DEFAULT_BIKE_SCALE = 1.0;
export const WHEEL_RADIUS = 24; // 无打滑滚转物理轮半径（逻辑像素）
export const PEDAL_GEAR_RATIO = 0.56; // 休闲单车曲柄/后轮自然齿比

export class AppStore {
  constructor(stations) {
    this.stations = Array.isArray(stations) ? stations : [];
    this.progress = this._normalizeProgress(loadProgress());
    requestPersistentStorage();
    this.listeners = new Set();

    this.introVisible = true;
    this.currentIndex = 0; // 默认从第一站「三皇五帝 · 文明初曙」启程
    this.mode = 'stopped'; // 'stopped' | 'riding' | 'auto'
    this.pedalPressed = false;
    this.tourScope = this.progress.settings?.tourScope === 'dynasty' ? 'dynasty' : 'all'; // 'all' | 'dynasty'
    this.tourDynastyId = null;

    // 骑行动力学与悠闲慢骑前冲（按住空格/踏板悠然赏景，不飙车！）
    this.speed = 0; // 逻辑像素/秒
    this._distance = 0; // 本站卷内累计位移 0..stageTravel（有限长卷：从卷首骑到卷尾即自动进入下一站！）
    this._lastSyncedDistance = 0;
    this._coastPedalOffset = 0;
    this._endEmitted = false;
    this._endAdvanceTimer = 0; // 骑抵卷尾后自动进入下一站的柔和缓冲计时（秒）
    this.bikeX = 310; // 仓鼠当前舞台 X 坐标（停靠 310 → 踩踏缓步前移至 415！）
    this.bikeY = this._resolveTargetBikeY(); // 主角前景骑行车道（支持站点 hamster.laneY，默认 540）
    this.bikeScale = this._resolveTargetBikeScale(); // 主角景深缩放（支持站点 hamster.scale，默认 1.0）
    this.wheelAngle = 0;
    this.pedalAngle = 0;
    this.slope = 0; // 路面坡度（-1..1，如京张铁路/长城爬坡）
    this.bounce = 0;

    // 本站互动参数与事件节拍
    this.stationParams = {};
    this.activeBeatIdx = 0;
    this.beatParamBlend = 0; // 0..1 平滑过渡值
    this.activePanoramaWidth = null; // 可由 sceneManifest.panoramaWidth 动态覆盖
    this.observeMode = false;
    this.codexTab = 'stations';

    // 仓鼠小互动（点击仓鼠鼓腮帮/摇铃）
    this.hamsterCheerTimer = 0;
    this.bellTimer = 0;

    // 初始化所有站点默认参数
    for (const st of this.stations) {
      this.stationParams[st.id] = st.defaultParam ?? 0;
    }

    this._lastHamsterSkinKey = this._computeHamsterSkinKey(this.currentHamsterSkin);
  }

  // 规范化存档并保证 visitedEvents 与 visitedStations 双向兼容旧存档
  _normalizeProgress(raw) {
    const base = (raw && typeof raw === 'object') ? raw : {};
    const stationIdSet = new Set(this.stations.map((s) => s.id));

    const visitedStations = Array.isArray(base.visitedStations)
      ? [...new Set(base.visitedStations.filter((id) => typeof id === 'string' && id.trim()))]
      : [];
    const visitedEvents = Array.isArray(base.visitedEvents)
      ? [...new Set(base.visitedEvents.filter((id) => typeof id === 'string' && id.trim()))]
      : [];
    const stamps = Array.isArray(base.stamps)
      ? [...new Set(base.stamps.filter((id) => typeof id === 'string' && id.trim()))]
      : [];
    const readHotspots = (base.readHotspots && typeof base.readHotspots === 'object' && !Array.isArray(base.readHotspots))
      ? { ...base.readHotspots }
      : {};
    const earnedBadges = (base.earnedBadges && typeof base.earnedBadges === 'object' && !Array.isArray(base.earnedBadges))
      ? { ...base.earnedBadges }
      : {};
    const settings = (base.settings && typeof base.settings === 'object' && !Array.isArray(base.settings))
      ? { ...base.settings }
      : {};

    // 清洗并去重已发现的人/物/景图鉴条目
    const discoveredItems = [];
    const seenDiscovered = new Set();
    if (Array.isArray(base.discoveredItems)) {
      for (const item of base.discoveredItems) {
        if (!item || typeof item !== 'object') continue;
        const stationId = typeof item.stationId === 'string' ? item.stationId.trim() : '';
        const label = typeof item.label === 'string' ? item.label.trim() : '';
        if (!stationId || !label) continue;
        const key = `${stationId}::${label}`;
        if (seenDiscovered.has(key)) continue;
        seenDiscovered.add(key);
        const rawCat = item.category || 'object';
        const category = ['person', 'object', 'scene'].includes(rawCat) ? rawCat : 'object';
        const at = (typeof item.at === 'number' && Number.isFinite(item.at)) ? item.at : Date.now();
        discoveredItems.push({ stationId, label, category, at });
      }
    }

    const stationSet = new Set(visitedStations);
    const eventSet = new Set(visitedEvents);
    const stampSet = new Set(stamps);
    let mutated = false;

    // 旧存档双向同步：visitedStations → visitedEvents
    for (const stId of visitedStations) {
      if (!eventSet.has(stId)) {
        eventSet.add(stId);
        mutated = true;
      }
    }

    // 反向同步：visitedEvents 中对应已上线站点的条目 → visitedStations & stamps
    for (const evId of visitedEvents) {
      if (stationIdSet.has(evId)) {
        if (!stationSet.has(evId)) {
          stationSet.add(evId);
          mutated = true;
        }
        if (!stampSet.has(evId)) {
          stampSet.add(evId);
          mutated = true;
        }
      }
    }

    const normalized = {
      ...base,
      playerName: (typeof base.playerName === 'string' && base.playerName.trim())
        ? base.playerName.trim().slice(0, 20)
        : '阿仓的小伙伴',
      visitedStations: [...stationSet],
      visitedEvents: [...eventSet],
      discoveredItems,
      readHotspots,
      earnedBadges,
      // 严格重构：印章与徽章只由幕末考官答题合格授予，不再随普通浏览自动发放
      stamps: Object.keys(earnedBadges),
      settings,
    };

    if (mutated) {
      saveProgress(normalized);
    }
    return normalized;
  }

  _resolveTargetBikeY(st = this.currentStation) {
    const laneY = st?.hamster?.laneY;
    return (typeof laneY === 'number' && Number.isFinite(laneY)) ? laneY : DEFAULT_BIKE_LANE_Y;
  }

  _resolveTargetBikeScale(st = this.currentStation) {
    const scale = st?.hamster?.scale;
    return (typeof scale === 'number' && Number.isFinite(scale) && scale > 0) ? scale : DEFAULT_BIKE_SCALE;
  }

  get currentStation() {
    return this.stations[this.currentIndex] || this.stations[0];
  }

  get currentDynasty() {
    const st = this.currentStation;
    if (!st) return DYNASTIES[0] || null;
    const dynastyId = st.dynastyId || resolveStationDynastyId(st);
    return getDynastyById(dynastyId) || DYNASTIES[0] || null;
  }

  get currentEventOverview() {
    const st = this.currentStation;
    if (!st) return null;
    const overview = st.eventOverview || {};
    const highlights = Array.isArray(st.eventHighlights) ? st.eventHighlights : [];
    const dynasty = this.currentDynasty;
    const catalogItem = getEventCatalogItem(st.id);
    return {
      eventId: st.id,
      stationId: st.id,
      catalogEventId: st.catalogEventId || catalogItem?.catalogEventId || null,
      dynastyId: st.dynastyId || dynasty?.id || '',
      dynastyName: dynasty?.name || st.dynastyName || st.actName || '',
      dynastyFullName: dynasty?.fullName || dynasty?.era || '',
      dynastyEra: dynasty?.era || dynasty?.fullName || '',
      dynastyRange: dynasty?.range || '',
      title: st.title || '',
      catalogTitle: st.catalogEventId ? (st.catalogTitle || catalogItem?.catalogTitle || '') : (catalogItem?.catalogTitle || ''),
      subtitle: st.subtitle || '',
      yearLabel: st.yearLabel || '',
      region: st.region || '',
      background: overview.background || st.quote || st.dwell || '',
      impact: overview.impact || '',
      causedBy: Array.isArray(overview.causedBy) ? overview.causedBy : [],
      ledTo: Array.isArray(overview.ledTo) ? overview.ledTo : [],
      highlights,
      eventHighlights: highlights,
      links: Array.isArray(overview.links) ? overview.links : [],
      items: catalogItem?.items || [],
    };
  }

  get visitedEvents() {
    return this.progress.visitedEvents;
  }

  get discoveredItems() {
    return this.progress.discoveredItems;
  }

  get activeTourDynastyId() {
    if (this.tourScope !== 'dynasty') return null;
    return this.tourDynastyId || this.currentDynasty?.id || null;
  }

  getStationsForDynasty(dynastyId) {
    if (!dynastyId) return [];
    return this.stations.filter((st) => (st.dynastyId || resolveStationDynastyId(st)) === dynastyId);
  }

  get tourStations() {
    if (this.tourScope === 'dynasty') {
      const subset = this.getStationsForDynasty(this.activeTourDynastyId);
      if (subset.length > 0) return subset;
      return this.currentStation ? [this.currentStation] : [];
    }
    return this.stations;
  }

  setTourScope(scope, dynastyId = null) {
    const nextScope = scope === 'dynasty' ? 'dynasty' : 'all';
    const nextDynastyId = nextScope === 'dynasty'
      ? (dynastyId || this.tourDynastyId || this.currentDynasty?.id || null)
      : null;
    this.tourScope = nextScope;
    this.tourDynastyId = nextDynastyId;
    this.progress.settings.tourScope = nextScope;
    saveProgress(this.progress);
    const stations = this.tourStations;
    this.emit('tourScopeChanged', {
      scope: this.tourScope,
      dynastyId: this.tourDynastyId,
      stations,
    });
    return stations;
  }

  getDynastyCatalog() {
    return getDynastiesWithEvents({ visitedEventIds: this.progress.visitedEvents });
  }

  getEventDetail(eventId) {
    return getEventCatalogItem(eventId);
  }

  selectByEventId(eventId) {
    if (!eventId || typeof eventId !== 'string') return false;
    const target = this.stations.find((s) => s.id === eventId) || findStationByEventId(eventId);
    if (!target) return false;
    const idx = this.stations.findIndex((s) => s.id === target.id);
    if (idx === -1) return false;
    this.selectStation(idx);
    return true;
  }

  isEventVisited(eventId) {
    if (!eventId) return false;
    const visitedSet = new Set([
      ...(this.progress.visitedEvents || []),
      ...(this.progress.visitedStations || []),
    ]);
    if (visitedSet.has(eventId)) return true;
    const detail = getEventCatalogItem(eventId);
    if (!detail) return false;
    return visitedSet.has(detail.id)
      || (detail.stationId && visitedSet.has(detail.stationId))
      || (detail.catalogEventId && visitedSet.has(detail.catalogEventId));
  }

  isItemDiscovered(stationId, labelOrItem) {
    const label = typeof labelOrItem === 'string'
      ? labelOrItem.trim()
      : String(labelOrItem?.label || '').trim();
    if (!stationId || !label) return false;
    return (this.progress.discoveredItems || []).some(
      (entry) => entry.stationId === stationId && entry.label === label,
    );
  }

  getDiscoveredItemsByCategory(category) {
    const list = this.progress.discoveredItems || [];
    if (!category) return [...list];
    return list.filter((entry) => entry.category === category);
  }

  get currentBeat() {
    const st = this.currentStation;
    return st?.beats?.[this.activeBeatIdx] || st?.beats?.[0] || null;
  }

  get currentParam() {
    const st = this.currentStation;
    return this.stationParams[st.id] ?? st.defaultParam ?? 0;
  }

  // 本站卷内累计位移（直接修改时自动按差值同步车轮与踩踏曲柄角度，确保绝不打滑）
  get distance() {
    return this._distance;
  }

  set distance(val) {
    const numeric = Number(val);
    const maxTravel = Math.max(0, this.stageTravel);
    const clamped = Number.isFinite(numeric)
      ? Math.max(0, Math.min(maxTravel, numeric))
      : 0;
    const prevDistance = this._lastSyncedDistance;
    this._distance = clamped;
    this._lastSyncedDistance = clamped;
    const deltaDist = clamped - prevDistance;
    if (Number.isFinite(deltaDist) && Math.abs(deltaDist) > 1e-6) {
      this.wheelAngle += deltaDist / WHEEL_RADIUS;
      this._coastPedalOffset = 0;
      this.pedalAngle = this.wheelAngle * PEDAL_GEAR_RATIO;
    }
  }

  // 本站可骑行的总位移（卷尾即抵达下一站边界）
  get stageTravel() {
    const w = this.activePanoramaWidth || this.currentStation?.panoramaWidth || DEFAULT_PANORAMA_W;
    return Math.max(0, Math.max(STAGE_W, w) - STAGE_W);
  }

  // 当前站点内的归一化行旅进度（0..1），供站内进度丝线直接读取
  get stageProgress() {
    const travel = this.stageTravel;
    if (!Number.isFinite(travel) || travel <= 0) return 0;
    const ratio = this._distance / Math.max(1, travel);
    if (!Number.isFinite(ratio)) return 0;
    return Math.max(0, Math.min(1, ratio));
  }

  setPanoramaWidth(width) {
    this.activePanoramaWidth = (typeof width === 'number' && Number.isFinite(width) && width >= STAGE_W)
      ? width
      : null;
    if (this._distance > this.stageTravel) {
      this.distance = this.stageTravel;
    }
  }

  // 是否已骑到本站长卷的卷尾
  get reachedEnd() {
    return this.stageTravel > 0 && this._distance >= this.stageTravel - 0.5;
  }

  get currentMood() {
    const beat = this.currentBeat;
    if (beat && beat.mood) return beat.mood;
    const st = this.currentStation;
    if (st.dynamicMood) return st.dynamicMood(this.currentParam);
    return st.mood || 'prosperous';
  }

  // 当前站点与情绪下阿仓自动匹配的朝代皮肤、表情与乱世氛围叠加配置
  get currentHamsterSkin() {
    return resolveStationHamsterSkin(this.currentStation, this.currentMood);
  }

  _computeHamsterSkinKey(skin) {
    if (!skin) return '';
    return [
      skin.skinId || '',
      skin.mood || '',
      skin.cloakOverlay ? '1' : '0',
      skin.lanternOverlay ? '1' : '0',
      skin.turbulentOverlay ? '1' : '0',
      skin.useCustomArt ? '1' : '0',
    ].join('|');
  }

  _syncHamsterSkin(reason) {
    const skin = this.currentHamsterSkin;
    const nextKey = this._computeHamsterSkinKey(skin);
    if (nextKey !== this._lastHamsterSkinKey) {
      const prevKey = this._lastHamsterSkinKey;
      this._lastHamsterSkinKey = nextKey;
      this.emit('hamsterSkinChanged', { ...skin, prevKey, reason });
    }
    return skin;
  }

  on(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit(event, payload) {
    for (const fn of this.listeners) {
      fn(event, payload, this);
    }
  }

  setStations(stations) {
    this.stations = stations;
    for (const st of stations) {
      if (!(st.id in this.stationParams)) {
        this.stationParams[st.id] = st.defaultParam ?? 0;
      }
    }
    this._lastHamsterSkinKey = this._computeHamsterSkinKey(this.currentHamsterSkin);
  }

  dismissIntro() {
    if (!this.introVisible) return;
    this.introVisible = false;
    this.markVisited(this.currentStation.id);
    this.emit('introDismissed');
    this.emit('stationChanged', this.currentIndex);
  }

  selectStation(index, opts = {}) {
    if (!this.stations.length) return;
    const clamped = Math.max(0, Math.min(this.stations.length - 1, index));
    const prev = this.currentIndex;
    this.currentIndex = clamped;
    this.activeBeatIdx = 0;
    this.activePanoramaWidth = null;
    // 进入新场景即从卷首开始骑行（有限长卷，不走回头路、不无限循环）
    this._distance = 0;
    this._lastSyncedDistance = 0;
    this._endEmitted = false;
    this._endAdvanceTimer = 0;
    this.speed = Math.min(this.speed, opts.fromTour ? 110 : 30);
    if (opts.immediateLane) {
      this.bikeY = this._resolveTargetBikeY();
      this.bikeScale = this._resolveTargetBikeScale();
    }
    this.markVisited(this.currentStation.id);
    this._syncHamsterSkin('stationChanged');
    if (!opts.silent || prev !== clamped) {
      this.emit('stationChanged', { index: clamped, prev, opts });
    }
  }

  // 站内进度条点击/拖动定位：精准更新位移、物理轮转角与齿比联动，并派发状态事件
  seekStageProgress(ratio) {
    const numeric = Number(ratio);
    const clampedRatio = Number.isFinite(numeric) ? Math.max(0, Math.min(1, numeric)) : 0;
    const targetDistance = clampedRatio * Math.max(0, this.stageTravel);
    this.distance = targetDistance;
    if (this.reachedEnd && !this._endEmitted) {
      this._endEmitted = true;
      this._endAdvanceTimer = 0;
      this.emit('stageEndReached', { station: this.currentStation });
    } else if (this._distance < this.stageTravel - 60) {
      this._endEmitted = false;
      this._endAdvanceTimer = 0;
    }
    this.emit('stageSeeked', {
      station: this.currentStation,
      distance: this._distance,
      progress: this.stageProgress,
      ratio: clampedRatio,
    });
    return this.stageProgress;
  }

  stepStation(delta) {
    const next = this.currentIndex + delta;
    if (next >= 0 && next < this.stations.length) {
      this.selectStation(next);
    }
  }

  setParam(val) {
    const st = this.currentStation;
    this.stationParams[st.id] = val;
    // 根据参数值自动判断是否切换站内事件节拍（beats）
    const beats = st.beats || [];
    if (beats.length > 1) {
      let targetBeat = 0;
      for (let i = 0; i < beats.length; i++) {
        if (val >= (beats[i].paramThreshold ?? 0.5)) {
          targetBeat = i;
        }
      }
      if (targetBeat !== this.activeBeatIdx) {
        this.activeBeatIdx = targetBeat;
        this.emit('beatChanged', { station: st, beatIdx: targetBeat, beat: beats[targetBeat] });
      }
    }
    this._syncHamsterSkin('paramChanged');
    this.emit('paramChanged', { stationId: st.id, value: val });
  }

  setBeat(beatIdx) {
    const st = this.currentStation;
    const beats = st.beats || [];
    if (beatIdx < 0 || beatIdx >= beats.length) return;
    this.activeBeatIdx = beatIdx;
    const beat = beats[beatIdx];
    if (typeof beat.paramTarget === 'number') {
      this.stationParams[st.id] = beat.paramTarget;
    } else if (typeof beat.paramThreshold === 'number') {
      this.stationParams[st.id] = beatIdx === 0 ? 0.15 : Math.min(1, beat.paramThreshold + 0.25);
    }
    this._syncHamsterSkin('beatChanged');
    this.emit('beatChanged', { station: st, beatIdx, beat });
    this.emit('paramChanged', { stationId: st.id, value: this.currentParam });
  }

  setPedal(pressed) {
    this.pedalPressed = Boolean(pressed);
    if (pressed && this.mode === 'auto') {
      this.mode = 'riding';
      this.emit('tourStopped');
    }
    this.emit('pedalChanged', this.pedalPressed);
  }

  triggerHamsterInteract() {
    this.hamsterCheerTimer = 1.6;
    this.bellTimer = 0.9;
    this.emit('bellRing', { quiet: this.currentMood === 'turbulent' });
  }

  markVisited(stationId) {
    if (!stationId) return;
    let changed = false;
    if (!this.progress.visitedStations.includes(stationId)) {
      this.progress.visitedStations.push(stationId);
      changed = true;
    }
    if (!this.progress.visitedEvents.includes(stationId)) {
      this.progress.visitedEvents.push(stationId);
      changed = true;
    }
    if (changed) {
      saveProgress(this.progress);
    }
  }

  setPlayerName(name) {
    const clean = String(name || '').trim().slice(0, 20) || '阿仓的小伙伴';
    this.progress.playerName = clean;
    saveProgress(this.progress);
    this.emit('playerNameChanged', { playerName: clean });
    return clean;
  }

  importProgressPayload(rawInput) {
    const incoming = decodeSaveCode(rawInput);
    const merged = this._normalizeProgress({
      ...this.progress,
      ...incoming,
      readHotspots: { ...(this.progress.readHotspots || {}), ...(incoming.readHotspots || {}) },
      earnedBadges: { ...(this.progress.earnedBadges || {}), ...(incoming.earnedBadges || {}) },
    });
    this.progress = merged;
    saveProgress(this.progress);
    this.emit('progressImported', this.progress);
    return this.progress;
  }

  markHotspotRead(stationId, hotspotIdx) {
    const list = this.progress.readHotspots[stationId] || [];
    if (!list.includes(hotspotIdx)) {
      list.push(hotspotIdx);
      this.progress.readHotspots[stationId] = list;
      saveProgress(this.progress);
    }
  }

  hasBadge(stationId) {
    if (!stationId) return false;
    const map = this.progress?.earnedBadges;
    return Boolean(map && Object.prototype.hasOwnProperty.call(map, stationId));
  }

  getEarnedBadgeCount() {
    const map = this.progress?.earnedBadges;
    return map && typeof map === 'object' ? Object.keys(map).length : 0;
  }

  // 幕末太史老爷爷考核全对通关：永久解锁该站专属历史徽章并持久化存档
  markBadgeEarned(stationId, badge = {}) {
    if (typeof stationId !== 'string' || !stationId.trim()) return null;
    const id = stationId.trim();
    if (!this.progress.earnedBadges || typeof this.progress.earnedBadges !== 'object') {
      this.progress.earnedBadges = {};
    }
    const existed = Object.prototype.hasOwnProperty.call(this.progress.earnedBadges, id);
    const record = {
      at: existed ? (this.progress.earnedBadges[id]?.at || Date.now()) : Date.now(),
      name: String(badge?.name || this.progress.earnedBadges[id]?.name || '历史徽章'),
      icon: String(badge?.icon || this.progress.earnedBadges[id]?.icon || '印'),
      accent: String(badge?.accent || this.progress.earnedBadges[id]?.accent || '#b85a3a'),
    };
    this.progress.earnedBadges[id] = record;
    this.progress.stamps = Object.keys(this.progress.earnedBadges);
    saveProgress(this.progress);
    this.emit('badgeEarned', {
      stationId: id,
      badge: record,
      isNew: !existed,
      totalEarned: Object.keys(this.progress.earnedBadges).length,
    });
    return { stationId: id, ...record, isNew: !existed };
  }

  // 记录用户已点开阅读的「人 / 物 / 景」考据条目，并派发 itemDiscovered 事件供图鉴实时刷新
  markItemDiscovered(stationId, item) {
    const resolvedStationId = (typeof stationId === 'string' && stationId.trim())
      ? stationId.trim()
      : (typeof item === 'object' && typeof item?.stationId === 'string' && item.stationId.trim()
          ? item.stationId.trim()
          : (this.currentStation?.id || ''));
    const label = typeof item === 'string'
      ? item.trim()
      : String(item?.label || '').trim();
    if (!resolvedStationId || !label) return null;

    const rawCat = (item && typeof item === 'object') ? resolveHotspotCategory(item) : 'object';
    const category = ['person', 'object', 'scene'].includes(rawCat) ? rawCat : 'object';

    let entry = this.progress.discoveredItems.find(
      (d) => d.stationId === resolvedStationId && d.label === label,
    );
    let isNew = false;
    let dirty = false;

    if (!entry) {
      entry = {
        stationId: resolvedStationId,
        label,
        category,
        at: Date.now(),
      };
      this.progress.discoveredItems.push(entry);
      isNew = true;
      dirty = true;
    } else if (entry.category !== category && rawCat !== 'event') {
      entry.category = category;
      dirty = true;
    }

    if (dirty) {
      saveProgress(this.progress);
    }

    const payload = {
      ...entry,
      isNew,
      totalDiscovered: this.progress.discoveredItems.length,
    };
    this.emit('itemDiscovered', payload);
    return payload;
  }

  updateSetting(key, value) {
    this.progress.settings[key] = value;
    saveProgress(this.progress);
    this.emit('settingChanged', { key, value });
  }

  // 每帧更新骑行速度、车体真实前冲位移、主角车道平滑过渡、无打滑轮转与齿比联动
  tickPhysics(dt) {
    if (!Number.isFinite(dt) || dt <= 0) return;
    const st = this.currentStation;
    // 舒缓悠闲慢骑节奏（99 px/s），从容看清每一座古建、历史人物与灯火，彻底消除眩晕感
    const targetSpeed = this.pedalPressed
      ? (st?.rideSpeed || 99)
      : (this.mode === 'auto' ? 52 : 0);

    const accel = this.pedalPressed ? 3.2 : (this.mode === 'auto' ? 2.0 : 1.9);
    this.speed += (targetSpeed - this.speed) * Math.min(1, dt * accel);
    if (Math.abs(this.speed) < 0.5 && !this.pedalPressed && this.mode !== 'auto') {
      this.speed = 0;
    }

    // 克制柔和的前冲感：按住空格/踏板时阿仓从 310 缓步前移至 392，松开柔缓停靠
    const speedRatio = Math.min(1, this.speed / 99);
    const targetBikeX = 310 + speedRatio * 82;
    this.bikeX += (targetBikeX - this.bikeX) * Math.min(1, dt * 3.2);

    // 主角前景骑行车道与缩放平滑过渡（盛唐前移至 572 / 1.06，普通站回落至 540 / 1.0）
    const targetBikeY = this._resolveTargetBikeY(st);
    const targetBikeScale = this._resolveTargetBikeScale(st);
    const laneLerp = Math.min(1, dt * 8.5);
    this.bikeY += (targetBikeY - this.bikeY) * laneLerp;
    this.bikeScale += (targetBikeScale - this.bikeScale) * laneLerp;
    if (Math.abs(targetBikeY - this.bikeY) < 0.05) this.bikeY = targetBikeY;
    if (Math.abs(targetBikeScale - this.bikeScale) < 0.0005) this.bikeScale = targetBikeScale;

    const targetSlope = typeof st?.slope === 'function' ? st.slope(this.currentParam) : (st?.slope || 0);
    this.slope += (targetSlope - this.slope) * Math.min(1, dt * 3);

    const prevDistance = this._distance;
    const prevWheelAngle = this.wheelAngle;
    const dx = this.speed * dt;
    // 有限长卷：距离在本站卷内累计，抵达卷尾即 clamp 并发出「抵达站尾」事件
    const nextDistance = Math.min(this.stageTravel, Math.max(0, prevDistance + dx));
    const deltaDist = nextDistance - prevDistance;
    this._distance = nextDistance;
    this._lastSyncedDistance = nextDistance;

    if (this.reachedEnd && !this._endEmitted) {
      this._endEmitted = true;
      this._endAdvanceTimer = 0;
      this.emit('stageEndReached', { station: st });
    } else if (this._distance < this.stageTravel - 60) {
      this._endEmitted = false;
      this._endAdvanceTimer = 0;
    }

    // 路径 1：仓鼠骑行抵达本站尽头后，自动平滑进入下一站（末站停留在终点由用户决定是否回到起点或生成海报）
    if (this.reachedEnd && (this.pedalPressed || this.mode === 'auto')) {
      let nextIdx = null;
      if (this.mode === 'auto' && this.tourScope === 'dynasty') {
        const scoped = this.tourStations;
        const curPos = scoped.findIndex((s) => s.id === this.currentStation?.id);
        if (curPos !== -1 && curPos + 1 < scoped.length) {
          const targetSt = scoped[curPos + 1];
          const targetIdx = this.stations.findIndex((s) => s.id === targetSt.id);
          if (targetIdx !== -1) nextIdx = targetIdx;
        }
      } else {
        const isLast = this.currentIndex >= this.stations.length - 1;
        if (!isLast) {
          nextIdx = this.currentIndex + 1;
        }
      }

      if (nextIdx !== null) {
        const prevTimer = this._endAdvanceTimer;
        this._endAdvanceTimer += dt;
        if (prevTimer < 0.75 && this._endAdvanceTimer >= 0.75) {
          this._endAdvanceTimer = 0;
          this._endEmitted = false;
          if (this.mode === 'auto') {
            this.emit('tourAdvanceRequested', { nextIdx });
          }
          this.selectStation(nextIdx, { fromTour: this.mode === 'auto', fromEnd: true });
        }
      }
    } else if (!this.reachedEnd) {
      this._endAdvanceTimer = 0;
    }

    // 真实物理无打滑滚转：车轮角速度严格匹配本帧地面推进位移（wheelRadius = 24）
    if (Number.isFinite(deltaDist) && Math.abs(deltaDist) > 1e-6) {
      this.wheelAngle += deltaDist / WHEEL_RADIUS;
      const targetPedalAngle = this.wheelAngle * PEDAL_GEAR_RATIO;
      if (this.pedalPressed || this.mode === 'auto') {
        // 主动踩踏 / 自动巡游：滑行微偏置柔和回弹，紧跟 0.56 真实休闲单车齿比
        this._coastPedalOffset *= Math.max(0, 1 - dt * 6.5);
        if (Math.abs(this._coastPedalOffset) < 1e-4) this._coastPedalOffset = 0;
        this.pedalAngle = targetPedalAngle + this._coastPedalOffset;
      } else {
        // 松踏惯性滑行：车轮无打滑滚转，曲柄叠加棘轮滑行微阻尼，流畅不鬼畜且停车即停
        const dWheel = this.wheelAngle - prevWheelAngle;
        const dPedalTarget = dWheel * PEDAL_GEAR_RATIO;
        this._coastPedalOffset = Math.max(
          -0.55,
          Math.min(0.55, this._coastPedalOffset - dPedalTarget * 0.32),
        );
        this.pedalAngle = targetPedalAngle + this._coastPedalOffset;
      }
    }

    // 不同时代路面的轻微颠簸反馈
    const bumpiness = st?.roadBumpiness ?? 0.55;
    if (this.speed > 6) {
      this.bounce = Math.sin(this._distance * 0.085) * bumpiness * 2.8 + Math.sin(this._distance * 0.22) * bumpiness * 1.1;
    } else {
      this.bounce *= Math.max(0, 1 - dt * 8);
    }

    if (this.hamsterCheerTimer > 0) this.hamsterCheerTimer = Math.max(0, this.hamsterCheerTimer - dt);
    if (this.bellTimer > 0) this.bellTimer = Math.max(0, this.bellTimer - dt);
  }
}
