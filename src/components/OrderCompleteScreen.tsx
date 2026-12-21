import { MessageCircle, ShoppingBag, X } from 'lucide-react';
import { HighlightBadgeSvg } from './icons/BrandIcons';
import { formatIqd } from '../i18n/format';
import type { Language, OrderRecord, SurpriseScratchCard } from '../types/grocery';
import { buildWhatsAppReceiptPayload } from '../utils/whatsappReceipt';
import { ReceiptOrderPaper } from './ReceiptOrderPaper';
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
    title: 'داواکارییەکەت پەسەندکرا',
    totalLabel: 'کۆی گشتی (TOTAL)',
    walletDeduct: 'داشکاندنی بانکی کاش',
    scratchHint:
      'لەگەڵ گەیشتنی داواکارییەکەت، کارتی دیاری چاوەڕواننەکراوت (٥٠٠–١٬٥٠٠ د.ع) دەکرێتەوە!',
    whatsappBtn: 'هاوبەشکردنی پسوڵە / پەیوەندی بە واتساپ',
    trackBtn: 'چاودێری ڕاستەوخۆی داواکاری',
    continueBtn: 'بەردەوامبوون لە کڕین',
    closeLabel: 'داخستن',
  },
  ar: {
    title: 'تم اعتماد طلبك بنجاح',
    totalLabel: 'الإجمالي (TOTAL)',
    walletDeduct: 'خصم كاش بنك',
    scratchHint:
      'عند توصيل طلبك ستفتح بطاقة المكافأة المفاجئة (500–1,500 د.ع)!',
    whatsappBtn: 'مشاركة الإيصال / تواصل عبر واتساب',
    trackBtn: 'تتبّع الطلب مباشرة',
    continueBtn: 'متابعة التسوق',
    closeLabel: 'إغلاق',
  },
  en: {
    title: 'Order Approved',
    totalLabel: 'TOTAL',
    walletDeduct: 'Cash Bank Applied',
    scratchHint:
      'Your Surprise Reward Scratch Card (500–1,500 IQD) unlocks as soon as your order arrives!',
    whatsappBtn: 'Share Receipt / Contact on WhatsApp',
    trackBtn: 'Track Live Order',
    continueBtn: 'Continue Shopping',
    closeLabel: 'Close',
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
      aria-label={c.title}
      data-testid="order-complete-screen"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-0 backdrop-blur-xs sm:items-center sm:p-4"
    >
      <div className="relative max-h-[94dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-[#F4F1EA] px-4 pt-3 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl sm:rounded-3xl sm:p-5">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="font-display text-base font-black text-[#1C1C1C]">
            {c.title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={c.closeLabel}
            className="flex h-11 w-11 items-center justify-center rounded-xl text-[#1C1C1C] transition hover:bg-[#E7E1D3] focus-visible:outline-2 focus-visible:outline-[#2E6F40]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Authentic Market Paper Receipt With Inked Forest-Green APPROVED Stamp */}
        <ReceiptOrderPaper
          language={language}
          receiptRef={order.orderNumber}
          timestamp={order.createdAtMs || new Date()}
          customerLabel={order.customerName}
          neighborhoodSummary={order.addressText}
          confirmedItems={order.items}
          subtotalIqd={order.subtotal}
          deliveryFeeIqd={order.deliveryFee}
          bazaarAndMemberSavingsIqd={order.totalSavings}
          extraLines={
            (order.walletUsed ?? 0) > 0
              ? [
                  {
                    id: 'complete-wallet',
                    label: c.walletDeduct,
                    amountText: `-${formatIqd(order.walletUsed ?? 0, language)}`,
                    tone: 'savings',
                  },
                ]
              : []
          }
          totalDueIqd={codAmount}
          totalLabel={c.totalLabel}
          approved
          earnedCashBankIqd={order.cashbackEarned ?? 0}
          isMemberActive={Boolean(order.isVipOrder)}
          activeTierName={order.membershipTierId?.toUpperCase() ?? null}
        />

        {/* Surprise Scratch Card or Delivery Unlock Preview */}
        <div className="mt-4">
          {scratchCard && onClaimScratchCard ? (
            <SurpriseRewardCard
              language={language}
              card={scratchCard}
              onClaim={onClaimScratchCard}
            />
          ) : (
            <div className="flex items-center gap-2.5 rounded-xl border border-[#DFCFAF] bg-[#FFFDF8] p-3 text-xs font-semibold text-[#1C1C1C]">
              <HighlightBadgeSvg className="h-4 w-4 shrink-0 text-[#2E6F40]" />
              <span>{c.scratchHint}</span>
            </div>
          )}
        </div>

        {/* Post-Order Invite Friends & Earn Viral Share Card */}
        {referralCode && (
          <div className="mt-3">
            <ReferralShareButton
              language={language}
              referralCode={referralCode}
              firstName={customerFirstName || order.customerName}
              compact
            />
          </div>
        )}

        {/* Actions: 1-Tap WhatsApp Receipt + Track / Continue */}
        <div className="mt-4 space-y-2.5">
          <a
            href={receipt.whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="order-complete-whatsapp-btn"
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-[#2E6F40]/30 bg-white px-4 text-sm font-extrabold text-[#2E6F40] shadow-xs transition hover:bg-[#F2F7F3] active:scale-[0.99]"
          >
            <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{c.whatsappBtn}</span>
          </a>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onTrackOrder}
              className="flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl bg-[#2E6F40] px-3 text-xs font-extrabold text-white hover:bg-[#245A33] active:scale-95"
            >
              <span>{c.trackBtn}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border border-[#D7D0C0] bg-white px-3 text-xs font-bold text-[#1C1C1C] hover:bg-stone-50 active:scale-95"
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
