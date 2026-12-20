export const DELIVERY_WHEEL_MIN_MINUTES = 9 * 60; // 9:00 AM
export const DELIVERY_WHEEL_MAX_MINUTES = 23 * 60 + 45; // 11:45 PM
export const DELIVERY_WHEEL_STEP_MINUTES = 15;
export const DELIVERY_WHEEL_DRAG_PX_PER_STEP = 24;
export const HOLD_TO_DELETE_DURATION_MS = 900;

/**
 * Clamp and snap any minute-of-day value to the nearest 15-minute delivery slot
 * between 9:00 AM (540) and 11:45 PM (1425).
 */
export function snapDeliverySlotMinutes(minutes: number): number {
  if (!Number.isFinite(minutes)) return DELIVERY_WHEEL_MIN_MINUTES;
  const clamped = Math.max(
    DELIVERY_WHEEL_MIN_MINUTES,
    Math.min(DELIVERY_WHEEL_MAX_MINUTES, minutes)
  );
  const offset = clamped - DELIVERY_WHEEL_MIN_MINUTES;
  const snappedSteps = Math.round(offset / DELIVERY_WHEEL_STEP_MINUTES);
  return (
    DELIVERY_WHEEL_MIN_MINUTES + snappedSteps * DELIVERY_WHEEL_STEP_MINUTES
  );
}

/**
 * Convert vertical drag delta in pixels into a snapped quarter-hour delivery slot.
 * Dragging up (negative deltaY) advances time forward; dragging down moves earlier.
 */
export function computeDraggedSlotMinutes(
  startMinutes: number,
  deltaY: number
): number {
  const rawSteps = Math.round(-deltaY / DELIVERY_WHEEL_DRAG_PX_PER_STEP);
  return snapDeliverySlotMinutes(
    startMinutes + rawSteps * DELIVERY_WHEEL_STEP_MINUTES
  );
}

/**
 * Compute hour and minute analog clock hand rotation angles in degrees
 * (0 deg = 12 o'clock, clockwise positive).
 */
export function computeClockHandAngles(totalMinutes: number): {
  hourDeg: number;
  minuteDeg: number;
} {
  const normalized = ((totalMinutes % (24 * 60)) + 24 * 60) % (24 * 60);
  const hours = Math.floor(normalized / 60) % 12;
  const mins = normalized % 60;
  return {
    minuteDeg: mins * 6,
    hourDeg: hours * 30 + mins * 0.5,
  };
}

/**
 * Format minute-of-day as crisp 12-hour slot parts (e.g. "10:15", "AM").
 */
export function formatDeliverySlotParts(totalMinutes: number): {
  hourText: string;
  minuteText: string;
  period: 'AM' | 'PM';
  label: string;
} {
  const snapped = snapDeliverySlotMinutes(totalMinutes);
  const h24 = Math.floor(snapped / 60);
  const mins = snapped % 60;
  const period: 'AM' | 'PM' = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  const hourText = String(h12);
  const minuteText = String(mins).padStart(2, '0');
  return {
    hourText,
    minuteText,
    period,
    label: `${hourText}:${minuteText} ${period}`,
  };
}

/**
 * Determine whether a horizontal swipe commits the row action.
 * In LTR: swipe left (negative deltaX) reveals trailing action.
 * In RTL: swipe right (positive deltaX) reveals trailing action.
 */
export function evaluateSwipeCommit(params: {
  deltaX: number;
  rowWidth: number;
  velocityPxPerMs: number;
  isRtl: boolean;
}): {
  signedRevealPx: number;
  shouldCommit: boolean;
} {
  const safeWidth = Math.max(120, params.rowWidth);
  // Reveal distance is always >= 0 in the active swipe direction
  const rawReveal = params.isRtl ? params.deltaX : -params.deltaX;
  const signedRevealPx = Math.max(0, rawReveal);
  const directionalVelocity = params.isRtl
    ? params.velocityPxPerMs
    : -params.velocityPxPerMs;

  const passedDistance = signedRevealPx >= safeWidth * 0.33;
  const passedFlick = signedRevealPx >= 42 && directionalVelocity >= 0.55;
  return {
    signedRevealPx,
    shouldCommit: passedDistance || passedFlick,
  };
}

/**
 * Compute hold-to-delete normalized fill progress in [0, 1] from elapsed ms.
 */
export function computeHoldProgress(
  elapsedMs: number,
  durationMs: number = HOLD_TO_DELETE_DURATION_MS
): number {
  if (durationMs <= 0) return 1;
  return Math.max(0, Math.min(1, elapsedMs / durationMs));
}

/**
 * Default sensible scheduled slot: next quarter hour >= 9:00 AM, capped at 11:45 PM.
 */
export function getDefaultScheduledSlotMinutes(now: Date = new Date()): number {
  const raw = now.getHours() * 60 + now.getMinutes() + 45;
  const roundedUp =
    Math.ceil(raw / DELIVERY_WHEEL_STEP_MINUTES) * DELIVERY_WHEEL_STEP_MINUTES;
  return snapDeliverySlotMinutes(roundedUp);
}
