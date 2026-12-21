import { useMemo, useState } from 'react';
import { computeFamilyBasketComparison } from '../data/basketComparison';
import { SUPPERMART_STRINGS } from '../data/strings';
import { formatIqd } from '../i18n/format';
import type { Language, Product } from '../types/grocery';
import { BazaarScaleIcon } from './icons/MarketIcons';

export interface HomePriceProofCardProps {
  liveProducts?: Product[];
  language: Language;
  onOrderNow: () => void;
}

const EXPAND_COPY: Record<
  Language,
  {
    basketTitle: string;
    seeItems: string;
    hideItems: string;
    orderNow: string;
    savedSuffix: string;
  }
> = {
  ku: {
    basketTitle: 'سەبەتەی ئاسایی خێزان',
    seeItems: 'بینینی کاڵاکان',
    hideItems: 'شاردنەوەی کاڵاکان',
    orderNow: 'داواکردن ئێستا',
    savedSuffix: 'پاشەکەوت',
  },
  ar: {
    basketTitle: 'سلة العائلة اليومية',
    seeItems: 'عرض المنتجات',
    hideItems: 'إخفاء المنتجات',
    orderNow: 'اطلب الآن',
    savedSuffix: 'توفير',
  },
  en: {
    basketTitle: 'Usual Family Basket',
    seeItems: 'See items',
    hideItems: 'Hide items',
    orderNow: 'Order now',
    savedSuffix: 'saved',
  },
};

/**
 * Memorable First-Screen Element: Live Bazaar vs. Suppermart Basket Comparison Card.
 * - Reads all line items & totals strictly from `src/data/basketComparison.ts` merged with live Firestore products.
 * - Crossed-out Bazaar total in muted ink vs. Suppermart total in bold Pomegranate #B3203F.
 * - Exact IQD saved in crisp Wheat #E9C46A tag.
 * - Expandable disclosure revealing individual household items with honest prices.
 * - One single high-contrast primary button directly beneath ("داواکردن ئێستا" / "Order now").
 */
export function HomePriceProofCard({
  liveProducts = [],
  language,
  onOrderNow,
}: HomePriceProofCardProps) {
  const [expanded, setExpanded] = useState(false);

  const strings = SUPPERMART_STRINGS[language] ?? SUPPERMART_STRINGS.ku;
  const labels = EXPAND_COPY[language] ?? EXPAND_COPY.ku;

  const comparison = useMemo(
    () => computeFamilyBasketComparison(liveProducts),
    [liveProducts]
  );

  const visibleLines = comparison.lines.slice(0, 6);

  return (
    <div data-testid="home-price-proof-block" className="w-full">
      <section
        aria-label={labels.basketTitle}
        data-testid="home-bazaar-comparison-card"
        className="overflow-hidden rounded-2xl border border-[#1C1C1C]/10 bg-white p-4 shadow-[0_6px_22px_rgba(28,28,28,0.06)] sm:p-5"
      >
        {/* Header: Basket Title + Wheat #E9C46A Savings Tag */}
        <div>
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#FBF9F4] text-[#2E6F40] ring-1 ring-[#1C1C1C]/8">
                <BazaarScaleIcon className="h-[18px] w-[18px]" />
              </span>
              <h2 className="font-display text-sm font-extrabold leading-tight text-[#1C1C1C] sm:text-base">
                {labels.basketTitle}
              </h2>
            </div>

            <span
              data-testid="home-comparison-savings-tag"
              className="shrink-0 whitespace-nowrap rounded-full bg-[#E9C46A] px-2 py-1 font-display text-[11px] font-black leading-none text-[#1C1C1C] tabular-nums sm:px-2.5 sm:text-xs"
            >
              {formatIqd(comparison.totalSavingsIqd, language)} {labels.savedSuffix}
            </span>
          </div>
          <p className="mt-1.5 text-xs font-medium leading-relaxed text-[#5A5A5A]">
            {strings.basketComparison.subtitle}
          </p>
        </div>

        {/* Core Price Proof Split: Crossed-out Bazaar vs Bold Pomegranate #B3203F Suppermart */}
        <div className="mt-3.5 grid grid-cols-2 items-end gap-3 rounded-xl border border-[#1C1C1C]/8 bg-[#FBF9F4] px-3.5 py-3">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-[#5A5A5A]">
              {strings.basketComparison.bazaarTotalLabel}
            </p>
            <p
              data-testid="home-comparison-bazaar-total"
              className="mt-1 whitespace-nowrap font-display text-[15px] font-bold text-[#6E6E6E] line-through decoration-[#6E6E6E]/80 decoration-2 tabular-nums sm:text-lg"
            >
              {formatIqd(comparison.bazaarTotalIqd, language)}
            </p>
          </div>

          <div className="min-w-0 text-end">
            <p className="text-[11px] font-bold text-[#2E6F40]">
              {strings.basketComparison.suppermartTotalLabel}
            </p>
            <p
              data-testid="home-comparison-suppermart-total"
              className="mt-0.5 whitespace-nowrap font-display text-xl font-black leading-none tracking-tight text-[#B3203F] tabular-nums sm:text-[26px]"
            >
              {formatIqd(comparison.suppermartTotalIqd, language)}
            </p>
          </div>
        </div>

        {/* Expandable Disclosure Trigger ("بینینی کاڵاکان" / "See items") */}
        <button
          type="button"
          data-testid="home-comparison-toggle-items"
          aria-expanded={expanded}
          aria-controls="home-comparison-items-list"
          onClick={() => setExpanded((prev) => !prev)}
          className="mt-2.5 flex min-h-[44px] w-full cursor-pointer items-center justify-between rounded-xl px-2 text-xs font-bold text-[#1C1C1C] transition-colors hover:bg-[#FBF9F4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2E6F40]"
        >
          <span>
            {expanded ? labels.hideItems : labels.seeItems} ({visibleLines.length})
          </span>
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            className={`h-4 w-4 shrink-0 text-[#2E6F40] transition-transform duration-200 motion-reduce:transition-none ${
              expanded ? 'rotate-180' : ''
            }`}
          >
            <path d="m6 9 6 6 6-6" />
          </svg>
        </button>

        {/* Honest Individual Line Items */}
        {expanded && (
          <div
            id="home-comparison-items-list"
            data-testid="home-comparison-items-list"
            className="mt-1 border-t border-[#1C1C1C]/8 pt-2.5"
          >
            <div className="mb-1.5 flex items-center justify-between text-[11px] font-bold text-[#5A5A5A]">
              <span>{labels.basketTitle}</span>
              <span className="flex items-center gap-3">
                <span>{strings.basketComparison.bazaarColumn}</span>
                <span className="text-[#B3203F]">
                  {strings.basketComparison.suppermartColumn}
                </span>
              </span>
            </div>

            <ul className="divide-y divide-[#1C1C1C]/6">
              {visibleLines.map((line) => {
                const itemName =
                  language === 'ku'
                    ? line.nameKu
                    : language === 'ar'
                      ? line.nameAr
                      : line.nameEn;
                const itemUnit =
                  language === 'ku'
                    ? line.unitKu
                    : language === 'ar'
                      ? line.unitAr
                      : line.unitEn;

                return (
                  <li
                    key={line.productId}
                    data-testid={`comparison-line-${line.productId}`}
                    className="flex items-center justify-between gap-2 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-bold text-[#1C1C1C]">{itemName}</span>
                      <span className="ms-1.5 text-[11px] text-[#5A5A5A]">
                        ({itemUnit})
                      </span>
                    </div>

                    <div className="flex shrink-0 items-baseline gap-2.5 tabular-nums">
                      <span className="text-[11px] font-medium text-[#6E6E6E] line-through">
                        {formatIqd(line.bazaarPriceIqd, language)}
                      </span>
                      <span className="font-display text-xs font-black text-[#B3203F]">
                        {formatIqd(line.suppermartPriceIqd, language)}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>

            {comparison.todoVerifyCount > 0 && (
              <p className="mt-2.5 rounded-lg bg-[#FBF9F4] px-2.5 py-2 text-[11px] leading-relaxed text-[#5A5A5A]">
                {strings.basketComparison.todoFootnote}
              </p>
            )}
          </div>
        )}
      </section>

      {/* Single Primary High-Contrast Button Directly Beneath (>= 4.5:1 contrast, min-h-48px) */}
      <button
        type="button"
        data-testid="home-primary-order-cta"
        onClick={onOrderNow}
        className="mt-3 flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#2E6F40] px-5 font-display text-[15px] font-extrabold text-white shadow-[0_6px_18px_rgba(46,111,64,0.24)] transition-all duration-150 hover:bg-[#245A33] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2E6F40] motion-reduce:transition-none"
      >
        <span>{labels.orderNow}</span>
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className="h-4 w-4 shrink-0 rtl:rotate-180"
        >
          <path d="M5 12h14" />
          <path d="m12 5 7 7-7 7" />
        </svg>
      </button>
    </div>
  );
}
