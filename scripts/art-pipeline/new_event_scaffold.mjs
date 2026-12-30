#!/usr/bin/env node
/**
 * 《仓鼠骑游中国史》二级历史事件工业化脚手架生成工具
 *
 * 面向未来 150～250 个二级历史事件的批量化生产，一键生成符合宪法规范的：
 * 1. assets/stations/<eventId>/scene.json（声明式 v2 场景骨架 + 标准化 streetGrounding + 人/物/景图层）
 * 2. src/content/events/<eventId>.js（registerStation 二级历史事件定义 + dynastyId + eventOverview + 人/物/景热点骨架）
 * 3. 支持 --register 幂等追加注册到 src/content/events/index.js（避免重复注册）
 *
 * 用法：
 *   node scripts/art-pipeline/new_event_scaffold.mjs \
 *     --id e-qin-burning-books \
 *     --dynasty 07-qin \
 *     --title "焚书坑儒与大一统法度" \
 *     --panorama 3840 \
 *     --road stone-imperial
 *
 * 参数说明：
 *   --id <eventId>         必填，二级事件唯一 ID（小写字母/数字/连字符，如 e-qin-burning-books）
 *   --dynasty <dynastyId>  必填，所属朝代主站 ID（如 05-qin、07-qin）
 *   --title <事件名>        必填，中文事件标题（如 "焚书坑儒与大一统法度"）
 *   --panorama <宽度>       可选，长卷像素宽度，默认 3840（范围 1280..20480）
 *   --road <roadTheme>     可选，路面主题，默认 stone-imperial
 *                          可选值：stone-imperial | earth | boardwalk-river | snow-cobble | modern-rail
 *   --act <1..6>           可选，所属幕次（未传时自动从所属朝代主站推断，未命中默认 2）
 *   --after <stationId>    可选，插队锚点站点 ID（默认紧跟 --dynasty 之后）
 *   --year <yearLabel>     可选，历史年份标签（如 "秦始皇帝三十四年（前 213）"）
 *   --region <region>      可选，地理坐标说明
 *   --register             可选，若 src/content/events/index.js 已存在，自动幂等追加 import 注册语句
 *   --force                可选，允许覆盖已存在的 scene.json / 事件脚本（默认安全幂等拒绝覆盖）
 *   --out-root <dir>       可选，自定义输出根目录（用于 CI 或 /tmp 隔离演练）
 *   --help, -h             显示帮助信息
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..', '..');

const EVENT_ID_RE = /^[a-z0-9][a-z0-9_-]{1,63}$/;
const VALID_ROAD_THEMES = Object.freeze([
  'stone-imperial',
  'earth',
  'boardwalk-river',
  'snow-cobble',
  'modern-rail',
]);

const ROAD_THEME_ALIASES = Object.freeze({
  stone: 'stone-imperial',
  imperial: 'stone-imperial',
  palace: 'stone-imperial',
  dirt: 'earth',
  desert: 'earth',
  silkroad: 'earth',
  boardwalk: 'boardwalk-river',
  river: 'boardwalk-river',
  canal: 'boardwalk-river',
  jiangnan: 'boardwalk-river',
  snow: 'snow-cobble',
  winter: 'snow-cobble',
  cobble: 'snow-cobble',
  rail: 'modern-rail',
  tram: 'modern-rail',
  modern: 'modern-rail',
});

// 各路面主题对应的标准化街道接地缝合预设（确保零露底穿帮与合法共享路径）
const GROUNDING_PRESETS = Object.freeze({
  'stone-imperial': {
    wall: {
      src: './assets/shared/grounding/ground-palace-wall-clean.png',
      y: 554,
      height: 118,
      parallax: 1.0,
      alpha: 0.88,
      seamlessBlend: 72,
      tint: 'rgba(42, 26, 22, 0.18)',
    },
    hedge: {
      src: './assets/stations/13-tang-changan/props/prop-street-hedge.png',
      y: 558,
      height: 48,
      parallax: 1.0,
      alpha: 0.92,
      seamlessBlend: 64,
      tint: 'rgba(38, 30, 24, 0.12)',
    },
    baseMist: {
      y: 488,
      height: 70,
      topColor: 'rgba(244, 198, 128, 0)',
      midColor: 'rgba(154, 114, 78, 0.22)',
      bottomColor: 'rgba(58, 46, 44, 0.44)',
    },
  },
  earth: {
    wall: {
      src: './assets/shared/grounding/ground-desert-stone-ridge.png',
      y: 554,
      height: 92,
      parallax: 1.0,
      alpha: 0.88,
      seamlessBlend: 72,
      tint: 'rgba(62, 42, 24, 0.16)',
    },
    baseMist: {
      y: 488,
      height: 70,
      topColor: 'rgba(232, 168, 98, 0)',
      midColor: 'rgba(148, 92, 52, 0.26)',
      bottomColor: 'rgba(66, 42, 28, 0.48)',
    },
  },
  'boardwalk-river': {
    wall: {
      src: './assets/shared/grounding/ground-jiangnan-wall.png',
      y: 554,
      height: 112,
      parallax: 1.0,
      alpha: 0.88,
      seamlessBlend: 72,
      tint: 'rgba(38, 48, 46, 0.16)',
    },
    hedge: {
      src: './assets/shared/grounding/ground-bamboo-hedge.png',
      y: 558,
      height: 50,
      parallax: 1.0,
      alpha: 0.92,
      seamlessBlend: 64,
      tint: 'rgba(32, 48, 40, 0.12)',
    },
    baseMist: {
      y: 488,
      height: 70,
      topColor: 'rgba(218, 232, 224, 0)',
      midColor: 'rgba(120, 148, 138, 0.22)',
      bottomColor: 'rgba(42, 58, 56, 0.44)',
    },
  },
  'snow-cobble': {
    wall: {
      src: './assets/shared/grounding/ground-palace-wall-clean.png',
      y: 554,
      height: 114,
      parallax: 1.0,
      alpha: 0.88,
      seamlessBlend: 72,
      tint: 'rgba(54, 68, 86, 0.24)',
    },
    baseMist: {
      y: 486,
      height: 72,
      topColor: 'rgba(210, 226, 244, 0)',
      midColor: 'rgba(136, 158, 184, 0.24)',
      bottomColor: 'rgba(42, 54, 72, 0.48)',
    },
  },
  'modern-rail': {
    wall: {
      src: './assets/shared/grounding/ground-palace-wall-clean.png',
      y: 554,
      height: 108,
      parallax: 1.0,
      alpha: 0.86,
      seamlessBlend: 72,
      tint: 'rgba(44, 44, 50, 0.22)',
    },
    baseMist: {
      y: 488,
      height: 68,
      topColor: 'rgba(220, 214, 206, 0)',
      midColor: 'rgba(124, 118, 114, 0.22)',
      bottomColor: 'rgba(46, 44, 48, 0.44)',
    },
  },
});

function printHelp() {
  console.log(`用法：
  node scripts/art-pipeline/new_event_scaffold.mjs \\
    --id <eventId> \\
    --dynasty <dynastyId> \\
    --title <事件名> \\
    [--panorama 3840] \\
    [--road stone-imperial] \\
    [--act 1..6] [--after <stationId>] [--year <年份>] [--region <地点>] \\
    [--register] [--force] [--out-root <dir>]

示例：
  node scripts/art-pipeline/new_event_scaffold.mjs \\
    --id e-qin-burning-books \\
    --dynasty 05-qin \\
    --title "焚书坑儒与大一统法度" \\
    --panorama 3840 \\
    --road stone-imperial`);
}

function parseArgs(argv) {
  const opts = {
    id: '',
    dynasty: '',
    title: '',
    panorama: 3840,
    road: 'stone-imperial',
    act: null,
    after: '',
    year: '',
    region: '',
    classicQuote: '',
    classicSource: '',
    register: false,
    force: false,
    outRoot: PROJECT_ROOT,
    help: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const nextVal = () => {
      if (i + 1 >= argv.length) throw new Error(`参数 ${arg} 缺少取值`);
      return argv[++i];
    };

    if (arg === '--help' || arg === '-h') {
      opts.help = true;
    } else if (arg === '--force') {
      opts.force = true;
    } else if (arg === '--register') {
      opts.register = true;
    } else if (arg.startsWith('--id=')) {
      opts.id = arg.slice('--id='.length).trim();
    } else if (arg === '--id') {
      opts.id = nextVal().trim();
    } else if (arg.startsWith('--dynasty=')) {
      opts.dynasty = arg.slice('--dynasty='.length).trim();
    } else if (arg === '--dynasty') {
      opts.dynasty = nextVal().trim();
    } else if (arg.startsWith('--title=')) {
      opts.title = arg.slice('--title='.length).trim();
    } else if (arg === '--title') {
      opts.title = nextVal().trim();
    } else if (arg.startsWith('--panorama=')) {
      opts.panorama = Number(arg.slice('--panorama='.length));
    } else if (arg === '--panorama') {
      opts.panorama = Number(nextVal());
    } else if (arg.startsWith('--road=')) {
      opts.road = arg.slice('--road='.length).trim().toLowerCase();
    } else if (arg === '--road') {
      opts.road = nextVal().trim().toLowerCase();
    } else if (arg.startsWith('--act=')) {
      opts.act = Number(arg.slice('--act='.length));
    } else if (arg === '--act') {
      opts.act = Number(nextVal());
    } else if (arg.startsWith('--after=')) {
      opts.after = arg.slice('--after='.length).trim();
    } else if (arg === '--after') {
      opts.after = nextVal().trim();
    } else if (arg.startsWith('--year=')) {
      opts.year = arg.slice('--year='.length).trim();
    } else if (arg === '--year') {
      opts.year = nextVal().trim();
    } else if (arg.startsWith('--region=')) {
      opts.region = arg.slice('--region='.length).trim();
    } else if (arg === '--region') {
      opts.region = nextVal().trim();
    } else if (arg.startsWith('--classic-quote=')) {
      opts.classicQuote = arg.slice('--classic-quote='.length).trim();
    } else if (arg === '--classic-quote') {
      opts.classicQuote = nextVal().trim();
    } else if (arg.startsWith('--classic-source=')) {
      opts.classicSource = arg.slice('--classic-source='.length).trim();
    } else if (arg === '--classic-source') {
      opts.classicSource = nextVal().trim();
    } else if (arg.startsWith('--out-root=')) {
      opts.outRoot = path.resolve(PROJECT_ROOT, arg.slice('--out-root='.length).trim());
    } else if (arg === '--out-root') {
      opts.outRoot = path.resolve(PROJECT_ROOT, nextVal().trim());
    } else {
      throw new Error(`未识别参数：${arg}（使用 --help 查看用法）`);
    }
  }

  return opts;
}

function validateOptions(opts) {
  if (!opts.id) throw new Error('缺少必填参数 --id <eventId>（例如 --id e-qin-burning-books）');
  if (!EVENT_ID_RE.test(opts.id)) {
    throw new Error(`非法 --id "${opts.id}"：仅允许小写字母、数字、连字符或下划线，长度 2..64`);
  }
  if (!opts.dynasty) throw new Error('缺少必填参数 --dynasty <dynastyId>（例如 --dynasty 06-qin）');
  if (!opts.title) throw new Error('缺少必填参数 --title <事件名>（例如 --title "焚书坑儒"）');
  if (!Number.isInteger(opts.panorama) || opts.panorama < 1280 || opts.panorama > 20480) {
    throw new Error(`非法 --panorama "${opts.panorama}"：必须为 1280..20480 之间的整数（默认 3840）`);
  }
  const normalizedRoad = ROAD_THEME_ALIASES[opts.road] || opts.road;
  if (!VALID_ROAD_THEMES.includes(normalizedRoad)) {
    throw new Error(
      `非法 --road "${opts.road}"：支持的主题为 ${VALID_ROAD_THEMES.join(' | ')}`,
    );
  }
  opts.road = normalizedRoad;

  if (opts.act !== null) {
    if (!Number.isInteger(opts.act) || opts.act < 1 || opts.act > 6) {
      throw new Error(`非法 --act "${opts.act}"：必须为 1..6 之间的整数`);
    }
  }
}

// 尝试从现有主站注册表读取所属一级朝代或主站元信息，自动补全幕次与配乐（只读、失败静默回退）
async function lookupDynastyMeta(outRoot, dynastyId) {
  const stationsEntry = path.join(outRoot, 'src/content/stations/index.js');
  if (!fs.existsSync(stationsEntry)) return null;
  try {
    await import(pathToFileURL(stationsEntry).href);
    const registryUrl = pathToFileURL(path.join(outRoot, 'src/core/registry.js')).href;
    const registry = await import(registryUrl);
    const dynasty = typeof registry.getDynastyById === 'function'
      ? registry.getDynastyById(dynastyId)
      : null;
    const stations = registry.compileRegistry();
    const stationMatch = stations.find((s) => s && (s.id === dynastyId || s.dynastyId === dynastyId)) || null;
    if (!dynasty && !stationMatch) return null;
    return {
      act: dynasty?.act ?? stationMatch?.act ?? null,
      name: dynasty?.name ?? stationMatch?.dynastyName ?? '',
      anchorStationId: stationMatch?.id || dynastyId,
      audioId: stationMatch?.audio?.main || dynastyId,
    };
  } catch {
    return null;
  }
}

function buildAssetSlug(eventId) {
  return eventId.startsWith('e-') && eventId.length > 2 ? eventId.slice(2) : eventId;
}

function computeLengthTier(panorama) {
  if (panorama >= 6400) return 'L';
  if (panorama >= 3840) return 'M';
  return 'S';
}

function buildSceneManifest({ eventId, dynastyId, title, panorama, roadTheme }) {
  const slug = buildAssetSlug(eventId);
  const farSilhouetteKey = `prop-${slug}-far`;
  const landmarkKey = `prop-${slug}-landmark`;
  const artifactKey = `prop-${slug}-artifact`;
  const figureKey = `npc-${slug}-figure`;
  const patrolId = `${slug}-figure`;

  const sceneX = Math.round(panorama * 0.25);
  const personX = Math.round(panorama * 0.50);
  const objectX = Math.round(panorama * 0.75);

  const grounding = GROUNDING_PRESETS[roadTheme] || GROUNDING_PRESETS['stone-imperial'];

  return {
    version: 2,
    eventType: 'historical-event',
    dynastyId,
    title,
    panoramaWidth: panorama,
    farParallax: 0.22,
    roadTheme,
    atmosphereExtras: roadTheme === 'snow-cobble' ? 'snow' : 'dust',
    sky: {
      src: 'bg.webp',
      parallax: 0.025,
      seamlessBlend: 140,
      heightRatio: 1.0,
      offsetY: 0,
      blendBottom: true,
    },
    props: {
      [farSilhouetteKey]: `props/${farSilhouetteKey}.png`,
      [landmarkKey]: `props/${landmarkKey}.png`,
      [artifactKey]: `props/${artifactKey}.png`,
    },
    npcs: {
      [figureKey]: `npcs/${figureKey}.png`,
    },
    streetGrounding: JSON.parse(JSON.stringify(grounding)),
    far: {
      parallax: 0.22,
      alpha: 0.62,
      keepCodeFar: false,
      mist: true,
      mistAlpha: 0.24,
      mistColor: 'rgba(218, 162, 102, 0.24)',
      mistTop: 356,
      items: [
        {
          asset: farSilhouetteKey,
          x: Math.round(panorama * 0.35),
          y: 518,
          scale: 0.28,
          anchorX: 0.5,
          anchorY: 1.0,
          alpha: 0.56,
          tile: true,
        },
      ],
    },
    layers: [
      {
        id: 'bg-architecture',
        zOrder: 'behind-road',
        depthTint: 'rgba(44, 28, 18, 0.10)',
        depthAlpha: 0.97,
        items: [
          {
            asset: landmarkKey,
            x: sceneX,
            y: 554,
            scale: 0.38,
            anchorY: 1.0,
            edgeFeather: 56,
            clearHedgeFront: { widthRatio: 0.50, feather: 32 },
            shadow: { rx: 185, ry: 14, alpha: 0.36 },
          },
          {
            asset: artifactKey,
            x: objectX,
            y: 554,
            scale: 0.36,
            anchorY: 1.0,
            edgeFeather: 48,
            clearHedgeFront: { widthRatio: 0.48, feather: 28 },
            shadow: { rx: 165, ry: 13, alpha: 0.36 },
          },
        ],
      },
      {
        id: 'cast-npcs',
        zOrder: 'on-road',
        items: [
          {
            id: patrolId,
            patrolId,
            asset: figureKey,
            x: personX,
            y: 560,
            scale: 0.20,
            anchorY: 1.0,
            bobAmp: 1.5,
            bobFreq: 2.1,
            driftSpeed: 13,
            driftRange: 60,
            pauseSec: 2.2,
            direction: 1,
            nativeFacingDir: 1,
            phaseOffset: 0,
            turnOnPatrol: true,
            shadow: { rx: 72, ry: 8, alpha: 0.38 },
          },
        ],
      },
    ],
    atmosphere: {
      tint: 'rgba(255, 204, 134, 0.05)',
      tintNight: 'rgba(48, 38, 42, 0.12)',
      vignette: 0.20,
    },
  };
}

function buildEventModuleSource({
  eventId,
  dynastyId,
  title,
  panorama,
  roadTheme,
  act,
  insertAfter,
  yearLabel,
  region,
  classicQuote,
  classicSource,
  audioId,
}) {
  const slug = buildAssetSlug(eventId);
  const patrolId = `${slug}-figure`;
  const sceneX = Math.round(panorama * 0.25);
  const personX = Math.round(panorama * 0.50);
  const objectX = Math.round(panorama * 0.75);
  const lengthTier = computeLengthTier(panorama);
  const tourWeight = lengthTier === 'L' ? 1.2 : (lengthTier === 'M' ? 0.9 : 0.6);
  const roadStyle = roadTheme === 'earth'
    ? 'dirt'
    : (roadTheme === 'boardwalk-river'
      ? 'boardwalk'
      : (roadTheme === 'snow-cobble'
        ? 'snow'
        : (roadTheme === 'modern-rail' ? 'rail' : 'stone')));

  const escapeSingle = (s) => String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  const safeTitle = escapeSingle(title);
  const safeYear = escapeSingle(yearLabel || `${dynastyId} · 历史事件`);
  const safeRegion = escapeSingle(region || `${title}发生地（待补全历史地名）`);
  const safeClassicText = escapeSingle(classicQuote || '待补真实可查的史书典籍原句。');
  const safeClassicSource = escapeSingle(classicSource || '待补典籍卷次出处');

  return `// 【二级历史事件 ${eventId}】${title}（归属朝代：${dynastyId} · 标准 人/物/景 考据骨架）
import { registerStation } from '../../core/registry.js';

const PANORAMA_W = ${panorama};

function spot(category, label, kind, x, y, extra = {}) {
  return {
    category,
    label,
    kind,
    pos: [Number((x / PANORAMA_W).toFixed(4)), y],
    anchor: {
      layer: extra.layer || (category === 'person' ? 'cast' : 'mid'),
      x,
      y,
      ...(extra.patrolId ? { patrolId: extra.patrolId } : {}),
    },
    lead: extra.lead,
    sections: extra.sections,
    links: extra.links,
  };
}

registerStation({
  id: '${escapeSingle(eventId)}',
  eventType: 'historical-event',
  dynastyId: '${escapeSingle(dynastyId)}',
  insertAfter: '${escapeSingle(insertAfter)}',
  act: ${act},
  lengthTier: '${lengthTier}',
  panoramaWidth: PANORAMA_W,
  tourWeight: ${tourWeight},
  title: '${safeTitle}',
  subtitle: 'HISTORICAL EVENT · ${escapeSingle(eventId.toUpperCase())}',
  yearLabel: '${safeYear}',
  region: '${safeRegion}',
  mood: 'prosperous',
  tags: ['${safeTitle}', '待补关键词'],
  quote: '待补与本事件相关的经典史料原句或史家评述。',
  dwell: '待补本二级历史事件的导览导语，简明交代事件起承转合与观看重点。',
  eventOverview: {
    background: '${safeTitle}（${safeYear}）：待补 60～100 字事件背景与核心始末概述。',
    impact: '待补该事件对后世政治制度、社会结构或中华文化的深远历史影响。',
    classicQuote: {
      text: '${safeClassicText}',
      source: '${safeClassicSource}',
    },
    causedBy: ['待补直接诱因或前序历史脉络'],
    ledTo: ['待补后续历史演进或制度转折'],
  },
  audio: { main: '${escapeSingle(audioId || dynastyId)}' },
  road: { style: '${roadStyle}' },
  hamster: {
    laneY: 572,
    scale: 1.06,
  },
  patrols: [
    {
      patrolId: '${escapeSingle(patrolId)}',
      label: '${safeTitle} · 核心历史人物',
      baseX: ${personX},
      range: 60,
      y: 0.40,
      speed: 13,
      pauseSec: 2.2,
      nativeFacingDir: 1,
      turnOnPatrol: true,
    },
  ],
  defaultParam: 0.55,
  controls: [
    {
      type: 'range',
      label: '场景氛围',
      minLabel: '事件序幕',
      maxLabel: '高潮时刻',
      hint: '拖动滑体察历史现场氛围变化；按住「骑行」细览本事件长卷。',
    },
  ],
  // 严格遵守二级事件宪法：仅保留「人 / 物 / 景」三类 1 对 1 专属贴图考据热点
  hotspots: [
    spot('scene', '${safeTitle} · 核心历史地标', '场景', ${sceneX}, 0.34, {
      lead: '待补核心场景地标的 1 句史实导语。',
      sections: [
        ['看什么', '待补画面前景建筑/地标的可视细节描述。'],
        ['史实依据', '待补正史文献或考古发掘依据。'],
        ['历史回响', '待补该地标承载的历史意义。'],
        ['再看一眼', '待补画面中的隐藏互动或彩蛋引导。'],
      ],
      links: [
        ['中国国家博物馆', 'https://www.chnmuseum.cn/'],
      ],
    }),
    spot('person', '${safeTitle} · 核心历史人物', '人物', ${personX}, 0.40, {
      patrolId: '${escapeSingle(patrolId)}',
      lead: '待补核心历史人物的 1 句生平与事件角色导语。',
      sections: [
        ['看什么', '待补人物服饰、仪态与随身器物细节。'],
        ['史实依据', '待补《二十四史》或权威出土文献记载。'],
        ['历史回响', '待补人物抉择对历史走向的影响。'],
        ['再看一眼', '该人物正沿长卷缓步巡游，题签随人物 0px 精准同步。'],
      ],
      links: [
        ['中国国家博物馆', 'https://www.chnmuseum.cn/'],
      ],
    }),
    spot('object', '${safeTitle} · 核心时代器物', '事物', ${objectX}, 0.42, {
      lead: '待补代表性时代器物或典籍文物的 1 句导语。',
      sections: [
        ['看什么', '待补器物形制、材质与工艺细节。'],
        ['史实依据', '待补馆藏出土实物或文献互证依据。'],
        ['历史回响', '待补器物背后折射的时代技术与生活变迁。'],
        ['再看一眼', '对比前后朝代同类器物，观察工艺与审美的演进。'],
      ],
      links: [
        ['中国国家博物馆', 'https://www.chnmuseum.cn/'],
      ],
    }),
  ],
});
`;
}

function handleEventRegistration(outRoot, eventId, shouldRegister) {
  const eventsIndexPath = path.join(outRoot, 'src/content/events/index.js');
  const sameDirImport = `import './${eventId}.js';`;
  const parentDirImport = `import '../events/${eventId}.js';`;

  if (!fs.existsSync(eventsIndexPath)) {
    console.log('');
    console.log('【注册提示】尚未检测到 src/content/events/index.js，请按以下任一方式接入主时间轴：');
    console.log(`  1) 新建或追加至 src/content/events/index.js（同目录）： ${sameDirImport}`);
    console.log(`     并在 src/content/stations/index.js 中引入：         import '../events/index.js';`);
    console.log(`  2) 或在 src/content/stations/index.js 中直接注册：     ${parentDirImport}`);
    return;
  }

  const content = fs.readFileSync(eventsIndexPath, 'utf8');
  const dupRe = new RegExp(`['"\`]\\.\\.?/${eventId}\\.js['"\`]`);
  if (dupRe.test(content)) {
    console.log(`【注册状态】src/content/events/index.js 已注册 ${eventId}.js，自动跳过重复追加。`);
    return;
  }

  if (!shouldRegister) {
    console.log('');
    console.log('【注册提示】检测到 src/content/events/index.js 已存在，可执行以下注册或重跑时附加 --register：');
    console.log(`  在 src/content/events/index.js 中追加： ${sameDirImport}`);
    console.log(`  （若改由 src/content/stations/index.js 直接挂载： ${parentDirImport}）`);
    return;
  }

  const prefix = content.endsWith('\n') ? '' : '\n';
  fs.writeFileSync(eventsIndexPath, `${content}${prefix}${sameDirImport}\n`, 'utf8');
  console.log(`【注册成功】已幂等追加至 ${path.relative(outRoot, eventsIndexPath)}：${sameDirImport}`);
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    printHelp();
    return;
  }

  validateOptions(opts);

  const dynastyMeta = await lookupDynastyMeta(opts.outRoot, opts.dynasty);
  const act = opts.act ?? (Number.isInteger(dynastyMeta?.act) ? dynastyMeta.act : 2);
  const insertAfter = opts.after || dynastyMeta?.anchorStationId || opts.dynasty;
  const audioId = dynastyMeta?.audioId || opts.dynasty;

  const sceneDir = path.join(opts.outRoot, 'assets/stations', opts.id);
  const sceneJsonPath = path.join(sceneDir, 'scene.json');
  const eventsDir = path.join(opts.outRoot, 'src/content/events');
  const eventJsPath = path.join(eventsDir, `${opts.id}.js`);

  // 安全幂等检查：任一目标已存在且未传 --force 时拒绝覆盖
  const existingTargets = [];
  if (fs.existsSync(sceneJsonPath)) existingTargets.push(sceneJsonPath);
  if (fs.existsSync(eventJsPath)) existingTargets.push(eventJsPath);
  if (existingTargets.length > 0 && !opts.force) {
    console.error('生成中止（安全幂等保护）：以下目标文件已存在，如需覆盖请显式传入 --force：');
    for (const p of existingTargets) {
      console.error(`  - ${path.relative(opts.outRoot, p)}`);
    }
    process.exit(1);
  }

  fs.mkdirSync(path.join(sceneDir, 'props'), { recursive: true });
  fs.mkdirSync(path.join(sceneDir, 'npcs'), { recursive: true });
  fs.mkdirSync(eventsDir, { recursive: true });

  const sceneManifest = buildSceneManifest({
    eventId: opts.id,
    dynastyId: opts.dynasty,
    title: opts.title,
    panorama: opts.panorama,
    roadTheme: opts.road,
  });

  const eventModuleSource = buildEventModuleSource({
    eventId: opts.id,
    dynastyId: opts.dynasty,
    title: opts.title,
    panorama: opts.panorama,
    roadTheme: opts.road,
    act,
    insertAfter,
    yearLabel: opts.year,
    region: opts.region,
    classicQuote: opts.classicQuote,
    classicSource: opts.classicSource,
    audioId,
  });

  fs.writeFileSync(sceneJsonPath, `${JSON.stringify(sceneManifest, null, 2)}\n`, 'utf8');
  fs.writeFileSync(eventJsPath, eventModuleSource, 'utf8');

  const slug = buildAssetSlug(opts.id);
  console.log('=== 二级历史事件脚手架生成完成 ===');
  console.log(`事件 ID     ：${opts.id}`);
  console.log(`归属朝代    ：${opts.dynasty}（第 ${act} 幕，插队锚点 insertAfter="${insertAfter}"）`);
  console.log(`事件标题    ：${opts.title}`);
  console.log(`长卷尺寸    ：${opts.panorama}px（路面主题：${opts.road}）`);
  console.log(`已生成场景  ：${path.relative(opts.outRoot, sceneJsonPath)}`);
  console.log(`已生成模块  ：${path.relative(opts.outRoot, eventJsPath)}`);
  console.log('待补贴图清单：');
  console.log(`  - assets/stations/${opts.id}/bg.webp`);
  console.log(`  - assets/stations/${opts.id}/props/prop-${slug}-far.(png|webp)`);
  console.log(`  - assets/stations/${opts.id}/props/prop-${slug}-landmark.(png|webp)`);
  console.log(`  - assets/stations/${opts.id}/props/prop-${slug}-artifact.(png|webp)`);
  console.log(`  - assets/stations/${opts.id}/npcs/npc-${slug}-figure.(png|webp)`);

  handleEventRegistration(opts.outRoot, opts.id, opts.register);
}

main().catch((err) => {
  console.error(`[new_event_scaffold] 错误：${err.message}`);
  process.exit(1);
});
