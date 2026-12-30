#!/usr/bin/env node
/**
 * 《仓鼠骑游中国史》历史事件总目宪法校验器（四类统一铁律自动化门禁）
 *
 * 机械核验 src/content/catalog/part1..part4.js 全部条目，彻底杜绝单点修补、保证全库风格 100% 统一：
 *   铁律一（零阶段总评）：禁止「XX之治 / XX盛世 / XX中兴 / XX文明 / XX文化 / XX制度 / XX秩序 / XX格局 / XX时代 / XX阶段」等抽象概括词
 *   铁律二（一事一条、零拼盘）：禁止「、」「，」「与」「及」「并」等把多件独立历史事件揉成一条的拼盘标题
 *   铁律三（纯事件本名、零影响拖尾与长句）：严格 3～10 字纯粹事件本名，禁止「发动 / 大破 / 大胜 / 爆发 / 称帝 / 即位 / 覆亡 / 政权 / 转折 / 意义」等叙事长句与影响拖尾
 *   铁律四（古色古香 + 以小见大 + 馆藏完备）：每条必填真实史籍原典 classicQuote { text, source(含《》) }，仅含 person/object/scene，含权威博物馆外链
 *
 * 用法：
 *   node scripts/art-pipeline/validate_catalog.mjs
 *   node scripts/art-pipeline/validate_catalog.mjs --part part1
 *   node scripts/art-pipeline/validate_catalog.mjs --verbose
 */

import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');

function readFlagValue(name) {
  const prefix = `--${name}=`;
  for (let i = 2; i < process.argv.length; i++) {
    const arg = process.argv[i];
    if (arg.startsWith(prefix)) return arg.slice(prefix.length);
    if (arg === `--${name}` && i + 1 < process.argv.length && !process.argv[i + 1].startsWith('--')) {
      return process.argv[i + 1];
    }
  }
  return '';
}

const partFlag = readFlagValue('part').toLowerCase();
const verbose = process.argv.includes('--verbose');

const PART_SPECS = {
  part1: {
    file: 'src/content/catalog/part1-ancient.js',
    exportName: 'PART1_ANCIENT_EVENTS',
    dynasties: ['01-xinshiqi', '02-xia', '03-shang', '04-xizhou', '05-chunqiu', '06-zhanguo', '07-qin', '08-xihan', '09-donghan'],
    requiredLinkedStations: ['01-sanhuang', '02-xiashang', '03-xizhou', '04-zhanguo', '05-qin', '06-xihan', '07-donghan'],
  },
  part2: {
    file: 'src/content/catalog/part2-medieval.js',
    exportName: 'PART2_MEDIEVAL_EVENTS',
    dynasties: ['10-sanguo', '11-liangjin', '12-nanbeichao', '13-sui', '14-tang', '15-wudai-song', '16-yuan'],
    requiredLinkedStations: ['08-chibi', '09-lanting', '10-dunhuang', '11-sui', '12-zhenguan', '13-tang-changan', '14-an-lushan', '15-beisong', '16-songyang'],
  },
  part3: {
    file: 'src/content/catalog/part3-late-imperial.js',
    exportName: 'PART3_LATE_IMPERIAL_EVENTS',
    dynasties: ['17-ming', '18-qing'],
    requiredLinkedStations: ['17-ming-zhenghe', '18-ming-jiangnan', '19-jiashen', '20-qing-liyuan'],
  },
  part4: {
    file: 'src/content/catalog/part4-modern.js',
    exportName: 'PART4_MODERN_EVENTS',
    dynasties: ['19-jindai', '20-xinzhongguo'],
    requiredLinkedStations: ['21-wanqing', '22-xinhai', '23-wusi', '24-kangzhan', '25-kaiguo'],
  },
};

const { DYNASTIES } = await import(
  pathToFileURL(path.join(ROOT, 'src/content/catalog/dynasties.js')).href
);

let eventsToCheck = [];
let expectedDynasties = DYNASTIES.map((d) => d.id);
let requiredLinkedStations = Object.values(PART_SPECS).flatMap((s) => s.requiredLinkedStations);

if (partFlag) {
  const spec = PART_SPECS[partFlag];
  if (!spec) {
    console.error(`未知 --part "${partFlag}"，可选：part1 | part2 | part3 | part4`);
    process.exit(2);
  }
  const mod = await import(pathToFileURL(path.join(ROOT, spec.file)).href);
  eventsToCheck = mod[spec.exportName];
  if (!Array.isArray(eventsToCheck)) {
    console.error(`${spec.file} 未导出数组 ${spec.exportName}`);
    process.exit(2);
  }
  expectedDynasties = spec.dynasties;
  requiredLinkedStations = spec.requiredLinkedStations;
} else {
  const fullMod = await import(pathToFileURL(path.join(ROOT, 'src/content/history-catalog.js')).href);
  eventsToCheck = fullMod.HISTORY_EVENT_CATALOG;
}

// 铁律一：禁止一切朝代/阶段总评、文明/制度/秩序/格局/技术巅峰抽象章节大词
const ERA_SUMMARY_RE = /之治|盛世|中兴|文明|文化|制度|秩序|体制|格局|阶段|时代|时期|风貌|风潮|风骨|气象|巅峰|高峰|技术|成就|成果|转型|道路|探索|高潮|总结|萌芽|起步|发展|繁荣|兴盛|鼎盛|确立|奠定|形成|开启|宣告|初成|新纪元|新篇章|里程碑|序幕|政策|经济|思想|宗教|科技|文学|艺术/;

// 铁律二：禁止一切多事件拼盘连词（允许「郑和 / 共和 / 和议 / 和谈 / 和亲 / 和约 / 太和 / 元和 / 宣和 / 政和 / 中和 / 和珅 / 和氏 / 和林 / 和硕」）
const COMPOUND_STRICT_RE = /[、，；与及并]/;
const COMPOUND_HE_RE = /和/g;
const HE_ALLOWED_RE = /郑和|共和|和议|和谈|和亲|和约|太和|元和|宣和|政和|中和|和珅|和氏|和林|和硕/g;

// 铁律三：禁止把主语+动作+结果/影响写成新闻长句或把影响拖尾塞进标题
const SENTENCE_OR_IMPACT_RE = /发动|大破|大胜|爆发|率军|挥毫|写就|攻克|攻破|平定|击破|击败|击退|统一|亲征|称帝|即位|登基|夺位|继位|执政|辅政|干政|专权|覆亡|亡国|殉国|就义|蒙难|转折|政权|霸权|鼎立|割据|法度|立国|建朝|建汉|建唐|建宋|建明|建晋|建隋|建魏|建周|灭夏|灭商|灭蜀|灭吴|灭陈|灭齐|灭六国|灭南陈|灭北齐|灭北凉|代汉|代唐|代晋/;

const VALID_CATEGORIES = new Set(['person', 'object', 'scene']);
const EXPECTED_DYNASTY_SET = new Set(expectedDynasties);
const DYNASTY_IDS = new Set(DYNASTIES.map((d) => d.id));

const errors = [];
const warnings = [];
const seenIds = new Set();
const seenTitles = new Map();

const byDynasty = new Map();
for (const d of expectedDynasties) byDynasty.set(d, []);
const linkedStationsFound = new Map();

for (const ev of eventsToCheck) {
  const tag = `[${ev.id || 'NO_ID'}]「${ev.title || ''}」`;

  if (!ev.id || !/^[a-z0-9-]+$/.test(ev.id)) {
    errors.push(`${tag} 非法 id`);
  } else if (seenIds.has(ev.id)) {
    errors.push(`${tag} 重复 id`);
  } else {
    seenIds.add(ev.id);
  }

  if (!DYNASTY_IDS.has(ev.dynastyId) || !EXPECTED_DYNASTY_SET.has(ev.dynastyId)) {
    errors.push(`${tag} dynastyId="${ev.dynastyId}" 不属于当前分卷朝代集合`);
  } else {
    byDynasty.get(ev.dynastyId).push(ev);
  }

  if (ev.linkedStationId) {
    if (ev.status !== 'ready') {
      errors.push(`${tag} 带 linkedStationId="${ev.linkedStationId}" 时 status 必须为 "ready"`);
    }
    if (linkedStationsFound.has(ev.linkedStationId)) {
      errors.push(`${tag} linkedStationId="${ev.linkedStationId}" 与 ${linkedStationsFound.get(ev.linkedStationId)} 重复绑定`);
    } else {
      linkedStationsFound.set(ev.linkedStationId, ev.id);
    }
  }

  const title = String(ev.title || '').trim();
  if (!title) {
    errors.push(`${tag} 缺少 title`);
    continue;
  }

  if (seenTitles.has(title)) {
    errors.push(`${tag} 标题重复，与 ${seenTitles.get(title)} 冲突`);
  } else {
    seenTitles.set(title, ev.id);
  }

  // 铁律三：字数严格 3～10 字（不计间隔号 ·）
  const cleanLen = title.replace(/·/g, '').length;
  if (cleanLen < 3 || cleanLen > 10) {
    errors.push(`${tag} [铁律三·字数] 标题净长 ${cleanLen} 字，规范要求 3～10 字纯事件本名`);
  }

  // 铁律一：零阶段总评 / 抽象概括词
  const mEra = title.match(ERA_SUMMARY_RE);
  if (mEra) {
    errors.push(`${tag} [铁律一·非具体事件] 命中阶段总评/抽象词「${mEra[0]}」，请拆为具体历史事件`);
  }

  // 铁律二：零拼盘
  const mComp = title.match(COMPOUND_STRICT_RE);
  if (mComp) {
    errors.push(`${tag} [铁律二·拼盘] 命中拼盘连词「${mComp[0]}」，请一事一条彻底拆开`);
  } else {
    const strippedHe = title.replace(HE_ALLOWED_RE, '');
    if (COMPOUND_HE_RE.test(strippedHe)) {
      errors.push(`${tag} [铁律二·拼盘] 命中拼盘连词「和」，请一事一条彻底拆开`);
    }
  }

  // 铁律三：纯事件本名，零叙事长句 / 影响拖尾
  const mSent = title.match(SENTENCE_OR_IMPACT_RE);
  if (mSent) {
    errors.push(`${tag} [铁律三·长句或影响拖尾] 命中禁词「${mSent[0]}」，请改为纯粹事件本名，将影响归入 impact`);
  }

  // 基本内容完备性
  if (!ev.yearLabel || !String(ev.yearLabel).trim()) errors.push(`${tag} 缺少 yearLabel`);
  if (!ev.region || !String(ev.region).trim()) errors.push(`${tag} 缺少 region`);
  if (!ev.overview || String(ev.overview).trim().length < 20) errors.push(`${tag} overview 过短（<20字）`);
  if (!ev.impact || String(ev.impact).trim().length < 10) errors.push(`${tag} impact 过短（<10字）`);
  if (typeof ev.yearSort !== 'number' || !Number.isFinite(ev.yearSort)) errors.push(`${tag} 缺少有效数字 yearSort`);

  // 铁律四：真实史书典籍原文 classicQuote
  const cq = ev.classicQuote;
  if (!cq || typeof cq !== 'object' || !cq.text || String(cq.text).trim().length < 4) {
    errors.push(`${tag} [铁律四·缺史籍原典] 缺少有效 classicQuote.text`);
  }
  if (!cq || !cq.source || !/《[^》]+》/.test(String(cq.source))) {
    errors.push(`${tag} [铁律四·缺典籍出处] classicQuote.source 必须标注《书名》出处`);
  }

  // items 检查（仅允许 person / object / scene，严禁 event，至少 1 条含有效博物馆 URL）
  const items = Array.isArray(ev.items) ? ev.items : [];
  if (items.length < 2) {
    errors.push(`${tag} items 不足 2 条（当前 ${items.length}）`);
  }
  let museumCount = 0;
  let hasPersonOrObject = false;
  for (const it of items) {
    if (!VALID_CATEGORIES.has(it.category)) {
      errors.push(`${tag} item「${it.label}」非法 category="${it.category}"（只允许 person/object/scene）`);
    }
    if (it.category === 'person' || it.category === 'object') hasPersonOrObject = true;
    if (it.museum?.url && /^https?:\/\//.test(it.museum.url)) {
      museumCount++;
    } else {
      errors.push(`${tag} item「${it.label}」缺少有效 museum.url`);
    }
  }
  if (!hasPersonOrObject) errors.push(`${tag} 缺少 person/object 考据条`);
  if (museumCount === 0) errors.push(`${tag} 无有效博物馆链接`);
}

// 检查 25 个已上线站点的 linkedStationId 完整保留
for (const stId of requiredLinkedStations) {
  if (!linkedStationsFound.has(stId)) {
    errors.push(`[漏绑主站] 缺少已上线主站 linkedStationId="${stId}" 的唯一锚定事件（须 status:"ready"）`);
  }
}

// 检查各朝代非空且 yearSort 单调递增
for (const [dId, list] of byDynasty.entries()) {
  if (list.length === 0) {
    errors.push(`朝代 ${dId} 下无任何事件`);
  }
  for (let i = 1; i < list.length; i++) {
    if (list[i].yearSort < list[i - 1].yearSort) {
      warnings.push(`朝代 ${dId} 年份排序倒置：${list[i - 1].title}(${list[i - 1].yearSort}) > ${list[i].title}(${list[i].yearSort})`);
    }
  }
}

console.log(`=== 历史事件总目四类铁律校验报告${partFlag ? `（${partFlag}）` : '（全库）'} ===`);
console.log(`核验朝代：${expectedDynasties.length} 个`);
console.log(`核验事件：${eventsToCheck.length} 条`);
console.log(`已锚定主站：${linkedStationsFound.size}/${requiredLinkedStations.length}`);
console.log(`严重违规：${errors.length} 处`);
console.log(`顺序提醒：${warnings.length} 处`);

if (warnings.length > 0 && verbose) {
  console.log('\n--- 顺序提醒 ---');
  for (const w of warnings) console.log(`  [WARN] ${w}`);
}

if (errors.length > 0) {
  console.log('\n--- 违规明细 ---');
  const limit = verbose ? errors.length : Math.min(errors.length, 60);
  for (let i = 0; i < limit; i++) {
    console.log(`  [ERR] ${errors[i]}`);
  }
  if (errors.length > limit) {
    console.log(`  ... 其余 ${errors.length - limit} 处省略（加 --verbose 查看全部）`);
  }
  process.exit(1);
}

console.log('PASS：100% 通过四类统一铁律（零阶段总评 / 一事一条零拼盘 / 3～10字纯事件本名 / 史籍原典与馆藏完备）！');
