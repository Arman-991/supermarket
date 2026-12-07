import type { Language, OrderDepartmentId, OrderRecord } from '../types/grocery';

export interface OneSignalSdkV16 {
  init: (options: {
    appId: string;
    serviceWorkerPath: string;
    serviceWorkerParam: { scope: string };
    allowLocalhostAsSecureOrigin?: boolean;
  }) => Promise<void>;
  login: (externalId: string) => Promise<void>;
  logout?: () => Promise<void>;
  Notifications: {
    permission?: boolean;
    permissionNative?: NotificationPermission;
    requestPermission: () => Promise<void>;
  };
}

type OneSignalDeferredCallback = (OneSignal: OneSignalSdkV16) => void | Promise<void>;

declare global {
  interface Window {
    OneSignalDeferred?: OneSignalDeferredCallback[];
  }
}

export interface DeliveredPushRequestBody {
  userId: string;
  orderId: string;
  departmentId: OrderDepartmentId;
  savings: number;
  lang: Language;
}

export interface DeliveredPushSendResult {
  ok: boolean;
  status: 'sent' | 'not_configured' | 'no_user' | 'error';
  id?: string;
  error?: string;
}

const DELIVERED_PUSH_ENDPOINT = '/.netlify/functions/send-delivered-push';
const ALLOWED_DEPARTMENTS = new Set<OrderDepartmentId>([
  'grocery',
  'food-restaurants',
  'clothes',
  'cosmetics',
  'home',
  'electronics',
  'mixed',
]);

let initializedAppId: string | null = null;
let lastLoggedInUid: string | null = null;

export function getOneSignalAppId(): string {
  try {
    const env = (import.meta as { env?: Record<string, string | undefined> }).env;
    const raw = env?.VITE_ONESIGNAL_APP_ID;
    return typeof raw === 'string' ? raw.trim() : '';
  } catch {
    return '';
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

export function buildDeliveredPushRequestBody(params: {
  order: OrderRecord & { shortId?: string; lang?: Language };
  fallbackLanguage: Language;
}): DeliveredPushRequestBody | null {
  const userId = sanitizeOneSignalUserId(params.order.userId);
  if (!userId) return null;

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
    userId,
    orderId,
    departmentId,
    savings,
    lang,
  };
}

/**
 * Initializes OneSignal Web SDK v16 in an isolated `/push/onesignal/` scope
 * so its service worker never collides with the root PWA photo-caching `/sw.js`.
 */
export function initOneSignalWebPush(overrideAppId?: string): boolean {
  if (typeof window === 'undefined') return false;
  const appId = (overrideAppId ?? getOneSignalAppId()).trim();
  if (!appId) return false;
  if (initializedAppId === appId) return true;

  initializedAppId = appId;
  window.OneSignalDeferred = window.OneSignalDeferred || [];
  window.OneSignalDeferred.push(async (OneSignal) => {
    try {
      await OneSignal.init({
        appId,
        serviceWorkerPath: 'push/onesignal/OneSignalSDKWorker.js',
        serviceWorkerParam: { scope: '/push/onesignal/' },
        allowLocalhostAsSecureOrigin: true,
      });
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
    } catch {
      // Non-fatal: keep customer flow uninterrupted
    }
  });
  return true;
}

/**
 * Prompts for browser notification permission via OneSignal SDK v16 when configured
 * (falling back cleanly to standard `Notification.requestPermission()` if offline
 * or if `VITE_ONESIGNAL_APP_ID` is not yet configured).
 */
export async function requestOneSignalPermission(
  overrideAppId?: string
): Promise<NotificationPermission> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'denied';
  }

  if (Notification.permission === 'denied') {
    return 'denied';
  }

  const ready = initOneSignalWebPush(overrideAppId);
  if (!ready) {
    if (Notification.permission === 'granted') return 'granted';
    try {
      return await Notification.requestPermission();
    } catch {
      return Notification.permission;
    }
  }

  return new Promise<NotificationPermission>((resolve) => {
    let settled = false;
    const finish = (perm: NotificationPermission) => {
      if (settled) return;
      settled = true;
      resolve(perm);
    };

    // Guard against blocked/offline OneSignal CDN script so the UI button never hangs
    const fallbackTimer = window.setTimeout(() => {
      if (settled) return;
      if (Notification.permission === 'granted') {
        finish('granted');
        return;
      }
      void Notification.requestPermission()
        .then((perm) => finish(perm))
        .catch(() => finish(Notification.permission));
    }, 3500);

    window.OneSignalDeferred = window.OneSignalDeferred || [];
    window.OneSignalDeferred.push(async (OneSignal) => {
      try {
        await OneSignal.Notifications.requestPermission();
        window.clearTimeout(fallbackTimer);
        finish(
          OneSignal.Notifications.permissionNative ||
            (OneSignal.Notifications.permission ? 'granted' : Notification.permission)
        );
      } catch {
        window.clearTimeout(fallbackTimer);
        try {
          const perm =
            Notification.permission === 'default'
              ? await Notification.requestPermission()
              : Notification.permission;
          finish(perm);
        } catch {
          finish(Notification.permission);
        }
      }
    });
  });
}

/**
 * Resets module state (used only by unit tests).
 */
export function __resetOneSignalPushStateForTests(): void {
  initializedAppId = null;
  lastLoggedInUid = null;
}

/**
 * Calls the zero-dependency Netlify Function `/.netlify/functions/send-delivered-push`
 * when an Admin clicks "Mark as Delivered" so OneSignal delivers a closed-app push
 * notification to the customer's device via their Firebase UID (`external_id`).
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
      error: 'Order does not have a valid customer userId.',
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
      id?: string;
      error?: string;
    };

    if (!response.ok || !data.ok) {
      const msg = data.error || `Push endpoint returned HTTP ${response.status}`;
      const isNotConfigured =
        response.status === 500 &&
        /not configured|ONESIGNAL/i.test(msg);
      return {
        ok: false,
        status: isNotConfigured ? 'not_configured' : 'error',
        error: msg,
      };
    }

    return {
      ok: true,
      status: 'sent',
      id: data.id,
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
