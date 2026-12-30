// 全 6 幕 · 25 站深度史实考据：代表性历史人物 + 时代市井/军旅群像 + 人物考据卡
// 通过 registerStationPatch 无侵入注入，保证 25 站无一空场、每一站一眼认出朝代与历史人物！
import { registerStationPatch } from '../core/registry.js';

const STATION_CASTS = {
  // === 第一幕 · 礼乐初兴与列国纷争 ===
  '01-sanhuang': {
    cast: [
      { x: 185, scale: 1.0, type: 'person', color: '#b4824f', trim: '#f0d8b2', sash: '#6c3e26', hat: 'none', pose: 'staff', badge: '大禹' },
      { x: 640, scale: 0.96, type: 'person', color: '#9c6e46', trim: '#d8b482', sash: '#4a3525', hat: 'none', pose: 'cup', badge: '制陶先民' },
      { x: 895, scale: 0.92, type: 'person', color: '#7d6448', trim: '#c9aa7d', sash: '#4a3525', hat: 'none', pose: 'idle' },
    ],
    extraHotspots: [
      {
        label: '大禹与先民治水',
        kind: '人物',
        pos: [0.15, 0.56],
        lead: '大禹改鲧“堵水”为“疏导”，十三年“三过家门而不入”，奠定早期华夏部落联盟与国家雏形。',
        sections: [
          ['看什么', '大禹手执治水木耒立于黄河台地，旁有先民守着彩陶窑火与陶轮。'],
          ['史实依据', '《史记·夏本纪》载禹“卑宫室，致费于沟淢”，结合良渚古城外围水利系统考古，可见新石器晚期已具备惊人的社会组织力。'],
          ['为什么重要', '治水协作促成了跨氏族的公共权力，是从村落走向早期国家的关键一跃。'],
          ['再看一眼', '制陶先民身旁的彩陶罐正随火候显现鱼纹，展现先民对美的最初追求。'],
        ],
        links: [['《史记·夏本纪》', 'https://ctext.org/shiji/xia-ben-ji/zh']],
      },
    ],
  },

  '02-xiashang': {
    cast: [
      { x: 205, scale: 1.0, type: 'person', color: '#4c5c58', trim: '#d9b56c', sash: '#8c3426', hat: 'scholar', hatColor: '#36302b', pose: 'scroll', badge: '商代贞人' },
      { x: 560, scale: 0.96, type: 'person', color: '#6c4d38', trim: '#c9a060', sash: '#4a3222', hat: 'topknot', pose: 'staff', badge: '铸鼎工匠' },
      { x: 960, scale: 1.08, type: 'person', color: '#8c2d24', trim: '#eac46c', sash: '#d4a64c', cloak: '#6c221c', hat: 'crown', pose: 'sword', badge: '周武王' },
    ],
    extraHotspots: [
      {
        label: '周武王与商代贞人',
        kind: '人物',
        pos: [0.75, 0.56],
        lead: '殷墟贞人用龟甲与神明对话，周武王姬发则在牧野誓师，开启“敬天保民”的周代八百年基业。',
        sections: [
          ['看什么', '左侧贞人捧龟甲占卜，中为铸鼎工匠，右侧周武王身披玄红战袍立于牧野战旗前。'],
          ['史实依据', '《尚书·牧誓》载武王左杖黄钺、右秉白旄以麾；商代甲骨文中记录了数十位专职占卜的“贞人”名号。'],
          ['为什么重要', '从殷商重鬼神占卜到西周重德行民心，决定了中华文明此后三千年的世俗理性底色。'],
          ['再看一眼', '切换右上角「殷墟甲骨」与「牧野之战」节拍，感受青铜编钟到战鼓号角的瞬间剧变。'],
        ],
        links: [['《尚书·牧誓》', 'https://ctext.org/shang-shu/oath-of-mu/zh']],
      },
    ],
  },

  '03-xizhou': {
    cast: [
      { x: 225, scale: 1.04, type: 'person', color: '#3b5963', trim: '#ebcb78', sash: '#b83b2c', hat: 'crown', hatColor: '#2d292a', beard: 'short', pose: 'scroll', badge: '周公' },
      { x: 565, scale: 0.98, type: 'person', color: '#506e6a', trim: '#e8c678', sash: '#9c3b2c', hat: 'scholar', hatColor: '#363230', pose: 'staff', badge: '钟磬乐师' },
      { x: 890, scale: 0.95, type: 'person', color: '#4c625c', trim: '#e4c272', sash: '#8b3224', hat: 'topknot', pose: 'idle' },
    ],
    extraHotspots: [
      {
        label: '周公旦制礼作乐',
        kind: '人物',
        pos: [0.18, 0.56],
        lead: '周公辅政平定三监之乱、营建洛邑、制礼作乐，被儒家奉为千古圣贤典范。',
        sections: [
          ['看什么', '周公手捧礼典竹册，身旁钟磬乐师敲响青铜编钟，礼乐之声和鸣。'],
          ['史实依据', '《尚书大传》称周公“一年救乱，二年克殷，三年践奄，四年建侯卫，五年营成周，六年制礼作乐”。'],
          ['为什么重要', '礼乐制度把宗法秩序化为优雅的仪式与音乐，深刻塑造了中国人的伦理与审美。'],
          ['再看一眼', '孔子晚年感叹“甚矣吾衰也！久矣吾不复梦见周公”，足见周公在中华文化中的分量。'],
        ],
        links: [['《史记·鲁周公世家》', 'https://ctext.org/shiji/lu-zhou-gong-shi-jia/zh']],
      },
    ],
  },

  '04-zhanguo': {
    cast: [
      { x: 175, scale: 1.02, type: 'person', color: '#4c6472', trim: '#e6d4b2', sash: '#8c4230', hat: 'topknot', beard: 'short', pose: 'scroll', badge: '孔子' },
      { x: 475, scale: 1.02, type: 'person', color: '#d8d4ca', trim: '#6c7a7c', sash: '#4a5458', hat: 'topknot', hair: '#cfccc6', beard: 'long', pose: 'staff', badge: '老子' },
      { x: 890, scale: 0.98, type: 'person', color: '#3f5e57', trim: '#d9b974', sash: '#7a3424', hat: 'scholar', hatColor: '#2d2928', pose: 'scroll', badge: '李冰' },
    ],
    extraHotspots: [
      {
        label: '孔子、老子与李冰',
        kind: '群星',
        pos: [0.16, 0.56],
        lead: '乱世往往催生最璀璨的思想：孔子周游列国倡仁礼，老子骑青牛出函谷关著《道德经》，李冰筑堰造福千秋。',
        sections: [
          ['看什么', '三位先贤同框于战国风云之中：竹简、拐杖与治水图卷各展其道。'],
          ['史实依据', '孔子（前551—前479）修订六经；老子曾任周守藏室之史；李冰约前256年任蜀郡太守。'],
          ['为什么重要', '诸子百家的思想交锋，构建了此后两千多年中国哲学、政治与伦理的全部核心命题。'],
          ['再看一眼', '看江水中的都江堰鱼嘴分水堤，两千多年过去仍在润泽天府之国。'],
        ],
        links: [['《史记·老子韩非列传》', 'https://ctext.org/shiji/lao-zi-han-fei-lie-zhuan/zh']],
      },
    ],
  },

  // === 第二幕 · 帝国一统与汉魏沧桑 ===
  '05-qin': {
    cast: [
      { x: 185, scale: 1.08, type: 'person', color: '#252124', trim: '#d9ae54', sash: '#b83b2c', cloak: '#4a1d19', hat: 'crown', hatColor: '#1f1c1e', beard: 'mustache', pose: 'sword', badge: '秦始皇' },
      { x: 640, scale: 1.04, type: 'person', color: '#3a3638', trim: '#c9a058', sash: '#8e2d22', cloak: '#5c241e', hat: 'helmet', pose: 'spear', badge: '蒙恬' },
      { x: 780, scale: 1.0, type: 'terracotta-line' },
    ],
    extraHotspots: [
      {
        label: '秦始皇与蒙恬',
        kind: '人物',
        pos: [0.15, 0.55],
        lead: '嬴政以十年扫灭六国，自称“始皇帝”；名将蒙恬北逐匈奴七百里，督修万里长城与秦直道。',
        sections: [
          ['看什么', '秦始皇玄衣纁裳、头戴十二旒冕冠；名将蒙恬披甲执戟，身后肃立秦兵马俑方阵。'],
          ['史实依据', '《史记·秦始皇本纪》载“分天下以为三十六郡，一法度衡石丈尺，车同轨，书同文字”。'],
          ['为什么重要', '尽管秦仅存十五载，但“大一统、郡县制、书同文、车同轨”的框架延续了两千多年。'],
          ['再看一眼', '阿仓迷你车正沿着秦直道金色六尺标准辙印奋力爬坡！'],
        ],
        links: [['《史记·秦始皇本纪》', 'https://ctext.org/shiji/qin-shi-huang-ben-ji/zh']],
      },
    ],
  },

  '06-xihan': {
    cast: [
      { x: 175, scale: 1.05, type: 'person', color: '#7a2520', trim: '#e8c468', sash: '#c99742', hat: 'helmet', pose: 'flag', propColor: '#b83226', propText: '汉', badge: '霍去病' },
      { x: 470, scale: 1.02, type: 'person', color: '#9c362a', trim: '#ebd082', sash: '#4a3022', hat: 'scholar', hatColor: '#2d2624', pose: 'flag', propColor: '#c94230', propText: '节', badge: '张骞' },
      { x: 615, scale: 1.0, type: 'camel-caravan' },
    ],
    extraHotspots: [
      {
        label: '霍去病与张骞',
        kind: '人物',
        pos: [0.15, 0.56],
        lead: '二十四岁的霍去病封狼居胥，张骞手持汉节十三年不失，一文一武打通大汉西域格局。',
        sections: [
          ['看什么', '霍去病高举“汉”字战旗，张骞持“节”旌仗引领满载丝绸的骆驼商队西出阳关。'],
          ['史实依据', '《史记·卫将军骠骑列传》与《大宛列传》记载霍去病“匈奴未灭，何以家为”，张骞出使时随从百余人，归来仅剩二人。'],
          ['为什么重要', '铁骑开道、使节通商，从此欧亚大陆以“丝绸之路”紧密相连。'],
          ['再看一眼', '拉动滑块可在“漠北旌旗”与“丝路驼铃”之间切换配乐。'],
        ],
        links: [['《史记·大宛列传》', 'https://ctext.org/shiji/da-wan-lie-zhuan/zh']],
      },
    ],
  },

  '07-donghan': {
    cast: [
      { x: 195, scale: 1.02, type: 'person', color: '#4c6472', trim: '#e6d4b0', sash: '#8c3b2c', hat: 'scholar', hatColor: '#2d2827', pose: 'scroll', badge: '蔡伦' },
      { x: 515, scale: 1.0, type: 'person', color: '#5c6a64', trim: '#dfd0b0', sash: '#6c422c', hat: 'scholar', hatColor: '#322d2a', beard: 'short', pose: 'cup', badge: '张衡' },
      { x: 920, scale: 0.98, type: 'person', color: '#9e7c34', trim: '#e6c86e', sash: '#b83b24', hat: 'topknot', pose: 'flag', propColor: '#d9a434', propText: '黄天', badge: '汉末风云' },
    ],
    extraHotspots: [
      {
        label: '蔡伦与张衡',
        kind: '人物',
        pos: [0.16, 0.56],
        lead: '东汉既诞生了改进造纸术的蔡伦，也诞生了创制候风地动仪与浑天仪的大科学家张衡。',
        sections: [
          ['看什么', '蔡伦手捧洁白蔡侯纸卷，身旁纸页在洛阳城中轻盈翻飞。'],
          ['史实依据', '《后汉书》单独为蔡伦与张衡立传；张衡提出浑天说，指出月光为日光所照，并造候风地动仪。'],
          ['为什么重要', '造纸术让知识走出贵族竹简，成为全人类最廉价的文明载体。'],
          ['再看一眼', '切到第二段「黄巾起义」，感受盛世纸墨骤然跌入汉末烽烟的剧烈落差。'],
        ],
        links: [['《后汉书·张衡传》', 'https://ctext.org/hou-han-shu/zhang-heng-zhuan/zh']],
      },
    ],
  },

  // （08-chibi、14-an-lushan、25-kaiguo 已升维为独立电影分镜垂直切片，在各自站点文件内定义 6 头身人物与人/物/景动态锚点热点）

  '09-lanting': {
    cast: [
      { x: 225, scale: 1.03, type: 'person', color: '#dde5df', trim: '#4e7369', sash: '#3b5c54', hat: 'topknot', beard: 'short', pose: 'scroll', badge: '王羲之' },
      { x: 525, scale: 0.98, type: 'person', color: '#d4dfd8', trim: '#6c887e', sash: '#4c6c64', hat: 'scholar', hatColor: '#363636', pose: 'cup', badge: '谢安' },
      { x: 920, scale: 0.94, type: 'person', color: '#c8d8cf', trim: '#5c7c70', sash: '#446258', hat: 'topknot', pose: 'idle' },
    ],
    extraHotspots: [
      {
        label: '王羲之与谢安',
        kind: '人物',
        pos: [0.17, 0.56],
        lead: '“书圣”王羲之微醺挥就《兰亭集序》，东晋名相谢安于兰亭清溪旁谈笑风生。',
        sections: [
          ['看什么', '王羲之宽衫博带执卷立于清溪翠竹间，漆耳杯顺曲水缓缓漂来。'],
          ['史实依据', '《晋书·王羲之传》载永和九年暮春修禊，王羲之以鼠须笔、蚕茧纸乘兴挥毫，醒后重写百余遍竟无一能及原作。'],
          ['为什么重要', '魏晋名士在动荡乱世中发现的山水自然与个体生命之美，深刻影响了中国诗歌与书画。'],
          ['再看一眼', '后来谢安在淝水之战中以八万北府兵击退前秦苻坚大军，保住了东晋南朝文脉。'],
        ],
        links: [['《晋书·王羲之传》', 'https://ctext.org/jinshu/wang-xi-zhi-zhuan/zh']],
      },
    ],
  },

  '10-dunhuang': {
    cast: [
      { x: 215, scale: 1.02, type: 'person', color: '#b86832', trim: '#f0cf78', sash: '#8e2c20', hat: 'none', pose: 'staff', badge: '乐僔禅师' },
      { x: 485, scale: 0.96, type: 'person', color: '#4c6878', trim: '#d9b974', sash: '#8b4230', hat: 'hu', pose: 'lantern', badge: '石窟画工' },
      { x: 960, scale: 0.92, type: 'person', color: '#7d4c36', trim: '#e2c07a', sash: '#4a3022', hat: 'hu', pose: 'scroll' },
    ],
    extraHotspots: [
      {
        label: '乐僔禅师与石窟画工',
        kind: '人物',
        pos: [0.16, 0.56],
        lead: '公元 366 年，云游僧人乐僔见三危山夕阳金光如万佛，在鸣沙山岩壁开凿了莫高窟第一窟。',
        sections: [
          ['看什么', '乐僔持杖遥望崖壁，无名石窟画工提灯在洞窟前描绘飞天与佛本生故事。'],
          ['史实依据', '敦煌藏经洞出土的《莫高窟记》详载乐僔开窟与法良续凿的史实。'],
          ['为什么重要', '无数不留姓名的古代画工，在荒漠岩壁上留下了跨越千年的“墙壁上的博物馆”。'],
          ['再看一眼', '拉动滑块点亮整片鸣沙山崖壁佛龛，金光映照古道。'],
        ],
        links: [['数字敦煌', 'https://www.e-dunhuang.com/']],
      },
    ],
  },

  // === 第三幕 · 盛唐绝唱与宋元风云 ===
  '11-sui': {
    cast: [
      { x: 205, scale: 1.0, type: 'person', color: '#526470', trim: '#d9bc78', sash: '#7a3424', hat: 'scholar', hatColor: '#363230', pose: 'scroll', badge: '李春' },
      { x: 525, scale: 0.96, type: 'person', color: '#8c6b4e', trim: '#d8c4a0', sash: '#4e3826', hat: 'bamboo', pose: 'staff', badge: '运河纤夫' },
    ],
    extraHotspots: [
      {
        label: '赵州桥匠师李春',
        kind: '人物',
        pos: [0.16, 0.56],
        lead: '隋代杰出石匠李春设计建造的安济桥（赵州桥），首创“敞肩拱”结构，领先欧洲同类桥梁七百余年。',
        sections: [
          ['看什么', '李春手捧石拱营造图纸立于大运河与赵州桥前。'],
          ['史实依据', '唐代中书令张嘉贞《安济桥铭》记：“赵州洨河石桥，隋匠李春之迹也，制造奇特，人不知其所以为。”'],
          ['为什么重要', '赵州桥经历 1400 余年洪水地震至今完好，是中国古代工程力学的巅峰杰作。'],
          ['再看一眼', '拉动滑块从运河千帆滑向隋末烽烟，感受隋朝“功在千秋、急于一代”的历史叹息。'],
        ],
        links: [['《安济桥铭》', 'https://ctext.org/wiki.pl?if=gb&res=798332']],
      },
    ],
  },

  '12-zhenguan': {
    cast: [
      { x: 205, scale: 1.02, type: 'person', color: '#4c6478', trim: '#d8c8a2', sash: '#3a4c5c', hat: 'futou', beard: 'short', pose: 'staff', badge: '魏徵' },
      { x: 430, scale: 1.0, type: 'person', color: '#9e4a42', trim: '#e8d0a8', sash: '#7a2e24', hat: 'futou', pose: 'cup', badge: '房玄龄' },
      { x: 660, scale: 1.0, type: 'person', color: '#a89078', trim: '#e2d4bc', sash: '#6c5642', hat: 'none', pose: 'idle', badge: '送行老僧' },
      { x: 890, scale: 1.04, type: 'person', color: '#b5743c', trim: '#f0d284', sash: '#7a2e20', hat: 'none', pose: 'staff', badge: '玄奘' },
      { x: 1120, scale: 1.0, type: 'person', color: '#b05a3c', trim: '#e2b878', sash: '#8a4428', hat: 'none', beard: 'short', pose: 'cup', badge: '粟特领队' },
    ],
    extraHotspots: [
      {
        label: '西出长安的玄奘法师',
        kind: '人物',
        pos: [0.16, 0.55],
        lead: '贞观元年秋晨，玄奘背负经笈、拄锡杖出长安西门，迈向万里外的天竺；归国后于弘福寺、大慈恩寺译经十九年。',
        sections: [
          ['看什么', '玄奘剃光头顶披浅赭灰袈裟，负竹经笈与伞盖、右手拄锡杖，身体迈向西方却回眸望一眼长安城楼。'],
          ['史实依据', '《大慈恩寺三藏法师传》载其莫贺延碛立誓（转述：“宁可西行一步而不退，绝不东归半步而生”）；游学十七载、行程五万里。'],
          ['为什么重要', '贞观一朝的包容开放，让孤身求法成为可能；玄奘带回的梵经重塑了东亚精神世界。'],
          ['再看一眼', '城垣旁魏徵与房玄龄正远眺目送，长亭旁老僧居士捧干粮相送。'],
        ],
        links: [['《大唐大慈恩寺三藏法师传》', 'https://ctext.org/wiki.pl?if=gb&res=782312']],
      },
    ],
  },

  // （14-an-lushan 已升维至 act3/14-an-lushan.js 独立电影分镜垂直切片）

  '15-beisong': {
    cast: [
      { x: 205, scale: 1.0, type: 'person', color: '#5c7c80', trim: '#e6dac2', sash: '#4a3e32', hat: 'dongpo', pose: 'scroll', badge: '张择端' },
      { x: 525, scale: 0.98, type: 'person', color: '#6c6458', trim: '#dcd0b8', sash: '#4c625a', hat: 'scholar', hatColor: '#3a3632', pose: 'cup', badge: '毕昇' },
      { x: 890, scale: 1.06, type: 'person', color: '#dce0e2', trim: '#4c6478', sash: '#a82e24', cloak: '#b83226', hat: 'helmet', pose: 'flag', propColor: '#b83226', propText: '岳', badge: '岳飞' },
    ],
    extraHotspots: [
      {
        label: '张择端、毕昇与岳飞',
        kind: '人物',
        pos: [0.16, 0.55],
        lead: '画院画师张择端定格汴京繁华，布衣毕昇发明泥活字；靖康国难后，岳飞高举“岳”字旗誓雪国耻。',
        sections: [
          ['看什么', '左侧张择端执卷写生虹桥，中为手捧泥活字盘的毕昇，右侧风雪中岳飞银甲红披风高举“岳”字战旗。'],
          ['史实依据', '张择端《清明上河图》全长五米余、绘八百余人；沈括《梦溪笔谈》记“庆历中，有布衣毕昇，又为活版”；《宋史》载岳飞“精忠岳飞”四字由高宗手书。'],
          ['为什么重要', '北宋的文化创造与靖康后的家国悲歌，共同构成了宋代最动人的两极。'],
          ['再看一眼', '点击右上角两个节拍按钮，从汴京古筝烟火骤入靖康大雪寒风！'],
        ],
        links: [['《梦溪笔谈·活板》', 'https://ctext.org/wiki.pl?if=gb&res=542742']],
      },
    ],
  },

  '16-songyang': {
    cast: [
      { x: 205, scale: 1.02, type: 'person', color: '#4c5e6c', trim: '#d8d0c0', sash: '#384650', hat: 'scholar', hatColor: '#2d2d30', beard: 'short', pose: 'staff', badge: '文天祥' },
      { x: 540, scale: 0.98, type: 'person', color: '#7a4a36', trim: '#e6c478', sash: '#3a5a78', hat: 'scholar', hatColor: '#363230', beard: 'short', pose: 'scroll', badge: '关汉卿' },
      { x: 760, scale: 0.96, type: 'person', color: '#2d5873', trim: '#e6c064', sash: '#b83b2c', hat: 'bamboo', pose: 'flag', propColor: '#c99a49', propText: '驿', badge: '元代驿使' },
    ],
    extraHotspots: [
      {
        label: '文天祥与关汉卿',
        kind: '人物',
        pos: [0.16, 0.55],
        lead: '南宋状元宰相文天祥坚贞不屈留下《正气歌》；大元剧作家关汉卿写下《窦娥冤》，把市井悲欢搬上元曲戏台。',
        sections: [
          ['看什么', '文天祥青衫持节望海悲歌，中为执笔写元曲的关汉卿，右侧为高举“驿”字令旗的大都急递铺驿使。'],
          ['史实依据', '1279 年崖山海战后文天祥被押解大都，囚禁三年不屈就义；关汉卿一生创作杂剧六十余部，被列为“元曲四大家”之首。'],
          ['为什么重要', '易代动荡中，气节与戏曲成为抚慰人心、延续文化记忆的重要载体。'],
          ['再看一眼', '右侧景德镇巨型元青花梅瓶正绽放苏麻离青蓝白光华。'],
        ],
        links: [['《宋史·文天祥传》', 'https://ctext.org/wiki.pl?if=gb&res=92512']],
      },
    ],
  },

  // === 第四幕 · 紫禁风华与王朝周期 ===
  '17-ming-zhenghe': {
    cast: [
      { x: 205, scale: 1.06, type: 'person', color: '#a82e24', trim: '#f0cf75', sash: '#d4a444', cloak: '#7a1f18', hat: 'crown', hatColor: '#262224', pose: 'scroll', badge: '郑和' },
      { x: 530, scale: 0.98, type: 'person', color: '#4c625c', trim: '#d8bc78', sash: '#7c3424', hat: 'scholar', hatColor: '#302d2c', pose: 'scroll', badge: '蒯祥' },
    ],
    extraHotspots: [
      {
        label: '郑和与紫禁城总设计蒯祥',
        kind: '人物',
        pos: [0.16, 0.55],
        lead: '三宝太监郑和七下西洋扬威印度洋；建筑奇才蒯祥主持设计并营建了北京紫禁城太和殿与天安门。',
        sections: [
          ['看什么', '郑和身着明代大红蟒袍展开《郑和航海图》，身旁工匠蒯祥手捧紫禁城营造图卷。'],
          ['史实依据', '郑和（1371—1433）云南回族人，28 年间七次远航；蒯祥官至工部侍郎，时人尊为“蒯鲁班”。'],
          ['为什么重要', '海洋探索与宏伟都城营建，双双彰显了明初领先世界的组织能力与工艺水准。'],
          ['再看一眼', '切换右上角两个节拍，可对比紫禁城金瓦与郑和四桅宝船！'],
        ],
        links: [['《明史·郑和传》', 'https://ctext.org/wiki.pl?if=gb&res=782132']],
      },
    ],
  },

  '18-ming-jiangnan': {
    cast: [
      { x: 205, scale: 1.04, type: 'person', color: '#5c4e46', trim: '#d9b25a', sash: '#9c2e24', hat: 'helmet', pose: 'spear', badge: '戚继光' },
      { x: 525, scale: 0.98, type: 'person', color: '#4c6d66', trim: '#e4d8be', sash: '#6c4a30', hat: 'scholar', hatColor: '#2d2c2c', beard: 'short', pose: 'staff', badge: '李时珍' },
      { x: 860, scale: 0.98, type: 'person', color: '#5c7078', trim: '#e4d8c0', sash: '#4a5a62', hat: 'scholar', hatColor: '#323030', pose: 'scroll', badge: '宋应星' },
    ],
    extraHotspots: [
      {
        label: '戚继光、李时珍与宋应星',
        kind: '群星',
        pos: [0.16, 0.55],
        lead: '抗倭名将戚继光保境安民；医圣李时珍耗时二十七载成《本草纲目》；宋应星写就《天工开物》。',
        sections: [
          ['看什么', '戚继光披甲执枪，李时珍执采药杖，宋应星捧工艺图谱，武备、医学与实学交相辉映。'],
          ['史实依据', '戚继光著《纪效新书》创“鸳鸯阵”扫平东南倭患；李时珍《本草纲目》载药 1892 种；宋应星《天工开物》系统总结农业与手工业技术。'],
          ['为什么重要', '晚明江南的市民社会与实学思潮，展现出中国传统科技总结期的最后高峰。'],
          ['再看一眼', '拉动滑块可在明砖石长城与江南粉墙黛瓦水车之间切换。'],
        ],
        links: [['《明史·戚继光传》', 'https://ctext.org/wiki.pl?if=gb&res=783512']],
      },
    ],
  },

  '19-jiashen': {
    cast: [
      { x: 215, scale: 1.0, type: 'person', color: '#464448', trim: '#9c948c', sash: '#2e2c30', hat: 'crown', hatColor: '#302c2e', hunch: true, pose: 'staff', badge: '崇祯帝' },
      { x: 540, scale: 1.02, type: 'person', color: '#5c4e48', trim: '#b49e84', sash: '#6c2822', cloak: '#4a3832', hat: 'helmet', pose: 'spear', badge: '山海关守将' },
    ],
    extraHotspots: [
      {
        label: '甲申之变 · 崇祯十七年',
        kind: '人物',
        pos: [0.16, 0.55],
        lead: '1644 年春，明思宗朱由检在位十七年勤政却难挽大厦将倾，李自成破京后于煤山（今景山）殉国。',
        sections: [
          ['看什么', '风雪残阳中，崇祯素袍孤影与山海关守关明将定格了大明王朝最后的苍凉背影。'],
          ['史实依据', '《明史》评崇祯“在位十有七年，不迩声色，忧勤惕励，殚心治理”，然小冰期大旱、瘟疫、财政枯竭与内外夹击终致覆亡。'],
          ['为什么重要', '甲申之变是中国帝制王朝周期律最令人唏嘘的历史瞬间。'],
          ['再看一眼', '红墙紫禁城又一次在画面右侧静默矗立，雪花落满金瓦。'],
        ],
        links: [['《明史·庄烈帝本纪》', 'https://ctext.org/wiki.pl?if=gb&res=784362']],
      },
    ],
  },

  '20-qing-liyuan': {
    cast: [
      { x: 225, scale: 1.04, type: 'person', color: '#c8382c', trim: '#f4d278', sash: '#e6b852', cloak: '#9c2620', hat: 'opera', pose: 'ribbon', propColor: '#f2cc68', badge: '梨园名伶' },
      { x: 545, scale: 0.98, type: 'person', color: '#334d66', trim: '#d8b464', sash: '#4a3828', hat: 'scholar', hatColor: '#262426', beard: 'mustache', pose: 'scroll', badge: '纪晓岚' },
    ],
    extraHotspots: [
      {
        label: '京剧名伶与《四库全书》总纂纪昀',
        kind: '人物',
        pos: [0.18, 0.55],
        lead: '乾隆朝一方面由纪昀等编纂《四库全书》集传统典籍之大成，另一方面徽班进京孕育出唱念做打俱佳的京剧艺术。',
        sections: [
          ['看什么', '茶园戏台前京剧名伶头戴珠翠、甩动水袖彩帛亮相，一旁纪晓岚执书卷微笑旁观。'],
          ['史实依据', '《四库全书》收书 3500 余种、近 8 万卷；同治光绪年间“同光十三绝”将京剧推向国粹高峰。'],
          ['为什么重要', '京剧融合文学、音乐、舞蹈与美术，成为中国传统表演艺术的集大成者。'],
          ['再看一眼', '听着京胡与京剧锣鼓经，这是古老帝国步入近代风暴前最后的繁华夜色。'],
        ],
        links: [['故宫博物院 · 京剧文物', 'https://www.dpm.org.cn/']],
      },
    ],
  },

  // === 第五幕 · 千年变局、战火与觉醒 ===
  '21-wanqing': {
    cast: [
      { x: 205, scale: 1.04, type: 'person', color: '#2b3d52', trim: '#e2bc64', sash: '#8e281e', hat: 'scholar', hatColor: '#22262c', beard: 'short', pose: 'sword', badge: '邓世昌' },
      { x: 530, scale: 1.02, type: 'person', color: '#4c545a', trim: '#d4bc8c', sash: '#6c4a2e', hat: 'scholar', hatColor: '#323232', pose: 'scroll', badge: '詹天佑' },
    ],
    extraHotspots: [
      {
        label: '邓世昌与詹天佑',
        kind: '人物',
        pos: [0.16, 0.55],
        lead: '黄海海战中致远舰管带邓世昌驾舰撞向敌舰壮烈殉国；留美归来的詹天佑修成京张铁路，击碎洋人轻蔑。',
        sections: [
          ['看什么', '邓世昌深蓝官服按剑望海，詹天佑戴礼帽展开京张铁路青龙桥“人”字形线路测绘蓝图。'],
          ['史实依据', '1894 年 9 月 17 日黄海海战邓世昌与全舰二百余官兵殉国；1909 年京张铁路提前两年全线通车，詹天佑被誉为“中国铁路之父”。'],
          ['为什么重要', '在民族最沉痛的屈辱里，一代先驱以生命与实业挺起脊梁。'],
          ['再看一眼', '看蒸汽机车喷吐白汽，阿仓正骑着迷你车沿京张铁轨奋力爬坡！'],
        ],
        links: [['詹天佑纪念馆', 'https://www.crtmuseum.com/']],
      },
    ],
  },

  '22-xinhai': {
    cast: [
      { x: 205, scale: 1.04, type: 'person', color: '#384654', trim: '#dfd4c0', sash: '#2c3642', hat: 'scholar', hatColor: '#343230', beard: 'mustache', pose: 'staff', badge: '孙中山' },
      { x: 515, scale: 0.92, type: 'person', color: '#7a5c48', trim: '#e6d4b8', sash: '#4a382c', hat: 'none', pose: 'flag', propColor: '#f2e8d4', propText: '号外', badge: '民国报童' },
    ],
    extraHotspots: [
      {
        label: '孙中山与共和初曙',
        kind: '人物',
        pos: [0.16, 0.55],
        lead: '1911 年辛亥革命爆发，孙中山被推举为中华民国临时大总统，提出“振兴中华”的时代强音。',
        sections: [
          ['看什么', '孙中山身着中山装执手杖立于石库门街头，身旁报童高举“号外”奔走呼喊，老式有轨电车叮当驶过。'],
          ['史实依据', '1894 年孙中山在檀香山创立兴中会，首次喊出“振兴中华”；1912 年元旦在南京宣誓就职。'],
          ['为什么重要', '辛亥革命推翻了统治中国两千多年的君主专制制度，打开了中国进步潮流的闸门。'],
          ['再看一眼', '拉动滑块看老式有轨电车缓缓驶过上海石库门红砖拱券。'],
        ],
        links: [['辛亥革命博物院', 'https://www.1911museum.cn/']],
      },
    ],
  },

  '23-wusi': {
    cast: [
      { x: 205, scale: 1.04, type: 'person', color: '#4c5c6c', trim: '#e6dfd0', sash: '#36424e', hat: 'none', beard: 'mustache', pose: 'scroll', badge: '李大钊' },
      { x: 515, scale: 1.0, type: 'person', color: '#3e5266', trim: '#ebe3d4', sash: '#b83b2c', hat: 'none', pose: 'flag', propColor: '#f7f0e2', propText: '外争主权', badge: '五四青年' },
      { x: 960, scale: 0.98, type: 'person', color: '#4c5864', trim: '#e4dcd0', sash: '#323c46', hat: 'none', pose: 'scroll', badge: '陈独秀' },
    ],
    extraHotspots: [
      {
        label: '李大钊、陈独秀与五四青年',
        kind: '人物',
        pos: [0.16, 0.55],
        lead: '北大红楼里，李大钊与陈独秀创办《每周评论》《新青年》，点燃“爱国、进步、民主、科学”的五四火炬。',
        sections: [
          ['看什么', '红砖北大红楼沐浴晨光，五四青年高举“外争主权”横幅，油墨号外满天飞舞。'],
          ['史实依据', '李大钊发表《我的马克思主义观》，陈独秀创办《新青年》；五四运动中青年学生走上街头，随后上海六七万工人大罢工声援。'],
          ['为什么重要', '这是中华民族从沉沦走向全面觉醒的伟大历史转折点。'],
          ['再看一眼', '阿仓也戴上了飘动的民国青年围巾，加速踩踏向前！'],
        ],
        links: [['北大红楼纪念馆', 'https://www.bdhlmuseum.cn/']],
      },
    ],
  },

  '24-kangzhan': {
    cast: [
      { x: 205, scale: 1.04, type: 'person', color: '#5c6454', trim: '#c8b48c', sash: '#5c3c28', hat: 'helmet', pose: 'spear', badge: '抗战守军' },
      { x: 525, scale: 0.98, type: 'person', color: '#4a5c6c', trim: '#e4dcc8', sash: '#3a4a58', hat: 'none', pose: 'scroll', badge: '西南联大' },
      { x: 840, scale: 1.0, type: 'person', color: '#5c6e56', trim: '#e2d0a8', sash: '#b83b2c', hat: 'liberation', pose: 'flag', propColor: '#de2910', propText: '胜利', badge: '延安灯火' },
    ],
    extraHotspots: [
      {
        label: '抗战守军、西南联大与延安',
        kind: '人物',
        pos: [0.16, 0.55],
        lead: '正面战场浴火守土、西南联大茅屋弦歌不辍、延安窑洞灯火长明，四万万同胞共赴国难，终迎 1945 胜利！',
        sections: [
          ['看什么', '卢沟桥与长城畔守军执戈屹立，西南联大学者长衫讲学不辍，延安红旗在东方破晓中迎风舒展。'],
          ['史实依据', '1931 至 1945 年十四年抗战，中国军民付出 3500 万以上伤亡的巨大民族牺牲，支撑起世界反法西斯战争的东方主战场。'],
          ['为什么重要', '这是近代以来中国反抗外敌入侵取得的第一次完全胜利，重新确立了中国在世界上的大国地位。'],
          ['再看一眼', '把滑块滑向右侧，黑夜褪去、1945 破晓金光照亮我们第三次重逢的长城！'],
        ],
        links: [['中国人民抗日战争纪念馆', 'https://www.1937china.com/']],
      },
    ],
  },

  // （25-kaiguo 已升维至 act6/25-kaiguo.js 独立电影分镜垂直切片）
};

// 已完成四维工业级升级的 23 个站点自带完整考据热点与 patrolId，跳过旧 casts.js 注入避免热点叠字（13 与 25 保持原样）
const UPGRADED_STATION_IDS = new Set([
  '01-sanhuang', '02-xiashang', '03-xizhou', '04-zhanguo',
  '05-qin', '06-xihan', '07-donghan', '08-chibi', '09-lanting', '10-dunhuang',
  '11-sui', '12-zhenguan', '14-an-lushan', '15-beisong', '16-songyang',
  '17-ming-zhenghe', '18-ming-jiangnan', '19-jiashen', '20-qing-liyuan',
  '21-wanqing', '22-xinhai', '23-wusi', '24-kangzhan',
]);

export function applyAllStationCasts() {
  for (const [stationId, patch] of Object.entries(STATION_CASTS)) {
    if (UPGRADED_STATION_IDS.has(stationId)) continue;
    registerStationPatch(stationId, patch);
  }
}
