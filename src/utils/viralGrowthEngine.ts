import type {
  Language,
  OrderRecord,
  Product,
  PromoCodeAnalyticsRow,
  PromoCodeRecord,
  ReferralCodeLookup,
  ResolvedCartLine,
} from '../types/grocery';
import { formatIqdNumber, normalizeDigits } from './supermarketLogic';

export const REFERRAL_DISCOUNT_IQD = 3000;
export const REFERRAL_REWARD_IQD = 3000;
export const REFERRAL_MIN_ORDER_IQD = 20000;
export const REFERRAL_CREDIT_EXPIRY_DAYS = 30;

export const STORY_REWARD_IQD = 2000;
export const STORY_CREDIT_EXPIRY_DAYS = 30;

export const DAILY_250_DEAL_PRICE_IQD = 250;
export const DAILY_250_MIN_NON_DEAL_IQD = 15000;
export const DAILY_250_MAX_ACTIVE_PRODUCTS = 3;

export const REF_CODE_SESSION_KEY = 'suppermart_captured_ref_code_v1';
export const REF_CODE_LOCAL_KEY = 'suppermart_captured_ref_code_persist_v1';

const ARABIC_KURDISH_TO_LATIN: Record<string, string> = {
  ا: 'A',
  أ: 'A',
  إ: 'A',
  آ: 'A',
  ب: 'B',
  پ: 'P',
  ت: 'T',
  ث: 'TH',
  ج: 'J',
  چ: 'CH',
  ح: 'H',
  خ: 'KH',
  د: 'D',
  ذ: 'Z',
  ر: 'R',
  ڕ: 'R',
  ز: 'Z',
  ژ: 'ZH',
  س: 'S',
  ش: 'SH',
  ص: 'S',
  ض: 'D',
  ط: 'T',
  ظ: 'Z',
  ع: 'A',
  غ: 'GH',
  ف: 'F',
  ڤ: 'V',
  ق: 'Q',
  ک: 'K',
  ك: 'K',
  گ: 'G',
  ل: 'L',
  ڵ: 'L',
  م: 'M',
  ن: 'N',
  ه: 'H',
  ە: 'A',
  ھ: 'H',
  و: 'W',
  ۆ: 'O',
  وو: 'U',
  ي: 'Y',
  ی: 'Y',
  ێ: 'E',
  ئ: 'A',
  ة: 'A',
  ى: 'A',
};

/**
 * Extracts a clean display first name from a customer's full name.
 */
export function extractFirstName(fullName?: string | null): string {
  const cleaned = (fullName || '').trim().replace(/\s+/g, ' ');
  if (!cleaned) return 'Friend';
  return cleaned.split(' ')[0].slice(0, 24);
}

/**
 * Normalizes any promo or referral code into uppercase alphanumeric + dash/underscore.
 */
export function normalizePromoCode(raw?: string | null): string {
  return normalizeDigits(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 24);
}

/**
 * Transliterates Kurdish/Arabic/Latin first name into 3-7 clean uppercase A-Z letters.
 */
export function sanitizeNamePrefixForCode(fullName?: string | null): string {
  const first = extractFirstName(fullName);
  let out = '';
  for (const ch of first) {
    if (/[a-zA-Z]/.test(ch)) {
      out += ch.toUpperCase();
    } else if (ARABIC_KURDISH_TO_LATIN[ch]) {
      out += ARABIC_KURDISH_TO_LATIN[ch];
    }
  }
  const letters = out.replace(/[^A-Z]/g, '').slice(0, 7);
  if (letters.length >= 3) return letters;
  if (letters.length > 0) return (letters + 'MART').slice(0, 5);
  return 'SUPPER';
}

/**
 * Deterministic 32-bit FNV-1a hash helper (sync, browser + Node compatible).
 */
export function fnv1aHex(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

/**
 * Hashes a normalized Iraqi phone number so referralCodes/{CODE} can block
 * same-phone self-referrals without exposing raw phone PII in public lookup docs.
 */
export function hashPhoneForReferralGuard(phoneNormalized?: string | null): string {
  const digits = normalizeDigits(phoneNormalized || '').replace(/[^\d]/g, '');
  if (digits.length < 9) return '';
  return `ph_${fnv1aHex(`sm_ref_v1:${digits}`)}_${fnv1aHex(`rev:${digits.split('').reverse().join('')}`)}`;
}

/**
 * Auto-generates a clean, personal uppercase referral code like `ARMAN34` or `SARA82`.
 * When `seed` (e.g. uid) is supplied without a salt, produces a stable 2-3 digit suffix.
 */
export function generatePersonalReferralCode(
  fullName?: string | null,
  seed?: string | null,
  salt = 0
): string {
  const prefix = sanitizeNamePrefixForCode(fullName);
  let num: number;
  if (seed && seed.trim().length > 0) {
    const h = parseInt(fnv1aHex(`${seed.trim()}:${salt}`), 16);
    num = 10 + (h % 989); // 10..998 (2 or 3 digits)
  } else {
    num = Math.floor(10 + Math.random() * 989);
  }
  return `${prefix}${num}`;
}

/**
 * Returns true if the stored code is missing or still uses an old generic `BF-...` format.
 */
export function needsPersonalReferralUpgrade(code?: string | null): boolean {
  const clean = normalizePromoCode(code);
  if (!clean || clean.length < 4) return true;
  if (clean.startsWith('BF-') || clean.startsWith('SM-')) return true;
  return false;
}

// --- Deep Link ?ref=CODE Persistence ---

export function saveStoredRefCode(rawCode?: string | null): string | null {
  const code = normalizePromoCode(rawCode);
  if (code.length < 4) return null;
  if (typeof window !== 'undefined') {
    try {
      window.sessionStorage.setItem(REF_CODE_SESSION_KEY, code);
      window.localStorage.setItem(REF_CODE_LOCAL_KEY, code);
    } catch {
      // ignore storage quota restrictions
    }
  }
  return code;
}

export function getStoredRefCode(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const fromSession = window.sessionStorage.getItem(REF_CODE_SESSION_KEY);
    if (fromSession && fromSession.trim().length >= 4) {
      return normalizePromoCode(fromSession);
    }
    const fromLocal = window.localStorage.getItem(REF_CODE_LOCAL_KEY);
    if (fromLocal && fromLocal.trim().length >= 4) {
      return normalizePromoCode(fromLocal);
    }
  } catch {
    // ignore storage restrictions
  }
  return null;
}

export function clearStoredRefCode(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(REF_CODE_SESSION_KEY);
    window.localStorage.removeItem(REF_CODE_LOCAL_KEY);
  } catch {
    // ignore storage restrictions
  }
}

/**
 * Reads `?ref=CODE` from the browser URL (if present), persists it, and returns the active captured code.
 */
export function captureRefCodeFromUrl(searchString?: string): string | null {
  const search =
    searchString !== undefined
      ? searchString
      : typeof window !== 'undefined'
        ? window.location.search
        : '';
  if (search) {
    const params = new URLSearchParams(search);
    const refParam = params.get('ref');
    if (refParam && normalizePromoCode(refParam).length >= 4) {
      return saveStoredRefCode(refParam);
    }
  }
  return getStoredRefCode();
}

// --- Daily 250 IQD Loss-Leader Deals Engine ---

export interface Daily250DealsEvaluation {
  nonDealSubtotalIqd: number;
  dealSubtotalIqd: number;
  dealLines: ResolvedCartLine[];
  totalDealUnits: number;
  hasDealInCart: boolean;
  isUnlocked: boolean;
  remainingToUnlockIqd: number;
  progressPct: number;
  hasLockedDealViolation: boolean;
  hasMultipleDealsViolation: boolean;
  primaryDealProductId: string | null;
}

export function isDaily250DealProduct(product?: Pick<Product, 'isDaily250Deal'> | null): boolean {
  return Boolean(product?.isDaily250Deal === true);
}

export function evaluateDaily250DealsCart(
  lines: ResolvedCartLine[],
  minNonDealIqd = DAILY_250_MIN_NON_DEAL_IQD
): Daily250DealsEvaluation {
  let nonDealSubtotalIqd = 0;
  let dealSubtotalIqd = 0;
  let totalDealUnits = 0;
  const dealLines: ResolvedCartLine[] = [];

  for (const line of lines) {
    if (isDaily250DealProduct(line.product)) {
      dealLines.push(line);
      totalDealUnits += Math.max(0, line.quantity);
      dealSubtotalIqd += Math.max(0, Math.round(line.lineTotal));
    } else {
      nonDealSubtotalIqd += Math.max(0, Math.round(line.lineTotal));
    }
  }

  const isUnlocked = nonDealSubtotalIqd >= minNonDealIqd;
  const remainingToUnlockIqd = Math.max(0, minNonDealIqd - nonDealSubtotalIqd);
  const progressPct =
    minNonDealIqd > 0
      ? Math.min(100, Math.round((nonDealSubtotalIqd / minNonDealIqd) * 100))
      : 100;
  const hasDealInCart = dealLines.length > 0;
  const hasLockedDealViolation = hasDealInCart && !isUnlocked;
  const hasMultipleDealsViolation = totalDealUnits > 1 || dealLines.length > 1;

  return {
    nonDealSubtotalIqd,
    dealSubtotalIqd,
    dealLines,
    totalDealUnits,
    hasDealInCart,
    isUnlocked,
    remainingToUnlockIqd,
    progressPct,
    hasLockedDealViolation,
    hasMultipleDealsViolation,
    primaryDealProductId: dealLines[0]?.product.id ?? null,
  };
}

// --- Checkout Promo & Referral Validation Engine ---

export type PromoRejectionReason =
  | 'empty'
  | 'not_found'
  | 'self_referral'
  | 'phone_match'
  | 'not_first_order'
  | 'below_min_order'
  | 'inactive'
  | 'expired'
  | 'max_uses_reached';

export interface PromoValidationResult {
  valid: boolean;
  code: string;
  type: 'referral' | 'campaign' | null;
  discountIqd: number;
  minOrderIqd: number;
  referrerUid: string | null;
  referrerFirstName: string | null;
  campaignOwnerName: string | null;
  reason?: PromoRejectionReason;
}

export function evaluateCheckoutPromoOrReferral(params: {
  rawCode: string;
  eligibleSubtotalIqd: number;
  currentUid: string | null;
  currentPhoneNormalized?: string | null;
  isFirstOrder: boolean;
  referralLookup: ReferralCodeLookup | null;
  campaignPromo: PromoCodeRecord | null;
  nowMs?: number;
}): PromoValidationResult {
  const code = normalizePromoCode(params.rawCode);
  const nowMs = params.nowMs ?? Date.now();
  const subtotal = Math.max(0, Math.round(params.eligibleSubtotalIqd));

  if (!code || code.length < 3) {
    return {
      valid: false,
      code,
      type: null,
      discountIqd: 0,
      minOrderIqd: 0,
      referrerUid: null,
      referrerFirstName: null,
      campaignOwnerName: null,
      reason: 'empty',
    };
  }

  // 1. Check Custom / Influencer Campaign Promo Codes first
  if (params.campaignPromo) {
    const promo = params.campaignPromo;
    if (!promo.active) {
      return {
        valid: false,
        code,
        type: 'campaign',
        discountIqd: 0,
        minOrderIqd: promo.minOrderIqd,
        referrerUid: null,
        referrerFirstName: null,
        campaignOwnerName: promo.ownerName,
        reason: 'inactive',
      };
    }

    if (promo.expiryDate) {
      // Parse YYYY-MM-DD as end of that day UTC/local safely
      const expiryMs =
        promo.expiryDate.length <= 10
          ? new Date(`${promo.expiryDate}T23:59:59.999Z`).getTime()
          : new Date(promo.expiryDate).getTime();
      if (Number.isFinite(expiryMs) && nowMs > expiryMs) {
        return {
          valid: false,
          code,
          type: 'campaign',
          discountIqd: 0,
          minOrderIqd: promo.minOrderIqd,
          referrerUid: null,
          referrerFirstName: null,
          campaignOwnerName: promo.ownerName,
          reason: 'expired',
        };
      }
    }

    if (
      typeof promo.maxUses === 'number' &&
      promo.maxUses > 0 &&
      (promo.usesCount ?? 0) >= promo.maxUses
    ) {
      return {
        valid: false,
        code,
        type: 'campaign',
        discountIqd: 0,
        minOrderIqd: promo.minOrderIqd,
        referrerUid: null,
        referrerFirstName: null,
        campaignOwnerName: promo.ownerName,
        reason: 'max_uses_reached',
      };
    }

    if (promo.firstOrderOnly && !params.isFirstOrder) {
      return {
        valid: false,
        code,
        type: 'campaign',
        discountIqd: 0,
        minOrderIqd: promo.minOrderIqd,
        referrerUid: null,
        referrerFirstName: null,
        campaignOwnerName: promo.ownerName,
        reason: 'not_first_order',
      };
    }

    const minOrder = Math.max(0, Math.round(promo.minOrderIqd || 0));
    if (subtotal < minOrder) {
      return {
        valid: false,
        code,
        type: 'campaign',
        discountIqd: 0,
        minOrderIqd: minOrder,
        referrerUid: null,
        referrerFirstName: null,
        campaignOwnerName: promo.ownerName,
        reason: 'below_min_order',
      };
    }

    const rawDiscount =
      promo.discountType === 'percent'
        ? Math.round(((subtotal * Math.min(80, Math.max(0, promo.discountValue))) / 100) / 250) * 250
        : Math.round(Math.max(0, promo.discountValue));
    const discountIqd = Math.min(subtotal, Math.max(0, rawDiscount));

    return {
      valid: true,
      code,
      type: 'campaign',
      discountIqd,
      minOrderIqd: minOrder,
      referrerUid: null,
      referrerFirstName: null,
      campaignOwnerName: promo.ownerName,
    };
  }

  // 2. Check Personal Two-Sided Referral Codes ("Give 3,000, Get 3,000")
  if (params.referralLookup) {
    const ref = params.referralLookup;

    if (params.currentUid && ref.uid === params.currentUid) {
      return {
        valid: false,
        code,
        type: 'referral',
        discountIqd: 0,
        minOrderIqd: REFERRAL_MIN_ORDER_IQD,
        referrerUid: ref.uid,
        referrerFirstName: ref.firstName,
        campaignOwnerName: null,
        reason: 'self_referral',
      };
    }

    const currentPhoneHash = hashPhoneForReferralGuard(params.currentPhoneNormalized);
    if (currentPhoneHash && ref.phoneHash && currentPhoneHash === ref.phoneHash) {
      return {
        valid: false,
        code,
        type: 'referral',
        discountIqd: 0,
        minOrderIqd: REFERRAL_MIN_ORDER_IQD,
        referrerUid: ref.uid,
        referrerFirstName: ref.firstName,
        campaignOwnerName: null,
        reason: 'phone_match',
      };
    }

    if (!params.isFirstOrder) {
      return {
        valid: false,
        code,
        type: 'referral',
        discountIqd: 0,
        minOrderIqd: REFERRAL_MIN_ORDER_IQD,
        referrerUid: ref.uid,
        referrerFirstName: ref.firstName,
        campaignOwnerName: null,
        reason: 'not_first_order',
      };
    }

    if (subtotal < REFERRAL_MIN_ORDER_IQD) {
      return {
        valid: false,
        code,
        type: 'referral',
        discountIqd: 0,
        minOrderIqd: REFERRAL_MIN_ORDER_IQD,
        referrerUid: ref.uid,
        referrerFirstName: ref.firstName,
        campaignOwnerName: null,
        reason: 'below_min_order',
      };
    }

    return {
      valid: true,
      code,
      type: 'referral',
      discountIqd: Math.min(subtotal, REFERRAL_DISCOUNT_IQD),
      minOrderIqd: REFERRAL_MIN_ORDER_IQD,
      referrerUid: ref.uid,
      referrerFirstName: ref.firstName || 'Friend',
      campaignOwnerName: null,
    };
  }

  return {
    valid: false,
    code,
    type: null,
    discountIqd: 0,
    minOrderIqd: 0,
    referrerUid: null,
    referrerFirstName: null,
    campaignOwnerName: null,
    reason: 'not_found',
  };
}

// --- Influencer & Custom Campaign Analytics ---

/**
 * Computes live per-code attribution metrics from Orders, sorted descending by delivered revenue.
 */
export function computePromoCodeAnalytics(
  promoCodes: PromoCodeRecord[],
  orders: OrderRecord[]
): PromoCodeAnalyticsRow[] {
  // Determine earliest non-cancelled order per customer (userId or phoneNormalized) to count unique new customers
  const earliestOrderByCustomer = new Map<string, string>();
  const sortedAsc = [...orders].sort((a, b) => a.createdAtMs - b.createdAtMs);
  for (const order of sortedAsc) {
    if (order.status === 'Cancelled' || order.status === 'Fake') continue;
    const customerKey = order.phoneNormalized || order.userId;
    if (customerKey && !earliestOrderByCustomer.has(customerKey)) {
      earliestOrderByCustomer.set(customerKey, order.id);
    }
  }

  const rows: PromoCodeAnalyticsRow[] = promoCodes.map((promo) => {
    const targetCode = normalizePromoCode(promo.code);
    let totalUses = 0;
    let deliveredPaidOrders = 0;
    let cancelledFailedCod = 0;
    let deliveredRevenueIqd = 0;
    let totalDiscountGivenIqd = 0;
    const newCustomerKeys = new Set<string>();

    for (const order of orders) {
      if (normalizePromoCode(order.promoCode) !== targetCode) continue;
      totalUses += 1;
      totalDiscountGivenIqd += Math.max(0, Math.round(order.promoDiscountIqd || 0));

      if (order.status === 'Delivered') {
        deliveredPaidOrders += 1;
        deliveredRevenueIqd += Math.max(0, Math.round(order.grandTotal || 0));
      } else if (order.status === 'Cancelled' || order.status === 'Fake') {
        cancelledFailedCod += 1;
      }

      const customerKey = order.phoneNormalized || order.userId;
      if (customerKey && earliestOrderByCustomer.get(customerKey) === order.id) {
        newCustomerKeys.add(customerKey);
      }
    }

    return {
      promo,
      totalUses,
      uniqueNewCustomers: newCustomerKeys.size,
      deliveredPaidOrders,
      cancelledFailedCod,
      deliveredRevenueIqd,
      totalDiscountGivenIqd,
    };
  });

  return rows.sort(
    (a, b) =>
      b.deliveredRevenueIqd - a.deliveredRevenueIqd ||
      b.deliveredPaidOrders - a.deliveredPaidOrders ||
      b.totalUses - a.totalUses
  );
}

// --- Trilingual WhatsApp Share & Claim URL Builders ---

export function buildReferralInviteWhatsAppUrl(params: {
  code: string;
  firstName?: string | null;
  origin: string;
  lang: Language;
}): string {
  const cleanCode = normalizePromoCode(params.code);
  const link = `${params.origin.replace(/\/$/, '')}/?ref=${encodeURIComponent(cleanCode)}`;
  const name = extractFirstName(params.firstName);

  const text =
    params.lang === 'ku'
      ? `سڵاو! من پێداویستی ماڵ لە SupperMart بە نرخی کەمتر لە بازاڕ دەکڕم.\nکۆدەکەم (${cleanCode}) بەکاربهێنە یان لەم لینکەوە داواکاری یەکەمت بکە و 3,000 د.ع داشکاندن وەربگرە (بۆ داواکاری 20,000+ د.ع):\n${link}`
      : params.lang === 'ar'
        ? `مرحباً! أتسوق احتياجات البيت من SupperMart بأسعار أقل من السوق في أربيل.\nاستخدم كود الدعوة الخاص بي (${cleanCode}) أو اطلب من هذا الرابط لتحصل على خصم 3,000 د.ع على أول طلب (20,000+ د.ع):\n${link}`
        : `Hey! ${name} invited you to SupperMart — Erbil groceries & daily essentials at lower prices than the bazaar.\nUse code ${cleanCode} or tap my link for 3,000 IQD off your first order (20,000+ IQD):\n${link}`;

  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function buildStoryClaimWhatsAppUrl(params: {
  orderNumber: string;
  customerName: string;
  phoneDisplay: string;
  storeWhatsappPhone: string;
  lang: Language;
}): string {
  const cleanStore = normalizeDigits(params.storeWhatsappPhone).replace(/[^\d]/g, '') || '9647507442404';
  const orderNum = params.orderNumber || '#SM';
  const name = params.customerName || 'Customer';
  const phone = params.phoneDisplay || '';

  const text =
    params.lang === 'ku'
      ? `سڵاو SupperMart! ئەمە سکرینشۆتی ستۆرییەکەمە بۆ داواکاری ${orderNum} (ناو: ${name}، مۆبایل: ${phone}) بۆ وەرگرتنی پاداشتی 2,000 د.ع بانکی کاش.`
      : params.lang === 'ar'
        ? `مرحباً SupperMart! هذه لقطة شاشة الستوري للطلب ${orderNum} (الاسم: ${name}، الهاتف: ${phone}) لاستلام مكافأة 2,000 د.ع كاش بنك.`
        : `Hi SupperMart! Here is my Story screenshot for Order ${orderNum} (User: ${name}, Phone: ${phone}) to claim my 2,000 IQD bonus.`;

  return `https://wa.me/${cleanStore}?text=${encodeURIComponent(text)}`;
}

export function buildStoryApprovedWhatsAppUrl(params: {
  phoneNormalized: string;
  customerName: string;
  orderNumber: string;
  bonusIqd?: number;
  lang?: Language;
}): string {
  const cleanPhone = normalizeDigits(params.phoneNormalized).replace(/[^\d]/g, '');
  const bonusFmt = formatIqdNumber(params.bonusIqd ?? STORY_REWARD_IQD);
  const lang = params.lang ?? 'ku';

  const text =
    lang === 'ku'
      ? `پیرۆزە ${params.customerName}! ستۆرییەکەت بۆ داواکاری ${params.orderNumber} پەسەند کرا و بڕی ${bonusFmt} د.ع زیاد کرا بۆ بانکی کاشەکەت لە SupperMart.`
      : lang === 'ar'
        ? `مبروك ${params.customerName}! تمت الموافقة على الستوري للطلب ${params.orderNumber} وأُضيف ${bonusFmt} د.ع إلى رصيد كاش بنك الخاص بك في SupperMart.`
        : `Congrats ${params.customerName}! Your Story claim for Order ${params.orderNumber} was approved — ${bonusFmt} IQD has been credited to your SupperMart Cash Bank!`;

  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(text)}`;
}
