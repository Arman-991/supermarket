export type Language = 'ku' | 'ar' | 'en';

export type TextDirection = 'ltr' | 'rtl';

export type AppView = 'market' | 'categories' | 'quicklist' | 'orders' | 'profile';

export type DepartmentId =
  | 'grocery'
  | 'clothes'
  | 'cosmetics'
  | 'home'
  | 'electronics'
  | 'food-restaurants';

export type OrderDepartmentId = DepartmentId | 'mixed';

export interface DepartmentOverride {
  imageUrl?: string;
  isActive?: boolean;
}

export interface DepartmentsSettingsDoc {
  departments: Partial<Record<DepartmentId, DepartmentOverride>>;
  updatedAtMs?: number;
}

export interface DepartmentConfigItem {
  id: DepartmentId;
  orbitIndex: number;
  nameKu: string;
  nameAr: string;
  nameEn: string;
  imageUrl: string;
  isActive: boolean;
  isPrimary?: boolean;
}

export type ProductSection = 'deals' | 'popular' | 'new' | 'recommended';

export type OrderStatus =
  | 'Pending'
  | 'New'
  | 'Called'
  | 'Confirmed'
  | 'Packing'
  | 'Ready for Pickup'
  | 'Bought'
  | 'Accepted'
  | 'On the Way'
  | 'Delivered'
  | 'Cancelled'
  | 'Fake';

export type AsyncStatus = 'loading' | 'ready' | 'error';

export type AdminRole = 'owner' | 'staff';

export type AdminTabId =
  | 'orders'
  | 'warehouse'
  | 'products'
  | 'categories'
  | 'media'
  | 'customers'
  | 'drivers'
  | 'home'
  | 'settings'
  | 'security'
  | 'reports'
  | 'audit'
  | 'admins';

export interface BrandingSettings {
  logoTextUrl: string;
  logoIconUrl: string;
  splashVideoUrl: string;
  installVideoUrl: string;
  updatedAtMs?: number;
}

export interface DeliveryHoursText {
  ku: string;
  ar: string;
  en: string;
}

export interface HomeSectionConfig {
  id: ProductSection;
  visible: boolean;
  sortOrder: number;
}

export type ContactLinkType = 'whatsapp' | 'phone' | 'instagram' | 'facebook';

export interface ContactLinkItem {
  id: string;
  type: ContactLinkType;
  labelKu: string;
  labelAr: string;
  labelEn: string;
  url: string;
  visible: boolean;
  sortOrder: number;
}

export interface StoreSettings {
  storeName: string;
  whatsappPhone: string;
  deliveryFee: number;
  minimumOrder: number;
  isStoreOpen: boolean;
  deliveryHoursText: DeliveryHoursText;
  maxOrdersPerHour: number;
  themeColor: string;
  primaryColor?: string;
  logoUrl?: string;
  homeSections?: HomeSectionConfig[];
  contactLinks?: ContactLinkItem[];
  lowBandwidthCategorySvgOnly?: boolean;
}

export type TrilingualPartial = Partial<Record<Language, string>>;

export interface CmsTranslationsDoc {
  tagline?: TrilingualPartial;
  savingsPrefix?: TrilingualPartial;
  savingsSuffix?: TrilingualPartial;
  confirmationNotice?: TrilingualPartial;
  storeClosedTitle?: TrilingualPartial;
  storeClosedBody?: TrilingualPartial;
  footerNotice?: TrilingualPartial;
  deliveredThankYouTitle?: TrilingualPartial;
  deliveredThankYouBody?: TrilingualPartial;
}

export interface CustomerNotificationItem {
  id: string;
  orderId: string;
  orderNumber: string;
  customerName?: string;
  departmentId?: OrderDepartmentId;
  orderSavings: number;
  lifetimeSavings: number;
  deliveredOrderCount: number;
  createdAtMs: number;
  read: boolean;
}

export interface Subcategory {
  id: string;
  nameKu: string;
  nameAr: string;
  nameEn: string;
}

export interface Category {
  id: string;
  nameKu: string;
  nameAr: string;
  nameEn: string;
  icon: string;
  imageUrl?: string;
  bgColor?: string;
  legacyCategoryIds?: string[];
  subcategories: Subcategory[];
  sortOrder: number;
  isActive: boolean;
  departmentId?: DepartmentId;
}

export interface ProductAddon {
  id: string;
  nameKu: string;
  nameAr: string;
  nameEn: string;
  price: number;
}

export interface Product {
  id: string;
  itemCode?: string;
  sku?: string;
  categoryId: string;
  subcategoryId: string;
  nameKu: string;
  nameAr: string;
  nameEn: string;
  size: string;
  ourPrice: number;
  marketPrice: number;
  referencePrice?: number;
  verifiedAt?: string | null;
  marketPriceNote?: string;
  marketPriceUpdatedAt?: string | null;
  imageUrl: string;
  section: ProductSection;
  inStock?: boolean;
  stock?: number;
  inventoryTracked?: boolean;
  costPrice?: number;
  cashbackBoostIqd?: number;
  cityId?: string;
  zoneId?: string;
  unitWeightGrams?: number;
  unitVolumeMl?: number;
  showInDeals?: boolean;
  showInPopular?: boolean;
  isNew?: boolean;
  isActive: boolean;
  departmentId?: DepartmentId;
  restaurantName?: string;
  prepTime?: string;
  descriptionKu?: string;
  descriptionAr?: string;
  descriptionEn?: string;
  addons?: ProductAddon[];
  brand?: string;
  warranty?: string;
  sizes?: string[];
  colors?: string[];
  variants?: string[];
  material?: string;
  dimensions?: string;
  isFragile?: boolean;
  colorSwatches?: string[];
  createdAt?: string | number | null;
  updatedAt?: string | number | null;
}

export interface Banner {
  id: string;
  titleKu: string;
  titleAr: string;
  titleEn: string;
  imageUrl: string;
  linkCategoryId: string;
  sortOrder: number;
  isActive: boolean;
}

export interface GpsCoordinates {
  lat: number;
  lng: number;
}

export interface DriverLocation {
  lat: number;
  lng: number;
  heading: number;
  updatedAt: number;
}

export interface CartItem {
  productId: string;
  quantity: number;
  selectedSize?: string;
  selectedColor?: string;
  selectedVariant?: string;
  selectedOptionLabel?: string;
  selectedAddonIds?: string[];
  kitchenNote?: string;
  /** Local-only product snapshot fallback (stripped before writing cart to Firestore users/{uid}) */
  productSnapshot?: Product;
}

export interface SavedWeeklyList {
  id: string;
  name: string;
  productIds: string[];
  updatedAtMs: number;
}

export interface UserProfile {
  uid: string;
  name?: string;
  fullName: string;
  phone?: string;
  phoneDisplay: string;
  phoneNormalized: string;
  whatsappNumber?: string;
  addressText: string;
  neighborhoodNote?: string;
  buildingNotes: string;
  gps: GpsCoordinates | null;
  location?: GpsCoordinates | null;
  language: Language;
  cart: CartItem[];
  favoriteIds?: string[];
  cityId?: string;
  zoneId?: string;
  walletBalance?: number;
  pendingCashback?: number;
  walletExpiresAtMs?: number | null;
  totalOrders?: number;
  totalSpentIqd?: number;
  totalSavingsIqd?: number;
  onboardingCompleted?: boolean;
  salaryDay?: number | null;
  referralCode?: string;
  referredBy?: string | null;
  referredByCode?: string | null;
  whatsappOptIn?: boolean;
  whatsappVerified?: boolean;
  whatsappVerifiedAt?: string | number | null;
  receiveWhatsappReceipts?: boolean;
  savedLists?: SavedWeeklyList[];
  onesignalExternalId?: string;
  onesignalSubscriptionId?: string | null;
  oneSignalSubscriptionId?: string | null;
  pushEnabled?: boolean;
  fcmToken?: string | null;
  webPushToken?: string | null;
  pushPlatform?: string;
  createdAt?: string | number | null;
  updatedAt?: string | number | null;
}

export interface AppOnboardingSettings {
  installVideoUrl: string;
  requireSmsOtp: boolean;
  updatedAtMs?: number;
}

export interface OneSignalPushConfig {
  appId: string;
  restApiKey: string;
  enabled: boolean;
  updatedAtMs?: number;
}

export interface ExcelBackupStatus {
  lastExcelBackupAtMs: number | null;
  lastExcelBackupBy: string;
}

export interface ProfileFormInput {
  fullName: string;
  phoneInput: string;
  whatsappNumber?: string;
  whatsappVerified?: boolean;
  receiveWhatsappReceipts?: boolean;
  addressText: string;
  neighborhoodNote?: string;
  buildingNotes: string;
  gps: GpsCoordinates | null;
  language: Language;
  referredBy?: string | null;
}

export interface ProfileValidationErrors {
  fullName?: 'required' | 'too_short';
  phoneInput?: 'required' | 'invalid_iraqi';
  addressText?: 'required' | 'too_short';
}

export interface ResolvedCartLine {
  product: Product;
  quantity: number;
  lineTotal: number;
  lineSavings: number;
  selectedSize?: string;
  selectedColor?: string;
  selectedVariant?: string;
  selectedOptionLabel?: string;
  selectedAddons?: ProductAddon[];
  addonsUnitTotal?: number;
  kitchenNote?: string;
}

export interface LiveCartSummary {
  itemCount: number;
  subtotal: number;
  totalSavings: number;
  deliveryFee: number;
  grandTotal: number;
  minimumOrder: number;
  meetsMinimumOrder: boolean;
  remainingForMinimum: number;
  freeDeliveryUnlocked?: boolean;
  bonusCashBankUnlocked?: boolean;
  estimatedCashbackEarned?: number;
  maxWalletRedeemable?: number;
  walletApplied?: number;
  codPayable?: number;
}

export interface OrderItemSnapshot {
  productId: string;
  itemCode?: string;
  sku?: string;
  imageUrl?: string;
  nameKu: string;
  nameAr: string;
  nameEn: string;
  size: string;
  quantity: number;
  ourPrice: number;
  marketPrice: number;
  costPrice?: number;
  cashbackBoostIqd?: number;
  lineTotal: number;
  restaurantName?: string;
  brand?: string;
  warranty?: string;
  selectedSize?: string;
  selectedColor?: string;
  selectedVariant?: string;
  selectedOptionLabel?: string;
  selectedAddons?: ProductAddon[];
  kitchenNote?: string;
  isFragile?: boolean;
}

export interface WebPushSubscriptionJSON {
  endpoint: string;
  expirationTime?: number | null;
  keys: {
    p256dh: string;
    auth: string;
  };
}

export interface OrderRecord {
  id: string;
  orderNumber: string;
  userId: string;
  customerName: string;
  phoneDisplay: string;
  phoneNormalized: string;
  addressText: string;
  buildingNotes: string;
  gps: GpsCoordinates | null;
  location?: GpsCoordinates | null;
  googleMapsUrl: string;
  items: OrderItemSnapshot[];
  subtotal: number;
  totalSavings: number;
  deliveryFee: number;
  grandTotal: number;
  status: OrderStatus;
  departmentId?: OrderDepartmentId;
  cityId?: string;
  zoneId?: string;
  deliverySlot?: string;
  landmarkNote?: string;
  whatsappOptIn?: boolean;
  assignedDriverId?: string;
  driverName?: string;
  driverPhone?: string;
  orderCode?: string;
  packingStartedAtMs?: number;
  packingCompletedAtMs?: number;
  packingDurationSeconds?: number;
  packingDurationMinutes?: number;
  packedById?: string;
  packedByName?: string;
  collectedProductIds?: string[];
  acceptedAtMs?: number;
  pickedUpAtMs?: number;
  deliveredAtMs?: number;
  actualDurationMinutes?: number;
  targetDurationMinutes?: number;
  timeVarianceMinutes?: number;
  earlyMinutes?: number;
  delayMinutes?: number;
  timingStatus?: 'Early / On-Time' | 'Delayed';
  distanceKm?: number;
  feePerOrderIqd?: number;
  estimatedDeliveryMinutes?: number;
  estimatedArrivalAt?: number;
  liveDistanceKm?: number;
  liveEtaMinutes?: number;
  driverLocation?: DriverLocation | null;
  walletUsed?: number;
  cashbackEarned?: number;
  cashbackCredited?: boolean;
  walletRefunded?: boolean;
  customerStatsSynced?: boolean;
  codTotal?: number;
  grossMarginIqd?: number;
  customerLanguage?: Language;
  customerFcmToken?: string;
  customerPushToken?: string;
  pushSubscription?: WebPushSubscriptionJSON | null;
  pushEnabled?: boolean;
  oneSignalSubscriptionId?: string | null;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface DriverRateConfig {
  baseFeeIqd: number;
  perKmRateIqd: number;
  targetDurationMinutes: number;
  fastArrivalBonusIqd: number;
  storeLat?: number;
  storeLng?: number;
  updatedAtMs?: number;
}

export interface DriverAccountRecord {
  id: string;
  name: string;
  phone: string;
  phoneNormalized: string;
  driverCode: string;
  pin: string;
  vehicle?: string;
  isActive: boolean;
  createdAtMs?: number;
  updatedAtMs?: number;
}

export interface WarehouseStaffRecord {
  id: string;
  name: string;
  username: string;
  passwordHash: string;
  assignedZone: string;
  isActive: boolean;
  ordersPackedCount?: number;
  totalPackingSeconds?: number;
  fastestPackingSeconds?: number | null;
  activeOrderId?: string | null;
  lastActiveAtMs?: number;
  createdAtMs?: number;
  updatedAtMs?: number;
}

export interface OwnerAuthSettings {
  username: string;
  salt: string;
  primaryGoogleEmail?: string | null;
  backupGoogleEmail?: string | null;
  failedAttempts?: number;
  lockoutUntil?: number | null;
  lastOwnerLoginAtMs?: number | null;
  passwordUpdatedAtMs?: number | null;
  updatedBy?: string;
  updatedAtMs?: number;
}

export interface RewardRulesConfig {
  enabled: boolean;
  cashbackPercent: number;
  baseCashbackRate: number;
  minOrderToEarn: number;
  minOrderToRedeem: number;
  minOrderIqd: number;
  defaultDeliveryFeeIqd: number;
  maxRedeemPercent: number;
  expiryDays: number;
  cashbackExpiryDays: number;
  maxRewardShareOfMargin: number;
  streakTargetOrders: number;
  streakWindowDays: number;
  streakRewardIqd: number;
  streakBonusIqd: number;
  referralRewardIqd: number;
  referralBonusIqd: number;
  freeDeliveryThresholdIqd: number;
  bonusCashBankThresholdIqd: number;
  bonusTierThresholdIqd: number;
  bonusCashBankRewardIqd: number;
  bonusTierCashbackIqd: number;
  surpriseMinOrderIqd: number;
  surpriseExpiryDays: number;
  updatedAtMs?: number;
}

export interface CashBankLedgerEntry {
  id: string;
  userId: string;
  orderId?: string;
  orderNumber?: string;
  type:
    | 'earn'
    | 'redeem'
    | 'refund'
    | 'streak'
    | 'streak_bonus'
    | 'scratch'
    | 'scratch_card'
    | 'referral'
    | 'referral_bonus'
    | 'expire';
  amountIqd: number;
  balanceAfterIqd?: number;
  note?: string;
  expiresAtMs?: number | null;
  createdAtMs: number;
}

export interface SavingsLedgerEntry {
  id: string;
  userId: string;
  orderId: string;
  orderNumber: string;
  verifiedSavingsIqd?: number;
  savingsIqd: number;
  cashBankEarnedIqd?: number;
  cashbackIqd: number;
  createdAtMs: number;
}

export interface StreakRecord {
  userId: string;
  completedOrders: number;
  completedOrdersInWindow?: number;
  targetOrders?: number;
  windowStartMs: number;
  windowStartedAtMs?: number;
  windowEndsAtMs?: number;
  lastOrderId?: string;
  lastDeliveredOrderId?: string;
  rewardUnlockedCount?: number;
  updatedAtMs: number;
}

export interface SurpriseScratchCard {
  id: string;
  userId: string;
  orderId: string;
  orderNumber?: string;
  type: 'cashback' | 'free_delivery';
  rewardType?: 'cashbank' | 'free_delivery';
  amountIqd: number;
  rewardAmountIqd?: number;
  minOrderIqd: number;
  labelKu: string;
  labelAr: string;
  labelEn: string;
  revealed: boolean;
  claimed: boolean;
  expiresAtMs: number;
  createdAtMs: number;
}

export interface ReferralRecord {
  id: string;
  referrerUid?: string;
  referredUid?: string;
  refereeUid?: string;
  referrerCode?: string;
  referralCode?: string;
  rewardIqd?: number;
  bonusIqd?: number;
  status: 'pending' | 'released' | 'credited';
  orderId?: string;
  createdAtMs: number;
  releasedAtMs?: number | null;
}

export interface CityConfig {
  id: string;
  nameKu: string;
  nameAr: string;
  nameEn: string;
  currency: string;
  isActive: boolean;
  defaultDeliveryFee?: number;
  defaultDeliveryFeeIqd: number;
  defaultMinimumOrder?: number;
  operatingHours?: DeliveryHoursText;
}

export interface ZoneConfig {
  id: string;
  cityId: string;
  nameKu: string;
  nameAr: string;
  nameEn: string;
  deliveryFee?: number;
  deliveryFeeIqd: number;
  minimumOrder?: number;
  etaMinutes: number;
  isActive: boolean;
}

export type DeliverySlotOption = string;

export interface DeliverySlotPreset {
  id: string;
  kind: 'express' | 'scheduled';
  labelKu: string;
  labelAr: string;
  labelEn: string;
  etaTextKu: string;
  etaTextAr: string;
  etaTextEn: string;
}

export interface OrderAdminNote {
  id: string;
  authorUid: string;
  authorEmail: string;
  note: string;
  createdAtMs: number;
}

export interface BlockedPhoneRecord {
  phoneNormalized: string;
  reason: string;
  blockedAtMs: number;
  blockedBy: string;
}

export interface AdminUserRecord {
  uid: string;
  email: string;
  role: AdminRole;
  createdAtMs?: number;
}

export interface AuditLogEntry {
  id: string;
  actorUid: string;
  actorEmail: string;
  actorRole: AdminRole;
  action: string;
  targetCollection: string;
  targetId: string;
  details: string;
  changes: string;
  createdAtMs: number;
}
