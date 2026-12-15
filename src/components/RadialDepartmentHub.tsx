import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Bell,
  BellRing,
  CheckCircle2,
  Clock,
  ShoppingBasket,
  Wallet,
} from 'lucide-react';
import { APP_CONFIG } from '../config/appConfig';
import type { BrowserAlertStatus } from '../hooks/useBrowserOrderAlerts';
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
} from '../utils/departmentsLogic';
import { TOP_HEADER_BASKET_ID } from '../utils/flyToBasket';
import { useSecretLogoTap } from '../hooks/useSecretLogoTap';
import { BrandWordmarkLogo } from './BrandWordmarkLogo';
import { InstallAppPrompt } from './InstallAppPrompt';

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
  logoTextUrl?: string;
  logoIconUrl?: string;
}

const LANGUAGE_PILLS: Array<{ code: Language; label: string }> = [
  { code: 'ku', label: 'کوردی' },
  { code: 'ar', label: 'عربي' },
  { code: 'en', label: 'EN' },
];

const HUB_HERO_COPY: Record<
  Language,
  {
    headline: string;
    subtitle: string;
    deliveryNote: string;
    codNote: string;
    quickJumpLabel: string;
  }
> = {
  ku: {
    headline: 'هەموو پێداویستییەکانی ڕۆژانەت لە یەک شوێن',
    subtitle:
      'لە سوپەرمارکێتی تازەوە تا چێشتخانە، جلوبەرگ، جوانکاری، کەلوپەلی ماڵ و ئەلیکترۆنیات — بە نرخی گونجاو و گەیاندنی خێرا لە هەولێر.',
    deliveryNote: 'گەیاندنی خێرا لە ٤٥ خولەکدا لە هەولێر',
    codNote: 'پارەدان لە کاتی گەیشتن (کاش)',
    quickJumpLabel: 'بەشە سەرەکییەکان',
  },
  ar: {
    headline: 'كل احتياجاتك اليومية في مكان واحد',
    subtitle:
      'من السوبرماركت الطازج إلى المطاعم والملابس ومستحضرات التجميل والمنزل والإلكترونيات — بأسعار أقل وتوصيل سريع داخل أربيل.',
    deliveryNote: 'توصيل سريع خلال ٤٥ دقيقة في أربيل',
    codNote: 'الدفع نقداً عند الاستلام',
    quickJumpLabel: 'الأقسام الرئيسية',
  },
  en: {
    headline: 'Everything Erbil shops for, delivered fast.',
    subtitle:
      'From daily groceries and hot local meals to fashion, beauty, home essentials, and electronics — transparent IQD savings straight to your door.',
    deliveryNote: '45-minute delivery across Erbil',
    codNote: 'Cash on Delivery · Everyday savings',
    quickJumpLabel: 'Browse Departments',
  },
};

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
  logoTextUrl,
  logoIconUrl,
}: RadialDepartmentHubProps) {
  const [selectedDeptId, setSelectedDeptId] = useState<DepartmentId | null>(null);
  const [exiting, setExiting] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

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
    if (!bellOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (
        bellContainerRef.current &&
        !bellContainerRef.current.contains(event.target as Node)
      ) {
        setBellOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setBellOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [bellOpen]);

  const unreadCount = notifications.filter((n) => !n.read).length;
  const heroCopy = HUB_HERO_COPY[language];

  const triggerDepartmentLaunch = (deptId: DepartmentId) => {
    if (exiting) return;
    setSelectedDeptId(deptId);
    setExiting(true);
    exitTimerRef.current = window.setTimeout(() => {
      onSelectDepartment(deptId);
    }, 240);
  };

  const handleCenterLogoTap = () => {
    handleSecretLogoTap();
  };

  return (
    <div className="flex min-h-[100dvh] w-full flex-col bg-gradient-to-b from-[#F4F8F6] via-white to-[#ECFDF5]">
      {/* FULL-BLEED EMERALD TOP BAR: seamlessly blends under Android #059669 & iOS black-translucent status bars */}
      <header
        data-testid="hub-top-header"
        className="safe-area-top sticky top-0 z-30 w-full border-b border-white/15 bg-gradient-to-b from-[#059669] to-[#047857] text-white shadow-sm"
      >
        <div className="mx-auto flex h-14 w-full max-w-[1280px] items-center justify-between gap-2 px-3 sm:px-6 lg:px-8">
          <div className="relative inline-flex shrink-0 items-center">
            <button
              type="button"
              data-testid="hub-header-logo"
              aria-label={APP_CONFIG.brandName}
              onClick={handleCenterLogoTap}
              className="inline-flex min-h-[40px] shrink-0 select-none touch-manipulation items-center gap-2 transition-transform duration-100 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <BrandWordmarkLogo
                src={logoTextUrl}
                className="ring-1 ring-white/25 shadow-2xs"
                fallbackClassName="text-white"
              />
            </button>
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

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
            <div
              role="group"
              aria-label={t.profile.languageSection}
              data-testid="hub-lang-switcher"
              className="inline-flex items-center rounded-full border border-white/20 bg-white/15 p-0.5 backdrop-blur-sm sm:p-1"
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
                    className={`min-h-[32px] rounded-full px-2 text-[11px] font-bold whitespace-nowrap transition-colors active:scale-95 sm:min-h-[34px] sm:px-3 sm:text-xs ${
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
            {/* Notification Bell with red unread dot */}
            <div ref={bellContainerRef} className="relative">
              <button
                type="button"
                data-testid="hub-notification-bell"
                aria-label={t.retention.notificationsBellAria}
                aria-expanded={bellOpen}
                onClick={() => setBellOpen((prev) => !prev)}
                className="relative flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-white/15 text-white transition-transform duration-150 hover:bg-white/25 active:scale-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                <Bell className="h-[18px] w-[18px]" aria-hidden="true" />
                {unreadCount > 0 && (
                  <span
                    data-testid="hub-notification-unread-dot"
                    className="absolute end-2 top-2 h-2.5 w-2.5 rounded-full bg-red-500 ring-2 ring-white"
                    aria-hidden="true"
                  />
                )}
              </button>

              {bellOpen && (
                <div
                  data-testid="hub-notification-popover"
                  className="fixed left-1/2 top-[calc(3.75rem+env(safe-area-inset-top,0px))] z-50 w-[calc(100vw-24px)] max-w-[448px] -translate-x-1/2 overflow-hidden rounded-2xl border border-gray-200 bg-white text-[#141A15] shadow-xl md:absolute md:end-0 md:left-auto md:top-12 md:w-96 md:translate-x-0"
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
                              <BellRing className="h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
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

                  <div className="max-h-[60vh] overflow-y-auto">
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
                                    {formatOrderTimestamp(
                                      item.createdAtMs,
                                      language
                                    )}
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

            {/* Desktop-Only White Cart Button (mobile uses single Floating Basket FAB) */}
            <button
              id={TOP_HEADER_BASKET_ID}
              type="button"
              data-testid="hub-cart-btn"
              aria-label={`${t.nav.cart} (${cartCount})`}
              onClick={onOpenCart}
              className="relative hidden h-10 min-w-[40px] items-center justify-center gap-2 rounded-full bg-white px-4 text-emerald-800 shadow-sm transition-transform duration-150 hover:bg-white/95 active:scale-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white lg:flex"
            >
              <ShoppingBasket className="h-[19px] w-[19px] shrink-0" aria-hidden="true" />
              <span className="hidden text-xs font-bold whitespace-nowrap lg:inline">
                {t.nav.cart}
              </span>
              {cartSubtotal > 0 && (
                <span className="hidden text-xs font-semibold text-emerald-700 tabular-nums whitespace-nowrap lg:inline">
                  · {formatIqd(cartSubtotal, language)}
                </span>
              )}
              {cartCount > 0 && (
                <span
                  data-testid="hub-cart-count"
                  className="absolute -end-1 -top-1 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-amber-400 px-1 text-[11px] font-extrabold text-slate-950 ring-2 ring-white tabular-nums lg:static lg:h-5 lg:ring-0"
                >
                  {cartCount}
                </span>
              )}
            </button>
          </div>
        </div>
      </header>

      <div
        data-testid="radial-department-hub"
        className={`hub-stage-shell relative mx-auto flex flex-1 w-full max-w-[1280px] flex-col justify-between overflow-x-clip px-4 py-4 sm:px-6 lg:px-8 ${
          exiting ? 'hub-stage-exit' : ''
        }`}
      >
        {/* Subtle local WebP backdrop + soft ambient emerald glow */}
        <img
          src="/backgrounds/bg-hub.webp"
          alt=""
          aria-hidden="true"
          loading="eager"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-35"
          onError={(e) => {
            (e.currentTarget as HTMLImageElement).style.display = 'none';
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-1/2 h-[340px] w-[340px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-emerald-400/10 blur-3xl lg:left-[66%] lg:h-[460px] lg:w-[460px]"
        />

        {/* Direct-Install PWA Banner (hidden when already installed in standalone mode) */}
        <div className="relative z-20">
          <InstallAppPrompt language={language} variant="hub" />
        </div>

        {/* RESPONSIVE HERO: Centered Phone Stage (< lg) -> Spacious 2-Column Split (lg+) */}
        <main className="relative z-10 my-auto grid flex-1 grid-cols-1 items-center gap-8 py-6 lg:min-h-[calc(100dvh-88px)] lg:grid-cols-12 lg:gap-10 lg:py-8">
          {/* START COLUMN (Desktop Only): Welcome Headline, Highlights, 6 Quick-Jump Buttons & Primary CTA */}
          <section
            data-testid="hub-desktop-hero-copy"
            className="hidden lg:col-span-5 lg:flex lg:flex-col lg:items-start lg:gap-6 lg:text-start"
          >
            <div className="space-y-4">
              <h1 className="font-display text-4xl font-extrabold leading-[1.15] tracking-tight text-[#0F172A] text-balance xl:text-[44px]">
                {heroCopy.headline}
              </h1>
              <p className="max-w-lg text-base leading-relaxed text-slate-600">
                {heroCopy.subtitle}
              </p>
            </div>

            {/* Clean unboxed delivery & COD highlights */}
            <div className="flex flex-col gap-2 text-sm font-medium text-slate-700">
              <span className="inline-flex items-center gap-2">
                <Clock className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                <span>{heroCopy.deliveryNote}</span>
              </span>
              <span className="inline-flex items-center gap-2">
                <Wallet className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                <span>{heroCopy.codNote}</span>
              </span>
            </div>

            {/* Quick-jump interactive buttons for all 6 departments */}
            <div className="w-full space-y-2.5">
              <p className="text-xs font-bold text-slate-500">
                {heroCopy.quickJumpLabel}
              </p>
              <div className="flex flex-wrap gap-2">
                {departments.map((dept) => {
                  const isGrocery = dept.id === 'grocery';
                  const label = getDepartmentLabel(dept, language);
                  return (
                    <button
                      key={`quick-${dept.id}`}
                      type="button"
                      data-testid={`hub-quick-dept-${dept.id}`}
                      onClick={() => triggerDepartmentLaunch(dept.id)}
                      className={`inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-xl border px-3.5 text-xs font-bold whitespace-nowrap transition-all duration-150 active:scale-95 ${
                        isGrocery
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-emerald-300 hover:text-emerald-800'
                      }`}
                    >
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Desktop Primary CTA */}
            <button
              type="button"
              data-testid="hub-desktop-enter-supermarket-btn"
              onClick={() => triggerDepartmentLaunch('grocery')}
              className="inline-flex min-h-[52px] cursor-pointer items-center justify-center gap-2.5 rounded-full bg-emerald-600 px-8 font-display text-sm font-extrabold text-white shadow-lg shadow-emerald-600/25 transition-all duration-150 hover:bg-emerald-700 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
            >
              <span>{t.hub.enterSupermarket}</span>
              <ArrowRight
                className="h-4 w-4 shrink-0 rtl:rotate-180"
                aria-hidden="true"
              />
            </button>
          </section>

          {/* END COLUMN (All Devices): High-Precision Radial Orbit Stage */}
          <div className="col-span-1 flex items-center justify-center py-3 lg:col-span-7 lg:py-0">
            <div
              dir="ltr"
              data-testid="radial-orbit-stage"
              className="radial-orbit-stage relative mx-auto my-auto flex h-[344px] w-[344px] items-center justify-center sm:h-[368px] sm:w-[368px] lg:h-[440px] lg:w-[440px] xl:h-[480px] xl:w-[480px]"
            >
              {/* Subtle concentric soft emerald-green orbit rings */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute h-[184px] w-[184px] rounded-full border border-emerald-500/12 sm:h-[202px] sm:w-[202px] lg:h-[246px] lg:w-[246px] xl:h-[268px] xl:w-[268px]"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute h-[260px] w-[260px] rounded-full border border-emerald-500/12 sm:h-[284px] sm:w-[284px] lg:h-[338px] lg:w-[338px] xl:h-[362px] xl:w-[362px]"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute h-[332px] w-[332px] rounded-full border border-emerald-500/10 sm:h-[358px] sm:w-[358px] lg:h-[428px] lg:w-[428px] xl:h-[464px] xl:w-[464px]"
              />

              {/* CENTER LOGO: Branded Suppermart Medallion (Secret 5-Tap/Click Admin Unlock preserved) */}
              <button
                type="button"
                data-testid="hub-center-logo"
                aria-label={APP_CONFIG.brandName}
                onClick={handleCenterLogoTap}
                className="animate-hub-logo-spring relative z-10 flex h-[116px] w-[116px] cursor-pointer items-center justify-center overflow-hidden rounded-full bg-[#0B8B4E] shadow-[0_14px_36px_rgba(9,148,106,0.42)] ring-4 ring-white transition-transform duration-150 hover:scale-[1.04] active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-600 lg:h-[136px] lg:w-[136px]"
              >
                <img
                  src={logoIconUrl?.trim() || APP_CONFIG.logoUrl}
                  alt={APP_CONFIG.brandName}
                  className="h-full w-full object-cover"
                />
              </button>

              {/* 6 SYMMETRICAL CIRCULAR DEPARTMENTS */}
              {departments.map((dept) => {
                const isGrocery = dept.id === 'grocery';
                const isSelected = selectedDeptId === dept.id;
                const label = getDepartmentLabel(dept, language);
                const imgSrc =
                  !failedImages[dept.id] && dept.imageUrl
                    ? dept.imageUrl
                    : getDepartmentFallbackSvgDataUri(dept.id);

                return (
                  <div
                    key={dept.id}
                    className={`orbit-node orbit-node-${dept.orbitIndex} z-20 ${
                      isSelected ? 'orbit-node-selected' : ''
                    }`}
                  >
                    <button
                      type="button"
                      data-testid={`hub-dept-${dept.id}`}
                      onClick={() => triggerDepartmentLaunch(dept.id)}
                      className="group relative flex cursor-pointer flex-col items-center focus-visible:outline-none"
                    >
                      {/* Floating green "Open" pill directly above top Grocery circle */}
                      {isGrocery && (
                        <span
                          dir="auto"
                          data-testid="hub-grocery-open-badge"
                          className="absolute -top-6 left-1/2 z-20 -translate-x-1/2 whitespace-nowrap rounded-full bg-emerald-600 px-2.5 py-0.5 text-[10px] font-extrabold tracking-wide text-white shadow-sm ring-2 ring-white lg:-top-7 lg:text-[11px]"
                        >
                          {t.hub.openBadge}
                        </span>
                      )}

                      {/* Subtle breathing halo behind Grocery circle */}
                      <div className="relative flex items-center justify-center">
                        {isGrocery && (
                          <span
                            aria-hidden="true"
                            className="animate-grocery-halo pointer-events-none absolute -inset-1.5 rounded-full bg-emerald-400/25 blur-xs"
                          />
                        )}

                        <span
                          className={`relative flex h-[76px] w-[76px] items-center justify-center overflow-hidden rounded-full bg-white p-1.5 transition-transform duration-150 group-hover:scale-110 group-hover:ring-2 group-hover:ring-emerald-400 group-active:scale-90 sm:h-[82px] sm:w-[82px] lg:h-[96px] lg:w-[96px] ${
                            isGrocery
                              ? 'ring-2 ring-emerald-500 shadow-[0_0_24px_rgba(16,185,129,0.3)]'
                              : 'border border-gray-100 shadow-[0_8px_22px_rgba(15,23,42,0.10)]'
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
                            className="h-full w-full rounded-full object-cover"
                          />
                        </span>
                      </div>

                      {/* Clean bold localized label centered directly beneath the circle */}
                      <span
                        dir="auto"
                        className={`mt-1.5 w-[96px] text-center font-display text-[11px] font-extrabold leading-tight line-clamp-2 sm:w-[108px] sm:text-xs lg:mt-2 lg:w-[126px] lg:text-[13px] ${
                          isGrocery ? 'text-emerald-800' : 'text-slate-800'
                        }`}
                      >
                        {label}
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </main>

        {/* MOBILE BOTTOM PRIMARY BUTTON: Enter Supermarket (hidden on lg+ where hero Start column displays it) */}
        <footer className="safe-area-bottom relative z-20 pt-2 lg:hidden">
          <button
            type="button"
            data-testid="hub-enter-supermarket-btn"
            onClick={() => triggerDepartmentLaunch('grocery')}
            className="flex w-full items-center justify-center gap-2 rounded-full bg-emerald-600 px-5 py-3.5 font-display text-sm font-extrabold text-white shadow-lg shadow-emerald-600/25 transition-transform duration-150 hover:bg-emerald-700 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
          >
            <span>{t.hub.enterSupermarket}</span>
            <ArrowRight
              className="h-4 w-4 shrink-0 rtl:rotate-180"
              aria-hidden="true"
            />
          </button>
        </footer>
      </div>
    </div>
  );
}
