import { useState } from 'react';
import { APP_CONFIG } from '../config/appConfig';

interface BrandWordmarkLogoProps {
  /** Additional classes for the image/fallback wrapper */
  className?: string;
  /** Text fallback color class when the wordmark image fails to load */
  fallbackClassName?: string;
  /** Optional custom height classes (defaults to h-8 sm:h-9) */
  heightClassName?: string;
}

/**
 * Renders the Suppermart wordmark text logo (`/logo-text.png`) with an automatic
 * accessible bold text fallback if the image fails to load.
 */
export function BrandWordmarkLogo({
  className = '',
  fallbackClassName = 'text-white',
  heightClassName = 'h-8 sm:h-9',
}: BrandWordmarkLogoProps) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <span
        dir="ltr"
        data-testid="brand-wordmark-fallback"
        className={`font-display text-base font-extrabold tracking-tight whitespace-nowrap select-none sm:text-lg ${fallbackClassName} ${className}`}
      >
        {APP_CONFIG.brandName}
      </span>
    );
  }

  return (
    <img
      src={APP_CONFIG.logoTextUrl}
      alt={APP_CONFIG.brandName}
      data-testid="brand-wordmark-logo"
      onError={() => setFailed(true)}
      className={`${heightClassName} w-auto max-w-[165px] shrink-0 rounded-lg object-contain select-none ${className}`}
    />
  );
}
