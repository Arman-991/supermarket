import { useEffect, useRef, useState, type ReactNode } from 'react';
import { APP_CONFIG } from '../config/appConfig';
import type { TranslationDictionary } from '../i18n/translations';
import type { AppView, Language } from '../types/grocery';
import { RollingCounter } from './ui/TactileControls';

export type BottomNavTab = 'market' | 'orders' | 'hub' | 'cart' | 'profile';

export interface BottomNavProps {
  t: TranslationDictionary;
  language?: Language;
  activeView: AppView;
  isHubActive?: boolean;
  isCartOpen?: boolean;
  cartCount?: number;
  hasActiveOrder: boolean;
  logoIconUrl?: string;
  /** Enables dark frosted glass variant exclusively inside Dark Restaurants. */
  darkMode?: boolean;
  onSelectTab: (tab: BottomNavTab) => void;
}

const SHORT_LABELS: Record<
  Language,
  { home: string; orders: string; cart: string; profile: string; allDepartments: string }
> = {
  ku: {
    home: 'سەرەکی',
    orders: 'داواکاری',
    cart: 'سەبەتە',
    profile: 'پڕۆفایل',
    allDepartments: 'هەموو بەشەکان',
  },
  ar: {
    home: 'الرئيسية',
    orders: 'طلباتي',
    cart: 'السلة',
    profile: 'حسابي',
    allDepartments: 'جميع الأقسام',
  },
  en: {
    home: 'Home',
    orders: 'Orders',
    cart: 'Cart',
    profile: 'Profile',
    allDepartments: 'All Departments',
  },
};

function NavHomeSvg({ active }: { active: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={active ? 2.1 : 1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="h-[19px] w-[19px] shrink-0"
    >
      <path d="M3.5 10.8 12 4l8.5 6.8" />
      <path d="M6 9.5V19a1.5 1.5 0 0 0 1.5 1.5h9A1.5 1.5 0 0 0 18 19V9.5" />
      <path d="M10 20.5v-5.5a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v5.5" />
    </svg>
  );
}

function NavOrdersSvg({ active }: { active: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={active ? 2.1 : 1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="h-[19px] w-[19px] shrink-0"
    >
      <path d="M6 3.5h12a1 1 0 0 1 1 1v16l-2.5-1.6-2.5 1.6-2-1.6-2 1.6-2.5-1.6L5 20.5v-16a1 1 0 0 1 1-1Z" />
      <path d="M8.5 8.5h7" />
      <path d="M8.5 12.2h7" />
      <path d="M8.5 15.8h4.2" />
    </svg>
  );
}

function NavCartSvg({ active }: { active: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={active ? 2.1 : 1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="h-[19px] w-[19px] shrink-0"
    >
      <path d="M4.5 10.5h15l-1.4 8.2a1.8 1.8 0 0 1-1.8 1.5H7.7a1.8 1.8 0 0 1-1.8-1.5l-1.4-8.2Z" />
      <path d="M8.5 10.5 10.8 5" />
      <path d="M15.5 10.5 13.2 5" />
      <path d="M9.8 14.5v2.2M14.2 14.5v2.2" />
    </svg>
  );
}

function NavProfileSvg({ active }: { active: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={active ? 2.1 : 1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="h-[19px] w-[19px] shrink-0"
    >
      <circle cx="12" cy="8.2" r="3.6" />
      <path d="M5 19.5c.8-3.4 3.5-5.3 7-5.3s6.2 1.9 7 5.3" />
    </svg>
  );
}

/**
 * Detached Frosted-Green Sliding-Pill Bottom Navbar (Part 2 Signature Nav):
 * - 5 balanced slots: Home | Orders | [Raised Suppermart Logo Medallion] | Cart | Profile
 * - Inactive tabs show ONLY their monochrome SVG icon (44x44 touch target, aria-label set)
 * - Active tab smoothly expands a crisp solid white pill wrapping icon + short label
 * - Automatic dark frosted variant exclusively inside Dark Restaurants for >= 4.5:1 contrast
 * - Respects env(safe-area-inset-bottom) and prefers-reduced-motion
 */
export function BottomNav({
  t,
  language = 'ku',
  activeView,
  isHubActive = false,
  isCartOpen = false,
  cartCount = 0,
  hasActiveOrder,
  logoIconUrl,
  darkMode = false,
  onSelectTab,
}: BottomNavProps) {
  const [hubScale, setHubScale] = useState(1);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  const labels = SHORT_LABELS[language] ?? SHORT_LABELS.ku;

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
    const reduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (!reduced) {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      const start = performance.now();
      const duration = 260;
      const tick = (now: number) => {
        const p = Math.min(1, (now - start) / duration);
        const s = 1 - Math.sin(p * Math.PI) * 0.08;
        setHubScale(s);
        if (p < 1) {
          rafRef.current = window.requestAnimationFrame(tick);
        } else {
          rafRef.current = null;
          setHubScale(1);
        }
      };
      rafRef.current = window.requestAnimationFrame(tick);
    }

    onSelectTab('hub');
  };

  const renderTab = ({
    id,
    label,
    icon,
    badgeCount,
    showActiveDot,
  }: {
    id: Exclude<BottomNavTab, 'hub'>;
    label: string;
    icon: ReactNode;
    badgeCount?: number;
    showActiveDot?: boolean;
  }) => {
    const isActive =
      currentTab === id || (id === 'market' && currentTab === 'hub');

    const inactiveTextClass = darkMode
      ? 'text-[#E6EFEA]/85 hover:text-white'
      : 'text-[#14432E]/85 hover:text-[#0B875B]';

    const activePillClass = darkMode
      ? 'bg-white text-[#0B875B] px-3.5 shadow-[0_4px_14px_rgba(0,0,0,0.35)]'
      : 'bg-white text-[#0B875B] px-3.5 shadow-[0_3px_10px_rgba(11,135,91,0.14)]';

    const focusClass = darkMode
      ? 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white'
      : 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B875B]';

    return (
      <button
        key={id}
        type="button"
        data-testid={`bottom-nav-${id}`}
        data-active={isActive ? 'true' : 'false'}
        aria-label={label}
        aria-current={isActive ? 'page' : undefined}
        onClick={() => onSelectTab(id)}
        className={`relative inline-flex h-[42px] shrink-0 cursor-pointer items-center justify-center rounded-full transition-all duration-250 ease-out active:scale-95 motion-reduce:transition-none ${focusClass} ${
          isActive ? `${activePillClass} gap-1.5` : `w-11 ${inactiveTextClass}`
        }`}
      >
        <span className="relative inline-flex shrink-0 items-center justify-center">
          {icon}
          {typeof badgeCount === 'number' && badgeCount > 0 && (
            <span
              data-testid="bottom-nav-cart-badge"
              className={`absolute -end-2 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#C81E3A] px-1 text-[9px] font-extrabold leading-none text-white ring-2 ${
                isActive
                  ? 'ring-white'
                  : darkMode
                    ? 'ring-[#15201B]'
                    : 'ring-[#BCE3CE]'
              }`}
            >
              <RollingCounter value={badgeCount} maxDisplay={99} />
            </span>
          )}
          {showActiveDot && (
            <span
              data-testid="orders-active-status-dot"
              className="absolute -end-0.5 -top-0.5 h-2 w-2 rounded-full bg-[#0B875B] ring-2 ring-white"
              aria-hidden="true"
            />
          )}
        </span>

        {isActive && (
          <span
            data-testid={`bottom-nav-label-${id}`}
            className="whitespace-nowrap font-display text-xs font-extrabold leading-none tracking-tight"
          >
            {label}
          </span>
        )}
      </button>
    );
  };

  const capsuleThemeClass = darkMode
    ? 'bg-[#141F1A]/85 border-white/15 shadow-[0_12px_30px_rgba(0,0,0,0.55)]'
    : 'bg-[#BCE3CE]/82 border-white/85 shadow-[0_12px_30px_rgba(11,135,91,0.22),inset_0_1px_1px_rgba(255,255,255,0.9)]';

  return (
    <nav
      aria-label="Primary navigation"
      data-testid="mobile-bottom-nav"
      data-nav-theme={darkMode ? 'dark' : 'light'}
      className={`fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] inset-x-3.5 z-40 mx-auto h-[60px] max-w-[440px] rounded-full border px-2 backdrop-blur-xl ${capsuleThemeClass}`}
    >
      <div className="grid h-full grid-cols-[1fr_auto_1fr] items-center gap-1">
        <div className="flex min-w-0 items-center justify-evenly gap-0.5 sm:gap-1">
          {renderTab({
            id: 'market',
            label: labels.home || t.nav.market,
            icon: <NavHomeSvg active={currentTab === 'market'} />,
          })}

          {renderTab({
            id: 'orders',
            label: labels.orders || t.nav.orders,
            icon: <NavOrdersSvg active={currentTab === 'orders'} />,
            showActiveDot: hasActiveOrder,
          })}
        </div>

        {/* CENTER RAISED SUPPERMART MEDALLION */}
        <button
          type="button"
          data-testid="bottom-nav-hub"
          data-active={currentTab === 'hub' ? 'true' : 'false'}
          aria-current={currentTab === 'hub' ? 'page' : undefined}
          aria-label={labels.allDepartments}
          title={labels.allDepartments}
          onClick={handleCenterHubTap}
          className="relative flex shrink-0 cursor-pointer items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B875B]"
        >
          <span
            style={
              hubScale !== 1
                ? { transform: `scale(${hubScale.toFixed(3)})` }
                : undefined
            }
            className={`-mt-6 flex h-[54px] w-[54px] items-center justify-center overflow-hidden rounded-full border-[3px] border-white bg-[#0B875B] shadow-lg transition-transform duration-150 hover:scale-[1.03] active:scale-95 motion-reduce:transition-none ${
              currentTab === 'hub'
                ? 'ring-2 ring-[#0B875B]/45 ring-offset-2 ring-offset-white'
                : ''
            }`}
          >
            <img
              src={logoIconUrl?.trim() || APP_CONFIG.logoUrl}
              alt={APP_CONFIG.brandName}
              className="h-full w-full object-cover"
            />
          </span>
        </button>

        <div className="flex min-w-0 items-center justify-evenly gap-0.5 sm:gap-1">
          {renderTab({
            id: 'cart',
            label: labels.cart || t.nav.cart,
            icon: <NavCartSvg active={currentTab === 'cart'} />,
            badgeCount: cartCount,
          })}

          {renderTab({
            id: 'profile',
            label: labels.profile || t.nav.profile,
            icon: <NavProfileSvg active={currentTab === 'profile'} />,
          })}
        </div>
      </div>
    </nav>
  );
}
