import type { DriverLocation, GpsCoordinates, Language, OrderRecord } from '../types/grocery';

export const FALLBACK_ETA_MINUTES = 25;
export const MIN_ETA_MINUTES = 8;
export const MAX_ETA_MINUTES = 45;
export const ROAD_DISTANCE_FACTOR = 1.3;
export const CITY_MOTORCYCLE_SPEED_KMH = 25;
export const HANDOVER_BUFFER_MINUTES = 4;
export const DRIVER_GPS_THROTTLE_MS = 5000;
export const ARRIVAL_PROXIMITY_KM = 0.3;
export const LIVE_TRACKING_SPEED_KMH = 30;

function isValidLatitude(lat: unknown): lat is number {
  return typeof lat === 'number' && Number.isFinite(lat) && lat >= -90 && lat <= 90;
}

function isValidLongitude(lng: unknown): lng is number {
  return typeof lng === 'number' && Number.isFinite(lng) && lng >= -180 && lng <= 180;
}

const KURDISH_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'] as const;

export function formatLocalizedDigits(value: string | number, language: Language): string {
  const str = String(value);
  if (language !== 'ku') return str;
  return str.replace(/[0-9]/g, (digit) => KURDISH_DIGITS[Number(digit)] ?? digit);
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
 * Computes real-time Haversine distance (km) and city live ETA (mins at 30 km/h, min 1 min).
 */
export function computeLiveDistanceAndEta(
  driverLat: number | null | undefined,
  driverLng: number | null | undefined,
  customerLat: number | null | undefined,
  customerLng: number | null | undefined
): { liveDistanceKm: number; liveEtaMinutes: number } | null {
  if (
    !isValidLatitude(driverLat) ||
    !isValidLongitude(driverLng) ||
    !isValidLatitude(customerLat) ||
    !isValidLongitude(customerLng)
  ) {
    return null;
  }

  const rawKm = haversineDistanceKm(driverLat, driverLng, customerLat, customerLng);
  if (!Number.isFinite(rawKm) || rawKm < 0) return null;

  const liveDistanceKm = Math.min(500, Number(rawKm.toFixed(2)));
  const liveEtaMinutes = Math.min(
    300,
    Math.max(1, Math.round((liveDistanceKm / LIVE_TRACKING_SPEED_KMH) * 60))
  );
  return { liveDistanceKm, liveEtaMinutes };
}

/**
 * Returns true when the driver is within 300 meters (0.3 km) of the customer's pinned doorstep.
 */
export function isDriverWithinArrivalRadius(distanceKm: number | null | undefined): boolean {
  return (
    typeof distanceKm === 'number' &&
    Number.isFinite(distanceKm) &&
    distanceKm >= 0 &&
    distanceKm <= ARRIVAL_PROXIMITY_KM
  );
}

/**
 * Formats the primary low-data live distance & arrival status message in ku / ar / en.
 */
export function formatLiveDistanceStatus(
  distanceKm: number | null | undefined,
  etaMinutes: number | null | undefined,
  language: Language
): { isArrivingSoon: boolean; headline: string; shortBadge: string } {
  if (
    typeof distanceKm !== 'number' ||
    !Number.isFinite(distanceKm) ||
    distanceKm < 0
  ) {
    const fallbackMins = Math.max(1, Math.round(etaMinutes || FALLBACK_ETA_MINUTES));
    if (language === 'ku') {
      const m = formatLocalizedDigits(fallbackMins, 'ku');
      return {
        isArrivingSoon: false,
        headline: `شۆفێر بەڕێوەیە (~${m} خولەک)`,
        shortBadge: `~${m} خولەک`,
      };
    }
    if (language === 'ar') {
      return {
        isArrivingSoon: false,
        headline: `السائق في الطريق (~${fallbackMins} دقيقة)`,
        shortBadge: `~${fallbackMins} د`,
      };
    }
    return {
      isArrivingSoon: false,
      headline: `Driver is on the way (~${fallbackMins} mins)`,
      shortBadge: `~${fallbackMins} mins`,
    };
  }

  if (isDriverWithinArrivalRadius(distanceKm)) {
    const meters = Math.max(10, Math.round((distanceKm * 1000) / 10) * 10);
    if (language === 'ku') {
      const mStr = formatLocalizedDigits(meters, 'ku');
      return {
        isArrivingSoon: true,
        headline: `شۆفێر گەیشتە نزیک ماڵەکەت! (~${mStr} مەتر)`,
        shortBadge: `~${mStr} مەتر`,
      };
    }
    if (language === 'ar') {
      return {
        isArrivingSoon: true,
        headline: `السائق وصل بالقرب من موقعك! (~${meters} متر)`,
        shortBadge: `~${meters} متر`,
      };
    }
    return {
      isArrivingSoon: true,
      headline: `Driver is right beside your location! (~${meters} m)`,
      shortBadge: `~${meters} m`,
    };
  }

  const kmText = distanceKm < 10 ? distanceKm.toFixed(1) : Math.round(distanceKm).toString();
  const safeMins = Math.max(
    1,
    Math.round(
      typeof etaMinutes === 'number' && Number.isFinite(etaMinutes) && etaMinutes > 0
        ? etaMinutes
        : (distanceKm / LIVE_TRACKING_SPEED_KMH) * 60
    )
  );

  if (language === 'ku') {
    const k = formatLocalizedDigits(kmText, 'ku');
    const m = formatLocalizedDigits(safeMins, 'ku');
    return {
      isArrivingSoon: false,
      headline: `شۆفێر ${k} کم دوورە (~${m} خولەک)`,
      shortBadge: `${k} کم • ~${m} خ`,
    };
  }
  if (language === 'ar') {
    return {
      isArrivingSoon: false,
      headline: `السائق على بعد ${kmText} كم (~${safeMins} ${safeMins === 1 ? 'دقيقة' : 'دقائق'})`,
      shortBadge: `${kmText} كم • ~${safeMins} د`,
    };
  }
  return {
    isArrivingSoon: false,
    headline: `Driver is ${kmText} km away (~${safeMins} ${safeMins === 1 ? 'min' : 'mins'})`,
    shortBadge: `${kmText} km • ~${safeMins}m`,
  };
}

/**
 * Formats a compact relative "Updated Xs ago" string for low-data live telemetry.
 */
export function formatUpdatedAgo(
  updatedAtMs: number | null | undefined,
  nowMs: number,
  language: Language
): string {
  if (typeof updatedAtMs !== 'number' || !Number.isFinite(updatedAtMs) || updatedAtMs <= 0) {
    if (language === 'ku') return 'چاوەڕوانی GPS';
    if (language === 'ar') return 'بانتظار GPS';
    return 'Waiting for GPS';
  }
  const diffSec = Math.max(0, Math.floor((nowMs - updatedAtMs) / 1000));
  if (diffSec < 2) {
    if (language === 'ku') return 'ئێستا نوێکرایەوە';
    if (language === 'ar') return 'تم التحديث للتو';
    return 'Updated just now';
  }
  if (diffSec < 60) {
    if (language === 'ku') {
      return `پێش ${formatLocalizedDigits(diffSec, 'ku')} چرکە نوێکرایەوە`;
    }
    if (language === 'ar') {
      return `تم التحديث قبل ${diffSec} ثوانٍ`;
    }
    return `Updated ${diffSec}s ago`;
  }
  const mins = Math.floor(diffSec / 60);
  if (language === 'ku') {
    return `پێش ${formatLocalizedDigits(mins, 'ku')} خولەک نوێکرایەوە`;
  }
  if (language === 'ar') {
    return `تم التحديث قبل ${mins} دقيقة`;
  }
  return `Updated ${mins}m ago`;
}

/**
 * Computes delivery progress percentage (8..98) for the low-data text progress track.
 */
export function computeDeliveryProgressPercent(
  liveDistanceKm: number | null | undefined,
  initialDistanceKm: number | null | undefined
): number {
  if (typeof liveDistanceKm !== 'number' || !Number.isFinite(liveDistanceKm) || liveDistanceKm < 0) {
    return 35;
  }
  if (liveDistanceKm <= ARRIVAL_PROXIMITY_KM) {
    return Math.min(98, Math.max(88, Math.round(98 - (liveDistanceKm / ARRIVAL_PROXIMITY_KM) * 10)));
  }
  const baseline = Math.max(
    typeof initialDistanceKm === 'number' && Number.isFinite(initialDistanceKm) && initialDistanceKm > 0
      ? initialDistanceKm
      : 4.0,
    liveDistanceKm + 0.5,
    1.0
  );
  const ratio = 1 - liveDistanceKm / baseline;
  return Math.max(12, Math.min(88, Math.round(12 + ratio * 76)));
}

/**
 * Builds the 1-tap clipboard string for drivers to paste directly into Waze or any map app.
 */
export function buildDriverCopyLocationText(lat: number, lng: number): string {
  const latStr = lat.toFixed(5);
  const lngStr = lng.toFixed(5);
  return `${latStr}, ${lngStr} — https://maps.google.com/?q=${latStr},${lngStr}`;
}

/**
 * Builds direct Waze deep-link navigation URL.
 */
export function buildWazeNavigationUrl(lat: number, lng: number): string {
  return `https://waze.com/ul?ll=${lat.toFixed(6)},${lng.toFixed(6)}&navigate=yes`;
}

/**
 * Builds direct Google Maps turn-by-turn directions URL.
 */
export function buildGoogleMapsNavigationUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat.toFixed(6)},${lng.toFixed(6)}`;
}

const TRACKABLE_ACTIVE_STATUS_PRIORITY: Record<string, number> = {
  'On the Way': 5,
  Accepted: 4,
  'Ready for Pickup': 4,
  Bought: 4,
  Packing: 3,
  Confirmed: 3,
  Called: 2,
  Pending: 1,
  New: 1,
};

/**
 * Picks the highest-priority active order to highlight in the top LiveOrderTracker banner.
 */
export function selectPrimaryActiveOrderForTracker(orders: OrderRecord[]): OrderRecord | null {
  let best: OrderRecord | null = null;
  let bestPriority = 0;

  for (const order of orders) {
    const priority = TRACKABLE_ACTIVE_STATUS_PRIORITY[order.status] ?? 0;
    if (priority <= 0) continue;
    if (
      !best ||
      priority > bestPriority ||
      (priority === bestPriority && order.createdAtMs > best.createdAtMs)
    ) {
      best = order;
      bestPriority = priority;
    }
  }

  return best;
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
 * Returns true if less than throttleMs (default 5000ms) has elapsed since last Firestore GPS write.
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
