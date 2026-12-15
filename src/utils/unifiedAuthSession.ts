import { normalizeDriverIdentifier } from './driverMetrics';
import {
  OWNER_SESSION_STORAGE_KEY,
  WAREHOUSE_SESSION_STORAGE_KEY,
  normalizePortalUsername,
  parseOwnerSession,
  serializeOwnerSession,
  type OwnerPortalSession,
} from './ownerAuthLogic';

export const OWNER_AUTH_SESSION_KEY = 'suppermart_owner_auth';
export const DRIVER_SESSION_PRIMARY_KEY = 'suppermart_driver_session';
export const DRIVER_SESSION_V2_KEY = 'suppermart_driver_session_v2';
export const OWNER_AUTH_CHANGED_EVENT = 'suppermart:owner-auth-changed';

export interface StoredWarehouseSessionPayload {
  staffId: string;
  username: string;
  name: string;
  assignedZone: string;
  proofHash: string;
  loggedInAtMs: number;
}

export interface StoredDriverSessionPayload {
  driverId: string;
  name: string;
  phone: string;
  driverCode: string;
  mode: 'demo' | 'pin' | 'staff';
  loggedInAtMs: number;
}

function dispatchOwnerAuthChanged(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event(OWNER_AUTH_CHANGED_EVENT));
}

/**
 * Reads an active Owner session from either `suppermart_owner_auth` or
 * `suppermart_owner_session_v1` in sessionStorage.
 */
export function loadActiveOwnerAuthSession(
  storage: Pick<Storage, 'getItem'> | null = typeof window !== 'undefined'
    ? window.sessionStorage
    : null,
  nowMs: number = Date.now()
): OwnerPortalSession | null {
  if (!storage) return null;
  try {
    const primary = parseOwnerSession(
      storage.getItem(OWNER_AUTH_SESSION_KEY),
      nowMs
    );
    if (primary) return primary;
    return parseOwnerSession(storage.getItem(OWNER_SESSION_STORAGE_KEY), nowMs);
  } catch {
    return null;
  }
}

/**
 * Persists a server-verified Owner session to both `suppermart_owner_auth`
 * and `suppermart_owner_session_v1` in sessionStorage and activates the Quick-Switch Bar.
 */
export function persistOwnerAuthSession(
  session: OwnerPortalSession,
  storage: Pick<Storage, 'setItem'> | null = typeof window !== 'undefined'
    ? window.sessionStorage
    : null
): void {
  if (!storage) return;
  const serialized = serializeOwnerSession(session);
  try {
    storage.setItem(OWNER_AUTH_SESSION_KEY, serialized);
    storage.setItem(OWNER_SESSION_STORAGE_KEY, serialized);
  } catch {
    // ignore storage quota / private mode restrictions
  }
  dispatchOwnerAuthChanged();
}

/**
 * Clears all Owner session keys from sessionStorage and updates the Quick-Switch Bar.
 */
export function clearOwnerAuthSessionStorage(
  storage: Pick<Storage, 'removeItem'> | null = typeof window !== 'undefined'
    ? window.sessionStorage
    : null
): void {
  if (storage) {
    try {
      storage.removeItem(OWNER_AUTH_SESSION_KEY);
      storage.removeItem(OWNER_SESSION_STORAGE_KEY);
    } catch {
      // ignore
    }
  }
  dispatchOwnerAuthChanged();
}

export function persistWarehouseSessionStorage(
  session: StoredWarehouseSessionPayload,
  storage: Pick<Storage, 'setItem'> | null = typeof window !== 'undefined'
    ? window.localStorage
    : null
): void {
  if (!storage) return;
  try {
    storage.setItem(WAREHOUSE_SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // ignore
  }
}

export function persistDriverSessionStorage(
  session: StoredDriverSessionPayload,
  storage: Pick<Storage, 'setItem'> | null = typeof window !== 'undefined'
    ? window.localStorage
    : null
): void {
  if (!storage) return;
  const serialized = JSON.stringify(session);
  try {
    storage.setItem(DRIVER_SESSION_PRIMARY_KEY, serialized);
    storage.setItem(DRIVER_SESSION_V2_KEY, serialized);
  } catch {
    // ignore
  }
}

/**
 * Builds candidate identifiers for matching a Driver document ID from
 * raw Name / Username / Phone / Driver Code inputs.
 */
export function buildDriverCandidateIds(rawInput: string): string[] {
  const candidates = new Set<string>();
  const trimmed = rawInput.trim();
  if (!trimmed) return [];

  const normalizedDriverId = normalizeDriverIdentifier(trimmed);
  if (normalizedDriverId) candidates.add(normalizedDriverId);

  const normalizedPortal = normalizePortalUsername(trimmed);
  if (normalizedPortal) candidates.add(normalizedPortal);

  const compact = trimmed.toLowerCase().replace(/[^a-z0-9_-]/g, '');
  if (compact) candidates.add(compact);

  return Array.from(candidates).filter((id) => id.length >= 2 && id.length <= 64);
}
