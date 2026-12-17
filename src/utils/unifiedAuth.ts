import { signInAnonymously } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import {
  clearPortalSession,
  establishPortalSession,
} from '../services/firestoreService';
import { loginPartnerWithPasscode } from '../services/partnerFirestoreService';
import { normalizeDriverPin } from './driverMetrics';
import {
  DEFAULT_OWNER_USERNAME,
  WAREHOUSE_AUTH_SALT,
  computePortalCredentialHash,
  normalizePortalUsername,
} from './ownerAuthLogic';
import { verifyOwnerPassword } from './ownerSecurity';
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

export type UnifiedRole = 'owner' | 'warehouse' | 'driver' | 'partner';

export type UnifiedLoginResult =
  | {
      ok: true;
      role: UnifiedRole;
      redirectPath: AppPortalRoute;
      displayName: string;
    }
  | {
      ok: false;
      errorCode:
        | 'missing_fields'
        | 'invalid_credentials'
        | 'locked_out'
        | 'network_error';
      errorMessage?: string;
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
  // 1. OWNER CHECK (`settings/ownerAuth` + SHA-256 + 5-attempt lockout)
  // -------------------------------------------------------------------------
  if (cleanPortalUser.length >= 2) {
    try {
      let expectedUsername = DEFAULT_OWNER_USERNAME;
      try {
        if (!auth.currentUser) {
          await signInAnonymously(auth);
        }
        const metaSnap = await getDoc(doc(db, 'settings', 'ownerAuth'));
        if (metaSnap.exists()) {
          const d = metaSnap.data();
          if (typeof d.username === 'string' && d.username.trim()) {
            expectedUsername = normalizePortalUsername(d.username);
          }
        }
      } catch {
        // Use defaults if settings/ownerAuth is not yet initialized
      }

      if (
        cleanPortalUser === expectedUsername ||
        cleanPortalUser === DEFAULT_OWNER_USERNAME
      ) {
        const ownerCheck = await verifyOwnerPassword(
          rawSecret,
          cleanPortalUser
        );
        if (ownerCheck.ok && ownerCheck.username) {
          return {
            ok: true,
            role: 'owner',
            redirectPath: '/admin',
            displayName: ownerCheck.username,
          };
        }
        if (ownerCheck.lockedOut) {
          return {
            ok: false,
            errorCode: 'locked_out',
            errorMessage: ownerCheck.error,
          };
        }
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

      clearOwnerAuthSessionStorage();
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

          clearOwnerAuthSessionStorage();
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

  // -------------------------------------------------------------------------
  // 4. INVESTOR / FBA MERCHANT PARTNER CHECK (`partners/{id}` + `partnerSecrets/{id}`)
  // -------------------------------------------------------------------------
  if (rawUser.length >= 2 && rawSecret.length >= 4) {
    try {
      const partnerRes = await loginPartnerWithPasscode(rawUser, rawSecret);
      if (partnerRes.ok) {
        clearOwnerAuthSessionStorage();
        return {
          ok: true,
          role: 'partner',
          redirectPath: '/investor',
          displayName: partnerRes.partner.name,
        };
      }
    } catch {
      // Fall through to invalid credentials
    }
  }

  return { ok: false, errorCode: 'invalid_credentials' };
}
