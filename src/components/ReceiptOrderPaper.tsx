import type { ReactNode } from 'react';
import { Crown, MapPin, Minus, Plus, Trash2, Wallet } from 'lucide-react';
import { formatIqd, getNameByLang } from '../i18n/format';
import type {
  Language,
  OrderRecord,
  Product,
  ResolvedCartLine,
} from '../types/grocery';
import { isDaily250DealProduct } from '../utils/viralGrowthEngine';
import {
  formatReceiptTimestamp,
  mapConfirmedOrderItems,
} from '../utils/receiptPaperHelpers';
import { RollingCounter, SwipeActionRow } from './ui/TactileControls';

/**
 * Lightweight inline SVG serrated thermal paper zig-zag edge strip (top or bottom).
 * Zero external image requests — crisp hairline contrast over the #F4F1EA warm-linen canvas.
 */
export function ReceiptZigZagEdge({
  position,
}: {
  position: 'top' | 'bottom';
}) {
  const isTop = position === 'top';
  // 24 uniform triangular teeth spanning viewBox width 360 (15px per tooth, 10px height)
  const toothPoints = Array.from({ length: 24 }, (_, i) => {
    const x0 = i * 15;
    const xm = x0 + 7.5;
    const x1 = x0 + 15;
    return isTop
      ? `${x0},10 ${xm},1 ${x1},10`
      : `${x0},0 ${xm},9 ${x1},0`;
  }).join(' ');

  const polygonPoints = isTop
    ? `0,10 ${toothPoints} 360,10`
    : `0,0 ${toothPoints} 360,0`;

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 360 10"
      preserveAspectRatio="none"
      className="block h-2.5 w-full select-none"
    >
      <polygon points={polygonPoints} fill="#FFFFFF" />
      <polyline
        points={toothPoints}
        fill="none"
        stroke="#DDD7CB"
        strokeWidth="0.9"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

/**
 * Tilted forest-green circular inline SVG rubber stamp ("SUPPERMART • APPROVED").
 * Settles onto the thermal paper with a crisp 240ms ink-press animation
 * (automatically reduced when prefers-reduced-motion is enabled).
 */
export function ApprovedReceiptStamp({ language }: { language: Language }) {
  const subLabel =
    language === 'ku'
      ? 'پەسەندکرا'
      : language === 'ar'
        ? 'تم الاعتماد'
        : 'APPROVED';

  return (
    <div
      data-testid="receipt-approved-stamp"
      aria-label="SUPPERMART APPROVED"
      className="animate-receipt-stamp pointer-events-none select-none"
    >
      <svg
        viewBox="0 0 132 132"
        width="108"
        height="108"
        className="h-[104px] w-[104px] text-[#2E6F40] drop-shadow-[0_2px_4px_rgba(46,111,64,0.16)]"
        role="img"
        aria-label="Suppermart Approved Stamp"
      >
        {/* Outer double rubber ring */}
        <circle
          cx="66"
          cy="66"
          r="60"
          fill="rgba(46,111,64,0.06)"
          stroke="currentColor"
          strokeWidth="3.2"
          strokeDasharray="6 2.5"
        />
        <circle
          cx="66"
          cy="66"
          r="52"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
        />
        {/* Inner banner bars */}
        <line
          x1="20"
          y1="49"
          x2="112"
          y2="49"
          stroke="currentColor"
          strokeWidth="1.6"
        />
        <line
          x1="20"
          y1="83"
          x2="112"
          y2="83"
          stroke="currentColor"
          strokeWidth="1.6"
        />
        {/* Brand & Approved ink lettering */}
        <text
          x="66"
          y="38"
          textAnchor="middle"
          fill="currentColor"
          fontSize="10.5"
          fontWeight="800"
          letterSpacing="1.6"
          fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
        >
          SUPPERMART
        </text>
        <text
          x="66"
          y="69"
          textAnchor="middle"
          fill="currentColor"
          fontSize="15.5"
          fontWeight="900"
          letterSpacing="1.4"
          fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
        >
          APPROVED
        </text>
        <text
          x="66"
          y="99"
          textAnchor="middle"
          fill="currentColor"
          fontSize="10.5"
          fontWeight="800"
        >
          {subLabel}
        </text>
      </svg>
    </div>
  );
}

export interface ReceiptBreakdownLine {
  id: string;
  label: string;
  amountText: string;
  tone?: 'default' | 'savings' | 'amber' | 'muted';
  testId?: string;
}

export interface ReceiptOrderPaperProps {
  language: Language;
  receiptRef: string;
  timestamp?: Date | number | string | null;
  neighborhoodSummary?: string | null;
  customerLabel?: string | null;
  onEditAddress?: () => void;
  editAddressLabel?: string;

  /** Live interactive cart lines (editable with 44x44px -/+ and swipe-to-remove) */
  interactiveLines?: ResolvedCartLine[];
  onIncrement?: (product: Product) => void;
  onDecrement?: (product: Product) => void;
  onRemoveWithUndo?: (line: ResolvedCartLine, name: string) => void;
  removeLabel?: string;
  decreaseQtyLabel?: string;
  increaseQtyLabel?: string;
  dailyDealBadgeLabel?: string;

  /** Frozen confirmed order items (used after approval / inside OrderCompleteScreen) */
  confirmedItems?: OrderRecord['items'];

  /** Pricing breakdown powered by pricingEngine.ts */
  subtotalIqd: number;
  deliveryFeeIqd: number;
  freeDeliveryThresholdIqd?: number;
  bazaarAndMemberSavingsIqd: number;
  extraLines?: ReceiptBreakdownLine[];
  totalDueIqd: number;
  totalLabel: string;
  cashOnDeliveryNote?: string;

  /** Optional collapsible Top Person Promo code slot rendered inside the receipt above totals */
  promoSlot?: ReactNode;

  /** Approved stamp state (fires 240ms ink stamp animation on confirmed order) */
  approved?: boolean;

  /** Perforated tear-off SupperMart Club Cash Bank stub */
  earnedCashBankIqd: number;
  isMemberActive?: boolean;
  activeTierName?: string | null;
  potentialClubSavingsIqd?: number;
  onOpenMembership?: () => void;
}

const RECEIPT_COPY = {
  ku: {
    brandHeader: 'SUPPERMART ERBIL • RECEIPT',
    codBadge: 'کاش لە کاتی وەرگرتن',
    addressLabel: 'شوێنی گەیاندن',
    noAddressYet: 'ناونیشانی هەولێر دیاری نەکراوە',
    itemsHeading: 'وردەکاری کاڵاکان',
    subtotalLabel: 'کۆی گشتی کاڵاکان',
    deliveryLabel: 'کرێی گەیاندن',
    freeLabel: 'خۆڕایی',
    savingsLabel: 'پاشەکەوتی بازاڕ و ئەندامێتی',
    savingsBadge: 'کەمتر لە بازاڕ',
    totalCashNote: 'کاش لە کاتی وەرگرتن · بێ هیچ تێچووی نهێنی',
    stubTitleEarned: 'کۆپۆنی بانکی کاشی SupperMart Club',
    stubEarnedBody: (amt: string) =>
      `لەگەڵ گەیشتنی ئەم داواکارییە ${amt} دەچێتە بانکی کاشەکەت`,
    stubTitleUpsell: 'کۆپۆنی ئەندامێتی SupperMart Club',
    stubUpsellBody: (amt: string) =>
      `بە کارتی SupperMart Club تا ${amt} زیاتر پاشەکەوت بکە لە داواکاری داهاتووتدا`,
    stubCta: 'بینینی کارتەکان',
    stubMemberActive: (tier: string) => `ئەندامی چالاک • ${tier}`,
  },
  ar: {
    brandHeader: 'SUPPERMART ERBIL • RECEIPT',
    codBadge: 'الدفع نقداً عند الاستلام',
    addressLabel: 'عنوان التوصيل',
    noAddressYet: 'لم يتم تحديد العنوان في أربيل بعد',
    itemsHeading: 'تفاصيل الطلب',
    subtotalLabel: 'مجموع المنتجات',
    deliveryLabel: 'أجرة التوصيل',
    freeLabel: 'مجاني',
    savingsLabel: 'توفيرك مقارنة بالسوق والعضوية',
    savingsBadge: 'أقل من السوق',
    totalCashNote: 'الدفع نقداً عند الاستلام · بدون رسوم خفية',
    stubTitleEarned: 'قسيمة كاش بنك SupperMart Club',
    stubEarnedBody: (amt: string) =>
      `سيتم إضافة ${amt} إلى رصيد كاش بنك بعد التوصيل`,
    stubTitleUpsell: 'قسيمة عضوية SupperMart Club',
    stubUpsellBody: (amt: string) =>
      `مع بطاقة SupperMart Club وفّر حتى ${amt} إضافية في طلبك القادم`,
    stubCta: 'عرض البطاقات',
    stubMemberActive: (tier: string) => `عضو فعّال • ${tier}`,
  },
  en: {
    brandHeader: 'SUPPERMART ERBIL • RECEIPT',
    codBadge: 'Cash on Delivery',
    addressLabel: 'Delivery Pin',
    noAddressYet: 'No Erbil neighborhood selected yet',
    itemsHeading: 'Itemized Basket',
    subtotalLabel: 'Items Subtotal',
    deliveryLabel: 'Delivery Fee',
    freeLabel: 'FREE',
    savingsLabel: 'Bazaar & Membership Savings',
    savingsBadge: 'Below Bazaar',
    totalCashNote: 'Cash on Delivery · Zero hidden charges',
    stubTitleEarned: 'SupperMart Club Cash Bank Stub',
    stubEarnedBody: (amt: string) =>
      `+${amt} Cash Bank unlocks into your wallet when delivered`,
    stubTitleUpsell: 'SupperMart Club Card Savings Stub',
    stubUpsellBody: (amt: string) =>
      `Unlock up to ${amt} extra savings on your next order with a SupperMart Club Card`,
    stubCta: 'View Club Cards',
    stubMemberActive: (tier: string) => `Active Member • ${tier}`,
  },
} as const;

export function ReceiptOrderPaper({
  language,
  receiptRef,
  timestamp,
  neighborhoodSummary,
  customerLabel,
  onEditAddress,
  editAddressLabel,
  interactiveLines,
  onIncrement,
  onDecrement,
  onRemoveWithUndo,
  removeLabel = 'Remove',
  decreaseQtyLabel = 'Decrease quantity',
  increaseQtyLabel = 'Increase quantity',
  dailyDealBadgeLabel = '250 IQD Deal',
  confirmedItems,
  subtotalIqd,
  deliveryFeeIqd,
  bazaarAndMemberSavingsIqd,
  extraLines = [],
  totalDueIqd,
  totalLabel,
  cashOnDeliveryNote,
  promoSlot,
  approved = false,
  earnedCashBankIqd,
  isMemberActive = false,
  activeTierName,
  potentialClubSavingsIqd = 0,
  onOpenMembership,
}: ReceiptOrderPaperProps) {
  const copy = RECEIPT_COPY[language] ?? RECEIPT_COPY.ku;
  const formattedTime = formatReceiptTimestamp(timestamp);
  const frozenRows = confirmedItems
    ? mapConfirmedOrderItems(confirmedItems, language)
    : [];

  return (
    <article
      data-testid="market-paper-receipt"
      aria-label={`${copy.brandHeader} #${receiptRef}`}
      className="relative mx-auto w-full filter drop-shadow-[0_12px_26px_rgba(68,58,42,0.11)]"
    >
      {/* Top Serrated Zig-Zag Thermal Edge */}
      <ReceiptZigZagEdge position="top" />

      {/* Main Crisp White Thermal Paper Sheet */}
      <div className="relative border-x border-[#DDD7CB] bg-white px-4 pt-3.5 pb-4 text-[#1C1C1C]">
        {/* Approved Circular Inked Rubber Stamp Overlay */}
        {approved && (
          <div className="pointer-events-none absolute end-3 top-3 z-20">
            <ApprovedReceiptStamp language={language} />
          </div>
        )}

        {/* Monospace Receipt Header */}
        <header className="border-b border-dashed border-stone-300 pb-3 text-center">
          <p
            dir="ltr"
            data-testid="receipt-header-ref"
            className="font-mono text-[11px] font-black tracking-[0.12em] text-[#1C1C1C] tabular-nums"
          >
            {copy.brandHeader} #{receiptRef}
          </p>

          <div className="mt-1.5 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-[11px] text-stone-600">
            <span dir="ltr" className="font-mono tabular-nums">
              {formattedTime}
            </span>
            <span aria-hidden="true" className="text-stone-300">
              •
            </span>
            <span
              data-testid="receipt-cod-indicator"
              className="inline-flex items-center rounded-md border border-[#2E6F40]/25 bg-[#F2F7F3] px-2 py-0.5 text-[11px] font-extrabold text-[#2E6F40]"
            >
              {copy.codBadge}
            </span>
          </div>

          {/* Customer Neighborhood / Map Pin Summary */}
          <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl border border-stone-200/80 bg-[#FAF8F3] px-3 py-2 text-start">
            <div className="flex min-w-0 items-start gap-2">
              <MapPin
                className="mt-0.5 h-4 w-4 shrink-0 text-[#2E6F40]"
                aria-hidden="true"
              />
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wide text-stone-500">
                  {copy.addressLabel}
                </p>
                <p className="truncate text-xs font-bold text-[#1C1C1C]">
                  {customerLabel ? `${customerLabel} · ` : ''}
                  {neighborhoodSummary || copy.noAddressYet}
                </p>
              </div>
            </div>

            {onEditAddress && !approved && (
              <button
                type="button"
                data-testid="receipt-edit-address-btn"
                onClick={onEditAddress}
                className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg px-2.5 text-xs font-extrabold text-[#2E6F40] transition hover:bg-[#E5F1E8] focus-visible:outline-2 focus-visible:outline-[#2E6F40]"
              >
                {editAddressLabel || 'Edit'}
              </button>
            )}
          </div>
        </header>

        {/* Itemized Section With Dotted Leader Lines */}
        <section className="py-3" aria-label={copy.itemsHeading}>
          <div className="mb-2 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-stone-500">
            <span>{copy.itemsHeading}</span>
            <span className="font-mono">IQD</span>
          </div>

          {/* Interactive Editable Cart Rows */}
          {interactiveLines && interactiveLines.length > 0 && (
            <ul className="divide-y divide-dashed divide-stone-200">
              {interactiveLines.map((line) => {
                const {
                  product,
                  quantity,
                  lineTotal,
                  selectedSize,
                  selectedColor,
                  selectedVariant,
                  selectedOptionLabel,
                  selectedAddons,
                  kitchenNote,
                } = line;
                const name = getNameByLang(product, language);
                const optionChips = [
                  selectedSize,
                  selectedColor,
                  selectedVariant,
                ].filter((v): v is string => Boolean(v && v.trim()));
                const hasStructuredExtras =
                  (selectedAddons && selectedAddons.length > 0) ||
                  Boolean(kitchenNote);
                const optionSummary =
                  optionChips.length > 0
                    ? optionChips.join(' · ')
                    : !hasStructuredExtras && selectedOptionLabel
                      ? selectedOptionLabel
                      : '';

                return (
                  <li key={product.id} className="py-2 first:pt-0 last:pb-0">
                    <SwipeActionRow
                      data-testid={`cart-swipe-row-${product.id}`}
                      actionLabel={removeLabel}
                      tone="danger"
                      isRtl={language !== 'en'}
                      onCommit={() => onRemoveWithUndo?.(line, name)}
                    >
                      <div className="bg-white py-1">
                        {/* Top Receipt Row: Name ....... Price */}
                        <div className="flex items-baseline gap-2">
                          <span className="max-w-[66%] text-[13px] font-bold leading-snug text-[#1C1C1C]">
                            {name}
                          </span>
                          <span
                            aria-hidden="true"
                            className="flex-1 border-b border-dotted border-stone-300"
                          />
                          <span
                            dir="ltr"
                            className="shrink-0 font-mono text-[13px] font-black text-[#1C1C1C] tabular-nums"
                          >
                            {formatIqd(lineTotal, language)}
                          </span>
                        </div>

                        {/* Optional Metadata (Size / Deal / Variant / Addons / Kitchen Note) */}
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-stone-500">
                          {product.size && <bdi dir="ltr">{product.size}</bdi>}
                          {isDaily250DealProduct(product) && (
                            <span className="rounded bg-[#E9C46A]/55 px-1.5 py-0.5 text-[10px] font-extrabold text-[#1C1C1C]">
                              {dailyDealBadgeLabel}
                            </span>
                          )}
                          {optionSummary && (
                            <span
                              data-testid={`cart-line-option-${product.id}`}
                              className="font-semibold text-[#2E6F40]"
                            >
                              {optionSummary}
                            </span>
                          )}
                          {selectedAddons && selectedAddons.length > 0 && (
                            <span>
                              +{' '}
                              {selectedAddons
                                .map((a) => getNameByLang(a, language))
                                .join(', ')}
                            </span>
                          )}
                          {kitchenNote && (
                            <span className="italic text-stone-600">
                              “{kitchenNote}”
                            </span>
                          )}
                        </div>

                        {/* 44x44px Quantity Controls (- [qty] +) & Trash Remove */}
                        <div className="mt-1.5 flex items-center justify-between gap-2">
                          <div className="inline-flex items-center rounded-xl border border-stone-200 bg-[#FAF8F3]">
                            <button
                              type="button"
                              onClick={() => onDecrement?.(product)}
                              aria-label={`${decreaseQtyLabel} ${name}`}
                              className="flex h-11 w-11 items-center justify-center rounded-s-xl text-[#1C1C1C] transition hover:bg-stone-200/60 focus-visible:outline-2 focus-visible:outline-[#2E6F40] active:scale-95"
                            >
                              <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <span
                              data-testid={`cart-qty-${product.id}`}
                              className="min-w-[28px] text-center font-mono text-sm font-black text-[#1C1C1C] tabular-nums"
                            >
                              <RollingCounter value={quantity} />
                            </span>
                            <button
                              type="button"
                              disabled={
                                isDaily250DealProduct(product) && quantity >= 1
                              }
                              onClick={() => onIncrement?.(product)}
                              aria-label={`${increaseQtyLabel} ${name}`}
                              className="flex h-11 w-11 items-center justify-center rounded-e-xl text-[#1C1C1C] transition hover:bg-stone-200/60 focus-visible:outline-2 focus-visible:outline-[#2E6F40] active:scale-95 disabled:cursor-not-allowed disabled:opacity-35"
                            >
                              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>

                          {onRemoveWithUndo && (
                            <button
                              type="button"
                              data-testid={`cart-remove-${product.id}`}
                              onClick={() => onRemoveWithUndo(line, name)}
                              aria-label={`${removeLabel} ${name}`}
                              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-stone-500 transition hover:bg-rose-50 hover:text-[#B3203F] focus-visible:outline-2 focus-visible:outline-[#B3203F] active:scale-95"
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </div>
                    </SwipeActionRow>
                  </li>
                );
              })}
            </ul>
          )}

          {/* Frozen Confirmed Order Rows */}
          {(!interactiveLines || interactiveLines.length === 0) &&
            frozenRows.length > 0 && (
              <ul className="space-y-2">
                {frozenRows.map((row) => (
                  <li key={row.id} className="text-[13px]">
                    <div className="flex items-baseline gap-2">
                      <span className="max-w-[68%] font-semibold text-[#1C1C1C]">
                        <span
                          dir="ltr"
                          className="me-1 inline-block font-mono font-black text-[#2E6F40] tabular-nums"
                        >
                          {row.quantity}×
                        </span>
                        <span>{row.name}</span>
                      </span>
                      <span
                        aria-hidden="true"
                        className="flex-1 border-b border-dotted border-stone-300"
                      />
                      <span
                        dir="ltr"
                        className="shrink-0 font-mono font-bold text-[#1C1C1C] tabular-nums"
                      >
                        {formatIqd(row.lineTotal, language)}
                      </span>
                    </div>
                    {row.optionSummary && (
                      <p className="mt-0.5 text-[11px] font-medium text-stone-500">
                        {row.optionSummary}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}
        </section>

        {/* Optional Collapsible Promo Code Slot Tucked Neatly Above Totals */}
        {promoSlot && (
          <div className="border-t border-dashed border-stone-300 py-2.5">
            {promoSlot}
          </div>
        )}

        {/* Honest Price Proof & Totals Breakdown */}
        <section
          data-testid="receipt-totals-section"
          className="border-t border-dashed border-stone-300 pt-3"
        >
          <dl className="space-y-1.5 text-[13px]">
            {/* Subtotal */}
            <div className="flex items-baseline gap-2">
              <dt className="text-stone-600">{copy.subtotalLabel}</dt>
              <span
                aria-hidden="true"
                className="flex-1 border-b border-dotted border-stone-200"
              />
              <dd
                dir="ltr"
                className="font-mono font-bold text-[#1C1C1C] tabular-nums"
              >
                {formatIqd(subtotalIqd, language)}
              </dd>
            </div>

            {/* Delivery Fee */}
            <div className="flex items-baseline gap-2">
              <dt className="text-stone-600">{copy.deliveryLabel}</dt>
              <span
                aria-hidden="true"
                className="flex-1 border-b border-dotted border-stone-200"
              />
              <dd className="font-mono font-bold tabular-nums">
                {deliveryFeeIqd === 0 ? (
                  <span className="font-extrabold text-[#2E6F40]">
                    {copy.freeLabel}
                  </span>
                ) : (
                  <span dir="ltr" className="text-[#1C1C1C]">
                    {formatIqd(deliveryFeeIqd, language)}
                  </span>
                )}
              </dd>
            </div>

            {/* Extra Discount / Wallet / Flex / Upgrade Lines */}
            {extraLines.map((line) => (
              <div
                key={line.id}
                data-testid={line.testId}
                className={`flex items-baseline gap-2 ${
                  line.tone === 'savings'
                    ? 'text-[#2E6F40]'
                    : line.tone === 'amber'
                      ? 'text-amber-800'
                      : line.tone === 'muted'
                        ? 'text-stone-600'
                        : 'text-[#1C1C1C]'
                }`}
              >
                <dt className="font-semibold">{line.label}</dt>
                <span
                  aria-hidden="true"
                  className="flex-1 border-b border-dotted border-stone-200"
                />
                <dd dir="ltr" className="font-mono font-extrabold tabular-nums">
                  {line.amountText}
                </dd>
              </div>
            ))}

            {/* Bazaar Comparison & Membership Savings Proof Highlight */}
            {bazaarAndMemberSavingsIqd > 0 && (
              <div
                data-testid="receipt-savings-proof-line"
                className="mt-2 flex items-center justify-between gap-2.5 rounded-xl border border-[#2E6F40]/20 bg-[#F2F7F3] px-3 py-2 text-[#2E6F40]"
              >
                <dt className="flex min-w-0 flex-col items-start gap-1 text-xs font-extrabold leading-snug">
                  <span>{copy.savingsLabel}</span>
                  <span className="inline-block rounded-md bg-[#E9C46A] px-2 py-0.5 text-[10px] font-black text-[#1C1C1C]">
                    {copy.savingsBadge}
                  </span>
                </dt>
                <dd
                  dir="ltr"
                  className="shrink-0 whitespace-nowrap font-mono text-sm font-black text-[#2E6F40] tabular-nums"
                >
                  {formatIqd(bazaarAndMemberSavingsIqd, language)}
                </dd>
              </div>
            )}

            {/* Bold TOTAL Line */}
            <div className="mt-3 flex items-baseline justify-between gap-2 border-t-2 border-[#1C1C1C] pt-2.5">
              <div className="min-w-0">
                <dt className="font-display text-base font-black text-[#1C1C1C]">
                  {totalLabel}
                </dt>
                <p className="text-[11px] font-semibold text-stone-600">
                  {cashOnDeliveryNote || copy.totalCashNote}
                </p>
              </div>
              <dd
                dir="ltr"
                data-testid="cart-cod-total"
                className="shrink-0 whitespace-nowrap font-mono text-xl font-black text-[#1C1C1C] tabular-nums"
              >
                {formatIqd(totalDueIqd, language)}
              </dd>
            </div>
          </dl>
        </section>

        {/* Perforated Tear-Line With Matching Warm-Linen Semi-Circle Side Notches */}
        <div
          aria-hidden="true"
          data-testid="receipt-perforation-line"
          className="relative -mx-4 my-4 flex items-center"
        >
          <span className="h-5 w-2.5 rounded-e-full border-y border-e border-[#DDD7CB] bg-[#F4F1EA]" />
          <div className="flex-1 border-t border-dashed border-stone-300" />
          <span className="h-5 w-2.5 rounded-s-full border-y border-s border-[#DDD7CB] bg-[#F4F1EA]" />
        </div>

        {/* Perforated Tear-Off SupperMart Club Loyalty / Cash Bank Stub */}
        <section
          data-testid="receipt-club-stub"
          className="rounded-xl border border-dashed border-[#2E6F40]/45 bg-[#FAF7EE] p-3"
        >
          <div className="flex items-start justify-between gap-2.5">
            <div className="flex min-w-0 items-start gap-2">
              <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#E9C46A]/55 text-[#1C1C1C]">
                {earnedCashBankIqd > 0 ? (
                  <Wallet className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Crown className="h-4 w-4" aria-hidden="true" />
                )}
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-black uppercase tracking-wide text-[#2E6F40]">
                  {earnedCashBankIqd > 0
                    ? copy.stubTitleEarned
                    : copy.stubTitleUpsell}
                </p>
                {isMemberActive && activeTierName && (
                  <p className="mt-0.5 font-mono text-[10px] font-bold text-stone-600">
                    {copy.stubMemberActive(activeTierName)}
                  </p>
                )}
                <p className="mt-0.5 text-xs font-semibold leading-snug text-[#1C1C1C] tabular-nums">
                  {earnedCashBankIqd > 0
                    ? copy.stubEarnedBody(formatIqd(earnedCashBankIqd, language))
                    : copy.stubUpsellBody(
                        formatIqd(
                          Math.max(2500, potentialClubSavingsIqd),
                          language
                        )
                      )}
                </p>
              </div>
            </div>

            {earnedCashBankIqd > 0 ? (
              <span
                dir="ltr"
                className="shrink-0 rounded-lg bg-[#E9C46A] px-2.5 py-1 font-mono text-xs font-black text-[#1C1C1C] tabular-nums"
              >
                +{formatIqd(earnedCashBankIqd, language)}
              </span>
            ) : (
              onOpenMembership && (
                <button
                  type="button"
                  data-testid="receipt-stub-club-btn"
                  onClick={onOpenMembership}
                  className="inline-flex min-h-[44px] shrink-0 items-center rounded-lg bg-[#2E6F40] px-3 text-xs font-extrabold text-white transition hover:bg-[#245A33] focus-visible:outline-2 focus-visible:outline-[#2E6F40] active:scale-95"
                >
                  {copy.stubCta}
                </button>
              )
            )}
          </div>
        </section>
      </div>

      {/* Bottom Serrated Zig-Zag Thermal Edge */}
      <ReceiptZigZagEdge position="bottom" />
    </article>
  );
}
