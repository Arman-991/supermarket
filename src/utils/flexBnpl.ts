import type {
  FlexSettingsConfig,
  Language,
  Product,
  ResolvedCartLine,
  UserProfile,
} from '../types/grocery';

export const FLEX_AUTOCHECK_SETTLE_SESSION_KEY = 'suppermart_flex_autocheck_settle_v1';

export const DAY_MS = 24 * 60 * 60 * 1000;

export const DEFAULT_FLEX_CONFIG: FlexSettingsConfig = {
  enabled: true,
  starterLimitIqd: 15000,
  upgradedLimitIqd: 35000,
  repaymentsForUpgrade: 3,
  minVerifiedOrders: 3,
  repaymentBonusIqd: 1000,
  dueDays: 30,
  fibAccount: 'FIB · 0750 744 2404 · SupperMart Erbil',
  fastPayAccount: 'FastPay · 0750 744 2404 · SupperMart',
  nassWalletAccount: 'NassWallet · 0750 744 2404 · SupperMart',
  whatsappVerifyPhone: '9647507442404',
  excludedCategoryIds: [
    'topup-cards',
    'phone-cards',
    'recharge-cards',
    'cigarettes',
    'tobacco',
    'wholesale-baby-formula',
  ],
};

/**
 * Normalizes a potentially partial or untrusted Firestore Flex config into safe bounded values.
 */
export function normalizeFlexConfig(
  raw?: Partial<FlexSettingsConfig> | null
): FlexSettingsConfig {
  const starter =
    typeof raw?.starterLimitIqd === 'number' && Number.isFinite(raw.starterLimitIqd)
      ? Math.max(2500, Math.min(250000, Math.round(raw.starterLimitIqd / 250) * 250))
      : DEFAULT_FLEX_CONFIG.starterLimitIqd;
  const upgraded =
    typeof raw?.upgradedLimitIqd === 'number' && Number.isFinite(raw.upgradedLimitIqd)
      ? Math.max(starter, Math.min(500000, Math.round(raw.upgradedLimitIqd / 250) * 250))
      : Math.max(starter, DEFAULT_FLEX_CONFIG.upgradedLimitIqd);
  const repaymentsForUpgrade =
    typeof raw?.repaymentsForUpgrade === 'number' && Number.isFinite(raw.repaymentsForUpgrade)
      ? Math.max(1, Math.min(20, Math.floor(raw.repaymentsForUpgrade)))
      : DEFAULT_FLEX_CONFIG.repaymentsForUpgrade;
  const minVerifiedOrders =
    typeof raw?.minVerifiedOrders === 'number' && Number.isFinite(raw.minVerifiedOrders)
      ? Math.max(1, Math.min(20, Math.floor(raw.minVerifiedOrders)))
      : DEFAULT_FLEX_CONFIG.minVerifiedOrders;
  const repaymentBonusIqd =
    typeof raw?.repaymentBonusIqd === 'number' && Number.isFinite(raw.repaymentBonusIqd)
      ? Math.max(0, Math.min(25000, Math.round(raw.repaymentBonusIqd / 250) * 250))
      : DEFAULT_FLEX_CONFIG.repaymentBonusIqd;
  const dueDays =
    typeof raw?.dueDays === 'number' && Number.isFinite(raw.dueDays)
      ? Math.max(7, Math.min(90, Math.floor(raw.dueDays)))
      : DEFAULT_FLEX_CONFIG.dueDays;

  const excludedCategoryIds = Array.isArray(raw?.excludedCategoryIds)
    ? Array.from(
        new Set(
          raw.excludedCategoryIds
            .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
            .map((id) => id.trim().slice(0, 64))
        )
      ).slice(0, 40)
    : DEFAULT_FLEX_CONFIG.excludedCategoryIds;

  return {
    enabled: raw?.enabled !== false,
    starterLimitIqd: starter,
    upgradedLimitIqd: upgraded,
    repaymentsForUpgrade,
    minVerifiedOrders,
    repaymentBonusIqd,
    dueDays,
    fibAccount:
      typeof raw?.fibAccount === 'string' && raw.fibAccount.trim()
        ? raw.fibAccount.trim().slice(0, 140)
        : DEFAULT_FLEX_CONFIG.fibAccount,
    fastPayAccount:
      typeof raw?.fastPayAccount === 'string' && raw.fastPayAccount.trim()
        ? raw.fastPayAccount.trim().slice(0, 140)
        : DEFAULT_FLEX_CONFIG.fastPayAccount,
    nassWalletAccount:
      typeof raw?.nassWalletAccount === 'string' && raw.nassWalletAccount.trim()
        ? raw.nassWalletAccount.trim().slice(0, 140)
        : DEFAULT_FLEX_CONFIG.nassWalletAccount,
    whatsappVerifyPhone:
      typeof raw?.whatsappVerifyPhone === 'string' && raw.whatsappVerifyPhone.trim()
        ? raw.whatsappVerifyPhone.replace(/[^\d]/g, '').slice(0, 16) || DEFAULT_FLEX_CONFIG.whatsappVerifyPhone
        : DEFAULT_FLEX_CONFIG.whatsappVerifyPhone,
    excludedCategoryIds,
    updatedAtMs: typeof raw?.updatedAtMs === 'number' ? raw.updatedAtMs : undefined,
  };
}

/**
 * Checks whether a single product is eligible for Flex 70/30 split financing.
 * Default is true unless explicitly disabled on the product (`bnplEligible === false`)
 * or its category is in the Admin-excluded list (top-up cards, cigarettes, wholesale baby formula, etc.).
 */
export function isProductBnplEligible(
  product: Pick<Product, 'bnplEligible' | 'categoryId' | 'subcategoryId'>,
  config: FlexSettingsConfig = DEFAULT_FLEX_CONFIG
): boolean {
  if (product.bnplEligible === false) return false;
  const excludedSet = new Set(
    (config.excludedCategoryIds ?? []).map((id) => id.trim().toLowerCase())
  );
  if (product.categoryId && excludedSet.has(product.categoryId.trim().toLowerCase())) {
    return false;
  }
  if (product.subcategoryId && excludedSet.has(product.subcategoryId.trim().toLowerCase())) {
    return false;
  }
  return true;
}

/**
 * Rounds an IQD amount up to the nearest 250 IQD banknote increment.
 */
export function roundUpTo250Iqd(amount: number): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  return Math.ceil(amount / 250) * 250;
}

/**
 * Computes the effective dynamic credit limit for a customer based on on-time repayments.
 */
export function computeFlexCreditLimit(
  profile: Pick<UserProfile, 'flexCreditLimit' | 'flexOnTimeRepayments'> | null | undefined,
  config: FlexSettingsConfig = DEFAULT_FLEX_CONFIG
): number {
  const onTime = Math.max(0, Math.floor(profile?.flexOnTimeRepayments ?? 0));
  const tierLimit =
    onTime >= config.repaymentsForUpgrade
      ? config.upgradedLimitIqd
      : config.starterLimitIqd;
  const storedLimit =
    typeof profile?.flexCreditLimit === 'number' &&
    Number.isFinite(profile.flexCreditLimit) &&
    profile.flexCreditLimit > 0
      ? Math.round(profile.flexCreditLimit / 250) * 250
      : 0;
  return Math.max(tierLimit, storedLimit);
}

export type FlexLockReason =
  | 'none'
  | 'disabled'
  | 'overdue'
  | 'unverified'
  | 'orders_needed';

export interface EvaluatedUserFlexStatus {
  isVerified: boolean;
  completedPaidOrders: number;
  membershipTier: 'standard' | 'gold' | 'platinum';
  isGoldOrPlatinum: boolean;
  flexBalanceOwed: number;
  flexDueDate: string | null;
  flexDueAtMs: number | null;
  flexOnTimeRepayments: number;
  flexLateRepayments: number;
  flexOverdue: boolean;
  flexEligible: boolean;
  flexCreditLimit: number;
  remainingCreditIqd: number;
  creditUsedPct: number;
  daysUntilDue: number | null;
  daysOverdue: number;
  dueSoon: boolean;
  ordersRemainingToUnlock: number;
  unlockProgressPct: number;
  repaymentsRemainingForUpgrade: number;
  isUpgradedLimit: boolean;
  lockReason: FlexLockReason;
  referenceCode: string;
}

export function buildFlexReferenceCode(uid?: string | null): string {
  const clean = (uid || 'GUEST').replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 8);
  return `FLEX-${clean || 'USER'}`;
}

/**
 * Strict server/business-logic evaluator for SupperMart Flex 70/30 eligibility and overdue state.
 * Rules:
 *  - flexOverdue = flexBalanceOwed > 0 && now > flexDueDate
 *  - flexEligible = config.enabled && isVerified && (completedPaidOrders >= minVerifiedOrders || tier is gold/platinum) && !flexOverdue
 */
export function evaluateUserFlexStatus(
  profile: UserProfile | null | undefined,
  config: FlexSettingsConfig = DEFAULT_FLEX_CONFIG,
  nowMs: number = Date.now(),
  deliveredOrdersFallback?: number
): EvaluatedUserFlexStatus {
  const isVerified = Boolean(profile?.isVerified ?? profile?.whatsappVerified);
  const completedPaidOrders = Math.max(
    0,
    Math.floor(
      profile?.completedPaidOrders ??
        Math.max(profile?.totalOrders ?? 0, deliveredOrdersFallback ?? 0)
    )
  );
  const membershipTier: 'standard' | 'gold' | 'platinum' =
    profile?.membershipTier === 'platinum'
      ? 'platinum'
      : profile?.membershipTier === 'gold'
        ? 'gold'
        : 'standard';
  const isGoldOrPlatinum = membershipTier === 'gold' || membershipTier === 'platinum';

  const flexBalanceOwed = Math.max(0, Math.round(profile?.flexBalanceOwed ?? 0));
  const rawDue =
    typeof profile?.flexDueDate === 'string' && profile.flexDueDate.trim()
      ? profile.flexDueDate.trim()
      : null;
  const parsedDueMs = rawDue ? Date.parse(rawDue) : Number.NaN;
  const flexDueAtMs = Number.isFinite(parsedDueMs) ? parsedDueMs : null;

  const isPastDue =
    flexBalanceOwed > 0 && flexDueAtMs !== null && nowMs > flexDueAtMs;
  const flexOverdue = flexBalanceOwed > 0 && (isPastDue || Boolean(profile?.flexOverdue && isPastDue));

  const flexOnTimeRepayments = Math.max(0, Math.floor(profile?.flexOnTimeRepayments ?? 0));
  const flexLateRepayments = Math.max(0, Math.floor(profile?.flexLateRepayments ?? 0));
  const flexCreditLimit = computeFlexCreditLimit(profile, config);
  const remainingCreditIqd = Math.max(0, flexCreditLimit - flexBalanceOwed);
  const creditUsedPct =
    flexCreditLimit > 0
      ? Math.min(100, Math.round((flexBalanceOwed / flexCreditLimit) * 100))
      : 0;

  let daysUntilDue: number | null = null;
  let daysOverdue = 0;
  if (flexBalanceOwed > 0 && flexDueAtMs !== null) {
    const diffMs = flexDueAtMs - nowMs;
    if (diffMs >= 0) {
      daysUntilDue = Math.ceil(diffMs / DAY_MS);
      daysOverdue = 0;
    } else {
      daysUntilDue = 0;
      daysOverdue = Math.max(1, Math.ceil(Math.abs(diffMs) / DAY_MS));
    }
  }
  const dueSoon =
    flexBalanceOwed > 0 && !flexOverdue && daysUntilDue !== null && daysUntilDue <= 5;

  const minReq = Math.max(1, config.minVerifiedOrders);
  const meetsOrdersOrTier = completedPaidOrders >= minReq || isGoldOrPlatinum;
  const ordersRemainingToUnlock = meetsOrdersOrTier
    ? 0
    : Math.max(0, minReq - completedPaidOrders);
  const unlockProgressPct = !isVerified
    ? Math.min(65, Math.round((Math.min(completedPaidOrders, minReq) / minReq) * 65))
    : meetsOrdersOrTier
      ? 100
      : Math.min(95, Math.round((completedPaidOrders / minReq) * 100));

  let lockReason: FlexLockReason = 'none';
  if (!config.enabled) {
    lockReason = 'disabled';
  } else if (flexOverdue) {
    lockReason = 'overdue';
  } else if (!isVerified) {
    lockReason = 'unverified';
  } else if (!meetsOrdersOrTier) {
    lockReason = 'orders_needed';
  }

  const flexEligible = lockReason === 'none';
  const repaymentsRemainingForUpgrade = Math.max(
    0,
    config.repaymentsForUpgrade - flexOnTimeRepayments
  );

  return {
    isVerified,
    completedPaidOrders,
    membershipTier,
    isGoldOrPlatinum,
    flexBalanceOwed,
    flexDueDate: flexBalanceOwed > 0 ? rawDue : null,
    flexDueAtMs: flexBalanceOwed > 0 ? flexDueAtMs : null,
    flexOnTimeRepayments,
    flexLateRepayments,
    flexOverdue,
    flexEligible,
    flexCreditLimit,
    remainingCreditIqd,
    creditUsedPct,
    daysUntilDue,
    daysOverdue,
    dueSoon,
    ordersRemainingToUnlock,
    unlockProgressPct,
    repaymentsRemainingForUpgrade,
    isUpgradedLimit: flexCreditLimit >= config.upgradedLimitIqd,
    lockReason,
    referenceCode: buildFlexReferenceCode(profile?.uid),
  };
}

export interface FlexCheckoutSplitResult {
  paymentMethod: 'cod' | 'flex_70_30';
  eligibleItemsTotalIqd: number;
  excludedItemsTotalIqd: number;
  excludedLines: ResolvedCartLine[];
  eligibleLines: ResolvedCartLine[];
  /** Standard 70% upfront on eligible items (rounded UP to nearest 250 IQD) before credit-limit cap */
  rawUpfront70Iqd: number;
  /** Standard 30% deferred before credit-limit cap */
  rawDeferred30Iqd: number;
  /** Final deferred 30% actually placed on Flex tab (respecting remaining credit limit) */
  deferred30Iqd: number;
  /** Final upfront 70% portion + any excess over remaining credit limit */
  upfront70Iqd: number;
  /** Previous unpaid Flex debt added to driver collection if Zero-Trip Settlement toggle is ON */
  settledPreviousBalanceIqd: number;
  /** Cash Bank bonus customer will earn upon settling previous balance on time */
  settlementBonusPreviewIqd: number;
  /** Total IQD driver collects in cash at the door right now */
  collectNowIqd: number;
  /** Remaining credit available for this order (considers if user is settling previous balance in same order) */
  availableCreditForOrderIqd: number;
  /** True if rawDeferred30 exceeded availableCreditForOrderIqd and had to be capped */
  wasCreditLimitCapped: boolean;
  /** True if user has 0 remaining credit and cannot defer anything unless settling previous debt */
  creditExhausted: boolean;
  /** True when eligible items exist and Flex 70/30 can defer > 0 IQD */
  canUseFlexOnCart: boolean;
}

/**
 * Calculates exact 70/30 Flex split with 250 IQD ceiling rounding, excluded-item separation,
 * dynamic credit limit guardrails, and Zero-Trip Settlement toggle math.
 */
export function calculateFlexCheckoutSplit(params: {
  lines: ResolvedCartLine[];
  deliveryFeeIqd: number;
  walletAppliedIqd: number;
  userStatus: EvaluatedUserFlexStatus;
  config?: FlexSettingsConfig;
  useFlex: boolean;
  settlePreviousBalance: boolean;
}): FlexCheckoutSplitResult {
  const config = params.config ?? DEFAULT_FLEX_CONFIG;
  const eligibleLines: ResolvedCartLine[] = [];
  const excludedLines: ResolvedCartLine[] = [];

  let eligibleItemsTotalIqd = 0;
  let excludedItemsTotalIqd = 0;

  for (const line of params.lines) {
    const lineTotal = Math.max(0, Math.round(line.lineTotal));
    if (isProductBnplEligible(line.product, config)) {
      eligibleLines.push(line);
      eligibleItemsTotalIqd += lineTotal;
    } else {
      excludedLines.push(line);
      excludedItemsTotalIqd += lineTotal;
    }
  }

  const deliveryFee = Math.max(0, Math.round(params.deliveryFeeIqd));
  const walletApplied = Math.max(0, Math.round(params.walletAppliedIqd));
  const orderBasePayable = Math.max(
    0,
    eligibleItemsTotalIqd + excludedItemsTotalIqd + deliveryFee - walletApplied
  );

  // Zero-trip settlement of previous debt works on BOTH Flex and standard COD orders
  const settledPreviousBalanceIqd =
    params.settlePreviousBalance && params.userStatus.flexBalanceOwed > 0
      ? params.userStatus.flexBalanceOwed
      : 0;
  const settlementBonusPreviewIqd =
    settledPreviousBalanceIqd > 0 && !params.userStatus.flexOverdue
      ? config.repaymentBonusIqd
      : 0;

  // Apply Cash Bank wallet discount proportionally / first against eligible total so we never defer money already paid by wallet
  const walletOffExcludedAndFee = Math.min(walletApplied, excludedItemsTotalIqd + deliveryFee);
  const walletRemainingForEligible = Math.max(0, walletApplied - walletOffExcludedAndFee);
  const netEligibleTotal = Math.max(0, eligibleItemsTotalIqd - walletRemainingForEligible);

  // Strict 250 IQD ceiling rounding rule:
  // upfront70 = Math.ceil((eligibleTotal * 0.7) / 250) * 250
  // deferred30 = Math.max(0, eligibleTotal - upfront70)
  const rawUpfront70Iqd = Math.min(
    netEligibleTotal,
    roundUpTo250Iqd(netEligibleTotal * 0.7)
  );
  const rawDeferred30Iqd = Math.max(0, netEligibleTotal - rawUpfront70Iqd);

  // If the customer settles their previous debt with this driver, their full credit limit frees up
  const effectiveOutstandingAfterSettle = Math.max(
    0,
    params.userStatus.flexBalanceOwed - settledPreviousBalanceIqd
  );
  const availableCreditForOrderIqd = Math.max(
    0,
    params.userStatus.flexCreditLimit - effectiveOutstandingAfterSettle
  );

  // Keep deferred amount aligned cleanly and never exceeding credit limit
  const cappedDeferred = Math.min(rawDeferred30Iqd, availableCreditForOrderIqd);
  const alignedDeferred = Math.max(0, Math.floor(cappedDeferred / 250) * 250);
  const wasCreditLimitCapped = rawDeferred30Iqd > availableCreditForOrderIqd;
  const creditExhausted =
    params.userStatus.flexEligible && availableCreditForOrderIqd < 250;

  const canUseFlexOnCart =
    params.userStatus.flexEligible &&
    netEligibleTotal > 0 &&
    alignedDeferred > 0;

  const activeFlex = params.useFlex && canUseFlexOnCart;
  const deferred30Iqd = activeFlex ? alignedDeferred : 0;
  const upfront70Iqd = activeFlex
    ? Math.max(0, netEligibleTotal - deferred30Iqd)
    : netEligibleTotal;

  const collectNowIqd = Math.max(
    0,
    orderBasePayable - deferred30Iqd + settledPreviousBalanceIqd
  );

  return {
    paymentMethod: activeFlex ? 'flex_70_30' : 'cod',
    eligibleItemsTotalIqd,
    excludedItemsTotalIqd,
    excludedLines,
    eligibleLines,
    rawUpfront70Iqd,
    rawDeferred30Iqd,
    deferred30Iqd,
    upfront70Iqd,
    settledPreviousBalanceIqd,
    settlementBonusPreviewIqd,
    collectNowIqd,
    availableCreditForOrderIqd,
    wasCreditLimitCapped,
    creditExhausted,
    canUseFlexOnCart,
  };
}

export interface FlexRepaymentOutcome {
  wasOnTime: boolean;
  bonusEarnedIqd: number;
  nextOnTimeRepayments: number;
  nextLateRepayments: number;
  nextCreditLimitIqd: number;
  upgradedLimitNow: boolean;
  nextWalletBalanceIqd: number;
  nextBalanceOwedIqd: number;
  nextDueDate: string | null;
  nextOverdue: boolean;
}

/**
 * Pure settlement transition for both Driver zero-trip settlement and Admin 1-click "Mark Repaid".
 * Awards the +1,000 IQD Cash Bank bonus and increments on-time repayments ONLY if repaid
 * on or before `flexDueDate`, and auto-upgrades credit limit (15,000 -> 35,000 IQD) at threshold.
 */
export function computeFlexRepaymentOutcome(params: {
  profile: UserProfile;
  repaidAmountIqd: number;
  newDeferred30Iqd?: number;
  config?: FlexSettingsConfig;
  nowMs?: number;
}): FlexRepaymentOutcome {
  const config = params.config ?? DEFAULT_FLEX_CONFIG;
  const nowMs = params.nowMs ?? Date.now();
  const prevBalance = Math.max(0, Math.round(params.profile.flexBalanceOwed ?? 0));
  const repaid = Math.max(0, Math.min(prevBalance, Math.round(params.repaidAmountIqd)));
  const newDeferred = Math.max(0, Math.round(params.newDeferred30Iqd ?? 0));

  const prevDueMs =
    typeof params.profile.flexDueDate === 'string' && params.profile.flexDueDate.trim()
      ? Date.parse(params.profile.flexDueDate)
      : Number.NaN;
  const hasValidDue = Number.isFinite(prevDueMs);
  const fullyRepaidPrevious = prevBalance > 0 && repaid >= prevBalance;
  const wasOnTime =
    fullyRepaidPrevious && (!hasValidDue || nowMs <= prevDueMs);

  const prevOnTime = Math.max(0, Math.floor(params.profile.flexOnTimeRepayments ?? 0));
  const prevLate = Math.max(0, Math.floor(params.profile.flexLateRepayments ?? 0));
  const nextOnTimeRepayments = wasOnTime ? prevOnTime + 1 : prevOnTime;
  const nextLateRepayments =
    fullyRepaidPrevious && !wasOnTime ? prevLate + 1 : prevLate;

  const prevLimit = computeFlexCreditLimit(params.profile, config);
  const nextCreditLimitIqd =
    nextOnTimeRepayments >= config.repaymentsForUpgrade
      ? Math.max(prevLimit, config.upgradedLimitIqd)
      : Math.max(prevLimit, config.starterLimitIqd);
  const upgradedLimitNow = nextCreditLimitIqd > prevLimit;

  const bonusEarnedIqd = wasOnTime ? config.repaymentBonusIqd : 0;
  const prevWallet = Math.max(0, Math.round(params.profile.walletBalance ?? 0));
  const nextWalletBalanceIqd = prevWallet + bonusEarnedIqd;

  const remainingOld = Math.max(0, prevBalance - repaid);
  const nextBalanceOwedIqd = remainingOld + newDeferred;

  let nextDueDate: string | null = null;
  if (nextBalanceOwedIqd > 0) {
    if (remainingOld > 0 && hasValidDue) {
      nextDueDate = new Date(prevDueMs).toISOString();
    } else {
      nextDueDate = new Date(nowMs + config.dueDays * DAY_MS).toISOString();
    }
  }

  const nextDueMs = nextDueDate ? Date.parse(nextDueDate) : Number.NaN;
  const nextOverdue =
    nextBalanceOwedIqd > 0 && Number.isFinite(nextDueMs) && nowMs > nextDueMs;

  return {
    wasOnTime,
    bonusEarnedIqd,
    nextOnTimeRepayments,
    nextLateRepayments,
    nextCreditLimitIqd,
    upgradedLimitNow,
    nextWalletBalanceIqd,
    nextBalanceOwedIqd,
    nextDueDate,
    nextOverdue,
  };
}

export function formatShortDueDate(iso: string | null | undefined, lang: Language): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const locale = lang === 'ar' ? 'ar-IQ' : lang === 'ku' ? 'ckb-IQ' : 'en-GB';
  try {
    return new Intl.DateTimeFormat(locale, {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(d);
  } catch {
    return iso.slice(0, 10);
  }
}

function formatPlainIqd(amount: number): string {
  return `${Math.max(0, Math.round(amount)).toLocaleString('en-US')} IQD`;
}

function sanitizeWaDigits(rawPhone: string | undefined | null): string {
  const digits = String(rawPhone || '').replace(/[^\d]/g, '');
  if (!digits) return '';
  if (digits.startsWith('964')) return digits;
  if (digits.startsWith('07') && digits.length === 11) return `964${digits.slice(1)}`;
  if (digits.startsWith('7') && digits.length === 10) return `964${digits}`;
  return digits;
}

/**
 * Generates trilingual (EN / Kurdish Sorani / Arabic) 1-click WhatsApp reminders
 * for Day 25 Friendly Reminder and Day 30 Overdue Notice (strictly polite, zero late-fee threats).
 */
export function buildFlexWhatsAppReminder(params: {
  user: UserProfile;
  type: 'day25_friendly' | 'day30_overdue';
  config?: FlexSettingsConfig;
  lang?: Language;
}): { message: string; whatsappUrl: string } {
  const config = params.config ?? DEFAULT_FLEX_CONFIG;
  const lang: Language = params.lang ?? params.user.language ?? 'ku';
  const name = (params.user.fullName || params.user.name || 'Customer').trim();
  const owed = Math.max(0, Math.round(params.user.flexBalanceOwed ?? 0));
  const owedText = formatPlainIqd(owed);
  const bonusText = formatPlainIqd(config.repaymentBonusIqd);
  const dueDateText = formatShortDueDate(params.user.flexDueDate, lang);
  const refCode = buildFlexReferenceCode(params.user.uid);

  let message = '';
  if (params.type === 'day25_friendly') {
    if (lang === 'ku') {
      message =
        `سڵاو ${name} بەڕێز،\n` +
        `بیرهێنانەوەیەکی دۆستانە لە SupperMart Flex 70/30:\n` +
        `باڵانسی ماوەی 30%: ${owedText}\n` +
        `بەرواری کۆتایی: ${dueDateText}\n\n` +
        `دەتوانیت بە ئاسانی لەگەڵ داواکاری داهاتووت بە شۆفێرەکەی بدەیت، یان لە ڕێگەی FIB / FastPay / NassWallet بنێریت (کۆد: ${refCode}).\n` +
        `لە کاتی خۆیدا پارەکە بدە و +${bonusText} خەڵاتی بانکی کاش (Cash Bank) وەربگرە!`;
    } else if (lang === 'ar') {
      message =
        `مرحباً ${name} العزيز،\n` +
        `تذكير ودي من SupperMart Flex 70/30:\n` +
        `الرصيد المتبقي (30%): ${owedText}\n` +
        `تاريخ الاستحقاق: ${dueDateText}\n\n` +
        `يمكنك سداده بسهولة مع طلبك القادم للسائق، أو عبر FIB / FastPay / NassWallet (المرجع: ${refCode}).\n` +
        `سدد في الموعد واحصل على مكافأة +${bonusText} في رصيد كاش بنك!`;
    } else {
      message =
        `Hello ${name},\n` +
        `Friendly reminder from SupperMart Flex 70/30:\n` +
        `Remaining Flex balance: ${owedText}\n` +
        `Due date: ${dueDateText}\n\n` +
        `Settle easily with the driver on your next order, or transfer via FIB / FastPay / NassWallet (Ref: ${refCode}).\n` +
        `Pay on time to earn +${bonusText} in your Cash Bank wallet!`;
    }
  } else {
    if (lang === 'ku') {
      message =
        `سڵاو ${name} بەڕێز،\n` +
        `ئاگادارکردنەوەی SupperMart Flex 70/30 (بێ هیچ سزای دواکەوتن):\n` +
        `باڵانسی ماوە: ${owedText} (کۆد: ${refCode}).\n\n` +
        `تکایە ئەم بڕە لە داواکاری داهاتووت یان لە ڕێگەی FIB / FastPay / NassWallet پاکتاو بکە بۆ چالاککردنەوەی Flex 70/30 و سوودەکانی Gold. سوپاس!`;
    } else if (lang === 'ar') {
      message =
        `مرحباً ${name} العزيز،\n` +
        `إشعار ودي من SupperMart Flex 70/30 (بدون أي رسوم تأخير):\n` +
        `الرصيد المستحق: ${owedText} (المرجع: ${refCode}).\n\n` +
        `يرجى تسوية الرصيد مع طلبك القادم أو عبر FIB / FastPay / NassWallet لإعادة تفعيل ميزة Flex 70/30 ومزايا Gold فوراً. شكراً لتعاونك!`;
    } else {
      message =
        `Hello ${name},\n` +
        `Gentle notice from SupperMart Flex 70/30 (zero late fees):\n` +
        `Outstanding balance: ${owedText} (Ref: ${refCode}).\n\n` +
        `Please clear your ${owedText} Flex balance on your next order or via FIB / FastPay / NassWallet to reactivate Flex 70/30 & Gold perks right away. Thank you!`;
    }
  }

  const phoneDigits = sanitizeWaDigits(params.user.phoneNormalized || params.user.phoneDisplay);
  const whatsappUrl = phoneDigits
    ? `https://wa.me/${phoneDigits}?text=${encodeURIComponent(message)}`
    : `https://wa.me/?text=${encodeURIComponent(message)}`;

  return { message, whatsappUrl };
}

/**
 * Generates customer -> Admin WhatsApp transfer confirmation link with `FLEX-[UserID]` reference.
 */
export function buildFlexDigitalConfirmWhatsAppUrl(params: {
  user: UserProfile;
  provider: 'FIB' | 'FastPay' | 'NassWallet';
  config?: FlexSettingsConfig;
  lang: Language;
}): string {
  const config = params.config ?? DEFAULT_FLEX_CONFIG;
  const owed = formatPlainIqd(params.user.flexBalanceOwed ?? 0);
  const refCode = buildFlexReferenceCode(params.user.uid);
  const name = (params.user.fullName || params.user.name || '').trim();
  const phone = params.user.phoneDisplay || params.user.phoneNormalized;

  let text = '';
  if (params.lang === 'ku') {
    text =
      `سڵاو ستافی SupperMart،\n` +
      `باڵانسی SupperMart Flex 70/30 م نارد لە ڕێگەی ${params.provider}:\n` +
      `کۆدی داواکاری: ${refCode}\n` +
      `بڕی پارە: ${owed}\n` +
      `ناو: ${name} (${phone})\n` +
      `وێنەی پسوڵەی ناردنەکەم هاوپێچ دەکەم.`;
  } else if (params.lang === 'ar') {
    text =
      `مرحباً فريق SupperMart،\n` +
      `قمت بتحويل رصيد SupperMart Flex 70/30 عبر ${params.provider}:\n` +
      `رمز المرجع: ${refCode}\n` +
      `المبلغ: ${owed}\n` +
      `الاسم: ${name} (${phone})\n` +
      `سأرفق صورة إيصال التحويل للتأكيد.`;
  } else {
    text =
      `Hello SupperMart Team,\n` +
      `I transferred my SupperMart Flex 70/30 balance via ${params.provider}:\n` +
      `Reference Code: ${refCode}\n` +
      `Amount: ${owed}\n` +
      `Customer: ${name} (${phone})\n` +
      `Attaching my transfer receipt screenshot for verification.`;
  }

  const targetPhone = sanitizeWaDigits(config.whatsappVerifyPhone || DEFAULT_FLEX_CONFIG.whatsappVerifyPhone);
  return `https://wa.me/${targetPhone}?text=${encodeURIComponent(text)}`;
}

export interface FlexAdminKpis {
  totalActiveReceivablesIqd: number;
  activeDebtorsCount: number;
  dueWithin5DaysCount: number;
  dueWithin5DaysIqd: number;
  overdueCount: number;
  overdueIqd: number;
  onTimeRepaymentRatePct: number;
  totalOnTimeCount: number;
  totalLateCount: number;
}

export function computeFlexAdminKpis(
  users: UserProfile[],
  config: FlexSettingsConfig = DEFAULT_FLEX_CONFIG,
  nowMs: number = Date.now()
): FlexAdminKpis {
  let totalActiveReceivablesIqd = 0;
  let activeDebtorsCount = 0;
  let dueWithin5DaysCount = 0;
  let dueWithin5DaysIqd = 0;
  let overdueCount = 0;
  let overdueIqd = 0;
  let totalOnTimeCount = 0;
  let totalLateCount = 0;

  for (const user of users) {
    const status = evaluateUserFlexStatus(user, config, nowMs);
    totalOnTimeCount += status.flexOnTimeRepayments;
    totalLateCount += status.flexLateRepayments;

    if (status.flexBalanceOwed > 0) {
      activeDebtorsCount += 1;
      totalActiveReceivablesIqd += status.flexBalanceOwed;
      if (status.flexOverdue) {
        overdueCount += 1;
        overdueIqd += status.flexBalanceOwed;
      } else if (status.dueSoon) {
        dueWithin5DaysCount += 1;
        dueWithin5DaysIqd += status.flexBalanceOwed;
      }
    }
  }

  const totalCompletedRepayments = totalOnTimeCount + totalLateCount;
  const onTimeRepaymentRatePct =
    totalCompletedRepayments > 0
      ? Math.round((totalOnTimeCount / totalCompletedRepayments) * 100)
      : 100;

  return {
    totalActiveReceivablesIqd,
    activeDebtorsCount,
    dueWithin5DaysCount,
    dueWithin5DaysIqd,
    overdueCount,
    overdueIqd,
    onTimeRepaymentRatePct,
    totalOnTimeCount,
    totalLateCount,
  };
}
