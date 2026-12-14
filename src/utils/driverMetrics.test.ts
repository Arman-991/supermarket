import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { DriverAccountRecord, OrderRecord } from '../types/grocery';
import {
  DEFAULT_DRIVER_RATE_CONFIG,
  DEFAULT_STORE_PICKUP_COORDS,
  calculateDriverFeeIqd,
  calculateStartToEndDistanceKm,
  computeDriverScorecard,
  computeLiveElapsedState,
  computeTripTelemetry,
  filterCompletedTripsByRange,
  formatDisplayOrderCode,
  matchDriverCredentials,
  normalizeDriverIdentifier,
  roundToNearest250Iqd,
} from './driverMetrics';

const BASE_ORDER: OrderRecord = {
  id: 'ord-1',
  orderNumber: 'SM-1042',
  userId: 'u-1',
  customerName: 'Dara Karim',
  phoneDisplay: '0750 441 8821',
  phoneNormalized: '9647504418821',
  addressText: 'Empire World, Erbil',
  buildingNotes: 'Building B',
  gps: { lat: 36.2281, lng: 43.9974 },
  location: { lat: 36.2281, lng: 43.9974 },
  googleMapsUrl: '',
  items: [],
  subtotal: 14000,
  totalSavings: 2000,
  deliveryFee: 2000,
  grandTotal: 16000,
  codTotal: 16000,
  status: 'Delivered',
  driverName: 'Karwan',
  createdAtMs: 1_700_000_000_000,
  updatedAtMs: 1_700_002_000_000,
};

describe('driverMetrics trip telemetry, fee rounding & PIN auth', () => {
  it('computes Haversine start-to-end distance to 1 decimal place and respects tracked GPS route distance', () => {
    const km = calculateStartToEndDistanceKm(
      DEFAULT_STORE_PICKUP_COORDS,
      { lat: 36.2281, lng: 43.9974 }
    );
    assert.ok(km >= 3.5 && km <= 5.0, `expected ~4.2km in Erbil, got ${km}`);
    assert.equal(km, Number(km.toFixed(1)));

    const tracked = calculateStartToEndDistanceKm(
      DEFAULT_STORE_PICKUP_COORDS,
      { lat: 36.2281, lng: 43.9974 },
      5.84
    );
    assert.equal(tracked, 5.8);
  });

  it('rounds driver fee to nearest 250 IQD and applies fast arrival bonus when under target', () => {
    assert.equal(roundToNearest250Iqd(2610), 2500);
    assert.equal(roundToNearest250Iqd(2630), 2750);

    // 1500 base + 4.6 * 250 (=1150) + 500 fast bonus = 3150 -> rounds to 3250
    const fastFee = calculateDriverFeeIqd(4.6, true, DEFAULT_DRIVER_RATE_CONFIG);
    assert.equal(fastFee, 3250);

    // 1500 base + 4.6 * 250 (=1150) + 0 = 2650 -> rounds to 2750
    const standardFee = calculateDriverFeeIqd(4.6, false, DEFAULT_DRIVER_RATE_CONFIG);
    assert.equal(standardFee, 2750);
  });

  it('computes early/on-time vs delayed trip telemetry accurately', () => {
    const pickup = 1_700_000_000_000;
    // Delivered in 23 mins (target 35 mins -> 12 mins faster)
    const fast = computeTripTelemetry({
      pickedUpAtMs: pickup,
      deliveredAtMs: pickup + 23 * 60_000,
      distanceKm: 4.0,
      rates: DEFAULT_DRIVER_RATE_CONFIG,
    });
    assert.equal(fast.actualDurationMinutes, 23);
    assert.equal(fast.timeVarianceMinutes, -12);
    assert.equal(fast.earlyMinutes, 12);
    assert.equal(fast.delayMinutes, 0);
    assert.equal(fast.timingStatus, 'Early / On-Time');
    assert.equal(fast.excelTimingStatus, 'Less Time / Fast');
    // 1500 + 4*250 + 500 = 3000
    assert.equal(fast.feePerOrderIqd, 3000);

    // Delivered in 41 mins (target 35 mins -> +6 mins delay)
    const delayed = computeTripTelemetry({
      pickedUpAtMs: pickup,
      deliveredAtMs: pickup + 41 * 60_000,
      distanceKm: 4.0,
      rates: DEFAULT_DRIVER_RATE_CONFIG,
    });
    assert.equal(delayed.actualDurationMinutes, 41);
    assert.equal(delayed.timeVarianceMinutes, 6);
    assert.equal(delayed.earlyMinutes, 0);
    assert.equal(delayed.delayMinutes, 6);
    assert.equal(delayed.timingStatus, 'Delayed');
    assert.equal(delayed.excelTimingStatus, 'Delayed');
    // 1500 + 4*250 = 2500
    assert.equal(delayed.feePerOrderIqd, 2500);
  });

  it('formats live stopwatch HH:MM:SS and detects delay threshold', () => {
    const start = 1_700_000_000_000;
    const earlyState = computeLiveElapsedState(start, 35, start + (14 * 60 + 22) * 1000);
    assert.equal(earlyState.formattedClock, '00:14:22');
    assert.equal(earlyState.isDelayed, false);
    assert.equal(earlyState.minutesRemainingOrDelay, 21);

    const lateState = computeLiveElapsedState(start, 35, start + (39 * 60 + 5) * 1000);
    assert.equal(lateState.formattedClock, '00:39:05');
    assert.equal(lateState.isDelayed, true);
    assert.equal(lateState.minutesRemainingOrDelay, 4);
  });

  it('aggregates scorecard and filters date ranges cleanly', () => {
    const now = new Date('2026-12-14T14:00:00Z').getTime();
    const todayOrder: OrderRecord = {
      ...BASE_ORDER,
      id: 'ord-today',
      pickedUpAtMs: now - 40 * 60_000,
      deliveredAtMs: now - 18 * 60_000, // 22 mins (early)
      distanceKm: 4.0,
      feePerOrderIqd: 3000,
    };
    const oldOrder: OrderRecord = {
      ...BASE_ORDER,
      id: 'ord-old',
      pickedUpAtMs: now - 45 * 24 * 60 * 60 * 1000,
      deliveredAtMs: now - 45 * 24 * 60 * 60 * 1000 + 40 * 60_000, // 40 mins (delayed)
      distanceKm: 6.0,
      feePerOrderIqd: 3000,
    };

    assert.equal(filterCompletedTripsByRange([todayOrder, oldOrder], 'today', now).length, 1);
    assert.equal(filterCompletedTripsByRange([todayOrder, oldOrder], 'all', now).length, 2);

    const stats = computeDriverScorecard([todayOrder, oldOrder], DEFAULT_DRIVER_RATE_CONFIG, 'all', now);
    assert.equal(stats.ordersDone, 2);
    assert.equal(stats.totalDistanceKm, 10.0);
    assert.equal(stats.earnedFeesIqd, 6000);
    assert.equal(stats.earlyCount, 1);
    assert.equal(stats.delayedCount, 1);
    assert.equal(stats.onTimePercent, 50);
  });

  it('formats order code and validates driver phone/ID + 4-digit PIN (including Kurdish/Arabic digits)', () => {
    assert.equal(formatDisplayOrderCode(BASE_ORDER), '#SM-1042');
    assert.equal(normalizeDriverIdentifier('0750 123 4567'), '9647501234567');

    const roster: DriverAccountRecord[] = [
      {
        id: '9647501234567',
        name: 'Karwan',
        phone: '0750 123 4567',
        phoneNormalized: '9647501234567',
        driverCode: 'DRV-01',
        pin: '1234',
        isActive: true,
      },
    ];

    assert.equal(matchDriverCredentials(roster, '0750 123 4567', '١٢٣٤')?.name, 'Karwan');
    assert.equal(matchDriverCredentials(roster, 'DRV-01', '1234')?.name, 'Karwan');
    assert.equal(matchDriverCredentials(roster, '0750 123 4567', '9999'), null);
  });
});
