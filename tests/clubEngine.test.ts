import assert from 'node:assert/strict';
import test from 'node:test';
import type { Category, Product, ResolvedCartLine, UserProfile } from '../src/types/grocery';
import {
  DEFAULT_CLUB_CONFIG,
  applyFifoWalletDeduction,
  buildExpiringCashBankWhatsAppNudge,
  calculateClubCheckoutBreakdown,
  computeDeliveredClubRewardsOutcome,
  createWalletLedgerEntry,
  evaluateUserClubStatus,
  getActiveWalletSummary,
  isHighMarginProduct,
  isSalaryWeekCampaignActive,
  roundNearest250Iqd,
} from '../src/utils/clubEngine';
import { DAY_MS } from '../src/utils/flexBnpl';

function makeUser(overrides: Partial<UserProfile> = {}): UserProfile {
  return {
    uid: 'user_test_club_1',
    fullName: 'Sara Karim',
    phoneDisplay: '0750 123 4567',
    phoneNormalized: '9647501234567',
    addressText: 'Empire World, Erbil',
    buildingNotes: '',
    gps: null,
    cart: [],
    language: 'en',
    createdAt: new Date('2026-04-01T10:00:00Z').toISOString(),
    updatedAt: new Date('2026-04-01T10:00:00Z').toISOString(),
    ...overrides,
  };
}

function makeProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: 'prod_1',
    categoryId: 'bakery',
    subcategoryId: 'bread',
    section: 'popular',
    nameKu: 'نان',
    nameAr: 'خبز',
    nameEn: 'Fresh Bakery Loaf',
    size: '1 pc',
    ourPrice: 10000,
    marketPrice: 12000,
    inStock: true,
    imageUrl: '',
    isActive: true,
    ...overrides,
  };
}

const SAMPLE_CATEGORIES: Category[] = [
  {
    id: 'bakery',
    nameKu: 'نانەواخانە',
    nameAr: 'مخبوزات',
    nameEn: 'Bakery',
    icon: '🥖',
    subcategories: [],
    sortOrder: 1,
    isActive: true,
    highMargin: true,
  },
  {
    id: 'staples',
    nameKu: 'برنج و ڕۆن',
    nameAr: 'أساسيات',
    nameEn: 'Rice & Oil',
    icon: '🍚',
    subcategories: [],
    sortOrder: 2,
    isActive: true,
    highMargin: false,
  },
];

test('Silver intro 14-day window vs post-14-day free delivery threshold', () => {
  const signupIso = '2026-04-01T10:00:00Z';
  const day5Ms = Date.parse('2026-04-06T10:00:00Z');
  const day20Ms = Date.parse('2026-04-21T10:00:00Z');

  const user = makeUser({ createdAt: signupIso });

  const introStatus = evaluateUserClubStatus(user, DEFAULT_CLUB_CONFIG, day5Ms);
  assert.equal(introStatus.tier, 'silver');
  assert.equal(introStatus.inSilverIntroWindow, true);
  assert.equal(introStatus.freeDeliveryMinOrderIqd, 15000);
  assert.equal(introStatus.cashbackPct, 1);
  assert.equal(introStatus.highMarginDiscountPct, 0);

  const regularStatus = evaluateUserClubStatus(user, DEFAULT_CLUB_CONFIG, day20Ms);
  assert.equal(regularStatus.tier, 'silver');
  assert.equal(regularStatus.inSilverIntroWindow, false);
  assert.equal(regularStatus.freeDeliveryMinOrderIqd, 30000);
});

test('Gold and Platinum tiers grant perks, and Flex overdue pauses free delivery', () => {
  const nowMs = Date.parse('2026-04-26T12:00:00Z');
  const futureExpiry = new Date(nowMs + 25 * DAY_MS).toISOString();

  const goldUser = makeUser({
    membershipTier: 'gold',
    membershipExpiry: futureExpiry,
  });
  const goldStatus = evaluateUserClubStatus(goldUser, DEFAULT_CLUB_CONFIG, nowMs);
  assert.equal(goldStatus.tier, 'gold');
  assert.equal(goldStatus.freeDeliveryMinOrderIqd, 15000);
  assert.equal(goldStatus.cashbackPct, 3);
  assert.equal(goldStatus.highMarginDiscountPct, 5);
  assert.equal(goldStatus.hasPriority30MinPick, true);
  assert.equal(goldStatus.hasVipWholesaleAccess, false);

  const platinumUser = makeUser({
    membershipTier: 'platinum',
    membershipExpiry: futureExpiry,
    platinumMysteryGiftMonth: '2026-03',
  });
  const platStatus = evaluateUserClubStatus(platinumUser, DEFAULT_CLUB_CONFIG, nowMs);
  assert.equal(platStatus.tier, 'platinum');
  assert.equal(platStatus.freeDeliveryMinOrderIqd, 0);
  assert.equal(platStatus.cashbackPct, 5);
  assert.equal(platStatus.highMarginDiscountPct, 8);
  assert.equal(platStatus.hasVipWholesaleAccess, true);
  assert.equal(platStatus.isEligibleForMonthlyMysteryGift, true);

  // Overdue Flex pauses free delivery even for Platinum
  const overduePlat = makeUser({
    membershipTier: 'platinum',
    membershipExpiry: futureExpiry,
    flexBalanceOwed: 12000,
    flexDueDate: new Date(nowMs - 2 * DAY_MS).toISOString(),
  });
  const overdueStatus = evaluateUserClubStatus(overduePlat, DEFAULT_CLUB_CONFIG, nowMs);
  assert.equal(overdueStatus.freeDeliveryPausedByFlexOverdue, true);
});

test('FIFO Cash Bank deduction burns soonest-expiring promo before 180-day cashback and skips expired entries', () => {
  const nowMs = Date.parse('2026-04-26T12:00:00Z');
  const expiredEntry = createWalletLedgerEntry({
    id: 'exp_old',
    amount: 5000,
    source: 'signup',
    description: 'Expired welcome',
    nowMs: nowMs - 40 * DAY_MS,
  });
  const soonPromo = createWalletLedgerEntry({
    id: 'promo_day25',
    amount: 4000,
    source: 'story',
    description: 'Story share bonus',
    nowMs: nowMs - 25 * DAY_MS, // expires in 5 days (Day 25)
  });
  const earnedCashback = createWalletLedgerEntry({
    id: 'cb_180',
    amount: 6000,
    source: 'cashback',
    description: 'Order cashback',
    nowMs: nowMs - 10 * DAY_MS, // expires in 170 days
  });

  const user = makeUser({
    walletEntries: [earnedCashback, expiredEntry, soonPromo],
  });

  const summary = getActiveWalletSummary(user, nowMs);
  assert.equal(summary.availableBalanceIqd, 10000);
  assert.equal(summary.oldestExpiringEntry?.id, 'promo_day25');
  assert.equal(summary.oldestExpiresInDays, 5);
  assert.equal(summary.expiringWithin7DaysIqd, 4000);
  assert.equal(summary.soonest7DayExpiryDays, 5);

  // Deduct 5,500 IQD -> must burn all 4,000 from promo_day25 first, then 1,500 from cb_180
  const fifo = applyFifoWalletDeduction(user.walletEntries!, 5500, nowMs);
  assert.equal(fifo.deductedIqd, 5500);
  assert.equal(fifo.newAvailableBalanceIqd, 4500);
  assert.equal(fifo.burnedBreakdown.length, 2);
  assert.equal(fifo.burnedBreakdown[0].entryId, 'promo_day25');
  assert.equal(fifo.burnedBreakdown[0].deductedIqd, 4000);
  assert.equal(fifo.burnedBreakdown[1].entryId, 'cb_180');
  assert.equal(fifo.burnedBreakdown[1].deductedIqd, 1500);

  // Trilingual Day 23 WhatsApp nudge links
  const kuNudge = buildExpiringCashBankWhatsAppNudge({
    user,
    expiringIqd: summary.expiringWithin7DaysIqd,
    daysLeft: summary.soonest7DayExpiryDays!,
    lang: 'ku',
  });
  assert.ok(kuNudge.whatsappUrl.startsWith('https://wa.me/9647501234567?text='));
  assert.ok(kuNudge.message.includes('4,000 IQD'));
  assert.ok(kuNudge.message.includes('5'));
});

test('Checkout breakdown applies high-margin discount, free delivery, FIFO wallet, COD upgrade, Salary-Week, and 250 IQD rounding', () => {
  const nowMs = Date.parse('2026-04-27T12:00:00Z'); // 27th -> Salary-Week active (25th-5th)
  assert.equal(isSalaryWeekCampaignActive(DEFAULT_CLUB_CONFIG, nowMs), true);
  assert.equal(
    isSalaryWeekCampaignActive(DEFAULT_CLUB_CONFIG, Date.parse('2026-04-15T12:00:00Z')),
    false
  );

  const bakeryProd = makeProduct({ id: 'p_bakery', categoryId: 'bakery', ourPrice: 20000 });
  const riceProd = makeProduct({ id: 'p_rice', categoryId: 'staples', ourPrice: 80000 });
  assert.equal(isHighMarginProduct(bakeryProd, SAMPLE_CATEGORIES), true);
  assert.equal(isHighMarginProduct(riceProd, SAMPLE_CATEGORIES), false);

  const lines: ResolvedCartLine[] = [
    { product: bakeryProd, quantity: 1, lineTotal: 20000, lineSavings: 2000 },
    { product: riceProd, quantity: 1, lineTotal: 80000, lineSavings: 4000 },
  ];

  const goldUser = makeUser({
    membershipTier: 'gold',
    membershipExpiry: new Date(nowMs + 20 * DAY_MS).toISOString(),
    walletEntries: [
      createWalletLedgerEntry({
        id: 'promo_1',
        amount: 5000,
        source: 'signup',
        description: 'Founding 500 Bonus',
        nowMs: nowMs - 24 * DAY_MS,
      }),
    ],
  });

  const breakdown = calculateClubCheckoutBreakdown({
    lines,
    categories: SAMPLE_CATEGORIES,
    subtotalIqd: 100000,
    baseDeliveryFeeIqd: 3000,
    profile: goldUser,
    useWallet: true,
    clubConfig: DEFAULT_CLUB_CONFIG,
    nowMs,
  });

  // High-margin discount = 5% of 20,000 (bakery only, NOT rice) = 1,000 IQD
  assert.equal(breakdown.highMarginSubtotalIqd, 20000);
  assert.equal(breakdown.clubDiscountIqd, 1000);
  // Free delivery unlocked (subtotal >= 15,000) -> 3,000 IQD saved
  assert.equal(breakdown.effectiveDeliveryFeeIqd, 0);
  assert.equal(breakdown.deliveryFeeSavedIqd, 3000);
  // Cash Bank applied = 5,000 IQD
  assert.equal(breakdown.walletAppliedIqd, 5000);
  // Total savings = 3,000 + 1,000 + 5,000 = 9,000 IQD
  assert.equal(breakdown.totalClubSavingsIqd, 9000);
  // Final payable = 100,000 - 1,000 - 5,000 = 94,000 IQD (multiple of 250)
  assert.equal(breakdown.finalPayableRounded250Iqd, 94000);
  assert.equal(breakdown.finalPayableRounded250Iqd % 250, 0);
  assert.equal(breakdown.warehousePriorityPick, true);
  assert.equal(breakdown.salaryWeekBonusEligible, true);

  assert.equal(roundNearest250Iqd(14380), 14500);
  assert.equal(roundNearest250Iqd(14310), 14250);
});

test('Delivered settlement auto-unlocks Gold/Platinum, awards 180d cashback & 30d Salary-Week bonus', () => {
  const nowMs = Date.parse('2026-04-28T12:00:00Z');
  const silverUser = makeUser({
    membershipTier: 'silver',
    monthlySpendIqd: 60000,
    monthlySpendKey: '2026-04',
    cumulativeSpendIqd: 60000,
    walletEntries: [],
  });

  const outcome = computeDeliveredClubRewardsOutcome({
    profile: silverUser,
    order: {
      id: 'ord_salary_1',
      orderNumber: 'SM-9001',
      subtotal: 100000,
      salaryWeekBonusEligible: true,
    },
    clubConfig: DEFAULT_CLUB_CONFIG,
    nowMs,
  });

  // Monthly spend becomes 160,000 (>= 150,000) + Salary-Week eligible -> unlocks Gold
  assert.equal(outcome.nextTier, 'gold');
  assert.equal(outcome.unlockedGoldNow, true);
  assert.equal(outcome.nextMonthlySpendIqd, 160000);
  assert.equal(outcome.nextCumulativeSpendIqd, 160000);
  // Gold cashback = 3% of 100,000 = 3,000 IQD (180d) + Salary-Week bonus = 10,000 IQD (30d)
  assert.equal(outcome.cashbackCreditedIqd, 3000);
  assert.equal(outcome.salaryWeekBonusCreditedIqd, 10000);
  assert.equal(outcome.nextWalletBalanceIqd, 13000);
  assert.equal(outcome.newLedgerEntries.length, 2);

  // Verify expiry TTLs: cashback = 180d, salary_bonus = 30d
  const cbEntry = outcome.newLedgerEntries.find((e) => e.source === 'cashback')!;
  const salEntry = outcome.newLedgerEntries.find((e) => e.source === 'salary_bonus')!;
  assert.equal(Math.round((Date.parse(cbEntry.expiresAt) - nowMs) / DAY_MS), 180);
  assert.equal(Math.round((Date.parse(salEntry.expiresAt) - nowMs) / DAY_MS), 30);

  // Cumulative spend >= 600,000 unlocks Platinum
  const nearPlatUser = makeUser({
    membershipTier: 'gold',
    cumulativeSpendIqd: 550000,
    monthlySpendIqd: 50000,
    monthlySpendKey: '2026-04',
  });
  const platOutcome = computeDeliveredClubRewardsOutcome({
    profile: nearPlatUser,
    order: {
      id: 'ord_plat_1',
      orderNumber: 'SM-9002',
      subtotal: 60000,
    },
    clubConfig: DEFAULT_CLUB_CONFIG,
    nowMs,
  });
  assert.equal(platOutcome.nextTier, 'platinum');
  assert.equal(platOutcome.unlockedPlatinumNow, true);
  assert.equal(platOutcome.cashbackCreditedIqd, 3000); // 5% of 60,000
});
