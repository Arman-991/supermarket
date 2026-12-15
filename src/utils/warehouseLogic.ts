import type {
  Language,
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

export type WarehouseProductVisualLookup =
  | ReadonlyMap<string, Pick<Product, 'id' | 'itemCode' | 'sku' | 'imageUrl'>>
  | Record<string, Pick<Product, 'id' | 'itemCode' | 'sku' | 'imageUrl'>>;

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
  const lookupProduct = (productId: string) =>
    productsById instanceof Map
      ? productsById.get(productId)
      : (productsById as Record<string, Pick<Product, 'id' | 'itemCode' | 'sku' | 'imageUrl'>>)[
          productId
        ];

  const items: WarehouseOrderItemView[] = (order.items || []).map((item, idx) => {
    const catalogMatch = lookupProduct(item.productId);
    const itemCode = resolveProductItemCode(
      {
        itemCode: item.itemCode || catalogMatch?.itemCode,
        sku: item.sku || catalogMatch?.sku,
        productId: item.productId,
      },
      catalogMatch ? undefined : idx
    );
    const imageUrl =
      (item.imageUrl && item.imageUrl.trim()) ||
      (catalogMatch?.imageUrl && catalogMatch.imageUrl.trim()) ||
      '/categories/bread-groceries.png';

    const collected =
      serverCollected.has(item.productId) ||
      serverCollected.has(`${item.productId}__${idx}`) ||
      Boolean(localCollectedProductIds?.has(item.productId));

    return {
      productId: item.productId,
      itemCode,
      nameKu: item.nameKu,
      nameAr: item.nameAr,
      nameEn: item.nameEn,
      size: item.size,
      quantity: item.quantity,
      imageUrl,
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
