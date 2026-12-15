import { useEffect, useRef, useState } from 'react';
import {
  Bell,
  BellRing,
  Check,
  CheckCircle2,
  ChevronDown,
  Globe,
  LayoutGrid,
  Search,
  ShoppingBag,
  X,
} from 'lucide-react';
import { APP_CONFIG } from '../config/appConfig';
import { useCartContext } from '../context/CartContext';
import type { BrowserAlertStatus } from '../hooks/useBrowserOrderAlerts';
import { formatIqd, formatOrderTimestamp } from '../i18n/format';
import type { TranslationDictionary } from '../i18n/translations';
import type {
  AppView,
  CustomerNotificationItem,
  DepartmentId,
  Language,
} from '../types/grocery';
import { buildDepartmentDeliveredMessage } from '../utils/departmentsLogic';
import { TOP_HEADER_BASKET_ID } from '../utils/flyToBasket';
import { getDepartmentHeaderGradientClass } from '../utils/themeColor';
import { useSecretLogoTap } from '../hooks/useSecretLogoTap';
import { BrandWordmarkLogo } from './BrandWordmarkLogo';

interface HeaderProps {
  t: TranslationDictionary;
  language: Language;
  departmentId?: DepartmentId | null;
  storeName: string;
  logoUrl?: string;
  logoTextUrl?: string;
  notifications: CustomerNotificationItem[];
  onChangeLanguage: (lang: Language) => void;
  onSelectNotification: (item: CustomerNotificationItem) => void;
  onMarkAllNotificationsRead: () => void;
  onSelectMarket: () => void;
  onOpenCart: () => void;
  onOpenHub?: () => void;
  departmentTitle?: string;
  searchQuery?: string;
  onSearchChange?: (value: string) => void;
  searchPlaceholder?: string;
  activeView?: AppView;
  isDealsActive?: boolean;
  hasActiveOrder?: boolean;
  onSelectDeals?: () => void;
  onSelectOrders?: () => void;
  onSelectProfile?: () => void;
  browserAlertStatus?: BrowserAlertStatus;
  onToggleBrowserAlerts?: () => Promise<void>;
}

const LANGUAGE_OPTIONS: Array<{
  code: Language;
  shortLabel: string;
  fullLabel: string;
}> = [
  { code: 'ku', shortLabel: 'کوردی', fullLabel: 'کوردی (سۆرانی)' },
  { code: 'ar', shortLabel: 'عربي', fullLabel: 'العربية' },
  { code: 'en', shortLabel: 'EN', fullLabel: 'English' },
];

export function Header({
  t,
  language,
  departmentId = 'grocery',
  storeName,
  logoUrl,
  logoTextUrl,
  notifications,
  onChangeLanguage,
  onSelectNotification,
  onMarkAllNotificationsRead,
  onSelectMarket,
  onOpenCart,
  onOpenHub,
  departmentTitle,
  searchQuery = '',
  onSearchChange,
  searchPlaceholder,
  activeView,
  isDealsActive = false,
  hasActiveOrder = false,
  onSelectDeals,
  onSelectOrders,
  onSelectProfile,
  browserAlertStatus,
  onToggleBrowserAlerts,
}: HeaderProps) {
  const { itemCount: cartCount, summary } = useCartContext();
  const [logoFailed, setLogoFailed] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [langOpen, setLangOpen] = useState(false);

  const bellContainerRef = useRef<HTMLDivElement | null>(null);
  const langContainerRef = useRef<HTMLDivElement | null>(null);
  const { tapHint, handleSecretLogoTap } = useSecretLogoTap(10, 3000);

  const handleLogoTap = () => {
    if (handleSecretLogoTap()) {
      return;
    }
    onSelectMarket();
  };

  useEffect(() => {
    setLogoFailed(false);
  }, [logoUrl]);

  useEffect(() => {
    if (!bellOpen && !langOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        bellOpen &&
        bellContainerRef.current &&
        !bellContainerRef.current.contains(target)
      ) {
        setBellOpen(false);
      }
      if (
        langOpen &&
        langContainerRef.current &&
        !langContainerRef.current.contains(target)
      ) {
        setLangOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setBellOpen(false);
        setLangOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [bellOpen, langOpen]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const trimmedStoreName = storeName.trim();
  const isLegacyOrDefaultBrand =
    !trimmedStoreName ||
    trimmedStoreName.toLowerCase() === 'bazar fresh' ||
    trimmedStoreName.toLowerCase() === 'snap market' ||
    trimmedStoreName.toLowerCase() === APP_CONFIG.brandName.toLowerCase() ||
    trimmedStoreName === 'بازار فريش' ||
    trimmedStoreName === 'بازاڕ فرێش';
  const brandLabel = isLegacyOrDefaultBrand
    ? APP_CONFIG.brandName
    : trimmedStoreName;

  const currentLangShort =
    LANGUAGE_OPTIONS.find((opt) => opt.code === language)?.shortLabel ?? 'EN';

  const resolvedSearchPlaceholder =
    searchPlaceholder || t.storefront.searchPlaceholder;

  const isOrdersActive = activeView === 'orders';
  const isProfileActive = activeView === 'profile';
  const headerGradientClass = getDepartmentHeaderGradientClass(departmentId);

  return (
    <header
      data-testid="mobile-app-header"
      data-department-theme={departmentId || 'grocery'}
      className={`safe-area-top sticky top-0 z-40 w-full border-b border-white/15 text-white shadow-sm ${headerGradientClass}`}
    >
      <div className="mx-auto flex h-14 w-full max-w-[1400px] items-center justify-between gap-2 px-3 sm:px-6 md:h-16 md:gap-4 lg:gap-6 lg:px-8">
        {/* START SIDE: Compact 4-Dot Hub Button + Brand Logo */}
        <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-2 md:flex-initial">
          {onOpenHub && (
            <button
              type="button"
              data-testid="header-hub-btn"
              aria-label={t.hub.backToHubAria}
              title={t.hub.hubButtonLabel}
              onClick={onOpenHub}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/25 bg-white/15 text-white transition-transform duration-100 hover:bg-white/25 active:scale-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <LayoutGrid className="h-[18px] w-[18px]" aria-hidden="true" />
            </button>
          )}

          <div className="relative flex min-w-0 flex-1 items-center md:flex-initial">
            <button
              type="button"
              data-testid="header-brand-logo"
              aria-label={brandLabel}
              onClick={handleLogoTap}
              className="flex min-h-[40px] min-w-0 flex-1 select-none touch-manipulation items-center gap-2 overflow-hidden text-start transition-transform duration-100 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white md:flex-initial"
            >
              {!logoFailed &&
              logoUrl?.trim() &&
              !logoUrl.includes('snap-logo') &&
              logoUrl !== APP_CONFIG.logoUrl ? (
                <img
                  src={logoUrl}
                  alt={brandLabel}
                  onError={() => {
                    if (!logoFailed) setLogoFailed(true);
                  }}
                  className="h-8 w-auto max-w-[165px] shrink-0 rounded-lg object-contain select-none sm:h-9"
                />
              ) : (
                <BrandWordmarkLogo
                  src={logoTextUrl}
                  className="ring-1 ring-white/25 shadow-2xs"
                  fallbackClassName="text-white"
                />
              )}
              {departmentTitle && (
                <span
                  data-testid="header-department-title"
                  className="truncate border-s border-white/25 ps-2 font-display text-[13px] font-extrabold tracking-tight text-white/95 sm:text-sm"
                >
                  {departmentTitle}
                </span>
              )}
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
        </div>

        {/* CENTER (Tablet & Desktop): Wide Live Search Bar */}
        {onSearchChange && (
          <div className="relative hidden flex-1 md:block md:max-w-md lg:max-w-xl">
            <Search
              className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              data-testid="desktop-header-search-input"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={resolvedSearchPlaceholder}
              aria-label={resolvedSearchPlaceholder}
              className="h-10 w-full rounded-full border border-white/25 bg-white/95 ps-10 pe-10 text-sm text-[#141A15] shadow-xs transition-colors placeholder:text-slate-400 focus:border-white focus:bg-white focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label={t.storefront.clearSearch}
                className="absolute end-1 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-gray-500 hover:bg-gray-100 hover:text-gray-900"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        )}

        {/* DESKTOP INLINE NAVIGATION LINKS (lg+) */}
        <nav
          aria-label="Primary navigation"
          data-testid="desktop-header-nav"
          className="hidden shrink-0 items-center gap-1 lg:flex xl:gap-2"
        >
          {onOpenHub && (
            <button
              type="button"
              data-testid="desktop-nav-departments"
              onClick={onOpenHub}
              className="whitespace-nowrap rounded-lg px-2.5 py-2 text-xs font-bold text-white/90 transition-colors hover:bg-white/15 hover:text-white xl:px-3 xl:text-sm"
            >
              {t.hub.hubButtonLabel}
            </button>
          )}
          {onSelectDeals && (
            <button
              type="button"
              data-testid="desktop-nav-deals"
              onClick={onSelectDeals}
              className={`whitespace-nowrap rounded-lg px-2.5 py-2 text-xs font-bold transition-colors xl:px-3 xl:text-sm ${
                isDealsActive
                  ? 'bg-white/20 text-white'
                  : 'text-white/90 hover:bg-white/15 hover:text-white'
              }`}
            >
              {t.nav.deals}
            </button>
          )}
          {onSelectOrders && (
            <button
              type="button"
              data-testid="desktop-nav-orders"
              onClick={onSelectOrders}
              className={`relative whitespace-nowrap rounded-lg px-2.5 py-2 text-xs font-bold transition-colors xl:px-3 xl:text-sm ${
                isOrdersActive
                  ? 'bg-white/20 text-white'
                  : 'text-white/90 hover:bg-white/15 hover:text-white'
              }`}
            >
              <span>{t.nav.orders}</span>
              {hasActiveOrder && (
                <span
                  className="absolute end-1 top-1.5 h-2 w-2 rounded-full bg-amber-300 ring-2 ring-white/40"
                  aria-hidden="true"
                />
              )}
            </button>
          )}
          {onSelectProfile && (
            <button
              type="button"
              data-testid="desktop-nav-profile"
              onClick={onSelectProfile}
              className={`whitespace-nowrap rounded-lg px-2.5 py-2 text-xs font-bold transition-colors xl:px-3 xl:text-sm ${
                isProfileActive
                  ? 'bg-white/20 text-white'
                  : 'text-white/90 hover:bg-white/15 hover:text-white'
              }`}
            >
              {t.nav.profile}
            </button>
          )}
        </nav>

        {/* END SIDE: Language Switcher + Notification Bell + Top Basket Button */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {/* Compact Language Switcher Pill with Dropdown (Desktop/Tablet only on inner pages; Main Hub keeps mobile pill) */}
          <div ref={langContainerRef} className="relative hidden md:block">
            <button
              type="button"
              data-testid="header-lang-btn"
              aria-label={t.profile.languageSection}
              aria-haspopup="menu"
              aria-expanded={langOpen}
              onClick={() => {
                setBellOpen(false);
                setLangOpen((prev) => !prev);
              }}
              className="flex h-9 items-center gap-1 rounded-full border border-white/20 bg-white/15 px-2.5 text-xs font-bold text-white transition-transform duration-100 hover:bg-white/25 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white md:h-10 md:px-3"
            >
              <Globe
                className="h-3.5 w-3.5 shrink-0 text-white/90"
                aria-hidden="true"
              />
              <span className="whitespace-nowrap">{currentLangShort}</span>
              <ChevronDown
                className={`h-3 w-3 shrink-0 text-white/80 transition-transform duration-150 ${
                  langOpen ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>

            {langOpen && (
              <div
                role="menu"
                data-testid="header-lang-menu"
                className="absolute end-0 top-11 z-50 w-40 overflow-hidden rounded-2xl border border-gray-200 bg-white p-1.5 text-[#141A15] shadow-xl md:top-12"
              >
                {LANGUAGE_OPTIONS.map((opt) => {
                  const active = language === opt.code;
                  return (
                    <button
                      key={opt.code}
                      type="button"
                      role="menuitemradio"
                      aria-checked={active}
                      data-testid={`header-lang-option-${opt.code}`}
                      onClick={() => {
                        onChangeLanguage(opt.code);
                        setLangOpen(false);
                      }}
                      className={`flex min-h-[40px] w-full items-center justify-between gap-2 rounded-xl px-3 text-xs font-bold transition-colors active:scale-[0.98] ${
                        active
                          ? 'bg-green-50 text-green-700'
                          : 'text-gray-700 hover:bg-gray-50'
                      }`}
                    >
                      <span className="truncate">{opt.fullLabel}</span>
                      {active && (
                        <Check
                          className="h-3.5 w-3.5 shrink-0 text-green-600"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Circular Notification Bell */}
          <div ref={bellContainerRef} className="relative shrink-0">
            <button
              type="button"
              data-testid="notification-bell-btn"
              aria-label={t.retention.notificationsBellAria}
              aria-expanded={bellOpen}
              onClick={() => {
                setLangOpen(false);
                setBellOpen((prev) => !prev);
              }}
              className="relative flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-white/15 text-white transition-transform duration-100 hover:bg-white/25 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white md:h-10 md:w-10"
            >
              <Bell className="h-[18px] w-[18px]" aria-hidden="true" />
              {unreadCount > 0 && (
                <span
                  data-testid="notification-unread-dot"
                  className="absolute end-1.5 top-1.5 h-2.5 w-2.5 rounded-full bg-red-500 ring-2 ring-white"
                  aria-hidden="true"
                />
              )}
            </button>

            {bellOpen && (
              <div
                data-testid="notification-bell-popover"
                className="fixed left-1/2 top-[calc(3.75rem+env(safe-area-inset-top,0px))] z-50 w-[calc(100vw-24px)] max-w-[440px] -translate-x-1/2 overflow-hidden rounded-2xl border border-gray-200 bg-white text-[#141A15] shadow-xl md:absolute md:end-0 md:left-auto md:top-12 md:w-96 md:translate-x-0"
              >
                <div className="flex items-center justify-between gap-2 border-b border-gray-100 px-4 py-3">
                  <h3 className="font-display text-sm font-bold text-[#141A15]">
                    {t.retention.notificationsTitle}
                  </h3>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={onMarkAllNotificationsRead}
                      className="min-h-[34px] rounded-lg px-2 text-xs font-semibold text-green-700 hover:bg-green-50 active:scale-95"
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
                          data-testid="header-enable-notifications-btn"
                          onClick={() => void onToggleBrowserAlerts()}
                          className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-3 text-xs font-bold text-white shadow-xs transition-transform hover:bg-emerald-700 active:scale-[0.98]"
                        >
                          <BellRing className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span>{t.retention.enableAlertsLabel}</span>
                        </button>
                      ) : browserAlertStatus === 'enabled' ? (
                        <div
                          data-testid="header-notifications-enabled-status"
                          className="flex items-center justify-between gap-2 text-xs font-semibold text-emerald-800"
                        >
                          <span className="inline-flex items-center gap-1.5">
                            <BellRing className="h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
                            <span>{t.retention.alertsEnabledLabel}</span>
                          </span>
                        </div>
                      ) : (
                        <p
                          data-testid="header-notifications-denied-hint"
                          className="text-[11px] leading-snug text-slate-600"
                        >
                          {t.retention.alertsBlockedHint}
                        </p>
                      )}
                    </div>
                  )}

                <div className="max-h-[65vh] overflow-y-auto">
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
                                item.read ? 'bg-white' : 'bg-green-50/50'
                              }`}
                            >
                              <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-green-50 text-green-700">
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
                                {item.lifetimeSavings > 0 && (
                                  <p className="mt-0.5 text-[11px] font-medium text-green-800 tabular-nums">
                                    {t.retention.totalSavedSoFarLabel}:{' '}
                                    {formatIqd(item.lifetimeSavings, language)}
                                  </p>
                                )}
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

          {/* Crisp High-Contrast Cart Pill Button (Desktop/Tablet only; mobile uses single Floating Basket FAB) */}
          <button
            id={TOP_HEADER_BASKET_ID}
            type="button"
            data-testid="header-cart-btn"
            aria-label={`${t.nav.cart} (${cartCount})`}
            onClick={onOpenCart}
            className="hidden h-9 shrink-0 items-center gap-1.5 rounded-full bg-white px-3 text-xs font-bold text-slate-900 shadow-sm transition-transform duration-100 hover:bg-white/95 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white md:flex md:h-10 md:px-4"
          >
            <ShoppingBag className="h-3.5 w-3.5 shrink-0 text-emerald-700 md:h-4 md:w-4" aria-hidden="true" />
            <span className="hidden whitespace-nowrap min-[440px]:inline">
              {t.nav.cart}
            </span>
            <span
              data-testid="header-cart-count"
              className="inline-block font-extrabold tabular-nums"
            >
              ({cartCount})
            </span>
            {summary.subtotal > 0 && (
              <span
                data-testid="header-cart-subtotal"
                className="hidden whitespace-nowrap border-s border-slate-200 ps-1.5 font-extrabold text-emerald-800 tabular-nums md:inline"
              >
                {formatIqd(summary.subtotal, language)}
              </span>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
