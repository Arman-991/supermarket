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

describe('hubBubbleLayout — 12-department floating bubble constellation', () => {
  it('defines specs for all 12 departments with unique IDs', () => {
    assert.equal(HUB_BUBBLE_SPECS.length, 12);
    const specIds = new Set(HUB_BUBBLE_SPECS.map((s) => s.id));
    assert.equal(specIds.size, 12);
    for (const dept of DEFAULT_DEPARTMENTS_META) {
      assert.ok(specIds.has(dept.id), `Missing bubble spec for ${dept.id}`);
    }
  });

  it('guarantees ALL 12 department bubbles are strictly BIGGER than the center logo', () => {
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
    const grocery = getHubBubbleSpec('grocery');
    assert.equal(grocery.tier, 'hero');
    assert.equal(grocery.mobileDiameterPx, 96);
    assert.equal(grocery.smDiameterPx, 110);
  });

  it('keeps all 12 bubbles strictly within a 390px wide mobile viewport with zero edge clipping', () => {
    const mobileWidth = 390;
    const mobileStageHeight = 560;
    for (const spec of HUB_BUBBLE_SPECS) {
      const cx = (spec.leftPct / 100) * mobileWidth;
      const cy = (spec.topPct / 100) * mobileStageHeight;
      const r = spec.mobileDiameterPx / 2;
      assert.ok(cx - r >= 8, `${spec.id} clips left edge (${cx - r})`);
      assert.ok(
        cx + r <= mobileWidth - 8,
        `${spec.id} clips right edge (${cx + r})`
      );
      assert.ok(cy - r >= 10, `${spec.id} clips top edge (${cy - r})`);
      assert.ok(
        cy + r <= mobileStageHeight - 20,
        `${spec.id} clips bottom edge (${cy + r})`
      );
    }
  });

  it('uses staggered pop-in delays and float durations between 3.4s and 4.8s', () => {
    for (const spec of HUB_BUBBLE_SPECS) {
      assert.ok(spec.floatDurationSec >= 3.4 && spec.floatDurationSec <= 4.8);
      assert.ok(spec.popDelayMs >= 0);
    }
    assert.match(getBubbleSizeClasses('hero'), /w-\[96px\]/);
    assert.match(getBubbleSizeClasses('inner'), /w-\[84px\]/);
    assert.match(getBubbleSizeClasses('outer'), /w-\[74px\]/);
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
