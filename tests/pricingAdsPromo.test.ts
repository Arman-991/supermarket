import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_MEMBERSHIP_TIERS,
  DEFAULT_NORMAL_USER_RULES,
  DEFAULT_PROMO_RULES,
  buildPhysicalTierCardProduct,
  calculateOrderPricing,
  inferTierIdFromCode,
  parsePhysicalCardTierId,
  roundTo250,
} from '../src/utils/pricingEngine';
import {
  chunkProductsWithSponsoredAds,
  resolveSponsoredAdProducts,
  sortProductsByDisplayPriority,
} from '../src/services/adRankingService';
import { formatCodeInputWithDashes } from '../src/services/membershipService';
import {
  computePromoterRateIqd,
  evaluateDeliveredOrderForPromoter,
  isSelfReferralForPromoter,
  normalizePhoneDigits,
  normalizePromoterCode,
  rankPromoterLeaderboard,
} from '../src/services/promoService';
import type {
  CustomerCardMembership,
  Product,
  PromoMonthlyStatRecord,
  PromoterRecord,
  SponsoredBrandAd,
} from '../src/types/grocery';

function makeProduct(overrides: Partial<Product> & { id: string }): Product {
  return {
    id: overrides.id,
    categoryId: overrides.categoryId || 'dairy',
    subcategoryId: overrides.subcategoryId || 'milk',
    nameKu: overrides.nameKu || `Product ${overrides.id}`,
    nameAr: overrides.nameAr || `Product ${overrides.id}`,
    nameEn: overrides.nameEn || `Product ${overrides.id}`,
    size: overrides.size || '1L',
    ourPrice: overrides.ourPrice ?? 2500,
    marketPrice: overrides.marketPrice ?? 3000,
    imageUrl: overrides.imageUrl || '/logo-icon.png',
    section: overrides.section || 'popular',
    isActive: overrides.isActive ?? true,
    departmentId: overrides.departmentId || 'grocery',
    displayPriority: overrides.displayPriority,
    isSponsored: overrides.isSponsored,
    brandName: overrides.brandName,
    brand: overrides.brand,
  };
}

function makeMembership(
  tierId: 'silver' | 'gold' | 'platinum' | 'vip',
  expiresAt: number
): CustomerCardMembership {
  const rule = DEFAULT_MEMBERSHIP_TIERS[tierId];
  return {
    active: true,
    tierId,
    code: `${rule.codePrefix}9999`,
    planName: rule.nameEn,
    discountPercent: rule.discountPercent,
    freeDeliveryMinIqd: rule.freeDeliveryMinIqd,
    freeDelivery: rule.freeDeliveryMinIqd === 0,
    cashBankPercent: rule.cashBankPercent,
    cashbackMultiplier: rule.cashBankPercent,
    priorityLabel: rule.priorityLabelEn,
    activatedAt: expiresAt - 86_400_000,
    expiresAt,
  };
}

// ============================================================================
// 1. 4-TIER MEMBERSHIP vs NORMAL USER BASELINE PRICING ENGINE
// ============================================================================

test('Normal User baseline enforces 30,000 IQD free delivery min, 0% discount, and 1% Cash Bank', () => {
  const under30k = calculateOrderPricing({
    itemsSubtotal: 25000,
    customerMembership: null,
  });

  assert.equal(under30k.isMemberActive, false);
  assert.equal(under30k.activeTierId, null);
  assert.equal(under30k.freeDeliveryMinIqd, DEFAULT_NORMAL_USER_RULES.freeDeliveryMinIqd);
  assert.equal(under30k.discountPercent, 0);
  assert.equal(under30k.memberDiscountIqd, 0);
  assert.equal(under30k.deliveryFeeIqd, 2000);
  assert.equal(under30k.freeDeliveryUnlocked, false);
  assert.equal(under30k.remainingForFreeDeliveryIqd, 5000);
  assert.equal(under30k.cashBankPercent, 1);
  assert.equal(under30k.cashBankEarnedIqd, 250);
  assert.equal(under30k.finalTotalIqd, 27000);

  // Potential savings on a 25,000 IQD cart:
  // VIP: 10% (2,500) + free delivery saved (2,000) = 4,500 IQD instant order savings
  assert.equal(under30k.potentialSavingsByTier.vip.discountIqd, 2500);
  assert.equal(under30k.potentialSavingsByTier.vip.deliverySavedIqd, 2000);
  assert.equal(under30k.potentialSavingsByTier.vip.totalOrderSavingsIqd, 4500);

  const at30k = calculateOrderPricing({
    itemsSubtotal: 30000,
    customerMembership: null,
  });
  assert.equal(at30k.freeDeliveryUnlocked, true);
  assert.equal(at30k.deliveryFeeIqd, 0);
  assert.equal(at30k.remainingForFreeDeliveryIqd, 0);
  assert.equal(at30k.cashBankEarnedIqd, roundTo250(300));
  assert.equal(at30k.finalTotalIqd, 30000);
});

test('Active Silver, Gold, Platinum, and VIP cards apply exact tier rules and 250 IQD rounding', () => {
  const now = 1_750_000_000_000;
  const future = now + 10 * 86_400_000;

  // Silver: 3% discount, 20,000 free delivery min, 2% Cash Bank
  const silver = calculateOrderPricing({
    itemsSubtotal: 20000,
    customerMembership: makeMembership('silver', future),
    nowMs: now,
  });
  assert.equal(silver.isMemberActive, true);
  assert.equal(silver.activeTierId, 'silver');
  assert.equal(silver.memberDiscountIqd, roundTo250(20000 * 0.03)); // 500 IQD (600 -> 500)
  assert.equal(silver.deliveryFeeIqd, 0);
  assert.equal(silver.deliverySavedIqd, 2000);
  assert.equal(silver.cashBankPercent, 2);

  // Gold: 5% discount, 10,000 free delivery min, 3% Cash Bank
  const gold = calculateOrderPricing({
    itemsSubtotal: 15000,
    customerMembership: makeMembership('gold', future),
    nowMs: now,
  });
  assert.equal(gold.activeTierId, 'gold');
  assert.equal(gold.memberDiscountIqd, 750);
  assert.equal(gold.deliveryFeeIqd, 0);
  assert.equal(gold.deliverySavedIqd, 2000);
  assert.equal(gold.cashBankPercent, 3);

  // Platinum: 7% discount, 0 IQD free delivery min, 5% Cash Bank
  const platinum = calculateOrderPricing({
    itemsSubtotal: 8000,
    customerMembership: makeMembership('platinum', future),
    nowMs: now,
  });
  assert.equal(platinum.activeTierId, 'platinum');
  assert.equal(platinum.freeDeliveryMinIqd, 0);
  assert.equal(platinum.deliveryFeeIqd, 0);
  assert.equal(platinum.memberDiscountIqd, roundTo250(8000 * 0.07)); // 500 IQD

  // VIP: 10% discount, 0 IQD free delivery min, 7% Cash Bank
  const vip = calculateOrderPricing({
    itemsSubtotal: 40000,
    customerMembership: makeMembership('vip', future),
    nowMs: now,
  });
  assert.equal(vip.activeTierId, 'vip');
  assert.equal(vip.memberDiscountIqd, 4000);
  assert.equal(vip.deliveryFeeIqd, 0);
  assert.equal(vip.cashBankEarnedIqd, roundTo250(36000 * 0.07)); // 2,500 IQD
  assert.equal(vip.finalTotalIqd, 36000);

  // Expired VIP card falls back cleanly to Normal User baseline
  const expired = calculateOrderPricing({
    itemsSubtotal: 20000,
    customerMembership: makeMembership('vip', now - 1000),
    nowMs: now,
  });
  assert.equal(expired.isMemberActive, false);
  assert.equal(expired.activeTierId, null);
  assert.equal(expired.memberDiscountIqd, 0);
  assert.equal(expired.deliveryFeeIqd, 2000);
});

test('Membership code formatting, tier prefix inference, and physical card product detection work cleanly', () => {
  assert.equal(formatCodeInputWithDashes('smvip9988'), 'SM-VIP-9988');
  assert.equal(formatCodeInputWithDashes('smgld4k2p'), 'SM-GLD-4K2P');
  assert.equal(formatCodeInputWithDashes('smslv1234'), 'SM-SLV-1234');
  assert.equal(formatCodeInputWithDashes('smpltabcd'), 'SM-PLT-ABCD');

  assert.equal(inferTierIdFromCode('SM-SLV-1234'), 'silver');
  assert.equal(inferTierIdFromCode('SM-GLD-4K2P'), 'gold');
  assert.equal(inferTierIdFromCode('SM-PLT-ABCD'), 'platinum');
  assert.equal(inferTierIdFromCode('SM-VIP-9988'), 'vip');

  const goldProd = buildPhysicalTierCardProduct(DEFAULT_MEMBERSHIP_TIERS.gold);
  assert.equal(parsePhysicalCardTierId(goldProd.id), 'gold');
  assert.equal(parsePhysicalCardTierId('suppermart-vip-physical-card'), 'vip');
  assert.equal(parsePhysicalCardTierId('regular-milk-1l'), null);
});

// ============================================================================
// 2. PAID PRODUCT RANKING & IN-FEED SPONSORED BRAND ADS
// ============================================================================

test('sortProductsByDisplayPriority orders strictly by displayPriority DESC, then category order, then stable order', () => {
  const products = [
    makeProduct({ id: 'p1', categoryId: 'snacks', displayPriority: 0 }),
    makeProduct({ id: 'p2', categoryId: 'dairy', displayPriority: 100, isSponsored: true }),
    makeProduct({ id: 'p3', categoryId: 'beverages', displayPriority: 250, isSponsored: true }),
    makeProduct({ id: 'p4', categoryId: 'dairy', displayPriority: 0 }),
    makeProduct({ id: 'p5', categoryId: 'beverages', displayPriority: -10 }),
  ];

  const catMap = new Map<string, number>([
    ['dairy', 1],
    ['beverages', 2],
    ['snacks', 3],
  ]);

  const sorted = sortProductsByDisplayPriority(products, catMap);
  assert.deepEqual(
    sorted.map((p) => p.id),
    ['p3', 'p2', 'p4', 'p1', 'p5']
  );
});

test('chunkProductsWithSponsoredAds interleaves active department-matching ads every 6 or 7 items without dropping products', () => {
  const products = Array.from({ length: 15 }, (_, i) =>
    makeProduct({ id: `prod-${i + 1}`, departmentId: 'grocery' })
  );

  const ads: SponsoredBrandAd[] = [
    {
      id: 'ad-inactive',
      brandName: 'Paused Brand',
      headlineKu: 'Paused',
      headlineAr: 'Paused',
      headlineEn: 'Paused',
      taglineKu: '',
      taglineAr: '',
      taglineEn: '',
      logoUrl: '',
      bannerImageUrl: '',
      linkedProductIds: ['prod-1'],
      departmentId: 'grocery',
      active: false,
      sortOrder: 0,
      clicksCount: 0,
      impressionsCount: 0,
    },
    {
      id: 'ad-pharmacy',
      brandName: 'Pharma Co',
      headlineKu: 'Pharma',
      headlineAr: 'Pharma',
      headlineEn: 'Pharma',
      taglineKu: '',
      taglineAr: '',
      taglineEn: '',
      logoUrl: '',
      bannerImageUrl: '',
      linkedProductIds: [],
      departmentId: 'pharmacy',
      active: true,
      sortOrder: 1,
      clicksCount: 0,
      impressionsCount: 0,
    },
    {
      id: 'ad-almarai',
      brandName: 'Almarai',
      headlineKu: 'Almarai',
      headlineAr: 'Almarai',
      headlineEn: 'Almarai',
      taglineKu: '',
      taglineAr: '',
      taglineEn: '',
      logoUrl: '',
      bannerImageUrl: '',
      linkedProductIds: ['prod-2', 'prod-5'],
      departmentId: 'grocery',
      active: true,
      sortOrder: 2,
      clicksCount: 0,
      impressionsCount: 0,
    },
    {
      id: 'ad-all',
      brandName: 'Erbil Foods',
      headlineKu: 'Erbil Foods',
      headlineAr: 'Erbil Foods',
      headlineEn: 'Erbil Foods',
      taglineKu: '',
      taglineAr: '',
      taglineEn: '',
      logoUrl: '',
      bannerImageUrl: '',
      linkedProductIds: ['prod-9'],
      departmentId: 'all',
      active: true,
      sortOrder: 3,
      clicksCount: 0,
      impressionsCount: 0,
    },
  ];

  // Interval 6 -> chunks of 6, 6, 3 with ads after chunks 0 and 1
  const chunks6 = chunkProductsWithSponsoredAds(products, ads, 6, 'grocery');
  assert.equal(chunks6.length, 3);
  assert.deepEqual(
    chunks6.map((c) => c.products.length),
    [6, 6, 3]
  );
  assert.equal(chunks6[0].adAfter?.id, 'ad-almarai');
  assert.equal(chunks6[1].adAfter?.id, 'ad-all');
  assert.equal(chunks6[2].adAfter, null);

  // Interval 7 -> chunks of 7, 7, 1
  const chunks7 = chunkProductsWithSponsoredAds(products, ads, 7, 'grocery');
  assert.deepEqual(
    chunks7.map((c) => c.products.length),
    [7, 7, 1]
  );

  // resolveSponsoredAdProducts prioritizes explicit linkedProductIds first
  const resolved = resolveSponsoredAdProducts(ads[2], products, 4);
  assert.equal(resolved.length, 4);
  assert.equal(resolved[0].id, 'prod-2');
  assert.equal(resolved[1].id, 'prod-5');
});

// ============================================================================
// 3. TOP PERSON PROMO MONTHLY AFFILIATE ATTRIBUTION & LEADERBOARD
// ============================================================================

test('evaluateDeliveredOrderForPromoter enforces delivered-only, self-referral block, unique buyer once/month, and 30,000 IQD threshold', () => {
  const promoter: PromoterRecord = {
    code: 'ARMAN2026',
    fullName: 'Arman Omar',
    phone: '0750 111 2222',
    phoneNormalized: normalizePhoneDigits('0750 111 2222'),
    customerUid: 'uid-promoter-1',
    rateMode: 'auto_tier',
    customRateIqd: null,
    active: true,
    createdAtMs: Date.now(),
    updatedAtMs: Date.now(),
  };

  const monthMs = Date.UTC(2026, 4, 15, 12, 0, 0); // 2026-05

  // 1. Non-delivered order is ignored
  const pendingRes = evaluateDeliveredOrderForPromoter({
    currentStat: null,
    promoter,
    order: {
      id: 'ord-1',
      status: 'On the Way',
      promoCode: 'arman2026',
      userId: 'uid-buyer-a',
      customerName: 'Sara',
      phoneDisplay: '0750 222 3333',
      phoneNormalized: '9647502223333',
      grandTotal: 45000,
      subtotal: 45000,
      createdAtMs: monthMs,
    },
  });
  assert.equal(pendingRes.changed, false);
  assert.equal(pendingRes.reason, 'not_delivered');

  // 2. Self-referral (same phone or same UID) is blocked
  assert.equal(
    isSelfReferralForPromoter(promoter, { uid: 'other-uid', phone: '9647501112222' }),
    true
  );
  const selfRes = evaluateDeliveredOrderForPromoter({
    currentStat: null,
    promoter,
    order: {
      id: 'ord-self',
      status: 'Delivered',
      promoCode: 'ARMAN2026',
      userId: 'uid-promoter-1',
      customerName: 'Arman',
      phoneDisplay: '0750 111 2222',
      phoneNormalized: '9647501112222',
      grandTotal: 60000,
      subtotal: 60000,
      deliveredAtMs: monthMs,
      createdAtMs: monthMs,
    },
  });
  assert.equal(selfRes.changed, false);
  assert.equal(selfRes.reason, 'self_referral');

  // 3. Buyer A delivers 15,000 IQD (under 30k threshold -> invited but not qualified yet)
  const step1 = evaluateDeliveredOrderForPromoter({
    currentStat: null,
    promoter,
    order: {
      id: 'ord-a1',
      status: 'Delivered',
      promoCode: 'ARMAN2026',
      userId: 'uid-buyer-a',
      customerName: 'Sara',
      phoneDisplay: '0750 222 3333',
      phoneNormalized: '9647502223333',
      grandTotal: 15000,
      subtotal: 15000,
      deliveredAtMs: monthMs,
      createdAtMs: monthMs,
    },
  });
  assert.equal(step1.changed, true);
  assert.equal(step1.nextStat?.totalInvitedBuyers, 1);
  assert.equal(step1.nextStat?.qualifiedBuyerCount, 0);
  assert.equal(step1.nextStat?.calculatedEarningsIqd, 0);

  // 4. Buyer A delivers second order 18,000 IQD (cumulative 33,000 >= 30,000 -> NOW qualified!)
  const step2 = evaluateDeliveredOrderForPromoter({
    currentStat: step1.nextStat,
    promoter,
    order: {
      id: 'ord-a2',
      status: 'Delivered',
      promoCode: 'ARMAN2026',
      userId: 'uid-buyer-a',
      customerName: 'Sara',
      phoneDisplay: '0750 222 3333',
      phoneNormalized: '9647502223333',
      grandTotal: 18000,
      subtotal: 18000,
      deliveredAtMs: monthMs + 1000,
      createdAtMs: monthMs + 1000,
    },
  });
  assert.equal(step2.changed, true);
  assert.equal(step2.nextStat?.totalInvitedBuyers, 1);
  assert.equal(step2.nextStat?.qualifiedBuyerCount, 1);
  assert.equal(step2.nextStat?.effectiveRateIqd, 250);
  assert.equal(step2.nextStat?.calculatedEarningsIqd, 250);

  // 5. Duplicate order ID is rejected cleanly
  const dupRes = evaluateDeliveredOrderForPromoter({
    currentStat: step2.nextStat,
    promoter,
    order: {
      id: 'ord-a2',
      status: 'Delivered',
      promoCode: 'ARMAN2026',
      userId: 'uid-buyer-a',
      customerName: 'Sara',
      phoneDisplay: '0750 222 3333',
      phoneNormalized: '9647502223333',
      grandTotal: 18000,
      subtotal: 18000,
      deliveredAtMs: monthMs + 1000,
      createdAtMs: monthMs + 1000,
    },
  });
  assert.equal(dupRes.changed, false);
  assert.equal(dupRes.reason, 'already_processed');

  // 6. Buyer A places a 3rd huge order (50,000 IQD) -> revenue increases, qualifiedBuyerCount STILL 1 (once per month!)
  const step3 = evaluateDeliveredOrderForPromoter({
    currentStat: step2.nextStat,
    promoter,
    order: {
      id: 'ord-a3',
      status: 'Delivered',
      promoCode: 'ARMAN2026',
      userId: 'uid-buyer-a',
      customerName: 'Sara',
      phoneDisplay: '0750 222 3333',
      phoneNormalized: '9647502223333',
      grandTotal: 50000,
      subtotal: 50000,
      deliveredAtMs: monthMs + 2000,
      createdAtMs: monthMs + 2000,
    },
  });
  assert.equal(step3.changed, true);
  assert.equal(step3.nextStat?.qualifiedBuyerCount, 1);
  assert.equal(step3.nextStat?.totalDeliveredRevenueIqd, 83000);
  assert.equal(step3.nextStat?.calculatedEarningsIqd, 250);
});

test('auto_tier rate upgrades from 250 IQD to 500 IQD at 50+ qualified buyers and leaderboard ranks correctly', () => {
  assert.equal(normalizePromoterCode('  sara 99! '), 'SARA99');

  const pTop: PromoterRecord = {
    code: 'ZANA50',
    fullName: 'Zana Kurd',
    phone: '07503334444',
    phoneNormalized: '9647503334444',
    rateMode: 'auto_tier',
    active: true,
    createdAtMs: 1,
    updatedAtMs: 1,
  };
  const pMid: PromoterRecord = {
    code: 'NARA10',
    fullName: 'Nara Ali',
    phone: '07504445555',
    phoneNormalized: '9647504445555',
    rateMode: 'auto_tier',
    active: true,
    createdAtMs: 1,
    updatedAtMs: 1,
  };
  const pCustom: PromoterRecord = {
    code: 'VIP750',
    fullName: 'Dilan',
    phone: '07505556666',
    phoneNormalized: '9647505556666',
    rateMode: 'custom',
    customRateIqd: 750,
    active: true,
    createdAtMs: 1,
    updatedAtMs: 1,
  };

  assert.equal(computePromoterRateIqd(pTop, 49, DEFAULT_PROMO_RULES), 250);
  assert.equal(computePromoterRateIqd(pTop, 50, DEFAULT_PROMO_RULES), 500);
  assert.equal(computePromoterRateIqd(pCustom, 10, DEFAULT_PROMO_RULES), 750);

  const stats = new Map<string, PromoMonthlyStatRecord>([
    [
      'ZANA50',
      {
        id: 'ZANA50_2026-05',
        code: 'ZANA50',
        monthKey: '2026-05',
        buyers: {},
        processedOrderIds: [],
        totalInvitedBuyers: 62,
        qualifiedBuyerCount: 54,
        totalDeliveredRevenueIqd: 2_400_000,
        effectiveRateIqd: 500,
        calculatedEarningsIqd: 27_000,
        updatedAtMs: 1,
      },
    ],
    [
      'NARA10',
      {
        id: 'NARA10_2026-05',
        code: 'NARA10',
        monthKey: '2026-05',
        buyers: {},
        processedOrderIds: [],
        totalInvitedBuyers: 25,
        qualifiedBuyerCount: 20,
        totalDeliveredRevenueIqd: 820_000,
        effectiveRateIqd: 250,
        calculatedEarningsIqd: 5_000,
        updatedAtMs: 1,
      },
    ],
    [
      'VIP750',
      {
        id: 'VIP750_2026-05',
        code: 'VIP750',
        monthKey: '2026-05',
        buyers: {},
        processedOrderIds: [],
        totalInvitedBuyers: 12,
        qualifiedBuyerCount: 10,
        totalDeliveredRevenueIqd: 450_000,
        effectiveRateIqd: 750,
        calculatedEarningsIqd: 7_500,
        updatedAtMs: 1,
      },
    ],
  ]);

  const ranked = rankPromoterLeaderboard(
    [pMid, pCustom, pTop],
    stats,
    new Map(),
    '2026-05',
    DEFAULT_PROMO_RULES
  );

  assert.deepEqual(
    ranked.map((r) => [r.rank, r.promoter.code, r.effectiveRateIqd, r.calculatedEarningsIqd]),
    [
      [1, 'ZANA50', 500, 27000],
      [2, 'NARA10', 250, 5000],
      [3, 'VIP750', 750, 7500],
    ]
  );
});
