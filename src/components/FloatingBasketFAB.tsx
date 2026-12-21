import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { APP_CONFIG } from '../config/appConfig';
import { useCartContext } from '../context/CartContext';
import { formatIqd } from '../i18n/format';
import type { TranslationDictionary } from '../i18n/translations';
import type { AppView, DepartmentId, Language } from '../types/grocery';
import { RollingCounter } from './ui/TactileControls';
import {
  FLOATING_BASKET_FAB_ID,
  prefersReducedMotion,
  shouldShowFloatingBasketFAB,
} from '../utils/flyToBasket';

interface FloatingBasketFABProps {
  t: TranslationDictionary;
  language?: Language;
  activeDepartment: DepartmentId | null;
  activeView?: AppView;
  hasActiveCategoryOrFilter?: boolean;
  isSplashVisible?: boolean;
  isOnboardingVisible?: boolean;
  isCartOpen: boolean;
  isCheckoutOpen?: boolean;
  isAdminRoute?: boolean;
  isDriverRoute?: boolean;
  allowOnHome?: boolean;
  logoIconUrl?: string;
  onOpenCart: () => void;
}

interface LandingPop {
  id: number;
}

/**
 * 5 clean geometric radial SVG tick lines (ZERO star/AI sparkle shapes)
 * fired around the Floating Basket pill on Stage-3 landing.
 */
function GeometricLandingTicks({ popId }: { popId: number }) {
  return (
    <svg
      key={`ticks-${popId}`}
      viewBox="0 0 64 40"
      aria-hidden="true"
      className="animate-basket-tick-burst pointer-events-none absolute -top-5 start-1/2 z-50 h-8 w-14 -translate-x-1/2 overflow-visible"
    >
      <line x1="12" y1="24" x2="5" y2="17" stroke="#F59E0B" strokeWidth="2.2" strokeLinecap="round" />
      <line x1="22" y1="15" x2="18" y2="6" stroke="#0B875B" strokeWidth="2.2" strokeLinecap="round" />
      <line x1="32" y1="12" x2="32" y2="2" stroke="#F59E0B" strokeWidth="2.4" strokeLinecap="round" />
      <line x1="42" y1="15" x2="46" y2="6" stroke="#0B875B" strokeWidth="2.2" strokeLinecap="round" />
      <line x1="52" y1="24" x2="59" y2="17" stroke="#F59E0B" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

export function FloatingBasketFAB({
  t,
  language = 'ku',
  activeDepartment,
  activeView = 'market',
  hasActiveCategoryOrFilter = false,
  isSplashVisible = false,
  isOnboardingVisible = false,
  isCartOpen,
  isCheckoutOpen = false,
  isAdminRoute = false,
  isDriverRoute = false,
  logoIconUrl,
  onOpenCart,
}: FloatingBasketFABProps) {
  const { itemCount, summary } = useCartContext();
  const [springing, setSpringing] = useState(false);
  const [landingPops, setLandingPops] = useState<LandingPop[]>([]);
  const popIdRef = useRef(0);
  const springTimerRef = useRef<number | null>(null);
  const prevCountRef = useRef<number>(itemCount);

  const triggerLandingFeedback = () => {
    if (prefersReducedMotion()) return;

    setSpringing(false);
    window.requestAnimationFrame(() => {
      setSpringing(true);
    });
    if (springTimerRef.current !== null) {
      window.clearTimeout(springTimerRef.current);
    }
    springTimerRef.current = window.setTimeout(() => {
      setSpringing(false);
      springTimerRef.current = null;
    }, 390);

    const nextId = ++popIdRef.current;
    setLandingPops((prev) => [...prev.slice(-3), { id: nextId }]);
    window.setTimeout(() => {
      setLandingPops((prev) => prev.filter((item) => item.id !== nextId));
    }, 480);
  };

  useEffect(() => {
    const onLand = () => {
      triggerLandingFeedback();
    };
    window.addEventListener('suppermart:basket-land', onLand);
    return () => {
      window.removeEventListener('suppermart:basket-land', onLand);
      if (springTimerRef.current !== null) {
        window.clearTimeout(springTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    prevCountRef.current = itemCount;
  }, [itemCount]);

  const visible = shouldShowFloatingBasketFAB({
    isAdminRoute,
    isDriverRoute,
    isSplashVisible,
    isOnboardingVisible,
    isCartOpen,
    isCheckoutOpen,
    activeDepartment,
    activeView,
    hasActiveCategoryOrFilter,
    totalItems: itemCount,
  });

  if (!visible) {
    return null;
  }

  const resolvedLogo = logoIconUrl?.trim() || APP_CONFIG.logoUrl;

  const fabNode = (
    <div className="pointer-events-none fixed bottom-[calc(82px+env(safe-area-inset-bottom))] end-3.5 z-40 md:bottom-6 md:end-6">
      {/* Stage-3 Landing Feedback: Golden-Amber #F59E0B "+1" floating up 28px + 5 geometric SVG ticks */}
      {landingPops.map((pop) => (
        <div key={pop.id} aria-hidden="true">
          <GeometricLandingTicks popId={pop.id} />
          <span
            data-testid="floating-basket-plus-one"
            className="animate-wheat-plus-one pointer-events-none absolute -top-3 start-4 z-50 rounded-full bg-[#F59E0B] px-2 py-0.5 font-display text-[11px] font-black leading-none text-white shadow-sm ring-1 ring-white"
          >
            +1
          </span>
        </div>
      ))}

      {/* Compact Emerald Floating Basket Pill (h-9 px-3, NO "Basket" word, zero navbar collision) */}
      <button
        id={FLOATING_BASKET_FAB_ID}
        type="button"
        data-testid="floating-cart-fab"
        aria-label={`${t.nav.cart} (${itemCount})`}
        onClick={onOpenCart}
        className={`pointer-events-auto flex h-9 cursor-pointer items-center gap-2 rounded-full border-[1.5px] border-white bg-[#0B875B] px-3 text-white shadow-[0_8px_20px_rgba(11,135,91,0.3)] transition-transform duration-150 hover:bg-[#096E4A] active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B875B] motion-reduce:transition-none ${
          springing ? 'animate-kinetic-basket-spring' : ''
        }`}
      >
        <span className="relative flex h-6 w-6 shrink-0 items-center justify-center">
          <span className="flex h-6 w-6 items-center justify-center overflow-hidden rounded-full bg-white p-0.5 shadow-2xs">
            <img
              src={resolvedLogo}
              alt={APP_CONFIG.brandName}
              data-testid="floating-cart-logo"
              className="h-5 w-5 rounded-full object-contain"
            />
          </span>
          <span
            data-testid="floating-cart-count"
            className={`absolute -end-1.5 -top-1.5 z-10 flex h-4 min-w-[16px] items-center justify-center rounded-full border border-[#0B875B] bg-[#C81E3A] px-1 text-[9.5px] font-black leading-none text-white shadow-xs ${
              springing ? 'animate-basket-count-pop' : ''
            }`}
          >
            <RollingCounter value={itemCount} maxDisplay={99} />
          </span>
        </span>

        <span
          dir="ltr"
          data-testid="floating-cart-total"
          className="font-display text-[11.5px] font-black leading-none whitespace-nowrap text-white tabular-nums sm:text-xs"
        >
          {formatIqd(summary.subtotal, language)}
        </span>
      </button>
    </div>
  );

  if (typeof document === 'undefined') {
    return fabNode;
  }

  return createPortal(fabNode, document.body);
}
