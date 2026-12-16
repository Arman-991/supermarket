import assert from 'node:assert/strict';
import test from 'node:test';
import {
  LOCAL_ACTIVE_ORDER_STORAGE_KEYS,
  ORDER_COUNTER_RESET_VALUE,
  RESET_ORDERS_BATCH_CHUNK_SIZE,
  buildDriverCounterResetFields,
  buildWarehouseCounterResetFields,
  chunkItems,
  clearLocalActiveOrderCache,
  countTargetOrdersForReset,
  formatSequentialOrderNumber,
  isCompletedHistoryStatus,
} from './resetOrdersLogic';

test('chunkItems splits large collections into exact 400-doc batches for Firestore writeBatch', () => {
  const ids = Array.from({ length: 950 }, (_, idx) => `order-${idx + 1}`);
  const chunks = chunkItems(ids, RESET_ORDERS_BATCH_CHUNK_SIZE);

  assert.equal(chunks.length, 3);
  assert.equal(chunks[0].length, 400);
  assert.equal(chunks[1].length, 400);
  assert.equal(chunks[2].length, 150);
  assert.equal(chunks[0][0], 'order-1');
  assert.equal(chunks[2][149], 'order-950');
  assert.deepEqual(chunkItems([]), []);
});

test('countTargetOrdersForReset accurately separates completed history from active orders', () => {
  const sample = [
    { status: 'New' as const },
    { status: 'Packing' as const },
    { status: 'On the Way' as const },
    { status: 'Delivered' as const },
    { status: 'Delivered' as const },
    { status: 'Cancelled' as const },
  ];

  const counts = countTargetOrdersForReset(sample);
  assert.equal(counts.totalCount, 6);
  assert.equal(counts.historyOnlyCount, 3);
  assert.equal(counts.activeInProgressCount, 3);

  assert.equal(isCompletedHistoryStatus('Delivered'), true);
  assert.equal(isCompletedHistoryStatus('Cancelled'), true);
  assert.equal(isCompletedHistoryStatus('On the Way'), false);
  assert.equal(isCompletedHistoryStatus('Packing'), false);
});

test('order counter reset value produces #SM-1001 on next customer order', () => {
  assert.equal(ORDER_COUNTER_RESET_VALUE, 1000);
  assert.equal(
    formatSequentialOrderNumber(ORDER_COUNTER_RESET_VALUE + 1),
    'SM-1001'
  );
  assert.equal(formatSequentialOrderNumber(1042), 'SM-1042');
});

test('warehouse & driver reset payloads zero counters without touching account fields', () => {
  const warehouseReset = buildWarehouseCounterResetFields();
  assert.equal(warehouseReset.ordersPacked, 0);
  assert.equal(warehouseReset.ordersPackedCount, 0);
  assert.equal(warehouseReset.totalPackingSeconds, 0);
  assert.equal(warehouseReset.fastestSeconds, null);
  assert.equal(warehouseReset.fastestPackingSeconds, null);
  assert.equal(warehouseReset.activeOrderId, null);
  assert.equal('passwordHash' in warehouseReset, false);
  assert.equal('username' in warehouseReset, false);

  const driverReset = buildDriverCounterResetFields();
  assert.equal(driverReset.ordersDone, 0);
  assert.equal(driverReset.totalDistanceKm, 0);
  assert.equal(driverReset.totalFeesEarned, 0);
  assert.equal('pin' in driverReset, false);
  assert.equal('phone' in driverReset, false);
});

test('clearLocalActiveOrderCache removes active order keys without touching cart or onboarding', () => {
  const store = new Map<string, string>([
    ['suppermart_active_order_id', 'sm-1009_123'],
    ['suppermart_cart_v1', '[{"productId":"p1","quantity":2}]'],
    ['suppermart_onboarding_done', '1'],
  ]);
  const mockStorage: Pick<Storage, 'removeItem'> = {
    removeItem(key: string) {
      store.delete(key);
    },
  };

  clearLocalActiveOrderCache(mockStorage);

  for (const key of LOCAL_ACTIVE_ORDER_STORAGE_KEYS) {
    assert.equal(store.has(key), false);
  }
  assert.equal(store.has('suppermart_cart_v1'), true);
  assert.equal(store.has('suppermart_onboarding_done'), true);
});
