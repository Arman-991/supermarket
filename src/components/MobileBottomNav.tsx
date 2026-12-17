import { ClipboardList, ShoppingBasket, Store, User } from 'lucide-react';
import { APP_CONFIG } from '../config/appConfig';
import type { TranslationDictionary } from '../i18n/translations';
import type { AppView, Language } from '../types/grocery';

export type BottomNavTab = 'market' | 'orders' | 'hub' | 'cart' | 'profile';

interface MobileBottomNavProps {
  t: TranslationDictionary;
  language?: Language;
  activeView: AppView;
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

export function MobileBottomNav({
  t,
  language = 'ku',
  activeView,
  isCartOpen = false,
  cartCount = 0,
  hasActiveOrder,
  logoIconUrl,
  onSelectTab,
}: MobileBottomNavProps) {
  const currentTab: BottomNavTab = isCartOpen
    ? 'cart'
    : activeView === 'orders'
      ? 'orders'
      : activeView === 'profile'
        ? 'profile'
        : 'market';

  const renderRegularTab = ({
    id,
    label,
    icon: Icon,
    badgeCount,
    showActiveDot,
  }: {
    id: Exclude<BottomNavTab, 'hub'>;
    label: string;
    icon: typeof Store;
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
        className="group relative flex min-w-0 flex-col items-center justify-center gap-0.5 px-1 transition-transform duration-150 active:scale-95 focus-visible:outline-none"
      >
        <span
          className={`relative inline-flex items-center justify-center rounded-full px-2.5 py-1 transition-all duration-200 ${
            isActive
              ? '-translate-y-1 scale-110 bg-emerald-50 text-[#059669]'
              : 'text-slate-500 group-hover:text-slate-800'
          }`}
        >
          <Icon
            className="h-5 w-5 shrink-0"
            strokeWidth={isActive ? 2.5 : 1.9}
            aria-hidden="true"
          />
          {typeof badgeCount === 'number' && badgeCount > 0 && (
            <span
              data-testid="bottom-nav-cart-badge"
              className="absolute -end-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-600 px-1 text-[9px] font-extrabold text-white ring-2 ring-white tabular-nums"
            >
              {badgeCount > 99 ? '99+' : badgeCount}
            </span>
          )}
          {showActiveDot && (
            <span
              data-testid="orders-active-status-dot"
              className="absolute end-1.5 top-0.5 h-2 w-2 rounded-full bg-emerald-600 ring-2 ring-white"
              aria-hidden="true"
            />
          )}
        </span>
        <span
          className={`w-full truncate text-center text-[10px] leading-tight transition-colors duration-200 ${
            isActive
              ? 'font-extrabold text-[#059669]'
              : 'font-semibold text-slate-500 group-hover:text-slate-800'
          }`}
        >
          {label}
        </span>
        {/* Animated emerald active glow pill */}
        <span
          aria-hidden="true"
          className={`h-1 rounded-full bg-[#059669] transition-all duration-200 ${
            isActive ? 'w-5 opacity-100' : 'w-0 opacity-0'
          }`}
        />
      </button>
    );
  };

  return (
    <nav
      aria-label="Primary navigation"
      data-testid="mobile-bottom-nav"
      className="safe-area-bottom fixed inset-x-0 bottom-0 z-40 w-full border-t border-emerald-100 bg-white/95 shadow-[0_-8px_30px_rgba(0,0,0,0.06)] backdrop-blur-md md:hidden"
    >
      <div className="grid h-16 grid-cols-5 items-center">
        {renderRegularTab({
          id: 'market',
          label: t.nav.market,
          icon: Store,
        })}

        {renderRegularTab({
          id: 'orders',
          label: t.nav.orders,
          icon: ClipboardList,
          showActiveDot: hasActiveOrder,
        })}

        {/* EXACT CENTER: Raised Circular Suppermart Main Hub Button */}
        <button
          type="button"
          data-testid="bottom-nav-hub"
          aria-label={HUB_LABEL[language] ?? HUB_LABEL.ku}
          onClick={() => onSelectTab('hub')}
          className="group relative flex flex-col items-center justify-center focus-visible:outline-none"
        >
          <span className="-mt-7 flex h-14 w-14 items-center justify-center overflow-hidden rounded-full border-4 border-white bg-[#059669] shadow-lg shadow-emerald-600/35 transition-transform duration-150 group-hover:scale-105 group-active:scale-90">
            <img
              src={logoIconUrl?.trim() || APP_CONFIG.logoUrl}
              alt={APP_CONFIG.brandName}
              className="h-full w-full object-cover"
            />
          </span>
          <span className="mt-0.5 truncate text-[10px] font-extrabold leading-tight text-[#059669]">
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
