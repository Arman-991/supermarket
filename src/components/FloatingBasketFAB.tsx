import { createPortal } from 'react-dom';
import { ShoppingBasket } from 'lucide-react';
import { useCartContext } from '../context/CartContext';
import type { TranslationDictionary } from '../i18n/translations';
import type { AppView, DepartmentId } from '../types/grocery';
import {
  FLOATING_BASKET_FAB_ID,
  shouldShowFloatingBasketFAB,
} from '../utils/flyToBasket';

interface FloatingBasketFABProps {
  t: TranslationDictionary;
  activeDepartment: DepartmentId | null;
  activeView?: AppView;
  hasActiveCategoryOrFilter?: boolean;
  isSplashVisible?: boolean;
  isOnboardingVisible?: boolean;
  isCartOpen: boolean;
  isCheckoutOpen?: boolean;
  isAdminRoute?: boolean;
  isDriverRoute?: boolean;
  onOpenCart: () => void;
}

export function FloatingBasketFAB({
  t,
  activeDepartment,
  activeView = 'market',
  hasActiveCategoryOrFilter = false,
  isSplashVisible = false,
  isOnboardingVisible = false,
  isCartOpen,
  isCheckoutOpen = false,
  isAdminRoute = false,
  isDriverRoute = false,
  onOpenCart,
}: FloatingBasketFABProps) {
  const { itemCount } = useCartContext();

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

  const fabNode = (
    <button
      id={FLOATING_BASKET_FAB_ID}
      type="button"
      data-testid="floating-cart-fab"
      aria-label={`${t.nav.cart} (${itemCount})`}
      onClick={onOpenCart}
      className="fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] end-4 z-50 flex h-14 w-14 cursor-pointer items-center justify-center rounded-full bg-gradient-to-br from-emerald-500 to-green-700 text-white shadow-[0_10px_28px_rgba(22,163,74,0.42)] ring-4 ring-white transition-transform hover:scale-105 active:scale-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 md:bottom-6 md:end-6"
    >
      <ShoppingBasket className="h-6 w-6 shrink-0" aria-hidden="true" />
      <span
        data-testid="floating-cart-count"
        className="absolute -end-1.5 -top-1.5 flex h-[24px] min-w-[24px] items-center justify-center rounded-full border-2 border-white bg-gray-900 px-1.5 text-xs font-extrabold text-white tabular-nums"
      >
        {itemCount}
      </span>
    </button>
  );

  if (typeof document === 'undefined') {
    return fabNode;
  }

  return createPortal(fabNode, document.body);
}
