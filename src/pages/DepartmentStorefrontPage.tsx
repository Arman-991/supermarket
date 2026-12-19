import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Heart,
  LayoutGrid,
  ShoppingBag,
} from 'lucide-react';
import { HighlightBadgeSvg } from '../components/icons/BrandIcons';
import { DepartmentHeroBanner } from '../components/DepartmentHeroBanner';
import { ProductCard } from '../components/ProductCard';
import {
  ProductOptionsSheet,
  type ConfirmedProductOptions,
} from '../components/ProductOptionsSheet';
import type { AddWithOptionsInput } from '../context/CartContext';
import { useFlyToBasket } from '../context/FlyToBasketContext';
import { getNameByLang } from '../i18n/format';
import type { TranslationDictionary } from '../i18n/translations';
import type {
  Category,
  DepartmentConfigItem,
  Language,
  OrderRecord,
  Product,
} from '../types/grocery';
import {
  getDepartmentFallbackSvgDataUri,
  getDepartmentLabel,
} from '../utils/departmentsLogic';
import {
  buildForYouFeed,
  computePreviouslyOrderedMap,
} from '../utils/forYouLogic';
import { resolveProductFallbackPhotoUrl } from '../utils/productFallbackMedia';
import { selectCappedDealBadgeIds } from '../utils/rewardEngine';
import { matchesProductSearch } from '../utils/supermarketLogic';

interface DepartmentStorefrontPageProps {
  department: DepartmentConfigItem;
  categories: Category[];
  products: Product[];
  orders: OrderRecord[];
  favoriteIds: string[];
  language: Language;
  t: TranslationDictionary;
  lowBandwidthSvgOnly?: boolean;
  searchQuery?: string;
  onSearchChange?: (value: string) => void;
  getQuantity: (productId: string) => number;
  isFavorite: (productId: string) => boolean;
  onToggleFavorite: (productId: string) => void;
  onIncrement: (product: Product) => void;
  onAddWithOptions: (product: Product, options: AddWithOptionsInput) => void;
  onDecrement: (product: Product) => void;
  onOpenDetail: (product: Product) => void;
  onOpenGrocery: () => void;
  onOpenHub: () => void;
}

const DEPT_HERO_COPY = {
  ku: {
    subtitle: 'هەڵبژێردراوی تایبەت لەگەڵ گەیاندنی خێرا و بانکی کاش',
    kicker: 'تایبەتی ئەم بەشە',
    headline: 'داوا بکە و بانکی کاش کۆبکەرەوە بۆ داواکاری داهاتووت',
    cta: 'هەموو بەرهەمەکان',
    allLabel: 'هەمووی',
  },
  ar: {
    subtitle: 'اختيارات مميزة مع توصيل سريع ورصيد كاش بنك',
    kicker: 'مختارات القسم',
    headline: 'اطلب الآن واكسب رصيد كاش بنك مع كل توصيل',
    cta: 'عرض الكل',
    allLabel: 'الكل',
  },
  en: {
    subtitle: 'Curated selection with fast delivery & Cash Bank rewards',
    kicker: 'Department Spotlight',
    headline: 'Earn spendable Cash Bank on every delivered order',
    cta: 'Explore All',
    allLabel: 'All',
  },
} as const;

export function DepartmentStorefrontPage({
  department,
  categories,
  products,
  orders,
  favoriteIds,
  language,
  t,
  searchQuery: controlledSearchQuery,
  onSearchChange: controlledOnSearchChange,
  getQuantity,
  isFavorite,
  onToggleFavorite,
  onIncrement,
  onAddWithOptions,
  onDecrement,
  onOpenDetail,
  onOpenGrocery,
  onOpenHub,
}: DepartmentStorefrontPageProps) {
  const { triggerFly } = useFlyToBasket();
  const [localSearchQuery, setLocalSearchQuery] = useState('');
  const searchQuery = controlledSearchQuery ?? localSearchQuery;
  const setSearchQuery = controlledOnSearchChange ?? setLocalSearchQuery;
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [imgFailed, setImgFailed] = useState(false);
  const [optionsTarget, setOptionsTarget] = useState<{
    product: Product;
    sourceEl: HTMLElement | null;
  } | null>(null);

  useEffect(() => {
    setLocalSearchQuery('');
    setSelectedCategoryId('all');
    setImgFailed(false);
    setOptionsTarget(null);
  }, [department.id]);

  const label = getDepartmentLabel(department, language);
  const dc = DEPT_HERO_COPY[language] ?? DEPT_HERO_COPY.ku;
  const avatarSrc =
    !imgFailed && department.imageUrl
      ? department.imageUrl
      : getDepartmentFallbackSvgDataUri(department.id);

  const orderedStatsMap = useMemo(
    () => computePreviouslyOrderedMap(orders),
    [orders]
  );

  const cappedDealIds = useMemo(
    () => selectCappedDealBadgeIds(products),
    [products]
  );

  const forYouFeed = useMemo(
    () =>
      buildForYouFeed({
        allProducts: products,
        orders,
        favoriteIds,
      }),
    [favoriteIds, orders, products]
  );

  const isForYouMode =
    selectedCategoryId === 'all' && searchQuery.trim().length === 0;

  const selectedCategory = useMemo(
    () => categories.find((cat) => cat.id === selectedCategoryId) ?? null,
    [categories, selectedCategoryId]
  );

  const filteredProducts = useMemo(() => {
    return products.filter((product) => {
      if (
        selectedCategoryId !== 'all' &&
        product.categoryId !== selectedCategoryId
      ) {
        return false;
      }
      if (searchQuery.trim() && !matchesProductSearch(product, searchQuery)) {
        return false;
      }
      return true;
    });
  }, [products, searchQuery, selectedCategoryId]);

  const handleRequestOptions = (product: Product, sourceEl: HTMLElement) => {
    setOptionsTarget({ product, sourceEl });
  };

  const handleConfirmOptions = (
    product: Product,
    selection: ConfirmedProductOptions,
    confirmButtonEl: HTMLElement | null
  ) => {
    const launchEl = confirmButtonEl ?? optionsTarget?.sourceEl ?? null;
    const flyImageUrl =
      product.imageUrl?.trim() ||
      resolveProductFallbackPhotoUrl(product, categories);

    triggerFly(launchEl, flyImageUrl);

    onAddWithOptions(product, {
      ...selection,
      quantityDelta: 1,
    });
    setOptionsTarget(null);
  };

  const renderProductCard = (product: Product, idx: number) => (
    <ProductCard
      key={product.id}
      product={product}
      categories={categories}
      quantity={getQuantity(product.id)}
      language={language}
      t={t}
      layout="masonry"
      masonryIndex={idx}
      isFavorite={isFavorite(product.id)}
      orderedCount={orderedStatsMap.get(product.id)?.orderCount ?? 0}
      allowDealBadge={cappedDealIds.has(product.id)}
      onToggleFavorite={onToggleFavorite}
      onIncrement={onIncrement}
      onDecrement={onDecrement}
      onRequestOptions={handleRequestOptions}
      onOpenDetail={onOpenDetail}
    />
  );

  return (
    <>
      <main
        data-testid={`department-page-${department.id}`}
        className="animate-dept-page-enter w-full space-y-4 pt-3.5 pb-6 sm:space-y-5 sm:pt-5"
      >
        <DepartmentHeroBanner
          departmentId={department.id}
          language={language}
          title={label}
          subtitle={dc.subtitle}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder={t.hub.departmentSearchPlaceholder}
          clearSearchLabel={t.storefront.clearSearch}
          categories={categories}
          selectedCategoryId={selectedCategoryId}
          onSelectCategory={setSelectedCategoryId}
          allLabel={dc.allLabel}
          spotlight={
            products.length > 0
              ? {
                  variant:
                    department.id === 'food-restaurants' ? 'flash' : 'showcase',
                  kicker: dc.kicker,
                  headline: dc.headline,
                  ctaLabel: dc.cta,
                  onCtaClick: () => {
                    setSelectedCategoryId('all');
                    setSearchQuery('');
                  },
                }
              : null
          }
        />

        {products.length > 0 ? (
          isForYouMode ? (
            <div className="space-y-5">
              {forYouFeed.hasPersonalItems && (
                <section
                  aria-label={t.categoriesPage.forYouSectionHeader}
                  className="space-y-2.5"
                >
                  <div className="flex items-center gap-1.5 px-0.5">
                    <Heart
                      className="h-4 w-4 fill-rose-500 text-rose-500"
                      aria-hidden="true"
                    />
                    <h2 className="font-display text-sm font-extrabold text-[#141A15]">
                      {t.categoriesPage.forYouSectionHeader}
                    </h2>
                  </div>
                  <div className="columns-2 gap-3 sm:columns-3 lg:columns-4">
                    {forYouFeed.personalItems.map(({ product }, idx) =>
                      renderProductCard(product, idx)
                    )}
                  </div>
                </section>
              )}

              {forYouFeed.discoveryItems.length > 0 && (
                <section
                  aria-label={
                    forYouFeed.hasPersonalItems
                      ? t.categoriesPage.morePopularHeader
                      : t.categoriesPage.popularDealsHeader
                  }
                  className="space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2 px-0.5">
                    <div className="flex items-center gap-1.5">
                      <HighlightBadgeSvg
                        className="h-4 w-4 text-emerald-600"
                      />
                      <h2 className="font-display text-sm font-extrabold text-[#141A15]">
                        {forYouFeed.hasPersonalItems
                          ? t.categoriesPage.morePopularHeader
                          : t.categoriesPage.popularDealsHeader}
                      </h2>
                    </div>
                    <span className="text-xs font-semibold text-gray-500 tabular-nums">
                      {products.length} {t.storefront.itemsCount}
                    </span>
                  </div>
                  <div className="columns-2 gap-3 sm:columns-3 lg:columns-4">
                    {forYouFeed.discoveryItems.map((prod, idx) =>
                      renderProductCard(prod, idx)
                    )}
                  </div>
                </section>
              )}
            </div>
          ) : (
            <section className="space-y-2.5">
              <div className="flex items-center justify-between gap-2 px-0.5">
                <h2 className="truncate font-display text-sm font-extrabold text-[#141A15]">
                  {selectedCategory
                    ? getNameByLang(selectedCategory, language)
                    : label}
                  <span className="ms-1.5 text-xs font-semibold text-gray-500 tabular-nums">
                    ({filteredProducts.length})
                  </span>
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategoryId('all');
                    setSearchQuery('');
                  }}
                  className="min-h-[36px] shrink-0 rounded-lg px-2 text-xs font-bold text-emerald-700 hover:bg-emerald-50 active:scale-95"
                >
                  {t.categoriesPage.backToForYou}
                </button>
              </div>

              {filteredProducts.length > 0 ? (
                <div className="columns-2 gap-3 sm:columns-3 lg:columns-4">
                  {filteredProducts.map((prod, idx) =>
                    renderProductCard(prod, idx)
                  )}
                </div>
              ) : (
                <div className="rounded-2xl border border-gray-200 bg-white p-6 text-center">
                  <p className="font-display text-sm font-bold text-[#141A15]">
                    {t.storefront.emptyTitle}
                  </p>
                  <p className="mt-1 text-xs text-gray-500">
                    {t.storefront.emptyBody}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setSelectedCategoryId('all');
                    }}
                    className="mt-3 inline-flex min-h-[42px] items-center justify-center rounded-full bg-emerald-600 px-4 text-xs font-bold text-white active:scale-95"
                  >
                    {t.storefront.resetFilters}
                  </button>
                </div>
              )}
            </section>
          )
        ) : (
          <section className="mx-auto flex max-w-md flex-col items-center rounded-3xl border border-gray-100 bg-white px-5 py-8 text-center shadow-xs">
            <div className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-full border border-emerald-100 bg-[#F4F8F6] p-2 shadow-sm">
              <img
                src={avatarSrc}
                alt={label}
                onError={() => setImgFailed(true)}
                className="h-full w-full rounded-full object-cover"
              />
            </div>

            <h2 className="mt-4 font-display text-base font-extrabold text-[#141A15]">
              {t.hub.departmentReadyTitle}
            </h2>
            <p className="mt-2 max-w-[300px] text-xs leading-relaxed text-slate-600">
              {t.hub.departmentReadyBody}
            </p>

            <div className="mt-6 flex w-full flex-col gap-2.5">
              <button
                type="button"
                data-testid="dept-jump-grocery-btn"
                onClick={onOpenGrocery}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-emerald-600 px-5 text-sm font-extrabold text-white shadow-md transition-transform duration-150 hover:bg-emerald-700 active:scale-[0.98]"
              >
                <ShoppingBag className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{t.hub.browseSupermarketCta}</span>
                <ArrowRight
                  className="h-4 w-4 shrink-0 rtl:rotate-180"
                  aria-hidden="true"
                />
              </button>

              <button
                type="button"
                data-testid="dept-back-hub-btn"
                onClick={onOpenHub}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full border border-gray-200 bg-[#F8FAFC] px-5 text-xs font-bold text-slate-700 transition-transform duration-150 hover:bg-gray-100 active:scale-[0.98]"
              >
                <LayoutGrid
                  className="h-4 w-4 shrink-0 text-emerald-700"
                  aria-hidden="true"
                />
                <span>{t.hub.backToAllDepartments}</span>
              </button>
            </div>
          </section>
        )}
      </main>

      <ProductOptionsSheet
        product={optionsTarget?.product ?? null}
        language={language}
        onClose={() => setOptionsTarget(null)}
        onConfirm={handleConfirmOptions}
      />
    </>
  );
}
