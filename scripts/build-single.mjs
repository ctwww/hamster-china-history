// 构建脚本：输出 WebP 瘦身后的标准静态目录 dist/（用于 PWA & Capacitor 安卓/iOS 打包）以及单文件 dist/single.html（用于知乎 AI Works / 本地直开）
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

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

const mode = readFlagValue('mode') || 'both';
const outFlag = readFlagValue('out');
const dryRun = process.argv.includes('--dry-run');
const DIST = outFlag ? path.resolve(ROOT, outFlag) : path.join(ROOT, 'dist');

const BYTES_PER_MB = 1024 * 1024;

function toMb(bytes) {
  return (bytes / BYTES_PER_MB).toFixed(2);
}

// 过滤开发期与系统自动生成的杂文件（.DS_Store、AppleDouble、*.tmp、*.vision_tmp.png、*.bak 等）
function isJunkFile(name) {
  if (name === '.DS_Store' || name === 'Thumbs.db' || name.startsWith('._')) return true;
  if (/\.vision_tmp\.png$/i.test(name)) return true;
  if (/\.(?:tmp|temp|bak|orig)$/i.test(name) || name.endsWith('~')) return true;
  return false;
}

// 工业级 WebP 瘦身资产拷贝：同目录存在同名 .webp 时自动跳过无损 .png 母版，保留 JSON/音频/SVG 与无配对图片
function copyAssetsSlim(src, dest, { dry = false } = {}) {
  const report = {
    copiedFiles: 0,
    copiedWebp: 0,
    copiedKeptPng: 0,
    copiedOther: 0,
    skippedMasterPngs: 0,
    skippedJunkFiles: 0,
    sourceEffectiveBytes: 0,
    distAssetsBytes: 0,
    savedBytes: 0,
  };

  if (!fs.existsSync(src)) return report;

  function walk(curSrc, curDest) {
    const entries = fs.readdirSync(curSrc, { withFileTypes: true });
    const lowerFileNames = new Set(
      entries
        .filter((e) => !e.isDirectory() && !isJunkFile(e.name))
        .map((e) => e.name.toLowerCase()),
    );

    let ensuredDir = false;
    const ensureDestDir = () => {
      if (dry || ensuredDir) return;
      fs.mkdirSync(curDest, { recursive: true });
      ensuredDir = true;
    };

    for (const entry of entries) {
      const from = path.join(curSrc, entry.name);
      const to = path.join(curDest, entry.name);

      if (entry.isDirectory()) {
        walk(from, to);
        continue;
      }

      if (isJunkFile(entry.name)) {
        report.skippedJunkFiles++;
        continue;
      }

      const stat = fs.statSync(from);
      const size = stat.size;
      const lower = entry.name.toLowerCase();

      if (lower.endsWith('.png')) {
        const siblingWebp = `${lower.slice(0, -4)}.webp`;
        if (lowerFileNames.has(siblingWebp)) {
          report.skippedMasterPngs++;
          report.sourceEffectiveBytes += size;
          report.savedBytes += size;
          continue;
        }
        ensureDestDir();
        if (!dry) fs.copyFileSync(from, to);
        report.copiedFiles++;
        report.copiedKeptPng++;
        report.sourceEffectiveBytes += size;
        report.distAssetsBytes += size;
        continue;
      }

      ensureDestDir();
      if (!dry) fs.copyFileSync(from, to);
      report.copiedFiles++;
      if (lower.endsWith('.webp')) report.copiedWebp++;
      else report.copiedOther++;
      report.sourceEffectiveBytes += size;
      report.distAssetsBytes += size;
    }
  }

  walk(src, dest);
  return report;
}

async function build() {
  // 仅清空 dist/ 内部文件而不删目录本身，彻底避免 macOS Finder 并发重建 .DS_Store 触发 EACCES/ENOTEMPTY
  if (!dryRun) {
    fs.mkdirSync(DIST, { recursive: true });
    for (const name of fs.readdirSync(DIST)) {
      if (name === '.DS_Store') continue;
      fs.rmSync(path.join(DIST, name), { recursive: true, force: true, maxRetries: 6, retryDelay: 250 });
    }
  }

  // 使用 esbuild 将原生 ESM 打包为紧凑 IIFE，兼容 file://、PWA、Capacitor 和单文件运行
  const result = await esbuild.build({
    entryPoints: [path.join(ROOT, 'src/main.js')],
    bundle: true,
    format: 'iife',
    target: ['es2020'],
    minify: true,
    write: false,
    charset: 'utf8',
  });

  // 使用 esbuild 打包并压缩 CSS，自动展开全部 @import 模块，同时保留 data:image/svg+xml 等内联资源
  const cssResult = await esbuild.build({
    entryPoints: [path.join(ROOT, 'src/ui/styles.css')],
    bundle: true,
    minify: true,
    write: false,
    charset: 'utf8',
  });

  const bundledJs = result.outputFiles[0].text;
  const css = cssResult.outputFiles[0].text;
  const htmlTemplate = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

  // 生成标准 dist/index.html（剥离开发期 importmap，内联打包后的 PixiJS 与应用代码，兼容 Capacitor WebView 与 PWA）
  const distHtml = htmlTemplate
    .replace('<link rel="stylesheet" href="./src/ui/styles.css">', () => `<style>${css}</style>`)
    .replace(/<script type="importmap">[\s\S]*?<\/script>\n?/, '')
    .replace('<script type="module" src="./src/main.js"></script>', () => `<script>${bundledJs}</script>`);

  if (!dryRun) {
    fs.writeFileSync(path.join(DIST, 'index.html'), distHtml, 'utf8');
    fs.copyFileSync(path.join(ROOT, 'manifest.webmanifest'), path.join(DIST, 'manifest.webmanifest'));
    fs.copyFileSync(path.join(ROOT, 'sw.js'), path.join(DIST, 'sw.js'));
  }

  let slimReport = null;
  const srcAssets = path.join(ROOT, 'assets');
  if (fs.existsSync(srcAssets)) {
    slimReport = copyAssetsSlim(srcAssets, path.join(DIST, 'assets'), { dry: dryRun });
  }

  if (mode === 'single' || mode === 'both') {
    // 单文件版本去除外部 manifest/sw 链接，确保知乎 AI Works 与双击直开零 404
    const singleHtml = distHtml
      .replace(/<link rel="manifest"[^>]*>\n?/, '')
      .replace(/<script>if\('serviceWorker'[\s\S]*?<\/script>\n?/, '');
    if (!dryRun) {
      fs.writeFileSync(path.join(DIST, 'single.html'), singleHtml, 'utf8');
    }
    const kb = (Buffer.byteLength(singleHtml, 'utf8') / 1024).toFixed(1);
    console.log(`单文件构建完成${dryRun ? '（干跑）' : ''}：${path.relative(ROOT, path.join(DIST, 'single.html')) || 'single.html'} (${kb} KB)`);
  }

  const dirKb = (Buffer.byteLength(distHtml, 'utf8') / 1024).toFixed(1);
  const outLabel = path.relative(ROOT, DIST) || DIST;
  console.log(`标准静态站点构建完成${dryRun ? '（干跑）' : ''}：${outLabel}/index.html (${dirKb} KB)`);

  if (slimReport) {
    const savedPct = slimReport.sourceEffectiveBytes > 0
      ? ((slimReport.savedBytes / slimReport.sourceEffectiveBytes) * 100).toFixed(2)
      : '0.00';
    console.log('');
    console.log('=== WebP 运行时资产瘦身报告 ===');
    console.log(`输出目录          ：${path.join(DIST, 'assets')}${dryRun ? ' (dry-run)' : ''}`);
    console.log(`拷贝文件总数      ：${slimReport.copiedFiles} 个（WebP ${slimReport.copiedWebp} / 保留 PNG ${slimReport.copiedKeptPng} / JSON·音频·SVG 等 ${slimReport.copiedOther}）`);
    console.log(`跳过母版 PNG 数   ：${slimReport.skippedMasterPngs} 个（源码 assets/ 无损母版已完整保留）`);
    console.log(`跳过杂文件数      ：${slimReport.skippedJunkFiles} 个`);
    console.log(`源 assets 有效体积：${toMb(slimReport.sourceEffectiveBytes)} MB`);
    console.log(`最终 dist/assets  ：${toMb(slimReport.distAssetsBytes)} MB`);
    console.log(`节省体积与比例    ：-${toMb(slimReport.savedBytes)} MB（瘦身 ${savedPct}%）`);
  }
}

build().catch((err) => {
  console.error(err);
  process.exit(1);
});
