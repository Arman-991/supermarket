import { useEffect, useRef, useState, type ReactNode } from 'react';
import { APP_CONFIG } from '../config/appConfig';
import type { TranslationDictionary } from '../i18n/translations';
import type { AppView, Language } from '../types/grocery';
import { RollingCounter } from './ui/TactileControls';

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

function NavHomeSvg({ active }: { active: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={active ? 2.4 : 2}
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
      strokeWidth={active ? 2.4 : 2}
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
      strokeWidth={active ? 2.4 : 2}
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
      strokeWidth={active ? 2.4 : 2}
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
  const [hubTiltDeg, setHubTiltDeg] = useState(0);
  const [hubScale, setHubScale] = useState(1);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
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
      const duration = 420;
      const tick = (now: number) => {
        const p = Math.min(1, (now - start) / duration);
        const damping = 1 - p;
        const angle = Math.sin(p * Math.PI * 2.5) * damping * 13;
        const scale = 1 - Math.sin(p * Math.PI) * 0.08 * damping;
        setHubTiltDeg(angle);
        setHubScale(scale);
        if (p < 1) {
          rafRef.current = window.requestAnimationFrame(tick);
        } else {
          rafRef.current = null;
          setHubTiltDeg(0);
          setHubScale(1);
        }
      };
      rafRef.current = window.requestAnimationFrame(tick);
    }

    onSelectTab('hub');
  };

  const renderRegularTab = ({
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
    const isActive = currentTab === id;
    return (
      <button
        key={id}
        type="button"
        data-testid={`bottom-nav-${id}`}
        aria-current={isActive ? 'page' : undefined}
        onClick={() => onSelectTab(id)}
        className="group relative flex min-h-[48px] min-w-0 flex-col items-center justify-center gap-0.5 rounded-full px-1 transition-transform duration-150 active:scale-92 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#059669]"
      >
        <span
          className={`relative inline-flex items-center justify-center rounded-full px-3 py-1 transition-all duration-200 ${
            isActive
              ? 'sm-tactile-pill-active text-[#047857]'
              : 'text-[#162c24]/65 group-hover:text-[#047857]'
          }`}
        >
          {icon}
          {typeof badgeCount === 'number' && badgeCount > 0 && (
            <span
              data-testid="bottom-nav-cart-badge"
              className="absolute -end-1 -top-1 flex h-4 min-w-[17px] items-center justify-center rounded-full bg-[#dc2626] px-1 text-[9px] font-extrabold text-white ring-2 ring-emerald-50"
            >
              <RollingCounter value={badgeCount} maxDisplay={99} />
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
              : 'font-semibold text-[#162c24]/70 group-hover:text-[#162c24]'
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
      className="fixed bottom-[calc(0.75rem+env(safe-area-inset-bottom))] inset-x-3.5 z-40 mx-auto h-[64px] max-w-[440px] rounded-full border border-white/75 bg-emerald-100/80 px-2.5 shadow-[-4px_-4px_12px_rgba(255,255,255,0.8),0_12px_28px_rgba(5,150,105,0.22)] backdrop-blur-xl"
    >
      <div className="grid h-full grid-cols-5 items-center">
        {renderRegularTab({
          id: 'market',
          label: HOME_LABEL[language] ?? t.nav.market,
          icon: <NavHomeSvg active={currentTab === 'market'} />,
        })}

        {renderRegularTab({
          id: 'orders',
          label: t.nav.orders,
          icon: <NavOrdersSvg active={currentTab === 'orders'} />,
          showActiveDot: hasActiveOrder,
        })}

        {/* EXACT CENTER: Raised Circular Suppermart Main Hub Medallion */}
        <button
          type="button"
          data-testid="bottom-nav-hub"
          aria-current={currentTab === 'hub' ? 'page' : undefined}
          aria-label={HUB_LABEL[language] ?? HUB_LABEL.ku}
          onClick={handleCenterHubTap}
          className="group relative flex flex-col items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#059669]"
        >
          <span
            style={
              hubTiltDeg !== 0 || hubScale !== 1
                ? {
                    transform: `rotate(${hubTiltDeg.toFixed(1)}deg) scale(${hubScale.toFixed(3)})`,
                  }
                : undefined
            }
            className={`-mt-7 flex h-[58px] w-[58px] items-center justify-center overflow-hidden rounded-full border-[3.5px] border-white/95 bg-gradient-to-br from-emerald-500 to-[#047857] shadow-[0_10px_22px_rgba(5,150,105,0.38),inset_2px_2px_4px_rgba(255,255,255,0.35)] transition-transform duration-150 group-hover:scale-105 group-active:scale-92 ${
              currentTab === 'hub'
                ? 'ring-2 ring-emerald-400/85 ring-offset-1 ring-offset-emerald-100'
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
          icon: <NavCartSvg active={currentTab === 'cart'} />,
          badgeCount: cartCount,
        })}

        {renderRegularTab({
          id: 'profile',
          label: t.nav.profile,
          icon: <NavProfileSvg active={currentTab === 'profile'} />,
        })}
      </div>
    </nav>
  );
}
