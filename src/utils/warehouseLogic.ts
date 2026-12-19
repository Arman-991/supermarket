import type {
  Language,
  MembershipCardTierId,
  MembershipTier,
  OrderItemSnapshot,
  OrderRecord,
  OrderStatus,
  Product,
  WarehouseStaffRecord,
} from '../types/grocery';

/**
 * STRICT ZERO-PRICE PROJECTION FOR WAREHOUSE PICKERS.
 * Financial fields (ourPrice, marketPrice, lineTotal, subtotal, deliveryFee,
 * grandTotal, totalSavings, walletUsed, codTotal) are structurally excluded.
 */
export interface WarehouseOrderItemView {
  productId: string;
  itemCode: string;
  nameKu: string;
  nameAr: string;
  nameEn: string;
  size: string;
  quantity: number;
  imageUrl: string;
  fallbackImageUrl?: string;
  selectedOptionLabel?: string;
  kitchenNote?: string;
  isFragile?: boolean;
  collected: boolean;
}

export interface WarehouseOrderView {
  id: string;
  orderNumber: string;
  orderCode: string;
  status: OrderStatus;
  createdAtMs: number;
  packingStartedAtMs?: number;
  packingCompletedAtMs?: number;
  packingDurationSeconds?: number;
  packingDurationMinutes?: number;
  packedById?: string;
  packedByName?: string;
  totalUnits: number;
  collectedCount: number;
  collectedProductIds: string[];
  allItemsCollected: boolean;
  membershipTierAtOrder?: MembershipTier;
  warehousePriorityPick?: boolean;
  warehouseMysteryGift?: boolean;
  isVipOrder?: boolean;
  membershipTierId?: MembershipCardTierId;
  membershipPlanId?: string;
  priorityDispatchLabel?: string;
  containsMembershipCard?: boolean;
  items: WarehouseOrderItemView[];
}

export interface WarehouseEmployeeScorecard {
  ordersPackedToday: number;
  averagePackingSeconds: number | null;
  averagePackingFormatted: string;
  waitingQueueCount: number;
  packingActiveCount: number;
  fastestPackingSeconds: number | null;
}

export interface WarehouseStaffPerformanceRow {
  staff: WarehouseStaffRecord;
  ordersPacked: number;
  ordersPackedToday: number;
  averagePackingSeconds: number | null;
  averagePackingMinutes: number | null;
  averagePackingFormatted: string;
  fastestOrderSeconds: number | null;
  fastestOrderFormatted: string;
  activePackingCount: number;
}

export const DEFAULT_WAREHOUSE_LATE_MINUTES = 5;

/**
 * Resolves a clean human-readable SKU / Item Code for warehouse pickers.
 */
export function resolveProductItemCode(
  item: Pick<Product | OrderItemSnapshot, 'itemCode' | 'sku'> & {
    id?: string;
    productId?: string;
  },
  fallbackIndex?: number
): string {
  const direct = (item.itemCode || item.sku || '').trim();
  if (direct) return direct.toUpperCase().slice(0, 32);

  if (typeof fallbackIndex === 'number' && Number.isFinite(fallbackIndex) && fallbackIndex >= 0) {
    return `SM-${101 + Math.floor(fallbackIndex)}`;
  }

  const rawId = String(item.productId || item.id || '').trim();
  if (!rawId) return 'SM-100';

  const digits = rawId.replace(/[^\d]/g, '');
  if (digits.length >= 2) {
    return `SM-${digits.slice(-4).padStart(3, '0')}`;
  }

  const clean = rawId
    .replace(/^p[-_]?/i, '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .slice(0, 6)
    .toUpperCase();
  return clean ? `SM-${clean}` : 'SM-100';
}

export function isOrderWaitingForWarehouse(status: OrderStatus): boolean {
  return (
    status === 'Pending' ||
    status === 'New' ||
    status === 'Called' ||
    status === 'Confirmed'
  );
}

export const isWarehouseWaitingStatus = isOrderWaitingForWarehouse;

export function isOrderActiveInWarehouse(status: OrderStatus): boolean {
  return isOrderWaitingForWarehouse(status) || status === 'Packing';
}

export function isWarehouseDoneStatus(status: OrderStatus): boolean {
  return (
    status === 'Ready for Pickup' ||
    status === 'Bought' ||
    status === 'Accepted' ||
    status === 'On the Way' ||
    status === 'Delivered'
  );
}

/**
 * Returns local calendar date key `YYYY-MM-DD` for daily warehouse rollover.
 */
export function getLocalDateKey(ms: number): string {
  const d = new Date(ms);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Daily clean screen filter for `/warehouse`:
 * - Always shows any active/uncompleted (`Pending`/`New`/`Called`/`Confirmed`/`Packing`) order.
 * - Shows completed (`Ready for Pickup` / `On the Way` / `Delivered`) orders ONLY if
 *   `order.createdAtMs` falls on today's local date (`YYYY-MM-DD`).
 * - Never deletes or modifies Firestore records (all history remains intact for `/admin`).
 */
export function isOrderVisibleOnWarehouseToday(
  order: Pick<WarehouseOrderView, 'status' | 'createdAtMs'>,
  nowMs: number = Date.now()
): boolean {
  if (isOrderActiveInWarehouse(order.status)) {
    return true;
  }
  if (!isWarehouseDoneStatus(order.status)) {
    return false;
  }
  return getLocalDateKey(order.createdAtMs) === getLocalDateKey(nowMs);
}

/**
 * Sorts today's `/warehouse` order queue:
 * - Active orders stay on top (current picker's `Packing` -> other `Packing` -> waiting FIFO oldest first).
 * - Done orders (`Ready for Pickup` and later) sort automatically to the bottom (newest completed first).
 */
export function sortWarehouseDailyOrders(
  orders: WarehouseOrderView[],
  currentStaffId?: string
): WarehouseOrderView[] {
  return [...orders].sort((a, b) => {
    const aDone = isWarehouseDoneStatus(a.status);
    const bDone = isWarehouseDoneStatus(b.status);
    if (aDone !== bDone) return aDone ? 1 : -1;

    if (aDone && bDone) {
      return (
        (b.packingCompletedAtMs ?? b.createdAtMs) -
        (a.packingCompletedAtMs ?? a.createdAtMs)
      );
    }

    const aMine =
      a.status === 'Packing' && Boolean(currentStaffId) && a.packedById === currentStaffId
        ? 0
        : 1;
    const bMine =
      b.status === 'Packing' && Boolean(currentStaffId) && b.packedById === currentStaffId
        ? 0
        : 1;
    if (aMine !== bMine) return aMine - bMine;

    const aPacking = a.status === 'Packing' ? 0 : 1;
    const bPacking = b.status === 'Packing' ? 0 : 1;
    if (aPacking !== bPacking) return aPacking - bPacking;

    const aPriority = a.warehousePriorityPick ? 0 : 1;
    const bPriority = b.warehousePriorityPick ? 0 : 1;
    if (aPriority !== bPriority) return aPriority - bPriority;

    return a.createdAtMs - b.createdAtMs;
  });
}

export type WarehouseProductVisualEntry = Pick<
  Product,
  'id' | 'itemCode' | 'sku' | 'imageUrl'
> & {
  nameKu?: string;
  nameAr?: string;
  nameEn?: string;
};

export type WarehouseProductVisualLookup =
  | ReadonlyMap<string, WarehouseProductVisualEntry>
  | Record<string, WarehouseProductVisualEntry>;

function normalizeProductNameKey(value: string | undefined): string {
  return (value || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function buildNameFallbackIndex(
  productsById: WarehouseProductVisualLookup
): Map<string, WarehouseProductVisualEntry> {
  const index = new Map<string, WarehouseProductVisualEntry>();
  const entries: WarehouseProductVisualEntry[] =
    productsById instanceof Map
      ? Array.from(productsById.values())
      : Object.values(productsById);

  for (const entry of entries) {
    if (!entry) continue;
    const keys = [
      normalizeProductNameKey(entry.nameEn),
      normalizeProductNameKey(entry.nameKu),
      normalizeProductNameKey(entry.nameAr),
    ];
    for (const key of keys) {
      if (key && !index.has(key)) {
        index.set(key, entry);
      }
    }
  }
  return index;
}

/**
 * Projects a raw Firestore OrderRecord into a strictly ZERO-PRICE WarehouseOrderView.
 */
export function projectOrderForWarehouse(
  order: OrderRecord,
  productsById: WarehouseProductVisualLookup,
  localCollectedProductIds?: ReadonlySet<string>
): WarehouseOrderView {
  const persistedCollected = Array.isArray(order.collectedProductIds)
    ? order.collectedProductIds
    : [];
  const serverCollected = new Set(persistedCollected);
  const lookupProductById = (productId: string) =>
    productsById instanceof Map
      ? productsById.get(productId)
      : (productsById as Record<string, WarehouseProductVisualEntry>)[productId];
  const byNameIndex = buildNameFallbackIndex(productsById);

  const items: WarehouseOrderItemView[] = (order.items || []).map((item, idx) => {
    const directMatch = lookupProductById(item.productId);
    const nameMatch =
      directMatch ||
      byNameIndex.get(normalizeProductNameKey(item.nameEn)) ||
      byNameIndex.get(normalizeProductNameKey(item.nameKu)) ||
      byNameIndex.get(normalizeProductNameKey(item.nameAr));
    const catalogMatch = directMatch || nameMatch;

    const itemCode = resolveProductItemCode(
      {
        itemCode: item.itemCode || catalogMatch?.itemCode,
        sku: item.sku || catalogMatch?.sku,
        productId: item.productId,
      },
      catalogMatch ? undefined : idx
    );

    const itemUrl = typeof item.imageUrl === 'string' ? item.imageUrl.trim() : '';
    const catalogUrl =
      typeof catalogMatch?.imageUrl === 'string' ? catalogMatch.imageUrl.trim() : '';

    const imageUrl = itemUrl || catalogUrl || '';
    const fallbackImageUrl =
      itemUrl && catalogUrl && catalogUrl !== itemUrl ? catalogUrl : undefined;

    const collected =
      serverCollected.has(item.productId) ||
      serverCollected.has(`${item.productId}__${idx}`) ||
      Boolean(localCollectedProductIds?.has(item.productId)) ||
      Boolean(localCollectedProductIds?.has(`${item.productId}__${idx}`));

    return {
      productId: item.productId,
      itemCode,
      nameKu: item.nameKu,
      nameAr: item.nameAr,
      nameEn: item.nameEn,
      size: item.size,
      quantity: item.quantity,
      imageUrl,
      ...(fallbackImageUrl ? { fallbackImageUrl } : {}),
      ...(item.selectedOptionLabel ? { selectedOptionLabel: item.selectedOptionLabel } : {}),
      ...(item.kitchenNote ? { kitchenNote: item.kitchenNote } : {}),
      ...(item.isFragile ? { isFragile: true } : {}),
      collected,
    };
  });

  const totalUnits = items.reduce((sum, it) => sum + Math.max(1, it.quantity), 0);
  const collectedCount = items.filter((it) => it.collected).length;

  return {
    id: order.id,
    orderNumber: order.orderNumber,
    orderCode: order.orderCode || order.orderNumber,
    status: order.status,
    createdAtMs: order.createdAtMs,
    ...(typeof order.packingStartedAtMs === 'number'
      ? { packingStartedAtMs: order.packingStartedAtMs }
      : {}),
    ...(typeof order.packingCompletedAtMs === 'number'
      ? { packingCompletedAtMs: order.packingCompletedAtMs }
      : {}),
    ...(typeof order.packingDurationSeconds === 'number'
      ? { packingDurationSeconds: order.packingDurationSeconds }
      : {}),
    ...(typeof order.packingDurationMinutes === 'number'
      ? { packingDurationMinutes: order.packingDurationMinutes }
      : {}),
    ...(order.packedById ? { packedById: order.packedById } : {}),
    ...(order.packedByName ? { packedByName: order.packedByName } : {}),
    totalUnits,
    collectedCount,
    collectedProductIds: persistedCollected,
    allItemsCollected: items.length > 0 && collectedCount === items.length,
    ...(order.membershipTierAtOrder
      ? { membershipTierAtOrder: order.membershipTierAtOrder }
      : {}),
    ...(order.warehousePriorityPick ? { warehousePriorityPick: true } : {}),
    ...(order.warehouseMysteryGift ? { warehouseMysteryGift: true } : {}),
    ...(order.isVipOrder ? { isVipOrder: true } : {}),
    ...(order.membershipTierId ? { membershipTierId: order.membershipTierId } : {}),
    ...(order.membershipPlanId ? { membershipPlanId: order.membershipPlanId } : {}),
    ...(order.priorityDispatchLabel ? { priorityDispatchLabel: order.priorityDispatchLabel } : {}),
    ...(order.containsMembershipCard ? { containsMembershipCard: true } : {}),
    items,
  };
}

export function formatPackingDuration(seconds: number | null | undefined): string {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds < 0) {
    return '--';
  }
  const rounded = Math.max(1, Math.round(seconds));
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  if (mins === 0) return `${secs}s`;
  return `${mins}m ${String(secs).padStart(2, '0')}s`;
}

export function formatElapsedTimer(startedAtMs: number | undefined, nowMs: number): string {
  if (!startedAtMs || !Number.isFinite(startedAtMs)) return '00:00:00';
  const diffSec = Math.max(0, Math.floor((nowMs - startedAtMs) / 1000));
  const hrs = Math.floor(diffSec / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  const secs = diffSec % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Formats a compact live stopwatch (`00:00` -> `MM:SS` or `HH:MM:SS` once >= 1 hour).
 */
export function formatOrderStopwatch(elapsedSeconds: number): string {
  const safeSec =
    typeof elapsedSeconds === 'number' && Number.isFinite(elapsedSeconds)
      ? Math.max(0, Math.floor(elapsedSeconds))
      : 0;
  const hrs = Math.floor(safeSec / 3600);
  const mins = Math.floor((safeSec % 3600) / 60);
  const secs = safeSec % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Computes live elapsed seconds since `order.createdAtMs` for active orders,
 * or the frozen final prep duration once Done / Ready.
 */
export function computeOrderElapsedSeconds(
  order: Pick<
    WarehouseOrderView,
    | 'status'
    | 'createdAtMs'
    | 'packingStartedAtMs'
    | 'packingCompletedAtMs'
    | 'packingDurationSeconds'
  >,
  nowMs: number
): number {
  if (isWarehouseDoneStatus(order.status)) {
    if (
      typeof order.packingDurationSeconds === 'number' &&
      Number.isFinite(order.packingDurationSeconds) &&
      order.packingDurationSeconds > 0
    ) {
      return Math.round(order.packingDurationSeconds);
    }
    if (order.packingCompletedAtMs && order.createdAtMs) {
      return Math.max(1, Math.round((order.packingCompletedAtMs - order.createdAtMs) / 1000));
    }
    return 0;
  }
  if (!order.createdAtMs || !Number.isFinite(order.createdAtMs)) return 0;
  return Math.max(0, Math.floor((nowMs - order.createdAtMs) / 1000));
}

export function isWarehouseOrderLate(
  order: Pick<WarehouseOrderView, 'status' | 'createdAtMs'>,
  nowMs: number,
  lateMinutes: number = DEFAULT_WAREHOUSE_LATE_MINUTES
): boolean {
  if (!isOrderActiveInWarehouse(order.status)) return false;
  if (!order.createdAtMs || !Number.isFinite(order.createdAtMs)) return false;
  const thresholdMs = Math.max(1, lateMinutes) * 60_000;
  return nowMs - order.createdAtMs >= thresholdMs;
}

export function formatRelativeOrderTime(
  createdAtMs: number,
  nowMs: number,
  lang: Language
): string {
  const mins = Math.max(0, Math.floor((nowMs - createdAtMs) / 60_000));
  if (mins < 1) {
    return lang === 'ku' ? 'ئێستا' : lang === 'ar' ? 'الآن' : 'Just now';
  }
  if (mins < 60) {
    return lang === 'ku'
      ? `پێش ${mins} خولەک`
      : lang === 'ar'
        ? `قبل ${mins} دقيقة`
        : `${mins} min${mins === 1 ? '' : 's'} ago`;
  }
  const hrs = Math.floor(mins / 60);
  return lang === 'ku'
    ? `پێش ${hrs} کاتژمێر`
    : lang === 'ar'
      ? `قبل ${hrs} ساعة`
      : `${hrs} hr${hrs === 1 ? '' : 's'} ago`;
}

export function computePackingDurationSeconds(
  packingStartedAtMs: number | undefined,
  completedAtMs: number
): number {
  if (!packingStartedAtMs || !Number.isFinite(packingStartedAtMs)) return 1;
  return Math.max(1, Math.round((completedAtMs - packingStartedAtMs) / 1000));
}

function getStartOfLocalDayMs(nowMs: number): number {
  const d = new Date(nowMs);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

export function computeWarehouseEmployeeScorecard(
  orders: OrderRecord[],
  staffId: string,
  nowMs: number = Date.now()
): WarehouseEmployeeScorecard {
  const startOfDay = getStartOfLocalDayMs(nowMs);
  let waitingQueueCount = 0;
  let packingActiveCount = 0;
  const packedDurationsToday: number[] = [];

  for (const order of orders) {
    if (isOrderWaitingForWarehouse(order.status)) {
      waitingQueueCount += 1;
    } else if (order.status === 'Packing') {
      packingActiveCount += 1;
    }

    const completedAt = order.packingCompletedAtMs ?? order.updatedAtMs;
    const isCompletedByEmployee =
      order.packedById === staffId &&
      typeof order.packingDurationSeconds === 'number' &&
      order.packingDurationSeconds > 0 &&
      completedAt >= startOfDay;

    if (isCompletedByEmployee) {
      packedDurationsToday.push(order.packingDurationSeconds!);
    }
  }

  const ordersPackedToday = packedDurationsToday.length;
  const averagePackingSeconds =
    ordersPackedToday > 0
      ? Math.round(
          packedDurationsToday.reduce((sum, s) => sum + s, 0) / ordersPackedToday
        )
      : null;
  const fastestPackingSeconds =
    ordersPackedToday > 0 ? Math.min(...packedDurationsToday) : null;

  return {
    ordersPackedToday,
    averagePackingSeconds,
    averagePackingFormatted: formatPackingDuration(averagePackingSeconds),
    waitingQueueCount,
    packingActiveCount,
    fastestPackingSeconds,
  };
}

export function computeWarehouseStaffPerformanceRows(
  staffList: WarehouseStaffRecord[],
  orders: OrderRecord[],
  nowMs: number = Date.now()
): WarehouseStaffPerformanceRow[] {
  const startOfDay = getStartOfLocalDayMs(nowMs);

  return staffList.map((staff) => {
    const durations: number[] = [];
    let ordersPackedToday = 0;
    let activePackingCount = 0;

    for (const order of orders) {
      const matchesStaff =
        order.packedById === staff.id ||
        order.packedById === staff.username;
      if (!matchesStaff) continue;

      if (order.status === 'Packing') {
        activePackingCount += 1;
      }

      if (
        typeof order.packingDurationSeconds === 'number' &&
        order.packingDurationSeconds > 0
      ) {
        durations.push(order.packingDurationSeconds);
        const doneAt = order.packingCompletedAtMs ?? order.updatedAtMs;
        if (doneAt >= startOfDay) {
          ordersPackedToday += 1;
        }
      }
    }

    const ordersPacked = Math.max(durations.length, staff.ordersPackedCount || 0);
    const avgSeconds =
      durations.length > 0
        ? Math.round(durations.reduce((s, v) => s + v, 0) / durations.length)
        : (staff.ordersPackedCount || 0) > 0 && (staff.totalPackingSeconds || 0) > 0
          ? Math.round((staff.totalPackingSeconds || 0) / (staff.ordersPackedCount || 1))
          : null;

    const fastestSeconds =
      durations.length > 0
        ? Math.min(...durations)
        : typeof staff.fastestPackingSeconds === 'number' && staff.fastestPackingSeconds > 0
          ? staff.fastestPackingSeconds
          : null;

    return {
      staff,
      ordersPacked,
      ordersPackedToday,
      averagePackingSeconds: avgSeconds,
      averagePackingMinutes:
        avgSeconds !== null ? Number((avgSeconds / 60).toFixed(1)) : null,
      averagePackingFormatted: formatPackingDuration(avgSeconds),
      fastestOrderSeconds: fastestSeconds,
      fastestOrderFormatted: formatPackingDuration(fastestSeconds),
      activePackingCount,
    };
  });
}

/**
 * Maps all OrderStatus values into the Customer 5-Stage Live Stepper:
 * 0: Order Sent (Pending / New / Called)
 * 1: Warehouse Packing Your Items (Packing / Confirmed)
 * 2: Packed & Waiting for Driver (Ready for Pickup / Bought / Accepted)
 * 3: Driver On the Way (On the Way)
 * 4: Delivered (Delivered)
 */
export function normalizeCustomerFiveStageIndex(status: OrderStatus): number {
  if (status === 'Delivered') return 4;
  if (status === 'On the Way') return 3;
  if (status === 'Ready for Pickup' || status === 'Bought' || status === 'Accepted') {
    return 2;
  }
  if (status === 'Packing' || status === 'Confirmed') return 1;
  return 0;
}
