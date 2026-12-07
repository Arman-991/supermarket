import test from 'node:test';
import assert from 'node:assert/strict';
import {
  __resetOneSignalPushStateForTests,
  buildDeliveredPushRequestBody,
  initOneSignalWebPush,
  loginOneSignalUser,
  sanitizeOneSignalUserId,
  type OneSignalSdkV16,
} from './oneSignalPush';
import type { OrderRecord } from '../types/grocery';

function makeOrder(overrides: Partial<OrderRecord> = {}): OrderRecord {
  return {
    id: 'ord_998877',
    orderNumber: 'SM-1042',
    userId: 'uid_customer_123',
    customerName: 'Dara',
    phoneDisplay: '0750 123 4567',
    phoneNormalized: '07501234567',
    addressText: 'Erbil Empire World',
    buildingNotes: '',
    gps: null,
    googleMapsUrl: '',
    items: [],
    subtotal: 25000,
    totalSavings: 3500,
    deliveryFee: 0,
    grandTotal: 25000,
    status: 'Delivered',
    departmentId: 'food-restaurants',
    customerLanguage: 'ku',
    createdAtMs: Date.now(),
    updatedAtMs: Date.now(),
    ...overrides,
  };
}

test('sanitizeOneSignalUserId trims valid UIDs and rejects empty or whitespace-bearing values', () => {
  assert.equal(sanitizeOneSignalUserId('  abc_123-XYZ  '), 'abc_123-XYZ');
  assert.equal(sanitizeOneSignalUserId(''), null);
  assert.equal(sanitizeOneSignalUserId('   '), null);
  assert.equal(sanitizeOneSignalUserId('uid with space'), null);
  assert.equal(sanitizeOneSignalUserId('a'.repeat(129)), null);
  assert.equal(sanitizeOneSignalUserId(null), null);
});

test('buildDeliveredPushRequestBody formats all required Netlify Function fields safely', () => {
  const body = buildDeliveredPushRequestBody({
    order: makeOrder({
      departmentId: 'electronics',
      customerLanguage: 'ar',
      totalSavings: 12499.6,
    }),
    fallbackLanguage: 'en',
  });

  assert.deepEqual(body, {
    userId: 'uid_customer_123',
    orderId: 'SM-1042',
    departmentId: 'electronics',
    savings: 12500,
    lang: 'ar',
  });

  const fallbackOrder = buildDeliveredPushRequestBody({
    order: makeOrder({
      orderNumber: '',
      id: 'order_abcdef12345',
      departmentId: undefined,
      customerLanguage: undefined,
      totalSavings: -50,
    }),
    fallbackLanguage: 'ku',
  });

  assert.deepEqual(fallbackOrder, {
    userId: 'uid_customer_123',
    orderId: '12345',
    departmentId: 'grocery',
    savings: 0,
    lang: 'ku',
  });
});

test('initOneSignalWebPush and loginOneSignalUser enqueue isolated SW init and external_id login', async () => {
  __resetOneSignalPushStateForTests();
  const prevWindow = (globalThis as { window?: unknown }).window;

  const deferred: Array<(sdk: OneSignalSdkV16) => void | Promise<void>> = [];
  (globalThis as { window?: unknown }).window = {
    OneSignalDeferred: deferred,
  };

  try {
    const initCalls: unknown[] = [];
    const loginCalls: string[] = [];

    const mockSdk: OneSignalSdkV16 = {
      init: async (opts) => {
        initCalls.push(opts);
      },
      login: async (uid) => {
        loginCalls.push(uid);
      },
      Notifications: {
        requestPermission: async () => undefined,
      },
    };

    assert.equal(initOneSignalWebPush(''), false);
    assert.equal(initOneSignalWebPush('test-app-id-123'), true);
    assert.equal(loginOneSignalUser('firebase_uid_777', 'test-app-id-123'), true);
    // Duplicate login for same UID is deduplicated
    assert.equal(loginOneSignalUser('firebase_uid_777', 'test-app-id-123'), true);

    for (const fn of deferred) {
      await fn(mockSdk);
    }

    assert.equal(initCalls.length, 1);
    assert.deepEqual(initCalls[0], {
      appId: 'test-app-id-123',
      serviceWorkerPath: 'push/onesignal/OneSignalSDKWorker.js',
      serviceWorkerParam: { scope: '/push/onesignal/' },
      allowLocalhostAsSecureOrigin: true,
    });
    assert.deepEqual(loginCalls, ['firebase_uid_777']);
  } finally {
    (globalThis as { window?: unknown }).window = prevWindow;
    __resetOneSignalPushStateForTests();
  }
});
