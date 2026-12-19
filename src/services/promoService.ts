import {
  collection,
  doc,
  getDoc,
  getDocs,
  increment,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import type {
  OrderRecord,
  PromoMonthlyStatRecord,
  PromoPayoutRecord,
  PromoPayoutStatus,
  PromoRulesConfig,
  PromoterBuyerStat,
  PromoterRateMode,
  PromoterRecord,
} from '../types/grocery';
import { DEFAULT_PROMO_RULES, roundTo250 } from '../utils/pricingEngine';
import type { AdminActor } from '../admin/services/adminFirestoreService';
import { logAdminAction } from '../admin/services/adminFirestoreService';

// ============================================================================
// PURE AFFILIATE / TOP PERSON PROMO ENGINE (UNIT-TESTABLE)
// ============================================================================

export function normalizePromoterCode(raw: string): string {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '')
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 24);
}

export function normalizePhoneDigits(raw: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('00964')) return digits.slice(2);
  if (digits.startsWith('964')) return digits;
  if (digits.startsWith('07') && digits.length === 11) {
    return `964${digits.slice(1)}`;
  }
  if (digits.startsWith('7') && digits.length === 10) {
    return `964${digits}`;
  }
  return digits;
}

export function getMonthKey(ms: number = Date.now()): string {
  const d = new Date(ms);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

/**
 * Computes the effective IQD payout rate per qualified monthly buyer for a promoter.
 */
export function computePromoterRateIqd(
  promoter: Pick<PromoterRecord, 'rateMode' | 'customRateIqd'>,
  qualifiedBuyerCount: number,
  rules: PromoRulesConfig = DEFAULT_PROMO_RULES
): number {
  switch (promoter.rateMode) {
    case 'fixed_250':
      return Math.max(0, rules.baseRewardPerPersonIqd || 250);
    case 'fixed_500':
      return Math.max(0, rules.topRewardPerPersonIqd || 500);
    case 'custom':
      return Math.max(0, roundTo250(Number(promoter.customRateIqd) || 0));
    case 'auto_tier':
    default:
      return qualifiedBuyerCount >= Math.max(1, rules.topTierMinBuyers || 50)
        ? Math.max(0, rules.topRewardPerPersonIqd || 500)
        : Math.max(0, rules.baseRewardPerPersonIqd || 250);
  }
}

export function isSelfReferralForPromoter(
  promoter: Pick<PromoterRecord, 'phoneNormalized' | 'phone' | 'customerUid'>,
  customer: { uid?: string | null; phone?: string | null }
): boolean {
  if (
    promoter.customerUid &&
    customer.uid &&
    promoter.customerUid === customer.uid
  ) {
    return true;
  }
  const pDigits = normalizePhoneDigits(promoter.phoneNormalized || promoter.phone);
  const cDigits = normalizePhoneDigits(customer.phone || '');
  if (pDigits && cDigits && pDigits === cDigits) {
    return true;
  }
  return false;
}

export interface EvaluateOrderForPromoterInput {
  currentStat: PromoMonthlyStatRecord | null;
  order: Pick<
    OrderRecord,
    | 'id'
    | 'status'
    | 'promoCode'
    | 'userId'
    | 'customerName'
    | 'phoneDisplay'
    | 'phoneNormalized'
    | 'grandTotal'
    | 'subtotal'
    | 'deliveredAtMs'
    | 'createdAtMs'
  >;
  promoter: PromoterRecord;
  rules?: PromoRulesConfig;
}

export interface EvaluateOrderForPromoterResult {
  changed: boolean;
  reason?:
    | 'not_delivered'
    | 'promoter_inactive'
    | 'code_mismatch'
    | 'self_referral'
    | 'already_processed';
  nextStat: PromoMonthlyStatRecord | null;
}

/**
 * Pure deterministic reducer updating a promoter's monthly ledger when an order is Delivered.
 * - Counts ONLY `status === 'Delivered'` orders.
 * - Blocks self-referrals (matching phone or UID).
 * - Prevents duplicate counting of the same `order.id`.
 * - Tracks unique buyers keyed by normalized phone (fallback: uid).
 * - Marks buyer `qualified: true` once cumulative monthly delivered spend >= `minMonthlyOrderIqd` (30,000 IQD).
 * - Each unique buyer is counted AT MOST ONCE per calendar month.
 */
export function evaluateDeliveredOrderForPromoter(
  input: EvaluateOrderForPromoterInput
): EvaluateOrderForPromoterResult {
  const rules = input.rules ?? DEFAULT_PROMO_RULES;
  const { order, promoter } = input;

  if (order.status !== 'Delivered') {
    return { changed: false, reason: 'not_delivered', nextStat: input.currentStat };
  }
  if (!promoter.active) {
    return {
      changed: false,
      reason: 'promoter_inactive',
      nextStat: input.currentStat,
    };
  }

  const normOrderCode = normalizePromoterCode(order.promoCode || '');
  const normPromoterCode = normalizePromoterCode(promoter.code);
  if (!normOrderCode || normOrderCode !== normPromoterCode) {
    return { changed: false, reason: 'code_mismatch', nextStat: input.currentStat };
  }

  if (
    isSelfReferralForPromoter(promoter, {
      uid: order.userId,
      phone: order.phoneNormalized || order.phoneDisplay,
    })
  ) {
    return { changed: false, reason: 'self_referral', nextStat: input.currentStat };
  }

  const orderTimeMs = order.deliveredAtMs || order.createdAtMs || Date.now();
  const monthKey = getMonthKey(orderTimeMs);
  const statId = `${normPromoterCode}_${monthKey}`;

  const existing: PromoMonthlyStatRecord = input.currentStat ?? {
    id: statId,
    code: normPromoterCode,
    monthKey,
    buyers: {},
    processedOrderIds: [],
    totalInvitedBuyers: 0,
    qualifiedBuyerCount: 0,
    totalDeliveredRevenueIqd: 0,
    effectiveRateIqd: computePromoterRateIqd(promoter, 0, rules),
    calculatedEarningsIqd: 0,
    updatedAtMs: Date.now(),
  };

  const processed = new Set(existing.processedOrderIds || []);
  if (processed.has(order.id)) {
    return {
      changed: false,
      reason: 'already_processed',
      nextStat: existing,
    };
  }
  processed.add(order.id);

  const buyerPhoneDigits = normalizePhoneDigits(
    order.phoneNormalized || order.phoneDisplay
  );
  const buyerKey = buyerPhoneDigits
    ? `p_${buyerPhoneDigits}`
    : `u_${order.userId || order.id}`;

  const orderSpendIqd = Math.max(
    0,
    Number(order.grandTotal || order.subtotal || 0)
  );
  const minMonthly = Math.max(1000, rules.minMonthlyOrderIqd || 30000);

  const buyers: Record<string, PromoterBuyerStat> = { ...(existing.buyers || {}) };
  const prevBuyer = buyers[buyerKey];
  const nextTotalDelivered = (prevBuyer?.totalDeliveredIqd || 0) + orderSpendIqd;

  buyers[buyerKey] = {
    key: buyerKey,
    name: order.customerName || prevBuyer?.name || 'Suppermart Customer',
    phone: order.phoneDisplay || prevBuyer?.phone || '',
    uid: order.userId || prevBuyer?.uid || null,
    totalDeliveredIqd: nextTotalDelivered,
    orderCount: (prevBuyer?.orderCount || 0) + 1,
    qualified: nextTotalDelivered >= minMonthly,
    lastOrderId: order.id,
    lastOrderAtMs: orderTimeMs,
  };

  const buyerValues = Object.values(buyers);
  const totalInvitedBuyers = buyerValues.length;
  const qualifiedBuyerCount = buyerValues.filter((b) => b.qualified).length;
  const totalDeliveredRevenueIqd = buyerValues.reduce(
    (sum, b) => sum + b.totalDeliveredIqd,
    0
  );
  const effectiveRateIqd = computePromoterRateIqd(
    promoter,
    qualifiedBuyerCount,
    rules
  );
  const calculatedEarningsIqd = qualifiedBuyerCount * effectiveRateIqd;

  return {
    changed: true,
    nextStat: {
      id: statId,
      code: normPromoterCode,
      monthKey,
      buyers,
      processedOrderIds: Array.from(processed),
      totalInvitedBuyers,
      qualifiedBuyerCount,
      totalDeliveredRevenueIqd,
      effectiveRateIqd,
      calculatedEarningsIqd,
      updatedAtMs: Date.now(),
    },
  };
}

export interface PromoterLeaderboardRow {
  rank: number;
  promoter: PromoterRecord;
  monthKey: string;
  totalInvitedBuyers: number;
  qualifiedBuyerCount: number;
  totalDeliveredRevenueIqd: number;
  effectiveRateIqd: number;
  calculatedEarningsIqd: number;
  buyers: PromoterBuyerStat[];
  payout: PromoPayoutRecord | null;
  payoutStatus: PromoPayoutStatus;
}

export function rankPromoterLeaderboard(
  promoters: PromoterRecord[],
  statsByCode: Map<string, PromoMonthlyStatRecord>,
  payoutsByCode: Map<string, PromoPayoutRecord>,
  monthKey: string,
  rules: PromoRulesConfig = DEFAULT_PROMO_RULES
): PromoterLeaderboardRow[] {
  const rows = promoters.map((promoter) => {
    const stat = statsByCode.get(promoter.code) || null;
    const payout = payoutsByCode.get(promoter.code) || null;
    const qualifiedBuyerCount = stat?.qualifiedBuyerCount || 0;
    const totalInvitedBuyers = stat?.totalInvitedBuyers || 0;
    const totalDeliveredRevenueIqd = stat?.totalDeliveredRevenueIqd || 0;
    const effectiveRateIqd = computePromoterRateIqd(
      promoter,
      qualifiedBuyerCount,
      rules
    );
    const calculatedEarningsIqd = qualifiedBuyerCount * effectiveRateIqd;
    const buyers = stat ? Object.values(stat.buyers || {}) : [];
    buyers.sort((a, b) => b.totalDeliveredIqd - a.totalDeliveredIqd);

    return {
      rank: 0,
      promoter,
      monthKey,
      totalInvitedBuyers,
      qualifiedBuyerCount,
      totalDeliveredRevenueIqd,
      effectiveRateIqd,
      calculatedEarningsIqd,
      buyers,
      payout,
      payoutStatus: payout?.status || 'pending',
    };
  });

  rows.sort((a, b) => {
    if (b.qualifiedBuyerCount !== a.qualifiedBuyerCount) {
      return b.qualifiedBuyerCount - a.qualifiedBuyerCount;
    }
    if (b.totalDeliveredRevenueIqd !== a.totalDeliveredRevenueIqd) {
      return b.totalDeliveredRevenueIqd - a.totalDeliveredRevenueIqd;
    }
    return b.totalInvitedBuyers - a.totalInvitedBuyers;
  });

  return rows.map((row, idx) => ({ ...row, rank: idx + 1 }));
}

// ============================================================================
// FIRESTORE OPERATIONS & ATOMIC TRANSACTIONS
// ============================================================================

function toMillis(val: unknown): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (
    val &&
    typeof val === 'object' &&
    'toMillis' in val &&
    typeof (val as { toMillis?: unknown }).toMillis === 'function'
  ) {
    return (val as { toMillis: () => number }).toMillis();
  }
  return Date.now();
}

function normalizePromoterDoc(
  id: string,
  data: Record<string, unknown>
): PromoterRecord {
  const rawMode = String(data.rateMode || 'auto_tier');
  const rateMode: PromoterRateMode =
    rawMode === 'fixed_250' ||
    rawMode === 'fixed_500' ||
    rawMode === 'custom'
      ? rawMode
      : 'auto_tier';

  return {
    code: normalizePromoterCode(String(data.code || id)),
    fullName: String(data.fullName || id),
    phone: String(data.phone || ''),
    phoneNormalized: normalizePhoneDigits(
      String(data.phoneNormalized || data.phone || '')
    ),
    customerUid:
      typeof data.customerUid === 'string' && data.customerUid.trim()
        ? data.customerUid.trim()
        : null,
    rateMode,
    customRateIqd:
      typeof data.customRateIqd === 'number' ? data.customRateIqd : null,
    active: Boolean(data.active ?? true),
    notes: typeof data.notes === 'string' ? data.notes : '',
    createdAtMs: toMillis(data.createdAtMs ?? data.createdAt),
    updatedAtMs: toMillis(data.updatedAtMs ?? data.updatedAt),
  };
}

/**
 * Single-document lookup for checkout/profile promo code validation (`promoters/{CODE}`).
 */
export async function lookupActivePromoter(
  rawCode: string
): Promise<PromoterRecord | null> {
  const code = normalizePromoterCode(rawCode);
  if (!code || code.length < 3) return null;
  try {
    const snap = await getDoc(doc(db, 'promoters', code));
    if (!snap.exists()) return null;
    const rec = normalizePromoterDoc(
      snap.id,
      snap.data() as Record<string, unknown>
    );
    return rec.active ? rec : null;
  } catch {
    return null;
  }
}

export type BindPromoterCodeResult =
  | { ok: true; promoter: PromoterRecord }
  | { ok: false; reason: 'empty' | 'not_found' | 'self_referral' | 'already_bound' | 'error' };

/**
 * Validates and binds a Top Person Promoter code once onto a customer's profile.
 */
export async function bindCustomerPromoterCode(params: {
  uid: string | null;
  customerPhone: string;
  rawCode: string;
  existingBoundCode?: string | null;
}): Promise<BindPromoterCodeResult> {
  const code = normalizePromoterCode(params.rawCode);
  if (!code || code.length < 3) {
    return { ok: false, reason: 'empty' };
  }
  if (
    params.existingBoundCode &&
    normalizePromoterCode(params.existingBoundCode) !== code
  ) {
    return { ok: false, reason: 'already_bound' };
  }

  const promoter = await lookupActivePromoter(code);
  if (!promoter) {
    return { ok: false, reason: 'not_found' };
  }

  if (
    isSelfReferralForPromoter(promoter, {
      uid: params.uid,
      phone: params.customerPhone,
    })
  ) {
    return { ok: false, reason: 'self_referral' };
  }

  if (params.uid) {
    try {
      const userRef = doc(db, 'users', params.uid);
      const userSnap = await getDoc(userRef);
      if (userSnap.exists()) {
        const existing = userSnap.data()?.referredByPromoCode;
        if (!existing) {
          await updateDoc(userRef, {
            referredByPromoCode: promoter.code,
            updatedAt: serverTimestamp(),
          });
        }
      }
      const custRef = doc(db, 'customers', params.uid);
      const custSnap = await getDoc(custRef);
      if (custSnap.exists() && !custSnap.data()?.referredByPromoCode) {
        await updateDoc(custRef, {
          referredByPromoCode: promoter.code,
          updatedAt: serverTimestamp(),
        });
      }
    } catch {
      // non-fatal; order will still carry promoCode directly
    }
  }

  return { ok: true, promoter };
}

/**
 * Atomically updates `promoMonthlyStats/{CODE}_{YYYY-MM}` when an order transitions to `Delivered`.
 * Called from DriverApp AND AdminApp order delivery transitions.
 */
export async function recordDeliveredPromoOrder(
  order: OrderRecord,
  rulesOverride?: PromoRulesConfig
): Promise<boolean> {
  const code = normalizePromoterCode(order.promoCode || '');
  if (!code || order.status !== 'Delivered') return false;

  try {
    const promoterSnap = await getDoc(doc(db, 'promoters', code));
    if (!promoterSnap.exists()) return false;
    const promoter = normalizePromoterDoc(
      promoterSnap.id,
      promoterSnap.data() as Record<string, unknown>
    );
    if (!promoter.active) return false;

    let rules = rulesOverride ?? DEFAULT_PROMO_RULES;
    if (!rulesOverride) {
      try {
        const cfgSnap = await getDoc(doc(db, 'settings', 'storeConfig'));
        if (cfgSnap.exists() && cfgSnap.data()?.promoRules) {
          rules = {
            ...DEFAULT_PROMO_RULES,
            ...(cfgSnap.data()?.promoRules as Partial<PromoRulesConfig>),
          };
        }
      } catch {
        // use defaults
      }
    }

    const monthKey = getMonthKey(
      order.deliveredAtMs || order.createdAtMs || Date.now()
    );
    const statRef = doc(db, 'promoMonthlyStats', `${code}_${monthKey}`);

    const updated = await runTransaction(db, async (tx) => {
      const statSnap = await tx.get(statRef);
      const currentStat = statSnap.exists()
        ? (statSnap.data() as PromoMonthlyStatRecord)
        : null;

      const evaluated = evaluateDeliveredOrderForPromoter({
        currentStat,
        order,
        promoter,
        rules,
      });

      if (!evaluated.changed || !evaluated.nextStat) {
        return false;
      }

      tx.set(
        statRef,
        {
          ...evaluated.nextStat,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      return true;
    });

    return updated;
  } catch (err) {
    console.warn('[TopPersonPromo] Non-fatal delivered order sync error:', err);
    return false;
  }
}

// ============================================================================
// ADMIN CRUD, BACKFILL RECALCULATION & ATOMIC PAYOUT SETTLEMENT
// ============================================================================

export async function fetchAllPromotersAdmin(): Promise<PromoterRecord[]> {
  const snap = await getDocs(collection(db, 'promoters'));
  return snap.docs
    .map((d) => normalizePromoterDoc(d.id, d.data() as Record<string, unknown>))
    .sort((a, b) => b.createdAtMs - a.createdAtMs);
}

export async function savePromoterAdmin(
  actor: AdminActor,
  input: {
    code: string;
    fullName: string;
    phone: string;
    customerUid?: string | null;
    rateMode: PromoterRateMode;
    customRateIqd?: number | null;
    active: boolean;
    notes?: string;
  }
): Promise<PromoterRecord> {
  const code = normalizePromoterCode(input.code);
  if (!code || code.length < 3) {
    throw new Error('Promo code must be at least 3 alphanumeric characters.');
  }
  const now = Date.now();
  const record: PromoterRecord = {
    code,
    fullName: input.fullName.trim().slice(0, 100),
    phone: input.phone.trim().slice(0, 32),
    phoneNormalized: normalizePhoneDigits(input.phone),
    customerUid: input.customerUid?.trim() || null,
    rateMode: input.rateMode,
    customRateIqd:
      input.rateMode === 'custom'
        ? Math.max(0, roundTo250(Number(input.customRateIqd) || 0))
        : null,
    active: Boolean(input.active),
    notes: (input.notes || '').trim().slice(0, 240),
    createdAtMs: now,
    updatedAtMs: now,
  };

  await setDoc(
    doc(db, 'promoters', code),
    {
      ...record,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );

  await logAdminAction(
    actor,
    'save_promoter',
    'promoters',
    code,
    `Saved Top Person Promoter ${record.fullName} (${code})`,
    {
      code,
      rateMode: record.rateMode,
      active: record.active,
    }
  );

  return record;
}

export async function togglePromoterActiveAdmin(
  actor: AdminActor,
  code: string,
  active: boolean
): Promise<void> {
  const norm = normalizePromoterCode(code);
  await updateDoc(doc(db, 'promoters', norm), {
    active,
    updatedAtMs: Date.now(),
    updatedAt: serverTimestamp(),
  });
  await logAdminAction(
    actor,
    'toggle_promoter_active',
    'promoters',
    norm,
    `${active ? 'Activated' : 'Paused'} promoter ${norm}`,
    { active }
  );
}

export async function fetchPromoMonthBundleAdmin(monthKey: string): Promise<{
  promoters: PromoterRecord[];
  statsByCode: Map<string, PromoMonthlyStatRecord>;
  payoutsByCode: Map<string, PromoPayoutRecord>;
}> {
  const [promoters, statsSnap, payoutsSnap] = await Promise.all([
    fetchAllPromotersAdmin(),
    getDocs(
      query(
        collection(db, 'promoMonthlyStats'),
        where('monthKey', '==', monthKey)
      )
    ),
    getDocs(
      query(collection(db, 'promoPayouts'), where('monthKey', '==', monthKey))
    ),
  ]);

  const statsByCode = new Map<string, PromoMonthlyStatRecord>();
  statsSnap.forEach((d) => {
    const data = d.data() as PromoMonthlyStatRecord;
    if (data.code) {
      statsByCode.set(normalizePromoterCode(data.code), { ...data, id: d.id });
    }
  });

  const payoutsByCode = new Map<string, PromoPayoutRecord>();
  payoutsSnap.forEach((d) => {
    const data = d.data() as PromoPayoutRecord;
    if (data.code) {
      payoutsByCode.set(normalizePromoterCode(data.code), { ...data, id: d.id });
    }
  });

  return { promoters, statsByCode, payoutsByCode };
}

/**
 * Fallback backfill sync: recalculates `promoMonthlyStats/{CODE}_{monthKey}` from all Delivered `orders`
 * matching `monthKey`, writing cleanly in a single Firestore batch.
 */
export async function recalculateMonthStats(
  actor: AdminActor,
  monthKey: string,
  orders: OrderRecord[],
  promoters: PromoterRecord[],
  rules: PromoRulesConfig = DEFAULT_PROMO_RULES
): Promise<number> {
  const promoterMap = new Map(promoters.map((p) => [p.code, p]));
  const computed = new Map<string, PromoMonthlyStatRecord>();

  for (const order of orders) {
    if (order.status !== 'Delivered') continue;
    const code = normalizePromoterCode(order.promoCode || '');
    if (!code) continue;
    const promoter = promoterMap.get(code);
    if (!promoter) continue;

    const orderMonth = getMonthKey(
      order.deliveredAtMs || order.createdAtMs || Date.now()
    );
    if (orderMonth !== monthKey) continue;

    const prev = computed.get(code) ?? null;
    const res = evaluateDeliveredOrderForPromoter({
      currentStat: prev,
      order,
      promoter: { ...promoter, active: true }, // backfill honors historical delivered orders
      rules,
    });
    if (res.changed && res.nextStat) {
      computed.set(code, res.nextStat);
    }
  }

  const batch = writeBatch(db);
  let written = 0;
  for (const stat of computed.values()) {
    batch.set(doc(db, 'promoMonthlyStats', stat.id), {
      ...stat,
      updatedAt: serverTimestamp(),
    });
    written += 1;
  }
  if (written > 0) {
    await batch.commit();
  }

  await logAdminAction(
    actor,
    'recalculate_promo_month_stats',
    'promoMonthlyStats',
    monthKey,
    `Synced ${written} promoter monthly ledgers for ${monthKey}`,
    { monthKey, written }
  );

  return written;
}

/**
 * Atomically settles a promoter's monthly payout via `runTransaction`.
 * Prevents double settlement. If `method === 'credited_cashbank'`, atomically increments
 * the promoter's Cash Bank wallet (`users/{uid}.walletBalance` + `customers/{uid}.cashBankBalance`)
 * and logs an immutable audit entry in `cashBankTransactions` and `cashBankLedger`.
 */
export async function settlePromoterMonth(
  actor: AdminActor,
  params: {
    promoter: PromoterRecord;
    monthKey: string;
    qualifiedBuyerCount: number;
    ratePerPersonIqd: number;
    amountIqd: number;
    method: 'paid_cash' | 'credited_cashbank';
    note?: string;
  }
): Promise<PromoPayoutRecord> {
  const code = normalizePromoterCode(params.promoter.code);
  const payoutId = `${code}_${params.monthKey}`;
  const payoutRef = doc(db, 'promoPayouts', payoutId);
  const nowMs = Date.now();

  if (params.amountIqd <= 0) {
    throw new Error('Payout amount must be greater than 0 IQD.');
  }

  if (params.method === 'credited_cashbank' && !params.promoter.customerUid) {
    throw new Error(
      'Link a Suppermart customer UID to this promoter before crediting Cash Bank, or use Mark Paid (Cash).'
    );
  }

  const payoutRecord = await runTransaction(db, async (tx) => {
    const existingPayout = await tx.get(payoutRef);
    if (existingPayout.exists()) {
      const existingStatus = existingPayout.data()?.status;
      if (
        existingStatus === 'paid_cash' ||
        existingStatus === 'credited_cashbank'
      ) {
        throw new Error('ALREADY_SETTLED');
      }
    }

    let userSnapExists = false;
    let customerSnapExists = false;
    let currentWalletBalance = 0;
    const uid = params.promoter.customerUid || null;
    const userRef = uid ? doc(db, 'users', uid) : null;
    const custRef = uid ? doc(db, 'customers', uid) : null;

    if (params.method === 'credited_cashbank' && userRef && custRef) {
      const [uSnap, cSnap] = await Promise.all([
        tx.get(userRef),
        tx.get(custRef),
      ]);
      userSnapExists = uSnap.exists();
      customerSnapExists = cSnap.exists();
      if (!userSnapExists && !customerSnapExists) {
        throw new Error('CUSTOMER_ACCOUNT_NOT_FOUND');
      }
      const uData = uSnap.exists() ? uSnap.data() : null;
      const cData = cSnap.exists() ? cSnap.data() : null;
      currentWalletBalance = Number(
        uData?.walletBalance ??
          uData?.cashBankBalance ??
          cData?.cashBankBalance ??
          0
      );
      if (!Number.isFinite(currentWalletBalance) || currentWalletBalance < 0) {
        currentWalletBalance = 0;
      }
    }

    const record: PromoPayoutRecord = {
      id: payoutId,
      code,
      monthKey: params.monthKey,
      promoterName: params.promoter.fullName,
      promoterPhone: params.promoter.phone,
      customerUid: uid,
      qualifiedBuyerCount: params.qualifiedBuyerCount,
      ratePerPersonIqd: params.ratePerPersonIqd,
      amountIqd: params.amountIqd,
      status: params.method,
      settledAtMs: nowMs,
      settledBy: actor.email,
      note: (params.note || '').trim().slice(0, 200),
      createdAtMs: nowMs,
      updatedAtMs: nowMs,
    };

    tx.set(payoutRef, {
      ...record,
      settledAt: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (params.method === 'credited_cashbank' && uid && userRef && custRef) {
      if (userSnapExists) {
        tx.update(userRef, {
          walletBalance: increment(params.amountIqd),
          cashBankBalance: increment(params.amountIqd),
          updatedAt: serverTimestamp(),
        });
      }
      if (customerSnapExists) {
        tx.update(custRef, {
          walletBalance: increment(params.amountIqd),
          cashBankBalance: increment(params.amountIqd),
          updatedAt: serverTimestamp(),
        });
      }

      const txDocRef = doc(db, 'cashBankTransactions', `promo_${payoutId}`);
      tx.set(txDocRef, {
        id: `promo_${payoutId}`,
        uid,
        type: 'promoter_payout',
        amountIqd: params.amountIqd,
        referenceId: payoutId,
        note: `Top Person Promo payout (${code} • ${params.monthKey} • ${params.qualifiedBuyerCount} buyers)`,
        createdAtMs: nowMs,
        createdAt: serverTimestamp(),
        createdBy: actor.email,
      });

      const ledgerRef = doc(db, 'cashBankLedger', `promo_${payoutId}`);
      tx.set(ledgerRef, {
        userId: uid,
        type: 'referral_bonus',
        amountIqd: params.amountIqd,
        balanceAfterIqd: currentWalletBalance + params.amountIqd,
        note: `Top Person Promo payout (${code} • ${params.monthKey})`,
        createdAt: serverTimestamp(),
      });
    }

    return record;
  });

  await logAdminAction(
    actor,
    'settle_promoter_payout',
    'promoPayouts',
    payoutId,
    `Settled ${params.amountIqd.toLocaleString()} IQD for ${code} (${params.monthKey}) via ${params.method}`,
    {
      code,
      monthKey: params.monthKey,
      method: params.method,
      amountIqd: params.amountIqd,
      qualifiedBuyerCount: params.qualifiedBuyerCount,
    }
  );

  return payoutRecord;
}
