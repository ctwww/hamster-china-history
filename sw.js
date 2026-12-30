// 离线缓存与流量优化 Service Worker（适配国内公网云服务器 + PWA 离线运行）
// 策略：
//   1. 导航页（/、index.html）与 sw.js / manifest.webmanifest：Network-First（网络优先，发版即时生效，离线回退缓存）
//   2. ./assets/** 静态美术与配置资源：Cache-First（缓存优先，命中直接 0 流量返回，大幅节省云服务器月流量包）
// 发版更新资产时，只需递增下方 CACHE_NAME 版本号即可自动淘汰旧缓存。
const CACHE_NAME = 'hamster-china-history-v3';
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  const pathname = url.pathname;
  const isAsset = pathname.includes('/assets/');
  const isShellDoc = event.request.mode === 'navigate'
    || pathname === '/'
    || pathname.endsWith('/index.html')
    || pathname.endsWith('/sw.js')
    || pathname.endsWith('/manifest.webmanifest');

  // ./assets/** 走 Cache-First：已拉取的 WebP / JSON / 音频直接走本地缓存，避免重复消耗月流量包
  if (isAsset && !isShellDoc) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(event.request);
        if (cached) return cached;
        const res = await fetch(event.request);
        if (res && res.status === 200) {
          cache.put(event.request, res.clone());
        }
        return res;
      })
    );
    return;
  }

  // 页面壳与配置文件走 Network-First：确保发版及时生效，离线时回落缓存
  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res && res.status === 200) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return res;
      })
      .catch(() => caches.match(event.request))
  );
});
