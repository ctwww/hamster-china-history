// 全端 UI 主控协调器：驱动展签、动态参数卡、舞台人/物/景观察热点、沉浸巡游条与纪念长卷海报，
// 并协调底部两级目录/微进度丝线（TimelineNavController）与卷首导览/史册总目/观察考据弹窗（AtlasModalController）
import { STAGE_W, STAGE_H } from '../engine/viewport.js';
import { renderPoster } from '../engine/poster.js';
import { TimelineNavController } from './timeline-nav.js';
import { AtlasModalController } from './atlas-modal.js';
import { QuizCenterController } from './quiz-center.js';
import { getStationQuiz } from '../content/station-quizzes.js';

// 各站及双阶段节拍的精准配乐展示文案（彻底根治复用他站乐谱时文案串台）
const STATION_TRACK_TITLES = Object.freeze({
  '04-zhanguo': Object.freeze({
    schools: '稷下百家 · 雅乐编钟与古琴',
  }),
  '06-xihan': Object.freeze({
    mobei: '汉武雄风 · 漠北战鼓与汉风',
    silkroad: '汉武雄风 · 丝路驼铃',
    main: '汉武雄风 · 丝路驼铃',
  }),
  '11-sui': Object.freeze({
    revolt: '隋末烽烟 · 急鼓悲弦',
  }),
  '16-songyang': Object.freeze({
    yuan: '大元气象 · 驿路丹陛与长调',
  }),
  '17-ming-zhenghe': Object.freeze({
    voyage: '郑和下西洋 · 碧海云帆雅乐',
  }),
  '18-ming-jiangnan': Object.freeze({
    wall: '明中期边关 · 长城鼓角与雄风',
    jiangnan: '明中期江南 · 丝竹评弹',
    main: '明中期江南 · 丝竹评弹',
  }),
});

const CATEGORY_META = Object.freeze({
  person: Object.freeze({ badge: '人', label: '代表人物', full: '人 · 代表人物' }),
  object: Object.freeze({ badge: '物', label: '历史文物', full: '物 · 历史文物' }),
  scene: Object.freeze({ badge: '景', label: '时代景观', full: '景 · 时代景观' }),
});

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function normalizeCategory(rawCat, kind = '') {
  const cat = String(rawCat || '').trim().toLowerCase();
  if (cat === 'person' || cat === 'object' || cat === 'scene') return cat;
  if (cat === 'event') return 'scene';
  const k = String(kind || '');
  if (/人物|群星|群像|帝王|名臣|诗人|词人|将领|学者|名家|英雄|先驱|思想家|科学家|医家|僧侣/.test(k)) {
    return 'person';
  }
  if (/器物|文物|青铜|瓷器|书画|典籍|发明|农具|服饰|舟车|货币|玉器|乐器|兵器|纸墨|丝帛|宝船/.test(k)) {
    return 'object';
  }
  return 'scene';
}

export class UIController {
  constructor({ store, tour, audio, viewport, onJumpFinale }) {
    this.store = store;
    this.tour = tour;
    this.audio = audio;
    this.viewport = viewport;
    this.onJumpFinale = onJumpFinale;
    this.toastTimer = null;
    this._activePins = [];
    this.farParallax = 0.18;
    this.patrolResolver = null;
    this._lastRenderTime = null;

    this.$ = (id) => document.getElementById(id);

    this.timelineNav = new TimelineNavController({
      store: this.store,
      tour: this.tour,
      audio: this.audio,
      $: this.$,
      getLastRenderTime: () => this._lastRenderTime,
      setNextStation: (visible) => this.setNextStation(visible),
      syncTourPanel: () => this.syncTourPanel(),
      updateHotspotPositions: (distance, time) => this.updateHotspotPositions(distance, time),
      onOpenEventBrief: (eventId) => this.atlasModal.openEventBriefModal(eventId),
    });

    this.atlasModal = new AtlasModalController({
      store: this.store,
      tour: this.tour,
      audio: this.audio,
      $: this.$,
      getDynastyCatalog: () => this.timelineNav.getDynastyCatalog(),
      getCurrentDynasty: () => this.timelineNav.getCurrentDynasty(),
      getEventRecord: (eventId) => this.timelineNav.getEventRecord(eventId),
      isEventVisited: (evOrId) => this.timelineNav.isEventVisited(evOrId),
      isItemDiscovered: (stationId, item, fallbackSpotIdx) =>
        this.timelineNav.isItemDiscovered(stationId, item, fallbackSpotIdx),
      navigateToEvent: (eventId) => this.timelineNav.navigateToEvent(eventId),
      seekStageTo: (ratio) => this.timelineNav.seekStageTo(ratio),
      renderHotspots: () => this.renderHotspots(),
    });

    this.quizCenter = new QuizCenterController({
      store: this.store,
      audio: this.audio,
      ui: this,
    });

    this._bindEvents();
    this.renderTimeline();
    this.syncStation();
    this.syncBadgeChip();
    this.syncAudioButton();
    this._applyResponsiveDefaults();

    window.addEventListener('resize', () => {
      this._applyResponsiveDefaults();
      this.timelineNav.renderTimeline();
    });

    // 监听外部/自动巡游/图鉴发现等状态事件
    this.store.on((event) => {
      if (event === 'paramChanged') {
        this._syncControlValues();
      } else if (event === 'itemDiscovered') {
        this.atlasModal.onItemDiscovered();
      } else if (event === 'tourScopeChanged') {
        this.syncTourPanel();
      }
    });
  }

  // ==========================================================================
  // 委托子控制器的公开接口（保持与外部调用方 100% 兼容）
  // ==========================================================================

  getDynastyCatalog() {
    return this.timelineNav.getDynastyCatalog();
  }

  renderTimeline() {
    this.timelineNav.renderTimeline();
  }

  resetStageProgress() {
    this.timelineNav.resetStageProgress();
  }

  updateStageProgress(distance = this.store?.distance ?? 0, opts = {}) {
    this.timelineNav.updateStageProgress(distance, opts);
  }

  openObserveModal(st, spot) {
    this.atlasModal.openObserveModal(st, spot);
  }

  openEventBriefModal(eventId) {
    this.atlasModal.openEventBriefModal(eventId);
  }

  openCodex(tab = 'dynasties') {
    this.atlasModal.openCodex(tab);
  }

  // ==========================================================================
  // 响应式默认、互动参数与事件绑定
  // ==========================================================================

  // 手机横屏矮屏（height <= 540px）默认将左上展签轻收为古卷单行签，释放最大画幅
  _applyResponsiveDefaults() {
    const isCompactLandscape = window.innerHeight <= 540 && window.innerWidth > window.innerHeight;
    if (isCompactLandscape && this.$('plate') && !this.$('plate').classList.contains('is-collapsed')) {
      this.$('plate').classList.add('is-collapsed');
      if (this.$('btnPlateToggle')) {
        this.$('btnPlateToggle').textContent = '展开 ▾';
        this.$('btnPlateToggle').setAttribute('aria-expanded', 'false');
      }
    }
  }

  _syncControlValues() {
    const st = this.store.currentStation;
    if (!st) return;
    const primary = (st.controls || [])[0];
    const rangeEl = document.querySelector('#ctrlBody .ctrl-range');
    if (rangeEl && primary?.type === 'range') {
      const v = this.store.currentParam;
      const pct = Math.round(v * 100);
      rangeEl.value = String(pct);
      const valEl = this.$('ctrlVal');
      if (valEl) {
        valEl.textContent = v < 0.35 ? (primary.minLabel || '前段') : v > 0.65 ? (primary.maxLabel || '后段') : `${pct}%`;
      }
    }
    document.querySelectorAll('#ctrlBody .ctrl-beat-btn').forEach((b, i) => {
      b.classList.toggle('is-active', i === this.store.activeBeatIdx);
    });
  }

  _bindEvents() {
    // 开场封面入口：主按钮「启程巡游」一键进入自动巡游，次按钮「自由骑行探索」，并支持右上角「封面」随时重温封面
    this.$('btnStartTour').addEventListener('click', () => {
      this.audio.unlock();
      this.store.selectStation(0, { silent: true });
      this.store.dismissIntro();
      this.startTour(0);
    });

    this.$('btnStartRide').addEventListener('click', () => {
      this.audio.unlock();
      this.store.selectStation(0, { silent: true });
      this.store.dismissIntro();
      this.showToast('长按空格或右下角「骑行」开始漫游，也可随时点「巡游」开启自动巡游');
    });

    this.$('btnJumpFinale').addEventListener('click', () => {
      this.audio.unlock();
      this.store.dismissIntro();
      if (typeof this.onJumpFinale === 'function') this.onJumpFinale();
    });

    const introEl = this.$('introOverlay');
    const introStage = introEl?.querySelector('.intro-stage');
    if (introEl && introStage) {
      introEl.addEventListener('pointermove', (e) => {
        if (introEl.classList.contains('is-hidden')) return;
        const nx = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
        const ny = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
        introStage.style.setProperty('--px', `${(-nx * 9).toFixed(1)}px`);
        introStage.style.setProperty('--py', `${(-ny * 6).toFixed(1)}px`);
      });
    }

    const btnCover = this.$('btnShowCover');
    if (btnCover && introEl) {
      btnCover.addEventListener('click', () => {
        this.audio.unlock();
        if (this.tour.active) {
          this.tour.stop();
          this.store.mode = 'stopped';
          this.syncTourPanel();
        }
        this.store.introVisible = true;
        introEl.classList.remove('is-hidden');
        document.getElementById('app')?.classList.add('intro-on');
      });
    }

    // 右上角工具栏
    this.$('btnObserve').addEventListener('click', () => {
      this.audio.unlock();
      this.store.observeMode = !this.store.observeMode;
      document.getElementById('app').classList.toggle('is-observing', this.store.observeMode);
      this.syncObserve();
    });

    // 卷尾「前往下一站」引导（骑到本站长卷尽头时浮现）
    this.$('btnNextStation').addEventListener('click', () => {
      this.audio.unlock();
      const last = this.store.currentIndex >= this.store.stations.length - 1;
      this.store.selectStation(last ? 0 : this.store.currentIndex + 1);
      this.setNextStation(false);
    });

    // 左上角历史展签一键收缩/展开
    const plate = this.$('plate');
    const plateBtn = this.$('btnPlateToggle');
    if (plate && plateBtn) {
      const togglePlate = () => {
        const collapsed = plate.classList.toggle('is-collapsed');
        plateBtn.setAttribute('aria-expanded', String(!collapsed));
        plateBtn.textContent = collapsed ? '展开 ▾' : '收起 ▴';
        plateBtn.blur();
      };
      plateBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        togglePlate();
      });
      plate.addEventListener('click', (e) => {
        if (e.target.closest?.('#btnEventBrief')) return;
        if (plate.classList.contains('is-collapsed')) {
          togglePlate();
        }
      });
    }

    this.$('btnAuto').addEventListener('click', () => {
      this.audio.unlock();
      if (this.tour.active) {
        this.tour.stop();
        this.store.mode = 'stopped';
        this.syncTourPanel();
        this.showToast('已退出自动巡游，可自由骑行与探索');
      } else {
        this.startTour(this.store.currentIndex);
      }
    });

    this.$('btnAudio').addEventListener('click', () => {
      this.audio.unlock();
      const next = !this.audio.enabled;
      this.audio.setEnabled(next);
      this.store.updateSetting('bgmEnabled', next);
      this.syncAudioButton();
      this.showToast(next ? '已开启时代配乐与音效' : '已静音');
    });

    this.$('btnPoster').addEventListener('click', () => {
      this.audio.unlock();
      this.openPoster();
    });

    this.$('btnProfile')?.addEventListener('click', () => {
      this.audio.unlock();
      this.quizCenter.openProfile();
    });

    this.$('btnQuizElder')?.addEventListener('click', () => {
      this.audio.unlock();
      this.quizCenter.openQuiz(this.store.currentStation);
    });

    // 人物古卷内心独白轻气泡：点击直接打开该人物交互对话弹窗
    const monoEl = this.$('monologueBubble');
    if (monoEl) {
      monoEl.addEventListener('click', (e) => {
        e.stopPropagation();
        const hit = this._monologueActivePin;
        if (!hit || !hit.spot) return;
        this.audio.unlock();
        this.audio.sfx('step', { freq: 660 });
        const st = this.store.currentStation;
        if (!st) return;
        this.store.markHotspotRead(st.id, hit.idx);
        this.store.markItemDiscovered?.(st.id, { ...hit.spot, category: 'person' });
        this.atlasModal.openObserveModal(st, { ...hit.spot, category: 'person' });
        this.renderHotspots();
        monoEl.blur();
      });
    }

    // 沉浸巡游面板控制
    this.$('btnTourPause').addEventListener('click', () => {
      const paused = this.tour.togglePause();
      this.$('btnTourPause').textContent = paused ? '继续' : '暂停';
    });

    this.$('btnTourSpeed').addEventListener('click', () => {
      const sp = this.tour.cycleSpeed();
      this.store.updateSetting('tourSpeed', sp);
      this.$('btnTourSpeed').textContent = `${sp.toFixed(1)}x`;
    });

    this.$('btnTourNext').addEventListener('click', () => {
      const next = Math.min(this.store.stations.length - 1, this.store.currentIndex + 1);
      this.tour.jumpToStation(next);
      this.store.selectStation(next, { fromTour: true });
    });

    // 所有点击按钮自动释放焦点，避免空格键再次误点按钮
    document.querySelectorAll('button').forEach((b) => {
      b.addEventListener('click', () => b.blur());
    });

    // 踩踏踏板（统一 Pointer Events，兼容鼠标与移动端触屏长按）
    const pedal = this.$('btnPedal');
    const pressOn = (e) => {
      e.preventDefault();
      this.audio.unlock();
      this.timelineNav.closeDynastyPopover();
      if (this.store.introVisible) {
        this.store.dismissIntro();
      }
      this.store.setPedal(true);
      pedal.classList.add('is-pressing');
    };
    const pressOff = () => {
      if (this.store.pedalPressed) this.store.setPedal(false);
      pedal.classList.remove('is-pressing');
    };
    pedal.addEventListener('pointerdown', pressOn);
    window.addEventListener('pointerup', pressOff);
    window.addEventListener('pointercancel', pressOff);
    pedal.addEventListener('pointerleave', pressOff);

    // 键盘控制（仅文本输入框跳过空格；滑块 range 按空格照常踩踏前进）
    window.addEventListener('keydown', (e) => {
      const tag = e.target?.tagName;
      const type = e.target?.type;
      if (tag === 'TEXTAREA' || (tag === 'INPUT' && type !== 'range')) {
        if (e.code === 'Escape') {
          e.target.blur();
          this.closeModals();
        }
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        if (document.activeElement && document.activeElement !== document.body) {
          document.activeElement.blur();
        }
        this.audio.unlock();
        this.timelineNav.closeDynastyPopover();
        if (this.store.introVisible) this.store.dismissIntro();
        this.store.setPedal(true);
        pedal.classList.add('is-pressing');
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        this.audio.unlock();
        this.store.stepStation(1);
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        this.audio.unlock();
        this.store.stepStation(-1);
      } else if (e.code === 'Escape') {
        this.closeModals();
      }
    });

    window.addEventListener('keyup', (e) => {
      if (e.code === 'Space') {
        this.store.setPedal(false);
        pedal.classList.remove('is-pressing');
      }
    });

    window.addEventListener('blur', () => {
      if (this.store.pedalPressed) this.store.setPedal(false);
      pedal.classList.remove('is-pressing');
    });

    // 通用弹窗关闭
    document.querySelectorAll('[data-close]').forEach((el) => {
      el.addEventListener('click', () => {
        const targetId = el.getAttribute('data-close');
        const target = this.$(targetId);
        if (target) target.hidden = true;
      });
    });

    // 下载 PNG 海报（Android APK 走原生 MediaStore 相册写入桥接；Web/手机浏览器同步提供长按保存兜底）
    this.$('btnDownloadPoster').addEventListener('click', () => {
      const canvas = this.$('posterCanvas');
      const filename = `仓鼠骑游中国史-华夏行旅长卷-${new Date().toISOString().slice(0, 10)}.png`;
      let dataUrl = '';
      try {
        dataUrl = canvas.toDataURL('image/png');
      } catch (err) {
        this.showToast(`生成海报图片失败：${err?.message || '画布导出受限'}`);
        return;
      }

      if (window.AndroidBridge && typeof window.AndroidBridge.savePosterPng === 'function') {
        try {
          const raw = window.AndroidBridge.savePosterPng(dataUrl, filename);
          const res = typeof raw === 'string' ? JSON.parse(raw) : raw;
          if (res && res.ok) {
            this.showToast(res.message || '海报已保存到系统相册');
          } else {
            this.showToast((res && res.message) || '海报保存失败，可长按海报图片保存');
          }
        } catch {
          this.showToast('调用系统相册保存失败，可长按上方海报图片直接保存');
        }
        return;
      }

      const link = document.createElement('a');
      link.download = filename;
      link.href = dataUrl;
      document.body.appendChild(link);
      link.click();
      link.remove();
      const hint = this.$('posterSaveHint');
      if (hint) hint.hidden = false;
      this.showToast('长卷海报已开始保存 PNG');
    });

    // 窗口尺寸变化时重算热点位置
    window.addEventListener('resize', () => {
      if (this.store.observeMode) this.renderHotspots();
    });

    // 曲目切换回调更新曲目铭牌
    this.audio.onTrackChange = ({ title }) => {
      this._syncNowPlaying(title);
    };

    this.timelineNav.bindEvents();
    this.atlasModal.bindEvents();
  }

  // ==========================================================================
  // 巡游、音频与站点同步
  // ==========================================================================

  startTour(fromIndex = 0) {
    this.store.mode = 'auto';
    this.tour.start(fromIndex, (idx) => {
      this.store.selectStation(idx, { fromTour: true });
    });
    this.syncTourPanel();
    const totalMin = (typeof this.tour?.totalDuration === 'number' && Number.isFinite(this.tour.totalDuration) && this.tour.totalDuration > 0)
      ? Math.max(1, Math.round(this.tour.totalDuration / 60))
      : 0;
    const durHint = totalMin > 0 ? `（全程约 ${totalMin} 分钟）` : '';
    this.showToast(`已开启沉浸自动巡游${durHint}，随时可暂停、变速或手动接管`);
  }

  syncAudioButton() {
    const btn = this.$('btnAudio');
    btn.setAttribute('aria-pressed', String(this.audio.enabled));
    btn.textContent = this.audio.enabled ? '乐' : '静音';
  }

  _syncNowPlaying(title) {
    if (!title) return;
    const el = this.$('npTitle') || this.$('trackTitle');
    if (el) el.textContent = title;
    const alt = this.$('trackTitle');
    if (alt && alt !== el) alt.textContent = title;
  }

  _resolveStationTrackMeta(st, beat, audioId) {
    const id = audioId || 'default-guqin';
    const stationId = st?.id || '';
    const beatId = beat?.id || '';
    const stationMap = STATION_TRACK_TITLES[stationId];
    const stationNum = stationId.match(/^(\d+)-/)?.[1] || '';
    const isOwnAudio = Boolean(
      stationId && (
        id === stationId
        || id.startsWith(`${stationId}-`)
        || (stationNum && id.startsWith(`${stationNum}-`))
      ),
    );

    let displayTitle = '';
    if (stationMap) {
      if (beatId && stationMap[beatId]) {
        displayTitle = stationMap[beatId];
      } else if (!beat && stationMap.main) {
        displayTitle = stationMap.main;
      }
    }

    if (!displayTitle && !isOwnAudio) {
      const dynasty = (st?.title || '').split('·')[0].trim();
      const rawTitle = typeof this.audio?.getTrackTitle === 'function'
        ? this.audio.getTrackTitle(id)
        : '';
      const stylePart = rawTitle.includes('·')
        ? rawTitle.split('·').slice(1).join('·').trim()
        : '';
      if (dynasty && stylePart) {
        displayTitle = `${dynasty} · ${stylePart}`;
      } else if (dynasty) {
        displayTitle = `${dynasty} · 时代配乐`;
      }
    }

    return {
      stationId,
      stationTitle: st?.title || '',
      beatId,
      beatLabel: beat?.label || '',
      displayTitle: displayTitle || '',
    };
  }

  syncTourPanel() {
    const panel = this.$('tourPanel');
    const btn = this.$('btnAuto');
    panel.hidden = !this.tour.active;
    btn.setAttribute('aria-pressed', String(this.tour.active));
    this.$('btnTourPause').textContent = this.tour.paused ? '继续' : '暂停';
    this.$('btnTourSpeed').textContent = `${this.tour.speed.toFixed(1)}x`;
    this.updateTourClock();
  }

  updateTourClock() {
    if (!this.tour.active) return;
    this.$('tourClock').textContent = this.tour.getClockText();
    this.$('tourProgressFill').style.width = `${this.tour.getGlobalPercent().toFixed(1)}%`;
  }

  syncStation() {
    const st = this.store.currentStation;
    if (!st) return;
    const mood = this.store.currentMood;
    const beat = this.store.currentBeat;
    const dynasty = this.timelineNav.getCurrentDynasty();
    const dynasties = this.timelineNav.getDynastyCatalog();
    const matchedDynasty = dynasties.find((d) => d.id === dynasty?.id) || dynasties[0];
    const dynastyEvents = matchedDynasty?.events || [];
    const eventPosInDynasty = dynastyEvents.findIndex(
      (e) => e.id === st.id || e.stationId === st.id || e.catalogEventId === st.catalogEventId,
    );
    const eventSeq = eventPosInDynasty >= 0 ? (eventPosInDynasty + 1) : 1;
    const dynastyDisplayName = dynasty?.name || st.dynastyName || `第${st.actKey}幕`;

    // 切站同步底部一级朝代浏览游标至当前朝代
    if (dynasty?.id) {
      this.timelineNav.setViewingDynasty(dynasty.id);
    }

    // 左上展签：一级朝代 + 二级事件序号（如「秦 · 事件 1」）
    const plate = this.$('plate');
    plate.classList.toggle('is-turbulent', mood === 'turbulent');
    this.$('pNo').textContent = dynastyDisplayName;
    this.$('pTotal').textContent = `· 事件 ${eventSeq}`;
    this.$('pActTag').textContent = st.isFlash ? '快闪事件' : `第${st.actKey}幕`;
    this.$('pMood').textContent = st.isFlash
      ? '历史彩蛋'
      : mood === 'turbulent'
        ? '乱世沧桑'
        : mood === 'dawn'
          ? (st.act === 6 ? '新纪元' : '破晓觉醒')
          : st.act === 5
            ? '风云激荡'
            : '盛世风华';
    const primaryEventTitle = (st.catalogTitle && st.catalogTitle.trim()) || st.title;
    this.$('pTitle').textContent = primaryEventTitle;
    const shortTail = primaryEventTitle.includes('·')
      ? primaryEventTitle.split('·').slice(1).join('·').trim()
      : primaryEventTitle;
    if (this.$('pMiniTitle')) {
      this.$('pMiniTitle').textContent = `${dynastyDisplayName} · ${shortTail}`;
    }
    this.$('pSub').textContent = st.subtitle || '';
    this.$('pMeta').textContent = `${st.yearLabel || dynasty?.range || ''} · ${st.region || ''}`;
    this.$('pTags').innerHTML = (st.tags || []).map((t) => `<span>${escapeHtml(t)}</span>`).join('');
    this.$('pDwell').textContent = st.quote || st.dwell || '';

    // 站内事件节拍条（双阶段站点突出展示）
    const beatBar = this.$('pBeatBar');
    if (st.beats && st.beats.length > 1 && beat) {
      beatBar.hidden = false;
      this.$('pBeatText').textContent = beat.label;
    } else {
      beatBar.hidden = true;
    }

    // 右侧互动参数面板自动渲染
    this.renderControls(st);

    // 刷新底部「一级朝代 → 二级事件」两级目录高亮与进度
    this.timelineNav.renderTimeline();

    // 同步舞台人/物/景观察热点
    this.syncObserve();
    this._hideMonologueBubble();

    // 切站时将站内进度条归零
    this.timelineNav.resetStageProgress();

    // 触发对应 BGM 并强制同步刷新右上角配乐标签
    const audioId = beat?.audioId || st.audio?.main || 'default-guqin';
    const trackMeta = this._resolveStationTrackMeta(st, beat, audioId);
    if (trackMeta.displayTitle) {
      this._syncNowPlaying(trackMeta.displayTitle);
    }
    this.audio.switchTrack(audioId, trackMeta);
    const syncedInfo = typeof this.audio?.getTrackInfo === 'function' ? this.audio.getTrackInfo() : null;
    if (syncedInfo?.title) {
      this._syncNowPlaying(syncedInfo.title);
    }
  }

  renderControls(st) {
    const card = this.$('controlCard');
    const body = this.$('ctrlBody');
    if (!card || !body) return;
    const controls = st?.controls || [];
    if (!controls.length) {
      card.hidden = true;
      return;
    }

    card.hidden = false;
    body.innerHTML = '';
    const primary = controls[0];
    this.$('ctrlBadge').textContent = primary.type === 'beats' ? '历史转折' : '时代机关';
    this.$('ctrlLabel').textContent = primary.label || '';
    this.$('ctrlHint').textContent = primary.hint || '';

    const curVal = this.store.currentParam;

    if (primary.type === 'range') {
      const valEl = this.$('ctrlVal');
      const pct = Math.round(curVal * 100);
      valEl.textContent = curVal < 0.35 ? (primary.minLabel || '前段') : curVal > 0.65 ? (primary.maxLabel || '后段') : `${pct}%`;

      const input = document.createElement('input');
      input.type = 'range';
      input.min = '0';
      input.max = '100';
      input.value = String(pct);
      input.className = 'ctrl-range';
      input.addEventListener('input', () => {
        const v = Number(input.value) / 100;
        if (this.store.mode === 'auto') {
          this.tour.stop();
          this.store.mode = 'stopped';
          this.syncTourPanel();
        }
        this.store.setParam(v);
        const p = Math.round(v * 100);
        valEl.textContent = v < 0.35 ? (primary.minLabel || '前段') : v > 0.65 ? (primary.maxLabel || '后段') : `${p}%`;
      });
      input.addEventListener('change', () => input.blur());
      body.appendChild(input);
    }

    if (st.beats && st.beats.length > 1) {
      const wrap = document.createElement('div');
      wrap.className = 'ctrl-beats';
      st.beats.forEach((b, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `ctrl-beat-btn${idx === this.store.activeBeatIdx ? ' is-active' : ''}`;
        btn.textContent = b.label.split('·')[0].trim();
        btn.addEventListener('click', () => {
          this.audio.unlock();
          if (this.store.mode === 'auto') {
            this.tour.stop();
            this.store.mode = 'stopped';
            this.syncTourPanel();
          }
          this.store.setBeat(idx);
        });
        wrap.appendChild(btn);
      });
      body.appendChild(wrap);
    }
  }

  syncObserve() {
    const btn = this.$('btnObserve');
    btn.setAttribute('aria-pressed', String(this.store.observeMode));
    this.renderHotspots();
  }

  syncBadgeChip() {
    const chip = this.$('badgeCountChip');
    if (!chip) return;
    const count = this.store.getEarnedBadgeCount();
    chip.textContent = String(count);
    chip.hidden = count <= 0;
  }

  setNextStation(visible) {
    const btn = this.$('btnNextStation');
    const elderBtn = this.$('btnQuizElder');
    if (btn) {
      btn.hidden = !visible;
      if (visible) {
        const last = this.store.currentIndex >= this.store.stations.length - 1;
        btn.textContent = last ? '回到上古起点 ↺' : '前往下一站 →';
      }
    }
    if (elderBtn) {
      elderBtn.hidden = !visible;
      if (visible) {
        const st = this.store.currentStation;
        const earned = this.store.hasBadge(st?.id);
        const quiz = getStationQuiz(st);
        elderBtn.classList.toggle('is-earned', earned);
        elderBtn.textContent = earned
          ? `🏅 已获「${quiz.badge.name}」· 重温考题`
          : `📜 幕末考官 · 赢「${quiz.badge.name}」`;
      }
    }
  }

  // ==========================================================================
  // 舞台观察热点：严格聚焦「人 / 物 / 景」三类矿物主色徽章 + 图鉴收录
  // ==========================================================================

  renderHotspots() {
    const layer = this.$('hotspotsLayer');
    layer.innerHTML = '';
    this._activePins = [];
    if (this.store.introVisible) return;

    const st = this.store.currentStation;
    const spots = st?.stageHotspots || st?.hotspots || [];
    const readList = this.store.progress.readHotspots[st.id] || [];

    layer.classList.toggle('is-ambient', !this.store.observeMode);
    layer.classList.toggle('is-spotlight', this.store.observeMode);

    spots.forEach((spot, idx) => {
      const cat = normalizeCategory(spot.category, spot.kind);
      const catLabel = cat === 'person' ? '人物' : cat === 'object' ? '事物' : '场景';
      const effectiveSpot = spot.anchor
        ? spot
        : { ...spot, anchor: { layer: 'mid', x: (spot.pos?.[0] ?? 0.5) * STAGE_W, y: spot.pos?.[1] ?? 0.5 } };
      const isRead = readList.includes(idx) || this.timelineNav.isItemDiscovered(st.id, spot, idx);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `hotspot-pin cat-${cat}${isRead ? ' is-read' : ''}`;
      btn.setAttribute('aria-label', `${catLabel}：${spot.label}`);
      btn.title = `${catLabel} · ${spot.label}`;
      btn.innerHTML = `<span class="pin-emblem emblem-${cat}" aria-hidden="true"></span><span class="pin-text">${escapeHtml(spot.label)}</span>`;
      btn.addEventListener('click', () => {
        this.audio.unlock();
        this.audio.sfx('step', { freq: 660 });
        this.store.markHotspotRead(st.id, idx);
        this.store.markItemDiscovered?.(st.id, { ...spot, category: cat });
        this.atlasModal.openObserveModal(st, { ...spot, category: cat });
        this.renderHotspots();
      });
      layer.appendChild(btn);
      this._activePins.push({
        el: btn,
        spot: effectiveSpot,
        st,
        _lastXStr: '',
        _lastYStr: '',
        _lastOffscreen: null,
        _dirtyWhileOffscreen: false,
      });
    });

    this.updateHotspotPositions(this.store.distance, this._lastRenderTime ?? (performance.now() / 1000));
  }

  setFarParallax(val) {
    this.farParallax = (typeof val === 'number' && Number.isFinite(val)) ? val : 0.18;
  }

  setPatrolResolver(fn) {
    this.patrolResolver = typeof fn === 'function' ? fn : null;
  }

  updateHotspotPositions(distance, time) {
    const nowTime = Number.isFinite(time) ? time : (this._lastRenderTime ?? (performance.now() / 1000));
    this._lastRenderTime = nowTime;
    this.timelineNav.updateStageProgress(distance);

    if (!this._activePins.length || this.store.introVisible) {
      this._hideMonologueBubble();
      return;
    }
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    for (let i = 0; i < this._activePins.length; i++) {
      const pin = this._activePins[i];
      const { el, spot } = pin;
      let stageX;
      let stageY;

      if (spot.anchor) {
        const a = spot.anchor;
        let driftX = 0;
        if (a.patrolId && typeof this.patrolResolver === 'function') {
          const resolved = this.patrolResolver(a.patrolId, nowTime);
          if (Number.isFinite(resolved)) {
            driftX = resolved;
          } else if (typeof a.drift === 'function') {
            driftX = a.drift(nowTime, this.store.currentParam);
          }
        } else if (typeof a.drift === 'function') {
          driftX = a.drift(nowTime, this.store.currentParam);
        }
        const localX = a.x + driftX;
        const shift = a.layer === 'far' ? distance * (this.farParallax || 0.18) : distance;
        stageX = localX - shift;
        stageY = (a.y ?? 0.55) * STAGE_H;
      } else {
        stageX = spot.pos[0] * STAGE_W - distance;
        stageY = spot.pos[1] * STAGE_H;
      }

      const pos = this.viewport.stageToScreen(stageX, stageY);
      const marginX = 44;
      const offscreen = pos.x < marginX || pos.x > vw - marginX || pos.y < 24 || pos.y > vh - 36;
      const xStr = `${pos.x.toFixed(1)}px`;
      const yStr = `${pos.y.toFixed(1)}px`;
      const posChanged = xStr !== pin._lastXStr || yStr !== pin._lastYStr;

      if (offscreen) {
        if (pin._lastOffscreen !== true) {
          if (xStr !== pin._lastXStr) {
            pin._lastXStr = xStr;
            el.style.left = xStr;
          }
          if (yStr !== pin._lastYStr) {
            pin._lastYStr = yStr;
            el.style.top = yStr;
          }
          pin._lastOffscreen = true;
          pin._dirtyWhileOffscreen = false;
          el.classList.add('is-offscreen');
        } else if (posChanged) {
          pin._lastXStr = xStr;
          pin._lastYStr = yStr;
          pin._dirtyWhileOffscreen = true;
        }
      } else {
        if (posChanged || pin._dirtyWhileOffscreen) {
          if (xStr !== pin._lastXStr) {
            pin._lastXStr = xStr;
            el.style.left = xStr;
          }
          if (yStr !== pin._lastYStr) {
            pin._lastYStr = yStr;
            el.style.top = yStr;
          }
          pin._dirtyWhileOffscreen = false;
        }
        if (pin._lastOffscreen !== false) {
          pin._lastOffscreen = false;
          el.classList.remove('is-offscreen');
        }
      }
    }

    // 节流刷新人物古卷内心独白气泡（同屏最多展示 1 条，靠近人物优雅浮现、点击直接搭话）
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (!this._lastMonoSyncMs || nowMs - this._lastMonoSyncMs >= 140) {
      this._lastMonoSyncMs = nowMs;
      this._syncAmbientMonologue(vw, vh);
    }
  }

  _hideMonologueBubble() {
    this._monologueActivePin = null;
    this._monologueRenderedKey = '';
    const el = this.$('monologueBubble');
    if (!el) return;
    el.classList.remove('is-visible');
    el.hidden = true;
  }

  _syncAmbientMonologue(vw, vh) {
    const el = this.$('monologueBubble');
    if (!el) return;
    const anyModalOpen = !this.$('observeModal')?.hidden
      || !this.$('eventBriefModal')?.hidden
      || !this.$('codexDrawer')?.hidden
      || !this.$('posterModal')?.hidden
      || this.store.introVisible;
    if (anyModalOpen) {
      this._hideMonologueBubble();
      return;
    }

    const centerX = vw * 0.46;
    const safeTop = Math.min(185, vh * 0.28);
    const safeBot = vh - Math.min(155, vh * 0.25);

    let best = null;
    let bestDist = Infinity;
    for (const pin of this._activePins) {
      const { el: pinEl, spot } = pin;
      if (!spot?.monologue?.text) continue;
      if (pin._lastOffscreen) continue;
      const px = parseFloat(pin._lastXStr);
      const py = parseFloat(pin._lastYStr);
      if (!Number.isFinite(px) || !Number.isFinite(py)) continue;
      if (px < 72 || px > vw - 72 || py < safeTop || py > safeBot) continue;
      const d = Math.abs(px - centerX);
      if (d < bestDist) {
        bestDist = d;
        best = { pin, px, py };
      }
    }

    if (!best) {
      this._hideMonologueBubble();
      return;
    }

    const { pin, px, py } = best;
    const spot = pin.spot;
    const mono = spot.monologue;
    const key = `${this.store.currentStation?.id || ''}::${pin.idx}::${mono.text}`;
    if (this._monologueRenderedKey !== key) {
      this._monologueRenderedKey = key;
      const toneMap = {
        whisper: '喃喃自语',
        solemn: '肃穆心声',
        bold: '豪迈朗声',
        urgent: '激昂直斥',
        wistful: '悠远感怀',
      };
      const toneEl = this.$('mbTone');
      if (toneEl) {
        toneEl.textContent = toneMap[mono.tone] || '人物心声';
        toneEl.dataset.tone = mono.tone || 'whisper';
      }
      const spkEl = this.$('mbSpeaker');
      if (spkEl) spkEl.textContent = spot.label || '';
      const txtEl = this.$('mbText');
      if (txtEl) txtEl.textContent = `「${mono.text}」`;
    }

    this._monologueActivePin = pin;
    el.classList.remove('is-below');
    el.hidden = false;
    // 严格实测左上展签（#plate）包围盒与气泡尺寸，确保 0px 重叠、永不压盖导览框
    const bubbleW = el.offsetWidth || Math.min(296, vw - 32);
    const bubbleH = el.offsetHeight || 86;
    const halfW = bubbleW * 0.5;
    const dockSafeBot = vh - Math.min(126, vh * 0.24);

    let clampedX = Math.max(halfW + 12, Math.min(vw - halfW - 12, px));
    let topY = Math.max(88, py - 44);
    let placeBelow = false;

    const plateEl = this.$('plate');
    if (plateEl) {
      const pr = plateEl.getBoundingClientRect();
      const overlapsPlate = (bx, byTop, byBot) => (
        byTop < pr.bottom + 10
        && byBot > pr.top - 6
        && (bx + halfW) > pr.left - 8
        && (bx - halfW) < pr.right + 12
      );

      if (overlapsPlate(clampedX, topY - bubbleH - 10, topY)) {
        const rightX = pr.right + halfW + 14;
        if (rightX <= vw - halfW - 12 && Math.abs(rightX - px) <= 220) {
          clampedX = rightX;
        } else {
          // 展签太宽或人物紧邻左上角时，优雅切至人物题签下方（带向上小尖角），彻底零冲突
          placeBelow = true;
          topY = Math.max(pr.bottom + 14, Math.min(dockSafeBot - bubbleH - 8, py + 44));
          if (overlapsPlate(clampedX, topY, topY + bubbleH + 10)) {
            clampedX = Math.min(vw - halfW - 12, pr.right + halfW + 14);
          }
        }
      }
    }

    el.classList.toggle('is-below', placeBelow);
    el.style.left = `${clampedX.toFixed(1)}px`;
    el.style.top = `${topY.toFixed(1)}px`;
    el.classList.add('is-visible');
  }

  openPoster() {
    const canvas = this.$('posterCanvas');
    renderPoster(canvas, this.store.progress, this.store.currentStation);
    const img = this.$('posterPreviewImg');
    const hint = this.$('posterSaveHint');
    if (img) {
      try {
        img.src = canvas.toDataURL('image/png');
        img.hidden = false;
        canvas.hidden = true;
      } catch {
        img.hidden = true;
        canvas.hidden = false;
      }
    } else {
      canvas.hidden = false;
    }
    if (hint) hint.hidden = true;
    this.$('posterModal').hidden = false;
  }

  closeModals() {
    this.timelineNav.closeDynastyPopover();
    this.atlasModal.closeModals();
    this.$('posterModal').hidden = true;
  }

  showToast(msg) {
    const el = this.$('toast');
    el.textContent = msg;
    el.classList.add('is-show');
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => el.classList.remove('is-show'), 3200);
  }
}
