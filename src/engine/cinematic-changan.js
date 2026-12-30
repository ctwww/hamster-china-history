// 《盛唐长安 · 上元十二时辰》垂直切片电影分镜与《长安三万里》风格人物演出引擎
// 设计原则：低机位对角线纵深构图、真实方向性双光源（右上方清冷月华 + 暖橙宫灯）、前景挑檐框架遮挡、无教学名签的真表演角色

import { STAGE_W, STAGE_H, GROUND_Y } from './viewport.js';
import { getPaperTexture } from './painter.js';

// 辅助：带真实瓦垄与雕花翘角的盛唐木构酒楼 / 坊门（多层水彩明暗渐变，告别扁平色块）
function drawTangBuilding(ctx, x, baseY, cfg) {
  const {
    w = 240,
    h = 150,
    floors = 2,
    roofCol = '#5a5658',
    roofLit = '#8c7a6e',
    wallCol = '#7a2c24',
    glow = 0.85,
    signText = null,
    isArchway = false,
  } = cfg;

  ctx.save();
  ctx.translate(x, baseY);
  const ink = '#291e18';

  // 1. 汉白玉须弥座 + 望柱
  const baseH = Math.max(12, h * 0.14);
  const sg = ctx.createLinearGradient(0, -baseH, 0, 0);
  sg.addColorStop(0, '#c8bfb2');
  sg.addColorStop(1, '#847a6e');
  ctx.fillStyle = sg;
  ctx.fillRect(-w * 0.52, -baseH, w * 1.04, baseH);
  ctx.strokeStyle = ink;
  ctx.lineWidth = 1.4;
  ctx.strokeRect(-w * 0.52, -baseH, w * 1.04, baseH);

  // 2. 多层唐风楼阁主体（带透视纵深、木构红柱、暖光格栅雅座与窗内剪影）
  let curY = -baseH;
  for (let f = 0; f < floors; f++) {
    const shrink = 1 - f * 0.14;
    const fw = w * 0.84 * shrink;
    const fh = (h * 0.42) * (f === 0 ? 1.05 : 0.85);
    const fy = curY - fh;

    // 暗部墙体渐变
    const wg = ctx.createLinearGradient(-fw / 2, fy, fw / 2, curY);
    wg.addColorStop(0, '#441a16');
    wg.addColorStop(0.55, wallCol);
    wg.addColorStop(1, '#58211b');
    ctx.fillStyle = wg;
    ctx.fillRect(-fw / 2, fy, fw, fh);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.4;
    ctx.strokeRect(-fw / 2, fy, fw, fh);

    // 雕花格栅长窗与二楼凭栏仕女剪影
    const bays = f === 0 ? 5 : 4;
    const bayW = fw / bays;
    for (let b = 0; b < bays; b++) {
      const bx = -fw / 2 + b * bayW;
      // 朱红廊柱
      ctx.fillStyle = '#5e1a16';
      ctx.fillRect(bx - 2.6, fy, 5.2, fh);
      ctx.fillStyle = 'rgba(244, 184, 110, 0.24)';
      ctx.fillRect(bx + 2.4, fy + 4, 1.4, fh - 8);

      if (b < bays - 1) {
        const wx = bx + 9;
        const ww = bayW - 18;
        const wy = fy + fh * 0.16;
        const wh = fh * 0.62;
        const lit = glow * (0.78 + 0.22 * ((b + f) % 2));

        if (lit > 0.12) {
          const lg = ctx.createLinearGradient(wx, wy, wx, wy + wh);
          lg.addColorStop(0, `rgba(255, 224, 136, ${lit * 0.92})`);
          lg.addColorStop(0.65, `rgba(232, 140, 58, ${lit * 0.85})`);
          lg.addColorStop(1, `rgba(154, 62, 28, ${lit * 0.65})`);
          ctx.fillStyle = lg;
          ctx.fillRect(wx, wy, ww, wh);

          // 二楼观灯仕女柔美剪影
          if (f === 1 && (b === 1 || b === 2)) {
            ctx.fillStyle = 'rgba(72, 26, 20, 0.45)';
            ctx.beginPath();
            ctx.arc(wx + ww * 0.52, wy + wh * 0.42, 3.5, 0, Math.PI * 2);
            ctx.ellipse(wx + ww * 0.52, wy + wh * 0.75, 5.2, 6.5, 0, Math.PI, 0);
            ctx.fill();
          }
        } else {
          ctx.fillStyle = 'rgba(30, 18, 16, 0.75)';
          ctx.fillRect(wx, wy, ww, wh);
        }

        // 精细直棂木格
        ctx.strokeStyle = '#4e1f18';
        ctx.lineWidth = 1;
        ctx.strokeRect(wx, wy, ww, wh);
        ctx.beginPath();
        ctx.moveTo(wx + ww / 3, wy); ctx.lineTo(wx + ww / 3, wy + wh);
        ctx.moveTo(wx + (ww * 2) / 3, wy); ctx.lineTo(wx + (ww * 2) / 3, wy + wh);
        ctx.moveTo(wx, wy + wh * 0.5); ctx.lineTo(wx + ww, wy + wh * 0.5);
        ctx.stroke();
      }
    }

    // 栏杆走廊
    if (f === 1) {
      ctx.fillStyle = '#5c1f1a';
      ctx.fillRect(-fw * 0.54, curY - 9, fw * 1.08, 4.5);
      ctx.strokeStyle = '#d4a654';
      ctx.lineWidth = 1;
      for (let r = -fw * 0.5; r <= fw * 0.5; r += 16) {
        ctx.beginPath();
        ctx.moveTo(r, curY - 9);
        ctx.lineTo(r, curY - 1);
        ctx.stroke();
      }
    }

    // 飞檐筒瓦屋顶（右侧受月光冷调高光 + 檐下暖灯反光）
    const ew = w * 1.18 * shrink;
    const eh = h * (f === 0 ? 0.24 : 0.29);
    const ey = fy + 2;
    ctx.fillStyle = roofCol;
    ctx.beginPath();
    ctx.moveTo(-ew * 0.56, ey + 2);
    ctx.quadraticCurveTo(-ew * 0.34, ey - eh * 0.36, -ew * 0.25, ey - eh);
    ctx.lineTo(ew * 0.25, ey - eh);
    ctx.quadraticCurveTo(ew * 0.34, ey - eh * 0.36, ew * 0.56, ey + 2);
    ctx.quadraticCurveTo(0, ey - eh * 0.14, -ew * 0.56, ey + 2);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.3;
    ctx.stroke();

    // 月光斜照右侧瓦面高光
    const roofSheen = ctx.createLinearGradient(0, ey - eh, ew * 0.4, ey);
    roofSheen.addColorStop(0, roofLit);
    roofSheen.addColorStop(0.55, 'rgba(170, 175, 195, 0.08)');
    roofSheen.addColorStop(1, 'rgba(20, 22, 30, 0)');
    ctx.fillStyle = roofSheen;
    ctx.fill();

    // 细腻竖向瓦垄线
    ctx.strokeStyle = 'rgba(28, 22, 18, 0.34)';
    ctx.lineWidth = 0.9;
    for (let k = 1; k < 14; k++) {
      const u = k / 14 - 0.5;
      ctx.beginPath();
      ctx.moveTo(u * ew * 0.52, ey - eh + 1);
      ctx.quadraticCurveTo(u * ew * 0.68, ey - eh * 0.32, u * ew * 0.98, ey);
      ctx.stroke();
    }

    // 檐下挂角小红纱灯（随暖度微亮）
    if (glow > 0.2) {
      [-ew * 0.5, ew * 0.5].forEach((lx) => {
        const ly = ey + 13;
        const lg = ctx.createRadialGradient(lx, ly, 1, lx, ly, 26 * glow);
        lg.addColorStop(0, `rgba(255, 206, 110, ${0.65 * glow})`);
        lg.addColorStop(1, 'rgba(220, 75, 28, 0)');
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.arc(lx, ly, 26 * glow, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#d93e28';
        ctx.beginPath();
        ctx.ellipse(lx, ly, 4.5, 6.8, 0, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    curY = ey - eh;
  }

  // 酒楼/坊门高悬木匾（置于顶层檐下，绝不被人物遮挡！）
  if (signText) {
    const signY = curY + 26;
    ctx.fillStyle = '#2c1612';
    ctx.strokeStyle = '#e5bd64';
    ctx.lineWidth = 1.4;
    ctx.fillRect(-30, signY, 60, 21);
    ctx.strokeRect(-30, signY, 60, 21);
    ctx.fillStyle = '#f5da8c';
    ctx.font = '600 11.5px "Noto Serif SC", "Songti SC", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(signText, 0, signY + 11);
  }

  if (isArchway) {
    // 坊门拱洞透出街市深邃远景
    ctx.fillStyle = 'rgba(20, 14, 16, 0.72)';
    ctx.beginPath();
    ctx.arc(0, -24, 24, Math.PI, 0);
    ctx.lineTo(24, -baseH);
    ctx.lineTo(-24, -baseH);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

// === L0 & L1：盛唐长安夜空月华 + 终南远山 + 远方大明宫剪影 ===
export function drawChanganSkyAndFar(ctx, { param, time }) {
  const night = Math.max(0, Math.min(1, param));
  const lerp = (a, b) => Math.round(a + (b - a) * night);

  // 电影级大气散射夜空（顶部深靛蓝 → 中段蓝紫暮霭 → 地平盛唐万灯琥珀暖雾）
  const sky = ctx.createLinearGradient(0, 0, 0, GROUND_Y + 24);
  sky.addColorStop(0, `rgb(${lerp(52, 13)}, ${lerp(94, 18)}, ${lerp(144, 42)})`);
  sky.addColorStop(0.45, `rgb(${lerp(122, 28)}, ${lerp(154, 30)}, ${lerp(182, 58)})`);
  sky.addColorStop(0.76, `rgb(${lerp(224, 72)}, ${lerp(186, 44)}, ${lerp(136, 52)})`);
  sky.addColorStop(1, `rgb(${lerp(244, 118)}, ${lerp(214, 72)}, ${lerp(166, 56)})`);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);

  // 银河星点（夜晚清晰浮现）
  for (let i = 0; i < 80; i++) {
    const sx = ((i * 197 + 31) % 1240) + 20;
    const sy = ((i * 83 + 19) % 245) + 16;
    const tw = 0.35 + 0.65 * Math.sin(time * 1.9 + i * 2.1);
    ctx.fillStyle = `rgba(255, 248, 228, ${tw * night * 0.72})`;
    ctx.beginPath();
    ctx.arc(sx, sy, i % 5 === 0 ? 1.8 : 1.0, 0, Math.PI * 2);
    ctx.fill();
  }

  // 右上方清辉满月（含双层大气月晕）
  const mx = 905;
  const my = 138 + night * 16;
  const mr = 34;
  const halo = ctx.createRadialGradient(mx, my, mr * 0.4, mx, my, mr * 5.2);
  halo.addColorStop(0, `rgba(255, 244, 214, ${0.42 + night * 0.24})`);
  halo.addColorStop(0.32, `rgba(182, 206, 232, ${0.14 + night * 0.14})`);
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(mx, my, mr * 5.2, 0, Math.PI * 2);
  ctx.fill();

  if (night < 0.45) {
    // 白昼落日余晖
    const sy2 = 230 + night * 120;
    ctx.fillStyle = `rgba(255, 218, 142, ${1 - night * 1.9})`;
    ctx.beginPath();
    ctx.arc(210, sy2, 42, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#fff5da';
  ctx.beginPath();
  ctx.arc(mx, my, mr, 0, Math.PI * 2);
  ctx.fill();
  // 月面极淡阴影肌理
  ctx.fillStyle = 'rgba(196, 178, 148, 0.22)';
  ctx.beginPath();
  ctx.arc(mx - 8, my - 5, mr * 0.38, 0, Math.PI * 2);
  ctx.arc(mx + 10, my + 7, mr * 0.26, 0, Math.PI * 2);
  ctx.fill();

  // 轻薄云纱掠过月轮
  ctx.save();
  for (let i = 0; i < 5; i++) {
    const cx = ((i * 285 + 120 - time * (4 + i * 1.2)) % (STAGE_W + 360) + (STAGE_W + 360)) % (STAGE_W + 360) - 180;
    const cy = 96 + (i % 3) * 46;
    const cg = ctx.createLinearGradient(cx - 110, cy, cx + 110, cy);
    cg.addColorStop(0, 'rgba(195, 210, 232, 0)');
    cg.addColorStop(0.5, `rgba(${lerp(255, 165)}, ${lerp(244, 182)}, ${lerp(228, 214)}, ${0.22 - (i % 2) * 0.06})`);
    cg.addColorStop(1, 'rgba(195, 210, 232, 0)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 115, 14 + (i % 2) * 5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // L1 远景终南山脉（极低对比度蓝黛空气透视，托起整座长安）
  const mtGrad = ctx.createLinearGradient(0, GROUND_Y - 210, 0, GROUND_Y);
  mtGrad.addColorStop(0, `rgba(${lerp(72, 26)}, ${lerp(106, 34)}, ${lerp(122, 60)}, 0.85)`);
  mtGrad.addColorStop(1, `rgba(${lerp(178, 52)}, ${lerp(144, 42)}, ${lerp(116, 56)}, 0.95)`);
  ctx.fillStyle = mtGrad;
  ctx.beginPath();
  ctx.moveTo(0, GROUND_Y);
  for (let x = 0; x <= STAGE_W; x += 12) {
    const th = (x / STAGE_W) * Math.PI * 4;
    const h = 62 + Math.sin(th + 0.6) * 42 + Math.sin(th * 2.1 - 0.8) * 22 + Math.cos(th * 3.4) * 9;
    ctx.lineTo(x, GROUND_Y - 58 - h);
  }
  ctx.lineTo(STAGE_W, GROUND_Y);
  ctx.closePath();
  ctx.fill();

  // 终南山脚薄雾灯辉
  const mist = ctx.createLinearGradient(0, GROUND_Y - 125, 0, GROUND_Y - 10);
  mist.addColorStop(0, 'rgba(120, 84, 72, 0)');
  mist.addColorStop(1, `rgba(${lerp(235, 115)}, ${lerp(195, 74)}, ${lerp(148, 56)}, 0.36)`);
  ctx.fillStyle = mist;
  ctx.fillRect(0, GROUND_Y - 125, STAGE_W, 125);
}

// === L2：中景纵深盛唐朱雀大街无缝长卷（东市坊门 + 二层酒楼彩楼欢门 + 远景大明宫含元殿剪影） ===
export function drawChanganMidStreet(ctx, { param, time, block = 0 }) {
  const glow = Math.max(0.18, Math.min(1, param));
  const night = Math.max(0, Math.min(1, param));
  const sway = Math.sin(time * 1.1) * 0.35;
  const b = block;

  // 错落柔美高挂红灯笼串（每块一条长灯带，位置随块微移，绵延整条朱雀大街！）
  const cordY = GROUND_Y - 196 + (b % 2) * 6;
  ctx.strokeStyle = 'rgba(58, 36, 28, 0.42)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(0, cordY - 12);
  ctx.quadraticCurveTo(320, cordY + 28, 640, cordY - 8);
  ctx.quadraticCurveTo(960, cordY + 28, STAGE_W, cordY - 12);
  ctx.stroke();

  const lanterns = [75, 165, 295, 390, 535, 640, 795, 910, 1030, 1185];
  lanterns.forEach((lx, idx) => {
    const lxx = lx + ((b * 61) % 90);
    const drop = (idx % 3) * 8;
    const sw = Math.sin(time * 2.2 + idx * 1.1) * 2.5;
    const ly = cordY + Math.sin((lxx / STAGE_W) * Math.PI * 2) * 14 + 14 + drop;
    const r = idx % 2 === 0 ? 11 : 9;
    const halo = ctx.createRadialGradient(lxx + sw, ly, 2, lxx + sw, ly, 44 * glow);
    halo.addColorStop(0, `rgba(255, 204, 105, ${0.58 * glow})`);
    halo.addColorStop(0.55, `rgba(225, 86, 36, ${0.22 * glow})`);
    halo.addColorStop(1, 'rgba(220, 60, 24, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(lxx + sw, ly, 44 * glow, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = glow > 0.35 ? '#dc3e26' : '#963226';
    ctx.beginPath();
    ctx.ellipse(lxx + sw, ly, r * 0.85, r * 1.15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(110, 28, 18, 0.55)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.ellipse(lxx + sw, ly, r * 0.4, r * 1.1, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#f0c868';
    ctx.fillRect(lxx + sw - 5, ly - r * 1.15, 10, 2.5);
    ctx.fillRect(lxx + sw - 5, ly + r * 1.0, 10, 2.5);
  });

  if (b === 0) {
    // 第 1 屏「西市入口」：远景含元殿剪影 + 太白酒楼与迎风酒旗
    ctx.save();
    ctx.globalAlpha = 0.72;
    ctx.translate(640, GROUND_Y - 48);
    ctx.fillStyle = night > 0.5 ? '#262336' : '#6c6876';
    ctx.fillRect(-230, -34, 460, 34);
    ctx.fillStyle = night > 0.5 ? '#32283e' : '#7a5552';
    ctx.fillRect(-130, -82, 260, 48);
    const drawRoofSil = (y, w, h) => {
      ctx.beginPath();
      ctx.moveTo(-w * 0.56, y);
      ctx.quadraticCurveTo(-w * 0.34, y - h * 0.4, -w * 0.25, y - h);
      ctx.lineTo(w * 0.25, y - h);
      ctx.quadraticCurveTo(w * 0.34, y - h * 0.4, w * 0.56, y);
      ctx.closePath();
      ctx.fill();
    };
    drawRoofSil(-78, 310, 36);
    drawRoofSil(-114, 240, 44);
    drawRoofSil(-44, 120, 26);
    ctx.fillRect(-195, -44, 85, 28);
    ctx.fillRect(110, -44, 85, 28);
    if (glow > 0.25) {
      ctx.fillStyle = `rgba(255, 204, 112, ${glow * 0.55})`;
      for (let wx = -108; wx <= 104; wx += 18) {
        ctx.fillRect(wx, -72, 8, 16);
      }
    }
    ctx.restore();

    drawTangBuilding(ctx, 465, GROUND_Y - 14, {
      w: 186, h: 112, floors: 1, roofCol: '#4a4852', roofLit: 'rgba(190,192,212,0.24)',
      wallCol: '#783228', glow, signText: '太白酒楼',
    });
    drawTangBuilding(ctx, 195, GROUND_Y - 12, {
      w: 215, h: 138, floors: 2, roofCol: '#393e4c', roofLit: 'rgba(182,196,220,0.28)',
      wallCol: '#6a2620', glow, signText: '长安坊',
    });

    // 迎风飘扬的唐代酒旗（青布长旗）
    const fw = Math.sin(time * 3.8) * 7;
    ctx.strokeStyle = '#3c261a';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(390, GROUND_Y - 18); ctx.lineTo(422, GROUND_Y - 196);
    ctx.stroke();
    ctx.fillStyle = '#2d5775';
    ctx.beginPath();
    ctx.moveTo(422, GROUND_Y - 194);
    ctx.quadraticCurveTo(454, GROUND_Y - 196 + fw, 480, GROUND_Y - 184 - fw * 0.6);
    ctx.lineTo(474, GROUND_Y - 122 - fw * 0.6);
    ctx.quadraticCurveTo(448, GROUND_Y - 132 + fw * 0.5, 420, GROUND_Y - 128);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f3dfb6';
    ctx.font = '700 16px "Noto Serif SC", "Songti SC", serif';
    ctx.fillText('酒', 440, GROUND_Y - 154);

    drawSoftWillow(ctx, 88, GROUND_Y - 8, 1.1, sway, night);
  } else if (b === 1) {
    // 第 2 屏「西市主街」：长安西市牌坊 + 彩台广场
    drawTangBuilding(ctx, 745, GROUND_Y - 16, {
      w: 205, h: 154, floors: 2, roofCol: '#584242', roofLit: 'rgba(220,178,136,0.3)',
      wallCol: '#6c251f', glow, signText: '长安西市',
    });
    drawTangBuilding(ctx, 300, GROUND_Y - 14, {
      w: 180, h: 108, floors: 1, roofCol: '#4d4a54', roofLit: 'rgba(192,190,210,0.22)',
      wallCol: '#7a3026', glow, signText: '布帛行',
    });
    // 胡旋彩台底座
    ctx.fillStyle = '#5c2c22';
    ctx.strokeStyle = '#2c1612';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(700, GROUND_Y - 18, 120, 14, 4);
    ctx.fill();
    ctx.stroke();
  } else if (b === 2) {
    // 第 3 屏「西市深处」：波斯邸店 + 香料摊
    drawTangBuilding(ctx, 380, GROUND_Y - 14, {
      w: 208, h: 124, floors: 1, roofCol: '#3f4652', roofLit: 'rgba(186,198,224,0.26)',
      wallCol: '#71422c', glow, signText: '波斯邸',
    });
    drawMarketStall(ctx, 800, GROUND_Y - 12, glow, '香料');
    drawSoftWillow(ctx, 1090, GROUND_Y - 8, 1.05, -sway, night);
  } else if (b === 3) {
    // 第 4 屏「市井生活」：东市茶肆 + 坊墙 + 蹴鞠空地
    drawTangBuilding(ctx, 430, GROUND_Y - 14, {
      w: 190, h: 110, floors: 1, roofCol: '#4c4a50', roofLit: 'rgba(200,196,210,0.24)',
      wallCol: '#7a3226', glow, signText: '东市茶肆',
    });
    // 里坊坊墙
    ctx.fillStyle = '#8a6a4c';
    ctx.strokeStyle = '#4c3626';
    ctx.lineWidth = 2;
    ctx.fillRect(880, GROUND_Y - 92, 320, 84);
    ctx.strokeRect(880, GROUND_Y - 92, 320, 84);
    ctx.fillStyle = '#9e7c58';
    ctx.fillRect(880, GROUND_Y - 92, 320, 10);
    drawSoftWillow(ctx, 90, GROUND_Y - 8, 1.0, sway, night);
  } else if (b === 4) {
    // 第 5 屏「里坊民居」：朱门宅院 + 高墙大柳
    drawTangBuilding(ctx, 350, GROUND_Y - 12, {
      w: 240, h: 120, floors: 1, roofCol: '#43434e', roofLit: 'rgba(196,192,212,0.24)',
      wallCol: '#7c2e24', glow, signText: '里坊朱门',
    });
    drawMarketStall(ctx, 950, GROUND_Y - 12, glow, '花糕');
    drawSoftWillow(ctx, 1180, GROUND_Y - 8, 1.12, sway, night);
  } else {
    // 第 6 屏「宫城远望」：大明宫含元殿重檐宫阙 + 宫墙
    drawTangBuilding(ctx, 1085, GROUND_Y - 18, {
      w: 265, h: 176, floors: 2, roofCol: '#6c5232', roofLit: 'rgba(246,204,126,0.38)',
      wallCol: '#862e22', glow, signText: '大明宫阙',
    });
    drawTangBuilding(ctx, 520, GROUND_Y - 14, {
      w: 210, h: 132, floors: 2, roofCol: '#5c4a3a', roofLit: 'rgba(236,190,128,0.3)',
      wallCol: '#83301f', glow, signText: '丹凤门',
    });
    drawSoftWillow(ctx, 150, GROUND_Y - 8, 1.05, -sway, night);
  }
}

// 西市简版摊位（香料/花糕小摊，撑起市井烟火气）
function drawMarketStall(ctx, x, baseY, glow, label) {
  ctx.save();
  ctx.translate(x, baseY);
  // 摊棚布顶
  ctx.fillStyle = '#7c4a2e';
  ctx.strokeStyle = '#3c2416';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-42, -46);
  ctx.quadraticCurveTo(0, -56, 42, -46);
  ctx.lineTo(34, -36);
  ctx.quadraticCurveTo(0, -44, -34, -36);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // 摊架与货箱
  ctx.fillStyle = '#5e3a26';
  ctx.fillRect(-34, -36, 68, 30);
  ctx.strokeRect(-34, -36, 68, 30);
  ctx.fillStyle = '#8a6a3c';
  ctx.fillRect(-26, -32, 24, 12);
  ctx.fillRect(4, -32, 24, 12);
  // 幡旗小字
  ctx.fillStyle = glow > 0.4 ? '#ffdf9a' : '#f0d8ac';
  ctx.font = '600 12px "Noto Serif SC", "Songti SC", serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, 0, -50);
  ctx.restore();
}

// 手绘古籍绘本风垂柳（苍劲弯干、多层云团叶簇、柔美摇曳弧形柳丝，彻底告别绿椭圆！）
function drawSoftWillow(ctx, x, baseY, scale, sway, night) {
  ctx.save();
  ctx.translate(x, baseY);
  ctx.scale(scale, scale);

  // 苍劲弯曲柳树主干与双分叉
  ctx.strokeStyle = night > 0.5 ? '#261b16' : '#3e2d22';
  ctx.lineWidth = 8.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(-6, -42, 12, -74, 4, -138);
  ctx.stroke();
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.moveTo(4, -95);
  ctx.quadraticCurveTo(-18, -116, -28, -132);
  ctx.moveTo(5, -108);
  ctx.quadraticCurveTo(22, -126, 30, -142);
  ctx.stroke();

  // 多层云团状手绘柳叶冠（暗底 → 主绿 → 月光受光亮梢）
  const clusters = [
    [-26, -132, 24, 15],
    [2, -152, 32, 18],
    [28, -136, 25, 15],
    [-12, -138, 20, 14],
    [16, -144, 22, 13],
  ];
  clusters.forEach(([cx, cy, rx, ry], i) => {
    ctx.fillStyle = night > 0.5
      ? (i < 2 ? '#1b3330' : i < 4 ? '#274a44' : '#3a655c')
      : (i < 2 ? '#365c42' : i < 4 ? '#4e7d58' : '#73a46e');
    ctx.beginPath();
    ctx.ellipse(cx + sway * 4, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  });

  // 柔美弧线垂摆的细柳丝与点状柳叶
  for (let i = -4; i <= 4; i++) {
    const sx = i * 9 + sway * 4;
    const sy = -132 + Math.abs(i) * 3;
    const len = 62 + Math.abs(i % 3) * 16;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(42, 74, 62, 0.85)' : 'rgba(66, 104, 84, 0.78)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.bezierCurveTo(sx + sway * 8, sy + len * 0.35, sx + i * 3 + sway * 14, sy + len * 0.7, sx + i * 5 + sway * 18, sy + len);
    ctx.stroke();
  }
  ctx.restore();
}

// 确定性世界坐标伪随机哈希：确保青苔、暖土与石阶高光随 scrollX 严格 1.0x 同步滚动且零闪烁
function roadEdgeHash(cell, salt) {
  let n = Math.imul(cell ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(salt + 17, 0xc2b2ae35);
  n ^= n >>> 13;
  n = Math.imul(n, 0x5bd1e995);
  n ^= n >>> 15;
  return (n >>> 0) / 4294967296;
}

// === L3：盛唐朱雀大街三段式青石御道（街北有机接地过渡带 + 人行步道 + 前景主骑行御道 + 近景暗调 HUD 衔接带） ===
export function drawChanganRoad(ctx, scrollX, { param }) {
  const night = Math.max(0, Math.min(1, param));
  const lerp = (a, b) => Math.round(a + (b - a) * night);
  const stageW = STAGE_W;
  const stageH = STAGE_H;

  // ── 0. 街北沿顶部有机接地过渡带（y = 536..544）：柔和羽化衔接灌木树篱、院墙基座与青石步道，消除生硬横切线 ──
  const topFeather = ctx.createLinearGradient(0, 536, 0, 545);
  topFeather.addColorStop(0, `rgba(${lerp(96, 36)}, ${lerp(92, 34)}, ${lerp(74, 38)}, 0)`);
  topFeather.addColorStop(0.45, `rgba(${lerp(104, 40)}, ${lerp(98, 37)}, ${lerp(80, 41)}, ${0.46 + night * 0.08})`);
  topFeather.addColorStop(1, `rgba(${lerp(116, 44)}, ${lerp(106, 38)}, ${lerp(92, 45)}, 0.94)`);
  ctx.fillStyle = topFeather;
  ctx.fillRect(0, 536, stageW, 9);

  // ── 第一段：y = 542..555 街北沿青石路牙与人行步道（承托太白酒楼、西市牌坊、李白与胡旋舞姬） ──
  const walkGrad = ctx.createLinearGradient(0, 542, 0, 555);
  walkGrad.addColorStop(0, `rgb(${lerp(118, 44)}, ${lerp(108, 38)}, ${lerp(96, 46)})`);
  walkGrad.addColorStop(0.68, `rgb(${lerp(132, 52)}, ${lerp(120, 44)}, ${lerp(106, 52)})`);
  walkGrad.addColorStop(1, `rgb(${lerp(148, 60)}, ${lerp(134, 52)}, ${lerp(116, 60)})`);
  ctx.fillStyle = walkGrad;
  ctx.fillRect(0, 542, stageW, 13);

  // 青石街沿双层底影：上层承接树篱/建筑柔光暗角，下层贴边压实树篱根部消除贴纸悬浮感
  const curbUpperAo = ctx.createLinearGradient(0, 536, 0, 543);
  curbUpperAo.addColorStop(0, `rgba(18, 12, 16, ${(0.08 + night * 0.08).toFixed(3)})`);
  curbUpperAo.addColorStop(0.55, `rgba(18, 12, 16, ${(0.22 + night * 0.10).toFixed(3)})`);
  curbUpperAo.addColorStop(1, 'rgba(18, 12, 16, 0)');
  ctx.fillStyle = curbUpperAo;
  ctx.fillRect(0, 536, stageW, 7);

  const curbShadow = ctx.createLinearGradient(0, 541, 0, 551);
  curbShadow.addColorStop(0, `rgba(14, 10, 15, ${(0.36 + night * 0.14).toFixed(3)})`);
  curbShadow.addColorStop(0.48, `rgba(16, 11, 15, ${(0.18 + night * 0.08).toFixed(3)})`);
  curbShadow.addColorStop(1, 'rgba(14, 10, 15, 0)');
  ctx.fillStyle = curbShadow;
  ctx.fillRect(0, 541, stageW, 10);

  // 随 scrollX 严格 1.0x 滚动的细碎青苔暖土树池咬合带（y = 538..553）
  const mossStep = 38;
  const firstMossCell = Math.floor(scrollX / mossStep) - 1;
  const lastMossCell = Math.ceil((scrollX + stageW) / mossStep) + 1;
  ctx.save();
  for (let cell = firstMossCell; cell <= lastMossCell; cell++) {
    const baseX = cell * mossStep - scrollX;
    const h1 = roadEdgeHash(cell, 1);
    const h2 = roadEdgeHash(cell, 2);
    const h3 = roadEdgeHash(cell, 3);
    const h4 = roadEdgeHash(cell, 4);

    // 1) 温润暖土树池碎晕（让灌木根须自然落在泥土与青石板之间）
    const soilX = baseX + h1 * mossStep;
    const soilY = 541.5 + h2 * 4.5;
    const soilRx = 8 + h3 * 12;
    const soilRy = 2.4 + h4 * 2.6;
    ctx.fillStyle = `rgba(${lerp(136, 78)}, ${lerp(104, 54)}, ${lerp(66, 36)}, ${(0.24 + h2 * 0.16).toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(soilX, soilY, soilRx, soilRy, 0, 0, Math.PI * 2);
    ctx.fill();

    // 2) 细碎贴边青苔簇（白昼青翠苔绿、暮色沉润苔青）
    if (h3 > 0.22) {
      const mossX = baseX + h4 * mossStep;
      const mossY = 542.5 + h1 * 5.2;
      const mr = 2.6 + h2 * 3.8;
      ctx.fillStyle = `rgba(${lerp(76, 36)}, ${lerp(116, 62)}, ${lerp(58, 40)}, ${(0.30 + night * 0.10).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(mossX, mossY, mr * 1.45, mr * 0.52, 0, 0, Math.PI * 2);
      ctx.fill();
      if (h1 > 0.5) {
        ctx.fillStyle = `rgba(${lerp(110, 50)}, ${lerp(144, 78)}, ${lerp(72, 46)}, ${(0.24 + night * 0.06).toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(mossX + 3.2, mossY - 0.8, mr * 0.85, mr * 0.38, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 3) 极轻枝叶斑驳暗影与零星暖灯碎金反光点
    if (h2 > 0.68) {
      ctx.fillStyle = `rgba(255, 214, 138, ${(0.06 + night * 0.14).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(baseX + h1 * 30, 547 + h4 * 4, 4.5 + h3 * 5, 1.1, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  // 人行步道随 scroll 1.0x 滚动的细密青石板缝
  const walkStep = 64;
  const walkOff = -(((scrollX % walkStep) + walkStep) % walkStep);
  ctx.strokeStyle = `rgba(28, 22, 24, ${0.22 + night * 0.08})`;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = walkOff; x < stageW + walkStep; x += walkStep) {
    ctx.moveTo(x, 542);
    ctx.lineTo(x, 551);
  }
  ctx.stroke();

  // 街北沿凸起青石路牙（上缘微暖高光 + 下缘落入主车道的接触暗影，明确切分步道与主车道）
  const curbGrad = ctx.createLinearGradient(0, 550, 0, 555);
  curbGrad.addColorStop(0, `rgb(${lerp(178, 92)}, ${lerp(164, 78)}, ${lerp(142, 76)})`);
  curbGrad.addColorStop(0.55, `rgb(${lerp(136, 68)}, ${lerp(124, 58)}, ${lerp(110, 64)})`);
  curbGrad.addColorStop(1, `rgb(${lerp(72, 26)}, ${lerp(64, 22)}, ${lerp(60, 30)})`);
  ctx.fillStyle = curbGrad;
  ctx.fillRect(0, 550, stageW, 5);

  ctx.fillStyle = `rgba(255, 232, 186, ${0.14 + night * 0.08})`;
  ctx.fillRect(0, 550, stageW, 1.3);

  // 石阶与青石路牙咬合高光 + 参差石缝微暗缺口（随 scrollX 严格 1.0x 同步推进）
  const firstCurbIdx = Math.floor(scrollX / walkStep) - 1;
  const lastCurbIdx = Math.ceil((scrollX + stageW) / walkStep) + 1;
  ctx.save();
  for (let idx = firstCurbIdx; idx <= lastCurbIdx; idx++) {
    const sx = idx * walkStep - scrollX;
    const ch1 = roadEdgeHash(idx, 11);
    const ch2 = roadEdgeHash(idx, 17);
    const ch3 = roadEdgeHash(idx, 23);

    // 青石路牙石块倒角暖金咬合高光（呼应灯火与月华）
    const hlX = sx + 5 + ch1 * 12;
    const hlW = 24 + ch2 * 24;
    ctx.fillStyle = `rgba(255, 232, 184, ${(0.16 + night * 0.12 + ch3 * 0.06).toFixed(3)})`;
    ctx.fillRect(hlX, 549.6, hlW, 1.5);

    // 石阶与树篱交界处参差暗缝咬合（打破笔直机械横线）
    ctx.fillStyle = `rgba(18, 13, 18, ${(0.34 + night * 0.10).toFixed(3)})`;
    ctx.fillRect(sx - 1.2, 549.5, 2.4, 5.8);
    ctx.fillStyle = `rgba(${lerp(72, 34)}, ${lerp(106, 56)}, ${lerp(54, 38)}, ${(0.26 + ch2 * 0.14).toFixed(3)})`;
    ctx.fillRect(sx - 2.5, 546.5 + ch1 * 2.2, 5.2 + ch3 * 4, 2.8);
  }
  ctx.restore();

  // ── 第二段：y = 555..620 前景主骑行青石御道（更明亮温润，专门承托 y ≈ 570 仓鼠主角骑行车道） ──
  const roadGrad = ctx.createLinearGradient(0, 555, 0, 620);
  roadGrad.addColorStop(0, `rgb(${lerp(136, 62)}, ${lerp(124, 52)}, ${lerp(110, 56)})`);
  roadGrad.addColorStop(0.24, `rgb(${lerp(164, 82)}, ${lerp(150, 68)}, ${lerp(132, 68)})`);
  roadGrad.addColorStop(0.58, `rgb(${lerp(152, 74)}, ${lerp(138, 61)}, ${lerp(122, 64)})`);
  roadGrad.addColorStop(1, `rgb(${lerp(112, 44)}, ${lerp(100, 37)}, ${lerp(90, 44)})`);
  ctx.fillStyle = roadGrad;
  ctx.fillRect(0, 555, stageW, 65);

  // 路牙下沿落入主车道的柔和投影
  const curbDrop = ctx.createLinearGradient(0, 555, 0, 560);
  curbDrop.addColorStop(0, `rgba(12, 9, 16, ${0.42 + night * 0.14})`);
  curbDrop.addColorStop(1, 'rgba(12, 9, 16, 0)');
  ctx.fillStyle = curbDrop;
  ctx.fillRect(0, 555, stageW, 5);

  // 主车道中段柔和暖橙灯火漫反射光带（托起 y ≈ 570 仓鼠主角与前景自行车轮廓）
  const laneGlow = ctx.createLinearGradient(0, 557, 0, 616);
  laneGlow.addColorStop(0, 'rgba(255, 186, 98, 0)');
  laneGlow.addColorStop(0.38, `rgba(255, 194, 108, ${0.07 + night * 0.14})`);
  laneGlow.addColorStop(0.76, `rgba(240, 142, 66, ${0.05 + night * 0.10})`);
  laneGlow.addColorStop(1, 'rgba(220, 110, 44, 0)');
  ctx.fillStyle = laneGlow;
  ctx.fillRect(0, 557, stageW, 59);

  // 随 scroll 精准 1.0x 滚动的低机位透视青石板（工字错缝 + 灭点放射纵缝 + 近宽远窄横缝）
  const vpX = stageW * 0.5;
  const vpY = 400; // 低机位电影摄影机地平线灭点
  const slabStep = 104;
  const baseOff = -(((scrollX % slabStep) + slabStep) % slabStep);
  const laneRows = [555, 559, 565, 573, 584, 599, 620];

  ctx.save();
  for (let r = 0; r < laneRows.length - 1; r++) {
    const y0 = laneRows[r];
    const y1 = laneRows[r + 1];
    const k0 = (y0 - vpY) / (555 - vpY);
    const k1 = (y1 - vpY) / (555 - vpY);
    const stagger = (r % 2) * (slabStep * 0.5);
    const depthRatio = r / (laneRows.length - 1);
    const lineAlpha = 0.11 + depthRatio * 0.09 + night * 0.04;

    // 纵向放射青石砖缝（按 scrollX * 1.0 严格同步推进）
    ctx.strokeStyle = `rgba(26, 20, 24, ${lineAlpha.toFixed(3)})`;
    ctx.lineWidth = 1.05 + depthRatio * 0.45;
    ctx.beginPath();
    for (let bx = baseOff + stagger - slabStep; bx < stageW + slabStep * 1.5; bx += slabStep) {
      const x0 = vpX + (bx - vpX) * k0;
      const x1 = vpX + (bx - vpX) * k1;
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
    }
    ctx.stroke();

    // 青石倒角受光亮缘（体现青石板厚度与夜露反光）
    ctx.strokeStyle = `rgba(255, 228, 178, ${(0.045 + depthRatio * 0.045 + night * 0.035).toFixed(3)})`;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    for (let bx = baseOff + stagger - slabStep; bx < stageW + slabStep * 1.5; bx += slabStep) {
      const x0 = vpX + (bx - vpX) * k0 + 1.4;
      const x1 = vpX + (bx - vpX) * k1 + 1.6;
      ctx.moveTo(x0, y0 + 0.5);
      ctx.lineTo(x1, y1 - 0.5);
    }
    ctx.stroke();

    // 横向透视砖阶
    ctx.strokeStyle = `rgba(28, 22, 26, ${(lineAlpha * 0.88).toFixed(3)})`;
    ctx.lineWidth = 0.85 + depthRatio * 0.35;
    ctx.beginPath();
    ctx.moveTo(0, y1);
    ctx.lineTo(stageW, y1);
    ctx.stroke();
  }
  ctx.restore();

  // 夜市暖橙灯火在青石御道上的流动倒影光带与细碎光斑（随 scroll 精准 0.96x~1.0x 同步流动）
  if (night > 0.15) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 10; i++) {
      const span = stageW + 180;
      const bandY = 564 + (i % 4) * 11;
      const speedRatio = i % 2 === 0 ? 1.0 : 0.95;
      const rx = ((i * 163 - scrollX * speedRatio) % span + span) % span - 90;
      const pulse = 0.88 + 0.12 * Math.sin(i * 1.9 + scrollX * 0.012);
      const rxRad = 64 + (i % 3) * 18;
      const ryRad = 8 + (i % 3) * 2.5;
      const g = ctx.createRadialGradient(rx, bandY, 2, rx, bandY, rxRad);
      g.addColorStop(0, `rgba(255, 194, 102, ${(0.18 * night * pulse).toFixed(3)})`);
      g.addColorStop(0.5, `rgba(238, 126, 52, ${(0.09 * night * pulse).toFixed(3)})`);
      g.addColorStop(1, 'rgba(220, 92, 34, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(rx, bandY, rxRad, ryRad, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 主角骑行轨迹带（y ≈ 568..582）温润青石包浆微光，自然聚拢视线突出仓鼠主角
  const trackSheen = ctx.createLinearGradient(0, 564, 0, 588);
  trackSheen.addColorStop(0, 'rgba(255, 238, 198, 0)');
  trackSheen.addColorStop(0.5, `rgba(255, 232, 186, ${(0.08 + night * 0.06).toFixed(3)})`);
  trackSheen.addColorStop(1, 'rgba(255, 226, 172, 0)');
  ctx.fillStyle = trackSheen;
  ctx.fillRect(0, 564, stageW, 24);

  // ── 第三段：y = 620..720 近景暗调过渡带（自然衔接底部时间轴 HUD） ──
  const nearGrad = ctx.createLinearGradient(0, 620, 0, stageH);
  nearGrad.addColorStop(0, `rgb(${lerp(104, 42)}, ${lerp(94, 35)}, ${lerp(86, 42)})`);
  nearGrad.addColorStop(0.28, `rgb(${lerp(66, 24)}, ${lerp(58, 20)}, ${lerp(56, 28)})`);
  nearGrad.addColorStop(0.68, `rgb(${lerp(36, 15)}, ${lerp(32, 13)}, ${lerp(34, 21)})`);
  nearGrad.addColorStop(1, `rgb(${lerp(20, 10)}, ${lerp(18, 9)}, ${lerp(22, 15)})`);
  ctx.fillStyle = nearGrad;
  ctx.fillRect(0, 620, stageW, stageH - 620);

  // 近景极轻透视石板暗纹（向底部渐隐，保证 555..720 整体连贯无横切硬线）
  const nearSeamGrad = ctx.createLinearGradient(0, 620, 0, 672);
  nearSeamGrad.addColorStop(0, `rgba(26, 20, 24, ${(0.12 + night * 0.04).toFixed(3)})`);
  nearSeamGrad.addColorStop(1, 'rgba(26, 20, 24, 0)');
  ctx.strokeStyle = nearSeamGrad;
  ctx.lineWidth = 1.4;
  const kNear0 = (620 - vpY) / (555 - vpY);
  const kNear1 = (672 - vpY) / (555 - vpY);
  ctx.beginPath();
  for (let bx = baseOff - slabStep; bx < stageW + slabStep * 2; bx += slabStep) {
    ctx.moveTo(vpX + (bx - vpX) * kNear0, 620);
    ctx.lineTo(vpX + (bx - vpX) * kNear1, 672);
  }
  ctx.stroke();
}

// === L3：《长安三万里》6头身修长飘逸手绘人物长卷（按长卷块分布：西市入口→主街→深处→市井→里坊→宫城，逐屏不同！） ===
export function drawChanganCastTile(ctx, time, groundY, night, kit) {
  drawChanganCast(ctx, time, groundY, night, kit);
}
export function drawChanganForegroundFrame(ctx, { param, time }) {
  const night = Math.max(0, Math.min(1, param));
  ctx.save();
  // 左侧前景飞檐与低垂红灯笼（压低亮度形成剪影框架，不遮挡李白与阿仓）
  ctx.fillStyle = `rgb(${Math.round(28 - night * 12)}, ${Math.round(22 - night * 8)}, ${Math.round(24 - night * 4)})`;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(195, 0);
  ctx.quadraticCurveTo(105, 58, 0, 118);
  ctx.closePath();
  ctx.fill();

  // 左前景低垂大红灯笼
  const sw = Math.sin(time * 1.6) * 4;
  ctx.strokeStyle = '#1f1614';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(64, 48); ctx.lineTo(64 + sw, 128);
  ctx.stroke();
  const lg = ctx.createRadialGradient(64 + sw, 152, 4, 64 + sw, 152, 58);
  lg.addColorStop(0, `rgba(255, 198, 96, ${0.42 * Math.max(0.2, night)})`);
  lg.addColorStop(1, 'rgba(215, 72, 32, 0)');
  ctx.fillStyle = lg;
  ctx.beginPath();
  ctx.arc(64 + sw, 152, 58, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#b42e1e';
  ctx.beginPath();
  ctx.ellipse(64 + sw, 152, 14, 21, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e8b658';
  ctx.fillRect(54 + sw, 129, 20, 4);
  ctx.fillRect(54 + sw, 170, 20, 4);

  // 右侧前景微暗垂柳丝与飞檐剪影
  ctx.fillStyle = `rgb(${Math.round(26 - night * 10)}, ${Math.round(22 - night * 8)}, ${Math.round(24 - night * 4)})`;
  ctx.beginPath();
  ctx.moveTo(STAGE_W, 0);
  ctx.lineTo(STAGE_W - 155, 0);
  ctx.quadraticCurveTo(STAGE_W - 88, 48, STAGE_W, 102);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// === L4：《长安三万里》6头身人物与盛唐市井群像（逐块分布，绝不循环重复同一面孔！） ===
export function drawChanganCast(ctx, time, groundY, night, kit) {
  const b = kit?.block || 0;

  if (b === 0) {
    // 第 1 屏 · 西市入口：李白举杯邀明月（x=192, scale=1.18，长袖随风猎猎）
    drawLiBai(ctx, 192, groundY - 6, 1.18, time, night);
    return;
  }
  if (b === 1) {
    // 第 2 屏 · 西市主街：提灯仕女缓步 + 胡旋舞姬与琵琶乐师彩台献艺
    const ladyX = 570 - ((time * 13) % 240);
    drawTangLady(ctx, ladyX, groundY - 8, 0.94, time);
    drawPipaMusician(ctx, 672, groundY - 14, 0.86, time);
    drawHuXuanDancer(ctx, 765, groundY - 14, 1.02, time);
    return;
  }
  if (b === 2) {
    // 第 3 屏 · 西市深处：西域胡商牵丝路骆驼商队缓缓穿街 + 货郎挑担
    const caravanX = 1040 - ((time * 18) % 440);
    drawHuMerchantCaravan(ctx, caravanX, groundY - 8, 0.86, time);
    drawFolkMiniature(ctx, 450, groundY - 8, 'porter', time);
    return;
  }
  if (b === 3) {
    // 第 4 屏 · 市井生活：蹴鞠少年与卖花女
    drawFolkMiniature(ctx, 350, groundY - 6, 'cuju-kid', time);
    drawFolkMiniature(ctx, 780, groundY - 8, 'flower-seller', time);
    return;
  }
  if (b === 4) {
    // 第 5 屏 · 里坊民居：挑担货郎与抱卷文士
    drawFolkMiniature(ctx, 420, groundY - 8, 'porter', time + 2.1);
    drawFolkMiniature(ctx, 900, groundY - 6, 'book-scholar', time);
    return;
  }
  // 第 6 屏 · 宫城远望：金吾卫披明光铠守宫门 + 远处百官仪仗剪影
  drawJinwuGuard(ctx, 1058, groundY - 6, 1.02, time);
  drawFolkMiniature(ctx, 1150, groundY - 8, 'ritual-figure', time);
}

// 市井远景小人物剪影（3.5 头身微缩群像：货郎/蹴鞠少年/卖花女/抱卷文士/仪仗，撑满长卷烟火气）
function drawFolkMiniature(ctx, x, baseY, kind, time) {
  const sway = Math.sin(time * 3.1 + x * 0.05) * 1.4;
  ctx.save();
  ctx.translate(x, baseY);
  ctx.fillStyle = 'rgba(16, 12, 10, 0.3)';
  ctx.beginPath();
  ctx.ellipse(0, 2, 15, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();

  if (kind === 'porter') {
    // 挑担货郎
    ctx.strokeStyle = '#4a3626';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-18, -52);
    ctx.lineTo(18, -52);
    ctx.stroke();
    ctx.fillStyle = '#7c5a3a';
    ctx.beginPath();
    ctx.roundRect(-24, -60, 13, 12, 3);
    ctx.roundRect(12, -60, 13, 12, 3);
    ctx.fill();
    ctx.fillStyle = '#54645c';
    ctx.beginPath();
    ctx.moveTo(-8, -50);
    ctx.lineTo(-9, -4);
    ctx.lineTo(9, -4);
    ctx.lineTo(8, -50);
    ctx.closePath();
    ctx.fill();
  } else if (kind === 'cuju-kid') {
    // 蹴鞠少年（脚下藤球）
    ctx.fillStyle = '#a8322a';
    ctx.beginPath();
    ctx.moveTo(-8, -42);
    ctx.lineTo(-9, -4);
    ctx.lineTo(9, -4);
    ctx.lineTo(8, -42);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#e8c47a';
    ctx.strokeStyle = '#6c542c';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(16, -3, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(16, -3, 4, 0, Math.PI * 2);
    ctx.stroke();
  } else if (kind === 'flower-seller') {
    // 卖花女（提花篮）
    ctx.fillStyle = '#b85a62';
    ctx.beginPath();
    ctx.moveTo(-9, -46);
    ctx.lineTo(-11, -4);
    ctx.lineTo(11, -4);
    ctx.lineTo(9, -46);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#7c5a2e';
    ctx.beginPath();
    ctx.roundRect(12, -30, 14, 9, 3);
    ctx.fill();
    ctx.fillStyle = '#f2c88a';
    ctx.beginPath();
    ctx.arc(17, -30, 2.5, 0, Math.PI * 2);
    ctx.arc(22, -30, 2.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'book-scholar') {
    // 抱卷文士
    ctx.fillStyle = '#4c6468';
    ctx.beginPath();
    ctx.moveTo(-9, -52);
    ctx.lineTo(-11, -4);
    ctx.lineTo(11, -4);
    ctx.lineTo(9, -52);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#e8dcc0';
    ctx.fillRect(2, -46, 10, 26);
  } else {
    // 仪仗小影
    ctx.fillStyle = '#6e2c22';
    ctx.beginPath();
    ctx.moveTo(-8, -50);
    ctx.lineTo(-9, -4);
    ctx.lineTo(9, -4);
    ctx.lineTo(8, -50);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#8c7a5c';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(6, -46);
    ctx.lineTo(6, -72);
    ctx.stroke();
  }

  // 小人头（圆发髻）
  ctx.fillStyle = '#e8c8a8';
  ctx.strokeStyle = '#4a3021';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(0, -56 - sway * 0.3, 7.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#2e2622';
  ctx.beginPath();
  ctx.arc(0, -60, 4.2, Math.PI, 0);
  ctx.lineTo(4.2, -58);
  ctx.lineTo(-4.2, -58);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// 1. 李白：6.5 头身修长潇洒、青白锦袍广袖、仰首举青玉莲瓣杯邀明月、腰佩唐横刀、脚畔青瓷酒坛
function drawLiBai(ctx, x, y, sc, time, night) {
  const breath = Math.sin(time * 2.1) * 1.8;
  const wind = Math.sin(time * 2.8) * 9;
  const cupLift = Math.sin(time * 1.6) * 3.5;
  const ink = '#2d2018';

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sc, sc);

  // 柔和地影
  ctx.fillStyle = 'rgba(12, 8, 16, 0.42)';
  ctx.beginPath();
  ctx.ellipse(0, 3, 28, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  // 脚畔青釉唐酒坛
  ctx.fillStyle = '#5c7c7a';
  ctx.strokeStyle = ink;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.ellipse(-28, -9, 10, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#a83428';
  ctx.fillRect(-35, -21, 14, 4);

  // 随风向后飘扬的青白大袖外氅
  ctx.fillStyle = '#c8d6d8';
  ctx.beginPath();
  ctx.moveTo(-12, -74);
  ctx.quadraticCurveTo(-36 - wind * 0.7, -54, -46 - wind, -14);
  ctx.quadraticCurveTo(-22, -10, -8, -22);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 修长内袍（黛青与月白渐变）
  const robeG = ctx.createLinearGradient(-16, -88, 16, 0);
  robeG.addColorStop(0, '#dde4de');
  robeG.addColorStop(0.5, '#5e7c84');
  robeG.addColorStop(1, '#31464e');
  ctx.fillStyle = robeG;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-13, -84);
  ctx.lineTo(12, -84);
  ctx.quadraticCurveTo(18, -38, 16, -2);
  ctx.lineTo(-20, -2);
  ctx.quadraticCurveTo(-16, -42, -13, -84);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 锦绣衣缘、蹀躞玉带与长剑唐横刀
  ctx.strokeStyle = '#e8c474';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-10, -82); ctx.lineTo(10, -56);
  ctx.moveTo(10, -82); ctx.lineTo(2, -72);
  ctx.stroke();
  ctx.fillStyle = '#4e3122';
  ctx.fillRect(-14, -52, 28, 5.5);
  // 腰间唐横刀刀柄
  ctx.strokeStyle = '#c9a050';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-16, -48); ctx.lineTo(-30, -34);
  ctx.stroke();

  // 长袍下双云头履
  ctx.fillStyle = '#2d2420';
  ctx.beginPath();
  ctx.ellipse(-8, -1, 7, 3.5, 0, 0, Math.PI * 2);
  ctx.ellipse(9, -1, 7, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // 仰首望月头颈（电影级仰角，真正在“举杯邀明月”！）
  ctx.save();
  ctx.translate(1, -88 - breath * 0.4);
  ctx.rotate(-0.14);
  ctx.fillStyle = '#f2cfb2';
  ctx.strokeStyle = ink;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(0, -10, 11.5, 13.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // 俊逸眉眼与微笑
  ctx.strokeStyle = '#2d1d16';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-4, -13); ctx.lineTo(2, -14.5);
  ctx.moveTo(5, -14.5); ctx.lineTo(10, -13);
  ctx.stroke();
  ctx.fillStyle = '#241812';
  ctx.beginPath();
  ctx.arc(-1, -10.5, 1.5, 0, Math.PI * 2);
  ctx.arc(7.5, -10.5, 1.5, 0, Math.PI * 2);
  ctx.fill();
  // 俊逸山羊须与笑口
  ctx.strokeStyle = '#6c4232';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.arc(3, -5.5, 2.8, 0.1, Math.PI - 0.2);
  ctx.stroke();
  // 盛唐青莲黑色软脚幞头（带飘逸双长脚）
  ctx.fillStyle = '#242024';
  ctx.beginPath();
  ctx.ellipse(-1, -21, 12, 7.5, -0.08, Math.PI * 0.9, Math.PI * 2.1);
  ctx.lineTo(10, -16);
  ctx.lineTo(-11, -16);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#242024';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-10, -19); ctx.quadraticCurveTo(-26 - wind * 0.5, -18, -32 - wind, -9);
  ctx.stroke();
  ctx.restore();

  // 潇洒高举举杯右臂 + 迎风垂落广袖
  ctx.fillStyle = '#dde4de';
  ctx.strokeStyle = ink;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(10, -78);
  ctx.lineTo(28, -94 - cupLift);
  ctx.lineTo(34, -84 - cupLift);
  ctx.quadraticCurveTo(22, -64, 8, -64);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 青玉夜光莲瓣杯（杯中盛满暖月光辉！）
  const cx = 31;
  const cy = -98 - cupLift;
  const gl = ctx.createRadialGradient(cx, cy - 4, 1, cx, cy - 4, 20);
  gl.addColorStop(0, `rgba(255, 238, 170, ${0.62 + night * 0.28})`);
  gl.addColorStop(1, 'rgba(255, 200, 100, 0)');
  ctx.fillStyle = gl;
  ctx.beginPath();
  ctx.arc(cx, cy - 4, 20, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e8f2e6';
  ctx.strokeStyle = '#6c8c72';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(cx - 6, cy - 6);
  ctx.lineTo(cx + 7, cy - 6);
  ctx.quadraticCurveTo(cx + 4, cy + 3, cx + 1, cy + 3);
  ctx.quadraticCurveTo(cx - 3, cy + 3, cx - 6, cy - 6);
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

// 2. 提灯长安仕女 + 小橘猫（沿青石街缓缓漫步，石榴红齐胸襦裙与薄纱披帛）
function drawTangLady(ctx, x, y, sc, time) {
  const step = Math.sin(time * 3.4) * 2.5;
  const sway = Math.sin(time * 2.4) * 5;
  const ink = '#2d2018';

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sc, sc);

  ctx.fillStyle = 'rgba(12, 8, 16, 0.32)';
  ctx.beginPath();
  ctx.ellipse(0, 2, 20, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  // 飘逸薄纱披帛
  ctx.strokeStyle = 'rgba(246, 206, 134, 0.85)';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(-14, -64);
  ctx.bezierCurveTo(-30, -78 + sway, -28, -42, -36 - sway * 0.5, -24);
  ctx.moveTo(12, -64);
  ctx.bezierCurveTo(26, -74 - sway, 24, -40, 30 + sway * 0.4, -22);
  ctx.stroke();

  // 齐胸石榴红配金丝长裙（修长钟形）
  const sg = ctx.createLinearGradient(-14, -64, 14, 0);
  sg.addColorStop(0, '#c84234');
  sg.addColorStop(0.6, '#962b24');
  sg.addColorStop(1, '#581a18');
  ctx.fillStyle = sg;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-11, -68);
  ctx.lineTo(11, -68);
  ctx.lineTo(18, -1);
  ctx.lineTo(-17, -1);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // 上襦淡青短衫
  ctx.fillStyle = '#5e8c84';
  ctx.beginPath();
  ctx.moveTo(-12, -82); ctx.lineTo(11, -82); ctx.lineTo(12, -64); ctx.lineTo(-11, -64);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // 襦裙高腰金带
  ctx.fillStyle = '#f0cc74';
  ctx.fillRect(-12, -68, 24, 4);

  // 优雅唐代高髻发簪面庞
  ctx.fillStyle = '#f7dec8';
  ctx.strokeStyle = ink;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.ellipse(0, -93, 10.5, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#221b1a';
  ctx.beginPath();
  ctx.arc(0, -98, 11, Math.PI * 0.9, Math.PI * 2.1);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(-2, -110, 6.5, 0, Math.PI * 2);
  ctx.arc(4, -108, 5, 0, Math.PI * 2);
  ctx.fill();
  // 金色步摇花钿
  ctx.fillStyle = '#f2cc68';
  ctx.beginPath();
  ctx.arc(0, -100, 1.8, 0, Math.PI * 2);
  ctx.fill();

  // 手提长安莲花暖灯
  const lsw = Math.sin(time * 3.2) * 2.5;
  ctx.strokeStyle = '#5c3c22';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(10, -76);
  ctx.lineTo(24 + step, -68);
  ctx.lineTo(24 + lsw, -54);
  ctx.stroke();

  const lg = ctx.createRadialGradient(24 + lsw, -44, 2, 24 + lsw, -44, 38);
  lg.addColorStop(0, 'rgba(255, 224, 132, 0.82)');
  lg.addColorStop(0.5, 'rgba(235, 110, 42, 0.34)');
  lg.addColorStop(1, 'rgba(235, 90, 30, 0)');
  ctx.fillStyle = lg;
  ctx.beginPath();
  ctx.arc(24 + lsw, -44, 38, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e0442a';
  ctx.beginPath();
  ctx.ellipse(24 + lsw, -44, 7.5, 9.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // 跟在脚边小跑看灯的橘猫剪影（盛唐市井生活彩蛋！）
  const catX = -32 + step * 0.6;
  ctx.fillStyle = '#d48642';
  ctx.beginPath();
  ctx.ellipse(catX, -6, 8, 4.5, 0, 0, Math.PI * 2);
  ctx.arc(catX + 7, -9, 4, 0, Math.PI * 2);
  ctx.fill();
  // 翘起小猫尾
  ctx.strokeStyle = '#d48642';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(catX - 7, -7);
  ctx.quadraticCurveTo(catX - 14, -18, catX - 10, -21);
  ctx.stroke();

  ctx.restore();
}

// 3. 胡旋舞姬（飞速旋转的长红金彩帛 + 石榴裙摆）
function drawHuXuanDancer(ctx, x, y, sc, time) {
  const spin = Math.sin(time * 4.8);
  const ribbonAmp = Math.cos(time * 4.8) * 18;
  const hop = Math.abs(Math.sin(time * 4.8)) * 6;
  const ink = '#2d2018';

  ctx.save();
  ctx.translate(x, y - hop);
  ctx.scale(sc, sc);

  ctx.fillStyle = 'rgba(12, 8, 16, 0.36)';
  ctx.beginPath();
  ctx.ellipse(0, 6 + hop, 24, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // 绚丽翻飞的红金胡旋长披帛
  ctx.strokeStyle = '#e8683c';
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.moveTo(-18, -68);
  ctx.bezierCurveTo(-48, -96 + ribbonAmp, -38, -36 - ribbonAmp, -56, -18);
  ctx.moveTo(18, -68);
  ctx.bezierCurveTo(48, -96 - ribbonAmp, 38, -36 + ribbonAmp, 56, -18);
  ctx.stroke();
  ctx.strokeStyle = '#f6d47c';
  ctx.lineWidth = 2;
  ctx.stroke();

  // 旋转撑开的翡翠红金石榴舞裙
  const skirtW = 24 + Math.abs(spin) * 10;
  const sg = ctx.createLinearGradient(0, -74, 0, -4);
  sg.addColorStop(0, '#c8342a');
  sg.addColorStop(0.55, '#2d7268');
  sg.addColorStop(1, '#d8a244');
  ctx.fillStyle = sg;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-10, -72);
  ctx.lineTo(10, -72);
  ctx.quadraticCurveTo(skirtW, -26, skirtW * 0.7, -4);
  ctx.lineTo(-skirtW * 0.7, -4);
  ctx.quadraticCurveTo(-skirtW, -26, -10, -72);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 舒展起舞双臂
  ctx.strokeStyle = '#f4d2b4';
  ctx.lineWidth = 4.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-10, -68);
  ctx.quadraticCurveTo(-24, -84 + spin * 8, -28, -76 + spin * 10);
  ctx.moveTo(10, -68);
  ctx.quadraticCurveTo(24, -84 - spin * 8, 28, -76 - spin * 10);
  ctx.stroke();

  // 旋转微微侧倾的头颅与胡帽金铃
  ctx.save();
  ctx.translate(0, -90);
  ctx.rotate(spin * 0.14);
  ctx.fillStyle = '#f7dac2';
  ctx.strokeStyle = ink;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.ellipse(0, 0, 10, 11.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#1e1818';
  ctx.beginPath();
  ctx.arc(0, -4, 10.5, Math.PI, Math.PI * 2);
  ctx.fill();
  // 金饰胡帽尖顶
  ctx.fillStyle = '#e6b64c';
  ctx.beginPath();
  ctx.moveTo(-9, -6); ctx.lineTo(0, -22); ctx.lineTo(9, -6); ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.restore();
}

// 4. 怀抱曲项琵琶的盛唐乐师（为胡旋舞伴奏）
function drawPipaMusician(ctx, x, y, sc, time) {
  const sway = Math.sin(time * 3.2) * 2;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sc, sc);
  // 木凳与坐姿长袍
  ctx.fillStyle = '#4e3122';
  ctx.fillRect(-12, -22, 24, 22);
  ctx.fillStyle = '#4c6c68';
  ctx.strokeStyle = '#2d2018';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-12, -58); ctx.lineTo(11, -58); ctx.lineTo(16, -12); ctx.lineTo(-14, -12);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // 头与幞头
  ctx.fillStyle = '#f2cfb0';
  ctx.beginPath();
  ctx.ellipse(0, -68, 9.5, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#262224';
  ctx.beginPath();
  ctx.ellipse(0, -76, 10, 6, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  // 怀抱曲项琵琶
  ctx.save();
  ctx.translate(4, -44);
  ctx.rotate(-0.45 + Math.sin(time * 5.2) * 0.04);
  ctx.fillStyle = '#b46a34';
  ctx.strokeStyle = '#3c2214';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.ellipse(0, 4, 11, 16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = '#5c341a';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(0, -12); ctx.lineTo(0, -30); ctx.stroke();
  ctx.restore();
  void sway;
  ctx.restore();
}

// 5. 巡街金吾卫（明光铠甲胸口映双月光、手持长戟）
function drawJinwuGuard(ctx, x, y, sc, time) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sc, sc);
  ctx.fillStyle = 'rgba(12, 8, 16, 0.38)';
  ctx.beginPath();
  ctx.ellipse(0, 2, 22, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  // 暗红披风
  const wv = Math.sin(time * 2.6) * 5;
  ctx.fillStyle = '#6c221c';
  ctx.beginPath();
  ctx.moveTo(-12, -72); ctx.lineTo(-28 - wv, -6); ctx.lineTo(-6, -6); ctx.closePath();
  ctx.fill();

  // 唐明光铠甲胄
  ctx.fillStyle = '#5c6068';
  ctx.strokeStyle = '#241e1c';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-13, -74); ctx.lineTo(13, -74); ctx.lineTo(17, -2); ctx.lineTo(-16, -2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // 胸前明光铠圆护心镜（反射月光与暖灯）
  ctx.fillStyle = '#e8cf90';
  ctx.beginPath();
  ctx.arc(-5, -58, 4, 0, Math.PI * 2);
  ctx.arc(5, -58, 4, 0, Math.PI * 2);
  ctx.fill();
  // 头部与兜鍪红缨盔
  ctx.fillStyle = '#edc8a8';
  ctx.beginPath();
  ctx.arc(0, -86, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#606670';
  ctx.beginPath();
  ctx.arc(0, -90, 11, Math.PI, 0);
  ctx.lineTo(12, -82); ctx.lineTo(-12, -82); ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#c83426';
  ctx.beginPath();
  ctx.moveTo(0, -101); ctx.quadraticCurveTo(-12, -108, -16, -96); ctx.quadraticCurveTo(-4, -99, 0, -101);
  ctx.fill();

  // 笔直唐长戟
  ctx.strokeStyle = '#3d281b';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(18, 2); ctx.lineTo(18, -136);
  ctx.stroke();
  ctx.fillStyle = '#d6dce2';
  ctx.beginPath();
  ctx.moveTo(18, -158); ctx.lineTo(23, -134); ctx.lineTo(13, -134); ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// 6. 西域粟特胡商牵丝路骆驼缓缓穿街
function drawHuMerchantCaravan(ctx, x, y, sc, time) {
  const step = Math.sin(time * 2.4) * 3;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sc, sc);
  ctx.globalAlpha = 0.9;

  // 胡商牵驼人
  ctx.fillStyle = 'rgba(12, 8, 16, 0.25)';
  ctx.beginPath();
  ctx.ellipse(0, 3, 36, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#2d5874';
  ctx.strokeStyle = '#261b15';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-10, -62); ctx.lineTo(10, -62); ctx.lineTo(14, -2); ctx.lineTo(-12, -2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // 头与胡帽
  ctx.fillStyle = '#ecc4a0';
  ctx.beginPath();
  ctx.arc(2, -73, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#c84630';
  ctx.beginPath();
  ctx.moveTo(-10, -76); ctx.quadraticCurveTo(2, -98, 12, -76); ctx.closePath();
  ctx.fill();
  // 牵驼缰绳
  ctx.strokeStyle = '#7c5a3a';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(10, -54); ctx.lineTo(38, -50 + step * 0.3);
  ctx.stroke();

  // 双峰骆驼（满载丝绸锦缎）
  ctx.save();
  ctx.translate(54, step * 0.4);
  ctx.fillStyle = '#7c5230';
  ctx.strokeStyle = '#291b14';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(0, -34, 26, 13, 0, 0, Math.PI * 2);
  ctx.arc(-8, -46, 9, 0, Math.PI * 2);
  ctx.arc(8, -45, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // 驮着大唐红金织锦
  ctx.fillStyle = '#a83428';
  ctx.fillRect(-20, -46, 38, 12);
  ctx.fillStyle = '#f0ca6c';
  ctx.fillRect(-18, -42, 34, 3.5);
  // 迈动四腿
  ctx.strokeStyle = '#684224';
  ctx.lineWidth = 4.8;
  [[-16, step], [-6, -step], [8, step], [17, -step]].forEach(([lx, dx]) => {
    ctx.beginPath();
    ctx.moveTo(lx, -24); ctx.lineTo(lx + dx, 0); ctx.stroke();
  });
  ctx.strokeStyle = '#7c5230';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(-18, -36); ctx.quadraticCurveTo(-32, -52, -36, -54); ctx.stroke();
  ctx.fillStyle = '#7c5230';
  ctx.beginPath();
  ctx.arc(-38, -55, 5, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  ctx.restore();
}

// === L4.5：多速视差升空孔明灯 + 飘落长安牡丹花瓣（与流动远山城垣交相辉映） ===
export function drawChanganAtmosphereExtras(ctx, { param, time, scrollX = 0, STAGE_W: stageW = STAGE_W, STAGE_H: stageH = STAGE_H }) {
  if (param < 0.35) return;
  const strength = Math.min(1, (param - 0.35) / 0.5);

  ctx.save();
  // 1. 三层景深孔明灯（以 0.12x ~ 0.25x 多速水平视差随骑行飘过，并随时间缓缓升空与微摇）
  const lanternCount = 18;
  const riseSpan = 390;
  const wrapSpan = stageW + 260;

  for (let k = 0; k < lanternCount; k++) {
    // 均匀划分远(0.12x~0.15x)、中(0.17x~0.20x)、近(0.22x~0.25x)三层视差深度
    const depth = (k % 6) / 5; // 0, 0.2, 0.4, 0.6, 0.8, 1.0
    const parallax = 0.12 + depth * 0.13;
    const baseX = ((k * 173 + 67) % wrapSpan);
    const riseSpeed = 11.5 + depth * 13.5 + (k % 3) * 2.2;
    const driftSpeed = 3.5 + depth * 5.8;
    const swayFreq = 0.72 + (k % 4) * 0.16;
    const swayAmp = 10 + depth * 11;
    const phase = k * 1.47;

    const rise = (time * riseSpeed + k * 59.3) % riseSpan;
    const rawX = baseX - scrollX * parallax - time * driftSpeed + Math.sin(time * swayFreq + phase) * swayAmp;
    const x = ((rawX % wrapSpan) + wrapSpan) % wrapSpan - 130;
    const y = GROUND_Y - 76 - rise;

    // 顶端与底端平滑淡入淡出，同时远灯受空气透视更柔和
    const lifeAlpha = Math.sin((rise / riseSpan) * Math.PI);
    const depthAlpha = 0.62 + depth * 0.34;
    const alpha = lifeAlpha * depthAlpha * strength;
    if (alpha <= 0.01) continue;

    const r = 3.6 + depth * 4.4;
    const tilt = Math.sin(time * swayFreq + phase) * (0.055 + depth * 0.05) + 0.025;
    const flicker = 0.86 + 0.14 * Math.sin(time * (6.0 + (k % 4) * 1.2) + k * 2.1);

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);

    // 柔和暖橙光晕（lighter 叠加不压暗夜空）
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const haloR = r * (4.6 + depth * 0.8);
    const g = ctx.createRadialGradient(0, 0, 1, 0, 0, haloR);
    g.addColorStop(0, `rgba(255, 226, 140, ${(alpha * 0.68 * flicker).toFixed(3)})`);
    g.addColorStop(0.45, `rgba(234, 114, 44, ${(alpha * 0.26 * flicker).toFixed(3)})`);
    g.addColorStop(1, 'rgba(220, 80, 30, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, haloR, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 纸罩主体（上宽下收的唐风孔明灯廓形）
    ctx.fillStyle = `rgba(228, 92, 42, ${(alpha * 0.92).toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.08, r * 0.84, r * 1.12, 0, 0, Math.PI * 2);
    ctx.fill();

    // 底部温热灯芯亮斑
    ctx.fillStyle = `rgba(255, 246, 206, ${(alpha * flicker).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(0, r * 0.32, r * 0.36, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  // 2. 随风与骑行视差飘过的淡粉长安牡丹花瓣
  const petalSpan = stageW + 160;
  for (let p = 0; p < 12; p++) {
    const pParallax = 0.45 + (p % 3) * 0.14;
    const rawPx = (stageW + 80) - ((time * (24 + (p % 3) * 11) + scrollX * pParallax + p * 137) % petalSpan);
    const px = ((rawPx % petalSpan) + petalSpan) % petalSpan - 80;
    const py = ((p * 67 + time * (20 + (p % 3) * 5)) % (stageH - 120)) + Math.sin(time * 1.9 + p) * 18;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(time * 1.15 + p);
    ctx.fillStyle = `rgba(244, 174, 178, ${(0.56 * strength).toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(0, 0, 4.5, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
  void getPaperTexture;
}
