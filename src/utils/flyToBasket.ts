import type { DepartmentId } from '../types/grocery';

export interface Point2D {
  x: number;
  y: number;
}

export interface FloatingBasketVisibilityInput {
  isAdminRoute: boolean;
  isCartOpen: boolean;
  isCheckoutOpen?: boolean;
  activeDepartment: DepartmentId | null;
  totalItems: number;
}

export const FLOATING_BASKET_FAB_ID = 'floating-basket-fab';
export const BOTTOM_FLOATING_BASKET_ID = FLOATING_BASKET_FAB_ID;
export const TOP_HEADER_BASKET_ID = 'top-header-basket';

export const FLY_DURATION_MS = 500;
export const FLY_ARC_LIFT_PX = 110;
export const FLY_SCALE_START = 1.1;
export const FLY_SCALE_END = 0.32;
export const FLY_THUMB_SIZE_PX = 48; // w-12 h-12

const activeBounceTimers = new WeakMap<HTMLElement, number>();

/**
 * Pure visibility rule for the root-level FloatingBasketFAB:
 * - Hidden ONLY on `/admin`, Checkout, and while the Cart drawer is open.
 * - Visible on ALL 6 department pages (`grocery`, `food-restaurants`, `clothes`,
 *   `cosmetics`, `home`, `electronics`).
 * - Visible on the Radial Hub (`activeDepartment === null`) whenever `totalItems > 0`.
 */
export function shouldShowFloatingBasketFAB({
  isAdminRoute,
  isCartOpen,
  isCheckoutOpen = false,
  activeDepartment,
  totalItems,
}: FloatingBasketVisibilityInput): boolean {
  if (isAdminRoute || isCartOpen || isCheckoutOpen) {
    return false;
  }
  if (activeDepartment !== null) {
    return true;
  }
  return totalItems > 0;
}

/**
 * Pure quadratic Bézier interpolation:
 * B(t) = (1 - t)^2 * P0 + 2(1 - t)t * P1 + t^2 * P2
 */
export function computeQuadraticBezierPoint(
  t: number,
  p0: Point2D,
  p1: Point2D,
  p2: Point2D
): Point2D {
  const clampedT = Math.max(0, Math.min(1, t));
  const inv = 1 - clampedT;
  const invSq = inv * inv;
  const tSq = clampedT * clampedT;
  const mid = 2 * inv * clampedT;

  return {
    x: invSq * p0.x + mid * p1.x + tSq * p2.x,
    y: invSq * p0.y + mid * p1.y + tSq * p2.y,
  };
}

/**
 * Computes the upward-arcing control point for the parabolic jump:
 * controlY = Math.min(start.y, end.y) - 110
 */
export function computeFlightArcControlPoint(
  start: Point2D,
  end: Point2D
): Point2D {
  const dx = end.x - start.x;
  const ctrlX = start.x + dx * 0.45;
  const ctrlY = Math.min(start.y, end.y) - FLY_ARC_LIFT_PX;
  return { x: ctrlX, y: ctrlY };
}

/**
 * Smooth ease-in-out curve that lifts gently out of the tapped item and
 * accelerates smoothly into the floating basket.
 */
export function easeFlightProgress(rawT: number): number {
  const t = Math.max(0, Math.min(1, rawT));
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

/**
 * Computes scale (1.1 -> 0.32) and opacity for a given normalized progress.
 */
export function computeFlightVisualState(
  rawT: number,
  easedT: number
): { scale: number; opacity: number } {
  const clampedRaw = Math.max(0, Math.min(1, rawT));
  const clampedEased = Math.max(0, Math.min(1, easedT));
  const scale = FLY_SCALE_START - (FLY_SCALE_START - FLY_SCALE_END) * clampedEased;
  const opacity =
    clampedRaw < 0.78
      ? 1
      : Math.max(0.25, 1 - ((clampedRaw - 0.78) / 0.22) * 0.75);
  return { scale, opacity };
}

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function replayCssClass(
  el: HTMLElement | null,
  className: string,
  durationMs: number
): void {
  if (!el) return;
  const prevTimer = activeBounceTimers.get(el);
  if (prevTimer !== undefined) {
    window.clearTimeout(prevTimer);
  }
  el.classList.remove(className);
  // Force reflow so rapid consecutive landings always replay from 0%
  void el.offsetWidth;
  el.classList.add(className);

  const timer = window.setTimeout(() => {
    el.classList.remove(className);
    activeBounceTimers.delete(el);
  }, durationMs);
  activeBounceTimers.set(el, timer);
}

/**
 * Simultaneously triggers the spring catch-bounce (320ms) and count badge pop
 * on BOTH `#floating-basket-fab` and `#top-header-basket`.
 */
export function triggerSyncedBasketBounce(): void {
  if (typeof document === 'undefined') return;

  const fabBasket = document.getElementById(FLOATING_BASKET_FAB_ID);
  const topBasket = document.getElementById(TOP_HEADER_BASKET_ID);

  replayCssClass(fabBasket, 'animate-basket-catch', 320);
  replayCssClass(topBasket, 'animate-basket-catch', 320);

  const fabBadge = fabBasket?.querySelector<HTMLElement>(
    '[data-testid="floating-cart-count"]'
  );
  const topBadge = topBasket?.querySelector<HTMLElement>(
    '[data-testid="header-cart-count"], [data-testid="hub-cart-count"]'
  );

  replayCssClass(fabBadge ?? null, 'animate-basket-count-pop', 260);
  replayCssClass(topBadge ?? null, 'animate-basket-count-pop', 260);

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('snapmarket:basket-land'));
  }
}

export function resolveFloatingBasketCenter(): Point2D {
  if (typeof document !== 'undefined') {
    const fabEl = document.getElementById(FLOATING_BASKET_FAB_ID);
    if (fabEl) {
      const rect = fabEl.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        return {
          x: rect.left + rect.width / 2,
          y: rect.top + rect.height / 2,
        };
      }
    }
  }

  // Exact fallback matching `fixed bottom-[82px] end-4` (56x56 circle => radius 28px)
  const isRtl =
    typeof document !== 'undefined' && document.documentElement.dir === 'rtl';
  const vw = typeof window !== 'undefined' ? window.innerWidth : 390;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 844;

  return {
    x: isRtl ? 16 + 28 : vw - 16 - 28,
    y: vh - 82 - 28,
  };
}
