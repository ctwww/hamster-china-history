// 【垂直切片标杆站 08】三国 · 赤壁风云（丹霞赤壁摩崖 + 烈焰长江楼船 + 6头身周瑜诸葛亮黄盖 + 世界坐标动态 Tag）
import { registerStation } from '../../../core/registry.js';
import {
  drawChibiBackground,
  drawChibiMidTile,
  drawChibiCastTile,
  drawChibiRoad,
  drawChibiForeground,
} from '../../../engine/cinematic-epic-stations.js';

registerStation({
  id: '08-chibi',
  act: 2,
  verticalSlice: true,
  title: '三国 · 赤壁风云',
  subtitle: 'THREE KINGDOMS · BATTLE OF RED CLIFFS',
  yearLabel: '东汉末—三国（208）',
  region: '长江 · 赤壁古战场',
  mood: 'turbulent',
  tourWeight: 1.35,
  tags: ['赤壁之战', '借东风火攻', '三国鼎立'],
  quote: '大江东去，浪淘尽，千古风流人物。谈笑间，樯橹灰飞烟灭。',
  dwell: '建安十三年冬，长江赤壁烈焰冲天。曹操连舟折戟，孙刘联军以少胜多，三国鼎立大势由此定局。',
  audio: { main: '08-chibi' },
  particles: 'ash',
  road: { topColor: '#5c4336', bottomColor: '#2d201b', style: 'wood' },
  hamster: {
    outfit: 'han-cloak',
    cloak: true,
    lantern: true,
    wheelStyle: 'wood',
    mood: 'brave',
  },
  defaultParam: 0.78,
  controls: [
    {
      type: 'range',
      label: '借东风火势',
      minLabel: '江面沉云连舟',
      maxLabel: '东南风起 · 火烧赤壁',
      hint: '拉动东南风起，看长江楼船烈焰冲天映红赤壁丹霞摩崖；长按空格沿江岸战船木栈道缓缓骑行。',
    },
  ],
  hotspots: [
    // === 人物（3 处 · 绑定人物层世界坐标） ===
    {
      category: 'person',
      label: '大都督周瑜',
      kind: '人物',
      pos: [0.148, 0.54],
      anchor: { layer: 'cast', x: 188, y: 0.54 },
      lead: '建安十三年冬，年仅三十四岁的东吴大都督周瑜力排众议主战，运筹火攻大破曹军于长江赤壁。',
      sections: [
        ['看什么', '周瑜白袍银甲、大红帅袍披风随东南狂风猎猎翻飞，手按佩剑昂首凝望对岸冲天火海。'],
        ['史实依据', '正史《三国志·周瑜传》载周瑜分析曹军“远涉江湖、不习水土、必生疾病”，与黄盖共定诈降火攻之计，实为赤壁大捷首功。'],
        ['历史回响', '苏轼《念奴娇·赤壁怀古》盛赞“遥想公瑾当年，小乔初嫁了，雄姿英发”。'],
        ['再看一眼', '拉动「借东风火势」滑块，看周瑜身后江面战船瞬间燃起映天火光！'],
      ],
      links: [['《三国志·周瑜传》', 'https://ctext.org/sanguozhi/zhou-yu-zhuan/zh']],
    },
    {
      category: 'person',
      label: '诸葛亮',
      kind: '人物',
      pos: [0.355, 0.54],
      anchor: { layer: 'mid', x: 1280 + 455, y: 0.54 },
      lead: '诸葛亮受刘备之命出使柴桑舌战群儒，促成孙刘联盟，共抗曹操南征大军。',
      sections: [
        ['看什么', '诸葛亮身着素白鹤氅、头戴玄色纶巾，江风中从容轻摇白羽扇，气定神闲。'],
        ['史实依据', '《三国志·诸葛亮传》载诸葛亮说服孙权“若能与吴越之众与中国抗衡，不如早与之绝”，奠定孙刘联合抗曹的政治基石。'],
        ['历史回响', '孙刘两家以弱结盟，让赤壁之战成为中国历史上外交与军事相辅相成的经典范例。'],
        ['再看一眼', '江岸木栈道上的阿仓披着战袍、点亮暖灯，正屏息凝望滚滚长江。'],
      ],
      links: [['《三国志·诸葛亮传》', 'https://ctext.org/sanguozhi/zhu-ge-liang-zhuan/zh']],
    },
    {
      category: 'person',
      label: '黄盖与东吴水师',
      kind: '人物',
      pos: [0.605, 0.55],
      anchor: { layer: 'mid', x: 2560 + 775, y: 0.55 },
      lead: '东吴宿将黄盖亲率十艘满载薪草膏油的蒙冲斗舰诈降冲锋，点燃了烧毁曹军连舟的第一把火。',
      sections: [
        ['看什么', '玄铁甲胄的老将高举火把立于“吴”字大旗之前，整装待发冲向江心火船。'],
        ['史实依据', '《三国志·黄盖传》详载黄盖中箭落水，被吴军救起时竟一度未被认出，赤壁火攻之惨烈可见一斑。'],
        ['历史回响', '“周瑜打黄盖”的演义故事虽经文学渲染，但正史中黄盖孤勇火攻的壮烈却丝毫不减。'],
        ['再看一眼', '江面上正有一艘东吴蒙冲小舰与两艘曹军连环大楼船在烈焰中对峙。'],
      ],
      links: [['《三国志·黄盖传》', 'https://ctext.org/sanguozhi/huang-gai-zhuan/zh']],
    },

    // === 事物（2 处） ===
    {
      category: 'object',
      label: '白羽扇与帅旗',
      kind: '事物',
      pos: [0.375, 0.61],
      anchor: { layer: 'mid', x: 1280 + 472, y: 0.61 },
      lead: '“羽扇纶巾”与“吴”字赤旗，是赤壁文武合璧、以智破力的千古意象。',
      sections: [
        ['看什么', '诸葛亮手中随江风微摇的洁白羽扇，与右方迎风猎猎的“吴”字东吴大旗、引火火把遥相呼应。'],
        ['史实依据', '魏晋时期名士崇尚手执麈尾与羽扇清谈指挥，苏轼词中更将羽扇纶巾化作千古儒将风度。'],
        ['历史回响', '从东汉末年的群雄逐鹿到三国鼎立，谋略与勇气共同写就了最脍炙人口的英雄史诗。'],
        ['再看一眼', '配乐此时已切换为战鼓、京胡与古筝交织的《赤壁战鼓》。'],
      ],
      links: [['《三国志》', 'https://ctext.org/sanguozhi/zh']],
    },
    {
      category: 'object',
      label: '烈焰连环楼船',
      kind: '事物',
      pos: [0.51, 0.54],
      anchor: { layer: 'mid', x: 1280 + 645, y: 0.54 },
      lead: '曹操北方士卒不习水战，以铁索连环战船；岂料隆冬东南风急，连舟瞬间化作冲天火龙。',
      sections: [
        ['看什么', '三艘高耸汉代楼船在滚滚江浪中摇晃，随东南风势燃起熊熊火舌，倒映满江金红波光。'],
        ['史实依据', '《江表传》记黄盖“取蒙冲斗舰十艘，载燥荻枯柴，灌油其中，裹以帷幕，上建旌旗”，趁东南风急“同时发火，火烈风猛，船往如箭”。'],
        ['历史回响', '赤壁之战阻止了北方政权迅速吞并江南，直接奠定了魏、蜀、吴三国鼎立格局。'],
        ['再看一眼', '左右拉动「借东风火势」滑块，感受沉云对峙与火烧连营的震撼转变。'],
      ],
      links: [['《三国志·周瑜传》', 'https://ctext.org/sanguozhi/zhou-yu-zhuan/zh']],
    },

    // === 场景（1 处 · 绑定中景丹霞赤壁摩崖坐标） ===
    {
      category: 'scene',
      label: '赤壁丹霞摩崖',
      kind: '场景',
      pos: [0.69, 0.42],
      anchor: { layer: 'mid', x: 3840 + 895, y: 0.42 },
      lead: '长江南岸赤壁山崖峭壁如削，相传周瑜大捷后挥剑刻石，后世摩崖朱红“赤壁”二字至今赫然在目。',
      sections: [
        ['看什么', '江岸拔地而起的赤红丹霞峭壁在烈火映照下灼灼生辉，岩壁正中刻着雄浑朱红“赤壁”大字。'],
        ['史实依据', '今湖北赤壁市长江南岸仍保存着多处宋明摩崖石刻，其中最大楷书“赤壁”二字传为周瑜手迹（实为唐宋后人题刻纪念）。'],
        ['历史回响', '滚滚长江东逝水，赤壁不仅是一场决定天下三分的古战场，更成了中国人心中英雄豪情的永恒坐标。'],
        ['再看一眼', '长按空格踩踏，沿着江岸木栈道穿过滚滚江涛与三位三国英豪。'],
      ],
      links: [['中国国家博物馆 · 三国文物', 'https://www.chnmuseum.cn/']],
    },
  ],
  drawBackground(ctx, kit) {
    drawChibiBackground(ctx, kit);
  },
  drawMidTile(ctx, kit) {
    drawChibiMidTile(ctx, kit);
  },
  cinematicCastTile(ctx, time, groundY, param, kit) {
    drawChibiCastTile(ctx, time, groundY, kit);
  },
  cinematicRoad(ctx, scrollX) {
    drawChibiRoad(ctx, scrollX);
  },
  cinematicForeground(ctx, kit) {
    drawChibiForeground(ctx, kit);
  },
});
