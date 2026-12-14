import type {
  DriverAccountRecord,
  DriverRateConfig,
  GpsCoordinates,
  OrderRecord,
} from '../types/grocery';
import { haversineDistanceKm, resolveOrderCustomerLocation } from './deliveryTrackingLogic';

export const DEFAULT_STORE_PICKUP_COORDS: GpsCoordinates = {
  lat: 36.1911,
  lng: 44.0091,
};

export const DEFAULT_DRIVER_RATE_CONFIG: DriverRateConfig = {
  baseFeeIqd: 1500,
  perKmRateIqd: 250,
  targetDurationMinutes: 35,
  fastArrivalBonusIqd: 500,
  storeLat: DEFAULT_STORE_PICKUP_COORDS.lat,
  storeLng: DEFAULT_STORE_PICKUP_COORDS.lng,
};

export type DriverReportRange = 'today' | 'week' | 'month' | 'all';
export type DriverTimingStatus = 'Early / On-Time' | 'Delayed';
export type ExcelTimingStatus = 'Less Time / Fast' | 'On Time' | 'Delayed';

export interface TripTelemetryResult {
  actualDurationMinutes: number;
  targetDurationMinutes: number;
  timeVarianceMinutes: number;
  earlyMinutes: number;
  delayMinutes: number;
  timingStatus: DriverTimingStatus;
  excelTimingStatus: ExcelTimingStatus;
  distanceKm: number;
  feePerOrderIqd: number;
}

export interface LiveElapsedTimerState {
  elapsedSeconds: number;
  elapsedMinutes: number;
  formattedClock: string;
  isDelayed: boolean;
  minutesRemainingOrDelay: number;
}

export interface DriverScorecardStats {
  ordersDone: number;
  totalDistanceKm: number;
  earnedFeesIqd: number;
  fastOrOnTimeCount: number;
  earlyCount: number;
  delayedCount: number;
  onTimePercent: number;
  averageDurationMinutes: number;
}

/**
 * Sanitizes and merges admin-configurable driver rate settings with safe defaults.
 */
export function normalizeDriverRateConfig(
  raw?: Partial<DriverRateConfig> | null
): DriverRateConfig {
  const num = (value: unknown, fallback: number, min: number, max: number): number => {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) return fallback;
    return Math.max(min, Math.min(max, Math.round(parsed)));
  };

  const lat =
    typeof raw?.storeLat === 'number' && Number.isFinite(raw.storeLat) && raw.storeLat >= -90 && raw.storeLat <= 90
      ? raw.storeLat
      : DEFAULT_STORE_PICKUP_COORDS.lat;
  const lng =
    typeof raw?.storeLng === 'number' && Number.isFinite(raw.storeLng) && raw.storeLng >= -180 && raw.storeLng <= 180
      ? raw.storeLng
      : DEFAULT_STORE_PICKUP_COORDS.lng;

  return {
    baseFeeIqd: num(raw?.baseFeeIqd, DEFAULT_DRIVER_RATE_CONFIG.baseFeeIqd, 0, 50000),
    perKmRateIqd: num(raw?.perKmRateIqd, DEFAULT_DRIVER_RATE_CONFIG.perKmRateIqd, 0, 10000),
    targetDurationMinutes: num(
      raw?.targetDurationMinutes,
      DEFAULT_DRIVER_RATE_CONFIG.targetDurationMinutes,
      5,
      180
    ),
    fastArrivalBonusIqd: num(
      raw?.fastArrivalBonusIqd,
      DEFAULT_DRIVER_RATE_CONFIG.fastArrivalBonusIqd,
      0,
      25000
    ),
    storeLat: lat,
    storeLng: lng,
    updatedAtMs: typeof raw?.updatedAtMs === 'number' ? raw.updatedAtMs : undefined,
  };
}

/**
 * Normalizes the short human-readable order code (e.g. "SM-1042" without leading #).
 */
export function resolveOrderCode(
  order: Pick<OrderRecord, 'orderCode' | 'orderNumber' | 'id'>
): string {
  const candidate = (order.orderCode || order.orderNumber || order.id || 'SM-1000')
    .trim()
    .replace(/^#+/, '')
    .toUpperCase();
  if (/^SM-\d{3,6}$/.test(candidate)) return candidate;
  const digits = candidate.replace(/\D/g, '').slice(-4);
  return digits ? `SM-${digits.padStart(4, '0')}` : candidate.slice(0, 14);
}

/**
 * Formats an order code for prominent visual display with `#` prefix (e.g. "#SM-1042").
 */
export function formatDisplayOrderCode(
  order: Pick<OrderRecord, 'orderCode' | 'orderNumber' | 'id'>
): string {
  return `#${resolveOrderCode(order)}`;
}

/**
 * Rounds an IQD fee cleanly to the nearest 250 IQD.
 */
export function roundToNearest250Iqd(amountIqd: number): number {
  if (!Number.isFinite(amountIqd) || amountIqd <= 0) return 0;
  return Math.round(amountIqd / 250) * 250;
}

/**
 * Computes start-to-end delivery distance in kilometers (1 decimal place)
 * using Haversine between store pickup coordinates and customer drop-off pin,
 * preferring actual tracked GPS route distance when available and larger.
 */
export function calculateStartToEndDistanceKm(
  storeCoords: GpsCoordinates | null | undefined,
  customerCoords: GpsCoordinates | null | undefined,
  trackedRouteKm?: number | null
): number {
  const origin = storeCoords ?? DEFAULT_STORE_PICKUP_COORDS;
  let straightKm = 0;

  if (
    customerCoords &&
    Number.isFinite(customerCoords.lat) &&
    Number.isFinite(customerCoords.lng)
  ) {
    straightKm = haversineDistanceKm(
      origin.lat,
      origin.lng,
      customerCoords.lat,
      customerCoords.lng
    );
  }

  const tracked =
    typeof trackedRouteKm === 'number' && Number.isFinite(trackedRouteKm) && trackedRouteKm > 0
      ? trackedRouteKm
      : 0;

  const chosenKm = Math.max(straightKm, tracked);
  if (!Number.isFinite(chosenKm) || chosenKm <= 0) {
    return 0;
  }
  return Number(chosenKm.toFixed(1));
}

/**
 * Resolves start-to-end distance for an OrderRecord (using persisted `distanceKm` if present,
 * otherwise computing via Haversine from store coordinates to customer drop-off pin).
 */
export function resolveOrderDistanceKm(
  order: Pick<OrderRecord, 'distanceKm' | 'gps' | 'location'>,
  rates: DriverRateConfig = DEFAULT_DRIVER_RATE_CONFIG,
  trackedRouteKm?: number | null
): number {
  if (
    typeof trackedRouteKm !== 'number' &&
    typeof order.distanceKm === 'number' &&
    Number.isFinite(order.distanceKm) &&
    order.distanceKm > 0
  ) {
    return Number(order.distanceKm.toFixed(1));
  }

  const storeCoords: GpsCoordinates = {
    lat: rates.storeLat ?? DEFAULT_STORE_PICKUP_COORDS.lat,
    lng: rates.storeLng ?? DEFAULT_STORE_PICKUP_COORDS.lng,
  };
  const customerCoords = resolveOrderCustomerLocation(order);
  return calculateStartToEndDistanceKm(storeCoords, customerCoords, trackedRouteKm);
}

/**
 * Calculates driver fee per order in IQD from admin-configurable rates, rounded to nearest 250 IQD.
 * Applies `fastArrivalBonusIqd` when delivered in less time than the target duration.
 */
export function calculateDriverFeeIqd(
  distanceKm: number,
  deliveredFasterThanTarget: boolean,
  rates: DriverRateConfig = DEFAULT_DRIVER_RATE_CONFIG
): number {
  const safeRates = normalizeDriverRateConfig(rates);
  const safeKm = Math.max(0, Number.isFinite(distanceKm) ? distanceKm : 0);
  const rawFee =
    safeRates.baseFeeIqd +
    safeRates.perKmRateIqd * safeKm +
    (deliveredFasterThanTarget ? safeRates.fastArrivalBonusIqd : 0);
  return roundToNearest250Iqd(rawFee);
}

/**
 * Computes deterministic trip duration, early/delay variance, timing status, and fee per order.
 */
export function computeTripTelemetry(params: {
  pickedUpAtMs: number;
  deliveredAtMs: number;
  distanceKm: number;
  rates?: Partial<DriverRateConfig> | null;
  targetDurationMinutes?: number;
}): TripTelemetryResult {
  const safeRates = normalizeDriverRateConfig(params.rates);
  const targetDurationMinutes =
    typeof params.targetDurationMinutes === 'number' &&
    Number.isFinite(params.targetDurationMinutes) &&
    params.targetDurationMinutes > 0
      ? Math.round(params.targetDurationMinutes)
      : safeRates.targetDurationMinutes;

  const durationRawMs = params.deliveredAtMs - params.pickedUpAtMs;
  const actualDurationMinutes = Math.max(1, Math.round(durationRawMs / 60_000));
  const timeVarianceMinutes = actualDurationMinutes - targetDurationMinutes;

  const isDelayed = timeVarianceMinutes > 0;
  const earlyMinutes = isDelayed ? 0 : Math.abs(timeVarianceMinutes);
  const delayMinutes = isDelayed ? timeVarianceMinutes : 0;
  const timingStatus: DriverTimingStatus = isDelayed ? 'Delayed' : 'Early / On-Time';
  const excelTimingStatus: ExcelTimingStatus =
    timeVarianceMinutes < 0
      ? 'Less Time / Fast'
      : timeVarianceMinutes === 0
        ? 'On Time'
        : 'Delayed';

  const safeDistanceKm = Number(
    Math.max(0, Number.isFinite(params.distanceKm) ? params.distanceKm : 0).toFixed(1)
  );
  const feePerOrderIqd = calculateDriverFeeIqd(
    safeDistanceKm,
    timeVarianceMinutes < 0,
    safeRates
  );

  return {
    actualDurationMinutes,
    targetDurationMinutes,
    timeVarianceMinutes,
    earlyMinutes,
    delayMinutes,
    timingStatus,
    excelTimingStatus,
    distanceKm: safeDistanceKm,
    feePerOrderIqd,
  };
}

/**
 * Resolves full telemetry for a completed OrderRecord (preferring persisted values and
 * deterministically deriving any missing fields from timestamps & coordinates).
 */
export function resolveCompletedOrderTelemetry(
  order: OrderRecord,
  rates: DriverRateConfig = DEFAULT_DRIVER_RATE_CONFIG
): TripTelemetryResult {
  const safeRates = normalizeDriverRateConfig(rates);
  const distanceKm = resolveOrderDistanceKm(order, safeRates);
  const pickedUpAtMs =
    typeof order.pickedUpAtMs === 'number' && order.pickedUpAtMs > 0
      ? order.pickedUpAtMs
      : order.createdAtMs;
  const deliveredAtMs =
    typeof order.deliveredAtMs === 'number' && order.deliveredAtMs > 0
      ? order.deliveredAtMs
      : Math.max(pickedUpAtMs + 60_000, order.updatedAtMs);

  const computed = computeTripTelemetry({
    pickedUpAtMs,
    deliveredAtMs,
    distanceKm,
    rates: safeRates,
    targetDurationMinutes: order.targetDurationMinutes ?? safeRates.targetDurationMinutes,
  });

  const actualDurationMinutes =
    typeof order.actualDurationMinutes === 'number' && order.actualDurationMinutes > 0
      ? Math.round(order.actualDurationMinutes)
      : computed.actualDurationMinutes;
  const targetDurationMinutes =
    typeof order.targetDurationMinutes === 'number' && order.targetDurationMinutes > 0
      ? Math.round(order.targetDurationMinutes)
      : computed.targetDurationMinutes;
  const timeVarianceMinutes =
    typeof order.timeVarianceMinutes === 'number'
      ? Math.round(order.timeVarianceMinutes)
      : actualDurationMinutes - targetDurationMinutes;

  const isDelayed = timeVarianceMinutes > 0;
  const earlyMinutes =
    typeof order.earlyMinutes === 'number'
      ? Math.max(0, Math.round(order.earlyMinutes))
      : isDelayed
        ? 0
        : Math.abs(timeVarianceMinutes);
  const delayMinutes =
    typeof order.delayMinutes === 'number'
      ? Math.max(0, Math.round(order.delayMinutes))
      : isDelayed
        ? timeVarianceMinutes
        : 0;
  const timingStatus: DriverTimingStatus =
    order.timingStatus === 'Delayed' || order.timingStatus === 'Early / On-Time'
      ? order.timingStatus
      : isDelayed
        ? 'Delayed'
        : 'Early / On-Time';
  const excelTimingStatus: ExcelTimingStatus =
    timeVarianceMinutes < 0
      ? 'Less Time / Fast'
      : timeVarianceMinutes === 0
        ? 'On Time'
        : 'Delayed';
  const feePerOrderIqd =
    typeof order.feePerOrderIqd === 'number' && order.feePerOrderIqd >= 0
      ? Math.round(order.feePerOrderIqd)
      : calculateDriverFeeIqd(distanceKm, timeVarianceMinutes < 0, safeRates);

  return {
    actualDurationMinutes,
    targetDurationMinutes,
    timeVarianceMinutes,
    earlyMinutes,
    delayMinutes,
    timingStatus,
    excelTimingStatus,
    distanceKm,
    feePerOrderIqd,
  };
}

/**
 * Formats a live running stopwatch ("HH:MM:SS") and early/delay indicator from pickup timestamp.
 */
export function computeLiveElapsedState(
  pickedUpAtMs: number | null | undefined,
  targetDurationMinutes: number = DEFAULT_DRIVER_RATE_CONFIG.targetDurationMinutes,
  nowMs: number = Date.now()
): LiveElapsedTimerState {
  const safeTarget = Math.max(1, Math.round(targetDurationMinutes || 35));
  const startMs =
    typeof pickedUpAtMs === 'number' && Number.isFinite(pickedUpAtMs) && pickedUpAtMs > 0
      ? pickedUpAtMs
      : nowMs;
  const elapsedSeconds = Math.max(0, Math.floor((nowMs - startMs) / 1000));
  const hours = Math.floor(elapsedSeconds / 3600);
  const mins = Math.floor((elapsedSeconds % 3600) / 60);
  const secs = elapsedSeconds % 60;
  const formattedClock = [hours, mins, secs]
    .map((part) => String(part).padStart(2, '0'))
    .join(':');

  const elapsedMinutes = Math.floor(elapsedSeconds / 60);
  const diff = elapsedMinutes - safeTarget;
  const isDelayed = diff > 0;
  const minutesRemainingOrDelay = isDelayed ? diff : Math.max(0, safeTarget - elapsedMinutes);

  return {
    elapsedSeconds,
    elapsedMinutes,
    formattedClock,
    isDelayed,
    minutesRemainingOrDelay,
  };
}

/**
 * Filters completed ('Delivered') orders by the selected report date range.
 */
export function filterCompletedTripsByRange(
  orders: OrderRecord[],
  range: DriverReportRange,
  nowMs: number = Date.now()
): OrderRecord[] {
  const delivered = orders.filter((o) => o.status === 'Delivered');
  if (range === 'all') {
    return delivered.sort(
      (a, b) => (b.deliveredAtMs ?? b.updatedAtMs) - (a.deliveredAtMs ?? a.updatedAtMs)
    );
  }

  const now = new Date(nowMs);
  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    0,
    0,
    0,
    0
  ).getTime();

  let cutoffMs = startOfToday;
  if (range === 'week') {
    cutoffMs = startOfToday - 6 * 24 * 60 * 60 * 1000;
  } else if (range === 'month') {
    cutoffMs = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0).getTime();
  }

  return delivered
    .filter((o) => (o.deliveredAtMs ?? o.updatedAtMs ?? o.createdAtMs) >= cutoffMs)
    .sort((a, b) => (b.deliveredAtMs ?? b.updatedAtMs) - (a.deliveredAtMs ?? a.updatedAtMs));
}

/**
 * Computes aggregated scorecard metrics for the top live driver KPI bar and Excel Summary sheet.
 */
export function computeDriverScorecard(
  orders: OrderRecord[],
  rates: DriverRateConfig = DEFAULT_DRIVER_RATE_CONFIG,
  range: DriverReportRange = 'all',
  nowMs: number = Date.now()
): DriverScorecardStats {
  const scoped = filterCompletedTripsByRange(orders, range, nowMs);
  if (scoped.length === 0) {
    return {
      ordersDone: 0,
      totalDistanceKm: 0,
      earnedFeesIqd: 0,
      fastOrOnTimeCount: 0,
      earlyCount: 0,
      delayedCount: 0,
      onTimePercent: 100,
      averageDurationMinutes: 0,
    };
  }

  let totalDistance = 0;
  let earnedFeesIqd = 0;
  let totalDurationMins = 0;
  let fastOrOnTimeCount = 0;
  let earlyCount = 0;
  let delayedCount = 0;

  for (const order of scoped) {
    const telemetry = resolveCompletedOrderTelemetry(order, rates);
    totalDistance += telemetry.distanceKm;
    earnedFeesIqd += telemetry.feePerOrderIqd;
    totalDurationMins += telemetry.actualDurationMinutes;
    if (telemetry.timingStatus === 'Delayed') {
      delayedCount += 1;
    } else {
      fastOrOnTimeCount += 1;
      if (telemetry.timeVarianceMinutes < 0) {
        earlyCount += 1;
      }
    }
  }

  return {
    ordersDone: scoped.length,
    totalDistanceKm: Number(totalDistance.toFixed(1)),
    earnedFeesIqd: Math.round(earnedFeesIqd),
    fastOrOnTimeCount,
    earlyCount,
    delayedCount,
    onTimePercent: Math.round((fastOrOnTimeCount / scoped.length) * 100),
    averageDurationMinutes: Math.round(totalDurationMins / scoped.length),
  };
}

/**
 * Normalizes a phone number or driver ID into a clean Firestore document ID / comparison key.
 */
export function normalizeDriverIdentifier(input: string): string {
  const trimmed = input.trim().toLowerCase();
  if (!trimmed) return '';
  // Convert Arabic-Indic / Persian numerals to ASCII digits
  const ascii = trimmed.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(
    /[۰-۹]/g,
    (d) => String(d.charCodeAt(0) - 0x06f0)
  );
  const digitsOnly = ascii.replace(/\D/g, '');
  if (digitsOnly.length >= 9) {
    if (digitsOnly.startsWith('964')) return digitsOnly;
    if (digitsOnly.startsWith('0')) return `964${digitsOnly.slice(1)}`;
    return `964${digitsOnly}`;
  }
  return ascii.replace(/[^a-z0-9_-]/g, '');
}

/**
 * Normalizes a 4-digit driver PIN (supporting Arabic/Kurdish numerals).
 */
export function normalizeDriverPin(pin: string): string {
  return pin
    .trim()
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/\D/g, '')
    .slice(0, 4);
}

/**
 * Matches a driver account by phone/ID/code and exact 4-digit PIN.
 */
export function matchDriverCredentials(
  drivers: DriverAccountRecord[],
  phoneOrId: string,
  pin: string
): DriverAccountRecord | null {
  const normalizedInput = normalizeDriverIdentifier(phoneOrId);
  const cleanPin = normalizeDriverPin(pin);
  if (!normalizedInput || cleanPin.length !== 4) return null;

  for (const driver of drivers) {
    if (!driver.isActive) continue;
    const candidateKeys = [
      normalizeDriverIdentifier(driver.id),
      normalizeDriverIdentifier(driver.phoneNormalized),
      normalizeDriverIdentifier(driver.phone),
      normalizeDriverIdentifier(driver.driverCode),
    ].filter(Boolean);

    if (
      candidateKeys.includes(normalizedInput) &&
      normalizeDriverPin(driver.pin) === cleanPin
    ) {
      return driver;
    }
  }

  return null;
}
