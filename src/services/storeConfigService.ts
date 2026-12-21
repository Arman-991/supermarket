import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage';
import { db, getFirebaseStorage } from '../lib/firebase';
import type {
  AppSplashConfig,
  MembershipCodeRecord,
  MembershipCodeStatus,
  StoreMasterConfig,
  VipMembershipProfile,
} from '../types/grocery';
import {
  DEFAULT_APP_SPLASH_CONFIG,
  DEFAULT_STORE_MASTER_CONFIG,
  generateUniqueVipCodes,
  mergeAppSplashConfig,
  mergeStoreMasterConfig,
  normalizeVipCode,
  roundTo250Iqd,
} from '../utils/storeConfigEngine';
import type { AdminActor } from '../admin/services/adminFirestoreService';
import { logAdminAction } from '../admin/services/adminFirestoreService';

export const SPLASH_URL_CACHE_KEY = 'suppermart_splash_url';
export const SPLASH_CONFIG_CACHE_KEY = 'suppermart_splash_config_v1';
export const STORE_CONFIG_CACHE_KEY = 'suppermart_store_master_config_v1';
export const VIP_MEMBERSHIP_CACHE_KEY = 'suppermart_vip_membership_v1';

const APP_CONFIG_DOC = doc(db, 'settings', 'appConfig');
const STORE_CONFIG_DOC = doc(db, 'settings', 'storeConfig');
const MEMBERSHIP_CODES_COL = collection(db, 'membershipCodes');

// ============================================================================
// LOCAL CACHE HELPERS (ZERO-DELAY STARTUP PLAYBACK & OFFLINE FALLBACK)
// ============================================================================

export function readCachedAppSplashConfig(): AppSplashConfig {
  if (typeof window === 'undefined') return DEFAULT_APP_SPLASH_CONFIG;
  try {
    const raw = window.localStorage.getItem(SPLASH_CONFIG_CACHE_KEY);
    if (raw) {
      return mergeAppSplashConfig(JSON.parse(raw) as Partial<AppSplashConfig>);
    }
    const legacyUrl = window.localStorage.getItem(SPLASH_URL_CACHE_KEY);
    if (legacyUrl && legacyUrl.trim()) {
      return mergeAppSplashConfig({ splashVideoUrl: legacyUrl.trim() });
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_APP_SPLASH_CONFIG;
}

export function writeCachedAppSplashConfig(config: AppSplashConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SPLASH_URL_CACHE_KEY, config.splashVideoUrl);
    window.localStorage.setItem(SPLASH_CONFIG_CACHE_KEY, JSON.stringify(config));
  } catch {
    // ignore storage errors
  }
}

export function readCachedStoreMasterConfig(): StoreMasterConfig {
  if (typeof window === 'undefined') return DEFAULT_STORE_MASTER_CONFIG;
  try {
    const raw = window.localStorage.getItem(STORE_CONFIG_CACHE_KEY);
    if (raw) {
      return mergeStoreMasterConfig(
        JSON.parse(raw) as Partial<StoreMasterConfig>
      );
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_STORE_MASTER_CONFIG;
}

export function writeCachedStoreMasterConfig(config: StoreMasterConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORE_CONFIG_CACHE_KEY, JSON.stringify(config));
  } catch {
    // ignore storage errors
  }
}

export function readCachedVipMembership(): VipMembershipProfile | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(VIP_MEMBERSHIP_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as VipMembershipProfile;
    if (parsed && typeof parsed.code === 'string' && typeof parsed.expiresAt === 'number') {
      return parsed;
    }
  } catch {
    // ignore
  }
  return null;
}

export function writeCachedVipMembership(
  vip: VipMembershipProfile | null
): void {
  if (typeof window === 'undefined') return;
  try {
    if (!vip) {
      window.localStorage.removeItem(VIP_MEMBERSHIP_CACHE_KEY);
    } else {
      window.localStorage.setItem(VIP_MEMBERSHIP_CACHE_KEY, JSON.stringify(vip));
    }
  } catch {
    // ignore
  }
}

// ============================================================================
// 1. SPLASH VIDEO CONFIG (`settings/appConfig`) & FIREBASE STORAGE UPLOAD
// ============================================================================

export async function fetchAppSplashConfig(): Promise<AppSplashConfig> {
  try {
    const snap = await getDoc(APP_CONFIG_DOC);
    if (!snap.exists()) {
      return readCachedAppSplashConfig();
    }
    const merged = mergeAppSplashConfig(snap.data() as Partial<AppSplashConfig>);
    writeCachedAppSplashConfig(merged);
    return merged;
  } catch {
    return readCachedAppSplashConfig();
  }
}

export function subscribeAppSplashConfig(
  onUpdate: (config: AppSplashConfig) => void
): Unsubscribe {
  return onSnapshot(
    APP_CONFIG_DOC,
    (snap) => {
      if (!snap.exists()) return;
      const merged = mergeAppSplashConfig(
        snap.data() as Partial<AppSplashConfig>
      );
      writeCachedAppSplashConfig(merged);
      onUpdate(merged);
    },
    () => {
      // ignore transient listener errors; cached fallback already active
    }
  );
}

export async function saveAppSplashConfigAdmin(
  actor: AdminActor,
  next: Partial<AppSplashConfig>
): Promise<AppSplashConfig> {
  const now = Date.now();
  const merged = mergeAppSplashConfig({
    ...next,
    splashVideoVersion: now,
    updatedAtMs: now,
  });

  await setDoc(
    APP_CONFIG_DOC,
    {
      splashVideoUrl: merged.splashVideoUrl,
      splashVideoVersion: merged.splashVideoVersion,
      splashEnabled: merged.splashEnabled,
      splashMaxDurationSec: merged.splashMaxDurationSec,
      updatedAtMs: now,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );

  // Also keep settings/branding splashVideoUrl in sync
  try {
    await setDoc(
      doc(db, 'settings', 'branding'),
      {
        splashVideoUrl: merged.splashVideoUrl,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch {
    // non-fatal mirror
  }

  writeCachedAppSplashConfig(merged);

  await logAdminAction(
    actor,
    'update_splash_video',
    'settings',
    'appConfig',
    `Updated splash video (${merged.splashEnabled ? 'ON' : 'OFF'})`,
    {
      splashVideoUrl: merged.splashVideoUrl,
      splashEnabled: merged.splashEnabled,
      splashMaxDurationSec: merged.splashMaxDurationSec,
    }
  );

  return merged;
}

export function uploadSplashVideoToStorage(
  file: File,
  onProgress?: (percent: number) => void
): Promise<string> {
  return new Promise((resolve, reject) => {
    const storageInstance = getFirebaseStorage();
    if (!storageInstance) {
      reject(
        new Error(
          'Firebase Storage is not available in this browser session. Paste a direct .mp4 URL below instead.'
        )
      );
      return;
    }
    const ext = file.name.toLowerCase().endsWith('.webm') ? 'webm' : 'mp4';
    const contentType =
      file.type || (ext === 'webm' ? 'video/webm' : 'video/mp4');
    const storageRef = ref(storageInstance, `branding/splash_${Date.now()}.${ext}`);
    const task = uploadBytesResumable(storageRef, file, {
      contentType,
      cacheControl: 'public, max-age=31536000',
    });

    task.on(
      'state_changed',
      (snapshot) => {
        if (snapshot.totalBytes > 0) {
          const pct = Math.round(
            (snapshot.bytesTransferred / snapshot.totalBytes) * 100
          );
          onProgress?.(pct);
        }
      },
      (error) => {
        reject(
          new Error(
            error?.message ||
              'Firebase Storage upload failed. You can paste a direct .mp4 URL instead.'
          )
        );
      },
      async () => {
        try {
          const url = await getDownloadURL(task.snapshot.ref);
          resolve(url);
        } catch (err) {
          reject(err);
        }
      }
    );
  });
}

// ============================================================================
// 2. MASTER STORE CONFIG (`settings/storeConfig`) + SYNC TO LEGACY DOCS
// ============================================================================

export function subscribeStoreMasterConfig(
  onUpdate: (config: StoreMasterConfig) => void
): Unsubscribe {
  return onSnapshot(
    STORE_CONFIG_DOC,
    (snap) => {
      if (!snap.exists()) {
        onUpdate(readCachedStoreMasterConfig());
        return;
      }
      const merged = mergeStoreMasterConfig(
        snap.data() as Partial<StoreMasterConfig>
      );
      writeCachedStoreMasterConfig(merged);
      onUpdate(merged);
    },
    () => {
      onUpdate(readCachedStoreMasterConfig());
    }
  );
}

export async function saveStoreMasterConfigAdmin(
  actor: AdminActor,
  next: StoreMasterConfig
): Promise<StoreMasterConfig> {
  const now = Date.now();
  const merged = mergeStoreMasterConfig({
    ...next,
    updatedAtMs: now,
  });

  await setDoc(
    STORE_CONFIG_DOC,
    {
      ...merged,
      updatedAtMs: now,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );

  // Keep existing settings/store & settings/rewardRules mirrored for 100% compatibility
  try {
    const digitsOnly = merged.whatsappNumber.replace(/\D/g, '');
    const normalizedPhone = /^9647\d{9}$/.test(digitsOnly)
      ? digitsOnly
      : '9647500000000';
    const storeRef = doc(db, 'settings', 'store');
    const existingStore = await getDoc(storeRef);
    const storePayload: Record<string, unknown> = {
      whatsappPhone: normalizedPhone,
      deliveryFee: merged.deliveryFeeIqd,
      minimumOrder: merged.minimumOrderIqd,
      isStoreOpen: merged.isStoreOpen,
      warehouseLateMinutes: merged.warehouseLateMinutes,
      deliveryHoursText: {
        ku: merged.workingHoursKu,
        ar: merged.workingHoursAr,
        en: merged.workingHoursEn,
      },
    };
    if (!existingStore.exists()) {
      storePayload.storeName = 'SupperMart';
      storePayload.maxOrdersPerHour = 15;
      storePayload.themeColor = '#2E6F40';
    }
    await setDoc(storeRef, storePayload, { merge: true });
  } catch {
    // non-fatal mirror
  }

  try {
    await setDoc(
      doc(db, 'settings', 'rewardRules'),
      {
        baseCashbackRate: Math.min(
          0.15,
          Math.max(0, Number((merged.cashBankPercent / 100).toFixed(4)))
        ),
        defaultDeliveryFeeIqd: merged.deliveryFeeIqd,
        freeDeliveryThresholdIqd: merged.freeDeliveryThresholdIqd,
        minOrderIqd: merged.minimumOrderIqd,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch {
    // non-fatal mirror
  }

  writeCachedStoreMasterConfig(merged);

  await logAdminAction(
    actor,
    'update_store_master_config',
    'settings',
    'storeConfig',
    `Saved master store settings (Delivery ${merged.deliveryFeeIqd} IQD, Free >= ${merged.freeDeliveryThresholdIqd} IQD, Min ${merged.minimumOrderIqd} IQD)`,
    {
      deliveryFeeIqd: merged.deliveryFeeIqd,
      freeDeliveryThresholdIqd: merged.freeDeliveryThresholdIqd,
      minimumOrderIqd: merged.minimumOrderIqd,
      cashBankPercent: merged.cashBankPercent,
      isStoreOpen: merged.isStoreOpen,
      warehouseLateMinutes: merged.warehouseLateMinutes,
      onboardingEnabled: merged.onboardingEnabled,
      membershipPriceIqd: merged.membership.priceIqd,
    }
  );

  return merged;
}

// ============================================================================
// 3. FAST INLINE BULK PRICE & STOCK UPDATES (`products`)
// ============================================================================

export interface QuickProductPriceUpdate {
  id: string;
  nameKu?: string;
  nameAr?: string;
  nameEn?: string;
  ourPrice: number;
  otherShopPrice: number;
  inStock: boolean;
  showInDeals: boolean;
}

export async function bulkUpdateProductsQuickPricesAdmin(
  actor: AdminActor,
  updates: QuickProductPriceUpdate[]
): Promise<number> {
  if (updates.length === 0) return 0;

  const CHUNK_SIZE = 350;
  for (let i = 0; i < updates.length; i += CHUNK_SIZE) {
    const chunk = updates.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const item of chunk) {
      const safeOur = Math.max(250, roundTo250Iqd(item.ourPrice));
      const safeOther = Math.max(safeOur, roundTo250Iqd(item.otherShopPrice));
      const payload: Record<string, unknown> = {
        ourPrice: safeOur,
        marketPrice: safeOther,
        otherShopPrice: safeOther,
        inStock: item.inStock,
        showInDeals: item.showInDeals,
        updatedAt: serverTimestamp(),
      };
      if (typeof item.nameKu === 'string' && item.nameKu.trim()) {
        payload.nameKu = item.nameKu.trim();
      }
      if (typeof item.nameAr === 'string' && item.nameAr.trim()) {
        payload.nameAr = item.nameAr.trim();
      }
      if (typeof item.nameEn === 'string' && item.nameEn.trim()) {
        payload.nameEn = item.nameEn.trim();
      }
      batch.update(doc(db, 'products', item.id), payload);
    }
    await batch.commit();
  }

  await logAdminAction(
    actor,
    'bulk_update_prices',
    'products',
    updates.length === 1 ? updates[0].id : `batch_${updates.length}`,
    `Quick-updated prices/stock for ${updates.length} product(s)`,
    {
      count: updates.length,
      sampleIds: updates.slice(0, 5).map((u) => u.id),
    }
  );

  return updates.length;
}

// ============================================================================
// 4. PHYSICAL VIP MEMBERSHIP CARDS (`membershipCodes` + ATOMIC REDEMPTION)
// ============================================================================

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
  const rawStatus = data.status;
  const status: MembershipCodeStatus =
    rawStatus === 'active' ||
    rawStatus === 'expired' ||
    rawStatus === 'revoked'
      ? rawStatus
      : 'unused';
  return {
    code: normalizeVipCode(String(data.code || id)),
    status,
    planId: String(data.planId || 'suppermart-vip'),
    planName: String(data.planName || 'Suppermart VIP Card'),
    priceIqd: Number(data.priceIqd) || 15000,
    validityDays: Number(data.validityDays) || 30,
    discountPercent: Number(data.discountPercent) || 10,
    freeDelivery: Boolean(data.freeDelivery ?? true),
    cashbackMultiplier: Number(data.cashbackMultiplier) || 2,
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

export async function fetchAllMembershipCodesAdmin(): Promise<
  MembershipCodeRecord[]
> {
  const snap = await getDocs(MEMBERSHIP_CODES_COL);
  return snap.docs
    .map((d) =>
      normalizeMembershipCodeDoc(d.id, d.data() as Record<string, unknown>)
    )
    .sort((a, b) => b.createdAtMs - a.createdAtMs);
}

export async function generateMembershipCodesAdmin(
  actor: AdminActor,
  params: {
    count: number;
    planId: string;
    planName: string;
    priceIqd: number;
    validityDays: number;
    discountPercent: number;
    freeDelivery: boolean;
    cashbackMultiplier: number;
    note?: string;
    linkedOrderId?: string | null;
    existingCodes?: string[];
  }
): Promise<MembershipCodeRecord[]> {
  const codes = generateUniqueVipCodes(params.count, params.existingCodes ?? []);
  const now = Date.now();
  const created: MembershipCodeRecord[] = [];

  const batch = writeBatch(db);
  for (const code of codes) {
    const rec: MembershipCodeRecord = {
      code,
      status: 'unused',
      planId: params.planId || 'suppermart-vip',
      planName: params.planName || 'Suppermart VIP Card',
      priceIqd: roundTo250Iqd(params.priceIqd || 15000),
      validityDays: Math.max(1, Math.round(params.validityDays || 30)),
      discountPercent: Math.max(0, Math.min(50, Math.round(params.discountPercent))),
      freeDelivery: Boolean(params.freeDelivery),
      cashbackMultiplier: Math.max(1, Number(params.cashbackMultiplier) || 2),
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

  await logAdminAction(
    actor,
    'generate_membership_codes',
    'membershipCodes',
    created.length === 1 ? created[0].code : `batch_${created.length}`,
    `Generated ${created.length} physical VIP card code(s)`,
    {
      count: created.length,
      codes: created.slice(0, 5).map((c) => c.code),
      linkedOrderId: params.linkedOrderId || null,
    }
  );

  return created;
}

export async function updateMembershipCodeAdmin(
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
  const normalized = normalizeVipCode(code);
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

  // If revoking or extending an active user's code, mirror onto users/{uid} & customers/{uid}
  if (patch.activatedByUid && (patch.status === 'revoked' || patch.expiresAtMs)) {
    const userPatch: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (patch.status === 'revoked') {
      userPatch['vipMembership.active'] = false;
    }
    if (typeof patch.expiresAtMs === 'number') {
      userPatch['vipMembership.expiresAt'] = patch.expiresAtMs;
    }
    try {
      await updateDoc(doc(db, 'users', patch.activatedByUid), userPatch);
    } catch {
      // user doc may not exist
    }
    try {
      await updateDoc(doc(db, 'customers', patch.activatedByUid), userPatch);
    } catch {
      // customer doc may not exist
    }
  }

  await logAdminAction(
    actor,
    'update_membership_code',
    'membershipCodes',
    normalized,
    `Updated VIP code ${normalized}`,
    patch as Record<string, unknown>
  );
}

export type RedeemCodeErrorCode =
  | 'empty'
  | 'not_authenticated'
  | 'not_found'
  | 'already_used'
  | 'revoked'
  | 'expired'
  | 'unknown';

export interface RedeemCodeResult {
  ok: boolean;
  errorCode?: RedeemCodeErrorCode;
  vipMembership?: VipMembershipProfile;
}

/**
 * Atomically redeems a printed physical VIP Membership Code via Firestore `runTransaction`.
 * Blocks double-use, revoked codes, and invalid codes.
 */
export async function redeemMembershipCodeTransaction(params: {
  rawCode: string;
  uid: string | null;
  fullName: string;
  phoneDisplay: string;
}): Promise<RedeemCodeResult> {
  const code = normalizeVipCode(params.rawCode);
  if (!code || code.length < 4) {
    return { ok: false, errorCode: 'empty' };
  }
  if (!params.uid) {
    return { ok: false, errorCode: 'not_authenticated' };
  }

  const codeRef = doc(db, 'membershipCodes', code);
  const nowMs = Date.now();

  try {
    const userRef = doc(db, 'users', params.uid);
    const vipMembership = await runTransaction(db, async (tx) => {
      // All reads must precede writes inside a Firestore transaction
      const snap = await tx.get(codeRef);
      const userSnap = await tx.get(userRef);

      if (!snap.exists()) {
        throw new Error('ERR_NOT_FOUND');
      }

      const data = snap.data() as Record<string, unknown>;
      const status = String(data.status || 'unused');

      if (status === 'revoked') {
        throw new Error('ERR_REVOKED');
      }
      if (status === 'expired') {
        throw new Error('ERR_EXPIRED');
      }
      if (status !== 'unused') {
        throw new Error('ERR_ALREADY_USED');
      }

      const validityDays = Math.max(1, Number(data.validityDays) || 30);
      const expiresAtMs = nowMs + validityDays * 86_400_000;
      const planName = String(data.planName || 'Suppermart VIP Card');
      const discountPercent = Math.max(
        0,
        Math.min(50, Number(data.discountPercent) || 10)
      );
      const freeDelivery = Boolean(data.freeDelivery ?? true);
      const cashbackMultiplier = Math.max(
        1,
        Number(data.cashbackMultiplier) || 2
      );

      tx.update(codeRef, {
        status: 'active',
        activatedByUid: params.uid,
        activatedByName: (params.fullName || 'Suppermart Customer').slice(0, 120),
        activatedByPhone: (params.phoneDisplay || '').slice(0, 40),
        activatedAtMs: nowMs,
        activatedAt: serverTimestamp(),
        expiresAtMs,
        updatedAtMs: nowMs,
        updatedAt: serverTimestamp(),
      });

      const vip: VipMembershipProfile = {
        active: true,
        code,
        planName,
        discountPercent,
        freeDelivery,
        cashbackMultiplier,
        activatedAt: nowMs,
        expiresAt: expiresAtMs,
      };

      // Update user's existing profile atomically inside the same transaction
      if (userSnap.exists()) {
        tx.update(userRef, {
          vipMembership: vip,
          updatedAt: serverTimestamp(),
        });
      }

      return vip;
    });

    // Best-effort mirror to customers/{uid} & localStorage cache
    writeCachedVipMembership(vipMembership);
    try {
      const custRef = doc(db, 'customers', params.uid);
      const custSnap = await getDoc(custRef);
      if (custSnap.exists()) {
        await updateDoc(custRef, {
          vipMembership,
          updatedAt: serverTimestamp(),
        });
      }
    } catch {
      // non-fatal mirror
    }

    return { ok: true, vipMembership };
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
