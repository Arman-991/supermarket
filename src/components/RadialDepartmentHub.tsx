import { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Gift, Search, X } from 'lucide-react';
import { APP_CONFIG } from '../config/appConfig';
import { useSecretLogoTap } from '../hooks/useSecretLogoTap';
import type { TranslationDictionary } from '../i18n/translations';
import type {
  Category,
  DepartmentConfigItem,
  DepartmentId,
  Language,
  Product,
} from '../types/grocery';
import {
  getDepartmentFallbackSvgDataUri,
  getDepartmentLabel,
  matchesDepartmentHubQuery,
} from '../utils/departmentsLogic';
import {
  CENTER_LOGO_LEFT_PCT,
  CENTER_LOGO_TOP_PCT,
  getBubbleSizeClasses,
  getHubBubbleSpec,
} from '../utils/hubBubbleLayout';
import { BrandWordmarkLogo } from './BrandWordmarkLogo';
import { HomePriceProofCard } from './HomePriceProofCard';
import { CrownVipSvg } from './icons/BrandIcons';
import { BazaarScaleIcon, LocationPinIcon } from './icons/MarketIcons';

interface RadialDepartmentHubProps {
  t: TranslationDictionary;
  language: Language;
  departments: DepartmentConfigItem[];
  products?: Product[];
  categories?: Category[];
  cartCount: number;
  cartSubtotal?: number;
  onChangeLanguage: (lang: Language) => void;
  onOpenCart: () => void;
  onSelectDepartment: (departmentId: DepartmentId) => void;
  onSearchGrocery?: (query: string) => void;
  isVipActive?: boolean;
  onOpenMembership?: () => void;
  getQuantity?: (productId: string) => number;
  onIncrement?: (product: Product) => void;
  onDecrement?: (product: Product) => void;
  onOpenProductDetail?: (product: Product) => void;
  logoTextUrl?: string;
  logoIconUrl?: string;
}

const LANGUAGE_PILLS: Array<{ code: Language; label: string }> = [
  { code: 'ku', label: 'کوردی' },
  { code: 'ar', label: 'عربي' },
  { code: 'en', label: 'EN' },
];

type HubFilterMode = 'all' | 'open';

const NOTIFY_STORAGE_KEY = 'suppermart_dept_notify_v1';

const HUB_COPY: Record<
  Language,
  {
    cityBadge: string;
    searchPlaceholder: string;
    searchAction: string;
    filterAll: string;
    filterOpen: string;
    bazaarProofPill: string;
    bazaarProofTitle: string;
    soonBadge: string;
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
    searchPlaceholder: 'گەڕان لە سووپەرمارکێت، ئاو، خواردن، دەرمان...',
    searchAction: 'گەڕان',
    filterAll: 'هەموو ١٢',
    filterOpen: 'کراوەن ئێستا',
    bazaarProofPill: 'بەراوردی بازاڕ',
    bazaarProofTitle: 'سەبەتەی ئاسایی خێزان',
    soonBadge: 'بەم زووانە',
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
    searchPlaceholder: 'ابحث في السوبرماركت، الماء، الطعام، الصيدلية...',
    searchAction: 'بحث',
    filterAll: 'الكل ١٢',
    filterOpen: 'مفتوح الآن',
    bazaarProofPill: 'مقارنة السوق',
    bazaarProofTitle: 'سلة العائلة اليومية',
    soonBadge: 'قريباً',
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
    searchPlaceholder: 'Search Grocery, Water, Food, Pharmacy...',
    searchAction: 'Search',
    filterAll: 'All 12',
    filterOpen: 'Open Now',
    bazaarProofPill: 'Bazaar Proof',
    bazaarProofTitle: 'Usual Family Basket',
    soonBadge: 'Soon',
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

/**
 * Single-Screen Zero-Scroll 12-Department Circular Main Launch Hub (`/`):
 * - Locked strictly to one viewport (`h-[100dvh] overflow-hidden flex flex-col`) with zero page scrolling.
 * - Slim Top Bar: `public/logo-text.png` (preserving the 10-tap secret team login trigger exclusively here),
 *   compact Erbil location pill, and language switcher (NO bell icon).
 * - Compact Search Bar + 1-row filter pills (`هەموو ١٢`, `کراوەن ئێستا`, `بەراوردی بازاڕ` popup trigger).
 * - Full-screen 12-department circular bubble constellation with faint concentric orbit rings,
 *   compact center Suppermart logo, and all 12 bubbles strictly bigger than the center logo.
 */
export function RadialDepartmentHub({
  t,
  language,
  departments,
  products = [],
  onChangeLanguage,
  onSelectDepartment,
  onSearchGrocery,
  logoTextUrl,
  logoIconUrl,
}: RadialDepartmentHubProps) {
  const [selectedDeptId, setSelectedDeptId] = useState<DepartmentId | null>(null);
  const [exiting, setExiting] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<HubFilterMode>('all');
  const [bazaarProofOpen, setBazaarProofOpen] = useState(false);
  const [comingSoonDept, setComingSoonDept] = useState<DepartmentConfigItem | null>(
    null
  );
  const [notifyPhone, setNotifyPhone] = useState('');
  const [notifiedDepts, setNotifiedDepts] = useState<Record<string, string>>(() =>
    loadNotifiedDepartments()
  );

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
    if (!comingSoonDept && !bazaarProofOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setComingSoonDept(null);
        setBazaarProofOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [comingSoonDept, bazaarProofOpen]);

  const copy = HUB_COPY[language] ?? HUB_COPY.ku;

  const matchingDeptIds = useMemo(() => {
    const set = new Set<DepartmentId>();
    for (const dept of departments) {
      const matchesFilter = filterMode === 'all' ? true : dept.isActive;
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
    }, 280);
  };

  const handleLaunchGroceryDirect = () => {
    setBazaarProofOpen(false);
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

  return (
    <div
      data-testid="radial-hub-root"
      className="flex h-[100dvh] w-full flex-col overflow-hidden bg-[radial-gradient(ellipse_at_top,#E3F6EC_0%,#FAFDFB_48%,#F3FAF6_100%)] pb-[calc(88px+env(safe-area-inset-bottom))] text-[#1C1C1C]"
    >
      {/* 1. SLIM BOTANICAL EMERALD TOP BAR (Main Hub ONLY — 10-tap secret trigger ONLY here, zero bell icon) */}
      <header
        data-testid="hub-top-header"
        className="w-full shrink-0 bg-[#0B875B] pt-[env(safe-area-inset-top)] shadow-[0_4px_14px_rgba(11,135,91,0.18)]"
      >
        <div className="mx-auto flex h-[50px] w-full max-w-[460px] items-center justify-between gap-2 px-3.5">
          <div className="relative flex min-w-0 shrink-0 items-center gap-1.5">
            <button
              type="button"
              data-testid="hub-header-logo"
              aria-label={APP_CONFIG.brandName}
              onClick={handleSecretLogoTap}
              className="inline-flex min-h-[44px] shrink-0 cursor-pointer select-none touch-manipulation items-center rounded-xl transition-transform duration-100 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <BrandWordmarkLogo
                src={logoTextUrl}
                className="shadow-xs ring-1 ring-white/40"
                fallbackClassName="text-white"
              />
            </button>

            <span
              data-testid="hub-erbil-badge"
              className="inline-flex items-center gap-1 rounded-full border border-white/25 bg-white/18 px-2 py-1 text-[11px] font-bold text-white backdrop-blur-xs"
            >
              <LocationPinIcon className="h-3 w-3 shrink-0 text-white" />
              <span>{copy.cityBadge}</span>
            </span>

            {tapHint && (
              <span
                data-testid="logo-secret-tap-hint"
                dir="ltr"
                className="pointer-events-none absolute -bottom-4 start-1 z-50 rounded-full bg-[#1C1C1C] px-2 py-0.5 font-mono text-[10px] font-bold text-white shadow-sm tabular-nums"
              >
                {tapHint}
              </span>
            )}
          </div>

          <div
            role="group"
            aria-label={t.profile.languageSection}
            data-testid="hub-lang-switcher"
            className="inline-flex shrink-0 items-center rounded-full border border-white/25 bg-white/16 p-0.5 backdrop-blur-xs"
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
                  className={`min-h-[28px] cursor-pointer rounded-full px-2 text-[11px] font-bold whitespace-nowrap transition-colors active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-white sm:px-2.5 ${
                    active
                      ? 'bg-white text-[#0B875B] shadow-xs'
                      : 'text-white/90 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* 2. COMPACT SEARCH BAR + 1-ROW FILTER PILLS */}
      <div className="relative z-20 mx-auto w-full max-w-[440px] shrink-0 space-y-1.5 px-3.5 pt-2">
        <form onSubmit={handleSearchSubmit} className="relative flex items-center">
          <Search
            className="pointer-events-none absolute start-3.5 h-4 w-4 text-[#0B875B]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={copy.searchPlaceholder}
            data-testid="hub-search-input-mobile"
            className="h-9 w-full rounded-full border border-[#0B875B]/18 bg-white/95 ps-10 pe-16 text-xs font-medium text-[#1C1C1C] shadow-[0_2px_10px_rgba(11,135,91,0.08)] placeholder:text-[#6E6E6E] focus:border-[#0B875B] focus:outline-none focus:ring-2 focus:ring-[#0B875B]/20"
          />
          {searchQuery.trim().length > 0 && (
            <div className="absolute end-1.5 flex items-center gap-1">
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[#5A5A5A] hover:bg-[#E3F6EC]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="submit"
                data-testid="hub-search-submit-mobile"
                className="h-7 cursor-pointer rounded-full bg-[#0B875B] px-2.5 text-[11px] font-bold text-white"
              >
                {copy.searchAction}
              </button>
            </div>
          )}
        </form>

        <div
          role="tablist"
          aria-label="Department filters"
          data-testid="hub-filter-strip-mobile"
          className="no-scrollbar relative z-20 mb-2 flex h-9 min-h-[36px] shrink-0 items-center justify-center gap-1.5 overflow-x-auto"
        >
          <button
            type="button"
            role="tab"
            aria-selected={filterMode === 'all'}
            data-testid="hub-filter-all-mobile"
            onClick={() => setFilterMode('all')}
            className={`h-7 shrink-0 cursor-pointer rounded-full px-3 text-[11.5px] font-bold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B875B] ${
              filterMode === 'all'
                ? 'bg-[#0B875B] text-white shadow-xs'
                : 'border border-[#0B875B]/18 bg-white/95 text-[#1C1C1C] hover:border-[#0B875B]'
            }`}
          >
            {copy.filterAll}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={filterMode === 'open'}
            data-testid="hub-filter-open-mobile"
            onClick={() => setFilterMode('open')}
            className={`h-7 shrink-0 cursor-pointer rounded-full px-3 text-[11.5px] font-bold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B875B] ${
              filterMode === 'open'
                ? 'bg-[#0B875B] text-white shadow-xs'
                : 'border border-[#0B875B]/18 bg-white/95 text-[#1C1C1C] hover:border-[#0B875B]'
            }`}
          >
            {copy.filterOpen}
          </button>

          <button
            type="button"
            data-testid="hub-filter-bazaar-proof"
            onClick={() => setBazaarProofOpen(true)}
            className="inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-full border border-[#F59E0B]/55 bg-[#FEF3C7]/85 px-3 text-[11.5px] font-extrabold whitespace-nowrap text-[#78350F] transition-colors hover:bg-[#FDE68A] active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B875B]"
          >
            <BazaarScaleIcon className="h-3.5 w-3.5 shrink-0 text-[#0B875B]" />
            <span>{copy.bazaarProofPill}</span>
          </button>
        </div>
      </div>

      {/* 3. FULL-SCREEN 12-DEPARTMENT CIRCULAR BUBBLE CONSTELLATION (LOCKED LTR, ZERO OVERLAP, ZERO CLIPPING) */}
      <main
        dir="ltr"
        data-testid="radial-orbit-stage"
        className="relative mx-auto w-full max-w-[420px] flex-1 overflow-visible"
      >
        {/* Soft concentric emerald orbit rings behind the center logo */}
        <div
          aria-hidden="true"
          style={{
            top: `${CENTER_LOGO_TOP_PCT}%`,
            left: `${CENTER_LOGO_LEFT_PCT}%`,
            transform: 'translate(-50%, -50%)',
          }}
          className="pointer-events-none absolute h-[200px] w-[200px] rounded-full border border-[#0B875B]/12 sm:h-[224px] sm:w-[224px]"
        />
        <div
          aria-hidden="true"
          style={{
            top: `${CENTER_LOGO_TOP_PCT}%`,
            left: `${CENTER_LOGO_LEFT_PCT}%`,
            transform: 'translate(-50%, -50%)',
          }}
          className="pointer-events-none absolute h-[300px] w-[300px] rounded-full border border-[#0B875B]/12 sm:h-[330px] sm:w-[330px]"
        />

        {/* Animated emerald pulse ring behind center Suppermart logo */}
        <div
          aria-hidden="true"
          style={{
            top: `${CENTER_LOGO_TOP_PCT}%`,
            left: `${CENTER_LOGO_LEFT_PCT}%`,
          }}
          className="animate-center-pulse-ring pointer-events-none absolute z-[5] h-[62px] w-[62px] rounded-full border-2 border-[#0B875B]/40 bg-[#0B875B]/10 motion-reduce:hidden"
        />

        {/* COMPACT CENTER SUPPERMART LOGO (58x58 — smaller than every department circle) */}
        <div
          data-testid="hub-center-logo"
          style={{
            top: `${CENTER_LOGO_TOP_PCT}%`,
            left: `${CENTER_LOGO_LEFT_PCT}%`,
            transform: 'translate(-50%, -50%)',
          }}
          className={`pointer-events-none absolute z-10 flex h-[58px] w-[58px] items-center justify-center overflow-hidden rounded-full border-[3px] border-white bg-[#0B875B] shadow-[0_10px_24px_rgba(11,135,91,0.34)] transition-all duration-[280ms] motion-reduce:transition-none ${
            exiting ? 'scale-75 opacity-0' : 'opacity-100'
          }`}
        >
          <img
            src={logoIconUrl?.trim() || APP_CONFIG.logoUrl}
            alt={APP_CONFIG.brandName}
            className="h-full w-full object-cover"
          />
        </div>

        {/* ALL 12 DEPARTMENT BUBBLES (BIGGER THAN CENTER LOGO, #0B875B GREEN RING, POP-IN + GENTLE FLOAT) */}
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
                transform: 'translate(-50%, -50%)',
                animationDelay: `${index * 40}ms`,
              }}
              className={`animate-bubble-pop-in absolute motion-reduce:animate-none ${
                isSelected
                  ? 'z-40'
                  : isGrocery
                    ? 'z-30'
                    : spec.tier === 'inner'
                      ? 'z-20'
                      : 'z-10'
              }`}
            >
              <button
                type="button"
                data-testid={`hub-dept-${dept.id}`}
                data-dept-tier={spec.tier}
                data-dept-active={dept.isActive ? 'true' : 'false'}
                onClick={() => triggerDepartmentLaunch(dept)}
                className={`group relative flex cursor-pointer flex-col items-center transition-all duration-[280ms] ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B875B] motion-reduce:transition-none ${
                  isSelected
                    ? 'z-30 scale-125'
                    : isOtherExiting
                      ? 'pointer-events-none scale-75 opacity-0'
                      : isFiltered && !isMatched
                        ? 'scale-90 opacity-25'
                        : 'opacity-100'
                }`}
              >
                <div
                  style={{
                    animationDuration: `${spec.floatDurationSec}s`,
                    animationDelay: `${spec.floatDelaySec}s`,
                  }}
                  className={`relative flex flex-col items-center ${exiting ? '' : floatClass} motion-reduce:animate-none`}
                >
                  {isGrocery && (
                    <span
                      dir="auto"
                      data-testid="hub-grocery-open-badge"
                      className="absolute -top-3 left-1/2 z-30 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#0B875B] px-2 py-0.5 text-[9px] font-extrabold text-white shadow-xs ring-2 ring-white"
                    >
                      {t.hub.openBadge}
                    </span>
                  )}

                  <div className="relative flex items-center justify-center">
                    <span
                      data-testid={`hub-dept-circle-${dept.id}`}
                      className={`relative flex items-center justify-center overflow-hidden rounded-full border-[2.5px] border-[#0B875B] bg-white shadow-[0_6px_16px_rgba(11,135,91,0.14)] transition-transform duration-150 group-hover:scale-105 group-active:scale-95 ${circleSizeClasses} ${
                        isGrocery ? 'ring-2 ring-[#0B875B]/25' : ''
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
                        className="h-[86%] w-[86%] rounded-full object-contain"
                      />
                    </span>

                    {!isGrocery && !dept.isActive && (
                      <span
                        dir="auto"
                        data-testid={`hub-soon-badge-${dept.id}`}
                        className="absolute -bottom-1 left-1/2 z-30 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#F59E0B] px-1.5 py-0.5 text-[8px] font-extrabold leading-none text-white ring-1 ring-white shadow-2xs"
                      >
                        {copy.soonBadge}
                      </span>
                    )}
                  </div>

                  <span
                    dir="auto"
                    className={`relative z-20 mt-0.5 rounded-full bg-white/95 px-1.5 py-0.5 text-center font-display text-[10.5px] font-bold leading-tight whitespace-nowrap shadow-[0_1px_4px_rgba(28,28,28,0.07)] ${
                      isGrocery ? 'text-[#0B875B]' : 'text-[#1C1C1C]'
                    }`}
                  >
                    {label}
                  </span>
                </div>
              </button>
            </div>
          );
        })}
      </main>

      {/* BAZAAR PRICE PROOF BOTTOM SHEET / POPUP (Opens ONLY on tapping "بەراوردی بازاڕ", takes ZERO height on Main Hub) */}
      {bazaarProofOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="hub-bazaar-proof-title"
          data-testid="hub-bazaar-proof-modal"
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#1C1C1C]/55 p-3 backdrop-blur-xs sm:items-center sm:p-4"
          onClick={() => setBazaarProofOpen(false)}
        >
          <div
            className="max-h-[86dvh] w-full max-w-md overflow-y-auto rounded-3xl border border-[#1C1C1C]/10 bg-[#FBF9F4] p-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2
                id="hub-bazaar-proof-title"
                className="font-display text-base font-extrabold text-[#1C1C1C]"
              >
                {copy.bazaarProofTitle}
              </h2>
              <button
                type="button"
                data-testid="hub-bazaar-proof-close"
                aria-label={copy.notifyClose}
                onClick={() => setBazaarProofOpen(false)}
                className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-white text-[#5A5A5A] ring-1 ring-[#1C1C1C]/10 hover:text-[#1C1C1C]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <HomePriceProofCard
              liveProducts={products}
              language={language}
              onOrderNow={handleLaunchGroceryDirect}
            />
          </div>
        </div>
      )}

      {/* COMING SOON + 2,500 IQD CASH BANK NOTIFY MODAL */}
      {comingSoonDept && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="coming-soon-dept-title"
          data-testid="hub-coming-soon-modal"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1C1C]/55 p-4 backdrop-blur-xs"
          onClick={() => setComingSoonDept(null)}
        >
          <div
            className="w-full max-w-sm overflow-hidden rounded-3xl border border-[#1C1C1C]/10 bg-white p-5 text-center shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-end">
              <button
                type="button"
                aria-label={copy.notifyClose}
                onClick={() => setComingSoonDept(null)}
                className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-[#FBF9F4] text-[#5A5A5A] hover:text-[#1C1C1C]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="mx-auto -mt-2 mb-3 flex h-24 w-24 items-center justify-center overflow-hidden rounded-full border-[3px] border-[#2E6F40] bg-[#FBF9F4] shadow-md">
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

            <div className="inline-flex items-center gap-1 rounded-full bg-[#E9C46A]/45 px-3 py-1 text-[11px] font-extrabold text-[#1C1C1C]">
              <CrownVipSvg className="h-3.5 w-3.5 text-[#2E6F40]" />
              <span>{copy.comingSoonTitle}</span>
            </div>

            <h2
              id="coming-soon-dept-title"
              className="mt-2 font-display text-xl font-extrabold text-[#1C1C1C]"
            >
              {getDepartmentLabel(comingSoonDept, language)}
            </h2>

            <p className="mt-1.5 text-xs leading-relaxed text-[#4A4A4A] sm:text-sm">
              {copy.comingSoonSubtitle}
            </p>

            {notifiedDepts[comingSoonDept.id] ? (
              <div
                data-testid="hub-notify-success"
                className="mt-4 flex flex-col items-center gap-2 rounded-2xl border border-[#2E6F40]/20 bg-[#FBF9F4] p-3.5 text-[#1C1C1C]"
              >
                <CheckCircle2 className="h-6 w-6 text-[#2E6F40]" aria-hidden="true" />
                <p className="text-xs font-bold leading-snug">{copy.notifySuccess}</p>
                <button
                  type="button"
                  onClick={() => setComingSoonDept(null)}
                  className="mt-1 min-h-[44px] cursor-pointer rounded-full bg-[#2E6F40] px-5 text-xs font-bold text-white"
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
                  className="h-11 w-full rounded-xl border border-[#1C1C1C]/15 bg-[#FBF9F4] px-3.5 text-center text-sm font-semibold text-[#1C1C1C] placeholder:text-[#6E6E6E] focus:border-[#2E6F40] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2E6F40]/20"
                />
                <button
                  type="submit"
                  data-testid="hub-notify-submit-btn"
                  className="flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#2E6F40] px-4 text-xs font-extrabold text-white transition-colors hover:bg-[#245A33] active:scale-[0.98] sm:text-sm"
                >
                  <Gift className="h-4 w-4 shrink-0 text-[#E9C46A]" aria-hidden="true" />
                  <span>{copy.notifyCta}</span>
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
