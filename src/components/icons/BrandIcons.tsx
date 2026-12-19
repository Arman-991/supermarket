import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement>;

/**
 * Realistic metallic EMV smart-card chip SVG for Silver, Gold, Platinum, and VIP physical cards.
 */
export function EmvChipSvg({
  variant = 'gold',
  className = 'h-8 w-10',
  ...props
}: IconProps & { variant?: 'silver' | 'gold' }) {
  const isGold = variant === 'gold';
  const gradId = isGold ? 'emv-gold-grad' : 'emv-silver-grad';
  const stroke = isGold ? '#8C6214' : '#64748B';

  return (
    <svg
      viewBox="0 0 44 34"
      fill="none"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="44" y2="34" gradientUnits="userSpaceOnUse">
          {isGold ? (
            <>
              <stop offset="0%" stopColor="#FEF08A" />
              <stop offset="45%" stopColor="#EAB308" />
              <stop offset="100%" stopColor="#B45309" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#F8FAFC" />
              <stop offset="50%" stopColor="#CBD5E1" />
              <stop offset="100%" stopColor="#94A3B8" />
            </>
          )}
        </linearGradient>
      </defs>
      <rect
        x="1"
        y="1"
        width="42"
        height="32"
        rx="6"
        fill={`url(#${gradId})`}
        stroke={stroke}
        strokeWidth="1.2"
      />
      {/* Internal EMV contact lines */}
      <path
        d="M1 12.5H14.5M1 21.5H14.5M29.5 12.5H43M29.5 21.5H43M14.5 1V33M29.5 1V33M14.5 17H29.5"
        stroke={stroke}
        strokeOpacity="0.6"
        strokeWidth="1.15"
      />
      <rect
        x="15.5"
        y="11"
        width="13"
        height="12"
        rx="2.5"
        fill="none"
        stroke={stroke}
        strokeOpacity="0.7"
        strokeWidth="1.1"
      />
    </svg>
  );
}

/**
 * Subtle luxury diagonal geometric line pattern SVG for Platinum and VIP metallic cards.
 */
export function CardGeometricPatternSvg({
  variant = 'vip',
  className = 'pointer-events-none absolute inset-0 h-full w-full',
  ...props
}: IconProps & { variant?: 'platinum' | 'vip' }) {
  const strokePrimary = variant === 'vip' ? '#F59E0B' : '#2DD4BF';
  const strokeSecondary = variant === 'vip' ? '#10B981' : '#38BDF8';

  return (
    <svg
      viewBox="0 0 340 214"
      preserveAspectRatio="none"
      fill="none"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path
        d="M210 -10L350 115M245 -10L355 90M175 -10L345 145M-20 135L115 230M-10 165L80 230"
        stroke={strokePrimary}
        strokeOpacity={variant === 'vip' ? '0.22' : '0.2'}
        strokeWidth="1.1"
      />
      <path
        d="M230 -10L350 100M155 -10L340 162M15 225L150 108"
        stroke={strokeSecondary}
        strokeOpacity={variant === 'vip' ? '0.18' : '0.18'}
        strokeWidth="0.9"
      />
      <circle
        cx="296"
        cy="42"
        r="64"
        stroke={strokePrimary}
        strokeOpacity="0.12"
        strokeWidth="1"
      />
    </svg>
  );
}

/**
 * Clean minimal crown vector for VIP & membership highlights.
 */
export function CrownVipSvg({ className = 'h-4 w-4', ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path d="M3 18h18" />
      <path d="M4 15L2.5 7.5 8 11l4-6 4 6 5.5-3.5L20 15H4z" />
    </svg>
  );
}

/**
 * Clean storefront / modular operations grid SVG for Admin navigation and drawers.
 */
export function StoreHubSvg({ className = 'h-4 w-4', ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <rect x="3" y="3" width="7.5" height="7.5" rx="2" />
      <rect x="13.5" y="3" width="7.5" height="7.5" rx="2" />
      <rect x="3" y="13.5" width="7.5" height="7.5" rx="2" />
      <rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2" />
    </svg>
  );
}

/**
 * Clean megaphone / sponsored brand promotion SVG.
 */
export function SponsoredTagSvg({ className = 'h-3.5 w-3.5', ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path d="M3 11v2a1 1 0 0 0 1 1h2.5l5.5 4V6L6.5 10H4a1 1 0 0 0-1 1z" />
      <path d="M16 9a4 4 0 0 1 0 6" />
      <path d="M18.8 6.8a7.5 7.5 0 0 1 0 10.4" />
    </svg>
  );
}

/**
 * Clean minimal padlock SVG for locked membership cards.
 */
export function LockMinimalSvg({ className = 'h-3.5 w-3.5', ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <rect x="5" y="11" width="14" height="10" rx="2.5" />
      <path d="M8 11V7.5a4 4 0 0 1 8 0V11" />
    </svg>
  );
}

/**
 * Clean verified checkmark circle SVG.
 */
export function CheckCircleSvg({ className = 'h-3.5 w-3.5', ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.3"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <circle cx="12" cy="12" r="9.5" />
      <path d="M8.5 12.3l2.3 2.3 4.8-5" />
    </svg>
  );
}

/**
 * Clean trophy vector SVG for Top Person Promo #1/#2/#3 ranks.
 */
export function TrophyRankSvg({ className = 'h-4 w-4', ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path d="M8 21h8" />
      <path d="M12 17v4" />
      <path d="M7 4h10v5a5 5 0 0 1-10 0V4z" />
      <path d="M7 6H4v2a3 3 0 0 0 3 3" />
      <path d="M17 6h3v2a3 3 0 0 1-3 3" />
    </svg>
  );
}

/**
 * Crisp geometric ribbon/badge SVG replacing legacy sparkle icons on savings, deals, and promotions.
 */
export function HighlightBadgeSvg({ className = 'h-4 w-4', ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <circle cx="12" cy="9" r="6" />
      <path d="M8.5 14l-1.5 7 5-2.5 5 2.5-1.5-7" />
      <path d="M9.8 9l1.5 1.5 3-3" />
    </svg>
  );
}
