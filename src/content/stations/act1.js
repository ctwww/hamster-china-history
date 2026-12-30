// 第一幕 · 礼乐初兴与列国纷争（01 三皇五帝 ~ 04 春秋战国）
import { registerStation } from '../../core/registry.js';
import { drawSky, drawClouds, drawMountainRange, drawTree, drawAncientShip, PALETTE } from '../../engine/painter.js';
import { STAGE_W, GROUND_Y } from '../../engine/viewport.js';

// 01 三皇五帝 · 文明初曙
registerStation({
  id: '01-sanhuang',
  act: 1,
  title: '三皇五帝 · 文明初曙',
  subtitle: 'DAWN OF CIVILIZATION',
  yearLabel: '新石器时代（约前5000—前2000）',
  region: '黄河与长江流域 · 仰韶 / 良渚',
  mood: 'prosperous',
  tourWeight: 1.05,
  tags: ['仰韶彩陶', '河姆渡稻作', '良渚玉琮'],
  quote: '第一缕窑火燃起，先民把鱼纹与星辰画进泥土。',
  dwell: '半坡半地穴草屋与河姆渡干栏屋并映，大禹治水后九州初定，中华文明的曙光在陶轮与稻穗间亮起。',
  audio: { main: '01-sanhuang' },
  particles: 'dust',
  road: { topColor: '#9c7c54', bottomColor: '#5c462f', style: 'earth' },
  hamster: { outfit: 'neolithic', wheelStyle: 'wood', mood: 'curious' },
  defaultParam: 0.45,
  controls: [
    { type: 'range', label: '陶窑火候与彩陶纹', minLabel: '初燃陶坯', maxLabel: '窑火炽盛 · 彩纹显影', hint: '拉动升起窑火，看粗陶器壁浮现仰韶鱼纹与漩涡纹。' },
  ],
  hotspots: [
    {
      label: '仰韶彩陶',
      kind: '文物',
      pos: [0.68, 0.44],
      lead: '距今约六千年的仰韶彩陶盆，以赤铁矿与氧化锰在红陶上绘出人面鱼纹与水波。',
      sections: [
        ['看什么', '泥坯在旋转陶轮上成型，随窑火升高渐渐浮现黑色鱼纹与几何漩涡。'],
        ['史实依据', '陕西半坡遗址出土人面鱼纹彩陶盆，反映渔猎与图腾崇拜；《史记·五帝本纪》记述黄帝“旁罗日月星辰水波土石金玉”。'],
        ['历史回响', '彩陶与玉礼器共同奠定了华夏“礼”与“美”的最初源头。'],
        ['再看一眼', '看车轮：阿仓此时的自行车轮子也是质朴的古木轮质感。'],
      ],
      links: [['中国国家博物馆', 'https://www.chnmuseum.cn/']],
    },
  ],
  drawBackground(ctx, { scrollX, param, time }) {
    drawSky(ctx, [[0, '#6c8d9b'], [0.55, '#d7b98c'], [1, '#f0d6a8']], {
      time,
      celestial: { type: 'sun', x: 940, y: 150, r: 48, color: '#fce0a2', glow: 'rgba(255, 206, 120, 0.45)' },
    });
    drawClouds(ctx, scrollX, 118, 'rgba(255, 248, 232, 0.58)', 4, 1.1);
    drawMountainRange(ctx, scrollX, { baseY: GROUND_Y - 12, amp: 140, freq: 0.0026, seed: 0.8, colorTop: '#6c8276', colorBottom: '#3f524c', mistColor: 'rgba(244,226,192,0.34)' });

    // 半坡半地穴尖顶茅屋
    const drawHut = (x, s) => {
      ctx.save();
      ctx.translate(x, GROUND_Y - 8);
      ctx.scale(s, s);
      ctx.fillStyle = '#8b6844';
      ctx.strokeStyle = '#3c2b1c';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-62, 0);
      ctx.lineTo(0, -82);
      ctx.lineTo(62, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#382417';
      ctx.beginPath();
      ctx.arc(0, -18, 16, Math.PI, 0);
      ctx.lineTo(16, 0);
      ctx.lineTo(-16, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };
    drawHut(260, 1.05);
    drawHut(420, 0.85);

    // 巨大彩陶罐与跃动窑火
    ctx.save();
    ctx.translate(780, GROUND_Y - 12);
    ctx.fillStyle = '#b45a3a';
    ctx.strokeStyle = '#3a2218';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, -48, 56, 48, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#8b3f28';
    ctx.fillRect(-34, -104, 68, 20);
    ctx.strokeRect(-34, -104, 68, 20);
    // 彩陶鱼纹随 param 显影
    if (param > 0.2) {
      ctx.globalAlpha = Math.min(1, (param - 0.2) / 0.6);
      ctx.strokeStyle = '#231b16';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(-18, -48, 16, 0, Math.PI * 2);
      ctx.arc(16, -48, 14, 0, Math.PI * 2);
      ctx.moveTo(-48, -32);
      ctx.quadraticCurveTo(0, -14, 48, -32);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // 陶窑火光
    const fl = (0.5 + param * 0.8) * (0.9 + 0.1 * Math.sin(time * 9));
    const fg = ctx.createRadialGradient(-95, -26, 4, -95, -26, 65 * fl);
    fg.addColorStop(0, 'rgba(255, 224, 118, 0.95)');
    fg.addColorStop(0.5, 'rgba(226, 94, 34, 0.6)');
    fg.addColorStop(1, 'rgba(220, 60, 20, 0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.arc(-95, -26, 65 * fl, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    drawTree(ctx, 110, GROUND_Y - 6, { type: 'pine', scale: 1.05 });
  },
});

// 02 夏商 · 甲骨青铜与牧野之战（双阶段事件）
registerStation({
  id: '02-xiashang',
  act: 1,
  title: '夏商 · 甲骨青铜与牧野之战',
  subtitle: 'ORACLE BONES & BATTLE OF MUYE',
  yearLabel: '夏商—商周之际（前2070—前1046）',
  region: '二里头 · 殷墟 · 牧野',
  mood: 'turbulent',
  tourWeight: 1.25,
  tags: ['殷墟甲骨', '后母戊鼎', '牧野之战'],
  quote: '牧野洋洋，檀车煌煌，驷騵彭彭。',
  dwell: '前半是青铜铸鼎与龟甲占卜的神秘商朝；公元前1046年牧野阵前倒戈，周武王一举克商。',
  audio: { main: '02-xiashang' },
  particles: 'ash',
  road: { topColor: '#6c5a46', bottomColor: '#3a3025', style: 'earth' },
  hamster: { outfit: 'shang-zhou', cloak: true, lantern: true, wheelStyle: 'bronze', mood: 'happy' },
  defaultParam: 0.35,
  controls: [
    { type: 'range', label: '商周鼎革', minLabel: '殷墟甲骨铸鼎', maxLabel: '牧野战车扬尘', hint: '从庄重青铜礼器滑向公元前1046年牧野决战的战车与晨光。' },
    {
      type: 'beats',
      items: [
        { label: '① 殷墟甲骨青铜', beatIdx: 0 },
        { label: '② 牧野之战', beatIdx: 1 },
      ],
    },
  ],
  beats: [
    { id: 'shang', label: '夏商礼器 · 甲骨与青铜鼎', start: 0, paramThreshold: 0.5, paramTarget: 0.2, mood: 'prosperous', audioId: '02-xiashang', particles: 'none' },
    { id: 'muye', label: '经典战役 · 牧野之战与商周鼎革', start: 0.48, paramThreshold: 0.5, paramTarget: 0.82, mood: 'turbulent', audioId: '02-muye', particles: 'dust' },
  ],
  hotspots: [
    {
      label: '殷墟甲骨与后母戊鼎',
      kind: '考古',
      pos: [0.32, 0.46],
      lead: '商代成熟了体系完整的甲骨文字，并铸造出重达 832.84 公斤的后母戊鼎。',
      sections: [
        ['看什么', '巨型方鼎矗立夯土祭坛，鼎身饕餮纹庄严神秘，龟甲在火灼下裂出兆纹。'],
        ['史实依据', '河南安阳殷墟出土十余万片有字甲骨与后母戊鼎，印证《史记·殷本纪》世系高度可信。'],
        ['历史回响', '汉字的血脉自此绵延三千余年从未中断。'],
        ['再看一眼', '阿仓这辆迷你车换上了青铜辐条轮毂。'],
      ],
      links: [['殷墟博物馆', 'https://www.yinxumuseum.com/']],
    },
    {
      label: '牧野之战',
      kind: '战役',
      pos: [0.76, 0.42],
      lead: '周武王联军与商军在牧野决战，商军前徒倒戈，一战终结六百年殷商。',
      sections: [
        ['看什么', '战旗猎猎、檀车奔涌，晨曦刺破东方厚云，周军战车冲开商军阵线。'],
        ['史实依据', '西周早期青铜器「利簋」铭文明确记载“武王征商，唯甲子朝，岁鼎克闻”，与《尚书·牧誓》互证。'],
        ['历史回响', '“天命靡常，惟德是辅”的政治观念自此深植中国历史。'],
        ['再看一眼', '切换上方两个事件节拍，BGM 会从青铜编钟平滑切入牧野战鼓与号角。'],
      ],
      links: [['《尚书·牧誓》', 'https://ctext.org/shang-shu/oath-of-mu/zh']],
    },
  ],
  drawBackground(ctx, { scrollX, param, time }) {
    const battle = Math.max(0, (param - 0.35) / 0.65);
    drawSky(ctx, battle > 0.4
      ? [[0, '#3a2c2b'], [0.55, '#9d5139'], [1, '#d99862']]
      : [[0, '#2a373f'], [0.55, '#596d68'], [1, '#b8a07a']], {
      time,
      celestial: { type: 'sun', x: 880, y: 185 - battle * 45, r: 44, color: battle > 0.4 ? '#f4a464' : '#e6c989', glow: 'rgba(220, 140, 70, 0.35)' },
    });
    drawMountainRange(ctx, scrollX, { baseY: GROUND_Y - 12, amp: 130, freq: 0.003, seed: 2.2, colorTop: '#4c5452', colorBottom: '#2c3334' });

    // 巨型青铜方鼎（后母戊鼎意象）
    ctx.save();
    ctx.translate(310, GROUND_Y - 10);
    ctx.fillStyle = '#3f5f5a';
    ctx.strokeStyle = '#1f302d';
    ctx.lineWidth = 2.2;
    ctx.fillRect(-52, -96, 104, 72);
    ctx.strokeRect(-52, -96, 104, 72);
    // 双立耳与四柱足
    ctx.fillRect(-44, -120, 16, 24);
    ctx.strokeRect(-44, -120, 16, 24);
    ctx.fillRect(28, -120, 16, 24);
    ctx.strokeRect(28, -120, 16, 24);
    [-38, 22].forEach((lx) => {
      ctx.fillRect(lx, -24, 16, 24);
      ctx.strokeRect(lx, -24, 16, 24);
    });
    // 饕餮金纹
    ctx.strokeStyle = '#bfa065';
    ctx.lineWidth = 2;
    ctx.strokeRect(-36, -82, 72, 42);
    ctx.restore();

    // 牧野战旗与商周战车剪影（随 battle 增强）
    if (battle > 0.08) {
      for (let i = 0; i < 4; i++) {
        const bx = 540 + i * 165 + Math.sin(time * 2.2 + i) * 14;
        ctx.save();
        ctx.strokeStyle = '#3c2519';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(bx, GROUND_Y - 6);
        ctx.lineTo(bx - 10, GROUND_Y - 115);
        ctx.stroke();
        const wv = Math.sin(time * 7 + i) * 10;
        ctx.fillStyle = i % 2 === 0 ? '#a62f26' : '#c99742';
        ctx.beginPath();
        ctx.moveTo(bx - 10, GROUND_Y - 112);
        ctx.quadraticCurveTo(bx + 22, GROUND_Y - 118 + wv, bx + 48, GROUND_Y - 100 - wv * 0.6);
        ctx.lineTo(bx + 42, GROUND_Y - 72 - wv * 0.6);
        ctx.lineTo(bx - 8, GROUND_Y - 78);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }
  },
});

// 03 西周 · 礼乐与「宅兹中国」
registerStation({
  id: '03-xizhou',
  act: 1,
  title: '西周 · 礼乐与「宅兹中国」',
  subtitle: 'WESTERN ZHOU · RITES & MUSIC',
  yearLabel: '西周（前1046—前771）',
  region: '镐京 · 洛邑 · 宝鸡',
  mood: 'prosperous',
  tourWeight: 1.0,
  tags: ['周公制礼作乐', '何尊「宅兹中国」', '分封宗法'],
  quote: '宅兹中国，自之乂民。',
  dwell: '周公吐哺，天下归心。何尊底部 122 字铭文中，“中国”二字第一次闪耀在历史长河。',
  audio: { main: '03-xizhou' },
  particles: 'none',
  road: { topColor: '#7d6e59', bottomColor: '#473d30', style: 'stone' },
  hamster: { outfit: 'shang-zhou', wheelStyle: 'bronze', mood: 'serene' },
  defaultParam: 0.55,
  controls: [
    { type: 'range', label: '礼乐钟鸣', minLabel: '静观何尊', maxLabel: '金文亮起 · 编钟和鸣', hint: '拉动展开青铜编钟阵列，点亮何尊铭文「宅兹中国」。' },
  ],
  hotspots: [
    {
      label: '何尊「宅兹中国」',
      kind: '国宝',
      pos: [0.72, 0.44],
      lead: '西周早期青铜器何尊内底铭文“余其宅兹中国”，是目前所见“中国”一词最早的实物见证。',
      sections: [
        ['看什么', '青铜尊腹浮现金色铭文微光，“中”字像飘扬的旌旗，“国”字像执戈护卫的城邦。'],
        ['史实依据', '1963 年陕西宝鸡贾村塬出土何尊，记述周成王营建洛邑（成周）之事。'],
        ['历史回响', '三千年前的“中国”指天下之中的洛阳盆地，日后逐渐生长为整个中华文明的共同称谓。'],
        ['再看一眼', '拖动滑块，编钟依次泛起金色声波涟漪。'],
      ],
      links: [['宝鸡青铜器博物院', 'https://www.bjqtm.com/']],
    },
  ],
  drawBackground(ctx, { scrollX, param, time }) {
    drawSky(ctx, [[0, '#3e5c6b'], [0.55, '#9ab0a8'], [1, '#e8d8b5']], {
      time,
      celestial: { type: 'sun', x: 320, y: 150, r: 46, color: '#f8dfa4', glow: 'rgba(244, 206, 126, 0.4)' },
    });
    drawClouds(ctx, scrollX, 125, 'rgba(255, 250, 238, 0.6)', 4);
    drawMountainRange(ctx, scrollX, { baseY: GROUND_Y - 12, amp: 132, freq: 0.0028, seed: 3.4, colorTop: '#54726d', colorBottom: '#2d4242', mistColor: 'rgba(242,232,208,0.34)' });

    // 悬挂式青铜编钟架
    ctx.save();
    ctx.strokeStyle = '#3d2a1f';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(640, GROUND_Y - 6);
    ctx.lineTo(640, GROUND_Y - 175);
    ctx.lineTo(1060, GROUND_Y - 175);
    ctx.lineTo(1060, GROUND_Y - 6);
    ctx.stroke();

    for (let i = 0; i < 7; i++) {
      const bx = 690 + i * 52;
      const active = param * 7 >= i + 0.3;
      const swing = active ? Math.sin(time * 6 + i) * 4 : 0;
      ctx.fillStyle = active ? '#c6a254' : '#4a6862';
      ctx.strokeStyle = '#23302d';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(bx - 12, GROUND_Y - 168);
      ctx.lineTo(bx + 12, GROUND_Y - 168);
      ctx.lineTo(bx + 18 + swing, GROUND_Y - 108);
      ctx.lineTo(bx - 18 + swing, GROUND_Y - 108);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      if (active) {
        ctx.strokeStyle = `rgba(246, 214, 130, ${0.55})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(bx, GROUND_Y - 138, 22 + Math.sin(time * 5 + i) * 6, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();

    // 天空浮现「宅兹中国」典雅书法意象
    if (param > 0.25) {
      ctx.save();
      ctx.globalAlpha = Math.min(0.85, (param - 0.25) / 0.6);
      ctx.fillStyle = '#f5dfb2';
      ctx.font = '600 44px "Songti SC", "STSong", serif';
      ctx.fillText('宅 兹 中 国', 690, 210);
      ctx.restore();
    }
  },
});

// 04 春秋战国 · 列国纷争与百家争鸣（双阶段）
registerStation({
  id: '04-zhanguo',
  act: 1,
  title: '春秋战国 · 争霸与百家争鸣',
  subtitle: 'WARRING STATES & HUNDRED SCHOOLS',
  yearLabel: '春秋战国（前770—前221）',
  region: '列国 · 稷下学宫 · 蜀地都江堰',
  mood: 'turbulent',
  tourWeight: 1.25,
  tags: ['诸侯兼并', '百家争鸣', '李冰都江堰'],
  quote: '周室微，诸侯力政，争相并；而儒墨道法，各以其道济天下。',
  dwell: '一边是五百年战火兼并、礼崩乐坏；一边是稷下学宫竹简满车、都江堰惠泽千秋的思想与工程井喷。',
  audio: { main: '04-zhanguo' },
  particles: 'paper',
  road: { topColor: '#6c5e4b', bottomColor: '#3b3228', style: 'earth' },
  hamster: { outfit: 'shang-zhou', accessory: 'scroll', wheelStyle: 'wood', mood: 'curious' },
  defaultParam: 0.55,
  controls: [
    { type: 'range', label: '乱世与思辨', minLabel: '列国烽烟战车', maxLabel: '都江堰安澜 · 竹简争鸣', hint: '在战国烽火与百家思想盛世之间切换。' },
    {
      type: 'beats',
      items: [
        { label: '① 列国兼并战火', beatIdx: 0 },
        { label: '② 稷下百家与都江堰', beatIdx: 1 },
      ],
    },
  ],
  beats: [
    { id: 'war', label: '乱世风云 · 诸侯争霸兼并', start: 0, paramThreshold: 0.5, paramTarget: 0.2, mood: 'turbulent', audioId: '04-zhanguo', particles: 'ash' },
    { id: 'schools', label: '文明高光 · 百家争鸣与都江堰', start: 0.5, paramThreshold: 0.5, paramTarget: 0.8, mood: 'prosperous', audioId: '03-xizhou', particles: 'none' },
  ],
  hotspots: [
    {
      label: '稷下学宫与诸子百家',
      kind: '思想',
      pos: [0.34, 0.42],
      lead: '儒、道、墨、法、兵家在动荡的春秋战国纷纷著书立说，奠定了此后两千多年中华思想的底色。',
      sections: [
        ['看什么', '一卷卷竹简随风展开，仁义、自然、兼爱、法治的星火照亮乱世长夜。'],
        ['史实依据', '齐国临淄设稷下学宫，孟子、荀子、邹衍等学者皆曾于此讲学辩难；“百家争鸣”一词源自《汉书·艺文志》。'],
        ['历史回响', '世界史学家称之为人类文明的“轴心时代”。'],
        ['再看一眼', '看战国楚漆器与曾侯乙编钟，战火从未阻断工艺与艺术的巅峰创造。'],
      ],
      links: [['《汉书·艺文志》', 'https://ctext.org/han-shu/yi-wen-zhi/zh']],
    },
    {
      label: '李冰都江堰',
      kind: '工程',
      pos: [0.76, 0.52],
      lead: '秦昭王时期蜀郡太守李冰父子因势利导修筑都江堰，令成都平原化为“天府之国”。',
      sections: [
        ['看什么', '鱼嘴分水堤将岷江一分为二，外江排沙、内江灌溉，无坝引水浑然天成。'],
        ['史实依据', '《史记·河渠书》载“蜀守冰凿离碓，辟沫水之害，穿二江成都之中”。'],
        ['历史回响', '两千两百多年过去，都江堰至今仍在造福千万亩良田。'],
        ['再看一眼', '顺势而为的治水智慧，与秦以后倚重蜀地粮草一统六国息息相关。'],
      ],
      links: [['《史记·河渠书》', 'https://ctext.org/shiji/he-qu-shu/zh']],
    },
  ],
  drawBackground(ctx, { scrollX, param, time }) {
    const peace = Math.max(0, Math.min(1, param));
    drawSky(ctx, peace > 0.5
      ? [[0, '#456b7d'], [0.55, '#a2bec2'], [1, '#e8dec5']]
      : [[0, '#403436'], [0.55, '#965c45'], [1, '#d6a476']], {
      time,
      celestial: { type: 'sun', x: 930, y: 165, r: 44, color: peace > 0.5 ? '#f9e0a6' : '#e58d58', glow: 'rgba(230, 140, 74, 0.35)' },
    });
    drawMountainRange(ctx, scrollX, { baseY: GROUND_Y - 12, amp: 148, freq: 0.003, seed: 4.5, colorTop: peace > 0.5 ? '#48726b' : '#504546', colorBottom: '#293536' });

    // 江水与都江堰鱼嘴分水
    ctx.fillStyle = peace > 0.5 ? '#3f7c86' : '#4a5a63';
    ctx.fillRect(620, GROUND_Y - 72, 660, 72);
    ctx.fillStyle = '#8b775c';
    ctx.beginPath();
    ctx.moveTo(760, GROUND_Y - 72);
    ctx.lineTo(845, GROUND_Y - 58);
    ctx.lineTo(760, GROUND_Y - 24);
    ctx.closePath();
    ctx.fill();

    // 展开飘浮的巨幅竹简卷轴
    for (let i = 0; i < 9; i++) {
      const sx = 240 + i * 24;
      const sy = 260 + Math.sin(time * 1.8 + i * 0.5) * 6;
      ctx.fillStyle = '#d4b47c';
      ctx.strokeStyle = '#5c4223';
      ctx.lineWidth = 1.2;
      ctx.fillRect(sx, sy, 18, 128);
      ctx.strokeRect(sx, sy, 18, 128);
    }

    drawTree(ctx, 1180, GROUND_Y - 6, { type: 'pine', scale: 1.05 });
  },
});
