import { useMemo, useRef, useState } from 'react';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import type { AddWithOptionsInput } from '../../context/CartContext';
import {
  DEFAULT_ERBIL_RESTAURANT_DISHES,
  DEFAULT_RESTAURANT_IN_FEED_ADS,
  DEFAULT_RESTAURANT_TOP_SLIDES,
} from '../../data/restaurantSeedData';
import {
  incrementSponsoredAdMetric,
  resolveSponsoredAdProducts,
} from '../../services/adRankingService';
import type {
  CustomerCardMembership,
  Language,
  Product,
  RestaurantPriorityFilter,
  SponsoredBrandAd,
  StoreMasterConfig,
  UserProfile,
} from '../../types/grocery';
import {
  chunkRestaurantDishesWithAds,
  filterAndSortRestaurantDishes,
  mergeRestaurantCatalog,
  resolveRestaurantInFeedAds,
  resolveRestaurantTopSliderAds,
  type RestaurantCravingSelection,
} from '../../utils/restaurantLogic';
import { RestaurantCravingPrompt } from './RestaurantCravingPrompt';
import {
  RestaurantDishDetailSheet,
  type RestaurantQuickOrderPayload,
} from './RestaurantDishDetailSheet';
import { RestaurantFoodCard } from './RestaurantFoodCard';
import { RestaurantHeroAds } from './RestaurantHeroAds';
import { RestaurantSponsoredAdCard } from './RestaurantSponsoredAdCard';

interface RestaurantDepartmentViewProps {
  products: Product[];
  sponsoredAds: SponsoredBrandAd[];
  language: Language;
  profile: UserProfile | null;
  storeConfig: StoreMasterConfig;
  activeMembership: CustomerCardMembership | null;
  quickOrderSubmitting: boolean;
  getQuantity: (productId: string) => number;
  onIncrement: (product: Product) => void;
  onDecrement: (product: Product) => void;
  onAddWithOptions: (product: Product, options: AddWithOptionsInput) => void;
  onQuickOrderNow: (payload: RestaurantQuickOrderPayload) => Promise<boolean>;
  onJumpToCartCheckout: (product: Product, options: AddWithOptionsInput) => void;
}

const VIEW_COPY = {
  ku: {
    searchPlaceholder: 'گەڕان بۆ کەباب، بەرگەر، پیتزا، چێشتخانە...',
    filters: 'فلتەرەکان',
    showingRestaurant: 'مێنووی چێشتخانە:',
    emptyTitle: 'هیچ خواردنێک نەدۆزرایەوە',
    emptySubtitle: 'فلتەرەکان بگۆڕە یان هەموو خواردنەکان پیشان بدە.',
    showAll: 'پیشاندانی هەموو خواردنەکان',
  },
  ar: {
    searchPlaceholder: 'ابحث عن كباب، برغر، بيتزا، مطعم...',
    filters: 'الفلاتر',
    showingRestaurant: 'قائمة المطعم:',
    emptyTitle: 'لم يتم العثور على أطباق مطابقة',
    emptySubtitle: 'جرّب تغيير الفلاتر أو عرض جميع الأطباق.',
    showAll: 'عرض جميع الأطباق',
  },
  en: {
    searchPlaceholder: 'Search kebab, burger, pizza, restaurant...',
    filters: 'Filters',
    showingRestaurant: 'Restaurant menu:',
    emptyTitle: 'No matching dishes found',
    emptySubtitle: 'Try adjusting your craving filter or reset to see all dishes.',
    showAll: 'Show All Dishes',
  },
} as const;

export function RestaurantDepartmentView({
  products,
  sponsoredAds,
  language,
  profile,
  storeConfig,
  activeMembership,
  quickOrderSubmitting,
  getQuantity,
  onIncrement,
  onDecrement,
  onAddWithOptions,
  onQuickOrderNow,
  onJumpToCartCheckout,
}: RestaurantDepartmentViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCraving, setSelectedCraving] =
    useState<RestaurantCravingSelection>('all');
  const [selectedPriority, setSelectedPriority] =
    useState<RestaurantPriorityFilter | null>(null);
  const [sponsorRestaurant, setSponsorRestaurant] = useState<string | null>(null);
  const [selectedDish, setSelectedDish] = useState<Product | null>(null);
  const cravingSectionRef = useRef<HTMLDivElement | null>(null);

  const copy = VIEW_COPY[language];

  // Seamless fallback to 12 authentic Erbil restaurant dishes when live catalog has < 6 items
  const allRestaurantDishes = useMemo(
    () => mergeRestaurantCatalog(products, DEFAULT_ERBIL_RESTAURANT_DISHES),
    [products]
  );

  // Top auto-sliding promo banners (Firestore `top_slider` ads -> 3 default Erbil slides)
  const topSlides = useMemo(
    () => resolveRestaurantTopSliderAds(sponsoredAds, DEFAULT_RESTAURANT_TOP_SLIDES),
    [sponsoredAds]
  );

  // In-feed sponsored restaurant ads (Firestore `in_feed` ads -> 2 default Erbil showcases)
  const inFeedAds = useMemo(
    () => resolveRestaurantInFeedAds(sponsoredAds, DEFAULT_RESTAURANT_IN_FEED_ADS),
    [sponsoredAds]
  );

  // Live filtered & sorted dishes
  const filteredDishes = useMemo(
    () =>
      filterAndSortRestaurantDishes(allRestaurantDishes, {
        craving: selectedCraving,
        priority: selectedPriority,
        searchQuery,
        sponsorRestaurant,
      }),
    [allRestaurantDishes, searchQuery, selectedCraving, selectedPriority, sponsorRestaurant]
  );

  // Exact 6-item chunking with Sponsored Restaurant Ads injected after every 6 items
  const feedChunks = useMemo(
    () =>
      chunkRestaurantDishesWithAds(
        filteredDishes,
        inFeedAds,
        storeConfig.restaurantAdInterval ?? 6
      ),
    [filteredDishes, inFeedAds, storeConfig.restaurantAdInterval]
  );

  const activeFilterCount =
    (selectedCraving !== 'all' ? 1 : 0) +
    (selectedPriority !== null ? 1 : 0) +
    (sponsorRestaurant ? 1 : 0);

  const handleResetAllFilters = () => {
    setSelectedCraving('all');
    setSelectedPriority(null);
    setSponsorRestaurant(null);
    setSearchQuery('');
  };

  const handleSelectTopSlide = (ad: SponsoredBrandAd) => {
    void incrementSponsoredAdMetric(ad.id, 'clicks');
    const linked = resolveSponsoredAdProducts(ad, allRestaurantDishes, 1);
    if (linked.length > 0) {
      setSelectedDish(linked[0]);
      return;
    }
    if (ad.brandName) {
      setSponsorRestaurant(ad.brandName);
    }
  };

  const handleFilterSponsorRestaurant = (ad: SponsoredBrandAd) => {
    setSelectedCraving('all');
    setSponsorRestaurant(ad.brandName);
  };

  const handleScrollToFilters = () => {
    cravingSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div
      data-testid="restaurant-department-view"
      className="relative min-h-[100dvh] w-full bg-[#0B0F0E] pt-[env(safe-area-inset-top)] text-[#F8FAFC]"
    >
      {/* 3D Spatial Recessed Canvas Wrapper: gently scales down when Dish Detail Sheet opens */}
      <div
        data-testid="restaurant-spatial-canvas"
        data-sheet-open={selectedDish ? 'true' : 'false'}
        className={`mx-auto min-h-[100dvh] w-full max-w-[1280px] origin-top pb-28 transition-all duration-300 ease-out ${
          selectedDish
            ? 'pointer-events-none scale-[0.93] overflow-hidden rounded-t-[28px] opacity-60'
            : 'scale-100 opacity-100'
        }`}
      >
        {/* 1. Compact Slim Dark Translucent Top Search Strip (NO green bar, NO bell, NO duplicate logo) */}
        <div
          data-testid="restaurant-top-search-strip"
          className="sticky top-0 z-30 border-b border-white/[0.06] bg-[#0B0F0E]/90 px-3.5 pb-2 pt-2.5 backdrop-blur-xl"
        >
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                data-testid="restaurant-search-input"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={copy.searchPlaceholder}
                className="min-h-[44px] w-full rounded-full border border-white/[0.09] bg-[#141A18] pe-9 ps-10 text-sm text-[#F8FAFC] placeholder:text-[#94A3B8] focus:border-[#059669] focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute end-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-slate-400 hover:bg-white/10 hover:text-white"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>

            <button
              type="button"
              data-testid="restaurant-filters-toggle-btn"
              onClick={handleScrollToFilters}
              className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-xs font-bold transition-colors ${
                activeFilterCount > 0
                  ? 'border-[#059669]/60 bg-[#1E2925] text-[#34D399]'
                  : 'border-white/[0.09] bg-[#141A18] text-slate-200 hover:border-white/20'
              }`}
            >
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
              <span className="whitespace-nowrap">{copy.filters}</span>
              {activeFilterCount > 0 && (
                <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#059669] px-1 text-[10px] font-black text-white tabular-nums">
                  {activeFilterCount}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* 2. Top Auto-Sliding Promo Ads Carousel */}
        <RestaurantHeroAds
          slides={topSlides}
          language={language}
          onSelectSlide={handleSelectTopSlide}
        />

        {/* 3. Opening Quick Craving Question Widget */}
        <div ref={cravingSectionRef}>
          <RestaurantCravingPrompt
            language={language}
            selectedCraving={selectedCraving}
            selectedPriority={selectedPriority}
            sponsorRestaurant={sponsorRestaurant}
            onSelectCraving={setSelectedCraving}
            onSelectPriority={setSelectedPriority}
            onResetAll={handleResetAllFilters}
          />
        </div>

        {/* Active Sponsor Restaurant Filter Strip */}
        {sponsorRestaurant && (
          <div
            data-testid="restaurant-active-sponsor-filter"
            className="mx-3.5 mt-3 flex items-center justify-between rounded-2xl border border-[#059669]/40 bg-[#16241F] px-3.5 py-2 text-xs"
          >
            <div className="flex items-center gap-1.5 truncate">
              <span className="text-slate-400">{copy.showingRestaurant}</span>
              <span className="truncate font-extrabold text-[#34D399]">
                {sponsorRestaurant}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setSponsorRestaurant(null)}
              aria-label="Clear restaurant filter"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-slate-200 hover:bg-white/20"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* 4 & 5. Big Food Photo Grid (2-col mobile, 3-col tablet, 4-col desktop) + Every-6-Items Sponsored Restaurant Ad */}
        {feedChunks.length === 0 ? (
          <div
            data-testid="restaurant-empty-state"
            className="mx-3.5 mt-5 rounded-[22px] border border-white/[0.08] bg-[#141A18] p-8 text-center"
          >
            <p className="font-display text-base font-extrabold text-white">
              {copy.emptyTitle}
            </p>
            <p className="mt-1 text-xs text-slate-400">{copy.emptySubtitle}</p>
            <button
              type="button"
              onClick={handleResetAllFilters}
              className="mt-4 inline-flex min-h-[44px] items-center justify-center rounded-full bg-[#059669] px-5 text-xs font-extrabold text-white hover:bg-[#10B981]"
            >
              {copy.showAll}
            </button>
          </div>
        ) : (
          <div data-testid="restaurant-dishes-feed" className="mt-3.5">
            {feedChunks.map((chunk) => (
              <div key={chunk.chunkIndex}>
                <div className="grid grid-cols-2 gap-3 px-3.5 sm:grid-cols-3 lg:grid-cols-4">
                  {chunk.dishes.map((dish) => (
                    <RestaurantFoodCard
                      key={dish.id}
                      dish={dish}
                      quantity={getQuantity(dish.id)}
                      language={language}
                      onOpenDetail={setSelectedDish}
                      onQuickAdd={onIncrement}
                      onDecrement={onDecrement}
                    />
                  ))}
                </div>

                {chunk.adAfter && (
                  <RestaurantSponsoredAdCard
                    ad={chunk.adAfter}
                    dishes={resolveSponsoredAdProducts(
                      chunk.adAfter,
                      allRestaurantDishes,
                      3
                    )}
                    language={language}
                    getQuantity={getQuantity}
                    onQuickAdd={onIncrement}
                    onOpenDish={setSelectedDish}
                    onFilterRestaurant={handleFilterSponsorRestaurant}
                  />
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 6. 3D Native Bottom Sheet for Full Dish Details & Easy Order */}
      {selectedDish && (
        <RestaurantDishDetailSheet
          dish={selectedDish}
          language={language}
          profile={profile}
          storeConfig={storeConfig}
          activeMembership={activeMembership}
          quickOrderSubmitting={quickOrderSubmitting}
          onClose={() => setSelectedDish(null)}
          onAddToBasket={onAddWithOptions}
          onQuickOrderNow={onQuickOrderNow}
          onJumpToCartCheckout={onJumpToCartCheckout}
        />
      )}
    </div>
  );
}
