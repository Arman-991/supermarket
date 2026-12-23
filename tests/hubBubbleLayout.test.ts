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

import { DEPARTMENT_DEFAULT_IMAGES } from '../src/data/departmentAssets.ts';

describe('hubBubbleLayout — single-screen 12-department floating bubble constellation', () => {
  it('defines specs and cropped /assets/departments/ photos for all 12 departments', () => {
    assert.equal(HUB_BUBBLE_SPECS.length, 12);
    const specIds = new Set(HUB_BUBBLE_SPECS.map((s) => s.id));
    assert.equal(specIds.size, 12);
    for (const dept of DEFAULT_DEPARTMENTS_META) {
      assert.ok(specIds.has(dept.id), `Missing bubble spec for ${dept.id}`);
      assert.equal(
        DEPARTMENT_DEFAULT_IMAGES[dept.id],
        `/assets/departments/${dept.id}.jpg`
      );
    }
  });

  it('uses an enlarged center logo (86px/94px) and balanced enlarged department circles', () => {
    assert.equal(CENTER_LOGO_MOBILE_PX, 86);
    assert.equal(CENTER_LOGO_SM_PX, 94);
    assert.equal(getHubBubbleSpec('grocery').mobileDiameterPx, 94);
    assert.equal(getHubBubbleSpec('food-restaurants').mobileDiameterPx, 78);
    assert.equal(getHubBubbleSpec('pharmacy').mobileDiameterPx, 78);
    assert.equal(getHubBubbleSpec('home').mobileDiameterPx, 78);
    assert.equal(getHubBubbleSpec('flowers-gifts').mobileDiameterPx, 78);
    assert.equal(getHubBubbleSpec('cosmetics').mobileDiameterPx, 78);
    assert.equal(getHubBubbleSpec('mobile-cards').mobileDiameterPx, 74);
    assert.equal(getHubBubbleSpec('sweets-nuts').mobileDiameterPx, 74);
    assert.equal(getHubBubbleSpec('electronics').mobileDiameterPx, 74);
    assert.equal(getHubBubbleSpec('clothes').mobileDiameterPx, 74);
    assert.equal(getHubBubbleSpec('pet-shop').mobileDiameterPx, 74);
    assert.equal(getHubBubbleSpec('baby-toys').mobileDiameterPx, 74);
  });

  it('keeps all 12 bubbles and their labels overlap-free on mobile (360x630) and compact desktop (460x580)', () => {
    const cases = [
      { name: 'mobile-360x630', width: 360, height: 630, isSm: false },
      { name: 'compact-460x580', width: 460, height: 580, isSm: true },
    ];
    for (const c of cases) {
      const centerD = c.isSm ? CENTER_LOGO_SM_PX : CENTER_LOGO_MOBILE_PX;
      const centerX = c.width * 0.5;
      const centerY = c.height * 0.5;
      for (const spec of HUB_BUBBLE_SPECS) {
        const d = c.isSm ? spec.smDiameterPx : spec.mobileDiameterPx;
        const cx = (spec.leftPct / 100) * c.width;
        const cy = (spec.topPct / 100) * c.height;
        const r = d / 2;
        assert.ok(cx - r >= 6, `${c.name}: ${spec.id} clips left edge (${cx - r})`);
        assert.ok(cx + r <= c.width - 6, `${c.name}: ${spec.id} clips right edge (${cx + r})`);
        assert.ok(cy - r >= 6, `${c.name}: ${spec.id} clips top edge (${cy - r})`);
        assert.ok(cy + r <= c.height - 20, `${c.name}: ${spec.id} clips bottom edge (${cy + r})`);
        const distCenter = Math.hypot(cx - centerX, cy - centerY);
        assert.ok(
          distCenter >= r + centerD / 2 + 12,
          `${c.name}: ${spec.id} too close to center logo (${distCenter.toFixed(1)}px)`
        );
      }
      for (let i = 0; i < HUB_BUBBLE_SPECS.length; i++) {
        for (let j = i + 1; j < HUB_BUBBLE_SPECS.length; j++) {
          const a = HUB_BUBBLE_SPECS[i];
          const b = HUB_BUBBLE_SPECS[j];
          const ad = c.isSm ? a.smDiameterPx : a.mobileDiameterPx;
          const bd = c.isSm ? b.smDiameterPx : b.mobileDiameterPx;
          const ax = (a.leftPct / 100) * c.width;
          const ay = (a.topPct / 100) * c.height;
          const bx = (b.leftPct / 100) * c.width;
          const by = (b.topPct / 100) * c.height;
          const dist = Math.hypot(ax - bx, ay - by);
          const minDist = ad / 2 + bd / 2 + 12;
          assert.ok(
            dist >= minDist,
            `${c.name}: Bubbles ${a.id} and ${b.id} too close (${dist.toFixed(1)}px < ${minDist}px)`
          );
        }
      }
    }
  });

  it('uses staggered pop-in delays, float durations between 3.4s and 4.8s, and exact circle classes', () => {
    for (const spec of HUB_BUBBLE_SPECS) {
      assert.ok(spec.floatDurationSec >= 3.4 && spec.floatDurationSec <= 4.8);
      assert.ok(spec.popDelayMs >= 0);
    }
    assert.match(getBubbleSizeClasses('hero'), /w-\[94px\]/);
    assert.match(getBubbleSizeClasses('inner'), /w-\[78px\]/);
    assert.match(getBubbleSizeClasses('cosmetics'), /w-\[78px\]/);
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
