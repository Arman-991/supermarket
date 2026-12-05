import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Heart, RefreshCw, Sparkles, WifiOff } from 'lucide-react';
import { CatalogToolbar } from '../components/CatalogToolbar';
import { HeroBanner } from '../components/HeroBanner';
import { ProductCard } from '../components/ProductCard';
import type { TranslationDictionary } from '../i18n/translations';
import type {
  AsyncStatus,
  Banner,
  Category,
  Language,
  OrderRecord,
  Product,
  ProductSection,
  StoreSettings,
} from '../types/grocery';
import {
  buildForYouFeed,
  computePreviouslyOrderedMap,
} from '../utils/forYouLogic';

interface MarketPageProps {
  t: TranslationDictionary;
  language: Language;
  settings: StoreSettings;
  banners: Banner[];
  categories: Category[];
  allActiveProducts: Product[];
  orders: OrderRecord[];
  favoriteIds: string[];
  selectedCategory: Category | null;
  selectedCategoryId: string;
  selectedSubcategoryId: string;
  selectedSection: 'all' | ProductSection;
  searchQuery: string;
  visibleProducts: Product[];
  status: AsyncStatus;
  hasMore: boolean;
  loadingMore: boolean;
  isOnline: boolean;
  getQuantity: (productId: string) => number;
  isFavorite: (productId: string) => boolean;
  onToggleFavorite: (productId: string) => void;
  onSearchChange: (value: string) => void;
  onSelectCategory: (categoryId: string) => void;
  onSelectSubcategory: (subcategoryId: string) => void;
  onSelectSection: (section: 'all' | ProductSection) => void;
  onResetFilters: () => void;
  onLoadMore: () => void;
  onRetry: () => void;
  onIncrement: (product: Product) => void;
  onDecrement: (product: Product) => void;
  onOpenDetail: (product: Product) => void;
  onOpenCategoriesGrid: () => void;
  onOpenQuickList: () => void;
}

const DISCOVERY_PAGE_SIZE = 16;

export function MarketPage({
  t,
  language,
  settings,
  banners,
  categories,
  allActiveProducts,
  orders,
  favoriteIds,
  selectedCategory,
  selectedCategoryId,
  selectedSubcategoryId,
  selectedSection,
  searchQuery,
  visibleProducts,
  status,
  hasMore,
  loadingMore,
  isOnline,
  getQuantity,
  isFavorite,
  onToggleFavorite,
  onSearchChange,
  onSelectCategory,
  onSelectSubcategory,
  onSelectSection,
  onResetFilters,
  onLoadMore,
  onRetry,
  onIncrement,
  onDecrement,
  onOpenDetail,
  onOpenCategoriesGrid,
  onOpenQuickList,
}: MarketPageProps) {
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const discoverySentinelRef = useRef<HTMLDivElement | null>(null);
  const [discoveryLimit, setDiscoveryLimit] = useState(DISCOVERY_PAGE_SIZE);

  const isForYouMode =
    selectedCategoryId === 'all' &&
    selectedSection === 'all' &&
    !searchQuery.trim();

  const sourceProducts = useMemo(
    () => (allActiveProducts.length > 0 ? allActiveProducts : visibleProducts),
    [allActiveProducts, visibleProducts]
  );

  const orderedMap = useMemo(
    () => computePreviouslyOrderedMap(orders),
    [orders]
  );

  const forYouFeed = useMemo(
    () =>
      buildForYouFeed({
        allProducts: sourceProducts,
        orders,
        favoriteIds,
      }),
    [favoriteIds, orders, sourceProducts]
  );

  const visibleDiscoveryItems = useMemo(
    () => forYouFeed.discoveryItems.slice(0, discoveryLimit),
    [discoveryLimit, forYouFeed.discoveryItems]
  );
  const hasMoreDiscovery =
    forYouFeed.discoveryItems.length > visibleDiscoveryItems.length;

  // Reset discovery batch size when returning to For You mode
  useEffect(() => {
    if (isForYouMode) {
      setDiscoveryLimit(DISCOVERY_PAGE_SIZE);
    }
  }, [isForYouMode]);

  // Infinite scroll for filtered product feed
  useEffect(() => {
    if (isForYouMode || !hasMore || loadingMore) return;
    const node = sentinelRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          onLoadMore();
        }
      },
      { rootMargin: '260px 0px' }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMore, isForYouMode, loadingMore, onLoadMore]);

  // Infinite scroll for For You discovery section
  useEffect(() => {
    if (!isForYouMode || !hasMoreDiscovery) return;
    const node = discoverySentinelRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setDiscoveryLimit((prev) => prev + DISCOVERY_PAGE_SIZE);
        }
      },
      { rootMargin: '260px 0px' }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMoreDiscovery, isForYouMode]);

  const feedSwapKey = `${selectedCategoryId}:${selectedSubcategoryId}:${selectedSection}:${searchQuery.trim() ? 'q' : 'all'}`;

  return (
    <main className="w-full space-y-4 pt-3 sm:space-y-5 sm:pt-5">
      {/* Offline Banner */}
      {!isOnline && (
        <div
          role="status"
          className="flex items-center gap-2.5 rounded-xl border border-[#F2DEC0] bg-[#FEF9EE] px-4 py-3 text-xs font-semibold text-[#8C5B12] sm:text-sm"
        >
          <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{t.storefront.offlineBanner}</span>
        </div>
      )}

      {/* Store Closed Banner */}
      {!settings.isStoreOpen && (
        <div
          role="alert"
          className="rounded-2xl border border-[#F0C9C4] bg-[#FDF2F0] p-4 text-start"
        >
          <div className="flex items-center gap-2 text-sm font-bold text-[#9A2E20]">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{t.storefront.storeClosedTitle}</span>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-[#7F291E] sm:text-sm">
            {t.storefront.storeClosedBody}
          </p>
        </div>
      )}

      {/* Hero Banners */}
      <HeroBanner
        t={t}
        language={language}
        banners={banners}
        settings={settings}
        onSelectCategory={onSelectCategory}
      />

      {/* Search, Quick List, Sections, Horizontal Peeking Category Slider & Active Category Bar */}
      <CatalogToolbar
        t={t}
        language={language}
        categories={categories}
        homeSections={settings.homeSections}
        lowBandwidthMode={Boolean(settings.lowBandwidthCategorySvgOnly)}
        selectedCategory={selectedCategory}
        selectedCategoryId={selectedCategoryId}
        selectedSubcategoryId={selectedSubcategoryId}
        selectedSection={selectedSection}
        searchQuery={searchQuery}
        visibleCount={visibleProducts.length}
        isForYouMode={isForYouMode}
        onSearchChange={onSearchChange}
        onSelectCategory={onSelectCategory}
        onSelectSubcategory={onSelectSubcategory}
        onSelectSection={onSelectSection}
        onOpenCategoriesGrid={onOpenCategoriesGrid}
        onOpenQuickList={onOpenQuickList}
      />

      {/* Product Feed States */}
      {status === 'loading' ? (
        <div
          aria-busy="true"
          className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 xl:grid-cols-5"
        >
          {Array.from({ length: 10 }).map((_, idx) => (
            <div
              key={idx}
              className="overflow-hidden rounded-2xl border border-gray-200/80 bg-white p-2.5"
            >
              <div className="aspect-[4/3] w-full animate-pulse rounded-xl bg-[#ECEFEA]" />
              <div className="mt-3 h-3 w-1/3 animate-pulse rounded bg-[#ECEFEA]" />
              <div className="mt-2 h-4 w-4/5 animate-pulse rounded bg-[#ECEFEA]" />
              <div className="mt-4 h-12 w-full animate-pulse rounded-xl bg-[#ECEFEA]" />
            </div>
          ))}
        </div>
      ) : status === 'error' ? (
        <div className="rounded-2xl border border-[#E5E7E4] bg-white px-6 py-12 text-center">
          <h2 className="font-display text-lg font-bold text-[#141A15]">
            {t.storefront.loadErrorTitle}
          </h2>
          <p className="mt-1.5 text-sm text-[#566058]">
            {t.storefront.loadErrorBody}
          </p>
          <button
            type="button"
            onClick={onRetry}
            className="mt-5 inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-[#15663C] px-5 text-sm font-semibold text-white hover:bg-[#105230]"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>{t.storefront.retry}</span>
          </button>
        </div>
      ) : isForYouMode ? (
        <div
          key="home-for-you-feed"
          data-testid="home-for-you-feed"
          className="animate-feed-swap space-y-5"
        >
          {/* Returning / Favorited Customer Section */}
          {forYouFeed.hasPersonalItems && (
            <section
              data-testid="home-personal-section"
              aria-labelledby="for-you-personal-heading"
              className="space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
                    <Heart className="h-4 w-4 fill-current" aria-hidden="true" />
                  </span>
                  <h2
                    id="for-you-personal-heading"
                    className="font-display text-sm font-extrabold leading-snug text-[#141A15] sm:text-base"
                  >
                    {t.categoriesPage.forYouSectionHeader}
                  </h2>
                </div>
                <span className="shrink-0 rounded-full bg-green-50 px-2.5 py-0.5 text-[11px] font-bold text-green-700 tabular-nums">
                  {forYouFeed.personalItems.length}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 xl:grid-cols-5">
                {forYouFeed.personalItems.map((item) => (
                  <ProductCard
                    key={item.product.id}
                    product={item.product}
                    categories={categories}
                    quantity={getQuantity(item.product.id)}
                    language={language}
                    t={t}
                    isFavorite={item.isFavorite}
                    orderedCount={item.orderCount}
                    onToggleFavorite={onToggleFavorite}
                    onIncrement={onIncrement}
                    onDecrement={onDecrement}
                    onOpenDetail={onOpenDetail}
                  />
                ))}
              </div>
            </section>
          )}

          {/* Discovery Section: More Popular Items (returning) OR Popular & Today's Deals (new user) */}
          {visibleDiscoveryItems.length > 0 ? (
            <section
              data-testid="home-discovery-section"
              aria-labelledby="for-you-discovery-heading"
              className="space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-green-50 text-green-700">
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <h2
                    id="for-you-discovery-heading"
                    className="font-display text-sm font-extrabold leading-snug text-[#141A15] sm:text-base"
                  >
                    {forYouFeed.hasPersonalItems
                      ? t.categoriesPage.morePopularHeader
                      : t.categoriesPage.popularDealsHeader}
                  </h2>
                </div>
                <span className="shrink-0 text-[11px] font-medium text-gray-500 tabular-nums">
                  {forYouFeed.discoveryItems.length} {t.storefront.itemsCount}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 xl:grid-cols-5">
                {visibleDiscoveryItems.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    categories={categories}
                    quantity={getQuantity(product.id)}
                    language={language}
                    t={t}
                    isFavorite={isFavorite(product.id)}
                    orderedCount={orderedMap.get(product.id)?.orderCount ?? 0}
                    onToggleFavorite={onToggleFavorite}
                    onIncrement={onIncrement}
                    onDecrement={onDecrement}
                    onOpenDetail={onOpenDetail}
                  />
                ))}
              </div>

              <div
                ref={discoverySentinelRef}
                className="flex flex-col items-center pt-3"
              >
                {hasMoreDiscovery ? (
                  <button
                    type="button"
                    onClick={() =>
                      setDiscoveryLimit((prev) => prev + DISCOVERY_PAGE_SIZE)
                    }
                    className="min-h-[46px] rounded-xl border border-[#D4DAD2] bg-white px-6 text-sm font-semibold text-[#141A15] transition-colors hover:border-[#15663C] hover:text-[#15663C]"
                  >
                    {t.storefront.loadMore}
                  </button>
                ) : (
                  <p className="text-xs font-medium text-[#78827A]">
                    {t.storefront.endOfCatalog}
                  </p>
                )}
              </div>
            </section>
          ) : (
            !forYouFeed.hasPersonalItems && (
              <div className="rounded-2xl border border-[#E5E7E4] bg-white px-6 py-12 text-center">
                <h2 className="font-display text-lg font-bold text-[#141A15]">
                  {t.storefront.emptyTitle}
                </h2>
                <p className="mt-1.5 text-sm text-[#566058]">
                  {t.storefront.emptyBody}
                </p>
              </div>
            )
          )}
        </div>
      ) : visibleProducts.length === 0 ? (
        <div
          key={`${feedSwapKey}:empty`}
          data-testid="home-empty-category"
          className="animate-feed-swap rounded-2xl border border-[#E5E7E4] bg-white px-6 py-12 text-center"
        >
          <h2 className="font-display text-lg font-bold text-[#141A15]">
            {selectedCategory
              ? t.categoriesPage.emptyCategoryTitle
              : t.storefront.emptyTitle}
          </h2>
          <p className="mt-1.5 text-sm text-[#566058]">
            {selectedCategory
              ? t.categoriesPage.emptyCategoryBody
              : t.storefront.emptyBody}
          </p>
          <button
            type="button"
            data-testid="home-empty-reset-btn"
            onClick={onResetFilters}
            className="mt-5 min-h-[48px] rounded-xl bg-green-600 px-5 text-sm font-bold text-white transition-transform duration-100 hover:bg-green-700 active:scale-95"
          >
            {selectedCategory
              ? t.categoriesPage.emptyCategoryJumpAll
              : t.storefront.resetFilters}
          </button>
        </div>
      ) : (
        <div
          key={feedSwapKey}
          data-testid="home-filtered-feed"
          className="animate-feed-swap"
        >
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 xl:grid-cols-5">
            {visibleProducts.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                categories={categories}
                quantity={getQuantity(product.id)}
                language={language}
                t={t}
                isFavorite={isFavorite(product.id)}
                orderedCount={orderedMap.get(product.id)?.orderCount ?? 0}
                onToggleFavorite={onToggleFavorite}
                onIncrement={onIncrement}
                onDecrement={onDecrement}
                onOpenDetail={onOpenDetail}
              />
            ))}
          </div>

          {/* Endless Scroll Sentinel + Load More Button */}
          <div ref={sentinelRef} className="flex flex-col items-center pt-4">
            {hasMore ? (
              <button
                type="button"
                disabled={loadingMore}
                onClick={onLoadMore}
                className="min-h-[48px] rounded-xl border border-[#D4DAD2] bg-white px-6 text-sm font-semibold text-[#141A15] transition-colors hover:border-[#15663C] hover:text-[#15663C] disabled:opacity-60"
              >
                {loadingMore ? t.storefront.loadingMore : t.storefront.loadMore}
              </button>
            ) : (
              <p className="text-xs font-medium text-[#78827A]">
                {t.storefront.endOfCatalog}
              </p>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
