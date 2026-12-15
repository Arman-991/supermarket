import test from 'node:test';
import assert from 'node:assert/strict';
import {
  __resetOneSignalPushStateForTests,
  buildDeliveredPushRequestBody,
  enableOneSignalPush,
  getPushStatus,
  initOneSignalWebPush,
  isOneSignalAllowedOrigin,
  loginOneSignalUser,
  sanitizeOneSignalSubscriptionId,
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

test('sanitizeOneSignalUserId and sanitizeOneSignalSubscriptionId reject invalid values', () => {
  assert.equal(sanitizeOneSignalUserId('  abc_123-XYZ  '), 'abc_123-XYZ');
  assert.equal(sanitizeOneSignalUserId(''), null);
  assert.equal(sanitizeOneSignalUserId('uid with space'), null);
  assert.equal(sanitizeOneSignalSubscriptionId('sub-9999-aaaa'), 'sub-9999-aaaa');
  assert.equal(sanitizeOneSignalSubscriptionId('  '), null);
  assert.equal(sanitizeOneSignalSubscriptionId('a'.repeat(129)), null);
});

test('buildDeliveredPushRequestBody includes both userId and subscriptionId when available', () => {
  const body = buildDeliveredPushRequestBody({
    order: makeOrder({
      departmentId: 'electronics',
      customerLanguage: 'ar',
      totalSavings: 12499.6,
      oneSignalSubscriptionId: 'sub_abc_123',
      pushEnabled: true,
    }),
    fallbackLanguage: 'en',
  });

  assert.deepEqual(body, {
    userId: 'uid_customer_123',
    subscriptionId: 'sub_abc_123',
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

test('initOneSignalWebPush, loginOneSignalUser, enableOneSignalPush, and getPushStatus work via OneSignalDeferred', async () => {
  __resetOneSignalPushStateForTests();
  const prevWindow = (globalThis as { window?: unknown }).window;
  const prevNotification = (globalThis as { Notification?: unknown }).Notification;

  const initCalls: unknown[] = [];
  const loginCalls: string[] = [];
  let optInCalled = 0;
  let requestPermCalled = 0;
  let subId: string | null = null;
  let optedIn = false;

  const mockSdk: OneSignalSdkV16 = {
    init: async (opts) => {
      initCalls.push(opts);
    },
    login: async (uid) => {
      loginCalls.push(uid);
    },
    Notifications: {
      get permission() {
        return optedIn;
      },
      get permissionNative(): NotificationPermission {
        return optedIn ? 'granted' : 'default';
      },
      requestPermission: async () => {
        requestPermCalled += 1;
      },
    },
    User: {
      PushSubscription: {
        get id() {
          return subId;
        },
        get optedIn() {
          return optedIn;
        },
        optIn: async () => {
          optInCalled += 1;
          optedIn = true;
          subId = 'onesignal-sub-7788';
        },
      },
    },
  };

  const immediateQueue = {
    push: (fn: (sdk: OneSignalSdkV16) => void | Promise<void>) => {
      void fn(mockSdk);
      return 1;
    },
  };

  const storage = new Map<string, string>();
  (globalThis as { Notification?: unknown }).Notification = {
    permission: 'default',
    requestPermission: async () => 'granted',
  };
  (globalThis as { window?: unknown }).window = {
    Notification: (globalThis as { Notification?: unknown }).Notification,
    OneSignalDeferred: immediateQueue,
    setTimeout,
    clearTimeout,
    localStorage: {
      getItem: (k: string) => storage.get(k) ?? null,
      setItem: (k: string, v: string) => storage.set(k, v),
    },
  };

  try {
    assert.equal(initOneSignalWebPush('test-app-id-123'), true);
    assert.equal(loginOneSignalUser('firebase_uid_777', 'test-app-id-123'), true);

    const enabled = await enableOneSignalPush('test-app-id-123');
    assert.equal(requestPermCalled, 1);
    assert.equal(optInCalled, 1);
    assert.equal(enabled.permission, 'granted');
    assert.equal(enabled.subscriptionId, 'onesignal-sub-7788');
    assert.equal(enabled.pushEnabled, true);

    const status = await getPushStatus('test-app-id-123');
    assert.equal(status.subscriptionId, 'onesignal-sub-7788');
    assert.equal(status.optedIn, true);
    assert.equal(status.pushEnabled, true);

    assert.equal(initCalls.length, 1);
    assert.deepEqual(loginCalls, ['firebase_uid_777']);
  } finally {
    (globalThis as { window?: unknown }).window = prevWindow;
    (globalThis as { Notification?: unknown }).Notification = prevNotification;
    __resetOneSignalPushStateForTests();
  }
});

test('initOneSignalWebPush skips duplicate OneSignal.init when index.html already initialized SDK', async () => {
  __resetOneSignalPushStateForTests();
  const prevWindow = (globalThis as { window?: unknown }).window;
  const prevDocument = (globalThis as { document?: unknown }).document;
  const prevNotification = (globalThis as { Notification?: unknown }).Notification;

  let initCount = 0;
  const loginCalls: string[] = [];

  const mockSdk: OneSignalSdkV16 = {
    init: async () => {
      initCount += 1;
    },
    login: async (uid) => {
      loginCalls.push(uid);
    },
    Notifications: {
      permission: true,
      permissionNative: 'granted',
      requestPermission: async () => {},
    },
    User: {
      PushSubscription: {
        id: 'sub-inline-init-001',
        optedIn: true,
        optIn: async () => {},
      },
    },
  };

  const immediateQueue = {
    push: (fn: (sdk: OneSignalSdkV16) => void | Promise<void>) => {
      void fn(mockSdk);
      return 1;
    },
  };

  const storage = new Map<string, string>();
  (globalThis as { Notification?: unknown }).Notification = {
    permission: 'granted',
    requestPermission: async () => 'granted',
  };
  (globalThis as { document?: unknown }).document = {
    scripts: [
      {
        textContent:
          'window.OneSignalDeferred = window.OneSignalDeferred || []; OneSignalDeferred.push(async function(OneSignal) { await OneSignal.init({ appId: "808d45e0-d4ca-4f4f-833a-de863fedc127" }); });',
      },
    ],
  };
  (globalThis as { window?: unknown }).window = {
    Notification: (globalThis as { Notification?: unknown }).Notification,
    OneSignalDeferred: immediateQueue,
    setTimeout,
    clearTimeout,
    localStorage: {
      getItem: (k: string) => storage.get(k) ?? null,
      setItem: (k: string, v: string) => storage.set(k, v),
    },
  };

  try {
    assert.equal(initOneSignalWebPush(), true);
    assert.equal(loginOneSignalUser('uid_inline_test'), true);
    const status = await getPushStatus();

    assert.equal(initCount, 0);
    assert.deepEqual(loginCalls, ['uid_inline_test']);
    assert.equal(status.subscriptionId, 'sub-inline-init-001');
    assert.equal(status.pushEnabled, true);
  } finally {
    (globalThis as { window?: unknown }).window = prevWindow;
    (globalThis as { document?: unknown }).document = prevDocument;
    (globalThis as { Notification?: unknown }).Notification = prevNotification;
    __resetOneSignalPushStateForTests();
  }
});

test('isOneSignalAllowedOrigin only enables OneSignal Web SDK on configured production origin', () => {
  assert.equal(isOneSignalAllowedOrigin('https://supermarket-bxpf.netlify.app'), true);
  assert.equal(isOneSignalAllowedOrigin('https://supermarket-bxpf.netlify.app/'), true);
  assert.equal(
    isOneSignalAllowedOrigin('https://ais-dev-2twa6ir6f4jflutvn7hxuy-398053932032.europe-west2.run.app'),
    false
  );
  assert.equal(isOneSignalAllowedOrigin('http://localhost:3000'), false);
});

