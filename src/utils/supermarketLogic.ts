import type {
  CartItem,
  Category,
  GpsCoordinates,
  Language,
  LiveCartSummary,
  OrderRecord,
  OrderStatus,
  Product,
  ProfileFormInput,
  ProfileValidationErrors,
  ResolvedCartLine,
  StoreSettings,
} from '../types/grocery';
import {
  FALLBACK_CATEGORY_PHOTO,
  resolveDefaultPhotoForCategory,
} from '../data/defaultCategories';

export const MAX_CART_QUANTITY = 50;

export function normalizeDigits(input: string): string {
  return input
    .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0));
}

export interface NormalizedIraqiPhoneResult {
  valid: boolean;
  phoneNormalized: string;
  phoneDisplay: string;
}

/**
 * Accepts Iraqi local mobile numbers (0750..., 0770..., 0780..., 0790...)
 * or international (+9647..., 009647..., 9647...) in Western, Arabic, or Kurdish digits.
 * Normalizes valid numbers to 13 digits: 9647XXXXXXXXX.
 */
export function normalizeIraqiPhone(raw: string): NormalizedIraqiPhoneResult {
  const western = normalizeDigits(raw).trim();
  const digitsOnly = western.replace(/[^\d]/g, '');

  let subscriber10 = '';
  if (digitsOnly.startsWith('00964')) {
    subscriber10 = digitsOnly.slice(5);
  } else if (digitsOnly.startsWith('964')) {
    subscriber10 = digitsOnly.slice(3);
  } else if (digitsOnly.startsWith('0')) {
    subscriber10 = digitsOnly.slice(1);
  } else {
    subscriber10 = digitsOnly;
  }

  // Must be 10 digits starting with 7 (Iraqi mobile prefixes: 075x, 077x, 078x, 079x, etc.)
  if (!/^7\d{9}$/.test(subscriber10)) {
    return {
      valid: false,
      phoneNormalized: '',
      phoneDisplay: western,
    };
  }

  const phoneNormalized = `964${subscriber10}`;
  const localFormatted = `0${subscriber10.slice(0, 3)} ${subscriber10.slice(3, 6)} ${subscriber10.slice(6)}`;

  return {
    valid: true,
    phoneNormalized,
    phoneDisplay: localFormatted,
  };
}

/**
 * Normalizes Kurdish Sorani, Arabic, and English strings so keyboard variants
 * (ی/ي/ى, ک/ك, ە/ه/ة, diacritics, Alef forms) match reliably during search.
 */
export function normalizeSearchText(input: string): string {
  return normalizeDigits(input)
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '') // strip Arabic/Kurdish diacritics + tatweel
    .replace(/[یيێى]/g, 'ي')
    .replace(/[کك]/g, 'ك')
    .replace(/[ەهة]/g, 'ه')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/[ۆؤ]/g, 'و')
    .replace(/ڕ/g, 'ر')
    .replace(/ڵ/g, 'ل')
    .replace(/\s+/g, ' ')
    .trim();
}

export function matchesProductSearch(product: Product, rawQuery: string): boolean {
  const query = normalizeSearchText(rawQuery);
  if (!query) return true;

  const haystack = normalizeSearchText(
    `${product.nameKu} ${product.nameAr} ${product.nameEn} ${product.size} ${product.restaurantName ?? ''} ${product.brand ?? ''} ${product.warranty ?? ''} ${product.material ?? ''} ${product.dimensions ?? ''}`
  );
  if (haystack.includes(query)) return true;

  // Allow casual Kurdish/Arabic typing where internal vowel ە/ه is omitted (e.g. تماته -> تەماتە)
  const relaxedQuery = query.replace(/ه/g, '');
  if (relaxedQuery.length >= 2) {
    const relaxedHaystack = haystack.replace(/ه/g, '');
    if (relaxedHaystack.includes(relaxedQuery)) return true;
  }

  return false;
}

export function sanitizeCartQuantity(quantity: number): number {
  if (!Number.isFinite(quantity) || quantity <= 0) return 0;
  return Math.min(Math.floor(quantity), MAX_CART_QUANTITY);
}

export const UNIFIED_CART_STORAGE_KEY = 'suppermart_cart_v1';

export const LEGACY_CART_KEYS_FOR_MIGRATION = [
  'snap_market_cart',
  'bazar_fresh_cart_v2',
  'bazar_fresh_cart_v1',
  'cart',
  'cartItems',
  'cart_draft',
] as const;

export function sanitizeProductSnapshot(raw: unknown): Product | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const p = raw as Record<string, unknown>;
  const id = typeof p.id === 'string' ? p.id.trim().slice(0, 80) : '';
  const rawOurPrice =
    typeof p.ourPrice === 'number'
      ? p.ourPrice
      : typeof p.price === 'number'
        ? p.price
        : 0;
  if (!id || !Number.isFinite(rawOurPrice) || rawOurPrice <= 0) return undefined;

  const fallbackName =
    (typeof p.name === 'string' && p.name.trim()) ||
    (typeof p.nameEn === 'string' && p.nameEn.trim()) ||
    (typeof p.nameKu === 'string' && p.nameKu.trim()) ||
    'Item';
  const nameKu =
    (typeof p.nameKu === 'string' && p.nameKu.trim()) || fallbackName;
  const nameAr =
    (typeof p.nameAr === 'string' && p.nameAr.trim()) || fallbackName;
  const nameEn =
    (typeof p.nameEn === 'string' && p.nameEn.trim()) || fallbackName;
  const rawMarketPrice =
    typeof p.marketPrice === 'number' && Number.isFinite(p.marketPrice)
      ? p.marketPrice
      : typeof p.referencePrice === 'number' && Number.isFinite(p.referencePrice)
        ? p.referencePrice
        : rawOurPrice;

  return {
    id,
    categoryId:
      typeof p.categoryId === 'string' && p.categoryId.trim()
        ? p.categoryId.trim().slice(0, 64)
        : 'staples',
    subcategoryId:
      typeof p.subcategoryId === 'string' ? p.subcategoryId.trim().slice(0, 64) : '',
    nameKu: nameKu.slice(0, 120),
    nameAr: nameAr.slice(0, 120),
    nameEn: nameEn.slice(0, 120),
    size:
      typeof p.size === 'string' && p.size.trim()
        ? p.size.trim().slice(0, 40)
        : '1 pc',
    ourPrice: Math.max(1, Math.round(rawOurPrice)),
    marketPrice: Math.max(0, Math.round(rawMarketPrice)),
    ...(typeof p.referencePrice === 'number' && Number.isFinite(p.referencePrice)
      ? { referencePrice: Math.max(0, Math.round(p.referencePrice)) }
      : {}),
    imageUrl: typeof p.imageUrl === 'string' ? p.imageUrl.trim().slice(0, 500) : '',
    section:
      p.section === 'deals' ||
      p.section === 'popular' ||
      p.section === 'new' ||
      p.section === 'recommended'
        ? p.section
        : 'recommended',
    inStock: p.inStock !== false,
    isActive: p.isActive !== false,
    ...(typeof p.departmentId === 'string' && p.departmentId
      ? { departmentId: p.departmentId as Product['departmentId'] }
      : {}),
    ...(typeof p.restaurantName === 'string' && p.restaurantName.trim()
      ? { restaurantName: p.restaurantName.trim().slice(0, 100) }
      : {}),
    ...(typeof p.brand === 'string' && p.brand.trim()
      ? { brand: p.brand.trim().slice(0, 80) }
      : {}),
    ...(typeof p.warranty === 'string' && p.warranty.trim()
      ? { warranty: p.warranty.trim().slice(0, 80) }
      : {}),
    ...(p.isFragile === true ? { isFragile: true } : {}),
  };
}

export function normalizeRawStoredCart(parsed: unknown): CartItem[] {
  if (!parsed) return [];
  const results: CartItem[] = [];
  const seen = new Map<string, number>();

  const pushNormalized = (entry: CartItem) => {
    const existingIdx = seen.get(entry.productId);
    if (existingIdx !== undefined) {
      const prev = results[existingIdx];
      results[existingIdx] = {
        ...prev,
        ...entry,
        quantity: sanitizeCartQuantity(prev.quantity + entry.quantity),
        productSnapshot: entry.productSnapshot ?? prev.productSnapshot,
      };
    } else {
      seen.set(entry.productId, results.length);
      results.push(entry);
    }
  };

  if (Array.isArray(parsed)) {
    for (const raw of parsed) {
      if (!raw || typeof raw !== 'object') continue;
      const item = raw as Record<string, unknown>;
      const nestedProduct = sanitizeProductSnapshot(item.product ?? item.productSnapshot);
      const productId =
        typeof item.productId === 'string' && item.productId.trim()
          ? item.productId.trim().slice(0, 80)
          : nestedProduct?.id ?? '';
      const qty = sanitizeCartQuantity(Number(item.quantity));
      if (!productId || qty <= 0) continue;

      const addonIds = Array.isArray(item.selectedAddonIds)
        ? item.selectedAddonIds
            .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
            .map((id) => id.trim().slice(0, 60))
            .slice(0, 12)
        : [];
      const note =
        typeof item.kitchenNote === 'string' ? item.kitchenNote.trim().slice(0, 200) : '';
      const selectedSize =
        typeof item.selectedSize === 'string' ? item.selectedSize.trim().slice(0, 40) : '';
      const selectedColor =
        typeof item.selectedColor === 'string' ? item.selectedColor.trim().slice(0, 40) : '';
      const selectedVariant =
        typeof item.selectedVariant === 'string'
          ? item.selectedVariant.trim().slice(0, 80)
          : '';
      const selectedOptionLabel =
        typeof item.selectedOptionLabel === 'string'
          ? item.selectedOptionLabel.trim().slice(0, 140)
          : '';

      pushNormalized({
        productId,
        quantity: qty,
        ...(selectedSize ? { selectedSize } : {}),
        ...(selectedColor ? { selectedColor } : {}),
        ...(selectedVariant ? { selectedVariant } : {}),
        ...(selectedOptionLabel ? { selectedOptionLabel } : {}),
        ...(addonIds.length > 0 ? { selectedAddonIds: addonIds } : {}),
        ...(note ? { kitchenNote: note } : {}),
        ...(nestedProduct ? { productSnapshot: nestedProduct } : {}),
      });
    }
    return results.slice(0, 60);
  }

  // Support legacy cartMap format: Record<productId, quantity>
  if (typeof parsed === 'object') {
    for (const [key, val] of Object.entries(parsed as Record<string, unknown>)) {
      const productId = key.trim().slice(0, 80);
      const qty = sanitizeCartQuantity(Number(val));
      if (!productId || qty <= 0) continue;
      pushNormalized({ productId, quantity: qty });
    }
    return results.slice(0, 60);
  }

  return [];
}

/**
 * Loads cart from the single unified key (`suppermart_cart_v1`) and automatically
 * migrates any leftover items from legacy keys (`snap_market_cart`, `bazar_fresh_cart_v2`, etc.).
 */
export function migrateAndNormalizeStoredCart(
  storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
): CartItem[] {
  try {
    const rawUnified = storage.getItem(UNIFIED_CART_STORAGE_KEY);
    if (rawUnified !== null) {
      const unifiedItems = normalizeRawStoredCart(JSON.parse(rawUnified));
      if (unifiedItems.length > 0) {
        return unifiedItems;
      }
      // If unified key was explicitly set to "[]", respect empty cart and do not re-import stale legacy keys
      if (rawUnified.trim() === '[]') {
        return [];
      }
    }

    for (const legacyKey of LEGACY_CART_KEYS_FOR_MIGRATION) {
      const rawLegacy = storage.getItem(legacyKey);
      if (!rawLegacy) continue;
      try {
        const migrated = normalizeRawStoredCart(JSON.parse(rawLegacy));
        if (migrated.length > 0) {
          storage.setItem(UNIFIED_CART_STORAGE_KEY, JSON.stringify(migrated));
          storage.removeItem(legacyKey);
          return migrated;
        }
      } catch {
        // Ignore malformed legacy entry
      }
    }
  } catch {
    // Ignore storage access errors
  }
  return [];
}

export function updateCartItems(
  items: CartItem[],
  productId: string,
  nextQuantity: number,
  productSnapshot?: Product
): CartItem[] {
  const safeQty = sanitizeCartQuantity(nextQuantity);
  const exists = items.some((entry) => entry.productId === productId);
  const cleanSnap = productSnapshot
    ? sanitizeProductSnapshot(productSnapshot)
    : undefined;

  if (safeQty === 0) {
    return exists ? items.filter((entry) => entry.productId !== productId) : items;
  }

  if (!exists) {
    return [
      ...items,
      {
        productId,
        quantity: safeQty,
        ...(cleanSnap ? { productSnapshot: cleanSnap } : {}),
      },
    ];
  }

  return items.map((entry) =>
    entry.productId === productId
      ? {
          ...entry,
          quantity: safeQty,
          ...(cleanSnap
            ? { productSnapshot: cleanSnap }
            : entry.productSnapshot
              ? { productSnapshot: entry.productSnapshot }
              : {}),
        }
      : entry
  );
}

export function setCartItemOptions(
  items: CartItem[],
  productId: string,
  options: {
    selectedSize?: string;
    selectedColor?: string;
    selectedVariant?: string;
    selectedOptionLabel?: string;
    selectedAddonIds?: string[];
    kitchenNote?: string;
    quantityDelta?: number;
  },
  productSnapshot?: Product
): CartItem[] {
  const cleanSize = (options.selectedSize ?? '').trim().slice(0, 40);
  const cleanColor = (options.selectedColor ?? '').trim().slice(0, 40);
  const cleanVariant = (options.selectedVariant ?? '').trim().slice(0, 80);
  const cleanOptionLabel = (options.selectedOptionLabel ?? '').trim().slice(0, 140);
  const cleanAddonIds = Array.from(
    new Set(
      (options.selectedAddonIds ?? [])
        .map((id) => id.trim())
        .filter(Boolean)
    )
  ).slice(0, 12);
  const cleanNote = (options.kitchenNote ?? '').trim().slice(0, 200);
  const existing = items.find((entry) => entry.productId === productId);
  const delta = options.quantityDelta ?? 1;
  const nextQty = sanitizeCartQuantity((existing?.quantity ?? 0) + delta);
  const cleanSnap = productSnapshot
    ? sanitizeProductSnapshot(productSnapshot)
    : existing?.productSnapshot;

  if (nextQty === 0) {
    return existing ? items.filter((entry) => entry.productId !== productId) : items;
  }

  const nextItem: CartItem = {
    productId,
    quantity: nextQty,
    ...(cleanSize ? { selectedSize: cleanSize } : {}),
    ...(cleanColor ? { selectedColor: cleanColor } : {}),
    ...(cleanVariant ? { selectedVariant: cleanVariant } : {}),
    ...(cleanOptionLabel ? { selectedOptionLabel: cleanOptionLabel } : {}),
    ...(cleanAddonIds.length > 0 ? { selectedAddonIds: cleanAddonIds } : {}),
    ...(cleanNote ? { kitchenNote: cleanNote } : {}),
    ...(cleanSnap ? { productSnapshot: cleanSnap } : {}),
  };

  if (!existing) {
    return [...items, nextItem];
  }

  return items.map((entry) => (entry.productId === productId ? nextItem : entry));
}

export function isProductOrderable(product: Product | undefined): product is Product {
  return Boolean(product && product.isActive && product.inStock !== false);
}

export function resolveLiveCartLines(
  items: CartItem[],
  productsMap: Map<string, Product>
): ResolvedCartLine[] {
  const lines: ResolvedCartLine[] = [];

  for (const item of items) {
    const liveProduct = productsMap.get(item.productId);
    // Prefer live Firestore catalog product when present; if a starter/cached product ID
    // is not yet in the Firestore `products` collection, fall back to the validated cart snapshot
    // instead of silently dropping the item into an empty basket.
    const product = liveProduct
      ? isProductOrderable(liveProduct)
        ? liveProduct
        : undefined
      : item.productSnapshot && isProductOrderable(item.productSnapshot)
        ? item.productSnapshot
        : undefined;
    if (!product) continue;
    const qty = sanitizeCartQuantity(item.quantity);
    if (qty <= 0) continue;

    const availableAddons = product.addons ?? [];
    const selectedAddonSet = new Set(item.selectedAddonIds ?? []);
    const selectedAddons = availableAddons.filter((addon) =>
      selectedAddonSet.has(addon.id)
    );
    const addonsUnitTotal = selectedAddons.reduce(
      (sum, addon) => sum + (Number.isFinite(addon.price) && addon.price > 0 ? addon.price : 0),
      0
    );
    const selectedSize = (item.selectedSize ?? '').trim().slice(0, 40);
    const sizeDeltaRaw =
      selectedSize && product.sizePriceDeltas
        ? Number(product.sizePriceDeltas[selectedSize] ?? 0)
        : 0;
    const sizeDelta =
      Number.isFinite(sizeDeltaRaw) && sizeDeltaRaw > 0
        ? Math.round(sizeDeltaRaw / 250) * 250
        : 0;
    const selectedColor = (item.selectedColor ?? '').trim().slice(0, 40);
    const selectedVariant = (item.selectedVariant ?? '').trim().slice(0, 80);
    const selectedOptionLabel = (item.selectedOptionLabel ?? '').trim().slice(0, 140);
    const kitchenNote = (item.kitchenNote ?? '').trim().slice(0, 200);
    const referencePrice =
      typeof product.referencePrice === 'number' && product.referencePrice > product.ourPrice
        ? product.referencePrice
        : product.marketPrice;
    const unitSavings = Math.max(0, referencePrice - product.ourPrice);

    lines.push({
      product,
      quantity: qty,
      lineTotal: (product.ourPrice + sizeDelta + addonsUnitTotal) * qty,
      lineSavings: unitSavings * qty,
      ...(selectedSize ? { selectedSize } : {}),
      ...(selectedColor ? { selectedColor } : {}),
      ...(selectedVariant ? { selectedVariant } : {}),
      ...(selectedOptionLabel ? { selectedOptionLabel } : {}),
      ...(selectedAddons.length > 0 ? { selectedAddons, addonsUnitTotal } : {}),
      ...(kitchenNote ? { kitchenNote } : {}),
    });
  }

  return lines;
}

export function reorderCartItemsFromLiveCatalog(
  currentCart: CartItem[],
  previousOrderItems: Array<{ productId: string; quantity: number }>,
  productsMap: Map<string, Product>
): { nextCart: CartItem[]; addedCount: number; skippedCount: number } {
  let nextCart = [...currentCart];
  let addedCount = 0;
  let skippedCount = 0;

  for (const entry of previousOrderItems) {
    const liveProduct = productsMap.get(entry.productId);
    if (isProductOrderable(liveProduct)) {
      const existingQty =
        nextCart.find((c) => c.productId === entry.productId)?.quantity ?? 0;
      nextCart = updateCartItems(nextCart, entry.productId, existingQty + entry.quantity);
      addedCount += 1;
    } else {
      skippedCount += 1;
    }
  }

  return { nextCart, addedCount, skippedCount };
}

/**
 * Returns true when a cart contains the exact same productIds and quantities as an order.
 * Used to automatically clear stale carts left over from Confirmed/Delivered orders.
 */
export function doesCartMatchOrder(
  cart: CartItem[],
  orderItems: Array<{ productId: string; quantity: number }>
): boolean {
  if (cart.length === 0 || orderItems.length === 0) return false;

  const cartCounts = new Map<string, number>();
  for (const c of cart) {
    const qty = sanitizeCartQuantity(c.quantity);
    if (qty > 0) {
      cartCounts.set(c.productId, (cartCounts.get(c.productId) ?? 0) + qty);
    }
  }

  const orderCounts = new Map<string, number>();
  for (const item of orderItems) {
    const qty = sanitizeCartQuantity(item.quantity);
    if (qty > 0) {
      orderCounts.set(item.productId, (orderCounts.get(item.productId) ?? 0) + qty);
    }
  }

  if (cartCounts.size === 0 || cartCounts.size !== orderCounts.size) return false;
  for (const [productId, qty] of cartCounts) {
    if (orderCounts.get(productId) !== qty) return false;
  }
  return true;
}

/**
 * Returns true if the customer's saved cart still contains any item from the given order.
 */
export function cartOverlapsOrder(
  cart: CartItem[],
  orderItems: Array<{ productId: string; quantity: number }>
): boolean {
  if (cart.length === 0 || orderItems.length === 0) return false;
  const orderIds = new Set(orderItems.map((i) => i.productId));
  return cart.some((c) => sanitizeCartQuantity(c.quantity) > 0 && orderIds.has(c.productId));
}

/**
 * Returns true when the customer has a Confirmed or Delivered order whose items
 * match the current cart, indicating a stale cart that should be cleared on app load.
 */
export function hasStaleCartFromOrders(
  cart: CartItem[],
  orders: Array<{
    status: OrderStatus;
    items: Array<{ productId: string; quantity: number }>;
  }>
): boolean {
  if (cart.length === 0) return false;
  return orders.some(
    (order) =>
      (order.status === 'Confirmed' || order.status === 'Delivered') &&
      doesCartMatchOrder(cart, order.items)
  );
}

export function formatOrderAlertText(template: string, orderNumber: string): string {
  return template.replaceAll('{orderNumber}', orderNumber);
}

export interface LifetimeSavingsSummary {
  lifetimeSavings: number;
  deliveredOrderCount: number;
}

/**
 * Computes a customer's lifetime savings across all Delivered orders
 * (summing positive totalSavings and counting Delivered orders).
 */
export function computeLifetimeSavings(
  orders: Array<{ status: OrderStatus; totalSavings: number }>
): LifetimeSavingsSummary {
  let lifetimeSavings = 0;
  let deliveredOrderCount = 0;

  for (const order of orders) {
    if (order.status !== 'Delivered') continue;
    deliveredOrderCount += 1;
    if (Number.isFinite(order.totalSavings) && order.totalSavings > 0) {
      lifetimeSavings += Math.round(order.totalSavings);
    }
  }

  return {
    lifetimeSavings,
    deliveredOrderCount,
  };
}

export function extractFirstName(fullName?: string | null): string {
  const cleaned = (fullName ?? '').trim().replace(/\s+/g, ' ');
  if (!cleaned) return '';
  return cleaned.split(' ')[0] ?? '';
}

export function formatDeliveredThankYouTemplate(
  template: string,
  params: {
    name?: string | null;
    orderNumber: string;
    orderSavings: number;
    lifetimeSavings: number;
  }
): string {
  const firstName = extractFirstName(params.name);
  const orderSavingsFmt = formatIqdNumber(Math.max(0, params.orderSavings));
  const lifetimeSavingsFmt = formatIqdNumber(Math.max(0, params.lifetimeSavings));

  let result = template
    .replaceAll('{orderNumber}', params.orderNumber)
    .replaceAll('{orderSavings}', orderSavingsFmt)
    .replaceAll('{lifetimeSavings}', lifetimeSavingsFmt);

  if (firstName) {
    result = result.replaceAll('{name}', firstName);
  } else {
    // Gracefully remove name placeholders and tidy surrounding punctuation in KU, AR, EN
    result = result
      .replaceAll('، شكراً يا {name}', '، شكراً لك')
      .replaceAll(' يا {name}', '')
      .replaceAll(' {name}،', '،')
      .replaceAll('، {name}', '')
      .replaceAll(', {name}', '')
      .replaceAll(' {name}', '')
      .replaceAll('{name}', '')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }

  return result;
}

export function formatLifetimeSavingsSummary(
  template: string,
  lifetimeSavings: number,
  deliveredOrderCount: number
): string {
  return template
    .replaceAll('{amount}', formatIqdNumber(Math.max(0, lifetimeSavings)))
    .replaceAll('{count}', String(Math.max(0, Math.floor(deliveredOrderCount))));
}

export interface UnseenDeliveredOrderResult<
  T extends {
    id: string;
    status: OrderStatus;
    totalSavings: number;
    createdAtMs: number;
    updatedAtMs: number;
  },
> {
  mostRecentUnseen: T | null;
  allUnseenDelivered: T[];
  lifetimeSavings: number;
  deliveredOrderCount: number;
}

/**
 * State-based mobile-reliable check: scans ALL Delivered orders (never relying
 * on a live status diff, since mobile browsers pause background tabs) and returns
 * the most recent Delivered order whose id is not yet in seenDeliveredPopupIds.
 */
export function findUnseenDeliveredOrder<
  T extends {
    id: string;
    status: OrderStatus;
    totalSavings: number;
    createdAtMs: number;
    updatedAtMs: number;
  },
>(orders: T[], seenDeliveredPopupIds: Set<string>): UnseenDeliveredOrderResult<T> {
  const { lifetimeSavings, deliveredOrderCount } = computeLifetimeSavings(orders);

  const unseen = orders
    .filter(
      (order) =>
        order.status === 'Delivered' && !seenDeliveredPopupIds.has(order.id)
    )
    .sort(
      (a, b) =>
        (b.updatedAtMs || b.createdAtMs || 0) -
        (a.updatedAtMs || a.createdAtMs || 0)
    );

  return {
    mostRecentUnseen: unseen[0] ?? null,
    allUnseenDelivered: unseen,
    lifetimeSavings,
    deliveredOrderCount,
  };
}

export interface OrderCartClearDecision {
  shouldClearCart: boolean;
  newlyClearedOrderIds: string[];
}

/**
 * Evaluates live customer orders to decide whether the customer session should
 * clear its own cart (on New, Confirmed, or Delivered), strictly guarded so:
 * - Each order ID triggers an automatic clear at most once (never wiping a new
 *   cart the customer builds afterward),
 * - A live transition into Confirmed/Delivered still clears stale leftover items
 *   matching that order unless the customer intentionally tapped "Order Again".
 */
export function evaluateOrdersForCartClear(params: {
  orders: Array<{
    id: string;
    status: OrderStatus;
    items: Array<{ productId: string; quantity: number }>;
  }>;
  currentCartItems: CartItem[];
  clearedOrderIds: Set<string>;
  reorderedOrderIds: Set<string>;
  prevOrderStatuses: Map<string, OrderStatus> | null;
}): OrderCartClearDecision {
  const {
    orders,
    currentCartItems,
    clearedOrderIds,
    reorderedOrderIds,
    prevOrderStatuses,
  } = params;

  const newlyClearedOrderIds: string[] = [];
  let shouldClearCart = false;

  for (const order of orders) {
    const isClearableStatus =
      order.status === 'New' ||
      order.status === 'Confirmed' ||
      order.status === 'Delivered';

    if (!isClearableStatus) continue;

    // 1. First time seeing this order ID in New / Confirmed / Delivered
    if (!clearedOrderIds.has(order.id)) {
      newlyClearedOrderIds.push(order.id);
      if (!reorderedOrderIds.has(order.id)) {
        shouldClearCart = true;
      }
      continue;
    }

    // 2. Order ID was already processed once; if it just transitioned into
    // Confirmed or Delivered while the cart STILL holds matching leftover items
    // (and user did not intentionally reorder), clear those stale items.
    if (
      prevOrderStatuses !== null &&
      (order.status === 'Confirmed' || order.status === 'Delivered') &&
      prevOrderStatuses.get(order.id) !== order.status &&
      !reorderedOrderIds.has(order.id)
    ) {
      if (
        currentCartItems.length === 0 ||
        doesCartMatchOrder(currentCartItems, order.items)
      ) {
        shouldClearCart = true;
      }
    }
  }

  return {
    shouldClearCart,
    newlyClearedOrderIds,
  };
}

export function calculateLiveCartSummary(
  lines: ResolvedCartLine[],
  settings: Pick<StoreSettings, 'deliveryFee' | 'minimumOrder'>
): LiveCartSummary {
  const itemCount = lines.reduce((sum, line) => sum + line.quantity, 0);
  const subtotal = lines.reduce((sum, line) => sum + line.lineTotal, 0);
  const totalSavings = lines.reduce((sum, line) => sum + line.lineSavings, 0);
  const deliveryFee = itemCount === 0 ? 0 : Math.max(0, settings.deliveryFee);
  const grandTotal = subtotal + deliveryFee;
  const minimumOrder = Math.max(0, settings.minimumOrder);
  const meetsMinimumOrder = subtotal >= minimumOrder;
  const remainingForMinimum = Math.max(0, minimumOrder - subtotal);

  return {
    itemCount,
    subtotal,
    totalSavings,
    deliveryFee,
    grandTotal,
    minimumOrder,
    meetsMinimumOrder,
    remainingForMinimum,
  };
}

export function validateProfileForm(
  input: ProfileFormInput
): ProfileValidationErrors {
  const errors: ProfileValidationErrors = {};
  const trimmedName = input.fullName.trim();
  if (!trimmedName) {
    errors.fullName = 'required';
  } else if (trimmedName.length < 2) {
    errors.fullName = 'too_short';
  }

  const trimmedPhone = input.phoneInput.trim();
  if (!trimmedPhone) {
    errors.phoneInput = 'required';
  } else if (!normalizeIraqiPhone(trimmedPhone).valid) {
    errors.phoneInput = 'invalid_iraqi';
  }

  const trimmedAddress = input.addressText.trim();
  if (!trimmedAddress) {
    errors.addressText = 'required';
  } else if (trimmedAddress.length < 3) {
    errors.addressText = 'too_short';
  }

  return errors;
}

export function buildGoogleMapsUrl(gps: GpsCoordinates | null): string {
  if (!gps) return '';
  return `https://maps.google.com/?q=${gps.lat.toFixed(6)},${gps.lng.toFixed(6)}`;
}

export function checkHourlyOrderRateLimit(
  recentTimestampsMs: number[],
  nowMs: number,
  maxOrdersPerHour: number
): { allowed: boolean; activeTimestampsMs: number[] } {
  const oneHourAgo = nowMs - 60 * 60 * 1000;
  const activeTimestampsMs = recentTimestampsMs.filter(
    (ts) => Number.isFinite(ts) && ts > oneHourAgo && ts <= nowMs + 60_000
  );
  // Setting maxOrdersPerHour to 0 disables the hourly order limit completely
  if (!Number.isFinite(maxOrdersPerHour) || maxOrdersPerHour <= 0) {
    return {
      allowed: true,
      activeTimestampsMs,
    };
  }
  return {
    allowed: activeTimestampsMs.length < Math.floor(maxOrdersPerHour),
    activeTimestampsMs,
  };
}

export function mapCustomerVisibleStatus(
  status: OrderStatus
): Exclude<OrderStatus, 'Fake'> {
  return status === 'Fake' ? 'Cancelled' : status;
}

export function generateShortOrderNumber(): string {
  const num = Math.floor(1000 + Math.random() * 9000);
  return `SM-${num}`;
}

export function formatIqdNumber(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    maximumFractionDigits: 0,
  }).format(Math.round(amount));
}

export function buildWhatsAppOrderMessage(
  order: OrderRecord,
  lang: Language
): string {
  const itemLines = order.items.map((item) => {
    const name =
      lang === 'ku' ? item.nameKu : lang === 'ar' ? item.nameAr : item.nameEn;
    const restaurantTag = item.restaurantName
      ? ` [${item.restaurantName}]`
      : item.brand
        ? ` [${item.brand}]`
        : '';
    const fragileTag = item.isFragile ? ' [⚠️ FRAGILE]' : '';
    const optionSummaryParts: string[] = [];
    if (item.selectedSize) optionSummaryParts.push(item.selectedSize);
    if (item.selectedColor) optionSummaryParts.push(item.selectedColor);
    if (item.selectedVariant) optionSummaryParts.push(item.selectedVariant);
    const optionSuffix =
      optionSummaryParts.length > 0
        ? ` — ${optionSummaryParts.join(' / ')}`
        : item.selectedOptionLabel
          ? ` — ${item.selectedOptionLabel}`
          : '';
    const baseLine = `${item.quantity} x ${name}${restaurantTag}${fragileTag} (${item.size})${optionSuffix} — ${formatIqdNumber(item.lineTotal)} IQD`;
    const extras: string[] = [];
    if (item.selectedAddons && item.selectedAddons.length > 0) {
      const addonLabels = item.selectedAddons.map((addon) =>
        lang === 'ku' ? addon.nameKu : lang === 'ar' ? addon.nameAr : addon.nameEn
      );
      extras.push(`   + ${addonLabels.join(', ')}`);
    }
    if (item.kitchenNote && item.kitchenNote.trim()) {
      extras.push(`   Note: ${item.kitchenNote.trim()}`);
    }
    return extras.length > 0 ? `${baseLine}\n${extras.join('\n')}` : baseLine;
  });

  const hasFragileItems = order.items.some((item) => Boolean(item.isFragile));
  const fragileNotice =
    lang === 'ku'
      ? '⚠️ گەیاندنی بە وریایی (شکێنەر — Fragile): تکایە بە هۆشیارییەوە مامەڵەی لەگەڵدا بکە.'
      : lang === 'ar'
        ? '⚠️ توصيل بعناية (قابل للكسر — Fragile): يرجى التعامل بحذر أثناء التوصيل.'
        : '⚠️ Careful Fragile Delivery: Handle glass/ceramic items with extra care.';

  const addressLine = order.buildingNotes
    ? `${order.addressText} (${order.buildingNotes})`
    : order.addressText;

  const lines: string[] = [
    `Order ID: ${order.orderNumber}`,
    `Customer: ${order.customerName}`,
    `Phone: ${order.phoneDisplay} (${order.phoneNormalized})`,
    `Neighborhood / Landmark: ${addressLine}`,
  ];

  if (order.googleMapsUrl) {
    lines.push(`Google Maps: ${order.googleMapsUrl}`);
  }
  if (hasFragileItems) {
    lines.push(fragileNotice);
  }

  lines.push('', 'Items:', ...itemLines, '');
  lines.push(`Subtotal: ${formatIqdNumber(order.subtotal)} IQD`);
  if (order.totalSavings > 0) {
    lines.push(`Savings: ${formatIqdNumber(order.totalSavings)} IQD`);
  }
  lines.push(`Delivery Fee: ${formatIqdNumber(order.deliveryFee)} IQD`);
  lines.push(`Grand Total (Cash on Delivery): ${formatIqdNumber(order.grandTotal)} IQD`);

  return lines.join('\n');
}

export function buildWhatsAppUrl(
  whatsappPhone: string,
  order: OrderRecord,
  lang: Language
): string {
  const cleanPhone = normalizeDigits(whatsappPhone).replace(/[^\d]/g, '');
  const message = buildWhatsAppOrderMessage(order, lang);
  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;
}

// --- Category Visual Grid & Quick Shopping List Logic ---

export interface QuickStaplePreset {
  id: string;
  labelKu: string;
  labelAr: string;
  labelEn: string;
  searchTerms: string[];
}

export const ERBIL_QUICK_STAPLES: QuickStaplePreset[] = [
  {
    id: 'bread',
    labelKu: 'نان / سەموون',
    labelAr: 'خبز / صمون',
    labelEn: 'Bread / Samoon',
    searchTerms: ['نان', 'سەموون', 'خبز', 'صمون', 'bread', 'samoon', 'flatbread'],
  },
  {
    id: 'tomatoes',
    labelKu: 'تەماتە',
    labelAr: 'طماطم',
    labelEn: 'Tomatoes',
    searchTerms: ['تەماتە', 'تماته', 'طماطم', 'tomato', 'tomatoes'],
  },
  {
    id: 'milk',
    labelKu: 'شیر / ماست',
    labelAr: 'حليب / لبن',
    labelEn: 'Milk / Laban',
    searchTerms: ['شیر', 'ماست', 'دۆ', 'حليب', 'لبن', 'milk', 'yogurt', 'laban', 'doogh'],
  },
  {
    id: 'eggs',
    labelKu: 'هێلکە',
    labelAr: 'بيض',
    labelEn: 'Eggs',
    searchTerms: ['هێلکە', 'هيلكه', 'بيض', 'egg', 'eggs'],
  },
  {
    id: 'rice',
    labelKu: 'برنج',
    labelAr: 'أرز',
    labelEn: 'Rice',
    searchTerms: ['برنج', 'أرز', 'ارز', 'تمن', 'rice', 'basmati'],
  },
  {
    id: 'oil',
    labelKu: 'زەیتی چێشت',
    labelAr: 'زيت طبخ',
    labelEn: 'Cooking Oil',
    searchTerms: ['زەیت', 'زيت', 'ڕۆن', 'سمن', 'oil', 'olive', 'sunflower', 'ghee'],
  },
  {
    id: 'water',
    labelKu: 'ئاو',
    labelAr: 'ماء',
    labelEn: 'Water',
    searchTerms: ['ئاو', 'ماء', 'مياه', 'water'],
  },
  {
    id: 'tea',
    labelKu: 'چا',
    labelAr: 'شاي',
    labelEn: 'Tea',
    searchTerms: ['چا', 'چای', 'شاي', 'tea'],
  },
  {
    id: 'chicken',
    labelKu: 'مریشک',
    labelAr: 'دجاج',
    labelEn: 'Chicken',
    searchTerms: ['مریشک', 'مريشك', 'دجاج', 'chicken', 'poultry'],
  },
  {
    id: 'dish_soap',
    labelKu: 'سێرڤ / سابوونی قاپ',
    labelAr: 'سائل غسيل الصحون',
    labelEn: 'Dish Soap',
    searchTerms: [
      'قاپ',
      'سابوون',
      'پاککەرەوە',
      'تایت',
      'صحون',
      'غسيل',
      'منظف',
      'سائل',
      'dish',
      'soap',
      'detergent',
      'cleaning',
    ],
  },
];

const CATEGORY_FALLBACK_EMOJI: Record<string, string> = {
  produce: '🍅',
  dairy: '🥛',
  bakery: '🥖',
  meat: '🍗',
  grains: '🌾',
  pantry: '🫒',
  beverages: '🫖',
  breakfast: '🍯',
  snacks: '🥜',
  spices: '🌶️',
  personal_care: '🧴',
  cleaning: '🫧',
  Carrot: '🍅',
  Milk: '🥛',
  Croissant: '🥖',
  Beef: '🍗',
  Wheat: '🌾',
  Droplets: '🫒',
  Coffee: '🫖',
  Sun: '🍯',
  Cookie: '🥜',
  Flame: '🌶️',
  Heart: '🧴',
  SprayCan: '🫧',
  Package: '🛒',
};

export function isImageLikeUrl(val?: string | null): boolean {
  if (!val) return false;
  const trimmed = val.trim();
  return (
    trimmed.startsWith('data:image/') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('/')
  );
}

export type CategoryTileMedia =
  | { kind: 'image'; src: string }
  | { kind: 'emoji'; value: string };

/**
 * Resolves the cleanest visual for a category tile:
 * 1. Explicit category.imageUrl (uploaded 400x400 or URL)
 * 2. Legacy category.icon if it is an image URL / data URI
 * 3. First active product image in that category (gives rich photography out-of-the-box)
 * 4. Short emoji in category.icon, or mapped grocery emoji fallback
 */
export function resolveCategoryTileMedia(
  category: Category,
  products: Product[]
): CategoryTileMedia {
  if (isImageLikeUrl(category.imageUrl)) {
    return { kind: 'image', src: category.imageUrl!.trim() };
  }
  if (isImageLikeUrl(category.icon)) {
    return { kind: 'image', src: category.icon.trim() };
  }
  const representative = products.find(
    (p) => p.isActive && p.categoryId === category.id && isImageLikeUrl(p.imageUrl)
  );
  if (representative) {
    return { kind: 'image', src: representative.imageUrl };
  }
  const trimmedIcon = (category.icon || '').trim();
  if (trimmedIcon && !/^[A-Za-z0-9_-]+$/.test(trimmedIcon) && trimmedIcon.length <= 6) {
    return { kind: 'emoji', value: trimmedIcon };
  }
  return {
    kind: 'emoji',
    value:
      CATEGORY_FALLBACK_EMOJI[category.id] ||
      CATEGORY_FALLBACK_EMOJI[trimmedIcon] ||
      '🛒',
  };
}

/**
 * Matches in-stock, active Firestore products for a Quick Shopping List item.
 * Supports free-text KU/AR/EN input, multi-word queries, and synonym terms for Erbil staples.
 */
export function matchInStockProductsForListItem(
  rawQuery: string,
  products: Product[],
  extraSearchTerms: string[] = []
): Product[] {
  const normalizedQuery = normalizeSearchText(rawQuery);
  if (!normalizedQuery && extraSearchTerms.length === 0) return [];

  // Build candidate search tokens from user query and any staple preset synonyms
  const presetFromQuery = ERBIL_QUICK_STAPLES.find((staple) => {
    const candidates = [
      staple.labelKu,
      staple.labelAr,
      staple.labelEn,
      ...staple.searchTerms,
    ].map(normalizeSearchText);
    return candidates.some(
      (c) =>
        c === normalizedQuery ||
        (normalizedQuery.length >= 2 && (c.includes(normalizedQuery) || normalizedQuery.includes(c)))
    );
  });

  const searchTokens = new Set<string>();
  if (normalizedQuery) {
    searchTokens.add(normalizedQuery);
    for (const part of normalizedQuery.split(/[\s/،,+-]+/)) {
      if (part.length >= 2) searchTokens.add(part);
    }
  }
  for (const term of extraSearchTerms) {
    const clean = normalizeSearchText(term);
    if (clean) searchTokens.add(clean);
  }
  if (presetFromQuery) {
    for (const term of presetFromQuery.searchTerms) {
      const clean = normalizeSearchText(term);
      if (clean) searchTokens.add(clean);
    }
  }

  const tokensArray = Array.from(searchTokens);
  const scored: Array<{ product: Product; score: number }> = [];

  for (const product of products) {
    if (!isProductOrderable(product)) continue;

    let score = 0;
    if (normalizedQuery && matchesProductSearch(product, normalizedQuery)) {
      score += 10;
    }

    for (const token of tokensArray) {
      if (matchesProductSearch(product, token)) {
        score += 4;
      }
    }

    if (score > 0) {
      // Slight tie-break boost for discounted deals
      const hasSavings = product.marketPrice > product.ourPrice ? 1 : 0;
      scored.push({ product, score: score + hasSavings });
    }
  }

  return scored
    .sort((a, b) => b.score - a.score || a.product.ourPrice - b.product.ourPrice)
    .map((entry) => entry.product);
}

export function isQuickListItemFulfilledByCart(
  matchedProducts: Product[],
  getQuantity: (productId: string) => number
): boolean {
  return matchedProducts.some((product) => getQuantity(product.id) > 0);
}

/**
 * Always resolves a clean real grocery photograph URL for a category card
 * (never an emoji or empty string):
 * 1. Explicit category.imageUrl (uploaded compressed photo or studio URL)
 * 2. Image URL/data-URI in category.icon (legacy compatibility)
 * 3. Studio grocery photo matched to category ID / KU / AR / EN name
 * 4. Guaranteed local grocery fallback photo
 */
export function resolveCategoryPhotoSrc(
  category: Pick<Category, 'id' | 'nameEn' | 'nameKu' | 'nameAr' | 'icon' | 'imageUrl'>
): string {
  if (isImageLikeUrl(category.imageUrl)) {
    return category.imageUrl!.trim();
  }
  if (isImageLikeUrl(category.icon)) {
    return category.icon.trim();
  }
  return resolveDefaultPhotoForCategory(category) || FALLBACK_CATEGORY_PHOTO;
}

/**
 * Returns default supermarket categories that do not yet exist in Firestore
 * (matching by ID or normalized KU/AR/EN name) so the Admin one-click loader
 * never deletes or duplicates existing categories.
 */
export function findMissingDefaultCategories(
  existingCategories: Category[],
  defaultCategories: Category[]
): Category[] {
  const existingIds = new Set(existingCategories.map((c) => c.id.trim().toLowerCase()));
  const existingNames = new Set<string>();
  for (const cat of existingCategories) {
    for (const candidate of [cat.nameEn, cat.nameKu, cat.nameAr]) {
      const normalized = normalizeSearchText(candidate);
      if (normalized) existingNames.add(normalized);
    }
  }

  return defaultCategories.filter((def) => {
    if (existingIds.has(def.id.trim().toLowerCase())) return false;
    const defNames = [def.nameEn, def.nameKu, def.nameAr]
      .map(normalizeSearchText)
      .filter(Boolean);
    return !defNames.some((name) => existingNames.has(name));
  });
}

/**
 * Resolves the active categories shown on the Customer storefront (Home & Categories tab):
 * - Once Firestore contains 3+ categories (e.g. after Admin loads the 15 defaults or creates
 *   their own aisle structure), Firestore is 100% authoritative (Admin hide/delete/reorder wins).
 * - When Firestore has fewer than 3 categories (initial store setup with 0–2 test categories),
 *   supplements with the missing default 15 studio supermarket categories so shoppers immediately
 *   see a full, balanced supermarket visual photo grid while keeping existing custom categories accessible.
 */
export function resolveStorefrontCategories(
  allFirestoreCategories: Category[],
  defaultCategories: Category[]
): Category[] {
  const sortedFirestore = [...allFirestoreCategories].sort(
    (a, b) => a.sortOrder - b.sortOrder
  );
  const activeFirestore = sortedFirestore.filter((cat) => cat.isActive);

  if (sortedFirestore.length >= 3) {
    return activeFirestore;
  }

  const missingDefaults = findMissingDefaultCategories(
    sortedFirestore,
    defaultCategories
  );
  return [...missingDefaults, ...activeFirestore];
}


