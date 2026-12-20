import type {
  AppSplashConfig,
  Language,
  MembershipCardTierId,
  MembershipCodeRecord,
  MembershipCodeStatus,
  MembershipPlanConfig,
  MembershipTierRule,
  MembershipTiersMap,
  NormalUserBaselineRules,
  Product,
  PromoRulesConfig,
  StoreMasterConfig,
  VipMembershipProfile,
} from '../types/grocery';
import {
  DEFAULT_MEMBERSHIP_TIERS,
  DEFAULT_NORMAL_USER_RULES,
  DEFAULT_PROMO_RULES,
  MEMBERSHIP_TIER_ORDER,
  parsePhysicalCardTierId,
} from './pricingEngine';

export const DEFAULT_SPLASH_VIDEO_PATH = '/splash.mp4';
export const PHYSICAL_MEMBERSHIP_CARD_PRODUCT_ID = 'suppermart-vip-physical-card';
export const VIP_CODE_PREFIX = 'SM-VIP-';

export const DEFAULT_APP_SPLASH_CONFIG: AppSplashConfig = {
  splashVideoUrl: DEFAULT_SPLASH_VIDEO_PATH,
  splashVideoVersion: 1,
  splashEnabled: true,
  splashMaxDurationSec: 12,
};

export const DEFAULT_MEMBERSHIP_PLAN_CONFIG: MembershipPlanConfig = {
  enabled: true,
  planId: 'suppermart-vip',
  cardNameKu: 'کارتی VIP سوپەرمارت',
  cardNameAr: 'بطاقة VIP سوبرمارت',
  cardNameEn: 'Suppermart VIP Card',
  priceIqd: 15000,
  validityDays: 30,
  discountPercent: 10,
  freeDelivery: true,
  cashbackMultiplier: 2,
  benefitsKu: [
    'گەیاندنی خۆڕایی بێسنوور بۆ هەموو داواکارییەکان',
    '١٠٪ داشکاندنی خێرای زیادە لەسەر هەموو سەبەتەکەت',
    '٢× خەڵاتی کاش بانک لەسەر هەموو داواکارییەک',
    'ئەولەویەتی خێرا لە کۆگا و گەیاندن (VIP Express)',
    'کارتی فیزیکی تایبەت بە دیزاینی زێڕین دەگەیەنرێتە بەر دەرگات',
  ],
  benefitsAr: [
    'توصيل مجاني غير محدود على جميع طلباتك',
    'خصم إضافي فوري ١٠٪ على إجمالي السلة',
    'مضاعفة مكافآت الكاش بنك ٢× على كل طلب',
    'أولوية تجهيز وتوصيل سريعة (VIP Express)',
    'بطاقة عضوية فعلية فاخرة تصل إلى باب منزلك',
  ],
  benefitsEn: [
    'Unlimited Free Delivery on every order',
    'Extra 10% instant VIP discount on every basket',
    '2x Cash Bank rewards on all delivered orders',
    'Priority Express Dispatch in Warehouse & Delivery',
    'Physical emerald & gold VIP card delivered to your door',
  ],
};

export const DEFAULT_STORE_MASTER_CONFIG: StoreMasterConfig = {
  deliveryFeeIqd: 2000,
  freeDeliveryThresholdIqd: 30000,
  minimumOrderIqd: 5000,
  cashBankPercent: 1,
  currencyLabelKu: 'د.ع',
  currencyLabelAr: 'د.ع',
  currencyLabelEn: 'IQD',
  flashBannerEnabled: false,
  flashBannerKu: 'ئۆفەری تایبەتی ئەمڕۆ: گەیاندنی خۆڕایی بۆ داواکاری سەرووی ٣٠,٠٠٠ د.ع!',
  flashBannerAr: 'عرض اليوم: توصيل مجاني للطلبات فوق ٣٠,٠٠٠ د.ع!',
  flashBannerEn: 'Today’s Flash Deal: Free delivery on orders over 30,000 IQD!',
  whatsappNumber: '+9647500000000',
  supportPhone: '+9647500000000',
  instagramUrl: 'https://instagram.com/suppermart.erbil',
  facebookUrl: 'https://facebook.com/suppermart.erbil',
  isStoreOpen: true,
  closedMessageKu: 'سوپەرمارت ئێستا داخراوە. لە کاتژمێر ٨:٠٠ بەیانییەوە دەگەڕێینەوە خزمەتتان.',
  closedMessageAr: 'سوبرمارت مغلق حالياً. نعود لخدمتكم الساعة ٨:٠٠ صباحاً.',
  closedMessageEn: 'Suppermart is currently closed. We reopen at 8:00 AM Erbil time.',
  workingHoursKu: 'ڕۆژانە ٨:٠٠ بەیانی – ١٢:٠٠ شەو (هەولێر)',
  workingHoursAr: 'يومياً ٨:٠٠ صباحاً – ١٢:٠٠ منتصف الليل (أربيل)',
  workingHoursEn: 'Daily 8:00 AM – 12:00 AM (Erbil)',
  estimatedDeliveryTimeKu: '٣٥–٤٥ خولەک',
  estimatedDeliveryTimeAr: '٣٥–٤٥ دقيقة',
  estimatedDeliveryTimeEn: '35–45 mins',
  warehouseLateMinutes: 5,
  onboardingEnabled: true,
  membership: DEFAULT_MEMBERSHIP_PLAN_CONFIG,
  normalUserRules: DEFAULT_NORMAL_USER_RULES,
  membershipTiers: DEFAULT_MEMBERSHIP_TIERS,
  adInterval: 6,
  restaurantAdInterval: 6,
  promoRules: DEFAULT_PROMO_RULES,
};

/**
 * Rounds any IQD amount cleanly to the nearest 250 IQD step (Iraq banknote standard).
 */
export function roundTo250Iqd(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.round(value / 250) * 250;
}

/**
 * Computes clean discount percentage comparing otherShopPrice vs ourPrice.
 */
export function computeDiscountPercent(
  ourPrice: number,
  otherShopPrice: number
): number {
  if (
    !Number.isFinite(ourPrice) ||
    !Number.isFinite(otherShopPrice) ||
    ourPrice <= 0 ||
    otherShopPrice <= ourPrice
  ) {
    return 0;
  }
  return Math.round(((otherShopPrice - ourPrice) / otherShopPrice) * 100);
}

/**
 * Resolves the effective splash video URL with cache-busting `?v=${version}`.
 */
export function resolveSplashPlaybackUrl(
  config?: Partial<AppSplashConfig> | null
): string {
  const rawUrl =
    typeof config?.splashVideoUrl === 'string' && config.splashVideoUrl.trim()
      ? config.splashVideoUrl.trim()
      : DEFAULT_SPLASH_VIDEO_PATH;

  const version =
    typeof config?.splashVideoVersion === 'number' &&
    Number.isFinite(config.splashVideoVersion) &&
    config.splashVideoVersion > 0
      ? Math.floor(config.splashVideoVersion)
      : 1;

  if (rawUrl.startsWith('data:') || rawUrl.startsWith('blob:')) {
    return rawUrl;
  }

  // Strip any stale v= query param cleanly before appending current version
  const [base, existingQuery] = rawUrl.split('?');
  if (!existingQuery) {
    return `${base}?v=${version}`;
  }
  const params = new URLSearchParams(existingQuery);
  params.set('v', String(version));
  return `${base}?${params.toString()}`;
}

export function mergeAppSplashConfig(
  raw?: Partial<AppSplashConfig> | null
): AppSplashConfig {
  const url =
    typeof raw?.splashVideoUrl === 'string' && raw.splashVideoUrl.trim()
      ? raw.splashVideoUrl.trim()
      : DEFAULT_APP_SPLASH_CONFIG.splashVideoUrl;
  const version =
    typeof raw?.splashVideoVersion === 'number' &&
    Number.isFinite(raw.splashVideoVersion) &&
    raw.splashVideoVersion > 0
      ? Math.floor(raw.splashVideoVersion)
      : DEFAULT_APP_SPLASH_CONFIG.splashVideoVersion;
  const enabled =
    typeof raw?.splashEnabled === 'boolean'
      ? raw.splashEnabled
      : DEFAULT_APP_SPLASH_CONFIG.splashEnabled;
  const maxDur =
    typeof raw?.splashMaxDurationSec === 'number' &&
    Number.isFinite(raw.splashMaxDurationSec)
      ? Math.max(3, Math.min(30, Math.round(raw.splashMaxDurationSec)))
      : DEFAULT_APP_SPLASH_CONFIG.splashMaxDurationSec;

  return {
    splashVideoUrl: url,
    splashVideoVersion: version,
    splashEnabled: enabled,
    splashMaxDurationSec: maxDur,
    updatedAtMs:
      typeof raw?.updatedAtMs === 'number' ? raw.updatedAtMs : undefined,
  };
}

function clampNum(
  val: unknown,
  fallback: number,
  min: number,
  max: number
): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function cleanStr(val: unknown, fallback: string, maxLen = 400): string {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  return trimmed ? trimmed.slice(0, maxLen) : fallback;
}

function cleanStringArray(val: unknown, fallback: string[]): string[] {
  if (!Array.isArray(val)) return fallback;
  const cleaned = val
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter((item) => item.length > 0)
    .slice(0, 12);
  return cleaned.length > 0 ? cleaned : fallback;
}

export function mergeStoreMasterConfig(
  raw?: Partial<StoreMasterConfig> | null
): StoreMasterConfig {
  const rawMem = (raw?.membership ?? {}) as Partial<MembershipPlanConfig>;
  const membership: MembershipPlanConfig = {
    enabled:
      typeof rawMem.enabled === 'boolean'
        ? rawMem.enabled
        : DEFAULT_MEMBERSHIP_PLAN_CONFIG.enabled,
    planId: cleanStr(rawMem.planId, DEFAULT_MEMBERSHIP_PLAN_CONFIG.planId, 60),
    cardNameKu: cleanStr(
      rawMem.cardNameKu,
      DEFAULT_MEMBERSHIP_PLAN_CONFIG.cardNameKu,
      120
    ),
    cardNameAr: cleanStr(
      rawMem.cardNameAr,
      DEFAULT_MEMBERSHIP_PLAN_CONFIG.cardNameAr,
      120
    ),
    cardNameEn: cleanStr(
      rawMem.cardNameEn,
      DEFAULT_MEMBERSHIP_PLAN_CONFIG.cardNameEn,
      120
    ),
    priceIqd: roundTo250Iqd(
      clampNum(
        rawMem.priceIqd,
        DEFAULT_MEMBERSHIP_PLAN_CONFIG.priceIqd,
        1000,
        500000
      )
    ),
    validityDays: Math.round(
      clampNum(
        rawMem.validityDays,
        DEFAULT_MEMBERSHIP_PLAN_CONFIG.validityDays,
        1,
        1095
      )
    ),
    discountPercent: Math.round(
      clampNum(
        rawMem.discountPercent,
        DEFAULT_MEMBERSHIP_PLAN_CONFIG.discountPercent,
        0,
        50
      )
    ),
    freeDelivery:
      typeof rawMem.freeDelivery === 'boolean'
        ? rawMem.freeDelivery
        : DEFAULT_MEMBERSHIP_PLAN_CONFIG.freeDelivery,
    cashbackMultiplier: Number(
      clampNum(
        rawMem.cashbackMultiplier,
        DEFAULT_MEMBERSHIP_PLAN_CONFIG.cashbackMultiplier,
        1,
        5
      ).toFixed(1)
    ),
    benefitsKu: cleanStringArray(
      rawMem.benefitsKu,
      DEFAULT_MEMBERSHIP_PLAN_CONFIG.benefitsKu
    ),
    benefitsAr: cleanStringArray(
      rawMem.benefitsAr,
      DEFAULT_MEMBERSHIP_PLAN_CONFIG.benefitsAr
    ),
    benefitsEn: cleanStringArray(
      rawMem.benefitsEn,
      DEFAULT_MEMBERSHIP_PLAN_CONFIG.benefitsEn
    ),
  };

  const rawNormal = (raw?.normalUserRules ??
    {}) as Partial<NormalUserBaselineRules>;
  const normalUserRules: NormalUserBaselineRules = {
    freeDeliveryMinIqd: roundTo250Iqd(
      clampNum(
        rawNormal.freeDeliveryMinIqd ?? raw?.freeDeliveryThresholdIqd,
        DEFAULT_NORMAL_USER_RULES.freeDeliveryMinIqd,
        0,
        500000
      )
    ),
    discountPercent: Math.round(
      clampNum(
        rawNormal.discountPercent,
        DEFAULT_NORMAL_USER_RULES.discountPercent,
        0,
        25
      )
    ),
    cashBankPercent: Number(
      clampNum(
        rawNormal.cashBankPercent ?? raw?.cashBankPercent,
        DEFAULT_NORMAL_USER_RULES.cashBankPercent,
        0,
        25
      ).toFixed(1)
    ),
    baseDeliveryFeeIqd: roundTo250Iqd(
      clampNum(
        rawNormal.baseDeliveryFeeIqd ?? raw?.deliveryFeeIqd,
        DEFAULT_NORMAL_USER_RULES.baseDeliveryFeeIqd,
        0,
        50000
      )
    ),
    priorityLabelEn: cleanStr(
      rawNormal.priorityLabelEn,
      DEFAULT_NORMAL_USER_RULES.priorityLabelEn,
      60
    ),
    priorityLabelKu: cleanStr(
      rawNormal.priorityLabelKu,
      DEFAULT_NORMAL_USER_RULES.priorityLabelKu,
      60
    ),
    priorityLabelAr: cleanStr(
      rawNormal.priorityLabelAr,
      DEFAULT_NORMAL_USER_RULES.priorityLabelAr,
      60
    ),
  };

  const rawTiers = (raw?.membershipTiers ?? {}) as Partial<
    Record<MembershipCardTierId, Partial<MembershipTierRule>>
  >;
  const membershipTiers = {} as MembershipTiersMap;
  for (const tierId of MEMBERSHIP_TIER_ORDER) {
    const def = DEFAULT_MEMBERSHIP_TIERS[tierId];
    const rt = rawTiers[tierId] || {};
    membershipTiers[tierId] = {
      tierId,
      enabled: typeof rt.enabled === 'boolean' ? rt.enabled : def.enabled,
      codePrefix: cleanStr(rt.codePrefix, def.codePrefix, 16),
      nameKu: cleanStr(rt.nameKu, def.nameKu, 80),
      nameAr: cleanStr(rt.nameAr, def.nameAr, 80),
      nameEn: cleanStr(rt.nameEn, def.nameEn, 80),
      taglineKu: cleanStr(rt.taglineKu, def.taglineKu, 160),
      taglineAr: cleanStr(rt.taglineAr, def.taglineAr, 160),
      taglineEn: cleanStr(rt.taglineEn, def.taglineEn, 160),
      priceIqd: roundTo250Iqd(clampNum(rt.priceIqd, def.priceIqd, 1000, 500000)),
      validityDays: Math.round(
        clampNum(rt.validityDays, def.validityDays, 1, 1095)
      ),
      discountPercent: Math.round(
        clampNum(rt.discountPercent, def.discountPercent, 0, 50)
      ),
      freeDeliveryMinIqd: roundTo250Iqd(
        clampNum(rt.freeDeliveryMinIqd, def.freeDeliveryMinIqd, 0, 500000)
      ),
      cashBankPercent: Number(
        clampNum(rt.cashBankPercent, def.cashBankPercent, 0, 25).toFixed(1)
      ),
      priorityLevel: Math.round(
        clampNum(rt.priorityLevel, def.priorityLevel, 1, 10)
      ),
      priorityLabelKu: cleanStr(rt.priorityLabelKu, def.priorityLabelKu, 80),
      priorityLabelAr: cleanStr(rt.priorityLabelAr, def.priorityLabelAr, 80),
      priorityLabelEn: cleanStr(rt.priorityLabelEn, def.priorityLabelEn, 80),
      benefitsKu: cleanStringArray(rt.benefitsKu, def.benefitsKu),
      benefitsAr: cleanStringArray(rt.benefitsAr, def.benefitsAr),
      benefitsEn: cleanStringArray(rt.benefitsEn, def.benefitsEn),
    };
  }

  const rawPromo = (raw?.promoRules ?? {}) as Partial<PromoRulesConfig>;
  const promoRules: PromoRulesConfig = {
    enabled:
      typeof rawPromo.enabled === 'boolean'
        ? rawPromo.enabled
        : DEFAULT_PROMO_RULES.enabled,
    minMonthlyOrderIqd: roundTo250Iqd(
      clampNum(
        rawPromo.minMonthlyOrderIqd,
        DEFAULT_PROMO_RULES.minMonthlyOrderIqd,
        1000,
        1000000
      )
    ),
    baseRewardPerPersonIqd: roundTo250Iqd(
      clampNum(
        rawPromo.baseRewardPerPersonIqd,
        DEFAULT_PROMO_RULES.baseRewardPerPersonIqd,
        0,
        50000
      )
    ),
    topRewardPerPersonIqd: roundTo250Iqd(
      clampNum(
        rawPromo.topRewardPerPersonIqd,
        DEFAULT_PROMO_RULES.topRewardPerPersonIqd,
        0,
        100000
      )
    ),
    topTierMinBuyers: Math.round(
      clampNum(
        rawPromo.topTierMinBuyers,
        DEFAULT_PROMO_RULES.topTierMinBuyers,
        1,
        10000
      )
    ),
    qualificationMode: 'single_or_cumulative',
  };

  const adInterval = Math.round(
    clampNum(raw?.adInterval, DEFAULT_STORE_MASTER_CONFIG.adInterval, 4, 12)
  );
  const restaurantAdInterval = Math.round(
    clampNum(raw?.restaurantAdInterval, 6, 4, 12)
  );

  return {
    deliveryFeeIqd: roundTo250Iqd(
      clampNum(
        raw?.deliveryFeeIqd,
        DEFAULT_STORE_MASTER_CONFIG.deliveryFeeIqd,
        0,
        50000
      )
    ),
    freeDeliveryThresholdIqd: normalUserRules.freeDeliveryMinIqd,
    minimumOrderIqd: roundTo250Iqd(
      clampNum(
        raw?.minimumOrderIqd,
        DEFAULT_STORE_MASTER_CONFIG.minimumOrderIqd,
        0,
        250000
      )
    ),
    cashBankPercent: normalUserRules.cashBankPercent,
    currencyLabelKu: cleanStr(
      raw?.currencyLabelKu,
      DEFAULT_STORE_MASTER_CONFIG.currencyLabelKu,
      20
    ),
    currencyLabelAr: cleanStr(
      raw?.currencyLabelAr,
      DEFAULT_STORE_MASTER_CONFIG.currencyLabelAr,
      20
    ),
    currencyLabelEn: cleanStr(
      raw?.currencyLabelEn,
      DEFAULT_STORE_MASTER_CONFIG.currencyLabelEn,
      20
    ),
    flashBannerEnabled:
      typeof raw?.flashBannerEnabled === 'boolean'
        ? raw.flashBannerEnabled
        : DEFAULT_STORE_MASTER_CONFIG.flashBannerEnabled,
    flashBannerKu: cleanStr(
      raw?.flashBannerKu,
      DEFAULT_STORE_MASTER_CONFIG.flashBannerKu,
      240
    ),
    flashBannerAr: cleanStr(
      raw?.flashBannerAr,
      DEFAULT_STORE_MASTER_CONFIG.flashBannerAr,
      240
    ),
    flashBannerEn: cleanStr(
      raw?.flashBannerEn,
      DEFAULT_STORE_MASTER_CONFIG.flashBannerEn,
      240
    ),
    whatsappNumber: cleanStr(
      raw?.whatsappNumber,
      DEFAULT_STORE_MASTER_CONFIG.whatsappNumber,
      40
    ),
    supportPhone: cleanStr(
      raw?.supportPhone,
      DEFAULT_STORE_MASTER_CONFIG.supportPhone,
      40
    ),
    instagramUrl:
      typeof raw?.instagramUrl === 'string'
        ? raw.instagramUrl.trim().slice(0, 240)
        : DEFAULT_STORE_MASTER_CONFIG.instagramUrl,
    facebookUrl:
      typeof raw?.facebookUrl === 'string'
        ? raw.facebookUrl.trim().slice(0, 240)
        : DEFAULT_STORE_MASTER_CONFIG.facebookUrl,
    isStoreOpen:
      typeof raw?.isStoreOpen === 'boolean'
        ? raw.isStoreOpen
        : DEFAULT_STORE_MASTER_CONFIG.isStoreOpen,
    closedMessageKu: cleanStr(
      raw?.closedMessageKu,
      DEFAULT_STORE_MASTER_CONFIG.closedMessageKu,
      300
    ),
    closedMessageAr: cleanStr(
      raw?.closedMessageAr,
      DEFAULT_STORE_MASTER_CONFIG.closedMessageAr,
      300
    ),
    closedMessageEn: cleanStr(
      raw?.closedMessageEn,
      DEFAULT_STORE_MASTER_CONFIG.closedMessageEn,
      300
    ),
    workingHoursKu: cleanStr(
      raw?.workingHoursKu,
      DEFAULT_STORE_MASTER_CONFIG.workingHoursKu,
      140
    ),
    workingHoursAr: cleanStr(
      raw?.workingHoursAr,
      DEFAULT_STORE_MASTER_CONFIG.workingHoursAr,
      140
    ),
    workingHoursEn: cleanStr(
      raw?.workingHoursEn,
      DEFAULT_STORE_MASTER_CONFIG.workingHoursEn,
      140
    ),
    estimatedDeliveryTimeKu: cleanStr(
      raw?.estimatedDeliveryTimeKu,
      DEFAULT_STORE_MASTER_CONFIG.estimatedDeliveryTimeKu,
      80
    ),
    estimatedDeliveryTimeAr: cleanStr(
      raw?.estimatedDeliveryTimeAr,
      DEFAULT_STORE_MASTER_CONFIG.estimatedDeliveryTimeAr,
      80
    ),
    estimatedDeliveryTimeEn: cleanStr(
      raw?.estimatedDeliveryTimeEn,
      DEFAULT_STORE_MASTER_CONFIG.estimatedDeliveryTimeEn,
      80
    ),
    warehouseLateMinutes: Math.round(
      clampNum(
        raw?.warehouseLateMinutes,
        DEFAULT_STORE_MASTER_CONFIG.warehouseLateMinutes,
        1,
        120
      )
    ),
    onboardingEnabled:
      typeof raw?.onboardingEnabled === 'boolean'
        ? raw.onboardingEnabled
        : DEFAULT_STORE_MASTER_CONFIG.onboardingEnabled,
    membership,
    normalUserRules,
    membershipTiers,
    adInterval,
    restaurantAdInterval,
    promoRules,
    updatedAtMs:
      typeof raw?.updatedAtMs === 'number' ? raw.updatedAtMs : undefined,
  };
}

/**
 * Normalizes a printed VIP Membership code (trim, uppercase, keep A-Z, 0-9, hyphen).
 */
export function normalizeVipCode(raw: string): string {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '')
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 32);
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/**
 * Generates `count` unique physical VIP membership codes like `SM-VIP-8K4P`.
 */
export function generateUniqueVipCodes(
  count: number,
  existingCodes: Iterable<string> = [],
  prefix = VIP_CODE_PREFIX
): string[] {
  const safeCount = Math.max(1, Math.min(200, Math.floor(count)));
  const taken = new Set<string>();
  for (const c of existingCodes) {
    taken.add(normalizeVipCode(c));
  }

  const results: string[] = [];
  let attempts = 0;
  const maxAttempts = safeCount * 40;

  while (results.length < safeCount && attempts < maxAttempts) {
    attempts += 1;
    let suffix = '';
    for (let i = 0; i < 4; i += 1) {
      const idx = Math.floor(Math.random() * CODE_ALPHABET.length);
      suffix += CODE_ALPHABET[idx];
    }
    const candidate = `${prefix}${suffix}`;
    if (!taken.has(candidate)) {
      taken.add(candidate);
      results.push(candidate);
    }
  }
  return results;
}

/**
 * Checks if a user's physical VIP membership is currently active and unexpired.
 */
export function isVipMembershipActive(
  vip?: VipMembershipProfile | null,
  nowMs = Date.now()
): boolean {
  if (!vip || !vip.active) return false;
  if (typeof vip.expiresAt !== 'number' || !Number.isFinite(vip.expiresAt)) {
    return false;
  }
  return vip.expiresAt > nowMs;
}

/**
 * Derives display status of a MembershipCodeRecord taking expiry time into account.
 */
export function getEffectiveMembershipCodeStatus(
  record: MembershipCodeRecord,
  nowMs = Date.now()
): MembershipCodeStatus {
  if (record.status === 'revoked') return 'revoked';
  if (record.status === 'unused') return 'unused';
  if (
    record.status === 'active' &&
    typeof record.expiresAtMs === 'number' &&
    record.expiresAtMs <= nowMs
  ) {
    return 'expired';
  }
  return record.status;
}

export interface VipCheckoutCalculationInput {
  /** Total merchandise subtotal (excluding the physical VIP card itself if in cart) */
  merchandiseSubtotalIqd: number;
  baseDeliveryFeeIqd: number;
  baseCashbackIqd: number;
  vip?: VipMembershipProfile | null;
  planConfig: MembershipPlanConfig;
  nowMs?: number;
}

export interface VipCheckoutCalculationResult {
  isVipActive: boolean;
  effectiveDeliveryFeeIqd: number;
  vipDiscountAmountIqd: number;
  vipDeliverySavedIqd: number;
  vipTotalSavingsIqd: number;
  boostedCashbackIqd: number;
  /** How much a non-VIP customer WOULD save on this exact cart if they activated VIP */
  potentialSavingsIfVipIqd: number;
}

/**
 * Pure checkout engine for Physical VIP Membership Card benefits.
 * All IQD amounts are cleanly rounded to 250 IQD steps.
 */
export function calculateVipCheckoutBenefits(
  input: VipCheckoutCalculationInput
): VipCheckoutCalculationResult {
  const nowMs = input.nowMs ?? Date.now();
  const safeSubtotal = Math.max(0, Number(input.merchandiseSubtotalIqd) || 0);
  const safeBaseDelivery = Math.max(0, Number(input.baseDeliveryFeeIqd) || 0);
  const safeBaseCashback = Math.max(0, Number(input.baseCashbackIqd) || 0);

  const active = isVipMembershipActive(input.vip, nowMs);

  // Potential savings calculation for non-VIP upsell banner
  const potentialDiscount =
    input.planConfig.discountPercent > 0 && safeSubtotal > 0
      ? roundTo250Iqd((safeSubtotal * input.planConfig.discountPercent) / 100)
      : 0;
  const potentialDeliverySaved = input.planConfig.freeDelivery
    ? safeBaseDelivery
    : 0;
  const potentialSavingsIfVipIqd = potentialDiscount + potentialDeliverySaved;

  if (!active || !input.vip) {
    return {
      isVipActive: false,
      effectiveDeliveryFeeIqd: safeBaseDelivery,
      vipDiscountAmountIqd: 0,
      vipDeliverySavedIqd: 0,
      vipTotalSavingsIqd: 0,
      boostedCashbackIqd: safeBaseCashback,
      potentialSavingsIfVipIqd,
    };
  }

  const effectiveDeliveryFeeIqd = input.vip.freeDelivery ? 0 : safeBaseDelivery;
  const vipDeliverySavedIqd = Math.max(
    0,
    safeBaseDelivery - effectiveDeliveryFeeIqd
  );

  const rawDiscount =
    input.vip.discountPercent > 0 && safeSubtotal > 0
      ? (safeSubtotal * input.vip.discountPercent) / 100
      : 0;
  const vipDiscountAmountIqd = Math.min(safeSubtotal, roundTo250Iqd(rawDiscount));

  const multiplier = Math.max(1, Number(input.vip.cashbackMultiplier) || 1);
  const boostedCashbackIqd =
    multiplier > 1
      ? roundTo250Iqd(safeBaseCashback * multiplier)
      : safeBaseCashback;

  return {
    isVipActive: true,
    effectiveDeliveryFeeIqd,
    vipDiscountAmountIqd,
    vipDeliverySavedIqd,
    vipTotalSavingsIqd: vipDiscountAmountIqd + vipDeliverySavedIqd,
    boostedCashbackIqd,
    potentialSavingsIfVipIqd: 0,
  };
}

/**
 * Builds the canonical virtual Product object representing the Physical VIP Membership Card,
 * allowing seamless addition to Cart & COD Checkout while flagging `containsMembershipCard: true`.
 */
export function buildPhysicalMembershipCardProduct(
  plan: MembershipPlanConfig
): Product {
  const price = roundTo250Iqd(Math.max(1000, plan.priceIqd || 15000));
  return {
    id: PHYSICAL_MEMBERSHIP_CARD_PRODUCT_ID,
    sku: 'VIP-CARD-PHYSICAL',
    itemCode: 'VIP-CARD',
    categoryId: 'vip-membership',
    subcategoryId: 'vip-card',
    nameKu: `${plan.cardNameKu} • ${plan.validityDays} ڕۆژ`,
    nameAr: `${plan.cardNameAr} • ${plan.validityDays} يوم`,
    nameEn: `${plan.cardNameEn} • ${plan.validityDays} Days`,
    size: `${plan.validityDays}d VIP`,
    ourPrice: price,
    marketPrice: price,
    otherShopPrice: price,
    imageUrl: '/logo-icon.png',
    section: 'popular',
    inStock: true,
    stock: 999,
    inventoryTracked: false,
    isActive: true,
    departmentId: 'grocery',
    bnplEligible: false,
  };
}

export function isPhysicalMembershipCardProduct(productId: string): boolean {
  return (
    productId === PHYSICAL_MEMBERSHIP_CARD_PRODUCT_ID ||
    parsePhysicalCardTierId(productId) !== null
  );
}

export function getLocalizedCardName(
  plan: MembershipPlanConfig,
  lang: Language
): string {
  if (lang === 'ku') return plan.cardNameKu;
  if (lang === 'ar') return plan.cardNameAr;
  return plan.cardNameEn;
}

export function getLocalizedCardBenefits(
  plan: MembershipPlanConfig,
  lang: Language
): string[] {
  if (lang === 'ku') return plan.benefitsKu;
  if (lang === 'ar') return plan.benefitsAr;
  return plan.benefitsEn;
}

export interface BulkPriceAdjustmentInput {
  mode: 'percent' | 'fixed';
  /** Positive increases price, negative decreases price */
  value: number;
  targetField: 'ourPrice' | 'otherShopPrice' | 'both';
  categoryId?: string;
  departmentId?: string;
}

export interface BulkPricePatch {
  id: string;
  ourPrice: number;
  marketPrice: number;
  otherShopPrice: number;
}

/**
 * Computes rounded 250-IQD bulk price adjustments for matching products.
 */
export function applyBulkPriceAdjustment(
  products: Product[],
  input: BulkPriceAdjustmentInput
): BulkPricePatch[] {
  const patches: BulkPricePatch[] = [];
  const deltaVal = Number(input.value);
  if (!Number.isFinite(deltaVal) || deltaVal === 0) return patches;

  const adjustSingle = (current: number): number => {
    const base = Math.max(0, Number(current) || 0);
    if (base <= 0) return 0;
    const rawNext =
      input.mode === 'percent' ? base * (1 + deltaVal / 100) : base + deltaVal;
    return Math.max(250, roundTo250Iqd(rawNext));
  };

  for (const prod of products) {
    if (
      input.departmentId &&
      input.departmentId !== 'all' &&
      (prod.departmentId || 'grocery') !== input.departmentId
    ) {
      continue;
    }
    if (
      input.categoryId &&
      input.categoryId !== 'all' &&
      prod.categoryId !== input.categoryId
    ) {
      continue;
    }

    const currentOur = Number(prod.ourPrice) || 0;
    const currentOther =
      Number(prod.otherShopPrice ?? prod.marketPrice) || currentOur;

    const nextOur =
      input.targetField === 'ourPrice' || input.targetField === 'both'
        ? adjustSingle(currentOur)
        : currentOur;

    const nextOtherRaw =
      input.targetField === 'otherShopPrice' || input.targetField === 'both'
        ? adjustSingle(currentOther)
        : currentOther;
    const nextOther = Math.max(nextOur, nextOtherRaw);

    if (nextOur !== currentOur || nextOther !== currentOther) {
      patches.push({
        id: prod.id,
        ourPrice: nextOur,
        marketPrice: nextOther,
        otherShopPrice: nextOther,
      });
    }
  }

  return patches;
}
