import { Check, Lock, Tag, Trash2 } from 'lucide-react';
import { HighlightBadgeSvg } from './icons/BrandIcons';
import { formatIqd, getNameByLang } from '../i18n/format';
import type { Language, Product } from '../types/grocery';
import {
  DAILY_250_DEAL_PRICE_IQD,
  DAILY_250_MAX_ACTIVE_PRODUCTS,
  DAILY_250_MIN_NON_DEAL_IQD,
  type Daily250DealsEvaluation,
} from '../utils/viralGrowthEngine';
import { FastProductImage } from './FastProductImage';

interface Daily250DealsStripProps {
  language: Language;
  products: Product[];
  dailyDealEval: Daily250DealsEvaluation;
  getQuantity: (productId: string) => number;
  onAddDeal: (product: Product) => void;
  onRemoveDeal: (productId: string) => void;
  onOpenDetail?: (product: Product) => void;
}

const COPY = {
  ku: {
    eyebrow: 'ئۆفەری ڕۆژانەی ٢٥٠ دیناری',
    title: 'تەنها ٢٥٠ دینار بۆ سەبەتەکەت',
    subtitle: '١ بەرهەم بۆ هەر داواکارییەک • کاتێک سەبەتەکەت دەگاتە ١٥٬٠٠٠ د.ع دەکرێتەوە',
    limitBadge: '١ دانە / داواکاری',
    unlockedBanner: 'کراوەتەوە! دەتوانیت ١ بەرهەم بە ٢٥٠ د.ع زیادبکەیت',
    remainingText: (amt: string) => `${amt} تر زیادبکە بۆ کردنەوەی ٢٥٠ د.ع`,
    addCta: 'زیادکردن بە ٢٥٠ د.ع',
    lockedCta: 'قفڵکراوە (١٥٬٠٠٠ د.ع)',
    inBasket: 'لە سەبەتەدایە (١/١)',
    replaceCta: 'گۆڕین بۆ ئەمە',
    remove: 'لابردن',
    regularPrice: 'بازاڕ',
  },
  ar: {
    eyebrow: 'عروض السلة اليومية بـ 250 د.ع',
    title: 'عروض 250 د.ع اليومية',
    subtitle: 'منتج واحد لكل طلب • يُفتح تلقائياً عند وصول السلة إلى 15,000 د.ع',
    limitBadge: '1 لكل طلب',
    unlockedBanner: 'تم الفتح! اختر منتجاً واحداً بـ 250 د.ع فقط',
    remainingText: (amt: string) => `أضف ${amt} إضافية لفتح عرض 250 د.ع`,
    addCta: 'أضف بـ 250 د.ع',
    lockedCta: 'مغلق (حد 15,000 د.ع)',
    inBasket: 'في السلة (1/1)',
    replaceCta: 'تبديل بهذا العرض',
    remove: 'إزالة',
    regularPrice: 'السعر العادي',
  },
  en: {
    eyebrow: 'DAILY 250 IQD LOSS-LEADER',
    title: "Today's 250 IQD Basket Deals",
    subtitle: 'Limit 1 per order • Unlocks when non-deal items reach 15,000 IQD',
    limitBadge: '1 per order',
    unlockedBanner: 'Unlocked! Pick 1 everyday staple for just 250 IQD',
    remainingText: (amt: string) => `Add ${amt} more to unlock for 250 IQD`,
    addCta: 'Add for 250 IQD',
    lockedCta: 'Reach 15,000 IQD',
    inBasket: 'In Basket (1/1)',
    replaceCta: 'Swap to This',
    remove: 'Remove',
    regularPrice: 'Regular',
  },
} as const;

export function Daily250DealsStrip({
  language,
  products,
  dailyDealEval,
  getQuantity,
  onAddDeal,
  onRemoveDeal,
  onOpenDetail,
}: Daily250DealsStripProps) {
  const c = COPY[language] ?? COPY.ku;

  const pinnedDeals = products
    .filter((p) => p.isActive && p.inStock !== false && p.isDaily250Deal === true)
    .slice(0, DAILY_250_MAX_ACTIVE_PRODUCTS);

  if (pinnedDeals.length === 0) return null;

  const { isUnlocked, remainingToUnlockIqd, progressPct, hasDealInCart } =
    dailyDealEval;

  return (
    <section
      data-testid="daily-250-deals-strip"
      aria-label={c.title}
      className="overflow-hidden rounded-2xl border border-amber-300/80 bg-gradient-to-br from-amber-50 via-white to-emerald-50/70 p-3.5 shadow-xs sm:p-4"
    >
      {/* Header + Progress Summary */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[11px] font-extrabold tracking-wide text-amber-800 uppercase">
            <Tag className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
            <span>{c.eyebrow}</span>
            <span className="text-slate-400">·</span>
            <span className="text-[#2E6F40]">{c.limitBadge}</span>
          </div>
          <h2 className="mt-0.5 font-display text-base font-extrabold text-slate-900 sm:text-lg">
            {c.title}
          </h2>
          <p className="text-xs text-slate-600">{c.subtitle}</p>
        </div>

        {/* Cart Threshold Progress Box */}
        <div className="w-full rounded-xl border border-amber-200/80 bg-white/90 px-3 py-2 sm:max-w-xs">
          <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
            <span className={isUnlocked ? 'text-[#2E6F40]' : 'text-amber-900'}>
              {isUnlocked
                ? c.unlockedBanner
                : c.remainingText(formatIqd(remainingToUnlockIqd, language))}
            </span>
            <span className="shrink-0 font-mono text-[11px] font-extrabold text-slate-700 tabular-nums">
              {progressPct}%
            </span>
          </div>
          <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-amber-100">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                isUnlocked ? 'bg-[#2E6F40]' : 'bg-[#F59E0B]'
              }`}
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <p className="mt-1 text-[10px] font-semibold text-slate-500 tabular-nums">
            {formatIqd(dailyDealEval.nonDealSubtotalIqd, language)} /{' '}
            {formatIqd(DAILY_250_MIN_NON_DEAL_IQD, language)}
          </p>
        </div>
      </div>

      {/* Horizontal 3-Card Strip */}
      <div className="mt-3.5 flex snap-x snap-mandatory gap-3 overflow-x-auto pb-1 no-scrollbar sm:grid sm:grid-cols-3 sm:overflow-visible">
        {pinnedDeals.map((product) => {
          const qty = getQuantity(product.id);
          const inCart = qty > 0;
          const displayName = getNameByLang(product, language);
          const dealPrice =
            product.ourPrice > 0 ? product.ourPrice : DAILY_250_DEAL_PRICE_IQD;
          const regularPrice = Math.max(product.marketPrice || 0, product.referencePrice || 0);

          return (
            <article
              key={product.id}
              data-testid={`daily-250-card-${product.id}`}
              className={`flex w-[78vw] max-w-[270px] shrink-0 snap-start flex-col justify-between rounded-2xl border bg-white p-3 transition-shadow sm:w-auto sm:max-w-none ${
                inCart
                  ? 'border-[#2E6F40] ring-2 ring-emerald-500/20'
                  : 'border-amber-200/90 hover:shadow-sm'
              }`}
            >
              <div className="flex items-start gap-3">
                <button
                  type="button"
                  onClick={() => onOpenDetail?.(product)}
                  className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-slate-100 bg-slate-50"
                >
                  <FastProductImage
                    src={product.imageUrl}
                    alt={displayName}
                    className="h-full w-full"
                    imgClassName="h-full w-full object-cover"
                  />
                </button>
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 text-xs font-extrabold leading-snug text-slate-900">
                    {displayName}
                  </p>
                  <p className="mt-0.5 text-[11px] font-medium text-slate-500">
                    {product.size}
                  </p>
                  <div className="mt-1.5 flex flex-wrap items-baseline gap-1.5">
                    <span className="font-display text-sm font-black text-[#2E6F40] tabular-nums">
                      {formatIqd(dealPrice, language)}
                    </span>
                    {regularPrice > dealPrice && (
                      <span className="text-[11px] font-semibold text-slate-400 line-through tabular-nums">
                        {formatIqd(regularPrice, language)}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Card Progress Bar (when locked) & CTA */}
              <div className="mt-3">
                {!isUnlocked && (
                  <div className="mb-2">
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-amber-100">
                      <div
                        className="h-full rounded-full bg-amber-500 transition-all duration-300"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                    <p className="mt-1 text-[10px] font-bold text-amber-800 tabular-nums">
                      {c.remainingText(formatIqd(remainingToUnlockIqd, language))}
                    </p>
                  </div>
                )}

                {inCart ? (
                  <div className="flex items-center gap-1.5">
                    <span className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1 rounded-xl bg-emerald-50 px-2.5 text-xs font-extrabold text-[#2E6F40]">
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{c.inBasket}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => onRemoveDeal(product.id)}
                      aria-label={c.remove}
                      className="inline-flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 active:scale-95"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={!isUnlocked}
                    data-testid={`daily-250-add-${product.id}`}
                    onClick={() => onAddDeal(product)}
                    className={`flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-extrabold transition-all ${
                      isUnlocked
                        ? 'bg-[#2E6F40] text-white shadow-xs hover:bg-[#166534] active:scale-[0.98]'
                        : 'cursor-not-allowed border border-amber-200 bg-amber-50/70 text-amber-800/80'
                    }`}
                  >
                    {isUnlocked ? (
                      <>
                        <HighlightBadgeSvg className="h-3.5 w-3.5" />
                        <span>{hasDealInCart ? c.replaceCta : c.addCta}</span>
                      </>
                    ) : (
                      <>
                        <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{c.lockedCta}</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
