import test from 'node:test';
import assert from 'node:assert/strict';
import type { Product } from '../types/grocery';
import {
  UNIFIED_CART_STORAGE_KEY,
  calculateLiveCartSummary,
  migrateAndNormalizeStoredCart,
  resolveLiveCartLines,
  updateCartItems,
} from './supermarketLogic';

function createMemoryStorage(initial: Record<string, string> = {}) {
  const store = new Map<string, string>(Object.entries(initial));
  return {
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
    removeItem(key: string) {
      store.delete(key);
    },
    dump() {
      return Object.fromEntries(store.entries());
    },
  };
}

const starterRice: Product = {
  id: 'starter-rice-1',
  categoryId: 'staples',
  subcategoryId: 'rice',
  nameKu: 'برنجی بەسمەتی',
  nameAr: 'أرز بسمتي',
  nameEn: 'Basmati Rice 5kg',
  size: '5 kg',
  ourPrice: 12000,
  marketPrice: 14500,
  referencePrice: 14500,
  imageUrl: '/products/rice.webp',
  section: 'deals',
  inStock: true,
  isActive: true,
};

test('migrateAndNormalizeStoredCart migrates legacy snap_market_cart items to suppermart_cart_v1', () => {
  const storage = createMemoryStorage({
    snap_market_cart: JSON.stringify([
      { product: starterRice, quantity: 2 },
    ]),
  });

  const migrated = migrateAndNormalizeStoredCart(storage);
  assert.equal(migrated.length, 1);
  assert.equal(migrated[0].productId, 'starter-rice-1');
  assert.equal(migrated[0].quantity, 2);
  assert.equal(migrated[0].productSnapshot?.ourPrice, 12000);
  assert.equal(storage.getItem('snap_market_cart'), null);
  assert.ok(storage.getItem(UNIFIED_CART_STORAGE_KEY));
});

test('migrateAndNormalizeStoredCart supports legacy cartMap format and respects explicit empty suppermart_cart_v1', () => {
  const mapStorage = createMemoryStorage({
    snap_market_cart: JSON.stringify({ 'p-milk': 3, 'p-bread': 1 }),
  });
  const fromMap = migrateAndNormalizeStoredCart(mapStorage);
  assert.equal(fromMap.length, 2);
  assert.equal(fromMap.reduce((s, i) => s + i.quantity, 0), 4);
  assert.equal(mapStorage.getItem('snap_market_cart'), null);

  const clearedStorage = createMemoryStorage({
    [UNIFIED_CART_STORAGE_KEY]: '[]',
    snap_market_cart: JSON.stringify([{ productId: 'old-item', quantity: 1 }]),
  });
  assert.deepEqual(migrateAndNormalizeStoredCart(clearedStorage), []);
});

test('resolveLiveCartLines falls back to validated productSnapshot when starter product is missing from Firestore productsMap', () => {
  const cart = updateCartItems([], starterRice.id, 2, starterRice);
  assert.equal(cart[0].productSnapshot?.id, starterRice.id);

  // Empty live Firestore productsMap (e.g. starter/cached product not yet seeded in Firestore)
  const emptyProductsMap = new Map<string, Product>();
  const resolved = resolveLiveCartLines(cart, emptyProductsMap);
  assert.equal(resolved.length, 1);
  assert.equal(resolved[0].product.id, starterRice.id);
  assert.equal(resolved[0].quantity, 2);
  assert.equal(resolved[0].lineTotal, 24000);

  const summary = calculateLiveCartSummary(resolved, {
    deliveryFee: 2000,
    minimumOrder: 10000,
  });
  assert.equal(summary.itemCount, 2);
  assert.equal(summary.subtotal, 24000);
  assert.equal(summary.meetsMinimumOrder, true);
});

test('resolveLiveCartLines prefers live Firestore price when present and respects live out-of-stock status', () => {
  const cart = updateCartItems([], starterRice.id, 1, starterRice);
  const liveUpdated: Product = { ...starterRice, ourPrice: 11500 };
  const liveMap = new Map<string, Product>([[starterRice.id, liveUpdated]]);

  const resolvedLive = resolveLiveCartLines(cart, liveMap);
  assert.equal(resolvedLive.length, 1);
  assert.equal(resolvedLive[0].product.ourPrice, 11500);
  assert.equal(resolvedLive[0].lineTotal, 11500);

  const outOfStockMap = new Map<string, Product>([
    [starterRice.id, { ...starterRice, inStock: false }],
  ]);
  const resolvedOos = resolveLiveCartLines(cart, outOfStockMap);
  assert.equal(resolvedOos.length, 0);
});
