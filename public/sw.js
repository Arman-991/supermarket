const SHELL_CACHE = 'suppermart-shell-v10';
const IMAGE_CACHE = 'suppermart-images-v6';
const MAX_CACHED_IMAGES = 120;

const CORE_SHELL_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/logo-icon.png',
  '/logo-text.png',
  '/icon-192.png',
  '/icon-512.png',
  '/icon-512-maskable.png',
  '/apple-touch-icon.png',
];

const ACTIVE_CACHES = [SHELL_CACHE, IMAGE_CACHE];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(CORE_SHELL_ASSETS))
      .catch(() => undefined)
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => !ACTIVE_CACHES.includes(key))
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

async function trimImageCache(cache) {
  try {
    const keys = await cache.keys();
    if (keys.length <= MAX_CACHED_IMAGES) return;
    const overflow = keys.length - MAX_CACHED_IMAGES;
    for (let i = 0; i < overflow; i += 1) {
      await cache.delete(keys[i]);
    }
  } catch {
    // Best-effort storage cap cleanup
  }
}

function isImageRequest(request, url) {
  if (request.destination === 'image') return true;
  return /\.(png|jpe?g|webp|gif|avif)$/i.test(url.pathname);
}

function isShellAssetRequest(request, url) {
  if (url.origin !== self.location.origin) return false;
  if (request.mode === 'navigate') return true;
  if (
    request.destination === 'script' ||
    request.destination === 'style' ||
    request.destination === 'font' ||
    request.destination === 'manifest'
  ) {
    return true;
  }
  return (
    url.pathname === '/' ||
    url.pathname === '/index.html' ||
    url.pathname === '/manifest.json' ||
    /\.(js|mjs|css|woff2?)$/i.test(url.pathname)
  );
}

async function handleCacheFirstImage(request) {
  const cache = await caches.open(IMAGE_CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;

  try {
    const networkResponse = await fetch(request);
    if (
      networkResponse &&
      (networkResponse.ok || networkResponse.type === 'opaque')
    ) {
      await cache.put(request, networkResponse.clone()).catch(() => undefined);
      void trimImageCache(cache);
    }
    return networkResponse;
  } catch {
    const fallback = await cache.match(request);
    if (fallback) return fallback;
    return new Response('', { status: 504, statusText: 'Image Offline' });
  }
}

async function handleNetworkFirstNavigation(request) {
  const cache = await caches.open(SHELL_CACHE);
  try {
    const networkResponse = await fetch(request);
    if (
      networkResponse &&
      networkResponse.ok &&
      networkResponse.type === 'basic'
    ) {
      void cache.put(request, networkResponse.clone()).catch(() => undefined);
    }
    return networkResponse;
  } catch {
    const cached =
      (await cache.match(request)) ||
      (await cache.match('/index.html')) ||
      (await cache.match('/'));
    if (cached) return cached;
    return new Response('Offline', {
      status: 503,
      statusText: 'Offline',
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }
}

async function handleStaleWhileRevalidateShell(request) {
  if (request.mode === 'navigate') {
    return handleNetworkFirstNavigation(request);
  }
  const cache = await caches.open(SHELL_CACHE);
  const cached = await cache.match(request);

  const networkPromise = fetch(request)
    .then((networkResponse) => {
      if (
        networkResponse &&
        networkResponse.ok &&
        networkResponse.type === 'basic'
      ) {
        void cache.put(request, networkResponse.clone()).catch(() => undefined);
      }
      return networkResponse;
    })
    .catch(() => null);

  if (cached) {
    return cached;
  }

  const networkResponse = await networkPromise;
  if (networkResponse) {
    return networkResponse;
  }

  return new Response('Offline', {
    status: 503,
    statusText: 'Offline',
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  if (
    request.destination === 'video' ||
    request.destination === 'audio' ||
    request.headers.has('range') ||
    /\.(mp4|webm|mov|m4v)$/i.test(url.pathname)
  ) {
    return;
  }

  if (
    url.origin === self.location.origin &&
    (url.pathname.startsWith('/api/') ||
      url.pathname.startsWith('/.netlify/functions/') ||
      url.pathname.startsWith('/.well-known/') ||
      url.pathname.startsWith('/node_modules/') ||
      url.pathname.startsWith('/src/') ||
      url.pathname.startsWith('/@') ||
      url.pathname === '/sw.js')
  ) {
    return;
  }

  if (url.origin === self.location.origin && url.pathname === '/manifest.json') {
    event.respondWith(
      fetch(request)
        .then(async (resp) => {
          if (resp && resp.ok) {
            const cache = await caches.open(SHELL_CACHE);
            await cache.put(request, resp.clone()).catch(() => undefined);
          }
          return resp;
        })
        .catch(async () => {
          const cache = await caches.open(SHELL_CACHE);
          const cached = await cache.match(request);
          return (
            cached ||
            new Response('{}', {
              status: 503,
              headers: { 'Content-Type': 'application/manifest+json' },
            })
          );
        })
    );
    return;
  }

  if (isImageRequest(request, url)) {
    event.respondWith(handleCacheFirstImage(request));
    return;
  }

  if (isShellAssetRequest(request, url)) {
    event.respondWith(handleStaleWhileRevalidateShell(request));
  }
});
