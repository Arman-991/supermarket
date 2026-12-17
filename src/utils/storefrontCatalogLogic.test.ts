import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  ALL_19_CATEGORIES,
  findCategoryByIdOrAlias,
  resolveStorefront19Categories,
} from '../data/categories';
import type { Category, Product } from '../types/grocery';
import {
  appendCacheBustParam,
  computeCardDiscount,
  formatFlashCountdown,
  matchesCategoryOrAlias,
  mergeBrandingSettings,
  sortCategoryProducts,
} from './storefrontCatalogLogic';

const makeProduct = (overrides: Partial<Product>): Product => ({
  id: 'p-1',
  categoryId: 'dairy',
  subcategoryId: 'milk',
  nameKu: 'شیر',
  nameAr: 'حليب',
  nameEn: 'Whole Milk 1L',
  size: '1 L',
  ourPrice: 2000,
  marketPrice: 2500,
  imageUrl: '/products/whole-milk-dairy.jpg',
  section: 'popular',
  inStock: true,
  isActive: true,
  ...overrides,
});

describe('ALL_19_CATEGORIES & category alias matching', () => {
  it('defines canonical Grocery categories including merged Water & Gas with local PNG icons', () => {
    assert.equal(ALL_19_CATEGORIES.length, 20);
    const ids = new Set(ALL_19_CATEGORIES.map((c) => c.id));
    assert.equal(ids.size, 20);
    assert.equal(ids.has('water-gas'), true);
    for (const cat of ALL_19_CATEGORIES) {
      assert.ok(cat.icon.startsWith('/categories/'), `icon missing for ${cat.id}`);
      assert.ok(cat.icon.endsWith('.png'), `icon should be .png for ${cat.id}`);
      assert.ok(cat.bgColor.startsWith('bg-['), `bgColor missing for ${cat.id}`);
      assert.ok(cat.nameKu.length > 0 && cat.nameAr.length > 0 && cat.nameEn.length > 0);
    }
  });

  it('matches both canonical IDs and legacy Firestore category IDs', () => {
    const dairyCat = ALL_19_CATEGORIES.find((c) => c.id === 'dairy-icecream')!;
    assert.equal(matchesCategoryOrAlias('dairy-icecream', dairyCat), true);
    assert.equal(matchesCategoryOrAlias('dairy', dairyCat), true);
    assert.equal(matchesCategoryOrAlias('produce', dairyCat), false);

    const found = findCategoryByIdOrAlias(ALL_19_CATEGORIES, 'produce');
    assert.equal(found?.id, 'fruits-vegetables');
  });

  it('merges live Firestore category overrides while hiding deactivated categories', () => {
    const tobaccoCat = ALL_19_CATEGORIES.find((c) => c.id === 'tobacco')!;
    const liveOverrides: Category[] = [
      {
        ...ALL_19_CATEGORIES[0],
        nameEn: 'Erbil Farm Produce',
        imageUrl: 'data:image/webp;base64,AAA',
        isActive: true,
      },
      {
        ...tobaccoCat,
        isActive: false,
      },
    ];
    const resolved = resolveStorefront19Categories(liveOverrides);
    assert.equal(resolved.length, 19);
    assert.equal(resolved[0].nameEn, 'Erbil Farm Produce');
    assert.equal(resolved[0].imageUrl, 'data:image/webp;base64,AAA');
    assert.equal(resolved.some((c) => c.id === 'tobacco'), false);
  });
});

describe('computeCardDiscount & sortCategoryProducts', () => {
  it('prioritizes otherShopPrice, then referencePrice, then marketPrice when exceeding ourPrice', () => {
    const withOtherShop = computeCardDiscount(
      makeProduct({
        ourPrice: 1500,
        otherShopPrice: 3000,
        referencePrice: 2000,
        marketPrice: 1800,
      })
    );
    assert.equal(withOtherShop.showDiscount, true);
    assert.equal(withOtherShop.discountPercent, 50);
    assert.equal(withOtherShop.referencePrice, 3000);

    const withRef = computeCardDiscount(
      makeProduct({ ourPrice: 1500, referencePrice: 2000, marketPrice: 1800 })
    );
    assert.equal(withRef.showDiscount, true);
    assert.equal(withRef.discountPercent, 25);
    assert.equal(withRef.referencePrice, 2000);

    const noDiscount = computeCardDiscount(
      makeProduct({ ourPrice: 2500, marketPrice: 2500 })
    );
    assert.equal(noDiscount.showDiscount, false);
    assert.equal(noDiscount.discountPercent, 0);
    assert.equal(noDiscount.referencePrice, null);
  });

  it('sorts products by price and savings while keeping out-of-stock last', () => {
    const list: Product[] = [
      makeProduct({ id: 'a', ourPrice: 5000, marketPrice: 5500, inStock: true }),
      makeProduct({ id: 'b', ourPrice: 1500, marketPrice: 2500, inStock: true }),
      makeProduct({ id: 'c', ourPrice: 1000, marketPrice: 2000, inStock: false }),
    ];

    const byPriceAsc = sortCategoryProducts(list, 'price_asc');
    assert.deepEqual(
      byPriceAsc.map((p) => p.id),
      ['b', 'a', 'c']
    );

    const bySavings = sortCategoryProducts(list, 'savings_desc');
    assert.deepEqual(
      bySavings.map((p) => p.id),
      ['b', 'a', 'c']
    );
  });
});

describe('formatFlashCountdown, mergeBrandingSettings & appendCacheBustParam', () => {
  it('formats countdown cleanly as HH:MM:SS', () => {
    const noon = new Date(2026, 4, 10, 12, 0, 0, 0).getTime();
    assert.equal(formatFlashCountdown(noon), '11:59:59');
  });

  it('falls back to APP_CONFIG defaults when live branding fields are empty', () => {
    const merged = mergeBrandingSettings({ logoTextUrl: '  ' });
    assert.equal(merged.logoTextUrl, '/logo-text.png');
    assert.equal(merged.logoIconUrl, '/logo-icon.png');
    assert.equal(merged.splashVideoUrl, '/splash.mp4');
  });

  it('does not append query params to data URLs', () => {
    assert.equal(
      appendCacheBustParam('data:image/webp;base64,ABC', 2),
      'data:image/webp;base64,ABC'
    );
    assert.equal(
      appendCacheBustParam('/categories/dairy.png', 1),
      '/categories/dairy.png?retry=1'
    );
  });
});
