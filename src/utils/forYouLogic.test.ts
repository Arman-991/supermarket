import assert from 'node:assert/strict';
import test from 'node:test';
import type { OrderRecord, Product } from '../types/grocery';
import {
  buildForYouFeed,
  computeHorizontalScrollProgress,
  computePreviouslyOrderedMap,
  formatOrderedBadgeText,
  mergeFavoriteIds,
  toggleFavoriteId,
} from './forYouLogic';

function makeProduct(overrides: Partial<Product> & { id: string }): Product {
  return {
    id: overrides.id,
    categoryId: overrides.categoryId ?? 'cat_produce',
    subcategoryId: overrides.subcategoryId ?? 'sub_veg',
    nameKu: overrides.nameKu ?? overrides.id,
    nameAr: overrides.nameAr ?? overrides.id,
    nameEn: overrides.nameEn ?? overrides.id,
    size: overrides.size ?? '1 kg',
    ourPrice: overrides.ourPrice ?? 2000,
    marketPrice: overrides.marketPrice ?? 2500,
    imageUrl: overrides.imageUrl ?? '',
    section: overrides.section ?? 'recommended',
    inStock: overrides.inStock ?? true,
    showInDeals: overrides.showInDeals ?? false,
    showInPopular: overrides.showInPopular ?? false,
    isNew: overrides.isNew ?? false,
    isActive: overrides.isActive ?? true,
  };
}

function makeOrder(
  id: string,
  status: OrderRecord['status'],
  createdAtMs: number,
  productIds: Array<{ productId: string; quantity?: number }>
): OrderRecord {
  return {
    id,
    orderNumber: `SM-${id}`,
    userId: 'u1',
    customerName: 'Dara',
    phoneDisplay: '07501234567',
    phoneNormalized: '9647501234567',
    addressText: 'Empire',
    buildingNotes: '',
    gps: null,
    googleMapsUrl: '',
    items: productIds.map((entry) => ({
      productId: entry.productId,
      nameKu: entry.productId,
      nameAr: entry.productId,
      nameEn: entry.productId,
      size: '1 kg',
      quantity: entry.quantity ?? 1,
      ourPrice: 2000,
      marketPrice: 2500,
      lineTotal: 2000 * (entry.quantity ?? 1),
    })),
    subtotal: 2000,
    totalSavings: 500,
    deliveryFee: 0,
    grandTotal: 2000,
    status,
    createdAtMs,
    updatedAtMs: createdAtMs,
  };
}

test('computePreviouslyOrderedMap counts distinct valid orders and excludes Cancelled/Fake', () => {
  const orders: OrderRecord[] = [
    makeOrder('1', 'Delivered', 1000, [{ productId: 'p_tomato', quantity: 2 }]),
    makeOrder('2', 'Confirmed', 3000, [
      { productId: 'p_tomato', quantity: 1 },
      { productId: 'p_milk', quantity: 1 },
    ]),
    makeOrder('3', 'Cancelled', 4000, [{ productId: 'p_cancel', quantity: 1 }]),
    makeOrder('4', 'Fake', 5000, [{ productId: 'p_tomato', quantity: 5 }]),
  ];

  const stats = computePreviouslyOrderedMap(orders);
  assert.equal(stats.get('p_tomato')?.orderCount, 2);
  assert.equal(stats.get('p_tomato')?.totalUnits, 3);
  assert.equal(stats.get('p_tomato')?.lastOrderedMs, 3000);
  assert.equal(stats.get('p_milk')?.orderCount, 1);
  assert.equal(stats.has('p_cancel'), false);
});

test('buildForYouFeed prioritizes favorites & repeat orders, excludes out-of-stock from personal, and dedupes discovery', () => {
  const products: Product[] = [
    makeProduct({ id: 'p_deal', section: 'deals', showInDeals: true }),
    makeProduct({ id: 'p_pop', section: 'popular', showInPopular: true }),
    makeProduct({ id: 'p_fav', section: 'recommended' }),
    makeProduct({ id: 'p_repeat', section: 'recommended' }),
    makeProduct({ id: 'p_oos_fav', inStock: false }),
    makeProduct({ id: 'p_other', section: 'recommended' }),
  ];

  const orders: OrderRecord[] = [
    makeOrder('1', 'Delivered', 1000, [{ productId: 'p_repeat' }]),
    makeOrder('2', 'Delivered', 2000, [{ productId: 'p_repeat' }]),
    makeOrder('3', 'Delivered', 3000, [{ productId: 'p_repeat' }]),
    makeOrder('4', 'Delivered', 4000, [{ productId: 'p_repeat' }]),
  ];

  const feed = buildForYouFeed({
    allProducts: products,
    orders,
    favoriteIds: ['p_fav', 'p_oos_fav'],
  });

  assert.equal(feed.hasPersonalItems, true);
  assert.deepEqual(
    feed.personalItems.map((i) => i.product.id),
    ['p_repeat', 'p_fav']
  );
  assert.equal(feed.personalItems[0].orderCount, 4);
  assert.equal(feed.personalItems[1].isFavorite, true);

  // Discovery should never duplicate personal items and puts deals/popular first
  const discoveryIds = feed.discoveryItems.map((p) => p.id);
  assert.equal(discoveryIds.includes('p_repeat'), false);
  assert.equal(discoveryIds.includes('p_fav'), false);
  assert.equal(discoveryIds[0], 'p_deal');
  assert.equal(discoveryIds[1], 'p_pop');
});

test('buildForYouFeed for brand-new customer returns Popular & Deals first with hasPersonalItems=false', () => {
  const products: Product[] = [
    makeProduct({ id: 'p_rec', section: 'recommended' }),
    makeProduct({ id: 'p_pop', section: 'popular', showInPopular: true }),
    makeProduct({ id: 'p_deal', section: 'deals', showInDeals: true }),
  ];

  const feed = buildForYouFeed({
    allProducts: products,
    orders: [],
    favoriteIds: [],
  });

  assert.equal(feed.hasPersonalItems, false);
  assert.equal(feed.personalItems.length, 0);
  assert.deepEqual(
    feed.discoveryItems.map((p) => p.id),
    ['p_deal', 'p_pop', 'p_rec']
  );
});

test('toggleFavoriteId and mergeFavoriteIds handle add, remove, deduplication, and cap', () => {
  let favs = toggleFavoriteId([], 'p1');
  assert.deepEqual(favs, ['p1']);
  favs = toggleFavoriteId(favs, 'p2');
  assert.deepEqual(favs, ['p2', 'p1']);
  favs = toggleFavoriteId(favs, 'p1');
  assert.deepEqual(favs, ['p2']);

  const merged = mergeFavoriteIds(['p2', 'p3'], ['p3', 'p4', 'p5'], 3);
  assert.deepEqual(merged, ['p2', 'p3', 'p4']);
});

test('computeHorizontalScrollProgress handles LTR positive and RTL negative scrollLeft cleanly', () => {
  // LTR start, mid, end
  assert.equal(computeHorizontalScrollProgress(0, 1200, 400), 0);
  assert.equal(computeHorizontalScrollProgress(400, 1200, 400), 0.5);
  assert.equal(computeHorizontalScrollProgress(800, 1200, 400), 1);

  // RTL negative scrollLeft (Chromium/Firefox/WebKit modern RTL)
  assert.equal(computeHorizontalScrollProgress(0, 1200, 400), 0);
  assert.equal(computeHorizontalScrollProgress(-400, 1200, 400), 0.5);
  assert.equal(computeHorizontalScrollProgress(-800, 1200, 400), 1);

  // No overflow
  assert.equal(computeHorizontalScrollProgress(0, 380, 400), 0);
});

test('formatOrderedBadgeText formats single and repeat order counts', () => {
  const templates = {
    orderedBefore: 'Ordered before',
    orderedTimes: 'Ordered {count}x',
  };
  assert.equal(formatOrderedBadgeText(1, templates), 'Ordered before');
  assert.equal(formatOrderedBadgeText(3, templates), 'Ordered 3x');
});
