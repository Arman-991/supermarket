import { useState } from 'react';
import { CheckCircle2, Gift } from 'lucide-react';
import { HighlightBadgeSvg } from './icons/BrandIcons';
import { formatIqd } from '../i18n/format';
import type { Language, SurpriseScratchCard } from '../types/grocery';

interface SurpriseRewardCardProps {
  language: Language;
  card: SurpriseScratchCard;
  onClaim: (card: SurpriseScratchCard) => Promise<void>;
}

const COPY = {
  ku: {
    lockedTitle: 'کارتی دیاری چاوەڕواننەکراو!',
    lockedSub: 'کرتە بکە بۆ کردنەوەی خەڵاتەکەت (٥٠٠ – ١٬٥٠٠ د.ع یان گەیاندنی بێبەرامبەر)',
    tapReveal: 'کرتە بکە و دیارییەکەت بکەرەوە',
    claiming: 'وەرگرتنی خەڵات…',
    claimedBadge: 'زیادکرا بۆ بانکی کاش',
    voucherBadge: 'چالاکە بۆ داواکاری داهاتوو (٧ ڕۆژ)',
    minOrder: 'بۆ داواکاری ١٠٬٠٠٠ د.ع و سەرووتر',
  },
  ar: {
    lockedTitle: 'بطاقة مكافأة مفاجئة!',
    lockedSub: 'اضغط لكشف جائزتك (500 – 1,500 د.ع أو توصيل مجاني)',
    tapReveal: 'اضغط واكشف هديتك',
    claiming: 'جاري الإضافة…',
    claimedBadge: 'تمت الإضافة إلى كاش بنك',
    voucherBadge: 'صالح للطلب القادم (7 أيام)',
    minOrder: 'للطلبات 10,000 د.ع فأكثر',
  },
  en: {
    lockedTitle: 'Surprise Reward Scratch Card!',
    lockedSub: 'Tap to reveal 500–1,500 IQD Cash Bank or Free Delivery',
    tapReveal: 'Tap to Scratch & Reveal',
    claiming: 'Claiming reward…',
    claimedBadge: 'Added to Cash Bank',
    voucherBadge: 'Ready for next order (valid 7 days)',
    minOrder: 'Valid on orders ≥ 10,000 IQD',
  },
} as const;

export function SurpriseRewardCard({
  language,
  card,
  onClaim,
}: SurpriseRewardCardProps) {
  const c = COPY[language] ?? COPY.ku;
  const [busy, setBusy] = useState(false);
  const [localRevealed, setLocalRevealed] = useState(card.revealed || card.claimed);

  const label =
    language === 'ku'
      ? card.labelKu
      : language === 'ar'
        ? card.labelAr
        : card.labelEn;

  const isExpired = card.expiresAtMs > 0 && Date.now() > card.expiresAtMs;
  if (isExpired && !card.claimed) return null;

  const handleReveal = async () => {
    if (busy || card.claimed) return;
    setBusy(true);
    setLocalRevealed(true);
    try {
      await onClaim(card);
    } finally {
      setBusy(false);
    }
  };

  if (!localRevealed && !card.claimed) {
    return (
      <button
        type="button"
        data-testid={`scratch-card-unrevealed-${card.id}`}
        onClick={() => void handleReveal()}
        disabled={busy}
        className="group relative w-full overflow-hidden rounded-2xl border-2 border-dashed border-amber-400 bg-gradient-to-br from-amber-500 via-orange-500 to-rose-500 p-4 text-start text-white shadow-md transition-transform hover:scale-[1.01] active:scale-[0.98]"
      >
        <div className="flex items-center gap-3">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/20 backdrop-blur-xs">
            <Gift className="h-6 w-6 text-white" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-display text-sm font-extrabold">{c.lockedTitle}</p>
            <p className="mt-0.5 text-xs text-white/90">{c.lockedSub}</p>
            <span className="mt-2 inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-1 text-xs font-extrabold text-orange-700 shadow-xs">
              <HighlightBadgeSvg className="h-3.5 w-3.5" />
              <span>{busy ? c.claiming : c.tapReveal}</span>
            </span>
          </div>
        </div>
      </button>
    );
  }

  return (
    <div
      data-testid={`scratch-card-revealed-${card.id}`}
      className="rounded-2xl border border-emerald-200 bg-gradient-to-r from-emerald-50 to-teal-50 p-4 shadow-xs"
    >
      <div className="flex items-center gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-xs">
          <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-display text-sm font-extrabold text-emerald-950">
            {label || formatIqd(card.amountIqd, language)}
          </p>
          <p className="mt-0.5 text-xs font-semibold text-emerald-700">
            {card.type === 'cashback' ? c.claimedBadge : c.voucherBadge}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">{c.minOrder}</p>
        </div>
      </div>
    </div>
  );
}
