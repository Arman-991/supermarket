import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { Minus, Plus } from 'lucide-react';
import { formatIqd, getNameByLang } from '../i18n/format';
import type { TranslationDictionary } from '../i18n/translations';
import type { Category, DepartmentId, Language, Product } from '../types/grocery';
import { useFlyToBasket } from '../context/FlyToBasketContext';
import { useSeasonalMask } from '../context/SeasonalMaskContext';
import {
  DEPARTMENT_CRAFT_STAMPS,
  getDepartmentTheme,
} from '../styles/departmentThemes';
import { resolveProductFallbackPhotoUrl } from '../utils/productFallbackMedia';
import { hasProductOptions } from '../utils/productOptionsLogic';
import { getProductStockState } from '../utils/rewardEngine';
import { computeCardDiscount } from '../utils/storefrontCatalogLogic';
import { FastProductImage } from './FastProductImage';
import { FreshLeafIcon } from './icons/MarketIcons';
import { SeasonalMaskCardCornerPng } from './seasonal/SeasonalMaskOverlay';
import { RollingCounter, TactileAddButton } from './ui/TactileControls';

interface ProductCardProps {
  product: Product;
  categories?: Category[];
  departmentId?: DepartmentId;
  quantity: number;
  language: Language;
  t: TranslationDictionary;
  isFavorite?: boolean;
  orderedCount?: number;
  allowDealBadge?: boolean;
  layout?: 'supermarket' | 'masonry' | 'shelf' | 'grid' | 'brochure';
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

const FRESH_GROCERY_CATEGORIES = new Set([
  'cat-fruits-veg',
  'cat-vegetables',
  'cat-fruits',
  'cat-produce',
  'cat-meat-poultry',
  'cat-dairy-eggs',
  'cat-bakery',
]);

function isFreshGroceryProduct(product: Product): boolean {
  if (FRESH_GROCERY_CATEGORIES.has(product.categoryId)) return true;
  const hay = `${product.nameEn} ${product.nameKu} ${product.categoryId}`.toLowerCase();
  return /tomato|cucumber|egg|milk|chicken|fresh|fruit|veg|bread|تازە/.test(hay);
}

function resolveMasonryAspectClass(index: number): string {
  const safe = Math.abs(index);
  if (safe % 3 === 0) return 'aspect-[4/5]';
  if (safe % 2 === 0) return 'aspect-square';
  return 'aspect-[5/6]';
}

function CraftBakeStampIcon({ className = 'h-3 w-3' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <circle cx="12" cy="12" r="8.5" strokeDasharray="2.5 2" />
      <path d="M8.5 12.2 10.8 14.5 15.8 9.5" />
    </svg>
  );
}

/**
 * Clean, high-clarity Supermarket ProductCard:
 * - Big appetizing photo (~74% of card height, aspect-[4/4.2]) with ZERO giant overlapping price stickers or corner leaves
 * - Tiny -10% discount badge cleanly anchored at top-start
 * - Compact title (11.5-12.5px), sharp red IQD price (12.5-13.5px) + tiny struck-through reference price
 * - Sleek compact h-8 emerald "+ زیادکردن" pill with Stage-1 spring tap + emerald ring, morphing into slim h-8 inline "− [qty] +" capsule
 * - Keeps explicit `brochureThemeOverride` path for Admin Seasonal Theme Live Preview.
 */
export function ProductCard({
  product,
  categories,
  departmentId,
  quantity,
  language,
  t,
  allowDealBadge,
  layout = 'supermarket',
  masonryIndex,
  onIncrement,
  onDecrement,
  onRequestOptions,
  onOpenDetail,
}: ProductCardProps) {
  const { triggerFly } = useFlyToBasket();
  const {
    mask: seasonalMask,
    isActiveForDepartment: isSeasonalMaskActiveFor,
  } = useSeasonalMask();
  const [popTick, setPopTick] = useState(0);
  const [tapRingTick, setTapRingTick] = useState(0);
  const mediaBoxRef = useRef<HTMLDivElement | null>(null);
  const prevQtyRef = useRef(quantity);

  const resolvedDeptId = departmentId ?? product.departmentId ?? 'grocery';
  const theme = getDepartmentTheme(resolvedDeptId);
  const craftStamps = DEPARTMENT_CRAFT_STAMPS[language] ?? DEPARTMENT_CRAFT_STAMPS.ku;

  const isSupermarketCard =
    layout === 'supermarket' || layout === 'grid' || layout === 'brochure';

  const isMasonry = !isSupermarketCard && layout === 'masonry';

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

  const isPaidFeatured = Boolean(
    product.isSponsored ||
      (typeof product.displayPriority === 'number' &&
        product.displayPriority > 0)
  );
  const featuredLabel =
    product.sponsorBadgeText?.trim() ||
    (language === 'ku'
      ? 'پێشنیارکراو'
      : language === 'ar'
        ? 'مميز'
        : 'Featured');

  const handleAddTap = (event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    setTapRingTick((tick) => tick + 1);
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

  /* ------------------------------------------------------------------------ */
  /* SUPERMARKET PRODUCT CARD (HOLIDAY FEAST MASK OR CLEAN EVERYDAY)          */
  /* ------------------------------------------------------------------------ */
  if (isSupermarketCard) {
    const isCutoutAsset = /\.png(\?|$)|^data:image\/svg/i.test(flyImageUrl);
    const cardDeptId = departmentId || product.departmentId || 'grocery';
    const isSeasonalMaskActive = isSeasonalMaskActiveFor(cardDeptId);

    if (isSeasonalMaskActive) {
      return (
        <article
          data-testid={`product-card-${product.id}`}
          data-card-layout="supermarket"
          data-seasonal-mask-card="true"
          className={`group relative flex h-full flex-col overflow-visible rounded-[20px] bg-white p-1.5 shadow-[0_10px_24px_rgba(0,0,0,0.22)] transition-transform duration-200 hover:-translate-y-0.5 ${
            !inStock ? 'opacity-75' : ''
          }`}
        >
          {/* Photorealistic Top-Start Bow PNG Overlay (strictly opposite top-2 end-2 discount pill) */}
          <SeasonalMaskCardCornerPng
            src={seasonalMask.cardCornerPngUrl}
            enabled={seasonalMask.enabled}
            showCardCorners={seasonalMask.showCardCorners}
          />

          {/* Bigger Warm Cream Photo Stage (#F7EEDB) with Corner Circular + / Stepper */}
          <div
            ref={mediaBoxRef}
            className="relative flex aspect-[4/4.35] w-full shrink-0 items-center justify-center overflow-hidden rounded-[15px] bg-[#F7EEDB] p-1"
          >
            <button
              type="button"
              onClick={() => onOpenDetail(product)}
              aria-label={`${t.product.viewDetails}: ${name}`}
              className="relative block h-full w-full overflow-hidden rounded-[12px] text-start focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#156A47]"
            >
              <FastProductImage
                src={product.imageUrl}
                fallbackSrc={fallbackPhotoUrl}
                alt={name}
                className="relative h-full w-full overflow-hidden rounded-[12px] bg-[#F7EEDB]"
                imgClassName={`absolute inset-0 h-full w-full ${
                  isCutoutAsset
                    ? 'object-contain object-center p-0.5'
                    : 'object-cover object-center'
                } transition-transform duration-300 group-hover:scale-[1.04] ${
                  !inStock ? 'grayscale-[55%]' : ''
                }`}
              />
            </button>

            {/* Small Discount / Status Pill at top-2 end-2 (never overlaps top-start bow PNG) */}
            {!inStock ? (
              <span
                data-testid={`product-oos-${product.id}`}
                className="pointer-events-none absolute top-2 end-2 z-10 rounded-full bg-[#1C1C1C]/88 px-2 py-0.5 text-[9.5px] font-bold text-white"
              >
                {t.product.outOfStock}
              </span>
            ) : showDiscountBadge ? (
              <span
                data-testid={`product-deal-badge-${product.id}`}
                className="pointer-events-none absolute top-2 end-2 z-10 rounded-full bg-[#C81E3A] px-1.5 py-0.5 text-[10px] font-black leading-none text-white shadow-xs tabular-nums"
              >
                -{discount.discountPercent}%
              </span>
            ) : isPaidFeatured ? (
              <span
                data-testid={`product-sponsored-badge-${product.id}`}
                className="pointer-events-none absolute top-2 end-2 z-10 max-w-[70%] truncate rounded-full bg-[#156A47] px-1.5 py-0.5 text-[9.5px] font-extrabold leading-none text-white shadow-xs"
              >
                {featuredLabel}
              </span>
            ) : product.vipWholesaleBundle ? (
              <span
                data-testid={`product-vip-badge-${product.id}`}
                className="pointer-events-none absolute top-2 end-2 z-10 rounded-full bg-[#1B4326] px-1.5 py-0.5 text-[9px] font-black tracking-wide text-[#F59E0B] uppercase"
              >
                VIP
              </span>
            ) : null}

            {/* Compact Circular + Button / Inline Stepper Beside Photo (launches Kinetic Jump to Basket) */}
            {inStock && (
              <div className="absolute bottom-2 end-2 z-10">
                {quantity > 0 && onDecrement && !hasProductOptions(product) ? (
                  <div
                    key={`stepper-${popTick}`}
                    data-testid={`product-stepper-${product.id}`}
                    className="animate-add-btn-spring flex h-8 items-center gap-0.5 rounded-full bg-[#156A47] px-1 text-white shadow-md ring-2 ring-white"
                  >
                    <button
                      type="button"
                      onClick={handleDecrementTap}
                      aria-label={`${t.product.decreaseQty}: ${name}`}
                      className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-full hover:bg-white/15 active:scale-90 focus-visible:outline-2 focus-visible:outline-white"
                    >
                      <Minus className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />
                    </button>
                    <span
                      data-testid={`product-qty-badge-${product.id}`}
                      className="min-w-[16px] text-center text-[11px] font-black tabular-nums"
                    >
                      <RollingCounter value={quantity} />
                    </span>
                    <button
                      type="button"
                      data-testid={`product-add-${product.id}`}
                      onClick={handleAddTap}
                      aria-label={`${t.product.increaseQty}: ${name}`}
                      className="relative flex h-6 w-6 cursor-pointer items-center justify-center rounded-full hover:bg-white/15 active:scale-90 focus-visible:outline-2 focus-visible:outline-white"
                    >
                      <Plus className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    data-testid={`product-add-${product.id}`}
                    onClick={handleAddTap}
                    aria-label={`${t.product.add}: ${name}`}
                    className={`relative flex h-9 w-9 cursor-pointer items-center justify-center overflow-visible rounded-full bg-[#156A47] text-white shadow-md ring-2 ring-white transition-transform duration-150 hover:bg-[#0F5337] active:scale-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#156A47] ${
                      tapRingTick > 0 ? 'animate-add-btn-spring' : ''
                    }`}
                  >
                    {tapRingTick > 0 && (
                      <span
                        key={`ring-${tapRingTick}`}
                        aria-hidden="true"
                        className="animate-add-ring-pulse pointer-events-none absolute inset-0 rounded-full border-2 border-[#156A47]"
                      />
                    )}
                    {quantity > 0 ? (
                      <span
                        data-testid={`product-qty-badge-${product.id}`}
                        className="text-xs font-black leading-none tabular-nums"
                      >
                        {quantity}
                      </span>
                    ) : (
                      <Plus className="h-4.5 w-4.5 shrink-0 stroke-[2.75]" aria-hidden="true" />
                    )}
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Clean Product Title + Boxless Editorial IQD Price + Struck-Through Original Price */}
          <div className="flex flex-1 flex-col justify-between px-1.5 pt-2 pb-1">
            <button
              type="button"
              onClick={() => onOpenDetail(product)}
              className="block w-full text-start focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#156A47]"
            >
              <h3 className="line-clamp-2 text-[11.5px] font-bold leading-snug text-[#1C1C1C] sm:text-[12.5px]">
                {name}
              </h3>
            </button>

            <button
              type="button"
              onClick={() => onOpenDetail(product)}
              data-testid={`product-price-${product.id}`}
              className="mt-1.5 flex w-full flex-col items-start text-start focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#156A47]"
            >
              <span
                dir="ltr"
                className="block font-display text-[15px] font-black leading-none tracking-tight whitespace-nowrap text-[#C81E3A] tabular-nums sm:text-[16.5px]"
              >
                {formatIqd(product.ourPrice, language)}
              </span>
              {discount.showDiscount && discount.referencePrice && (
                <span
                  dir="ltr"
                  data-testid={`product-verified-ref-${product.id}`}
                  className="mt-0.5 block text-[10px] font-semibold leading-none whitespace-nowrap text-slate-400 line-through decoration-[1.5px] decoration-slate-400/80 tabular-nums sm:text-[10.5px]"
                >
                  {formatIqd(discount.referencePrice, language)}
                </span>
              )}
            </button>
          </div>
        </article>
      );
    }

    // Everyday Clean Supermarket Card (when mask.enabled === false)
    return (
      <article
        data-testid={`product-card-${product.id}`}
        data-card-layout="supermarket"
        data-seasonal-mask-card="false"
        className={`group relative flex h-full flex-col overflow-visible rounded-[18px] border border-[#EAE2D2]/90 bg-white shadow-[0_4px_14px_rgba(28,28,28,0.06)] transition-transform duration-200 hover:-translate-y-0.5 ${
          !inStock ? 'opacity-75' : ''
        }`}
      >
        <div
          ref={mediaBoxRef}
          className="relative aspect-[4/4.2] w-full shrink-0 overflow-hidden rounded-[14px] bg-[#F8FAF8] p-1.5"
        >
          <button
            type="button"
            onClick={() => onOpenDetail(product)}
            aria-label={`${t.product.viewDetails}: ${name}`}
            className="relative block h-full w-full overflow-hidden rounded-[10px] text-start focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#0B875B]"
          >
            <FastProductImage
              src={product.imageUrl}
              fallbackSrc={fallbackPhotoUrl}
              alt={name}
              className="relative h-full w-full overflow-hidden rounded-[10px] bg-white"
              imgClassName={`absolute inset-0 h-full w-full ${
                isCutoutAsset
                  ? 'object-contain object-center p-1'
                  : 'object-cover object-center'
              } transition-transform duration-300 group-hover:scale-[1.04] ${
                !inStock ? 'grayscale-[55%]' : ''
              }`}
            />
          </button>

          {!inStock ? (
            <span
              data-testid={`product-oos-${product.id}`}
              className="pointer-events-none absolute top-1.5 end-1.5 z-10 rounded-full bg-[#1C1C1C]/88 px-2 py-0.5 text-[9.5px] font-bold text-white"
            >
              {t.product.outOfStock}
            </span>
          ) : showDiscountBadge ? (
            <span
              data-testid={`product-deal-badge-${product.id}`}
              className="pointer-events-none absolute top-1.5 end-1.5 z-10 rounded-full bg-[#C81E3A] px-1.5 py-0.5 text-[10px] font-black leading-none text-white shadow-xs tabular-nums"
            >
              -{discount.discountPercent}%
            </span>
          ) : isPaidFeatured ? (
            <span
              data-testid={`product-sponsored-badge-${product.id}`}
              className="pointer-events-none absolute top-1.5 end-1.5 z-10 max-w-[72%] truncate rounded-full bg-[#0B875B] px-1.5 py-0.5 text-[9.5px] font-extrabold leading-none text-white shadow-xs"
            >
              {featuredLabel}
            </span>
          ) : product.vipWholesaleBundle ? (
            <span
              data-testid={`product-vip-badge-${product.id}`}
              className="pointer-events-none absolute top-1.5 end-1.5 z-10 rounded-full bg-[#1B4326] px-1.5 py-0.5 text-[9px] font-black tracking-wide text-[#F59E0B] uppercase"
            >
              VIP
            </span>
          ) : null}
        </div>

        <div className="flex flex-1 flex-col justify-between px-2 pt-1.5 pb-2.5">
          <button
            type="button"
            onClick={() => onOpenDetail(product)}
            className="block w-full text-start focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B875B]"
          >
            <h3 className="line-clamp-2 text-[11.5px] font-bold leading-snug text-[#1C1C1C] sm:text-[12.5px]">
              {name}
            </h3>
          </button>

          <div className="mt-1.5 flex items-end justify-between gap-1">
            <button
              type="button"
              onClick={() => onOpenDetail(product)}
              className="min-w-0 text-start focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B875B]"
            >
              <span
                dir="ltr"
                data-testid={`product-price-${product.id}`}
                className="block font-display text-[13px] font-black leading-none whitespace-nowrap text-[#C81E3A] tabular-nums"
              >
                {formatIqd(product.ourPrice, language)}
              </span>
              {discount.showDiscount && discount.referencePrice && (
                <span
                  dir="ltr"
                  data-testid={`product-verified-ref-${product.id}`}
                  className="mt-0.5 block text-[9.5px] font-semibold leading-none whitespace-nowrap text-slate-400 line-through tabular-nums"
                >
                  {formatIqd(discount.referencePrice, language)}
                </span>
              )}
            </button>

            {inStock ? (
              quantity > 0 && onDecrement && !hasProductOptions(product) ? (
                <div
                  key={`stepper-${popTick}`}
                  data-testid={`product-stepper-${product.id}`}
                  className="animate-add-btn-spring flex h-8 shrink-0 items-center rounded-full bg-[#0B875B] px-1 text-white shadow-sm"
                >
                  <button
                    type="button"
                    onClick={handleDecrementTap}
                    aria-label={`${t.product.decreaseQty}: ${name}`}
                    className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-full hover:bg-white/15 active:scale-90 focus-visible:outline-2 focus-visible:outline-white"
                  >
                    <Minus className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />
                  </button>
                  <span
                    data-testid={`product-qty-badge-${product.id}`}
                    className="min-w-[14px] text-center text-[11px] font-black tabular-nums"
                  >
                    <RollingCounter value={quantity} />
                  </span>
                  <button
                    type="button"
                    data-testid={`product-add-${product.id}`}
                    onClick={handleAddTap}
                    aria-label={`${t.product.increaseQty}: ${name}`}
                    className="relative flex h-6 w-6 cursor-pointer items-center justify-center rounded-full hover:bg-white/15 active:scale-90 focus-visible:outline-2 focus-visible:outline-white"
                  >
                    <Plus className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  data-testid={`product-add-${product.id}`}
                  onClick={handleAddTap}
                  aria-label={`${t.product.add}: ${name}`}
                  className={`relative flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center overflow-visible rounded-full bg-[#0B875B] text-white shadow-sm transition-transform duration-150 hover:bg-[#096E4A] active:scale-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B875B] ${
                    tapRingTick > 0 ? 'animate-add-btn-spring' : ''
                  }`}
                >
                  {tapRingTick > 0 && (
                    <span
                      key={`ring-${tapRingTick}`}
                      aria-hidden="true"
                      className="animate-add-ring-pulse pointer-events-none absolute inset-0 rounded-full border-2 border-[#0B875B]"
                    />
                  )}
                  {quantity > 0 ? (
                    <span
                      data-testid={`product-qty-badge-${product.id}`}
                      className="text-[11px] font-black leading-none tabular-nums"
                    >
                      {quantity}
                    </span>
                  ) : (
                    <Plus className="h-4 w-4 shrink-0 stroke-[2.75]" aria-hidden="true" />
                  )}
                </button>
              )
            ) : (
              <span className="inline-flex h-8 shrink-0 items-center rounded-full bg-stone-200 px-2 text-[10px] font-bold text-stone-600">
                {t.product.outOfStock}
              </span>
            )}
          </div>
        </div>
      </article>
    );
  }

  /* ------------------------------------------------------------------------ */
  /* COMPACT SHELF / MASONRY FALLBACK CARD                                    */
  /* ------------------------------------------------------------------------ */
  const aspectClass = isMasonry
    ? resolveMasonryAspectClass(masonryIndex ?? 0)
    : 'aspect-square';

  const showFreshTag =
    Boolean(theme.showFreshMicroTag) &&
    inStock &&
    !showDiscountBadge &&
    isFreshGroceryProduct(product);
  const isWarmCraft = theme.cardVariant === 'warm-craft';
  const isTechnical = theme.cardVariant === 'technical-sharp';
  const craftStampLabel =
    (masonryIndex ?? 0) % 2 === 0 ? craftStamps.localBake : craftStamps.freshDaily;

  return (
    <article
      data-testid={`product-card-${product.id}`}
      data-card-layout={isMasonry ? 'masonry' : layout || 'shelf'}
      data-card-variant={theme.cardVariant}
      className={`group flex flex-col overflow-hidden transition-all ${theme.cardClass} ${
        isMasonry ? 'mb-3 break-inside-avoid' : 'h-full'
      } ${!inStock ? 'opacity-75' : ''}`}
    >
      {isWarmCraft && (
        <div
          aria-hidden="true"
          className="h-1.5 w-full shrink-0 border-b border-dashed border-[#0B875B]/25 bg-[#F4EAD5]"
        />
      )}

      <div
        ref={mediaBoxRef}
        className={`relative ${aspectClass} w-full shrink-0 overflow-hidden ${theme.mediaContainerClass}`}
      >
        <button
          type="button"
          onClick={() => onOpenDetail(product)}
          aria-label={`${t.product.viewDetails}: ${name}`}
          className={`absolute inset-0 block ${theme.mediaPaddingClass} text-start focus-visible:outline-2 focus-visible:outline-offset-[-2px] ${theme.focusOutlineClass}`}
        >
          <FastProductImage
            src={product.imageUrl}
            fallbackSrc={fallbackPhotoUrl}
            alt={name}
            className="relative h-full w-full overflow-hidden rounded-xl"
            imgClassName={`absolute inset-0 h-full w-full ${theme.mediaImgFitClass} object-center transition-transform duration-300 group-hover:scale-[1.04] ${
              !inStock ? 'grayscale-[55%]' : ''
            }`}
          />
        </button>

        {!inStock ? (
          <span
            data-testid={`product-oos-${product.id}`}
            className="pointer-events-none absolute start-2 top-2 z-10 rounded-full bg-[#1C1C1C]/90 px-2 py-0.5 text-[10px] font-bold text-white"
          >
            {t.product.outOfStock}
          </span>
        ) : showDiscountBadge ? (
          <span
            data-testid={`product-deal-badge-${product.id}`}
            className="pointer-events-none absolute start-2 top-2 z-10 rounded-full bg-[#C81E3A] px-1.5 py-0.5 text-[10px] font-extrabold text-white shadow-xs tabular-nums"
          >
            -{discount.discountPercent}%
          </span>
        ) : theme.showCraftStamp ? (
          <span
            data-testid={`product-craft-stamp-${product.id}`}
            className="pointer-events-none absolute start-2 top-2 z-10 inline-flex items-center gap-1 rounded-md border border-[#0B875B]/35 bg-[#FFFDF8]/95 px-2 py-0.5 text-[10px] font-extrabold text-[#0B875B] shadow-2xs"
          >
            <CraftBakeStampIcon className="h-3 w-3 shrink-0" />
            <span>{craftStampLabel}</span>
          </span>
        ) : showFreshTag ? (
          <span
            data-testid={`product-fresh-tag-${product.id}`}
            className="pointer-events-none absolute start-2 top-2 z-10 inline-flex items-center gap-1 rounded-full bg-[#0B875B] px-2 py-0.5 text-[10px] font-extrabold text-white shadow-2xs"
          >
            <FreshLeafIcon className="h-2.5 w-2.5 shrink-0" />
            <span>{craftStamps.freshTag}</span>
          </span>
        ) : null}

        {inStock && (
          <div className="absolute bottom-2 end-2 z-10">
            {quantity > 0 && onDecrement && !hasProductOptions(product) ? (
              <div
                key={popTick}
                data-testid={`product-stepper-${product.id}`}
                className="flex h-8 items-center gap-0.5 rounded-full bg-[#0B875B] px-1 text-white shadow-md ring-2 ring-white"
              >
                <button
                  type="button"
                  onClick={handleDecrementTap}
                  aria-label={`${t.product.decreaseQty}: ${name}`}
                  className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full hover:bg-white/15 active:scale-90"
                >
                  <Minus className="h-3 w-3" aria-hidden="true" />
                </button>
                <span
                  data-testid={`product-qty-badge-${product.id}`}
                  className="min-w-[18px] text-center text-[11px] font-extrabold tabular-nums"
                >
                  <RollingCounter value={quantity} />
                </span>
                <button
                  type="button"
                  data-testid={`product-add-${product.id}`}
                  onClick={handleAddTap}
                  aria-label={`${t.product.increaseQty}: ${name}`}
                  className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full hover:bg-white/15 active:scale-90"
                >
                  <Plus className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>
            ) : (
              <TactileAddButton
                data-testid={`product-add-${product.id}`}
                badgeTestId={`product-qty-badge-${product.id}`}
                quantity={quantity}
                size="sm"
                onAdd={handleAddTap}
                ariaLabel={`${t.product.add}: ${name}`}
              />
            )}
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={() => onOpenDetail(product)}
        className={`flex flex-1 flex-col justify-between gap-1 px-2.5 pt-2 pb-2.5 text-start focus-visible:outline-2 focus-visible:outline-offset-[-2px] ${theme.focusOutlineClass}`}
      >
        <div>
          <h3 className="line-clamp-2 text-[11.5px] font-bold leading-tight text-[#1C1C1C] sm:text-[12.5px]">
            {name}
          </h3>
          {isTechnical && product.size && (
            <p className="mt-0.5 truncate text-[10.5px] font-medium text-[#526075]">
              {product.size}
            </p>
          )}
        </div>

        <div className="mt-1 flex flex-wrap items-baseline gap-1.5">
          <span
            dir="ltr"
            data-testid={`product-price-${product.id}`}
            className="font-display text-[12.5px] font-black leading-none text-[#C81E3A] tabular-nums sm:text-[13.5px]"
          >
            {formatIqd(product.ourPrice, language)}
          </span>

          {discount.showDiscount && discount.referencePrice && (
            <span
              data-testid={`product-verified-ref-${product.id}`}
              className="flex items-baseline gap-1 text-[9.5px] font-medium leading-none text-slate-400"
            >
              <span className="sr-only">{otherShopPrefix}</span>
              <span dir="ltr" className="line-through tabular-nums">
                {formatIqd(discount.referencePrice, language)}
              </span>
            </span>
          )}
        </div>
      </button>
    </article>
  );
}
