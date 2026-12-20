import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  Clock,
  CreditCard,
  Crown,
  Gift,
  Info,
  Loader2,
  Lock,
  MapPin,
  MessageCircle,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Tag,
  Trash2,
  Truck,
  Wallet,
  X,
} from 'lucide-react';
import { HighlightBadgeSvg } from './icons/BrandIcons';

import { useCartContext } from '../context/CartContext';
import { useStoreConfig } from '../context/StoreConfigContext';
import type { OrderSubmitErrorCode } from '../hooks/useOrders';
import { formatIqd, getNameByLang } from '../i18n/format';
import type { TranslationDictionary } from '../i18n/translations';
import type {
  Category,
  ClubSettingsConfig,
  CustomerCardMembership,
  DeliverySlotOption,
  FlexSettingsConfig,
  Language,
  MembershipCardTierId,
  MembershipTier,
  OrderPaymentMethod,
  OrderRecord,
  PromoCodeRecord,
  PromoterRecord,
  ReferralCodeLookup,
  ResolvedCartLine,
  RewardRulesConfig,
  StoreSettings,
  UserProfile,
  VipMembershipProfile,
} from '../types/grocery';
import {
  lookupPromoCodeByCode,
  lookupReferralCodePublic,
} from '../services/viralFirestoreService';
import {
  bindCustomerPromoterCode,
  isSelfReferralForPromoter,
  lookupActivePromoter,
} from '../services/promoService';
import { trackFunnelEvent } from '../services/funnelService';
import {
  DEFAULT_CLUB_CONFIG,
  calculateClubCheckoutBreakdown,
  roundNearest250Iqd,
} from '../utils/clubEngine';
import {
  DEFAULT_FLEX_CONFIG,
  FLEX_AUTOCHECK_SETTLE_SESSION_KEY,
  calculateFlexCheckoutSplit,
  evaluateUserFlexStatus,
} from '../utils/flexBnpl';
import {
  calculateOrderPricing,
  parsePhysicalCardTierId,
} from '../utils/pricingEngine';
import {
  DEFAULT_REWARD_RULES,
  calculateCartCashBankBreakdown,
  calculateCartTierProgress,
} from '../utils/rewardEngine';
import { isPhysicalMembershipCardProduct } from '../utils/storeConfigEngine';
import {
  DAILY_250_MIN_NON_DEAL_IQD,
  REFERRAL_DISCOUNT_IQD,
  REFERRAL_MIN_ORDER_IQD,
  evaluateCheckoutPromoOrReferral,
  isDaily250DealProduct,
  normalizePromoCode,
} from '../utils/viralGrowthEngine';
import { buildWhatsAppReceiptPayload } from '../utils/whatsappReceipt';
import {
  formatDeliverySlotParts,
  getDefaultScheduledSlotMinutes,
  snapDeliverySlotMinutes,
} from '../utils/tactileMath';
import { OrderStatusBanner, type ActiveOrderAlert } from './OrderStatusBanner';
import { ProductMediaImage } from './ProductMediaImage';
import {
  ConfirmOrderButton,
  DeliveryTimeWheel,
  RollingCounter,
  SwipeActionRow,
} from './ui/TactileControls';

export interface CheckoutSubmissionOptions {
  deliverySlot: DeliverySlotOption;
  landmarkNote: string;
  whatsappOptIn: boolean;
  useWalletBalance: boolean;
  walletUsedIqd: number;
  cashbackEarnedIqd: number;
  effectiveDeliveryFeeIqd: number;
  grossMarginIqd: number;
  paymentMethod: OrderPaymentMethod;
  flexEligibleSubtotalIqd: number;
  flexExcludedSubtotalIqd: number;
  flexUpfront70Iqd: number;
  flexDeferred30Iqd: number;
  flexSettlePreviousAmountIqd: number;
  flexCollectNowIqd: number;
  membershipTierAtOrder: MembershipTier;
  membershipFeeUpgradeTier: 'gold' | 'platinum' | null;
  membershipFeeIqd: number;
  clubDiscountIqd: number;
  clubDeliveryFeeSavedIqd: number;
  clubTotalSavingsIqd: number;
  grandTotalOverride: number;
  warehousePriorityPick: boolean;
  warehouseMysteryGift: boolean;
  salaryWeekBonusEligible: boolean;
  promoCode: string | null;
  promoCodeType: 'referral' | 'campaign' | null;
  promoDiscountIqd: number;
  referrerUid: string | null;
  hasDaily250Deal: boolean;
  daily250DealProductId: string | null;
  containsMembershipCard?: boolean;
  membershipPlanId?: string;
  membershipTierId?: MembershipCardTierId | null;
  memberDiscountIqd?: number;
  priorityDispatchLabel?: string | null;
  isVipOrder?: boolean;
  membershipCode?: string;
  vipDiscountAmount?: number;
}

interface CartDrawerProps {
  isOpen: boolean;
  t: TranslationDictionary;
  language: Language;
  categories?: Category[];
  settings: StoreSettings;
  rewardRules?: RewardRulesConfig;
  flexConfig?: FlexSettingsConfig;
  clubConfig?: ClubSettingsConfig;
  pendingUpgradeTier?: 'gold' | 'platinum' | null;
  onClearPendingUpgrade?: () => void;
  deliveredOrderCount?: number;
  capturedRefCode?: string | null;
  isFirstOrder?: boolean;
  profile: UserProfile | null;
  activeVip?: CustomerCardMembership | VipMembershipProfile | null;
  onOpenMembership?: () => void;
  isOnline: boolean;
  isSubmitting: boolean;
  submitErrorCode: OrderSubmitErrorCode | null;
  confirmedOrder: OrderRecord | null;
  orderAlert?: ActiveOrderAlert | null;
  onDismissOrderAlert?: () => void;
  onClose: () => void;
  onEditProfile: () => void;
  onPlaceOrder: (
    options?: CheckoutSubmissionOptions,
    submittedLines?: ResolvedCartLine[]
  ) => Promise<void>;
  onViewOrders: () => void;
  onResetConfirmation: () => void;
}

function mapMinutesToDeliverySlot(minutes: number): DeliverySlotOption {
  const hour = Math.floor(minutes / 60);
  if (hour < 12) return 'slot-10-11';
  if (hour < 15) return 'slot-12-13';
  if (hour < 18) return 'slot-16-17';
  if (hour < 21) return 'slot-19-20';
  return 'slot-21-22';
}

const TACTILE_CART_COPY: Record<
  Language,
  {
    expressNow: string;
    scheduleToday: string;
    wheelTitle: string;
    wheelHint: string;
    removedPrefix: string;
    undo: string;
    orderPlaced: string;
  }
> = {
  ku: {
    expressNow: 'خێرا ئێستا (٢٥ خولەک)',
    scheduleToday: 'دیاریکردنی کاتی ئەمڕۆ',
    wheelTitle: 'کاتی گەیاندنی ئەمڕۆ',
    wheelHint: 'ڕابکێشە یان تیرەکان داگرە',
    removedPrefix: 'لابرا',
    undo: 'گەڕاندنەوە',
    orderPlaced: 'داواکاری تۆمارکرا',
  },
  ar: {
    expressNow: 'سريع الآن (25 دقيقة)',
    scheduleToday: 'جدولة اليوم',
    wheelTitle: 'وقت التوصيل اليوم',
    wheelHint: 'اسحب أو اضغط الأسهم',
    removedPrefix: 'تمت إزالة',
    undo: 'تراجع',
    orderPlaced: 'تم تأكيد الطلب',
  },
  en: {
    expressNow: 'Express Now (25m)',
    scheduleToday: 'Schedule Today',
    wheelTitle: 'Delivery Time Today',
    wheelHint: 'Drag or tap arrows',
    removedPrefix: 'Removed',
    undo: 'Undo',
    orderPlaced: 'Order Placed',
  },
};

const CART_PRO_COPY = {
  ku: {
    tierMin: 'کەمترین',
    tierFreeDel: 'گەیاندن بێبەرامبەر',
    tierBonus: '+١٬٥٠٠ بانکی کاش',
    needForMin: (amt: string) => `${amt} ماوە بۆ گەیشتن بە کەمترین داواکاری`,
    needForFree: (amt: string, fee: string) =>
      `${amt} زیاد بکە بۆ گەیاندنی بێبەرامبەر (پاشەکەوتی ${fee})`,
    needForBonus: (amt: string, bonus: string) =>
      `${amt} زیاد بکە بۆ ${bonus} بانکی کاشی زیادە!`,
    allTiersUnlocked: (bonus: string) =>
      `پیرۆزە! گەیاندنی بێبەرامبەر + ${bonus} بانکی کاش چالاک بوو!`,
    cashBankEarnNote: (amt: string) =>
      `+${amt} دەچێتە بانکی کاشەکەت لەگەڵ گەیشتنی داواکاری`,
    useWalletTitle: 'بەکارهێنانی بانکی کاش',
    useWalletAvailable: (bal: string, cap: string) =>
      `باڵانس: ${bal} · تا ${cap} بەکاردەهێنرێت`,
    codDriverLabel: 'کاش بۆ شۆفێر (COD)',
    collectNowLabel: 'ئێستا بە شۆفێری دەدەیت',
    walletDeductLabel: 'داشکاندنی بانکی کاش',
    slotTitle: 'کاتی گەیاندن هەڵبژێرە',
    landmarkLabel: 'نیشانەی نزیک (بۆ شۆفێر)',
    landmarkPlaceholder: 'بۆ نموونە: نزیک مزگەوت، دەرگای سوور…',
    waOptIn: 'پسوڵەی داواکاری و دۆخی گەیاندن لە واتساپ بنێرە',
    paymentTitle: 'شێوازی پارەدان',
    codCardTitle: 'کاش لە کاتی گەیاندن',
    codCardSub: '١٠٠٪ بە کاش لە دەرگا',
    flexCardTitle: 'SupperMart Flex 70/30',
    flexCardSub: (days: number) => `٧٠٪ ئێستا بدە، ٣٠٪ دوای ${days} ڕۆژ`,
    flexLimitLine: (avail: string, limit: string) =>
      `باڵانسی ماوە: ${avail} لە ${limit}`,
    flexLockedTitle: 'SupperMart Flex 70/30 (داخراوە)',
    flexUnlockOrders: (n: number) =>
      `${n} داواکاری تەواوکردنی تر یان پلەی Gold بۆ چالاککردنی Flex 70/30`,
    flexUnlockVerify: 'ژمارەی واتساپەکەت پشتڕاست بکەوە لە پڕۆفایل بۆ چالاککردنی Flex 70/30',
    flexVerifyCta: 'پشتڕاستکردنەوە لە پڕۆفایل',
    flexOverdueTitle: 'باڵانسی فلێکس کاتی تەواو بووە (بێ هیچ سزای دواکەوتن)',
    flexOverdueBody: (amt: string) =>
      `باڵانسی فلێکسەکەت (${amt}) لە داواکاری داهاتوو یان لە ڕێگەی FIB/FastPay پاکتاو بکە بۆ چالاککردنەوەی فلێکس و گەیاندنی بێبەرامبەر.`,
    flexFreeDeliveryPaused: 'گەیاندنی بێبەرامبەر کاتییەن وەستاوە تا پاکتاوکردنی فلێکس',
    flexExcludedTitle: 'ئەم کاڵایانە ١٠٠٪ ئێستا دەدرێن (لە دەرەوەی 70/30):',
    flexCappedNote: (cap: string) =>
      `بڕی دواخراو سنووردار کرا بۆ ${cap} بەپێی سنووری باڵانسەکەت.`,
    flexExhaustedNote: 'سنووری فلێکسەکەت پڕ بووە — باڵانسی پێشوو پاکتاو بکە بۆ ئازادکردنەوەی.',
    flexUpfrontLine: 'بەشی پێشەکی (٧٠٪ + کاڵای تر)',
    flexDeferredLine: (days: number) => `دواخراو بۆ فلێکس (${days} ڕۆژ)`,
    flexSettledLine: 'پاکتاوکردنی باڵانسی پێشووی فلێکس',
    settleToggleTitleOnTime: (amt: string, bonus: string) =>
      `باڵانسی پێشووی فلێکس (${amt}) لەگەڵ ئەم شۆفێرە پاکتاو بکە و ${bonus} بانکی کاش وەربگرە`,
    settleToggleTitleOverdue: (amt: string) =>
      `باڵانسی پێشووی فلێکس (${amt}) لەگەڵ ئەم شۆفێرە پاکتاو بکە بۆ چالاککردنەوەی فلێکس و Gold`,
    settleToggleSub: 'بێ سەفەری زیادە · شۆفێر لەگەڵ داواکارییەکەت وەریدەگرێت',
    flexZeroInterest: '٠٪ سوود · بێ سزای دواکەوتن',
    clubSavedBanner: (tier: string, amt: string) =>
      `کارتی ${tier} بڕی ${amt} بۆت پاشەکەوت کرد لەم سەبەتەیەدا!`,
    clubDiscountLabel: (tier: string, pct: number) =>
      `داشکاندنی ${tier} (${pct}٪ کاڵای هەڵبژێردراو)`,
    membershipUpgradeGold: 'بەرزکردنەوە بۆ کارتی Gold (٣٠ ڕۆژ)',
    membershipUpgradePlatinum: 'بەرزکردنەوە بۆ Platinum VIP (١ ساڵ)',
    fifoSavingLine: (amt: string, days: number) =>
      `پاشەکەوتی ${amt} — کۆنترین پاداشت دوای ${days} ڕۆژ بەسەردەچێت`,
    fifoExpiringHint: (days: number) => `کۆنترین پاداشت دوای ${days} ڕۆژ بەسەردەچێت (FIFO)`,
    salaryWeekNeed: (rem: string, bonus: string) =>
      `${rem} زیاد بکە بۆ +${bonus} بانکی کاش + ٣٠ ڕۆژ Gold بێبەرامبەر!`,
    salaryWeekUnlocked: (bonus: string) =>
      `پاداشتێ هەفتەی مووچە چالاک بوو! +${bonus} بانکی کاش + ٣٠ ڕۆژ Gold لەگەڵ گەیشتن`,
    platinumMysteryGiftNote: 'دیاری نهێنی مانگانەی Platinum VIP لەگەڵ ئەم داواکارییەدایە',
    tierNames: { silver: 'Silver', gold: 'Gold', platinum: 'Platinum VIP' },
    dailyDealLockTitle: 'داشکاندنی ٢٥٠ د.ع قوفڵ کراوە',
    dailyDealLockBody: (rem: string) =>
      `سەبەتەکەت کەمترە لە ١٥٬٠٠٠ د.ع (بەبێ کاڵای ٢٥٠ د.ع). ${rem} زیاد بکە یان کاڵای ٢٥٠ د.ع لاببە بۆ بەردەوامبوون.`,
    dailyDealRemoveBtn: 'لابردنی کاڵای ٢٥٠ د.ع',
    dailyDealBadge: 'داشکاندنی ٢٥٠ د.ع (١ دانە)',
    promoTitle: 'کۆدی داشکاندن یان بانگهێشت',
    promoPlaceholder: 'بۆ نموونە: ARMAN34 یان ERBIL20',
    promoApplyBtn: 'جێبەجێکردن',
    promoRemoveBtn: 'لابردن',
    invitedByChip: (name: string) =>
      `بانگهێشتکراو لەلایەن ${name} — ٣٬٠٠٠ د.ع داشکاندن بۆ داواکاری ٢٠٬٠٠٠+ د.ع!`,
    promoAppliedLine: (code: string) => `داشکاندنی کۆد (${code})`,
    promoErrNotFound: 'ئەم کۆدە نەدۆزرایەوە. تکایە دڵنیابە لە ڕاستییەکەی.',
    promoErrSelf: 'ناتوانیت کۆدی بانگهێشتی خۆت بەکاربهێنیت.',
    promoErrPhoneMatch: 'ئەم کۆدە پەیوەستە بە هەمان ژمارەی مۆبایل.',
    promoErrFirstOrder: 'ئەم کۆدە تەنها بۆ یەکەم داواکارییە.',
    promoErrMinOrder: (min: string) => `کەمترین بڕی داواکاری بۆ ئەم کۆدە ${min} ـە.`,
    promoErrExpired: 'ماوەی ئەم کۆدە بەسەرچووە.',
    promoErrInactive: 'ئەم کۆدە ئێستا ناچالاکە.',
    promoErrMaxUses: 'ئەم کۆدە گەیشتووەتە زۆرترین ژمارەی بەکارهێنان.',
  },
  ar: {
    tierMin: 'الحد الأدنى',
    tierFreeDel: 'توصيل مجاني',
    tierBonus: '+1,500 كاش بنك',
    needForMin: (amt: string) => `متبقي ${amt} للوصول إلى الحد الأدنى للطلب`,
    needForFree: (amt: string, fee: string) =>
      `أضف ${amt} للحصول على توصيل مجاني (وفّر ${fee})`,
    needForBonus: (amt: string, bonus: string) =>
      `أضف ${amt} لربح ${bonus} رصيد كاش بنك إضافي!`,
    allTiersUnlocked: (bonus: string) =>
      `مبروك! تم تفعيل التوصيل المجاني + ${bonus} كاش بنك!`,
    cashBankEarnNote: (amt: string) =>
      `+${amt} تُضاف إلى كاش بنك فور توصيل طلبك`,
    useWalletTitle: 'استخدام رصيد كاش بنك',
    useWalletAvailable: (bal: string, cap: string) =>
      `المتاح: ${bal} · يُطبّق حتى ${cap}`,
    codDriverLabel: 'الدفع نقداً للسائق (COD)',
    collectNowLabel: 'المبلغ المطلوب الآن للسائق',
    walletDeductLabel: 'خصم كاش بنك',
    slotTitle: 'اختر وقت التوصيل',
    landmarkLabel: 'أقرب نقطة دالة (للسائق)',
    landmarkPlaceholder: 'مثال: قرب المسجد، الباب الأحمر…',
    waOptIn: 'إرسال إيصال الطلب وتحديثات التوصيل عبر واتساب',
    paymentTitle: 'طريقة الدفع',
    codCardTitle: 'الدفع عند الاستلام',
    codCardSub: '100% نقداً عند الباب',
    flexCardTitle: 'SupperMart Flex 70/30',
    flexCardSub: (days: number) => `ادفع 70% الآن و30% خلال ${days} يوماً`,
    flexLimitLine: (avail: string, limit: string) =>
      `المتاح: ${avail} من ${limit}`,
    flexLockedTitle: 'SupperMart Flex 70/30 (مغلق)',
    flexUnlockOrders: (n: number) =>
      `أكمل ${n} طلبات موثقة إضافية (أو فئة Gold) لفتح Flex 70/30`,
    flexUnlockVerify: 'وثّق رقم واتساب في ملفك الشخصي لتفعيل ميزة Flex 70/30',
    flexVerifyCta: 'توثيق الرقم في الملف الشخصي',
    flexOverdueTitle: 'رصيد فليكس مستحق (بدون أي رسوم تأخير)',
    flexOverdueBody: (amt: string) =>
      `سدد رصيد فليكس (${amt}) مع طلبك القادم أو عبر FIB/FastPay لإعادة تفعيل فليكس ومزايا Gold والتوصيل المجاني.`,
    flexFreeDeliveryPaused: 'تم إيقاف التوصيل المجاني مؤقتاً حتى تسوية رصيد فليكس',
    flexExcludedTitle: 'منتجات تُدفع 100% الآن (مستثناة من 70/30):',
    flexCappedNote: (cap: string) =>
      `تم تحديد المبلغ المؤجل بـ ${cap} وفق الحد الائتماني المتاح لك.`,
    flexExhaustedNote: 'بلغت الحد الائتماني — سدد رصيدك السابق مع هذا الطلب لتحرير الحد فوراً.',
    flexUpfrontLine: 'الدفعة المقدمة (70% + المستثناة)',
    flexDeferredLine: (days: number) => `مؤجل على حساب فليكس (${days} يوماً)`,
    flexSettledLine: 'تسوية رصيد فليكس السابق',
    settleToggleTitleOnTime: (amt: string, bonus: string) =>
      `سدد رصيد فليكس السابق (${amt}) مع هذا السائق واربح مكافأة ${bonus} في كاش بنك`,
    settleToggleTitleOverdue: (amt: string) =>
      `سدد رصيد فليكس السابق (${amt}) مع هذا السائق لإعادة تفعيل فليكس ومزايا Gold`,
    settleToggleSub: 'بدون مشوار إضافي · يجمعه السائق مع طلبك الحالي',
    flexZeroInterest: '0% فوائد · بدون رسوم تأخير',
    clubSavedBanner: (tier: string, amt: string) =>
      `بطاقة ${tier} وفّرت لك ${amt} في هذه السلة!`,
    clubDiscountLabel: (tier: string, pct: number) =>
      `خصم ${tier} (${pct}% على الأصناف المختارة)`,
    membershipUpgradeGold: 'ترقية إلى بطاقة Gold (30 يوماً)',
    membershipUpgradePlatinum: 'ترقية إلى Platinum VIP (سنة كاملة)',
    fifoSavingLine: (amt: string, days: number) =>
      `توفير ${amt} — أقدم مكافأة تنتهي خلال ${days} يوماً`,
    fifoExpiringHint: (days: number) => `أقدم رصيد ينتهي خلال ${days} يوماً (أولوية الصرف FIFO)`,
    salaryWeekNeed: (rem: string, bonus: string) =>
      `أضف ${rem} لربح +${bonus} كاش بنك + 30 يوماً Gold مجاناً!`,
    salaryWeekUnlocked: (bonus: string) =>
      `تم تفعيل مكافأة أسبوع الراتب! +${bonus} كاش بنك + 30 يوماً Gold عند التوصيل`,
    platinumMysteryGiftNote: 'هدية مفاجأة Platinum VIP الشهرية مضافة لهذا الطلب',
    tierNames: { silver: 'Silver', gold: 'Gold', platinum: 'Platinum VIP' },
    dailyDealLockTitle: 'عرض الـ 250 د.ع مقفل مؤقتاً',
    dailyDealLockBody: (rem: string) =>
      `قيمة السلة أقل من 15,000 د.ع (بدون منتج الـ 250 د.ع). أضف ${rem} أو أزل عرض الـ 250 د.ع لإتمام الطلب.`,
    dailyDealRemoveBtn: 'إزالة عرض 250 د.ع',
    dailyDealBadge: 'عرض 250 د.ع (قطعة 1)',
    promoTitle: 'كود الخصم أو الدعوة',
    promoPlaceholder: 'مثال: ARMAN34 أو ERBIL20',
    promoApplyBtn: 'تطبيق',
    promoRemoveBtn: 'إزالة',
    invitedByChip: (name: string) =>
      `بدعوة من ${name} — خصم 3,000 د.ع متاح على الطلبات 20,000+ د.ع!`,
    promoAppliedLine: (code: string) => `خصم الكود (${code})`,
    promoErrNotFound: 'الكود غير موجود. يرجى التحقق والمحاولة مرة أخرى.',
    promoErrSelf: 'لا يمكنك استخدام كود الدعوة الخاص بك.',
    promoErrPhoneMatch: 'لا يمكن استخدام كود مرتبط بنفس رقم الهاتف.',
    promoErrFirstOrder: 'هذا الكود مخصص للطلب الأول فقط.',
    promoErrMinOrder: (min: string) => `الحد الأدنى للطلب لهذا الكود هو ${min}.`,
    promoErrExpired: 'انتهت صلاحية هذا الكود.',
    promoErrInactive: 'هذا الكود غير مفعل حالياً.',
    promoErrMaxUses: 'وصل هذا الكود للحد الأقصى من الاستخدامات.',
  },
  en: {
    tierMin: 'Min',
    tierFreeDel: 'Free Delivery',
    tierBonus: '+1,500 Cash Bank',
    needForMin: (amt: string) => `Add ${amt} to reach the minimum order`,
    needForFree: (amt: string, fee: string) =>
      `Add ${amt} for Free Delivery (save ${fee})`,
    needForBonus: (amt: string, bonus: string) =>
      `Add ${amt} to unlock +${bonus} bonus Cash Bank!`,
    allTiersUnlocked: (bonus: string) =>
      `All rewards unlocked! Free Delivery + ${bonus} bonus Cash Bank!`,
    cashBankEarnNote: (amt: string) =>
      `+${amt} Cash Bank unlocked once delivered`,
    useWalletTitle: 'Use Cash Bank Balance',
    useWalletAvailable: (bal: string, cap: string) =>
      `Balance: ${bal} · up to ${cap} usable`,
    codDriverLabel: 'Cash to Pay Driver (COD)',
    collectNowLabel: 'Pay Driver Now',
    walletDeductLabel: 'Cash Bank Applied',
    slotTitle: 'Choose Delivery Slot',
    landmarkLabel: 'Nearest Landmark (for driver)',
    landmarkPlaceholder: 'e.g. near mosque, red gate…',
    waOptIn: 'Send transactional WhatsApp order receipt & updates',
    paymentTitle: 'Payment Method',
    codCardTitle: 'Cash on Delivery',
    codCardSub: 'Pay 100% cash at door',
    flexCardTitle: 'SupperMart Flex 70/30',
    flexCardSub: (days: number) => `Pay 70% Now, 30% in ${days} Days`,
    flexLimitLine: (avail: string, limit: string) =>
      `Available: ${avail} / ${limit}`,
    flexLockedTitle: 'SupperMart Flex 70/30 (Locked)',
    flexUnlockOrders: (n: number) =>
      `Complete ${n} more verified ${n === 1 ? 'order' : 'orders'} (or reach Gold) to unlock Flex 70/30`,
    flexUnlockVerify: 'Verify your WhatsApp phone in Profile to unlock SupperMart Flex 70/30',
    flexVerifyCta: 'Verify in Profile',
    flexOverdueTitle: 'Flex Balance Past Due (Zero Late Fees)',
    flexOverdueBody: (amt: string) =>
      `Clear your ${amt} Flex balance on your next order or via FIB/FastPay to reactivate Flex & Gold perks.`,
    flexFreeDeliveryPaused: 'Free delivery perks paused until Flex balance is cleared',
    flexExcludedTitle: 'Charged 100% upfront (excluded from Flex 70/30):',
    flexCappedNote: (cap: string) =>
      `Deferred portion capped at your ${cap} available Flex credit limit.`,
    flexExhaustedNote:
      'Your Flex limit is full — check "Settle previous balance" below to free up your limit immediately.',
    flexUpfrontLine: 'Upfront Portion (70% + Excluded)',
    flexDeferredLine: (days: number) => `Deferred to Flex Tab (${days} Days)`,
    flexSettledLine: 'Previous Flex Balance Settled',
    settleToggleTitleOnTime: (amt: string, bonus: string) =>
      `Settle previous Flex balance (${amt}) with this driver & earn ${bonus} Cash Bank bonus`,
    settleToggleTitleOverdue: (amt: string) =>
      `Clear previous Flex balance (${amt}) with this driver to reactivate Flex & Gold perks`,
    settleToggleSub: 'Zero extra trips · Driver collects it with this order',
    flexZeroInterest: '0% interest · Zero late fees',
    clubSavedBanner: (tier: string, amt: string) =>
      `${tier} saved you ${amt} on this basket!`,
    clubDiscountLabel: (tier: string, pct: number) =>
      `${tier} Instant Discount (${pct}% selected items)`,
    membershipUpgradeGold: 'SupperMart Gold Card (30 Days)',
    membershipUpgradePlatinum: 'SupperMart Platinum VIP (1 Year)',
    fifoSavingLine: (amt: string, days: number) =>
      `Saving ${amt} — oldest bonus expires in ${days} days`,
    fifoExpiringHint: (days: number) => `Oldest bonus expires in ${days} days (FIFO auto-burn)`,
    salaryWeekNeed: (rem: string, bonus: string) =>
      `Add ${rem} more for +${bonus} Cash Bank + 30-Day Free Gold!`,
    salaryWeekUnlocked: (bonus: string) =>
      `Salary-Week Bulk Bonus unlocked! +${bonus} Cash Bank + 30-Day Gold on delivery`,
    platinumMysteryGiftNote: 'Monthly Platinum VIP Mystery Gift included with this order',
    tierNames: { silver: 'Silver', gold: 'Gold', platinum: 'Platinum VIP' },
    dailyDealLockTitle: '250 IQD Daily Deal Locked',
    dailyDealLockBody: (rem: string) =>
      `Your non-deal cart dropped below 15,000 IQD. Add ${rem} more or remove the 250 IQD item to check out.`,
    dailyDealRemoveBtn: 'Remove 250 IQD Deal',
    dailyDealBadge: '250 IQD Deal (Limit 1)',
    promoTitle: 'Promo or Referral Code',
    promoPlaceholder: 'e.g. ARMAN34 or ERBIL20',
    promoApplyBtn: 'Apply',
    promoRemoveBtn: 'Remove',
    invitedByChip: (name: string) =>
      `Invited by ${name} — 3,000 IQD off unlocked on orders 20,000+ IQD!`,
    promoAppliedLine: (code: string) => `Promo Code (${code})`,
    promoErrNotFound: 'Code not found. Check spelling and try again.',
    promoErrSelf: 'You cannot use your own referral code.',
    promoErrPhoneMatch: 'Cannot apply a referral code registered to the same phone.',
    promoErrFirstOrder: 'This code is valid for first orders only.',
    promoErrMinOrder: (min: string) => `Minimum order of ${min} required for this code.`,
    promoErrExpired: 'This promo code has expired.',
    promoErrInactive: 'This promo code is currently paused.',
    promoErrMaxUses: 'This promo code has reached its redemption limit.',
  },
} as const;

export function CartDrawer({
  isOpen,
  t,
  language,
  categories,
  settings,
  rewardRules = DEFAULT_REWARD_RULES,
  flexConfig = DEFAULT_FLEX_CONFIG,
  clubConfig = DEFAULT_CLUB_CONFIG,
  pendingUpgradeTier = null,
  onClearPendingUpgrade,
  deliveredOrderCount = 0,
  capturedRefCode = null,
  isFirstOrder = true,
  profile,
  activeVip = null,
  onOpenMembership,
  isOnline,
  isSubmitting,
  submitErrorCode,
  confirmedOrder,
  orderAlert = null,
  onDismissOrderAlert,
  onClose,
  onEditProfile,
  onPlaceOrder,
  onViewOrders,
  onResetConfirmation,
}: CartDrawerProps) {
  const { storeConfig } = useStoreConfig();
  const {
    cartItems,
    lines,
    summary,
    dailyDealEval,
    cartCount: itemCount,
    getLiveLines,
    increment: onIncrement,
    addWithOptions: onAddWithOptions,
    decrement: onDecrement,
    remove: onRemove,
    clearCart: onClearCart,
  } = useCartContext();

  const [useWalletBalance, setUseWalletBalance] = useState(false);
  const [deliveryMode, setDeliveryMode] = useState<'express' | 'scheduled'>('express');
  const [scheduledMinutes, setScheduledMinutes] = useState<number>(() =>
    getDefaultScheduledSlotMinutes()
  );
  const [landmarkNote, setLandmarkNote] = useState('');
  const [whatsappOptIn, setWhatsappOptIn] = useState(true);
  const [selectedPayment, setSelectedPayment] = useState<OrderPaymentMethod>('cod');
  const [settlePreviousBalance, setSettlePreviousBalance] = useState(false);
  const [recentlyRemoved, setRecentlyRemoved] = useState<{
    line: ResolvedCartLine;
    name: string;
  } | null>(null);
  const undoTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (undoTimerRef.current !== null) {
        window.clearTimeout(undoTimerRef.current);
      }
    };
  }, []);

  const handleRemoveWithUndo = useCallback(
    (line: ResolvedCartLine, displayName: string) => {
      if (undoTimerRef.current !== null) {
        window.clearTimeout(undoTimerRef.current);
      }
      setRecentlyRemoved({ line, name: displayName });
      onRemove(line.product.id);
      undoTimerRef.current = window.setTimeout(() => {
        setRecentlyRemoved(null);
        undoTimerRef.current = null;
      }, 4000);
    },
    [onRemove]
  );

  const handleUndoRemove = useCallback(() => {
    if (!recentlyRemoved) return;
    if (undoTimerRef.current !== null) {
      window.clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    const { line } = recentlyRemoved;
    setRecentlyRemoved(null);

    const hasOpts = Boolean(
      line.selectedSize ||
        line.selectedColor ||
        line.selectedVariant ||
        line.selectedOptionLabel ||
        (line.selectedAddons && line.selectedAddons.length > 0) ||
        line.kitchenNote
    );
    if (hasOpts) {
      onAddWithOptions(line.product, {
        selectedSize: line.selectedSize,
        selectedColor: line.selectedColor,
        selectedVariant: line.selectedVariant,
        selectedOptionLabel: line.selectedOptionLabel,
        selectedAddonIds: line.selectedAddons?.map((a) => a.id),
        kitchenNote: line.kitchenNote,
        quantityDelta: line.quantity,
      });
    } else {
      for (let i = 0; i < line.quantity; i += 1) {
        onIncrement(line.product);
      }
    }
  }, [onAddWithOptions, onIncrement, recentlyRemoved]);

  // Promo, Personal Referral & Top Person Promoter Code state
  const [promoBoxExpanded, setPromoBoxExpanded] = useState(
    Boolean(capturedRefCode || profile?.referredByPromoCode)
  );
  const [promoInput, setPromoInput] = useState('');
  const [appliedCodeStr, setAppliedCodeStr] = useState('');
  const [promoLoading, setPromoLoading] = useState(false);
  const [loadedCampaignPromo, setLoadedCampaignPromo] = useState<PromoCodeRecord | null>(null);
  const [loadedReferralLookup, setLoadedReferralLookup] = useState<ReferralCodeLookup | null>(null);
  const [loadedPromoter, setLoadedPromoter] = useState<PromoterRecord | null>(null);
  const [promoterSelfError, setPromoterSelfError] = useState(false);
  const autoAppliedRefCodeRef = useRef<string | null>(null);

  const runCodeLookup = useCallback(
    async (rawCode: string) => {
      const clean = normalizePromoCode(rawCode);
      setPromoterSelfError(false);
      if (clean.length < 3) {
        setAppliedCodeStr('');
        setLoadedCampaignPromo(null);
        setLoadedReferralLookup(null);
        setLoadedPromoter(null);
        return;
      }
      setPromoLoading(true);
      try {
        const [campaign, referral, promoter] = await Promise.all([
          lookupPromoCodeByCode(clean),
          lookupReferralCodePublic(clean),
          lookupActivePromoter(clean),
        ]);
        setAppliedCodeStr(clean);
        setLoadedCampaignPromo(campaign);
        setLoadedReferralLookup(referral);

        if (promoter) {
          if (
            isSelfReferralForPromoter(promoter, {
              uid: profile?.uid,
              phone: profile?.phoneNormalized || profile?.phoneDisplay,
            })
          ) {
            setLoadedPromoter(null);
            setPromoterSelfError(true);
          } else {
            setLoadedPromoter(promoter);
            // Save referredByPromoCode once onto customer profile in background
            void bindCustomerPromoterCode({
              uid: profile?.uid ?? null,
              customerPhone: profile?.phoneNormalized || profile?.phoneDisplay || '',
              rawCode: promoter.code,
              existingBoundCode: profile?.referredByPromoCode ?? null,
            });
          }
        } else {
          setLoadedPromoter(null);
        }
      } finally {
        setPromoLoading(false);
      }
    },
    [
      profile?.phoneDisplay,
      profile?.phoneNormalized,
      profile?.referredByPromoCode,
      profile?.uid,
    ]
  );

  // Auto-populate & validate captured ?ref=CODE deep link or saved referredByPromoCode when Cart opens
  useEffect(() => {
    if (!isOpen) return;
    const candidate = capturedRefCode || profile?.referredByPromoCode || null;
    if (!candidate) return;
    const norm = normalizePromoCode(candidate);
    if (norm.length < 3) return;
    if (autoAppliedRefCodeRef.current === norm) return;
    autoAppliedRefCodeRef.current = norm;
    setPromoBoxExpanded(true);
    setPromoInput(norm);
    void runCodeLookup(norm);
  }, [capturedRefCode, isOpen, profile?.referredByPromoCode, runCodeLookup]);

  const promoEval = useMemo(() => {
    if (!appliedCodeStr) return null;
    return evaluateCheckoutPromoOrReferral({
      rawCode: appliedCodeStr,
      eligibleSubtotalIqd: summary.subtotal,
      currentUid: profile?.uid ?? null,
      currentPhoneNormalized: profile?.phoneNormalized ?? null,
      isFirstOrder,
      referralLookup: loadedReferralLookup,
      campaignPromo: loadedCampaignPromo,
    });
  }, [
    appliedCodeStr,
    isFirstOrder,
    loadedCampaignPromo,
    loadedReferralLookup,
    profile?.phoneNormalized,
    profile?.uid,
    summary.subtotal,
  ]);

  const activePromoDiscountIqd = promoEval?.valid ? promoEval.discountIqd : 0;
  const effectivePromoCodeForOrder =
    (promoEval?.valid ? promoEval.code : null) ??
    loadedPromoter?.code ??
    profile?.referredByPromoCode ??
    null;

  useEffect(() => {
    if (promoEval?.valid && promoEval.code) {
      void trackFunnelEvent('referral_applied', {
        uid: profile?.uid ?? null,
        code: promoEval.code,
        valueIqd: promoEval.discountIqd,
        language,
        oncePerSessionKey: `ref_${promoEval.code}`,
      });
    }
  }, [language, profile?.uid, promoEval]);

  const flexStatus = useMemo(
    () => evaluateUserFlexStatus(profile, flexConfig, Date.now(), deliveredOrderCount),
    [deliveredOrderCount, flexConfig, profile]
  );

  useEffect(() => {
    if (profile && typeof profile.whatsappOptIn === 'boolean') {
      setWhatsappOptIn(profile.whatsappOptIn);
    }
  }, [profile]);

  // Honor "Pay on Next Order" shortcut from Customer Profile Flex Card
  useEffect(() => {
    if (!isOpen) return;
    if (flexStatus.flexBalanceOwed <= 0) {
      setSettlePreviousBalance(false);
      return;
    }
    try {
      if (window.sessionStorage.getItem(FLEX_AUTOCHECK_SETTLE_SESSION_KEY) === '1') {
        setSettlePreviousBalance(true);
        window.sessionStorage.removeItem(FLEX_AUTOCHECK_SETTLE_SESSION_KEY);
      }
    } catch {
      // ignore storage errors
    }
  }, [flexStatus.flexBalanceOwed, isOpen]);

  // Automatically fall back to COD if Flex becomes locked/overdue
  useEffect(() => {
    if (!flexStatus.flexEligible && selectedPayment === 'flex_70_30') {
      setSelectedPayment('cod');
    }
  }, [flexStatus.flexEligible, selectedPayment]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const effectiveRules: RewardRulesConfig = useMemo(
    () => ({
      ...rewardRules,
      minOrderIqd: settings.minimumOrder || rewardRules.minOrderIqd,
      defaultDeliveryFeeIqd: settings.deliveryFee || rewardRules.defaultDeliveryFeeIqd,
    }),
    [rewardRules, settings.deliveryFee, settings.minimumOrder]
  );

  const tierProgress = useMemo(
    () => calculateCartTierProgress(summary.subtotal, effectiveRules),
    [effectiveRules, summary.subtotal]
  );

  const clubBreakdown = useMemo(
    () =>
      calculateClubCheckoutBreakdown({
        lines,
        categories: categories ?? [],
        subtotalIqd: summary.subtotal,
        baseDeliveryFeeIqd: effectiveRules.defaultDeliveryFeeIqd,
        profile,
        useWallet: useWalletBalance,
        maxRedeemPercent: Math.round((effectiveRules.maxRedeemPercent || 0.2) * 100),
        minOrderToRedeemIqd: effectiveRules.minOrderToRedeem || 10000,
        pendingUpgradeTier,
        clubConfig,
        flexConfig,
      }),
    [
      categories,
      clubConfig,
      effectiveRules.defaultDeliveryFeeIqd,
      effectiveRules.maxRedeemPercent,
      effectiveRules.minOrderToRedeem,
      flexConfig,
      lines,
      pendingUpgradeTier,
      profile,
      summary.subtotal,
      useWalletBalance,
    ]
  );

  // Soft Overdue Lock + SupperMart Club tier delivery rules
  const baseEffectiveDeliveryFeeIqd = clubConfig.enabled
    ? clubBreakdown.effectiveDeliveryFeeIqd
    : flexStatus.flexOverdue
      ? effectiveRules.defaultDeliveryFeeIqd
      : tierProgress.effectiveDeliveryFeeIqd;

  const orderedCardTierId = useMemo<MembershipCardTierId | null>(() => {
    for (const l of lines) {
      const tid = parsePhysicalCardTierId(l.product.id);
      if (tid) return tid;
    }
    return null;
  }, [lines]);

  const containsMembershipCard = orderedCardTierId !== null;

  const merchandiseSubtotalForPricing = useMemo(
    () =>
      lines.reduce(
        (sum, l) =>
          isPhysicalMembershipCardProduct(l.product.id) ? sum : sum + l.lineTotal,
        0
      ),
    [lines]
  );

  const membershipCardSubtotal = useMemo(
    () =>
      lines.reduce(
        (sum, l) =>
          isPhysicalMembershipCardProduct(l.product.id) ? sum + l.lineTotal : sum,
        0
      ),
    [lines]
  );

  const effectiveVipProfile =
    activeVip ?? profile?.membership ?? profile?.vipMembership ?? null;

  const walletBalance = clubBreakdown.availableWalletIqd;

  const cashBankBreakdown = useMemo(
    () =>
      calculateCartCashBankBreakdown({
        lines,
        subtotalIqd: summary.subtotal,
        deliveryFeeIqd: baseEffectiveDeliveryFeeIqd,
        availableWalletIqd: walletBalance,
        useWallet: useWalletBalance,
        rules: effectiveRules,
      }),
    [
      baseEffectiveDeliveryFeeIqd,
      effectiveRules,
      lines,
      summary.subtotal,
      useWalletBalance,
      walletBalance,
    ]
  );

  // Authoritative 4-Tier vs Normal User Baseline pricing engine
  const orderPricing = useMemo(
    () =>
      calculateOrderPricing({
        itemsSubtotal: merchandiseSubtotalForPricing,
        membershipCardSubtotal,
        baseDeliveryFeeOverride: settings.deliveryFee || storeConfig.deliveryFeeIqd,
        customerMembership: effectiveVipProfile,
        storeConfig,
      }),
    [
      effectiveVipProfile,
      membershipCardSubtotal,
      merchandiseSubtotalForPricing,
      settings.deliveryFee,
      storeConfig,
    ]
  );

  const effectiveDeliveryFeeIqd = flexStatus.flexOverdue
    ? orderPricing.baseDeliveryFeeIqd
    : orderPricing.deliveryFeeIqd;

  const activeWalletAppliedIqd = clubConfig.enabled
    ? clubBreakdown.walletAppliedIqd
    : cashBankBreakdown.walletAppliedIqd;

  const activeMaxWalletRedeemableIqd = clubConfig.enabled
    ? clubBreakdown.maxRedeemableWalletIqd
    : cashBankBreakdown.maxWalletRedeemableIqd;

  const activeEstimatedCashbackIqd = orderPricing.cashBankEarnedIqd;

  const flexSplit = useMemo(
    () =>
      calculateFlexCheckoutSplit({
        lines,
        deliveryFeeIqd: effectiveDeliveryFeeIqd,
        walletAppliedIqd: activeWalletAppliedIqd,
        userStatus: flexStatus,
        config: flexConfig,
        useFlex: selectedPayment === 'flex_70_30',
        settlePreviousBalance,
      }),
    [
      activeWalletAppliedIqd,
      effectiveDeliveryFeeIqd,
      flexConfig,
      flexStatus,
      lines,
      selectedPayment,
      settlePreviousBalance,
    ]
  );

  // Also preview what 70/30 would be even while COD is selected so customer sees exact split
  const flexPreviewSplit = useMemo(
    () =>
      calculateFlexCheckoutSplit({
        lines,
        deliveryFeeIqd: effectiveDeliveryFeeIqd,
        walletAppliedIqd: activeWalletAppliedIqd,
        userStatus: flexStatus,
        config: flexConfig,
        useFlex: true,
        settlePreviousBalance,
      }),
    [
      activeWalletAppliedIqd,
      effectiveDeliveryFeeIqd,
      flexConfig,
      flexStatus,
      lines,
      settlePreviousBalance,
    ]
  );

  // Final payable rounded neatly to nearest 250 IQD from authoritative orderPricing
  const finalCodPayableIqd = roundNearest250Iqd(
    Math.max(
      0,
      orderPricing.finalTotalIqd -
        (flexStatus.flexOverdue ? 0 : 0) +
        (flexStatus.flexOverdue
          ? Math.max(0, effectiveDeliveryFeeIqd - orderPricing.deliveryFeeIqd)
          : 0) +
        (clubConfig.enabled ? clubBreakdown.membershipFeeIqd : 0) -
        activeWalletAppliedIqd -
        activePromoDiscountIqd
    )
  );

  const finalCollectNowIqd = roundNearest250Iqd(
    Math.max(
      0,
      finalCodPayableIqd -
        flexSplit.deferred30Iqd +
        flexSplit.settledPreviousBalanceIqd
    )
  );

  if (!isOpen) return null;

  const pc = CART_PRO_COPY[language] ?? CART_PRO_COPY.ku;
  const tc = TACTILE_CART_COPY[language] ?? TACTILE_CART_COPY.en;

  const getErrorMessage = (code: OrderSubmitErrorCode): string => {
    switch (code) {
      case 'EMPTY_CART':
        return t.cart.emptyTitle;
      case 'PHONE_BLOCKED':
        return t.cart.errors.blockedPhone;
      case 'RATE_LIMIT_EXCEEDED':
        return t.cart.errors.rateLimit;
      case 'STORE_CLOSED':
        return t.cart.errors.storeClosed;
      case 'BELOW_MINIMUM':
        return t.cart.errors.belowMinimum;
      case 'PROFILE_REQUIRED':
        return t.cart.errors.profileRequired;
      case 'OFFLINE':
        return t.cart.errors.offlineOrder;
      default:
        return t.cart.errors.genericOrderError;
    }
  };

  const hasDailyDealBlock =
    dailyDealEval.hasLockedDealViolation || dailyDealEval.hasMultipleDealsViolation;

  const isCartEmpty = cartItems.length === 0 && !isSubmitting;
  const canBuy =
    cartItems.length > 0 &&
    settings.isStoreOpen &&
    summary.meetsMinimumOrder &&
    !hasDailyDealBlock &&
    Boolean(profile) &&
    isOnline &&
    !isSubmitting;

  const tierBannerText = !tierProgress.reachedMinOrder
    ? pc.needForMin(formatIqd(tierProgress.remainingForMinOrderIqd, language))
    : !tierProgress.reachedFreeDelivery
      ? pc.needForFree(
          formatIqd(tierProgress.remainingForFreeDeliveryIqd, language),
          formatIqd(effectiveRules.defaultDeliveryFeeIqd, language)
        )
      : !tierProgress.reachedBonusTier
        ? pc.needForBonus(
            formatIqd(tierProgress.remainingForBonusTierIqd, language),
            formatIqd(effectiveRules.bonusTierCashbackIqd, language)
          )
        : pc.allTiersUnlocked(formatIqd(effectiveRules.bonusTierCashbackIqd, language));

  const handleCheckoutClick = () => {
    const liveLines = getLiveLines();
    if (liveLines.length === 0) return;
    const liveSubtotal = liveLines.reduce((sum, l) => sum + l.lineTotal, 0);
    const liveClub = calculateClubCheckoutBreakdown({
      lines: liveLines,
      categories: categories ?? [],
      subtotalIqd: liveSubtotal,
      baseDeliveryFeeIqd: effectiveRules.defaultDeliveryFeeIqd,
      profile,
      useWallet: useWalletBalance,
      maxRedeemPercent: Math.round((effectiveRules.maxRedeemPercent || 0.2) * 100),
      minOrderToRedeemIqd: effectiveRules.minOrderToRedeem || 10000,
      pendingUpgradeTier,
      clubConfig,
      flexConfig,
    });
    const liveWalletUsed = clubConfig.enabled
      ? liveClub.walletAppliedIqd
      : cashBankBreakdown.walletAppliedIqd;

    let liveOrderedCardTierId: MembershipCardTierId | null = null;
    for (const l of liveLines) {
      const tid = parsePhysicalCardTierId(l.product.id);
      if (tid) {
        liveOrderedCardTierId = tid;
        break;
      }
    }
    const liveContainsMembershipCard = liveOrderedCardTierId !== null;
    const liveMerchSubtotal = liveLines.reduce(
      (sum, l) =>
        isPhysicalMembershipCardProduct(l.product.id) ? sum : sum + l.lineTotal,
      0
    );
    const liveCardSubtotal = liveLines.reduce(
      (sum, l) =>
        isPhysicalMembershipCardProduct(l.product.id) ? sum + l.lineTotal : sum,
      0
    );

    const livePricing = calculateOrderPricing({
      itemsSubtotal: liveMerchSubtotal,
      membershipCardSubtotal: liveCardSubtotal,
      baseDeliveryFeeOverride: settings.deliveryFee || storeConfig.deliveryFeeIqd,
      customerMembership: effectiveVipProfile,
      storeConfig,
    });

    const liveDeliveryFee = flexStatus.flexOverdue
      ? livePricing.baseDeliveryFeeIqd
      : livePricing.deliveryFeeIqd;

    const liveSplit = calculateFlexCheckoutSplit({
      lines: liveLines,
      deliveryFeeIqd: liveDeliveryFee,
      walletAppliedIqd: liveWalletUsed,
      userStatus: flexStatus,
      config: flexConfig,
      useFlex: selectedPayment === 'flex_70_30',
      settlePreviousBalance,
    });

    const livePromoEval = appliedCodeStr
      ? evaluateCheckoutPromoOrReferral({
          rawCode: appliedCodeStr,
          eligibleSubtotalIqd: liveSubtotal,
          currentUid: profile?.uid ?? null,
          currentPhoneNormalized: profile?.phoneNormalized ?? null,
          isFirstOrder,
          referralLookup: loadedReferralLookup,
          campaignPromo: loadedCampaignPromo,
        })
      : null;
    const livePromoDiscount = livePromoEval?.valid ? livePromoEval.discountIqd : 0;
    const livePromoCode =
      (livePromoEval?.valid ? livePromoEval.code : null) ??
      loadedPromoter?.code ??
      profile?.referredByPromoCode ??
      null;

    const liveGrandTotal = roundNearest250Iqd(
      Math.max(
        0,
        livePricing.finalTotalIqd +
          (flexStatus.flexOverdue
            ? Math.max(0, liveDeliveryFee - livePricing.deliveryFeeIqd)
            : 0) +
          (clubConfig.enabled ? liveClub.membershipFeeIqd : 0) -
          liveWalletUsed -
          livePromoDiscount
      )
    );

    const liveCollectNow = roundNearest250Iqd(
      Math.max(
        0,
        liveGrandTotal - liveSplit.deferred30Iqd + liveSplit.settledPreviousBalanceIqd
      )
    );

    const effectiveSlot: DeliverySlotOption =
      deliveryMode === 'scheduled'
        ? mapMinutesToDeliverySlot(scheduledMinutes)
        : 'express-45m';
    const scheduledTag =
      deliveryMode === 'scheduled'
        ? `[${tc.scheduleToday}: ${formatDeliverySlotParts(scheduledMinutes).label}]`
        : '';
    const composedLandmarkNote = [scheduledTag, landmarkNote.trim()]
      .filter(Boolean)
      .join(' · ');

    void onPlaceOrder(
      {
        deliverySlot: effectiveSlot,
        landmarkNote: composedLandmarkNote,
        whatsappOptIn,
        useWalletBalance,
        walletUsedIqd: liveWalletUsed,
        cashbackEarnedIqd: livePricing.cashBankEarnedIqd,
        effectiveDeliveryFeeIqd: liveDeliveryFee,
        grossMarginIqd: cashBankBreakdown.estimatedGrossMarginIqd,
        paymentMethod: liveSplit.paymentMethod,
        flexEligibleSubtotalIqd: liveSplit.eligibleItemsTotalIqd,
        flexExcludedSubtotalIqd: liveSplit.excludedItemsTotalIqd,
        flexUpfront70Iqd: liveSplit.upfront70Iqd,
        flexDeferred30Iqd: liveSplit.deferred30Iqd,
        flexSettlePreviousAmountIqd: liveSplit.settledPreviousBalanceIqd,
        flexCollectNowIqd: liveCollectNow,
        membershipTierAtOrder: liveClub.effectiveTier,
        membershipFeeUpgradeTier: liveClub.membershipUpgradeTier,
        membershipFeeIqd: liveClub.membershipFeeIqd,
        clubDiscountIqd: liveClub.clubDiscountIqd,
        clubDeliveryFeeSavedIqd: liveClub.deliveryFeeSavedIqd,
        clubTotalSavingsIqd: liveClub.totalClubSavingsIqd,
        grandTotalOverride: liveGrandTotal,
        warehousePriorityPick:
          liveClub.warehousePriorityPick ||
          livePricing.activeTierId === 'gold' ||
          livePricing.activeTierId === 'platinum' ||
          livePricing.activeTierId === 'vip',
        warehouseMysteryGift: liveClub.warehouseMysteryGift,
        salaryWeekBonusEligible: liveClub.salaryWeekBonusEligible,
        promoCode: livePromoCode,
        promoCodeType: livePromoEval?.valid
          ? livePromoEval.type
          : loadedPromoter || profile?.referredByPromoCode
            ? 'campaign'
            : null,
        promoDiscountIqd: livePromoDiscount,
        referrerUid: livePromoEval?.valid ? livePromoEval.referrerUid : null,
        hasDaily250Deal: dailyDealEval.hasDealInCart,
        daily250DealProductId: dailyDealEval.primaryDealProductId,
        containsMembershipCard: liveContainsMembershipCard,
        membershipPlanId: liveOrderedCardTierId
          ? `suppermart-${liveOrderedCardTierId}`
          : undefined,
        membershipTierId: liveOrderedCardTierId ?? livePricing.activeTierId,
        memberDiscountIqd: livePricing.memberDiscountIqd,
        priorityDispatchLabel: livePricing.priorityLabel,
        isVipOrder: livePricing.isMemberActive,
        membershipCode:
          livePricing.isMemberActive && effectiveVipProfile?.code
            ? effectiveVipProfile.code
            : undefined,
        vipDiscountAmount: livePricing.memberDiscountIqd,
      },
      liveLines
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-center bg-black/45 backdrop-blur-xs md:justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={t.cart.title}
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-[460px] flex-col bg-white shadow-2xl pb-[env(safe-area-inset-bottom)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Drawer Header */}
        <div className="flex items-center justify-between border-b border-[#E5E7E4] px-4 py-2.5 sm:px-5">
          <div className="flex items-center gap-2">
            <h2 className="font-display text-lg font-bold text-[#141A15]">
              {confirmedOrder ? t.confirmation.title : t.cart.title}
            </h2>
            {!confirmedOrder && itemCount > 0 && (
              <span className="text-xs font-semibold text-[#616B63] tabular-nums">
                ({itemCount})
              </span>
            )}
          </div>

          <div className="flex items-center gap-1">
            {!confirmedOrder && !isCartEmpty && (
              <button
                type="button"
                onClick={onClearCart}
                className="min-h-[44px] rounded-xl px-3 text-xs font-semibold text-[#616B63] hover:bg-[#F3F5F2] hover:text-[#141A15]"
              >
                {t.cart.clear}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label={t.cart.close}
              className="flex h-11 w-11 items-center justify-center rounded-xl text-[#4E5750] hover:bg-[#F3F5F2]"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Non-blocking Order Accepted / Delivered Banner inside Cart */}
        {orderAlert && onDismissOrderAlert && (
          <div className="border-b border-[#E5E7E4] bg-white px-4 py-3 sm:px-5">
            <OrderStatusBanner
              alert={orderAlert}
              t={t}
              onDismiss={onDismissOrderAlert}
              compact
            />
          </div>
        )}

        {/* ORDER CONFIRMATION SCREEN */}
        {confirmedOrder ? (
          <div className="flex-1 overflow-y-auto p-5">
            <div className="rounded-2xl border border-[#C6E4D1] bg-[#EFF6F2] p-5 text-start">
              <div className="flex items-center gap-2.5 text-[#15803D]">
                <CheckCircle2 className="h-6 w-6 shrink-0" aria-hidden="true" />
                <h3 className="font-display text-lg font-bold">
                  {t.confirmation.title}
                </h3>
              </div>

              <p className="mt-2.5 text-sm leading-relaxed text-[#253C2E]">
                {t.confirmation.callNotice}
              </p>

              <dl className="mt-4 space-y-2 border-t border-[#CBE4D4] pt-3.5 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[#4B6354]">{t.confirmation.orderNumberLabel}</dt>
                  <dd className="font-display font-bold text-[#141A15] tabular-nums">
                    {confirmedOrder.orderNumber}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[#4B6354]">
                    {confirmedOrder.paymentMethod === 'flex_70_30' ||
                    (confirmedOrder.flexSettlePreviousAmountIqd ?? 0) > 0
                      ? pc.collectNowLabel
                      : pc.codDriverLabel}
                  </dt>
                  <dd className="font-display font-bold text-[#15803D] tabular-nums">
                    {formatIqd(
                      confirmedOrder.flexCollectNowIqd ??
                        confirmedOrder.codTotal ??
                        confirmedOrder.grandTotal,
                      language
                    )}
                  </dd>
                </div>
                {(confirmedOrder.flexDeferred30Iqd ?? 0) > 0 && (
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-[#4B6354]">
                      {pc.flexDeferredLine(flexConfig.dueDays)}
                    </dt>
                    <dd className="font-bold text-slate-700 tabular-nums">
                      {formatIqd(confirmedOrder.flexDeferred30Iqd ?? 0, language)}
                    </dd>
                  </div>
                )}
                {(confirmedOrder.flexSettlePreviousAmountIqd ?? 0) > 0 && (
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-[#4B6354]">{pc.flexSettledLine}</dt>
                    <dd className="font-bold text-amber-700 tabular-nums">
                      +{formatIqd(confirmedOrder.flexSettlePreviousAmountIqd ?? 0, language)}
                    </dd>
                  </div>
                )}
                {(confirmedOrder.cashbackEarned ?? 0) > 0 && (
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-[#4B6354]">Cash Bank</dt>
                    <dd className="font-bold text-amber-700 tabular-nums">
                      +{formatIqd(confirmedOrder.cashbackEarned ?? 0, language)}
                    </dd>
                  </div>
                )}
              </dl>
            </div>

            <a
              href={
                buildWhatsAppReceiptPayload({
                  order: confirmedOrder,
                  language,
                  storeWhatsappPhone: settings.whatsappPhone,
                }).whatsappUrl
              }
              target="_blank"
              rel="noopener noreferrer"
              className="mt-4 flex min-h-[52px] w-full items-center justify-center gap-2.5 rounded-xl bg-[#1FA855] px-5 text-sm font-bold text-white transition-colors hover:bg-[#189148]"
            >
              <MessageCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span>{t.confirmation.whatsappCta}</span>
            </a>

            <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => {
                  onResetConfirmation();
                  onViewOrders();
                }}
                className="min-h-[48px] rounded-xl border border-[#D4DAD2] bg-white px-4 text-sm font-semibold text-[#141A15] hover:bg-[#F5F7F4]"
              >
                {t.confirmation.viewOrdersCta}
              </button>
              <button
                type="button"
                onClick={() => {
                  onResetConfirmation();
                  onClose();
                }}
                className="min-h-[48px] rounded-xl bg-[#141A15] px-4 text-sm font-semibold text-white hover:bg-[#273129]"
              >
                {t.confirmation.continueCta}
              </button>
            </div>
          </div>
        ) : isCartEmpty ? (
          <div
            data-testid="empty-cart-view"
            className="flex flex-1 flex-col items-center justify-center p-6 text-center"
          >
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F3F5F2] text-[#616B63]">
              <ShoppingBag className="h-6 w-6" aria-hidden="true" />
            </div>
            <h3 className="mt-4 font-display text-lg font-bold text-[#141A15]">
              {t.cart.emptyTitle}
            </h3>
            <p className="mt-1.5 max-w-xs text-sm text-[#566058]">{t.cart.emptyBody}</p>
            <button
              type="button"
              onClick={onClose}
              className="sm-key-emerald mt-6 min-h-[48px] rounded-xl px-6 text-sm font-semibold text-white"
            >
              {t.cart.browseCta}
            </button>
            {recentlyRemoved && (
              <div
                data-testid="cart-undo-remove-banner"
                role="status"
                className="sm-key mt-4 flex w-full max-w-xs items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5 text-xs font-bold text-[#162c24]"
              >
                <span className="truncate">
                  {tc.removedPrefix}: {recentlyRemoved.name}
                </span>
                <button
                  type="button"
                  data-testid="cart-undo-remove-btn"
                  onClick={handleUndoRemove}
                  className="shrink-0 rounded-full bg-[#059669] px-3 py-1 text-[11px] font-extrabold text-white active:scale-95"
                >
                  {tc.undo}
                </button>
              </div>
            )}
          </div>
        ) : (
          <>
            <div className="flex-1 overflow-y-auto p-4 sm:p-5">
              {/* Free Delivery Threshold Progress Bar (30,000 IQD for Normal Users / Reduced or Always Free for Members) */}
              <div
                data-testid="cart-tier-progress"
                className="mb-4 rounded-2xl border border-emerald-200/80 bg-gradient-to-br from-emerald-50/90 to-white p-3.5 shadow-2xs"
              >
                <div className="flex items-center justify-between gap-2 text-xs font-extrabold text-emerald-900">
                  <div className="flex items-center gap-2">
                    <Truck className="h-4 w-4 shrink-0 text-[#15803D]" aria-hidden="true" />
                    <span>
                      {orderPricing.freeDeliveryUnlocked
                        ? language === 'ku'
                          ? 'گەیاندنی خۆڕایی کرایەوە ✓'
                          : language === 'ar'
                            ? 'تم تفعيل التوصيل المجاني ✓'
                            : 'Free Delivery Unlocked ✓'
                        : language === 'ku'
                          ? `${formatIqd(orderPricing.remainingForFreeDeliveryIqd, language)} زیاد بکە بۆ گەیاندنی خۆڕایی (سنوور: ${formatIqd(orderPricing.freeDeliveryMinIqd, language)})`
                          : language === 'ar'
                            ? `أضف ${formatIqd(orderPricing.remainingForFreeDeliveryIqd, language)} للتوصيل المجاني (الحد: ${formatIqd(orderPricing.freeDeliveryMinIqd, language)})`
                            : `Add ${formatIqd(orderPricing.remainingForFreeDeliveryIqd, language)} for Free Delivery (${formatIqd(orderPricing.freeDeliveryMinIqd, language)} min)`}
                    </span>
                  </div>
                </div>

                <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-emerald-100">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#15803D] to-emerald-500 transition-all duration-300"
                    style={{
                      width: `${
                        orderPricing.freeDeliveryUnlocked || orderPricing.freeDeliveryMinIqd <= 0
                          ? 100
                          : Math.max(
                              6,
                              Math.min(
                                100,
                                Math.round(
                                  (merchandiseSubtotalForPricing /
                                    orderPricing.freeDeliveryMinIqd) *
                                    100
                                )
                              )
                            )
                      }%`,
                    }}
                  />
                </div>

                <div className="mt-2 flex items-center justify-between text-[10px] font-bold text-slate-500 tabular-nums">
                  <span>
                    {orderPricing.isMemberActive
                      ? `${orderPricing.activeTierNameEn} • ${orderPricing.cashBankPercent}% Cash Bank`
                      : `${
                          language === 'ku'
                            ? 'بەکارهێنەری ئاسایی'
                            : language === 'ar'
                              ? 'مستخدم عادي'
                              : 'Normal User'
                        } • ${orderPricing.cashBankPercent}% Cash Bank`}
                  </span>
                  <span className="text-emerald-700">
                    {orderPricing.freeDeliveryMinIqd === 0
                      ? language === 'ku'
                        ? 'هەمیشە خۆڕایی'
                        : language === 'ar'
                          ? 'مجاني دائماً'
                          : 'Always Free'
                      : `${formatIqd(orderPricing.freeDeliveryMinIqd, language)}`}
                  </span>
                </div>
                {flexStatus.flexOverdue && orderPricing.freeDeliveryUnlocked && (
                  <p className="mt-1.5 text-[11px] font-semibold text-amber-800">
                    {pc.flexFreeDeliveryPaused}
                  </p>
                )}
              </div>

              {/* SupperMart Club Savings Highlight Banner */}
              {clubConfig.enabled && clubBreakdown.totalClubSavingsIqd > 0 && (
                <div
                  data-testid="cart-club-savings-banner"
                  className="mb-3 rounded-2xl border border-amber-300/90 bg-gradient-to-r from-[#FFFBEB] via-amber-50 to-emerald-50/70 p-3 text-start shadow-2xs"
                >
                  <div className="flex items-center gap-2 text-xs font-extrabold text-amber-950">
                    <Crown className="h-4 w-4 shrink-0 text-[#B45309]" aria-hidden="true" />
                    <span className="tabular-nums">
                      {pc.clubSavedBanner(
                        pc.tierNames[clubBreakdown.effectiveTier],
                        formatIqd(clubBreakdown.totalClubSavingsIqd, language)
                      )}
                    </span>
                  </div>
                </div>
              )}

              {/* Platinum Monthly Mystery Gift Notice */}
              {clubConfig.enabled && clubBreakdown.warehouseMysteryGift && (
                <div
                  data-testid="cart-platinum-mystery-gift"
                  className="mb-3 flex items-center gap-2 rounded-xl border border-emerald-700/30 bg-[#064E3B] px-3 py-2 text-xs font-bold text-amber-300"
                >
                  <Gift className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{pc.platinumMysteryGiftNote}</span>
                </div>
              )}

              {/* Salary-Week Bulk Bonus Progress Bar (25th-5th) */}
              {clubConfig.enabled && clubBreakdown.salaryWeekActive && (
                <div
                  data-testid="cart-salary-week-progress"
                  className={`mb-3 rounded-2xl border p-3 text-start ${
                    clubBreakdown.salaryWeekBonusEligible
                      ? 'border-emerald-300 bg-emerald-50/90'
                      : 'border-amber-200 bg-amber-50/70'
                  }`}
                >
                  <div className="flex items-center gap-2 text-xs font-extrabold text-slate-900">
                    <HighlightBadgeSvg
                      className={`h-4 w-4 shrink-0 ${
                        clubBreakdown.salaryWeekBonusEligible
                          ? 'text-[#15803D]'
                          : 'text-[#F59E0B]'
                      }`}
                    />
                    <span className="tabular-nums">
                      {clubBreakdown.salaryWeekBonusEligible
                        ? pc.salaryWeekUnlocked(
                            formatIqd(clubBreakdown.salaryWeekBonusIqd, language)
                          )
                        : pc.salaryWeekNeed(
                            formatIqd(clubBreakdown.salaryWeekRemainingIqd, language),
                            formatIqd(clubBreakdown.salaryWeekBonusIqd, language)
                          )}
                    </span>
                  </div>
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white/80">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        clubBreakdown.salaryWeekBonusEligible
                          ? 'bg-[#15803D]'
                          : 'bg-[#F59E0B]'
                      }`}
                      style={{ width: `${Math.max(4, clubBreakdown.salaryWeekProgressPct)}%` }}
                    />
                  </div>
                </div>
              )}

              {/* Attached Membership Upgrade COD Line Item */}
              {clubConfig.enabled && clubBreakdown.membershipUpgradeTier && (
                <div
                  data-testid="cart-membership-upgrade-row"
                  className="mb-3 flex items-center justify-between gap-2 rounded-2xl border border-amber-300 bg-gradient-to-r from-[#F59E0B]/15 to-amber-50 px-3.5 py-2.5"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Crown className="h-4 w-4 shrink-0 text-[#B45309]" aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-extrabold text-[#141A15]">
                        {clubBreakdown.membershipUpgradeTier === 'platinum'
                          ? pc.membershipUpgradePlatinum
                          : pc.membershipUpgradeGold}
                      </p>
                      <p className="text-[11px] font-bold text-[#B45309] tabular-nums">
                        +{formatIqd(clubBreakdown.membershipFeeIqd, language)}
                      </p>
                    </div>
                  </div>
                  {onClearPendingUpgrade && (
                    <button
                      type="button"
                      onClick={onClearPendingUpgrade}
                      aria-label={t.cart.remove}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-amber-900/70 hover:bg-amber-200/60 hover:text-amber-950"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
              )}

              {/* 4-Tier Membership Active Banner OR Normal User Live Savings Upsell */}
              {orderPricing.isMemberActive && orderPricing.activeTierId ? (
                <div
                  data-testid="cart-vip-active-banner"
                  className={`mb-3 flex items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 shadow-sm ${
                    orderPricing.activeTierId === 'silver'
                      ? 'border-slate-300 bg-gradient-to-r from-slate-700 to-slate-800 text-white'
                      : orderPricing.activeTierId === 'gold'
                        ? 'border-amber-300 bg-gradient-to-r from-amber-500 via-yellow-500 to-amber-600 text-slate-950'
                        : orderPricing.activeTierId === 'platinum'
                          ? 'border-cyan-300/60 bg-gradient-to-r from-slate-900 via-teal-950 to-slate-800 text-white'
                          : 'border-amber-400 bg-gradient-to-r from-neutral-950 via-zinc-900 to-emerald-950 text-white'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Crown className="h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="text-xs font-black uppercase tracking-wide">
                        {orderPricing.activeTierId} •{' '}
                        {language === 'ku'
                          ? 'ئەندامێتی چالاکە ✓'
                          : language === 'ar'
                            ? 'عضوية مفعّلة ✓'
                            : 'Active Member ✓'}
                      </p>
                      <p className="text-[11px] font-semibold opacity-90 tabular-nums">
                        {language === 'ku'
                          ? `پاشەکەوتی کارتەکەت لەم سەبەتەیەدا: ${formatIqd(orderPricing.totalMemberSavingsIqd, language)}`
                          : language === 'ar'
                            ? `وفّرت ببطاقتك في هذه السلة: ${formatIqd(orderPricing.totalMemberSavingsIqd, language)}`
                            : `Card savings on this cart: ${formatIqd(orderPricing.totalMemberSavingsIqd, language)}`}
                      </p>
                    </div>
                  </div>
                  {effectiveVipProfile?.code && (
                    <span
                      dir="ltr"
                      className="shrink-0 rounded-lg bg-white/15 px-2 py-0.5 font-mono text-[10px] font-bold"
                    >
                      {effectiveVipProfile.code}
                    </span>
                  )}
                </div>
              ) : (
                !containsMembershipCard &&
                onOpenMembership &&
                orderPricing.potentialSavingsByTier.vip.totalOrderSavingsIqd > 0 && (
                  <button
                    type="button"
                    data-testid="cart-vip-upsell-btn"
                    onClick={() => {
                      onClose();
                      onOpenMembership();
                    }}
                    className="mb-3 flex w-full items-center justify-between gap-2 rounded-2xl border border-amber-300 bg-gradient-to-r from-amber-50 via-yellow-50 to-emerald-50 px-3.5 py-2.5 text-start shadow-2xs transition hover:brightness-95 active:scale-[0.99]"
                  >
                    <div className="flex items-start gap-2 min-w-0">
                      <Crown className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-amber-950 tabular-nums">
                          {language === 'ku'
                            ? `کارتی Gold/VIP چالاک بکە و ${formatIqd(orderPricing.potentialSavingsByTier.vip.totalOrderSavingsIqd, language)} لەم سەبەتەیەدا پاشەکەوت بکە + بێ سنووری ${formatIqd(storeConfig.normalUserRules.freeDeliveryMinIqd, language)} ←`
                            : language === 'ar'
                              ? `افتح بطاقة Gold/VIP لتوفير ${formatIqd(orderPricing.potentialSavingsByTier.vip.totalOrderSavingsIqd, language)} في هذه السلة + تخطّي حد ${formatIqd(storeConfig.normalUserRules.freeDeliveryMinIqd, language)} ←`
                              : `Unlock Gold/VIP Card to save ${formatIqd(orderPricing.potentialSavingsByTier.vip.totalOrderSavingsIqd, language)} on THIS cart + skip the ${formatIqd(storeConfig.normalUserRules.freeDeliveryMinIqd, language)} minimum →`}
                        </p>
                        <p className="mt-0.5 text-[10px] font-bold text-emerald-800 tabular-nums">
                          Gold: -{formatIqd(orderPricing.potentialSavingsByTier.gold.totalOrderSavingsIqd, language)} · VIP: -{formatIqd(orderPricing.potentialSavingsByTier.vip.totalOrderSavingsIqd, language)}
                        </p>
                      </div>
                    </div>
                  </button>
                )
              )}

              {/* Cash Bank Earned Preview */}
              {activeEstimatedCashbackIqd > 0 && (
                <div
                  data-testid="cart-cashbank-earn-banner"
                  className="mb-3 flex items-center gap-2 rounded-xl border border-amber-200/80 bg-amber-50/80 px-3 py-2 text-xs font-bold text-amber-900"
                >
                  <HighlightBadgeSvg className="h-4 w-4 shrink-0 text-[#F59E0B]" />
                  <span>
                    {pc.cashBankEarnNote(
                      formatIqd(activeEstimatedCashbackIqd, language)
                    )}
                  </span>
                </div>
              )}

              {/* Store Closed Alert */}
              {!settings.isStoreOpen && (
                <div className="mb-3 flex items-start gap-2.5 rounded-xl border border-[#F0C9C4] bg-[#FDF2F0] p-3.5 text-xs font-medium text-[#9A2E20]">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{t.cart.storeClosedNotice}</span>
                </div>
              )}

              {/* Daily 250 IQD Loss-Leader Cart Lock Banner */}
              {hasDailyDealBlock && (
                <div
                  role="alert"
                  data-testid="cart-daily250-lock-banner"
                  data-min-non-deal={DAILY_250_MIN_NON_DEAL_IQD}
                  className="mb-3 rounded-2xl border border-rose-300 bg-rose-50 p-3.5 text-start"
                >
                  <div className="flex items-start gap-2.5">
                    <Lock className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" aria-hidden="true" />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-extrabold text-rose-900">
                        {pc.dailyDealLockTitle}
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-rose-800">
                        {pc.dailyDealLockBody(
                          formatIqd(dailyDealEval.remainingToUnlockIqd, language)
                        )}
                      </p>
                      {dailyDealEval.primaryDealProductId && (
                        <button
                          type="button"
                          data-testid="cart-remove-daily250-btn"
                          onClick={() => {
                            for (const dl of dailyDealEval.dealLines) {
                              onRemove(dl.product.id);
                            }
                          }}
                          className="mt-2.5 inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-rose-700 px-3 text-xs font-extrabold text-white hover:bg-rose-800 active:scale-95"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{pc.dailyDealRemoveBtn}</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Inline 4-Second Undo Strip after Swipe / Tap Remove */}
              {recentlyRemoved && (
                <div
                  data-testid="cart-undo-remove-banner"
                  role="status"
                  className="sm-key mb-3 flex items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5 text-xs font-bold text-[#162c24]"
                >
                  <span className="truncate">
                    {tc.removedPrefix}: {recentlyRemoved.name}
                  </span>
                  <button
                    type="button"
                    data-testid="cart-undo-remove-btn"
                    onClick={handleUndoRemove}
                    className="shrink-0 rounded-full bg-[#059669] px-3 py-1 text-[11px] font-extrabold text-white active:scale-95"
                  >
                    {tc.undo}
                  </button>
                </div>
              )}

              {/* Cart Items List (Pointer-Captured Swipe-to-Remove) */}
              <ul className="space-y-2">
                {lines.map((line) => {
                  const {
                    product,
                    quantity,
                    lineTotal,
                    selectedSize,
                    selectedColor,
                    selectedVariant,
                    selectedOptionLabel,
                    selectedAddons,
                    addonsUnitTotal,
                    kitchenNote,
                  } = line;
                  const name = getNameByLang(product, language);
                  const unitPriceWithAddons = product.ourPrice + (addonsUnitTotal ?? 0);
                  const optionChips = [selectedSize, selectedColor, selectedVariant].filter(
                    (v): v is string => Boolean(v && v.trim())
                  );
                  const hasStructuredExtras =
                    (selectedAddons && selectedAddons.length > 0) || Boolean(kitchenNote);
                  const optionSummary =
                    optionChips.length > 0
                      ? optionChips.join(' · ')
                      : !hasStructuredExtras && selectedOptionLabel
                        ? selectedOptionLabel
                        : '';

                  return (
                    <li key={product.id}>
                      <SwipeActionRow
                        data-testid={`cart-swipe-row-${product.id}`}
                        actionLabel={t.cart.remove}
                        tone="danger"
                        isRtl={language !== 'en'}
                        onCommit={() => handleRemoveWithUndo(line, name)}
                      >
                        <div className="flex gap-3 rounded-2xl border border-[#ECEFEA] bg-white p-2.5">
                          <ProductMediaImage
                            product={product}
                            categories={categories}
                            alt={name}
                            className="relative h-15 w-15 shrink-0 overflow-hidden rounded-xl bg-[#F8FAFC] p-1"
                            imgClassName="h-full w-full object-contain"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="truncate font-display text-sm font-bold text-[#141A15]">
                                  {name}
                                </p>
                                {isDaily250DealProduct(product) && (
                                  <span className="mt-0.5 inline-block rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-900">
                                    {pc.dailyDealBadge}
                                  </span>
                                )}
                                <p className="text-xs text-[#616B63]">
                                  <bdi dir="ltr">{product.size}</bdi> ·{' '}
                                  <bdi className="tabular-nums">
                                    {formatIqd(unitPriceWithAddons, language)}
                                  </bdi>
                                </p>
                                {optionSummary && (
                                  <p
                                    data-testid={`cart-line-option-${product.id}`}
                                    className="mt-0.5 text-[11px] font-semibold text-[#15803D]"
                                  >
                                    {optionSummary}
                                  </p>
                                )}
                                {selectedAddons && selectedAddons.length > 0 && (
                                  <p className="mt-0.5 text-[11px] text-[#4E5750]">
                                    + {selectedAddons.map((a) => getNameByLang(a, language)).join(', ')}
                                  </p>
                                )}
                                {kitchenNote && (
                                  <p className="mt-0.5 text-[11px] italic text-[#5B665D]">
                                    “{kitchenNote}”
                                  </p>
                                )}
                              </div>
                              <button
                                type="button"
                                data-testid={`cart-remove-${product.id}`}
                                onClick={() => handleRemoveWithUndo(line, name)}
                                aria-label={`${t.cart.remove} ${name}`}
                                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#7A847C] hover:bg-[#F3F5F2] hover:text-[#B42318]"
                              >
                                <Trash2 className="h-4 w-4" aria-hidden="true" />
                              </button>
                            </div>

                            <div className="mt-1.5 flex items-center justify-between gap-2">
                              <div className="sm-well inline-flex min-h-[40px] items-center rounded-xl p-0.5">
                                <button
                                  type="button"
                                  onClick={() => onDecrement(product)}
                                  aria-label={`${t.product.decreaseQty} ${name}`}
                                  className="flex h-9 w-9 items-center justify-center rounded-lg text-[#141A15] hover:bg-white/80 active:scale-95"
                                >
                                  <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                                <span className="min-w-[26px] text-center text-sm font-extrabold text-[#162c24]">
                                  <RollingCounter value={quantity} />
                                </span>
                                <button
                                  type="button"
                                  disabled={isDaily250DealProduct(product) && quantity >= 1}
                                  onClick={() => onIncrement(product)}
                                  aria-label={`${t.product.increaseQty} ${name}`}
                                  className="flex h-9 w-9 items-center justify-center rounded-lg text-[#141A15] hover:bg-white/80 active:scale-95 disabled:cursor-not-allowed disabled:opacity-35"
                                >
                                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                              </div>

                              <span className="font-display text-sm font-bold text-[#141A15] tabular-nums">
                                {formatIqd(lineTotal, language)}
                              </span>
                            </div>
                          </div>
                        </div>
                      </SwipeActionRow>
                    </li>
                  );
                })}
              </ul>

              {/* SUPPERMART FLEX 70/30 PAYMENT SELECTOR & GUARDRAILS */}
              {flexConfig.enabled && (
                <div className="mt-4 space-y-2.5" data-testid="cart-payment-method-section">
                  <div className="flex items-center justify-between gap-2">
                    <p className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800">
                      <CreditCard className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
                      <span>{pc.paymentTitle}</span>
                    </p>
                    <span className="text-[11px] font-semibold text-slate-500">
                      {pc.flexZeroInterest}
                    </span>
                  </div>

                  {/* Soft Overdue Banner (Polite, Non-Aggressive, Zero Late Fees) */}
                  {flexStatus.flexOverdue ? (
                    <div
                      data-testid="cart-flex-overdue-banner"
                      className="rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-start"
                    >
                      <div className="flex items-start gap-2.5">
                        <CalendarClock
                          className="mt-0.5 h-4 w-4 shrink-0 text-amber-700"
                          aria-hidden="true"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-extrabold text-amber-950">
                            {pc.flexOverdueTitle}
                          </p>
                          <p className="mt-1 text-xs leading-relaxed text-amber-900">
                            {pc.flexOverdueBody(
                              formatIqd(flexStatus.flexBalanceOwed, language)
                            )}
                          </p>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-2">
                      {/* Option 1: Cash on Delivery */}
                      <button
                        type="button"
                        data-testid="payment-option-cod"
                        onClick={() => setSelectedPayment('cod')}
                        className={`flex items-center justify-between gap-3 rounded-2xl border p-3.5 text-start transition-all ${
                          selectedPayment === 'cod'
                            ? 'border-[#15803D] bg-emerald-50/70 ring-1 ring-[#15803D]/25'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <span
                            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                              selectedPayment === 'cod'
                                ? 'border-[#15803D] bg-[#15803D]'
                                : 'border-slate-300 bg-white'
                            }`}
                          >
                            {selectedPayment === 'cod' && (
                              <span className="h-2 w-2 rounded-full bg-white" />
                            )}
                          </span>
                          <div>
                            <p className="text-xs font-extrabold text-slate-900">
                              {pc.codCardTitle}
                            </p>
                            <p className="text-[11px] font-medium text-slate-500">
                              {pc.codCardSub}
                            </p>
                          </div>
                        </div>
                        <span className="font-display text-xs font-extrabold text-slate-900 tabular-nums">
                          {formatIqd(finalCodPayableIqd, language)}
                        </span>
                      </button>

                      {/* Option 2: SupperMart Flex 70/30 (Unlocked vs Locked) */}
                      {flexStatus.flexEligible ? (
                        <div
                          className={`rounded-2xl border transition-all ${
                            selectedPayment === 'flex_70_30'
                              ? 'border-[#15803D] bg-emerald-50/80 ring-1 ring-[#15803D]/30'
                              : 'border-slate-200 bg-white hover:border-emerald-300'
                          }`}
                        >
                          <button
                            type="button"
                            data-testid="payment-option-flex"
                            disabled={!flexPreviewSplit.canUseFlexOnCart}
                            onClick={() => {
                              if (flexPreviewSplit.canUseFlexOnCart) {
                                setSelectedPayment('flex_70_30');
                                void trackFunnelEvent('bnpl_selected', {
                                  uid: profile?.uid ?? null,
                                  valueIqd: flexPreviewSplit.deferred30Iqd,
                                  language,
                                  oncePerSessionKey: 'bnpl_selected',
                                });
                              }
                            }}
                            className="flex w-full items-start justify-between gap-3 p-3.5 text-start disabled:cursor-not-allowed disabled:opacity-60"
                          >
                            <div className="flex items-start gap-2.5">
                              <span
                                className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                                  selectedPayment === 'flex_70_30'
                                    ? 'border-[#15803D] bg-[#15803D]'
                                    : 'border-slate-300 bg-white'
                                }`}
                              >
                                {selectedPayment === 'flex_70_30' && (
                                  <span className="h-2 w-2 rounded-full bg-white" />
                                )}
                              </span>
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <p className="text-xs font-extrabold text-slate-900">
                                    {pc.flexCardTitle}
                                  </p>
                                  <span className="rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-800">
                                    70/30
                                  </span>
                                </div>
                                <p className="mt-0.5 text-[11px] font-semibold text-emerald-800">
                                  {pc.flexCardSub(flexConfig.dueDays)}
                                </p>
                                <p className="mt-1 text-[11px] font-medium text-slate-500 tabular-nums">
                                  {pc.flexLimitLine(
                                    formatIqd(flexPreviewSplit.availableCreditForOrderIqd, language),
                                    formatIqd(flexStatus.flexCreditLimit, language)
                                  )}
                                </p>
                              </div>
                            </div>
                            <div className="shrink-0 text-end">
                              <p className="font-display text-xs font-extrabold text-[#15803D] tabular-nums">
                                {formatIqd(
                                  roundNearest250Iqd(
                                    Math.max(
                                      0,
                                      finalCodPayableIqd - flexPreviewSplit.deferred30Iqd
                                    )
                                  ),
                                  language
                                )}
                              </p>
                              <p className="text-[10px] font-semibold text-slate-500 tabular-nums">
                                +{formatIqd(flexPreviewSplit.deferred30Iqd, language)} / {flexConfig.dueDays}d
                              </p>
                            </div>
                          </button>

                          {/* Live 70/30 Breakdown & Guardrail Notices when Flex is active or exhausted */}
                          {(selectedPayment === 'flex_70_30' || flexPreviewSplit.creditExhausted) && (
                            <div className="space-y-2 border-t border-emerald-200/70 px-3.5 pb-3.5 pt-2.5 text-[11px]">
                              {flexPreviewSplit.creditExhausted ? (
                                <p className="flex items-start gap-1.5 font-semibold text-amber-800">
                                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                  <span>{pc.flexExhaustedNote}</span>
                                </p>
                              ) : (
                                <>
                                  <div className="flex items-center justify-between text-slate-700">
                                    <span>{pc.flexUpfrontLine}</span>
                                    <span className="font-bold text-slate-900 tabular-nums">
                                      {formatIqd(
                                        flexSplit.upfront70Iqd +
                                          flexSplit.excludedItemsTotalIqd +
                                          effectiveDeliveryFeeIqd,
                                        language
                                      )}
                                    </span>
                                  </div>
                                  <div className="flex items-center justify-between text-slate-700">
                                    <span>{pc.flexDeferredLine(flexConfig.dueDays)}</span>
                                    <span className="font-bold text-[#15803D] tabular-nums">
                                      {formatIqd(flexSplit.deferred30Iqd, language)}
                                    </span>
                                  </div>

                                  {flexSplit.wasCreditLimitCapped && (
                                    <p className="flex items-start gap-1.5 rounded-lg bg-amber-50 px-2.5 py-1.5 font-semibold text-amber-800">
                                      <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                      <span>
                                        {pc.flexCappedNote(
                                          formatIqd(flexSplit.availableCreditForOrderIqd, language)
                                        )}
                                      </span>
                                    </p>
                                  )}

                                  {flexSplit.excludedLines.length > 0 && (
                                    <div className="rounded-lg bg-slate-100/90 px-2.5 py-2 text-slate-700">
                                      <p className="font-bold text-slate-800">
                                        {pc.flexExcludedTitle}{' '}
                                        <span className="tabular-nums">
                                          {formatIqd(flexSplit.excludedItemsTotalIqd, language)}
                                        </span>
                                      </p>
                                      <p className="mt-0.5 text-[10px] text-slate-600">
                                        {flexSplit.excludedLines
                                          .map((l) => getNameByLang(l.product, language))
                                          .join(' · ')}
                                      </p>
                                    </div>
                                  )}
                                </>
                              )}
                            </div>
                          )}
                        </div>
                      ) : (
                        /* Locked State with Exact Unlock Progress Bar */
                        <div
                          data-testid="payment-option-flex-locked"
                          className="rounded-2xl border border-slate-200 bg-[#F8FAFC] p-3.5 text-start"
                        >
                          <div className="flex items-start gap-2.5">
                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-200/80 text-slate-600">
                              <Lock className="h-4 w-4" aria-hidden="true" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-extrabold text-slate-700">
                                {pc.flexLockedTitle}
                              </p>
                              <p className="mt-0.5 text-[11px] leading-relaxed text-slate-600">
                                {flexStatus.lockReason === 'unverified'
                                  ? pc.flexUnlockVerify
                                  : pc.flexUnlockOrders(flexStatus.ordersRemainingToUnlock)}
                              </p>
                              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                                <div
                                  className="h-full rounded-full bg-[#15803D] transition-all duration-300"
                                  style={{
                                    width: `${Math.max(8, flexStatus.unlockProgressPct)}%`,
                                  }}
                                />
                              </div>
                              <div className="mt-1.5 flex items-center justify-between text-[10px] font-bold text-slate-500 tabular-nums">
                                <span>
                                  {Math.min(
                                    flexStatus.completedPaidOrders,
                                    flexConfig.minVerifiedOrders
                                  )}{' '}
                                  / {flexConfig.minVerifiedOrders}
                                </span>
                                {flexStatus.lockReason === 'unverified' && (
                                  <button
                                    type="button"
                                    onClick={onEditProfile}
                                    className="text-[#15803D] underline hover:text-emerald-800"
                                  >
                                    {pc.flexVerifyCta}
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Highlighted Amber Zero-Trip Settlement Toggle (works on BOTH COD & Flex orders) */}
                  {flexStatus.flexBalanceOwed > 0 && (
                    <label
                      data-testid="cart-flex-settle-toggle"
                      className={`flex cursor-pointer items-start justify-between gap-3 rounded-2xl border p-3.5 transition-all ${
                        settlePreviousBalance
                          ? 'border-[#F59E0B] bg-amber-50 ring-1 ring-[#F59E0B]/40'
                          : 'border-amber-300/90 bg-amber-50/70 hover:bg-amber-50'
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <ShieldCheck
                          className="mt-0.5 h-4 w-4 shrink-0 text-amber-700"
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-extrabold leading-snug text-amber-950">
                            {flexStatus.flexOverdue
                              ? pc.settleToggleTitleOverdue(
                                  formatIqd(flexStatus.flexBalanceOwed, language)
                                )
                              : pc.settleToggleTitleOnTime(
                                  formatIqd(flexStatus.flexBalanceOwed, language),
                                  formatIqd(flexConfig.repaymentBonusIqd, language)
                                )}
                          </p>
                          <p className="mt-0.5 text-[11px] font-medium text-amber-800/90">
                            {pc.settleToggleSub}
                          </p>
                        </div>
                      </div>
                      <input
                        type="checkbox"
                        data-testid="cart-flex-settle-checkbox"
                        checked={settlePreviousBalance}
                        onChange={(e) => setSettlePreviousBalance(e.target.checked)}
                        className="mt-0.5 h-5 w-5 shrink-0 rounded border-amber-500 text-amber-600 focus:ring-[#F59E0B]"
                      />
                    </label>
                  )}
                </div>
              )}

              {/* FIFO Cash Bank Balance Redemption Toggle (excludes expired entries, burns oldest first) */}
              {walletBalance > 0 && activeMaxWalletRedeemableIqd > 0 && (
                <label
                  data-testid="cart-wallet-toggle-row"
                  className="mt-4 flex cursor-pointer items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3.5"
                >
                  <div className="flex items-start gap-2.5">
                    <Wallet className="mt-0.5 h-4 w-4 shrink-0 text-[#15803D]" aria-hidden="true" />
                    <div>
                      <p className="text-xs font-extrabold text-emerald-950">{pc.useWalletTitle}</p>
                      <p className="text-[11px] font-medium text-emerald-800/90 tabular-nums">
                        {pc.useWalletAvailable(
                          formatIqd(walletBalance, language),
                          formatIqd(activeMaxWalletRedeemableIqd, language)
                        )}
                      </p>
                      {clubBreakdown.oldestBonusExpiresInDays !== null && (
                        <p
                          data-testid="cart-fifo-expiry-note"
                          className="mt-0.5 text-[11px] font-bold text-amber-800 tabular-nums"
                        >
                          {useWalletBalance
                            ? pc.fifoSavingLine(
                                formatIqd(activeWalletAppliedIqd, language),
                                clubBreakdown.oldestBonusExpiresInDays
                              )
                            : pc.fifoExpiringHint(clubBreakdown.oldestBonusExpiresInDays)}
                        </p>
                      )}
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    data-testid="cart-use-wallet-checkbox"
                    checked={useWalletBalance}
                    onChange={(e) => setUseWalletBalance(e.target.checked)}
                    className="h-5 w-5 rounded border-emerald-400 text-[#15803D] focus:ring-emerald-500"
                  />
                </label>
              )}

              {/* Collapsible Invite / Promo & Personal Referral Code Box */}
              <div
                data-testid="cart-promo-code-section"
                data-ref-discount={REFERRAL_DISCOUNT_IQD}
                data-ref-min-order={REFERRAL_MIN_ORDER_IQD}
                className="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-slate-50/70"
              >
                <button
                  type="button"
                  data-testid="cart-promo-toggle-btn"
                  onClick={() => setPromoBoxExpanded((v) => !v)}
                  className="flex min-h-[44px] w-full items-center justify-between gap-2 px-3.5 py-2.5 text-start transition hover:bg-slate-100/70"
                >
                  <span className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800">
                    <Tag className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
                    <span>
                      {language === 'ku'
                        ? 'کۆدی پڕۆمۆ / بانگهێشت'
                        : language === 'ar'
                          ? 'كود البرومو / الدعوة'
                          : 'Invite / Promo Code'}
                    </span>
                    {effectivePromoCodeForOrder && (
                      <span
                        dir="ltr"
                        className="rounded-full bg-emerald-100 px-2 py-0.5 font-mono text-[10px] font-black text-emerald-800"
                      >
                        {effectivePromoCodeForOrder} ✓
                      </span>
                    )}
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 text-slate-400 transition-transform ${
                      promoBoxExpanded ? 'rotate-180' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>

                {promoBoxExpanded && (
                  <div className="space-y-2 border-t border-slate-200/80 p-3.5">
                    {/* Friendly Welcome Chip when invited via ?ref=CODE or valid personal referral */}
                    {loadedReferralLookup &&
                      promoEval?.type === 'referral' &&
                      promoEval.reason !== 'self_referral' &&
                      promoEval.reason !== 'phone_match' &&
                      promoEval.reason !== 'not_first_order' && (
                        <div
                          data-testid="cart-referral-welcome-chip"
                          className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-900"
                        >
                          <Gift className="h-4 w-4 shrink-0 text-[#15803D]" aria-hidden="true" />
                          <span>{pc.invitedByChip(loadedReferralLookup.firstName)}</span>
                        </div>
                      )}

                    {/* Active Top Person Promoter Confirmation Chip */}
                    {loadedPromoter && (
                      <div
                        data-testid="cart-promoter-active-chip"
                        className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-900"
                      >
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-[#15803D]" aria-hidden="true" />
                        <span>
                          {language === 'ku'
                            ? `کۆدی پرۆمۆتەر چالاکە: ${loadedPromoter.code} (${loadedPromoter.fullName})`
                            : language === 'ar'
                              ? `كود الدعوة مفعل: ${loadedPromoter.code} (${loadedPromoter.fullName})`
                              : `Invite Code Active: ${loadedPromoter.code} (${loadedPromoter.fullName})`}
                        </span>
                      </div>
                    )}

                    <div className="flex gap-2">
                      <input
                        type="text"
                        dir="ltr"
                        data-testid="cart-promo-code-input"
                        value={promoInput}
                        onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            void runCodeLookup(promoInput);
                          }
                        }}
                        placeholder={pc.promoPlaceholder}
                        maxLength={24}
                        className="min-h-[42px] flex-1 rounded-xl border border-slate-200 bg-white px-3 font-mono text-xs font-bold uppercase tracking-wider text-slate-900 placeholder:font-sans placeholder:normal-case placeholder:tracking-normal placeholder:text-slate-400 focus:border-[#15803D] focus:outline-none"
                      />
                      {appliedCodeStr ? (
                        <button
                          type="button"
                          data-testid="cart-promo-remove-btn"
                          onClick={() => {
                            setPromoInput('');
                            setAppliedCodeStr('');
                            setLoadedCampaignPromo(null);
                            setLoadedReferralLookup(null);
                            setLoadedPromoter(null);
                            setPromoterSelfError(false);
                          }}
                          className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-bold text-slate-700 hover:bg-slate-100 active:scale-95"
                        >
                          {pc.promoRemoveBtn}
                        </button>
                      ) : (
                        <button
                          type="button"
                          data-testid="cart-promo-apply-btn"
                          disabled={promoLoading || promoInput.trim().length < 3}
                          onClick={() => void runCodeLookup(promoInput)}
                          className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 text-xs font-extrabold text-white hover:bg-slate-800 active:scale-95 disabled:opacity-50"
                        >
                          {promoLoading && (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                          )}
                          <span>{pc.promoApplyBtn}</span>
                        </button>
                      )}
                    </div>

                    {promoterSelfError && (
                      <p data-testid="cart-promo-feedback" className="text-xs font-bold text-rose-700">
                        {pc.promoErrSelf}
                      </p>
                    )}

                    {!loadedPromoter && !promoterSelfError && promoEval && (
                      <p
                        data-testid="cart-promo-feedback"
                        className={`text-xs font-bold ${
                          promoEval.valid ? 'text-[#15803D]' : 'text-rose-700'
                        }`}
                      >
                        {promoEval.valid
                          ? `${pc.promoAppliedLine(promoEval.code)}: -${formatIqd(
                              promoEval.discountIqd,
                              language
                            )}`
                          : promoEval.reason === 'self_referral'
                            ? pc.promoErrSelf
                            : promoEval.reason === 'phone_match'
                              ? pc.promoErrPhoneMatch
                              : promoEval.reason === 'not_first_order'
                                ? pc.promoErrFirstOrder
                                : promoEval.reason === 'below_min_order'
                                  ? pc.promoErrMinOrder(
                                      formatIqd(promoEval.minOrderIqd, language)
                                    )
                                  : promoEval.reason === 'expired'
                                    ? pc.promoErrExpired
                                    : promoEval.reason === 'inactive'
                                      ? pc.promoErrInactive
                                      : promoEval.reason === 'max_uses_reached'
                                        ? pc.promoErrMaxUses
                                        : pc.promoErrNotFound}
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Delivery Timing: Express Now (25m) vs Schedule Today (DeliveryTimeWheel) */}
              <div className="mt-4 space-y-2.5">
                <p className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                  <Clock className="h-3.5 w-3.5 text-[#059669]" aria-hidden="true" />
                  <span>{pc.slotTitle}</span>
                </p>

                <div
                  role="tablist"
                  aria-label={pc.slotTitle}
                  className="sm-well grid grid-cols-2 gap-1 rounded-2xl p-1"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={deliveryMode === 'express'}
                    data-testid="cart-mode-express"
                    onClick={() => {
                      setDeliveryMode('express');
                    }}
                    className={`min-h-[40px] rounded-xl px-2.5 text-xs font-extrabold transition-all ${
                      deliveryMode === 'express'
                        ? 'sm-tactile-pill-active text-[#047857]'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tc.expressNow}
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={deliveryMode === 'scheduled'}
                    data-testid="cart-mode-scheduled"
                    onClick={() => {
                      setDeliveryMode('scheduled');
                      const snapped = snapDeliverySlotMinutes(scheduledMinutes);
                      setScheduledMinutes(snapped);
                    }}
                    className={`min-h-[40px] rounded-xl px-2.5 text-xs font-extrabold transition-all ${
                      deliveryMode === 'scheduled'
                        ? 'sm-tactile-pill-active text-[#047857]'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tc.scheduleToday}
                  </button>
                </div>

                {deliveryMode === 'scheduled' && (
                  <DeliveryTimeWheel
                    data-testid="cart-delivery-time-wheel"
                    valueMinutes={scheduledMinutes}
                    onChangeMinutes={(nextMinutes) => {
                      setScheduledMinutes(nextMinutes);
                    }}
                    title={tc.wheelTitle}
                    dragHint={tc.wheelHint}
                  />
                )}
              </div>

              {/* Landmark Note + Transactional WhatsApp Opt-In */}
              <div className="mt-4 space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    {pc.landmarkLabel}
                  </label>
                  <input
                    type="text"
                    data-testid="cart-landmark-input"
                    value={landmarkNote}
                    onChange={(e) => setLandmarkNote(e.target.value)}
                    placeholder={pc.landmarkPlaceholder}
                    maxLength={180}
                    className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:border-[#15803D] focus:outline-none"
                  />
                </div>

                <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-xs font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    data-testid="cart-whatsapp-optin"
                    checked={whatsappOptIn}
                    onChange={(e) => setWhatsappOptIn(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-[#15803D] focus:ring-emerald-500"
                  />
                  <span>{pc.waOptIn}</span>
                </label>
              </div>

              {/* Saved Customer Delivery Preview */}
              {profile && (
                <div className="mt-4 rounded-xl border border-[#E5E7E4] bg-[#FAFBF9] p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#566058]">
                      <MapPin className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
                      {t.cart.deliverToLabel}
                    </span>
                    <button
                      type="button"
                      onClick={onEditProfile}
                      className="min-h-[36px] rounded-lg px-2.5 text-xs font-semibold text-[#15803D] hover:bg-[#EFF6F2]"
                    >
                      {t.cart.editProfile}
                    </button>
                  </div>
                  <p className="text-sm font-bold text-[#141A15]">
                    {profile.fullName} ·{' '}
                    <span dir="ltr" className="font-medium tabular-nums">
                      {profile.phoneDisplay}
                    </span>
                  </p>
                  <p className="mt-0.5 text-xs text-[#566058]">
                    {profile.addressText}
                    {profile.buildingNotes ? ` (${profile.buildingNotes})` : ''}
                  </p>
                </div>
              )}

              {/* Submit Error Notice */}
              {submitErrorCode && (
                <div
                  role="alert"
                  className="mt-4 flex items-start gap-2.5 rounded-xl border border-[#F0C9C4] bg-[#FDF2F0] p-3.5 text-xs font-medium text-[#9A2E20]"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{getErrorMessage(submitErrorCode)}</span>
                </div>
              )}
            </div>

            {/* Sticky Bottom Totals & Buy CTA */}
            <div className="border-t border-[#E5E7E4] bg-[#FAFBF9] p-4 sm:p-5">
              <dl className="space-y-1.5 text-sm">
                <div className="flex items-center justify-between text-[#4E5750]">
                  <dt>{t.cart.subtotal}</dt>
                  <dd className="font-semibold text-[#141A15] tabular-nums">
                    {formatIqd(summary.subtotal, language)}
                  </dd>
                </div>
                {clubConfig.enabled && clubBreakdown.clubDiscountIqd > 0 && (
                  <div className="flex items-center justify-between text-[#15803D]">
                    <dt className="font-semibold">
                      {pc.clubDiscountLabel(
                        pc.tierNames[clubBreakdown.effectiveTier],
                        clubBreakdown.highMarginDiscountPct
                      )}
                    </dt>
                    <dd className="font-extrabold tabular-nums">
                      -{formatIqd(clubBreakdown.clubDiscountIqd, language)}
                    </dd>
                  </div>
                )}
                {orderPricing.isMemberActive && orderPricing.memberDiscountIqd > 0 && (
                  <div
                    data-testid="cart-vip-savings-row"
                    className="flex items-center justify-between text-[#15803D]"
                  >
                    <dt className="inline-flex items-center gap-1 font-bold">
                      <Crown className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
                      <span>
                        {language === 'ku'
                          ? `داشکاندنی ${orderPricing.activeTierId?.toUpperCase()} (${orderPricing.discountPercent}٪)`
                          : language === 'ar'
                            ? `خصم عضوية ${orderPricing.activeTierId?.toUpperCase()} (${orderPricing.discountPercent}%)`
                            : `${orderPricing.activeTierId?.toUpperCase()} Card Discount (${orderPricing.discountPercent}%)`}
                      </span>
                    </dt>
                    <dd className="font-extrabold tabular-nums">
                      -{formatIqd(orderPricing.memberDiscountIqd, language)}
                    </dd>
                  </div>
                )}
                {activePromoDiscountIqd > 0 && promoEval?.valid && (
                  <div
                    data-testid="cart-promo-discount-row"
                    className="flex items-center justify-between text-[#15803D]"
                  >
                    <dt className="font-semibold">
                      {pc.promoAppliedLine(promoEval.code)}
                    </dt>
                    <dd className="font-extrabold tabular-nums">
                      -{formatIqd(activePromoDiscountIqd, language)}
                    </dd>
                  </div>
                )}
                {clubConfig.enabled && clubBreakdown.membershipFeeIqd > 0 && (
                  <div className="flex items-center justify-between text-amber-800">
                    <dt className="font-semibold">
                      {clubBreakdown.membershipUpgradeTier === 'platinum'
                        ? pc.membershipUpgradePlatinum
                        : pc.membershipUpgradeGold}
                    </dt>
                    <dd className="font-extrabold tabular-nums">
                      +{formatIqd(clubBreakdown.membershipFeeIqd, language)}
                    </dd>
                  </div>
                )}
                <div className="flex items-center justify-between text-[#4E5750]">
                  <dt>{t.cart.deliveryFee}</dt>
                  <dd className="font-semibold text-[#141A15] tabular-nums">
                    {effectiveDeliveryFeeIqd === 0 ? (
                      <span className="font-extrabold text-[#15803D]">{t.cart.free}</span>
                    ) : (
                      formatIqd(effectiveDeliveryFeeIqd, language)
                    )}
                  </dd>
                </div>
                {activeWalletAppliedIqd > 0 && (
                  <div className="flex items-center justify-between text-[#15803D]">
                    <dt className="font-semibold">{pc.walletDeductLabel}</dt>
                    <dd className="font-extrabold tabular-nums">
                      -{formatIqd(activeWalletAppliedIqd, language)}
                    </dd>
                  </div>
                )}
                {flexSplit.deferred30Iqd > 0 && (
                  <div className="flex items-center justify-between text-slate-600">
                    <dt className="font-semibold">
                      {pc.flexDeferredLine(flexConfig.dueDays)}
                    </dt>
                    <dd className="font-bold tabular-nums">
                      -{formatIqd(flexSplit.deferred30Iqd, language)}
                    </dd>
                  </div>
                )}
                {flexSplit.settledPreviousBalanceIqd > 0 && (
                  <div className="flex items-center justify-between text-amber-800">
                    <dt className="font-semibold">{pc.flexSettledLine}</dt>
                    <dd className="font-extrabold tabular-nums">
                      +{formatIqd(flexSplit.settledPreviousBalanceIqd, language)}
                    </dd>
                  </div>
                )}
                <div className="flex items-center justify-between border-t border-[#E2E6E1] pt-2 font-display text-base font-extrabold text-[#141A15]">
                  <dt>
                    {flexSplit.paymentMethod === 'flex_70_30' ||
                    flexSplit.settledPreviousBalanceIqd > 0
                      ? pc.collectNowLabel
                      : pc.codDriverLabel}
                  </dt>
                  <dd
                    data-testid="cart-cod-total"
                    className="text-[#15803D] tabular-nums"
                  >
                    {formatIqd(finalCollectNowIqd, language)}
                  </dd>
                </div>
              </dl>

              <ConfirmOrderButton
                type="button"
                data-testid="cart-place-order-btn"
                label={t.cart.buyButton}
                submittingLabel={t.cart.placingOrder}
                placedLabel={tc.orderPlaced}
                disabled={!canBuy}
                submitting={isSubmitting}
                placed={Boolean(confirmedOrder)}
                onClick={handleCheckoutClick}
                className="mt-3.5"
              />
            </div>
          </>
        )}
      </div>
    </div>
  );
}

