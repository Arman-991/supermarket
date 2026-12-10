const SHELL_CACHE = 'snap-shell-v8';
const IMAGE_CACHE = 'snap-images-v4';
const MAX_CACHED_IMAGES = 120;

const CORE_SHELL_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/icon-192.png',
  '/icon-512.png',
  '/icon-512-maskable.png',
  '/apple-touch-icon.png',
  '/badge-96.png',
  '/assets/splash-poster.webp',
  '/assets/snap-logo.webp',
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

  // Never intercept video/audio range streaming, API, Netlify functions, well-known assetlinks, OneSignal SW scope, or root SW scripts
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
      url.pathname.startsWith('/push/onesignal/') ||
      url.pathname.startsWith('/node_modules/') ||
      url.pathname.startsWith('/src/') ||
      url.pathname.startsWith('/@') ||
      url.pathname === '/OneSignalSDKWorker.js' ||
      url.pathname === '/sw.js')
  ) {
    return;
  }

  // Keep manifest.json fresh on network (with offline cache fallback) so WebAPK icon/manifest updates propagate immediately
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
          return cached || new Response('{}', { status: 503, headers: { 'Content-Type': 'application/manifest+json' } });
        })
    );
    return;
  }

  // Fast photo caching (CacheFirst, strict 120-image cap)
  if (isImageRequest(request, url)) {
    event.respondWith(handleCacheFirstImage(request));
    return;
  }

  // App shell & JS/CSS bundles (StaleWhileRevalidate)
  if (isShellAssetRequest(request, url)) {
    event.respondWith(handleStaleWhileRevalidateShell(request));
  }
});

const DEPT_TEMPLATES = {
  grocery: {
    ku: {
      title: '🛒 پێداویستییەکانت گەیشتن! — snap market',
      closing: 'عافیەتتان بێت و سوپاس بۆ کڕینەکەت!',
    },
    ar: {
      title: '🛒 وصلت مقاضي بيتك! — snap market',
      closing: 'بالعافية وشكراً لتسوقك معنا!',
    },
    en: {
      title: '🛒 Your Groceries Arrived! — snap market',
      closing: 'Fresh at your door — thank you for shopping with us!',
    },
  },
  'food-restaurants': {
    ku: {
      title: '🍽️ خواردنەکەت بە گەرمی گەیشت! — snap market',
      closing: 'نۆشی گیانتان بێت!',
    },
    ar: {
      title: '🍽️ وصل طلبك الساخن! — snap market',
      closing: 'بالعافية وصحتين!',
    },
    en: {
      title: '🍽️ Your Food Has Arrived! — snap market',
      closing: 'Enjoy your meal!',
    },
  },
  clothes: {
    ku: {
      title: '👕 جلوبەرگەکەت گەیشت! — snap market',
      closing: 'پیرۆزت بێت و بە خۆشی لەبەری بکەیت!',
    },
    ar: {
      title: '👕 وصلت ملابسك! — snap market',
      closing: 'ملبوس العافية وتتهنى بها!',
    },
    en: {
      title: '👕 Your Clothes Have Arrived! — snap market',
      closing: 'Wear it in style!',
    },
  },
  cosmetics: {
    ku: {
      title: '✨ بەرهەمە جوانکارییەکەت گەیشت! — snap market',
      closing: 'بە خۆشی بەکاریبهێنە و هەمیشە گەشاوە بیت!',
    },
    ar: {
      title: '✨ وصلت مستحضرات التجميل! — snap market',
      closing: 'تتهنى بها وبالتألق الدائم!',
    },
    en: {
      title: '✨ Your Beauty Order Arrived! — snap market',
      closing: 'Enjoy your glow!',
    },
  },
  home: {
    ku: {
      title: '🏠 کەلوپەلی ماڵەکەت گەیشت! — snap market',
      closing: 'ماڵتان ئاوەدان بێت و بە خۆشی بەکاریبهێنن!',
    },
    ar: {
      title: '🏠 وصلت مستلزمات منزلك! — snap market',
      closing: 'بيتكم عامر وتتهنون بها!',
    },
    en: {
      title: '🏠 Your Home Order Arrived! — snap market',
      closing: 'Enjoy your upgraded home!',
    },
  },
  electronics: {
    ku: {
      title: '📱 ئامێرە ئەلیکترۆنییەکەت گەیشت! — snap market',
      closing: 'پیرۆزت بێت و بە خۆشی بەکاریبهێنیت!',
    },
    ar: {
      title: '📱 وصل طلبك الإلكتروني! — snap market',
      closing: 'مبروك وتتهنى باستخدامه!',
    },
    en: {
      title: '📱 Your Tech Order Arrived! — snap market',
      closing: 'Enjoy your new gear!',
    },
  },
  mixed: {
    ku: {
      title: '🎉 داواکارییەکەت گەیشت! — snap market',
      closing: 'بە خۆشی بەکاریبهێنیت و سوپاس بۆ متمانەکەت!',
    },
    ar: {
      title: '🎉 وصل طلبك! — snap market',
      closing: 'تتهنى بها وشكراً لثقتك بنا!',
    },
    en: {
      title: '🎉 Your Order Has Arrived! — snap market',
      closing: 'Enjoy your purchase!',
    },
  },
};

function buildDeliveredMessage(data = {}) {
  const lang = ['ku', 'ar', 'en'].includes(data.lang) ? data.lang : 'ku';
  const deptKey = DEPT_TEMPLATES[data.departmentId] ? data.departmentId : 'mixed';
  const tpl = DEPT_TEMPLATES[deptKey][lang];
  const orderId = data.orderId || '';
  const savingsNum = Number(data.savings || 0);
  const savings = Number.isFinite(savingsNum) ? savingsNum.toLocaleString() : '0';

  if (lang === 'ar') {
    return {
      title: tpl.title,
      body:
        savingsNum > 0
          ? `تم توصيل طلبك #${orderId} بنجاح. وفّرت ${savings} د.ع 💚 ${tpl.closing}`
          : `تم توصيل طلبك #${orderId} بنجاح 💚 ${tpl.closing}`,
      dir: 'rtl',
      lang: 'ar',
      actionLabel: 'عرض الطلب',
    };
  }

  if (lang === 'en') {
    return {
      title: tpl.title,
      body:
        savingsNum > 0
          ? `Order #${orderId} has been delivered! You saved ${savings} IQD 💚 ${tpl.closing}`
          : `Order #${orderId} has been delivered 💚 ${tpl.closing}`,
      dir: 'ltr',
      lang: 'en',
      actionLabel: 'View Order',
    };
  }

  // Default: Kurdish Sorani (ckb)
  return {
    title: tpl.title,
    body:
      savingsNum > 0
        ? `داواکاری #${orderId} بە سەلامەتی گەیشت. ${savings} دینارت پاشەکەوت کرد 💚 ${tpl.closing}`
        : `داواکاری #${orderId} بە سەلامەتی گەیشت 💚 ${tpl.closing}`,
    dir: 'rtl',
    lang: 'ckb',
    actionLabel: 'بینینی داواکاری',
  };
}

function normalizePushPayload(raw) {
  if (!raw || typeof raw !== 'object') return {};
  // Support both direct payloads and FCM `data` / `notification` wrappers
  const nestedData =
    raw.data && typeof raw.data === 'object' ? raw.data : {};
  const nestedNotification =
    raw.notification && typeof raw.notification === 'object'
      ? raw.notification
      : {};

  return {
    orderId: nestedData.orderId || raw.orderId || '',
    departmentId: nestedData.departmentId || raw.departmentId || '',
    savings: nestedData.savings ?? raw.savings ?? 0,
    lang: nestedData.lang || raw.lang || 'ku',
    title: raw.title || nestedNotification.title || nestedData.title || '',
    body: raw.body || nestedNotification.body || nestedData.body || '',
    url: nestedData.url || raw.url || '',
    tag: nestedData.tag || raw.tag || '',
    dir: raw.dir || '',
  };
}

async function showDeliveredNotification(rawPayload = {}) {
  const payload = normalizePushPayload(rawPayload);
  const hasDepartmentOrOrder = Boolean(payload.departmentId || payload.orderId);
  const isCustomPush = Boolean(
    (payload.title || payload.body) && !hasDepartmentOrOrder
  );
  const msg = buildDeliveredMessage(payload);

  const title = isCustomPush
    ? payload.title || 'Snap Market'
    : payload.title || msg.title || 'Snap Market';
  const body = isCustomPush
    ? payload.body || 'Your items have arrived!'
    : payload.body || msg.body || 'Your items have arrived!';

  const targetUrl =
    payload.url ||
    (payload.orderId
      ? `/?tab=orders&delivered=${encodeURIComponent(payload.orderId)}`
      : '/?tab=orders');

  const opts = {
    body,
    icon: '/icon-192.png',
    badge: '/badge-96.png',
    tag:
      payload.tag ||
      (payload.orderId ? `order-delivered-${payload.orderId}` : 'order-update'),
    renotify: true,
    dir: isCustomPush ? payload.dir || 'auto' : msg.dir,
    lang: isCustomPush ? payload.lang || 'ckb' : msg.lang,
    silent: false,
    requireInteraction: true,
    vibrate: [250, 100, 250],
    data: {
      url: targetUrl,
      orderId: payload.orderId || '',
      departmentId: payload.departmentId || '',
      snapLocal: true,
    },
    ...(isCustomPush
      ? {}
      : { actions: [{ action: 'view', title: msg.actionLabel }] }),
  };

  await self.registration.showNotification(title, opts);
}

// When loaded via /OneSignalSDKWorker.js, OneSignalSDK.sw.js owns incoming Web Push events.
// Only attach our fallback push listener if OneSignal SW did not load.
if (!self.__ONESIGNAL_SW_LOADED__) {
  self.addEventListener('push', (event) => {
    event.waitUntil(
      (async () => {
        let data = {
          title: 'Snap Market',
          body: 'Your items have arrived!',
          url: '/',
        };
        if (event.data) {
          try {
            const parsed = event.data.json();
            if (parsed && typeof parsed === 'object') {
              data = parsed;
            }
          } catch {
            const text = event.data.text();
            data = {
              title: 'Snap Market',
              body: text || 'Your items have arrived!',
              url: '/',
            };
          }
        }
        await showDeliveredNotification(data);
      })()
    );
  });
}

self.addEventListener('message', (event) => {
  if (!event.data) return;
  if (
    event.data.type === 'ORDER_DELIVERED' ||
    event.data.type === 'SHOW_NOTIFICATION'
  ) {
    event.waitUntil(showDeliveredNotification(event.data.payload || {}));
  }
});

self.addEventListener('notificationclick', (event) => {
  const data = (event.notification && event.notification.data) || {};
  // Let OneSignal handle clicks on OneSignal-originated pushes when OneSignal SW is active
  if (self.__ONESIGNAL_SW_LOADED__ && !data.snapLocal) {
    return;
  }

  event.notification.close();
  const targetUrl = data.url || '/';

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((windowClients) => {
        const existing = windowClients.find((w) =>
          w.url.startsWith(self.location.origin)
        );
        if (existing) {
          existing.postMessage({ type: 'OPEN_ORDER_DELIVERED', url: targetUrl });
          return existing.focus();
        }
        return self.clients.openWindow(targetUrl);
      })
  );
});
