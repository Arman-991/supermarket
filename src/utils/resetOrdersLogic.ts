import type { OrderRecord, OrderStatus } from '../types/grocery';

export type ResetOrdersMode = 'all' | 'historyOnly';

export const RESET_ORDERS_BATCH_CHUNK_SIZE = 400;
export const ORDER_COUNTER_RESET_VALUE = 1000;
export const COMPLETED_HISTORY_STATUSES: readonly OrderStatus[] = [
  'Delivered',
  'Cancelled',
] as const;

export const LOCAL_ACTIVE_ORDER_STORAGE_KEYS: readonly string[] = [
  'suppermart_active_order_id',
  'suppermart_active_order',
  'suppermart_last_order_id',
] as const;

/**
 * Splits any list of items into fixed-size chunks (default 400) so Firestore
 * writeBatch operations stay safely under the 500-operation hard limit.
 */
export function chunkItems<T>(
  items: readonly T[],
  chunkSize: number = RESET_ORDERS_BATCH_CHUNK_SIZE
): T[][] {
  const safeSize = Math.max(1, Math.min(500, Math.floor(chunkSize)));
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += safeSize) {
    chunks.push(items.slice(i, i + safeSize));
  }
  return chunks;
}

/**
 * Determines whether an order status qualifies as completed history
 * (`Delivered` or `Cancelled`) for Option B selective cleanup.
 */
export function isCompletedHistoryStatus(status: string): boolean {
  return status === 'Delivered' || status === 'Cancelled';
}

/**
 * Counts how many orders will be deleted under each reset scope option.
 */
export function countTargetOrdersForReset(
  orders: readonly Pick<OrderRecord, 'status'>[]
): {
  totalCount: number;
  historyOnlyCount: number;
  activeInProgressCount: number;
} {
  let historyOnlyCount = 0;
  for (const order of orders) {
    if (isCompletedHistoryStatus(order.status)) {
      historyOnlyCount += 1;
    }
  }
  const totalCount = orders.length;
  return {
    totalCount,
    historyOnlyCount,
    activeInProgressCount: Math.max(0, totalCount - historyOnlyCount),
  };
}

/**
 * Formats the next sequential order number from `settings/orderCounter.lastNumber`.
 * When reset to 1000, the next order cleanly starts at `SM-1001`.
 */
export function formatSequentialOrderNumber(nextSequenceNumber: number): string {
  const safeNum = Math.max(1001, Math.min(999999, Math.floor(nextSequenceNumber)));
  return `SM-${safeNum}`;
}

/**
 * Zeroed warehouse staff counter payload applied on full reset (`mode === 'all'`).
 * Preserves staff credentials (`username`, `passwordHash`, `name`, `assignedZone`, `isActive`).
 */
export function buildWarehouseCounterResetFields(): {
  ordersPacked: 0;
  ordersPackedCount: 0;
  totalPackingSeconds: 0;
  fastestSeconds: null;
  fastestPackingSeconds: null;
  activeOrderId: null;
} {
  return {
    ordersPacked: 0,
    ordersPackedCount: 0,
    totalPackingSeconds: 0,
    fastestSeconds: null,
    fastestPackingSeconds: null,
    activeOrderId: null,
  };
}

/**
 * Zeroed driver counter payload applied on full reset (`mode === 'all'`).
 * Preserves driver credentials (`name`, `phone`, `driverCode`, `pin`, `vehicle`, `isActive`).
 */
export function buildDriverCounterResetFields(): {
  ordersDone: 0;
  totalDistanceKm: 0;
  totalFeesEarned: 0;
} {
  return {
    ordersDone: 0,
    totalDistanceKm: 0,
    totalFeesEarned: 0,
  };
}

/**
 * Clears cached active order IDs from localStorage on the current browser
 * without touching cart items, language, onboarding state, or staff sessions.
 */
export function clearLocalActiveOrderCache(
  storage: Pick<Storage, 'removeItem'> | null = typeof window !== 'undefined'
    ? window.localStorage
    : null
): void {
  if (!storage) return;
  for (const key of LOCAL_ACTIVE_ORDER_STORAGE_KEYS) {
    try {
      storage.removeItem(key);
    } catch {
      // Ignore storage access restrictions in private mode
    }
  }
}
