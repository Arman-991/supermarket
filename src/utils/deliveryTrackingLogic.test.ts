import test from 'node:test';
import assert from 'node:assert/strict';
import type { OrderRecord } from '../types/grocery';
import {
  DRIVER_GPS_THROTTLE_MS,
  FALLBACK_ETA_MINUTES,
  buildDriverCopyLocationText,
  buildGoogleMapsNavigationUrl,
  buildPickupPushMessage,
  buildWazeNavigationUrl,
  calculateEtaMinutes,
  computeDeliveryProgressPercent,
  computeLiveDistanceAndEta,
  computeRemainingEtaMinutes,
  formatEstimatedArrivalClock,
  formatLiveDistanceStatus,
  formatUpdatedAgo,
  haversineDistanceKm,
  isDriverWithinArrivalRadius,
  resolveOrderCustomerLocation,
  sanitizeDriverLocation,
  selectPrimaryActiveOrderForTracker,
  shouldThrottleGpsWrite,
} from './deliveryTrackingLogic';

test('calculateEtaMinutes computes Haversine road-adjusted city motorcycle ETA clamped to [8, 45]', () => {
  assert.equal(calculateEtaMinutes(36.1911, 44.0091, 36.1915, 44.0095), 8);

  const km = haversineDistanceKm(36.1911, 44.0091, 36.2085, 43.9685);
  const expected = Math.max(8, Math.min(45, Math.round(((km * 1.3) / 25) * 60) + 4));
  assert.equal(calculateEtaMinutes(36.1911, 44.0091, 36.2085, 43.9685), expected);
  assert.ok(expected >= 12 && expected <= 25);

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

test('shouldThrottleGpsWrite enforces 5-second Firestore write interval by default', () => {
  assert.equal(DRIVER_GPS_THROTTLE_MS, 5000);
  assert.equal(shouldThrottleGpsWrite(0, 10_000), false);
  assert.equal(shouldThrottleGpsWrite(10_000, 14_999), true);
  assert.equal(shouldThrottleGpsWrite(10_000, 15_000), false);
});

test('computeLiveDistanceAndEta calculates Haversine km and 30 km/h ETA with minimum 1 min', () => {
  const near = computeLiveDistanceAndEta(36.1911, 44.0091, 36.1919, 44.0098);
  assert.ok(near !== null);
  assert.ok(near.liveDistanceKm <= 0.3);
  assert.equal(near.liveEtaMinutes, 1);

  const city = computeLiveDistanceAndEta(36.1911, 44.0091, 36.2085, 43.9685);
  assert.ok(city !== null);
  assert.ok(city.liveDistanceKm > 3.5 && city.liveDistanceKm < 5.0);
  assert.equal(city.liveEtaMinutes, Math.max(1, Math.round((city.liveDistanceKm / 30) * 60)));

  assert.equal(computeLiveDistanceAndEta(null, 44.0, 36.19, 44.01), null);
});

test('isDriverWithinArrivalRadius and formatLiveDistanceStatus trigger 300m arrival alert across ku/ar/en', () => {
  assert.equal(isDriverWithinArrivalRadius(0.15), true);
  assert.equal(isDriverWithinArrivalRadius(0.3), true);
  assert.equal(isDriverWithinArrivalRadius(0.31), false);
  assert.equal(isDriverWithinArrivalRadius(null), false);

  const arrivingEn = formatLiveDistanceStatus(0.15, 1, 'en');
  assert.equal(arrivingEn.isArrivingSoon, true);
  assert.equal(arrivingEn.headline, 'Driver is right beside your location! (~150 m)');

  const arrivingKu = formatLiveDistanceStatus(0.15, 1, 'ku');
  assert.equal(arrivingKu.isArrivingSoon, true);
  assert.equal(arrivingKu.headline, 'شۆفێر گەیشتە نزیک ماڵەکەت! (~١٥٠ مەتر)');

  const arrivingAr = formatLiveDistanceStatus(0.15, 1, 'ar');
  assert.equal(arrivingAr.isArrivingSoon, true);
  assert.equal(arrivingAr.headline, 'السائق وصل بالقرب من موقعك! (~150 متر)');

  const enRouteEn = formatLiveDistanceStatus(1.4, 4, 'en');
  assert.equal(enRouteEn.isArrivingSoon, false);
  assert.equal(enRouteEn.headline, 'Driver is 1.4 km away (~4 mins)');

  const enRouteKu = formatLiveDistanceStatus(1.4, 4, 'ku');
  assert.equal(enRouteKu.headline, 'شۆفێر ١.٤ کم دوورە (~٤ خولەک)');

  const enRouteAr = formatLiveDistanceStatus(1.4, 4, 'ar');
  assert.equal(enRouteAr.headline, 'السائق على بعد 1.4 كم (~4 دقائق)');
});

test('formatUpdatedAgo and computeDeliveryProgressPercent return clean telemetry strings and bounded progress', () => {
  const now = 1_700_000_050_000;
  assert.equal(formatUpdatedAgo(now - 3_000, now, 'en'), 'Updated 3s ago');
  assert.equal(formatUpdatedAgo(now - 3_000, now, 'ku'), 'پێش ٣ چرکە نوێکرایەوە');
  assert.equal(formatUpdatedAgo(now - 3_000, now, 'ar'), 'تم التحديث قبل 3 ثوانٍ');
  assert.equal(formatUpdatedAgo(now - 500, now, 'en'), 'Updated just now');

  const farPct = computeDeliveryProgressPercent(3.5, 4.0);
  const midPct = computeDeliveryProgressPercent(1.5, 4.0);
  const closePct = computeDeliveryProgressPercent(0.15, 4.0);
  assert.ok(farPct < midPct && midPct < closePct && closePct <= 98);
});

test('Driver navigation builders generate exact Copy Location, Waze, and Google Maps strings', () => {
  assert.equal(
    buildDriverCopyLocationText(36.191234, 44.009123),
    '36.19123, 44.00912 — https://maps.google.com/?q=36.19123,44.00912'
  );
  assert.equal(
    buildWazeNavigationUrl(36.191234, 44.009123),
    'https://waze.com/ul?ll=36.191234,44.009123&navigate=yes'
  );
  assert.equal(
    buildGoogleMapsNavigationUrl(36.191234, 44.009123),
    'https://www.google.com/maps/dir/?api=1&destination=36.191234,44.009123'
  );
});

test('selectPrimaryActiveOrderForTracker prioritizes On the Way over Packing/Pending and ignores Delivered', () => {
  const makeOrder = (id: string, status: OrderRecord['status'], createdAtMs: number): OrderRecord => ({
    id,
    orderNumber: `SM-${id}`,
    userId: 'u1',
    customerName: 'Test',
    phoneDisplay: '07501112233',
    phoneNormalized: '+9647501112233',
    addressText: 'Empire World',
    buildingNotes: '',
    gps: { lat: 36.2, lng: 44.0 },
    googleMapsUrl: '',
    items: [],
    subtotal: 10000,
    totalSavings: 0,
    deliveryFee: 2000,
    grandTotal: 12000,
    status,
    createdAtMs,
    updatedAtMs: createdAtMs,
  });

  const selected = selectPrimaryActiveOrderForTracker([
    makeOrder('1001', 'Delivered', 300),
    makeOrder('1002', 'Packing', 200),
    makeOrder('1003', 'On the Way', 100),
  ]);
  assert.equal(selected?.id, '1003');
  assert.equal(selectPrimaryActiveOrderForTracker([makeOrder('1004', 'Delivered', 400)]), null);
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
