import { findCategoryByIdOrAlias } from '../data/categories';
import type { TranslationDictionary } from '../i18n/translations';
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
import { CategoryView } from './CategoryView';
import { Home } from './Home';

interface MarketPageProps {
  t: TranslationDictionary;
  language: Language;
  settings: StoreSettings;
  logoTextUrl?: string;
  banners: Banner[];
  categories: Category[];
  allActiveProducts: Product[];
  orders: OrderRecord[];
  favoriteIds: string[];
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
  sponsoredAds?: SponsoredBrandAd[];
  adInterval?: number;
}

/**
 * Grocery Storefront container:
 * - Renders `CategoryView` when any category is selected (from the 3.5-item slider or hero banners).
 * - Renders the main `Home` grocery storefront otherwise.
 */
export function MarketPage({
  t,
  language,
  settings,
  logoTextUrl,
  banners,
  categories,
  allActiveProducts,
  orders,
  profile,
  rewardRules,
  clubConfig,
  cartSubtotalIqd,
  pendingUpgradeTier,
  onAttachUpgradeToCart,
  onClearPendingUpgrade,
  onStartOnboarding,
  streak,
  activeZone,
  selectedCategory,
  selectedCategoryId,
  selectedSection,
  searchQuery,
  visibleProducts,
  status,
  isOnline,
  getQuantity,
  onSearchChange,
  onSelectCategory,
  onSelectSection,
  onResetFilters,
  onRetry,
  onIncrement,
  onDecrement,
  onOpenDetail,
  onOpenCategoriesGrid,
  onOpenCart,
  sponsoredAds,
  adInterval,
}: MarketPageProps) {
  const resolvedCategory =
    selectedCategory ??
    findCategoryByIdOrAlias(categories, selectedCategoryId);

  if (resolvedCategory) {
    return (
      <CategoryView
        t={t}
        language={language}
        categories={categories}
        activeCategory={resolvedCategory}
        allProducts={allActiveProducts}
        logoTextUrl={logoTextUrl}
        getQuantity={getQuantity}
        onSelectCategory={onSelectCategory}
        onBack={() => onSelectCategory('all')}
        onIncrement={onIncrement}
        onDecrement={onDecrement}
        onOpenDetail={onOpenDetail}
      />
    );
  }

  return (
    <Home
      t={t}
      language={language}
      settings={settings}
      banners={banners}
      categories={categories}
      allActiveProducts={allActiveProducts}
      orders={orders}
      profile={profile}
      rewardRules={rewardRules}
      clubConfig={clubConfig}
      cartSubtotalIqd={cartSubtotalIqd}
      pendingUpgradeTier={pendingUpgradeTier}
      onAttachUpgradeToCart={onAttachUpgradeToCart}
      onClearPendingUpgrade={onClearPendingUpgrade}
      onStartOnboarding={onStartOnboarding}
      streak={streak}
      activeZone={activeZone}
      selectedSection={selectedSection}
      searchQuery={searchQuery}
      visibleProducts={visibleProducts}
      status={status}
      isOnline={isOnline}
      getQuantity={getQuantity}
      onSearchChange={onSearchChange}
      onSelectCategory={onSelectCategory}
      onSelectSection={onSelectSection}
      onResetFilters={onResetFilters}
      onRetry={onRetry}
      onIncrement={onIncrement}
      onDecrement={onDecrement}
      onOpenDetail={onOpenDetail}
      onOpenCategoriesGrid={onOpenCategoriesGrid}
      onOpenCart={onOpenCart}
      sponsoredAds={sponsoredAds}
      adInterval={adInterval}
    />
  );
}
