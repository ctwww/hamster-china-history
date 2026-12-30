// 真·仓鼠「阿仓」模块化 2D 骨骼动画引擎（Modular 2D Rig 2.0）
// 渲染优先级：模块化 4 拆件骨骼（rig.json 驱动） → 单图精修绘本兜底 → 原 SVG 骨骼兜底
import {
  svgToBitmap,
  buildIntegratedHamsterSvg,
  buildHamsterEarSvg,
  buildTinyFootSvg,
  buildTinyHandSvg,
  buildCompactBikeFrameSvg,
  buildCompactWheelSvg,
} from './hamster-art.js';
import {
  loadCustomHamsterArt,
  refreshCustomHamsterArt,
  getCachedHamsterArtSync,
  measureImageOpaqueBounds,
} from './art-loader.js';
import {
  DEFAULT_HAMSTER_SKIN_ID,
  resolveStationHamsterSkin,
} from '../content/hamster-skins.js';

// 单车局部坐标系基准：车轮触地线 y = 0、车体水平中心 x = 0
export const DEFAULT_RIG_CONFIG = {
  scale: 0.96,
  bikeOffsetY: 0,
  rearWheel: { x: -38, y: -22, r: 22 },
  frontWheel: { x: 38, y: -22, r: 22 },
  frame: { x: 0, y: -52, w: 92, h: 68 },
  bb: { x: 4, y: -44, crankR: 9.5 },
  hip: { x: -10, y: -60 },
  seat: { x: -12, y: -66 },
  body: { x: -8, y: -92, w: 98, h: 106 },
  foot: { w: 28, h: 22, anchorX: 0.72, anchorY: 0.72 },
  handlebar: { x: 26, y: -78 },
  headlamp: { x: 44, y: -62 },
  ribbon: { enabled: true, x: -22, y: -124, length: 34, color: '#2b272a' },
};

function pickFinite(val, fallback) {
  return typeof val === 'number' && Number.isFinite(val) ? val : fallback;
}

function pickPositive(val, fallback) {
  return typeof val === 'number' && Number.isFinite(val) && val > 0 ? val : fallback;
}

function pickBool(val, fallback) {
  return typeof val === 'boolean' ? val : fallback;
}

function pickColor(val, fallback) {
  return typeof val === 'string' && val.trim() ? val.trim() : fallback;
}

const RIG_SUB_SCHEMAS = {
  rearWheel: ['x', 'y', 'r', 'trimBounds'],
  frontWheel: ['x', 'y', 'r', 'trimBounds'],
  frame: ['x', 'y', 'w', 'h', 'trimBounds'],
  bb: ['x', 'y', 'crankR'],
  hip: ['x', 'y'],
  seat: ['x', 'y'],
  body: ['x', 'y', 'w', 'h', 'trimBounds'],
  head: ['x', 'y', 'w', 'h', 'pivotX', 'pivotY', 'trimBounds'],
  // eye：单眼位置 + dx2（第二只眼的水平偏移，正面头用）+ furColor（眨眼时盖住眼睛的眼周毛色）
  // + perExpr（按表情分别标定的眼睛位置，键为表情名，值同 eye 的 x/y/dx2/furColor）
  eye: ['x', 'y', 'r', 'furColor', 'dx2', 'perExpr'],
  mouth: ['x', 'y'],
  ear: ['x', 'y', 'w', 'h', 'trimBounds'],
  // 独立帽子部件：随头部点头旋转，并以极小相位滞后微微晃动（全时代共用一张母头，只换帽子与服装）
  hat: ['x', 'y', 'w', 'h', 'trimBounds'],
  // 前景领口/围巾前缘：绘于头部之后（严格位于下巴最底端、嘴唇下方），把圆润下巴自然「埋进」围巾/衣领，消除头身拼接感
  collarFront: ['x', 'y', 'w', 'h', 'trimBounds'],
  scarf: ['x', 'y', 'w', 'h', 'trimBounds'],
  scarfTail: ['enabled', 'x', 'y', 'length', 'width', 'color', 'edgeColor'],
  foot: ['w', 'h', 'anchorX', 'anchorY', 'trimBounds'],
  handlebar: ['x', 'y'],
  headlamp: ['x', 'y'],
  ribbon: ['enabled', 'x', 'y', 'length', 'color', 'front'],
};

function cloneRigConfig(cfg) {
  if (!cfg || typeof cfg !== 'object') return {};
  const out = {};
  if (cfg.scale !== undefined) out.scale = cfg.scale;
  if (cfg.bikeOffsetY !== undefined) out.bikeOffsetY = cfg.bikeOffsetY;
  if (cfg.chassisIncludesBody !== undefined) out.chassisIncludesBody = cfg.chassisIncludesBody;
  if (cfg.shortLeg !== undefined) out.shortLeg = cfg.shortLeg;
  if (cfg.winterBreath !== undefined) out.winterBreath = cfg.winterBreath;
  for (const key of Object.keys(RIG_SUB_SCHEMAS)) {
    if (cfg[key] && typeof cfg[key] === 'object') {
      out[key] = { ...cfg[key] };
    }
  }
  return out;
}

function mergeRigPatch(target, patch) {
  const out = cloneRigConfig(target);
  if (!patch || typeof patch !== 'object') return out;

  if (patch.scale !== undefined) {
    const v = pickPositive(patch.scale, out.scale);
    if (v !== undefined) out.scale = v;
  }
  if (patch.bikeOffsetY !== undefined) {
    const v = pickFinite(patch.bikeOffsetY, out.bikeOffsetY);
    if (v !== undefined) out.bikeOffsetY = v;
  }
  if (patch.chassisIncludesBody !== undefined) {
    out.chassisIncludesBody = Boolean(patch.chassisIncludesBody);
  }
  if (patch.shortLeg !== undefined) {
    out.shortLeg = Boolean(patch.shortLeg);
  }
  if (patch.winterBreath !== undefined) {
    out.winterBreath = Boolean(patch.winterBreath);
  }

  for (const [key, fields] of Object.entries(RIG_SUB_SCHEMAS)) {
    const src = patch[key];
    if (!src || typeof src !== 'object') continue;
    if (!out[key] || typeof out[key] !== 'object') out[key] = {};
    for (const f of fields) {
      if (src[f] === undefined) continue;
      if (f === 'r' || f === 'w' || f === 'h' || f === 'crankR' || f === 'length') {
        const v = pickPositive(src[f], out[key][f]);
        if (v !== undefined) out[key][f] = v;
      } else if (f === 'enabled' || f === 'front' || f === 'trimBounds') {
        const v = pickBool(src[f], out[key][f]);
        if (v !== undefined) out[key][f] = v;
      } else if (f === 'color') {
        const v = pickColor(src[f], out[key][f]);
        if (v !== undefined) out[key][f] = v;
      } else if (f === 'anchorX' || f === 'anchorY') {
        const v = pickFinite(src[f], out[key][f]);
        if (v !== undefined) out[key][f] = Math.max(0, Math.min(1, v));
      } else if (f === 'furColor') {
        const v = pickColor(src[f], out[key][f]);
        if (v !== undefined) out[key][f] = v;
      } else if (f === 'perExpr') {
        // 按表情标定的眼睛位置表：只接受有限数值字段
        if (src[f] && typeof src[f] === 'object') {
          const table = {};
          for (const [expr, spec] of Object.entries(src[f])) {
            if (!spec || typeof spec !== 'object') continue;
            const row = {};
            for (const k of ['x', 'y', 'dx2']) {
              const v = pickFinite(spec[k]);
              if (v !== undefined) row[k] = v;
            }
            const color = pickColor(spec.furColor);
            if (color !== undefined) row.furColor = color;
            if (row.x !== undefined && row.y !== undefined) table[expr] = row;
          }
          out[key][f] = table;
        }
      } else {
        const v = pickFinite(src[f], out[key][f]);
        if (v !== undefined) out[key][f] = v;
      }
    }
  }
  return out;
}

function mergeRigConfig(...sources) {
  let out = cloneRigConfig(DEFAULT_RIG_CONFIG);
  for (const src of sources) {
    out = mergeRigPatch(out, src);
  }
  return out;
}

function isDrawableImage(img) {
  if (!img) return false;
  if (typeof HTMLImageElement !== 'undefined' && img instanceof HTMLImageElement) {
    return img.complete && img.naturalWidth > 0 && img.naturalHeight > 0;
  }
  return Boolean((img.naturalWidth || img.width) && (img.naturalHeight || img.height));
}

function fillRoundedRect(ctx, x, y, w, h, r) {
  if (typeof ctx.roundRect === 'function') {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
    return;
  }
  const rad = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
  ctx.fill();
}

export class HamsterBikeRig {
  constructor() {
    this.bitmaps = {};
    // { skinId, resolvedSkinId, isFallback, body, frame, wheel, foot, rig, singleBody, singleWheel, isModularReady } | null
    this.customArt = null;
    this.useCustomArt = true; // 全局开关（也可通过 window.__HAMSTER_USE_CUSTOM_ART__ = false 关闭）
    this.ready = false;
    this._rigOverrides = null;
    this._tintCanvas = null;
    this._tintCtx = null;
    // 多朝代皮肤分桶缓存与异步切换竞态保护
    this._skinCache = new Map();
    this._skinRequestId = 0;
    this._loadingSkinId = null;
    this._skinLoadPromise = null;
    this._activeSkinSpec = null;
    this._registerPreviewHandle();
  }

  // 当前生效的合并骨骼配置（DEFAULT_RIG_CONFIG ← 当前皮肤 rig.json ← 站点覆盖 ← 运行时热调覆盖）
  get rigConfig() {
    return mergeRigConfig(this.customArt?.rig || null, this._rigOverrides);
  }

  // 实机热调：局部覆盖任意 rigConfig 参数，仅保留显式增量字段，不冲掉 rig.json 其余配置
  setRigOverride(partial) {
    if (!partial || typeof partial !== 'object') return;
    this._rigOverrides = mergeRigPatch(this._rigOverrides, partial);
  }

  resetRigOverrides() {
    this._rigOverrides = null;
  }

  async preload() {
    const [ear, foot, hand, frame, defWheel, defBody, customArt] = await Promise.all([
      svgToBitmap('hamster-ear', buildHamsterEarSvg(), 36, 36, 2),
      svgToBitmap('hamster-tiny-foot', buildTinyFootSvg(), 32, 32, 2),
      svgToBitmap('hamster-tiny-hand', buildTinyHandSvg(), 30, 22, 2),
      svgToBitmap('compact-bike-default', buildCompactBikeFrameSvg('#b83b2c'), 144, 108, 2),
      svgToBitmap('compact-wheel-classic', buildCompactWheelSvg('classic'), 52, 52, 2),
      svgToBitmap('integrated-hamster-tang-robe-happy-false', buildIntegratedHamsterSvg('tang-robe', 'happy', false, false), 116, 126, 2),
      loadCustomHamsterArt({ skinId: DEFAULT_HAMSTER_SKIN_ID }),
    ]);
    this.bitmaps = { ear, foot, hand, frame, 'wheel-classic': defWheel, defBody };
    if (customArt) {
      this._skinCache.set(customArt.skinId || DEFAULT_HAMSTER_SKIN_ID, customArt);
      if (customArt.resolvedSkinId && !this._skinCache.has(customArt.resolvedSkinId)) {
        this._skinCache.set(customArt.resolvedSkinId, customArt);
      }
    }
    this.customArt = customArt;
    this.ready = true;
    this._registerPreviewHandle();
  }

  _getCachedSkinSync(skinId) {
    if (!skinId) return null;
    if (this._skinCache.has(skinId)) {
      return this._skinCache.get(skinId);
    }
    const loaderCached = getCachedHamsterArtSync(skinId);
    if (loaderCached) {
      this._skinCache.set(skinId, loaderCached);
      return loaderCached;
    }
    return null;
  }

  // 按皮肤 ID 预加载或切换（带竞态令牌保护：快速切站只采纳最新目标，已缓存皮肤 0ms 同步秒切）
  preloadSkin(skinId) {
    if (!skinId || typeof skinId !== 'string') return Promise.resolve(this.customArt);
    const targetSkin = skinId.trim();
    if (!targetSkin) return Promise.resolve(this.customArt);

    const cached = this._getCachedSkinSync(targetSkin);
    if (cached) {
      if (this.customArt?.skinId !== targetSkin) {
        // 作废任何仍在途的旧皮肤异步请求，确保不会被过期响应覆盖
        this._skinRequestId++;
        this._loadingSkinId = null;
        this._skinLoadPromise = null;
        this.customArt = cached;
      }
      return Promise.resolve(cached);
    }

    if (this._loadingSkinId === targetSkin && this._skinLoadPromise) {
      return this._skinLoadPromise;
    }

    const reqId = ++this._skinRequestId;
    this._loadingSkinId = targetSkin;
    const task = loadCustomHamsterArt({ skinId: targetSkin })
      .then((art) => {
        if (reqId !== this._skinRequestId) {
          return this.customArt;
        }
        if (art) {
          this._skinCache.set(targetSkin, art);
          if (art.resolvedSkinId && !this._skinCache.has(art.resolvedSkinId)) {
            this._skinCache.set(art.resolvedSkinId, art);
          }
          this.customArt = art;
        }
        return this.customArt;
      })
      .finally(() => {
        if (reqId === this._skinRequestId) {
          this._loadingSkinId = null;
          this._skinLoadPromise = null;
        }
      });

    this._skinLoadPromise = task;
    return task;
  }

  // 渲染前根据当前站点与情绪自动解析目标皮肤并按需平滑切换
  _syncSkinForState(state) {
    const st = state?.currentStation || null;
    const mood = state?.currentMood;
    const skinSpec = resolveStationHamsterSkin(st, mood);
    this._activeSkinSpec = skinSpec;

    const customAllowed = this.useCustomArt
      && skinSpec.useCustomArt
      && st?.hamster?.useCustomArt !== false
      && !(typeof window !== 'undefined' && window.__HAMSTER_USE_CUSTOM_ART__ === false);

    if (!customAllowed) {
      return skinSpec;
    }

    const targetSkin = skinSpec.skinId || DEFAULT_HAMSTER_SKIN_ID;
    if (this.customArt?.skinId !== targetSkin) {
      // 已缓存皮肤 0ms 同步切换；未加载皮肤后台拉取，期间继续沿用当前皮肤过渡不闪烁
      this.preloadSkin(targetSkin);
    }
    return skinSpec;
  }

  // 开发期热重载当前或指定皮肤的 rig.json 与拆件贴图（自动清缓存绕过浏览器强缓存）
  async reloadCustomArt(skinId) {
    const targetSkin = (typeof skinId === 'string' && skinId.trim())
      ? skinId.trim()
      : (this.customArt?.skinId || DEFAULT_HAMSTER_SKIN_ID);
    this._skinRequestId++;
    this._loadingSkinId = null;
    this._skinLoadPromise = null;
    this._skinCache.delete(targetSkin);
    const art = await refreshCustomHamsterArt(targetSkin);
    if (art) {
      this._skinCache.set(targetSkin, art);
      if (art.resolvedSkinId && !this._skinCache.has(art.resolvedSkinId)) {
        this._skinCache.set(art.resolvedSkinId, art);
      }
      this.customArt = art;
    }
    this._registerPreviewHandle();
    return this.customArt;
  }

  _registerPreviewHandle() {
    if (typeof window === 'undefined') return;
    const rig = this;
    window.__HAMSTER_RIG_PREVIEW__ = {
      rig,
      get config() {
        return rig.rigConfig;
      },
      get skinId() {
        return rig.customArt?.skinId || null;
      },
      defaults: cloneRigConfig(DEFAULT_RIG_CONFIG),
      set(partial) {
        rig.setRigOverride(partial);
        return rig.rigConfig;
      },
      reset() {
        rig.resetRigOverrides();
        return rig.rigConfig;
      },
      async reload(skinId) {
        await rig.reloadCustomArt(skinId);
        return rig.rigConfig;
      },
      async loadSkin(skinId) {
        await rig.preloadSkin(skinId);
        return rig.rigConfig;
      },
      exportJson() {
        return JSON.stringify(rig.rigConfig, null, 2);
      },
    };
  }

  _isCustomArtEnabled(st) {
    if (!this.useCustomArt) return false;
    if (st?.hamster?.useCustomArt === false) return false;
    if (typeof window !== 'undefined' && window.__HAMSTER_USE_CUSTOM_ART__ === false) return false;
    return true;
  }

  hasModularRig(st) {
    if (!this._isCustomArtEnabled(st)) return false;
    const art = this.customArt;
    return Boolean(art?.isModularReady && art.body && art.frame && art.wheel && art.foot);
  }

  hasCustomArt(st) {
    if (!this._isCustomArtEnabled(st)) return false;
    const art = this.customArt;
    if (!art) return false;
    return Boolean(art.isModularReady || art.singleBody);
  }

  _ensureTextures(st, mood, cheer) {
    if (!this.ready) return;
    const outfit = st?.hamster?.outfit || 'shang-zhou';
    const era = st?.hamster?.wheelStyle || 'classic';
    const frameColor = mood === 'turbulent' ? '#5c4b43' : (st?.hamster?.frameColor || '#b83b2c');

    const bodyKey = `integrated-${outfit}-${mood}-${cheer}`;
    if (!this.bitmaps[bodyKey]) {
      svgToBitmap(bodyKey, buildIntegratedHamsterSvg(outfit, mood, mood === 'turbulent', cheer), 116, 126, 2)
        .then((bmp) => { this.bitmaps[bodyKey] = bmp; });
    }

    const wheelKey = `compact-wheel-${era}`;
    if (!this.bitmaps[wheelKey]) {
      svgToBitmap(wheelKey, buildCompactWheelSvg(era), 52, 52, 2)
        .then((bmp) => { this.bitmaps[wheelKey] = bmp; });
    }

    const frameKey = `compact-frame-${frameColor}`;
    if (!this.bitmaps[frameKey]) {
      svgToBitmap(frameKey, buildCompactBikeFrameSvg(frameColor), 144, 108, 2)
        .then((bmp) => { this.bitmaps[frameKey] = bmp; });
    }
  }

  draw(ctx, state, time) {
    if (!this.ready) return;
    const skinSpec = this._syncSkinForState(state);
    const st = state?.currentStation || {};
    const mood = state?.currentMood;
    const cheer = (state?.hamsterCheerTimer || 0) > 0;

    // 1. 优先：真·模块化 2D 骨骼动画系统（4 拆件齐全且启用自定义贴图）
    if (this.hasModularRig(st)) {
      this.drawModularRig(ctx, state, time, skinSpec);
      return;
    }

    // 2. 次选：单图精修绘本模式（拆件未就绪时无缝回退）
    if (this.hasCustomArt(st)) {
      this._drawCustomArtHamster(ctx, state, time, st, mood, cheer);
      return;
    }

    // 3. 兜底：原 SVG 骨骼模式
    this._ensureTextures(st, mood, cheer);

    const isTurbulent = mood === 'turbulent';
    const bikeX = state?.bikeX || 340;
    const bikeY = state?.bikeY || 540;
    const { wheelAngle, pedalAngle, bounce, slope, speed } = state;
    const era = st?.hamster?.wheelStyle || 'classic';
    const outfit = st?.hamster?.outfit || 'shang-zhou';
    const frameColor = isTurbulent ? '#5c4b43' : (st?.hamster?.frameColor || '#b83b2c');

    ctx.save();
    ctx.translate(bikeX, bikeY + bounce);
    ctx.rotate(slope * 0.12);

    // 地面接触阴影
    ctx.fillStyle = 'rgba(16, 12, 10, 0.34)';
    ctx.beginPath();
    ctx.ellipse(-2, 4, 56, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    // 踩踏加速时的极轻柔绘本暖白柔风丝线（静止时 100% 干净零杂物）
    if (speed > 55) {
      const strength = Math.min(1, (speed - 55) / 140);
      ctx.save();
      ctx.lineCap = 'round';
      for (let i = 0; i < 4; i++) {
        const phase = (time * 2.1 + i * 0.48) % 1;
        const fade = Math.sin(phase * Math.PI);
        const lx = -66 - phase * 68;
        const ly = -92 + i * 20 + Math.sin(i * 2.6) * 5;
        const len = 18 + (i % 3) * 10;
        ctx.strokeStyle = `rgba(255, 248, 236, ${(fade * 0.34 * strength).toFixed(3)})`;
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(lx, ly);
        ctx.quadraticCurveTo(lx - len * 0.5, ly - 1.4, lx - len, ly);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 乱世/夜行暖黄小风灯光晕
    const hasLantern = isTurbulent || st?.hamster?.lantern;
    const acc = st?.hamster?.accessory;
    if (hasLantern && acc !== 'red-flag') {
      const fl = 0.92 + 0.08 * Math.sin(time * 9);
      const lg = ctx.createRadialGradient(42, -72, 2, 42, -72, 74 * fl);
      lg.addColorStop(0, 'rgba(255, 224, 134, 0.62)');
      lg.addColorStop(0.5, 'rgba(244, 168, 72, 0.2)');
      lg.addColorStop(1, 'rgba(244, 150, 40, 0)');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.arc(42, -72, 74 * fl, 0, Math.PI * 2);
      ctx.fill();
    }

    // === 紧凑超迷你胖胎双轮（后轮 R=20 @ x=-42，前轮 R=18 @ x=+38） ===
    const wheelBmp = this.bitmaps[`compact-wheel-${era}`] || this.bitmaps['wheel-classic'];
    if (wheelBmp) {
      this._drawRotated(ctx, wheelBmp, -42, -20, 44, 44, wheelAngle);
      this._drawRotated(ctx, wheelBmp, 38, -20, 40, 40, wheelAngle);
    }

    // 曲柄与超短前置踏板（五通上移至臀腿根正下方 y=-56，短曲柄 6.5，脚掌以踏板为锚点绝不悬空！）
    const bbX = 4;
    const bbY = -56;
    const crankLen = 6.5; // 短曲柄匹配仓鼠超短圆腿！
    const farPx = bbX + Math.cos(pedalAngle + Math.PI) * crankLen;
    const farPy = bbY + Math.sin(pedalAngle + Math.PI) * crankLen;
    const nearPx = bbX + Math.cos(pedalAngle) * crankLen;
    const nearPy = bbY + Math.sin(pedalAngle) * crankLen;

    // 仓鼠一体身体中心（萌系大头圆身比例 104x113，屁股稳坐车座 y=-55，腿根紧邻踏板！）
    const hipSway = Math.sin(pedalAngle) * (speed > 4 ? 1.6 : 0.3);
    const breath = Math.sin(time * 3.0) * 1.1;
    const bodyX = -10 + hipSway * 0.3;
    const bodyY = -92 + breath;
    const forwardLean = (speed > 6 ? 0.07 : 0.025) + hipSway * 0.01;

    // 1. 远侧超短圆胖小腿 + 远侧曲柄踏板（脚掌直接以踏板为锚点，随曲柄旋转严丝合缝！）
    this._drawTinyFoot(ctx, this.bitmaps.foot, bodyX + 11, bodyY + 19, farPx, farPy, 0.85);

    ctx.strokeStyle = '#6f665e';
    ctx.lineWidth = 3.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(bbX, bbY);
    ctx.lineTo(farPx, farPy);
    ctx.stroke();
    ctx.fillStyle = '#2c2521';
    ctx.fillRect(farPx - 5.5, farPy - 1.6, 11, 3.6);

    // 2. 远侧超短小肉手（仅短短一截搭在远侧车把 (+16, -86) 上！）
    this._drawTinyHand(ctx, this.bitmaps.hand, bodyX + 22, bodyY + 12, 16, -84, 0.85);

    // 3. 紧凑专属迷你单车架（绘制在 -72, -108 使前后轴严格重合 (-42,-20) 与 (+38,-20)）
    const frameBmp = this.bitmaps[`compact-frame-${frameColor}`] || this.bitmaps.frame;
    if (frameBmp) {
      ctx.drawImage(frameBmp, -72, -108, 144, 108);
    }

    // 链条（后轮轴 → 前置链盘）
    ctx.strokeStyle = '#3b332d';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-42, -24);
    ctx.lineTo(bbX, bbY - 6);
    ctx.moveTo(-42, -16);
    ctx.lineTo(bbX, bbY + 6);
    ctx.stroke();

    ctx.strokeStyle = '#9c9288';
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.moveTo(bbX, bbY);
    ctx.lineTo(nearPx, nearPy);
    ctx.stroke();
    ctx.fillStyle = '#2a231e';
    ctx.fillRect(nearPx - 5.5, nearPy - 1.6, 11, 3.6);

    // 4. 乱世随风飘扬的粗麻小披风（后层）
    if (isTurbulent || st?.hamster?.cloak) {
      const fl = Math.sin(time * (5.5 + speed * 0.03)) * 5;
      const backX = bodyX - 34 - Math.min(18, speed * 0.04);
      ctx.fillStyle = '#564b44';
      ctx.strokeStyle = '#352820';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(bodyX - 5, bodyY + 12);
      ctx.quadraticCurveTo(bodyX - 22, bodyY + 18 + fl * 0.4, backX, bodyY + 38 + fl);
      ctx.quadraticCurveTo(bodyX - 13, bodyY + 42 + fl * 0.3, bodyX - 2, bodyY + 34);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // 5. 真·仓鼠「阿仓」一体共生绘本立绘（104x113 黄金萌系比例，身体与服饰无接缝一体！）
    const bodyKey = `integrated-${outfit}-${mood}-${cheer}`;
    const bodyBmp = this.bitmaps[bodyKey] || this.bitmaps.defBody;
    if (bodyBmp) {
      this._drawRotated(ctx, bodyBmp, bodyX, bodyY, 104, 113, forwardLean);
    }

    // 独立可动薄圆大仓鼠耳
    if (this.bitmaps.ear) {
      const earLag = Math.sin(time * (4.0 + speed * 0.03)) * 0.08 + (speed > 20 ? -0.14 : 0) + (isTurbulent ? -0.14 : 0);
      this._drawRotated(ctx, this.bitmaps.ear, bodyX - 2, bodyY - 34, 31, 31, earLag);
    }

    // 6. 近侧超短圆胖小腿（脚掌以踏板为锚点，与曲柄共转、绝不悬空！）
    this._drawTinyFoot(ctx, this.bitmaps.foot, bodyX + 9, bodyY + 20, nearPx, nearPy, 1);

    // 7. 近侧超短萌小肉手（从衣袖边自然探出扶稳近侧握把 (+12, -80)，欢呼时轻轻晃动！）
    if (cheer) {
      const wx = bodyX + 25 + Math.sin(time * 12) * 5;
      const wy = bodyY - 4 + Math.cos(time * 12) * 4;
      this._drawTinyHand(ctx, this.bitmaps.hand, bodyX + 18, bodyY + 12, wx, wy, 1);
    } else {
      this._drawTinyHand(ctx, this.bitmaps.hand, bodyX + 19, bodyY + 13, 12, -80, 1);
    }

    // 8. 车头挂件（1949 小五星红旗 / 乱世暖黄小风灯 / 唐宋小花灯）
    if (acc === 'red-flag') {
      const wv = Math.sin(time * (6 + speed * 0.04)) * 3.5;
      ctx.strokeStyle = '#e6d6b5';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(26, -88);
      ctx.lineTo(35, -134);
      ctx.stroke();
      ctx.fillStyle = '#de2910';
      ctx.strokeStyle = '#8e180a';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(35, -133);
      ctx.quadraticCurveTo(50, -136 + wv, 62, -130 - wv * 0.6);
      ctx.lineTo(60, -112 - wv * 0.6);
      ctx.quadraticCurveTo(47, -116 + wv, 33, -114);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffde00';
      ctx.beginPath();
      ctx.arc(42, -124, 2.8, 0, Math.PI * 2);
      ctx.fill();
    } else if (hasLantern) {
      const sw = Math.sin(time * (4.0 + speed * 0.03)) * (2.2 + speed * 0.015);
      ctx.strokeStyle = '#4e3624';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(27, -88);
      ctx.lineTo(38, -88);
      ctx.lineTo(38 + sw, -72);
      ctx.stroke();
      ctx.fillStyle = acc === 'lantern' ? '#d9442c' : '#ffdf86';
      ctx.strokeStyle = '#6c421d';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(39 + sw, -64, 6, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fff9de';
      ctx.beginPath();
      ctx.arc(39 + sw, -64, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  // =========================================================================
  // 真·模块化 2D 骨骼动画渲染管线（Modular 2D Rig 2.0）
  // 所有局部坐标均严格以「车轮触地线 y = 0、车体水平中心 x = 0」为基准
  // =========================================================================
  drawModularRig(ctx, state, time, skinSpec = null) {
    const art = this.customArt;
    if (!art?.isModularReady) return;

    const st = state?.currentStation || {};
    const cfg = mergeRigConfig(art.rig, st?.hamster?.rig, this._rigOverrides);
    const mood = state?.currentMood;
    const isTurbulent = mood === 'turbulent' || Boolean(skinSpec?.isTurbulent);
    const skinMeta = skinSpec?.skin || null;
    const acc = st?.hamster?.accessory;
    const hasLantern = isTurbulent || Boolean(st?.hamster?.lantern) || acc === 'lantern';
    // 乱世情绪下若当前皮肤未原生自带披风，自动在后层渲染柔和暗沉披风剪影，立刻呈现沧桑氛围
    const hasNativeCloak = art.isFallback === false
      && (art.rig?.nativeCloak === true || skinMeta?.isTragicNative === true);
    const shouldDrawCloak = (isTurbulent || Boolean(skinSpec?.cloakOverlay) || Boolean(st?.hamster?.cloak)) && !hasNativeCloak;
    const cloakStyle = skinMeta?.cloakStyle || null;

    const bikeX = state?.bikeX || 340;
    const bikeY = state?.bikeY || 540;
    const wheelAngle = state?.wheelAngle || 0;
    const pedalAngle = state?.pedalAngle || 0;
    const bounce = state?.bounce || 0;
    const slope = state?.slope || 0;
    const speed = Math.max(0, state?.speed || 0);
    const speedNorm = Math.min(1, speed / 99);

    const cheerTimer = Math.max(0, state?.hamsterCheerTimer || 0);
    const cheer = cheerTimer > 0;
    // 平滑包络：点击欢呼开始与结束均柔和过渡，避免姿态突变
    const cheerEnv = cheer ? Math.sin(Math.min(1, cheerTimer / 1.6) * Math.PI) : 0;

    const heroScale = Number.isFinite(state?.bikeScale) && state.bikeScale > 0 ? state.bikeScale : 1;
    const rigScale = cfg.scale * heroScale;
    const { rearWheel: rw, frontWheel: fw, frame: fr, bb, hip, seat, body, foot, handlebar, headlamp, ribbon } = cfg;

    // 车身与上半身弹性物理状态
    const wheelieAngle = -0.14 * cheerEnv; // 点击欢呼：绕后轮轴前轮微翘 -0.14 rad
    const chassisRot = slope * 0.12 + wheelieAngle;
    const chassisBounce = bounce * 0.32;

    const breath = Math.sin(time * 3.0);
    const pedalBob = Math.abs(Math.sin(pedalAngle)) * 2.4 * speedNorm;
    const pedalSway = Math.sin(pedalAngle) * (speed > 4 ? 1.8 : 0.35);
    const cheerHop = cheer ? Math.abs(Math.sin(time * 9.5)) * 5.8 * cheerEnv : 0;

    const pedalSquash = Math.sin(pedalAngle * 2) * 0.013 * speedNorm;
    const cheerStretch = cheer ? Math.abs(Math.sin(time * 9.5)) * 0.03 * cheerEnv : 0;
    const bodyScaleX = 1 - breath * 0.012 - pedalSquash - cheerStretch * 0.65;
    const bodyScaleY = 1 + breath * 0.018 + pedalSquash + cheerStretch;
    const bodyLean = speedNorm * 0.09
      + Math.sin(pedalAngle) * 0.026 * speedNorm
      + Math.sin(time * 2.1) * 0.008
      - cheerEnv * 0.055;

    // 以车座 seat 为弹性支点
    const seatPivotX = seat.x + pedalSway * 0.35;
    const seatPivotY = seat.y - pedalBob - cheerHop + breath * 0.55;

    // 远近侧曲柄踏板坐标（单车局部系）
    const farAngle = pedalAngle + Math.PI;
    const farPx = bb.x + Math.cos(farAngle) * bb.crankR;
    const farPy = bb.y + Math.sin(farAngle) * bb.crankR;
    const nearPx = bb.x + Math.cos(pedalAngle) * bb.crankR;
    const nearPy = bb.y + Math.sin(pedalAngle) * bb.crankR;

    // 髋关节位置（跟随踩踏与弹跳微联动，确保左右腿透视错落且自然衔接躯干）
    const nearHipX = hip.x + pedalSway * 0.28;
    const nearHipY = hip.y - pedalBob * 0.32 - cheerHop * 0.22 + breath * 0.25;
    const farHipX = hip.x + 3.0 + pedalSway * 0.24;
    const farHipY = hip.y - 1.0 - pedalBob * 0.28 - cheerHop * 0.18 + breath * 0.2;

    ctx.save();
    ctx.translate(bikeX, bikeY);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    // =====================================================================
    // 1. 贴地接触实影 + 青石板微弱暖光反光（y = 2 地面，拉开与路旁人物纵深）
    // =====================================================================
    this._drawModularGroundShadow(ctx, cfg, {
      y: 2 + cfg.bikeOffsetY,
      bounce: Math.abs(bounce),
      wheelieAbs: Math.abs(wheelieAngle),
      cheerEnv,
      hasLantern,
      isTurbulent,
    });

    // =====================================================================
    // 2. 车速柔风线与后轮扬尘（随 speed 渐显）
    // =====================================================================
    this._drawModularWindAndDust(ctx, speed, time, cfg);

    // 进入单车局部坐标系：触地线 y = 0、水平中心 x = 0
    ctx.save();
    ctx.translate(0, cfg.bikeOffsetY + chassisBounce);
    ctx.scale(rigScale, rigScale);

    // 绕后轮轴做坡度俯仰与欢呼 Wheelie 抬头（后轮稳稳咬地不悬空！）
    ctx.translate(rw.x, rw.y);
    ctx.rotate(chassisRot);
    ctx.translate(-rw.x, -rw.y);

    // =====================================================================
    // 3. 远侧小短腿 + 小布鞋 + 远侧曲柄踏板（pedalAngle + Math.PI，压深立体）
    // =====================================================================
    this._drawCrankAndPedal(ctx, bb.x, bb.y, farPx, farPy, {
      crankColor: '#5b544d',
      pedalColor: '#231d19',
      pedalHighlight: '#433932',
      alpha: 0.92,
    });

    const chassisIncludesBody = Boolean(art.chassisIncludesBody || cfg.chassisIncludesBody);
    const isShortLeg = Boolean(cfg.shortLeg);
    const legUnderRobe = !chassisIncludesBody && isShortLeg;
    const farHipClampedY = legUnderRobe
      ? (hip.y + 1.0 - pedalBob * 0.25 - cheerHop * 0.16)
      : isShortLeg
        ? Math.max(farHipY, farPy - 11.5)
        : farHipY;
    const nearHipClampedY = legUnderRobe
      ? (hip.y - pedalBob * 0.28 - cheerHop * 0.2)
      : isShortLeg
        ? Math.max(nearHipY, nearPy - 11.5)
        : nearHipY;

    const nearLegStyle = {
      upperW: isShortLeg ? 13.4 : 11.2,
      lowerW: isShortLeg ? 11.4 : 9.4,
      fillColor: isShortLeg ? '#d8b482' : '#e2a262',
      highlightColor: isShortLeg ? '#f3dcb8' : '#f6cfa0',
      strokeColor: isShortLeg ? '#7a5436' : '#6b4024',
      hipJoinColor: isShortLeg ? '#d8b482' : '#e2a262',
    };

    const farPedalY = farPy - 1.5;
    const farAnkle = this._computeLegAnkle(farPx, farPedalY, foot);
    this._drawModularLeg(ctx, farHipX, farHipClampedY, farAnkle.ankleX, farAnkle.ankleY, {
      upperW: isShortLeg ? 12.2 : 10.2,
      lowerW: isShortLeg ? 10.6 : 8.6,
      fillColor: isShortLeg ? '#bc9260' : '#b47443',
      highlightColor: null,
      strokeColor: isShortLeg ? '#6d4a2f' : '#52301b',
      hipJoinColor: isShortLeg ? '#bc9260' : '#b47443',
    }, farAnkle.soleClipY);

    this._drawFootAtPedal(ctx, art.foot, foot, farPx, farPedalY, -0.06 + Math.cos(farAngle) * 0.16, {
      darken: true,
      darkenColor: 'rgba(24, 16, 28, 0.30)',
      alpha: 0.88,
    });

    // =====================================================================
    // 4. 后轮 & 前轮（绕精确圆心按 wheelAngle 匀速旋转，零偏心）
    // =====================================================================
    this._drawModularWheel(ctx, art.wheel, rw, wheelAngle, speedNorm, time);
    this._drawModularWheel(ctx, art.wheel, fw, wheelAngle, speedNorm, time + 0.4);

    // =====================================================================
    // 5. 车架与角色主体（支持独立空车架 + 独立身体，以及一体共生精拆 chassis 模式）
    // =====================================================================
    if (chassisIncludesBody) {
      // 一体精拆模式：呼吸微幅缩放锚定在车底触地线，保持刚性前/后叉与轮轴 0px 咬合、把立与挑杆抱箍不脱节
      const chassisBreathScaleY = 1 + breath * 0.0025;
      const chassisAnchorY = fr.y + fr.h * 0.5;
      ctx.save();
      ctx.translate(fr.x, chassisAnchorY);
      ctx.scale(1, chassisBreathScaleY);
      ctx.translate(-fr.x, -chassisAnchorY);

      // 乱世/风雪柔和暗沉披风剪影与微暗背光氛围（绘于主体后层，绝不遮挡阿仓圆脸与五官）
      if (shouldDrawCloak) {
        this._drawChassisCloakSilhouette(ctx, fr, speed, time, cloakStyle);
      }
      if (isTurbulent) {
        this._drawTurbulentBackdropAura(ctx, fr, skinSpec?.atmosphereTint);
      }

      this._drawRigImage(
        ctx,
        art.frame,
        fr,
        fr.x - fr.w * 0.5,
        fr.y - fr.h * 0.5,
        fr.w,
        fr.h,
      );
      // 车头挂件绘于同一微呼吸坐标系内，确保把立铜扣与挑杆 0.0px 同步贴合
      if (acc === 'red-flag') {
        this._drawRedFlagAccessory(ctx, handlebar.x, handlebar.y, speed, time);
      } else if (hasLantern) {
        this._drawHeadlampAndGlow(ctx, handlebar, headlamp, acc, isTurbulent, speed, time);
      }
      ctx.restore();
    } else {
      this._drawRigImage(
        ctx,
        art.frame,
        fr,
        fr.x - fr.w * 0.5,
        fr.y - fr.h * 0.5,
        fr.w,
        fr.h,
      );
    }

    // =====================================================================
    // 6. 近侧链盘 + 近侧曲柄 + 近侧踏板（pedalAngle）
    // =====================================================================
    this._drawChainAndSprocket(ctx, rw.x, rw.y, bb.x, bb.y, pedalAngle, bb.crankR);
    this._drawCrankAndPedal(ctx, bb.x, bb.y, nearPx, nearPy, {
      crankColor: '#a89f94',
      pedalColor: '#2c241e',
      pedalHighlight: '#6b5d50',
      alpha: 1,
    });

    // 短腿袍下衔接模式（Rig 3.0）：将近侧短腿画在车架前、唐袍下摆后，让腿从袍摆内自然伸出、彻底零分离！
    if (legUnderRobe) {
      const nearPedalY = nearPy - 1.5;
      const nearAnkle = this._computeLegAnkle(nearPx, nearPedalY, foot);
      this._drawModularLeg(ctx, nearHipX, nearHipClampedY, nearAnkle.ankleX, nearAnkle.ankleY, nearLegStyle, nearAnkle.soleClipY);
      this._drawFootAtPedal(ctx, art.foot, foot, nearPx, nearPedalY, 0.04 + Math.cos(pedalAngle) * 0.16, {
        darken: false,
        alpha: 1,
      });
    }

    // =====================================================================
    // 7. 仓鼠上半身 + 独立可动头部/小圆耳/自然眨眼/迎风围巾/冬夜白雾（Rig 3.0）
    // =====================================================================
    if (!chassisIncludesBody) {
      const headCfg = cfg.head;
      const earCfg = cfg.ear;
      const hatCfg = cfg.hat;
      const eyeCfg = cfg.eye;
      const mouthCfg = cfg.mouth;
      const scarfCfg = cfg.scarf;
      const scarfTailCfg = cfg.scarfTail;

      ctx.save();
      ctx.translate(seatPivotX, seatPivotY);
      ctx.rotate(bodyLean);
      ctx.scale(bodyScaleX, bodyScaleY);

      // 乱世/风雪飘动粗麻小披风（按需，紧贴背后）
      if (shouldDrawCloak) {
        this._drawModularCloak(ctx, body.x - seat.x, body.y - seat.y, body.w, body.h, speed, time, cloakStyle);
      }

      // 随风速向后飘动的唐帽软脚丝带（默认画在帽子后缘，营造真实系带立体感）
      const ribbonEnabled = ribbon.enabled && !hasNativeCloak && !scarfTailCfg?.enabled;
      if (ribbonEnabled && !ribbon.front) {
        this._drawHatRibbon(
          ctx,
          ribbon.x - seat.x,
          ribbon.y - seat.y,
          ribbon.length,
          ribbon.color,
          speed,
          time,
        );
      }

      // 7a. 迎风物理波浪飘动水彩围巾长尾（绘于躯干后层，随车速实时飞扬）
      if (scarfTailCfg?.enabled) {
        this._drawWatercolorScarfTail(
          ctx,
          scarfTailCfg.x - seat.x,
          scarfTailCfg.y - seat.y,
          scarfTailCfg,
          speed,
          time,
        );
      }

      // 7b. 仓鼠圆滚滚躯干主体
      const bodyDrawX = body.x - seat.x;
      const bodyDrawY = body.y - seat.y;
      this._drawRigImage(
        ctx,
        art.body,
        body,
        bodyDrawX - body.w * 0.5,
        bodyDrawY - body.h * 0.5,
        body.w,
        body.h,
      );

      // 7c. 独立围巾领结（严丝合缝衔接颈部，遮盖头身旋转接缝）
      if (isDrawableImage(art.scarf) && scarfCfg) {
        this._drawRigImage(
          ctx,
          art.scarf,
          scarfCfg,
          scarfCfg.x - seat.x - scarfCfg.w * 0.5,
          scarfCfg.y - seat.y - scarfCfg.h * 0.5,
          scarfCfg.w,
          scarfCfg.h,
        );
      }

      // 7d. 独立可动头部 + 独立可动小圆耳 + 实时自然眨眼 + 冬夜呼气白雾
      // 表情头组：按站点盛衰情绪选头（art.heads 由同一母头派生），未命中则回落默认头
      const expression = (typeof skinSpec?.expression === 'string' && skinSpec.expression.trim())
        ? skinSpec.expression.trim()
        : 'happy';
      const headImg = (art.heads && art.heads[expression]) || art.head;
      const eyesClosedExpr = expression === 'cheerful' || expression === 'serene';
      if (isDrawableImage(headImg) && headCfg) {
        const headPivotX = headCfg.x - seat.x + (headCfg.pivotX || 0);
        const headPivotY = headCfg.y - seat.y + (headCfg.pivotY || 0);
        // 惊恐表情下头部高频微颤，强化"被吓到"的表演
        const scaredTremble = expression === 'scared' ? Math.sin(time * 21.0) * 0.012 : 0;
        const headNod = Math.sin(pedalAngle * 2 - 0.5) * 0.055 * speedNorm
          + Math.sin(time * 2.2) * 0.024
          - cheerEnv * 0.095
          + scaredTremble;

        ctx.save();
        ctx.translate(headPivotX, headPivotY);
        ctx.rotate(headNod);

        const headDrawX = -(headCfg.pivotX || 0) - headCfg.w * 0.5;
        const headDrawY = -(headCfg.pivotY || 0) - headCfg.h * 0.5;
        this._drawRigImage(ctx, headImg, headCfg, headDrawX, headDrawY, headCfg.w, headCfg.h);

        // 独立可动圆润小仓鼠耳（随骑行风速微抿并弹性轻颤）
        if (isDrawableImage(art.ear) && earCfg) {
          const earRelX = earCfg.x - headCfg.x - (headCfg.pivotX || 0);
          const earRelY = earCfg.y - headCfg.y - (headCfg.pivotY || 0);
          const earWiggle = -0.10 * speedNorm
            + Math.sin(time * (5.2 + speed * 0.04)) * (0.07 + 0.04 * speedNorm)
            - cheerEnv * 0.14;
          ctx.save();
          ctx.translate(earRelX, earRelY);
          ctx.rotate(earWiggle);
          this._drawRigImage(ctx, art.ear, earCfg, -earCfg.w * 0.5, -earCfg.h * 0.5, earCfg.w, earCfg.h);
          ctx.restore();
        }

        // 独立帽子部件（画在耳朵之上，盖住耳根与头顶接缝）：跟随点头，并带极小的相位滞后晃动
        if (isDrawableImage(art.hat) && hatCfg) {
          const hatRelX = hatCfg.x - headCfg.x - (headCfg.pivotX || 0);
          const hatRelY = hatCfg.y - headCfg.y - (headCfg.pivotY || 0);
          const hatLag = Math.sin(pedalAngle * 2 - 0.9) * 0.022 * speedNorm
            + Math.sin(time * 2.2 - 0.35) * 0.010;
          ctx.save();
          ctx.translate(hatRelX, hatRelY);
          ctx.rotate(hatLag);
          this._drawRigImage(ctx, art.hat, hatCfg, -hatCfg.w * 0.5, -hatCfg.h * 0.5, hatCfg.w, hatCfg.h);
          ctx.restore();
        }

        // 眼睛位置：优先用该表情头自己的标定（perExpr），没有则用母头位置
        const eyeSpec = (eyeCfg?.perExpr && eyeCfg.perExpr[expression]) || eyeCfg;
        const eyeRX = eyeSpec ? eyeSpec.x - headCfg.x - (headCfg.pivotX || 0) : 2;
        const eyeRY = eyeSpec ? eyeSpec.y - headCfg.y - (headCfg.pivotY || 0) : -26;
        const eyeDX = eyeSpec && eyeSpec.dx2 > 0 ? eyeSpec.dx2 : 0;
        const negativeExpr = expression === 'sad' || expression === 'weeping' || expression === 'scared';

        // 实时动态眨眼 + 欢呼弯弯笑眼（每 3.4 秒自然眨眼 0.15s，彻底打破静态贴图感；负面表情不做笑眼）
        if (eyeSpec && !eyesClosedExpr) {
          const blinkCycle = time % 3.4;
          const isBlinking = (blinkCycle > 3.22 && blinkCycle < 3.37) || (cheerEnv > 0.18 && !negativeExpr);
          if (isBlinking) {
            this._drawLiveHamsterBlink(ctx, eyeRX, eyeRY, eyeSpec, cheerEnv > 0.18 && !negativeExpr);
          }
        }

        // 悲伤：眼角缓缓滑落并渐隐的泪珠（weeping 双眼落泪）
        if (expression === 'sad' || expression === 'weeping') {
          this._drawSadTear(ctx, eyeRX, eyeRY, time, expression === 'weeping', eyeDX);
        }
        // 惊恐：额角一滴缓缓滑落的汗珠
        if (expression === 'scared') {
          this._drawScaredSweat(ctx, eyeRX + eyeDX + headCfg.w * 0.10, eyeRY - headCfg.h * 0.06, time);
        }

        // 冬雪长安间歇呼出一缕暖暖白雾气（每 3.8 秒轻吐 1.1 秒渐散）
        if (cfg.winterBreath && mouthCfg) {
          const breathCycle = time % 3.8;
          if (breathCycle < 1.15) {
            const p = breathCycle / 1.15;
            const mx = mouthCfg.x - headCfg.x - (headCfg.pivotX || 0);
            const my = mouthCfg.y - headCfg.y - (headCfg.pivotY || 0);
            this._drawWinterBreathPuff(ctx, mx, my, p);
          }
        }

        ctx.restore();
      } else if (ribbonEnabled && ribbon.front) {
        this._drawHatRibbon(
          ctx,
          ribbon.x - seat.x,
          ribbon.y - seat.y,
          ribbon.length,
          ribbon.color,
          speed,
          time,
        );
      }

      // 7e. 前景领口/围巾前缘（盖住下巴最底端与颈部接缝，位于嘴唇下方，让圆润下巴真正埋进围巾领口）
      const collarFrontCfg = cfg.collarFront;
      if (isDrawableImage(art.collarFront) && collarFrontCfg) {
        const collarBreath = Math.sin(time * 2.2) * 0.35 + Math.sin(pedalAngle * 2 - 0.5) * 0.65 * speedNorm;
        this._drawRigImage(
          ctx,
          art.collarFront,
          collarFrontCfg,
          collarFrontCfg.x - seat.x - collarFrontCfg.w * 0.5,
          collarFrontCfg.y - seat.y - collarFrontCfg.h * 0.5 + collarBreath,
          collarFrontCfg.w,
          collarFrontCfg.h,
        );
      }

      ctx.restore();
    }

    // =====================================================================
    // 7f. 车把前景与立管（绘于仓鼠躯干之上、与头管 0.00px 严密咬合，杜绝被大肚子或衣袖遮住车把与下方立管！）
    // =====================================================================
    if (!chassisIncludesBody && isDrawableImage(art.handlebarFront)) {
      this._drawRigImage(
        ctx,
        art.handlebarFront,
        fr,
        fr.x - fr.w * 0.5,
        fr.y - fr.h * 0.5,
        fr.w,
        fr.h,
      );
      // 非欢呼态：在近侧棕色皮把手上叠绘一只圆润前爪，自然握稳车把（且位于立管与车把上方）
      if (cheerEnv <= 0.08) {
        const gripX = handlebar.x + 4.8;
        const gripY = handlebar.y - 2.2;
        ctx.save();
        ctx.fillStyle = '#ebb982';
        ctx.strokeStyle = '#7b5234';
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.ellipse(gripX, gripY, 5.2, 4.1, -0.18, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = 'rgba(255, 240, 214, 0.45)';
        ctx.beginPath();
        ctx.ellipse(gripX - 1.1, gripY - 1.2, 2.2, 1.3, -0.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // =====================================================================
    // 8. 近侧小短腿 + 小布鞋（非袍下模式绘制）
    // =====================================================================
    if (!legUnderRobe) {
      const nearPedalY = nearPy - 1.5;
      const nearAnkle = this._computeLegAnkle(nearPx, nearPedalY, foot);
      this._drawModularLeg(ctx, nearHipX, nearHipClampedY, nearAnkle.ankleX, nearAnkle.ankleY, nearLegStyle, nearAnkle.soleClipY);
      this._drawFootAtPedal(ctx, art.foot, foot, nearPx, nearPedalY, 0.04 + Math.cos(pedalAngle) * 0.16, {
        darken: false,
        alpha: 1,
      });
    }

    // 点击欢呼时近侧小肉手开心扬起挥手
    if (!chassisIncludesBody && cheerEnv > 0.08) {
      const wx = (handlebar?.x ?? 22) + Math.sin(time * 13) * 5.5 * cheerEnv;
      const wy = (handlebar?.y ?? -66) - 10 * cheerEnv + Math.cos(time * 13) * 3.5 * cheerEnv;
      ctx.save();
      ctx.fillStyle = '#f2cfa2';
      ctx.strokeStyle = '#7b5234';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(wx, wy, 4.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // =====================================================================
    // 9. 车头挂件（独立车架模式绘制；一体模式已在第 5 层随车架同步绘制）
    // =====================================================================
    if (!chassisIncludesBody) {
      if (acc === 'red-flag') {
        this._drawRedFlagAccessory(ctx, handlebar.x, handlebar.y, speed, time);
      } else if (hasLantern) {
        this._drawHeadlampAndGlow(ctx, handlebar, headlamp, acc, isTurbulent, speed, time);
      }
    }

    // =====================================================================
    // 点击欢呼彩蛋：开心星芒粒子 + 轻柔铜铃光环
    // =====================================================================
    if (cheer) {
      this._drawCheerEffects(ctx, cfg, seatPivotX, seatPivotY, cheerTimer, cheerEnv, time);
    }

    ctx.restore(); // 退出单车局部系
    ctx.restore(); // 退出世界坐标定位
  }

  // 第 1 层：双层贴地接触实影 + 青石板微弱暖光反光
  _drawModularGroundShadow(ctx, cfg, { y, bounce, wheelieAbs, cheerEnv, hasLantern, isTurbulent = false }) {
    const s = cfg.scale;
    const rwX = cfg.rearWheel.x * s;
    const fwX = cfg.frontWheel.x * s;
    const midX = (rwX + fwX) * 0.5;
    const maxWheelR = Math.max(cfg.rearWheel.r, cfg.frontWheel.r);
    const halfSpan = Math.max(26, Math.abs(fwX - rwX) * 0.5 + maxWheelR * s * 0.55);

    const liftFactor = bounce * 3.5 + wheelieAbs * 2.6 + cheerEnv * 0.42;
    const shadowScale = Math.max(0.76, 1 - liftFactor * 0.14);
    const shadowAlpha = Math.max(0.62, 1 - liftFactor * 0.1);

    // 透视视角下后轮触地线略高于 y=0，窄接触影紧贴各自轮胎真实底沿
    const rwContactOffset = Math.min(0, (cfg.rearWheel.y + cfg.rearWheel.r) * s);
    const fwContactOffset = Math.min(0, (cfg.frontWheel.y + cfg.frontWheel.r) * s);

    ctx.save();
    ctx.translate(midX, y);

    // 1a. 宽柔和环境投影（柔化边缘，托起整车体量）
    ctx.save();
    ctx.scale(1, 0.21);
    const wideR = halfSpan * 1.48 * shadowScale;
    const wg = ctx.createRadialGradient(0, 0, wideR * 0.15, 0, 0, wideR);
    wg.addColorStop(0, `rgba(18, 12, 10, ${(0.24 * shadowAlpha).toFixed(3)})`);
    wg.addColorStop(0.62, `rgba(18, 12, 10, ${(0.11 * shadowAlpha).toFixed(3)})`);
    wg.addColorStop(1, 'rgba(18, 12, 10, 0)');
    ctx.fillStyle = wg;
    ctx.beginPath();
    ctx.arc(0, 0, wideR, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 1b. 深色窄接触实影（车体主压影 + 后轮承重实影 + 前轮随抬头淡出的接触影）
    ctx.save();
    ctx.scale(1, 0.14);
    const coreR = halfSpan * 0.94 * shadowScale;
    const cg = ctx.createRadialGradient(0, 0, coreR * 0.12, 0, 0, coreR);
    cg.addColorStop(0, `rgba(10, 7, 8, ${(0.44 * shadowAlpha).toFixed(3)})`);
    cg.addColorStop(0.7, `rgba(10, 7, 8, ${(0.18 * shadowAlpha).toFixed(3)})`);
    cg.addColorStop(1, 'rgba(10, 7, 8, 0)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(0, 0, coreR, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 后轮窄接触影（Wheelie 时后轮为支点，始终稳压地面）
    ctx.fillStyle = `rgba(12, 8, 9, ${(0.44 * shadowAlpha).toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(
      rwX - midX,
      rwContactOffset,
      cfg.rearWheel.r * s * 0.64 * shadowScale,
      3.1 * shadowScale,
      0,
      0,
      Math.PI * 2,
    );
    ctx.fill();

    // 前轮窄接触影（随 Wheelie 抬头平滑减淡收窄）
    const frontTouch = Math.max(0.15, 1 - wheelieAbs * 5.2);
    ctx.fillStyle = `rgba(12, 8, 9, ${(0.34 * shadowAlpha * frontTouch).toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(
      fwX - midX,
      fwContactOffset,
      cfg.frontWheel.r * s * 0.56 * (0.65 + 0.35 * frontTouch),
      2.6 * frontTouch,
      0,
      0,
      Math.PI * 2,
    );
    ctx.fill();

    // 1c. 青石板微弱暖光反光（乱世适度收敛地面亮度，衬托暖黄车灯与沧桑氛围）
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.scale(1, 0.22);
    const reflectR = halfSpan * (isTurbulent ? 1.12 : 1.28);
    const rg = ctx.createRadialGradient(6, 4, reflectR * 0.08, 6, 4, reflectR);
    const reflectAlpha = isTurbulent ? 0.08 : (hasLantern ? 0.17 : 0.10);
    rg.addColorStop(0, `rgba(255, 208, 134, ${reflectAlpha.toFixed(3)})`);
    rg.addColorStop(0.55, `rgba(244, 174, 88, ${(reflectAlpha * 0.45).toFixed(3)})`);
    rg.addColorStop(1, 'rgba(244, 160, 64, 0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(6, 4, reflectR, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.restore();
  }

  // 第 2 层：极轻柔绘本暖白柔风丝线（静止时 100% 干净零杂物，骑行时轻柔拖尾绝不压后轮）
  _drawModularWindAndDust(ctx, speed, time, cfg) {
    if (speed <= 42) return;
    const strength = Math.min(1, (speed - 42) / 133);
    const s = cfg.scale;
    const rearEdgeX = (cfg.rearWheel.x - cfg.rearWheel.r) * s - 10 * s;
    const topY = (cfg.body.y - cfg.body.h * 0.48) * s + cfg.bikeOffsetY;

    ctx.save();
    ctx.lineCap = 'round';

    // 4 缕极轻柔绘本暖白柔风丝线（两端平滑渐隐，零圆点灰雾脏块）
    for (let i = 0; i < 4; i++) {
      const phase = (time * 2.0 + i * 0.47) % 1;
      const fade = Math.sin(phase * Math.PI);
      const lx = rearEdgeX - phase * 64;
      const ly = topY + i * 22 * s + Math.sin(i * 2.5) * 4.5;
      const len = 18 + (i % 3) * 10;
      const alpha = fade * 0.34 * strength;
      if (alpha <= 0.01) continue;
      ctx.strokeStyle = `rgba(255, 248, 236, ${alpha.toFixed(3)})`;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(lx, ly);
      ctx.quadraticCurveTo(lx - len * 0.5, ly - 1.4, lx - len, ly);
      ctx.stroke();
    }

    ctx.restore();
  }

  // 两段柔顺胶囊 IK 小短腿（确保小肉腿圆润可爱且严丝合缝踩在踏板上绝不悬空）
  // 计算脚踝伸入鞋口的精确锚点与鞋底裁切线，确保小腿圆润端头完全收进鞋帮内，绝不穿透鞋底
  _computeLegAnkle(px, pedalY, footCfg) {
    const fw = pickPositive(footCfg?.w, 14.5);
    const fh = pickPositive(footCfg?.h, 12.65);
    const ax = pickFinite(footCfg?.anchorX, 0.56);
    const ay = pickFinite(footCfg?.anchorY, 0.8);
    return {
      ankleX: px - fw * (ax - 0.44),
      ankleY: pedalY - fh * Math.max(0.28, ay - 0.44),
      soleClipY: pedalY + fh * (1 - ay) - 1.2,
    };
  }

  _drawModularLeg(ctx, hx, hy, ax, ay, style, clipBottomY = null) {
    const dx = ax - hx;
    const dy = ay - hy;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.5) return;

    // 根据髋到脚踝实际跨度平滑自适应大腿与小腿长度，避免任何 rig 参数下脱节或产生 NaN
    const baseUpper = Math.max(10.5, Math.min(18, dist * 0.54));
    const baseLower = Math.max(10.0, Math.min(17.5, dist * 0.52));
    const maxReach = baseUpper + baseLower;
    const stretch = dist > maxReach ? dist / maxReach : 1;
    const l1 = baseUpper * stretch;
    const l2 = baseLower * stretch;

    // 2-bone IK 解析解：骑行朝右，膝盖始终朝前上方（+x 方向）弯曲
    const baseAng = Math.atan2(dy, dx);
    const clampedD = Math.max(0.001, Math.min(dist, l1 + l2 - 0.001));
    const cosA = Math.max(-1, Math.min(1, (l1 * l1 + clampedD * clampedD - l2 * l2) / (2 * l1 * clampedD)));
    const kneeAng = baseAng - Math.acos(cosA);
    const kx = hx + Math.cos(kneeAng) * l1;
    const ky = hy + Math.sin(kneeAng) * l1;

    ctx.save();
    // 严格裁切在鞋底内缘之上，杜绝腿部圆头线帽从鞋底下方穿出
    if (Number.isFinite(clipBottomY)) {
      const topY = Math.min(hy, ky, ay) - 40;
      const clipH = Math.max(1, clipBottomY - topY);
      ctx.beginPath();
      ctx.rect(hx - 120, topY, 240, clipH);
      ctx.clip();
    }
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // 外轮廓绘本暗描边（保证与深色车架和背景清晰分离）
    ctx.strokeStyle = style.strokeColor;
    ctx.lineWidth = style.upperW + 3.0;
    ctx.beginPath();
    ctx.moveTo(hx, hy);
    ctx.lineTo(kx, ky);
    ctx.stroke();

    ctx.lineWidth = style.lowerW + 2.6;
    ctx.beginPath();
    ctx.moveTo(kx, ky);
    ctx.lineTo(ax, ay);
    ctx.stroke();

    // 柔顺圆头主色短毛大腿 + 小腿
    ctx.strokeStyle = style.fillColor;
    ctx.lineWidth = style.upperW;
    ctx.beginPath();
    ctx.moveTo(hx, hy);
    ctx.lineTo(kx, ky);
    ctx.stroke();

    ctx.lineWidth = style.lowerW;
    ctx.beginPath();
    ctx.moveTo(kx, ky);
    ctx.lineTo(ax, ay);
    ctx.stroke();

    // 膝盖与髋部圆润毛绒衔接
    ctx.fillStyle = style.hipJoinColor || style.fillColor;
    ctx.beginPath();
    ctx.arc(hx, hy, style.upperW * 0.48, 0, Math.PI * 2);
    ctx.arc(kx, ky, (style.upperW + style.lowerW) * 0.24, 0, Math.PI * 2);
    ctx.fill();

    // 近侧腿柔和绒毛高光，增强与远侧压暗腿的体积对比
    if (style.highlightColor) {
      ctx.strokeStyle = style.highlightColor;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = style.upperW * 0.32;
      ctx.beginPath();
      ctx.moveTo(hx - 1.2, hy - 1.4);
      ctx.lineTo(kx - 1.2, ky - 1.4);
      ctx.stroke();
    }

    ctx.restore();
  }

  // Rig 3.0：实时动态眨眼与欢呼弯弯笑眼（柔和水彩毛色眼睑 + 暖褐弯弧睫毛）
  // 悲伤泪珠：从眼角沿腮帮缓缓滑下并渐隐（每 2.6 秒一滴；both=true 时双眼落泪）
  _drawSadTear(ctx, ex, ey, time, both = false, eyeDX = 0) {
    // ex/ey 为左眼位置，eyeDX 为右眼相对左眼的水平偏移；sad 单滴从右眼滑落，weeping 双眼落泪
    const p = (time % 2.6) / 2.6;
    const alpha = p < 0.12 ? p / 0.12 : Math.max(0, 1 - Math.max(0, p - 0.6) / 0.4);
    if (alpha <= 0.01) return;
    const r = 2.0 + Math.min(1, p * 3) * 1.3;
    const rx = ex + eyeDX;
    const drops = [[rx + 4, ey + 6 + p * 18]];
    if (both) drops.push([ex - 4, ey + 6 + p * 18]);
    ctx.save();
    ctx.globalAlpha = alpha * 0.92;
    for (const [dx, dy] of drops) {
      ctx.fillStyle = 'rgba(150, 205, 240, 0.95)';
      ctx.strokeStyle = 'rgba(90, 150, 200, 0.9)';
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.ellipse(dx, dy, r * 0.78, r, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.beginPath();
      ctx.arc(dx - r * 0.25, dy - r * 0.35, r * 0.28, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 惊恐汗珠：额角一滴缓缓滑落并渐隐（每 2.2 秒一滴）
  _drawScaredSweat(ctx, sx, sy, time) {
    const p = (time % 2.2) / 2.2;
    const alpha = p < 0.15 ? p / 0.15 : Math.max(0, 1 - Math.max(0, p - 0.65) / 0.35);
    if (alpha <= 0.01) return;
    const y = sy + p * 9;
    const r = 1.9;
    ctx.save();
    ctx.globalAlpha = alpha * 0.9;
    ctx.fillStyle = 'rgba(160, 212, 244, 0.95)';
    ctx.strokeStyle = 'rgba(90, 150, 200, 0.85)';
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.moveTo(sx, y - r * 1.6);
    ctx.quadraticCurveTo(sx + r, y - r * 0.2, sx + r * 0.85, y + r * 0.3);
    ctx.arc(sx, y + r * 0.3, r * 0.85, 0, Math.PI, false);
    ctx.quadraticCurveTo(sx - r, y - r * 0.2, sx, y - r * 1.6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.beginPath();
    ctx.arc(sx - r * 0.3, y + r * 0.1, r * 0.28, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _drawLiveHamsterBlink(ctx, ex, ey, eyeCfg, isHappyCheer) {
    // 正面双眼头：在 (ex, ey) 与 (ex + dx2, ey) 各画一次；dx2 缺省为 0 时退化为单眼（旧侧脸头）
    const r = Math.max(3.2, Number(eyeCfg.r) || 4.2);
    const dx2 = Number(eyeCfg.dx2) > 0 ? Number(eyeCfg.dx2) : 0;
    ctx.save();
    ctx.fillStyle = eyeCfg.furColor || '#f6e7cf';
    for (const ox of (dx2 > 0 ? [0, dx2] : [0])) {
      ctx.beginPath();
      ctx.ellipse(ex + ox, ey, r * 1.45, r * 1.32, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#3b281e';
    ctx.lineWidth = 1.9;
    ctx.lineCap = 'round';
    for (const ox of (dx2 > 0 ? [0, dx2] : [0])) {
      ctx.beginPath();
      if (isHappyCheer) {
        ctx.arc(ex + ox, ey + 1.4, r * 1.05, Math.PI * 1.12, Math.PI * 1.88);
      } else {
        ctx.arc(ex + ox, ey - 0.8, r * 1.05, Math.PI * 0.14, Math.PI * 0.86);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  // Rig 3.0：水彩手绘暖朱砂围巾物理波浪飘尾（静止自然垂落，骑行迎风起伏）
  _drawWatercolorScarfTail(ctx, sx, sy, tailCfg, speed, time) {
    const speedNorm = Math.min(1, speed / 99);
    const len = (tailCfg.length || 34) * (0.78 + 0.34 * speedNorm);
    const baseW = tailCfg.width || 9;
    const droop = (1 - speedNorm) * 14;
    const freq = 4.6 + speedNorm * 6.5;
    const amp = 2.0 + speedNorm * 5.2;

    const p1x = sx - len * 0.36;
    const p1y = sy + droop * 0.38 + Math.sin(time * freq) * amp * 0.65;
    const p2x = sx - len * 0.74;
    const p2y = sy + droop * 0.85 + Math.sin(time * freq - 1.35) * amp;
    const p3x = sx - len;
    const p3y = sy + droop * 1.05 + Math.sin(time * freq - 2.45) * amp * 1.15;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // 柔和暖褐水彩暗缘
    ctx.strokeStyle = tailCfg.edgeColor || '#8a3224';
    ctx.lineWidth = baseW + 2.0;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.bezierCurveTo(p1x, p1y, p2x, p2y, p3x, p3y);
    ctx.stroke();

    // 围巾朱砂水彩主体
    ctx.strokeStyle = tailCfg.color || '#c44b39';
    ctx.lineWidth = baseW;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.bezierCurveTo(p1x, p1y, p2x, p2y, p3x, p3y);
    ctx.stroke();

    // 淡暖高光织纹与尾端小流苏
    ctx.strokeStyle = 'rgba(248, 206, 178, 0.36)';
    ctx.lineWidth = baseW * 0.36;
    ctx.beginPath();
    ctx.moveTo(sx - 2, sy - 1.2);
    ctx.bezierCurveTo(p1x, p1y - 1.4, p2x, p2y - 1.4, p3x + 3, p3y - 1.0);
    ctx.stroke();

    ctx.strokeStyle = tailCfg.edgeColor || '#8a3224';
    ctx.lineWidth = 1.4;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(p3x, p3y + i * 2.2);
      ctx.lineTo(p3x - 4.2, p3y + i * 3.1 + Math.sin(time * freq - 2.8) * 1.2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Rig 3.0：冬雪暮色下间歇呼出的暖暖白雾气（两缕柔和水彩白雾渐散）
  _drawWinterBreathPuff(ctx, mx, my, p) {
    const fade = Math.sin(p * Math.PI);
    if (fade <= 0.02) return;
    ctx.save();
    for (let i = 0; i < 2; i++) {
      const delay = i * 0.22;
      const lp = Math.max(0, Math.min(1, (p - delay) / (1 - delay)));
      const lf = Math.sin(lp * Math.PI);
      const px = mx + 6 + lp * 20 + i * 3;
      const py = my - lp * 11 - Math.sin(lp * Math.PI) * 3;
      const pr = 2.4 + lp * 5.2;
      ctx.fillStyle = `rgba(255, 250, 242, ${(lf * 0.42).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 绘制曲柄臂与圆角踏板
  _drawCrankAndPedal(ctx, bbX, bbY, px, py, style) {
    ctx.save();
    ctx.globalAlpha = style.alpha ?? 1;
    ctx.lineCap = 'round';

    // 曲柄外描边 + 金属臂
    ctx.strokeStyle = '#2a221c';
    ctx.lineWidth = 5.0;
    ctx.beginPath();
    ctx.moveTo(bbX, bbY);
    ctx.lineTo(px, py);
    ctx.stroke();

    ctx.strokeStyle = style.crankColor;
    ctx.lineWidth = 3.0;
    ctx.beginPath();
    ctx.moveTo(bbX, bbY);
    ctx.lineTo(px, py);
    ctx.stroke();

    // 踏板主体（保持水平踩踏面）
    const pw = 12.6;
    const ph = 3.8;
    ctx.fillStyle = style.pedalColor;
    fillRoundedRect(ctx, px - pw * 0.5, py - ph * 0.5, pw, ph, 1.6);

    ctx.fillStyle = style.pedalHighlight;
    ctx.fillRect(px - pw * 0.36, py - ph * 0.45, pw * 0.72, 1.1);

    ctx.restore();
  }

  // 绘制近侧链条与随 pedalAngle 转动的复古金属链盘（按 crankR 自适应尺寸，避免小比例曲柄落入链盘内）
  _drawChainAndSprocket(ctx, rwX, rwY, bbX, bbY, pedalAngle, crankR = 9.5) {
    const r = Math.min(7.0, Math.max(3.6, crankR * 0.84));
    const cogR = Math.min(4.2, r * 0.6);
    ctx.save();

    // 上下链条（后轮飞轮 → 前置链盘）
    ctx.strokeStyle = '#3a312b';
    ctx.lineWidth = Math.min(1.6, Math.max(1.1, r * 0.22));
    ctx.beginPath();
    ctx.moveTo(rwX, rwY - cogR);
    ctx.lineTo(bbX, bbY - r + 0.8);
    ctx.moveTo(rwX, rwY + cogR);
    ctx.lineTo(bbX, bbY + r - 0.8);
    ctx.stroke();

    // 链盘主体（绕五通圆心随踩踏同步旋转）
    ctx.translate(bbX, bbY);
    ctx.rotate(pedalAngle);

    ctx.fillStyle = '#4e453e';
    ctx.strokeStyle = '#251f1b';
    ctx.lineWidth = Math.min(1.4, Math.max(0.95, r * 0.2));
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 链盘内辐镂空感
    ctx.strokeStyle = '#9c9286';
    ctx.lineWidth = Math.min(1.3, Math.max(0.85, r * 0.18));
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * (r * 0.32), Math.sin(a) * (r * 0.32));
      ctx.lineTo(Math.cos(a) * (r * 0.78), Math.sin(a) * (r * 0.78));
      ctx.stroke();
    }

    ctx.fillStyle = '#b9afa2';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.33, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  // 第 4 层：精确绕圆心匀速旋转的车轮（严格尊重 wheelCfg.trimBounds === true，false 时整图居中零偏心绘制）
  _drawModularWheel(ctx, wheelImg, wheelCfg, wheelAngle, speedNorm, time) {
    if (!isDrawableImage(wheelImg)) return;
    const { x, y, r, trimBounds } = wheelCfg;
    const diameter = r * 2;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(wheelAngle);
    const bounds = trimBounds === true ? measureImageOpaqueBounds(wheelImg) : null;
    if (bounds) {
      ctx.drawImage(wheelImg, bounds.sx, bounds.sy, bounds.sw, bounds.sh, -r, -r, diameter, diameter);
    } else {
      ctx.drawImage(wheelImg, -r, -r, diameter, diameter);
    }

    // 高速骑行时极克制的轮轴暖光微闪，强化速度感
    if (speedNorm > 0.45) {
      const shimmer = (speedNorm - 0.45) * (0.14 + 0.08 * Math.sin(wheelAngle * 2 + time * 4));
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = `rgba(255, 228, 172, ${shimmer.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.32, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 通用部件贴图绘制（严格遵循 rig.json 尺寸，仅当 trimBounds === true 时才做非透明包围盒裁剪）
  _drawRigImage(ctx, img, partCfg, dx, dy, dw, dh) {
    if (!isDrawableImage(img)) return;
    if (partCfg?.trimBounds === true) {
      const bounds = measureImageOpaqueBounds(img);
      if (bounds) {
        ctx.drawImage(img, bounds.sx, bounds.sy, bounds.sw, bounds.sh, dx, dy, dw, dh);
        return;
      }
    }
    ctx.drawImage(img, dx, dy, dw, dh);
  }

  // 以 rig.json 中的 foot.anchorX / anchorY 精准锚定在踏板上绘制小布鞋（远侧自动离屏压深）
  _drawFootAtPedal(ctx, footImg, footCfg, px, py, rot, { darken = false, darkenColor = 'rgba(24, 16, 28, 0.30)', alpha = 1 } = {}) {
    if (!isDrawableImage(footImg)) return;
    const fw = footCfg.w;
    const fh = footCfg.h;
    const ox = -fw * footCfg.anchorX;
    const oy = -fh * footCfg.anchorY;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(px, py);
    ctx.rotate(rot);

    if (darken) {
      const drawn = this._drawTintedImage(ctx, footImg, footCfg, ox, oy, fw, fh, darkenColor);
      if (!drawn) {
        ctx.drawImage(footImg, ox, oy, fw, fh);
      }
    } else {
      this._drawRigImage(ctx, footImg, footCfg, ox, oy, fw, fh);
    }

    ctx.restore();
  }

  // 复用轻量离屏画布对远侧部件做 source-atop 暗色叠加（零 ctx.filter 兼容隐患）
  _drawTintedImage(ctx, img, partCfg, dx, dy, dw, dh, tintColor) {
    if (typeof document === 'undefined' || !isDrawableImage(img)) return false;
    const scale = 2;
    const cw = Math.max(32, Math.min(256, Math.ceil(dw * scale)));
    const ch = Math.max(32, Math.min(256, Math.ceil(dh * scale)));

    if (!this._tintCanvas) {
      this._tintCanvas = document.createElement('canvas');
      this._tintCtx = this._tintCanvas.getContext('2d');
    }
    if (this._tintCanvas.width < cw || this._tintCanvas.height < ch) {
      this._tintCanvas.width = Math.max(this._tintCanvas.width, cw);
      this._tintCanvas.height = Math.max(this._tintCanvas.height, ch);
    }

    const tctx = this._tintCtx;
    tctx.save();
    tctx.clearRect(0, 0, cw, ch);
    tctx.imageSmoothingEnabled = true;
    tctx.imageSmoothingQuality = 'high';

    if (partCfg?.trimBounds === true) {
      const bounds = measureImageOpaqueBounds(img);
      if (bounds) {
        tctx.drawImage(img, bounds.sx, bounds.sy, bounds.sw, bounds.sh, 0, 0, cw, ch);
      } else {
        tctx.drawImage(img, 0, 0, cw, ch);
      }
    } else {
      tctx.drawImage(img, 0, 0, cw, ch);
    }

    tctx.globalCompositeOperation = 'source-atop';
    tctx.fillStyle = tintColor;
    tctx.fillRect(0, 0, cw, ch);
    tctx.restore();

    ctx.drawImage(this._tintCanvas, 0, 0, cw, ch, dx, dy, dw, dh);
    return true;
  }

  // 随风速向后飘动的唐帽软脚丝带（双股两段贝塞尔曲线）
  _drawHatRibbon(ctx, rx, ry, length, color, speed, time) {
    const wind = Math.min(1, speed / 140);
    const freq1 = 5.0 + wind * 5.8;
    const freq2 = 6.4 + wind * 6.2;
    const dropBase = (1 - wind) * length * 0.56 + wind * 4.5;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // 双股软脚丝带（主带 + 略微错开的副带）
    const strands = [
      { offsetY: 0, lenScale: 1.0, width: 3.2, alpha: 0.96, phase: 0 },
      { offsetY: 3.2, lenScale: 0.84, width: 2.2, alpha: 0.78, phase: 1.05 },
    ];

    for (const s of strands) {
      const sy = ry + s.offsetY;
      const len = length * s.lenScale;
      const wave1 = Math.sin(time * freq1 + s.phase) * (2.6 + wind * 4.8);
      const wave2 = Math.cos(time * freq2 + s.phase * 0.8) * (2.8 + wind * 5.2);

      // 两段 C1 切线连续贝塞尔曲线：从帽后起笔经中段向后尾梢柔顺飘扬
      const midX = rx - len * 0.52;
      const midY = sy + dropBase * 0.44 + wave1;
      const endX = rx - len;
      const endY = sy + dropBase + wave2;
      const tx = -len * 0.26;
      const ty = (endY - sy) * 0.24 + (wave2 - wave1) * 0.32;

      ctx.globalAlpha = s.alpha;
      ctx.strokeStyle = color;
      ctx.lineWidth = s.width;

      ctx.beginPath();
      ctx.moveTo(rx, sy);
      ctx.quadraticCurveTo(midX - tx, midY - ty, midX, midY);
      ctx.quadraticCurveTo(midX + tx, midY + ty, endX, endY);
      ctx.stroke();
    }

    ctx.restore();
  }

  // 一体精拆模式下的乱世柔和暗沉披风剪影（绘于主体后层，随风飘扬且绝不遮挡车轮与仓鼠圆脸）
  _drawChassisCloakSilhouette(ctx, fr, speed, time, cloakStyle) {
    const fillTop = cloakStyle?.fillTop || '#4a403a';
    const fillBottom = cloakStyle?.fillBottom || '#695d54';
    const stroke = cloakStyle?.stroke || '#261d18';
    const fold = cloakStyle?.fold || 'rgba(28, 20, 16, 0.34)';

    const windPull = Math.min(14, speed * 0.05);
    const fl1 = Math.sin(time * (5.2 + speed * 0.03)) * (2.6 + Math.min(4.2, speed * 0.025));
    const fl2 = Math.cos(time * (6.4 + speed * 0.032)) * (2.0 + Math.min(3.2, speed * 0.018));

    const neckX = fr.x - fr.w * 0.14;
    const neckY = fr.y - fr.h * 0.08;
    const frontX = fr.x - fr.w * 0.01;
    const frontY = fr.y + fr.h * 0.16;
    const topCtrlX = fr.x - fr.w * 0.36 - windPull * 0.4;
    const topCtrlY = fr.y - fr.h * 0.03 + fl1 * 0.4;
    const tailX = fr.x - fr.w * 0.56 - windPull;
    const tailY = fr.y + fr.h * 0.23 + fl1;
    const botCtrlX = fr.x - fr.w * 0.28 - windPull * 0.3;
    const botCtrlY = fr.y + fr.h * 0.28 + fl2 * 0.35;

    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    const grad = ctx.createLinearGradient(neckX, neckY, tailX, tailY);
    grad.addColorStop(0, fillTop);
    grad.addColorStop(1, fillBottom);

    ctx.fillStyle = grad;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(neckX, neckY);
    ctx.quadraticCurveTo(topCtrlX, topCtrlY, tailX, tailY);
    ctx.quadraticCurveTo(botCtrlX, botCtrlY, frontX, frontY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 内层布料柔和褶皱，增强粗麻/厚棉绘本垂坠质感
    ctx.strokeStyle = fold;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(neckX - 2, neckY + 5);
    ctx.quadraticCurveTo(topCtrlX + 3, topCtrlY + 8, tailX + 5, tailY - 2);
    ctx.stroke();

    // 领口小系带结
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(neckX + 1, neckY + 1);
    ctx.quadraticCurveTo(neckX - 4, neckY + 6, neckX - 1, neckY + 11);
    ctx.stroke();

    ctx.restore();
  }

  // 乱世微暗背光氛围（克制薄暮暗调衬托于主角后方，凸显暖黄车灯同时不遮糊仓鼠面部）
  _drawTurbulentBackdropAura(ctx, fr, atmosphereTint) {
    const cx = fr.x - fr.w * 0.06;
    const cy = fr.y - fr.h * 0.02;
    const r = Math.max(fr.w, fr.h) * 0.62;

    ctx.save();
    const aura = ctx.createRadialGradient(cx, cy, r * 0.14, cx, cy, r);
    aura.addColorStop(0, atmosphereTint || 'rgba(20, 16, 26, 0.14)');
    aura.addColorStop(0.58, 'rgba(18, 15, 24, 0.08)');
    aura.addColorStop(1, 'rgba(18, 15, 24, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 乱世/风雪飘动粗麻小披风（按需绘制在独立身体后层）
  _drawModularCloak(ctx, bodyRelX, bodyRelY, bw, bh, speed, time, cloakStyle = null) {
    const fl = Math.sin(time * (5.5 + speed * 0.03)) * 5.0;
    const windPull = Math.min(18, speed * 0.045);
    const neckX = bodyRelX - bw * 0.06;
    const neckY = bodyRelY + bh * 0.08;
    const tailX = bodyRelX - bw * 0.48 - windPull;
    const tailY = bodyRelY + bh * 0.36 + fl;

    ctx.save();
    ctx.fillStyle = cloakStyle?.fillTop || '#564b44';
    ctx.strokeStyle = cloakStyle?.stroke || '#352820';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(neckX, neckY);
    ctx.quadraticCurveTo(bodyRelX - bw * 0.28, bodyRelY + bh * 0.16 + fl * 0.4, tailX, tailY);
    ctx.quadraticCurveTo(bodyRelX - bw * 0.2, bodyRelY + bh * 0.4 + fl * 0.3, neckX + 4, neckY + 20);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // 1949 小五星红旗车头挂件（锚定在 handlebar）
  _drawRedFlagAccessory(ctx, hx, hy, speed, time) {
    const wv = Math.sin(time * (6 + speed * 0.04)) * 3.2;
    const tipX = hx + 9;
    const tipY = hy - 46;

    ctx.save();
    ctx.strokeStyle = '#e6d6b5';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(hx, hy - 4);
    ctx.lineTo(tipX, tipY);
    ctx.stroke();

    ctx.fillStyle = '#de2910';
    ctx.strokeStyle = '#8e180a';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(tipX, tipY + 1);
    ctx.quadraticCurveTo(tipX + 15, tipY - 2 + wv, tipX + 27, tipY + 4 - wv * 0.6);
    ctx.lineTo(tipX + 25, tipY + 22 - wv * 0.6);
    ctx.quadraticCurveTo(tipX + 12, tipY + 18 + wv, tipX - 2, tipY + 20);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffde00';
    ctx.beginPath();
    ctx.arc(tipX + 7, tipY + 10, 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 第 9 层：车头古铜挑杆小宫灯挂件与克制暖光晕（盛世朱红金边小宫灯 / 乱世古铜琥珀防风小宫灯），稳稳挂在车头最前空域
  _drawHeadlampAndGlow(ctx, handlebar, headlamp, acc, isTurbulent, speed, time) {
    // 盛世挂件为唐风朱红金边小宫灯；乱世情绪转为同系列古铜琥珀防风小宫灯（告别电灯泡观感）
    const isTangLantern = acc === 'lantern' && !isTurbulent;
    const speedNorm = Math.min(1, Math.max(0, speed / 99));

    // 钟摆物理：骑行迎风微后倾 + 随车速加快的自然简谐摇曳
    const windTilt = -speedNorm * 0.18;
    const swingFreq = 4.4 + speedNorm * 2.8;
    const swayAngle = windTilt + Math.sin(time * swingFreq) * (0.06 + speedNorm * 0.11);
    const fl = 0.94 + 0.06 * Math.sin(time * 8.2);

    // 灯笼尺寸：盛世朱红宫灯 8.4x10.2px；乱世古铜琥珀防风宫灯 7.6x9.4px
    const lampW = isTangLantern ? 8.4 : 7.6;
    const lampH = isTangLantern ? 10.2 : 9.4;
    const rx = lampW * 0.5;
    const ry = lampH * 0.5;
    const ropeLen = 5.6;

    // 从车把立管抱箍 (handlebar.x + 1.5, handlebar.y) 向前上方优雅挑出小弯杆至车头最前空域 headlamp
    const baseX = handlebar.x + 1.5;
    const baseY = handlebar.y;
    const tipX = Math.max(baseX + 12, headlamp.x);
    const tipY = headlamp.y - ry - ropeLen - 2.6;
    const ctrlX = baseX + (tipX - baseX) * 0.52;
    const ctrlY = Math.min(baseY, tipY) - 4.8;

    // 杆头垂下细挂绳（随单摆角度自然偏转）
    const hangX = tipX + Math.sin(swayAngle) * ropeLen;
    const hangY = tipY + Math.cos(swayAngle) * ropeLen;
    const centerOffset = ry + 1.4;

    // 灯笼中心坐标（稳稳悬在车头最前空域 headlamp，绝不压远侧手与脸颊）
    const lx = hangX + Math.sin(swayAngle) * centerOffset;
    const ly = hangY + Math.cos(swayAngle) * centerOffset;

    // 克制温润暖光晕（外半径 21~22px，绝不糊住仓鼠脸颊与车头细节）
    const glowOuterR = (isTangLantern ? 22 : 20) * fl;
    const glowInnerR = (isTangLantern ? 5.2 : 4.6) * fl;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // 1. 纤细古铜小挑杆 + 车把立管固定铜扣 + 细挂绳
    const traceRod = () => {
      ctx.beginPath();
      ctx.moveTo(baseX, baseY);
      ctx.quadraticCurveTo(ctrlX, ctrlY, tipX, tipY);
    };

    traceRod();
    ctx.strokeStyle = '#381f12';
    ctx.lineWidth = 2.0;
    ctx.stroke();

    traceRod();
    ctx.strokeStyle = isTangLantern ? '#9b6636' : '#7a5a3a';
    ctx.lineWidth = 0.95;
    ctx.stroke();

    // 把立抱箍小铜扣
    ctx.fillStyle = '#d4a14c';
    ctx.strokeStyle = '#3b2113';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.arc(baseX, baseY, 1.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 杆头微翘小铜珠 + 垂直细挂绳
    ctx.strokeStyle = '#4a2e1c';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(tipX, tipY);
    ctx.lineTo(hangX, hangY);
    ctx.stroke();

    // 2. 精致国风小宫灯主体（盛世朱红金边 / 乱世古铜琥珀）
    ctx.save();
    ctx.translate(hangX, hangY);
    ctx.rotate(-swayAngle);

    // 顶部小铜提环
    ctx.strokeStyle = '#5e3418';
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.arc(0, 0.4, 0.95, 0, Math.PI * 2);
    ctx.stroke();

    // 顶部鎏金/古铜翘檐小帽
    const capGrad = ctx.createLinearGradient(-rx, 0.8, rx, 0.8);
    capGrad.addColorStop(0, isTangLantern ? '#a87024' : '#654828');
    capGrad.addColorStop(0.45, isTangLantern ? '#f4ce6e' : '#c9a05c');
    capGrad.addColorStop(1, isTangLantern ? '#945d1c' : '#563c1e');
    ctx.fillStyle = capGrad;
    ctx.strokeStyle = '#3f2210';
    ctx.lineWidth = 0.75;
    fillRoundedRect(ctx, -rx * 0.64, 0.8, rx * 1.28, 1.8, 0.55);
    ctx.strokeRect(-rx * 0.64, 0.8, rx * 1.28, 1.8);

    // 宫灯灯身主体
    const bodyCy = 1.6 + ry;
    const bodyGrad = ctx.createRadialGradient(-rx * 0.2, bodyCy - ry * 0.18, 0.5, 0, bodyCy, Math.max(rx, ry) * 1.15);
    if (isTangLantern) {
      bodyGrad.addColorStop(0, '#f47046');
      bodyGrad.addColorStop(0.55, '#de472c');
      bodyGrad.addColorStop(1, '#b82b1c');
    } else {
      // 乱世古铜琥珀防风灯：温润琥珀橙金 + 深琥珀边缘（彻底告别惨白电灯泡感）
      bodyGrad.addColorStop(0, '#f7c462');
      bodyGrad.addColorStop(0.55, '#d9842c');
      bodyGrad.addColorStop(1, '#984c16');
    }
    ctx.fillStyle = bodyGrad;
    ctx.strokeStyle = '#4e2614';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.ellipse(0, bodyCy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 精致宫灯竖向骨棱线 + 柔和内芯
    ctx.strokeStyle = isTangLantern ? 'rgba(255, 218, 144, 0.36)' : 'rgba(66, 36, 16, 0.46)';
    ctx.lineWidth = 0.65;
    ctx.beginPath();
    ctx.ellipse(0, bodyCy, rx * 0.46, ry * 0.95, 0, 0, Math.PI * 2);
    ctx.stroke();
    if (!isTangLantern) {
      // 乱世古铜防风灯左右细铜棱柱，增强传统提灯辨识度
      ctx.beginPath();
      ctx.moveTo(-rx * 0.72, bodyCy - ry * 0.78);
      ctx.lineTo(-rx * 0.72, bodyCy + ry * 0.78);
      ctx.moveTo(rx * 0.72, bodyCy - ry * 0.78);
      ctx.lineTo(rx * 0.72, bodyCy + ry * 0.78);
      ctx.stroke();
    }

    ctx.fillStyle = isTangLantern ? 'rgba(255, 212, 134, 0.26)' : 'rgba(255, 232, 168, 0.32)';
    ctx.beginPath();
    ctx.ellipse(-0.3, bodyCy, 1.3, 2.3, 0, 0, Math.PI * 2);
    ctx.fill();

    // 底部鎏金/古铜小底座
    const botCapY = 1.6 + lampH - 0.6;
    ctx.fillStyle = capGrad;
    ctx.strokeStyle = '#3f2210';
    ctx.lineWidth = 0.75;
    fillRoundedRect(ctx, -rx * 0.58, botCapY, rx * 1.16, 1.6, 0.5);
    ctx.strokeRect(-rx * 0.58, botCapY, rx * 1.16, 1.6);

    // 底部细流苏（带二阶滞后随动摇摆）
    const tasselTopY = botCapY + 1.6;
    const tasselLag = Math.sin(time * swingFreq - 0.65) * (1.1 + speedNorm * 1.5) + speedNorm * 1.2;
    const tasselEndX = tasselLag * 0.85;
    const tasselEndY = tasselTopY + (isTangLantern ? 4.2 : 3.2);

    ctx.fillStyle = '#e7b95a';
    ctx.beginPath();
    ctx.arc(0, tasselTopY + 0.4, 0.85, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = isTangLantern ? '#c93422' : '#a85a24';
    ctx.lineWidth = 1.05;
    ctx.beginPath();
    ctx.moveTo(0, tasselTopY + 0.85);
    ctx.quadraticCurveTo(tasselEndX * 0.45, tasselTopY + 2.3, tasselEndX, tasselEndY);
    ctx.stroke();

    ctx.strokeStyle = isTangLantern ? '#e85a3e' : '#d89242';
    ctx.lineWidth = 0.65;
    ctx.beginPath();
    ctx.moveTo(0.4, tasselTopY + 0.95);
    ctx.quadraticCurveTo(tasselEndX * 0.65 + 0.65, tasselTopY + 2.4, tasselEndX + 0.85, tasselEndY - 0.5);
    ctx.stroke();

    ctx.restore();

    // 3. 克制温润的暖橙光晕（不糊住脸颊与车头）
    ctx.globalCompositeOperation = 'lighter';
    const innerStop = Math.min(0.45, glowInnerR / glowOuterR);
    const lg = ctx.createRadialGradient(lx, ly, 1.2, lx, ly, glowOuterR);
    if (isTangLantern) {
      lg.addColorStop(0, 'rgba(255, 206, 122, 0.50)');
      lg.addColorStop(innerStop, 'rgba(246, 148, 66, 0.24)');
      lg.addColorStop(0.62, 'rgba(232, 114, 42, 0.08)');
      lg.addColorStop(1, 'rgba(218, 92, 28, 0)');
    } else {
      lg.addColorStop(0, 'rgba(255, 218, 134, 0.44)');
      lg.addColorStop(innerStop, 'rgba(240, 166, 72, 0.20)');
      lg.addColorStop(0.62, 'rgba(218, 134, 48, 0.07)');
      lg.addColorStop(1, 'rgba(202, 114, 36, 0)');
    }
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.arc(lx, ly, glowOuterR, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  // 点击欢呼彩蛋：轻柔铜铃光环 + 开心四角星芒粒子
  _drawCheerEffects(ctx, cfg, seatPivotX, seatPivotY, cheerTimer, cheerEnv, time) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // 1. 轻柔铜铃光环（从车把/车头向外扩散两圈淡金涟漪）
    const bellX = cfg.handlebar.x + 6;
    const bellY = cfg.handlebar.y - 8;
    for (let rIdx = 0; rIdx < 2; rIdx++) {
      const p = (1 - cheerTimer / 1.6 + rIdx * 0.38) % 1;
      const radius = 10 + p * 34;
      const alpha = (1 - p) * 0.55 * cheerEnv;
      ctx.strokeStyle = `rgba(255, 232, 162, ${alpha.toFixed(3)})`;
      ctx.lineWidth = 2.0 * (1 - p * 0.45);
      ctx.beginPath();
      ctx.arc(bellX, bellY, radius, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 2. 开心星芒粒子（围绕头顶跳跃绽放 5 颗绘本四角星）
    const headCenterX = seatPivotX + (cfg.body.x - cfg.seat.x);
    const headTopY = seatPivotY + (cfg.body.y - cfg.seat.y) - cfg.body.h * 0.54;
    for (let k = 0; k < 5; k++) {
      const ang = time * 4.2 + k * 1.26;
      const orbitX = cfg.body.w * (0.36 + (k % 2) * 0.14);
      const sx = headCenterX + Math.cos(ang) * orbitX;
      const sy = headTopY + Math.sin(ang * 1.35) * 14 - 4;
      const size = (3.4 + (k % 3) * 1.1) * (0.65 + 0.35 * Math.sin(time * 11 + k * 2)) * cheerEnv;
      if (size <= 0.4) continue;

      ctx.fillStyle = `rgba(255, 238, 174, ${(0.88 * cheerEnv).toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(sx, sy - size);
      ctx.quadraticCurveTo(sx, sy, sx + size, sy);
      ctx.quadraticCurveTo(sx, sy, sx, sy + size);
      ctx.quadraticCurveTo(sx, sy, sx - size, sy);
      ctx.quadraticCurveTo(sx, sy, sx, sy - size);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }

  // =========================================================================
  // 单图精修绘本仓鼠渲染兜底（拆件未就绪、仅有 hamster-bike.png 时无缝接管）
  // =========================================================================
  _drawCustomArtHamster(ctx, state, time, st, mood, cheer) {
    const singleBody = this.customArt?.singleBody || this.customArt?.body;
    const singleWheel = this.customArt?.singleWheel || this.customArt?.wheel || null;
    if (!singleBody) return;

    const isTurbulent = mood === 'turbulent';
    const bikeX = state?.bikeX || 340;
    const bikeY = state?.bikeY || 540;
    const { wheelAngle, pedalAngle, bounce, slope, speed } = state;
    const speedNorm = Math.min(1, Math.max(0, speed / 99));

    // 踩踏驱动的微弱车身弹性起伏 + 呼吸挤压拉伸 + 车速前倾角
    const pedalBob = Math.abs(Math.sin(pedalAngle)) * 2.8 * speedNorm;
    const roadMicro = speed > 6 ? Math.sin(time * 15) * 0.5 * speedNorm : 0;
    const cheerHop = cheer ? Math.abs(Math.sin(time * 9.5)) * 5.5 : 0;
    const bodyLiftY = bounce - pedalBob + roadMicro - cheerHop;

    const breath = Math.sin(time * 3.0);
    const pedalSquash = Math.sin(pedalAngle * 2) * 0.012 * speedNorm;
    const cheerStretch = cheer ? Math.abs(Math.sin(time * 9.5)) * 0.028 : 0;
    const scaleX = (st?.hamster?.customScaleX || 1) * (1 - breath * 0.013 - pedalSquash - cheerStretch * 0.7);
    const scaleY = (st?.hamster?.customScaleY || 1) * (1 + breath * 0.016 + pedalSquash + cheerStretch);

    const idleTilt = Math.sin(time * 2.1) * 0.008;
    const forwardLean = slope * 0.12 + speedNorm * 0.046 + Math.sin(pedalAngle) * 0.014 * speedNorm + idleTilt;

    const bounds = measureImageOpaqueBounds(singleBody);
    if (!bounds) return;

    const targetH = (st?.hamster?.customHeight || 156) * scaleY;
    const rawW = targetH * (bounds.sw / bounds.sh);
    const targetW = Math.min(210 * scaleX, rawW);

    ctx.save();
    ctx.translate(bikeX, bikeY);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    // 1. 地面接触阴影（始终稳压 y=4，随起伏微调宽度营造立体贴地感）
    const shadowScale = 1 - Math.min(0.16, Math.max(0, -bodyLiftY) * 0.015);
    ctx.fillStyle = 'rgba(16, 12, 10, 0.34)';
    ctx.beginPath();
    ctx.ellipse(-2, 4, 56 * shadowScale, 8 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();

    // 2. 车速柔风线与后轮扬尘微点
    this._drawWindAndDust(ctx, speed, time);

    // 3. 车身以底边接地中心 (0, 4) 为锚点做起伏与前倾，底部车轮永不悬空
    ctx.save();
    ctx.translate(0, 4 + bodyLiftY);
    ctx.rotate(forwardLean);

    // 3a. 乱世/风雪飘动小披风（按需）
    if (isTurbulent || st?.hamster?.cloak) {
      const fl = Math.sin(time * (5.5 + speed * 0.03)) * 5.5;
      const backX = -targetW * 0.28 - Math.min(18, speed * 0.045);
      ctx.fillStyle = '#564b44';
      ctx.strokeStyle = '#352820';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-targetW * 0.04, -targetH * 0.56);
      ctx.quadraticCurveTo(-targetW * 0.2, -targetH * 0.46 + fl * 0.4, backX, -targetH * 0.28 + fl);
      ctx.quadraticCurveTo(-targetW * 0.12, -targetH * 0.24 + fl * 0.3, -targetW * 0.01, -targetH * 0.34);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // 3b. 绘制裁剪透明留白后的精修仓鼠主体（底边精准落于局部 y=0，即地影中心 y=4）
    ctx.drawImage(
      singleBody,
      bounds.sx,
      bounds.sy,
      bounds.sw,
      bounds.sh,
      -targetW * 0.5,
      -targetH,
      targetW,
      targetH,
    );

    // 3c. 可选独立车轮贴图叠加转动（无独立车轮图时以细腻轮影微动保持自然动感）
    if (singleWheel) {
      const wBounds = measureImageOpaqueBounds(singleWheel);
      if (wBounds) {
        const wheelDiameter = (st?.hamster?.wheelRadius || targetH * 0.135) * 2;
        const rearX = st?.hamster?.rearWheelX ?? -targetW * 0.285;
        const frontX = st?.hamster?.frontWheelX ?? targetW * 0.275;
        const wheelCenterY = -wheelDiameter * 0.5;
        this._drawRotatedCropped(ctx, singleWheel, wBounds, rearX, wheelCenterY, wheelDiameter, wheelDiameter, wheelAngle);
        this._drawRotatedCropped(ctx, singleWheel, wBounds, frontX, wheelCenterY, wheelDiameter * 0.92, wheelDiameter * 0.92, wheelAngle);
      }
    } else if (speed > 8) {
      const shimmer = 0.08 + 0.06 * Math.sin(wheelAngle * 2.0);
      const rearX = -targetW * 0.285;
      const frontX = targetW * 0.275;
      const r = targetH * 0.135;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = `rgba(255, 224, 162, ${shimmer * speedNorm})`;
      ctx.beginPath();
      ctx.arc(rearX, -r, r * 0.42, 0, Math.PI * 2);
      ctx.arc(frontX, -r, r * 0.38, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 3d. 车头暖黄小风灯光晕摇曳（盛世灯火 / 乱世夜行）
    const hasLantern = isTurbulent || st?.hamster?.lantern || st?.hamster?.accessory === 'lantern';
    if (hasLantern && st?.hamster?.accessory !== 'red-flag') {
      const sway = Math.sin(time * (4.2 + speed * 0.025)) * 2.2;
      const fl = 0.9 + 0.1 * Math.sin(time * 8.5);
      const lx = targetW * 0.36 + sway;
      const ly = -targetH * 0.46;
      const glowR = 76 * fl;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const lg = ctx.createRadialGradient(lx, ly, 2, lx, ly, glowR);
      lg.addColorStop(0, isTurbulent ? 'rgba(255, 224, 140, 0.54)' : 'rgba(255, 214, 128, 0.44)');
      lg.addColorStop(0.48, 'rgba(244, 162, 68, 0.16)');
      lg.addColorStop(1, 'rgba(244, 150, 40, 0)');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.arc(lx, ly, glowR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 3e. 欢呼互动小星芒
    if (cheer) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let k = 0; k < 3; k++) {
        const ang = time * 5 + k * 2.1;
        const sx = Math.cos(ang) * (targetW * 0.44);
        const sy = -targetH * 0.88 + Math.sin(ang * 1.3) * 14;
        ctx.fillStyle = 'rgba(255, 236, 168, 0.78)';
        ctx.beginPath();
        ctx.arc(sx, sy, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    ctx.restore();
    ctx.restore();
  }

  _drawWindAndDust(ctx, speed, time) {
    if (speed <= 55) return;
    const strength = Math.min(1, (speed - 55) / 140);
    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 0; i < 4; i++) {
      const phase = (time * 2.1 + i * 0.48) % 1;
      const fade = Math.sin(phase * Math.PI);
      const lx = -66 - phase * 68;
      const ly = -92 + i * 20 + Math.sin(i * 2.6) * 5;
      const len = 18 + (i % 3) * 10;
      ctx.strokeStyle = `rgba(255, 248, 236, ${(fade * 0.34 * strength).toFixed(3)})`;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(lx, ly);
      ctx.quadraticCurveTo(lx - len * 0.5, ly - 1.4, lx - len, ly);
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawRotated(ctx, bmp, x, y, w, h, rot) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.drawImage(bmp, -w / 2, -h / 2, w, h);
    ctx.restore();
  }

  _drawRotatedCropped(ctx, img, bounds, x, y, w, h, rot) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.drawImage(img, bounds.sx, bounds.sy, bounds.sw, bounds.sh, -w / 2, -h / 2, w, h);
    ctx.restore();
  }

  _drawTinyFoot(ctx, bmp, hx, hy, px, py, alpha) {
    if (!bmp) return;
    // 脚掌直接以踏板中心 (px, py) 为锚点绘制，小腿方向仅决定朝向——短腿踏板永不脱节！
    const ang = Math.atan2(py - hy, px - hx);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(px, py);
    ctx.rotate(ang);
    ctx.drawImage(bmp, -13, -13, 26, 26);
    ctx.restore();
  }

  _drawTinyHand(ctx, bmp, sx, sy, gx, gy, alpha) {
    if (!bmp) return;
    const dx = gx - sx;
    const dy = gy - sy;
    const stretch = Math.max(0.72, Math.min(1.02, Math.hypot(dx, dy) / 18));
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(sx, sy);
    ctx.rotate(Math.atan2(dy, dx));
    ctx.scale(stretch, 0.96);
    ctx.drawImage(bmp, -2, -9, 24, 18);
    ctx.restore();
  }
}
