import type {
  CashBankEntrySource,
  Category,
  ClubSettingsConfig,
  FlexSettingsConfig,
  Language,
  MembershipTier,
  OrderRecord,
  Product,
  ResolvedCartLine,
  UserProfile,
  WalletLedgerEntry,
} from '../types/grocery';
import {
  DAY_MS,
  DEFAULT_FLEX_CONFIG,
  evaluateUserFlexStatus,
} from './flexBnpl';

export const CLUB_UPGRADE_SESSION_KEY = 'suppermart_club_pending_upgrade_v1';

export const DEFAULT_CLUB_CONFIG: ClubSettingsConfig = {
  enabled: true,
  silverFreeDeliveryDays: 14,
  silverIntroMinOrderIqd: 15000,
  silverRegularMinOrderIqd: 30000,
  silverCashbackPct: 1,
  goldPriceIqd: 7500,
  goldDurationDays: 30,
  goldAutoUnlockMonthlySpendIqd: 150000,
  goldMinOrderIqd: 15000,
  goldCashbackPct: 3,
  goldHighMarginDiscountPct: 5,
  platinumPriceIqd: 50000,
  platinumDurationDays: 365,
  platinumAutoUnlockCumulativeSpendIqd: 600000,
  platinumMinOrderIqd: 0,
  platinumCashbackPct: 5,
  platinumHighMarginDiscountPct: 8,
  highMarginCategoryKeys: ['bakery', 'coffee', 'beauty', 'snacks', 'household'],
  promoCreditExpiryDays: 30,
  cashbackCreditExpiryDays: 180,
  conciergeWhatsAppPhone: '9647507442404',
  founding500Enabled: true,
  founding500TotalSpots: 500,
  founding500ClaimedCount: 112,
  founding500BonusIqd: 5000,
  founding500GoldDays: 30,
  salaryWeekEnabled: true,
  salaryWeekStartDay: 25,
  salaryWeekEndDay: 5,
  salaryWeekMinOrderIqd: 100000,
  salaryWeekBonusIqd: 10000,
  salaryWeekGoldDays: 30,
};

export function normalizeClubConfig(
  raw?: Partial<ClubSettingsConfig> | null
): ClubSettingsConfig {
  const num = (
    val: unknown,
    fallback: number,
    min: number,
    max: number
  ): number => {
    if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
    return Math.max(min, Math.min(max, Math.round(val)));
  };

  const highMarginCategoryKeys = Array.isArray(raw?.highMarginCategoryKeys)
    ? Array.from(
        new Set(
          raw.highMarginCategoryKeys
            .filter((k): k is string => typeof k === 'string' && k.trim().length > 0)
            .map((k) => k.trim().toLowerCase().slice(0, 48))
        )
      ).slice(0, 30)
    : DEFAULT_CLUB_CONFIG.highMarginCategoryKeys;

  const foundingTotal = num(
    raw?.founding500TotalSpots,
    DEFAULT_CLUB_CONFIG.founding500TotalSpots,
    10,
    5000
  );
  const foundingClaimed = num(
    raw?.founding500ClaimedCount,
    DEFAULT_CLUB_CONFIG.founding500ClaimedCount,
    0,
    foundingTotal
  );

  return {
    enabled: raw?.enabled !== false,
    silverFreeDeliveryDays: num(raw?.silverFreeDeliveryDays, 14, 0, 90),
    silverIntroMinOrderIqd: num(raw?.silverIntroMinOrderIqd, 15000, 0, 100000),
    silverRegularMinOrderIqd: num(raw?.silverRegularMinOrderIqd, 30000, 0, 200000),
    silverCashbackPct: num(raw?.silverCashbackPct, 1, 0, 15),
    goldPriceIqd: num(raw?.goldPriceIqd, 7500, 1000, 100000),
    goldDurationDays: num(raw?.goldDurationDays, 30, 7, 365),
    goldAutoUnlockMonthlySpendIqd: num(
      raw?.goldAutoUnlockMonthlySpendIqd,
      150000,
      20000,
      2000000
    ),
    goldMinOrderIqd: num(raw?.goldMinOrderIqd, 15000, 0, 100000),
    goldCashbackPct: num(raw?.goldCashbackPct, 3, 0, 15),
    goldHighMarginDiscountPct: num(raw?.goldHighMarginDiscountPct, 5, 0, 25),
    platinumPriceIqd: num(raw?.platinumPriceIqd, 50000, 5000, 500000),
    platinumDurationDays: num(raw?.platinumDurationDays, 365, 30, 730),
    platinumAutoUnlockCumulativeSpendIqd: num(
      raw?.platinumAutoUnlockCumulativeSpendIqd,
      600000,
      100000,
      10000000
    ),
    platinumMinOrderIqd: num(raw?.platinumMinOrderIqd, 0, 0, 50000),
    platinumCashbackPct: num(raw?.platinumCashbackPct, 5, 0, 20),
    platinumHighMarginDiscountPct: num(raw?.platinumHighMarginDiscountPct, 8, 0, 30),
    highMarginCategoryKeys:
      highMarginCategoryKeys.length > 0
        ? highMarginCategoryKeys
        : DEFAULT_CLUB_CONFIG.highMarginCategoryKeys,
    promoCreditExpiryDays: num(raw?.promoCreditExpiryDays, 30, 7, 180),
    cashbackCreditExpiryDays: num(raw?.cashbackCreditExpiryDays, 180, 30, 730),
    conciergeWhatsAppPhone:
      typeof raw?.conciergeWhatsAppPhone === 'string' &&
      raw.conciergeWhatsAppPhone.trim()
        ? raw.conciergeWhatsAppPhone.replace(/[^\d]/g, '').slice(0, 16) ||
          DEFAULT_CLUB_CONFIG.conciergeWhatsAppPhone
        : DEFAULT_CLUB_CONFIG.conciergeWhatsAppPhone,
    founding500Enabled: raw?.founding500Enabled !== false,
    founding500TotalSpots: foundingTotal,
    founding500ClaimedCount: foundingClaimed,
    founding500BonusIqd: num(raw?.founding500BonusIqd, 5000, 0, 50000),
    founding500GoldDays: num(raw?.founding500GoldDays, 30, 7, 365),
    salaryWeekEnabled: raw?.salaryWeekEnabled !== false,
    salaryWeekStartDay: num(raw?.salaryWeekStartDay, 25, 1, 31),
    salaryWeekEndDay: num(raw?.salaryWeekEndDay, 5, 1, 31),
    salaryWeekMinOrderIqd: num(raw?.salaryWeekMinOrderIqd, 100000, 10000, 1000000),
    salaryWeekBonusIqd: num(raw?.salaryWeekBonusIqd, 10000, 0, 100000),
    salaryWeekGoldDays: num(raw?.salaryWeekGoldDays, 30, 7, 365),
    updatedAtMs: typeof raw?.updatedAtMs === 'number' ? raw.updatedAtMs : undefined,
  };
}

export function normalizeMembershipTier(raw?: string | null): MembershipTier {
  if (raw === 'platinum') return 'platinum';
  if (raw === 'gold') return 'gold';
  return 'silver';
}

export function getMonthKey(nowMs: number = Date.now()): string {
  const d = new Date(nowMs);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function roundNearest250Iqd(amount: number): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  return Math.round(amount / 250) * 250;
}

export function buildClubMemberId(uid?: string | null): string {
  const raw = (uid || '0000').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  if (!raw) return 'SM-0001';
  let hash = 0;
  for (let i = 0; i < raw.length; i++) {
    hash = (hash * 31 + raw.charCodeAt(i)) % 9000;
  }
  const num = String(1000 + Math.abs(hash)).slice(0, 4);
  return `SM-${num}`;
}

function parseTimestampMs(val: string | number | null | undefined): number | null {
  if (typeof val === 'number' && Number.isFinite(val) && val > 0) return val;
  if (typeof val === 'string' && val.trim()) {
    const parsed = Date.parse(val);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return null;
}

export interface EvaluatedUserClubStatus {
  tier: MembershipTier;
  memberId: string;
  isFoundingMember: boolean;
  membershipExpiryIso: string | null;
  daysRemaining: number | null;
  inSilverIntroWindow: boolean;
  silverIntroDaysRemaining: number;
  freeDeliveryPausedByFlexOverdue: boolean;
  freeDeliveryMinOrderIqd: number;
  cashbackPct: number;
  highMarginDiscountPct: number;
  hasVipWholesaleAccess: boolean;
  hasPriority30MinPick: boolean;
  isEligibleForMonthlyMysteryGift: boolean;
  monthlySpendIqd: number;
  cumulativeSpendIqd: number;
  remainingForFreeGoldIqd: number;
  goldProgressPct: number;
  remainingForFreePlatinumIqd: number;
  platinumProgressPct: number;
}

export function evaluateUserClubStatus(
  profile: UserProfile | null | undefined,
  config: ClubSettingsConfig = DEFAULT_CLUB_CONFIG,
  nowMs: number = Date.now(),
  flexConfig: FlexSettingsConfig = DEFAULT_FLEX_CONFIG
): EvaluatedUserClubStatus {
  const monthKey = getMonthKey(nowMs);
  const storedTier = normalizeMembershipTier(profile?.membershipTier);
  const expiryMs = parseTimestampMs(profile?.membershipExpiry);
  const isExpired = expiryMs !== null && nowMs > expiryMs;

  const monthlySpendIqd =
    profile?.monthlySpendKey && profile.monthlySpendKey !== monthKey
      ? 0
      : Math.max(0, Math.round(profile?.monthlySpendIqd ?? 0));
  const cumulativeSpendIqd = Math.max(
    0,
    Math.round(profile?.cumulativeSpendIqd ?? profile?.totalSpentIqd ?? 0)
  );

  // Determine active tier: auto-unlock by spend OR active paid/promo tier before expiry
  let tier: MembershipTier = 'silver';
  if (cumulativeSpendIqd >= config.platinumAutoUnlockCumulativeSpendIqd) {
    tier = 'platinum';
  } else if (storedTier === 'platinum' && !isExpired) {
    tier = 'platinum';
  } else if (monthlySpendIqd >= config.goldAutoUnlockMonthlySpendIqd) {
    tier = 'gold';
  } else if (storedTier === 'gold' && !isExpired) {
    tier = 'gold';
  }

  const signupMs = parseTimestampMs(profile?.createdAt) ?? nowMs;
  const silverIntroEndMs = signupMs + config.silverFreeDeliveryDays * DAY_MS;
  const inSilverIntroWindow =
    tier === 'silver' && nowMs <= silverIntroEndMs && config.silverFreeDeliveryDays > 0;
  const silverIntroDaysRemaining = inSilverIntroWindow
    ? Math.max(1, Math.ceil((silverIntroEndMs - nowMs) / DAY_MS))
    : 0;

  const daysRemaining =
    tier !== 'silver' && expiryMs !== null && expiryMs > nowMs
      ? Math.max(1, Math.ceil((expiryMs - nowMs) / DAY_MS))
      : tier === 'silver' && inSilverIntroWindow
        ? silverIntroDaysRemaining
        : null;

  const flexStatus = evaluateUserFlexStatus(profile, flexConfig, nowMs);
  const freeDeliveryPausedByFlexOverdue = flexStatus.flexOverdue;

  let freeDeliveryMinOrderIqd = config.silverRegularMinOrderIqd;
  let cashbackPct = config.silverCashbackPct;
  let highMarginDiscountPct = 0;

  if (tier === 'platinum') {
    freeDeliveryMinOrderIqd = config.platinumMinOrderIqd;
    cashbackPct = config.platinumCashbackPct;
    highMarginDiscountPct = config.platinumHighMarginDiscountPct;
  } else if (tier === 'gold') {
    freeDeliveryMinOrderIqd = config.goldMinOrderIqd;
    cashbackPct = config.goldCashbackPct;
    highMarginDiscountPct = config.goldHighMarginDiscountPct;
  } else {
    freeDeliveryMinOrderIqd = inSilverIntroWindow
      ? config.silverIntroMinOrderIqd
      : config.silverRegularMinOrderIqd;
    cashbackPct = config.silverCashbackPct;
    highMarginDiscountPct = 0;
  }

  const remainingForFreeGoldIqd = Math.max(
    0,
    config.goldAutoUnlockMonthlySpendIqd - monthlySpendIqd
  );
  const goldProgressPct = Math.min(
    100,
    Math.round(
      (monthlySpendIqd / Math.max(1, config.goldAutoUnlockMonthlySpendIqd)) * 100
    )
  );

  const remainingForFreePlatinumIqd = Math.max(
    0,
    config.platinumAutoUnlockCumulativeSpendIqd - cumulativeSpendIqd
  );
  const platinumProgressPct = Math.min(
    100,
    Math.round(
      (cumulativeSpendIqd / Math.max(1, config.platinumAutoUnlockCumulativeSpendIqd)) *
        100
    )
  );

  const isEligibleForMonthlyMysteryGift =
    tier === 'platinum' && profile?.platinumMysteryGiftMonth !== monthKey;

  return {
    tier,
    memberId: buildClubMemberId(profile?.uid),
    isFoundingMember: Boolean(profile?.isFoundingMember),
    membershipExpiryIso:
      tier !== 'silver' && expiryMs !== null && !isExpired
        ? new Date(expiryMs).toISOString()
        : null,
    daysRemaining,
    inSilverIntroWindow,
    silverIntroDaysRemaining,
    freeDeliveryPausedByFlexOverdue,
    freeDeliveryMinOrderIqd,
    cashbackPct,
    highMarginDiscountPct,
    hasVipWholesaleAccess: tier === 'platinum',
    hasPriority30MinPick: tier === 'gold' || tier === 'platinum',
    isEligibleForMonthlyMysteryGift,
    monthlySpendIqd,
    cumulativeSpendIqd,
    remainingForFreeGoldIqd,
    goldProgressPct,
    remainingForFreePlatinumIqd,
    platinumProgressPct,
  };
}

/**
 * Checks whether a product/category qualifies for Gold (5%) / Platinum (8%) high-margin discount.
 */
export function isHighMarginProduct(
  product: Pick<Product, 'highMargin' | 'categoryId' | 'subcategoryId' | 'departmentId'>,
  categories: Category[] = [],
  config: ClubSettingsConfig = DEFAULT_CLUB_CONFIG
): boolean {
  if (product.highMargin === true) return true;
  if (product.highMargin === false) return false;

  const cat = categories.find((c) => c.id === product.categoryId);
  if (cat?.highMargin === true) return true;
  if (cat?.highMargin === false) return false;

  const keys = (config.highMarginCategoryKeys ?? DEFAULT_CLUB_CONFIG.highMarginCategoryKeys).map(
    (k) => k.toLowerCase()
  );
  const haystack = [
    product.categoryId || '',
    product.subcategoryId || '',
    product.departmentId || '',
    cat?.nameEn || '',
    cat?.id || '',
  ]
    .join(' ')
    .toLowerCase();

  return keys.some((k) => k && haystack.includes(k));
}

export function isSalaryWeekCampaignActive(
  config: ClubSettingsConfig = DEFAULT_CLUB_CONFIG,
  nowMs: number = Date.now()
): boolean {
  if (!config.salaryWeekEnabled) return false;
  const day = new Date(nowMs).getDate();
  const start = config.salaryWeekStartDay;
  const end = config.salaryWeekEndDay;
  if (start > end) {
    // Wrap-around window like 25th -> 5th of next month
    return day >= start || day <= end;
  }
  return day >= start && day <= end;
}

export function getFounding500SpotsRemaining(
  config: ClubSettingsConfig = DEFAULT_CLUB_CONFIG
): number {
  if (!config.founding500Enabled) return 0;
  return Math.max(0, config.founding500TotalSpots - config.founding500ClaimedCount);
}

// ============================================================================
// FIFO CASH BANK WALLET LEDGER ENGINE
// ============================================================================

export function getExpiryDaysForSource(
  source: CashBankEntrySource,
  config: ClubSettingsConfig = DEFAULT_CLUB_CONFIG
): number {
  return source === 'cashback'
    ? config.cashbackCreditExpiryDays
    : config.promoCreditExpiryDays;
}

export function createWalletLedgerEntry(params: {
  amount: number;
  source: CashBankEntrySource;
  description: string;
  config?: ClubSettingsConfig;
  nowMs?: number;
  id?: string;
}): WalletLedgerEntry {
  const config = params.config ?? DEFAULT_CLUB_CONFIG;
  const nowMs = params.nowMs ?? Date.now();
  const cleanAmount = Math.max(0, Math.round(params.amount));
  const ttlDays = getExpiryDaysForSource(params.source, config);
  return {
    id:
      params.id ||
      `cb_${params.source}_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
    amount: cleanAmount,
    remaining: cleanAmount,
    source: params.source,
    createdAt: new Date(nowMs).toISOString(),
    expiresAt: new Date(nowMs + ttlDays * DAY_MS).toISOString(),
    description: params.description.trim().slice(0, 140),
  };
}

/**
 * Returns wallet ledger entries for a user, seamlessly synthesizing a fallback entry
 * from legacy scalar `walletBalance` if `walletEntries` has not been populated yet.
 */
export function getEffectiveWalletEntries(
  profile: Pick<UserProfile, 'walletEntries' | 'walletBalance' | 'walletExpiresAtMs'> | null | undefined,
  nowMs: number = Date.now(),
  config: ClubSettingsConfig = DEFAULT_CLUB_CONFIG
): WalletLedgerEntry[] {
  if (Array.isArray(profile?.walletEntries) && profile.walletEntries.length > 0) {
    return profile.walletEntries.filter(
      (e) =>
        e &&
        typeof e.id === 'string' &&
        typeof e.remaining === 'number' &&
        Number.isFinite(e.remaining)
    );
  }

  const legacyBal = Math.max(0, Math.round(profile?.walletBalance ?? 0));
  if (legacyBal <= 0) return [];

  const expiresMs =
    typeof profile?.walletExpiresAtMs === 'number' && profile.walletExpiresAtMs > 0
      ? profile.walletExpiresAtMs
      : nowMs + config.cashbackCreditExpiryDays * DAY_MS;

  return [
    {
      id: 'legacy_balance',
      amount: legacyBal,
      remaining: legacyBal,
      source: 'cashback',
      createdAt: new Date(nowMs).toISOString(),
      expiresAt: new Date(expiresMs).toISOString(),
      description: 'Cash Bank Balance',
    },
  ];
}

export interface ActiveWalletSummary {
  activeEntries: WalletLedgerEntry[];
  availableBalanceIqd: number;
  oldestExpiringEntry: WalletLedgerEntry | null;
  oldestExpiresInDays: number | null;
  expiringWithin7DaysIqd: number;
  expiringWithin7DaysCount: number;
  soonest7DayExpiryDays: number | null;
}

/**
 * Computes active (non-expired, remaining > 0) Cash Bank balance sorted strictly FIFO
 * (soonest-expiring credit first), plus Day 23 (<= 7 days remaining) expiry alerts.
 */
export function getActiveWalletSummary(
  profile: Pick<UserProfile, 'walletEntries' | 'walletBalance' | 'walletExpiresAtMs'> | null | undefined,
  nowMs: number = Date.now(),
  config: ClubSettingsConfig = DEFAULT_CLUB_CONFIG
): ActiveWalletSummary {
  const entries = getEffectiveWalletEntries(profile, nowMs, config);
  const activeEntries = entries
    .filter((entry) => {
      if (entry.remaining <= 0) return false;
      const expMs = Date.parse(entry.expiresAt);
      return Number.isFinite(expMs) && expMs > nowMs;
    })
    .sort((a, b) => Date.parse(a.expiresAt) - Date.parse(b.expiresAt));

  let availableBalanceIqd = 0;
  let expiringWithin7DaysIqd = 0;
  let expiringWithin7DaysCount = 0;
  let soonest7DayExpiryDays: number | null = null;

  for (const entry of activeEntries) {
    const rem = Math.max(0, Math.round(entry.remaining));
    availableBalanceIqd += rem;
    const daysLeft = Math.max(1, Math.ceil((Date.parse(entry.expiresAt) - nowMs) / DAY_MS));
    if (daysLeft <= 7) {
      expiringWithin7DaysIqd += rem;
      expiringWithin7DaysCount += 1;
      if (soonest7DayExpiryDays === null || daysLeft < soonest7DayExpiryDays) {
        soonest7DayExpiryDays = daysLeft;
      }
    }
  }

  const oldestExpiringEntry = activeEntries[0] ?? null;
  const oldestExpiresInDays = oldestExpiringEntry
    ? Math.max(1, Math.ceil((Date.parse(oldestExpiringEntry.expiresAt) - nowMs) / DAY_MS))
    : null;

  return {
    activeEntries,
    availableBalanceIqd,
    oldestExpiringEntry,
    oldestExpiresInDays,
    expiringWithin7DaysIqd,
    expiringWithin7DaysCount,
    soonest7DayExpiryDays,
  };
}

export interface FifoDeductionResult {
  deductedIqd: number;
  updatedEntries: WalletLedgerEntry[];
  newAvailableBalanceIqd: number;
  burnedBreakdown: Array<{ entryId: string; source: CashBankEntrySource; deductedIqd: number; expiresAt: string }>;
}

/**
 * Pure FIFO deduction: burns soonest-expiring active Cash Bank entries first.
 * Expired entries are never deducted.
 */
export function applyFifoWalletDeduction(
  entries: WalletLedgerEntry[],
  amountToDeductIqd: number,
  nowMs: number = Date.now()
): FifoDeductionResult {
  let remainingToDeduct = Math.max(0, Math.round(amountToDeductIqd));
  const burnedBreakdown: FifoDeductionResult['burnedBreakdown'] = [];

  // Sort indices of active entries by soonest expiresAt
  const cloned = entries.map((e) => ({ ...e }));
  const activeIndices = cloned
    .map((entry, idx) => ({ entry, idx }))
    .filter(({ entry }) => {
      const expMs = Date.parse(entry.expiresAt);
      return entry.remaining > 0 && Number.isFinite(expMs) && expMs > nowMs;
    })
    .sort((a, b) => Date.parse(a.entry.expiresAt) - Date.parse(b.entry.expiresAt));

  let deductedIqd = 0;
  for (const { idx } of activeIndices) {
    if (remainingToDeduct <= 0) break;
    const entry = cloned[idx];
    const take = Math.min(Math.round(entry.remaining), remainingToDeduct);
    if (take > 0) {
      entry.remaining = Math.max(0, Math.round(entry.remaining) - take);
      remainingToDeduct -= take;
      deductedIqd += take;
      burnedBreakdown.push({
        entryId: entry.id,
        source: entry.source,
        deductedIqd: take,
        expiresAt: entry.expiresAt,
      });
    }
  }

  const pruned = pruneWalletEntriesForStorage(cloned, nowMs);
  const newAvailableBalanceIqd = pruned.reduce((sum, entry) => {
    const expMs = Date.parse(entry.expiresAt);
    if (entry.remaining > 0 && Number.isFinite(expMs) && expMs > nowMs) {
      return sum + Math.round(entry.remaining);
    }
    return sum;
  }, 0);

  return {
    deductedIqd,
    updatedEntries: pruned,
    newAvailableBalanceIqd,
    burnedBreakdown,
  };
}

/**
 * Keeps Firestore user doc compact (<= 40 entries) by keeping all active entries
 * and trimming old spent/expired entries beyond retention window.
 */
export function pruneWalletEntriesForStorage(
  entries: WalletLedgerEntry[],
  nowMs: number = Date.now(),
  maxEntries = 40
): WalletLedgerEntry[] {
  const active = entries
    .filter((e) => e.remaining > 0 && Date.parse(e.expiresAt) > nowMs)
    .sort((a, b) => Date.parse(a.expiresAt) - Date.parse(b.expiresAt));

  const inactiveRecent = entries
    .filter((e) => !(e.remaining > 0 && Date.parse(e.expiresAt) > nowMs))
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .slice(0, Math.max(0, maxEntries - active.length));

  return [...active, ...inactiveRecent].slice(0, maxEntries);
}

// ============================================================================
// CHECKOUT SAVINGS BREAKDOWN & 250 IQD ROUNDING
// ============================================================================

export interface ClubCheckoutBreakdown {
  effectiveTier: MembershipTier;
  highMarginSubtotalIqd: number;
  highMarginDiscountPct: number;
  clubDiscountIqd: number;
  baseDeliveryFeeIqd: number;
  effectiveDeliveryFeeIqd: number;
  deliveryFeeSavedIqd: number;
  freeDeliveryUnlocked: boolean;
  freeDeliveryPausedByFlexOverdue: boolean;
  membershipUpgradeTier: 'gold' | 'platinum' | null;
  membershipFeeIqd: number;
  availableWalletIqd: number;
  oldestBonusExpiresInDays: number | null;
  maxRedeemableWalletIqd: number;
  walletAppliedIqd: number;
  cashbackPct: number;
  estimatedCashbackIqd: number;
  salaryWeekActive: boolean;
  salaryWeekMinOrderIqd: number;
  salaryWeekRemainingIqd: number;
  salaryWeekProgressPct: number;
  salaryWeekBonusEligible: boolean;
  salaryWeekBonusIqd: number;
  warehousePriorityPick: boolean;
  warehouseMysteryGift: boolean;
  /** Combined Club + Cash Bank savings: delivery fee waived + high-margin discount + Cash Bank used */
  totalClubSavingsIqd: number;
  /** Final order payable rounded neatly to the nearest 250 IQD (before Flex 70/30 split) */
  finalPayableRounded250Iqd: number;
}

export function calculateClubCheckoutBreakdown(params: {
  lines: ResolvedCartLine[];
  categories: Category[];
  subtotalIqd: number;
  baseDeliveryFeeIqd: number;
  profile: UserProfile | null | undefined;
  useWallet: boolean;
  maxRedeemPercent?: number;
  minOrderToRedeemIqd?: number;
  pendingUpgradeTier?: 'gold' | 'platinum' | null;
  clubConfig?: ClubSettingsConfig;
  flexConfig?: FlexSettingsConfig;
  nowMs?: number;
}): ClubCheckoutBreakdown {
  const clubConfig = params.clubConfig ?? DEFAULT_CLUB_CONFIG;
  const flexConfig = params.flexConfig ?? DEFAULT_FLEX_CONFIG;
  const nowMs = params.nowMs ?? Date.now();
  const subtotal = Math.max(0, Math.round(params.subtotalIqd));
  const baseDeliveryFee = Math.max(0, Math.round(params.baseDeliveryFeeIqd));

  const clubStatus = evaluateUserClubStatus(
    params.profile,
    clubConfig,
    nowMs,
    flexConfig
  );

  // If the user attaches a Gold or Platinum upgrade fee to this order, preview its tier perks immediately
  const pendingUpgradeTier =
    params.pendingUpgradeTier === 'platinum' && clubStatus.tier !== 'platinum'
      ? 'platinum'
      : params.pendingUpgradeTier === 'gold' && clubStatus.tier === 'silver'
        ? 'gold'
        : null;

  const membershipFeeIqd =
    pendingUpgradeTier === 'platinum'
      ? clubConfig.platinumPriceIqd
      : pendingUpgradeTier === 'gold'
        ? clubConfig.goldPriceIqd
        : 0;

  const effectiveTier: MembershipTier = pendingUpgradeTier ?? clubStatus.tier;

  const highMarginDiscountPct =
    effectiveTier === 'platinum'
      ? clubConfig.platinumHighMarginDiscountPct
      : effectiveTier === 'gold'
        ? clubConfig.goldHighMarginDiscountPct
        : 0;

  const cashbackPct =
    effectiveTier === 'platinum'
      ? clubConfig.platinumCashbackPct
      : effectiveTier === 'gold'
        ? clubConfig.goldCashbackPct
        : clubConfig.silverCashbackPct;

  const freeDeliveryMinOrder =
    effectiveTier === 'platinum'
      ? clubConfig.platinumMinOrderIqd
      : effectiveTier === 'gold'
        ? clubConfig.goldMinOrderIqd
        : clubStatus.inSilverIntroWindow
          ? clubConfig.silverIntroMinOrderIqd
          : clubConfig.silverRegularMinOrderIqd;

  const highMarginSubtotalIqd = params.lines.reduce((sum, line) => {
    if (isHighMarginProduct(line.product, params.categories, clubConfig)) {
      return sum + Math.max(0, Math.round(line.lineTotal));
    }
    return sum;
  }, 0);

  const clubDiscountIqd =
    highMarginDiscountPct > 0 && highMarginSubtotalIqd > 0
      ? Math.round((highMarginSubtotalIqd * highMarginDiscountPct) / 100)
      : 0;

  const freeDeliveryUnlocked =
    subtotal > 0 &&
    !clubStatus.freeDeliveryPausedByFlexOverdue &&
    subtotal >= freeDeliveryMinOrder;

  const effectiveDeliveryFeeIqd =
    subtotal === 0 ? 0 : freeDeliveryUnlocked ? 0 : baseDeliveryFee;
  const deliveryFeeSavedIqd =
    subtotal > 0 ? Math.max(0, baseDeliveryFee - effectiveDeliveryFeeIqd) : 0;

  // FIFO Cash Bank availability & redemption
  const walletSummary = getActiveWalletSummary(params.profile, nowMs, clubConfig);
  const maxRedeemPct = params.maxRedeemPercent ?? 20;
  const minRedeemOrder = params.minOrderToRedeemIqd ?? 10000;
  const netSubtotalAfterClub = Math.max(0, subtotal - clubDiscountIqd);

  const maxRedeemableWalletIqd =
    netSubtotalAfterClub >= minRedeemOrder && walletSummary.availableBalanceIqd > 0
      ? Math.min(
          walletSummary.availableBalanceIqd,
          Math.floor((netSubtotalAfterClub * maxRedeemPct) / 100)
        )
      : 0;

  const walletAppliedIqd = params.useWallet ? maxRedeemableWalletIqd : 0;

  const rawPayable = Math.max(
    0,
    netSubtotalAfterClub + effectiveDeliveryFeeIqd + membershipFeeIqd - walletAppliedIqd
  );
  const finalPayableRounded250Iqd = roundNearest250Iqd(rawPayable);

  const estimatedCashbackIqd =
    subtotal > 0 ? Math.round((subtotal * cashbackPct) / 100) : 0;

  const salaryWeekActive = isSalaryWeekCampaignActive(clubConfig, nowMs);
  const salaryWeekMinOrderIqd = clubConfig.salaryWeekMinOrderIqd;
  const salaryWeekRemainingIqd = Math.max(0, salaryWeekMinOrderIqd - subtotal);
  const salaryWeekProgressPct = Math.min(
    100,
    Math.round((subtotal / Math.max(1, salaryWeekMinOrderIqd)) * 100)
  );
  const salaryWeekBonusEligible =
    salaryWeekActive && subtotal >= salaryWeekMinOrderIqd;

  const warehousePriorityPick =
    effectiveTier === 'gold' || effectiveTier === 'platinum';
  const warehouseMysteryGift =
    effectiveTier === 'platinum' &&
    params.profile?.platinumMysteryGiftMonth !== getMonthKey(nowMs);

  const totalClubSavingsIqd =
    deliveryFeeSavedIqd + clubDiscountIqd + walletAppliedIqd;

  return {
    effectiveTier,
    highMarginSubtotalIqd,
    highMarginDiscountPct,
    clubDiscountIqd,
    baseDeliveryFeeIqd: baseDeliveryFee,
    effectiveDeliveryFeeIqd,
    deliveryFeeSavedIqd,
    freeDeliveryUnlocked,
    freeDeliveryPausedByFlexOverdue: clubStatus.freeDeliveryPausedByFlexOverdue,
    membershipUpgradeTier: pendingUpgradeTier,
    membershipFeeIqd,
    availableWalletIqd: walletSummary.availableBalanceIqd,
    oldestBonusExpiresInDays: walletSummary.oldestExpiresInDays,
    maxRedeemableWalletIqd,
    walletAppliedIqd,
    cashbackPct,
    estimatedCashbackIqd,
    salaryWeekActive,
    salaryWeekMinOrderIqd,
    salaryWeekRemainingIqd,
    salaryWeekProgressPct,
    salaryWeekBonusEligible,
    salaryWeekBonusIqd: clubConfig.salaryWeekBonusIqd,
    warehousePriorityPick,
    warehouseMysteryGift,
    totalClubSavingsIqd,
    finalPayableRounded250Iqd,
  };
}

// ============================================================================
// DELIVERED SETTLEMENT & CAMPAIGN REWARD COMPUTATION
// ============================================================================

export interface DeliveredClubRewardsOutcome {
  nextTier: MembershipTier;
  nextExpiryIso: string | null;
  nextMonthlySpendIqd: number;
  nextMonthlySpendKey: string;
  nextCumulativeSpendIqd: number;
  nextPlatinumMysteryGiftMonth: string | null;
  cashbackCreditedIqd: number;
  salaryWeekBonusCreditedIqd: number;
  unlockedGoldNow: boolean;
  unlockedPlatinumNow: boolean;
  updatedWalletEntries: WalletLedgerEntry[];
  nextWalletBalanceIqd: number;
  newLedgerEntries: WalletLedgerEntry[];
}

export function computeDeliveredClubRewardsOutcome(params: {
  profile: UserProfile;
  order: Pick<
    OrderRecord,
    | 'id'
    | 'orderNumber'
    | 'subtotal'
    | 'membershipFeeUpgradeTier'
    | 'salaryWeekBonusEligible'
    | 'warehouseMysteryGift'
  >;
  clubConfig?: ClubSettingsConfig;
  nowMs?: number;
}): DeliveredClubRewardsOutcome {
  const config = params.clubConfig ?? DEFAULT_CLUB_CONFIG;
  const nowMs = params.nowMs ?? Date.now();
  const monthKey = getMonthKey(nowMs);

  const prevStatus = evaluateUserClubStatus(params.profile, config, nowMs);
  const orderSubtotal = Math.max(0, Math.round(params.order.subtotal || 0));

  const nextMonthlySpendIqd = prevStatus.monthlySpendIqd + orderSubtotal;
  const nextCumulativeSpendIqd = prevStatus.cumulativeSpendIqd + orderSubtotal;

  let nextTier: MembershipTier = prevStatus.tier;
  let nextExpiryMs = parseTimestampMs(params.profile.membershipExpiry);
  if (nextExpiryMs !== null && nextExpiryMs < nowMs) {
    nextExpiryMs = null;
  }

  const extendFromMs = (days: number) => {
    const base = nextExpiryMs && nextExpiryMs > nowMs ? nextExpiryMs : nowMs;
    return base + days * DAY_MS;
  };

  // 1. Paid upgrade attached to COD order
  if (params.order.membershipFeeUpgradeTier === 'platinum') {
    nextTier = 'platinum';
    nextExpiryMs = extendFromMs(config.platinumDurationDays);
  } else if (
    params.order.membershipFeeUpgradeTier === 'gold' &&
    nextTier !== 'platinum'
  ) {
    nextTier = 'gold';
    nextExpiryMs = extendFromMs(config.goldDurationDays);
  }

  // 2. Salary-Week Bulk Bonus (>= 100,000 IQD): +10,000 IQD Cash Bank + 30-day Free Gold
  const salaryWeekBonusCreditedIqd = params.order.salaryWeekBonusEligible
    ? config.salaryWeekBonusIqd
    : 0;
  if (params.order.salaryWeekBonusEligible && nextTier !== 'platinum') {
    nextTier = 'gold';
    nextExpiryMs = extendFromMs(config.salaryWeekGoldDays);
  }

  // 3. Spend auto-unlocks
  if (nextCumulativeSpendIqd >= config.platinumAutoUnlockCumulativeSpendIqd) {
    nextTier = 'platinum';
    nextExpiryMs = extendFromMs(config.platinumDurationDays);
  } else if (
    nextTier === 'silver' &&
    nextMonthlySpendIqd >= config.goldAutoUnlockMonthlySpendIqd
  ) {
    nextTier = 'gold';
    nextExpiryMs = extendFromMs(config.goldDurationDays);
  }

  const unlockedGoldNow = prevStatus.tier === 'silver' && nextTier === 'gold';
  const unlockedPlatinumNow =
    prevStatus.tier !== 'platinum' && nextTier === 'platinum';

  // 4. Tier cashback (180-day expiry) + Salary-Week bonus (30-day expiry)
  const cashbackPct =
    nextTier === 'platinum'
      ? config.platinumCashbackPct
      : nextTier === 'gold'
        ? config.goldCashbackPct
        : config.silverCashbackPct;
  const cashbackCreditedIqd = Math.round((orderSubtotal * cashbackPct) / 100);

  const existingEntries = getEffectiveWalletEntries(params.profile, nowMs, config);
  const newLedgerEntries: WalletLedgerEntry[] = [];

  if (cashbackCreditedIqd > 0) {
    newLedgerEntries.push(
      createWalletLedgerEntry({
        id: `cb_order_${params.order.id}`,
        amount: cashbackCreditedIqd,
        source: 'cashback',
        description: `${nextTier.toUpperCase()} ${cashbackPct}% Cashback (#${params.order.orderNumber})`,
        config,
        nowMs,
      })
    );
  }

  if (salaryWeekBonusCreditedIqd > 0) {
    newLedgerEntries.push(
      createWalletLedgerEntry({
        id: `cb_salary_${params.order.id}`,
        amount: salaryWeekBonusCreditedIqd,
        source: 'salary_bonus',
        description: `Salary-Week Bulk Bonus (#${params.order.orderNumber})`,
        config,
        nowMs,
      })
    );
  }

  const combined = pruneWalletEntriesForStorage(
    [...existingEntries, ...newLedgerEntries],
    nowMs
  );
  const nextWalletBalanceIqd = combined.reduce((sum, e) => {
    const expMs = Date.parse(e.expiresAt);
    return e.remaining > 0 && Number.isFinite(expMs) && expMs > nowMs
      ? sum + Math.round(e.remaining)
      : sum;
  }, 0);

  const nextPlatinumMysteryGiftMonth =
    params.order.warehouseMysteryGift || nextTier === 'platinum' && params.order.warehouseMysteryGift
      ? monthKey
      : params.profile.platinumMysteryGiftMonth ?? null;

  return {
    nextTier,
    nextExpiryIso:
      nextTier !== 'silver' && nextExpiryMs ? new Date(nextExpiryMs).toISOString() : null,
    nextMonthlySpendIqd,
    nextMonthlySpendKey: monthKey,
    nextCumulativeSpendIqd,
    nextPlatinumMysteryGiftMonth,
    cashbackCreditedIqd,
    salaryWeekBonusCreditedIqd,
    unlockedGoldNow,
    unlockedPlatinumNow,
    updatedWalletEntries: combined,
    nextWalletBalanceIqd,
    newLedgerEntries,
  };
}

// ============================================================================
// TRILINGUAL WHATSAPP LINKS (UPGRADE, PLATINUM CONCIERGE, DAY 23 EXPIRY NUDGE)
// ============================================================================

function sanitizeWaPhone(raw: string | null | undefined): string {
  const digits = String(raw || '').replace(/[^\d]/g, '');
  if (!digits) return '';
  if (digits.startsWith('964')) return digits;
  if (digits.startsWith('07') && digits.length === 11) return `964${digits.slice(1)}`;
  if (digits.startsWith('7') && digits.length === 10) return `964${digits}`;
  return digits;
}

export function buildMembershipUpgradeWhatsAppUrl(params: {
  user?: UserProfile | null;
  targetTier: 'gold' | 'platinum';
  config?: ClubSettingsConfig;
  lang: Language;
}): string {
  const config = params.config ?? DEFAULT_CLUB_CONFIG;
  const price =
    params.targetTier === 'platinum' ? config.platinumPriceIqd : config.goldPriceIqd;
  const tierLabel = params.targetTier === 'platinum' ? 'Platinum VIP' : 'Gold';
  const memberId = buildClubMemberId(params.user?.uid);
  const name = params.user?.fullName || params.user?.phoneDisplay || 'Customer';
  const amountText = `${price.toLocaleString('en-US')} IQD`;

  let msg = '';
  if (params.lang === 'ku') {
    msg =
      `سڵاو ستافی SupperMart Club،\n` +
      `دەمەوێت ئەندامێتیەکەم بەرزبکەمەوە بۆ کارتی ${tierLabel} (${amountText}).\n` +
      `کۆدی ئەندام: ${memberId}\n` +
      `ناو: ${name}`;
  } else if (params.lang === 'ar') {
    msg =
      `مرحباً فريق SupperMart Club،\n` +
      `أرغب بترقية عضويتي إلى بطاقة ${tierLabel} (${amountText}).\n` +
      `رقم العضوية: ${memberId}\n` +
      `الاسم: ${name}`;
  } else {
    msg =
      `Hello SupperMart Club Team,\n` +
      `I would like to upgrade my membership to ${tierLabel} (${amountText}).\n` +
      `Member ID: ${memberId}\n` +
      `Name: ${name}`;
  }

  const targetPhone = sanitizeWaPhone(config.conciergeWhatsAppPhone) || '9647507442404';
  return `https://wa.me/${targetPhone}?text=${encodeURIComponent(msg)}`;
}

export function buildPlatinumConciergeWhatsAppUrl(params: {
  user?: UserProfile | null;
  config?: ClubSettingsConfig;
  lang: Language;
}): string {
  const config = params.config ?? DEFAULT_CLUB_CONFIG;
  const memberId = buildClubMemberId(params.user?.uid);
  const name = params.user?.fullName || 'Platinum VIP';

  let msg = '';
  if (params.lang === 'ku') {
    msg = `سڵاو کۆنسیێرجی Platinum VIP لە SupperMart — من ${name} (${memberId})، پێویستم بە یارمەتی خێرایە.`;
  } else if (params.lang === 'ar') {
    msg = `مرحباً خدمة كونسيرج Platinum VIP في SupperMart — أنا ${name} (${memberId})، أحتاج مساعدة سريعة.`;
  } else {
    msg = `Hello SupperMart Platinum VIP Concierge — I am ${name} (${memberId}) and need priority assistance.`;
  }

  const targetPhone = sanitizeWaPhone(config.conciergeWhatsAppPhone) || '9647507442404';
  return `https://wa.me/${targetPhone}?text=${encodeURIComponent(msg)}`;
}

export function buildExpiringCashBankWhatsAppNudge(params: {
  user: UserProfile;
  expiringIqd: number;
  daysLeft: number;
  lang: Language;
}): { message: string; whatsappUrl: string } {
  const name = (params.user.fullName || params.user.name || 'Customer').trim();
  const amountText = `${Math.max(0, Math.round(params.expiringIqd)).toLocaleString('en-US')} IQD`;
  const days = Math.max(1, Math.round(params.daysLeft));

  let message = '';
  if (params.lang === 'ku') {
    message =
      `سڵاو ${name} بەڕێز،\n` +
      `باڵانسی ${amountText} لە بانکی کاشی SupperMart تەنها ${days} ڕۆژی ماوە بۆ بەسەرچوون — ئیمشەو لەسەر خواردن و پێداویستییەکانت بەکاری بهێنە پێش ئەوەی بەسەربچێت!`;
  } else if (params.lang === 'ar') {
    message =
      `مرحباً ${name} العزيز،\n` +
      `رصيدك البالغ ${amountText} في كاش بنك SupperMart سينتهي خلال ${days} أيام — استخدمه في طلب العشاء الليلة قبل انتهاء صلاحيته!`;
  } else {
    message =
      `Hello ${name},\n` +
      `Your ${amountText} SupperMart Cash Bank expires in ${days} days — use it on tonight's dinner!`;
  }

  const phone = sanitizeWaPhone(params.user.phoneNormalized || params.user.phoneDisplay);
  const whatsappUrl = phone
    ? `https://wa.me/${phone}?text=${encodeURIComponent(message)}`
    : `https://wa.me/?text=${encodeURIComponent(message)}`;

  return { message, whatsappUrl };
}
