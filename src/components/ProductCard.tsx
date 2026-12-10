import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { Heart, Minus, Plus, Sparkles } from 'lucide-react';
import { formatIqd, getNameByLang } from '../i18n/format';
import type { TranslationDictionary } from '../i18n/translations';
import type { Category, Language, Product } from '../types/grocery';
import { matchesProductSectionFlag } from '../utils/adminLogic';
import { useFlyToBasket } from '../context/FlyToBasketContext';
import { formatOrderedBadgeText } from '../utils/forYouLogic';
import { resolveProductFallbackPhotoUrl } from '../utils/productFallbackMedia';
import {
  getProductMetaTag,
  hasProductOptions,
} from '../utils/productOptionsLogic';
import {
  computeUnitPriceLabel,
  getProductStockState,
  getVerifiedDiscountDisplay,
} from '../utils/rewardEngine';
import { ProductMediaImage } from './ProductMediaImage';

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

const LOW_STOCK_COPY = {
  ku: (n: number) => `تەنها ${n} دانە ماوە`,
  ar: (n: number) => `بقي ${n} فقط`,
  en: (n: number) => `Only ${n} left`,
} as const;

const CASH_BANK_BOOST_COPY = {
  ku: (amt: string) => `+${amt} بانکی کاش`,
  ar: (amt: string) => `+${amt} كاش بنك`,
  en: (amt: string) => `+${amt} Cash Bank`,
} as const;

export function ProductCard({
  product,
  categories,
  quantity,
  language,
  t,
  isFavorite = false,
  orderedCount = 0,
  allowDealBadge,
  onToggleFavorite,
  onIncrement,
  onDecrement,
  onRequestOptions,
  onOpenDetail,
}: ProductCardProps) {
  const { triggerFly } = useFlyToBasket();
  const [popTick, setPopTick] = useState(0);
  const mediaBoxRef = useRef<HTMLDivElement | null>(null);
  const prevQtyRef = useRef(quantity);

  const flyImageUrl = useMemo(
    () =>
      product.imageUrl?.trim() ||
      resolveProductFallbackPhotoUrl(product, categories),
    [categories, product]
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
  const verifiedDiscount = getVerifiedDiscountDisplay(product);
  const unitPriceLabel = computeUnitPriceLabel(product, language);
  const isDealCandidate = matchesProductSectionFlag(product, 'deals');
  const showDealBadge =
    inStock && (allowDealBadge !== undefined ? allowDealBadge : isDealCandidate);
  const metaTag = getProductMetaTag(product);
  const cashbackBoost =
    typeof product.cashbackBoostIqd === 'number' && product.cashbackBoostIqd > 0
      ? Math.round(product.cashbackBoostIqd)
      : 0;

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
      className={`group flex flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-2xs transition-all hover:border-slate-300 hover:shadow-sm ${
        !inStock ? 'opacity-75' : ''
      }`}
    >
      {/* 1:1 Studio Photo Stage on #F8FAFC */}
      <div
        ref={mediaBoxRef}
        className="relative aspect-square w-full overflow-hidden bg-[#F8FAFC]"
      >
        <button
          type="button"
          onClick={() => onOpenDetail(product)}
          aria-label={`${t.product.viewDetails}: ${name}`}
          className="block h-full w-full p-2.5 text-start focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-emerald-600"
        >
          <ProductMediaImage
            product={product}
            categories={categories}
            alt={name}
            className="relative h-full w-full overflow-hidden rounded-xl bg-[#F8FAFC]"
            imgClassName={`h-full w-full object-contain object-center transition-transform duration-300 group-hover:scale-[1.04] ${
              !inStock ? 'grayscale-[55%]' : ''
            }`}
          />
        </button>

        {/* Top-Start Status / Capped Deal / Low-Stock Badge (max 1 badge per corner) */}
        {!inStock ? (
          <span
            data-testid={`product-oos-${product.id}`}
            className="pointer-events-none absolute start-2 top-2 z-10 rounded-lg bg-slate-800/90 px-2 py-0.5 text-[10px] font-bold text-white"
          >
            {t.product.outOfStock}
          </span>
        ) : stockState.status === 'low_stock' && stockState.remainingCount !== null ? (
          <span
            data-testid={`product-low-stock-${product.id}`}
            className="pointer-events-none absolute start-2 top-2 z-10 rounded-lg bg-amber-500 px-2 py-0.5 text-[10px] font-extrabold text-white shadow-2xs"
          >
            {LOW_STOCK_COPY[language](stockState.remainingCount)}
          </span>
        ) : showDealBadge ? (
          <span
            data-testid={`product-deal-badge-${product.id}`}
            className="pointer-events-none absolute start-2 top-2 z-10 rounded-lg bg-[#EF4454] px-2 py-0.5 text-[10px] font-extrabold text-white shadow-2xs"
          >
            {verifiedDiscount.showStrikethrough && verifiedDiscount.discountPercent > 0
              ? `-${verifiedDiscount.discountPercent}%`
              : t.storefront.sections.deals}
          </span>
        ) : null}

        {/* Top-End Favorite Heart Toggle */}
        {onToggleFavorite && (
          <button
            type="button"
            data-testid={`product-fav-${product.id}`}
            aria-pressed={isFavorite}
            aria-label={
              isFavorite ? t.product.removeFavorite : t.product.addFavorite
            }
            onClick={(event) => {
              event.stopPropagation();
              onToggleFavorite(product.id);
            }}
            className={`absolute end-2 top-2 z-10 flex h-8 w-8 items-center justify-center rounded-full shadow-xs backdrop-blur-xs transition-all duration-150 active:scale-90 ${
              isFavorite
                ? 'bg-rose-500 text-white shadow-rose-500/25'
                : 'bg-white/90 text-slate-400 hover:bg-white hover:text-rose-500'
            }`}
          >
            <Heart
              className={`h-3.5 w-3.5 ${isFavorite ? 'fill-current' : ''}`}
              aria-hidden="true"
            />
          </button>
        )}

        {/* Bottom-End Floating Emerald "+" or "- 1 +" Pill Stepper */}
        {inStock && (
          <div className="absolute bottom-2 end-2 z-10">
            {quantity > 0 && onDecrement && !hasProductOptions(product) ? (
              <div
                key={popTick}
                data-testid={`product-stepper-${product.id}`}
                className="flex h-9 items-center gap-1 rounded-full border border-emerald-700/15 bg-emerald-600 px-1 text-white shadow-md"
              >
                <button
                  type="button"
                  onClick={handleDecrementTap}
                  aria-label={`${t.product.decreaseQty}: ${name}`}
                  className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-emerald-700 active:scale-90"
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
                  className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-emerald-700 active:scale-90"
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
                className="relative flex h-9 w-9 items-center justify-center rounded-full bg-emerald-600 text-white shadow-md transition-transform duration-100 hover:bg-emerald-700 active:scale-90"
              >
                <Plus className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
                {quantity > 0 && (
                  <span
                    data-testid={`product-qty-badge-${product.id}`}
                    className="absolute -end-1 -top-1 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-amber-400 px-1 text-[10px] font-extrabold text-slate-950 ring-2 ring-white tabular-nums"
                  >
                    {quantity}
                  </span>
                )}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Product Typography, Unit Price, Cash Bank Boost & Honest IQD Price */}
      <button
        type="button"
        onClick={() => onOpenDetail(product)}
        className="flex flex-1 flex-col p-3 text-start focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-emerald-600"
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-semibold text-slate-500">
            <bdi dir="ltr">{product.size}</bdi>
          </span>
          {unitPriceLabel && (
            <span className="text-[10px] font-medium text-slate-400 tabular-nums">
              · {unitPriceLabel}
            </span>
          )}
        </div>

        <h3 className="mt-1 line-clamp-2 font-display text-[13px] font-bold leading-snug text-slate-900">
          {name}
        </h3>

        {metaTag && (
          <p
            dir="auto"
            className="mt-0.5 w-full truncate text-start text-[11px] font-medium text-emerald-700"
          >
            {metaTag}
          </p>
        )}

        <div className="mt-auto space-y-1 pt-2">
          {cashbackBoost > 0 && inStock && (
            <span
              data-testid={`product-cashback-boost-${product.id}`}
              className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-1.5 py-0.5 text-[10px] font-extrabold text-emerald-700 tabular-nums"
            >
              <Sparkles className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
              <span>{CASH_BANK_BOOST_COPY[language](formatIqd(cashbackBoost, language))}</span>
            </span>
          )}

          {orderedCount > 0 && !cashbackBoost && (
            <span
              data-testid={`product-ordered-badge-${product.id}`}
              className="inline-flex items-center rounded-md bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-800"
            >
              {formatOrderedBadgeText(orderedCount, {
                orderedBefore: t.product.orderedBefore,
                orderedTimes: t.product.orderedTimes,
              })}
            </span>
          )}

          <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
            <span className="font-display text-[15px] font-extrabold text-slate-950 tabular-nums">
              {formatIqd(product.ourPrice, language)}
            </span>
            {verifiedDiscount.showStrikethrough && verifiedDiscount.referencePrice && (
              <span
                data-testid={`product-verified-ref-${product.id}`}
                className="text-[11px] font-medium text-slate-400 line-through tabular-nums"
              >
                {formatIqd(verifiedDiscount.referencePrice, language)}
              </span>
            )}
          </div>
        </div>
      </button>
    </article>
  );
}
