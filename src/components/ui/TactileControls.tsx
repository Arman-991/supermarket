import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';
import {
  HOLD_TO_DELETE_DURATION_MS,
  computeClockHandAngles,
  computeDraggedSlotMinutes,
  computeHoldProgress,
  evaluateSwipeCommit,
  formatDeliverySlotParts,
  snapDeliverySlotMinutes,
} from '../../utils/tactileMath';

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);
}

/* ============================================================================
 * 1. RollingCounter & TactileAddButton
 * ========================================================================== */

export interface RollingCounterProps {
  value: number;
  maxDisplay?: number;
  className?: string;
  'data-testid'?: string;
}

/**
 * Clipped vertical digit window that rolls up/down smoothly via rAF on value
 * changes without overshooting on rapid taps.
 */
export function RollingCounter({
  value,
  maxDisplay,
  className = '',
  'data-testid': testId,
}: RollingCounterProps) {
  const [prevValue, setPrevValue] = useState<number>(value);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [progress, setProgress] = useState<number>(1);
  const currentRef = useRef<number>(value);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    const oldVal = currentRef.current;
    if (value === oldVal) return;
    currentRef.current = value;

    if (prefersReducedMotion()) {
      setPrevValue(value);
      setProgress(1);
      return;
    }

    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    setPrevValue(oldVal);
    setDirection(value > oldVal ? 1 : -1);
    setProgress(0);

    const start = performance.now();
    const duration = 210;

    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      setProgress(easeOutCubic(t));
      if (t < 1) {
        rafRef.current = window.requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
        setPrevValue(value);
      }
    };

    rafRef.current = window.requestAnimationFrame(tick);

    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [value]);

  const formatVal = (n: number) =>
    typeof maxDisplay === 'number' && n > maxDisplay ? `${maxDisplay}+` : String(n);

  const isAnimating = progress < 1 && prevValue !== value;
  const incomingY = (1 - progress) * 100 * direction;
  const outgoingY = -progress * 100 * direction;

  return (
    <span
      data-testid={testId}
      className={`relative inline-flex h-[1.25em] min-w-[1ch] items-center justify-center overflow-hidden align-middle tabular-nums leading-none ${className}`}
    >
      <span className="invisible">{formatVal(value)}</span>
      {isAnimating && (
        <span
          aria-hidden="true"
          style={{
            transform: `translate3d(0, ${outgoingY}%, 0)`,
            opacity: 1 - progress,
          }}
          className="pointer-events-none absolute inset-0 flex items-center justify-center"
        >
          {formatVal(prevValue)}
        </span>
      )}
      <span
        style={{
          transform: isAnimating ? `translate3d(0, ${incomingY}%, 0)` : 'none',
          opacity: isAnimating ? progress : 1,
        }}
        className="absolute inset-0 flex items-center justify-center"
      >
        {formatVal(value)}
      </span>
    </span>
  );
}

export interface TactileAddButtonProps {
  quantity?: number;
  onAdd: (event: MouseEvent<HTMLButtonElement>) => void;
  ariaLabel: string;
  size?: 'sm' | 'md';
  showCountInside?: boolean;
  showCornerBadge?: boolean;
  className?: string;
  'data-testid'?: string;
  badgeTestId?: string;
}

/**
 * Circular molded emerald "+" key that recesses on press, tilts subtly,
 * and emits a brief 6-mark radial SVG burst on first add.
 */
export function TactileAddButton({
  quantity = 0,
  onAdd,
  ariaLabel,
  size = 'md',
  showCountInside = false,
  showCornerBadge = true,
  className = '',
  'data-testid': testId,
  badgeTestId,
}: TactileAddButtonProps) {
  const [burstProgress, setBurstProgress] = useState<number>(1);
  const [tiltDeg, setTiltDeg] = useState<number>(0);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  const triggerBurst = useCallback((isFirstAdd: boolean) => {
    if (prefersReducedMotion()) return;
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    const start = performance.now();
    const duration = isFirstAdd ? 340 : 190;
    const peakTilt = isFirstAdd ? -11 : -6;

    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      if (isFirstAdd) {
        setBurstProgress(t);
      }
      const wave = Math.sin(t * Math.PI * 2) * (1 - t);
      setTiltDeg(wave * peakTilt);
      if (t < 1) {
        rafRef.current = window.requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
        setBurstProgress(1);
        setTiltDeg(0);
      }
    };

    if (isFirstAdd) setBurstProgress(0);
    rafRef.current = window.requestAnimationFrame(tick);
  }, []);

  const [ringPulseKey, setRingPulseKey] = useState(0);

  const handleClick = (e: MouseEvent<HTMLButtonElement>) => {
    triggerBurst(quantity === 0);
    if (!prefersReducedMotion()) {
      setRingPulseKey((k) => k + 1);
    }
    onAdd(e);
  };

  const sizeClass = size === 'sm' ? 'h-8 w-8' : 'h-11 w-11';
  const iconSize = size === 'sm' ? 'h-3.5 w-3.5' : 'h-5 w-5';
  const burstActive = burstProgress < 1;

  return (
    <button
      type="button"
      data-testid={testId}
      aria-label={ariaLabel}
      onClick={handleClick}
      className={`sm-key-emerald relative flex shrink-0 cursor-pointer items-center justify-center rounded-full ring-2 ring-white transition-transform duration-[120ms] ease-out active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2E6F40] motion-reduce:transition-none ${sizeClass} ${className}`}
    >
      {/* Subtle Leaf-Green Ring Pulse on Tap */}
      {ringPulseKey > 0 && (
        <span
          key={ringPulseKey}
          aria-hidden="true"
          className="animate-add-ring-pulse pointer-events-none absolute inset-0 rounded-full border-2 border-[#2E6F40]"
        />
      )}

      {/* 6 Radial Crisp SVG Burst Marks on First Add */}
      {burstActive && (
        <svg
          viewBox="0 0 48 48"
          aria-hidden="true"
          className="pointer-events-none absolute -inset-2.5 h-[calc(100%+20px)] w-[calc(100%+20px)] overflow-visible"
        >
          {[0, 60, 120, 180, 240, 300].map((angle) => {
            const rad = (angle * Math.PI) / 180;
            const innerR = 14 + easeOutCubic(burstProgress) * 9;
            const outerR = innerR + (1 - burstProgress) * 5.5 + 1.5;
            const x1 = 24 + Math.cos(rad) * innerR;
            const y1 = 24 + Math.sin(rad) * innerR;
            const x2 = 24 + Math.cos(rad) * outerR;
            const y2 = 24 + Math.sin(rad) * outerR;
            return (
              <line
                key={angle}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke="#2E6F40"
                strokeWidth="2.2"
                strokeLinecap="round"
                opacity={Math.max(0, 1 - burstProgress * 1.15)}
              />
            );
          })}
        </svg>
      )}

      <span
        style={{
          transform: tiltDeg !== 0 ? `rotate(${tiltDeg.toFixed(1)}deg)` : undefined,
        }}
        className="inline-flex items-center justify-center"
      >
        {showCountInside && quantity > 0 ? (
          <RollingCounter
            value={quantity}
            className="text-[11px] font-black text-white"
            data-testid={badgeTestId}
          />
        ) : (
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.8"
            strokeLinecap="round"
            aria-hidden="true"
            className={iconSize}
          >
            <path d="M12 5v14M5 12h14" />
          </svg>
        )}
      </span>

      {!showCountInside && showCornerBadge && quantity > 0 && (
        <span
          data-testid={badgeTestId}
          className="absolute -end-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-amber-400 px-1 text-[9px] font-extrabold text-slate-950 ring-2 ring-white"
        >
          <RollingCounter value={quantity} />
        </span>
      )}
    </button>
  );
}

/* ============================================================================
 * 2. ConfirmOrderButton (Express Delivery Plane Arc + Checkmark)
 * ========================================================================== */

export interface ConfirmOrderButtonProps {
  label: string;
  submittingLabel: string;
  placedLabel: string;
  disabled?: boolean;
  submitting?: boolean;
  placed?: boolean;
  onClick?: () => void;
  type?: 'button' | 'submit';
  className?: string;
  'data-testid'?: string;
}

/**
 * Raised emerald tactile primary checkout CTA with an inline SVG express
 * delivery plane that launches along a rising curve with a fading dashed trail
 * and draws a white checkmark into "Order Placed".
 */
export function ConfirmOrderButton({
  label,
  submittingLabel,
  placedLabel,
  disabled = false,
  submitting = false,
  placed = false,
  onClick,
  type = 'submit',
  className = '',
  'data-testid': testId,
}: ConfirmOrderButtonProps) {
  const [phaseProgress, setPhaseProgress] = useState<number>(placed ? 1 : 0);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (!placed) {
      setPhaseProgress(0);
      return;
    }
    if (prefersReducedMotion()) {
      setPhaseProgress(1);
      return;
    }

    const start = performance.now();
    const duration = 780;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      setPhaseProgress(t);
      if (t < 1) {
        rafRef.current = window.requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
      }
    };
    rafRef.current = window.requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [placed]);

  // Plane glides across curve during [0..0.58], checkmark draws during [0.48..1]
  const flyT = Math.min(1, phaseProgress / 0.58);
  const flyEased = easeOutCubic(flyT);
  const planeX = flyEased * 44;
  const planeY = -Math.sin(flyEased * Math.PI * 0.85) * 12;
  const planeOpacity = placed ? Math.max(0, 1 - Math.max(0, (flyT - 0.65) / 0.35)) : 1;
  const trailOpacity = placed ? Math.sin(flyT * Math.PI) * 0.8 : 0;

  const checkT = Math.max(0, Math.min(1, (phaseProgress - 0.45) / 0.55));
  const checkDashOffset = 26 * (1 - easeOutCubic(checkT));

  return (
    <button
      type={type}
      data-testid={testId}
      disabled={disabled || submitting}
      onClick={onClick}
      aria-live="polite"
      className={`sm-key-emerald relative flex min-h-[54px] w-full items-center justify-center gap-2.5 overflow-hidden rounded-2xl px-5 text-sm font-extrabold text-white disabled:cursor-not-allowed disabled:opacity-55 ${className}`}
    >
      <span className="relative flex h-6 w-7 shrink-0 items-center justify-center overflow-visible">
        {/* Rising Dashed Flight Trail */}
        {placed && trailOpacity > 0.02 && (
          <svg
            viewBox="0 0 60 28"
            fill="none"
            aria-hidden="true"
            className="pointer-events-none absolute -start-2 h-7 w-14 overflow-visible"
          >
            <path
              d="M4 20 Q 24 4, 52 8"
              stroke="rgba(255,255,255,0.85)"
              strokeWidth="1.8"
              strokeDasharray="3.5 3.5"
              strokeLinecap="round"
              opacity={trailOpacity}
            />
          </svg>
        )}

        {/* Express Paper-Plane / Dispatch Icon */}
        {(!placed || planeOpacity > 0.02) && (
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            style={
              placed
                ? {
                    transform: `translate3d(${planeX}px, ${planeY}px, 0) rotate(${-14 * flyEased}deg) scale(${1 - 0.2 * flyEased})`,
                    opacity: planeOpacity,
                  }
                : undefined
            }
            className={`h-5 w-5 ${submitting ? 'animate-pulse' : ''} rtl:-scale-x-100`}
          >
            <path d="M22 2 11 13" />
            <path d="M22 2 15 22l-4-9-9-4 20-7Z" />
          </svg>
        )}

        {/* Drawn White Checkmark */}
        {placed && checkT > 0 && (
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            className="absolute inset-0 m-auto h-5 w-5 text-white"
          >
            <path
              d="M4.5 12.5 9.5 17.5 19.5 7"
              strokeDasharray="26"
              strokeDashoffset={checkDashOffset}
            />
          </svg>
        )}
      </span>

      <span className="truncate">
        {placed ? placedLabel : submitting ? submittingLabel : label}
      </span>
    </button>
  );
}

/* ============================================================================
 * 3. SwipeActionRow (RTL-aware Pointer-Captured Swipe + Inline Undo)
 * ========================================================================== */

export interface SwipeActionRowProps {
  children: ReactNode;
  actionLabel: string;
  tone?: 'danger' | 'emerald';
  isRtl?: boolean;
  onCommit: () => void;
  disabled?: boolean;
  className?: string;
  'data-testid'?: string;
}

/**
 * Pointer-captured horizontal swipe row (auto-mirrored for RTL/LTR).
 * Commits past ~33% width or on a deliberate fast flick; short pulls spring back.
 */
export function SwipeActionRow({
  children,
  actionLabel,
  tone = 'danger',
  isRtl = false,
  onCommit,
  disabled = false,
  className = '',
  'data-testid': testId,
}: SwipeActionRowProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    lastX: number;
    lastTime: number;
    velocity: number;
    lockedAxis: 'none' | 'x' | 'y';
  } | null>(null);

  const [offsetX, setOffsetX] = useState<number>(0);
  const [dragging, setDragging] = useState<boolean>(false);

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (disabled) return;
    // Do not hijack taps directly on interactive buttons/inputs inside the row
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, a, input, select, textarea')) return;

    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastTime: performance.now(),
      velocity: 0,
      lockedAxis: 'none',
    };
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const state = dragRef.current;
    if (!state || state.pointerId !== e.pointerId) return;

    const dx = e.clientX - state.startX;
    const dy = e.clientY - state.startY;

    if (state.lockedAxis === 'none') {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
        state.lockedAxis = 'y';
        return;
      }
      if (Math.abs(dx) > 8) {
        state.lockedAxis = 'x';
        setDragging(true);
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // ignore
        }
      } else {
        return;
      }
    }

    if (state.lockedAxis !== 'x') return;

    const now = performance.now();
    const dt = Math.max(1, now - state.lastTime);
    state.velocity = (e.clientX - state.lastX) / dt;
    state.lastX = e.clientX;
    state.lastTime = now;

    const width = containerRef.current?.offsetWidth ?? 320;
    const { signedRevealPx } = evaluateSwipeCommit({
      deltaX: dx,
      rowWidth: width,
      velocityPxPerMs: state.velocity,
      isRtl,
    });
    const clampedReveal = Math.min(width * 0.55, signedRevealPx);
    setOffsetX(isRtl ? clampedReveal : -clampedReveal);
  };

  const finishDrag = (e: PointerEvent<HTMLDivElement>) => {
    const state = dragRef.current;
    if (!state || state.pointerId !== e.pointerId) return;
    dragRef.current = null;
    setDragging(false);

    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }

    if (state.lockedAxis !== 'x') {
      setOffsetX(0);
      return;
    }

    const width = containerRef.current?.offsetWidth ?? 320;
    const dx = e.clientX - state.startX;
    const { shouldCommit } = evaluateSwipeCommit({
      deltaX: dx,
      rowWidth: width,
      velocityPxPerMs: state.velocity,
      isRtl,
    });

    setOffsetX(0);
    if (shouldCommit) {
      onCommit();
    }
  };

  const revealRatio = Math.min(1, Math.abs(offsetX) / 96);

  return (
    <div
      ref={containerRef}
      data-testid={testId}
      className={`relative overflow-hidden rounded-2xl ${className}`}
    >
      {/* Recessed Behind-Row Action Tray */}
      <div
        aria-hidden="true"
        className={`sm-well absolute inset-0 flex items-center justify-end px-5 ${
          tone === 'danger'
            ? 'bg-rose-50 text-rose-700'
            : 'bg-emerald-50 text-emerald-700'
        }`}
      >
        <span
          style={{
            opacity: Math.max(0.25, revealRatio),
            transform: `scale(${0.86 + revealRatio * 0.14})`,
          }}
          className="inline-flex items-center gap-1.5 text-xs font-extrabold"
        >
          {tone === 'danger' ? (
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="h-4 w-4"
            >
              <path d="M3 6h18" />
              <path d="M8 6V4h8v2" />
              <path d="M6 6l1 14h10l1-14" />
            </svg>
          ) : (
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="h-4 w-4"
            >
              <path d="M5 12.5 9.5 17 19 7.5" />
            </svg>
          )}
          <span>{actionLabel}</span>
        </span>
      </div>

      {/* Sliding Foreground Content */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        style={{
          transform: offsetX !== 0 ? `translate3d(${offsetX}px, 0, 0)` : undefined,
          transition: dragging
            ? 'none'
            : 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
          touchAction: 'pan-y',
        }}
        className="relative z-10"
      >
        {children}
      </div>
    </div>
  );
}

/* ============================================================================
 * 4. ExpandingPillSelector (Compact Raised Key <-> Recessed Option Tray)
 * ========================================================================== */

export interface ExpandingPillOption<T extends string> {
  id: T;
  label: string;
  dotColor: string;
  count?: number;
}

export interface ExpandingPillSelectorProps<T extends string> {
  options: Array<ExpandingPillOption<T>>;
  value: T;
  onChange: (next: T) => void;
  ariaLabel: string;
  className?: string;
  'data-testid'?: string;
}

/**
 * Starts as a single raised molded key with a colored status dot, label, and
 * chevron. On tap/Enter, smoothly expands horizontally into a shallow `.sm-well`
 * tray displaying all options; picking an option folds back cleanly.
 */
export function ExpandingPillSelector<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  className = '',
  'data-testid': testId,
}: ExpandingPillSelectorProps<T>) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  const selected = useMemo(
    () => options.find((opt) => opt.id === value) ?? options[0],
    [options, value]
  );

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: globalThis.PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const handleTrayKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!open) return;
    const idx = options.findIndex((opt) => opt.id === value);
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      const next = options[(idx + 1) % options.length];
      if (next) onChange(next.id);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      const prev = options[(idx - 1 + options.length) % options.length];
      if (prev) onChange(prev.id);
    } else if (e.key === 'Enter' || e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
    }
  };

  if (!selected) return null;

  return (
    <div
      ref={rootRef}
      data-testid={testId}
      onKeyDown={handleTrayKeyDown}
      className={`inline-flex max-w-full items-center ${className}`}
    >
      {!open ? (
        <button
          type="button"
          aria-label={ariaLabel}
          aria-expanded="false"
          data-testid={testId ? `${testId}-trigger` : undefined}
          onClick={() => setOpen(true)}
          className="sm-key inline-flex min-h-[40px] items-center gap-2 rounded-full px-3.5 text-xs font-extrabold whitespace-nowrap"
        >
          <span
            aria-hidden="true"
            style={{ backgroundColor: selected.dotColor }}
            className="h-2.5 w-2.5 shrink-0 rounded-full"
          />
          <span>{selected.label}</span>
          {typeof selected.count === 'number' && (
            <span className="text-[11px] font-bold text-slate-500 tabular-nums">
              ({selected.count})
            </span>
          )}
          <svg
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            className="h-3.5 w-3.5 text-slate-500"
          >
            <path d="m6 8 4 4 4-4" />
          </svg>
        </button>
      ) : (
        <div
          role="radiogroup"
          aria-label={ariaLabel}
          data-testid={testId ? `${testId}-tray` : undefined}
          className="sm-well flex max-w-full items-center gap-1 overflow-x-auto rounded-full p-1 no-scrollbar"
        >
          {options.map((opt) => {
            const isActive = opt.id === value;
            return (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={isActive}
                data-testid={testId ? `${testId}-opt-${opt.id}` : undefined}
                onClick={() => {
                  onChange(opt.id);
                  setOpen(false);
                }}
                className={`inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-extrabold whitespace-nowrap transition-all ${
                  isActive
                    ? 'sm-tactile-pill-active text-[#162c24]'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span
                  aria-hidden="true"
                  style={{ backgroundColor: opt.dotColor }}
                  className="h-2 w-2 shrink-0 rounded-full"
                />
                <span>{opt.label}</span>
                {typeof opt.count === 'number' && (
                  <span className="text-[10px] font-bold opacity-75 tabular-nums">
                    {opt.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ============================================================================
 * 5. HoldToDeleteButton (900ms Sustained Press + Tilting Trash Lid SVG)
 * ========================================================================== */

export interface HoldToDeleteButtonProps {
  label: string;
  holdingLabel?: string;
  onConfirmDelete: () => void | Promise<void>;
  disabled?: boolean;
  durationMs?: number;
  className?: string;
  'data-testid'?: string;
  ariaLabel?: string;
}

/**
 * Raised destructive `.sm-key` button requiring a 900ms sustained press
 * (pointer or Space/Enter hold). Tilts the trash-bin SVG lid open and smoothly
 * fills start-to-end while keeping text readable across both sides.
 */
export function HoldToDeleteButton({
  label,
  holdingLabel,
  onConfirmDelete,
  disabled = false,
  durationMs = HOLD_TO_DELETE_DURATION_MS,
  className = '',
  'data-testid': testId,
  ariaLabel,
}: HoldToDeleteButtonProps) {
  const [holding, setHolding] = useState(false);
  const [progress, setProgress] = useState(0);
  const rafRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const completedRef = useRef<boolean>(false);

  const cancelHold = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setHolding(false);
    setProgress(0);
  }, []);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  const beginHold = useCallback(() => {
    if (disabled || holding) return;
    completedRef.current = false;
    setHolding(true);
    setProgress(0);
    startTimeRef.current = performance.now();

    const tick = (now: number) => {
      const p = computeHoldProgress(now - startTimeRef.current, durationMs);
      setProgress(p);
      if (p >= 1) {
        rafRef.current = null;
        completedRef.current = true;
        setHolding(false);
        setProgress(0);
        void onConfirmDelete();
        return;
      }
      rafRef.current = window.requestAnimationFrame(tick);
    };

    rafRef.current = window.requestAnimationFrame(tick);
  }, [disabled, durationMs, holding, onConfirmDelete]);

  const handleKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
      e.preventDefault();
      beginHold();
    }
  };

  const handleKeyUp = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      if (!completedRef.current) {
        cancelHold();
      }
    }
  };

  const lidDeg = holding ? -26 * Math.min(1, progress * 2.5) : 0;
  const pct = Math.round(progress * 100);
  const displayLabel = holding && holdingLabel ? holdingLabel : label;

  return (
    <button
      type="button"
      data-testid={testId}
      data-pressed={holding ? 'true' : 'false'}
      disabled={disabled}
      aria-label={ariaLabel || `${label} (hold to confirm)`}
      onPointerDown={(e) => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        beginHold();
      }}
      onPointerUp={cancelHold}
      onPointerLeave={cancelHold}
      onPointerCancel={cancelHold}
      onBlur={cancelHold}
      onKeyDown={handleKeyDown}
      onKeyUp={handleKeyUp}
      className={`sm-key relative inline-flex min-h-[42px] select-none items-center justify-center gap-1.5 overflow-hidden rounded-xl px-3.5 text-xs font-extrabold text-rose-700 disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
    >
      {/* Smooth Directional Destructive Fill Bar */}
      <span
        aria-hidden="true"
        style={{
          width: `${pct}%`,
        }}
        className="pointer-events-none absolute inset-y-0 start-0 bg-[#e11d48] transition-none"
      />

      {/* Base Text & Tilting Trash Bin SVG */}
      <span className="relative z-10 inline-flex items-center gap-1.5">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className="h-3.5 w-3.5 shrink-0"
        >
          <g
            style={{
              transformOrigin: '6px 6px',
              transform: lidDeg !== 0 ? `rotate(${lidDeg.toFixed(1)}deg)` : undefined,
            }}
          >
            <path d="M3 6h18" />
            <path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2" />
          </g>
          <path d="M6 6l1 14a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-14" />
          <path d="M10 11v6M14 11v6" />
        </svg>
        <span className="whitespace-nowrap">{displayLabel}</span>
      </span>

      {/* White Clipped Overlay Text for High Contrast Over Fill */}
      {pct > 0 && (
        <span
          aria-hidden="true"
          style={{
            clipPath: `inset(0 ${100 - pct}% 0 0)`,
          }}
          className="pointer-events-none absolute inset-0 z-20 inline-flex items-center justify-center gap-1.5 px-3.5 text-white rtl:[clip-path:none]"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-3.5 w-3.5 shrink-0"
          >
            <g
              style={{
                transformOrigin: '6px 6px',
                transform: lidDeg !== 0 ? `rotate(${lidDeg.toFixed(1)}deg)` : undefined,
              }}
            >
              <path d="M3 6h18" />
              <path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2" />
            </g>
            <path d="M6 6l1 14a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-14" />
            <path d="M10 11v6M14 11v6" />
          </svg>
          <span className="whitespace-nowrap">{displayLabel}</span>
        </span>
      )}
    </button>
  );
}

/* ============================================================================
 * 6. PinRankRow (Lifting Tactile Product Ranking Row with Rotating Push-Pin)
 * ========================================================================== */

export interface PinRankRowProps {
  pinned: boolean;
  onTogglePin: () => void;
  pinAriaLabel: string;
  children: ReactNode;
  className?: string;
  'data-testid'?: string;
  pinTestId?: string;
}

/**
 * Slim raised product ranking row with a trailing push-pin SVG that lifts the
 * row smoothly upward and rotates upright in pine green `#059669` when pinned.
 */
export function PinRankRow({
  pinned,
  onTogglePin,
  pinAriaLabel,
  children,
  className = '',
  'data-testid': testId,
  pinTestId,
}: PinRankRowProps) {
  const [lifting, setLifting] = useState(false);

  const handlePinClick = () => {
    setLifting(true);
    window.setTimeout(() => setLifting(false), 320);
    onTogglePin();
  };

  return (
    <div
      data-testid={testId}
      className={`sm-key relative flex items-center justify-between gap-2.5 rounded-2xl px-3.5 py-2.5 transition-all duration-300 ${
        lifting
          ? 'z-20 -translate-y-1.5 scale-[1.01] shadow-[0_14px_28px_rgba(5,150,105,0.22)]'
          : pinned
            ? 'bg-emerald-50/70 ring-1 ring-emerald-200/80'
            : ''
      } ${className}`}
    >
      <div className="min-w-0 flex-1">{children}</div>

      <button
        type="button"
        data-testid={pinTestId}
        aria-pressed={pinned}
        aria-label={pinAriaLabel}
        onClick={handlePinClick}
        className={`sm-key flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors ${
          pinned ? 'bg-emerald-50 text-[#059669]' : 'text-slate-400 hover:text-slate-700'
        }`}
      >
        <svg
          viewBox="0 0 24 24"
          fill={pinned ? 'currentColor' : 'none'}
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          style={{
            transform: pinned ? 'rotate(0deg)' : 'rotate(36deg)',
            transition: 'transform 240ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
          className="h-4 w-4"
        >
          <path d="M12 17v5" />
          <path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z" />
        </svg>
      </button>
    </div>
  );
}

/* ============================================================================
 * 7. TactileDownloadButton (Click-Only Ring Progress + Checkmark)
 * ========================================================================== */

export interface TactileDownloadButtonProps {
  label: string;
  downloadedLabel?: string;
  onDownload: () => void | Promise<void>;
  disabled?: boolean;
  variant?: 'emerald' | 'surface';
  className?: string;
  'data-testid'?: string;
}

/**
 * Raised pill download button that ONLY animates on deliberate click: drops the
 * inline arrow, sweeps an SVG progress ring via rAF, and morphs into an emerald
 * checkmark + "Downloaded" (auto-resets cleanly after 3s).
 */
export function TactileDownloadButton({
  label,
  downloadedLabel = 'Downloaded',
  onDownload,
  disabled = false,
  variant = 'emerald',
  className = '',
  'data-testid': testId,
}: TactileDownloadButtonProps) {
  const [status, setStatus] = useState<'idle' | 'downloading' | 'done'>('idle');
  const [ringProgress, setRingProgress] = useState<number>(0);
  const rafRef = useRef<number | null>(null);
  const resetTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
      if (resetTimerRef.current !== null) window.clearTimeout(resetTimerRef.current);
    };
  }, []);

  const handleClick = async () => {
    if (disabled || status === 'downloading') return;
    if (resetTimerRef.current !== null) {
      window.clearTimeout(resetTimerRef.current);
      resetTimerRef.current = null;
    }

    setStatus('downloading');
    setRingProgress(0);

    try {
      await onDownload();
    } catch {
      setStatus('idle');
      setRingProgress(0);
      return;
    }

    if (prefersReducedMotion()) {
      setRingProgress(1);
      setStatus('done');
      resetTimerRef.current = window.setTimeout(() => {
        setStatus('idle');
        setRingProgress(0);
      }, 3000);
      return;
    }

    const start = performance.now();
    const duration = 520;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      setRingProgress(easeOutCubic(t));
      if (t < 1) {
        rafRef.current = window.requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
        setStatus('done');
        resetTimerRef.current = window.setTimeout(() => {
          setStatus('idle');
          setRingProgress(0);
        }, 3000);
      }
    };
    rafRef.current = window.requestAnimationFrame(tick);
  };

  const circumference = 2 * Math.PI * 9;
  const dashOffset = circumference * (1 - ringProgress);

  return (
    <button
      type="button"
      data-testid={testId}
      disabled={disabled}
      onClick={() => void handleClick()}
      aria-live="polite"
      className={`${
        variant === 'emerald' ? 'sm-key-emerald' : 'sm-key text-[#162c24]'
      } inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full px-4 text-xs font-extrabold whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-55 ${className}`}
    >
      <span className="relative flex h-5 w-5 shrink-0 items-center justify-center">
        {status === 'downloading' && (
          <svg
            viewBox="0 0 24 24"
            aria-hidden="true"
            className="absolute inset-0 h-5 w-5 -rotate-90"
          >
            <circle
              cx="12"
              cy="12"
              r="9"
              fill="none"
              stroke="currentColor"
              strokeOpacity="0.22"
              strokeWidth="2.4"
            />
            <circle
              cx="12"
              cy="12"
              r="9"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
            />
          </svg>
        )}

        {status === 'done' ? (
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            className={`h-4 w-4 ${variant === 'surface' ? 'text-[#059669]' : 'text-white'}`}
          >
            <path d="M5 12.5 9.5 17 19 7.5" />
          </svg>
        ) : (
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            style={
              status === 'downloading'
                ? { transform: `translateY(${(ringProgress * 3).toFixed(1)}px)` }
                : undefined
            }
            className="h-3.5 w-3.5"
          >
            <path d="M12 4v11" />
            <path d="m7.5 11.5 4.5 4.5 4.5-4.5" />
            <path d="M5 19.5h14" />
          </svg>
        )}
      </span>
      <span>{status === 'done' ? downloadedLabel : label}</span>
    </button>
  );
}

/* ============================================================================
 * 8. TactileMuteSwitch (Recessed Track + Draggable 3-Groove Thumb + Speaker SVG)
 * ========================================================================== */

export interface TactileMuteSwitchProps {
  muted: boolean;
  onChange: (nextMuted: boolean) => void;
  activeLabel?: string;
  mutedLabel?: string;
  ariaLabel?: string;
  className?: string;
  'data-testid'?: string;
}

/**
 * Horizontal recessed `.sm-well` switch for local in-app audio chimes
 * (`/warehouse` & `/driver`). Supports pointer-captured drag, click, and Space.
 */
export function TactileMuteSwitch({
  muted,
  onChange,
  activeLabel = 'Chime On',
  mutedLabel = 'Muted',
  ariaLabel = 'Toggle in-app audio chimes',
  className = '',
  'data-testid': testId,
}: TactileMuteSwitchProps) {
  const trackRef = useRef<HTMLButtonElement | null>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    moved: boolean;
  } | null>(null);
  // 0 = active (sound on), 1 = muted
  const [dragRatio, setDragRatio] = useState<number | null>(null);

  const effectiveRatio = dragRatio !== null ? dragRatio : muted ? 1 : 0;
  const isVisuallyMuted = effectiveRatio >= 0.5;
  const thumbTravelPx = 28;

  const handlePointerDown = (e: PointerEvent<HTMLButtonElement>) => {
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      moved: false,
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const handlePointerMove = (e: PointerEvent<HTMLButtonElement>) => {
    const state = dragRef.current;
    if (!state || state.pointerId !== e.pointerId) return;
    const dx = e.clientX - state.startX;
    if (Math.abs(dx) > 4) state.moved = true;
    const base = muted ? 1 : 0;
    const next = Math.max(0, Math.min(1, base + dx / thumbTravelPx));
    setDragRatio(next);
  };

  const handlePointerUp = (e: PointerEvent<HTMLButtonElement>) => {
    const state = dragRef.current;
    if (!state || state.pointerId !== e.pointerId) return;
    dragRef.current = null;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
    if (state.moved && dragRatio !== null) {
      onChange(dragRatio >= 0.5);
    } else {
      onChange(!muted);
    }
    setDragRatio(null);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      onChange(!muted);
    }
  };

  return (
    <button
      ref={trackRef}
      type="button"
      role="switch"
      aria-checked={!muted}
      aria-label={`${ariaLabel}: ${muted ? mutedLabel : activeLabel}`}
      data-testid={testId}
      dir="ltr"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={() => {
        dragRef.current = null;
        setDragRatio(null);
      }}
      onKeyDown={handleKeyDown}
      className={`sm-well-focus inline-flex min-h-[40px] select-none items-center gap-2 rounded-full bg-white/90 px-2.5 py-1 shadow-xs ring-1 ring-slate-200/80 ${className}`}
    >
      {/* Inline Speaker SVG whose sound waves retract & cross draws when muted */}
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className={`h-4 w-4 shrink-0 transition-colors ${
          isVisuallyMuted ? 'text-slate-400' : 'text-[#059669]'
        }`}
      >
        <path d="M11 5 6 9H3v6h3l5 4V5Z" />
        <path
          d="M15.5 8.5a5 5 0 0 1 0 7"
          style={{
            opacity: 1 - effectiveRatio,
            transformOrigin: '14px 12px',
            transform: `scale(${1 - effectiveRatio * 0.45})`,
            transition: dragRatio !== null ? 'none' : 'opacity 180ms ease, transform 180ms ease',
          }}
        />
        <path
          d="M18.5 5.8a9 9 0 0 1 0 12.4"
          style={{
            opacity: Math.max(0, 1 - effectiveRatio * 1.4),
            transformOrigin: '14px 12px',
            transform: `scale(${1 - effectiveRatio * 0.55})`,
            transition: dragRatio !== null ? 'none' : 'opacity 180ms ease, transform 180ms ease',
          }}
        />
        <line
          x1="4"
          y1="4"
          x2="20"
          y2="20"
          stroke="#e11d48"
          strokeWidth="2.2"
          strokeDasharray="24"
          strokeDashoffset={24 * (1 - effectiveRatio)}
          style={{
            transition: dragRatio !== null ? 'none' : 'stroke-dashoffset 200ms ease',
          }}
        />
      </svg>

      {/* Recessed Track + Raised White 3-Groove Thumb */}
      <span
        className={`sm-well relative flex h-7 w-[56px] shrink-0 items-center rounded-full p-1 transition-colors duration-200 ${
          isVisuallyMuted ? 'bg-slate-200' : 'bg-[#059669]'
        }`}
      >
        <span
          style={{
            transform: `translate3d(${(effectiveRatio * thumbTravelPx).toFixed(1)}px, 0, 0)`,
            transition: dragRatio !== null ? 'none' : 'transform 200ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
          className="flex h-5 w-5 items-center justify-center gap-[2px] rounded-full bg-white shadow-[0_2px_6px_rgba(15,23,42,0.22)]"
        >
          <span className="h-2.5 w-[1.5px] rounded-full bg-slate-300" />
          <span className="h-2.5 w-[1.5px] rounded-full bg-slate-400" />
          <span className="h-2.5 w-[1.5px] rounded-full bg-slate-300" />
        </span>
      </span>

      <span className="hidden text-[11px] font-extrabold text-slate-700 sm:inline">
        {muted ? mutedLabel : activeLabel}
      </span>
    </button>
  );
}

/* ============================================================================
 * 9. DeliveryTimeWheel (Mini Analog Clock + Vertical Drag Quarter-Hour Slot)
 * ========================================================================== */

export interface DeliveryTimeWheelProps {
  valueMinutes: number;
  onChangeMinutes: (nextMinutes: number) => void;
  title?: string;
  dragHint?: string;
  className?: string;
  'data-testid'?: string;
}

/**
 * Compact tactile quarter-hour delivery slot wheel (`9:00 AM` – `11:45 PM`)
 * with recessed inline SVG analog clock hands rotating in sync, vertically
 * clipped rolling digits, vertical drag (`15m / 24px`), arrow buttons, and
 * Up/Down keyboard controls.
 */
export function DeliveryTimeWheel({
  valueMinutes,
  onChangeMinutes,
  title = 'Delivery Time',
  dragHint = 'Drag or tap arrows',
  className = '',
  'data-testid': testId,
}: DeliveryTimeWheelProps) {
  const snapped = snapDeliverySlotMinutes(valueMinutes);
  const parts = formatDeliverySlotParts(snapped);
  const angles = computeClockHandAngles(snapped);

  const dragRef = useRef<{
    pointerId: number;
    startY: number;
    startMinutes: number;
  } | null>(null);

  const stepSlot = (deltaSteps: number) => {
    onChangeMinutes(snapDeliverySlotMinutes(snapped + deltaSteps * 15));
  };

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    dragRef.current = {
      pointerId: e.pointerId,
      startY: e.clientY,
      startMinutes: snapped,
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const state = dragRef.current;
    if (!state || state.pointerId !== e.pointerId) return;
    const next = computeDraggedSlotMinutes(
      state.startMinutes,
      e.clientY - state.startY
    );
    if (next !== snapped) {
      onChangeMinutes(next);
    }
  };

  const handlePointerUp = (e: PointerEvent<HTMLDivElement>) => {
    const state = dragRef.current;
    if (!state || state.pointerId !== e.pointerId) return;
    dragRef.current = null;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      stepSlot(1);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      stepSlot(-1);
    }
  };

  const h12Num = Number(parts.hourText);
  const minsNum = Number(parts.minuteText);

  return (
    <div
      data-testid={testId}
      className={`sm-key flex items-center justify-between gap-3 rounded-2xl p-3 ${className}`}
    >
      {/* Start: Recessed Mini Analog SVG Clock */}
      <div className="sm-well flex h-14 w-14 shrink-0 items-center justify-center rounded-full p-1.5">
        <svg viewBox="0 0 48 48" aria-hidden="true" className="h-full w-full">
          <circle cx="24" cy="24" r="21" fill="#ffffff" stroke="#d1fae5" strokeWidth="1.5" />
          {[0, 90, 180, 270].map((deg) => (
            <line
              key={deg}
              x1="24"
              y1="5.5"
              x2="24"
              y2="8.5"
              stroke="#059669"
              strokeWidth="1.8"
              strokeLinecap="round"
              transform={`rotate(${deg} 24 24)`}
            />
          ))}
          {/* Hour Hand */}
          <line
            x1="24"
            y1="24"
            x2="24"
            y2="13.5"
            stroke="#162c24"
            strokeWidth="2.4"
            strokeLinecap="round"
            style={{
              transformOrigin: '24px 24px',
              transform: `rotate(${angles.hourDeg}deg)`,
              transition: 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          />
          {/* Minute Hand */}
          <line
            x1="24"
            y1="24"
            x2="24"
            y2="9.5"
            stroke="#059669"
            strokeWidth="1.8"
            strokeLinecap="round"
            style={{
              transformOrigin: '24px 24px',
              transform: `rotate(${angles.minuteDeg}deg)`,
              transition: 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          />
          <circle cx="24" cy="24" r="2.2" fill="#059669" />
        </svg>
      </div>

      {/* Middle: Draggable Vertically Clipped Quarter-Hour Rolling Digits */}
      <div
        role="spinbutton"
        tabIndex={0}
        aria-label={title}
        aria-valuetext={parts.label}
        aria-valuemin={540}
        aria-valuemax={1425}
        aria-valuenow={snapped}
        data-testid={testId ? `${testId}-dial` : undefined}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onKeyDown={handleKeyDown}
        style={{ touchAction: 'none' }}
        className="sm-well-focus flex min-w-0 flex-1 cursor-ns-resize select-none flex-col items-center justify-center rounded-xl py-1 text-center"
      >
        <span className="text-[10px] font-bold text-slate-500">{title}</span>
        <div
          dir="ltr"
          className="mt-0.5 flex items-baseline justify-center gap-1 font-display text-2xl font-black text-[#162c24] tabular-nums"
        >
          <RollingCounter value={h12Num} />
          <span className="text-emerald-600">:</span>
          <span className="inline-flex items-center">
            {minsNum < 10 ? '0' : ''}
            <RollingCounter value={minsNum} />
          </span>
          <span className="ms-1 text-xs font-extrabold text-[#059669]">
            {parts.period}
          </span>
        </div>
        <span className="text-[10px] font-medium text-slate-400">{dragHint}</span>
      </div>

      {/* End: Crisp Emerald Up/Down Arrow Buttons */}
      <div className="flex shrink-0 flex-col gap-1.5">
        <button
          type="button"
          data-testid={testId ? `${testId}-up` : undefined}
          aria-label="Later 15 minutes"
          onClick={() => stepSlot(1)}
          className="sm-key-emerald flex h-8 w-8 items-center justify-center rounded-xl"
        >
          <svg
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            className="h-4 w-4"
          >
            <path d="m6 12 4-4 4 4" />
          </svg>
        </button>
        <button
          type="button"
          data-testid={testId ? `${testId}-down` : undefined}
          aria-label="Earlier 15 minutes"
          onClick={() => stepSlot(-1)}
          className="sm-key-emerald flex h-8 w-8 items-center justify-center rounded-xl"
        >
          <svg
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            className="h-4 w-4"
          >
            <path d="m6 8 4 4 4-4" />
          </svg>
        </button>
      </div>
    </div>
  );
}
