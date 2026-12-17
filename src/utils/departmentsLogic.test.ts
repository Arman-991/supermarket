import assert from 'node:assert/strict';
import test from 'node:test';
import type { DepartmentId } from '../types/grocery';
import {
  DEFAULT_DEPARTMENTS_META,
  DEPARTMENT_IDS,
  DEPT_DELIVERED_TEMPLATES,
  ORDER_DEPARTMENT_IDS,
  buildDepartmentDeliveredMessage,
  computeDualRingNodePosition,
  computeOrbitNodePosition,
  detectOrderDepartmentFromCart,
  filterByDepartment,
  getDepartmentFallbackSvgDataUri,
  getDepartmentLabel,
  matchesDepartmentHubQuery,
  mergeDepartmentConfigs,
  parseInitialDepartmentFromUrl,
  resolveDepartmentId,
  resolveOrderDepartmentId,
} from './departmentsLogic';

test('DEPARTMENT_IDS lists all 12 dual-ring departments (6 inner + 6 outer) starting at grocery (12 o-clock)', () => {
  assert.deepEqual(DEPARTMENT_IDS, [
    'grocery',
    'pharmacy',
    'flowers-gifts',
    'cosmetics',
    'home',
    'food-restaurants',
    'sweets-nuts',
    'clothes',
    'baby-toys',
    'pet-shop',
    'electronics',
    'mobile-cards',
  ]);
  assert.equal(DEFAULT_DEPARTMENTS_META.length, 12);
  assert.equal(DEFAULT_DEPARTMENTS_META[0].id, 'grocery');
  assert.equal(DEFAULT_DEPARTMENTS_META[0].isPrimary, true);
  assert.equal(
    DEFAULT_DEPARTMENTS_META.filter((d) => d.orbitRing === 'inner').length,
    6
  );
  assert.equal(
    DEFAULT_DEPARTMENTS_META.filter((d) => d.orbitRing === 'outer').length,
    6
  );
  // Water & Gas is merged into Grocery, not a standalone hub department
  assert.equal(
    DEPARTMENT_IDS.includes('water-gas' as DepartmentId),
    false
  );
});

test('resolveDepartmentId defaults missing or unknown values to grocery (zero breaking changes)', () => {
  assert.equal(resolveDepartmentId(undefined), 'grocery');
  assert.equal(resolveDepartmentId(null), 'grocery');
  assert.equal(resolveDepartmentId(''), 'grocery');
  assert.equal(resolveDepartmentId('unknown-dept'), 'grocery');
  assert.equal(resolveDepartmentId('clothes'), 'clothes');
  assert.equal(resolveDepartmentId('pharmacy'), 'pharmacy');
  assert.equal(resolveDepartmentId('  Food-Restaurants '), 'food-restaurants');
});

test('computeOrbitNodePosition & computeDualRingNodePosition place nodes accurately around dual rings', () => {
  const radius = 124;
  const top = computeOrbitNodePosition(0, radius);
  assert.equal(top.angleDeg, -90);
  assert.equal(top.x, 0);
  assert.equal(top.y, -124);

  const bottom = computeOrbitNodePosition(3, radius);
  assert.equal(bottom.angleDeg, 90);
  assert.equal(bottom.x, 0);
  assert.equal(bottom.y, 124);

  const outer3 = computeDualRingNodePosition(0, 152);
  assert.equal(outer3.x, 152);
  assert.equal(outer3.y, 0);
});

test('matchesDepartmentHubQuery matches trilingual names and merged Water & Gas inside Grocery', () => {
  assert.equal(matchesDepartmentHubQuery('grocery', 'water'), true);
  assert.equal(matchesDepartmentHubQuery('grocery', 'غاز'), true);
  assert.equal(matchesDepartmentHubQuery('pharmacy', 'دەرمان'), true);
  assert.equal(matchesDepartmentHubQuery('flowers-gifts', 'flower'), true);
  assert.equal(matchesDepartmentHubQuery('pet-shop', 'electronics'), false);
});

test('mergeDepartmentConfigs applies Firestore overrides, keeps Grocery active, and preserves default Open/Soon states', () => {
  const defaultImages = Object.fromEntries(
    DEPARTMENT_IDS.map((id) => [id, `/img/${id}.jpg`])
  ) as Record<DepartmentId, string>;

  const mergedDefault = mergeDepartmentConfigs(defaultImages, null);
  assert.equal(mergedDefault.length, 12);
  assert.equal(mergedDefault.find((d) => d.id === 'grocery')?.isActive, true);
  assert.equal(mergedDefault.find((d) => d.id === 'clothes')?.isActive, true);
  assert.equal(mergedDefault.find((d) => d.id === 'pharmacy')?.isActive, false);
  assert.equal(mergedDefault[0].imageUrl, '/img/grocery.jpg');

  const mergedRemote = mergeDepartmentConfigs(defaultImages, {
    departments: {
      clothes: { imageUrl: 'https://cdn.example.com/clothes-v2.jpg', isActive: false },
      pharmacy: { isActive: true },
      grocery: { isActive: false },
    },
  });
  const clothes = mergedRemote.find((d) => d.id === 'clothes');
  assert.equal(clothes?.imageUrl, 'https://cdn.example.com/clothes-v2.jpg');
  assert.equal(clothes?.isActive, false);
  const pharmacy = mergedRemote.find((d) => d.id === 'pharmacy');
  assert.equal(pharmacy?.isActive, true);
  // Grocery always remains active regardless of override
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
  assert.equal(parseInitialDepartmentFromUrl('?dept=pharmacy'), 'pharmacy');
  assert.equal(parseInitialDepartmentFromUrl('?dept=food-restaurants'), 'food-restaurants');
  assert.equal(parseInitialDepartmentFromUrl('?view=orders'), 'grocery');
  assert.equal(parseInitialDepartmentFromUrl('?tab=orders&delivered=SM-1001'), 'grocery');
  assert.equal(parseInitialDepartmentFromUrl('?view=categories'), 'grocery');
  assert.equal(parseInitialDepartmentFromUrl('?dept=invalid'), null);
});

test('getDepartmentLabel and fallback SVG URI return localized strings and valid data URIs for all 12 departments', () => {
  const grocery = DEFAULT_DEPARTMENTS_META[0];
  assert.equal(getDepartmentLabel(grocery, 'ku'), 'سووپەرمارکێت');
  assert.equal(getDepartmentLabel(grocery, 'ar'), 'سوبر ماركت');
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
  assert.equal(resolveOrderDepartmentId('pharmacy'), 'pharmacy');
  assert.equal(resolveOrderDepartmentId('food-restaurants'), 'food-restaurants');
  assert.equal(resolveOrderDepartmentId('unknown'), 'grocery');
});

test('detectOrderDepartmentFromCart detects single department, legacy grocery, and mixed carts', () => {
  assert.equal(detectOrderDepartmentFromCart([]), 'grocery');
  assert.equal(
    detectOrderDepartmentFromCart([{ product: {} }, { product: {} }]),
    'grocery'
  );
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
  assert.equal(
    detectOrderDepartmentFromCart([
      { product: { departmentId: 'grocery' } },
      { product: { departmentId: 'clothes' } },
    ]),
    'mixed'
  );
  assert.equal(
    detectOrderDepartmentFromCart([
      { product: {} },
      { product: { departmentId: 'electronics' } },
    ]),
    'mixed'
  );
});

test('buildDepartmentDeliveredMessage matches department meaning across all 13 keys and 3 languages', () => {
  assert.equal(ORDER_DEPARTMENT_IDS.length, 13);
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
});
