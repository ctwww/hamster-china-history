// 仓鼠主角「阿仓」全历史多朝代皮肤与情绪表情映射表（Single Source of Truth）
// 零外部依赖纯 ESM 数据模块，供 store、art-loader 与 hamster-rig 共享解析

export const DEFAULT_HAMSTER_SKIN_ID = 'tang-prosperous';

const DEFAULT_PROCESSED_DIR = './assets/hamster/processed';
const SKINS_ASSET_ROOT = './assets/hamster/skins';

function freezeSkin(meta) {
  return Object.freeze({
    ready: false,
    fallbackSkinId: DEFAULT_HAMSTER_SKIN_ID,
    ribbonColor: '#2b272a',
    lanternStyle: 'warm',
    isTragicNative: false,
    ...meta,
    cloakStyle: Object.freeze({
      fillTop: '#4a403a',
      fillBottom: '#695d54',
      stroke: '#261d18',
      fold: 'rgba(28, 20, 16, 0.34)',
      ...(meta.cloakStyle || {}),
    }),
  });
}

// 全历史时代与情绪皮肤常量映射表（共 17 套，涵盖上古至近现代及乱世专属形态）
export const HAMSTER_SKINS = Object.freeze({
  'tang-prosperous': freezeSkin({
    id: 'tang-prosperous',
    name: '盛唐繁华',
    era: '盛唐 · 开元天宝',
    outfitDesc: '朱红金边唐袍 + 黑纱幞头',
    expression: 'happy',
    turbulentExpression: 'scared',
    expressionDesc: '开心大笑',
    assetDir: DEFAULT_PROCESSED_DIR,
    fallbackSkinId: null,
    ready: true,
    ribbonColor: '#2b272a',
    lanternStyle: 'tang',
    turbulentVariant: 'tang-tragic',
    cloakStyle: {
      fillTop: '#52463f',
      fillBottom: '#73655a',
      stroke: '#2b2019',
    },
  }),
  'tang-scholar': freezeSkin({
    id: 'tang-scholar',
    name: '盛唐文官青袍',
    era: '盛唐 · 朝堂与诗坛',
    outfitDesc: '盛唐青绿色圆领官袍 + 乌黑革带 + 软脚幞头 + 青碧围巾',
    expression: 'happy',
    turbulentExpression: 'sad',
    ready: true,
    assetDir: `${SKINS_ASSET_ROOT}/tang-scholar`,
    fallbackSkinId: 'watercolor-tang',
    ribbonColor: '#2f635c',
    lanternStyle: 'tang',
    cloakStyle: {
      fillTop: '#2f5f5a',
      fillBottom: '#467d76',
      stroke: '#15302d',
      fold: 'rgba(28, 20, 16, 0.34)',
    },
  }),
  'tang-armor': freezeSkin({
    id: 'tang-armor',
    name: '盛唐明光铠',
    era: '盛唐 · 边塞与禁军',
    outfitDesc: '朱红唐袍外罩银金明光铠（双圆护镜）+ 红缨兜鍪 + 玄黑披风',
    expression: 'brave',
    turbulentExpression: 'brave',
    ready: true,
    assetDir: `${SKINS_ASSET_ROOT}/tang-armor`,
    fallbackSkinId: 'watercolor-tang',
    ribbonColor: '#b94a38',
    lanternStyle: 'tang',
    cloakStyle: {
      fillTop: '#4a403a',
      fillBottom: '#695d54',
      stroke: '#261d18',
      fold: 'rgba(28, 20, 16, 0.34)',
    },
  }),
  'tang-tragic': freezeSkin({
    id: 'tang-tragic',
    name: '安史之乱·乱世沧桑',
    era: '中唐 · 安史之乱',
    outfitDesc: '磨损灰褐粗麻披风',
    expression: 'sad',
    turbulentExpression: 'sad',
    ready: true,
    expressionDesc: '坚毅凝重微忧神情',
    assetDir: `${SKINS_ASSET_ROOT}/tang-tragic`,
    fallbackSkinId: 'watercolor-tang',
    ribbonColor: '#3a3430',
    lanternStyle: 'warm',
    isTragicNative: true,
    cloakStyle: {
      fillTop: '#433c38',
      fillBottom: '#655b52',
      stroke: '#231c18',
    },
  }),
  neolithic: freezeSkin({
    id: 'neolithic',
    name: '三皇五帝·文明初曙',
    era: '上古 · 三皇五帝',
    outfitDesc: '古朴麻布兽皮小裙',
    expression: 'curious',
    turbulentExpression: 'scared',
    ready: true,
    expressionDesc: '好奇纯真笑',
    assetDir: `${SKINS_ASSET_ROOT}/neolithic`,
    fallbackSkinId: 'watercolor-tang',
    ribbonColor: '#7a5334',
    lanternStyle: 'warm',
    cloakStyle: {
      fillTop: '#5a493b',
      fillBottom: '#78634e',
      stroke: '#2d2016',
    },
  }),
  'shang-zhou': freezeSkin({
    id: 'shang-zhou',
    name: '夏商西周·礼乐青铜',
    era: '夏商西周 · 礼乐青铜',
    outfitDesc: '青碧古袍 + 玉佩发带',
    expression: 'happy',
    expressionDesc: '端庄微笑',
    assetDir: `${SKINS_ASSET_ROOT}/shang-zhou`,
    fallbackSkinId: 'tang-prosperous',
    ribbonColor: '#2f5754',
    lanternStyle: 'warm',
    cloakStyle: {
      fillTop: '#3d4f4d',
      fillBottom: '#5c706c',
      stroke: '#202928',
    },
  }),
  'shang-dynasty': freezeSkin({
    id: 'shang-dynasty',
    name: '夏商·殷墟青铜礼制',
    era: '夏商 · 二里头与殷墟',
    outfitDesc: '交领窄袖云雷衣褶裳 + 兽面蔽膝 + 卷绕頍带玉笄',
    expression: 'happy',
    turbulentExpression: 'scared',
    ready: true,
    expressionDesc: '古朴英气微笑',
    assetDir: `${SKINS_ASSET_ROOT}/shang-dynasty`,
    fallbackSkinId: 'watercolor-tang',
    ribbonColor: '#9f3b2c',
    lanternStyle: 'warm',
    cloakStyle: {
      fillTop: '#364643',
      fillBottom: '#52645e',
      stroke: '#1c2422',
    },
  }),
  'xizhou-ritual': freezeSkin({
    id: 'xizhou-ritual',
    name: '西周·周礼玄纁礼服',
    era: '西周 · 礼乐制度确立',
    outfitDesc: '玄衣纁裳广袖礼服 + 爵弁红缨 + 成组组玉佩',
    expression: 'serene',
    turbulentExpression: 'sad',
    ready: true,
    expressionDesc: '温润端方微笑',
    assetDir: `${SKINS_ASSET_ROOT}/xizhou-ritual`,
    fallbackSkinId: 'watercolor-tang',
    ribbonColor: '#8c2d24',
    lanternStyle: 'warm',
    cloakStyle: {
      fillTop: '#322e33',
      fillBottom: '#514447',
      stroke: '#1d181c',
    },
  }),
  zhanguo: freezeSkin({
    id: 'zhanguo',
    name: '春秋战国·百家争鸣',
    era: '春秋战国 · 诸子百家',
    outfitDesc: '素雅儒士深衣 + 竹简',
    expression: 'curious',
    turbulentExpression: 'scared',
    ready: true,
    expressionDesc: '思索神态',
    assetDir: `${SKINS_ASSET_ROOT}/zhanguo`,
    fallbackSkinId: 'watercolor-tang',
    ribbonColor: '#4c555c',
    lanternStyle: 'warm',
    cloakStyle: {
      fillTop: '#494743',
      fillBottom: '#68645d',
      stroke: '#25221e',
    },
  }),
  'qin-han': freezeSkin({
    id: 'qin-han',
    name: '秦汉帝国·尚黑雄风',
    era: '秦汉 · 大一统帝国',
    outfitDesc: '玄黑朱红边秦汉袍 + 黑冠',
    expression: 'happy',
    expressionDesc: '坚定自信笑',
    assetDir: `${SKINS_ASSET_ROOT}/qin-han`,
    fallbackSkinId: 'tang-prosperous',
    ribbonColor: '#252124',
    lanternStyle: 'warm',
    cloakStyle: {
      fillTop: '#362e30',
      fillBottom: '#564445',
      stroke: '#1d1618',
    },
  }),
  'qin-emperor': freezeSkin({
    id: 'qin-emperor',
    name: '大秦帝国·尚黑雄风',
    era: '秦朝 · 大一统尚黑雄风',
    outfitDesc: '玄黑金红云纹秦代曲裾深衣 + 玄黑朱红边秦甲护肩 + 秦代玄黑高冠',
    expression: 'happy',
    turbulentExpression: 'scared',
    expressionDesc: '自信英气微笑',
    assetDir: `${SKINS_ASSET_ROOT}/qin-emperor`,
    fallbackSkinId: 'watercolor-tang',
    ready: true,
    ribbonColor: '#252124',
    lanternStyle: 'warm',
    cloakStyle: {
      fillTop: '#30282c',
      fillBottom: '#4d3c40',
      stroke: '#1a1416',
    },
  }),
  'han-dynasty': freezeSkin({
    id: 'han-dynasty',
    name: '大汉雄风·丝路华章',
    era: '汉朝 · 西汉东汉大一统',
    outfitDesc: '朱红米白金边大汉宽袖曲裾深衣 + 汉代黑纱高梁进贤冠',
    expression: 'happy',
    turbulentExpression: 'scared',
    expressionDesc: '明朗豁达微笑',
    assetDir: `${SKINS_ASSET_ROOT}/han-dynasty`,
    fallbackSkinId: 'watercolor-tang',
    ready: true,
    ribbonColor: '#9c2c24',
    lanternStyle: 'warm',
    cloakStyle: {
      fillTop: '#6e2822',
      fillBottom: '#963b32',
      stroke: '#2f1412',
    },
  }),
  'three-kingdoms': freezeSkin({
    id: 'three-kingdoms',
    name: '三国赤壁·儒将豪情',
    era: '东汉末三国 · 赤壁风云',
    outfitDesc: '银白玄青镶金边轻铠帅袍 + 赤红短披风 + 束发银冠',
    expression: 'brave',
    turbulentExpression: 'brave',
    expressionDesc: '沉着机敏英姿神情',
    assetDir: `${SKINS_ASSET_ROOT}/three-kingdoms`,
    fallbackSkinId: 'watercolor-tang',
    ready: true,
    ribbonColor: '#27464a',
    lanternStyle: 'warm',
    cloakStyle: {
      fillTop: '#7a2220',
      fillBottom: '#a6322d',
      stroke: '#2c1314',
    },
  }),
  'wei-jin': freezeSkin({
    id: 'wei-jin',
    name: '魏晋南北朝·风骨敦煌',
    era: '魏晋南北朝 · 兰亭敦煌',
    outfitDesc: '月白青襟宽袍',
    expression: 'serene',
    turbulentExpression: 'sad',
    ready: true,
    expressionDesc: '淡然悠然笑',
    assetDir: `${SKINS_ASSET_ROOT}/wei-jin`,
    fallbackSkinId: 'watercolor-tang',
    ribbonColor: '#4e7369',
    lanternStyle: 'warm',
    cloakStyle: {
      fillTop: '#4d5856',
      fillBottom: '#6f7c78',
      stroke: '#272e2d',
    },
  }),
  'sui-tang': freezeSkin({
    id: 'sui-tang',
    name: '隋唐初兴·贞观大运河',
    era: '隋唐初兴 · 贞观大运河',
    outfitDesc: '赭红金边行旅唐袍',
    expression: 'happy',
    turbulentExpression: 'sad',
    ready: true,
    expressionDesc: '意气风发笑',
    assetDir: `${SKINS_ASSET_ROOT}/sui-tang`,
    fallbackSkinId: 'watercolor-tang',
    ribbonColor: '#382a24',
    lanternStyle: 'tang',
    turbulentVariant: 'tang-tragic',
    cloakStyle: {
      fillTop: '#563f34',
      fillBottom: '#785a48',
      stroke: '#2c1d16',
    },
  }),
  'song-scholar': freezeSkin({
    id: 'song-scholar',
    name: '两宋风雅·汴京文韵',
    era: '两宋 · 汴京临安',
    outfitDesc: '天青宋制襕衫 + 东坡巾',
    expression: 'serene',
    turbulentExpression: 'sad',
    ready: true,
    expressionDesc: '温润书卷笑',
    assetDir: `${SKINS_ASSET_ROOT}/song-scholar`,
    fallbackSkinId: 'watercolor-tang',
    ribbonColor: '#364d56',
    lanternStyle: 'tang',
    cloakStyle: {
      fillTop: '#435259',
      fillBottom: '#62757e',
      stroke: '#212a2e',
    },
  }),
  'ming-guard': freezeSkin({
    id: 'ming-guard',
    name: '大明风华·飞鱼锦衣',
    era: '大明 · 永乐江南',
    outfitDesc: '大红金纹飞鱼服 + 乌纱翼善小帽',
    expression: 'happy',
    turbulentExpression: 'scared',
    ready: true,
    expressionDesc: '昂扬笑',
    assetDir: `${SKINS_ASSET_ROOT}/ming-guard`,
    fallbackSkinId: 'watercolor-tang',
    ribbonColor: '#2b2422',
    lanternStyle: 'tang',
    turbulentVariant: 'ming-qing-snow',
    cloakStyle: {
      fillTop: '#4a3230',
      fillBottom: '#6b4945',
      stroke: '#261817',
    },
  }),
  'ming-qing-snow': freezeSkin({
    id: 'ming-qing-snow',
    name: '明清易代·甲申落雪',
    era: '明清易代 · 甲申沧桑',
    outfitDesc: '深靛厚棉斗篷',
    expression: 'sad',
    turbulentExpression: 'sad',
    ready: true,
    expressionDesc: '沧桑沉静神情',
    assetDir: `${SKINS_ASSET_ROOT}/ming-qing-snow`,
    fallbackSkinId: 'watercolor-tang',
    ribbonColor: '#263246',
    lanternStyle: 'warm',
    isTragicNative: true,
    cloakStyle: {
      fillTop: '#2c3749',
      fillBottom: '#46556d',
      stroke: '#19202c',
    },
  }),
  'qing-opera': freezeSkin({
    id: 'qing-opera',
    name: '清前期·康乾梨园',
    era: '清前期 · 康乾梨园',
    outfitDesc: '藏青金纹马褂 + 瓜皮小帽',
    expression: 'cheerful',
    turbulentExpression: 'sad',
    ready: true,
    expressionDesc: '喜庆俏皮笑',
    assetDir: `${SKINS_ASSET_ROOT}/qing-opera`,
    fallbackSkinId: 'watercolor-tang',
    ribbonColor: '#243242',
    lanternStyle: 'tang',
    cloakStyle: {
      fillTop: '#344150',
      fillBottom: '#506275',
      stroke: '#1b232c',
    },
  }),
  'modern-youth': freezeSkin({
    id: 'modern-youth',
    name: '晚清至五四觉醒',
    era: '晚清民国 · 觉醒年代',
    outfitDesc: '民国靛蓝学生装 + 围巾报童帽',
    expression: 'brave',
    turbulentExpression: 'scared',
    ready: true,
    expressionDesc: '朝气热血神情',
    assetDir: `${SKINS_ASSET_ROOT}/modern-youth`,
    fallbackSkinId: 'watercolor-tang',
    ribbonColor: '#ded4c2',
    lanternStyle: 'warm',
    cloakStyle: {
      fillTop: '#3b444d',
      fillBottom: '#586470',
      stroke: '#1e242a',
    },
  }),
  'war-victory': freezeSkin({
    id: 'war-victory',
    name: '抗战与胜利',
    era: '抗战烽火与民族凯旋',
    outfitDesc: '朴素灰蓝粗布衣/军帽',
    expression: 'brave',
    turbulentExpression: 'brave',
    ready: true,
    expressionDesc: '坚定胜利微笑',
    assetDir: `${SKINS_ASSET_ROOT}/war-victory`,
    fallbackSkinId: 'watercolor-tang',
    ribbonColor: '#4c5c63',
    lanternStyle: 'warm',
    cloakStyle: {
      fillTop: '#40494d',
      fillBottom: '#5c686d',
      stroke: '#202629',
    },
  }),
  'war-sorrow': freezeSkin({
    id: 'war-sorrow',
    name: '烽火长城·山河含悲',
    era: '十四年抗战 · 民族危亡与悲壮抗争',
    outfitDesc: '洗旧灰绿粗布抗战军装 + 哀悼落泪',
    expression: 'sad',
    turbulentExpression: 'sad',
    ready: true,
    expressionDesc: '含泪哀悼悲伤神情',
    assetDir: `${SKINS_ASSET_ROOT}/war-sorrow`,
    fallbackSkinId: 'watercolor-tang',
    ribbonColor: '#3a423d',
    lanternStyle: 'warm',
    isTragicNative: true,
    cloakStyle: {
      fillTop: '#363c3a',
      fillBottom: '#4e5653',
      stroke: '#1c201f',
    },
  }),
  'festive-dawn': freezeSkin({
    id: 'festive-dawn',
    name: '1949 开国大典·光荣工人阿仓',
    era: '1949 · 人民万岁与新纪元晨光',
    outfitDesc: '1949 靛蓝工人装 + 大红光荣花 + 飘扬红围巾 + 工人帽',
    expression: 'cheerful',
    turbulentExpression: 'happy',
    ready: true,
    expressionDesc: '自豪阳光灿烂大笑',
    assetDir: `${SKINS_ASSET_ROOT}/festive-dawn`,
    fallbackSkinId: 'watercolor-tang',
    ribbonColor: '#c83226',
    lanternStyle: 'tang',
    cloakStyle: {
      fillTop: '#2c3d52',
      fillBottom: '#465c78',
      stroke: '#1b2634',
    },
  }),
  'watercolor-tang': freezeSkin({
    id: 'watercolor-tang',
    name: '新绘本·盛唐冬袄阿仓',
    era: '盛唐 · 现代哑光水粉绘本风',
    outfitDesc: '暖褐唐风圆领小袍 + 暖红围巾 + 复古小单车（无黑边哑光水粉）',
    expression: 'cheerful',
    expressionDesc: '温润欣喜童话书卷笑颜',
    assetDir: `${SKINS_ASSET_ROOT}/watercolor-tang`,
    fallbackSkinId: 'tang-prosperous',
    ribbonColor: '#b94a38',
    lanternStyle: 'tang',
    cloakStyle: {
      fillTop: '#7a5840',
      fillBottom: '#9c7557',
      stroke: '#4b3424',
    },
  }),
  // v3 全拆件原型：胖圆母头 + 8 表情头组 + 盛唐红袍 + 软脚幞头 + 独立围巾尾（modular-live-v3）
  'chubby-tang': freezeSkin({
    id: 'chubby-tang',
    name: '胖圆阿仓·盛唐红袍',
    era: '盛唐 · 胖圆水彩绘本风',
    outfitDesc: '盛唐赭红金纹圆领袍 + 黑革带 + 软脚幞头 + 朱红围巾（全拆件可动）',
    expression: 'happy',
    turbulentExpression: 'scared',
    expressionDesc: '胖圆脸九态表情头组：盛世欢笑、乱世含泪惊恐',
    assetDir: `${SKINS_ASSET_ROOT}/chubby-tang`,
    fallbackSkinId: 'watercolor-tang',
    ready: true,
    ribbonColor: '#b94a38',
    lanternStyle: 'tang',
    cloakStyle: {
      fillTop: '#7a5840',
      fillBottom: '#9c7557',
      stroke: '#4b3424',
    },
  }),
});

export const HAMSTER_SKIN_IDS = Object.freeze(Object.keys(HAMSTER_SKINS));

// 全历史 25 个主站到默认时代皮肤的精准映射表
export const STATION_HAMSTER_SKIN_MAP = Object.freeze({
  '01-sanhuang': 'neolithic',
  '02-xiashang': 'shang-dynasty',
  '03-xizhou': 'xizhou-ritual',
  '04-zhanguo': 'zhanguo',
  '05-qin': 'qin-emperor',
  '06-xihan': 'han-dynasty',
  '07-donghan': 'han-dynasty',
  '08-chibi': 'three-kingdoms',
  '09-lanting': 'wei-jin',
  '10-dunhuang': 'sui-tang',
  '11-sui': 'sui-tang',
  '12-zhenguan': 'watercolor-tang',
  '13-tang-changan': 'watercolor-tang',
  '14-an-lushan': 'tang-tragic',
  '15-beisong': 'song-scholar',
  '16-songyang': 'song-scholar',
  '17-ming-zhenghe': 'ming-guard',
  '18-ming-jiangnan': 'ming-guard',
  '19-jiashen': 'ming-qing-snow',
  '20-qing-liyuan': 'qing-opera',
  '21-wanqing': 'modern-youth',
  '22-xinhai': 'modern-youth',
  '23-wusi': 'modern-youth',
  '24-kangzhan': 'war-sorrow',
  '25-kaiguo': 'festive-dawn',
});

// 旧有站点 hamster.outfit 标识到新时代皮肤的兼容映射（供扩展站与快闪事件推导）
const OUTFIT_TO_SKIN_MAP = Object.freeze({
  neolithic: 'neolithic',
  'shang-zhou': 'shang-zhou',
  'qin-han': 'qin-han',
  'han-cloak': 'qin-han',
  'wei-jin': 'wei-jin',
  'tang-robe': 'tang-prosperous',
  'song-lanshan': 'song-scholar',
  'song-merchant': 'song-scholar',
  'yuan-jisun': 'song-scholar',
  'ming-feiyu': 'ming-guard',
  'ming-daopao': 'ming-guard',
  'qing-magua': 'qing-opera',
  'late-qing-eng': 'modern-youth',
  'minguo-student': 'modern-youth',
  'prc-1949': 'war-victory',
});

// 乱世微暗氛围默认叠色（克制压暗背景与反光，不脏仓鼠主体）
export const TURBULENT_ATMOSPHERE_TINT = 'rgba(20, 16, 26, 0.14)';

// 安全读取皮肤元数据；未知皮肤 ID 自动回落至默认盛唐皮肤
export function getHamsterSkinMeta(skinId) {
  if (typeof skinId === 'string' && Object.prototype.hasOwnProperty.call(HAMSTER_SKINS, skinId)) {
    return HAMSTER_SKINS[skinId];
  }
  return HAMSTER_SKINS[DEFAULT_HAMSTER_SKIN_ID];
}

function inferSkinByAct(act, mood) {
  switch (act) {
    case 1:
      return mood === 'turbulent' ? 'zhanguo' : 'shang-zhou';
    case 2:
      return 'qin-han';
    case 3:
      return mood === 'turbulent' ? 'tang-tragic' : 'tang-prosperous';
    case 4:
      return mood === 'turbulent' ? 'ming-qing-snow' : 'ming-guard';
    case 5:
      return mood === 'turbulent' ? 'war-victory' : 'modern-youth';
    case 6:
      return 'war-victory';
    default:
      return mood === 'turbulent' ? 'tang-tragic' : DEFAULT_HAMSTER_SKIN_ID;
  }
}

// 阿仓表情集合（由同一张胖圆母头派生的表情头组；旧版无表情头的皮肤自动回落默认头）
export const HAMSTER_EXPRESSIONS = Object.freeze(['happy', 'cheerful', 'curious', 'serene', 'solemn', 'sad', 'scared', 'brave', 'weeping']);
const HAMSTER_EXPRESSION_SET = new Set(HAMSTER_EXPRESSIONS);

function resolveExpression(station, skinMeta, effectiveMood) {
  const stExpr = typeof station?.hamster?.mood === 'string' ? station.hamster.mood.trim() : '';
  if (effectiveMood === 'turbulent') {
    // 乱世：站点可单独指定情绪；否则按皮肤的乱世默认（悲伤/惊恐/坚毅），原生悲剧皮肤默认悲伤，其余默认惊恐
    if (HAMSTER_EXPRESSION_SET.has(stExpr)) return stExpr;
    const turbulentExpr = skinMeta.turbulentExpression;
    if (HAMSTER_EXPRESSION_SET.has(turbulentExpr)) return turbulentExpr;
    if (skinMeta.isTragicNative) return 'sad';
    if (skinMeta.expression === 'brave') return 'brave';
    return 'scared';
  }
  if (HAMSTER_EXPRESSION_SET.has(stExpr)) return stExpr;
  if (effectiveMood === 'dawn') return skinMeta.id === 'war-victory' ? 'brave' : 'happy';
  return HAMSTER_EXPRESSION_SET.has(skinMeta.expression) ? skinMeta.expression : 'happy';
}

/**
 * 解析当前站点与情绪下阿仓应呈现的皮肤、表情与动态氛围叠加状态。
 * 优先级：
 * 1. 站点显式声明 `st.hamster.skin`（合法皮肤 ID）
 * 2. 25 站精准时代映射 `STATION_HAMSTER_SKIN_MAP[st.id]`
 * 3. 站点旧有 `st.hamster.outfit` 兼容推导
 * 4. 站点所属幕次 `st.act` + 当前 `mood` 推导
 * 5. 默认盛唐皮肤（乱世回落 `'tang-tragic'`）
 *
 * 当站内 `mood === 'turbulent'`（如拖动滑块由盛世转入乱世）时，自动开启乱世小披风、暖黄车灯与微暗氛围叠加；
 * 若为盛唐盛世皮肤且未显式锁定 `st.hamster.skin`，同时自动切换至 `'tang-tragic'`。
 */
export function resolveStationHamsterSkin(station, mood) {
  const st = (station && typeof station === 'object') ? station : {};
  const hamsterCfg = (st.hamster && typeof st.hamster === 'object') ? st.hamster : {};

  const rawMood = (typeof mood === 'string' && mood.trim())
    ? mood.trim()
    : ((typeof st.mood === 'string' && st.mood.trim()) ? st.mood.trim() : 'prosperous');
  const effectiveMood = rawMood;
  const isTurbulent = effectiveMood === 'turbulent';

  // 1. 优先读取站点显式声明的 hamster.skin
  const explicitSkinRaw = typeof hamsterCfg.skin === 'string' ? hamsterCfg.skin.trim() : '';
  const hasExplicitSkin = Boolean(
    explicitSkinRaw && Object.prototype.hasOwnProperty.call(HAMSTER_SKINS, explicitSkinRaw),
  );

  let baseSkinId;
  if (hasExplicitSkin) {
    baseSkinId = explicitSkinRaw;
  } else if (typeof st.id === 'string' && Object.prototype.hasOwnProperty.call(STATION_HAMSTER_SKIN_MAP, st.id)) {
    baseSkinId = STATION_HAMSTER_SKIN_MAP[st.id];
  } else if (typeof hamsterCfg.outfit === 'string' && Object.prototype.hasOwnProperty.call(OUTFIT_TO_SKIN_MAP, hamsterCfg.outfit)) {
    baseSkinId = OUTFIT_TO_SKIN_MAP[hamsterCfg.outfit];
  } else {
    baseSkinId = inferSkinByAct(st.act, effectiveMood);
  }

  if (!Object.prototype.hasOwnProperty.call(HAMSTER_SKINS, baseSkinId)) {
    baseSkinId = isTurbulent ? 'tang-tragic' : DEFAULT_HAMSTER_SKIN_ID;
  }

  // 2. 站内情绪由盛世滑向乱世时的动态变体切换（尊重显式 hamster.skin 声明）
  let skinId = baseSkinId;
  const baseMeta = HAMSTER_SKINS[baseSkinId];
  if (!hasExplicitSkin && isTurbulent && baseMeta.turbulentVariant && HAMSTER_SKINS[baseMeta.turbulentVariant]) {
    skinId = baseMeta.turbulentVariant;
  }

  const skinMeta = HAMSTER_SKINS[skinId] || HAMSTER_SKINS[DEFAULT_HAMSTER_SKIN_ID];
  const turbulentOverlay = isTurbulent;
  const cloakOverlay = isTurbulent || Boolean(hamsterCfg.cloak);
  const lanternOverlay = isTurbulent || Boolean(hamsterCfg.lantern) || hamsterCfg.accessory === 'lantern';
  const atmosphereTint = isTurbulent ? TURBULENT_ATMOSPHERE_TINT : null;
  const useCustomArt = hamsterCfg.useCustomArt !== false;
  const expression = resolveExpression(st, skinMeta, effectiveMood);

  return {
    id: skinMeta.id,
    skinId: skinMeta.id,
    baseSkinId,
    fallbackSkinId: skinMeta.fallbackSkinId || DEFAULT_HAMSTER_SKIN_ID,
    assetDir: skinMeta.assetDir,
    name: skinMeta.name,
    era: skinMeta.era,
    mood: effectiveMood,
    expression,
    isTurbulent,
    turbulentOverlay,
    cloakOverlay,
    lanternOverlay,
    atmosphereTint,
    useCustomArt,
    skin: skinMeta,
  };
}

// 便捷获取最终皮肤 ID 字符串
export function resolveHamsterSkinId(station, mood) {
  return resolveStationHamsterSkin(station, mood).skinId;
}
