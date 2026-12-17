import { APP_CONFIG } from '../config/appConfig';
import type { BrandingSettings, Category, Product } from '../types/grocery';

export type CategorySortOption =
  | 'recommended'
  | 'price_asc'
  | 'price_desc'
  | 'savings_desc';

export interface ProductCardDiscountInfo {
  showDiscount: boolean;
  discountPercent: number;
  referencePrice: number | null;
}

/**
 * Checks whether a product belongs to a category directly or via its legacy category aliases
 * (e.g. a Firestore product with categoryId "dairy" matches canonical "dairy-icecream").
 */
export function matchesCategoryOrAlias(
  productCategoryId: string | null | undefined,
  category: Pick<Category, 'id' | 'legacyCategoryIds'> | null | undefined
): boolean {
  if (!productCategoryId || !category) return false;
  if (productCategoryId === category.id) return true;
  if (Array.isArray(category.legacyCategoryIds)) {
    return category.legacyCategoryIds.includes(productCategoryId);
  }
  return false;
}

/**
 * Computes the honest `-X%` badge and strikethrough comparison price for ProductCard.
 * Displays ONLY when `otherShopPrice > ourPrice` (or `referencePrice > ourPrice` or `marketPrice > ourPrice`).
 */
export function computeCardDiscount(
  product: Pick<
    Product,
    'ourPrice' | 'marketPrice' | 'referencePrice' | 'otherShopPrice'
  >
): ProductCardDiscountInfo {
  const ourPrice = Number(product.ourPrice) || 0;
  const rawRef =
    typeof product.otherShopPrice === 'number' && product.otherShopPrice > ourPrice
      ? product.otherShopPrice
      : typeof product.referencePrice === 'number' &&
          product.referencePrice > ourPrice
        ? product.referencePrice
        : Number(product.marketPrice) || 0;

  if (ourPrice <= 0 || rawRef <= ourPrice) {
    return {
      showDiscount: false,
      discountPercent: 0,
      referencePrice: null,
    };
  }

  const pct = Math.round(((rawRef - ourPrice) / rawRef) * 100);
  if (pct < 1) {
    return {
      showDiscount: false,
      discountPercent: 0,
      referencePrice: null,
    };
  }

  return {
    showDiscount: true,
    discountPercent: Math.min(90, pct),
    referencePrice: Math.round(rawRef),
  };
}

/**
 * Sorts products in CategoryView according to user selection.
 * Keeps in-stock products ahead of out-of-stock products.
 */
export function sortCategoryProducts(
  products: Product[],
  sortBy: CategorySortOption
): Product[] {
  return [...products].sort((a, b) => {
    const aStock = a.inStock !== false ? 1 : 0;
    const bStock = b.inStock !== false ? 1 : 0;
    if (aStock !== bStock) return bStock - aStock;

    if (sortBy === 'price_asc') {
      return a.ourPrice - b.ourPrice;
    }
    if (sortBy === 'price_desc') {
      return b.ourPrice - a.ourPrice;
    }
    if (sortBy === 'savings_desc') {
      const aPct = computeCardDiscount(a).discountPercent;
      const bPct = computeCardDiscount(b).discountPercent;
      if (aPct !== bPct) return bPct - aPct;
      return a.ourPrice - b.ourPrice;
    }
    // recommended: deals & popular first, then stable ID order
    const aScore = (a.showInDeals || a.section === 'deals' ? 2 : 0) + (a.showInPopular || a.section === 'popular' ? 1 : 0);
    const bScore = (b.showInDeals || b.section === 'deals' ? 2 : 0) + (b.showInPopular || b.section === 'popular' ? 1 : 0);
    if (aScore !== bScore) return bScore - aScore;
    return a.id.localeCompare(b.id);
  });
}

/**
 * Formats a clean `HH:MM:SS` countdown until the end of the current day (23:59:59 local time)
 * for the Flash Deals shelf.
 */
export function formatFlashCountdown(nowMs: number): string {
  const date = new Date(nowMs);
  const endOfDay = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
    23,
    59,
    59,
    999
  );
  const diffSec = Math.max(0, Math.floor((endOfDay.getTime() - nowMs) / 1000));
  const hours = Math.floor(diffSec / 3600);
  const minutes = Math.floor((diffSec % 3600) / 60);
  const seconds = diffSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
}

/**
 * Merges live Firestore `settings/branding` overrides with APP_CONFIG defaults.
 */
export function mergeBrandingSettings(
  live?: Partial<BrandingSettings> | null
): BrandingSettings {
  return {
    logoTextUrl: live?.logoTextUrl?.trim() || APP_CONFIG.logoTextUrl,
    logoIconUrl: live?.logoIconUrl?.trim() || APP_CONFIG.logoUrl,
    splashVideoUrl: live?.splashVideoUrl?.trim() || APP_CONFIG.splashVideoUrl,
    installVideoUrl: live?.installVideoUrl?.trim() || APP_CONFIG.installVideoUrl,
    updatedAtMs: live?.updatedAtMs,
  };
}

/**
 * Appends a safe cache-busting query string only for remote HTTP/HTTPS URLs or local asset paths
 * (never mutating `data:` or `blob:` URLs).
 */
export function appendCacheBustParam(url: string, attempt: number): string {
  const clean = url.trim();
  if (!clean || attempt <= 0) return clean;
  if (clean.startsWith('data:') || clean.startsWith('blob:')) return clean;
  const separator = clean.includes('?') ? '&' : '?';
  return `${clean}${separator}retry=${attempt}`;
}
