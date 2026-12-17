import assert from 'node:assert/strict';
import test from 'node:test';
import {
  isNativeCapacitorApp,
  registerNativeBackButtonHandler,
  resolveAndroidBackAction,
} from './nativeApp';

test('resolveAndroidBackAction closes open drawers and modals before navigating back', () => {
  assert.equal(
    resolveAndroidBackAction({
      isCartOpen: true,
      hasSelectedProduct: true,
      hasThankYouModal: true,
      activeDepartment: 'grocery',
      activeView: 'market',
    }),
    'close_cart'
  );

  assert.equal(
    resolveAndroidBackAction({
      isCartOpen: false,
      hasSelectedProduct: true,
      hasThankYouModal: true,
      activeDepartment: 'clothes',
      activeView: 'market',
    }),
    'close_product_detail'
  );

  assert.equal(
    resolveAndroidBackAction({
      isCartOpen: false,
      hasSelectedProduct: false,
      hasThankYouModal: true,
      activeDepartment: null,
      activeView: 'market',
    }),
    'close_thank_you'
  );

  assert.equal(
    resolveAndroidBackAction({
      isCartOpen: false,
      hasSelectedProduct: false,
      hasThankYouModal: false,
      hasOpenSecondaryDialog: true,
      activeDepartment: 'food-restaurants',
      activeView: 'market',
    }),
    'close_secondary_dialog'
  );
});

test('resolveAndroidBackAction steps back out of nested Grocery views, then returns to Radial Hub, and exits only on Radial Hub', () => {
  assert.equal(
    resolveAndroidBackAction({
      isCartOpen: false,
      hasSelectedProduct: false,
      hasThankYouModal: false,
      activeDepartment: 'grocery',
      activeView: 'quicklist',
    }),
    'back_from_quicklist'
  );

  assert.equal(
    resolveAndroidBackAction({
      isCartOpen: false,
      hasSelectedProduct: false,
      hasThankYouModal: false,
      activeDepartment: 'grocery',
      activeView: 'categories',
      hasSelectedVisualCategory: true,
    }),
    'clear_visual_category'
  );

  for (const dept of [
    'grocery',
    'food-restaurants',
    'clothes',
    'cosmetics',
    'home',
    'electronics',
  ] as const) {
    assert.equal(
      resolveAndroidBackAction({
        isCartOpen: false,
        hasSelectedProduct: false,
        hasThankYouModal: false,
        activeDepartment: dept,
        activeView: 'market',
      }),
      'return_to_hub'
    );
  }

  assert.equal(
    resolveAndroidBackAction({
      isCartOpen: false,
      hasSelectedProduct: false,
      hasThankYouModal: false,
      activeDepartment: null,
      activeView: 'market',
    }),
    'exit_app'
  );
});

test('native Capacitor guards safely return false and no-op in non-native environments', () => {
  assert.equal(isNativeCapacitorApp(), false);

  const cleanupBack = registerNativeBackButtonHandler(
    () => ({
      isCartOpen: false,
      hasSelectedProduct: false,
      hasThankYouModal: false,
      activeDepartment: null,
      activeView: 'market',
    }),
    {
      closeCart: () => {},
      closeProductDetail: () => {},
      closeThankYouModal: () => {},
      backFromQuickList: () => {},
      clearVisualCategory: () => {},
      returnToHub: () => {},
    }
  );
  assert.equal(typeof cleanupBack, 'function');
  cleanupBack();
});
