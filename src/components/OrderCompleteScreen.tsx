import { CheckCircle2, MessageCircle, ShoppingBag, Wallet, X } from 'lucide-react';
import { HighlightBadgeSvg } from './icons/BrandIcons';
import { formatIqd } from '../i18n/format';
import type { Language, OrderRecord, SurpriseScratchCard } from '../types/grocery';
import { buildWhatsAppReceiptPayload } from '../utils/whatsappReceipt';
import { ReferralShareButton } from './ReferralShareButton';
import { SurpriseRewardCard } from './SurpriseRewardCard';

interface OrderCompleteScreenProps {
  language: Language;
  order: OrderRecord;
  storeWhatsappPhone: string;
  referralCode?: string | null;
  customerFirstName?: string | null;
  scratchCard?: SurpriseScratchCard | null;
  onClaimScratchCard?: (card: SurpriseScratchCard) => Promise<void>;
  onTrackOrder: () => void;
  onClose: () => void;
}

const COPY = {
  ku: {
    badge: 'داواکارییەکەت تۆمارکرا!',
    title: 'سوپاس بۆ متمانەت',
    orderNum: 'ژمارەی داواکاری',
    codPay: 'کاش بۆ شۆفێر لە کاتی گەیشتن',
    savedLabel: 'پاشەکەوتی دڵنیاکراو',
    cashBankPending: 'بانکی کاش دوای گەیشتن',
    scratchHint: 'لەگەڵ گەیشتنی داواکارییەکەت، کارتی دیاری چاوەڕواننەکراوت (٥٠٠–١٬٥٠٠ د.ع) دەکرێتەوە!',
    whatsappBtn: 'پسوڵەی داواکاری لە واتساپ',
    trackBtn: 'چاودێری ڕاستەوخۆی داواکاری',
    continueBtn: 'بەردەوامبوون لە کڕین',
  },
  ar: {
    badge: 'تم تأكيد طلبك!',
    title: 'شكراً لثقتك بنا',
    orderNum: 'رقم الطلب',
    codPay: 'المبلغ النقدي للسائق عند الاستلام',
    savedLabel: 'التوفير المؤكد',
    cashBankPending: 'كاش بنك بعد التوصيل',
    scratchHint: 'عند توصيل طلبك ستفتح بطاقة المكافأة المفاجئة (500–1,500 د.ع)!',
    whatsappBtn: 'إيصال الطلب عبر واتساب',
    trackBtn: 'تتبّع الطلب مباشرة',
    continueBtn: 'متابعة التسوق',
  },
  en: {
    badge: 'Order Confirmed!',
    title: 'Thank you for ordering',
    orderNum: 'Order Number',
    codPay: 'Cash to Pay Driver (COD)',
    savedLabel: 'Verified Savings',
    cashBankPending: 'Cash Bank unlocked on delivery',
    scratchHint: 'Your Surprise Reward Scratch Card (500–1,500 IQD) unlocks as soon as your order arrives!',
    whatsappBtn: 'WhatsApp Order Receipt',
    trackBtn: 'Track Live Order',
    continueBtn: 'Continue Shopping',
  },
} as const;

export function OrderCompleteScreen({
  language,
  order,
  storeWhatsappPhone,
  referralCode,
  customerFirstName,
  scratchCard,
  onClaimScratchCard,
  onTrackOrder,
  onClose,
}: OrderCompleteScreenProps) {
  const c = COPY[language] ?? COPY.ku;
  const codAmount =
    typeof order.codTotal === 'number'
      ? order.codTotal
      : Math.max(0, order.grandTotal - (order.walletUsed ?? 0));

  const receipt = buildWhatsAppReceiptPayload({
    order,
    language,
    storeWhatsappPhone,
  });

  return (
    <div
      role="dialog"
      aria-modal="true"
      data-testid="order-complete-screen"
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
    >
      <div className="relative max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl sm:p-6">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute end-4 top-4 flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 hover:text-slate-900"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>

        {/* Peak Celebration Header */}
        <div className="text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700 shadow-xs">
            <CheckCircle2 className="h-8 w-8" aria-hidden="true" />
          </div>
          <p className="mt-3 text-xs font-extrabold uppercase tracking-wider text-emerald-700">
            {c.badge}
          </p>
          <h2 className="mt-1 font-display text-xl font-extrabold text-slate-900">
            {c.title}
          </h2>
          <p className="mt-1 text-xs font-semibold text-slate-500 tabular-nums">
            {c.orderNum}: <span className="font-mono font-extrabold text-slate-900">{order.orderNumber}</span>
          </p>
        </div>

        {/* Summary Cards */}
        <div className="mt-5 space-y-2.5">
          <div className="flex items-center justify-between rounded-2xl bg-slate-900 px-4 py-3 text-white">
            <span className="text-xs font-semibold text-slate-300">{c.codPay}</span>
            <span className="font-display text-lg font-extrabold tabular-nums">
              {formatIqd(codAmount, language)}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3">
              <p className="text-[11px] font-semibold text-emerald-800">{c.savedLabel}</p>
              <p className="mt-0.5 font-display text-base font-extrabold text-emerald-900 tabular-nums">
                {formatIqd(order.totalSavings, language)}
              </p>
            </div>
            <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-3">
              <p className="flex items-center gap-1 text-[11px] font-semibold text-amber-800">
                <Wallet className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{c.cashBankPending}</span>
              </p>
              <p className="mt-0.5 font-display text-base font-extrabold text-amber-900 tabular-nums">
                +{formatIqd(order.cashbackEarned ?? 0, language)}
              </p>
            </div>
          </div>
        </div>

        {/* Surprise Scratch Card or Delivery Unlock Preview */}
        <div className="mt-4">
          {scratchCard && onClaimScratchCard ? (
            <SurpriseRewardCard
              language={language}
              card={scratchCard}
              onClaim={onClaimScratchCard}
            />
          ) : (
            <div className="flex items-center gap-2.5 rounded-2xl border border-amber-200/80 bg-amber-50/50 p-3 text-xs font-medium text-amber-900">
              <HighlightBadgeSvg className="h-4 w-4 shrink-0 text-amber-600" />
              <span>{c.scratchHint}</span>
            </div>
          )}
        </div>

        {/* Post-Order Invite Friends & Earn Viral Share Card */}
        {referralCode && (
          <div className="mt-4">
            <ReferralShareButton
              language={language}
              referralCode={referralCode}
              firstName={customerFirstName || order.customerName}
              compact
            />
          </div>
        )}

        {/* Actions */}
        <div className="mt-5 space-y-2.5">
          <a
            href={receipt.whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="order-complete-whatsapp-btn"
            className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl bg-[#16A34A] px-4 text-sm font-extrabold text-white shadow-sm transition-transform hover:bg-[#15803D] active:scale-[0.98]"
          >
            <MessageCircle className="h-4 w-4" aria-hidden="true" />
            <span>{c.whatsappBtn}</span>
          </a>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onTrackOrder}
              className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl bg-slate-900 px-3 text-xs font-extrabold text-white hover:bg-slate-800 active:scale-95"
            >
              <span>{c.trackBtn}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-50 active:scale-95"
            >
              <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{c.continueBtn}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
