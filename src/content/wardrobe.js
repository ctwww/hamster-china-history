// 仓鼠「阿仓」全朝代服饰与车头挂件插槽注册
// 所有服饰严格遵循当朝真实形制并圆润萌化，绝不遮挡仓鼠圆脸与大腮帮
import { registerOutfit, registerAccessory } from '../core/registry.js';

const OUTLINE = '#2a201a';

// 01 三皇五帝：麻布小围裙与兽齿项链
registerOutfit('neolithic', (ctx) => {
  ctx.fillStyle = '#c89e6c';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-14, -8);
  ctx.lineTo(18, -8);
  ctx.lineTo(22, 22);
  ctx.quadraticCurveTo(2, 27, -18, 20);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // 陶纹下摆
  ctx.strokeStyle = '#6c3e26';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-14, 13);
  ctx.lineTo(-4, 9);
  ctx.lineTo(6, 13);
  ctx.lineTo(18, 9);
  ctx.stroke();
});

// 02-04 夏商周/春秋战国：素雅交领右衽深衣配小玉佩
registerOutfit('shang-zhou', (ctx) => {
  ctx.fillStyle = '#3f5f63';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(0, 8, 22, 22, 0.06, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // 右衽交领金边
  ctx.strokeStyle = '#d9b56c';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-10, -10);
  ctx.lineTo(12, 8);
  ctx.moveTo(12, -10);
  ctx.lineTo(1, -1);
  ctx.stroke();
});

// 05 秦汉：黑红曲裾短袍配小帻
registerOutfit('qin-han', (ctx, { headX, headY }) => {
  ctx.fillStyle = '#2d292a';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.ellipse(0, 8, 22, 22, 0.06, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // 秦汉朱红衣缘
  ctx.strokeStyle = '#b83b2c';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(-11, -10);
  ctx.lineTo(13, 8);
  ctx.stroke();
  // 束腰
  ctx.fillStyle = '#c99a49';
  ctx.fillRect(-17, 11, 34, 4.5);
  // 汉代小帻（包头巾）
  ctx.fillStyle = '#332d2d';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.ellipse(headX - 1, headY - 19, 13, 6.5, -0.05, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
});

// 06 西汉：丝路短襦配小披肩
registerOutfit('han-cloak', (ctx) => {
  ctx.fillStyle = '#993a2b';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(0, 8, 21, 22, 0.06, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#d9a959';
  ctx.beginPath();
  ctx.ellipse(2, -8, 19, 5.5, 0.06, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
});

// 09 东晋魏晋：宽衫博带与青白小冠
registerOutfit('wei-jin', (ctx, { headX, headY }) => {
  ctx.fillStyle = '#dde5df';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(0, 9, 24, 22, 0.05, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = '#4e7369';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-10, -9);
  ctx.lineTo(10, 7);
  ctx.stroke();
  // 小发髻
  ctx.fillStyle = '#2d2624';
  ctx.beginPath();
  ctx.arc(headX - 2, headY - 21, 5.5, 0, Math.PI * 2);
  ctx.fill();
});

// 11-13 隋唐：盛唐圆领红金小袍 + 标志性可爱小幞头
registerOutfit('tang-robe', (ctx, { headX, headY }) => {
  // 朱红织金圆领袍
  ctx.fillStyle = '#b9382a';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.ellipse(0, 8, 23, 22, 0.06, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // 圆领金边
  ctx.strokeStyle = '#f0cf7b';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(4, -9, 11, 0.2, Math.PI - 0.2);
  ctx.stroke();
  // 唐代蹀躞革带
  ctx.fillStyle = '#472f21';
  ctx.fillRect(-20, 11, 38, 5);
  ctx.fillStyle = '#e7be62';
  ctx.fillRect(-4, 11, 8, 5);
  // 盛唐黑色软脚小幞头（圆润小巧，露出仓鼠双耳！）
  ctx.fillStyle = '#262324';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.ellipse(headX - 1, headY - 21, 12, 7.5, -0.08, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // 幞头小软脚
  ctx.strokeStyle = '#262324';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(headX - 11, headY - 19);
  ctx.quadraticCurveTo(headX - 22, headY - 17, headX - 25, headY - 11);
  ctx.stroke();
});

// 14 安史之乱 / 15 北宋：天青小襕衫配东坡巾
registerOutfit('song-lanshan', (ctx, { headX, headY }) => {
  ctx.fillStyle = '#628c8d';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.ellipse(0, 8, 22, 22, 0.06, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = '#ede3d1';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-10, -9);
  ctx.lineTo(10, 6);
  ctx.stroke();
  // 宋代高筒东坡小巾
  ctx.fillStyle = '#2b2c30';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(headX - 9, headY - 31, 18, 12, 4);
  ctx.fill();
  ctx.stroke();
});

// 16 南宋海商短衫配竹斗笠
registerOutfit('song-merchant', (ctx, { headX, headY }) => {
  ctx.fillStyle = '#4f6d7a';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(0, 8, 21, 21, 0.06, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // 竹编小斗笠
  ctx.fillStyle = '#d4aa63';
  ctx.strokeStyle = '#6c4d22';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(headX - 24, headY - 14);
  ctx.quadraticCurveTo(headX, headY - 34, headX + 24, headY - 14);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
});

// 16 元代质孙小袍配卷檐小笠帽
registerOutfit('yuan-jisun', (ctx, { headX, headY }) => {
  ctx.fillStyle = '#2d5873';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(0, 8, 22, 22, 0.06, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // 金线腰线（元代辫线袄特征）
  ctx.strokeStyle = '#e5bd64';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-17, 9);
  ctx.lineTo(17, 9);
  ctx.moveTo(-17, 13);
  ctx.lineTo(17, 13);
  ctx.stroke();
  // 白色小笠帽
  ctx.fillStyle = '#efe7d6';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.ellipse(headX, headY - 21, 14, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#b83b2c';
  ctx.beginPath();
  ctx.arc(headX, headY - 26, 3.2, 0, Math.PI * 2);
  ctx.fill();
});

// 17 明初飞鱼小曳撒配小翼善冠
registerOutfit('ming-feiyu', (ctx, { headX, headY }) => {
  ctx.fillStyle = '#9e2e26';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.ellipse(0, 8, 23, 22, 0.06, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // 金色云纹饰带
  ctx.fillStyle = '#e7be62';
  ctx.fillRect(-18, 9, 36, 5.5);
  // 乌纱小翼善冠
  ctx.fillStyle = '#232022';
  ctx.strokeStyle = '#d9b25a';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.arc(headX - 1, headY - 21, 10, Math.PI, 0);
  ctx.lineTo(headX + 9, headY - 17);
  ctx.lineTo(headX - 11, headY - 17);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
});

// 18 明中后期江南道袍
registerOutfit('ming-daopao', (ctx) => {
  ctx.fillStyle = '#4c6d68';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(0, 8, 22, 22, 0.06, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = '#efe6d5';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-10, -9);
  ctx.lineTo(11, 7);
  ctx.stroke();
});

// 20 清前期：暗纹小马褂配瓜皮帽
registerOutfit('qing-magua', (ctx, { headX, headY }) => {
  ctx.fillStyle = '#334d63';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(0, 8, 22, 21, 0.06, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // 盘扣
  ctx.strokeStyle = '#e4be66';
  ctx.lineWidth = 1.8;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(7, -2 + i * 7);
    ctx.lineTo(13, -2 + i * 7);
    ctx.stroke();
  }
  // 红结小瓜皮帽
  ctx.fillStyle = '#232224';
  ctx.beginPath();
  ctx.arc(headX, headY - 17, 11.5, Math.PI, 0);
  ctx.fill();
  ctx.strokeStyle = '#d9b25a';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.fillStyle = '#c83b2c';
  ctx.beginPath();
  ctx.arc(headX, headY - 29, 3, 0, Math.PI * 2);
  ctx.fill();
});

// 21 晚清：近代工程师小帽配黄铜护目镜
registerOutfit('late-qing-eng', (ctx, { headX, headY }) => {
  ctx.fillStyle = '#4e575c';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(0, 8, 22, 21, 0.06, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // 黄铜小护目镜挂在额头
  ctx.fillStyle = '#d4a346';
  ctx.beginPath();
  ctx.arc(headX + 9, headY - 17, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#9dd0db';
  ctx.beginPath();
  ctx.arc(headX + 9, headY - 17, 3.2, 0, Math.PI * 2);
  ctx.fill();
});

// 22-24 民国与近代：青年中山装/学生装配飘动围巾
registerOutfit('minguo-student', (ctx, { time }) => {
  ctx.fillStyle = '#384b61';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(0, 8, 21, 21, 0.06, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // 飘动小围巾
  const sway = Math.sin(time * 7) * 3;
  ctx.fillStyle = '#ede3d2';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.ellipse(3, -10, 17, 4.5, 0.05, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-11, -8);
  ctx.quadraticCurveTo(-24, -2 + sway, -30, 8 + sway);
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#ede3d2';
  ctx.stroke();
});

// 25 1949 开国大典：蓝布人民装 + 解放帽 + 小红星
registerOutfit('prc-1949', (ctx, { headX, headY }) => {
  ctx.fillStyle = '#3f5e78';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.ellipse(0, 8, 22, 21, 0.06, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // 翻领与纽扣
  ctx.fillStyle = '#e7c675';
  ctx.beginPath();
  ctx.arc(9, 1, 2, 0, Math.PI * 2);
  ctx.arc(9, 9, 2, 0, Math.PI * 2);
  ctx.fill();
  // 1949 浅灰军便解放帽 + 红星
  ctx.fillStyle = '#5c734e';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(headX, headY - 19, 14, 7.5, -0.05, Math.PI * 0.95, Math.PI * 2.05);
  ctx.lineTo(headX + 17, headY - 15);
  ctx.lineTo(headX - 13, headY - 16);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // 红星徽章
  ctx.fillStyle = '#d93829';
  ctx.beginPath();
  ctx.arc(headX + 7, headY - 21, 3.2, 0, Math.PI * 2);
  ctx.fill();
});

// === 车头挂件插槽注册 ===

// 1949 开国大典迎风飘扬的小五星红旗
registerAccessory('red-flag', (ctx, x, y, time) => {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = '#d9c8a9';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(0, 6);
  ctx.lineTo(10, -44);
  ctx.stroke();

  const wave = Math.sin(time * 9) * 3.5;
  ctx.fillStyle = '#de2910';
  ctx.strokeStyle = '#9a1908';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(10, -43);
  ctx.quadraticCurveTo(24, -46 + wave, 37, -41 - wave * 0.6);
  ctx.lineTo(35, -24 - wave * 0.6);
  ctx.quadraticCurveTo(22, -28 + wave, 8, -25);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 旗面小金星
  ctx.fillStyle = '#ffde00';
  ctx.beginPath();
  ctx.arc(16, -36, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
});

// 唐宋元宵小花灯
registerAccessory('lantern', (ctx, x, y, time) => {
  const sw = Math.sin(time * 4.5) * 2.5;
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = '#5c3b22';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-12, -4);
  ctx.lineTo(2, -6);
  ctx.lineTo(2 + sw, 2);
  ctx.stroke();
  ctx.fillStyle = '#d9442c';
  ctx.beginPath();
  ctx.ellipse(2 + sw, 9, 7, 8.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffdf86';
  ctx.beginPath();
  ctx.arc(2 + sw, 9, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
});
