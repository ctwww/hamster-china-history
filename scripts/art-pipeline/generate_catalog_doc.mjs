#!/usr/bin/env node
/**
 * 自动从 src/content/history-catalog.js 生成可读版全史总目文档 docs/v0.3.1/HISTORY_EVENTS_CATALOG.md
 * 确保文档与代码总目 100% 同步（20 朝代 × 321 条纯粹原子事件 × 1,284 条人/物/景考据与史籍原典）。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');

const { DYNASTIES, HISTORY_EVENT_CATALOG, getCatalogStats } = await import(
  pathToFileURL(path.join(ROOT, 'src/content/history-catalog.js')).href
);

const stats = getCatalogStats();
const lines = [];

lines.push('# 《仓鼠骑游中国史》两级历史图谱总目（20 朝代 · 321 原子事件）');
lines.push('');
lines.push('> 本文档由 `node scripts/art-pipeline/generate_catalog_doc.mjs` 从代码总目 `src/content/history-catalog.js` 自动生成，与运行时目录 100% 同步。');
lines.push('');
lines.push('## 总览指标');
lines.push('');
lines.push(`- **一级目录（朝代）**：${stats.dynastyCount} 个`);
lines.push(`- **二级目录（原子历史事件）**：${stats.eventCount} 条（已上线可骑行长卷 ${stats.readyEvents} 站 + 规划事件 ${stats.plannedEvents} 条）`);
lines.push(`- **人 · 物 · 景考据条目**：${stats.totalItems} 条（人 ${stats.byCategory.person} / 物 ${stats.byCategory.object} / 景 ${stats.byCategory.scene}，零「事」标签）`);
lines.push(`- **权威合作博物馆与纪念馆**：${stats.uniqueMuseumCount} 家国家级/省级官方站点`);
lines.push('- **选目与定名四类统一铁律**：');
lines.push('  1. 只收具体发生过的历史事件，清零「XX之治 / XX盛世 / XX中兴 / XX文明 / XX技术 / XX巅峰 / XX气象」等阶段总评与教科书概括词；');
lines.push('  2. 一事一条、严禁拼盘（无「、」「与」多事拼凑）；');
lines.push('  3. 纯粹 3～10 字事件本名，严禁把影响/政权更迭拖尾塞进标题；');
lines.push('  4. 每条必配真实可查史书原典 `classicQuote`、权威博物馆链接，并刻意融入「以小见大」的寻常百姓日常器物与市井人物。');
lines.push('');

for (const d of DYNASTIES) {
  const evs = HISTORY_EVENT_CATALOG.filter((e) => e.dynastyId === d.id);
  lines.push(`## ${String(d.num).padStart(2, '0')}. ${d.name}（${d.range} · ${evs.length} 事件）`);
  lines.push('');
  lines.push(`> ${d.summary}`);
  lines.push('');
  lines.push('| 序号 | 事件名 | 年代 | 状态 | 史籍原典 | 人 · 物 · 景考据 |');
  lines.push('| ---: | --- | --- | --- | --- | --- |');
  evs.forEach((ev, idx) => {
    const status = ev.linkedStationId ? `已上线（${ev.linkedStationId}）` : '规划中';
    const cq = ev.classicQuote
      ? `「${ev.classicQuote.text}」——${ev.classicQuote.source}`
      : (ev.quote || '');
    const itemsText = (ev.items || [])
      .map((it) => {
        const badge = it.category === 'person' ? '人' : it.category === 'object' ? '物' : '景';
        const museum = it.museum?.name ? `[${it.museum.name}](${it.museum.url})` : '';
        return `[${badge}] ${it.label}${museum ? `（${museum}）` : ''}`;
      })
      .join('；');
    const esc = (s) => String(s || '').replace(/\|/g, '｜').replace(/\n/g, ' ');
    lines.push(`| ${idx + 1} | **${esc(ev.title)}** | ${esc(ev.yearLabel)} | ${status} | ${esc(cq)} | ${esc(itemsText)} |`);
  });
  lines.push('');
}

const outDir = path.join(ROOT, 'docs/v0.3.1');
fs.mkdirSync(outDir, { recursive: true });
const outPath = path.join(outDir, 'HISTORY_EVENTS_CATALOG.md');
fs.writeFileSync(outPath, lines.join('\n'), 'utf8');
console.log(`已同步生成 ${outPath}（${DYNASTIES.length} 朝代 · ${HISTORY_EVENT_CATALOG.length} 事件 · ${stats.totalItems} 考据条目）`);
