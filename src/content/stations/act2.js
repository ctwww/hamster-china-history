// 第二幕 · 帝国一统与汉魏沧桑（05 秦 ~ 10 南北朝）
import { registerStation } from '../../core/registry.js';
import { drawSky, drawClouds, drawMountainRange, drawGreatWall, drawAncientShip, drawTree } from '../../engine/painter.js';
import { STAGE_W, GROUND_Y } from '../../engine/viewport.js';

// 05 秦 · 车同轨与万里长城
registerStation({
  id: '05-qin',
  act: 2,
  title: '秦 · 车同轨与万里长城',
  subtitle: 'QIN DYNASTY · UNIFICATION',
  yearLabel: '秦（前221—前207）',
  region: '咸阳 · 秦直道 · 北疆长城',
  mood: 'prosperous',
  tourWeight: 1.3,
  tags: ['六尺车同轨', '书同文小篆', '万里长城'],
  quote: '六王毕，四海一。车同轨，书同文，行同伦。',
  dwell: '中国历史上第一个大一统中央集权帝国诞生；车轮压出统一辙印，长城在北方山脊连成一线。',
  audio: { main: '05-qin' },
  particles: 'dust',
  road: (kit) => ({ topColor: '#7a6349', bottomColor: '#3f3224', style: 'earth', rutGlow: kit.param }),
  slope: 0.12,
  hamster: { outfit: 'qin-han', wheelStyle: 'wood', mood: 'happy' },
  defaultParam: 0.65,
  controls: [
    { type: 'range', label: '车同轨合辙', minLabel: '六国异轨', maxLabel: '六尺一统 · 直道通途', hint: '拉动统一六国杂乱轨距，金色标准车辙沿秦直道亮起，直通万里长城！' },
  ],
  hotspots: [
    {
      label: '六尺车同轨',
      kind: '制度',
      pos: [0.38, 0.72],
      lead: '战国时各国车轨宽窄不一，秦始皇下令统一车轨宽六尺，并修筑宽阔的驰道与直道。',
      sections: [
        ['看什么', '阿仓迷你车驶过的土道上，原本杂乱的印痕汇聚成两条笔直发光的标准车辙。'],
        ['史实依据', '《史记·秦始皇本纪》载“一法度衡石丈尺，车同轨，书同文字”；秦直道遗址至今在陕北子午岭可见。'],
        ['历史回响', '“统一车轨与文字”让幅员辽阔的中华帝国真正成为政令畅通、文化相融的整体。'],
        ['再看一眼', '路旁右侧立着秦代小篆刻石与兵马俑军阵剪影。'],
      ],
      links: [['秦始皇帝陵博物院', 'https://www.bmy.com.cn/']],
    },
    {
      label: '秦长城初筑',
      kind: '地标',
      pos: [0.68, 0.42],
      lead: '蒙恬率三十万大军北击匈奴，连缀燕赵秦旧长城，筑起农牧交错带上的宏大防线。',
      sections: [
        ['看什么', '山脊上连绵起伏的黄土夯筑长城与烽燧——这是我们第一次望见长城。'],
        ['史实依据', '秦长城多就地取材夯土或垒石而成，西起临洮、东至辽东，绵延万余里。'],
        ['历史回响', '请记住这片山脊：后面走到明中后期与1937抗战烽火时，我们还会与长城重逢。'],
        ['再看一眼', '仓鼠阿仓正在微微爬坡，短腿踩着迷你踏板稳健前行。'],
      ],
      links: [['《史记·蒙恬列传》', 'https://ctext.org/shiji/meng-tian-lie-zhuan/zh']],
    },
  ],
  drawBackground(ctx, { scrollX, param, time }) {
    drawSky(ctx, [[0, '#334252'], [0.5, '#7c6e60'], [1, '#d6b486']], {
      time,
      celestial: { type: 'sun', x: 250, y: 155, r: 48, color: '#f3cb82', glow: 'rgba(235, 168, 84, 0.35)' },
    });
    drawClouds(ctx, scrollX, 118, 'rgba(240, 224, 200, 0.45)', 5);
    drawMountainRange(ctx, scrollX, { baseY: GROUND_Y - 36, amp: 155, freq: 0.0029, seed: 5.1, colorTop: '#5c534c', colorBottom: '#332d29' });
    drawGreatWall(ctx, scrollX, { era: 'qin', baseY: GROUND_Y - 76, smoke: param > 0.6 ? 0.25 : 0, time });

    // 小篆刻石碑（“车同轨 书同文”）
    ctx.save();
    ctx.translate(920, GROUND_Y - 10);
    ctx.fillStyle = '#4f4a46';
    ctx.strokeStyle = '#24211f';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-42, -148, 84, 148, [22, 22, 0, 0]);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#eadbc0';
    ctx.font = '600 22px "Songti SC", serif';
    ctx.textAlign = 'center';
    ctx.fillText('車', 0, -104);
    ctx.fillText('同', 0, -76);
    ctx.fillText('軌', 0, -48);
    ctx.restore();
  },
});

// 06 西汉 · 漠北雄风与凿空西域（双阶段）
registerStation({
  id: '06-xihan',
  act: 2,
  title: '西汉 · 漠北雄风与凿空西域',
  subtitle: 'WESTERN HAN · SILK ROAD',
  yearLabel: '西汉（前202—公元8）',
  region: '河西走廊 · 漠北 · 长安',
  mood: 'prosperous',
  tourWeight: 1.3,
  tags: ['漠北之战', '张骞凿空西域', '丝绸之路'],
  quote: '明犯强汉者，虽远必诛；持汉节不失，西出阳关万里通。',
  dwell: '卫青霍去病封狼居胥后，张骞手持汉节踏破大漠，驼铃把长安丝绸送往罗马，带回葡萄与胡桃。',
  audio: { main: '06-xihan' },
  particles: 'dust',
  road: { topColor: '#b48a58', bottomColor: '#6c4d2d', style: 'earth' },
  hamster: { outfit: 'han-cloak', wheelStyle: 'wood', mood: 'happy' },
  defaultParam: 0.55,
  controls: [
    { type: 'range', label: '漠北旌旗 → 丝路驼队', minLabel: '漠北之战旌旗', maxLabel: '张骞西行 · 丝路驼铃', hint: '从大军旌旗猎猎的漠北之战，切换至大漠落日下缓缓西行的丝路驼队。' },
    {
      type: 'beats',
      items: [
        { label: '① 漠北之战', beatIdx: 0 },
        { label: '② 丝路凿空', beatIdx: 1 },
      ],
    },
  ],
  beats: [
    { id: 'mobei', label: '经典战役 · 卫青霍去病漠北之战', start: 0, paramThreshold: 0.5, paramTarget: 0.22, mood: 'turbulent', audioId: '05-qin', particles: 'ash' },
    { id: 'silkroad', label: '盛世开拓 · 张骞出使西域与丝路', start: 0.5, paramThreshold: 0.5, paramTarget: 0.78, mood: 'prosperous', audioId: '06-xihan', particles: 'dust' },
  ],
  hotspots: [
    {
      label: '漠北之战与封狼居胥',
      kind: '战役',
      pos: [0.3, 0.45],
      lead: '公元前 119 年漠北决战，卫青、霍去病各率五万骑兵深入大漠，匈奴远遁，“漠南无王庭”。',
      sections: [
        ['看什么', '猎猎汉军赤旗在大漠风沙中排开，映照着霍去病“匈奴未灭，何以家为”的少年豪气。'],
        ['史实依据', '《史记·卫将军骠骑列传》详载此战“封狼居胥山，禅于姑衍，登临翰海”。'],
        ['历史回响', '此战奠定了汉朝经略西域的军事基础，也让“汉”成为民族与文化的骄傲名号。'],
        ['再看一眼', '武威雷台汉墓出土的“铜奔马（马踏飞燕）”，正是大汉开拓气魄的写照。'],
      ],
      links: [['甘肃省博物馆', 'https://www.gansumuseum.com/']],
    },
    {
      label: '张骞凿空与丝绸之路',
      kind: '交流',
      pos: [0.74, 0.52],
      lead: '张骞两次出使西域，历尽十三年艰辛，打通连接长安、中亚、波斯与罗马的文明动脉。',
      sections: [
        ['看什么', '夕阳沙丘间，满载丝绸的商队缓缓前行；葡萄、苜蓿、胡桃、大宛良马与乐舞随之东来。'],
        ['史实依据', '司马迁在《史记·大宛列传》中盛赞张骞此举为“凿空”。'],
        ['历史回响', '中国不再是一座孤岛，而是欧亚大陆文明交流的东方引擎。'],
        ['再看一眼', '看看阿仓身上那件赤红金边披肩，像不像西域锦缎裁出来的？'],
      ],
      links: [['《史记·大宛列传》', 'https://ctext.org/shiji/da-wan-lie-zhuan/zh']],
    },
  ],
  drawBackground(ctx, { scrollX, param, time }) {
    const trade = Math.max(0, Math.min(1, param));
    drawSky(ctx, [[0, '#3c5773'], [0.5, '#c27b4b'], [1, '#f0c484']], {
      time,
      celestial: { type: 'sun', x: 960, y: 120 + trade * 95, r: 52, color: '#ffdf96', glow: 'rgba(248, 174, 86, 0.48)' },
    });
    drawClouds(ctx, scrollX, 118, 'rgba(255, 232, 198, 0.45)', 4);
    drawMountainRange(ctx, scrollX, { baseY: GROUND_Y - 12, amp: 112, freq: 0.0025, seed: 6.3, colorTop: '#b87a48', colorBottom: '#7a4d2c', mistColor: 'rgba(246, 206, 146, 0.26)' });

    // 丝路商队剪影（骆驼与汉节）
    for (let i = 0; i < 4; i++) {
      const cx = 620 + i * 110 - trade * 80 + Math.sin(time * 1.1 + i) * 8;
      const cy = GROUND_Y - 12;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.fillStyle = '#4e311f';
      // 骆驼身与双峰
      ctx.beginPath();
      ctx.ellipse(0, -34, 26, 13, 0, 0, Math.PI * 2);
      ctx.arc(-8, -46, 9, 0, Math.PI * 2);
      ctx.arc(8, -45, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(-18, -24, 5, 24);
      ctx.fillRect(-6, -24, 5, 24);
      ctx.fillRect(8, -24, 5, 24);
      ctx.fillRect(16, -24, 5, 24);
      // 昂首
      ctx.beginPath();
      ctx.moveTo(18, -36);
      ctx.quadraticCurveTo(32, -52, 36, -54);
      ctx.lineWidth = 6;
      ctx.strokeStyle = '#4e311f';
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(38, -55, 5.5, 0, Math.PI * 2);
      ctx.fill();
      // 汉使节旌毛
      if (i === 0) {
        ctx.strokeStyle = '#b93426';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(42, -55);
        ctx.lineTo(42, -88);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 左侧胡杨古树
    drawTree(ctx, 185, GROUND_Y - 8, { type: 'maple', scale: 1.05 });
  },
});

// 07 东汉 · 纸墨盛世与黄巾乱起（双阶段）
registerStation({
  id: '07-donghan',
  act: 2,
  title: '东汉 · 纸墨盛世与黄巾乱起',
  subtitle: 'EASTERN HAN · PAPER & TURMOIL',
  yearLabel: '东汉（25—220）',
  region: '洛阳 · 巨鹿 · 河西',
  mood: 'turbulent',
  tourWeight: 1.2,
  tags: ['蔡伦造纸术', '马踏飞燕', '黄巾起义'],
  quote: '缣贵而简重，并不便于人。伦乃造意，用树肤、麻头及敝布、鱼网以为纸。',
  dwell: '公元 105 年蔡伦献上轻便廉价的“蔡侯纸”，文明得以远播；然而百年后黄巾起义爆发，大汉步入暮色。',
  audio: { main: '07-donghan' },
  particles: 'paper',
  road: { topColor: '#756452', bottomColor: '#3f352b', style: 'stone' },
  hamster: { outfit: 'qin-han', accessory: 'scroll', wheelStyle: 'wood', mood: 'curious' },
  defaultParam: 0.35,
  controls: [
    { type: 'range', label: '纸墨盛世 → 黄巾乱起', minLabel: '蔡侯纸飞舞', maxLabel: '汉末烽烟四起', hint: '前半是漫天轻盈飞纸的东汉盛景，滑向后半感受公元184年黄巾起义与汉室倾颓。' },
    {
      type: 'beats',
      items: [
        { label: '① 蔡伦造纸盛世', beatIdx: 0 },
        { label: '② 黄巾起义与汉末动荡', beatIdx: 1 },
      ],
    },
  ],
  beats: [
    { id: 'paper', label: '文明高光 · 蔡伦改进造纸术', start: 0, paramThreshold: 0.5, paramTarget: 0.22, mood: 'prosperous', audioId: '07-donghan', particles: 'paper' },
    { id: 'yellow', label: '末年动乱 · 黄巾起义与群雄割据', start: 0.5, paramThreshold: 0.5, paramTarget: 0.82, mood: 'turbulent', audioId: '07-huangjin', particles: 'ash' },
  ],
  hotspots: [
    {
      label: '蔡伦造纸术',
      kind: '科技',
      pos: [0.34, 0.45],
      lead: '元兴元年（公元 105 年），尚方令蔡伦总结前人经验，以树皮、麻头、破布造出轻便植物纤维纸。',
      sections: [
        ['看什么', '一张张洁白柔韧的纸卷在洛阳城下迎风翻飞，取代了笨重的竹简与昂贵的缣帛。'],
        ['史实依据', '《后汉书·蔡伦传》详载此事；甘肃放马滩与悬泉置考古证明西汉已有雏形，蔡伦将其改良推广至全国。'],
        ['历史回响', '造纸术后来经丝路传向阿拉伯与欧洲，彻底改变了人类知识保存与传播的成本。'],
        ['再看一眼', '注意看右上角事件节拍切换时，BGM 会从典雅琴箫骤变为急促战鼓与悲凉二胡。'],
      ],
      links: [['《后汉书·蔡伦传》', 'https://ctext.org/hou-han-shu/cai-lun-zhuan/zh']],
    },
    {
      label: '黄巾起义与汉室倾颓',
      kind: '动乱',
      pos: [0.74, 0.42],
      lead: '东汉后期外戚宦官交替专权、土地兼并剧烈，公元 184 年张角率众起义，天下大乱。',
      sections: [
        ['看什么', '洛阳暮云低垂、烽烟从四方州郡升起，四百年大汉江山摇摇欲坠。'],
        ['史实依据', '《后汉书·皇甫嵩传》载张角倡言汉运已尽、黄天当立，以“岁在甲子，天下大吉”为号，青徐幽冀等八州并起。'],
        ['历史回响', '为镇压起义改刺史为州牧，直接催生了东汉末年割据混战与三国鼎立。'],
        ['再看一眼', '点击右侧按钮即可对比“纸墨盛世”与“黄巾烽烟”两种色调与配乐。'],
      ],
      links: [['《后汉书·皇甫嵩传》', 'https://ctext.org/hou-han-shu/huang-fu-song-zhuan/zh']],
    },
  ],
  drawBackground(ctx, { scrollX, param, time }) {
    const chaos = Math.max(0, Math.min(1, param));
    drawSky(ctx, chaos < 0.5
      ? [[0, '#4a6c7a'], [0.55, '#a8b8ac'], [1, '#e8dec2']]
      : [[0, '#2c2427'], [0.55, '#7c4334'], [1, '#c48658']], {
      time,
      celestial: { type: 'sun', x: 880, y: 165 + chaos * 40, r: 46, color: chaos > 0.5 ? '#e5784c' : '#f6dfb2', glow: 'rgba(230, 120, 62, 0.38)' },
    });
    drawMountainRange(ctx, scrollX, { baseY: GROUND_Y - 10, amp: 130, freq: 0.003, seed: 7.2, colorTop: '#4c5450', colorBottom: '#2a3030' });

    // 洛阳太学碑林与飞舞纸卷意象
    for (let i = 0; i < 6; i++) {
      const px = 660 + i * 72;
      const py = 240 + Math.sin(time * 2 + i) * 28;
      ctx.fillStyle = 'rgba(248, 240, 222, 0.88)';
      ctx.strokeStyle = '#5c4d3e';
      ctx.lineWidth = 1.2;
      ctx.fillRect(px, py, 32, 42);
      ctx.strokeRect(px, py, 32, 42);
    }
    if (chaos > 0.45) {
      // 远方州郡烽烟
      [230, 960].forEach((sx, idx) => {
        for (let k = 0; k < 5; k++) {
          const rise = ((time * 32 + k * 25) % 130);
          ctx.fillStyle = `rgba(42, 34, 30, ${(1 - rise / 130) * chaos * 0.55})`;
          ctx.beginPath();
          ctx.arc(sx + Math.sin(time * 2 + k) * 14, GROUND_Y - 60 - rise, 14 + rise * 0.2, 0, Math.PI * 2);
          ctx.fill();
        }
      });
    }
  },
});

// （08 三国 · 赤壁风云已升维至垂直切片 ./act2/08-chibi.js）

// 09 东晋 · 衣冠南渡与兰亭风骨
registerStation({
  id: '09-lanting',
  act: 2,
  title: '东晋 · 衣冠南渡与兰亭风骨',
  subtitle: 'EASTERN JIN · LANTING PAVILION',
  yearLabel: '东晋永和九年（353）',
  region: '江南 · 会稽山阴兰亭',
  mood: 'prosperous',
  tourWeight: 1.1,
  tags: ['衣冠南渡', '兰亭集序', '曲水流觞'],
  quote: '永和九年，岁在癸丑，暮春之初，会于会稽山阴之兰亭，修禊事也。',
  dwell: '西晋末年永嘉之乱后衣冠南渡，北方士族与江南山水相遇；竹林清溪之间，王羲之挥就天下第一行书。',
  audio: { main: '09-lanting' },
  particles: 'none',
  road: { topColor: '#7c8676', bottomColor: '#485245', style: 'stone' },
  hamster: { outfit: 'wei-jin', wheelStyle: 'wood', mood: 'serene' },
  defaultParam: 0.55,
  controls: [
    { type: 'range', label: '曲水流觞', minLabel: '清溪静流', maxLabel: '羽觞漂至 · 墨香满林', hint: '拨动溪水流速，看红漆羽觞顺曲水漂流，展开《兰亭集序》墨韵。' },
  ],
  hotspots: [
    {
      label: '曲水流觞与《兰亭集序》',
      kind: '艺术',
      pos: [0.68, 0.54],
      lead: '永和九年上巳节，王羲之与谢安等四十一位名士在兰亭清溪旁饮酒赋诗，微醺写就千古名篇。',
      sections: [
        ['看什么', '青翠竹林与蜿蜒清溪间，红漆耳杯（羽觞）顺水漂浮，岸边展开行书诗卷。'],
        ['史实依据', '《晋书·王羲之传》载《兰亭集序》全篇二十个“之”字无一雷同，被誉为“天下第一行书”。'],
        ['历史回响', '永嘉南渡虽始于战乱悲痛，却把中原衣冠礼乐带到江南，推动了经济与文化重心首次大规模南移。'],
        ['再看一眼', '阿仓换上飘逸青白魏晋宽衫，连骑车节奏都慢了下来。'],
      ],
      links: [['兰亭书法博物馆', 'https://www.lanting.org.cn/']],
    },
  ],
  drawBackground(ctx, { scrollX, param, time }) {
    drawSky(ctx, [[0, '#6a9394'], [0.55, '#bdd4c8'], [1, '#eef0e0']], {
      time,
      celestial: { type: 'sun', x: 300, y: 155, r: 42, color: '#fff3ce', glow: 'rgba(255, 245, 208, 0.4)' },
    });
    drawClouds(ctx, scrollX, 118, 'rgba(255, 255, 250, 0.65)', 5);
    drawMountainRange(ctx, scrollX, { baseY: GROUND_Y - 12, amp: 145, freq: 0.0029, seed: 9.1, colorTop: '#567f74', colorBottom: '#32524d', mistColor: 'rgba(238, 244, 236, 0.48)' });

    // 蜿蜒清溪与漂浮羽觞
    ctx.fillStyle = 'rgba(84, 144, 146, 0.78)';
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y - 76);
    ctx.quadraticCurveTo(420, GROUND_Y - 110, 780, GROUND_Y - 62);
    ctx.quadraticCurveTo(1060, GROUND_Y - 40, STAGE_W, GROUND_Y - 72);
    ctx.lineTo(STAGE_W, GROUND_Y - 12);
    ctx.lineTo(0, GROUND_Y - 12);
    ctx.closePath();
    ctx.fill();

    for (let i = 0; i < 4; i++) {
      const px = ((time * (32 + param * 48) + i * 310) % (STAGE_W + 100)) - 50;
      const py = GROUND_Y - 56 + Math.sin(px * 0.01) * 14;
      ctx.fillStyle = '#a83328';
      ctx.beginPath();
      ctx.ellipse(px, py, 11, 5.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f5ecd8';
      ctx.beginPath();
      ctx.ellipse(px, py - 1, 6, 2.8, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 翠竹成林
    [180, 215, 250, 1020, 1055, 1095].forEach((bx, idx) => {
      ctx.strokeStyle = '#3c6b53';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(bx, GROUND_Y - 6);
      ctx.lineTo(bx + Math.sin(time * 1.5 + idx) * 6, GROUND_Y - 220 - (idx % 3) * 35);
      ctx.stroke();
    });
  },
});

// 10 南北朝 · 敦煌初凿与民族交融
registerStation({
  id: '10-dunhuang',
  act: 2,
  title: '南北朝 · 敦煌初凿与民族交融',
  subtitle: 'NORTHERN & SOUTHERN · DUNHUANG',
  yearLabel: '南北朝（420—589）',
  region: '敦煌莫高窟 · 平城 · 洛阳',
  mood: 'turbulent',
  tourWeight: 1.15,
  tags: ['莫高窟366年初凿', '北魏孝文帝改革', '胡汉交融'],
  quote: '乱世崖壁千灯起，飞天飘带越千年。',
  dwell: '南北对峙战火未歇，北魏孝文帝迁都汉化、胡汉血脉深度相融；公元 366 年乐僔于鸣沙山崖壁凿下莫高窟第一窟。',
  audio: { main: '10-dunhuang' },
  particles: 'dust',
  road: { topColor: '#a87d52', bottomColor: '#5c4028', style: 'earth' },
  hamster: { outfit: 'yuan-jisun', lantern: true, wheelStyle: 'wood', mood: 'serene' },
  defaultParam: 0.65,
  controls: [
    { type: 'range', label: '点亮莫高窟佛龛', minLabel: '夕阳鸣沙崖壁', maxLabel: '千龛佛灯亮起', hint: '拉动点亮鸣沙山崖壁上的北朝洞窟佛龛，金光映照丝路古道。' },
  ],
  hotspots: [
    {
      label: '莫高窟开凿（366 年）',
      kind: '石窟',
      pos: [0.68, 0.42],
      lead: '前秦建元二年，僧人乐僔见三危山金光如万佛，在岩壁开凿了莫高窟第一个洞窟。',
      sections: [
        ['看什么', '夕阳映照着赭红砂岩崖壁，一排排蜂巢般的洞窟逐次亮起温暖灯火。'],
        ['史实依据', '敦煌莫高窟历经十六国、北朝、隋唐至元代千年营建，现存洞窟 735 个、壁画 4.5 万平方米。'],
        ['历史回响', '北朝动荡岁月中，印度犍陀罗艺术、西域龟兹乐舞与中原汉画在敦煌熔铸出举世无双的美学。'],
        ['再看一眼', '《齐民要术》也成书于北朝，总结了黄河中下游千余年农牧生产技术。'],
      ],
      links: [['数字敦煌', 'https://www.e-dunhuang.com/']],
    },
  ],
  drawBackground(ctx, { scrollX, param, time }) {
    const lit = Math.max(0, Math.min(1, param));
    drawSky(ctx, [[0, '#3c4c66'], [0.52, '#a86446'], [1, '#e6b274']], {
      time,
      stars: lit > 0.6 ? 25 : 0,
      celestial: { type: 'sun', x: 250, y: 175, r: 48, color: '#f8cc7c', glow: 'rgba(244, 158, 72, 0.45)' },
    });
    drawMountainRange(ctx, scrollX, { baseY: GROUND_Y - 12, amp: 150, freq: 0.003, seed: 10.4, colorTop: '#9c6442', colorBottom: '#5c3824' });

    // 鸣沙山崖壁与一排排佛龛洞窟
    ctx.fillStyle = '#824d33';
    ctx.beginPath();
    ctx.moveTo(460, GROUND_Y - 6);
    ctx.lineTo(500, GROUND_Y - 235);
    ctx.lineTo(1160, GROUND_Y - 220);
    ctx.lineTo(STAGE_W, GROUND_Y - 6);
    ctx.closePath();
    ctx.fill();

    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 7; col++) {
        const cx = 550 + col * 82;
        const cy = GROUND_Y - 175 + row * 56;
        const glow = lit * (0.55 + 0.45 * Math.sin(time * 2 + col + row));
        ctx.fillStyle = '#3a2218';
        ctx.beginPath();
        ctx.arc(cx, cy, 14, Math.PI, 0);
        ctx.lineTo(cx + 14, cy + 16);
        ctx.lineTo(cx - 14, cy + 16);
        ctx.closePath();
        ctx.fill();

        if (glow > 0.15) {
          const g = ctx.createRadialGradient(cx, cy + 4, 2, cx, cy + 4, 24 * glow);
          g.addColorStop(0, `rgba(255, 224, 132, ${0.85 * glow})`);
          g.addColorStop(1, 'rgba(235, 130, 52, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(cx, cy + 4, 24 * glow, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  },
});
