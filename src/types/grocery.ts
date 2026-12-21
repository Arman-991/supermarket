export type Language = 'ku' | 'ar' | 'en';

export type TextDirection = 'ltr' | 'rtl';

export type AppView =
  | 'market'
  | 'categories'
  | 'quicklist'
  | 'orders'
  | 'profile'
  | 'membership';

export type DepartmentId =
  | 'grocery'
  | 'pharmacy'
  | 'flowers-gifts'
  | 'cosmetics'
  | 'home'
  | 'food-restaurants'
  | 'sweets-nuts'
  | 'clothes'
  | 'baby-toys'
  | 'pet-shop'
  | 'electronics'
  | 'mobile-cards';

export type OrderDepartmentId = DepartmentId | 'mixed';

export type DepartmentOrbitRing = 'inner' | 'outer';

export type OrderPaymentMethod = 'cod' | 'flex_70_30';

export type MembershipTier = 'silver' | 'gold' | 'platinum';

export type CashBankEntrySource =
  | 'cashback'
  | 'signup'
  | 'referral'
  | 'story'
  | 'bnpl_bonus'
  | 'salary_bonus'
  | 'admin';

export interface WalletLedgerEntry {
  id: string;
  amount: number;
  remaining: number;
  source: CashBankEntrySource;
  createdAt: string;
  expiresAt: string;
  description: string;
}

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
  orbitRing: DepartmentOrbitRing;
  clockPosition: number;
  angleDeg: number;
  nameKu: string;
  nameAr: string;
  nameEn: string;
  imageUrl: string;
  isActive: boolean;
  isPrimary?: boolean;
  isExpress?: boolean;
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
  | 'ceo'
  | 'orders'
  | 'warehouse'
  | 'storeControl'
  | 'seasonalMask'
  | 'quickPrices'
  | 'membership'
  | 'sponsoredAds'
  | 'topPromoters'
  | 'products'
  | 'investors'
  | 'flex'
  | 'growth'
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

export type FunnelEventName =
  | 'app_open'
  | 'onboarding_completed'
  | 'product_viewed'
  | 'deal_250_unlocked'
  | 'add_to_cart'
  | 'checkout_started'
  | 'bnpl_selected'
  | 'referral_applied'
  | 'order_placed'
  | 'order_delivered_paid'
  | 'order_cancelled'
  | 'story_claim_submitted';

export interface FunnelEventRecord {
  id: string;
  eventName: FunnelEventName;
  sessionId: string;
  uid?: string | null;
  orderId?: string | null;
  productId?: string | null;
  code?: string | null;
  valueIqd?: number;
  language?: Language;
  createdAtMs: number;
}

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
  /** High-margin category eligible for Gold (5%) and Platinum (8%) instant Club discounts */
  highMargin?: boolean;
}

export interface ProductAddon {
  id: string;
  nameKu: string;
  nameAr: string;
  nameEn: string;
  price: number;
}

export type RestaurantCravingCategory =
  | 'kebab'
  | 'burger'
  | 'pizza'
  | 'shawarma'
  | 'kurdish'
  | 'crispy'
  | 'sweets'
  | 'breakfast';

export type RestaurantPriorityFilter =
  | 'fastest'
  | 'best_price'
  | 'top_rated'
  | 'deals'
  | 'family_box';

export type SponsoredAdPlacement = 'in_feed' | 'top_slider';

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
  otherShopPrice?: number;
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
  prepTimeMinutes?: number;
  cravingCategory?: RestaurantCravingCategory;
  rating?: number;
  isFamilyBox?: boolean;
  sizePriceDeltas?: Record<string, number>;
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
  // Investor & FBA Merchant Inventory Ownership & Shelf-Tracking Fields
  ownerType?: ProductOwnerType;
  partnerId?: string | null;
  isPerishable?: boolean;
  shelfSlot?: string;
  qtyOnShelf?: number;
  qtyInitial?: number;
  wholesaleCost?: number;
  sellingPrice?: number;
  shelfRentMonthlyUsd?: number;
  commissionPct?: number;
  profitSharePct?: number;
  receivedDate?: string | null;
  expiryDate?: string | null;
  // SupperMart Flex 70/30 BNPL eligibility (default true; false for top-up cards, cigarettes, wholesale baby formula, etc.)
  bnplEligible?: boolean;
  // SupperMart Club high-margin & Platinum VIP wholesale flags
  highMargin?: boolean;
  vipWholesaleBundle?: boolean;
  // Daily 250 IQD Loss-Leader Deal (max 3 active pinned staples, unlocked at 15,000 IQD non-deal cart)
  isDaily250Deal?: boolean;
  // Paid Product Ranking & Sponsored Brand Fields
  displayPriority?: number;
  isSponsored?: boolean;
  brandName?: string;
  sponsorBadgeText?: string;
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
  whatsappEnabled?: boolean;
  whatsappVerified?: boolean;
  whatsappVerifiedAt?: string | number | null;
  receiveWhatsappReceipts?: boolean;
  savedLists?: SavedWeeklyList[];
  // Direct First-Time Verification status (Admin verifies via Phone/WhatsApp call)
  verificationStatus?: 'pending' | 'verified';
  // SupperMart Flex 70/30 BNPL & SupperMart Club Membership fields
  isVerified?: boolean;
  completedPaidOrders?: number;
  membershipTier?: MembershipTier | 'standard';
  membershipExpiry?: string | null;
  monthlySpendIqd?: number;
  monthlySpendKey?: string;
  cumulativeSpendIqd?: number;
  isFoundingMember?: boolean;
  platinumMysteryGiftMonth?: string | null;
  walletEntries?: WalletLedgerEntry[];
  flexEligible?: boolean;
  flexCreditLimit?: number;
  flexBalanceOwed?: number;
  flexDueDate?: string | null;
  flexOnTimeRepayments?: number;
  flexLateRepayments?: number;
  flexOverdue?: boolean;
  // Physical VIP & 4-Tier Membership Card activation record
  vipMembership?: VipMembershipProfile | null;
  membership?: CustomerCardMembership | null;
  cashBankBalance?: number;
  referredByPromoCode?: string | null;
  createdAt?: string | number | null;
  updatedAt?: string | number | null;
}

export interface AppOnboardingSettings {
  installVideoUrl: string;
  requireSmsOtp?: boolean;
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
  whatsappEnabled?: boolean;
  whatsappVerified?: boolean;
  receiveWhatsappReceipts?: boolean;
  verificationStatus?: 'pending' | 'verified';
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
  partnerInventorySynced?: boolean;
  partnerInventoryRestored?: boolean;
  codTotal?: number;
  // SupperMart Flex 70/30 BNPL split payment metadata
  paymentMethod?: OrderPaymentMethod;
  flexEligibleSubtotalIqd?: number;
  flexExcludedSubtotalIqd?: number;
  flexUpfront70Iqd?: number;
  flexDeferred30Iqd?: number;
  flexSettlePreviousAmountIqd?: number;
  flexCollectNowIqd?: number;
  flexLedgerSynced?: boolean;
  flexUpfrontCollectedIqd?: number;
  // SupperMart Club membership perks, upgrades, and Warehouse priority flags
  membershipTierAtOrder?: MembershipTier;
  membershipFeeUpgradeTier?: 'gold' | 'platinum' | null;
  membershipFeeIqd?: number;
  clubDiscountIqd?: number;
  clubDeliveryFeeSavedIqd?: number;
  clubTotalSavingsIqd?: number;
  warehousePriorityPick?: boolean;
  warehouseMysteryGift?: boolean;
  salaryWeekBonusEligible?: boolean;
  clubRewardsSettled?: boolean;
  // Viral Acquisition: Personal Referral & Influencer Campaign Promo Codes + Daily 250 IQD Deal
  promoCode?: string | null;
  promoCodeType?: 'referral' | 'campaign' | null;
  promoDiscountIqd?: number;
  referrerUid?: string | null;
  referralRewardSettled?: boolean;
  hasDaily250Deal?: boolean;
  daily250DealProductId?: string | null;
  // Physical 4-Tier Membership Card order & active tier checkout perks
  containsMembershipCard?: boolean;
  membershipPlanId?: string | null;
  membershipTierId?: MembershipCardTierId | null;
  memberDiscountIqd?: number;
  priorityDispatchLabel?: string | null;
  isVipOrder?: boolean;
  membershipCode?: string | null;
  vipDiscountAmount?: number;
  grossMarginIqd?: number;
  customerLanguage?: Language;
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
    | 'story_bonus'
    | 'flex_repayment_bonus'
    | 'salary_bonus'
    | 'founding_bonus'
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
  refereeName?: string;
  referrerCode?: string;
  referralCode?: string;
  rewardIqd?: number;
  bonusIqd?: number;
  status: 'pending' | 'released' | 'credited' | 'cancelled';
  orderId?: string;
  orderNumber?: string;
  creditedOrderId?: string;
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

// --- Investor & FBA Merchant Portal Types ---

export type ProductOwnerType = 'suppermart' | 'fba_merchant' | 'investor_lot';

export type PartnerType = 'fba_merchant' | 'investor_lot';

export type PartnerLang = 'en' | 'ckb' | 'ar';

export type PartnerCurrency = 'IQD' | 'USD';

export type PartnerDailyAlertMode = 'always' | 'only_if_sold';

export interface PartnerRecord {
  id: string;
  name: string;
  phone: string;
  hasWhatsApp: boolean;
  preferredLang: PartnerLang;
  displayCurrency: PartnerCurrency;
  partnerType: PartnerType;
  dailyAlertMode: PartnerDailyAlertMode;
  usdToIqdRate: number;
  bankOrWalletNote: string;
  active: boolean;
  loginEmail?: string | null;
  lastAlertSentDate?: string | null;
  createdAtMs?: number;
  updatedAtMs?: number;
}

export interface PartnerSaleRecord {
  id: string;
  partnerId: string;
  orderId: string;
  orderRef: string;
  productId: string;
  productNameEn: string;
  productNameKu: string;
  productNameAr: string;
  shelfSlot: string;
  ownerType: PartnerType;
  quantity: number;
  unitSellingPrice: number;
  unitWholesaleCost: number;
  grossRevenueIqd: number;
  commissionPct: number;
  profitSharePct: number;
  platformFeeIqd: number;
  partnerNetEarnedIqd: number;
  status: 'active' | 'cancelled';
  soldDate: string; // YYYY-MM-DD
  soldAtMs: number;
}

export interface PartnerPayoutRecord {
  id: string;
  partnerId: string;
  periodMonth: string; // YYYY-MM
  unitsSold: number;
  grossSalesIqd: number;
  commissionOrShareIqd: number;
  shelfRentUsd: number;
  shelfRentIqd: number;
  usdToIqdRate: number;
  netPayoutIqd: number;
  status: 'pending' | 'paid';
  paidAtMs?: number | null;
  paidNote?: string;
  createdAtMs?: number;
  updatedAtMs?: number;
}

export interface PartnerActionRequest {
  id: string;
  partnerId: string;
  partnerName: string;
  productId: string;
  productNameEn: string;
  productNameKu: string;
  productNameAr: string;
  shelfSlot: string;
  requestType: 'restock' | 'flash_discount';
  requestedQty?: number | null;
  suggestedDiscountPct?: number | null;
  note: string;
  status: 'pending' | 'approved' | 'rejected';
  adminNote?: string;
  createdAtMs: number;
  updatedAtMs: number;
}

// --- SupperMart Flex 70/30 BNPL Configuration ---

export interface FlexSettingsConfig {
  enabled: boolean;
  starterLimitIqd: number;
  upgradedLimitIqd: number;
  repaymentsForUpgrade: number;
  minVerifiedOrders: number;
  repaymentBonusIqd: number;
  dueDays: number;
  fibAccount: string;
  fastPayAccount: string;
  nassWalletAccount: string;
  whatsappVerifyPhone: string;
  excludedCategoryIds: string[];
  updatedAtMs?: number;
}

// --- SupperMart Club 3-Tier Membership & Campaign Configuration ---

export interface ClubSettingsConfig {
  enabled: boolean;
  silverFreeDeliveryDays: number;
  silverIntroMinOrderIqd: number;
  silverRegularMinOrderIqd: number;
  silverCashbackPct: number;
  goldPriceIqd: number;
  goldDurationDays: number;
  goldAutoUnlockMonthlySpendIqd: number;
  goldMinOrderIqd: number;
  goldCashbackPct: number;
  goldHighMarginDiscountPct: number;
  platinumPriceIqd: number;
  platinumDurationDays: number;
  platinumAutoUnlockCumulativeSpendIqd: number;
  platinumMinOrderIqd: number;
  platinumCashbackPct: number;
  platinumHighMarginDiscountPct: number;
  highMarginCategoryKeys: string[];
  promoCreditExpiryDays: number;
  cashbackCreditExpiryDays: number;
  conciergeWhatsAppPhone: string;
  founding500Enabled: boolean;
  founding500TotalSpots: number;
  founding500ClaimedCount: number;
  founding500BonusIqd: number;
  founding500GoldDays: number;
  salaryWeekEnabled: boolean;
  salaryWeekStartDay: number;
  salaryWeekEndDay: number;
  salaryWeekMinOrderIqd: number;
  salaryWeekBonusIqd: number;
  salaryWeekGoldDays: number;
  updatedAtMs?: number;
}

// --- Viral Acquisition & Retention Types ---

export interface ReferralCodeLookup {
  code: string;
  uid: string;
  firstName: string;
  phoneHash?: string;
}

export type StoryClaimPlatform = 'instagram' | 'snapchat' | 'tiktok';

export type StoryClaimStatus = 'pending_review' | 'approved' | 'rejected';

export interface StoryClaimRecord {
  id: string;
  uid: string;
  customerName: string;
  phoneDisplay: string;
  phoneNormalized: string;
  orderId: string;
  orderNumber: string;
  platform: StoryClaimPlatform;
  socialHandle: string;
  screenshotDataUrl?: string | null;
  bonusIqd: number;
  status: StoryClaimStatus;
  reviewedBy?: string | null;
  adminNote?: string | null;
  createdAtMs: number;
  updatedAtMs: number;
}

export type PromoDiscountType = 'fixed_iqd' | 'percent';

export interface PromoCodeRecord {
  id: string;
  code: string;
  ownerName: string;
  discountType: PromoDiscountType;
  discountValue: number;
  minOrderIqd: number;
  firstOrderOnly: boolean;
  expiryDate?: string | null; // ISO date YYYY-MM-DD or full ISO string
  maxUses?: number | null; // 0 or null = unlimited
  active: boolean;
  usesCount?: number;
  createdAtMs?: number;
  updatedAtMs?: number;
}

export interface PromoCodeAnalyticsRow {
  promo: PromoCodeRecord;
  totalUses: number;
  uniqueNewCustomers: number;
  deliveredPaidOrders: number;
  cancelledFailedCod: number;
  deliveredRevenueIqd: number;
  totalDiscountGivenIqd: number;
}

// --- Splash Video App Config (`settings/appConfig`) ---

export interface AppSplashConfig {
  splashVideoUrl: string;
  splashVideoVersion: number;
  splashEnabled: boolean;
  splashMaxDurationSec: number;
  updatedAtMs?: number;
}

// --- Luxury 4-Tier Membership Card System ---

export type MembershipCardTierId = 'silver' | 'gold' | 'platinum' | 'vip';

export interface NormalUserBaselineRules {
  freeDeliveryMinIqd: number;
  discountPercent: number;
  cashBankPercent: number;
  baseDeliveryFeeIqd: number;
  priorityLabelEn: string;
  priorityLabelKu: string;
  priorityLabelAr: string;
}

export interface MembershipTierRule {
  tierId: MembershipCardTierId;
  enabled: boolean;
  codePrefix: string;
  nameKu: string;
  nameAr: string;
  nameEn: string;
  taglineKu: string;
  taglineAr: string;
  taglineEn: string;
  priceIqd: number;
  validityDays: number;
  discountPercent: number;
  freeDeliveryMinIqd: number; // 0 means Always Free Delivery
  cashBankPercent: number;
  priorityLevel: number; // 1 Silver, 2 Gold, 3 Platinum, 4 VIP
  priorityLabelKu: string;
  priorityLabelAr: string;
  priorityLabelEn: string;
  benefitsKu: string[];
  benefitsAr: string[];
  benefitsEn: string[];
}

export type MembershipTiersMap = Record<MembershipCardTierId, MembershipTierRule>;

export interface CustomerCardMembership {
  active: boolean;
  tierId: MembershipCardTierId;
  code: string;
  planName: string;
  discountPercent: number;
  freeDeliveryMinIqd: number;
  freeDelivery: boolean;
  cashBankPercent: number;
  cashbackMultiplier: number;
  priorityLabel: string;
  activatedAt: number;
  expiresAt: number;
}

export interface VipMembershipProfile {
  active: boolean;
  tierId?: MembershipCardTierId;
  code: string;
  planName: string;
  discountPercent: number;
  freeDeliveryMinIqd?: number;
  freeDelivery: boolean;
  cashBankPercent?: number;
  cashbackMultiplier: number;
  priorityLabel?: string;
  activatedAt?: number | null;
  expiresAt: number;
}

export type MembershipCodeStatus = 'unused' | 'active' | 'expired' | 'revoked';

export interface MembershipCodeRecord {
  code: string;
  status: MembershipCodeStatus;
  tierId?: MembershipCardTierId;
  planId: string;
  planName: string;
  priceIqd: number;
  validityDays: number;
  discountPercent: number;
  freeDeliveryMinIqd?: number;
  freeDelivery: boolean;
  cashBankPercent?: number;
  cashbackMultiplier: number;
  priorityLabel?: string;
  note?: string;
  linkedOrderId?: string | null;
  activatedByUid?: string | null;
  activatedByName?: string | null;
  activatedByPhone?: string | null;
  activatedAtMs?: number | null;
  expiresAtMs?: number | null;
  createdAtMs: number;
  updatedAtMs?: number;
}

export interface MembershipPlanConfig {
  enabled: boolean;
  planId: string;
  cardNameKu: string;
  cardNameAr: string;
  cardNameEn: string;
  priceIqd: number;
  validityDays: number;
  discountPercent: number;
  freeDelivery: boolean;
  cashbackMultiplier: number;
  benefitsKu: string[];
  benefitsAr: string[];
  benefitsEn: string[];
}

// --- In-Feed Sponsored Brand Ads ---

export interface SponsoredBrandAd {
  id: string;
  brandName: string;
  headlineKu: string;
  headlineAr: string;
  headlineEn: string;
  taglineKu: string;
  taglineAr: string;
  taglineEn: string;
  logoUrl: string;
  bannerImageUrl: string;
  linkedProductIds: string[];
  departmentId: DepartmentId | 'all';
  adPlacement?: SponsoredAdPlacement;
  badgeTextKu?: string;
  badgeTextAr?: string;
  badgeTextEn?: string;
  active: boolean;
  sortOrder: number;
  clicksCount: number;
  impressionsCount: number;
  createdAtMs?: number;
  updatedAtMs?: number;
}

// --- "Top Person Promo" Monthly Affiliate System ---

export type PromoterRateMode = 'auto_tier' | 'fixed_250' | 'fixed_500' | 'custom';

export interface PromoRulesConfig {
  enabled: boolean;
  minMonthlyOrderIqd: number; // default 30000
  baseRewardPerPersonIqd: number; // default 250
  topRewardPerPersonIqd: number; // default 500
  topTierMinBuyers: number; // default 50
  qualificationMode: 'single_or_cumulative';
}

export interface PromoterRecord {
  code: string; // doc ID, uppercase e.g. ARMAN25
  fullName: string;
  phone: string;
  phoneNormalized: string;
  customerUid?: string | null;
  rateMode: PromoterRateMode;
  customRateIqd?: number | null;
  active: boolean;
  notes?: string;
  createdAtMs: number;
  updatedAtMs?: number;
}

export interface PromoterBuyerStat {
  key: string;
  name: string;
  phone: string;
  uid?: string | null;
  totalDeliveredIqd: number;
  orderCount: number;
  qualified: boolean;
  lastOrderId?: string;
  lastOrderAtMs?: number;
}

export interface PromoMonthlyStatRecord {
  id: string; // `${CODE}_${YYYY-MM}`
  code: string;
  monthKey: string; // YYYY-MM
  buyers: Record<string, PromoterBuyerStat>;
  processedOrderIds?: string[];
  totalInvitedBuyers: number;
  qualifiedBuyerCount: number;
  totalDeliveredRevenueIqd: number;
  effectiveRateIqd: number;
  calculatedEarningsIqd: number;
  updatedAtMs: number;
}

export type PromoPayoutStatus = 'pending' | 'paid_cash' | 'credited_cashbank';

export interface PromoPayoutRecord {
  id: string; // `${CODE}_${YYYY-MM}`
  code: string;
  monthKey: string;
  promoterName: string;
  promoterPhone: string;
  customerUid?: string | null;
  qualifiedBuyerCount: number;
  ratePerPersonIqd: number;
  amountIqd: number;
  status: PromoPayoutStatus;
  settledAtMs?: number | null;
  settledBy?: string | null;
  note?: string;
  createdAtMs: number;
  updatedAtMs?: number;
}

export interface CashBankTransactionRecord {
  id: string;
  uid: string;
  type: 'promoter_payout' | 'order_cashback' | 'admin_credit' | 'redemption';
  amountIqd: number;
  referenceId: string;
  note: string;
  createdAtMs: number;
  createdBy?: string | null;
}

// --- Master Store Values & Rules (`settings/storeConfig`) ---

export interface StoreMasterConfig {
  // Pricing & Delivery Controls
  deliveryFeeIqd: number;
  freeDeliveryThresholdIqd: number;
  minimumOrderIqd: number;
  cashBankPercent: number;
  currencyLabelKu: string;
  currencyLabelAr: string;
  currencyLabelEn: string;
  flashBannerEnabled: boolean;
  flashBannerKu: string;
  flashBannerAr: string;
  flashBannerEn: string;
  // Operations & Contact Controls
  whatsappNumber: string;
  supportPhone: string;
  instagramUrl: string;
  facebookUrl: string;
  isStoreOpen: boolean;
  closedMessageKu: string;
  closedMessageAr: string;
  closedMessageEn: string;
  workingHoursKu: string;
  workingHoursAr: string;
  workingHoursEn: string;
  estimatedDeliveryTimeKu: string;
  estimatedDeliveryTimeAr: string;
  estimatedDeliveryTimeEn: string;
  warehouseLateMinutes: number;
  onboardingEnabled: boolean;
  // Legacy VIP Membership Card Plan (synced with membershipTiers.vip)
  membership: MembershipPlanConfig;
  // Normal User Baseline vs 4-Tier Membership Cards
  normalUserRules: NormalUserBaselineRules;
  membershipTiers: MembershipTiersMap;
  // In-Feed Sponsored Brand Ad Injection Interval (6 or 7 items)
  adInterval: number;
  restaurantAdInterval?: number;
  // Top Person Promo Monthly Affiliate Rules
  promoRules: PromoRulesConfig;
  updatedAtMs?: number;
}
