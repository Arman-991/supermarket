import { useState } from 'react';
import { Check, Copy, Gift, Link2, Share2 } from 'lucide-react';
import { formatIqd } from '../i18n/format';
import type { Language } from '../types/grocery';
import {
  REFERRAL_DISCOUNT_IQD,
  REFERRAL_MIN_ORDER_IQD,
  REFERRAL_REWARD_IQD,
  buildReferralInviteWhatsAppUrl,
  extractFirstName,
} from '../utils/viralGrowthEngine';

export interface ReferralStatsSummary {
  friendsJoined: number;
  pendingCreditsIqd: number;
  totalEarnedIqd: number;
}

interface ReferralShareButtonProps {
  language: Language;
  referralCode: string;
  firstName?: string | null;
  bonusIqd?: number;
  stats?: ReferralStatsSummary | null;
  compact?: boolean;
}

const COPY = {
  ku: {
    eyebrow: 'هاوڕێکانت بانگهێشت بکە و قازانج بکە',
    title: '٣٬٠٠٠ د.ع بدە، ٣٬٠٠٠ د.ع وەربگرە',
    subtitle:
      'هاوڕێکەت ٣٬٠٠٠ د.ع داشکاندنی خێرا وەردەگرێت لە یەکەم داواکاری (٢٠٬٠٠٠+ د.ع) — لەگەڵ گەیشتنی داواکارییەکە، ٣٬٠٠٠ د.ع دەچێتە سەر بانکی کاشەکەت.',
    codeLabel: 'کۆدی کەسیت',
    friendsJoined: 'هاوڕێیانی بەشداربوو',
    pendingCredits: 'چاوەڕوانی گەیشتن',
    totalEarned: 'کۆی قازانجکراو',
    shareWhatsapp: 'ناردن لە واتساپ',
    copyCode: 'کۆپیکردنی کۆد',
    copyLink: 'کۆپیکردنی لینک',
    copiedCode: 'کۆد کۆپیکرا!',
    copiedLink: 'لینک کۆپیکرا!',
  },
  ar: {
    eyebrow: 'ادعُ أصدقاءك واربح',
    title: 'أهدِ 3,000 د.ع، واحصل على 3,000 د.ع',
    subtitle:
      'يحصل صديقك على خصم فوري 3,000 د.ع على أول طلب (20,000+ د.ع) — وعند توصيل طلبه يُضاف 3,000 د.ع مباشرة إلى كاش بنك الخاص بك.',
    codeLabel: 'كود الدعوة الخاص بك',
    friendsJoined: 'الأصدقاء المنضمون',
    pendingCredits: 'رصيد قيد التوصيل',
    totalEarned: 'إجمالي الأرباح',
    shareWhatsapp: 'مشاركة عبر واتساب',
    copyCode: 'نسخ الكود',
    copyLink: 'نسخ رابط الدعوة',
    copiedCode: 'تم نسخ الكود!',
    copiedLink: 'تم نسخ الرابط!',
  },
  en: {
    eyebrow: 'Invite Friends & Earn',
    title: 'Give 3,000 IQD, Get 3,000 IQD',
    subtitle:
      'Your friend unlocks 3,000 IQD off their first order (20,000+ IQD). As soon as it is delivered, 3,000 IQD lands in your Cash Bank.',
    codeLabel: 'Your Personal Code',
    friendsJoined: 'Friends Joined',
    pendingCredits: 'Pending Credits',
    totalEarned: 'Total Earned',
    shareWhatsapp: 'Share on WhatsApp',
    copyCode: 'Copy Code',
    copyLink: 'Copy Invite Link',
    copiedCode: 'Code Copied!',
    copiedLink: 'Link Copied!',
  },
} as const;

export function ReferralShareButton({
  language,
  referralCode,
  firstName,
  stats = null,
  compact = false,
}: ReferralShareButtonProps) {
  const c = COPY[language] ?? COPY.ku;
  const [copiedTarget, setCopiedTarget] = useState<'code' | 'link' | null>(null);

  const cleanCode = (referralCode || 'SUPPER10').trim().toUpperCase();
  const origin =
    typeof window !== 'undefined'
      ? window.location.origin
      : 'https://supermarket-bxpf.netlify.app';
  const inviteLink = `${origin.replace(/\/$/, '')}/?ref=${encodeURIComponent(cleanCode)}`;
  const whatsappHref = buildReferralInviteWhatsAppUrl({
    code: cleanCode,
    firstName: extractFirstName(firstName),
    origin,
    lang: language,
  });

  const handleCopy = async (target: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(target === 'code' ? cleanCode : inviteLink);
      setCopiedTarget(target);
      setTimeout(() => {
        setCopiedTarget((prev) => (prev === target ? null : prev));
      }, 2200);
    } catch {
      // ignore clipboard restrictions in restricted contexts
    }
  };

  return (
    <section
      data-testid="referral-share-card"
      data-referral-discount={REFERRAL_DISCOUNT_IQD}
      data-referral-reward={REFERRAL_REWARD_IQD}
      data-referral-min-order={REFERRAL_MIN_ORDER_IQD}
      className={`rounded-2xl border border-[#CBE7D5] bg-gradient-to-br from-[#F2FBF5] via-white to-[#FFFBEB]/70 shadow-2xs ${
        compact ? 'p-3.5' : 'p-5'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#2E6F40]">
            <Gift className="h-3.5 w-3.5 shrink-0 text-[#F59E0B]" aria-hidden="true" />
            <span>{c.eyebrow}</span>
          </p>
          <h3
            className={`mt-1 font-display font-extrabold tracking-tight text-slate-900 ${
              compact ? 'text-sm' : 'text-base sm:text-lg'
            }`}
          >
            {c.title}
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-slate-600">{c.subtitle}</p>
        </div>

        <div className="shrink-0 rounded-xl border border-[#BCE0CA] bg-white px-3 py-2 text-center shadow-2xs">
          <p className="text-[10px] font-semibold text-slate-500">{c.codeLabel}</p>
          <p
            data-testid="referral-personal-code"
            dir="ltr"
            className="mt-0.5 font-mono text-sm font-extrabold tracking-wider text-[#2E6F40]"
          >
            {cleanCode}
          </p>
        </div>
      </div>

      {/* Live Referral Stats Strip */}
      {!compact && stats && (
        <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl border border-slate-200/80 bg-white/90 p-2.5 text-center">
          <div>
            <p className="text-[10px] font-semibold text-slate-500">{c.friendsJoined}</p>
            <p
              data-testid="referral-stat-joined"
              className="mt-0.5 font-display text-sm font-extrabold text-slate-900 tabular-nums"
            >
              {stats.friendsJoined}
            </p>
          </div>
          <div className="border-x border-slate-200/80 px-1">
            <p className="text-[10px] font-semibold text-slate-500">{c.pendingCredits}</p>
            <p
              data-testid="referral-stat-pending"
              className="mt-0.5 font-display text-sm font-extrabold text-amber-700 tabular-nums"
            >
              {formatIqd(stats.pendingCreditsIqd, language)}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-semibold text-slate-500">{c.totalEarned}</p>
            <p
              data-testid="referral-stat-earned"
              className="mt-0.5 font-display text-sm font-extrabold text-[#2E6F40] tabular-nums"
            >
              {formatIqd(stats.totalEarnedIqd, language)}
            </p>
          </div>
        </div>
      )}

      {/* Primary WhatsApp Share + Copy Code + Copy Link */}
      <div className="mt-3.5 space-y-2">
        <a
          href={whatsappHref}
          target="_blank"
          rel="noopener noreferrer"
          data-testid="referral-whatsapp-btn"
          className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#2E6F40] px-4 text-xs font-extrabold text-white shadow-xs transition-transform hover:bg-[#166534] active:scale-[0.98]"
        >
          <Share2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{c.shareWhatsapp}</span>
        </a>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            data-testid="referral-copy-code-btn"
            onClick={() => void handleCopy('code')}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-50 active:scale-[0.98]"
          >
            {copiedTarget === 'code' ? (
              <>
                <Check className="h-3.5 w-3.5 shrink-0 text-[#2E6F40]" aria-hidden="true" />
                <span className="text-[#2E6F40]">{c.copiedCode}</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden="true" />
                <span>{c.copyCode}</span>
              </>
            )}
          </button>

          <button
            type="button"
            data-testid="referral-copy-link-btn"
            onClick={() => void handleCopy('link')}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-50 active:scale-[0.98]"
          >
            {copiedTarget === 'link' ? (
              <>
                <Check className="h-3.5 w-3.5 shrink-0 text-[#2E6F40]" aria-hidden="true" />
                <span className="text-[#2E6F40]">{c.copiedLink}</span>
              </>
            ) : (
              <>
                <Link2 className="h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden="true" />
                <span>{c.copyLink}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </section>
  );
}

export const InviteFriendsCard = ReferralShareButton;
