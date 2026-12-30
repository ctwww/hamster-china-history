#!/usr/bin/env node
/**
 * 《仓鼠骑游中国史》敏感词铁律门禁脚本（零外部依赖纯 Node ESM）
 *
 * 机械核验「全链路严格规避敏感词 = 铁律中的铁律」，分三级处置：
 *   hard（硬失败）：唐朝内容链路命中任一禁用词即违宪 —— e-tang 事件站全部 / 贞观与安禄山主站及升级插件
 *                   / 独白补丁的唐朝站点块 / 目录卷二 ev-tang 条目 / docs/v0.3.1/drama-scripts 剧本 md；退出码 1；
 *   warn（仅统计）：src/content 其余文件与其余部分，只汇总文件命中数与词频，不判失败；
 *   info（豁免）  ：classicQuote: { text: '…' } 的 text 值与注册对象顶层 quote: '…' 为史籍原典原文，
 *                   不得改写 —— 命中只列明，不计入 hard。
 *
 * 用法：
 *   node scripts/art-pipeline/validate_sensitive_words.mjs [--verbose]
 *   作为模块被 validate_all_events.mjs 调用：
 *     import { runSensitiveWordCheck } from './validate_sensitive_words.mjs';
 *     runSensitiveWordCheck({ root, silent: true }) -> { ok, hardHits, warnHits, infoHits, ... }
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..', '..');

// =====================================================================================
// 禁用词表（硬编码，便于以后扩展）
// =====================================================================================

// 血腥暴力 / 露骨伤亡 / 违禁表述
const GRAPHIC_WORDS = Object.freeze([
  '杀', '血', '尸', '斩', '屠', '诛', '弑', '死',
  '凌迟', '灭族', '株连', '焦土', '烧杀', '叛军', '叛乱', '叛兵', '叛将',
  '死士', '残兵', '首级', '割首', '断刀', '淫乱', '修罗',
  '自尽', '自缢', '赐死', '处死', '缢杀', '惨死', '横死', '战死', '阵亡',
  '人头', '脑袋', '砍头', '掉头', '诛九族', '灭门', '屠城', '屠戮', '残杀', '杀戮', '杀害', '死无葬身',
]);

// 民族贬称类
const ETHNIC_TABOO_WORDS = Object.freeze([
  '夷狄', '蛮夷', '鞑', '胡将', '胡人', '贼首',
]);

// 良性词组：匹配禁用词前先整体剔除这些片段（同长度占位，保证行号与位置不漂移）
const ALLOW_PHRASES = Object.freeze([
  '血缘', '血脉', '心血', '热血', '血性', '血汗', '血气', '呕心沥血',
  '杀青', '劈波斩浪', '斩钉截铁', '披荆斩棘', '屠苏', '胡越一家', '生灵涂炭',
]);

// 全部禁用词按长度降序：同一起点的最长命中优先占位，短词不重复计数（如「诛九族」不再拆出「诛」）
const ALL_WORDS = [...GRAPHIC_WORDS, ...ETHNIC_TABOO_WORDS].sort((a, b) => b.length - a.length);
const ALLOW_PHRASES_SORTED = [...ALLOW_PHRASES].sort((a, b) => b.length - a.length);

// 唐朝站点 id 集合（monologues-classic.js 与 act3-others.js 按此切块）
const TANG_STATION_IDS = new Set([
  '12-zhenguan', '13-tang-changan', '14-an-lushan',
  'e-tang-xuanwumen', 'e-tang-weizheng', 'e-tang-wencheng',
  'e-tang-qiting-huabi', 'e-tang-liangsong', 'e-tang-qujiang', 'e-tang-cien-tower',
]);

// =====================================================================================
// 基础工具
// =====================================================================================

// 判断是否作为 CLI 直跑（被 import 时不自动执行）
const entryArg = process.argv[1] ? path.resolve(process.argv[1]) : '';
const IS_DIRECT_RUN = entryArg !== '' && import.meta.url === pathToFileURL(entryArg).href;

// 从 startIdx（引号字符位置）读取一个 '…' / "…" / `…` 字符串字面量，返回闭合引号下标（失败返回 -1）
function readStringLiteral(src, startIdx) {
  const quote = src[startIdx];
  if (quote !== '\'' && quote !== '"' && quote !== '`') return -1;
  let i = startIdx + 1;
  while (i < src.length) {
    const ch = src[i];
    if (ch === '\\') { i += 2; continue; }
    if (ch === quote) return i;
    i++;
  }
  return -1;
}

// 从 openIdx（'{' 位置）做花括号配平，返回与其配对的 '}' 下标（失败返回 -1）
function scanBalancedBrace(src, openIdx) {
  if (src[openIdx] !== '{') return -1;
  let depth = 0;
  let i = openIdx;
  while (i < src.length) {
    const ch = src[i];
    if (ch === '\'' || ch === '"' || ch === '`') {
      const endQ = readStringLiteral(src, i);
      if (endQ < 0) return -1;
      i = endQ + 1;
      continue;
    }
    if (ch === '/' && src[i + 1] === '/') {
      const nl = src.indexOf('\n', i);
      if (nl < 0) return -1;
      i = nl + 1;
      continue;
    }
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) return i;
    }
    i++;
  }
  return -1;
}

// 收集 info 豁免字段（史籍原典原文）的字符区间 [start, end)：
//   1) classicQuote: { text: '…' } —— text 允许与 classicQuote 键跨行，块边界用花括号配平精确定位；
//   2) 顶层 quote: '…' —— lookbehind 排除 classicQuote 等复合键名。
function collectInfoRanges(src) {
  const ranges = [];

  const cqRe = /classicQuote\s*:\s*\{/g;
  let m;
  while ((m = cqRe.exec(src)) !== null) {
    const openIdx = m.index + m[0].length - 1;
    const closeIdx = scanBalancedBrace(src, openIdx);
    if (closeIdx < 0) continue;
    const innerStart = openIdx + 1;
    const tm = /\btext\s*:\s*(['"`])/.exec(src.slice(innerStart, closeIdx));
    if (!tm) continue;
    const qAbs = innerStart + tm.index + tm[0].length - 1;
    const endQ = readStringLiteral(src, qAbs);
    if (endQ > qAbs) ranges.push([qAbs + 1, endQ]);
  }

  const quoteRe = /(?<![\w$])quote\s*:\s*(['"`])/g;
  while ((m = quoteRe.exec(src)) !== null) {
    const qIdx = m.index + m[0].length - 1;
    const endQ = readStringLiteral(src, qIdx);
    if (endQ > qIdx) ranges.push([qIdx + 1, endQ]);
  }

  return ranges;
}

// 良性词组剔除：用同长度的 \u0000 占位替换，保证命中位置与行号完全不变
function maskAllowPhrases(src) {
  let out = src;
  for (const phrase of ALLOW_PHRASES_SORTED) {
    if (out.includes(phrase)) {
      out = out.split(phrase).join('\u0000'.repeat(phrase.length));
    }
  }
  return out;
}

// 预建换行行首偏移表
function buildLineStarts(src) {
  const starts = [0];
  for (let i = 0; i < src.length; i++) {
    if (src.charCodeAt(i) === 10) starts.push(i + 1);
  }
  return starts;
}

// 位置 → 1 基行号（二分）
function lineOf(lineStarts, pos) {
  let lo = 0;
  let hi = lineStarts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (lineStarts[mid] <= pos) lo = mid;
    else hi = mid - 1;
  }
  return lo + 1;
}

function inRanges(ranges, pos) {
  for (const [s, e] of ranges) {
    if (pos >= s && pos < e) return true;
  }
  return false;
}

// 命中片段（≤80 字），压平空白便于单行展示
function clipSnippet(src, pos, wordLen) {
  const start = Math.max(0, pos - 30);
  const end = Math.min(src.length, pos + wordLen + 46);
  let s = src.slice(start, end).replace(/\s+/g, ' ').trim();
  if (s.length > 80) s = s.slice(0, 80);
  return (start > 0 ? '…' : '') + s + (end < src.length ? '…' : '');
}

function relPath(root, abs) {
  return path.relative(root, abs).split(path.sep).join('/');
}

// =====================================================================================
// 范围切块
// =====================================================================================

// act3-others.js：按 registerStation( 行首切块，返回 id 命中 wantedIds 的块
function extractRegisterStationBlocks(src, wantedIds) {
  const blocks = [];
  const re = /registerStation\s*\(/g;
  const starts = [];
  let m;
  while ((m = re.exec(src)) !== null) starts.push(m.index);

  for (let i = 0; i < starts.length; i++) {
    // 块起点对齐到 registerStation( 所在行行首；终点为下一个 registerStation( 行首或文件尾
    const start = src.lastIndexOf('\n', starts[i]) + 1;
    const end = i + 1 < starts.length ? src.lastIndexOf('\n', starts[i + 1]) + 1 : src.length;
    const chunk = src.slice(start, end);
    const idm = /(?:^|\n)\s*id:\s*'([^']+)'/.exec(chunk);
    if (idm && wantedIds.has(idm[1])) {
      blocks.push({ start, end, id: idm[1] });
    }
  }
  return blocks;
}

// monologues-classic.js：CLASSIC_PERSON_MONOLOGUES 对象的顶层键（2 空格缩进站点 id）切块，
// 对象边界用花括号配平定位，避免把对象尾部 applyClassicMonologues() 等逻辑代码吞进块内
function extractMonologueStationBlocks(src, wantedIds) {
  const blocks = [];
  const objM = /CLASSIC_PERSON_MONOLOGUES\s*=\s*\{/.exec(src);
  if (!objM) return blocks;
  const openIdx = objM.index + objM[0].length - 1;
  const closeIdx = scanBalancedBrace(src, openIdx);
  if (closeIdx < 0) return blocks;

  const scope = src.slice(0, closeIdx + 1);
  const keyRe = /(?:^|\n)  '([a-z0-9-]+)':\s*\{/g;
  const keys = [];
  let km;
  while ((km = keyRe.exec(scope)) !== null) {
    const lineStart = km[0].startsWith('\n') ? km.index + 1 : km.index;
    keys.push({ id: km[1], lineStart });
  }

  for (let i = 0; i < keys.length; i++) {
    if (!wantedIds.has(keys[i].id)) continue;
    const start = keys[i].lineStart;
    const end = i + 1 < keys.length ? keys[i + 1].lineStart : closeIdx + 1;
    blocks.push({ start, end, id: keys[i].id });
  }
  return blocks;
}

// catalog 卷文件：按 4 空格缩进的条目首属性 id: 'ev-…' 行切块，终点为下一个条目 id 行或文件尾
function extractCatalogEntryBlocks(src, idPrefix) {
  const blocks = [];
  const re = /^    id:\s*'([^']+)'/gm;
  const entries = [];
  let m;
  while ((m = re.exec(src)) !== null) entries.push({ id: m[1], lineStart: m.index });

  for (let i = 0; i < entries.length; i++) {
    if (!entries[i].id.startsWith(idPrefix)) continue;
    const start = entries[i].lineStart;
    const end = i + 1 < entries.length ? entries[i + 1].lineStart : src.length;
    blocks.push({ start, end, id: entries[i].id });
  }
  return blocks;
}

// =====================================================================================
// 主检查（导出供 validate_all_events.mjs 复用）
// =====================================================================================

export function runSensitiveWordCheck(options = {}) {
  const root = options.root || PROJECT_ROOT;
  const verbose = options.verbose === true;
  const silent = options.silent === true;

  const hardItems = [];   // { file, line, word, snippet }
  const infoItems = [];   // { file, line, word, snippet }
  const warnItems = [];   // { file, line, word, snippet }（默认只汇总，--verbose 时逐行输出）
  const scanned = { wholeHardFiles: 0, hardBlocks: 0, warnFiles: 0 };

  // --- 1. 枚举全库 hard 范围（已全量清零：src/content 全部 .js 与 docs/v0.3.1/drama-scripts 全部 .md 均为 hard 强制 0 命中） ---
  const contentDir = path.join(root, 'src/content');
  const allContentFiles = [];
  (function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const abs = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(abs);
      else if (entry.isFile() && entry.name.endsWith('.js')) allContentFiles.push(abs);
    }
  })(contentDir);

  const dramaDir = path.join(root, 'docs/v0.3.1/drama-scripts');
  const dramaFiles = fs.existsSync(dramaDir)
    ? fs.readdirSync(dramaDir).filter((f) => f.endsWith('.md')).sort()
    : [];

  const plans = [];
  for (const abs of allContentFiles.sort()) plans.push({ abs, kind: 'whole-hard' });
  for (const f of dramaFiles) plans.push({ abs: path.join(dramaDir, f), kind: 'whole-hard' });

  for (const plan of plans) {
    const rel = relPath(root, plan.abs);
    if (!fs.existsSync(plan.abs)) continue;
    const src = fs.readFileSync(plan.abs, 'utf8');
    const lineStarts = buildLineStarts(src);
    const infoRanges = collectInfoRanges(src);
    const masked = maskAllowPhrases(src);

    // hard 区间：整文件 = 全文；切块 = 各块区间
    let hardRanges;
    if (plan.kind === 'whole-hard') {
      hardRanges = [[0, src.length]];
      scanned.wholeHardFiles++;
    } else if (plan.kind === 'blocks') {
      const blocks = plan.extract(src);
      hardRanges = blocks.map((b) => [b.start, b.end]);
      scanned.hardBlocks += blocks.length;
    } else {
      hardRanges = [];
      scanned.warnFiles++;
    }

    // 逐词搜索（长词优先 + 占用去重），按区间归类 hard / warn / info
    const occupied = [];
    const warnWordFreq = new Map();
    for (const word of ALL_WORDS) {
      let from = 0;
      for (;;) {
        const pos = masked.indexOf(word, from);
        if (pos < 0) break;
        from = pos + 1;
        const hitEnd = pos + word.length;
        if (occupied.some(([s, e]) => pos < e && hitEnd > s)) continue;
        occupied.push([pos, hitEnd]);

        const snippet = clipSnippet(src, pos, word.length);
        if (inRanges(infoRanges, pos)) {
          infoItems.push({ file: rel, line: lineOf(lineStarts, pos), word, snippet });
        } else if (inRanges(hardRanges, pos)) {
          hardItems.push({ file: rel, line: lineOf(lineStarts, pos), word, snippet });
        } else {
          warnItems.push({ file: rel, line: lineOf(lineStarts, pos), word, snippet });
          warnWordFreq.set(word, (warnWordFreq.get(word) || 0) + 1);
        }
      }
    }

    plan.warnWordFreq = warnWordFreq;
  }

  // --- 4. 汇总 ---
  hardItems.sort((a, b) => (a.file === b.file ? a.line - b.line : a.file.localeCompare(b.file)));
  infoItems.sort((a, b) => (a.file === b.file ? a.line - b.line : a.file.localeCompare(b.file)));

  const warnPerFile = new Map();
  for (const it of warnItems) {
    if (!warnPerFile.has(it.file)) warnPerFile.set(it.file, new Map());
    const freq = warnPerFile.get(it.file);
    freq.set(it.word, (freq.get(it.word) || 0) + 1);
  }
  const warnFileSummaries = [...warnPerFile.entries()]
    .map(([file, freq]) => ({
      file,
      hits: [...freq.values()].reduce((a, b) => a + b, 0),
      words: [...freq.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])),
    }))
    .sort((a, b) => b.hits - a.hits || a.file.localeCompare(b.file));

  const result = {
    ok: hardItems.length === 0,
    hardHits: hardItems.length,
    warnHits: warnItems.length,
    infoHits: infoItems.length,
    warnFileCount: warnFileSummaries.length,
    hardItems,
    warnItems,
    infoItems,
    warnFileSummaries,
    scanned,
    allowPhrasesApplied: ALLOW_PHRASES_SORTED,
  };

  if (!silent) printReport(result, verbose);
  return result;
}

// =====================================================================================
// 报告输出（风格对齐 validate_catalog.mjs）
// =====================================================================================

function printReport(result, verbose) {
  const { hardItems, warnItems, infoItems, warnFileSummaries, warnHits, infoHits, scanned } = result;

  console.log('=== 敏感词铁律门禁报告 ===');
  console.log(
    `扫描文件：hard 整文件 ${scanned.wholeHardFiles} 个 + hard 切块 ${scanned.hardBlocks} 块 + warn 范围文件 ${scanned.warnFiles} 个（docs 剧本 md 含于整文件数）`,
  );
  console.log(
    `禁用词：GRAPHIC ${GRAPHIC_WORDS.length} 个 + ETHNIC ${ETHNIC_TABOO_WORDS.length} 个；良性豁免短语 ${ALLOW_PHRASES.length} 组（先剔除再匹配）`,
  );
  console.log(`hard=${hardItems.length} warn=${warnHits}(${warnFileSummaries.length}个文件) info=${infoHits}`);

  if (hardItems.length > 0) {
    console.log('\n--- HARD 明细（硬失败 · 唐朝链路命中即违宪） ---');
    for (const it of hardItems) {
      console.log(`  [HARD] ${it.file}:${it.line}  [${it.word}]  ${it.snippet}`);
    }
  }

  if (warnFileSummaries.length > 0) {
    console.log('\n--- WARN 汇总（仅统计 · 不判失败） ---');
    for (const s of warnFileSummaries) {
      const freqText = s.words.map(([w, n]) => `${w}×${n}`).join(' ');
      console.log(`  [WARN] ${s.file}：命中 ${s.hits} 处（${freqText}）`);
      if (verbose) {
        // --verbose 时补齐 warn 逐行明细（默认只给汇总，避免刷屏）
        for (const it of warnItems.filter((x) => x.file === s.file)) {
          console.log(`    [WARN] ${it.file}:${it.line}  [${it.word}]  ${it.snippet}`);
        }
      }
    }
  }

  if (infoItems.length > 0) {
    console.log('\n--- INFO 豁免（classicQuote/quote 史籍原典原文 · 不得改写） ---');
    for (const it of infoItems) {
      console.log(`  [INFO] ${it.file}:${it.line}  [${it.word}]  ${it.snippet}`);
    }
  }

  console.log('\n--- 结论 ---');
  if (result.ok) {
    console.log('PASS：hard 零命中，敏感词铁律门禁通过（warn 仅统计、info 为史籍原典豁免）。');
  } else {
    console.log(`FAIL：hard 命中 ${hardItems.length} 处，内容链路存在敏感词残留，必须清洗后才能通过门禁！`);
    console.log('替换建议：改用典雅克制的史书叙事用语：兵戎相见 / 弯弓疾射 / 坚守 / 护驾 / 乱军 / 残垣断壁 / 严惩 / 获罪 / 病逝 / 驾崩 等');
  }
}

// =====================================================================================
// CLI 直跑入口
// =====================================================================================

if (IS_DIRECT_RUN) {
  if (process.argv.includes('--help') || process.argv.includes('-h')) {
    console.log('用法：\n  node scripts/art-pipeline/validate_sensitive_words.mjs [--verbose]\n\nhard 命中即退出码 1；--verbose 时 warn 范围补齐逐行明细。');
    process.exit(0);
  }
  const res = runSensitiveWordCheck({ verbose: process.argv.includes('--verbose') });
  if (!res.ok) process.exit(1);
}
