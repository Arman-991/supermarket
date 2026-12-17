import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  OperationType,
  auth,
  db,
  handleFirestoreError,
} from '../lib/firebase';
import type {
  OrderRecord,
  OrderStatus,
  PromoCodeRecord,
  ReferralCodeLookup,
  ReferralRecord,
  StoryClaimPlatform,
  StoryClaimRecord,
  UserProfile,
} from '../types/grocery';
import {
  createWalletLedgerEntry,
  getActiveWalletSummary,
  pruneWalletEntriesForStorage,
} from '../utils/clubEngine';
import { sanitizeWalletEntriesFromFirestore } from './clubFirestoreService';
import {
  REFERRAL_REWARD_IQD,
  STORY_REWARD_IQD,
  extractFirstName,
  generatePersonalReferralCode,
  hashPhoneForReferralGuard,
  needsPersonalReferralUpgrade,
  normalizePromoCode,
} from '../utils/viralGrowthEngine';
import {
  logAdminAction,
  type AdminActor,
} from '../admin/services/adminFirestoreService';

function tsToMs(val: unknown): number {
  if (val && typeof (val as { toMillis?: () => number }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  return typeof val === 'number' && Number.isFinite(val) ? val : Date.now();
}

// --- Personal Referral Code Registration & Lookup ---

/**
 * Ensures the user has a clean, unique personal referral code (e.g. `ARMAN34` or `SARA82`)
 * saved on both `users/{uid}.referralCode` and `referralCodes/{CODE}` with display firstName + phoneHash.
 */
export async function ensureUserPersonalReferralCode(
  profile: UserProfile
): Promise<string> {
  const uid = profile.uid || auth.currentUser?.uid || '';
  if (!uid || !auth.currentUser) {
    return profile.referralCode || generatePersonalReferralCode(profile.fullName, 'guest');
  }

  const firstName = extractFirstName(profile.fullName || profile.name);
  const phoneHash = hashPhoneForReferralGuard(profile.phoneNormalized);
  const existingCode = normalizePromoCode(profile.referralCode);

  if (existingCode && !needsPersonalReferralUpgrade(existingCode)) {
    // Ensure public lookup doc exists and is synced with latest firstName & phoneHash
    try {
      const codeRef = doc(db, 'referralCodes', existingCode);
      const snap = await getDoc(codeRef);
      if (!snap.exists()) {
        await setDoc(codeRef, {
          code: existingCode,
          uid,
          firstName,
          ...(phoneHash ? { phoneHash } : {}),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else if (snap.data().uid === uid) {
        const curFirst = String(snap.data().firstName || '');
        const curHash = String(snap.data().phoneHash || '');
        if (curFirst !== firstName || (phoneHash && curHash !== phoneHash)) {
          await updateDoc(codeRef, {
            firstName,
            ...(phoneHash ? { phoneHash } : {}),
            updatedAt: serverTimestamp(),
          });
        }
      }
    } catch {
      // non-fatal sync
    }
    return existingCode;
  }

  // Generate unique personal code (try up to 5 deterministic salts to avoid collisions)
  for (let salt = 0; salt < 5; salt++) {
    const candidate = generatePersonalReferralCode(
      profile.fullName || profile.name,
      uid,
      salt
    );
    const codeRef = doc(db, 'referralCodes', candidate);
    try {
      const existingSnap = await getDoc(codeRef);
      if (existingSnap.exists() && existingSnap.data().uid !== uid) {
        continue; // taken by another user, try next salt
      }
      if (!existingSnap.exists()) {
        await setDoc(codeRef, {
          code: candidate,
          uid,
          firstName,
          ...(phoneHash ? { phoneHash } : {}),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(codeRef, {
          firstName,
          ...(phoneHash ? { phoneHash } : {}),
          updatedAt: serverTimestamp(),
        });
      }
      await updateDoc(doc(db, 'users', uid), {
        referralCode: candidate,
        updatedAt: serverTimestamp(),
      }).catch(() => undefined);
      return candidate;
    } catch {
      // fall through to next attempt
    }
  }

  return existingCode || generatePersonalReferralCode(profile.fullName || profile.name, uid);
}

/**
 * Looks up a personal referral code in `referralCodes/{CODE}` (public-safe, zero raw PII).
 */
export async function lookupReferralCodePublic(
  rawCode: string
): Promise<ReferralCodeLookup | null> {
  const code = normalizePromoCode(rawCode);
  if (code.length < 3) return null;
  try {
    const snap = await getDoc(doc(db, 'referralCodes', code));
    if (!snap.exists()) return null;
    const d = snap.data();
    const uid = typeof d.uid === 'string' ? d.uid.trim() : '';
    if (!uid) return null;
    return {
      code: String(d.code || code),
      uid,
      firstName: typeof d.firstName === 'string' && d.firstName.trim() ? d.firstName.trim() : 'Friend',
      phoneHash: typeof d.phoneHash === 'string' ? d.phoneHash : undefined,
    };
  } catch {
    return null;
  }
}

/**
 * Looks up a custom / influencer campaign promo code in `promoCodes/{CODE}`.
 */
export async function lookupPromoCodeByCode(
  rawCode: string
): Promise<PromoCodeRecord | null> {
  const code = normalizePromoCode(rawCode);
  if (code.length < 3) return null;
  try {
    const snap = await getDoc(doc(db, 'promoCodes', code));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      id: snap.id,
      code: String(d.code || snap.id),
      ownerName: String(d.ownerName || ''),
      discountType: d.discountType === 'percent' ? 'percent' : 'fixed_iqd',
      discountValue: Number(d.discountValue || 0),
      minOrderIqd: Number(d.minOrderIqd || 0),
      firstOrderOnly: Boolean(d.firstOrderOnly),
      expiryDate: typeof d.expiryDate === 'string' ? d.expiryDate : null,
      maxUses: typeof d.maxUses === 'number' ? d.maxUses : null,
      active: d.active !== false,
      usesCount: typeof d.usesCount === 'number' ? d.usesCount : 0,
      createdAtMs: tsToMs(d.createdAt),
      updatedAtMs: tsToMs(d.updatedAt),
    };
  } catch {
    return null;
  }
}

/**
 * Atomically increments `promoCodes/{CODE}.usesCount` when a campaign code is applied to a placed order.
 */
export async function incrementPromoCodeUseCount(rawCode: string): Promise<void> {
  const code = normalizePromoCode(rawCode);
  if (code.length < 3 || !auth.currentUser) return;
  try {
    await updateDoc(doc(db, 'promoCodes', code), {
      usesCount: increment(1),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // non-fatal; analytics also read directly from orders collection
  }
}

// --- Referral Order Attribution & Delivery Settlement ---

export interface UserReferralStats {
  friendsJoined: number;
  pendingCreditsIqd: number;
  totalEarnedIqd: number;
  records: ReferralRecord[];
}

export async function fetchUserReferralStats(uid: string): Promise<UserReferralStats> {
  if (!uid || !auth.currentUser) {
    return { friendsJoined: 0, pendingCreditsIqd: 0, totalEarnedIqd: 0, records: [] };
  }
  try {
    const q = query(
      collection(db, 'referrals'),
      where('referrerUid', '==', uid),
      limit(100)
    );
    const snap = await getDocs(q);
    const records: ReferralRecord[] = snap.docs
      .map((docSnap) => {
        const d = docSnap.data();
        const rawStatus = String(d.status || 'pending');
        const status: ReferralRecord['status'] =
          rawStatus === 'credited' || rawStatus === 'released' || rawStatus === 'cancelled'
            ? rawStatus
            : 'pending';
        return {
          id: docSnap.id,
          referrerUid: typeof d.referrerUid === 'string' ? d.referrerUid : undefined,
          refereeUid: typeof d.refereeUid === 'string' ? d.refereeUid : undefined,
          refereeName: typeof d.refereeName === 'string' ? d.refereeName : undefined,
          referrerCode: typeof d.referrerCode === 'string' ? d.referrerCode : undefined,
          rewardIqd: Number(d.rewardIqd ?? d.bonusIqd ?? REFERRAL_REWARD_IQD),
          bonusIqd: Number(d.bonusIqd ?? d.rewardIqd ?? REFERRAL_REWARD_IQD),
          status,
          orderId: typeof d.orderId === 'string' ? d.orderId : undefined,
          orderNumber: typeof d.orderNumber === 'string' ? d.orderNumber : undefined,
          creditedOrderId: typeof d.creditedOrderId === 'string' ? d.creditedOrderId : undefined,
          createdAtMs: tsToMs(d.createdAt),
        };
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);

    let friendsJoined = 0;
    let pendingCreditsIqd = 0;
    let totalEarnedIqd = 0;
    for (const r of records) {
      if (r.status === 'cancelled') continue;
      friendsJoined += 1;
      const amt = Math.max(0, Math.round(r.rewardIqd ?? r.bonusIqd ?? REFERRAL_REWARD_IQD));
      if (r.status === 'credited' || r.status === 'released') {
        totalEarnedIqd += amt;
      } else {
        pendingCreditsIqd += amt;
      }
    }

    return { friendsJoined, pendingCreditsIqd, totalEarnedIqd, records };
  } catch {
    return { friendsJoined: 0, pendingCreditsIqd: 0, totalEarnedIqd: 0, records: [] };
  }
}

/**
 * Records a pending 3,000 IQD referral reward tied to the friend's first order (`referrals/ref_{orderId}`).
 * Reward is ONLY credited to the referrer's Cash Bank when the order is marked Delivered.
 */
export async function recordPendingReferralForOrder(params: {
  order: OrderRecord;
  referrerUid: string;
  referrerCode: string;
}): Promise<void> {
  const { order, referrerUid, referrerCode } = params;
  if (!auth.currentUser || !referrerUid || referrerUid === order.userId) return;
  const cleanCode = normalizePromoCode(referrerCode);
  if (cleanCode.length < 3) return;

  const refId = `ref_${order.id}`;
  try {
    await setDoc(doc(db, 'referrals', refId), {
      referrerCode: cleanCode,
      referrerUid,
      refereeUid: order.userId,
      refereeName: (order.customerName || 'Friend').slice(0, 100),
      status: 'pending',
      bonusIqd: REFERRAL_REWARD_IQD,
      rewardIqd: REFERRAL_REWARD_IQD,
      orderId: order.id,
      orderNumber: order.orderNumber,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // non-fatal
  }
}

/**
 * Idempotently credits (+3,000 IQD, 30-day Cash Bank FIFO entry) or cancels the referrer's
 * pending referral reward when Driver or Admin updates the friend's order status.
 */
export async function settleReferralRewardOnOrderStatusChange(params: {
  order: OrderRecord;
  nextStatus: OrderStatus;
}): Promise<{ settled: boolean; action: 'credited' | 'cancelled' | 'none' }> {
  const { order, nextStatus } = params;
  if (
    order.promoCodeType !== 'referral' ||
    !order.referrerUid ||
    order.referrerUid === order.userId ||
    order.referralRewardSettled === true
  ) {
    return { settled: false, action: 'none' };
  }

  if (nextStatus !== 'Delivered' && nextStatus !== 'Cancelled' && nextStatus !== 'Fake') {
    return { settled: false, action: 'none' };
  }

  const refId = `ref_${order.id}`;
  const referralDocRef = doc(db, 'referrals', refId);
  const orderDocRef = doc(db, 'orders', order.id);

  try {
    const [refSnap, freshOrderSnap] = await Promise.all([
      getDoc(referralDocRef).catch(() => null),
      getDoc(orderDocRef).catch(() => null),
    ]);

    if (freshOrderSnap?.exists() && freshOrderSnap.data().referralRewardSettled === true) {
      return { settled: false, action: 'none' };
    }
    if (refSnap?.exists() && refSnap.data().status !== 'pending') {
      return { settled: false, action: 'none' };
    }

    if (nextStatus === 'Cancelled' || nextStatus === 'Fake') {
      const batch = writeBatch(db);
      if (refSnap?.exists()) {
        batch.update(referralDocRef, {
          status: 'cancelled',
          updatedAt: serverTimestamp(),
        });
      }
      batch.update(orderDocRef, {
        referralRewardSettled: true,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      return { settled: true, action: 'cancelled' };
    }

    // Delivered -> Credit 3,000 IQD (30-day FIFO entry) to referrer's Cash Bank!
    const referrerRef = doc(db, 'users', order.referrerUid);
    const referrerSnap = await getDoc(referrerRef);
    if (!referrerSnap.exists()) {
      return { settled: false, action: 'none' };
    }

    const rData = referrerSnap.data();
    const existingEntries = sanitizeWalletEntriesFromFirestore(rData.walletEntries);
    const nowMs = Date.now();
    const rewardEntry = createWalletLedgerEntry({
      id: `ref_${order.id}`,
      amount: REFERRAL_REWARD_IQD,
      source: 'referral',
      description: `Referral reward from ${extractFirstName(order.customerName)} (${order.orderNumber})`,
      nowMs,
    });
    const nextEntries = pruneWalletEntriesForStorage(
      [...existingEntries, rewardEntry],
      nowMs
    );
    const summary = getActiveWalletSummary({ walletEntries: nextEntries }, nowMs);

    const batch = writeBatch(db);
    batch.update(referrerRef, {
      walletEntries: nextEntries,
      walletBalance: summary.availableBalanceIqd,
      updatedAt: serverTimestamp(),
    });

    const ledgerRef = doc(db, 'cashBankLedger', `ref_bonus_${order.id}`);
    batch.set(ledgerRef, {
      userId: order.referrerUid,
      orderId: order.id,
      orderNumber: order.orderNumber,
      type: 'referral_bonus',
      amountIqd: REFERRAL_REWARD_IQD,
      balanceAfterIqd: summary.availableBalanceIqd,
      note: `Friend referral delivered (${order.orderNumber})`,
      createdAt: serverTimestamp(),
    });

    if (refSnap?.exists()) {
      batch.update(referralDocRef, {
        status: 'credited',
        creditedOrderId: order.id,
        updatedAt: serverTimestamp(),
      });
    }

    batch.update(orderDocRef, {
      referralRewardSettled: true,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    return { settled: true, action: 'credited' };
  } catch (err) {
    console.warn('Referral delivery settlement deferred:', err);
    return { settled: false, action: 'none' };
  }
}

// --- "Snap & Earn" Social Story Repost Claims ---

export async function submitStoryClaim(params: {
  uid: string;
  customerName: string;
  phoneDisplay: string;
  phoneNormalized: string;
  orderId: string;
  orderNumber: string;
  platform: StoryClaimPlatform;
  socialHandle: string;
  screenshotDataUrl?: string | null;
}): Promise<StoryClaimRecord> {
  const cleanHandle = params.socialHandle.trim().slice(0, 64);
  const claimId = `story_${params.orderId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 90)}`;
  const path = `storyClaims/${claimId}`;
  try {
    const existing = await getDoc(doc(db, 'storyClaims', claimId));
    if (existing.exists()) {
      throw new Error('ALREADY_CLAIMED');
    }

    const payload = {
      id: claimId,
      uid: params.uid,
      customerName: (params.customerName || 'Customer').trim().slice(0, 100),
      phoneDisplay: (params.phoneDisplay || '').trim().slice(0, 24),
      phoneNormalized: (params.phoneNormalized || '').trim().slice(0, 24),
      orderId: params.orderId.slice(0, 128),
      orderNumber: params.orderNumber.slice(0, 32),
      platform: params.platform,
      socialHandle: cleanHandle.startsWith('@') ? cleanHandle : `@${cleanHandle}`,
      ...(params.screenshotDataUrl
        ? { screenshotDataUrl: params.screenshotDataUrl.slice(0, 90000) }
        : {}),
      bonusIqd: STORY_REWARD_IQD,
      status: 'pending_review' as const,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(doc(db, 'storyClaims', claimId), payload);
    return {
      ...payload,
      screenshotDataUrl: params.screenshotDataUrl ?? null,
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    if (error instanceof Error && error.message === 'ALREADY_CLAIMED') {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchUserStoryClaims(uid: string): Promise<StoryClaimRecord[]> {
  if (!uid || !auth.currentUser) return [];
  try {
    const q = query(
      collection(db, 'storyClaims'),
      where('uid', '==', uid),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map(mapStoryClaimDoc)
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch {
    return [];
  }
}

function mapStoryClaimDoc(docSnap: { id: string; data: () => Record<string, unknown> }): StoryClaimRecord {
  const d = docSnap.data();
  const platform: StoryClaimPlatform =
    d.platform === 'snapchat' || d.platform === 'tiktok' ? d.platform : 'instagram';
  const status: StoryClaimRecord['status'] =
    d.status === 'approved' || d.status === 'rejected' ? d.status : 'pending_review';
  return {
    id: docSnap.id,
    uid: String(d.uid || ''),
    customerName: String(d.customerName || 'Customer'),
    phoneDisplay: String(d.phoneDisplay || ''),
    phoneNormalized: String(d.phoneNormalized || ''),
    orderId: String(d.orderId || ''),
    orderNumber: String(d.orderNumber || ''),
    platform,
    socialHandle: String(d.socialHandle || ''),
    screenshotDataUrl:
      typeof d.screenshotDataUrl === 'string' ? d.screenshotDataUrl : null,
    bonusIqd: Number(d.bonusIqd ?? STORY_REWARD_IQD),
    status,
    reviewedBy: typeof d.reviewedBy === 'string' ? d.reviewedBy : null,
    adminNote: typeof d.adminNote === 'string' ? d.adminNote : null,
    createdAtMs: tsToMs(d.createdAt),
    updatedAtMs: tsToMs(d.updatedAt),
  };
}

export async function fetchAllStoryClaimsAdmin(): Promise<StoryClaimRecord[]> {
  const path = 'storyClaims';
  try {
    const q = query(
      collection(db, 'storyClaims'),
      orderBy('createdAt', 'desc'),
      limit(200)
    );
    const snap = await getDocs(q);
    return snap.docs.map(mapStoryClaimDoc);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

/**
 * Approves a Snap & Earn Story Claim and atomically credits +2,000 IQD (30-day expiry)
 * into the customer's FIFO Cash Bank wallet + ledger.
 */
export async function approveStoryClaimAdmin(
  actor: AdminActor,
  claim: StoryClaimRecord
): Promise<void> {
  const claimPath = `storyClaims/${claim.id}`;
  try {
    const userRef = doc(db, 'users', claim.uid);
    const claimRef = doc(db, 'storyClaims', claim.id);
    const [claimSnap, userSnap] = await Promise.all([
      getDoc(claimRef),
      getDoc(userRef),
    ]);

    if (!claimSnap.exists() || claimSnap.data().status !== 'pending_review') {
      return;
    }

    const bonusIqd = Math.max(0, Math.round(claim.bonusIqd || STORY_REWARD_IQD));
    const nowMs = Date.now();
    const batch = writeBatch(db);

    if (userSnap.exists()) {
      const uData = userSnap.data();
      const existingEntries = sanitizeWalletEntriesFromFirestore(uData.walletEntries);
      const storyEntry = createWalletLedgerEntry({
        id: `story_${claim.id}`,
        amount: bonusIqd,
        source: 'story',
        description: `Snap & Earn Story bonus (${claim.platform} ${claim.socialHandle} · ${claim.orderNumber})`,
        nowMs,
      });
      const nextEntries = pruneWalletEntriesForStorage(
        [...existingEntries, storyEntry],
        nowMs
      );
      const summary = getActiveWalletSummary({ walletEntries: nextEntries }, nowMs);

      batch.update(userRef, {
        walletEntries: nextEntries,
        walletBalance: summary.availableBalanceIqd,
        updatedAt: serverTimestamp(),
      });

      const ledgerRef = doc(db, 'cashBankLedger', `story_${claim.id}`);
      batch.set(ledgerRef, {
        userId: claim.uid,
        orderId: claim.orderId,
        orderNumber: claim.orderNumber,
        type: 'story_bonus',
        amountIqd: bonusIqd,
        balanceAfterIqd: summary.availableBalanceIqd,
        note: `Snap & Earn Story approved (${claim.platform} ${claim.socialHandle})`,
        createdAt: serverTimestamp(),
      });
    }

    batch.update(claimRef, {
      status: 'approved',
      reviewedBy: actor.email || actor.uid,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();

    await logAdminAction(
      actor,
      'APPROVE_STORY_CLAIM',
      'storyClaims',
      claim.id,
      `Approved Story claim ${claim.orderNumber} (${claim.platform} ${claim.socialHandle}) +${bonusIqd} IQD`,
      { uid: claim.uid, bonusIqd }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, claimPath);
  }
}

export async function rejectStoryClaimAdmin(
  actor: AdminActor,
  claim: StoryClaimRecord,
  adminNote = ''
): Promise<void> {
  const claimPath = `storyClaims/${claim.id}`;
  try {
    await updateDoc(doc(db, 'storyClaims', claim.id), {
      status: 'rejected',
      reviewedBy: actor.email || actor.uid,
      adminNote: adminNote.trim().slice(0, 300),
      updatedAt: serverTimestamp(),
    });

    await logAdminAction(
      actor,
      'REJECT_STORY_CLAIM',
      'storyClaims',
      claim.id,
      `Rejected Story claim ${claim.orderNumber} (${claim.platform} ${claim.socialHandle})`,
      { uid: claim.uid, note: adminNote }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, claimPath);
  }
}

// --- Admin Influencer & Custom Campaign Promo Codes CRUD ---

export async function fetchAllPromoCodesAdmin(): Promise<PromoCodeRecord[]> {
  const path = 'promoCodes';
  try {
    const q = query(collection(db, 'promoCodes'), limit(200));
    const snap = await getDocs(q);
    return snap.docs
      .map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          code: String(d.code || docSnap.id),
          ownerName: String(d.ownerName || ''),
          discountType: (d.discountType === 'percent' ? 'percent' : 'fixed_iqd') as PromoCodeRecord['discountType'],
          discountValue: Number(d.discountValue || 0),
          minOrderIqd: Number(d.minOrderIqd || 0),
          firstOrderOnly: Boolean(d.firstOrderOnly),
          expiryDate: typeof d.expiryDate === 'string' ? d.expiryDate : null,
          maxUses: typeof d.maxUses === 'number' ? d.maxUses : null,
          active: d.active !== false,
          usesCount: typeof d.usesCount === 'number' ? d.usesCount : 0,
          createdAtMs: tsToMs(d.createdAt),
          updatedAtMs: tsToMs(d.updatedAt),
        };
      })
      .sort((a, b) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function savePromoCodeAdmin(
  actor: AdminActor,
  promo: Omit<PromoCodeRecord, 'id'> & { id?: string }
): Promise<PromoCodeRecord> {
  const code = normalizePromoCode(promo.code);
  if (code.length < 3) {
    throw new Error('Promo code must be at least 3 alphanumeric characters.');
  }
  const path = `promoCodes/${code}`;
  try {
    const ref = doc(db, 'promoCodes', code);
    const existing = await getDoc(ref);
    const payload = {
      id: code,
      code,
      ownerName: promo.ownerName.trim().slice(0, 100) || code,
      discountType: promo.discountType === 'percent' ? ('percent' as const) : ('fixed_iqd' as const),
      discountValue: Math.max(1, Math.round(Number(promo.discountValue) || 1)),
      minOrderIqd: Math.max(0, Math.round(Number(promo.minOrderIqd) || 0)),
      firstOrderOnly: Boolean(promo.firstOrderOnly),
      expiryDate: promo.expiryDate?.trim() ? promo.expiryDate.trim().slice(0, 40) : null,
      maxUses:
        typeof promo.maxUses === 'number' && promo.maxUses > 0
          ? Math.round(promo.maxUses)
          : null,
      active: Boolean(promo.active),
      usesCount: existing.exists()
        ? Number(existing.data().usesCount ?? promo.usesCount ?? 0)
        : 0,
      ...(existing.exists()
        ? { createdAt: existing.data().createdAt }
        : { createdAt: serverTimestamp() }),
      updatedAt: serverTimestamp(),
    };

    await setDoc(ref, payload);

    await logAdminAction(
      actor,
      existing.exists() ? 'UPDATE_PROMO_CODE' : 'CREATE_PROMO_CODE',
      'promoCodes',
      code,
      `${existing.exists() ? 'Updated' : 'Created'} promo code ${code} (${payload.ownerName})`,
      { discountType: payload.discountType, discountValue: payload.discountValue, active: payload.active }
    );

    return {
      ...payload,
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function togglePromoCodeActiveAdmin(
  actor: AdminActor,
  promo: PromoCodeRecord
): Promise<void> {
  const path = `promoCodes/${promo.code}`;
  try {
    await updateDoc(doc(db, 'promoCodes', promo.code), {
      active: !promo.active,
      updatedAt: serverTimestamp(),
    });
    await logAdminAction(
      actor,
      'TOGGLE_PROMO_CODE',
      'promoCodes',
      promo.code,
      `${!promo.active ? 'Activated' : 'Paused'} promo code ${promo.code}`,
      { active: !promo.active }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deletePromoCodeAdmin(
  actor: AdminActor,
  code: string
): Promise<void> {
  const clean = normalizePromoCode(code);
  const path = `promoCodes/${clean}`;
  try {
    await deleteDoc(doc(db, 'promoCodes', clean));
    await logAdminAction(
      actor,
      'DELETE_PROMO_CODE',
      'promoCodes',
      clean,
      `Deleted promo code ${clean}`,
      {}
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
