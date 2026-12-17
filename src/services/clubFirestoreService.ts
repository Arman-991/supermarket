import {
  doc,
  getDoc,
  increment,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  OperationType,
  auth,
  db,
  handleFirestoreError,
} from '../lib/firebase';
import type {
  CashBankEntrySource,
  ClubSettingsConfig,
  MembershipTier,
  OrderRecord,
  UserProfile,
  WalletLedgerEntry,
} from '../types/grocery';
import {
  DEFAULT_CLUB_CONFIG,
  computeDeliveredClubRewardsOutcome,
  createWalletLedgerEntry,
  getActiveWalletSummary,
  getEffectiveWalletEntries,
  getFounding500SpotsRemaining,
  normalizeClubConfig,
  normalizeMembershipTier,
  pruneWalletEntriesForStorage,
} from '../utils/clubEngine';
import {
  logAdminAction,
  type AdminActor,
} from '../admin/services/adminFirestoreService';

const VALID_WALLET_SOURCES: ReadonlySet<CashBankEntrySource> = new Set([
  'cashback',
  'signup',
  'referral',
  'story',
  'bnpl_bonus',
  'salary_bonus',
  'admin',
]);

/**
 * Safely parses `walletEntries` stored on `users/{uid}` into typed FIFO entries.
 */
export function sanitizeWalletEntriesFromFirestore(raw: unknown): WalletLedgerEntry[] {
  if (!Array.isArray(raw)) return [];
  const clean: WalletLedgerEntry[] = [];
  for (const item of raw.slice(0, 40)) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const id = typeof rec.id === 'string' && rec.id.trim() ? rec.id.trim().slice(0, 80) : '';
    const amount =
      typeof rec.amount === 'number' && Number.isFinite(rec.amount)
        ? Math.max(0, Math.round(rec.amount))
        : 0;
    const remaining =
      typeof rec.remaining === 'number' && Number.isFinite(rec.remaining)
        ? Math.max(0, Math.round(rec.remaining))
        : 0;
    const source: CashBankEntrySource =
      typeof rec.source === 'string' && VALID_WALLET_SOURCES.has(rec.source as CashBankEntrySource)
        ? (rec.source as CashBankEntrySource)
        : 'cashback';
    const createdAt =
      typeof rec.createdAt === 'string' && rec.createdAt.trim()
        ? rec.createdAt.trim().slice(0, 40)
        : new Date().toISOString();
    const expiresAt =
      typeof rec.expiresAt === 'string' && rec.expiresAt.trim()
        ? rec.expiresAt.trim().slice(0, 40)
        : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
    const description =
      typeof rec.description === 'string' ? rec.description.trim().slice(0, 160) : '';
    if (!id || amount <= 0) continue;
    clean.push({
      id,
      amount,
      remaining: Math.min(amount, remaining),
      source,
      createdAt,
      expiresAt,
      description,
    });
  }
  return clean;
}

/**
 * Reads Admin-configured SupperMart Club tiers, cashback rates, high-margin category keys,
 * Founding 500 campaign counter, and Salary-Week Bulk Bonus rules from `settings/clubConfig`.
 */
export async function fetchClubConfig(): Promise<ClubSettingsConfig> {
  try {
    const snap = await getDoc(doc(db, 'settings', 'clubConfig'));
    if (!snap.exists()) return DEFAULT_CLUB_CONFIG;
    const d = snap.data();
    return normalizeClubConfig({
      enabled: typeof d.enabled === 'boolean' ? d.enabled : undefined,
      silverFreeDeliveryDays:
        typeof d.silverIntroFreeDeliveryDays === 'number'
          ? d.silverIntroFreeDeliveryDays
          : typeof d.silverFreeDeliveryDays === 'number'
            ? d.silverFreeDeliveryDays
            : undefined,
      silverIntroMinOrderIqd:
        typeof d.silverIntroMinOrderIqd === 'number' ? d.silverIntroMinOrderIqd : undefined,
      silverRegularMinOrderIqd:
        typeof d.silverRegularMinOrderIqd === 'number' ? d.silverRegularMinOrderIqd : undefined,
      silverCashbackPct:
        typeof d.silverCashbackPct === 'number' ? d.silverCashbackPct : undefined,
      goldPriceIqd:
        typeof d.goldPriceMonthlyIqd === 'number'
          ? d.goldPriceMonthlyIqd
          : typeof d.goldPriceIqd === 'number'
            ? d.goldPriceIqd
            : undefined,
      goldDurationDays:
        typeof d.goldDurationDays === 'number' ? d.goldDurationDays : undefined,
      goldAutoUnlockMonthlySpendIqd:
        typeof d.goldAutoUnlockMonthlySpendIqd === 'number'
          ? d.goldAutoUnlockMonthlySpendIqd
          : undefined,
      goldMinOrderIqd:
        typeof d.goldMinOrderFreeDeliveryIqd === 'number'
          ? d.goldMinOrderFreeDeliveryIqd
          : typeof d.goldMinOrderIqd === 'number'
            ? d.goldMinOrderIqd
            : undefined,
      goldCashbackPct: typeof d.goldCashbackPct === 'number' ? d.goldCashbackPct : undefined,
      goldHighMarginDiscountPct:
        typeof d.goldHighMarginDiscountPct === 'number' ? d.goldHighMarginDiscountPct : undefined,
      platinumPriceIqd:
        typeof d.platinumPriceYearlyIqd === 'number'
          ? d.platinumPriceYearlyIqd
          : typeof d.platinumPriceIqd === 'number'
            ? d.platinumPriceIqd
            : undefined,
      platinumDurationDays:
        typeof d.platinumDurationDays === 'number' ? d.platinumDurationDays : undefined,
      platinumAutoUnlockCumulativeSpendIqd:
        typeof d.platinumAutoUnlockCumulativeSpendIqd === 'number'
          ? d.platinumAutoUnlockCumulativeSpendIqd
          : undefined,
      platinumCashbackPct:
        typeof d.platinumCashbackPct === 'number' ? d.platinumCashbackPct : undefined,
      platinumHighMarginDiscountPct:
        typeof d.platinumHighMarginDiscountPct === 'number'
          ? d.platinumHighMarginDiscountPct
          : undefined,
      highMarginCategoryKeys: Array.isArray(d.highMarginCategoryKeys)
        ? d.highMarginCategoryKeys
        : undefined,
      promoCreditExpiryDays:
        typeof d.promoCreditExpiryDays === 'number' ? d.promoCreditExpiryDays : undefined,
      cashbackCreditExpiryDays:
        typeof d.cashbackExpiryDays === 'number'
          ? d.cashbackExpiryDays
          : typeof d.cashbackCreditExpiryDays === 'number'
            ? d.cashbackCreditExpiryDays
            : undefined,
      founding500Enabled:
        typeof d.founding500Enabled === 'boolean' ? d.founding500Enabled : undefined,
      founding500TotalSpots:
        typeof d.founding500TotalSpots === 'number' ? d.founding500TotalSpots : undefined,
      founding500ClaimedCount:
        typeof d.founding500ClaimedCount === 'number' ? d.founding500ClaimedCount : undefined,
      founding500BonusIqd:
        typeof d.founding500BonusIqd === 'number' ? d.founding500BonusIqd : undefined,
      founding500GoldDays:
        typeof d.founding500GoldDays === 'number' ? d.founding500GoldDays : undefined,
      salaryWeekEnabled:
        typeof d.salaryWeekEnabled === 'boolean' ? d.salaryWeekEnabled : undefined,
      salaryWeekStartDay:
        typeof d.salaryWeekStartDay === 'number' ? d.salaryWeekStartDay : undefined,
      salaryWeekEndDay:
        typeof d.salaryWeekEndDay === 'number' ? d.salaryWeekEndDay : undefined,
      salaryWeekMinOrderIqd:
        typeof d.salaryWeekMinOrderIqd === 'number' ? d.salaryWeekMinOrderIqd : undefined,
      salaryWeekBonusIqd:
        typeof d.salaryWeekBonusIqd === 'number' ? d.salaryWeekBonusIqd : undefined,
      salaryWeekGoldDays:
        typeof d.salaryWeekGoldDays === 'number' ? d.salaryWeekGoldDays : undefined,
      conciergeWhatsAppPhone:
        typeof d.conciergeWhatsappPhone === 'string'
          ? d.conciergeWhatsappPhone
          : typeof d.conciergeWhatsAppPhone === 'string'
            ? d.conciergeWhatsAppPhone
            : undefined,
    });
  } catch {
    return DEFAULT_CLUB_CONFIG;
  }
}

/**
 * Owner-only save for `settings/clubConfig`.
 */
export async function saveClubConfigAdmin(
  actor: AdminActor,
  rawConfig: ClubSettingsConfig
): Promise<ClubSettingsConfig> {
  const path = 'settings/clubConfig';
  const clean = normalizeClubConfig(rawConfig);
  try {
    await setDoc(doc(db, 'settings', 'clubConfig'), {
      enabled: clean.enabled,
      silverIntroFreeDeliveryDays: clean.silverFreeDeliveryDays,
      silverIntroMinOrderIqd: clean.silverIntroMinOrderIqd,
      silverRegularMinOrderIqd: clean.silverRegularMinOrderIqd,
      silverCashbackPct: clean.silverCashbackPct,
      goldPriceMonthlyIqd: clean.goldPriceIqd,
      goldDurationDays: clean.goldDurationDays,
      goldAutoUnlockMonthlySpendIqd: clean.goldAutoUnlockMonthlySpendIqd,
      goldMinOrderFreeDeliveryIqd: clean.goldMinOrderIqd,
      goldCashbackPct: clean.goldCashbackPct,
      goldHighMarginDiscountPct: clean.goldHighMarginDiscountPct,
      platinumPriceYearlyIqd: clean.platinumPriceIqd,
      platinumDurationDays: clean.platinumDurationDays,
      platinumAutoUnlockCumulativeSpendIqd: clean.platinumAutoUnlockCumulativeSpendIqd,
      platinumCashbackPct: clean.platinumCashbackPct,
      platinumHighMarginDiscountPct: clean.platinumHighMarginDiscountPct,
      highMarginCategoryKeys: clean.highMarginCategoryKeys,
      promoCreditExpiryDays: clean.promoCreditExpiryDays,
      cashbackExpiryDays: clean.cashbackCreditExpiryDays,
      founding500Enabled: clean.founding500Enabled,
      founding500TotalSpots: clean.founding500TotalSpots,
      founding500ClaimedCount: clean.founding500ClaimedCount,
      founding500BonusIqd: clean.founding500BonusIqd,
      founding500GoldDays: clean.founding500GoldDays,
      salaryWeekEnabled: clean.salaryWeekEnabled,
      salaryWeekStartDay: clean.salaryWeekStartDay,
      salaryWeekEndDay: clean.salaryWeekEndDay,
      salaryWeekMinOrderIqd: clean.salaryWeekMinOrderIqd,
      salaryWeekBonusIqd: clean.salaryWeekBonusIqd,
      salaryWeekGoldDays: clean.salaryWeekGoldDays,
      conciergeWhatsappPhone: clean.conciergeWhatsAppPhone,
      updatedAt: serverTimestamp(),
    });
    await logAdminAction(
      actor,
      'UPDATE_CLUB_CONFIG',
      'settings',
      'clubConfig',
      `Updated SupperMart Club config (Gold ${clean.goldPriceIqd} IQD, Platinum ${clean.platinumPriceIqd} IQD, Founding 500: ${clean.founding500Enabled ? 'ON' : 'OFF'}, Salary-Week: ${clean.salaryWeekEnabled ? 'ON' : 'OFF'})`,
      {
        enabled: clean.enabled,
        goldPriceMonthlyIqd: clean.goldPriceIqd,
        platinumPriceYearlyIqd: clean.platinumPriceIqd,
        founding500Enabled: clean.founding500Enabled,
        salaryWeekEnabled: clean.salaryWeekEnabled,
      }
    );
    return { ...clean, updatedAtMs: Date.now() };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Grants the Founding 500 Club welcome package to a newly onboarded user if spots remain:
 * - `isFoundingMember = true`
 * - 30-Day Gold Card (`membershipTier = 'gold'`, `membershipExpiry = now + 30d`)
 * - 5,000 IQD Cash Bank entry (`source = 'signup'`, 30-day expiry)
 * Atomically increments `settings/clubConfig.founding500ClaimedCount` if the doc exists.
 */
export async function claimFounding500OnOnboarding(params: {
  uid: string | null;
  profile: UserProfile;
  config?: ClubSettingsConfig;
}): Promise<{
  claimed: boolean;
  bonusIqd: number;
  goldDays: number;
  nextProfile: UserProfile;
}> {
  const { uid, profile } = params;
  const config = params.config ?? (await fetchClubConfig());
  const spotsLeft = getFounding500SpotsRemaining(config);

  if (
    !uid ||
    !auth.currentUser ||
    auth.currentUser.uid !== uid ||
    profile.isFoundingMember ||
    !config.founding500Enabled ||
    spotsLeft <= 0
  ) {
    return { claimed: false, bonusIqd: 0, goldDays: 0, nextProfile: profile };
  }

  const nowMs = Date.now();
  const goldDays = Math.max(1, config.founding500GoldDays);
  const bonusIqd = Math.max(0, Math.round(config.founding500BonusIqd));
  const currentTier = normalizeMembershipTier(profile.membershipTier);
  const nextTier: MembershipTier = currentTier === 'platinum' ? 'platinum' : 'gold';
  const currentExpiryMs = profile.membershipExpiry ? Date.parse(profile.membershipExpiry) : 0;
  const baseExpiryMs = Number.isFinite(currentExpiryMs) && currentExpiryMs > nowMs ? currentExpiryMs : nowMs;
  const nextExpiryIso =
    nextTier === 'platinum' && profile.membershipExpiry
      ? profile.membershipExpiry
      : new Date(baseExpiryMs + goldDays * 24 * 60 * 60 * 1000).toISOString();

  const existingEntries = getEffectiveWalletEntries(profile, nowMs);
  const hasSignupAlready = existingEntries.some((e) => e.id.startsWith('founding500_'));
  if (hasSignupAlready) {
    return { claimed: false, bonusIqd: 0, goldDays: 0, nextProfile: profile };
  }

  const bonusEntry = createWalletLedgerEntry({
    id: `founding500_${uid.slice(0, 12)}_${nowMs}`,
    amount: bonusIqd,
    source: 'signup',
    description: `Founding 500 Club Welcome Bonus (+${bonusIqd.toLocaleString('en-US')} IQD)`,
    config,
    nowMs,
  });

  const nextEntries = pruneWalletEntriesForStorage([...existingEntries, bonusEntry], nowMs);
  const nextBalance = getActiveWalletSummary({ walletEntries: nextEntries }, nowMs, config).availableBalanceIqd;

  const userRef = doc(db, 'users', uid);
  const clubConfigRef = doc(db, 'settings', 'clubConfig');

  try {
    const clubSnap = await getDoc(clubConfigRef).catch(() => null);
    const batch = writeBatch(db);
    batch.update(userRef, {
      isFoundingMember: true,
      membershipTier: nextTier,
      membershipExpiry: nextExpiryIso,
      walletEntries: nextEntries,
      walletBalance: nextBalance,
      updatedAt: serverTimestamp(),
    });
    if (clubSnap && clubSnap.exists()) {
      batch.update(clubConfigRef, {
        founding500ClaimedCount: increment(1),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();

    const nextProfile: UserProfile = {
      ...profile,
      isFoundingMember: true,
      membershipTier: nextTier,
      membershipExpiry: nextExpiryIso,
      walletEntries: nextEntries,
      walletBalance: nextBalance,
    };
    return { claimed: true, bonusIqd, goldDays, nextProfile };
  } catch (err) {
    console.warn('Founding 500 onboarding claim skipped:', err);
    return { claimed: false, bonusIqd: 0, goldDays: 0, nextProfile: profile };
  }
}

/**
 * Atomic delivery Club settlement called when a Driver or Admin marks an order `Delivered`.
 * Idempotently guarded by `order.clubRewardsSettled !== true`.
 * - Updates `monthlySpendIqd`, `monthlySpendKey`, `cumulativeSpendIqd`
 * - Activates paid COD membership upgrade OR auto-unlocks Gold (150k/mo) / Platinum (600k total)
 * - Credits 180-day Cash Bank cashback (`1%`/`3%`/`5%`)
 * - Credits 30-day Salary-Week Bulk Bonus (`+10,000 IQD` + 30-day Free Gold) on qualifying >=100k pantry orders
 * - Marks `platinumMysteryGiftMonth` if order carried a monthly Platinum Mystery Gift
 */
export async function settleOrderClubRewardsOnDelivery(params: {
  order: OrderRecord;
  clubConfig?: ClubSettingsConfig;
}): Promise<{
  settled: boolean;
  cashbackAwardedIqd: number;
  salaryBonusAwardedIqd: number;
  upgradedTier: MembershipTier | null;
  nextTier: MembershipTier;
  nextWalletBalanceIqd: number;
}> {
  const { order } = params;
  if (!order.userId || order.clubRewardsSettled === true || !auth.currentUser) {
    return {
      settled: false,
      cashbackAwardedIqd: 0,
      salaryBonusAwardedIqd: 0,
      upgradedTier: null,
      nextTier: normalizeMembershipTier(order.membershipTierAtOrder),
      nextWalletBalanceIqd: 0,
    };
  }

  const config = params.clubConfig ?? (await fetchClubConfig());
  const orderRef = doc(db, 'orders', order.id);
  const userRef = doc(db, 'users', order.userId);

  try {
    const [freshOrderSnap, userSnap] = await Promise.all([
      getDoc(orderRef),
      getDoc(userRef),
    ]);
    if (freshOrderSnap.exists() && freshOrderSnap.data().clubRewardsSettled === true) {
      return {
        settled: false,
        cashbackAwardedIqd: 0,
        salaryBonusAwardedIqd: 0,
        upgradedTier: null,
        nextTier: normalizeMembershipTier(order.membershipTierAtOrder),
        nextWalletBalanceIqd: 0,
      };
    }

    if (!userSnap.exists()) {
      const b = writeBatch(db);
      b.update(orderRef, { clubRewardsSettled: true, updatedAt: serverTimestamp() });
      await b.commit();
      return {
        settled: false,
        cashbackAwardedIqd: 0,
        salaryBonusAwardedIqd: 0,
        upgradedTier: null,
        nextTier: 'silver',
        nextWalletBalanceIqd: 0,
      };
    }

    const d = userSnap.data();
    const userProfile = {
      uid: order.userId,
      fullName: String(d.fullName || order.customerName || ''),
      phoneDisplay: String(d.phoneDisplay || order.phoneDisplay || ''),
      phoneNormalized: String(d.phoneNormalized || order.phoneNormalized || ''),
      addressText: String(d.addressText || order.addressText || ''),
      buildingNotes: String(d.buildingNotes || order.buildingNotes || ''),
      gps: null,
      language: 'ku',
      cart: [],
      walletBalance: typeof d.walletBalance === 'number' ? Math.max(0, Math.round(d.walletBalance)) : 0,
      walletEntries: sanitizeWalletEntriesFromFirestore(d.walletEntries),
      membershipTier: normalizeMembershipTier(d.membershipTier),
      membershipExpiry: typeof d.membershipExpiry === 'string' ? d.membershipExpiry : null,
      monthlySpendIqd: typeof d.monthlySpendIqd === 'number' ? Math.max(0, Math.round(d.monthlySpendIqd)) : 0,
      monthlySpendKey: typeof d.monthlySpendKey === 'string' ? d.monthlySpendKey : undefined,
      cumulativeSpendIqd:
        typeof d.cumulativeSpendIqd === 'number'
          ? Math.max(0, Math.round(d.cumulativeSpendIqd))
          : typeof d.totalSpentIqd === 'number'
            ? Math.max(0, Math.round(d.totalSpentIqd))
            : 0,
      isFoundingMember: Boolean(d.isFoundingMember),
      platinumMysteryGiftMonth:
        typeof d.platinumMysteryGiftMonth === 'string' ? d.platinumMysteryGiftMonth : null,
      flexOverdue: Boolean(d.flexOverdue),
      flexBalanceOwed: typeof d.flexBalanceOwed === 'number' ? d.flexBalanceOwed : 0,
      flexDueDate: typeof d.flexDueDate === 'string' ? d.flexDueDate : null,
    } as UserProfile;

    const nowMs = Date.now();
    const outcome = computeDeliveredClubRewardsOutcome({
      profile: userProfile,
      order,
      clubConfig: config,
      nowMs,
    });

    const batch = writeBatch(db);
    batch.update(orderRef, {
      clubRewardsSettled: true,
      cashbackCredited: true,
      updatedAt: serverTimestamp(),
    });
    batch.update(userRef, {
      membershipTier: outcome.nextTier,
      membershipExpiry: outcome.nextExpiryIso,
      monthlySpendIqd: outcome.nextMonthlySpendIqd,
      monthlySpendKey: outcome.nextMonthlySpendKey,
      cumulativeSpendIqd: outcome.nextCumulativeSpendIqd,
      platinumMysteryGiftMonth: outcome.nextPlatinumMysteryGiftMonth,
      walletEntries: outcome.updatedWalletEntries,
      walletBalance: outcome.nextWalletBalanceIqd,
      updatedAt: serverTimestamp(),
    });

    if (outcome.cashbackCreditedIqd > 0) {
      batch.set(doc(db, 'cashBankLedger', `club_cb_${order.id}`), {
        userId: order.userId,
        orderId: order.id,
        orderNumber: order.orderNumber,
        type: 'earn',
        amountIqd: outcome.cashbackCreditedIqd,
        balanceAfterIqd: outcome.nextWalletBalanceIqd,
        note: `SupperMart Club Cashback (${order.orderNumber}, 180d expiry)`,
        createdAt: serverTimestamp(),
      });
    }

    if (outcome.salaryWeekBonusCreditedIqd > 0) {
      batch.set(doc(db, 'cashBankLedger', `club_salary_${order.id}`), {
        userId: order.userId,
        orderId: order.id,
        orderNumber: order.orderNumber,
        type: 'salary_bonus',
        amountIqd: outcome.salaryWeekBonusCreditedIqd,
        balanceAfterIqd: outcome.nextWalletBalanceIqd,
        note: `Salary-Week Bulk Bonus (+${outcome.salaryWeekBonusCreditedIqd} IQD + 30d Gold)`,
        createdAt: serverTimestamp(),
      });
    }

    await batch.commit();

    const upgradedTier: MembershipTier | null = outcome.unlockedPlatinumNow
      ? 'platinum'
      : outcome.unlockedGoldNow
        ? 'gold'
        : null;

    return {
      settled: true,
      cashbackAwardedIqd: outcome.cashbackCreditedIqd,
      salaryBonusAwardedIqd: outcome.salaryWeekBonusCreditedIqd,
      upgradedTier,
      nextTier: outcome.nextTier,
      nextWalletBalanceIqd: outcome.nextWalletBalanceIqd,
    };
  } catch (err) {
    console.warn('Club delivery reward settlement deferred:', err);
    return {
      settled: false,
      cashbackAwardedIqd: 0,
      salaryBonusAwardedIqd: 0,
      upgradedTier: null,
      nextTier: normalizeMembershipTier(order.membershipTierAtOrder),
      nextWalletBalanceIqd: 0,
    };
  }
}
