import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  ChevronDown,
  ChevronUp,
  Clock,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { formatIqd } from '../i18n/format';
import type { CashBankEntrySource, Language, WalletLedgerEntry } from '../types/grocery';
import { getActiveWalletSummary } from '../utils/clubEngine';

interface SavingsWalletCardProps {
  language: Language;
  savedThisMonthIqd: number;
  walletBalanceIqd: number;
  pendingCashbackIqd: number;
  walletExpiresAtMs?: number | null;
  walletEntries?: WalletLedgerEntry[];
  onUseOnNextOrder?: () => void;
  compact?: boolean;
}

const SOURCE_LABELS: Record<Language, Record<CashBankEntrySource, string>> = {
  en: {
    cashback: 'Order Cashback (180d)',
    signup: 'Founding / Signup Bonus (30d)',
    referral: 'Referral Bonus (30d)',
    story: 'Story Promo (30d)',
    bnpl_bonus: 'Flex On-Time Bonus (30d)',
    salary_bonus: 'Salary-Week Bonus (30d)',
    admin: 'SupperMart Credit',
  },
  ku: {
    cashback: 'کاشباکی داواکاری (١٨٠ ڕۆژ)',
    signup: 'بۆنەسی بەشداربوون (٣٠ ڕۆژ)',
    referral: 'بۆنەسی بانگهێشت (٣٠ ڕۆژ)',
    story: 'بۆنەسی ستۆری (٣٠ ڕۆژ)',
    bnpl_bonus: 'بۆنەسی فلێکس (٣٠ ڕۆژ)',
    salary_bonus: 'بۆنەسی حەفتەی مووچە (٣٠ ڕۆژ)',
    admin: 'باڵانسی سۆپەرمارت',
  },
  ar: {
    cashback: 'كاش باك الطلبات (180 يوماً)',
    signup: 'مكافأة التسجيل (30 يوماً)',
    referral: 'مكافأة الإحالة (30 يوماً)',
    story: 'مكافأة الستوري (30 يوماً)',
    bnpl_bonus: 'مكافأة فليكس بالموعد (30 يوماً)',
    salary_bonus: 'مكافأة أسبوع الراتب (30 يوماً)',
    admin: 'رصيد سوبـرمارت',
  },
};

const COPY = {
  ku: {
    title: 'بانکی کاش و پاشەکەوت',
    savedMonth: 'پاشەکەوتی ئەم مانگە',
    available: 'بانکی کاش ئامادەیە',
    pending: 'لە چاوەڕوانی گەیشتن',
    expiresIn: 'کۆنترین بۆنەس:',
    days: 'ڕۆژ',
    cta: 'بەکارهێنان لە داواکاری داهاتوو',
    hint: 'کۆنترین بۆنەس یەکەم جار بەکاردەهێنرێت (FIFO)',
    ledgerToggle: 'وردەکاری FIFO ({count})',
    leftShort: '{days} ڕۆژ ماوە',
  },
  ar: {
    title: 'كاش بنك والتوفير الشهري',
    savedMonth: 'وفّرت هذا الشهر',
    available: 'رصيد كاش بنك المتاح',
    pending: 'قيد التوصيل',
    expiresIn: 'أقرب انتهاء:',
    days: 'يوم',
    cta: 'استخدمه في طلبك القادم',
    hint: 'يُخصم الأقدم انتهاءً أولاً تلقائياً (FIFO)',
    ledgerToggle: 'سجل الصلاحية ({count})',
    leftShort: 'متبقي {days} يوم',
  },
  en: {
    title: 'Cash Bank & Savings',
    savedMonth: 'Saved this month',
    available: 'Cash Bank Available',
    pending: 'Pending delivery',
    expiresIn: 'Oldest expires in:',
    days: 'days',
    cta: 'Use on Next Order',
    hint: 'Soonest-expiring credits are spent first automatically (FIFO)',
    ledgerToggle: 'FIFO Breakdown ({count})',
    leftShort: '{days}d left',
  },
} as const;

export function SavingsWalletCard({
  language,
  savedThisMonthIqd,
  walletBalanceIqd,
  pendingCashbackIqd,
  walletExpiresAtMs,
  walletEntries,
  onUseOnNextOrder,
  compact = false,
}: SavingsWalletCardProps) {
  const c = COPY[language] ?? COPY.ku;
  const sourceLabels = SOURCE_LABELS[language] ?? SOURCE_LABELS.en;
  const [showLedger, setShowLedger] = useState(false);

  const fifoSummary = useMemo(() => {
    if (Array.isArray(walletEntries) && walletEntries.length > 0) {
      return getActiveWalletSummary({
        walletEntries,
        walletBalance: walletBalanceIqd,
        walletExpiresAtMs,
      });
    }
    return null;
  }, [walletEntries, walletBalanceIqd, walletExpiresAtMs]);

  const displayedBalance =
    fifoSummary !== null ? fifoSummary.availableBalanceIqd : walletBalanceIqd;

  const daysLeft =
    fifoSummary?.oldestExpiresInDays ??
    (walletExpiresAtMs && displayedBalance > 0
      ? Math.max(1, Math.ceil((walletExpiresAtMs - Date.now()) / (24 * 60 * 60 * 1000)))
      : null);

  const isExpiringSoon = daysLeft !== null && daysLeft <= 7;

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

        {daysLeft !== null && displayedBalance > 0 && (
          <span
            className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold tabular-nums ${
              isExpiringSoon
                ? 'border border-amber-300/60 bg-amber-400/25 text-amber-100'
                : 'bg-white/10 text-emerald-100'
            }`}
          >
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
            {formatIqd(displayedBalance, language)}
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

      {/* Collapsible FIFO Expiry Ledger */}
      {fifoSummary && fifoSummary.activeEntries.length > 0 && (
        <div className="mt-2.5">
          <button
            type="button"
            onClick={() => setShowLedger((prev) => !prev)}
            className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-bold text-emerald-100 transition hover:bg-white/15"
          >
            <span>
              {c.ledgerToggle.replace('{count}', String(fifoSummary.activeEntries.length))}
            </span>
            {showLedger ? (
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>

          {showLedger && (
            <div className="mt-2 space-y-1.5 rounded-xl bg-black/20 p-2.5">
              {fifoSummary.activeEntries.map((entry) => {
                const entryDays = Math.max(
                  1,
                  Math.ceil((Date.parse(entry.expiresAt) - Date.now()) / (24 * 60 * 60 * 1000))
                );
                return (
                  <div
                    key={entry.id}
                    className="flex items-center justify-between gap-2 text-[11px]"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-bold text-white">
                        {sourceLabels[entry.source] || entry.source}
                      </p>
                      {entry.description && (
                        <p className="truncate text-[10px] text-emerald-200/80">
                          {entry.description}
                        </p>
                      )}
                    </div>
                    <div className="shrink-0 text-end tabular-nums">
                      <p className="font-extrabold text-amber-200">
                        {formatIqd(entry.remaining, language)}
                      </p>
                      <p
                        className={`text-[10px] font-semibold ${
                          entryDays <= 7 ? 'text-amber-300' : 'text-emerald-200/80'
                        }`}
                      >
                        {c.leftShort.replace('{days}', String(entryDays))}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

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
