import test from 'node:test';
import assert from 'node:assert/strict';
import { createLogoSecretTapTracker } from './secretAdminUnlock';
import {
  DRIVER_SESSION_PRIMARY_KEY,
  DRIVER_SESSION_V2_KEY,
  OWNER_AUTH_SESSION_KEY,
  buildDriverCandidateIds,
  clearOwnerAuthSessionStorage,
  loadActiveOwnerAuthSession,
  persistDriverSessionStorage,
  persistOwnerAuthSession,
  persistWarehouseSessionStorage,
} from './unifiedAuthSession';
import {
  OWNER_SESSION_STORAGE_KEY,
  WAREHOUSE_SESSION_STORAGE_KEY,
  type OwnerPortalSession,
} from './ownerAuthLogic';

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
    removeItem(key: string) {
      store.delete(key);
    },
    dump() {
      return Object.fromEntries(store.entries());
    },
  };
}

test('createLogoSecretTapTracker shows hint from tap 6..9, triggers at 10, and resets after >3s idle', () => {
  const tracker = createLogoSecretTapTracker(10, 3000);
  let t = 10_000;

  for (let i = 1; i <= 5; i += 1) {
    t += 200;
    const res = tracker.recordTap(t);
    assert.equal(res.count, i);
    assert.equal(res.showHint, false);
    assert.equal(res.triggered, false);
  }

  for (let i = 6; i <= 9; i += 1) {
    t += 200;
    const res = tracker.recordTap(t);
    assert.equal(res.count, i);
    assert.equal(res.showHint, true);
    assert.equal(res.triggered, false);
  }

  // Tap 10 triggers & resets counter to 0
  t += 200;
  const tenth = tracker.recordTap(t);
  assert.equal(tenth.triggered, true);
  assert.equal(tenth.count, 0);
  assert.equal(tenth.showHint, false);

  // Rolling 3-second inactivity reset
  tracker.recordTap(20_000);
  tracker.recordTap(21_500);
  const afterPause = tracker.recordTap(25_000); // > 3000ms after 21_500
  assert.equal(afterPause.count, 1);
  assert.equal(afterPause.triggered, false);
});

test('persistOwnerAuthSession syncs both suppermart_owner_auth and suppermart_owner_session_v1', () => {
  const storage = createMemoryStorage();
  const now = 1_700_000_000_000;
  const session: OwnerPortalSession = {
    uid: 'owner-uid-1',
    username: 'owner',
    role: 'owner',
    authMethod: 'password',
    authenticatedAtMs: now,
    expiresAtMs: now + 3_600_000,
  };

  persistOwnerAuthSession(session, storage);
  assert.ok(storage.getItem(OWNER_AUTH_SESSION_KEY));
  assert.ok(storage.getItem(OWNER_SESSION_STORAGE_KEY));

  const loaded = loadActiveOwnerAuthSession(storage, now + 1000);
  assert.equal(loaded?.username, 'owner');
  assert.equal(loaded?.role, 'owner');

  clearOwnerAuthSessionStorage(storage);
  assert.equal(loadActiveOwnerAuthSession(storage, now + 1000), null);
});

test('persistWarehouseSessionStorage and persistDriverSessionStorage store normalized portal payloads', () => {
  const storage = createMemoryStorage();

  persistWarehouseSessionStorage(
    {
      staffId: 'staff1',
      username: 'staff1',
      name: 'Karwan Picker',
      assignedZone: 'Aisle A',
      proofHash: 'abc12345',
      loggedInAtMs: 1_700_000_000_000,
    },
    storage
  );
  assert.ok(storage.getItem(WAREHOUSE_SESSION_STORAGE_KEY));

  persistDriverSessionStorage(
    {
      driverId: 'driver1',
      name: 'Karwan Driver',
      phone: '0750 123 4567',
      driverCode: 'DRV-01',
      mode: 'pin',
      loggedInAtMs: 1_700_000_000_000,
    },
    storage
  );
  assert.ok(storage.getItem(DRIVER_SESSION_PRIMARY_KEY));
  assert.ok(storage.getItem(DRIVER_SESSION_V2_KEY));
});

test('buildDriverCandidateIds normalizes driver phones, codes, and usernames cleanly', () => {
  const phoneCandidates = buildDriverCandidateIds('0750 123 4567');
  assert.ok(phoneCandidates.includes('9647501234567'));

  const userCandidates = buildDriverCandidateIds('Driver1');
  assert.ok(userCandidates.includes('driver1'));

  const codeCandidates = buildDriverCandidateIds('DRV-01');
  assert.ok(codeCandidates.includes('drv-01'));
});
