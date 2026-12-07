import assert from 'node:assert/strict';
import test from 'node:test';
import { sanitizeWebPushToken } from './fcmWebPush';

test('sanitizeWebPushToken accepts valid FCM web push tokens and rejects blank/whitespace/oversized tokens', () => {
  const sampleToken =
    'cXyZ1234567890:APA91bG-sample_token_value_for_snap_market_pwa_0123456789';
  assert.equal(sanitizeWebPushToken(`  ${sampleToken}  `), sampleToken);
  assert.equal(sanitizeWebPushToken(''), null);
  assert.equal(sanitizeWebPushToken('   '), null);
  assert.equal(sanitizeWebPushToken('invalid token with spaces'), null);
  assert.equal(sanitizeWebPushToken('a'.repeat(513)), null);
  assert.equal(sanitizeWebPushToken(null), null);
  assert.equal(sanitizeWebPushToken(12345), null);
});
