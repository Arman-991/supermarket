export const APP_NAVIGATE_EVENT = 'suppermart:navigate';
export const TEAM_LOGIN_MODAL_EVENT = 'suppermart:open-team-login';

export type AppPortalRoute = '/' | '/admin' | '/warehouse' | '/driver' | '/investor';

export interface SecretTapTracker {
  recordTap: (nowMs?: number) => boolean;
  reset: () => void;
}

export interface LogoSecretTapResult {
  count: number;
  requiredTaps: number;
  showHint: boolean;
  triggered: boolean;
}

export interface LogoSecretTapTracker {
  recordTap: (nowMs?: number) => LogoSecretTapResult;
  reset: () => void;
}

/**
 * Pure tap-window detector: triggers once the user taps `requiredTaps` times
 * within `windowMs` (default: 5 taps within 3000ms), then resets automatically.
 */
export function createSecretTapTracker(
  requiredTaps = 5,
  windowMs = 3000
): SecretTapTracker {
  let timestamps: number[] = [];

  return {
    recordTap(nowMs = Date.now()): boolean {
      const cutoff = nowMs - windowMs;
      timestamps = timestamps.filter((ts) => ts >= cutoff);
      timestamps.push(nowMs);
      if (timestamps.length >= requiredTaps) {
        timestamps = [];
        return true;
      }
      return false;
    },
    reset(): void {
      timestamps = [];
    },
  };
}

/**
 * 10-tap logo detector with a rolling 3-second inactivity reset.
 * - If > resetIdleMs elapse since the previous tap, resets tapCount to 0 first.
 * - Shows a subtle counter hint when tapCount >= 6 and < requiredTaps.
 * - Triggers & resets to 0 when tapCount reaches requiredTaps (10).
 */
export function createLogoSecretTapTracker(
  requiredTaps = 10,
  resetIdleMs = 3000
): LogoSecretTapTracker {
  let tapCount = 0;
  let lastTapMs = 0;

  return {
    recordTap(nowMs = Date.now()): LogoSecretTapResult {
      if (lastTapMs > 0 && nowMs - lastTapMs > resetIdleMs) {
        tapCount = 0;
      }
      lastTapMs = nowMs;
      tapCount += 1;

      if (tapCount >= requiredTaps) {
        tapCount = 0;
        lastTapMs = 0;
        return {
          count: 0,
          requiredTaps,
          showHint: false,
          triggered: true,
        };
      }

      return {
        count: tapCount,
        requiredTaps,
        showHint: tapCount >= 6 && tapCount < requiredTaps,
        triggered: false,
      };
    },
    reset(): void {
      tapCount = 0;
      lastTapMs = 0;
    },
  };
}

/**
 * Dispatches a global event to open the Team & Owner Login Modal.
 */
export function openTeamLoginModal(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event(TEAM_LOGIN_MODAL_EVENT));
}

/**
 * SPA route switcher between Customer Storefront (`/`), Admin (`/admin`),
 * Warehouse (`/warehouse`), and Driver (`/driver`) without reloading the page.
 */
export function navigateAppRoute(path: AppPortalRoute): void {
  if (typeof window === 'undefined') return;
  const current = window.location.pathname;
  if (current !== path) {
    window.history.pushState({}, '', path);
  }
  window.dispatchEvent(new Event(APP_NAVIGATE_EVENT));
  window.scrollTo(0, 0);
}
