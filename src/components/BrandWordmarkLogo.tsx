import { useEffect, useState } from 'react';
import { APP_CONFIG } from '../config/appConfig';

interface BrandWordmarkLogoProps {
  /** Optional custom wordmark image URL (defaults to APP_CONFIG.logoTextUrl) */
  src?: string;
  /** Additional classes for the image/fallback wrapper */
  className?: string;
  /** Text fallback color class when the wordmark image fails to load */
  fallbackClassName?: string;
  /** Optional custom height classes (defaults to h-8 sm:h-9) */
  heightClassName?: string;
}

/**
 * Renders the Suppermart wordmark text logo (`/logo-text.png` or admin override) with
 * an automatic accessible bold text fallback if the image fails to load.
 */
export function BrandWordmarkLogo({
  src,
  className = '',
  fallbackClassName = 'text-white',
  heightClassName = 'h-8 sm:h-9',
}: BrandWordmarkLogoProps) {
  const resolvedSrc = src?.trim() || APP_CONFIG.logoTextUrl;
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [resolvedSrc]);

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
      src={resolvedSrc}
      alt={APP_CONFIG.brandName}
      data-testid="brand-wordmark-logo"
      onError={() => setFailed(true)}
      className={`${heightClassName} w-auto max-w-[165px] shrink-0 rounded-lg object-contain select-none ${className}`}
    />
  );
}
