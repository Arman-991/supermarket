import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import { signInAnonymously } from 'firebase/auth';
import {
  OperationType,
  auth,
  db,
  handleFirestoreError,
} from '../lib/firebase';
import type {
  OrderRecord,
  PartnerActionRequest,
  PartnerCurrency,
  PartnerDailyAlertMode,
  PartnerLang,
  PartnerPayoutRecord,
  PartnerRecord,
  PartnerSaleRecord,
  PartnerType,
  Product,
} from '../types/grocery';
import {
  computePortalCredentialHash,
  normalizePortalUsername,
} from '../utils/ownerAuthLogic';
import {
  DEFAULT_USD_TO_IQD_RATE,
  computeUnitEconomics,
  formatE164IraqiPhone,
  getLocalDateKey,
} from '../utils/partnerEconomics';
import {
  clearPortalSession,
  establishPortalSession,
} from './firestoreService';
import { logAdminAction, type AdminActor } from '../admin/services/adminFirestoreService';

export const PARTNER_AUTH_SALT = 'suppermart-partner-v1';
export const PARTNER_SESSION_STORAGE_KEY = 'suppermart_partner_session_v1';

export interface StoredPartnerSession {
  partnerId: string;
  partnerName: string;
  partnerType: PartnerType;
  proofHash: string;
  loggedInAtMs: number;
}

function tsToMs(val: unknown): number {
  if (!val) return Date.now();
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number') return val;
  if (typeof val === 'string') {
    const p = Date.parse(val);
    return Number.isNaN(p) ? Date.now() : p;
  }
  if (typeof val === 'object' && 'seconds' in (val as Record<string, unknown>)) {
    return Number((val as { seconds: number }).seconds) * 1000;
  }
  return Date.now();
}

export function normalizePartnerId(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 64);
}

export function mapPartnerDoc(
  snap: QueryDocumentSnapshot<DocumentData> | { id: string; data: () => DocumentData }
): PartnerRecord {
  const d = snap.data();
  const preferredLang: PartnerLang =
    d.preferredLang === 'en' || d.preferredLang === 'ar' || d.preferredLang === 'ckb'
      ? d.preferredLang
      : 'ckb';
  const displayCurrency: PartnerCurrency =
    d.displayCurrency === 'USD' ? 'USD' : 'IQD';
  const partnerType: PartnerType =
    d.partnerType === 'investor_lot' ? 'investor_lot' : 'fba_merchant';
  const dailyAlertMode: PartnerDailyAlertMode =
    d.dailyAlertMode === 'only_if_sold' ? 'only_if_sold' : 'always';

  return {
    id: snap.id,
    name: String(d.name || ''),
    phone: String(d.phone || ''),
    hasWhatsApp: d.hasWhatsApp !== false,
    preferredLang,
    displayCurrency,
    partnerType,
    dailyAlertMode,
    usdToIqdRate:
      typeof d.usdToIqdRate === 'number' && Number.isFinite(d.usdToIqdRate) && d.usdToIqdRate > 0
        ? Math.round(d.usdToIqdRate)
        : DEFAULT_USD_TO_IQD_RATE,
    bankOrWalletNote: String(d.bankOrWalletNote || ''),
    active: d.active !== false,
    loginEmail: typeof d.loginEmail === 'string' && d.loginEmail.trim() ? d.loginEmail.trim().toLowerCase() : null,
    lastAlertSentDate:
      typeof d.lastAlertSentDate === 'string' && d.lastAlertSentDate.trim()
        ? d.lastAlertSentDate.trim().slice(0, 10)
        : null,
    createdAtMs: d.createdAt ? tsToMs(d.createdAt) : undefined,
    updatedAtMs: d.updatedAt ? tsToMs(d.updatedAt) : undefined,
  };
}

function mapPartnerSaleDoc(snap: QueryDocumentSnapshot<DocumentData>): PartnerSaleRecord {
  const d = snap.data();
  return {
    id: snap.id,
    partnerId: String(d.partnerId || ''),
    orderId: String(d.orderId || ''),
    orderRef: String(d.orderRef || ''),
    productId: String(d.productId || ''),
    productNameEn: String(d.productNameEn || ''),
    productNameKu: String(d.productNameKu || ''),
    productNameAr: String(d.productNameAr || ''),
    shelfSlot: String(d.shelfSlot || ''),
    ownerType: d.ownerType === 'investor_lot' ? 'investor_lot' : 'fba_merchant',
    quantity: Math.max(0, Math.round(Number(d.quantity || 0))),
    unitSellingPrice: Math.max(0, Math.round(Number(d.unitSellingPrice || 0))),
    unitWholesaleCost: Math.max(0, Math.round(Number(d.unitWholesaleCost || 0))),
    grossRevenueIqd: Math.max(0, Math.round(Number(d.grossRevenueIqd || 0))),
    commissionPct: Math.max(0, Number(d.commissionPct || 0)),
    profitSharePct: Math.max(0, Number(d.profitSharePct || 0)),
    platformFeeIqd: Math.max(0, Math.round(Number(d.platformFeeIqd || 0))),
    partnerNetEarnedIqd: Math.max(0, Math.round(Number(d.partnerNetEarnedIqd || 0))),
    status: d.status === 'cancelled' ? 'cancelled' : 'active',
    soldDate: String(d.soldDate || getLocalDateKey()),
    soldAtMs: typeof d.soldAtMs === 'number' ? d.soldAtMs : tsToMs(d.createdAt),
  };
}

function mapPartnerPayoutDoc(snap: QueryDocumentSnapshot<DocumentData>): PartnerPayoutRecord {
  const d = snap.data();
  return {
    id: snap.id,
    partnerId: String(d.partnerId || ''),
    periodMonth: String(d.periodMonth || ''),
    unitsSold: Math.max(0, Math.round(Number(d.unitsSold || 0))),
    grossSalesIqd: Math.max(0, Math.round(Number(d.grossSalesIqd || 0))),
    commissionOrShareIqd: Math.max(0, Math.round(Number(d.commissionOrShareIqd || 0))),
    shelfRentUsd: Math.max(0, Number(d.shelfRentUsd || 0)),
    shelfRentIqd: Math.max(0, Math.round(Number(d.shelfRentIqd || 0))),
    usdToIqdRate:
      typeof d.usdToIqdRate === 'number' && d.usdToIqdRate > 0
        ? Math.round(d.usdToIqdRate)
        : DEFAULT_USD_TO_IQD_RATE,
    netPayoutIqd: Math.max(0, Math.round(Number(d.netPayoutIqd || 0))),
    status: d.status === 'paid' ? 'paid' : 'pending',
    paidAtMs: d.paidAt ? tsToMs(d.paidAt) : typeof d.paidAtMs === 'number' ? d.paidAtMs : null,
    paidNote: typeof d.paidNote === 'string' ? d.paidNote : '',
    createdAtMs: d.createdAt ? tsToMs(d.createdAt) : undefined,
    updatedAtMs: d.updatedAt ? tsToMs(d.updatedAt) : undefined,
  };
}

function mapPartnerRequestDoc(snap: QueryDocumentSnapshot<DocumentData>): PartnerActionRequest {
  const d = snap.data();
  return {
    id: snap.id,
    partnerId: String(d.partnerId || ''),
    partnerName: String(d.partnerName || ''),
    productId: String(d.productId || ''),
    productNameEn: String(d.productNameEn || ''),
    productNameKu: String(d.productNameKu || ''),
    productNameAr: String(d.productNameAr || ''),
    shelfSlot: String(d.shelfSlot || ''),
    requestType: d.requestType === 'flash_discount' ? 'flash_discount' : 'restock',
    requestedQty: typeof d.requestedQty === 'number' ? Math.round(d.requestedQty) : null,
    suggestedDiscountPct:
      typeof d.suggestedDiscountPct === 'number' ? Math.round(d.suggestedDiscountPct) : null,
    note: String(d.note || ''),
    status:
      d.status === 'approved' || d.status === 'rejected' ? d.status : 'pending',
    adminNote: typeof d.adminNote === 'string' ? d.adminNote : '',
    createdAtMs: tsToMs(d.createdAt),
    updatedAtMs: tsToMs(d.updatedAt),
  };
}

// --- Partner Session Persistence (sessionStorage only) ---

export function loadStoredPartnerSession(): StoredPartnerSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(PARTNER_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredPartnerSession>;
    if (
      typeof parsed.partnerId === 'string' &&
      parsed.partnerId.trim() &&
      typeof parsed.proofHash === 'string' &&
      parsed.proofHash.length === 64
    ) {
      return {
        partnerId: parsed.partnerId,
        partnerName: String(parsed.partnerName || parsed.partnerId),
        partnerType: parsed.partnerType === 'investor_lot' ? 'investor_lot' : 'fba_merchant',
        proofHash: parsed.proofHash,
        loggedInAtMs: Number(parsed.loggedInAtMs || Date.now()),
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveStoredPartnerSession(session: StoredPartnerSession): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(PARTNER_SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // ignore storage limits
  }
}

export function clearStoredPartnerSession(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(PARTNER_SESSION_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export async function loginPartnerWithPasscode(
  partnerIdInput: string,
  passcodeInput: string
): Promise<{ ok: true; partner: PartnerRecord; session: StoredPartnerSession } | { ok: false; error: string }> {
  const cleanId = normalizePartnerId(partnerIdInput);
  const cleanPass = passcodeInput.trim();
  if (!cleanId || cleanPass.length < 4) {
    return { ok: false, error: 'Please enter a valid Partner ID and passcode (min 4 characters).' };
  }

  try {
    if (!auth.currentUser) {
      await signInAnonymously(auth);
    }
    const proofHash = await computePortalCredentialHash(
      PARTNER_AUTH_SALT,
      cleanId,
      cleanPass
    );
    await establishPortalSession({
      role: 'partner',
      actorId: cleanId,
      proofHash,
    });

    const partnerSnap = await getDoc(doc(db, 'partners', cleanId));
    if (!partnerSnap.exists()) {
      await clearPortalSession();
      return { ok: false, error: 'Partner account not found or inactive.' };
    }
    const partner = mapPartnerDoc({
      id: partnerSnap.id,
      data: () => partnerSnap.data(),
    });
    if (!partner.active) {
      await clearPortalSession();
      return { ok: false, error: 'This partner account is currently paused.' };
    }

    const session: StoredPartnerSession = {
      partnerId: partner.id,
      partnerName: partner.name,
      partnerType: partner.partnerType,
      proofHash,
      loggedInAtMs: Date.now(),
    };
    saveStoredPartnerSession(session);
    return { ok: true, partner, session };
  } catch {
    return {
      ok: false,
      error: 'Invalid Partner ID or passcode. Please check with SupperMart Admin.',
    };
  }
}

export async function signOutPartnerPortal(): Promise<void> {
  clearStoredPartnerSession();
  await clearPortalSession().catch(() => undefined);
}

// --- Partner Portal Strictly Isolated Reads & Actions ---

export async function fetchIsolatedPartnerPortalData(partnerId: string): Promise<{
  partner: PartnerRecord;
  products: Product[];
  sales: PartnerSaleRecord[];
  payouts: PartnerPayoutRecord[];
  requests: PartnerActionRequest[];
}> {
  const cleanId = normalizePartnerId(partnerId);
  if (!cleanId) {
    throw new Error('Missing partner ID');
  }

  try {
    const [partnerSnap, productsSnap, salesSnap, payoutsSnap, requestsSnap] =
      await Promise.all([
        getDoc(doc(db, 'partners', cleanId)),
        getDocs(
          query(
            collection(db, 'products'),
            where('partnerId', '==', cleanId),
            limit(120)
          )
        ),
        getDocs(
          query(
            collection(db, 'partnerSales'),
            where('partnerId', '==', cleanId),
            limit(300)
          )
        ),
        getDocs(
          query(
            collection(db, 'partnerPayouts'),
            where('partnerId', '==', cleanId),
            limit(60)
          )
        ),
        getDocs(
          query(
            collection(db, 'partnerRequests'),
            where('partnerId', '==', cleanId),
            limit(60)
          )
        ),
      ]);

    if (!partnerSnap.exists()) {
      throw new Error('Partner profile not found.');
    }

    const partner = mapPartnerDoc({
      id: partnerSnap.id,
      data: () => partnerSnap.data(),
    });

    const products: Product[] = productsSnap.docs.map((s) => {
      const d = s.data();
      return {
        id: s.id,
        itemCode: typeof d.itemCode === 'string' ? d.itemCode : undefined,
        sku: typeof d.sku === 'string' ? d.sku : undefined,
        categoryId: String(d.categoryId || ''),
        subcategoryId: String(d.subcategoryId || ''),
        nameKu: String(d.nameKu || ''),
        nameAr: String(d.nameAr || ''),
        nameEn: String(d.nameEn || ''),
        size: String(d.size || ''),
        ourPrice: Number(d.ourPrice || 0),
        marketPrice: Number(d.marketPrice || 0),
        imageUrl: String(d.imageUrl || ''),
        section:
          d.section === 'deals' ||
          d.section === 'popular' ||
          d.section === 'new' ||
          d.section === 'recommended'
            ? d.section
            : 'popular',
        inStock: d.inStock !== false,
        isActive: Boolean(d.isActive),
        stock: typeof d.stock === 'number' ? d.stock : undefined,
        costPrice: typeof d.costPrice === 'number' ? d.costPrice : undefined,
        ownerType:
          d.ownerType === 'fba_merchant' || d.ownerType === 'investor_lot'
            ? d.ownerType
            : 'suppermart',
        partnerId: typeof d.partnerId === 'string' ? d.partnerId : null,
        isPerishable: d.isPerishable === true,
        shelfSlot: typeof d.shelfSlot === 'string' ? d.shelfSlot : '',
        qtyOnShelf:
          typeof d.qtyOnShelf === 'number'
            ? Math.max(0, Math.floor(d.qtyOnShelf))
            : typeof d.stock === 'number'
              ? Math.max(0, Math.floor(d.stock))
              : 0,
        qtyInitial:
          typeof d.qtyInitial === 'number'
            ? Math.max(0, Math.floor(d.qtyInitial))
            : undefined,
        wholesaleCost:
          typeof d.wholesaleCost === 'number'
            ? Math.max(0, Math.round(d.wholesaleCost))
            : typeof d.costPrice === 'number'
              ? Math.max(0, Math.round(d.costPrice))
              : 0,
        sellingPrice:
          typeof d.sellingPrice === 'number'
            ? Math.max(0, Math.round(d.sellingPrice))
            : Math.max(0, Math.round(Number(d.ourPrice || 0))),
        shelfRentMonthlyUsd:
          typeof d.shelfRentMonthlyUsd === 'number'
            ? Math.max(0, d.shelfRentMonthlyUsd)
            : undefined,
        commissionPct:
          typeof d.commissionPct === 'number' ? d.commissionPct : undefined,
        profitSharePct:
          typeof d.profitSharePct === 'number' ? d.profitSharePct : undefined,
        receivedDate: typeof d.receivedDate === 'string' ? d.receivedDate : null,
        expiryDate: typeof d.expiryDate === 'string' ? d.expiryDate : null,
        createdAt: d.createdAt ? tsToMs(d.createdAt) : null,
        updatedAt: d.updatedAt ? tsToMs(d.updatedAt) : null,
      };
    });

    const sales = salesSnap.docs
      .map(mapPartnerSaleDoc)
      .sort((a, b) => b.soldAtMs - a.soldAtMs);
    const payouts = payoutsSnap.docs
      .map(mapPartnerPayoutDoc)
      .sort((a, b) => b.periodMonth.localeCompare(a.periodMonth));
    const requests = requestsSnap.docs
      .map(mapPartnerRequestDoc)
      .sort((a, b) => b.createdAtMs - a.createdAtMs);

    return { partner, products, sales, payouts, requests };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `partners/${cleanId}`);
  }
}

export async function submitPartnerActionRequest(params: {
  partner: PartnerRecord;
  product: Product;
  requestType: 'restock' | 'flash_discount';
  requestedQty?: number;
  suggestedDiscountPct?: number;
  note: string;
}): Promise<PartnerActionRequest> {
  const reqId = `preq_${params.partner.id.slice(0, 20)}_${Date.now().toString(36)}`;
  const path = `partnerRequests/${reqId}`;
  const cleanDiscount =
    params.requestType === 'flash_discount'
      ? Math.max(10, Math.min(25, Math.round(params.suggestedDiscountPct ?? 15)))
      : null;
  const cleanQty =
    params.requestType === 'restock'
      ? Math.max(1, Math.min(10000, Math.round(params.requestedQty ?? 20)))
      : null;

  const payload = {
    id: reqId,
    partnerId: params.partner.id,
    partnerName: params.partner.name.slice(0, 100),
    productId: params.product.id.slice(0, 80),
    productNameEn: (params.product.nameEn || params.product.nameKu || '').slice(0, 120),
    productNameKu: (params.product.nameKu || params.product.nameEn || '').slice(0, 120),
    productNameAr: (params.product.nameAr || params.product.nameEn || '').slice(0, 120),
    shelfSlot: (params.product.shelfSlot || '').slice(0, 32),
    requestType: params.requestType,
    requestedQty: cleanQty,
    suggestedDiscountPct: cleanDiscount,
    note: params.note.trim().slice(0, 300),
    status: 'pending' as const,
    adminNote: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'partnerRequests', reqId), payload);
    const now = Date.now();
    return {
      ...payload,
      createdAtMs: now,
      updatedAtMs: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updatePartnerSelfPreferences(
  partnerId: string,
  updates: { preferredLang?: PartnerLang; displayCurrency?: PartnerCurrency }
): Promise<void> {
  const path = `partners/${partnerId}`;
  try {
    await updateDoc(doc(db, 'partners', partnerId), {
      ...(updates.preferredLang ? { preferredLang: updates.preferredLang } : {}),
      ...(updates.displayCurrency ? { displayCurrency: updates.displayCurrency } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    // Non-fatal if previewing as owner or offline
    console.warn(`Partner preference sync skipped (${path}):`, error);
  }
}

// --- Owner Admin Panel CRUD for Partners, Payouts, Sales, & Requests ---

export async function fetchAllPartnersAdmin(): Promise<PartnerRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'partners'), limit(150)));
    return snap.docs.map(mapPartnerDoc).sort((a, b) => a.name.localeCompare(b.name));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'partners');
  }
}

export async function fetchAllPartnerSalesAdmin(): Promise<PartnerSaleRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'partnerSales'), limit(500)));
    return snap.docs
      .map(mapPartnerSaleDoc)
      .sort((a, b) => b.soldAtMs - a.soldAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'partnerSales');
  }
}

export async function fetchAllPartnerPayoutsAdmin(): Promise<PartnerPayoutRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'partnerPayouts'), limit(300)));
    return snap.docs
      .map(mapPartnerPayoutDoc)
      .sort((a, b) => b.periodMonth.localeCompare(a.periodMonth));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'partnerPayouts');
  }
}

export async function fetchAllPartnerRequestsAdmin(): Promise<PartnerActionRequest[]> {
  try {
    const snap = await getDocs(query(collection(db, 'partnerRequests'), limit(200)));
    return snap.docs
      .map(mapPartnerRequestDoc)
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'partnerRequests');
  }
}

export async function savePartnerAdmin(
  actor: AdminActor,
  partner: PartnerRecord,
  options: { isNew: boolean; newPasscode?: string }
): Promise<PartnerRecord> {
  const cleanId = normalizePartnerId(partner.id || partner.name || `partner-${Date.now()}`);
  const formattedPhone = formatE164IraqiPhone(partner.phone) || partner.phone.trim().slice(0, 24);
  const path = `partners/${cleanId}`;

  const payload: Record<string, unknown> = {
    id: cleanId,
    name: partner.name.trim().slice(0, 100),
    phone: formattedPhone.slice(0, 24),
    hasWhatsApp: Boolean(partner.hasWhatsApp),
    preferredLang:
      partner.preferredLang === 'en' || partner.preferredLang === 'ar'
        ? partner.preferredLang
        : 'ckb',
    displayCurrency: partner.displayCurrency === 'USD' ? 'USD' : 'IQD',
    partnerType: partner.partnerType === 'investor_lot' ? 'investor_lot' : 'fba_merchant',
    dailyAlertMode:
      partner.dailyAlertMode === 'only_if_sold' ? 'only_if_sold' : 'always',
    usdToIqdRate: Math.max(
      500,
      Math.min(10000, Math.round(partner.usdToIqdRate || DEFAULT_USD_TO_IQD_RATE))
    ),
    bankOrWalletNote: (partner.bankOrWalletNote || '').trim().slice(0, 240),
    active: Boolean(partner.active),
    loginEmail: partner.loginEmail ? partner.loginEmail.trim().toLowerCase().slice(0, 160) : null,
    lastAlertSentDate: partner.lastAlertSentDate ?? null,
    updatedAt: serverTimestamp(),
  };

  if (options.isNew) {
    payload.createdAt = serverTimestamp();
  }

  try {
    const batch = writeBatch(db);
    const partnerRef = doc(db, 'partners', cleanId);
    if (options.isNew) {
      batch.set(partnerRef, payload);
    } else {
      batch.set(partnerRef, payload, { merge: true });
    }

    const passcode = options.newPasscode?.trim();
    if (passcode && passcode.length >= 4) {
      const passwordHash = await computePortalCredentialHash(
        PARTNER_AUTH_SALT,
        cleanId,
        passcode
      );
      batch.set(doc(db, 'partnerSecrets', cleanId), {
        partnerId: cleanId,
        passwordHash,
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    await logAdminAction(
      actor,
      options.isNew ? 'CREATE_PARTNER' : 'UPDATE_PARTNER',
      'partners',
      cleanId,
      `${options.isNew ? 'Created' : 'Updated'} ${partner.partnerType} partner ${partner.name}`
    );

    return {
      ...partner,
      id: cleanId,
      phone: formattedPhone,
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deletePartnerAdmin(
  actor: AdminActor,
  partner: PartnerRecord
): Promise<void> {
  const path = `partners/${partner.id}`;
  try {
    await deleteDoc(doc(db, 'partners', partner.id));
    await deleteDoc(doc(db, 'partnerSecrets', partner.id)).catch(() => undefined);
    await logAdminAction(
      actor,
      'DELETE_PARTNER',
      'partners',
      partner.id,
      `Deleted partner ${partner.name}`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function markPartnerDailyAlertSentAdmin(
  actor: AdminActor,
  partnerId: string,
  dateKey: string
): Promise<void> {
  const path = `partners/${partnerId}`;
  try {
    await updateDoc(doc(db, 'partners', partnerId), {
      lastAlertSentDate: dateKey.slice(0, 10),
      updatedAt: serverTimestamp(),
    });
    await logAdminAction(
      actor,
      'SEND_PARTNER_WHATSAPP_DIGEST',
      'partners',
      partnerId,
      `Dispatched daily WhatsApp update for ${dateKey}`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markPartnerPayoutPaidAdmin(
  actor: AdminActor,
  params: {
    partner: PartnerRecord;
    periodMonth: string;
    unitsSold: number;
    grossSalesIqd: number;
    commissionOrShareIqd: number;
    shelfRentUsd: number;
    shelfRentIqd: number;
    netPayoutIqd: number;
    paidNote?: string;
  }
): Promise<PartnerPayoutRecord> {
  const payoutId = `${params.partner.id}_${params.periodMonth.replace(/[^0-9-]/g, '')}`.slice(
    0,
    80
  );
  const path = `partnerPayouts/${payoutId}`;
  const payload = {
    id: payoutId,
    partnerId: params.partner.id,
    periodMonth: params.periodMonth.slice(0, 10),
    unitsSold: Math.max(0, Math.round(params.unitsSold)),
    grossSalesIqd: Math.max(0, Math.round(params.grossSalesIqd)),
    commissionOrShareIqd: Math.max(0, Math.round(params.commissionOrShareIqd)),
    shelfRentUsd: Math.max(0, Number(params.shelfRentUsd)),
    shelfRentIqd: Math.max(0, Math.round(params.shelfRentIqd)),
    usdToIqdRate: Math.max(
      500,
      Math.round(params.partner.usdToIqdRate || DEFAULT_USD_TO_IQD_RATE)
    ),
    netPayoutIqd: Math.max(0, Math.round(params.netPayoutIqd)),
    status: 'paid' as const,
    paidAt: serverTimestamp(),
    paidNote: (params.paidNote || 'Settled via SupperMart Admin').trim().slice(0, 240),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'partnerPayouts', payoutId), payload, { merge: true });
    await logAdminAction(
      actor,
      'MARK_PARTNER_PAYOUT_PAID',
      'partnerPayouts',
      payoutId,
      `Marked ${params.periodMonth} payout PAID (${params.netPayoutIqd} IQD) for ${params.partner.name}`
    );
    const now = Date.now();
    return {
      ...payload,
      paidAtMs: now,
      createdAtMs: now,
      updatedAtMs: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function reviewPartnerActionRequestAdmin(
  actor: AdminActor,
  request: PartnerActionRequest,
  decision: 'approved' | 'rejected',
  adminNote: string,
  applyFlashDiscountToProduct?: { currentPrice: number }
): Promise<void> {
  const path = `partnerRequests/${request.id}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'partnerRequests', request.id), {
      status: decision,
      adminNote: adminNote.trim().slice(0, 300),
      updatedAt: serverTimestamp(),
    });

    if (
      decision === 'approved' &&
      request.requestType === 'flash_discount' &&
      request.suggestedDiscountPct &&
      applyFlashDiscountToProduct &&
      applyFlashDiscountToProduct.currentPrice > 0
    ) {
      const discounted = Math.max(
        250,
        Math.round(
          (applyFlashDiscountToProduct.currentPrice *
            (1 - request.suggestedDiscountPct / 100)) /
            250
        ) * 250
      );
      batch.update(doc(db, 'products', request.productId), {
        ourPrice: discounted,
        sellingPrice: discounted,
        showInDeals: true,
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    await logAdminAction(
      actor,
      `PARTNER_REQUEST_${decision.toUpperCase()}`,
      'partnerRequests',
      request.id,
      `${decision} ${request.requestType} for ${request.productNameEn} (${request.partnerName})`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Atomic Shelf Inventory & Partner Sales Sync
 * -----------------------------------------------------------------------------
 * - `mode === 'decrement'`: Triggered when an order is Confirmed (Admin) or Picked/Ready
 *   (Warehouse). Guarded by `orders/{orderId}.partnerInventorySynced !== true` so shelf
 *   quantities are NEVER decremented twice. Atomically decrements `products/{id}.qtyOnShelf`
 *   and writes zero-PII `partnerSales/{orderId}_{productId}` records.
 * - `mode === 'restore'`: Triggered when a COD order is Cancelled or marked Fake after
 *   previously decrementing shelf stock. Restores `qtyOnShelf` atomically and marks the
 *   corresponding `partnerSales` rows `'cancelled'`.
 */
export async function syncOrderPartnerInventory(
  order: OrderRecord,
  mode: 'decrement' | 'restore'
): Promise<boolean> {
  if (!order?.id || !Array.isArray(order.items) || order.items.length === 0) {
    return false;
  }

  try {
    const orderRef = doc(db, 'orders', order.id);
    const orderSnap = await getDoc(orderRef);
    if (!orderSnap.exists()) return false;
    const od = orderSnap.data();

    if (mode === 'decrement' && od.partnerInventorySynced === true) {
      return false;
    }
    if (mode === 'restore') {
      if (od.partnerInventorySynced !== true || od.partnerInventoryRestored === true) {
        return false;
      }
    }

    // Aggregate quantities per productId in this order
    const qtyByProduct = new Map<string, { qty: number; lineTotal: number; ourPrice: number }>();
    for (const item of order.items) {
      if (!item.productId) continue;
      const prev = qtyByProduct.get(item.productId) ?? {
        qty: 0,
        lineTotal: 0,
        ourPrice: item.ourPrice || 0,
      };
      prev.qty += Math.max(1, Math.round(item.quantity || 1));
      prev.lineTotal += Math.max(0, Math.round(item.lineTotal || 0));
      qtyByProduct.set(item.productId, prev);
    }

    const batch = writeBatch(db);
    let touchedCount = 0;

    for (const [productId, agg] of qtyByProduct.entries()) {
      const prodRef = doc(db, 'products', productId);
      const prodSnap = await getDoc(prodRef);
      if (!prodSnap.exists()) continue;
      const pd = prodSnap.data();

      const hasTrackedShelf =
        typeof pd.qtyOnShelf === 'number' ||
        pd.ownerType === 'fba_merchant' ||
        pd.ownerType === 'investor_lot';

      if (!hasTrackedShelf) continue;

      const currentQty = Math.max(
        0,
        Math.floor(
          typeof pd.qtyOnShelf === 'number'
            ? pd.qtyOnShelf
            : typeof pd.stock === 'number'
              ? pd.stock
              : 0
        )
      );

      if (mode === 'decrement') {
        const delta = Math.min(currentQty, agg.qty);
        const nextQty = Math.max(0, currentQty - delta);
        batch.update(prodRef, {
          qtyOnShelf: delta > 0 ? increment(-delta) : 0,
          inStock: nextQty > 0,
          updatedAt: serverTimestamp(),
        });
        touchedCount += 1;

        const isPartnerOwned =
          pd.isPerishable !== true &&
          (pd.ownerType === 'fba_merchant' || pd.ownerType === 'investor_lot') &&
          typeof pd.partnerId === 'string' &&
          pd.partnerId.trim().length > 0;

        if (isPartnerOwned) {
          const prodObj: Product = {
            id: productId,
            categoryId: String(pd.categoryId || ''),
            subcategoryId: String(pd.subcategoryId || ''),
            nameKu: String(pd.nameKu || ''),
            nameAr: String(pd.nameAr || ''),
            nameEn: String(pd.nameEn || ''),
            size: String(pd.size || ''),
            ourPrice: Number(pd.ourPrice || agg.ourPrice || 0),
            marketPrice: Number(pd.marketPrice || 0),
            imageUrl: String(pd.imageUrl || ''),
            section: 'popular',
            isActive: true,
            ownerType: pd.ownerType,
            partnerId: pd.partnerId,
            wholesaleCost:
              typeof pd.wholesaleCost === 'number'
                ? pd.wholesaleCost
                : typeof pd.costPrice === 'number'
                  ? pd.costPrice
                  : 0,
            sellingPrice:
              typeof pd.sellingPrice === 'number'
                ? pd.sellingPrice
                : Number(pd.ourPrice || agg.ourPrice || 0),
            commissionPct:
              typeof pd.commissionPct === 'number' ? pd.commissionPct : undefined,
            profitSharePct:
              typeof pd.profitSharePct === 'number' ? pd.profitSharePct : undefined,
          };
          const econ = computeUnitEconomics(prodObj);
          const grossRevenueIqd = Math.max(
            0,
            Math.round(agg.lineTotal || econ.sellingPriceIqd * agg.qty)
          );
          const platformFeeIqd = econ.platformUnitShareIqd * agg.qty;
          const partnerNetEarnedIqd = Math.max(0, grossRevenueIqd - platformFeeIqd);
          const saleId = `${order.id}_${productId}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
          const soldAtMs = order.createdAtMs || Date.now();

          batch.set(doc(db, 'partnerSales', saleId), {
            id: saleId,
            partnerId: pd.partnerId.trim().slice(0, 64),
            orderId: order.id.slice(0, 80),
            orderRef: (order.orderNumber || order.id).slice(0, 32),
            productId: productId.slice(0, 80),
            productNameEn: prodObj.nameEn.slice(0, 120),
            productNameKu: prodObj.nameKu.slice(0, 120),
            productNameAr: prodObj.nameAr.slice(0, 120),
            shelfSlot: String(pd.shelfSlot || '').slice(0, 32),
            ownerType: pd.ownerType,
            quantity: agg.qty,
            unitSellingPrice: econ.sellingPriceIqd,
            unitWholesaleCost: econ.wholesaleCostIqd,
            grossRevenueIqd,
            commissionPct: econ.commissionPct,
            profitSharePct: econ.profitSharePct,
            platformFeeIqd,
            partnerNetEarnedIqd,
            status: 'active',
            soldDate: getLocalDateKey(soldAtMs),
            soldAtMs,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } else {
        // restore
        batch.update(prodRef, {
          qtyOnShelf: increment(agg.qty),
          inStock: true,
          updatedAt: serverTimestamp(),
        });
        touchedCount += 1;

        const isPartnerOwned =
          (pd.ownerType === 'fba_merchant' || pd.ownerType === 'investor_lot') &&
          typeof pd.partnerId === 'string' &&
          pd.partnerId.trim().length > 0;
        if (isPartnerOwned) {
          const saleId = `${order.id}_${productId}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
          const saleSnap = await getDoc(doc(db, 'partnerSales', saleId));
          if (saleSnap.exists()) {
            batch.update(doc(db, 'partnerSales', saleId), {
              status: 'cancelled',
              updatedAt: serverTimestamp(),
            });
          }
        }
      }
    }

    if (mode === 'decrement') {
      batch.update(orderRef, {
        partnerInventorySynced: true,
        updatedAt: serverTimestamp(),
      });
    } else if (touchedCount > 0) {
      batch.update(orderRef, {
        partnerInventoryRestored: true,
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return touchedCount > 0;
  } catch (err) {
    console.warn('Partner shelf inventory sync skipped:', err);
    return false;
  }
}

export async function lookupPartnerIdForUnifiedLogin(rawInput: string): Promise<string> {
  return normalizePartnerId(normalizePortalUsername(rawInput) || rawInput);
}
