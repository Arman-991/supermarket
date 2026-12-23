import type { DepartmentId } from '../types/grocery';

export type BubbleSizeTier = 'hero' | 'inner' | 'cosmetics' | 'outer';

export interface HubBubbleSpec {
  id: DepartmentId;
  tier: BubbleSizeTier;
  topPct: number;
  leftPct: number;
  mobileDiameterPx: number;
  smDiameterPx: number;
  popDelayMs: number;
  floatVariant: 'a' | 'b';
  floatDurationSec: number;
  floatDelaySec: number;
}

export const CENTER_LOGO_TOP_PCT = 50;
export const CENTER_LOGO_LEFT_PCT = 50;
export const CENTER_LOGO_MOBILE_PX = 86;
export const CENTER_LOGO_SM_PX = 94;

export const ONBOARDING_SKIPPED_SESSION_KEY = 'suppermart_onboarding_skipped';

/**
 * Single-screen zero-scroll 12-department circular bubble constellation.
 * Locked LTR coordinates (topPct / leftPct) with transform: translate(-50%, -50%).
 * Inner-ring bubbles sit cleanly near the larger center Suppermart logo (86px mobile / 94px sm+)
 * so neither circles nor multi-word trilingual labels ever overlap neighboring department photos
 * on mobile phones (360px–430px) or desktop viewports.
 */
export const HUB_BUBBLE_SPECS: readonly HubBubbleSpec[] = [
  // 1. Grocery (Hero Top Circle, Open badge): 94x94 mobile / 100x100 sm+
  {
    id: 'grocery',
    tier: 'hero',
    topPct: 11.5,
    leftPct: 50,
    mobileDiameterPx: 94,
    smDiameterPx: 100,
    popDelayMs: 0,
    floatVariant: 'a',
    floatDurationSec: 3.6,
    floatDelaySec: 0,
  },

  // 2–5. Inner Ring (pulled closer to center to eliminate text collisions with outer photos): 78x78 mobile / 84x84 sm+
  {
    id: 'food-restaurants',
    tier: 'inner',
    topPct: 29.5,
    leftPct: 30,
    mobileDiameterPx: 78,
    smDiameterPx: 84,
    popDelayMs: 40,
    floatVariant: 'b',
    floatDurationSec: 4.1,
    floatDelaySec: 0.35,
  },
  {
    id: 'pharmacy',
    tier: 'inner',
    topPct: 29.5,
    leftPct: 70,
    mobileDiameterPx: 78,
    smDiameterPx: 84,
    popDelayMs: 80,
    floatVariant: 'a',
    floatDurationSec: 3.9,
    floatDelaySec: 0.7,
  },
  {
    id: 'home',
    tier: 'inner',
    topPct: 67.5,
    leftPct: 30,
    mobileDiameterPx: 78,
    smDiameterPx: 84,
    popDelayMs: 120,
    floatVariant: 'a',
    floatDurationSec: 4.4,
    floatDelaySec: 0.2,
  },
  {
    id: 'flowers-gifts',
    tier: 'inner',
    topPct: 67.5,
    leftPct: 70,
    mobileDiameterPx: 78,
    smDiameterPx: 84,
    popDelayMs: 160,
    floatVariant: 'b',
    floatDurationSec: 4.2,
    floatDelaySec: 0.55,
  },

  // 6. Cosmetics (Bottom Center): 78x78 mobile / 84x84 sm+
  {
    id: 'cosmetics',
    tier: 'cosmetics',
    topPct: 86,
    leftPct: 50,
    mobileDiameterPx: 78,
    smDiameterPx: 84,
    popDelayMs: 200,
    floatVariant: 'a',
    floatDurationSec: 3.8,
    floatDelaySec: 0.9,
  },

  // 7–12. Outer Ring: 74x74 mobile / 80x80 sm+
  {
    id: 'mobile-cards',
    tier: 'outer',
    topPct: 11.5,
    leftPct: 15,
    mobileDiameterPx: 74,
    smDiameterPx: 80,
    popDelayMs: 240,
    floatVariant: 'b',
    floatDurationSec: 4.6,
    floatDelaySec: 0.15,
  },
  {
    id: 'sweets-nuts',
    tier: 'outer',
    topPct: 11.5,
    leftPct: 85,
    mobileDiameterPx: 74,
    smDiameterPx: 80,
    popDelayMs: 280,
    floatVariant: 'a',
    floatDurationSec: 4.5,
    floatDelaySec: 0.45,
  },
  {
    id: 'electronics',
    tier: 'outer',
    topPct: 50,
    leftPct: 14,
    mobileDiameterPx: 74,
    smDiameterPx: 80,
    popDelayMs: 320,
    floatVariant: 'b',
    floatDurationSec: 3.5,
    floatDelaySec: 0.65,
  },
  {
    id: 'clothes',
    tier: 'outer',
    topPct: 50,
    leftPct: 86,
    mobileDiameterPx: 74,
    smDiameterPx: 80,
    popDelayMs: 360,
    floatVariant: 'a',
    floatDurationSec: 4.7,
    floatDelaySec: 0.25,
  },
  {
    id: 'pet-shop',
    tier: 'outer',
    topPct: 87.5,
    leftPct: 15,
    mobileDiameterPx: 74,
    smDiameterPx: 80,
    popDelayMs: 400,
    floatVariant: 'a',
    floatDurationSec: 4.3,
    floatDelaySec: 0.8,
  },
  {
    id: 'baby-toys',
    tier: 'outer',
    topPct: 87.5,
    leftPct: 85,
    mobileDiameterPx: 74,
    smDiameterPx: 80,
    popDelayMs: 440,
    floatVariant: 'b',
    floatDurationSec: 4.8,
    floatDelaySec: 0.4,
  },
];

const SPEC_MAP = new Map<DepartmentId, HubBubbleSpec>(
  HUB_BUBBLE_SPECS.map((spec) => [spec.id, spec])
);

export function getHubBubbleSpec(id: DepartmentId, fallbackIndex = 0): HubBubbleSpec {
  const existing = SPEC_MAP.get(id);
  if (existing) return existing;
  return {
    id,
    tier: 'outer',
    topPct: 50,
    leftPct: 50,
    mobileDiameterPx: 74,
    smDiameterPx: 80,
    popDelayMs: fallbackIndex * 40,
    floatVariant: fallbackIndex % 2 === 0 ? 'a' : 'b',
    floatDurationSec: 4.0,
    floatDelaySec: 0,
  };
}

export function getBubbleSizeClasses(tier: BubbleSizeTier): string {
  if (tier === 'hero') return 'w-[94px] h-[94px] sm:w-[100px] sm:h-[100px]';
  if (tier === 'inner') return 'w-[78px] h-[78px] sm:w-[84px] sm:h-[84px]';
  if (tier === 'cosmetics') return 'w-[78px] h-[78px] sm:w-[84px] sm:h-[84px]';
  return 'w-[74px] h-[74px] sm:w-[80px] sm:h-[80px]';
}

export interface OnboardingVisibilityInput {
  splashDone: boolean;
  profileLoading: boolean;
  hasSavedProfile: boolean;
  skippedThisSession: boolean;
  autostartBypass?: boolean;
}

export function shouldTriggerFirstTimeOnboarding(
  input: OnboardingVisibilityInput
): boolean {
  if (!input.splashDone) return false;
  if (input.profileLoading) return false;
  if (input.autostartBypass) return false;
  if (input.hasSavedProfile) return false;
  if (input.skippedThisSession) return false;
  return true;
}
