import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import {
  FLOATING_BASKET_FAB_ID,
  FLY_DURATION_MS,
  FLY_THUMB_SIZE_PX,
  computeFlightArcControlPoint,
  computeFlightVisualState,
  computeQuadraticBezierPoint,
  easeFlightProgress,
  prefersReducedMotion,
  resolveFloatingBasketCenter,
  triggerSyncedBasketBounce,
  type Point2D,
} from '../utils/flyToBasket';

interface FlyToBasketContextValue {
  /** Launches a 60fps GPU-only curved thumbnail jump from `sourceEl` into `#floating-basket-fab`. */
  triggerFly: (sourceEl: HTMLElement | null, imageUrl?: string | null) => void;
  /** Manually triggers the synced catch-bounce on both floating & header baskets. */
  triggerBounce: () => void;
  /** Increments every time a flying item lands inside the basket. */
  bounceTick: number;
}

const FlyToBasketContext = createContext<FlyToBasketContextValue | null>(null);

const HALF_THUMB_PX = FLY_THUMB_SIZE_PX / 2;

function createFlyingThumbnailNode(imageUrl?: string | null): HTMLDivElement {
  const wrapper = document.createElement('div');
  wrapper.setAttribute('aria-hidden', 'true');
  wrapper.setAttribute('data-flying-basket-thumb', '1');
  wrapper.className =
    'fixed top-0 left-0 flex h-12 w-12 items-center justify-center overflow-hidden rounded-full border-2 border-emerald-500 bg-white text-xs font-extrabold text-emerald-700 shadow-lg';
  wrapper.style.willChange = 'transform, opacity';

  const trimmedUrl = imageUrl?.trim() || '';
  if (trimmedUrl) {
    const img = document.createElement('img');
    img.src = trimmedUrl;
    img.alt = '';
    img.decoding = 'async';
    img.className = 'h-full w-full rounded-full object-cover';
    img.onerror = () => {
      wrapper.textContent = '+1';
    };
    wrapper.appendChild(img);
  } else {
    wrapper.textContent = '+1';
  }

  return wrapper;
}

export function FlyToBasketProvider({ children }: { children: ReactNode }) {
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const activeRafIdsRef = useRef<Set<number>>(new Set());
  const [bounceTick, setBounceTick] = useState(0);
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
    const rafSet = activeRafIdsRef.current;
    return () => {
      for (const rafId of rafSet) {
        window.cancelAnimationFrame(rafId);
      }
      rafSet.clear();
    };
  }, []);

  const triggerBounce = useCallback(() => {
    triggerSyncedBasketBounce();
    setBounceTick((tick) => tick + 1);
  }, []);

  const triggerFly = useCallback(
    (sourceEl: HTMLElement | null, imageUrl?: string | null) => {
      if (typeof window === 'undefined' || typeof document === 'undefined') {
        return;
      }

      if (prefersReducedMotion()) {
        window.requestAnimationFrame(() => {
          triggerBounce();
        });
        return;
      }

      // Capture exact launch coordinates immediately before any modal closes or layout shifts
      let start: Point2D;
      if (sourceEl) {
        const rect = sourceEl.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          start = {
            x: rect.left + rect.width / 2,
            y: rect.top + rect.height / 2,
          };
        } else {
          start = {
            x: window.innerWidth / 2,
            y: window.innerHeight * 0.45,
          };
        }
      } else {
        start = {
          x: window.innerWidth / 2,
          y: window.innerHeight * 0.45,
        };
      }

      const startFlight = () => {
        const container = overlayRef.current ?? document.body;
        const end = resolveFloatingBasketCenter();
        const control = computeFlightArcControlPoint(start, end);
        const flyer = createFlyingThumbnailNode(imageUrl);

        flyer.style.transform = `translate3d(${start.x - HALF_THUMB_PX}px, ${start.y - HALF_THUMB_PX}px, 0) scale(1.1)`;
        flyer.style.opacity = '1';
        container.appendChild(flyer);

        const startTime = performance.now();

        const step = (now: number) => {
          const elapsed = now - startTime;
          const rawT = Math.min(1, elapsed / FLY_DURATION_MS);
          const easedT = easeFlightProgress(rawT);

          const pos = computeQuadraticBezierPoint(easedT, start, control, end);
          const { scale, opacity } = computeFlightVisualState(rawT, easedT);

          flyer.style.transform = `translate3d(${(pos.x - HALF_THUMB_PX).toFixed(2)}px, ${(pos.y - HALF_THUMB_PX).toFixed(2)}px, 0) scale(${scale.toFixed(3)})`;
          flyer.style.opacity = opacity.toFixed(3);

          if (rawT < 1) {
            const nextId = window.requestAnimationFrame(step);
            activeRafIdsRef.current.add(nextId);
          } else {
            flyer.remove();
            triggerBounce();
          }
        };

        const initialId = window.requestAnimationFrame(step);
        activeRafIdsRef.current.add(initialId);
      };

      // If FAB is mounting on this React commit, wait 1 frame to read exact DOM geometry
      if (!document.getElementById(FLOATING_BASKET_FAB_ID)) {
        window.requestAnimationFrame(startFlight);
      } else {
        startFlight();
      }
    },
    [triggerBounce]
  );

  const value = useMemo<FlyToBasketContextValue>(
    () => ({
      triggerFly,
      triggerBounce,
      bounceTick,
    }),
    [bounceTick, triggerBounce, triggerFly]
  );

  const overlayNode = (
    <div
      ref={overlayRef}
      data-testid="fly-to-basket-overlay"
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[9999] overflow-hidden"
    />
  );

  return (
    <FlyToBasketContext.Provider value={value}>
      {children}
      {isMounted && typeof document !== 'undefined'
        ? createPortal(overlayNode, document.body)
        : null}
    </FlyToBasketContext.Provider>
  );
}

export function useFlyToBasket(): FlyToBasketContextValue {
  const ctx = useContext(FlyToBasketContext);
  if (!ctx) {
    return {
      triggerFly: () => undefined,
      triggerBounce: () => triggerSyncedBasketBounce(),
      bounceTick: 0,
    };
  }
  return ctx;
}
