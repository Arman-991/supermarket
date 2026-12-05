import test from 'node:test';
import assert from 'node:assert/strict';
import { HOME_CATEGORY_IDS, buildSeedHomeData, type HomeCategoryId } from './homeSeedData';

const MOCK_IMAGES: Record<HomeCategoryId, string> = {
  'home-cookware': '/mock/cookware.jpg',
  'home-tea-coffee': '/mock/tea-coffee.jpg',
  'home-bedding': '/mock/bedding.jpg',
  'home-storage': '/mock/storage.jpg',
  'home-decor': '/mock/decor.jpg',
  'home-appliances': '/mock/appliances.jpg',
};

test('Home Items seed provides 6 categories and 18 realistic Erbil items (3 per category)', () => {
  const { categories, products } = buildSeedHomeData(MOCK_IMAGES);

  assert.equal(categories.length, 6);
  assert.equal(products.length, 18);

  const catIds = categories.map((c) => c.id);
  assert.deepEqual(catIds, [...HOME_CATEGORY_IDS]);

  for (const cat of categories) {
    assert.equal(cat.departmentId, 'home');
    assert.equal(cat.isActive, true);
    assert.ok(cat.nameKu.length > 0);
    assert.ok(cat.nameAr.length > 0);
    assert.ok(cat.nameEn.length > 0);
    assert.ok(cat.imageUrl && cat.imageUrl.startsWith('/mock/'));

    const itemsInCategory = products.filter((p) => p.categoryId === cat.id);
    assert.equal(itemsInCategory.length, 3, `Expected 3 items in ${cat.id}`);
  }
});

test('All Home Items include material, dimensions, valid IQD savings, and fragile items exist', () => {
  const { products } = buildSeedHomeData(MOCK_IMAGES);
  const ids = new Set<string>();

  for (const prod of products) {
    assert.ok(!ids.has(prod.id), `Duplicate product ID: ${prod.id}`);
    ids.add(prod.id);

    assert.equal(prod.departmentId, 'home');
    assert.equal(prod.isActive, true);
    assert.ok(prod.ourPrice > 0);
    assert.ok(prod.marketPrice > prod.ourPrice, `${prod.id} should show savings`);
    assert.ok(prod.size.trim().length > 0);
    assert.ok(prod.material && prod.material.trim().length > 0, `${prod.id} missing material`);
    assert.ok(prod.dimensions && prod.dimensions.trim().length > 0, `${prod.id} missing dimensions`);
  }

  const fragileItems = products.filter((p) => p.isFragile === true);
  assert.ok(fragileItems.length >= 6, 'Expected multiple fragile glassware/ceramic items');
});
