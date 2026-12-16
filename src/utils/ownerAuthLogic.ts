export const OWNER_AUTH_SALT = 'suppermart-owner-v1';
export const WAREHOUSE_AUTH_SALT = 'suppermart-warehouse-v1';

export const DEFAULT_OWNER_USERNAME = 'owner';
// SHA-256('suppermart-owner-v1:owner:Suppermart@2026')
export const DEFAULT_OWNER_PASSWORD_HASH =
  '36d25be1bd3e8f77cea4ad59d8ccaeb8bd4bae1d660ece07cc7e665fb359719e';

export const DEFAULT_WAREHOUSE_TEST_USERNAME = 'staff1';
// SHA-256('suppermart-warehouse-v1:staff1:1234')
export const DEFAULT_WAREHOUSE_TEST_PASSWORD_HASH =
  '3eda9d32dfbb435cd81e4f983d39ade75de56ac1049f18df7e3cbc4ede58a206';

export const OWNER_SESSION_STORAGE_KEY = 'suppermart_owner_session_v1';
export const WAREHOUSE_SESSION_STORAGE_KEY = 'suppermart_warehouse_session';
export const OWNER_SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

export interface OwnerSessionToken {
  role: 'owner';
  username: string;
  uid: string;
  email?: string;
  authMethod: 'password' | 'google' | 'firebase';
  sessionProof: string;
  issuedAtMs: number;
  expiresAtMs: number;
}

export interface WarehouseStaffSession {
  role: 'warehouse';
  staffId: string;
  username: string;
  name: string;
  assignedZone: string;
  loggedInAtMs: number;
}

export function normalizePortalUsername(raw: string): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '')
    .slice(0, 40);
}

export function isValidPortalUsername(raw: string): boolean {
  const clean = normalizePortalUsername(raw);
  return clean.length >= 2 && clean.length <= 40 && /^[a-z0-9_-]+$/.test(clean);
}

export function isPortalRoleAllowedForAdmin(role: string | null | undefined): boolean {
  return role === 'owner';
}

export async function computePortalCredentialHash(
  salt: string,
  username: string,
  password: string
): Promise<string> {
  const normalizedUser = normalizePortalUsername(username);
  const input = `${salt}:${normalizedUser}:${password}`;
  const data = new TextEncoder().encode(input);
  const hashBuffer = await globalThis.crypto.subtle.digest('SHA-256', data);
  const bytes = new Uint8Array(hashBuffer);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function verifyOwnerCredentialsLocally(params: {
  username: string;
  password: string;
  expectedUsername?: string;
  expectedHash?: string;
  salt?: string;
}): Promise<{ ok: boolean; normalizedUsername: string; proofHash: string }> {
  const normalizedUsername = normalizePortalUsername(params.username);
  const targetUsername = normalizePortalUsername(
    params.expectedUsername || DEFAULT_OWNER_USERNAME
  );
  const salt = (params.salt || OWNER_AUTH_SALT).trim() || OWNER_AUTH_SALT;
  const targetHash = (params.expectedHash || DEFAULT_OWNER_PASSWORD_HASH).trim();

  if (!normalizedUsername || !params.password) {
    return { ok: false, normalizedUsername, proofHash: '' };
  }

  const proofHash = await computePortalCredentialHash(
    salt,
    normalizedUsername,
    params.password
  );
  const ok = normalizedUsername === targetUsername && proofHash === targetHash;
  return { ok, normalizedUsername, proofHash };
}

export function createOwnerSessionToken(params: {
  username: string;
  uid: string;
  email?: string;
  authMethod: 'password' | 'google' | 'firebase';
  sessionProof: string;
  nowMs?: number;
}): OwnerSessionToken {
  const issuedAtMs = params.nowMs ?? Date.now();
  return {
    role: 'owner',
    username: normalizePortalUsername(params.username) || DEFAULT_OWNER_USERNAME,
    uid: String(params.uid || '').trim(),
    ...(params.email ? { email: params.email.trim().toLowerCase() } : {}),
    authMethod: params.authMethod,
    sessionProof: String(params.sessionProof || '').trim().slice(0, 128),
    issuedAtMs,
    expiresAtMs: issuedAtMs + OWNER_SESSION_TTL_MS,
  };
}

export function isOwnerSessionValid(
  session: unknown,
  nowMs: number = Date.now()
): session is OwnerSessionToken {
  if (!session || typeof session !== 'object') return false;
  const s = session as Partial<OwnerSessionToken>;
  return (
    s.role === 'owner' &&
    typeof s.username === 'string' &&
    s.username.trim().length >= 2 &&
    typeof s.uid === 'string' &&
    s.uid.trim().length >= 1 &&
    (s.authMethod === 'password' ||
      s.authMethod === 'google' ||
      s.authMethod === 'firebase') &&
    typeof s.sessionProof === 'string' &&
    s.sessionProof.length >= 8 &&
    typeof s.expiresAtMs === 'number' &&
    Number.isFinite(s.expiresAtMs) &&
    s.expiresAtMs > nowMs
  );
}

export function loadOwnerSessionFromStorage(
  storage: Pick<Storage, 'getItem' | 'removeItem'> | null = typeof window !== 'undefined'
    ? window.sessionStorage
    : null,
  nowMs: number = Date.now()
): OwnerSessionToken | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(OWNER_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (!isOwnerSessionValid(parsed, nowMs)) {
      storage.removeItem(OWNER_SESSION_STORAGE_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export interface OwnerPortalSession {
  uid: string;
  username: string;
  email?: string;
  role: 'owner';
  authMethod: 'password' | 'google' | 'firebase';
  authenticatedAtMs: number;
  expiresAtMs: number;
}

export function serializeOwnerSession(session: OwnerPortalSession): string {
  return JSON.stringify(session);
}

export function parseOwnerSession(
  raw: string | null | undefined,
  nowMs: number = Date.now()
): OwnerPortalSession | null {
  if (!raw || typeof raw !== 'string') return null;
  try {
    const parsed = JSON.parse(raw) as Partial<OwnerPortalSession>;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      parsed.role !== 'owner' ||
      typeof parsed.uid !== 'string' ||
      parsed.uid.trim().length < 1 ||
      typeof parsed.username !== 'string' ||
      parsed.username.trim().length < 2 ||
      (parsed.authMethod !== 'password' &&
        parsed.authMethod !== 'google' &&
        parsed.authMethod !== 'firebase') ||
      typeof parsed.authenticatedAtMs !== 'number' ||
      !Number.isFinite(parsed.authenticatedAtMs) ||
      typeof parsed.expiresAtMs !== 'number' ||
      !Number.isFinite(parsed.expiresAtMs) ||
      parsed.expiresAtMs <= nowMs
    ) {
      return null;
    }
    return {
      uid: parsed.uid.trim(),
      username: normalizePortalUsername(parsed.username) || DEFAULT_OWNER_USERNAME,
      ...(typeof parsed.email === 'string' && parsed.email.trim()
        ? { email: parsed.email.trim().toLowerCase() }
        : {}),
      role: 'owner',
      authMethod: parsed.authMethod,
      authenticatedAtMs: parsed.authenticatedAtMs,
      expiresAtMs: parsed.expiresAtMs,
    };
  } catch {
    return null;
  }
}

export function saveOwnerSessionToStorage(
  session: OwnerSessionToken | null,
  storage: Pick<Storage, 'setItem' | 'removeItem'> | null = typeof window !== 'undefined'
    ? window.sessionStorage
    : null
): void {
  if (!storage) return;
  try {
    if (!session) {
      storage.removeItem(OWNER_SESSION_STORAGE_KEY);
    } else {
      storage.setItem(OWNER_SESSION_STORAGE_KEY, JSON.stringify(session));
    }
  } catch {
    // ignore storage errors
  }
}
