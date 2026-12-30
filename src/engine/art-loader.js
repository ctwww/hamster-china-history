// 工业级模块化绘本资产加载器（兼容旧 5 层定制插画 + 新声明式 scene.json 透明资产编排 + 多朝代仓鼠皮肤分桶加载）
import {
  DEFAULT_HAMSTER_SKIN_ID,
  getHamsterSkinMeta,
} from '../content/hamster-skins.js';

const cache = new Map();
const lruImageCache = new Map(); // 站点贴图 LRU 缓存（上限 128 张 ≈ 10 站），防止 321 站长巡游位图堆积导致移动端 OOM / GC 卡顿
const MAX_LRU_IMAGE_CACHE = 128;
const preloadingStations = new Set();
const boundsCache = new WeakMap();
const hamsterArtCache = new Map(); // Map<skinId, Promise<artBundle | null>>
const hamsterArtResolvedCache = new Map(); // Map<skinId, artBundle | null>（已加载皮肤的同步秒切索引）

function isHtmlResponse(res) {
  const ct = (res.headers?.get('content-type') || '').toLowerCase();
  return ct.includes('text/html');
}

function isExternalUrl(p) {
  return /^[a-z][a-z0-9+.-]*:/i.test(p);
}

function isExternalOrAbsolutePath(p) {
  return /^(?:[a-z][a-z0-9+.-]*:|\/|\.\/|\.\.\/)/i.test(p);
}

function hasImageExtension(p) {
  return /\.(png|webp|jpe?g|svg)(?:[?#].*)?$/i.test(p);
}

// 折叠 ./ 与 ../ 路径段，保持与 renderer.js 中 normalizeAssetPath 完全一致
function normalizeAssetUrlPath(rawPath) {
  if (!rawPath || typeof rawPath !== 'string') return '';
  const trimmed = rawPath.trim();
  if (!trimmed) return '';
  if (isExternalUrl(trimmed)) return trimmed;

  const suffixIdx = trimmed.search(/[?#]/);
  const pathPart = suffixIdx >= 0 ? trimmed.slice(0, suffixIdx) : trimmed;
  const suffix = suffixIdx >= 0 ? trimmed.slice(suffixIdx) : '';

  const isRootRelative = pathPart.startsWith('/');
  const hadDotPrefix = pathPart.startsWith('./') || pathPart.startsWith('../');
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

  let normalized = stack.join('/');
  if (isRootRelative) {
    normalized = `/${normalized}`;
  } else if (hadDotPrefix && !normalized.startsWith('.')) {
    normalized = `./${normalized}`;
  }
  return `${normalized}${suffix}`;
}

function resolveAssetUrl(base, rawPath) {
  if (!rawPath || typeof rawPath !== 'string') return null;
  const trimmed = rawPath.trim();
  if (!trimmed) return null;
  if (isExternalUrl(trimmed)) return trimmed;
  if (trimmed.startsWith('/')) return normalizeAssetUrlPath(trimmed);
  if (trimmed.startsWith('./assets/') || trimmed.startsWith('assets/')) {
    return normalizeAssetUrlPath(trimmed.startsWith('./') ? trimmed : `./${trimmed}`);
  }
  const cleanBase = String(base || '').replace(/\/+$/, '');
  return normalizeAssetUrlPath(`${cleanBase}/${trimmed.replace(/^\/+/, '')}`);
}

// 将单个已解析的图片 URL 展开为 WebP 优先候选列表（.png → [同路径 .webp, 原 .png]；无后缀 → [.webp, .png]）
function expandWebpFirstCandidates(url) {
  if (!url || typeof url !== 'string') return [];
  if (isExternalUrl(url) && !url.startsWith('file:')) return [url];
  const suffixIdx = url.search(/[?#]/);
  const pathPart = suffixIdx >= 0 ? url.slice(0, suffixIdx) : url;
  const suffix = suffixIdx >= 0 ? url.slice(suffixIdx) : '';

  if (/\.png$/i.test(pathPart)) {
    const webpUrl = `${pathPart.slice(0, -4)}.webp${suffix}`;
    return webpUrl === url ? [url] : [webpUrl, url];
  }
  if (/\.(webp|jpe?g|svg)$/i.test(pathPart)) {
    return [url];
  }
  return [`${pathPart}.webp${suffix}`, `${pathPart}.png${suffix}`];
}

function uniqueUrls(lists) {
  const out = [];
  const seen = new Set();
  for (const list of lists) {
    if (!Array.isArray(list)) continue;
    for (const u of list) {
      if (u && !seen.has(u)) {
        seen.add(u);
        out.push(u);
      }
    }
  }
  return out;
}

function appendCacheBust(url, token) {
  if (!url || !token) return url;
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}_r=${token}`;
}

// 对加载完成的图片执行异步预解码（带超时兜底防挂死），避免首次 drawImage 在主线程触发同步解码掉帧
function decodeImageSafely(img, timeoutMs = 250) {
  if (!img || typeof img.decode !== 'function') return Promise.resolve(img);
  let timer = null;
  const timeoutPromise = new Promise((resolve) => {
    timer = setTimeout(() => resolve(img), timeoutMs);
  });
  const decodePromise = img.decode()
    .catch(() => {})
    .then(() => img);
  return Promise.race([decodePromise, timeoutPromise]).then((resolved) => {
    if (timer !== null) clearTimeout(timer);
    return resolved;
  });
}

function tryLoadImage(url, { bypassCache = false, cacheBustToken = 0, lru = false } = {}) {
  if (!url) return Promise.resolve(null);
  if (!bypassCache) {
    if (lru) {
      if (lruImageCache.has(url)) {
        const hit = lruImageCache.get(url);
        // 刷新 LRU 活跃度
        lruImageCache.delete(url);
        lruImageCache.set(url, hit);
        return hit;
      }
      if (cache.has(url)) return cache.get(url);
    } else if (cache.has(url)) {
      return cache.get(url);
    }
  }
  const p = (async () => {
    try {
      const fetchOpts = bypassCache ? { method: 'HEAD', cache: 'no-store' } : { method: 'HEAD' };
      const res = await fetch(url, fetchOpts);
      // 兼容部分静态托管不支持 HEAD（405），仅在明确 404/失败或 SPA 回落 HTML 时提前返回
      if (res.status === 405) {
        // fall through to Image load
      } else if (!res.ok || isHtmlResponse(res)) {
        return null;
      }
      const imgSrc = bypassCache ? appendCacheBust(url, cacheBustToken || Date.now()) : url;
      const img = await new Promise((resolve, reject) => {
        const el = new Image();
        el.decoding = 'async';
        el.onload = () => decodeImageSafely(el).then(resolve);
        el.onerror = reject;
        el.src = imgSrc;
      });
      return img;
    } catch {
      return null;
    }
  })();
  if (lru && !bypassCache) {
    lruImageCache.set(url, p);
    while (lruImageCache.size > MAX_LRU_IMAGE_CACHE) {
      const oldestKey = lruImageCache.keys().next().value;
      if (oldestKey === undefined) break;
      lruImageCache.delete(oldestKey);
    }
  } else if (!bypassCache) {
    cache.set(url, p);
  }
  return p;
}

async function tryLoadImageCandidates(urls, opts) {
  for (const url of urls) {
    const img = await tryLoadImage(url, opts);
    if (img) return img;
  }
  return null;
}

async function tryLoadJson(url, { bypassCache = false } = {}) {
  if (!url) return null;
  if (!bypassCache && cache.has(url)) return cache.get(url);
  const p = (async () => {
    try {
      const res = await fetch(url, bypassCache ? { cache: 'no-store' } : undefined);
      if (!res.ok || isHtmlResponse(res)) return null;
      const data = await res.json();
      return data && typeof data === 'object' && !Array.isArray(data) ? data : null;
    } catch {
      return null;
    }
  })();
  if (!bypassCache) {
    cache.set(url, p);
  }
  return p;
}

function buildUrlCandidates(base, rawPath, fallbackDir) {
  if (!rawPath || typeof rawPath !== 'string') return [];
  const trimmed = rawPath.trim();
  if (!trimmed) return [];
  const resolved = resolveAssetUrl(base, trimmed);
  if (!resolved) return [];

  if (hasImageExtension(resolved)) {
    return expandWebpFirstCandidates(resolved);
  }

  // 无后缀路径：优先补全 .webp 再回退 .png；若提供 fallbackDir 且为裸名则同时尝试默认子目录
  if (fallbackDir && !trimmed.includes('/') && !isExternalOrAbsolutePath(trimmed)) {
    const subResolved = resolveAssetUrl(base, `${fallbackDir}/${trimmed}`);
    return uniqueUrls([
      expandWebpFirstCandidates(resolved),
      subResolved ? expandWebpFirstCandidates(subResolved) : [],
    ]);
  }
  return expandWebpFirstCandidates(resolved);
}

function resolveDictEntryUrls(base, entry, defaultSubdir) {
  if (!entry) return [];
  const raw = typeof entry === 'string' ? entry : entry.src;
  if (!raw || typeof raw !== 'string') return [];
  const trimmed = raw.trim();
  if (!trimmed) return [];
  if (isExternalOrAbsolutePath(trimmed) || trimmed.includes('/')) {
    return buildUrlCandidates(base, trimmed, defaultSubdir);
  }
  return uniqueUrls([
    buildUrlCandidates(base, trimmed),
    defaultSubdir ? buildUrlCandidates(base, `${defaultSubdir}/${trimmed}`) : [],
  ]);
}

function extractLayerItems(section) {
  if (!section) return [];
  if (Array.isArray(section)) return section;
  if (Array.isArray(section.items)) return section.items;
  return [];
}

// 计算透明贴图的非透明像素包围盒，确保任意留白比例的外部 PNG 精准贴地与居中旋转
export function measureImageOpaqueBounds(img) {
  if (!img) return null;
  if (boundsCache.has(img)) return boundsCache.get(img);

  const nw = img.naturalWidth || img.width || 0;
  const nh = img.naturalHeight || img.height || 0;
  if (!nw || !nh) return null;

  const fallback = { sx: 0, sy: 0, sw: nw, sh: nh, sourceW: nw, sourceH: nh };
  try {
    const maxSample = 256;
    const ratio = Math.min(1, maxSample / Math.max(nw, nh));
    const sw = Math.max(1, Math.round(nw * ratio));
    const sh = Math.max(1, Math.round(nh * ratio));
    const c = document.createElement('canvas');
    c.width = sw;
    c.height = sh;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, 0, sw, sh);
    const { data } = g.getImageData(0, 0, sw, sh);

    let minX = sw;
    let minY = sh;
    let maxX = -1;
    let maxY = -1;
    for (let y = 0; y < sh; y++) {
      const row = y * sw * 4;
      for (let x = 0; x < sw; x++) {
        if (data[row + x * 4 + 3] > 16) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    let result = fallback;
    if (maxX >= minX && maxY >= minY) {
      const inv = 1 / ratio;
      const sx = Math.max(0, Math.floor(minX * inv));
      const sy = Math.max(0, Math.floor(minY * inv));
      const ex = Math.min(nw, Math.ceil((maxX + 1) * inv));
      const ey = Math.min(nh, Math.ceil((maxY + 1) * inv));
      if (ex - sx >= 4 && ey - sy >= 4) {
        result = { sx, sy, sw: ex - sx, sh: ey - sy, sourceW: nw, sourceH: nh };
      }
    }
    boundsCache.set(img, result);
    return result;
  } catch {
    boundsCache.set(img, fallback);
    return fallback;
  }
}

export async function loadStationCustomArt(stationId) {
  const empty = {
    bg: null,
    mid: null,
    chars: null,
    fg: null,
    sceneManifest: null,
    props: {},
    npcs: {},
    skyImage: null,
    farImages: {},
    fgImages: {},
    streetGroundingImages: {},
    hasSceneAssets: false,
    hasMidAssets: false,
    hasFarAssets: false,
    hasFgAssets: false,
  };
  if (!stationId) return empty;

  const lruOpts = { lru: true };
  const base = `./assets/stations/${stationId}`;
  // 优先读取声明式 scene.json，存在时直接跳过不存在的旧版 mid/chars/fg 探测请求
  const sceneManifest = await tryLoadJson(`${base}/scene.json`);

  if (!sceneManifest) {
    const [bg, mid, chars, fg] = await Promise.all([
      tryLoadImage(`${base}/bg.webp`, lruOpts),
      tryLoadImageCandidates(buildUrlCandidates(base, 'mid.png'), lruOpts),
      tryLoadImageCandidates(buildUrlCandidates(base, 'chars.png'), lruOpts),
      tryLoadImageCandidates(buildUrlCandidates(base, 'fg.png'), lruOpts),
    ]);
    return { ...empty, bg, mid, chars, fg };
  }

  const props = {};
  const npcs = {};
  const farImages = {};
  const fgImages = {};
  const streetGroundingImages = {};

  const tasks = [];

  const declaredProps = (sceneManifest.props && typeof sceneManifest.props === 'object') ? sceneManifest.props : {};
  const declaredNpcs = (sceneManifest.npcs && typeof sceneManifest.npcs === 'object') ? sceneManifest.npcs : {};

  // 1. 预加载 props / npcs 字典声明的透明贴图（自动 WebP 优先、失败回退 PNG）
  for (const [key, entry] of Object.entries(declaredProps)) {
    const urls = resolveDictEntryUrls(base, entry, 'props');
    if (urls.length) {
      tasks.push(tryLoadImageCandidates(urls, lruOpts).then((img) => {
        if (img) props[key] = img;
      }));
    }
  }
  for (const [key, entry] of Object.entries(declaredNpcs)) {
    const urls = resolveDictEntryUrls(base, entry, 'npcs');
    if (urls.length) {
      tasks.push(tryLoadImageCandidates(urls, lruOpts).then((img) => {
        if (img) npcs[key] = img;
      }));
    }
  }

  // 2. 预加载 sky 贴图（优先使用 sceneManifest.sky.src，未指定则沿用 bg.webp）
  const skyRaw = typeof sceneManifest.sky === 'string'
    ? sceneManifest.sky
    : sceneManifest.sky?.src;
  let skyTask;
  if (skyRaw) {
    const skyUrls = resolveDictEntryUrls(base, skyRaw, '');
    if (skyUrls.length) {
      skyTask = tryLoadImageCandidates(skyUrls, lruOpts).then((img) => img || tryLoadImage(`${base}/bg.webp`, lruOpts));
    } else {
      skyTask = tryLoadImage(`${base}/bg.webp`, lruOpts);
    }
  } else {
    skyTask = tryLoadImage(`${base}/bg.webp`, lruOpts);
  }

  // 3. 预加载 farPanorama、far 整图或 far.items 引用的透明贴图（WebP 优先，避免 renderer 回退发 PNG 请求）
  const farPanoRaw = typeof sceneManifest.farPanorama === 'string'
    ? sceneManifest.farPanorama
    : sceneManifest.farPanorama?.src;
  if (farPanoRaw) {
    const fpUrls = resolveDictEntryUrls(base, farPanoRaw, 'far');
    if (fpUrls.length) {
      tasks.push(tryLoadImageCandidates(fpUrls, lruOpts).then((img) => {
        if (img) farImages.__farPanorama = img;
      }));
    }
  }
  if (sceneManifest.far && !Array.isArray(sceneManifest.far) && sceneManifest.far.src) {
    const farUrls = resolveDictEntryUrls(base, sceneManifest.far.src, 'far');
    if (farUrls.length) {
      tasks.push(tryLoadImageCandidates(farUrls, lruOpts).then((img) => {
        if (img) farImages.__bg = img;
      }));
    }
  }
  const farItems = extractLayerItems(sceneManifest.far);
  farItems.forEach((item, idx) => {
    if (!item) return;
    if (!item.src && item.asset && (item.asset in declaredProps || item.asset in declaredNpcs)) return;
    const key = item.asset || item.src || `__far_${idx}`;
    const urls = item.src
      ? buildUrlCandidates(base, item.src)
      : resolveDictEntryUrls(base, key, 'props');
    if (urls.length) {
      tasks.push(tryLoadImageCandidates(urls, lruOpts).then((img) => {
        if (img) farImages[key] = img;
      }));
    }
  });

  // 4. 预加载 layers 中未在字典声明但直接通过 asset / src 引用的贴图
  const layers = Array.isArray(sceneManifest.layers) ? sceneManifest.layers : [];
  for (const layer of layers) {
    const isNpcLayer = /npc|cast|char|person/i.test(layer?.id || '') || layer?.zOrder === 'on-road';
    const defaultDir = isNpcLayer ? 'npcs' : 'props';
    const targetDict = isNpcLayer ? npcs : props;
    for (const item of extractLayerItems(layer)) {
      if (!item) continue;
      if (item.src) {
        const urls = buildUrlCandidates(base, item.src);
        if (urls.length) {
          tasks.push(tryLoadImageCandidates(urls, lruOpts).then((img) => {
            if (img) {
              targetDict[item.asset || item.src] = img;
            }
          }));
        }
      } else if (item.asset && !(item.asset in declaredProps) && !(item.asset in declaredNpcs)) {
        const urls = resolveDictEntryUrls(base, item.asset, defaultDir);
        if (urls.length) {
          tasks.push(tryLoadImageCandidates(urls, lruOpts).then((img) => {
            if (img) targetDict[item.asset] = img;
          }));
        }
      }
    }
  }

  // 5. 预加载 foreground 整图或 foreground.items 引用的透明贴图
  if (sceneManifest.foreground && !Array.isArray(sceneManifest.foreground) && sceneManifest.foreground.src) {
    const fgUrls = resolveDictEntryUrls(base, sceneManifest.foreground.src, 'foreground');
    if (fgUrls.length) {
      tasks.push(tryLoadImageCandidates(fgUrls, lruOpts).then((img) => {
        if (img) fgImages.__bg = img;
      }));
    }
  }
  const fgItems = extractLayerItems(sceneManifest.foreground);
  fgItems.forEach((item, idx) => {
    if (!item) return;
    if (!item.src && item.asset && (item.asset in declaredProps || item.asset in declaredNpcs)) return;
    const key = item.asset || item.src || `__fg_${idx}`;
    const urls = item.src
      ? buildUrlCandidates(base, item.src)
      : resolveDictEntryUrls(base, key, 'foreground');
    if (urls.length) {
      tasks.push(tryLoadImageCandidates(urls, lruOpts).then((img) => {
        if (img) fgImages[key] = img;
      }));
    }
  });

  const [skyImage] = await Promise.all([skyTask, ...tasks]);

  // 6. 预加载 streetGrounding（wall / hedge），优先复用 props 缓存，避免 renderer 再按 PNG-first 发 404 请求
  const sgRaw = sceneManifest.streetGrounding;
  if (sgRaw && typeof sgRaw === 'object') {
    const sgTasks = [];
    for (const slot of ['wall', 'hedge']) {
      const slotEntry = sgRaw[slot];
      if (!slotEntry || slotEntry === false) continue;
      const slotSrc = typeof slotEntry === 'string' ? slotEntry.trim() : (typeof slotEntry.src === 'string' ? slotEntry.src.trim() : '');
      const slotAsset = typeof slotEntry === 'object' && typeof slotEntry.asset === 'string' ? slotEntry.asset.trim() : '';

      if (slotAsset && props[slotAsset]) {
        streetGroundingImages[slot] = props[slotAsset];
        continue;
      }
      if (slotSrc && props[slotSrc]) {
        streetGroundingImages[slot] = props[slotSrc];
        continue;
      }
      let urls = slotSrc ? resolveDictEntryUrls(base, slotSrc, '') : [];
      if (!urls.length && slotSrc && declaredProps[slotSrc]) {
        urls = resolveDictEntryUrls(base, declaredProps[slotSrc], 'props');
      } else if (!urls.length && slotAsset && declaredProps[slotAsset]) {
        urls = resolveDictEntryUrls(base, declaredProps[slotAsset], 'props');
      }
      if (urls.length) {
        sgTasks.push(tryLoadImageCandidates(urls).then((img) => {
          if (img) streetGroundingImages[slot] = img;
        }));
      }
    }
    if (sgTasks.length) {
      await Promise.all(sgTasks);
    }
  }

  const propCount = Object.keys(props).length;
  const npcCount = Object.keys(npcs).length;
  const hasMidAssets = propCount + npcCount > 0;
  const hasFarAssets = Object.keys(farImages).length > 0;
  const hasFgAssets = Object.keys(fgImages).length > 0;
  const hasSceneAssets = Boolean(skyImage || hasMidAssets || hasFarAssets || hasFgAssets);

  return {
    bg: skyImage,
    mid: null,
    chars: null,
    fg: null,
    sceneManifest,
    props,
    npcs,
    skyImage,
    farImages,
    fgImages,
    streetGroundingImages,
    hasSceneAssets,
    hasMidAssets,
    hasFarAssets,
    hasFgAssets,
  };
}

const HAMSTER_PROCESSED_BASE = './assets/hamster/processed';
const HAMSTER_SKINS_BASE = './assets/hamster/skins';
const HAMSTER_SKIN_ID_RE = /^[a-z0-9][a-z0-9_-]{0,63}$/i;

function buildImageUrlList(rawPath) {
  const normalized = normalizeAssetUrlPath(rawPath);
  return normalized ? expandWebpFirstCandidates(normalized) : [];
}

// 支持未来 rig.json 显式声明自定义图片路径（同样优先加载 .webp、失败回退 .png）
function resolveRigImageCandidates(skinBase, rig, keys, fallbackUrls) {
  if (rig && typeof rig === 'object') {
    const containers = [rig, rig.assets, rig.images, rig.parts];
    for (const container of containers) {
      if (!container || typeof container !== 'object') continue;
      for (const key of keys) {
        const entry = container[key];
        const raw = typeof entry === 'string' ? entry : entry?.src;
        if (typeof raw === 'string' && raw.trim()) {
          const urls = resolveDictEntryUrls(skinBase, raw.trim(), '');
          if (urls.length) return urls;
        }
      }
    }
  }
  return Array.isArray(fallbackUrls) ? fallbackUrls : (fallbackUrls ? [fallbackUrls] : []);
}

// 全局共用正圆银圈黑胎车轮与盛唐默认兜底资产候选列表（WebP 优先、PNG 回退）
const HAMSTER_SHARED_WHEEL_URLS = buildImageUrlList(`${HAMSTER_PROCESSED_BASE}/hamster-wheel.png`);
const HAMSTER_PROCESSED_URLS = {
  body: buildImageUrlList(`${HAMSTER_PROCESSED_BASE}/part-hamster-body.png`),
  frame: buildImageUrlList(`${HAMSTER_PROCESSED_BASE}/part-bike-frame.png`),
  chassis: buildImageUrlList(`${HAMSTER_PROCESSED_BASE}/hamster-chassis.png`),
  wheel: HAMSTER_SHARED_WHEEL_URLS,
  partWheel: buildImageUrlList(`${HAMSTER_PROCESSED_BASE}/part-wheel.png`),
  foot: buildImageUrlList(`${HAMSTER_PROCESSED_BASE}/hamster-foot.png`),
  partFoot: buildImageUrlList(`${HAMSTER_PROCESSED_BASE}/part-foot.png`),
  rig: `${HAMSTER_PROCESSED_BASE}/rig.json`,
  singleBody: buildImageUrlList(`${HAMSTER_PROCESSED_BASE}/hamster-bike.png`),
};

function normalizeHamsterSkinId(skinId) {
  if (typeof skinId !== 'string') return DEFAULT_HAMSTER_SKIN_ID;
  const trimmed = skinId.trim();
  if (!trimmed || !HAMSTER_SKIN_ID_RE.test(trimmed)) {
    return DEFAULT_HAMSTER_SKIN_ID;
  }
  return trimmed;
}

function buildSkinAssetUrls(skinBase) {
  return {
    body: buildImageUrlList(`${skinBase}/part-hamster-body.png`),
    frame: buildImageUrlList(`${skinBase}/part-bike-frame.png`),
    chassis: uniqueUrls([
      buildImageUrlList(`${skinBase}/hamster-chassis.png`),
      buildImageUrlList(`${skinBase}/chassis.png`),
    ]),
    wheel: HAMSTER_SHARED_WHEEL_URLS, // 车轮全历史皮肤全局共用（WebP 优先），确保零偏心旋转与缓存复用
    foot: buildImageUrlList(`${skinBase}/hamster-foot.png`),
    rig: `${skinBase}/rig.json`,
    singleBody: buildImageUrlList(`${skinBase}/hamster-bike.png`),
  };
}

function assembleHamsterArtBundle({
  requestedSkinId,
  resolvedSkinId,
  isFallback,
  body,
  rawFrame,
  chassis,
  rawWheel,
  partWheel,
  rawFoot,
  partFoot,
  head = null,
  heads = null,
  ear = null,
  hat = null,
  scarf = null,
  collarFront = null,
  handlebarFront = null,
  paw = null,
  rig,
  singleBody,
}) {
  const forceSplitMode = Boolean(rig?.mode === 'modular-live-v3' || rig?.chassisIncludesBody === false);
  // 优先匹配同体精拆模式（hamster-chassis + wheel + foot + rig.mode === 'modular-tang-v2' 或 chassisIncludesBody）
  const useChassisMode = !forceSplitMode && Boolean(
    chassis && rawWheel && rawFoot && (!rawFrame || rig?.mode === 'modular-tang-v2' || rig?.chassisIncludesBody === true),
  );
  const frame = useChassisMode ? chassis : rawFrame;
  const wheel = useChassisMode ? rawWheel : (partWheel || rawWheel);
  const foot = useChassisMode ? rawFoot : (partFoot || rawFoot);
  const effectiveBody = useChassisMode ? chassis : body;
  const effectiveRig = useChassisMode
    ? { ...(rig || {}), chassisIncludesBody: true }
    : rig;

  const isModularReady = Boolean(useChassisMode || (body && frame && wheel && foot));
  if (!isModularReady && !singleBody) {
    return null;
  }

  return {
    skinId: requestedSkinId,
    requestedSkinId,
    resolvedSkinId,
    isFallback: Boolean(isFallback),
    body: effectiveBody,
    frame,
    wheel,
    foot,
    head,
    heads,
    ear,
    hat,
    scarf,
    collarFront,
    handlebarFront,
    paw,
    rig: effectiveRig,
    chassisIncludesBody: useChassisMode,
    singleBody: singleBody || chassis,
    singleWheel: rawWheel,
    isModularReady,
  };
}

// 未单独落盘皮肤目录、直接回落盛唐默认皮肤的虚拟朝代皮肤集合（避免无意义 HTTP 404 探测）
const FALLBACK_ONLY_HAMSTER_SKINS = new Set(['sui-tang']);

async function loadDefaultProcessedHamsterArt(loadOpts) {
  // 第一阶段并发加载同体精拆核心 4 件套（WebP 优先，跳过 649KB singleBody 及不存在的旧版拆件）
  const [rig, defaultChassis, defaultWheel, defaultFoot] = await Promise.all([
    tryLoadJson(HAMSTER_PROCESSED_URLS.rig, loadOpts),
    tryLoadImageCandidates(HAMSTER_PROCESSED_URLS.chassis, loadOpts),
    tryLoadImageCandidates(HAMSTER_PROCESSED_URLS.wheel, loadOpts),
    tryLoadImageCandidates(HAMSTER_PROCESSED_URLS.foot, loadOpts),
  ]);

  let chassis = defaultChassis;
  let rawWheel = defaultWheel;
  let rawFoot = defaultFoot;

  // 若 rig.json 显式声明了自定义图片路径，则优先按 rig.json 路径（WebP 优先、PNG 回退）加载
  const customChassisUrls = resolveRigImageCandidates(HAMSTER_PROCESSED_BASE, rig, ['chassis', 'chassisSrc'], null);
  const customWheelUrls = resolveRigImageCandidates(HAMSTER_PROCESSED_BASE, rig, ['wheel', 'wheelSrc'], null);
  const customFootUrls = resolveRigImageCandidates(HAMSTER_PROCESSED_BASE, rig, ['foot', 'footSrc'], null);
  if (customChassisUrls.length || customWheelUrls.length || customFootUrls.length) {
    [chassis, rawWheel, rawFoot] = await Promise.all([
      customChassisUrls.length ? tryLoadImageCandidates(customChassisUrls, loadOpts) : Promise.resolve(chassis),
      customWheelUrls.length ? tryLoadImageCandidates(customWheelUrls, loadOpts) : Promise.resolve(rawWheel),
      customFootUrls.length ? tryLoadImageCandidates(customFootUrls, loadOpts) : Promise.resolve(rawFoot),
    ]);
  }

  const rigUsesChassis = Boolean(rig?.mode === 'modular-tang-v2' || rig?.chassisIncludesBody === true);
  const chassisReady = Boolean(chassis && rawWheel && rawFoot && rigUsesChassis);
  if (chassisReady) {
    return assembleHamsterArtBundle({
      requestedSkinId: DEFAULT_HAMSTER_SKIN_ID,
      resolvedSkinId: DEFAULT_HAMSTER_SKIN_ID,
      isFallback: false,
      body: null,
      rawFrame: null,
      chassis,
      rawWheel,
      partWheel: null,
      rawFoot,
      partFoot: null,
      rig,
      singleBody: null,
    });
  }

  // 仅在同体精拆模式未就绪时，回退加载旧拆件与单图兜底
  const [singleBody, body, rawFrame, partWheel, partFoot] = await Promise.all([
    tryLoadImageCandidates(HAMSTER_PROCESSED_URLS.singleBody, loadOpts),
    rigUsesChassis ? Promise.resolve(null) : tryLoadImageCandidates(HAMSTER_PROCESSED_URLS.body, loadOpts),
    rigUsesChassis ? Promise.resolve(null) : tryLoadImageCandidates(HAMSTER_PROCESSED_URLS.frame, loadOpts),
    rigUsesChassis ? Promise.resolve(null) : tryLoadImageCandidates(HAMSTER_PROCESSED_URLS.partWheel, loadOpts),
    rigUsesChassis ? Promise.resolve(null) : tryLoadImageCandidates(HAMSTER_PROCESSED_URLS.partFoot, loadOpts),
  ]);

  return assembleHamsterArtBundle({
    requestedSkinId: DEFAULT_HAMSTER_SKIN_ID,
    resolvedSkinId: DEFAULT_HAMSTER_SKIN_ID,
    isFallback: false,
    body,
    rawFrame,
    chassis,
    rawWheel,
    partWheel,
    rawFoot,
    partFoot,
    rig,
    singleBody,
  });
}

async function loadSkinSpecificHamsterArt(safeSkinId, loadOpts) {
  const skinMeta = getHamsterSkinMeta(safeSkinId);
  const isForceRefresh = Boolean(loadOpts?.bypassCache);
  if (
    safeSkinId === DEFAULT_HAMSTER_SKIN_ID
    || skinMeta.assetDir === HAMSTER_PROCESSED_BASE
    || (!isForceRefresh && FALLBACK_ONLY_HAMSTER_SKINS.has(safeSkinId))
  ) {
    const defaultArt = await loadDefaultProcessedHamsterArt(loadOpts);
    if (!defaultArt) return null;
    if (safeSkinId === DEFAULT_HAMSTER_SKIN_ID) return defaultArt;
    return {
      ...defaultArt,
      skinId: safeSkinId,
      requestedSkinId: safeSkinId,
      isFallback: true,
    };
  }

  const skinBase = skinMeta.assetDir || `${HAMSTER_SKINS_BASE}/${safeSkinId}`;
  const skinUrls = buildSkinAssetUrls(skinBase);

  // 先探测该皮肤的 rig.json，目录尚未生成或 404 时立即无缝回退盛唐默认皮肤，避免产生多余图片 404 请求
  const skinRig = await tryLoadJson(skinUrls.rig, loadOpts);
  if (!skinRig) {
    const fallbackArt = await loadDefaultProcessedHamsterArt(loadOpts);
    if (!fallbackArt) return null;
    return {
      ...fallbackArt,
      skinId: safeSkinId,
      requestedSkinId: safeSkinId,
      isFallback: true,
    };
  }

  const rigUsesChassis = Boolean(skinRig.mode === 'modular-tang-v2' || skinRig.chassisIncludesBody === true);
  const chassisUrls = resolveRigImageCandidates(skinBase, skinRig, ['chassis', 'chassisSrc'], skinUrls.chassis);
  const wheelUrls = resolveRigImageCandidates(skinBase, skinRig, ['wheel', 'wheelSrc'], HAMSTER_SHARED_WHEEL_URLS);
  const footUrls = resolveRigImageCandidates(skinBase, skinRig, ['foot', 'footSrc'], skinUrls.foot);

  if (rigUsesChassis) {
    // 同体精拆模式：精准仅加载 chassis + 共享车轮 + 鞋图（WebP 优先），跳过多余拆件探测
    const preferSkinFoot = skinRig.customFoot === true;
    const [chassis, rawWheel, footImg] = await Promise.all([
      tryLoadImageCandidates(chassisUrls, loadOpts),
      tryLoadImageCandidates(wheelUrls, loadOpts),
      preferSkinFoot
        ? tryLoadImageCandidates(footUrls, loadOpts).then((f) => f || tryLoadImageCandidates(HAMSTER_PROCESSED_URLS.foot, loadOpts))
        : tryLoadImageCandidates(HAMSTER_PROCESSED_URLS.foot, loadOpts),
    ]);

    const bundle = assembleHamsterArtBundle({
      requestedSkinId: safeSkinId,
      resolvedSkinId: safeSkinId,
      isFallback: false,
      body: null,
      rawFrame: null,
      chassis,
      rawWheel,
      partWheel: null,
      rawFoot: footImg,
      partFoot: null,
      rig: skinRig,
      singleBody: null,
    });

    if (bundle) return bundle;
  } else {
    const headUrls = resolveRigImageCandidates(skinBase, skinRig, ['head', 'headSrc'], null);
    const earUrls = resolveRigImageCandidates(skinBase, skinRig, ['ear', 'earSrc'], null);
    // 独立帽子部件（可选）：路径可指向共享目录（如 ../_master/ 或某时代目录），未声明则不加载
    const hatUrls = resolveRigImageCandidates(skinBase, skinRig, ['hat', 'hatSrc'], null);
    const scarfUrls = resolveRigImageCandidates(skinBase, skinRig, ['scarf', 'scarfSrc'], null);
    const collarFrontUrls = resolveRigImageCandidates(skinBase, skinRig, ['collarFront', 'collarFrontSrc'], null);
    const handlebarFrontUrls = resolveRigImageCandidates(skinBase, skinRig, ['handlebarFront', 'handlebarFrontSrc'], null);
    const pawUrls = resolveRigImageCandidates(skinBase, skinRig, ['paw', 'pawSrc'], null);
    const hasExplicitParts = Boolean(skinRig?.parts && typeof skinRig.parts === 'object');

    const [body, rawFrame, chassis, rawWheel, skinFoot, singleBody, head, ear, hat, scarf, collarFront, handlebarFront, paw] = await Promise.all([
      tryLoadImageCandidates(resolveRigImageCandidates(skinBase, skinRig, ['body', 'bodySrc'], skinUrls.body), loadOpts),
      tryLoadImageCandidates(resolveRigImageCandidates(skinBase, skinRig, ['frame', 'frameSrc'], skinUrls.frame), loadOpts),
      hasExplicitParts && skinRig.chassisIncludesBody === false
        ? Promise.resolve(null)
        : tryLoadImageCandidates(chassisUrls, loadOpts),
      tryLoadImageCandidates(wheelUrls, loadOpts),
      tryLoadImageCandidates(footUrls, loadOpts),
      hasExplicitParts && skinRig.chassisIncludesBody === false
        ? Promise.resolve(null)
        : tryLoadImageCandidates(resolveRigImageCandidates(skinBase, skinRig, ['singleBody', 'singleBodySrc'], skinUrls.singleBody), loadOpts),
      headUrls.length ? tryLoadImageCandidates(headUrls, loadOpts) : Promise.resolve(null),
      earUrls.length ? tryLoadImageCandidates(earUrls, loadOpts) : Promise.resolve(null),
      hatUrls.length ? tryLoadImageCandidates(hatUrls, loadOpts) : Promise.resolve(null),
      scarfUrls.length ? tryLoadImageCandidates(scarfUrls, loadOpts) : Promise.resolve(null),
      collarFrontUrls.length ? tryLoadImageCandidates(collarFrontUrls, loadOpts) : Promise.resolve(null),
      handlebarFrontUrls.length ? tryLoadImageCandidates(handlebarFrontUrls, loadOpts) : Promise.resolve(null),
      pawUrls.length ? tryLoadImageCandidates(pawUrls, loadOpts) : Promise.resolve(null),
    ]);

    // 若该皮肤目录暂未单独绘制鞋图，自动复用默认鞋图以保持踩踏完整
    const resolvedFoot = skinFoot || await tryLoadImageCandidates(HAMSTER_PROCESSED_URLS.foot, loadOpts);

    // 表情头组（可选）：rig.json 的 parts.heads = { happy: 'hamster-head-happy.png', sad: ..., ... }
    // 由同一张母头经 Style-Anchor edit 派生，运行时按站点盛衰情绪选头，保证是同一只仓鼠
    const headExprMap = skinRig?.parts?.heads;
    let heads = null;
    if (headExprMap && typeof headExprMap === 'object') {
      const entries = Object.entries(headExprMap).filter(([, v]) => typeof v === 'string' && v.trim());
      const loaded = await Promise.all(entries.map(async ([expr, rawPath]) => {
        const urls = resolveDictEntryUrls(skinBase, rawPath.trim(), '');
        const img = urls.length ? await tryLoadImageCandidates(urls, loadOpts) : null;
        return [expr, img];
      }));
      heads = Object.fromEntries(loaded.filter(([, img]) => Boolean(img)));
      if (!Object.keys(heads).length) heads = null;
    }

    const bundle = assembleHamsterArtBundle({
      requestedSkinId: safeSkinId,
      resolvedSkinId: safeSkinId,
      isFallback: false,
      body,
      rawFrame,
      chassis,
      rawWheel,
      partWheel: null,
      rawFoot: resolvedFoot,
      partFoot: null,
      head,
      heads,
      ear,
      hat,
      scarf,
      collarFront,
      handlebarFront,
      paw,
      rig: skinRig,
      singleBody,
    });

    if (bundle) return bundle;
  }

  // 皮肤目录不完整时无缝回退盛唐默认皮肤
  const fallbackArt = await loadDefaultProcessedHamsterArt(loadOpts);
  if (!fallbackArt) return null;
  return {
    ...fallbackArt,
    skinId: safeSkinId,
    requestedSkinId: safeSkinId,
    isFallback: true,
  };
}

// 同步读取已加载完成的皮肤缓存，供渲染器在切回已访问朝代时 0ms 秒切
export function getCachedHamsterArtSync(skinId) {
  const safeSkinId = normalizeHamsterSkinId(skinId);
  if (!hamsterArtResolvedCache.has(safeSkinId)) return undefined;
  return hamsterArtResolvedCache.get(safeSkinId);
}

// 清理仓鼠拆件与 rig.json 的内存缓存，便于开发期热调或强制刷新后即时重载
export function clearHamsterArtCache(skinId) {
  if (typeof skinId === 'string' && skinId.trim()) {
    const safeSkinId = normalizeHamsterSkinId(skinId);
    const skinMeta = getHamsterSkinMeta(safeSkinId);
    const skinBase = skinMeta.assetDir || `${HAMSTER_SKINS_BASE}/${safeSkinId}`;
    hamsterArtCache.delete(safeSkinId);
    hamsterArtResolvedCache.delete(safeSkinId);
    const prefix = `${skinBase}/`;
    for (const key of cache.keys()) {
      if (key.startsWith(prefix)) {
        cache.delete(key);
      }
    }
    return;
  }

  hamsterArtCache.clear();
  hamsterArtResolvedCache.clear();
  const processedPrefix = `${HAMSTER_PROCESSED_BASE}/`;
  const skinsPrefix = `${HAMSTER_SKINS_BASE}/`;
  for (const key of cache.keys()) {
    if (key.startsWith(processedPrefix) || key.startsWith(skinsPrefix)) {
      cache.delete(key);
    }
  }
}

export async function refreshCustomHamsterArt(skinIdOrOpts) {
  const targetSkinId = typeof skinIdOrOpts === 'string'
    ? skinIdOrOpts
    : skinIdOrOpts?.skinId;
  clearHamsterArtCache(targetSkinId);
  return loadCustomHamsterArt({ forceRefresh: true, skinId: targetSkinId });
}

export function loadCustomHamsterArt({ forceRefresh = false, skinId } = {}) {
  const safeSkinId = normalizeHamsterSkinId(skinId);
  if (forceRefresh) {
    clearHamsterArtCache(safeSkinId);
  }
  if (hamsterArtCache.has(safeSkinId)) {
    return hamsterArtCache.get(safeSkinId);
  }

  const loadOpts = forceRefresh
    ? { bypassCache: true, cacheBustToken: Date.now() }
    : undefined;

  const promise = loadSkinSpecificHamsterArt(safeSkinId, loadOpts)
    .then((art) => {
      hamsterArtResolvedCache.set(safeSkinId, art);
      return art;
    })
    .catch(() => {
      if (hamsterArtCache.get(safeSkinId) === promise) {
        hamsterArtCache.delete(safeSkinId);
      }
      return null;
    });

  hamsterArtCache.set(safeSkinId, promise);
  return promise;
}

// 静默预热下一站贴图至 LRU 缓存，消除 321 站连续巡游切站时的瞬时加载闪烁与卡顿
export function preloadStationArt(stationId) {
  if (!stationId || preloadingStations.has(stationId)) return;
  preloadingStations.add(stationId);
  const run = () => {
    loadStationCustomArt(stationId)
      .catch(() => null)
      .finally(() => {
        preloadingStations.delete(stationId);
      });
  };
  if (typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function') {
    window.requestIdleCallback(run, { timeout: 1200 });
  } else {
    setTimeout(run, 180);
  }
}
