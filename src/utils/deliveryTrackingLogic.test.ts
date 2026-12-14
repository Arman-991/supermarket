import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FALLBACK_ETA_MINUTES,
  buildPickupPushMessage,
  calculateEtaMinutes,
  computeRemainingEtaMinutes,
  formatEstimatedArrivalClock,
  haversineDistanceKm,
  resolveOrderCustomerLocation,
  sanitizeDriverLocation,
  shouldThrottleGpsWrite,
} from './deliveryTrackingLogic';

test('calculateEtaMinutes computes Haversine road-adjusted city motorcycle ETA clamped to [8, 45]', () => {
  // Very close (~0.1 km in Erbil) -> clamps to minimum 8 mins
  assert.equal(calculateEtaMinutes(36.1911, 44.0091, 36.1915, 44.0095), 8);

  // Typical Erbil city trip (~4.2 km straight-line: Citadel to Empire World)
  const km = haversineDistanceKm(36.1911, 44.0091, 36.2085, 43.9685);
  const expected = Math.max(8, Math.min(45, Math.round(((km * 1.3) / 25) * 60) + 4));
  assert.equal(calculateEtaMinutes(36.1911, 44.0091, 36.2085, 43.9685), expected);
  assert.ok(expected >= 12 && expected <= 25);

  // Very far trip (~45 km) -> clamps to maximum 45 mins
  assert.equal(calculateEtaMinutes(36.1911, 44.0091, 36.6, 44.2), 45);
});

test('calculateEtaMinutes falls back to 25 minutes when coordinates are unavailable or invalid', () => {
  assert.equal(calculateEtaMinutes(null, 44.0, 36.19, 44.01), FALLBACK_ETA_MINUTES);
  assert.equal(calculateEtaMinutes(36.19, 44.0, undefined, 44.01), FALLBACK_ETA_MINUTES);
  assert.equal(calculateEtaMinutes(Number.NaN, 44.0, 36.19, 44.01), FALLBACK_ETA_MINUTES);
  assert.equal(calculateEtaMinutes(120, 44.0, 36.19, 44.01), FALLBACK_ETA_MINUTES);
});

test('computeRemainingEtaMinutes counts down dynamically and handles near-arrival', () => {
  const now = 1_700_000_000_000;
  assert.equal(computeRemainingEtaMinutes(now + 12 * 60_000, 20, now), 12);
  assert.equal(computeRemainingEtaMinutes(now + 90_000, 20, now), 2);
  assert.equal(computeRemainingEtaMinutes(now - 30_000, 20, now), 1);
  assert.equal(computeRemainingEtaMinutes(undefined, 18, now), 18);
  assert.equal(computeRemainingEtaMinutes(undefined, undefined, now), FALLBACK_ETA_MINUTES);
});

test('shouldThrottleGpsWrite enforces 6-second Firestore write interval', () => {
  assert.equal(shouldThrottleGpsWrite(0, 10_000, 6000), false);
  assert.equal(shouldThrottleGpsWrite(10_000, 15_999, 6000), true);
  assert.equal(shouldThrottleGpsWrite(10_000, 16_000, 6000), false);
});

test('sanitizeDriverLocation validates bounds and normalizes heading/timestamp', () => {
  const clean = sanitizeDriverLocation({
    lat: 36.19111234,
    lng: 44.00911234,
    heading: 182.6,
    updatedAt: 1_700_000_123_456,
  });
  assert.deepEqual(clean, {
    lat: 36.191112,
    lng: 44.009112,
    heading: 183,
    updatedAt: 1_700_000_123_456,
  });
  assert.equal(sanitizeDriverLocation({ lat: 999, lng: 44 }), null);
  assert.equal(sanitizeDriverLocation(null), null);
});

test('resolveOrderCustomerLocation prefers order.location and falls back to order.gps', () => {
  assert.deepEqual(
    resolveOrderCustomerLocation({
      gps: { lat: 36.19, lng: 44.01 },
      location: { lat: 36.21, lng: 44.02 },
    }),
    { lat: 36.21, lng: 44.02 }
  );
  assert.deepEqual(
    resolveOrderCustomerLocation({
      gps: { lat: 36.19, lng: 44.01 },
    }),
    { lat: 36.19, lng: 44.01 }
  );
  assert.equal(resolveOrderCustomerLocation({ gps: null }), null);
});

test('formatEstimatedArrivalClock and buildPickupPushMessage format clean localized copy', () => {
  const clock = formatEstimatedArrivalClock(Date.UTC(2026, 0, 1, 13, 35), 'en');
  assert.ok(clock.includes(':35'));

  const enMsg = buildPickupPushMessage({
    driverName: 'Karwan',
    estimatedDeliveryMinutes: 14,
    orderNumber: 'SM-4021',
    lang: 'en',
  });
  assert.equal(
    enMsg.body,
    'Your driver Karwan picked up your order! Estimated arrival in ~14 mins.'
  );

  const kuMsg = buildPickupPushMessage({
    driverName: 'کاروان',
    estimatedDeliveryMinutes: 14,
    lang: 'ku',
  });
  assert.ok(kuMsg.body.includes('کاروان') && kuMsg.body.includes('14'));
});
