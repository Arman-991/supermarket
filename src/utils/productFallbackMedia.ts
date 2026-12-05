import {
  DEFAULT_15_CATEGORIES,
  resolveDefaultPhotoForCategory,
} from '../data/defaultCategories';
import type { Category, Product } from '../types/grocery';
import { normalizeSearchText } from './supermarketLogic';

export function normalizeCategorySlugKey(value: string): string {
  return normalizeSearchText(value)
    .replace(/[&/+._\s-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const SLUG_TO_STANDARD_CATEGORY_ID: Record<string, string> = {
  // Produce / Fruits & Vegetables
  produce: 'produce',
  'fruits-vegetables': 'produce',
  'fruits-and-vegetables': 'produce',
  'fruit-veg': 'produce',
  'fruit-vegetables': 'produce',
  fruits: 'produce',
  fruit: 'produce',
  vegetables: 'produce',
  vegetable: 'produce',
  veg: 'produce',
  // Dairy & Ice Cream
  dairy: 'dairy',
  'dairy-ice-cream': 'dairy',
  'dairy-and-ice-cream': 'dairy',
  'dairy-eggs': 'dairy',
  'dairy-and-eggs': 'dairy',
  'milk-dairy': 'dairy',
  'ice-cream': 'dairy',
  // Bread & Bakery
  bakery: 'bakery',
  'bread-bakery': 'bakery',
  'bread-and-bakery': 'bakery',
  bread: 'bakery',
  samoon: 'bakery',
  // Meat, Chicken & Eggs
  meat: 'meat',
  'meat-chicken-eggs': 'meat',
  'meat-chicken-and-eggs': 'meat',
  'meat-chicken': 'meat',
  'meat-poultry': 'meat',
  poultry: 'meat',
  chicken: 'meat',
  // Groceries & Staples
  groceries: 'groceries',
  'groceries-staples': 'groceries',
  'groceries-and-staples': 'groceries',
  staples: 'groceries',
  pantry: 'groceries',
  grains: 'groceries',
  'rice-oil': 'groceries',
  // Drinks & Beverages
  beverages: 'beverages',
  'drinks-beverages': 'beverages',
  'drinks-and-beverages': 'beverages',
  drinks: 'beverages',
  drink: 'beverages',
  'soft-drinks': 'beverages',
  water: 'beverages',
  // Breakfast
  breakfast: 'breakfast',
  'breakfast-honey': 'breakfast',
  'honey-jam': 'breakfast',
  // Snacks & Sweets
  snacks: 'snacks',
  'snacks-sweets': 'snacks',
  'snacks-and-sweets': 'snacks',
  sweets: 'snacks',
  'chips-chocolate': 'snacks',
  // Canned & Ready
  canned: 'canned',
  'canned-ready': 'canned',
  'canned-and-ready': 'canned',
  'canned-foods': 'canned',
  'canned-food': 'canned',
  'ready-food': 'canned',
  // Spices & Sauces
  spices: 'spices',
  'spices-sauces': 'spices',
  'spices-and-sauces': 'spices',
  'spices-condiments': 'spices',
  sauces: 'spices',
  // Nuts & Dried Fruit
  nuts: 'nuts',
  'nuts-dried-fruit': 'nuts',
  'nuts-and-dried-fruit': 'nuts',
  'nuts-dried-fruits': 'nuts',
  'dried-fruit': 'nuts',
  // Cleaning & Detergents
  cleaning: 'cleaning',
  'cleaning-detergents': 'cleaning',
  'cleaning-and-detergents': 'cleaning',
  'cleaning-household': 'cleaning',
  detergents: 'cleaning',
  household: 'cleaning',
  // Personal Care
  personal_care: 'personal_care',
  'personal-care': 'personal_care',
  personalcare: 'personal_care',
  hygiene: 'personal_care',
  // Baby & Mother
  baby: 'baby',
  'baby-mother': 'baby',
  'baby-and-mother': 'baby',
  'baby-care': 'baby',
  'mother-baby': 'baby',
  // Home & Kitchen
  home_kitchen: 'home_kitchen',
  'home-kitchen': 'home_kitchen',
  'home-and-kitchen': 'home_kitchen',
  homekitchen: 'home_kitchen',
  kitchen: 'home_kitchen',
  home: 'home_kitchen',
};

export function mapSlugToStandardCategoryId(raw: string): string | null {
  const key = normalizeCategorySlugKey(raw);
  if (!key) return null;
  if (SLUG_TO_STANDARD_CATEGORY_ID[key]) {
    return SLUG_TO_STANDARD_CATEGORY_ID[key];
  }
  const compact = key.replace(/-/g, '');
  if (SLUG_TO_STANDARD_CATEGORY_ID[compact]) {
    return SLUG_TO_STANDARD_CATEGORY_ID[compact];
  }
  return null;
}

/**
 * Returns true when a product has no image URL configured.
 */
export function isProductMissingPhoto(product: Pick<Product, 'imageUrl'>): boolean {
  return !product.imageUrl || product.imageUrl.trim().length === 0;
}

/**
 * Resolves the parent Category object for any product's categoryId,
 * searching active store categories first and then our 15 standard supermarket categories.
 */
export function resolveProductParentCategory(
  categoryId: string,
  categories?: Category[]
): Category {
  const cleanId = (categoryId || '').trim();
  const slugKey = normalizeCategorySlugKey(cleanId);
  const standardAlias = mapSlugToStandardCategoryId(cleanId);
  const pool = categories && categories.length > 0 ? categories : DEFAULT_15_CATEGORIES;

  // 1. Exact or case-insensitive match in store categories
  const exactInPool =
    pool.find((c) => c.id === cleanId) ??
    pool.find((c) => c.id.toLowerCase() === cleanId.toLowerCase());
  if (exactInPool) return exactInPool;

  // 2. Normalized slug or standard alias match in store categories
  const slugInPool = pool.find((c) => {
    const cSlug = normalizeCategorySlugKey(c.id);
    if (cSlug === slugKey) return true;
    if (standardAlias && (c.id === standardAlias || cSlug === normalizeCategorySlugKey(standardAlias))) {
      return true;
    }
    return false;
  });
  if (slugInPool) return slugInPool;

  // 3. Fallback search inside DEFAULT_15_CATEGORIES
  const inDefaults =
    DEFAULT_15_CATEGORIES.find((c) => c.id === cleanId) ??
    DEFAULT_15_CATEGORIES.find((c) => c.id === standardAlias) ??
    DEFAULT_15_CATEGORIES.find((c) => normalizeCategorySlugKey(c.id) === slugKey);
  if (inDefaults) return inDefaults;

  // 4. Clean generic supermarket category fallback
  return {
    id: cleanId || 'groceries',
    nameKu: '',
    nameAr: '',
    nameEn: cleanId || 'Groceries',
    icon: '🛒',
    subcategories: [],
    sortOrder: 99,
    isActive: true,
  };
}

/**
 * Resolves the clean fallback photo URL for a product with a missing/broken image:
 * always uses its parent category's real photo instead of an unrelated hardcoded item.
 */
export function resolveProductFallbackPhotoUrl(
  product: Pick<Product, 'categoryId'>,
  categories?: Category[]
): string {
  const parentCategory = resolveProductParentCategory(product.categoryId, categories);
  const explicitCategoryPhoto = parentCategory.imageUrl?.trim();
  if (explicitCategoryPhoto) {
    return explicitCategoryPhoto;
  }
  return resolveDefaultPhotoForCategory(parentCategory);
}
