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
  onToggleFavorite?: (productId: string) => void;
  onIncrement: (product: Product) => void;
  onDecrement?: (product: Product) => void;
  onRequestOptions?: (product: Product, sourceEl: HTMLElement) => void;
  onOpenDetail: (product: Product) => void;
}

/**
 * Big-Photo, Low-Detail Grocery ProductCard:
 * - Clean white rounded-2xl card with generous 1:1 photo stage on #F8FAFC
 * - Single red `-X%` badge top-start ONLY when referencePrice > ourPrice (or marketPrice > ourPrice)
 * - Overlaid emerald circular `+` button bottom-end expanding to compact `- 1 +` pill when qty > 0
 * - Minimal text area: 2-line title + bold IQD price + inline muted strikethrough old price
 */
export function ProductCard({
  product,
  categories,
  quantity,
  language,
  t,
  allowDealBadge,
  onIncrement,
  onDecrement,
  onRequestOptions,
  onOpenDetail,
}: ProductCardProps) {
  const { triggerFly } = useFlyToBasket();
  const [popTick, setPopTick] = useState(0);
  const mediaBoxRef = useRef<HTMLDivElement | null>(null);
  const prevQtyRef = useRef(quantity);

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
      className={`group flex h-full flex-col overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-shadow hover:shadow-sm ${
        !inStock ? 'opacity-75' : ''
      }`}
    >
      {/* Large 1:1 Photo Stage (strictly locked to aspect-square) */}
      <div
        ref={mediaBoxRef}
        className="relative aspect-square w-full shrink-0 overflow-hidden bg-[#F8FAFC]"
      >
        <button
          type="button"
          onClick={() => onOpenDetail(product)}
          aria-label={`${t.product.viewDetails}: ${name}`}
          className="absolute inset-0 block p-2.5 text-start focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#059669]"
        >
          <FastProductImage
            src={product.imageUrl}
            fallbackSrc={fallbackPhotoUrl}
            alt={name}
            className="relative h-full w-full overflow-hidden rounded-xl"
            imgClassName={`absolute inset-0 h-full w-full object-contain object-center transition-transform duration-300 group-hover:scale-[1.04] ${
              !inStock ? 'grayscale-[55%]' : ''
            }`}
          />
        </button>

        {/* Top-Start Out-of-Stock OR Red -X% Discount Badge */}
        {!inStock ? (
          <span
            data-testid={`product-oos-${product.id}`}
            className="pointer-events-none absolute start-2 top-2 z-10 rounded-md bg-slate-800/90 px-2 py-0.5 text-[10px] font-bold text-white"
          >
            {t.product.outOfStock}
          </span>
        ) : showDiscountBadge ? (
          <span
            data-testid={`product-deal-badge-${product.id}`}
            className="pointer-events-none absolute start-2 top-2 z-10 rounded-md bg-[#EF4444] px-2 py-0.5 text-[11px] font-bold text-white shadow-xs tabular-nums"
          >
            -{discount.discountPercent}%
          </span>
        ) : null}

        {/* Bottom-End Circular Emerald "+" or Compact "- 1 +" Pill */}
        {inStock && (
          <div className="absolute bottom-2 end-2 z-10">
            {quantity > 0 && onDecrement && !hasProductOptions(product) ? (
              <div
                key={popTick}
                data-testid={`product-stepper-${product.id}`}
                className="flex h-8 items-center gap-0.5 rounded-full bg-[#059669] px-1 text-white shadow-md"
              >
                <button
                  type="button"
                  onClick={handleDecrementTap}
                  aria-label={`${t.product.decreaseQty}: ${name}`}
                  className="flex h-6 w-6 items-center justify-center rounded-full hover:bg-emerald-700 active:scale-90"
                >
                  <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <span
                  data-testid={`product-qty-badge-${product.id}`}
                  className="min-w-[16px] text-center text-xs font-extrabold tabular-nums"
                >
                  {quantity}
                </span>
                <button
                  type="button"
                  data-testid={`product-add-${product.id}`}
                  onClick={handleAddTap}
                  aria-label={`${t.product.increaseQty}: ${name}`}
                  className="flex h-6 w-6 items-center justify-center rounded-full hover:bg-emerald-700 active:scale-90"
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
                className="relative flex h-8 w-8 items-center justify-center rounded-full bg-[#059669] text-white shadow-md transition-transform duration-100 hover:bg-emerald-700 active:scale-90"
              >
                <Plus className="h-4 w-4 stroke-[2.6]" aria-hidden="true" />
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

      {/* Minimal Low-Detail Text Area: 2-line title + bold IQD price + inline strikethrough */}
      <button
        type="button"
        onClick={() => onOpenDetail(product)}
        className="flex flex-1 flex-col p-2.5 pt-2 text-start focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#059669]"
      >
        <h3 className="min-h-[2.25rem] line-clamp-2 text-xs font-medium leading-snug text-slate-800 sm:text-[13px]">
          {name}
        </h3>

        <div className="mt-1.5 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
          <span className="text-sm font-bold text-slate-900 tabular-nums">
            {formatIqd(product.ourPrice, language)}
          </span>
          {discount.showDiscount && discount.referencePrice && (
            <span
              data-testid={`product-verified-ref-${product.id}`}
              className="text-[11px] font-medium text-slate-400 line-through tabular-nums"
            >
              {formatIqd(discount.referencePrice, language)}
            </span>
          )}
        </div>
      </button>
    </article>
  );
}
