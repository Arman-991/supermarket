import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanOneSignalApiKey, handler } from '../netlify/functions/send-delivered-push.mjs';

test('cleanOneSignalApiKey strips whitespace, newlines, quotes, and leading auth prefixes', () => {
  assert.equal(cleanOneSignalApiKey('  Key os_v2_app_abc123\n'), 'os_v2_app_abc123');
  assert.equal(cleanOneSignalApiKey('Basic NGEwMGZmMjI='), 'NGEwMGZmMjI=');
  assert.equal(cleanOneSignalApiKey('  bearer   token_xyz  '), 'token_xyz');
  assert.equal(cleanOneSignalApiKey('"Key os_v2_quoted"'), 'os_v2_quoted');
  assert.equal(cleanOneSignalApiKey("  'os_v2_single'\r\n"), 'os_v2_single');
  assert.equal(cleanOneSignalApiKey('   '), '');
});

test('handler returns HTTP 500 with exact message when ONESIGNAL_REST_API_KEY is missing', async () => {
  const prevRest = process.env.ONESIGNAL_REST_API_KEY;
  const prevApi = process.env.ONESIGNAL_API_KEY;
  delete process.env.ONESIGNAL_REST_API_KEY;
  delete process.env.ONESIGNAL_API_KEY;

  try {
    const res = await handler({
      httpMethod: 'POST',
      headers: {},
      body: JSON.stringify({
        userId: 'uid_123',
        orderId: 'SM-101',
        departmentId: 'grocery',
        savings: 1500,
        lang: 'ku',
      }),
    });

    assert.equal(res.statusCode, 500);
    const parsed = JSON.parse(res.body);
    assert.equal(parsed.ok, false);
    assert.equal(
      parsed.error,
      'Missing ONESIGNAL_REST_API_KEY in Netlify environment variables'
    );
  } finally {
    if (prevRest !== undefined) process.env.ONESIGNAL_REST_API_KEY = prevRest;
    if (prevApi !== undefined) process.env.ONESIGNAL_API_KEY = prevApi;
  }
});

test('handler sends clean Authorization Key header, Accept header, target_channel push, and subscriptionId targeting', async () => {
  const prevRest = process.env.ONESIGNAL_REST_API_KEY;
  const prevApi = process.env.ONESIGNAL_API_KEY;
  const prevAppId = process.env.VITE_ONESIGNAL_APP_ID;
  const prevFetch = globalThis.fetch;

  process.env.ONESIGNAL_REST_API_KEY = '  Basic os_v2_app_secret_999\n';
  delete process.env.ONESIGNAL_API_KEY;
  delete process.env.VITE_ONESIGNAL_APP_ID;

  let capturedUrl = '';
  let capturedInit = null;

  globalThis.fetch = async (url, init) => {
    capturedUrl = String(url);
    capturedInit = init;
    return new Response(JSON.stringify({ id: 'notif-001', recipients: 1 }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  try {
    const res = await handler({
      httpMethod: 'POST',
      headers: { origin: 'https://supermarket-bxpf.netlify.app' },
      body: JSON.stringify({
        userId: 'uid_customer_1',
        subscriptionId: 'sub_device_42',
        orderId: 'SM-202',
        departmentId: 'food-restaurants',
        savings: 3000,
        lang: 'en',
      }),
    });

    assert.equal(res.statusCode, 200);
    assert.equal(capturedUrl, 'https://api.onesignal.com/notifications');
    assert.equal(capturedInit.headers['Content-Type'], 'application/json; charset=utf-8');
    assert.equal(capturedInit.headers.Accept, 'application/json');
    assert.equal(capturedInit.headers.Authorization, 'Key os_v2_app_secret_999');

    const sentBody = JSON.parse(capturedInit.body);
    assert.equal(sentBody.app_id, '808d45e0-d4ca-4f4f-833a-de863fedc127');
    assert.equal(sentBody.target_channel, 'push');
    assert.deepEqual(sentBody.include_subscription_ids, ['sub_device_42']);
    assert.equal(sentBody.include_aliases, undefined);
    assert.equal(sentBody.url, 'https://supermarket-bxpf.netlify.app/?tab=orders&delivered=SM-202');
  } finally {
    globalThis.fetch = prevFetch;
    if (prevRest !== undefined) process.env.ONESIGNAL_REST_API_KEY = prevRest;
    else delete process.env.ONESIGNAL_REST_API_KEY;
    if (prevApi !== undefined) process.env.ONESIGNAL_API_KEY = prevApi;
    if (prevAppId !== undefined) process.env.VITE_ONESIGNAL_APP_ID = prevAppId;
  }
});

test('handler falls back to ONESIGNAL_API_KEY, targets external_id when no subscriptionId, and preserves HTTP 403 error JSON', async () => {
  const prevRest = process.env.ONESIGNAL_REST_API_KEY;
  const prevApi = process.env.ONESIGNAL_API_KEY;
  const prevFetch = globalThis.fetch;

  delete process.env.ONESIGNAL_REST_API_KEY;
  process.env.ONESIGNAL_API_KEY = 'Key os_v2_fallback_key';

  let capturedInit = null;
  globalThis.fetch = async (_url, init) => {
    capturedInit = init;
    return new Response(
      JSON.stringify({ errors: ['Access denied. Invalid key.'] }),
      { status: 403, headers: { 'Content-Type': 'application/json' } }
    );
  };

  try {
    const res = await handler({
      httpMethod: 'POST',
      headers: {},
      body: JSON.stringify({
        userId: 'uid_customer_99',
        orderId: 'SM-303',
        departmentId: 'grocery',
        savings: 0,
        lang: 'ku',
      }),
    });

    assert.equal(capturedInit.headers.Authorization, 'Key os_v2_fallback_key');
    const sentBody = JSON.parse(capturedInit.body);
    assert.equal(sentBody.target_channel, 'push');
    assert.deepEqual(sentBody.include_aliases, { external_id: ['uid_customer_99'] });
    assert.equal(sentBody.include_subscription_ids, undefined);

    assert.equal(res.statusCode, 403);
    const parsed = JSON.parse(res.body);
    assert.equal(parsed.ok, false);
    assert.equal(parsed.httpStatus, 403);
    assert.equal(parsed.error, 'Access denied. Invalid key.');
    assert.deepEqual(parsed.onesignal, { errors: ['Access denied. Invalid key.'] });
  } finally {
    globalThis.fetch = prevFetch;
    if (prevRest !== undefined) process.env.ONESIGNAL_REST_API_KEY = prevRest;
    if (prevApi !== undefined) process.env.ONESIGNAL_API_KEY = prevApi;
    else delete process.env.ONESIGNAL_API_KEY;
  }
});

test('handler supports driver pickup ETA push with exact English message and tracking URL', async () => {
  const prevRest = process.env.ONESIGNAL_REST_API_KEY;
  const prevFetch = globalThis.fetch;

  process.env.ONESIGNAL_REST_API_KEY = 'os_v2_pickup_key';
  let capturedBody = null;

  globalThis.fetch = async (_url, init) => {
    capturedBody = JSON.parse(init.body);
    return new Response(JSON.stringify({ id: 'notif-pickup-1', recipients: 1 }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  try {
    const res = await handler({
      httpMethod: 'POST',
      headers: { origin: 'https://supermarket-bxpf.netlify.app' },
      body: JSON.stringify({
        eventType: 'pickup',
        userId: 'uid_customer_77',
        subscriptionId: 'sub_pickup_77',
        orderId: 'SM-777',
        driverName: 'Karwan',
        estimatedDeliveryMinutes: 14,
        lang: 'en',
        brandName: 'Suppermart',
      }),
    });

    assert.equal(res.statusCode, 200);
    assert.equal(
      capturedBody.contents.en,
      'Your driver Karwan picked up your order! Estimated arrival in ~14 mins.'
    );
    assert.equal(
      capturedBody.url,
      'https://supermarket-bxpf.netlify.app/?tab=orders&tracking=SM-777'
    );
    assert.deepEqual(capturedBody.include_subscription_ids, ['sub_pickup_77']);
  } finally {
    globalThis.fetch = prevFetch;
    if (prevRest !== undefined) process.env.ONESIGNAL_REST_API_KEY = prevRest;
    else delete process.env.ONESIGNAL_REST_API_KEY;
  }
});
