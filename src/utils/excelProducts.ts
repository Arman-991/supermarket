import * as XLSX from 'xlsx';
import {
  DEFAULT_15_CATEGORIES,
  resolveDefaultPhotoForCategory,
} from '../data/defaultCategories';
import type {
  Category,
  DepartmentId,
  OrderRecord,
  Product,
  Subcategory,
} from '../types/grocery';
import { isProductInStock, matchesProductSectionFlag } from './adminLogic';
import { resolveDepartmentId } from './departmentsLogic';
import {
  mapSlugToStandardCategoryId,
  normalizeCategorySlugKey,
} from './productFallbackMedia';
import { normalizeDigits, normalizeSearchText } from './supermarketLogic';

export const EXCEL_IMPORT_HEADERS = [
  'id',
  'departmentId',
  'categoryId',
  'subcategory',
  'nameKu',
  'nameAr',
  'nameEn',
  'size',
  'ourPrice',
  'marketPrice',
  'inStock',
  'showInDeals',
  'showInPopular',
  'isNew',
  'isActive',
  'imageUrl',
  'marketPriceNote',
] as const;

export const EXCEL_BACKUP_PRODUCT_HEADERS = [
  ...EXCEL_IMPORT_HEADERS,
  'savingsIQD',
  'discountPct',
] as const;

export interface ExcelImportRowResult {
  rowNumber: number;
  rawId: string;
  rawNameKu: string;
  rawNameEn: string;
  status: 'new' | 'update' | 'skipped';
  reason?: string;
  product: Product | null;
  hadBlankImageUrl: boolean;
  existingImageUrl: string;
}

export interface ExcelImportPreview {
  fileName: string;
  sheetName: string;
  rows: ExcelImportRowResult[];
  newCount: number;
  updateCount: number;
  skippedCount: number;
  categoriesToAutoCreate: Category[];
  convertedDriveLinksCount: number;
}

export interface QuickAddSavingsSummary {
  savingsIqd: number;
  discountPct: number;
  isOverOrEqualMarket: boolean;
}

export interface WeeklyBackupDueStatus {
  isDue: boolean;
  neverBackedUp: boolean;
  daysSince: number | null;
}

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const SAFE_FIRESTORE_ID_RE = /^[a-zA-Z0-9_-]{1,80}$/;

/**
 * Prevents Excel/CSV formula injection in user-entered fields (e.g. customer names).
 */
export function sanitizeSpreadsheetCell(value: unknown): string {
  const str = value == null ? '' : String(value);
  if (!str) return '';
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

/**
 * Converts Google Drive sharing links into direct fast image URLs (`lh3.googleusercontent.com/d/FILE_ID=w500`).
 * Leaves standard `https://`, `http://`, `data:image/...`, and local `/...` paths untouched.
 */
export function convertGoogleDriveImageUrl(rawUrl: string): {
  url: string;
  wasConverted: boolean;
} {
  const trimmed = String(rawUrl ?? '').trim();
  if (!trimmed) {
    return { url: '', wasConverted: false };
  }

  // Pattern 1: https://drive.google.com/file/d/<FILE_ID>/view?...
  const fileMatch = trimmed.match(
    /^https?:\/\/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]{10,})(?:[/?#]|$)/i
  );
  if (fileMatch?.[1]) {
    return {
      url: `https://lh3.googleusercontent.com/d/${fileMatch[1]}=w500`,
      wasConverted: true,
    };
  }

  // Pattern 2: https://drive.google.com/open?id=<FILE_ID> or /uc?id=<FILE_ID> or /uc?export=view&id=<FILE_ID> or /thumbnail?id=<FILE_ID>
  if (/^https?:\/\/drive\.google\.com\/(open|uc|thumbnail)\b/i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      const fileId = parsed.searchParams.get('id')?.trim();
      if (fileId && /^[a-zA-Z0-9_-]{10,}$/.test(fileId)) {
        return {
          url: `https://lh3.googleusercontent.com/d/${fileId}=w500`,
          wasConverted: true,
        };
      }
    } catch {
      // Fall through to raw URL if malformed
    }
  }

  return { url: trimmed, wasConverted: false };
}

/**
 * Convenience string-returning wrapper for normalizing product photo links (including Google Drive links).
 */
export function normalizeExcelImageUrl(rawUrl: string): string {
  return convertGoogleDriveImageUrl(rawUrl).url;
}

/**
 * Computes customer savings preview for Quick Add and Excel backup sheets.
 */
export function computeQuickAddSavings(
  ourPrice: number,
  marketPrice: number
): QuickAddSavingsSummary {
  const cleanOur = Number.isFinite(ourPrice) ? Math.max(0, Math.round(ourPrice)) : 0;
  const cleanMarket = Number.isFinite(marketPrice)
    ? Math.max(0, Math.round(marketPrice))
    : 0;

  if (cleanMarket <= 0) {
    return {
      savingsIqd: 0,
      discountPct: 0,
      isOverOrEqualMarket: false,
    };
  }

  const diff = cleanMarket - cleanOur;
  if (diff <= 0) {
    return {
      savingsIqd: 0,
      discountPct: 0,
      isOverOrEqualMarket: cleanOur > 0,
    };
  }

  const discountPct = Math.round((diff / cleanMarket) * 100);
  return {
    savingsIqd: diff,
    discountPct,
    isOverOrEqualMarket: false,
  };
}

/**
 * Evaluates whether the 7-day weekly Excel backup reminder should be shown.
 */
export function evaluateWeeklyBackupStatus(
  lastBackupMs: number | null | undefined,
  nowMs = Date.now()
): WeeklyBackupDueStatus {
  if (!lastBackupMs || !Number.isFinite(lastBackupMs) || lastBackupMs <= 0) {
    return { isDue: true, neverBackedUp: true, daysSince: null };
  }
  const elapsed = Math.max(0, nowMs - lastBackupMs);
  const daysSince = Math.floor(elapsed / (24 * 60 * 60 * 1000));
  return {
    isDue: elapsed >= SEVEN_DAYS_MS,
    neverBackedUp: false,
    daysSince,
  };
}

function parseExcelBoolean(raw: unknown, defaultValue: boolean): boolean {
  if (typeof raw === 'boolean') return raw;
  if (typeof raw === 'number') return raw !== 0;
  const s = String(raw ?? '')
    .trim()
    .toLowerCase();
  if (!s) return defaultValue;
  if (s === 'true' || s === '1' || s === 'yes' || s === 'y' || s === 'بەڵێ' || s === 'نعم') {
    return true;
  }
  if (s === 'false' || s === '0' || s === 'no' || s === 'n' || s === 'نەخێر' || s === 'لا') {
    return false;
  }
  return defaultValue;
}

export function parseExcelPrice(raw: unknown): number {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? Math.round(raw) : NaN;
  }
  const normalized = normalizeDigits(String(raw ?? ''))
    .replace(/[,،٬\s]/g, '')
    .replace(/iqd|د\.ع|د\.ع\.|دینار/gi, '')
    .trim();
  if (!normalized) return NaN;
  const match = normalized.match(/^-?\d+(\.\d+)?$/);
  if (!match) return NaN;
  const n = Number(normalized);
  return Number.isFinite(n) ? Math.round(n) : NaN;
}

function normalizeHeaderKey(header: string): string {
  return header
    .trim()
    .toLowerCase()
    .replace(/[\s_\-().]+/g, '');
}

function parseExcelDepartmentId(raw: unknown): DepartmentId | null {
  const cleaned = String(raw ?? '')
    .trim()
    .toLowerCase();
  if (!cleaned) return null;
  const compact = cleaned.replace(/[\s_&/-]+/g, '');
  if (
    compact === 'foodrestaurants' ||
    compact === 'food' ||
    compact === 'restaurant' ||
    compact === 'restaurants' ||
    cleaned.includes('چێشتخانە') ||
    cleaned.includes('خواردن') ||
    cleaned.includes('مطعم') ||
    cleaned.includes('مطاعم')
  ) {
    return 'food-restaurants';
  }
  if (
    compact === 'clothes' ||
    compact === 'clothing' ||
    compact === 'fashion' ||
    cleaned.includes('جلوبەرگ') ||
    cleaned.includes('ملابس')
  ) {
    return 'clothes';
  }
  if (
    compact === 'cosmetics' ||
    compact === 'beauty' ||
    cleaned.includes('جوانکاری') ||
    cleaned.includes('تجميل')
  ) {
    return 'cosmetics';
  }
  if (
    compact === 'home' ||
    compact === 'household' ||
    compact === 'homeware' ||
    cleaned.includes('کەلوپەلی ماڵ') ||
    cleaned.includes('المنزل')
  ) {
    return 'home';
  }
  if (
    compact === 'electronics' ||
    compact === 'tech' ||
    cleaned.includes('ئەلیکترۆنی') ||
    cleaned.includes('إلكترونيات') ||
    cleaned.includes('الكترونيات')
  ) {
    return 'electronics';
  }
  if (
    compact === 'grocery' ||
    compact === 'supermarket' ||
    cleaned.includes('سوپەرمارکێت') ||
    cleaned.includes('سوبرماركت')
  ) {
    return 'grocery';
  }
  return null;
}

const HEADER_ALIASES: Record<string, string> = {
  id: 'id',
  productid: 'id',
  sku: 'id',
  departmentid: 'departmentId',
  department: 'departmentId',
  mainsection: 'departmentId',
  sectionid: 'departmentId',
  categoryid: 'categoryId',
  category: 'categoryId',
  subcategory: 'subcategory',
  subcategoryid: 'subcategory',
  nameku: 'nameKu',
  kurdishname: 'nameKu',
  namear: 'nameAr',
  arabicname: 'nameAr',
  nameen: 'nameEn',
  englishname: 'nameEn',
  size: 'size',
  unit: 'size',
  unitsize: 'size',
  ourprice: 'ourPrice',
  price: 'ourPrice',
  marketprice: 'marketPrice',
  instock: 'inStock',
  showindeals: 'showInDeals',
  deals: 'showInDeals',
  showinpopular: 'showInPopular',
  popular: 'showInPopular',
  isnew: 'isNew',
  new: 'isNew',
  isactive: 'isActive',
  active: 'isActive',
  imageurl: 'imageUrl',
  image: 'imageUrl',
  photo: 'imageUrl',
  photourl: 'imageUrl',
  marketpricenote: 'marketPriceNote',
  note: 'marketPriceNote',
};

const CATEGORY_REF_HEADER_ALIASES: Record<string, string> = {
  categoryid: 'id',
  id: 'id',
  slug: 'id',
  departmentid: 'departmentId',
  department: 'departmentId',
  nameku: 'nameKu',
  kurdishname: 'nameKu',
  namear: 'nameAr',
  arabicname: 'nameAr',
  nameen: 'nameEn',
  englishname: 'nameEn',
  sortorder: 'sortOrder',
  order: 'sortOrder',
  isactive: 'isActive',
  active: 'isActive',
  subcategories: 'subcategories',
  imageurl: 'imageUrl',
  icon: 'icon',
};

function sanitizeGeneratedId(
  seedName: string,
  rowNumber: number,
  usedIds: Set<string>
): string {
  const slug = seedName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  let candidate = slug ? `p-${slug}-${rowNumber}` : `p-item-${rowNumber}`;
  let suffix = 1;
  while (usedIds.has(candidate)) {
    candidate = `${slug ? `p-${slug}` : 'p-item'}-${rowNumber}-${suffix}`;
    suffix += 1;
  }
  usedIds.add(candidate);
  return candidate.slice(0, 80);
}

function sanitizeCategorySlug(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

function stableShortHash(input: string): string {
  let hash = 5381;
  for (let i = 0; i < input.length; i += 1) {
    hash = ((hash << 5) + hash + input.charCodeAt(i)) >>> 0;
  }
  return hash.toString(36).slice(0, 8);
}

function formatHumanLabelFromSlug(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return 'General';
  if (/[^a-zA-Z0-9_\-\s]/.test(trimmed)) {
    return trimmed.slice(0, 80);
  }
  return trimmed
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\b[a-z]/g, (ch) => ch.toUpperCase())
    .slice(0, 80);
}

/**
 * Parses an optional `Categories_Reference` sheet from the workbook so missing categories
 * can be auto-created with their exact trilingual names and sort order.
 */
function parseCategoriesReferenceSheet(
  workbook: XLSX.WorkBook,
  baseSortOrder: number
): Category[] {
  const sheetNames = workbook.SheetNames ?? [];
  const refSheetName = sheetNames.find((name) => {
    const k = name.trim().toLowerCase().replace(/[\s-]+/g, '_');
    return k === 'categories_reference' || k === 'categories' || k === 'category_reference';
  });
  if (!refSheetName) return [];

  const sheet = workbook.Sheets[refSheetName];
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
    blankrows: false,
  });
  if (matrix.length < 2) return [];

  let headerRowIdx = 0;
  let colMap = new Map<string, number>();
  for (let r = 0; r < Math.min(matrix.length, 5); r++) {
    const row = matrix[r];
    if (!Array.isArray(row)) continue;
    const map = new Map<string, number>();
    row.forEach((cell, idx) => {
      const canonical = CATEGORY_REF_HEADER_ALIASES[normalizeHeaderKey(String(cell ?? ''))];
      if (canonical && !map.has(canonical)) {
        map.set(canonical, idx);
      }
    });
    if (map.has('id') && map.size >= 2) {
      headerRowIdx = r;
      colMap = map;
      break;
    }
  }
  if (!colMap.has('id')) return [];

  const getVal = (row: unknown[], key: string): unknown => {
    const idx = colMap.get(key);
    return idx === undefined ? '' : (row[idx] ?? '');
  };

  const parsed: Category[] = [];
  for (let i = headerRowIdx + 1; i < matrix.length; i++) {
    const row = Array.isArray(matrix[i]) ? matrix[i] : [];
    const rawId = String(getVal(row, 'id') ?? '').trim();
    if (!rawId) continue;

    const cleanId = sanitizeCategorySlug(rawId);
    if (!cleanId) continue;

    const nameEn = String(getVal(row, 'nameEn') ?? '').trim();
    const nameKu = String(getVal(row, 'nameKu') ?? '').trim();
    const nameAr = String(getVal(row, 'nameAr') ?? '').trim();
    const fallbackLabel = formatHumanLabelFromSlug(nameEn || nameKu || nameAr || rawId);

    const rawSort = Number(getVal(row, 'sortOrder'));
    const sortOrder =
      Number.isFinite(rawSort) && rawSort >= 0
        ? Math.min(1000, Math.round(rawSort))
        : Math.min(1000, baseSortOrder + parsed.length + 1);
    const isActive = parseExcelBoolean(getVal(row, 'isActive'), true);

    const rawSubs = String(getVal(row, 'subcategories') ?? '').trim();
    const subcategories: Subcategory[] = rawSubs
      ? rawSubs
          .split(/[,،;|]+/)
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 20)
          .map((subRaw) => {
            const subId = sanitizeCategorySlug(subRaw) || `sub-${stableShortHash(subRaw)}`;
            const subLabel = formatHumanLabelFromSlug(subRaw);
            return {
              id: subId,
              nameKu: subLabel,
              nameAr: subLabel,
              nameEn: subLabel,
            };
          })
      : [];

    const stub = {
      id: cleanId,
      nameKu: (nameKu || fallbackLabel).slice(0, 80),
      nameAr: (nameAr || nameKu || fallbackLabel).slice(0, 80),
      nameEn: (nameEn || fallbackLabel).slice(0, 80),
    };
    const explicitImg = convertGoogleDriveImageUrl(String(getVal(row, 'imageUrl') ?? '')).url;
    const defaultPhoto = resolveDefaultPhotoForCategory(stub);
    const icon = String(getVal(row, 'icon') ?? '').trim() || explicitImg || defaultPhoto;
    const refDepartmentId = parseExcelDepartmentId(getVal(row, 'departmentId')) ?? 'grocery';

    parsed.push({
      ...stub,
      icon: icon.slice(0, 90000),
      imageUrl: (explicitImg || defaultPhoto).slice(0, 90000),
      subcategories,
      sortOrder,
      isActive,
      departmentId: refDepartmentId,
    });
  }

  return parsed;
}

/**
 * Returns true if a spreadsheet row is a summary/totals/averages footer row
 * that should be silently ignored during product import.
 */
function isSummaryOrTotalsRow(
  rawId: string,
  rawCategory: string,
  rawNameKu: string,
  rawNameAr: string,
  rawNameEn: string
): boolean {
  const candidates = [rawId, rawCategory, rawNameKu, rawNameAr, rawNameEn]
    .map((v) => v.trim())
    .filter(Boolean);
  if (candidates.length === 0) return true;

  const summaryPattern =
    /^(total(\s*[/&]\s*avg(erage)?)?|totals?|grand\s*total|subtotal|summary|avg|average|کۆی\s*گشتی|کۆی|تێکڕا|المجموع|الإجمالي|الملخص)(\b|$)/i;

  if (
    summaryPattern.test(rawId.trim()) ||
    summaryPattern.test(rawNameKu.trim()) ||
    summaryPattern.test(rawNameAr.trim()) ||
    summaryPattern.test(rawNameEn.trim())
  ) {
    return true;
  }

  const upperId = rawId.trim().toUpperCase();
  if (
    upperId.includes('TOTAL / AVG') ||
    upperId.includes('TOTAL/AVG') ||
    upperId === 'TOTAL' ||
    upperId === 'SUMMARY'
  ) {
    return true;
  }

  // Footer row where ID and all names are empty (only numeric totals in price columns)
  if (!rawId && !rawNameKu && !rawNameAr && !rawNameEn) {
    return true;
  }

  return false;
}

interface SmartCategoryResolver {
  resolve: (
    rawCategory: string,
    explicitDept?: DepartmentId | null
  ) => { categoryId: string; departmentId: DepartmentId };
  getAutoCreatedCategories: () => Category[];
}

function createSmartCategoryResolver(
  existingCategories: Category[],
  referenceSheetCategories: Category[]
): SmartCategoryResolver {
  const byLowerId = new Map<string, Category>();
  const bySlug = new Map<string, Category>();
  const byNameKey = new Map<string, Category>();
  const knownIds = new Set<string>();

  const registerCategory = (cat: Category) => {
    knownIds.add(cat.id);
    byLowerId.set(cat.id.toLowerCase(), cat);

    const idSlug = normalizeCategorySlugKey(cat.id);
    if (idSlug && !bySlug.has(idSlug)) {
      bySlug.set(idSlug, cat);
    }
    const standardAlias = mapSlugToStandardCategoryId(cat.id);
    if (standardAlias && !bySlug.has(normalizeCategorySlugKey(standardAlias))) {
      bySlug.set(normalizeCategorySlugKey(standardAlias), cat);
    }

    for (const label of [cat.nameEn, cat.nameKu, cat.nameAr]) {
      const key = normalizeCategorySlugKey(label);
      if (key && !byNameKey.has(key)) {
        byNameKey.set(key, cat);
      }
      const normText = normalizeSearchText(label);
      if (normText && !byNameKey.has(normText)) {
        byNameKey.set(normText, cat);
      }
    }
  };

  existingCategories.forEach(registerCategory);

  const autoCreateMap = new Map<string, Category>();
  let nextSortOrder =
    existingCategories.reduce((max, c) => Math.max(max, Number(c.sortOrder) || 0), 0) + 1;

  const queueAutoCreate = (cat: Category): string => {
    if (!knownIds.has(cat.id) && !autoCreateMap.has(cat.id)) {
      const withSort: Category = {
        ...cat,
        sortOrder: Math.min(1000, Math.max(1, cat.sortOrder || nextSortOrder++)),
        isActive: cat.isActive !== false,
      };
      autoCreateMap.set(withSort.id, withSort);
      registerCategory(withSort);
      return withSort.id;
    }
    return cat.id;
  };

  // Lookup helper inside a candidate pool (Categories_Reference or DEFAULT_15_CATEGORIES)
  const findInCandidatePool = (
    raw: string,
    slugKey: string,
    standardId: string | null,
    pool: Category[]
  ): Category | null => {
    const lower = raw.toLowerCase();
    const normText = normalizeSearchText(raw);

    // 1. Exact ID match
    const byId = pool.find((c) => c.id.toLowerCase() === lower);
    if (byId) return byId;

    // 2. Normalized slug or standard alias match
    const bySlugMatch = pool.find((c) => {
      const cSlug = normalizeCategorySlugKey(c.id);
      if (cSlug === slugKey) return true;
      if (standardId && (c.id === standardId || cSlug === normalizeCategorySlugKey(standardId))) {
        return true;
      }
      return false;
    });
    if (bySlugMatch) return bySlugMatch;

    // 3. Trilingual name match
    const byName = pool.find((c) =>
      [c.nameEn, c.nameKu, c.nameAr].some((name) => {
        if (!name) return false;
        return (
          normalizeCategorySlugKey(name) === slugKey ||
          normalizeSearchText(name) === normText
        );
      })
    );
    return byName ?? null;
  };

  const resolve = (
    rawCategory: string,
    explicitDept?: DepartmentId | null
  ): { categoryId: string; departmentId: DepartmentId } => {
    const trimmed = rawCategory.trim();

    // Blank category cell -> default to first active category in explicitDept, or standard 'groceries'
    if (!trimmed) {
      if (explicitDept && explicitDept !== 'grocery') {
        const deptCat = existingCategories.find(
          (c) => resolveDepartmentId(c.departmentId) === explicitDept
        );
        return {
          categoryId: deptCat?.id ?? `${explicitDept}-general`,
          departmentId: explicitDept,
        };
      }
      if (existingCategories.length > 0) {
        return {
          categoryId: existingCategories[0].id,
          departmentId: resolveDepartmentId(existingCategories[0].departmentId),
        };
      }
      const groceriesDefault =
        DEFAULT_15_CATEGORIES.find((c) => c.id === 'groceries') ?? DEFAULT_15_CATEGORIES[0];
      return {
        categoryId: queueAutoCreate({ ...groceriesDefault, departmentId: 'grocery' }),
        departmentId: 'grocery',
      };
    }

    const lower = trimmed.toLowerCase();
    const slugKey = normalizeCategorySlugKey(trimmed);
    const normText = normalizeSearchText(trimmed);
    const standardId = mapSlugToStandardCategoryId(trimmed);

    // STEP 1: Exact match on existing category ID (case-insensitive, trimmed)
    const exactMatch = byLowerId.get(lower);
    if (exactMatch) {
      return {
        categoryId: exactMatch.id,
        departmentId: explicitDept ?? resolveDepartmentId(exactMatch.departmentId),
      };
    }

    // STEP 2: Normalized slug match (treat '-', '_', '&', spaces as equivalent + standard aliases)
    const slugMatch =
      bySlug.get(slugKey) ??
      (standardId
        ? byLowerId.get(standardId.toLowerCase()) ??
          bySlug.get(normalizeCategorySlugKey(standardId))
        : undefined);
    if (slugMatch) {
      return {
        categoryId: slugMatch.id,
        departmentId: explicitDept ?? resolveDepartmentId(slugMatch.departmentId),
      };
    }

    // STEP 3: Match against existing category nameEn, nameKu, or nameAr
    const nameMatch = byNameKey.get(slugKey) ?? byNameKey.get(normText);
    if (nameMatch) {
      return {
        categoryId: nameMatch.id,
        departmentId: explicitDept ?? resolveDepartmentId(nameMatch.departmentId),
      };
    }

    // STEP 4A: Auto-create from workbook's Categories_Reference sheet (if present)
    const fromRefSheet = findInCandidatePool(
      trimmed,
      slugKey,
      standardId,
      referenceSheetCategories
    );
    if (fromRefSheet) {
      // If a standard 15 category matches its ID/slug, enrich missing fields nicely
      const defaultMatch = findInCandidatePool(
        fromRefSheet.id,
        normalizeCategorySlugKey(fromRefSheet.id),
        mapSlugToStandardCategoryId(fromRefSheet.id),
        DEFAULT_15_CATEGORIES
      );
      const mergedDept = explicitDept ?? resolveDepartmentId(fromRefSheet.departmentId);
      const merged: Category = defaultMatch
        ? {
            ...defaultMatch,
            id: fromRefSheet.id,
            nameKu: fromRefSheet.nameKu || defaultMatch.nameKu,
            nameAr: fromRefSheet.nameAr || defaultMatch.nameAr,
            nameEn: fromRefSheet.nameEn || defaultMatch.nameEn,
            subcategories:
              fromRefSheet.subcategories.length > 0
                ? fromRefSheet.subcategories
                : defaultMatch.subcategories,
            sortOrder: fromRefSheet.sortOrder || defaultMatch.sortOrder,
            departmentId: mergedDept,
          }
        : { ...fromRefSheet, departmentId: mergedDept };
      return {
        categoryId: queueAutoCreate(merged),
        departmentId: mergedDept,
      };
    }

    // STEP 4B: Auto-create from our 15 standard supermarket categories (when grocery or unspecified)
    if (!explicitDept || explicitDept === 'grocery') {
      const fromDefaults = findInCandidatePool(
        trimmed,
        slugKey,
        standardId,
        DEFAULT_15_CATEGORIES
      );
      if (fromDefaults) {
        return {
          categoryId: queueAutoCreate({ ...fromDefaults, departmentId: 'grocery' }),
          departmentId: 'grocery',
        };
      }
    }

    // STEP 5: Auto-create a clean custom category so import NEVER blocks with "Unknown categoryId"
    const cleanId =
      sanitizeCategorySlug(trimmed) || `cat-${stableShortHash(trimmed)}`;
    const safeId = cleanId.slice(0, 64);
    const label = formatHumanLabelFromSlug(trimmed);
    const photo = resolveDefaultPhotoForCategory({
      id: safeId,
      nameEn: label,
      nameKu: label,
      nameAr: label,
    });
    const finalDept = explicitDept ?? 'grocery';
    const customCategory: Category = {
      id: safeId,
      nameKu: label,
      nameAr: label,
      nameEn: label,
      icon: photo,
      imageUrl: photo,
      subcategories: [],
      sortOrder: Math.min(1000, nextSortOrder++),
      isActive: true,
      departmentId: finalDept,
    };
    return {
      categoryId: queueAutoCreate(customCategory),
      departmentId: finalDept,
    };
  };

  return {
    resolve,
    getAutoCreatedCategories: () => Array.from(autoCreateMap.values()),
  };
}

/**
 * Parses an `.xlsx`, `.xls`, or `.csv` workbook buffer/string into a validated
 * import preview compatible with the 100-item Erbil supermarket workbook.
 * Smartly matches or auto-creates categories so rows never fail with "Unknown categoryId",
 * silently ignores blank & TOTAL/AVG summary rows, and auto-converts Google Drive photo links.
 */
export function parseExcelOrCsvProducts(
  input: ArrayBuffer | Uint8Array | string,
  fileName: string,
  categories: Category[],
  existingProducts: Product[]
): ExcelImportPreview {
  const workbook =
    typeof input === 'string'
      ? XLSX.read(input, { type: 'string', raw: false })
      : XLSX.read(input, { type: 'array', raw: false });

  const sheetNames = workbook.SheetNames ?? [];
  if (sheetNames.length === 0) {
    return {
      fileName,
      sheetName: '',
      rows: [],
      newCount: 0,
      updateCount: 0,
      skippedCount: 0,
      categoriesToAutoCreate: [],
      convertedDriveLinksCount: 0,
    };
  }

  // Prefer "Products_Import" sheet (case-insensitive) if present, otherwise first sheet
  const preferredSheetName =
    sheetNames.find((name) => name.trim().toLowerCase() === 'products_import') ??
    sheetNames[0];

  const sheet = workbook.Sheets[preferredSheetName];
  const rawMatrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
    blankrows: false,
  });

  if (rawMatrix.length < 2) {
    return {
      fileName,
      sheetName: preferredSheetName,
      rows: [],
      newCount: 0,
      updateCount: 0,
      skippedCount: 0,
      categoriesToAutoCreate: [],
      convertedDriveLinksCount: 0,
    };
  }

  // Locate header row (first row containing at least 2 recognized columns like id / nameKu / ourPrice)
  let headerRowIdx = 0;
  let colIndexMap = new Map<string, number>();
  for (let r = 0; r < Math.min(rawMatrix.length, 5); r++) {
    const candidate = rawMatrix[r];
    if (!Array.isArray(candidate)) continue;
    const map = new Map<string, number>();
    candidate.forEach((cell, idx) => {
      const canonical = HEADER_ALIASES[normalizeHeaderKey(String(cell ?? ''))];
      if (canonical && !map.has(canonical)) {
        map.set(canonical, idx);
      }
    });
    if (map.size >= 2) {
      headerRowIdx = r;
      colIndexMap = map;
      break;
    }
  }

  const baseSortOrder = categories.reduce(
    (max, cat) => Math.max(max, Number(cat.sortOrder) || 0),
    0
  );
  const referenceSheetCategories = parseCategoriesReferenceSheet(
    workbook,
    baseSortOrder
  );
  const categoryResolver = createSmartCategoryResolver(
    categories,
    referenceSheetCategories
  );

  const existingById = new Map(existingProducts.map((p) => [p.id, p]));
  const usedIds = new Set(existingProducts.map((p) => p.id));

  const rows: ExcelImportRowResult[] = [];
  let newCount = 0;
  let updateCount = 0;
  let skippedCount = 0;
  let convertedDriveLinksCount = 0;

  const getCell = (arr: unknown[], key: string): unknown => {
    const idx = colIndexMap.get(key);
    if (idx === undefined) return '';
    return arr[idx] ?? '';
  };

  for (let i = headerRowIdx + 1; i < rawMatrix.length; i++) {
    const rowArr = Array.isArray(rawMatrix[i]) ? rawMatrix[i] : [];
    const excelRowNumber = i + 1;

    // Silently ignore completely blank rows
    const allCellsEmpty = rowArr.every((v) => String(v ?? '').trim() === '');
    if (allCellsEmpty) {
      continue;
    }

    const rawId = String(getCell(rowArr, 'id') ?? '').trim();
    const rawDepartment = String(getCell(rowArr, 'departmentId') ?? '').trim();
    const rawCategory = String(getCell(rowArr, 'categoryId') ?? '').trim();
    const rawSubcategory = String(getCell(rowArr, 'subcategory') ?? '').trim();
    const rawNameKu = String(getCell(rowArr, 'nameKu') ?? '').trim();
    const rawNameAr = String(getCell(rowArr, 'nameAr') ?? '').trim();
    const rawNameEn = String(getCell(rowArr, 'nameEn') ?? '').trim();
    const rawSize = String(getCell(rowArr, 'size') ?? '').trim();
    const rawOurPrice = getCell(rowArr, 'ourPrice');
    const rawMarketPrice = getCell(rowArr, 'marketPrice');
    const rawImageCell = String(getCell(rowArr, 'imageUrl') ?? '').trim();
    const rawNote = String(getCell(rowArr, 'marketPriceNote') ?? '').trim();

    // Silently ignore summary / totals / average rows (e.g. "TOTAL / AVG", "TOTAL", "کۆی گشتی")
    if (
      isSummaryOrTotalsRow(rawId, rawCategory, rawNameKu, rawNameAr, rawNameEn)
    ) {
      continue;
    }

    const { url: resolvedImageUrl, wasConverted } =
      convertGoogleDriveImageUrl(rawImageCell);

    // Must have at least one product name (Kurdish, English, or Arabic)
    if (!rawNameKu && !rawNameEn && !rawNameAr) {
      skippedCount += 1;
      rows.push({
        rowNumber: excelRowNumber,
        rawId,
        rawNameKu,
        rawNameEn,
        status: 'skipped',
        reason: 'Missing product name (nameKu and nameEn are both blank)',
        product: null,
        hadBlankImageUrl: !resolvedImageUrl,
        existingImageUrl: '',
      });
      continue;
    }

    const ourPrice = parseExcelPrice(rawOurPrice);
    if (!Number.isFinite(ourPrice) || ourPrice <= 0) {
      skippedCount += 1;
      rows.push({
        rowNumber: excelRowNumber,
        rawId,
        rawNameKu,
        rawNameEn,
        status: 'skipped',
        reason: `Invalid ourPrice (${String(rawOurPrice ?? '').trim() || 'empty'})`,
        product: null,
        hadBlankImageUrl: !resolvedImageUrl,
        existingImageUrl: '',
      });
      continue;
    }

    const parsedMarketPrice = parseExcelPrice(rawMarketPrice);
    const marketPrice =
      Number.isFinite(parsedMarketPrice) && parsedMarketPrice >= 0
        ? parsedMarketPrice
        : 0;

    // Resolve ID (validate provided ID or generate safe Firestore ID if empty)
    let resolvedId = rawId;
    if (!resolvedId) {
      resolvedId = sanitizeGeneratedId(
        rawNameEn || rawNameKu || rawNameAr,
        excelRowNumber,
        usedIds
      );
    } else if (!SAFE_FIRESTORE_ID_RE.test(resolvedId)) {
      skippedCount += 1;
      rows.push({
        rowNumber: excelRowNumber,
        rawId,
        rawNameKu,
        rawNameEn,
        status: 'skipped',
        reason: 'Invalid product ID (only letters, numbers, _ and - allowed)',
        product: null,
        hadBlankImageUrl: !resolvedImageUrl,
        existingImageUrl: '',
      });
      continue;
    } else {
      usedIds.add(resolvedId);
    }

    // Smart 5-step category matching & auto-creation (never rejects for Unknown categoryId)
    const explicitDept = parseExcelDepartmentId(rawDepartment);
    const { categoryId: resolvedCategoryId, departmentId: resolvedDepartmentId } =
      categoryResolver.resolve(rawCategory, explicitDept);

    if (wasConverted) {
      convertedDriveLinksCount += 1;
    }

    const nameKu = (rawNameKu || rawNameEn || rawNameAr).slice(0, 120);
    const nameEn = (rawNameEn || rawNameKu || rawNameAr).slice(0, 120);
    const nameAr = (rawNameAr || nameKu || nameEn).slice(0, 120);
    const size = (rawSize || '1 pc').slice(0, 40);
    const subcategoryId = sanitizeCategorySlug(rawSubcategory) || 'general';

    const inStock = parseExcelBoolean(getCell(rowArr, 'inStock'), true);
    const showInDeals = parseExcelBoolean(getCell(rowArr, 'showInDeals'), false);
    const showInPopular = parseExcelBoolean(getCell(rowArr, 'showInPopular'), false);
    const isNew = parseExcelBoolean(getCell(rowArr, 'isNew'), false);
    const isActive = parseExcelBoolean(getCell(rowArr, 'isActive'), true);

    const existing = existingById.get(resolvedId) ?? null;
    const status: 'new' | 'update' = existing ? 'update' : 'new';
    if (status === 'new') newCount += 1;
    else updateCount += 1;

    const section = showInDeals
      ? 'deals'
      : isNew
        ? 'new'
        : showInPopular
          ? 'popular'
          : 'recommended';

    const product: Product = {
      id: resolvedId,
      departmentId: resolvedDepartmentId,
      categoryId: resolvedCategoryId,
      subcategoryId,
      nameKu,
      nameAr,
      nameEn,
      size,
      ourPrice,
      marketPrice,
      marketPriceNote: rawNote.slice(0, 200),
      marketPriceUpdatedAt: new Date().toISOString().slice(0, 10),
      imageUrl: resolvedImageUrl.slice(0, 90000),
      section,
      inStock,
      showInDeals,
      showInPopular,
      isNew,
      isActive,
    };

    rows.push({
      rowNumber: excelRowNumber,
      rawId: resolvedId,
      rawNameKu: nameKu,
      rawNameEn: nameEn,
      status,
      product,
      hadBlankImageUrl: resolvedImageUrl.length === 0,
      existingImageUrl: existing?.imageUrl ?? '',
    });
  }

  return {
    fileName,
    sheetName: preferredSheetName,
    rows,
    newCount,
    updateCount,
    skippedCount,
    categoriesToAutoCreate: categoryResolver.getAutoCreatedCategories(),
    convertedDriveLinksCount,
  };
}

/**
 * Prepares the final list of products to commit to Firestore, honoring the
 * "Keep existing product photos when imageUrl is blank in Excel" option.
 */
export function buildExcelCommitPayload(
  preview: ExcelImportPreview,
  keepExistingPhotos: boolean
): Array<{ product: Product; isNew: boolean }> {
  const result: Array<{ product: Product; isNew: boolean }> = [];
  for (const row of preview.rows) {
    if (row.status === 'skipped' || !row.product) continue;
    const shouldKeepPhoto =
      keepExistingPhotos &&
      row.status === 'update' &&
      row.hadBlankImageUrl &&
      Boolean(row.existingImageUrl);

    result.push({
      product: shouldKeepPhoto
        ? { ...row.product, imageUrl: row.existingImageUrl }
        : row.product,
      isNew: row.status === 'new',
    });
  }
  return result;
}

function buildCategoriesReferenceRows(categories: Category[]): Array<Record<string, unknown>> {
  return [...categories]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((cat) => ({
      categoryId: cat.id,
      departmentId: resolveDepartmentId(cat.departmentId),
      nameKu: cat.nameKu,
      nameAr: cat.nameAr,
      nameEn: cat.nameEn,
      sortOrder: cat.sortOrder,
      isActive: cat.isActive,
      subcategories: cat.subcategories.map((s) => s.id).join(', '),
    }));
}

/**
 * Builds a clean downloadable `.xlsx` template workbook with `Products_Import`
 * and `Categories_Reference` sheets.
 */
export function buildProductsExcelTemplateWorkbook(categories: Category[]): Uint8Array {
  const firstCatId = categories[0]?.id ?? 'produce';
  const secondCatId = categories[1]?.id ?? firstCatId;

  const sampleRows = [
    {
      id: 'p-tomato-erbil-1kg',
      departmentId: 'grocery',
      categoryId: firstCatId,
      subcategory: 'vegetables',
      nameKu: 'تەماتەی هەولێری تازە',
      nameAr: 'طماطم أربيل طازجة',
      nameEn: 'Fresh Erbil Tomatoes',
      size: '1 kg',
      ourPrice: 1250,
      marketPrice: 1750,
      inStock: true,
      showInDeals: true,
      showInPopular: true,
      isNew: false,
      isActive: true,
      imageUrl: '',
      marketPriceNote: 'Erbil Central Market',
    },
    {
      id: 'p-milk-fresh-1l',
      departmentId: 'grocery',
      categoryId: secondCatId,
      subcategory: 'milk',
      nameKu: 'شیری تازە ١ لیتر',
      nameAr: 'حليب طازج 1 لتر',
      nameEn: 'Fresh Whole Milk',
      size: '1 L',
      ourPrice: 1750,
      marketPrice: 2250,
      inStock: true,
      showInDeals: false,
      showInPopular: true,
      isNew: true,
      isActive: true,
      imageUrl: '',
      marketPriceNote: 'Supermarket avg',
    },
  ];

  const wb = XLSX.utils.book_new();
  const wsProducts = XLSX.utils.json_to_sheet(sampleRows, {
    header: [...EXCEL_IMPORT_HEADERS],
  });
  wsProducts['!cols'] = [
    { wch: 22 },
    { wch: 16 },
    { wch: 16 },
    { wch: 24 },
    { wch: 24 },
    { wch: 24 },
    { wch: 10 },
    { wch: 11 },
    { wch: 12 },
    { wch: 9 },
    { wch: 12 },
    { wch: 13 },
    { wch: 8 },
    { wch: 9 },
    { wch: 28 },
    { wch: 22 },
  ];
  XLSX.utils.book_append_sheet(wb, wsProducts, 'Products_Import');

  const catRows = buildCategoriesReferenceRows(categories);
  const wsCats = XLSX.utils.json_to_sheet(catRows);
  wsCats['!cols'] = [
    { wch: 18 },
    { wch: 22 },
    { wch: 22 },
    { wch: 22 },
    { wch: 10 },
    { wch: 10 },
    { wch: 30 },
  ];
  XLSX.utils.book_append_sheet(wb, wsCats, 'Categories_Reference');

  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  return new Uint8Array(out);
}

export interface WeeklyBackupWorkbookResult {
  filename: string;
  bytes: Uint8Array;
  productsCount: number;
  weeklyOrdersCount: number;
  categoriesCount: number;
}

/**
 * Generates the owner's 3-sheet weekly Excel backup workbook:
 * 1) `Products_Import` (exact re-importable headers + savingsIQD & discountPct)
 * 2) `Weekly_Orders_Summary` (last 7 days of orders, formula-injection sanitized)
 * 3) `Categories_Reference` (all current categories & IDs)
 */
export function buildWeeklyBackupWorkbook(
  products: Product[],
  orders: OrderRecord[],
  categories: Category[],
  nowMs = Date.now()
): WeeklyBackupWorkbookResult {
  const dateStr = new Date(nowMs).toISOString().slice(0, 10);
  const filename = `SnapMarket_Backup_${dateStr}.xlsx`;
  const cutoffMs = nowMs - SEVEN_DAYS_MS;

  const productRows = [...products]
    .sort((a, b) => a.categoryId.localeCompare(b.categoryId) || a.id.localeCompare(b.id))
    .map((p) => {
      const savings = computeQuickAddSavings(p.ourPrice, p.marketPrice);
      return {
        id: p.id,
        departmentId: resolveDepartmentId(p.departmentId),
        categoryId: p.categoryId,
        subcategory: p.subcategoryId || 'general',
        nameKu: sanitizeSpreadsheetCell(p.nameKu),
        nameAr: sanitizeSpreadsheetCell(p.nameAr),
        nameEn: sanitizeSpreadsheetCell(p.nameEn),
        size: sanitizeSpreadsheetCell(p.size),
        ourPrice: p.ourPrice,
        marketPrice: p.marketPrice,
        inStock: isProductInStock(p),
        showInDeals: matchesProductSectionFlag(p, 'deals'),
        showInPopular: matchesProductSectionFlag(p, 'popular'),
        isNew: matchesProductSectionFlag(p, 'new'),
        isActive: p.isActive,
        imageUrl: p.imageUrl ?? '',
        marketPriceNote: sanitizeSpreadsheetCell(p.marketPriceNote ?? ''),
        savingsIQD: savings.savingsIqd,
        discountPct: savings.discountPct,
      };
    });

  const weeklyOrders = orders
    .filter((o) => o.createdAtMs >= cutoffMs && o.createdAtMs <= nowMs + 60_000)
    .sort((a, b) => b.createdAtMs - a.createdAtMs);

  const orderRows = weeklyOrders.map((o) => ({
    'Order Number': sanitizeSpreadsheetCell(o.orderNumber),
    Date: new Date(o.createdAtMs).toISOString().replace('T', ' ').slice(0, 16),
    'Customer Name': sanitizeSpreadsheetCell(o.customerName),
    Phone: sanitizeSpreadsheetCell(o.phoneDisplay || o.phoneNormalized),
    Status: o.status,
    Subtotal: o.subtotal,
    'Delivery Fee': o.deliveryFee,
    'Grand Total': o.grandTotal,
    'Customer Savings': o.totalSavings,
  }));

  const categoryRows = buildCategoriesReferenceRows(categories);

  const wb = XLSX.utils.book_new();

  const wsProducts = XLSX.utils.json_to_sheet(productRows, {
    header: [...EXCEL_BACKUP_PRODUCT_HEADERS],
  });
  wsProducts['!cols'] = [
    { wch: 22 },
    { wch: 16 },
    { wch: 16 },
    { wch: 24 },
    { wch: 24 },
    { wch: 24 },
    { wch: 10 },
    { wch: 11 },
    { wch: 12 },
    { wch: 9 },
    { wch: 12 },
    { wch: 13 },
    { wch: 8 },
    { wch: 9 },
    { wch: 26 },
    { wch: 20 },
    { wch: 12 },
    { wch: 12 },
  ];
  XLSX.utils.book_append_sheet(wb, wsProducts, 'Products_Import');

  const orderHeaders = [
    'Order Number',
    'Date',
    'Customer Name',
    'Phone',
    'Status',
    'Subtotal',
    'Delivery Fee',
    'Grand Total',
    'Customer Savings',
  ];
  const wsOrders = XLSX.utils.json_to_sheet(orderRows, { header: orderHeaders });
  wsOrders['!cols'] = [
    { wch: 14 },
    { wch: 18 },
    { wch: 22 },
    { wch: 16 },
    { wch: 12 },
    { wch: 12 },
    { wch: 12 },
    { wch: 13 },
    { wch: 16 },
  ];
  XLSX.utils.book_append_sheet(wb, wsOrders, 'Weekly_Orders_Summary');

  const wsCats = XLSX.utils.json_to_sheet(categoryRows);
  wsCats['!cols'] = [
    { wch: 18 },
    { wch: 22 },
    { wch: 22 },
    { wch: 22 },
    { wch: 10 },
    { wch: 10 },
    { wch: 30 },
  ];
  XLSX.utils.book_append_sheet(wb, wsCats, 'Categories_Reference');

  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  return {
    filename,
    bytes: new Uint8Array(out),
    productsCount: productRows.length,
    weeklyOrdersCount: orderRows.length,
    categoriesCount: categoryRows.length,
  };
}

/**
 * Triggers a browser file download for a binary `.xlsx` workbook.
 */
export function downloadExcelBytes(filename: string, bytes: Uint8Array): void {
  const blob = new Blob([bytes.buffer as ArrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}
