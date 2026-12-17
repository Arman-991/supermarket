import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { APP_CONFIG } from '../config/appConfig';
import { useCartContext } from '../context/CartContext';
import { formatIqd } from '../i18n/format';
import type { TranslationDictionary } from '../i18n/translations';
import type { AppView, DepartmentId, Language } from '../types/grocery';
import {
  FLOATING_BASKET_FAB_ID,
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
  logoIconUrl?: string;
  onOpenCart: () => void;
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
  const [jiggling, setJiggling] = useState(false);
  const prevCountRef = useRef<number>(itemCount);

  useEffect(() => {
    const prev = prevCountRef.current;
    prevCountRef.current = itemCount;
    if (itemCount > prev) {
      setJiggling(true);
      const timer = window.setTimeout(() => setJiggling(false), 450);
      return () => window.clearTimeout(timer);
    }
    return undefined;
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
    <button
      id={FLOATING_BASKET_FAB_ID}
      type="button"
      data-testid="floating-cart-fab"
      aria-label={`${t.nav.cart} (${itemCount})`}
      onClick={onOpenCart}
      className={`fixed bottom-[calc(86px+env(safe-area-inset-bottom))] end-3.5 z-40 flex cursor-pointer items-center gap-2 rounded-full border-2 border-white bg-[#059669] px-3 py-1.5 text-white shadow-lg shadow-emerald-700/30 transition-transform hover:bg-emerald-700 active:scale-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#059669] md:bottom-6 md:end-6 ${
        jiggling ? 'animate-basket-jiggle' : ''
      }`}
    >
      {/* Compact Suppermart Logo Icon + Unclipped Red Count Badge */}
      <span className="relative flex h-7 w-7 shrink-0 items-center justify-center">
        <span className="flex h-7 w-7 items-center justify-center overflow-hidden rounded-full bg-white p-0.5 shadow-2xs">
          <img
            src={resolvedLogo}
            alt={APP_CONFIG.brandName}
            data-testid="floating-cart-logo"
            className="h-6 w-6 rounded-full object-contain"
          />
        </span>
        <span
          data-testid="floating-cart-count"
          className={`absolute -end-1.5 -top-1.5 z-10 flex h-4 min-w-[16px] items-center justify-center rounded-full border border-[#059669] bg-red-600 px-1 text-[10px] font-extrabold leading-none text-white shadow-xs tabular-nums ${
            jiggling ? 'animate-basket-count-pop' : ''
          }`}
        >
          {itemCount}
        </span>
      </span>

      {/* Formatted IQD Total ONLY — ZERO "Basket" / "سەبەتە" / "السلة" text */}
      <span
        data-testid="floating-cart-total"
        className="font-display text-xs font-black leading-none whitespace-nowrap text-white tabular-nums sm:text-sm"
      >
        {formatIqd(summary.subtotal, language)}
      </span>
    </button>
  );

  if (typeof document === 'undefined') {
    return fabNode;
  }

  return createPortal(fabNode, document.body);
}
