// 三大史诗标杆站电影分镜引擎：14 安史之乱 · 25 开国大典 · 08 赤壁风云
// 与盛唐长安垂直切片同级标准：6 头身《长安三万里》绘本人物群像 + 前景景深画框 + 世界坐标锚点严密对齐
import { STAGE_W, STAGE_H, GROUND_Y } from './viewport.js';
import { drawSky, drawClouds, drawMountainRange } from './painter.js';

// === 公共 6 头身绘本人物零件（柔和暖墨描边、自然衣褶、侧颜五官与呼吸微动态，零教学名签！） ===
function drawHead(ctx, x, y, {
  skin = '#f2d2b6',
  hair = '#262120',
  hat = 'none',
  hatColor = '#2c282a',
  beard = 'none',
  lookUp = 0,
  scale = 1,
} = {}) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  // 脖颈
  ctx.fillStyle = skin;
  ctx.fillRect(-3.5, 6, 7, 7);

  // 后发/发髻
  ctx.fillStyle = hair;
  ctx.beginPath();
  ctx.arc(-2, -1, 10.5, 0, Math.PI * 2);
  ctx.fill();

  // 侧颜面部轮廓
  ctx.fillStyle = skin;
  ctx.strokeStyle = '#3c291e';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.ellipse(2, 0, 9.2, 10.2, 0.08, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // 眉眼与神情（仰望角度）
  const ey = -1 - lookUp * 2.2;
  ctx.fillStyle = '#281c15';
  ctx.beginPath();
  ctx.arc(6.2, ey, 1.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#36261d';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(3.8, ey - 3.2);
  ctx.quadraticCurveTo(6.5, ey - 4.1, 8.6, ey - 2.9);
  ctx.stroke();

  // 胡须
  if (beard === 'long') {
    ctx.fillStyle = hair;
    ctx.beginPath();
    ctx.moveTo(4, 5);
    ctx.quadraticCurveTo(9, 13, 6, 20);
    ctx.quadraticCurveTo(1, 14, 0, 6);
    ctx.closePath();
    ctx.fill();
  } else if (beard === 'short') {
    ctx.fillStyle = hair;
    ctx.beginPath();
    ctx.moveTo(3, 5);
    ctx.quadraticCurveTo(8, 10, 5, 14);
    ctx.quadraticCurveTo(1, 10, 0.5, 6);
    ctx.closePath();
    ctx.fill();
  } else if (beard === 'mustache') {
    ctx.strokeStyle = hair;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(4, 4.5);
    ctx.quadraticCurveTo(7.5, 4.2, 9.2, 5.8);
    ctx.stroke();
  }

  // 各时代冠帽头饰
  if (hat === 'futou') {
    ctx.fillStyle = hatColor;
    ctx.beginPath();
    ctx.roundRect(-10, -14, 21, 9, 4);
    ctx.fill();
    ctx.strokeStyle = hatColor;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-9, -8);
    ctx.quadraticCurveTo(-20, -6, -24, 0);
    ctx.stroke();
  } else if (hat === 'scholar' || hat === 'dongpo') {
    ctx.fillStyle = hatColor;
    ctx.beginPath();
    ctx.roundRect(-10, -16, 20, 11, 3);
    ctx.fill();
  } else if (hat === 'bamboo') {
    ctx.fillStyle = '#9e7c4c';
    ctx.strokeStyle = '#4e381e';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-22, -7);
    ctx.lineTo(0, -18);
    ctx.lineTo(22, -7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (hat === 'helmet') {
    ctx.fillStyle = hatColor;
    ctx.strokeStyle = '#322b28';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(0, -7, 11, Math.PI, 0);
    ctx.lineTo(11, -3);
    ctx.lineTo(-11, -3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // 盔缨
    ctx.fillStyle = '#c83424';
    ctx.beginPath();
    ctx.moveTo(-2, -17);
    ctx.quadraticCurveTo(-14, -22, -18, -12);
    ctx.quadraticCurveTo(-9, -14, -1, -15);
    ctx.closePath();
    ctx.fill();
  } else if (hat === 'liberation') {
    ctx.fillStyle = '#5e784e';
    ctx.strokeStyle = '#33422b';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-11, -5);
    ctx.quadraticCurveTo(-9, -16, 4, -15);
    ctx.lineTo(13, -8);
    ctx.lineTo(-11, -5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#de2910';
    ctx.beginPath();
    ctx.arc(4, -10, 2.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (hat === 'topknot') {
    ctx.fillStyle = hair;
    ctx.beginPath();
    ctx.arc(-2, -13, 4.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#d8b464';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-8, -11);
    ctx.lineTo(5, -13);
    ctx.stroke();
  } else if (hat === 'scarf') {
    ctx.fillStyle = '#e8dfd0';
    ctx.fillRect(-10, -10, 20, 4);
  }

  ctx.restore();
}

// ============================================================================
// 一、第 14 站：安史之乱 · 盛唐折断（与盛唐长安“山河依旧、盛世已逝”蒙太奇对照）
// ============================================================================
export function drawAnLushanBackground(ctx, { param, time }) {
  const p = Math.max(0, Math.min(1, param));
  const rTop = Math.round(88 - p * 60);
  const gTop = Math.round(56 - p * 30);
  const bTop = Math.round(52 - p * 16);
  const rMid = Math.round(162 - p * 94);
  const gMid = Math.round(92 - p * 42);
  const bMid = Math.round(68 - p * 24);
  const rBot = Math.round(188 - p * 110);
  const gBot = Math.round(114 - p * 50);
  const bBot = Math.round(84 - p * 30);

  drawSky(ctx, [
    [0, `rgb(${rTop},${gTop},${bTop})`],
    [0.54, `rgb(${rMid},${gMid},${bMid})`],
    [1, `rgb(${rBot},${gBot},${bBot})`],
  ], {
    stars: p > 0.42 ? 34 : 0,
    starAlpha: Math.max(0, (p - 0.35) * 0.9),
    time,
    celestial: {
      x: 890,
      y: 162 - p * 36,
      r: 36,
      color: p > 0.45 ? '#eee5d5' : '#e8a864',
      glow: p > 0.45 ? 'rgba(218, 210, 194, 0.3)' : 'rgba(220, 108, 52, 0.42)',
      crescent: p > 0.45,
    },
  });
  drawClouds(ctx, 0, 124, `rgba(62, 52, 50, ${0.42 + p * 0.35})`, 6, 1.2);

  // 同款关中山脉剪影，但色调转入残阳焦灰，凸显“国破山河在”
  drawMountainRange(ctx, 0, {
    tileW: STAGE_W,
    baseY: GROUND_Y - 12,
    amp: 152,
    cycles: 2,
    phase: 3.1,
    colorTop: '#43393d',
    colorBottom: '#231e22',
    mistColor: 'rgba(176, 152, 134, 0.22)',
  });
}

export function drawAnLushanMidTile(ctx, { param, time, block = 0 }) {
  const p = Math.max(0, Math.min(1, param));
  const b = block;

  // 焦红秋枫枯树（各块错位分布）
  const trees = [[0, 125], [1, 535], [2, 100], [3, 965], [4, 420], [5, 1120]];
  for (const [tb, tx] of trees) {
    if (tb !== b) continue;
    ctx.save();
    const sway = Math.sin(tb * 2.1) * 4;
    ctx.strokeStyle = '#31231c';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(tx, GROUND_Y - 10);
    ctx.quadraticCurveTo(tx + sway, GROUND_Y - 76, tx + sway * 1.4, GROUND_Y - 122);
    ctx.stroke();
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(tx + sway * 0.5, GROUND_Y - 82);
    ctx.lineTo(tx - 32, GROUND_Y - 116);
    ctx.moveTo(tx + sway * 0.8, GROUND_Y - 96);
    ctx.lineTo(tx + 34, GROUND_Y - 128);
    ctx.stroke();
    [
      [-28, -118, 22], [4, -132, 26], [32, -120, 20], [-10, -106, 18],
    ].forEach(([dx, dy, r]) => {
      ctx.fillStyle = 'rgba(156, 56, 36, 0.82)';
      ctx.beginPath();
      ctx.arc(tx + dx + sway, GROUND_Y + dy, r, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();
  }

  // 路旁猎猎唐军残旗（第 1、3 屏错峰）
  if (b === 1 || b === 3) {
    const fx = b === 1 ? 820 : 300;
    const wave = Math.sin(time * 7.2 + b) * 9;
    ctx.strokeStyle = '#332822';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(fx, GROUND_Y - 6);
    ctx.lineTo(fx - 12, GROUND_Y - 118);
    ctx.stroke();
    ctx.fillStyle = '#8b2b24';
    ctx.beginPath();
    ctx.moveTo(fx - 12, GROUND_Y - 115);
    ctx.quadraticCurveTo(fx + 18, GROUND_Y - 118 + wave, fx + 46, GROUND_Y - 102 - wave * 0.5);
    ctx.lineTo(fx + 36, GROUND_Y - 76 - wave * 0.5);
    ctx.quadraticCurveTo(fx + 10, GROUND_Y - 86 + wave * 0.5, fx - 10, GROUND_Y - 82);
    ctx.closePath();
    ctx.fill();
  }

  if (b === 0) {
    // 第 1 屏：潼关夯土烽火台（“潼关烽火”）
    ctx.save();
    ctx.fillStyle = '#4e3c34';
    ctx.strokeStyle = '#281e1a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(190, GROUND_Y - 12);
    ctx.lineTo(205, GROUND_Y - 156);
    ctx.lineTo(275, GROUND_Y - 156);
    ctx.lineTo(290, GROUND_Y - 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    for (let i = 0; i < 4; i++) {
      if (i === 2) continue;
      ctx.fillRect(202 + i * 20, GROUND_Y - 170, 13, 14);
      ctx.strokeRect(202 + i * 20, GROUND_Y - 170, 13, 14);
    }
    if (p > 0.25) {
      const fg = ctx.createRadialGradient(240, GROUND_Y - 168, 4, 240, GROUND_Y - 168, 74);
      fg.addColorStop(0, `rgba(255, 162, 62, ${0.72 * p})`);
      fg.addColorStop(0.55, `rgba(204, 62, 28, ${0.32 * p})`);
      fg.addColorStop(1, 'rgba(204, 62, 28, 0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(240, GROUND_Y - 168, 74, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  } else if (b === 2) {
    // 第 3 屏：曾经繁华的西市酒楼，如今窗棂漆黑、酒旗残破垂落
    drawRuinedTangPavilion(ctx, 675, GROUND_Y - 12, {
      w: 230, h: 130, tiers: 1, glow: Math.max(0.04, (1 - p) * 0.32), brokenBanner: true,
    });
  } else if (b === 4) {
    // 第 5 屏：与盛唐同一座大明宫，如今华灯熄灭、苍凉沉寂！
    drawRuinedTangPavilion(ctx, 1085, GROUND_Y - 18, {
      w: 310, h: 175, tiers: 2, glow: Math.max(0.03, (1 - p) * 0.28), plaque: '大明宫',
    });
  } else if (b === 5) {
    // 第 6 屏：荒城残垣与最后一道断墙
    drawRuinedTangPavilion(ctx, 560, GROUND_Y - 14, {
      w: 260, h: 118, tiers: 1, glow: Math.max(0.02, (1 - p) * 0.2), brokenBanner: true, plaque: '荒城',
    });
  }
}

function drawRuinedTangPavilion(ctx, cx, baseY, { w, h, tiers, glow, plaque, brokenBanner }) {
  ctx.save();
  ctx.translate(cx, baseY);
  // 台基
  ctx.fillStyle = '#5c544d';
  ctx.fillRect(-w / 2 - 12, -14, w + 24, 14);
  const bodyH = tiers === 2 ? h * 0.68 : h * 0.72;
  // 暗淡朱红木柱与漆黑窗格
  ctx.fillStyle = '#4c2420';
  ctx.fillRect(-w / 2 + 12, -14 - bodyH, w - 24, bodyH);
  ctx.strokeStyle = '#2a1c18';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(-w / 2 + 12, -14 - bodyH, w - 24, bodyH);

  const cols = tiers === 2 ? 5 : 4;
  const cellW = (w - 36) / cols;
  for (let i = 0; i < cols; i++) {
    const wx = -w / 2 + 18 + i * cellW + 4;
    const wy = -14 - bodyH + 14;
    const ww = cellW - 8;
    const wh = bodyH - 22;
    ctx.fillStyle = glow > 0.14
      ? `rgba(210, 128, 56, ${0.42 + glow * 0.45})`
      : '#231b19';
    ctx.fillRect(wx, wy, ww, wh);
    ctx.strokeStyle = '#382520';
    ctx.strokeRect(wx, wy, ww, wh);
  }

  // 歇山顶飞檐（冷灰暗瓦）
  const drawRoof = (ry, rw, rh) => {
    ctx.fillStyle = '#3d3634';
    ctx.strokeStyle = '#1e1918';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-rw / 2 - 20, ry);
    ctx.quadraticCurveTo(-rw * 0.25, ry - rh * 0.35, -rw * 0.28, ry - rh);
    ctx.lineTo(rw * 0.28, ry - rh);
    ctx.quadraticCurveTo(rw * 0.25, ry - rh * 0.35, rw / 2 + 20, ry);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  };
  drawRoof(-14 - bodyH + 4, w + 26, 36);
  if (tiers === 2) {
    drawRoof(-14 - bodyH - 32, w * 0.78, 38);
  }

  if (plaque) {
    ctx.fillStyle = '#2a221d';
    ctx.fillRect(-32, -14 - bodyH + 2, 64, 18);
    ctx.fillStyle = '#9c8b72';
    ctx.font = '600 11px "Songti SC", serif';
    ctx.textAlign = 'center';
    ctx.fillText(plaque, 0, -14 - bodyH + 15);
  }

  if (brokenBanner) {
    ctx.strokeStyle = '#3a2c24';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-w / 2 + 10, -40);
    ctx.lineTo(-w / 2 - 18, -118);
    ctx.stroke();
    ctx.fillStyle = '#524c48';
    ctx.beginPath();
    ctx.moveTo(-w / 2 - 18, -116);
    ctx.lineTo(-w / 2 + 12, -108);
    ctx.lineTo(-w / 2 + 2, -92);
    ctx.lineTo(-w / 2 - 8, -98);
    ctx.lineTo(-w / 2 - 14, -84);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

export function drawAnLushanCastTile(ctx, time, groundY, kit) {
  const b = kit?.block || 0;

  if (b === 0) {
    // 第 1 屏：诗圣杜甫（褪色青灰唐袍、微驼拄杖仰望残月，脚边散落诗稿）
    drawDuFuFigure(ctx, 195, groundY - 12, time);
    return;
  }
  if (b === 1) {
    // 第 2 屏：流离百姓一家（戴竹斗笠背行囊的老者 + 紧随身旁的孩童）
    const refugeeShift = Math.sin(time * 0.6) * 8;
    drawRefugeeFamily(ctx, 475 + refugeeShift, groundY - 12, time);
    return;
  }
  if (b === 2) {
    // 第 3 屏：死守潼关的唐军伤兵（染尘明光铠 + 残破飞扬红披风 + 拄陌刀屹立不退）
    drawTangGuard(ctx, 770, groundY - 12, time);
    return;
  }
  if (b === 3) {
    // 第 4 屏：南逃仓皇回望的文士
    drawFleeingScholar(ctx, 1025, groundY - 12, time);
    return;
  }
  if (b === 4) {
    // 第 5 屏：拄杖伛偻的老妪与流浪孤童
    drawElderlyWoman(ctx, 520, groundY - 12, time);
    return;
  }
  // 第 6 屏：长卷尽头 · 最后一位眺望残月的孤影
  drawLastLonelyFigure(ctx, 640, groundY - 12, time);
}

// 拄杖老妪（灰褐粗布袄裙、伛偻而行）
function drawElderlyWoman(ctx, x, y, time) {
  const sway = Math.sin(time * 1.6) * 2;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(18, 14, 12, 0.32)';
  ctx.beginPath();
  ctx.ellipse(0, 2, 24, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // 伛偻袄裙
  ctx.fillStyle = '#5c5048';
  ctx.strokeStyle = '#2c2420';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-13, -80);
  ctx.quadraticCurveTo(-16, -40, -15, -4);
  ctx.lineTo(13, -4);
  ctx.quadraticCurveTo(14, -42, 10, -80);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // 包袱
  ctx.fillStyle = '#4c3c30';
  ctx.beginPath();
  ctx.ellipse(-14, -56, 9, 12, 0.2, 0, Math.PI * 2);
  ctx.fill();
  // 拄杖
  ctx.strokeStyle = '#4c3a28';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(16, 0);
  ctx.lineTo(11, -64);
  ctx.stroke();
  drawHead(ctx, -2, -92 + sway * 0.3, { skin: '#d9b896', hair: '#cfc9c0', hat: 'scarf' });
  ctx.restore();
}

// 长卷尽头孤影（背向远望荒城残月）
function drawLastLonelyFigure(ctx, x, y, time) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(18, 14, 12, 0.4)';
  ctx.beginPath();
  ctx.ellipse(0, 2, 30, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  const fl = Math.sin(time * 4.5) * 3;
  // 迎风长袍背影
  ctx.fillStyle = '#3a3436';
  ctx.strokeStyle = '#1c181a';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-14, -92);
  ctx.lineTo(-18, -4);
  ctx.lineTo(16, -4);
  ctx.lineTo(12, -92);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // 被风掀起的袍摆
  ctx.beginPath();
  ctx.moveTo(12, -86);
  ctx.quadraticCurveTo(30, -66 + fl, 34, -30 + fl);
  ctx.lineTo(20, -30);
  ctx.closePath();
  ctx.fill();
  // 背影发髻
  ctx.fillStyle = '#241f22';
  ctx.beginPath();
  ctx.arc(0, -102, 9.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#241f22';
  ctx.beginPath();
  ctx.arc(0, -114, 4.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawDuFuFigure(ctx, x, y, time) {
  const sway = Math.sin(time * 2.4) * 3.5;
  ctx.save();
  ctx.translate(x, y);
  // 地面影
  ctx.fillStyle = 'rgba(18, 14, 12, 0.34)';
  ctx.beginPath();
  ctx.ellipse(0, 2, 26, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  // 脚畔散落诗稿纸页
  ctx.fillStyle = '#e8dcc2';
  ctx.strokeStyle = '#6c5c48';
  ctx.lineWidth = 1;
  [[-24, -1, 0.2], [18, 2, -0.15], [27, -2, 0.3]].forEach(([px, py, rot]) => {
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(rot);
    ctx.fillRect(-7, -4, 14, 9);
    ctx.strokeRect(-7, -4, 14, 9);
    ctx.restore();
  });

  // 褪色青灰广袖长袍（微驼沉郁）
  ctx.fillStyle = '#48585e';
  ctx.strokeStyle = '#24292c';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-14, -92);
  ctx.quadraticCurveTo(-24 + sway * 0.5, -52, -26 + sway, -4);
  ctx.lineTo(18, -4);
  ctx.quadraticCurveTo(18, -54, 12, -92);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 飘动广袖与枯瘦拄竹杖的手
  ctx.fillStyle = '#5c6e74';
  ctx.beginPath();
  ctx.moveTo(-4, -86);
  ctx.quadraticCurveTo(-22, -76 + sway * 0.4, -28, -56 + sway * 0.6);
  ctx.lineTo(-10, -54);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = '#5c4632';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(22, 0);
  ctx.lineTo(14, -76);
  ctx.stroke();

  // 腰带
  ctx.fillStyle = '#2d2826';
  ctx.fillRect(-15, -62, 30, 5);

  // 侧颜仰望冷月
  drawHead(ctx, 2, -104, {
    skin: '#e9cbb0',
    hair: '#2d292a',
    hat: 'scholar',
    hatColor: '#363232',
    beard: 'short',
    lookUp: 0.9,
  });
  ctx.restore();
}

function drawRefugeeFamily(ctx, x, y, time) {
  const step = Math.sin(time * 2.8) * 2.5;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(18, 14, 12, 0.32)';
  ctx.beginPath();
  ctx.ellipse(0, 2, 30, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  // 背着行囊包袱的流离长者
  ctx.fillStyle = '#755b44';
  ctx.strokeStyle = '#38291d';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(-18, -72, 14, 18, -0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#6c5a4c';
  ctx.beginPath();
  ctx.moveTo(-12, -78);
  ctx.quadraticCurveTo(-18, -42, -16 + step, -4);
  ctx.lineTo(10, -4);
  ctx.quadraticCurveTo(12, -44, 8, -78);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 拄木棍
  ctx.strokeStyle = '#4a3625';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(18, 0);
  ctx.lineTo(12, -64);
  ctx.stroke();

  drawHead(ctx, 0, -90, { skin: '#e2be9e', hat: 'bamboo', beard: 'short' });

  // 身旁牵着衣角的流离孩童
  ctx.fillStyle = '#7c483c';
  ctx.beginPath();
  ctx.moveTo(22, -48);
  ctx.lineTo(16, -4);
  ctx.lineTo(36, -4);
  ctx.lineTo(34, -48);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  drawHead(ctx, 28, -58, { skin: '#ebd0b4', hat: 'topknot', scale: 0.78 });
  ctx.restore();
}

function drawTangGuard(ctx, x, y, time) {
  const fl = Math.sin(time * 6.5) * 6;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(18, 14, 12, 0.38)';
  ctx.beginPath();
  ctx.ellipse(0, 2, 28, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  // 残破猎猎唐军战旗插在身旁
  ctx.strokeStyle = '#34241c';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(22, 2);
  ctx.lineTo(30, -148);
  ctx.stroke();
  ctx.fillStyle = '#8b2b24';
  ctx.beginPath();
  ctx.moveTo(30, -145);
  ctx.quadraticCurveTo(54, -148 + fl, 72, -132 - fl * 0.5);
  ctx.lineTo(58, -118 - fl * 0.4);
  ctx.lineTo(66, -104 - fl * 0.3);
  ctx.quadraticCurveTo(44, -110 + fl * 0.4, 28, -108);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f2d99a';
  ctx.font = '700 13px "Songti SC", serif';
  ctx.fillText('唐', 37, -124 + fl * 0.3);

  // 飘扬暗红战袍披风
  ctx.fillStyle = '#7c2822';
  ctx.strokeStyle = '#341512';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-6, -94);
  ctx.quadraticCurveTo(-34, -68 + fl * 0.5, -42, -16 + fl);
  ctx.lineTo(-14, -22);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 染尘明光铠甲胄
  ctx.fillStyle = '#5c4b42';
  ctx.strokeStyle = '#241c18';
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.moveTo(-14, -94);
  ctx.lineTo(-18, -6);
  ctx.lineTo(16, -6);
  ctx.lineTo(14, -94);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // 胸甲铜片光泽
  ctx.fillStyle = '#a48658';
  ctx.fillRect(-10, -86, 20, 22);
  ctx.strokeRect(-10, -86, 20, 22);

  // 双手拄长陌刀撑地不退
  ctx.strokeStyle = '#9c9288';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(-18, 0);
  ctx.lineTo(-10, -112);
  ctx.stroke();

  drawHead(ctx, 1, -106, { skin: '#deb896', hat: 'helmet', hatColor: '#564a44' });
  ctx.restore();
}

function drawFleeingScholar(ctx, x, y, time) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(18, 14, 12, 0.28)';
  ctx.beginPath();
  ctx.ellipse(0, 2, 22, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#474346';
  ctx.strokeStyle = '#242022';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-12, -84);
  ctx.lineTo(-16, -4);
  ctx.lineTo(14, -4);
  ctx.lineTo(10, -84);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // 回望包袱
  ctx.fillStyle = '#7c5d42';
  ctx.beginPath();
  ctx.ellipse(-14, -56, 9, 12, 0.2, 0, Math.PI * 2);
  ctx.fill();
  drawHead(ctx, -2, -96, { hat: 'futou', hatColor: '#302c2e', lookUp: 0.3 });
  void time;
  ctx.restore();
}

export function drawAnLushanRoad(ctx, scrollX) {
  const g = ctx.createLinearGradient(0, GROUND_Y - 8, 0, STAGE_H);
  g.addColorStop(0, '#5a5048');
  g.addColorStop(0.28, '#3f3732');
  g.addColorStop(1, '#211d1b');
  ctx.fillStyle = g;
  ctx.fillRect(0, GROUND_Y - 8, STAGE_W, STAGE_H - GROUND_Y + 8);

  // 荒草裂缝与枯叶覆盖的失修青石御道
  const off = ((scrollX % 160) + 160) % 160;
  ctx.strokeStyle = 'rgba(28, 22, 18, 0.45)';
  ctx.lineWidth = 1.5;
  for (let x = -off; x < STAGE_W + 160; x += 160) {
    ctx.beginPath();
    ctx.moveTo(x, GROUND_Y - 6);
    ctx.lineTo(x - 36, GROUND_Y + 34);
    ctx.stroke();
    // 枯草与落枫
    ctx.fillStyle = 'rgba(138, 66, 38, 0.55)';
    ctx.beginPath();
    ctx.ellipse(x + 42, GROUND_Y + 4, 10, 3, 0.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawAnLushanForeground(ctx, { time }) {
  const sw = Math.sin(time * 2.2) * 5;
  ctx.save();
  // 左右前景焦黑枯枝与残檐画框
  ctx.fillStyle = 'rgba(22, 16, 15, 0.84)';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(220, 0);
  ctx.quadraticCurveTo(130, 52, 62, 136);
  ctx.quadraticCurveTo(34, 210, 0, 280);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(STAGE_W, 0);
  ctx.lineTo(STAGE_W - 210, 0);
  ctx.quadraticCurveTo(STAGE_W - 110, 62, STAGE_W - 46, 165 + sw);
  ctx.lineTo(STAGE_W, 290);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// ============================================================================
// 二、第 25 站：1949 开国大典 · 天安门新纪元（红墙五拱门城楼 + 华表 + 红旗白鸽礼花）
// ============================================================================
export function drawKaiguoBackground(ctx, { time }) {
  // 金秋十月北京晴空，红金晨曦照亮东方
  drawSky(ctx, [
    [0, '#224e7c'],
    [0.44, '#6fa0c2'],
    [0.78, '#f0be82'],
    [1, '#fae0aa'],
  ], {
    time,
    celestial: {
      x: 245,
      y: 162,
      r: 52,
      color: '#ffe7a6',
      glow: 'rgba(255, 208, 112, 0.5)',
    },
  });
  drawClouds(ctx, 0, 114, 'rgba(255, 248, 236, 0.78)', 5, 1.1);

  // 远景北京西山层叠青黛剪影
  ctx.fillStyle = 'rgba(72, 98, 126, 0.34)';
  ctx.beginPath();
  ctx.moveTo(0, GROUND_Y);
  for (let x = 0; x <= STAGE_W; x += 20) {
    const y = GROUND_Y - 58 - Math.sin((x / STAGE_W) * Math.PI * 4 + 0.8) * 34;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(STAGE_W, GROUND_Y);
  ctx.closePath();
  ctx.fill();

  // 远景人民英雄纪念碑剪影与正阳门箭楼轮廓
  ctx.fillStyle = 'rgba(92, 108, 126, 0.28)';
  ctx.fillRect(220, GROUND_Y - 122, 26, 118);
  ctx.beginPath();
  ctx.moveTo(214, GROUND_Y - 122);
  ctx.lineTo(233, GROUND_Y - 138);
  ctx.lineTo(252, GROUND_Y - 122);
  ctx.closePath();
  ctx.fill();
}

export function drawKaiguoMidTile(ctx, { time, block = 0 }) {
  const b = block;
  const wv = Math.sin(time * 6.5) * 4;

  // 观礼红墙与迎风长杆红旗（各屏错峰分布）
  const redWalls = [[0, 0], [2, 0], [5, 0]];
  for (const [wb] of redWalls) {
    if (wb !== b) continue;
    ctx.fillStyle = '#9e261d';
    ctx.fillRect(0, GROUND_Y - 76, 360, 70);
    ctx.fillStyle = '#d99e32';
    ctx.fillRect(0, GROUND_Y - 82, 360, 8);
  }
  const flagPoles = [[0, 240], [1, 550], [2, 1140]];
  for (const [pb, rx] of flagPoles) {
    if (pb !== b) continue;
    const sway = Math.sin(time * 6.5 + pb) * 4;
    ctx.strokeStyle = '#ece2cf';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(rx, GROUND_Y - 4);
    ctx.lineTo(rx, GROUND_Y - 122);
    ctx.stroke();
    ctx.fillStyle = '#de2910';
    ctx.beginPath();
    ctx.moveTo(rx, GROUND_Y - 121);
    ctx.quadraticCurveTo(rx + 18, GROUND_Y - 124 + sway, rx + 32, GROUND_Y - 116 - sway);
    ctx.lineTo(rx + 30, GROUND_Y - 96 - sway);
    ctx.lineTo(rx, GROUND_Y - 99);
    ctx.closePath();
    ctx.fill();
  }

  // 苍松翠柏（各屏错峰）
  const pines = [[0, 88], [1, 488], [2, 1245], [3, 380], [5, 1000]];
  for (const [pb, tx] of pines) {
    if (pb !== b) continue;
    ctx.save();
    ctx.fillStyle = '#2d4e3c';
    ctx.strokeStyle = '#1b3024';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(tx, GROUND_Y - 72, 34, 0, Math.PI * 2);
    ctx.arc(tx - 22, GROUND_Y - 56, 24, 0, Math.PI * 2);
    ctx.arc(tx + 22, GROUND_Y - 56, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#5a3a26';
    ctx.fillRect(tx - 4, GROUND_Y - 40, 8, 34);
    ctx.restore();
  }

  if (b === 4) {
    // 第 5 屏：工业级精细天安门城楼（五座拱形城门洞 + 金水桥汉白玉栏杆 + 重檐黄琉璃瓦 + 八盏大红宫灯）
    const cx = 885;
    const baseY = GROUND_Y - 10;
    ctx.save();
    ctx.translate(cx, baseY);

    const wallW = 438;
    const wallH = 102;
    ctx.fillStyle = '#a4261d';
    ctx.strokeStyle = '#5a1410';
    ctx.lineWidth = 2;
    ctx.fillRect(-wallW / 2, -wallH, wallW, wallH);
    ctx.strokeRect(-wallW / 2, -wallH, wallW, wallH);

    ctx.fillStyle = '#f2eadc';
    ctx.fillRect(-wallW / 2 - 4, -wallH - 6, wallW + 8, 7);
    ctx.fillStyle = '#d99e32';
    ctx.fillRect(-wallW / 2 - 2, -wallH, wallW + 4, 3);

    const arches = [
      [-138, 28, 48], [-78, 28, 48], [0, 38, 60], [78, 28, 48], [138, 28, 48],
    ];
    arches.forEach(([ax, aw, ah]) => {
      ctx.fillStyle = '#2d1412';
      ctx.beginPath();
      ctx.moveTo(ax - aw / 2, 0);
      ctx.lineTo(ax - aw / 2, -ah + aw / 2);
      ctx.arc(ax, -ah + aw / 2, aw / 2, Math.PI, 0);
      ctx.lineTo(ax + aw / 2, 0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#eadfca';
      ctx.lineWidth = 2;
      ctx.stroke();
    });

    const podiumGlow = ctx.createRadialGradient(0, -wallH - 22, 6, 0, -wallH - 22, 76);
    podiumGlow.addColorStop(0, 'rgba(255, 224, 134, 0.48)');
    podiumGlow.addColorStop(1, 'rgba(255, 224, 134, 0)');
    ctx.fillStyle = podiumGlow;
    ctx.beginPath();
    ctx.arc(0, -wallH - 22, 76, 0, Math.PI * 2);
    ctx.fill();

    const hallW = 316;
    const hallH = 62;
    const hallY = -wallH - 6 - hallH;
    ctx.fillStyle = '#92221a';
    ctx.fillRect(-hallW / 2, hallY, hallW, hallH);
    ctx.fillStyle = '#2c6864';
    ctx.fillRect(-hallW / 2, hallY, hallW, 12);
    ctx.fillStyle = '#e6be5c';
    ctx.fillRect(-hallW / 2, hallY + 11, hallW, 3);

    for (let i = -4; i <= 4; i++) {
      ctx.fillStyle = '#b42c22';
      ctx.fillRect(i * 34 - 3, hallY + 12, 6, hallH - 12);
    }

    for (let i = -3; i <= 3; i += 2) {
      ctx.fillStyle = '#de2910';
      ctx.strokeStyle = '#f2cc64';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(i * 34 + 17, hallY + 26, 6.5, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    const drawGoldRoof = (ry, rw, rh) => {
      const rg = ctx.createLinearGradient(0, ry - rh, 0, ry);
      rg.addColorStop(0, '#f4cb5a');
      rg.addColorStop(0.55, '#d99b2a');
      rg.addColorStop(1, '#946214');
      ctx.fillStyle = rg;
      ctx.strokeStyle = '#5c3c0e';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-rw / 2 - 22, ry);
      ctx.quadraticCurveTo(-rw * 0.28, ry - rh * 0.35, -rw * 0.3, ry - rh);
      ctx.lineTo(rw * 0.3, ry - rh);
      ctx.quadraticCurveTo(rw * 0.28, ry - rh * 0.35, rw / 2 + 22, ry);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    };
    drawGoldRoof(hallY + 6, hallW + 34, 34);
    ctx.fillStyle = '#8e221a';
    ctx.fillRect(-hallW * 0.38, hallY - 40, hallW * 0.76, 18);
    drawGoldRoof(hallY - 38, hallW * 0.84, 38);

    [-244, 244].forEach((hx) => {
      ctx.fillStyle = '#f3ece0';
      ctx.strokeStyle = '#8b8274';
      ctx.lineWidth = 1.4;
      ctx.fillRect(hx - 12, -10, 24, 10);
      ctx.strokeRect(hx - 12, -10, 24, 10);
      ctx.fillRect(hx - 6, -98, 12, 88);
      ctx.strokeRect(hx - 6, -98, 12, 88);
      ctx.fillRect(hx - 18, -82, 36, 5);
      ctx.strokeRect(hx - 18, -82, 36, 5);
      ctx.beginPath();
      ctx.arc(hx, -104, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    });

    ctx.restore();
  } else if (b === 3) {
    // 第 4 屏：金水桥汉白玉栏杆远景
    ctx.fillStyle = '#f3ece0';
    ctx.strokeStyle = '#8b8274';
    ctx.lineWidth = 1.3;
    for (let i = 0; i < 6; i++) {
      const bx = 500 + i * 44;
      ctx.fillRect(bx - 3, GROUND_Y - 26, 6, 20);
      ctx.fillRect(bx - 22, GROUND_Y - 18, 44, 4);
    }
    ctx.strokeRect(478, GROUND_Y - 28, 310, 22);
  }
  void wv;
}

export function drawKaiguoCastTile(ctx, time, groundY, kit) {
  const b = kit?.block || 0;

  if (b === 0) {
    // 第 1 屏：三十万工农兵游行群众方阵（高举红旗与标语横幅）
    drawParadeGroup(ctx, 175, groundY - 12, time);
    return;
  }
  if (b === 1) {
    // 第 2 屏：系红领巾的少先队员（白衬衫蓝裤、高举双手放飞和平鸽）
    drawPioneers(ctx, 418, groundY - 12, time);
    return;
  }
  if (b === 2) {
    // 第 3 屏：广场红旗海洋与观礼群众
    drawParadeGroup(ctx, 1140, groundY - 12, time + 1.2, true);
    return;
  }
  if (b === 3) {
    // 第 4 屏：锣鼓队与秧歌队（金水桥前欢腾跳跃）
    drawDrumCorps(ctx, 520, groundY - 12, time);
    return;
  }
  if (b === 4) {
    // 第 5 屏：观礼代表小群像（天安门城楼前）
    drawParadeGroup(ctx, 660, groundY - 12, time + 2.4, true);
    return;
  }
  // 第 6 屏：长卷尽头 · 欢呼跳跃的孩子们
  drawCheeringKids(ctx, 620, groundY - 12, time);
}

// 锣鼓秧歌队（红绸飞舞、铜镲鼓点欢腾）
function drawDrumCorps(ctx, x, y, time) {
  const hop = Math.abs(Math.sin(time * 6)) * 6;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(30, 22, 18, 0.3)';
  ctx.beginPath();
  ctx.ellipse(0, 2, 40, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  // 中央大鼓（二人抬）
  ctx.fillStyle = '#8e221a';
  ctx.strokeStyle = '#3c140e';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, -22, 22, 20, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#e6c25c';
  ctx.fillRect(-22, -28, 44, 4);
  ctx.fillRect(-22, -16, 44, 4);
  ctx.strokeStyle = '#7c5c34';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-26, -6);
  ctx.lineTo(-34, -52);
  ctx.moveTo(26, -6);
  ctx.lineTo(34, -52);
  ctx.stroke();

  // 左右敲鼓与舞绸者
  [[-48, -0.9], [48, 0.9]].forEach(([px, dir], idx) => {
    ctx.save();
    ctx.translate(px, -hop * 0.5);
    ctx.rotate(dir * (0.4 + hop * 0.02));
    ctx.fillStyle = idx === 0 ? '#3c5870' : '#8c3b30';
    ctx.beginPath();
    ctx.moveTo(-10, -64);
    ctx.lineTo(-12, -4);
    ctx.lineTo(12, -4);
    ctx.lineTo(10, -64);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#2d241f';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    // 红绸挥舞
    ctx.fillStyle = '#de2910';
    ctx.beginPath();
    ctx.moveTo(10, -56);
    ctx.quadraticCurveTo(34, -60 + dir * hop * 0.8, 44, -34 + dir * hop);
    ctx.lineTo(32, -32);
    ctx.quadraticCurveTo(24, -46, 10, -48);
    ctx.closePath();
    ctx.fill();
    drawHead(ctx, 0, -76, { hat: 'liberation' });
    ctx.restore();
  });
  ctx.restore();
}

// 长卷尽头欢呼跳跃的孩子们（挥舞红领巾与花束）
function drawCheeringKids(ctx, x, y, time) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(30, 22, 18, 0.28)';
  ctx.beginPath();
  ctx.ellipse(0, 2, 34, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();
  [[-30, 0.4], [0, 0.8], [30, 0.6]].forEach(([px, ph], idx) => {
    const hop = Math.abs(Math.sin(time * 7 + ph)) * 7;
    ctx.save();
    ctx.translate(px, -hop);
    ctx.fillStyle = idx === 1 ? '#b83226' : idx === 0 ? '#2e4c72' : '#4c6c48';
    ctx.beginPath();
    ctx.moveTo(-8, -42);
    ctx.lineTo(-9, -4);
    ctx.lineTo(9, -4);
    ctx.lineTo(8, -42);
    ctx.closePath();
    ctx.fill();
    // 挥舞的花束/红领巾
    ctx.fillStyle = idx === 1 ? '#de2910' : '#f2c85c';
    ctx.beginPath();
    ctx.ellipse(14, -44, 7, 4, 0.5, 0, Math.PI * 2);
    ctx.fill();
    drawHead(ctx, 0, -54, { scale: 0.84, hair: '#241e1c' });
    ctx.restore();
  });
  ctx.restore();
}

function drawParadeGroup(ctx, x, y, time, compact = false) {
  const cheer = Math.abs(Math.sin(time * 3.8));
  ctx.save();
  ctx.translate(x, y);

  // 游行人群剪影层
  const people = compact
    ? [[-36, '#3e586e', 0.94], [-10, '#5c6e56', 1.0], [18, '#8a3a30', 0.96], [42, '#43586c', 0.9]]
    : [[-48, '#4a5c6c', 0.92], [-22, '#6c4c3c', 0.98], [4, '#3c5870', 1.04], [30, '#8c3b30', 0.96], [52, '#526854', 0.9]];

  people.forEach(([px, col, sc], idx) => {
    const hop = Math.abs(Math.sin(time * 4.2 + idx * 0.9)) * 5;
    ctx.save();
    ctx.translate(px, -hop);
    ctx.scale(sc, sc);
    // 身体（工装/军装/人民装）
    ctx.fillStyle = col;
    ctx.strokeStyle = '#2d241f';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-11, -72);
    ctx.lineTo(-13, -4);
    ctx.lineTo(13, -4);
    ctx.lineTo(11, -72);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // 挥舞小红旗的手臂
    const armAng = -0.8 - cheer * 0.25 + (idx % 2) * 0.2;
    ctx.save();
    ctx.translate(8, -64);
    ctx.rotate(armAng);
    ctx.strokeStyle = col;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(18, -10);
    ctx.stroke();
    ctx.strokeStyle = '#eadec8';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(18, -10);
    ctx.lineTo(18, -32);
    ctx.stroke();
    ctx.fillStyle = '#de2910';
    ctx.fillRect(18, -32, 16, 11);
    ctx.restore();

    drawHead(ctx, 0, -84, { hat: idx % 2 === 0 ? 'liberation' : 'none' });
    ctx.restore();
  });

  // 中央大幅红色横幅标语
  if (!compact) {
    const wv = Math.sin(time * 4.5) * 2;
    ctx.strokeStyle = '#e8dec8';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-46, -54);
    ctx.lineTo(-46, -132);
    ctx.moveTo(46, -54);
    ctx.lineTo(46, -132);
    ctx.stroke();
    ctx.fillStyle = '#de2910';
    ctx.strokeStyle = '#f4cf64';
    ctx.lineWidth = 1.6;
    ctx.fillRect(-52, -132 + wv, 104, 28);
    ctx.strokeRect(-52, -132 + wv, 104, 28);
    ctx.fillStyle = '#ffe58a';
    ctx.font = '700 13px "Songti SC", serif';
    ctx.textAlign = 'center';
    ctx.fillText('庆祝新中国成立', 0, -114 + wv);
  }
  ctx.restore();
}

function drawPioneers(ctx, x, y, time) {
  ctx.save();
  ctx.translate(x, y);
  const wave = Math.sin(time * 4.5) * 5;
  // 两名白衬衫蓝裤、佩戴鲜艳红领巾的少先队员
  [[-18, 0.94], [14, 1.02]].forEach(([px, sc], i) => {
    ctx.save();
    ctx.translate(px, 0);
    ctx.scale(sc, sc);
    // 蓝长裤 + 白衬衫
    ctx.fillStyle = '#2e4c72';
    ctx.fillRect(-9, -36, 8, 34);
    ctx.fillRect(1, -36, 8, 34);
    ctx.fillStyle = '#f6f2ea';
    ctx.strokeStyle = '#3c4c5c';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(-12, -70, 24, 36, 4);
    ctx.fill();
    ctx.stroke();
    // 鲜艳红领巾！
    ctx.fillStyle = '#e2261c';
    ctx.beginPath();
    ctx.moveTo(-8, -69);
    ctx.lineTo(8, -69);
    ctx.lineTo(0, -52);
    ctx.closePath();
    ctx.fill();
    // 高举放飞和平鸽的双臂
    ctx.strokeStyle = '#f6f2ea';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(8, -62);
    ctx.lineTo(20, -84 + wave * (i === 0 ? 1 : -0.8));
    ctx.stroke();
    drawHead(ctx, 0, -82, { hair: '#241e1c', scale: 0.88 });
    ctx.restore();
  });

  // 展翅腾飞的洁白和平鸽
  for (let d = 0; d < 3; d++) {
    const dx = 24 + d * 18 + Math.sin(time * 2.2 + d) * 6;
    const dy = -102 - d * 18 + Math.cos(time * 3.1 + d) * 5;
    const flap = Math.sin(time * 9 + d * 2) * 4;
    ctx.fillStyle = '#fffdf8';
    ctx.beginPath();
    ctx.ellipse(dx, dy, 7, 3.5, -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(dx - 2, dy);
    ctx.quadraticCurveTo(dx - 8, dy - 10 + flap, dx - 13, dy - 4 + flap);
    ctx.moveTo(dx + 2, dy);
    ctx.quadraticCurveTo(dx + 8, dy - 10 - flap, dx + 12, dy - 3 - flap);
    ctx.fill();
  }
  ctx.restore();
}

export function drawKaiguoRoad(ctx, scrollX) {
  // 庄严开阔的浅灰花岗岩天安门广场方砖
  const g = ctx.createLinearGradient(0, GROUND_Y - 10, 0, STAGE_H);
  g.addColorStop(0, '#c8beae');
  g.addColorStop(0.26, '#a59a8b');
  g.addColorStop(1, '#6c645a');
  ctx.fillStyle = g;
  ctx.fillRect(0, GROUND_Y - 10, STAGE_W, STAGE_H - GROUND_Y + 10);

  const off = ((scrollX % 120) + 120) % 120;
  ctx.strokeStyle = 'rgba(255, 248, 236, 0.22)';
  ctx.lineWidth = 1.2;
  for (let x = -off; x < STAGE_W + 120; x += 120) {
    ctx.beginPath();
    ctx.moveTo(x, GROUND_Y - 10);
    ctx.lineTo(x - 52, STAGE_H);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(60, 52, 46, 0.28)';
  for (let y = GROUND_Y + 14; y < STAGE_H; y += 26) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(STAGE_W, y);
    ctx.stroke();
  }
}

export function drawKaiguoDynamic(ctx, { param, time, scrollX = 0 }) {
  // 中央高耸汉白玉国旗杆（锚定广场北侧世界坐标 x=626，稳固矗立不随仓鼠移动）+ 随滑块实时升旗 + 54门礼炮绽放礼花！
  const poleX = 626 - scrollX;
  if (poleX < -180 || poleX > STAGE_W + 180) return;
  const poleH = 286;
  const baseY = GROUND_Y - 10;
  ctx.save();
  ctx.fillStyle = '#f2ece0';
  ctx.strokeStyle = '#867e72';
  ctx.lineWidth = 1.3;
  ctx.fillRect(poleX - 12, baseY - 14, 24, 14);
  ctx.strokeRect(poleX - 12, baseY - 14, 24, 14);
  // 汉白玉护栏
  ctx.strokeStyle = '#f2ece0';
  ctx.lineWidth = 2.4;
  ctx.strokeRect(poleX - 28, baseY - 22, 56, 22);

  ctx.strokeStyle = '#f8f4ea';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(poleX, baseY - 14);
  ctx.lineTo(poleX, baseY - poleH);
  ctx.stroke();
  ctx.fillStyle = '#f2c95c';
  ctx.beginPath();
  ctx.arc(poleX, baseY - poleH - 3, 5, 0, Math.PI * 2);
  ctx.fill();

  const raise = 0.14 + Math.max(0, Math.min(1, param)) * 0.82;
  const fy = baseY - raise * poleH + 4;
  const fw = 92;
  const fh = 60;
  const w1 = Math.sin(time * 5.2) * 4.5;
  const w2 = Math.cos(time * 5.2) * 3.5;

  ctx.fillStyle = '#de2910';
  ctx.beginPath();
  ctx.moveTo(poleX + 2, fy);
  ctx.quadraticCurveTo(poleX + fw * 0.5, fy - 4 + w1, poleX + fw, fy + w2);
  ctx.lineTo(poleX + fw, fy + fh + w2);
  ctx.quadraticCurveTo(poleX + fw * 0.5, fy + fh - 4 + w1, poleX + 2, fy + fh);
  ctx.closePath();
  ctx.fill();

  const drawStar = (cx, cy, r1, r2) => {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? r1 : r2;
      const a = -Math.PI / 2 + (Math.PI * i) / 5;
      const sx = cx + Math.cos(a) * r;
      const sy = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.closePath();
    ctx.fill();
  };
  ctx.fillStyle = '#ffde00';
  drawStar(poleX + 22, fy + 18, 9.5, 3.8);
  [[38, 10], [45, 17], [45, 26], [38, 32]].forEach(([sx, sy]) => drawStar(poleX + sx, fy + sy, 3.2, 1.3));

  // 满天红金礼花
  if (param > 0.5) {
    ctx.lineWidth = 2;
    for (let k = 0; k < 3; k++) {
      const phase = (time * 0.72 + k * 1.45) % 2.2;
      if (phase < 1.25) {
        const cx = 270 + k * 340;
        const cy = 104 + (k % 2) * 44;
        const rad = phase * 86;
        const alpha = Math.max(0, (1.25 - phase) * 0.68);
        for (let j = 0; j < 14; j++) {
          const a = (Math.PI * 2 * j) / 14;
          ctx.strokeStyle = j % 2 === 0 ? `rgba(255, 223, 120, ${alpha})` : `rgba(255, 107, 74, ${alpha})`;
          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(a) * rad * 0.35, cy + Math.sin(a) * rad * 0.35);
          ctx.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
          ctx.stroke();
        }
      }
    }
  }
  ctx.restore();
}

export function drawKaiguoForeground(ctx, { time }) {
  const sw = Math.sin(time * 3.2) * 4;
  ctx.save();
  // 左右前景飘扬红绸与松枝边角画框
  ctx.fillStyle = 'rgba(186, 36, 26, 0.88)';
  ctx.beginPath();
  ctx.moveTo(0, STAGE_H);
  ctx.quadraticCurveTo(68, STAGE_H - 96 + sw, 0, STAGE_H - 168);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(STAGE_W, STAGE_H);
  ctx.quadraticCurveTo(STAGE_W - 76, STAGE_H - 104 - sw, STAGE_W, STAGE_H - 180);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// ============================================================================
// 三、第 08 站：三国 · 赤壁风云（丹霞赤壁摩崖 + 滚滚长江烈焰连舟 + 周瑜诸葛亮黄盖）
// ============================================================================
export function drawChibiBackground(ctx, { param, time }) {
  const fire = Math.max(0, Math.min(1, param));
  drawSky(ctx, [
    [0, '#1a1824'],
    [0.5, fire > 0.25 ? '#8c2f22' : '#3a3b4e'],
    [1, fire > 0.25 ? '#df7238' : '#6f6a72'],
  ], {
    time,
    stars: 32,
    starAlpha: 0.58,
    celestial: {
      x: 245,
      y: 132,
      r: 34,
      color: '#f4e6c8',
      glow: 'rgba(244, 212, 148, 0.3)',
    },
  });

  // 远景长江南岸群山与赤壁丹霞绝壁轮廓
  drawMountainRange(ctx, 0, {
    tileW: STAGE_W,
    baseY: GROUND_Y - 76,
    amp: 108,
    cycles: 2,
    phase: 8.4,
    colorTop: '#3c2828',
    colorBottom: '#21171a',
    mistColor: fire > 0.35 ? 'rgba(232, 110, 48, 0.28)' : 'rgba(130, 138, 152, 0.2)',
  });
}

export function drawChibiMidTile(ctx, { param, time, block = 0 }) {
  const fire = Math.max(0, Math.min(1, param));
  const b = block;

  // 滚滚长江江面（贯穿全卷！）
  const wg = ctx.createLinearGradient(0, GROUND_Y - 82, 0, GROUND_Y);
  wg.addColorStop(0, '#223244');
  wg.addColorStop(0.5, fire > 0.25 ? '#683124' : '#263848');
  wg.addColorStop(1, fire > 0.25 ? '#a84626' : '#1d2b38');
  ctx.fillStyle = wg;
  ctx.fillRect(-40, GROUND_Y - 82, STAGE_W + 80, 88);

  // 动态火光波浪倒影条（每块错峰）
  for (let i = 0; i < 16; i++) {
    const rx = ((i * 92 + time * 26 + b * 37) % (STAGE_W + 80)) - 40;
    const ry = GROUND_Y - 68 + (i % 4) * 14;
    ctx.fillStyle = fire > 0.3
      ? `rgba(255, 168, 76, ${0.18 + 0.34 * fire})`
      : 'rgba(218, 224, 232, 0.14)';
    ctx.fillRect(rx, ry, 28 + (i % 3) * 14, 2.2);
  }

  if (b === 0) {
    // 第 1 屏：曹军楼船首舰
    drawChibiWarship(ctx, 355, GROUND_Y - 58, { scale: 0.92, sails: 2, fire, time, banner: '曹' });
  } else if (b === 1) {
    // 第 2 屏：曹军连环大楼船（主焰最盛）
    drawChibiWarship(ctx, 645, GROUND_Y - 64, { scale: 1.14, sails: 3, fire: Math.min(1, fire * 1.25), time: time + 1.1, banner: '曹' });
  } else if (b === 2) {
    // 第 3 屏：东吴蒙冲火船突击
    drawChibiWarship(ctx, 1020, GROUND_Y - 54, { scale: 0.88, sails: 2, fire: Math.min(1, fire * 0.95), time: time + 2.3, banner: '吴', fireBoat: true });
  } else if (b === 3) {
    // 第 4 屏：拔地而起的赤壁丹霞绝壁与朱红“赤壁”摩崖大字！
    ctx.save();
    const cg = ctx.createLinearGradient(740, GROUND_Y - 250, 1220, GROUND_Y - 50);
    cg.addColorStop(0, fire > 0.3 ? '#6e2e20' : '#4a2c26');
    cg.addColorStop(0.55, fire > 0.3 ? '#9e3d24' : '#5e342a');
    cg.addColorStop(1, '#2c1816');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.moveTo(680, GROUND_Y - 68);
    ctx.lineTo(790, GROUND_Y - 224);
    ctx.lineTo(1065, GROUND_Y - 204);
    ctx.lineTo(STAGE_W + 40, GROUND_Y - 82);
    ctx.lineTo(STAGE_W + 40, GROUND_Y - 68);
    ctx.closePath();
    ctx.fill();
    if (fire > 0.2) {
      const fg = ctx.createRadialGradient(840, GROUND_Y - 150, 12, 840, GROUND_Y - 150, 165);
      fg.addColorStop(0, `rgba(255, 134, 52, ${0.42 * fire})`);
      fg.addColorStop(1, 'rgba(255, 92, 32, 0)');
      ctx.fillStyle = fg;
      ctx.fillRect(680, GROUND_Y - 250, 600, 190);
    }
    ctx.fillStyle = '#d83624';
    ctx.shadowColor = 'rgba(255, 118, 52, 0.55)';
    ctx.shadowBlur = 12 * fire;
    ctx.font = '700 46px "Songti SC", serif';
    ctx.fillText('赤 壁', 860, GROUND_Y - 134);
    ctx.shadowBlur = 0;
    ctx.restore();
  } else if (b === 4) {
    // 第 5 屏：江岸芦苇与战船残骸余烬
    drawYangtzeReeds(ctx, 320, GROUND_Y - 16, time, fire);
    drawYangtzeReeds(ctx, 980, GROUND_Y - 14, time + 1.4, fire);
    ctx.fillStyle = '#2e1c14';
    ctx.strokeStyle = '#140c08';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(620, GROUND_Y - 34);
    ctx.lineTo(660, GROUND_Y - 62);
    ctx.lineTo(760, GROUND_Y - 58);
    ctx.lineTo(740, GROUND_Y - 36);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    if (fire > 0.3) {
      ctx.fillStyle = `rgba(255, 168, 76, ${0.3 * fire})`;
      ctx.beginPath();
      ctx.ellipse(700, GROUND_Y - 48, 26, 8, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // 第 6 屏：长卷尽头 · 峭壁余脉与东吴楼船凯旋
    ctx.fillStyle = '#3a241f';
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y - 70);
    ctx.lineTo(120, GROUND_Y - 190);
    ctx.lineTo(320, GROUND_Y - 176);
    ctx.lineTo(380, GROUND_Y - 70);
    ctx.closePath();
    ctx.fill();
    drawChibiWarship(ctx, 780, GROUND_Y - 58, { scale: 0.9, sails: 2, fire: fire * 0.35, time: time + 0.6, banner: '吴' });
  }
}

// 江岸芦苇丛（随江风摇曳）
function drawYangtzeReeds(ctx, x, y, time, fire) {
  const sw = Math.sin(time * 3.4 + x) * 4;
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = fire > 0.3 ? '#6e4a26' : '#54402c';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  for (let i = 0; i < 7; i++) {
    const px = (i - 3) * 11;
    const ph = 56 - (i % 3) * 14;
    ctx.beginPath();
    ctx.moveTo(px, 0);
    ctx.quadraticCurveTo(px + 3 + sw * 0.4, -ph * 0.5, px + 7 + sw, -ph);
    ctx.stroke();
    ctx.fillStyle = '#9e7c4c';
    ctx.beginPath();
    ctx.ellipse(px + 7 + sw, -ph, 4, 9, 0.3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawChibiWarship(ctx, x, y, { scale, sails, fire, time, banner, fireBoat }) {
  const rock = Math.sin(time * 2.4) * 0.04;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rock);
  ctx.scale(scale, scale);

  // 船体
  ctx.fillStyle = '#3b251c';
  ctx.strokeStyle = '#1b110d';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-64, -8);
  ctx.lineTo(-42, 10);
  ctx.lineTo(44, 10);
  ctx.lineTo(66, -14);
  ctx.lineTo(44, -8);
  ctx.lineTo(-46, -8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 楼船重楼舱室
  ctx.fillStyle = '#4f3124';
  ctx.fillRect(-26, -26, 52, 18);
  ctx.strokeRect(-26, -26, 52, 18);

  // 桅杆与鼓满东南风的布帆
  for (let i = 0; i < sails; i++) {
    const mx = (i - (sails - 1) / 2) * 26;
    const mh = 82 + (i === 1 ? 18 : 0);
    ctx.strokeStyle = '#2d1c14';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(mx, -10);
    ctx.lineTo(mx, -mh);
    ctx.stroke();

    ctx.fillStyle = fire > 0.45 ? '#e69e66' : '#dfd0b4';
    ctx.beginPath();
    ctx.moveTo(mx, -mh + 8);
    ctx.quadraticCurveTo(mx - 22, -mh * 0.55, mx - 16, -26);
    ctx.lineTo(mx + 14, -26);
    ctx.quadraticCurveTo(mx + 8, -mh * 0.55, mx, -mh + 8);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#5c402c';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // 战旗
  ctx.fillStyle = banner === '吴' ? '#b83226' : '#3a4654';
  ctx.fillRect(-4, -108, 18, 12);
  ctx.fillStyle = '#f3d888';
  ctx.font = '700 9px serif';
  ctx.fillText(banner, 1, -99);

  // 冲天烈焰（随“借东风火势”动态摇曳！）
  if (fire > 0.22) {
    const fl = Math.sin(time * 11) * 5;
    for (let f = 0; f < (fireBoat ? 3 : 2); f++) {
      const fx = (f - 0.8) * 20;
      const fh = (24 + fire * 34) * (f === 1 ? 1.2 : 0.88);
      const fg = ctx.createRadialGradient(fx, -22 - fh * 0.35, 2, fx, -22 - fh * 0.4, fh * 0.9);
      fg.addColorStop(0, `rgba(255, 232, 134, ${0.95 * fire})`);
      fg.addColorStop(0.55, `rgba(236, 86, 32, ${0.72 * fire})`);
      fg.addColorStop(1, 'rgba(180, 32, 18, 0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.moveTo(fx - 14, -14);
      ctx.quadraticCurveTo(fx - 10, -14 - fh * 0.6, fx - 6 + fl * 0.4, -14 - fh);
      ctx.quadraticCurveTo(fx + 12, -14 - fh * 0.55, fx + 14, -14);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
}

export function drawChibiCastTile(ctx, time, groundY, kit) {
  const b = kit?.block || 0;

  if (b === 0) {
    // 第 1 屏：东吴大都督周瑜（白袍银甲 + 大红披风猎猎翻飞 + 按剑昂首望江面火海）
    drawZhouYu(ctx, 188, groundY - 12, time);
    return;
  }
  if (b === 1) {
    // 第 2 屏：诸葛亮（素白鹤氅 + 玄色纶巾 + 手执白羽扇镇定借东风）
    drawZhugeLiang(ctx, 455, groundY - 12, time);
    return;
  }
  if (b === 2) {
    // 第 3 屏：老将黄盖与火船水师（玄甲持火把与“吴”字战旗）
    drawHuangGai(ctx, 775, groundY - 12, time);
    return;
  }
  if (b === 3) {
    // 第 4 屏：赤壁摩崖下的东吴水师弩手
    drawChibiMarine(ctx, 420, groundY - 12, 'crossbow', time);
    return;
  }
  if (b === 4) {
    // 第 5 屏：奋力摇橹的东吴水军
    drawChibiMarine(ctx, 520, groundY - 12, 'oar', time);
    return;
  }
  // 第 6 屏：长卷尽头 · 伫立江岸眺望火海余烬的文人
  drawChibiMarine(ctx, 620, groundY - 12, 'gazer', time);
}

// 东吴水师群像（弩手/摇橹水军/眺望文人三种形态）
function drawChibiMarine(ctx, x, y, mode, time) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(14, 10, 10, 0.34)';
  ctx.beginPath();
  ctx.ellipse(0, 2, 24, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();

  if (mode === 'crossbow') {
    // 弩手：玄色皮甲 + 横端劲弩
    ctx.fillStyle = '#3c2c28';
    ctx.strokeStyle = '#1c1210';
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(-13, -86);
    ctx.lineTo(-16, -4);
    ctx.lineTo(16, -4);
    ctx.lineTo(13, -86);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#8c5c34';
    ctx.fillRect(-10, -78, 20, 18);
    // 劲弩
    ctx.strokeStyle = '#5c4634';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(8, -70);
    ctx.lineTo(34, -56);
    ctx.stroke();
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(24, -62);
    ctx.lineTo(38, -54);
    ctx.stroke();
    drawHead(ctx, 0, -98, { skin: '#d9b490', hat: 'topknot', hair: '#2a2320' });
  } else if (mode === 'oar') {
    // 摇橹水军：赤膊短褐 + 倾身推橹
    ctx.fillStyle = '#6e3c2c';
    ctx.strokeStyle = '#2c1814';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-13, -78);
    ctx.lineTo(-15, -4);
    ctx.lineTo(15, -4);
    ctx.lineTo(12, -78);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#5c4634';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(10, -64);
    ctx.lineTo(40, -20);
    ctx.stroke();
    ctx.fillStyle = '#8a6a44';
    ctx.beginPath();
    ctx.ellipse(44, -14, 10, 4, 0.6, 0, Math.PI * 2);
    ctx.fill();
    drawHead(ctx, 0, -90, { skin: '#e0b890', hat: 'none', hair: '#241e1c' });
  } else {
    // 眺望文人：素青直裰 + 背手而立
    const fl = Math.sin(time * 4.2) * 2.5;
    ctx.fillStyle = '#4c5650';
    ctx.strokeStyle = '#232a28';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-13, -88);
    ctx.lineTo(-16, -4);
    ctx.lineTo(16, -4);
    ctx.lineTo(13, -88);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(12, -80);
    ctx.quadraticCurveTo(28, -62 + fl, 30, -32 + fl);
    ctx.lineTo(18, -30);
    ctx.closePath();
    ctx.fill();
    drawHead(ctx, 0, -100, { skin: '#eac8aa', hat: 'scholar', hatColor: '#262428', beard: 'short' });
  }
  ctx.restore();
}

function drawZhouYu(ctx, x, y, time) {
  const fl = Math.sin(time * 5.8) * 6;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(14, 10, 10, 0.38)';
  ctx.beginPath();
  ctx.ellipse(0, 2, 26, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  // 猎猎大红帅袍披风
  ctx.fillStyle = '#b42c22';
  ctx.strokeStyle = '#421410';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-8, -94);
  ctx.quadraticCurveTo(-36, -64 + fl * 0.5, -44, -12 + fl);
  ctx.lineTo(-14, -18);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 白袍银甲战裙
  ctx.fillStyle = '#dfe4e6';
  ctx.strokeStyle = '#38464e';
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.moveTo(-14, -94);
  ctx.lineTo(-18, -4);
  ctx.lineTo(18, -4);
  ctx.lineTo(14, -94);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // 银甲护胸与红腰带
  ctx.fillStyle = '#b4c2c8';
  ctx.fillRect(-11, -88, 22, 26);
  ctx.strokeRect(-11, -88, 22, 26);
  ctx.fillStyle = '#b83226';
  ctx.fillRect(-14, -60, 28, 5);

  // 按剑雄姿
  ctx.strokeStyle = '#c8b896';
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(-14, -56);
  ctx.lineTo(24, -44);
  ctx.stroke();
  drawHead(ctx, 2, -106, { skin: '#f2d2b6', hat: 'topknot' });
  ctx.restore();
}

function drawZhugeLiang(ctx, x, y, time) {
  const fan = Math.sin(time * 3.2) * 0.22;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(14, 10, 10, 0.34)';
  ctx.beginPath();
  ctx.ellipse(0, 2, 24, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  // 素白鹤氅道袍（仙风道骨！）
  ctx.fillStyle = '#ece8dc';
  ctx.strokeStyle = '#3c464e';
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.moveTo(-14, -94);
  ctx.quadraticCurveTo(-24, -48, -22, -4);
  ctx.lineTo(20, -4);
  ctx.quadraticCurveTo(20, -50, 12, -94);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // 玄鹤纹领缘与青灰丝绦
  ctx.strokeStyle = '#2d343a';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-6, -92);
  ctx.lineTo(6, -62);
  ctx.stroke();
  ctx.fillStyle = '#3c4c5c';
  ctx.fillRect(-13, -58, 26, 5);

  // 轻摇白羽扇！
  ctx.save();
  ctx.translate(16, -68);
  ctx.rotate(fan);
  ctx.strokeStyle = '#7c5c3c';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(14, -8);
  ctx.stroke();
  ctx.fillStyle = '#fbf8f0';
  ctx.strokeStyle = '#9c9282';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.ellipse(18, -12, 11, 8, -0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  drawHead(ctx, 2, -106, { skin: '#f0d4ba', hat: 'scholar', hatColor: '#262428', beard: 'short' });
  ctx.restore();
}

function drawHuangGai(ctx, x, y, time) {
  const fl = Math.sin(time * 7.2) * 5;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(14, 10, 10, 0.36)';
  ctx.beginPath();
  ctx.ellipse(0, 2, 26, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  // 高大“吴”字东吴水师大旗
  ctx.strokeStyle = '#36241a';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(22, 2);
  ctx.lineTo(28, -144);
  ctx.stroke();
  ctx.fillStyle = '#b83226';
  ctx.beginPath();
  ctx.moveTo(28, -142);
  ctx.quadraticCurveTo(50, -144 + fl, 66, -134 - fl * 0.5);
  ctx.lineTo(64, -106 - fl * 0.5);
  ctx.quadraticCurveTo(46, -110 + fl * 0.3, 26, -108);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f8df96';
  ctx.font = '700 14px "Songti SC", serif';
  ctx.fillText('吴', 38, -120 + fl * 0.3);

  // 玄甲老将
  ctx.fillStyle = '#5c2e24';
  ctx.strokeStyle = '#261410';
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.moveTo(-14, -92);
  ctx.lineTo(-17, -4);
  ctx.lineTo(17, -4);
  ctx.lineTo(14, -92);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#c89844';
  ctx.fillRect(-10, -84, 20, 22);

  // 高举引火火把
  ctx.strokeStyle = '#5c3c24';
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(14, -70);
  ctx.lineTo(28, -94);
  ctx.stroke();
  const tg = ctx.createRadialGradient(28, -98, 2, 28, -98, 26);
  tg.addColorStop(0, 'rgba(255, 232, 134, 0.95)');
  tg.addColorStop(0.55, 'rgba(240, 102, 34, 0.55)');
  tg.addColorStop(1, 'rgba(240, 80, 20, 0)');
  ctx.fillStyle = tg;
  ctx.beginPath();
  ctx.arc(28, -98, 26, 0, Math.PI * 2);
  ctx.fill();

  drawHead(ctx, 1, -104, { skin: '#e0b896', hat: 'helmet', hatColor: '#483e3c', beard: 'long', hair: '#c8c4bc' });
  ctx.restore();
}

export function drawChibiRoad(ctx, scrollX) {
  // 江岸战船厚木栈道与江岸石阶
  const g = ctx.createLinearGradient(0, GROUND_Y - 10, 0, STAGE_H);
  g.addColorStop(0, '#5e4334');
  g.addColorStop(0.25, '#422e24');
  g.addColorStop(1, '#221712');
  ctx.fillStyle = g;
  ctx.fillRect(0, GROUND_Y - 10, STAGE_W, STAGE_H - GROUND_Y + 10);

  const off = ((scrollX % 96) + 96) % 96;
  ctx.strokeStyle = 'rgba(24, 14, 10, 0.45)';
  ctx.lineWidth = 1.6;
  for (let x = -off; x < STAGE_W + 96; x += 96) {
    ctx.beginPath();
    ctx.moveTo(x, GROUND_Y - 10);
    ctx.lineTo(x - 28, STAGE_H);
    ctx.stroke();
  }
}

export function drawChibiForeground(ctx, { time }) {
  const fl = Math.sin(time * 5.2) * 5;
  ctx.save();
  // 左右前景猎猎玄红战旗与江岸芦苇剪影画框
  ctx.fillStyle = 'rgba(20, 14, 14, 0.86)';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(185, 0);
  ctx.quadraticCurveTo(100, 62, 48, 175);
  ctx.lineTo(0, 260);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = 'rgba(136, 36, 26, 0.88)';
  ctx.beginPath();
  ctx.moveTo(STAGE_W, 0);
  ctx.quadraticCurveTo(STAGE_W - 92, 34 + fl, STAGE_W - 154, 78 + fl * 0.5);
  ctx.lineTo(STAGE_W - 122, 134 + fl * 0.4);
  ctx.lineTo(STAGE_W, 164);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}
