import { useMemo, useState } from 'react';
import {
  CalendarClock,
  Check,
  Copy,
  CreditCard,
  Lock,
  MessageCircle,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  TrendingUp,
  X,
} from 'lucide-react';
import { HighlightBadgeSvg } from './icons/BrandIcons';
import { formatIqd } from '../i18n/format';
import type {
  FlexSettingsConfig,
  Language,
  UserProfile,
} from '../types/grocery';
import {
  DEFAULT_FLEX_CONFIG,
  buildFlexDigitalConfirmWhatsAppUrl,
  evaluateUserFlexStatus,
  formatShortDueDate,
} from '../utils/flexBnpl';

interface FlexBalanceCardProps {
  language: Language;
  profile: UserProfile | null;
  deliveredOrderCount?: number;
  flexConfig?: FlexSettingsConfig;
  onPayFlexNextOrder?: () => void;
}

type DigitalProvider = 'FIB' | 'FastPay' | 'NassWallet';

const FLEX_CARD_COPY = {
  ku: {
    brandTitle: 'SupperMart Flex 70/30',
    subtitle: '٧٠٪ ئێستا بدە، ٣٠٪ لە ماوەی ٣٠ ڕۆژدا · ٠٪ سوود',
    balanceLabel: 'باڵانسی ماوەی فلێکس',
    zeroBalanceNote: 'هیچ باڵانسێکی قەرزارت نییە',
    creditLimitLabel: 'سنووری فلێکس',
    daysLeft: (n: number) => `${n} ڕۆژ ماوە بۆ پارەدان`,
    dueDatePrefix: 'کۆتا بەروار:',
    overdueBadge: (n: number) => `${n} ڕۆژ دواکەوتووە`,
    overdueTitle: 'باڵانسی فلێکس کاتی تەواو بووە (بێ هیچ سزای دواکەوتن)',
    overdueBody: (amt: string) =>
      `باڵانسی فلێکسەکەت (${amt}) لە داواکاری داهاتوو یان لە ڕێگەی FIB/FastPay پاکتاو بکە بۆ چالاککردنەوەی فلێکس و سوودەکانی Gold.`,
    bonusLabel: (amt: string) => `خەڵاتی پارەدان لە کاتی خۆیدا: +${amt} بانکی کاش`,
    upgradeProgress: (done: number, target: number, nextLimit: string) =>
      `${done}/${target} پارەدانی لە کاتی خۆیدا بۆ بەرزکردنەوەی سنوور بۆ ${nextLimit}`,
    upgradedBadge: (limit: string) => `سنووری بەرزکراو چالاکە (${limit})`,
    payNextOrderBtn: 'پارەدان لە داواکاری داهاتوو',
    payDigitalBtn: 'پارەدانی دیجیتاڵی ئێستا (FIB / FastPay)',
    lockedTitle: 'چالاککردنی SupperMart Flex 70/30',
    lockedVerify: 'ژمارەی واتساپەکەت لە خوارەوە پشتڕاست بکەوە بۆ چالاککردنی Flex 70/30.',
    lockedOrders: (n: number) =>
      `${n} داواکاری تەواوکردنی تر یان پلەی Gold بۆ چالاککردنی باڵانسی 70/30.`,
    unlockedReady: 'هەژمارەکەت ئامادەیە بۆ کڕین بە SupperMart Flex 70/30 لە کاتی داواکاریدا!',
    modalTitle: 'پاکتاوکردنی دیجیتاڵی فلێکس',
    modalSubtitle: 'بڕی باڵانسەکە بنێرە بۆ یەکێک لەم هەژمارانە و کۆدی داواکاری بنووسە:',
    amountDueLabel: 'بڕی داواکراو',
    refCodeLabel: 'کۆدی داواکاری (لە تێبینی ناردن بینووسە)',
    copyBtn: 'کۆپی',
    copiedBtn: 'کۆپی کرا',
    accountLabel: 'هەژمار / ژمارە',
    confirmWaBtn: 'پشتڕاستکردنەوەی ناردن لە واتساپ',
    closeLabel: 'داخستن',
  },
  ar: {
    brandTitle: 'SupperMart Flex 70/30',
    subtitle: 'ادفع 70% الآن و30% خلال 30 يوماً · 0% فوائد',
    balanceLabel: 'رصيد فليكس المستحق',
    zeroBalanceNote: 'لا يوجد أي رصيد مستحق حالياً',
    creditLimitLabel: 'الحد الائتماني لفليكس',
    daysLeft: (n: number) => `متبقي ${n} يوم للسداد`,
    dueDatePrefix: 'تاريخ الاستحقاق:',
    overdueBadge: (n: number) => `متأخر ${n} يوم`,
    overdueTitle: 'رصيد فليكس مستحق (بدون أي رسوم تأخير)',
    overdueBody: (amt: string) =>
      `سدد رصيد فليكس (${amt}) مع طلبك القادم أو عبر FIB/FastPay لإعادة تفعيل فليكس ومزايا Gold فوراً.`,
    bonusLabel: (amt: string) => `مكافأة السداد في الموعد: +${amt} كاش بنك`,
    upgradeProgress: (done: number, target: number, nextLimit: string) =>
      `${done}/${target} دفعات في الموعد لترقية حدك الائتماني إلى ${nextLimit}`,
    upgradedBadge: (limit: string) => `الحد المُرقّى مفعّل (${limit})`,
    payNextOrderBtn: 'السداد مع الطلب القادم',
    payDigitalBtn: 'الدفع الرقمي الآن (FIB / FastPay)',
    lockedTitle: 'افتح ميزة SupperMart Flex 70/30',
    lockedVerify: 'وثّق رقم واتساب في الأسفل لتفعيل ميزة الدفع 70/30.',
    lockedOrders: (n: number) =>
      `أكمل ${n} طلبات موثقة إضافية (أو فئة Gold) لفتح حد Flex 70/30.`,
    unlockedReady: 'حسابك مؤهل للشراء بميزة SupperMart Flex 70/30 عند إتمام الطلب!',
    modalTitle: 'تسوية رصيد فليكس رقمياً',
    modalSubtitle: 'حوّل المبلغ المستحق إلى أحد الحسابات التالية مع إدخال رمز المرجع:',
    amountDueLabel: 'المبلغ المستحق',
    refCodeLabel: 'رمز المرجع (أضفه في ملاحظة التحويل)',
    copyBtn: 'نسخ',
    copiedBtn: 'تم النسخ',
    accountLabel: 'الحساب / الرقم',
    confirmWaBtn: 'تأكيد التحويل عبر واتساب',
    closeLabel: 'إغلاق',
  },
  en: {
    brandTitle: 'SupperMart Flex 70/30',
    subtitle: 'Pay 70% Now, 30% in 30 Days · 0% Interest',
    balanceLabel: 'Flex Balance Owed',
    zeroBalanceNote: 'All clear — zero balance owed',
    creditLimitLabel: 'Flex Credit Limit',
    daysLeft: (n: number) => `${n} ${n === 1 ? 'day' : 'days'} left to pay`,
    dueDatePrefix: 'Due:',
    overdueBadge: (n: number) => `${n}d past due`,
    overdueTitle: 'Flex Balance Past Due (Zero Late Fees)',
    overdueBody: (amt: string) =>
      `Clear your ${amt} Flex balance on your next order or via FIB/FastPay to reactivate Flex & Gold perks.`,
    bonusLabel: (amt: string) => `On-Time Bonus: +${amt} Cash Bank`,
    upgradeProgress: (done: number, target: number, nextLimit: string) =>
      `${done}/${target} on-time repayments to auto-upgrade limit to ${nextLimit}`,
    upgradedBadge: (limit: string) => `Upgraded Limit Active (${limit})`,
    payNextOrderBtn: 'Pay on Next Order',
    payDigitalBtn: 'Pay Digital Now (FIB / FastPay / NassWallet)',
    lockedTitle: 'Unlock SupperMart Flex 70/30',
    lockedVerify: 'Verify your WhatsApp phone below to unlock SupperMart Flex 70/30.',
    lockedOrders: (n: number) =>
      `Complete ${n} more verified ${n === 1 ? 'order' : 'orders'} (or reach Gold) to unlock Flex 70/30.`,
    unlockedReady: 'Your account is unlocked — select SupperMart Flex 70/30 at checkout!',
    modalTitle: 'Pay Flex Balance Digitally',
    modalSubtitle: 'Transfer your balance to one of the official accounts below and include your reference code:',
    amountDueLabel: 'Amount to Transfer',
    refCodeLabel: 'Transfer Reference Code',
    copyBtn: 'Copy',
    copiedBtn: 'Copied',
    accountLabel: 'Official Account',
    confirmWaBtn: 'Confirm Transfer via WhatsApp',
    closeLabel: 'Close',
  },
} as const;

export function FlexBalanceCard({
  language,
  profile,
  deliveredOrderCount = 0,
  flexConfig = DEFAULT_FLEX_CONFIG,
  onPayFlexNextOrder,
}: FlexBalanceCardProps) {
  const [digitalModalOpen, setDigitalModalOpen] = useState(false);
  const [selectedProvider, setSelectedProvider] = useState<DigitalProvider>('FIB');
  const [copiedField, setCopiedField] = useState<'ref' | 'account' | null>(null);

  const status = useMemo(
    () => evaluateUserFlexStatus(profile, flexConfig, Date.now(), deliveredOrderCount),
    [deliveredOrderCount, flexConfig, profile]
  );

  if (!flexConfig.enabled) return null;

  const copy = FLEX_CARD_COPY[language] ?? FLEX_CARD_COPY.ku;

  const dueCountdownPct = useMemo(() => {
    if (status.flexBalanceOwed <= 0) return 0;
    if (status.flexOverdue) return 100;
    const totalDays = Math.max(1, flexConfig.dueDays);
    const left = Math.max(0, status.daysUntilDue ?? totalDays);
    return Math.min(100, Math.max(8, Math.round(((totalDays - left) / totalDays) * 100)));
  }, [flexConfig.dueDays, status.daysUntilDue, status.flexBalanceOwed, status.flexOverdue]);

  const activeProviderAccount =
    selectedProvider === 'FIB'
      ? flexConfig.fibAccount
      : selectedProvider === 'FastPay'
        ? flexConfig.fastPayAccount
        : flexConfig.nassWalletAccount;

  const handleCopy = async (text: string, field: 'ref' | 'account') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      window.setTimeout(() => setCopiedField((prev) => (prev === field ? null : prev)), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const waConfirmUrl = profile
    ? buildFlexDigitalConfirmWhatsAppUrl({
        user: profile,
        provider: selectedProvider,
        config: flexConfig,
        lang: language,
      })
    : '#';

  return (
    <>
      <section
        data-testid="profile-flex-balance-card"
        className="overflow-hidden rounded-2xl border border-[#DCE5DE] bg-white shadow-2xs"
      >
        {/* Top Accent Header */}
        <div
          className={`flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 ${
            status.flexOverdue
              ? 'bg-gradient-to-r from-amber-50 to-white border-b border-amber-200'
              : 'bg-gradient-to-r from-[#2E6F40] to-[#166534] text-white'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <div
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                status.flexOverdue
                  ? 'bg-amber-100 text-amber-800'
                  : 'bg-white/15 text-white'
              }`}
            >
              {status.flexEligible || status.flexBalanceOwed > 0 ? (
                <CreditCard className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Lock className="h-4 w-4" aria-hidden="true" />
              )}
            </div>
            <div>
              <h2
                className={`font-display text-sm font-extrabold tracking-tight ${
                  status.flexOverdue ? 'text-amber-950' : 'text-white'
                }`}
              >
                {copy.brandTitle}
              </h2>
              <p
                className={`text-[11px] font-medium ${
                  status.flexOverdue ? 'text-amber-800' : 'text-emerald-100'
                }`}
              >
                {copy.subtitle}
              </p>
            </div>
          </div>

          <span
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-extrabold tabular-nums ${
              status.flexOverdue
                ? 'bg-amber-200/80 text-amber-950'
                : 'bg-[#F59E0B] text-slate-950'
            }`}
          >
            <HighlightBadgeSvg className="h-3 w-3 shrink-0" />
            <span>
              +{formatIqd(flexConfig.repaymentBonusIqd, language)}
            </span>
          </span>
        </div>

        <div className="space-y-4 p-5">
          {/* Soft Overdue Polite Banner (Zero Late Fees) */}
          {status.flexOverdue && (
            <div
              data-testid="profile-flex-overdue-banner"
              className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-start"
            >
              <div className="flex items-start gap-2.5">
                <CalendarClock
                  className="mt-0.5 h-4 w-4 shrink-0 text-amber-700"
                  aria-hidden="true"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-extrabold text-amber-950">
                    {copy.overdueTitle}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-amber-900">
                    {copy.overdueBody(formatIqd(status.flexBalanceOwed, language))}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Active Balance + Credit Limit Stats */}
          {status.flexEligible || status.flexBalanceOwed > 0 ? (
            <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200/80 bg-[#F8FAFC] p-3.5">
                  <p className="text-[11px] font-bold text-slate-500">
                    {copy.balanceLabel}
                  </p>
                  <p
                    data-testid="profile-flex-balance-owed"
                    className={`mt-1 font-display text-xl font-black tabular-nums ${
                      status.flexOverdue
                        ? 'text-amber-700'
                        : status.flexBalanceOwed > 0
                          ? 'text-slate-900'
                          : 'text-[#2E6F40]'
                    }`}
                  >
                    {formatIqd(status.flexBalanceOwed, language)}
                  </p>
                  <p className="mt-1 text-[11px] font-semibold text-slate-500">
                    {status.flexBalanceOwed > 0
                      ? `${copy.dueDatePrefix} ${formatShortDueDate(status.flexDueDate, language)}`
                      : copy.zeroBalanceNote}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200/80 bg-[#F8FAFC] p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-bold text-slate-500">
                      {copy.creditLimitLabel}
                    </p>
                    <span className="font-mono text-[10px] font-bold text-slate-500">
                      {status.referenceCode}
                    </span>
                  </div>
                  <p className="mt-1 font-display text-base font-extrabold text-slate-900 tabular-nums">
                    {formatIqd(status.flexBalanceOwed, language)}{' '}
                    <span className="text-xs font-semibold text-slate-500">
                      / {formatIqd(status.flexCreditLimit, language)}
                    </span>
                  </p>
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        status.flexOverdue ? 'bg-[#F59E0B]' : 'bg-[#2E6F40]'
                      }`}
                      style={{ width: `${Math.max(status.flexBalanceOwed > 0 ? 6 : 0, status.creditUsedPct)}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* Countdown Progress Bar when Balance > 0 */}
              {status.flexBalanceOwed > 0 && (
                <div className="rounded-xl border border-slate-200/80 bg-white p-3.5">
                  <div className="flex items-center justify-between gap-2 text-xs font-extrabold">
                    <span
                      className={
                        status.flexOverdue
                          ? 'text-amber-800'
                          : status.dueSoon
                            ? 'text-amber-700'
                            : 'text-[#2E6F40]'
                      }
                    >
                      {status.flexOverdue
                        ? copy.overdueBadge(status.daysOverdue)
                        : copy.daysLeft(status.daysUntilDue ?? flexConfig.dueDays)}
                    </span>
                    <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
                      {copy.dueDatePrefix} {formatShortDueDate(status.flexDueDate, language)}
                    </span>
                  </div>
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        status.flexOverdue || status.dueSoon
                          ? 'bg-[#F59E0B]'
                          : 'bg-[#2E6F40]'
                      }`}
                      style={{ width: `${dueCountdownPct}%` }}
                    />
                  </div>
                </div>
              )}

              {/* On-Time Bonus & Limit Auto-Upgrade Indicator */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200/80 bg-emerald-50/70 px-3.5 py-2.5 text-xs">
                <span className="inline-flex items-center gap-1.5 font-bold text-emerald-950">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-[#2E6F40]" aria-hidden="true" />
                  <span>
                    {copy.bonusLabel(formatIqd(flexConfig.repaymentBonusIqd, language))}
                  </span>
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-800 tabular-nums">
                  <TrendingUp className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    {status.isUpgradedLimit
                      ? copy.upgradedBadge(formatIqd(status.flexCreditLimit, language))
                      : copy.upgradeProgress(
                          status.flexOnTimeRepayments,
                          flexConfig.repaymentsForUpgrade,
                          formatIqd(flexConfig.upgradedLimitIqd, language)
                        )}
                  </span>
                </span>
              </div>

              {/* Zero-Trip Settlement Action Buttons when Balance > 0 */}
              {status.flexBalanceOwed > 0 ? (
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <button
                    type="button"
                    data-testid="flex-pay-next-order-btn"
                    onClick={() => onPayFlexNextOrder?.()}
                    className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#2E6F40] px-4 text-xs font-extrabold text-white shadow-2xs transition-colors hover:bg-[#166534] active:scale-[0.98]"
                  >
                    <ShoppingBag className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{copy.payNextOrderBtn}</span>
                  </button>

                  <button
                    type="button"
                    data-testid="flex-pay-digital-btn"
                    onClick={() => setDigitalModalOpen(true)}
                    className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 text-xs font-extrabold text-amber-950 transition-colors hover:bg-amber-100 active:scale-[0.98]"
                  >
                    <Smartphone className="h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
                    <span>{copy.payDigitalBtn}</span>
                  </button>
                </div>
              ) : (
                <p className="text-xs font-semibold text-emerald-800">
                  {copy.unlockedReady}
                </p>
              )}
            </>
          ) : (
            /* Locked Progress State */
            <div className="space-y-3" data-testid="profile-flex-locked-state">
              <div className="flex items-start gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
                  <Lock className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-extrabold text-slate-900">
                    {copy.lockedTitle}
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                    {status.lockReason === 'unverified'
                      ? copy.lockedVerify
                      : copy.lockedOrders(status.ordersRemainingToUnlock)}
                  </p>
                </div>
              </div>

              <div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-[#2E6F40] transition-all duration-300"
                    style={{ width: `${Math.max(8, status.unlockProgressPct)}%` }}
                  />
                </div>
                <div className="mt-1.5 flex items-center justify-between text-[11px] font-bold text-slate-500 tabular-nums">
                  <span>
                    {Math.min(status.completedPaidOrders, flexConfig.minVerifiedOrders)} /{' '}
                    {flexConfig.minVerifiedOrders}
                  </span>
                  <span>
                    {copy.bonusLabel(formatIqd(flexConfig.repaymentBonusIqd, language))}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Digital Settlement Modal (FIB / FastPay / NassWallet) */}
      {digitalModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={copy.modalTitle}
          onClick={() => setDigitalModalOpen(false)}
        >
          <div
            className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <h3 className="font-display text-base font-extrabold text-slate-900">
                  {copy.modalTitle}
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">{copy.modalSubtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => setDigitalModalOpen(false)}
                aria-label={copy.closeLabel}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-4 p-5">
              {/* Amount Due */}
              <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3">
                <span className="text-xs font-bold text-emerald-900">
                  {copy.amountDueLabel}
                </span>
                <span className="font-display text-lg font-black text-[#2E6F40] tabular-nums">
                  {formatIqd(status.flexBalanceOwed, language)}
                </span>
              </div>

              {/* Provider Selector */}
              <div className="grid grid-cols-3 gap-2">
                {(['FIB', 'FastPay', 'NassWallet'] as DigitalProvider[]).map((provider) => {
                  const active = selectedProvider === provider;
                  return (
                    <button
                      key={provider}
                      type="button"
                      onClick={() => setSelectedProvider(provider)}
                      className={`min-h-[42px] rounded-xl border text-xs font-extrabold transition-colors ${
                        active
                          ? 'border-[#2E6F40] bg-emerald-50 text-[#2E6F40]'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {provider}
                    </button>
                  );
                })}
              </div>

              {/* Selected Account Box */}
              <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-slate-500">
                    {copy.accountLabel} ({selectedProvider})
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopy(activeProviderAccount, 'account')}
                    className="inline-flex items-center gap-1 rounded-lg bg-white px-2 py-1 text-[11px] font-bold text-slate-700 shadow-2xs ring-1 ring-slate-200 hover:bg-slate-50"
                  >
                    {copiedField === 'account' ? (
                      <>
                        <Check className="h-3 w-3 text-[#2E6F40]" aria-hidden="true" />
                        <span>{copy.copiedBtn}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" aria-hidden="true" />
                        <span>{copy.copyBtn}</span>
                      </>
                    )}
                  </button>
                </div>
                <p
                  dir="ltr"
                  className="mt-1.5 text-start font-mono text-sm font-bold text-slate-900"
                >
                  {activeProviderAccount}
                </p>
              </div>

              {/* Copyable FLEX-[UserID] Reference Code */}
              <div className="rounded-xl border border-amber-300 bg-amber-50/80 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-amber-900">
                    {copy.refCodeLabel}
                  </span>
                  <button
                    type="button"
                    data-testid="flex-copy-ref-btn"
                    onClick={() => void handleCopy(status.referenceCode, 'ref')}
                    className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[11px] font-extrabold text-amber-900 shadow-2xs ring-1 ring-amber-300 hover:bg-amber-50"
                  >
                    {copiedField === 'ref' ? (
                      <>
                        <Check className="h-3 w-3 text-[#2E6F40]" aria-hidden="true" />
                        <span>{copy.copiedBtn}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" aria-hidden="true" />
                        <span>{copy.copyBtn}</span>
                      </>
                    )}
                  </button>
                </div>
                <p
                  dir="ltr"
                  data-testid="flex-reference-code"
                  className="mt-1.5 text-start font-mono text-base font-black tracking-wider text-amber-950"
                >
                  {status.referenceCode}
                </p>
              </div>

              {/* Confirm Transfer via WhatsApp CTA */}
              <a
                href={waConfirmUrl}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="flex-confirm-whatsapp-link"
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#1FA855] px-4 text-sm font-extrabold text-white shadow-sm transition-colors hover:bg-[#189148]"
              >
                <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{copy.confirmWaBtn}</span>
              </a>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
