import { Capacitor, type PluginListenerHandle } from '@capacitor/core';
import { App } from '@capacitor/app';
import type { AppView, DepartmentId } from '../types/grocery';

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
