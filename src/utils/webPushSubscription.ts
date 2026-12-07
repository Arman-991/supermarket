import type {
  Language,
  OrderDepartmentId,
  OrderRecord,
  WebPushSubscriptionJSON,
} from '../types/grocery';
import { buildDepartmentDeliveredMessage } from './departmentsLogic';

const PUSH_SUBSCRIPTION_STORAGE_KEY = 'snap_market_web_push_subscription_v1';
const NETLIFY_SEND_PUSH_ENDPOINT = '/.netlify/functions/send-push';
const MAX_ENDPOINT_LENGTH = 1000;
const MAX_P256DH_LENGTH = 256;
const MAX_AUTH_LENGTH = 128;

/**
 * Converts a URL-safe base64 VAPID public key string into a Uint8Array
 * suitable for `pushManager.subscribe({ applicationServerKey })`.
 */
export function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const trimmed = base64String.trim();
  const padding = '='.repeat((4 - (trimmed.length % 4)) % 4);
  const base64 = (trimmed + padding).replace(/-/g, '+').replace(/_/g, '/');

  if (typeof atob === 'function') {
    const rawData = atob(base64);
    const outputArray = new Uint8Array(rawData.length);
    for (let i = 0; i < rawData.length; i += 1) {
      outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
  }

  // Node.js fallback for tests / SSR
  const buf = Buffer.from(base64, 'base64');
  return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
}

/**
 * Validates and normalizes a Web Push subscription object so it strictly matches
 * the Firestore schema and security rules.
 */
export function sanitizePushSubscription(
  raw: unknown
): WebPushSubscriptionJSON | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as {
    endpoint?: unknown;
    expirationTime?: unknown;
    keys?: { p256dh?: unknown; auth?: unknown };
  };

  if (typeof candidate.endpoint !== 'string') return null;
  const endpoint = candidate.endpoint.trim();
  if (
    !endpoint.startsWith('https://') ||
    endpoint.length > MAX_ENDPOINT_LENGTH
  ) {
    return null;
  }

  if (!candidate.keys || typeof candidate.keys !== 'object') return null;
  const p256dh =
    typeof candidate.keys.p256dh === 'string'
      ? candidate.keys.p256dh.trim()
      : '';
  const auth =
    typeof candidate.keys.auth === 'string' ? candidate.keys.auth.trim() : '';

  if (
    !p256dh ||
    p256dh.length > MAX_P256DH_LENGTH ||
    !auth ||
    auth.length > MAX_AUTH_LENGTH
  ) {
    return null;
  }

  const expirationTime =
    typeof candidate.expirationTime === 'number' &&
    Number.isFinite(candidate.expirationTime)
      ? candidate.expirationTime
      : null;

  return {
    endpoint,
    expirationTime,
    keys: {
      p256dh,
      auth,
    },
  };
}

export function getSavedPushSubscription(): WebPushSubscriptionJSON | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(PUSH_SUBSCRIPTION_STORAGE_KEY);
    if (!raw) return null;
    return sanitizePushSubscription(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function savePushSubscriptionLocally(
  raw: unknown
): WebPushSubscriptionJSON | null {
  const clean = sanitizePushSubscription(raw);
  if (!clean) return null;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(
        PUSH_SUBSCRIPTION_STORAGE_KEY,
        JSON.stringify(clean)
      );
    } catch {
      // ignore storage quota errors
    }
  }
  return clean;
}

/**
 * Ensures the browser has an active Web PushManager subscription bound to
 * `VITE_VAPID_PUBLIC_KEY`, persists `subscription.toJSON()` to `localStorage`,
 * and returns the sanitized subscription object.
 */
export async function ensureWebPushSubscription(options?: {
  requestPermission?: boolean;
}): Promise<WebPushSubscriptionJSON | null> {
  if (
    typeof window === 'undefined' ||
    !('serviceWorker' in navigator) ||
    !('PushManager' in window) ||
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

    const existingReg = await navigator.serviceWorker.getRegistration('/');
    if (!existingReg) {
      await navigator.serviceWorker
        .register('/sw.js', { scope: '/' })
        .catch(() => undefined);
    }

    const registration = await Promise.race([
      navigator.serviceWorker.ready,
      new Promise<null>((resolve) =>
        window.setTimeout(() => resolve(null), 4000)
      ),
    ]);

    if (!registration || !registration.pushManager) {
      return getSavedPushSubscription();
    }

    let subscription = await registration.pushManager.getSubscription();

    if (!subscription) {
      const vapidPublicKey = (
        import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined
      )?.trim();
      if (!vapidPublicKey) {
        return getSavedPushSubscription();
      }
      const applicationServerKey = urlBase64ToUint8Array(vapidPublicKey);
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: applicationServerKey as BufferSource,
      });
    }

    if (!subscription) {
      return getSavedPushSubscription();
    }

    const json =
      typeof subscription.toJSON === 'function'
        ? subscription.toJSON()
        : subscription;
    return savePushSubscriptionLocally(json);
  } catch (err) {
    console.warn(
      'Web Push subscription skipped:',
      err instanceof Error ? err.message : err
    );
    return getSavedPushSubscription();
  }
}

export interface OrderArrivedPushPayload {
  title: string;
  body: string;
  lang: Language;
  departmentId: OrderDepartmentId;
  orderId: string;
  savings: number;
  url: string;
}

/**
 * Builds the localized "Order Arrived" Web Push title & body using the order's
 * saved language (or fallback language) and department meaning.
 */
export function buildOrderArrivedPushPayload(
  order: Pick<
    OrderRecord,
    'orderNumber' | 'departmentId' | 'totalSavings' | 'customerLanguage'
  >,
  fallbackLanguage: Language = 'en'
): OrderArrivedPushPayload {
  const lang: Language =
    order.customerLanguage === 'ku' ||
    order.customerLanguage === 'ar' ||
    order.customerLanguage === 'en'
      ? order.customerLanguage
      : fallbackLanguage;

  const departmentId: OrderDepartmentId = order.departmentId || 'grocery';
  const savings = Math.max(0, Math.round(order.totalSavings || 0));

  if (order.departmentId) {
    const deptMsg = buildDepartmentDeliveredMessage({
      departmentId,
      lang,
      orderId: order.orderNumber,
      savings,
    });
    return {
      title: deptMsg.title,
      body: deptMsg.body,
      lang,
      departmentId,
      orderId: order.orderNumber,
      savings,
      url: `/?tab=orders&delivered=${encodeURIComponent(order.orderNumber)}`,
    };
  }

  if (lang === 'ku') {
    return {
      title: 'داواکاری گەیشت',
      body: 'کاڵاکانت گەیشتن!',
      lang,
      departmentId,
      orderId: order.orderNumber,
      savings,
      url: `/?tab=orders&delivered=${encodeURIComponent(order.orderNumber)}`,
    };
  }
  if (lang === 'ar') {
    return {
      title: 'وصل الطلب',
      body: 'وصلت أغراضك الآن!',
      lang,
      departmentId,
      orderId: order.orderNumber,
      savings,
      url: `/?tab=orders&delivered=${encodeURIComponent(order.orderNumber)}`,
    };
  }
  return {
    title: 'Supermarket',
    body: 'Your items have arrived!',
    lang: 'en',
    departmentId,
    orderId: order.orderNumber,
    savings,
    url: `/?tab=orders&delivered=${encodeURIComponent(order.orderNumber)}`,
  };
}

export interface AdminWebPushResult {
  status: 'sent' | 'no_subscription' | 'failed';
  error?: string;
}

/**
 * Sends a background Web Push notification via our Netlify Function
 * `POST /.netlify/functions/send-push` when an Admin marks an order as arrived/delivered.
 */
export async function sendAdminOrderArrivedWebPush(params: {
  order: OrderRecord;
  fallbackLanguage: Language;
}): Promise<AdminWebPushResult> {
  const subscription = sanitizePushSubscription(params.order.pushSubscription);
  if (!subscription) {
    return { status: 'no_subscription' };
  }

  const message = buildOrderArrivedPushPayload(
    params.order,
    params.fallbackLanguage
  );

  try {
    const response = await fetch(NETLIFY_SEND_PUSH_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        subscription,
        title: message.title,
        body: message.body,
        url: message.url,
        departmentId: message.departmentId,
        orderId: message.orderId,
        savings: message.savings,
        lang: message.lang,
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
          : 'Could not reach /.netlify/functions/send-push',
    };
  }
}
