import { FOOD_CATEGORY_IMAGES } from './foodAssets';
import type { Category, DepartmentId, Product } from '../types/grocery';
import { DEPARTMENT_SEED_IMAGES } from './departmentSeedAssets';
import {
  NON_GROCERY_DEPARTMENTS,
  buildAllDepartmentSeeds,
  type NonGroceryDepartmentId,
} from './departmentSeedsPure';

export { NON_GROCERY_DEPARTMENTS, type NonGroceryDepartmentId };

const BUILT = buildAllDepartmentSeeds(DEPARTMENT_SEED_IMAGES);

const SWEETS_PHOTO = FOOD_CATEGORY_IMAGES['food-desserts'];

const SWEETS_NUTS_CATEGORIES: Category[] = [
  {
    id: 'sweets-baklava',
    nameKu: 'پاقڵاوە و شیرینی',
    nameAr: 'بقلاوة وحلويات شرقية',
    nameEn: 'Baklava & Pastries',
    icon: '',
    imageUrl: SWEETS_PHOTO,
    subcategories: [],
    sortOrder: 601,
    isActive: true,
    departmentId: 'sweets-nuts',
  },
  {
    id: 'sweets-bakery',
    nameKu: 'فڕن و سەموونی گەرم',
    nameAr: 'مخبوزات وصمون طازج',
    nameEn: 'Fresh Local Bakery',
    icon: '',
    imageUrl: SWEETS_PHOTO,
    subcategories: [],
    sortOrder: 602,
    isActive: true,
    departmentId: 'sweets-nuts',
  },
  {
    id: 'sweets-nuts-roast',
    nameKu: 'چەرەس و فستەقی برژاو',
    nameAr: 'مكسرات وفستق محمص',
    nameEn: 'Roasted Nuts & Pistachios',
    icon: '',
    imageUrl: SWEETS_PHOTO,
    subcategories: [],
    sortOrder: 603,
    isActive: true,
    departmentId: 'sweets-nuts',
  },
];

const SWEETS_NUTS_PRODUCTS: Product[] = [
  {
    id: 'sweets-qaysari-pistachio-baklava',
    departmentId: 'sweets-nuts',
    categoryId: 'sweets-baklava',
    subcategoryId: '',
    nameKu: 'پاقڵاوەی فستەقی قەیسەری',
    nameAr: 'بقلاوة فستق حلبي القيسرية',
    nameEn: 'Qaysari Pistachio Baklava Box',
    size: '500g Box',
    ourPrice: 9500,
    marketPrice: 12000,
    imageUrl: SWEETS_PHOTO,
    section: 'popular',
    showInDeals: true,
    showInPopular: true,
    inStock: true,
    isActive: true,
  },
  {
    id: 'sweets-erbil-cardamom-kleicha',
    departmentId: 'sweets-nuts',
    categoryId: 'sweets-bakery',
    subcategoryId: '',
    nameKu: 'کولێچەی خورما و هێلی هەولێری',
    nameAr: 'كليجة تمر وهيل أربيلية طازجة',
    nameEn: 'Erbil Date & Cardamom Kleicha',
    size: '600g Craft Box',
    ourPrice: 6500,
    marketPrice: 8000,
    imageUrl: SWEETS_PHOTO,
    section: 'popular',
    showInDeals: true,
    showInPopular: true,
    inStock: true,
    isActive: true,
  },
  {
    id: 'sweets-roasted-halabi-pistachios',
    departmentId: 'sweets-nuts',
    categoryId: 'sweets-nuts-roast',
    subcategoryId: '',
    nameKu: 'فستەقی حەلەبی برژاو بە خوێی لیمۆ',
    nameAr: 'فستق حلبي محمص بالليمون والملح',
    nameEn: 'Lemon-Salted Roasted Pistachios',
    size: '400g Pouch',
    ourPrice: 11500,
    marketPrice: 14000,
    imageUrl: SWEETS_PHOTO,
    section: 'deals',
    showInDeals: true,
    inStock: true,
    isActive: true,
  },
  {
    id: 'sweets-warm-sesame-samoon',
    departmentId: 'sweets-nuts',
    categoryId: 'sweets-bakery',
    subcategoryId: '',
    nameKu: 'سەموونی کونجی گەرمی فڕن (٦ دانە)',
    nameAr: 'صمون سمسم طازج من الفرن (6 قطع)',
    nameEn: 'Warm Sesame Bakery Samoon (6 pcs)',
    size: '6 Fresh Loaves',
    ourPrice: 2000,
    marketPrice: 2750,
    imageUrl: SWEETS_PHOTO,
    section: 'popular',
    showInPopular: true,
    inStock: true,
    isActive: true,
  },
  {
    id: 'sweets-honey-walnut-maamoul',
    departmentId: 'sweets-nuts',
    categoryId: 'sweets-baklava',
    subcategoryId: '',
    nameKu: 'مەعموولی گوێز و هەنگوین',
    nameAr: 'معمول بالجوز والعسل الطبيعي',
    nameEn: 'Honey & Crushed Walnut Maamoul',
    size: '450g Tin',
    ourPrice: 7500,
    marketPrice: 9500,
    imageUrl: SWEETS_PHOTO,
    section: 'new',
    isNew: true,
    inStock: true,
    isActive: true,
  },
  {
    id: 'sweets-mixed-royal-nuts',
    departmentId: 'sweets-nuts',
    categoryId: 'sweets-nuts-roast',
    subcategoryId: '',
    nameKu: 'تێکەڵەی چەرەسی شاهانەی برژاو',
    nameAr: 'مكسرات ملكية مشكلة محمصة يومياً',
    nameEn: 'Daily Roasted Royal Mixed Nuts',
    size: '500g Jar',
    ourPrice: 13000,
    marketPrice: 16000,
    imageUrl: SWEETS_PHOTO,
    section: 'popular',
    showInDeals: true,
    inStock: true,
    isActive: true,
  },
];

export const DEPARTMENT_SEED_CATEGORIES: Category[] = [
  ...BUILT.categories,
  ...SWEETS_NUTS_CATEGORIES,
];
export const DEPARTMENT_SEED_PRODUCTS: Product[] = [
  ...BUILT.products,
  ...SWEETS_NUTS_PRODUCTS,
];

export function getSeedCategoriesForDepartment(
  deptId: DepartmentId
): Category[] {
  if (deptId === 'grocery') return [];
  if (deptId === 'sweets-nuts') return SWEETS_NUTS_CATEGORIES;
  return BUILT.categoriesByDepartment[deptId] ?? [];
}

export function getSeedProductsForDepartment(deptId: DepartmentId): Product[] {
  if (deptId === 'grocery') return [];
  if (deptId === 'sweets-nuts') return SWEETS_NUTS_PRODUCTS;
  return BUILT.productsByDepartment[deptId] ?? [];
}
