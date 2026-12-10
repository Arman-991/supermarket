import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeServerDeliveredSettlement,
  drawServerScratchCard,
  handler,
} from '../netlify/functions/on-order-delivered.mjs';

test('on-order-delivered returns 200 on OPTIONS and 405 on GET', async () => {
  const optRes = await handler({ httpMethod: 'OPTIONS' });
  assert.equal(optRes.statusCode, 200);

  const getRes = await handler({ httpMethod: 'GET' });
  assert.equal(getRes.statusCode, 405);
});

test('on-order-delivered rejects missing orderId or userId with 400', async () => {
  const res = await handler({
    httpMethod: 'POST',
    body: JSON.stringify({ orderId: 'ORD-1' }),
  });
  assert.equal(res.statusCode, 400);
});

test('computeServerDeliveredSettlement enforces idempotency when alreadyCredited is true', () => {
  const res = computeServerDeliveredSettlement({
    orderId: 'ORD-100',
    subtotalIqd: 25000,
    cashbackEarnedIqd: 1000,
    alreadyCredited: true,
    currentStreakCount: 2,
  });
  assert.equal(res.alreadyCredited, true);
  assert.equal(res.totalCreditedIqd, 0);
  assert.equal(res.scratchCard, null);
  assert.equal(res.nextStreakCount, 2);
});

test('computeServerDeliveredSettlement awards streak bonus on 3rd order within 14 days and caps excessive cashback by margin guardrail', () => {
  const now = 1_750_000_000_000;
  const res = computeServerDeliveredSettlement(
    {
      orderId: 'ORD-300',
      orderNumber: 'SM-3000',
      subtotalIqd: 25000,
      deliveryFeeIqd: 0,
      cashbackEarnedIqd: 8000,
      grossMarginIqd: 5000, // 25% of 5,000 = 1,250; minus 2,000 free delivery subsidy -> floor 250
      currentStreakCount: 2,
      streakWindowStartMs: now - 3 * 24 * 60 * 60 * 1000,
      hasPendingReferral: true,
    },
    { nowMs: now, randomFn: () => 0.1 }
  );

  assert.equal(res.alreadyCredited, false);
  assert.equal(res.profitGuardrailApplied, true);
  assert.equal(res.cashbackToCreditIqd, 250);
  assert.equal(res.streakCompleted, true);
  assert.equal(res.streakBonusIqd, 2000);
  assert.equal(res.nextStreakCount, 0);
  assert.equal(res.referralReleaseIqd, 1500);
  assert.ok(res.scratchCard);
  assert.equal(res.scratchCard.type, 'cashback');
  assert.equal(res.scratchCard.amountIqd, 500);
});

test('drawServerScratchCard returns free_delivery on high roll and null below 10,000 IQD', () => {
  assert.equal(
    drawServerScratchCard({ orderId: 'ORD-LOW', subtotalIqd: 8000, randomFn: () => 0.95 }),
    null
  );
  const freeDel = drawServerScratchCard({
    orderId: 'ORD-HI',
    subtotalIqd: 15000,
    randomFn: () => 0.95,
  });
  assert.ok(freeDel);
  assert.equal(freeDel.type, 'free_delivery');
  assert.equal(freeDel.amountIqd, 2000);
});

test('POST handler settles order cleanly when skipPush is true', async () => {
  const res = await handler({
    httpMethod: 'POST',
    body: JSON.stringify({
      orderId: 'ord_99',
      orderNumber: 'SM-9999',
      userId: 'uid_abc',
      subtotalIqd: 36000,
      deliveryFeeIqd: 0,
      cashbackEarnedIqd: 2200,
      grossMarginIqd: 18000,
      skipPush: true,
    }),
  });
  assert.equal(res.statusCode, 200);
  const parsed = JSON.parse(res.body);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.settlement.cashbackToCreditIqd, 2200);
  assert.equal(parsed.settlement.nextStreakCount, 1);
  assert.equal(parsed.push.skipped, true);
});
