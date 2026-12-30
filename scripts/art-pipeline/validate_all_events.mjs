#!/usr/bin/env node
/**
 * 《仓鼠骑游中国史》全库工业级宪法一键质检脚本（零外部依赖纯 Node ESM）
 *
 * 校验项目：
 * 1. 加载 src/content/stations/index.js（及已存在的 src/content/events/index.js）与 compileRegistry()，确保全库零报错；
 * 2. 核验每一站引用的全部 sky / farPanorama / far / props / npcs / streetGrounding / layers / foreground 资产均存在有效 .png 或 .webp（missingAssets = 0）；
 * 3. 零依赖解析 PNG IHDR 与 WebP VP8 / VP8L / VP8X 真实像素宽高，校验全库所有舞台热点 100% 落在真实贴图包围盒内（uncoveredHotspots = 0）；
 * 4. 校验同屏热点零重叠（含巡游轨迹碰撞）、人物热点零糊脸（y <= 0.46）、同站无非法 ../ 跨站路径、同站无 npc-marco-sailors 等禁用资产；
 * 5. 打印逐站与全库质检汇总表，存在任意错误时以非零退出码退出，便于 CI 与批量化生产把关。
 *
 * 用法：
 *   node scripts/art-pipeline/validate_all_events.mjs [--station=<id>] [--verbose] [--json]
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { runSensitiveWordCheck } from './validate_sensitive_words.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..', '..');

const STAGE_W = 1280;
const STAGE_H = 720;
const PERSON_MAX_Y = 0.46;
const STATIC_OVERLAP_MIN_DIST = 96;
const STATIC_BOX_OVERLAP_X = 80;
const STATIC_BOX_OVERLAP_Y = 48;
const PATROL_BOX_OVERLAP_X = 48;
const PATROL_BOX_OVERLAP_Y = 48;
const SPRITE_TOP_HEADROOM_PX = 180;
const SPRITE_BOTTOM_MARGIN_PX = 24;

// 禁用资产黑名单（出现于任意键名、路径或资产名即判失败）
const BANNED_ASSET_PATTERNS = Object.freeze([
  { id: 'npc-marco-sailors', re: /npc-marco-sailors/i },
]);

const PNG_MAGIC = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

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

const cliStationFilter = readFlagValue('station').trim();
const cliVerbose = process.argv.includes('--verbose');
const cliJson = process.argv.includes('--json');
const cliHelp = process.argv.includes('--help') || process.argv.includes('-h');

if (cliHelp) {
  console.log(`用法：
  node scripts/art-pipeline/validate_all_events.mjs [选项]

选项：
  --station=<id>   仅检验指定站点/事件 ID
  --verbose        输出每站详细的资产与热点核查信息
  --json           以 JSON 格式输出完整质检报告
  --help, -h       显示帮助信息`);
  process.exit(0);
}

// 折叠 ./ 与 ../ 路径段（与 src/engine/renderer.js 中 normalizeAssetPath 保持完全一致）
function normalizeAssetPath(rawPath) {
  if (!rawPath || typeof rawPath !== 'string') return '';
  const trimmed = rawPath.trim();
  if (!trimmed) return '';
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) return trimmed;

  const suffixIdx = trimmed.search(/[?#]/);
  const pathPart = suffixIdx >= 0 ? trimmed.slice(0, suffixIdx) : trimmed;
  const suffix = suffixIdx >= 0 ? trimmed.slice(suffixIdx) : '';

  const isRootRelative = pathPart.startsWith('/');
  const rawSegments = pathPart.split('/');
  const stack = [];
  for (const seg of rawSegments) {
    if (!seg || seg === '.') continue;
    if (seg === '..') {
      if (stack.length > 0 && stack[stack.length - 1] !== '..') {
        stack.pop();
      } else if (!isRootRelative) {
        stack.push('..');
      }
    } else {
      stack.push(seg);
    }
  }
  const joined = stack.join('/');
  return `${isRootRelative ? '/' : ''}${joined}${suffix}`;
}

function isExternalUrl(rawPath) {
  return /^(?:https?:|data:|blob:)/i.test(String(rawPath || '').trim());
}

// 将 scene.json 中的资产路径解析为相对于 assets/ 的规范路径（例如 shared/grounding/xxx.png 或 stations/05-qin/props/xxx.png）
function resolveToAssetsRelPath(stationId, rawSrc) {
  if (!rawSrc || typeof rawSrc !== 'string') return null;
  const trimmed = rawSrc.trim();
  if (!trimmed || isExternalUrl(trimmed)) return null;

  const normalized = normalizeAssetPath(
    trimmed.startsWith('./assets/') || trimmed.startsWith('assets/')
      ? trimmed.replace(/^\.?\//, '')
      : (trimmed.startsWith('/')
        ? trimmed.slice(1)
        : `assets/stations/${stationId}/${trimmed.replace(/^\/+/, '')}`),
  );
  return normalized;
}

// 判断含 ../ 的相对路径是否属于非法跨站路径（合法 ../ 仅允许指向 assets/shared/）
function isIllegalCrossStationPath(stationId, rawSrc) {
  if (!rawSrc || typeof rawSrc !== 'string') return null;
  const trimmed = rawSrc.trim();
  if (!trimmed || isExternalUrl(trimmed)) return null;
  const normSlash = trimmed.replace(/\\/g, '/');
  if (!normSlash.includes('../')) return null;

  const relFromAssets = resolveToAssetsRelPath(stationId, normSlash);
  if (!relFromAssets || !relFromAssets.startsWith('assets/')) {
    return `路径 "${rawSrc}" 越界逃逸出 assets/ 目录`;
  }
  if (relFromAssets.startsWith('assets/shared/')) {
    return null;
  }
  const ownPrefix = `assets/stations/${stationId}/`;
  if (relFromAssets.startsWith('assets/stations/') && !relFromAssets.startsWith(ownPrefix)) {
    return `非法 ../ 跨站路径 "${rawSrc}" -> ${relFromAssets}`;
  }
  return null;
}

// 零外部依赖解析图片真实像素尺寸（支持 PNG IHDR、WebP VP8/VP8L/VP8X 以及 JPEG SOF 兜底）
const dimensionCache = new Map();

function readImageDimensions(filePath) {
  if (dimensionCache.has(filePath)) return dimensionCache.get(filePath);
  if (!fs.existsSync(filePath)) {
    dimensionCache.set(filePath, null);
    return null;
  }

  let fd;
  try {
    const stat = fs.statSync(filePath);
    if (!stat.isFile() || stat.size < 24) {
      dimensionCache.set(filePath, null);
      return null;
    }
    fd = fs.openSync(filePath, 'r');
    const head = Buffer.alloc(Math.min(64, stat.size));
    const bytesRead = fs.readSync(fd, head, 0, head.length, 0);

    // 1. PNG：8 字节魔数 + IHDR 块（偏移 16..23 为宽高大端 UInt32）
    if (bytesRead >= 24 && head.subarray(0, 8).equals(PNG_MAGIC)) {
      const chunkType = head.subarray(12, 16).toString('ascii');
      if (chunkType === 'IHDR') {
        const width = head.readUInt32BE(16);
        const height = head.readUInt32BE(20);
        const result = (width > 0 && height > 0) ? { width, height, format: 'png' } : null;
        dimensionCache.set(filePath, result);
        return result;
      }
    }

    // 2. WebP：RIFF....WEBP + VP8 / VP8L / VP8X 子块
    if (
      bytesRead >= 30
      && head.subarray(0, 4).toString('ascii') === 'RIFF'
      && head.subarray(8, 12).toString('ascii') === 'WEBP'
    ) {
      const chunk = head.subarray(12, 16).toString('ascii');
      if (chunk === 'VP8 ') {
        // 有损 VP8 帧头：偏移 23..25 为 0x9d 0x01 0x2a，偏移 26..29 为小端 14-bit 宽高
        if (head[23] === 0x9d && head[24] === 0x01 && head[25] === 0x2a) {
          const width = head.readUInt16LE(26) & 0x3fff;
          const height = head.readUInt16LE(28) & 0x3fff;
          const result = (width > 0 && height > 0) ? { width, height, format: 'webp-vp8' } : null;
          dimensionCache.set(filePath, result);
          return result;
        }
      } else if (chunk === 'VP8L') {
        // 无损 VP8L：偏移 20 为 0x2f 签名，偏移 21..24 为 28-bit 打包宽高（各减 1 存放）
        if (head[20] === 0x2f) {
          const bits = head.readUInt32LE(21);
          const width = (bits & 0x3fff) + 1;
          const height = ((bits >> 14) & 0x3fff) + 1;
          const result = (width > 0 && height > 0) ? { width, height, format: 'webp-vp8l' } : null;
          dimensionCache.set(filePath, result);
          return result;
        }
      } else if (chunk === 'VP8X') {
        // 扩展 VP8X（含透明通道 Alpha）：偏移 24..26 为 24-bit (width-1)，偏移 27..29 为 24-bit (height-1)
        const width = (head[24] | (head[25] << 8) | (head[26] << 16)) + 1;
        const height = (head[27] | (head[28] << 8) | (head[29] << 16)) + 1;
        const result = (width > 0 && height > 0) ? { width, height, format: 'webp-vp8x' } : null;
        dimensionCache.set(filePath, result);
        return result;
      }
    }

    // 3. JPEG 兜底（SOF0 / SOF2 标记）
    if (bytesRead >= 4 && head[0] === 0xff && head[1] === 0xd8) {
      const fullBuf = Buffer.alloc(stat.size);
      fs.readSync(fd, fullBuf, 0, stat.size, 0);
      let offset = 2;
      while (offset + 9 < fullBuf.length) {
        if (fullBuf[offset] !== 0xff) break;
        const marker = fullBuf[offset + 1];
        const segLen = fullBuf.readUInt16BE(offset + 2);
        if (marker === 0xc0 || marker === 0xc2) {
          const height = fullBuf.readUInt16BE(offset + 5);
          const width = fullBuf.readUInt16BE(offset + 7);
          const result = (width > 0 && height > 0) ? { width, height, format: 'jpeg' } : null;
          dimensionCache.set(filePath, result);
          return result;
        }
        if (segLen < 2) break;
        offset += 2 + segLen;
      }
    }

    dimensionCache.set(filePath, null);
    return null;
  } catch {
    dimensionCache.set(filePath, null);
    return null;
  } finally {
    if (fd !== undefined) {
      try { fs.closeSync(fd); } catch {}
    }
  }
}

// 按「原路径 → 同名 .webp → 同名 .png → 补后缀 .webp/.png」定位真实可用图片并校验头部尺寸
function resolveReadableImage(absPath) {
  if (!absPath) return null;
  const candidates = [];
  if (/\.(png|webp|jpe?g)$/i.test(absPath)) {
    candidates.push(absPath);
    if (/\.png$/i.test(absPath)) {
      candidates.push(absPath.replace(/\.png$/i, '.webp'));
    } else if (/\.webp$/i.test(absPath)) {
      candidates.push(absPath.replace(/\.webp$/i, '.png'));
    }
  } else {
    candidates.push(`${absPath}.webp`, `${absPath}.png`, absPath);
  }

  const seen = new Set();
  for (const cand of candidates) {
    if (seen.has(cand)) continue;
    seen.add(cand);
    if (!fs.existsSync(cand)) continue;
    const dim = readImageDimensions(cand);
    if (dim) {
      return { filePath: cand, ...dim };
    }
  }
  return null;
}

function collectStringValues(node, pathLabel, out) {
  if (typeof node === 'string') {
    out.push({ pathLabel, value: node });
    return;
  }
  if (Array.isArray(node)) {
    node.forEach((child, idx) => collectStringValues(child, `${pathLabel}[${idx}]`, out));
    return;
  }
  if (node && typeof node === 'object') {
    for (const [k, v] of Object.entries(node)) {
      out.push({ pathLabel: `${pathLabel}.${k}`, key: k, value: k });
      collectStringValues(v, `${pathLabel}.${k}`, out);
    }
  }
}

function validateStation(station) {
  const issues = [];
  const stationId = station.id;
  const panoramaWidth = station.panoramaWidth;
  const stationDirAbs = path.join(PROJECT_ROOT, 'assets/stations', stationId);
  const sceneJsonAbs = path.join(stationDirAbs, 'scene.json');

  const metrics = {
    stationId,
    title: station.title || '',
    dynastyId: station.dynastyId || '',
    eventType: station.eventType || 'main-station',
    panoramaWidth,
    hasSceneJson: false,
    checkedAssets: 0,
    missingAssets: 0,
    totalHotspots: 0,
    uncoveredHotspots: 0,
    faceOverlapHotspots: 0,
    overlapPairs: 0,
    illegalCrossPaths: 0,
    bannedAssetHits: 0,
    schemaIssues: 0,
  };

  if (!stationId || typeof stationId !== 'string') {
    metrics.schemaIssues++;
    issues.push('站点缺少有效 id');
  }
  if (!Number.isFinite(panoramaWidth) || panoramaWidth <= 0) {
    metrics.schemaIssues++;
    issues.push(`站点 panoramaWidth 非法：${panoramaWidth}`);
  }

  if (!fs.existsSync(sceneJsonAbs)) {
    metrics.missingAssets++;
    issues.push(`缺少场景清单：assets/stations/${stationId}/scene.json`);
    return { metrics, issues };
  }

  let manifest;
  try {
    manifest = JSON.parse(fs.readFileSync(sceneJsonAbs, 'utf8'));
    metrics.hasSceneJson = true;
  } catch (err) {
    metrics.schemaIssues++;
    issues.push(`scene.json 解析失败：${err.message}`);
    return { metrics, issues };
  }

  // 二级历史事件元数据检查
  if (manifest.eventType === 'historical-event' || station.eventType === 'historical-event') {
    if (!station.dynastyId) {
      metrics.schemaIssues++;
      issues.push('二级历史事件缺少 dynastyId 归属朝代');
    }
    if (!station.eventOverview || typeof station.eventOverview !== 'object') {
      metrics.schemaIssues++;
      issues.push('二级历史事件缺少 eventOverview 总览对象');
    }
  }

  // 1. 扫描整份 scene.json 是否包含禁用资产（如 npc-marco-sailors）
  const allStrings = [];
  collectStringValues(manifest, 'scene', allStrings);
  const bannedSeen = new Set();
  for (const entry of allStrings) {
    for (const rule of BANNED_ASSET_PATTERNS) {
      if (rule.re.test(entry.value)) {
        const tag = `${rule.id}@${entry.pathLabel}`;
        if (!bannedSeen.has(tag)) {
          bannedSeen.add(tag);
          metrics.bannedAssetHits++;
          issues.push(`命中禁用资产 "${rule.id}"（位置：${entry.pathLabel} = "${entry.value}"）`);
        }
      }
    }
  }

  // 记录站内已解析的资产尺寸索引
  const declaredProps = (manifest.props && typeof manifest.props === 'object') ? manifest.props : {};
  const declaredNpcs = (manifest.npcs && typeof manifest.npcs === 'object') ? manifest.npcs : {};
  const assetDimMap = new Map(); // key -> { filePath, width, height, format }

  function checkAssetRef(rawSrc, label, defaultSubdir = '') {
    if (!rawSrc || typeof rawSrc !== 'string' || !rawSrc.trim()) return null;
    const trimmed = rawSrc.trim();

    // 检查非法 ../ 跨站路径
    const crossErr = isIllegalCrossStationPath(stationId, trimmed);
    if (crossErr) {
      metrics.illegalCrossPaths++;
      issues.push(`${label}：${crossErr}`);
    }

    const relPath = resolveToAssetsRelPath(stationId, trimmed);
    if (!relPath) return null;
    const absPath = path.join(PROJECT_ROOT, relPath);
    metrics.checkedAssets++;

    let img = resolveReadableImage(absPath);
    if (!img && defaultSubdir && !trimmed.includes('/')) {
      const subAbs = path.join(stationDirAbs, defaultSubdir, trimmed);
      img = resolveReadableImage(subAbs);
    }

    if (!img) {
      metrics.missingAssets++;
      issues.push(`${label} 缺失或损坏图片资产："${trimmed}"（期望路径：${relPath}）`);
      return null;
    }
    return img;
  }

  function checkDict(dict, dictLabel, defaultSubdir) {
    for (const [key, entry] of Object.entries(dict || {})) {
      const rawSrc = typeof entry === 'string' ? entry : entry?.src;
      const img = checkAssetRef(rawSrc, `${dictLabel}.${key}`, defaultSubdir);
      if (img) assetDimMap.set(key, img);
    }
  }

  // 2. 核验 sky / farPanorama / props / npcs / streetGrounding / far / layers / foreground 全部资产
  const skyRaw = typeof manifest.sky === 'string' ? manifest.sky : manifest.sky?.src;
  if (skyRaw) {
    checkAssetRef(skyRaw, 'sky');
  } else {
    checkAssetRef('bg.webp', 'sky(default)');
  }

  const farPanoRaw = typeof manifest.farPanorama === 'string' ? manifest.farPanorama : manifest.farPanorama?.src;
  if (farPanoRaw) {
    checkAssetRef(farPanoRaw, 'farPanorama', 'far');
  }

  checkDict(declaredProps, 'props', 'props');
  checkDict(declaredNpcs, 'npcs', 'npcs');

  const sg = manifest.streetGrounding;
  if (sg && typeof sg === 'object') {
    for (const slot of ['wall', 'hedge']) {
      const slotEntry = sg[slot];
      if (!slotEntry || slotEntry === false) continue;
      const slotSrc = typeof slotEntry === 'string' ? slotEntry.trim() : (typeof slotEntry.src === 'string' ? slotEntry.src.trim() : '');
      const slotAsset = typeof slotEntry === 'object' && typeof slotEntry.asset === 'string' ? slotEntry.asset.trim() : '';
      if (slotSrc) {
        checkAssetRef(slotSrc, `streetGrounding.${slot}`);
      } else if (slotAsset) {
        if (!assetDimMap.has(slotAsset)) {
          const propRaw = typeof declaredProps[slotAsset] === 'string'
            ? declaredProps[slotAsset]
            : declaredProps[slotAsset]?.src;
          if (propRaw) checkAssetRef(propRaw, `streetGrounding.${slot}(asset=${slotAsset})`, 'props');
          else {
            metrics.missingAssets++;
            issues.push(`streetGrounding.${slot} 引用了未定义的资产键 "${slotAsset}"`);
          }
        }
      }
    }
  }

  if (manifest.far && !Array.isArray(manifest.far) && manifest.far.src) {
    checkAssetRef(manifest.far.src, 'far', 'far');
  }
  const farItems = Array.isArray(manifest.far)
    ? manifest.far
    : (Array.isArray(manifest.far?.items) ? manifest.far.items : []);
  farItems.forEach((item, idx) => {
    if (!item) return;
    if (item.src) {
      const img = checkAssetRef(item.src, `far.items[${idx}]`, 'far');
      if (img) assetDimMap.set(item.asset || item.src, img);
    } else if (item.asset && !assetDimMap.has(item.asset)) {
      metrics.missingAssets++;
      issues.push(`far.items[${idx}] 引用了未定义资产 "${item.asset}"`);
    }
  });

  // 3. 解析所有图层贴图的真实舞台绘制包围盒（用于 100% 热点覆盖校验）
  const stageBoxes = [];
  const patrolDriftMap = new Map();
  const layers = Array.isArray(manifest.layers) ? manifest.layers : [];

  layers.forEach((layer, lIdx) => {
    const isNpcLayer = /npc|cast|char|person/i.test(layer?.id || '') || layer?.zOrder === 'on-road';
    const defaultDir = isNpcLayer ? 'npcs' : 'props';
    const items = Array.isArray(layer?.items) ? layer.items : [];

    items.forEach((item, iIdx) => {
      if (!item) return;
      let img = null;
      if (item.src) {
        img = checkAssetRef(item.src, `layers[${lIdx}].items[${iIdx}]`, defaultDir);
        if (img) assetDimMap.set(item.asset || item.src, img);
      } else if (item.asset) {
        img = assetDimMap.get(item.asset) || null;
        if (!img) {
          img = checkAssetRef(item.asset, `layers[${lIdx}].items[${iIdx}].asset`, defaultDir);
          if (img) assetDimMap.set(item.asset, img);
        }
      }
      if (!img) return;

      const uniformScale = item.scale ?? layer.scale ?? 1;
      const scaleX = item.scaleX ?? uniformScale;
      const scaleY = item.scaleY ?? uniformScale;
      const drawW = typeof item.width === 'number'
        ? item.width
        : (typeof item.height === 'number' ? item.height * (img.height / img.width) : img.width * scaleX);
      const drawH = typeof item.height === 'number'
        ? item.height
        : (typeof item.width === 'number' ? item.width * (img.height / img.width) : img.height * scaleY);
      const anchorX = item.anchorX ?? layer.anchorX ?? 0.5;
      const anchorY = item.anchorY ?? layer.anchorY ?? 1.0;
      const x = typeof item.x === 'number' ? item.x : 0;
      const y = typeof item.y === 'number' ? item.y : (isNpcLayer ? 552 : 552);
      const drift = (item.driftRange > 0)
        ? item.driftRange
        : (item.patrol?.range > 0 ? item.patrol.range : 0);

      if (item.patrolId && drift > 0) {
        patrolDriftMap.set(item.patrolId, drift);
      }

      if (item.seamlessTile || item.tile) {
        const pw = Number(manifest.panoramaWidth) || 3840;
        stageBoxes.push({
          name: item.patrolId || item.id || item.asset || item.src,
          layer: isNpcLayer ? 'cast' : 'mid',
          minX: 0,
          maxX: pw,
          topY: y - drawH * anchorY,
          botY: y + drawH * (1 - anchorY),
        });
      } else {
        stageBoxes.push({
          name: item.patrolId || item.id || item.asset || item.src,
          layer: isNpcLayer ? 'cast' : 'mid',
          minX: x - drawW * anchorX - drift,
          maxX: x + drawW * (1 - anchorX) + drift,
          topY: y - drawH * anchorY,
          botY: y + drawH * (1 - anchorY),
        });
      }
    });
  });

  if (manifest.foreground && !Array.isArray(manifest.foreground) && manifest.foreground.src) {
    checkAssetRef(manifest.foreground.src, 'foreground', 'foreground');
  }
  const fgItems = Array.isArray(manifest.foreground)
    ? manifest.foreground
    : (Array.isArray(manifest.foreground?.items) ? manifest.foreground.items : []);
  fgItems.forEach((item, idx) => {
    if (!item) return;
    if (item.src) {
      const img = checkAssetRef(item.src, `foreground.items[${idx}]`, 'foreground');
      if (img) {
        const scale = item.scale ?? 1;
        const drawW = typeof item.width === 'number' ? item.width : img.width * scale;
        const drawH = typeof item.height === 'number' ? item.height : img.height * scale;
        const ax = item.anchorX ?? 0.5;
        const ay = item.anchorY ?? 1.0;
        stageBoxes.push({
          name: item.asset || item.src,
          layer: 'fg',
          minX: (item.x ?? 0) - drawW * ax,
          maxX: (item.x ?? 0) + drawW * (1 - ax),
          topY: (item.y ?? 0) - drawH * ay,
          botY: (item.y ?? 0) + drawH * (1 - ay),
        });
      }
    } else if (item.asset) {
      const img = assetDimMap.get(item.asset);
      if (img) {
        const scale = item.scale ?? 1;
        const drawW = typeof item.width === 'number' ? item.width : img.width * scale;
        const drawH = typeof item.height === 'number' ? item.height : img.height * scale;
        const ax = item.anchorX ?? 0.5;
        const ay = item.anchorY ?? 1.0;
        stageBoxes.push({
          name: item.asset,
          layer: 'fg',
          minX: (item.x ?? 0) - drawW * ax,
          maxX: (item.x ?? 0) + drawW * (1 - ax),
          topY: (item.y ?? 0) - drawH * ay,
          botY: (item.y ?? 0) + drawH * (1 - ay),
        });
      }
    }
  });

  // 4. 舞台热点全量宪法校验（仅校验舞台人/物/景热点，同时兼顾未归口旧结构）
  const stageHotspots = Array.isArray(station.stageHotspots)
    ? station.stageHotspots
    : (Array.isArray(station.hotspots) ? station.hotspots : []);

  metrics.totalHotspots = stageHotspots.length;
  if (stageHotspots.length === 0) {
    metrics.uncoveredHotspots++;
    issues.push('站点没有任何舞台考据热点（stageHotspots 为空）');
  }

  const parsedHotspots = [];
  stageHotspots.forEach((spot, idx) => {
    if (!spot || typeof spot !== 'object') {
      metrics.schemaIssues++;
      issues.push(`hotspots[${idx}] 非有效对象`);
      return;
    }

    const label = spot.label || `hotspot#${idx}`;
    const category = spot.category || (
      /人物|群星/.test(String(spot.kind || '')) ? 'person'
        : (/事物/.test(String(spot.kind || '')) ? 'object' : 'scene')
    );

    // 二级历史事件严格校验舞台热点仅含 人/物/景
    if (
      (manifest.eventType === 'historical-event' || station.eventType === 'historical-event')
      && !['person', 'object', 'scene'].includes(category)
    ) {
      metrics.schemaIssues++;
      issues.push(`二级事件舞台热点 "${label}" 含非法类别 "${category}"（仅允许 person/object/scene）`);
    }

    const hasAnchorX = typeof spot.anchor?.x === 'number' && Number.isFinite(spot.anchor.x);
    const hx = hasAnchorX
      ? spot.anchor.x
      : (Array.isArray(spot.pos) && Number.isFinite(spot.pos[0]) ? spot.pos[0] * panoramaWidth : NaN);
    const hasAnchorY = typeof spot.anchor?.y === 'number' && Number.isFinite(spot.anchor.y);
    const hyRatio = hasAnchorY
      ? spot.anchor.y
      : (Array.isArray(spot.pos) && Number.isFinite(spot.pos[1]) ? spot.pos[1] : NaN);

    if (!Number.isFinite(hx) || !Number.isFinite(hyRatio)) {
      metrics.uncoveredHotspots++;
      issues.push(`热点 "${label}" 缺少有效坐标（anchor / pos）`);
      return;
    }

    const hyPx = hyRatio * STAGE_H;
    const patrolId = spot.anchor?.patrolId || '';
    const drift = patrolId ? (patrolDriftMap.get(patrolId) || 0) : 0;

    parsedHotspots.push({
      idx,
      label,
      category,
      hx,
      hyRatio,
      hyPx,
      drift,
      screen: Math.floor(hx / STAGE_W) + 1,
    });

    // 规则 A：人物热点零糊脸（y <= 0.46）
    if (category === 'person' && hyRatio > PERSON_MAX_Y) {
      metrics.faceOverlapHotspots++;
      issues.push(`人物热点糊脸风险 "${label}"：y=${hyRatio.toFixed(3)} > ${PERSON_MAX_Y}`);
    }

    // 规则 B：100% 落在真实贴图包围盒内（uncoveredHotspots = 0）
    const inStageX = hx >= 0 && hx <= panoramaWidth;
    const coveringBoxes = stageBoxes.filter((b) => hx >= b.minX && hx <= b.maxX);
    const covered = inStageX && coveringBoxes.some(
      (b) => hyPx >= b.topY - SPRITE_TOP_HEADROOM_PX && hyPx <= b.botY + SPRITE_BOTTOM_MARGIN_PX,
    );

    if (!covered) {
      metrics.uncoveredHotspots++;
      let nearestHint = '无任何覆盖贴图';
      if (stageBoxes.length > 0) {
        let best = stageBoxes[0];
        let bestD = Infinity;
        for (const b of stageBoxes) {
          const d = Math.abs(hx - (b.minX + b.maxX) * 0.5);
          if (d < bestD) {
            bestD = d;
            best = b;
          }
        }
        nearestHint = `最近贴图 "${best.name}" x=[${Math.round(best.minX)}..${Math.round(best.maxX)}], y=[${Math.round(best.topY)}..${Math.round(best.botY)}]`;
      }
      issues.push(`悬空未覆盖热点 "${label}" @ (${Math.round(hx)}, ${Math.round(hyPx)})：${nearestHint}`);
    }
  });

  // 规则 C：同屏热点零重叠（静态 + 巡游扫掠区间）
  for (let i = 0; i < parsedHotspots.length; i++) {
    for (let j = i + 1; j < parsedHotspots.length; j++) {
      const a = parsedHotspots[i];
      const b = parsedHotspots[j];
      if (a.screen !== b.screen) continue;

      const dx = Math.abs(a.hx - b.hx);
      const dyPx = Math.abs(a.hyPx - b.hyPx);
      const staticDist = Math.hypot(dx, dyPx);
      const staticOverlap = staticDist < STATIC_OVERLAP_MIN_DIST
        || (dx < STATIC_BOX_OVERLAP_X && dyPx < STATIC_BOX_OVERLAP_Y);

      const minDynamicDx = (a.drift > 0 || b.drift > 0)
        ? Math.max(0, dx - (a.drift + b.drift))
        : dx;
      const patrolOverlap = (a.drift > 0 || b.drift > 0)
        && minDynamicDx < PATROL_BOX_OVERLAP_X
        && dyPx < PATROL_BOX_OVERLAP_Y;

      if (staticOverlap || patrolOverlap) {
        metrics.overlapPairs++;
        issues.push(
          `同屏热点重叠（第 ${a.screen} 屏）："${a.label}" 与 "${b.label}"（dx=${Math.round(dx)}px, dy=${Math.round(dyPx)}px, dist=${Math.round(staticDist)}px${patrolOverlap ? `, 巡游最小dx=${Math.round(minDynamicDx)}px` : ''}）`,
        );
      }
    }
  }

  return { metrics, issues };
}

function padRight(str, width) {
  const s = String(str ?? '');
  // 简单按中文字符占 2 列近似对齐，保持终端表格整洁
  let visualLen = 0;
  for (const ch of s) {
    visualLen += ch.charCodeAt(0) > 255 ? 2 : 1;
  }
  return visualLen >= width ? s : s + ' '.repeat(width - visualLen);
}

function padLeft(str, width) {
  const s = String(str ?? '');
  let visualLen = 0;
  for (const ch of s) {
    visualLen += ch.charCodeAt(0) > 255 ? 2 : 1;
  }
  return visualLen >= width ? ' '.repeat(width - visualLen) + s : s;
}

async function main() {
  const stationsIndexPath = path.join(PROJECT_ROOT, 'src/content/stations/index.js');
  const registryPath = path.join(PROJECT_ROOT, 'src/core/registry.js');

  await import(pathToFileURL(stationsIndexPath).href);

  // 若未来新增 src/content/events/index.js 且尚未在 stations/index.js 中静态引入，自动加载一并校验
  const eventsIndexPath = path.join(PROJECT_ROOT, 'src/content/events/index.js');
  if (fs.existsSync(eventsIndexPath)) {
    const stationsEntrySrc = fs.readFileSync(stationsIndexPath, 'utf8');
    if (!stationsEntrySrc.includes('events/index.js')) {
      await import(pathToFileURL(eventsIndexPath).href);
    }
  }

  const { compileRegistry } = await import(pathToFileURL(registryPath).href);
  const allStations = compileRegistry();

  const targets = cliStationFilter
    ? allStations.filter((st) => st.id === cliStationFilter)
    : allStations;

  if (cliStationFilter && targets.length === 0) {
    console.error(`未找到指定站点：${cliStationFilter}`);
    process.exit(1);
  }

  const results = targets.map((st) => validateStation(st));

  const totals = {
    stations: results.length,
    checkedAssets: 0,
    missingAssets: 0,
    totalHotspots: 0,
    uncoveredHotspots: 0,
    faceOverlapHotspots: 0,
    overlapPairs: 0,
    illegalCrossPaths: 0,
    bannedAssetHits: 0,
    schemaIssues: 0,
    failedStations: 0,
  };

  for (const r of results) {
    totals.checkedAssets += r.metrics.checkedAssets;
    totals.missingAssets += r.metrics.missingAssets;
    totals.totalHotspots += r.metrics.totalHotspots;
    totals.uncoveredHotspots += r.metrics.uncoveredHotspots;
    totals.faceOverlapHotspots += r.metrics.faceOverlapHotspots;
    totals.overlapPairs += r.metrics.overlapPairs;
    totals.illegalCrossPaths += r.metrics.illegalCrossPaths;
    totals.bannedAssetHits += r.metrics.bannedAssetHits;
    totals.schemaIssues += r.metrics.schemaIssues;
    if (r.issues.length > 0) totals.failedStations++;
  }

  const passed = totals.missingAssets === 0
    && totals.uncoveredHotspots === 0
    && totals.faceOverlapHotspots === 0
    && totals.overlapPairs === 0
    && totals.illegalCrossPaths === 0
    && totals.bannedAssetHits === 0
    && totals.schemaIssues === 0;

  // 敏感词铁律门禁（全库文本层检查，独立于 --station 过滤，始终全量执行；hard 命中即整体违宪）
  const sensitiveGate = runSensitiveWordCheck({ root: PROJECT_ROOT, silent: true });
  const overallPassed = passed && sensitiveGate.ok;

  if (cliJson) {
    console.log(JSON.stringify({
      passed: overallPassed,
      assetGatePassed: passed,
      sensitiveWords: {
        ok: sensitiveGate.ok,
        hard: sensitiveGate.hardHits,
        warn: sensitiveGate.warnHits,
        warnFiles: sensitiveGate.warnFileCount,
        info: sensitiveGate.infoHits,
        hardItems: sensitiveGate.hardItems,
      },
      totals,
      results,
    }, null, 2));
    if (!overallPassed) {
      // 用 exitCode 代替 process.exit：hard 明细体积大，立即退出会截断尚未刷出的 stdout
      process.exitCode = 1;
    }
    return;
  }

  console.log('==============================================================================================');
  console.log('  《仓鼠骑游中国史》全库工业级宪法质检报告');
  console.log('==============================================================================================');
  console.log(
    `${padRight('站点 ID', 20)} | ${padLeft('资产', 5)} | ${padLeft('缺失', 4)} | ${padLeft('热点', 4)} | ${padLeft('未覆', 4)} | ${padLeft('糊脸', 4)} | ${padLeft('重叠', 4)} | ${padLeft('违禁', 4)} | 状态`,
  );
  console.log('----------------------------------------------------------------------------------------------');

  for (const r of results) {
    const m = r.metrics;
    const status = r.issues.length === 0 ? 'PASS' : `FAIL (${r.issues.length})`;
    console.log(
      `${padRight(m.stationId, 20)} | ${padLeft(m.checkedAssets, 5)} | ${padLeft(m.missingAssets, 4)} | ${padLeft(m.totalHotspots, 4)} | ${padLeft(m.uncoveredHotspots, 4)} | ${padLeft(m.faceOverlapHotspots, 4)} | ${padLeft(m.overlapPairs, 4)} | ${padLeft(m.illegalCrossPaths + m.bannedAssetHits, 4)} | ${status}`,
    );
    if (r.issues.length > 0 || cliVerbose) {
      for (const msg of r.issues) {
        console.log(`    [ERR] ${msg}`);
      }
    }
  }

  console.log('----------------------------------------------------------------------------------------------');
  console.log(
    `全库汇总：共 ${totals.stations} 站 | 校验资产 ${totals.checkedAssets} 项 | missingAssets=${totals.missingAssets} | 舞台热点 ${totals.totalHotspots} 个 | uncoveredHotspots=${totals.uncoveredHotspots}`,
  );
  console.log(
    `宪法红线：人物糊脸=${totals.faceOverlapHotspots} | 同屏重叠=${totals.overlapPairs} | 非法跨站路径=${totals.illegalCrossPaths} | 禁用资产=${totals.bannedAssetHits} | 结构异常=${totals.schemaIssues}`,
  );
  console.log(
    `敏感词门禁：hard=${sensitiveGate.hardHits} | warn=${sensitiveGate.warnHits}(${sensitiveGate.warnFileCount} 个文件) | info豁免=${sensitiveGate.infoHits}${sensitiveGate.ok ? '' : ' —— 唐朝链路存在硬命中，整体判 FAIL'}`,
  );
  if (!sensitiveGate.ok) {
    const detailLimit = Math.min(sensitiveGate.hardItems.length, 40);
    for (let i = 0; i < detailLimit; i++) {
      const it = sensitiveGate.hardItems[i];
      console.log(`    [SENS] ${it.file}:${it.line}  [${it.word}]  ${it.snippet}`);
    }
    if (sensitiveGate.hardItems.length > detailLimit) {
      console.log(`    ... 其余 ${sensitiveGate.hardItems.length - detailLimit} 处省略（运行 node scripts/art-pipeline/validate_sensitive_words.mjs 查看全部）`);
    }
  }
  console.log('==============================================================================================');

  if (overallPassed) {
    console.log(`PASS：全部 ${totals.stations} 站 100% 通过工业级宪法质检（含敏感词铁律门禁）！`);
  } else {
    const reasons = [];
    if (!passed) reasons.push(`共有 ${totals.failedStations} 站存在违宪问题`);
    if (!sensitiveGate.ok) reasons.push(`敏感词门禁 hard 命中 ${sensitiveGate.hardHits} 处`);
    console.error(`FAIL：${reasons.join('；')}，请根据上述明细修复后再提交！`);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(`[validate_all_events] 执行异常：${err.stack || err.message}`);
  process.exit(1);
});
