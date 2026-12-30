// 通关纪念「华夏廿五朝行旅长卷」PNG 海报生成器（高分辨率竖版国风纪念卡片）
import { getTimelineStations, ACTS } from '../core/registry.js';

export function renderPoster(canvas, progress, currentStation) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  const stations = getTimelineStations();
  const visitedSet = new Set(progress.visitedStations || []);
  const visitedCount = visitedSet.size;

  // 宣纸暖色背景
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#f7efe0');
  bg.addColorStop(0.55, '#ede1cb');
  bg.addColorStop(1, '#dfd0b4');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // 外框古卷双金线
  ctx.strokeStyle = '#b88c46';
  ctx.lineWidth = 4;
  ctx.strokeRect(36, 36, w - 72, h - 72);
  ctx.lineWidth = 1.5;
  ctx.strokeRect(48, 48, w - 96, h - 96);

  // 顶部朱砂题签
  ctx.fillStyle = '#b83b2c';
  ctx.beginPath();
  ctx.roundRect(w / 2 - 96, 78, 192, 42, 6);
  ctx.fill();
  ctx.fillStyle = '#fff8f0';
  ctx.font = '700 22px "Songti SC", serif';
  ctx.textAlign = 'center';
  ctx.fillText('华 夏 行 旅', w / 2, 107);

  ctx.fillStyle = '#1d1814';
  ctx.font = '700 54px "Songti SC", serif';
  ctx.fillText('仓鼠骑游中国史', w / 2, 186);

  ctx.fillStyle = '#6e6357';
  ctx.font = '500 22px "PingFang SC", sans-serif';
  const today = new Date().toISOString().slice(0, 10);
  ctx.fillText(`已印刻 ${visitedCount} / ${stations.length} 站 · ${today}`, w / 2, 232);

  // 中央 25 站盛世/沧桑年轮印章环
  const cx = w / 2;
  const cy = 640;
  const rOuter = 300;
  const rInner = 185;

  // 内环暖底
  ctx.fillStyle = 'rgba(255, 250, 240, 0.72)';
  ctx.beginPath();
  ctx.arc(cx, cy, rInner, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(184, 140, 70, 0.55)';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // 环心小仓鼠简笔徽章
  drawMiniHamsterBadge(ctx, cx, cy + 16);

  // 25 枚站点年轮刻度与小圆印（盛世朱红、乱世古墨）
  const n = Math.max(1, stations.length);
  for (let i = 0; i < n; i++) {
    const st = stations[i];
    const angle = -Math.PI / 2 + (Math.PI * 2 * i) / n;
    const r = (rOuter + rInner) * 0.5;
    const sx = cx + Math.cos(angle) * r;
    const sy = cy + Math.sin(angle) * r;
    const visited = visitedSet.has(st.id);
    const turbulent = st.mood === 'turbulent';

    ctx.fillStyle = visited ? (turbulent ? '#4d443e' : '#b83b2c') : 'rgba(120, 108, 92, 0.22)';
    ctx.beginPath();
    ctx.arc(sx, sy, 20, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = visited ? '#fff8f0' : '#7a7064';
    ctx.font = '600 13px "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(i + 1).padStart(2, '0'), sx, sy + 1);
  }
  ctx.textBaseline = 'alphabetic';

  // 下方六幕简录
  let y = 1030;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#352d25';
  ctx.font = '700 24px "Songti SC", serif';
  ctx.fillText('六幕里程印记', 90, y);
  y += 38;

  ctx.font = '400 20px "PingFang SC", sans-serif';
  for (const act of ACTS) {
    const actStations = stations.filter((s) => s.act === act.num);
    const actVisited = actStations.filter((s) => visitedSet.has(s.id)).length;
    ctx.fillStyle = '#b83b2c';
    ctx.fillText(`${act.key} · ${act.name}`, 90, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#6e6357';
    ctx.fillText(`${act.range}  （${actVisited}/${actStations.length}）`, w - 90, y);
    ctx.textAlign = 'left';
    y += 46;
  }

  // 底部结语
  ctx.textAlign = 'center';
  ctx.fillStyle = '#5c5045';
  ctx.font = 'italic 22px "Songti SC", serif';
  ctx.fillText('“以渺小温柔之眼，看尽五千年兴衰沧桑。”', w / 2, h - 86);
}

function drawMiniHamsterBadge(ctx, x, y) {
  ctx.save();
  ctx.translate(x, y);
  // 圆耳
  ctx.fillStyle = '#e8b88a';
  ctx.strokeStyle = '#2a201a';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(-44, -44, 22, 0, Math.PI * 2);
  ctx.arc(44, -44, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // 圆脸
  ctx.beginPath();
  ctx.arc(0, 0, 66, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // 白脸颊
  ctx.fillStyle = '#fbf0df';
  ctx.beginPath();
  ctx.ellipse(0, 16, 48, 36, 0, 0, Math.PI * 2);
  ctx.fill();
  // 黑豆眼
  ctx.fillStyle = '#1d1814';
  ctx.beginPath();
  ctx.arc(-24, -10, 8, 0, Math.PI * 2);
  ctx.arc(24, -10, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(-21, -13, 3, 0, Math.PI * 2);
  ctx.arc(27, -13, 3, 0, Math.PI * 2);
  ctx.fill();
  // 小鼻头与腮红
  ctx.fillStyle = '#e5867a';
  ctx.beginPath();
  ctx.ellipse(0, 6, 8, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(235, 132, 118, 0.45)';
  ctx.beginPath();
  ctx.ellipse(-36, 12, 12, 7, 0, 0, Math.PI * 2);
  ctx.ellipse(36, 12, 12, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
