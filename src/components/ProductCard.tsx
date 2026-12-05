import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { Heart, Plus } from 'lucide-react';
import { formatIqd, getNameByLang } from '../i18n/format';
import type { TranslationDictionary } from '../i18n/translations';
import type { Category, Language, Product } from '../types/grocery';
import {
  isProductInStock,
  matchesProductSectionFlag,
} from '../utils/adminLogic';
import { useFlyToBasket } from '../context/FlyToBasketContext';
import { formatOrderedBadgeText } from '../utils/forYouLogic';
import { resolveProductFallbackPhotoUrl } from '../utils/productFallbackMedia';
import {
  getProductMetaTag,
  hasProductOptions,
} from '../utils/productOptionsLogic';
import { ProductMediaImage } from './ProductMediaImage';

interface ProductCardProps {
  product: Product;
  categories?: Category[];
  quantity: number;
  language: Language;
  t: TranslationDictionary;
  isFavorite?: boolean;
  orderedCount?: number;
  onToggleFavorite?: (productId: string) => void;
  onIncrement: (product: Product) => void;
  onDecrement?: (product: Product) => void;
  onRequestOptions?: (product: Product, sourceEl: HTMLElement) => void;
  onOpenDetail: (product: Product) => void;
}

export function ProductCard({
  product,
  categories,
  quantity,
  language,
  t,
  isFavorite = false,
  orderedCount = 0,
  onToggleFavorite,
  onIncrement,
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
  const hasDiscount = product.marketPrice > product.ourPrice;
  const inStock = isProductInStock(product);
  const isDeal = matchesProductSectionFlag(product, 'deals');
  const metaTag = getProductMetaTag(product);

  const handleAddTap = (event: MouseEvent<HTMLButtonElement>) => {
    const sourceEl = mediaBoxRef.current ?? event.currentTarget;
    if (onRequestOptions && hasProductOptions(product)) {
      onRequestOptions(product, sourceEl);
      return;
    }
    onIncrement(product);
    triggerFly(sourceEl, flyImageUrl);
  };

  return (
    <article
      data-testid={`product-card-${product.id}`}
      className={`flex flex-col justify-between overflow-hidden rounded-2xl border border-gray-200/80 bg-white shadow-2xs transition-colors hover:border-gray-300 ${
        !inStock ? 'opacity-80' : ''
      }`}
    >
      {/* Cohesive interactive top area (sibling buttons prevent invalid nested-button DOM) */}
      <div className="flex flex-1 flex-col">
        <div
          ref={mediaBoxRef}
          className="relative aspect-[4/3] w-full overflow-hidden bg-gray-50"
        >
          <button
            type="button"
            onClick={() => onOpenDetail(product)}
            aria-label={`${t.product.viewDetails}: ${name}`}
            className="group block h-full w-full text-start focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-green-600"
          >
            <ProductMediaImage
              product={product}
              categories={categories}
              alt={name}
              className="relative h-full w-full overflow-hidden bg-gray-50"
              imgClassName={`h-full w-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.03] ${
                !inStock ? 'grayscale-[45%]' : ''
              }`}
            />
          </button>

          {!inStock ? (
            <span className="pointer-events-none absolute start-2 top-2 z-10 rounded-md bg-red-700 px-1.5 py-0.5 text-[10px] font-bold text-white">
              {t.product.outOfStock}
            </span>
          ) : (
            isDeal && (
              <span className="pointer-events-none absolute start-2 top-2 z-10 rounded-md bg-green-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                {t.storefront.sections.deals}
              </span>
            )
          )}

          {/* Top-corner cart quantity badge (opposite corner from Deals tag) */}
          {quantity > 0 && (
            <span
              key={popTick}
              data-testid={`product-qty-badge-${product.id}`}
              aria-label={`${quantity}`}
              className={`pointer-events-none absolute end-2 top-2 z-10 flex h-7 min-w-[28px] items-center justify-center rounded-full border-2 border-white bg-green-600 px-1.5 text-xs font-extrabold text-white shadow-md tabular-nums ${
                popTick > 0 ? 'animate-corner-badge-pop' : ''
              }`}
            >
              {quantity}
            </span>
          )}

          {/* Bottom-end Favorite Heart Toggle */}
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
              className={`absolute end-2 bottom-2 z-10 flex h-8 w-8 items-center justify-center rounded-full shadow-sm backdrop-blur-xs transition-all duration-150 active:scale-90 ${
                isFavorite
                  ? 'bg-rose-500 text-white shadow-rose-500/25'
                  : 'bg-white/90 text-gray-500 hover:bg-white hover:text-rose-500'
              }`}
            >
              <Heart
                className={`h-4 w-4 ${isFavorite ? 'fill-current' : ''}`}
                aria-hidden="true"
              />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => onOpenDetail(product)}
          className="flex flex-1 flex-col px-2.5 pt-2.5 pb-1.5 text-start focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-green-600"
        >
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={
                product.departmentId === 'home'
                  ? 'inline-flex items-center rounded-md bg-gray-100 px-1.5 py-0.5 text-[10px] font-semibold text-gray-700'
                  : 'text-[11px] font-medium text-gray-500'
              }
            >
              {product.size}
            </span>
            {orderedCount > 0 && (
              <span
                data-testid={`product-ordered-badge-${product.id}`}
                className="inline-flex items-center rounded-md bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 ring-1 ring-inset ring-amber-200/80"
              >
                {formatOrderedBadgeText(orderedCount, {
                  orderedBefore: t.product.orderedBefore,
                  orderedTimes: t.product.orderedTimes,
                })}
              </span>
            )}
          </div>

          <h3 className="mt-0.5 line-clamp-2 font-display text-[13px] font-bold leading-snug text-[#141A15]">
            {name}
          </h3>

          {metaTag && (
            <p
              dir="auto"
              className="mt-0.5 w-full truncate text-start text-[11px] font-medium text-emerald-700/90"
            >
              {metaTag}
            </p>
          )}

          <div className="mt-auto pt-2">
            <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
              <span className="font-display text-sm font-extrabold text-[#141A15] tabular-nums">
                {formatIqd(product.ourPrice, language)}
              </span>
              {hasDiscount && (
                <span className="text-[11px] font-medium text-gray-400 line-through tabular-nums">
                  {formatIqd(product.marketPrice, language)}
                </span>
              )}
            </div>
          </div>
        </button>
      </div>

      {/* Permanent solid green "+ Add" button on every in-stock card */}
      <div className="p-2.5 pt-1.5">
        {!inStock ? (
          <button
            type="button"
            disabled
            className="flex min-h-[42px] w-full cursor-not-allowed items-center justify-center rounded-xl border border-gray-200 bg-gray-100 px-2 text-xs font-semibold text-gray-500"
          >
            {t.product.outOfStock}
          </button>
        ) : (
          <button
            type="button"
            data-testid={`product-add-${product.id}`}
            onClick={handleAddTap}
            aria-label={`${t.product.add}: ${name}`}
            className="flex min-h-[42px] w-full items-center justify-center gap-1 rounded-xl bg-green-600 px-3 text-xs font-bold text-white transition-transform duration-100 hover:bg-green-700 active:scale-95"
          >
            <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{t.product.add}</span>
          </button>
        )}
      </div>
    </article>
  );
}
