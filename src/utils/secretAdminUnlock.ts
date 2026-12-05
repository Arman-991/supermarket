export const APP_NAVIGATE_EVENT = 'snapmarket:navigate';

export interface SecretTapTracker {
  recordTap: (nowMs?: number) => boolean;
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
 * SPA route switcher between Customer Storefront (`/`) and Admin Panel (`/admin`)
 * without reloading the page (works cleanly inside Median.co Android APK WebView).
 */
export function navigateAppRoute(path: '/' | '/admin'): void {
  if (typeof window === 'undefined') return;
  const current = window.location.pathname;
  if (current !== path) {
    window.history.pushState({}, '', path);
  }
  window.dispatchEvent(new Event(APP_NAVIGATE_EVENT));
  window.scrollTo(0, 0);
}
