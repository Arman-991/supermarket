import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type QueryDocumentSnapshot,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  OperationType,
  auth,
  db,
  handleFirestoreError,
} from '../../lib/firebase';
import type {
  AdminRole,
  AdminUserRecord,
  AppOnboardingSettings,
  AuditLogEntry,
  Banner,
  BlockedPhoneRecord,
  BrandingSettings,
  Category,
  CityConfig,
  CmsTranslationsDoc,
  DeliverySlotOption,
  DepartmentId,
  DepartmentOverride,
  DepartmentsSettingsDoc,
  DriverAccountRecord,
  DriverRateConfig,
  ExcelBackupStatus,
  OrderAdminNote,
  OrderRecord,
  OrderStatus,
  OwnerAuthSettings,
  Product,
  RewardRulesConfig,
  StoreSettings,
  SurpriseScratchCard,
  UserProfile,
  WarehouseStaffRecord,
  ZoneConfig,
} from '../../types/grocery';
import {
  DEFAULT_OWNER_PASSWORD_HASH,
  DEFAULT_OWNER_USERNAME,
  DEFAULT_WAREHOUSE_TEST_PASSWORD_HASH,
  DEFAULT_WAREHOUSE_TEST_USERNAME,
  OWNER_AUTH_SALT,
  WAREHOUSE_AUTH_SALT,
  computePortalCredentialHash,
  normalizePortalUsername,
} from '../../utils/ownerAuthLogic';
import { resolveProductItemCode } from '../../utils/warehouseLogic';
import { DEFAULT_15_CATEGORIES } from '../../data/defaultCategories';
import {
  resolveDepartmentId,
  resolveOrderDepartmentId,
} from '../../utils/departmentsLogic';
import {
  DEFAULT_DRIVER_RATE_CONFIG,
  normalizeDriverIdentifier,
  normalizeDriverPin,
  normalizeDriverRateConfig,
} from '../../utils/driverMetrics';
import {
  cartOverlapsOrder,
  findMissingDefaultCategories,
  normalizeIraqiPhone,
} from '../../utils/supermarketLogic';
import { mergeBrandingSettings } from '../../utils/storefrontCatalogLogic';
import { saveCachedBrandingSettings } from '../../services/firestoreService';
import { syncOrderPartnerInventory } from '../../services/partnerFirestoreService';
import { normalizeMembershipTier } from '../../utils/clubEngine';
import {
  sanitizeWalletEntriesFromFirestore,
  settleOrderClubRewardsOnDelivery,
} from '../../services/clubFirestoreService';
import { settleReferralRewardOnOrderStatusChange } from '../../services/viralFirestoreService';
import { recordDeliveredPromoOrder } from '../../services/promoService';
import { trackFunnelEvent } from '../../services/funnelService';

function tsToMs(val: unknown): number {
  if (!val) return Date.now();
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number') return val;
  if (typeof val === 'string') {
    const p = Date.parse(val);
    return Number.isNaN(p) ? Date.now() : p;
  }
  if (typeof val === 'object' && 'seconds' in (val as Record<string, unknown>)) {
    return Number((val as { seconds: number }).seconds) * 1000;
  }
  return Date.now();
}

export interface AdminActor {
  uid: string;
  email: string;
  role: AdminRole;
}

/**
 * Central append-only audit logger invoked on EVERY admin mutation.
 */
export async function logAdminAction(
  actor: AdminActor,
  action: string,
  targetCollection: string,
  targetId: string,
  summary: string,
  changes?: Record<string, unknown>
): Promise<void> {
  if (!auth.currentUser) return;
  const logId = `${action.toLowerCase().replace(/[^a-z0-9]/g, '_')}_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
  const changesStr = changes ? JSON.stringify(changes).slice(0, 1180) : '';
  try {
    await setDoc(doc(db, 'auditLogs', logId), {
      actorUid: auth.currentUser.uid,
      actorEmail: (actor.email || auth.currentUser.email || 'admin').slice(0, 160),
      actorRole: actor.role,
      action: action.slice(0, 80),
      targetCollection: targetCollection.slice(0, 64),
      targetId: targetId.slice(0, 128),
      details: summary.slice(0, 500),
      changes: changesStr,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Audit log write warning:', err);
  }
}

/**
 * Bumps settings/catalogMeta.version whenever media/catalog assets change so
 * clients invalidate cached branding/catalog thumbnails automatically.
 */
export async function bumpCatalogMetaVersionAdmin(actor: AdminActor): Promise<void> {
  if (!auth.currentUser || actor.role !== 'owner') return;
  try {
    await setDoc(doc(db, 'settings', 'catalogMeta'), {
      version: Date.now(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Catalog meta bump skipped:', err);
  }
}

export async function fetchBrandingSettingsAdmin(): Promise<BrandingSettings> {
  try {
    const snap = await getDoc(doc(db, 'settings', 'branding'));
    if (!snap.exists()) {
      return mergeBrandingSettings();
    }
    const d = snap.data();
    return mergeBrandingSettings({
      logoTextUrl: typeof d.logoTextUrl === 'string' ? d.logoTextUrl : undefined,
      logoIconUrl: typeof d.logoIconUrl === 'string' ? d.logoIconUrl : undefined,
      splashVideoUrl: typeof d.splashVideoUrl === 'string' ? d.splashVideoUrl : undefined,
      installVideoUrl: typeof d.installVideoUrl === 'string' ? d.installVideoUrl : undefined,
      updatedAtMs: d.updatedAt ? tsToMs(d.updatedAt) : undefined,
    });
  } catch {
    return mergeBrandingSettings();
  }
}

export async function saveBrandingSettingsAdmin(
  actor: AdminActor,
  branding: BrandingSettings
): Promise<BrandingSettings> {
  const path = 'settings/branding';
  const clean = mergeBrandingSettings({
    logoTextUrl: branding.logoTextUrl.trim().slice(0, 90000),
    logoIconUrl: branding.logoIconUrl.trim().slice(0, 90000),
    splashVideoUrl: branding.splashVideoUrl.trim().slice(0, 500),
    installVideoUrl: branding.installVideoUrl.trim().slice(0, 500),
    updatedAtMs: Date.now(),
  });
  try {
    await setDoc(doc(db, 'settings', 'branding'), {
      logoTextUrl: clean.logoTextUrl,
      logoIconUrl: clean.logoIconUrl,
      splashVideoUrl: clean.splashVideoUrl,
      installVideoUrl: clean.installVideoUrl,
      updatedAt: serverTimestamp(),
    });
    saveCachedBrandingSettings(clean);
    await bumpCatalogMetaVersionAdmin(actor);
    await logAdminAction(
      actor,
      'UPDATE_BRANDING_MEDIA',
      'settings',
      'branding',
      'Updated app logos and splash/install video URLs'
    );
    return clean;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// --- Mapping Helpers ---

function mapOrder(snap: QueryDocumentSnapshot<DocumentData>): OrderRecord {
  const d = snap.data();
  return {
    id: snap.id,
    orderNumber: String(d.orderNumber || snap.id),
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
    status: (d.status as OrderStatus) || 'New',
    departmentId: resolveOrderDepartmentId(d.departmentId),
    ...(d.customerLanguage === 'ku' ||
    d.customerLanguage === 'ar' ||
    d.customerLanguage === 'en'
      ? { customerLanguage: d.customerLanguage }
      : {}),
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
    ...(typeof d.cashbackCredited === 'boolean' ? { cashbackCredited: d.cashbackCredited } : {}),
    ...(typeof d.walletRefunded === 'boolean' ? { walletRefunded: d.walletRefunded } : {}),
    ...(typeof d.customerStatsSynced === 'boolean' ? { customerStatsSynced: d.customerStatsSynced } : {}),
    ...(typeof d.partnerInventorySynced === 'boolean' ? { partnerInventorySynced: d.partnerInventorySynced } : {}),
    ...(typeof d.partnerInventoryRestored === 'boolean' ? { partnerInventoryRestored: d.partnerInventoryRestored } : {}),
    ...(typeof d.driverName === 'string' && d.driverName.trim() ? { driverName: d.driverName } : {}),
    ...(typeof d.driverPhone === 'string' && d.driverPhone.trim() ? { driverPhone: d.driverPhone } : {}),
    ...(d.location && typeof d.location.lat === 'number' && typeof d.location.lng === 'number'
      ? { location: { lat: d.location.lat, lng: d.location.lng } }
      : {}),
    ...(typeof d.assignedDriverId === 'string' && d.assignedDriverId.trim()
      ? { assignedDriverId: d.assignedDriverId }
      : {}),
    ...(typeof d.orderCode === 'string' && d.orderCode ? { orderCode: d.orderCode } : {}),
    ...(d.acceptedAt ? { acceptedAtMs: tsToMs(d.acceptedAt) } : {}),
    ...(d.pickedUpAt ? { pickedUpAtMs: tsToMs(d.pickedUpAt) } : {}),
    ...(d.deliveredAt ? { deliveredAtMs: tsToMs(d.deliveredAt) } : {}),
    ...(typeof d.actualDurationMinutes === 'number' && Number.isFinite(d.actualDurationMinutes)
      ? { actualDurationMinutes: Math.round(d.actualDurationMinutes) }
      : {}),
    ...(typeof d.targetDurationMinutes === 'number' && Number.isFinite(d.targetDurationMinutes)
      ? { targetDurationMinutes: Math.round(d.targetDurationMinutes) }
      : {}),
    ...(typeof d.timeVarianceMinutes === 'number' && Number.isFinite(d.timeVarianceMinutes)
      ? { timeVarianceMinutes: Math.round(d.timeVarianceMinutes) }
      : {}),
    ...(typeof d.earlyMinutes === 'number' && Number.isFinite(d.earlyMinutes)
      ? { earlyMinutes: Math.round(d.earlyMinutes) }
      : {}),
    ...(typeof d.delayMinutes === 'number' && Number.isFinite(d.delayMinutes)
      ? { delayMinutes: Math.round(d.delayMinutes) }
      : {}),
    ...(d.timingStatus === 'Early / On-Time' || d.timingStatus === 'Delayed'
      ? { timingStatus: d.timingStatus }
      : {}),
    ...(typeof d.distanceKm === 'number' && Number.isFinite(d.distanceKm)
      ? { distanceKm: Number(d.distanceKm.toFixed(1)) }
      : {}),
    ...(typeof d.feePerOrderIqd === 'number' && Number.isFinite(d.feePerOrderIqd)
      ? { feePerOrderIqd: Math.round(d.feePerOrderIqd) }
      : {}),
    ...(typeof d.estimatedDeliveryMinutes === 'number' && Number.isFinite(d.estimatedDeliveryMinutes)
      ? { estimatedDeliveryMinutes: Math.max(1, Math.round(d.estimatedDeliveryMinutes)) }
      : {}),
    ...(typeof d.estimatedArrivalAt === 'number' && Number.isFinite(d.estimatedArrivalAt)
      ? { estimatedArrivalAt: Math.round(d.estimatedArrivalAt) }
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
    ...(d.packingStartedAt ? { packingStartedAtMs: tsToMs(d.packingStartedAt) } : {}),
    ...(d.packingCompletedAt ? { packingCompletedAtMs: tsToMs(d.packingCompletedAt) } : {}),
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
    createdAtMs: tsToMs(d.createdAt),
    updatedAtMs: tsToMs(d.updatedAt),
  };
}

function sanitizeAdminProductAddons(raw: unknown): Product['addons'] {
  if (!Array.isArray(raw)) return undefined;
  const list = raw
    .filter((entry): entry is Record<string, unknown> => Boolean(entry && typeof entry === 'object'))
    .slice(0, 12)
    .map((entry, idx) => ({
      id:
        typeof entry.id === 'string' && entry.id.trim()
          ? entry.id.trim().slice(0, 60)
          : `addon-${idx + 1}`,
      nameKu: String(entry.nameKu || entry.nameEn || ''),
      nameAr: String(entry.nameAr || entry.nameEn || ''),
      nameEn: String(entry.nameEn || entry.nameKu || ''),
      price: Math.max(0, Number(entry.price || 0)),
    }))
    .filter((entry) => entry.nameEn || entry.nameKu || entry.nameAr);
  return list.length > 0 ? list : undefined;
}

function mapProduct(snap: QueryDocumentSnapshot<DocumentData>): Product {
  const d = snap.data();
  const section =
    d.section === 'deals' ||
    d.section === 'popular' ||
    d.section === 'new' ||
    d.section === 'recommended'
      ? d.section
      : 'popular';
  const addons = sanitizeAdminProductAddons(d.addons);
  const colorSwatches = Array.isArray(d.colorSwatches)
    ? d.colorSwatches
        .filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
        .slice(0, 10)
    : undefined;
  return {
    id: snap.id,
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
    ...(colorSwatches && colorSwatches.length > 0 ? { colorSwatches } : {}),
    ...(typeof d.stock === 'number' && Number.isFinite(d.stock) ? { stock: Math.max(0, Math.floor(d.stock)) } : {}),
    ...(typeof d.costPrice === 'number' && Number.isFinite(d.costPrice) ? { costPrice: Math.max(0, d.costPrice) } : {}),
    ...(typeof d.referencePrice === 'number' && Number.isFinite(d.referencePrice) ? { referencePrice: Math.max(0, d.referencePrice) } : {}),
    ...(typeof d.otherShopPrice === 'number' && Number.isFinite(d.otherShopPrice) ? { otherShopPrice: Math.max(0, d.otherShopPrice) } : {}),
    ...(typeof d.verifiedAt === 'string' && d.verifiedAt.trim() ? { verifiedAt: d.verifiedAt.trim().slice(0, 40) } : {}),
    ...(typeof d.cashbackBoostIqd === 'number' && Number.isFinite(d.cashbackBoostIqd) ? { cashbackBoostIqd: Math.max(0, Math.round(d.cashbackBoostIqd)) } : {}),
    ...(typeof d.cityId === 'string' && d.cityId.trim() ? { cityId: d.cityId.trim().slice(0, 40) } : {}),
    ...(typeof d.zoneId === 'string' && d.zoneId.trim() ? { zoneId: d.zoneId.trim().slice(0, 40) } : {}),
    ...(d.ownerType === 'suppermart' || d.ownerType === 'fba_merchant' || d.ownerType === 'investor_lot'
      ? { ownerType: d.ownerType }
      : {}),
    ...(typeof d.partnerId === 'string' && d.partnerId.trim()
      ? { partnerId: d.partnerId.trim().slice(0, 80) }
      : d.partnerId === null
        ? { partnerId: null }
        : {}),
    ...(typeof d.isPerishable === 'boolean' ? { isPerishable: d.isPerishable } : {}),
    ...(typeof d.shelfSlot === 'string' && d.shelfSlot.trim()
      ? { shelfSlot: d.shelfSlot.trim().slice(0, 40) }
      : {}),
    ...(typeof d.qtyOnShelf === 'number' && Number.isFinite(d.qtyOnShelf)
      ? { qtyOnShelf: Math.max(0, Math.floor(d.qtyOnShelf)) }
      : {}),
    ...(typeof d.qtyInitial === 'number' && Number.isFinite(d.qtyInitial)
      ? { qtyInitial: Math.max(0, Math.floor(d.qtyInitial)) }
      : {}),
    ...(typeof d.wholesaleCost === 'number' && Number.isFinite(d.wholesaleCost)
      ? { wholesaleCost: Math.max(0, Math.round(d.wholesaleCost)) }
      : {}),
    ...(typeof d.sellingPrice === 'number' && Number.isFinite(d.sellingPrice)
      ? { sellingPrice: Math.max(0, Math.round(d.sellingPrice)) }
      : {}),
    ...(typeof d.shelfRentMonthlyUsd === 'number' && Number.isFinite(d.shelfRentMonthlyUsd)
      ? { shelfRentMonthlyUsd: Math.max(0, Number(d.shelfRentMonthlyUsd)) }
      : {}),
    ...(typeof d.commissionPct === 'number' && Number.isFinite(d.commissionPct)
      ? { commissionPct: Math.max(0, Math.min(100, Number(d.commissionPct))) }
      : {}),
    ...(typeof d.profitSharePct === 'number' && Number.isFinite(d.profitSharePct)
      ? { profitSharePct: Math.max(0, Math.min(100, Number(d.profitSharePct))) }
      : {}),
    ...(typeof d.receivedDate === 'string' && d.receivedDate.trim()
      ? { receivedDate: d.receivedDate.trim().slice(0, 40) }
      : {}),
    ...(typeof d.expiryDate === 'string' && d.expiryDate.trim()
      ? { expiryDate: d.expiryDate.trim().slice(0, 40) }
      : d.expiryDate === null
        ? { expiryDate: null }
        : {}),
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
    createdAt: d.createdAt ? tsToMs(d.createdAt) : null,
    updatedAt: d.updatedAt ? tsToMs(d.updatedAt) : null,
  };
}

// --- Orders & Admin Notes ---

export function subscribeToAllOrdersAdmin(
  onOrders: (orders: OrderRecord[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  if (!auth.currentUser) {
    onOrders([]);
    return () => undefined;
  }
  const q = query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(300));
  return onSnapshot(
    q,
    (snap) => onOrders(snap.docs.map(mapOrder)),
    (err) => {
      if (err.code === 'permission-denied' && !auth.currentUser) {
        onOrders([]);
        return;
      }
      try {
        handleFirestoreError(err, OperationType.LIST, 'orders');
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function updateOrderStatusAdmin(
  actor: AdminActor,
  order: OrderRecord,
  nextStatus: OrderStatus
): Promise<void> {
  const path = `orders/${order.id}`;
  try {
    await updateDoc(doc(db, 'orders', order.id), {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });

    // Clear the customer's saved Firestore cart when confirming or delivering an order
    if (
      (nextStatus === 'Confirmed' || nextStatus === 'Delivered') &&
      order.userId
    ) {
      await clearCustomerCartOnOrderProgress(actor, order);
    }

    // Automatically sync customer lifetime totals & SupperMart Club rewards once when order becomes Delivered
    if (nextStatus === 'Delivered' && order.userId) {
      await syncCustomerDeliveredStatsAdmin(actor, order);
      await settleOrderClubRewardsOnDelivery({ order }).catch((err) => {
        console.warn('Club rewards delivery sync deferred:', err);
      });
    }

    // Atomic partner shelf inventory decrement on confirmation/ready; restore on cancel/fake
    if (nextStatus === 'Confirmed' || nextStatus === 'Ready for Pickup') {
      await syncOrderPartnerInventory(order, 'decrement').catch((err) => {
        console.warn('Partner shelf decrement deferred:', err);
      });
    } else if (nextStatus === 'Cancelled' || nextStatus === 'Fake') {
      await syncOrderPartnerInventory(order, 'restore').catch((err) => {
        console.warn('Partner shelf restore deferred:', err);
      });
    }

    // Settle or cancel two-sided referral 3,000 IQD reward strictly on Delivered / Cancelled / Fake
    if (
      nextStatus === 'Delivered' ||
      nextStatus === 'Cancelled' ||
      nextStatus === 'Fake'
    ) {
      await settleReferralRewardOnOrderStatusChange({
        order,
        nextStatus,
      }).catch((err) => {
        console.warn('Referral reward settlement deferred:', err);
      });
    }

    if (nextStatus === 'Delivered') {
      void recordDeliveredPromoOrder({
        ...order,
        status: 'Delivered',
        deliveredAtMs: Date.now(),
      }).catch((err) => {
        console.warn('Top Person Promo delivery sync deferred:', err);
      });
      void trackFunnelEvent('order_delivered_paid', {
        uid: order.userId || null,
        orderId: order.id,
        valueIqd: order.grandTotal,
      });
    } else if (nextStatus === 'Cancelled' || nextStatus === 'Fake') {
      void trackFunnelEvent('order_cancelled', {
        uid: order.userId || null,
        orderId: order.id,
        valueIqd: order.grandTotal,
      });
    }

    await logAdminAction(
      actor,
      'UPDATE_ORDER_STATUS',
      'orders',
      order.id,
      `Changed order ${order.orderNumber} from ${order.status} to ${nextStatus}`,
      { orderNumber: order.orderNumber, from: order.status, to: nextStatus }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Atomically increments users/{uid} delivered totals (totalOrders, totalSpentIqd, totalSavingsIqd)
 * guarded by orders/{orderId}.customerStatsSynced !== true so each delivered order is counted once.
 */
export async function syncCustomerDeliveredStatsAdmin(
  actor: AdminActor,
  order: OrderRecord
): Promise<boolean> {
  if (!order.userId || order.customerStatsSynced === true) {
    return false;
  }

  const orderRef = doc(db, 'orders', order.id);
  const userRef = doc(db, 'users', order.userId);
  try {
    const [freshOrderSnap, userSnap] = await Promise.all([
      getDoc(orderRef),
      getDoc(userRef),
    ]);
    if (freshOrderSnap.exists() && freshOrderSnap.data().customerStatsSynced === true) {
      return false;
    }

    const spentDelta = Math.max(0, Math.round(order.grandTotal || order.subtotal || 0));
    const savingsDelta = Math.max(0, Math.round(order.totalSavings || 0));

    const batch = writeBatch(db);
    batch.update(orderRef, {
      customerStatsSynced: true,
      updatedAt: serverTimestamp(),
    });
    if (userSnap.exists()) {
      batch.update(userRef, {
        totalOrders: increment(1),
        totalSpentIqd: increment(spentDelta),
        totalSavingsIqd: increment(savingsDelta),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();

    await logAdminAction(
      actor,
      'SYNC_CUSTOMER_STATS',
      'users',
      order.userId,
      `Synced delivered stats (+1 order, +${spentDelta} IQD spent, +${savingsDelta} IQD savings) from ${order.orderNumber}`,
      { orderId: order.id, spentDelta, savingsDelta }
    );
    return true;
  } catch (err) {
    console.warn('Customer stats sync deferred:', err);
    return false;
  }
}

async function clearCustomerCartOnOrderProgress(
  actor: AdminActor,
  order: OrderRecord
): Promise<void> {
  const userRef = doc(db, 'users', order.userId);
  try {
    if (actor.role === 'owner') {
      const userSnap = await getDoc(userRef);
      if (!userSnap.exists()) return;
      const existingCart = Array.isArray(userSnap.data().cart)
        ? userSnap.data().cart
        : [];
      if (existingCart.length === 0) return;
      if (!cartOverlapsOrder(existingCart, order.items)) return;
    }

    // Both owner and staff are permitted by firestore.rules to reset users/{uid}.cart = []
    await setDoc(
      userRef,
      {
        cart: [],
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (err) {
    // Non-fatal if user doc was deleted/reset; never block order status progression
    console.warn('Customer cart clear skipped:', err instanceof Error ? err.message : err);
  }
}

export function subscribeToOrderAdminNotes(
  orderId: string,
  onNotes: (notes: OrderAdminNote[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  if (!auth.currentUser) {
    onNotes([]);
    return () => undefined;
  }
  const q = query(
    collection(db, 'orders', orderId, 'adminNotes'),
    orderBy('createdAt', 'desc')
  );
  return onSnapshot(
    q,
    (snap) => {
      onNotes(
        snap.docs.map((s) => {
          const d = s.data();
          return {
            id: s.id,
            authorUid: String(d.authorUid || ''),
            authorEmail: String(d.authorEmail || ''),
            note: String(d.note || ''),
            createdAtMs: tsToMs(d.createdAt),
          };
        })
      );
    },
    (err) => {
      if (err.code === 'permission-denied' && !auth.currentUser) {
        onNotes([]);
        return;
      }
      try {
        handleFirestoreError(err, OperationType.LIST, `orders/${orderId}/adminNotes`);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function addOrderAdminNote(
  actor: AdminActor,
  orderId: string,
  orderNumber: string,
  noteText: string
): Promise<void> {
  const cleanNote = noteText.trim().slice(0, 600);
  if (!cleanNote || !auth.currentUser) return;
  const noteId = `note_${Date.now()}`;
  const path = `orders/${orderId}/adminNotes/${noteId}`;
  try {
    await setDoc(doc(db, 'orders', orderId, 'adminNotes', noteId), {
      authorUid: auth.currentUser.uid,
      authorEmail: (actor.email || auth.currentUser.email || 'admin').slice(0, 160),
      note: cleanNote,
      createdAt: serverTimestamp(),
    });
    await logAdminAction(
      actor,
      'ADD_ORDER_NOTE',
      'orders/adminNotes',
      orderId,
      `Added internal note on ${orderNumber}`,
      { notePreview: cleanNote.slice(0, 120) }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// --- Products CRUD, Bulk Editor & Chunked CSV Batch ---

export async function fetchAllProductsAdmin(): Promise<Product[]> {
  try {
    const snap = await getDocs(collection(db, 'products'));
    return snap.docs.map(mapProduct).sort((a, b) => a.id.localeCompare(b.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'products');
  }
}

function buildProductWritePayload(product: Product, includeCreatedAt: boolean) {
  const section = product.showInDeals
    ? 'deals'
    : product.isNew
      ? 'new'
      : product.showInPopular
        ? 'popular'
        : product.section || 'recommended';
  const departmentId = resolveDepartmentId(product.departmentId);
  const safeCategoryId =
    product.categoryId.trim().replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 64) ||
    `${departmentId}-general`;

  const base: Record<string, unknown> = {
    id: product.id.trim().slice(0, 80),
    categoryId: safeCategoryId,
    subcategoryId: (product.subcategoryId || 'general').trim().slice(0, 64),
    nameKu: product.nameKu.trim().slice(0, 120),
    nameAr: product.nameAr.trim().slice(0, 120),
    nameEn: product.nameEn.trim().slice(0, 120),
    size: product.size.trim().slice(0, 40),
    ourPrice: Math.max(1, Math.round(product.ourPrice)),
    marketPrice: Math.max(0, Math.round(product.marketPrice)),
    marketPriceNote: (product.marketPriceNote || '').trim().slice(0, 200),
    marketPriceUpdatedAt: product.marketPriceUpdatedAt || new Date().toISOString().slice(0, 10),
    imageUrl: (product.imageUrl || '').slice(0, 90000),
    section,
    inStock: product.inStock !== false,
    showInDeals: Boolean(product.showInDeals),
    showInPopular: Boolean(product.showInPopular),
    isNew: Boolean(product.isNew),
    isActive: Boolean(product.isActive),
    departmentId,
    updatedAt: serverTimestamp(),
  };

  if (typeof product.restaurantName === 'string' && product.restaurantName.trim()) {
    base.restaurantName = product.restaurantName.trim().slice(0, 100);
  }
  if (typeof product.prepTime === 'string' && product.prepTime.trim()) {
    base.prepTime = product.prepTime.trim().slice(0, 30);
  }
  if (
    typeof product.prepTimeMinutes === 'number' &&
    Number.isFinite(product.prepTimeMinutes) &&
    product.prepTimeMinutes > 0
  ) {
    base.prepTimeMinutes = Math.max(5, Math.min(180, Math.round(product.prepTimeMinutes)));
  }
  if (typeof product.cravingCategory === 'string' && product.cravingCategory.trim()) {
    base.cravingCategory = product.cravingCategory.trim().slice(0, 30);
  }
  if (
    typeof product.rating === 'number' &&
    Number.isFinite(product.rating) &&
    product.rating >= 1 &&
    product.rating <= 5
  ) {
    base.rating = Math.round(product.rating * 10) / 10;
  }
  if (typeof product.isFamilyBox === 'boolean') {
    base.isFamilyBox = product.isFamilyBox;
  }
  if (Array.isArray(product.sizes) && product.sizes.length > 0) {
    base.sizes = product.sizes.slice(0, 8);
  }
  if (
    product.sizePriceDeltas &&
    typeof product.sizePriceDeltas === 'object' &&
    Object.keys(product.sizePriceDeltas).length > 0
  ) {
    const cleanDeltas: Record<string, number> = {};
    for (const [k, v] of Object.entries(product.sizePriceDeltas)) {
      if (typeof v === 'number' && Number.isFinite(v) && v >= 0) {
        cleanDeltas[k.slice(0, 30)] = Math.round(v);
      }
    }
    if (Object.keys(cleanDeltas).length > 0) {
      base.sizePriceDeltas = cleanDeltas;
    }
  }
  if (typeof product.descriptionKu === 'string' && product.descriptionKu.trim()) {
    base.descriptionKu = product.descriptionKu.trim().slice(0, 300);
  }
  if (typeof product.descriptionAr === 'string' && product.descriptionAr.trim()) {
    base.descriptionAr = product.descriptionAr.trim().slice(0, 300);
  }
  if (typeof product.descriptionEn === 'string' && product.descriptionEn.trim()) {
    base.descriptionEn = product.descriptionEn.trim().slice(0, 300);
  }
  if (Array.isArray(product.addons) && product.addons.length > 0) {
    base.addons = product.addons.slice(0, 12);
  }
  if (typeof product.material === 'string' && product.material.trim()) {
    base.material = product.material.trim().slice(0, 100);
  }
  if (typeof product.dimensions === 'string' && product.dimensions.trim()) {
    base.dimensions = product.dimensions.trim().slice(0, 80);
  }
  if (typeof product.isFragile === 'boolean') {
    base.isFragile = product.isFragile;
  }
  if (Array.isArray(product.colorSwatches) && product.colorSwatches.length > 0) {
    base.colorSwatches = product.colorSwatches.slice(0, 10);
  }
  if (typeof product.stock === 'number' && Number.isFinite(product.stock)) {
    base.stock = Math.max(0, Math.floor(product.stock));
  }
  if (typeof product.costPrice === 'number' && Number.isFinite(product.costPrice)) {
    base.costPrice = Math.max(0, Math.round(product.costPrice));
  }
  if (typeof product.referencePrice === 'number' && Number.isFinite(product.referencePrice)) {
    base.referencePrice = Math.max(0, Math.round(product.referencePrice));
  }
  if (typeof product.otherShopPrice === 'number' && Number.isFinite(product.otherShopPrice)) {
    base.otherShopPrice = Math.max(0, Math.round(product.otherShopPrice));
  }
  if (typeof product.verifiedAt === 'string' && product.verifiedAt.trim()) {
    base.verifiedAt = product.verifiedAt.trim().slice(0, 40);
  }
  if (typeof product.cashbackBoostIqd === 'number' && Number.isFinite(product.cashbackBoostIqd)) {
    base.cashbackBoostIqd = Math.max(0, Math.round(product.cashbackBoostIqd));
  }
  if (typeof product.cityId === 'string' && product.cityId.trim()) {
    base.cityId = product.cityId.trim().slice(0, 40);
  }
  if (typeof product.zoneId === 'string' && product.zoneId.trim()) {
    base.zoneId = product.zoneId.trim().slice(0, 40);
  }
  const isPerishable = Boolean(product.isPerishable);
  const rawOwnerType =
    product.ownerType === 'fba_merchant' || product.ownerType === 'investor_lot'
      ? product.ownerType
      : 'suppermart';
  const safeOwnerType = isPerishable ? 'suppermart' : rawOwnerType;
  base.isPerishable = isPerishable;
  base.ownerType = safeOwnerType;
  base.partnerId =
    safeOwnerType === 'suppermart'
      ? null
      : typeof product.partnerId === 'string' && product.partnerId.trim()
        ? product.partnerId.trim().slice(0, 80)
        : null;
  if (typeof product.shelfSlot === 'string' && product.shelfSlot.trim()) {
    base.shelfSlot = product.shelfSlot.trim().slice(0, 40);
  }
  if (typeof product.qtyOnShelf === 'number' && Number.isFinite(product.qtyOnShelf)) {
    base.qtyOnShelf = Math.max(0, Math.floor(product.qtyOnShelf));
  }
  if (typeof product.qtyInitial === 'number' && Number.isFinite(product.qtyInitial)) {
    base.qtyInitial = Math.max(0, Math.floor(product.qtyInitial));
  }
  if (typeof product.wholesaleCost === 'number' && Number.isFinite(product.wholesaleCost)) {
    base.wholesaleCost = Math.max(0, Math.round(product.wholesaleCost));
  }
  if (typeof product.sellingPrice === 'number' && Number.isFinite(product.sellingPrice)) {
    base.sellingPrice = Math.max(0, Math.round(product.sellingPrice));
  }
  if (
    typeof product.shelfRentMonthlyUsd === 'number' &&
    Number.isFinite(product.shelfRentMonthlyUsd)
  ) {
    base.shelfRentMonthlyUsd = Math.max(0, Number(product.shelfRentMonthlyUsd));
  }
  if (typeof product.commissionPct === 'number' && Number.isFinite(product.commissionPct)) {
    base.commissionPct = Math.max(0, Math.min(100, Number(product.commissionPct)));
  }
  if (typeof product.profitSharePct === 'number' && Number.isFinite(product.profitSharePct)) {
    base.profitSharePct = Math.max(0, Math.min(100, Number(product.profitSharePct)));
  }
  if (typeof product.receivedDate === 'string' && product.receivedDate.trim()) {
    base.receivedDate = product.receivedDate.trim().slice(0, 40);
  }
  if (typeof product.expiryDate === 'string' && product.expiryDate.trim()) {
    base.expiryDate = product.expiryDate.trim().slice(0, 40);
  } else if (product.expiryDate === null) {
    base.expiryDate = null;
  }
  base.bnplEligible = product.bnplEligible !== false;
  if (typeof product.highMargin === 'boolean') {
    base.highMargin = product.highMargin;
  }
  if (typeof product.vipWholesaleBundle === 'boolean') {
    base.vipWholesaleBundle = product.vipWholesaleBundle;
  }
  if (typeof product.isDaily250Deal === 'boolean') {
    base.isDaily250Deal = product.isDaily250Deal;
  }

  const resolvedCode = resolveProductItemCode(product).slice(0, 40);
  base.itemCode = resolvedCode;

  if (includeCreatedAt) {
    base.createdAt = serverTimestamp();
  }
  return base;
}

export async function saveProductAdmin(
  actor: AdminActor,
  product: Product,
  isNewRecord: boolean
): Promise<void> {
  const ref = doc(db, 'products', product.id);
  const path = `products/${product.id}`;
  const departmentId = resolveDepartmentId(product.departmentId);
  try {
    if (isNewRecord) {
      await setDoc(ref, buildProductWritePayload(product, true));
    } else {
      const existingSnap = await getDoc(ref);
      if (existingSnap.exists()) {
        await updateDoc(ref, buildProductWritePayload(product, false));
      } else {
        await setDoc(ref, buildProductWritePayload(product, true));
      }
    }
    await bumpCatalogMetaVersionAdmin(actor);
    await logAdminAction(
      actor,
      isNewRecord ? 'CREATE_PRODUCT' : 'UPDATE_PRODUCT',
      'products',
      product.id,
      `${isNewRecord ? 'Added' : 'Updated'} product ${product.nameEn} (${product.ourPrice} IQD) in ${departmentId}`,
      {
        departmentId,
        ourPrice: product.ourPrice,
        marketPrice: product.marketPrice,
        inStock: product.inStock !== false,
        isActive: product.isActive,
      }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteProductAdmin(
  actor: AdminActor,
  product: Product
): Promise<void> {
  const path = `products/${product.id}`;
  try {
    await deleteDoc(doc(db, 'products', product.id));
    await logAdminAction(
      actor,
      'DELETE_PRODUCT',
      'products',
      product.id,
      `Deleted product ${product.nameEn}`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Commits bulk price updates or Excel/CSV imports in chunked Firestore writeBatches (max 400 ops/batch).
 */
export async function bulkCommitProductsAdmin(
  actor: AdminActor,
  items: Array<{ product: Product; isNew: boolean }>,
  auditAction: 'BULK_PRICE_UPDATE' | 'CSV_IMPORT_PRODUCTS' | 'EXCEL_IMPORT_PRODUCTS',
  options?: {
    onProgress?: (done: number, total: number) => void;
    skippedCount?: number;
  }
): Promise<number> {
  const CHUNK_SIZE = 400;
  let committed = 0;
  let createdCount = 0;
  let updatedCount = 0;

  try {
    options?.onProgress?.(0, items.length);
    for (let i = 0; i < items.length; i += CHUNK_SIZE) {
      const slice = items.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(db);
      for (const entry of slice) {
        const ref = doc(db, 'products', entry.product.id);
        if (entry.isNew) {
          batch.set(ref, buildProductWritePayload(entry.product, true));
          createdCount += 1;
        } else {
          batch.update(ref, buildProductWritePayload(entry.product, false));
          updatedCount += 1;
        }
      }
      await batch.commit();
      committed += slice.length;
      options?.onProgress?.(committed, items.length);
    }

    const actionVerb =
      auditAction === 'EXCEL_IMPORT_PRODUCTS'
        ? 'Excel imported'
        : auditAction === 'CSV_IMPORT_PRODUCTS'
          ? 'CSV imported'
          : 'Bulk updated';

    await logAdminAction(
      actor,
      auditAction,
      'products',
      `batch_${committed}`,
      `${actionVerb} ${committed} products (${createdCount} new, ${updatedCount} updated${
        options?.skippedCount ? `, ${options.skippedCount} skipped` : ''
      })`,
      {
        count: committed,
        created: createdCount,
        updated: updatedCount,
        skipped: options?.skippedCount ?? 0,
      }
    );
    return committed;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'products/batch');
  }
}

// --- Weekly Excel Backup Status (Owner only: adminConfig/backups) ---

export async function fetchExcelBackupStatusAdmin(): Promise<ExcelBackupStatus> {
  try {
    const snap = await getDoc(doc(db, 'adminConfig', 'backups'));
    if (!snap.exists()) {
      return { lastExcelBackupAtMs: null, lastExcelBackupBy: '' };
    }
    const d = snap.data();
    return {
      lastExcelBackupAtMs: d.lastExcelBackupAt ? tsToMs(d.lastExcelBackupAt) : null,
      lastExcelBackupBy: String(d.lastExcelBackupBy || ''),
    };
  } catch (err) {
    console.warn('Could not read adminConfig/backups:', err);
    return { lastExcelBackupAtMs: null, lastExcelBackupBy: '' };
  }
}

export async function recordWeeklyExcelBackupAdmin(
  actor: AdminActor,
  stats: { productsCount: number; weeklyOrdersCount: number; filename: string }
): Promise<ExcelBackupStatus> {
  const actorEmail = (actor.email || auth.currentUser?.email || 'owner@suppermart.iq').slice(
    0,
    160
  );
  try {
    await setDoc(doc(db, 'adminConfig', 'backups'), {
      lastExcelBackupAt: serverTimestamp(),
      lastExcelBackupBy: actorEmail,
    });
    await logAdminAction(
      actor,
      'WEEKLY_EXCEL_BACKUP',
      'adminConfig',
      'backups',
      `Downloaded weekly Excel backup ${stats.filename} (${stats.productsCount} products, ${stats.weeklyOrdersCount} weekly orders)`,
      stats
    );
    return {
      lastExcelBackupAtMs: Date.now(),
      lastExcelBackupBy: actorEmail,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'adminConfig/backups');
  }
}

// --- Categories (Owner only) ---

export async function fetchAllCategoriesAdmin(): Promise<Category[]> {
  try {
    const snap = await getDocs(collection(db, 'categories'));
    return snap.docs
      .map((s) => {
        const d = s.data();
        return {
          id: s.id,
          nameKu: String(d.nameKu || ''),
          nameAr: String(d.nameAr || ''),
          nameEn: String(d.nameEn || ''),
          icon: String(d.icon || '🛒'),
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
    handleFirestoreError(error, OperationType.LIST, 'categories');
  }
}

function buildCategoryPayload(category: Category, sortOrderOverride?: number) {
  const payload: Record<string, unknown> = {
    id: category.id.trim().slice(0, 64),
    nameKu: category.nameKu.trim().slice(0, 80),
    nameAr: category.nameAr.trim().slice(0, 80),
    nameEn: category.nameEn.trim().slice(0, 80),
    icon: (category.icon || '🛒').slice(0, 90000),
    subcategories: category.subcategories.slice(0, 20),
    sortOrder: Math.max(
      0,
      Math.min(1000, Math.round(sortOrderOverride ?? category.sortOrder))
    ),
    isActive: Boolean(category.isActive),
    departmentId: resolveDepartmentId(category.departmentId),
  };
  if (typeof category.highMargin === 'boolean') {
    payload.highMargin = category.highMargin;
  }
  if (typeof category.imageUrl === 'string') {
    payload.imageUrl = category.imageUrl.trim().slice(0, 90000);
  }
  if (typeof category.bgColor === 'string' && category.bgColor.trim()) {
    payload.bgColor = category.bgColor.trim().slice(0, 40);
  }
  return payload;
}

export async function saveCategoryAdmin(
  actor: AdminActor,
  category: Category,
  isNew: boolean
): Promise<void> {
  const path = `categories/${category.id}`;
  const departmentId = resolveDepartmentId(category.departmentId);
  try {
    await setDoc(doc(db, 'categories', category.id), buildCategoryPayload(category));
    await bumpCatalogMetaVersionAdmin(actor);
    await logAdminAction(
      actor,
      isNew ? 'CREATE_CATEGORY' : 'UPDATE_CATEGORY',
      'categories',
      category.id,
      `${isNew ? 'Created' : 'Updated'} category ${category.nameEn} in ${departmentId}`,
      { departmentId }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCategoryAdmin(
  actor: AdminActor,
  category: Category
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'categories', category.id));
    await logAdminAction(
      actor,
      'DELETE_CATEGORY',
      'categories',
      category.id,
      `Deleted category ${category.nameEn}`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `categories/${category.id}`);
  }
}

export async function reorderCategoriesAdmin(
  actor: AdminActor,
  ordered: Category[]
): Promise<void> {
  try {
    const batch = writeBatch(db);
    ordered.forEach((cat, idx) => {
      batch.set(
        doc(db, 'categories', cat.id),
        buildCategoryPayload(cat, idx + 1)
      );
    });
    await batch.commit();
    await logAdminAction(
      actor,
      'REORDER_CATEGORIES',
      'categories',
      'order',
      `Reordered ${ordered.length} categories`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'categories');
  }
}

export async function seedMissingDefaultCategoriesAdmin(
  actor: AdminActor,
  existingCategories: Category[]
): Promise<number> {
  const missing = findMissingDefaultCategories(
    existingCategories,
    DEFAULT_15_CATEGORIES
  );
  if (missing.length === 0) return 0;

  try {
    const batch = writeBatch(db);
    const maxSort = existingCategories.reduce(
      (max, cat) => Math.max(max, Number(cat.sortOrder) || 0),
      0
    );
    missing.forEach((cat, idx) => {
      batch.set(
        doc(db, 'categories', cat.id),
        buildCategoryPayload(cat, maxSort > 0 ? maxSort + idx + 1 : cat.sortOrder)
      );
    });
    await batch.commit();
    await logAdminAction(
      actor,
      'SEED_DEFAULT_CATEGORIES',
      'categories',
      `defaults_${missing.length}`,
      `Loaded ${missing.length} default supermarket categories`,
      { addedIds: missing.map((c) => c.id) }
    );
    return missing.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'categories');
  }
}

/**
 * Auto-creates missing categories detected during an Excel (.xlsx) product import.
 * Strictly Owner-only (matching firestore.rules for categories writes).
 */
export async function autoCreateCategoriesBatchAdmin(
  actor: AdminActor,
  categoriesToCreate: Category[],
  existingCategories: Category[]
): Promise<number> {
  if (actor.role !== 'owner' || categoriesToCreate.length === 0) return 0;

  const existingIds = new Set(existingCategories.map((c) => c.id));
  const pending = categoriesToCreate.filter((cat) => cat.id && !existingIds.has(cat.id));
  if (pending.length === 0) return 0;

  try {
    const batch = writeBatch(db);
    const maxSort = existingCategories.reduce(
      (max, cat) => Math.max(max, Number(cat.sortOrder) || 0),
      0
    );
    pending.forEach((cat, idx) => {
      const sortOrder =
        cat.sortOrder > 0 && cat.sortOrder <= 1000
          ? cat.sortOrder
          : Math.min(1000, maxSort + idx + 1);
      batch.set(
        doc(db, 'categories', cat.id),
        buildCategoryPayload(cat, sortOrder)
      );
    });
    await batch.commit();
    await logAdminAction(
      actor,
      'AUTO_CREATE_CATEGORIES_EXCEL',
      'categories',
      `excel_${pending.length}`,
      `Auto-created ${pending.length} missing categories during Excel import`,
      { addedIds: pending.map((c) => c.id) }
    );
    return pending.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'categories');
  }
}

// --- Banners (Owner only) ---

export async function fetchAllBannersAdmin(): Promise<Banner[]> {
  try {
    const snap = await getDocs(collection(db, 'banners'));
    return snap.docs
      .map((s) => {
        const d = s.data();
        return {
          id: s.id,
          titleKu: String(d.titleKu || ''),
          titleAr: String(d.titleAr || ''),
          titleEn: String(d.titleEn || ''),
          imageUrl: String(d.imageUrl || ''),
          linkCategoryId: String(d.linkCategoryId || ''),
          sortOrder: Number(d.sortOrder || 0),
          isActive: Boolean(d.isActive),
        };
      })
      .sort((a, b) => a.sortOrder - b.sortOrder);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'banners');
  }
}

export async function saveBannerAdmin(
  actor: AdminActor,
  banner: Banner,
  isNew: boolean
): Promise<void> {
  try {
    await setDoc(doc(db, 'banners', banner.id), {
      id: banner.id.trim().slice(0, 64),
      titleKu: banner.titleKu.trim().slice(0, 140),
      titleAr: banner.titleAr.trim().slice(0, 140),
      titleEn: banner.titleEn.trim().slice(0, 140),
      imageUrl: (banner.imageUrl || '').slice(0, 90000),
      linkCategoryId: (banner.linkCategoryId || '').slice(0, 64),
      sortOrder: Math.max(0, Math.min(100, Math.round(banner.sortOrder))),
      isActive: Boolean(banner.isActive),
    });
    await bumpCatalogMetaVersionAdmin(actor);
    await logAdminAction(
      actor,
      isNew ? 'CREATE_BANNER' : 'UPDATE_BANNER',
      'banners',
      banner.id,
      `${isNew ? 'Created' : 'Updated'} banner ${banner.titleEn}`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `banners/${banner.id}`);
  }
}

export async function reorderBannersAdmin(
  actor: AdminActor,
  orderedBanners: Banner[]
): Promise<void> {
  try {
    const batch = writeBatch(db);
    orderedBanners.forEach((banner, idx) => {
      batch.set(doc(db, 'banners', banner.id), {
        id: banner.id.trim().slice(0, 64),
        titleKu: (banner.titleKu.trim() || banner.titleEn.trim() || 'ئۆفەر').slice(0, 140),
        titleAr: (banner.titleAr.trim() || banner.titleEn.trim() || 'عروض').slice(0, 140),
        titleEn: (banner.titleEn.trim() || banner.titleKu.trim() || 'Offer').slice(0, 140),
        imageUrl: (banner.imageUrl || '').slice(0, 90000),
        linkCategoryId: (banner.linkCategoryId || '').slice(0, 64),
        sortOrder: idx + 1,
        isActive: Boolean(banner.isActive),
      });
    });
    await batch.commit();
    await bumpCatalogMetaVersionAdmin(actor);
    await logAdminAction(
      actor,
      'REORDER_BANNERS',
      'banners',
      'order',
      `Reordered ${orderedBanners.length} hero banners`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'banners');
  }
}

export async function deleteBannerAdmin(
  actor: AdminActor,
  banner: Banner
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'banners', banner.id));
    await bumpCatalogMetaVersionAdmin(actor);
    await logAdminAction(
      actor,
      'DELETE_BANNER',
      'banners',
      banner.id,
      `Deleted banner ${banner.titleEn}`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `banners/${banner.id}`);
  }
}

// --- Store Settings & CMS Translations (Owner only) ---

export async function saveStoreSettingsAdmin(
  actor: AdminActor,
  settings: StoreSettings
): Promise<void> {
  try {
    const color = settings.primaryColor || settings.themeColor || '#15663C';
    const payload: Record<string, unknown> = {
      storeName: settings.storeName.trim().slice(0, 80),
      whatsappPhone: settings.whatsappPhone.trim(),
      deliveryFee: Math.max(0, Math.round(settings.deliveryFee)),
      minimumOrder: Math.max(0, Math.round(settings.minimumOrder)),
      isStoreOpen: Boolean(settings.isStoreOpen),
      deliveryHoursText: {
        ku: settings.deliveryHoursText.ku.trim().slice(0, 160),
        ar: settings.deliveryHoursText.ar.trim().slice(0, 160),
        en: settings.deliveryHoursText.en.trim().slice(0, 160),
      },
      maxOrdersPerHour: Math.max(
        0,
        Math.min(
          50,
          Math.round(
            Number.isFinite(settings.maxOrdersPerHour)
              ? settings.maxOrdersPerHour
              : 3
          )
        )
      ),
      themeColor: color.slice(0, 20),
      primaryColor: color.slice(0, 20),
      logoUrl: (settings.logoUrl || '').slice(0, 90000),
      homeSections: (settings.homeSections || []).slice(0, 10),
      contactLinks: (settings.contactLinks || []).slice(0, 15),
      lowBandwidthCategorySvgOnly: Boolean(settings.lowBandwidthCategorySvgOnly),
    };
    await setDoc(doc(db, 'settings', 'store'), payload);
    await logAdminAction(
      actor,
      'UPDATE_STORE_SETTINGS',
      'settings',
      'store',
      `Updated store settings (open=${settings.isStoreOpen}, fee=${settings.deliveryFee}, min=${settings.minimumOrder}, maxPerHour=${payload.maxOrdersPerHour}, lowBandwidth=${Boolean(settings.lowBandwidthCategorySvgOnly)})`,
      {
        isStoreOpen: settings.isStoreOpen,
        deliveryFee: settings.deliveryFee,
        minimumOrder: settings.minimumOrder,
        maxOrdersPerHour: payload.maxOrdersPerHour,
        primaryColor: color,
        lowBandwidthCategorySvgOnly: Boolean(settings.lowBandwidthCategorySvgOnly),
      }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'settings/store');
  }
}

export async function saveDepartmentsSettingsAdmin(
  actor: AdminActor,
  departments: Partial<Record<DepartmentId, DepartmentOverride>>
): Promise<void> {
  try {
    const cleanMap: Partial<Record<DepartmentId, DepartmentOverride>> = {};
    for (const [key, entry] of Object.entries(departments) as Array<
      [DepartmentId, DepartmentOverride | undefined]
    >) {
      if (!entry) continue;
      const cleanEntry: DepartmentOverride = {};
      if (typeof entry.isActive === 'boolean') {
        cleanEntry.isActive = entry.isActive;
      }
      if (typeof entry.imageUrl === 'string' && entry.imageUrl.trim()) {
        cleanEntry.imageUrl = entry.imageUrl.trim().slice(0, 90000);
      }
      cleanMap[key] = cleanEntry;
    }
    await setDoc(doc(db, 'settings', 'departments'), {
      departments: cleanMap,
      updatedAt: serverTimestamp(),
    });
    await logAdminAction(
      actor,
      'UPDATE_DEPARTMENTS_SETTINGS',
      'settings',
      'departments',
      'Updated Radial Launch Hub department visibility settings',
      cleanMap as Record<string, unknown>
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'settings/departments');
  }
}

export async function saveCmsTranslationsAdmin(
  actor: AdminActor,
  cms: CmsTranslationsDoc
): Promise<void> {
  try {
    await setDoc(doc(db, 'cms', 'translations'), {
      tagline: cms.tagline || {},
      savingsPrefix: cms.savingsPrefix || {},
      savingsSuffix: cms.savingsSuffix || {},
      confirmationNotice: cms.confirmationNotice || {},
      storeClosedTitle: cms.storeClosedTitle || {},
      storeClosedBody: cms.storeClosedBody || {},
      footerNotice: cms.footerNotice || {},
      deliveredThankYouTitle: cms.deliveredThankYouTitle || {},
      deliveredThankYouBody: cms.deliveredThankYouBody || {},
      updatedAt: serverTimestamp(),
    });
    await logAdminAction(
      actor,
      'UPDATE_CMS_TRANSLATIONS',
      'cms',
      'translations',
      'Updated trilingual storefront copy overrides'
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'cms/translations');
  }
}

// --- Customers & Blocklist ---

export async function fetchAllUsersAdmin(): Promise<UserProfile[]> {
  try {
    const snap = await getDocs(collection(db, 'users'));
    return snap.docs.map((s) => {
      const d = s.data();
      const gpsObj =
        d.gps && typeof d.gps.lat === 'number' && typeof d.gps.lng === 'number'
          ? { lat: d.gps.lat, lng: d.gps.lng }
          : d.location && typeof d.location.lat === 'number' && typeof d.location.lng === 'number'
            ? { lat: d.location.lat, lng: d.location.lng }
            : null;
      return {
        uid: String(d.uid || s.id),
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
        gps: gpsObj,
        location: gpsObj,
        language:
          d.language === 'ku' || d.language === 'ar' || d.language === 'en'
            ? d.language
            : 'ku',
        cart: Array.isArray(d.cart) ? d.cart : [],
        walletBalance:
          typeof d.walletBalance === 'number' && Number.isFinite(d.walletBalance)
            ? Math.max(0, Math.round(d.walletBalance))
            : 0,
        pendingCashback:
          typeof d.pendingCashback === 'number' && Number.isFinite(d.pendingCashback)
            ? Math.max(0, Math.round(d.pendingCashback))
            : 0,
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
        whatsappEnabled:
          typeof d.whatsappEnabled === 'boolean'
            ? d.whatsappEnabled
            : Boolean(d.whatsappOptIn ?? d.receiveWhatsappReceipts ?? true),
        whatsappOptIn: Boolean(d.whatsappOptIn ?? d.whatsappEnabled ?? true),
        verificationStatus:
          d.verificationStatus === 'verified' ||
          d.isVerified === true ||
          d.whatsappVerified === true
            ? 'verified'
            : 'pending',
        whatsappVerified: Boolean(
          d.whatsappVerified || d.verificationStatus === 'verified' || d.isVerified
        ),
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
        flexDueDate:
          typeof d.flexDueDate === 'string' && d.flexDueDate.trim() ? d.flexDueDate.trim() : null,
        flexOnTimeRepayments:
          typeof d.flexOnTimeRepayments === 'number' && Number.isFinite(d.flexOnTimeRepayments)
            ? Math.max(0, Math.floor(d.flexOnTimeRepayments))
            : 0,
        flexLateRepayments:
          typeof d.flexLateRepayments === 'number' && Number.isFinite(d.flexLateRepayments)
            ? Math.max(0, Math.floor(d.flexLateRepayments))
            : 0,
        flexOverdue: Boolean(d.flexOverdue),
        createdAt: d.createdAt ? tsToMs(d.createdAt) : null,
        updatedAt: d.updatedAt ? tsToMs(d.updatedAt) : null,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export async function verifyCustomerAdmin(
  actor: AdminActor,
  user: UserProfile
): Promise<void> {
  const uid = user.uid.trim();
  if (!uid) throw new Error('Customer UID is required');
  try {
    await setDoc(
      doc(db, 'users', uid),
      {
        verificationStatus: 'verified',
        isVerified: true,
        whatsappVerified: true,
        whatsappVerifiedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    await setDoc(
      doc(db, 'customers', uid),
      {
        verificationStatus: 'verified',
        isVerified: true,
        whatsappVerified: true,
        whatsappVerifiedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    ).catch(() => undefined);
    await logAdminAction(
      actor,
      'VERIFY_CUSTOMER',
      'users',
      uid,
      `Verified first-time customer ${user.fullName || user.phoneDisplay} (${user.phoneNormalized || user.phoneDisplay})`,
      { verificationStatus: 'verified', isVerified: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }
}

export async function fetchBlockedPhonesAdmin(): Promise<BlockedPhoneRecord[]> {
  try {
    const snap = await getDocs(collection(db, 'blockedPhones'));
    return snap.docs.map((s) => {
      const d = s.data();
      return {
        phoneNormalized: String(d.phoneNormalized || s.id),
        reason: String(d.reason || ''),
        blockedAtMs: tsToMs(d.blockedAt),
        blockedBy: String(d.blockedBy || ''),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'blockedPhones');
  }
}

export async function blockPhoneAdmin(
  actor: AdminActor,
  phoneRaw: string,
  reason: string
): Promise<void> {
  const normalized = normalizeIraqiPhone(phoneRaw);
  const phoneNormalized = normalized.valid ? normalized.phoneNormalized : phoneRaw.trim();
  if (!/^9647\d{9}$/.test(phoneNormalized)) {
    throw new Error('Invalid Iraqi mobile number');
  }
  const cleanReason = reason.trim().slice(0, 240);
  if (!cleanReason) throw new Error('Block reason is required');
  try {
    await setDoc(doc(db, 'blockedPhones', phoneNormalized), {
      phoneNormalized,
      reason: cleanReason,
      blockedAt: serverTimestamp(),
      blockedBy: actor.uid,
    });
    await logAdminAction(
      actor,
      'BLOCK_PHONE',
      'blockedPhones',
      phoneNormalized,
      `Blocked phone ${phoneNormalized}: ${cleanReason}`,
      { reason: cleanReason }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `blockedPhones/${phoneNormalized}`);
  }
}

export async function unblockPhoneAdmin(
  actor: AdminActor,
  phoneRaw: string
): Promise<void> {
  const normalized = normalizeIraqiPhone(phoneRaw);
  const phoneNormalized = normalized.valid ? normalized.phoneNormalized : phoneRaw.trim();
  try {
    await deleteDoc(doc(db, 'blockedPhones', phoneNormalized));
    await logAdminAction(
      actor,
      'UNBLOCK_PHONE',
      'blockedPhones',
      phoneNormalized,
      `Unblocked phone ${phoneNormalized}`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `blockedPhones/${phoneNormalized}`);
  }
}

// --- Date-Bounded Orders Query for Reports (Owner only) ---

export async function fetchOrdersInDateRangeAdmin(
  startMs: number,
  endMs: number
): Promise<OrderRecord[]> {
  try {
    const q = query(
      collection(db, 'orders'),
      where('createdAt', '>=', Timestamp.fromMillis(startMs)),
      where('createdAt', '<=', Timestamp.fromMillis(endMs)),
      orderBy('createdAt', 'desc')
    );
    const snap = await getDocs(q);
    return snap.docs.map(mapOrder);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'orders');
  }
}

// --- Audit Logs & Admin Users (Owner only) ---

export async function fetchAuditLogsAdmin(maxRows = 150): Promise<AuditLogEntry[]> {
  try {
    const q = query(
      collection(db, 'auditLogs'),
      orderBy('createdAt', 'desc'),
      limit(maxRows)
    );
    const snap = await getDocs(q);
    return snap.docs.map((s) => {
      const d = s.data();
      return {
        id: s.id,
        actorUid: String(d.actorUid || ''),
        actorEmail: String(d.actorEmail || ''),
        actorRole: d.actorRole === 'staff' ? 'staff' : 'owner',
        action: String(d.action || ''),
        targetCollection: String(d.targetCollection || ''),
        targetId: String(d.targetId || ''),
        details: String(d.details || ''),
        changes: String(d.changes || ''),
        createdAtMs: tsToMs(d.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'auditLogs');
  }
}

export async function fetchAdminUsersList(): Promise<AdminUserRecord[]> {
  try {
    const snap = await getDocs(collection(db, 'admins'));
    return snap.docs.map((s) => {
      const d = s.data();
      return {
        uid: s.id,
        email: String(d.email || ''),
        role: d.role === 'owner' ? 'owner' : 'staff',
        createdAtMs: tsToMs(d.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'admins');
  }
}

export async function saveAdminUserRecord(
  actor: AdminActor,
  uid: string,
  email: string,
  role: AdminRole
): Promise<void> {
  const cleanUid = uid.trim();
  const cleanEmail = email.trim().slice(0, 160);
  try {
    await setDoc(doc(db, 'admins', cleanUid), {
      email: cleanEmail,
      role,
      createdAt: serverTimestamp(),
    });
    await logAdminAction(
      actor,
      'UPSERT_ADMIN_USER',
      'admins',
      cleanUid,
      `Set admin role ${role} for ${cleanEmail}`,
      { email: cleanEmail, role }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `admins/${cleanUid}`);
  }
}

export async function deleteAdminUserRecord(
  actor: AdminActor,
  target: AdminUserRecord
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'admins', target.uid));
    await logAdminAction(
      actor,
      'DELETE_ADMIN_USER',
      'admins',
      target.uid,
      `Removed admin access for ${target.email}`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `admins/${target.uid}`);
  }
}

// --- Reward Rules, Multi-City Zones, Driver Dispatch & Cash Bank Settlement ---

export async function saveRewardRulesAdmin(
  actor: AdminActor,
  rules: RewardRulesConfig
): Promise<void> {
  const path = 'settings/rewardRules';
  try {
    await setDoc(doc(db, 'settings', 'rewardRules'), {
      ...rules,
      updatedAt: serverTimestamp(),
    });
    await logAdminAction(
      actor,
      'UPDATE_REWARD_RULES',
      'settings',
      'rewardRules',
      `Updated reward rules (base ${(rules.baseCashbackRate * 100).toFixed(1)}%, free delivery ${rules.freeDeliveryThresholdIqd} IQD, bonus ${rules.bonusTierCashbackIqd} IQD)`,
      { ...rules }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveAppOnboardingSettingsAdmin(
  actor: AdminActor,
  settings: Pick<AppOnboardingSettings, 'installVideoUrl'>
): Promise<void> {
  const path = 'settings/app';
  const cleanUrl = settings.installVideoUrl.trim().slice(0, 500);
  try {
    await setDoc(doc(db, 'settings', 'app'), {
      installVideoUrl: cleanUrl,
      requireSmsOtp: false,
      updatedAt: serverTimestamp(),
    });
    await logAdminAction(
      actor,
      'UPDATE_APP_ONBOARDING_SETTINGS',
      'settings',
      'app',
      `Updated onboarding install video URL (${cleanUrl ? 'set' : 'empty'})`,
      { installVideoUrl: cleanUrl }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveCityConfigAdmin(
  actor: AdminActor,
  city: CityConfig
): Promise<void> {
  const cleanId = city.id.trim().slice(0, 40);
  try {
    await setDoc(doc(db, 'cities', cleanId), {
      ...city,
      id: cleanId,
      updatedAt: serverTimestamp(),
    });
    await logAdminAction(
      actor,
      'UPSERT_CITY',
      'cities',
      cleanId,
      `Saved city ${city.nameEn} (active=${city.isActive})`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `cities/${cleanId}`);
  }
}

export async function saveZoneConfigAdmin(
  actor: AdminActor,
  zone: ZoneConfig
): Promise<void> {
  const cleanId = zone.id.trim().slice(0, 40);
  try {
    await setDoc(doc(db, 'zones', cleanId), {
      ...zone,
      id: cleanId,
      updatedAt: serverTimestamp(),
    });
    await logAdminAction(
      actor,
      'UPSERT_ZONE',
      'zones',
      cleanId,
      `Saved zone ${zone.nameEn} (${zone.deliveryFeeIqd} IQD, ETA ${zone.etaMinutes}m)`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `zones/${cleanId}`);
  }
}

export async function assignOrderDriverAdmin(
  actor: AdminActor,
  order: OrderRecord,
  driverName: string,
  driverPhone: string
): Promise<void> {
  const cleanName = driverName.trim().slice(0, 80);
  const cleanPhone = driverPhone.trim().slice(0, 24);
  try {
    await updateDoc(doc(db, 'orders', order.id), {
      driverName: cleanName,
      driverPhone: cleanPhone,
      updatedAt: serverTimestamp(),
    });
    await logAdminAction(
      actor,
      'ASSIGN_DRIVER',
      'orders',
      order.id,
      `Assigned driver ${cleanName} (${cleanPhone}) to ${order.orderNumber}`,
      { orderNumber: order.orderNumber, driverName: cleanName, driverPhone: cleanPhone }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${order.id}`);
  }
}

export interface DeliveredSettlementPayload {
  alreadyCredited: boolean;
  cashbackToCreditIqd: number;
  streakBonusIqd: number;
  totalCreditedIqd: number;
  nextStreakCount: number;
  nextStreakWindowStartMs: number;
  streakCompleted: boolean;
  scratchCard: SurpriseScratchCard | null;
  referralReleaseIqd: number;
  walletExpiresAtMs: number;
}

/**
 * Idempotently credits Cash Bank rewards, writes append-only ledger entries,
 * advances the customer's 3-order streak, and saves their Surprise Scratch Card
 * once an order is marked Delivered.
 */
export async function settleOrderDeliveredRewardsAdmin(
  actor: AdminActor,
  order: OrderRecord,
  settlement: DeliveredSettlementPayload
): Promise<{ settled: boolean; totalCreditedIqd: number }> {
  if (!order.userId || order.cashbackCredited === true || settlement.alreadyCredited) {
    return { settled: false, totalCreditedIqd: 0 };
  }

  const userRef = doc(db, 'users', order.userId);
  const orderRef = doc(db, 'orders', order.id);

  try {
    // Re-read order live for strict idempotency guard
    const freshOrderSnap = await getDoc(orderRef);
    if (freshOrderSnap.exists() && freshOrderSnap.data().cashbackCredited === true) {
      return { settled: false, totalCreditedIqd: 0 };
    }

    const userSnap = await getDoc(userRef);
    const prevWallet = userSnap.exists()
      ? Math.max(0, Math.round(Number(userSnap.data().walletBalance || 0)))
      : 0;
    const prevPending = userSnap.exists()
      ? Math.max(0, Math.round(Number(userSnap.data().pendingCashback || 0)))
      : 0;
    const orderPending = Math.max(0, Math.round(order.cashbackEarned ?? settlement.cashbackToCreditIqd));

    const nextWallet = prevWallet + Math.max(0, Math.round(settlement.totalCreditedIqd));
    const nextPending = Math.max(0, prevPending - orderPending);

    const batch = writeBatch(db);

    // 1. Mark order cashbackCredited = true
    batch.update(orderRef, {
      cashbackCredited: true,
      updatedAt: serverTimestamp(),
    });

    // 2. Update customer Cash Bank balance & clear pending
    if (userSnap.exists()) {
      batch.update(userRef, {
        walletBalance: nextWallet,
        pendingCashback: nextPending,
        walletExpiresAtMs: settlement.walletExpiresAtMs,
        updatedAt: serverTimestamp(),
      });
    }

    // 3. Append-only cashBankLedger entries
    if (settlement.cashbackToCreditIqd > 0) {
      batch.set(doc(db, 'cashBankLedger', `earn_${order.id}`), {
        userId: order.userId,
        orderId: order.id,
        orderNumber: order.orderNumber,
        type: 'earn',
        amountIqd: settlement.cashbackToCreditIqd,
        balanceAfterIqd: prevWallet + settlement.cashbackToCreditIqd,
        note: `Order ${order.orderNumber} delivered Cash Bank`,
        createdAt: serverTimestamp(),
      });
    }

    if (settlement.streakBonusIqd > 0) {
      batch.set(doc(db, 'cashBankLedger', `streak_${order.id}`), {
        userId: order.userId,
        orderId: order.id,
        orderNumber: order.orderNumber,
        type: 'streak_bonus',
        amountIqd: settlement.streakBonusIqd,
        balanceAfterIqd: nextWallet,
        note: `3-order streak bonus (${order.orderNumber})`,
        createdAt: serverTimestamp(),
      });
    }

    // 4. Append-only savingsLedger entry
    if (order.totalSavings > 0 || settlement.totalCreditedIqd > 0) {
      batch.set(doc(db, 'savingsLedger', `sav_${order.id}`), {
        userId: order.userId,
        orderId: order.id,
        orderNumber: order.orderNumber,
        savingsIqd: Math.max(0, Math.round(order.totalSavings || 0)),
        cashbackIqd: Math.max(0, Math.round(settlement.totalCreditedIqd)),
        createdAt: serverTimestamp(),
      });
    }

    // 5. Update streaks/{uid}
    batch.set(doc(db, 'streaks', order.userId), {
      userId: order.userId,
      completedOrdersInWindow: settlement.nextStreakCount,
      windowStartedAtMs: settlement.nextStreakWindowStartMs,
      lastDeliveredOrderId: order.id,
      updatedAt: serverTimestamp(),
    });

    // 6. Save Surprise Scratch Card if earned
    if (settlement.scratchCard) {
      batch.set(doc(db, 'scratchCards', settlement.scratchCard.id), {
        ...settlement.scratchCard,
        userId: order.userId,
        orderId: order.id,
        createdAt: serverTimestamp(),
      });
    }

    await batch.commit();

    // 7. Release any pending referral for this customer (non-blocking)
    if (settlement.referralReleaseIqd > 0) {
      try {
        const refQuery = query(
          collection(db, 'referrals'),
          where('refereeUid', '==', order.userId),
          where('status', '==', 'pending'),
          limit(1)
        );
        const refSnap = await getDocs(refQuery);
        if (!refSnap.empty) {
          const refDoc = refSnap.docs[0];
          const refData = refDoc.data();
          const referrerUid = String(refData.referrerUid || '');
          const bonus = settlement.referralReleaseIqd;

          await updateDoc(refDoc.ref, {
            status: 'credited',
            creditedOrderId: order.id,
            bonusIqd: bonus,
            updatedAt: serverTimestamp(),
          });

          if (referrerUid && referrerUid !== order.userId) {
            const referrerSnap = await getDoc(doc(db, 'users', referrerUid));
            if (referrerSnap.exists()) {
              const rWallet = Math.max(0, Math.round(Number(referrerSnap.data().walletBalance || 0)));
              await updateDoc(doc(db, 'users', referrerUid), {
                walletBalance: rWallet + bonus,
                updatedAt: serverTimestamp(),
              });
              await setDoc(doc(db, 'cashBankLedger', `ref_${order.id}_r`), {
                userId: referrerUid,
                orderId: order.id,
                orderNumber: order.orderNumber,
                type: 'referral_bonus',
                amountIqd: bonus,
                balanceAfterIqd: rWallet + bonus,
                note: `Referral reward from ${order.orderNumber}`,
                createdAt: serverTimestamp(),
              });
            }
          }
        }
      } catch (refErr) {
        console.warn('Referral release skipped:', refErr);
      }
    }

    await logAdminAction(
      actor,
      'SETTLE_ORDER_REWARDS',
      'orders',
      order.id,
      `Credited ${settlement.totalCreditedIqd} IQD Cash Bank for ${order.orderNumber}`,
      {
        orderNumber: order.orderNumber,
        cashbackToCreditIqd: settlement.cashbackToCreditIqd,
        streakBonusIqd: settlement.streakBonusIqd,
        hasScratchCard: Boolean(settlement.scratchCard),
      }
    );

    return { settled: true, totalCreditedIqd: settlement.totalCreditedIqd };
  } catch (error) {
    console.warn('Reward settlement failed:', error);
    return { settled: false, totalCreditedIqd: 0 };
  }
}

/**
 * Refunds reserved walletUsed and clears pendingCashback when an order is marked Cancelled or Fake.
 * Guarded by order.walletRefunded for strict idempotency.
 */
export async function refundOrderWalletOnCancelAdmin(
  actor: AdminActor,
  order: OrderRecord
): Promise<{ refunded: boolean; refundedIqd: number }> {
  const walletUsed = Math.max(0, Math.round(order.walletUsed ?? 0));
  const pendingEarn = Math.max(0, Math.round(order.cashbackEarned ?? 0));
  if (!order.userId || order.walletRefunded === true || (walletUsed === 0 && pendingEarn === 0)) {
    return { refunded: false, refundedIqd: 0 };
  }

  const orderRef = doc(db, 'orders', order.id);
  const userRef = doc(db, 'users', order.userId);

  try {
    const freshOrderSnap = await getDoc(orderRef);
    if (freshOrderSnap.exists() && freshOrderSnap.data().walletRefunded === true) {
      return { refunded: false, refundedIqd: 0 };
    }

    const userSnap = await getDoc(userRef);
    const batch = writeBatch(db);
    batch.update(orderRef, {
      walletRefunded: true,
      updatedAt: serverTimestamp(),
    });

    if (userSnap.exists()) {
      const prevWallet = Math.max(0, Math.round(Number(userSnap.data().walletBalance || 0)));
      const prevPending = Math.max(0, Math.round(Number(userSnap.data().pendingCashback || 0)));
      const nextWallet = prevWallet + walletUsed;
      const nextPending = Math.max(0, prevPending - pendingEarn);

      batch.update(userRef, {
        walletBalance: nextWallet,
        pendingCashback: nextPending,
        updatedAt: serverTimestamp(),
      });

      if (walletUsed > 0) {
        batch.set(doc(db, 'cashBankLedger', `refund_${order.id}`), {
          userId: order.userId,
          orderId: order.id,
          orderNumber: order.orderNumber,
          type: 'refund',
          amountIqd: walletUsed,
          balanceAfterIqd: nextWallet,
          note: `Refunded Cash Bank for cancelled order ${order.orderNumber}`,
          createdAt: serverTimestamp(),
        });
      }
    }

    await batch.commit();

    await logAdminAction(
      actor,
      'REFUND_ORDER_WALLET',
      'orders',
      order.id,
      `Refunded ${walletUsed} IQD wallet & cleared ${pendingEarn} IQD pending for ${order.orderNumber}`
    );

    return { refunded: true, refundedIqd: walletUsed };
  } catch (err) {
    console.warn('Wallet cancel refund skipped:', err);
    return { refunded: false, refundedIqd: 0 };
  }
}

export async function fetchDriverRatesAdmin(): Promise<DriverRateConfig> {
  const path = 'settings/driverRates';
  try {
    const snap = await getDoc(doc(db, 'settings', 'driverRates'));
    if (!snap.exists()) return { ...DEFAULT_DRIVER_RATE_CONFIG };
    const d = snap.data();
    return normalizeDriverRateConfig({
      baseFeeIqd: Number(d.baseFeeIqd ?? DEFAULT_DRIVER_RATE_CONFIG.baseFeeIqd),
      perKmRateIqd: Number(d.perKmRateIqd ?? DEFAULT_DRIVER_RATE_CONFIG.perKmRateIqd),
      targetDurationMinutes: Number(
        d.targetDurationMinutes ?? DEFAULT_DRIVER_RATE_CONFIG.targetDurationMinutes
      ),
      fastArrivalBonusIqd: Number(
        d.fastArrivalBonusIqd ?? DEFAULT_DRIVER_RATE_CONFIG.fastArrivalBonusIqd
      ),
      storeLat: typeof d.storeLat === 'number' ? d.storeLat : DEFAULT_DRIVER_RATE_CONFIG.storeLat,
      storeLng: typeof d.storeLng === 'number' ? d.storeLng : DEFAULT_DRIVER_RATE_CONFIG.storeLng,
      updatedAtMs: tsToMs(d.updatedAt),
    });
  } catch (error) {
    console.warn('Could not load driver rates, falling back to defaults:', error);
    return { ...DEFAULT_DRIVER_RATE_CONFIG };
  }
}

export async function saveDriverRatesAdmin(
  actor: AdminActor,
  rates: DriverRateConfig
): Promise<DriverRateConfig> {
  const path = 'settings/driverRates';
  const normalized = normalizeDriverRateConfig(rates);
  try {
    await setDoc(doc(db, 'settings', 'driverRates'), {
      baseFeeIqd: normalized.baseFeeIqd,
      perKmRateIqd: normalized.perKmRateIqd,
      targetDurationMinutes: normalized.targetDurationMinutes,
      fastArrivalBonusIqd: normalized.fastArrivalBonusIqd,
      storeLat: normalized.storeLat ?? DEFAULT_DRIVER_RATE_CONFIG.storeLat,
      storeLng: normalized.storeLng ?? DEFAULT_DRIVER_RATE_CONFIG.storeLng,
      updatedAt: serverTimestamp(),
    });
    await logAdminAction(
      actor,
      'UPDATE_DRIVER_RATES',
      'settings',
      'driverRates',
      `Updated driver rates: Base ${normalized.baseFeeIqd} IQD, ${normalized.perKmRateIqd} IQD/km, Target ${normalized.targetDurationMinutes}m, Fast Bonus ${normalized.fastArrivalBonusIqd} IQD`
    );
    return { ...normalized, updatedAtMs: Date.now() };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
    return normalized;
  }
}

export async function fetchAllDriversAdmin(): Promise<DriverAccountRecord[]> {
  const path = 'drivers';
  try {
    const snap = await getDocs(query(collection(db, 'drivers'), limit(150)));
    return snap.docs
      .map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          name: String(d.name || ''),
          phone: String(d.phone || ''),
          phoneNormalized: String(d.phoneNormalized || docSnap.id),
          driverCode: String(d.driverCode || ''),
          pin: String(d.pin || ''),
          vehicle: typeof d.vehicle === 'string' ? d.vehicle : '',
          isActive: d.isActive !== false,
          createdAtMs: tsToMs(d.createdAt),
          updatedAtMs: tsToMs(d.updatedAt),
        } as DriverAccountRecord;
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  } catch (error) {
    console.warn('Could not load drivers roster:', error);
    return [];
  }
}

export async function saveDriverAccountAdmin(
  actor: AdminActor,
  input: {
    id?: string;
    name: string;
    phone: string;
    driverCode?: string;
    pin: string;
    vehicle?: string;
    isActive?: boolean;
  }
): Promise<DriverAccountRecord> {
  const normalizedPhone = normalizeDriverIdentifier(input.phone);
  const driverId = (input.id?.trim() || normalizedPhone || `drv_${Date.now()}`).replace(
    /[^a-zA-Z0-9_-]/g,
    ''
  );
  const cleanPin = normalizeDriverPin(input.pin);
  if (cleanPin.length !== 4) {
    throw new Error('Driver PIN must be exactly 4 digits.');
  }
  const cleanName = input.name.trim().slice(0, 80);
  if (cleanName.length < 2) {
    throw new Error('Driver name must be at least 2 characters.');
  }
  const cleanPhone = input.phone.trim().slice(0, 24);
  const cleanCode = (input.driverCode?.trim() || `DRV-${driverId.slice(-4)}`).slice(0, 32);
  const cleanVehicle = (input.vehicle?.trim() || 'Motorcycle').slice(0, 60);
  const isActive = input.isActive !== false;

  const path = `drivers/${driverId}`;
  try {
    const ref = doc(db, 'drivers', driverId);
    const existing = await getDoc(ref);
    await setDoc(
      ref,
      {
        id: driverId,
        name: cleanName,
        phone: cleanPhone,
        phoneNormalized: normalizedPhone.slice(0, 32),
        driverCode: cleanCode,
        pin: cleanPin,
        vehicle: cleanVehicle,
        isActive,
        ...(existing.exists() ? {} : { createdAt: serverTimestamp() }),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    await logAdminAction(
      actor,
      existing.exists() ? 'UPDATE_DRIVER' : 'CREATE_DRIVER',
      'drivers',
      driverId,
      `${existing.exists() ? 'Updated' : 'Created'} driver ${cleanName} (${cleanPhone})`
    );
    return {
      id: driverId,
      name: cleanName,
      phone: cleanPhone,
      phoneNormalized: normalizedPhone,
      driverCode: cleanCode,
      pin: cleanPin,
      vehicle: cleanVehicle,
      isActive,
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

export async function deleteDriverAccountAdmin(
  actor: AdminActor,
  driver: DriverAccountRecord
): Promise<void> {
  const path = `drivers/${driver.id}`;
  try {
    await deleteDoc(doc(db, 'drivers', driver.id));
    await logAdminAction(
      actor,
      'DELETE_DRIVER',
      'drivers',
      driver.id,
      `Deleted driver ${driver.name} (${driver.phone})`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Warehouse / Retail Picker Staff CRUD ---

function mapWarehouseStaff(
  snap: QueryDocumentSnapshot<DocumentData>
): WarehouseStaffRecord {
  const d = snap.data();
  return {
    id: snap.id,
    name: String(d.name || snap.id),
    username: String(d.username || snap.id).toLowerCase(),
    passwordHash: String(d.passwordHash || ''),
    assignedZone: typeof d.assignedZone === 'string' ? d.assignedZone : 'Main Warehouse',
    isActive: d.isActive !== false,
    ordersPackedCount:
      typeof d.ordersPackedCount === 'number' && Number.isFinite(d.ordersPackedCount)
        ? Math.max(0, Math.round(d.ordersPackedCount))
        : 0,
    totalPackingSeconds:
      typeof d.totalPackingSeconds === 'number' && Number.isFinite(d.totalPackingSeconds)
        ? Math.max(0, Math.round(d.totalPackingSeconds))
        : 0,
    fastestPackingSeconds:
      typeof d.fastestPackingSeconds === 'number' && Number.isFinite(d.fastestPackingSeconds)
        ? Math.max(0, Math.round(d.fastestPackingSeconds))
        : null,
    createdAtMs: d.createdAt ? tsToMs(d.createdAt) : undefined,
    updatedAtMs: d.updatedAt ? tsToMs(d.updatedAt) : undefined,
  };
}

export async function fetchAllWarehouseStaffAdmin(): Promise<WarehouseStaffRecord[]> {
  const path = 'warehouseStaff';
  try {
    const snap = await getDocs(collection(db, 'warehouseStaff'));
    return snap.docs
      .map(mapWarehouseStaff)
      .sort((a, b) => a.name.localeCompare(b.name));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return [];
  }
}

export async function saveWarehouseStaffAdmin(
  actor: AdminActor,
  input: {
    id?: string;
    name: string;
    username: string;
    password?: string;
    existingPasswordHash?: string;
    assignedZone?: string;
    isActive?: boolean;
  }
): Promise<WarehouseStaffRecord> {
  const cleanName = input.name.trim().slice(0, 80);
  const cleanUsername = normalizePortalUsername(input.username).slice(0, 40);
  if (!cleanName || cleanUsername.length < 3) {
    throw new Error('Staff name and username (min 3 chars) are required.');
  }
  const staffId = cleanUsername;
  const cleanZone = (input.assignedZone || 'Main Warehouse').trim().slice(0, 60);
  const isActive = input.isActive !== false;

  const passwordTrimmed = (input.password || '').trim();
  const passwordHash = passwordTrimmed
    ? await computePortalCredentialHash(WAREHOUSE_AUTH_SALT, cleanUsername, passwordTrimmed)
    : input.existingPasswordHash || '';

  if (!passwordHash) {
    throw new Error('Password is required when creating a new warehouse employee.');
  }

  const path = `warehouseStaff/${staffId}`;
  try {
    const ref = doc(db, 'warehouseStaff', staffId);
    const existing = await getDoc(ref);
    await setDoc(
      ref,
      {
        id: staffId,
        name: cleanName,
        username: cleanUsername,
        passwordHash,
        assignedZone: cleanZone,
        isActive,
        ...(existing.exists()
          ? {}
          : {
              ordersPackedCount: 0,
              totalPackingSeconds: 0,
              fastestPackingSeconds: null,
              createdAt: serverTimestamp(),
            }),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    await logAdminAction(
      actor,
      existing.exists() ? 'UPDATE_WAREHOUSE_STAFF' : 'CREATE_WAREHOUSE_STAFF',
      'warehouseStaff',
      staffId,
      `${existing.exists() ? 'Updated' : 'Created'} warehouse picker ${cleanName} (${cleanUsername})`
    );
    return {
      id: staffId,
      name: cleanName,
      username: cleanUsername,
      passwordHash,
      assignedZone: cleanZone,
      isActive,
      ordersPackedCount: existing.exists()
        ? Number(existing.data().ordersPackedCount || 0)
        : 0,
      totalPackingSeconds: existing.exists()
        ? Number(existing.data().totalPackingSeconds || 0)
        : 0,
      fastestPackingSeconds: existing.exists()
        ? (existing.data().fastestPackingSeconds ?? null)
        : null,
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

export async function deleteWarehouseStaffAdmin(
  actor: AdminActor,
  staff: WarehouseStaffRecord
): Promise<void> {
  const path = `warehouseStaff/${staff.id}`;
  try {
    await deleteDoc(doc(db, 'warehouseStaff', staff.id));
    await logAdminAction(
      actor,
      'DELETE_WAREHOUSE_STAFF',
      'warehouseStaff',
      staff.id,
      `Deleted warehouse picker ${staff.name} (${staff.username})`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Owner Security Credentials (`settings/ownerAuth` + `adminConfig/ownerAuthSecret`) ---

export async function fetchOwnerAuthSettingsAdmin(): Promise<OwnerAuthSettings> {
  try {
    const snap = await getDoc(doc(db, 'settings', 'ownerAuth'));
    if (!snap.exists()) {
      return {
        username: DEFAULT_OWNER_USERNAME,
        salt: OWNER_AUTH_SALT,
      };
    }
    const d = snap.data();
    return {
      username:
        typeof d.username === 'string' && d.username.trim()
          ? normalizePortalUsername(d.username)
          : DEFAULT_OWNER_USERNAME,
      salt:
        typeof d.salt === 'string' && d.salt.trim()
          ? d.salt.trim()
          : OWNER_AUTH_SALT,
      updatedAtMs: d.updatedAt ? tsToMs(d.updatedAt) : undefined,
      updatedBy: typeof d.updatedBy === 'string' ? d.updatedBy : undefined,
    };
  } catch {
    return {
      username: DEFAULT_OWNER_USERNAME,
      salt: OWNER_AUTH_SALT,
    };
  }
}

export async function saveOwnerAuthCredentialsAdmin(
  actor: AdminActor,
  input: { username: string; newPassword: string }
): Promise<OwnerAuthSettings> {
  const cleanUsername = normalizePortalUsername(input.username).slice(0, 40);
  const cleanPassword = input.newPassword.trim();
  if (cleanUsername.length < 3) {
    throw new Error('Owner username must be at least 3 characters.');
  }
  if (cleanPassword.length < 6) {
    throw new Error('Owner password must be at least 6 characters.');
  }

  const salt = OWNER_AUTH_SALT;
  const passwordHash = await computePortalCredentialHash(
    salt,
    cleanUsername,
    cleanPassword
  );

  try {
    await setDoc(
      doc(db, 'settings', 'ownerAuth'),
      {
        username: cleanUsername,
        salt,
        updatedBy: actor.email || actor.uid,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    await setDoc(
      doc(db, 'adminConfig', 'ownerAuthSecret'),
      {
        username: cleanUsername,
        salt,
        passwordHash,
        updatedBy: actor.email || actor.uid,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    await logAdminAction(
      actor,
      'UPDATE_OWNER_CREDENTIALS',
      'settings',
      'ownerAuth',
      `Updated owner login credentials for username "${cleanUsername}"`
    );
    return {
      username: cleanUsername,
      salt,
      updatedAtMs: Date.now(),
      updatedBy: actor.email || actor.uid,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'settings/ownerAuth');
    throw error;
  }
}

/**
 * Ensures the 4-device live test accounts (`staff1`/`1234`, `driver1`/`1234`,
 * and `owner`/`Suppermart@2026` if not yet initialized) exist in Firestore.
 */
export async function ensureDefaultTestAccountsSeededAdmin(
  actor: AdminActor
): Promise<{ createdStaff: boolean; createdDriver: boolean; initializedOwner: boolean }> {
  let createdStaff = false;
  let createdDriver = false;
  let initializedOwner = false;

  const staffRef = doc(db, 'warehouseStaff', DEFAULT_WAREHOUSE_TEST_USERNAME);
  const staffSnap = await getDoc(staffRef);
  if (!staffSnap.exists()) {
    await setDoc(staffRef, {
      id: DEFAULT_WAREHOUSE_TEST_USERNAME,
      name: 'Karwan Picker (Test)',
      username: DEFAULT_WAREHOUSE_TEST_USERNAME,
      passwordHash: DEFAULT_WAREHOUSE_TEST_PASSWORD_HASH,
      assignedZone: 'Erbil Central Aisle',
      isActive: true,
      ordersPackedCount: 0,
      totalPackingSeconds: 0,
      fastestPackingSeconds: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    createdStaff = true;
  }

  const driverRef = doc(db, 'drivers', 'driver1');
  const driverSnap = await getDoc(driverRef);
  if (!driverSnap.exists()) {
    await setDoc(driverRef, {
      id: 'driver1',
      name: 'Soran Express (Test)',
      phone: '0750 111 2233',
      phoneNormalized: '9647501112233',
      driverCode: 'driver1',
      pin: '1234',
      vehicle: 'Motorcycle · Erbil',
      isActive: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    createdDriver = true;
  }

  const ownerAuthRef = doc(db, 'settings', 'ownerAuth');
  const ownerAuthSnap = await getDoc(ownerAuthRef);
  if (!ownerAuthSnap.exists()) {
    await setDoc(ownerAuthRef, {
      username: DEFAULT_OWNER_USERNAME,
      salt: OWNER_AUTH_SALT,
      updatedBy: actor.email || actor.uid,
      updatedAt: serverTimestamp(),
    });
    await setDoc(doc(db, 'adminConfig', 'ownerAuthSecret'), {
      username: DEFAULT_OWNER_USERNAME,
      salt: OWNER_AUTH_SALT,
      passwordHash: DEFAULT_OWNER_PASSWORD_HASH,
      updatedBy: actor.email || actor.uid,
      updatedAt: serverTimestamp(),
    });
    initializedOwner = true;
  }

  return { createdStaff, createdDriver, initializedOwner };
}



