import assert from 'node:assert/strict';
import test from 'node:test';
import type { Product, ResolvedCartLine, UserProfile } from '../src/types/grocery';
import {
  DAY_MS,
  DEFAULT_FLEX_CONFIG,
  buildFlexReferenceCode,
  buildFlexWhatsAppReminder,
  calculateFlexCheckoutSplit,
  computeFlexAdminKpis,
  computeFlexRepaymentOutcome,
  evaluateUserFlexStatus,
  isProductBnplEligible,
  roundUpTo250Iqd,
} from '../src/utils/flexBnpl';

function makeProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: 'p-1',
    categoryId: 'groceries',
    subcategoryId: 'rice',
    nameKu: 'برنج',
    nameAr: 'أرز',
    nameEn: 'Basmati Rice',
    size: '5 kg',
    ourPrice: 10000,
    marketPrice: 12000,
    imageUrl: '',
    section: 'popular',
    isActive: true,
    bnplEligible: true,
    ...overrides,
  };
}

function makeLine(product: Product, quantity = 1): ResolvedCartLine {
  const lineTotal = product.ourPrice * quantity;
  return {
    product,
    quantity,
    lineTotal,
    lineSavings: Math.max(0, (product.marketPrice - product.ourPrice) * quantity),
  };
}

function makeUser(overrides: Partial<UserProfile> = {}): UserProfile {
  return {
    uid: 'userABC12345',
    fullName: 'Dara Karim',
    phoneDisplay: '0750 123 4567',
    phoneNormalized: '9647501234567',
    addressText: 'Empire World, Erbil',
    buildingNotes: 'Apt 12',
    gps: null,
    language: 'ku',
    cart: [],
    isVerified: true,
    whatsappVerified: true,
    completedPaidOrders: 3,
    membershipTier: 'standard',
    walletBalance: 2000,
    flexCreditLimit: 15000,
    flexBalanceOwed: 0,
    flexDueDate: null,
    flexOnTimeRepayments: 0,
    flexLateRepayments: 0,
    flexOverdue: false,
    ...overrides,
  };
}

test('Flex eligibility guardrails enforce verification, 3 orders or Gold/Platinum tier, and overdue Soft Lock', () => {
  const nowMs = Date.parse('2026-06-15T12:00:00.000Z');

  // Unverified user is locked
  const unverified = evaluateUserFlexStatus(
    makeUser({ isVerified: false, whatsappVerified: false, completedPaidOrders: 5 }),
    DEFAULT_FLEX_CONFIG,
    nowMs
  );
  assert.equal(unverified.flexEligible, false);
  assert.equal(unverified.lockReason, 'unverified');

  // Verified with < 3 orders is locked
  const tooFewOrders = evaluateUserFlexStatus(
    makeUser({ completedPaidOrders: 2, totalOrders: 2, membershipTier: 'standard' }),
    DEFAULT_FLEX_CONFIG,
    nowMs
  );
  assert.equal(tooFewOrders.flexEligible, false);
  assert.equal(tooFewOrders.lockReason, 'orders_needed');
  assert.equal(tooFewOrders.ordersRemainingToUnlock, 1);

  // Verified with >= 3 orders unlocks with starter 15,000 IQD limit
  const eligible = evaluateUserFlexStatus(
    makeUser({ completedPaidOrders: 3 }),
    DEFAULT_FLEX_CONFIG,
    nowMs
  );
  assert.equal(eligible.flexEligible, true);
  assert.equal(eligible.flexCreditLimit, 15000);
  assert.equal(eligible.lockReason, 'none');

  // Gold member unlocks immediately even with 0 completed orders
  const goldUser = evaluateUserFlexStatus(
    makeUser({ completedPaidOrders: 0, totalOrders: 0, membershipTier: 'gold' }),
    DEFAULT_FLEX_CONFIG,
    nowMs
  );
  assert.equal(goldUser.flexEligible, true);
  assert.equal(goldUser.isGoldOrPlatinum, true);

  // Past-due unpaid tab triggers automatic Soft Overdue Lock
  const overdueUser = evaluateUserFlexStatus(
    makeUser({
      flexBalanceOwed: 6000,
      flexDueDate: new Date(nowMs - 2 * DAY_MS).toISOString(),
    }),
    DEFAULT_FLEX_CONFIG,
    nowMs
  );
  assert.equal(overdueUser.flexOverdue, true);
  assert.equal(overdueUser.flexEligible, false);
  assert.equal(overdueUser.lockReason, 'overdue');
  assert.equal(overdueUser.daysOverdue, 2);
});

test('250 IQD ceiling rounding and excluded items (100% upfront) calculate exact 70/30 split', () => {
  // 250 IQD ceiling rounding examples
  assert.equal(roundUpTo250Iqd(7000), 7000);
  assert.equal(roundUpTo250Iqd(7001), 7250);
  assert.equal(roundUpTo250Iqd(10500 * 0.7), 7500); // 7350 -> 7500

  const rice = makeProduct({ id: 'rice', ourPrice: 10500, bnplEligible: true });
  const topup = makeProduct({
    id: 'topup',
    categoryId: 'topup-cards',
    ourPrice: 5000,
    bnplEligible: true,
  });
  const smokes = makeProduct({
    id: 'smokes',
    categoryId: 'groceries',
    ourPrice: 3000,
    bnplEligible: false,
  });

  assert.equal(isProductBnplEligible(rice, DEFAULT_FLEX_CONFIG), true);
  assert.equal(isProductBnplEligible(topup, DEFAULT_FLEX_CONFIG), false);
  assert.equal(isProductBnplEligible(smokes, DEFAULT_FLEX_CONFIG), false);

  const userStatus = evaluateUserFlexStatus(makeUser(), DEFAULT_FLEX_CONFIG);
  const split = calculateFlexCheckoutSplit({
    lines: [makeLine(rice, 1), makeLine(topup, 1), makeLine(smokes, 1)],
    deliveryFeeIqd: 2000,
    walletAppliedIqd: 0,
    userStatus,
    config: DEFAULT_FLEX_CONFIG,
    useFlex: true,
    settlePreviousBalance: false,
  });

  // Eligible = 10,500 -> 70% = 7,350 -> ceil to 250 = 7,500 upfront, 3,000 deferred
  // Excluded = 5,000 + 3,000 = 8,000 (100% upfront) + 2,000 delivery = 17,500 collect now
  assert.equal(split.paymentMethod, 'flex_70_30');
  assert.equal(split.eligibleItemsTotalIqd, 10500);
  assert.equal(split.excludedItemsTotalIqd, 8000);
  assert.equal(split.upfront70Iqd, 7500);
  assert.equal(split.deferred30Iqd, 3000);
  assert.equal(split.collectNowIqd, 17500);
  assert.equal(split.upfront70Iqd + split.deferred30Iqd, 10500);
});

test('Credit limit caps deferred 30% and Zero-Trip Settlement frees credit & adds previous debt to collectNow', () => {
  const nowMs = Date.parse('2026-06-15T12:00:00.000Z');
  const userWithDebt = makeUser({
    flexCreditLimit: 15000,
    flexBalanceOwed: 12000, // only 3,000 credit remaining
    flexDueDate: new Date(nowMs + 10 * DAY_MS).toISOString(),
  });
  const status = evaluateUserFlexStatus(userWithDebt, DEFAULT_FLEX_CONFIG, nowMs);
  const bigCart = makeLine(makeProduct({ ourPrice: 30000 }), 1); // raw 30% = 9,000

  // Without settling previous debt: deferred is capped to remaining 3,000 IQD
  const capped = calculateFlexCheckoutSplit({
    lines: [bigCart],
    deliveryFeeIqd: 0,
    walletAppliedIqd: 0,
    userStatus: status,
    config: DEFAULT_FLEX_CONFIG,
    useFlex: true,
    settlePreviousBalance: false,
  });
  assert.equal(capped.wasCreditLimitCapped, true);
  assert.equal(capped.deferred30Iqd, 3000);
  assert.equal(capped.collectNowIqd, 27000);

  // With Zero-Trip Settlement ON: 12,000 previous debt freed -> full 9,000 deferred + 12,000 added to driver cash collection
  const settled = calculateFlexCheckoutSplit({
    lines: [bigCart],
    deliveryFeeIqd: 0,
    walletAppliedIqd: 0,
    userStatus: status,
    config: DEFAULT_FLEX_CONFIG,
    useFlex: true,
    settlePreviousBalance: true,
  });
  assert.equal(settled.wasCreditLimitCapped, false);
  assert.equal(settled.settledPreviousBalanceIqd, 12000);
  assert.equal(settled.settlementBonusPreviewIqd, 1000);
  assert.equal(settled.deferred30Iqd, 9000);
  assert.equal(settled.collectNowIqd, 21000 + 12000);
});

test('On-time repayment awards +1,000 IQD Cash Bank bonus and upgrades limit to 35,000 IQD on 3rd on-time repayment', () => {
  const nowMs = Date.parse('2026-06-15T12:00:00.000Z');

  // 3rd on-time repayment -> triggers +1,000 bonus AND credit limit upgrade 15,000 -> 35,000
  const profileOnTime = makeUser({
    walletBalance: 2500,
    flexCreditLimit: 15000,
    flexBalanceOwed: 6000,
    flexDueDate: new Date(nowMs + 4 * DAY_MS).toISOString(),
    flexOnTimeRepayments: 2,
  });
  const onTimeOutcome = computeFlexRepaymentOutcome({
    profile: profileOnTime,
    repaidAmountIqd: 6000,
    newDeferred30Iqd: 0,
    config: DEFAULT_FLEX_CONFIG,
    nowMs,
  });
  assert.equal(onTimeOutcome.wasOnTime, true);
  assert.equal(onTimeOutcome.bonusEarnedIqd, 1000);
  assert.equal(onTimeOutcome.nextWalletBalanceIqd, 3500);
  assert.equal(onTimeOutcome.nextOnTimeRepayments, 3);
  assert.equal(onTimeOutcome.nextCreditLimitIqd, 35000);
  assert.equal(onTimeOutcome.upgradedLimitNow, true);
  assert.equal(onTimeOutcome.nextBalanceOwedIqd, 0);
  assert.equal(onTimeOutcome.nextDueDate, null);

  // Late repayment -> clears debt & unlocks, but NO bonus and NO upgrade
  const profileLate = makeUser({
    walletBalance: 2500,
    flexCreditLimit: 15000,
    flexBalanceOwed: 6000,
    flexDueDate: new Date(nowMs - 3 * DAY_MS).toISOString(),
    flexOnTimeRepayments: 2,
    flexLateRepayments: 0,
  });
  const lateOutcome = computeFlexRepaymentOutcome({
    profile: profileLate,
    repaidAmountIqd: 6000,
    newDeferred30Iqd: 0,
    config: DEFAULT_FLEX_CONFIG,
    nowMs,
  });
  assert.equal(lateOutcome.wasOnTime, false);
  assert.equal(lateOutcome.bonusEarnedIqd, 0);
  assert.equal(lateOutcome.nextWalletBalanceIqd, 2500);
  assert.equal(lateOutcome.nextOnTimeRepayments, 2);
  assert.equal(lateOutcome.nextLateRepayments, 1);
  assert.equal(lateOutcome.nextCreditLimitIqd, 15000);
  assert.equal(lateOutcome.upgradedLimitNow, false);
});

test('Trilingual WhatsApp reminders and Admin KPIs aggregate active, due-soon, overdue, and on-time rate', () => {
  const nowMs = Date.parse('2026-06-15T12:00:00.000Z');
  const dueSoonUser = makeUser({
    uid: 'u_soon_1',
    flexBalanceOwed: 4500,
    flexDueDate: new Date(nowMs + 3 * DAY_MS).toISOString(),
    flexOnTimeRepayments: 3,
    flexLateRepayments: 0,
  });
  const overdueUser = makeUser({
    uid: 'u_late_2',
    flexBalanceOwed: 7500,
    flexDueDate: new Date(nowMs - 5 * DAY_MS).toISOString(),
    flexOnTimeRepayments: 1,
    flexLateRepayments: 1,
  });
  const cleanUser = makeUser({
    uid: 'u_clean_3',
    flexBalanceOwed: 0,
    flexDueDate: null,
    flexOnTimeRepayments: 0,
    flexLateRepayments: 0,
  });

  const kpis = computeFlexAdminKpis(
    [dueSoonUser, overdueUser, cleanUser],
    DEFAULT_FLEX_CONFIG,
    nowMs
  );
  assert.equal(kpis.totalActiveReceivablesIqd, 12000);
  assert.equal(kpis.activeDebtorsCount, 2);
  assert.equal(kpis.dueWithin5DaysCount, 1);
  assert.equal(kpis.dueWithin5DaysIqd, 4500);
  assert.equal(kpis.overdueCount, 1);
  assert.equal(kpis.overdueIqd, 7500);
  assert.equal(kpis.onTimeRepaymentRatePct, 80); // 4 / (4 + 1)

  for (const lang of ['en', 'ku', 'ar'] as const) {
    const day25 = buildFlexWhatsAppReminder({
      user: dueSoonUser,
      type: 'day25_friendly',
      config: DEFAULT_FLEX_CONFIG,
      lang,
    });
    const day30 = buildFlexWhatsAppReminder({
      user: overdueUser,
      type: 'day30_overdue',
      config: DEFAULT_FLEX_CONFIG,
      lang,
    });
    assert.ok(day25.whatsappUrl.startsWith('https://wa.me/9647501234567?text='));
    assert.ok(day25.message.includes(buildFlexReferenceCode(dueSoonUser.uid)));
    assert.ok(day30.whatsappUrl.startsWith('https://wa.me/9647501234567?text='));
    assert.ok(day30.message.includes(buildFlexReferenceCode(overdueUser.uid)));
  }
});
