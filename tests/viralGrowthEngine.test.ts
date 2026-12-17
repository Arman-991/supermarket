import test from 'node:test';
import assert from 'node:assert/strict';
import type {
  OrderRecord,
  Product,
  PromoCodeRecord,
  ReferralCodeLookup,
  ResolvedCartLine,
} from '../src/types/grocery';
import {
  DAILY_250_DEAL_PRICE_IQD,
  DAILY_250_MIN_NON_DEAL_IQD,
  REFERRAL_DISCOUNT_IQD,
  REFERRAL_MIN_ORDER_IQD,
  buildReferralInviteWhatsAppUrl,
  buildStoryApprovedWhatsAppUrl,
  buildStoryClaimWhatsAppUrl,
  computePromoCodeAnalytics,
  evaluateCheckoutPromoOrReferral,
  evaluateDaily250DealsCart,
  generatePersonalReferralCode,
  hashPhoneForReferralGuard,
  needsPersonalReferralUpgrade,
} from '../src/utils/viralGrowthEngine';

function makeProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: overrides.id ?? 'p-1',
    categoryId: 'produce',
    subcategoryId: 'veg',
    nameKu: 'تەماتە',
    nameAr: 'طماطم',
    nameEn: 'Tomatoes',
    size: '1 kg',
    ourPrice: overrides.ourPrice ?? 5000,
    marketPrice: overrides.marketPrice ?? 6000,
    imageUrl: '/img.jpg',
    section: 'popular',
    isActive: true,
    ...overrides,
  };
}

function makeCartLine(product: Product, quantity = 1): ResolvedCartLine {
  const unitPrice = product.ourPrice;
  const unitMarket = product.marketPrice;
  return {
    product,
    quantity,
    lineTotal: unitPrice * quantity,
    lineSavings: Math.max(0, (unitMarket - unitPrice) * quantity),
  };
}

function makeOrder(overrides: Partial<OrderRecord> = {}): OrderRecord {
  return {
    id: overrides.id ?? 'ord-1',
    orderNumber: overrides.orderNumber ?? 'SM-1001',
    userId: overrides.userId ?? 'u-1',
    customerName: overrides.customerName ?? 'Sara Ahmad',
    phoneDisplay: '0750 111 2222',
    phoneNormalized: overrides.phoneNormalized ?? '9647501112222',
    addressText: 'Empire World, Erbil',
    buildingNotes: '',
    gps: null,
    googleMapsUrl: '',
    status: overrides.status ?? 'Delivered',
    items: [],
    subtotal: overrides.subtotal ?? 25000,
    totalSavings: 4000,
    deliveryFee: 0,
    grandTotal: overrides.grandTotal ?? 22000,
    createdAtMs: overrides.createdAtMs ?? 1700000000000,
    updatedAtMs: overrides.updatedAtMs ?? overrides.createdAtMs ?? 1700000000000,
    promoCode: overrides.promoCode ?? null,
    promoCodeType: overrides.promoCodeType ?? null,
    promoDiscountIqd: overrides.promoDiscountIqd ?? 0,
  };
}

test('generatePersonalReferralCode produces clean transliterated codes with deterministic salts', () => {
  const latin = generatePersonalReferralCode('Arman Omar', 'uid-arman-1', 0);
  assert.match(latin, /^ARMAN\d{2,3}$/);

  const kurdish = generatePersonalReferralCode('سارا محەمەد', 'uid-sara-1', 0);
  assert.match(kurdish, /^SARA\d{2,3}$/);

  const salted = generatePersonalReferralCode('Arman Omar', 'uid-arman-1', 1);
  assert.notEqual(latin, salted);

  assert.equal(needsPersonalReferralUpgrade('BF-12345'), true);
  assert.equal(needsPersonalReferralUpgrade('ARMAN34'), false);
});

test('evaluateCheckoutPromoOrReferral validates personal referrals and enforces anti-fraud rules', () => {
  const referrerPhone = '9647501234567';
  const lookup: ReferralCodeLookup = {
    code: 'ARMAN34',
    uid: 'uid-arman',
    firstName: 'Arman',
    phoneHash: hashPhoneForReferralGuard(referrerPhone),
  };

  // Valid first order >= 20,000 IQD
  const validRes = evaluateCheckoutPromoOrReferral({
    rawCode: 'arman34',
    eligibleSubtotalIqd: REFERRAL_MIN_ORDER_IQD,
    currentUid: 'uid-friend',
    currentPhoneNormalized: '9647509998888',
    isFirstOrder: true,
    referralLookup: lookup,
    campaignPromo: null,
  });
  assert.equal(validRes.valid, true);
  assert.equal(validRes.type, 'referral');
  assert.equal(validRes.discountIqd, REFERRAL_DISCOUNT_IQD);
  assert.equal(validRes.referrerUid, 'uid-arman');
  assert.equal(validRes.referrerFirstName, 'Arman');

  // Self-referral blocked
  const selfRes = evaluateCheckoutPromoOrReferral({
    rawCode: 'ARMAN34',
    eligibleSubtotalIqd: 25000,
    currentUid: 'uid-arman',
    currentPhoneNormalized: '9647509998888',
    isFirstOrder: true,
    referralLookup: lookup,
    campaignPromo: null,
  });
  assert.equal(selfRes.valid, false);
  assert.equal(selfRes.reason, 'self_referral');

  // Matching phone number blocked
  const phoneRes = evaluateCheckoutPromoOrReferral({
    rawCode: 'ARMAN34',
    eligibleSubtotalIqd: 25000,
    currentUid: 'uid-alt-account',
    currentPhoneNormalized: referrerPhone,
    isFirstOrder: true,
    referralLookup: lookup,
    campaignPromo: null,
  });
  assert.equal(phoneRes.valid, false);
  assert.equal(phoneRes.reason, 'phone_match');

  // Repeat user blocked
  const repeatRes = evaluateCheckoutPromoOrReferral({
    rawCode: 'ARMAN34',
    eligibleSubtotalIqd: 25000,
    currentUid: 'uid-friend',
    currentPhoneNormalized: '9647509998888',
    isFirstOrder: false,
    referralLookup: lookup,
    campaignPromo: null,
  });
  assert.equal(repeatRes.valid, false);
  assert.equal(repeatRes.reason, 'not_first_order');

  // Below 20,000 IQD blocked
  const minRes = evaluateCheckoutPromoOrReferral({
    rawCode: 'ARMAN34',
    eligibleSubtotalIqd: 19750,
    currentUid: 'uid-friend',
    currentPhoneNormalized: '9647509998888',
    isFirstOrder: true,
    referralLookup: lookup,
    campaignPromo: null,
  });
  assert.equal(minRes.valid, false);
  assert.equal(minRes.reason, 'below_min_order');
});

test('evaluateCheckoutPromoOrReferral validates fixed, percent, expiry, active, and usage limits for campaign codes', () => {
  const fixedPromo: PromoCodeRecord = {
    id: 'ERBILFOOD',
    code: 'ERBILFOOD',
    ownerName: 'Erbil Food Guide',
    discountType: 'fixed_iqd',
    discountValue: 3000,
    minOrderIqd: 20000,
    firstOrderOnly: true,
    expiryDate: '2027-01-31',
    maxUses: 100,
    active: true,
    usesCount: 10,
  };

  const okFixed = evaluateCheckoutPromoOrReferral({
    rawCode: 'erbilfood',
    eligibleSubtotalIqd: 25000,
    currentUid: 'u-1',
    isFirstOrder: true,
    referralLookup: null,
    campaignPromo: fixedPromo,
    nowMs: new Date('2026-12-20T12:00:00Z').getTime(),
  });
  assert.equal(okFixed.valid, true);
  assert.equal(okFixed.type, 'campaign');
  assert.equal(okFixed.discountIqd, 3000);

  // Percent code rounded to nearest 250 IQD
  const pctPromo: PromoCodeRecord = {
    ...fixedPromo,
    id: 'ZANA10',
    code: 'ZANA10',
    discountType: 'percent',
    discountValue: 10,
    firstOrderOnly: false,
    minOrderIqd: 10000,
  };
  const okPct = evaluateCheckoutPromoOrReferral({
    rawCode: 'ZANA10',
    eligibleSubtotalIqd: 24000,
    currentUid: 'u-1',
    isFirstOrder: false,
    referralLookup: null,
    campaignPromo: pctPromo,
    nowMs: new Date('2026-12-20T12:00:00Z').getTime(),
  });
  assert.equal(okPct.valid, true);
  assert.equal(okPct.discountIqd, 2500); // 2,400 rounded to nearest 250 = 2,500

  // Inactive
  const inactiveRes = evaluateCheckoutPromoOrReferral({
    rawCode: 'ERBILFOOD',
    eligibleSubtotalIqd: 25000,
    currentUid: 'u-1',
    isFirstOrder: true,
    referralLookup: null,
    campaignPromo: { ...fixedPromo, active: false },
  });
  assert.equal(inactiveRes.valid, false);
  assert.equal(inactiveRes.reason, 'inactive');

  // Expired
  const expiredRes = evaluateCheckoutPromoOrReferral({
    rawCode: 'ERBILFOOD',
    eligibleSubtotalIqd: 25000,
    currentUid: 'u-1',
    isFirstOrder: true,
    referralLookup: null,
    campaignPromo: { ...fixedPromo, expiryDate: '2026-01-01' },
    nowMs: new Date('2026-12-20T12:00:00Z').getTime(),
  });
  assert.equal(expiredRes.valid, false);
  assert.equal(expiredRes.reason, 'expired');

  // Max uses reached
  const maxUsesRes = evaluateCheckoutPromoOrReferral({
    rawCode: 'ERBILFOOD',
    eligibleSubtotalIqd: 25000,
    currentUid: 'u-1',
    isFirstOrder: true,
    referralLookup: null,
    campaignPromo: { ...fixedPromo, maxUses: 10, usesCount: 10 },
    nowMs: new Date('2026-12-20T12:00:00Z').getTime(),
  });
  assert.equal(maxUsesRes.valid, false);
  assert.equal(maxUsesRes.reason, 'max_uses_reached');
});

test('evaluateDaily250DealsCart enforces 15,000 IQD non-deal unlock and 1-item deal cap', () => {
  const rice = makeProduct({ id: 'rice', ourPrice: 10000, marketPrice: 12000 });
  const oil = makeProduct({ id: 'oil', ourPrice: 6000, marketPrice: 7000 });
  const bread250 = makeProduct({
    id: 'bread-250',
    ourPrice: DAILY_250_DEAL_PRICE_IQD,
    marketPrice: 2000,
    isDaily250Deal: true,
  });

  // Below 15,000 IQD non-deal subtotal with deal in cart -> locked violation
  const locked = evaluateDaily250DealsCart([
    makeCartLine(rice, 1),
    makeCartLine(bread250, 1),
  ]);
  assert.equal(locked.isUnlocked, false);
  assert.equal(locked.nonDealSubtotalIqd, 10000);
  assert.equal(locked.remainingToUnlockIqd, DAILY_250_MIN_NON_DEAL_IQD - 10000);
  assert.equal(locked.hasLockedDealViolation, true);
  assert.equal(locked.hasMultipleDealsViolation, false);

  // At 16,000 IQD non-deal subtotal with 1 deal -> unlocked and valid
  const unlocked = evaluateDaily250DealsCart([
    makeCartLine(rice, 1),
    makeCartLine(oil, 1),
    makeCartLine(bread250, 1),
  ]);
  assert.equal(unlocked.isUnlocked, true);
  assert.equal(unlocked.hasLockedDealViolation, false);
  assert.equal(unlocked.hasMultipleDealsViolation, false);
  assert.equal(unlocked.progressPct, 100);

  // Quantity 2 on a 250 IQD deal -> multiple deals violation
  const multi = evaluateDaily250DealsCart([
    makeCartLine(rice, 2),
    makeCartLine(bread250, 2),
  ]);
  assert.equal(multi.hasMultipleDealsViolation, true);
});

test('computePromoCodeAnalytics aggregates delivered revenue, unique new customers, and sorts descending', () => {
  const promos: PromoCodeRecord[] = [
    {
      id: 'LOWCODE',
      code: 'LOWCODE',
      ownerName: 'Small Creator',
      discountType: 'fixed_iqd',
      discountValue: 2000,
      minOrderIqd: 15000,
      firstOrderOnly: false,
      active: true,
    },
    {
      id: 'TOPCODE',
      code: 'TOPCODE',
      ownerName: 'Top Influencer',
      discountType: 'fixed_iqd',
      discountValue: 3000,
      minOrderIqd: 20000,
      firstOrderOnly: true,
      active: true,
    },
  ];

  const orders: OrderRecord[] = [
    makeOrder({
      id: 'o-1',
      phoneNormalized: '9647501111111',
      status: 'Delivered',
      grandTotal: 30000,
      promoCode: 'TOPCODE',
      promoDiscountIqd: 3000,
      createdAtMs: 1000,
    }),
    makeOrder({
      id: 'o-2',
      phoneNormalized: '9647502222222',
      status: 'Delivered',
      grandTotal: 25000,
      promoCode: 'TOPCODE',
      promoDiscountIqd: 3000,
      createdAtMs: 2000,
    }),
    makeOrder({
      id: 'o-3',
      phoneNormalized: '9647503333333',
      status: 'Fake',
      grandTotal: 40000,
      promoCode: 'TOPCODE',
      promoDiscountIqd: 3000,
      createdAtMs: 3000,
    }),
    makeOrder({
      id: 'o-4',
      phoneNormalized: '9647501111111', // repeat customer (first order was o-1)
      status: 'Delivered',
      grandTotal: 18000,
      promoCode: 'LOWCODE',
      promoDiscountIqd: 2000,
      createdAtMs: 4000,
    }),
  ];

  const rows = computePromoCodeAnalytics(promos, orders);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].promo.code, 'TOPCODE');
  assert.equal(rows[0].totalUses, 3);
  assert.equal(rows[0].deliveredPaidOrders, 2);
  assert.equal(rows[0].cancelledFailedCod, 1);
  assert.equal(rows[0].uniqueNewCustomers, 2);
  assert.equal(rows[0].deliveredRevenueIqd, 55000);

  assert.equal(rows[1].promo.code, 'LOWCODE');
  assert.equal(rows[1].uniqueNewCustomers, 0);
  assert.equal(rows[1].deliveredRevenueIqd, 18000);
});

test('WhatsApp URL builders generate valid wa.me links across languages', () => {
  const inviteUrl = buildReferralInviteWhatsAppUrl({
    code: 'ARMAN34',
    firstName: 'Arman',
    origin: 'https://suppermart.app',
    lang: 'en',
  });
  assert.ok(inviteUrl.startsWith('https://wa.me/?text='));
  assert.ok(decodeURIComponent(inviteUrl).includes('?ref=ARMAN34'));

  const claimUrl = buildStoryClaimWhatsAppUrl({
    orderNumber: 'SM-1042',
    customerName: 'Sara',
    phoneDisplay: '0750 123 4567',
    storeWhatsappPhone: '9647509990000',
    lang: 'ku',
  });
  assert.ok(claimUrl.startsWith('https://wa.me/9647509990000?text='));
  assert.ok(decodeURIComponent(claimUrl).includes('SM-1042'));

  const approvedUrl = buildStoryApprovedWhatsAppUrl({
    phoneNormalized: '9647501234567',
    customerName: 'Sara',
    orderNumber: 'SM-1042',
    bonusIqd: 2000,
    lang: 'ar',
  });
  assert.ok(approvedUrl.startsWith('https://wa.me/9647501234567?text='));
  assert.ok(decodeURIComponent(approvedUrl).includes('2,000'));
});
