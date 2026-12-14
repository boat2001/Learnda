const CACHE_NAME = 'learnda-pwa-v12';
const APP_SHELL = [
  '/',
  '/manifest.webmanifest',
  '/pwa-192.png',
  '/pwa-512.png',
  '/learnda-logo.webp',
];

const HASHED_ASSET = /\/assets\/[^/]+-[A-Za-z0-9_-]{8,}\.(js|css|woff2?|ttf)$/;
const STATIC_IMAGE = /\.(jpg|jpeg|png|webp|gif|svg|ico)$/i;

async function cacheLearningShell() {
  const cache = await caches.open(CACHE_NAME);
  const response = await fetch('/offline-assets.json', { cache: 'no-cache' });
  if (!response.ok) throw new Error('Offline app files are unavailable');
  const manifest = await response.json();
  if (!Array.isArray(manifest.assets) || !manifest.assets.length) throw new Error('Offline app file list is unavailable');
  // Sequential downloads keep memory and radio use modest on entry-level phones.
  for (const item of manifest.assets) {
    if (!/^\/(?:assets\/[A-Za-z0-9_.-]+|lesson-images\/[A-Za-z0-9_./-]+\.svg)$/.test(item.url) || item.url.includes('..')) continue;
    if (!(await cache.match(item.url))) await cache.add(item.url);
  }
  await cache.put('/__offline-learning-ready', new Response('ready'));
}

self.addEventListener('message', (event) => {
  if (event.data?.type !== 'CACHE_LEARNING_SHELL') return;
  event.waitUntil(cacheLearningShell().then(() => event.ports[0]?.postMessage({ ok: true })).catch(() => event.ports[0]?.postMessage({ ok: false })));
});

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await cache.addAll(APP_SHELL);
      // The first page loads before this worker controls it. Save its entry
      // scripts and styles too, so an offline reload can actually start React.
      const shell = await cache.match('/');
      const html = await shell.text();
      const assets = [...html.matchAll(/(?:src|href)=["']([^"']+)["']/g)]
        .map((match) => new URL(match[1], self.location.origin))
        .filter((url) => url.origin === self.location.origin && HASHED_ASSET.test(url.pathname));
      await Promise.all(assets.map((url) => cache.add(url.href).catch(() => undefined)));
      if (await caches.match('/__offline-learning-ready')) await cacheLearningShell();
    }),
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key.startsWith('learnda-pwa-') && key !== CACHE_NAME).map((key) => caches.delete(key))),
      )
      .catch(() => undefined),
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const origin = self.location.origin;
  const reqUrl = new URL(event.request.url);

  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request).catch(() =>
        caches.match('/').then((cached) => cached || new Response('Offline', { status: 503 })),
      ),
    );
    return;
  }

  if (reqUrl.origin !== origin) return;
  const path = reqUrl.pathname;

  // Never answer an API request with the cached SPA document.
  if (path.startsWith('/api/')) {
    event.respondWith(fetch(event.request));
    return;
  }

  if (HASHED_ASSET.test(path)) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(event.request);
        if (cached) return cached;
        const response = await fetch(event.request);
        if (response.ok) cache.put(event.request, response.clone());
        return response;
      }),
    );
    return;
  }

  if (STATIC_IMAGE.test(path)) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(event.request);
        if (cached) {
          return cached;
        }
        const response = await fetch(event.request).catch(() => null);
        if (response?.ok) cache.put(event.request, response.clone());
        return response || new Response('', { status: 404 });
      }),
    );
    return;
  }

  event.respondWith(
    fetch(event.request).catch(() =>
      caches.match(event.request).then((cached) => cached || new Response('Offline', { status: 503 })),
    ),
  );
});
