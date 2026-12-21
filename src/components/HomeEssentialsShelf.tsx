import { useMemo, useRef, type MouseEvent } from 'react';
import { Minus, Plus } from 'lucide-react';
import { useFlyToBasket } from '../context/FlyToBasketContext';
import { formatIqd, getNameByLang } from '../i18n/format';
import type { TranslationDictionary } from '../i18n/translations';
import type { Category, Language, Product } from '../types/grocery';
import { resolveProductFallbackPhotoUrl } from '../utils/productFallbackMedia';
import { getProductStockState } from '../utils/rewardEngine';
import { computeCardDiscount } from '../utils/storefrontCatalogLogic';
import { FastProductImage } from './FastProductImage';
import { FreshLeafIcon } from './icons/MarketIcons';
import { RollingCounter, TactileAddButton } from './ui/TactileControls';

interface HomeEssentialsShelfProps {
  products: Product[];
  categories?: Category[];
  language: Language;
  t: TranslationDictionary;
  getQuantity?: (productId: string) => number;
  onIncrement?: (product: Product) => void;
  onDecrement?: (product: Product) => void;
  onOpenDetail?: (product: Product) => void;
  onOpenMarket: () => void;
}

const FRESH_CATEGORY_IDS = new Set([
  'cat-fruits-veg',
  'cat-vegetables',
  'cat-fruits',
  'cat-produce',
  'cat-meat-poultry',
  'cat-dairy-eggs',
  'cat-bakery',
]);

const SHELF_COPY: Record<
  Language,
  { heading: string; seeAll: string; freshTag: string; bazaarLabel: string }
> = {
  ku: {
    heading: 'پێداویستییە ڕۆژانەکان',
    seeAll: 'هەمووی ببینە',
    freshTag: 'تازە',
    bazaarLabel: 'بازاڕ:',
  },
  ar: {
    heading: 'الاحتياجات اليومية',
    seeAll: 'عرض الكل',
    freshTag: 'طازج',
    bazaarLabel: 'السوق:',
  },
  en: {
    heading: 'Daily Essentials',
    seeAll: 'See all',
    freshTag: 'Fresh',
    bazaarLabel: 'Bazaar:',
  },
};

function isFreshEssential(product: Product): boolean {
  if (FRESH_CATEGORY_IDS.has(product.categoryId)) return true;
  const hay = `${product.nameEn} ${product.nameKu} ${product.categoryId}`.toLowerCase();
  return /tomato|cucumber|egg|milk|chicken|fresh|fruit|veg|bread|تازە/.test(hay);
}

interface HomeEssentialMiniCardProps {
  product: Product;
  categories?: Category[];
  quantity: number;
  language: Language;
  t: TranslationDictionary;
  freshTag: string;
  bazaarLabel: string;
  onIncrement?: (product: Product) => void;
  onDecrement?: (product: Product) => void;
  onOpenDetail?: (product: Product) => void;
}

function HomeEssentialMiniCard({
  product,
  categories,
  quantity,
  language,
  t,
  freshTag,
  bazaarLabel,
  onIncrement,
  onDecrement,
  onOpenDetail,
}: HomeEssentialMiniCardProps) {
  const { triggerFly } = useFlyToBasket();
  const mediaRef = useRef<HTMLDivElement | null>(null);

  const name = getNameByLang(product, language);
  const fallbackPhoto = useMemo(
    () => resolveProductFallbackPhotoUrl(product, categories),
    [categories, product]
  );
  const flyImageUrl = product.imageUrl?.trim() || fallbackPhoto;
  const discount = computeCardDiscount(product);
  const fresh = isFreshEssential(product);

  const handleAdd = (event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    if (!onIncrement) return;
    onIncrement(product);
    triggerFly(mediaRef.current ?? event.currentTarget, flyImageUrl);
  };

  const handleDec = (event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    onDecrement?.(product);
  };

  return (
    <article
      data-testid={`home-essential-card-${product.id}`}
      className="flex snap-start flex-col overflow-hidden rounded-2xl border border-[#1C1C1C]/10 bg-white shadow-[0_2px_10px_rgba(28,28,28,0.04)]"
    >
      <div
        ref={mediaRef}
        className="relative aspect-[4/3.6] w-full shrink-0 overflow-hidden bg-[#FBF9F4]"
      >
        <button
          type="button"
          onClick={() => onOpenDetail?.(product)}
          aria-label={`${t.product.viewDetails}: ${name}`}
          className="absolute inset-0 block text-start focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#2E6F40]"
        >
          <FastProductImage
            src={product.imageUrl}
            fallbackSrc={fallbackPhoto}
            alt={name}
            className="relative h-full w-full overflow-hidden"
            imgClassName="absolute inset-0 h-full w-full object-cover object-center"
          />
        </button>

        {fresh && (
          <span
            data-testid={`home-fresh-tag-${product.id}`}
            className="pointer-events-none absolute start-2 top-2 z-10 inline-flex items-center gap-1 rounded-full bg-[#2E6F40] px-2 py-0.5 text-[10px] font-extrabold text-white shadow-2xs"
          >
            <FreshLeafIcon className="h-2.5 w-2.5 shrink-0" />
            <span>{freshTag}</span>
          </span>
        )}

        {onIncrement && (
          <div className="absolute bottom-2 end-2 z-10">
            {quantity > 0 && onDecrement ? (
              <div
                data-testid={`home-essential-stepper-${product.id}`}
                className="flex h-11 items-center gap-0.5 rounded-full bg-[#2E6F40] px-1 text-white shadow-md ring-2 ring-white"
              >
                <button
                  type="button"
                  onClick={handleDec}
                  aria-label={`${t.product.decreaseQty}: ${name}`}
                  className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full hover:bg-white/15 active:scale-95 focus-visible:outline-2 focus-visible:outline-white"
                >
                  <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <span className="min-w-[18px] text-center text-xs font-extrabold tabular-nums">
                  <RollingCounter value={quantity} />
                </span>
                <button
                  type="button"
                  data-testid={`home-essential-add-${product.id}`}
                  onClick={handleAdd}
                  aria-label={`${t.product.increaseQty}: ${name}`}
                  className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full hover:bg-white/15 active:scale-95 focus-visible:outline-2 focus-visible:outline-white"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            ) : (
              <TactileAddButton
                data-testid={`home-essential-add-${product.id}`}
                quantity={quantity}
                onAdd={handleAdd}
                ariaLabel={`${t.product.add}: ${name}`}
              />
            )}
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={() => onOpenDetail?.(product)}
        className="flex flex-1 flex-col justify-between gap-1 px-2.5 pt-2 pb-2.5 text-start focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#2E6F40]"
      >
        <h3 className="line-clamp-2 font-display text-xs font-bold leading-snug text-[#1C1C1C] sm:text-[13px]">
          {name}
        </h3>

        <div className="mt-0.5 flex flex-col gap-0.5 tabular-nums">
          <span
            data-testid={`home-essential-price-${product.id}`}
            className="font-display text-base font-black leading-tight text-[#B3203F]"
          >
            {formatIqd(product.ourPrice, language)}
          </span>
          {discount.showDiscount && discount.referencePrice && (
            <span className="text-[11px] font-medium text-[#6E6E6E]">
              {bazaarLabel}{' '}
              <span className="line-through">
                {formatIqd(discount.referencePrice, language)}
              </span>
            </span>
          )}
        </div>
      </button>
    </article>
  );
}

/**
 * Dense real-photo daily essentials row on Home:
 * Shows multiple staples at once with bold Pomegranate #B3203F prices,
 * Leaf #2E6F40 "Fresh" tags where relevant, and 44x44 add buttons launching KineticBasketArc.
 */
export function HomeEssentialsShelf({
  products,
  categories,
  language,
  t,
  getQuantity,
  onIncrement,
  onDecrement,
  onOpenDetail,
  onOpenMarket,
}: HomeEssentialsShelfProps) {
  const copy = SHELF_COPY[language] ?? SHELF_COPY.ku;

  const curatedEssentials = useMemo(() => {
    const activeGrocery = products.filter((p) => {
      if (p.isActive === false) return false;
      if (p.departmentId && p.departmentId !== 'grocery') return false;
      return getProductStockState(p).status !== 'out_of_stock';
    });

    const priorityIds = new Set([
      'prod-01',
      'prod-08',
      'prod-16',
      'prod-21',
      'prod-27',
      'prod-09',
      'prod-31',
      'prod-02',
      'prod-03',
      'prod-04',
    ]);

    const prioritized = [...activeGrocery].sort((a, b) => {
      const aPri = priorityIds.has(a.id) ? 0 : 1;
      const bPri = priorityIds.has(b.id) ? 0 : 1;
      if (aPri !== bPri) return aPri - bPri;
      const aFresh = isFreshEssential(a) ? 0 : 1;
      const bFresh = isFreshEssential(b) ? 0 : 1;
      return aFresh - bFresh;
    });

    return prioritized.slice(0, 10);
  }, [products]);

  if (curatedEssentials.length === 0) {
    return null;
  }

  return (
    <section
      aria-label={copy.heading}
      data-testid="home-daily-essentials-shelf"
      className="w-full"
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="font-display text-base font-extrabold text-[#1C1C1C] sm:text-lg">
          {copy.heading}
        </h2>
        <button
          type="button"
          data-testid="home-essentials-see-all"
          onClick={onOpenMarket}
          className="inline-flex min-h-[44px] cursor-pointer items-center gap-1 rounded-full px-2.5 text-xs font-extrabold text-[#2E6F40] transition-colors hover:bg-[#2E6F40]/8 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2E6F40]"
        >
          <span>{copy.seeAll}</span>
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            className="h-3.5 w-3.5 rtl:rotate-180"
          >
            <path d="M5 12h14" />
            <path d="m12 5 7 7-7 7" />
          </svg>
        </button>
      </div>

      <div className="no-scrollbar grid snap-x snap-mandatory grid-flow-col auto-cols-[152px] gap-2.5 overflow-x-auto pb-1 sm:auto-cols-[172px] lg:grid-flow-row lg:auto-cols-auto lg:grid-cols-5 lg:gap-3 lg:overflow-visible">
        {curatedEssentials.map((product) => (
          <HomeEssentialMiniCard
            key={product.id}
            product={product}
            categories={categories}
            quantity={getQuantity ? getQuantity(product.id) : 0}
            language={language}
            t={t}
            freshTag={copy.freshTag}
            bazaarLabel={copy.bazaarLabel}
            onIncrement={onIncrement}
            onDecrement={onDecrement}
            onOpenDetail={onOpenDetail}
          />
        ))}
      </div>
    </section>
  );
}
