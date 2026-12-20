import {
  signInAnonymously,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type QueryConstraint,
  type QueryDocumentSnapshot,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  DEFAULT_STORE_SETTINGS,
  SEED_BANNERS,
  SEED_CATEGORIES,
  SEED_PRODUCTS,
} from '../data/erbilSeedData';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  OperationType,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
} from '../lib/firebase';
import {
  ORDER_COUNTER_RESET_VALUE,
  formatSequentialOrderNumber,
} from '../utils/resetOrdersLogic';
import type {
  AdminUserRecord,
  AppOnboardingSettings,
  Banner,
  BrandingSettings,
  CartItem,
  CashBankLedgerEntry,
  Category,
  CityConfig,
  CmsTranslationsDoc,
  DeliverySlotOption,
  DepartmentId,
  DepartmentOverride,
  DepartmentsSettingsDoc,
  Language,
  MembershipCardTierId,
  OrderDepartmentId,
  OrderItemSnapshot,
  OrderRecord,
  Product,
  ReferralRecord,
  ResolvedCartLine,
  RewardRulesConfig,
  SavedWeeklyList,
  SavingsLedgerEntry,
  StoreSettings,
  StreakRecord,
  SurpriseScratchCard,
  UserProfile,
  ZoneConfig,
} from '../types/grocery';
import { APP_CONFIG } from '../config/appConfig';
import {
  DEFAULT_CITIES,
  DEFAULT_REWARD_RULES,
  DEFAULT_ZONES,
  buildReferralCodeForUser,
} from '../utils/rewardEngine';
import {
  DEPARTMENT_IDS,
  detectOrderDepartmentFromCart,
  resolveDepartmentId,
  resolveOrderDepartmentId,
} from '../utils/departmentsLogic';
import {
  LEGACY_CART_KEYS_FOR_MIGRATION,
  UNIFIED_CART_STORAGE_KEY,
  buildGoogleMapsUrl,
  calculateLiveCartSummary,
  checkHourlyOrderRateLimit,
  generateShortOrderNumber,
  migrateAndNormalizeStoredCart,
  normalizeIraqiPhone,
} from '../utils/supermarketLogic';
import { mergeBrandingSettings } from '../utils/storefrontCatalogLogic';
import { resolveProductItemCode } from '../utils/warehouseLogic';
import {
  applyFifoWalletDeduction,
  getEffectiveWalletEntries,
  normalizeMembershipTier,
  pruneWalletEntriesForStorage,
} from '../utils/clubEngine';
import { sanitizeWalletEntriesFromFirestore } from './clubFirestoreService';
import {
  incrementPromoCodeUseCount,
  recordPendingReferralForOrder,
} from './viralFirestoreService';
import { normalizePromoCode } from '../utils/viralGrowthEngine';

export const CART_STORAGE_KEY = UNIFIED_CART_STORAGE_KEY;

const STORAGE_KEYS = {
  profile: 'suppermart_profile_v2',
  cart: CART_STORAGE_KEY,
  language: 'suppermart_lang_v2',
  favorites: 'suppermart_favorites_v1',
} as const;

const LEGACY_STORAGE_KEYS = {
  profile: 'bazar_fresh_profile_v2',
  language: 'bazar_fresh_lang_v2',
  favorites: 'bazar_fresh_favorites_v1',
} as const;

const LEGACY_CART_STORAGE_KEYS = [
  ...LEGACY_CART_KEYS_FOR_MIGRATION,
  'bazar_fresh_local_orders_v2',
] as const;

export class OrderGuardError extends Error {
  code:
    | 'EMPTY_CART'
    | 'PHONE_BLOCKED'
    | 'RATE_LIMIT_EXCEEDED'
    | 'STORE_CLOSED'
    | 'BELOW_MINIMUM'
    | 'OFFLINE'
    | 'AUTH_REQUIRED';

  constructor(code: OrderGuardError['code'], message?: string) {
    super(message || code);
    this.code = code;
  }
}

function timestampToMs(val: unknown): number {
  if (!val) return Date.now();
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number') return val;
  if (typeof val === 'string') {
    const parsed = Date.parse(val);
    return Number.isNaN(parsed) ? Date.now() : parsed;
  }
  if (typeof val === 'object' && 'seconds' in (val as Record<string, unknown>)) {
    return Number((val as { seconds: number }).seconds) * 1000;
  }
  return Date.now();
}

// --- Local Storage Cache Helpers ---

export function loadCachedLanguage(): Language {
  if (typeof window === 'undefined') return 'ku';
  try {
    const raw =
      window.localStorage.getItem(STORAGE_KEYS.language) ||
      window.localStorage.getItem(LEGACY_STORAGE_KEYS.language);
    if (raw === 'ku' || raw === 'ar' || raw === 'en') return raw;
    if (raw === 'ckb') return 'ku';
  } catch {
    // ignore storage access issues
  }
  return 'ku';
}

export function saveCachedLanguage(lang: Language): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEYS.language, lang);
  } catch {
    // ignore
  }
}

export function loadCachedProfile(): UserProfile | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw =
      window.localStorage.getItem(STORAGE_KEYS.profile) ||
      window.localStorage.getItem(LEGACY_STORAGE_KEYS.profile);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as UserProfile;
    if (parsed && typeof parsed.fullName === 'string' && typeof parsed.phoneNormalized === 'string') {
      return parsed;
    }
  } catch {
    // ignore
  }
  return null;
}

export function saveCachedProfile(profile: UserProfile | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!profile) {
      window.localStorage.removeItem(STORAGE_KEYS.profile);
      window.localStorage.removeItem(LEGACY_STORAGE_KEYS.profile);
      window.localStorage.removeItem('suppermart_customer_profile');
    } else {
      // Never duplicate cart items inside the profile cache; CART_STORAGE_KEY is the single localStorage cart key
      const profileWithoutCart: UserProfile = { ...profile, cart: [] };
      window.localStorage.setItem(
        STORAGE_KEYS.profile,
        JSON.stringify(profileWithoutCart)
      );
    }
  } catch {
    // ignore
  }
}

export function hasExplicitCachedCart(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(STORAGE_KEYS.cart) !== null;
  } catch {
    return false;
  }
}

export function loadCachedCart(): CartItem[] {
  if (typeof window === 'undefined') return [];
  return migrateAndNormalizeStoredCart(window.localStorage);
}

export function saveCachedCart(items: CartItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEYS.cart, JSON.stringify(items));
  } catch {
    // ignore
  }
}

export function clearCachedCartEverywhere(): void {
  if (typeof window === 'undefined') return;
  try {
    // Explicitly persist "[]" so cold-load hydration knows the cart was intentionally emptied
    window.localStorage.setItem(STORAGE_KEYS.cart, '[]');
    for (const legacyKey of LEGACY_CART_STORAGE_KEYS) {
      window.localStorage.removeItem(legacyKey);
    }
    const rawProfile = window.localStorage.getItem(STORAGE_KEYS.profile);
    if (rawProfile) {
      const parsed = JSON.parse(rawProfile) as UserProfile;
      if (parsed && typeof parsed === 'object') {
        parsed.cart = [];
        window.localStorage.setItem(STORAGE_KEYS.profile, JSON.stringify(parsed));
      }
    }
  } catch {
    // ignore
  }
}

export function loadCachedFavorites(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw =
      window.localStorage.getItem(STORAGE_KEYS.favorites) ||
      window.localStorage.getItem(LEGACY_STORAGE_KEYS.favorites);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
      .map((id) => id.trim().slice(0, 80))
      .slice(0, 200);
  } catch {
    return [];
  }
}

export function saveCachedFavorites(favoriteIds: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      STORAGE_KEYS.favorites,
      JSON.stringify(favoriteIds.slice(0, 200))
    );
  } catch {
    // ignore storage errors
  }
}

// --- Authentication ---

export interface SilentAuthResult {
  user: User | null;
  anonymousDisabled: boolean;
}

export async function ensureAnonymousCustomerAuth(): Promise<SilentAuthResult> {
  if (auth.currentUser) {
    return { user: auth.currentUser, anonymousDisabled: false };
  }
  try {
    const cred = await signInAnonymously(auth);
    return { user: cred.user, anonymousDisabled: false };
  } catch (err) {
    const code = (err as { code?: string })?.code ?? '';
    if (
      code === 'auth/admin-restricted-operation' ||
      code === 'auth/operation-not-allowed'
    ) {
      return { user: null, anonymousDisabled: true };
    }
    return { user: null, anonymousDisabled: false };
  }
}

export async function signInAdminWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signInAdminWithEmailPassword(
  email: string,
  password: string
): Promise<User> {
  const result = await signInWithEmailAndPassword(auth, email.trim(), password);
  return result.user;
}

export async function signOutCurrentUser(): Promise<void> {
  await signOut(auth);
}

export async function fetchAdminRecord(user: User | null): Promise<AdminUserRecord | null> {
  if (!user || user.isAnonymous) return null;

  if (
    user.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase() &&
    user.emailVerified
  ) {
    return {
      uid: user.uid,
      email: user.email,
      role: 'owner',
    };
  }

  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      uid: user.uid,
      email: String(data.email || user.email || ''),
      role: data.role === 'owner' ? 'owner' : 'staff',
    };
  } catch {
    return null;
  }
}

// --- Storefront Live Reads ---

export async function fetchStoreSettings(): Promise<StoreSettings> {
  const path = 'settings/store';
  try {
    const snap = await getDoc(doc(db, 'settings', 'store'));
    if (!snap.exists()) {
      return DEFAULT_STORE_SETTINGS;
    }
    const d = snap.data();
    const rawWhatsapp =
      typeof d.whatsappPhone === 'string' && d.whatsappPhone.trim()
        ? d.whatsappPhone.trim()
        : DEFAULT_STORE_SETTINGS.whatsappPhone;
    const resolvedWhatsapp =
      rawWhatsapp === '9647501234567'
        ? DEFAULT_STORE_SETTINGS.whatsappPhone
        : rawWhatsapp;
    const rawContacts = Array.isArray(d.contactLinks)
      ? d.contactLinks
      : DEFAULT_STORE_SETTINGS.contactLinks ?? [];
    const resolvedContacts = rawContacts.map((link) =>
      link && typeof link.url === 'string' && link.url.includes('9647501234567')
        ? { ...link, url: link.url.replaceAll('9647501234567', '9647507442404') }
        : link
    );
    return {
      storeName: typeof d.storeName === 'string' ? d.storeName : DEFAULT_STORE_SETTINGS.storeName,
      whatsappPhone: resolvedWhatsapp,
      deliveryFee:
        typeof d.deliveryFee === 'number' ? d.deliveryFee : DEFAULT_STORE_SETTINGS.deliveryFee,
      minimumOrder:
        typeof d.minimumOrder === 'number' ? d.minimumOrder : DEFAULT_STORE_SETTINGS.minimumOrder,
      isStoreOpen:
        typeof d.isStoreOpen === 'boolean' ? d.isStoreOpen : DEFAULT_STORE_SETTINGS.isStoreOpen,
      deliveryHoursText: {
        ku: d.deliveryHoursText?.ku || DEFAULT_STORE_SETTINGS.deliveryHoursText.ku,
        ar: d.deliveryHoursText?.ar || DEFAULT_STORE_SETTINGS.deliveryHoursText.ar,
        en: d.deliveryHoursText?.en || DEFAULT_STORE_SETTINGS.deliveryHoursText.en,
      },
      maxOrdersPerHour:
        typeof d.maxOrdersPerHour === 'number' &&
        Number.isFinite(d.maxOrdersPerHour) &&
        d.maxOrdersPerHour >= 0
          ? d.maxOrdersPerHour
          : DEFAULT_STORE_SETTINGS.maxOrdersPerHour,
      themeColor:
        typeof d.themeColor === 'string' ? d.themeColor : DEFAULT_STORE_SETTINGS.themeColor,
      primaryColor:
        typeof d.primaryColor === 'string' && d.primaryColor.trim()
          ? d.primaryColor
          : typeof d.themeColor === 'string' && d.themeColor.trim()
            ? d.themeColor
            : DEFAULT_STORE_SETTINGS.primaryColor,
      logoUrl: typeof d.logoUrl === 'string' ? d.logoUrl : DEFAULT_STORE_SETTINGS.logoUrl,
      homeSections:
        Array.isArray(d.homeSections) && d.homeSections.length > 0
          ? d.homeSections
          : DEFAULT_STORE_SETTINGS.homeSections,
      contactLinks: resolvedContacts,
      lowBandwidthCategorySvgOnly: Boolean(d.lowBandwidthCategorySvgOnly),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export const BRANDING_CACHE_STORAGE_KEY = 'suppermart_branding_v1';

export function loadCachedBrandingSettings(): BrandingSettings {
  if (typeof window === 'undefined') return mergeBrandingSettings();
  try {
    const raw = window.localStorage.getItem(BRANDING_CACHE_STORAGE_KEY);
    if (!raw) return mergeBrandingSettings();
    const parsed = JSON.parse(raw) as Partial<BrandingSettings>;
    return mergeBrandingSettings(parsed);
  } catch {
    return mergeBrandingSettings();
  }
}

export function saveCachedBrandingSettings(branding: BrandingSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(BRANDING_CACHE_STORAGE_KEY, JSON.stringify(branding));
  } catch {
    // ignore storage errors
  }
}

export async function fetchBrandingSettings(): Promise<BrandingSettings> {
  try {
    const snap = await getDoc(doc(db, 'settings', 'branding'));
    if (!snap.exists()) {
      const defaults = mergeBrandingSettings();
      saveCachedBrandingSettings(defaults);
      return defaults;
    }
    const d = snap.data();
    const merged = mergeBrandingSettings({
      logoTextUrl: typeof d.logoTextUrl === 'string' ? d.logoTextUrl : undefined,
      logoIconUrl: typeof d.logoIconUrl === 'string' ? d.logoIconUrl : undefined,
      splashVideoUrl: typeof d.splashVideoUrl === 'string' ? d.splashVideoUrl : undefined,
      installVideoUrl: typeof d.installVideoUrl === 'string' ? d.installVideoUrl : undefined,
      updatedAtMs: d.updatedAt ? timestampToMs(d.updatedAt) : undefined,
    });
    saveCachedBrandingSettings(merged);
    return merged;
  } catch {
    return loadCachedBrandingSettings();
  }
}

export async function fetchDepartmentsSettings(): Promise<DepartmentsSettingsDoc | null> {
  try {
    const snap = await getDoc(doc(db, 'settings', 'departments'));
    if (!snap.exists()) return null;
    const d = snap.data();
    const rawMap =
      d.departments && typeof d.departments === 'object'
        ? (d.departments as Record<string, unknown>)
        : {};
    const departments: Partial<Record<DepartmentId, DepartmentOverride>> = {};
    for (const deptId of DEPARTMENT_IDS) {
      const entry = rawMap[deptId];
      if (entry && typeof entry === 'object') {
        const rec = entry as Record<string, unknown>;
        departments[deptId] = {
          imageUrl: typeof rec.imageUrl === 'string' ? rec.imageUrl : undefined,
          isActive: typeof rec.isActive === 'boolean' ? rec.isActive : undefined,
        };
      }
    }
    return {
      departments,
      updatedAtMs: d.updatedAt ? timestampToMs(d.updatedAt) : undefined,
    };
  } catch {
    return null;
  }
}

export async function fetchCmsTranslations(): Promise<CmsTranslationsDoc> {
  try {
    const snap = await getDoc(doc(db, 'cms', 'translations'));
    if (!snap.exists()) return {};
    const d = snap.data();
    return {
      tagline: d.tagline ?? {},
      savingsPrefix: d.savingsPrefix ?? {},
      savingsSuffix: d.savingsSuffix ?? {},
      confirmationNotice: d.confirmationNotice ?? {},
      storeClosedTitle: d.storeClosedTitle ?? {},
      storeClosedBody: d.storeClosedBody ?? {},
      footerNotice: d.footerNotice ?? {},
      deliveredThankYouTitle: d.deliveredThankYouTitle ?? {},
      deliveredThankYouBody: d.deliveredThankYouBody ?? {},
    };
  } catch {
    return {};
  }
}

export async function fetchActiveBanners(): Promise<Banner[]> {
  const path = 'banners';
  try {
    const q = query(
      collection(db, 'banners'),
      where('isActive', '==', true),
      orderBy('sortOrder', 'asc')
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: docSnap.id,
        titleKu: String(d.titleKu || ''),
        titleAr: String(d.titleAr || ''),
        titleEn: String(d.titleEn || ''),
        imageUrl: String(d.imageUrl || ''),
        linkCategoryId: String(d.linkCategoryId || ''),
        sortOrder: Number(d.sortOrder || 0),
        isActive: Boolean(d.isActive),
      };
    });
  } catch (error) {
    // Fallback without orderBy in case composite index is still building
    try {
      const snap = await getDocs(collection(db, 'banners'));
      return snap.docs
        .map((docSnap) => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            titleKu: String(d.titleKu || ''),
            titleAr: String(d.titleAr || ''),
            titleEn: String(d.titleEn || ''),
            imageUrl: String(d.imageUrl || ''),
            linkCategoryId: String(d.linkCategoryId || ''),
            sortOrder: Number(d.sortOrder || 0),
            isActive: Boolean(d.isActive),
          };
        })
        .filter((b) => b.isActive)
        .sort((a, b) => a.sortOrder - b.sortOrder);
    } catch {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  }
}

export async function fetchAllCategoriesForStorefront(): Promise<Category[]> {
  const path = 'categories';
  try {
    const snap = await getDocs(collection(db, 'categories'));
    return snap.docs
      .map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          nameKu: String(d.nameKu || ''),
          nameAr: String(d.nameAr || ''),
          nameEn: String(d.nameEn || ''),
          icon: String(d.icon || 'Package'),
          imageUrl: typeof d.imageUrl === 'string' ? d.imageUrl : '',
          ...(typeof d.bgColor === 'string' && d.bgColor.trim()
            ? { bgColor: d.bgColor.trim() }
            : {}),
          subcategories: Array.isArray(d.subcategories) ? d.subcategories : [],
          sortOrder: Number(d.sortOrder || 0),
          isActive: Boolean(d.isActive),
          departmentId: resolveDepartmentId(d.departmentId),
          ...(typeof d.highMargin === 'boolean' ? { highMargin: d.highMargin } : {}),
        };
      })
      .sort((a, b) => a.sortOrder - b.sortOrder);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchActiveCategories(): Promise<Category[]> {
  const all = await fetchAllCategoriesForStorefront();
  return all.filter((cat) => cat.isActive);
}

function sanitizeProductAddons(raw: unknown): Product['addons'] {
  if (!Array.isArray(raw)) return undefined;
  const list = raw
    .filter((entry): entry is Record<string, unknown> => Boolean(entry && typeof entry === 'object'))
    .slice(0, 12)
    .map((entry, idx) => ({
      id: typeof entry.id === 'string' && entry.id.trim() ? entry.id.trim().slice(0, 60) : `addon-${idx + 1}`,
      nameKu: String(entry.nameKu || entry.nameEn || ''),
      nameAr: String(entry.nameAr || entry.nameEn || ''),
      nameEn: String(entry.nameEn || entry.nameKu || ''),
      price: Math.max(0, Number(entry.price || 0)),
    }))
    .filter((entry) => entry.nameEn || entry.nameKu || entry.nameAr);
  return list.length > 0 ? list : undefined;
}

function mapProductDoc(docSnap: QueryDocumentSnapshot<DocumentData>): Product {
  const d = docSnap.data();
  const section =
    d.section === 'deals' ||
    d.section === 'popular' ||
    d.section === 'new' ||
    d.section === 'recommended'
      ? d.section
      : 'popular';
  const addons = sanitizeProductAddons(d.addons);
  return {
    id: docSnap.id,
    ...(typeof d.itemCode === 'string' && d.itemCode.trim()
      ? { itemCode: d.itemCode.trim().slice(0, 40) }
      : {}),
    ...(typeof d.sku === 'string' && d.sku.trim()
      ? { sku: d.sku.trim().slice(0, 40) }
      : {}),
    categoryId: String(d.categoryId || ''),
    subcategoryId: String(d.subcategoryId || ''),
    nameKu: String(d.nameKu || ''),
    nameAr: String(d.nameAr || ''),
    nameEn: String(d.nameEn || ''),
    size: String(d.size || ''),
    ourPrice: Number(d.ourPrice || 0),
    marketPrice: Number(d.marketPrice || 0),
    marketPriceNote: typeof d.marketPriceNote === 'string' ? d.marketPriceNote : '',
    marketPriceUpdatedAt:
      typeof d.marketPriceUpdatedAt === 'string' ? d.marketPriceUpdatedAt : null,
    imageUrl: String(d.imageUrl || ''),
    section,
    inStock: d.inStock !== false,
    showInDeals: typeof d.showInDeals === 'boolean' ? d.showInDeals : section === 'deals',
    showInPopular:
      typeof d.showInPopular === 'boolean' ? d.showInPopular : section === 'popular',
    isNew: typeof d.isNew === 'boolean' ? d.isNew : section === 'new',
    isActive: Boolean(d.isActive),
    departmentId: resolveDepartmentId(d.departmentId),
    ...(typeof d.restaurantName === 'string' && d.restaurantName.trim()
      ? { restaurantName: d.restaurantName.trim().slice(0, 100) }
      : {}),
    ...(typeof d.prepTime === 'string' && d.prepTime.trim()
      ? { prepTime: d.prepTime.trim().slice(0, 30) }
      : {}),
    ...(typeof d.prepTimeMinutes === 'number' && Number.isFinite(d.prepTimeMinutes) && d.prepTimeMinutes > 0
      ? { prepTimeMinutes: Math.round(d.prepTimeMinutes) }
      : {}),
    ...(typeof d.cravingCategory === 'string' &&
    ['kebab', 'burger', 'pizza', 'shawarma', 'kurdish', 'crispy', 'sweets', 'breakfast'].includes(d.cravingCategory)
      ? { cravingCategory: d.cravingCategory as Product['cravingCategory'] }
      : {}),
    ...(typeof d.rating === 'number' && Number.isFinite(d.rating) && d.rating > 0 && d.rating <= 5
      ? { rating: Math.round(d.rating * 10) / 10 }
      : {}),
    ...(d.isFamilyBox === true ? { isFamilyBox: true } : {}),
    ...(d.sizePriceDeltas && typeof d.sizePriceDeltas === 'object' && !Array.isArray(d.sizePriceDeltas)
      ? {
          sizePriceDeltas: Object.fromEntries(
            Object.entries(d.sizePriceDeltas as Record<string, unknown>)
              .filter(([k, v]) => typeof k === 'string' && k.trim() && typeof v === 'number' && Number.isFinite(v) && v >= 0)
              .slice(0, 8)
              .map(([k, v]) => [k.trim().slice(0, 24), Math.round(Number(v) / 250) * 250])
          ),
        }
      : {}),
    ...(typeof d.descriptionKu === 'string' && d.descriptionKu.trim()
      ? { descriptionKu: d.descriptionKu.trim().slice(0, 300) }
      : {}),
    ...(typeof d.descriptionAr === 'string' && d.descriptionAr.trim()
      ? { descriptionAr: d.descriptionAr.trim().slice(0, 300) }
      : {}),
    ...(typeof d.descriptionEn === 'string' && d.descriptionEn.trim()
      ? { descriptionEn: d.descriptionEn.trim().slice(0, 300) }
      : {}),
    ...(addons ? { addons } : {}),
    ...(typeof d.brand === 'string' && d.brand.trim()
      ? { brand: d.brand.trim().slice(0, 80) }
      : {}),
    ...(typeof d.warranty === 'string' && d.warranty.trim()
      ? { warranty: d.warranty.trim().slice(0, 80) }
      : {}),
    ...(Array.isArray(d.sizes)
      ? {
          sizes: d.sizes
            .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
            .map((s) => s.trim().slice(0, 24))
            .slice(0, 12),
        }
      : {}),
    ...(Array.isArray(d.colors)
      ? {
          colors: d.colors
            .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
            .map((s) => s.trim().slice(0, 32))
            .slice(0, 12),
        }
      : {}),
    ...(Array.isArray(d.variants)
      ? {
          variants: d.variants
            .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
            .map((s) => s.trim().slice(0, 64))
            .slice(0, 12),
        }
      : {}),
    ...(typeof d.material === 'string' && d.material.trim()
      ? { material: d.material.trim().slice(0, 100) }
      : {}),
    ...(typeof d.dimensions === 'string' && d.dimensions.trim()
      ? { dimensions: d.dimensions.trim().slice(0, 80) }
      : {}),
    ...(d.isFragile === true ? { isFragile: true } : {}),
    ...(Array.isArray(d.colorSwatches)
      ? {
          colorSwatches: d.colorSwatches
            .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
            .map((s) => s.trim().slice(0, 40))
            .slice(0, 8),
        }
      : {}),
    ...(typeof d.stock === 'number' && Number.isFinite(d.stock) ? { stock: Math.max(0, Math.floor(d.stock)) } : {}),
    ...(typeof d.costPrice === 'number' && Number.isFinite(d.costPrice) ? { costPrice: Math.max(0, d.costPrice) } : {}),
    ...(typeof d.referencePrice === 'number' && Number.isFinite(d.referencePrice) ? { referencePrice: Math.max(0, d.referencePrice) } : {}),
    ...(typeof d.otherShopPrice === 'number' && Number.isFinite(d.otherShopPrice) ? { otherShopPrice: Math.max(0, d.otherShopPrice) } : {}),
    ...(typeof d.verifiedAt === 'string' && d.verifiedAt.trim() ? { verifiedAt: d.verifiedAt.trim().slice(0, 40) } : {}),
    ...(typeof d.cashbackBoostIqd === 'number' && Number.isFinite(d.cashbackBoostIqd) ? { cashbackBoostIqd: Math.max(0, Math.round(d.cashbackBoostIqd)) } : {}),
    ...(typeof d.cityId === 'string' && d.cityId.trim() ? { cityId: d.cityId.trim().slice(0, 40) } : {}),
    ...(typeof d.zoneId === 'string' && d.zoneId.trim() ? { zoneId: d.zoneId.trim().slice(0, 40) } : {}),
    bnplEligible: d.bnplEligible !== false,
    ...(typeof d.highMargin === 'boolean' ? { highMargin: d.highMargin } : {}),
    ...(typeof d.vipWholesaleBundle === 'boolean' ? { vipWholesaleBundle: d.vipWholesaleBundle } : {}),
    ...(typeof d.isDaily250Deal === 'boolean' ? { isDaily250Deal: d.isDaily250Deal } : {}),
    ...(typeof d.displayPriority === 'number' && Number.isFinite(d.displayPriority)
      ? { displayPriority: Math.round(d.displayPriority) }
      : {}),
    ...(typeof d.isSponsored === 'boolean' ? { isSponsored: d.isSponsored } : {}),
    ...(typeof d.brandName === 'string' && d.brandName.trim()
      ? { brandName: d.brandName.trim().slice(0, 80) }
      : {}),
    ...(typeof d.sponsorBadgeText === 'string' && d.sponsorBadgeText.trim()
      ? { sponsorBadgeText: d.sponsorBadgeText.trim().slice(0, 40) }
      : {}),
    createdAt: d.createdAt ? timestampToMs(d.createdAt) : null,
    updatedAt: d.updatedAt ? timestampToMs(d.updatedAt) : null,
  };
}

export interface ProductPageResult {
  products: Product[];
  lastDoc: QueryDocumentSnapshot<DocumentData> | null;
  hasMore: boolean;
}

export async function fetchActiveProductsPage(options: {
  pageSize?: number;
  lastDoc?: QueryDocumentSnapshot<DocumentData> | null;
  categoryId?: string | null;
}): Promise<ProductPageResult> {
  const pageSize = options.pageSize ?? 16;
  const path = 'products';

  const constraints: QueryConstraint[] = [where('isActive', '==', true)];
  if (options.categoryId && options.categoryId !== 'all') {
    constraints.push(where('categoryId', '==', options.categoryId));
  }
  constraints.push(orderBy('id', 'asc'));
  if (options.lastDoc) {
    constraints.push(startAfter(options.lastDoc));
  }
  constraints.push(limit(pageSize));

  try {
    const snap = await getDocs(query(collection(db, 'products'), ...constraints));
    const items = snap.docs.map(mapProductDoc);
    return {
      products: items,
      lastDoc: snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null,
      hasMore: snap.docs.length === pageSize,
    };
  } catch (error) {
    // Fallback query without composite index while index builds
    try {
      const fallbackConstraints: QueryConstraint[] = [where('isActive', '==', true)];
      if (options.lastDoc) {
        fallbackConstraints.push(startAfter(options.lastDoc));
      }
      fallbackConstraints.push(limit(pageSize));
      const snap = await getDocs(query(collection(db, 'products'), ...fallbackConstraints));
      let items = snap.docs.map(mapProductDoc);
      if (options.categoryId && options.categoryId !== 'all') {
        items = items.filter((p) => p.categoryId === options.categoryId);
      }
      return {
        products: items,
        lastDoc: snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null,
        hasMore: snap.docs.length === pageSize,
      };
    } catch {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  }
}

export async function fetchAllActiveProducts(): Promise<Product[]> {
  const path = 'products';
  try {
    const snap = await getDocs(
      query(collection(db, 'products'), where('isActive', '==', true))
    );
    return snap.docs
      .map(mapProductDoc)
      .sort((a, b) => a.id.localeCompare(b.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

// --- First-Run / Dev Seed Utility ---

export async function seedSampleCatalogToFirestore(): Promise<{
  seeded: boolean;
  categoriesCount: number;
  productsCount: number;
}> {
  const existingCats = await getDocs(query(collection(db, 'categories'), limit(1)));
  if (!existingCats.empty) {
    return { seeded: false, categoriesCount: 0, productsCount: 0 };
  }

  try {
    const batch = writeBatch(db);

    batch.set(doc(db, 'settings', 'store'), {
      ...DEFAULT_STORE_SETTINGS,
    });

    for (const category of SEED_CATEGORIES) {
      batch.set(doc(db, 'categories', category.id), category);
    }

    for (const banner of SEED_BANNERS) {
      batch.set(doc(db, 'banners', banner.id), banner);
    }

    for (const product of SEED_PRODUCTS) {
      batch.set(doc(db, 'products', product.id), {
        ...product,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    if (auth.currentUser) {
      batch.set(doc(db, 'auditLogs', `seed_${Date.now()}`), {
        actorUid: auth.currentUser.uid,
        action: 'SEED_SAMPLE_CATALOG',
        targetId: 'catalog',
        details: `Seeded ${SEED_CATEGORIES.length} categories, ${SEED_PRODUCTS.length} products, ${SEED_BANNERS.length} banners.`,
        createdAt: serverTimestamp(),
      });
    }

    await batch.commit();

    return {
      seeded: true,
      categoriesCount: SEED_CATEGORIES.length,
      productsCount: SEED_PRODUCTS.length,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'products/seed');
  }
}

// --- Customer Profile & Cart Sync ---

export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  if (!auth.currentUser || auth.currentUser.uid !== uid) {
    return null;
  }
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    const d = snap.data();
    const profile: UserProfile = {
      uid: String(d.uid || uid),
      name: typeof d.name === 'string' && d.name.trim() ? d.name.trim() : String(d.fullName || ''),
      fullName: String(d.fullName || d.name || ''),
      phone: typeof d.phone === 'string' && d.phone.trim() ? d.phone.trim() : String(d.phoneDisplay || ''),
      phoneDisplay: String(d.phoneDisplay || d.phone || ''),
      phoneNormalized: String(d.phoneNormalized || ''),
      whatsappNumber:
        typeof d.whatsappNumber === 'string' && d.whatsappNumber.trim()
          ? d.whatsappNumber.trim()
          : String(d.phoneDisplay || d.phone || ''),
      addressText: String(d.addressText || ''),
      neighborhoodNote:
        typeof d.neighborhoodNote === 'string'
          ? d.neighborhoodNote
          : String(d.addressText || ''),
      buildingNotes: String(d.buildingNotes || ''),
      gps:
        d.gps && typeof d.gps.lat === 'number' && typeof d.gps.lng === 'number'
          ? { lat: d.gps.lat, lng: d.gps.lng }
          : d.location && typeof d.location.lat === 'number' && typeof d.location.lng === 'number'
            ? { lat: d.location.lat, lng: d.location.lng }
            : null,
      location:
        d.location && typeof d.location.lat === 'number' && typeof d.location.lng === 'number'
          ? { lat: d.location.lat, lng: d.location.lng }
          : d.gps && typeof d.gps.lat === 'number' && typeof d.gps.lng === 'number'
            ? { lat: d.gps.lat, lng: d.gps.lng }
            : null,
      language:
        d.language === 'ku' || d.language === 'ar' || d.language === 'en'
          ? d.language
          : 'ku',
      // Respect an explicitly cleared local cart ("[]") so remote fetch never restores stale items
      cart:
        hasExplicitCachedCart() && loadCachedCart().length === 0
          ? []
          : Array.isArray(d.cart)
            ? d.cart
            : [],
      favoriteIds: Array.isArray(d.favoriteIds)
        ? d.favoriteIds
            .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
            .map((id) => id.trim().slice(0, 80))
            .slice(0, 200)
        : undefined,
      walletBalance:
        typeof d.walletBalance === 'number' && Number.isFinite(d.walletBalance)
          ? Math.max(0, Math.round(d.walletBalance))
          : 0,
      pendingCashback:
        typeof d.pendingCashback === 'number' && Number.isFinite(d.pendingCashback)
          ? Math.max(0, Math.round(d.pendingCashback))
          : 0,
      walletExpiresAtMs:
        typeof d.walletExpiresAtMs === 'number' && Number.isFinite(d.walletExpiresAtMs)
          ? d.walletExpiresAtMs
          : null,
      totalOrders:
        typeof d.totalOrders === 'number' && Number.isFinite(d.totalOrders)
          ? Math.max(0, Math.round(d.totalOrders))
          : 0,
      totalSpentIqd:
        typeof d.totalSpentIqd === 'number' && Number.isFinite(d.totalSpentIqd)
          ? Math.max(0, Math.round(d.totalSpentIqd))
          : 0,
      totalSavingsIqd:
        typeof d.totalSavingsIqd === 'number' && Number.isFinite(d.totalSavingsIqd)
          ? Math.max(0, Math.round(d.totalSavingsIqd))
          : 0,
      onboardingCompleted: Boolean(d.onboardingCompleted),
      cityId: typeof d.cityId === 'string' && d.cityId.trim() ? d.cityId.trim() : APP_CONFIG.defaultCityId,
      zoneId: typeof d.zoneId === 'string' && d.zoneId.trim() ? d.zoneId.trim() : APP_CONFIG.defaultZoneId,
      salaryDay:
        typeof d.salaryDay === 'number' && d.salaryDay >= 1 && d.salaryDay <= 31
          ? Math.floor(d.salaryDay)
          : null,
      whatsappOptIn: Boolean(d.whatsappOptIn ?? d.whatsappEnabled ?? true),
      whatsappEnabled:
        typeof d.whatsappEnabled === 'boolean'
          ? d.whatsappEnabled
          : Boolean(d.whatsappOptIn ?? d.receiveWhatsappReceipts ?? true),
      whatsappVerified: Boolean(d.whatsappVerified || d.verificationStatus === 'verified' || d.isVerified),
      whatsappVerifiedAt: d.whatsappVerifiedAt ? timestampToMs(d.whatsappVerifiedAt) : null,
      receiveWhatsappReceipts:
        typeof d.receiveWhatsappReceipts === 'boolean'
          ? d.receiveWhatsappReceipts
          : Boolean(d.whatsappEnabled ?? d.whatsappOptIn ?? true),
      verificationStatus:
        d.verificationStatus === 'verified' || d.isVerified === true || d.whatsappVerified === true
          ? 'verified'
          : 'pending',
      referralCode:
        typeof d.referralCode === 'string' && d.referralCode.trim()
          ? d.referralCode.trim()
          : buildReferralCodeForUser(uid),
      referredBy: typeof d.referredBy === 'string' && d.referredBy.trim() ? d.referredBy.trim() : null,
      referredByPromoCode:
        typeof d.referredByPromoCode === 'string' && d.referredByPromoCode.trim()
          ? d.referredByPromoCode.trim().toUpperCase().slice(0, 32)
          : null,
      cashBankBalance:
        typeof d.cashBankBalance === 'number' && Number.isFinite(d.cashBankBalance)
          ? Math.max(0, Math.round(d.cashBankBalance))
          : typeof d.walletBalance === 'number' && Number.isFinite(d.walletBalance)
            ? Math.max(0, Math.round(d.walletBalance))
            : 0,
      savedLists: Array.isArray(d.savedLists)
        ? (d.savedLists as SavedWeeklyList[]).slice(0, 12)
        : [],
      isVerified: Boolean(
        d.verificationStatus === 'verified' || d.isVerified || d.whatsappVerified
      ),
      completedPaidOrders:
        typeof d.completedPaidOrders === 'number' && Number.isFinite(d.completedPaidOrders)
          ? Math.max(0, Math.round(d.completedPaidOrders))
          : typeof d.totalOrders === 'number' && Number.isFinite(d.totalOrders)
            ? Math.max(0, Math.round(d.totalOrders))
            : 0,
      membershipTier: normalizeMembershipTier(d.membershipTier),
      membershipExpiry:
        typeof d.membershipExpiry === 'string' && d.membershipExpiry.trim()
          ? d.membershipExpiry.trim()
          : null,
      monthlySpendIqd:
        typeof d.monthlySpendIqd === 'number' && Number.isFinite(d.monthlySpendIqd)
          ? Math.max(0, Math.round(d.monthlySpendIqd))
          : 0,
      ...(typeof d.monthlySpendKey === 'string' && d.monthlySpendKey.trim()
        ? { monthlySpendKey: d.monthlySpendKey.trim() }
        : {}),
      cumulativeSpendIqd:
        typeof d.cumulativeSpendIqd === 'number' && Number.isFinite(d.cumulativeSpendIqd)
          ? Math.max(0, Math.round(d.cumulativeSpendIqd))
          : typeof d.totalSpentIqd === 'number' && Number.isFinite(d.totalSpentIqd)
            ? Math.max(0, Math.round(d.totalSpentIqd))
            : 0,
      isFoundingMember: Boolean(d.isFoundingMember),
      platinumMysteryGiftMonth:
        typeof d.platinumMysteryGiftMonth === 'string' && d.platinumMysteryGiftMonth.trim()
          ? d.platinumMysteryGiftMonth.trim()
          : null,
      walletEntries: sanitizeWalletEntriesFromFirestore(d.walletEntries),
      ...(typeof d.flexEligible === 'boolean' ? { flexEligible: d.flexEligible } : {}),
      ...(typeof d.flexCreditLimit === 'number' && Number.isFinite(d.flexCreditLimit)
        ? { flexCreditLimit: Math.max(0, Math.round(d.flexCreditLimit)) }
        : {}),
      flexBalanceOwed:
        typeof d.flexBalanceOwed === 'number' && Number.isFinite(d.flexBalanceOwed)
          ? Math.max(0, Math.round(d.flexBalanceOwed))
          : 0,
      flexDueDate: typeof d.flexDueDate === 'string' && d.flexDueDate.trim() ? d.flexDueDate.trim() : null,
      flexOnTimeRepayments:
        typeof d.flexOnTimeRepayments === 'number' && Number.isFinite(d.flexOnTimeRepayments)
          ? Math.max(0, Math.floor(d.flexOnTimeRepayments))
          : 0,
      flexLateRepayments:
        typeof d.flexLateRepayments === 'number' && Number.isFinite(d.flexLateRepayments)
          ? Math.max(0, Math.floor(d.flexLateRepayments))
          : 0,
      flexOverdue: Boolean(d.flexOverdue),
      vipMembership:
        d.vipMembership &&
        typeof d.vipMembership === 'object' &&
        typeof (d.vipMembership as { code?: unknown }).code === 'string' &&
        typeof (d.vipMembership as { expiresAt?: unknown }).expiresAt === 'number'
          ? {
              active: Boolean((d.vipMembership as { active?: unknown }).active),
              code: String((d.vipMembership as { code?: unknown }).code),
              tierId:
                (d.vipMembership as { tierId?: unknown }).tierId === 'silver' ||
                (d.vipMembership as { tierId?: unknown }).tierId === 'gold' ||
                (d.vipMembership as { tierId?: unknown }).tierId === 'platinum' ||
                (d.vipMembership as { tierId?: unknown }).tierId === 'vip'
                  ? ((d.vipMembership as { tierId: MembershipCardTierId }).tierId)
                  : undefined,
              planName: String(
                (d.vipMembership as { planName?: unknown }).planName ||
                  'Suppermart VIP Card'
              ),
              discountPercent: Number(
                (d.vipMembership as { discountPercent?: unknown }).discountPercent || 0
              ),
              freeDelivery: Boolean(
                (d.vipMembership as { freeDelivery?: unknown }).freeDelivery ?? true
              ),
              freeDeliveryMinIqd:
                typeof (d.vipMembership as { freeDeliveryMinIqd?: unknown }).freeDeliveryMinIqd === 'number'
                  ? Number((d.vipMembership as { freeDeliveryMinIqd: number }).freeDeliveryMinIqd)
                  : undefined,
              cashBankPercent:
                typeof (d.vipMembership as { cashBankPercent?: unknown }).cashBankPercent === 'number'
                  ? Number((d.vipMembership as { cashBankPercent: number }).cashBankPercent)
                  : undefined,
              priorityLabel:
                typeof (d.vipMembership as { priorityLabel?: unknown }).priorityLabel === 'string'
                  ? String((d.vipMembership as { priorityLabel: string }).priorityLabel)
                  : undefined,
              cashbackMultiplier: Number(
                (d.vipMembership as { cashbackMultiplier?: unknown }).cashbackMultiplier || 1
              ),
              activatedAt:
                typeof (d.vipMembership as { activatedAt?: unknown }).activatedAt === 'number'
                  ? (d.vipMembership as { activatedAt: number }).activatedAt
                  : null,
              expiresAt: Number((d.vipMembership as { expiresAt: number }).expiresAt),
            }
          : null,
      membership:
        d.membership &&
        typeof d.membership === 'object' &&
        typeof (d.membership as { code?: unknown }).code === 'string' &&
        typeof (d.membership as { expiresAt?: unknown }).expiresAt === 'number'
          ? {
              active: Boolean((d.membership as { active?: unknown }).active),
              tierId:
                (d.membership as { tierId?: unknown }).tierId === 'silver' ||
                (d.membership as { tierId?: unknown }).tierId === 'gold' ||
                (d.membership as { tierId?: unknown }).tierId === 'platinum' ||
                (d.membership as { tierId?: unknown }).tierId === 'vip'
                  ? ((d.membership as { tierId: MembershipCardTierId }).tierId)
                  : 'vip',
              code: String((d.membership as { code?: unknown }).code),
              planName: String(
                (d.membership as { planName?: unknown }).planName ||
                  'Suppermart Membership'
              ),
              discountPercent: Number(
                (d.membership as { discountPercent?: unknown }).discountPercent || 0
              ),
              freeDelivery: Boolean(
                (d.membership as { freeDelivery?: unknown }).freeDelivery ??
                  Number(
                    (d.membership as { freeDeliveryMinIqd?: unknown })
                      .freeDeliveryMinIqd ?? 0
                  ) === 0
              ),
              freeDeliveryMinIqd: Number(
                (d.membership as { freeDeliveryMinIqd?: unknown }).freeDeliveryMinIqd ?? 0
              ),
              cashBankPercent: Number(
                (d.membership as { cashBankPercent?: unknown }).cashBankPercent ?? 1
              ),
              cashbackMultiplier: Number(
                (d.membership as { cashbackMultiplier?: unknown }).cashbackMultiplier ??
                  Math.max(
                    1,
                    Number(
                      (d.membership as { cashBankPercent?: unknown }).cashBankPercent ?? 1
                    )
                  )
              ),
              priorityLabel: String(
                (d.membership as { priorityLabel?: unknown }).priorityLabel || 'VIP Express'
              ),
              activatedAt:
                typeof (d.membership as { activatedAt?: unknown }).activatedAt === 'number'
                  ? (d.membership as { activatedAt: number }).activatedAt
                  : Date.now(),
              expiresAt: Number((d.membership as { expiresAt: number }).expiresAt),
            }
          : null,
      createdAt: d.createdAt ? timestampToMs(d.createdAt) : null,
      updatedAt: d.updatedAt ? timestampToMs(d.updatedAt) : null,
    };
    saveCachedProfile(profile);
    return profile;
  } catch (error) {
    const errCode =
      error && typeof error === 'object' && 'code' in error
        ? String((error as { code?: unknown }).code || '')
        : '';
    if (
      errCode === 'permission-denied' &&
      (!auth.currentUser || auth.currentUser.uid !== uid)
    ) {
      return null;
    }
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function upsertUserProfile(
  uid: string | null,
  profile: Omit<UserProfile, 'uid' | 'createdAt' | 'updatedAt'>
): Promise<UserProfile> {
  const normalizedPhone = normalizeIraqiPhone(
    profile.phoneNormalized || profile.phoneDisplay
  );
  const canonicalNormalized = normalizedPhone.valid
    ? normalizedPhone.phoneNormalized
    : profile.phoneNormalized.trim();
  const canonicalDisplay = normalizedPhone.valid
    ? normalizedPhone.phoneDisplay
    : profile.phoneDisplay.trim();

  const cleanFullName = profile.fullName.trim().slice(0, 100);
  const cleanPhoneDisplay = canonicalDisplay.slice(0, 24);
  const cleanWhatsapp = (profile.whatsappNumber?.trim() || cleanPhoneDisplay).slice(0, 24);
  const cleanNeighborhood = (profile.neighborhoodNote ?? profile.addressText ?? '').trim().slice(0, 240);
  const cleanAddress = (profile.addressText.trim() || cleanNeighborhood || 'Erbil').slice(0, 240);
  const cleanGps = profile.gps
    ? { lat: Number(profile.gps.lat), lng: Number(profile.gps.lng) }
    : profile.location
      ? { lat: Number(profile.location.lat), lng: Number(profile.location.lng) }
      : null;
  const resolvedUid = uid || 'local-device';
  const ownReferralCode = (profile.referralCode?.trim() || buildReferralCodeForUser(resolvedUid)).slice(0, 32);
  const cleanReferredBy =
    typeof profile.referredBy === 'string' && profile.referredBy.trim()
      ? profile.referredBy.trim().toUpperCase().slice(0, 40)
      : null;

  const verificationStatus: 'pending' | 'verified' =
    profile.verificationStatus === 'verified' || profile.isVerified === true || profile.whatsappVerified === true
      ? 'verified'
      : 'pending';
  const isVerified = verificationStatus === 'verified';
  const whatsappEnabled =
    typeof profile.whatsappEnabled === 'boolean'
      ? profile.whatsappEnabled
      : typeof profile.receiveWhatsappReceipts === 'boolean'
        ? profile.receiveWhatsappReceipts
        : Boolean(profile.whatsappOptIn ?? true);
  const e164Phone = canonicalNormalized
    ? `+${canonicalNormalized.replace(/^\+/, '')}`
    : cleanPhoneDisplay;

  const cleanProfile: UserProfile = {
    uid: resolvedUid,
    name: cleanFullName,
    fullName: cleanFullName,
    phone: cleanPhoneDisplay,
    phoneDisplay: cleanPhoneDisplay,
    phoneNormalized: canonicalNormalized,
    whatsappNumber: cleanWhatsapp,
    whatsappEnabled,
    verificationStatus,
    isVerified,
    whatsappVerified: isVerified,
    whatsappVerifiedAt: isVerified
      ? profile.whatsappVerifiedAt ?? Date.now()
      : null,
    receiveWhatsappReceipts: whatsappEnabled,
    whatsappOptIn: whatsappEnabled,
    addressText: cleanAddress,
    neighborhoodNote: cleanNeighborhood,
    buildingNotes: profile.buildingNotes.trim().slice(0, 200),
    gps: cleanGps,
    location: cleanGps,
    language: profile.language,
    referralCode: ownReferralCode,
    ...(cleanReferredBy ? { referredBy: cleanReferredBy } : {}),
    onboardingCompleted: profile.onboardingCompleted ?? true,
    cart: profile.cart.slice(0, 60).map((c) => {
      const addonIds = Array.isArray(c.selectedAddonIds)
        ? c.selectedAddonIds
            .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
            .map((id) => id.trim().slice(0, 60))
            .slice(0, 12)
        : [];
      const note =
        typeof c.kitchenNote === 'string' ? c.kitchenNote.trim().slice(0, 200) : '';
      const selectedSize =
        typeof c.selectedSize === 'string' ? c.selectedSize.trim().slice(0, 40) : '';
      const selectedColor =
        typeof c.selectedColor === 'string' ? c.selectedColor.trim().slice(0, 40) : '';
      const selectedVariant =
        typeof c.selectedVariant === 'string' ? c.selectedVariant.trim().slice(0, 80) : '';
      const selectedOptionLabel =
        typeof c.selectedOptionLabel === 'string'
          ? c.selectedOptionLabel.trim().slice(0, 140)
          : '';
      return {
        productId: c.productId.slice(0, 80),
        quantity: Math.max(1, Math.min(50, Math.floor(c.quantity))),
        ...(selectedSize ? { selectedSize } : {}),
        ...(selectedColor ? { selectedColor } : {}),
        ...(selectedVariant ? { selectedVariant } : {}),
        ...(selectedOptionLabel ? { selectedOptionLabel } : {}),
        ...(addonIds.length > 0 ? { selectedAddonIds: addonIds } : {}),
        ...(note ? { kitchenNote: note } : {}),
      };
    }),
  };

  saveCachedProfile(cleanProfile);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(
        'suppermart_customer_profile',
        JSON.stringify({
          uid: resolvedUid,
          fullName: cleanFullName,
          phone: e164Phone,
          phoneDisplay: cleanPhoneDisplay,
          phoneNormalized: canonicalNormalized,
          whatsappEnabled,
          verificationStatus,
          customerLocation: cleanGps,
          neighborhood: cleanNeighborhood,
          buildingNote: cleanProfile.buildingNotes,
          updatedAtMs: Date.now(),
        })
      );
    } catch {
      // ignore storage quota issues
    }
  }
  saveCachedLanguage(cleanProfile.language);
  // Keep local cached cart intact with productSnapshot fallbacks; only overwrite when caller passed non-empty cart
  if (profile.cart.length > 0) {
    saveCachedCart(profile.cart);
  }

  if (!uid || !auth.currentUser) {
    return cleanProfile;
  }

  const ref = doc(db, 'users', uid);
  const path = `users/${uid}`;
  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        name: cleanProfile.name,
        fullName: cleanProfile.fullName,
        phone: cleanProfile.phone,
        phoneDisplay: cleanProfile.phoneDisplay,
        phoneNormalized: cleanProfile.phoneNormalized,
        whatsappNumber: cleanProfile.whatsappNumber,
        whatsappEnabled,
        verificationStatus,
        isVerified,
        whatsappVerified: isVerified,
        whatsappVerifiedAt: isVerified ? serverTimestamp() : null,
        receiveWhatsappReceipts: whatsappEnabled,
        whatsappOptIn: whatsappEnabled,
        addressText: cleanProfile.addressText,
        neighborhoodNote: cleanProfile.neighborhoodNote ?? '',
        buildingNotes: cleanProfile.buildingNotes,
        gps: cleanProfile.gps,
        location: cleanProfile.location,
        language: cleanProfile.language,
        cart: cleanProfile.cart,
        referralCode: ownReferralCode,
        onboardingCompleted: true,
        ...(cleanReferredBy ? { referredBy: cleanReferredBy } : {}),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        uid,
        name: cleanProfile.name,
        fullName: cleanProfile.fullName,
        phone: cleanProfile.phone,
        phoneDisplay: cleanProfile.phoneDisplay,
        phoneNormalized: cleanProfile.phoneNormalized,
        whatsappNumber: cleanProfile.whatsappNumber,
        whatsappEnabled,
        verificationStatus,
        isVerified,
        whatsappVerified: isVerified,
        whatsappVerifiedAt: isVerified ? serverTimestamp() : null,
        receiveWhatsappReceipts: whatsappEnabled,
        whatsappOptIn: whatsappEnabled,
        addressText: cleanProfile.addressText,
        neighborhoodNote: cleanProfile.neighborhoodNote ?? '',
        buildingNotes: cleanProfile.buildingNotes,
        gps: cleanProfile.gps,
        location: cleanProfile.location,
        language: cleanProfile.language,
        cart: cleanProfile.cart,
        referralCode: ownReferralCode,
        ...(cleanReferredBy ? { referredBy: cleanReferredBy } : {}),
        totalOrders: 0,
        totalSpentIqd: 0,
        totalSavingsIqd: 0,
        walletBalance: 0,
        pendingCashback: 0,
        onboardingCompleted: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    // Mirror customer profile to Firestore customers/{uid}
    await setDoc(
      doc(db, 'customers', uid),
      {
        uid,
        fullName: cleanProfile.fullName,
        phone: e164Phone,
        phoneDisplay: cleanProfile.phoneDisplay,
        phoneNormalized: cleanProfile.phoneNormalized,
        whatsappEnabled,
        verificationStatus,
        isVerified,
        whatsappVerified: isVerified,
        whatsappVerifiedAt: isVerified ? serverTimestamp() : null,
        customerLocation: cleanProfile.gps,
        neighborhood: cleanProfile.neighborhoodNote ?? cleanProfile.addressText,
        buildingNote: cleanProfile.buildingNotes,
        receiveWhatsappReceipts: whatsappEnabled,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    ).catch(() => undefined);

    // Publish public-safe referral code lookup doc so friends can validate this customer's code
    if (ownReferralCode.length >= 4) {
      const codeRef = doc(db, 'referralCodes', ownReferralCode);
      getDoc(codeRef)
        .then((codeSnap) => {
          if (!codeSnap.exists()) {
            return setDoc(codeRef, {
              code: ownReferralCode,
              uid,
              createdAt: serverTimestamp(),
            });
          }
        })
        .catch(() => undefined);
    }

    return cleanProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncCartToUserDoc(
  uid: string | null,
  cart: CartItem[],
  hasProfile: boolean
): Promise<void> {
  saveCachedCart(cart);
  if (!uid || !auth.currentUser || !hasProfile) return;

  try {
    const cleanCart = cart.slice(0, 60).map((c) => {
      const addonIds = Array.isArray(c.selectedAddonIds)
        ? c.selectedAddonIds
            .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
            .map((id) => id.trim().slice(0, 60))
            .slice(0, 12)
        : [];
      const note =
        typeof c.kitchenNote === 'string' ? c.kitchenNote.trim().slice(0, 200) : '';
      const selectedSize =
        typeof c.selectedSize === 'string' ? c.selectedSize.trim().slice(0, 40) : '';
      const selectedColor =
        typeof c.selectedColor === 'string' ? c.selectedColor.trim().slice(0, 40) : '';
      const selectedVariant =
        typeof c.selectedVariant === 'string' ? c.selectedVariant.trim().slice(0, 80) : '';
      const selectedOptionLabel =
        typeof c.selectedOptionLabel === 'string'
          ? c.selectedOptionLabel.trim().slice(0, 140)
          : '';
      return {
        productId: c.productId.slice(0, 80),
        quantity: Math.max(1, Math.min(50, Math.floor(c.quantity))),
        ...(selectedSize ? { selectedSize } : {}),
        ...(selectedColor ? { selectedColor } : {}),
        ...(selectedVariant ? { selectedVariant } : {}),
        ...(selectedOptionLabel ? { selectedOptionLabel } : {}),
        ...(addonIds.length > 0 ? { selectedAddonIds: addonIds } : {}),
        ...(note ? { kitchenNote: note } : {}),
      };
    });
    await updateDoc(doc(db, 'users', uid), {
      cart: cleanCart,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    // Non-fatal during offline periods, log structured error for diagnostics
    console.warn('Cart sync deferred:', error instanceof Error ? error.message : error);
  }
}

export async function syncUserFavoritesToFirestore(
  uid: string | null,
  favoriteIds: string[],
  hasProfile: boolean
): Promise<void> {
  const cleanIds = favoriteIds
    .filter((id) => typeof id === 'string' && id.trim().length > 0)
    .map((id) => id.trim().slice(0, 80))
    .slice(0, 200);
  saveCachedFavorites(cleanIds);

  if (!uid || !auth.currentUser || !hasProfile) return;

  try {
    await updateDoc(doc(db, 'users', uid), {
      favoriteIds: cleanIds,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    console.warn(
      'Favorites sync deferred:',
      error instanceof Error ? error.message : error
    );
  }
}

export async function clearCartInFirestore(uid: string | null): Promise<void> {
  clearCachedCartEverywhere();
  const targetUid = uid || auth.currentUser?.uid || null;
  if (!targetUid || !auth.currentUser) return;

  try {
    await setDoc(
      doc(db, 'users', targetUid),
      {
        cart: [],
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (error) {
    console.warn('Firestore cart clear deferred:', error instanceof Error ? error.message : error);
  }
}

// --- Order Placement (Blocked Phone + Hourly Rate Limit + Snapshot) ---

export async function placeCashOnDeliveryOrder(params: {
  uid: string | null;
  profile: UserProfile;
  lines: ResolvedCartLine[];
  settings: StoreSettings;
  departmentId?: OrderDepartmentId;
  cityId?: string;
  zoneId?: string;
  deliverySlot?: DeliverySlotOption;
  landmarkNote?: string;
  whatsappOptIn?: boolean;
  walletUsed?: number;
  cashbackEarned?: number;
  deliveryFeeOverride?: number;
  grossMarginIqd?: number;
  paymentMethod?: 'cod' | 'flex_70_30';
  flexEligibleSubtotalIqd?: number;
  flexExcludedSubtotalIqd?: number;
  flexUpfront70Iqd?: number;
  flexDeferred30Iqd?: number;
  flexSettlePreviousAmountIqd?: number;
  flexCollectNowIqd?: number;
  membershipTierAtOrder?: 'silver' | 'gold' | 'platinum';
  membershipFeeUpgradeTier?: 'gold' | 'platinum' | null;
  membershipFeeIqd?: number;
  clubDiscountIqd?: number;
  clubDeliveryFeeSavedIqd?: number;
  clubTotalSavingsIqd?: number;
  grandTotalOverride?: number;
  warehousePriorityPick?: boolean;
  warehouseMysteryGift?: boolean;
  salaryWeekBonusEligible?: boolean;
  promoCode?: string | null;
  promoCodeType?: 'referral' | 'campaign' | null;
  promoDiscountIqd?: number;
  referrerUid?: string | null;
  hasDaily250Deal?: boolean;
  daily250DealProductId?: string | null;
  containsMembershipCard?: boolean;
  membershipPlanId?: string | null;
  isVipOrder?: boolean;
  membershipCode?: string | null;
  vipDiscountAmount?: number;
  membershipTierId?: MembershipCardTierId | null;
  memberDiscountIqd?: number;
  priorityDispatchLabel?: string | null;
  onOrderIdAllocated?: (orderId: string) => void;
}): Promise<OrderRecord> {
  const { uid, profile, lines, settings } = params;
  const resolvedDept: OrderDepartmentId =
    lines.length > 0
      ? detectOrderDepartmentFromCart(lines)
      : resolveOrderDepartmentId(params.departmentId);

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new OrderGuardError('OFFLINE');
  }
  if (!settings.isStoreOpen) {
    throw new OrderGuardError('STORE_CLOSED');
  }

  const summary = calculateLiveCartSummary(lines, settings);
  if (lines.length === 0 || summary.itemCount === 0) {
    throw new OrderGuardError('EMPTY_CART');
  }
  if (!summary.meetsMinimumOrder) {
    throw new OrderGuardError('BELOW_MINIMUM');
  }

  if (!uid || !auth.currentUser) {
    throw new OrderGuardError('AUTH_REQUIRED');
  }

  // Normalize phone canonically so blockedPhones, rate limits, and order doc always match
  const normalizedPhone = normalizeIraqiPhone(
    profile.phoneNormalized || profile.phoneDisplay
  );
  const canonicalPhone = normalizedPhone.valid
    ? normalizedPhone.phoneNormalized
    : profile.phoneNormalized.trim();
  const canonicalDisplay = normalizedPhone.valid
    ? normalizedPhone.phoneDisplay
    : profile.phoneDisplay.trim();

  // 1. Check blockedPhones/{phoneNormalized}
  const blockedRef = doc(db, 'blockedPhones', canonicalPhone);
  try {
    const blockedSnap = await getDoc(blockedRef);
    if (blockedSnap.exists()) {
      throw new OrderGuardError('PHONE_BLOCKED');
    }
  } catch (error) {
    if (error instanceof OrderGuardError) throw error;
    // If rule denies read, orders create rule will still enforce !exists(blockedPhones)
  }

  // 2. Fetch latest settings/store live so Admin maxOrdersPerHour updates apply immediately
  //    (and setting maxOrdersPerHour to 0 disables rate limiting completely without clearing orderRateLimits)
  let liveMaxOrdersPerHour =
    typeof settings.maxOrdersPerHour === 'number' &&
    Number.isFinite(settings.maxOrdersPerHour)
      ? Math.max(0, Math.floor(settings.maxOrdersPerHour))
      : DEFAULT_STORE_SETTINGS.maxOrdersPerHour;

  try {
    const liveSettingsSnap = await getDoc(doc(db, 'settings', 'store'));
    if (liveSettingsSnap.exists()) {
      const liveData = liveSettingsSnap.data();
      if (liveData.isStoreOpen === false) {
        throw new OrderGuardError('STORE_CLOSED');
      }
      if (
        typeof liveData.maxOrdersPerHour === 'number' &&
        Number.isFinite(liveData.maxOrdersPerHour) &&
        liveData.maxOrdersPerHour >= 0
      ) {
        liveMaxOrdersPerHour = Math.floor(liveData.maxOrdersPerHour);
      }
    }
  } catch (error) {
    if (error instanceof OrderGuardError) throw error;
  }

  const nowMs = Date.now();
  const rateRef = doc(db, 'orderRateLimits', canonicalPhone);
  let activeTimestampsMs: number[] = [];

  if (liveMaxOrdersPerHour > 0) {
    try {
      const rateSnap = await getDoc(rateRef);
      const existingList = rateSnap.exists()
        ? (rateSnap.data().recentOrderTimestamps as unknown[])
        : [];
      const msList = Array.isArray(existingList)
        ? existingList.map(timestampToMs)
        : [];
      const rateCheck = checkHourlyOrderRateLimit(
        msList,
        nowMs,
        liveMaxOrdersPerHour
      );
      if (!rateCheck.allowed) {
        throw new OrderGuardError('RATE_LIMIT_EXCEEDED');
      }
      activeTimestampsMs = rateCheck.activeTimestampsMs;
    } catch (error) {
      if (error instanceof OrderGuardError) throw error;
    }
  }

  const activeUid = auth.currentUser.uid;

  // 3. Build snapshotted order document (prefer sequential settings/orderCounter -> #SM-1001 after reset)
  let orderNumber = generateShortOrderNumber();
  try {
    const counterRef = doc(db, 'settings', 'orderCounter');
    const nextSeq = await runTransaction(db, async (tx) => {
      const snap = await tx.get(counterRef);
      const currentNum =
        snap.exists() && typeof snap.data()?.lastNumber === 'number'
          ? Math.max(ORDER_COUNTER_RESET_VALUE, Math.floor(snap.data().lastNumber))
          : ORDER_COUNTER_RESET_VALUE;
      const nextNum = currentNum + 1;
      tx.set(
        counterRef,
        {
          lastNumber: nextNum,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      return nextNum;
    });
    orderNumber = formatSequentialOrderNumber(nextSeq);
  } catch {
    // Fall back to short random order number if counter transaction is unavailable offline
  }
  const orderId = `${orderNumber.toLowerCase()}_${Date.now()}`;
  const rawCoords = profile.gps ?? profile.location ?? null;
  const cleanGps =
    rawCoords &&
    typeof rawCoords.lat === 'number' &&
    Number.isFinite(rawCoords.lat) &&
    rawCoords.lat >= -90 &&
    rawCoords.lat <= 90 &&
    typeof rawCoords.lng === 'number' &&
    Number.isFinite(rawCoords.lng) &&
    rawCoords.lng >= -180 &&
    rawCoords.lng <= 180
      ? { lat: Number(rawCoords.lat), lng: Number(rawCoords.lng) }
      : null;
  const googleMapsUrl = buildGoogleMapsUrl(cleanGps).slice(0, 240);

  const itemsSnapshot: OrderItemSnapshot[] = lines.slice(0, 60).map((line) => {
    const safeQty = Math.max(1, Math.min(50, Math.floor(Number(line.quantity) || 1)));
    const safeOurPrice = Math.max(1, Math.round(Number(line.product.ourPrice) || 1));
    const rawRefPrice =
      typeof line.product.referencePrice === 'number' && line.product.referencePrice > 0
        ? line.product.referencePrice
        : line.product.marketPrice;
    const safeMarketPrice = Math.max(
      0,
      Math.round(Number(rawRefPrice) || safeOurPrice)
    );
    const safeLineTotal = Math.max(1, Math.round(Number(line.lineTotal) || safeOurPrice * safeQty));
    const itemCode = resolveProductItemCode(line.product).slice(0, 40);
    const safeImageUrl =
      typeof line.product.imageUrl === 'string' &&
      line.product.imageUrl.trim().length > 0 &&
      line.product.imageUrl.length <= 60000
        ? line.product.imageUrl.trim()
        : '';
    return {
      productId: String(line.product.id || 'item').slice(0, 80),
      itemCode,
      ...(safeImageUrl ? { imageUrl: safeImageUrl } : {}),
      nameKu: String(line.product.nameKu || line.product.nameEn || 'کاڵا').slice(0, 120),
      nameAr: String(line.product.nameAr || line.product.nameEn || 'منتج').slice(0, 120),
      nameEn: String(line.product.nameEn || line.product.nameKu || 'Item').slice(0, 120),
      size: String(line.product.size || '1 pc').slice(0, 40),
      quantity: safeQty,
      ourPrice: safeOurPrice,
      marketPrice: safeMarketPrice,
      lineTotal: safeLineTotal,
      ...(line.product.restaurantName
        ? { restaurantName: line.product.restaurantName.trim().slice(0, 100) }
        : {}),
      ...(line.product.brand
        ? { brand: line.product.brand.trim().slice(0, 80) }
        : {}),
      ...(line.product.warranty
        ? { warranty: line.product.warranty.trim().slice(0, 80) }
        : {}),
      ...(line.selectedSize
        ? { selectedSize: line.selectedSize.trim().slice(0, 40) }
        : {}),
      ...(line.selectedColor
        ? { selectedColor: line.selectedColor.trim().slice(0, 40) }
        : {}),
      ...(line.selectedVariant
        ? { selectedVariant: line.selectedVariant.trim().slice(0, 80) }
        : {}),
      ...(line.selectedOptionLabel
        ? { selectedOptionLabel: line.selectedOptionLabel.trim().slice(0, 140) }
        : {}),
      ...(line.selectedAddons && line.selectedAddons.length > 0
        ? { selectedAddons: line.selectedAddons.slice(0, 12) }
        : {}),
      ...(line.kitchenNote && line.kitchenNote.trim()
        ? { kitchenNote: line.kitchenNote.trim().slice(0, 200) }
        : {}),
      ...(line.product.isFragile ? { isFragile: true } : {}),
    };
  });

  const customerLanguage: Language =
    profile.language === 'ku' || profile.language === 'ar' || profile.language === 'en'
      ? profile.language
      : 'ku';

  const safeSubtotal = Math.max(
    1,
    Math.min(50000000, Math.round(Number.isFinite(summary.subtotal) ? summary.subtotal : 1))
  );
  const safeTotalSavings = Math.max(
    0,
    Math.min(50000000, Math.round(Number.isFinite(summary.totalSavings) ? summary.totalSavings : 0))
  );
  const effectiveDeliveryFee =
    typeof params.deliveryFeeOverride === 'number' && Number.isFinite(params.deliveryFeeOverride)
      ? Math.max(0, Math.min(500000, Math.round(params.deliveryFeeOverride)))
      : Math.max(0, Math.min(500000, Math.round(Number.isFinite(summary.deliveryFee) ? summary.deliveryFee : 0)));
  const safeClubDiscount =
    typeof params.clubDiscountIqd === 'number' && Number.isFinite(params.clubDiscountIqd)
      ? Math.max(0, Math.min(safeSubtotal, Math.round(params.clubDiscountIqd)))
      : 0;
  const safeMembershipFee =
    typeof params.membershipFeeIqd === 'number' && Number.isFinite(params.membershipFeeIqd)
      ? Math.max(0, Math.min(250000, Math.round(params.membershipFeeIqd)))
      : 0;
  const safeMembershipUpgradeTier =
    params.membershipFeeUpgradeTier === 'gold' || params.membershipFeeUpgradeTier === 'platinum'
      ? params.membershipFeeUpgradeTier
      : null;
  const safeClubDeliverySaved =
    typeof params.clubDeliveryFeeSavedIqd === 'number' && Number.isFinite(params.clubDeliveryFeeSavedIqd)
      ? Math.max(0, Math.min(50000, Math.round(params.clubDeliveryFeeSavedIqd)))
      : 0;
  const safeMembershipTierAtOrder = normalizeMembershipTier(
    params.membershipTierAtOrder ?? profile.membershipTier
  );
  const rawPromoInput = params.promoCode || profile.referredByPromoCode || '';
  const safePromoCode = rawPromoInput ? normalizePromoCode(rawPromoInput) : '';
  const safePromoCodeType: 'referral' | 'campaign' | null =
    safePromoCode.length >= 3 &&
    (params.promoCodeType === 'referral' || params.promoCodeType === 'campaign')
      ? params.promoCodeType
      : null;
  const safePromoDiscount =
    safePromoCodeType &&
    typeof params.promoDiscountIqd === 'number' &&
    Number.isFinite(params.promoDiscountIqd)
      ? Math.max(0, Math.min(safeSubtotal, Math.round(params.promoDiscountIqd)))
      : 0;
  const safeReferrerUid =
    safePromoCodeType === 'referral' &&
    typeof params.referrerUid === 'string' &&
    params.referrerUid.trim().length > 0 &&
    params.referrerUid.trim() !== activeUid
      ? params.referrerUid.trim().slice(0, 128)
      : null;
  const safeHasDaily250Deal = Boolean(params.hasDaily250Deal);
  const safeDaily250DealProductId =
    safeHasDaily250Deal &&
    typeof params.daily250DealProductId === 'string' &&
    params.daily250DealProductId.trim().length > 0
      ? params.daily250DealProductId.trim().slice(0, 80)
      : null;
  const safeVipDiscount =
    typeof params.vipDiscountAmount === 'number' &&
    Number.isFinite(params.vipDiscountAmount)
      ? Math.max(0, Math.min(safeSubtotal, Math.round(params.vipDiscountAmount)))
      : typeof params.memberDiscountIqd === 'number' &&
          Number.isFinite(params.memberDiscountIqd)
        ? Math.max(0, Math.min(safeSubtotal, Math.round(params.memberDiscountIqd)))
        : 0;
  const safeMembershipTierId: MembershipCardTierId | null =
    params.membershipTierId === 'silver' ||
    params.membershipTierId === 'gold' ||
    params.membershipTierId === 'platinum' ||
    params.membershipTierId === 'vip'
      ? params.membershipTierId
      : null;
  const safePriorityDispatchLabel =
    typeof params.priorityDispatchLabel === 'string' &&
    params.priorityDispatchLabel.trim().length > 0
      ? params.priorityDispatchLabel.trim().slice(0, 40)
      : null;
  const safeContainsMembershipCard = Boolean(params.containsMembershipCard);
  const safeMembershipPlanId =
    safeContainsMembershipCard &&
    typeof params.membershipPlanId === 'string' &&
    params.membershipPlanId.trim().length > 0
      ? params.membershipPlanId.trim().slice(0, 60)
      : null;
  const safeIsVipOrder = Boolean(params.isVipOrder || safeMembershipTierId);
  const safeMembershipCode =
    safeIsVipOrder &&
    typeof params.membershipCode === 'string' &&
    params.membershipCode.trim().length > 0
      ? params.membershipCode.trim().toUpperCase().slice(0, 32)
      : null;
  const rawComputedGrandTotal = Math.max(
    0,
    safeSubtotal -
      safeClubDiscount -
      safePromoDiscount -
      safeVipDiscount +
      effectiveDeliveryFee +
      safeMembershipFee
  );
  const effectiveGrandTotal =
    typeof params.grandTotalOverride === 'number' &&
    Number.isFinite(params.grandTotalOverride) &&
    params.grandTotalOverride >= 0 &&
    params.grandTotalOverride <= rawComputedGrandTotal + 250
      ? Math.round(params.grandTotalOverride)
      : rawComputedGrandTotal;
  const rawWalletUsed =
    typeof params.walletUsed === 'number' && Number.isFinite(params.walletUsed)
      ? params.walletUsed
      : 0;
  const rawWalletBal =
    typeof profile.walletBalance === 'number' && Number.isFinite(profile.walletBalance)
      ? profile.walletBalance
      : 0;
  const effectiveWalletUsed = Math.max(
    0,
    Math.min(
      Math.round(rawWalletUsed),
      Math.max(0, Math.round(rawWalletBal)),
      effectiveGrandTotal
    )
  );
  const safeClubTotalSavings =
    typeof params.clubTotalSavingsIqd === 'number' && Number.isFinite(params.clubTotalSavingsIqd)
      ? Math.max(0, Math.min(5000000, Math.round(params.clubTotalSavingsIqd)))
      : safeClubDiscount + safeClubDeliverySaved + effectiveWalletUsed;
  const effectiveCodTotal = Math.max(0, effectiveGrandTotal - effectiveWalletUsed);
  const resolvedPaymentMethod: 'cod' | 'flex_70_30' =
    params.paymentMethod === 'flex_70_30' ? 'flex_70_30' : 'cod';
  const safeFlexDeferred30 =
    resolvedPaymentMethod === 'flex_70_30' &&
    typeof params.flexDeferred30Iqd === 'number' &&
    Number.isFinite(params.flexDeferred30Iqd)
      ? Math.max(0, Math.min(effectiveCodTotal, Math.round(params.flexDeferred30Iqd)))
      : 0;
  const safeFlexSettlePrev =
    typeof params.flexSettlePreviousAmountIqd === 'number' &&
    Number.isFinite(params.flexSettlePreviousAmountIqd)
      ? Math.max(0, Math.min(5000000, Math.round(params.flexSettlePreviousAmountIqd)))
      : 0;
  const safeFlexEligibleSubtotal =
    typeof params.flexEligibleSubtotalIqd === 'number' &&
    Number.isFinite(params.flexEligibleSubtotalIqd)
      ? Math.max(0, Math.min(safeSubtotal, Math.round(params.flexEligibleSubtotalIqd)))
      : safeSubtotal;
  const safeFlexExcludedSubtotal =
    typeof params.flexExcludedSubtotalIqd === 'number' &&
    Number.isFinite(params.flexExcludedSubtotalIqd)
      ? Math.max(0, Math.min(safeSubtotal, Math.round(params.flexExcludedSubtotalIqd)))
      : 0;
  const safeFlexUpfront70 =
    typeof params.flexUpfront70Iqd === 'number' && Number.isFinite(params.flexUpfront70Iqd)
      ? Math.max(0, Math.min(effectiveGrandTotal, Math.round(params.flexUpfront70Iqd)))
      : Math.max(0, safeFlexEligibleSubtotal - safeFlexDeferred30);
  const safeFlexCollectNow =
    typeof params.flexCollectNowIqd === 'number' && Number.isFinite(params.flexCollectNowIqd)
      ? Math.max(0, Math.min(55000000, Math.round(params.flexCollectNowIqd)))
      : Math.max(0, effectiveCodTotal - safeFlexDeferred30 + safeFlexSettlePrev);
  const hasFlexFields =
    resolvedPaymentMethod === 'flex_70_30' || safeFlexDeferred30 > 0 || safeFlexSettlePrev > 0;
  const rawCashback =
    typeof params.cashbackEarned === 'number' && Number.isFinite(params.cashbackEarned)
      ? params.cashbackEarned
      : 0;
  const effectiveCashbackEarned = Math.max(0, Math.min(100000, Math.round(rawCashback)));
  const rawMargin =
    typeof params.grossMarginIqd === 'number' && Number.isFinite(params.grossMarginIqd)
      ? params.grossMarginIqd
      : safeSubtotal * 0.2;
  const effectiveGrossMargin = Math.max(0, Math.min(50000000, Math.round(rawMargin)));
  const resolvedCityId = (params.cityId || profile.cityId || APP_CONFIG.defaultCityId).trim().slice(0, 40) || APP_CONFIG.defaultCityId;
  const resolvedZoneId = (params.zoneId || profile.zoneId || APP_CONFIG.defaultZoneId).trim().slice(0, 40) || APP_CONFIG.defaultZoneId;
  const resolvedSlot: DeliverySlotOption =
    typeof params.deliverySlot === 'string' && params.deliverySlot.trim()
      ? (params.deliverySlot.trim().slice(0, 40) as DeliverySlotOption)
      : 'express-45m';
  const resolvedLandmark = (params.landmarkNote || '').trim().slice(0, 200);
  const resolvedWhatsappOptIn = Boolean(params.whatsappOptIn ?? profile.whatsappOptIn);

  const rawCustomerName = (profile.fullName || profile.name || '').trim().slice(0, 100);
  const cleanCustomerName = rawCustomerName.length >= 2 ? rawCustomerName : 'Customer';
  const cleanPhoneDisplay = (canonicalDisplay || canonicalPhone).trim().slice(0, 24);
  const cleanAddressText =
    (profile.addressText || profile.neighborhoodNote || '').trim().slice(0, 240) || 'Erbil';
  const cleanBuildingNotes = (profile.buildingNotes || '').trim().slice(0, 200);

  const orderPath = `orders/${orderId}`;
  params.onOrderIdAllocated?.(orderId);
  try {
    await setDoc(doc(db, 'orders', orderId), {
      orderNumber,
      orderCode: orderNumber,
      userId: activeUid,
      customerName: cleanCustomerName,
      phoneDisplay: cleanPhoneDisplay,
      phoneNormalized: canonicalPhone,
      addressText: cleanAddressText,
      buildingNotes: cleanBuildingNotes,
      gps: cleanGps,
      googleMapsUrl,
      items: itemsSnapshot,
      subtotal: safeSubtotal,
      totalSavings: safeTotalSavings,
      deliveryFee: effectiveDeliveryFee,
      grandTotal: effectiveGrandTotal,
      status: 'New',
      departmentId: resolvedDept,
      customerLanguage,
      cityId: resolvedCityId,
      zoneId: resolvedZoneId,
      deliverySlot: resolvedSlot,
      ...(resolvedLandmark ? { landmarkNote: resolvedLandmark } : {}),
      whatsappOptIn: resolvedWhatsappOptIn,
      walletUsed: effectiveWalletUsed,
      cashbackEarned: effectiveCashbackEarned,
      codTotal: hasFlexFields ? Math.min(effectiveGrandTotal, Math.max(0, effectiveCodTotal - safeFlexDeferred30)) : effectiveCodTotal,
      paymentMethod: resolvedPaymentMethod,
      ...(hasFlexFields
        ? {
            flexEligibleSubtotalIqd: safeFlexEligibleSubtotal,
            flexExcludedSubtotalIqd: safeFlexExcludedSubtotal,
            flexUpfront70Iqd: safeFlexUpfront70,
            flexDeferred30Iqd: safeFlexDeferred30,
            flexSettlePreviousAmountIqd: safeFlexSettlePrev,
            flexCollectNowIqd: safeFlexCollectNow,
            flexLedgerSynced: false,
          }
        : {}),
      grossMarginIqd: effectiveGrossMargin,
      membershipTierAtOrder: safeMembershipTierAtOrder,
      ...(safeMembershipUpgradeTier
        ? {
            membershipFeeUpgradeTier: safeMembershipUpgradeTier,
            membershipFeeIqd: safeMembershipFee,
          }
        : {}),
      ...(safeClubDiscount > 0 ? { clubDiscountIqd: safeClubDiscount } : {}),
      ...(safeClubDeliverySaved > 0 ? { clubDeliveryFeeSavedIqd: safeClubDeliverySaved } : {}),
      ...(safeClubTotalSavings > 0 ? { clubTotalSavingsIqd: safeClubTotalSavings } : {}),
      ...(params.warehousePriorityPick ? { warehousePriorityPick: true } : {}),
      ...(params.warehouseMysteryGift ? { warehouseMysteryGift: true } : {}),
      ...(params.salaryWeekBonusEligible ? { salaryWeekBonusEligible: true } : {}),
      ...(safePromoCode.length >= 2
        ? {
            promoCode: safePromoCode,
            ...(safePromoCodeType ? { promoCodeType: safePromoCodeType } : {}),
            ...(safePromoDiscount > 0 ? { promoDiscountIqd: safePromoDiscount } : {}),
          }
        : {}),
      ...(safeReferrerUid
        ? {
            referrerUid: safeReferrerUid,
            referralRewardSettled: false,
          }
        : {}),
      ...(safeHasDaily250Deal
        ? {
            hasDaily250Deal: true,
            ...(safeDaily250DealProductId
              ? { daily250DealProductId: safeDaily250DealProductId }
              : {}),
          }
        : {}),
      ...(safeContainsMembershipCard
        ? {
            containsMembershipCard: true,
            ...(safeMembershipPlanId
              ? { membershipPlanId: safeMembershipPlanId }
              : {}),
          }
        : {}),
      ...(safeIsVipOrder
        ? {
            isVipOrder: true,
            ...(safeMembershipTierId ? { membershipTierId: safeMembershipTierId } : {}),
            ...(safeMembershipCode ? { membershipCode: safeMembershipCode } : {}),
            ...(safeVipDiscount > 0
              ? { vipDiscountAmount: safeVipDiscount, memberDiscountIqd: safeVipDiscount }
              : {}),
            ...(safePriorityDispatchLabel
              ? { priorityDispatchLabel: safePriorityDispatchLabel }
              : {}),
          }
        : {}),
      clubRewardsSettled: false,
      cashbackCredited: false,
      walletRefunded: false,
      customerStatsSynced: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes('permission-denied') || msg.includes('Missing or insufficient permissions')) {
      handleFirestoreError(error, OperationType.CREATE, orderPath);
    }
    handleFirestoreError(error, OperationType.CREATE, orderPath);
  }

  // 4. Reserve redeemed Cash Bank balance using FIFO expiry order & add pendingCashback on users/{uid}
  if (effectiveWalletUsed > 0 || effectiveCashbackEarned > 0 || resolvedWhatsappOptIn) {
    try {
      const effectiveEntries = getEffectiveWalletEntries(profile, nowMs);
      const fifoResult =
        effectiveWalletUsed > 0
          ? applyFifoWalletDeduction(effectiveEntries, effectiveWalletUsed, nowMs)
          : null;
      const nextWalletEntries = fifoResult
        ? pruneWalletEntriesForStorage(fifoResult.updatedEntries, nowMs)
        : undefined;
      const nextWalletBalance = fifoResult
        ? fifoResult.newAvailableBalanceIqd
        : Math.max(0, Math.round((profile.walletBalance ?? 0) - effectiveWalletUsed));
      const nextPendingCashback = Math.max(
        0,
        Math.round((profile.pendingCashback ?? 0) + effectiveCashbackEarned)
      );
      await updateDoc(doc(db, 'users', activeUid), {
        walletBalance: nextWalletBalance,
        ...(nextWalletEntries ? { walletEntries: nextWalletEntries } : {}),
        pendingCashback: nextPendingCashback,
        whatsappOptIn: resolvedWhatsappOptIn,
        cityId: resolvedCityId,
        zoneId: resolvedZoneId,
        updatedAt: serverTimestamp(),
      });
      if (resolvedWhatsappOptIn) {
        await setDoc(
          doc(db, 'whatsappOptins', activeUid),
          {
            uid: activeUid,
            phoneNormalized: canonicalPhone,
            language: customerLanguage,
            optedIn: true,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      }
    } catch (err) {
      console.warn('Wallet reservation / opt-in sync skipped:', err);
    }
  }

  // 5. Update orderRateLimits/{phoneNormalized} only when hourly rate limiting is enabled
  if (liveMaxOrdersPerHour > 0) {
    try {
      const nextTimestamps = [
        ...activeTimestampsMs.map((ms) => Timestamp.fromMillis(ms)),
        Timestamp.now(),
      ].slice(-20);
      await setDoc(rateRef, {
        recentOrderTimestamps: nextTimestamps,
      });
    } catch (err) {
      console.warn('Rate limit record update skipped:', err);
    }
  }

  // 6. Clear cart in users/{uid} and localStorage strictly AFTER order document is written
  await clearCartInFirestore(activeUid);

  const createdOrderRecord: OrderRecord = {
    id: orderId,
    orderNumber,
    orderCode: orderNumber,
    userId: activeUid,
    customerName: cleanCustomerName,
    phoneDisplay: cleanPhoneDisplay,
    phoneNormalized: canonicalPhone,
    addressText: cleanAddressText,
    buildingNotes: cleanBuildingNotes,
    gps: cleanGps,
    googleMapsUrl,
    items: itemsSnapshot,
    subtotal: safeSubtotal,
    totalSavings: safeTotalSavings,
    deliveryFee: effectiveDeliveryFee,
    grandTotal: effectiveGrandTotal,
    status: 'New',
    departmentId: resolvedDept,
    customerLanguage,
    cityId: resolvedCityId,
    zoneId: resolvedZoneId,
    deliverySlot: resolvedSlot,
    ...(resolvedLandmark ? { landmarkNote: resolvedLandmark } : {}),
    whatsappOptIn: resolvedWhatsappOptIn,
    walletUsed: effectiveWalletUsed,
    cashbackEarned: effectiveCashbackEarned,
    codTotal: hasFlexFields ? Math.min(effectiveGrandTotal, Math.max(0, effectiveCodTotal - safeFlexDeferred30)) : effectiveCodTotal,
    paymentMethod: resolvedPaymentMethod,
    ...(hasFlexFields
      ? {
          flexEligibleSubtotalIqd: safeFlexEligibleSubtotal,
          flexExcludedSubtotalIqd: safeFlexExcludedSubtotal,
          flexUpfront70Iqd: safeFlexUpfront70,
          flexDeferred30Iqd: safeFlexDeferred30,
          flexSettlePreviousAmountIqd: safeFlexSettlePrev,
          flexCollectNowIqd: safeFlexCollectNow,
          flexLedgerSynced: false,
        }
      : {}),
    grossMarginIqd: effectiveGrossMargin,
    membershipTierAtOrder: safeMembershipTierAtOrder,
    ...(safeMembershipUpgradeTier
      ? {
          membershipFeeUpgradeTier: safeMembershipUpgradeTier,
          membershipFeeIqd: safeMembershipFee,
        }
      : {}),
    ...(safeClubDiscount > 0 ? { clubDiscountIqd: safeClubDiscount } : {}),
    ...(safeClubDeliverySaved > 0 ? { clubDeliveryFeeSavedIqd: safeClubDeliverySaved } : {}),
    ...(safeClubTotalSavings > 0 ? { clubTotalSavingsIqd: safeClubTotalSavings } : {}),
    ...(params.warehousePriorityPick ? { warehousePriorityPick: true } : {}),
    ...(params.warehouseMysteryGift ? { warehouseMysteryGift: true } : {}),
    ...(params.salaryWeekBonusEligible ? { salaryWeekBonusEligible: true } : {}),
    ...(safePromoCode.length >= 2
      ? {
          promoCode: safePromoCode,
          ...(safePromoCodeType ? { promoCodeType: safePromoCodeType } : {}),
          ...(safePromoDiscount > 0 ? { promoDiscountIqd: safePromoDiscount } : {}),
        }
      : {}),
    ...(safeReferrerUid
      ? {
          referrerUid: safeReferrerUid,
          referralRewardSettled: false,
        }
      : {}),
    ...(safeHasDaily250Deal
      ? {
          hasDaily250Deal: true,
          ...(safeDaily250DealProductId
            ? { daily250DealProductId: safeDaily250DealProductId }
            : {}),
        }
      : {}),
    ...(safeContainsMembershipCard
      ? {
          containsMembershipCard: true,
          ...(safeMembershipPlanId
            ? { membershipPlanId: safeMembershipPlanId }
            : {}),
        }
      : {}),
    ...(safeIsVipOrder
      ? {
          isVipOrder: true,
          ...(safeMembershipTierId ? { membershipTierId: safeMembershipTierId } : {}),
          ...(safeMembershipCode ? { membershipCode: safeMembershipCode } : {}),
          ...(safeVipDiscount > 0
            ? { vipDiscountAmount: safeVipDiscount, memberDiscountIqd: safeVipDiscount }
            : {}),
          ...(safePriorityDispatchLabel
            ? { priorityDispatchLabel: safePriorityDispatchLabel }
            : {}),
        }
      : {}),
    clubRewardsSettled: false,
    cashbackCredited: false,
    walletRefunded: false,
    createdAtMs: nowMs,
    updatedAtMs: nowMs,
  };

  // 7. Record pending 3,000 IQD referral reward or increment campaign promo counter (non-blocking)
  if (safePromoCodeType === 'referral' && safeReferrerUid && safePromoCode) {
    void recordPendingReferralForOrder({
      order: createdOrderRecord,
      referrerUid: safeReferrerUid,
      referrerCode: safePromoCode,
    });
  } else if (safePromoCodeType === 'campaign' && safePromoCode) {
    void incrementPromoCodeUseCount(safePromoCode);
  }

  return createdOrderRecord;
}

// --- Real-Time Customer Orders Subscription ---

function mapOrderDoc(docSnap: QueryDocumentSnapshot<DocumentData>): OrderRecord {
  const d = docSnap.data();
  const mappedLanguage: Language | undefined =
    d.customerLanguage === 'ku' ||
    d.customerLanguage === 'ar' ||
    d.customerLanguage === 'en'
      ? d.customerLanguage
      : undefined;
  return {
    id: docSnap.id,
    orderNumber: String(d.orderNumber || docSnap.id),
    userId: String(d.userId || ''),
    customerName: String(d.customerName || ''),
    phoneDisplay: String(d.phoneDisplay || ''),
    phoneNormalized: String(d.phoneNormalized || ''),
    addressText: String(d.addressText || ''),
    buildingNotes: String(d.buildingNotes || ''),
    gps:
      d.gps && typeof d.gps.lat === 'number' && typeof d.gps.lng === 'number'
        ? { lat: d.gps.lat, lng: d.gps.lng }
        : null,
    googleMapsUrl: String(d.googleMapsUrl || ''),
    items: Array.isArray(d.items) ? d.items : [],
    subtotal: Number(d.subtotal || 0),
    totalSavings: Number(d.totalSavings || 0),
    deliveryFee: Number(d.deliveryFee || 0),
    grandTotal: Number(d.grandTotal || 0),
    status: d.status || 'New',
    departmentId: resolveOrderDepartmentId(d.departmentId),
    ...(mappedLanguage ? { customerLanguage: mappedLanguage } : {}),
    ...(typeof d.cityId === 'string' && d.cityId.trim() ? { cityId: d.cityId } : {}),
    ...(typeof d.zoneId === 'string' && d.zoneId.trim() ? { zoneId: d.zoneId } : {}),
    ...(typeof d.deliverySlot === 'string' ? { deliverySlot: d.deliverySlot as DeliverySlotOption } : {}),
    ...(typeof d.landmarkNote === 'string' && d.landmarkNote.trim() ? { landmarkNote: d.landmarkNote } : {}),
    ...(typeof d.whatsappOptIn === 'boolean' ? { whatsappOptIn: d.whatsappOptIn } : {}),
    ...(typeof d.walletUsed === 'number' ? { walletUsed: Math.max(0, Math.round(d.walletUsed)) } : {}),
    ...(typeof d.cashbackEarned === 'number' ? { cashbackEarned: Math.max(0, Math.round(d.cashbackEarned)) } : {}),
    ...(typeof d.codTotal === 'number' ? { codTotal: Math.max(0, Math.round(d.codTotal)) } : {}),
    ...(d.paymentMethod === 'flex_70_30' || d.paymentMethod === 'cod'
      ? { paymentMethod: d.paymentMethod }
      : {}),
    ...(typeof d.flexEligibleSubtotalIqd === 'number'
      ? { flexEligibleSubtotalIqd: Math.max(0, Math.round(d.flexEligibleSubtotalIqd)) }
      : {}),
    ...(typeof d.flexExcludedSubtotalIqd === 'number'
      ? { flexExcludedSubtotalIqd: Math.max(0, Math.round(d.flexExcludedSubtotalIqd)) }
      : {}),
    ...(typeof d.flexUpfront70Iqd === 'number'
      ? { flexUpfront70Iqd: Math.max(0, Math.round(d.flexUpfront70Iqd)) }
      : {}),
    ...(typeof d.flexDeferred30Iqd === 'number'
      ? { flexDeferred30Iqd: Math.max(0, Math.round(d.flexDeferred30Iqd)) }
      : {}),
    ...(typeof d.flexSettlePreviousAmountIqd === 'number'
      ? { flexSettlePreviousAmountIqd: Math.max(0, Math.round(d.flexSettlePreviousAmountIqd)) }
      : {}),
    ...(typeof d.flexCollectNowIqd === 'number'
      ? { flexCollectNowIqd: Math.max(0, Math.round(d.flexCollectNowIqd)) }
      : {}),
    ...(typeof d.flexLedgerSynced === 'boolean' ? { flexLedgerSynced: d.flexLedgerSynced } : {}),
    ...(typeof d.flexUpfrontCollectedIqd === 'number'
      ? { flexUpfrontCollectedIqd: Math.max(0, Math.round(d.flexUpfrontCollectedIqd)) }
      : {}),
    ...(typeof d.grossMarginIqd === 'number' ? { grossMarginIqd: Math.max(0, Math.round(d.grossMarginIqd)) } : {}),
    ...(d.membershipTierAtOrder === 'silver' ||
    d.membershipTierAtOrder === 'gold' ||
    d.membershipTierAtOrder === 'platinum'
      ? { membershipTierAtOrder: d.membershipTierAtOrder }
      : {}),
    ...(d.membershipFeeUpgradeTier === 'gold' || d.membershipFeeUpgradeTier === 'platinum'
      ? { membershipFeeUpgradeTier: d.membershipFeeUpgradeTier }
      : {}),
    ...(typeof d.membershipFeeIqd === 'number' ? { membershipFeeIqd: Math.max(0, Math.round(d.membershipFeeIqd)) } : {}),
    ...(typeof d.clubDiscountIqd === 'number' ? { clubDiscountIqd: Math.max(0, Math.round(d.clubDiscountIqd)) } : {}),
    ...(typeof d.clubDeliveryFeeSavedIqd === 'number'
      ? { clubDeliveryFeeSavedIqd: Math.max(0, Math.round(d.clubDeliveryFeeSavedIqd)) }
      : {}),
    ...(typeof d.clubTotalSavingsIqd === 'number'
      ? { clubTotalSavingsIqd: Math.max(0, Math.round(d.clubTotalSavingsIqd)) }
      : {}),
    ...(typeof d.warehousePriorityPick === 'boolean' ? { warehousePriorityPick: d.warehousePriorityPick } : {}),
    ...(typeof d.warehouseMysteryGift === 'boolean' ? { warehouseMysteryGift: d.warehouseMysteryGift } : {}),
    ...(typeof d.salaryWeekBonusEligible === 'boolean'
      ? { salaryWeekBonusEligible: d.salaryWeekBonusEligible }
      : {}),
    ...(typeof d.clubRewardsSettled === 'boolean' ? { clubRewardsSettled: d.clubRewardsSettled } : {}),
    ...(typeof d.promoCode === 'string' && d.promoCode.trim() ? { promoCode: d.promoCode.trim() } : {}),
    ...(d.promoCodeType === 'referral' || d.promoCodeType === 'campaign'
      ? { promoCodeType: d.promoCodeType }
      : {}),
    ...(typeof d.promoDiscountIqd === 'number'
      ? { promoDiscountIqd: Math.max(0, Math.round(d.promoDiscountIqd)) }
      : {}),
    ...(typeof d.referrerUid === 'string' && d.referrerUid.trim()
      ? { referrerUid: d.referrerUid.trim() }
      : {}),
    ...(typeof d.referralRewardSettled === 'boolean'
      ? { referralRewardSettled: d.referralRewardSettled }
      : {}),
    ...(typeof d.hasDaily250Deal === 'boolean' ? { hasDaily250Deal: d.hasDaily250Deal } : {}),
    ...(typeof d.daily250DealProductId === 'string' && d.daily250DealProductId.trim()
      ? { daily250DealProductId: d.daily250DealProductId.trim() }
      : {}),
    ...(typeof d.containsMembershipCard === 'boolean'
      ? { containsMembershipCard: d.containsMembershipCard }
      : {}),
    ...(typeof d.membershipPlanId === 'string' && d.membershipPlanId.trim()
      ? { membershipPlanId: d.membershipPlanId.trim() }
      : {}),
    ...(typeof d.isVipOrder === 'boolean' ? { isVipOrder: d.isVipOrder } : {}),
    ...(d.membershipTierId === 'silver' ||
    d.membershipTierId === 'gold' ||
    d.membershipTierId === 'platinum' ||
    d.membershipTierId === 'vip'
      ? { membershipTierId: d.membershipTierId }
      : {}),
    ...(typeof d.membershipCode === 'string' && d.membershipCode.trim()
      ? { membershipCode: d.membershipCode.trim() }
      : {}),
    ...(typeof d.vipDiscountAmount === 'number'
      ? { vipDiscountAmount: Math.max(0, Math.round(d.vipDiscountAmount)) }
      : {}),
    ...(typeof d.memberDiscountIqd === 'number'
      ? { memberDiscountIqd: Math.max(0, Math.round(d.memberDiscountIqd)) }
      : {}),
    ...(typeof d.priorityDispatchLabel === 'string' && d.priorityDispatchLabel.trim()
      ? { priorityDispatchLabel: d.priorityDispatchLabel.trim() }
      : {}),
    ...(typeof d.cashbackCredited === 'boolean' ? { cashbackCredited: d.cashbackCredited } : {}),
    ...(typeof d.walletRefunded === 'boolean' ? { walletRefunded: d.walletRefunded } : {}),
    ...(typeof d.driverName === 'string' && d.driverName.trim() ? { driverName: d.driverName } : {}),
    ...(typeof d.driverPhone === 'string' && d.driverPhone.trim() ? { driverPhone: d.driverPhone } : {}),
    ...(d.location && typeof d.location.lat === 'number' && typeof d.location.lng === 'number'
      ? { location: { lat: d.location.lat, lng: d.location.lng } }
      : {}),
    ...(typeof d.assignedDriverId === 'string' && d.assignedDriverId.trim()
      ? { assignedDriverId: d.assignedDriverId }
      : {}),
    ...(d.pickedUpAt ? { pickedUpAtMs: timestampToMs(d.pickedUpAt) } : {}),
    ...(typeof d.estimatedDeliveryMinutes === 'number' && Number.isFinite(d.estimatedDeliveryMinutes)
      ? { estimatedDeliveryMinutes: Math.max(1, Math.round(d.estimatedDeliveryMinutes)) }
      : {}),
    ...(typeof d.estimatedArrivalAt === 'number' && Number.isFinite(d.estimatedArrivalAt)
      ? { estimatedArrivalAt: Math.round(d.estimatedArrivalAt) }
      : {}),
    ...(typeof d.liveDistanceKm === 'number' && Number.isFinite(d.liveDistanceKm) && d.liveDistanceKm >= 0
      ? { liveDistanceKm: Number(d.liveDistanceKm.toFixed(2)) }
      : {}),
    ...(typeof d.liveEtaMinutes === 'number' && Number.isFinite(d.liveEtaMinutes) && d.liveEtaMinutes >= 1
      ? { liveEtaMinutes: Math.max(1, Math.round(d.liveEtaMinutes)) }
      : {}),
    ...(d.driverLocation &&
    typeof d.driverLocation.lat === 'number' &&
    typeof d.driverLocation.lng === 'number'
      ? {
          driverLocation: {
            lat: d.driverLocation.lat,
            lng: d.driverLocation.lng,
            heading:
              typeof d.driverLocation.heading === 'number' &&
              Number.isFinite(d.driverLocation.heading)
                ? d.driverLocation.heading
                : 0,
            updatedAt:
              typeof d.driverLocation.updatedAt === 'number' &&
              Number.isFinite(d.driverLocation.updatedAt)
                ? d.driverLocation.updatedAt
                : Date.now(),
          },
        }
      : {}),
    ...(d.packingStartedAt ? { packingStartedAtMs: timestampToMs(d.packingStartedAt) } : {}),
    ...(d.packingCompletedAt ? { packingCompletedAtMs: timestampToMs(d.packingCompletedAt) } : {}),
    ...(typeof d.packingDurationSeconds === 'number' && Number.isFinite(d.packingDurationSeconds)
      ? { packingDurationSeconds: Math.max(0, Math.round(d.packingDurationSeconds)) }
      : {}),
    ...(typeof d.packingDurationMinutes === 'number' && Number.isFinite(d.packingDurationMinutes)
      ? { packingDurationMinutes: Math.max(0, Number(d.packingDurationMinutes)) }
      : {}),
    ...(typeof d.packedById === 'string' && d.packedById.trim()
      ? { packedById: d.packedById.trim() }
      : {}),
    ...(typeof d.packedByName === 'string' && d.packedByName.trim()
      ? { packedByName: d.packedByName.trim() }
      : {}),
    ...(Array.isArray(d.collectedProductIds)
      ? {
          collectedProductIds: d.collectedProductIds
            .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
            .slice(0, 100),
        }
      : {}),
    createdAtMs: timestampToMs(d.createdAt),
    updatedAtMs: timestampToMs(d.updatedAt),
  };
}

export function subscribeToCustomerOrders(
  userId: string,
  onOrders: (orders: OrderRecord[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = 'orders';
  if (!auth.currentUser || auth.currentUser.uid !== userId) {
    onOrders([]);
    return () => undefined;
  }

  const orderedQuery = query(
    collection(db, 'orders'),
    where('userId', '==', userId),
    orderBy('createdAt', 'desc')
  );

  let fallbackUnsub: Unsubscribe | null = null;
  const isStaleAuthTeardown = (err: { code?: string } | null | undefined) =>
    err?.code === 'permission-denied' &&
    (!auth.currentUser || auth.currentUser.uid !== userId);

  const primaryUnsub = onSnapshot(
    orderedQuery,
    (snapshot) => {
      onOrders(snapshot.docs.map(mapOrderDoc));
    },
    (error) => {
      if (isStaleAuthTeardown(error)) {
        onOrders([]);
        return;
      }
      // If composite index (userId + createdAt) is missing/building, gracefully fall back to client-sorted where('userId')
      if (error.message.includes('index')) {
        if (!auth.currentUser || auth.currentUser.uid !== userId) {
          onOrders([]);
          return;
        }
        const simpleQuery = query(
          collection(db, 'orders'),
          where('userId', '==', userId)
        );
        fallbackUnsub = onSnapshot(
          simpleQuery,
          (snap) => {
            const list = snap.docs
              .map(mapOrderDoc)
              .sort((a, b) => b.createdAtMs - a.createdAtMs);
            onOrders(list);
          },
          (fallbackErr) => {
            if (isStaleAuthTeardown(fallbackErr)) {
              onOrders([]);
              return;
            }
            try {
              handleFirestoreError(fallbackErr, OperationType.LIST, path);
            } catch (wrapped) {
              onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
            }
          }
        );
        return;
      }

      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );

  return () => {
    primaryUnsub();
    if (fallbackUnsub) fallbackUnsub();
  };
}

// --- Reward Rules, Multi-City Zones, Cash Bank Snapshot, Scratch Cards & Saved Lists ---

export async function fetchRewardRules(): Promise<RewardRulesConfig> {
  try {
    const snap = await getDoc(doc(db, 'settings', 'rewardRules'));
    if (!snap.exists()) return DEFAULT_REWARD_RULES;
    const d = snap.data();
    const minOrderIqd =
      typeof d.minOrderIqd === 'number'
        ? d.minOrderIqd
        : typeof d.minOrderToEarn === 'number'
          ? d.minOrderToEarn
          : DEFAULT_REWARD_RULES.minOrderIqd;
    const baseCashbackRate =
      typeof d.baseCashbackRate === 'number'
        ? d.baseCashbackRate
        : typeof d.cashbackPercent === 'number'
          ? d.cashbackPercent / 100
          : DEFAULT_REWARD_RULES.baseCashbackRate;
    const cashbackPercent =
      typeof d.cashbackPercent === 'number'
        ? d.cashbackPercent
        : Math.round(baseCashbackRate * 1000) / 10;
    const cashbackExpiryDays =
      typeof d.cashbackExpiryDays === 'number'
        ? d.cashbackExpiryDays
        : typeof d.expiryDays === 'number'
          ? d.expiryDays
          : DEFAULT_REWARD_RULES.cashbackExpiryDays;
    const streakBonusIqd =
      typeof d.streakBonusIqd === 'number'
        ? d.streakBonusIqd
        : typeof d.streakRewardIqd === 'number'
          ? d.streakRewardIqd
          : DEFAULT_REWARD_RULES.streakBonusIqd;
    const referralBonusIqd =
      typeof d.referralBonusIqd === 'number'
        ? d.referralBonusIqd
        : typeof d.referralRewardIqd === 'number'
          ? d.referralRewardIqd
          : DEFAULT_REWARD_RULES.referralBonusIqd;
    const bonusTierThresholdIqd =
      typeof d.bonusTierThresholdIqd === 'number'
        ? d.bonusTierThresholdIqd
        : typeof d.bonusCashBankThresholdIqd === 'number'
          ? d.bonusCashBankThresholdIqd
          : DEFAULT_REWARD_RULES.bonusTierThresholdIqd;
    const bonusTierCashbackIqd =
      typeof d.bonusTierCashbackIqd === 'number'
        ? d.bonusTierCashbackIqd
        : typeof d.bonusCashBankRewardIqd === 'number'
          ? d.bonusCashBankRewardIqd
          : DEFAULT_REWARD_RULES.bonusTierCashbackIqd;

    return {
      enabled: d.enabled !== false,
      cashbackPercent,
      baseCashbackRate,
      minOrderToEarn: minOrderIqd,
      minOrderToRedeem: minOrderIqd,
      minOrderIqd,
      freeDeliveryThresholdIqd:
        typeof d.freeDeliveryThresholdIqd === 'number'
          ? d.freeDeliveryThresholdIqd
          : DEFAULT_REWARD_RULES.freeDeliveryThresholdIqd,
      bonusCashBankThresholdIqd: bonusTierThresholdIqd,
      bonusTierThresholdIqd,
      bonusCashBankRewardIqd: bonusTierCashbackIqd,
      bonusTierCashbackIqd,
      defaultDeliveryFeeIqd:
        typeof d.defaultDeliveryFeeIqd === 'number'
          ? d.defaultDeliveryFeeIqd
          : DEFAULT_REWARD_RULES.defaultDeliveryFeeIqd,
      maxRedeemPercent:
        typeof d.maxRedeemPercent === 'number'
          ? d.maxRedeemPercent <= 1
            ? Math.round(d.maxRedeemPercent * 100)
            : d.maxRedeemPercent
          : DEFAULT_REWARD_RULES.maxRedeemPercent,
      expiryDays: cashbackExpiryDays,
      cashbackExpiryDays,
      streakTargetOrders:
        typeof d.streakTargetOrders === 'number'
          ? d.streakTargetOrders
          : DEFAULT_REWARD_RULES.streakTargetOrders,
      streakWindowDays:
        typeof d.streakWindowDays === 'number'
          ? d.streakWindowDays
          : DEFAULT_REWARD_RULES.streakWindowDays,
      streakRewardIqd: streakBonusIqd,
      streakBonusIqd,
      referralRewardIqd: referralBonusIqd,
      referralBonusIqd,
      surpriseMinOrderIqd:
        typeof d.surpriseMinOrderIqd === 'number'
          ? d.surpriseMinOrderIqd
          : DEFAULT_REWARD_RULES.surpriseMinOrderIqd,
      surpriseExpiryDays:
        typeof d.surpriseExpiryDays === 'number'
          ? d.surpriseExpiryDays
          : DEFAULT_REWARD_RULES.surpriseExpiryDays,
      maxRewardShareOfMargin:
        typeof d.maxRewardShareOfMargin === 'number'
          ? d.maxRewardShareOfMargin
          : DEFAULT_REWARD_RULES.maxRewardShareOfMargin,
    };
  } catch {
    return DEFAULT_REWARD_RULES;
  }
}

export async function fetchCitiesAndZones(): Promise<{
  cities: CityConfig[];
  zones: ZoneConfig[];
}> {
  try {
    const [citiesSnap, zonesSnap] = await Promise.all([
      getDocs(collection(db, 'cities')),
      getDocs(collection(db, 'zones')),
    ]);
    const cities: CityConfig[] = citiesSnap.empty
      ? DEFAULT_CITIES
      : citiesSnap.docs.map((s) => {
          const d = s.data();
          return {
            id: s.id,
            nameKu: String(d.nameKu || ''),
            nameAr: String(d.nameAr || ''),
            nameEn: String(d.nameEn || ''),
            currency: String(d.currency || 'IQD'),
            defaultDeliveryFeeIqd: Number(d.defaultDeliveryFeeIqd ?? 2000),
            isActive: d.isActive !== false,
          };
        });
    const zones: ZoneConfig[] = zonesSnap.empty
      ? DEFAULT_ZONES
      : zonesSnap.docs.map((s) => {
          const d = s.data();
          return {
            id: s.id,
            cityId: String(d.cityId || APP_CONFIG.defaultCityId),
            nameKu: String(d.nameKu || ''),
            nameAr: String(d.nameAr || ''),
            nameEn: String(d.nameEn || ''),
            deliveryFeeIqd: Number(d.deliveryFeeIqd ?? 2000),
            etaMinutes: Number(d.etaMinutes ?? 45),
            isActive: d.isActive !== false,
          };
        });
    return { cities, zones };
  } catch {
    return { cities: DEFAULT_CITIES, zones: DEFAULT_ZONES };
  }
}

export interface UserRewardsSnapshot {
  streak: StreakRecord | null;
  scratchCards: SurpriseScratchCard[];
  ledger: CashBankLedgerEntry[];
  savingsLedger: SavingsLedgerEntry[];
  referrals: ReferralRecord[];
}

export async function fetchUserRewardsSnapshot(uid: string): Promise<UserRewardsSnapshot> {
  if (!uid || !auth.currentUser) {
    return { streak: null, scratchCards: [], ledger: [], savingsLedger: [], referrals: [] };
  }
  const [streakRes, cardsRes, ledgerRes, savingsRes, refRes] = await Promise.allSettled([
    getDoc(doc(db, 'streaks', uid)),
    getDocs(query(collection(db, 'scratchCards'), where('userId', '==', uid), limit(12))),
    getDocs(query(collection(db, 'cashBankLedger'), where('userId', '==', uid), limit(25))),
    getDocs(query(collection(db, 'savingsLedger'), where('userId', '==', uid), limit(25))),
    getDocs(query(collection(db, 'referrals'), where('referrerUid', '==', uid), limit(20))),
  ]);

  let streak: StreakRecord | null = null;
  if (streakRes.status === 'fulfilled' && streakRes.value.exists()) {
    const d = streakRes.value.data();
    const completed = Number(d.completedOrdersInWindow ?? d.completedOrders ?? 0);
    const winStart = Number(d.windowStartedAtMs ?? d.windowStartMs ?? 0);
    streak = {
      userId: uid,
      completedOrders: completed,
      completedOrdersInWindow: completed,
      windowStartMs: winStart,
      windowStartedAtMs: winStart,
      lastOrderId: typeof d.lastDeliveredOrderId === 'string' ? d.lastDeliveredOrderId : undefined,
      lastDeliveredOrderId: typeof d.lastDeliveredOrderId === 'string' ? d.lastDeliveredOrderId : undefined,
      updatedAtMs: timestampToMs(d.updatedAt),
    };
  }

  const scratchCards: SurpriseScratchCard[] =
    cardsRes.status === 'fulfilled'
      ? cardsRes.value.docs
          .map((s) => {
            const d = s.data();
            return {
              id: s.id,
              userId: String(d.userId || uid),
              orderId: String(d.orderId || ''),
              type: d.type === 'free_delivery' ? ('free_delivery' as const) : ('cashback' as const),
              amountIqd: Number(d.amountIqd || 0),
              minOrderIqd: Number(d.minOrderIqd || 10000),
              labelKu: String(d.labelKu || ''),
              labelAr: String(d.labelAr || ''),
              labelEn: String(d.labelEn || ''),
              revealed: Boolean(d.revealed),
              claimed: Boolean(d.claimed),
              expiresAtMs: Number(d.expiresAtMs || 0),
              createdAtMs: Number(d.createdAtMs || timestampToMs(d.createdAt)),
            };
          })
          .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0))
      : [];

  const ledger: CashBankLedgerEntry[] =
    ledgerRes.status === 'fulfilled'
      ? ledgerRes.value.docs
          .map((s) => {
            const d = s.data();
            return {
              id: s.id,
              userId: String(d.userId || uid),
              orderId: typeof d.orderId === 'string' ? d.orderId : undefined,
              orderNumber: typeof d.orderNumber === 'string' ? d.orderNumber : undefined,
              type: (d.type || 'earn') as CashBankLedgerEntry['type'],
              amountIqd: Number(d.amountIqd || 0),
              balanceAfterIqd: Number(d.balanceAfterIqd || 0),
              note: typeof d.note === 'string' ? d.note : undefined,
              createdAtMs: timestampToMs(d.createdAt),
            };
          })
          .sort((a, b) => b.createdAtMs - a.createdAtMs)
      : [];

  const savingsLedger: SavingsLedgerEntry[] =
    savingsRes.status === 'fulfilled'
      ? savingsRes.value.docs
          .map((s) => {
            const d = s.data();
            return {
              id: s.id,
              userId: String(d.userId || uid),
              orderId: String(d.orderId || ''),
              orderNumber: String(d.orderNumber || ''),
              savingsIqd: Number(d.savingsIqd || 0),
              cashbackIqd: Number(d.cashbackIqd || 0),
              createdAtMs: timestampToMs(d.createdAt),
            };
          })
          .sort((a, b) => b.createdAtMs - a.createdAtMs)
      : [];

  const referrals: ReferralRecord[] =
    refRes.status === 'fulfilled'
      ? refRes.value.docs.map((s) => {
          const d = s.data();
          return {
            id: s.id,
            referrerCode: String(d.referrerCode || ''),
            referrerUid: typeof d.referrerUid === 'string' ? d.referrerUid : undefined,
            refereeUid: String(d.refereeUid || ''),
            status: d.status === 'credited' ? 'credited' : 'pending',
            bonusIqd: Number(d.bonusIqd || 1500),
            createdAtMs: timestampToMs(d.createdAt),
          };
        })
      : [];

  return { streak, scratchCards, ledger, savingsLedger, referrals };
}

export async function claimScratchCardReward(
  uid: string,
  card: SurpriseScratchCard,
  currentWalletBalance: number
): Promise<{ ok: boolean; newWalletBalance: number }> {
  if (!uid || !auth.currentUser || card.claimed || Date.now() > card.expiresAtMs) {
    return { ok: false, newWalletBalance: currentWalletBalance };
  }

  try {
    await updateDoc(doc(db, 'scratchCards', card.id), {
      revealed: true,
      claimed: true,
      claimedAt: serverTimestamp(),
    });

    let nextWallet = currentWalletBalance;
    if (card.type === 'cashback' && card.amountIqd > 0 && card.amountIqd <= 1500) {
      nextWallet = Math.max(0, Math.round(currentWalletBalance + card.amountIqd));
      await updateDoc(doc(db, 'users', uid), {
        walletBalance: nextWallet,
        updatedAt: serverTimestamp(),
      });
      await setDoc(doc(db, 'cashBankLedger', `sc_${card.id}`), {
        userId: uid,
        orderId: card.orderId,
        type: 'scratch_card',
        amountIqd: card.amountIqd,
        balanceAfterIqd: nextWallet,
        note: `Surprise Scratch Card (+${card.amountIqd} IQD)`,
        createdAt: serverTimestamp(),
      });
    }
    return { ok: true, newWalletBalance: nextWallet };
  } catch (err) {
    console.warn('Scratch card claim failed:', err);
    return { ok: false, newWalletBalance: currentWalletBalance };
  }
}

const SAVED_LISTS_LOCAL_KEY = 'suppermart_saved_lists_v1';
const LEGACY_SAVED_LISTS_LOCAL_KEY = 'snap_market_saved_lists_v1';

export function loadCachedSavedLists(): SavedWeeklyList[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw =
      window.localStorage.getItem(SAVED_LISTS_LOCAL_KEY) ||
      window.localStorage.getItem(LEGACY_SAVED_LISTS_LOCAL_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedWeeklyList[]).slice(0, 12) : [];
  } catch {
    return [];
  }
}

export async function saveUserSavedLists(
  uid: string | null,
  lists: SavedWeeklyList[],
  hasProfile: boolean
): Promise<void> {
  const clean = lists.slice(0, 12);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(SAVED_LISTS_LOCAL_KEY, JSON.stringify(clean));
    } catch {
      // ignore
    }
  }
  if (!uid || !auth.currentUser || !hasProfile) return;
  try {
    await updateDoc(doc(db, 'users', uid), {
      savedLists: clean,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Saved lists sync deferred:', err);
  }
}

export async function saveUserRetentionPrefs(
  uid: string | null,
  prefs: {
    salaryDay?: number | null;
    cityId?: string;
    zoneId?: string;
    whatsappOptIn?: boolean;
  },
  hasProfile: boolean
): Promise<void> {
  if (!uid || !auth.currentUser || !hasProfile) return;
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (prefs.salaryDay !== undefined) {
    payload.salaryDay =
      prefs.salaryDay !== null && prefs.salaryDay >= 1 && prefs.salaryDay <= 31
        ? Math.floor(prefs.salaryDay)
        : null;
  }
  if (prefs.cityId) payload.cityId = prefs.cityId.trim().slice(0, 40);
  if (prefs.zoneId) payload.zoneId = prefs.zoneId.trim().slice(0, 40);
  if (typeof prefs.whatsappOptIn === 'boolean') payload.whatsappOptIn = prefs.whatsappOptIn;
  try {
    await updateDoc(doc(db, 'users', uid), payload);
  } catch (err) {
    console.warn('Retention prefs sync deferred:', err);
  }
}

export async function fetchAppOnboardingSettings(): Promise<AppOnboardingSettings> {
  try {
    const snap = await getDoc(doc(db, 'settings', 'app'));
    if (snap.exists()) {
      const d = snap.data();
      return {
        installVideoUrl:
          typeof d.installVideoUrl === 'string'
            ? d.installVideoUrl.trim()
            : APP_CONFIG.installVideoUrl,
        requireSmsOtp:
          typeof d.requireSmsOtp === 'boolean'
            ? d.requireSmsOtp
            : APP_CONFIG.requireSmsOtp,
        updatedAtMs: d.updatedAt ? timestampToMs(d.updatedAt) : undefined,
      };
    }
  } catch {
    // fallback to APP_CONFIG defaults
  }
  return {
    installVideoUrl: APP_CONFIG.installVideoUrl,
    requireSmsOtp: APP_CONFIG.requireSmsOtp,
  };
}

export async function validateReferralCodeInFirestore(
  rawCode: string,
  currentUid: string | null
): Promise<{
  valid: boolean;
  code: string;
  referrerUid?: string;
  reason?: 'invalid' | 'not_found' | 'self';
}> {
  const cleanCode = rawCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 32);
  if (cleanCode.length < 4) {
    return { valid: false, code: cleanCode, reason: 'invalid' };
  }
  if (!auth.currentUser) {
    return { valid: true, code: cleanCode };
  }
  try {
    const snap = await getDoc(doc(db, 'referralCodes', cleanCode));
    if (!snap.exists()) {
      return { valid: false, code: cleanCode, reason: 'not_found' };
    }
    const referrerUid = String(snap.data().uid || '').trim();
    if (currentUid && referrerUid === currentUid) {
      return { valid: false, code: cleanCode, reason: 'self' };
    }
    return {
      valid: true,
      code: cleanCode,
      ...(referrerUid ? { referrerUid } : {}),
    };
  } catch {
    return { valid: false, code: cleanCode, reason: 'not_found' };
  }
}

export async function recordPendingReferral(
  uid: string,
  refCode: string,
  referrerUid?: string
): Promise<void> {
  const cleanCode = refCode.trim().toUpperCase().slice(0, 32);
  if (!uid || !auth.currentUser || cleanCode.length < 4) return;
  const refId = `ref_${uid}`;
  try {
    const existing = await getDoc(doc(db, 'referrals', refId));
    if (existing.exists()) return;
    let resolvedReferrerUid = referrerUid?.trim() || '';
    if (!resolvedReferrerUid) {
      const codeSnap = await getDoc(doc(db, 'referralCodes', cleanCode)).catch(() => null);
      if (codeSnap && codeSnap.exists()) {
        resolvedReferrerUid = String(codeSnap.data().uid || '').trim();
      }
    }
    if (resolvedReferrerUid && resolvedReferrerUid === uid) return;
    await setDoc(doc(db, 'referrals', refId), {
      referrerCode: cleanCode,
      ...(resolvedReferrerUid ? { referrerUid: resolvedReferrerUid } : {}),
      refereeUid: uid,
      status: 'pending',
      bonusIqd: DEFAULT_REWARD_RULES.referralBonusIqd,
      createdAt: serverTimestamp(),
    });
  } catch {
    // non-fatal
  }
}

export type PortalSessionRole = 'owner' | 'warehouse' | 'driver' | 'partner';

/**
 * Authenticates a portal device (`owner`, `warehouse`, or `driver`) against
 * server-enforced Firestore Security Rules (`portalSessions/{uid}`).
 * If the credential proof does not match the Firestore secret or staff/driver doc,
 * Firestore rejects the write with `permission-denied`.
 */
export async function establishPortalSession(params: {
  role: PortalSessionRole;
  actorId: string;
  proofHash?: string;
  pin?: string;
  ttlMs?: number;
}): Promise<{ uid: string; expiresAtMs: number }> {
  let activeUser = auth.currentUser;
  if (!activeUser) {
    const cred = await signInAnonymously(auth);
    activeUser = cred.user;
  }
  const uid = activeUser.uid;
  const expiresAtMs = Date.now() + (params.ttlMs ?? 12 * 60 * 60 * 1000);
  const payload: Record<string, unknown> = {
    uid,
    role: params.role,
    actorId: params.actorId.trim().slice(0, 80),
    expiresAtMs,
    createdAt: serverTimestamp(),
  };
  if (typeof params.proofHash === 'string' && params.proofHash.trim()) {
    payload.proofHash = params.proofHash.trim().slice(0, 128);
  }
  if (typeof params.pin === 'string' && params.pin.trim()) {
    payload.pin = params.pin.trim().slice(0, 20);
  }

  await setDoc(doc(db, 'portalSessions', uid), payload);
  return { uid, expiresAtMs };
}

export async function clearPortalSession(): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  try {
    await deleteDoc(doc(db, 'portalSessions', uid));
  } catch {
    // ignore if session doc already absent
  }
}


