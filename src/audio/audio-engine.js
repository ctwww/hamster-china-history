// 工业级双层自适应 BGM 引擎：卷积大厅混响 + 物理民族乐器建模 + 环境声场 + 1.8s Crossfade
import { getAudioScore } from './scores.js';
import { EXTERNAL_AUDIO_MANIFEST } from './audio-manifest.js';
import { playInstrumentNote, playSfx, getHallReverbIR, AmbientSoundscape } from './synth.js';

const SCORE_AMBIENT = {
  '08-chibi': 'waves',
  '13-tang-changan': 'bustle',
  '14-an-lushan': 'leaves',
  '15-beisong': 'bustle',
  '15-jingkang': 'snow',
  '16-songyang': 'waves',
  '17-ming-zhenghe': 'waves',
  '19-jiashen': 'snow',
  '06-xihan': 'wind',
};

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.dryBus = null;
    this.wetSend = null;
    this.bgmGain = null;
    this.sfxGain = null;
    this.ambient = new AmbientSoundscape();
    this.enabled = true;
    this.volume = 0.68;

    this.currentId = null;
    this.currentTitle = '';
    this.currentMeta = null;
    this.stepIndex = 0;
    this.nextNoteTime = 0;
    this.timer = null;

    this.activeAudio = null;
    this.fadeRaf = null;
    this.onTrackChange = null;
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.masterGain = this.ctx.createGain();
      this.bgmGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();

      // 厅堂卷积混响总线（干声 78% + 湿润空间混响 34%），瞬间拉出音乐厅/山水回响质感
      this.dryBus = this.ctx.createGain();
      this.dryBus.gain.setValueAtTime(0.8, this.ctx.currentTime);

      const convolver = this.ctx.createConvolver();
      convolver.buffer = getHallReverbIR(this.ctx);
      this.wetSend = this.ctx.createGain();
      this.wetSend.gain.setValueAtTime(0.36, this.ctx.currentTime);

      this.bgmGain.connect(this.dryBus);
      this.bgmGain.connect(convolver);
      convolver.connect(this.wetSend);
      this.dryBus.connect(this.masterGain);
      this.wetSend.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
      this._applyVolume();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.timer && this.currentId) {
      this._startSynthLoop();
    }
  }

  setEnabled(flag) {
    this.enabled = Boolean(flag);
    this._applyVolume();
    if (!this.enabled && this.activeAudio) {
      this.activeAudio.pause();
    } else if (this.enabled && this.activeAudio && this.ctx?.state === 'running') {
      this.activeAudio.play().catch(() => {});
    }
  }

  setVolume(v) {
    this.volume = Math.max(0, Math.min(1, v));
    this._applyVolume();
  }

  _applyVolume() {
    if (!this.masterGain || !this.ctx) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.enabled ? this.volume : 0, now, 0.08);
  }

  getTrackTitle(audioId) {
    const id = audioId || this.currentId || 'default-guqin';
    const ext = EXTERNAL_AUDIO_MANIFEST[id];
    const score = getAudioScore(id);
    return ext?.title || score?.title || id;
  }

  getTrackInfo() {
    return {
      id: this.currentId,
      title: this.currentTitle,
      meta: this.currentMeta,
    };
  }

  switchTrack(audioId, meta = null) {
    const id = audioId || 'default-guqin';
    const ext = EXTERNAL_AUDIO_MANIFEST[id];
    const score = getAudioScore(id);
    const fallbackTitle = ext?.title || score?.title || id;
    const displayTitle = (typeof meta === 'string' && meta.trim())
      ? meta.trim()
      : (typeof meta?.displayTitle === 'string' && meta.displayTitle.trim())
        ? meta.displayTitle.trim()
        : fallbackTitle;
    const stationId = typeof meta?.stationId === 'string' ? meta.stationId : null;

    const sameAudio = id === this.currentId;
    const titleChanged = displayTitle !== this.currentTitle;
    this.currentMeta = meta && typeof meta === 'object' ? { ...meta, displayTitle } : { displayTitle };

    if (sameAudio) {
      // 跨站复用同一乐谱时保持乐曲无缝续播，但若当前朝代展示标题已变更则立刻刷新 UI 铭牌，防止文案串台
      if (titleChanged) {
        this.currentTitle = displayTitle;
        if (typeof this.onTrackChange === 'function') {
          this.onTrackChange({ id, title: displayTitle, isExternal: Boolean(ext), stationId });
        }
      }
      return;
    }

    this.currentId = id;
    this.currentTitle = displayTitle;
    this.stepIndex = 0;

    if (typeof this.onTrackChange === 'function') {
      this.onTrackChange({ id, title: displayTitle, isExternal: Boolean(ext), stationId });
    }

    if (!this.ctx) return;
    this.ambient.setMode(this.ctx, this.bgmGain, SCORE_AMBIENT[id] || 'none');
    this._crossfadeExternal(ext);
  }

  _crossfadeExternal(extCfg) {
    if (this.fadeRaf) cancelAnimationFrame(this.fadeRaf);
    const oldAudio = this.activeAudio;
    this.activeAudio = null;

    if (oldAudio) {
      const startVol = oldAudio.volume;
      const startT = performance.now();
      const fadeOut = () => {
        const p = Math.min(1, (performance.now() - startT) / 1200);
        oldAudio.volume = Math.max(0, startVol * (1 - p));
        if (p < 1) requestAnimationFrame(fadeOut);
        else {
          oldAudio.pause();
          oldAudio.src = '';
        }
      };
      requestAnimationFrame(fadeOut);
    }

    if (!extCfg?.url || !this.enabled) return;

    const audio = new Audio(extCfg.url);
    audio.loop = true;
    audio.volume = 0;
    audio.play().then(() => {
      this.activeAudio = audio;
      const startT = performance.now();
      const fadeIn = () => {
        if (this.activeAudio !== audio) return;
        const p = Math.min(1, (performance.now() - startT) / 1600);
        audio.volume = this.enabled ? Math.min(1, p) : 0;
        if (p < 1) this.fadeRaf = requestAnimationFrame(fadeIn);
      };
      this.fadeRaf = requestAnimationFrame(fadeIn);
    }).catch(() => {});
  }

  _startSynthLoop() {
    if (this.timer) return;
    this.nextNoteTime = this.ctx.currentTime + 0.1;
    this.timer = window.setInterval(() => this._schedule(), 90);
  }

  _schedule() {
    if (!this.ctx || !this.enabled || this.ctx.state !== 'running') return;
    if (this.activeAudio && !this.activeAudio.paused) return;

    const score = getAudioScore(this.currentId);
    if (!score) return;
    const stepSec = (60 / score.bpm) / 2;

    while (this.nextNoteTime < this.ctx.currentTime + 0.25) {
      const i = this.stepIndex % score.melody.length;
      const note = score.melody[i];
      const bass = score.bass?.[i];

      if (note != null) {
        playInstrumentNote(this.ctx, this.bgmGain, score.instrument, note, this.nextNoteTime, stepSec * 1.65, 0.24);
      }
      if (bass != null) {
        playInstrumentNote(this.ctx, this.bgmGain, score.bassInstrument || 'guqin', bass, this.nextNoteTime, stepSec * 2.4, 0.14);
      }
      if (score.drums && score.drums.includes(i)) {
        playInstrumentNote(this.ctx, this.bgmGain, 'drum', 40, this.nextNoteTime, 0.34, 0.24);
      }

      this.nextNoteTime += stepSec;
      this.stepIndex++;
    }
  }

  sfx(kind, opts) {
    if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return;
    playSfx(this.ctx, this.sfxGain, kind, opts);
  }
}
