// 国风动画绘本高精细画具库（Painter Kit）
// 所有远山、云层、中景街市建筑与近景树石均按严格周期 tileW 无缝平铺，供 PixiJS TilingSprite 实现真前进感多层视差
import { STAGE_W, STAGE_H, GROUND_Y } from './viewport.js';

export const PALETTE = {
  ink: '#2a201a',
  inkSoft: '#47382d',
  paper: '#f5eee0',
  paperAged: '#e5d5b7',
  cinnabar: '#b83b2c',
  cinnabarBright: '#dc523d',
  gold: '#c99a49',
  goldLight: '#f3d485',
  ochre: '#b46a3c',
  jade: '#3f7568',
  celadon: '#7ca69e',
  azurite: '#2d5873',
  indigo: '#22364f',
  twilight: '#4c4654',
  ash: '#5a534c',
  snow: '#eef1f3',
  dawnGold: '#efb36b',
};

let paperTextureCanvas = null;
export function getPaperTexture() {
  if (paperTextureCanvas) return paperTextureCanvas;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  let seed = 2026;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  // 温暖宣纸水彩颗粒与长纤维丝
  for (let i = 0; i < 680; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const a = 0.02 + rand() * 0.045;
    g.fillStyle = rand() > 0.5 ? `rgba(52,40,26,${a})` : `rgba(255,248,232,${a})`;
    g.fillRect(x, y, 1.8, 1.8);
  }
  g.lineWidth = 0.8;
  for (let i = 0; i < 42; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const len = 8 + rand() * 20;
    const ang = rand() * Math.PI;
    g.strokeStyle = `rgba(72,54,36,${0.025 + rand() * 0.032})`;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    g.stroke();
  }
  paperTextureCanvas = c;
  return c;
}

// 严格无缝周期的绘本天空 + 星辰 + 矢量弯月/朝日
export function drawSky(ctx, stops, opts = {}) {
  const grad = ctx.createLinearGradient(0, 0, 0, GROUND_Y + 40);
  for (const [pos, color] of stops) {
    grad.addColorStop(pos, color);
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);

  if (opts.stars > 0) {
    ctx.save();
    for (let i = 0; i < opts.stars; i++) {
      const sx = ((i * 211 + 47) % 1240) + 20;
      const sy = ((i * 97 + 23) % 275) + 18;
      const tw = 0.4 + 0.6 * Math.sin((opts.time || 0) * 2.1 + i * 1.9);
      ctx.fillStyle = `rgba(255, 246, 224, ${tw * (opts.starAlpha || 0.72)})`;
      ctx.beginPath();
      ctx.arc(sx, sy, i % 4 === 0 ? 1.9 : 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  if (opts.celestial) {
    const {
      x = 960, y = 160, r = 46,
      color = '#f6d186',
      glow = 'rgba(246, 196, 108, 0.38)',
      crescent = false,
    } = opts.celestial;
    ctx.save();
    const rg = ctx.createRadialGradient(x, y, r * 0.25, x, y, r * 3.4);
    rg.addColorStop(0, glow);
    rg.addColorStop(0.5, glow.replace(/[\d.]+\)$/, '0.12)'));
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(x, y, r * 3.4, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = color;
    if (crescent) {
      // 标准国风月牙：两段相交圆弧，边缘柔和发光
      ctx.beginPath();
      ctx.arc(x, y, r, -Math.PI * 0.68, Math.PI * 0.68, false);
      ctx.arc(x - r * 0.44, y, r * 0.86, Math.PI * 0.42, -Math.PI * 0.42, true);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

// 无缝循环手绘卷云（tileW = 1280）
export function drawClouds(ctx, scrollX, yBase, color = 'rgba(255,248,236,0.52)', count = 6, scale = 1) {
  ctx.save();
  ctx.fillStyle = color;
  for (let i = 0; i < count; i++) {
    const baseX = ((i * 230 + 60) % STAGE_W);
    const x = ((baseX - scrollX * 0.12) % STAGE_W + STAGE_W) % STAGE_W;
    const y = yBase + Math.sin(i * 2.3) * 24;
    const w = (105 + (i % 3) * 34) * scale;
    const h = (24 + (i % 2) * 8) * scale;

    // 绘本层叠云团（两处镜像保证跨越 0/1280 边界绝对无缝）
    for (const dx of [0, -STAGE_W, STAGE_W]) {
      const cx = x + dx;
      if (cx < -w || cx > STAGE_W + w) continue;
      ctx.beginPath();
      ctx.ellipse(cx, y, w * 0.44, h * 0.44, 0, 0, Math.PI * 2);
      ctx.ellipse(cx - w * 0.25, y + 5, w * 0.3, h * 0.34, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + w * 0.24, y + 4, w * 0.32, h * 0.34, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + w * 0.04, y - h * 0.18, w * 0.22, h * 0.28, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

// 严格无缝平铺的青绿/水墨/苍茫远山（周期 = tileW = 1280）
export function drawMountainRange(ctx, scrollX, opts = {}) {
  const {
    tileW = STAGE_W,
    baseY = GROUND_Y - 10,
    amp = 145,
    cycles = 2,
    phase = 1.2,
    colorTop = '#48706d',
    colorBottom = '#283d42',
    parallax = 0.16,
    ridgeGold = null,
    mistColor = null,
    secondary = true,
  } = opts;

  ctx.save();
  const drawLayer = (ampMul, freqMul, phaseOff, topC, botC, goldLine) => {
    const grad = ctx.createLinearGradient(0, baseY - amp * ampMul, 0, baseY + 16);
    grad.addColorStop(0, topC);
    grad.addColorStop(1, botC);
    ctx.fillStyle = grad;

    ctx.beginPath();
    ctx.moveTo(0, baseY + 30);
    for (let x = 0; x <= tileW; x += 8) {
      const theta = (x / tileW) * Math.PI * 2 * cycles * freqMul + phase + phaseOff;
      const n =
        Math.sin(theta) * 0.54 +
        Math.sin(theta * 2 + 0.9) * 0.26 +
        Math.cos(theta * 3 - 0.5) * 0.14 +
        Math.sin(theta * 5 + 1.4) * 0.06;
      const h = Math.max(0, (n + 0.72) * amp * ampMul * 0.6);
      ctx.lineTo(x, baseY - h);
    }
    ctx.lineTo(tileW, baseY + 30);
    ctx.closePath();
    ctx.fill();

    if (goldLine) {
      ctx.strokeStyle = goldLine;
      ctx.lineWidth = 1.8;
      ctx.globalAlpha = 0.42;
      ctx.beginPath();
      for (let x = 0; x <= tileW; x += 8) {
        const theta = (x / tileW) * Math.PI * 2 * cycles * freqMul + phase + phaseOff;
        const n =
          Math.sin(theta) * 0.54 +
          Math.sin(theta * 2 + 0.9) * 0.26 +
          Math.cos(theta * 3 - 0.5) * 0.14 +
          Math.sin(theta * 5 + 1.4) * 0.06;
        const h = Math.max(0, (n + 0.72) * amp * ampMul * 0.6);
        if (x === 0) ctx.moveTo(x, baseY - h);
        else ctx.lineTo(x, baseY - h);
      }
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  };

  if (secondary) {
    drawLayer(1.16, 1, phase + 1.8, colorTop, colorBottom, null);
  }
  drawLayer(0.84, 1, phase, colorTop, colorBottom, ridgeGold);

  if (mistColor) {
    const mg = ctx.createLinearGradient(0, baseY - amp * 0.55, 0, baseY + 12);
    mg.addColorStop(0, 'rgba(255,255,255,0)');
    mg.addColorStop(1, mistColor);
    ctx.fillStyle = mg;
    ctx.fillRect(0, baseY - amp * 0.55, tileW, amp * 0.72);
  }
  ctx.restore();
}

// 高精细绘本古建大殿 / 宫殿 / 重檐楼阁（含瓦垄、斗拱青绿彩画、雕花窗格、丹陛石阶、望柱栏杆）
export function drawPalace(ctx, x, baseY, opts = {}) {
  const {
    w = 260,
    h = 136,
    tiers = 2,
    roofColor = '#b88532',
    roofDark = '#6b4719',
    wallColor = '#9e2e26',
    trimColor = '#f0cf7b',
    glowWindows = 0,
    ridgeBeasts = true,
    stoneSteps = true,
  } = opts;

  ctx.save();
  ctx.translate(x, baseY);
  const ink = '#3c291e';

  // 1. 汉白玉双层须弥座台基 + 望柱栏杆
  const baseH = Math.max(16, h * 0.17);
  const baseW = w * 1.12;
  const stoneGrad = ctx.createLinearGradient(0, -baseH, 0, 0);
  stoneGrad.addColorStop(0, '#efe7d8');
  stoneGrad.addColorStop(1, '#c8bca8');
  ctx.fillStyle = stoneGrad;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 1.6;
  ctx.fillRect(-baseW / 2, -baseH, baseW, baseH);
  ctx.strokeRect(-baseW / 2, -baseH, baseW, baseH);

  // 望柱与白玉栏板
  const postCount = Math.max(6, Math.floor(baseW / 32));
  ctx.fillStyle = '#f3ece0';
  ctx.strokeStyle = '#6c6256';
  ctx.lineWidth = 1.1;
  for (let i = 0; i <= postCount; i++) {
    const px = -baseW / 2 + (baseW / postCount) * i;
    ctx.fillRect(px - 2.2, -baseH - 9, 4.4, 9);
    ctx.strokeRect(px - 2.2, -baseH - 9, 4.4, 9);
  }
  ctx.fillStyle = '#dfd5c3';
  ctx.fillRect(-baseW / 2, -baseH - 5.5, baseW, 3.5);

  // 中央御路石阶
  if (stoneSteps) {
    const stW = w * 0.22;
    ctx.fillStyle = '#d8ccb8';
    ctx.fillRect(-stW / 2, -baseH, stW, baseH);
    ctx.strokeStyle = '#7c7060';
    ctx.lineWidth = 1;
    for (let s = 1; s < 5; s++) {
      const sy = -baseH + (baseH / 5) * s;
      ctx.beginPath();
      ctx.moveTo(-stW / 2, sy);
      ctx.lineTo(stW / 2, sy);
      ctx.stroke();
    }
    // 丹陛雕龙斜面
    ctx.fillStyle = '#e8ddc9';
    ctx.fillRect(-stW * 0.26, -baseH + 2, stW * 0.52, baseH - 4);
    ctx.strokeStyle = '#b49a6b';
    ctx.strokeRect(-stW * 0.26, -baseH + 2, stW * 0.52, baseH - 4);
  }

  // 2. 殿身朱红墙体与阴影渐变
  const wallH = h * 0.46;
  const wallW = w * 0.78;
  const wallGrad = ctx.createLinearGradient(0, -baseH - wallH, 0, -baseH);
  wallGrad.addColorStop(0, '#5c1815');
  wallGrad.addColorStop(0.25, wallColor);
  wallGrad.addColorStop(1, wallColor);
  ctx.fillStyle = wallGrad;
  ctx.fillRect(-wallW / 2, -baseH - wallH, wallW, wallH);
  ctx.strokeStyle = ink;
  ctx.lineWidth = 1.6;
  ctx.strokeRect(-wallW / 2, -baseH - wallH, wallW, wallH);

  // 朱漆廊柱 + 雕花菱格窗棂
  const cols = 5;
  const colStep = wallW / cols;
  for (let i = 0; i <= cols; i++) {
    const cx = -wallW / 2 + colStep * i;
    ctx.fillStyle = '#6c1c18';
    ctx.fillRect(cx - 3.2, -baseH - wallH, 6.4, wallH);
    ctx.fillStyle = 'rgba(240, 196, 120, 0.22)';
    ctx.fillRect(cx - 3.2, -baseH - wallH + 8, 2, wallH - 10);

    if (i < cols) {
      const wx = cx + 9;
      const ww = colStep - 18;
      const wh = wallH * 0.54;
      const wy = -baseH - wallH * 0.78;
      if (ww > 8) {
        if (glowWindows > 0.08) {
          const wg = ctx.createRadialGradient(wx + ww / 2, wy + wh / 2, 2, wx + ww / 2, wy + wh / 2, ww * 0.95);
          wg.addColorStop(0, `rgba(255, 232, 152, ${0.32 + glowWindows * 0.65})`);
          wg.addColorStop(1, `rgba(226, 132, 54, ${0.2 + glowWindows * 0.52})`);
          ctx.fillStyle = wg;
        } else {
          ctx.fillStyle = 'rgba(38, 22, 18, 0.72)';
        }
        ctx.fillRect(wx, wy, ww, wh);
        // 精细木格窗棂
        ctx.strokeStyle = '#5c261c';
        ctx.lineWidth = 1.1;
        ctx.strokeRect(wx, wy, ww, wh);
        ctx.beginPath();
        ctx.moveTo(wx + ww / 2, wy);
        ctx.lineTo(wx + ww / 2, wy + wh);
        ctx.moveTo(wx, wy + wh / 2);
        ctx.lineTo(wx + ww, wy + wh / 2);
        ctx.stroke();
      }
    }
  }

  // 3. 重檐飞檐屋顶（含瓦面明暗渐变、青绿斗拱彩画额枋、精致筒瓦瓦垄与脊兽！）
  for (let t = 0; t < tiers; t++) {
    const scale = 1 - t * 0.22;
    const rw = w * 1.12 * scale;
    const rh = h * (t === 0 ? 0.31 : 0.3);
    const ry = -baseH - wallH - t * (rh * 0.86);

    // 檐下青绿彩画斗拱额枋（故宫/唐宋建筑最灵魂的质感！）
    const beamW = wallW * 0.96 * scale;
    ctx.fillStyle = '#255458';
    ctx.fillRect(-beamW / 2, ry + 2, beamW, 7.5);
    ctx.fillStyle = trimColor;
    for (let d = 0; d < 9; d++) {
      const dx = -beamW * 0.44 + (beamW * 0.88 * d) / 8;
      ctx.fillRect(dx - 3, ry + 3, 6, 4.5);
    }

    // 瓦面柔和立体渐变
    const rg = ctx.createLinearGradient(0, ry - rh, 0, ry + 6);
    rg.addColorStop(0, roofColor);
    rg.addColorStop(0.7, roofColor);
    rg.addColorStop(1, roofDark);
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.moveTo(-rw * 0.56, ry + 4);
    ctx.quadraticCurveTo(-rw * 0.36, ry - rh * 0.25, -rw * 0.27, ry - rh);
    ctx.lineTo(rw * 0.27, ry - rh);
    ctx.quadraticCurveTo(rw * 0.36, ry - rh * 0.25, rw * 0.56, ry + 4);
    ctx.quadraticCurveTo(0, ry - rh * 0.14, -rw * 0.56, ry + 4);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // 竖向筒瓦瓦垄线（瞬间摆脱塑料平面感！）
    ctx.strokeStyle = 'rgba(42, 26, 14, 0.24)';
    ctx.lineWidth = 1;
    const ribs = Math.max(10, Math.floor(rw / 18));
    for (let k = 1; k < ribs; k++) {
      const u = k / ribs - 0.5;
      const tx = u * rw * 0.54;
      const bx = u * rw * 1.02;
      ctx.beginPath();
      ctx.moveTo(tx, ry - rh + 1);
      ctx.quadraticCurveTo(u * rw * 0.72, ry - rh * 0.35, bx, ry + 1);
      ctx.stroke();
    }

    // 正脊金饰与两端鸱吻脊兽
    ctx.strokeStyle = trimColor;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-rw * 0.28, ry - rh);
    ctx.lineTo(rw * 0.28, ry - rh);
    ctx.stroke();

    if (ridgeBeasts && t === tiers - 1) {
      ctx.fillStyle = trimColor;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1;
      [-1, 1].forEach((dir) => {
        ctx.beginPath();
        ctx.arc(dir * rw * 0.275, ry - rh - 3.5, 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });
    }
  }
  ctx.restore();
}

// 跨朝代无缝平铺长城（周期 tileW = 1280）
export function drawGreatWall(ctx, scrollX, opts = {}) {
  const {
    tileW = STAGE_W,
    era = 'ming',
    baseY = GROUND_Y - 56,
    smoke = 0,
    time = 0,
  } = opts;

  const wallFill = era === 'qin' ? '#9e7c56' : era === 'war' ? '#655d56' : '#7b756c';
  const wallDark = era === 'qin' ? '#755838' : era === 'war' ? '#46403b' : '#544f49';
  const wallStroke = era === 'qin' ? '#523b22' : '#2e2b28';
  const off = ((-scrollX * 0.32) % tileW + tileW) % tileW;

  const drawSpan = (xStart) => {
    const h1 = Math.sin((xStart / tileW) * Math.PI * 4 + 1) * 28;
    const h2 = Math.sin(((xStart + 320) / tileW) * Math.PI * 4 + 1) * 32;
    const y1 = baseY + h1;
    const y2 = baseY + h2;

    const wg = ctx.createLinearGradient(0, y1 - 10, 0, y2 + 30);
    wg.addColorStop(0, wallFill);
    wg.addColorStop(1, wallDark);
    ctx.fillStyle = wg;
    ctx.strokeStyle = wallStroke;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(xStart, y1);
    ctx.lineTo(xStart + 320, y2);
    ctx.lineTo(xStart + 320, y2 + 28);
    ctx.lineTo(xStart, y1 + 28);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 城垛与烽火敌楼
    const bx = xStart + 290;
    const by = baseY + Math.sin(((xStart + 290) / tileW) * Math.PI * 4 + 1) * 30;
    ctx.fillStyle = wallFill;
    ctx.fillRect(bx, by - 28, 46, 46);
    ctx.strokeRect(bx, by - 28, 46, 46);
    for (let k = 0; k < 4; k++) {
      ctx.fillRect(bx + k * 12, by - 35, 8, 8);
    }

    if (smoke > 0.08) {
      for (let s = 0; s < 5; s++) {
        const rise = ((time * 36 + s * 22) % 120);
        const alpha = (1 - rise / 120) * smoke * 0.55;
        ctx.fillStyle = `rgba(45, 38, 34, ${alpha})`;
        ctx.beginPath();
        ctx.arc(bx + 23 + Math.sin(time * 2 + s) * (rise * 0.14), by - 38 - rise, 10 + rise * 0.18, 0, Math.PI * 2);
        ctx.fill();
      }
      const fl = 0.72 + 0.28 * Math.sin(time * 12);
      const fg = ctx.createRadialGradient(bx + 23, by - 36, 1, bx + 23, by - 36, 28 * fl);
      fg.addColorStop(0, 'rgba(255, 214, 110, 0.92)');
      fg.addColorStop(0.5, 'rgba(220, 82, 34, 0.65)');
      fg.addColorStop(1, 'rgba(220, 60, 20, 0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(bx + 23, by - 36, 28 * fl, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  ctx.save();
  for (let x = off - tileW; x <= tileW; x += 320) {
    drawSpan(x);
  }
  ctx.restore();
}

// 精细绘本手绘古松 / 垂柳 / 红枫（多层点彩叶簇，彻底告别绿椭圆！）
export function drawTree(ctx, x, baseY, opts = {}) {
  const { type = 'pine', scale = 1, sway = 0 } = opts;
  ctx.save();
  ctx.translate(x, baseY);
  ctx.scale(scale, scale);

  // 曲折绘本树干与枝杈
  ctx.strokeStyle = '#4a3324';
  ctx.lineWidth = 8.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(6 + sway * 3, -38, -3 + sway * 7, -78);
  ctx.stroke();
  ctx.strokeStyle = '#6e4e36';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-2, -16);
  ctx.quadraticCurveTo(3 + sway * 3, -44, -2 + sway * 6, -68);
  ctx.stroke();

  if (type === 'willow') {
    const canopy = [[-26, -78, 28], [2, -92, 32], [28, -76, 26]];
    // 柔和垂柳千丝
    for (const [tx, ty] of canopy) {
      for (let k = -2; k <= 2; k++) {
        const sx = tx + k * 8 + sway * 5;
        ctx.strokeStyle = k % 2 === 0 ? '#5c8254' : '#7ba36b';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(sx, ty);
        ctx.quadraticCurveTo(sx + k * 4 + sway * 11, ty + 32, sx + k * 5 + sway * 16, ty + 62 + Math.abs(k) * 6);
        ctx.stroke();
      }
    }
    // 层叠柳冠叶团
    canopy.forEach(([tx, ty, r], i) => {
      ctx.fillStyle = i === 1 ? '#4b744a' : '#65915c';
      ctx.beginPath();
      ctx.arc(tx + sway * 5, ty, r * 0.82, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(154, 194, 126, 0.55)';
      ctx.beginPath();
      ctx.arc(tx + sway * 5 - 4, ty - 5, r * 0.52, 0, Math.PI * 2);
      ctx.fill();
    });
  } else if (type === 'maple') {
    const clusters = [
      [-22, -74, 24, '#8f2920'],
      [20, -70, 22, '#9e3224'],
      [0, -90, 26, '#b83c28'],
      [-10, -82, 18, '#d46338'],
      [12, -78, 16, '#cc5530'],
      [-2, -96, 15, '#e8954a'],
    ];
    clusters.forEach(([bx, by, r, c]) => {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(bx + sway * 7, by, r, 0, Math.PI * 2);
      ctx.fill();
    });
  } else {
    // 国风苍松：三层深浅针叶云团 + 暖色高光梢
    const pads = [
      [-24, -64, 36, 14],
      [22, -78, 32, 13],
      [-2, -96, 42, 16],
    ];
    pads.forEach(([px, py, rx, ry]) => {
      ctx.fillStyle = '#234239';
      ctx.beginPath();
      ctx.ellipse(px + sway * 7, py + 3, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#345f52';
      ctx.beginPath();
      ctx.ellipse(px + sway * 7, py - 1, rx * 0.9, ry * 0.82, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(130, 178, 152, 0.42)';
      ctx.beginPath();
      ctx.ellipse(px + sway * 7 - 4, py - 5, rx * 0.65, ry * 0.45, 0, 0, Math.PI * 2);
      ctx.fill();
    });
  }
  ctx.restore();
}

// 古代帆船 / 战船 / 宝船
export function drawAncientShip(ctx, x, y, opts = {}) {
  const { scale = 1, hullColor = '#5a3825', sailColor = '#f2e6cf', sails = 2, fireGlow = 0, time = 0 } = opts;
  ctx.save();
  ctx.translate(x, y + Math.sin(time * 2.4 + x * 0.02) * 3);
  ctx.scale(scale, scale);

  ctx.fillStyle = hullColor;
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-64, -8);
  ctx.lineTo(-44, 14);
  ctx.lineTo(48, 14);
  ctx.lineTo(68, -14);
  ctx.lineTo(36, -6);
  ctx.lineTo(-42, -6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (sails >= 3) {
    ctx.fillStyle = '#8b2f24';
    ctx.fillRect(-34, -22, 30, 16);
    ctx.strokeRect(-34, -22, 30, 16);
  }

  for (let i = 0; i < sails; i++) {
    const sx = -16 + i * 24;
    const sh = 46 + (i === 1 ? 20 : 0);
    const sw = 28;
    ctx.strokeStyle = PALETTE.inkSoft;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(sx, -8);
    ctx.lineTo(sx, -8 - sh - 10);
    ctx.stroke();

    ctx.fillStyle = fireGlow > 0.2 ? '#f4b77d' : sailColor;
    ctx.beginPath();
    ctx.moveTo(sx - sw * 0.35, -12);
    ctx.quadraticCurveTo(sx + sw * 0.65, -12 - sh * 0.5, sx - sw * 0.2, -12 - sh);
    ctx.lineTo(sx - sw * 0.85, -14 - sh * 0.78);
    ctx.quadraticCurveTo(sx - sw * 0.25, -12 - sh * 0.4, sx - sw * 0.35, -12);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = PALETTE.inkSoft;
    ctx.lineWidth = 1.1;
    ctx.stroke();
  }

  if (fireGlow > 0.05) {
    const fl = 0.8 + 0.2 * Math.sin(time * 14 + x);
    const fg = ctx.createRadialGradient(8, -28, 2, 8, -28, 70 * fireGlow * fl);
    fg.addColorStop(0, `rgba(255, 232, 140, ${0.9 * fireGlow})`);
    fg.addColorStop(0.45, `rgba(232, 84, 34, ${0.65 * fireGlow})`);
    fg.addColorStop(1, 'rgba(200, 40, 20, 0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.arc(8, -28, 70 * fireGlow * fl, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// 近景道路层（含青石板、车辙、铁轨、广场石砖）
export function drawRoad(ctx, scrollX, opts = {}) {
  const {
    topColor = '#6c5a46',
    bottomColor = '#3a3026',
    lineColor = 'rgba(244,237,224,0.28)',
    style = 'stone',
    rutGlow = 0,
  } = opts;

  ctx.save();
  const grad = ctx.createLinearGradient(0, GROUND_Y - 8, 0, STAGE_H + 40);
  grad.addColorStop(0, topColor);
  grad.addColorStop(1, bottomColor);
  ctx.fillStyle = grad;
  ctx.fillRect(0, GROUND_Y - 4, STAGE_W, STAGE_H - GROUND_Y + 80);

  // 路沿石线
  ctx.strokeStyle = lineColor;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(0, GROUND_Y - 3);
  ctx.lineTo(STAGE_W, GROUND_Y - 3);
  ctx.stroke();

  const step = style === 'rail' ? 32 : style === 'plaza' ? 96 : 80;
  const off = ((-scrollX) % step + step) % step;

  if (style === 'rail') {
    ctx.fillStyle = '#4e3726';
    for (let x = off - step; x < STAGE_W + step; x += step) {
      ctx.fillRect(x, GROUND_Y + 1, 10, 11);
    }
    ctx.strokeStyle = '#c4cbd0';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y + 2);
    ctx.lineTo(STAGE_W, GROUND_Y + 2);
    ctx.stroke();
  } else if (style === 'plaza') {
    ctx.strokeStyle = 'rgba(255, 244, 226, 0.18)';
    ctx.lineWidth = 1.4;
    for (let x = off - step; x < STAGE_W + step; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, GROUND_Y - 2);
      ctx.lineTo(x - 32, GROUND_Y + 40);
      ctx.stroke();
    }
  } else {
    ctx.strokeStyle = style === 'stone' ? 'rgba(255,248,236,0.14)' : 'rgba(56,38,20,0.18)';
    ctx.lineWidth = 1.6;
    for (let x = off - step; x < STAGE_W + step; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, GROUND_Y + 9);
      ctx.lineTo(x + 36, GROUND_Y + 9);
      ctx.moveTo(x + 14, GROUND_Y + 24);
      ctx.lineTo(x + 48, GROUND_Y + 24);
      ctx.stroke();
    }
  }

  if (rutGlow > 0.05) {
    ctx.strokeStyle = `rgba(244, 206, 118, ${rutGlow * 0.78})`;
    ctx.lineWidth = 3.2;
    ctx.setLineDash([22, 14]);
    ctx.lineDashOffset = scrollX;
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y + 14);
    ctx.lineTo(STAGE_W, GROUND_Y + 14);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();
}

// 近景无缝平铺前景参照物带（雕花宫灯柱、青苔景石与花灌丛、小酒旗——按空格时高速向后掠过，前进感超强！）
export function drawNearSceneryTile(ctx, opts = {}) {
  const { mood = 'prosperous' } = opts;
  ctx.save();

  // 每 1280px 排布 4 组精致古风路沿灯柱与青石花灌丛（告别呆板灰方块）
  const lampSpots = [110, 440, 770, 1090];
  lampSpots.forEach((x, idx) => {
    const py = GROUND_Y + 2;
    // 精致唐宋木构挑檐灯柱 + 石柱础
    ctx.fillStyle = '#8b8072';
    ctx.beginPath();
    ctx.roundRect(x - 10, py - 10, 20, 10, 3);
    ctx.fill();

    ctx.fillStyle = '#533523';
    ctx.fillRect(x - 3.5, py - 84, 7, 76);
    // 柱顶小翘檐
    ctx.fillStyle = '#3d281c';
    ctx.beginPath();
    ctx.moveTo(x - 16, py - 82);
    ctx.lineTo(x + 26, py - 88);
    ctx.lineTo(x + 28, py - 84);
    ctx.lineTo(x - 14, py - 78);
    ctx.closePath();
    ctx.fill();

    // 悬挑宫灯
    const ly = py - 64;
    const glow = ctx.createRadialGradient(x + 20, ly, 2, x + 20, ly, mood === 'turbulent' ? 18 : 34);
    glow.addColorStop(0, mood === 'turbulent' ? 'rgba(255,212,120,0.45)' : 'rgba(255,222,135,0.72)');
    glow.addColorStop(1, 'rgba(235,120,40,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x + 20, ly, mood === 'turbulent' ? 18 : 34, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = mood === 'turbulent' ? '#b8834a' : '#d9442c';
    ctx.beginPath();
    ctx.ellipse(x + 20, ly, 7.5, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffe59c';
    ctx.beginPath();
    ctx.arc(x + 20, ly, 3, 0, Math.PI * 2);
    ctx.fill();

    // 路沿景石与开花灌木丛（自然圆润，位于相邻两灯柱中点）
    const bx = x + 168;
    ctx.fillStyle = '#6f6860';
    ctx.beginPath();
    ctx.ellipse(bx - 16, py - 4, 14, 9, -0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#8b8378';
    ctx.beginPath();
    ctx.ellipse(bx - 12, py - 6, 9, 5, -0.1, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = mood === 'turbulent' ? '#4a433a' : '#355845';
    ctx.beginPath();
    ctx.arc(bx + 6, py - 2, 14, Math.PI, 0);
    ctx.arc(bx + 22, py - 1, 11, Math.PI, 0);
    ctx.arc(bx + 34, py - 1, 8, Math.PI, 0);
    ctx.fill();

    if (mood !== 'turbulent') {
      const flowerColors = ['#f2b880', '#f4d898', '#e89684'];
      for (let f = 0; f < 4; f++) {
        ctx.fillStyle = flowerColors[(idx + f) % flowerColors.length];
        ctx.beginPath();
        ctx.arc(bx + 4 + f * 8, py - 11 + (f % 2) * 3, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  });

  ctx.restore();
}

// 历史沧桑宣纸与古卷暗角氛围层
export function drawAtmosphereOverlay(ctx, mood, time) {
  ctx.save();
  const tex = getPaperTexture();
  const pat = ctx.createPattern(tex, 'repeat');
  if (pat) {
    ctx.globalAlpha = mood === 'turbulent' ? 0.52 : 0.25;
    ctx.fillStyle = pat;
    ctx.fillRect(0, 0, STAGE_W, STAGE_H);
  }
  if (mood === 'turbulent') {
    const g = ctx.createRadialGradient(STAGE_W * 0.5, STAGE_H * 0.45, 250, STAGE_W * 0.5, STAGE_H * 0.45, 760);
    g.addColorStop(0, 'rgba(30, 22, 16, 0)');
    g.addColorStop(1, 'rgba(24, 18, 14, 0.44)');
    ctx.globalAlpha = 1;
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, STAGE_W, STAGE_H);
  } else if (mood === 'dawn') {
    const g = ctx.createRadialGradient(STAGE_W * 0.65, 140, 20, STAGE_W * 0.65, 160, 620);
    g.addColorStop(0, 'rgba(255, 224, 150, 0.2)');
    g.addColorStop(1, 'rgba(255, 190, 90, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, STAGE_W, STAGE_H);
  }
  ctx.restore();
}
