import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_OWNER_PASSWORD_HASH,
  DEFAULT_OWNER_USERNAME,
  DEFAULT_WAREHOUSE_TEST_PASSWORD_HASH,
  DEFAULT_WAREHOUSE_TEST_USERNAME,
  OWNER_AUTH_SALT,
  WAREHOUSE_AUTH_SALT,
  computePortalCredentialHash,
  createOwnerSessionToken,
  isOwnerSessionValid,
  isPortalRoleAllowedForAdmin,
  loadOwnerSessionFromStorage,
  normalizePortalUsername,
  saveOwnerSessionToStorage,
  verifyOwnerCredentialsLocally,
} from './ownerAuthLogic';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
  };
}

test('default owner and warehouse hashes match SHA-256 digests deterministically', async () => {
  const ownerHash = await computePortalCredentialHash(
    OWNER_AUTH_SALT,
    DEFAULT_OWNER_USERNAME,
    'Suppermart@2026'
  );
  assert.equal(ownerHash, DEFAULT_OWNER_PASSWORD_HASH);

  const staffHash = await computePortalCredentialHash(
    WAREHOUSE_AUTH_SALT,
    DEFAULT_WAREHOUSE_TEST_USERNAME,
    '1234'
  );
  assert.equal(staffHash, DEFAULT_WAREHOUSE_TEST_PASSWORD_HASH);
});

test('verifyOwnerCredentialsLocally accepts owner/Suppermart@2026 and rejects wrong or staff credentials', async () => {
  const good = await verifyOwnerCredentialsLocally({
    username: 'Owner',
    password: 'Suppermart@2026',
  });
  assert.equal(good.ok, true);
  assert.equal(good.normalizedUsername, 'owner');

  const wrongPassword = await verifyOwnerCredentialsLocally({
    username: 'owner',
    password: 'wrong-password',
  });
  assert.equal(wrongPassword.ok, false);

  const staffAttempt = await verifyOwnerCredentialsLocally({
    username: 'staff1',
    password: '1234',
  });
  assert.equal(staffAttempt.ok, false);

  const driverAttempt = await verifyOwnerCredentialsLocally({
    username: 'driver1',
    password: '1234',
  });
  assert.equal(driverAttempt.ok, false);
});

test('isPortalRoleAllowedForAdmin strictly allows only owner role', () => {
  assert.equal(isPortalRoleAllowedForAdmin('owner'), true);
  assert.equal(isPortalRoleAllowedForAdmin('warehouse'), false);
  assert.equal(isPortalRoleAllowedForAdmin('driver'), false);
  assert.equal(isPortalRoleAllowedForAdmin('staff'), false);
  assert.equal(isPortalRoleAllowedForAdmin('customer'), false);
  assert.equal(isPortalRoleAllowedForAdmin(null), false);
});

test('owner session token serialization, validation, and expiry enforcement', () => {
  const storage = createMemoryStorage();
  const now = 1_700_000_000_000;
  const token = createOwnerSessionToken({
    username: 'OWNER',
    uid: 'uid-owner-1',
    authMethod: 'password',
    sessionProof: DEFAULT_OWNER_PASSWORD_HASH,
    nowMs: now,
  });

  assert.equal(isOwnerSessionValid(token, now + 60_000), true);
  assert.equal(isOwnerSessionValid(token, token.expiresAtMs + 1), false);

  saveOwnerSessionToStorage(token, storage);
  const loaded = loadOwnerSessionFromStorage(storage, now + 1000);
  assert.equal(loaded?.username, 'owner');
  assert.equal(loaded?.role, 'owner');

  // Expired session is auto-cleared
  const expired = loadOwnerSessionFromStorage(storage, token.expiresAtMs + 1000);
  assert.equal(expired, null);
});

test('normalizePortalUsername sanitizes unsafe characters and lowercases', () => {
  assert.equal(normalizePortalUsername(' Staff_01! '), 'staff_01');
  assert.equal(normalizePortalUsername('Owner@Admin'), 'owneradmin');
});
