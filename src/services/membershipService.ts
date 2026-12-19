import {
  collection,
  doc,
  getDocs,
  runTransaction,
  serverTimestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import type {
  CustomerCardMembership,
  MembershipCardTierId,
  MembershipCodeRecord,
  MembershipCodeStatus,
  MembershipTiersMap,
  StoreMasterConfig,
  UserProfile,
  VipMembershipProfile,
} from '../types/grocery';
import {
  DEFAULT_MEMBERSHIP_TIERS,
  getTierCodePrefix,
  inferTierIdFromCode,
  normalizeCustomerCardMembership,
  roundTo250,
} from '../utils/pricingEngine';
import {
  generateUniqueVipCodes,
  normalizeVipCode,
} from '../utils/storeConfigEngine';
import {
  readCachedVipMembership,
  writeCachedVipMembership,
} from './storeConfigService';
import type { AdminActor } from '../admin/services/adminFirestoreService';
import { logAdminAction } from '../admin/services/adminFirestoreService';

const MEMBERSHIP_CODES_COL = collection(db, 'membershipCodes');

export function normalizeMembershipCode(raw: string): string {
  return normalizeVipCode(raw);
}

/**
 * Formats typed membership code smoothly into uppercase hyphenated format:
 * e.g. `smvip9988` -> `SM-VIP-9988`, `smgld4k2p` -> `SM-GLD-4K2P`.
 */
export function formatCodeInputWithDashes(raw: string): string {
  const clean = String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '');
  if (clean.includes('-')) {
    return clean.slice(0, 20);
  }
  const alnum = clean.replace(/-/g, '');
  if (alnum.length <= 2) return alnum;
  if (alnum.startsWith('SM')) {
    if (alnum.length <= 5) return `${alnum.slice(0, 2)}-${alnum.slice(2)}`;
    return `${alnum.slice(0, 2)}-${alnum.slice(2, 5)}-${alnum.slice(5, 11)}`;
  }
  return alnum.slice(0, 16);
}

function toMillis(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (
    val &&
    typeof val === 'object' &&
    'toMillis' in val &&
    typeof (val as { toMillis?: unknown }).toMillis === 'function'
  ) {
    return (val as { toMillis: () => number }).toMillis();
  }
  return null;
}

function normalizeMembershipCodeDoc(
  id: string,
  data: Record<string, unknown>
): MembershipCodeRecord {
  const code = normalizeMembershipCode(String(data.code || id));
  const rawStatus = data.status;
  const status: MembershipCodeStatus =
    rawStatus === 'active' ||
    rawStatus === 'expired' ||
    rawStatus === 'revoked'
      ? rawStatus
      : 'unused';
  const rawTier = String(data.tierId || '');
  const tierId: MembershipCardTierId =
    rawTier === 'silver' ||
    rawTier === 'gold' ||
    rawTier === 'platinum' ||
    rawTier === 'vip'
      ? rawTier
      : inferTierIdFromCode(code);
  const tierDefaults = DEFAULT_MEMBERSHIP_TIERS[tierId];

  const freeDeliveryMinIqd =
    typeof data.freeDeliveryMinIqd === 'number' &&
    Number.isFinite(data.freeDeliveryMinIqd)
      ? Math.max(0, data.freeDeliveryMinIqd)
      : data.freeDelivery === true
        ? 0
        : tierDefaults.freeDeliveryMinIqd;

  const cashBankPercent =
    typeof data.cashBankPercent === 'number' &&
    Number.isFinite(data.cashBankPercent)
      ? Math.max(0, data.cashBankPercent)
      : tierDefaults.cashBankPercent;

  return {
    code,
    status,
    tierId,
    planId: String(data.planId || `suppermart-${tierId}`),
    planName: String(data.planName || tierDefaults.nameEn),
    priceIqd: Number(data.priceIqd) || tierDefaults.priceIqd,
    validityDays: Number(data.validityDays) || tierDefaults.validityDays,
    discountPercent:
      typeof data.discountPercent === 'number'
        ? data.discountPercent
        : tierDefaults.discountPercent,
    freeDeliveryMinIqd,
    freeDelivery: freeDeliveryMinIqd === 0,
    cashBankPercent,
    cashbackMultiplier:
      Number(data.cashbackMultiplier) || Math.max(1, cashBankPercent),
    priorityLabel: String(data.priorityLabel || tierDefaults.priorityLabelEn),
    note: typeof data.note === 'string' ? data.note : '',
    linkedOrderId:
      typeof data.linkedOrderId === 'string' ? data.linkedOrderId : null,
    activatedByUid:
      typeof data.activatedByUid === 'string' ? data.activatedByUid : null,
    activatedByName:
      typeof data.activatedByName === 'string' ? data.activatedByName : null,
    activatedByPhone:
      typeof data.activatedByPhone === 'string' ? data.activatedByPhone : null,
    activatedAtMs: toMillis(data.activatedAtMs ?? data.activatedAt),
    expiresAtMs: toMillis(data.expiresAtMs ?? data.expiresAt),
    createdAtMs: toMillis(data.createdAtMs ?? data.createdAt) ?? Date.now(),
    updatedAtMs: toMillis(data.updatedAtMs ?? data.updatedAt) ?? undefined,
  };
}

/**
 * Resolves the active 4-tier membership from Firestore profile (`membership` or `vipMembership`)
 * with safe fallback to localStorage cache.
 */
export function resolveActiveCustomerMembership(
  profile?: UserProfile | null,
  localOverride?: CustomerCardMembership | VipMembershipProfile | null,
  tiers: MembershipTiersMap = DEFAULT_MEMBERSHIP_TIERS
): CustomerCardMembership | null {
  const fromProfile = normalizeCustomerCardMembership(
    profile?.membership ?? profile?.vipMembership,
    tiers
  );
  if (fromProfile && fromProfile.expiresAt > Date.now()) {
    return fromProfile;
  }
  const fromOverride = normalizeCustomerCardMembership(localOverride, tiers);
  if (fromOverride && fromOverride.expiresAt > Date.now()) {
    return fromOverride;
  }
  const cached = normalizeCustomerCardMembership(
    readCachedVipMembership(),
    tiers
  );
  if (cached && cached.expiresAt > Date.now()) {
    return cached;
  }
  return null;
}

export async function fetchAllMembershipCodes(): Promise<
  MembershipCodeRecord[]
> {
  const snap = await getDocs(MEMBERSHIP_CODES_COL);
  return snap.docs
    .map((d) =>
      normalizeMembershipCodeDoc(d.id, d.data() as Record<string, unknown>)
    )
    .sort((a, b) => b.createdAtMs - a.createdAtMs);
}

export async function generateCodeBatch(
  actor: AdminActor,
  params: {
    tierId: MembershipCardTierId;
    count: number;
    validityDays?: number;
    note?: string;
    linkedOrderId?: string | null;
    existingCodes?: string[];
    storeConfig?: Partial<StoreMasterConfig> | null;
  }
): Promise<MembershipCodeRecord[]> {
  const tierRule =
    params.storeConfig?.membershipTiers?.[params.tierId] ??
    DEFAULT_MEMBERSHIP_TIERS[params.tierId];
  const prefix = tierRule.codePrefix || getTierCodePrefix(params.tierId);
  const codes = generateUniqueVipCodes(
    params.count,
    params.existingCodes ?? [],
    prefix
  );
  const now = Date.now();
  const validityDays = Math.max(
    1,
    Math.round(params.validityDays ?? tierRule.validityDays ?? 30)
  );
  const created: MembershipCodeRecord[] = [];

  const CHUNK = 350;
  for (let i = 0; i < codes.length; i += CHUNK) {
    const slice = codes.slice(i, i + CHUNK);
    const batch = writeBatch(db);
    for (const code of slice) {
      const rec: MembershipCodeRecord = {
        code,
        status: 'unused',
        tierId: params.tierId,
        planId: `suppermart-${params.tierId}`,
        planName: tierRule.nameEn,
        priceIqd: roundTo250(tierRule.priceIqd),
        validityDays,
        discountPercent: Math.max(0, Math.min(50, tierRule.discountPercent)),
        freeDeliveryMinIqd: Math.max(0, roundTo250(tierRule.freeDeliveryMinIqd)),
        freeDelivery: tierRule.freeDeliveryMinIqd === 0,
        cashBankPercent: Math.max(0, tierRule.cashBankPercent),
        cashbackMultiplier: Math.max(1, tierRule.cashBankPercent),
        priorityLabel: tierRule.priorityLabelEn,
        note: (params.note || '').trim().slice(0, 180),
        linkedOrderId: params.linkedOrderId?.trim() || null,
        activatedByUid: null,
        activatedByName: null,
        activatedByPhone: null,
        activatedAtMs: null,
        expiresAtMs: null,
        createdAtMs: now,
        updatedAtMs: now,
      };
      batch.set(doc(db, 'membershipCodes', code), {
        ...rec,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      created.push(rec);
    }
    await batch.commit();
  }

  await logAdminAction(
    actor,
    'generate_membership_codes',
    'membershipCodes',
    created.length === 1 ? created[0].code : `${params.tierId}_batch_${created.length}`,
    `Generated ${created.length} ${params.tierId.toUpperCase()} card code(s)`,
    {
      tierId: params.tierId,
      count: created.length,
      codes: created.slice(0, 5).map((c) => c.code),
      linkedOrderId: params.linkedOrderId || null,
    }
  );

  return created;
}

export async function revokeOrExtendMembershipCode(
  actor: AdminActor,
  code: string,
  patch: {
    status?: MembershipCodeStatus;
    expiresAtMs?: number | null;
    note?: string;
    linkedOrderId?: string | null;
    activatedByUid?: string | null;
  }
): Promise<void> {
  const normalized = normalizeMembershipCode(code);
  const now = Date.now();
  const payload: Record<string, unknown> = {
    updatedAtMs: now,
    updatedAt: serverTimestamp(),
  };
  if (patch.status !== undefined) payload.status = patch.status;
  if (patch.expiresAtMs !== undefined) payload.expiresAtMs = patch.expiresAtMs;
  if (patch.note !== undefined) payload.note = patch.note.trim().slice(0, 180);
  if (patch.linkedOrderId !== undefined) payload.linkedOrderId = patch.linkedOrderId;

  await updateDoc(doc(db, 'membershipCodes', normalized), payload);

  if (patch.activatedByUid && (patch.status === 'revoked' || patch.expiresAtMs)) {
    const userPatch: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (patch.status === 'revoked') {
      userPatch['vipMembership.active'] = false;
      userPatch['membership.active'] = false;
    }
    if (typeof patch.expiresAtMs === 'number') {
      userPatch['vipMembership.expiresAt'] = patch.expiresAtMs;
      userPatch['membership.expiresAt'] = patch.expiresAtMs;
    }
    try {
      await updateDoc(doc(db, 'users', patch.activatedByUid), userPatch);
    } catch {
      // non-fatal
    }
    try {
      await updateDoc(doc(db, 'customers', patch.activatedByUid), userPatch);
    } catch {
      // non-fatal
    }
  }

  await logAdminAction(
    actor,
    'update_membership_code',
    'membershipCodes',
    normalized,
    `Updated membership code ${normalized}`,
    patch as Record<string, unknown>
  );
}

export type RedeemMembershipErrorCode =
  | 'empty'
  | 'not_authenticated'
  | 'not_found'
  | 'already_used'
  | 'revoked'
  | 'expired'
  | 'unknown';

export interface RedeemMembershipResult {
  ok: boolean;
  errorCode?: RedeemMembershipErrorCode;
  membership?: CustomerCardMembership;
}

/**
 * Atomically redeems any 4-tier physical Membership Card code (`SM-SLV-`, `SM-GLD-`, `SM-PLT-`, `SM-VIP-`)
 * using a Firestore `runTransaction`. All reads precede writes.
 * Updates `membershipCodes/{code}`, `users/{uid}`, and `customers/{uid}` atomically.
 */
export async function redeemMembershipCode(
  rawCode: string,
  customer: {
    uid: string | null;
    fullName: string;
    phoneDisplay: string;
  },
  tiers: MembershipTiersMap = DEFAULT_MEMBERSHIP_TIERS
): Promise<RedeemMembershipResult> {
  const code = normalizeMembershipCode(rawCode);
  if (!code || code.length < 4) {
    return { ok: false, errorCode: 'empty' };
  }
  if (!customer.uid) {
    return { ok: false, errorCode: 'not_authenticated' };
  }

  const codeRef = doc(db, 'membershipCodes', code);
  const userRef = doc(db, 'users', customer.uid);
  const customerRef = doc(db, 'customers', customer.uid);
  const nowMs = Date.now();

  try {
    const activated = await runTransaction(db, async (tx) => {
      // Strictly read all involved documents BEFORE any write
      const codeSnap = await tx.get(codeRef);
      const userSnap = await tx.get(userRef);
      const custSnap = await tx.get(customerRef);

      if (!codeSnap.exists()) {
        throw new Error('ERR_NOT_FOUND');
      }

      const data = codeSnap.data() as Record<string, unknown>;
      const status = String(data.status || 'unused');

      if (status === 'revoked') throw new Error('ERR_REVOKED');
      if (status === 'expired') throw new Error('ERR_EXPIRED');
      if (status !== 'unused') throw new Error('ERR_ALREADY_USED');

      const rawTier = String(data.tierId || '');
      const tierId: MembershipCardTierId =
        rawTier === 'silver' ||
        rawTier === 'gold' ||
        rawTier === 'platinum' ||
        rawTier === 'vip'
          ? rawTier
          : inferTierIdFromCode(code);
      const tierDefaults = tiers[tierId] || DEFAULT_MEMBERSHIP_TIERS[tierId];

      const validityDays = Math.max(
        1,
        Number(data.validityDays) || tierDefaults.validityDays || 30
      );
      const expiresAtMs = nowMs + validityDays * 86_400_000;
      const planName = String(data.planName || tierDefaults.nameEn);
      const discountPercent = Math.max(
        0,
        Math.min(
          50,
          typeof data.discountPercent === 'number'
            ? data.discountPercent
            : tierDefaults.discountPercent
        )
      );
      const freeDeliveryMinIqd =
        typeof data.freeDeliveryMinIqd === 'number' &&
        Number.isFinite(data.freeDeliveryMinIqd)
          ? Math.max(0, data.freeDeliveryMinIqd)
          : data.freeDelivery === true
            ? 0
            : tierDefaults.freeDeliveryMinIqd;
      const cashBankPercent =
        typeof data.cashBankPercent === 'number' &&
        Number.isFinite(data.cashBankPercent)
          ? Math.max(0, data.cashBankPercent)
          : tierDefaults.cashBankPercent;
      const cashbackMultiplier = Math.max(
        1,
        Number(data.cashbackMultiplier) || Math.max(1, cashBankPercent)
      );
      const priorityLabel = String(
        data.priorityLabel || tierDefaults.priorityLabelEn
      );

      tx.update(codeRef, {
        status: 'active',
        tierId,
        activatedByUid: customer.uid,
        activatedByName: (customer.fullName || 'Suppermart Customer').slice(
          0,
          120
        ),
        activatedByPhone: (customer.phoneDisplay || '').slice(0, 40),
        activatedAtMs: nowMs,
        activatedAt: serverTimestamp(),
        expiresAtMs,
        updatedAtMs: nowMs,
        updatedAt: serverTimestamp(),
      });

      const membership: CustomerCardMembership = {
        active: true,
        tierId,
        code,
        planName,
        discountPercent,
        freeDeliveryMinIqd,
        freeDelivery: freeDeliveryMinIqd === 0,
        cashBankPercent,
        cashbackMultiplier,
        priorityLabel,
        activatedAt: nowMs,
        expiresAt: expiresAtMs,
      };

      const profileUpdate = {
        membership,
        vipMembership: membership,
        updatedAt: serverTimestamp(),
      };

      if (userSnap.exists()) {
        tx.update(userRef, profileUpdate);
      }
      if (custSnap.exists()) {
        tx.update(customerRef, profileUpdate);
      }

      return membership;
    });

    writeCachedVipMembership(activated);
    return { ok: true, membership: activated };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('ERR_NOT_FOUND')) return { ok: false, errorCode: 'not_found' };
    if (msg.includes('ERR_ALREADY_USED'))
      return { ok: false, errorCode: 'already_used' };
    if (msg.includes('ERR_REVOKED')) return { ok: false, errorCode: 'revoked' };
    if (msg.includes('ERR_EXPIRED')) return { ok: false, errorCode: 'expired' };
    return { ok: false, errorCode: 'unknown' };
  }
}
