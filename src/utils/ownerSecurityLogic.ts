export const OWNER_MAX_FAILED_ATTEMPTS = 5;
export const OWNER_LOCKOUT_DURATION_MS = 5 * 60 * 1000; // 5 minutes
export const OWNER_MIN_PASSWORD_LENGTH = 8;
export const OWNER_LOCKOUT_STORAGE_KEY = 'suppermart_owner_lockout_v1';
export const OWNER_GOOGLE_REDIRECT_PENDING_KEY =
  'suppermart_google_redirect_pending';

export interface OwnerLockoutState {
  failedAttempts: number;
  lockoutUntil: number | null;
}

export interface OwnerGoogleAllowlist {
  primaryGoogleEmail?: string | null;
  backupGoogleEmail?: string | null;
}

export type OwnerEmailMatchRole = 'primary' | 'backup' | null;

export type PasswordStrengthLevel = 'weak' | 'medium' | 'strong';

export interface PasswordStrengthResult {
  level: PasswordStrengthLevel;
  score: number; // 0..4
  meetsMinLength: boolean;
}

/**
 * Computes a lowercase hex SHA-256 digest of a trimmed plaintext secret
 * using the standard Web Crypto API (`crypto.subtle.digest`).
 */
export async function hashSecret(plainText: string): Promise<string> {
  const normalized = String(plainText || '').trim();
  const encoded = new TextEncoder().encode(normalized);
  const digestBuffer = await globalThis.crypto.subtle.digest('SHA-256', encoded);
  const bytes = new Uint8Array(digestBuffer);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function normalizeOwnerEmail(email: string | null | undefined): string {
  return String(email || '')
    .trim()
    .toLowerCase();
}

export function isValidOwnerEmail(email: string): boolean {
  const normalized = normalizeOwnerEmail(email);
  if (!normalized || normalized.length > 160) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalized);
}

export function hasConfiguredGoogleOwnerEmails(
  config: OwnerGoogleAllowlist | null | undefined
): boolean {
  if (!config) return false;
  return (
    normalizeOwnerEmail(config.primaryGoogleEmail).length > 0 ||
    normalizeOwnerEmail(config.backupGoogleEmail).length > 0
  );
}

/**
 * Checks whether an authenticated Google email matches either the Owner's
 * Primary Gmail or Backup Gmail allowlist.
 */
export function matchAuthorizedOwnerGoogleEmail(
  email: string | null | undefined,
  config: OwnerGoogleAllowlist | null | undefined
): OwnerEmailMatchRole {
  const normalized = normalizeOwnerEmail(email);
  if (!normalized || !config) return null;

  const primary = normalizeOwnerEmail(config.primaryGoogleEmail);
  if (primary && normalized === primary) {
    return 'primary';
  }

  const backup = normalizeOwnerEmail(config.backupGoogleEmail);
  if (backup && normalized === backup) {
    return 'backup';
  }

  return null;
}

export function evaluatePasswordStrength(
  password: string
): PasswordStrengthResult {
  const trimmed = String(password || '').trim();
  const meetsMinLength = trimmed.length >= OWNER_MIN_PASSWORD_LENGTH;
  if (!trimmed) {
    return { level: 'weak', score: 0, meetsMinLength: false };
  }

  let score = 0;
  if (trimmed.length >= OWNER_MIN_PASSWORD_LENGTH) score += 1;
  if (trimmed.length >= 12) score += 1;
  if (/[a-z]/.test(trimmed) && /[A-Z]/.test(trimmed)) score += 1;
  if (/\d/.test(trimmed)) score += 1;
  if (/[^a-zA-Z0-9]/.test(trimmed)) score += 1;

  const cappedScore = Math.min(4, score);

  if (!meetsMinLength || cappedScore <= 1) {
    return { level: 'weak', score: cappedScore, meetsMinLength };
  }
  if (cappedScore >= 4) {
    return { level: 'strong', score: cappedScore, meetsMinLength };
  }
  return { level: 'medium', score: cappedScore, meetsMinLength };
}

export function isOwnerLockedOut(
  state: OwnerLockoutState | null | undefined,
  nowMs: number = Date.now()
): boolean {
  if (!state || typeof state.lockoutUntil !== 'number') return false;
  return Number.isFinite(state.lockoutUntil) && state.lockoutUntil > nowMs;
}

export function getRemainingLockoutSeconds(
  state: OwnerLockoutState | null | undefined,
  nowMs: number = Date.now()
): number {
  if (!isOwnerLockedOut(state, nowMs) || !state?.lockoutUntil) return 0;
  return Math.max(1, Math.ceil((state.lockoutUntil - nowMs) / 1000));
}

export function getRemainingLockoutMinutes(
  lockoutUntil: number | null | undefined,
  nowMs: number = Date.now()
): number {
  if (typeof lockoutUntil !== 'number' || !Number.isFinite(lockoutUntil)) {
    return 0;
  }
  if (lockoutUntil <= nowMs) return 0;
  return Math.max(1, Math.ceil((lockoutUntil - nowMs) / 60000));
}

export function formatOwnerLockoutMessage(
  lockoutUntil: number,
  nowMs: number = Date.now()
): string {
  const mins = getRemainingLockoutMinutes(lockoutUntil, nowMs);
  const unit = mins === 1 ? 'minute' : 'minutes';
  return `Too many failed attempts. Try again in ${mins} ${unit} or sign in with Google.`;
}

export function computeNextFailedAttemptState(
  current: OwnerLockoutState | null | undefined,
  nowMs: number = Date.now()
): OwnerLockoutState {
  const previousCount =
    typeof current?.failedAttempts === 'number' &&
    Number.isFinite(current.failedAttempts) &&
    current.failedAttempts >= 0
      ? Math.floor(current.failedAttempts)
      : 0;
  const nextCount = Math.min(100, previousCount + 1);
  const lockoutUntil =
    nextCount >= OWNER_MAX_FAILED_ATTEMPTS
      ? nowMs + OWNER_LOCKOUT_DURATION_MS
      : null;

  return {
    failedAttempts: nextCount,
    lockoutUntil,
  };
}

export function mergeOwnerLockoutStates(
  local: OwnerLockoutState | null | undefined,
  remote: OwnerLockoutState | null | undefined,
  nowMs: number = Date.now()
): OwnerLockoutState {
  const localAttempts =
    typeof local?.failedAttempts === 'number' &&
    Number.isFinite(local.failedAttempts)
      ? Math.max(0, Math.floor(local.failedAttempts))
      : 0;
  const remoteAttempts =
    typeof remote?.failedAttempts === 'number' &&
    Number.isFinite(remote.failedAttempts)
      ? Math.max(0, Math.floor(remote.failedAttempts))
      : 0;

  const localUntil =
    typeof local?.lockoutUntil === 'number' && local.lockoutUntil > nowMs
      ? local.lockoutUntil
      : null;
  const remoteUntil =
    typeof remote?.lockoutUntil === 'number' && remote.lockoutUntil > nowMs
      ? remote.lockoutUntil
      : null;

  let lockoutUntil: number | null = null;
  if (localUntil !== null && remoteUntil !== null) {
    lockoutUntil = Math.max(localUntil, remoteUntil);
  } else {
    lockoutUntil = localUntil ?? remoteUntil;
  }

  return {
    failedAttempts: Math.max(localAttempts, remoteAttempts),
    lockoutUntil,
  };
}

export function readLocalLockoutState(
  storage: Pick<Storage, 'getItem'> | null = typeof window !== 'undefined'
    ? window.localStorage
    : null
): OwnerLockoutState {
  if (!storage) return { failedAttempts: 0, lockoutUntil: null };
  try {
    const raw = storage.getItem(OWNER_LOCKOUT_STORAGE_KEY);
    if (!raw) return { failedAttempts: 0, lockoutUntil: null };
    const parsed = JSON.parse(raw) as Partial<OwnerLockoutState>;
    const failedAttempts =
      typeof parsed.failedAttempts === 'number' &&
      Number.isFinite(parsed.failedAttempts) &&
      parsed.failedAttempts >= 0
        ? Math.floor(parsed.failedAttempts)
        : 0;
    const lockoutUntil =
      typeof parsed.lockoutUntil === 'number' &&
      Number.isFinite(parsed.lockoutUntil)
        ? parsed.lockoutUntil
        : null;
    return { failedAttempts, lockoutUntil };
  } catch {
    return { failedAttempts: 0, lockoutUntil: null };
  }
}

export function writeLocalLockoutState(
  state: OwnerLockoutState,
  storage: Pick<Storage, 'setItem'> | null = typeof window !== 'undefined'
    ? window.localStorage
    : null
): void {
  if (!storage) return;
  try {
    storage.setItem(OWNER_LOCKOUT_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
}

export function clearLocalLockoutState(
  storage: Pick<Storage, 'removeItem'> | null = typeof window !== 'undefined'
    ? window.localStorage
    : null
): void {
  if (!storage) return;
  try {
    storage.removeItem(OWNER_LOCKOUT_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}
