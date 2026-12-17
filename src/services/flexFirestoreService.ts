import {
  doc,
  getDoc,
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
  FlexSettingsConfig,
  OrderRecord,
  UserProfile,
} from '../types/grocery';
import {
  DEFAULT_FLEX_CONFIG,
  computeFlexRepaymentOutcome,
  evaluateUserFlexStatus,
  normalizeFlexConfig,
} from '../utils/flexBnpl';
import {
  DEFAULT_CLUB_CONFIG,
  createWalletLedgerEntry,
  getActiveWalletSummary,
  getEffectiveWalletEntries,
  pruneWalletEntriesForStorage,
} from '../utils/clubEngine';
import { sanitizeWalletEntriesFromFirestore } from './clubFirestoreService';
import {
  logAdminAction,
  type AdminActor,
} from '../admin/services/adminFirestoreService';

/**
 * Reads Admin-configured Flex 70/30 limits, thresholds, digital transfer accounts,
 * and excluded category IDs from `settings/flexConfig`.
 */
export async function fetchFlexConfig(): Promise<FlexSettingsConfig> {
  try {
    const snap = await getDoc(doc(db, 'settings', 'flexConfig'));
    if (!snap.exists()) return DEFAULT_FLEX_CONFIG;
    const d = snap.data();
    return normalizeFlexConfig({
      enabled: typeof d.enabled === 'boolean' ? d.enabled : undefined,
      starterLimitIqd: typeof d.starterLimitIqd === 'number' ? d.starterLimitIqd : undefined,
      upgradedLimitIqd: typeof d.upgradedLimitIqd === 'number' ? d.upgradedLimitIqd : undefined,
      repaymentsForUpgrade:
        typeof d.repaymentsForUpgrade === 'number' ? d.repaymentsForUpgrade : undefined,
      minVerifiedOrders:
        typeof d.minVerifiedOrders === 'number' ? d.minVerifiedOrders : undefined,
      repaymentBonusIqd:
        typeof d.repaymentBonusIqd === 'number' ? d.repaymentBonusIqd : undefined,
      dueDays: typeof d.dueDays === 'number' ? d.dueDays : undefined,
      fibAccount: typeof d.fibAccount === 'string' ? d.fibAccount : undefined,
      fastPayAccount: typeof d.fastPayAccount === 'string' ? d.fastPayAccount : undefined,
      nassWalletAccount: typeof d.nassWalletAccount === 'string' ? d.nassWalletAccount : undefined,
      whatsappVerifyPhone:
        typeof d.whatsappVerifyPhone === 'string' ? d.whatsappVerifyPhone : undefined,
      excludedCategoryIds: Array.isArray(d.excludedCategoryIds)
        ? d.excludedCategoryIds
        : undefined,
    });
  } catch {
    return DEFAULT_FLEX_CONFIG;
  }
}

/**
 * Owner-only save for `settings/flexConfig`.
 */
export async function saveFlexConfigAdmin(
  actor: AdminActor,
  rawConfig: FlexSettingsConfig
): Promise<FlexSettingsConfig> {
  const path = 'settings/flexConfig';
  const clean = normalizeFlexConfig(rawConfig);
  try {
    await setDoc(doc(db, 'settings', 'flexConfig'), {
      enabled: clean.enabled,
      starterLimitIqd: clean.starterLimitIqd,
      upgradedLimitIqd: clean.upgradedLimitIqd,
      repaymentsForUpgrade: clean.repaymentsForUpgrade,
      minVerifiedOrders: clean.minVerifiedOrders,
      repaymentBonusIqd: clean.repaymentBonusIqd,
      dueDays: clean.dueDays,
      fibAccount: clean.fibAccount,
      fastPayAccount: clean.fastPayAccount,
      nassWalletAccount: clean.nassWalletAccount,
      whatsappVerifyPhone: clean.whatsappVerifyPhone,
      excludedCategoryIds: clean.excludedCategoryIds,
      updatedAt: serverTimestamp(),
    });
    await logAdminAction(
      actor,
      'UPDATE_FLEX_CONFIG',
      'settings',
      'flexConfig',
      `Updated Flex 70/30 config (starter ${clean.starterLimitIqd} IQD, upgraded ${clean.upgradedLimitIqd} IQD, bonus ${clean.repaymentBonusIqd} IQD)`,
      {
        enabled: clean.enabled,
        starterLimitIqd: clean.starterLimitIqd,
        upgradedLimitIqd: clean.upgradedLimitIqd,
        repaymentsForUpgrade: clean.repaymentsForUpgrade,
        minVerifiedOrders: clean.minVerifiedOrders,
        repaymentBonusIqd: clean.repaymentBonusIqd,
      }
    );
    return { ...clean, updatedAtMs: Date.now() };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Atomic delivery settlement synced when the driver marks an order `Delivered & Paid`.
 * Guarded by `order.flexLedgerSynced !== true` for idempotency.
 * Updates both `orders/{orderId}` (marking upfront collected & ledger synced) and
 * `users/{userId}` (clearing settled previous debt, awarding on-time Cash Bank bonus &
 * credit limit auto-upgrade, and adding any new 30% deferred tab with a 30-day due date).
 */
export async function recordDriverFlexDeliverySettlement(params: {
  order: OrderRecord;
  orderUpdatePayload: Record<string, unknown>;
  config?: FlexSettingsConfig;
}): Promise<{
  synced: boolean;
  bonusEarnedIqd: number;
  upgradedLimitNow: boolean;
  nextBalanceOwedIqd: number;
}> {
  const { order, orderUpdatePayload } = params;
  const config = params.config ?? DEFAULT_FLEX_CONFIG;
  const orderRef = doc(db, 'orders', order.id);

  const deferred30 = Math.max(0, Math.round(order.flexDeferred30Iqd ?? 0));
  const settledPrev = Math.max(0, Math.round(order.flexSettlePreviousAmountIqd ?? 0));
  const collectNow = Math.max(
    0,
    Math.round(order.flexCollectNowIqd ?? order.codTotal ?? order.grandTotal)
  );
  const hasFlexMutation =
    !order.flexLedgerSynced &&
    Boolean(order.userId) &&
    (order.paymentMethod === 'flex_70_30' || deferred30 > 0 || settledPrev > 0);

  if (!hasFlexMutation || !auth.currentUser) {
    const batch = writeBatch(db);
    batch.update(orderRef, {
      ...orderUpdatePayload,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return {
      synced: false,
      bonusEarnedIqd: 0,
      upgradedLimitNow: false,
      nextBalanceOwedIqd: 0,
    };
  }

  const userRef = doc(db, 'users', order.userId);
  let userSnapData: Record<string, unknown> | null = null;
  try {
    const userSnap = await getDoc(userRef);
    if (userSnap.exists()) {
      userSnapData = userSnap.data() as Record<string, unknown>;
    }
  } catch {
    userSnapData = null;
  }

  const batch = writeBatch(db);
  batch.update(orderRef, {
    ...orderUpdatePayload,
    flexLedgerSynced: true,
    flexUpfrontCollectedIqd: collectNow,
    updatedAt: serverTimestamp(),
  });

  if (!userSnapData) {
    await batch.commit();
    return {
      synced: false,
      bonusEarnedIqd: 0,
      upgradedLimitNow: false,
      nextBalanceOwedIqd: deferred30,
    };
  }

  const existingProfile = {
    uid: order.userId,
    fullName: String(userSnapData.fullName || order.customerName || ''),
    phoneDisplay: String(userSnapData.phoneDisplay || order.phoneDisplay || ''),
    phoneNormalized: String(userSnapData.phoneNormalized || order.phoneNormalized || ''),
    addressText: String(userSnapData.addressText || order.addressText || ''),
    buildingNotes: String(userSnapData.buildingNotes || order.buildingNotes || ''),
    gps: null,
    language: 'ku',
    cart: [],
    isVerified: Boolean(userSnapData.isVerified ?? userSnapData.whatsappVerified),
    whatsappVerified: Boolean(userSnapData.whatsappVerified),
    totalOrders: Number(userSnapData.totalOrders ?? 0),
    completedPaidOrders:
      typeof userSnapData.completedPaidOrders === 'number'
        ? userSnapData.completedPaidOrders
        : Number(userSnapData.totalOrders ?? 0),
    membershipTier:
      userSnapData.membershipTier === 'platinum'
        ? 'platinum'
        : userSnapData.membershipTier === 'gold'
          ? 'gold'
          : 'standard',
    walletBalance: Number(userSnapData.walletBalance ?? 0),
    walletEntries: sanitizeWalletEntriesFromFirestore(userSnapData.walletEntries),
    flexBalanceOwed: Number(userSnapData.flexBalanceOwed ?? 0),
    flexDueDate:
      typeof userSnapData.flexDueDate === 'string' ? userSnapData.flexDueDate : null,
    flexOnTimeRepayments: Number(userSnapData.flexOnTimeRepayments ?? 0),
    flexLateRepayments: Number(userSnapData.flexLateRepayments ?? 0),
    flexCreditLimit:
      typeof userSnapData.flexCreditLimit === 'number'
        ? userSnapData.flexCreditLimit
        : undefined,
    flexOverdue: Boolean(userSnapData.flexOverdue),
  } as UserProfile;

  const nowMs = Date.now();
  const outcome = computeFlexRepaymentOutcome({
    profile: existingProfile,
    repaidAmountIqd: settledPrev,
    newDeferred30Iqd: deferred30,
    config,
    nowMs,
  });

  let nextWalletEntries = getEffectiveWalletEntries(existingProfile, nowMs);
  let nextWalletBalanceIqd = outcome.nextWalletBalanceIqd;
  if (outcome.bonusEarnedIqd > 0) {
    const bonusEntry = createWalletLedgerEntry({
      id: `bnpl_bonus_${order.id}`,
      amount: outcome.bonusEarnedIqd,
      source: 'bnpl_bonus',
      description: `SupperMart Flex On-Time Settlement Bonus (${order.orderNumber})`,
      config: DEFAULT_CLUB_CONFIG,
      nowMs,
    });
    nextWalletEntries = pruneWalletEntriesForStorage([...nextWalletEntries, bonusEntry], nowMs);
    nextWalletBalanceIqd = getActiveWalletSummary(
      { walletEntries: nextWalletEntries },
      nowMs
    ).availableBalanceIqd;
  }

  const nextCompletedPaidOrders = Math.max(
    existingProfile.completedPaidOrders ?? 0,
    (existingProfile.totalOrders ?? 0) + 1
  );
  const reEvaluated = evaluateUserFlexStatus(
    {
      ...existingProfile,
      completedPaidOrders: nextCompletedPaidOrders,
      flexBalanceOwed: outcome.nextBalanceOwedIqd,
      flexDueDate: outcome.nextDueDate,
      flexOnTimeRepayments: outcome.nextOnTimeRepayments,
      flexLateRepayments: outcome.nextLateRepayments,
      flexCreditLimit: outcome.nextCreditLimitIqd,
      flexOverdue: outcome.nextOverdue,
    },
    config,
    nowMs
  );

  batch.update(userRef, {
    flexBalanceOwed: outcome.nextBalanceOwedIqd,
    flexDueDate: outcome.nextDueDate,
    flexOnTimeRepayments: outcome.nextOnTimeRepayments,
    flexLateRepayments: outcome.nextLateRepayments,
    flexCreditLimit: outcome.nextCreditLimitIqd,
    flexOverdue: outcome.nextOverdue,
    flexEligible: reEvaluated.flexEligible,
    walletBalance: nextWalletBalanceIqd,
    ...(outcome.bonusEarnedIqd > 0 ? { walletEntries: nextWalletEntries } : {}),
    updatedAt: serverTimestamp(),
  });

  if (outcome.bonusEarnedIqd > 0) {
    batch.set(doc(db, 'cashBankLedger', `flex_bonus_${order.id}`), {
      userId: order.userId,
      orderId: order.id,
      orderNumber: order.orderNumber,
      type: 'flex_repayment_bonus',
      amountIqd: outcome.bonusEarnedIqd,
      balanceAfterIqd: nextWalletBalanceIqd,
      note: `SupperMart Flex On-Time Settlement Bonus (+${outcome.bonusEarnedIqd} IQD)`,
      createdAt: serverTimestamp(),
    });
  }

  await batch.commit();
  return {
    synced: true,
    bonusEarnedIqd: outcome.bonusEarnedIqd,
    upgradedLimitNow: outcome.upgradedLimitNow,
    nextBalanceOwedIqd: outcome.nextBalanceOwedIqd,
  };
}

/**
 * Admin 1-Click "Mark Repaid" action for digital transfers (FIB / FastPay / NassWallet)
 * or direct cash settlements.
 * Atomically clears balance, unlocks account, increments on-time count if on/before due date,
 * auto-upgrades credit limit (15,000 -> 35,000 IQD), credits Cash Bank bonus if on time,
 * writes a Cash Bank ledger record, and logs an immutable Admin audit trail entry.
 */
export async function markUserFlexRepaidAdmin(params: {
  actor: AdminActor;
  user: UserProfile;
  config?: FlexSettingsConfig;
  note?: string;
}): Promise<{
  wasOnTime: boolean;
  bonusEarnedIqd: number;
  upgradedLimitNow: boolean;
  nextCreditLimitIqd: number;
  nextWalletBalanceIqd: number;
}> {
  const { actor, user } = params;
  const config = params.config ?? DEFAULT_FLEX_CONFIG;
  const owed = Math.max(0, Math.round(user.flexBalanceOwed ?? 0));
  if (owed <= 0) {
    return {
      wasOnTime: false,
      bonusEarnedIqd: 0,
      upgradedLimitNow: false,
      nextCreditLimitIqd: user.flexCreditLimit ?? config.starterLimitIqd,
      nextWalletBalanceIqd: user.walletBalance ?? 0,
    };
  }

  const nowMs = Date.now();
  const outcome = computeFlexRepaymentOutcome({
    profile: user,
    repaidAmountIqd: owed,
    newDeferred30Iqd: 0,
    config,
    nowMs,
  });

  const reEvaluated = evaluateUserFlexStatus(
    {
      ...user,
      flexBalanceOwed: 0,
      flexDueDate: null,
      flexOnTimeRepayments: outcome.nextOnTimeRepayments,
      flexLateRepayments: outcome.nextLateRepayments,
      flexCreditLimit: outcome.nextCreditLimitIqd,
      flexOverdue: false,
    },
    config,
    nowMs
  );

  let nextWalletEntries = getEffectiveWalletEntries(user, nowMs);
  let nextWalletBalanceIqd = outcome.nextWalletBalanceIqd;
  if (outcome.bonusEarnedIqd > 0) {
    const bonusEntry = createWalletLedgerEntry({
      id: `bnpl_admin_bonus_${user.uid.slice(0, 12)}_${nowMs}`,
      amount: outcome.bonusEarnedIqd,
      source: 'bnpl_bonus',
      description:
        params.note?.trim().slice(0, 140) ||
        `SupperMart Flex On-Time Repayment Bonus (+${outcome.bonusEarnedIqd} IQD)`,
      config: DEFAULT_CLUB_CONFIG,
      nowMs,
    });
    nextWalletEntries = pruneWalletEntriesForStorage([...nextWalletEntries, bonusEntry], nowMs);
    nextWalletBalanceIqd = getActiveWalletSummary(
      { walletEntries: nextWalletEntries },
      nowMs
    ).availableBalanceIqd;
  }

  const userPath = `users/${user.uid}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', user.uid), {
      flexBalanceOwed: 0,
      flexDueDate: null,
      flexOverdue: false,
      flexOnTimeRepayments: outcome.nextOnTimeRepayments,
      flexLateRepayments: outcome.nextLateRepayments,
      flexCreditLimit: outcome.nextCreditLimitIqd,
      flexEligible: reEvaluated.flexEligible,
      walletBalance: nextWalletBalanceIqd,
      ...(outcome.bonusEarnedIqd > 0 ? { walletEntries: nextWalletEntries } : {}),
      updatedAt: serverTimestamp(),
    });

    if (outcome.bonusEarnedIqd > 0) {
      batch.set(
        doc(db, 'cashBankLedger', `flex_admin_bonus_${user.uid}_${nowMs}`),
        {
          userId: user.uid,
          type: 'flex_repayment_bonus',
          amountIqd: outcome.bonusEarnedIqd,
          balanceAfterIqd: nextWalletBalanceIqd,
          note:
            params.note?.trim().slice(0, 220) ||
            `SupperMart Flex On-Time Repayment Bonus (+${outcome.bonusEarnedIqd} IQD)`,
          createdAt: serverTimestamp(),
        }
      );
    }

    await batch.commit();

    await logAdminAction(
      actor,
      'FLEX_MARK_REPAID',
      'users',
      user.uid,
      `Marked ${owed.toLocaleString('en-US')} IQD Flex balance repaid for ${user.fullName || user.uid} (${
        outcome.wasOnTime ? `On-time · +${outcome.bonusEarnedIqd} IQD Cash Bank` : 'Late · no bonus'
      }${outcome.upgradedLimitNow ? ` · Limit upgraded to ${outcome.nextCreditLimitIqd} IQD` : ''})`,
      {
        repaidIqd: owed,
        wasOnTime: outcome.wasOnTime,
        bonusEarnedIqd: outcome.bonusEarnedIqd,
        nextCreditLimitIqd: outcome.nextCreditLimitIqd,
        nextOnTimeRepayments: outcome.nextOnTimeRepayments,
      }
    );

    return {
      wasOnTime: outcome.wasOnTime,
      bonusEarnedIqd: outcome.bonusEarnedIqd,
      upgradedLimitNow: outcome.upgradedLimitNow,
      nextCreditLimitIqd: outcome.nextCreditLimitIqd,
      nextWalletBalanceIqd,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}
