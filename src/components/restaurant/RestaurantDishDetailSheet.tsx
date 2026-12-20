import { useEffect, useMemo, useRef, useState, type TouchEvent } from 'react';
import { Clock, MapPin, Minus, Plus, Star, Utensils, X } from 'lucide-react';
import type { AddWithOptionsInput } from '../../context/CartContext';
import { formatIqd } from '../../i18n/format';
import type {
  CustomerCardMembership,
  Language,
  Product,
  ProductAddon,
  StoreMasterConfig,
  UserProfile,
} from '../../types/grocery';
import { calculateOrderPricing } from '../../utils/pricingEngine';
import {
  computeDishUnitPriceIqd,
  getDishSizeOptions,
  parsePrepTimeMinutes,
  resolveDishSizePriceDelta,
} from '../../utils/restaurantLogic';
import { RollingCounter } from '../ui/TactileControls';

export interface RestaurantQuickOrderPayload {
  dish: Product;
  quantity: number;
  selectedSize: string;
  selectedAddonIds: string[];
  selectedAddons: ProductAddon[];
  kitchenNote: string;
  unitPriceIqd: number;
  subtotalIqd: number;
  deliveryFeeIqd: number;
  memberDiscountIqd: number;
  cashBankEarnedIqd: number;
  grandTotalIqd: number;
}

interface RestaurantDishDetailSheetProps {
  dish: Product;
  language: Language;
  profile: UserProfile | null;
  storeConfig: StoreMasterConfig;
  activeMembership: CustomerCardMembership | null;
  quickOrderSubmitting: boolean;
  onClose: () => void;
  onAddToBasket: (dish: Product, options: AddWithOptionsInput) => void;
  onQuickOrderNow: (payload: RestaurantQuickOrderPayload) => Promise<boolean>;
  onJumpToCartCheckout: (dish: Product, options: AddWithOptionsInput) => void;
}

const SHEET_COPY = {
  ku: {
    portionTitle: 'قەبارەی ژەم هەڵبژێرە',
    addonsTitle: 'زیادکردنە خۆشەکان',
    noteLabel: 'تێبینی بۆ چێشتخانە (ئارەزوومەندانە)',
    notePlaceholder: 'بۆ نموونە: بێ پیاز، سۆسی زیاتر، تیژ بێت...',
    addToBasket: 'زیادکردن بۆ سەبەتە',
    quickOrder: 'داواکردنی خێرا ئێستا',
    confirmTitle: 'دڵنیاکردنەوەی داواکارییە گەرمەکەت',
    confirmCta: 'دڵنیاکردنەوەی داواکاری گەرم',
    backToCustomize: 'گەڕانەوە بۆ دەستکاری',
    deliverTo: 'دەگەیەنرێت بۆ',
    subtotal: 'کۆی خواردن',
    memberDiscount: 'داشکاندنی ئەندامێتی',
    deliveryFee: 'کرێی گەیاندن',
    freeDelivery: 'خۆڕایی',
    cashBankEarn: 'کاش بانک بەدەستدەهێنیت',
    totalPay: 'کۆی گشتی (کاش لە دەرگا)',
    submitting: 'داواکاری دەنێردرێت...',
    regular: 'ئاسایی',
    large: 'گەورە',
    family: 'خێزانی',
    minUnit: 'خولەک',
  },
  ar: {
    portionTitle: 'اختر حجم الوجبة',
    addonsTitle: 'إضافات لذيذة',
    noteLabel: 'ملاحظة للمطبخ (اختياري)',
    notePlaceholder: 'مثال: بدون بصل، صوص إضافي، حار...',
    addToBasket: 'أضف إلى السلة',
    quickOrder: 'طلب سريع الآن',
    confirmTitle: 'تأكيد طلبك الساخن',
    confirmCta: 'تأكيد الطلب الساخن',
    backToCustomize: 'العودة للتعديل',
    deliverTo: 'التوصيل إلى',
    subtotal: 'إجمالي الطعام',
    memberDiscount: 'خصم العضوية',
    deliveryFee: 'رسوم التوصيل',
    freeDelivery: 'مجاني',
    cashBankEarn: 'كاش بنك مكتسب',
    totalPay: 'المجموع (نقداً عند الاستلام)',
    submitting: 'جاري إرسال الطلب...',
    regular: 'عادي',
    large: 'كبير',
    family: 'عائلي',
    minUnit: 'دقيقة',
  },
  en: {
    portionTitle: 'Choose Portion Size',
    addonsTitle: 'Add-Ons & Extras',
    noteLabel: 'Kitchen Note (optional)',
    notePlaceholder: 'Special note? e.g. no onions, extra spicy...',
    addToBasket: 'Add to Basket',
    quickOrder: 'Quick Order Now',
    confirmTitle: 'Confirm Your Hot Order',
    confirmCta: 'Confirm Hot Order',
    backToCustomize: 'Back to Customize',
    deliverTo: 'Delivering to',
    subtotal: 'Food Subtotal',
    memberDiscount: 'Member Discount',
    deliveryFee: 'Delivery Fee',
    freeDelivery: 'FREE',
    cashBankEarn: 'Cash Bank earned',
    totalPay: 'Total (Cash on Delivery)',
    submitting: 'Sending Order...',
    regular: 'Regular',
    large: 'Large',
    family: 'Family',
    minUnit: 'min',
  },
} as const;

function getDishName(dish: Product, language: Language): string {
  if (language === 'ku') return dish.nameKu || dish.nameEn;
  if (language === 'ar') return dish.nameAr || dish.nameEn;
  return dish.nameEn;
}

function getDishDescription(dish: Product, language: Language): string {
  if (language === 'ku') return dish.descriptionKu || dish.descriptionEn || '';
  if (language === 'ar') return dish.descriptionAr || dish.descriptionEn || '';
  return dish.descriptionEn || '';
}

function getAddonName(addon: ProductAddon, language: Language): string {
  if (language === 'ku') return addon.nameKu || addon.nameEn;
  if (language === 'ar') return addon.nameAr || addon.nameEn;
  return addon.nameEn;
}

function localizeSize(size: string, language: Language): string {
  const c = SHEET_COPY[language];
  const lower = size.trim().toLowerCase();
  if (lower === 'regular') return c.regular;
  if (lower === 'large') return c.large;
  if (lower === 'family') return c.family;
  return size;
}

export function RestaurantDishDetailSheet({
  dish,
  language,
  profile,
  storeConfig,
  activeMembership,
  quickOrderSubmitting,
  onClose,
  onAddToBasket,
  onQuickOrderNow,
  onJumpToCartCheckout,
}: RestaurantDishDetailSheetProps) {
  const copy = SHEET_COPY[language];
  const sizeOptions = useMemo(() => getDishSizeOptions(dish), [dish]);
  const [selectedSize, setSelectedSize] = useState<string>(sizeOptions[0] || 'Regular');
  const [selectedAddonIds, setSelectedAddonIds] = useState<string[]>([]);
  const [kitchenNote, setKitchenNote] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [quickConfirmStep, setQuickConfirmStep] = useState(false);
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const touchStartYRef = useRef<number | null>(null);

  // Close cleanly on Escape key
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const dishName = getDishName(dish, language);
  const description = getDishDescription(dish, language);
  const addons = dish.addons ?? [];
  const prepMins = parsePrepTimeMinutes(dish);
  const ratingVal = (dish.rating ?? 4.8).toFixed(1);

  const unitPriceIqd = useMemo(
    () => computeDishUnitPriceIqd(dish, selectedSize, selectedAddonIds),
    [dish, selectedAddonIds, selectedSize]
  );

  const subtotalIqd = unitPriceIqd * quantity;

  const livePricing = useMemo(
    () =>
      calculateOrderPricing({
        itemsSubtotal: subtotalIqd,
        customerMembership: activeMembership,
        storeConfig,
      }),
    [activeMembership, storeConfig, subtotalIqd]
  );

  const hasSavedDeliveryProfile = Boolean(
    profile &&
      profile.fullName?.trim().length >= 2 &&
      profile.phoneNormalized?.trim().length >= 10 &&
      (profile.addressText?.trim().length >= 3 || profile.gps)
  );

  const toggleAddon = (addonId: string) => {
    setSelectedAddonIds((prev) =>
      prev.includes(addonId)
        ? prev.filter((id) => id !== addonId)
        : [...prev, addonId]
    );
  };

  const buildOptionInput = (): AddWithOptionsInput => {
    const selectedAddons = addons.filter((a) => selectedAddonIds.includes(a.id));
    const parts = [
      localizeSize(selectedSize, language),
      ...selectedAddons.map((a) => getAddonName(a, language)),
    ].filter(Boolean);
    return {
      selectedSize,
      selectedAddonIds,
      selectedOptionLabel: parts.join(' + '),
      kitchenNote: kitchenNote.trim() || undefined,
      quantityDelta: quantity,
    };
  };

  const handleAddBasketClick = () => {
    onAddToBasket(dish, buildOptionInput());
    onClose();
  };

  const handleQuickOrderTrigger = () => {
    if (!hasSavedDeliveryProfile) {
      onJumpToCartCheckout(dish, buildOptionInput());
      onClose();
      return;
    }
    setQuickConfirmStep(true);
  };

  const handleConfirmHotOrder = async () => {
    const selectedAddons = addons.filter((a) => selectedAddonIds.includes(a.id));
    const ok = await onQuickOrderNow({
      dish,
      quantity,
      selectedSize,
      selectedAddonIds,
      selectedAddons,
      kitchenNote: kitchenNote.trim(),
      unitPriceIqd,
      subtotalIqd,
      deliveryFeeIqd: livePricing.deliveryFeeIqd,
      memberDiscountIqd: livePricing.memberDiscountIqd,
      cashBankEarnedIqd: livePricing.cashBankEarnedIqd,
      grandTotalIqd: livePricing.finalTotalIqd,
    });
    if (ok) {
      onClose();
    }
  };

  // Touch swipe-down-to-close on header handle
  const handleTouchStart = (e: TouchEvent<HTMLDivElement>) => {
    touchStartYRef.current = e.touches[0]?.clientY ?? null;
  };
  const handleTouchMove = (e: TouchEvent<HTMLDivElement>) => {
    if (touchStartYRef.current === null) return;
    const dy = (e.touches[0]?.clientY ?? 0) - touchStartYRef.current;
    if (dy > 0) {
      setDragOffsetY(Math.min(220, dy));
    }
  };
  const handleTouchEnd = () => {
    if (dragOffsetY > 95) {
      onClose();
    } else {
      setDragOffsetY(0);
    }
    touchStartYRef.current = null;
  };

  return (
    <div
      data-testid="restaurant-dish-sheet-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="restaurant-sheet-dish-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        data-testid="restaurant-dish-sheet"
        onClick={(e) => e.stopPropagation()}
        style={{
          transform: dragOffsetY > 0 ? `translate3d(0, ${dragOffsetY}px, 0)` : undefined,
        }}
        className="relative flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-[30px] border-t border-white/15 bg-[#121816] text-[#F8FAFC] shadow-2xl shadow-black/80 transition-transform duration-200 ease-out"
      >
        {/* Drag Handle Zone + Top-End Circular Close Button (elevated z-30 above scroll body) */}
        <div
          className="relative z-30 flex min-h-[48px] shrink-0 items-center justify-center border-b border-white/[0.06] bg-[#121816] px-4 py-2"
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
        >
          <div className="h-1.5 w-11 rounded-full bg-white/30" />
          <button
            type="button"
            data-testid="restaurant-dish-sheet-close"
            onClick={onClose}
            aria-label="Close dish details"
            className="absolute end-3 top-1/2 z-40 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-[#1D2824] text-slate-100 shadow-md transition-colors hover:bg-white/20 hover:text-white active:scale-90"
          >
            <X className="h-4.5 w-4.5" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Middle Body */}
        <div className="flex-1 overflow-y-auto px-4 pb-5">
          {quickConfirmStep ? (
            /* ULTRA-EASY 1-SCREEN QUICK ORDER SUMMARY */
            <div data-testid="restaurant-quick-order-summary" className="space-y-4 pt-2">
              <div className="flex items-center justify-between gap-2">
                <h2
                  id="restaurant-sheet-dish-title"
                  className="font-display text-lg font-black text-white"
                >
                  {copy.confirmTitle}
                </h2>
                <button
                  type="button"
                  onClick={() => setQuickConfirmStep(false)}
                  className="min-h-[38px] rounded-full border border-white/10 bg-white/[0.05] px-3 text-xs font-bold text-slate-300 hover:bg-white/10"
                >
                  {copy.backToCustomize}
                </button>
              </div>

              {/* Dish Summary Row */}
              <div className="flex items-center gap-3 rounded-2xl border border-white/[0.08] bg-[#18211E] p-3">
                <img
                  src={dish.imageUrl}
                  alt={dishName}
                  referrerPolicy="no-referrer"
                  className="h-16 w-16 shrink-0 rounded-xl object-cover"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-extrabold text-white">
                    {quantity} × {dishName}
                  </p>
                  <p className="mt-0.5 text-xs font-medium text-slate-400">
                    {localizeSize(selectedSize, language)}
                    {selectedAddonIds.length > 0
                      ? ` · +${selectedAddonIds.length}`
                      : ''}
                  </p>
                  {kitchenNote.trim() ? (
                    <p className="mt-0.5 truncate text-[11px] text-[#34D399]">
                      {kitchenNote.trim()}
                    </p>
                  ) : null}
                </div>
                <span className="shrink-0 text-sm font-black text-[#34D399] tabular-nums">
                  {formatIqd(subtotalIqd, language)}
                </span>
              </div>

              {/* Pinned Erbil Delivery Address */}
              <div className="rounded-2xl border border-emerald-500/25 bg-[#15221D] p-3.5">
                <div className="flex items-start gap-2.5">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#059669]/25 text-[#34D399]">
                    <MapPin className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-bold text-[#34D399]">
                      {copy.deliverTo}
                    </p>
                    <p className="mt-0.5 text-sm font-extrabold text-white">
                      {profile?.fullName} · {profile?.phoneDisplay}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-300">
                      {profile?.addressText ||
                        (profile?.gps
                          ? `Erbil GPS (${profile.gps.lat.toFixed(4)}, ${profile.gps.lng.toFixed(4)})`
                          : 'Erbil')}
                    </p>
                  </div>
                </div>
              </div>

              {/* Live pricingEngine.ts Breakdown */}
              <div className="space-y-2 rounded-2xl border border-white/[0.08] bg-[#141A18] p-3.5 text-xs">
                <div className="flex items-center justify-between text-slate-300">
                  <span>{copy.subtotal}</span>
                  <span className="font-bold tabular-nums">
                    {formatIqd(subtotalIqd, language)}
                  </span>
                </div>
                {livePricing.memberDiscountIqd > 0 && (
                  <div className="flex items-center justify-between text-[#34D399]">
                    <span>{copy.memberDiscount}</span>
                    <span className="font-bold tabular-nums">
                      -{formatIqd(livePricing.memberDiscountIqd, language)}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between text-slate-300">
                  <span>{copy.deliveryFee}</span>
                  <span className="font-bold tabular-nums">
                    {livePricing.deliveryFeeIqd === 0
                      ? copy.freeDelivery
                      : formatIqd(livePricing.deliveryFeeIqd, language)}
                  </span>
                </div>
                {livePricing.cashBankEarnedIqd > 0 && (
                  <div className="flex items-center justify-between text-emerald-300/90">
                    <span>{copy.cashBankEarn}</span>
                    <span className="font-bold tabular-nums">
                      +{formatIqd(livePricing.cashBankEarnedIqd, language)}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between border-t border-white/10 pt-2 text-sm font-black text-white">
                  <span>{copy.totalPay}</span>
                  <span className="text-[#34D399] tabular-nums">
                    {formatIqd(livePricing.finalTotalIqd, language)}
                  </span>
                </div>
              </div>
            </div>
          ) : (
            /* FULL DISH DETAILS + PORTION + ADD-ONS + KITCHEN NOTE */
            <div className="space-y-4">
              {/* 1. Large Appetizing Hero Photo */}
              <div className="relative aspect-[16/10] w-full overflow-hidden rounded-[20px] bg-[#1A221F]">
                <img
                  src={dish.imageUrl}
                  alt={dishName}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/80 via-black/35 to-transparent"
                />
                {/* Clean overlay metadata bar (Restaurant · Prep Time · Rating) */}
                <div className="absolute inset-x-3 bottom-3 flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-white">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-black/60 px-3 py-1 backdrop-blur-md ring-1 ring-white/15">
                    <Utensils className="h-3.5 w-3.5 text-[#34D399]" aria-hidden="true" />
                    <span>{dish.restaurantName || 'Suppermart Kitchen'}</span>
                  </span>
                  <div className="flex items-center gap-2 rounded-full bg-black/60 px-3 py-1 backdrop-blur-md ring-1 ring-white/15 tabular-nums">
                    <span className="inline-flex items-center gap-1 text-slate-200">
                      <Clock className="h-3.5 w-3.5 text-[#34D399]" aria-hidden="true" />
                      {dish.prepTime || `${prepMins} ${copy.minUnit}`}
                    </span>
                    <span aria-hidden="true" className="text-white/30">·</span>
                    <span className="inline-flex items-center gap-1 text-amber-300">
                      <Star className="h-3.5 w-3.5 fill-amber-300" aria-hidden="true" />
                      {ratingVal}
                    </span>
                  </div>
                </div>
              </div>

              {/* 2. Dish Title, Live Price & Full Description */}
              <div>
                <div className="flex items-start justify-between gap-3">
                  <h2
                    id="restaurant-sheet-dish-title"
                    className="font-display text-xl font-black leading-tight text-white"
                  >
                    {dishName}
                  </h2>
                  <span
                    data-testid="restaurant-sheet-live-price"
                    className="shrink-0 text-lg font-black text-[#34D399] tabular-nums"
                  >
                    {formatIqd(unitPriceIqd, language)}
                  </span>
                </div>
                {description && (
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-300">
                    {description}
                  </p>
                )}
              </div>

              {/* 3. 1-Tap Native Segmented Portion/Size Selector (NO dropdowns) */}
              <div>
                <p className="mb-2 text-xs font-bold text-slate-300">
                  {copy.portionTitle}
                </p>
                <div
                  role="radiogroup"
                  aria-label={copy.portionTitle}
                  className="grid grid-cols-3 gap-1 rounded-2xl bg-[#0B0F0E] p-1 ring-1 ring-white/[0.06]"
                >
                  {sizeOptions.map((size) => {
                    const isSelected = selectedSize === size;
                    const delta = resolveDishSizePriceDelta(dish, size);
                    return (
                      <button
                        key={size}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        data-testid={`restaurant-size-btn-${size.toLowerCase()}`}
                        onClick={() => setSelectedSize(size)}
                        className={`flex min-h-[44px] flex-col items-center justify-center rounded-xl px-2 py-2 text-xs transition-all duration-150 ${
                          isSelected
                            ? 'bg-white font-extrabold text-slate-950 shadow-sm'
                            : 'font-semibold text-slate-300 hover:bg-white/[0.06] hover:text-white'
                        }`}
                      >
                        <span>{localizeSize(size, language)}</span>
                        {delta > 0 && (
                          <span
                            className={`text-[10px] tabular-nums ${
                              isSelected ? 'text-emerald-700' : 'text-emerald-400/90'
                            }`}
                          >
                            +{formatIqd(delta, language)}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 4. 2-Column Thumb-Zone Add-On Pills */}
              {addons.length > 0 && (
                <div>
                  <p className="mb-2 text-xs font-bold text-slate-300">
                    {copy.addonsTitle}
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {addons.map((addon) => {
                      const active = selectedAddonIds.includes(addon.id);
                      const addonTitle = getAddonName(addon, language);
                      return (
                        <button
                          key={addon.id}
                          type="button"
                          aria-pressed={active}
                          data-testid={`restaurant-addon-pill-${addon.id}`}
                          onClick={() => toggleAddon(addon.id)}
                          className={`flex min-h-[48px] items-center justify-between gap-2 rounded-2xl border px-3 py-2.5 text-start transition-all duration-150 active:scale-[0.98] ${
                            active
                              ? 'border-[#10B981] bg-[#059669]/20 text-white'
                              : 'border-white/[0.09] bg-[#161E1B] text-slate-300 hover:border-white/20'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-bold leading-tight">
                              {addonTitle}
                            </p>
                            <p className="mt-0.5 text-[11px] font-bold text-[#34D399] tabular-nums">
                              +{formatIqd(addon.price, language)}
                            </p>
                          </div>
                          <span
                            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors ${
                              active
                                ? 'border-[#10B981] bg-[#059669] text-white'
                                : 'border-white/20 bg-transparent'
                            }`}
                          >
                            {active && (
                              <svg
                                viewBox="0 0 16 16"
                                className="h-3.5 w-3.5"
                                fill="none"
                                aria-hidden="true"
                              >
                                <path
                                  d="M3.5 8.5L6.5 11.5L12.5 5"
                                  stroke="currentColor"
                                  strokeWidth="2.2"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                />
                              </svg>
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 5. Compact Single-Line Kitchen Note Input */}
              <div>
                <label
                  htmlFor="restaurant-kitchen-note-input"
                  className="mb-1.5 block text-xs font-bold text-slate-300"
                >
                  {copy.noteLabel}
                </label>
                <input
                  id="restaurant-kitchen-note-input"
                  data-testid="restaurant-kitchen-note-input"
                  type="text"
                  maxLength={180}
                  value={kitchenNote}
                  onChange={(e) => setKitchenNote(e.target.value)}
                  placeholder={copy.notePlaceholder}
                  className="min-h-[44px] w-full rounded-2xl border border-white/[0.09] bg-[#0B0F0E] px-3.5 text-sm text-white placeholder:text-slate-500 focus:border-[#10B981] focus:outline-none"
                />
              </div>
            </div>
          )}
        </div>

        {/* Sticky Thumb-Zone Easy Order Bar */}
        <div className="shrink-0 space-y-2 border-t border-white/10 bg-[#0E1311]/95 p-3.5 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur-xl">
          {quickConfirmStep ? (
            <button
              type="button"
              data-testid="restaurant-confirm-hot-order-btn"
              disabled={quickOrderSubmitting}
              onClick={() => void handleConfirmHotOrder()}
              className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#059669] px-4 text-sm font-black text-white shadow-lg shadow-[#059669]/35 transition-all hover:bg-[#10B981] active:scale-[0.98] disabled:opacity-60 tabular-nums"
            >
              <span>
                {quickOrderSubmitting
                  ? copy.submitting
                  : `${copy.confirmCta} · ${formatIqd(livePricing.finalTotalIqd, language)}`}
              </span>
            </button>
          ) : (
            <>
              {/* Row 1: Quantity Stepper + Live Add to Basket */}
              <div className="flex items-center gap-2.5">
                <div className="flex h-12 shrink-0 items-center gap-1 rounded-2xl border border-white/10 bg-[#17201D] px-1">
                  <button
                    type="button"
                    data-testid="restaurant-sheet-qty-minus"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    aria-label="Decrease quantity"
                    className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-200 transition-colors hover:bg-white/10 active:scale-90"
                  >
                    <Minus className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <span
                    data-testid="restaurant-sheet-qty-val"
                    className="min-w-[24px] text-center text-sm font-black text-white tabular-nums"
                  >
                    <RollingCounter value={quantity} />
                  </span>
                  <button
                    type="button"
                    data-testid="restaurant-sheet-qty-plus"
                    onClick={() => setQuantity((q) => Math.min(20, q + 1))}
                    aria-label="Increase quantity"
                    className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-200 transition-colors hover:bg-white/10 active:scale-90"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                <button
                  type="button"
                  data-testid="restaurant-sheet-add-basket-btn"
                  onClick={handleAddBasketClick}
                  className="flex min-h-[48px] min-w-0 flex-1 items-center justify-between gap-2 rounded-2xl bg-[#059669] px-3.5 text-[13px] font-black text-white shadow-lg shadow-[#059669]/30 transition-all hover:bg-[#10B981] active:scale-[0.98] tabular-nums"
                >
                  <span className="truncate">{copy.addToBasket}</span>
                  <span className="shrink-0 whitespace-nowrap rounded-lg bg-black/20 px-2 py-0.5 text-xs font-extrabold">
                    {formatIqd(subtotalIqd, language)}
                  </span>
                </button>
              </div>

              {/* Row 2: Ultra-Easy 1-Tap Quick Order Now */}
              <button
                type="button"
                data-testid="restaurant-sheet-quick-order-btn"
                onClick={handleQuickOrderTrigger}
                className="flex min-h-[44px] w-full items-center justify-center rounded-2xl border border-[#10B981]/40 bg-[#1B2A24] px-4 text-xs font-extrabold text-[#34D399] transition-colors hover:bg-[#059669]/25 hover:text-white active:scale-[0.99]"
              >
                {copy.quickOrder}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
