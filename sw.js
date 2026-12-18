// При каждом следующем обновлении на GitHub Pages увеличивайте номер версии (v8 -> v9 и т. д.)
const CACHE_NAME = 'uchet-smen-v9';

// Основные файлы оболочки приложения, без которых интерфейс не запустится офлайн
const CORE_ASSETS = [
  './index.html',
  './manifest.webmanifest'
];

// Вспомогательные файлы (иконки) — кэшируем по возможности, не роняя установку при отсутствии
const OPTIONAL_ASSETS = [
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(CORE_ASSETS);

    await Promise.allSettled(
      OPTIONAL_ASSETS.map(async (url) => {
        const res = await fetch(url);
        if (res && res.ok) {
          await cache.put(url, res);
        }
      })
    );

    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter((key) => key.startsWith('uchet-smen-') && key !== CACHE_NAME)
        .map((key) => caches.delete(key))
    );
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  // Внешние ресурсы (например, CDN с xlsx или облака) не перехватываем кэшем оболочки
  if (url.origin !== self.location.origin) return;

  // Для навигации и HTML используем стратегию «сначала сеть, при офлайне — кэш»
  if (request.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('/index.html')) {
    event.respondWith((async () => {
      try {
        const networkResponse = await fetch(request);
        if (networkResponse && networkResponse.ok) {
          const cache = await caches.open(CACHE_NAME);
          cache.put('./index.html', networkResponse.clone());
        }
        return networkResponse;
      } catch (err) {
        const cachedIndex = await caches.match('./index.html');
        return cachedIndex || caches.match('./') || Response.error();
      }
    })());
    return;
  }

  // Для остальных локальных файлов (манифест, иконки) — «сначала кэш, затем сеть»
  event.respondWith((async () => {
    const cached = await caches.match(request);
    if (cached) return cached;

    try {
      const response = await fetch(request);
      if (response && response.ok) {
        const cache = await caches.open(CACHE_NAME);
        cache.put(request, response.clone());
      }
      return response;
    } catch (err) {
      return Response.error();
    }
  })());
});