// 第五幕 · 千年变局、战火与觉醒（21 晚清 ~ 24 抗战与 1945 胜利）
import { registerStation } from '../../core/registry.js';
import { drawSky, drawClouds, drawMountainRange, drawGreatWall, drawPalace, drawAncientShip, drawTree } from '../../engine/painter.js';
import { STAGE_W, GROUND_Y } from '../../engine/viewport.js';

// 21 晚清变局 · 硝烟、甲午与京张铁轨（双阶段 + 铁轨人字形爬坡手感！）
registerStation({
  id: '21-wanqing',
  act: 5,
  title: '晚清变局 · 甲午风云与京张铁轨',
  subtitle: 'LATE QING · 1840 TO JINGZHANG RAILWAY',
  yearLabel: '晚清（1840—1911）',
  region: '虎门 · 黄海 · 北京青龙桥京张铁路',
  mood: 'turbulent',
  tourWeight: 1.35,
  tags: ['鸦片与甲午国殇', '京张铁路', '人字形爬坡'],
  quote: '三千年未有之大变局；各出所学，各尽所知，使国家富强不受外侮。',
  dwell: '鸦片硝烟与甲午海战击碎了天朝旧梦；在深重屈辱中，1909年詹天佑建成中国人自主设计的首条干线铁路——京张铁路。',
  audio: { main: '21-wanqing' },
  particles: 'ash',
  road: { topColor: '#5c5550', bottomColor: '#2d2927', style: 'rail' },
  slope: (p) => 0.18 - p * 0.08, // 京张铁路爬坡坡度感！
  hamster: { outfit: 'late-qing-eng', cloak: true, lantern: true, wheelStyle: 'rubber', mood: 'brave' },
  defaultParam: 0.65,
  controls: [
    { type: 'range', label: '甲午硝烟 → 京张自强', minLabel: '甲午海战风云', maxLabel: '京张人字形铁轨爬坡', hint: '拉动体验仓鼠与蒸汽机车在浓雾中沿京张铁路青龙桥“人”字形线路奋力爬坡！' },
    {
      type: 'beats',
      items: [
        { label: '① 鸦片与甲午国殇', beatIdx: 0 },
        { label: '② 京张铁路自强', beatIdx: 1 },
      ],
    },
  ],
  beats: [
    { id: 'jiawu', label: '近代国殇 · 鸦片战争与甲午海战', start: 0, paramThreshold: 0.5, paramTarget: 0.2, mood: 'turbulent', audioId: '21-wanqing', particles: 'ash' },
    { id: 'rail', label: '艰难求索 · 1909 京张铁路人字形爬坡', start: 0.5, paramThreshold: 0.5, paramTarget: 0.82, mood: 'turbulent', audioId: '21-wanqing', particles: 'dust' },
  ],
  hotspots: [
    {
      label: '鸦片战争与甲午海战',
      kind: '战役',
      pos: [0.3, 0.46],
      lead: '1840 年鸦片战争打开国门，1894 年甲午黄海海战北洋水师悲壮折戟，民族危机空前深重。',
      sections: [
        ['看什么', '阴云压海的黄海波涛上，铁甲舰冒着浓烟前行，铭记邓世昌与致远舰的决绝。'],
        ['史实依据', '《马关条约》与《辛丑条约》接踵而至，古老中国跌入半殖民地半封建深渊。'],
        ['历史回响', '正是在最沉痛的屈辱中，无数仁人志士开始睁眼看世界、寻找救亡图存之路。'],
        ['再看一眼', '阿仓的黄铜小护目镜，是向中国近代铁路与工程先驱致敬。'],
      ],
      links: [['中国甲午战争博物院', 'https://www.jiawuzhanzheng.org/']],
    },
    {
      label: '京张铁路人字形爬坡（1909）',
      kind: '工程',
      pos: [0.74, 0.48],
      lead: '面对西方嘲讽“能修京张铁路的中国工程师尚未出生”，詹天佑创造性设计“人”字形折返线提前两年通车。',
      sections: [
        ['看什么', '蒸汽机车喷吐白汽，阿仓和迷你胖胎车顺着铁轨斜坡奋力向上蹬行！'],
        ['史实依据', '詹天佑在青龙桥利用“人”字形线路与双机车前拉后推，攻克关沟段 33‰ 极陡坡度，并凿通八达岭隧道。'],
        ['历史回响', '从秦朝“车同轨”的土道，到晚清自主修筑的铁轨，中国人的车轮从未停止向前。'],
        ['再看一眼', '长按踩踏，感受阿仓爬坡时车体微微倾斜、小短腿使劲蹬车的力量感！'],
      ],
      links: [['詹天佑纪念馆', 'https://www.crtmuseum.com/']],
    },
  ],
  drawBackground(ctx, { scrollX, param, time }) {
    const rail = Math.max(0, (param - 0.35) / 0.65);
    drawSky(ctx, [[0, '#2a3038'], [0.52, '#5c6268'], [1, '#a89f92']], {
      time,
      celestial: { type: 'sun', x: 960, y: 170, r: 40, color: '#e5c898', glow: 'rgba(220, 178, 118, 0.3)' },
    });
    drawMountainRange(ctx, scrollX, { baseY: GROUND_Y - 12, amp: 155, freq: 0.003, seed: 21.3, colorTop: '#474c52', colorBottom: '#26292e' });

    // 黄海浪涛与铁甲舰（前半）
    if (rail < 0.85) {
      ctx.save();
      ctx.globalAlpha = 1 - rail * 0.75;
      ctx.fillStyle = '#2d3f4d';
      ctx.fillRect(0, GROUND_Y - 82, 540, 82);
      drawAncientShip(ctx, 260, GROUND_Y - 62, { scale: 0.95, hullColor: '#383d42', sailColor: '#8a8e92', sails: 2, fireGlow: 0.55, time });
      ctx.restore();
    }

    // 京张铁路青龙桥蒸汽机车与白汽（后半）
    if (rail > 0.15) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, rail * 1.25);
      const tx = 840 - ((time * 18) % 90);
      const ty = GROUND_Y - 8;
      // 机车车体
      ctx.fillStyle = '#2c3034';
      ctx.fillRect(tx - 80, ty - 62, 110, 42);
      ctx.fillRect(tx + 20, ty - 78, 42, 58);
      ctx.fillStyle = '#5c241e';
      ctx.fillRect(tx - 72, ty - 20, 102, 12);
      // 烟囱与喷涌蒸汽
      ctx.fillStyle = '#232629';
      ctx.fillRect(tx + 32, ty - 104, 16, 28);
      for (let i = 0; i < 5; i++) {
        const rise = ((time * 48 + i * 24) % 110);
        ctx.fillStyle = `rgba(235, 238, 240, ${(1 - rise / 110) * 0.65 * rail})`;
        ctx.beginPath();
        ctx.arc(tx + 40 - rise * 0.65, ty - 108 - rise * 0.55, 10 + rise * 0.16, 0, Math.PI * 2);
        ctx.fill();
      }
      // 车头微亮黄灯
      const hl = ctx.createRadialGradient(tx + 68, ty - 52, 2, tx + 68, ty - 52, 65);
      hl.addColorStop(0, 'rgba(255, 224, 130, 0.85)');
      hl.addColorStop(1, 'rgba(255, 200, 90, 0)');
      ctx.fillStyle = hl;
      ctx.beginPath();
      ctx.arc(tx + 68, ty - 52, 65, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  },
});

// 22 辛亥革命与民初风云 · 共和初曙
registerStation({
  id: '22-xinhai',
  act: 5,
  title: '辛亥与民初 · 共和初曙',
  subtitle: 'XINHAI REVOLUTION · 1911',
  yearLabel: '1911 — 1920s',
  region: '武昌 · 南京 · 上海石库门',
  mood: 'turbulent',
  tourWeight: 1.15,
  tags: ['武昌起义', '终结两千年帝制', '有轨电车与石库门'],
  quote: '世界潮流，浩浩荡荡，顺之则昌，逆之则亡。',
  dwell: '1911 年武昌枪响终结中国两千多年封建帝制；民初虽军阀混战动荡，有轨电车、石库门与新思想已不可阻挡。',
  audio: { main: '22-xinhai' },
  particles: 'none',
  road: { topColor: '#6c6660', bottomColor: '#3a3633', style: 'rail' },
  hamster: { outfit: 'minguo-student', wheelStyle: 'rubber', mood: 'brave' },
  defaultParam: 0.55,
  controls: [
    { type: 'range', label: '旧瓦换新灯', minLabel: '武昌首义晨光', maxLabel: '民初电车与石库门街景', hint: '拉动看老式叮当电车驶过石库门街巷，旧帝制退场，共和新风吹来。' },
  ],
  hotspots: [
    {
      label: '辛亥革命与共和肇始',
      kind: '革命',
      pos: [0.68, 0.44],
      lead: '1911 年 10 月 10 日武昌起义爆发，1912 年元旦孙中山在南京就任临时大总统，建立中华民国。',
      sections: [
        ['看什么', '拱券石库门与老式有轨电车并立街头，铁轨与电线杆勾勒出百年前的中国城市轮廓。'],
        ['史实依据', '《中华民国临时约法》确立主权在民原则；此后虽历经袁世凯称帝与军阀混战，民主共和观念已深入人心。'],
        ['历史回响', '剪辫易服、改称“先生”“君”，社会风气焕然一新。'],
        ['再看一眼', '阿仓也换上民国学生装与迎风飘动的小围巾。'],
      ],
      links: [['辛亥革命博物院', 'https://www.1911museum.cn/']],
    },
  ],
  drawBackground(ctx, { scrollX, param, time }) {
    const lit = Math.max(0, Math.min(1, param));
    drawSky(ctx, [[0, '#3c4e64'], [0.55, '#9d8c7c'], [1, '#e8cba2']], {
      time,
      celestial: { type: 'sun', x: 280, y: 165, r: 44, color: '#f8dfb2', glow: 'rgba(244, 198, 128, 0.35)' },
    });
    drawMountainRange(ctx, scrollX, { baseY: GROUND_Y - 12, amp: 100, freq: 0.0028, seed: 22.1, colorTop: '#5c626d', colorBottom: '#353a44' });

    // 上海石库门联排建筑剪影
    for (let i = 0; i < 4; i++) {
      const bx = 600 + i * 150;
      ctx.fillStyle = '#7c6858';
      ctx.strokeStyle = '#332a24';
      ctx.lineWidth = 1.8;
      ctx.fillRect(bx, GROUND_Y - 175, 138, 168);
      ctx.strokeRect(bx, GROUND_Y - 175, 138, 168);
      // 石库门山花与红砖拱门
      ctx.fillStyle = '#9c4c3c';
      ctx.fillRect(bx + 18, GROUND_Y - 125, 102, 24);
      ctx.fillStyle = lit > 0.35 ? '#ffda86' : '#3a322d';
      ctx.beginPath();
      ctx.arc(bx + 69, GROUND_Y - 58, 28, Math.PI, 0);
      ctx.lineTo(bx + 97, GROUND_Y - 6);
      ctx.lineTo(bx + 41, GROUND_Y - 6);
      ctx.closePath();
      ctx.fill();
    }

    // 老式有轨电车驶过街头
    const tramX = 180 + ((time * 24) % 240);
    ctx.fillStyle = '#385c4a';
    ctx.strokeStyle = '#222b26';
    ctx.lineWidth = 2;
    ctx.fillRect(tramX, GROUND_Y - 102, 130, 62);
    ctx.strokeRect(tramX, GROUND_Y - 102, 130, 62);
    ctx.fillStyle = '#f5dea2';
    for (let w = 0; w < 4; w++) {
      ctx.fillRect(tramX + 12 + w * 28, GROUND_Y - 90, 22, 24);
    }
  },
});

// 23 五四觉醒 · 青春呐喊（1919）
registerStation({
  id: '23-wusi',
  act: 5,
  title: '五四觉醒 · 青春呐喊',
  subtitle: 'MAY FOURTH MOVEMENT · 1919',
  yearLabel: '1919 年 5 月 4 日',
  region: '北京 · 北京大学红楼与街头',
  mood: 'dawn',
  tourWeight: 1.2,
  tags: ['五四运动', '北大红楼', '民主与科学'],
  quote: '外争主权，内除国贼！以青春之我，创建青春之家庭，青春之国家。',
  dwell: '1919 年五四运动爆发，新文化与爱国浪潮席卷全国；铅字号外随风飞扬，沉睡的东方雄狮就此睁眼。',
  audio: { main: '23-wusi' },
  particles: 'paper',
  road: { topColor: '#7c766e', bottomColor: '#423f3b', style: 'stone' },
  hamster: { outfit: 'minguo-student', wheelStyle: 'rubber', mood: 'brave' },
  defaultParam: 0.65,
  controls: [
    { type: 'range', label: '号外纷飞', minLabel: '暗夜将尽', maxLabel: '铅字号外满街 · 青春破晓', hint: '拉动加速飘飞《新青年》与号外传单，迎向东方破晓微光。' },
  ],
  hotspots: [
    {
      label: '北京大学红楼与五四运动',
      kind: '觉醒',
      pos: [0.66, 0.42],
      lead: '巴黎和会外交失败引发 1919 年 5 月 4 日北京青年学生游行，随后上海工人罢工、商人罢市，掀起彻底反帝反封建爱国浪潮。',
      sections: [
        ['看什么', '红砖砌就的北大红楼沐浴在清晨微光中，满天铅字传单与号外迎风飞扬。'],
        ['史实依据', '李大钊在《新青年》发表《青春》，陈独秀力倡“德先生（民主）与赛先生（科学）”，两年后，一个崭新的政党在上海宣告诞生。'],
        ['历史回响', '这是中国新民主主义革命的开端，一代青年挺身而出，为古老民族注入全新生命力。'],
        ['再看一眼', '满天飞舞的纸页与东汉“蔡侯纸”遥相呼应——纸张承载的已是对现代中国的热望。'],
      ],
      links: [['北大红楼纪念馆', 'https://www.bdhlmuseum.cn/']],
    },
  ],
  drawBackground(ctx, { scrollX, param, time }) {
    const dawn = Math.max(0, Math.min(1, param));
    drawSky(ctx, [[0, '#334d70'], [0.52, '#a67462'], [1, '#f2c48d']], {
      time,
      celestial: { type: 'sun', x: 960, y: 200 - dawn * 45, r: 50, color: '#ffe6a8', glow: 'rgba(255, 206, 120, 0.5)' },
    });
    drawClouds(ctx, scrollX, 128, 'rgba(255, 238, 215, 0.55)', 5);

    // 北京大学红砖红楼（四层经典建筑）
    const bx = 720;
    const by = GROUND_Y - 12;
    ctx.fillStyle = '#9a3b30';
    ctx.strokeStyle = '#3d1c18';
    ctx.lineWidth = 2;
    ctx.fillRect(bx - 180, by - 205, 360, 205);
    ctx.strokeRect(bx - 180, by - 205, 360, 205);
    // 拱形排窗
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 7; col++) {
        const wx = bx - 152 + col * 48;
        const wy = by - 180 + row * 56;
        ctx.fillStyle = dawn > 0.4 ? 'rgba(255, 224, 148, 0.85)' : '#3a2422';
        ctx.fillRect(wx, wy, 28, 36);
      }
    }
    ctx.fillStyle = '#5c2d26';
    ctx.fillRect(bx - 188, by - 216, 376, 14);

    drawTree(ctx, 210, GROUND_Y - 6, { type: 'willow', scale: 1.0 });
  },
});

// 24 烽火长城与 1945 胜利 · 绝境新生（双阶段：抗战烽火 → 1945 胜利破晓！）
registerStation({
  id: '24-kangzhan',
  act: 5,
  title: '烽火长城与 1945 胜利 · 绝境新生',
  subtitle: 'WAR OF RESISTANCE & 1945 VICTORY',
  yearLabel: '1931 / 1937 — 1945',
  region: '卢沟桥 · 台儿庄 · 西南联大 · 延安宝塔山',
  mood: 'turbulent',
  tourWeight: 1.45,
  tags: ['卢沟桥与长城抗战', '西南联大弦歌不辍', '1945 抗战胜利'],
  quote: '万里长城永不倒；刚毅坚卓，弦歌不辍；1945 浴火重生！',
  dwell: '十四年浴火抗战，卢沟桥石狮与弹痕长城见证民族脊梁，西南联大茅草棚与延安窑洞灯火不灭，终迎 1945 破晓凯旋！',
  audio: { main: '24-kangzhan' },
  particles: 'ash',
  road: { topColor: '#6c6258', bottomColor: '#3a332d', style: 'stone' },
  hamster: { outfit: 'minguo-student', skin: 'war-sorrow', cloak: false, lantern: true, wheelStyle: 'rubber', mood: 'sad' },
  defaultParam: 0.22,
  controls: [
    { type: 'range', label: '烽火长城 → 1945 破晓', minLabel: '十四年浴火抗战 · 山河同悲', maxLabel: '1945 抗战胜利破晓', hint: '第三次重逢长城！先在苍凉残阳与长城烽火中铭记十四年艰苦牺牲，再拖向右侧迎来 1945 胜利破晓。' },
    {
      type: 'beats',
      items: [
        { label: '① 烽火长城 · 十四年抗战', beatIdx: 0 },
        { label: '② 1945 胜利破晓', beatIdx: 1 },
      ],
    },
  ],
  beats: [
    { id: 'resist', label: '民族危亡 · 卢沟桥、烽火长城与十四年艰苦抗战', start: 0, paramThreshold: 0.52, paramTarget: 0.22, mood: 'turbulent', hamsterSkin: 'war-sorrow', audioId: '24-kangzhan', particles: 'ash' },
    { id: 'win', label: '历史凯旋 · 1945 抗战胜利东方破晓', start: 0.52, paramThreshold: 0.52, paramTarget: 0.85, mood: 'dawn', hamsterSkin: 'war-sorrow', audioId: '24-victory', particles: 'doves' },
  ],
  hotspots: [
    {
      label: '第三次重逢长城 · 全民族抗战',
      kind: '战役',
      pos: [0.3, 0.44],
      lead: '从秦夯土长城、明青砖长城，到 1933 长城抗战与 1937 卢沟桥全民族抗战，长城已化作民族不屈的精神图腾。',
      sections: [
        ['看什么', '长城在炮火硝烟中巍然屹立，山巅延安宝塔山一孔孔窑洞点亮温暖的希望灯火。'],
        ['史实依据', '1937 年七七事变后全民族抗战爆发，正面战场与敌后战场相互配合，付出超过 3500 万军民伤亡的惨烈代价。'],
        ['历史回响', '西南联大在防空洞与茅草屋中培养出两位诺贝尔奖得主与百余位院士；延安宝塔成为一代青年的灯塔。'],
        ['再看一眼', '把滑块滑向右侧，1945 年 8 月 15 日日本宣布无条件投降，漫长黑夜终见破晓金光！'],
      ],
      links: [['中国人民抗日战争纪念馆', 'https://www.1937china.com/']],
    },
  ],
  drawBackground(ctx, { scrollX, param, time }) {
    const dawn = Math.max(0, (param - 0.4) / 0.6);
    drawSky(ctx, dawn > 0.35
      ? [[0, '#2a5680'], [0.5, '#c47856'], [1, '#f6d294']]
      : [[0, '#1c1d24'], [0.52, '#4a302c'], [1, '#8d4834']], {
      stars: dawn > 0.5 ? 6 : 30,
      time,
      celestial: { type: 'sun', x: 960, y: 205 - dawn * 70, r: 52, color: dawn > 0.4 ? '#ffe6a4' : '#d85a38', glow: 'rgba(244, 152, 76, 0.5)' },
    });
    drawMountainRange(ctx, scrollX, { baseY: GROUND_Y - 12, amp: 158, freq: 0.0029, seed: 5.1, colorTop: dawn > 0.4 ? '#5e6b73' : '#353238', colorBottom: '#222026' });

    // 第三次重逢长城（弹痕与烽火版）
    drawGreatWall(ctx, scrollX, { era: 'war', baseY: GROUND_Y - 74, smoke: Math.max(0.05, (1 - dawn) * 0.75), time });

    // 延安宝塔山九层宝塔与窑洞灯火
    const tx = 950;
    const ty = GROUND_Y - 128;
    ctx.fillStyle = '#5c4236';
    ctx.beginPath();
    ctx.moveTo(tx - 26, ty + 60);
    ctx.lineTo(tx - 14, ty - 68);
    ctx.lineTo(tx + 14, ty - 68);
    ctx.lineTo(tx + 26, ty + 60);
    ctx.closePath();
    ctx.fill();
    // 窑洞微暖灯火（黑夜中最动人，破晓时融入晨光）
    for (let i = 0; i < 4; i++) {
      const kx = 820 + i * 74;
      const ky = GROUND_Y - 64 - (i % 2) * 22;
      ctx.fillStyle = '#2d221d';
      ctx.beginPath();
      ctx.arc(kx, ky, 10, Math.PI, 0);
      ctx.lineTo(kx + 10, ky + 14);
      ctx.lineTo(kx - 10, ky + 14);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 214, 118, 0.85)';
      ctx.fillRect(kx - 6, ky + 1, 12, 10);
    }
  },
});
