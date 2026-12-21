import { Suspense, lazy, useCallback, useEffect, useMemo, useState, type ComponentType } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import {
  ArrowLeft,
  BarChart3,
  Bike,
  Briefcase,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  Crown,
  FolderTree,
  Gauge,
  Image as ImageIcon,
  KeyRound,
  Layers,
  LayoutTemplate,
  Lock,
  LogOut,
  Megaphone,
  Menu,
  Package,
  PackageCheck,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Store,
  Tag,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { BrandWordmarkLogo } from '../components/BrandWordmarkLogo';
import { SponsoredTagSvg } from '../components/icons/BrandIcons';
import { APP_CONFIG } from '../config/appConfig';
import { DEFAULT_STORE_SETTINGS } from '../data/erbilSeedData';
import { auth, db } from '../lib/firebase';
import {
  clearPortalSession,
  fetchAdminRecord,
  fetchCmsTranslations,
  fetchStoreSettings,
  loadCachedLanguage,
  saveCachedLanguage,
  seedSampleCatalogToFirestore,
  signInAdminWithEmailPassword,
  signInAdminWithGoogle,
  signOutCurrentUser,
} from '../services/firestoreService';
import type {
  AdminTabId,
  AdminUserRecord,
  AuditLogEntry,
  Banner,
  BlockedPhoneRecord,
  BrandingSettings,
  Category,
  ClubSettingsConfig,
  CmsTranslationsDoc,
  DriverAccountRecord,
  DriverRateConfig,
  ExcelBackupStatus,
  FlexSettingsConfig,
  FunnelEventRecord,
  Language,
  OrderRecord,
  OwnerAuthSettings,
  PartnerActionRequest,
  PartnerPayoutRecord,
  PartnerRecord,
  PartnerSaleRecord,
  Product,
  PromoCodeRecord,
  StoreSettings,
  StoryClaimRecord,
  UserProfile,
  WarehouseStaffRecord,
} from '../types/grocery';
import {
  DEFAULT_OWNER_USERNAME,
  isPortalRoleAllowedForAdmin,
  type OwnerPortalSession,
} from '../utils/ownerAuthLogic';
import {
  checkCurrentGoogleUserIsWhitelistedOwner,
  persistOwnerPortalSessions,
} from '../utils/ownerSecurity';
import {
  clearOwnerAuthSessionStorage,
  loadActiveOwnerAuthSession,
} from '../utils/unifiedAuth';
import { getVisibleAdminTabs } from '../utils/adminLogic';
import { DEFAULT_DRIVER_RATE_CONFIG } from '../utils/driverMetrics';
import {
  buildWeeklyBackupWorkbook,
  downloadExcelBytes,
  evaluateWeeklyBackupStatus,
} from '../utils/excelProducts';
import { navigateAppRoute } from '../utils/secretAdminUnlock';
import { WeeklyBackupBanner } from './components/WeeklyBackupBanner';
import { ADMIN_TRANSLATIONS } from './i18n/adminTranslations';
import {
  ensureDefaultTestAccountsSeededAdmin,
  fetchAdminUsersList,
  fetchAllBannersAdmin,
  fetchAllCategoriesAdmin,
  fetchAllDriversAdmin,
  fetchAllProductsAdmin,
  fetchAllUsersAdmin,
  fetchAllWarehouseStaffAdmin,
  fetchAuditLogsAdmin,
  fetchBlockedPhonesAdmin,
  fetchBrandingSettingsAdmin,
  fetchDriverRatesAdmin,
  fetchExcelBackupStatusAdmin,
  fetchOwnerAuthSettingsAdmin,
  recordWeeklyExcelBackupAdmin,
  subscribeToAllOrdersAdmin,
  type AdminActor,
} from './services/adminFirestoreService';
import { mergeBrandingSettings } from '../utils/storefrontCatalogLogic';
import { AdminUsersTab } from './tabs/AdminUsersTab';
import { AuditLogTab } from './tabs/AuditLogTab';
import { CategoriesTab } from './tabs/CategoriesTab';
import { CeoCommandCenterTab } from './tabs/CeoCommandCenterTab';
import { CustomersTab } from './tabs/CustomersTab';
import { DriversTab } from './tabs/DriversTab';
import { FlexReceivablesTab } from './tabs/FlexReceivablesTab';
import { GrowthPromosTab } from './tabs/GrowthPromosTab';
import { HomeEditorTab } from './tabs/HomeEditorTab';
import { InvestorsTab } from './tabs/InvestorsTab';
import { MembershipCardsTab } from './tabs/MembershipCardsTab';
import { OrdersTab } from './tabs/OrdersTab';
import { ProductsTab } from './tabs/ProductsTab';
import { QuickPriceEditorTab } from './tabs/QuickPriceEditorTab';
import { ReportsTab } from './tabs/ReportsTab';
import { SettingsTab } from './tabs/SettingsTab';
import { SponsoredAdsTab } from './tabs/SponsoredAdsTab';
import { StoreControlTab } from './tabs/StoreControlTab';
import { TopPersonPromoTab } from './tabs/TopPersonPromoTab';
import { DEFAULT_CLUB_CONFIG } from '../utils/clubEngine';
import { fetchClubConfig } from '../services/clubFirestoreService';
import {
  DEFAULT_FLEX_CONFIG,
  computeFlexAdminKpis,
} from '../utils/flexBnpl';
import {
  fetchFlexConfig,
  saveFlexConfigAdmin,
} from '../services/flexFirestoreService';
import { fetchFunnelEventsAdmin } from '../services/funnelService';
import {
  fetchAllPartnerPayoutsAdmin,
  fetchAllPartnerRequestsAdmin,
  fetchAllPartnerSalesAdmin,
  fetchAllPartnersAdmin,
} from '../services/partnerFirestoreService';
import {
  fetchAllPromoCodesAdmin,
  fetchAllStoryClaimsAdmin,
} from '../services/viralFirestoreService';

const AdminMediaManager = lazy(() =>
  import('../components/admin/AdminMediaManager').then((m) => ({
    default: m.AdminMediaManager,
  }))
);

const OwnerLoginGate = lazy(() =>
  import('../components/admin/OwnerLoginGate').then((m) => ({
    default: m.OwnerLoginGate,
  }))
);

const AdminWarehouseManager = lazy(() =>
  import('../components/admin/AdminWarehouseManager').then((m) => ({
    default: m.AdminWarehouseManager,
  }))
);

const ResetOrdersModal = lazy(() =>
  import('../components/admin/ResetOrdersModal').then((m) => ({
    default: m.ResetOrdersModal,
  }))
);

const AdminSecuritySettings = lazy(() =>
  import('../components/admin/AdminSecuritySettings').then((m) => ({
    default: m.AdminSecuritySettings,
  }))
);

const AdminSeasonalMaskTab = lazy(
  () => import('../components/admin/AdminSeasonalMaskTab')
);

type AuthGateState = 'checking' | 'login' | 'denied' | 'authorized';

const LANG_OPTIONS: Array<{ code: Language; label: string }> = [
  { code: 'ku', label: 'کوردی' },
  { code: 'ar', label: 'العربية' },
  { code: 'en', label: 'EN' },
];

const TAB_ICONS: Record<AdminTabId, ComponentType<{ className?: string }>> = {
  ceo: Gauge,
  orders: ClipboardList,
  warehouse: PackageCheck,
  storeControl: Sliders,
  seasonalMask: Layers,
  quickPrices: Tag,
  membership: Crown,
  sponsoredAds: SponsoredTagSvg,
  topPromoters: Trophy,
  products: Package,
  investors: Briefcase,
  flex: CreditCard,
  growth: Megaphone,
  categories: FolderTree,
  media: ImageIcon,
  customers: Users,
  drivers: Bike,
  home: LayoutTemplate,
  settings: Settings,
  security: KeyRound,
  reports: BarChart3,
  audit: ShieldCheck,
  admins: Lock,
};

export default function AdminApp() {
  const [language, setLanguage] = useState<Language>(() => loadCachedLanguage());
  const [authState, setAuthState] = useState<AuthGateState>('checking');
  const [adminUser, setAdminUser] = useState<AdminUserRecord | null>(null);
  const [activeTab, setActiveTab] = useState<AdminTabId>('ceo');
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  // Login error state
  const [loginError, setLoginError] = useState<string | null>(null);
  const [ownerPasswordSession, setOwnerPasswordSession] =
    useState<OwnerPortalSession | null>(() => loadActiveOwnerAuthSession());
  const [signedInViaGoogle, setSignedInViaGoogle] = useState<boolean>(
    () => loadActiveOwnerAuthSession()?.authMethod === 'google'
  );
  const [currentGoogleEmail, setCurrentGoogleEmail] = useState<string | null>(
    () => loadActiveOwnerAuthSession()?.email ?? null
  );

  // Admin workspace data state
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [banners, setBanners] = useState<Banner[]>([]);
  const [branding, setBranding] = useState<BrandingSettings>(() =>
    mergeBrandingSettings()
  );
  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_STORE_SETTINGS);
  const [cms, setCms] = useState<CmsTranslationsDoc>({});
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [drivers, setDrivers] = useState<DriverAccountRecord[]>([]);
  const [warehouseStaff, setWarehouseStaff] = useState<WarehouseStaffRecord[]>([]);
  const [ownerAuthSettings, setOwnerAuthSettings] = useState<OwnerAuthSettings>({
    username: DEFAULT_OWNER_USERNAME,
    salt: 'suppermart-owner-v1',
  });
  const [seedingAccounts, setSeedingAccounts] = useState(false);
  const [driverRates, setDriverRates] = useState<DriverRateConfig>(
    DEFAULT_DRIVER_RATE_CONFIG
  );
  const [blockedPhones, setBlockedPhones] = useState<BlockedPhoneRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [adminUsers, setAdminUsers] = useState<AdminUserRecord[]>([]);
  const [partners, setPartners] = useState<PartnerRecord[]>([]);
  const [partnerSales, setPartnerSales] = useState<PartnerSaleRecord[]>([]);
  const [partnerPayouts, setPartnerPayouts] = useState<PartnerPayoutRecord[]>([]);
  const [partnerRequests, setPartnerRequests] = useState<PartnerActionRequest[]>([]);
  const [flexConfig, setFlexConfig] = useState<FlexSettingsConfig>(DEFAULT_FLEX_CONFIG);
  const [clubConfig, setClubConfig] = useState<ClubSettingsConfig>(DEFAULT_CLUB_CONFIG);
  const [promoCodes, setPromoCodes] = useState<PromoCodeRecord[]>([]);
  const [storyClaims, setStoryClaims] = useState<StoryClaimRecord[]>([]);
  const [funnelEvents, setFunnelEvents] = useState<FunnelEventRecord[]>([]);
  const [dataLoading, setDataLoading] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [backupStatus, setBackupStatus] = useState<ExcelBackupStatus>({
    lastExcelBackupAtMs: null,
    lastExcelBackupBy: '',
  });
  const [backupStatusLoaded, setBackupStatusLoaded] = useState(false);
  const [downloadingBackup, setDownloadingBackup] = useState(false);
  const [backupToast, setBackupToast] = useState<string | null>(null);
  const [resetOrdersModalOpen, setResetOrdersModalOpen] = useState(false);

  const t = ADMIN_TRANSLATIONS[language];
  const dir = language === 'en' ? 'ltr' : 'rtl';

  useEffect(() => {
    document.documentElement.dir = dir;
    document.documentElement.lang = language === 'ku' ? 'ckb' : language;
    saveCachedLanguage(language);
  }, [dir, language]);

  // Strict Owner-Only auth listener: accepts ONLY whitelisted Primary/Backup Google Owner, verified owner password portal session, OR Firebase owner in admins/{uid}
  useEffect(() => {
    let active = true;
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (!active) return;

      // 1. Check whitelisted Primary or Backup Google Owner account
      if (user && !user.isAnonymous && user.email && user.emailVerified) {
        try {
          const googleCheck = await checkCurrentGoogleUserIsWhitelistedOwner(user);
          if (!active) return;
          if (googleCheck.authorized && googleCheck.email) {
            setSignedInViaGoogle(true);
            setCurrentGoogleEmail(googleCheck.email);
            persistOwnerPortalSessions({
              uid: user.uid,
              username: DEFAULT_OWNER_USERNAME,
              email: googleCheck.email,
              authMethod: 'google',
              sessionProof: `google:${user.uid}`,
            });
            setAdminUser({
              uid: user.uid,
              email: googleCheck.email,
              role: 'owner',
            });
            setAuthState('authorized');
            return;
          }
        } catch {
          if (!active) return;
        }
      }

      // 2. Check verified Owner Password portal session against live Firestore portalSessions/{uid}
      const storedOwnerSession: OwnerPortalSession | null =
        ownerPasswordSession ?? loadActiveOwnerAuthSession();

      if (
        user &&
        storedOwnerSession &&
        storedOwnerSession.uid === user.uid &&
        storedOwnerSession.authMethod === 'password'
      ) {
        try {
          const portalSnap = await getDoc(doc(db, 'portalSessions', user.uid));
          if (!active) return;
          const pd = portalSnap.exists() ? portalSnap.data() : null;
          const isLiveOwnerPortal =
            Boolean(pd) &&
            pd?.role === 'owner' &&
            typeof pd?.expiresAtMs === 'number' &&
            pd.expiresAtMs > Date.now();

          if (isLiveOwnerPortal) {
            setSignedInViaGoogle(false);
            setCurrentGoogleEmail(null);
            setAdminUser({
              uid: user.uid,
              email: `${storedOwnerSession.username}@suppermart.owner`,
              role: 'owner',
            });
            setAuthState('authorized');
            return;
          }
        } catch {
          if (!active) return;
        }

        // Stored browser session is stale, expired, or was replaced by another portal role
        clearOwnerAuthSessionStorage();
        setOwnerPasswordSession(null);
      }

      if (!user) {
        setSignedInViaGoogle(false);
        setCurrentGoogleEmail(null);
        setAdminUser(null);
        setAuthState((prev) => (prev === 'denied' ? 'denied' : 'login'));
        return;
      }

      if (user.isAnonymous) {
        setSignedInViaGoogle(false);
        setCurrentGoogleEmail(null);
        setAdminUser(null);
        setAuthState('login');
        return;
      }

      setAuthState('checking');
      const record = await fetchAdminRecord(user);
      if (!active) return;

      // Strictly lock /admin to Owners only — staff, drivers, and customers are blocked
      if (!record || !isPortalRoleAllowedForAdmin(record.role)) {
        await signOutCurrentUser().catch(() => undefined);
        if (!active) return;
        clearOwnerAuthSessionStorage();
        setSignedInViaGoogle(false);
        setCurrentGoogleEmail(null);
        setAdminUser(null);
        setAuthState('denied');
        return;
      }

      const isGoogleProvider = user.providerData.some(
        (p) => p.providerId === 'google.com'
      );
      setSignedInViaGoogle(isGoogleProvider);
      setCurrentGoogleEmail(
        isGoogleProvider && user.email ? user.email.toLowerCase() : null
      );
      setAdminUser(record);
      setAuthState('authorized');
      const allowed = getVisibleAdminTabs(record.role);
      setActiveTab((prev) =>
        allowed.includes(prev) ? prev : record.role === 'owner' ? 'ceo' : 'orders'
      );
    });

    return () => {
      active = false;
      unsub();
    };
  }, [ownerPasswordSession]);

  const visibleTabs = useMemo(
    () => (adminUser ? getVisibleAdminTabs(adminUser.role) : []),
    [adminUser]
  );

  const actor: AdminActor | null = useMemo(() => {
    if (!adminUser) return null;
    return {
      uid: adminUser.uid,
      email: adminUser.email,
      role: adminUser.role,
    };
  }, [adminUser]);

  const loadCatalogAndSettings = useCallback(async () => {
    if (!adminUser) return;
    setDataLoading(true);
    try {
      const [prods, cats, liveCms] = await Promise.all([
        fetchAllProductsAdmin(),
        fetchAllCategoriesAdmin(),
        fetchCmsTranslations(),
      ]);
      setProducts(prods);
      setCategories(cats);
      setCms(liveCms);

      if (adminUser.role === 'owner') {
        const [
          liveSettings,
          liveBranding,
          liveBanners,
          liveUsers,
          liveBlocked,
          liveLogs,
          liveAdmins,
          liveBackupStatus,
          liveDrivers,
          liveDriverRates,
          liveWarehouseStaff,
          liveOwnerAuth,
          livePartners,
          livePartnerSales,
          livePartnerPayouts,
          livePartnerRequests,
          liveFlexConfig,
          liveClubConfig,
          livePromoCodes,
          liveStoryClaims,
          liveFunnelEvents,
        ] = await Promise.all([
          fetchStoreSettings(),
          fetchBrandingSettingsAdmin(),
          fetchAllBannersAdmin(),
          fetchAllUsersAdmin(),
          fetchBlockedPhonesAdmin(),
          fetchAuditLogsAdmin(150),
          fetchAdminUsersList(),
          fetchExcelBackupStatusAdmin(),
          fetchAllDriversAdmin(),
          fetchDriverRatesAdmin(),
          fetchAllWarehouseStaffAdmin(),
          fetchOwnerAuthSettingsAdmin(),
          fetchAllPartnersAdmin().catch(() => []),
          fetchAllPartnerSalesAdmin().catch(() => []),
          fetchAllPartnerPayoutsAdmin().catch(() => []),
          fetchAllPartnerRequestsAdmin().catch(() => []),
          fetchFlexConfig().catch(() => DEFAULT_FLEX_CONFIG),
          fetchClubConfig().catch(() => DEFAULT_CLUB_CONFIG),
          fetchAllPromoCodesAdmin().catch(() => []),
          fetchAllStoryClaimsAdmin().catch(() => []),
          fetchFunnelEventsAdmin(30).catch(() => []),
        ]);
        setSettings(liveSettings);
        setBranding(liveBranding);
        setBanners(liveBanners);
        setUsers(liveUsers);
        setBlockedPhones(liveBlocked);
        setAuditLogs(liveLogs);
        setAdminUsers(liveAdmins);
        setBackupStatus(liveBackupStatus);
        setDrivers(liveDrivers);
        setDriverRates(liveDriverRates);
        setWarehouseStaff(liveWarehouseStaff);
        setOwnerAuthSettings(liveOwnerAuth);
        setPartners(livePartners);
        setPartnerSales(livePartnerSales);
        setPartnerPayouts(livePartnerPayouts);
        setPartnerRequests(livePartnerRequests);
        setFlexConfig(liveFlexConfig);
        setClubConfig(liveClubConfig);
        setPromoCodes(livePromoCodes);
        setStoryClaims(liveStoryClaims);
        setFunnelEvents(liveFunnelEvents);
        setBackupStatusLoaded(true);
      }
    } catch (err) {
      console.error('Admin data load error:', err);
    } finally {
      setDataLoading(false);
    }
  }, [adminUser]);

  // Real-time orders subscription + initial tab data load when authorized
  useEffect(() => {
    if (authState !== 'authorized' || !adminUser || !auth.currentUser) return;

    setOrdersLoading(true);
    const unsubOrders = subscribeToAllOrdersAdmin(
      (list) => {
        setOrders(list);
        setOrdersLoading(false);
      },
      () => {
        setOrdersLoading(false);
      }
    );

    void loadCatalogAndSettings();

    return () => {
      unsubOrders();
    };
  }, [authState, adminUser, loadCatalogAndSettings]);

  const handleOwnerPasswordUnlocked = useCallback((session: OwnerPortalSession) => {
    setLoginError(null);
    setOwnerPasswordSession(session);
    const isGoogle = session.authMethod === 'google';
    setSignedInViaGoogle(isGoogle);
    setCurrentGoogleEmail(isGoogle ? (session.email ?? null) : null);
    setAdminUser({
      uid: session.uid,
      email: session.email || `${session.username}@suppermart.owner`,
      role: 'owner',
    });
    setAuthState('authorized');
  }, []);

  const handleFirebaseEmailLogin = async (email: string, pass: string) => {
    setLoginError(null);
    try {
      await signInAdminWithEmailPassword(email, pass);
    } catch {
      setLoginError(t.login.invalidCreds);
      throw new Error('Invalid credentials');
    }
  };

  const handleFirebaseGoogleLogin = async () => {
    setLoginError(null);
    try {
      await signInAdminWithGoogle();
    } catch {
      setLoginError(t.login.invalidCreds);
      throw new Error('Google sign-in failed');
    }
  };

  const handleSignOut = async () => {
    clearOwnerAuthSessionStorage();
    setOwnerPasswordSession(null);
    setSignedInViaGoogle(false);
    setCurrentGoogleEmail(null);
    await clearPortalSession().catch(() => undefined);
    await signOutCurrentUser().catch(() => undefined);
    setAdminUser(null);
    setAuthState('login');
  };

  const handleSeedDefaultTestAccounts = useCallback(async () => {
    if (!actor || actor.role !== 'owner') return;
    setSeedingAccounts(true);
    try {
      const res = await ensureDefaultTestAccountsSeededAdmin(actor);
      await loadCatalogAndSettings();
      const parts: string[] = [];
      if (res.createdStaff) parts.push('staff1 (Warehouse)');
      if (res.createdDriver) parts.push('driver1 (Driver)');
      if (res.initializedOwner) parts.push('owner (initialized)');
      setBackupToast(
        parts.length > 0
          ? `Created sample test accounts in Firestore: ${parts.join(', ')}`
          : 'Sample test accounts already exist in Firestore.'
      );
    } catch (err) {
      console.error('Seed default test accounts failed:', err);
    } finally {
      setSeedingAccounts(false);
    }
  }, [actor, loadCatalogAndSettings]);

  const handleSeedCatalog = async () => {
    if (!adminUser || adminUser.role !== 'owner') return;
    setSeeding(true);
    try {
      await seedSampleCatalogToFirestore();
      await loadCatalogAndSettings();
    } finally {
      setSeeding(false);
    }
  };

  const backupDueStatus = useMemo(
    () => evaluateWeeklyBackupStatus(backupStatus.lastExcelBackupAtMs),
    [backupStatus.lastExcelBackupAtMs]
  );

  const handleDownloadWeeklyBackup = useCallback(async () => {
    if (!actor || actor.role !== 'owner') return;
    setDownloadingBackup(true);
    setBackupToast(null);
    try {
      const result = buildWeeklyBackupWorkbook(products, orders, categories);
      downloadExcelBytes(result.filename, result.bytes);
      const updated = await recordWeeklyExcelBackupAdmin(actor, {
        productsCount: result.productsCount,
        weeklyOrdersCount: result.weeklyOrdersCount,
        filename: result.filename,
      });
      setBackupStatus(updated);
      setBackupToast(
        t.backup.backupSuccessToast
          .replace('{products}', String(result.productsCount))
          .replace('{orders}', String(result.weeklyOrdersCount))
      );
    } catch (err) {
      console.error('Weekly Excel backup failed:', err);
    } finally {
      setDownloadingBackup(false);
    }
  }, [actor, categories, orders, products, t.backup.backupSuccessToast]);

  const newOrdersCount = useMemo(
    () => orders.filter((o) => o.status === 'New').length,
    [orders]
  );

  const flexOverdueCount = useMemo(
    () => computeFlexAdminKpis(users, flexConfig).overdueCount,
    [users, flexConfig]
  );

  const pendingStoryClaimsCount = useMemo(
    () => storyClaims.filter((c) => c.status === 'pending_review').length,
    [storyClaims]
  );

  // Language switcher bar reusable across login / denied / workspace
  const renderLanguageSwitcher = () => (
    <div
      className="inline-flex items-center rounded-lg border border-[#D4DAD2] bg-white p-0.5"
      role="group"
      aria-label="Admin language"
    >
      {LANG_OPTIONS.map((opt) => (
        <button
          key={opt.code}
          type="button"
          onClick={() => setLanguage(opt.code)}
          className={`min-h-[44px] rounded-md px-2.5 text-xs font-semibold transition-colors ${
            language === opt.code
              ? 'bg-[#15663C] text-white'
              : 'text-[#3C463E] hover:bg-[#F3F5F2]'
          }`}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );

  // 1. Checking auth state
  if (authState === 'checking') {
    return (
      <div
        dir={dir}
        className="flex min-h-screen items-center justify-center bg-[#F6F7F5] p-6"
      >
        <div className="w-full max-w-sm rounded-xl border border-[#E4E7E2] bg-white p-8 text-center">
          <div className="mx-auto mb-4 h-9 w-9 animate-spin rounded-full border-2 border-[#E4E7E2] border-t-[#15663C]" />
          <p className="text-sm font-medium text-[#3C463E]">
            {t.login.signingIn}
          </p>
        </div>
      </div>
    );
  }

  // 2. Access Denied state (non-admin signed out immediately)
  if (authState === 'denied') {
    return (
      <div
        dir={dir}
        className="flex min-h-screen flex-col items-center justify-center bg-[#F6F7F5] p-5"
      >
        <div className="mb-4">{renderLanguageSwitcher()}</div>
        <div className="w-full max-w-md rounded-xl border border-[#F2C3C1] bg-white p-7 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-xl bg-[#FDF1F0] text-[#B42318]">
            <ShieldAlert className="h-7 w-7" />
          </div>
          <h1 className="text-xl font-bold text-[#141A15]">
            {t.accessDenied.title}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#5B665D]">
            {t.accessDenied.body}
          </p>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <button
              type="button"
              onClick={() => {
                setLoginError(null);
                setAuthState('login');
              }}
              className="min-h-[48px] flex-1 rounded-lg bg-[#15663C] px-4 text-sm font-semibold text-white hover:bg-[#115331]"
            >
              {t.accessDenied.backToLogin}
            </button>
            <button
              type="button"
              data-testid="admin-view-store-btn"
              onClick={() => navigateAppRoute('/')}
              className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#D4DAD2] bg-white px-4 text-sm font-semibold text-[#141A15] hover:bg-[#F6F7F5]"
            >
              <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
              <span>{t.accessDenied.goToStore}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 3. Strict Owner-Only Lock Screen
  if (authState === 'login' || !adminUser || !actor) {
    return (
      <Suspense
        fallback={
          <div className="flex min-h-screen items-center justify-center bg-[#F4F6F4]">
            <div className="h-9 w-9 animate-spin rounded-full border-2 border-[#E4E7E2] border-t-[#15663C]" />
          </div>
        }
      >
        <OwnerLoginGate
          language={language}
          onChangeLanguage={setLanguage}
          onOwnerPasswordUnlocked={handleOwnerPasswordUnlocked}
          onFirebaseEmailLogin={handleFirebaseEmailLogin}
          onFirebaseGoogleLogin={handleFirebaseGoogleLogin}
          firebaseError={loginError}
          onBackToStore={() => navigateAppRoute('/')}
        />
      </Suspense>
    );
  }

  // 4. Authenticated Admin Workspace (Desktop Sidebar + Mobile Drawer)
  const renderNavItems = (onPick?: () => void) => (
    <nav className="flex-1 space-y-1 p-3" aria-label="Admin sections">
      {visibleTabs.map((tabId) => {
        const Icon = TAB_ICONS[tabId];
        const isActive = activeTab === tabId;
        return (
          <button
            key={tabId}
            type="button"
            data-testid={`admin-tab-${tabId}`}
            onClick={() => {
              setActiveTab(tabId);
              onPick?.();
            }}
            className={`flex min-h-[48px] w-full items-center justify-between rounded-lg px-3.5 text-start text-sm font-semibold transition-colors ${
              isActive
                ? 'bg-[#EBF7F0] text-[#15663C]'
                : 'text-[#3C463E] hover:bg-[#F3F5F2]'
            }`}
          >
            <span className="flex items-center gap-3">
              <Icon className="h-4 w-4 shrink-0" />
              <span>{t.tabs[tabId]}</span>
            </span>
            {tabId === 'orders' && newOrdersCount > 0 && (
              <span className="rounded bg-[#B42318] px-2 py-0.5 text-xs font-bold tabular-nums text-white">
                {newOrdersCount}
              </span>
            )}
            {tabId === 'investors' &&
              partnerRequests.filter((r) => r.status === 'pending').length > 0 && (
                <span className="rounded bg-[#F59E0B] px-2 py-0.5 text-xs font-bold tabular-nums text-white">
                  {partnerRequests.filter((r) => r.status === 'pending').length}
                </span>
              )}
            {tabId === 'flex' && flexOverdueCount > 0 && (
              <span className="rounded bg-[#B42318] px-2 py-0.5 text-xs font-bold tabular-nums text-white">
                {flexOverdueCount}
              </span>
            )}
            {tabId === 'growth' && pendingStoryClaimsCount > 0 && (
              <span className="rounded bg-[#F59E0B] px-2 py-0.5 text-xs font-bold tabular-nums text-white">
                {pendingStoryClaimsCount}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );

  return (
    <div dir={dir} className="flex min-h-screen bg-[#F6F7F5] text-[#141A15]">
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-e border-[#E4E7E2] bg-white lg:flex">
        <div className="flex h-16 items-center gap-2.5 border-b border-[#E4E7E2] px-4">
          <img
            src={APP_CONFIG.logoUrl}
            alt={APP_CONFIG.brandName}
            className="h-9 w-9 shrink-0 rounded-lg object-cover shadow-2xs"
          />
          <div className="min-w-0">
            <BrandWordmarkLogo
              heightClassName="h-6"
              fallbackClassName="text-[#141A15]"
            />
            <p className="mt-0.5 truncate text-[11px] text-[#5B665D]">{adminUser.email}</p>
          </div>
        </div>

        {renderNavItems()}

        <div className="border-t border-[#E4E7E2] p-3">
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="flex min-h-[48px] w-full items-center gap-3 rounded-lg px-3.5 text-sm font-semibold text-[#B42318] hover:bg-[#FDF1F0]"
          >
            <LogOut className="h-4 w-4" />
            <span>{t.signOut}</span>
          </button>
        </div>
      </aside>

      {/* Mobile Collapsible Drawer */}
      {mobileDrawerOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => setMobileDrawerOpen(false)}
          />
          <aside className="relative z-10 flex w-72 max-w-[85vw] flex-col bg-white shadow-xl">
            <div className="flex h-16 items-center justify-between border-b border-[#E4E7E2] px-4">
              <div className="flex min-w-0 items-center gap-2">
                <img
                  src={APP_CONFIG.logoUrl}
                  alt={APP_CONFIG.brandName}
                  className="h-8 w-8 shrink-0 rounded-lg object-cover"
                />
                <BrandWordmarkLogo
                  heightClassName="h-7"
                  fallbackClassName="text-[#141A15]"
                />
              </div>
              <button
                type="button"
                aria-label={t.closeMenu}
                onClick={() => setMobileDrawerOpen(false)}
                className="flex h-12 w-12 items-center justify-center rounded-lg text-[#3C463E] hover:bg-[#F3F5F2]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {renderNavItems(() => setMobileDrawerOpen(false))}
            <div className="border-t border-[#E4E7E2] p-3">
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="flex min-h-[48px] w-full items-center gap-3 rounded-lg px-3.5 text-sm font-semibold text-[#B42318] hover:bg-[#FDF1F0]"
              >
                <LogOut className="h-4 w-4" />
                <span>{t.signOut}</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex min-h-16 flex-wrap items-center justify-between gap-2 border-b border-[#E4E7E2] bg-white px-4 py-2 lg:px-6">
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label={t.openMenu}
              onClick={() => setMobileDrawerOpen(true)}
              className="flex h-12 w-12 items-center justify-center rounded-lg border border-[#E4E7E2] text-[#141A15] hover:bg-[#F6F7F5] lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <h1 className="text-base font-bold text-[#141A15] sm:text-lg">
              {t.tabs[activeTab]}
            </h1>
            <span
              className={`rounded px-2 py-0.5 text-xs font-semibold ${
                adminUser.role === 'owner'
                  ? 'bg-[#EBF7F0] text-[#15663C]'
                  : 'bg-[#F2F4F1] text-[#3C463E]'
              }`}
            >
              {adminUser.role === 'owner' ? t.ownerRole : t.staffRole}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="admin-view-store-btn"
              onClick={() => navigateAppRoute('/')}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[#D4DAD2] bg-white px-3 text-xs font-bold text-[#141A15] hover:bg-[#F3F5F2] active:scale-95"
            >
              <ArrowLeft className="h-3.5 w-3.5 shrink-0 rtl:rotate-180" aria-hidden="true" />
              <Store className="hidden h-3.5 w-3.5 shrink-0 text-[#15663C] sm:inline" aria-hidden="true" />
              <span>{t.viewStore}</span>
            </button>
            <button
              type="button"
              data-testid="admin-lock-logout-btn"
              onClick={() => void handleSignOut()}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 text-xs font-extrabold text-rose-700 hover:bg-rose-100 active:scale-95"
            >
              <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                {language === 'ku'
                  ? 'قفڵ و چوونەدەرەوە'
                  : language === 'ar'
                    ? 'قفل وخروج'
                    : 'Lock / Logout Admin'}
              </span>
            </button>
            {renderLanguageSwitcher()}
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 lg:p-6">
          {backupToast && (
            <div
              role="status"
              data-testid="weekly-backup-toast"
              className="mb-4 flex items-center justify-between gap-2 rounded-xl border border-[#BCE0CA] bg-[#EFF6F2] px-4 py-2.5 text-xs font-semibold text-[#115532]"
            >
              <span className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{backupToast}</span>
              </span>
              <button
                type="button"
                onClick={() => setBackupToast(null)}
                aria-label={t.common.close}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          )}

          {adminUser.role === 'owner' &&
            backupStatusLoaded &&
            (activeTab === 'orders' ||
              activeTab === 'products' ||
              activeTab === 'reports') && (
              <WeeklyBackupBanner
                t={t}
                dueStatus={backupDueStatus}
                downloading={downloadingBackup}
                onDownloadBackup={handleDownloadWeeklyBackup}
              />
            )}

          {activeTab === 'ceo' && adminUser.role === 'owner' && (
            <CeoCommandCenterTab
              language={language}
              orders={orders}
              products={products}
              users={users}
              partners={partners}
              partnerSales={partnerSales}
              partnerPayouts={partnerPayouts}
              partnerRequests={partnerRequests}
              flexConfig={flexConfig}
              clubConfig={clubConfig}
              promoCodes={promoCodes}
              storyClaims={storyClaims}
              funnelEvents={funnelEvents}
              loading={dataLoading || ordersLoading}
              onNavigateTab={(tabId) => setActiveTab(tabId)}
              onRefresh={loadCatalogAndSettings}
            />
          )}

          {activeTab === 'orders' && (
            <OrdersTab
              t={t}
              language={language}
              actor={actor}
              orders={orders}
              loading={ordersLoading}
              cms={cms}
              onOpenResetOrders={
                adminUser.role === 'owner'
                  ? () => setResetOrdersModalOpen(true)
                  : undefined
              }
            />
          )}

          {activeTab === 'warehouse' && adminUser.role === 'owner' && (
            <Suspense
              fallback={
                <div className="h-64 animate-pulse rounded-2xl bg-slate-200/70" />
              }
            >
              <AdminWarehouseManager
                language={language}
                actor={actor}
                staffList={warehouseStaff}
                orders={orders}
                onStaffChanged={setWarehouseStaff}
                onToast={(msg) => setBackupToast(msg)}
              />
            </Suspense>
          )}

          {activeTab === 'storeControl' && adminUser.role === 'owner' && (
            <StoreControlTab
              language={language}
              actor={actor}
              onRefresh={loadCatalogAndSettings}
              onToast={(msg) => setBackupToast(msg)}
            />
          )}

          {activeTab === 'seasonalMask' && adminUser.role === 'owner' && (
            <Suspense
              fallback={
                <div className="h-64 animate-pulse rounded-2xl bg-slate-200/70" />
              }
            >
              <AdminSeasonalMaskTab actor={actor} language={language} />
            </Suspense>
          )}

          {activeTab === 'quickPrices' && adminUser.role === 'owner' && (
            <QuickPriceEditorTab
              language={language}
              actor={actor}
              products={products}
              categories={categories}
              loading={dataLoading}
              onRefresh={loadCatalogAndSettings}
              onToast={(msg) => setBackupToast(msg)}
            />
          )}

          {activeTab === 'membership' && adminUser.role === 'owner' && (
            <MembershipCardsTab
              language={language}
              actor={actor}
              orders={orders}
              onRefresh={loadCatalogAndSettings}
              onToast={(msg) => setBackupToast(msg)}
            />
          )}

          {activeTab === 'sponsoredAds' && adminUser.role === 'owner' && (
            <SponsoredAdsTab
              language={language}
              actor={actor}
              products={products}
              categories={categories}
              loading={dataLoading}
              onRefresh={loadCatalogAndSettings}
              onToast={(msg) => setBackupToast(msg)}
            />
          )}

          {activeTab === 'topPromoters' && adminUser.role === 'owner' && (
            <TopPersonPromoTab
              language={language}
              actor={actor}
              orders={orders}
              users={users}
              onRefresh={loadCatalogAndSettings}
              onToast={(msg) => setBackupToast(msg)}
            />
          )}

          {activeTab === 'products' && (
            <ProductsTab
              t={t}
              language={language}
              actor={actor}
              products={products}
              categories={categories}
              partners={partners}
              loading={dataLoading}
              onRefresh={loadCatalogAndSettings}
              onSeedCatalog={
                adminUser.role === 'owner' ? handleSeedCatalog : undefined
              }
              seeding={seeding}
              onDownloadWeeklyBackup={
                adminUser.role === 'owner'
                  ? handleDownloadWeeklyBackup
                  : undefined
              }
              downloadingBackup={downloadingBackup}
            />
          )}

          {activeTab === 'investors' && adminUser.role === 'owner' && (
            <InvestorsTab
              language={language}
              actor={actor}
              partners={partners}
              products={products}
              orders={orders}
              partnerSales={partnerSales}
              partnerPayouts={partnerPayouts}
              partnerRequests={partnerRequests}
              loading={dataLoading}
              onRefresh={loadCatalogAndSettings}
              onToast={(msg) => setBackupToast(msg)}
            />
          )}

          {activeTab === 'flex' && adminUser.role === 'owner' && (
            <FlexReceivablesTab
              actor={actor}
              language={language}
              users={users}
              categories={categories}
              flexConfig={flexConfig}
              loading={dataLoading}
              onSaveConfig={async (nextCfg) => {
                const saved = await saveFlexConfigAdmin(actor, nextCfg);
                setFlexConfig(saved);
              }}
              onRefresh={loadCatalogAndSettings}
              onToast={(msg) => setBackupToast(msg)}
            />
          )}

          {activeTab === 'growth' && adminUser.role === 'owner' && (
            <GrowthPromosTab
              actor={actor}
              language={language}
              orders={orders}
              promoCodes={promoCodes}
              storyClaims={storyClaims}
              loading={dataLoading}
              onPromoCodesChange={setPromoCodes}
              onStoryClaimsChange={setStoryClaims}
              onRefresh={loadCatalogAndSettings}
              onToast={(msg) => setBackupToast(msg)}
            />
          )}

          {activeTab === 'categories' && adminUser.role === 'owner' && (
            <CategoriesTab
              t={t}
              language={language}
              actor={actor}
              categories={categories}
              loading={dataLoading}
              onRefresh={loadCatalogAndSettings}
            />
          )}

          {activeTab === 'media' && adminUser.role === 'owner' && (
            <Suspense
              fallback={
                <div className="h-64 animate-pulse rounded-2xl bg-slate-200/70" />
              }
            >
              <AdminMediaManager
                language={language}
                actor={actor}
                branding={branding}
                banners={banners}
                categories={categories}
                onRefresh={loadCatalogAndSettings}
              />
            </Suspense>
          )}

          {activeTab === 'customers' && adminUser.role === 'owner' && (
            <CustomersTab
              t={t}
              language={language}
              actor={actor}
              users={users}
              orders={orders}
              blockedPhones={blockedPhones}
              loading={dataLoading}
              onRefresh={loadCatalogAndSettings}
            />
          )}

          {activeTab === 'drivers' && adminUser.role === 'owner' && (
            <DriversTab
              language={language}
              actor={actor}
              drivers={drivers}
              driverRates={driverRates}
              orders={orders}
              loading={dataLoading}
              onRefresh={loadCatalogAndSettings}
            />
          )}

          {activeTab === 'home' && adminUser.role === 'owner' && (
            <HomeEditorTab
              t={t}
              language={language}
              actor={actor}
              banners={banners}
              categories={categories}
              settings={settings}
              cms={cms}
              onRefresh={loadCatalogAndSettings}
            />
          )}

          {activeTab === 'settings' && adminUser.role === 'owner' && (
            <SettingsTab
              t={t}
              language={language}
              actor={actor}
              settings={settings}
              users={users}
              ordersCount={orders.length}
              onRefresh={loadCatalogAndSettings}
              onOpenResetOrders={() => setResetOrdersModalOpen(true)}
            />
          )}

          {activeTab === 'security' && adminUser.role === 'owner' && (
            <Suspense
              fallback={
                <div className="h-64 animate-pulse rounded-2xl bg-slate-200/70" />
              }
            >
              <AdminSecuritySettings
                language={language}
                actor={actor}
                signedInViaGoogle={signedInViaGoogle}
                currentGoogleEmail={currentGoogleEmail}
                onOpenResetOrders={() => setResetOrdersModalOpen(true)}
                onToast={(msg) => setBackupToast(msg)}
              />
            </Suspense>
          )}

          {activeTab === 'reports' && adminUser.role === 'owner' && (
            <ReportsTab
              t={t}
              language={language}
              fallbackOrders={orders}
            />
          )}

          {activeTab === 'audit' && adminUser.role === 'owner' && (
            <AuditLogTab
              t={t}
              language={language}
              logs={auditLogs}
              loading={dataLoading}
              onRefresh={loadCatalogAndSettings}
            />
          )}

          {activeTab === 'admins' && adminUser.role === 'owner' && (
            <AdminUsersTab
              t={t}
              language={language}
              actor={actor}
              admins={adminUsers}
              warehouseStaff={warehouseStaff}
              drivers={drivers}
              ownerUsername={ownerAuthSettings.username}
              ordersCount={orders.length}
              loading={dataLoading}
              seedingAccounts={seedingAccounts}
              onSeedTestAccounts={handleSeedDefaultTestAccounts}
              onRefresh={loadCatalogAndSettings}
              onToast={(msg) => setBackupToast(msg)}
              onOpenResetOrders={() => setResetOrdersModalOpen(true)}
            />
          )}
        </main>
      </div>

      {adminUser.role === 'owner' && resetOrdersModalOpen && (
        <Suspense fallback={null}>
          <ResetOrdersModal
            isOpen={resetOrdersModalOpen}
            language={language}
            orders={orders}
            actor={actor}
            onClose={() => setResetOrdersModalOpen(false)}
            onSuccess={(res) => {
              const successText =
                language === 'ku'
                  ? res.mode === 'all'
                    ? `${res.deletedCount} داواکاری سڕایەوە و ژمێرەرەکان ڕیسێتکران (#SM-1001).`
                    : `${res.deletedCount} داواکاری تەواوبوو/هەڵوەشاوە سڕایەوە.`
                  : language === 'ar'
                    ? res.mode === 'all'
                      ? `تم حذف ${res.deletedCount} طلب وإعادة ضبط العدادات (#SM-1001).`
                      : `تم حذف ${res.deletedCount} طلب مكتمل/ملغى من السجل.`
                    : res.mode === 'all'
                      ? `Deleted ${res.deletedCount} orders and reset counters (#SM-1001).`
                      : `Deleted ${res.deletedCount} completed/cancelled orders from history.`;
              setBackupToast(successText);
              void loadCatalogAndSettings();
            }}
          />
        </Suspense>
      )}
    </div>
  );
}
