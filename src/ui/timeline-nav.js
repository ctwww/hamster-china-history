// 底部两级导航（一级朝代 → 二级事件）、横屏朝代浮层与站内微进度丝线控制器
import * as Registry from '../core/registry.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function isNonEmptyStr(val) {
  return typeof val === 'string' && val.trim().length > 0;
}

export class TimelineNavController {
  constructor(ctx) {
    this.ctx = ctx;
    this.$ = ctx.$;
    this._viewingDynastyId = null;
    this._dynastyPopoverOpen = false;

    this._stageProgressEl = this.$('stageProgress');
    this._stageProgressFill = this.$('stageProgressFill');
    this._stageProgressDot = this.$('stageProgressDot');
    this._stageProgressTip = this.$('stageProgressTip');
    this._stageSeeking = false;
    this._stageSeekPointerId = null;
    this._stageHovered = false;
    this._stageTipHold = false;
    this._stageTipHoldTimer = null;
    this._stageMoving = false;
    this._stageMoveTimer = null;
    this._lastStageDist = -1;
    this._lastStageTravel = -1;
    this._lastStageRatioKey = '';
    this._lastStagePct = -1;
    this._lastStageTipText = '';
  }

  bindEvents() {
    // 手机横屏左侧「朝代 ▾」胶囊与朝代浮层开关
    const pickerBtn = this.$('btnDynastyPicker');
    if (pickerBtn) {
      pickerBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.ctx.audio.unlock();
        this.toggleDynastyPopover();
        pickerBtn.blur();
      });
    }

    // 点击空白处关闭朝代浮层
    document.addEventListener('pointerdown', (e) => {
      if (!this._dynastyPopoverOpen) return;
      const pop = this.$('dynastyPopover');
      const btn = this.$('btnDynastyPicker');
      if (pop && pop.contains(e.target)) return;
      if (btn && btn.contains(e.target)) return;
      this.closeDynastyPopover();
    });

    window.addEventListener('resize', () => {
      this.closeDynastyPopover();
    });

    this._bindStageProgress();

    // 桌面滚轮横向滚动辅助（一级朝代栏与二级事件栏丝滑横滚）
    this._bindHorizontalWheel(this.$('dynastyBar'));
    this._bindHorizontalWheel(this.$('timeline'));
  }

  _bindHorizontalWheel(el) {
    if (!el) return;
    el.addEventListener('wheel', (e) => {
      if (el.scrollWidth <= el.clientWidth) return;
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        e.preventDefault();
        el.scrollLeft += e.deltaY;
      }
    }, { passive: false });
  }

  // ==========================================================================
  // 两级架构安全数据读取与导航（与 V2-1 registry/store 约定 100% 对齐并做防御兜底）
  // ==========================================================================

  getDynastyCatalog() {
    const { store } = this.ctx;
    if (typeof store?.getDynastyCatalog === 'function') {
      const list = store.getDynastyCatalog();
      if (Array.isArray(list) && list.length > 0) return list;
    }
    if (typeof Registry.getDynastiesWithEvents === 'function') {
      const visitedIds = this.getVisitedEventIds();
      const list = Registry.getDynastiesWithEvents({ visitedEventIds: visitedIds });
      if (Array.isArray(list) && list.length > 0) return list;
    }
    // 极端兜底：若注册表未导出新 API，按 DYNASTIES 或 stations 构造基础两级结构
    const dynasties = Array.isArray(Registry.DYNASTIES) ? Registry.DYNASTIES : [];
    const visitedSet = new Set(this.getVisitedEventIds());
    if (dynasties.length > 0) {
      return dynasties.map((d) => {
        const stList = (store?.stations || []).filter(
          (s) => s.dynastyId === d.id || (!s.dynastyId && s.act === d.act),
        );
        const events = stList.map((s) => ({
          id: s.id,
          eventId: s.id,
          stationId: s.id,
          dynastyId: d.id,
          dynastyName: d.name,
          title: s.title,
          yearLabel: s.yearLabel || d.range || '',
          region: s.region || '',
          mood: s.mood || 'prosperous',
          status: 'ready',
          stationIndex: s.index,
          displayNo: s.displayNo,
          quote: s.quote || s.dwell || '',
          overview: s.dwell || s.quote || '',
          impact: '',
          causedBy: [],
          ledTo: [],
          items: [],
          eventHighlights: Array.isArray(s.eventHighlights) ? s.eventHighlights : [],
          station: s,
        }));
        return {
          ...d,
          events,
          readyEvents: events,
          plannedEvents: [],
          stations: stList,
          readyCount: events.length,
          totalCount: events.length,
          visitedCount: events.filter((e) => visitedSet.has(e.id)).length,
        };
      });
    }
    return [];
  }

  getVisitedEventIds() {
    const set = new Set();
    const { store } = this.ctx;
    const ve = store?.visitedEvents || store?.progress?.visitedEvents || [];
    const vs = store?.progress?.visitedStations || [];
    for (const id of ve) set.add(id);
    for (const id of vs) set.add(id);
    return [...set];
  }

  isEventVisited(evOrId) {
    if (!evOrId) return false;
    const { store } = this.ctx;
    if (typeof store?.isEventVisited === 'function') {
      const id = typeof evOrId === 'string' ? evOrId : (evOrId.id || evOrId.stationId || evOrId.catalogEventId);
      if (id && store.isEventVisited(id)) return true;
    }
    const visited = new Set(this.getVisitedEventIds());
    if (typeof evOrId === 'string') return visited.has(evOrId);
    return visited.has(evOrId.id)
      || (evOrId.stationId && visited.has(evOrId.stationId))
      || (evOrId.catalogEventId && visited.has(evOrId.catalogEventId));
  }

  isItemDiscovered(stationId, item, fallbackSpotIdx = -1) {
    if (!item) return false;
    const { store } = this.ctx;
    if (stationId && typeof store?.isItemDiscovered === 'function') {
      if (store.isItemDiscovered(stationId, item)) return true;
    }
    const label = typeof item === 'string' ? item.trim() : String(item.label || '').trim();
    const discovered = store?.discoveredItems || store?.progress?.discoveredItems || [];
    if (Array.isArray(discovered) && stationId && label) {
      if (discovered.some((d) => d && d.stationId === stationId && d.label === label)) {
        return true;
      }
    }
    if (stationId && fallbackSpotIdx >= 0) {
      const readList = store?.progress?.readHotspots?.[stationId] || [];
      if (readList.includes(fallbackSpotIdx)) return true;
    }
    return false;
  }

  getEventRecord(eventId) {
    if (!isNonEmptyStr(eventId)) return null;
    const { store } = this.ctx;
    if (typeof store?.getEventDetail === 'function') {
      const found = store.getEventDetail(eventId);
      if (found) return found;
    }
    if (typeof Registry.getEventCatalogItem === 'function') {
      const found = Registry.getEventCatalogItem(eventId);
      if (found) return found;
    }
    const dynasties = this.getDynastyCatalog();
    for (const d of dynasties) {
      const hit = (d.events || []).find(
        (e) => e.id === eventId || e.eventId === eventId || e.catalogEventId === eventId || e.stationId === eventId,
      );
      if (hit) return hit;
    }
    return null;
  }

  getCurrentDynasty() {
    const { store } = this.ctx;
    if (store?.currentDynasty) return store.currentDynasty;
    const st = store?.currentStation;
    const dynasties = this.getDynastyCatalog();
    if (st) {
      const bySt = dynasties.find(
        (d) => d.id === st.dynastyId || (d.events || []).some((e) => e.stationId === st.id || e.id === st.id),
      );
      if (bySt) return bySt;
    }
    return dynasties[0] || { id: '01-xinshiqi', num: 1, name: '上古', range: '' };
  }

  setViewingDynasty(dynastyId) {
    if (dynastyId) {
      this._viewingDynastyId = dynastyId;
    }
  }

  getViewingDynasty() {
    const dynasties = this.getDynastyCatalog();
    const viewingId = this._viewingDynastyId || this.getCurrentDynasty()?.id || dynasties[0]?.id;
    return dynasties.find((d) => d.id === viewingId) || dynasties[0] || null;
  }

  _getEventShortChipTitle(ev, dynastyName) {
    const raw = String(ev?.title || '').trim();
    if (!raw) return ev?.id || '历史事件';
    // 去掉与当前一级朝代完全重复的前缀，使二级事件卡片精炼可读
    const prefixes = [`${dynastyName} · `, `${dynastyName}·`, `${dynastyName}朝 · `, `${dynastyName}朝·`];
    for (const p of prefixes) {
      if (raw.startsWith(p) && raw.length > p.length) {
        return raw.slice(p.length).trim();
      }
    }
    return raw;
  }

  navigateToEvent(eventId) {
    if (!isNonEmptyStr(eventId)) return false;
    const { store, tour, audio } = this.ctx;
    audio.unlock();
    if (store.introVisible) {
      store.dismissIntro();
    }
    if (typeof store.selectByEventId === 'function') {
      const ok = store.selectByEventId(eventId);
      if (ok) {
        if (tour.active) {
          tour.jumpToStation(store.currentIndex);
        }
        this.closeDynastyPopover();
        return true;
      }
      return false;
    }
    const station = typeof Registry.findStationByEventId === 'function'
      ? Registry.findStationByEventId(eventId)
      : (store.stations || []).find((s) => s.id === eventId);
    if (!station) return false;
    if (tour.active) {
      tour.jumpToStation(station.index);
    }
    store.selectStation(station.index);
    this.closeDynastyPopover();
    return true;
  }

  // ==========================================================================
  // 站内微进度丝线
  // ==========================================================================

  _getStageTravel() {
    return this.ctx.store?.stageTravel || 6400;
  }

  _getStageRatio(distance = this.ctx.store?.distance ?? 0) {
    const travel = this._getStageTravel();
    const d = Number.isFinite(distance) ? distance : 0;
    return Math.max(0, Math.min(1, d / travel));
  }

  _clearStageTipHoldTimer() {
    if (this._stageTipHoldTimer) {
      clearTimeout(this._stageTipHoldTimer);
      this._stageTipHoldTimer = null;
    }
  }

  _syncStageTipText(pct, forceVerbose) {
    const tip = this._stageProgressTip;
    if (!tip) return;
    const verbose = Boolean(forceVerbose || this._stageSeeking || this._stageHovered || this._stageTipHold);
    const nextText = verbose ? `本站 ${pct}%` : `${pct}%`;
    if (nextText === this._lastStageTipText) return;
    this._lastStageTipText = nextText;
    tip.textContent = nextText;
  }

  _scheduleStageTipRestore(el, delayMs = 1400) {
    this._clearStageTipHoldTimer();
    this._stageTipHold = true;
    this._stageTipHoldTimer = setTimeout(() => {
      this._stageTipHold = false;
      this._stageTipHoldTimer = null;
      const node = this._stageProgressEl || el;
      if (node) node.classList.remove('is-seeking', 'is-dragging', 'is-active');
      this._syncStageTipText(this._lastStagePct >= 0 ? this._lastStagePct : 0, false);
    }, delayMs);
  }

  _ratioFromStagePointer(el, clientX) {
    const rect = el.getBoundingClientRect();
    if (!rect || rect.width <= 0) return null;
    return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
  }

  seekStageTo(ratio) {
    const { store, tour, audio } = this.ctx;
    const clamped = Math.max(0, Math.min(1, ratio));
    audio?.unlock?.();
    if (store.introVisible) {
      store.dismissIntro();
    }
    if (store.mode === 'auto') {
      tour.stop();
      store.mode = 'stopped';
      this.ctx.syncTourPanel();
    }

    if (typeof store.seekStageProgress === 'function') {
      store.seekStageProgress(clamped);
    } else {
      const travel = this._getStageTravel();
      store.distance = clamped * travel;
      store.speed = 0;
      if (store.distance < travel - 60) {
        store._endEmitted = false;
        this.ctx.setNextStation(false);
      }
    }

    const nowTime = this.ctx.getLastRenderTime() ?? (performance.now() / 1000);
    this.ctx.updateHotspotPositions(store.distance, nowTime);
    this.updateStageProgress(store.distance, { force: true, fromSeek: true, verboseTip: true });
  }

  _bindStageProgress() {
    const el = this._stageProgressEl;
    if (!el) return;

    const finishSeek = (e) => {
      if (!this._stageSeeking) return;
      if (e && e.pointerId !== undefined && this._stageSeekPointerId !== null && e.pointerId !== this._stageSeekPointerId) {
        return;
      }
      const pid = this._stageSeekPointerId;
      this._stageSeeking = false;
      this._stageSeekPointerId = null;
      el.classList.remove('is-seeking');
      if (pid !== null) {
        try {
          if (el.hasPointerCapture && el.hasPointerCapture(pid)) {
            el.releasePointerCapture(pid);
          }
        } catch {}
      }
      this._scheduleStageTipRestore(el, 1400);
    };

    el.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (this._stageSeekPointerId !== null && this._stageSeekPointerId !== e.pointerId) return;
      e.preventDefault();
      e.stopPropagation();
      this._clearStageTipHoldTimer();
      this._stageSeekPointerId = e.pointerId;
      this._stageSeeking = true;
      this._stageTipHold = true;
      el.classList.add('is-seeking', 'is-dragging', 'is-active');
      try { el.setPointerCapture(e.pointerId); } catch {}
      try { el.focus({ preventScroll: true }); } catch {}
      const ratio = this._ratioFromStagePointer(el, e.clientX);
      if (ratio !== null) this.seekStageTo(ratio);
    });

    el.addEventListener('pointermove', (e) => {
      if (!this._stageSeeking || e.pointerId !== this._stageSeekPointerId) return;
      e.preventDefault();
      const ratio = this._ratioFromStagePointer(el, e.clientX);
      if (ratio !== null) this.seekStageTo(ratio);
    });

    el.addEventListener('pointerup', finishSeek);
    el.addEventListener('pointercancel', finishSeek);
    el.addEventListener('lostpointercapture', finishSeek);
    window.addEventListener('pointerup', finishSeek);
    window.addEventListener('pointercancel', finishSeek);

    el.addEventListener('pointerenter', (e) => {
      if (e.pointerType === 'touch') return;
      this._stageHovered = true;
      this._syncStageTipText(this._lastStagePct >= 0 ? this._lastStagePct : Math.round(this._getStageRatio() * 100), true);
    });

    el.addEventListener('pointerleave', (e) => {
      if (e.pointerType === 'touch') return;
      this._stageHovered = false;
      this._syncStageTipText(this._lastStagePct >= 0 ? this._lastStagePct : Math.round(this._getStageRatio() * 100), false);
    });

    el.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight' && e.key !== 'Home' && e.key !== 'End') return;
      e.preventDefault();
      e.stopPropagation();
      const cur = this._getStageRatio();
      let next = cur;
      if (e.key === 'ArrowLeft') next = cur - 0.05;
      else if (e.key === 'ArrowRight') next = cur + 0.05;
      else if (e.key === 'Home') next = 0;
      else if (e.key === 'End') next = 1;

      el.classList.add('is-dragging', 'is-active');
      this._stageTipHold = true;
      this.seekStageTo(next);
      this._scheduleStageTipRestore(el, 1400);
    });
  }

  resetStageProgress() {
    this._clearStageTipHoldTimer();
    if (this._stageMoveTimer) {
      clearTimeout(this._stageMoveTimer);
      this._stageMoveTimer = null;
    }
    this._stageMoving = false;
    this._stageSeeking = false;
    this._stageSeekPointerId = null;
    this._stageTipHold = false;
    this._lastStageDist = 0;
    this._lastStageTravel = -1;
    this._lastStageRatioKey = '';
    this._lastStagePct = -1;
    this._lastStageTipText = '';

    const el = this._stageProgressEl;
    if (el) {
      el.classList.remove('is-seeking', 'is-dragging', 'is-moving', 'is-active');
    }
    this.updateStageProgress(0, { force: true, fromSeek: true, verboseTip: false });
  }

  updateStageProgress(distance = this.ctx.store?.distance ?? 0, opts = {}) {
    const el = this._stageProgressEl;
    if (!el) return;

    const travel = this._getStageTravel();
    const dist = Number.isFinite(distance) ? Math.max(0, Math.min(travel, distance)) : 0;

    if (!opts.fromSeek && !this._stageSeeking && this._lastStageDist >= 0 && Math.abs(dist - this._lastStageDist) > 0.05) {
      if (!this._stageMoving) {
        this._stageMoving = true;
        el.classList.add('is-moving');
      }
      if (this._stageMoveTimer) clearTimeout(this._stageMoveTimer);
      this._stageMoveTimer = setTimeout(() => {
        this._stageMoving = false;
        this._stageMoveTimer = null;
        this._stageProgressEl?.classList.remove('is-moving');
      }, 1200);
    }

    const ratio = travel > 0 ? Math.max(0, Math.min(1, dist / travel)) : 0;
    const ratioKey = (ratio * 100).toFixed(2);
    const pct = Math.round(ratio * 100);

    const geomChanged = Boolean(opts.force || ratioKey !== this._lastStageRatioKey || travel !== this._lastStageTravel);
    const pctChanged = Boolean(opts.force || pct !== this._lastStagePct);

    if (geomChanged) {
      this._lastStageRatioKey = ratioKey;
      this._lastStageTravel = travel;
      const pctCss = `${ratioKey}%`;
      if (this._stageProgressFill) this._stageProgressFill.style.width = pctCss;
      if (this._stageProgressDot) this._stageProgressDot.style.left = pctCss;
    }

    if (pctChanged) {
      this._lastStagePct = pct;
      el.setAttribute('aria-valuenow', String(pct));
      el.setAttribute('aria-valuetext', `本站 ${pct}%`);
    }

    if (geomChanged || pctChanged || opts.verboseTip !== undefined) {
      this._syncStageTipText(pct, opts.verboseTip);
    }

    this._lastStageDist = dist;
  }

  // ==========================================================================
  // 底部导航栏「一级目录：朝代 → 二级目录：历史事件」与横屏朝代浮层
  // ==========================================================================

  renderTimeline() {
    const { store, audio } = this.ctx;
    const dynasties = this.getDynastyCatalog();
    const currentDynasty = this.getCurrentDynasty();
    const viewingId = this._viewingDynastyId || currentDynasty?.id || dynasties[0]?.id;
    const viewingDynasty = dynasties.find((d) => d.id === viewingId) || dynasties[0];
    if (!viewingDynasty) return;
    this._viewingDynastyId = viewingDynasty.id;

    const currentStationId = store.currentStation?.id || '';

    // 1. 渲染一级朝代胶囊栏（桌面/平板/竖屏完整展示 20 朝）
    const dynastyBar = this.$('dynastyBar');
    if (dynastyBar) {
      dynastyBar.innerHTML = '';
      for (const d of dynasties) {
        const total = d.totalCount ?? (d.events?.length || 0);
        const readyCount = d.readyCount ?? (d.events || []).filter((e) => e.status === 'ready').length;
        const visitedCount = d.visitedCount ?? (d.events || []).filter((e) => this.isEventVisited(e)).length;
        const isViewing = d.id === viewingDynasty.id;
        const isCurrent = d.id === currentDynasty?.id;

        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'dynasty-chip';
        if (readyCount > 0) chip.classList.add('has-live');
        if (visitedCount > 0) chip.classList.add('has-visited');
        if (isCurrent) chip.classList.add('is-current');
        if (isViewing) chip.classList.add('is-viewing', 'is-active');
        chip.dataset.dynastyId = d.id;
        chip.setAttribute('role', 'tab');
        chip.setAttribute('aria-selected', String(isViewing));
        chip.title = `${d.name}${d.range ? `（${d.range}）` : ''} · 共 ${total} 件历史事件${readyCount ? `，已上线 ${readyCount} 件` : ''}${visitedCount ? `，已漫游 ${visitedCount} 件` : ''}`;
        chip.innerHTML = `<span class="dyn-name">${escapeHtml(d.name)}</span><span class="dyn-count">${total}</span>`;
        chip.addEventListener('click', () => {
          audio.unlock();
          this._viewingDynastyId = d.id;
          this.closeDynastyPopover();
          this.renderTimeline();
          this._scrollHorizontalToCenter(dynastyBar, chip, 'smooth');
        });
        dynastyBar.appendChild(chip);
        if (isViewing && !store.introVisible) {
          this._scrollHorizontalToCenter(dynastyBar, chip, 'auto');
        }
      }
    }

    // 2. 更新卷首朝代提示与手机横屏左侧「朝代 ▾」胶囊文案
    const totalEvents = viewingDynasty.totalCount ?? (viewingDynasty.events?.length || 0);
    const readyEvents = viewingDynasty.readyCount ?? (viewingDynasty.events || []).filter((e) => e.status === 'ready').length;
    const tlActLabel = this.$('tlActLabel');
    if (tlActLabel) {
      tlActLabel.textContent = `${viewingDynasty.name}${viewingDynasty.range ? `（${viewingDynasty.range}）` : ''} · ${totalEvents} 件历史事件${readyEvents > 0 ? `（已上线 ${readyEvents} 件）` : '（博物总目预告）'}`;
    }
    const pickerName = this.$('dynastyPickerName');
    if (pickerName) {
      pickerName.textContent = viewingDynasty.name;
    }

    // 3. 同步渲染手机横屏紧凑朝代选择浮层
    this._renderDynastyPopover(dynasties, viewingDynasty.id, currentDynasty?.id);

    // 4. 渲染二级目录：当前选中朝代下的全部具体历史事件
    const tl = this.$('timeline');
    if (!tl) return;
    tl.innerHTML = '';

    const events = viewingDynasty.events || [];
    if (!events.length) {
      const empty = document.createElement('span');
      empty.className = 'tl-tip';
      empty.textContent = '该朝代历史事件整理中';
      tl.appendChild(empty);
      return;
    }

    let activeChip = null;
    events.forEach((ev, idx) => {
      const isLive = ev.status === 'ready' || Boolean(ev.stationId);
      const isActive = isLive && (ev.id === currentStationId || ev.stationId === currentStationId);
      const isVisited = isLive && this.isEventVisited(ev);
      const shortTitle = this._getEventShortChipTitle(ev, viewingDynasty.name);

      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = `event-chip ${isLive ? 'is-live' : 'is-planned'}${isActive ? ' is-active' : ''}${isVisited ? ' is-visited' : ''}${ev.mood === 'turbulent' ? ' is-turbulent' : ''}`;
      chip.dataset.eventId = ev.id;
      if (ev.stationId) chip.dataset.stationId = ev.stationId;
      chip.setAttribute('role', 'tab');
      chip.setAttribute('aria-selected', String(isActive));
      chip.title = isLive
        ? `${ev.title}（${ev.yearLabel || ''}）· 点击进入长卷`
        : `${ev.title}（${ev.yearLabel || ''}）· 规划中事件，点击查看导览与博物馆专题`;

      if (isLive) {
        const noText = ev.displayNo ? String(ev.displayNo) : String(idx + 1).padStart(2, '0');
        chip.innerHTML = `<span class="chip-no">${escapeHtml(noText)}</span><span>${escapeHtml(shortTitle)}</span>`;
        chip.addEventListener('click', () => {
          audio.unlock();
          if (store.introVisible) store.dismissIntro();
          this.navigateToEvent(ev.id);
          this._scrollHorizontalToCenter(tl, chip, 'smooth');
        });
      } else {
        chip.innerHTML = `<span>${escapeHtml(shortTitle)}</span><span class="event-tag">导览</span>`;
        chip.addEventListener('click', () => {
          audio.unlock();
          this.ctx.onOpenEventBrief(ev.id);
        });
      }

      tl.appendChild(chip);
      if (isActive) activeChip = chip;
    });

    if (activeChip && !store.introVisible) {
      this._scrollHorizontalToCenter(tl, activeChip, 'auto');
      requestAnimationFrame(() => {
        if (store.currentStation?.id === currentStationId && !store.introVisible) {
          this._scrollHorizontalToCenter(tl, activeChip, 'smooth');
        }
      });
    }
  }

  _renderDynastyPopover(dynasties, viewingId, currentId) {
    const pop = this.$('dynastyPopover');
    if (!pop) return;
    pop.innerHTML = '';
    for (const d of dynasties) {
      const total = d.totalCount ?? (d.events?.length || 0);
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'dynasty-pop-item';
      if (d.id === viewingId) item.classList.add('is-viewing');
      if (d.id === currentId && d.id !== viewingId) item.style.borderColor = 'rgba(243, 212, 133, 0.56)';
      item.innerHTML = `<span>${escapeHtml(d.name)}</span><span class="pop-cnt">${total}</span>`;
      item.addEventListener('click', () => {
        this.ctx.audio.unlock();
        this._viewingDynastyId = d.id;
        this.closeDynastyPopover();
        this.renderTimeline();
      });
      pop.appendChild(item);
    }
  }

  toggleDynastyPopover() {
    const pop = this.$('dynastyPopover');
    const btn = this.$('btnDynastyPicker');
    if (!pop || !btn) return;
    this._dynastyPopoverOpen = !this._dynastyPopoverOpen;
    pop.hidden = !this._dynastyPopoverOpen;
    btn.setAttribute('aria-expanded', String(this._dynastyPopoverOpen));
  }

  closeDynastyPopover() {
    if (!this._dynastyPopoverOpen) return;
    this._dynastyPopoverOpen = false;
    const pop = this.$('dynastyPopover');
    const btn = this.$('btnDynastyPicker');
    if (pop) pop.hidden = true;
    if (btn) btn.setAttribute('aria-expanded', 'false');
  }

  _scrollHorizontalToCenter(container, chip, behavior = 'smooth') {
    if (!container || !chip) return;
    const cRect = container.getBoundingClientRect();
    const elRect = chip.getBoundingClientRect();
    if (cRect.width <= 0 || elRect.width <= 0) return;
    const chipCenter = (elRect.left - cRect.left) + container.scrollLeft + elRect.width * 0.5;
    const maxScroll = Math.max(0, container.scrollWidth - container.clientWidth);
    const targetLeft = Math.max(0, Math.min(maxScroll, chipCenter - container.clientWidth * 0.5));
    if (typeof container.scrollTo === 'function') {
      container.scrollTo({ left: targetLeft, behavior });
    } else {
      container.scrollLeft = targetLeft;
    }
  }
}
