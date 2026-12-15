import assert from 'node:assert/strict';
import test from 'node:test';
import type { DepartmentId } from '../types/grocery';
import {
  DEFAULT_DEPARTMENTS_META,
  DEPARTMENT_IDS,
  DEPT_DELIVERED_TEMPLATES,
  ORDER_DEPARTMENT_IDS,
  buildDepartmentDeliveredMessage,
  computeOrbitNodePosition,
  detectOrderDepartmentFromCart,
  filterByDepartment,
  getDepartmentFallbackSvgDataUri,
  getDepartmentLabel,
  mergeDepartmentConfigs,
  parseInitialDepartmentFromUrl,
  resolveDepartmentId,
  resolveOrderDepartmentId,
} from './departmentsLogic';

test('DEPARTMENT_IDS lists all 6 departments clockwise starting at grocery (top)', () => {
  assert.deepEqual(DEPARTMENT_IDS, [
    'grocery',
    'clothes',
    'cosmetics',
    'home',
    'electronics',
    'food-restaurants',
  ]);
  assert.equal(DEFAULT_DEPARTMENTS_META.length, 6);
  assert.equal(DEFAULT_DEPARTMENTS_META[0].id, 'grocery');
  assert.equal(DEFAULT_DEPARTMENTS_META[0].isPrimary, true);
});

test('resolveDepartmentId defaults missing or unknown values to grocery (zero breaking changes)', () => {
  assert.equal(resolveDepartmentId(undefined), 'grocery');
  assert.equal(resolveDepartmentId(null), 'grocery');
  assert.equal(resolveDepartmentId(''), 'grocery');
  assert.equal(resolveDepartmentId('unknown-dept'), 'grocery');
  assert.equal(resolveDepartmentId('clothes'), 'clothes');
  assert.equal(resolveDepartmentId('  Food-Restaurants '), 'food-restaurants');
});

test('computeOrbitNodePosition places 6 nodes symmetrically around circle starting at top (-90 deg)', () => {
  const radius = 124;
  const top = computeOrbitNodePosition(0, radius);
  assert.equal(top.angleDeg, -90);
  assert.equal(top.x, 0);
  assert.equal(top.y, -124);

  const bottom = computeOrbitNodePosition(3, radius);
  assert.equal(bottom.angleDeg, 90);
  assert.equal(bottom.x, 0);
  assert.equal(bottom.y, 124);

  const topRight = computeOrbitNodePosition(1, radius);
  const topLeft = computeOrbitNodePosition(5, radius);
  assert.equal(topRight.x, -topLeft.x);
  assert.equal(topRight.y, topLeft.y);
});

test('mergeDepartmentConfigs applies Firestore overrides while defaulting all 6 to active', () => {
  const defaultImages: Record<DepartmentId, string> = {
    grocery: '/img/grocery.jpg',
    clothes: '/img/clothes.jpg',
    cosmetics: '/img/cosmetics.jpg',
    home: '/img/home.jpg',
    electronics: '/img/electronics.jpg',
    'food-restaurants': '/img/food.jpg',
  };

  const mergedDefault = mergeDepartmentConfigs(defaultImages, null);
  assert.equal(mergedDefault.length, 6);
  assert.ok(mergedDefault.every((d) => d.isActive === true));
  assert.equal(mergedDefault[0].imageUrl, '/img/grocery.jpg');

  const mergedRemote = mergeDepartmentConfigs(defaultImages, {
    departments: {
      clothes: { imageUrl: 'https://cdn.example.com/clothes-v2.jpg', isActive: false },
    },
  });
  const clothes = mergedRemote.find((d) => d.id === 'clothes');
  assert.equal(clothes?.imageUrl, 'https://cdn.example.com/clothes-v2.jpg');
  assert.equal(clothes?.isActive, false);
  const grocery = mergedRemote.find((d) => d.id === 'grocery');
  assert.equal(grocery?.isActive, true);
});

test('filterByDepartment treats legacy items without departmentId as grocery', () => {
  const items = [
    { id: 'legacy-1' },
    { id: 'grocery-2', departmentId: 'grocery' as DepartmentId },
    { id: 'clothes-1', departmentId: 'clothes' as DepartmentId },
  ];

  const groceryItems = filterByDepartment(items, 'grocery');
  assert.deepEqual(
    groceryItems.map((i) => i.id),
    ['legacy-1', 'grocery-2']
  );

  const clothesItems = filterByDepartment(items, 'clothes');
  assert.deepEqual(
    clothesItems.map((i) => i.id),
    ['clothes-1']
  );
});

test('parseInitialDepartmentFromUrl opens Radial Hub by default and honors deep links', () => {
  assert.equal(parseInitialDepartmentFromUrl(''), null);
  assert.equal(parseInitialDepartmentFromUrl('?autostart=1'), null);
  assert.equal(parseInitialDepartmentFromUrl('?dept=clothes'), 'clothes');
  assert.equal(parseInitialDepartmentFromUrl('?dept=food-restaurants'), 'food-restaurants');
  assert.equal(parseInitialDepartmentFromUrl('?view=orders'), 'grocery');
  assert.equal(parseInitialDepartmentFromUrl('?tab=orders&delivered=SM-1001'), 'grocery');
  assert.equal(parseInitialDepartmentFromUrl('?view=categories'), 'grocery');
  assert.equal(parseInitialDepartmentFromUrl('?dept=invalid'), null);
});

test('getDepartmentLabel and fallback SVG URI return localized strings and valid data URIs', () => {
  const grocery = DEFAULT_DEPARTMENTS_META[0];
  assert.equal(getDepartmentLabel(grocery, 'ku'), 'سوپەرمارکێت');
  assert.equal(getDepartmentLabel(grocery, 'ar'), 'سوبرماركت');
  assert.equal(getDepartmentLabel(grocery, 'en'), 'Grocery');

  for (const id of DEPARTMENT_IDS) {
    const uri = getDepartmentFallbackSvgDataUri(id);
    assert.ok(uri.startsWith('data:image/svg+xml;utf8,'));
  }
});

test('resolveOrderDepartmentId preserves mixed and valid departments and defaults legacy to grocery', () => {
  assert.equal(resolveOrderDepartmentId(undefined), 'grocery');
  assert.equal(resolveOrderDepartmentId(null), 'grocery');
  assert.equal(resolveOrderDepartmentId(''), 'grocery');
  assert.equal(resolveOrderDepartmentId('mixed'), 'mixed');
  assert.equal(resolveOrderDepartmentId(' MIXED '), 'mixed');
  assert.equal(resolveOrderDepartmentId('clothes'), 'clothes');
  assert.equal(resolveOrderDepartmentId('food-restaurants'), 'food-restaurants');
  assert.equal(resolveOrderDepartmentId('unknown'), 'grocery');
});

test('detectOrderDepartmentFromCart detects single department, legacy grocery, and mixed carts', () => {
  // Empty defaults to grocery
  assert.equal(detectOrderDepartmentFromCart([]), 'grocery');

  // Legacy items without departmentId default to grocery
  assert.equal(
    detectOrderDepartmentFromCart([{ product: {} }, { product: {} }]),
    'grocery'
  );

  // All items from a single non-grocery department -> that department
  assert.equal(
    detectOrderDepartmentFromCart([
      { product: { departmentId: 'clothes' } },
      { product: { departmentId: 'clothes' } },
    ]),
    'clothes'
  );
  assert.equal(
    detectOrderDepartmentFromCart([
      { product: { departmentId: 'food-restaurants' } },
    ]),
    'food-restaurants'
  );

  // Items from 2+ departments -> mixed
  assert.equal(
    detectOrderDepartmentFromCart([
      { product: { departmentId: 'grocery' } },
      { product: { departmentId: 'clothes' } },
    ]),
    'mixed'
  );

  // Legacy item (implicit grocery) + electronics -> mixed
  assert.equal(
    detectOrderDepartmentFromCart([
      { product: {} },
      { product: { departmentId: 'electronics' } },
    ]),
    'mixed'
  );
});

test('buildDepartmentDeliveredMessage matches department meaning across all 7 keys and 3 languages', () => {
  assert.equal(ORDER_DEPARTMENT_IDS.length, 7);
  for (const deptId of ORDER_DEPARTMENT_IDS) {
    assert.ok(DEPT_DELIVERED_TEMPLATES[deptId]);
    for (const lang of ['ku', 'ar', 'en'] as const) {
      const withSav = buildDepartmentDeliveredMessage({
        departmentId: deptId,
        lang,
        orderId: 'SM-777',
        savings: 3500,
      });
      assert.equal(withSav.title, DEPT_DELIVERED_TEMPLATES[deptId][lang].title);
      assert.ok(withSav.body.includes('#SM-777'));
      assert.ok(withSav.body.includes('3,500'));
      assert.ok(withSav.body.includes(DEPT_DELIVERED_TEMPLATES[deptId][lang].closing));
      assert.ok(!withSav.headline.includes('Suppermart'));
      assert.ok(!withSav.headline.includes('snap market'));

      const noSav = buildDepartmentDeliveredMessage({
        departmentId: deptId,
        lang,
        orderId: 'SM-778',
        savings: 0,
      });
      assert.ok(noSav.body.includes('#SM-778'));
      assert.ok(!noSav.body.includes('0 IQD'));
      assert.ok(!noSav.body.includes('0 د.ع'));
      assert.ok(!noSav.body.includes('0 دینار'));
    }
  }

  // Spot check department-specific copy
  const foodKu = buildDepartmentDeliveredMessage({
    departmentId: 'food-restaurants',
    lang: 'ku',
    orderId: 'SM-101',
    savings: 0,
  });
  assert.ok(foodKu.title.includes('🍽️ خواردنەکەت بە گەرمی گەیشت!'));
  assert.ok(foodKu.body.includes('نۆشی گیانتان بێت!'));

  const clothesEn = buildDepartmentDeliveredMessage({
    departmentId: 'clothes',
    lang: 'en',
    orderId: 'SM-102',
    savings: 1500,
  });
  assert.ok(clothesEn.title.includes('👕 Your Clothes Have Arrived!'));
  assert.ok(clothesEn.body.includes('Wear it in style!'));
});
