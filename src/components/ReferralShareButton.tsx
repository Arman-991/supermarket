import { useState } from 'react';
import { Check, Copy, Share2 } from 'lucide-react';
import type { Language } from '../types/grocery';
import { buildReferralShareUrl } from '../utils/whatsappReceipt';

interface ReferralShareButtonProps {
  language: Language;
  referralCode: string;
  bonusIqd?: number;
}

const COPY = {
  ku: {
    title: '١٬٥٠٠ د.ع بدە، ١٬٥٠٠ د.ع وەربگرە',
    subtitle: 'لینکەکەت لە واتساپ بنێرە بۆ هاوڕێکانت — لەگەڵ گەیشتنی یەکەم داواکارییان هەردووکتان ١٬٥٠٠ د.ع بانکی کاش وەردەگرن.',
    shareWhatsapp: 'ناردن لە واتساپ',
    copyCode: 'کۆپیکردنی کۆد',
    copied: 'کۆپیکرا!',
  },
  ar: {
    title: 'أهدِ 1,500 د.ع، واحصل على 1,500 د.ع',
    subtitle: 'شارك رابطك عبر واتساب مع أصدقائك — عند توصيل أول طلب لهم يحصل كلاكما على 1,500 د.ع كاش بنك.',
    shareWhatsapp: 'مشاركة عبر واتساب',
    copyCode: 'نسخ الكود',
    copied: 'تم النسخ!',
  },
  en: {
    title: 'Give 1,500 IQD, Get 1,500 IQD',
    subtitle: 'Share your link on WhatsApp — when your friend receives their first order, you both get 1,500 IQD Cash Bank.',
    shareWhatsapp: 'Share on WhatsApp',
    copyCode: 'Copy Code',
    copied: 'Copied!',
  },
} as const;

export function ReferralShareButton({
  language,
  referralCode,
  bonusIqd = 1500,
}: ReferralShareButtonProps) {
  const c = COPY[language] ?? COPY.ku;
  const [copied, setCopied] = useState(false);

  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://supermarket-bxpf.netlify.app';
  const whatsappHref = buildReferralShareUrl({
    language,
    referralCode,
    appOrigin: origin,
    bonusIqd,
  });

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(`${origin}/?ref=${encodeURIComponent(referralCode)}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard restriction
    }
  };

  return (
    <div
      data-testid="referral-share-card"
      className="rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50 via-white to-teal-50/70 p-4 shadow-2xs"
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="font-display text-sm font-extrabold text-emerald-950">
            {c.title}
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-slate-600">{c.subtitle}</p>
        </div>
        <span className="shrink-0 rounded-xl bg-emerald-100 px-2.5 py-1 font-mono text-xs font-extrabold text-emerald-900">
          {referralCode}
        </span>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        <a
          href={whatsappHref}
          target="_blank"
          rel="noopener noreferrer"
          data-testid="referral-whatsapp-btn"
          className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#16A34A] px-4 text-xs font-extrabold text-white shadow-xs transition-transform hover:bg-[#15803D] active:scale-95"
        >
          <Share2 className="h-4 w-4" aria-hidden="true" />
          <span>{c.shareWhatsapp}</span>
        </a>

        <button
          type="button"
          onClick={() => void handleCopy()}
          className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-bold text-slate-700 hover:bg-slate-50 active:scale-95"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
              <span>{c.copied}</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{c.copyCode}</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}
