import type {
  Product,
  RestaurantCravingCategory,
  RestaurantPriorityFilter,
  SponsoredBrandAd,
} from '../types/grocery';
import { roundTo250Iqd } from './storeConfigEngine';

export type RestaurantCravingSelection = 'all' | RestaurantCravingCategory;

export interface RestaurantFilterState {
  craving: RestaurantCravingSelection;
  priority: RestaurantPriorityFilter | null;
  searchQuery: string;
  sponsorRestaurant?: string | null;
}

export interface RestaurantFeedChunk {
  chunkIndex: number;
  dishes: Product[];
  adAfter: SponsoredBrandAd | null;
}

export const DEFAULT_DISH_SIZES = ['Regular', 'Large', 'Family'] as const;

export const DEFAULT_SIZE_PRICE_DELTAS: Record<string, number> = {
  Regular: 0,
  Large: 3000,
  Family: 7000,
};

/**
 * Merges live Firestore restaurant dishes with authentic Erbil seed dishes whenever
 * the live Restaurant catalog has fewer than 6 active dishes, so the 6-item Sponsored
 * Ad cadence and every Craving filter work seamlessly right away.
 */
export function mergeRestaurantCatalog(
  liveProducts: Product[],
  fallbackDishes: Product[]
): Product[] {
  const activeLive = liveProducts.filter(
    (p) => p.isActive !== false && p.departmentId === 'food-restaurants'
  );
  if (activeLive.length >= 6) {
    return activeLive;
  }
  const seenIds = new Set(activeLive.map((p) => p.id));
  const merged: Product[] = [...activeLive];
  for (const dish of fallbackDishes) {
    if (!seenIds.has(dish.id)) {
      merged.push(dish);
      seenIds.add(dish.id);
    }
  }
  return merged;
}

/**
 * Infers a dish's RestaurantCravingCategory from its explicit field, categoryId, or trilingual name.
 */
export function inferCravingCategory(product: Product): RestaurantCravingCategory {
  if (product.cravingCategory) {
    return product.cravingCategory;
  }
  const cat = (product.categoryId || '').toLowerCase();
  const dishText = `${product.nameEn} ${product.nameKu} ${product.nameAr}`.toLowerCase();

  // Check explicit dish keywords (e.g. crispy chicken inside food-burgers) and categoryId first
  if (/crispy|broasted|wings|tenders|fried chicken|کڕیسپی|مریشکی|مقرمش|بروستد/.test(dishText)) {
    return 'crispy';
  }
  if (cat.includes('pizza') || /pizza|pepperoni|margherita|پیتزا|بيتزا/.test(dishText)) {
    return 'pizza';
  }
  if (cat.includes('burger') || /burger|smash|بەرگەر|برغر/.test(dishText)) {
    return 'burger';
  }
  if (cat.includes('shawarma') || /shawarma|doner|wrap|شاورمە|شاورما|ساندویچ/.test(dishText)) {
    return 'shawarma';
  }
  if (cat.includes('kurdish') || /quzi|qozy|dolma|biryani|کوردی|قۆزی|دۆڵمە|بریانی|قوزي|دولمة/.test(dishText)) {
    return 'kurdish';
  }
  if (cat.includes('dessert') || cat.includes('sweet') || /baklava|kunafa|cake|coffee|tea|شیرینی|قاوە|پاقلاوە|بقلاوة|كنافة|حلويات/.test(dishText)) {
    return 'sweets';
  }
  if (/breakfast|omelette|بەیانی|فطور/.test(dishText)) {
    return 'breakfast';
  }
  if (cat.includes('grill') || /kebab|tikka|grill|کەباب|برژاو|كباب|مشاو|تکە/.test(dishText)) {
    return 'kebab';
  }
  return 'kebab';
}

/**
 * Parses numeric prep time in minutes from `prepTimeMinutes` or string `prepTime` (e.g. "20-25 min").
 */
export function parsePrepTimeMinutes(product: Product): number {
  if (
    typeof product.prepTimeMinutes === 'number' &&
    Number.isFinite(product.prepTimeMinutes) &&
    product.prepTimeMinutes > 0
  ) {
    return Math.round(product.prepTimeMinutes);
  }
  const raw = String(product.prepTime || '');
  const match = raw.match(/(\d{1,3})/);
  if (match) {
    const parsed = Number(match[1]);
    if (Number.isFinite(parsed) && parsed > 0) {
      return parsed;
    }
  }
  return 25;
}

/**
 * Computes discount percentage if `otherShopPrice` or `marketPrice` exceeds `ourPrice`.
 */
export function getDishDiscountPercent(product: Product): number {
  const refPrice = Math.max(
    Number(product.otherShopPrice || 0),
    Number(product.marketPrice || 0)
  );
  if (refPrice <= product.ourPrice || product.ourPrice <= 0) return 0;
  return Math.round(((refPrice - product.ourPrice) / refPrice) * 100);
}

/**
 * Checks whether a dish qualifies as a Family Box / Feast platter.
 */
export function isDishFamilyBox(product: Product): boolean {
  if (product.isFamilyBox === true) return true;
  const text = `${product.nameEn} ${product.nameKu} ${product.nameAr} ${product.size}`.toLowerCase();
  return /family|feast|box|platter|خێزانی|بۆکس|عائل|سینیە|بوكس/.test(text);
}

/**
 * Filters and sorts Restaurant dishes according to Craving chip, Quick Priority pill,
 * live search query, and optional sponsor restaurant filter.
 */
export function filterAndSortRestaurantDishes(
  dishes: Product[],
  filters: RestaurantFilterState
): Product[] {
  const q = filters.searchQuery.trim().toLowerCase();
  const sponsorNeedle = (filters.sponsorRestaurant || '').trim().toLowerCase();

  let list = dishes.filter((dish) => {
    if (dish.isActive === false) return false;

    if (filters.craving !== 'all') {
      if (inferCravingCategory(dish) !== filters.craving) return false;
    }

    if (sponsorNeedle) {
      const rest = (dish.restaurantName || dish.brandName || '').toLowerCase();
      if (!rest.includes(sponsorNeedle)) return false;
    }

    if (q) {
      const haystack = [
        dish.nameEn,
        dish.nameKu,
        dish.nameAr,
        dish.restaurantName || '',
        dish.brandName || '',
        dish.descriptionEn || '',
        dish.descriptionKu || '',
        dish.descriptionAr || '',
        inferCravingCategory(dish),
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }

    if (filters.priority === 'deals') {
      return getDishDiscountPercent(dish) > 0 || dish.showInDeals === true;
    }
    if (filters.priority === 'family_box') {
      return isDishFamilyBox(dish);
    }

    return true;
  });

  // Sort by active priority pill (or default paid displayPriority DESC -> rating DESC)
  const indexed = list.map((dish, idx) => ({ dish, idx }));
  indexed.sort((a, b) => {
    if (filters.priority === 'fastest') {
      const diff = parsePrepTimeMinutes(a.dish) - parsePrepTimeMinutes(b.dish);
      if (diff !== 0) return diff;
    } else if (filters.priority === 'best_price') {
      const diff = a.dish.ourPrice - b.dish.ourPrice;
      if (diff !== 0) return diff;
    } else if (filters.priority === 'top_rated') {
      const rA = a.dish.rating ?? 4.7;
      const rB = b.dish.rating ?? 4.7;
      if (rB !== rA) return rB - rA;
    } else if (filters.priority === 'deals') {
      const dA = getDishDiscountPercent(a.dish);
      const dB = getDishDiscountPercent(b.dish);
      if (dB !== dA) return dB - dA;
    } else {
      const prioA = Number(a.dish.displayPriority) || 0;
      const prioB = Number(b.dish.displayPriority) || 0;
      if (prioB !== prioA) return prioB - prioA;
    }
    return a.idx - b.idx;
  });

  return indexed.map((entry) => entry.dish);
}

/**
 * Resolves Top Auto-Sliding Promo Banners for the Restaurant department
 * (`departmentId === 'food-restaurants'` and `adPlacement === 'top_slider'`),
 * falling back cleanly to default Erbil restaurant slides.
 */
export function resolveRestaurantTopSliderAds(
  liveAds: SponsoredBrandAd[],
  fallbackSlides: SponsoredBrandAd[]
): SponsoredBrandAd[] {
  const liveSlides = liveAds
    .filter(
      (ad) =>
        ad.active &&
        ad.adPlacement === 'top_slider' &&
        (ad.departmentId === 'food-restaurants' || ad.departmentId === 'all')
    )
    .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999));

  return liveSlides.length > 0 ? liveSlides : fallbackSlides;
}

/**
 * Resolves In-Feed Sponsored Restaurant Ads (`adPlacement !== 'top_slider'` and
 * `departmentId === 'food-restaurants'`), falling back to curated Erbil restaurant showcases.
 */
export function resolveRestaurantInFeedAds(
  liveAds: SponsoredBrandAd[],
  fallbackAds: SponsoredBrandAd[]
): SponsoredBrandAd[] {
  const liveInFeed = liveAds
    .filter(
      (ad) =>
        ad.active &&
        ad.adPlacement !== 'top_slider' &&
        ad.departmentId === 'food-restaurants'
    )
    .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999));

  return liveInFeed.length > 0 ? liveInFeed : fallbackAds;
}

/**
 * Chunks restaurant dishes strictly every `interval` items (default 6) and attaches an
 * active in-feed Sponsored Restaurant Ad block after every complete 6-item chunk.
 */
export function chunkRestaurantDishesWithAds(
  dishes: Product[],
  ads: SponsoredBrandAd[],
  interval = 6
): RestaurantFeedChunk[] {
  const safeInterval = Math.max(4, Math.min(12, Math.round(interval || 6)));
  const activeAds = ads.filter(
    (ad) => ad.active && ad.adPlacement !== 'top_slider'
  );
  const chunks: RestaurantFeedChunk[] = [];
  if (dishes.length === 0) return chunks;

  let adCursor = 0;
  for (let start = 0; start < dishes.length; start += safeInterval) {
    const slice = dishes.slice(start, start + safeInterval);
    const hasMoreAfter = start + safeInterval < dishes.length;
    const shouldInject =
      activeAds.length > 0 &&
      (hasMoreAfter || (chunks.length === 0 && slice.length >= safeInterval));

    const adAfter = shouldInject
      ? activeAds[adCursor % activeAds.length]
      : null;
    if (shouldInject) {
      adCursor += 1;
    }

    chunks.push({
      chunkIndex: chunks.length,
      dishes: slice,
      adAfter,
    });
  }

  return chunks;
}

/**
 * Resolves portion/size options for a dish (explicit `dish.sizes` or default Regular/Large/Family).
 */
export function getDishSizeOptions(dish: Product): string[] {
  if (Array.isArray(dish.sizes) && dish.sizes.length >= 2) {
    return dish.sizes.slice(0, 3);
  }
  return [...DEFAULT_DISH_SIZES];
}

/**
 * Resolves the IQD price delta for a given size selection, rounded to 250 IQD steps.
 */
export function resolveDishSizePriceDelta(
  dish: Product,
  selectedSize?: string | null
): number {
  if (!selectedSize) return 0;
  if (dish.sizePriceDeltas && typeof dish.sizePriceDeltas[selectedSize] === 'number') {
    return roundTo250Iqd(Math.max(0, dish.sizePriceDeltas[selectedSize]));
  }
  const normalized = selectedSize.trim();
  if (normalized in DEFAULT_SIZE_PRICE_DELTAS) {
    return DEFAULT_SIZE_PRICE_DELTAS[normalized];
  }
  return 0;
}

/**
 * Computes the live unit price (base + size delta + selected add-ons) rounded cleanly to 250 IQD.
 */
export function computeDishUnitPriceIqd(
  dish: Product,
  selectedSize?: string | null,
  selectedAddonIds: string[] = []
): number {
  const sizeDelta = resolveDishSizePriceDelta(dish, selectedSize);
  const addonSet = new Set(selectedAddonIds);
  const addonsSum = (dish.addons ?? []).reduce((sum, addon) => {
    if (!addonSet.has(addon.id)) return sum;
    return sum + (Number.isFinite(addon.price) && addon.price > 0 ? addon.price : 0);
  }, 0);

  return roundTo250Iqd(Math.max(250, dish.ourPrice + sizeDelta + addonsSum));
}

/**
 * Advances or wraps a carousel index safely.
 */
export function getNextCarouselIndex(
  currentIndex: number,
  totalSlides: number,
  step = 1
): number {
  if (totalSlides <= 0) return 0;
  return (((currentIndex + step) % totalSlides) + totalSlides) % totalSlides;
}
