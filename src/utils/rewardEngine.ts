import { APP_CONFIG } from '../config/appConfig';
import type {
  CityConfig,
  DeliverySlotPreset,
  Language,
  OrderRecord,
  Product,
  ResolvedCartLine,
  RewardRulesConfig,
  StreakRecord,
  SurpriseScratchCard,
  ZoneConfig,
} from '../types/grocery';
import { formatIqdNumber } from './supermarketLogic';

export const DEFAULT_REWARD_RULES: RewardRulesConfig = {
  enabled: true,
  cashbackPercent: 5,
  baseCashbackRate: 0.05,
  minOrderToEarn: 10000,
  minOrderToRedeem: 10000,
  minOrderIqd: 10000,
  defaultDeliveryFeeIqd: 2000,
  maxRedeemPercent: 20,
  expiryDays: 30,
  cashbackExpiryDays: 30,
  maxRewardShareOfMargin: 0.25,
  streakTargetOrders: 3,
  streakWindowDays: 14,
  streakRewardIqd: 2000,
  streakBonusIqd: 2000,
  referralRewardIqd: 1500,
  referralBonusIqd: 1500,
  freeDeliveryThresholdIqd: 20000,
  bonusCashBankThresholdIqd: 35000,
  bonusTierThresholdIqd: 35000,
  bonusCashBankRewardIqd: 1500,
  bonusTierCashbackIqd: 1500,
  surpriseMinOrderIqd: 10000,
  surpriseExpiryDays: 7,
};

export const DEFAULT_CITIES: CityConfig[] = [
  {
    id: 'erbil',
    nameKu: 'هەولێر',
    nameAr: 'أربيل',
    nameEn: 'Erbil',
    currency: 'IQD',
    isActive: true,
    defaultDeliveryFee: 2000,
    defaultDeliveryFeeIqd: 2000,
    defaultMinimumOrder: APP_CONFIG.minOrderIqd,
    operatingHours: {
      ku: 'ڕۆژانە ٠٨:٠٠ – ٢٣:٠٠',
      ar: 'يومياً 08:00 – 23:00',
      en: 'Daily 08:00 – 23:00',
    },
  },
  {
    id: 'sulaymaniyah',
    nameKu: 'سلێمانی',
    nameAr: 'السليمانية',
    nameEn: 'Sulaymaniyah',
    currency: 'IQD',
    isActive: false,
    defaultDeliveryFee: 2000,
    defaultDeliveryFeeIqd: 2000,
    defaultMinimumOrder: APP_CONFIG.minOrderIqd,
    operatingHours: {
      ku: 'بەم زووانە',
      ar: 'قريباً',
      en: 'Launching soon',
    },
  },
];

export const DEFAULT_ZONES: ZoneConfig[] = [
  {
    id: 'erbil-center',
    cityId: 'erbil',
    nameKu: 'ناوەندی هەولێر',
    nameAr: 'مركز أربيل',
    nameEn: 'Erbil Center',
    deliveryFee: 2000,
    deliveryFeeIqd: 2000,
    minimumOrder: 10000,
    etaMinutes: 40,
    isActive: true,
  },
  {
    id: 'erbil-empire',
    cityId: 'erbil',
    nameKu: 'ئیمپایەر وۆرڵد',
    nameAr: 'إمباير وورلد',
    nameEn: 'Empire World',
    deliveryFee: 2000,
    deliveryFeeIqd: 2000,
    minimumOrder: 10000,
    etaMinutes: 35,
    isActive: true,
  },
  {
    id: 'erbil-ainkawa',
    cityId: 'erbil',
    nameKu: 'عەنکاوە',
    nameAr: 'عنكاوا',
    nameEn: 'Ainkawa',
    deliveryFee: 2000,
    deliveryFeeIqd: 2000,
    minimumOrder: 10000,
    etaMinutes: 40,
    isActive: true,
  },
  {
    id: 'erbil-dream-city',
    cityId: 'erbil',
    nameKu: 'دریم سیتی',
    nameAr: 'دريم سيتي',
    nameEn: 'Dream City',
    deliveryFee: 2000,
    deliveryFeeIqd: 2000,
    minimumOrder: 10000,
    etaMinutes: 45,
    isActive: true,
  },
  {
    id: 'erbil-italian-village',
    cityId: 'erbil',
    nameKu: 'گوندی ئیتاڵی',
    nameAr: 'القرية الإيطالية',
    nameEn: 'Italian Village',
    deliveryFee: 2000,
    deliveryFeeIqd: 2000,
    minimumOrder: 10000,
    etaMinutes: 40,
    isActive: true,
  },
  {
    id: 'erbil-gulan',
    cityId: 'erbil',
    nameKu: 'شەقامی گوڵان',
    nameAr: 'شارع كولان',
    nameEn: 'Gulan & 100m',
    deliveryFee: 2000,
    deliveryFeeIqd: 2000,
    minimumOrder: 10000,
    etaMinutes: 45,
    isActive: true,
  },
];

export function buildDeliverySlotOptions(now = new Date()): DeliverySlotPreset[] {
  const hour = now.getHours();
  const slot1Start = Math.min(21, Math.max(9, hour + 1));
  const slot2Start = Math.min(22, slot1Start + 1);
  const fmt = (h: number) => `${String(h).padStart(2, '0')}:00`;

  return [
    {
      id: 'express-45',
      kind: 'express',
      labelKu: 'ئەمڕۆ — نزیکترین کات',
      labelAr: 'اليوم — أقرب موعد',
      labelEn: 'Today — Next Available',
      etaTextKu: 'بەپێی نزیکترین گەشتی گەڕەک',
      etaTextAr: 'أقرب جولة متاحة لحيّك',
      etaTextEn: 'Next neighborhood route',
    },
    {
      id: `slot-${slot1Start}-${slot1Start + 1}`,
      kind: 'scheduled',
      labelKu: `ئەمڕۆ ${fmt(slot1Start)} – ${fmt(slot1Start + 1)}`,
      labelAr: `اليوم ${fmt(slot1Start)} – ${fmt(slot1Start + 1)}`,
      labelEn: `Today ${fmt(slot1Start)} – ${fmt(slot1Start + 1)}`,
      etaTextKu: 'کاتی دیاریکراو',
      etaTextAr: 'موعد محدد',
      etaTextEn: '1-hour window',
    },
    {
      id: `slot-${slot2Start}-${slot2Start + 1}`,
      kind: 'scheduled',
      labelKu: `ئەمڕۆ ${fmt(slot2Start)} – ${fmt(slot2Start + 1)}`,
      labelAr: `اليوم ${fmt(slot2Start)} – ${fmt(slot2Start + 1)}`,
      labelEn: `Today ${fmt(slot2Start)} – ${fmt(slot2Start + 1)}`,
      etaTextKu: 'کاتی دیاریکراو',
      etaTextAr: 'موعد محدد',
      etaTextEn: '1-hour window',
    },
    {
      id: 'slot-tomorrow-morning',
      kind: 'scheduled',
      labelKu: 'سبەی ٠٩:٠٠ – ١٠:٠٠',
      labelAr: 'غداً 09:00 – 10:00',
      labelEn: 'Tomorrow 09:00 – 10:00',
      etaTextKu: 'گەیاندنی بەیانی تازە',
      etaTextAr: 'توصيل صباحي طازج',
      etaTextEn: 'Fresh morning drop',
    },
  ];
}

// --- Honest Pricing, Unit Price & Stock Truth ---

export function getVerifiedReferencePrice(product: Product): number {
  const ref =
    typeof product.referencePrice === 'number' && product.referencePrice > 0
      ? product.referencePrice
      : product.marketPrice;
  const verified = Boolean(
    (typeof product.verifiedAt === 'string' && product.verifiedAt.trim().length > 0) ||
      (typeof product.marketPriceUpdatedAt === 'string' &&
        product.marketPriceUpdatedAt.trim().length > 0)
  );
  if (!verified) return 0;
  return ref > product.ourPrice ? Math.round(ref) : 0;
}

export function hasVerifiedReferenceDiscount(product: Product): boolean {
  return getVerifiedReferencePrice(product) > product.ourPrice;
}

export type HonestStockState = 'in' | 'low' | 'out';

export function getHonestStockState(product: Product): {
  state: HonestStockState;
  remaining: number | null;
} {
  if (product.inStock === false) {
    return { state: 'out', remaining: 0 };
  }
  if (typeof product.stock === 'number' && Number.isFinite(product.stock)) {
    const qty = Math.max(0, Math.floor(product.stock));
    if (qty === 0) return { state: 'out', remaining: 0 };
    if (qty >= 1 && qty <= 5) return { state: 'low', remaining: qty };
    return { state: 'in', remaining: qty };
  }
  return { state: 'in', remaining: null };
}

/**
 * Parses common grocery pack sizes (e.g. "500g", "1 kg", "750 ml", "1.5 L", "250 g")
 * and computes transparent price per kg or per L in IQD.
 */
export function calculateUnitPriceLabel(
  ourPrice: number,
  sizeText: string,
  lang: Language
): string | null {
  if (!Number.isFinite(ourPrice) || ourPrice <= 0 || !sizeText) return null;
  const clean = sizeText.trim().toLowerCase();

  // Match weight: kg or g
  const kgMatch = clean.match(/(\d+(?:[.,]\d+)?)\s*(kg|كغم|كجم|کیلۆ)/i);
  if (kgMatch) {
    const qty = parseFloat(kgMatch[1].replace(',', '.'));
    if (qty > 0 && qty !== 1) {
      const perKg = Math.round(ourPrice / qty);
      return formatUnitRate(perKg, 'kg', lang);
    }
    return null;
  }

  const gMatch = clean.match(/(\d+(?:[.,]\d+)?)\s*(g|gr|gram|gm|غرام|گرام)\b/i);
  if (gMatch) {
    const grams = parseFloat(gMatch[1].replace(',', '.'));
    if (grams >= 50 && grams <= 5000 && grams !== 1000) {
      const perKg = Math.round((ourPrice / grams) * 1000);
      return formatUnitRate(perKg, 'kg', lang);
    }
    return null;
  }

  // Match volume: L or ml
  const literMatch = clean.match(/(\d+(?:[.,]\d+)?)\s*(l|lt|ltr|liter|litre|لتر|لیتر)\b/i);
  if (literMatch) {
    const liters = parseFloat(literMatch[1].replace(',', '.'));
    if (liters > 0 && liters !== 1) {
      const perL = Math.round(ourPrice / liters);
      return formatUnitRate(perL, 'L', lang);
    }
    return null;
  }

  const mlMatch = clean.match(/(\d+(?:[.,]\d+)?)\s*(ml|مل|ملیلتر)\b/i);
  if (mlMatch) {
    const ml = parseFloat(mlMatch[1].replace(',', '.'));
    if (ml >= 50 && ml <= 5000 && ml !== 1000) {
      const perL = Math.round((ourPrice / ml) * 1000);
      return formatUnitRate(perL, 'L', lang);
    }
    return null;
  }

  return null;
}

function formatUnitRate(amount: number, unit: 'kg' | 'L', lang: Language): string {
  const num = formatIqdNumber(amount);
  if (lang === 'ku') {
    return `${num} د.ع / ${unit === 'kg' ? 'کیلۆ' : 'لیتر'}`;
  }
  if (lang === 'ar') {
    return `${num} د.ع / ${unit === 'kg' ? 'كغم' : 'لتر'}`;
  }
  return `${num} IQD / ${unit}`;
}

/**
 * Enforces the ≤15% visual restraint cap on "Deal" badges across any visible list.
 * Returns the Set of product IDs permitted to display a "Deal" badge.
 */
export function selectCappedDealBadgeIds(products: Product[]): Set<string> {
  if (products.length === 0) return new Set();
  const maxDeals = Math.max(1, Math.floor(products.length * 0.15));
  const candidates = products
    .filter((p) => {
      const ref = getVerifiedReferencePrice(p);
      return (p.showInDeals || p.section === 'deals') && ref > p.ourPrice;
    })
    .sort((a, b) => {
      const pctA = (getVerifiedReferencePrice(a) - a.ourPrice) / Math.max(1, getVerifiedReferencePrice(a));
      const pctB = (getVerifiedReferencePrice(b) - b.ourPrice) / Math.max(1, getVerifiedReferencePrice(b));
      return pctB - pctA;
    });

  return new Set(candidates.slice(0, maxDeals).map((p) => p.id));
}

// --- 3-Tier Goal-Gradient Basket Progress & Spendable Cash Bank ---

export interface CartTierProgress {
  minOrderIqd: number;
  freeDeliveryIqd: number;
  bonusCashBankIqd: number;
  bonusRewardAmountIqd: number;
  reachedMinOrder: boolean;
  unlockedFreeDelivery: boolean;
  unlockedBonusCashBank: boolean;
  progressPct: number;
  nextMilestoneIqd: number | null;
  remainingToNextIqd: number;
  nextMilestoneKind: 'min_order' | 'free_delivery' | 'bonus_cashbank' | 'max_unlocked';
}

export function computeCartTierProgress(
  subtotal: number,
  rules: RewardRulesConfig = DEFAULT_REWARD_RULES,
  minOrderOverride?: number
): CartTierProgress {
  const minOrderIqd = Math.max(1000, minOrderOverride ?? rules.minOrderToEarn ?? 10000);
  const freeDeliveryIqd = Math.max(minOrderIqd + 2500, rules.freeDeliveryThresholdIqd ?? 20000);
  const bonusCashBankIqd = Math.max(freeDeliveryIqd + 5000, rules.bonusCashBankThresholdIqd ?? 35000);
  const bonusRewardAmountIqd = Math.max(0, rules.bonusCashBankRewardIqd ?? 1500);

  const safeSubtotal = Math.max(0, Math.round(subtotal));
  const reachedMinOrder = safeSubtotal >= minOrderIqd;
  const unlockedFreeDelivery = safeSubtotal >= freeDeliveryIqd;
  const unlockedBonusCashBank = safeSubtotal >= bonusCashBankIqd;

  const progressPct = Math.min(100, Math.round((safeSubtotal / bonusCashBankIqd) * 100));

  if (!reachedMinOrder) {
    return {
      minOrderIqd,
      freeDeliveryIqd,
      bonusCashBankIqd,
      bonusRewardAmountIqd,
      reachedMinOrder,
      unlockedFreeDelivery,
      unlockedBonusCashBank,
      progressPct,
      nextMilestoneIqd: minOrderIqd,
      remainingToNextIqd: minOrderIqd - safeSubtotal,
      nextMilestoneKind: 'min_order',
    };
  }
  if (!unlockedFreeDelivery) {
    return {
      minOrderIqd,
      freeDeliveryIqd,
      bonusCashBankIqd,
      bonusRewardAmountIqd,
      reachedMinOrder,
      unlockedFreeDelivery,
      unlockedBonusCashBank,
      progressPct,
      nextMilestoneIqd: freeDeliveryIqd,
      remainingToNextIqd: freeDeliveryIqd - safeSubtotal,
      nextMilestoneKind: 'free_delivery',
    };
  }
  if (!unlockedBonusCashBank) {
    return {
      minOrderIqd,
      freeDeliveryIqd,
      bonusCashBankIqd,
      bonusRewardAmountIqd,
      reachedMinOrder,
      unlockedFreeDelivery,
      unlockedBonusCashBank,
      progressPct,
      nextMilestoneIqd: bonusCashBankIqd,
      remainingToNextIqd: bonusCashBankIqd - safeSubtotal,
      nextMilestoneKind: 'bonus_cashbank',
    };
  }
  return {
    minOrderIqd,
    freeDeliveryIqd,
    bonusCashBankIqd,
    bonusRewardAmountIqd,
    reachedMinOrder,
    unlockedFreeDelivery,
    unlockedBonusCashBank,
    progressPct: 100,
    nextMilestoneIqd: null,
    remainingToNextIqd: 0,
    nextMilestoneKind: 'max_unlocked',
  };
}

export interface OrderRewardsPreview {
  effectiveDeliveryFee: number;
  deliveryFeeSaved: number;
  baseCashbackIqd: number;
  boostCashbackIqd: number;
  tierBonusCashbackIqd: number;
  totalCashbackEarnedIqd: number;
  maxRedeemableWalletIqd: number;
  walletAppliedIqd: number;
  codPayableIqd: number;
  estimatedGrossMarginIqd: number;
  guardrailApplied: boolean;
}

/**
 * Computes exact Cash Bank earned, max redeemable wallet balance (capped at maxRedeemPercent),
 * Free Delivery unlock at Tier 2, Bonus Cash Bank at Tier 3, and gross-margin guardrail cap.
 */
export function computeOrderRewardsPreview(params: {
  lines: ResolvedCartLine[];
  subtotal: number;
  baseDeliveryFee: number;
  availableWalletBalance: number;
  useWalletBalance: boolean;
  freeDeliveryVoucherApplied?: boolean;
  rules?: RewardRulesConfig;
}): OrderRewardsPreview {
  const rules = params.rules ?? DEFAULT_REWARD_RULES;
  const subtotal = Math.max(0, Math.round(params.subtotal));
  const tier = computeCartTierProgress(subtotal, rules);

  const effectiveDeliveryFee =
    subtotal === 0
      ? 0
      : tier.unlockedFreeDelivery || params.freeDeliveryVoucherApplied
        ? 0
        : Math.max(0, Math.round(params.baseDeliveryFee));
  const deliveryFeeSaved =
    subtotal > 0 ? Math.max(0, Math.round(params.baseDeliveryFee) - effectiveDeliveryFee) : 0;

  // Compute gross margin across order lines (defaulting to 22% grocery margin when costPrice is unset)
  const estimatedGrossMarginIqd = params.lines.reduce((sum, line) => {
    const unitCost =
      typeof line.product.costPrice === 'number' && line.product.costPrice > 0
        ? line.product.costPrice
        : Math.round(line.product.ourPrice * 0.78);
    const unitMargin = Math.max(0, line.product.ourPrice - unitCost);
    return sum + unitMargin * line.quantity;
  }, 0);

  let baseCashbackIqd = 0;
  let boostCashbackIqd = 0;
  let tierBonusCashbackIqd = 0;
  let guardrailApplied = false;

  if (rules.enabled && subtotal >= rules.minOrderToEarn) {
    baseCashbackIqd = Math.round((subtotal * Math.max(0, rules.cashbackPercent)) / 100);
    boostCashbackIqd = params.lines.reduce((sum, line) => {
      const boost =
        typeof line.product.cashbackBoostIqd === 'number' && line.product.cashbackBoostIqd > 0
          ? Math.round(line.product.cashbackBoostIqd)
          : 0;
      return sum + boost * line.quantity;
    }, 0);
    if (tier.unlockedBonusCashBank) {
      tierBonusCashbackIqd = tier.bonusRewardAmountIqd;
    }
  }

  let totalCashbackEarnedIqd = baseCashbackIqd + boostCashbackIqd + tierBonusCashbackIqd;

  // Enforce profit guardrail: totalRewards <= orderGrossMargin * maxRewardShareOfMargin
  if (rules.maxRewardShareOfMargin > 0 && estimatedGrossMarginIqd > 0) {
    const maxAllowedReward = Math.floor(
      estimatedGrossMarginIqd * rules.maxRewardShareOfMargin
    );
    if (totalCashbackEarnedIqd > maxAllowedReward) {
      totalCashbackEarnedIqd = Math.max(0, Math.floor(maxAllowedReward / 50) * 50);
      guardrailApplied = true;
    }
  }

  const eligibleForRedeem =
    rules.enabled &&
    subtotal >= rules.minOrderToRedeem &&
    params.availableWalletBalance > 0;

  const maxRedeemableWalletIqd = eligibleForRedeem
    ? Math.min(
        Math.max(0, Math.floor(params.availableWalletBalance)),
        Math.floor((subtotal * Math.max(0, Math.min(100, rules.maxRedeemPercent))) / 100)
      )
    : 0;

  const walletAppliedIqd = params.useWalletBalance ? maxRedeemableWalletIqd : 0;
  const codPayableIqd = Math.max(0, subtotal + effectiveDeliveryFee - walletAppliedIqd);

  return {
    effectiveDeliveryFee,
    deliveryFeeSaved,
    baseCashbackIqd,
    boostCashbackIqd,
    tierBonusCashbackIqd,
    totalCashbackEarnedIqd,
    maxRedeemableWalletIqd,
    walletAppliedIqd,
    codPayableIqd,
    estimatedGrossMarginIqd,
    guardrailApplied,
  };
}

// --- Post-Delivery Settlement & Surprise Reward Draw ---

export interface DeliveredSettlementResult {
  creditedCashbackIqd: number;
  guardrailApplied: boolean;
  verifiedSavingsIqd: number;
  nextStreak: StreakRecord;
  streakBonusAwardedIqd: number;
  scratchCard: SurpriseScratchCard;
  walletExpiresAtMs: number;
}

export function drawSurpriseScratchCard(params: {
  orderId: string;
  orderNumber: string;
  userId: string;
  nowMs?: number;
  randomSeed?: number;
}): SurpriseScratchCard {
  const nowMs = params.nowMs ?? Date.now();
  // Deterministic fallback hash when randomSeed not supplied, or use seed [0, 1)
  const roll =
    typeof params.randomSeed === 'number' && Number.isFinite(params.randomSeed)
      ? Math.max(0, Math.min(0.9999, params.randomSeed))
      : (() => {
          let h = 2166136261;
          const src = `${params.orderId}:${params.userId}`;
          for (let i = 0; i < src.length; i++) {
            h ^= src.charCodeAt(i);
            h = Math.imul(h, 16777619);
          }
          return ((h >>> 0) % 1000) / 1000;
        })();

  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
  let rewardType: 'cashbank' | 'free_delivery' = 'cashbank';
  let rewardAmountIqd = 500;

  if (roll >= 0.8) {
    rewardType = 'free_delivery';
    rewardAmountIqd = 2000;
  } else if (roll >= 0.55) {
    rewardAmountIqd = 1500;
  } else if (roll >= 0.25) {
    rewardAmountIqd = 1000;
  } else {
    rewardAmountIqd = 500;
  }

  const labelKu =
    rewardType === 'free_delivery'
      ? 'گەیاندنی بێبەرامبەر بۆ داواکاری داهاتوو'
      : `${formatIqdNumber(rewardAmountIqd)} د.ع بۆ بانکی کاش`;
  const labelAr =
    rewardType === 'free_delivery'
      ? 'توصيل مجاني للطلب القادم'
      : `${formatIqdNumber(rewardAmountIqd)} د.ع رصيد كاش بنك`;
  const labelEn =
    rewardType === 'free_delivery'
      ? 'Free Delivery on Next Order'
      : `${formatIqdNumber(rewardAmountIqd)} IQD Cash Bank`;

  return {
    id: `scratch_${params.orderId}`,
    userId: params.userId,
    orderId: params.orderId,
    orderNumber: params.orderNumber,
    type: rewardType === 'free_delivery' ? 'free_delivery' : 'cashback',
    rewardType,
    amountIqd: rewardAmountIqd,
    rewardAmountIqd,
    minOrderIqd: 10000,
    labelKu,
    labelAr,
    labelEn,
    revealed: false,
    claimed: false,
    expiresAtMs: nowMs + sevenDaysMs,
    createdAtMs: nowMs,
  };
}

export function computeDeliveredSettlement(params: {
  order: Pick<
    OrderRecord,
    'id' | 'orderNumber' | 'userId' | 'subtotal' | 'totalSavings' | 'cashbackEarned' | 'grossMarginIqd' | 'items'
  >;
  currentStreak: StreakRecord | null;
  rules?: RewardRulesConfig;
  nowMs?: number;
  randomSeed?: number;
}): DeliveredSettlementResult {
  const nowMs = params.nowMs ?? Date.now();
  const rules = params.rules ?? DEFAULT_REWARD_RULES;
  const windowMs = Math.max(1, rules.streakWindowDays) * 24 * 60 * 60 * 1000;

  const grossMarginIqd =
    typeof params.order.grossMarginIqd === 'number' && params.order.grossMarginIqd > 0
      ? params.order.grossMarginIqd
      : params.order.items.reduce((sum, item) => {
          const unitCost =
            typeof item.costPrice === 'number' && item.costPrice > 0
              ? item.costPrice
              : Math.round(item.ourPrice * 0.78);
          return sum + Math.max(0, item.ourPrice - unitCost) * item.quantity;
        }, 0);

  let creditedCashbackIqd = Math.max(
    0,
    Math.round(
      params.order.cashbackEarned ??
        (params.order.subtotal >= rules.minOrderToEarn
          ? (params.order.subtotal * rules.cashbackPercent) / 100
          : 0)
    )
  );
  let guardrailApplied = false;

  if (rules.maxRewardShareOfMargin > 0 && grossMarginIqd > 0) {
    const cap = Math.floor(grossMarginIqd * rules.maxRewardShareOfMargin);
    if (creditedCashbackIqd > cap) {
      creditedCashbackIqd = Math.max(0, Math.floor(cap / 50) * 50);
      guardrailApplied = true;
    }
  }

  // Advance 3-order streak within streakWindowDays
  const streakEndsAt =
    params.currentStreak?.windowEndsAtMs ??
    ((params.currentStreak?.windowStartMs ?? params.currentStreak?.windowStartedAtMs ?? 0) + windowMs);
  const currentCompleted =
    params.currentStreak?.completedOrders ??
    params.currentStreak?.completedOrdersInWindow ??
    0;
  const withinWindow =
    params.currentStreak !== null &&
    nowMs <= streakEndsAt &&
    currentCompleted < rules.streakTargetOrders;

  const prevCount = withinWindow ? currentCompleted : 0;
  const nextCount = prevCount + 1;
  const reachedTarget = nextCount >= rules.streakTargetOrders;
  const streakBonusAwardedIqd = reachedTarget && rules.enabled ? rules.streakRewardIqd : 0;

  const nextStreak: StreakRecord = {
    userId: params.order.userId,
    completedOrders: reachedTarget ? 0 : nextCount,
    targetOrders: rules.streakTargetOrders,
    windowStartMs: withinWindow ? params.currentStreak!.windowStartMs : nowMs,
    windowEndsAtMs: withinWindow ? params.currentStreak!.windowEndsAtMs : nowMs + windowMs,
    lastOrderId: params.order.id,
    rewardUnlockedCount:
      (params.currentStreak?.rewardUnlockedCount ?? 0) + (reachedTarget ? 1 : 0),
    updatedAtMs: nowMs,
  };

  const scratchCard = drawSurpriseScratchCard({
    orderId: params.order.id,
    orderNumber: params.order.orderNumber,
    userId: params.order.userId,
    nowMs,
    randomSeed: params.randomSeed,
  });

  const walletExpiresAtMs = nowMs + Math.max(7, rules.expiryDays) * 24 * 60 * 60 * 1000;

  return {
    creditedCashbackIqd,
    guardrailApplied,
    verifiedSavingsIqd: Math.max(0, Math.round(params.order.totalSavings || 0)),
    nextStreak,
    streakBonusAwardedIqd,
    scratchCard,
    walletExpiresAtMs,
  };
}

// --- Retention Helpers: Buy Again, Running Low, Salary Week, Referral Code ---

export function computeBuyAgainProducts(
  orders: OrderRecord[],
  catalogProducts: Product[],
  maxItems = 10
): Product[] {
  const byId = new Map(catalogProducts.map((p) => [p.id, p]));
  const scores = new Map<string, { count: number; lastOrderedMs: number }>();

  for (const order of orders) {
    if (order.status === 'Cancelled' || order.status === 'Fake') continue;
    for (const item of order.items) {
      const prod = byId.get(item.productId);
      if (!prod || !prod.isActive || getHonestStockState(prod).state === 'out') continue;
      const prev = scores.get(prod.id) ?? { count: 0, lastOrderedMs: 0 };
      scores.set(prod.id, {
        count: prev.count + Math.max(1, item.quantity),
        lastOrderedMs: Math.max(prev.lastOrderedMs, order.createdAtMs || 0),
      });
    }
  }

  return Array.from(scores.entries())
    .sort((a, b) => b[1].count - a[1].count || b[1].lastOrderedMs - a[1].lastOrderedMs)
    .slice(0, maxItems)
    .map(([id]) => byId.get(id)!)
    .filter(Boolean);
}

export interface RunningLowCandidate {
  product: Product;
  daysSinceLastOrder: number;
  lastOrderNumber: string;
}

export function computeRunningLowItems(
  orders: OrderRecord[],
  catalogProducts: Product[],
  nowMs = Date.now(),
  maxItems = 6
): RunningLowCandidate[] {
  const byId = new Map(catalogProducts.map((p) => [p.id, p]));
  const lastSeen = new Map<string, { ms: number; orderNumber: string }>();

  for (const order of orders) {
    if (order.status !== 'Delivered' && order.status !== 'Confirmed') continue;
    for (const item of order.items) {
      const prev = lastSeen.get(item.productId);
      if (!prev || order.createdAtMs > prev.ms) {
        lastSeen.set(item.productId, {
          ms: order.createdAtMs,
          orderNumber: order.orderNumber,
        });
      }
    }
  }

  const DAY_MS = 24 * 60 * 60 * 1000;
  const results: RunningLowCandidate[] = [];

  for (const [productId, info] of lastSeen.entries()) {
    const product = byId.get(productId);
    if (!product || !product.isActive || getHonestStockState(product).state === 'out') {
      continue;
    }
    const daysSince = Math.floor((nowMs - info.ms) / DAY_MS);
    if (daysSince >= 5 && daysSince <= 21) {
      results.push({
        product,
        daysSinceLastOrder: daysSince,
        lastOrderNumber: info.orderNumber,
      });
    }
  }

  return results
    .sort((a, b) => a.daysSinceLastOrder - b.daysSinceLastOrder)
    .slice(0, maxItems);
}

export function isSalaryWeekActive(
  salaryDay: number | null | undefined,
  now = new Date()
): boolean {
  if (!salaryDay || !Number.isFinite(salaryDay) || salaryDay < 1 || salaryDay > 31) {
    return false;
  }
  const today = now.getDate();
  const diff = (today - salaryDay + 31) % 31;
  return diff >= 0 && diff <= 5;
}

export function generateUserReferralCode(uid: string): string {
  const clean = uid.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  const suffix = (clean.slice(-6) || 'ERBIL1').padStart(6, 'X');
  return `SM-${suffix}`;
}

export const buildReferralCodeForUser = generateUserReferralCode;

export function computeMonthlySavingsIqd(
  orders: OrderRecord[],
  nowMs = Date.now()
): number {
  const thirtyDaysAgo = nowMs - 30 * 24 * 60 * 60 * 1000;
  return orders.reduce((sum, order) => {
    if (order.status !== 'Delivered') return sum;
    if ((order.createdAtMs || 0) < thirtyDaysAgo) return sum;
    return sum + Math.max(0, Math.round(order.totalSavings || 0));
  }, 0);
}

// --- Admin Catalog Quality Guardrails ---

export interface ProductQualityValidationResult {
  valid: boolean;
  blockingErrors: string[];
  warnings: string[];
}

export function isValidProductImageUrl(rawUrl: string | undefined | null): boolean {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('data:image/')) return trimmed.length > 32;
  if (trimmed.startsWith('/')) return trimmed.length > 3;
  try {
    const u = new URL(trimmed);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

export function validateProductQualityAdmin(
  candidate: Product,
  existingProducts: Product[]
): ProductQualityValidationResult {
  const blockingErrors: string[] = [];
  const warnings: string[] = [];

  if (!isValidProductImageUrl(candidate.imageUrl)) {
    blockingErrors.push(
      'Valid product imageUrl is required (https:// URL, /local path, or compressed image upload).'
    );
  }

  const refPrice =
    typeof candidate.referencePrice === 'number' && candidate.referencePrice > 0
      ? candidate.referencePrice
      : candidate.marketPrice;
  const hasVerifiedAt = Boolean(
    (candidate.verifiedAt && candidate.verifiedAt.trim()) ||
      (candidate.marketPriceUpdatedAt && candidate.marketPriceUpdatedAt.trim())
  );
  if (refPrice > candidate.ourPrice && !hasVerifiedAt) {
    blockingErrors.push(
      'Verification date (verifiedAt) is required whenever referencePrice > ourPrice.'
    );
  }

  const normalizedImg = (candidate.imageUrl || '').trim();
  if (normalizedImg) {
    const duplicate = existingProducts.find(
      (p) => p.id !== candidate.id && (p.imageUrl || '').trim() === normalizedImg
    );
    if (duplicate) {
      warnings.push(
        `Duplicate imageUrl already used by "${duplicate.nameEn || duplicate.nameKu}" (${duplicate.id}).`
      );
    }
  }

  // Enforce ≤15% Deal badge cap warning/guard across active products
  if (candidate.showInDeals && candidate.isActive) {
    const otherActive = existingProducts.filter(
      (p) => p.id !== candidate.id && p.isActive
    );
    const totalActive = otherActive.length + 1;
    const otherDeals = otherActive.filter((p) => p.showInDeals || p.section === 'deals').length;
    const nextDealRatio = (otherDeals + 1) / Math.max(1, totalActive);
    if (totalActive >= 7 && nextDealRatio > 0.15) {
      warnings.push(
        `Deal badge share (${Math.round(nextDealRatio * 100)}%) exceeds the 15% storefront cap; storefront will automatically show only top 15% verified deals.`
      );
    }
  }

  return {
    valid: blockingErrors.length === 0,
    blockingErrors,
    warnings,
  };
}

// --- Component Adapter Helpers (ProductCard, CartDrawer, RunningLowCard) ---

export type RunningLowSuggestion = RunningLowCandidate;

export const computeRunningLowSuggestions = computeRunningLowItems;

export function computeUnitPriceLabel(
  product: Pick<Product, 'ourPrice' | 'size'>,
  lang: Language
): string | null {
  return calculateUnitPriceLabel(product.ourPrice, product.size, lang);
}

export function getProductStockState(product: Product): {
  status: 'in_stock' | 'low_stock' | 'out_of_stock';
  remainingCount: number | null;
} {
  const honest = getHonestStockState(product);
  if (honest.state === 'out') {
    return { status: 'out_of_stock', remainingCount: 0 };
  }
  if (honest.state === 'low') {
    return { status: 'low_stock', remainingCount: honest.remaining };
  }
  return { status: 'in_stock', remainingCount: honest.remaining };
}

export function getVerifiedDiscountDisplay(product: Product): {
  showStrikethrough: boolean;
  referencePrice: number | null;
  discountPercent: number;
} {
  const ref = getVerifiedReferencePrice(product);
  if (ref <= product.ourPrice) {
    return { showStrikethrough: false, referencePrice: null, discountPercent: 0 };
  }
  const pct = Math.max(1, Math.round(((ref - product.ourPrice) / ref) * 100));
  return {
    showStrikethrough: true,
    referencePrice: ref,
    discountPercent: pct,
  };
}

export function calculateCartTierProgress(
  subtotal: number,
  rules: RewardRulesConfig = DEFAULT_REWARD_RULES
) {
  const minOrder = rules.minOrderIqd || rules.minOrderToEarn || 10000;
  const freeDel = rules.freeDeliveryThresholdIqd || 20000;
  const bonusTier = rules.bonusTierThresholdIqd || rules.bonusCashBankThresholdIqd || 35000;
  const baseFee = rules.defaultDeliveryFeeIqd || 2000;
  const safeSubtotal = Math.max(0, Math.round(subtotal));

  const reachedMinOrder = safeSubtotal >= minOrder;
  const reachedFreeDelivery = safeSubtotal >= freeDel;
  const reachedBonusTier = safeSubtotal >= bonusTier;

  return {
    reachedMinOrder,
    reachedFreeDelivery,
    reachedBonusTier,
    progressPercent: Math.min(100, Math.round((safeSubtotal / Math.max(1, bonusTier)) * 100)),
    remainingForMinOrderIqd: Math.max(0, minOrder - safeSubtotal),
    remainingForFreeDeliveryIqd: Math.max(0, freeDel - safeSubtotal),
    remainingForBonusTierIqd: Math.max(0, bonusTier - safeSubtotal),
    effectiveDeliveryFeeIqd: safeSubtotal === 0 || reachedFreeDelivery ? 0 : baseFee,
  };
}

export function calculateCartCashBankBreakdown(params: {
  lines: ResolvedCartLine[];
  subtotalIqd: number;
  deliveryFeeIqd: number;
  availableWalletIqd: number;
  useWallet: boolean;
  rules?: RewardRulesConfig;
}) {
  const rules = params.rules ?? DEFAULT_REWARD_RULES;
  const normalizedRules: RewardRulesConfig = {
    ...rules,
    cashbackPercent:
      typeof rules.baseCashbackRate === 'number' && rules.baseCashbackRate > 0 && rules.baseCashbackRate <= 1
        ? rules.baseCashbackRate * 100
        : rules.cashbackPercent,
    bonusCashBankThresholdIqd: rules.bonusTierThresholdIqd || rules.bonusCashBankThresholdIqd,
    bonusCashBankRewardIqd: rules.bonusTierCashbackIqd || rules.bonusCashBankRewardIqd,
    minOrderToEarn: rules.minOrderIqd || rules.minOrderToEarn,
    minOrderToRedeem: rules.minOrderIqd || rules.minOrderToRedeem,
  };

  const res = computeOrderRewardsPreview({
    lines: params.lines,
    subtotal: params.subtotalIqd,
    baseDeliveryFee: params.deliveryFeeIqd,
    availableWalletBalance: params.availableWalletIqd,
    useWalletBalance: params.useWallet,
    rules: normalizedRules,
  });
  return {
    ...res,
    maxWalletRedeemableIqd: res.maxRedeemableWalletIqd,
    codToPayDriverIqd: res.codPayableIqd,
  };
}
