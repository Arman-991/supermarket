import type {
  DepartmentConfigItem,
  DepartmentId,
  DepartmentsSettingsDoc,
  Language,
  OrderDepartmentId,
} from '../types/grocery';

/**
 * Clockwise orbital sequence starting from Top (12 o'clock / -90 deg):
 * 0: Top           -> grocery
 * 1: Top-Right     -> clothes
 * 2: Bottom-Right  -> cosmetics
 * 3: Bottom        -> home
 * 4: Bottom-Left   -> electronics
 * 5: Top-Left      -> food-restaurants
 */
export const DEPARTMENT_IDS: readonly DepartmentId[] = [
  'grocery',
  'clothes',
  'cosmetics',
  'home',
  'electronics',
  'food-restaurants',
] as const;

export interface DepartmentMeta {
  id: DepartmentId;
  orbitIndex: number;
  nameKu: string;
  nameAr: string;
  nameEn: string;
  isPrimary?: boolean;
}

export const DEFAULT_DEPARTMENTS_META: readonly DepartmentMeta[] = [
  {
    id: 'grocery',
    orbitIndex: 0,
    nameKu: 'سوپەرمارکێت',
    nameAr: 'سوبرماركت',
    nameEn: 'Grocery',
    isPrimary: true,
  },
  {
    id: 'clothes',
    orbitIndex: 1,
    nameKu: 'جلوبەرگ',
    nameAr: 'ملابس',
    nameEn: 'Clothes',
  },
  {
    id: 'cosmetics',
    orbitIndex: 2,
    nameKu: 'جوانکاری',
    nameAr: 'تجميل',
    nameEn: 'Cosmetics',
  },
  {
    id: 'home',
    orbitIndex: 3,
    nameKu: 'کەلوپەلی ماڵ',
    nameAr: 'المنزل',
    nameEn: 'Home',
  },
  {
    id: 'electronics',
    orbitIndex: 4,
    nameKu: 'ئەلیکترۆنیات',
    nameAr: 'إلكترونيات',
    nameEn: 'Electronics',
  },
  {
    id: 'food-restaurants',
    orbitIndex: 5,
    nameKu: 'چێشتخانە و خواردن',
    nameAr: 'مطاعم وأطعمة',
    nameEn: 'Food & Restaurants',
  },
] as const;

const VALID_DEPARTMENT_SET = new Set<string>(DEPARTMENT_IDS);

export const ORDER_DEPARTMENT_IDS: readonly OrderDepartmentId[] = [
  'grocery',
  'food-restaurants',
  'clothes',
  'cosmetics',
  'home',
  'electronics',
  'mixed',
] as const;

const VALID_ORDER_DEPARTMENT_SET = new Set<string>(ORDER_DEPARTMENT_IDS);

export function isDepartmentId(value: unknown): value is DepartmentId {
  return typeof value === 'string' && VALID_DEPARTMENT_SET.has(value);
}

export function isOrderDepartmentId(value: unknown): value is OrderDepartmentId {
  return typeof value === 'string' && VALID_ORDER_DEPARTMENT_SET.has(value);
}

/**
 * Zero-breaking-change fallback: any existing Firestore category or product
 * without a `departmentId` field automatically belongs to `'grocery'`.
 */
export function resolveDepartmentId(raw: unknown): DepartmentId {
  if (typeof raw !== 'string') return 'grocery';
  const normalized = raw.trim().toLowerCase();
  if (VALID_DEPARTMENT_SET.has(normalized)) {
    return normalized as DepartmentId;
  }
  return 'grocery';
}

/**
 * Resolves an order's `departmentId` preserving `'mixed'` as well as all 6 departments.
 * Legacy orders without `departmentId` default to `'grocery'`.
 */
export function resolveOrderDepartmentId(raw: unknown): OrderDepartmentId {
  if (typeof raw !== 'string') return 'grocery';
  const normalized = raw.trim().toLowerCase();
  if (VALID_ORDER_DEPARTMENT_SET.has(normalized)) {
    return normalized as OrderDepartmentId;
  }
  return 'grocery';
}

/**
 * Automatically detects the order's `departmentId` at checkout from cart items:
 * - Legacy items without `departmentId` default to `'grocery'`.
 * - If all items belong to 1 department -> returns that department (e.g. `'clothes'`).
 * - If items span 2+ distinct departments -> returns `'mixed'`.
 */
export function detectOrderDepartmentFromCart(
  items: ReadonlyArray<{
    product?: { departmentId?: DepartmentId };
    departmentId?: DepartmentId;
  }>
): OrderDepartmentId {
  if (!items || items.length === 0) return 'grocery';
  const unique = new Set<DepartmentId>();
  for (const item of items) {
    const rawDept = item.product?.departmentId ?? item.departmentId;
    unique.add(resolveDepartmentId(rawDept));
    if (unique.size > 1) return 'mixed';
  }
  const [single] = Array.from(unique);
  return single ?? 'grocery';
}

export function getDepartmentLabel(
  dept: Pick<DepartmentMeta, 'nameKu' | 'nameAr' | 'nameEn'>,
  language: Language
): string {
  if (language === 'ku') return dept.nameKu;
  if (language === 'ar') return dept.nameAr;
  return dept.nameEn;
}

/**
 * Symmetrical radial orbit trigonometry:
 * angle = index * 60 - 90 deg (index 0 at Top, proceeding clockwise).
 */
export function computeOrbitNodePosition(
  index: number,
  radiusPx: number
): { angleDeg: number; x: number; y: number } {
  const safeIndex = ((index % 6) + 6) % 6;
  const angleDeg = safeIndex * 60 - 90;
  const rad = (angleDeg * Math.PI) / 180;
  return {
    angleDeg,
    x: Number((Math.cos(rad) * radiusPx).toFixed(2)),
    y: Number((Math.sin(rad) * radiusPx).toFixed(2)),
  };
}

/**
 * Merge static department defaults + studio image map with optional
 * Firestore `settings/departments` overrides (custom circle photos + active toggle).
 * Defaults all 6 departments to active/open so future departments plug right in.
 */
export function mergeDepartmentConfigs(
  defaultImages: Record<DepartmentId, string>,
  remoteSettings?: DepartmentsSettingsDoc | null
): DepartmentConfigItem[] {
  const overrides = remoteSettings?.departments ?? {};
  return DEFAULT_DEPARTMENTS_META.map((meta) => {
    const override = overrides[meta.id];
    const customImg =
      typeof override?.imageUrl === 'string' ? override.imageUrl.trim() : '';
    const isActive =
      typeof override?.isActive === 'boolean' ? override.isActive : true;
    return {
      id: meta.id,
      orbitIndex: meta.orbitIndex,
      nameKu: meta.nameKu,
      nameAr: meta.nameAr,
      nameEn: meta.nameEn,
      imageUrl: customImg || defaultImages[meta.id] || '',
      isActive,
      isPrimary: Boolean(meta.isPrimary),
    };
  });
}

/**
 * Filter categories or products for a specific department.
 * Items missing `departmentId` automatically resolve to `'grocery'`.
 */
export function filterByDepartment<T extends { departmentId?: DepartmentId }>(
  items: readonly T[],
  departmentId: DepartmentId
): T[] {
  return items.filter(
    (item) => resolveDepartmentId(item.departmentId) === departmentId
  );
}

/**
 * Determine initial department on app launch from URL query string.
 * - Default opening screen (`/`): returns `null` (shows Radial Department Launch Hub).
 * - Explicit `?dept=<validId>`: opens directly into that department.
 * - Push/deep-link `?view=orders|categories|profile`: opens into `'grocery'` directly.
 */
export function parseInitialDepartmentFromUrl(
  search: string
): DepartmentId | null {
  if (!search) return null;
  const params = new URLSearchParams(search);
  const dept = params.get('dept');
  if (dept && isDepartmentId(dept.trim().toLowerCase())) {
    return dept.trim().toLowerCase() as DepartmentId;
  }
  const view = params.get('view') || params.get('tab');
  if (view === 'orders' || view === 'categories' || view === 'profile') {
    return 'grocery';
  }
  return null;
}

/**
 * Inline SVG fallback badge so no department circle can ever show a broken image icon.
 */
export function getDepartmentFallbackSvgDataUri(deptId: DepartmentId): string {
  const palette: Record<DepartmentId, { bg: string; accent: string; glyph: string }> = {
    grocery: { bg: '#ECFDF5', accent: '#15803D', glyph: 'M7 10h10l-1.2 7.5a2 2 0 0 1-2 1.5h-3.6a2 2 0 0 1-2-1.5L7 10zm2-3a3 3 0 0 1 6 0' },
    clothes: { bg: '#F8FAFC', accent: '#334155', glyph: 'M8 5l4 2 4-2 3 3-2 2-1-1v10H8V9l-1 1-2-2 3-3z' },
    cosmetics: { bg: '#FDF2F8', accent: '#BE185D', glyph: 'M9 4h6v3H9V4zm-1 5h8l-1 11H9L8 9z' },
    home: { bg: '#FFFBEB', accent: '#B45309', glyph: 'M4 11l8-6 8 6v8a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-8z' },
    electronics: { bg: '#EFF6FF', accent: '#1D4ED8', glyph: 'M7 4h10a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zm5 13h.01' },
    'food-restaurants': { bg: '#FFF7ED', accent: '#C2410C', glyph: 'M5 13a7 7 0 0 1 14 0H5zm-1 3h16v2H4v-2z' },
  };
  const p = palette[deptId] ?? palette.grocery;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none"><rect width="24" height="24" rx="12" fill="${p.bg}"/><path d="${p.glyph}" stroke="${p.accent}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export interface DeptDeliveredTemplateEntry {
  title: string;
  closing: string;
}

/**
 * Trilingual Order-Delivered templates shared between the React UI
 * (Delivered Thank-You Popup, Notification Bell, OneSignal Push, Admin Tester)
 * and `public/sw.js` OS notifications.
 */
export const DEPT_DELIVERED_TEMPLATES: Record<
  OrderDepartmentId,
  Record<Language, DeptDeliveredTemplateEntry>
> = {
  grocery: {
    ku: {
      title: '🛒 پێداویستییەکانت گەیشتن! — snap market',
      closing: 'عافیەتتان بێت و سوپاس بۆ کڕینەکەت!',
    },
    ar: {
      title: '🛒 وصلت مقاضي بيتك! — snap market',
      closing: 'بالعافية وشكراً لتسوقك معنا!',
    },
    en: {
      title: '🛒 Your Groceries Arrived! — snap market',
      closing: 'Fresh at your door — thank you for shopping with us!',
    },
  },
  'food-restaurants': {
    ku: {
      title: '🍽️ خواردنەکەت بە گەرمی گەیشت! — snap market',
      closing: 'نۆشی گیانتان بێت!',
    },
    ar: {
      title: '🍽️ وصل طلبك الساخن! — snap market',
      closing: 'بالعافية وصحتين!',
    },
    en: {
      title: '🍽️ Your Food Has Arrived! — snap market',
      closing: 'Enjoy your meal!',
    },
  },
  clothes: {
    ku: {
      title: '👕 جلوبەرگەکەت گەیشت! — snap market',
      closing: 'پیرۆزت بێت و بە خۆشی لەبەری بکەیت!',
    },
    ar: {
      title: '👕 وصلت ملابسك! — snap market',
      closing: 'ملبوس العافية وتتهنى بها!',
    },
    en: {
      title: '👕 Your Clothes Have Arrived! — snap market',
      closing: 'Wear it in style!',
    },
  },
  cosmetics: {
    ku: {
      title: '✨ بەرهەمە جوانکارییەکەت گەیشت! — snap market',
      closing: 'بە خۆشی بەکاریبهێنە و هەمیشە گەشاوە بیت!',
    },
    ar: {
      title: '✨ وصلت مستحضرات التجميل! — snap market',
      closing: 'تتهنى بها وبالتألق الدائم!',
    },
    en: {
      title: '✨ Your Beauty Order Arrived! — snap market',
      closing: 'Enjoy your glow!',
    },
  },
  home: {
    ku: {
      title: '🏠 کەلوپەلی ماڵەکەت گەیشت! — snap market',
      closing: 'ماڵتان ئاوەدان بێت و بە خۆشی بەکاریبهێنن!',
    },
    ar: {
      title: '🏠 وصلت مستلزمات منزلك! — snap market',
      closing: 'بيتكم عامر وتتهنون بها!',
    },
    en: {
      title: '🏠 Your Home Order Arrived! — snap market',
      closing: 'Enjoy your upgraded home!',
    },
  },
  electronics: {
    ku: {
      title: '📱 ئامێرە ئەلیکترۆنییەکەت گەیشت! — snap market',
      closing: 'پیرۆزت بێت و بە خۆشی بەکاریبهێنیت!',
    },
    ar: {
      title: '📱 وصل طلبك الإلكتروني! — snap market',
      closing: 'مبروك وتتهنى باستخدامه!',
    },
    en: {
      title: '📱 Your Tech Order Arrived! — snap market',
      closing: 'Enjoy your new gear!',
    },
  },
  mixed: {
    ku: {
      title: '🎉 داواکارییەکەت گەیشت! — snap market',
      closing: 'بە خۆشی بەکاریبهێنیت و سوپاس بۆ متمانەکەت!',
    },
    ar: {
      title: '🎉 وصل طلبك! — snap market',
      closing: 'تتهنى بها وشكراً لثقتك بنا!',
    },
    en: {
      title: '🎉 Your Order Has Arrived! — snap market',
      closing: 'Enjoy your purchase!',
    },
  },
};

export interface DepartmentDeliveredMessage {
  departmentId: OrderDepartmentId;
  title: string;
  headline: string;
  body: string;
  closing: string;
  dir: 'rtl' | 'ltr';
  langCode: 'ckb' | 'ar' | 'en';
  actionLabel: string;
}

/**
 * Builds the exact department-aware Order Delivered title and body in Kurdish Sorani (`ku`),
 * Arabic (`ar`), or English (`en`), matching `public/sw.js` `buildDeliveredMessage`.
 */
export function buildDepartmentDeliveredMessage(params: {
  departmentId?: unknown;
  lang?: Language;
  orderId?: string;
  savings?: number;
}): DepartmentDeliveredMessage {
  const lang: Language =
    params.lang === 'ar' || params.lang === 'en' || params.lang === 'ku'
      ? params.lang
      : 'ku';
  const rawDept =
    typeof params.departmentId === 'string'
      ? params.departmentId.trim().toLowerCase()
      : '';
  const deptKey: OrderDepartmentId = isOrderDepartmentId(rawDept)
    ? rawDept
    : 'mixed';
  const tpl = DEPT_DELIVERED_TEMPLATES[deptKey][lang];
  const headline = tpl.title.replace(/\s*—\s*snap market\s*$/i, '').trim();
  const orderId = (params.orderId || '').trim();
  const savingsNum = Math.max(0, Math.round(Number(params.savings || 0)));
  const savings = savingsNum.toLocaleString('en-US');

  if (lang === 'ar') {
    return {
      departmentId: deptKey,
      title: tpl.title,
      headline,
      body:
        savingsNum > 0
          ? `تم توصيل طلبك #${orderId} بنجاح. وفّرت ${savings} د.ع 💚 ${tpl.closing}`
          : `تم توصيل طلبك #${orderId} بنجاح 💚 ${tpl.closing}`,
      closing: tpl.closing,
      dir: 'rtl',
      langCode: 'ar',
      actionLabel: 'عرض الطلب',
    };
  }

  if (lang === 'en') {
    return {
      departmentId: deptKey,
      title: tpl.title,
      headline,
      body:
        savingsNum > 0
          ? `Order #${orderId} has been delivered! You saved ${savings} IQD 💚 ${tpl.closing}`
          : `Order #${orderId} has been delivered 💚 ${tpl.closing}`,
      closing: tpl.closing,
      dir: 'ltr',
      langCode: 'en',
      actionLabel: 'View Order',
    };
  }

  return {
    departmentId: deptKey,
    title: tpl.title,
    headline,
    body:
      savingsNum > 0
        ? `داواکاری #${orderId} بە سەلامەتی گەیشت. ${savings} دینارت پاشەکەوت کرد 💚 ${tpl.closing}`
        : `داواکاری #${orderId} بە سەلامەتی گەیشت 💚 ${tpl.closing}`,
    closing: tpl.closing,
    dir: 'rtl',
    langCode: 'ckb',
    actionLabel: 'بینینی داواکاری',
  };
}
