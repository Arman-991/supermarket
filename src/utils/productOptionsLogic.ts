import type { Language, Product, ProductAddon } from '../types/grocery';

export interface ProductOptionSelection {
  selectedSize?: string;
  selectedColor?: string;
  selectedVariant?: string;
  selectedAddonIds?: string[];
  kitchenNote?: string;
}

/**
 * Returns true when tapping "+ Add" on this product should open the fast
 * slide-up ProductOptionsSheet (Clothes sizes/colors, Food addons/note,
 * or Cosmetics/Electronics variants). Standard 1-tap items (Grocery, Home,
 * variant-free Cosmetics/Electronics) return false and add immediately.
 */
export function hasProductOptions(product: Product): boolean {
  if ((product.sizes?.length ?? 0) > 0) return true;
  if ((product.colors?.length ?? 0) > 0) return true;
  if ((product.variants?.length ?? 0) > 0) return true;
  if ((product.addons?.length ?? 0) > 0) return true;
  return false;
}

/**
 * Builds a concise human-readable option summary for Cart, Order snapshots,
 * and WhatsApp order messages (e.g. "M · Black" or "256GB · + Extra Cheese").
 */
export function buildSelectedOptionLabel(
  opts: {
    selectedSize?: string;
    selectedColor?: string;
    selectedVariant?: string;
    selectedAddons?: ProductAddon[];
    kitchenNote?: string;
  },
  language: Language = 'en'
): string {
  const parts: string[] = [];
  if (opts.selectedSize?.trim()) parts.push(opts.selectedSize.trim());
  if (opts.selectedColor?.trim()) parts.push(opts.selectedColor.trim());
  if (opts.selectedVariant?.trim()) parts.push(opts.selectedVariant.trim());
  if (opts.selectedAddons && opts.selectedAddons.length > 0) {
    const addonNames = opts.selectedAddons
      .map((a) =>
        language === 'ku' ? a.nameKu : language === 'ar' ? a.nameAr : a.nameEn
      )
      .filter(Boolean);
    if (addonNames.length > 0) {
      parts.push(`+ ${addonNames.join(', ')}`);
    }
  }
  return parts.join(' · ').slice(0, 140);
}

/**
 * Resolves a single compact secondary metadata tag for product cards
 * (restaurantName for Food, brand or warranty for Clothes/Cosmetics/Electronics/Home).
 */
export function getProductMetaTag(product: Product): string | null {
  if (product.restaurantName?.trim()) {
    return product.prepTime?.trim()
      ? `${product.restaurantName.trim()} · ${product.prepTime.trim()}`
      : product.restaurantName.trim();
  }
  if (product.brand?.trim() && product.warranty?.trim()) {
    return `${product.brand.trim()} · ${product.warranty.trim()}`;
  }
  if (product.brand?.trim()) {
    return product.brand.trim();
  }
  if (product.warranty?.trim()) {
    return product.warranty.trim();
  }
  return null;
}

export function computeAddonsTotal(
  product: Product,
  selectedAddonIds?: string[]
): { selectedAddons: ProductAddon[]; addonsUnitTotal: number } {
  if (!selectedAddonIds || selectedAddonIds.length === 0 || !product.addons?.length) {
    return { selectedAddons: [], addonsUnitTotal: 0 };
  }
  const set = new Set(selectedAddonIds);
  const selectedAddons = product.addons.filter((addon) => set.has(addon.id));
  const addonsUnitTotal = selectedAddons.reduce(
    (sum, addon) =>
      sum + (Number.isFinite(addon.price) && addon.price > 0 ? addon.price : 0),
    0
  );
  return { selectedAddons, addonsUnitTotal };
}
