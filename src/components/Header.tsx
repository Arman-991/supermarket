import { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  Globe,
  Search,
  ShoppingBag,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { useCartContext } from '../context/CartContext';
import { formatIqd, getCategoryName } from '../i18n/format';
import type { TranslationDictionary } from '../i18n/translations';
import type { AppView, Category, DepartmentId, Language } from '../types/grocery';
import { getDepartmentTheme } from '../styles/departmentThemes';
import { TOP_HEADER_BASKET_ID } from '../utils/flyToBasket';

interface HeaderProps {
  t: TranslationDictionary;
  language: Language;
  departmentId?: DepartmentId | null;
  departmentTitle?: string;
  searchQuery?: string;
  onSearchChange?: (value: string) => void;
  searchPlaceholder?: string;
  activeView?: AppView;
  isDealsActive?: boolean;
  hasActiveOrder?: boolean;
  categories?: Category[];
  selectedCategoryId?: string | null;
  onSelectCategory?: (categoryId: string) => void;
  onChangeLanguage: (lang: Language) => void;
  onSelectMarket: () => void;
  onOpenCart: () => void;
  onOpenHub?: () => void;
  onSelectDeals?: () => void;
  onSelectOrders?: () => void;
  onSelectProfile?: () => void;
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

const GROCERY_TITLE: Record<Language, string> = {
  ku: 'سووپەرمارکێت',
  ar: 'السوبرماركت',
  en: 'Grocery',
};

export function Header({
  t,
  language,
  departmentId = 'grocery',
  departmentTitle,
  searchQuery = '',
  onSearchChange,
  searchPlaceholder,
  activeView = 'market',
  isDealsActive = false,
  hasActiveOrder = false,
  categories,
  selectedCategoryId = null,
  onSelectCategory,
  onChangeLanguage,
  onOpenCart,
  onOpenHub,
  onSelectDeals,
  onSelectOrders,
  onSelectProfile,
}: HeaderProps) {
  const { itemCount: cartCount, summary } = useCartContext();
  const [langOpen, setLangOpen] = useState(false);
  const langContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!langOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (
        langContainerRef.current &&
        !langContainerRef.current.contains(event.target as Node)
      ) {
        setLangOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setLangOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [langOpen]);

  const isSecondaryPage =
    departmentId === 'grocery' &&
    (activeView === 'orders' ||
      activeView === 'profile' ||
      activeView === 'categories' ||
      activeView === 'quicklist');

  const secondaryPageTitle =
    activeView === 'orders'
      ? t.nav.orders
      : activeView === 'profile'
        ? t.nav.profile
        : activeView === 'quicklist'
          ? t.quickList?.shortTitle || t.nav.market
          : t.nav.categories || t.nav.market;

  const resolvedDeptTitle =
    departmentTitle || GROCERY_TITLE[language] || GROCERY_TITLE.ku;
  const resolvedSearchPlaceholder =
    searchPlaceholder || t.storefront.searchPlaceholder;
  const currentLangShort =
    LANGUAGE_OPTIONS.find((opt) => opt.code === language)?.shortLabel ?? 'EN';

  const isOrdersActive = activeView === 'orders';
  const isProfileActive = activeView === 'profile';
  const deptTheme = getDepartmentTheme(departmentId || 'grocery');

  return (
    <header
      data-testid="mobile-app-header"
      data-department-theme={deptTheme.id}
      className={`sticky top-0 z-30 w-full pt-[calc(0.625rem+env(safe-area-inset-top))] pb-2 px-3 sm:px-6 lg:px-8 ${deptTheme.headerSurfaceClass}`}
    >
      <div className="mx-auto flex w-full max-w-[1400px] items-center justify-between gap-2.5 md:gap-4">
        {isSecondaryPage ? (
          <div className="flex min-w-0 flex-1 items-center gap-2 py-1">
            <h1
              data-testid="secondary-page-title"
              className="truncate font-display text-lg font-extrabold tracking-tight text-[#1C1C1C] sm:text-xl"
            >
              {secondaryPageTitle}
            </h1>
          </div>
        ) : (
          <div className="relative flex min-w-0 flex-1 items-center gap-2 md:max-w-xl">
            <div className="relative flex w-full items-center">
              <Search
                className={`pointer-events-none absolute start-3.5 h-4 w-4 ${deptTheme.primaryAccentTextClass}`}
                aria-hidden="true"
              />
              <input
                type="search"
                data-testid="department-top-search-input"
                value={searchQuery}
                onChange={(e) => onSearchChange?.(e.target.value)}
                placeholder={resolvedSearchPlaceholder}
                aria-label={resolvedSearchPlaceholder}
                className={`h-11 w-full rounded-full border ps-10 pe-24 text-xs font-medium shadow-2xs transition-colors focus:outline-none focus:ring-2 sm:text-sm ${deptTheme.headerSearchInputClass}`}
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => onSearchChange?.('')}
                  aria-label={t.storefront.clearSearch}
                  className="absolute end-1.5 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-slate-500 hover:bg-black/5 hover:text-slate-800"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              ) : (
                <span
                  data-testid="department-inline-badge"
                  className={`pointer-events-none absolute end-2 inline-flex max-w-[112px] items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-extrabold ${deptTheme.headerBadgeClass}`}
                >
                  <SlidersHorizontal
                    className="h-3 w-3 shrink-0"
                    aria-hidden="true"
                  />
                  <span className="truncate">{resolvedDeptTitle}</span>
                </span>
              )}
            </div>
          </div>
        )}

        {/* DESKTOP SUBTLE INLINE NAVIGATION (md/lg+ only; mobile uses floating glassy pill navbar) */}
        <nav
          aria-label="Primary navigation"
          data-testid="desktop-header-nav"
          className="hidden shrink-0 items-center gap-1 lg:flex xl:gap-1.5"
        >
          {onOpenHub && (
            <button
              type="button"
              data-testid="desktop-nav-departments"
              onClick={onOpenHub}
              className="whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-bold text-slate-600 transition-colors hover:bg-emerald-50 hover:text-[#059669] xl:text-sm"
            >
              {t.hub.hubButtonLabel}
            </button>
          )}
          {onSelectDeals && (
            <button
              type="button"
              data-testid="desktop-nav-deals"
              onClick={onSelectDeals}
              className={`whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-bold transition-colors xl:text-sm ${
                isDealsActive
                  ? 'bg-emerald-50 text-[#059669]'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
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
              className={`relative whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-bold transition-colors xl:text-sm ${
                isOrdersActive
                  ? 'bg-emerald-50 text-[#059669]'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <span>{t.nav.orders}</span>
              {hasActiveOrder && (
                <span
                  className="absolute end-1 top-1 h-2 w-2 rounded-full bg-[#059669] ring-2 ring-white"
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
              className={`whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-bold transition-colors xl:text-sm ${
                isProfileActive
                  ? 'bg-emerald-50 text-[#059669]'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              {t.nav.profile}
            </button>
          )}
        </nav>

        {/* DESKTOP LANGUAGE + CART CONTROLS (md+ only; zero bell, zero green bar) */}
        <div className="hidden shrink-0 items-center gap-2 md:flex">
          <div ref={langContainerRef} className="relative">
            <button
              type="button"
              data-testid="header-lang-btn"
              aria-label={t.profile.languageSection}
              aria-haspopup="menu"
              aria-expanded={langOpen}
              onClick={() => setLangOpen((prev) => !prev)}
              className="flex h-9 items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-100 active:scale-95"
            >
              <Globe className="h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden="true" />
              <span className="whitespace-nowrap">{currentLangShort}</span>
              <ChevronDown
                className={`h-3 w-3 shrink-0 text-slate-500 transition-transform duration-150 ${
                  langOpen ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>

            {langOpen && (
              <div
                role="menu"
                data-testid="header-lang-menu"
                className="absolute end-0 top-11 z-50 w-40 overflow-hidden rounded-2xl border border-slate-200 bg-white p-1.5 text-slate-900 shadow-xl"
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
                      className={`flex min-h-[38px] w-full items-center justify-between gap-2 rounded-xl px-3 text-xs font-bold transition-colors ${
                        active
                          ? 'bg-emerald-50 text-[#059669]'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span className="truncate">{opt.fullLabel}</span>
                      {active && (
                        <Check
                          className="h-3.5 w-3.5 shrink-0 text-[#059669]"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <button
            id={TOP_HEADER_BASKET_ID}
            type="button"
            data-testid="header-cart-btn"
            aria-label={`${t.nav.cart} (${cartCount})`}
            onClick={onOpenCart}
            className={`flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3.5 text-xs font-bold text-white shadow-sm transition-transform active:scale-95 ${deptTheme.primaryAccentBgClass}`}
          >
            <ShoppingBag className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="whitespace-nowrap">{t.nav.cart}</span>
            <span
              data-testid="header-cart-count"
              className="font-extrabold tabular-nums"
            >
              ({cartCount})
            </span>
            {summary.subtotal > 0 && (
              <span
                data-testid="header-cart-subtotal"
                className="whitespace-nowrap border-s border-white/30 ps-1.5 font-extrabold tabular-nums"
              >
                {formatIqd(summary.subtotal, language)}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Horizontal Rounded Category Pills (Grocery Market view only) */}
      {!isSecondaryPage &&
        departmentId === 'grocery' &&
        activeView === 'market' &&
        categories &&
        categories.length > 0 &&
        onSelectCategory && (
          <div
            data-testid="header-category-pills"
            className="mx-auto mt-2 flex w-full max-w-[1400px] items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5"
          >
            <button
              type="button"
              data-testid="header-category-pill-all"
              onClick={() => onSelectCategory('all')}
              className={`min-h-[36px] shrink-0 cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-extrabold transition-all active:scale-95 ${
                !selectedCategoryId || selectedCategoryId === 'all'
                  ? deptTheme.headerActivePillClass
                  : deptTheme.headerInactivePillClass
              }`}
            >
              {language === 'ku'
                ? 'هەموو'
                : language === 'ar'
                  ? 'الكل'
                  : 'All'}
            </button>
            {categories
              .filter((c) => c.isActive !== false)
              .map((cat) => {
                const active = selectedCategoryId === cat.id;
                const label = getCategoryName(cat, language);
                return (
                  <button
                    key={cat.id}
                    type="button"
                    data-testid={`header-category-pill-${cat.id}`}
                    onClick={() => onSelectCategory(cat.id)}
                    className={`min-h-[36px] shrink-0 cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-bold transition-all active:scale-95 ${
                      active
                        ? deptTheme.headerActivePillClass
                        : deptTheme.headerInactivePillClass
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
          </div>
        )}
    </header>
  );
}
