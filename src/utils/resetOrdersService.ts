import {
  addDoc,
  collection,
  doc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
  type DocumentReference,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { verifyOwnerPassword } from './ownerSecurity';
import {
  COMPLETED_HISTORY_STATUSES,
  ORDER_COUNTER_RESET_VALUE,
  RESET_ORDERS_BATCH_CHUNK_SIZE,
  buildDriverCounterResetFields,
  buildWarehouseCounterResetFields,
  chunkItems,
  clearLocalActiveOrderCache,
  type ResetOrdersMode,
} from './resetOrdersLogic';

export type { ResetOrdersMode };

export class OwnerPasswordVerificationError extends Error {
  readonly code: 'INVALID_OWNER_PASSWORD' | 'OWNER_LOCKED_OUT';

  constructor(
    message: string = 'Incorrect Owner password. Deletion blocked.',
    code: 'INVALID_OWNER_PASSWORD' | 'OWNER_LOCKED_OUT' = 'INVALID_OWNER_PASSWORD'
  ) {
    super(message);
    this.name = 'OwnerPasswordVerificationError';
    this.code = code;
  }
}

export interface ResetStoreOrdersActor {
  uid: string;
  email: string;
  role: 'owner' | 'staff';
}

export interface ResetStoreOrdersParams {
  mode: ResetOrdersMode;
  ownerPassword: string;
  actor?: ResetStoreOrdersActor;
  onProgress?: (progress: {
    stage: 'verifying' | 'querying' | 'deleting' | 'resetting_counters';
    deletedSoFar: number;
    totalTarget: number;
  }) => void;
}

export interface ResetStoreOrdersResult {
  deletedCount: number;
  resetStaffCount: number;
  resetDriverCount: number;
  mode: ResetOrdersMode;
  counterResetTo: number | null;
}

/**
 * Re-verifies the Owner Login Password directly against server-enforced Firestore
 * Security Rules (`settings/ownerAuth` salt/username + `adminConfig/ownerAuthSecret`
 * or built-in default `owner` / `Suppermart@2026` via `portalSessions/{uid}`).
 *
 * Throws `OwnerPasswordVerificationError` immediately if the password does not match.
 */
export async function verifyOwnerPasswordForReset(
  ownerPassword: string
): Promise<{ username: string; uid: string }> {
  const rawPassword = String(ownerPassword || '').trim();
  if (!rawPassword) {
    throw new OwnerPasswordVerificationError();
  }

  const check = await verifyOwnerPassword(rawPassword, undefined, {
    createSession: false,
  });

  if (!check.ok || !check.uid || !check.username) {
    if (check.lockedOut) {
      throw new OwnerPasswordVerificationError(
        check.error ||
          'Too many failed attempts. Try again in 5 minutes or sign in with Google.',
        'OWNER_LOCKED_OUT'
      );
    }
    throw new OwnerPasswordVerificationError();
  }

  return { username: check.username, uid: check.uid };
}

/**
 * Password-protected chunked Firestore batch deletion engine for Suppermart orders.
 *
 * Strictly preserves:
 * - `products`, `categories`, `banners`
 * - `settings/branding`, `settings/store`, `settings/departments`, `settings/ownerAuth`
 * - `adminConfig/ownerAuthSecret`
 * - `warehouseStaff` & `drivers` login accounts (only zeroes test counters on `mode === 'all'`)
 */
export async function resetStoreOrders(
  params: ResetStoreOrdersParams
): Promise<ResetStoreOrdersResult> {
  const { mode, ownerPassword, actor, onProgress } = params;

  // 1. Mandatory server-enforced Owner password check BEFORE touching any document
  onProgress?.({ stage: 'verifying', deletedSoFar: 0, totalTarget: 0 });
  const verifiedOwner = await verifyOwnerPasswordForReset(ownerPassword);

  // 2. Query target documents from `orders`
  onProgress?.({ stage: 'querying', deletedSoFar: 0, totalTarget: 0 });
  let targetOrderRefs: DocumentReference[] = [];
  try {
    const ordersCol = collection(db, 'orders');
    const ordersQuery =
      mode === 'historyOnly'
        ? query(
            ordersCol,
            where('status', 'in', [...COMPLETED_HISTORY_STATUSES])
          )
        : ordersCol;

    const snapshot = await getDocs(ordersQuery);
    targetOrderRefs = snapshot.docs.map((docSnap) => docSnap.ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'orders');
  }

  const totalTarget = targetOrderRefs.length;

  // 3. Delete target order documents in chunks of 400 (well under Firestore's 500-op batch limit)
  let deletedCount = 0;
  const orderChunks = chunkItems(targetOrderRefs, RESET_ORDERS_BATCH_CHUNK_SIZE);

  try {
    for (const chunk of orderChunks) {
      onProgress?.({
        stage: 'deleting',
        deletedSoFar: deletedCount,
        totalTarget,
      });
      const batch = writeBatch(db);
      for (const ref of chunk) {
        batch.delete(ref);
      }
      await batch.commit();
      deletedCount += chunk.length;
      onProgress?.({
        stage: 'deleting',
        deletedSoFar: deletedCount,
        totalTarget,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'orders');
  }

  // 4. When mode === 'all', reset settings/orderCounter and zero out warehouseStaff & drivers counters
  let resetStaffCount = 0;
  let resetDriverCount = 0;
  let counterResetTo: number | null = null;

  if (mode === 'all') {
    onProgress?.({
      stage: 'resetting_counters',
      deletedSoFar: deletedCount,
      totalTarget,
    });

    // 4a. Reset settings/orderCounter to 1000 -> next real order starts cleanly at #SM-1001
    try {
      await setDoc(
        doc(db, 'settings', 'orderCounter'),
        {
          lastNumber: ORDER_COUNTER_RESET_VALUE,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      counterResetTo = ORDER_COUNTER_RESET_VALUE;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'settings/orderCounter');
    }

    // 4b. Batch-zero warehouseStaff performance counters (keeping usernames & passwords intact)
    try {
      const staffSnap = await getDocs(collection(db, 'warehouseStaff'));
      const staffChunks = chunkItems(
        staffSnap.docs,
        RESET_ORDERS_BATCH_CHUNK_SIZE
      );
      const resetFields = buildWarehouseCounterResetFields();

      for (const chunk of staffChunks) {
        const batch = writeBatch(db);
        for (const docSnap of chunk) {
          batch.update(docSnap.ref, {
            ...resetFields,
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
        resetStaffCount += chunk.length;
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, 'warehouseStaff');
    }

    // 4c. Batch-zero drivers delivery counters (keeping names, phones & PINs intact)
    try {
      const driversSnap = await getDocs(collection(db, 'drivers'));
      const driverChunks = chunkItems(
        driversSnap.docs,
        RESET_ORDERS_BATCH_CHUNK_SIZE
      );
      const resetFields = buildDriverCounterResetFields();

      for (const chunk of driverChunks) {
        const batch = writeBatch(db);
        for (const docSnap of chunk) {
          batch.update(docSnap.ref, {
            ...resetFields,
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
        resetDriverCount += chunk.length;
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, 'drivers');
    }
  }

  // 5. Clear cached active order IDs on the current browser
  clearLocalActiveOrderCache();

  // 6. Record an immutable audit log entry (non-blocking)
  try {
    await addDoc(collection(db, 'auditLogs'), {
      actorUid: verifiedOwner.uid,
      actorEmail: actor?.email || `${verifiedOwner.username}@suppermart.owner`,
      actorRole: 'owner',
      action: mode === 'all' ? 'reset_all_orders' : 'delete_completed_order_history',
      targetCollection: 'orders',
      targetId: mode === 'all' ? 'all_orders_and_counters' : 'completed_history',
      details:
        mode === 'all'
          ? `Owner wiped ${deletedCount} orders, reset order counter to #SM-1001, and zeroed ${resetStaffCount} staff + ${resetDriverCount} driver counters.`
          : `Owner deleted ${deletedCount} completed/cancelled orders from history.`,
      createdAt: serverTimestamp(),
    });
  } catch {
    // Audit logging must never break completed reset response
  }

  return {
    deletedCount,
    resetStaffCount,
    resetDriverCount,
    mode,
    counterResetTo,
  };
}
