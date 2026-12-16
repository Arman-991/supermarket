import assert from 'node:assert/strict';
import test from 'node:test';
import {
  OWNER_LOCKOUT_DURATION_MS,
  OWNER_MAX_FAILED_ATTEMPTS,
  computeNextFailedAttemptState,
  evaluatePasswordStrength,
  formatOwnerLockoutMessage,
  getRemainingLockoutMinutes,
  hasConfiguredGoogleOwnerEmails,
  hashSecret,
  isOwnerLockedOut,
  isValidOwnerEmail,
  matchAuthorizedOwnerGoogleEmail,
  mergeOwnerLockoutStates,
} from './ownerSecurityLogic';

test('hashSecret produces standard lowercase 64-char SHA-256 hex digest and trims whitespace', async () => {
  const hashA = await hashSecret('Suppermart@2026');
  const hashB = await hashSecret('  Suppermart@2026  ');
  assert.equal(hashA.length, 64);
  assert.match(hashA, /^[0-9a-f]{64}$/);
  assert.equal(hashA, hashB);

  const hashOther = await hashSecret('DifferentPass!99');
  assert.notEqual(hashA, hashOther);
});

test('matchAuthorizedOwnerGoogleEmail authorizes primary and backup emails case-insensitively and rejects others', () => {
  const allowlist = {
    primaryGoogleEmail: 'Owner.Primary@Gmail.com',
    backupGoogleEmail: 'backup.owner@gmail.com',
  };

  assert.equal(hasConfiguredGoogleOwnerEmails(allowlist), true);
  assert.equal(hasConfiguredGoogleOwnerEmails({}), false);

  assert.equal(
    matchAuthorizedOwnerGoogleEmail('owner.primary@gmail.com', allowlist),
    'primary'
  );
  assert.equal(
    matchAuthorizedOwnerGoogleEmail('BACKUP.OWNER@GMAIL.COM', allowlist),
    'backup'
  );
  assert.equal(
    matchAuthorizedOwnerGoogleEmail('intruder@gmail.com', allowlist),
    null
  );
});

test('isValidOwnerEmail validates standard email addresses and rejects malformed strings', () => {
  assert.equal(isValidOwnerEmail('owner@gmail.com'), true);
  assert.equal(isValidOwnerEmail('owner+backup@suppermart.iq'), true);
  assert.equal(isValidOwnerEmail('not-an-email'), false);
  assert.equal(isValidOwnerEmail(''), false);
});

test('evaluatePasswordStrength classifies weak, medium, and strong passwords accurately', () => {
  assert.equal(evaluatePasswordStrength('short').level, 'weak');
  assert.equal(evaluatePasswordStrength('short').meetsMinLength, false);

  assert.equal(evaluatePasswordStrength('abcdefgh').level, 'weak');
  assert.equal(evaluatePasswordStrength('Abcdef12').level, 'medium');
  assert.equal(evaluatePasswordStrength('Suppermart@2026!').level, 'strong');
});

test('brute-force lockout triggers 5-minute cooldown on the 5th failed attempt', () => {
  const baseNow = 1_700_000_000_000;
  let state = { failedAttempts: 0, lockoutUntil: null as number | null };

  for (let i = 1; i < OWNER_MAX_FAILED_ATTEMPTS; i += 1) {
    state = computeNextFailedAttemptState(state, baseNow);
    assert.equal(state.failedAttempts, i);
    assert.equal(state.lockoutUntil, null);
    assert.equal(isOwnerLockedOut(state, baseNow), false);
  }

  state = computeNextFailedAttemptState(state, baseNow);
  assert.equal(state.failedAttempts, 5);
  assert.equal(state.lockoutUntil, baseNow + OWNER_LOCKOUT_DURATION_MS);
  assert.equal(isOwnerLockedOut(state, baseNow), true);
  assert.equal(getRemainingLockoutMinutes(state.lockoutUntil, baseNow), 5);
  assert.equal(
    formatOwnerLockoutMessage(state.lockoutUntil!, baseNow),
    'Too many failed attempts. Try again in 5 minutes or sign in with Google.'
  );

  // After 4 minutes 30 seconds -> 1 minute remaining (singular)
  const nearEnd = baseNow + 4.5 * 60 * 1000;
  assert.equal(
    formatOwnerLockoutMessage(state.lockoutUntil!, nearEnd),
    'Too many failed attempts. Try again in 1 minute or sign in with Google.'
  );

  // After 5 minutes -> unlocked
  assert.equal(
    isOwnerLockedOut(state, baseNow + OWNER_LOCKOUT_DURATION_MS + 1),
    false
  );
});

test('mergeOwnerLockoutStates preserves stricter local or remote lockout', () => {
  const now = 1_700_000_000_000;
  const merged = mergeOwnerLockoutStates(
    { failedAttempts: 2, lockoutUntil: null },
    { failedAttempts: 5, lockoutUntil: now + 180_000 },
    now
  );
  assert.equal(merged.failedAttempts, 5);
  assert.equal(merged.lockoutUntil, now + 180_000);
});
