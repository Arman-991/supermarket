const ONESIGNAL_API_URL = 'https://api.onesignal.com/notifications';
const APP_BASE_URL = 'https://snapmarkettt.netlify.app';

const ALLOWED_ORIGIN_PATTERNS = [
  /^https:\/\/snapmarkettt\.netlify\.app$/i,
  /^https:\/\/[a-z0-9-]+\.netlify\.app$/i,
  /^https:\/\/[a-z0-9-]+\.run\.app$/i,
  /^http:\/\/localhost(?::\d+)?$/i,
  /^http:\/\/127\.0\.0\.1(?::\d+)?$/i,
];

function buildResponseHeaders(event) {
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    Vary: 'Origin',
  };

  const reqHeaders = (event && event.headers) || {};
  const origin = String(reqHeaders.origin || reqHeaders.Origin || '').trim();
  if (
    origin &&
    ALLOWED_ORIGIN_PATTERNS.some((pattern) => pattern.test(origin))
  ) {
    headers['Access-Control-Allow-Origin'] = origin;
  }

  return headers;
}

const DEPT_TEMPLATES = {
  grocery: {
    ku: {
      title: '🛒 پێداویستییەکانت گەیشتن! — Suppermart',
      closing: 'عافیەتتان بێت و سوپاس بۆ کڕینەکەت!',
    },
    ar: {
      title: '🛒 وصلت مقاضي بيتك! — Suppermart',
      closing: 'بالعافية وشكراً لتسوقك معنا!',
    },
    en: {
      title: '🛒 Your Groceries Arrived! — Suppermart',
      closing: 'Fresh at your door — thank you for shopping with us!',
    },
  },
  'food-restaurants': {
    ku: {
      title: '🍽️ خواردنەکەت بە گەرمی گەیشت! — Suppermart',
      closing: 'نۆشی گیانتان بێت!',
    },
    ar: {
      title: '🍽️ وصل طلبك الساخن! — Suppermart',
      closing: 'بالعافية وصحتين!',
    },
    en: {
      title: '🍽️ Your Food Has Arrived! — Suppermart',
      closing: 'Enjoy your meal!',
    },
  },
  clothes: {
    ku: {
      title: '👕 جلوبەرگەکەت گەیشت! — Suppermart',
      closing: 'پیرۆزت بێت و بە خۆشی لەبەری بکەیت!',
    },
    ar: {
      title: '👕 وصلت ملابسك! — Suppermart',
      closing: 'ملبوس العافية وتتهنى بها!',
    },
    en: {
      title: '👕 Your Clothes Have Arrived! — Suppermart',
      closing: 'Wear it in style!',
    },
  },
  cosmetics: {
    ku: {
      title: '✨ بەرهەمە جوانکارییەکەت گەیشت! — Suppermart',
      closing: 'بە خۆشی بەکاریبهێنە و هەمیشە گەشاوە بیت!',
    },
    ar: {
      title: '✨ وصلت مستحضرات التجميل! — Suppermart',
      closing: 'تتهنى بها وبالتألق الدائم!',
    },
    en: {
      title: '✨ Your Beauty Order Arrived! — Suppermart',
      closing: 'Enjoy your glow!',
    },
  },
  home: {
    ku: {
      title: '🏠 کەلوپەلی ماڵەکەت گەیشت! — Suppermart',
      closing: 'ماڵتان ئاوەدان بێت و بە خۆشی بەکاریبهێنن!',
    },
    ar: {
      title: '🏠 وصلت مستلزمات منزلك! — Suppermart',
      closing: 'بيتكم عامر وتتهنون بها!',
    },
    en: {
      title: '🏠 Your Home Order Arrived! — Suppermart',
      closing: 'Enjoy your upgraded home!',
    },
  },
  electronics: {
    ku: {
      title: '📱 ئامێرە ئەلیکترۆنییەکەت گەیشت! — Suppermart',
      closing: 'پیرۆزت بێت و بە خۆشی بەکاریبهێنیت!',
    },
    ar: {
      title: '📱 وصل طلبك الإلكتروني! — Suppermart',
      closing: 'مبروك وتتهنى باستخدامه!',
    },
    en: {
      title: '📱 Your Tech Order Arrived! — Suppermart',
      closing: 'Enjoy your new gear!',
    },
  },
  mixed: {
    ku: {
      title: '🎉 داواکارییەکەت گەیشت! — Suppermart',
      closing: 'بە خۆشی بەکاریبهێنیت و سوپاس بۆ متمانەکەت!',
    },
    ar: {
      title: '🎉 وصل طلبك! — Suppermart',
      closing: 'تتهنى بها وشكراً لثقتك بنا!',
    },
    en: {
      title: '🎉 Your Order Has Arrived! — Suppermart',
      closing: 'Enjoy your purchase!',
    },
  },
};

function sanitizeId(raw) {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 128 || /[\r\n\t\s]/.test(trimmed)) {
    return '';
  }
  return trimmed;
}

export function cleanOneSignalApiKey(raw) {
  return String(raw || '')
    .trim()
    .replace(/^['"]+|['"]+$/g, '')
    .trim()
    .replace(/^(Key|Basic|Bearer)\s+/i, '')
    .replace(/[\r\n]+/g, '')
    .trim();
}

function extractOneSignalError(status, data) {
  if (!data || typeof data !== 'object') {
    return status >= 400 ? `OneSignal API returned HTTP ${status}` : null;
  }
  if (Array.isArray(data.errors) && data.errors.length > 0) {
    return data.errors
      .map((entry) =>
        typeof entry === 'string' ? entry : JSON.stringify(entry)
      )
      .join('; ');
  }
  if (data.errors && typeof data.errors === 'object') {
    return JSON.stringify(data.errors);
  }
  if (typeof data.error === 'string' && data.error.trim()) {
    return data.error.trim();
  }
  if (status >= 400) {
    return `OneSignal API returned HTTP ${status}`;
  }
  return null;
}

export function buildDeliveredNotificationCopy({
  orderId,
  departmentId,
  savings,
  lang,
}) {
  const safeLang = lang === 'ar' || lang === 'en' ? lang : 'ku';
  const safeDept = Object.prototype.hasOwnProperty.call(
    DEPT_TEMPLATES,
    departmentId
  )
    ? departmentId
    : 'mixed';
  const tpl = DEPT_TEMPLATES[safeDept][safeLang];
  const savingsNum = Number(savings || 0);
  const formattedSavings = Number.isFinite(savingsNum)
    ? Math.round(savingsNum).toLocaleString('en-US')
    : '0';

  if (safeLang === 'ar') {
    return {
      title: tpl.title,
      body:
        savingsNum > 0
          ? `تم توصيل طلبك #${orderId} بنجاح. وفّرت ${formattedSavings} د.ع 💚 ${tpl.closing}`
          : `تم توصيل طلبك #${orderId} بنجاح 💚 ${tpl.closing}`,
    };
  }

  if (safeLang === 'en') {
    return {
      title: tpl.title,
      body:
        savingsNum > 0
          ? `Order #${orderId} has been delivered! You saved ${formattedSavings} IQD 💚 ${tpl.closing}`
          : `Order #${orderId} has been delivered 💚 ${tpl.closing}`,
    };
  }

  return {
    title: tpl.title,
    body:
      savingsNum > 0
        ? `داواکاری #${orderId} بە سەلامەتی گەیشت. ${formattedSavings} دینارت پاشەکەوت کرد 💚 ${tpl.closing}`
        : `داواکاری #${orderId} بە سەلامەتی گەیشت 💚 ${tpl.closing}`,
  };
}

export function buildPickupNotificationCopy({
  orderId,
  driverName,
  estimatedDeliveryMinutes,
  lang,
  brandName,
}) {
  const safeLang = lang === 'ar' || lang === 'en' ? lang : 'ku';
  const safeDriver =
    typeof driverName === 'string' && driverName.trim()
      ? driverName.trim().slice(0, 60)
      : 'Suppermart Driver';
  const minsNum = Number(estimatedDeliveryMinutes || 25);
  const safeMins =
    Number.isFinite(minsNum) && minsNum >= 1 ? Math.round(minsNum) : 25;
  const safeBrand =
    typeof brandName === 'string' && brandName.trim()
      ? brandName.trim().slice(0, 60)
      : 'Suppermart';
  const orderTag = orderId ? ` #${orderId}` : '';

  if (safeLang === 'ar') {
    return {
      title: `🛵 السائق في الطريق إليك${orderTag} — ${safeBrand}`,
      body: `استلم السائق ${safeDriver} طلبك! الوصول المتوقع خلال ~${safeMins} دقيقة.`,
    };
  }

  if (safeLang === 'en') {
    return {
      title: `🛵 Driver On the Way${orderTag} — ${safeBrand}`,
      body: `Your driver ${safeDriver} picked up your order! Estimated arrival in ~${safeMins} mins.`,
    };
  }

  return {
    title: `🛵 شۆفێرەکەت لە ڕێگادایە${orderTag} — ${safeBrand}`,
    body: `شۆفێرەکەت ${safeDriver} داواکارییەکەتی هەڵگرت! کاتی گەیشتن نزیکەی ~${safeMins} خولەکە.`,
  };
}

export function buildWarehouseReadyNotificationCopy({
  orderId,
  itemCount,
  packerName,
  lang,
  brandName,
}) {
  const safeLang = lang === 'ar' || lang === 'en' ? lang : 'ku';
  const safeBrand =
    typeof brandName === 'string' && brandName.trim()
      ? brandName.trim().slice(0, 60)
      : 'Suppermart';
  const cleanOrderId = orderId ? `#${orderId}` : 'Order';
  const safeItems = Number.isFinite(Number(itemCount)) && Number(itemCount) > 0
    ? Math.round(Number(itemCount))
    : 0;
  const safePacker =
    typeof packerName === 'string' && packerName.trim()
      ? packerName.trim().slice(0, 40)
      : '';

  if (safeLang === 'ar') {
    return {
      title: `📦 الطلب ${cleanOrderId} جاهز للاستلام! — ${safeBrand}`,
      body: safeItems > 0
        ? `تم تجهيز ${safeItems} منتج${safePacker ? ` بواسطة ${safePacker}` : ''}. يرجى الاستلام من المخزن الآن.`
        : `الطلب ${cleanOrderId} مجهّز وجاهز للاستلام من المخزن الآن.`,
    };
  }

  if (safeLang === 'en') {
    return {
      title: `📦 Order ${cleanOrderId} is packed and ready for pickup! — ${safeBrand}`,
      body: safeItems > 0
        ? `${safeItems} item(s) packed${safePacker ? ` by ${safePacker}` : ''}. Head to warehouse dispatch now.`
        : `Order ${cleanOrderId} is packed and ready for pickup!`,
    };
  }

  return {
    title: `📦 داواکاری ${cleanOrderId} ئامادەیە بۆ هەڵگرتن! — ${safeBrand}`,
    body: safeItems > 0
      ? `${safeItems} بەرهەم ئامادەکران${safePacker ? ` لەلایەن ${safePacker}` : ''}. تکایە ئێستا لە کۆگا وەری بگرە.`
      : `داواکاری ${cleanOrderId} کۆکرایەوە و ئامادەیە بۆ هەڵگرتن!`,
  };
}

export async function handler(event) {
  const headers = buildResponseHeaders(event);
  const method = String((event && event.httpMethod) || '').toUpperCase();

  if (method === 'OPTIONS') {
    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({ ok: true }),
    };
  }

  if (method !== 'POST') {
    return {
      statusCode: 405,
      headers,
      body: JSON.stringify({
        ok: false,
        error: 'Method Not Allowed. Use POST.',
      }),
    };
  }

  let body;
  try {
    body = JSON.parse((event && event.body) || '{}');
  } catch {
    return {
      statusCode: 400,
      headers,
      body: JSON.stringify({
        ok: false,
        error: 'Invalid JSON request body.',
      }),
    };
  }

  const userId = sanitizeId(body.userId);
  const subscriptionId = sanitizeId(body.subscriptionId);
  const isWarehouseReadyEvent = body.eventType === 'warehouse_ready';
  const driverUserIds = Array.isArray(body.driverUserIds)
    ? body.driverUserIds.map((id) => sanitizeId(id)).filter(Boolean).slice(0, 20)
    : [];

  if (!subscriptionId && !userId && (!isWarehouseReadyEvent || driverUserIds.length === 0)) {
    return {
      statusCode: 400,
      headers,
      body: JSON.stringify({
        ok: false,
        error: 'A valid subscriptionId, userId, or driverUserIds list is required.',
      }),
    };
  }

  const orderId =
    typeof body.orderId === 'string' && body.orderId.trim()
      ? body.orderId.trim().slice(0, 40)
      : '';
  const departmentId =
    typeof body.departmentId === 'string' &&
    Object.prototype.hasOwnProperty.call(DEPT_TEMPLATES, body.departmentId)
      ? body.departmentId
      : 'mixed';
  const lang =
    body.lang === 'ku' || body.lang === 'ar' || body.lang === 'en'
      ? body.lang
      : 'ku';
  const savingsNum = Number(body.savings || 0);
  const savings =
    Number.isFinite(savingsNum) && savingsNum >= 0
      ? Math.round(savingsNum)
      : 0;

  const appId = (
    process.env.VITE_ONESIGNAL_APP_ID ||
    process.env.ONESIGNAL_APP_ID ||
    '808d45e0-d4ca-4f4f-833a-de863fedc127'
  )
    .trim()
    .replace(/^['"]+|['"]+$/g, '');

  const rawKey = cleanOneSignalApiKey(
    process.env.ONESIGNAL_REST_API_KEY || process.env.ONESIGNAL_API_KEY || ''
  );

  if (!rawKey) {
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({
        ok: false,
        error: 'Missing ONESIGNAL_REST_API_KEY in Netlify environment variables',
      }),
    };
  }

  const isPickupEvent = body.eventType === 'pickup';
  const { title, body: messageBody } = isWarehouseReadyEvent
    ? buildWarehouseReadyNotificationCopy({
        orderId,
        itemCount: body.itemCount,
        packerName: body.packerName,
        lang,
        brandName: body.brandName,
      })
    : isPickupEvent
      ? buildPickupNotificationCopy({
          orderId,
          driverName: body.driverName,
          estimatedDeliveryMinutes: body.estimatedDeliveryMinutes,
          lang,
          brandName: body.brandName,
        })
      : buildDeliveredNotificationCopy({
          orderId,
          departmentId,
          savings,
          lang,
        });

  const reqHeaders = (event && event.headers) || {};
  const requestOrigin = String(reqHeaders.origin || reqHeaders.Origin || '').trim();
  const safeBaseUrl =
    requestOrigin &&
    /^https:\/\//i.test(requestOrigin) &&
    ALLOWED_ORIGIN_PATTERNS.some((pattern) => pattern.test(requestOrigin))
      ? requestOrigin
      : APP_BASE_URL;

  const targetUrl = isWarehouseReadyEvent
    ? `${safeBaseUrl}/driver`
    : isPickupEvent
      ? `${safeBaseUrl}/?tab=orders&tracking=${encodeURIComponent(orderId)}`
      : `${safeBaseUrl}/?tab=orders&delivered=${encodeURIComponent(orderId)}`;

  const payload = {
    app_id: appId,
    target_channel: 'push',
    ...(subscriptionId
      ? { include_subscription_ids: [String(subscriptionId)] }
      : isWarehouseReadyEvent && driverUserIds.length > 0
        ? { include_aliases: { external_id: driverUserIds } }
        : {
            include_aliases: { external_id: [String(userId)] },
          }),
    headings: { en: title },
    contents: { en: messageBody },
    url: targetUrl,
    chrome_web_icon: `${safeBaseUrl}/icon-192.png`,
    chrome_web_badge: `${safeBaseUrl}/badge-96.png`,
  };

  try {
    const response = await fetch(ONESIGNAL_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        Accept: 'application/json',
        Authorization: `Key ${rawKey}`,
      },
      body: JSON.stringify(payload),
    });

    const rawText = await response.text();
    let data = {};
    try {
      data = rawText ? JSON.parse(rawText) : {};
    } catch {
      data = { rawText: rawText.slice(0, 300) };
    }

    const osError = extractOneSignalError(response.status, data);
    if (!response.ok || osError) {
      return {
        statusCode: !response.ok ? response.status : 422,
        headers,
        body: JSON.stringify({
          ok: false,
          httpStatus: response.status,
          error: osError || `OneSignal API returned HTTP ${response.status}`,
          onesignal: data,
        }),
      };
    }

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({
        ok: true,
        httpStatus: response.status,
        id: data.id || '',
        targetingMode: subscriptionId ? 'subscription_id' : 'external_id',
        onesignal: data,
      }),
    };
  } catch (err) {
    const detail =
      err instanceof Error ? err.message : 'Unable to reach OneSignal API';
    return {
      statusCode: 502,
      headers,
      body: JSON.stringify({
        ok: false,
        httpStatus: 502,
        error: `Failed to connect to OneSignal notifications API: ${detail}`,
      }),
    };
  }
}
