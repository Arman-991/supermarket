import type { OrderRecord, Product } from '../types/grocery';
import { isProductInStock, matchesProductSectionFlag } from './adminLogic';

export interface OrderedProductStats {
  orderCount: number;
  totalUnits: number;
  lastOrderedMs: number;
}

export interface ForYouPersonalItem {
  product: Product;
  orderCount: number;
  lastOrderedMs: number;
  isFavorite: boolean;
}

export interface ForYouFeedResult {
  hasPersonalItems: boolean;
  personalItems: ForYouPersonalItem[];
  discoveryItems: Product[];
}

export const MAX_FAVORITE_IDS = 200;

/**
 * Aggregates previously ordered products from a customer's Firestore orders.
 * Excludes Cancelled and Fake orders so only genuine shopping history surfaces.
 */
export function computePreviouslyOrderedMap(
  orders: OrderRecord[]
): Map<string, OrderedProductStats> {
  const statsMap = new Map<string, OrderedProductStats>();

  for (const order of orders) {
    if (!order || order.status === 'Cancelled' || order.status === 'Fake') {
      continue;
    }
    const items = Array.isArray(order.items) ? order.items : [];
    const seenInThisOrder = new Set<string>();
    const orderTime = Number(order.createdAtMs || 0);

    for (const item of items) {
      const productId = typeof item?.productId === 'string' ? item.productId.trim() : '';
      if (!productId) continue;

      const qty = Math.max(1, Number(item.quantity || 1));
      const existing = statsMap.get(productId);
      if (!existing) {
        statsMap.set(productId, {
          orderCount: 1,
          totalUnits: qty,
          lastOrderedMs: orderTime,
        });
        seenInThisOrder.add(productId);
      } else {
        existing.totalUnits += qty;
        if (!seenInThisOrder.has(productId)) {
          existing.orderCount += 1;
          seenInThisOrder.add(productId);
        }
        if (orderTime > existing.lastOrderedMs) {
          existing.lastOrderedMs = orderTime;
        }
      }
    }
  }

  return statsMap;
}

/**
 * Builds the default "For You — Buy Again & Favorites" Home feed:
 * - personalItems: active, in-stock products the customer favorited or ordered before
 * - discoveryItems: remaining active products ordered with Popular & Deals first (zero duplicates)
 */
export function buildForYouFeed(params: {
  allProducts: Product[];
  orders: OrderRecord[];
  favoriteIds: string[];
}): ForYouFeedResult {
  const { allProducts, orders, favoriteIds } = params;
  const orderedMap = computePreviouslyOrderedMap(orders);
  const favOrderIndex = new Map<string, number>();
  favoriteIds.forEach((id, idx) => {
    if (typeof id === 'string' && id.trim() && !favOrderIndex.has(id.trim())) {
      favOrderIndex.set(id.trim(), idx);
    }
  });

  const personalItems: ForYouPersonalItem[] = [];
  const personalIds = new Set<string>();

  for (const product of allProducts) {
    if (!product.isActive || !isProductInStock(product)) continue;
    const stats = orderedMap.get(product.id);
    const isFavorite = favOrderIndex.has(product.id);

    if (isFavorite || stats) {
      personalIds.add(product.id);
      personalItems.push({
        product,
        orderCount: stats?.orderCount ?? 0,
        lastOrderedMs: stats?.lastOrderedMs ?? 0,
        isFavorite,
      });
    }
  }

  personalItems.sort((a, b) => {
    const scoreA = (a.isFavorite ? 10 : 0) + Math.min(a.orderCount, 10) * 3;
    const scoreB = (b.isFavorite ? 10 : 0) + Math.min(b.orderCount, 10) * 3;
    if (scoreB !== scoreA) return scoreB - scoreA;
    if (b.lastOrderedMs !== a.lastOrderedMs) return b.lastOrderedMs - a.lastOrderedMs;

    const favIdxA = favOrderIndex.get(a.product.id) ?? Number.MAX_SAFE_INTEGER;
    const favIdxB = favOrderIndex.get(b.product.id) ?? Number.MAX_SAFE_INTEGER;
    if (favIdxA !== favIdxB) return favIdxA - favIdxB;

    return a.product.id.localeCompare(b.product.id);
  });

  const discoveryItems = allProducts
    .filter((product) => product.isActive && !personalIds.has(product.id))
    .sort((a, b) => {
      const rankA = getDiscoveryPriority(a);
      const rankB = getDiscoveryPriority(b);
      if (rankA !== rankB) return rankA - rankB;
      return a.id.localeCompare(b.id);
    });

  return {
    hasPersonalItems: personalItems.length > 0,
    personalItems,
    discoveryItems,
  };
}

function getDiscoveryPriority(product: Product): number {
  if (!isProductInStock(product)) return 4;
  const isDeal = matchesProductSectionFlag(product, 'deals');
  const isPopular = matchesProductSectionFlag(product, 'popular');
  if (isDeal && isPopular) return 0;
  if (isDeal) return 1;
  if (isPopular) return 2;
  return 3;
}

export function toggleFavoriteId(
  currentIds: string[],
  productId: string,
  maxItems = MAX_FAVORITE_IDS
): string[] {
  const cleanId = productId.trim();
  if (!cleanId) return [...currentIds];

  const exists = currentIds.includes(cleanId);
  if (exists) {
    return currentIds.filter((id) => id !== cleanId);
  }
  return [cleanId, ...currentIds.filter((id) => id !== cleanId)].slice(0, maxItems);
}

export function mergeFavoriteIds(
  localIds: string[],
  remoteIds?: string[] | null,
  maxItems = MAX_FAVORITE_IDS
): string[] {
  const seen = new Set<string>();
  const merged: string[] = [];

  for (const list of [localIds, Array.isArray(remoteIds) ? remoteIds : []]) {
    for (const raw of list) {
      if (typeof raw !== 'string') continue;
      const clean = raw.trim().slice(0, 80);
      if (!clean || seen.has(clean)) continue;
      seen.add(clean);
      merged.push(clean);
      if (merged.length >= maxItems) return merged;
    }
  }

  return merged;
}

/**
 * Computes normalized [0, 1] horizontal scroll progress across both LTR (0 -> +max)
 * and modern RTL (0 -> -max) browser scrollLeft implementations.
 */
export function computeHorizontalScrollProgress(
  scrollLeft: number,
  scrollWidth: number,
  clientWidth: number
): number {
  const maxScroll = scrollWidth - clientWidth;
  if (!Number.isFinite(maxScroll) || maxScroll <= 1) {
    return 0;
  }
  const absOffset = Math.abs(Number.isFinite(scrollLeft) ? scrollLeft : 0);
  const ratio = absOffset / maxScroll;
  return Math.max(0, Math.min(1, ratio));
}

export function formatOrderedBadgeText(
  orderCount: number,
  templates: { orderedBefore: string; orderedTimes: string }
): string {
  if (orderCount <= 1) {
    return templates.orderedBefore;
  }
  return templates.orderedTimes.replace('{count}', String(orderCount));
}
