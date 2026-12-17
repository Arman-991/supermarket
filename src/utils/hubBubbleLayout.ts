import type { DepartmentId } from '../types/grocery';

export type BubbleSizeTier = 'hero' | 'inner' | 'outer';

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

export const CENTER_LOGO_TOP_PCT = 52;
export const CENTER_LOGO_LEFT_PCT = 50;
export const CENTER_LOGO_MOBILE_PX = 66;
export const CENTER_LOGO_SM_PX = 76;

export const ONBOARDING_SKIPPED_SESSION_KEY = 'suppermart_onboarding_skipped';

/**
 * Full-viewport organic 12-department bubble constellation.
 * Every single department bubble (74px–96px mobile, 86px–110px sm+) is
 * strictly larger than the intentionally compact center Suppermart logo (66px / 76px).
 */
export const HUB_BUBBLE_SPECS: readonly HubBubbleSpec[] = [
  // Hero Bubble (96px mobile / 110px sm)
  {
    id: 'grocery',
    tier: 'hero',
    topPct: 20,
    leftPct: 50,
    mobileDiameterPx: 96,
    smDiameterPx: 110,
    popDelayMs: 0,
    floatVariant: 'a',
    floatDurationSec: 3.6,
    floatDelaySec: 0,
  },

  // Large Inner Bubbles (84px mobile / 96px sm)
  {
    id: 'food-restaurants',
    tier: 'inner',
    topPct: 35,
    leftPct: 26,
    mobileDiameterPx: 84,
    smDiameterPx: 96,
    popDelayMs: 45,
    floatVariant: 'b',
    floatDurationSec: 4.1,
    floatDelaySec: 0.35,
  },
  {
    id: 'pharmacy',
    tier: 'inner',
    topPct: 35,
    leftPct: 74,
    mobileDiameterPx: 84,
    smDiameterPx: 96,
    popDelayMs: 90,
    floatVariant: 'a',
    floatDurationSec: 3.9,
    floatDelaySec: 0.7,
  },
  {
    id: 'home',
    tier: 'inner',
    topPct: 68,
    leftPct: 26,
    mobileDiameterPx: 84,
    smDiameterPx: 96,
    popDelayMs: 135,
    floatVariant: 'a',
    floatDurationSec: 4.4,
    floatDelaySec: 0.2,
  },
  {
    id: 'flowers-gifts',
    tier: 'inner',
    topPct: 68,
    leftPct: 74,
    mobileDiameterPx: 84,
    smDiameterPx: 96,
    popDelayMs: 180,
    floatVariant: 'b',
    floatDurationSec: 4.2,
    floatDelaySec: 0.55,
  },
  {
    id: 'cosmetics',
    tier: 'inner',
    topPct: 81,
    leftPct: 50,
    mobileDiameterPx: 84,
    smDiameterPx: 96,
    popDelayMs: 225,
    floatVariant: 'a',
    floatDurationSec: 3.8,
    floatDelaySec: 0.9,
  },

  // Medium-Large Outer Bubbles (74px mobile / 86px sm)
  {
    id: 'mobile-cards',
    tier: 'outer',
    topPct: 12,
    leftPct: 18,
    mobileDiameterPx: 74,
    smDiameterPx: 86,
    popDelayMs: 270,
    floatVariant: 'b',
    floatDurationSec: 4.6,
    floatDelaySec: 0.15,
  },
  {
    id: 'sweets-nuts',
    tier: 'outer',
    topPct: 12,
    leftPct: 82,
    mobileDiameterPx: 74,
    smDiameterPx: 86,
    popDelayMs: 315,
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
    smDiameterPx: 86,
    popDelayMs: 360,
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
    smDiameterPx: 86,
    popDelayMs: 405,
    floatVariant: 'a',
    floatDurationSec: 4.7,
    floatDelaySec: 0.25,
  },
  {
    id: 'pet-shop',
    tier: 'outer',
    topPct: 87,
    leftPct: 18,
    mobileDiameterPx: 74,
    smDiameterPx: 86,
    popDelayMs: 450,
    floatVariant: 'a',
    floatDurationSec: 4.3,
    floatDelaySec: 0.8,
  },
  {
    id: 'baby-toys',
    tier: 'outer',
    topPct: 87,
    leftPct: 82,
    mobileDiameterPx: 74,
    smDiameterPx: 86,
    popDelayMs: 495,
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
    smDiameterPx: 86,
    popDelayMs: fallbackIndex * 45,
    floatVariant: fallbackIndex % 2 === 0 ? 'a' : 'b',
    floatDurationSec: 4.0,
    floatDelaySec: 0,
  };
}

export function getBubbleSizeClasses(tier: BubbleSizeTier): string {
  if (tier === 'hero') return 'h-[96px] w-[96px] sm:h-[110px] sm:w-[110px]';
  if (tier === 'inner') return 'h-[84px] w-[84px] sm:h-[96px] sm:w-[96px]';
  return 'h-[74px] w-[74px] sm:h-[86px] sm:w-[86px]';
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
