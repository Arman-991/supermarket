export const SPLASH_STARTUP_GUARD_MS = 4000;
export const SPLASH_DURATION_BUFFER_MS = 1500;
export const SPLASH_FADE_OUT_MS = 300;

/**
 * Computes the dynamic backup timeout (in ms) once the splash video starts playing.
 * Returns null if duration is not yet finite/positive so a video is never cut off early.
 */
export function computeSplashBackupTimeoutMs(
  durationSeconds: number,
  currentTimeSeconds = 0,
  bufferMs = SPLASH_DURATION_BUFFER_MS
): number | null {
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) {
    return null;
  }
  const safeCurrentTime =
    Number.isFinite(currentTimeSeconds) && currentTimeSeconds > 0
      ? currentTimeSeconds
      : 0;
  const remainingSeconds = Math.max(0, durationSeconds - safeCurrentTime);
  return Math.round(remainingSeconds * 1000) + Math.max(0, bufferMs);
}

/**
 * Determines whether the startup autoplay-blocked guard should advance past the splash.
 */
export function shouldStartupGuardAdvance(hasStartedPlaying: boolean): boolean {
  return !hasStartedPlaying;
}
