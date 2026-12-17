import {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { CheckCircle2, X } from 'lucide-react';
import type { CheckoutSubmissionOptions } from './components/CartDrawer';
import type { DeliveredThankYouPayload } from './components/DeliveredThankYouModal';
import { FloatingBasketFAB } from './components/FloatingBasketFAB';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import {
  MobileBottomNav,
  type BottomNavTab,
} from './components/MobileBottomNav';
import {
  OrderStatusBanner,
  type ActiveOrderAlert,
} from './components/OrderStatusBanner';
import { RadialDepartmentHub } from './components/RadialDepartmentHub';
import { CartProvider, useCartContext } from './context/CartContext';
import { DEPARTMENT_DEFAULT_IMAGES } from './data/departmentAssets';
import { useAuthProfile } from './hooks/useAuthProfile';
import { useBrowserOrderAlerts } from './hooks/useBrowserOrderAlerts';
import { useCatalog } from './hooks/useCatalog';
import { useFavorites } from './hooks/useFavorites';
import { useLanguage } from './hooks/useLanguage';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { useOrders } from './hooks/useOrders';
import { syncMedianPushWithUser } from './lib/medianPush';
import {
  attachOneSignalPushToActiveOrders,
  attachPushSubscriptionToActiveOrders,
  attachWebPushTokenToActiveOrders,
  claimScratchCardReward,
  fetchAdminRecord,
  fetchCitiesAndZones,
  fetchRewardRules,
  fetchUserRewardsSnapshot,
  loadCachedSavedLists,
  recordPendingReferral,
  saveUserFcmToken,
  saveUserOneSignalPushState,
  saveUserRetentionPrefs,
  saveUserSavedLists,
  saveUserWebPushToken,
  type UserRewardsSnapshot,
} from './services/firestoreService';
import {
  buildDepartmentDeliveredMessage,
  filterByDepartment,
  getDepartmentLabel,
  mergeDepartmentConfigs,
  parseInitialDepartmentFromUrl,
} from './utils/departmentsLogic';
import {
  ONBOARDING_SKIPPED_SESSION_KEY,
  shouldTriggerFirstTimeOnboarding,
} from './utils/hubBubbleLayout';
import {
  getCachedNativeFcmToken,
  initNativePushNotifications,
  registerNativeBackButtonHandler,
} from './utils/nativeApp';
import {
  DEFAULT_CITIES,
  DEFAULT_REWARD_RULES,
  DEFAULT_ZONES,
} from './utils/rewardEngine';
import {
  DEFAULT_FLEX_CONFIG,
  FLEX_AUTOCHECK_SETTLE_SESSION_KEY,
} from './utils/flexBnpl';
import {
  CLUB_UPGRADE_SESSION_KEY,
  DEFAULT_CLUB_CONFIG,
} from './utils/clubEngine';
import {
  claimFounding500OnOnboarding,
  fetchClubConfig,
} from './services/clubFirestoreService';
import { fetchFlexConfig } from './services/flexFirestoreService';
import {
  ensureUserPersonalReferralCode,
  fetchUserReferralStats,
  fetchUserStoryClaims,
  type UserReferralStats,
} from './services/viralFirestoreService';
import {
  captureRefCodeFromUrl,
  clearStoredRefCode,
} from './utils/viralGrowthEngine';
import { selectPrimaryActiveOrderForTracker } from './utils/deliveryTrackingLogic';

const LiveOrderTracker = lazy(() =>
  import('./components/LiveOrderTracker').then((m) => ({
    default: m.LiveOrderTracker,
  }))
);
const CartDrawer = lazy(() =>
  import('./components/CartDrawer').then((m) => ({ default: m.CartDrawer }))
);
const DeliveredThankYouModal = lazy(() =>
  import('./components/DeliveredThankYouModal').then((m) => ({
    default: m.DeliveredThankYouModal,
  }))
);
const OrderCompleteScreen = lazy(() =>
  import('./components/OrderCompleteScreen').then((m) => ({
    default: m.OrderCompleteScreen,
  }))
);
const ProductDetailModal = lazy(() =>
  import('./components/ProductDetailModal').then((m) => ({
    default: m.ProductDetailModal,
  }))
);
const MarketPage = lazy(() =>
  import('./pages/MarketPage').then((m) => ({ default: m.MarketPage }))
);
const CategoriesPage = lazy(() =>
  import('./pages/CategoriesPage').then((m) => ({ default: m.CategoriesPage }))
);
const DepartmentStorefrontPage = lazy(() =>
  import('./pages/DepartmentStorefrontPage').then((m) => ({
    default: m.DepartmentStorefrontPage,
  }))
);
const OrdersPage = lazy(() =>
  import('./pages/OrdersPage').then((m) => ({ default: m.OrdersPage }))
);
const ProfilePage = lazy(() =>
  import('./pages/ProfilePage').then((m) => ({ default: m.ProfilePage }))
);
const QuickShoppingListPage = lazy(() =>
  import('./pages/QuickShoppingListPage').then((m) => ({
    default: m.QuickShoppingListPage,
  }))
);
const OnboardingWizard = lazy(() =>
  import('./components/OnboardingWizard').then((m) => ({
    default: m.OnboardingWizard,
  }))
);
import {
  initOneSignalWebPush,
  loginOneSignalUser,
} from './utils/oneSignalPush';
import { navigateAppRoute } from './utils/secretAdminUnlock';
import {
  getDepartmentThemeColor,
  syncDocumentThemeColor,
} from './utils/themeColor';
import { applySeoToDocument } from './utils/seoManager';
import { trackFunnelEvent } from './services/funnelService';
import type {
  AppView,
  CityConfig,
  ClubSettingsConfig,
  CustomerNotificationItem,
  DepartmentId,
  FlexSettingsConfig,
  Language,
  OrderRecord,
  OrderStatus,
  Product,
  ProfileFormInput,
  RewardRulesConfig,
  SavedWeeklyList,
  StoryClaimRecord,
  SurpriseScratchCard,
  ZoneConfig,
} from './types/grocery';
import type { TranslationDictionary } from './i18n/translations';
import {
  getAccessibleContrastText,
  mergeCmsTranslations,
} from './utils/adminLogic';
import {
  computeLifetimeSavings,
  evaluateOrdersForCartClear,
  findUnseenDeliveredOrder,
  formatOrderAlertText,
} from './utils/supermarketLogic';

const ACK_ALERTS_STORAGE_KEY = 'suppermart_ack_order_alerts_v1';
const CLEARED_ORDERS_STORAGE_KEY = 'suppermart_cleared_order_ids_v1';
const SEEN_DELIVERED_POPUP_KEY = 'seenDeliveredPopupIds';
const LEGACY_SEEN_DELIVERED_KEY = 'seenDeliveredThankYouIds';
const NOTIFICATIONS_STORAGE_KEY = 'suppermart_notifications_v1';

function loadNotificationsFromStorage(): CustomerNotificationItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw =
      window.localStorage.getItem(NOTIFICATIONS_STORAGE_KEY) ||
      window.localStorage.getItem('bazar_fresh_notifications_v1');
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is CustomerNotificationItem =>
        Boolean(item) &&
        typeof item.id === 'string' &&
        typeof item.orderId === 'string' &&
        typeof item.orderNumber === 'string'
    );
  } catch {
    return [];
  }
}

function saveNotificationsToStorage(items: CustomerNotificationItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      NOTIFICATIONS_STORAGE_KEY,
      JSON.stringify(items.slice(0, 30))
    );
  } catch {
    // ignore storage errors
  }
}

function loadStringSetFromStorage(key: string): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? new Set(parsed.filter((v): v is string => typeof v === 'string'))
      : new Set();
  } catch {
    return new Set();
  }
}

function persistStringsToStorage(key: string, additions: string[]): void {
  if (typeof window === 'undefined' || additions.length === 0) return;
  try {
    const existing = loadStringSetFromStorage(key);
    for (const entry of additions) {
      existing.add(entry);
    }
    window.localStorage.setItem(
      key,
      JSON.stringify(Array.from(existing).slice(-100))
    );
  } catch {
    // ignore storage errors
  }
}

export function CustomerApp({ splashDone = true }: { splashDone?: boolean }) {
  const { language, t: defaultT, setLanguage } = useLanguage();
  const isOnline = useOnlineStatus();
  const authProfile = useAuthProfile(language, setLanguage);
  const catalog = useCatalog();
  const ordersHook = useOrders(
    authProfile.user?.uid ?? null,
    authProfile.authReady
  );

  const t = useMemo(
    () => mergeCmsTranslations(defaultT, catalog.cms, language),
    [defaultT, catalog.cms, language]
  );

  // Apply live brand primary color & WCAG-safe text color via CSS custom properties
  useEffect(() => {
    const primary =
      catalog.settings.primaryColor || catalog.settings.themeColor || '#15663C';
    const fg = getAccessibleContrastText(primary);
    document.documentElement.style.setProperty('--brand-primary', primary);
    document.documentElement.style.setProperty('--brand-primary-fg', fg);
  }, [catalog.settings.primaryColor, catalog.settings.themeColor]);

  return (
    <CartProvider
      productsById={catalog.productsById}
      settings={catalog.settings}
      uid={authProfile.user?.uid ?? null}
      profile={authProfile.profile}
      orders={ordersHook.orders}
      ordersLoading={ordersHook.loading}
      onCartCleared={authProfile.clearProfileCartLocal}
    >
      <CustomerAppShell
        splashDone={splashDone}
        language={language}
        setLanguage={setLanguage}
        t={t}
        isOnline={isOnline}
        authProfile={authProfile}
        catalog={catalog}
        ordersHook={ordersHook}
      />
    </CartProvider>
  );
}

interface CustomerAppShellProps {
  splashDone: boolean;
  language: Language;
  setLanguage: (lang: Language) => void;
  t: TranslationDictionary;
  isOnline: boolean;
  authProfile: ReturnType<typeof useAuthProfile>;
  catalog: ReturnType<typeof useCatalog>;
  ordersHook: ReturnType<typeof useOrders>;
}

function CustomerAppShell({
  splashDone,
  language,
  setLanguage,
  t,
  isOnline,
  authProfile,
  catalog,
  ordersHook,
}: CustomerAppShellProps) {
  const cart = useCartContext();
  const browserAlerts = useBrowserOrderAlerts();
  const favorites = useFavorites(
    authProfile.user?.uid ?? null,
    authProfile.profile
  );

  const [activeDepartment, setActiveDepartment] = useState<DepartmentId | null>(
    () => {
      if (typeof window === 'undefined') return null;
      const params = new URLSearchParams(window.location.search);
      if (params.get('openCart') === '1' || params.get('view') === 'deals') {
        return 'grocery';
      }
      return parseInitialDepartmentFromUrl(window.location.search);
    }
  );

  const [activeView, setActiveView] = useState<AppView>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const viewParam = params.get('view') || params.get('tab');
      if (viewParam === 'orders') return 'orders';
      if (viewParam === 'categories') return 'categories';
      if (viewParam === 'quicklist' || viewParam === 'lists') return 'quicklist';
      if (viewParam === 'profile') return 'profile';
    }
    return 'market';
  });
  const [selectedVisualCategoryId, setSelectedVisualCategoryId] = useState<
    string | null
  >(null);
  const [quickListReturnView, setQuickListReturnView] = useState<
    'market' | 'categories'
  >('categories');
  const [isCartOpen, setIsCartOpen] = useState(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('openCart') === '1';
  });
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<OrderRecord | null>(
    null
  );
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [orderAlert, setOrderAlert] = useState<ActiveOrderAlert | null>(null);
  const [thankYouModal, setThankYouModal] =
    useState<DeliveredThankYouPayload | null>(null);
  const [notifications, setNotifications] = useState<CustomerNotificationItem[]>(
    () => loadNotificationsFromStorage()
  );
  const [isVerifiedAdmin, setIsVerifiedAdmin] = useState(false);
  const [deptSearchQuery, setDeptSearchQuery] = useState('');
  const [nativeFcmToken, setNativeFcmToken] = useState<string | null>(() =>
    getCachedNativeFcmToken()
  );
  const [rewardRules, setRewardRules] = useState<RewardRulesConfig>(
    DEFAULT_REWARD_RULES
  );
  const [flexConfig, setFlexConfig] = useState<FlexSettingsConfig>(
    DEFAULT_FLEX_CONFIG
  );
  const [clubConfig, setClubConfig] = useState<ClubSettingsConfig>(
    DEFAULT_CLUB_CONFIG
  );
  const [pendingUpgradeTier, setPendingUpgradeTier] = useState<
    'gold' | 'platinum' | null
  >(() => {
    if (typeof window === 'undefined') return null;
    try {
      const saved = window.sessionStorage.getItem(CLUB_UPGRADE_SESSION_KEY);
      return saved === 'gold' || saved === 'platinum' ? saved : null;
    } catch {
      return null;
    }
  });
  const [cities, setCities] = useState<CityConfig[]>(DEFAULT_CITIES);
  const [zones, setZones] = useState<ZoneConfig[]>(DEFAULT_ZONES);
  const [rewardsSnapshot, setRewardsSnapshot] = useState<UserRewardsSnapshot>({
    streak: null,
    scratchCards: [],
    ledger: [],
    savingsLedger: [],
    referrals: [],
  });
  const [savedLists, setSavedLists] = useState<SavedWeeklyList[]>(() =>
    loadCachedSavedLists()
  );
  const [orderCompleteOrder, setOrderCompleteOrder] =
    useState<OrderRecord | null>(null);
  const [pendingRefCode, setPendingRefCode] = useState<string | null>(() =>
    captureRefCodeFromUrl()
  );
  const [personalReferralCode, setPersonalReferralCode] = useState<string | null>(
    null
  );
  const [referralStats, setReferralStats] = useState<UserReferralStats>({
    friendsJoined: 0,
    pendingCreditsIqd: 0,
    totalEarnedIqd: 0,
    records: [],
  });
  const [storyClaims, setStoryClaims] = useState<StoryClaimRecord[]>([]);
  const [onboardingDismissed, setOnboardingDismissed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') return true;
    try {
      return window.sessionStorage.getItem(ONBOARDING_SKIPPED_SESSION_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [replayInstallGuideOpen, setReplayInstallGuideOpen] = useState(false);

  const hasSavedCustomerProfile = Boolean(
    authProfile.profile?.phoneNormalized || authProfile.profile?.onboardingCompleted
  );

  const shouldShowFirstTimeOnboarding = shouldTriggerFirstTimeOnboarding({
    splashDone,
    profileLoading: authProfile.profileLoading,
    hasSavedProfile: hasSavedCustomerProfile,
    skippedThisSession: onboardingDismissed,
  });

  useEffect(() => {
    setDeptSearchQuery('');
    syncDocumentThemeColor(getDepartmentThemeColor(activeDepartment));
  }, [activeDepartment]);

  // Dynamic Trilingual SEO, OpenGraph & JSON-LD metadata sync + PWA ?view=deals shortcut
  useEffect(() => {
    applySeoToDocument({
      language,
      refCode: pendingRefCode,
      activeView,
    });
  }, [activeView, language, pendingRefCode]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('view') === 'deals') {
      catalog.setSelectedSection('deals');
    }
  }, [catalog]);

  // Track app_open once per session
  useEffect(() => {
    void trackFunnelEvent('app_open', {
      uid: authProfile.user?.uid ?? null,
      language,
      oncePerSessionKey: 'app_open',
    });
  }, [authProfile.user?.uid, language]);

  // Track deal_250_unlocked when cart crosses 15,000 IQD non-deal threshold
  useEffect(() => {
    if (cart.dailyDealEval.hasDealInCart && cart.dailyDealEval.isUnlocked) {
      void trackFunnelEvent('deal_250_unlocked', {
        uid: authProfile.user?.uid ?? null,
        productId: cart.dailyDealEval.primaryDealProductId,
        valueIqd: cart.summary.subtotal,
        language,
        oncePerSessionKey: 'deal_250_unlocked',
      });
    }
  }, [
    authProfile.user?.uid,
    cart.dailyDealEval.hasDealInCart,
    cart.dailyDealEval.primaryDealProductId,
    cart.dailyDealEval.isUnlocked,
    cart.summary.subtotal,
    language,
  ]);

  // Add-to-cart feedback is handled natively by the bouncing Suppermart FloatingBasketFAB & card stepper
  const prevCartCountRef = useRef<number>(cart.itemCount);
  useEffect(() => {
    prevCartCountRef.current = cart.itemCount;
  }, [cart.itemCount]);

  // Load Reward Rules, Flex 70/30 Config, Club Config & Multi-City/Zones config (non-blocking)
  useEffect(() => {
    let active = true;
    void fetchRewardRules().then((rules) => {
      if (active) setRewardRules(rules);
    });
    void fetchFlexConfig().then((cfg) => {
      if (active) setFlexConfig(cfg);
    });
    void fetchClubConfig().then((cfg) => {
      if (active) setClubConfig(cfg);
    });
    void fetchCitiesAndZones().then((res) => {
      if (active) {
        setCities(res.cities);
        setZones(res.zones);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // Load customer rewards snapshot (streak, scratch cards, ledger), referral stats & story claims
  useEffect(() => {
    const uid = authProfile.user?.uid;
    if (!uid) return;
    let active = true;
    void fetchUserRewardsSnapshot(uid).then((snap) => {
      if (active) setRewardsSnapshot(snap);
    });
    void fetchUserReferralStats(uid).then((stats) => {
      if (active) setReferralStats(stats);
    });
    void fetchUserStoryClaims(uid).then((claims) => {
      if (active) setStoryClaims(claims);
    });
    if (pendingRefCode) {
      void recordPendingReferral(uid, pendingRefCode);
    }
    return () => {
      active = false;
    };
  }, [authProfile.user?.uid, ordersHook.orders.length, pendingRefCode]);

  // Ensure every customer gets a clean personal referral code (e.g. ARMAN34) registered in referralCodes/{CODE}
  useEffect(() => {
    const prof = authProfile.profile;
    if (!prof || !authProfile.user?.uid) return;
    let active = true;
    void ensureUserPersonalReferralCode(prof).then((code) => {
      if (active && code) setPersonalReferralCode(code);
    });
    return () => {
      active = false;
    };
  }, [authProfile.profile, authProfile.user?.uid]);

  useEffect(() => {
    if (authProfile.profile?.savedLists && authProfile.profile.savedLists.length > 0) {
      setSavedLists(authProfile.profile.savedLists);
    }
  }, [authProfile.profile?.savedLists]);

  const activeZone = useMemo(() => {
    const zid = authProfile.profile?.zoneId;
    return (
      zones.find((z) => z.id === zid) ??
      zones.find((z) => z.isActive) ??
      DEFAULT_ZONES[0]
    );
  }, [authProfile.profile?.zoneId, zones]);

  const prevOrderStatusesRef = useRef<Map<string, OrderStatus> | null>(null);
  const clearedOrderIdsRef = useRef<Set<string>>(
    loadStringSetFromStorage(CLEARED_ORDERS_STORAGE_KEY)
  );
  const seenPopupIdsRef = useRef<Set<string>>(
    new Set([
      ...loadStringSetFromStorage(SEEN_DELIVERED_POPUP_KEY),
      ...loadStringSetFromStorage(LEGACY_SEEN_DELIVERED_KEY),
    ])
  );
  const notifiedDeliveredIdsRef = useRef<Set<string>>(new Set());
  const reorderedOrderIdsRef = useRef<Set<string>>(new Set());
  const latestCartItemsRef = useRef(cart.items);
  latestCartItemsRef.current = cart.items;
  const latestOrdersRef = useRef(ordersHook.orders);
  latestOrdersRef.current = ordersHook.orders;
  const latestOrdersLoadingRef = useRef(ordersHook.loading);
  latestOrdersLoadingRef.current = ordersHook.loading;
  const latestProfileNameRef = useRef(authProfile.profile?.fullName ?? '');
  latestProfileNameRef.current = authProfile.profile?.fullName ?? '';
  const latestLanguageRef = useRef(language);
  latestLanguageRef.current = language;

  const { lifetimeSavings, deliveredOrderCount } = useMemo(
    () => computeLifetimeSavings(ordersHook.orders),
    [ordersHook.orders]
  );

  const isFirstOrder = useMemo(() => {
    const hasNonCancelledOrder = ordersHook.orders.some(
      (o) => o.status !== 'Cancelled' && o.status !== 'Fake'
    );
    return !hasNonCancelledOrder && (authProfile.profile?.totalOrders ?? 0) === 0;
  }, [authProfile.profile?.totalOrders, ordersHook.orders]);

  const primaryActiveOrder = useMemo(
    () => selectPrimaryActiveOrderForTracker(ordersHook.orders),
    [ordersHook.orders]
  );

  const hasActiveOrder = Boolean(primaryActiveOrder);

  const hasCustomThankYouBody = Boolean(
    catalog.cms.deliveredThankYouBody?.[language]?.trim()
  );

  const departments = useMemo(
    () =>
      mergeDepartmentConfigs(
        DEPARTMENT_DEFAULT_IMAGES,
        catalog.departmentsSettings
      ),
    [catalog.departmentsSettings]
  );

  const activeDepartmentConfig = useMemo(
    () =>
      activeDepartment
        ? departments.find((d) => d.id === activeDepartment) ?? null
        : null,
    [activeDepartment, departments]
  );

  const activeDepartmentCategories = useMemo(
    () =>
      activeDepartment && activeDepartment !== 'grocery'
        ? filterByDepartment(catalog.allDepartmentsCategories, activeDepartment)
        : [],
    [activeDepartment, catalog.allDepartmentsCategories]
  );

  const activeDepartmentProducts = useMemo(
    () =>
      activeDepartment && activeDepartment !== 'grocery'
        ? filterByDepartment(catalog.allDepartmentsProducts, activeDepartment)
        : [],
    [activeDepartment, catalog.allDepartmentsProducts]
  );

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [activeDepartment, activeView, selectedVisualCategoryId]);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 4500);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  // Listen for Service Worker notification clicks (`OPEN_ORDER_DELIVERED`) to jump straight to Orders
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
      return;
    }
    const handleSwMessage = (event: MessageEvent) => {
      if (event.data && event.data.type === 'OPEN_ORDER_DELIVERED') {
        setActiveDepartment('grocery');
        setActiveView('orders');
      }
    };
    navigator.serviceWorker.addEventListener('message', handleSwMessage);
    return () => {
      navigator.serviceWorker.removeEventListener('message', handleSwMessage);
    };
  }, []);

  // Median.co native APK push integration (safely no-ops in regular web browsers)
  const medianSyncedUidRef = useRef<string | null>(null);
  useEffect(() => {
    const uid = authProfile.user?.uid;
    if (!uid) return;
    const hasProfile = Boolean(authProfile.profile);
    const syncKey = `${uid}:${hasProfile ? 'profile' : 'anon'}`;
    if (medianSyncedUidRef.current === syncKey) return;
    medianSyncedUidRef.current = syncKey;

    void syncMedianPushWithUser(uid, hasProfile).catch(() => undefined);
  }, [authProfile.user?.uid, authProfile.profile]);

  // OneSignal Web SDK v16: initialize in isolated /push/onesignal/ scope & login with Firebase UID (including anonymous)
  useEffect(() => {
    initOneSignalWebPush();
  }, []);

  useEffect(() => {
    const uid = authProfile.user?.uid;
    if (!uid) return;
    loginOneSignalUser(uid);
  }, [authProfile.user?.uid]);

  // Capacitor native Android push notifications (safely no-ops in regular web browsers)
  useEffect(() => {
    return initNativePushNotifications((token) => {
      setNativeFcmToken(token);
    });
  }, []);

  const capacitorSyncedTokenRef = useRef<string | null>(null);
  useEffect(() => {
    const uid = authProfile.user?.uid;
    if (!uid || !authProfile.profile || !nativeFcmToken) return;
    const syncKey = `${uid}:${nativeFcmToken}`;
    if (capacitorSyncedTokenRef.current === syncKey) return;
    capacitorSyncedTokenRef.current = syncKey;

    void saveUserFcmToken(uid, nativeFcmToken).catch(() => undefined);
  }, [authProfile.user?.uid, authProfile.profile, nativeFcmToken]);

  const syncedWebPushUserRef = useRef<string | null>(null);
  useEffect(() => {
    const uid = authProfile.user?.uid;
    const token = browserAlerts.webPushToken;
    if (!uid || !authProfile.profile || !token) return;
    const syncKey = `${uid}:${token}`;
    if (syncedWebPushUserRef.current === syncKey) return;
    syncedWebPushUserRef.current = syncKey;

    void saveUserWebPushToken(uid, token).catch(() => undefined);
  }, [authProfile.user?.uid, authProfile.profile, browserAlerts.webPushToken]);

  const syncedOneSignalUserRef = useRef<string | null>(null);
  useEffect(() => {
    const uid = authProfile.user?.uid;
    const pushEnabled = browserAlerts.pushEnabled;
    const oneSignalSubId = browserAlerts.oneSignalSubscriptionId;
    if (!uid || !authProfile.profile || (!pushEnabled && !oneSignalSubId)) {
      return;
    }
    const syncKey = `${uid}:${pushEnabled ? '1' : '0'}:${oneSignalSubId || ''}`;
    if (syncedOneSignalUserRef.current === syncKey) return;
    syncedOneSignalUserRef.current = syncKey;

    void saveUserOneSignalPushState(uid, {
      pushEnabled,
      oneSignalSubscriptionId: oneSignalSubId,
    }).catch(() => undefined);
  }, [
    authProfile.user?.uid,
    authProfile.profile,
    browserAlerts.pushEnabled,
    browserAlerts.oneSignalSubscriptionId,
  ]);

  // Attach browser Web Push subscription, FCM token & OneSignal subscription ID to the customer's latest active orders
  // (e.g. if they enable notifications right after placing an order)
  const syncedOrderPushKeysRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    const uid = authProfile.user?.uid;
    const sub = browserAlerts.pushSubscription;
    const fcmToken = browserAlerts.webPushToken;
    const oneSignalEnabled = browserAlerts.pushEnabled;
    const oneSignalSubId = browserAlerts.oneSignalSubscriptionId;
    if (
      !uid ||
      (!sub && !fcmToken && !oneSignalEnabled && !oneSignalSubId) ||
      ordersHook.loading ||
      ordersHook.orders.length === 0
    ) {
      return;
    }

    if (oneSignalEnabled || oneSignalSubId) {
      const osCandidates = ordersHook.orders.filter((order) => {
        if (order.userId !== uid) return false;
        if (
          order.status !== 'New' &&
          order.status !== 'Called' &&
          order.status !== 'Confirmed' &&
          order.status !== 'Bought' &&
          order.status !== 'On the Way'
        ) {
          return false;
        }
        const needsUpdate =
          Boolean(order.pushEnabled) !== Boolean(oneSignalEnabled || oneSignalSubId) ||
          (Boolean(oneSignalSubId) && order.oneSignalSubscriptionId !== oneSignalSubId);
        if (!needsUpdate) return false;
        const syncKey = `os:${order.id}:${oneSignalEnabled ? '1' : '0'}:${oneSignalSubId || ''}`;
        return !syncedOrderPushKeysRef.current.has(syncKey);
      });

      if (osCandidates.length > 0) {
        for (const order of osCandidates.slice(0, 5)) {
          syncedOrderPushKeysRef.current.add(
            `os:${order.id}:${oneSignalEnabled ? '1' : '0'}:${oneSignalSubId || ''}`
          );
        }
        void attachOneSignalPushToActiveOrders(
          uid,
          {
            pushEnabled: oneSignalEnabled,
            oneSignalSubscriptionId: oneSignalSubId,
          },
          osCandidates
        ).catch(() => undefined);
      }
    }

    if (sub) {
      const subCandidates = ordersHook.orders.filter((order) => {
        if (order.userId !== uid) return false;
        if (
          order.status !== 'New' &&
          order.status !== 'Called' &&
          order.status !== 'Confirmed' &&
          order.status !== 'Bought' &&
          order.status !== 'On the Way'
        ) {
          return false;
        }
        if (order.pushSubscription?.endpoint === sub.endpoint) return false;
        const syncKey = `sub:${order.id}:${sub.endpoint}`;
        return !syncedOrderPushKeysRef.current.has(syncKey);
      });

      if (subCandidates.length > 0) {
        for (const order of subCandidates.slice(0, 5)) {
          syncedOrderPushKeysRef.current.add(`sub:${order.id}:${sub.endpoint}`);
        }
        void attachPushSubscriptionToActiveOrders(
          uid,
          sub,
          subCandidates
        ).catch(() => undefined);
      }
    }

    if (fcmToken) {
      const tokenCandidates = ordersHook.orders.filter((order) => {
        if (order.userId !== uid) return false;
        if (
          order.status !== 'New' &&
          order.status !== 'Called' &&
          order.status !== 'Confirmed' &&
          order.status !== 'Bought' &&
          order.status !== 'On the Way'
        ) {
          return false;
        }
        if (order.customerPushToken === fcmToken) return false;
        const syncKey = `fcm:${order.id}:${fcmToken}`;
        return !syncedOrderPushKeysRef.current.has(syncKey);
      });

      if (tokenCandidates.length > 0) {
        for (const order of tokenCandidates.slice(0, 5)) {
          syncedOrderPushKeysRef.current.add(`fcm:${order.id}:${fcmToken}`);
        }
        void attachWebPushTokenToActiveOrders(
          uid,
          fcmToken,
          tokenCandidates
        ).catch(() => undefined);
      }
    }
  }, [
    authProfile.user?.uid,
    browserAlerts.oneSignalSubscriptionId,
    browserAlerts.pushEnabled,
    browserAlerts.pushSubscription,
    browserAlerts.webPushToken,
    ordersHook.loading,
    ordersHook.orders,
  ]);

  // Capacitor native Android hardware Back button (safely no-ops in regular web browsers)
  const nativeBackStateRef = useRef({
    isCartOpen,
    hasSelectedProduct: Boolean(selectedProduct),
    hasThankYouModal: Boolean(thankYouModal),
    activeDepartment,
    activeView,
    hasSelectedVisualCategory: Boolean(selectedVisualCategoryId),
    quickListReturnView,
  });
  nativeBackStateRef.current = {
    isCartOpen,
    hasSelectedProduct: Boolean(selectedProduct),
    hasThankYouModal: Boolean(thankYouModal),
    activeDepartment,
    activeView,
    hasSelectedVisualCategory: Boolean(selectedVisualCategoryId),
    quickListReturnView,
  };

  useEffect(() => {
    return registerNativeBackButtonHandler(
      () => {
        const s = nativeBackStateRef.current;
        const hasSecondaryDialog =
          typeof document !== 'undefined' &&
          !s.isCartOpen &&
          !s.hasSelectedProduct &&
          !s.hasThankYouModal &&
          Boolean(document.querySelector('[role="dialog"]'));
        return {
          isCartOpen: s.isCartOpen,
          hasSelectedProduct: s.hasSelectedProduct,
          hasThankYouModal: s.hasThankYouModal,
          hasOpenSecondaryDialog: hasSecondaryDialog,
          activeDepartment: s.activeDepartment,
          activeView: s.activeView,
          hasSelectedVisualCategory: s.hasSelectedVisualCategory,
        };
      },
      {
        closeCart: () => {
          setIsCartOpen(false);
          setConfirmedOrder(null);
        },
        closeProductDetail: () => setSelectedProduct(null),
        closeThankYouModal: () => setThankYouModal(null),
        closeSecondaryDialog: () => {
          if (typeof window !== 'undefined') {
            window.dispatchEvent(
              new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })
            );
          }
        },
        backFromQuickList: () =>
          setActiveView(nativeBackStateRef.current.quickListReturnView),
        clearVisualCategory: () => setSelectedVisualCategoryId(null),
        returnToHub: () => setActiveDepartment(null),
      }
    );
  }, []);

  // One-Tap Admin Shortcut verification: ONLY check admins/{uid} for authenticated non-anonymous users
  useEffect(() => {
    const user = authProfile.user;
    if (!user || user.isAnonymous) {
      setIsVerifiedAdmin(false);
      return;
    }
    let active = true;
    fetchAdminRecord(user)
      .then((record) => {
        if (active) {
          setIsVerifiedAdmin(
            Boolean(record && (record.role === 'owner' || record.role === 'staff'))
          );
        }
      })
      .catch(() => {
        if (active) setIsVerifiedAdmin(false);
      });
    return () => {
      active = false;
    };
  }, [authProfile.user]);

  // Customer-side real-time orders listener watcher:
  // 1) Clears cart directly from customer session once per order ID when order is New, Confirmed, or Delivered
  //    (never wiping a brand-new cart the customer builds afterward)
  // 2) Shows dismissible green notification banners when an order moves to Confirmed or Delivered
  // 3) Clears any leftover confirmedOrder screen when that order progresses to Confirmed/Delivered
  useEffect(() => {
    if (ordersHook.loading || ordersHook.isSubmitting) return;

    const prevMap = prevOrderStatusesRef.current;
    const decision = evaluateOrdersForCartClear({
      orders: ordersHook.orders,
      currentCartItems: latestCartItemsRef.current,
      clearedOrderIds: clearedOrderIdsRef.current,
      reorderedOrderIds: reorderedOrderIdsRef.current,
      prevOrderStatuses: prevMap,
    });

    if (decision.newlyClearedOrderIds.length > 0) {
      for (const orderId of decision.newlyClearedOrderIds) {
        clearedOrderIdsRef.current.add(orderId);
      }
      persistStringsToStorage(
        CLEARED_ORDERS_STORAGE_KEY,
        decision.newlyClearedOrderIds
      );
    }

    if (decision.shouldClearCart) {
      cart.clearCart();
    }

    const acked = loadStringSetFromStorage(ACK_ALERTS_STORAGE_KEY);
    let nextAlert: ActiveOrderAlert | null = null;
    const progressedOrderIds = new Set<string>();

    if (prevMap !== null) {
      // Live transition while the customer app is open
      for (const order of ordersHook.orders) {
        const prevStatus = prevMap.get(order.id);
        if (prevStatus === order.status) continue;

        if (order.status === 'Delivered' || order.status === 'Confirmed') {
          progressedOrderIds.add(order.id);
          const key = `${order.id}:${order.status}`;
          if (!acked.has(key) && !nextAlert) {
            nextAlert = {
              orderId: order.id,
              orderNumber: order.orderNumber,
              status: order.status,
            };
          }
          if (order.status === 'Confirmed') {
            browserAlerts.sendBrowserNotification(
              `${t.orders.statuses.Confirmed} — ${t.brandName}`,
              formatOrderAlertText(t.orders.confirmedBanner, order.orderNumber),
              `order-confirmed-${order.id}`
            );
          }
        }
      }
    } else {
      // Initial snapshot after returning from WhatsApp or reloading the PWA:
      // Surface an unacknowledged recent Confirmed/Delivered alert (last 24h)
      const recentCutoff = Date.now() - 24 * 60 * 60 * 1000;
      for (const order of ordersHook.orders) {
        if (order.updatedAtMs < recentCutoff) continue;
        if (order.status === 'Confirmed' || order.status === 'Delivered') {
          const key = `${order.id}:${order.status}`;
          if (!acked.has(key)) {
            nextAlert = {
              orderId: order.id,
              orderNumber: order.orderNumber,
              status: order.status,
            };
            break;
          }
        }
      }
    }

    if (progressedOrderIds.size > 0) {
      setConfirmedOrder((current) =>
        current && progressedOrderIds.has(current.id) ? null : current
      );
    }

    if (nextAlert) {
      setOrderAlert(nextAlert);
    }

    prevOrderStatusesRef.current = new Map(
      ordersHook.orders.map((o) => [o.id, o.status])
    );
  }, [
    browserAlerts.sendBrowserNotification,
    cart.clearCart,
    ordersHook.isSubmitting,
    ordersHook.loading,
    ordersHook.orders,
    t.brandName,
    t.orders.confirmedBanner,
    t.orders.statuses.Confirmed,
  ]);

  const markDeliveredPopupSeen = useCallback((orderId: string) => {
    if (!orderId) return;
    seenPopupIdsRef.current.add(orderId);
    persistStringsToStorage(SEEN_DELIVERED_POPUP_KEY, [orderId]);
  }, []);

  // State-based check for unseen Delivered orders (mobile-reliable even when background tabs pause)
  const checkUnseenDeliveredOrders = useCallback(
    (currentOrders: OrderRecord[]) => {
      if (latestOrdersLoadingRef.current || currentOrders.length === 0) return;

      // Refresh seen IDs from localStorage in case another tab already marked an order
      const storedSeen = loadStringSetFromStorage(SEEN_DELIVERED_POPUP_KEY);
      for (const id of storedSeen) {
        seenPopupIdsRef.current.add(id);
      }

      const {
        mostRecentUnseen,
        allUnseenDelivered,
        lifetimeSavings: computedLifetime,
        deliveredOrderCount: computedDeliveredCount,
      } = findUnseenDeliveredOrder(currentOrders, seenPopupIdsRef.current);

      if (!mostRecentUnseen) return;

      const resolvedCustomerName =
        mostRecentUnseen.customerName?.trim() || latestProfileNameRef.current;

      const resolvedDeptId = mostRecentUnseen.departmentId || 'grocery';

      const payload: DeliveredThankYouPayload = {
        orderId: mostRecentUnseen.id,
        orderNumber: mostRecentUnseen.orderNumber,
        customerName: resolvedCustomerName,
        departmentId: resolvedDeptId,
        orderSavings: Math.max(0, Math.round(mostRecentUnseen.totalSavings || 0)),
        lifetimeSavings: computedLifetime,
        deliveredOrderCount: computedDeliveredCount,
      };

      // Open the warm Thank-You Popup modal immediately (do not overwrite if already showing this order)
      setThankYouModal((current) =>
        current && current.orderId === payload.orderId ? current : payload
      );

      // Add bell entries for unseen delivered orders if not already recorded
      setNotifications((prev) => {
        const existingOrderIds = new Set(prev.map((n) => n.orderId));
        const additions: CustomerNotificationItem[] = allUnseenDelivered
          .filter((o) => !existingOrderIds.has(o.id))
          .map((o) => ({
            id: `delivered_${o.id}`,
            orderId: o.id,
            orderNumber: o.orderNumber,
            customerName: o.customerName?.trim() || latestProfileNameRef.current,
            departmentId: o.departmentId || 'grocery',
            orderSavings: Math.max(0, Math.round(o.totalSavings || 0)),
            lifetimeSavings: computedLifetime,
            deliveredOrderCount: computedDeliveredCount,
            createdAtMs: o.updatedAtMs || Date.now(),
            read: false,
          }));
        if (additions.length === 0) return prev;
        const merged = [...additions, ...prev].slice(0, 30);
        saveNotificationsToStorage(merged);
        return merged;
      });

      // Fire cross-platform mobile notification safely in the background (once per delivered order)
      if (!notifiedDeliveredIdsRef.current.has(payload.orderId)) {
        notifiedDeliveredIdsRef.current.add(payload.orderId);
        try {
          const deptMsg = buildDepartmentDeliveredMessage({
            departmentId: resolvedDeptId,
            lang: latestLanguageRef.current,
            orderId: payload.orderNumber,
            savings: payload.orderSavings,
          });
          browserAlerts.sendOrderDeliveredNotification(
            {
              orderId: payload.orderNumber,
              lang: latestLanguageRef.current,
              departmentId: resolvedDeptId,
              savings: payload.orderSavings,
              url: `/?tab=orders&delivered=${encodeURIComponent(payload.orderNumber)}`,
            },
            {
              title: deptMsg.title,
              body: deptMsg.body,
              tag: `delivered-${payload.orderId}`,
            }
          );
        } catch {
          // Never allow notification errors to disrupt the in-app popup
        }
      }
    },
    [browserAlerts.sendOrderDeliveredNotification]
  );

  // Trigger check (1) immediately when orders load & (2) whenever Firestore onSnapshot updates
  useEffect(() => {
    if (ordersHook.loading) return;
    checkUnseenDeliveredOrders(ordersHook.orders);
  }, [checkUnseenDeliveredOrders, ordersHook.loading, ordersHook.orders]);

  // Trigger check (3) whenever user returns to the app tab on mobile/desktop
  useEffect(() => {
    const handleReturnToApp = () => {
      if (document.visibilityState === 'hidden') return;
      checkUnseenDeliveredOrders(latestOrdersRef.current);
    };
    document.addEventListener('visibilitychange', handleReturnToApp);
    window.addEventListener('focus', handleReturnToApp);
    return () => {
      document.removeEventListener('visibilitychange', handleReturnToApp);
      window.removeEventListener('focus', handleReturnToApp);
    };
  }, [checkUnseenDeliveredOrders]);

  // Mark order.id in seenDeliveredPopupIds ONLY when the popup is actually displayed
  useEffect(() => {
    if (!thankYouModal) return;
    markDeliveredPopupSeen(thankYouModal.orderId);
  }, [markDeliveredPopupSeen, thankYouModal]);

  const handleSelectNotification = useCallback(
    (item: CustomerNotificationItem) => {
      setNotifications((prev) => {
        const next = prev.map((entry) =>
          entry.id === item.id ? { ...entry, read: true } : entry
        );
        saveNotificationsToStorage(next);
        return next;
      });
      setThankYouModal({
        orderId: item.orderId,
        orderNumber: item.orderNumber,
        customerName: item.customerName || authProfile.profile?.fullName || '',
        departmentId: item.departmentId || 'grocery',
        orderSavings: item.orderSavings,
        lifetimeSavings: Math.max(item.lifetimeSavings, lifetimeSavings),
        deliveredOrderCount: Math.max(
          item.deliveredOrderCount,
          deliveredOrderCount
        ),
      });
    },
    [authProfile.profile?.fullName, deliveredOrderCount, lifetimeSavings]
  );

  const handleMarkAllNotificationsRead = useCallback(() => {
    setNotifications((prev) => {
      const next = prev.map((entry) => ({ ...entry, read: true }));
      saveNotificationsToStorage(next);
      return next;
    });
  }, []);

  const handleDismissOrderAlert = useCallback(() => {
    setOrderAlert((current) => {
      if (current) {
        persistStringsToStorage(ACK_ALERTS_STORAGE_KEY, [
          `${current.orderId}:${current.status}`,
        ]);
      }
      return null;
    });
  }, []);

  const handleOpenCart = useCallback(() => {
    ordersHook.clearSubmitError();
    // Never show an old completed order confirmation when opening Cart manually
    setConfirmedOrder(null);
    setIsCartOpen(true);
    if (cart.itemCount > 0) {
      void trackFunnelEvent('checkout_started', {
        uid: authProfile.user?.uid ?? null,
        valueIqd: cart.summary.subtotal,
        language,
        oncePerSessionKey: 'checkout_started',
      });
    }
  }, [authProfile.user?.uid, cart.itemCount, cart.summary.subtotal, language, ordersHook]);

  const handleCloseCart = useCallback(() => {
    setIsCartOpen(false);
    setConfirmedOrder(null);
  }, []);

  const handleAttachUpgradeToCart = useCallback(
    (tier: 'gold' | 'platinum') => {
      setPendingUpgradeTier(tier);
      try {
        window.sessionStorage.setItem(CLUB_UPGRADE_SESSION_KEY, tier);
      } catch {
        // ignore storage errors
      }
      if (cart.itemCount > 0) {
        setIsCartOpen(true);
      } else {
        setToastMessage(
          language === 'ku'
            ? `بەرزکردنەوەی ${tier === 'platinum' ? 'Platinum VIP' : 'Gold'} زیادکرا بۆ داواکاری داهاتووت`
            : language === 'ar'
              ? `تمت إضافة ترقية ${tier === 'platinum' ? 'Platinum VIP' : 'Gold'} لطلبك القادم`
              : `${tier === 'platinum' ? 'Platinum VIP' : 'Gold'} upgrade attached to your next COD order`
        );
      }
    },
    [cart.itemCount, language]
  );

  const handleClearPendingUpgrade = useCallback(() => {
    setPendingUpgradeTier(null);
    try {
      window.sessionStorage.removeItem(CLUB_UPGRADE_SESSION_KEY);
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleSaveProfile = useCallback(
    async (input: ProfileFormInput) => {
      const saved = await authProfile.saveProfile(input, cart.items);
      const uid = authProfile.user?.uid ?? null;
      if (
        uid &&
        saved &&
        !saved.isFoundingMember &&
        clubConfig.founding500Enabled
      ) {
        const res = await claimFounding500OnOnboarding({
          uid,
          profile: saved,
          config: clubConfig,
        });
        if (res.claimed) {
          setClubConfig((prev) => ({
            ...prev,
            founding500ClaimedCount: Math.min(
              prev.founding500TotalSpots,
              prev.founding500ClaimedCount + 1
            ),
          }));
          setToastMessage(
            language === 'ku'
              ? `پیرۆزە! تۆ ئەندامی Founding 500یت: ${res.goldDays} ڕۆژ Gold + ${res.bonusIqd.toLocaleString('en-US')} دینار بانکی کاش!`
              : language === 'ar'
                ? `مبروك! أصبحت عضو Founding 500: ${res.goldDays} يوماً Gold + ${res.bonusIqd.toLocaleString('en-US')} د.ع كاش بنك!`
                : `Welcome to Founding 500 Club! ${res.goldDays}-Day Free Gold + ${res.bonusIqd.toLocaleString('en-US')} IQD Cash Bank unlocked!`
          );
        }
      }
      if (saved) {
        void trackFunnelEvent('onboarding_completed', {
          uid: authProfile.user?.uid ?? null,
          language,
          oncePerSessionKey: 'onboarding_completed',
        });
        void ensureUserPersonalReferralCode(saved).then((code) => {
          if (code) setPersonalReferralCode(code);
        });
      }
    },
    [authProfile, cart.items, clubConfig, language]
  );

  const handleOpenHub = useCallback(() => {
    setActiveDepartment(null);
  }, []);

  const handleSelectDepartment = useCallback((deptId: DepartmentId) => {
    setActiveDepartment(deptId);
    if (deptId === 'grocery') {
      setActiveView('market');
    }
  }, []);

  const handleSaveLists = useCallback(
    (nextLists: SavedWeeklyList[]) => {
      setSavedLists(nextLists);
      void saveUserSavedLists(
        authProfile.user?.uid ?? null,
        nextLists,
        Boolean(authProfile.profile)
      );
    },
    [authProfile.profile, authProfile.user?.uid]
  );

  const handleSaveRetentionPrefs = useCallback(
    async (prefs: {
      salaryDay?: number | null;
      cityId?: string;
      zoneId?: string;
      whatsappOptIn?: boolean;
    }) => {
      await saveUserRetentionPrefs(
        authProfile.user?.uid ?? null,
        prefs,
        Boolean(authProfile.profile)
      );
    },
    [authProfile.profile, authProfile.user?.uid]
  );

  const handleClaimScratchCard = useCallback(
    async (card: SurpriseScratchCard) => {
      const uid = authProfile.user?.uid;
      if (!uid) return;
      const currentBal = Math.max(0, Math.round(authProfile.profile?.walletBalance ?? 0));
      const result = await claimScratchCardReward(uid, card, currentBal);
      if (result.ok) {
        setRewardsSnapshot((prev) => ({
          ...prev,
          scratchCards: prev.scratchCards.map((c) =>
            c.id === card.id ? { ...c, revealed: true, claimed: true } : c
          ),
        }));
      }
    },
    [authProfile.profile?.walletBalance, authProfile.user?.uid]
  );

  const handlePlaceOrder = useCallback(
    async (
      options?: CheckoutSubmissionOptions,
      submittedLines?: typeof cart.lines
    ) => {
      ordersHook.clearSubmitError();
      // Read live normalized cart items right before approval (never stale closure)
      const initialLiveLines = cart.getLiveLines();
      const linesAtClick =
        initialLiveLines.length > 0
          ? initialLiveLines
          : submittedLines && submittedLines.length > 0
            ? submittedLines
            : cart.lines;

      if (linesAtClick.length === 0) {
        return;
      }

      const {
        pushSubscription,
        webPushToken,
        oneSignalSubscriptionId,
        pushEnabled,
      } = await browserAlerts.ensureSubscriptionOnOrderSubmit();

      // Re-read live lines after async push check, falling back to click-time snapshot
      const liveAfterAwait = cart.getLiveLines();
      const orderLines =
        liveAfterAwait.length > 0 ? liveAfterAwait : linesAtClick;

      const created = await ordersHook.placeOrder({
        profile: authProfile.profile,
        lines: orderLines,
        settings: catalog.settings,
        departmentId: activeDepartment ?? 'grocery',
        pushSubscription,
        customerPushToken: webPushToken,
        pushEnabled,
        oneSignalSubscriptionId,
        cityId: authProfile.profile?.cityId,
        zoneId: authProfile.profile?.zoneId,
        deliverySlot: options?.deliverySlot,
        landmarkNote: options?.landmarkNote,
        whatsappOptIn: options?.whatsappOptIn,
        walletUsed: options?.walletUsedIqd,
        cashbackEarned: options?.cashbackEarnedIqd,
        deliveryFeeOverride: options?.effectiveDeliveryFeeIqd,
        grossMarginIqd: options?.grossMarginIqd,
        paymentMethod: options?.paymentMethod,
        flexEligibleSubtotalIqd: options?.flexEligibleSubtotalIqd,
        flexExcludedSubtotalIqd: options?.flexExcludedSubtotalIqd,
        flexUpfront70Iqd: options?.flexUpfront70Iqd,
        flexDeferred30Iqd: options?.flexDeferred30Iqd,
        flexSettlePreviousAmountIqd: options?.flexSettlePreviousAmountIqd,
        flexCollectNowIqd: options?.flexCollectNowIqd,
        membershipTierAtOrder: options?.membershipTierAtOrder,
        membershipFeeUpgradeTier: options?.membershipFeeUpgradeTier,
        membershipFeeIqd: options?.membershipFeeIqd,
        clubDiscountIqd: options?.clubDiscountIqd,
        clubDeliveryFeeSavedIqd: options?.clubDeliveryFeeSavedIqd,
        clubTotalSavingsIqd: options?.clubTotalSavingsIqd,
        grandTotalOverride: options?.grandTotalOverride,
        warehousePriorityPick: options?.warehousePriorityPick,
        warehouseMysteryGift: options?.warehouseMysteryGift,
        salaryWeekBonusEligible: options?.salaryWeekBonusEligible,
        promoCode: options?.promoCode,
        promoCodeType: options?.promoCodeType,
        promoDiscountIqd: options?.promoDiscountIqd,
        referrerUid: options?.referrerUid,
        hasDaily250Deal: options?.hasDaily250Deal,
        daily250DealProductId: options?.daily250DealProductId,
        onOrderIdAllocated: (allocatedId) => {
          clearedOrderIdsRef.current.add(allocatedId);
          persistStringsToStorage(CLEARED_ORDERS_STORAGE_KEY, [allocatedId]);
        },
      });
      if (created) {
        clearedOrderIdsRef.current.add(created.id);
        persistStringsToStorage(CLEARED_ORDERS_STORAGE_KEY, [created.id]);
        handleClearPendingUpgrade();
        if (options?.promoCodeType === 'referral' && options.promoCode) {
          clearStoredRefCode();
          setPendingRefCode(null);
        }
        void trackFunnelEvent('order_placed', {
          uid: authProfile.user?.uid ?? null,
          orderId: created.id,
          code: options?.promoCode ?? null,
          valueIqd: created.grandTotal,
          language,
        });
        // Clear cart strictly AFTER the Firestore order document is written
        cart.clearCart();
        setConfirmedOrder(created);
        setIsCartOpen(false);
        setOrderCompleteOrder(created);
        browserAlerts.sendBrowserNotification(
          t.confirmation.title,
          `${created.orderNumber} — ${t.confirmation.callNotice}`,
          `order-placed-${created.id}`
        );
      }
    },
    [
      activeDepartment,
      authProfile.profile,
      browserAlerts,
      cart,
      catalog.settings,
      ordersHook,
      t.confirmation.callNotice,
      t.confirmation.title,
    ]
  );

  const handleOrderAgain = useCallback(
    (order: OrderRecord) => {
      reorderedOrderIdsRef.current.add(order.id);
      clearedOrderIdsRef.current.add(order.id);
      persistStringsToStorage(CLEARED_ORDERS_STORAGE_KEY, [order.id]);

      const { addedCount, skippedCount } = cart.reorderFromItems(order.items);
      if (skippedCount > 0) {
        setToastMessage(t.orders.unavailableNotice);
      } else if (addedCount > 0) {
        setToastMessage(t.orders.addedBackNotice);
      }
      setConfirmedOrder(null);
      setIsCartOpen(true);
    },
    [cart, t.orders.addedBackNotice, t.orders.unavailableNotice]
  );

  const handleSelectMarket = useCallback(() => {
    if (activeView === 'market' && catalog.selectedSection === 'all') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    catalog.setSelectedSection('all');
    setActiveView('market');
  }, [activeView, catalog]);

  const handleSelectCategories = useCallback(() => {
    if (activeView === 'categories' && selectedVisualCategoryId === null) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setSelectedVisualCategoryId(null);
    setActiveView('categories');
  }, [activeView, selectedVisualCategoryId]);

  const handleOpenQuickList = useCallback((from: 'market' | 'categories') => {
    setQuickListReturnView(from);
    setActiveView('quicklist');
  }, []);

  const handleSelectDeals = useCallback(() => {
    setActiveDepartment('grocery');
    if (activeView === 'market' && catalog.selectedSection === 'deals') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    catalog.setSelectedSection('deals');
    setActiveView('market');
  }, [activeView, catalog]);

  const handleSelectOrdersView = useCallback(() => {
    setActiveDepartment('grocery');
    if (activeView === 'orders') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setActiveView('orders');
  }, [activeView]);

  const handleSelectProfileView = useCallback(() => {
    setActiveDepartment('grocery');
    if (activeView === 'profile') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setActiveView('profile');
  }, [activeView]);

  const handleGroceryHeaderSearch = useCallback(
    (value: string) => {
      catalog.setSearchQuery(value);
      if (value.trim() && activeView !== 'market') {
        setActiveView('market');
      }
    },
    [activeView, catalog]
  );

  const handleHubSearchGrocery = useCallback(
    (query: string) => {
      catalog.setSearchQuery(query);
      setActiveDepartment('grocery');
      setActiveView('market');
    },
    [catalog]
  );

  const handleBottomNavTab = useCallback(
    (tab: BottomNavTab) => {
      if (tab === 'hub') {
        handleOpenHub();
        return;
      }
      if (tab === 'cart') {
        handleOpenCart();
        return;
      }
      if (tab === 'market') {
        setActiveDepartment('grocery');
        handleSelectMarket();
        return;
      }
      if (tab === 'orders') {
        setActiveDepartment('grocery');
        if (activeView === 'orders') {
          window.scrollTo({ top: 0, behavior: 'smooth' });
          return;
        }
        setActiveView('orders');
        return;
      }
      if (tab === 'profile') {
        setActiveDepartment('grocery');
        if (activeView === 'profile') {
          window.scrollTo({ top: 0, behavior: 'smooth' });
          return;
        }
        setActiveView('profile');
      }
    },
    [activeView, handleOpenCart, handleOpenHub, handleSelectMarket]
  );

  const sharedModals = (
    <>
      <Suspense fallback={null}>
        {isCartOpen && (
          <CartDrawer
            isOpen={isCartOpen}
            t={t}
            language={language}
            categories={catalog.allDepartmentsCategories}
            settings={catalog.settings}
            rewardRules={rewardRules}
            flexConfig={flexConfig}
            clubConfig={clubConfig}
            pendingUpgradeTier={pendingUpgradeTier}
            onClearPendingUpgrade={handleClearPendingUpgrade}
            deliveredOrderCount={deliveredOrderCount}
            capturedRefCode={pendingRefCode}
            isFirstOrder={isFirstOrder}
            profile={authProfile.profile}
            isOnline={isOnline}
            isSubmitting={ordersHook.isSubmitting}
            submitErrorCode={ordersHook.submitErrorCode}
            confirmedOrder={confirmedOrder}
            orderAlert={orderAlert}
            onDismissOrderAlert={handleDismissOrderAlert}
            onClose={handleCloseCart}
            onEditProfile={() => {
              handleCloseCart();
              setActiveDepartment('grocery');
              setActiveView('profile');
            }}
            onPlaceOrder={handlePlaceOrder}
            onViewOrders={() => {
              handleCloseCart();
              setActiveDepartment('grocery');
              setActiveView('orders');
            }}
            onResetConfirmation={() => setConfirmedOrder(null)}
            browserAlertStatus={browserAlerts.status}
            onToggleBrowserAlerts={browserAlerts.toggleAlerts}
          />
        )}

        {orderCompleteOrder && (
          <OrderCompleteScreen
            language={language}
            order={orderCompleteOrder}
            storeWhatsappPhone={catalog.settings.whatsappPhone}
            referralCode={personalReferralCode || authProfile.profile?.referralCode || null}
            customerFirstName={authProfile.profile?.fullName || orderCompleteOrder.customerName}
            scratchCard={
              rewardsSnapshot.scratchCards.find(
                (c) =>
                  c.orderId === orderCompleteOrder.id ||
                  c.orderId === orderCompleteOrder.orderNumber
              ) ?? null
            }
            onClaimScratchCard={handleClaimScratchCard}
            onTrackOrder={() => {
              setOrderCompleteOrder(null);
              setConfirmedOrder(null);
              setActiveDepartment('grocery');
              setActiveView('orders');
            }}
            onClose={() => {
              setOrderCompleteOrder(null);
              setConfirmedOrder(null);
            }}
          />
        )}

        {thankYouModal && (
          <DeliveredThankYouModal
            payload={thankYouModal}
            hasCustomBodyOverride={hasCustomThankYouBody}
            t={t}
            language={language}
            storeWhatsappPhone={catalog.settings.whatsappPhone}
            phoneDisplay={authProfile.profile?.phoneDisplay || ''}
            onContinueShopping={() => {
              if (thankYouModal) {
                markDeliveredPopupSeen(thankYouModal.orderId);
              }
              setThankYouModal(null);
              setActiveDepartment('grocery');
              handleSelectDeals();
            }}
            onClose={() => {
              if (thankYouModal) {
                markDeliveredPopupSeen(thankYouModal.orderId);
              }
              setThankYouModal(null);
            }}
          />
        )}

        {selectedProduct && (
          <ProductDetailModal
            product={selectedProduct}
            categories={catalog.allDepartmentsCategories}
            quantity={selectedProduct ? cart.getQuantity(selectedProduct.id) : 0}
            language={language}
            t={t}
            isFavorite={selectedProduct ? favorites.isFavorite(selectedProduct.id) : false}
            onToggleFavorite={favorites.toggleFavorite}
            onClose={() => setSelectedProduct(null)}
            onIncrement={cart.increment}
            onDecrement={cart.decrement}
          />
        )}

        {(shouldShowFirstTimeOnboarding || replayInstallGuideOpen) && (
          <OnboardingWizard
            language={language}
            onChangeLanguage={setLanguage}
            uid={authProfile.user?.uid ?? null}
            profile={authProfile.profile}
            initialStep="install"
            replayMode={replayInstallGuideOpen}
            initialReferralCode={pendingRefCode}
            brandingInstallVideoUrl={catalog.branding.installVideoUrl}
            logoTextUrl={catalog.branding.logoTextUrl}
            logoIconUrl={catalog.branding.logoIconUrl}
            onSaveProfile={handleSaveProfile}
            onComplete={() => {
              setReplayInstallGuideOpen(false);
              setOnboardingDismissed(true);
            }}
          />
        )}
      </Suspense>

      <FloatingBasketFAB
        t={t}
        language={language}
        activeDepartment={activeDepartment}
        activeView={activeView}
        hasActiveCategoryOrFilter={Boolean(
          catalog.selectedCategoryId !== 'all' ||
            catalog.searchQuery.trim().length > 0 ||
            catalog.selectedSection !== 'all'
        )}
        isSplashVisible={!splashDone}
        isOnboardingVisible={Boolean(
          shouldShowFirstTimeOnboarding || replayInstallGuideOpen
        )}
        isCartOpen={isCartOpen}
        isCheckoutOpen={Boolean(confirmedOrder || orderCompleteOrder)}
        logoIconUrl={catalog.branding.logoIconUrl}
        onOpenCart={handleOpenCart}
      />
    </>
  );

  // OPENING SCREEN: Full-Screen Scattered 12-Department Floating Bubble Hub + Floating Glassy Pill Navbar
  if (activeDepartment === null) {
    return (
      <>
        <RadialDepartmentHub
          t={t}
          language={language}
          departments={departments}
          cartCount={cart.itemCount}
          cartSubtotal={cart.summary.subtotal}
          notifications={notifications}
          browserAlertStatus={browserAlerts.status}
          onToggleBrowserAlerts={browserAlerts.toggleAlerts}
          onChangeLanguage={setLanguage}
          onOpenCart={handleOpenCart}
          onSelectNotification={handleSelectNotification}
          onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
          onSelectDepartment={handleSelectDepartment}
          onSearchGrocery={handleHubSearchGrocery}
          logoTextUrl={catalog.branding.logoTextUrl}
          logoIconUrl={catalog.branding.logoIconUrl}
        />
        {!shouldShowFirstTimeOnboarding && !replayInstallGuideOpen && (
          <MobileBottomNav
            t={t}
            language={language}
            activeView={activeView}
            isHubActive
            isCartOpen={isCartOpen}
            cartCount={cart.itemCount}
            hasActiveOrder={hasActiveOrder}
            logoIconUrl={catalog.branding.logoIconUrl}
            onSelectTab={handleBottomNavTab}
          />
        )}
        {sharedModals}
      </>
    );
  }

  // NON-GROCERY DEPARTMENT VIEW (Clothes, Cosmetics, Home, Electronics, Food & Restaurants)
  if (activeDepartment !== 'grocery' && activeDepartmentConfig) {
    const activeDeptTitle = getDepartmentLabel(activeDepartmentConfig, language);
    return (
      <div
        data-testid="customer-app-shell"
        className="relative flex min-h-[100dvh] w-full flex-col bg-[#F8FAFC] pb-[calc(6rem+var(--safe-area-inset-bottom,env(safe-area-inset-bottom,0px)))] text-[#141A15] md:pb-0"
      >
        <Header
          t={t}
          language={language}
          departmentId={activeDepartment}
          storeName={catalog.settings.storeName}
          departmentTitle={activeDeptTitle}
          logoUrl={catalog.settings.logoUrl}
          logoTextUrl={catalog.branding.logoTextUrl}
          notifications={notifications}
          browserAlertStatus={browserAlerts.status}
          onToggleBrowserAlerts={browserAlerts.toggleAlerts}
          searchQuery={deptSearchQuery}
          onSearchChange={setDeptSearchQuery}
          searchPlaceholder={t.hub.departmentSearchPlaceholder}
          hasActiveOrder={hasActiveOrder}
          onChangeLanguage={setLanguage}
          onSelectNotification={handleSelectNotification}
          onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
          onSelectMarket={() => handleSelectDepartment('grocery')}
          onSelectDeals={handleSelectDeals}
          onSelectOrders={handleSelectOrdersView}
          onSelectProfile={handleSelectProfileView}
          onOpenCart={handleOpenCart}
          onOpenHub={handleOpenHub}
        />

        {primaryActiveOrder &&
          splashDone &&
          !shouldShowFirstTimeOnboarding && (
            <div className="mx-auto w-full max-w-[1400px] px-3 pt-3 sm:px-6 lg:px-8">
              <Suspense fallback={null}>
                <LiveOrderTracker
                  order={primaryActiveOrder}
                  language={language}
                  variant="compact"
                  onOpenOrders={handleSelectOrdersView}
                />
              </Suspense>
            </div>
          )}

        <div className="mx-auto w-full max-w-[1400px] flex-1 px-3 sm:px-6 lg:px-8">
          <Suspense
            fallback={
              <div className="grid grid-cols-2 gap-3 pt-4 sm:grid-cols-3 md:grid-cols-4">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-56 animate-pulse rounded-2xl bg-slate-200/70"
                  />
                ))}
              </div>
            }
          >
            <DepartmentStorefrontPage
              department={activeDepartmentConfig}
              categories={activeDepartmentCategories}
              products={activeDepartmentProducts}
              orders={ordersHook.orders}
              favoriteIds={favorites.favoriteIds}
              language={language}
              t={t}
              lowBandwidthSvgOnly={Boolean(catalog.settings.lowBandwidthCategorySvgOnly)}
              searchQuery={deptSearchQuery}
              onSearchChange={setDeptSearchQuery}
              getQuantity={cart.getQuantity}
              isFavorite={favorites.isFavorite}
              onToggleFavorite={favorites.toggleFavorite}
              onIncrement={cart.increment}
              onAddWithOptions={cart.addWithOptions}
              onDecrement={cart.decrement}
              onOpenDetail={setSelectedProduct}
              onOpenGrocery={() => handleSelectDepartment('grocery')}
              onOpenHub={handleOpenHub}
            />
          </Suspense>
        </div>

        <Footer
          t={t}
          language={language}
          settings={catalog.settings}
        />

        <MobileBottomNav
          t={t}
          language={language}
          activeView="market"
          isCartOpen={isCartOpen}
          cartCount={cart.itemCount}
          hasActiveOrder={hasActiveOrder}
          logoIconUrl={catalog.branding.logoIconUrl}
          onSelectTab={handleBottomNavTab}
        />

        {sharedModals}
      </div>
    );
  }

  return (
    <div
      data-testid="customer-app-shell"
      className="relative flex min-h-[100dvh] w-full flex-col bg-[#F8FAFC] pb-[calc(6rem+var(--safe-area-inset-bottom,env(safe-area-inset-bottom,0px)))] text-[#141A15] md:pb-0"
    >
      <Header
        t={t}
        language={language}
        departmentId="grocery"
        storeName={catalog.settings.storeName}
        logoUrl={catalog.settings.logoUrl}
        logoTextUrl={catalog.branding.logoTextUrl}
        notifications={notifications}
        browserAlertStatus={browserAlerts.status}
        onToggleBrowserAlerts={browserAlerts.toggleAlerts}
        searchQuery={catalog.searchQuery}
        onSearchChange={handleGroceryHeaderSearch}
        searchPlaceholder={t.storefront.searchPlaceholder}
        activeView={activeView}
        isDealsActive={activeView === 'market' && catalog.selectedSection === 'deals'}
        hasActiveOrder={hasActiveOrder}
        onChangeLanguage={setLanguage}
        onSelectNotification={handleSelectNotification}
        onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
        onSelectMarket={handleSelectMarket}
        onSelectDeals={handleSelectDeals}
        onSelectOrders={handleSelectOrdersView}
        onSelectProfile={handleSelectProfileView}
        onOpenCart={handleOpenCart}
        onOpenHub={handleOpenHub}
      />

      {primaryActiveOrder &&
        activeView !== 'orders' &&
        splashDone &&
        !shouldShowFirstTimeOnboarding && (
          <div className="mx-auto w-full max-w-[1400px] px-3 pt-3 sm:px-6 lg:px-8">
            <Suspense fallback={null}>
              <LiveOrderTracker
                order={primaryActiveOrder}
                language={language}
                variant="compact"
                onOpenOrders={handleSelectOrdersView}
              />
            </Suspense>
          </div>
        )}

      {orderAlert && activeView !== 'orders' && (
        <div className="mx-auto w-full max-w-[1400px] px-3 pt-3 sm:px-6 lg:px-8">
          <OrderStatusBanner
            alert={orderAlert}
            t={t}
            onDismiss={handleDismissOrderAlert}
          />
        </div>
      )}

      {toastMessage && (
        <div
          role="status"
          className="fixed top-[calc(4rem+env(safe-area-inset-top))] left-1/2 z-50 flex w-[calc(100vw-24px)] max-w-md -translate-x-1/2 items-center justify-between gap-3 rounded-2xl border border-[#BCE0CA] bg-[#141A15] px-4 py-2.5 text-xs font-semibold text-white shadow-lg"
        >
          <span className="flex items-center gap-2">
            <CheckCircle2
              className="h-4 w-4 shrink-0 text-[#86D9A6]"
              aria-hidden="true"
            />
            <span>{toastMessage}</span>
          </span>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            aria-label={t.cart.close}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-white/80 hover:text-white active:scale-95"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      <div className="animate-dept-page-enter mx-auto w-full max-w-[1400px] flex-1 px-3 sm:px-6 lg:px-8">
        <Suspense
          fallback={
            <div className="grid grid-cols-2 gap-3 pt-4 sm:grid-cols-3 md:grid-cols-4">
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={i}
                  className="h-56 animate-pulse rounded-2xl bg-slate-200/70"
                />
              ))}
            </div>
          }
        >
          {activeView === 'market' && (
            <MarketPage
              t={t}
              language={language}
              settings={catalog.settings}
              logoTextUrl={catalog.branding.logoTextUrl}
              banners={catalog.banners}
              categories={catalog.categories}
              allActiveProducts={catalog.allActiveProducts}
              orders={ordersHook.orders}
              favoriteIds={favorites.favoriteIds}
              profile={authProfile.profile}
              rewardRules={rewardRules}
              clubConfig={clubConfig}
              cartSubtotalIqd={cart.summary.subtotal}
              pendingUpgradeTier={pendingUpgradeTier}
              onAttachUpgradeToCart={handleAttachUpgradeToCart}
              onClearPendingUpgrade={handleClearPendingUpgrade}
              onStartOnboarding={() => setOnboardingDismissed(false)}
              streak={rewardsSnapshot.streak}
              activeZone={activeZone}
              selectedCategory={catalog.selectedCategory}
              selectedCategoryId={catalog.selectedCategoryId}
              selectedSubcategoryId={catalog.selectedSubcategoryId}
              selectedSection={catalog.selectedSection}
              searchQuery={catalog.searchQuery}
              visibleProducts={catalog.visibleProducts}
              status={catalog.status}
              hasMore={catalog.hasMore}
              loadingMore={catalog.loadingMore}
              isOnline={isOnline}
              getQuantity={cart.getQuantity}
              isFavorite={favorites.isFavorite}
              onToggleFavorite={favorites.toggleFavorite}
              onSearchChange={catalog.setSearchQuery}
              onSelectCategory={catalog.selectCategory}
              onSelectSubcategory={catalog.setSelectedSubcategoryId}
              onSelectSection={catalog.setSelectedSection}
              onResetFilters={catalog.resetFilters}
              onLoadMore={() => void catalog.loadMoreProducts()}
              onRetry={catalog.retryLoad}
              onIncrement={cart.increment}
              onDecrement={cart.decrement}
              onOpenDetail={(prod) => {
                setSelectedProduct(prod);
                void trackFunnelEvent('product_viewed', {
                  uid: authProfile.user?.uid ?? null,
                  productId: prod.id,
                  valueIqd: prod.ourPrice,
                  language,
                });
              }}
              onOpenCategoriesGrid={handleSelectCategories}
              onOpenQuickList={() => handleOpenQuickList('market')}
              onOpenCart={handleOpenCart}
            />
          )}

          {activeView === 'categories' && (
            <CategoriesPage
              t={t}
              language={language}
              categories={catalog.categories}
              allProducts={catalog.allActiveProducts}
              selectedCategoryId={selectedVisualCategoryId}
              logoTextUrl={catalog.branding.logoTextUrl}
              lowBandwidthMode={Boolean(catalog.settings.lowBandwidthCategorySvgOnly)}
              getQuantity={cart.getQuantity}
              isFavorite={favorites.isFavorite}
              onToggleFavorite={favorites.toggleFavorite}
              onSelectCategory={setSelectedVisualCategoryId}
              onOpenQuickList={() => handleOpenQuickList('categories')}
              onIncrement={cart.increment}
              onDecrement={cart.decrement}
              onOpenDetail={(prod) => {
                setSelectedProduct(prod);
                void trackFunnelEvent('product_viewed', {
                  uid: authProfile.user?.uid ?? null,
                  productId: prod.id,
                  valueIqd: prod.ourPrice,
                  language,
                });
              }}
            />
          )}

          {activeView === 'quicklist' && (
            <QuickShoppingListPage
              t={t}
              language={language}
              categories={catalog.categories}
              allProducts={catalog.allActiveProducts}
              orders={ordersHook.orders}
              savedLists={savedLists}
              cartProducts={cart.lines.map((l) => l.product)}
              onSaveLists={handleSaveLists}
              getQuantity={cart.getQuantity}
              isFavorite={favorites.isFavorite}
              onToggleFavorite={favorites.toggleFavorite}
              onBack={() => setActiveView(quickListReturnView)}
              onIncrement={cart.increment}
              onDecrement={cart.decrement}
              onOpenDetail={(prod) => {
                setSelectedProduct(prod);
                void trackFunnelEvent('product_viewed', {
                  uid: authProfile.user?.uid ?? null,
                  productId: prod.id,
                  valueIqd: prod.ourPrice,
                  language,
                });
              }}
            />
          )}

          {activeView === 'orders' && (
            <OrdersPage
              t={t}
              language={language}
              orders={ordersHook.orders}
              loading={ordersHook.loading}
              lifetimeSavings={lifetimeSavings}
              deliveredOrderCount={deliveredOrderCount}
              scratchCards={rewardsSnapshot.scratchCards}
              onClaimScratchCard={handleClaimScratchCard}
              browserAlertStatus={browserAlerts.status}
              onToggleBrowserAlerts={browserAlerts.toggleAlerts}
              orderAlert={orderAlert}
              onDismissOrderAlert={handleDismissOrderAlert}
              onOrderAgain={handleOrderAgain}
              onStartShopping={handleSelectMarket}
              uid={authProfile.user?.uid ?? null}
              profile={authProfile.profile}
              storeWhatsappPhone={catalog.settings.whatsappPhone}
              storyClaims={storyClaims}
              onStoryClaimSubmitted={(claim) =>
                setStoryClaims((prev) => [claim, ...prev.filter((c) => c.id !== claim.id)])
              }
            />
          )}

          {activeView === 'profile' && (
            <ProfilePage
              t={t}
              language={language}
              onChangeLanguage={setLanguage}
              profile={
                authProfile.profile && personalReferralCode
                  ? { ...authProfile.profile, referralCode: personalReferralCode }
                  : authProfile.profile
              }
              uid={authProfile.user?.uid ?? null}
              isVerifiedAdmin={isVerifiedAdmin}
              anonymousDisabled={authProfile.anonymousDisabled}
              contactLinks={catalog.settings.contactLinks ?? []}
              lifetimeSavings={lifetimeSavings}
              deliveredOrderCount={deliveredOrderCount}
              orders={ordersHook.orders}
              rewardRules={rewardRules}
              flexConfig={flexConfig}
              clubConfig={clubConfig}
              pendingUpgradeTier={pendingUpgradeTier}
              onAttachUpgradeToCart={handleAttachUpgradeToCart}
              onClearPendingUpgrade={handleClearPendingUpgrade}
              streak={rewardsSnapshot.streak}
              cities={cities}
              zones={zones}
              browserAlertStatus={browserAlerts.status}
              onToggleBrowserAlerts={browserAlerts.toggleAlerts}
              onSaveProfile={handleSaveProfile}
              onSaveRetentionPrefs={handleSaveRetentionPrefs}
              onUseWalletNextOrder={handleOpenCart}
              onPayFlexNextOrder={() => {
                try {
                  window.sessionStorage.setItem(
                    FLEX_AUTOCHECK_SETTLE_SESSION_KEY,
                    '1'
                  );
                } catch {
                  // ignore storage errors
                }
                if (cart.itemCount > 0) {
                  handleOpenCart();
                } else {
                  setActiveDepartment('grocery');
                  setActiveView('market');
                }
              }}
              onOpenInstallGuide={() => setReplayInstallGuideOpen(true)}
              onOpenAdminPanel={() => navigateAppRoute('/admin')}
              referralStats={referralStats}
              storyClaims={storyClaims}
              storeWhatsappPhone={catalog.settings.whatsappPhone}
              onStoryClaimSubmitted={(claim) =>
                setStoryClaims((prev) => [claim, ...prev.filter((c) => c.id !== claim.id)])
              }
              onLogoutReset={async () => {
                cart.clearCart();
                await authProfile.logoutAndReset();
                setConfirmedOrder(null);
                setOrderCompleteOrder(null);
                setIsCartOpen(false);
                setActiveView('market');
              }}
            />
          )}
        </Suspense>
      </div>

      <Footer
        t={t}
        language={language}
        settings={catalog.settings}
      />

      <MobileBottomNav
        t={t}
        language={language}
        activeView={activeView}
        isCartOpen={isCartOpen}
        cartCount={cart.itemCount}
        hasActiveOrder={hasActiveOrder}
        logoIconUrl={catalog.branding.logoIconUrl}
        onSelectTab={handleBottomNavTab}
      />

      {sharedModals}
    </div>
  );
}
