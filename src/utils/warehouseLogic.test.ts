import test from 'node:test';
import assert from 'node:assert/strict';
import type { OrderRecord, Product, WarehouseStaffRecord } from '../types/grocery';
import {
  computePackingDurationSeconds,
  computeWarehouseEmployeeScorecard,
  computeWarehouseStaffPerformanceRows,
  formatElapsedTimer,
  formatPackingDuration,
  normalizeCustomerFiveStageIndex,
  projectOrderForWarehouse,
  resolveProductItemCode,
} from './warehouseLogic';

const sampleProduct: Product = {
  id: 'p-milk-104',
  categoryId: 'dairy',
  subcategoryId: 'milk',
  itemCode: 'SM-104',
  nameKu: 'شیری تازە',
  nameAr: 'حليب طازج',
  nameEn: 'Fresh Whole Milk',
  size: '1 L',
  ourPrice: 2000,
  marketPrice: 2500,
  imageUrl: '/products/milk.jpg',
  section: 'popular',
  isActive: true,
};

const sampleOrder: OrderRecord = {
  id: 'ord-1',
  orderNumber: 'SM-1001',
  userId: 'cust-1',
  customerName: 'Dara Ali',
  phoneDisplay: '0750 111 2233',
  phoneNormalized: '9647501112233',
  addressText: 'Empire World',
  buildingNotes: 'Bldg A',
  gps: null,
  googleMapsUrl: '',
  items: [
    {
      productId: 'p-milk-104',
      nameKu: 'شیری تازە',
      nameAr: 'حليب طازج',
      nameEn: 'Fresh Whole Milk',
      size: '1 L',
      quantity: 3,
      ourPrice: 2000,
      marketPrice: 2500,
      lineTotal: 6000,
    },
  ],
  subtotal: 6000,
  totalSavings: 1500,
  deliveryFee: 2000,
  grandTotal: 8000,
  codTotal: 8000,
  walletUsed: 0,
  status: 'Pending',
  createdAtMs: 1_700_000_000_000,
  updatedAtMs: 1_700_000_000_000,
};

test('projectOrderForWarehouse strips ALL price and currency fields (Zero-Price guarantee)', () => {
  const productsMap = new Map<string, Product>([[sampleProduct.id, sampleProduct]]);
  const view = projectOrderForWarehouse(sampleOrder, productsMap);

  const serialized = JSON.stringify(view);
  assert.equal('subtotal' in view, false);
  assert.equal('grandTotal' in view, false);
  assert.equal('deliveryFee' in view, false);
  assert.equal('totalSavings' in view, false);
  assert.equal('codTotal' in view, false);
  assert.equal('ourPrice' in view.items[0], false);
  assert.equal('marketPrice' in view.items[0], false);
  assert.equal('lineTotal' in view.items[0], false);
  assert.equal(serialized.includes('6000'), false);
  assert.equal(serialized.includes('8000'), false);

  assert.equal(view.items[0].itemCode, 'SM-104');
  assert.equal(view.items[0].imageUrl, '/products/milk.jpg');
  assert.equal(view.items[0].quantity, 3);
  assert.equal(view.totalUnits, 3);
  assert.equal(view.allItemsCollected, false);
});

test('projectOrderForWarehouse marks allItemsCollected when all items checked', () => {
  const productsMap = new Map<string, Product>([[sampleProduct.id, sampleProduct]]);
  const view = projectOrderForWarehouse(
    sampleOrder,
    productsMap,
    new Set(['p-milk-104'])
  );
  assert.equal(view.items[0].collected, true);
  assert.equal(view.collectedCount, 1);
  assert.equal(view.allItemsCollected, true);
});

test('resolveProductItemCode uses explicit SKU or deterministic SM- fallback', () => {
  assert.equal(resolveProductItemCode({ itemCode: 'sku-55' }), 'SKU-55');
  assert.equal(resolveProductItemCode({ sku: 'A-12' }), 'A-12');
  assert.equal(resolveProductItemCode({ productId: 'p-milk-209' }), 'SM-209');
  assert.equal(resolveProductItemCode({ productId: 'apple' }, 3), 'SM-104');
});

test('employee scorecard computes packed today, average speed, and waiting queue', () => {
  const now = Date.now();
  const orders: OrderRecord[] = [
    { ...sampleOrder, id: 'o1', status: 'Pending' },
    { ...sampleOrder, id: 'o2', status: 'New' },
    { ...sampleOrder, id: 'o3', status: 'Packing', packedById: 'staff1' },
    {
      ...sampleOrder,
      id: 'o4',
      status: 'Ready for Pickup',
      packedById: 'staff1',
      packingCompletedAtMs: now - 30_000,
      packingDurationSeconds: 180,
    },
    {
      ...sampleOrder,
      id: 'o5',
      status: 'Delivered',
      packedById: 'staff1',
      packingCompletedAtMs: now - 120_000,
      packingDurationSeconds: 300,
    },
  ];

  const card = computeWarehouseEmployeeScorecard(orders, 'staff1', now);
  assert.equal(card.waitingQueueCount, 2);
  assert.equal(card.packingActiveCount, 1);
  assert.equal(card.ordersPackedToday, 2);
  assert.equal(card.averagePackingSeconds, 240);
  assert.equal(card.averagePackingFormatted, '4m 00s');
  assert.equal(card.fastestPackingSeconds, 180);
});

test('formatElapsedTimer, formatPackingDuration, and computePackingDurationSeconds', () => {
  assert.equal(formatElapsedTimer(1000, 76_000), '00:01:15');
  assert.equal(formatPackingDuration(260), '4m 20s');
  assert.equal(formatPackingDuration(45), '45s');
  assert.equal(formatPackingDuration(null), '--');
  assert.equal(computePackingDurationSeconds(1000, 61_000), 60);
});

test('normalizeCustomerFiveStageIndex maps all 5 live stages accurately', () => {
  assert.equal(normalizeCustomerFiveStageIndex('Pending'), 0);
  assert.equal(normalizeCustomerFiveStageIndex('New'), 0);
  assert.equal(normalizeCustomerFiveStageIndex('Packing'), 1);
  assert.equal(normalizeCustomerFiveStageIndex('Confirmed'), 1);
  assert.equal(normalizeCustomerFiveStageIndex('Ready for Pickup'), 2);
  assert.equal(normalizeCustomerFiveStageIndex('Accepted'), 2);
  assert.equal(normalizeCustomerFiveStageIndex('On the Way'), 3);
  assert.equal(normalizeCustomerFiveStageIndex('Delivered'), 4);
});

test('computeWarehouseStaffPerformanceRows summarizes employee speed for Admin', () => {
  const staff: WarehouseStaffRecord[] = [
    {
      id: 'staff1',
      name: 'Rawa Ahmed',
      username: 'staff1',
      passwordHash: 'abc',
      assignedZone: 'Erbil Warehouse A',
      isActive: true,
    },
  ];
  const now = Date.now();
  const orders: OrderRecord[] = [
    {
      ...sampleOrder,
      id: 'o1',
      status: 'Ready for Pickup',
      packedById: 'staff1',
      packingDurationSeconds: 120,
      packingCompletedAtMs: now - 10_000,
    },
    {
      ...sampleOrder,
      id: 'o2',
      status: 'Delivered',
      packedById: 'staff1',
      packingDurationSeconds: 240,
      packingCompletedAtMs: now - 20_000,
    },
  ];

  const rows = computeWarehouseStaffPerformanceRows(staff, orders, now);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].ordersPacked, 2);
  assert.equal(rows[0].averagePackingMinutes, 3);
  assert.equal(rows[0].fastestOrderSeconds, 120);
});
