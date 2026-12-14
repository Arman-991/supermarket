import type { DriverLocation, GpsCoordinates, Language, OrderRecord } from '../types/grocery';

export const FALLBACK_ETA_MINUTES = 25;
export const MIN_ETA_MINUTES = 8;
export const MAX_ETA_MINUTES = 45;
export const ROAD_DISTANCE_FACTOR = 1.3;
export const CITY_MOTORCYCLE_SPEED_KMH = 25;
export const HANDOVER_BUFFER_MINUTES = 4;
export const DRIVER_GPS_THROTTLE_MS = 6000;

function isValidLatitude(lat: unknown): lat is number {
  return typeof lat === 'number' && Number.isFinite(lat) && lat >= -90 && lat <= 90;
}

function isValidLongitude(lng: unknown): lng is number {
  return typeof lng === 'number' && Number.isFinite(lng) && lng >= -180 && lng <= 180;
}

/**
 * Computes straight-line distance in kilometers between two GPS points using the Haversine formula.
 */
export function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371; // Earth radius in km
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Estimates city motorcycle delivery time in minutes from driver GPS to customer GPS.
 * Uses straight-line km * 1.3 road factor at 25 km/h average speed + 4 mins handover buffer,
 * clamped between 8 and 45 minutes. Falls back to 25 minutes if GPS coordinates are unavailable.
 */
export function calculateEtaMinutes(
  driverLat: number | null | undefined,
  driverLng: number | null | undefined,
  customerLat: number | null | undefined,
  customerLng: number | null | undefined
): number {
  if (
    !isValidLatitude(driverLat) ||
    !isValidLongitude(driverLng) ||
    !isValidLatitude(customerLat) ||
    !isValidLongitude(customerLng)
  ) {
    return FALLBACK_ETA_MINUTES;
  }

  const km = haversineDistanceKm(driverLat, driverLng, customerLat, customerLng);
  if (!Number.isFinite(km) || km < 0) {
    return FALLBACK_ETA_MINUTES;
  }

  const rawMinutes =
    Math.round(((km * ROAD_DISTANCE_FACTOR) / CITY_MOTORCYCLE_SPEED_KMH) * 60) +
    HANDOVER_BUFFER_MINUTES;
  return Math.max(MIN_ETA_MINUTES, Math.min(MAX_ETA_MINUTES, rawMinutes));
}

/**
 * Computes live countdown minutes remaining until estimatedArrivalAt.
 * Returns 0..MAX when arrival timestamp exists; otherwise falls back to estimatedDeliveryMinutes.
 */
export function computeRemainingEtaMinutes(
  estimatedArrivalAt: number | null | undefined,
  fallbackMinutes: number | null | undefined,
  nowMs: number = Date.now()
): number {
  if (
    typeof estimatedArrivalAt === 'number' &&
    Number.isFinite(estimatedArrivalAt) &&
    estimatedArrivalAt > 0
  ) {
    const diffMs = estimatedArrivalAt - nowMs;
    if (diffMs <= 0) return 1;
    return Math.max(1, Math.ceil(diffMs / 60_000));
  }

  if (
    typeof fallbackMinutes === 'number' &&
    Number.isFinite(fallbackMinutes) &&
    fallbackMinutes > 0
  ) {
    return Math.round(fallbackMinutes);
  }

  return FALLBACK_ETA_MINUTES;
}

/**
 * Formats an epoch ms timestamp into a crisp local clock time (e.g. "4:35 PM").
 */
export function formatEstimatedArrivalClock(
  estimatedArrivalAt: number | null | undefined,
  language: Language
): string {
  if (
    typeof estimatedArrivalAt !== 'number' ||
    !Number.isFinite(estimatedArrivalAt) ||
    estimatedArrivalAt <= 0
  ) {
    return '';
  }

  try {
    const locale = language === 'ar' ? 'ar-IQ' : 'en-US';
    return new Intl.DateTimeFormat(locale, {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(estimatedArrivalAt));
  } catch {
    const date = new Date(estimatedArrivalAt);
    const hours = date.getHours();
    const mins = String(date.getMinutes()).padStart(2, '0');
    const suffix = hours >= 12 ? 'PM' : 'AM';
    const h12 = hours % 12 || 12;
    return `${h12}:${mins} ${suffix}`;
  }
}

/**
 * Returns true if enough time (>= throttleMs, default 6000ms) has elapsed since last Firestore GPS write.
 */
export function shouldThrottleGpsWrite(
  lastWrittenAtMs: number,
  nowMs: number,
  throttleMs: number = DRIVER_GPS_THROTTLE_MS
): boolean {
  if (lastWrittenAtMs <= 0) return false;
  return nowMs - lastWrittenAtMs < throttleMs;
}

/**
 * Validates and sanitizes an incoming driverLocation object for Firestore / UI consumption.
 */
export function sanitizeDriverLocation(raw: unknown): DriverLocation | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as Record<string, unknown>;
  if (!isValidLatitude(candidate.lat) || !isValidLongitude(candidate.lng)) return null;

  const rawHeading = Number(candidate.heading ?? 0);
  const heading =
    Number.isFinite(rawHeading) && rawHeading >= 0 && rawHeading <= 360
      ? Math.round(rawHeading)
      : 0;
  const rawUpdatedAt = Number(candidate.updatedAt ?? Date.now());
  const updatedAt =
    Number.isFinite(rawUpdatedAt) && rawUpdatedAt > 0
      ? Math.round(rawUpdatedAt)
      : Date.now();

  return {
    lat: Number((candidate.lat as number).toFixed(6)),
    lng: Number((candidate.lng as number).toFixed(6)),
    heading,
    updatedAt,
  };
}

/**
 * Resolves customer destination GPS coordinates from either `order.location` or `order.gps`.
 */
export function resolveOrderCustomerLocation(
  order: Pick<OrderRecord, 'gps' | 'location'> | null | undefined
): GpsCoordinates | null {
  if (!order) return null;
  const candidate = order.location ?? order.gps ?? null;
  if (!candidate) return null;
  if (!isValidLatitude(candidate.lat) || !isValidLongitude(candidate.lng)) return null;
  return {
    lat: candidate.lat,
    lng: candidate.lng,
  };
}

/**
 * Builds localized pickup push copy sent when a driver confirms order pickup.
 */
export function buildPickupPushMessage(params: {
  driverName: string;
  estimatedDeliveryMinutes: number;
  orderNumber?: string;
  lang: Language;
  brandName?: string;
}): { title: string; body: string } {
  const safeDriver = params.driverName.trim() || 'Suppermart Driver';
  const safeMins = Math.max(1, Math.round(params.estimatedDeliveryMinutes || FALLBACK_ETA_MINUTES));
  const brand = (params.brandName || 'Suppermart').trim();
  const orderTag = params.orderNumber ? ` #${params.orderNumber}` : '';

  if (params.lang === 'ar') {
    return {
      title: `🛵 السائق في الطريق إليك${orderTag} — ${brand}`,
      body: `استلم السائق ${safeDriver} طلبك! الوصول المتوقع خلال ~${safeMins} دقيقة.`,
    };
  }

  if (params.lang === 'ku') {
    return {
      title: `🛵 شۆفێرەکەت لە ڕێگادایە${orderTag} — ${brand}`,
      body: `شۆفێرەکەت ${safeDriver} داواکارییەکەتی هەڵگرت! کاتی گەیشتن نزیکەی ~${safeMins} خولەکە.`,
    };
  }

  return {
    title: `🛵 Driver On the Way${orderTag} — ${brand}`,
    body: `Your driver ${safeDriver} picked up your order! Estimated arrival in ~${safeMins} mins.`,
  };
}
