import type { DepartmentId } from '../types/grocery';

export const DEFAULT_THEME_COLOR = '#059669';

export const DEPARTMENT_THEME_COLORS: Readonly<Record<DepartmentId, string>> = {
  grocery: '#059669',
  pharmacy: '#0D9488',
  'flowers-gifts': '#BE123C',
  'food-restaurants': '#EA580C',
  clothes: '#1E293B',
  cosmetics: '#9D174D',
  home: '#78350F',
  electronics: '#0F172A',
  'sweets-nuts': '#B45309',
  'baby-toys': '#0284C7',
  'pet-shop': '#15803D',
  'mobile-cards': '#1D4ED8',
};

export const DEPARTMENT_HEADER_GRADIENTS: Readonly<Record<DepartmentId, string>> = {
  grocery: 'bg-gradient-to-b from-[#059669] to-[#047857]',
  pharmacy: 'bg-gradient-to-b from-[#0D9488] to-[#0F766E]',
  'flowers-gifts': 'bg-gradient-to-b from-[#BE123C] to-[#9F1239]',
  'food-restaurants': 'bg-gradient-to-b from-[#EA580C] to-[#C2410C]',
  clothes: 'bg-gradient-to-b from-[#1E293B] to-[#0F172A]',
  cosmetics: 'bg-gradient-to-b from-[#9D174D] to-[#831843]',
  home: 'bg-gradient-to-b from-[#78350F] to-[#451A03]',
  electronics: 'bg-gradient-to-b from-[#0F172A] to-[#020617]',
  'sweets-nuts': 'bg-gradient-to-b from-[#B45309] to-[#92400E]',
  'baby-toys': 'bg-gradient-to-b from-[#0284C7] to-[#0369A1]',
  'pet-shop': 'bg-gradient-to-b from-[#15803D] to-[#166534]',
  'mobile-cards': 'bg-gradient-to-b from-[#1D4ED8] to-[#1E40AF]',
};

export function getDepartmentThemeColor(
  departmentId: DepartmentId | null | undefined
): string {
  if (!departmentId) return DEFAULT_THEME_COLOR;
  return DEPARTMENT_THEME_COLORS[departmentId] ?? DEFAULT_THEME_COLOR;
}

export function getDepartmentHeaderGradientClass(
  departmentId: DepartmentId | null | undefined
): string {
  if (!departmentId) return DEPARTMENT_HEADER_GRADIENTS.grocery;
  return (
    DEPARTMENT_HEADER_GRADIENTS[departmentId] ??
    DEPARTMENT_HEADER_GRADIENTS.grocery
  );
}

interface MinimalMetaElement {
  setAttribute(name: string, value: string): void;
  getAttribute?(name: string): string | null;
}

interface MinimalHeadDocument {
  head?: {
    querySelector(selector: string): MinimalMetaElement | null;
    appendChild(node: MinimalMetaElement): unknown;
  } | null;
  documentElement?: {
    style?: {
      setProperty(name: string, value: string): void;
    };
  } | null;
  createElement(tag: string): MinimalMetaElement;
}

/**
 * Dynamically updates `<meta name="theme-color">` in `document.head` so the
 * Android PWA status bar blends seamlessly with the active department header.
 */
export function syncDocumentThemeColor(
  color: string,
  doc?: MinimalHeadDocument
): string {
  const resolvedColor =
    typeof color === 'string' && /^#[0-9a-fA-F]{6}$/.test(color.trim())
      ? color.trim().toUpperCase()
      : DEFAULT_THEME_COLOR;

  const targetDoc =
    doc ?? (typeof document !== 'undefined' ? (document as unknown as MinimalHeadDocument) : null);
  if (!targetDoc || !targetDoc.head) {
    return resolvedColor;
  }

  let meta = targetDoc.head.querySelector('meta[name="theme-color"]');
  if (!meta) {
    meta = targetDoc.createElement('meta');
    meta.setAttribute('name', 'theme-color');
    targetDoc.head.appendChild(meta);
  }
  meta.setAttribute('content', resolvedColor);

  targetDoc.documentElement?.style?.setProperty(
    '--status-bar-color',
    resolvedColor
  );

  return resolvedColor;
}
