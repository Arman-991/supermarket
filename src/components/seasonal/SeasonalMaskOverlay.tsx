import { useEffect, useState } from 'react';
import {
  isSeasonalMaskDarkSurface,
  type SeasonalMaskConfig,
  type SeasonalStampId,
} from '../../config/seasonalMaskPresets';
import type { Language } from '../../types/grocery';

/**
 * STRICT PNG-ONLY SEASONAL MASK OVERLAY
 * - ZERO hand-drawn cartoon SVGs anywhere.
 * - All decorative artwork comes strictly from transparent PNG/WebP <img> URLs
 *   (defaulting to /assets/awning-snow.png, /assets/pine-garland-left.png,
 *   /assets/pine-garland-right.png, /assets/card-bow-corner.png).
 * - Any missing/failed image hides silently via onError (zero broken icons, zero SVG clip art).
 */

/**
 * Layer 0: Deep Festive Canvas Backdrop (`bg-[#0F4C36]` gradient + optional uploaded background image).
 */
export function SeasonalMaskBackdrop({
  mask,
  contained = false,
}: {
  mask: SeasonalMaskConfig;
  contained?: boolean;
}) {
  const [bgFailed, setBgFailed] = useState(false);
  const bgUrl = mask.backgroundImageUrl.trim();

  useEffect(() => {
    setBgFailed(false);
  }, [bgUrl]);

  if (!mask.enabled || mask.presetId === 'everyday_off') {
    return null;
  }

  const isDark = isSeasonalMaskDarkSurface(mask);

  return (
    <div
      aria-hidden="true"
      data-testid={contained ? 'seasonal-mask-backdrop-preview' : 'seasonal-mask-backdrop'}
      data-seasonal-mask-preset={mask.presetId}
      className={`pointer-events-none select-none overflow-hidden bg-[#0F4C36] ${
        contained ? 'absolute inset-0 z-0' : 'fixed inset-0 z-0'
      }`}
    >
      {bgUrl && !bgFailed && (
        <img
          src={bgUrl}
          alt=""
          aria-hidden="true"
          draggable={false}
          onError={() => setBgFailed(true)}
          className="h-full w-full object-cover object-center opacity-45"
        />
      )}

      <div
        className="absolute inset-0"
        style={{
          background:
            mask.backgroundColor ||
            'linear-gradient(180deg, #12543C 0%, #0B3C2A 100%)',
          opacity: bgUrl && !bgFailed ? 0.82 : 1,
        }}
      />

      {/* Subtle vertical vignette depth */}
      <div
        className="absolute inset-0"
        style={{
          background: isDark
            ? 'radial-gradient(ellipse 85% 45% at 50% 0%, rgba(255,245,220,0.06) 0%, transparent 60%), radial-gradient(ellipse 100% 65% at 50% 100%, rgba(0,0,0,0.28) 0%, transparent 65%)'
            : 'radial-gradient(ellipse 90% 50% at 50% 0%, rgba(255,255,255,0.25) 0%, transparent 60%)',
        }}
      />
    </div>
  );
}

/**
 * Layer 1 & Layer 2:
 * - Edge-to-edge PNG snow-dusted top awning
 * - Left & right hanging pine garland PNGs pinned cleanly below the awning
 * - Compact crimson double-bordered `SUPPERMART • HOLIDAY FEAST` plaque
 * - 3 circular scalloped warm-cream vintage filter stamps wired to real Firestore products
 */
export function SeasonalMaskHeader({
  mask,
  contained = false,
}: {
  mask: SeasonalMaskConfig;
  language?: Language;
  activeStampId?: SeasonalStampId | null;
  onSelectStamp?: (stampId: SeasonalStampId) => void;
  contained?: boolean;
}) {
  const awningSrc = mask.awningPngUrl.trim();
  const leftSrc = mask.leftGarlandPngUrl.trim();
  const rightSrc = mask.rightGarlandPngUrl.trim();

  const [awningFailed, setAwningFailed] = useState(false);
  const [leftFailed, setLeftFailed] = useState(false);
  const [rightFailed, setRightFailed] = useState(false);

  useEffect(() => {
    setAwningFailed(false);
  }, [awningSrc]);

  useEffect(() => {
    setLeftFailed(false);
  }, [leftSrc]);

  useEffect(() => {
    setRightFailed(false);
  }, [rightSrc]);

  if (!mask.enabled || mask.presetId === 'everyday_off') {
    return null;
  }

  const showAwningImg = Boolean(mask.showAwning && awningSrc && !awningFailed);
  const showLeftImg = Boolean(mask.showSideGarlands && leftSrc && !leftFailed);
  const showRightImg = Boolean(mask.showSideGarlands && rightSrc && !rightFailed);

  if (!showAwningImg && !showLeftImg && !showRightImg) {
    return null;
  }

  return (
    <section
      data-testid={contained ? 'seasonal-mask-header-preview' : 'seasonal-mask-header'}
      data-seasonal-mask-preset={mask.presetId}
      className="pointer-events-none relative z-30 w-full overflow-visible"
    >
      {/* Layer 1A: Full-Width Real PNG Top Snow-Dusted Awning (Strictly ON TOP of left/right garlands and hero banners) */}
      {showAwningImg && (
        <img
          src={awningSrc}
          alt=""
          aria-hidden="true"
          draggable={false}
          decoding="async"
          loading="eager"
          data-testid={contained ? 'seasonal-mask-awning-preview' : 'seasonal-mask-awning'}
          onError={() => setAwningFailed(true)}
          className={
            contained
              ? 'pointer-events-none select-none relative z-40 block w-full max-h-[62px] object-cover object-bottom drop-shadow-[0_4px_8px_rgba(0,0,0,0.22)]'
              : 'pointer-events-none select-none relative z-40 block w-full max-h-[104px] sm:max-h-[138px] lg:max-h-[152px] object-cover object-bottom drop-shadow-[0_6px_14px_rgba(0,0,0,0.28)]'
          }
        />
      )}

      {/* Layer 1B: Left & Right Real PNG Hanging Pine Garlands tucked underneath the Top Awning (z-20 < awning z-40, > hero z-10) */}
      {showLeftImg && (
        <img
          src={leftSrc}
          alt=""
          aria-hidden="true"
          draggable={false}
          decoding="async"
          loading="eager"
          data-testid={contained ? 'seasonal-mask-garland-left-preview' : 'seasonal-mask-garland-left'}
          onError={() => setLeftFailed(true)}
          className={
            contained
              ? 'pointer-events-none select-none absolute top-[34px] left-0 z-20 w-[44px] h-auto object-contain drop-shadow-md'
              : 'pointer-events-none select-none absolute top-[52px] sm:top-[74px] lg:top-[84px] left-0 z-20 w-[68px] sm:w-[92px] lg:w-[110px] h-auto object-contain drop-shadow-lg'
          }
        />
      )}

      {showRightImg && (
        <img
          src={rightSrc}
          alt=""
          aria-hidden="true"
          draggable={false}
          decoding="async"
          loading="eager"
          data-testid={contained ? 'seasonal-mask-garland-right-preview' : 'seasonal-mask-garland-right'}
          onError={() => setRightFailed(true)}
          className={
            contained
              ? 'pointer-events-none select-none absolute top-[34px] right-0 z-20 w-[44px] h-auto object-contain drop-shadow-md'
              : 'pointer-events-none select-none absolute top-[52px] sm:top-[74px] lg:top-[84px] right-0 z-20 w-[68px] sm:w-[92px] lg:w-[110px] h-auto object-contain drop-shadow-lg'
          }
        />
      )}

    </section>
  );
}

/**
 * Layer 3: Single photorealistic transparent bow/flower PNG overlay on Product Cards.
 * Positioned strictly at `-top-2.5 -start-2.5`, opposite the red `-10%` badge at `top-2 end-2`.
 * Silently returns null if empty or fails to load — ZERO cartoon SVG fallback.
 */
export function SeasonalMaskCardCornerPng({
  src,
  enabled,
  showCardCorners,
  compact = false,
}: {
  src: string;
  enabled: boolean;
  showCardCorners: boolean;
  compact?: boolean;
}) {
  const cleanSrc = src.trim();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [cleanSrc]);

  if (!enabled || !showCardCorners || !cleanSrc || failed) {
    return null;
  }

  return (
    <img
      src={cleanSrc}
      alt=""
      aria-hidden="true"
      draggable={false}
      decoding="async"
      loading="eager"
      data-testid="seasonal-card-corner-png"
      onError={() => setFailed(true)}
      className={
        compact
          ? 'pointer-events-none select-none absolute -top-2 -start-2 h-8 w-8 object-contain z-20 drop-shadow-md'
          : 'pointer-events-none select-none absolute -top-2.5 -start-2.5 h-11 w-11 sm:h-12 sm:w-12 object-contain z-20 drop-shadow-md'
      }
    />
  );
}
