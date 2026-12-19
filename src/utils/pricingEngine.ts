import type {
  CustomerCardMembership,
  Language,
  MembershipCardTierId,
  MembershipTierRule,
  MembershipTiersMap,
  NormalUserBaselineRules,
  Product,
  PromoRulesConfig,
  StoreMasterConfig,
  VipMembershipProfile,
} from '../types/grocery';

export const MEMBERSHIP_TIER_ORDER: MembershipCardTierId[] = [
  'silver',
  'gold',
  'platinum',
  'vip',
];

export const PHYSICAL_CARD_PRODUCT_PREFIX = 'suppermart-card-';
export const LEGACY_VIP_CARD_PRODUCT_ID = 'suppermart-vip-physical-card';

export function roundTo250(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.round(value / 250) * 250;
}

export const DEFAULT_NORMAL_USER_RULES: NormalUserBaselineRules = {
  freeDeliveryMinIqd: 30000,
  discountPercent: 0,
  cashBankPercent: 1,
  baseDeliveryFeeIqd: 2000,
  priorityLabelEn: 'Standard (35-45m)',
  priorityLabelKu: 'ئاسایی (٣٥–٤٥ خولەک)',
  priorityLabelAr: 'عادي (٣٥–٤٥ دقيقة)',
};

export const DEFAULT_MEMBERSHIP_TIERS: MembershipTiersMap = {
  silver: {
    tierId: 'silver',
    enabled: true,
    codePrefix: 'SM-SLV-',
    nameKu: 'کارتی سلڤەر',
    nameAr: 'بطاقة سيلفر',
    nameEn: 'Silver Card',
    taglineKu: 'پاشەکەوتی زیرەک بۆ کڕینی ڕۆژانە',
    taglineAr: 'توفير ذكي لمشترياتك اليومية',
    taglineEn: 'Smart everyday savings',
    priceIqd: 5000,
    validityDays: 30,
    discountPercent: 3,
    freeDeliveryMinIqd: 20000,
    cashBankPercent: 2,
    priorityLevel: 1,
    priorityLabelKu: 'ئاسایی (٣٠–٤٠ خولەک)',
    priorityLabelAr: 'قياسي (٣٠–٤٠ دقيقة)',
    priorityLabelEn: 'Standard (30-40m)',
    benefitsKu: [
      'گەیاندنی خۆڕایی لەسەر داواکاری ٢٠,٠٠٠+ د.ع (لەبری ٣٠,٠٠٠ د.ع)',
      '٣٪ داشکاندنی ڕاستەوخۆ لەسەر هەموو سەبەتەکەت',
      '٢٪ خەڵاتی کاش بانک (دوو هێندەی بەکارهێنەری ئاسایی)',
      'کارتی فیزیکی برۆش کراوی سلڤەر بە کۆدی تایبەت',
    ],
    benefitsAr: [
      'توصيل مجاني للطلبات من ٢٠,٠٠٠+ د.ع (بدلاً من ٣٠,٠٠٠ د.ع)',
      'خصم فوري ٣٪ على جميع مشتريات السلة',
      'كاش بنك ٢٪ (ضعف المستخدم العادي)',
      'بطاقة سيلفر معدنية فعلية مع رمز تفعيل خاص',
    ],
    benefitsEn: [
      'Free delivery from 20,000+ IQD (instead of 30,000 IQD)',
      '3% instant discount on every cart',
      '2% Cash Bank rewards (2x normal user rate)',
      'Brushed metallic Silver physical card with unique code',
    ],
  },
  gold: {
    tierId: 'gold',
    enabled: true,
    codePrefix: 'SM-GLD-',
    nameKu: 'کارتی گۆڵد',
    nameAr: 'بطاقة غولد',
    nameEn: 'Gold Card',
    taglineKu: 'باشترین هەڵبژاردن بۆ خێزانەکان لە هەولێر',
    taglineAr: 'الخيار الأفضل للعائلات في أربيل',
    taglineEn: 'Best value for Erbil families',
    priceIqd: 10000,
    validityDays: 30,
    discountPercent: 5,
    freeDeliveryMinIqd: 10000,
    cashBankPercent: 3,
    priorityLevel: 2,
    priorityLabelKu: 'خێرا • Fast Dispatch',
    priorityLabelAr: 'تجهيز سريع • Fast Dispatch',
    priorityLabelEn: 'Fast Dispatch',
    benefitsKu: [
      'گەیاندنی خۆڕایی لەسەر داواکاری ١٠,٠٠٠+ د.ع',
      '٥٪ داشکاندنی ڕاستەوخۆ لەسەر هەموو سەبەتەکەت',
      '٣٪ خەڵاتی کاش بانک لەسەر هەموو داواکارییەک',
      'ئامادەکردنی خێرا لە کۆگا (Fast Dispatch)',
    ],
    benefitsAr: [
      'توصيل مجاني للطلبات من ١٠,٠٠٠+ د.ع',
      'خصم فوري ٥٪ على جميع مشتريات السلة',
      'كاش بنك ٣٪ على كل طلب يتم توصيله',
      'أولوية تجهيز سريعة في المستودع (Fast Dispatch)',
    ],
    benefitsEn: [
      'Free delivery from 10,000+ IQD (skip the 30k minimum)',
      '5% instant discount on every basket',
      '3% Cash Bank rewards on every delivered order',
      'Fast Dispatch warehouse priority',
    ],
  },
  platinum: {
    tierId: 'platinum',
    enabled: true,
    codePrefix: 'SM-PLT-',
    nameKu: 'کارتی پلاتینیۆم',
    nameAr: 'بطاقة بلاتينيوم',
    nameEn: 'Platinum Card',
    taglineKu: 'گەیاندنی خۆڕایی بێمەرج و داشکاندنی ٧٪',
    taglineAr: 'توصيل مجاني بلا حد أدنى وخصم ٧٪',
    taglineEn: 'Always free delivery & 7% off',
    priceIqd: 15000,
    validityDays: 30,
    discountPercent: 7,
    freeDeliveryMinIqd: 0,
    cashBankPercent: 5,
    priorityLevel: 3,
    priorityLabelKu: 'ئەولەویەت • Priority Dispatch',
    priorityLabelAr: 'أولوية عالية • Priority Dispatch',
    priorityLabelEn: 'Priority Dispatch',
    benefitsKu: [
      'گەیاندنی خۆڕایی بێمەرج (٠ د.ع کەمترین سنوور)',
      '٧٪ داشکاندنی ڕاستەوخۆ لەسەر هەموو سەبەتەکەت',
      '٥٪ خەڵاتی کاش بانک (٥ هێندەی بەکارهێنەری ئاسایی)',
      'ئەولەویەتی باڵا لە کۆگا و شۆفێر (Priority Dispatch)',
    ],
    benefitsAr: [
      'توصيل مجاني دائماً بدون حد أدنى (٠ د.ع)',
      'خصم فوري ٧٪ على جميع مشتريات السلة',
      'كاش بنك ٥٪ (٥ أضعاف المستخدم العادي)',
      'أولوية عالية في التجهيز والتوصيل (Priority Dispatch)',
    ],
    benefitsEn: [
      'Always Free Delivery (0 IQD minimum)',
      '7% instant discount on every order',
      '5% Cash Bank rewards (5x normal rate)',
      'Priority Dispatch across warehouse & drivers',
    ],
  },
  vip: {
    tierId: 'vip',
    enabled: true,
    codePrefix: 'SM-VIP-',
    nameKu: 'کارتی VIP سوپەرمارت',
    nameAr: 'بطاقة VIP سوبرمارت',
    nameEn: 'VIP Black & Gold',
    taglineKu: 'بەرزترین ئاستی پاشەکەوت و خزمەتگوزاری تایبەت',
    taglineAr: 'أعلى مستوى من التوفير والخدمة الحصرية',
    taglineEn: 'Ultimate savings & VIP Express service',
    priceIqd: 25000,
    validityDays: 30,
    discountPercent: 10,
    freeDeliveryMinIqd: 0,
    cashBankPercent: 7,
    priorityLevel: 4,
    priorityLabelKu: 'ئێکسپرێسی VIP • Top VIP Express',
    priorityLabelAr: 'إكسبريس VIP • Top VIP Express',
    priorityLabelEn: 'Top VIP Express',
    benefitsKu: [
      'گەیاندنی خۆڕایی بێمەرج بۆ هەموو داواکارییەکان (٠ د.ع)',
      '١٠٪ داشکاندنی خێرای زیادە لەسەر هەموو سەبەتەکەت',
      '٧٪ خەڵاتی کاش بانک (٧ هێندەی بەکارهێنەری ئاسایی)',
      'بەرزترین ئەولەویەتی گەیاندن (Top VIP Express)',
      'کارتی فیزیکی ڕەش و زێڕینی VIP بە ناوی خۆتەوە',
    ],
    benefitsAr: [
      'توصيل مجاني غير محدود على كل طلب (٠ د.ع)',
      'خصم إضافي فوري ١٠٪ على إجمالي السلة',
      'كاش بنك ٧٪ (٧ أضعاف المستخدم العادي)',
      'أعلى أولوية تجهيز وتوصيل (Top VIP Express)',
      'بطاقة VIP فعلية سوداء وذهبية فاخرة تصل لباب منزلك',
    ],
    benefitsEn: [
      'Always Free Delivery on every single order (0 IQD min)',
      '10% instant discount on every basket',
      '7% Cash Bank rewards (7x normal user rate)',
      'Top VIP Express Dispatch in Warehouse & Delivery',
      'Matte Obsidian & Gold foil physical VIP card',
    ],
  },
};

export const DEFAULT_PROMO_RULES: PromoRulesConfig = {
  enabled: true,
  minMonthlyOrderIqd: 30000,
  baseRewardPerPersonIqd: 250,
  topRewardPerPersonIqd: 500,
  topTierMinBuyers: 50,
  qualificationMode: 'single_or_cumulative',
};

export function getTierCodePrefix(tierId: MembershipCardTierId): string {
  switch (tierId) {
    case 'silver':
      return 'SM-SLV-';
    case 'gold':
      return 'SM-GLD-';
    case 'platinum':
      return 'SM-PLT-';
    case 'vip':
    default:
      return 'SM-VIP-';
  }
}

export function inferTierIdFromCode(code: string): MembershipCardTierId {
  const norm = String(code || '').trim().toUpperCase();
  if (norm.startsWith('SM-SLV-') || norm.startsWith('SLV-')) return 'silver';
  if (norm.startsWith('SM-GLD-') || norm.startsWith('GLD-')) return 'gold';
  if (norm.startsWith('SM-PLT-') || norm.startsWith('PLT-')) return 'platinum';
  return 'vip';
}

export function getLocalizedTierName(
  tier: MembershipTierRule,
  lang: Language
): string {
  if (lang === 'ku') return tier.nameKu;
  if (lang === 'ar') return tier.nameAr;
  return tier.nameEn;
}

export function getLocalizedTierTagline(
  tier: MembershipTierRule,
  lang: Language
): string {
  if (lang === 'ku') return tier.taglineKu;
  if (lang === 'ar') return tier.taglineAr;
  return tier.taglineEn;
}

export function getLocalizedTierPriority(
  tier: MembershipTierRule,
  lang: Language
): string {
  if (lang === 'ku') return tier.priorityLabelKu;
  if (lang === 'ar') return tier.priorityLabelAr;
  return tier.priorityLabelEn;
}

export function getLocalizedTierBenefits(
  tier: MembershipTierRule,
  lang: Language
): string[] {
  if (lang === 'ku') return tier.benefitsKu;
  if (lang === 'ar') return tier.benefitsAr;
  return tier.benefitsEn;
}

export function getLocalizedNormalPriority(
  rules: NormalUserBaselineRules,
  lang: Language
): string {
  if (lang === 'ku') return rules.priorityLabelKu;
  if (lang === 'ar') return rules.priorityLabelAr;
  return rules.priorityLabelEn;
}

/**
 * Unifies a customer's new 4-tier `membership` or legacy `vipMembership` into a single normalized record.
 */
export function normalizeCustomerCardMembership(
  raw?: CustomerCardMembership | VipMembershipProfile | null,
  tiers: MembershipTiersMap = DEFAULT_MEMBERSHIP_TIERS
): CustomerCardMembership | null {
  if (!raw || typeof raw !== 'object') return null;
  const expiresAt = Number(raw.expiresAt || 0);
  if (!raw.active || !Number.isFinite(expiresAt) || expiresAt <= 0) {
    return null;
  }

  const tierId: MembershipCardTierId =
    raw.tierId && MEMBERSHIP_TIER_ORDER.includes(raw.tierId)
      ? raw.tierId
      : inferTierIdFromCode(raw.code || '');
  const tierRule = tiers[tierId] || DEFAULT_MEMBERSHIP_TIERS[tierId];

  const freeDeliveryMinIqd =
    typeof raw.freeDeliveryMinIqd === 'number' &&
    Number.isFinite(raw.freeDeliveryMinIqd)
      ? Math.max(0, raw.freeDeliveryMinIqd)
      : raw.freeDelivery
        ? 0
        : tierRule.freeDeliveryMinIqd;

  const cashBankPercent =
    typeof raw.cashBankPercent === 'number' &&
    Number.isFinite(raw.cashBankPercent)
      ? Math.max(0, raw.cashBankPercent)
      : tierRule.cashBankPercent;

  const discountPercent =
    typeof raw.discountPercent === 'number' &&
    Number.isFinite(raw.discountPercent)
      ? Math.max(0, raw.discountPercent)
      : tierRule.discountPercent;

  return {
    active: Boolean(raw.active),
    tierId,
    code: String(raw.code || ''),
    planName: String(raw.planName || tierRule.nameEn),
    discountPercent,
    freeDeliveryMinIqd,
    freeDelivery: freeDeliveryMinIqd === 0,
    cashBankPercent,
    cashbackMultiplier:
      typeof raw.cashbackMultiplier === 'number' && raw.cashbackMultiplier > 0
        ? raw.cashbackMultiplier
        : Math.max(1, cashBankPercent),
    priorityLabel: String(raw.priorityLabel || tierRule.priorityLabelEn),
    activatedAt: Number(raw.activatedAt || Date.now()),
    expiresAt,
  };
}

export interface TierPotentialSavings {
  tierId: MembershipCardTierId;
  tierPriceIqd: number;
  discountIqd: number;
  deliverySavedIqd: number;
  extraCashBankIqd: number;
  totalOrderSavingsIqd: number;
  netAfterCardCostIqd: number;
}

export interface OrderPricingInput {
  /** Merchandise subtotal in IQD (excluding physical membership card item if present) */
  itemsSubtotal: number;
  /** Optional physical membership card subtotal added on top of merchandise */
  membershipCardSubtotal?: number;
  /** Optional zone-specific base delivery fee override (falls back to storeConfig) */
  baseDeliveryFeeOverride?: number;
  customerMembership?: CustomerCardMembership | VipMembershipProfile | null;
  storeConfig?: Partial<StoreMasterConfig> | null;
  nowMs?: number;
}

export interface OrderPricingResult {
  isMemberActive: boolean;
  activeTierId: MembershipCardTierId | null;
  activeTierNameEn: string;
  priorityLabel: string;
  discountPercent: number;
  freeDeliveryMinIqd: number;
  cashBankPercent: number;
  baseDeliveryFeeIqd: number;
  memberDiscountIqd: number;
  deliveryFeeIqd: number;
  deliverySavedIqd: number;
  freeDeliveryUnlocked: boolean;
  remainingForFreeDeliveryIqd: number;
  cashBankEarnedIqd: number;
  totalMemberSavingsIqd: number;
  finalTotalIqd: number;
  potentialSavingsByTier: Record<MembershipCardTierId, TierPotentialSavings>;
}

/**
 * Single authoritative pricing engine used by BOTH Cart UI and Order Creation.
 * Enforces Normal User Baseline (30,000 IQD free delivery min, 0% discount, 1% Cash Bank)
 * vs Active 4-Tier Membership Cards (Silver, Gold, Platinum, VIP).
 */
export function calculateOrderPricing(
  input: OrderPricingInput
): OrderPricingResult {
  const nowMs = input.nowMs ?? Date.now();
  const safeSubtotal = Math.max(0, Number(input.itemsSubtotal) || 0);
  const safeCardSubtotal = Math.max(
    0,
    Number(input.membershipCardSubtotal) || 0
  );

  const normalRules: NormalUserBaselineRules = {
    ...DEFAULT_NORMAL_USER_RULES,
    ...(input.storeConfig?.normalUserRules || {}),
  };

  const tiers: MembershipTiersMap = {
    silver: {
      ...DEFAULT_MEMBERSHIP_TIERS.silver,
      ...(input.storeConfig?.membershipTiers?.silver || {}),
    },
    gold: {
      ...DEFAULT_MEMBERSHIP_TIERS.gold,
      ...(input.storeConfig?.membershipTiers?.gold || {}),
    },
    platinum: {
      ...DEFAULT_MEMBERSHIP_TIERS.platinum,
      ...(input.storeConfig?.membershipTiers?.platinum || {}),
    },
    vip: {
      ...DEFAULT_MEMBERSHIP_TIERS.vip,
      ...(input.storeConfig?.membershipTiers?.vip || {}),
    },
  };

  const baseDeliveryFeeIqd = roundTo250(
    Math.max(
      0,
      input.baseDeliveryFeeOverride ??
        input.storeConfig?.deliveryFeeIqd ??
        normalRules.baseDeliveryFeeIqd
    )
  );

  const normalizedMember = normalizeCustomerCardMembership(
    input.customerMembership,
    tiers
  );
  const isMemberActive = Boolean(
    normalizedMember &&
      normalizedMember.active &&
      normalizedMember.expiresAt > nowMs
  );

  // Compute Normal User Baseline numbers first (needed for both Normal checkout and potential savings delta)
  const normalDeliveryFee =
    safeSubtotal <= 0 && safeCardSubtotal <= 0
      ? 0
      : safeSubtotal >= normalRules.freeDeliveryMinIqd &&
          normalRules.freeDeliveryMinIqd > 0
        ? 0
        : baseDeliveryFeeIqd;
  const normalCashBank =
    safeSubtotal > 0 && normalRules.cashBankPercent > 0
      ? roundTo250((safeSubtotal * normalRules.cashBankPercent) / 100)
      : 0;

  let activeTierId: MembershipCardTierId | null = null;
  let activeTierNameEn = 'Normal User';
  let priorityLabel = normalRules.priorityLabelEn;
  let discountPercent = Math.max(0, normalRules.discountPercent || 0);
  let freeDeliveryMinIqd = Math.max(0, normalRules.freeDeliveryMinIqd);
  let cashBankPercent = Math.max(0, normalRules.cashBankPercent);

  if (isMemberActive && normalizedMember) {
    activeTierId = normalizedMember.tierId;
    const liveTier = tiers[activeTierId];
    activeTierNameEn = liveTier?.nameEn || normalizedMember.planName;
    priorityLabel =
      normalizedMember.priorityLabel ||
      liveTier?.priorityLabelEn ||
      normalRules.priorityLabelEn;
    discountPercent = Math.max(0, normalizedMember.discountPercent);
    freeDeliveryMinIqd = Math.max(0, normalizedMember.freeDeliveryMinIqd);
    cashBankPercent = Math.max(0, normalizedMember.cashBankPercent);
  }

  const memberDiscountIqd =
    safeSubtotal > 0 && discountPercent > 0
      ? Math.min(safeSubtotal, roundTo250((safeSubtotal * discountPercent) / 100))
      : 0;

  const totalMerchAndCard = safeSubtotal + safeCardSubtotal;
  const freeDeliveryUnlocked =
    totalMerchAndCard > 0 &&
    (freeDeliveryMinIqd === 0 || safeSubtotal >= freeDeliveryMinIqd);

  const deliveryFeeIqd =
    totalMerchAndCard <= 0 ? 0 : freeDeliveryUnlocked ? 0 : baseDeliveryFeeIqd;

  const remainingForFreeDeliveryIqd =
    freeDeliveryMinIqd === 0 || freeDeliveryUnlocked
      ? 0
      : Math.max(0, freeDeliveryMinIqd - safeSubtotal);

  const deliverySavedIqd = Math.max(0, normalDeliveryFee - deliveryFeeIqd);

  const taxableForCashBank = Math.max(0, safeSubtotal - memberDiscountIqd);
  const cashBankEarnedIqd =
    taxableForCashBank > 0 && cashBankPercent > 0
      ? roundTo250((taxableForCashBank * cashBankPercent) / 100)
      : 0;

  const totalMemberSavingsIqd = isMemberActive
    ? memberDiscountIqd + deliverySavedIqd
    : 0;

  const finalTotalIqd = Math.max(
    0,
    safeSubtotal - memberDiscountIqd + safeCardSubtotal + deliveryFeeIqd
  );

  // Compute live potentialSavingsByTier for all 4 cards vs Normal User baseline on THIS exact cart
  const potentialSavingsByTier = {} as Record<
    MembershipCardTierId,
    TierPotentialSavings
  >;

  for (const tierId of MEMBERSHIP_TIER_ORDER) {
    const rule = tiers[tierId];
    const tDiscount =
      safeSubtotal > 0 && rule.discountPercent > 0
        ? Math.min(
            safeSubtotal,
            roundTo250((safeSubtotal * rule.discountPercent) / 100)
          )
        : 0;
    const tFreeDel =
      totalMerchAndCard > 0 &&
      (rule.freeDeliveryMinIqd === 0 || safeSubtotal >= rule.freeDeliveryMinIqd);
    const tDelFee = totalMerchAndCard <= 0 ? 0 : tFreeDel ? 0 : baseDeliveryFeeIqd;
    const tDelSaved = Math.max(0, normalDeliveryFee - tDelFee);
    const tCashBank =
      safeSubtotal > 0 && rule.cashBankPercent > 0
        ? roundTo250(
            (Math.max(0, safeSubtotal - tDiscount) * rule.cashBankPercent) / 100
          )
        : 0;
    const extraCashBankIqd = Math.max(0, tCashBank - normalCashBank);
    const totalOrderSavingsIqd = tDiscount + tDelSaved;
    potentialSavingsByTier[tierId] = {
      tierId,
      tierPriceIqd: rule.priceIqd,
      discountIqd: tDiscount,
      deliverySavedIqd: tDelSaved,
      extraCashBankIqd,
      totalOrderSavingsIqd,
      netAfterCardCostIqd: totalOrderSavingsIqd + extraCashBankIqd - rule.priceIqd,
    };
  }

  return {
    isMemberActive,
    activeTierId,
    activeTierNameEn,
    priorityLabel,
    discountPercent,
    freeDeliveryMinIqd,
    cashBankPercent,
    baseDeliveryFeeIqd,
    memberDiscountIqd,
    deliveryFeeIqd,
    deliverySavedIqd,
    freeDeliveryUnlocked,
    remainingForFreeDeliveryIqd,
    cashBankEarnedIqd,
    totalMemberSavingsIqd,
    finalTotalIqd,
    potentialSavingsByTier,
  };
}

/**
 * Builds a canonical virtual Product representing a physical Membership Card for any of the 4 tiers.
 */
export function buildPhysicalTierCardProduct(rule: MembershipTierRule): Product {
  const price = roundTo250(Math.max(1000, rule.priceIqd || 5000));
  const upper = rule.tierId.toUpperCase();
  return {
    id: `${PHYSICAL_CARD_PRODUCT_PREFIX}${rule.tierId}`,
    sku: `CARD-${upper}-PHYSICAL`,
    itemCode: `CARD-${upper}`,
    categoryId: 'vip-membership',
    subcategoryId: `card-${rule.tierId}`,
    nameKu: `${rule.nameKu} • ${rule.validityDays} ڕۆژ`,
    nameAr: `${rule.nameAr} • ${rule.validityDays} يوم`,
    nameEn: `${rule.nameEn} • ${rule.validityDays} Days`,
    size: `${rule.validityDays}d ${upper}`,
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

/**
 * Detects whether a productId is ANY physical membership card (4 tiers or legacy VIP card)
 * and returns its tierId, or null if it is a regular store product.
 */
export function parsePhysicalCardTierId(
  productId: string
): MembershipCardTierId | null {
  if (!productId) return null;
  if (productId === LEGACY_VIP_CARD_PRODUCT_ID) return 'vip';
  if (productId.startsWith(PHYSICAL_CARD_PRODUCT_PREFIX)) {
    const suffix = productId.slice(
      PHYSICAL_CARD_PRODUCT_PREFIX.length
    ) as MembershipCardTierId;
    if (MEMBERSHIP_TIER_ORDER.includes(suffix)) {
      return suffix;
    }
  }
  return null;
}
