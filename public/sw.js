self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(clients.claim()));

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
  const msg = buildDeliveredMessage(payload);
  const wins = await clients.matchAll({ type: 'window', includeUncontrolled: true });
  const isFocused = wins.some((w) => w.visibilityState === 'visible' && w.focused);

  const opts = {
    body: payload.body || msg.body,
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    tag: 'order-delivered-' + (payload.orderId || Date.now()),
    renotify: true,
    dir: msg.dir,
    lang: msg.lang,
    silent: false,
    requireInteraction: !isFocused,
    vibrate: [200, 100, 200, 100, 300],
    data: {
      url: payload.url || '/?tab=orders&delivered=' + (payload.orderId || '')
    },
    actions: [{ action: 'view', title: msg.actionLabel }]
  };

  await self.registration.showNotification(payload.title || msg.title, opts);
}

self.addEventListener('push', (e) => {
  e.waitUntil((async () => {
    let data = {};
    if (e.data) {
      try { data = e.data.json(); } catch (_) { data = { body: e.data.text() }; }
    }
    await showDeliveredNotification(data);
  })());
});

self.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'ORDER_DELIVERED') {
    e.waitUntil(showDeliveredNotification(e.data.payload));
  }
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const targetUrl = (e.notification.data && e.notification.data.url) || '/?tab=orders';

  e.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((ws) => {
      const existing = ws.find((w) => w.url.startsWith(self.location.origin));
      if (existing) {
        existing.postMessage({ type: 'OPEN_ORDER_DELIVERED', url: targetUrl });
        return existing.focus();
      }
      return clients.openWindow(targetUrl);
    })
  );
});
