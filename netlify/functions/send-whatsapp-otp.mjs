/**
 * Netlify Function: /.netlify/functions/send-whatsapp-otp
 *
 * Sends a 4-digit Suppermart verification OTP via WhatsApp Cloud API or UltraMsg
 * when server-side credentials are configured. Otherwise returns HTTP 200 with
 * `{ sentViaApi: false, fallbackLink }` cleanly so the app never fails with HTTP 500.
 */

const CORS_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const E164_IRAQI_PHONE_RE = /^\+9647[0-9]{9}$/;
const FOUR_DIGIT_CODE_RE = /^[0-9]{4}$/;
const SAFE_PHONE_ID_RE = /^[0-9]{5,30}$/;
const SAFE_ULTRAMSG_INSTANCE_RE = /^[a-zA-Z0-9_-]{3,40}$/;

function buildFallbackLink(code, phoneE164, language) {
  const storeDigits = String(process.env.STORE_WHATSAPP_PHONE || '9647507442404').replace(
    /\D/g,
    ''
  );
  const targetDigits = storeDigits || '9647507442404';
  let text;
  if (language === 'ku') {
    text = `سڵاو Suppermart، کۆدی پشتڕاستکردنەوەی واتسئاپم: ${code} (${phoneE164})`;
  } else if (language === 'ar') {
    text = `مرحباً Suppermart، رمز التحقق الخاص بي على واتساب هو: ${code} (${phoneE164})`;
  } else {
    text = `Hello Suppermart, my WhatsApp verification code is: ${code} (${phoneE164})`;
  }
  return `https://wa.me/${targetDigits}?text=${encodeURIComponent(text)}`;
}

async function sendViaWhatsAppCloud(phoneE164, messageText, token, phoneId) {
  const toDigits = phoneE164.replace(/\D/g, '');
  const endpoint = `https://graph.facebook.com/v20.0/${encodeURIComponent(phoneId)}/messages`;
  const resp = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to: toDigits,
      type: 'text',
      text: {
        preview_url: false,
        body: messageText,
      },
    }),
  });
  return resp.ok;
}

async function sendViaUltraMsg(phoneE164, messageText, instanceId, token) {
  const endpoint = `https://api.ultramsg.com/${encodeURIComponent(instanceId)}/messages/chat`;
  const params = new URLSearchParams({
    token,
    to: phoneE164,
    body: messageText,
  });
  const resp = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: params.toString(),
  });
  if (!resp.ok) return false;
  try {
    const data = await resp.json();
    return Boolean(data && (data.sent === 'true' || data.sent === true || data.id));
  } catch {
    return true;
  }
}

export async function handler(event) {
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers: CORS_HEADERS, body: '' };
  }

  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      headers: CORS_HEADERS,
      body: JSON.stringify({ ok: false, error: 'Method not allowed' }),
    };
  }

  let body;
  try {
    body = typeof event.body === 'string' ? JSON.parse(event.body || '{}') : event.body || {};
  } catch {
    return {
      statusCode: 400,
      headers: CORS_HEADERS,
      body: JSON.stringify({ ok: false, error: 'Invalid JSON body' }),
    };
  }

  const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
  const code = typeof body.code === 'string' ? body.code.trim() : '';
  const language =
    body.language === 'ku' || body.language === 'ar' || body.language === 'en'
      ? body.language
      : 'ku';

  if (!E164_IRAQI_PHONE_RE.test(phone)) {
    return {
      statusCode: 400,
      headers: CORS_HEADERS,
      body: JSON.stringify({
        ok: false,
        error: 'Valid Iraqi E.164 phone (+9647XXXXXXXXX) is required.',
      }),
    };
  }

  if (!FOUR_DIGIT_CODE_RE.test(code)) {
    return {
      statusCode: 400,
      headers: CORS_HEADERS,
      body: JSON.stringify({
        ok: false,
        error: 'A 4-digit numeric verification code is required.',
      }),
    };
  }

  const messageText = `Your Suppermart verification code is: ${code}`;
  const fallbackLink = buildFallbackLink(code, phone, language);

  const whatsappToken = (process.env.WHATSAPP_TOKEN || '').trim();
  const whatsappPhoneId = (process.env.WHATSAPP_PHONE_ID || '').trim();
  const ultramsgInstance = (process.env.ULTRAMSG_INSTANCE || '').trim();
  const ultramsgToken = (process.env.ULTRAMSG_TOKEN || '').trim();

  try {
    if (whatsappToken && SAFE_PHONE_ID_RE.test(whatsappPhoneId)) {
      const sent = await sendViaWhatsAppCloud(
        phone,
        messageText,
        whatsappToken,
        whatsappPhoneId
      );
      if (sent) {
        return {
          statusCode: 200,
          headers: CORS_HEADERS,
          body: JSON.stringify({
            ok: true,
            sentViaApi: true,
            provider: 'whatsapp_cloud',
          }),
        };
      }
    }

    if (ultramsgToken && SAFE_ULTRAMSG_INSTANCE_RE.test(ultramsgInstance)) {
      const sent = await sendViaUltraMsg(
        phone,
        messageText,
        ultramsgInstance,
        ultramsgToken
      );
      if (sent) {
        return {
          statusCode: 200,
          headers: CORS_HEADERS,
          body: JSON.stringify({
            ok: true,
            sentViaApi: true,
            provider: 'ultramsg',
          }),
        };
      }
    }
  } catch {
    // Fall through cleanly to wa.me fallback link so the UI never errors with 500
  }

  return {
    statusCode: 200,
    headers: CORS_HEADERS,
    body: JSON.stringify({
      ok: true,
      sentViaApi: false,
      fallbackLink,
    }),
  };
}
