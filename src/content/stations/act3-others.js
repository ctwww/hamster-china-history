// 第三幕其余站点（11 隋 · 12 贞观 · 15 北宋汴京与靖康 · 16 南宋海丝与元青花）
import { registerStation } from '../../core/registry.js';
import { drawSky, drawClouds, drawMountainRange, drawAncientShip, drawTree, drawPalace } from '../../engine/painter.js';
import { STAGE_W, GROUND_Y } from '../../engine/viewport.js';

// 11 隋 · 运河千帆与隋末烽烟（双阶段）
registerStation({
  id: '11-sui',
  act: 3,
  title: '隋 · 运河千帆与隋末烽烟',
  subtitle: 'SUI DYNASTY · GRAND CANAL',
  yearLabel: '隋（581—618）',
  region: '洛阳 · 扬州大运河 · 赵州桥',
  mood: 'prosperous',
  tourWeight: 1.15,
  tags: ['隋唐大运河', '赵州桥', '隋末群雄起义'],
  quote: '尽道隋亡为此河，至今千里赖通波。',
  dwell: '隋开大运河连通南北经济命脉，李春造赵州桥历经千年不倒；然急政劳民引发隋末起义，三十八载二世而亡。',
  audio: { main: '11-sui' },
  particles: 'none',
  road: { topColor: '#7c7462', bottomColor: '#464034', style: 'stone' },
  hamster: { outfit: 'tang-robe', wheelStyle: 'classic', mood: 'curious' },
  defaultParam: 0.35,
  controls: [
    { type: 'range', label: '运河千帆 → 隋末烽烟', minLabel: '大运河千帆竞发', maxLabel: '隋末群雄烽火', hint: '前半是垂柳帆影与赵州石拱，滑向后半感受大业末年瓦岗烽烟。' },
    {
      type: 'beats',
      items: [
        { label: '① 大运河与赵州桥', beatIdx: 0 },
        { label: '② 隋末动乱烽烟', beatIdx: 1 },
      ],
    },
  ],
  beats: [
    { id: 'canal', label: '工程奇迹 · 大运河与安济桥', start: 0, paramThreshold: 0.5, paramTarget: 0.22, mood: 'prosperous', audioId: '11-sui', particles: 'none' },
    { id: 'revolt', label: '末年动乱 · 瓦岗起义与二世而亡', start: 0.5, paramThreshold: 0.5, paramTarget: 0.82, mood: 'turbulent', audioId: '04-zhanguo', particles: 'ash' },
  ],
  hotspots: [
    {
      label: '大运河与赵州桥',
      kind: '工程',
      pos: [0.42, 0.56],
      lead: '公元 605 年起隋炀帝征发民夫开凿大运河；同期工匠李春设计建造世界现存最古老敞肩石拱桥——赵州桥。',
      sections: [
        ['看什么', '单孔大石拱两侧各有两个小敞肩拱，既减轻自重又利泄洪，河面千帆穿梭。'],
        ['史实依据', '赵州桥距今已逾 1400 年，经历多次大洪水与地震依然屹立；大运河成为唐宋以后维系帝国统一的经济大动脉。'],
        ['历史回响', '唐代诗人皮日休评价大运河：“在隋之民不胜其害也，在唐之民不胜其利也。”'],
        ['再看一眼', '滑向后半段，急政过度透支民力导致的烽烟，正是历史周期律的深刻教训。'],
      ],
      links: [['《隋书·炀帝纪》', 'https://ctext.org/wiki.pl?if=gb&res=541858']],
    },
  ],
  drawBackground(ctx, { scrollX, param, time }) {
    const smoke = Math.max(0, (param - 0.45) / 0.55);
    drawSky(ctx, smoke > 0.3
      ? [[0, '#443536'], [0.55, '#a86246'], [1, '#dda474']]
      : [[0, '#558296'], [0.55, '#b2ced0'], [1, '#ebe3cc']], { time });

    drawMountainRange(ctx, scrollX, { baseY: GROUND_Y - 12, amp: 120, freq: 0.0028, seed: 11.1, colorTop: '#587470', colorBottom: '#354a4a' });

    // 运河碧水与赵州桥敞肩石拱
    ctx.fillStyle = smoke > 0.3 ? '#4c5c63' : '#4a858f';
    ctx.fillRect(0, GROUND_Y - 76, STAGE_W, 76);

    ctx.fillStyle = '#b9ad99';
    ctx.strokeStyle = '#4e473c';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(640, GROUND_Y - 76);
    ctx.lineTo(640, GROUND_Y - 134);
    ctx.quadraticCurveTo(860, GROUND_Y - 178, 1080, GROUND_Y - 134);
    ctx.lineTo(1080, GROUND_Y - 76);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 运河帆船
    drawAncientShip(ctx, 210 + Math.sin(time * 0.8) * 28, GROUND_Y - 56, { scale: 0.85, sails: 2, time });
    drawAncientShip(ctx, 470 - Math.sin(time * 0.7) * 24, GROUND_Y - 62, { scale: 1.0, sails: 2, time });

    if (smoke > 0.2) {
      [780, 1020].forEach((sx) => {
        for (let k = 0; k < 4; k++) {
          const r = ((time * 30 + k * 24) % 110);
          ctx.fillStyle = `rgba(48, 36, 30, ${(1 - r / 110) * smoke * 0.55})`;
          ctx.beginPath();
          ctx.arc(sx, GROUND_Y - 120 - r, 14 + r * 0.2, 0, Math.PI * 2);
          ctx.fill();
        }
      });
    }
  },
});

// 12 贞观 · 玄奘西行（627 年秋晨长安西门外十里长亭的送别定格）
registerStation({
  id: '12-zhenguan',
  act: 3,
  title: '贞观 · 玄奘西行',
  subtitle: 'ZHENGUAN ERA · XUANZANG',
  yearLabel: '唐贞观元年（627）秋',
  region: '长安西门外十里长亭',
  mood: 'prosperous',
  tourWeight: 1.1,
  tags: ['玄奘西行', '贞观之治', '粟特商队'],
  quote: '以铜为镜，可以正衣冠；以史为镜，可以知兴替。',
  dwell: '贞观元年秋晨，长安西门外十里长亭：年轻高僧玄奘背负经笈、拄锡杖迈向西方却回眸望城，老僧居士捧干粮相送，粟特驼队招手相邀，魏徵与房玄龄在城垣旁远眺目送——一个同时向佛路与丝路敞开的大唐清晨。',
  audio: { main: '12-zhenguan' },
  particles: 'dust',
  road: { topColor: '#9c7d58', bottomColor: '#5c462f', style: 'stone' },
  hamster: { skin: 'sui-tang', outfit: 'tang-robe', accessory: 'scroll', wheelStyle: 'classic', mood: 'curious' },
  defaultParam: 0.55,
  controls: [
    { type: 'range', label: '西行万里', minLabel: '城下送别', maxLabel: '西望流沙', hint: '拖动跟随玄奘回眸的视线，从长安城垣与十里长亭，望向官道尽头的玉门关与大漠流沙。' },
  ],
  hotspots: [
    {
      label: '西出长安的玄奘法师',
      kind: '人物',
      pos: [0.2078, 0.3],
      anchor: { layer: 'cast', x: 1330, y: 0.3, patrolId: 'xuanzang-pilgrim' },
      lead: '贞观元年秋晨，玄奘背负经笈、拄锡杖出长安西门，迈向西方却回眸望城；历时十七年游学天竺，口述成《大唐西域记》。',
      sections: [
        ['看什么', '玄奘剃光头顶披浅赭灰袈裟，负竹经笈与伞盖、右手拄锡杖，身体迈向右方、回眸望向左后方的长安城楼。'],
        ['史实依据', '《大唐西域记》成为今天研究七世纪中亚与印度历史最珍贵的文献之一。'],
        ['历史回响', '唐太宗“水能载舟，亦能覆舟”的警醒，正是吸取隋亡教训换来的盛世密码。'],
        ['再看一眼', '注意阿仓背上的行囊，像极了玄奘西行背负的竹编经笈。'],
      ],
      links: [['大雁塔 · 西安博物院', 'https://www.xabwy.com/']],
    },
  ],
  drawBackground(ctx, { scrollX, param, time }) {
    drawSky(ctx, [[0, '#4a6f8c'], [0.52, '#d19b66'], [1, '#f3d8a4']], {
      time,
      celestial: { type: 'sun', x: 280 + param * 120, y: 155, r: 48, color: '#ffdfa0', glow: 'rgba(246, 186, 98, 0.45)' },
    });
    drawMountainRange(ctx, scrollX, { baseY: GROUND_Y - 12, amp: 138, freq: 0.0027, seed: 12.2, colorTop: '#7a6c5a', colorBottom: '#473d34' });

    // 慈恩寺七层方形大雁塔
    ctx.save();
    ctx.translate(860, GROUND_Y - 10);
    for (let i = 0; i < 7; i++) {
      const w = 104 - i * 10;
      const h = 28;
      const y = -i * 29;
      ctx.fillStyle = '#b48a5c';
      ctx.strokeStyle = '#4a3522';
      ctx.lineWidth = 1.6;
      ctx.fillRect(-w / 2, y - h, w, h);
      ctx.strokeRect(-w / 2, y - h, w, h);
      // 简练叠涩出檐
      ctx.fillStyle = '#735334';
      ctx.fillRect(-w / 2 - 6, y - h - 4, w + 12, 5);
    }
    ctx.beginPath();
    ctx.moveTo(-26, -206);
    ctx.lineTo(0, -230);
    ctx.lineTo(26, -206);
    ctx.closePath();
    ctx.fillStyle = '#c99b4a';
    ctx.fill();
    ctx.restore();
  },
});

// 15 北宋 · 汴京烟火与靖康风雪（极致双阶段盛世→风雪反差！）
registerStation({
  id: '15-beisong',
  act: 3,
  title: '北宋 · 汴京烟火与靖康风雪',
  subtitle: 'NORTHERN SONG · BIANJING TO JINGKANG',
  yearLabel: '北宋—靖康（960—1127）',
  region: '东京汴梁（开封）· 郾城',
  mood: 'turbulent',
  tourWeight: 1.4,
  tags: ['清明上河图', '夜市与活字', '靖康之变'],
  quote: '暖风熏得游人醉 → 靖康耻，犹未雪；臣子恨，何时灭！',
  dwell: '前半是《清明上河图》虹桥夜市、活字印刷与天青宋瓷的极致风雅；靖康元年一场大雪，繁华骤碎。',
  audio: { main: '15-beisong' },
  particles: 'snow',
  road: { topColor: '#6c645c', bottomColor: '#383430', style: 'stone' },
  hamster: { outfit: 'song-lanshan', cloak: true, lantern: true, wheelStyle: 'classic', mood: 'sad' },
  defaultParam: 0.65,
  controls: [
    { type: 'range', label: '汴京华灯 → 靖康风雪', minLabel: '清明上河 · 汴京夜市', maxLabel: '靖康大雪 · 山河破碎', hint: '先赏《东京梦华录》的汴京虹桥夜市，再拖入漫天大雪感受靖康之变的沧桑剧痛。' },
    {
      type: 'beats',
      items: [
        { label: '① 汴京烟火与活字', beatIdx: 0 },
        { label: '② 靖康风雪与抗金', beatIdx: 1 },
      ],
    },
  ],
  beats: [
    { id: 'bianjing', label: '风雅盛世 · 《清明上河图》与活字印刷', start: 0, paramThreshold: 0.5, paramTarget: 0.18, mood: 'prosperous', audioId: '15-beisong', particles: 'none' },
    { id: 'jingkang', label: '沧桑剧变 · 靖康之变与岳家军抗金', start: 0.5, paramThreshold: 0.5, paramTarget: 0.85, mood: 'turbulent', audioId: '15-jingkang', particles: 'snow' },
  ],
  hotspots: [
    {
      label: '汴京虹桥与夜市',
      kind: '风貌',
      pos: [0.36, 0.5],
      lead: '北宋打破了唐代封闭的里坊制，取消宵禁，汴京夜市通宵达旦、瓦舍勾栏百戏纷呈。',
      sections: [
        ['看什么', '拱形木构虹桥飞跨汴河，两岸茶肆酒旗招展，阿仓戴着东坡巾穿行其间。'],
        ['史实依据', '张择端《清明上河图》与孟元老《东京梦华录》真实记录了这座百万人口大都会；沈括《梦溪笔谈》记载平民毕昇发明泥活字。'],
        ['历史回响', '陈寅恪先生曾言：“华夏民族之文化，历数千载之演进，造极于赵宋之世。”'],
        ['再看一眼', '把滑块滑向右侧，同一座汴京瞬间大雪纷飞，天青色骤冷。'],
      ],
      links: [['《东京梦华录》', 'https://ctext.org/wiki.pl?if=gb&res=586942']],
    },
    {
      label: '靖康之变（1127）',
      kind: '国殇',
      pos: [0.74, 0.36],
      lead: '靖康二年金军南下破汴京，徽钦二帝被俘北去，北宋骤亡，史称“靖康之耻”。',
      sections: [
        ['看什么', '风雪覆盖了昔日的繁华酒楼与虹桥，宋室南渡，岳飞等将领在风雪中高举抗金旌旗。'],
        ['史实依据', '《宋史》载靖康二年四月金人挟徽钦二帝及皇室百官数千人北迁；此后岳飞四次北伐、郾城大捷。'],
        ['历史回响', '这场巨变让宋代文化从明朗享乐转向深沉悲壮，也彻底确立了中国经济文化重心南移。'],
        ['再看一眼', '切换两个事件节拍，配乐会从古筝梆笛平滑淡入寒风洞箫与悲壮二胡。'],
      ],
      links: [['《宋史·岳飞传》', 'https://ctext.org/wiki.pl?if=gb&res=92456']],
    },
  ],
  drawBackground(ctx, { scrollX, param, time }) {
    const snow = Math.max(0, (param - 0.35) / 0.65);
    drawSky(ctx, snow > 0.3
      ? [[0, '#323a44'], [0.52, '#7c8791'], [1, '#c7cfd4']]
      : [[0, '#5a828e'], [0.55, '#b6ccc8'], [1, '#efe4cb']], {
      time,
      celestial: snow > 0.4
        ? { type: 'moon', x: 250, y: 150, r: 32, color: '#edf2f5', glow: 'rgba(220, 232, 240, 0.25)' }
        : { type: 'sun', x: 300, y: 155, r: 44, color: '#f8e0a8', glow: 'rgba(244, 206, 134, 0.4)' },
    });
    drawMountainRange(ctx, scrollX, { baseY: GROUND_Y - 12, amp: 95, freq: 0.0025, seed: 15.2, colorTop: snow > 0.4 ? '#6c757d' : '#6c8c84', colorBottom: '#3f4a4f' });

    // 汴河与《清明上河图》木拱虹桥
    ctx.fillStyle = snow > 0.4 ? '#50606b' : '#5a8a92';
    ctx.fillRect(0, GROUND_Y - 68, STAGE_W, 68);
    ctx.strokeStyle = snow > 0.4 ? '#7c654d' : '#9c6e42';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.moveTo(560, GROUND_Y - 52);
    ctx.quadraticCurveTo(780, GROUND_Y - 165, 1000, GROUND_Y - 52);
    ctx.stroke();

    // 宋代歇山顶茶楼酒肆
    drawPalace(ctx, 290, GROUND_Y - 22, {
      w: 220,
      h: 112,
      tiers: 1,
      roofColor: snow > 0.4 ? '#6c7378' : '#52585c',
      wallColor: '#7a4536',
      trimColor: '#dfd3bc',
      glowWindows: Math.max(0.05, 1 - snow),
    });

    // 酒旗
    const sw = Math.sin(time * 5) * 6;
    ctx.strokeStyle = '#3c2c20';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(410, GROUND_Y - 24);
    ctx.lineTo(446, GROUND_Y - 122);
    ctx.stroke();
    ctx.fillStyle = snow > 0.4 ? '#4c5c6b' : '#b83b2c';
    ctx.fillRect(446, GROUND_Y - 122, 22 + sw * 0.3, 42);

    drawTree(ctx, 1140, GROUND_Y - 6, { type: 'willow', scale: 1.0, sway: Math.sin(time * 2) * 0.4 });
  },
});

// 16 南宋与元 · 崖山残涛到驿路青花（双阶段）
registerStation({
  id: '16-songyang',
  act: 3,
  title: '南宋与元 · 崖山残涛到驿路青花',
  subtitle: 'SOUTHERN SONG & YUAN · SEA TO STEPPE',
  yearLabel: '南宋—元（1127—1368）',
  region: '泉州港 · 崖山 · 元大都 · 景德镇',
  mood: 'turbulent',
  tourWeight: 1.3,
  tags: ['泉州海丝云帆', '崖山海战', '元站赤驿站与青花'],
  quote: '人生自古谁无死，留取丹心照汗青。',
  dwell: '泉州港水罗盘扬帆万里，却在1279年崖山海战悲壮落幕；随后大元一统、行省与“站赤”驿路四通八达，景德镇烧出绝世青花。',
  audio: { main: '16-songyang' },
  particles: 'none',
  road: { topColor: '#6c6258', bottomColor: '#3a342e', style: 'stone' },
  hamster: { outfit: 'yuan-jisun', wheelStyle: 'classic', mood: 'brave' },
  defaultParam: 0.62,
  controls: [
    { type: 'range', label: '崖山残涛 → 元青花驿路', minLabel: '泉州海丝 · 崖山波涛', maxLabel: '大元站赤驿路 · 青花元曲', hint: '从宋末碧海云帆与崖山浪涛，滑入大元站赤驿站与苏麻离青元青花。' },
    {
      type: 'beats',
      items: [
        { label: '① 南宋海丝与崖山', beatIdx: 0 },
        { label: '② 元大都驿路与青花', beatIdx: 1 },
      ],
    },
  ],
  beats: [
    { id: 'songsea', label: '南宋海丝 · 司南远航与崖山悲歌', start: 0, paramThreshold: 0.5, paramTarget: 0.2, mood: 'turbulent', audioId: '16-songyang', particles: 'rain' },
    { id: 'yuan', label: '大元气象 · 站赤驿站与元青花', start: 0.5, paramThreshold: 0.5, paramTarget: 0.82, mood: 'prosperous', audioId: '17-ming-zhenghe', particles: 'none' },
  ],
  hotspots: [
    {
      label: '崖山海战（1279）',
      kind: '战役',
      pos: [0.34, 0.5],
      lead: '南宋残部与元军在广东崖山海域决战，陆秀夫负少帝投海，十万军民殉国，南宋覆亡。',
      sections: [
        ['看什么', '乌云低垂、惊涛拍岸，福船高帆在狂风中剧烈起伏。'],
        ['史实依据', '文天祥被俘过零丁洋留下《过零丁洋》丹心名句；此前泉州刺桐港已是宋元东方第一大港。'],
        ['历史回响', '“崖山之后”的悲叹流传数百年，折射出中国人深沉的家国气节。'],
        ['再看一眼', '宋代发明的指南针罗盘与福船水密隔舱技术，在元代得到了更大规模的远洋应用。'],
      ],
      links: [['泉州海外交通史博物馆', 'https://www.qzhjg.cn/']],
    },
    {
      label: '元代站赤驿站与元青花',
      kind: '制度与工艺',
      pos: [0.76, 0.44],
      lead: '元朝首创行省制（今中国省制之源），建成覆盖欧亚的“站赤”驿传网络，景德镇以波斯苏麻离青料烧出元青花。',
      sections: [
        ['看什么', '蓝白缠枝莲纹的元青花大罐矗立驿道旁，急递铺令旗迎风招展。'],
        ['史实依据', '《元史·兵志》载“元制，站赤者，驿传之译名也”；《马可·波罗游记》惊叹大都至各行省驿路树荫夹道、站房华丽。'],
        ['历史回响', '驿站骑行最契合阿仓的身份，而元青花更成为日后享誉世界的中国名片。'],
        ['再看一眼', '阿仓戴上元代白色小笠帽、穿上辫线质孙袍，颇有草原驿使风范。'],
      ],
      links: [['《元史·兵志》', 'https://ctext.org/wiki.pl?if=gb&res=831268']],
    },
  ],
  drawBackground(ctx, { scrollX, param, time }) {
    const yuan = Math.max(0, (param - 0.4) / 0.6);
    drawSky(ctx, yuan > 0.35
      ? [[0, '#223e66'], [0.55, '#6893b8'], [1, '#dce6ec']]
      : [[0, '#2a3848'], [0.55, '#596b78'], [1, '#a8b4ba']], {
      time,
      celestial: { type: 'sun', x: 940, y: 150, r: 44, color: yuan > 0.4 ? '#f6e4b8' : '#d6dce0', glow: 'rgba(220, 232, 240, 0.3)' },
    });
    drawMountainRange(ctx, scrollX, { baseY: GROUND_Y - 12, amp: 135, freq: 0.0028, seed: 16.1, colorTop: yuan > 0.4 ? '#4c7268' : '#3d4c58', colorBottom: '#27363d' });

    // 海涛与福船（前半强，后半退为背景）
    ctx.fillStyle = yuan > 0.5 ? '#3d6c80' : '#2d475a';
    ctx.fillRect(0, GROUND_Y - 72, 620, 72);
    drawAncientShip(ctx, 290, GROUND_Y - 58 + Math.sin(time * 2.5) * 6, { scale: 1.1, sails: 3, time });

    // 景德镇巨型元青花梅瓶意象（苏麻离青蓝白）
    ctx.save();
    ctx.translate(880, GROUND_Y - 12);
    ctx.fillStyle = '#f2f5f7';
    ctx.strokeStyle = '#224a8a';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(0, -68, 46, 56, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillRect(-16, -138, 32, 26);
    ctx.strokeRect(-16, -138, 32, 26);
    // 青花缠枝莲纹
    ctx.strokeStyle = '#1f498c';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, -68, 22, 0, Math.PI * 2);
    ctx.moveTo(-36, -98);
    ctx.lineTo(36, -98);
    ctx.moveTo(-36, -38);
    ctx.lineTo(36, -38);
    ctx.stroke();
    ctx.restore();

    // 元代驿站急递铺牌坊
    drawPalace(ctx, 1080, GROUND_Y - 12, { w: 165, h: 95, tiers: 1, roofColor: '#3b5978', wallColor: '#d8d0c2', trimColor: '#c99b4a', glowWindows: yuan * 0.6 });
  },
});
