import test from 'node:test';
import assert from 'node:assert/strict';
import type { OrderRecord, Product } from '../types/grocery.ts';
import {
  buildSelectedOptionLabel,
  getProductMetaTag,
  hasProductOptions,
} from './productOptionsLogic.ts';
import { detectOrderDepartmentFromCart } from './departmentsLogic.ts';
import {
  buildWhatsAppOrderMessage,
  resolveLiveCartLines,
  setCartItemOptions,
} from './supermarketLogic.ts';

const CLOTHES_PRODUCT: Product = {
  id: 'clothes-linen-overshirt',
  categoryId: 'clothes-men',
  subcategoryId: '',
  nameKu: 'کراسی کەتانی پیاوان',
  nameAr: 'قميص كتان رجالي',
  nameEn: "Men's Linen Shirt",
  size: '100% Linen',
  ourPrice: 24000,
  marketPrice: 32000,
  imageUrl: '/img/clothes.jpg',
  section: 'popular',
  inStock: true,
  isActive: true,
  departmentId: 'clothes',
  brand: 'Erbil Loft',
  sizes: ['S', 'M', 'L', 'XL'],
  colors: ['Sky Blue', 'White'],
};

const FOOD_PRODUCT: Product = {
  id: 'food-kebab',
  categoryId: 'food-grill',
  subcategoryId: '',
  nameKu: 'کەبابی بەرخ',
  nameAr: 'كباب غنم',
  nameEn: 'Erbil Lamb Kebab',
  size: '2 Skewers',
  ourPrice: 12000,
  marketPrice: 14500,
  imageUrl: '/img/kebab.jpg',
  section: 'popular',
  inStock: true,
  isActive: true,
  departmentId: 'food-restaurants',
  restaurantName: 'Erbil Grill House',
  prepTime: '25 min',
  addons: [
    { id: 'fresh-doogh', nameKu: 'دۆ', nameAr: 'شنينة', nameEn: 'Fresh Doogh', price: 1000 },
  ],
};

const HOME_STANDARD_PRODUCT: Product = {
  id: 'home-pan',
  categoryId: 'home-cookware',
  subcategoryId: '',
  nameKu: 'تاوەی گرانیت',
  nameAr: 'مقلاة جرانيت',
  nameEn: 'Granite Pan',
  size: '28 cm',
  ourPrice: 24500,
  marketPrice: 31000,
  imageUrl: '/img/pan.jpg',
  section: 'popular',
  inStock: true,
  isActive: true,
  departmentId: 'home',
  brand: 'Korkmaz Home',
};

test('hasProductOptions returns true for Clothes/Food with options and false for 1-tap Home items', () => {
  assert.equal(hasProductOptions(CLOTHES_PRODUCT), true);
  assert.equal(hasProductOptions(FOOD_PRODUCT), true);
  assert.equal(hasProductOptions(HOME_STANDARD_PRODUCT), false);
});

test('getProductMetaTag formats restaurant/prepTime and brand/warranty cleanly', () => {
  assert.equal(getProductMetaTag(FOOD_PRODUCT), 'Erbil Grill House · 25 min');
  assert.equal(getProductMetaTag(CLOTHES_PRODUCT), 'Erbil Loft');
  assert.equal(
    getProductMetaTag({ ...HOME_STANDARD_PRODUCT, warranty: '1 Year Warranty' }),
    'Korkmaz Home · 1 Year Warranty'
  );
});

test('setCartItemOptions + resolveLiveCartLines + WhatsApp message preserve selected size/color/addons and calculate addon pricing', () => {
  let cart = setCartItemOptions([], CLOTHES_PRODUCT.id, {
    selectedSize: 'L',
    selectedColor: 'Sky Blue',
    selectedOptionLabel: buildSelectedOptionLabel({
      selectedSize: 'L',
      selectedColor: 'Sky Blue',
    }),
    quantityDelta: 1,
  });

  cart = setCartItemOptions(cart, FOOD_PRODUCT.id, {
    selectedAddonIds: ['fresh-doogh'],
    kitchenNote: 'No onions',
    quantityDelta: 2,
  });

  const productsMap = new Map<string, Product>([
    [CLOTHES_PRODUCT.id, CLOTHES_PRODUCT],
    [FOOD_PRODUCT.id, FOOD_PRODUCT],
  ]);

  const lines = resolveLiveCartLines(cart, productsMap);
  assert.equal(lines.length, 2);
  assert.equal(lines[0].selectedSize, 'L');
  assert.equal(lines[0].selectedColor, 'Sky Blue');
  assert.equal(lines[0].lineTotal, 24000);
  // 2 * (12000 + 1000 addon) = 26000
  assert.equal(lines[1].lineTotal, 26000);
  assert.equal(lines[1].kitchenNote, 'No onions');
  assert.equal(detectOrderDepartmentFromCart(lines), 'mixed');

  const fakeOrder: OrderRecord = {
    id: 'sm-1001_1',
    orderNumber: 'SM-1001',
    userId: 'u1',
    customerName: 'Azad',
    phoneDisplay: '0750 123 4567',
    phoneNormalized: '9647501234567',
    addressText: 'Empire World',
    buildingNotes: '',
    gps: null,
    googleMapsUrl: '',
    items: lines.map((l) => ({
      productId: l.product.id,
      nameKu: l.product.nameKu,
      nameAr: l.product.nameAr,
      nameEn: l.product.nameEn,
      size: l.product.size,
      quantity: l.quantity,
      ourPrice: l.product.ourPrice,
      marketPrice: l.product.marketPrice,
      lineTotal: l.lineTotal,
      restaurantName: l.product.restaurantName,
      brand: l.product.brand,
      selectedSize: l.selectedSize,
      selectedColor: l.selectedColor,
      selectedOptionLabel: l.selectedOptionLabel,
      selectedAddons: l.selectedAddons,
      kitchenNote: l.kitchenNote,
    })),
    subtotal: 50000,
    totalSavings: 13000,
    deliveryFee: 2000,
    grandTotal: 52000,
    status: 'New',
    departmentId: 'mixed',
    createdAtMs: Date.now(),
    updatedAtMs: Date.now(),
  };

  const wa = buildWhatsAppOrderMessage(fakeOrder, 'en');
  assert.ok(wa.includes('[Erbil Loft]'));
  assert.ok(wa.includes('L / Sky Blue'));
  assert.ok(wa.includes('+ Fresh Doogh'));
  assert.ok(wa.includes('Note: No onions'));
});
