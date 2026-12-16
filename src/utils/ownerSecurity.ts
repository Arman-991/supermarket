import {
  GoogleAuthProvider,
  getRedirectResult,
  signInAnonymously,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from 'firebase/auth';
import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocFromServer,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { establishPortalSession } from '../services/firestoreService';
import type { OwnerAuthSettings } from '../types/grocery';
import {
  DEFAULT_OWNER_USERNAME,
  OWNER_AUTH_SALT,
  OWNER_SESSION_TTL_MS,
  computePortalCredentialHash,
  createOwnerSessionToken,
  normalizePortalUsername,
  saveOwnerSessionToStorage,
} from './ownerAuthLogic';
import {
  clearOwnerAuthSessionStorage,
  persistOwnerAuthSession,
} from './unifiedAuthSession';
import {
  OWNER_GOOGLE_REDIRECT_PENDING_KEY,
  OWNER_MAX_FAILED_ATTEMPTS,
  OWNER_MIN_PASSWORD_LENGTH,
  clearLocalLockoutState,
  computeNextFailedAttemptState,
  evaluatePasswordStrength,
  formatOwnerLockoutMessage,
  getRemainingLockoutMinutes,
  hashSecret,
  isOwnerLockedOut,
  isValidOwnerEmail,
  matchAuthorizedOwnerGoogleEmail,
  mergeOwnerLockoutStates,
  normalizeOwnerEmail,
  readLocalLockoutState,
  writeLocalLockoutState,
  type OwnerEmailMatchRole,
  type OwnerLockoutState,
} from './ownerSecurityLogic';

export * from './ownerSecurityLogic';

export const OWNER_AUTH_SESSION_KEY = 'suppermart_owner_auth';
export const OWNER_ACCESS_DENIED_ERROR =
  'Access Denied: This Gmail account is not added as an Owner in Firebase.';

export interface OwnerGoogleLoginResult {
  ok: boolean;
  email?: string;
  matchedRole?: OwnerEmailMatchRole;
  bootstrapped?: boolean;
  uid?: string;
  username?: string;
  redirecting?: boolean;
  cancelled?: boolean;
  error?: string;
}

export interface OwnerPasswordVerifyResult {
  ok: boolean;
  uid?: string;
  username?: string;
  proofHash?: string;
  sha256Hash?: string;
  lockedOut?: boolean;
  lockoutUntil?: number | null;
  remainingMinutes?: number;
  failedAttempts?: number;
  attemptsRemaining?: number;
  error?: string;
}

export interface OwnerSecurityActor {
  uid: string;
  email: string;
  role: 'owner' | 'staff';
}

interface RemoteOwnerAuthDoc {
  exists: boolean;
  username: string;
  salt: string;
  primaryGoogleEmail: string | null;
  backupGoogleEmail: string | null;
  failedAttempts: number;
  lockoutUntil: number | null;
  lastOwnerLoginAtMs: number | null;
  passwordUpdatedAtMs: number | null;
  updatedAtMs: number | null;
}

function timestampToMs(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (
    value &&
    typeof value === 'object' &&
    'toMillis' in value &&
    typeof (value as { toMillis?: unknown }).toMillis === 'function'
  ) {
    try {
      return (value as { toMillis: () => number }).toMillis();
    } catch {
      return null;
    }
  }
  return null;
}

export function persistOwnerPortalSessions(params: {
  uid: string;
  username: string;
  email?: string;
  authMethod: 'password' | 'google' | 'firebase';
  sessionProof: string;
}): void {
  const now = Date.now();
  const username =
    normalizePortalUsername(params.username) || DEFAULT_OWNER_USERNAME;
  const email = params.email ? normalizeOwnerEmail(params.email) : undefined;

  persistOwnerAuthSession({
    uid: params.uid,
    username,
    ...(email ? { email } : {}),
    role: 'owner',
    authMethod: params.authMethod,
    authenticatedAtMs: now,
    expiresAtMs: now + OWNER_SESSION_TTL_MS,
  });

  const token = createOwnerSessionToken({
    uid: params.uid,
    username,
    ...(email ? { email } : {}),
    authMethod: params.authMethod,
    sessionProof: params.sessionProof,
    nowMs: now,
  });
  saveOwnerSessionToStorage(token);
}

export function clearOwnerPortalSessions(): void {
  clearOwnerAuthSessionStorage();
  saveOwnerSessionToStorage(null);
}

function isOfflineFirestoreError(error: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return true;
  }
  if (!error || typeof error !== 'object') return false;
  const code =
    'code' in error
      ? String((error as { code?: unknown }).code || '').toLowerCase()
      : '';
  const message =
    'message' in error
      ? String((error as { message?: unknown }).message || '').toLowerCase()
      : String(error).toLowerCase();
  return (
    code === 'unavailable' ||
    message.includes('offline') ||
    message.includes('unavailable') ||
    message.includes('network')
  );
}

async function fetchOwnerAuthSnapshot() {
  const ref = doc(db, 'settings', 'ownerAuth');
  try {
    return await getDocFromServer(ref);
  } catch (error) {
    if (isOfflineFirestoreError(error)) {
      return await getDoc(ref);
    }
    throw error;
  }
}

export function buildOwnerEmailAllowlist(
  data: Record<string, unknown> | undefined
): string[] {
  if (!data) return [];
  const candidates: unknown[] = [];

  if (Array.isArray(data.allowedEmails)) {
    candidates.push(...data.allowedEmails);
  }
  if (typeof data.primaryGoogleEmail === 'string') {
    candidates.push(data.primaryGoogleEmail);
  }
  if (typeof data.backupGoogleEmail === 'string') {
    candidates.push(data.backupGoogleEmail);
  }

  const seen = new Set<string>();
  const allowlist: string[] = [];
  for (const entry of candidates) {
    if (typeof entry !== 'string') continue;
    const normalized = entry.trim().toLowerCase();
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    allowlist.push(normalized);
  }
  return allowlist;
}

async function revokeAndDenyOwnerAccess(): Promise<never> {
  try {
    await signOut(auth);
  } catch {
    // ignore signOut errors
  }
  try {
    sessionStorage.removeItem('suppermart_owner_auth');
  } catch {
    // ignore storage errors
  }
  clearOwnerPortalSessions();
  throw new Error(OWNER_ACCESS_DENIED_ERROR);
}

async function readRemoteOwnerAuthDoc(): Promise<RemoteOwnerAuthDoc> {
  if (!auth.currentUser) {
    try {
      await signInAnonymously(auth);
    } catch {
      // proceed to fallback defaults
    }
  }

  try {
    const snap = await fetchOwnerAuthSnapshot();
    if (!snap.exists()) {
      return {
        exists: false,
        username: DEFAULT_OWNER_USERNAME,
        salt: OWNER_AUTH_SALT,
        primaryGoogleEmail: null,
        backupGoogleEmail: null,
        failedAttempts: 0,
        lockoutUntil: null,
        lastOwnerLoginAtMs: null,
        passwordUpdatedAtMs: null,
        updatedAtMs: null,
      };
    }

    const d = snap.data();
    const username =
      typeof d.username === 'string' && d.username.trim()
        ? normalizePortalUsername(d.username) || DEFAULT_OWNER_USERNAME
        : DEFAULT_OWNER_USERNAME;
    const salt =
      typeof d.salt === 'string' && d.salt.trim()
        ? d.salt.trim()
        : OWNER_AUTH_SALT;
    const primaryGoogleEmail =
      typeof d.primaryGoogleEmail === 'string' && d.primaryGoogleEmail.trim()
        ? normalizeOwnerEmail(d.primaryGoogleEmail)
        : null;
    const backupGoogleEmail =
      typeof d.backupGoogleEmail === 'string' && d.backupGoogleEmail.trim()
        ? normalizeOwnerEmail(d.backupGoogleEmail)
        : null;
    const failedAttempts =
      typeof d.failedAttempts === 'number' && Number.isFinite(d.failedAttempts)
        ? Math.max(0, Math.floor(d.failedAttempts))
        : 0;
    const lockoutUntil =
      typeof d.lockoutUntil === 'number' && Number.isFinite(d.lockoutUntil)
        ? d.lockoutUntil
        : null;

    return {
      exists: true,
      username,
      salt,
      primaryGoogleEmail,
      backupGoogleEmail,
      failedAttempts,
      lockoutUntil,
      lastOwnerLoginAtMs: timestampToMs(d.lastOwnerLoginAt),
      passwordUpdatedAtMs: timestampToMs(d.passwordUpdatedAt),
      updatedAtMs: timestampToMs(d.updatedAt),
    };
  } catch {
    return {
      exists: false,
      username: DEFAULT_OWNER_USERNAME,
      salt: OWNER_AUTH_SALT,
      primaryGoogleEmail: null,
      backupGoogleEmail: null,
      failedAttempts: 0,
      lockoutUntil: null,
      lastOwnerLoginAtMs: null,
      passwordUpdatedAtMs: null,
      updatedAtMs: null,
    };
  }
}

/**
 * Verifies that the signed-in Google user is manually listed in Firestore
 * `settings/ownerAuth` (`allowedEmails`, `primaryGoogleEmail`, or
 * `backupGoogleEmail`). Never auto-creates or bootstraps `settings/ownerAuth`.
 *
 * If `settings/ownerAuth` does not exist or the user is not verified/listed,
 * immediately signs out, removes `suppermart_owner_auth` from `sessionStorage`,
 * and throws `OWNER_ACCESS_DENIED_ERROR`.
 */
export async function verifyOwnerSession(
  targetUser?: User | null
): Promise<OwnerGoogleLoginResult> {
  const user = targetUser === undefined ? auth.currentUser : targetUser;
  const email =
    typeof user?.email === 'string' ? user.email.trim().toLowerCase() : '';

  if (!user || user.isAnonymous || !email || user.emailVerified !== true) {
    return await revokeAndDenyOwnerAccess();
  }

  let snap;
  try {
    snap = await fetchOwnerAuthSnapshot();
  } catch {
    return await revokeAndDenyOwnerAccess();
  }

  if (!snap.exists()) {
    return await revokeAndDenyOwnerAccess();
  }

  const data = snap.data() as Record<string, unknown>;
  const allowlist = buildOwnerEmailAllowlist(data);

  if (allowlist.length === 0 || !allowlist.includes(email)) {
    return await revokeAndDenyOwnerAccess();
  }

  const username =
    typeof data.username === 'string' && data.username.trim()
      ? normalizePortalUsername(data.username) || DEFAULT_OWNER_USERNAME
      : DEFAULT_OWNER_USERNAME;
  const primaryGoogleEmail =
    typeof data.primaryGoogleEmail === 'string' && data.primaryGoogleEmail.trim()
      ? data.primaryGoogleEmail.trim().toLowerCase()
      : null;
  const backupGoogleEmail =
    typeof data.backupGoogleEmail === 'string' && data.backupGoogleEmail.trim()
      ? data.backupGoogleEmail.trim().toLowerCase()
      : null;

  const matchedRole: OwnerEmailMatchRole =
    matchAuthorizedOwnerGoogleEmail(email, {
      primaryGoogleEmail,
      backupGoogleEmail,
    }) || 'primary';

  // Clear any password lockout & record lastOwnerLoginAt (non-blocking; never writes emails)
  try {
    await updateDoc(doc(db, 'settings', 'ownerAuth'), {
      failedAttempts: 0,
      lockoutUntil: null,
      lastOwnerLoginAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // non-blocking metadata refresh
  }

  clearLocalLockoutState();
  persistOwnerPortalSessions({
    uid: user.uid,
    username,
    email,
    authMethod: 'google',
    sessionProof: `google:${user.uid}`,
  });

  return {
    ok: true,
    email,
    matchedRole,
    bootstrapped: false,
    uid: user.uid,
    username,
  };
}

/**
 * Signs the Owner in via Firebase Google Authentication using an account
 * manually allowlisted in Firestore `settings/ownerAuth`.
 * Falls back automatically from `signInWithPopup` to `signInWithRedirect` if
 * popups are blocked (e.g., mobile PWA / iOS Safari).
 */
export async function loginOwnerWithGoogle(): Promise<OwnerGoogleLoginResult> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });

  let credential;
  try {
    credential = await signInWithPopup(auth, provider);
  } catch (err: unknown) {
    const code =
      err && typeof err === 'object' && 'code' in err
        ? String((err as { code?: unknown }).code || '')
        : '';

    if (
      code === 'auth/popup-blocked' ||
      code === 'auth/operation-not-supported-in-this-environment'
    ) {
      try {
        sessionStorage.setItem(OWNER_GOOGLE_REDIRECT_PENDING_KEY, '1');
      } catch {
        // ignore storage errors
      }
      await signInWithRedirect(auth, provider);
      return { ok: false, redirecting: true };
    }

    if (
      code === 'auth/popup-closed-by-user' ||
      code === 'auth/cancelled-popup-request'
    ) {
      return {
        ok: false,
        cancelled: true,
        error: 'Google sign-in was cancelled.',
      };
    }

    return {
      ok: false,
      error:
        'Google sign-in failed. Please check your connection or use your Owner password.',
    };
  }

  return await verifyOwnerSession(credential.user);
}

/**
 * Completes a pending Google Auth redirect login if the user was redirected
 * from a mobile PWA or popup-blocked browser.
 */
export async function handlePendingGoogleOwnerRedirect(): Promise<OwnerGoogleLoginResult | null> {
  let isPending = false;
  try {
    isPending =
      sessionStorage.getItem(OWNER_GOOGLE_REDIRECT_PENDING_KEY) === '1';
  } catch {
    isPending = false;
  }
  if (!isPending) return null;

  try {
    sessionStorage.removeItem(OWNER_GOOGLE_REDIRECT_PENDING_KEY);
  } catch {
    // ignore
  }

  let result;
  try {
    result = await getRedirectResult(auth);
  } catch {
    return null;
  }
  if (!result?.user) return null;
  return await verifyOwnerSession(result.user);
}

/**
 * Checks whether a currently signed-in non-anonymous Firebase user matches
 * the Firestore server allowlist in `settings/ownerAuth`.
 */
export async function checkCurrentGoogleUserIsWhitelistedOwner(
  user: User | null
): Promise<{ authorized: boolean; matchedRole: OwnerEmailMatchRole; email?: string }> {
  const email =
    typeof user?.email === 'string' ? user.email.trim().toLowerCase() : '';
  if (!user || user.isAnonymous || !email || user.emailVerified !== true) {
    return { authorized: false, matchedRole: null };
  }

  let snap;
  try {
    snap = await fetchOwnerAuthSnapshot();
  } catch {
    return { authorized: false, matchedRole: null };
  }

  if (!snap.exists()) {
    await signOut(auth).catch(() => undefined);
    try {
      sessionStorage.removeItem('suppermart_owner_auth');
    } catch {
      // ignore
    }
    clearOwnerPortalSessions();
    return { authorized: false, matchedRole: null };
  }

  const data = snap.data() as Record<string, unknown>;
  const allowlist = buildOwnerEmailAllowlist(data);
  if (allowlist.length === 0 || !allowlist.includes(email)) {
    await signOut(auth).catch(() => undefined);
    try {
      sessionStorage.removeItem('suppermart_owner_auth');
    } catch {
      // ignore
    }
    clearOwnerPortalSessions();
    return { authorized: false, matchedRole: null };
  }

  const primaryGoogleEmail =
    typeof data.primaryGoogleEmail === 'string' && data.primaryGoogleEmail.trim()
      ? data.primaryGoogleEmail.trim().toLowerCase()
      : null;
  const backupGoogleEmail =
    typeof data.backupGoogleEmail === 'string' && data.backupGoogleEmail.trim()
      ? data.backupGoogleEmail.trim().toLowerCase()
      : null;
  const matchedRole: OwnerEmailMatchRole =
    matchAuthorizedOwnerGoogleEmail(email, {
      primaryGoogleEmail,
      backupGoogleEmail,
    }) || 'primary';

  return {
    authorized: true,
    matchedRole,
    email,
  };
}

/**
 * Verifies the Owner password using SHA-256 hashing + server-enforced Firestore
 * portal session proof with a 5-attempt, 5-minute brute-force lockout tracked in
 * both `settings/ownerAuth` and `localStorage`.
 *
 * Shared by `TeamLoginModal`, `OwnerLoginGate`, and `ResetOrdersModal`.
 */
export async function verifyOwnerPassword(
  plainPassword: string,
  usernameInput?: string,
  options?: { createSession?: boolean }
): Promise<OwnerPasswordVerifyResult> {
  const rawPassword = String(plainPassword || '').trim();
  const now = Date.now();

  if (!auth.currentUser) {
    try {
      await signInAnonymously(auth);
    } catch {
      // continue to check lockout
    }
  }

  const localState = readLocalLockoutState();
  const meta = await readRemoteOwnerAuthDoc();
  const remoteState: OwnerLockoutState = {
    failedAttempts: meta.failedAttempts,
    lockoutUntil: meta.lockoutUntil,
  };
  const merged = mergeOwnerLockoutStates(localState, remoteState, now);

  if (isOwnerLockedOut(merged, now) && merged.lockoutUntil) {
    writeLocalLockoutState(merged);
    return {
      ok: false,
      lockedOut: true,
      lockoutUntil: merged.lockoutUntil,
      remainingMinutes: getRemainingLockoutMinutes(merged.lockoutUntil, now),
      failedAttempts: merged.failedAttempts,
      attemptsRemaining: 0,
      error: formatOwnerLockoutMessage(merged.lockoutUntil, now),
    };
  }

  const expectedUsername = meta.username || DEFAULT_OWNER_USERNAME;
  const suppliedUsername = usernameInput
    ? normalizePortalUsername(usernameInput)
    : expectedUsername;

  const recordFailedAttempt = async (): Promise<OwnerPasswordVerifyResult> => {
    const nextState = computeNextFailedAttemptState(merged, now);
    writeLocalLockoutState(nextState);

    try {
      const ref = doc(db, 'settings', 'ownerAuth');
      if (!meta.exists) {
        await setDoc(ref, {
          username: DEFAULT_OWNER_USERNAME,
          salt: OWNER_AUTH_SALT,
          failedAttempts: 1,
          lockoutUntil: null,
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(ref, {
          failedAttempts: nextState.failedAttempts,
          lockoutUntil: nextState.lockoutUntil,
          updatedAt: serverTimestamp(),
        });
      }
    } catch {
      // Local lockout still enforces protection even if offline
    }

    if (nextState.lockoutUntil && nextState.lockoutUntil > now) {
      return {
        ok: false,
        lockedOut: true,
        lockoutUntil: nextState.lockoutUntil,
        remainingMinutes: getRemainingLockoutMinutes(
          nextState.lockoutUntil,
          now
        ),
        failedAttempts: nextState.failedAttempts,
        attemptsRemaining: 0,
        error: formatOwnerLockoutMessage(nextState.lockoutUntil, now),
      };
    }

    const attemptsRemaining = Math.max(
      0,
      OWNER_MAX_FAILED_ATTEMPTS - nextState.failedAttempts
    );
    return {
      ok: false,
      lockedOut: false,
      failedAttempts: nextState.failedAttempts,
      attemptsRemaining,
      error: 'Incorrect Owner password.',
    };
  };

  if (!rawPassword || suppliedUsername !== expectedUsername) {
    return await recordFailedAttempt();
  }

  const [proofHash, sha256Hash] = await Promise.all([
    computePortalCredentialHash(meta.salt, expectedUsername, rawPassword),
    hashSecret(rawPassword),
  ]);

  try {
    const portalSession = await establishPortalSession({
      role: 'owner',
      actorId: expectedUsername,
      proofHash,
      ttlMs: OWNER_SESSION_TTL_MS,
    });

    // Valid password: reset failedAttempts & lockoutUntil both locally and in Firestore
    clearLocalLockoutState();
    try {
      await setDoc(
        doc(db, 'settings', 'ownerAuth'),
        {
          username: expectedUsername,
          salt: meta.salt,
          ...(meta.primaryGoogleEmail
            ? { primaryGoogleEmail: meta.primaryGoogleEmail }
            : {}),
          ...(meta.backupGoogleEmail
            ? { backupGoogleEmail: meta.backupGoogleEmail }
            : {}),
          failedAttempts: 0,
          lockoutUntil: null,
          lastOwnerLoginAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    } catch {
      // non-blocking counter reset
    }

    if (options?.createSession !== false) {
      persistOwnerPortalSessions({
        uid: portalSession.uid,
        username: expectedUsername,
        authMethod: 'password',
        sessionProof: proofHash,
      });
    }

    return {
      ok: true,
      uid: portalSession.uid,
      username: expectedUsername,
      proofHash,
      sha256Hash,
    };
  } catch {
    return await recordFailedAttempt();
  }
}

export async function fetchOwnerSecuritySettings(): Promise<OwnerAuthSettings> {
  const meta = await readRemoteOwnerAuthDoc();
  return {
    username: meta.username,
    salt: meta.salt,
    primaryGoogleEmail: meta.primaryGoogleEmail,
    backupGoogleEmail: meta.backupGoogleEmail,
    failedAttempts: meta.failedAttempts,
    lockoutUntil: meta.lockoutUntil,
    lastOwnerLoginAtMs: meta.lastOwnerLoginAtMs,
    passwordUpdatedAtMs: meta.passwordUpdatedAtMs,
    updatedAtMs: meta.updatedAtMs ?? undefined,
  };
}

export async function saveOwnerGoogleAccounts(params: {
  primaryGoogleEmail: string;
  backupGoogleEmail: string;
  actor: OwnerSecurityActor;
}): Promise<{ primaryGoogleEmail: string; backupGoogleEmail: string }> {
  const primary = normalizeOwnerEmail(params.primaryGoogleEmail);
  const backup = normalizeOwnerEmail(params.backupGoogleEmail);

  if (primary && !isValidOwnerEmail(primary)) {
    throw new Error('Please enter a valid Primary Google email address.');
  }
  if (backup && !isValidOwnerEmail(backup)) {
    throw new Error('Please enter a valid Backup Google email address.');
  }
  if (primary && backup && primary === backup) {
    throw new Error(
      'Primary and Backup Google accounts must be two different Gmail addresses.'
    );
  }

  const meta = await readRemoteOwnerAuthDoc();
  await setDoc(
    doc(db, 'settings', 'ownerAuth'),
    {
      username: meta.username || DEFAULT_OWNER_USERNAME,
      salt: meta.salt || OWNER_AUTH_SALT,
      primaryGoogleEmail: primary,
      backupGoogleEmail: backup,
      failedAttempts: 0,
      lockoutUntil: null,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );

  try {
    await addDoc(collection(db, 'auditLogs'), {
      actorUid: params.actor.uid,
      actorEmail: params.actor.email,
      actorRole: params.actor.role,
      action: 'update_owner_google_accounts',
      targetCollection: 'settings',
      targetId: 'ownerAuth',
      details: `Updated Owner Google allowlist (primary: ${primary || 'none'}, backup: ${backup || 'none'}).`,
      createdAt: serverTimestamp(),
    });
  } catch {
    // non-blocking audit log
  }

  return { primaryGoogleEmail: primary, backupGoogleEmail: backup };
}

export async function updateOwnerPasswordSecure(params: {
  currentPassword?: string;
  newPassword: string;
  signedInViaGoogle: boolean;
  actor: OwnerSecurityActor;
}): Promise<{ username: string }> {
  const trimmedNew = String(params.newPassword || '').trim();
  const strength = evaluatePasswordStrength(trimmedNew);
  if (!strength.meetsMinLength) {
    throw new Error(
      `New password must be at least ${OWNER_MIN_PASSWORD_LENGTH} characters long.`
    );
  }

  if (!params.signedInViaGoogle) {
    const trimmedCurrent = String(params.currentPassword || '').trim();
    if (!trimmedCurrent) {
      throw new Error('Please enter your current Owner password.');
    }
    const check = await verifyOwnerPassword(trimmedCurrent, undefined, {
      createSession: false,
    });
    if (!check.ok) {
      throw new Error(check.error || 'Current Owner password is incorrect.');
    }
  }

  const meta = await readRemoteOwnerAuthDoc();
  const username = meta.username || DEFAULT_OWNER_USERNAME;
  const salt = meta.salt || OWNER_AUTH_SALT;

  const [passwordHash, sha256Hash] = await Promise.all([
    computePortalCredentialHash(salt, username, trimmedNew),
    hashSecret(trimmedNew),
  ]);

  await setDoc(doc(db, 'adminConfig', 'ownerAuthSecret'), {
    username,
    passwordHash,
    sha256Hash,
    updatedAt: serverTimestamp(),
  });

  await setDoc(
    doc(db, 'settings', 'ownerAuth'),
    {
      username,
      salt,
      primaryGoogleEmail: meta.primaryGoogleEmail || '',
      backupGoogleEmail: meta.backupGoogleEmail || '',
      failedAttempts: 0,
      lockoutUntil: null,
      passwordUpdatedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );

  clearLocalLockoutState();

  // Keep current Owner portal session valid immediately after rotation
  if (!params.signedInViaGoogle) {
    try {
      const portalSession = await establishPortalSession({
        role: 'owner',
        actorId: username,
        proofHash: passwordHash,
        ttlMs: OWNER_SESSION_TTL_MS,
      });
      persistOwnerPortalSessions({
        uid: portalSession.uid,
        username,
        authMethod: 'password',
        sessionProof: passwordHash,
      });
    } catch {
      // session remains valid until expiry
    }
  }

  try {
    await addDoc(collection(db, 'auditLogs'), {
      actorUid: params.actor.uid,
      actorEmail: params.actor.email,
      actorRole: params.actor.role,
      action: 'update_owner_password',
      targetCollection: 'adminConfig',
      targetId: 'ownerAuthSecret',
      details: params.signedInViaGoogle
        ? 'Owner updated SHA-256 hashed password (authenticated via Google).'
        : 'Owner updated SHA-256 hashed password.',
      createdAt: serverTimestamp(),
    });
  } catch {
    // non-blocking audit log
  }

  return { username };
}
