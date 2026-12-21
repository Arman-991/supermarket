import type { SVGProps } from 'react';

export type MarketIconProps = SVGProps<SVGSVGElement> & {
  size?: number;
};

const baseProps = (size: number, className?: string) => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.75,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true as const,
  className,
});

/** Woven grocery basket icon */
export function BasketIcon({ size = 20, className, ...rest }: MarketIconProps) {
  return (
    <svg {...baseProps(size, className)} {...rest}>
      <path d="M5 10h14l-1.5 9a2 2 0 0 1-2 1.7H8.5a2 2 0 0 1-2-1.7L5 10Z" />
      <path d="M8.5 10 11 4.5" />
      <path d="M15.5 10 13 4.5" />
      <path d="M3.5 10h17" />
      <path d="M9.5 14v3.5" />
      <path d="M14.5 14v3.5" />
    </svg>
  );
}

/** Market leaf icon — brand fresh produce mark */
export function FreshLeafIcon({ size = 20, className, ...rest }: MarketIconProps) {
  return (
    <svg {...baseProps(size, className)} {...rest}>
      <path d="M19 5c-5.5 0-10 3.2-11.5 8.5-.4 1.5-.3 3.1.2 4.5 1.4.5 3 .6 4.5.2C17.5 16.7 19 11.2 19 5Z" />
      <path d="M5 19c2.5-2.5 5.5-5.5 9.5-8.5" />
    </svg>
  );
}

/** Bazaar price scale / fair price comparison icon */
export function BazaarScaleIcon({ size = 20, className, ...rest }: MarketIconProps) {
  return (
    <svg {...baseProps(size, className)} {...rest}>
      <path d="M12 4v16" />
      <path d="M7 20h10" />
      <path d="M5 8h14" />
      <path d="m5 8-2.5 5h5L5 8Z" />
      <path d="m19 8-2.5 5h5L19 8Z" />
    </svg>
  );
}

/** Cash on Delivery banknote icon */
export function CashOnDeliveryIcon({ size = 20, className, ...rest }: MarketIconProps) {
  return (
    <svg {...baseProps(size, className)} {...rest}>
      <rect x="3" y="6" width="18" height="12" rx="2" />
      <circle cx="12" cy="12" r="2.5" />
      <path d="M6.5 9.5h.01" />
      <path d="M17.5 14.5h.01" />
    </svg>
  );
}

/** SupperMart Club membership card icon */
export function ClubCardIcon({ size = 20, className, ...rest }: MarketIconProps) {
  return (
    <svg {...baseProps(size, className)} {...rest}>
      <rect x="2.5" y="5" width="19" height="14" rx="2.5" />
      <path d="M2.5 9.5h19" />
      <path d="M6.5 14.5h4" />
      <path d="M15.5 14.5h2" />
    </svg>
  );
}

/** Clean geometric checkmark (replaces ✓ emoji everywhere) */
export function CheckMarkIcon({ size = 16, className, ...rest }: MarketIconProps) {
  return (
    <svg {...baseProps(size, className)} {...rest}>
      <path d="M5 12.5 9.5 17 19 7.5" />
    </svg>
  );
}

/** Neighborhood delivery rider / scooter icon (replaces 🏍 emoji) */
export function RiderScooterIcon({ size = 20, className, ...rest }: MarketIconProps) {
  return (
    <svg {...baseProps(size, className)} {...rest}>
      <circle cx="6.5" cy="17.5" r="2.5" />
      <circle cx="17.5" cy="17.5" r="2.5" />
      <path d="M9 17.5h6" />
      <path d="M14 6.5h2l2 6.5" />
      <path d="M5.5 12h6.5l1.5 3" />
      <path d="M4.5 9.5h4.5v2.5H4.5z" />
    </svg>
  );
}

/** Direct WhatsApp chat bubble icon */
export function WhatsAppIcon({ size = 20, className, ...rest }: MarketIconProps) {
  return (
    <svg {...baseProps(size, className)} {...rest}>
      <path d="M20 11.5a8 8 0 0 1-11.8 7L4 19.5l1.1-4a8 8 0 1 1 14.9-4Z" />
      <path d="M9.5 9.2c.3 1.7 1.8 3.2 3.5 3.5l1.2-.7 1.6.9-.4 1.3c-.9.3-2.5-.1-4.1-1.7s-2-3.2-1.7-4.1l1.3-.4.9 1.6-.7 1.2" />
    </svg>
  );
}

/** Neighborhood address pin icon */
export function LocationPinIcon({ size = 20, className, ...rest }: MarketIconProps) {
  return (
    <svg {...baseProps(size, className)} {...rest}>
      <path d="M12 20.5s6.5-5.3 6.5-10.5a6.5 6.5 0 1 0-13 0c0 5.2 6.5 10.5 6.5 10.5Z" />
      <circle cx="12" cy="10" r="2.25" />
    </svg>
  );
}

/** Multi-department grid icon */
export function DepartmentGridIcon({ size = 20, className, ...rest }: MarketIconProps) {
  return (
    <svg {...baseProps(size, className)} {...rest}>
      <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="1.5" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="1.5" />
      <rect x="13.5" y="13.5" width="7" height="7" rx="1.5" />
    </svg>
  );
}

/** Order receipt icon */
export function ReceiptIcon({ size = 20, className, ...rest }: MarketIconProps) {
  return (
    <svg {...baseProps(size, className)} {...rest}>
      <path d="M6 3.5h12v17l-2.5-1.5L13 20.5 10.5 19 8 20.5 6 19.3V3.5Z" />
      <path d="M9 8h6" />
      <path d="M9 12h6" />
      <path d="M9 16h3.5" />
    </svg>
  );
}

/** Price / bazaar savings tag icon */
export function SavingsTagIcon({ size = 20, className, ...rest }: MarketIconProps) {
  return (
    <svg {...baseProps(size, className)} {...rest}>
      <path d="M12.3 3.5H5.5a2 2 0 0 0-2 2v6.8a2 2 0 0 0 .6 1.4l6.2 6.2a2 2 0 0 0 2.8 0l6.4-6.4a2 2 0 0 0 0-2.8l-6.2-6.2a2 2 0 0 0-1.4-.6Z" />
      <circle cx="8" cy="8" r="1.25" fill="currentColor" stroke="none" />
    </svg>
  );
}
