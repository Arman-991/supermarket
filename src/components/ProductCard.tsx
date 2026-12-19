import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { Minus, Plus } from 'lucide-react';
import { formatIqd, getNameByLang } from '../i18n/format';
import type { TranslationDictionary } from '../i18n/translations';
import type { Category, Language, Product } from '../types/grocery';
import { useFlyToBasket } from '../context/FlyToBasketContext';
import { resolveProductFallbackPhotoUrl } from '../utils/productFallbackMedia';
import { hasProductOptions } from '../utils/productOptionsLogic';
import { getProductStockState } from '../utils/rewardEngine';
import { computeCardDiscount } from '../utils/storefrontCatalogLogic';
import { FastProductImage } from './FastProductImage';

interface ProductCardProps {
  product: Product;
  categories?: Category[];
  quantity: number;
  language: Language;
  t: TranslationDictionary;
  isFavorite?: boolean;
  orderedCount?: number;
  allowDealBadge?: boolean;
  layout?: 'masonry' | 'shelf';
  masonryIndex?: number;
  onToggleFavorite?: (productId: string) => void;
  onIncrement: (product: Product) => void;
  onDecrement?: (product: Product) => void;
  onRequestOptions?: (product: Product, sourceEl: HTMLElement) => void;
  onOpenDetail: (product: Product) => void;
}

const OTHER_SHOP_LABEL: Record<Language, string> = {
  ku: 'دووکانی تر:',
  ar: 'المتاجر الأخرى:',
  en: 'Other shop:',
};

function resolveMasonryAspectClass(index: number): string {
  const safe = Math.abs(index);
  if (safe % 3 === 0) return 'aspect-[4/5]';
  if (safe % 2 === 0) return 'aspect-square';
  return 'aspect-[5/6]';
}

/**
 * Big-Photo Editorial Masonry / Shelf ProductCard:
 * - Supports staggered asymmetric aspect ratios in masonry mode (`break-inside-avoid`)
 * - Overlaid emerald `#059669` circular `+` button morphing into `- [qty] +` when qty > 0
 * - Minimal bold text stack: Product Name, BIG BOLD RED PRICE, and "Other shop:" strikethrough comparison
 */
export function ProductCard({
  product,
  categories,
  quantity,
  language,
  t,
  allowDealBadge,
  layout,
  masonryIndex,
  onIncrement,
  onDecrement,
  onRequestOptions,
  onOpenDetail,
}: ProductCardProps) {
  const { triggerFly } = useFlyToBasket();
  const [popTick, setPopTick] = useState(0);
  const mediaBoxRef = useRef<HTMLDivElement | null>(null);
  const prevQtyRef = useRef(quantity);

  const isMasonry = layout === 'masonry' || typeof masonryIndex === 'number';
  const aspectClass = isMasonry
    ? resolveMasonryAspectClass(masonryIndex ?? 0)
    : 'aspect-square';

  const fallbackPhotoUrl = useMemo(
    () => resolveProductFallbackPhotoUrl(product, categories),
    [categories, product]
  );

  const flyImageUrl = useMemo(
    () => product.imageUrl?.trim() || fallbackPhotoUrl,
    [fallbackPhotoUrl, product.imageUrl]
  );

  useEffect(() => {
    if (quantity > prevQtyRef.current) {
      setPopTick((tick) => tick + 1);
    }
    prevQtyRef.current = quantity;
  }, [quantity]);

  const name = getNameByLang(product, language);
  const stockState = getProductStockState(product);
  const inStock = stockState.status !== 'out_of_stock';
  const discount = computeCardDiscount(product);
  const showDiscountBadge =
    inStock &&
    discount.showDiscount &&
    discount.discountPercent > 0 &&
    allowDealBadge !== false;
  const otherShopPrefix = OTHER_SHOP_LABEL[language] ?? OTHER_SHOP_LABEL.ku;

  const handleAddTap = (event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    const sourceEl = mediaBoxRef.current ?? event.currentTarget;
    if (onRequestOptions && hasProductOptions(product)) {
      onRequestOptions(product, sourceEl);
      return;
    }
    onIncrement(product);
    triggerFly(sourceEl, flyImageUrl);
  };

  const handleDecrementTap = (event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    if (onDecrement) {
      onDecrement(product);
    }
  };

  return (
    <article
      data-testid={`product-card-${product.id}`}
      data-card-layout={isMasonry ? 'masonry' : 'shelf'}
      className={`group flex flex-col overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-[0_2px_10px_rgba(15,23,42,0.05)] transition-all hover:shadow-md ${
        isMasonry ? 'mb-3 break-inside-avoid' : 'h-full'
      } ${!inStock ? 'opacity-75' : ''}`}
    >
      {/* Giant Photo Container (staggered aspect ratios in masonry mode) */}
      <div
        ref={mediaBoxRef}
        className={`relative ${aspectClass} w-full shrink-0 overflow-hidden rounded-2xl bg-slate-50`}
      >
        <button
          type="button"
          onClick={() => onOpenDetail(product)}
          aria-label={`${t.product.viewDetails}: ${name}`}
          className="absolute inset-0 block p-2 text-start focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#059669]"
        >
          <FastProductImage
            src={product.imageUrl}
            fallbackSrc={fallbackPhotoUrl}
            alt={name}
            className="relative h-full w-full overflow-hidden rounded-xl"
            imgClassName={`absolute inset-0 h-full w-full object-contain object-center transition-transform duration-300 group-hover:scale-[1.05] ${
              !inStock ? 'grayscale-[55%]' : ''
            }`}
          />
        </button>

        {/* Top-Start Out-of-Stock OR Red -X% Discount Badge OR Paid Featured Emerald Pill */}
        {(() => {
          const isPaidFeatured = Boolean(
            product.isSponsored ||
              (typeof product.displayPriority === 'number' &&
                product.displayPriority > 0)
          );
          const featuredLabel =
            product.sponsorBadgeText?.trim() ||
            (language === 'ku'
              ? 'Featured • پێشنیارکراو'
              : language === 'ar'
                ? 'Featured • مميز'
                : 'Featured');
          return (
            <>
              {!inStock ? (
                <span
                  data-testid={`product-oos-${product.id}`}
                  className="pointer-events-none absolute start-2 top-2 z-10 rounded-full bg-slate-900/90 px-2.5 py-0.5 text-[10px] font-bold text-white"
                >
                  {t.product.outOfStock}
                </span>
              ) : isPaidFeatured ? (
                <span
                  data-testid={`product-sponsored-badge-${product.id}`}
                  className="pointer-events-none absolute start-1/2 top-2 z-10 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#059669] px-2.5 py-0.5 text-[10px] font-extrabold text-white shadow-sm ring-1 ring-white/80 rtl:translate-x-1/2"
                >
                  {featuredLabel}
                </span>
              ) : showDiscountBadge ? (
                <span
                  data-testid={`product-deal-badge-${product.id}`}
                  className="pointer-events-none absolute start-2 top-2 z-10 rounded-full bg-red-600 px-2 py-0.5 text-[11px] font-extrabold text-white shadow-xs tabular-nums"
                >
                  -{discount.discountPercent}%
                </span>
              ) : null}

              {isPaidFeatured && inStock && showDiscountBadge && (
                <span
                  data-testid={`product-deal-badge-${product.id}`}
                  className="pointer-events-none absolute bottom-2.5 start-2.5 z-10 rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-extrabold text-white shadow-xs tabular-nums"
                >
                  -{discount.discountPercent}%
                </span>
              )}

              {product.vipWholesaleBundle && !isPaidFeatured && (
                <span
                  data-testid={`product-vip-badge-${product.id}`}
                  className="pointer-events-none absolute end-2 top-2 z-10 rounded-full border border-amber-300/60 bg-[#064E3B] px-2 py-0.5 text-[9px] font-black tracking-wide text-amber-300 shadow-xs uppercase"
                >
                  VIP
                </span>
              )}
            </>
          );
        })()}

        {/* Bottom-End Circular Emerald "+" or Compact "- qty +" Stepper */}
        {inStock && (
          <div className="absolute bottom-2.5 end-2.5 z-10">
            {quantity > 0 && onDecrement && !hasProductOptions(product) ? (
              <div
                key={popTick}
                data-testid={`product-stepper-${product.id}`}
                className="flex h-10 items-center gap-0.5 rounded-full bg-[#059669] px-1 text-white shadow-lg shadow-emerald-900/25 ring-2 ring-white"
              >
                <button
                  type="button"
                  onClick={handleDecrementTap}
                  aria-label={`${t.product.decreaseQty}: ${name}`}
                  className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-emerald-700 active:scale-90"
                >
                  <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <span
                  data-testid={`product-qty-badge-${product.id}`}
                  className="min-w-[18px] text-center text-xs font-extrabold tabular-nums"
                >
                  {quantity}
                </span>
                <button
                  type="button"
                  data-testid={`product-add-${product.id}`}
                  onClick={handleAddTap}
                  aria-label={`${t.product.increaseQty}: ${name}`}
                  className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-emerald-700 active:scale-90"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                data-testid={`product-add-${product.id}`}
                onClick={handleAddTap}
                aria-label={`${t.product.add}: ${name}`}
                className="relative flex h-10 w-10 items-center justify-center rounded-full bg-[#059669] text-white shadow-lg shadow-emerald-900/25 ring-2 ring-white transition-transform duration-100 hover:bg-emerald-700 active:scale-90"
              >
                <Plus className="h-5 w-5 stroke-[2.6]" aria-hidden="true" />
                {quantity > 0 && (
                  <span
                    data-testid={`product-qty-badge-${product.id}`}
                    className="absolute -end-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-amber-400 px-1 text-[9px] font-extrabold text-slate-950 ring-2 ring-white tabular-nums"
                  >
                    {quantity}
                  </span>
                )}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Minimal Bold Text Stack: Product Name + BIG BOLD RED PRICE + Other Shop Price */}
      <button
        type="button"
        onClick={() => onOpenDetail(product)}
        className="flex flex-1 flex-col justify-between gap-1 px-2.5 pt-2 pb-3 text-start focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#059669]"
      >
        <h3 className="line-clamp-2 font-display text-sm font-bold leading-snug text-slate-900 sm:text-[15px]">
          {name}
        </h3>

        <div className="mt-1 flex flex-col gap-1">
          <span
            data-testid={`product-price-${product.id}`}
            className="font-display text-lg font-black leading-tight tracking-tight text-red-600 tabular-nums sm:text-xl"
          >
            {formatIqd(product.ourPrice, language)}
          </span>

          {discount.showDiscount && discount.referencePrice && (
            <span
              data-testid={`product-verified-ref-${product.id}`}
              className="flex flex-wrap items-baseline gap-1 text-[11px] font-medium leading-tight text-slate-500 sm:text-xs"
            >
              <span>{otherShopPrefix}</span>
              <span className="text-slate-400 line-through tabular-nums">
                {formatIqd(discount.referencePrice, language)}
              </span>
            </span>
          )}
        </div>
      </button>
    </article>
  );
}
