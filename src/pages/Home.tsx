import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ChevronRight,
  Clock,
  RefreshCw,
  Truck,
  WifiOff,
  X,
} from 'lucide-react';
import { HighlightBadgeSvg } from '../components/icons/BrandIcons';
import { Category35Carousel } from '../components/Category35Carousel';
import { ClubCampaignBanners } from '../components/ClubCampaignBanners';
import { Daily250DealsStrip } from '../components/Daily250DealsStrip';
import { FastProductImage } from '../components/FastProductImage';
import { ProductCard } from '../components/ProductCard';
import { SavingsWalletCard } from '../components/SavingsWalletCard';
import { SponsoredBrandAdCard } from '../components/SponsoredBrandAdCard';
import { StreakCard } from '../components/StreakCard';
import { SupperMartClubCard } from '../components/SupperMartClubCard';
import {
  ExpandingPillSelector,
  type ExpandingPillOption,
} from '../components/ui/TactileControls';
import { useCartContext } from '../context/CartContext';
import { useSeasonalMask } from '../context/SeasonalMaskContext';
import { SeasonalMaskHeader } from '../components/seasonal/SeasonalMaskOverlay';
import { DEFAULT_HERO_BANNERS } from '../data/categories';
import type { TranslationDictionary } from '../i18n/translations';
import {
  buildFallbackSponsoredAds,
  chunkProductsWithSponsoredAds,
  resolveSponsoredAdProducts,
  sortProductsByDisplayPriority,
} from '../services/adRankingService';
import type {
  AsyncStatus,
  Banner,
  Category,
  ClubSettingsConfig,
  Language,
  OrderRecord,
  Product,
  ProductSection,
  RewardRulesConfig,
  SponsoredBrandAd,
  StoreSettings,
  StreakRecord,
  UserProfile,
  ZoneConfig,
} from '../types/grocery';
import {
  DEFAULT_REWARD_RULES,
  computeMonthlySavingsIqd,
} from '../utils/rewardEngine';
import {
  computeCardDiscount,
  formatFlashCountdown,
} from '../utils/storefrontCatalogLogic';

export interface HomePageProps {
  t: TranslationDictionary;
  language: Language;
  settings: StoreSettings;
  banners: Banner[];
  categories: Category[];
  allActiveProducts: Product[];
  orders: OrderRecord[];
  profile?: UserProfile | null;
  rewardRules?: RewardRulesConfig;
  clubConfig?: ClubSettingsConfig;
  cartSubtotalIqd?: number;
  pendingUpgradeTier?: 'gold' | 'platinum' | null;
  onAttachUpgradeToCart?: (tier: 'gold' | 'platinum') => void;
  onClearPendingUpgrade?: () => void;
  onStartOnboarding?: () => void;
  streak?: StreakRecord | null;
  activeZone?: ZoneConfig | null;
  selectedSection: 'all' | ProductSection;
  searchQuery: string;
  visibleProducts: Product[];
  status: AsyncStatus;
  isOnline: boolean;
  getQuantity: (productId: string) => number;
  onSearchChange: (value: string) => void;
  onSelectCategory: (categoryId: string) => void;
  onSelectSection: (section: 'all' | ProductSection) => void;
  onResetFilters: () => void;
  onRetry: () => void;
  onIncrement: (product: Product) => void;
  onDecrement: (product: Product) => void;
  onOpenDetail: (product: Product) => void;
  onOpenCategoriesGrid: () => void;
  onOpenCart?: () => void;
  sponsoredAds?: SponsoredBrandAd[];
  adInterval?: number;
}

const HOME_COPY = {
  ku: {
    flashTitle: 'داشکاندنە خێراکان',
    endsIn: 'کۆتایی دێت لە',
    shopByCategory: 'بەپێی بەش بکڕە',
    viewAll: 'هەمووی ببینە',
    allPill: 'هەموو',
    popularIn: (zone: string) => `باوترینەکان لە ${zone}`,
    weeklyBest: 'پڕفرۆشترینەکانی هەفتە',
    promoHeadline: 'پاشەکەوتی ڕاستەقینە + گەیاندنی بێبەرامبەر سەرووی ٢٠٬٠٠٠ دینار',
    promoCta: 'ئۆفەرەکان ببینە',
    searchPlaceholder: 'بگەڕێ بۆ شیر، تەماتە، نان، برنج...',
    searchResults: 'ئەنجامی گەڕان',
    clearFilter: 'گەڕانەوە بۆ سەرەتا',
    bannerCta: 'ئێستا بکڕە',
    masonryTitle: 'باشترین نرخەکان بۆ ئەمڕۆ',
  },
  ar: {
    flashTitle: 'عروض فلاش',
    endsIn: 'ينتهي خلال',
    shopByCategory: 'تسوّق حسب القسم',
    viewAll: 'عرض الكل',
    allPill: 'الكل',
    popularIn: (zone: string) => `الأكثر طلباً في ${zone}`,
    weeklyBest: 'الأكثر مبيعاً هذا الأسبوع',
    promoHeadline: 'توفير حقيقي + توصيل مجاني فوق 20,000 د.ع',
    promoCta: 'تصفح العروض',
    searchPlaceholder: 'ابحث عن حليب، طماطم، خبز، أرز...',
    searchResults: 'نتائج البحث',
    clearFilter: 'العودة للرئيسية',
    bannerCta: 'تسوّق الآن',
    masonryTitle: 'أفضل الأسعار اليوم في أربيل',
  },
  en: {
    flashTitle: 'FLASH DEALS',
    endsIn: 'Ends in',
    shopByCategory: 'Shop by Category',
    viewAll: 'View All',
    allPill: 'All',
    popularIn: (zone: string) => `Popular in ${zone}`,
    weeklyBest: 'Weekly Best Sellers',
    promoHeadline: 'Real savings + Free Delivery over 20,000 IQD',
    promoCta: 'Shop Deals',
    searchPlaceholder: 'Search milk, tomatoes, bread, rice...',
    searchResults: 'Search Results',
    clearFilter: 'Back to Home',
    bannerCta: 'Shop Now',
    masonryTitle: 'Today’s Lowest Erbil Prices',
  },
} as const;

type FeedSortId = 'featured' | 'deals' | 'low_price' | 'savings';

const FEED_SORT_LABELS: Record<Language, Record<FeedSortId, string>> = {
  ku: {
    featured: 'باشترینەکان',
    deals: 'داشکاندن',
    low_price: 'هەرزانترین',
    savings: 'زۆرترین پاشەکەوت',
  },
  ar: {
    featured: 'المميّز',
    deals: 'العروض',
    low_price: 'الأرخص',
    savings: 'أكبر توفير',
  },
  en: {
    featured: 'Featured',
    deals: 'Flash Deals',
    low_price: 'Lowest Price',
    savings: 'Best Savings',
  },
};

function getBannerTitle(banner: Banner, lang: Language): string {
  if (lang === 'ku') return banner.titleKu || banner.titleEn;
  if (lang === 'ar') return banner.titleAr || banner.titleEn;
  return banner.titleEn || banner.titleKu;
}

export function Home({
  t,
  language,
  settings,
  banners,
  categories,
  allActiveProducts,
  orders,
  profile = null,
  rewardRules = DEFAULT_REWARD_RULES,
  clubConfig,
  cartSubtotalIqd = 0,
  pendingUpgradeTier = null,
  onAttachUpgradeToCart,
  onClearPendingUpgrade,
  onStartOnboarding,
  streak = null,
  activeZone = null,
  selectedSection,
  searchQuery,
  visibleProducts,
  status,
  isOnline,
  getQuantity,
  onSelectCategory,
  onSelectSection,
  onResetFilters,
  onRetry,
  onIncrement,
  onDecrement,
  onOpenDetail,
  onOpenCategoriesGrid,
  onOpenCart,
  sponsoredAds = [],
  adInterval = 6,
}: HomePageProps) {
  const { dailyDealEval, remove: removeCartItem } = useCartContext();
  const {
    mask: seasonalMask,
    isDarkSurface: isSeasonalDarkSurface,
    isActiveForDepartment: isSeasonalMaskActiveFor,
  } = useSeasonalMask();
  const isGrocerySeasonalActive = isSeasonalMaskActiveFor('grocery');
  const isDarkSeasonalBackdrop = isGrocerySeasonalActive && isSeasonalDarkSurface;

  const dir = language === 'en' ? 'ltr' : 'rtl';
  const copy = HOME_COPY[language] ?? HOME_COPY.ku;

  const [isDesktopGrid, setIsDesktopGrid] = useState<boolean>(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(min-width: 1024px)').matches
      : false
  );
  const [countdown, setCountdown] = useState(() =>
    formatFlashCountdown(Date.now())
  );
  const [activeSlideIdx, setActiveSlideIdx] = useState(0);
  const [feedSort, setFeedSort] = useState<FeedSortId>('featured');
  const [activeBrandShowcase, setActiveBrandShowcase] = useState<{
    ad: SponsoredBrandAd;
    products: Product[];
  } | null>(null);
  const heroCarouselRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mq = window.matchMedia('(min-width: 1024px)');
    const onChange = (e: MediaQueryListEvent) => setIsDesktopGrid(e.matches);
    setIsDesktopGrid(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const feedSortOptions = useMemo<Array<ExpandingPillOption<FeedSortId>>>(() => {
    const labels = FEED_SORT_LABELS[language] ?? FEED_SORT_LABELS.en;
    return [
      { id: 'featured', label: labels.featured, dotColor: '#0B875B' },
      { id: 'deals', label: labels.deals, dotColor: '#C81E3A' },
      { id: 'low_price', label: labels.low_price, dotColor: '#0284c7' },
      { id: 'savings', label: labels.savings, dotColor: '#F59E0B' },
    ];
  }, [language]);

  // Live ticking countdown for Flash Deals
  useEffect(() => {
    const timer = window.setInterval(() => {
      setCountdown(formatFlashCountdown(Date.now()));
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const activeBanners = useMemo(() => {
    const filtered = banners.filter((b) => b.isActive !== false && b.imageUrl?.trim());
    return filtered.length > 0 ? filtered : DEFAULT_HERO_BANNERS;
  }, [banners]);

  // Auto-advance hero slideshow horizontally without hijacking vertical page scroll
  useEffect(() => {
    if (activeBanners.length <= 1) return;
    const timer = window.setInterval(() => {
      setActiveSlideIdx((prev) => {
        const next = (prev + 1) % activeBanners.length;
        const container = heroCarouselRef.current;
        const slide = container?.children[next] as HTMLElement | undefined;
        if (container && slide && typeof container.scrollBy === 'function') {
          const cRect = container.getBoundingClientRect();
          const sRect = slide.getBoundingClientRect();
          const delta =
            sRect.left + sRect.width / 2 - (cRect.left + cRect.width / 2);
          container.scrollBy({ left: delta, behavior: 'smooth' });
        }
        return next;
      });
    }, 4800);
    return () => window.clearInterval(timer);
  }, [activeBanners.length]);

  const scrollToSlide = (idx: number) => {
    setActiveSlideIdx(idx);
    const container = heroCarouselRef.current;
    const slide = container?.children[idx] as HTMLElement | undefined;
    if (container && slide && typeof container.scrollBy === 'function') {
      const cRect = container.getBoundingClientRect();
      const sRect = slide.getBoundingClientRect();
      const delta =
        sRect.left + sRect.width / 2 - (cRect.left + cRect.width / 2);
      container.scrollBy({ left: delta, behavior: 'smooth' });
    }
  };

  const zoneName = activeZone
    ? language === 'ku'
      ? activeZone.nameKu
      : language === 'ar'
        ? activeZone.nameAr
        : activeZone.nameEn
    : language === 'ku'
      ? 'عەنکاوە'
      : language === 'ar'
        ? 'عنكاوا'
        : 'Ankawa';

  const sourceProducts = useMemo(() => {
    const raw = allActiveProducts.length > 0 ? allActiveProducts : visibleProducts;
    const catOrderMap = new Map<string, number>();
    categories.forEach((cat, idx) => {
      catOrderMap.set(cat.id, typeof cat.sortOrder === 'number' ? cat.sortOrder : idx);
    });
    return sortProductsByDisplayPriority(raw, catOrderMap);
  }, [allActiveProducts, visibleProducts, categories]);

  const effectiveSponsoredAds = useMemo(() => {
    const activeLive = sponsoredAds.filter((ad) => ad.active);
    return activeLive.length > 0
      ? activeLive
      : buildFallbackSponsoredAds(sourceProducts);
  }, [sponsoredAds, sourceProducts]);

  const masonryFeedChunks = useMemo(() => {
    let activeList = sourceProducts.filter((p) => p.isActive);
    if (feedSort === 'deals') {
      const discounted = activeList.filter((p) => computeCardDiscount(p).showDiscount);
      activeList =
        discounted.length > 0
          ? [...discounted].sort(
              (a, b) =>
                computeCardDiscount(b).discountPercent -
                computeCardDiscount(a).discountPercent
            )
          : activeList;
    } else if (feedSort === 'low_price') {
      activeList = [...activeList].sort((a, b) => a.ourPrice - b.ourPrice);
    } else if (feedSort === 'savings') {
      activeList = [...activeList].sort((a, b) => {
        const saveA = Math.max(0, (a.referencePrice ?? a.marketPrice ?? a.ourPrice) - a.ourPrice);
        const saveB = Math.max(0, (b.referencePrice ?? b.marketPrice ?? b.ourPrice) - b.ourPrice);
        return saveB - saveA;
      });
    }
    const effectiveInterval = isDesktopGrid && adInterval === 6 ? 8 : adInterval;
    const activeSlice = activeList.slice(0, 24);
    return chunkProductsWithSponsoredAds(
      activeSlice,
      effectiveSponsoredAds,
      effectiveInterval,
      'grocery'
    );
  }, [
    sourceProducts,
    effectiveSponsoredAds,
    adInterval,
    isDesktopGrid,
    feedSort,
  ]);

  const flashDeals = useMemo(() => {
    const discounted = sourceProducts.filter(
      (p) => p.isActive && p.inStock !== false && computeCardDiscount(p).showDiscount
    );
    const sorted = [...discounted].sort((a, b) => {
      const aDeal = a.showInDeals || a.section === 'deals' ? 1 : 0;
      const bDeal = b.showInDeals || b.section === 'deals' ? 1 : 0;
      if (aDeal !== bDeal) return bDeal - aDeal;
      return computeCardDiscount(b).discountPercent - computeCardDiscount(a).discountPercent;
    });
    return sorted.slice(0, 10);
  }, [sourceProducts]);

  const popularProducts = useMemo(() => {
    const list = sourceProducts.filter(
      (p) => p.isActive && p.inStock !== false && (p.showInPopular || p.section === 'popular')
    );
    return (list.length >= 4 ? list : sourceProducts.filter((p) => p.isActive)).slice(0, 10);
  }, [sourceProducts]);

  const weeklyBestProducts = useMemo(() => {
    const flashSet = new Set(flashDeals.slice(0, 4).map((p) => p.id));
    const list = sourceProducts.filter(
      (p) => p.isActive && p.inStock !== false && !flashSet.has(p.id)
    );
    return list.slice(0, 10);
  }, [flashDeals, sourceProducts]);

  const savedThisMonthIqd = useMemo(
    () => computeMonthlySavingsIqd(orders),
    [orders]
  );

  const streakCompleted =
    streak?.completedOrders ?? streak?.completedOrdersInWindow ?? 0;

  const isFilteredView =
    searchQuery.trim().length > 0 || selectedSection !== 'all';

  return (
    <main
      dir={dir}
      data-testid="grocery-home-page"
      className="w-full space-y-4 pt-0 pb-6 sm:space-y-5"
    >
      {/* Layer 1: PNG Snow Awning + Left/Right Pine Garlands (Top layer gently kissing top edge of hero promo photos) */}
      {isGrocerySeasonalActive && (
        <div
          className={`pointer-events-none relative z-30 -mx-3 sm:-mx-6 lg:-mx-8 ${
            !isFilteredView && status !== 'loading' && status !== 'error'
              ? '-mb-[30px] sm:-mb-[40px] lg:-mb-[46px]'
              : ''
          }`}
        >
          <SeasonalMaskHeader mask={seasonalMask} language={language} />
        </div>
      )}

      {/* Offline / Store Closed Status Banners */}
      {!isOnline && (
        <div
          role="status"
          className="flex items-center gap-2.5 rounded-xl border border-[#F2DEC0] bg-[#FEF9EE] px-4 py-3 text-xs font-semibold text-[#8C5B12]"
        >
          <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{t.storefront.offlineBanner}</span>
        </div>
      )}

      {!settings.isStoreOpen && (
        <div
          role="alert"
          className="rounded-2xl border border-[#F0C9C4] bg-[#FDF2F0] p-4 text-start"
        >
          <div className="flex items-center gap-2 text-sm font-bold text-[#9A2E20]">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{t.storefront.storeClosedTitle}</span>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-[#7F291E]">
            {t.storefront.storeClosedBody}
          </p>
        </div>
      )}

      {/* Loading / Error States */}
      {status === 'loading' ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-56 animate-pulse rounded-[18px] bg-white/75" />
            ))}
          </div>
        </div>
      ) : status === 'error' ? (
        <div className="rounded-2xl border border-slate-200 bg-white px-6 py-12 text-center">
          <h2 className="font-display text-lg font-bold text-slate-900">
            {t.storefront.loadErrorTitle}
          </h2>
          <p className="mt-1.5 text-sm text-slate-500">{t.storefront.loadErrorBody}</p>
          <button
            type="button"
            onClick={onRetry}
            className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#0B875B] px-5 text-sm font-bold text-white hover:bg-[#096E4A]"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>{t.storefront.retry}</span>
          </button>
        </div>
      ) : isFilteredView ? (
        /* Instant Search or Section Filter Results Grid */
        <section data-testid="home-filtered-results" className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2
              className={`font-display text-sm font-extrabold sm:text-base ${
                isDarkSeasonalBackdrop ? 'text-white' : 'text-[#123A2A]'
              }`}
            >
              {searchQuery.trim()
                ? `${copy.searchResults}: "${searchQuery.trim()}"`
                : selectedSection === 'deals'
                  ? copy.flashTitle
                  : t.storefront.sections[selectedSection]}
            </h2>
            <div className="flex items-center gap-2">
              <span
                className={`text-xs font-semibold tabular-nums ${
                  isDarkSeasonalBackdrop ? 'text-white/80' : 'text-slate-500'
                }`}
              >
                {visibleProducts.length} {t.storefront.itemsCount}
              </span>
              <button
                type="button"
                onClick={onResetFilters}
                className={`inline-flex h-8 cursor-pointer items-center gap-1 rounded-full px-3 text-[11px] font-bold active:scale-95 ${
                  isDarkSeasonalBackdrop
                    ? 'bg-white text-[#123A2A]'
                    : 'bg-[#123A2A] text-white'
                }`}
              >
                <X className="h-3 w-3" aria-hidden="true" />
                <span>{copy.clearFilter}</span>
              </button>
            </div>
          </div>

          {visibleProducts.length === 0 ? (
            <div className="rounded-2xl border border-[#EAE2D2] bg-white px-6 py-12 text-center">
              <p className="font-display text-base font-bold text-slate-900">
                {t.storefront.emptyTitle}
              </p>
              <p className="mt-1 text-xs text-slate-500">{t.storefront.emptyBody}</p>
              <button
                type="button"
                onClick={onResetFilters}
                className="mt-4 min-h-[40px] rounded-full bg-[#0B875B] px-5 text-xs font-bold text-white hover:bg-[#096E4A]"
              >
                {copy.clearFilter}
              </button>
            </div>
          ) : (
            <div
              data-testid="home-filtered-masonry"
              className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-4"
            >
              {visibleProducts.map((product, idx) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  categories={categories}
                  quantity={getQuantity(product.id)}
                  language={language}
                  t={t}
                  layout="supermarket"
                  masonryIndex={idx}
                  onIncrement={onIncrement}
                  onDecrement={onDecrement}
                  onOpenDetail={onOpenDetail}
                />
              ))}
            </div>
          )}
        </section>
      ) : (
        <>
          {/* 1. HERO SLIDESHOW WITH SIDE PEEKS */}
          <section aria-label="Featured promotions" className="relative z-10 -mx-3 sm:mx-0">
            <div
              ref={heroCarouselRef}
              data-testid="home-hero-slideshow"
              className="flex snap-x snap-mandatory gap-2.5 overflow-x-auto no-scrollbar px-5 sm:gap-3.5 sm:px-0"
            >
              {activeBanners.map((banner, idx) => {
                const title = getBannerTitle(banner, language);
                return (
                  <button
                    key={banner.id}
                    type="button"
                    data-testid={`hero-slide-${idx}`}
                    onClick={() => {
                      if (banner.linkCategoryId) {
                        onSelectCategory(banner.linkCategoryId);
                      } else {
                        onSelectSection('deals');
                      }
                    }}
                    className="group relative aspect-[16/8] w-[88%] flex-shrink-0 snap-center overflow-hidden rounded-2xl bg-emerald-950 text-start shadow-sm sm:w-[76%] lg:w-[62%]"
                  >
                    <FastProductImage
                      src={banner.imageUrl}
                      fallbackSrc="/banners/banner-deals.png"
                      alt={title}
                      priority={idx === 0}
                      className="absolute inset-0 h-full w-full"
                      imgClassName="h-full w-full object-cover object-center transition-transform duration-500 group-hover:scale-[1.03]"
                    />
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/25 to-transparent"
                    />
                    <div className="relative z-10 flex h-full flex-col justify-end p-4 sm:p-6">
                      <h2 className="max-w-[78%] font-display text-sm font-extrabold leading-snug text-white drop-shadow-xs sm:text-xl">
                        {title}
                      </h2>
                      <span className="mt-2 inline-flex w-fit items-center gap-1 rounded-full bg-white px-3 py-1 text-[11px] font-extrabold text-[#0B875B] shadow-xs">
                        <span>{copy.bannerCta}</span>
                        <ChevronRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {activeBanners.length > 1 && (
              <div className="mt-2.5 flex items-center justify-center gap-1.5">
                {activeBanners.map((banner, idx) => (
                  <button
                    key={banner.id}
                    type="button"
                    aria-label={`Slide ${idx + 1}`}
                    onClick={() => scrollToSlide(idx)}
                    className={`h-1.5 rounded-full transition-all ${
                      activeSlideIdx === idx
                        ? 'w-5 bg-[#0B875B]'
                        : 'w-1.5 bg-slate-300 hover:bg-slate-400'
                    }`}
                  />
                ))}
              </div>
            )}
          </section>

          {/* 2. FLASH DEALS SHELF (Festive red scalloped wave bar, compact, single-line header + countdown + see all) */}
          {flashDeals.length > 0 && (
            <section
              data-testid="flash-deals-shelf"
              aria-labelledby="flash-deals-heading"
              className="-mx-3 sm:mx-0"
            >
              <div className="overflow-hidden leading-none text-[#DC2626]">
                <svg
                  viewBox="0 0 1200 28"
                  preserveAspectRatio="none"
                  className="block h-3 w-full fill-current sm:h-3.5"
                  aria-hidden="true"
                >
                  <path d="M0,28 L0,16 Q25,0 50,16 T100,16 T150,16 T200,16 T250,16 T300,16 T350,16 T400,16 T450,16 T500,16 T550,16 T600,16 T650,16 T700,16 T750,16 T800,16 T850,16 T900,16 T950,16 T1000,16 T1050,16 T1100,16 T1150,16 T1200,16 L1200,28 Z" />
                </svg>
              </div>

              <div className="bg-[#DC2626] pt-1.5 pb-2.5 sm:px-4 sm:pt-2 sm:pb-3">
                <div
                  data-testid="flash-deals-header-row"
                  className="mb-2 flex flex-nowrap items-center justify-between gap-1.5 px-3 sm:px-0"
                >
                  <div className="flex min-w-0 items-center gap-1.5 text-white">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/20 text-white">
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.1"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                        className="h-3.5 w-3.5"
                      >
                        <path d="M12.6 2.8c.4 3.4-1.6 5.2-2.9 6.6-1.4 1.5-2.2 3-2.2 5a4.5 4.5 0 0 0 9 0c0-2.6-1.4-4.7-2.6-6.2-.2 1.6-1.1 2.7-2.1 3.1.9-2.8 1.5-5.6.8-8.5Z" />
                      </svg>
                    </span>
                    <h2
                      id="flash-deals-heading"
                      className="truncate font-display text-[13px] font-extrabold tracking-tight text-white sm:text-[15px]"
                    >
                      {copy.flashTitle}
                    </h2>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
                    <span
                      data-testid="flash-deals-countdown"
                      className="inline-flex items-center gap-1 rounded-full bg-black/25 px-2 py-0.5 text-[10.5px] font-extrabold whitespace-nowrap text-white tabular-nums sm:px-2.5 sm:text-[11px]"
                    >
                      <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
                      <span className="hidden sm:inline">{copy.endsIn}</span>
                      <bdi dir="ltr" className="font-extrabold">
                        {countdown}
                      </bdi>
                    </span>
                    <button
                      type="button"
                      data-testid="flash-deals-view-all-btn"
                      onClick={() => onSelectSection('deals')}
                      className="inline-flex items-center gap-0.5 text-[11px] font-extrabold whitespace-nowrap text-white/95 hover:text-white sm:text-xs"
                    >
                      <span>{copy.viewAll}</span>
                      <ChevronRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <div className="flex items-stretch snap-x snap-mandatory gap-2 overflow-x-auto no-scrollbar px-3 sm:gap-2.5 sm:px-0">
                  {flashDeals.map((product) => (
                    <div
                      key={product.id}
                      className="w-[37%] min-w-[130px] max-w-[146px] flex-shrink-0 snap-start sm:w-[154px] sm:max-w-[154px]"
                    >
                      <ProductCard
                        product={product}
                        categories={categories}
                        quantity={getQuantity(product.id)}
                        language={language}
                        t={t}
                        layout="supermarket"
                        onIncrement={onIncrement}
                        onDecrement={onDecrement}
                        onOpenDetail={onOpenDetail}
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div className="overflow-hidden leading-none text-[#DC2626]">
                <svg
                  viewBox="0 0 1200 28"
                  preserveAspectRatio="none"
                  className="block h-3 w-full rotate-180 fill-current sm:h-3.5"
                  aria-hidden="true"
                >
                  <path d="M0,28 L0,16 Q25,0 50,16 T100,16 T150,16 T200,16 T250,16 T300,16 T350,16 T400,16 T450,16 T500,16 T550,16 T600,16 T650,16 T700,16 T750,16 T800,16 T850,16 T900,16 T950,16 T1000,16 T1050,16 T1100,16 T1150,16 T1200,16 L1200,28 Z" />
                </svg>
              </div>
            </section>
          )}

          {/* 3. SHOP BY CATEGORY SLIDER (Matching scalloped wave edges blending softly into seasonal backdrop) */}
          <section
            data-testid="shop-by-category-section"
            aria-labelledby="shop-by-category-heading"
            className="-mx-3 sm:mx-0"
          >
            <div className="overflow-hidden leading-none text-white">
              <svg
                viewBox="0 0 1200 28"
                preserveAspectRatio="none"
                className="block h-3 w-full fill-current sm:h-3.5"
                aria-hidden="true"
              >
                <path d="M0,28 L0,16 Q25,0 50,16 T100,16 T150,16 T200,16 T250,16 T300,16 T350,16 T400,16 T450,16 T500,16 T550,16 T600,16 T650,16 T700,16 T750,16 T800,16 T850,16 T900,16 T950,16 T1000,16 T1050,16 T1100,16 T1150,16 T1200,16 L1200,28 Z" />
              </svg>
            </div>

            <div className="space-y-1.5 bg-white py-1.5 sm:px-4 sm:py-2">
              <div className="flex items-center justify-between gap-2 px-3 sm:px-0">
                <h2
                  id="shop-by-category-heading"
                  className="font-display text-[13px] font-extrabold text-[#123A2A] sm:text-sm"
                >
                  {copy.shopByCategory}
                </h2>
                <button
                  type="button"
                  data-testid="home-view-all-categories-btn"
                  onClick={onOpenCategoriesGrid}
                  className="inline-flex min-h-[30px] items-center gap-0.5 text-[11px] font-extrabold text-[#0B875B] hover:text-[#096E4A]"
                >
                  <span>{copy.viewAll}</span>
                  <ChevronRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
                </button>
              </div>

              <Category35Carousel
                categories={categories}
                language={language}
                onSelectCategory={onSelectCategory}
              />
            </div>

            <div className="overflow-hidden leading-none text-white">
              <svg
                viewBox="0 0 1200 28"
                preserveAspectRatio="none"
                className="block h-3 w-full rotate-180 fill-current sm:h-3.5"
                aria-hidden="true"
              >
                <path d="M0,28 L0,16 Q25,0 50,16 T100,16 T150,16 T200,16 T250,16 T300,16 T350,16 T400,16 T450,16 T500,16 T550,16 T600,16 T650,16 T700,16 T750,16 T800,16 T850,16 T900,16 T950,16 T1000,16 T1050,16 T1100,16 T1150,16 T1200,16 L1200,28 Z" />
              </svg>
            </div>
          </section>

          {/* 4. PRIMARY 2-COLUMN SLEEK SUPERMARKET PRODUCT GRID + INTERLEAVED BROCHURE SPONSORED ADS */}
          {sourceProducts.length > 0 && (
            <section
              data-testid="home-masonry-feed"
              aria-labelledby="home-masonry-heading"
              className="relative space-y-3.5"
            >
              {activeBrandShowcase && (
                <div
                  data-testid="brand-showcase-filter-panel"
                  className="relative z-10 space-y-3 rounded-2xl border border-[#EAE2D2] bg-white/95 p-3.5 shadow-md"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      {activeBrandShowcase.ad.logoUrl ? (
                        <img
                          src={activeBrandShowcase.ad.logoUrl}
                          alt={activeBrandShowcase.ad.brandName}
                          className="h-8 w-8 rounded-lg border border-emerald-200 bg-white object-cover"
                        />
                      ) : null}
                      <div className="min-w-0">
                        <p className="truncate text-xs font-black text-emerald-950">
                          {activeBrandShowcase.ad.brandName}
                        </p>
                        <p className="truncate text-[11px] font-semibold text-[#0B875B]">
                          {language === 'ku'
                            ? activeBrandShowcase.ad.headlineKu || activeBrandShowcase.ad.headlineEn
                            : language === 'ar'
                              ? activeBrandShowcase.ad.headlineAr || activeBrandShowcase.ad.headlineEn
                              : activeBrandShowcase.ad.headlineEn}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveBrandShowcase(null)}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-stone-100 text-stone-700 hover:bg-stone-200"
                      aria-label={copy.clearFilter}
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                    {activeBrandShowcase.products.map((product, idx) => (
                      <ProductCard
                        key={`brand-showcase-${product.id}`}
                        product={product}
                        categories={categories}
                        quantity={getQuantity(product.id)}
                        language={language}
                        t={t}
                        layout="supermarket"
                        masonryIndex={idx}
                        onIncrement={onIncrement}
                        onDecrement={onDecrement}
                        onOpenDetail={onOpenDetail}
                      />
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-4">
                {masonryFeedChunks.map((chunk, chunkIdx) => {
                  const adProducts = chunk.adAfter
                    ? resolveSponsoredAdProducts(chunk.adAfter, sourceProducts, 4)
                    : [];
                  const baseIdx = chunkIdx * Math.max(4, adInterval);
                  return (
                    <div key={`masonry-chunk-${chunkIdx}`} className="space-y-4">
                      <div
                        data-testid={chunkIdx === 0 ? 'supermarket-primary-grid' : undefined}
                        className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-4"
                      >
                        {chunk.products.map((product, idx) => (
                          <ProductCard
                            key={`masonry-${product.id}`}
                            product={product}
                            categories={categories}
                            quantity={getQuantity(product.id)}
                            language={language}
                            t={t}
                            layout="supermarket"
                            masonryIndex={baseIdx + idx}
                            onIncrement={onIncrement}
                            onDecrement={onDecrement}
                            onOpenDetail={onOpenDetail}
                          />
                        ))}
                      </div>

                      {chunk.adAfter && adProducts.length > 0 && (
                        <SponsoredBrandAdCard
                          ad={chunk.adAfter}
                          allProducts={sourceProducts}
                          language={language}
                          departmentId="grocery"
                          getQuantity={getQuantity}
                          onIncrement={onIncrement}
                          onOpenDetail={onOpenDetail}
                          onShopBrand={(ad, matched) => {
                            const fullBrandSet = resolveSponsoredAdProducts(
                              ad,
                              sourceProducts,
                              24
                            );
                            setActiveBrandShowcase({
                              ad,
                              products: fullBrandSet.length > 0 ? fullBrandSet : matched,
                            });
                          }}
                        />
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Quick Sort Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-2">
                  <HighlightBadgeSvg
                    className={`h-4 w-4 ${
                      isDarkSeasonalBackdrop ? 'text-amber-300' : 'text-[#0B875B]'
                    }`}
                  />
                  <h2
                    id="home-masonry-heading"
                    className={`font-display text-sm font-extrabold sm:text-base ${
                      isDarkSeasonalBackdrop ? 'text-white' : 'text-[#123A2A]'
                    }`}
                  >
                    {copy.masonryTitle}
                  </h2>
                </div>
                <ExpandingPillSelector
                  data-testid="home-feed-sort-selector"
                  options={feedSortOptions}
                  value={feedSort}
                  onChange={setFeedSort}
                  ariaLabel="Sort and filter products"
                />
              </div>
            </section>
          )}

          {/* 4.5 GROWTH CAMPAIGNS */}
          <ClubCampaignBanners
            language={language}
            profile={profile}
            clubConfig={clubConfig}
            cartSubtotalIqd={cartSubtotalIqd}
            onStartOnboarding={onStartOnboarding}
            onOpenCart={onOpenCart}
          />

          {/* 4.6 TODAY'S 250 IQD BASKET DEALS */}
          <Daily250DealsStrip
            language={language}
            products={sourceProducts}
            dailyDealEval={dailyDealEval}
            getQuantity={getQuantity}
            onAddDeal={onIncrement}
            onRemoveDeal={removeCartItem}
            onOpenDetail={onOpenDetail}
          />

          {/* 4. CURATED SHELF: POPULAR IN [ZONE] */}
          {popularProducts.length > 0 && (
            <section
              data-testid="home-popular-shelf"
              aria-labelledby="home-popular-heading"
              className="-mx-3 space-y-2.5 sm:mx-0"
            >
              <div className="flex items-center justify-between gap-2 px-3 sm:px-0">
                <div className="flex items-center gap-2">
                  <HighlightBadgeSvg
                    className={`h-4 w-4 ${
                      isDarkSeasonalBackdrop ? 'text-amber-300' : 'text-[#0B875B]'
                    }`}
                  />
                  <h2
                    id="home-popular-heading"
                    className={`font-display text-base font-extrabold sm:text-lg ${
                      isDarkSeasonalBackdrop ? 'text-white' : 'text-[#123A2A]'
                    }`}
                  >
                    {copy.popularIn(zoneName)}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectSection('popular')}
                  className={`inline-flex min-h-[44px] items-center gap-0.5 text-xs font-bold ${
                    isDarkSeasonalBackdrop
                      ? 'text-emerald-200 hover:text-white'
                      : 'text-[#0B875B] hover:text-[#096E4A]'
                  }`}
                >
                  <span>{copy.viewAll}</span>
                  <ChevronRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
                </button>
              </div>

              <div className="flex items-stretch snap-x snap-mandatory gap-2.5 overflow-x-auto no-scrollbar px-3 pb-1 sm:px-0">
                {popularProducts.map((product) => (
                  <div
                    key={product.id}
                    className="w-[42%] min-w-[144px] flex-shrink-0 snap-start sm:w-[176px]"
                  >
                    <ProductCard
                      product={product}
                      categories={categories}
                      quantity={getQuantity(product.id)}
                      language={language}
                      t={t}
                      layout="supermarket"
                      onIncrement={onIncrement}
                      onDecrement={onDecrement}
                      onOpenDetail={onOpenDetail}
                    />
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* 5. FREE-DELIVERY PROMO BAR */}
          <section
            data-testid="free-delivery-promo-bar"
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-gradient-to-r from-[#EF4438] to-[#DC2626] px-4 py-3.5 text-white shadow-sm"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/20">
                <Truck className="h-5 w-5" aria-hidden="true" />
              </span>
              <p className="font-display text-xs font-extrabold leading-snug sm:text-sm">
                {copy.promoHeadline}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onSelectSection('deals')}
              className="min-h-[36px] shrink-0 rounded-full bg-white px-3.5 text-xs font-extrabold text-[#DC2626] shadow-xs transition-transform hover:bg-red-50 active:scale-95"
            >
              {copy.promoCta}
            </button>
          </section>

          {/* 6. CURATED SHELF: WEEKLY BEST SELLERS */}
          {weeklyBestProducts.length > 0 && (
            <section
              data-testid="home-weekly-best-shelf"
              aria-labelledby="home-weekly-best-heading"
              className="-mx-3 space-y-2.5 sm:mx-0"
            >
              <div className="flex items-center justify-between gap-2 px-3 sm:px-0">
                <h2
                  id="home-weekly-best-heading"
                  className={`font-display text-base font-extrabold sm:text-lg ${
                    isDarkSeasonalBackdrop ? 'text-white' : 'text-[#123A2A]'
                  }`}
                >
                  {copy.weeklyBest}
                </h2>
              </div>

              <div className="flex items-stretch snap-x snap-mandatory gap-2.5 overflow-x-auto no-scrollbar px-3 pb-1 sm:px-0">
                {weeklyBestProducts.map((product) => (
                  <div
                    key={product.id}
                    className="w-[42%] min-w-[144px] flex-shrink-0 snap-start sm:w-[176px]"
                  >
                    <ProductCard
                      product={product}
                      categories={categories}
                      quantity={getQuantity(product.id)}
                      language={language}
                      t={t}
                      layout="supermarket"
                      onIncrement={onIncrement}
                      onDecrement={onDecrement}
                      onOpenDetail={onOpenDetail}
                    />
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* 7. SUPPERMART CLUB CARD, CASH BANK WALLET & LOYALTY STREAK */}
          <div className="space-y-3 pt-1">
            <SupperMartClubCard
              language={language}
              profile={profile}
              clubConfig={clubConfig}
              pendingUpgradeTier={pendingUpgradeTier}
              onAttachUpgradeToCart={onAttachUpgradeToCart}
              onClearPendingUpgrade={onClearPendingUpgrade}
              compact
            />

            <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
              <div className="lg:col-span-7">
                <SavingsWalletCard
                  language={language}
                  savedThisMonthIqd={savedThisMonthIqd}
                  walletBalanceIqd={Math.max(0, Math.round(profile?.walletBalance ?? 0))}
                  pendingCashbackIqd={Math.max(0, Math.round(profile?.pendingCashback ?? 0))}
                  walletExpiresAtMs={profile?.walletExpiresAtMs ?? null}
                  walletEntries={profile?.walletEntries}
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
          </div>
        </>
      )}
    </main>
  );
}
