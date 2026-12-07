import type { Language, OrderRecord } from '../types/grocery';

const FCM_WEB_PUSH_STORAGE_KEY = 'snap_market_fcm_web_push_token_v1';
const NETLIFY_DELIVERED_PUSH_ENDPOINT = '/.netlify/functions/send-delivered-push';
const MAX_TOKEN_LENGTH = 512;

/**
 * Validates and trims a Firebase Cloud Messaging Web Push token so it fits
 * safely within Firestore schema and security rules.
 */
export function sanitizeWebPushToken(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_TOKEN_LENGTH) return null;
  if (/[\r\n\t\s]/.test(trimmed)) return null;
  return trimmed;
}

export function getSavedFcmWebPushToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return sanitizeWebPushToken(
      window.localStorage.getItem(FCM_WEB_PUSH_STORAGE_KEY)
    );
  } catch {
    return null;
  }
}

export function saveFcmWebPushTokenLocally(raw: unknown): string | null {
  const clean = sanitizeWebPushToken(raw);
  if (!clean) return null;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(FCM_WEB_PUSH_STORAGE_KEY, clean);
    } catch {
      // ignore storage quota errors
    }
  }
  return clean;
}

/**
 * Requests (when permitted) and retrieves a real Firebase Cloud Messaging Web Push
 * token bound to `/sw.js` and `VITE_FIREBASE_VAPID_KEY`.
 * Safely returns cached token or null on unsupported browsers (e.g. non-installed iOS Safari).
 */
export async function ensureFcmWebPushToken(options?: {
  requestPermission?: boolean;
}): Promise<string | null> {
  if (
    typeof window === 'undefined' ||
    !('serviceWorker' in navigator) ||
    !('Notification' in window)
  ) {
    return null;
  }

  try {
    let permission = Notification.permission;
    if (permission === 'default' && options?.requestPermission) {
      permission = await Notification.requestPermission();
    }
    if (permission !== 'granted') {
      return null;
    }

    const vapidKey = (
      import.meta.env.VITE_FIREBASE_VAPID_KEY as string | undefined
    )?.trim();
    if (!vapidKey) {
      return getSavedFcmWebPushToken();
    }

    const [{ getMessaging, getToken, isSupported }, { app }] =
      await Promise.all([import('firebase/messaging'), import('../lib/firebase')]);

    const supported = await isSupported().catch(() => false);
    if (!supported) {
      return getSavedFcmWebPushToken();
    }

    const existingReg = await navigator.serviceWorker.getRegistration('/');
    if (!existingReg) {
      await navigator.serviceWorker
        .register('/sw.js', { scope: '/' })
        .catch(() => undefined);
    }

    const serviceWorkerRegistration = await Promise.race([
      navigator.serviceWorker.ready,
      new Promise<null>((resolve) =>
        window.setTimeout(() => resolve(null), 4000)
      ),
    ]);

    if (!serviceWorkerRegistration) {
      return getSavedFcmWebPushToken();
    }

    const messaging = getMessaging(app);
    const token = await getToken(messaging, {
      vapidKey,
      serviceWorkerRegistration,
    });

    const clean = saveFcmWebPushTokenLocally(token);
    return clean ?? getSavedFcmWebPushToken();
  } catch (err) {
    console.warn(
      'FCM Web Push token fetch skipped:',
      err instanceof Error ? err.message : err
    );
    return getSavedFcmWebPushToken();
  }
}

export interface DeliveredPushDispatchResult {
  status: 'sent' | 'no_token' | 'failed';
  error?: string;
}

/**
 * Sends a closed-app Firebase Cloud Messaging Order Delivered push via
 * `POST /.netlify/functions/send-delivered-push` when Admin marks an order Delivered.
 */
export async function sendAdminOrderDeliveredFcmPush(params: {
  order: OrderRecord;
  fallbackLanguage: Language;
}): Promise<DeliveredPushDispatchResult> {
  const token = sanitizeWebPushToken(
    params.order.customerPushToken || params.order.customerFcmToken
  );
  if (!token) {
    return { status: 'no_token' };
  }

  const lang: Language =
    params.order.customerLanguage === 'ku' ||
    params.order.customerLanguage === 'ar' ||
    params.order.customerLanguage === 'en'
      ? params.order.customerLanguage
      : params.fallbackLanguage;

  try {
    const response = await fetch(NETLIFY_DELIVERED_PUSH_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        token,
        orderId: params.order.orderNumber,
        departmentId: params.order.departmentId || 'grocery',
        savings: Math.max(0, Math.round(params.order.totalSavings || 0)),
        lang,
      }),
    });

    const data = (await response.json().catch(() => ({}))) as {
      ok?: boolean;
      error?: string;
    };

    if (!response.ok || data.ok === false) {
      return {
        status: 'failed',
        error: data.error || `HTTP ${response.status}`,
      };
    }

    return { status: 'sent' };
  } catch (err) {
    return {
      status: 'failed',
      error:
        err instanceof Error
          ? err.message
          : 'Could not reach /.netlify/functions/send-delivered-push',
    };
  }
}
