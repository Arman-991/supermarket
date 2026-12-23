import type {
  DepartmentConfigItem,
  DepartmentId,
  DepartmentOrbitRing,
  DepartmentsSettingsDoc,
  Language,
  OrderDepartmentId,
} from '../types/grocery';

/**
 * Dual-Ring 12-Department Orbital Sequence:
 *
 * Inner Orbit (6 Flagship Medallions — even clock positions):
 *  0: 12 o'clock (-90°)  -> grocery          (Open by default; includes Water & Gas)
 *  1:  2 o'clock (-30°)  -> pharmacy
 *  2:  4 o'clock (+30°)  -> flowers-gifts
 *  3:  6 o'clock (+90°)  -> cosmetics        (Open by default)
 *  4:  8 o'clock (+150°) -> home             (Open by default)
 *  5: 10 o'clock (-150°) -> food-restaurants (Open by default)
 *
 * Outer Staggered Orbit (6 Circles tucked cleanly between inner circles — odd clock positions):
 *  6:  1 o'clock (-60°)  -> sweets-nuts
 *  7:  3 o'clock (  0°)  -> clothes          (Open by default)
 *  8:  5 o'clock (+60°)  -> baby-toys
 *  9:  7 o'clock (+120°) -> pet-shop
 * 10:  9 o'clock (180°)  -> electronics      (Open by default)
 * 11: 11 o'clock (-120°) -> mobile-cards
 */
export const DEPARTMENT_IDS: readonly DepartmentId[] = [
  'grocery',
  'pharmacy',
  'flowers-gifts',
  'cosmetics',
  'home',
  'food-restaurants',
  'sweets-nuts',
  'clothes',
  'baby-toys',
  'pet-shop',
  'electronics',
  'mobile-cards',
] as const;

export interface DepartmentMeta {
  id: DepartmentId;
  orbitIndex: number;
  orbitRing: DepartmentOrbitRing;
  clockPosition: number;
  angleDeg: number;
  nameKu: string;
  nameAr: string;
  nameEn: string;
  defaultActive: boolean;
  isPrimary?: boolean;
  isExpress?: boolean;
  searchKeywords: string;
}

export const DEFAULT_DEPARTMENTS_META: readonly DepartmentMeta[] = [
  // INNER ORBIT (6 Flagship Circles)
  {
    id: 'grocery',
    orbitIndex: 0,
    orbitRing: 'inner',
    clockPosition: 12,
    angleDeg: -90,
    nameKu: 'سووپەرمارکێت',
    nameAr: 'سوبر ماركت',
    nameEn: 'Grocery',
    defaultActive: true,
    isPrimary: true,
    isExpress: true,
    searchKeywords:
      'grocery supermarket water gas produce dairy meat bakery pantry milk bread ئاو غاز سووپەرمارکێت سوپەرمارکێت سوبر ماركت مياه غاز',
  },
  {
    id: 'pharmacy',
    orbitIndex: 1,
    orbitRing: 'inner',
    clockPosition: 2,
    angleDeg: -30,
    nameKu: 'دەرمانخانە',
    nameAr: 'الصيدلية',
    nameEn: 'Pharmacy',
    defaultActive: false,
    isExpress: true,
    searchKeywords: 'pharmacy medicine vitamins health first aid دەرمانخانە دەرمان الصيدلية دواء',
  },
  {
    id: 'flowers-gifts',
    orbitIndex: 2,
    orbitRing: 'inner',
    clockPosition: 4,
    angleDeg: 30,
    nameKu: 'گوڵ و دیاری',
    nameAr: 'الزهور والهدايا',
    nameEn: 'Flowers & Gifts',
    defaultActive: false,
    isExpress: true,
    searchKeywords: 'flowers gifts roses bouquet chocolate گوڵ دیاری الزهور الهدايا ورد',
  },
  {
    id: 'cosmetics',
    orbitIndex: 3,
    orbitRing: 'inner',
    clockPosition: 6,
    angleDeg: 90,
    nameKu: 'جوانکاری',
    nameAr: 'التجميل',
    nameEn: 'Cosmetics',
    defaultActive: true,
    isExpress: false,
    searchKeywords: 'cosmetics beauty makeup skincare perfume جوانکاری ماکیاژ التجميل مكياج عطور',
  },
  {
    id: 'home',
    orbitIndex: 4,
    orbitRing: 'inner',
    clockPosition: 8,
    angleDeg: 150,
    nameKu: 'ماڵەوە',
    nameAr: 'المنزل',
    nameEn: 'Home',
    defaultActive: true,
    isExpress: false,
    searchKeywords: 'home kitchen decor cookware cleaning ماڵەوە کەلوپەلی ماڵ المنزل المطبخ',
  },
  {
    id: 'food-restaurants',
    orbitIndex: 5,
    orbitRing: 'inner',
    clockPosition: 10,
    angleDeg: -150,
    nameKu: 'چێشتخانەکان',
    nameAr: 'المطاعم',
    nameEn: 'Food & Restaurants',
    defaultActive: true,
    isExpress: true,
    searchKeywords: 'food restaurants burger pizza kebab shawarma meals چێشتخانە خواردن المطاعم أطعمة',
  },
  // OUTER STAGGERED ORBIT (6 Circles tucked cleanly between inner circles)
  {
    id: 'sweets-nuts',
    orbitIndex: 6,
    orbitRing: 'outer',
    clockPosition: 1,
    angleDeg: -60,
    nameKu: 'شیرینی و چەرەس',
    nameAr: 'الحلويات والمكسرات',
    nameEn: 'Sweets & Nuts',
    defaultActive: false,
    isExpress: true,
    searchKeywords: 'sweets nuts baklava pistachio dates candy شیرینی چەرەزات الحلويات المكسرات',
  },
  {
    id: 'clothes',
    orbitIndex: 7,
    orbitRing: 'outer',
    clockPosition: 3,
    angleDeg: 0,
    nameKu: 'جلوبەرگ',
    nameAr: 'الملابس',
    nameEn: 'Clothes',
    defaultActive: true,
    isExpress: false,
    searchKeywords: 'clothes fashion apparel shirts shoes جلوبەرگ پۆشاک الملابس أزياء',
  },
  {
    id: 'baby-toys',
    orbitIndex: 8,
    orbitRing: 'outer',
    clockPosition: 5,
    angleDeg: 60,
    nameKu: 'منداڵان و یاری',
    nameAr: 'الأطفال والألعاب',
    nameEn: 'Baby & Toys',
    defaultActive: false,
    isExpress: false,
    searchKeywords: 'baby toys diapers kids stroller formula منداڵان یاری دایبی الأطفال الألعاب',
  },
  {
    id: 'pet-shop',
    orbitIndex: 9,
    orbitRing: 'outer',
    clockPosition: 7,
    angleDeg: 120,
    nameKu: 'ئاژەڵی ماڵی',
    nameAr: 'الحيوانات الأليفة',
    nameEn: 'Pet Shop',
    defaultActive: false,
    isExpress: false,
    searchKeywords: 'pet shop cat dog food kibble litter ئاژەڵی ماڵی پشیلە سەگ الحيوانات الأليفة',
  },
  {
    id: 'electronics',
    orbitIndex: 10,
    orbitRing: 'outer',
    clockPosition: 9,
    angleDeg: 180,
    nameKu: 'ئەلیکترۆنی',
    nameAr: 'الإلكترونيات',
    nameEn: 'Electronics',
    defaultActive: true,
    isExpress: false,
    searchKeywords: 'electronics tech headphones charger phone cable ئەلیکترۆنی کارەبا الإلكترونيات',
  },
  {
    id: 'mobile-cards',
    orbitIndex: 11,
    orbitRing: 'outer',
    clockPosition: 11,
    angleDeg: -120,
    nameKu: 'کارتی مۆبایل',
    nameAr: 'بطاقات الرصيد',
    nameEn: 'Mobile Cards',
    defaultActive: false,
    isExpress: true,
    searchKeywords: 'mobile cards korek asiacell zain topup recharge gift card کارتی مۆبایل بطاقات الرصيد شحن',
  },
] as const;

const VALID_DEPARTMENT_SET = new Set<string>(DEPARTMENT_IDS);

export const ORDER_DEPARTMENT_IDS: readonly OrderDepartmentId[] = [
  ...DEPARTMENT_IDS,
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
 * without a `departmentId` field (or legacy `water-gas` / `water_gas`) automatically belongs to `'grocery'`.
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
 * Resolves an order's `departmentId` preserving `'mixed'` as well as all 12 departments.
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
 * - If all items belong to 1 department -> returns that department.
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
 * Dual-ring orbital trigonometry for any of the 12 departments.
 * Uses exact clock-hour angles (even hours on innerRing, odd hours on outerRing)
 * so inner and outer medallions interleave cleanly with zero overlap.
 */
export function computeDualRingNodePosition(
  angleDeg: number,
  radiusPx: number
): { angleDeg: number; x: number; y: number } {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    angleDeg,
    x: Number((Math.cos(rad) * radiusPx).toFixed(2)),
    y: Number((Math.sin(rad) * radiusPx).toFixed(2)),
  };
}

/**
 * Matches a hub search query against a department's trilingual names and keywords.
 */
export function matchesDepartmentHubQuery(
  deptId: DepartmentId,
  query: string
): boolean {
  const clean = query.trim().toLowerCase();
  if (!clean) return true;
  const meta = DEFAULT_DEPARTMENTS_META.find((d) => d.id === deptId);
  if (!meta) return false;
  const haystack = `${meta.nameKu} ${meta.nameAr} ${meta.nameEn} ${meta.searchKeywords}`.toLowerCase();
  return haystack.includes(clean);
}

/**
 * Merge static 12-department defaults + studio image map with optional
 * Firestore `settings/departments` overrides (custom circle photos + Open/Soon toggle).
 * Grocery always stays live/active.
 */
export function mergeDepartmentConfigs(
  defaultImages: Record<DepartmentId, string>,
  remoteSettings?: DepartmentsSettingsDoc | null
): DepartmentConfigItem[] {
  const overrides = remoteSettings?.departments ?? {};
  return DEFAULT_DEPARTMENTS_META.map((meta) => {
    const override = overrides[meta.id];
    const rawCustomImg =
      typeof override?.imageUrl === 'string' ? override.imageUrl.trim() : '';
    const isLegacyDefaultAsset = /dept_[a-z_]+_\d+\.jpg/i.test(rawCustomImg);
    const customImg = isLegacyDefaultAsset ? '' : rawCustomImg;
    const isActive =
      meta.id === 'grocery'
        ? true
        : typeof override?.isActive === 'boolean'
          ? override.isActive
          : meta.defaultActive;
    return {
      id: meta.id,
      orbitIndex: meta.orbitIndex,
      orbitRing: meta.orbitRing,
      clockPosition: meta.clockPosition,
      angleDeg: meta.angleDeg,
      nameKu: meta.nameKu,
      nameAr: meta.nameAr,
      nameEn: meta.nameEn,
      imageUrl: customImg || defaultImages[meta.id] || '',
      isActive,
      isPrimary: Boolean(meta.isPrimary),
      isExpress: Boolean(meta.isExpress),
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
 * - Default opening screen (`/`): returns `null` (shows 12-Department Launch Hub).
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
    grocery: { bg: '#ECFDF5', accent: '#059669', glyph: 'M7 10h10l-1.2 7.5a2 2 0 0 1-2 1.5h-3.6a2 2 0 0 1-2-1.5L7 10zm2-3a3 3 0 0 1 6 0' },
    pharmacy: { bg: '#F0FDFA', accent: '#0D9488', glyph: 'M12 6v12M6 12h12' },
    'flowers-gifts': { bg: '#FFF1F2', accent: '#BE123C', glyph: 'M12 20V11m0 0c-3 0-5-2-5-5 3 0 5 2 5 5zm0 0c3 0 5-2 5-5-3 0-5 2-5 5z' },
    cosmetics: { bg: '#FDF2F8', accent: '#BE185D', glyph: 'M9 4h6v3H9V4zm-1 5h8l-1 11H9L8 9z' },
    home: { bg: '#FFFBEB', accent: '#B45309', glyph: 'M4 11l8-6 8 6v8a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-8z' },
    'food-restaurants': { bg: '#FFF7ED', accent: '#C2410C', glyph: 'M5 13a7 7 0 0 1 14 0H5zm-1 3h16v2H4v-2z' },
    'sweets-nuts': { bg: '#FEF3C7', accent: '#B45309', glyph: 'M6 12c0-3.3 2.7-6 6-6s6 2.7 6 6-2.7 6-6 6-6-2.7-6-6zm3 0h6' },
    clothes: { bg: '#F8FAFC', accent: '#334155', glyph: 'M8 5l4 2 4-2 3 3-2 2-1-1v10H8V9l-1 1-2-2 3-3z' },
    'baby-toys': { bg: '#F0F9FF', accent: '#0284C7', glyph: 'M12 6a4 4 0 1 1 0 8 4 4 0 0 1 0-8zm-5 12c1.5-2 8.5-2 10 0' },
    'pet-shop': { bg: '#ECFDF5', accent: '#2E6F40', glyph: 'M8 9a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm8 0a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm-4 9c-3 0-5-1.5-5-3.5S9 11 12 11s5 1.5 5 3.5S15 18 12 18z' },
    electronics: { bg: '#EFF6FF', accent: '#1D4ED8', glyph: 'M7 4h10a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zm5 13h.01' },
    'mobile-cards': { bg: '#EFF6FF', accent: '#1D4ED8', glyph: 'M4 8h16v10H4V8zm0 4h16' },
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
 * Trilingual Order-Delivered templates for the in-app Delivered Thank-You Popup.
 */
export const DEPT_DELIVERED_TEMPLATES: Record<
  OrderDepartmentId,
  Record<Language, DeptDeliveredTemplateEntry>
> = {
  grocery: {
    ku: {
      title: '🛒 پێداویستییەکانت گەیشتن! — Suppermart',
      closing: 'عافیەتتان بێت و سوپاس بۆ کڕینەکەت!',
    },
    ar: {
      title: '🛒 وصلت مقاضي بيتك! — Suppermart',
      closing: 'بالعافية وشكراً لتسوقك معنا!',
    },
    en: {
      title: '🛒 Your Groceries Arrived! — Suppermart',
      closing: 'Fresh at your door — thank you for shopping with us!',
    },
  },
  pharmacy: {
    ku: {
      title: '💊 داواکاری دەرمانخانەت گەیشت! — Suppermart',
      closing: 'هیوای سەلامەتی و تەندروستیتان بۆ دەخوازین!',
    },
    ar: {
      title: '💊 وصل طلب الصيدلية! — Suppermart',
      closing: 'نتمنى لك دوام الصحة والعافية!',
    },
    en: {
      title: '💊 Your Pharmacy Order Arrived! — Suppermart',
      closing: 'Wishing you health and wellness!',
    },
  },
  'flowers-gifts': {
    ku: {
      title: '💐 گوڵ و دیارییەکەت گەیشت! — Suppermart',
      closing: 'بە خۆشی و شادی بەکاریبهێنن!',
    },
    ar: {
      title: '💐 وصلت الزهور والهدايا! — Suppermart',
      closing: 'نتمنى لكم أوقاتاً سعيدة!',
    },
    en: {
      title: '💐 Your Flowers & Gift Arrived! — Suppermart',
      closing: 'Hope it makes someone smile today!',
    },
  },
  'food-restaurants': {
    ku: {
      title: '🍽️ خواردنەکەت بە گەرمی گەیشت! — Suppermart',
      closing: 'نۆشی گیانتان بێت!',
    },
    ar: {
      title: '🍽️ وصل طلبك الساخن! — Suppermart',
      closing: 'بالعافية وصحتين!',
    },
    en: {
      title: '🍽️ Your Food Has Arrived! — Suppermart',
      closing: 'Enjoy your meal!',
    },
  },
  'sweets-nuts': {
    ku: {
      title: '🍯 شیرینی و چەرەزاتەکەت گەیشت! — Suppermart',
      closing: 'عافیەتتان بێت و شیرین بێت!',
    },
    ar: {
      title: '🍯 وصلت الحلويات والمكسرات! — Suppermart',
      closing: 'بالعافية والهناء!',
    },
    en: {
      title: '🍯 Your Sweets & Nuts Arrived! — Suppermart',
      closing: 'Enjoy every bite!',
    },
  },
  clothes: {
    ku: {
      title: '👕 جلوبەرگەکەت گەیشت! — Suppermart',
      closing: 'پیرۆزت بێت و بە خۆشی لەبەری بکەیت!',
    },
    ar: {
      title: '👕 وصلت ملابسك! — Suppermart',
      closing: 'ملبوس العافية وتتهنى بها!',
    },
    en: {
      title: '👕 Your Clothes Have Arrived! — Suppermart',
      closing: 'Wear it in style!',
    },
  },
  'baby-toys': {
    ku: {
      title: '🧸 داواکاری منداڵان گەیشت! — Suppermart',
      closing: 'بە خۆشی بەکاریبهێنن!',
    },
    ar: {
      title: '🧸 وصل طلب الأطفال والألعاب! — Suppermart',
      closing: 'بالفرح والعافية لأطفالكم!',
    },
    en: {
      title: '🧸 Your Baby & Toys Order Arrived! — Suppermart',
      closing: 'Enjoy the smiles!',
    },
  },
  'pet-shop': {
    ku: {
      title: '🐾 پێداویستی ئاژەڵی ماڵییەکەت گەیشت! — Suppermart',
      closing: 'سوپاس بۆ متمانەکەت بە Suppermart!',
    },
    ar: {
      title: '🐾 وصلت مستلزمات الحيوانات الأليفة! — Suppermart',
      closing: 'شكراً لتسوقك مع Suppermart!',
    },
    en: {
      title: '🐾 Your Pet Shop Order Arrived! — Suppermart',
      closing: 'Happy paws — thank you for shopping with us!',
    },
  },
  cosmetics: {
    ku: {
      title: '💄 بەرهەمە جوانکارییەکەت گەیشت! — Suppermart',
      closing: 'بە خۆشی بەکاریبهێنە و هەمیشە گەشاوە بیت!',
    },
    ar: {
      title: '💄 وصلت مستحضرات التجميل! — Suppermart',
      closing: 'تتهنى بها وبالتألق الدائم!',
    },
    en: {
      title: '💄 Your Beauty Order Arrived! — Suppermart',
      closing: 'Enjoy your glow!',
    },
  },
  home: {
    ku: {
      title: '🏠 کەلوپەلی ماڵەکەت گەیشت! — Suppermart',
      closing: 'ماڵتان ئاوەدان بێت و بە خۆشی بەکاریبهێنن!',
    },
    ar: {
      title: '🏠 وصلت مستلزمات منزلك! — Suppermart',
      closing: 'بيتكم عامر وتتهنون بها!',
    },
    en: {
      title: '🏠 Your Home Order Arrived! — Suppermart',
      closing: 'Enjoy your upgraded home!',
    },
  },
  electronics: {
    ku: {
      title: '📱 ئامێرە ئەلیکترۆنییەکەت گەیشت! — Suppermart',
      closing: 'پیرۆزت بێت و بە خۆشی بەکاریبهێنیت!',
    },
    ar: {
      title: '📱 وصل طلبك الإلكتروني! — Suppermart',
      closing: 'مبروك وتتهنى باستخدامه!',
    },
    en: {
      title: '📱 Your Tech Order Arrived! — Suppermart',
      closing: 'Enjoy your new gear!',
    },
  },
  'mobile-cards': {
    ku: {
      title: '📶 کارتی مۆبایلەکەت گەیشت! — Suppermart',
      closing: 'سوپاس بۆ کڕینەکەت لە Suppermart!',
    },
    ar: {
      title: '📶 وصلت بطاقة الرصيد! — Suppermart',
      closing: 'شكراً لتسوقك مع Suppermart!',
    },
    en: {
      title: '📶 Your Mobile Card Order Arrived! — Suppermart',
      closing: 'Thank you for shopping with Suppermart!',
    },
  },
  mixed: {
    ku: {
      title: '🎉 داواکارییەکەت گەیشت! — Suppermart',
      closing: 'بە خۆشی بەکاریبهێنیت و سوپاس بۆ متمانەکەت!',
    },
    ar: {
      title: '🎉 وصل طلبك! — Suppermart',
      closing: 'تتهنى بها وشكراً لثقتك بنا!',
    },
    en: {
      title: '🎉 Your Order Has Arrived! — Suppermart',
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
  const headline = tpl.title.replace(/\s*—\s*(?:Suppermart|snap market)\s*$/i, '').trim();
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
