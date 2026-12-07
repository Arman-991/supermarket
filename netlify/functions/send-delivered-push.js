const JSON_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
};

const ONESIGNAL_API_URL = 'https://api.onesignal.com/notifications';
const APP_BASE_URL = 'https://snapmarkettt.netlify.app';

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

export async function handler(event) {
  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      headers: JSON_HEADERS,
      body: JSON.stringify({
        ok: false,
        error: 'Method Not Allowed. Use POST.',
      }),
    };
  }

  let body;
  try {
    body = JSON.parse(event.body || '{}');
  } catch {
    return {
      statusCode: 400,
      headers: JSON_HEADERS,
      body: JSON.stringify({
        ok: false,
        error: 'Invalid JSON request body.',
      }),
    };
  }

  const userId =
    typeof body.userId === 'string' ? body.userId.trim() : '';
  if (!userId || userId.length > 128 || /[\r\n\t\s]/.test(userId)) {
    return {
      statusCode: 400,
      headers: JSON_HEADERS,
      body: JSON.stringify({
        ok: false,
        error: 'A valid userId is required.',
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
    ''
  ).trim();
  const restApiKey = (process.env.ONESIGNAL_REST_API_KEY || '').trim();

  if (!appId || !restApiKey) {
    return {
      statusCode: 500,
      headers: JSON_HEADERS,
      body: JSON.stringify({
        ok: false,
        error:
          'OneSignal credentials (VITE_ONESIGNAL_APP_ID / ONESIGNAL_REST_API_KEY) are not configured on Netlify.',
      }),
    };
  }

  const { title, body: messageBody } = buildDeliveredNotificationCopy({
    orderId,
    departmentId,
    savings,
    lang,
  });

  const targetUrl = `${APP_BASE_URL}/?tab=orders&delivered=${encodeURIComponent(orderId)}`;

  try {
    const response = await fetch(ONESIGNAL_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        Authorization: `Key ${restApiKey}`,
      },
      body: JSON.stringify({
        app_id: appId,
        include_aliases: {
          external_id: [String(userId)],
        },
        target_channel: 'push',
        headings: { en: title },
        contents: { en: messageBody },
        url: targetUrl,
        chrome_web_icon: `${APP_BASE_URL}/icon-192.png`,
        chrome_web_badge: `${APP_BASE_URL}/badge-96.png`,
      }),
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      const apiError =
        Array.isArray(data.errors) && data.errors.length > 0
          ? String(data.errors[0])
          : `OneSignal API returned HTTP ${response.status}`;
      return {
        statusCode: response.status >= 400 && response.status < 500 ? 400 : 502,
        headers: JSON_HEADERS,
        body: JSON.stringify({
          ok: false,
          error: apiError,
        }),
      };
    }

    return {
      statusCode: 200,
      headers: JSON_HEADERS,
      body: JSON.stringify({
        ok: true,
        id: data.id || '',
      }),
    };
  } catch {
    return {
      statusCode: 502,
      headers: JSON_HEADERS,
      body: JSON.stringify({
        ok: false,
        error: 'Failed to connect to OneSignal notifications API.',
      }),
    };
  }
}
