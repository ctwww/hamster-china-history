// 工业级 Web Audio 物理建模民族乐器合成器 + 空间卷积混响（Convolver Reverb）+ 真实环境声场
// 1. Karplus-Strong 物理拨弦建模（真古琴/古筝/琵琶的琴弦阻尼与木箱泛音）
// 2. 多模态青铜编钟（真实双音钟体非谐波泛音）
// 3. 气声物理建模管乐（陶埙/洞箫/竹笛混入真实吹息过滤噪声）
// 4. 弓弦共振峰二胡/京胡 + 交响铜管/钢琴 + 卷积大厅混响 + 真实分站环境声场（风雪/江涛/秋风/市井/礼炮）

const noiseBufferCache = new WeakMap();
const ksBufferCache = new Map();
const reverbIRCache = new WeakMap();

function getNoiseBuffer(ctx) {
  if (noiseBufferCache.has(ctx)) return noiseBufferCache.get(ctx);
  const len = ctx.sampleRate * 2;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.04 * white) / 1.04; // 柔和粉红噪底色
    data[i] = last * 2.4;
  }
  noiseBufferCache.set(ctx, buf);
  return buf;
}

// 生成温暖的东方木构厅堂/山水空间卷积混响脉冲响应（消除干瘪电子感！）
export function getHallReverbIR(ctx) {
  if (reverbIRCache.has(ctx)) return reverbIRCache.get(ctx);
  const rate = ctx.sampleRate;
  const len = Math.floor(rate * 2.1);
  const buf = ctx.createBuffer(2, len, rate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) {
      const t = i / len;
      const decay = Math.pow(1 - t, 2.7);
      // 早期反射 + 柔和扩散尾音
      const early = i < rate * 0.06 && i % 430 === 0 ? 0.35 : 0;
      d[i] = ((Math.random() * 2 - 1) * decay * 0.42) + early;
    }
  }
  reverbIRCache.set(ctx, buf);
  return buf;
}

// Karplus-Strong 拨弦物理建模：生成真实丝弦拨动波形（用于古琴、古筝、琵琶）
function getPluckedStringBuffer(ctx, hz, decaySec, brightness = 0.5) {
  const key = `${Math.round(hz * 2)}:${Math.round(decaySec * 5)}:${Math.round(brightness * 10)}`;
  if (ksBufferCache.has(key)) return ksBufferCache.get(key);

  const sr = ctx.sampleRate;
  const totalSamples = Math.min(Math.floor(sr * decaySec), sr * 2.6);
  const period = Math.max(8, Math.round(sr / hz));
  const buf = ctx.createBuffer(1, totalSamples, sr);
  const out = buf.getChannelData(0);

  // 初始拨片/指甲激励（柔和低通滤过的短脉冲，呈现丝弦/尼龙弦温润音头）
  const ring = new Float32Array(period);
  let prev = 0;
  for (let i = 0; i < period; i++) {
    const raw = (Math.random() * 2 - 1) * (0.6 + 0.4 * Math.sin((i / period) * Math.PI));
    prev = prev * (1 - brightness) + raw * brightness;
    ring[i] = prev;
  }

  const damping = 0.9965 - (1 - brightness) * 0.0022;
  let idx = 0;
  let maxAbs = 0.001;
  for (let i = 0; i < totalSamples; i++) {
    const nextIdx = (idx + 1) % period;
    const sample = (ring[idx] + ring[nextIdx]) * 0.5 * damping;
    ring[idx] = sample;
    out[i] = sample;
    if (Math.abs(sample) > maxAbs) maxAbs = Math.abs(sample);
    idx = nextIdx;
  }
  // 归一化防止爆音
  const norm = 0.85 / maxAbs;
  for (let i = 0; i < totalSamples; i++) out[i] *= norm;

  // 控制缓存数量避免占内存
  if (ksBufferCache.size > 160) ksBufferCache.clear();
  ksBufferCache.set(key, buf);
  return buf;
}

export function midiToHz(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function playInstrumentNote(ctx, dest, instrument, midi, time, duration = 0.8, velocity = 0.25) {
  if (!ctx || !dest || midi == null) return;
  const hz = midiToHz(midi);

  // 1. 战鼓 / 羯鼓 / 土鼓（双层鼓皮共振 + 鼓槌木击瞬态）
  if (instrument === 'drum') {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(132, time);
    osc.frequency.exponentialRampToValueAtTime(44, time + 0.26);
    g.gain.setValueAtTime(velocity * 1.25, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + Math.min(0.55, duration * 1.1));
    osc.connect(g).connect(dest);
    osc.start(time);
    osc.stop(time + 0.58);

    // 鼓槌瞬态击皮声
    const nSrc = ctx.createBufferSource();
    nSrc.buffer = getNoiseBuffer(ctx);
    const nf = ctx.createBiquadFilter();
    nf.type = 'bandpass';
    nf.frequency.setValueAtTime(420, time);
    nf.Q.setValueAtTime(1.5, time);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(velocity * 0.35, time);
    ng.gain.exponentialRampToValueAtTime(0.001, time + 0.08);
    nSrc.connect(nf).connect(ng).connect(dest);
    nSrc.start(time);
    nSrc.stop(time + 0.1);
    return;
  }

  // 2. 曾侯乙青铜编钟 / 佛磬（双音非谐波金属泛音 + 缓慢拍频）
  if (instrument === 'bell') {
    const partials = [
      [1.0, 0.56, 2.2],
      [1.003, 0.24, 2.0], // 微弱拍频，模拟古钟回响颤动
      [2.04, 0.26, 1.5],
      [3.01, 0.12, 1.0],
    ];
    for (const [ratio, amp, durMul] of partials) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(hz * ratio, time);
      g.gain.setValueAtTime(0.0008, time);
      g.gain.linearRampToValueAtTime(velocity * amp, time + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0005, time + duration * durMul);
      osc.connect(g).connect(dest);
      osc.start(time);
      osc.stop(time + duration * durMul + 0.05);
    }
    return;
  }

  // 3. Karplus-Strong 物理拨弦（古琴 / 古筝 / 琵琶）
  if (instrument === 'guqin' || instrument === 'guzheng' || instrument === 'pipa') {
    const bright = instrument === 'pipa' ? 0.72 : instrument === 'guzheng' ? 0.56 : 0.34;
    const decay = instrument === 'guqin' ? 2.3 : instrument === 'guzheng' ? 1.8 : 0.95;
    const buf = getPluckedStringBuffer(ctx, hz, decay, bright);
    const src = ctx.createBufferSource();
    src.buffer = buf;

    const body = ctx.createBiquadFilter(); // 模拟木质琴箱共鸣峰
    body.type = 'peaking';
    body.frequency.setValueAtTime(instrument === 'guqin' ? 320 : 480, time);
    body.gain.setValueAtTime(4.5, time);
    body.Q.setValueAtTime(1.8, time);

    const g = ctx.createGain();
    g.gain.setValueAtTime(velocity * (instrument === 'guqin' ? 0.9 : 0.75), time);
    g.gain.exponentialRampToValueAtTime(0.001, time + Math.min(decay, duration * 1.8));

    src.connect(body).connect(g).connect(dest);
    src.start(time);
    src.stop(time + Math.min(decay, duration * 1.85));
    return;
  }

  // 4. 气声物理管乐（陶埙 / 洞箫 / 竹笛：主振 + 泛音 + 真实吹息气声）
  if (instrument === 'xun' || instrument === 'xiao' || instrument === 'dizi') {
    const osc = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoG = ctx.createGain();
    const flt = ctx.createBiquadFilter();
    const g = ctx.createGain();

    osc.type = instrument === 'xun' ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(hz, time);
    // 管乐起音极轻微的气滑音
    osc.frequency.setValueAtTime(hz * 0.988, time);
    osc.frequency.exponentialRampToValueAtTime(hz, time + 0.06);

    lfo.frequency.setValueAtTime(instrument === 'dizi' ? 5.6 : 4.4, time);
    lfoG.gain.setValueAtTime(instrument === 'dizi' ? 4.0 : 2.6, time);
    lfo.connect(lfoG).connect(osc.frequency);

    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(instrument === 'dizi' ? hz * 3.0 : hz * 1.7, time);

    const atk = instrument === 'xun' ? 0.16 : 0.1;
    const end = time + duration * 1.15;
    g.gain.setValueAtTime(0.0008, time);
    g.gain.linearRampToValueAtTime(velocity * 0.62, time + atk);
    g.gain.setValueAtTime(velocity * 0.54, time + duration * 0.72);
    g.gain.exponentialRampToValueAtTime(0.0008, end);

    osc.connect(flt).connect(g).connect(dest);
    osc.start(time);
    lfo.start(time);
    osc.stop(end + 0.03);
    lfo.stop(end + 0.03);

    // 真实吹息气声层
    const breath = ctx.createBufferSource();
    breath.buffer = getNoiseBuffer(ctx);
    const bf = ctx.createBiquadFilter();
    bf.type = 'bandpass';
    bf.frequency.setValueAtTime(hz * (instrument === 'dizi' ? 2.2 : 1.5), time);
    bf.Q.setValueAtTime(4.5, time);
    const bg = ctx.createGain();
    bg.gain.setValueAtTime(0.0005, time);
    bg.gain.linearRampToValueAtTime(velocity * (instrument === 'xiao' ? 0.24 : 0.16), time + atk);
    bg.gain.exponentialRampToValueAtTime(0.0005, end);
    breath.connect(bf).connect(bg).connect(dest);
    breath.start(time);
    breath.stop(end + 0.03);
    return;
  }

  // 5. 弓弦共振峰（二胡 / 马头琴 / 京胡）
  if (instrument === 'erhu' || instrument === 'jinghu') {
    const osc = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoG = ctx.createGain();
    const flt = ctx.createBiquadFilter();
    const flt2 = ctx.createBiquadFilter();
    const g = ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(hz * 0.985, time);
    osc.frequency.exponentialRampToValueAtTime(hz, time + 0.08);
    lfo.frequency.setValueAtTime(instrument === 'jinghu' ? 6.5 : 5.2, time);
    lfoG.gain.setValueAtTime(instrument === 'jinghu' ? 5.8 : 4.6, time);
    lfo.connect(lfoG).connect(osc.frequency);

    flt.type = 'bandpass';
    flt.frequency.setValueAtTime(hz * (instrument === 'jinghu' ? 2.5 : 1.8), time);
    flt.Q.setValueAtTime(2.2, time);
    flt2.type = 'lowpass';
    flt2.frequency.setValueAtTime(3400, time);

    const end = time + duration * 1.1;
    g.gain.setValueAtTime(0.0008, time);
    g.gain.linearRampToValueAtTime(velocity * 0.65, time + 0.1);
    g.gain.exponentialRampToValueAtTime(0.0008, end);

    osc.connect(flt).connect(flt2).connect(g).connect(dest);
    osc.start(time);
    lfo.start(time);
    osc.stop(end + 0.04);
    lfo.stop(end + 0.04);
    return;
  }

  // 6. 钢琴与庄严铜管（觉醒年代 / 晚清 / 开国大典）
  if (instrument === 'piano' || instrument === 'brass') {
    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const flt = ctx.createBiquadFilter();
    const g = ctx.createGain();

    osc.type = instrument === 'brass' ? 'sawtooth' : 'triangle';
    osc2.type = 'sine';
    osc.frequency.setValueAtTime(hz, time);
    osc2.frequency.setValueAtTime(hz * (instrument === 'brass' ? 0.5 : 2), time);

    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(instrument === 'brass' ? Math.min(2200, hz * 3.5) : Math.min(3200, hz * 5.2), time);
    if (instrument === 'brass') {
      flt.frequency.setValueAtTime(600, time);
      flt.frequency.exponentialRampToValueAtTime(Math.min(2400, hz * 4), time + 0.14);
    }

    const atk = instrument === 'brass' ? 0.09 : 0.012;
    const end = time + (instrument === 'piano' ? duration * 1.6 : duration * 1.12);
    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(instrument === 'piano' ? 0.25 : 0.45, time);

    g.gain.setValueAtTime(0.0008, time);
    g.gain.linearRampToValueAtTime(velocity * 0.68, time + atk);
    g.gain.exponentialRampToValueAtTime(0.0008, end);

    osc.connect(flt);
    osc2.connect(g2).connect(flt);
    flt.connect(g).connect(dest);
    osc.start(time);
    osc2.start(time);
    osc.stop(end + 0.05);
    osc2.stop(end + 0.05);
  }
}

// 场景真实感音效（古铜铃、印章落纸、卷轴翻页、28响礼炮低频回响）
export function playSfx(ctx, dest, kind, opts = {}) {
  if (!ctx || !dest) return;
  const now = ctx.currentTime;
  if (kind === 'bell') {
    const quiet = Boolean(opts.quiet);
    const base = quiet ? 1420 : 1880;
    [1, 1.54, 2.34].forEach((r, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(base * r, now);
      g.gain.setValueAtTime((quiet ? 0.045 : 0.095) / (i + 1), now);
      g.gain.exponentialRampToValueAtTime(0.0004, now + 0.72);
      osc.connect(g).connect(dest);
      osc.start(now);
      osc.stop(now + 0.75);
    });
  } else if (kind === 'stamp') {
    // 印章落纸温润闷响
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(165, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.12);
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(g).connect(dest);
    osc.start(now);
    osc.stop(now + 0.18);
  } else if (kind === 'scroll') {
    // 宣纸卷轴翻页沙沙声
    const n = ctx.createBufferSource();
    n.buffer = getNoiseBuffer(ctx);
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(1600, now);
    f.Q.setValueAtTime(1.2, now);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.09, now + 0.06);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    n.connect(f).connect(g).connect(dest);
    n.start(now);
    n.stop(now + 0.3);
  } else if (kind === 'salute') {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(112, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.55);
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
    osc.connect(g).connect(dest);
    osc.start(now);
    osc.stop(now + 0.75);

    const n = ctx.createBufferSource();
    n.buffer = getNoiseBuffer(ctx);
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(380, now);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.22, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
    n.connect(f).connect(ng).connect(dest);
    n.start(now);
    n.stop(now + 0.7);
  } else if (kind === 'step') {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(opts.freq || 540, now);
    g.gain.setValueAtTime(0.055, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(g).connect(dest);
    osc.start(now);
    osc.stop(now + 0.16);
  }
}

// 环境声场底噪管理（风雪呼啸、秋风沙沙、大江波涛、微暖夜风）
export class AmbientSoundscape {
  constructor() {
    this.node = null;
    this.gain = null;
    this.mode = 'none';
  }

  setMode(ctx, dest, mode) {
    if (this.mode === mode) return;
    this.mode = mode;
    const now = ctx.currentTime;
    if (this.gain) {
      const oldGain = this.gain;
      const oldNode = this.node;
      oldGain.gain.setTargetAtTime(0.0001, now, 0.4);
      setTimeout(() => {
        try { oldNode?.stop(); } catch {}
      }, 1500);
      this.node = null;
      this.gain = null;
    }
    if (!ctx || !dest || !mode || mode === 'none') return;

    const cfgMap = {
      wind: { freq: 520, q: 2.2, vol: 0.06 },     // 寒风 / 边塞大漠
      snow: { freq: 780, q: 3.4, vol: 0.075 },    // 靖康 / 甲申风雪呼啸
      waves: { freq: 310, q: 0.9, vol: 0.08 },    // 赤壁 / 崖山 / 郑和江海波涛
      leaves: { freq: 1450, q: 1.6, vol: 0.045 }, // 安史之乱秋风落叶
      bustle: { freq: 680, q: 0.7, vol: 0.032 },  // 盛唐 / 北宋夜市暖风人声底色
    };
    const cfg = cfgMap[mode];
    if (!cfg) return;

    const src = ctx.createBufferSource();
    src.buffer = getNoiseBuffer(ctx);
    src.loop = true;

    const flt = ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.setValueAtTime(cfg.freq, now);
    flt.Q.setValueAtTime(cfg.q, now);

    // 慢速起伏调制，模拟自然界风浪呼吸感
    const lfo = ctx.createOscillator();
    const lfoG = ctx.createGain();
    lfo.frequency.setValueAtTime(0.18, now);
    lfoG.gain.setValueAtTime(cfg.freq * 0.25, now);
    lfo.connect(lfoG).connect(flt.frequency);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.setTargetAtTime(cfg.vol, now, 0.8);

    src.connect(flt).connect(g).connect(dest);
    src.start(now);
    lfo.start(now);
    this.node = src;
    this.gain = g;
  }
}
