import { useCallback, useEffect, useRef, useState } from 'react';
import type { WebPushSubscriptionJSON } from '../types/grocery';
import {
  isIosSafariNonStandalone,
  sendMobileNotification,
  sendOrderDeliveredSwNotification,
  type OrderDeliveredSwPayload,
} from '../utils/mobileNotifications';
import {
  ensureWebPushSubscription,
  getSavedPushSubscription,
} from '../utils/webPushSubscription';
import {
  enableOneSignalPush,
  getCachedOneSignalSubscriptionId,
  getPushStatus,
  subscribeOneSignalPushChange,
} from '../utils/oneSignalPush';

const BROWSER_ALERTS_OPTIN_KEY = 'bazar_fresh_browser_alerts_optin_v1';

export type BrowserAlertStatus =
  | 'unsupported'
  | 'ios-install-required'
  | 'denied'
  | 'off'
  | 'enabled';

function isNotificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

function readOptInFlag(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const raw = window.localStorage.getItem(BROWSER_ALERTS_OPTIN_KEY);
    if (raw === '0') return false;
    if (raw === '1') return true;
    return isNotificationSupported() && Notification.permission === 'granted';
  } catch {
    return false;
  }
}

function writeOptInFlag(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(BROWSER_ALERTS_OPTIN_KEY, enabled ? '1' : '0');
  } catch {
    // ignore storage errors
  }
}

function computeStatus(optedIn: boolean): BrowserAlertStatus {
  if (isIosSafariNonStandalone()) return 'ios-install-required';
  if (!isNotificationSupported()) return 'unsupported';
  const perm = Notification.permission;
  if (perm === 'denied') return 'denied';
  if (perm === 'granted' && optedIn) return 'enabled';
  return 'off';
}

export function useBrowserOrderAlerts() {
  const [optedIn, setOptedIn] = useState<boolean>(() => readOptInFlag());
  const [status, setStatus] = useState<BrowserAlertStatus>(() =>
    computeStatus(readOptInFlag())
  );
  const [pushSubscription, setPushSubscription] =
    useState<WebPushSubscriptionJSON | null>(() => getSavedPushSubscription());
  const [oneSignalSubscriptionId, setOneSignalSubscriptionId] = useState<
    string | null
  >(() => getCachedOneSignalSubscriptionId());
  const [pushEnabled, setPushEnabled] = useState<boolean>(() =>
    Boolean(
      getCachedOneSignalSubscriptionId() &&
        isNotificationSupported() &&
        Notification.permission === 'granted'
    )
  );
  const [webPushToken] = useState<string | null>(null);
  const startupSubscribeAttemptedRef = useRef(false);

  // Sync status when returning to tab or toggling opt-in (never auto-prompts on load)
  useEffect(() => {
    const sync = () => setStatus(computeStatus(optedIn));
    sync();
    window.addEventListener('focus', sync);
    document.addEventListener('visibilitychange', sync);
    return () => {
      window.removeEventListener('focus', sync);
      document.removeEventListener('visibilitychange', sync);
    };
  }, [optedIn]);

  // Listen to OneSignal PushSubscription updates and check current push status on startup
  useEffect(() => {
    let active = true;
    subscribeOneSignalPushChange((next) => {
      if (!active) return;
      if (next.subscriptionId) {
        setOneSignalSubscriptionId(next.subscriptionId);
      }
      setPushEnabled(next.pushEnabled || Boolean(next.subscriptionId && next.optedIn));
      if (next.permission === 'granted' && next.optedIn) {
        writeOptInFlag(true);
        setOptedIn(true);
        setStatus('enabled');
      }
    });

    if (startupSubscribeAttemptedRef.current) {
      return () => {
        active = false;
      };
    }
    startupSubscribeAttemptedRef.current = true;

    void getPushStatus().then((snap) => {
      if (!active) return;
      if (snap.subscriptionId) {
        setOneSignalSubscriptionId(snap.subscriptionId);
      }
      setPushEnabled(snap.pushEnabled);
    });

    if (isNotificationSupported() && Notification.permission === 'granted') {
      void ensureWebPushSubscription({ requestPermission: false }).then((sub) => {
        if (!active) return;
        if (sub) setPushSubscription(sub);
      });
    }

    return () => {
      active = false;
    };
  }, []);

  // Invoked when the user taps "Enable Notifications" in the Notification Bell drawer or after placing an order
  const toggleAlerts = useCallback(async () => {
    if (isIosSafariNonStandalone()) {
      setStatus('ios-install-required');
      return;
    }

    if (!isNotificationSupported()) {
      setStatus('unsupported');
      return;
    }

    if (status === 'enabled') {
      writeOptInFlag(false);
      setOptedIn(false);
      setStatus('off');
      return;
    }

    if (Notification.permission === 'denied') {
      setStatus('denied');
      return;
    }

    try {
      const result = await enableOneSignalPush();
      if (result.subscriptionId) {
        setOneSignalSubscriptionId(result.subscriptionId);
      }
      if (result.permission === 'granted') {
        writeOptInFlag(true);
        setOptedIn(true);
        setStatus('enabled');
        setPushEnabled(result.pushEnabled || Boolean(result.subscriptionId));
        const sub = await ensureWebPushSubscription({ requestPermission: false });
        if (sub) setPushSubscription(sub);
      } else if (result.permission === 'denied') {
        writeOptInFlag(false);
        setOptedIn(false);
        setPushEnabled(false);
        setStatus('denied');
      } else {
        setStatus('off');
      }
    } catch {
      setStatus('off');
    }
  }, [status]);

  const ensureSubscriptionOnOrderSubmit = useCallback(async (): Promise<{
    pushSubscription: WebPushSubscriptionJSON | null;
    webPushToken: string | null;
    oneSignalSubscriptionId: string | null;
    pushEnabled: boolean;
  }> => {
    const fallbackSubId =
      oneSignalSubscriptionId ?? getCachedOneSignalSubscriptionId();

    if (isIosSafariNonStandalone() || !isNotificationSupported()) {
      return {
        pushSubscription: getSavedPushSubscription(),
        webPushToken: null,
        oneSignalSubscriptionId: fallbackSubId,
        pushEnabled: Boolean(fallbackSubId),
      };
    }

    try {
      const result =
        Notification.permission === 'default'
          ? await enableOneSignalPush()
          : await getPushStatus();

      const resolvedSubId =
        result.subscriptionId ?? fallbackSubId ?? getCachedOneSignalSubscriptionId();
      const resolvedPushEnabled = Boolean(resolvedSubId);

      if (resolvedSubId) {
        setOneSignalSubscriptionId(resolvedSubId);
      }
      setPushEnabled(resolvedPushEnabled);

      if (result.permission === 'granted') {
        writeOptInFlag(true);
        setOptedIn(true);
        setStatus('enabled');
        const sub = await ensureWebPushSubscription({ requestPermission: false });
        if (sub) setPushSubscription(sub);
        return {
          pushSubscription: sub ?? pushSubscription ?? getSavedPushSubscription(),
          webPushToken: null,
          oneSignalSubscriptionId: resolvedSubId,
          pushEnabled: resolvedPushEnabled,
        };
      } else if (result.permission === 'denied') {
        writeOptInFlag(false);
        setOptedIn(false);
        setStatus('denied');
      }
    } catch {
      // Never block order placement if browser blocks permission prompt
    }

    return {
      pushSubscription: pushSubscription ?? getSavedPushSubscription(),
      webPushToken: null,
      oneSignalSubscriptionId: fallbackSubId,
      pushEnabled: Boolean(fallbackSubId),
    };
  }, [oneSignalSubscriptionId, pushSubscription]);

  const sendBrowserNotification = useCallback(
    (title: string, body: string, tag?: string) => {
      if (!optedIn) return;
      void sendMobileNotification(title, body, tag);
    },
    [optedIn]
  );

  const sendOrderDeliveredNotification = useCallback(
    (
      payload: OrderDeliveredSwPayload,
      fallback?: { title: string; body: string; tag?: string }
    ) => {
      if (!optedIn) return;
      void sendOrderDeliveredSwNotification(payload, fallback);
    },
    [optedIn]
  );

  return {
    status,
    pushSubscription,
    webPushToken,
    oneSignalSubscriptionId,
    pushEnabled,
    toggleAlerts,
    ensureSubscriptionOnOrderSubmit,
    sendBrowserNotification,
    sendOrderDeliveredNotification,
  };
}
