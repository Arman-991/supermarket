const CACHE_NAME = 'supermarket-pwa-v1';
const CORE_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/pwa-192x192.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(CORE_ASSETS))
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
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/.well-known/') ||
    url.pathname === '/sw.js'
  ) {
    return;
  }

  event.respondWith(
    fetch(request)
      .then((networkResponse) => {
        if (
          networkResponse &&
          networkResponse.ok &&
          networkResponse.type === 'basic'
        ) {
          const responseClone = networkResponse.clone();
          void caches
            .open(CACHE_NAME)
            .then((cache) => cache.put(request, responseClone))
            .catch(() => undefined);
        }
        return networkResponse;
      })
      .catch(async () => {
        const cached = await caches.match(request);
        if (cached) return cached;

        if (request.mode === 'navigate') {
          const offlineShell =
            (await caches.match('/index.html')) || (await caches.match('/'));
          if (offlineShell) return offlineShell;
        }

        return new Response('Offline', {
          status: 503,
          statusText: 'Offline',
          headers: { 'Content-Type': 'text/plain; charset=utf-8' },
        });
      })
  );
});

const DEPT_TEMPLATES = {
  grocery: {
    ku: { title: '🛒 پێداویستییەکانت گەیشتن! — snap market', closing: 'عافیەتتان بێت و سوپاس بۆ کڕینەکەت!' },
    ar: { title: '🛒 وصلت مقاضي بيتك! — snap market', closing: 'بالعافية وشكراً لتسوقك معنا!' },
    en: { title: '🛒 Your Groceries Arrived! — snap market', closing: 'Fresh at your door — thank you for shopping with us!' }
  },
  'food-restaurants': {
    ku: { title: '🍽️ خواردنەکەت بە گەرمی گەیشت! — snap market', closing: 'نۆشی گیانتان بێت!' },
    ar: { title: '🍽️ وصل طلبك الساخن! — snap market', closing: 'بالعافية وصحتين!' },
    en: { title: '🍽️ Your Food Has Arrived! — snap market', closing: 'Enjoy your meal!' }
  },
  clothes: {
    ku: { title: '👕 جلوبەرگەکەت گەیشت! — snap market', closing: 'پیرۆزت بێت و بە خۆشی لەبەری بکەیت!' },
    ar: { title: '👕 وصلت ملابسك! — snap market', closing: 'ملبوس العافية وتتهنى بها!' },
    en: { title: '👕 Your Clothes Have Arrived! — snap market', closing: 'Wear it in style!' }
  },
  cosmetics: {
    ku: { title: '✨ بەرهەمە جوانکارییەکەت گەیشت! — snap market', closing: 'بە خۆشی بەکاریبهێنە و هەمیشە گەشاوە بیت!' },
    ar: { title: '✨ وصلت مستحضرات التجميل! — snap market', closing: 'تتهنى بها وبالتألق الدائم!' },
    en: { title: '✨ Your Beauty Order Arrived! — snap market', closing: 'Enjoy your glow!' }
  },
  home: {
    ku: { title: '🏠 کەلوپەلی ماڵەکەت گەیشت! — snap market', closing: 'ماڵتان ئاوەدان بێت و بە خۆشی بەکاریبهێنن!' },
    ar: { title: '🏠 وصلت مستلزمات منزلك! — snap market', closing: 'بيتكم عامر وتتهنون بها!' },
    en: { title: '🏠 Your Home Order Arrived! — snap market', closing: 'Enjoy your upgraded home!' }
  },
  electronics: {
    ku: { title: '📱 ئامێرە ئەلیکترۆنییەکەت گەیشت! — snap market', closing: 'پیرۆزت بێت و بە خۆشی بەکاریبهێنیت!' },
    ar: { title: '📱 وصل طلبك الإلكتروني! — snap market', closing: 'مبروك وتتهنى باستخدامه!' },
    en: { title: '📱 Your Tech Order Arrived! — snap market', closing: 'Enjoy your new gear!' }
  },
  mixed: {
    ku: { title: '🎉 داواکارییەکەت گەیشت! — snap market', closing: 'بە خۆشی بەکاریبهێنیت و سوپاس بۆ متمانەکەت!' },
    ar: { title: '🎉 وصل طلبك! — snap market', closing: 'تتهنى بها وشكراً لثقتك بنا!' },
    en: { title: '🎉 Your Order Has Arrived! — snap market', closing: 'Enjoy your purchase!' }
  }
};

function buildDeliveredMessage(data = {}) {
  const lang = ['ku', 'ar', 'en'].includes(data.lang) ? data.lang : 'ku';
  const deptKey = DEPT_TEMPLATES[data.departmentId] ? data.departmentId : 'mixed';
  const tpl = DEPT_TEMPLATES[deptKey][lang];
  const orderId = data.orderId || '';
  const savingsNum = Number(data.savings || 0);
  const savings = savingsNum.toLocaleString();

  if (lang === 'ar') {
    return {
      title: tpl.title,
      body: savingsNum > 0
        ? `تم توصيل طلبك #${orderId} بنجاح. وفّرت ${savings} د.ع 💚 ${tpl.closing}`
        : `تم توصيل طلبك #${orderId} بنجاح 💚 ${tpl.closing}`,
      dir: 'rtl',
      lang: 'ar',
      actionLabel: 'عرض الطلب'
    };
  }

  if (lang === 'en') {
    return {
      title: tpl.title,
      body: savingsNum > 0
        ? `Order #${orderId} has been delivered! You saved ${savings} IQD 💚 ${tpl.closing}`
        : `Order #${orderId} has been delivered 💚 ${tpl.closing}`,
      dir: 'ltr',
      lang: 'en',
      actionLabel: 'View Order'
    };
  }

  // Default: Kurdish Sorani (ckb)
  return {
    title: tpl.title,
    body: savingsNum > 0
      ? `داواکاری #${orderId} بە سەلامەتی گەیشت. ${savings} دینارت پاشەکەوت کرد 💚 ${tpl.closing}`
      : `داواکاری #${orderId} بە سەلامەتی گەیشت 💚 ${tpl.closing}`,
    dir: 'rtl',
    lang: 'ckb',
    actionLabel: 'بینینی داواکاری'
  };
}

async function showDeliveredNotification(payload = {}) {
  const isCustomPush = Boolean(payload.title && payload.body && !payload.departmentId && !payload.orderId);
  const msg = buildDeliveredMessage(payload);
  const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  const isFocused = wins.some((w) => w.visibilityState === 'visible' && w.focused);

  const title = payload.title || msg.title;
  const opts = {
    body: payload.body || msg.body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: payload.tag || ('order-delivered-' + (payload.orderId || Date.now())),
    renotify: true,
    dir: isCustomPush ? (payload.dir || 'auto') : msg.dir,
    lang: isCustomPush ? (payload.lang || 'ckb') : msg.lang,
    silent: false,
    requireInteraction: !isFocused,
    vibrate: [200, 100, 200, 100, 300],
    data: {
      url: payload.url || (payload.orderId ? '/?tab=orders&delivered=' + payload.orderId : '/')
    },
    ...(isCustomPush ? {} : { actions: [{ action: 'view', title: msg.actionLabel }] })
  };

  await self.registration.showNotification(title, opts);
}

self.addEventListener('push', (event) => {
  event.waitUntil((async () => {
    let data = {};
    if (event.data) {
      try {
        data = event.data.json();
      } catch (_) {
        data = { title: 'Supermarket', body: event.data.text(), url: '/' };
      }
    }
    await showDeliveredNotification(data);
  })());
});

self.addEventListener('message', (event) => {
  if (!event.data) return;
  if (event.data.type === 'ORDER_DELIVERED' || event.data.type === 'SHOW_NOTIFICATION') {
    event.waitUntil(showDeliveredNotification(event.data.payload || {}));
  }
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      const existing = windowClients.find((w) => w.url.startsWith(self.location.origin));
      if (existing) {
        if (targetUrl.includes('orders')) {
          existing.postMessage({ type: 'OPEN_ORDER_DELIVERED', url: targetUrl });
        }
        return existing.focus();
      }
      return self.clients.openWindow(targetUrl);
    })
  );
});
