import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildOrderArrivedPushPayload,
  sanitizePushSubscription,
  urlBase64ToUint8Array,
} from './webPushSubscription';

test('urlBase64ToUint8Array converts URL-safe base64 strings with - and _ into exact bytes', () => {
  // "hello?" in standard base64 is "aGVsbG8/" -> URL-safe without padding is "aGVsbG8_"
  const bytes = urlBase64ToUint8Array('aGVsbG8_');
  assert.equal(Buffer.from(bytes).toString('utf8'), 'hello?');

  // Standard 65-byte uncompressed VAPID public key sample (base64url)
  const sampleKey = 'B' + 'A'.repeat(86);
  const keyBytes = urlBase64ToUint8Array(sampleKey);
  assert.equal(keyBytes.length, 65);
  assert.equal(keyBytes[0], 4);
});

test('sanitizePushSubscription accepts valid HTTPS subscriptions and rejects unsafe or malformed ones', () => {
  const valid = sanitizePushSubscription({
    endpoint: 'https://fcm.googleapis.com/fcm/send/sample-token-123',
    expirationTime: null,
    keys: {
      p256dh: 'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM',
      auth: 'tBHItJI5svbpez7KI4CCXg',
    },
  });
  assert.ok(valid);
  assert.equal(valid.endpoint, 'https://fcm.googleapis.com/fcm/send/sample-token-123');
  assert.equal(valid.expirationTime, null);

  // Reject http:// endpoints
  assert.equal(
    sanitizePushSubscription({
      endpoint: 'http://fcm.googleapis.com/insecure',
      keys: { p256dh: 'abc', auth: 'def' },
    }),
    null
  );

  // Reject missing keys
  assert.equal(
    sanitizePushSubscription({
      endpoint: 'https://fcm.googleapis.com/no-keys',
      keys: { p256dh: '', auth: 'def' },
    }),
    null
  );
});

test('buildOrderArrivedPushPayload respects order customerLanguage and falls back cleanly', () => {
  const enMsg = buildOrderArrivedPushPayload(
    {
      orderNumber: 'SM-1001',
      customerLanguage: 'en',
      departmentId: 'grocery',
      totalSavings: 3000,
    },
    'ku'
  );
  assert.equal(enMsg.lang, 'en');
  assert.match(enMsg.title, /Groceries Arrived/i);
  assert.match(enMsg.body, /SM-1001/);

  const arMsg = buildOrderArrivedPushPayload(
    {
      orderNumber: 'SM-1002',
      customerLanguage: 'ar',
      departmentId: 'clothes',
      totalSavings: 0,
    },
    'en'
  );
  assert.equal(arMsg.lang, 'ar');
  assert.match(arMsg.title, /ملابسك/);

  const defaultEnMsg = buildOrderArrivedPushPayload(
    {
      orderNumber: 'SM-1003',
      customerLanguage: 'en',
      totalSavings: 0,
    },
    'ku'
  );
  assert.equal(defaultEnMsg.title, 'Supermarket');
  assert.equal(defaultEnMsg.body, 'Your items have arrived!');
});
