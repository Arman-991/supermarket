import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  SPLASH_DURATION_BUFFER_MS,
  SPLASH_STARTUP_GUARD_MS,
  computeSplashBackupTimeoutMs,
  shouldStartupGuardAdvance,
} from './splashPlaybackLogic';

describe('splashPlaybackLogic', () => {
  it('computes dynamic backup timeout as remaining duration + 1500ms buffer for any video length', () => {
    assert.equal(computeSplashBackupTimeoutMs(6, 0), 7500);
    assert.equal(computeSplashBackupTimeoutMs(10.027, 0), 11527);
    assert.equal(computeSplashBackupTimeoutMs(15, 0), 16500);
    assert.equal(computeSplashBackupTimeoutMs(10, 2.5), 9000);
    assert.equal(
      computeSplashBackupTimeoutMs(10, 10, SPLASH_DURATION_BUFFER_MS),
      1500
    );
  });

  it('returns null for NaN, Infinity, or non-positive durations so long videos are never cut off early', () => {
    assert.equal(computeSplashBackupTimeoutMs(NaN), null);
    assert.equal(computeSplashBackupTimeoutMs(Infinity), null);
    assert.equal(computeSplashBackupTimeoutMs(0), null);
    assert.equal(computeSplashBackupTimeoutMs(-3), null);
  });

  it('only lets the 4-second startup guard advance when playback has NOT started', () => {
    assert.equal(SPLASH_STARTUP_GUARD_MS, 4000);
    assert.equal(shouldStartupGuardAdvance(false), true);
    assert.equal(shouldStartupGuardAdvance(true), false);
  });
});
