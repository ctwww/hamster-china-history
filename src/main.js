// 应用主入口：装配两级朝代/事件注册表、四层无缝视差渲染器、2x 绘本仓鼠骨骼、双层音频与沉浸巡游
import './content/stations/index.js';
import * as Registry from './core/registry.js';
import { AppStore } from './core/store.js';
import { TourScheduler } from './core/timeline.js';
import { Viewport } from './engine/viewport.js';
import { StageRenderer } from './engine/renderer.js';
import { preloadStationArt } from './engine/art-loader.js';
import { AudioEngine } from './audio/audio-engine.js';
import { UIController } from './ui/hud.js';

async function bootstrap() {
  const stations = Registry.compileRegistry();
  const canvas = document.getElementById('stage');
  const viewport = new Viewport(canvas);
  const store = new AppStore(stations);
  const tour = new TourScheduler(stations);
  const renderer = new StageRenderer(viewport);
  const audio = new AudioEngine();

  audio.setEnabled(store.progress.settings.bgmEnabled !== false);

  const ui = new UIController({
    store,
    tour,
    audio,
    viewport,
    onJumpFinale: () => {
      let idx = store.stations.findIndex((s) => s.id === '25-kaiguo');
      if (idx === -1) idx = store.stations.length - 1;
      if (idx >= 0) {
        store.selectStation(idx);
        store.setParam(0.95);
        audio.sfx('salute');
      }
    },
  });

  // 单一数据源同步：HUD 题签直接读取渲染器实时巡游位移，确保与画布人物 0.0px 对齐
  ui.setPatrolResolver((patrolId, time) => renderer.getPatrolOffset(patrolId, time));

  // 预加载真·仓鼠与矮身弯梁车 2x 绘本贴图 + 首屏站点
  await renderer.preload();
  await renderer.setStation(store.currentStation, { store, ui });
  // 异步预热首站对应朝代皮肤（目录未生成时无缝复用盛唐默认皮肤，不阻塞首屏）
  const initialSkin = store.currentHamsterSkin;
  if (initialSkin?.useCustomArt && initialSkin?.skinId) {
    renderer.hamster?.preloadSkin?.(initialSkin.skinId);
  }

  store.on((event, payload) => {
    if (event === 'introDismissed') {
      document.getElementById('introOverlay').classList.add('is-hidden');
      document.getElementById('app').classList.remove('intro-on');
      ui.syncStation();
    } else if (event === 'stationChanged') {
      ui.syncStation();
      renderer.setStation(store.currentStation, { store, ui });
      audio.sfx('scroll');
      ui.setNextStation(false);
    } else if (event === 'hamsterSkinChanged') {
      if (payload?.useCustomArt !== false && payload?.skinId) {
        renderer.hamster?.preloadSkin?.(payload.skinId);
      }
    } else if (event === 'stageEndReached') {
      // 有限长卷卷尾：自动巡游提前衔接下一站；手动骑行浮现「前往下一站」引导并显示温和过渡提示
      const isLast = store.currentIndex >= store.stations.length - 1;
      if (tour.active) {
        const next = store.currentIndex + 1;
        if (next < store.stations.length) {
          tour.jumpToStation(next);
          store.selectStation(next, { fromTour: true });
        }
      } else {
        ui.setNextStation(true);
        if (!isLast && store.pedalPressed) {
          const nextSt = store.stations[store.currentIndex + 1];
          if (nextSt) ui.showToast(`已抵达本站尽头，即将驶入「${nextSt.title}」`);
        }
      }
    } else if (event === 'tourAdvanceRequested') {
      if (tour.active && Number.isInteger(payload?.nextIdx)) {
        tour.jumpToStation(payload.nextIdx);
      }
    } else if (event === 'beatChanged') {
      ui.syncStation();
      audio.sfx('stamp');
      const st = store.currentStation;
      if (st?.id === '25-kaiguo' && payload.beatIdx === 1) {
        audio.sfx('salute');
      }
    } else if (event === 'bellRing') {
      audio.sfx('bell', payload);
    } else if (event === 'tourStopped') {
      if (tour.active) {
        tour.stop();
        ui.syncTourPanel();
      }
    } else if (event === 'eventChanged' || event === 'dynastyChanged') {
      ui.syncStation();
    }
  });

  // 点击画布上的幕末考官「太史老爷爷」或主角仓鼠「阿仓」
  canvas.addEventListener('pointerdown', (e) => {
    if (store.introVisible) return;
    const rect = canvas.getBoundingClientRect();
    const sx = (e.clientX - rect.left - viewport.offsetX) / viewport.scale;
    const sy = (e.clientY - rect.top - viewport.offsetY) / viewport.scale;

    // 1. 优先检测是否点击了卷尾迎候的太史老爷爷
    const elderBox = renderer.getElderHitBox?.(store);
    if (elderBox && sx >= elderBox.left && sx <= elderBox.right && sy >= elderBox.top && sy <= elderBox.bottom) {
      audio.unlock();
      ui.quizCenter?.openQuiz(store.currentStation);
      return;
    }

    // 2. 点击仓鼠触发萌系小互动（鼓腮帮、摇铜铃、挥手）
    const bx = store.bikeX || 340;
    const by = store.bikeY || 540;
    if (Math.abs(sx - bx) < 95 && Math.abs(sy - (by - 75)) < 110) {
      audio.unlock();
      store.triggerHamsterInteract();
      const mood = store.currentMood;
      ui.showToast(mood === 'turbulent' ? '阿仓轻摇铜铃，静静凝望历史沧桑' : '阿仓鼓了鼓腮帮，开心地朝你挥挥小爪子！');
    }
  });

  // 窗口尺寸与手机横竖屏旋转自适应（常态与观察模式均实时对齐 Tag 坐标）
  window.addEventListener('resize', () => {
    renderer.resize();
    ui.renderHotspots();
  });

  // 原生满帧 60fps 主循环（全平台浏览器/手机/平板零 WebGL 显存风险）
  let lastTs = performance.now();
  let lastTourBeat = -1;
  let lastPreloadedNextIdx = -1;

  function frame(ts) {
    const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
    lastTs = ts;
    const time = ts / 1000;

    // 骑行至本站中后段时静默预热下一站贴图，彻底消除 321 站切站瞬时闪烁与解码卡顿
    if (!store.introVisible && store.currentParam >= 0.45) {
      const nextIdx = store.currentIndex + 1;
      if (nextIdx < store.stations.length && nextIdx !== lastPreloadedNextIdx) {
        lastPreloadedNextIdx = nextIdx;
        const nextSt = store.stations[nextIdx];
        if (nextSt?.id) preloadStationArt(nextSt.id);
      }
    }

    if (tour.active) {
      const res = tour.update(dt, store.currentIndex);
      if (res.finished) {
        store.mode = 'stopped';
        ui.syncTourPanel();
        ui.openPoster();
        ui.showToast('华夏历史长卷沉浸巡游圆满抵达！已为你生成纪念长卷海报');
      } else {
        if (res.stationChanged) {
          store.selectStation(res.stationIdx, { fromTour: true });
          lastTourBeat = -1;
        }
        if (res.beatIdx !== lastTourBeat) {
          lastTourBeat = res.beatIdx;
          store.setBeat(res.beatIdx);
        }
        ui.updateTourClock();
      }
    } else {
      lastTourBeat = -1;
    }

    store.tickPhysics(dt);
    renderer._elderEarnedSet = store.progress?.earnedBadges || null;
    renderer.render(store, time, dt);
    ui.updateHotspotPositions(store.distance, time);
    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);

  const dynasties = typeof ui?.getDynastyCatalog === 'function'
    ? ui.getDynastyCatalog()
    : (Array.isArray(Registry.DYNASTIES) ? Registry.DYNASTIES : []);
  const catalog = dynasties.flatMap((d) =>
    (d.events || []).map((ev) => ({
      ...ev,
      dynastyId: ev.dynastyId || d.id,
      dynastyName: ev.dynastyName || d.name,
    })),
  );

  window.__HAMSTER_HISTORY__ = {
    store,
    tour,
    audio,
    renderer,
    ui,
    stations,
    dynasties,
    catalog,
    compileRegistry: Registry.compileRegistry,
    getDynasties: () => (typeof ui?.getDynastyCatalog === 'function' ? ui.getDynastyCatalog() : dynasties),
  };
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => bootstrap());
} else {
  bootstrap();
}
