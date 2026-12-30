// 第四幕 · 紫禁风华与王朝周期（17 明初 ~ 20 清前期）
import { registerStation } from '../../core/registry.js';
import { drawSky, drawClouds, drawMountainRange, drawPalace, drawGreatWall, drawAncientShip, drawTree } from '../../engine/painter.js';
import { STAGE_W, GROUND_Y } from '../../engine/viewport.js';

// 17 明初 · 紫禁城与郑和下西洋
registerStation({
  id: '17-ming-zhenghe',
  act: 4,
  title: '明初 · 紫禁城与郑和下西洋',
  subtitle: 'EARLY MING · FORBIDDEN CITY & ZHENG HE',
  yearLabel: '明永乐年间（1403—1424）',
  region: '北京紫禁城 · 南京龙江港 · 印度洋',
  mood: 'prosperous',
  tourWeight: 1.3,
  tags: ['紫禁城落成', '郑和七下西洋', '永乐大典'],
  quote: '观夫海洋，洪涛接天，巨浪如山；云帆高张，昼夜星驰，涉彼狂澜，若履通衢。',
  dwell: '靖难之役后开启永乐盛世：营建北京紫禁城，编纂《永乐大典》，郑和率庞大宝船七下西洋远抵东非。',
  audio: { main: '17-ming-zhenghe' },
  particles: 'none',
  road: { topColor: '#7c7166', bottomColor: '#423b34', style: 'stone' },
  hamster: { outfit: 'ming-feiyu', accessory: 'lantern', wheelStyle: 'classic', mood: 'happy' },
  defaultParam: 0.55,
  controls: [
    { type: 'range', label: '紫禁晨光 → 宝船扬帆', minLabel: '紫禁城金瓦红墙', maxLabel: '郑和宝船七下西洋', hint: '从红墙黄瓦的紫禁城，切换至云帆蔽日、七下西洋的郑和宝船舰队。' },
    {
      type: 'beats',
      items: [
        { label: '① 营建紫禁城', beatIdx: 0 },
        { label: '② 郑和七下西洋', beatIdx: 1 },
      ],
    },
  ],
  beats: [
    { id: 'palace', label: '皇城气魄 · 紫禁城落成与《永乐大典》', start: 0, paramThreshold: 0.5, paramTarget: 0.2, mood: 'prosperous', audioId: '17-ming-zhenghe', particles: 'none' },
    { id: 'voyage', label: '海洋壮举 · 郑和宝船七下西洋', start: 0.5, paramThreshold: 0.5, paramTarget: 0.82, mood: 'prosperous', audioId: '16-songyang', particles: 'doves' },
  ],
  hotspots: [
    {
      label: '北京紫禁城（1420 落成）',
      kind: '建筑',
      pos: [0.7, 0.36],
      lead: '明永乐四年至十八年（1406—1420）营建北京宫殿，以中轴对称、红墙黄瓦奠定此后六百年古都风貌。',
      sections: [
        ['看什么', '重檐庑殿顶、朱红殿柱与汉白玉须弥座，正是今天北京故宫的核心格局。'],
        ['史实依据', '《明实录》载永乐十八年正式迁都北京；同时期编成的《永乐大典》共 22,877 卷，是中国古代最大类书。'],
        ['历史回响', '此后明清两代二十四位皇帝在此执政，它也将在下一站甲申落雪与 1949 开国大典中再次与我们相望。'],
        ['再看一眼', '阿仓换上明代飞鱼小曳撒与小翼善冠，英气又圆滚滚。'],
      ],
      links: [['故宫博物院', 'https://www.dpm.org.cn/']],
    },
    {
      label: '郑和七下西洋（1405—1433）',
      kind: '航海',
      pos: [0.3, 0.5],
      lead: '郑和率二万七千余人、二百余艘宝船七次远航，遍访东南亚、印度洋直至红海与东非木骨都束。',
      sections: [
        ['看什么', '多桅巨型福船高挂硬帆，借季风破浪前行，比哥伦布远航早了八十余年。'],
        ['史实依据', '《明史·郑和传》与《郑和航海图》详记“过洋牵星术”天文导航与沿途三十余国交往。'],
        ['历史回响', '这是古代世界规模最大的和平友好远航，也见证了明初高超的造船与海图测绘水平。'],
        ['再看一眼', '切到“郑和七下西洋”节拍，看看满屏碧海云帆。'],
      ],
      links: [['《明史·郑和传》', 'https://ctext.org/wiki.pl?if=gb&res=782132']],
    },
  ],
  drawBackground(ctx, { scrollX, param, time }) {
    const sea = Math.max(0, (param - 0.4) / 0.6);
    drawSky(ctx, [[0, '#2a5680'], [0.52, '#7ba4be'], [1, '#f0d4a4']], {
      time,
      celestial: { type: 'sun', x: 300, y: 150, r: 48, color: '#ffe49e', glow: 'rgba(248, 198, 108, 0.45)' },
    });
    drawClouds(ctx, scrollX, 118, 'rgba(255, 248, 236, 0.65)', 5);
    drawMountainRange(ctx, scrollX, { baseY: GROUND_Y - 12, amp: 115, freq: 0.0026, seed: 17.2, colorTop: '#4e7376', colorBottom: '#2d4850' });

    // 紫禁城红墙黄瓦太和殿
    ctx.save();
    ctx.globalAlpha = 1 - sea * 0.45;
    drawPalace(ctx, 880, GROUND_Y - 14, {
      w: 340,
      h: 165,
      tiers: 2,
      roofColor: '#d49d35',
      wallColor: '#a62c24',
      trimColor: '#f2d079',
      glowWindows: 0.45,
    });
    ctx.restore();

    // 郑和宝船与东海碧波（随 sea 显现壮大）
    if (sea > 0.08) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, sea * 1.25);
      ctx.fillStyle = 'rgba(42, 102, 128, 0.85)';
      ctx.fillRect(0, GROUND_Y - 72, 700, 72);
      drawAncientShip(ctx, 250, GROUND_Y - 58 + Math.sin(time * 2.2) * 4, { scale: 1.25, sails: 4, time });
      drawAncientShip(ctx, 520, GROUND_Y - 54 + Math.cos(time * 2.0) * 3, { scale: 0.95, sails: 3, time });
      ctx.restore();
    }
  },
});

// 18 明中后期 · 长城边关与格物江南（双阶段）
registerStation({
  id: '18-ming-jiangnan',
  act: 4,
  title: '明中后期 · 长城边关与格物江南',
  subtitle: 'LATE MING · GREAT WALL & JIANGNAN',
  yearLabel: '明中后期（1465—1644）',
  region: '嘉峪关长城 · 东南海防 · 苏州江南',
  mood: 'prosperous',
  tourWeight: 1.2,
  tags: ['明长城雄关', '戚继光抗倭', '本草纲目与天工开物'],
  quote: '封侯非我意，但愿海波平；与此同时，江南园林与晚明实学蔚然成风。',
  dwell: '北疆砖石长城蜿蜒雄壮、东南戚家军平定倭患；江南粉墙黛瓦间，《本草纲目》《天工开物》总结千年科技。',
  audio: { main: '18-ming-jiangnan' },
  particles: 'none',
  road: { topColor: '#756f68', bottomColor: '#3f3c38', style: 'stone' },
  hamster: { outfit: 'ming-daopao', accessory: 'scroll', wheelStyle: 'classic', mood: 'curious' },
  defaultParam: 0.52,
  controls: [
    { type: 'range', label: '边关雄城 ↔ 格物江南', minLabel: '明长城与抗倭烽火', maxLabel: '粉墙黛瓦 · 天工水车', hint: '第二次重逢长城！滑向右侧步入江南园林与《天工开物》水车百态。' },
    {
      type: 'beats',
      items: [
        { label: '① 砖石长城与抗倭', beatIdx: 0 },
        { label: '② 江南园林与实学', beatIdx: 1 },
      ],
    },
  ],
  beats: [
    { id: 'wall', label: '边关风云 · 明长城与戚继光抗倭', start: 0, paramThreshold: 0.5, paramTarget: 0.2, mood: 'turbulent', audioId: '18-ming-jiangnan', particles: 'dust' },
    { id: 'jiangnan', label: '晚明风雅 · 江南园林与《天工开物》', start: 0.5, paramThreshold: 0.5, paramTarget: 0.82, mood: 'prosperous', audioId: '18-ming-jiangnan', particles: 'none' },
  ],
  hotspots: [
    {
      label: '明长城雄关（与秦长城呼应）',
      kind: '地标',
      pos: [0.38, 0.42],
      lead: '今天我们在八达岭、嘉峪关、山海关见到的青砖包砌长城，绝大部分建于明代。',
      sections: [
        ['看什么', '比起秦长城的黄土夯筑，明长城青砖敌楼高大坚固，垛口箭窗清晰可见。'],
        ['史实依据', '《明史·戚继光传》载戚继光不仅东南平倭，还镇守蓟州十六年改建空心敌台千余座。'],
        ['历史回响', '跨过一千七百年，长城再次横亘在阿仓眼前，诉说着农耕与草原漫长的碰撞融合。'],
        ['再看一眼', '记住山海关这座雄关——下一站甲申风云，命运的闸门就在那里打开。'],
      ],
      links: [['中国长城博物馆', 'https://www.badaling.cn/']],
    },
    {
      label: '晚明实学与《天工开物》',
      kind: '科技',
      pos: [0.76, 0.48],
      lead: '李时珍《本草纲目》、徐光启《农政全书》、宋应星《天工开物》在晚明集中问世。',
      sections: [
        ['看什么', '江南白墙黛瓦、水车轻转，展现了手工业与市民文化的极盛风貌。'],
        ['史实依据', '宋应星《天工开物》被誉为“中国十七世纪的工艺百科全书”，系统记录纺织、制瓷、冶铸与造纸。'],
        ['历史回响', '同时期利玛窦来华、徐光启翻译《几何原本》，西学东渐悄然开启。'],
        ['再看一眼', '切换两个节拍，配乐会从苍茫边关鼓笛切入温润雅致的昆曲水磨曲笛。'],
      ],
      links: [['苏州博物馆', 'https://www.szmuseum.com/']],
    },
  ],
  drawBackground(ctx, { scrollX, param, time }) {
    const south = Math.max(0, Math.min(1, param));
    drawSky(ctx, south > 0.45
      ? [[0, '#6a8e96'], [0.55, '#c4d8d6'], [1, '#eef0e4']]
      : [[0, '#4c5c6b'], [0.55, '#9d8a72'], [1, '#dec79e']], { time });
    drawMountainRange(ctx, scrollX, { baseY: GROUND_Y - 12, amp: 148, freq: 0.0029, seed: 5.1, colorTop: south > 0.5 ? '#5c7c74' : '#58534d', colorBottom: '#2b3234' });

    // 明砖石长城（前半突出）
    ctx.save();
    ctx.globalAlpha = 1 - south * 0.55;
    drawGreatWall(ctx, scrollX, { era: 'ming', baseY: GROUND_Y - 72, smoke: 0.2, time });
    ctx.restore();

    // 江南粉墙黛瓦与转动水车（后半突出）
    ctx.save();
    ctx.globalAlpha = Math.max(0.25, south);
    ctx.fillStyle = '#edeae2';
    ctx.strokeStyle = '#33383d';
    ctx.lineWidth = 2;
    ctx.fillRect(680, GROUND_Y - 130, 175, 118);
    ctx.strokeRect(680, GROUND_Y - 130, 175, 118);
    // 马头墙黛瓦
    ctx.fillStyle = '#333a42';
    ctx.beginPath();
    ctx.moveTo(668, GROUND_Y - 130);
    ctx.lineTo(768, GROUND_Y - 182);
    ctx.lineTo(868, GROUND_Y - 130);
    ctx.closePath();
    ctx.fill();

    // 转动木水车
    ctx.translate(1040, GROUND_Y - 62);
    ctx.rotate(time * (0.6 + south * 1.4));
    ctx.strokeStyle = '#6c492d';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 52, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 8; i++) {
      const a = (Math.PI * 2 * i) / 8;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * 58, Math.sin(a) * 58);
      ctx.stroke();
    }
    ctx.restore();
  },
});

// 19 明清易代 · 甲申落日与山海关（极致沧桑站）
registerStation({
  id: '19-jiashen',
  act: 4,
  title: '明清易代 · 甲申落日与山海关',
  subtitle: 'JIASHEN 1644 · FALL OF MING',
  yearLabel: '明崇祯十七年 / 清顺治元年（1644）',
  region: '北京煤山 · 山海关',
  mood: 'turbulent',
  tourWeight: 1.3,
  tags: ['明末小冰期', '山海关之战', '甲申落雪'],
  quote: '兴，百姓苦；亡，百姓苦。红墙残阳雪，一朝易乾坤。',
  dwell: '小冰期严寒旱灾与财政崩溃压垮大明。1644 年李自成入京、崇祯蒙难煤山，山海关城门洞开，红墙落雪易主。',
  audio: { main: '19-jiashen' },
  particles: 'snow',
  road: { topColor: '#5c5550', bottomColor: '#2d2927', style: 'stone' },
  hamster: { outfit: 'ming-daopao', cloak: true, lantern: true, wheelStyle: 'classic', mood: 'sad' },
  defaultParam: 0.72,
  controls: [
    { type: 'range', label: '甲申落雪', minLabel: '残阳沉落宫墙', maxLabel: '大雪覆满山海关', hint: '拖动残阳沉落紫禁城，漫天大雪覆满红瓦与山海关古道。' },
  ],
  hotspots: [
    {
      label: '山海关之战与甲申剧变',
      kind: '转折',
      pos: [0.68, 0.44],
      lead: '1644 年（农历甲申年）三月李自成破北京，四月吴三桂开关迎清军入关，于山海关一片石大破大顺军。',
      sections: [
        ['看什么', '冷雪飘落红墙残阳，曾经恢弘的紫禁城在风雪中沉寂无声，阿仓披风亮灯驻足凝望。'],
        ['史实依据', '《明史》与郭沫若《甲申三百年祭》均将 1644 年视为中国历史最具悲剧张力的转折点之一；竺可桢物候研究指出明末正值“明清小冰期”极寒干旱高峰。'],
        ['历史回响', '大明二百七十六年国祚终结，中国进入最后一个大一统封建王朝。'],
        ['再看一眼', '听着苍凉古琴泛音与风雪声，你是否感受到了“宫墙依旧、人事已非”的沧桑？'],
      ],
      links: [['《明史·庄烈帝本纪》', 'https://ctext.org/wiki.pl?if=gb&res=784362']],
    },
  ],
  drawBackground(ctx, { scrollX, param, time }) {
    const p = Math.max(0, Math.min(1, param));
    drawSky(ctx, [[0, `rgb(${Math.round(58 - p * 28)},${Math.round(46 - p * 18)},${Math.round(52 - p * 12)})`], [0.5, `rgb(${Math.round(138 - p * 58)},${Math.round(74 - p * 22)},${Math.round(62 - p * 14)})`], [1, `rgb(${Math.round(186 - p * 82)},${Math.round(118 - p * 36)},${Math.round(92 - p * 20)})`]], {
      time,
      celestial: { type: 'sun', x: 300, y: 155 + p * 120, r: 48, color: '#d45a3d', glow: `rgba(204, 72, 46, ${0.42 * (1 - p * 0.4)})` },
    });
    drawMountainRange(ctx, scrollX, { baseY: GROUND_Y - 12, amp: 138, freq: 0.0029, seed: 19.4, colorTop: '#463f42', colorBottom: '#232024' });
    drawGreatWall(ctx, scrollX, { era: 'ming', baseY: GROUND_Y - 70, smoke: 0.45, time });
    // 残阳落雪中的红墙剪影
    drawPalace(ctx, 900, GROUND_Y - 14, { w: 300, h: 142, tiers: 2, roofColor: '#7c7672', wallColor: '#692522', trimColor: '#9c8c72', glowWindows: 0.08 });
  },
});

// 20 清前期 · 康乾盛世与京剧梨园
registerStation({
  id: '20-qing-liyuan',
  act: 4,
  title: '清前期 · 康乾盛世与京剧梨园',
  subtitle: 'HIGH QING · PEKING OPERA',
  yearLabel: '清前期（1681—1839）',
  region: '北京胡同茶园 · 承德 · 江南',
  mood: 'prosperous',
  tourWeight: 1.15,
  tags: ['近代疆域奠定', '四库全书', '京剧徽班进京'],
  quote: '皮黄一声动九城，茶园灯火照胡同。',
  dwell: '清前期平定三藩、收复台湾、稳固新疆西藏，奠定现代中国版图基石；乾隆五十五年徽班进京，国粹京剧自此成型。',
  audio: { main: '20-qing-liyuan' },
  particles: 'lanterns',
  road: { topColor: '#756b60', bottomColor: '#3f3933', style: 'stone' },
  hamster: { outfit: 'qing-magua', wheelStyle: 'classic', mood: 'cheerful' },
  defaultParam: 0.62,
  controls: [
    { type: 'range', label: '梨园锣鼓与灯火', minLabel: '胡同初暮', maxLabel: '茶园满座 · 京剧唱响', hint: '拉动点亮茶园戏台灯火，看京剧脸谱意象与京胡锣鼓齐鸣。' },
  ],
  hotspots: [
    {
      label: '京剧成型（徽汉合流）',
      kind: '艺术',
      pos: [0.68, 0.44],
      lead: '乾隆五十五年（1790）三庆、四喜、春台、和春四大徽班陆续进京，与汉调融合诞生京剧。',
      sections: [
        ['看什么', '飞檐茶园戏台灯火辉煌，生旦净丑经典脸谱徽饰随锣鼓点次第亮起。'],
        ['史实依据', '道光年间徽汉合流、兼收昆曲秦腔，形成以西皮、二黄为主腔、京胡伴奏的京剧艺术，同光十三绝名噪一时。'],
        ['历史回响', '这是中国古代封建王朝最后一段繁盛时光——然而仅仅二十年后，东南海面的炮声将惊醒整个旧世界。'],
        ['再看一眼', '阿仓戴上红结小瓜皮帽，腮帮鼓鼓正听得入神。'],
      ],
      links: [['《清史稿》', 'https://ctext.org/wiki.pl?if=gb&res=786126']],
    },
  ],
  drawBackground(ctx, { scrollX, param, time }) {
    const lit = Math.max(0, Math.min(1, param));
    drawSky(ctx, [[0, '#2a3752'], [0.55, '#6c5a62'], [1, '#d49a6a']], {
      stars: 30,
      starAlpha: lit,
      time,
      celestial: { type: 'moon', x: 260, y: 145, r: 34, color: '#fff0c9', glow: 'rgba(255, 224, 150, 0.32)' },
    });
    drawMountainRange(ctx, scrollX, { baseY: GROUND_Y - 12, amp: 100, freq: 0.0028, seed: 20.1, colorTop: '#454a59', colorBottom: '#282c38' });

    // 老北京茶园古戏台
    drawPalace(ctx, 840, GROUND_Y - 12, {
      w: 290,
      h: 152,
      tiers: 1,
      roofColor: '#4e545c',
      wallColor: '#8d3228',
      trimColor: '#e5bc62',
      glowWindows: lit,
    });

    // 戏台两侧京剧脸谱圆徽（生旦净丑抽象萌版）
    const masks = [
      { x: 640, y: 260, bg: '#f2e8d5', accent: '#c83428' },
      { x: 1040, y: 260, bg: '#2b282b', accent: '#f0cf75' },
    ];
    masks.forEach((m, i) => {
      ctx.save();
      ctx.globalAlpha = 0.35 + lit * 0.65;
      ctx.fillStyle = m.bg;
      ctx.strokeStyle = m.accent;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(m.x, m.y + Math.sin(time * 2 + i) * 4, 34, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = m.accent;
      ctx.beginPath();
      ctx.arc(m.x - 11, m.y - 4, 5, 0, Math.PI * 2);
      ctx.arc(m.x + 11, m.y - 4, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });
  },
});
