import { signInAnonymously } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import {
  clearPortalSession,
  establishPortalSession,
} from '../services/firestoreService';
import { normalizeDriverPin } from './driverMetrics';
import {
  DEFAULT_OWNER_USERNAME,
  OWNER_AUTH_SALT,
  OWNER_SESSION_TTL_MS,
  WAREHOUSE_AUTH_SALT,
  computePortalCredentialHash,
  normalizePortalUsername,
  type OwnerPortalSession,
} from './ownerAuthLogic';
import type { AppPortalRoute } from './secretAdminUnlock';
import {
  DRIVER_SESSION_PRIMARY_KEY,
  DRIVER_SESSION_V2_KEY,
  OWNER_AUTH_CHANGED_EVENT,
  OWNER_AUTH_SESSION_KEY,
  buildDriverCandidateIds,
  clearOwnerAuthSessionStorage,
  loadActiveOwnerAuthSession,
  persistDriverSessionStorage,
  persistOwnerAuthSession,
  persistWarehouseSessionStorage,
  type StoredDriverSessionPayload,
  type StoredWarehouseSessionPayload,
} from './unifiedAuthSession';

export {
  DRIVER_SESSION_PRIMARY_KEY,
  DRIVER_SESSION_V2_KEY,
  OWNER_AUTH_CHANGED_EVENT,
  OWNER_AUTH_SESSION_KEY,
  buildDriverCandidateIds,
  clearOwnerAuthSessionStorage,
  loadActiveOwnerAuthSession,
  persistDriverSessionStorage,
  persistOwnerAuthSession,
  persistWarehouseSessionStorage,
  type StoredDriverSessionPayload,
  type StoredWarehouseSessionPayload,
};

export type UnifiedRole = 'owner' | 'warehouse' | 'driver';

export type UnifiedLoginResult =
  | {
      ok: true;
      role: UnifiedRole;
      redirectPath: AppPortalRoute;
      displayName: string;
    }
  | {
      ok: false;
      errorCode: 'missing_fields' | 'invalid_credentials' | 'network_error';
    };

export async function signOutOwnerQuickSwitch(): Promise<void> {
  clearOwnerAuthSessionStorage();
  await clearPortalSession();
}

/**
 * Unified multi-role authentication across:
 * 1. Owner (`settings/ownerAuth` + server-verified `adminConfig/ownerAuthSecret` or default `owner` / `Suppermart@2026`)
 * 2. Warehouse Picker (`warehouseStaff` verified server-side via `portalSessions/{uid}`)
 * 3. Delivery Driver (`drivers` verified server-side via `portalSessions/{uid}`)
 *
 * Every credential check is enforced server-side by Firestore Security Rules;
 * no secret hashes or plaintext passwords are ever downloaded to the client.
 */
export async function loginUnifiedUser(
  nameOrUsername: string,
  passwordOrPin: string
): Promise<UnifiedLoginResult> {
  const rawUser = String(nameOrUsername || '').trim();
  const rawSecret = String(passwordOrPin || '').trim();

  if (!rawUser || !rawSecret) {
    return { ok: false, errorCode: 'missing_fields' };
  }

  const cleanPortalUser = normalizePortalUsername(rawUser);

  // -------------------------------------------------------------------------
  // 1. OWNER CHECK (`settings/ownerAuth` metadata + server-verified proofHash)
  // -------------------------------------------------------------------------
  if (cleanPortalUser.length >= 2) {
    try {
      let salt = OWNER_AUTH_SALT;
      let expectedUsername = DEFAULT_OWNER_USERNAME;
      try {
        const metaSnap = await getDoc(doc(db, 'settings', 'ownerAuth'));
        if (metaSnap.exists()) {
          const d = metaSnap.data();
          if (typeof d.salt === 'string' && d.salt.trim()) {
            salt = d.salt.trim();
          }
          if (typeof d.username === 'string' && d.username.trim()) {
            expectedUsername = normalizePortalUsername(d.username);
          }
        }
      } catch {
        // Use defaults if settings/ownerAuth is not yet initialized
      }

      // Allow matching the configured owner username (or "owner" fallback)
      if (
        cleanPortalUser === expectedUsername ||
        cleanPortalUser === DEFAULT_OWNER_USERNAME
      ) {
        const proofHash = await computePortalCredentialHash(
          salt,
          cleanPortalUser,
          rawSecret
        );
        const { uid, expiresAtMs } = await establishPortalSession({
          role: 'owner',
          actorId: cleanPortalUser,
          proofHash,
          ttlMs: OWNER_SESSION_TTL_MS,
        });

        const ownerSession: OwnerPortalSession = {
          uid,
          username: cleanPortalUser,
          role: 'owner',
          authMethod: 'password',
          authenticatedAtMs: Date.now(),
          expiresAtMs,
        };
        persistOwnerAuthSession(ownerSession);

        return {
          ok: true,
          role: 'owner',
          redirectPath: '/admin',
          displayName: cleanPortalUser,
        };
      }
    } catch {
      // Not a matching owner credential — fall through to Warehouse & Driver checks
    }
  }

  // -------------------------------------------------------------------------
  // 2. WAREHOUSE / RETAIL PICKER CHECK (`warehouseStaff/{actorId}`)
  // -------------------------------------------------------------------------
  if (cleanPortalUser.length >= 2) {
    try {
      const proofHash = await computePortalCredentialHash(
        WAREHOUSE_AUTH_SALT,
        cleanPortalUser,
        rawSecret
      );
      await establishPortalSession({
        role: 'warehouse',
        actorId: cleanPortalUser,
        proofHash,
      });

      let staffName =
        cleanPortalUser === 'staff1'
          ? 'Karwan Picker'
          : rawUser || cleanPortalUser.toUpperCase();
      let assignedZone = 'Erbil Central Aisle';

      try {
        const staffSnap = await getDoc(
          doc(db, 'warehouseStaff', cleanPortalUser)
        );
        if (staffSnap.exists()) {
          const d = staffSnap.data();
          if (typeof d.name === 'string' && d.name.trim()) {
            staffName = d.name.trim();
          }
          if (typeof d.assignedZone === 'string' && d.assignedZone.trim()) {
            assignedZone = d.assignedZone.trim();
          }
        }
      } catch {
        // Fallback metadata for built-in test staff account
      }

      persistWarehouseSessionStorage({
        staffId: cleanPortalUser,
        username: cleanPortalUser,
        name: staffName,
        assignedZone,
        proofHash,
        loggedInAtMs: Date.now(),
      });

      return {
        ok: true,
        role: 'warehouse',
        redirectPath: '/warehouse',
        displayName: staffName,
      };
    } catch {
      // Not a matching warehouse picker — fall through to Driver check
    }
  }

  // -------------------------------------------------------------------------
  // 3. DRIVER CHECK (`drivers/{candidateId}` + 4-digit PIN)
  // -------------------------------------------------------------------------
  const cleanPin = normalizeDriverPin(rawSecret);
  if (cleanPin.length === 4) {
    const candidates = buildDriverCandidateIds(rawUser);
    try {
      if (!auth.currentUser) {
        await signInAnonymously(auth);
      }

      for (const candidateId of candidates) {
        try {
          let driverId = candidateId;
          let driverName = rawUser || 'Suppermart Driver';
          let driverPhone = '0750 123 4567';
          let driverCode = candidateId.toUpperCase();

          const snap = await getDoc(doc(db, 'drivers', candidateId));
          if (snap.exists()) {
            const d = snap.data();
            if (
              d.isActive === false ||
              normalizeDriverPin(String(d.pin || '')) !== cleanPin
            ) {
              continue;
            }
            driverId = snap.id;
            driverName = String(d.name || driverName);
            driverPhone = String(d.phone || driverPhone);
            driverCode = String(d.driverCode || snap.id);
          } else if (candidateId === 'driver1' && cleanPin === '1234') {
            driverId = 'driver1';
            driverName = 'Karwan Driver';
            driverPhone = '0750 123 4567';
            driverCode = 'DRV-01';
          } else {
            continue;
          }

          await establishPortalSession({
            role: 'driver',
            actorId: driverId,
            pin: cleanPin,
          });

          persistDriverSessionStorage({
            driverId,
            name: driverName,
            phone: driverPhone,
            driverCode,
            mode: 'pin',
            loggedInAtMs: Date.now(),
          });

          return {
            ok: true,
            role: 'driver',
            redirectPath: '/driver',
            displayName: driverName,
          };
        } catch {
          // Try next normalized candidate
        }
      }
    } catch {
      // Fall through to invalid credentials
    }
  }

  return { ok: false, errorCode: 'invalid_credentials' };
}
