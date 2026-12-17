import type { Language, OrderDepartmentId, OrderRecord } from '../types/grocery';

export interface OneSignalPushSubscriptionApi {
  id?: string | null;
  optedIn?: boolean | null;
  optIn: () => Promise<void>;
  optOut?: () => Promise<void>;
  addEventListener?: (event: 'change', listener: () => void) => void;
}

export interface OneSignalSdkV16 {
  init: (options: {
    appId: string;
    serviceWorkerPath?: string;
    serviceWorkerParam?: { scope: string };
    allowLocalhostAsSecureOrigin?: boolean;
  }) => Promise<void>;
  login: (externalId: string) => Promise<void>;
  logout?: () => Promise<void>;
  Notifications: {
    permission?: boolean;
    permissionNative?: NotificationPermission;
    requestPermission: () => Promise<void>;
  };
  User?: {
    PushSubscription?: OneSignalPushSubscriptionApi;
  };
}

type OneSignalDeferredCallback = (OneSignal: OneSignalSdkV16) => void | Promise<void>;

declare global {
  interface Window {
    OneSignalDeferred?: OneSignalDeferredCallback[];
  }
}

export interface OneSignalPushStatus {
  permission: NotificationPermission;
  optedIn: boolean;
  subscriptionId: string | null;
  pushEnabled: boolean;
}

export interface DeliveredPushRequestBody {
  userId: string;
  subscriptionId?: string;
  orderId: string;
  departmentId: OrderDepartmentId;
  savings: number;
  lang: Language;
}

export interface DeliveredPushSendResult {
  ok: boolean;
  status: 'sent' | 'not_configured' | 'no_user' | 'error';
  httpStatus?: number;
  id?: string;
  error?: string;
  onesignal?: unknown;
}

const DELIVERED_PUSH_ENDPOINT = '/.netlify/functions/send-delivered-push';
const SUBSCRIPTION_ID_STORAGE_KEY = 'suppermart_onesignal_sub_id_v1';
const LEGACY_SUBSCRIPTION_ID_STORAGE_KEY = 'snap_market_onesignal_sub_id_v1';

const ALLOWED_DEPARTMENTS = new Set<OrderDepartmentId>([
  'grocery',
  'pharmacy',
  'flowers-gifts',
  'cosmetics',
  'home',
  'food-restaurants',
  'sweets-nuts',
  'clothes',
  'baby-toys',
  'pet-shop',
  'electronics',
  'mobile-cards',
  'mixed',
]);

export const OFFICIAL_ONESIGNAL_APP_ID = '808d45e0-d4ca-4f4f-833a-de863fedc127';
export const OFFICIAL_ONESIGNAL_ORIGIN = 'https://supermarket-bxpf.netlify.app';

let initializedAppId: string | null = null;
let lastLoggedInUid: string | null = null;

export function isOneSignalAllowedOrigin(explicitOrigin?: string): boolean {
  let allowedOrigin = OFFICIAL_ONESIGNAL_ORIGIN;
  try {
    const env = (import.meta as { env?: Record<string, string | undefined> }).env;
    const raw = env?.VITE_ONESIGNAL_ALLOWED_ORIGIN;
    if (typeof raw === 'string' && raw.trim()) {
      allowedOrigin = raw.trim().replace(/\/+$/, '');
    }
  } catch {
    // use default official origin
  }

  const candidate =
    typeof explicitOrigin === 'string'
      ? explicitOrigin.trim().replace(/\/+$/, '')
      : typeof window !== 'undefined' && window.location && typeof window.location.origin === 'string'
        ? window.location.origin.trim().replace(/\/+$/, '')
        : '';

  // Allow unit tests where synthetic window has no location.origin
  if (!candidate) return true;
  return candidate === allowedOrigin;
}

export function getOneSignalAppId(): string {
  try {
    const env = (import.meta as { env?: Record<string, string | undefined> }).env;
    const raw = env?.VITE_ONESIGNAL_APP_ID;
    if (typeof raw === 'string' && raw.trim()) {
      return raw.trim();
    }
    return OFFICIAL_ONESIGNAL_APP_ID;
  } catch {
    return OFFICIAL_ONESIGNAL_APP_ID;
  }
}

export function hasInlineHtmlOneSignalInit(): boolean {
  if (typeof document === 'undefined' || !document.scripts) return false;
  try {
    return Array.from(document.scripts).some((script) =>
      Boolean(script.textContent && script.textContent.includes('OneSignal.init('))
    );
  } catch {
    return false;
  }
}

export function sanitizeOneSignalUserId(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 128 || /[\r\n\t\s]/.test(trimmed)) {
    return null;
  }
  return trimmed;
}

export function sanitizeOneSignalSubscriptionId(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 128 || /[\r\n\t\s]/.test(trimmed)) {
    return null;
  }
  return trimmed;
}

export function getCachedOneSignalSubscriptionId(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return sanitizeOneSignalSubscriptionId(
      window.localStorage.getItem(SUBSCRIPTION_ID_STORAGE_KEY) ||
        window.localStorage.getItem(LEGACY_SUBSCRIPTION_ID_STORAGE_KEY)
    );
  } catch {
    return null;
  }
}

export function cacheOneSignalSubscriptionId(id: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    const clean = sanitizeOneSignalSubscriptionId(id);
    if (clean) {
      window.localStorage.setItem(SUBSCRIPTION_ID_STORAGE_KEY, clean);
    }
  } catch {
    // ignore storage quota errors
  }
}

function getBrowserPermission(): NotificationPermission {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'denied';
  }
  return Notification.permission;
}

function readSdkSubscriptionSnapshot(OneSignal: OneSignalSdkV16): OneSignalPushStatus {
  const pushSub = OneSignal.User?.PushSubscription;
  const subscriptionId = sanitizeOneSignalSubscriptionId(pushSub?.id);
  if (subscriptionId) {
    cacheOneSignalSubscriptionId(subscriptionId);
  }
  const nativePerm =
    OneSignal.Notifications?.permissionNative ||
    (OneSignal.Notifications?.permission ? 'granted' : getBrowserPermission());
  const optedIn = Boolean(pushSub?.optedIn) || nativePerm === 'granted';
  const pushEnabled = Boolean(subscriptionId) && (Boolean(pushSub?.optedIn) || nativePerm === 'granted');

  return {
    permission: nativePerm,
    optedIn,
    subscriptionId: subscriptionId || (nativePerm === 'granted' ? getCachedOneSignalSubscriptionId() : null),
    pushEnabled: pushEnabled || (nativePerm === 'granted' && Boolean(getCachedOneSignalSubscriptionId())),
  };
}

export function buildDeliveredPushRequestBody(params: {
  order: OrderRecord & { shortId?: string; lang?: Language };
  fallbackLanguage: Language;
}): DeliveredPushRequestBody | null {
  const userId = sanitizeOneSignalUserId(params.order.userId);
  const subscriptionId = sanitizeOneSignalSubscriptionId(
    params.order.oneSignalSubscriptionId
  );

  if (!userId && !subscriptionId) return null;

  const rawOrderId =
    params.order.shortId ||
    params.order.orderNumber ||
    params.order.id.slice(-5);
  const orderId = String(rawOrderId || '').trim().slice(0, 40);

  const deptCandidate = params.order.departmentId || 'grocery';
  const departmentId: OrderDepartmentId = ALLOWED_DEPARTMENTS.has(deptCandidate)
    ? deptCandidate
    : 'grocery';

  const langCandidate =
    params.order.lang || params.order.customerLanguage || params.fallbackLanguage || 'ku';
  const lang: Language =
    langCandidate === 'ku' || langCandidate === 'ar' || langCandidate === 'en'
      ? langCandidate
      : 'ku';

  const savingsNum = Number(params.order.totalSavings || 0);
  const savings =
    Number.isFinite(savingsNum) && savingsNum >= 0 ? Math.round(savingsNum) : 0;

  return {
    userId: userId || '',
    ...(subscriptionId ? { subscriptionId } : {}),
    orderId,
    departmentId,
    savings,
    lang,
  };
}

/**
 * Ensures OneSignal Web SDK v16 is ready in its isolated `/push/onesignal/` scope
 * without double-initializing when `index.html` already queued `OneSignal.init(...)`.
 */
export function initOneSignalWebPush(overrideAppId?: string): boolean {
  if (typeof window === 'undefined') return false;
  if (!overrideAppId && !isOneSignalAllowedOrigin()) return false;
  const appId = (overrideAppId ?? getOneSignalAppId()).trim();
  if (!appId) return false;
  if (initializedAppId === appId) return true;

  initializedAppId = appId;
  window.OneSignalDeferred = window.OneSignalDeferred || [];

  // index.html already calls OneSignal.init() with the official appId & isolated scope.
  // Avoid calling OneSignal.init() a second time; only sync the subscription snapshot.
  if (!overrideAppId && hasInlineHtmlOneSignalInit()) {
    window.OneSignalDeferred.push((OneSignal) => {
      try {
        readSdkSubscriptionSnapshot(OneSignal);
      } catch {
        // Non-fatal
      }
    });
    return true;
  }

  window.OneSignalDeferred.push(async (OneSignal) => {
    try {
      await OneSignal.init({
        appId,
      });
      readSdkSubscriptionSnapshot(OneSignal);
    } catch {
      // Non-fatal: app stays functional if OneSignal SDK cannot initialize on unsupported browsers
    }
  });
  return true;
}

/**
 * Associates the current Firebase Auth UID (including anonymous customer UIDs)
 * as OneSignal `external_id` so Netlify Functions can target this exact phone.
 */
export function loginOneSignalUser(
  uid: string | null | undefined,
  overrideAppId?: string
): boolean {
  if (typeof window === 'undefined') return false;
  const cleanUid = sanitizeOneSignalUserId(uid);
  if (!cleanUid) return false;

  const ready = initOneSignalWebPush(overrideAppId);
  if (!ready) return false;
  if (lastLoggedInUid === cleanUid) return true;

  lastLoggedInUid = cleanUid;
  window.OneSignalDeferred = window.OneSignalDeferred || [];
  window.OneSignalDeferred.push(async (OneSignal) => {
    try {
      await OneSignal.login(cleanUid);
      readSdkSubscriptionSnapshot(OneSignal);
    } catch {
      // Non-fatal: keep customer flow uninterrupted
    }
  });
  return true;
}

/**
 * Reads `OneSignal.User.PushSubscription.id` and `OneSignal.User.PushSubscription.optedIn`
 * together with `Notification.permission === 'granted'`.
 */
export async function getPushStatus(
  overrideAppId?: string
): Promise<OneSignalPushStatus> {
  const browserPerm = getBrowserPermission();
  const cachedSubId = getCachedOneSignalSubscriptionId();

  if (typeof window === 'undefined') {
    return {
      permission: 'denied',
      optedIn: false,
      subscriptionId: null,
      pushEnabled: false,
    };
  }

  const ready = initOneSignalWebPush(overrideAppId);
  if (!ready) {
    return {
      permission: browserPerm,
      optedIn: browserPerm === 'granted',
      subscriptionId: browserPerm === 'granted' ? cachedSubId : null,
      pushEnabled: browserPerm === 'granted' && Boolean(cachedSubId),
    };
  }

  return new Promise<OneSignalPushStatus>((resolve) => {
    let settled = false;
    const finish = (status: OneSignalPushStatus) => {
      if (settled) return;
      settled = true;
      resolve(status);
    };

    const timer = window.setTimeout(() => {
      const perm = getBrowserPermission();
      const subId = perm === 'granted' ? getCachedOneSignalSubscriptionId() : null;
      finish({
        permission: perm,
        optedIn: perm === 'granted',
        subscriptionId: subId,
        pushEnabled: perm === 'granted' && Boolean(subId),
      });
    }, 2500);

    window.OneSignalDeferred = window.OneSignalDeferred || [];
    window.OneSignalDeferred.push((OneSignal) => {
      window.clearTimeout(timer);
      finish(readSdkSubscriptionSnapshot(OneSignal));
    });
  });
}

/**
 * Subscribes to OneSignal PushSubscription changes so newly issued subscription IDs
 * are immediately captured and synced to Firestore.
 */
export function subscribeOneSignalPushChange(
  onChange: (status: OneSignalPushStatus) => void,
  overrideAppId?: string
): void {
  if (typeof window === 'undefined') return;
  const ready = initOneSignalWebPush(overrideAppId);
  if (!ready) return;

  window.OneSignalDeferred = window.OneSignalDeferred || [];
  window.OneSignalDeferred.push((OneSignal) => {
    try {
      onChange(readSdkSubscriptionSnapshot(OneSignal));
      OneSignal.User?.PushSubscription?.addEventListener?.('change', () => {
        onChange(readSdkSubscriptionSnapshot(OneSignal));
      });
    } catch {
      // ignore unsupported listener APIs
    }
  });
}

/**
 * Requests browser notification permission AND explicitly opts the device into
 * OneSignal PushSubscription (`OneSignal.Notifications.requestPermission()` +
 * `OneSignal.User.PushSubscription.optIn()`), returning the resulting status and ID.
 */
export async function enableOneSignalPush(
  overrideAppId?: string
): Promise<OneSignalPushStatus> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return {
      permission: 'denied',
      optedIn: false,
      subscriptionId: null,
      pushEnabled: false,
    };
  }

  if (Notification.permission === 'denied') {
    return {
      permission: 'denied',
      optedIn: false,
      subscriptionId: null,
      pushEnabled: false,
    };
  }

  const ready = initOneSignalWebPush(overrideAppId);
  if (!ready) {
    let perm: NotificationPermission = Notification.permission;
    if (perm === 'default') {
      try {
        perm = await Notification.requestPermission();
      } catch {
        perm = Notification.permission;
      }
    }
    const cached = perm === 'granted' ? getCachedOneSignalSubscriptionId() : null;
    return {
      permission: perm,
      optedIn: perm === 'granted',
      subscriptionId: cached,
      pushEnabled: perm === 'granted' && Boolean(cached),
    };
  }

  return new Promise<OneSignalPushStatus>((resolve) => {
    let settled = false;
    const finish = (status: OneSignalPushStatus) => {
      if (settled) return;
      settled = true;
      resolve(status);
    };

    const fallbackTimer = window.setTimeout(() => {
      if (settled) return;
      const runFallback = async () => {
        let perm = getBrowserPermission();
        if (perm === 'default') {
          try {
            perm = await Notification.requestPermission();
          } catch {
            perm = getBrowserPermission();
          }
        }
        const subId = perm === 'granted' ? getCachedOneSignalSubscriptionId() : null;
        finish({
          permission: perm,
          optedIn: perm === 'granted',
          subscriptionId: subId,
          pushEnabled: perm === 'granted' && Boolean(subId),
        });
      };
      void runFallback();
    }, 4500);

    window.OneSignalDeferred = window.OneSignalDeferred || [];
    window.OneSignalDeferred.push(async (OneSignal) => {
      try {
        await OneSignal.Notifications.requestPermission();
        if (OneSignal.User?.PushSubscription?.optIn) {
          await OneSignal.User.PushSubscription.optIn();
        }

        // Wait briefly for OneSignal to assign a subscription ID if permission was just granted
        let snap = readSdkSubscriptionSnapshot(OneSignal);
        if (snap.permission === 'granted' && !snap.subscriptionId) {
          for (let attempt = 0; attempt < 6; attempt += 1) {
            await new Promise((r) => window.setTimeout(r, 250));
            snap = readSdkSubscriptionSnapshot(OneSignal);
            if (snap.subscriptionId) break;
          }
        }

        window.clearTimeout(fallbackTimer);
        finish(snap);
      } catch {
        window.clearTimeout(fallbackTimer);
        let perm = getBrowserPermission();
        if (perm === 'default') {
          try {
            perm = await Notification.requestPermission();
          } catch {
            perm = getBrowserPermission();
          }
        }
        const subId = perm === 'granted' ? getCachedOneSignalSubscriptionId() : null;
        finish({
          permission: perm,
          optedIn: perm === 'granted',
          subscriptionId: subId,
          pushEnabled: perm === 'granted' && Boolean(subId),
        });
      }
    });
  });
}

export async function requestOneSignalPermission(
  overrideAppId?: string
): Promise<NotificationPermission> {
  const status = await enableOneSignalPush(overrideAppId);
  return status.permission;
}

/**
 * Resets module state (used only by unit tests).
 */
export function __resetOneSignalPushStateForTests(): void {
  initializedAppId = null;
  lastLoggedInUid = null;
}

/**
 * Calls the exact Netlify Function `/.netlify/functions/send-delivered-push`
 * when an Admin clicks "Mark as Delivered", passing both `userId` and `subscriptionId`
 * and surfacing the real OneSignal status/error if rejected.
 */
export async function sendAdminOrderDeliveredOneSignalPush(params: {
  order: OrderRecord & { shortId?: string; lang?: Language };
  fallbackLanguage: Language;
}): Promise<DeliveredPushSendResult> {
  const payload = buildDeliveredPushRequestBody(params);
  if (!payload) {
    return {
      ok: false,
      status: 'no_user',
      error: 'Order does not have a valid customer userId or OneSignal subscriptionId.',
    };
  }

  try {
    const response = await fetch(DELIVERED_PUSH_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const data = (await response.json().catch(() => ({}))) as {
      ok?: boolean;
      httpStatus?: number;
      id?: string;
      error?: string;
      onesignal?: unknown;
    };

    if (!response.ok || !data.ok) {
      const msg =
        data.error ||
        `Push endpoint returned HTTP ${data.httpStatus ?? response.status}`;
      const isNotConfigured =
        response.status === 500 &&
        /not configured|ONESIGNAL/i.test(msg);
      return {
        ok: false,
        status: isNotConfigured ? 'not_configured' : 'error',
        httpStatus: data.httpStatus ?? response.status,
        error: msg,
        onesignal: data.onesignal,
      };
    }

    return {
      ok: true,
      status: 'sent',
      httpStatus: data.httpStatus ?? response.status,
      id: data.id,
      onesignal: data.onesignal,
    };
  } catch (err) {
    return {
      ok: false,
      status: 'error',
      error:
        err instanceof Error
          ? err.message
          : 'Could not reach /.netlify/functions/send-delivered-push',
    };
  }
}

/**
 * Triggers a OneSignal pickup notification with driver name and computed ETA
 * when the driver taps "Confirm Pickup" on `/driver`.
 */
export async function sendDriverPickupOneSignalPush(params: {
  order: OrderRecord & { shortId?: string; lang?: Language };
  driverName: string;
  estimatedDeliveryMinutes: number;
  fallbackLanguage: Language;
  brandName?: string;
}): Promise<DeliveredPushSendResult> {
  const userId = sanitizeOneSignalUserId(params.order.userId);
  const subscriptionId = sanitizeOneSignalSubscriptionId(
    params.order.oneSignalSubscriptionId
  );

  if (!userId && !subscriptionId) {
    return {
      ok: false,
      status: 'no_user',
      error: 'Order does not have a valid customer userId or OneSignal subscriptionId.',
    };
  }

  const orderId = String(
    params.order.shortId || params.order.orderNumber || params.order.id.slice(-5)
  )
    .trim()
    .slice(0, 40);

  const langCandidate =
    params.order.lang || params.order.customerLanguage || params.fallbackLanguage || 'ku';
  const lang: Language =
    langCandidate === 'ku' || langCandidate === 'ar' || langCandidate === 'en'
      ? langCandidate
      : 'ku';

  try {
    const response = await fetch(DELIVERED_PUSH_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        eventType: 'pickup',
        userId: userId || '',
        ...(subscriptionId ? { subscriptionId } : {}),
        orderId,
        driverName: params.driverName.trim() || 'Suppermart Driver',
        estimatedDeliveryMinutes: Math.max(
          1,
          Math.round(params.estimatedDeliveryMinutes || 25)
        ),
        lang,
        ...(params.brandName ? { brandName: params.brandName } : {}),
      }),
    });

    const data = (await response.json().catch(() => ({}))) as {
      ok?: boolean;
      httpStatus?: number;
      id?: string;
      error?: string;
      onesignal?: unknown;
    };

    if (!response.ok || !data.ok) {
      const msg =
        data.error ||
        `Push endpoint returned HTTP ${data.httpStatus ?? response.status}`;
      const isNotConfigured =
        response.status === 500 && /not configured|ONESIGNAL/i.test(msg);
      return {
        ok: false,
        status: isNotConfigured ? 'not_configured' : 'error',
        httpStatus: data.httpStatus ?? response.status,
        error: msg,
        onesignal: data.onesignal,
      };
    }

    return {
      ok: true,
      status: 'sent',
      httpStatus: data.httpStatus ?? response.status,
      id: data.id,
      onesignal: data.onesignal,
    };
  } catch (err) {
    return {
      ok: false,
      status: 'error',
      error:
        err instanceof Error
          ? err.message
          : 'Could not reach /.netlify/functions/send-delivered-push',
    };
  }
}

/**
 * Notifies available drivers via OneSignal when a warehouse picker marks an order
 * as "Ready for Pickup". Never throws so warehouse completion remains fast.
 */
export async function sendWarehouseOrderReadyDriverPush(params: {
  orderNumber: string;
  itemCount: number;
  packerName: string;
  driverUserIds?: string[];
  lang?: Language;
  brandName?: string;
}): Promise<DeliveredPushSendResult> {
  const targetDrivers = (params.driverUserIds ?? [])
    .map((id) => sanitizeOneSignalUserId(id))
    .filter((id): id is string => Boolean(id));

  // Always include standard driver alias fallback so subscribed driver devices receive alerts
  const externalIds = Array.from(new Set([...targetDrivers, 'driver1', 'suppermart-drivers']));

  try {
    const response = await fetch(DELIVERED_PUSH_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        eventType: 'warehouse_ready',
        driverUserIds: externalIds,
        orderId: String(params.orderNumber || '').trim().slice(0, 40),
        itemCount: Math.max(0, Math.round(params.itemCount || 0)),
        packerName: String(params.packerName || '').trim().slice(0, 40),
        lang: params.lang || 'ku',
        brandName: params.brandName || 'Suppermart',
      }),
    });

    const data = (await response.json().catch(() => ({}))) as {
      ok?: boolean;
      httpStatus?: number;
      id?: string;
      error?: string;
      onesignal?: unknown;
    };

    if (!response.ok || !data.ok) {
      const msg =
        data.error ||
        `Push endpoint returned HTTP ${data.httpStatus ?? response.status}`;
      const isNotConfigured =
        response.status === 500 && /not configured|ONESIGNAL/i.test(msg);
      return {
        ok: false,
        status: isNotConfigured ? 'not_configured' : 'error',
        httpStatus: data.httpStatus ?? response.status,
        error: msg,
        onesignal: data.onesignal,
      };
    }

    return {
      ok: true,
      status: 'sent',
      httpStatus: data.httpStatus ?? response.status,
      id: data.id,
      onesignal: data.onesignal,
    };
  } catch (err) {
    return {
      ok: false,
      status: 'error',
      error:
        err instanceof Error
          ? err.message
          : 'Could not reach /.netlify/functions/send-delivered-push',
    };
  }
}

