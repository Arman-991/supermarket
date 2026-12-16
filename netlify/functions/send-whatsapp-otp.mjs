/**
 * Netlify Function v2: /.netlify/functions/send-whatsapp-otp
 *
 * Sends a 4-digit Suppermart verification code via UltraMsg WhatsApp API when
 * ULTRAMSG_INSTANCE and ULTRAMSG_TOKEN are configured. Always returns HTTP 200
 * JSON (never 500) with `{ sentViaApi: true }` or `{ sentViaApi: false, debugError, fallbackLink }`.
 */

const CORS_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const E164_IRAQI_PHONE_RE = /^\+9647[0-9]{9}$/;
const FOUR_DIGIT_CODE_RE = /^[0-9]{4}$/;
const SAFE_ULTRAMSG_INSTANCE_RE = /^[a-zA-Z0-9_-]{3,40}$/;

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: CORS_HEADERS,
  });
}

function normalizeToIraqiE164(raw) {
  const digits = String(raw || '').replace(/[^\d]/g, '');
  if (/^9647[0-9]{9}$/.test(digits)) {
    return `+${digits}`;
  }
  if (/^009647[0-9]{9}$/.test(digits)) {
    return `+${digits.slice(2)}`;
  }
  if (/^07[0-9]{9}$/.test(digits)) {
    return `+964${digits.slice(1)}`;
  }
  if (/^7[0-9]{9}$/.test(digits)) {
    return `+964${digits}`;
  }
  return '';
}

function buildFallbackLink(code, cleanPhone, language) {
  const storeDigits =
    String(process.env.STORE_WHATSAPP_PHONE || '9647507442404').replace(/\D/g, '') ||
    '9647507442404';
  let text;
  if (language === 'ku') {
    text = `سڵاو Suppermart، کۆدی پشتڕاستکردنەوەی واتسئاپم: ${code} (${cleanPhone})`;
  } else if (language === 'ar') {
    text = `مرحباً Suppermart، رمز التحقق الخاص بي على واتساب هو: ${code} (${cleanPhone})`;
  } else {
    text = `Hello Suppermart, my WhatsApp verification code is: ${code} (${cleanPhone})`;
  }
  return `https://wa.me/${storeDigits}?text=${encodeURIComponent(text)}`;
}

export default async (req) => {
  const method = (req?.method || 'POST').toUpperCase();

  if (method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  if (method !== 'POST') {
    return jsonResponse(
      { ok: false, sentViaApi: false, debugError: 'Method not allowed' },
      200
    );
  }

  let body = {};
  try {
    body = await req.json();
  } catch {
    return jsonResponse(
      { ok: false, sentViaApi: false, debugError: 'Invalid JSON request body' },
      200
    );
  }

  const cleanPhone = normalizeToIraqiE164(body?.to ?? body?.phone ?? '');
  const code =
    typeof body?.code === 'string'
      ? body.code.trim()
      : String(body?.code ?? '').trim();
  const language =
    body?.language === 'ku' || body?.language === 'ar' || body?.language === 'en'
      ? body.language
      : 'ku';

  if (!E164_IRAQI_PHONE_RE.test(cleanPhone)) {
    return jsonResponse(
      {
        ok: false,
        sentViaApi: false,
        debugError: 'Valid Iraqi phone (+9647XXXXXXXXX) is required.',
      },
      200
    );
  }

  if (!FOUR_DIGIT_CODE_RE.test(code)) {
    return jsonResponse(
      {
        ok: false,
        sentViaApi: false,
        debugError: 'A 4-digit numeric verification code is required.',
      },
      200
    );
  }

  const fallbackLink = buildFallbackLink(code, cleanPhone, language);
  const instance = (process.env.ULTRAMSG_INSTANCE || '').trim();
  const token = (process.env.ULTRAMSG_TOKEN || '').trim();

  if (!instance || !token) {
    return jsonResponse({
      ok: true,
      sentViaApi: false,
      debugError: 'ULTRAMSG_INSTANCE or ULTRAMSG_TOKEN is not configured on this server.',
      fallbackLink,
    });
  }

  if (!SAFE_ULTRAMSG_INSTANCE_RE.test(instance)) {
    return jsonResponse({
      ok: true,
      sentViaApi: false,
      debugError: 'Invalid ULTRAMSG_INSTANCE format.',
      fallbackLink,
    });
  }

  try {
    const endpoint = `https://api.ultramsg.com/${encodeURIComponent(instance)}/messages/chat`;
    const params = new URLSearchParams({
      token,
      to: cleanPhone,
      body: `Suppermart code: ${code}`,
      priority: '0',
    });

    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: params.toString(),
    });

    const rawText = await resp.text();
    let data = {};
    try {
      data = rawText ? JSON.parse(rawText) : {};
    } catch {
      data = { raw: rawText.slice(0, 240) };
    }

    if (
      resp.ok &&
      (data?.sent === 'true' || data?.sent === true || Boolean(data?.id))
    ) {
      return jsonResponse({
        ok: true,
        sentViaApi: true,
      });
    }

    const debugError =
      (typeof data?.error === 'string' && data.error) ||
      (typeof data?.message === 'string' && data.message) ||
      JSON.stringify(data);

    return jsonResponse({
      ok: true,
      sentViaApi: false,
      debugError,
      fallbackLink,
    });
  } catch (err) {
    const debugError =
      err instanceof Error ? err.message : 'Unable to reach UltraMsg API';
    return jsonResponse({
      ok: true,
      sentViaApi: false,
      debugError,
      fallbackLink,
    });
  }
};
