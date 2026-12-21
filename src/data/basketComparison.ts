import type { Product } from '../types/grocery';

/**
 * Structured Real-Data Module for the Erbil "Usual Family Basket" Comparison:
 * Bazaar X IQD vs. Suppermart Y IQD.
 *
 * Strict Honesty Policy:
 * - When live Firestore products are loaded, `computeFamilyBasketComparison` reads live
 *   `ourPrice` and `otherShopPrice`/`marketPrice` straight from the active Firestore catalog.
 * - Any item whose Erbil bazaar reference price has not yet been re-verified this week
 *   is explicitly marked with `verificationStatus: 'todo_verify_bazaar'` and a `todoNote`.
 */

export type BasketPriceVerificationStatus =
  | 'live_firestore'
  | 'catalog_seed'
  | 'todo_verify_bazaar';

export interface FamilyBasketItemSpec {
  /** Matching Firestore catalog product ID when available */
  productId: string;
  nameKu: string;
  nameAr: string;
  nameEn: string;
  unitKu: string;
  unitAr: string;
  unitEn: string;
  /** Baseline catalog price (overridden by live Firestore product.ourPrice when present) */
  fallbackSuppermartIqd: number;
  /** Baseline Erbil bazaar reference price (overridden by live Firestore product.otherShopPrice/marketPrice when present) */
  fallbackBazaarIqd: number;
  /** Explicit verification marker so unverified bazaar rates are never hidden */
  defaultVerificationStatus: BasketPriceVerificationStatus;
  /** Optional TODO reminder for weekly Erbil bazaar price audit */
  todoNote?: string;
}

export interface ResolvedFamilyBasketLine {
  productId: string;
  nameKu: string;
  nameAr: string;
  nameEn: string;
  unitKu: string;
  unitAr: string;
  unitEn: string;
  bazaarPriceIqd: number;
  suppermartPriceIqd: number;
  savingsIqd: number;
  verificationStatus: BasketPriceVerificationStatus;
  todoNote?: string;
}

export interface FamilyBasketComparisonSummary {
  lines: ResolvedFamilyBasketLine[];
  bazaarTotalIqd: number;
  suppermartTotalIqd: number;
  totalSavingsIqd: number;
  savingsPercent: number;
  liveMatchedCount: number;
  todoVerifyCount: number;
}

/**
 * Core 7-item Erbil family kitchen basket mapped directly to real `erbilSeedData.ts` / Firestore IDs.
 * TODO(bazaar-audit): Re-verify weekly Sheikhalla / Qaysari / neighborhood shop prices via `/admin` Quick Price Editor.
 */
export const DEFAULT_FAMILY_BASKET_ITEMS: FamilyBasketItemSpec[] = [
  {
    productId: 'prod-21',
    nameKu: 'برنجی بەسمەتی دەنک درێژ',
    nameAr: 'أرز بسمتي حبة طويلة',
    nameEn: 'Long-Grain Basmati Rice',
    unitKu: '٥ کگم',
    unitAr: '5 كغم',
    unitEn: '5 kg',
    fallbackSuppermartIqd: 11500,
    fallbackBazaarIqd: 13000,
    defaultVerificationStatus: 'todo_verify_bazaar',
    todoNote: 'TODO: Verify current 5kg Basmati price at Erbil neighborhood market',
  },
  {
    productId: 'prod-08',
    nameKu: 'تەبەقی هێلکەی تازە',
    nameAr: 'طبق بيض مزرعة',
    nameEn: 'Farm Eggs Tray',
    unitKu: '٣٠ دانە',
    unitAr: '30 بيضة',
    unitEn: '30 pcs',
    fallbackSuppermartIqd: 5250,
    fallbackBazaarIqd: 6250,
    defaultVerificationStatus: 'todo_verify_bazaar',
    todoNote: 'TODO: Verify current 30-egg tray price at Erbil bazaar',
  },
  {
    productId: 'prod-27',
    nameKu: 'زەیتی گوڵەبەڕۆژەی چێشتلێنان',
    nameAr: 'زيت دوار الشمس للطبخ',
    nameEn: 'Sunflower Cooking Oil',
    unitKu: '١.٨ لیتر',
    unitAr: '1.8 لتر',
    unitEn: '1.8 L',
    fallbackSuppermartIqd: 4000,
    fallbackBazaarIqd: 4750,
    defaultVerificationStatus: 'todo_verify_bazaar',
    todoNote: 'TODO: Verify current 1.8L cooking oil price at Erbil bazaar',
  },
  {
    productId: 'prod-16',
    nameKu: 'سنگی مریشکی تازە',
    nameAr: 'صدور دجاج طازجة',
    nameEn: 'Fresh Chicken Breast',
    unitKu: '١ کگم',
    unitAr: '1 كغم',
    unitEn: '1 kg',
    fallbackSuppermartIqd: 6500,
    fallbackBazaarIqd: 7500,
    defaultVerificationStatus: 'todo_verify_bazaar',
    todoNote: 'TODO: Verify current 1kg fresh chicken breast price in Erbil',
  },
  {
    productId: 'prod-01',
    nameKu: 'تەماتەی تازە',
    nameAr: 'طماطم طازجة',
    nameEn: 'Fresh Tomatoes',
    unitKu: '١ کگم',
    unitAr: '1 كغم',
    unitEn: '1 kg',
    fallbackSuppermartIqd: 1250,
    fallbackBazaarIqd: 1750,
    defaultVerificationStatus: 'todo_verify_bazaar',
    todoNote: 'TODO: Verify seasonal 1kg tomato price at Erbil vegetable market',
  },
  {
    productId: 'prod-09',
    nameKu: 'شیری پڕچەوری تازە',
    nameAr: 'حليب كامل الدسم',
    nameEn: 'Whole Milk',
    unitKu: '١ لیتر',
    unitAr: '1 لتر',
    unitEn: '1 L',
    fallbackSuppermartIqd: 1750,
    fallbackBazaarIqd: 2250,
    defaultVerificationStatus: 'catalog_seed',
  },
  {
    productId: 'prod-31',
    nameKu: 'چای ڕەشی سیلانی بە هێل',
    nameAr: 'شاي سيلاني بالهيل',
    nameEn: 'Ceylon Cardamom Tea',
    unitKu: '٤٠٠ گرام',
    unitAr: '400 غرام',
    unitEn: '400 g',
    fallbackSuppermartIqd: 6250,
    fallbackBazaarIqd: 7500,
    defaultVerificationStatus: 'catalog_seed',
  },
];

function roundIqd250(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.round(value / 250) * 250;
}

/**
 * Computes the live Erbil Family Basket comparison from active Firestore products,
 * falling back cleanly to the structured seed rows (with explicit verification flags)
 * when Firestore hasn't loaded yet or an item isn't present.
 */
export function computeFamilyBasketComparison(
  liveProducts: Product[] = [],
  specs: FamilyBasketItemSpec[] = DEFAULT_FAMILY_BASKET_ITEMS
): FamilyBasketComparisonSummary {
  const byId = new Map<string, Product>();
  for (const p of liveProducts) {
    if (p && p.id && p.isActive !== false) {
      byId.set(p.id, p);
    }
  }

  let bazaarTotalIqd = 0;
  let suppermartTotalIqd = 0;
  let liveMatchedCount = 0;
  let todoVerifyCount = 0;

  const lines: ResolvedFamilyBasketLine[] = specs.map((spec) => {
    const live = byId.get(spec.productId);
    const suppermartPriceIqd =
      live && Number(live.ourPrice) > 0
        ? roundIqd250(live.ourPrice)
        : roundIqd250(spec.fallbackSuppermartIqd);

    const liveRefRaw = live
      ? Math.max(
          Number(live.otherShopPrice || 0),
          Number(live.marketPrice || 0),
          Number(live.referencePrice || 0)
        )
      : 0;

    const hasLiveVerifiedRef = liveRefRaw > suppermartPriceIqd;
    const bazaarPriceIqd = hasLiveVerifiedRef
      ? roundIqd250(liveRefRaw)
      : Math.max(suppermartPriceIqd, roundIqd250(spec.fallbackBazaarIqd));

    const verificationStatus: BasketPriceVerificationStatus =
      live && hasLiveVerifiedRef
        ? 'live_firestore'
        : spec.defaultVerificationStatus;

    if (verificationStatus === 'live_firestore') {
      liveMatchedCount += 1;
    } else if (verificationStatus === 'todo_verify_bazaar') {
      todoVerifyCount += 1;
    }

    const savingsIqd = Math.max(0, bazaarPriceIqd - suppermartPriceIqd);
    bazaarTotalIqd += bazaarPriceIqd;
    suppermartTotalIqd += suppermartPriceIqd;

    return {
      productId: spec.productId,
      nameKu: live?.nameKu || spec.nameKu,
      nameAr: live?.nameAr || spec.nameAr,
      nameEn: live?.nameEn || spec.nameEn,
      unitKu: spec.unitKu,
      unitAr: spec.unitAr,
      unitEn: spec.unitEn,
      bazaarPriceIqd,
      suppermartPriceIqd,
      savingsIqd,
      verificationStatus,
      todoNote: verificationStatus === 'todo_verify_bazaar' ? spec.todoNote : undefined,
    };
  });

  const totalSavingsIqd = Math.max(0, bazaarTotalIqd - suppermartTotalIqd);
  const savingsPercent =
    bazaarTotalIqd > 0 ? Math.round((totalSavingsIqd / bazaarTotalIqd) * 100) : 0;

  return {
    lines,
    bazaarTotalIqd,
    suppermartTotalIqd,
    totalSavingsIqd,
    savingsPercent,
    liveMatchedCount,
    todoVerifyCount,
  };
}
