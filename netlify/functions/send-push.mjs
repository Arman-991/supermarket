import * as webpushModule from 'web-push';

const webpush = webpushModule.default ?? webpushModule;

const JSON_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
};

function isPrivateOrLoopbackHost(hostname) {
  const lower = hostname.toLowerCase();
  if (
    lower === 'localhost' ||
    lower === '::1' ||
    lower === '[::1]' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal')
  ) {
    return true;
  }

  // Block IPv4 loopback, private, link-local, and metadata ranges
  const ipv4Match = lower.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const [a, b] = [Number(ipv4Match[1]), Number(ipv4Match[2])];
    if (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168)
    ) {
      return true;
    }
  }

  return false;
}

function validateSubscription(raw) {
  if (!raw || typeof raw !== 'object') {
    return { valid: false, error: 'Missing push subscription object.' };
  }

  if (typeof raw.endpoint !== 'string' || raw.endpoint.length > 1000) {
    return { valid: false, error: 'Invalid push subscription endpoint.' };
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(raw.endpoint);
  } catch {
    return { valid: false, error: 'Malformed push subscription endpoint URL.' };
  }

  if (parsedUrl.protocol !== 'https:' || isPrivateOrLoopbackHost(parsedUrl.hostname)) {
    return {
      valid: false,
      error: 'Push subscription endpoint must be a public HTTPS URL.',
    };
  }

  const p256dh = typeof raw.keys?.p256dh === 'string' ? raw.keys.p256dh.trim() : '';
  const auth = typeof raw.keys?.auth === 'string' ? raw.keys.auth.trim() : '';
  if (!p256dh || p256dh.length > 256 || !auth || auth.length > 128) {
    return { valid: false, error: 'Push subscription keys (p256dh, auth) are required.' };
  }

  return {
    valid: true,
    subscription: {
      endpoint: parsedUrl.toString(),
      expirationTime:
        typeof raw.expirationTime === 'number' && Number.isFinite(raw.expirationTime)
          ? raw.expirationTime
          : null,
      keys: { p256dh, auth },
    },
  };
}

export async function handler(event) {
  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      headers: JSON_HEADERS,
      body: JSON.stringify({ ok: false, error: 'Method Not Allowed. Use POST.' }),
    };
  }

  let body;
  try {
    body = JSON.parse(event.body || '{}');
  } catch {
    return {
      statusCode: 400,
      headers: JSON_HEADERS,
      body: JSON.stringify({ ok: false, error: 'Invalid JSON request body.' }),
    };
  }

  const subCheck = validateSubscription(body.subscription);
  if (!subCheck.valid) {
    return {
      statusCode: 400,
      headers: JSON_HEADERS,
      body: JSON.stringify({ ok: false, error: subCheck.error }),
    };
  }

  const title =
    typeof body.title === 'string' && body.title.trim()
      ? body.title.trim().slice(0, 200)
      : 'Supermarket';
  const messageBody =
    typeof body.body === 'string' && body.body.trim()
      ? body.body.trim().slice(0, 500)
      : 'Your items have arrived!';

  const safeUrl =
    typeof body.url === 'string' && body.url.startsWith('/') && !body.url.startsWith('//')
      ? body.url.slice(0, 240)
      : '/';

  const payload = {
    title,
    body: messageBody,
    url: safeUrl,
    ...(typeof body.departmentId === 'string'
      ? { departmentId: body.departmentId.slice(0, 40) }
      : {}),
    ...(typeof body.orderId === 'string'
      ? { orderId: body.orderId.slice(0, 40) }
      : {}),
    ...(typeof body.savings === 'number' && Number.isFinite(body.savings)
      ? { savings: Math.max(0, Math.round(body.savings)) }
      : {}),
    ...(body.lang === 'ku' || body.lang === 'ar' || body.lang === 'en'
      ? { lang: body.lang }
      : {}),
  };

  const vapidSubject =
    (process.env.VAPID_SUBJECT || '').trim() || 'mailto:admin@supermarket.app';
  const vapidPublicKey = (process.env.VAPID_PUBLIC_KEY || '').trim();
  const vapidPrivateKey = (process.env.VAPID_PRIVATE_KEY || '').trim();

  if (!vapidPublicKey || !vapidPrivateKey) {
    return {
      statusCode: 500,
      headers: JSON_HEADERS,
      body: JSON.stringify({
        ok: false,
        error:
          'VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY environment variables are not configured on Netlify.',
      }),
    };
  }

  try {
    webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);
    await webpush.sendNotification(
      subCheck.subscription,
      JSON.stringify(payload)
    );

    return {
      statusCode: 200,
      headers: JSON_HEADERS,
      body: JSON.stringify({ ok: true }),
    };
  } catch (err) {
    const statusCode =
      typeof err?.statusCode === 'number' && err.statusCode >= 400 && err.statusCode < 600
        ? err.statusCode
        : 502;
    const message =
      err instanceof Error ? err.message : 'Failed to deliver Web Push notification.';

    return {
      statusCode,
      headers: JSON_HEADERS,
      body: JSON.stringify({
        ok: false,
        error: message,
      }),
    };
  }
}
