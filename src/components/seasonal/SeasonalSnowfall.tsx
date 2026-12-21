import { useMemo } from 'react';
import type { SeasonalMaskParticleType } from '../../config/seasonalMaskPresets';

interface SeasonalSnowfallProps {
  enabled: boolean;
  showParticles: boolean;
  particleType: SeasonalMaskParticleType;
  /** Render inside a relative preview frame (e.g. Admin mini preview) instead of full-screen fixed */
  contained?: boolean;
}

interface FlakeSpec {
  id: number;
  leftPct: number;
  sizePx: number;
  delaySec: number;
  durationSec: number;
  opacity: number;
  variant: number;
}

const PETAL_COLORS = [
  'rgba(255, 224, 232, 0.72)',
  'rgba(255, 243, 214, 0.72)',
  'rgba(232, 244, 218, 0.68)',
  'rgba(255, 255, 255, 0.72)',
] as const;

/**
 * Lightweight GPU-only CSS falling snow / seasonal atmospheric particles.
 * - Renders 24 soft crisp circles (2.5px–6px, opacity 0.35–0.75) using transform: translate3d only.
 * - Strictly pointer-events-none select-none at z-10 (fixed inset-0), auto-disabled when
 *   showParticles === false or under prefers-reduced-motion: reduce.
 */
export function SeasonalSnowfall({
  enabled,
  showParticles,
  particleType,
  contained = false,
}: SeasonalSnowfallProps) {
  const count = contained ? 14 : 24;

  const flakes = useMemo<FlakeSpec[]>(() => {
    const items: FlakeSpec[] = [];
    for (let i = 0; i < count; i += 1) {
      const frac = ((i * 0.61803398875) % 1 + 1) % 1;
      const leftPct = Math.round(frac * 96 * 10) / 10 + 2;
      // 2.5px to 6px crisp soft white circles
      const sizeBase = 2.5 + ((i * 3) % 8) * 0.5; // 2.5 .. 6.0
      const sizePx = contained
        ? Math.max(2, Math.round(sizeBase * 0.72 * 10) / 10)
        : sizeBase;
      const durationSec =
        particleType === 'gold_dots'
          ? 8.5 + (i % 5) * 1.6
          : particleType === 'petals'
            ? 10.5 + (i % 6) * 1.4
            : 9.5 + (i % 6) * 1.5;
      const delaySec = -((i * 1.73) % durationSec);
      // 0.35 to 0.75 opacity range
      const opacity = 0.35 + (i % 5) * 0.1;

      items.push({
        id: i,
        leftPct,
        sizePx,
        delaySec: Math.round(delaySec * 10) / 10,
        durationSec: Math.round(durationSec * 10) / 10,
        opacity: Math.min(0.75, Math.round(opacity * 100) / 100),
        variant: i % 4,
      });
    }
    return items;
  }, [count, contained, particleType]);

  if (!enabled || !showParticles || particleType === 'none') {
    return null;
  }

  return (
    <div
      aria-hidden="true"
      data-testid={contained ? 'seasonal-snowfall-preview' : 'seasonal-snowfall'}
      data-particle-type={particleType}
      className={`seasonal-particles-root pointer-events-none select-none overflow-hidden ${
        contained ? 'absolute inset-0 z-10' : 'fixed inset-0 z-10'
      }`}
    >
      {flakes.map((f) => {
        if (particleType === 'snow') {
          return (
            <span
              key={f.id}
              className="seasonal-particle-snow absolute -top-3 rounded-full will-change-transform"
              style={{
                left: `${f.leftPct}%`,
                width: `${f.sizePx}px`,
                height: `${f.sizePx}px`,
                opacity: f.opacity,
                background:
                  'radial-gradient(circle, rgba(255,255,255,0.98) 0%, rgba(255,255,255,0.75) 58%, rgba(255,255,255,0) 100%)',
                animationDuration: `${f.durationSec}s`,
                animationDelay: `${f.delaySec}s`,
              }}
            />
          );
        }

        if (particleType === 'petals') {
          return (
            <span
              key={f.id}
              className="seasonal-particle-petal absolute -top-3 will-change-transform"
              style={{
                left: `${f.leftPct}%`,
                width: `${Math.round(f.sizePx * 1.45 * 10) / 10}px`,
                height: `${Math.round(f.sizePx * 0.9 * 10) / 10}px`,
                opacity: f.opacity,
                borderRadius: '70% 30% 65% 35% / 60% 40% 60% 40%',
                backgroundColor: PETAL_COLORS[f.variant],
                animationDuration: `${f.durationSec}s`,
                animationDelay: `${f.delaySec}s`,
              }}
            />
          );
        }

        return (
          <span
            key={f.id}
            className="seasonal-particle-bokeh absolute rounded-full will-change-transform"
            style={{
              left: `${f.leftPct}%`,
              top: `${((f.id * 19) % 86) + 7}%`,
              width: `${Math.round(f.sizePx * 1.35 * 10) / 10}px`,
              height: `${Math.round(f.sizePx * 1.35 * 10) / 10}px`,
              opacity: f.opacity * 0.75,
              background:
                'radial-gradient(circle, rgba(243,209,121,0.92) 0%, rgba(231,198,122,0.32) 55%, rgba(231,198,122,0) 100%)',
              animationDuration: `${f.durationSec}s`,
              animationDelay: `${f.delaySec}s`,
            }}
          />
        );
      })}
    </div>
  );
}
