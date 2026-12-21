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

export const CENTER_LOGO_TOP_PCT = 52;
export const CENTER_LOGO_LEFT_PCT = 50;
export const CENTER_LOGO_MOBILE_PX = 58;
export const CENTER_LOGO_SM_PX = 58;

export const ONBOARDING_SKIPPED_SESSION_KEY = 'suppermart_onboarding_skipped';

/**
 * Single-screen zero-scroll 12-department circular bubble constellation.
 * Locked LTR coordinates (topPct / leftPct) with transform: translate(-50%, -50%).
 * Every department bubble (62px–84px) is strictly larger than the compact center
 * SupperMart logo (58px) with generous non-overlapping spacing on 360px–420px phones.
 */
export const HUB_BUBBLE_SPECS: readonly HubBubbleSpec[] = [
  // 1. Grocery (Hero Top Circle, Open badge): 84x84
  {
    id: 'grocery',
    tier: 'hero',
    topPct: 17,
    leftPct: 50,
    mobileDiameterPx: 84,
    smDiameterPx: 84,
    popDelayMs: 0,
    floatVariant: 'a',
    floatDurationSec: 3.6,
    floatDelaySec: 0,
  },

  // 2–5. Inner Ring: 68x68
  {
    id: 'food-restaurants',
    tier: 'inner',
    topPct: 36,
    leftPct: 28,
    mobileDiameterPx: 68,
    smDiameterPx: 68,
    popDelayMs: 40,
    floatVariant: 'b',
    floatDurationSec: 4.1,
    floatDelaySec: 0.35,
  },
  {
    id: 'pharmacy',
    tier: 'inner',
    topPct: 36,
    leftPct: 72,
    mobileDiameterPx: 68,
    smDiameterPx: 68,
    popDelayMs: 80,
    floatVariant: 'a',
    floatDurationSec: 3.9,
    floatDelaySec: 0.7,
  },
  {
    id: 'home',
    tier: 'inner',
    topPct: 68,
    leftPct: 28,
    mobileDiameterPx: 68,
    smDiameterPx: 68,
    popDelayMs: 120,
    floatVariant: 'a',
    floatDurationSec: 4.4,
    floatDelaySec: 0.2,
  },
  {
    id: 'flowers-gifts',
    tier: 'inner',
    topPct: 68,
    leftPct: 72,
    mobileDiameterPx: 68,
    smDiameterPx: 68,
    popDelayMs: 160,
    floatVariant: 'b',
    floatDurationSec: 4.2,
    floatDelaySec: 0.55,
  },

  // 6. Cosmetics (Bottom Center): 66x66
  {
    id: 'cosmetics',
    tier: 'cosmetics',
    topPct: 81,
    leftPct: 50,
    mobileDiameterPx: 66,
    smDiameterPx: 66,
    popDelayMs: 200,
    floatVariant: 'a',
    floatDurationSec: 3.8,
    floatDelaySec: 0.9,
  },

  // 7–12. Outer Ring: 62x62 (strictly bigger than 58px center logo, safely padded on 360px)
  {
    id: 'mobile-cards',
    tier: 'outer',
    topPct: 13,
    leftPct: 17,
    mobileDiameterPx: 62,
    smDiameterPx: 62,
    popDelayMs: 240,
    floatVariant: 'b',
    floatDurationSec: 4.6,
    floatDelaySec: 0.15,
  },
  {
    id: 'sweets-nuts',
    tier: 'outer',
    topPct: 13,
    leftPct: 83,
    mobileDiameterPx: 62,
    smDiameterPx: 62,
    popDelayMs: 280,
    floatVariant: 'a',
    floatDurationSec: 4.5,
    floatDelaySec: 0.45,
  },
  {
    id: 'electronics',
    tier: 'outer',
    topPct: 52,
    leftPct: 14,
    mobileDiameterPx: 62,
    smDiameterPx: 62,
    popDelayMs: 320,
    floatVariant: 'b',
    floatDurationSec: 3.5,
    floatDelaySec: 0.65,
  },
  {
    id: 'clothes',
    tier: 'outer',
    topPct: 52,
    leftPct: 86,
    mobileDiameterPx: 62,
    smDiameterPx: 62,
    popDelayMs: 360,
    floatVariant: 'a',
    floatDurationSec: 4.7,
    floatDelaySec: 0.25,
  },
  {
    id: 'pet-shop',
    tier: 'outer',
    topPct: 86,
    leftPct: 17,
    mobileDiameterPx: 62,
    smDiameterPx: 62,
    popDelayMs: 400,
    floatVariant: 'a',
    floatDurationSec: 4.3,
    floatDelaySec: 0.8,
  },
  {
    id: 'baby-toys',
    tier: 'outer',
    topPct: 86,
    leftPct: 83,
    mobileDiameterPx: 62,
    smDiameterPx: 62,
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
    topPct: 52,
    leftPct: 50,
    mobileDiameterPx: 62,
    smDiameterPx: 62,
    popDelayMs: fallbackIndex * 40,
    floatVariant: fallbackIndex % 2 === 0 ? 'a' : 'b',
    floatDurationSec: 4.0,
    floatDelaySec: 0,
  };
}

export function getBubbleSizeClasses(tier: BubbleSizeTier): string {
  if (tier === 'hero') return 'w-[84px] h-[84px]';
  if (tier === 'inner') return 'w-[68px] h-[68px]';
  if (tier === 'cosmetics') return 'w-[66px] h-[66px]';
  return 'w-[62px] h-[62px]';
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
