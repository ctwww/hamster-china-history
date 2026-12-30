// 本地持久化存档（兼容浏览器、PWA、Capacitor WebView，并提供学籍存档码导出/导入以防纯网页跨端丢失）
const STORAGE_KEY = 'hamster_china_history_v1';
const SAVE_CODE_PREFIX = 'HS1_';

const DEFAULT_DATA = {
  schemaVersion: 2,
  playerName: '阿仓的小伙伴',
  visitedStations: [],
  readHotspots: {},
  earnedBadges: {},
  stamps: [],
  settings: {
    bgmEnabled: true,
    sfxEnabled: true,
    bgmVolume: 0.65,
    tourSpeed: 1,
    quality: 'high',
  },
};

export function loadProgress() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_DATA);
    const parsed = JSON.parse(raw);
    return {
      ...structuredClone(DEFAULT_DATA),
      ...parsed,
      settings: {
        ...DEFAULT_DATA.settings,
        ...(parsed.settings || {}),
      },
    };
  } catch {
    return structuredClone(DEFAULT_DATA);
  }
}

export function saveProgress(data) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // 隐私模式或存储满时静默忽略，不影响体验
  }
}

// 向现代浏览器申请持久化存储保护，降低磁盘空间紧张时被自动清理的风险
export function requestPersistentStorage() {
  try {
    if (navigator?.storage?.persist) {
      navigator.storage.persist().catch(() => {});
    }
  } catch {
    // 静默兜底
  }
}

// 将当前存档编码为紧凑可读的学籍存档码（供纯网页版跨设备/换浏览器一键备份与恢复）
export function exportSaveCode(progress) {
  const compact = {
    v: 2,
    n: String(progress?.playerName || '阿仓的小伙伴').slice(0, 20),
    s: Array.isArray(progress?.visitedStations) ? progress.visitedStations : [],
    e: Array.isArray(progress?.visitedEvents) ? progress.visitedEvents : [],
    b: progress?.earnedBadges && typeof progress.earnedBadges === 'object' ? progress.earnedBadges : {},
    d: Array.isArray(progress?.discoveredItems) ? progress.discoveredItems : [],
  };
  const json = JSON.stringify(compact);
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  const b64 = btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  return SAVE_CODE_PREFIX + b64;
}

export function decodeSaveCode(rawInput) {
  const txt = String(rawInput || '').trim();
  if (!txt) throw new Error('请输入学籍存档码或粘贴存档 JSON');
  let obj = null;
  if (txt.startsWith('{')) {
    obj = JSON.parse(txt);
  } else {
    const body = txt.startsWith(SAVE_CODE_PREFIX) ? txt.slice(SAVE_CODE_PREFIX.length) : txt;
    const b64 = body.replace(/-/g, '+').replace(/_/g, '/');
    const pad = b64.length % 4 === 0 ? '' : '='.repeat(4 - (b64.length % 4));
    const bin = atob(b64 + pad);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    obj = JSON.parse(new TextDecoder().decode(bytes));
  }
  if (!obj || typeof obj !== 'object') throw new Error('存档格式无法识别');

  // 兼容紧凑存档码与完整导出 JSON
  const isCompact = ('v' in obj) && ('b' in obj || 's' in obj);
  const normalized = isCompact
    ? {
        schemaVersion: 2,
        playerName: typeof obj.n === 'string' && obj.n.trim() ? obj.n.trim().slice(0, 20) : '阿仓的小伙伴',
        visitedStations: Array.isArray(obj.s) ? obj.s : [],
        visitedEvents: Array.isArray(obj.e) ? obj.e : [],
        earnedBadges: obj.b && typeof obj.b === 'object' ? obj.b : {},
        discoveredItems: Array.isArray(obj.d) ? obj.d : [],
        stamps: obj.b && typeof obj.b === 'object' ? Object.keys(obj.b) : [],
      }
    : obj;
  return normalized;
}
