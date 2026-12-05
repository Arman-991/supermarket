import test from 'node:test';
import assert from 'node:assert/strict';
import {
  NON_GROCERY_DEPARTMENTS,
  buildAllDepartmentSeeds,
  type DepartmentSeedCategoryId,
  type DepartmentSeedImageMap,
} from './departmentSeedsPure.ts';

const MOCK_IMAGES: DepartmentSeedImageMap = {
  'food-kurdish': '/img/food-kurdish.jpg',
  'food-grill': '/img/food-grill.jpg',
  'food-burgers': '/img/food-burgers.jpg',
  'food-pizza': '/img/food-pizza.jpg',
  'food-shawarma': '/img/food-shawarma.jpg',
  'food-desserts': '/img/food-desserts.jpg',
  'clothes-men': '/img/clothes-men.jpg',
  'clothes-women': '/img/clothes-women.jpg',
  'clothes-kids': '/img/clothes-kids.jpg',
  'clothes-shoes': '/img/clothes-shoes.jpg',
  'clothes-modest': '/img/clothes-modest.jpg',
  'clothes-accessories': '/img/clothes-accessories.jpg',
  'cosmetics-skincare': '/img/cosmetics-skincare.jpg',
  'cosmetics-makeup': '/img/cosmetics-makeup.jpg',
  'cosmetics-perfumes': '/img/cosmetics-perfumes.jpg',
  'cosmetics-haircare': '/img/cosmetics-haircare.jpg',
  'cosmetics-bodycare': '/img/cosmetics-bodycare.jpg',
  'cosmetics-grooming': '/img/cosmetics-grooming.jpg',
  'home-cookware': '/img/home-cookware.jpg',
  'home-tea-coffee': '/img/home-tea-coffee.jpg',
  'home-bedding': '/img/home-bedding.jpg',
  'home-storage': '/img/home-storage.jpg',
  'home-decor': '/img/home-decor.jpg',
  'home-appliances': '/img/home-appliances.jpg',
  'elec-phones': '/img/elec-phones.jpg',
  'elec-chargers': '/img/elec-chargers.jpg',
  'elec-audio': '/img/elec-audio.jpg',
  'elec-watches': '/img/elec-watches.jpg',
  'elec-powerbanks': '/img/elec-powerbanks.jpg',
  'elec-accessories': '/img/elec-accessories.jpg',
};

test('departmentSeedsPure provides exactly 6 categories and 10 realistic items for each of the 5 non-grocery departments (30 categories + 50 products)', () => {
  const built = buildAllDepartmentSeeds(MOCK_IMAGES);
  assert.equal(NON_GROCERY_DEPARTMENTS.length, 5);
  assert.equal(built.categories.length, 30);
  assert.equal(built.products.length, 50);

  const categoryIds = new Set<string>();
  const productIds = new Set<string>();

  for (const deptId of NON_GROCERY_DEPARTMENTS) {
    const deptCats = built.categoriesByDepartment[deptId];
    const deptProds = built.productsByDepartment[deptId];
    assert.equal(deptCats.length, 6, `${deptId} should have 6 categories`);
    assert.equal(deptProds.length, 10, `${deptId} should have 10 products`);

    const deptCatIdSet = new Set<string>();
    for (const cat of deptCats) {
      assert.equal(cat.departmentId, deptId);
      assert.equal(cat.isActive, true);
      assert.ok(cat.nameKu.trim().length > 0);
      assert.ok(cat.nameAr.trim().length > 0);
      assert.ok(cat.nameEn.trim().length > 0);
      assert.ok(cat.imageUrl && cat.imageUrl.startsWith('/img/'));
      assert.ok(!categoryIds.has(cat.id), `duplicate category id ${cat.id}`);
      categoryIds.add(cat.id);
      deptCatIdSet.add(cat.id);
    }

    for (const prod of deptProds) {
      assert.equal(prod.departmentId, deptId);
      assert.equal(prod.isActive, true);
      assert.equal(prod.inStock, true);
      assert.ok(deptCatIdSet.has(prod.categoryId), `product ${prod.id} category must exist in ${deptId}`);
      assert.ok(prod.nameKu.trim().length > 0);
      assert.ok(prod.nameAr.trim().length > 0);
      assert.ok(prod.nameEn.trim().length > 0);
      assert.ok(prod.ourPrice > 0);
      assert.ok(prod.marketPrice > prod.ourPrice, `${prod.id} should show Erbil market savings`);
      assert.ok(prod.imageUrl.startsWith('/img/'));
      assert.ok(!productIds.has(prod.id), `duplicate product id ${prod.id}`);
      productIds.add(prod.id);
    }
  }

  // Verify specific department metadata expectations
  const foodItems = built.productsByDepartment['food-restaurants'];
  assert.ok(foodItems.every((item) => Boolean(item.restaurantName && item.prepTime && item.addons?.length)));

  const clothesItems = built.productsByDepartment.clothes;
  assert.ok(clothesItems.every((item) => Boolean(item.brand && (item.sizes?.length || item.colors?.length))));

  const elecItems = built.productsByDepartment.electronics;
  assert.ok(elecItems.every((item) => Boolean(item.brand && item.warranty)));
  assert.ok(elecItems.some((item) => !item.variants?.length), 'Electronics should include 1-tap standard items');
  assert.ok(elecItems.some((item) => Boolean(item.variants?.length)), 'Electronics should include variant items');

  const homeItems = built.productsByDepartment.home;
  assert.ok(homeItems.every((item) => !item.sizes?.length && !item.variants?.length && !item.addons?.length));
  assert.ok(Object.keys(MOCK_IMAGES).length === 30 && (built.categories[0].id as DepartmentSeedCategoryId));
});
