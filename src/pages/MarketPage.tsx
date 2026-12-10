import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CalendarClock,
  ClipboardList,
  Heart,
  LayoutGrid,
  MapPin,
  RefreshCw,
  RotateCcw,
  Sparkles,
  WifiOff,
} from 'lucide-react';
import { DepartmentHeroBanner } from '../components/DepartmentHeroBanner';
import { ProductCard } from '../components/ProductCard';
import { SavingsWalletCard } from '../components/SavingsWalletCard';
import { StreakCard } from '../components/StreakCard';
import { getNameByLang } from '../i18n/format';
import type { TranslationDictionary } from '../i18n/translations';
import type {
  AsyncStatus,
  Banner,
  Category,
  Language,
  OrderRecord,
  Product,
  ProductSection,
  RewardRulesConfig,
  StoreSettings,
  StreakRecord,
  UserProfile,
  ZoneConfig,
} from '../types/grocery';
import {
  buildForYouFeed,
  computePreviouslyOrderedMap,
} from '../utils/forYouLogic';
import {
  DEFAULT_REWARD_RULES,
  computeBuyAgainProducts,
  computeMonthlySavingsIqd,
  isSalaryWeekActive,
  selectCappedDealBadgeIds,
} from '../utils/rewardEngine';

interface MarketPageProps {
  t: TranslationDictionary;
  language: Language;
  settings: StoreSettings;
  banners: Banner[];
  categories: Category[];
  allActiveProducts: Product[];
  orders: OrderRecord[];
  favoriteIds: string[];
  profile?: UserProfile | null;
  rewardRules?: RewardRulesConfig;
  streak?: StreakRecord | null;
  activeZone?: ZoneConfig | null;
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
  onOpenCart?: () => void;
}

const DISCOVERY_PAGE_SIZE = 16;

const MARKET_PRO_COPY = {
  ku: {
    heroTitle: 'سوپەرمارکێتی ڕۆژانە',
    heroSub: 'پێداویستی تازە بە نرخی گونجاو — گەیاندنی خێرا بۆ دەرگای ماڵت',
    flashKicker: 'ئۆفەری تایبەت',
    flashHeadline: 'داشکاندنی ڕاستەقینە و گەیاندنی بێبەرامبەر لە ٢٠٬٠٠٠ د.ع',
    flashCta: 'ئۆفەرەکان ببینە',
    buyAgainTitle: 'دووبارە کڕینەوە',
    buyAgainSub: 'شتە دڵخوازەکانت بە یەک کرتە',
    popularZoneTitle: (zone: string) => `باوترینەکان لە ${zone}`,
    salaryTitle: 'پاکێجی مووچە — خواردنی مانگانە بە نرخی تایبەت',
    salaryBody: 'پێداویستییەکانی چێشتخانە پێکەوە بکڕە و ١٬٥٠٠ د.ع بانکی کاش وەربگرە!',
    salaryCta: 'ئۆفەرەکان ببینە',
    allLabel: 'هەمووی',
    listsBtn: 'لیستەکانم',
    allCatsBtn: 'هەموو بەشەکان',
  },
  ar: {
    heroTitle: 'سوبرماركت يومي طازج',
    heroSub: 'احتياجات البيت بأسعار حقيقية وتوصيل سريع حتى باب منزلك',
    flashKicker: 'عروض اليوم الموثّقة',
    flashHeadline: 'تخفيضات حقيقية وتوصيل مجاني فوق 20,000 د.ع',
    flashCta: 'تصفح العروض',
    buyAgainTitle: 'اشترِ مجدداً',
    buyAgainSub: 'مشترياتك المكررة بضغطة واحدة',
    popularZoneTitle: (zone: string) => `الأكثر طلباً في ${zone}`,
    salaryTitle: 'صندوق المؤونة الشهري — عروض أسبوع الراتب',
    salaryBody: 'جهّز مطبخك للشهر واحصل على +1,500 د.ع كاش بنك وتوصيل مجاني!',
    salaryCta: 'عروض التوفير',
    allLabel: 'الكل',
    listsBtn: 'قوائمي',
    allCatsBtn: 'كل الأقسام',
  },
  en: {
    heroTitle: 'Daily Fresh Grocery',
    heroSub: 'Honest Erbil prices & fast doorstep delivery with Cash Bank rewards',
    flashKicker: 'Verified Flash Deals',
    flashHeadline: 'Real savings + Free Delivery over 20,000 IQD',
    flashCta: 'Shop Deals',
    buyAgainTitle: 'Buy Again',
    buyAgainSub: 'Your past favorites in one tap',
    popularZoneTitle: (zone: string) => `Popular in ${zone}`,
    salaryTitle: 'Salary-Week Pantry Box Offers',
    salaryBody: 'Stock your pantry for the month & unlock Free Delivery + 1,500 IQD Cash Bank.',
    salaryCta: 'View Pantry Deals',
    allLabel: 'All',
    listsBtn: 'My Lists',
    allCatsBtn: 'All Categories',
  },
} as const;

export function MarketPage({
  t,
  language,
  settings,
  categories,
  allActiveProducts,
  orders,
  favoriteIds,
  profile = null,
  rewardRules = DEFAULT_REWARD_RULES,
  streak = null,
  activeZone = null,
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
  onOpenCart,
}: MarketPageProps) {
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const discoverySentinelRef = useRef<HTMLDivElement | null>(null);
  const [discoveryLimit, setDiscoveryLimit] = useState(DISCOVERY_PAGE_SIZE);

  const mc = MARKET_PRO_COPY[language] ?? MARKET_PRO_COPY.ku;

  const isForYouMode =
    selectedCategoryId === 'all' &&
    selectedSection === 'all' &&
    !searchQuery.trim();

  const sourceProducts = useMemo(
    () => (allActiveProducts.length > 0 ? allActiveProducts : visibleProducts),
    [allActiveProducts, visibleProducts]
  );

  const cappedDealIds = useMemo(
    () => selectCappedDealBadgeIds(sourceProducts),
    [sourceProducts]
  );

  const orderedMap = useMemo(
    () => computePreviouslyOrderedMap(orders),
    [orders]
  );

  const buyAgainProducts = useMemo(
    () => computeBuyAgainProducts(orders, sourceProducts, 10),
    [orders, sourceProducts]
  );

  const popularZoneProducts = useMemo(() => {
    const zoneId = activeZone?.id || profile?.zoneId;
    const matching = zoneId
      ? sourceProducts.filter(
          (p) =>
            p.isActive &&
            p.inStock &&
            (!p.zoneId || p.zoneId === zoneId) &&
            (p.showInPopular || p.section === 'popular')
        )
      : [];
    const fallback = sourceProducts.filter(
      (p) => p.isActive && p.inStock && (p.showInPopular || p.section === 'popular')
    );
    return (matching.length >= 4 ? matching : fallback).slice(0, 8);
  }, [activeZone?.id, profile?.zoneId, sourceProducts]);

  const savedThisMonthIqd = useMemo(
    () => computeMonthlySavingsIqd(orders),
    [orders]
  );

  const salaryWeekActive = useMemo(
    () => isSalaryWeekActive(profile?.salaryDay),
    [profile?.salaryDay]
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

  useEffect(() => {
    if (isForYouMode) {
      setDiscoveryLimit(DISCOVERY_PAGE_SIZE);
    }
  }, [isForYouMode]);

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
  const zoneLabel = activeZone
    ? language === 'ku'
      ? activeZone.nameKu
      : language === 'ar'
        ? activeZone.nameAr
        : activeZone.nameEn
    : language === 'ku'
      ? 'هەولێر'
      : language === 'ar'
        ? 'أربيل'
        : 'Erbil';

  const sectionTabs: Array<{ id: 'all' | ProductSection; label: string }> = [
    { id: 'all', label: t.storefront.sections.all },
    { id: 'deals', label: t.storefront.sections.deals },
    { id: 'popular', label: t.storefront.sections.popular },
    { id: 'new', label: t.storefront.sections.new },
  ];

  const streakCompleted =
    streak?.completedOrders ?? streak?.completedOrdersInWindow ?? 0;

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

      {/* Pro Curved Hero Banner + Overlapping Floating Search + 4-Col Pastel Tiles + Coral Red Flash Deals Spotlight */}
      <DepartmentHeroBanner
        departmentId="grocery"
        language={language}
        title={mc.heroTitle}
        subtitle={mc.heroSub}
        searchQuery={searchQuery}
        onSearchChange={onSearchChange}
        searchPlaceholder={t.storefront.searchPlaceholder}
        clearSearchLabel={t.storefront.clearSearch}
        categories={categories}
        selectedCategoryId={selectedCategoryId}
        onSelectCategory={onSelectCategory}
        allLabel={mc.allLabel}
        spotlight={{
          variant: 'flash',
          kicker: mc.flashKicker,
          headline: mc.flashHeadline,
          ctaLabel: mc.flashCta,
          onCtaClick: () => {
            onSelectCategory('all');
            onSelectSection('deals');
          },
        }}
      />

      {/* Compact Section Tabs + Lists & Categories Shortcuts */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
          {sectionTabs.map((tab) => {
            const active = selectedSection === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectSection(tab.id)}
                className={`min-h-[38px] shrink-0 rounded-xl px-3.5 text-xs font-extrabold transition-colors active:scale-95 ${
                  active
                    ? 'bg-emerald-600 text-white shadow-2xs'
                    : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onOpenQuickList}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-xs font-bold text-emerald-800 hover:bg-emerald-100 active:scale-95"
          >
            <ClipboardList className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{mc.listsBtn}</span>
          </button>
          <button
            type="button"
            onClick={onOpenCategoriesGrid}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-50 active:scale-95"
          >
            <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{mc.allCatsBtn}</span>
          </button>
        </div>
      </div>

      {/* Subcategory Filter Bar when a parent category is selected */}
      {selectedCategory && selectedCategory.subcategories.length > 0 && (
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          <button
            type="button"
            onClick={() => onSelectSubcategory('all')}
            className={`min-h-[36px] shrink-0 rounded-xl px-3 text-xs font-bold ${
              selectedSubcategoryId === 'all'
                ? 'bg-slate-900 text-white'
                : 'border border-slate-200 bg-white text-slate-600'
            }`}
          >
            {mc.allLabel}
          </button>
          {selectedCategory.subcategories.map((sub) => (
            <button
              key={sub.id}
              type="button"
              onClick={() => onSelectSubcategory(sub.id)}
              className={`min-h-[36px] shrink-0 rounded-xl px-3 text-xs font-bold ${
                selectedSubcategoryId === sub.id
                  ? 'bg-slate-900 text-white'
                  : 'border border-slate-200 bg-white text-slate-600'
              }`}
            >
              {getNameByLang(sub, language)}
            </button>
          ))}
        </div>
      )}

      {/* Savings Wallet Card + 3-Order Streak + Salary-Week Banner (visible on home feed) */}
      {isForYouMode && (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <SavingsWalletCard
              language={language}
              savedThisMonthIqd={savedThisMonthIqd}
              walletBalanceIqd={Math.max(0, Math.round(profile?.walletBalance ?? 0))}
              pendingCashbackIqd={Math.max(0, Math.round(profile?.pendingCashback ?? 0))}
              walletExpiresAtMs={profile?.walletExpiresAtMs ?? null}
              onUseOnNextOrder={onOpenCart}
              compact
            />
          </div>
          <div className="lg:col-span-5">
            <StreakCard
              language={language}
              completedOrders={streakCompleted}
              targetOrders={rewardRules.streakTargetOrders}
              windowDays={rewardRules.streakWindowDays}
              bonusIqd={rewardRules.streakBonusIqd || rewardRules.streakRewardIqd}
            />
          </div>
        </div>
      )}

      {isForYouMode && salaryWeekActive && (
        <section
          data-testid="salary-week-pantry-banner"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-gradient-to-r from-amber-50 via-yellow-50 to-emerald-50 p-4 shadow-2xs"
        >
          <div className="flex min-w-0 items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white shadow-xs">
              <CalendarClock className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="font-display text-sm font-extrabold text-slate-900">
                {mc.salaryTitle}
              </h2>
              <p className="mt-0.5 text-xs text-slate-600">{mc.salaryBody}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onSelectSection('deals')}
            className="min-h-[40px] shrink-0 rounded-xl bg-slate-900 px-4 text-xs font-extrabold text-white hover:bg-slate-800 active:scale-95"
          >
            {mc.salaryCta}
          </button>
        </section>
      )}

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
              <div className="aspect-square w-full animate-pulse rounded-xl bg-[#ECEFEA]" />
              <div className="mt-3 h-3 w-1/3 animate-pulse rounded bg-[#ECEFEA]" />
              <div className="mt-2 h-4 w-4/5 animate-pulse rounded bg-[#ECEFEA]" />
              <div className="mt-4 h-9 w-full animate-pulse rounded-xl bg-[#ECEFEA]" />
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
          {/* Horizontal "Buy Again" Strip for Returning Customers */}
          {buyAgainProducts.length > 0 && (
            <section
              data-testid="buy-again-strip"
              aria-labelledby="buy-again-heading"
              className="space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div>
                    <h2
                      id="buy-again-heading"
                      className="font-display text-sm font-extrabold text-slate-900 sm:text-base"
                    >
                      {mc.buyAgainTitle}
                    </h2>
                    <p className="text-[11px] text-slate-500">{mc.buyAgainSub}</p>
                  </div>
                </div>
              </div>

              <div className="flex snap-x gap-2.5 overflow-x-auto no-scrollbar pb-1">
                {buyAgainProducts.map((product) => (
                  <div key={product.id} className="w-[162px] shrink-0 snap-start sm:w-[184px]">
                    <ProductCard
                      product={product}
                      categories={categories}
                      quantity={getQuantity(product.id)}
                      language={language}
                      t={t}
                      isFavorite={isFavorite(product.id)}
                      orderedCount={orderedMap.get(product.id)?.orderCount ?? 0}
                      allowDealBadge={cappedDealIds.has(product.id)}
                      onToggleFavorite={onToggleFavorite}
                      onIncrement={onIncrement}
                      onDecrement={onDecrement}
                      onOpenDetail={onOpenDetail}
                    />
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Popular in Your Zone Strip */}
          {popularZoneProducts.length > 0 && (
            <section
              data-testid="popular-zone-strip"
              aria-labelledby="popular-zone-heading"
              className="space-y-2.5"
            >
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-sky-700">
                  <MapPin className="h-4 w-4" aria-hidden="true" />
                </span>
                <h2
                  id="popular-zone-heading"
                  className="font-display text-sm font-extrabold text-slate-900 sm:text-base"
                >
                  {mc.popularZoneTitle(zoneLabel)}
                </h2>
              </div>

              <div className="flex snap-x gap-2.5 overflow-x-auto no-scrollbar pb-1">
                {popularZoneProducts.map((product) => (
                  <div key={product.id} className="w-[162px] shrink-0 snap-start sm:w-[184px]">
                    <ProductCard
                      product={product}
                      categories={categories}
                      quantity={getQuantity(product.id)}
                      language={language}
                      t={t}
                      isFavorite={isFavorite(product.id)}
                      orderedCount={orderedMap.get(product.id)?.orderCount ?? 0}
                      allowDealBadge={cappedDealIds.has(product.id)}
                      onToggleFavorite={onToggleFavorite}
                      onIncrement={onIncrement}
                      onDecrement={onDecrement}
                      onOpenDetail={onOpenDetail}
                    />
                  </div>
                ))}
              </div>
            </section>
          )}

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
                    allowDealBadge={cappedDealIds.has(item.product.id)}
                    onToggleFavorite={onToggleFavorite}
                    onIncrement={onIncrement}
                    onDecrement={onDecrement}
                    onOpenDetail={onOpenDetail}
                  />
                ))}
              </div>
            </section>
          )}

          {/* Discovery Section */}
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
                    allowDealBadge={cappedDealIds.has(product.id)}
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
                allowDealBadge={cappedDealIds.has(product.id)}
                onToggleFavorite={onToggleFavorite}
                onIncrement={onIncrement}
                onDecrement={onDecrement}
                onOpenDetail={onOpenDetail}
              />
            ))}
          </div>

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
