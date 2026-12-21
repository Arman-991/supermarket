import type { DepartmentId, Language, Product } from '../types/grocery';
import { computeCardDiscount } from '../utils/storefrontCatalogLogic';

export type SeasonalMaskPresetId =
  | 'everyday_off'
  | 'christmas_holiday_feast'
  | 'holiday_crimson'
  | 'spring_newroz'
  | 'ramadan_eid'
  | 'custom';

export type SeasonalMaskParticleType = 'snow' | 'petals' | 'gold_dots' | 'none';

export type SeasonalStampId = 'festive_feast' | 'fresh_picks' | 'gifts_sweets';

export interface SeasonalMaskLocalizedText {
  ku: string;
  ar: string;
  en: string;
}

export interface SeasonalMaskConfig {
  enabled: boolean;
  presetId: SeasonalMaskPresetId;
  backgroundColor: string;
  backgroundImageUrl: string;
  plaqueBgColor: string;
  priceStickerBgColor: string;
  awningPngUrl: string;
  leftGarlandPngUrl: string;
  rightGarlandPngUrl: string;
  cardCornerPngUrl: string;
  showAwning: boolean;
  showSideGarlands: boolean;
  showCardCorners: boolean;
  showParticles: boolean;
  particleType: SeasonalMaskParticleType;
  bannerTitle: SeasonalMaskLocalizedText;
  bannerSubtitle: SeasonalMaskLocalizedText;
  updatedAtMs?: number;
}

export interface SeasonalMaskPresetMeta {
  id: SeasonalMaskPresetId;
  labelKu: string;
  labelAr: string;
  labelEn: string;
  swatch: string;
  isDarkBackdrop: boolean;
  config: SeasonalMaskConfig;
}

export interface SeasonalStampSpec {
  id: SeasonalStampId;
  label: SeasonalMaskLocalizedText;
}

export const HOLIDAY_DEFAULT_PNG_PATHS = {
  awningPngUrl: '/assets/awning-snow.png',
  leftGarlandPngUrl: '/assets/pine-garland-left.png',
  rightGarlandPngUrl: '/assets/pine-garland-right.png',
  cardCornerPngUrl: '/assets/card-bow-corner.png',
} as const;

export const SEASONAL_FILTER_STAMPS: SeasonalStampSpec[] = [
  {
    id: 'festive_feast',
    label: {
      ku: 'خواردنی جەژن',
      ar: 'وليمة العيد',
      en: 'FESTIVE FEAST',
    },
  },
  {
    id: 'fresh_picks',
    label: {
      ku: 'هەڵبژاردەی تازە',
      ar: 'مختارات طازجة',
      en: 'FRESH PICKS',
    },
  },
  {
    id: 'gifts_sweets',
    label: {
      ku: 'دیاری و شیرینی',
      ar: 'هدايا وحلويات',
      en: 'GIFTS & SWEETS',
    },
  },
];

const HOLIDAY_FEAST_TITLE: SeasonalMaskLocalizedText = {
  ku: 'SUPPERMART • HOLIDAY FEAST',
  ar: 'SUPPERMART • HOLIDAY FEAST',
  en: 'SUPPERMART • HOLIDAY FEAST',
};

const HOLIDAY_FEAST_SUBTITLE: SeasonalMaskLocalizedText = {
  ku: 'جەژنی لەدایکبوون و سەری ساڵ • هەولێر',
  ar: 'أعياد الميلاد ورأس السنة • أربيل',
  en: 'Christmas & New Year • Erbil',
};

const SPRING_NEWROZ_TITLE: SeasonalMaskLocalizedText = {
  ku: 'SUPPERMART • بەهار و نەورۆز',
  ar: 'SUPPERMART • الربيع ونوروز',
  en: 'SUPPERMART • SPRING & NEWROZ',
};

const SPRING_NEWROZ_SUBTITLE: SeasonalMaskLocalizedText = {
  ku: 'بەهاری تازە و نرخی هەرزان • هەولێر',
  ar: 'ربيع طازج وأسعار مخفضة • أربيل',
  en: 'Fresh Spring Market • Erbil',
};

const RAMADAN_EID_TITLE: SeasonalMaskLocalizedText = {
  ku: 'SUPPERMART • ڕەمەزان و جەژن',
  ar: 'SUPPERMART • رمضان والعيد',
  en: 'SUPPERMART • RAMADAN & EID',
};

const RAMADAN_EID_SUBTITLE: SeasonalMaskLocalizedText = {
  ku: 'پێداویستی سفرەی بەربانگ و جەژن • هەولێر',
  ar: 'مستلزمات سفرة الإفطار والعيد • أربيل',
  en: 'Iftar & Eid Essentials • Erbil',
};

export const SEASONAL_MASK_PRESETS: Record<
  SeasonalMaskPresetId,
  SeasonalMaskPresetMeta
> = {
  everyday_off: {
    id: 'everyday_off',
    labelKu: 'ئاسایی (کوژاوە)',
    labelAr: 'عادي (متوقف)',
    labelEn: 'Off / Everyday',
    swatch: '#FAF6EC',
    isDarkBackdrop: false,
    config: {
      enabled: false,
      presetId: 'everyday_off',
      backgroundColor: '#FAF6EC',
      backgroundImageUrl: '',
      plaqueBgColor: '#7A181F',
      priceStickerBgColor: '#F3D179',
      awningPngUrl: '',
      leftGarlandPngUrl: '',
      rightGarlandPngUrl: '',
      cardCornerPngUrl: '',
      showAwning: false,
      showSideGarlands: false,
      showCardCorners: false,
      showParticles: false,
      particleType: 'none',
      bannerTitle: { ...HOLIDAY_FEAST_TITLE },
      bannerSubtitle: { ...HOLIDAY_FEAST_SUBTITLE },
    },
  },
  christmas_holiday_feast: {
    id: 'christmas_holiday_feast',
    labelKu: 'جەژنی زستان — سەوزی زومرود',
    labelAr: 'وليمة العيد — زمردي',
    labelEn: 'Holiday Feast Emerald',
    swatch: '#0F4C36',
    isDarkBackdrop: true,
    config: {
      enabled: true,
      presetId: 'christmas_holiday_feast',
      backgroundColor: 'linear-gradient(180deg, #12543C 0%, #0B3C2A 100%)',
      backgroundImageUrl: '',
      plaqueBgColor: '#7A181F',
      priceStickerBgColor: '#F3D179',
      awningPngUrl: HOLIDAY_DEFAULT_PNG_PATHS.awningPngUrl,
      leftGarlandPngUrl: HOLIDAY_DEFAULT_PNG_PATHS.leftGarlandPngUrl,
      rightGarlandPngUrl: HOLIDAY_DEFAULT_PNG_PATHS.rightGarlandPngUrl,
      cardCornerPngUrl: HOLIDAY_DEFAULT_PNG_PATHS.cardCornerPngUrl,
      showAwning: true,
      showSideGarlands: true,
      showCardCorners: true,
      showParticles: true,
      particleType: 'snow',
      bannerTitle: { ...HOLIDAY_FEAST_TITLE },
      bannerSubtitle: { ...HOLIDAY_FEAST_SUBTITLE },
    },
  },
  holiday_crimson: {
    id: 'holiday_crimson',
    labelKu: 'جەژن — سووری شاهانە',
    labelAr: 'العيد — أحمر قرمزي',
    labelEn: 'Holiday Crimson',
    swatch: '#7A181F',
    isDarkBackdrop: true,
    config: {
      enabled: true,
      presetId: 'holiday_crimson',
      backgroundColor: 'linear-gradient(180deg, #7A181F 0%, #520E14 100%)',
      backgroundImageUrl: '',
      plaqueBgColor: '#0F4C36',
      priceStickerBgColor: '#F3D179',
      awningPngUrl: HOLIDAY_DEFAULT_PNG_PATHS.awningPngUrl,
      leftGarlandPngUrl: HOLIDAY_DEFAULT_PNG_PATHS.leftGarlandPngUrl,
      rightGarlandPngUrl: HOLIDAY_DEFAULT_PNG_PATHS.rightGarlandPngUrl,
      cardCornerPngUrl: HOLIDAY_DEFAULT_PNG_PATHS.cardCornerPngUrl,
      showAwning: true,
      showSideGarlands: true,
      showCardCorners: true,
      showParticles: true,
      particleType: 'snow',
      bannerTitle: { ...HOLIDAY_FEAST_TITLE },
      bannerSubtitle: { ...HOLIDAY_FEAST_SUBTITLE },
    },
  },
  spring_newroz: {
    id: 'spring_newroz',
    labelKu: 'بەهار و نەورۆز',
    labelAr: 'الربيع ونوروز',
    labelEn: 'Spring & Newroz',
    swatch: '#88B84E',
    isDarkBackdrop: false,
    config: {
      enabled: true,
      presetId: 'spring_newroz',
      backgroundColor:
        'linear-gradient(180deg, #88B84E 0%, #DCE8CE 45%, #FAF5E4 100%)',
      backgroundImageUrl: '',
      plaqueBgColor: '#245A33',
      priceStickerBgColor: '#F3D179',
      awningPngUrl: '',
      leftGarlandPngUrl: '',
      rightGarlandPngUrl: '',
      cardCornerPngUrl: '',
      showAwning: true,
      showSideGarlands: true,
      showCardCorners: true,
      showParticles: true,
      particleType: 'petals',
      bannerTitle: { ...SPRING_NEWROZ_TITLE },
      bannerSubtitle: { ...SPRING_NEWROZ_SUBTITLE },
    },
  },
  ramadan_eid: {
    id: 'ramadan_eid',
    labelKu: 'ڕەمەزان و جەژن',
    labelAr: 'رمضان والعيد',
    labelEn: 'Ramadan & Eid',
    swatch: '#0C3B2E',
    isDarkBackdrop: true,
    config: {
      enabled: true,
      presetId: 'ramadan_eid',
      backgroundColor: 'linear-gradient(180deg, #0C3B2E 0%, #07261E 100%)',
      backgroundImageUrl: '',
      plaqueBgColor: '#134D3C',
      priceStickerBgColor: '#F3D179',
      awningPngUrl: '',
      leftGarlandPngUrl: '',
      rightGarlandPngUrl: '',
      cardCornerPngUrl: '',
      showAwning: true,
      showSideGarlands: true,
      showCardCorners: true,
      showParticles: true,
      particleType: 'gold_dots',
      bannerTitle: { ...RAMADAN_EID_TITLE },
      bannerSubtitle: { ...RAMADAN_EID_SUBTITLE },
    },
  },
  custom: {
    id: 'custom',
    labelKu: 'تایبەت (دەستی)',
    labelAr: 'مخصص',
    labelEn: 'Custom',
    swatch: '#156A47',
    isDarkBackdrop: true,
    config: {
      enabled: true,
      presetId: 'custom',
      backgroundColor: 'linear-gradient(180deg, #12543C 0%, #0B3C2A 100%)',
      backgroundImageUrl: '',
      plaqueBgColor: '#7A181F',
      priceStickerBgColor: '#F3D179',
      awningPngUrl: HOLIDAY_DEFAULT_PNG_PATHS.awningPngUrl,
      leftGarlandPngUrl: HOLIDAY_DEFAULT_PNG_PATHS.leftGarlandPngUrl,
      rightGarlandPngUrl: HOLIDAY_DEFAULT_PNG_PATHS.rightGarlandPngUrl,
      cardCornerPngUrl: HOLIDAY_DEFAULT_PNG_PATHS.cardCornerPngUrl,
      showAwning: true,
      showSideGarlands: true,
      showCardCorners: true,
      showParticles: true,
      particleType: 'snow',
      bannerTitle: { ...HOLIDAY_FEAST_TITLE },
      bannerSubtitle: { ...HOLIDAY_FEAST_SUBTITLE },
    },
  },
};

export const SEASONAL_MASK_PRESET_ORDER: SeasonalMaskPresetId[] = [
  'everyday_off',
  'christmas_holiday_feast',
  'holiday_crimson',
  'spring_newroz',
  'ramadan_eid',
  'custom',
];

export const DEFAULT_SEASONAL_MASK_CONFIG: SeasonalMaskConfig = {
  ...SEASONAL_MASK_PRESETS.christmas_holiday_feast.config,
  bannerTitle: { ...SEASONAL_MASK_PRESETS.christmas_holiday_feast.config.bannerTitle },
  bannerSubtitle: {
    ...SEASONAL_MASK_PRESETS.christmas_holiday_feast.config.bannerSubtitle,
  },
};

export function isValidSeasonalMaskPresetId(
  val: unknown
): val is SeasonalMaskPresetId {
  return (
    val === 'everyday_off' ||
    val === 'christmas_holiday_feast' ||
    val === 'holiday_crimson' ||
    val === 'spring_newroz' ||
    val === 'ramadan_eid' ||
    val === 'custom'
  );
}

export function isValidSeasonalMaskParticleType(
  val: unknown
): val is SeasonalMaskParticleType {
  return (
    val === 'snow' || val === 'petals' || val === 'gold_dots' || val === 'none'
  );
}

function sanitizeImageUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim().slice(0, 1000);
  if (!trimmed) return '';
  if (
    trimmed.startsWith('/') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://')
  ) {
    return trimmed;
  }
  return '';
}

function sanitizeCssBackground(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim().slice(0, 240);
  if (!trimmed) return fallback;
  if (/[;{}<>]/.test(trimmed) || /url\s*\(/i.test(trimmed)) {
    return fallback;
  }
  return trimmed;
}

function sanitizeHexColor(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim().slice(0, 40);
  if (/^#[0-9a-fA-F]{3,8}$/.test(trimmed)) {
    return trimmed;
  }
  return fallback;
}

function sanitizeLocalizedText(
  raw: unknown,
  fallback: SeasonalMaskLocalizedText,
  maxLen: number
): SeasonalMaskLocalizedText {
  if (!raw || typeof raw !== 'object') return { ...fallback };
  const map = raw as Record<string, unknown>;
  return {
    ku:
      typeof map.ku === 'string' && map.ku.trim()
        ? map.ku.trim().slice(0, maxLen)
        : fallback.ku,
    ar:
      typeof map.ar === 'string' && map.ar.trim()
        ? map.ar.trim().slice(0, maxLen)
        : fallback.ar,
    en:
      typeof map.en === 'string' && map.en.trim()
        ? map.en.trim().slice(0, maxLen)
        : fallback.en,
  };
}

export function mergeSeasonalMaskConfig(
  raw?: Partial<Record<keyof SeasonalMaskConfig, unknown>> | null
): SeasonalMaskConfig {
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_SEASONAL_MASK_CONFIG,
      bannerTitle: { ...DEFAULT_SEASONAL_MASK_CONFIG.bannerTitle },
      bannerSubtitle: { ...DEFAULT_SEASONAL_MASK_CONFIG.bannerSubtitle },
    };
  }

  const presetId: SeasonalMaskPresetId = isValidSeasonalMaskPresetId(
    raw.presetId
  )
    ? raw.presetId
    : DEFAULT_SEASONAL_MASK_CONFIG.presetId;
  const base = SEASONAL_MASK_PRESETS[presetId].config;

  const enabled =
    typeof raw.enabled === 'boolean'
      ? raw.enabled
      : presetId === 'everyday_off'
        ? false
        : base.enabled;

  return {
    enabled,
    presetId,
    backgroundColor: sanitizeCssBackground(
      raw.backgroundColor,
      base.backgroundColor
    ),
    backgroundImageUrl:
      typeof raw.backgroundImageUrl === 'string'
        ? sanitizeImageUrl(raw.backgroundImageUrl)
        : base.backgroundImageUrl,
    plaqueBgColor: sanitizeHexColor(raw.plaqueBgColor, base.plaqueBgColor),
    priceStickerBgColor: sanitizeHexColor(
      raw.priceStickerBgColor,
      base.priceStickerBgColor
    ),
    awningPngUrl:
      typeof raw.awningPngUrl === 'string'
        ? sanitizeImageUrl(raw.awningPngUrl)
        : base.awningPngUrl,
    leftGarlandPngUrl:
      typeof raw.leftGarlandPngUrl === 'string'
        ? sanitizeImageUrl(raw.leftGarlandPngUrl)
        : base.leftGarlandPngUrl,
    rightGarlandPngUrl:
      typeof raw.rightGarlandPngUrl === 'string'
        ? sanitizeImageUrl(raw.rightGarlandPngUrl)
        : base.rightGarlandPngUrl,
    cardCornerPngUrl:
      typeof raw.cardCornerPngUrl === 'string'
        ? sanitizeImageUrl(raw.cardCornerPngUrl)
        : base.cardCornerPngUrl,
    showAwning:
      typeof raw.showAwning === 'boolean' ? raw.showAwning : base.showAwning,
    showSideGarlands:
      typeof raw.showSideGarlands === 'boolean'
        ? raw.showSideGarlands
        : base.showSideGarlands,
    showCardCorners:
      typeof raw.showCardCorners === 'boolean'
        ? raw.showCardCorners
        : base.showCardCorners,
    showParticles:
      typeof raw.showParticles === 'boolean'
        ? raw.showParticles
        : base.showParticles,
    particleType: isValidSeasonalMaskParticleType(raw.particleType)
      ? raw.particleType
      : base.particleType,
    bannerTitle: sanitizeLocalizedText(raw.bannerTitle, base.bannerTitle, 120),
    bannerSubtitle: sanitizeLocalizedText(
      raw.bannerSubtitle,
      base.bannerSubtitle,
      160
    ),
    ...(typeof raw.updatedAtMs === 'number' && Number.isFinite(raw.updatedAtMs)
      ? { updatedAtMs: raw.updatedAtMs }
      : {}),
  };
}

export function sanitizeSeasonalMaskPayload(
  input: SeasonalMaskConfig
): SeasonalMaskConfig {
  return mergeSeasonalMaskConfig(input);
}

/**
 * The Seasonal Mask transforms ONLY the Supermarket / Grocery department (`'grocery'`).
 * Main Hub (`null`), Dark Culinary Restaurants (`'food-restaurants'`), and all other
 * departments stay 100% untouched.
 */
export function isSeasonalMaskActiveForDepartment(
  config: SeasonalMaskConfig,
  departmentId: DepartmentId | null | undefined
): boolean {
  if (!config.enabled || config.presetId === 'everyday_off') return false;
  return departmentId === 'grocery';
}

function hexLuminance(hex: string): number | null {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.length === 6
        ? clean
        : null;
  if (!full || !/^[0-9a-fA-F]{6}$/.test(full)) return null;
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  const toLinear = (c: number) =>
    c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

export function isSeasonalMaskDarkSurface(config: SeasonalMaskConfig): boolean {
  if (!config.enabled || config.presetId === 'everyday_off') return false;
  const hexMatches = (config.backgroundColor || '').match(/#[0-9a-fA-F]{3,6}/g);
  if (hexMatches && hexMatches.length > 0) {
    const luminances = hexMatches
      .map(hexLuminance)
      .filter((v): v is number => v !== null);
    if (luminances.length > 0) {
      const avg =
        luminances.reduce((acc, v) => acc + v, 0) / luminances.length;
      return avg < 0.28;
    }
  }
  return SEASONAL_MASK_PRESETS[config.presetId]?.isDarkBackdrop ?? true;
}

export function getSeasonalMaskTextByLang(
  map: SeasonalMaskLocalizedText | undefined,
  language: Language
): string {
  if (!map) return '';
  if (language === 'ku') return (map.ku || map.en || map.ar || '').trim();
  if (language === 'ar') return (map.ar || map.en || map.ku || '').trim();
  return (map.en || map.ku || map.ar || '').trim();
}

/**
 * Pure filter predicate for the 3 circular scalloped cream vintage stamps
 * (`FESTIVE FEAST`, `FRESH PICKS`, `GIFTS & SWEETS`) over real Firestore products.
 */
export function matchesSeasonalStamp(
  product: Product,
  stampId: SeasonalStampId
): boolean {
  const hay = `${product.categoryId} ${product.nameEn} ${product.nameKu} ${product.nameAr}`.toLowerCase();

  if (stampId === 'fresh_picks') {
    return (
      /fruit|veg|produce|meat|chicken|poultry|dairy|egg|milk|bread|bakery|tomato|cucumber|تازە|میوە|سەوزە|شیر|گۆشت|مریشک|نان/.test(
        hay
      ) ||
      product.categoryId === 'cat-fruits-veg' ||
      product.categoryId === 'cat-dairy-eggs' ||
      product.categoryId === 'cat-meat-poultry' ||
      product.categoryId === 'cat-bakery'
    );
  }

  if (stampId === 'gifts_sweets') {
    return (
      /sweet|chocolat|candy|biscuit|cookie|cake|nut|date|honey|jam|tea|coffee|snack|drink|juice|cola|شیرینی|چۆکۆلاتە|هەنگوین|خورما|چا|قاوە|شەربەت/.test(
        hay
      ) ||
      product.categoryId === 'cat-snacks' ||
      product.categoryId === 'cat-sweets' ||
      product.categoryId === 'cat-beverages' ||
      product.categoryId === 'cat-breakfast'
    );
  }

  // festive_feast: featured deals, popular holiday table staples, poultry/rice/oil/beverages
  const discount = computeCardDiscount(product);
  return (
    Boolean(product.showInDeals || product.showInPopular || product.isSponsored) ||
    discount.showDiscount ||
    /rice|oil|chicken|meat|pasta|juice|cola|water|برنج|ڕۆن|مریشک|گۆشت|شەربەت|ئاو/.test(
      hay
    )
  );
}
