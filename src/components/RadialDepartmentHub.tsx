import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Bell,
  BellRing,
  CheckCircle2,
  Clock,
  Download,
  Gift,
  MapPin,
  PlusSquare,
  Search,
  Share,
  ShoppingBasket,
  Sparkles,
  Wallet,
  X,
} from 'lucide-react';
import { APP_CONFIG } from '../config/appConfig';
import type { BrowserAlertStatus } from '../hooks/useBrowserOrderAlerts';
import { usePwaInstall } from '../hooks/usePWAInstall';
import { useSecretLogoTap } from '../hooks/useSecretLogoTap';
import { formatIqd, formatOrderTimestamp } from '../i18n/format';
import type { TranslationDictionary } from '../i18n/translations';
import type {
  CustomerNotificationItem,
  DepartmentConfigItem,
  DepartmentId,
  Language,
} from '../types/grocery';
import {
  buildDepartmentDeliveredMessage,
  getDepartmentFallbackSvgDataUri,
  getDepartmentLabel,
  matchesDepartmentHubQuery,
} from '../utils/departmentsLogic';
import { TOP_HEADER_BASKET_ID } from '../utils/flyToBasket';
import {
  CENTER_LOGO_LEFT_PCT,
  CENTER_LOGO_TOP_PCT,
  getBubbleSizeClasses,
  getHubBubbleSpec,
} from '../utils/hubBubbleLayout';
import { BrandWordmarkLogo } from './BrandWordmarkLogo';

interface RadialDepartmentHubProps {
  t: TranslationDictionary;
  language: Language;
  departments: DepartmentConfigItem[];
  cartCount: number;
  cartSubtotal?: number;
  notifications: CustomerNotificationItem[];
  browserAlertStatus?: BrowserAlertStatus;
  onToggleBrowserAlerts?: () => Promise<void>;
  onChangeLanguage: (lang: Language) => void;
  onOpenCart: () => void;
  onSelectNotification: (item: CustomerNotificationItem) => void;
  onMarkAllNotificationsRead: () => void;
  onSelectDepartment: (departmentId: DepartmentId) => void;
  onSearchGrocery?: (query: string) => void;
  logoTextUrl?: string;
  logoIconUrl?: string;
}

type HubFilterMode = 'all' | 'open' | 'express';

const NOTIFY_STORAGE_KEY = 'suppermart_dept_notify_v1';
const INSTALL_CHIP_DISMISSED_KEY = 'suppermart_hub_install_chip_dismissed';

const LANGUAGE_PILLS: Array<{ code: Language; label: string }> = [
  { code: 'ku', label: 'کوردی' },
  { code: 'ar', label: 'عربي' },
  { code: 'en', label: 'EN' },
];

const HUB_COPY: Record<
  Language,
  {
    cityBadge: string;
    searchPlaceholder: string;
    searchAction: string;
    filterAll: string;
    filterOpen: string;
    filterExpress: string;
    soonBadge: string;
    installChip: string;
    installDismissAria: string;
    iosModalTitle: string;
    iosStep1: string;
    iosStep2: string;
    iosModalClose: string;
    headline: string;
    subtitle: string;
    deliveryNote: string;
    codNote: string;
    comingSoonTitle: string;
    comingSoonSubtitle: string;
    notifyPhonePlaceholder: string;
    notifyCta: string;
    notifySuccess: string;
    notifyClose: string;
  }
> = {
  ku: {
    cityBadge: 'هەولێر',
    searchPlaceholder: 'گەڕان لە سوپەرمارکێت، خواردن، دەرمانخانە، گوڵ...',
    searchAction: 'گەڕان',
    filterAll: 'هەموو ١٢',
    filterOpen: 'کراوەن ئێستا',
    filterExpress: 'خێرا ٢٥ خولەک',
    soonBadge: 'بەم زووانە',
    installChip: 'دابەزاندنی ئەپ',
    installDismissAria: 'شاردنەوەی دابەزاندن',
    iosModalTitle: 'دابەزاندنی Suppermart لەسەر مۆبایل',
    iosStep1: '١. دوگمەی Share (↑) لە خوارەوەی براوزەرەکەت دابگرە.',
    iosStep2: '٢. "Add to Home Screen" هەڵبژێرە و پاشان Add دابگرە.',
    iosModalClose: 'باشە، تێگەیشتم',
    headline: 'هەموو ١٢ بەشەکانی هەولێر لە یەک شوێن',
    subtitle:
      'لە سوپەرمارکێت و ئاو و غازەوە تا دەرمانخانە، گوڵ، خواردن، جلوبەرگ، جوانکاری و ئەلیکترۆنیات — بە گەیاندنی خێرا.',
    deliveryNote: 'گەیاندنی خێرا لە ٢٥–٤٥ خولەکدا لە هەولێر',
    codNote: 'پارەدان لە کاتی گەیشتن (کاش)',
    comingSoonTitle: 'بەم زووانە دەکرێتەوە',
    comingSoonSubtitle:
      'ئاگادارم بکەرەوە کاتێک ئەم بەشە دەکرێتەوە + ٢,٥٠٠ دینار خەڵاتی بانکی کاش وەربگرە!',
    notifyPhonePlaceholder: 'ژمارەی واتسئەپ (بۆ نموونە 07501234567)',
    notifyCta: 'ئاگادارم بکەرەوە + ٢,٥٠٠ دینار',
    notifySuccess:
      'تۆمارکرا! ٢,٥٠٠ دینار خەڵاتی بانکی کاشت لە کاتی کرانەوەدا بۆ هەژمار دەکرێت.',
    notifyClose: 'داخستن',
  },
  ar: {
    cityBadge: 'أربيل',
    searchPlaceholder: 'ابحث في السوبرماركت، الطعام، الصيدلية، الزهور...',
    searchAction: 'بحث',
    filterAll: 'الكل ١٢',
    filterOpen: 'مفتوح الآن',
    filterExpress: 'سريع ٢٥ د',
    soonBadge: 'قريباً',
    installChip: 'تثبيت التطبيق',
    installDismissAria: 'إخفاء زر التثبيت',
    iosModalTitle: 'تثبيت Suppermart على هاتفك',
    iosStep1: '١. اضغط على زر المشاركة Share (↑) أسفل المتصفح.',
    iosStep2: '٢. اختر "إضافة إلى الشاشة الرئيسية" ثم اضغط إضافة.',
    iosModalClose: 'حسناً، فهمت',
    headline: 'جميع أقسام أربيل الـ ١٢ في شاشة واحدة',
    subtitle:
      'من السوبرماركت والمياه والغاز إلى الصيدلية والزهور والمطاعم والأزياء والتجميل والإلكترونيات — بتوصيل سريع في أربيل.',
    deliveryNote: 'توصيل سريع خلال ٢٥–٤٥ دقيقة في أربيل',
    codNote: 'الدفع نقداً عند الاستلام',
    comingSoonTitle: 'قريباً في سوبرمارت',
    comingSoonSubtitle:
      'أشعرني عند الافتتاح + احصل على ٢,٥٠٠ د.ع هدية في كاش بنك!',
    notifyPhonePlaceholder: 'رقم واتساب (مثال: 07501234567)',
    notifyCta: 'أشعرني + ٢,٥٠٠ د.ع كاش بنك',
    notifySuccess:
      'تم التسجيل! ستحصل على ٢,٥٠٠ د.ع في كاش بنك عند افتتاح القسم.',
    notifyClose: 'إغلاق',
  },
  en: {
    cityBadge: 'Erbil',
    searchPlaceholder: 'Search Grocery, Food, Pharmacy, Flowers...',
    searchAction: 'Search',
    filterAll: 'All 12',
    filterOpen: 'Open Now',
    filterExpress: 'Express 25m',
    soonBadge: 'Soon',
    installChip: 'Install App',
    installDismissAria: 'Dismiss install button',
    iosModalTitle: 'Install Suppermart on Your Phone',
    iosStep1: '1. Tap the Share (↑) icon in your browser bar.',
    iosStep2: '2. Choose "Add to Home Screen" and tap Add.',
    iosModalClose: 'Got it',
    headline: 'All 12 Erbil Departments, One Tap Away.',
    subtitle:
      'From Grocery & Water & Gas to Pharmacy, Flowers, Restaurants, Fashion, Cosmetics, and Electronics — fast delivery straight to your door.',
    deliveryNote: 'Express 25–45 min delivery across Erbil',
    codNote: 'Cash on Delivery · Everyday savings',
    comingSoonTitle: 'Coming Soon',
    comingSoonSubtitle:
      'Notify Me at launch + unlock 2,500 IQD Cash Bank bonus!',
    notifyPhonePlaceholder: 'WhatsApp number (e.g. 07501234567)',
    notifyCta: 'Notify Me + 2,500 IQD Cash Bank',
    notifySuccess:
      'You are on the list! 2,500 IQD Cash Bank reserved for launch day.',
    notifyClose: 'Close',
  },
};

function loadNotifiedDepartments(): Record<string, string> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(NOTIFY_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object'
      ? (parsed as Record<string, string>)
      : {};
  } catch {
    return {};
  }
}

export function RadialDepartmentHub({
  t,
  language,
  departments,
  cartCount,
  cartSubtotal = 0,
  notifications,
  browserAlertStatus,
  onToggleBrowserAlerts,
  onChangeLanguage,
  onOpenCart,
  onSelectNotification,
  onMarkAllNotificationsRead,
  onSelectDepartment,
  onSearchGrocery,
  logoTextUrl,
  logoIconUrl,
}: RadialDepartmentHubProps) {
  const [selectedDeptId, setSelectedDeptId] = useState<DepartmentId | null>(null);
  const [exiting, setExiting] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<HubFilterMode>('all');
  const [comingSoonDept, setComingSoonDept] = useState<DepartmentConfigItem | null>(
    null
  );
  const [notifyPhone, setNotifyPhone] = useState('');
  const [notifiedDepts, setNotifiedDepts] = useState<Record<string, string>>(() =>
    loadNotifiedDepartments()
  );
  const [installChipDismissed, setInstallChipDismissed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.sessionStorage.getItem(INSTALL_CHIP_DISMISSED_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [iosGuideOpen, setIosGuideOpen] = useState(false);

  const pwaInstall = usePwaInstall();
  const bellContainerRef = useRef<HTMLDivElement | null>(null);
  const { tapHint, handleSecretLogoTap } = useSecretLogoTap(10, 3000);
  const exitTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!bellOpen && !comingSoonDept && !iosGuideOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (
        bellOpen &&
        bellContainerRef.current &&
        !bellContainerRef.current.contains(event.target as Node)
      ) {
        setBellOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setBellOpen(false);
        setComingSoonDept(null);
        setIosGuideOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [bellOpen, comingSoonDept, iosGuideOpen]);

  const unreadCount = notifications.filter((n) => !n.read).length;
  const copy = HUB_COPY[language] ?? HUB_COPY.ku;
  const showInstallChip =
    !pwaInstall.isInstalled &&
    !installChipDismissed &&
    (pwaInstall.canInstall || pwaInstall.isIos);

  const handleInstallChipClick = async () => {
    if (pwaInstall.canInstall) {
      const outcome = await pwaInstall.triggerInstall();
      if (outcome === 'accepted') {
        setInstallChipDismissed(true);
      }
      return;
    }
    setIosGuideOpen(true);
  };

  const handleDismissInstallChip = () => {
    setInstallChipDismissed(true);
    try {
      window.sessionStorage.setItem(INSTALL_CHIP_DISMISSED_KEY, '1');
    } catch {
      // ignore storage errors
    }
  };

  const matchingDeptIds = useMemo(() => {
    const set = new Set<DepartmentId>();
    for (const dept of departments) {
      const matchesFilter =
        filterMode === 'all'
          ? true
          : filterMode === 'open'
            ? dept.isActive
            : Boolean(dept.isExpress);
      const matchesQuery = matchesDepartmentHubQuery(dept.id, searchQuery);
      if (matchesFilter && matchesQuery) {
        set.add(dept.id);
      }
    }
    return set;
  }, [departments, filterMode, searchQuery]);

  const isFiltered = filterMode !== 'all' || searchQuery.trim().length > 0;

  const triggerDepartmentLaunch = (dept: DepartmentConfigItem) => {
    if (exiting) return;
    if (!dept.isActive && dept.id !== 'grocery') {
      setComingSoonDept(dept);
      return;
    }
    setSelectedDeptId(dept.id);
    setExiting(true);
    exitTimerRef.current = window.setTimeout(() => {
      onSelectDepartment(dept.id);
    }, 300);
  };

  const handleLaunchGroceryDirect = () => {
    const groceryDept = departments.find((d) => d.id === 'grocery');
    if (groceryDept) {
      triggerDepartmentLaunch(groceryDept);
    } else {
      onSelectDepartment('grocery');
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    if (!trimmed) return;

    const activeMatches = departments.filter(
      (d) => d.isActive && matchesDepartmentHubQuery(d.id, trimmed)
    );
    if (activeMatches.length === 1 && activeMatches[0].id !== 'grocery') {
      triggerDepartmentLaunch(activeMatches[0]);
      return;
    }

    if (onSearchGrocery) {
      onSearchGrocery(trimmed);
    } else {
      handleLaunchGroceryDirect();
    }
  };

  const handleConfirmNotify = (e: React.FormEvent) => {
    e.preventDefault();
    if (!comingSoonDept) return;
    const entry = notifyPhone.trim() || 'registered';
    const next = { ...notifiedDepts, [comingSoonDept.id]: entry };
    setNotifiedDepts(next);
    try {
      window.localStorage.setItem(NOTIFY_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
    setNotifyPhone('');
  };

  const openCount = useMemo(
    () => departments.filter((d) => d.isActive).length,
    [departments]
  );

  const renderSearchAndFilters = (variant: 'mobile' | 'desktop') => (
    <div
      className={
        variant === 'mobile'
          ? 'mx-auto flex w-full max-w-[440px] shrink-0 flex-col gap-1.5 px-3 pt-2 lg:hidden'
          : 'flex w-full max-w-lg flex-col gap-2.5'
      }
    >
      <form onSubmit={handleSearchSubmit} className="relative flex items-center">
        <Search
          className="pointer-events-none absolute start-3.5 h-3.5 w-3.5 text-emerald-700/75"
          aria-hidden="true"
        />
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder={copy.searchPlaceholder}
          data-testid={`hub-search-input-${variant}`}
          className="h-9 w-full rounded-full border border-emerald-200/80 bg-white/95 ps-9 pe-20 text-xs font-medium text-slate-900 shadow-xs placeholder:text-slate-400 focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-emerald-500/25 sm:h-10 sm:text-sm"
        />
        {searchQuery.trim().length > 0 ? (
          <div className="absolute end-1.5 flex items-center gap-1">
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="flex h-6 w-6 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="submit"
              data-testid={`hub-search-submit-${variant}`}
              className="rounded-full bg-[#059669] px-2.5 py-1 text-[11px] font-bold text-white transition-transform hover:bg-emerald-700 active:scale-95"
            >
              {copy.searchAction}
            </button>
          </div>
        ) : null}
      </form>

      {/* Slim 1-Row Quick Filter Strip + Optional Temporary Install Chip */}
      <div
        role="tablist"
        aria-label="Department filters"
        data-testid={`hub-filter-strip-${variant}`}
        className="flex items-center justify-center gap-1.5 overflow-x-auto no-scrollbar lg:justify-start"
      >
        {(
          [
            { id: 'all', label: copy.filterAll },
            { id: 'open', label: `${copy.filterOpen} (${openCount})` },
            { id: 'express', label: copy.filterExpress },
          ] as Array<{ id: HubFilterMode; label: string }>
        ).map((tab) => {
          const active = filterMode === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              data-testid={`hub-filter-${tab.id}-${variant}`}
              onClick={() => setFilterMode(tab.id)}
              className={`min-h-[28px] shrink-0 rounded-full px-2.5 text-[11px] font-bold whitespace-nowrap transition-all active:scale-95 sm:min-h-[30px] sm:px-3 sm:text-xs ${
                active
                  ? 'bg-[#059669] text-white shadow-sm shadow-emerald-700/25'
                  : 'border border-emerald-200/80 bg-white/90 text-slate-700 hover:border-emerald-400 hover:text-emerald-800'
              }`}
            >
              {tab.label}
            </button>
          );
        })}

        {showInstallChip && (
          <div
            data-testid={`hub-install-chip-${variant}`}
            className="inline-flex shrink-0 items-center overflow-hidden rounded-full border border-emerald-400/70 bg-emerald-100/90 text-emerald-900 shadow-xs"
          >
            <button
              type="button"
              onClick={() => void handleInstallChipClick()}
              className="inline-flex min-h-[28px] items-center gap-1 ps-2.5 pe-1.5 text-[11px] font-extrabold whitespace-nowrap transition-transform active:scale-95"
            >
              <Download className="h-3 w-3 shrink-0 text-[#059669]" aria-hidden="true" />
              <span>{copy.installChip}</span>
            </button>
            <button
              type="button"
              onClick={handleDismissInstallChip}
              aria-label={copy.installDismissAria}
              className="flex h-7 w-6 items-center justify-center text-emerald-700 hover:bg-emerald-200/70"
            >
              <X className="h-3 w-3" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div
      data-testid="radial-hub-root"
      className="flex h-[100dvh] w-full flex-col overflow-hidden bg-gradient-to-b from-emerald-50/70 via-white to-emerald-50/40 pb-[82px] lg:pb-0"
    >
      {/* COMPACT TOP BAR: Brand Wordmark (10-tap secret login preserved), Erbil Pill, Language Switcher, Bell & Desktop Cart */}
      <header
        data-testid="hub-top-header"
        className="safe-area-top relative z-30 w-full shrink-0 border-b border-emerald-600/15 bg-gradient-to-b from-[#059669] to-[#047857] text-white shadow-sm"
      >
        <div className="mx-auto flex h-12 w-full max-w-[1280px] items-center justify-between gap-2 px-3 sm:h-14 sm:px-6 lg:px-8">
          <div className="relative flex min-w-0 shrink-0 items-center gap-2">
            <button
              type="button"
              data-testid="hub-header-logo"
              aria-label={APP_CONFIG.brandName}
              onClick={handleSecretLogoTap}
              className="inline-flex min-h-[36px] shrink-0 select-none touch-manipulation items-center gap-1.5 transition-transform duration-100 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <BrandWordmarkLogo
                src={logoTextUrl}
                className="ring-1 ring-white/25 shadow-2xs"
                fallbackClassName="text-white"
              />
            </button>

            <span
              data-testid="hub-erbil-badge"
              className="hidden items-center gap-1 rounded-full border border-white/25 bg-white/15 px-2.5 py-0.5 text-[11px] font-bold text-white backdrop-blur-xs sm:inline-flex"
            >
              <MapPin className="h-3 w-3 shrink-0 text-amber-300" aria-hidden="true" />
              <span>{copy.cityBadge}</span>
            </span>

            {tapHint && (
              <span
                data-testid="logo-secret-tap-hint"
                dir="ltr"
                className="pointer-events-none absolute -bottom-5 start-1 z-50 rounded-full bg-black/75 px-2 py-0.5 font-mono text-[10px] font-bold text-white shadow-sm backdrop-blur-xs tabular-nums"
              >
                {tapHint}
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <span className="inline-flex items-center gap-0.5 rounded-full border border-white/20 bg-white/15 px-2 py-0.5 text-[10px] font-bold text-white sm:hidden">
              <MapPin className="h-2.5 w-2.5 shrink-0 text-amber-300" aria-hidden="true" />
              <span>{copy.cityBadge}</span>
            </span>

            <div
              role="group"
              aria-label={t.profile.languageSection}
              data-testid="hub-lang-switcher"
              className="inline-flex items-center rounded-full border border-white/20 bg-white/15 p-0.5 backdrop-blur-sm"
            >
              {LANGUAGE_PILLS.map((opt) => {
                const active = language === opt.code;
                return (
                  <button
                    key={opt.code}
                    type="button"
                    data-testid={`hub-lang-${opt.code}`}
                    aria-pressed={active}
                    onClick={() => onChangeLanguage(opt.code)}
                    className={`min-h-[26px] rounded-full px-2 text-[10px] font-bold whitespace-nowrap transition-colors active:scale-95 sm:min-h-[30px] sm:px-2.5 sm:text-xs ${
                      active
                        ? 'bg-white text-emerald-800 shadow-xs'
                        : 'text-white/90 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            {/* Notification Bell */}
            <div ref={bellContainerRef} className="relative">
              <button
                type="button"
                data-testid="hub-notification-bell"
                aria-label={t.retention.notificationsBellAria}
                aria-expanded={bellOpen}
                onClick={() => setBellOpen((prev) => !prev)}
                className="relative flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-white/15 text-white transition-transform duration-150 hover:bg-white/25 active:scale-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:h-10 sm:w-10"
              >
                <Bell className="h-4 w-4 sm:h-[18px] sm:w-[18px]" aria-hidden="true" />
                {unreadCount > 0 && (
                  <span
                    data-testid="hub-notification-unread-dot"
                    className="absolute end-1.5 top-1.5 h-2.5 w-2.5 rounded-full bg-red-500 ring-2 ring-white"
                    aria-hidden="true"
                  />
                )}
              </button>

              {bellOpen && (
                <div
                  data-testid="hub-notification-popover"
                  className="fixed left-1/2 top-[calc(3.5rem+env(safe-area-inset-top,0px))] z-50 w-[calc(100vw-24px)] max-w-[448px] -translate-x-1/2 overflow-hidden rounded-2xl border border-gray-200 bg-white text-[#141A15] shadow-xl md:absolute md:end-0 md:left-auto md:top-12 md:w-96 md:translate-x-0"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-gray-100 px-4 py-3">
                    <h3 className="font-display text-sm font-bold text-[#141A15]">
                      {t.retention.notificationsTitle}
                    </h3>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={onMarkAllNotificationsRead}
                        className="min-h-[34px] rounded-lg px-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 active:scale-95"
                      >
                        {t.retention.markAllRead}
                      </button>
                    )}
                  </div>

                  {onToggleBrowserAlerts &&
                    browserAlertStatus &&
                    browserAlertStatus !== 'unsupported' &&
                    browserAlertStatus !== 'ios-install-required' && (
                      <div className="border-b border-emerald-100 bg-emerald-50/70 px-4 py-2.5">
                        {browserAlertStatus === 'off' ? (
                          <button
                            type="button"
                            data-testid="hub-enable-notifications-btn"
                            onClick={() => void onToggleBrowserAlerts()}
                            className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-3 text-xs font-bold text-white shadow-xs transition-transform hover:bg-emerald-700 active:scale-[0.98]"
                          >
                            <BellRing className="h-4 w-4 shrink-0" aria-hidden="true" />
                            <span>{t.retention.enableAlertsLabel}</span>
                          </button>
                        ) : browserAlertStatus === 'enabled' ? (
                          <div
                            data-testid="hub-notifications-enabled-status"
                            className="flex items-center justify-between gap-2 text-xs font-semibold text-emerald-800"
                          >
                            <span className="inline-flex items-center gap-1.5">
                              <BellRing
                                className="h-3.5 w-3.5 shrink-0 text-emerald-600"
                                aria-hidden="true"
                              />
                              <span>{t.retention.alertsEnabledLabel}</span>
                            </span>
                          </div>
                        ) : (
                          <p
                            data-testid="hub-notifications-denied-hint"
                            className="text-[11px] leading-snug text-slate-600"
                          >
                            {t.retention.alertsBlockedHint}
                          </p>
                        )}
                      </div>
                    )}

                  <div className="max-h-[55vh] overflow-y-auto">
                    {notifications.length === 0 ? (
                      <p className="px-4 py-6 text-center text-xs text-gray-500">
                        {t.retention.notificationsEmpty}
                      </p>
                    ) : (
                      <ul className="divide-y divide-gray-100">
                        {notifications.map((item) => {
                          const deptMsg = buildDepartmentDeliveredMessage({
                            departmentId: item.departmentId || 'grocery',
                            lang: language,
                            orderId: item.orderNumber,
                            savings: item.orderSavings,
                          });
                          return (
                            <li key={item.id}>
                              <button
                                type="button"
                                onClick={() => {
                                  setBellOpen(false);
                                  onSelectNotification(item);
                                }}
                                className={`flex w-full items-start gap-3 px-4 py-3 text-start transition-colors hover:bg-gray-50 ${
                                  item.read ? 'bg-white' : 'bg-emerald-50/50'
                                }`}
                              >
                                <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                                  <CheckCircle2
                                    className="h-4 w-4"
                                    aria-hidden="true"
                                  />
                                </div>
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center justify-between gap-2">
                                    <p className="truncate font-display text-xs font-bold text-[#141A15]">
                                      {deptMsg.headline}
                                    </p>
                                    {!item.read && (
                                      <span
                                        className="h-2 w-2 shrink-0 rounded-full bg-red-600"
                                        aria-hidden="true"
                                      />
                                    )}
                                  </div>
                                  <p className="mt-0.5 line-clamp-2 text-xs leading-snug text-gray-600">
                                    {deptMsg.body}
                                  </p>
                                  <p className="mt-1 text-[10px] text-gray-400">
                                    {formatOrderTimestamp(item.createdAtMs, language)}
                                  </p>
                                </div>
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Desktop Cart Button */}
            <button
              id={TOP_HEADER_BASKET_ID}
              type="button"
              data-testid="hub-cart-btn"
              aria-label={`${t.nav.cart} (${cartCount})`}
              onClick={onOpenCart}
              className="relative hidden h-10 min-w-[40px] items-center justify-center gap-2 rounded-full bg-white px-4 text-emerald-800 shadow-sm transition-transform duration-150 hover:bg-white/95 active:scale-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white lg:flex"
            >
              <ShoppingBasket className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
              <span className="text-xs font-bold whitespace-nowrap">{t.nav.cart}</span>
              {cartSubtotal > 0 && (
                <span className="text-xs font-semibold text-emerald-700 tabular-nums whitespace-nowrap">
                  · {formatIqd(cartSubtotal, language)}
                </span>
              )}
              {cartCount > 0 && (
                <span
                  data-testid="hub-cart-count"
                  className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-amber-400 px-1 text-[11px] font-extrabold text-slate-950 tabular-nums"
                >
                  {cartCount}
                </span>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* MOBILE COMPACT SEARCH + QUICK FILTER STRIP */}
      {renderSearchAndFilters('mobile')}

      {/* MAIN FULL-VIEWPORT SCATTERED BUBBLE STAGE */}
      <div
        data-testid="radial-department-hub"
        className="relative mx-auto flex min-h-0 w-full max-w-[1280px] flex-1 flex-col overflow-hidden px-1 sm:px-6 lg:px-8"
      >
        {/* Ambient soft emerald glow behind constellation */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-1/2 h-[340px] w-[340px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-emerald-400/12 blur-3xl lg:left-[68%] lg:h-[500px] lg:w-[500px]"
        />

        <main className="relative z-10 flex min-h-0 flex-1 flex-col lg:grid lg:grid-cols-12 lg:items-center lg:gap-8">
          {/* DESKTOP START COLUMN: Headline, Search, Quick Filters & Primary CTA */}
          <section
            data-testid="hub-desktop-hero-copy"
            className="hidden lg:col-span-5 lg:flex lg:flex-col lg:items-start lg:gap-5 lg:text-start"
          >
            <div className="space-y-3">
              <h1 className="font-display text-4xl font-extrabold leading-[1.12] tracking-tight text-[#0F172A] text-balance xl:text-[42px]">
                {copy.headline}
              </h1>
              <p className="max-w-lg text-sm leading-relaxed text-slate-600 xl:text-base">
                {copy.subtitle}
              </p>
            </div>

            {renderSearchAndFilters('desktop')}

            <div className="flex flex-col gap-1.5 text-sm font-medium text-slate-700">
              <span className="inline-flex items-center gap-2">
                <Clock className="h-4 w-4 shrink-0 text-[#059669]" aria-hidden="true" />
                <span>{copy.deliveryNote}</span>
              </span>
              <span className="inline-flex items-center gap-2">
                <Wallet className="h-4 w-4 shrink-0 text-[#059669]" aria-hidden="true" />
                <span>{copy.codNote}</span>
              </span>
            </div>

            <button
              type="button"
              data-testid="hub-desktop-enter-supermarket-btn"
              onClick={handleLaunchGroceryDirect}
              className="inline-flex min-h-[50px] cursor-pointer items-center justify-center gap-2.5 rounded-full bg-[#059669] px-7 font-display text-sm font-extrabold text-white shadow-lg shadow-emerald-600/30 transition-all duration-150 hover:bg-emerald-700 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
            >
              <span>{t.hub.enterSupermarket}</span>
              <ArrowRight
                className="h-4 w-4 shrink-0 rtl:rotate-180"
                aria-hidden="true"
              />
            </button>
          </section>

          {/* FULL-VIEWPORT ORGANIC 12-DEPARTMENT FLOATING BUBBLE CONSTELLATION */}
          <div className="flex min-h-0 flex-1 items-stretch justify-center lg:col-span-7 lg:items-center">
            <div
              dir="ltr"
              data-testid="radial-orbit-stage"
              className="relative mx-auto my-1 w-full max-w-[440px] flex-1 lg:h-[600px] lg:max-w-[540px] lg:flex-none xl:h-[640px] xl:max-w-[580px]"
            >
              {/* Soft Emerald Radar Pulse Ripples Behind Compact Center Logo */}
              <span
                aria-hidden="true"
                style={{
                  top: `${CENTER_LOGO_TOP_PCT}%`,
                  left: `${CENTER_LOGO_LEFT_PCT}%`,
                }}
                className="animate-center-pulse-ring pointer-events-none absolute z-0 h-[66px] w-[66px] rounded-full border-2 border-emerald-400/70 bg-emerald-400/20 sm:h-[76px] sm:w-[76px]"
              />
              <span
                aria-hidden="true"
                style={{
                  top: `${CENTER_LOGO_TOP_PCT}%`,
                  left: `${CENTER_LOGO_LEFT_PCT}%`,
                  animationDelay: '1.6s',
                }}
                className="animate-center-pulse-ring pointer-events-none absolute z-0 h-[66px] w-[66px] rounded-full border border-emerald-300/80 bg-emerald-300/15 sm:h-[76px] sm:w-[76px]"
              />

              {/* CENTER SUPPERMART LOGO — Intentionally Compact (66px mobile / 76px sm) so ALL 12 Bubbles are BIGGER */}
              <button
                type="button"
                data-testid="hub-center-logo"
                aria-label={APP_CONFIG.brandName}
                onClick={handleSecretLogoTap}
                style={{
                  top: `${CENTER_LOGO_TOP_PCT}%`,
                  left: `${CENTER_LOGO_LEFT_PCT}%`,
                  transform: 'translate(-50%, -50%)',
                }}
                className={`absolute z-10 flex h-[66px] w-[66px] cursor-pointer items-center justify-center overflow-hidden rounded-full border-[3px] border-white bg-[#059669] shadow-[0_10px_28px_rgba(5,150,105,0.40)] transition-all duration-300 hover:scale-105 active:scale-90 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-600 sm:h-[76px] sm:w-[76px] ${
                  exiting ? 'opacity-0 scale-75' : 'opacity-100'
                }`}
              >
                <img
                  src={logoIconUrl?.trim() || APP_CONFIG.logoUrl}
                  alt={APP_CONFIG.brandName}
                  className="h-full w-full object-cover"
                />
              </button>

              {/* ALL 12 GREEN-RINGED FLOATING DEPARTMENT BUBBLES (Every single one bigger than center logo!) */}
              {departments.map((dept, index) => {
                const spec = getHubBubbleSpec(dept.id, index);
                const isGrocery = dept.id === 'grocery';
                const isSelected = selectedDeptId === dept.id;
                const isOtherExiting = exiting && !isSelected;
                const isMatched = matchingDeptIds.has(dept.id);
                const label = getDepartmentLabel(dept, language);
                const imgSrc =
                  !failedImages[dept.id] && dept.imageUrl
                    ? dept.imageUrl
                    : getDepartmentFallbackSvgDataUri(dept.id);
                const circleSizeClasses = getBubbleSizeClasses(spec.tier);
                const floatClass =
                  spec.floatVariant === 'a'
                    ? 'animate-gentle-float-a'
                    : 'animate-gentle-float-b';

                return (
                  <div
                    key={dept.id}
                    style={{
                      top: `${spec.topPct}%`,
                      left: `${spec.leftPct}%`,
                      animationDelay: `${spec.popDelayMs}ms`,
                    }}
                    className={`animate-bubble-pop-in absolute ${
                      isSelected
                        ? 'z-40'
                        : isGrocery
                          ? 'z-30'
                          : spec.tier === 'inner'
                            ? 'z-20'
                            : 'z-10'
                    }`}
                  >
                    <div
                      style={{
                        animationDuration: `${spec.floatDurationSec}s`,
                        animationDelay: `${spec.floatDelaySec}s`,
                      }}
                      className={
                        exiting
                          ? ''
                          : `${floatClass} hover:[animation-play-state:paused] focus-within:[animation-play-state:paused]`
                      }
                    >
                      <button
                        type="button"
                        data-testid={`hub-dept-${dept.id}`}
                        data-dept-tier={spec.tier}
                        data-dept-active={dept.isActive ? 'true' : 'false'}
                        onClick={() => triggerDepartmentLaunch(dept)}
                        className={`group relative flex cursor-pointer flex-col items-center transition-all duration-300 ease-out focus-visible:outline-none ${
                          isSelected
                            ? 'scale-[1.28] z-30'
                            : isOtherExiting
                              ? 'pointer-events-none scale-75 opacity-0'
                              : isFiltered && !isMatched
                                ? 'scale-90 opacity-25'
                                : 'opacity-100'
                        }`}
                      >
                        {/* Floating Emerald "Open" pill above Grocery Hero */}
                        {isGrocery && (
                          <span
                            dir="auto"
                            data-testid="hub-grocery-open-badge"
                            className="absolute -top-3.5 left-1/2 z-30 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#059669] px-2.5 py-0.5 text-[9px] font-extrabold tracking-wide text-white shadow-sm ring-2 ring-white sm:-top-4 sm:text-[10px]"
                          >
                            {t.hub.openBadge}
                          </span>
                        )}

                        {/* Bubble Circle with Crisp Emerald Green Ring on ALL 12 Departments */}
                        <div className="relative flex items-center justify-center">
                          {dept.isActive && (
                            <span
                              aria-hidden="true"
                              className={`pointer-events-none absolute -inset-1.5 rounded-full ${
                                isGrocery
                                  ? 'animate-grocery-halo bg-emerald-400/40 blur-sm'
                                  : 'bg-emerald-400/18 blur-[3px]'
                              }`}
                            />
                          )}

                          <span
                            data-testid={`hub-dept-circle-${dept.id}`}
                            className={`relative flex items-center justify-center overflow-hidden rounded-full border-[2.5px] border-[#059669] bg-white shadow-lg shadow-emerald-900/10 transition-all duration-200 group-hover:scale-110 group-hover:shadow-emerald-600/25 group-active:scale-90 ${circleSizeClasses} ${
                              isSelected
                                ? 'shadow-2xl ring-4 ring-emerald-400/60'
                                : isGrocery
                                  ? 'ring-2 ring-emerald-400/55 shadow-emerald-600/25'
                                  : ''
                            }`}
                          >
                            <img
                              src={imgSrc}
                              alt={label}
                              loading="eager"
                              decoding="async"
                              onError={() =>
                                setFailedImages((prev) => ({
                                  ...prev,
                                  [dept.id]: true,
                                }))
                              }
                              className="h-[88%] w-[88%] rounded-full object-contain"
                            />
                          </span>

                          {/* Compact corner "Soon" pill nestled neatly on circle bottom-right rim */}
                          {!isGrocery && !dept.isActive && (
                            <span
                              dir="auto"
                              data-testid={`hub-soon-badge-${dept.id}`}
                              className="absolute -bottom-1 left-1/2 z-30 -translate-x-1/2 whitespace-nowrap rounded-full bg-amber-400 px-1.5 py-0.5 text-[8px] font-extrabold leading-none tracking-tight text-slate-950 shadow-xs ring-1.5 ring-white sm:px-2 sm:text-[9px]"
                            >
                              {copy.soonBadge}
                            </span>
                          )}
                        </div>

                        {/* Crisp Dark Bold Label Directly Underneath */}
                        <span
                          dir="auto"
                          className={`mt-1.5 max-w-[108px] rounded-full bg-white/80 px-1.5 py-0.5 text-center font-display text-[10.5px] font-extrabold leading-none backdrop-blur-[2px] whitespace-nowrap sm:max-w-[132px] sm:text-xs ${
                            isGrocery ? 'text-emerald-900' : 'text-slate-900'
                          }`}
                        >
                          {label}
                        </span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </main>
      </div>

      {/* COMING SOON + 2,500 IQD CASH BANK NOTIFY MODAL */}
      {comingSoonDept && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="coming-soon-dept-title"
          data-testid="hub-coming-soon-modal"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs"
          onClick={() => setComingSoonDept(null)}
        >
          <div
            className="w-full max-w-sm overflow-hidden rounded-3xl border border-emerald-100 bg-white p-5 text-center shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-end">
              <button
                type="button"
                aria-label={copy.notifyClose}
                onClick={() => setComingSoonDept(null)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 hover:text-slate-900"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="mx-auto -mt-2 mb-3 flex h-24 w-24 items-center justify-center overflow-hidden rounded-full border-[3px] border-[#059669] bg-emerald-50/40 shadow-md">
              <img
                src={
                  !failedImages[comingSoonDept.id] && comingSoonDept.imageUrl
                    ? comingSoonDept.imageUrl
                    : getDepartmentFallbackSvgDataUri(comingSoonDept.id)
                }
                alt={getDepartmentLabel(comingSoonDept, language)}
                className="h-[88%] w-[88%] rounded-full object-contain"
              />
            </div>

            <div className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-3 py-1 text-[11px] font-extrabold text-amber-900">
              <Sparkles className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
              <span>{copy.comingSoonTitle}</span>
            </div>

            <h2
              id="coming-soon-dept-title"
              className="mt-2 font-display text-xl font-extrabold text-slate-900"
            >
              {getDepartmentLabel(comingSoonDept, language)}
            </h2>

            <p className="mt-1.5 text-xs leading-relaxed text-slate-600 sm:text-sm">
              {copy.comingSoonSubtitle}
            </p>

            {notifiedDepts[comingSoonDept.id] ? (
              <div
                data-testid="hub-notify-success"
                className="mt-4 flex flex-col items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 text-emerald-900"
              >
                <CheckCircle2 className="h-6 w-6 text-[#059669]" aria-hidden="true" />
                <p className="text-xs font-bold leading-snug">{copy.notifySuccess}</p>
                <button
                  type="button"
                  onClick={() => setComingSoonDept(null)}
                  className="mt-1 rounded-full bg-[#059669] px-5 py-2 text-xs font-bold text-white"
                >
                  {copy.notifyClose}
                </button>
              </div>
            ) : (
              <form onSubmit={handleConfirmNotify} className="mt-4 space-y-2.5">
                <input
                  type="tel"
                  dir="ltr"
                  value={notifyPhone}
                  onChange={(e) => setNotifyPhone(e.target.value)}
                  placeholder={copy.notifyPhonePlaceholder}
                  data-testid="hub-notify-phone-input"
                  className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-center text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:border-[#059669] focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                />
                <button
                  type="submit"
                  data-testid="hub-notify-submit-btn"
                  className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#059669] px-4 text-xs font-extrabold text-white shadow-md shadow-emerald-600/25 transition-transform hover:bg-emerald-700 active:scale-[0.98] sm:text-sm"
                >
                  <Gift className="h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
                  <span>{copy.notifyCta}</span>
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* iOS 2-STEP "ADD TO HOME SCREEN" VISUAL GUIDE MODAL */}
      {iosGuideOpen && (
        <div
          role="dialog"
          aria-modal="true"
          data-testid="hub-ios-install-modal"
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/55 p-4 backdrop-blur-xs sm:items-center"
          onClick={() => setIosGuideOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-3xl border border-emerald-200 bg-white p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-base font-extrabold text-slate-900">
                {copy.iosModalTitle}
              </h3>
              <button
                type="button"
                onClick={() => setIosGuideOpen(false)}
                aria-label={copy.iosModalClose}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-500"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="mt-4 space-y-3">
              <div className="flex items-center gap-3 rounded-2xl border border-emerald-100 bg-emerald-50/70 p-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#059669] text-white">
                  <Share className="h-5 w-5" aria-hidden="true" />
                </span>
                <p className="text-xs font-bold leading-snug text-slate-800">
                  {copy.iosStep1}
                </p>
              </div>
              <div className="flex items-center gap-3 rounded-2xl border border-emerald-100 bg-emerald-50/70 p-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#059669] text-white">
                  <PlusSquare className="h-5 w-5" aria-hidden="true" />
                </span>
                <p className="text-xs font-bold leading-snug text-slate-800">
                  {copy.iosStep2}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIosGuideOpen(false)}
              className="mt-4 flex min-h-[44px] w-full items-center justify-center rounded-full bg-[#059669] text-xs font-extrabold text-white shadow-md"
            >
              {copy.iosModalClose}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
