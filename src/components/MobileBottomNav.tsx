import { useEffect, useRef, useState } from 'react';
import { ClipboardList, Home, ShoppingBasket, User } from 'lucide-react';
import { APP_CONFIG } from '../config/appConfig';
import type { TranslationDictionary } from '../i18n/translations';
import type { AppView, Language } from '../types/grocery';

export type BottomNavTab = 'market' | 'orders' | 'hub' | 'cart' | 'profile';

interface MobileBottomNavProps {
  t: TranslationDictionary;
  language?: Language;
  activeView: AppView;
  isHubActive?: boolean;
  isCartOpen?: boolean;
  cartCount?: number;
  hasActiveOrder: boolean;
  logoIconUrl?: string;
  onSelectTab: (tab: BottomNavTab) => void;
}

const HUB_LABEL: Record<Language, string> = {
  ku: 'بەشەکان',
  ar: 'الأقسام',
  en: 'Main Hub',
};

const HOME_LABEL: Record<Language, string> = {
  ku: 'سەرەکی',
  ar: 'الرئيسية',
  en: 'Home',
};

export function MobileBottomNav({
  t,
  language = 'ku',
  activeView,
  isHubActive = false,
  isCartOpen = false,
  cartCount = 0,
  hasActiveOrder,
  logoIconUrl,
  onSelectTab,
}: MobileBottomNavProps) {
  const [wiggling, setWiggling] = useState(false);
  const wiggleTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (wiggleTimerRef.current !== null) {
        window.clearTimeout(wiggleTimerRef.current);
      }
    };
  }, []);

  const currentTab: BottomNavTab = isCartOpen
    ? 'cart'
    : isHubActive
      ? 'hub'
      : activeView === 'orders'
        ? 'orders'
        : activeView === 'profile'
          ? 'profile'
          : 'market';

  const handleCenterHubTap = () => {
    setWiggling(false);
    window.requestAnimationFrame(() => {
      setWiggling(true);
    });
    if (wiggleTimerRef.current !== null) {
      window.clearTimeout(wiggleTimerRef.current);
    }
    wiggleTimerRef.current = window.setTimeout(() => {
      setWiggling(false);
    }, 440);
    onSelectTab('hub');
  };

  const renderRegularTab = ({
    id,
    label,
    icon: Icon,
    badgeCount,
    showActiveDot,
  }: {
    id: Exclude<BottomNavTab, 'hub'>;
    label: string;
    icon: typeof Home;
    badgeCount?: number;
    showActiveDot?: boolean;
  }) => {
    const isActive = currentTab === id;
    return (
      <button
        key={id}
        type="button"
        data-testid={`bottom-nav-${id}`}
        aria-current={isActive ? 'page' : undefined}
        onClick={() => onSelectTab(id)}
        className="group relative flex min-w-0 flex-col items-center justify-center gap-0.5 px-1 transition-transform duration-150 active:scale-90 focus-visible:outline-none"
      >
        <span
          className={`relative inline-flex items-center justify-center rounded-full px-2.5 py-1 transition-colors duration-200 ${
            isActive
              ? 'animate-nav-icon-pop bg-white/85 text-[#059669] shadow-xs'
              : 'text-emerald-950/65 group-hover:text-emerald-900'
          }`}
        >
          <Icon
            className="h-[19px] w-[19px] shrink-0"
            strokeWidth={isActive ? 2.5 : 2}
            aria-hidden="true"
          />
          {typeof badgeCount === 'number' && badgeCount > 0 && (
            <span
              data-testid="bottom-nav-cart-badge"
              className="absolute -end-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-600 px-1 text-[9px] font-extrabold text-white ring-2 ring-emerald-50 tabular-nums"
            >
              {badgeCount > 99 ? '99+' : badgeCount}
            </span>
          )}
          {showActiveDot && (
            <span
              data-testid="orders-active-status-dot"
              className="absolute end-1.5 top-0.5 h-2 w-2 rounded-full bg-[#059669] ring-2 ring-white"
              aria-hidden="true"
            />
          )}
        </span>
        <span
          className={`w-full truncate text-center text-[10px] leading-tight transition-colors duration-200 ${
            isActive
              ? 'font-extrabold text-[#047857]'
              : 'font-semibold text-emerald-950/70 group-hover:text-emerald-950'
          }`}
        >
          {label}
        </span>
      </button>
    );
  };

  return (
    <nav
      aria-label="Primary navigation"
      data-testid="mobile-bottom-nav"
      className="fixed bottom-[calc(0.75rem+env(safe-area-inset-bottom))] inset-x-3.5 z-40 mx-auto h-[62px] max-w-[440px] rounded-full border border-emerald-300/70 bg-emerald-100/75 px-2.5 shadow-[0_12px_32px_rgba(5,150,105,0.20)] backdrop-blur-xl md:hidden"
    >
      <div className="grid h-full grid-cols-5 items-center">
        {renderRegularTab({
          id: 'market',
          label: HOME_LABEL[language] ?? t.nav.market,
          icon: Home,
        })}

        {renderRegularTab({
          id: 'orders',
          label: t.nav.orders,
          icon: ClipboardList,
          showActiveDot: hasActiveOrder,
        })}

        {/* EXACT CENTER: Raised Circular Suppermart Main Hub Button with Playful Wiggle */}
        <button
          type="button"
          data-testid="bottom-nav-hub"
          aria-current={currentTab === 'hub' ? 'page' : undefined}
          aria-label={HUB_LABEL[language] ?? HUB_LABEL.ku}
          onClick={handleCenterHubTap}
          className="group relative flex flex-col items-center justify-center focus-visible:outline-none"
        >
          <span
            className={`-mt-7 flex h-14 w-14 items-center justify-center overflow-hidden rounded-full border-[3.5px] border-white bg-[#059669] shadow-lg shadow-emerald-600/35 transition-transform duration-150 group-hover:scale-105 group-active:scale-90 ${
              wiggling ? 'animate-center-logo-wiggle' : ''
            } ${
              currentTab === 'hub'
                ? 'ring-2 ring-emerald-400/80 ring-offset-1 ring-offset-emerald-100'
                : ''
            }`}
          >
            <img
              src={logoIconUrl?.trim() || APP_CONFIG.logoUrl}
              alt={APP_CONFIG.brandName}
              className="h-full w-full object-cover"
            />
          </span>
          <span className="mt-0.5 truncate text-[10px] font-extrabold leading-tight text-[#047857]">
            {HUB_LABEL[language] ?? HUB_LABEL.ku}
          </span>
        </button>

        {renderRegularTab({
          id: 'cart',
          label: t.nav.cart,
          icon: ShoppingBasket,
          badgeCount: cartCount,
        })}

        {renderRegularTab({
          id: 'profile',
          label: t.nav.profile,
          icon: User,
        })}
      </div>
    </nav>
  );
}
