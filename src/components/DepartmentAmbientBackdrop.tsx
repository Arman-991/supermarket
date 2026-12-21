import type { DepartmentId } from '../types/grocery';
import { getDepartmentTheme, type DepartmentThemeAlias } from '../styles/departmentThemes';

interface DepartmentAmbientBackdropProps {
  departmentId: DepartmentId | DepartmentThemeAlias;
}

/**
 * Subtle color-blurred photographic ambient backdrop anchored at the top of an opened department.
 * - Uses lightweight pre-blurred (<25 KB) WebP ambient photography fading smoothly into the
 *   department's canvas color so foreground text contrast always remains >= 4.5:1.
 * - Renders the restrained forest-green & cream awning stripe trim for Sweets, Nuts & Bakery.
 */
export function DepartmentAmbientBackdrop({
  departmentId,
}: DepartmentAmbientBackdropProps) {
  const theme = getDepartmentTheme(departmentId);

  return (
    <>
      {theme.hasAwningTrim && (
        <div
          aria-hidden="true"
          data-testid="sweets-awning-trim"
          style={{
            backgroundImage:
              'repeating-linear-gradient(90deg, #2E6F40 0 18px, #FAF5E8 18px 36px)',
          }}
          className="pointer-events-none relative z-20 mt-[env(safe-area-inset-top)] h-3.5 w-full shrink-0 border-b border-[#E6DAC3]/80 opacity-90"
        />
      )}

      <div
        aria-hidden="true"
        data-testid={`department-ambient-backdrop-${theme.id}`}
        data-theme-personality={theme.personalityName}
        className="pointer-events-none absolute inset-x-0 top-0 z-0 h-[320px] overflow-hidden sm:h-[380px]"
      >
        <img
          src={theme.ambientBackdropImage}
          alt=""
          loading="eager"
          decoding="async"
          className={`h-full w-full scale-110 object-cover blur-2xl ${theme.ambientOpacityClass}`}
          onError={(e) => {
            (e.currentTarget as HTMLImageElement).style.display = 'none';
          }}
        />
        <div
          style={{ background: theme.ambientOverlayGradient }}
          className="absolute inset-0"
        />
      </div>
    </>
  );
}
