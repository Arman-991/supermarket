import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  CENTER_LOGO_MOBILE_PX,
  CENTER_LOGO_SM_PX,
  HUB_BUBBLE_SPECS,
  getBubbleSizeClasses,
  getHubBubbleSpec,
  shouldTriggerFirstTimeOnboarding,
} from '../src/utils/hubBubbleLayout.ts';
import { DEFAULT_DEPARTMENTS_META } from '../src/utils/departmentsLogic.ts';

describe('hubBubbleLayout — single-screen 12-department floating bubble constellation', () => {
  it('defines specs for all 12 departments with unique IDs', () => {
    assert.equal(HUB_BUBBLE_SPECS.length, 12);
    const specIds = new Set(HUB_BUBBLE_SPECS.map((s) => s.id));
    assert.equal(specIds.size, 12);
    for (const dept of DEFAULT_DEPARTMENTS_META) {
      assert.ok(specIds.has(dept.id), `Missing bubble spec for ${dept.id}`);
    }
  });

  it('guarantees ALL 12 department bubbles are strictly BIGGER than the 58px center logo with exact sizes', () => {
    for (const spec of HUB_BUBBLE_SPECS) {
      assert.ok(
        spec.mobileDiameterPx > CENTER_LOGO_MOBILE_PX,
        `${spec.id} mobile diameter (${spec.mobileDiameterPx}px) must exceed center logo (${CENTER_LOGO_MOBILE_PX}px)`
      );
      assert.ok(
        spec.smDiameterPx > CENTER_LOGO_SM_PX,
        `${spec.id} sm diameter (${spec.smDiameterPx}px) must exceed center logo (${CENTER_LOGO_SM_PX}px)`
      );
    }
    assert.equal(CENTER_LOGO_MOBILE_PX, 58);
    assert.equal(getHubBubbleSpec('grocery').mobileDiameterPx, 84);
    assert.equal(getHubBubbleSpec('food-restaurants').mobileDiameterPx, 68);
    assert.equal(getHubBubbleSpec('pharmacy').mobileDiameterPx, 68);
    assert.equal(getHubBubbleSpec('home').mobileDiameterPx, 68);
    assert.equal(getHubBubbleSpec('flowers-gifts').mobileDiameterPx, 68);
    assert.equal(getHubBubbleSpec('cosmetics').mobileDiameterPx, 66);
    assert.equal(getHubBubbleSpec('mobile-cards').mobileDiameterPx, 62);
    assert.equal(getHubBubbleSpec('sweets-nuts').mobileDiameterPx, 62);
    assert.equal(getHubBubbleSpec('electronics').mobileDiameterPx, 62);
    assert.equal(getHubBubbleSpec('clothes').mobileDiameterPx, 62);
    assert.equal(getHubBubbleSpec('pet-shop').mobileDiameterPx, 62);
    assert.equal(getHubBubbleSpec('baby-toys').mobileDiameterPx, 62);
  });

  it('keeps all 12 bubbles strictly within a 360px wide mobile viewport with zero circle overlap', () => {
    const mobileWidth = 360;
    const mobileStageHeight = 560;
    for (const spec of HUB_BUBBLE_SPECS) {
      const cx = (spec.leftPct / 100) * mobileWidth;
      const cy = (spec.topPct / 100) * mobileStageHeight;
      const r = spec.mobileDiameterPx / 2;
      assert.ok(cx - r >= 12, `${spec.id} clips left edge (${cx - r})`);
      assert.ok(
        cx + r <= mobileWidth - 12,
        `${spec.id} clips right edge (${cx + r})`
      );
      assert.ok(cy - r >= 10, `${spec.id} clips top edge (${cy - r})`);
      assert.ok(
        cy + r <= mobileStageHeight - 20,
        `${spec.id} clips bottom edge (${cy + r})`
      );
    }
    for (let i = 0; i < HUB_BUBBLE_SPECS.length; i++) {
      for (let j = i + 1; j < HUB_BUBBLE_SPECS.length; j++) {
        const a = HUB_BUBBLE_SPECS[i];
        const b = HUB_BUBBLE_SPECS[j];
        const ax = (a.leftPct / 100) * mobileWidth;
        const ay = (a.topPct / 100) * mobileStageHeight;
        const bx = (b.leftPct / 100) * mobileWidth;
        const by = (b.topPct / 100) * mobileStageHeight;
        const dist = Math.hypot(ax - bx, ay - by);
        const minDist = a.mobileDiameterPx / 2 + b.mobileDiameterPx / 2 + 12;
        assert.ok(
          dist >= minDist,
          `Bubbles ${a.id} and ${b.id} too close (${dist.toFixed(1)}px < ${minDist}px)`
        );
      }
    }
  });

  it('uses staggered pop-in delays, float durations between 3.4s and 4.8s, and exact circle classes', () => {
    for (const spec of HUB_BUBBLE_SPECS) {
      assert.ok(spec.floatDurationSec >= 3.4 && spec.floatDurationSec <= 4.8);
      assert.ok(spec.popDelayMs >= 0);
    }
    assert.match(getBubbleSizeClasses('hero'), /w-\[84px\]/);
    assert.match(getBubbleSizeClasses('inner'), /w-\[68px\]/);
    assert.match(getBubbleSizeClasses('cosmetics'), /w-\[66px\]/);
    assert.match(getBubbleSizeClasses('outer'), /w-\[62px\]/);
  });

  it('triggers first-time onboarding only when no saved profile exists and not skipped this session', () => {
    assert.equal(
      shouldTriggerFirstTimeOnboarding({
        splashDone: true,
        profileLoading: false,
        hasSavedProfile: false,
        skippedThisSession: false,
      }),
      true
    );
    assert.equal(
      shouldTriggerFirstTimeOnboarding({
        splashDone: true,
        profileLoading: false,
        hasSavedProfile: false,
        skippedThisSession: true,
      }),
      false
    );
    assert.equal(
      shouldTriggerFirstTimeOnboarding({
        splashDone: true,
        profileLoading: false,
        hasSavedProfile: true,
        skippedThisSession: false,
      }),
      false
    );
    assert.equal(
      shouldTriggerFirstTimeOnboarding({
        splashDone: false,
        profileLoading: false,
        hasSavedProfile: false,
        skippedThisSession: false,
      }),
      false
    );
  });
});
