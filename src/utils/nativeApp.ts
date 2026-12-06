import { Capacitor, type PluginListenerHandle } from '@capacitor/core';
import { App } from '@capacitor/app';
import { PushNotifications } from '@capacitor/push-notifications';
import type { AppView, DepartmentId } from '../types/grocery';

const FCM_TOKEN_STORAGE_KEY = 'snap_market_fcm_token_v1';
const MAX_FCM_TOKEN_LENGTH = 512;

let cachedFcmToken: string | null = null;

export interface NativeBackButtonState {
  isCartOpen: boolean;
  hasSelectedProduct: boolean;
  hasThankYouModal: boolean;
  hasOpenSecondaryDialog?: boolean;
  activeDepartment: DepartmentId | null;
  activeView: AppView;
  hasSelectedVisualCategory?: boolean;
}

export type NativeBackAction =
  | 'close_cart'
  | 'close_product_detail'
  | 'close_thank_you'
  | 'close_secondary_dialog'
  | 'back_from_quicklist'
  | 'clear_visual_category'
  | 'return_to_hub'
  | 'exit_app';

export interface NativeBackButtonHandlers {
  closeCart: () => void;
  closeProductDetail: () => void;
  closeThankYouModal: () => void;
  closeSecondaryDialog?: () => void;
  backFromQuickList: () => void;
  clearVisualCategory: () => void;
  returnToHub: () => void;
}

/**
 * Normalizes and bounds an FCM registration token string.
 * Returns undefined for empty or non-string values.
 */
export function sanitizeFcmToken(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  return trimmed.slice(0, MAX_FCM_TOKEN_LENGTH);
}

/**
 * Pure priority resolver for Android hardware Back button presses:
 * 1. Close open drawers / modals first
 * 2. Step back out of nested Grocery sub-views
 * 3. Return from any department storefront to the Radial Launch Hub
 * 4. Exit the native app only when already on the Radial Hub
 */
export function resolveAndroidBackAction(
  state: NativeBackButtonState
): NativeBackAction {
  if (state.isCartOpen) {
    return 'close_cart';
  }
  if (state.hasSelectedProduct) {
    return 'close_product_detail';
  }
  if (state.hasThankYouModal) {
    return 'close_thank_you';
  }
  if (state.hasOpenSecondaryDialog) {
    return 'close_secondary_dialog';
  }
  if (state.activeDepartment === 'grocery' && state.activeView === 'quicklist') {
    return 'back_from_quicklist';
  }
  if (
    state.activeDepartment === 'grocery' &&
    state.activeView === 'categories' &&
    state.hasSelectedVisualCategory
  ) {
    return 'clear_visual_category';
  }
  if (state.activeDepartment !== null) {
    return 'return_to_hub';
  }
  return 'exit_app';
}

/**
 * Safely returns true ONLY when executing inside a Capacitor native Android/iOS runtime.
 * Always returns false in standard web browsers, PWAs, and Node test environments.
 */
export function isNativeCapacitorApp(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

/**
 * Reads the last registered native FCM token from memory or localStorage.
 */
export function getCachedNativeFcmToken(): string | null {
  if (cachedFcmToken) return cachedFcmToken;
  if (typeof window === 'undefined') return null;
  try {
    const stored = sanitizeFcmToken(
      window.localStorage.getItem(FCM_TOKEN_STORAGE_KEY)
    );
    if (stored) {
      cachedFcmToken = stored;
      return stored;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Persists a sanitized native FCM token in memory and localStorage.
 */
export function setCachedNativeFcmToken(rawToken: string): string | null {
  const clean = sanitizeFcmToken(rawToken);
  if (!clean) return null;
  cachedFcmToken = clean;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(FCM_TOKEN_STORAGE_KEY, clean);
    } catch {
      // ignore private storage quota errors
    }
  }
  return clean;
}

/**
 * Registers the Capacitor `@capacitor/app` Android hardware Back button handler.
 * Completely no-ops on regular web browsers.
 */
export function registerNativeBackButtonHandler(
  getState: () => NativeBackButtonState,
  handlers: NativeBackButtonHandlers
): () => void {
  if (!isNativeCapacitorApp()) {
    return () => {};
  }

  let disposed = false;
  let listenerHandle: PluginListenerHandle | null = null;

  void App.addListener('backButton', () => {
    const action = resolveAndroidBackAction(getState());
    switch (action) {
      case 'close_cart':
        handlers.closeCart();
        break;
      case 'close_product_detail':
        handlers.closeProductDetail();
        break;
      case 'close_thank_you':
        handlers.closeThankYouModal();
        break;
      case 'close_secondary_dialog':
        handlers.closeSecondaryDialog?.();
        break;
      case 'back_from_quicklist':
        handlers.backFromQuickList();
        break;
      case 'clear_visual_category':
        handlers.clearVisualCategory();
        break;
      case 'return_to_hub':
        handlers.returnToHub();
        break;
      case 'exit_app':
        void App.exitApp();
        break;
    }
  })
    .then((handle) => {
      if (disposed) {
        void handle.remove();
      } else {
        listenerHandle = handle;
      }
    })
    .catch(() => undefined);

  return () => {
    disposed = true;
    if (listenerHandle) {
      void listenerHandle.remove();
      listenerHandle = null;
    }
  };
}

/**
 * Requests Android 13+ native push notification permission via `@capacitor/push-notifications`,
 * registers the device with FCM, caches the resulting `fcmToken`, and invokes `onToken`.
 * Completely no-ops on regular web browsers.
 */
export function initNativePushNotifications(
  onToken: (fcmToken: string) => void | Promise<void>
): () => void {
  if (!isNativeCapacitorApp()) {
    return () => {};
  }

  let disposed = false;
  const handles: PluginListenerHandle[] = [];

  const registerListenersAndPermissions = async () => {
    try {
      const regHandle = await PushNotifications.addListener(
        'registration',
        (token) => {
          const clean = setCachedNativeFcmToken(token?.value ?? '');
          if (clean && !disposed) {
            void Promise.resolve(onToken(clean)).catch(() => undefined);
          }
        }
      );

      if (disposed) {
        void regHandle.remove();
        return;
      }
      handles.push(regHandle);

      const errHandle = await PushNotifications.addListener(
        'registrationError',
        (err) => {
          console.warn('Capacitor push registration deferred:', err);
        }
      );

      if (disposed) {
        void errHandle.remove();
        return;
      }
      handles.push(errHandle);

      let permStatus = await PushNotifications.checkPermissions();
      if (
        permStatus.receive === 'prompt' ||
        permStatus.receive === 'prompt-with-rationale'
      ) {
        permStatus = await PushNotifications.requestPermissions();
      }

      if (permStatus.receive === 'granted' && !disposed) {
        await PushNotifications.register();
      }
    } catch (error) {
      console.warn(
        'Capacitor push init skipped:',
        error instanceof Error ? error.message : error
      );
    }
  };

  void registerListenersAndPermissions();

  return () => {
    disposed = true;
    for (const handle of handles.splice(0, handles.length)) {
      void handle.remove();
    }
  };
}
