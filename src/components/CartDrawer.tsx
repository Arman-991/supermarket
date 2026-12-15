import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BellRing,
  CheckCircle2,
  Clock,
  Loader2,
  MapPin,
  MessageCircle,
  Minus,
  Plus,
  ShoppingBag,
  Sparkles,
  Trash2,
  Truck,
  Wallet,
  X,
} from 'lucide-react';

import { useCartContext } from '../context/CartContext';
import type { BrowserAlertStatus } from '../hooks/useBrowserOrderAlerts';
import type { OrderSubmitErrorCode } from '../hooks/useOrders';
import { formatIqd, getNameByLang } from '../i18n/format';
import type { TranslationDictionary } from '../i18n/translations';
import type {
  Category,
  DeliverySlotOption,
  Language,
  OrderRecord,
  ResolvedCartLine,
  RewardRulesConfig,
  StoreSettings,
  UserProfile,
} from '../types/grocery';
import {
  DEFAULT_REWARD_RULES,
  calculateCartCashBankBreakdown,
  calculateCartTierProgress,
} from '../utils/rewardEngine';
import { buildWhatsAppReceiptPayload } from '../utils/whatsappReceipt';
import { OrderStatusBanner, type ActiveOrderAlert } from './OrderStatusBanner';
import { ProductMediaImage } from './ProductMediaImage';

export interface CheckoutSubmissionOptions {
  deliverySlot: DeliverySlotOption;
  landmarkNote: string;
  whatsappOptIn: boolean;
  useWalletBalance: boolean;
  walletUsedIqd: number;
  cashbackEarnedIqd: number;
  effectiveDeliveryFeeIqd: number;
  grossMarginIqd: number;
}

interface CartDrawerProps {
  isOpen: boolean;
  t: TranslationDictionary;
  language: Language;
  categories?: Category[];
  settings: StoreSettings;
  rewardRules?: RewardRulesConfig;
  profile: UserProfile | null;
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
  browserAlertStatus?: BrowserAlertStatus;
  onToggleBrowserAlerts?: () => Promise<void>;
}

const DELIVERY_SLOTS: Array<{
  id: DeliverySlotOption;
  ku: string;
  ar: string;
  en: string;
}> = [
  { id: 'express-45m', ku: 'خێرا (~٤٥ خولەک)', ar: 'سريع (~45 دقيقة)', en: 'Express (~45 min)' },
  { id: 'slot-10-11', ku: '١٠:٠٠ – ١١:٠٠', ar: '10:00 – 11:00', en: '10:00 – 11:00' },
  { id: 'slot-12-13', ku: '١٢:٠٠ – ١٣:٠٠', ar: '12:00 – 13:00', en: '12:00 – 13:00' },
  { id: 'slot-16-17', ku: '١٦:٠٠ – ١٧:٠٠', ar: '16:00 – 17:00', en: '16:00 – 17:00' },
  { id: 'slot-19-20', ku: '١٩:٠٠ – ٢٠:٠٠', ar: '19:00 – 20:00', en: '19:00 – 20:00' },
  { id: 'slot-21-22', ku: '٢١:٠٠ – ٢٢:٠٠', ar: '21:00 – 22:00', en: '21:00 – 22:00' },
];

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
    walletDeductLabel: 'داشکاندنی بانکی کاش',
    slotTitle: 'کاتی گەیاندن هەڵبژێرە',
    landmarkLabel: 'نیشانەی نزیک (بۆ شۆفێر)',
    landmarkPlaceholder: 'بۆ نموونە: نزیک مزگەوت، دەرگای سوور…',
    waOptIn: 'پسوڵەی داواکاری و دۆخی گەیاندن لە واتساپ بنێرە',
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
    walletDeductLabel: 'خصم كاش بنك',
    slotTitle: 'اختر وقت التوصيل',
    landmarkLabel: 'أقرب نقطة دالة (للسائق)',
    landmarkPlaceholder: 'مثال: قرب المسجد، الباب الأحمر…',
    waOptIn: 'إرسال إيصال الطلب وتحديثات التوصيل عبر واتساب',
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
    walletDeductLabel: 'Cash Bank Applied',
    slotTitle: 'Choose Delivery Slot',
    landmarkLabel: 'Nearest Landmark (for driver)',
    landmarkPlaceholder: 'e.g. near mosque, red gate…',
    waOptIn: 'Send transactional WhatsApp order receipt & updates',
  },
} as const;

export function CartDrawer({
  isOpen,
  t,
  language,
  categories,
  settings,
  rewardRules = DEFAULT_REWARD_RULES,
  profile,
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
  browserAlertStatus,
  onToggleBrowserAlerts,
}: CartDrawerProps) {
  const {
    cartItems,
    lines,
    summary,
    cartCount: itemCount,
    getLiveLines,
    increment: onIncrement,
    decrement: onDecrement,
    remove: onRemove,
    clearCart: onClearCart,
  } = useCartContext();

  const [useWalletBalance, setUseWalletBalance] = useState(false);
  const [deliverySlot, setDeliverySlot] = useState<DeliverySlotOption>('express-45m');
  const [landmarkNote, setLandmarkNote] = useState('');
  const [whatsappOptIn, setWhatsappOptIn] = useState(true);

  useEffect(() => {
    if (profile && typeof profile.whatsappOptIn === 'boolean') {
      setWhatsappOptIn(profile.whatsappOptIn);
    }
  }, [profile]);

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

  const walletBalance = Math.max(0, Math.round(profile?.walletBalance ?? 0));

  const cashBankBreakdown = useMemo(
    () =>
      calculateCartCashBankBreakdown({
        lines,
        subtotalIqd: summary.subtotal,
        deliveryFeeIqd: tierProgress.effectiveDeliveryFeeIqd,
        availableWalletIqd: walletBalance,
        useWallet: useWalletBalance,
        rules: effectiveRules,
      }),
    [
      effectiveRules,
      lines,
      summary.subtotal,
      tierProgress.effectiveDeliveryFeeIqd,
      useWalletBalance,
      walletBalance,
    ]
  );

  if (!isOpen) return null;

  const pc = CART_PRO_COPY[language] ?? CART_PRO_COPY.ku;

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

  const isCartEmpty = cartItems.length === 0 && !isSubmitting;
  const canBuy =
    cartItems.length > 0 &&
    settings.isStoreOpen &&
    summary.meetsMinimumOrder &&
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
    void onPlaceOrder(
      {
        deliverySlot,
        landmarkNote: landmarkNote.trim(),
        whatsappOptIn,
        useWalletBalance,
        walletUsedIqd: cashBankBreakdown.walletAppliedIqd,
        cashbackEarnedIqd: cashBankBreakdown.totalCashbackEarnedIqd,
        effectiveDeliveryFeeIqd: tierProgress.effectiveDeliveryFeeIqd,
        grossMarginIqd: cashBankBreakdown.estimatedGrossMarginIqd,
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
              <div className="flex items-center gap-2.5 text-[#15663C]">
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
                  <dt className="text-[#4B6354]">{pc.codDriverLabel}</dt>
                  <dd className="font-display font-bold text-[#15663C] tabular-nums">
                    {formatIqd(
                      confirmedOrder.codTotal ?? confirmedOrder.grandTotal,
                      language
                    )}
                  </dd>
                </div>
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

            {browserAlertStatus === 'off' && onToggleBrowserAlerts && (
              <button
                type="button"
                data-testid="confirmation-enable-notifications-btn"
                onClick={() => void onToggleBrowserAlerts()}
                className="mt-4 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 text-sm font-bold text-emerald-800 transition-colors hover:bg-emerald-100 active:scale-[0.98]"
              >
                <BellRing className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{t.retention.enableAlertsLabel}</span>
              </button>
            )}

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
              className="mt-6 min-h-[48px] rounded-xl bg-[#15663C] px-6 text-sm font-semibold text-white hover:bg-[#105230]"
            >
              {t.cart.browseCta}
            </button>
          </div>
        ) : (
          <>
            <div className="flex-1 overflow-y-auto p-4 sm:p-5">
              {/* 3-Tier Goal-Gradient Progress Bar (10k Min -> 20k Free Delivery -> 35k +1,500 Cash Bank) */}
              <div
                data-testid="cart-tier-progress"
                className="mb-4 rounded-2xl border border-emerald-200/80 bg-gradient-to-br from-emerald-50/90 to-white p-3.5 shadow-2xs"
              >
                <div className="flex items-center gap-2 text-xs font-extrabold text-emerald-900">
                  <Truck className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                  <span>{tierBannerText}</span>
                </div>

                <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-emerald-100">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 transition-all duration-300"
                    style={{ width: `${Math.max(4, tierProgress.progressPercent)}%` }}
                  />
                </div>

                <div className="mt-2 grid grid-cols-3 gap-1 text-[10px] font-bold">
                  <span
                    className={
                      tierProgress.reachedMinOrder ? 'text-emerald-700' : 'text-slate-400'
                    }
                  >
                    ✓ 10k {pc.tierMin}
                  </span>
                  <span
                    className={`text-center ${
                      tierProgress.reachedFreeDelivery ? 'text-emerald-700' : 'text-slate-400'
                    }`}
                  >
                    20k {pc.tierFreeDel}
                  </span>
                  <span
                    className={`text-end ${
                      tierProgress.reachedBonusTier ? 'text-amber-700' : 'text-slate-400'
                    }`}
                  >
                    35k {pc.tierBonus}
                  </span>
                </div>
              </div>

              {/* Cash Bank Earned Preview */}
              {cashBankBreakdown.totalCashbackEarnedIqd > 0 && (
                <div
                  data-testid="cart-cashbank-earn-banner"
                  className="mb-3 flex items-center gap-2 rounded-xl border border-amber-200/80 bg-amber-50/80 px-3 py-2 text-xs font-bold text-amber-900"
                >
                  <Sparkles className="h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
                  <span>
                    {pc.cashBankEarnNote(
                      formatIqd(cashBankBreakdown.totalCashbackEarnedIqd, language)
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

              {/* Cart Items List */}
              <ul className="divide-y divide-[#ECEFEA]">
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
                    <li key={product.id} className="flex gap-3 py-3">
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
                            <p className="text-xs text-[#616B63]">
                              <bdi dir="ltr">{product.size}</bdi> ·{' '}
                              <bdi className="tabular-nums">
                                {formatIqd(unitPriceWithAddons, language)}
                              </bdi>
                            </p>
                            {optionSummary && (
                              <p
                                data-testid={`cart-line-option-${product.id}`}
                                className="mt-0.5 text-[11px] font-semibold text-emerald-700"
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
                            onClick={() => onRemove(product.id)}
                            aria-label={`${t.cart.remove} ${name}`}
                            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#7A847C] hover:bg-[#F3F5F2] hover:text-[#B42318]"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>

                        <div className="mt-1.5 flex items-center justify-between gap-2">
                          <div className="inline-flex min-h-[40px] items-center rounded-xl border border-[#DCE1DB] bg-[#FAFBF9]">
                            <button
                              type="button"
                              onClick={() => onDecrement(product)}
                              aria-label={`${t.product.decreaseQty} ${name}`}
                              className="flex h-10 w-10 items-center justify-center rounded-xl text-[#141A15] hover:bg-[#ECEFEA] active:scale-95"
                            >
                              <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <span className="min-w-[26px] text-center text-sm font-bold text-[#141A15] tabular-nums">
                              {quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => onIncrement(product)}
                              aria-label={`${t.product.increaseQty} ${name}`}
                              className="flex h-10 w-10 items-center justify-center rounded-xl text-[#141A15] hover:bg-[#ECEFEA] active:scale-95"
                            >
                              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>

                          <span className="font-display text-sm font-bold text-[#141A15] tabular-nums">
                            {formatIqd(lineTotal, language)}
                          </span>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>

              {/* Cash Bank Balance Redemption Toggle (up to 20% when subtotal >= 10,000 IQD) */}
              {walletBalance > 0 && cashBankBreakdown.maxWalletRedeemableIqd > 0 && (
                <label
                  data-testid="cart-wallet-toggle-row"
                  className="mt-4 flex cursor-pointer items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3.5"
                >
                  <div className="flex items-start gap-2.5">
                    <Wallet className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
                    <div>
                      <p className="text-xs font-extrabold text-emerald-950">{pc.useWalletTitle}</p>
                      <p className="text-[11px] font-medium text-emerald-800/90 tabular-nums">
                        {pc.useWalletAvailable(
                          formatIqd(walletBalance, language),
                          formatIqd(cashBankBreakdown.maxWalletRedeemableIqd, language)
                        )}
                      </p>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    data-testid="cart-use-wallet-checkbox"
                    checked={useWalletBalance}
                    onChange={(e) => setUseWalletBalance(e.target.checked)}
                    className="h-5 w-5 rounded border-emerald-400 text-emerald-600 focus:ring-emerald-500"
                  />
                </label>
              )}

              {/* Delivery Slot Selector */}
              <div className="mt-4 space-y-2">
                <p className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                  <Clock className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                  <span>{pc.slotTitle}</span>
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  {DELIVERY_SLOTS.map((slot) => {
                    const active = deliverySlot === slot.id;
                    const label =
                      language === 'ku' ? slot.ku : language === 'ar' ? slot.ar : slot.en;
                    return (
                      <button
                        key={slot.id}
                        type="button"
                        data-testid={`cart-slot-${slot.id}`}
                        onClick={() => setDeliverySlot(slot.id)}
                        className={`rounded-xl border px-2.5 py-2 text-xs font-bold transition-colors ${
                          active
                            ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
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
                    className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
                  />
                </div>

                <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-xs font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    data-testid="cart-whatsapp-optin"
                    checked={whatsappOptIn}
                    onChange={(e) => setWhatsappOptIn(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                  />
                  <span>{pc.waOptIn}</span>
                </label>
              </div>

              {/* Saved Customer Delivery Preview */}
              {profile && (
                <div className="mt-4 rounded-xl border border-[#E5E7E4] bg-[#FAFBF9] p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#566058]">
                      <MapPin className="h-3.5 w-3.5 text-[#15663C]" aria-hidden="true" />
                      {t.cart.deliverToLabel}
                    </span>
                    <button
                      type="button"
                      onClick={onEditProfile}
                      className="min-h-[36px] rounded-lg px-2.5 text-xs font-semibold text-[#15663C] hover:bg-[#EFF6F2]"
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
                <div className="flex items-center justify-between text-[#4E5750]">
                  <dt>{t.cart.deliveryFee}</dt>
                  <dd className="font-semibold text-[#141A15] tabular-nums">
                    {tierProgress.effectiveDeliveryFeeIqd === 0
                      ? t.cart.free
                      : formatIqd(tierProgress.effectiveDeliveryFeeIqd, language)}
                  </dd>
                </div>
                {cashBankBreakdown.walletAppliedIqd > 0 && (
                  <div className="flex items-center justify-between text-emerald-700">
                    <dt className="font-semibold">{pc.walletDeductLabel}</dt>
                    <dd className="font-extrabold tabular-nums">
                      -{formatIqd(cashBankBreakdown.walletAppliedIqd, language)}
                    </dd>
                  </div>
                )}
                <div className="flex items-center justify-between border-t border-[#E2E6E1] pt-2 font-display text-base font-extrabold text-[#141A15]">
                  <dt>{pc.codDriverLabel}</dt>
                  <dd
                    data-testid="cart-cod-total"
                    className="text-emerald-700 tabular-nums"
                  >
                    {formatIqd(cashBankBreakdown.codToPayDriverIqd, language)}
                  </dd>
                </div>
              </dl>

              <button
                type="button"
                data-testid="cart-place-order-btn"
                disabled={!canBuy}
                aria-busy={isSubmitting}
                onClick={handleCheckoutClick}
                className="mt-3.5 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-5 text-sm font-extrabold text-white shadow-sm transition-all hover:bg-emerald-700 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"
              >
                {isSubmitting && (
                  <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
                )}
                <span>{isSubmitting ? t.cart.placingOrder : t.cart.buyButton}</span>
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
