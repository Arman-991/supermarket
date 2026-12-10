import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { OrderRecord, Product, ResolvedCartLine } from '../types/grocery';
import {
  DEFAULT_REWARD_RULES,
  calculateUnitPriceLabel,
  computeBuyAgainProducts,
  computeCartTierProgress,
  computeDeliveredSettlement,
  computeOrderRewardsPreview,
  computeRunningLowItems,
  getHonestStockState,
  hasVerifiedReferenceDiscount,
  isSalaryWeekActive,
  selectCappedDealBadgeIds,
  validateProductQualityAdmin,
} from './rewardEngine';

function makeProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: 'p-1',
    categoryId: 'produce',
    subcategoryId: 'veg',
    nameKu: 'تەماتە',
    nameAr: 'طماطم',
    nameEn: 'Tomatoes',
    size: '500g',
    ourPrice: 1250,
    marketPrice: 1750,
    referencePrice: 1750,
    verifiedAt: '2026-03-01',
    imageUrl: 'https://example.com/tomato.webp',
    section: 'deals',
    inStock: true,
    showInDeals: true,
    isActive: true,
    ...overrides,
  };
}

describe('rewardEngine — 3-Tier Goal-Gradient & Spendable Cash Bank', () => {
  it('computes 3-tier progress milestones at 10k / 20k / 35k IQD', () => {
    const t0 = computeCartTierProgress(6000);
    assert.equal(t0.reachedMinOrder, false);
    assert.equal(t0.nextMilestoneKind, 'min_order');
    assert.equal(t0.remainingToNextIqd, 4000);

    const t1 = computeCartTierProgress(15000);
    assert.equal(t1.reachedMinOrder, true);
    assert.equal(t1.unlockedFreeDelivery, false);
    assert.equal(t1.nextMilestoneKind, 'free_delivery');
    assert.equal(t1.remainingToNextIqd, 5000);

    const t2 = computeCartTierProgress(25000);
    assert.equal(t2.unlockedFreeDelivery, true);
    assert.equal(t2.unlockedBonusCashBank, false);
    assert.equal(t2.nextMilestoneKind, 'bonus_cashbank');
    assert.equal(t2.remainingToNextIqd, 10000);

    const t3 = computeCartTierProgress(36000);
    assert.equal(t3.unlockedBonusCashBank, true);
    assert.equal(t3.progressPct, 100);
    assert.equal(t3.nextMilestoneKind, 'max_unlocked');
  });

  it('caps wallet redemption at maxRedeemPercent (20%) and enforces profit guardrail', () => {
    const lowMarginItem = makeProduct({
      id: 'p-oil',
      ourPrice: 20000,
      costPrice: 18500, // gross margin = 1500 IQD -> 25% cap = 375 IQD -> floor to 350 IQD
      cashbackBoostIqd: 500,
    });
    const lines: ResolvedCartLine[] = [
      { product: lowMarginItem, quantity: 1, lineTotal: 20000, lineSavings: 1000 },
    ];

    const preview = computeOrderRewardsPreview({
      lines,
      subtotal: 20000,
      baseDeliveryFee: 2000,
      availableWalletBalance: 10000,
      useWalletBalance: true,
      rules: DEFAULT_REWARD_RULES,
    });

    assert.equal(preview.effectiveDeliveryFee, 0);
    assert.equal(preview.deliveryFeeSaved, 2000);
    assert.equal(preview.maxRedeemableWalletIqd, 4000); // 20% of 20,000
    assert.equal(preview.walletAppliedIqd, 4000);
    assert.equal(preview.codPayableIqd, 16000);
    assert.equal(preview.guardrailApplied, true);
    assert.equal(preview.totalCashbackEarnedIqd, 350);
  });

  it('advances 3-order streak and awards bonus + scratch card on delivery settlement', () => {
    const nowMs = Date.UTC(2026, 4, 10, 12, 0, 0);
    const settlement = computeDeliveredSettlement({
      order: {
        id: 'sm-1003',
        orderNumber: 'SM-1003',
        userId: 'u-1',
        subtotal: 20000,
        totalSavings: 3000,
        cashbackEarned: 1000,
        grossMarginIqd: 5000,
        items: [],
      },
      currentStreak: {
        userId: 'u-1',
        completedOrders: 2,
        targetOrders: 3,
        windowStartMs: nowMs - 2 * 86400000,
        windowEndsAtMs: nowMs + 12 * 86400000,
        rewardUnlockedCount: 0,
        updatedAtMs: nowMs - 86400000,
      },
      nowMs,
      randomSeed: 0.6,
    });

    assert.equal(settlement.creditedCashbackIqd, 1000);
    assert.equal(settlement.streakBonusAwardedIqd, 2000);
    assert.equal(settlement.nextStreak.completedOrders, 0);
    assert.equal(settlement.nextStreak.rewardUnlockedCount, 1);
    assert.equal(settlement.scratchCard.rewardType, 'cashbank');
    assert.equal(settlement.scratchCard.rewardAmountIqd, 1500);
  });
});

describe('rewardEngine — Honest Pricing, Stock, Deal Cap & Quality Guards', () => {
  it('requires verifiedAt to show strikethrough discount and calculates unit price per kg/L', () => {
    const verified = makeProduct({ ourPrice: 1250, referencePrice: 1750, verifiedAt: '2026-03-01', size: '500g' });
    const unverified = makeProduct({ ourPrice: 1250, referencePrice: 1750, verifiedAt: null, marketPriceUpdatedAt: null });

    assert.equal(hasVerifiedReferenceDiscount(verified), true);
    assert.equal(hasVerifiedReferenceDiscount(unverified), false);
    assert.equal(calculateUnitPriceLabel(1250, '500g', 'en'), '2,500 IQD / kg');
    assert.equal(calculateUnitPriceLabel(1500, '500 ml', 'en'), '3,000 IQD / L');
  });

  it('reports honest stock states and caps Deal badges at <= 15%', () => {
    assert.deepEqual(getHonestStockState(makeProduct({ stock: 0 })), { state: 'out', remaining: 0 });
    assert.deepEqual(getHonestStockState(makeProduct({ stock: 3 })), { state: 'low', remaining: 3 });
    assert.deepEqual(getHonestStockState(makeProduct({ stock: 25 })), { state: 'in', remaining: 25 });

    const twentyDeals = Array.from({ length: 20 }, (_, i) =>
      makeProduct({ id: `p-${i}`, ourPrice: 1000 + i * 50, referencePrice: 3000 })
    );
    const capped = selectCappedDealBadgeIds(twentyDeals);
    assert.equal(capped.size, 3); // 15% of 20 = 3
  });

  it('blocks saving products with missing imageUrl or unverified referencePrice and warns on duplicates', () => {
    const existing = [makeProduct({ id: 'p-existing', imageUrl: 'https://cdn.example.com/a.webp' })];
    const invalid = makeProduct({
      id: 'p-new',
      imageUrl: '',
      referencePrice: 2000,
      ourPrice: 1200,
      verifiedAt: null,
      marketPriceUpdatedAt: null,
    });
    const res1 = validateProductQualityAdmin(invalid, existing);
    assert.equal(res1.valid, false);
    assert.equal(res1.blockingErrors.length, 2);

    const dup = makeProduct({ id: 'p-dup', imageUrl: 'https://cdn.example.com/a.webp' });
    const res2 = validateProductQualityAdmin(dup, existing);
    assert.equal(res2.valid, true);
    assert.equal(res2.warnings.length >= 1, true);
  });

  it('detects Buy Again, Running Low (5-7 day cycle), and Salary Week', () => {
    const nowMs = Date.UTC(2026, 4, 28, 10, 0, 0);
    const catalog = [makeProduct({ id: 'p-milk', nameEn: 'Milk' })];
    const orders: OrderRecord[] = [
      {
        id: 'o-1',
        orderNumber: 'SM-1001',
        userId: 'u-1',
        customerName: 'Dara',
        phoneDisplay: '0750 111 2233',
        phoneNormalized: '9647501112233',
        addressText: 'Empire World',
        buildingNotes: '',
        gps: null,
        googleMapsUrl: '',
        items: [
          {
            productId: 'p-milk',
            nameKu: 'شیر',
            nameAr: 'حليب',
            nameEn: 'Milk',
            size: '1 L',
            quantity: 2,
            ourPrice: 1750,
            marketPrice: 2000,
            lineTotal: 3500,
          },
        ],
        subtotal: 3500,
        totalSavings: 500,
        deliveryFee: 2000,
        grandTotal: 5500,
        status: 'Delivered',
        createdAtMs: nowMs - 6 * 86400000,
        updatedAtMs: nowMs - 6 * 86400000,
      },
    ];

    assert.equal(computeBuyAgainProducts(orders, catalog).length, 1);
    const low = computeRunningLowItems(orders, catalog, nowMs);
    assert.equal(low.length, 1);
    assert.equal(low[0].daysSinceLastOrder, 6);
    assert.equal(isSalaryWeekActive(25, new Date(nowMs)), true);
    assert.equal(isSalaryWeekActive(10, new Date(nowMs)), false);
  });
});
