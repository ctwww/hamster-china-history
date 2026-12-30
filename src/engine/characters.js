// 工业级国风绘本历史人物与时代群像绘制引擎（《长安三万里》/《中国奇谭》4.5头身绘本比例，温暖手绘描边）
// 为全部 25 站提供高辨识度的代表性历史人物、时代市井/军旅群像与微动画表演

const INK = '#3c291e';

// 绘本人物公共底座：柔和投影 + 脚部 + 呼吸律动
function beginPerson(ctx, x, groundY, scale, time, phase = 0) {
  const breath = Math.sin(time * 2.4 + phase) * 1.4;
  ctx.save();
  ctx.translate(x, groundY);
  ctx.scale(scale, scale);
  // 柔和接触地影
  ctx.fillStyle = 'rgba(20, 14, 10, 0.28)';
  ctx.beginPath();
  ctx.ellipse(0, 2, 22, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.translate(0, breath * 0.45);
  return { breath };
}

// 精致手绘头部（脸型、发髻/帽冠、眉眼、胡须）
function drawHead(ctx, x, y, cfg) {
  const {
    skin = '#f4d3b8',
    hair = '#26201e',
    beard = null, // 'long' | 'short' | 'mustache' | null
    hat = null,   // 'futou' | 'dongpo' | 'crown' | 'helmet' | 'hu' | 'bamboo' | 'liberation' | 'scholar' | 'topknot' | 'opera' | 'none'
    hatColor = '#292425',
    tilt = 0,
  } = cfg;

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);

  // 脖颈
  ctx.fillStyle = '#dfb99c';
  ctx.fillRect(-4.5, 9, 9, 9);

  // 圆润绘本面庞
  ctx.fillStyle = skin;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.ellipse(0, 0, 14, 15.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // 腮红
  ctx.fillStyle = 'rgba(226, 134, 118, 0.25)';
  ctx.beginPath();
  ctx.ellipse(-7, 4, 3.6, 2.2, 0, 0, Math.PI * 2);
  ctx.ellipse(7, 4, 3.6, 2.2, 0, 0, Math.PI * 2);
  ctx.fill();

  // 眉眼（朝右微侧3/4面）
  ctx.strokeStyle = '#2d1e17';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-6, -3.5); ctx.quadraticCurveTo(-2.5, -5, 0.5, -3.2);
  ctx.moveTo(4, -3.2); ctx.quadraticCurveTo(7.5, -5, 10.5, -3.5);
  ctx.stroke();

  ctx.fillStyle = '#241812';
  ctx.beginPath();
  ctx.arc(-2.8, 0.5, 1.9, 0, Math.PI * 2);
  ctx.arc(6.8, 0.5, 1.9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(-2.2, -0.2, 0.65, 0, Math.PI * 2);
  ctx.arc(7.4, -0.2, 0.65, 0, Math.PI * 2);
  ctx.fill();

  // 小鼻与嘴
  ctx.strokeStyle = '#8b5e49';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(2.5, 1.5); ctx.lineTo(3.8, 4.5);
  ctx.stroke();

  // 胡须
  if (beard === 'long') {
    ctx.fillStyle = hair;
    ctx.beginPath();
    ctx.moveTo(-6, 9);
    ctx.quadraticCurveTo(2, 27, 9, 9);
    ctx.quadraticCurveTo(2, 13, -6, 9);
    ctx.fill();
    ctx.strokeStyle = 'rgba(220,210,198,0.6)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(-2, 12); ctx.lineTo(1, 21);
    ctx.moveTo(4, 12); ctx.lineTo(3, 21);
    ctx.stroke();
  } else if (beard === 'mustache') {
    ctx.strokeStyle = hair;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-4, 7.5); ctx.quadraticCurveTo(2, 5.5, 9, 8);
    ctx.stroke();
  } else {
    ctx.strokeStyle = '#9c5a4a';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(2, 6.2, 3.2, 0.2, Math.PI - 0.2);
    ctx.stroke();
  }

  // 冠帽 / 发髻
  if (hat === 'futou') {
    // 唐代黑色软脚幞头
    ctx.fillStyle = hatColor;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(0, -12, 14.5, 8.5, 0, Math.PI * 0.9, Math.PI * 2.1);
    ctx.lineTo(13, -6);
    ctx.lineTo(-13, -6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // 软脚飘带
    ctx.beginPath();
    ctx.moveTo(-12, -10);
    ctx.quadraticCurveTo(-24, -8, -28, -1);
    ctx.moveTo(-11, -8);
    ctx.quadraticCurveTo(-21, -4, -24, 4);
    ctx.lineWidth = 3;
    ctx.stroke();
  } else if (hat === 'scholar') {
    // 儒生/杜甫/李白唐宋巾帻
    ctx.fillStyle = hatColor;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(-12, -23, 24, 14, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#c8a664';
    ctx.fillRect(-3, -20, 6, 4);
  } else if (hat === 'crown') {
    // 帝王冕旒 / 翼善冠
    ctx.fillStyle = hatColor;
    ctx.strokeStyle = '#e6c064';
    ctx.lineWidth = 1.6;
    ctx.fillRect(-17, -23, 34, 5);
    ctx.strokeRect(-17, -23, 34, 5);
    ctx.fillStyle = '#262123';
    ctx.fillRect(-11, -18, 22, 10);
    for (let i = -12; i <= 12; i += 6) {
      ctx.strokeStyle = '#f2d074';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(i, -18); ctx.lineTo(i, -10);
      ctx.stroke();
    }
  } else if (hat === 'helmet') {
    // 古代武将兜鍪红缨盔
    ctx.fillStyle = '#5c6066';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, -5, 15.5, Math.PI, 0);
    ctx.lineTo(15, 2);
    ctx.lineTo(-15, 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // 红缨
    ctx.fillStyle = '#c93426';
    ctx.beginPath();
    ctx.moveTo(0, -21);
    ctx.quadraticCurveTo(-10, -28, -16, -18);
    ctx.quadraticCurveTo(-4, -22, 0, -21);
    ctx.fill();
  } else if (hat === 'hu') {
    // 盛唐西域胡商尖顶高帽
    ctx.fillStyle = '#2d5c78';
    ctx.strokeStyle = '#e5be64';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-15, -7);
    ctx.quadraticCurveTo(-8, -28, 2, -29);
    ctx.quadraticCurveTo(12, -26, 15, -7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (hat === 'bamboo') {
    // 斗笠
    ctx.fillStyle = '#d4aa62';
    ctx.strokeStyle = '#6c4d22';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-26, -6);
    ctx.quadraticCurveTo(0, -25, 26, -6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (hat === 'liberation') {
    // 1949 解放帽 / 人民帽
    ctx.fillStyle = '#5c734e';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(0, -11, 15, 7.5, 0, Math.PI, Math.PI * 2);
    ctx.lineTo(18, -7);
    ctx.lineTo(-14, -7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#de2910';
    ctx.beginPath();
    ctx.arc(5, -13, 3, 0, Math.PI * 2);
    ctx.fill();
  } else if (hat === 'opera') {
    // 京剧凤冠/靠旗头面
    ctx.fillStyle = '#262022';
    ctx.beginPath();
    ctx.arc(0, -9, 15, Math.PI, 0);
    ctx.fill();
    [-12, 0, 12].forEach((px, i) => {
      ctx.fillStyle = i === 1 ? '#e6382b' : '#f4d078';
      ctx.beginPath();
      ctx.arc(px, -22 - (i === 1 ? 4 : 0), 4.5, 0, Math.PI * 2);
      ctx.fill();
    });
  } else {
    // 古人发髻与鬓发
    ctx.fillStyle = hair;
    ctx.beginPath();
    ctx.arc(0, -8, 14.5, Math.PI * 0.92, Math.PI * 2.08);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(-2, -22, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#d4a64c';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-10, -22); ctx.lineTo(6, -22);
    ctx.stroke();
  }
  ctx.restore();
}

// 精致汉服/朝代长袍躯干
function drawRobeBody(ctx, opts) {
  const {
    color = '#3d5c6e',
    trim = '#e6c272',
    sash = '#b83b2c',
    cloak = null,
    pose = 'idle', // 'cup' | 'staff' | 'scroll' | 'sword' | 'spear' | 'lantern' | 'flag' | 'ribbon'
    time = 0,
    propColor = '#e6c064',
    propText = null,
  } = opts;

  const sway = Math.sin(time * 2.8) * 3.5;

  // 披风（武将/乱世旅人）
  if (cloak) {
    ctx.fillStyle = cloak;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-14, -54);
    ctx.quadraticCurveTo(-28 - sway, -28, -32 - sway, -4);
    ctx.lineTo(-4, -8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // 主长袍（带明暗渐变，立体不扁平）
  const rg = ctx.createLinearGradient(-20, -60, 22, 0);
  rg.addColorStop(0, color);
  rg.addColorStop(1, '#261e1a');
  ctx.fillStyle = rg;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-14, -56);
  ctx.lineTo(14, -56);
  ctx.quadraticCurveTo(22, -26, 20 + sway * 0.3, -2);
  ctx.lineTo(-22 + sway * 0.3, -2);
  ctx.quadraticCurveTo(-20, -28, -14, -56);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 交领右衽衣缘与腰带
  ctx.strokeStyle = trim;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-10, -55);
  ctx.lineTo(10, -34);
  ctx.moveTo(10, -55);
  ctx.lineTo(1, -46);
  ctx.stroke();

  ctx.fillStyle = sash;
  ctx.fillRect(-16, -34, 32, 6);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.2;
  ctx.strokeRect(-16, -34, 32, 6);

  // 手臂与标志性历史道具动画
  const armWave = Math.sin(time * 3.1) * 3;
  ctx.strokeStyle = color;
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(10, -50);
  ctx.lineTo(26, pose === 'cup' ? -64 + armWave : pose === 'flag' ? -68 + armWave : -42);
  ctx.stroke();

  // 手掌
  const hx = 27;
  const hy = pose === 'cup' ? -65 + armWave : pose === 'flag' ? -69 + armWave : -42;
  ctx.fillStyle = '#f4d3b8';
  ctx.beginPath();
  ctx.arc(hx, hy, 4.5, 0, Math.PI * 2);
  ctx.fill();

  // === 标志性历史道具 ===
  if (pose === 'cup') {
    // 李白举金樽酒杯邀明月！
    ctx.fillStyle = '#f2cc68';
    ctx.strokeStyle = '#6c4918';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(hx - 5, hy - 8);
    ctx.lineTo(hx + 7, hy - 8);
    ctx.quadraticCurveTo(hx + 4, hy + 2, hx + 1, hy + 2);
    ctx.quadraticCurveTo(hx - 2, hy + 2, hx - 5, hy - 8);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(hx + 1, hy + 2);
    ctx.lineTo(hx + 1, hy + 7);
    ctx.moveTo(hx - 4, hy + 7);
    ctx.lineTo(hx + 6, hy + 7);
    ctx.stroke();
  } else if (pose === 'staff') {
    // 杜甫执古木拐杖
    ctx.strokeStyle = '#5c3f28';
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.moveTo(hx + 2, hy - 12);
    ctx.lineTo(hx + 10, 2);
    ctx.stroke();
  } else if (pose === 'scroll') {
    // 展开竹简 / 书法卷轴 / 纸卷 / 测绘蓝图
    ctx.fillStyle = '#f5ecd8';
    ctx.strokeStyle = '#5c4226';
    ctx.lineWidth = 1.4;
    ctx.fillRect(hx - 4, hy - 14, 24, 18);
    ctx.strokeRect(hx - 4, hy - 14, 24, 18);
    ctx.fillStyle = '#7c4d2c';
    ctx.fillRect(hx - 6, hy - 16, 4, 22);
    ctx.fillRect(hx + 20, hy - 16, 4, 22);
  } else if (pose === 'lantern') {
    // 盛唐仕女手提花灯
    const lsw = Math.sin(time * 3.5) * 2.5;
    ctx.strokeStyle = '#5c3c22';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(hx, hy);
    ctx.lineTo(hx + 12, hy);
    ctx.lineTo(hx + 12 + lsw, hy + 12);
    ctx.stroke();
    const lg = ctx.createRadialGradient(hx + 12 + lsw, hy + 22, 2, hx + 12 + lsw, hy + 22, 28);
    lg.addColorStop(0, 'rgba(255, 224, 130, 0.72)');
    lg.addColorStop(1, 'rgba(235, 100, 35, 0)');
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.arc(hx + 12 + lsw, hy + 22, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#de442d';
    ctx.beginPath();
    ctx.ellipse(hx + 12 + lsw, hy + 22, 7.5, 9.5, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (pose === 'spear' || pose === 'flag') {
    // 金吾卫长戟 / 战旗 / 五四游行横幅
    ctx.strokeStyle = '#4e3422';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(hx + 2, 2);
    ctx.lineTo(hx + 6, -118);
    ctx.stroke();
    if (pose === 'spear') {
      ctx.fillStyle = '#cfd6da';
      ctx.beginPath();
      ctx.moveTo(hx + 6, -138);
      ctx.lineTo(hx + 12, -116);
      ctx.lineTo(hx, -116);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#c93426';
      ctx.beginPath();
      ctx.arc(hx + 6, -112, 4.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const fw = Math.sin(time * 6) * 5;
      ctx.fillStyle = propColor;
      ctx.beginPath();
      ctx.moveTo(hx + 6, -116);
      ctx.quadraticCurveTo(hx + 34, -120 + fw, hx + 56, -108 - fw);
      ctx.lineTo(hx + 52, -78 - fw);
      ctx.quadraticCurveTo(hx + 30, -86 + fw, hx + 6, -84);
      ctx.closePath();
      ctx.fill();
      if (propText) {
        ctx.fillStyle = '#fff8e8';
        ctx.font = '700 13px "Songti SC", serif';
        ctx.fillText(propText, hx + 12, -95);
      }
    }
  } else if (pose === 'ribbon') {
    // 盛唐胡旋舞姬/仕女飞天彩帛飘带
    ctx.strokeStyle = propColor;
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(-18, -48);
    ctx.bezierCurveTo(-36, -72 + armWave, -10, -86 - armWave, 22, -74 + armWave);
    ctx.quadraticCurveTo(42, -66, 48, -44 - armWave);
    ctx.stroke();
  }
}

// === 核心总绘制入口：根据人物预设 archetypes 在场景中生动演出 ===
export function drawHistoricalCast(ctx, castList, baseGroundY, time, mood = 'prosperous') {
  if (!Array.isArray(castList) || castList.length === 0) return;

  for (let i = 0; i < castList.length; i++) {
    const c = castList[i];
    const gy = c.y ?? baseGroundY;
    const sc = c.scale ?? 1.0;
    const ph = i * 1.37;

    if (c.type === 'parade-crowd') {
      drawParadeCrowd(ctx, c.x, gy, sc, time);
      continue;
    }
    if (c.type === 'camel-caravan') {
      drawSilkCaravan(ctx, c.x, gy, sc, time);
      continue;
    }
    if (c.type === 'tiananmen-proclaim') {
      drawTiananmenProclaimScene(ctx, c.x, gy, sc, time);
      continue;
    }
    if (c.type === 'young-pioneers') {
      drawYoungPioneers(ctx, c.x, gy, sc, time);
      continue;
    }
    if (c.type === 'terracotta-line') {
      drawTerracottaLine(ctx, c.x, gy, sc);
      continue;
    }

    beginPerson(ctx, c.x, gy, sc, time, ph);
    // 双足
    ctx.fillStyle = '#2d231e';
    ctx.beginPath();
    ctx.ellipse(-7, -2, 6, 3.5, 0, 0, Math.PI * 2);
    ctx.ellipse(8, -2, 6, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();

    const headY = c.hunch ? -73 : -79;
    drawRobeBody(ctx, { ...c, time });
    drawHead(ctx, 0, headY, { ...c, tilt: c.hunch ? 0.1 : Math.sin(time * 1.2 + ph) * 0.03 });

    // 人物雅致小名签（宣纸细金边，强化每一站的历史人物辨识度）
    if (c.badge) {
      ctx.save();
      ctx.translate(0, -118);
      ctx.font = '600 12px "Songti SC", "STSong", serif';
      const tw = ctx.measureText(c.badge).width;
      const bw = tw + 16;
      const bh = 21;
      ctx.fillStyle = mood === 'turbulent' ? 'rgba(28, 22, 19, 0.8)' : 'rgba(248, 240, 224, 0.9)';
      ctx.strokeStyle = mood === 'turbulent' ? 'rgba(220, 200, 170, 0.42)' : 'rgba(184, 140, 70, 0.6)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.roundRect(-bw / 2, -bh / 2, bw, bh, 999);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = mood === 'turbulent' ? '#f3e8d2' : '#3a2519';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(c.badge, 0, 0.5);
      ctx.restore();
    }

    ctx.restore();
  }
}

// 丝路商队（西汉张骞随行 / 盛唐西市胡商牵驼）
function drawSilkCaravan(ctx, x, gy, sc, time) {
  ctx.save();
  ctx.translate(x, gy);
  ctx.scale(sc, sc);
  const bob = Math.sin(time * 2.2) * 2;
  for (let i = 0; i < 2; i++) {
    const cx = i * 95;
    const cy = bob * (i === 0 ? 1 : -0.8);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = 'rgba(20,14,10,0.22)';
    ctx.beginPath();
    ctx.ellipse(0, 3, 30, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    // 骆驼体与双峰
    ctx.fillStyle = '#8b5e38';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(0, -34, 26, 13, 0, 0, Math.PI * 2);
    ctx.arc(-8, -46, 9, 0, Math.PI * 2);
    ctx.arc(8, -45, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // 丝绸驮包
    ctx.fillStyle = '#b83b2c';
    ctx.fillRect(-20, -46, 38, 11);
    ctx.fillStyle = '#e8be62';
    ctx.fillRect(-18, -42, 34, 3);
    // 四条腿动态迈步
    const step = Math.sin(time * 2.2 + i) * 4;
    ctx.strokeStyle = '#734c2c';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    [[-16, step], [-6, -step], [8, step], [17, -step]].forEach(([lx, dx]) => {
      ctx.beginPath();
      ctx.moveTo(lx, -24);
      ctx.lineTo(lx + dx, 0);
      ctx.stroke();
    });
    // 昂首骆驼头
    ctx.strokeStyle = '#8b5e38';
    ctx.lineWidth = 6.5;
    ctx.beginPath();
    ctx.moveTo(18, -36);
    ctx.quadraticCurveTo(32, -52, 36, -54);
    ctx.stroke();
    ctx.fillStyle = '#8b5e38';
    ctx.beginPath();
    ctx.arc(38, -55, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

// 秦兵马俑威严军阵剪影
function drawTerracottaLine(ctx, x, gy, sc) {
  ctx.save();
  ctx.translate(x, gy);
  ctx.scale(sc, sc);
  for (let i = 0; i < 4; i++) {
    const px = i * 38;
    ctx.fillStyle = '#6c5a4c';
    ctx.strokeStyle = '#362c24';
    ctx.lineWidth = 1.4;
    ctx.fillRect(px - 10, -52, 20, 44);
    ctx.strokeRect(px - 10, -52, 20, 44);
    ctx.beginPath();
    ctx.arc(px, -62, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // 秦铠甲片横线
    ctx.strokeStyle = '#9c866e';
    ctx.lineWidth = 1;
    for (let r = -44; r <= -18; r += 8) {
      ctx.beginPath();
      ctx.moveTo(px - 9, r); ctx.lineTo(px + 9, r);
      ctx.stroke();
    }
    // 长戈
    ctx.strokeStyle = '#4a3625';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(px + 12, 2); ctx.lineTo(px + 12, -98);
    ctx.stroke();
  }
  ctx.restore();
}

// 1949 开国大典广场红旗海洋与工农兵学游行欢呼方阵
function drawParadeCrowd(ctx, x, gy, sc, time) {
  ctx.save();
  ctx.translate(x, gy);
  ctx.scale(sc, sc);
  const colors = ['#3f5e78', '#5c734e', '#8a4838', '#475c70', '#6a5b4e'];
  for (let i = 0; i < 6; i++) {
    const px = i * 34;
    const hop = Math.abs(Math.sin(time * 4.2 + i * 0.8)) * 5;
    ctx.save();
    ctx.translate(px, -hop);
    // 身躯
    ctx.fillStyle = colors[i % colors.length];
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(-10, -40, 20, 34, 5);
    ctx.fill();
    ctx.stroke();
    // 欢呼高举双臂
    ctx.strokeStyle = colors[i % colors.length];
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-8, -34); ctx.lineTo(-16, -54);
    ctx.moveTo(8, -34); ctx.lineTo(16, -54);
    ctx.stroke();
    // 头部
    ctx.fillStyle = '#f2cfb0';
    ctx.beginPath();
    ctx.arc(0, -49, 9.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#262120';
    ctx.beginPath();
    ctx.arc(0, -52, 9.5, Math.PI, 0);
    ctx.fill();
    // 挥舞小红旗
    if (i % 2 === 0) {
      const w = Math.sin(time * 8 + i) * 4;
      ctx.strokeStyle = '#dfd0b4';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(16, -54); ctx.lineTo(18, -82);
      ctx.stroke();
      ctx.fillStyle = '#de2910';
      ctx.beginPath();
      ctx.moveTo(18, -81);
      ctx.quadraticCurveTo(30, -84 + w, 40, -76 - w);
      ctx.lineTo(38, -62 - w);
      ctx.lineTo(18, -65);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
  ctx.restore();
}

// 1949 戴红领巾少先队员放飞雪白和平鸽
function drawYoungPioneers(ctx, x, gy, sc, time) {
  ctx.save();
  ctx.translate(x, gy);
  ctx.scale(sc, sc);
  for (let i = 0; i < 2; i++) {
    const px = i * 44;
    const hop = Math.abs(Math.sin(time * 3.8 + i * 1.4)) * 4;
    ctx.save();
    ctx.translate(px, -hop);
    // 白衬衫 + 蓝裤 + 鲜艳红领巾！
    ctx.fillStyle = '#f5f0e6';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(-10, -34, 20, 20, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#355476';
    ctx.fillRect(-9, -14, 8, 13);
    ctx.fillRect(1, -14, 8, 13);
    // 红领巾
    ctx.fillStyle = '#de2910';
    ctx.beginPath();
    ctx.moveTo(-6, -34);
    ctx.lineTo(6, -34);
    ctx.lineTo(0, -21);
    ctx.closePath();
    ctx.fill();
    // 高举放鸽双臂
    ctx.strokeStyle = '#f5f0e6';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(-8, -30); ctx.lineTo(-17, -48);
    ctx.moveTo(8, -30); ctx.lineTo(17, -48);
    ctx.stroke();
    // 圆脸短发
    ctx.fillStyle = '#f6d6ba';
    ctx.beginPath();
    ctx.arc(0, -42, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#241e1c';
    ctx.beginPath();
    ctx.arc(0, -45, 8.8, Math.PI * 0.9, Math.PI * 2.1);
    ctx.fill();
    ctx.restore();
  }
  // 少先队员雅致名签
  ctx.save();
  ctx.translate(22, -74);
  ctx.font = '600 11px "Songti SC", serif';
  const tw = ctx.measureText('少先队员').width;
  ctx.fillStyle = 'rgba(248, 240, 224, 0.92)';
  ctx.strokeStyle = 'rgba(184, 140, 70, 0.65)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.roundRect(-(tw + 14) / 2, -10, tw + 14, 20, 999);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#3a2519';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('少先队员', 0, 0.5);
  ctx.restore();
  ctx.restore();
}

// 天安门城楼庄重宣告历史经典构图（城楼正中汉白玉栏杆前庄严挥手致意）
function drawTiananmenProclaimScene(ctx, x, gy, sc, time) {
  ctx.save();
  ctx.translate(x, gy);
  ctx.scale(sc, sc);
  const wave = Math.sin(time * 1.6) * 2.2;
  // 汉白玉观礼栏杆前景
  ctx.fillStyle = '#e8dfd0';
  ctx.strokeStyle = '#7c7264';
  ctx.lineWidth = 1.2;
  ctx.fillRect(-26, -6, 52, 6);
  ctx.strokeRect(-26, -6, 52, 6);

  // 庄重中山装伟人剪影（站立栏杆后，举手向广场致意）
  ctx.fillStyle = '#8b795e';
  ctx.strokeStyle = '#3b3025';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(-13, -38, 26, 34, 5);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = '#8b795e';
  ctx.lineWidth = 5.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(9, -33);
  ctx.lineTo(17 + wave, -52);
  ctx.stroke();
  ctx.fillStyle = '#e8c4a0';
  ctx.beginPath();
  ctx.arc(0, -47, 9.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#2d2825';
  ctx.beginPath();
  ctx.arc(0, -51, 9.6, Math.PI * 0.85, Math.PI * 2.15);
  ctx.fill();

  // 庄严金色小标
  ctx.translate(0, -76);
  ctx.font = '600 11px "Songti SC", serif';
  const tw = ctx.measureText('1949 宣告').width;
  ctx.fillStyle = 'rgba(184, 59, 44, 0.92)';
  ctx.beginPath();
  ctx.roundRect(-(tw + 14) / 2, -10, tw + 14, 20, 999);
  ctx.fill();
  ctx.fillStyle = '#fff8ec';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('1949 宣告', 0, 0.5);
  ctx.restore();
}
