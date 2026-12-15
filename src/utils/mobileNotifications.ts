/**
 * Cross-platform Service Worker registration and Android/PWA-safe notification helper.
 * Always displays notifications through ServiceWorkerRegistration.showNotification(...)
 * (never `new Notification(...)`) so Android browsers and TWA/APKs work reliably.
 */

const NOTIFICATION_ICON = '/icon-192.png';
const NOTIFICATION_BADGE = '/badge-96.png';

export function isIosDevice(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return false;
  }
  const ua = navigator.userAgent || '';
  return (
    /iPad|iPhone|iPod/i.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

export function isStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    nav.standalone === true ||
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches
  );
}

/**
 * Returns true when running on iOS Safari outside Home Screen standalone/fullscreen mode,
 * where Web Notifications require the user to add the app to their Home Screen first.
 */
export function isIosSafariNonStandalone(): boolean {
  return isIosDevice() && !isStandalonePwa();
}

export function registerAppServiceWorker(): void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return;
  }

  const register = () => {
    try {
      void navigator.serviceWorker
        .register('/OneSignalSDKWorker.js', { scope: '/' })
        .catch(() => {
          // Non-fatal: app works smoothly even if SW registration is blocked in private tabs
        });
    } catch {
      // Ignore unexpected browser restriction
    }
  };

  if (document.readyState === 'complete') {
    register();
  } else {
    window.addEventListener('load', register, { once: true });
  }
}

async function getReadyServiceWorkerRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }

  try {
    const existing = await navigator.serviceWorker.getRegistration('/');
    if (!existing) {
      await navigator.serviceWorker
        .register('/OneSignalSDKWorker.js', { scope: '/' })
        .catch(() => undefined);
    }

    const reg = await Promise.race([
      navigator.serviceWorker.ready,
      new Promise<null>((resolve) =>
        window.setTimeout(() => resolve(null), 3000)
      ),
    ]);
    return reg;
  } catch {
    return null;
  }
}

/**
 * Dispatches a notification exclusively via `navigator.serviceWorker.ready` ->
 * `reg.showNotification(...)` so Android Chrome, PWAs, and APKs display notifications
 * reliably without throwing `Illegal constructor` from `new Notification(...)`.
 */
export async function sendMobileNotification(
  title: string,
  body: string,
  tag?: string,
  url = '/'
): Promise<boolean> {
  try {
    if (
      typeof window === 'undefined' ||
      !('Notification' in window) ||
      Notification.permission !== 'granted'
    ) {
      return false;
    }

    const reg = await getReadyServiceWorkerRegistration();
    if (!reg || typeof reg.showNotification !== 'function') {
      return false;
    }

    const options: NotificationOptions & { vibrate?: number[] } = {
      body,
      icon: NOTIFICATION_ICON,
      badge: NOTIFICATION_BADGE,
      tag: tag || 'order-update',
      vibrate: [250, 100, 250],
      data: { url, suppermartLocal: true },
    };

    await reg.showNotification(title, options);
    return true;
  } catch {
    return false;
  }
}

export interface OrderDeliveredSwPayload {
  orderId: string;
  lang: 'ku' | 'ar' | 'en';
  departmentId?: string;
  savings?: number;
  title?: string;
  body?: string;
  url?: string;
}

/**
 * Dispatches a department-aware delivered notification through the active Service Worker
 * (`navigator.serviceWorker.ready`), guaranteeing Service Worker `showNotification(...)`
 * delivery on Android phones and APKs.
 */
export async function sendOrderDeliveredSwNotification(
  payload: OrderDeliveredSwPayload,
  fallback?: { title: string; body: string; tag?: string }
): Promise<boolean> {
  try {
    if (
      typeof window === 'undefined' ||
      !('Notification' in window) ||
      Notification.permission !== 'granted'
    ) {
      return false;
    }

    const reg = await getReadyServiceWorkerRegistration();
    if (!reg) {
      return false;
    }

    if (fallback && typeof reg.showNotification === 'function') {
      const options: NotificationOptions & { vibrate?: number[] } = {
        body: fallback.body,
        icon: NOTIFICATION_ICON,
        badge: NOTIFICATION_BADGE,
        tag: fallback.tag || 'order-update',
        vibrate: [250, 100, 250],
        data: {
          url:
            payload.url ||
            (payload.orderId
              ? `/?tab=orders&delivered=${encodeURIComponent(payload.orderId)}`
              : '/'),
          suppermartLocal: true,
        },
      };
      await reg.showNotification(fallback.title, options);
      return true;
    }

    const targetWorker = navigator.serviceWorker.controller || reg.active;
    if (targetWorker && typeof targetWorker.postMessage === 'function') {
      targetWorker.postMessage({
        type: 'ORDER_DELIVERED',
        payload,
      });
      return true;
    }

    return false;
  } catch {
    return false;
  }
}
