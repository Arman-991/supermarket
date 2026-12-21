import { useEffect, useImperativeHandle, useRef, forwardRef } from 'react';
import { createPortal } from 'react-dom';
import {
  FLOATING_BASKET_FAB_ID,
  computeFlightArcControlPoint,
  computeQuadraticBezierPoint,
  easeFlightProgress,
  prefersReducedMotion,
  resolveFloatingBasketCenter,
  type Point2D,
} from '../../utils/flyToBasket';

/** Duration of the curved arc flight from tapped item photo into the floating basket (ms). */
export const KINETIC_ARC_DURATION_MS = 540;
export const KINETIC_THUMB_SIZE_PX = 42;

export interface KineticArcLaunchSpec {
  start: Point2D;
  control: Point2D;
  end: Point2D;
  svgPathD: string;
  approxLength: number;
}

/**
 * Pure helper computing the quadratic Bézier curve geometry, SVG `d` attribute,
 * and approximate path length (for dashed trail stroke-dashoffset animation).
 */
export function buildKineticArcSpec(
  start: Point2D,
  end: Point2D
): KineticArcLaunchSpec {
  const control = computeFlightArcControlPoint(start, end);
  const svgPathD = `M ${start.x.toFixed(1)} ${start.y.toFixed(1)} Q ${control.x.toFixed(1)} ${control.y.toFixed(1)} ${end.x.toFixed(1)} ${end.y.toFixed(1)}`;

  // 2-segment chord upper-bound approximation (fast, exact enough for dashed fade)
  const d1 = Math.hypot(control.x - start.x, control.y - start.y);
  const d2 = Math.hypot(end.x - control.x, end.y - control.y);
  const chord = Math.hypot(end.x - start.x, end.y - start.y);
  const approxLength = Math.max(12, Math.round((d1 + d2 + chord) * 0.5));

  return {
    start,
    control,
    end,
    svgPathD,
    approxLength,
  };
}

/**
 * Pure scale & opacity curve for the flying product thumbnail across [0, 1].
 */
export function computeKineticThumbState(
  rawT: number,
  easedT: number
): { scale: number; opacity: number; trailOpacity: number; tiltDeg: number } {
  const t = Math.max(0, Math.min(1, rawT));
  const et = Math.max(0, Math.min(1, easedT));
  const scale = 1.05 - (1.05 - 0.42) * et;
  const opacity = t < 0.82 ? 1 : Math.max(0.25, 1 - ((t - 0.82) / 0.18) * 0.75);
  // Subtle dashed emerald trail appears immediately and fades cleanly before landing
  const trailOpacity =
    t < 0.22 ? (t / 0.22) * 0.68 : Math.max(0, 0.68 * (1 - (t - 0.22) / 0.78));
  // Playful mid-air tilt sweeping smoothly from -16deg -> +14deg
  const tiltDeg = -16 + 30 * et;
  return { scale, opacity, trailOpacity, tiltDeg };
}

export interface KineticBasketArcHandle {
  launchArc: (sourceEl: HTMLElement | null, imageUrl?: string | null) => void;
}

interface KineticBasketArcProps {
  onLand?: () => void;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
const HALF_THUMB_PX = KINETIC_THUMB_SIZE_PX / 2;

function resolveLaunchPoint(sourceEl: HTMLElement | null): Point2D {
  if (sourceEl) {
    const rect = sourceEl.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      return {
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2,
      };
    }
  }
  return {
    x: typeof window !== 'undefined' ? window.innerWidth / 2 : 195,
    y: typeof window !== 'undefined' ? window.innerHeight * 0.45 : 380,
  };
}

function createThumbElement(imageUrl?: string | null): HTMLDivElement {
  const wrapper = document.createElement('div');
  wrapper.setAttribute('aria-hidden', 'true');
  wrapper.setAttribute('data-flying-basket-thumb', '1');
  wrapper.className =
    'fixed top-0 left-0 flex h-[42px] w-[42px] items-center justify-center overflow-hidden rounded-2xl border-2 border-[#0B875B] bg-white text-[11px] font-black text-[#0B875B] shadow-[0_10px_22px_rgba(11,135,91,0.28)]';
  wrapper.style.willChange = 'transform, opacity';

  const trimmed = imageUrl?.trim() || '';
  if (trimmed) {
    const img = document.createElement('img');
    img.src = trimmed;
    img.alt = '';
    img.decoding = 'async';
    img.className = 'h-full w-full rounded-[14px] object-cover';
    img.onerror = () => {
      wrapper.textContent = '+1';
    };
    wrapper.appendChild(img);
  } else {
    wrapper.textContent = '+1';
  }
  return wrapper;
}

/**
 * Portal-mounted kinetic add-to-cart motion layer (zero layout reflow):
 * - Flies a crisp product thumbnail along a quadratic Bézier arc into the Floating Basket
 * - Renders a subtle, fast-fading dashed leaf-green (#2E6F40) SVG trail behind the curve
 * - Supports rapid queued taps concurrently without visual lag
 * - Skips the arc cleanly when prefers-reduced-motion is active
 */
export const KineticBasketArc = forwardRef<
  KineticBasketArcHandle,
  KineticBasketArcProps
>(function KineticBasketArc({ onLand }, ref) {
  const portalHostRef = useRef<HTMLDivElement | null>(null);
  const svgLayerRef = useRef<SVGSVGElement | null>(null);
  const activeRafsRef = useRef<Set<number>>(new Set());
  const onLandRef = useRef(onLand);
  onLandRef.current = onLand;

  useEffect(() => {
    const rafSet = activeRafsRef.current;
    return () => {
      for (const id of rafSet) {
        window.cancelAnimationFrame(id);
      }
      rafSet.clear();
    };
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      launchArc(sourceEl: HTMLElement | null, imageUrl?: string | null) {
        if (typeof window === 'undefined' || typeof document === 'undefined') {
          return;
        }

        if (prefersReducedMotion()) {
          window.requestAnimationFrame(() => {
            onLandRef.current?.();
          });
          return;
        }

        const start = resolveLaunchPoint(sourceEl);

        const beginFlight = () => {
          const host = portalHostRef.current ?? document.body;
          const svg = svgLayerRef.current;
          const end = resolveFloatingBasketCenter();
          const spec = buildKineticArcSpec(start, end);

          const thumb = createThumbElement(imageUrl);
          thumb.style.transform = `translate3d(${(start.x - HALF_THUMB_PX).toFixed(2)}px, ${(start.y - HALF_THUMB_PX).toFixed(2)}px, 0) rotate(-16deg) scale(1.05)`;
          thumb.style.opacity = '1';
          host.appendChild(thumb);

          let trailPath: SVGPathElement | null = null;
          if (svg) {
            trailPath = document.createElementNS(SVG_NS, 'path');
            trailPath.setAttribute('d', spec.svgPathD);
            trailPath.setAttribute('fill', 'none');
            trailPath.setAttribute('stroke', '#0B875B');
            trailPath.setAttribute('stroke-width', '2.25');
            trailPath.setAttribute('stroke-linecap', 'round');
            trailPath.setAttribute('stroke-dasharray', '5 6');
            trailPath.setAttribute('opacity', '0');
            trailPath.setAttribute('data-kinetic-arc-trail', '1');
            svg.appendChild(trailPath);
          }

          const startTime = performance.now();

          const frame = (now: number) => {
            const elapsed = now - startTime;
            const rawT = Math.min(1, elapsed / KINETIC_ARC_DURATION_MS);
            const easedT = easeFlightProgress(rawT);

            const pos = computeQuadraticBezierPoint(
              easedT,
              spec.start,
              spec.control,
              spec.end
            );
            const { scale, opacity, trailOpacity, tiltDeg } = computeKineticThumbState(
              rawT,
              easedT
            );
            const signedTilt = spec.end.x >= spec.start.x ? tiltDeg : -tiltDeg;

            thumb.style.transform = `translate3d(${(pos.x - HALF_THUMB_PX).toFixed(2)}px, ${(pos.y - HALF_THUMB_PX).toFixed(2)}px, 0) rotate(${signedTilt.toFixed(1)}deg) scale(${scale.toFixed(3)})`;
            thumb.style.opacity = opacity.toFixed(3);

            if (trailPath) {
              trailPath.setAttribute('opacity', trailOpacity.toFixed(3));
              trailPath.setAttribute(
                'stroke-dashoffset',
                String((-rawT * 28).toFixed(1))
              );
            }

            if (rawT < 1) {
              const nextId = window.requestAnimationFrame(frame);
              activeRafsRef.current.add(nextId);
            } else {
              thumb.remove();
              trailPath?.remove();
              onLandRef.current?.();
            }
          };

          const firstId = window.requestAnimationFrame(frame);
          activeRafsRef.current.add(firstId);
        };

        // If the Floating Basket pill is mounting on this exact React commit, wait 1 frame for DOM bounds
        if (!document.getElementById(FLOATING_BASKET_FAB_ID)) {
          window.requestAnimationFrame(beginFlight);
        } else {
          beginFlight();
        }
      },
    }),
    []
  );

  if (typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <div
      ref={portalHostRef}
      data-testid="fly-to-basket-overlay"
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[9999] overflow-hidden"
    >
      <svg
        ref={svgLayerRef}
        className="pointer-events-none fixed inset-0 h-full w-full overflow-visible"
        aria-hidden="true"
      />
    </div>,
    document.body
  );
});
