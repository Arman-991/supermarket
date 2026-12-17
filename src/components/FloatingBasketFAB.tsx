import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronRight } from 'lucide-react';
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

const SUMMARY_COPY: Record<
  Language,
  { saving: string; items: string; viewCart: string }
> = {
  ku: { saving: 'پاشەکەوت', items: 'کاڵا', viewCart: 'سەبەتە' },
  ar: { saving: 'توفير', items: 'منتج', viewCart: 'السلة' },
  en: { saving: 'Saving', items: 'items', viewCart: 'Cart' },
};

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
  const [bouncing, setBouncing] = useState(false);
  const prevCountRef = useRef<number>(itemCount);

  useEffect(() => {
    const prev = prevCountRef.current;
    prevCountRef.current = itemCount;
    if (itemCount > prev) {
      setBouncing(true);
      const timer = window.setTimeout(() => setBouncing(false), 320);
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

  const sc = SUMMARY_COPY[language] ?? SUMMARY_COPY.ku;
  const resolvedLogo = logoIconUrl?.trim() || APP_CONFIG.logoUrl;

  const fabNode = (
    <button
      id={FLOATING_BASKET_FAB_ID}
      type="button"
      data-testid="floating-cart-fab"
      aria-label={`${t.nav.cart} (${itemCount})`}
      onClick={onOpenCart}
      className={`fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom))] end-3 z-50 flex min-h-[54px] max-w-[calc(100vw-24px)] cursor-pointer items-center gap-2.5 rounded-full border-2 border-white bg-[#059669] pe-3.5 ps-2 py-1.5 text-white shadow-xl shadow-emerald-700/30 transition-all hover:bg-emerald-700 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#059669] md:bottom-6 md:end-6 ${
        bouncing ? 'animate-basket-catch' : ''
      }`}
    >
      {/* Suppermart Logo Avatar + Unclipped Red Count Badge */}
      <span className="relative flex h-11 w-11 shrink-0 items-center justify-center">
        <span className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-full border-2 border-white/95 bg-white shadow-sm">
          <img
            src={resolvedLogo}
            alt={APP_CONFIG.brandName}
            data-testid="floating-cart-logo"
            className="h-full w-full object-cover"
          />
        </span>
        <span
          data-testid="floating-cart-count"
          className={`absolute -end-1 -top-1 z-10 flex h-5 min-w-[20px] items-center justify-center rounded-full border-2 border-[#059669] bg-red-600 px-1 text-[11px] font-extrabold text-white shadow-sm tabular-nums ${
            bouncing ? 'animate-basket-count-pop' : ''
          }`}
        >
          {itemCount}
        </span>
      </span>

      {/* Live IQD Subtotal Pill */}
      <div className="min-w-0 text-start">
        <p className="truncate font-display text-sm font-black leading-tight text-white tabular-nums">
          {formatIqd(summary.subtotal, language)}
        </p>
        {summary.totalSavings > 0 ? (
          <p className="truncate text-[10px] font-bold text-amber-200 tabular-nums">
            {sc.saving}: {formatIqd(summary.totalSavings, language)}
          </p>
        ) : (
          <p className="truncate text-[10px] font-semibold text-emerald-100 tabular-nums">
            {itemCount} {sc.items}
          </p>
        )}
      </div>

      <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-white/18 px-2.5 py-1 text-[11px] font-extrabold text-white">
        <span>{sc.viewCart}</span>
        <ChevronRight className="h-3.5 w-3.5 shrink-0 rtl:rotate-180" aria-hidden="true" />
      </span>
    </button>
  );

  if (typeof document === 'undefined') {
    return fabNode;
  }

  return createPortal(fabNode, document.body);
}
