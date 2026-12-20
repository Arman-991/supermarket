import test from 'node:test';
import assert from 'node:assert/strict';
import type { Product, SponsoredBrandAd } from '../src/types/grocery';
import {
  chunkRestaurantDishesWithAds,
  computeDishUnitPriceIqd,
  filterAndSortRestaurantDishes,
  getNextCarouselIndex,
  inferCravingCategory,
  mergeRestaurantCatalog,
  parsePrepTimeMinutes,
  resolveRestaurantTopSliderAds,
} from '../src/utils/restaurantLogic';

function makeDish(overrides: Partial<Product> & { id: string }): Product {
  return {
    id: overrides.id,
    categoryId: overrides.categoryId || 'food-grill',
    subcategoryId: 'general',
    nameKu: overrides.nameKu || 'کەبابی هەولێر',
    nameAr: overrides.nameAr || 'كباب أربيل',
    nameEn: overrides.nameEn || 'Erbil Lamb Kebab',
    size: overrides.size || '1 Meal',
    ourPrice: overrides.ourPrice ?? 12000,
    marketPrice: overrides.marketPrice ?? 14000,
    imageUrl: '/test.jpg',
    section: 'popular',
    isActive: true,
    inStock: true,
    departmentId: 'food-restaurants',
    restaurantName: overrides.restaurantName || 'Erbil Royal Grill',
    prepTime: overrides.prepTime || '20 min',
    prepTimeMinutes: overrides.prepTimeMinutes,
    cravingCategory: overrides.cravingCategory,
    rating: overrides.rating ?? 4.8,
    isFamilyBox: overrides.isFamilyBox,
    sizePriceDeltas: overrides.sizePriceDeltas,
    addons: overrides.addons || [
      { id: 'garlic', nameKu: 'سۆسی سیر', nameAr: 'ثومية', nameEn: 'Extra Garlic', price: 500 },
      { id: 'fries', nameKu: 'پەتاتە', nameAr: 'بطاطا', nameEn: 'Crispy Fries', price: 1500 },
    ],
  };
}

function makeAd(overrides: Partial<SponsoredBrandAd> & { id: string }): SponsoredBrandAd {
  return {
    id: overrides.id,
    brandName: overrides.brandName || 'Erbil Royal Grill',
    headlineKu: 'ئۆفەری تایبەت',
    headlineAr: 'عرض خاص',
    headlineEn: 'Special Grill Offer',
    taglineKu: '',
    taglineAr: '',
    taglineEn: '',
    logoUrl: '/logo-icon.png',
    bannerImageUrl: '/test.jpg',
    linkedProductIds: ['d1', 'd2', 'd3'],
    departmentId: overrides.departmentId || 'food-restaurants',
    adPlacement: overrides.adPlacement || 'in_feed',
    active: overrides.active ?? true,
    sortOrder: overrides.sortOrder ?? 1,
    clicksCount: 0,
    impressionsCount: 0,
  };
}

test('mergeRestaurantCatalog pads with fallback dishes when fewer than 6 live dishes exist', () => {
  const live = [makeDish({ id: 'live-1', nameEn: 'Live Kebab' })];
  const fallback = Array.from({ length: 12 }, (_, i) =>
    makeDish({ id: `seed-${i + 1}`, nameEn: `Seed Dish ${i + 1}` })
  );
  const merged = mergeRestaurantCatalog(live, fallback);
  assert.equal(merged.length, 13);
  assert.equal(merged[0].id, 'live-1');

  const sixLive = Array.from({ length: 6 }, (_, i) => makeDish({ id: `live-${i}` }));
  assert.equal(mergeRestaurantCatalog(sixLive, fallback).length, 6);
});

test('filterAndSortRestaurantDishes filters by craving, search, and priority accurately', () => {
  const dishes = [
    makeDish({
      id: 'd-kebab',
      nameEn: 'Erbil Lamb Kebab',
      cravingCategory: 'kebab',
      ourPrice: 11000,
      marketPrice: 13000,
      prepTimeMinutes: 25,
      rating: 4.9,
    }),
    makeDish({
      id: 'd-burger',
      nameEn: 'Double Smash Burger',
      cravingCategory: 'burger',
      ourPrice: 8500,
      marketPrice: 8500,
      prepTimeMinutes: 16,
      rating: 4.7,
    }),
    makeDish({
      id: 'd-family',
      nameEn: 'Family Mixed Grill Box',
      cravingCategory: 'kebab',
      ourPrice: 28000,
      marketPrice: 34000,
      prepTimeMinutes: 30,
      rating: 4.95,
      isFamilyBox: true,
    }),
  ];

  // Craving filter
  const burgers = filterAndSortRestaurantDishes(dishes, {
    craving: 'burger',
    priority: null,
    searchQuery: '',
  });
  assert.deepEqual(
    burgers.map((d) => d.id),
    ['d-burger']
  );

  // Fastest priority sorts by prepTimeMinutes ASC
  const fastest = filterAndSortRestaurantDishes(dishes, {
    craving: 'all',
    priority: 'fastest',
    searchQuery: '',
  });
  assert.equal(fastest[0].id, 'd-burger');
  assert.equal(parsePrepTimeMinutes(fastest[0]), 16);

  // Best Price sorts by ourPrice ASC
  const cheapest = filterAndSortRestaurantDishes(dishes, {
    craving: 'all',
    priority: 'best_price',
    searchQuery: '',
  });
  assert.equal(cheapest[0].id, 'd-burger');

  // Family Box filters strictly to family platters
  const family = filterAndSortRestaurantDishes(dishes, {
    craving: 'all',
    priority: 'family_box',
    searchQuery: '',
  });
  assert.deepEqual(
    family.map((d) => d.id),
    ['d-family']
  );

  // Search query matches dish name
  const searched = filterAndSortRestaurantDishes(dishes, {
    craving: 'all',
    priority: null,
    searchQuery: 'smash',
  });
  assert.deepEqual(
    searched.map((d) => d.id),
    ['d-burger']
  );
});

test('chunkRestaurantDishesWithAds injects in_feed restaurant ads strictly after every 6 items', () => {
  const dishes = Array.from({ length: 12 }, (_, i) => makeDish({ id: `d${i + 1}` }));
  const ads = [
    makeAd({ id: 'top-1', adPlacement: 'top_slider' }),
    makeAd({ id: 'feed-1', adPlacement: 'in_feed', sortOrder: 1 }),
    makeAd({ id: 'feed-2', adPlacement: 'in_feed', sortOrder: 2 }),
  ];

  const chunks = chunkRestaurantDishesWithAds(dishes, ads, 6);
  assert.equal(chunks.length, 2);
  assert.equal(chunks[0].dishes.length, 6);
  assert.equal(chunks[0].adAfter?.id, 'feed-1');
  assert.equal(chunks[1].dishes.length, 6);
  assert.equal(chunks[1].adAfter, null);
});

test('resolveRestaurantTopSliderAds selects only active top_slider restaurant ads with fallback', () => {
  const fallback = [makeAd({ id: 'fb-1', adPlacement: 'top_slider' })];
  const liveInFeedOnly = [makeAd({ id: 'feed-only', adPlacement: 'in_feed' })];
  assert.equal(
    resolveRestaurantTopSliderAds(liveInFeedOnly, fallback)[0].id,
    'fb-1'
  );

  const liveSlider = [makeAd({ id: 'live-slider', adPlacement: 'top_slider' })];
  assert.equal(
    resolveRestaurantTopSliderAds(liveSlider, fallback)[0].id,
    'live-slider'
  );
});

test('computeDishUnitPriceIqd computes base + size delta + add-ons cleanly in 250 IQD steps', () => {
  const dish = makeDish({
    id: 'kebab-1',
    ourPrice: 12000,
    sizePriceDeltas: { Regular: 0, Large: 3500, Family: 8000 },
  });

  assert.equal(computeDishUnitPriceIqd(dish, 'Regular', []), 12000);
  assert.equal(computeDishUnitPriceIqd(dish, 'Large', ['garlic', 'fries']), 17500);
  assert.equal(computeDishUnitPriceIqd(dish, 'Family', ['garlic']), 20500);
});

test('inferCravingCategory and getNextCarouselIndex behave deterministically', () => {
  assert.equal(
    inferCravingCategory(makeDish({ id: 'p1', categoryId: 'food-pizza', nameEn: 'Pepperoni Pizza' })),
    'pizza'
  );
  assert.equal(
    inferCravingCategory(makeDish({ id: 'c1', categoryId: 'food-burgers', nameEn: 'Crispy Chicken Box' })),
    'crispy'
  );
  assert.equal(getNextCarouselIndex(2, 3, 1), 0);
  assert.equal(getNextCarouselIndex(0, 3, -1), 2);
});
