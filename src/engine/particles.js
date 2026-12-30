// 天气与历史情绪粒子系统（雪、雨、落叶、烽烟火星、沙尘、飞纸、孔明灯、礼花、和平鸽）
import { STAGE_W, STAGE_H, GROUND_Y } from './viewport.js';

export class ParticleSystem {
  constructor() {
    this.items = [];
    this.mode = 'none';
    this.fireworkTimer = 0;
  }

  setMode(mode) {
    if (this.mode === mode) return;
    this.mode = mode || 'none';
    this.items = [];
    const countMap = {
      snow: 75,
      rain: 70,
      leaves: 36,
      ash: 48,
      dust: 34,
      paper: 28,
      lanterns: 16,
      doves: 14,
      fireworks: 0,
      none: 0,
    };
    const count = countMap[this.mode] || 0;
    for (let i = 0; i < count; i++) {
      this.items.push(this._spawn(this.mode, true));
    }
  }

  _spawn(mode, randomPos = false) {
    if (mode === 'snow') {
      return {
        x: randomPos ? Math.random() * STAGE_W : Math.random() * (STAGE_W + 200) - 100,
        y: randomPos ? Math.random() * STAGE_H : -12,
        vx: -28 - Math.random() * 44,
        vy: 38 + Math.random() * 42,
        r: 1.8 + Math.random() * 3.2,
        phase: Math.random() * 6.28,
      };
    }
    if (mode === 'rain') {
      return {
        x: Math.random() * (STAGE_W + 220),
        y: randomPos ? Math.random() * STAGE_H : -20,
        vx: -90,
        vy: 380 + Math.random() * 140,
        len: 12 + Math.random() * 12,
      };
    }
    if (mode === 'leaves') {
      return {
        x: randomPos ? Math.random() * STAGE_W : STAGE_W + 20,
        y: randomPos ? Math.random() * GROUND_Y : Math.random() * 260 + 30,
        vx: -50 - Math.random() * 60,
        vy: 24 + Math.random() * 26,
        r: 4 + Math.random() * 4,
        rot: Math.random() * 6.28,
        vr: (Math.random() - 0.5) * 3.5,
        color: Math.random() > 0.4 ? '#c74c32' : '#d88b3a',
      };
    }
    if (mode === 'ash') {
      return {
        x: randomPos ? Math.random() * STAGE_W : Math.random() * STAGE_W,
        y: randomPos ? Math.random() * GROUND_Y : GROUND_Y - 10,
        vx: -20 - Math.random() * 35,
        vy: -24 - Math.random() * 42,
        r: 1.5 + Math.random() * 2.5,
        ember: Math.random() > 0.52,
        alpha: 0.4 + Math.random() * 0.6,
      };
    }
    if (mode === 'dust') {
      return {
        x: randomPos ? Math.random() * STAGE_W : STAGE_W + 10,
        y: GROUND_Y - Math.random() * 240,
        vx: -45 - Math.random() * 65,
        vy: (Math.random() - 0.5) * 14,
        r: 1.4 + Math.random() * 2.2,
      };
    }
    if (mode === 'paper') {
      return {
        x: randomPos ? Math.random() * STAGE_W : STAGE_W + 20,
        y: randomPos ? Math.random() * (GROUND_Y - 80) : 80 + Math.random() * 240,
        vx: -42 - Math.random() * 55,
        vy: 14 + Math.random() * 24,
        rot: Math.random() * 6.28,
        vr: (Math.random() - 0.5) * 2.4,
        w: 12 + Math.random() * 8,
        h: 15 + Math.random() * 8,
      };
    }
    if (mode === 'lanterns') {
      return {
        x: 80 + Math.random() * (STAGE_W - 160),
        y: randomPos ? 90 + Math.random() * 340 : GROUND_Y - 40,
        vx: (Math.random() - 0.5) * 14,
        vy: -16 - Math.random() * 18,
        r: 9 + Math.random() * 6,
        phase: Math.random() * 6.28,
      };
    }
    if (mode === 'doves') {
      return {
        x: randomPos ? Math.random() * STAGE_W : -40 - Math.random() * 260,
        y: 80 + Math.random() * 220,
        vx: 75 + Math.random() * 65,
        vy: -10 - Math.random() * 16,
        wingPhase: Math.random() * 6.28,
        size: 7 + Math.random() * 5,
      };
    }
    return { x: 0, y: 0, vx: 0, vy: 0, r: 1 };
  }

  update(dt) {
    if (this.mode === 'fireworks') {
      this.fireworkTimer -= dt;
      if (this.fireworkTimer <= 0) {
        this.fireworkTimer = 0.55 + Math.random() * 0.65;
        const cx = 240 + Math.random() * (STAGE_W - 480);
        const cy = 90 + Math.random() * 190;
        const colors = ['#ff5b45', '#ffd86b', '#ff9052', '#fff2c2', '#e84158'];
        const baseColor = colors[Math.floor(Math.random() * colors.length)];
        for (let i = 0; i < 30; i++) {
          const ang = (Math.PI * 2 * i) / 30 + (Math.random() - 0.5) * 0.15;
          const spd = 48 + Math.random() * 95;
          this.items.push({
            burst: true,
            x: cx,
            y: cy,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd,
            r: 2.2 + Math.random() * 2.2,
            life: 1,
            color: baseColor,
          });
        }
      }
    }

    for (let i = this.items.length - 1; i >= 0; i--) {
      const p = this.items[i];
      if (p.burst) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 64 * dt;
        p.vx *= 0.985;
        p.life -= dt * 0.72;
        if (p.life <= 0) this.items.splice(i, 1);
        continue;
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (this.mode === 'snow') {
        p.x += Math.sin(p.phase + performance.now() * 0.002) * 0.4;
        if (p.y > STAGE_H + 15 || p.x < -30) this.items[i] = this._spawn('snow', false);
      } else if (this.mode === 'rain') {
        if (p.y > GROUND_Y + 20) this.items[i] = this._spawn('rain', false);
      } else if (this.mode === 'leaves') {
        p.rot += p.vr * dt;
        p.y += Math.sin(p.rot) * 0.5;
        if (p.y > GROUND_Y + 30 || p.x < -30) this.items[i] = this._spawn('leaves', false);
      } else if (this.mode === 'ash') {
        p.x += Math.sin(p.y * 0.04) * 0.4;
        if (p.y < -20 || p.x < -20) this.items[i] = this._spawn('ash', false);
      } else if (this.mode === 'dust') {
        if (p.x < -15) this.items[i] = this._spawn('dust', false);
      } else if (this.mode === 'paper') {
        p.rot += p.vr * dt;
        if (p.y > GROUND_Y + 20 || p.x < -30) this.items[i] = this._spawn('paper', false);
      } else if (this.mode === 'lanterns') {
        p.phase += dt * 1.4;
        p.x += Math.sin(p.phase) * 0.25;
        if (p.y < -30) this.items[i] = this._spawn('lanterns', false);
      } else if (this.mode === 'doves') {
        p.wingPhase += dt * 9;
        if (p.x > STAGE_W + 80) this.items[i] = this._spawn('doves', false);
      }
    }
  }

  draw(ctx) {
    if (this.mode === 'none' || this.items.length === 0) return;
    ctx.save();
    for (const p of this.items) {
      if (this.mode === 'fireworks' && p.burst) {
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      } else if (this.mode === 'snow') {
        ctx.fillStyle = 'rgba(250, 252, 255, 0.85)';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      } else if (this.mode === 'rain') {
        ctx.strokeStyle = 'rgba(218, 232, 240, 0.48)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x + p.vx * 0.03, p.y + p.len);
        ctx.stroke();
      } else if (this.mode === 'leaves') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.r * 1.4, p.r * 0.7, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (this.mode === 'ash') {
        ctx.globalAlpha = p.alpha;
        ctx.fillStyle = p.ember ? '#ff9d47' : 'rgba(65, 58, 52, 0.8)';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      } else if (this.mode === 'dust') {
        ctx.fillStyle = 'rgba(222, 194, 146, 0.45)';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      } else if (this.mode === 'paper') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = 'rgba(247, 239, 222, 0.9)';
        ctx.strokeStyle = 'rgba(80, 66, 52, 0.35)';
        ctx.lineWidth = 0.8;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.strokeRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      } else if (this.mode === 'lanterns') {
        const glow = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, p.r * 2.5);
        glow.addColorStop(0, 'rgba(255, 222, 130, 0.9)');
        glow.addColorStop(0.5, 'rgba(235, 118, 52, 0.4)');
        glow.addColorStop(1, 'rgba(235, 90, 30, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#e56238';
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, p.r * 0.7, p.r, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (this.mode === 'doves') {
        const flap = Math.sin(p.wingPhase) * p.size * 0.75;
        ctx.strokeStyle = 'rgba(255, 252, 245, 0.92)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(p.x - p.size, p.y + flap);
        ctx.quadraticCurveTo(p.x - p.size * 0.3, p.y - p.size * 0.4, p.x, p.y);
        ctx.quadraticCurveTo(p.x + p.size * 0.3, p.y - p.size * 0.4, p.x + p.size, p.y + flap);
        ctx.stroke();
      }
    }
    ctx.restore();
  }
}
