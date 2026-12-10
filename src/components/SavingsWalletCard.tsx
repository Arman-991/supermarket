import { ArrowUpRight, Clock, ShieldCheck, Wallet } from 'lucide-react';
import { formatIqd } from '../i18n/format';
import type { Language } from '../types/grocery';

interface SavingsWalletCardProps {
  language: Language;
  savedThisMonthIqd: number;
  walletBalanceIqd: number;
  pendingCashbackIqd: number;
  walletExpiresAtMs?: number | null;
  onUseOnNextOrder?: () => void;
  compact?: boolean;
}

const COPY = {
  ku: {
    title: 'بانکی کاش و پاشەکەوت',
    savedMonth: 'پاشەکەوتی ئەم مانگە',
    available: 'بانکی کاش ئامادەیە',
    pending: 'لە چاوەڕوانی گەیشتن',
    expiresIn: 'ماوەی بەسەرچوون:',
    days: 'ڕۆژ',
    cta: 'بەکارهێنان لە داواکاری داهاتوو',
    hint: 'تا ٢٠٪ لە کۆی داواکارییەکەت بە بانکی کاش بدە (کەمترین ١٠٬٠٠٠ د.ع)',
  },
  ar: {
    title: 'كاش بنك والتوفير الشهري',
    savedMonth: 'وفّرت هذا الشهر',
    available: 'رصيد كاش بنك المتاح',
    pending: 'قيد التوصيل',
    expiresIn: 'ينتهي خلال:',
    days: 'يوم',
    cta: 'استخدمه في طلبك القادم',
    hint: 'ادفع حتى 20% من طلبك برصيد كاش بنك (الحد الأدنى 10,000 د.ع)',
  },
  en: {
    title: 'Cash Bank & Savings',
    savedMonth: 'Saved this month',
    available: 'Cash Bank Available',
    pending: 'Pending delivery',
    expiresIn: 'Expires in:',
    days: 'days',
    cta: 'Use on Next Order',
    hint: 'Redeem up to 20% on orders ≥ 10,000 IQD',
  },
} as const;

export function SavingsWalletCard({
  language,
  savedThisMonthIqd,
  walletBalanceIqd,
  pendingCashbackIqd,
  walletExpiresAtMs,
  onUseOnNextOrder,
  compact = false,
}: SavingsWalletCardProps) {
  const c = COPY[language] ?? COPY.ku;
  const daysLeft =
    walletExpiresAtMs && walletBalanceIqd > 0
      ? Math.max(1, Math.ceil((walletExpiresAtMs - Date.now()) / (24 * 60 * 60 * 1000)))
      : null;

  return (
    <section
      data-testid="savings-wallet-card"
      className={`overflow-hidden rounded-2xl border border-emerald-200/80 bg-gradient-to-br from-[#064E3B] via-[#065F46] to-[#047857] text-white shadow-sm ${
        compact ? 'p-3.5' : 'p-4 sm:p-5'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/15">
            <Wallet className="h-4 w-4 text-emerald-200" aria-hidden="true" />
          </span>
          <h2 className="font-display text-sm font-extrabold tracking-tight text-white">
            {c.title}
          </h2>
        </div>

        {daysLeft !== null && (
          <span className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2 py-1 text-[11px] font-semibold text-emerald-100 tabular-nums">
            <Clock className="h-3 w-3" aria-hidden="true" />
            {c.expiresIn} {daysLeft} {c.days}
          </span>
        )}
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2 sm:gap-2.5">
        <div className="rounded-xl bg-white/10 p-2 backdrop-blur-xs sm:p-2.5">
          <p className="line-clamp-2 text-[10px] font-medium leading-tight text-emerald-100/90 sm:text-[11px]">
            {c.available}
          </p>
          <p
            data-testid="wallet-available-amount"
            className="mt-1 font-display text-sm font-extrabold text-white tabular-nums sm:text-lg"
          >
            {formatIqd(walletBalanceIqd, language)}
          </p>
        </div>

        <div className="rounded-xl bg-white/10 p-2 backdrop-blur-xs sm:p-2.5">
          <p className="line-clamp-2 text-[10px] font-medium leading-tight text-emerald-100/90 sm:text-[11px]">
            {c.savedMonth}
          </p>
          <p
            data-testid="wallet-month-savings"
            className="mt-1 font-display text-sm font-extrabold text-amber-200 tabular-nums sm:text-lg"
          >
            {formatIqd(savedThisMonthIqd, language)}
          </p>
        </div>

        <div className="rounded-xl bg-white/10 p-2 backdrop-blur-xs sm:p-2.5">
          <p className="line-clamp-2 text-[10px] font-medium leading-tight text-emerald-100/90 sm:text-[11px]">
            {c.pending}
          </p>
          <p className="mt-1 font-display text-sm font-bold text-emerald-100 tabular-nums sm:text-base">
            +{formatIqd(pendingCashbackIqd, language)}
          </p>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/15 pt-2.5">
        <p className="flex items-center gap-1.5 text-[11px] font-medium text-emerald-100/90">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-300" aria-hidden="true" />
          <span>{c.hint}</span>
        </p>

        {onUseOnNextOrder && (
          <button
            type="button"
            data-testid="wallet-use-next-order-btn"
            onClick={onUseOnNextOrder}
            className="inline-flex items-center gap-1 rounded-xl bg-white px-3 py-1.5 text-xs font-extrabold text-emerald-900 shadow-xs transition-transform hover:bg-emerald-50 active:scale-95"
          >
            <span>{c.cta}</span>
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>
    </section>
  );
}
