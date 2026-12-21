import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  CreditCard,
  Loader2,
  MessageCircle,
  RefreshCw,
  Save,
  Search,
  Settings2,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { formatIqd, getNameByLang } from '../../i18n/format';
import { markUserFlexRepaidAdmin } from '../../services/flexFirestoreService';
import type { AdminActor } from '../services/adminFirestoreService';
import type {
  Category,
  FlexSettingsConfig,
  Language,
  UserProfile,
} from '../../types/grocery';
import {
  buildFlexReferenceCode,
  buildFlexWhatsAppReminder,
  computeFlexAdminKpis,
  evaluateUserFlexStatus,
  formatShortDueDate,
  normalizeFlexConfig,
} from '../../utils/flexBnpl';

interface FlexReceivablesTabProps {
  actor: AdminActor;
  language: Language;
  users: UserProfile[];
  categories: Category[];
  flexConfig: FlexSettingsConfig;
  loading?: boolean;
  onSaveConfig: (config: FlexSettingsConfig) => Promise<void>;
  onRefresh: () => Promise<void>;
  onToast?: (msg: string) => void;
}

type DebtorFilter = 'active' | 'due_soon' | 'overdue' | 'all_eligible';

interface FlexAdminCopy {
  title: string;
  subtitle: string;
  refreshBtn: string;
  settingsToggle: string;
  kpiTotalReceivables: string;
  kpiActiveAccounts: string;
  kpiDueSoon: string;
  kpiDueSoonSub: string;
  kpiOverdue: string;
  kpiOverdueSub: string;
  kpiOnTimeRate: string;
  kpiOnTimeSub: string;
  filterActive: string;
  filterDueSoon: string;
  filterOverdue: string;
  filterEligible: string;
  searchPlaceholder: string;
  reminderLangLabel: string;
  emptyDebtors: string;
  refCodeLabel: string;
  balanceOwedLabel: string;
  creditLimitLabel: string;
  dueDateLabel: string;
  daysLeftLabel: string;
  dueTodayLabel: string;
  daysOverdueLabel: string;
  softLockBadge: string;
  onTimeCountLabel: string;
  btnDay25Reminder: string;
  btnDay30Overdue: string;
  btnMarkRepaid: string;
  markingRepaid: string;
  confirmMarkRepaid: string;
  cancelBtn: string;
  repaidToastOnTime: string;
  repaidToastLate: string;
  repaidToastUpgraded: string;
  settingsTitle: string;
  settingsSubtitle: string;
  enabledLabel: string;
  starterLimitLabel: string;
  upgradedLimitLabel: string;
  repaymentsForUpgradeLabel: string;
  minVerifiedOrdersLabel: string;
  onTimeBonusLabel: string;
  repaymentDaysLabel: string;
  fibAccountLabel: string;
  fastPayAccountLabel: string;
  nassWalletAccountLabel: string;
  whatsappConfirmLabel: string;
  excludedCategoriesLabel: string;
  excludedCustomTagsLabel: string;
  excludedCustomTagsHint: string;
  saveConfigBtn: string;
  savingConfigBtn: string;
  savedConfigToast: string;
  noDebtBadge: string;
}

const COPY: Record<Language, FlexAdminCopy> = {
  en: {
    title: 'SupperMart Flex 70/30 Receivables',
    subtitle: 'Track active 30% BNPL tabs, send Day 25 & Day 30 WhatsApp reminders, reconcile digital transfers, and tune credit guardrails.',
    refreshBtn: 'Refresh',
    settingsToggle: 'Flex Rules & Accounts',
    kpiTotalReceivables: 'Total Active Receivables',
    kpiActiveAccounts: '{n} active tabs',
    kpiDueSoon: 'Due Within 5 Days (Day 25+)',
    kpiDueSoonSub: '{n} customers due soon',
    kpiOverdue: 'Overdue (Day 30+)',
    kpiOverdueSub: '{n} Soft Overdue Lock',
    kpiOnTimeRate: 'On-Time Repayment Rate',
    kpiOnTimeSub: '{onTime} on-time · {late} late',
    filterActive: 'Active Tabs',
    filterDueSoon: 'Due Soon (Day 25–30)',
    filterOverdue: 'Overdue (30+)',
    filterEligible: 'Eligible / Repaid',
    searchPlaceholder: 'Search customer name, phone, or FLEX code…',
    reminderLangLabel: 'Reminder language:',
    emptyDebtors: 'No customer Flex records match this filter.',
    refCodeLabel: 'Transfer Ref',
    balanceOwedLabel: 'Unpaid 30% Tab',
    creditLimitLabel: 'Credit Limit',
    dueDateLabel: 'Due Date',
    daysLeftLabel: '{n}d left',
    dueTodayLabel: 'Due today',
    daysOverdueLabel: '{n}d overdue',
    softLockBadge: 'Soft Overdue Lock',
    onTimeCountLabel: '{n} on-time repaid',
    btnDay25Reminder: 'Day 25 Friendly',
    btnDay30Overdue: 'Day 30 Overdue',
    btnMarkRepaid: 'Mark Repaid',
    markingRepaid: 'Updating…',
    confirmMarkRepaid: 'Confirm full settlement?',
    cancelBtn: 'Cancel',
    repaidToastOnTime: 'Marked {name} repaid ({amount}). Awarded +{bonus} Cash Bank on-time bonus.',
    repaidToastLate: 'Marked {name} repaid ({amount}). Soft Overdue Lock cleared.',
    repaidToastUpgraded: ' Credit limit upgraded to {limit}!',
    settingsTitle: 'Flex 70/30 Guardrails & Digital Accounts',
    settingsSubtitle: 'Changes sync immediately to Customer Checkout, Profile, and Driver screens.',
    enabledLabel: 'Enable SupperMart Flex 70/30 at checkout',
    starterLimitLabel: 'Starter Credit Limit (IQD)',
    upgradedLimitLabel: 'Upgraded Credit Limit (IQD)',
    repaymentsForUpgradeLabel: 'On-Time Repayments to Upgrade',
    minVerifiedOrdersLabel: 'Min Verified Paid Orders to Unlock',
    onTimeBonusLabel: 'On-Time Cash Bank Bonus (IQD)',
    repaymentDaysLabel: 'Repayment Window (Days)',
    fibAccountLabel: 'FIB Official Account',
    fastPayAccountLabel: 'FastPay Official Account',
    nassWalletAccountLabel: 'NassWallet Official Account',
    whatsappConfirmLabel: 'WhatsApp Transfer Verification Number',
    excludedCategoriesLabel: 'Excluded Categories (100% Upfront Only)',
    excludedCustomTagsLabel: 'Extra Excluded Category Keys (comma-separated)',
    excludedCustomTagsHint: 'Defaults include topup-cards, cigarettes, wholesale-baby-formula.',
    saveConfigBtn: 'Save Flex Settings',
    savingConfigBtn: 'Saving…',
    savedConfigToast: 'Flex 70/30 settings saved.',
    noDebtBadge: '0 IQD Owed',
  },
  ku: {
    title: 'قەرزەکانی سوپەرمارت فلێکس 70/30',
    subtitle: 'چاودێریکردنی حیسابە چالاکەکانی ٣٠٪، ناردنی بیرخستنەوەی ڕۆژی ٢٥ و ٣٠ لە واتساپ، پاکتاوکردن، و ڕێکخستنی سنوورەکان.',
    refreshBtn: 'نوێکردنەوە',
    settingsToggle: 'یاسا و هەژمارەکانی فلێکس',
    kpiTotalReceivables: 'کۆی قەرزی چالاک',
    kpiActiveAccounts: '{n} حیسابی چالاک',
    kpiDueSoon: 'نزیک لە وادە (ڕۆژی ٢٥+)',
    kpiDueSoonSub: '{n} کڕیار لە ٥ ڕۆژدا وادەیانە',
    kpiOverdue: 'دواکەوتوو (ڕۆژی ٣٠+)',
    kpiOverdueSub: '{n} لە قفڵی نەرم دان',
    kpiOnTimeRate: 'ڕێژەی دانەوە لە کاتی خۆیدا',
    kpiOnTimeSub: '{onTime} لە کاتی خۆیدا · {late} دواکەوتوو',
    filterActive: 'حیسابە چالاکەکان',
    filterDueSoon: 'نزیک لە وادە (٢٥–٣٠)',
    filterOverdue: 'دواکەوتوو (+٣٠)',
    filterEligible: 'شیاو / پاکتاوکراو',
    searchPlaceholder: 'گەڕان بە ناو، ژمارە مۆبایل، یان کۆدی FLEX…',
    reminderLangLabel: 'زمانی بیرخستنەوە:',
    emptyDebtors: 'هیچ تۆمارێکی فلێکس لەم فلتەرەدا نییە.',
    refCodeLabel: 'کۆدی حەواڵە',
    balanceOwedLabel: 'باڵانسی ٣٠٪ نەدراو',
    creditLimitLabel: 'سنووری کرێدیت',
    dueDateLabel: 'دوایین وادە',
    daysLeftLabel: '{n} ڕۆژ ماوە',
    dueTodayLabel: 'ئەمڕۆ وادەیەتی',
    daysOverdueLabel: '{n} ڕۆژ دواکەوتووە',
    softLockBadge: 'قفڵی نەرمی دواکەوتن',
    onTimeCountLabel: '{n} جار لە کاتی خۆیدا',
    btnDay25Reminder: 'بیرخستنەوەی ڕۆژی ٢٥',
    btnDay30Overdue: 'ئاگاداری ڕۆژی ٣٠',
    btnMarkRepaid: 'پاکتاو کرا',
    markingRepaid: 'تۆماردەکرێت…',
    confirmMarkRepaid: 'دڵنیایت لە پاکتاوکردن؟',
    cancelBtn: 'پاشگەزبوونەوە',
    repaidToastOnTime: 'باڵانسی {name} پاکتاو کرا ({amount}). +{bonus} خەڵاتی بانکی کاش زیاد کرا.',
    repaidToastLate: 'باڵانسی {name} پاکتاو کرا ({amount}). قفڵی نەرم لابرا.',
    repaidToastUpgraded: ' سنووری کرێدیت بەرزکرایەوە بۆ {limit}!',
    settingsTitle: 'ڕێکخستنەکانی فلێکس 70/30 و هەژمارە دیجیتاڵەکان',
    settingsSubtitle: 'گۆڕانکارییەکان ڕاستەوخۆ لە سەبەتە، پڕۆفایل، و شاشەی شۆفێر دەردەکەون.',
    enabledLabel: 'چالاککردنی سوپەرمارت فلێکس 70/30 لە کاتی داواکاریدا',
    starterLimitLabel: 'سنووری سەرەتایی کرێدیت (دینار)',
    upgradedLimitLabel: 'سنووری بەرزکراوەی کرێدیت (دینار)',
    repaymentsForUpgradeLabel: 'ژمارەی دانەوەی کاتی بۆ بەرزکردنەوە',
    minVerifiedOrdersLabel: 'کەمترین داواکاری تەواوبوو بۆ کردنەوە',
    onTimeBonusLabel: 'خەڵاتی بانکی کاش بۆ دانەوەی کاتی (دینار)',
    repaymentDaysLabel: 'ماوەی دانەوە (ڕۆژ)',
    fibAccountLabel: 'هەژماری فەرمی FIB',
    fastPayAccountLabel: 'هەژماری فەرمی FastPay',
    nassWalletAccountLabel: 'هەژماری فەرمی NassWallet',
    whatsappConfirmLabel: 'ژمارەی واتساپ بۆ پشتڕاستکردنەوەی حەواڵە',
    excludedCategoriesLabel: 'بەشە بێبەشکراوەکان (تەنها ١٠٠٪ نەقد)',
    excludedCustomTagsLabel: 'کلیلە بێبەشکراوەکانی تر (بە فاریزە جیاکراوە)',
    excludedCustomTagsHint: 'بە شێوەی بنەڕەت: کارتی مۆبایل، جگەرە، شیری منداڵ بە کۆمەڵ.',
    saveConfigBtn: 'پاشەکەوتکردنی ڕێکخستنەکان',
    savingConfigBtn: 'پاشەکەوت دەکرێت…',
    savedConfigToast: 'ڕێکخستنەکانی فلێکس 70/30 پاشەکەوت کران.',
    noDebtBadge: 'بێ قەرز',
  },
  ar: {
    title: 'مستحقات سوبرمارت فليكس 70/30',
    subtitle: 'متابعة أرصدة الـ 30% النشطة، إرسال تذكيرات واتساب لليوم 25 و30، تسوية التحويلات الرقمية، وضبط حدود الائتمان.',
    refreshBtn: 'تحديث',
    settingsToggle: 'قواعد وحسابات فليكس',
    kpiTotalReceivables: 'إجمالي المستحقات النشطة',
    kpiActiveAccounts: '{n} حساب نشط',
    kpiDueSoon: 'مستحقة خلال 5 أيام (اليوم 25+)',
    kpiDueSoonSub: '{n} عميل يقترب موعدهم',
    kpiOverdue: 'متأخرة (اليوم 30+)',
    kpiOverdueSub: '{n} قفل مرن للتأخير',
    kpiOnTimeRate: 'نسبة السداد في الموعد',
    kpiOnTimeSub: '{onTime} في الموعد · {late} متأخر',
    filterActive: 'الحسابات النشطة',
    filterDueSoon: 'قريبة الاستحقاق (25–30)',
    filterOverdue: 'متأخرة (+30)',
    filterEligible: 'المؤهلون / المسددون',
    searchPlaceholder: 'ابحث باسم العميل أو الهاتف أو رمز FLEX…',
    reminderLangLabel: 'لغة التذكير:',
    emptyDebtors: 'لا توجد سجلات فليكس مطابقة لهذا الفلتر.',
    refCodeLabel: 'مرجع التحويل',
    balanceOwedLabel: 'رصيد 30% غير مسدد',
    creditLimitLabel: 'حد الائتمان',
    dueDateLabel: 'تاريخ الاستحقاق',
    daysLeftLabel: 'متبقي {n} يوم',
    dueTodayLabel: 'مستحق اليوم',
    daysOverdueLabel: 'متأخر {n} يوم',
    softLockBadge: 'قفل مرن للتأخير',
    onTimeCountLabel: '{n} سداد بالموعد',
    btnDay25Reminder: 'تذكير اليوم 25',
    btnDay30Overdue: 'تنبيه اليوم 30',
    btnMarkRepaid: 'تسجيل السداد',
    markingRepaid: 'جاري التحديث…',
    confirmMarkRepaid: 'تأكيد السداد الكامل؟',
    cancelBtn: 'إلغاء',
    repaidToastOnTime: 'تم تسجيل سداد {name} ({amount}). أُضيفت مكافأة +{bonus} لـ Cash Bank.',
    repaidToastLate: 'تم تسجيل سداد {name} ({amount}). تم رفع القفل المرن.',
    repaidToastUpgraded: ' تمت ترقية حد الائتمان إلى {limit}!',
    settingsTitle: 'قواعد فليكس 70/30 والحسابات الرقمية',
    settingsSubtitle: 'تتزامن التغييرات فوراً مع شاشة الدفع وملف العميل وتطبيق السائق.',
    enabledLabel: 'تفعيل سوبرمارت فليكس 70/30 عند إتمام الطلب',
    starterLimitLabel: 'الحد المبدئي للائتمان (د.ع)',
    upgradedLimitLabel: 'الحد المرقّى للائتمان (د.ع)',
    repaymentsForUpgradeLabel: 'عدد السدادات بالموعد للترقية',
    minVerifiedOrdersLabel: 'أقل عدد طلبات موثقة للتفعيل',
    onTimeBonusLabel: 'مكافأة السداد في الموعد لـ Cash Bank (د.ع)',
    repaymentDaysLabel: 'مهلة السداد (أيام)',
    fibAccountLabel: 'حساب FIB الرسمي',
    fastPayAccountLabel: 'حساب FastPay الرسمي',
    nassWalletAccountLabel: 'حساب NassWallet الرسمي',
    whatsappConfirmLabel: 'رقم واتساب لتأكيد التحويلات',
    excludedCategoriesLabel: 'الأقسام المستثناة (دفع 100% مقدماً)',
    excludedCustomTagsLabel: 'مفاتيح مستثناة إضافية (مفصولة بفاصلة)',
    excludedCustomTagsHint: 'الافتراضي يشمل بطاقات الشحن، السجائر، وحليب الأطفال بالجملة.',
    saveConfigBtn: 'حفظ إعدادات فليكس',
    savingConfigBtn: 'جاري الحفظ…',
    savedConfigToast: 'تم حفظ إعدادات فليكس 70/30.',
    noDebtBadge: 'لا يوجد رصيد',
  },
};

export function FlexReceivablesTab({
  actor,
  language,
  users,
  categories,
  flexConfig,
  loading = false,
  onSaveConfig,
  onRefresh,
  onToast,
}: FlexReceivablesTabProps) {
  const c = COPY[language];
  const [filter, setFilter] = useState<DebtorFilter>('active');
  const [search, setSearch] = useState('');
  const [reminderLang, setReminderLang] = useState<Language>(language);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [draftConfig, setDraftConfig] = useState<FlexSettingsConfig>(() =>
    normalizeFlexConfig(flexConfig)
  );
  const [customExcludedInput, setCustomExcludedInput] = useState(() =>
    flexConfig.excludedCategoryIds.join(', ')
  );
  const [savingConfig, setSavingConfig] = useState(false);
  const [confirmRepaidUid, setConfirmRepaidUid] = useState<string | null>(null);
  const [markingUid, setMarkingUid] = useState<string | null>(null);
  const [localBanner, setLocalBanner] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  useEffect(() => {
    setReminderLang(language);
  }, [language]);

  useEffect(() => {
    const normalized = normalizeFlexConfig(flexConfig);
    setDraftConfig(normalized);
    setCustomExcludedInput(normalized.excludedCategoryIds.join(', '));
  }, [flexConfig]);

  const kpis = useMemo(
    () => computeFlexAdminKpis(users, flexConfig),
    [users, flexConfig]
  );

  const enrichedUsers = useMemo(() => {
    const nowMs = Date.now();
    return users.map((u) => {
      const status = evaluateUserFlexStatus(u, flexConfig, nowMs);
      const refCode = buildFlexReferenceCode(u.uid);
      return { user: u, status, refCode };
    });
  }, [users, flexConfig]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enrichedUsers
      .filter(({ user, status, refCode }) => {
        if (filter === 'active') {
          if (status.flexBalanceOwed <= 0) return false;
        } else if (filter === 'due_soon') {
          if (!status.dueSoon) return false;
        } else if (filter === 'overdue') {
          if (!status.flexOverdue) return false;
        } else if (filter === 'all_eligible') {
          if (
            !status.flexEligible &&
            status.flexBalanceOwed <= 0 &&
            status.flexOnTimeRepayments <= 0
          ) {
            return false;
          }
        }

        if (!q) return true;
        return (
          (user.fullName || '').toLowerCase().includes(q) ||
          (user.phoneDisplay || '').toLowerCase().includes(q) ||
          (user.phoneNormalized || '').toLowerCase().includes(q) ||
          refCode.toLowerCase().includes(q) ||
          user.uid.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (a.status.flexOverdue !== b.status.flexOverdue) {
          return a.status.flexOverdue ? -1 : 1;
        }
        if (a.status.flexBalanceOwed !== b.status.flexBalanceOwed) {
          return b.status.flexBalanceOwed - a.status.flexBalanceOwed;
        }
        return (a.status.daysUntilDue ?? 999) - (b.status.daysUntilDue ?? 999);
      });
  }, [enrichedUsers, filter, search]);

  const handleMarkRepaid = async (user: UserProfile) => {
    if (markingUid) return;
    setMarkingUid(user.uid);
    setErrorBanner(null);
    setLocalBanner(null);
    const clearedAmount = Math.max(0, Math.round(user.flexBalanceOwed ?? 0));
    try {
      const outcome = await markUserFlexRepaidAdmin({
        actor,
        user,
        config: flexConfig,
      });
      const displayName = user.fullName || user.phoneDisplay || user.uid;
      let msg = outcome.wasOnTime
        ? c.repaidToastOnTime
            .replace('{name}', displayName)
            .replace('{amount}', formatIqd(clearedAmount, language))
            .replace('{bonus}', formatIqd(outcome.bonusEarnedIqd, language))
        : c.repaidToastLate
            .replace('{name}', displayName)
            .replace('{amount}', formatIqd(clearedAmount, language));
      if (outcome.upgradedLimitNow) {
        msg += c.repaidToastUpgraded.replace(
          '{limit}',
          formatIqd(outcome.nextCreditLimitIqd, language)
        );
      }
      setConfirmRepaidUid(null);
      setLocalBanner(msg);
      onToast?.(msg);
      await onRefresh();
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : 'Failed to mark Flex balance repaid.'
      );
    } finally {
      setMarkingUid(null);
    }
  };

  const toggleExcludedCategory = (catId: string) => {
    const key = catId.trim().toLowerCase();
    if (!key) return;
    const current = new Set(
      customExcludedInput
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean)
    );
    if (current.has(key)) {
      current.delete(key);
    } else {
      current.add(key);
    }
    const nextArr = Array.from(current);
    setCustomExcludedInput(nextArr.join(', '));
    setDraftConfig((prev) => ({ ...prev, excludedCategoryIds: nextArr }));
  };

  const handleSaveSettings = async () => {
    if (savingConfig) return;
    setSavingConfig(true);
    setErrorBanner(null);
    setLocalBanner(null);
    try {
      const parsedExcluded = customExcludedInput
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
      const normalized = normalizeFlexConfig({
        ...draftConfig,
        excludedCategoryIds: parsedExcluded,
      });
      await onSaveConfig(normalized);
      setLocalBanner(c.savedConfigToast);
      onToast?.(c.savedConfigToast);
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : 'Failed to save Flex settings.'
      );
    } finally {
      setSavingConfig(false);
    }
  };

  const activeExcludedSet = useMemo(
    () =>
      new Set(
        customExcludedInput
          .split(',')
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean)
      ),
    [customExcludedInput]
  );

  return (
    <div data-testid="admin-flex-receivables-tab" className="space-y-5">
      {/* Header Row */}
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-[#DCE5DF] bg-white p-5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-[#2E6F40]">
              <CreditCard className="h-5 w-5" aria-hidden="true" />
            </span>
            <h2 className="font-display text-lg font-extrabold text-[#141A15] sm:text-xl">
              {c.title}
            </h2>
          </div>
          <p className="mt-1.5 max-w-2xl text-xs font-medium text-[#566058] sm:text-sm">
            {c.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="flex-toggle-settings-btn"
            onClick={() => setSettingsOpen((prev) => !prev)}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-3.5 text-xs font-bold transition-colors ${
              settingsOpen
                ? 'border-[#2E6F40] bg-[#2E6F40] text-white'
                : 'border-[#DCE5DF] bg-[#F8FAFC] text-[#141A15] hover:bg-emerald-50'
            }`}
          >
            <Settings2 className="h-4 w-4" aria-hidden="true" />
            <span>{c.settingsToggle}</span>
            {settingsOpen ? (
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            onClick={() => void onRefresh()}
            disabled={loading}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#DCE5DF] bg-white px-3.5 text-xs font-bold text-[#141A15] hover:bg-[#F8FAFC] disabled:opacity-50"
          >
            <RefreshCw
              className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>{c.refreshBtn}</span>
          </button>
        </div>
      </div>

      {/* Feedback Banners */}
      {localBanner && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-900"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#2E6F40]" aria-hidden="true" />
          <span>{localBanner}</span>
        </div>
      )}
      {errorBanner && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-800"
        >
          <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
          <span>{errorBanner}</span>
        </div>
      )}

      {/* 4 KPI Summary Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-[#DCE5DF] bg-white p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#566058]">
              {c.kpiTotalReceivables}
            </span>
            <Wallet className="h-4 w-4 text-[#2E6F40]" aria-hidden="true" />
          </div>
          <p
            data-testid="flex-kpi-total-receivables"
            className="mt-2 font-display text-2xl font-black text-[#141A15] tabular-nums"
          >
            {formatIqd(kpis.totalActiveReceivablesIqd, language)}
          </p>
          <p className="mt-1 text-xs font-semibold text-[#566058] tabular-nums">
            {c.kpiActiveAccounts.replace('{n}', String(kpis.activeDebtorsCount))}
          </p>
        </div>

        <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-amber-900">
              {c.kpiDueSoon}
            </span>
            <Clock className="h-4 w-4 text-[#F59E0B]" aria-hidden="true" />
          </div>
          <p
            data-testid="flex-kpi-due-soon"
            className="mt-2 font-display text-2xl font-black text-amber-950 tabular-nums"
          >
            {formatIqd(kpis.dueWithin5DaysIqd, language)}
          </p>
          <p className="mt-1 text-xs font-semibold text-amber-900 tabular-nums">
            {c.kpiDueSoonSub.replace('{n}', String(kpis.dueWithin5DaysCount))}
          </p>
        </div>

        <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-rose-900">
              {c.kpiOverdue}
            </span>
            <AlertTriangle className="h-4 w-4 text-rose-600" aria-hidden="true" />
          </div>
          <p
            data-testid="flex-kpi-overdue"
            className="mt-2 font-display text-2xl font-black text-rose-950 tabular-nums"
          >
            {formatIqd(kpis.overdueIqd, language)}
          </p>
          <p className="mt-1 text-xs font-semibold text-rose-800 tabular-nums">
            {c.kpiOverdueSub.replace('{n}', String(kpis.overdueCount))}
          </p>
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-emerald-900">
              {c.kpiOnTimeRate}
            </span>
            <TrendingUp className="h-4 w-4 text-[#2E6F40]" aria-hidden="true" />
          </div>
          <p
            data-testid="flex-kpi-ontime-rate"
            className="mt-2 font-display text-2xl font-black text-[#14532D] tabular-nums"
          >
            {kpis.onTimeRepaymentRatePct}%
          </p>
          <p className="mt-1 text-xs font-semibold text-emerald-900 tabular-nums">
            {c.kpiOnTimeSub
              .replace('{onTime}', String(kpis.totalOnTimeCount))
              .replace('{late}', String(kpis.totalLateCount))}
          </p>
        </div>
      </div>

      {/* Collapsible Flex Rules & Accounts Settings Panel */}
      {settingsOpen && (
        <section
          data-testid="flex-settings-panel"
          className="space-y-4 rounded-2xl border border-[#DCE5DF] bg-white p-5"
        >
          <div>
            <h3 className="text-base font-extrabold text-[#141A15]">
              {c.settingsTitle}
            </h3>
            <p className="mt-0.5 text-xs text-[#566058]">{c.settingsSubtitle}</p>
          </div>

          <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-xl border border-[#DCE5DF] bg-[#F8FAFC] px-3.5 py-2.5 text-xs font-bold text-[#141A15]">
            <input
              type="checkbox"
              checked={draftConfig.enabled}
              onChange={(e) =>
                setDraftConfig((prev) => ({ ...prev, enabled: e.target.checked }))
              }
              className="h-4 w-4 accent-[#2E6F40]"
            />
            <span>{c.enabledLabel}</span>
          </label>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-[#3C463E]">
                {c.starterLimitLabel}
              </label>
              <input
                type="number"
                min={2500}
                step={250}
                value={draftConfig.starterLimitIqd}
                onChange={(e) =>
                  setDraftConfig((prev) => ({
                    ...prev,
                    starterLimitIqd: Math.max(0, Number(e.target.value) || 0),
                  }))
                }
                className="min-h-[44px] w-full rounded-xl border border-[#D4DAD2] bg-white px-3 text-sm font-bold tabular-nums text-[#141A15]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-[#3C463E]">
                {c.upgradedLimitLabel}
              </label>
              <input
                type="number"
                min={5000}
                step={250}
                value={draftConfig.upgradedLimitIqd}
                onChange={(e) =>
                  setDraftConfig((prev) => ({
                    ...prev,
                    upgradedLimitIqd: Math.max(0, Number(e.target.value) || 0),
                  }))
                }
                className="min-h-[44px] w-full rounded-xl border border-[#D4DAD2] bg-white px-3 text-sm font-bold tabular-nums text-[#141A15]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-[#3C463E]">
                {c.repaymentsForUpgradeLabel}
              </label>
              <input
                type="number"
                min={1}
                max={20}
                value={draftConfig.repaymentsForUpgrade}
                onChange={(e) =>
                  setDraftConfig((prev) => ({
                    ...prev,
                    repaymentsForUpgrade: Math.max(
                      1,
                      Math.round(Number(e.target.value) || 1)
                    ),
                  }))
                }
                className="min-h-[44px] w-full rounded-xl border border-[#D4DAD2] bg-white px-3 text-sm font-bold tabular-nums text-[#141A15]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-[#3C463E]">
                {c.minVerifiedOrdersLabel}
              </label>
              <input
                type="number"
                min={1}
                max={20}
                value={draftConfig.minVerifiedOrders}
                onChange={(e) =>
                  setDraftConfig((prev) => ({
                    ...prev,
                    minVerifiedOrders: Math.max(
                      1,
                      Math.round(Number(e.target.value) || 1)
                    ),
                  }))
                }
                className="min-h-[44px] w-full rounded-xl border border-[#D4DAD2] bg-white px-3 text-sm font-bold tabular-nums text-[#141A15]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-[#3C463E]">
                {c.onTimeBonusLabel}
              </label>
              <input
                type="number"
                min={0}
                step={250}
                value={draftConfig.repaymentBonusIqd}
                onChange={(e) =>
                  setDraftConfig((prev) => ({
                    ...prev,
                    repaymentBonusIqd: Math.max(0, Number(e.target.value) || 0),
                  }))
                }
                className="min-h-[44px] w-full rounded-xl border border-[#D4DAD2] bg-white px-3 text-sm font-bold tabular-nums text-[#141A15]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-[#3C463E]">
                {c.repaymentDaysLabel}
              </label>
              <input
                type="number"
                min={7}
                max={90}
                value={draftConfig.dueDays}
                onChange={(e) =>
                  setDraftConfig((prev) => ({
                    ...prev,
                    dueDays: Math.max(7, Math.round(Number(e.target.value) || 30)),
                  }))
                }
                className="min-h-[44px] w-full rounded-xl border border-[#D4DAD2] bg-white px-3 text-sm font-bold tabular-nums text-[#141A15]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-[#3C463E]">
                {c.fibAccountLabel}
              </label>
              <input
                type="text"
                dir="ltr"
                value={draftConfig.fibAccount}
                onChange={(e) =>
                  setDraftConfig((prev) => ({ ...prev, fibAccount: e.target.value }))
                }
                className="min-h-[44px] w-full rounded-xl border border-[#D4DAD2] bg-white px-3 text-sm font-semibold text-[#141A15]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#3C463E]">
                {c.fastPayAccountLabel}
              </label>
              <input
                type="text"
                dir="ltr"
                value={draftConfig.fastPayAccount}
                onChange={(e) =>
                  setDraftConfig((prev) => ({
                    ...prev,
                    fastPayAccount: e.target.value,
                  }))
                }
                className="min-h-[44px] w-full rounded-xl border border-[#D4DAD2] bg-white px-3 text-sm font-semibold text-[#141A15]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#3C463E]">
                {c.nassWalletAccountLabel}
              </label>
              <input
                type="text"
                dir="ltr"
                value={draftConfig.nassWalletAccount}
                onChange={(e) =>
                  setDraftConfig((prev) => ({
                    ...prev,
                    nassWalletAccount: e.target.value,
                  }))
                }
                className="min-h-[44px] w-full rounded-xl border border-[#D4DAD2] bg-white px-3 text-sm font-semibold text-[#141A15]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#3C463E]">
                {c.whatsappConfirmLabel}
              </label>
              <input
                type="text"
                dir="ltr"
                value={draftConfig.whatsappVerifyPhone}
                onChange={(e) =>
                  setDraftConfig((prev) => ({
                    ...prev,
                    whatsappVerifyPhone: e.target.value,
                  }))
                }
                className="min-h-[44px] w-full rounded-xl border border-[#D4DAD2] bg-white px-3 text-sm font-semibold text-[#141A15]"
              />
            </div>
          </div>

          <div className="space-y-2 rounded-xl border border-[#E4E7E2] bg-[#F8FAFC] p-3.5">
            <p className="text-xs font-bold text-[#3C463E]">
              {c.excludedCategoriesLabel}
            </p>
            {categories.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {categories.map((cat) => {
                  const excluded = activeExcludedSet.has(cat.id.toLowerCase());
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => toggleExcludedCategory(cat.id)}
                      className={`rounded-lg border px-2.5 py-1.5 text-xs font-bold transition-colors ${
                        excluded
                          ? 'border-amber-400 bg-amber-100 text-amber-950'
                          : 'border-[#DCE5DF] bg-white text-[#3C463E] hover:bg-slate-50'
                      }`}
                    >
                      {getNameByLang(cat, language) || cat.nameEn || cat.id}
                    </button>
                  );
                })}
              </div>
            )}
            <div>
              <label className="mb-1 block text-[11px] font-bold text-[#566058]">
                {c.excludedCustomTagsLabel}
              </label>
              <input
                type="text"
                dir="ltr"
                value={customExcludedInput}
                onChange={(e) => setCustomExcludedInput(e.target.value)}
                className="min-h-[42px] w-full rounded-xl border border-[#D4DAD2] bg-white px-3 text-xs font-mono text-[#141A15]"
              />
              <p className="mt-1 text-[11px] text-[#566058]">
                {c.excludedCustomTagsHint}
              </p>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              data-testid="flex-save-settings-btn"
              disabled={savingConfig}
              onClick={() => void handleSaveSettings()}
              className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-[#2E6F40] px-5 text-xs font-extrabold text-white hover:bg-[#166534] disabled:opacity-60"
            >
              {savingConfig ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Save className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{savingConfig ? c.savingConfigBtn : c.saveConfigBtn}</span>
            </button>
          </div>
        </section>
      )}

      {/* Filter Bar + Search + Reminder Language Switcher */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[#DCE5DF] bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['active', c.filterActive, kpis.activeDebtorsCount],
                ['due_soon', c.filterDueSoon, kpis.dueWithin5DaysCount],
                ['overdue', c.filterOverdue, kpis.overdueCount],
                ['all_eligible', c.filterEligible, null],
              ] as const
            ).map(([id, label, count]) => (
              <button
                key={id}
                type="button"
                onClick={() => setFilter(id)}
                className={`min-h-[40px] rounded-xl px-3.5 text-xs font-bold transition-colors ${
                  filter === id
                    ? 'bg-[#2E6F40] text-white'
                    : 'bg-[#F8FAFC] text-[#3C463E] hover:bg-emerald-50'
                }`}
              >
                <span>{label}</span>
                {count !== null && (
                  <span
                    className={`ms-1.5 rounded-md px-1.5 py-0.5 text-[10px] font-black tabular-nums ${
                      filter === id
                        ? 'bg-white/20 text-white'
                        : 'bg-slate-200/80 text-slate-700'
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-bold text-[#566058]">
              {c.reminderLangLabel}
            </span>
            {(['ku', 'ar', 'en'] as const).map((langOpt) => (
              <button
                key={langOpt}
                type="button"
                onClick={() => setReminderLang(langOpt)}
                className={`min-h-[34px] rounded-lg px-2.5 text-[11px] font-extrabold transition-colors ${
                  reminderLang === langOpt
                    ? 'bg-[#F59E0B] text-[#141A15]'
                    : 'border border-[#DCE5DF] bg-white text-[#3C463E]'
                }`}
              >
                {langOpt.toUpperCase()}
              </button>
            ))}
          </div>
        </div>

        <div className="relative">
          <Search
            className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B766E]"
            aria-hidden="true"
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={c.searchPlaceholder}
            className="min-h-[44px] w-full rounded-xl border border-[#D4DAD2] bg-[#F8FAFC] ps-10 pe-4 text-sm text-[#141A15] placeholder:text-[#7A847C] focus:border-[#2E6F40] focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      {/* Debtors List */}
      {filteredRows.length === 0 ? (
        <div className="rounded-2xl border border-[#DCE5DF] bg-white px-6 py-12 text-center text-sm font-semibold text-[#566058]">
          {c.emptyDebtors}
        </div>
      ) : (
        <div className="space-y-3">
          {filteredRows.map(({ user, status, refCode }) => {
            const hasDebt = status.flexBalanceOwed > 0;
            const limitUsagePct = status.creditUsedPct;
            const dueDateFormatted = formatShortDueDate(status.flexDueDate, language);

            const day25Url = hasDebt
              ? buildFlexWhatsAppReminder({
                  user,
                  type: 'day25_friendly',
                  config: flexConfig,
                  lang: reminderLang,
                }).whatsappUrl
              : '';
            const day30Url = hasDebt
              ? buildFlexWhatsAppReminder({
                  user,
                  type: 'day30_overdue',
                  config: flexConfig,
                  lang: reminderLang,
                }).whatsappUrl
              : '';

            const isConfirming = confirmRepaidUid === user.uid;
            const isMarking = markingUid === user.uid;

            return (
              <article
                key={user.uid}
                data-testid={`flex-debtor-row-${user.uid}`}
                className={`rounded-2xl border bg-white p-4 shadow-2xs sm:p-5 ${
                  status.flexOverdue
                    ? 'border-rose-300 bg-rose-50/20'
                    : status.dueSoon
                      ? 'border-amber-300 bg-amber-50/20'
                      : 'border-[#DCE5DF]'
                }`}
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  {/* Customer Identity + Metrics */}
                  <div className="min-w-0 flex-1 space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-extrabold text-[#141A15]">
                        {user.fullName || user.phoneDisplay || user.uid}
                      </h3>
                      <span
                        dir="ltr"
                        className="rounded-lg bg-slate-100 px-2 py-0.5 font-mono text-xs font-bold text-slate-700"
                      >
                        {user.phoneDisplay || user.phoneNormalized || '—'}
                      </span>
                      <span
                        dir="ltr"
                        className="rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-mono text-[11px] font-black text-[#2E6F40]"
                      >
                        {c.refCodeLabel}: {refCode}
                      </span>
                      {status.flexOverdue && (
                        <span className="rounded-lg bg-rose-600 px-2 py-0.5 text-[11px] font-extrabold text-white">
                          {c.softLockBadge}
                        </span>
                      )}
                      {!hasDebt && (
                        <span className="rounded-lg bg-emerald-100 px-2 py-0.5 text-[11px] font-extrabold text-emerald-900">
                          {c.noDebtBadge}
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                      <div className="rounded-xl bg-[#F8FAFC] p-2.5">
                        <p className="text-[11px] font-bold text-[#566058]">
                          {c.balanceOwedLabel}
                        </p>
                        <p
                          className={`mt-0.5 font-display text-base font-black tabular-nums ${
                            status.flexOverdue
                              ? 'text-rose-700'
                              : hasDebt
                                ? 'text-[#141A15]'
                                : 'text-[#2E6F40]'
                          }`}
                        >
                          {formatIqd(status.flexBalanceOwed, language)}
                        </p>
                      </div>

                      <div className="rounded-xl bg-[#F8FAFC] p-2.5">
                        <p className="text-[11px] font-bold text-[#566058]">
                          {c.creditLimitLabel}
                        </p>
                        <p className="mt-0.5 font-display text-base font-black text-[#141A15] tabular-nums">
                          {formatIqd(status.flexCreditLimit, language)}
                        </p>
                      </div>

                      <div className="rounded-xl bg-[#F8FAFC] p-2.5">
                        <p className="text-[11px] font-bold text-[#566058]">
                          {c.dueDateLabel}
                        </p>
                        <p className="mt-0.5 text-sm font-extrabold text-[#141A15] tabular-nums">
                          {dueDateFormatted || '—'}
                        </p>
                        {hasDebt && (
                          <p
                            className={`text-[11px] font-bold tabular-nums ${
                              status.flexOverdue
                                ? 'text-rose-700'
                                : status.dueSoon
                                  ? 'text-amber-800'
                                  : 'text-[#2E6F40]'
                            }`}
                          >
                            {status.flexOverdue
                              ? c.daysOverdueLabel.replace(
                                  '{n}',
                                  String(status.daysOverdue)
                                )
                              : status.daysUntilDue === 0
                                ? c.dueTodayLabel
                                : c.daysLeftLabel.replace(
                                    '{n}',
                                    String(status.daysUntilDue ?? 0)
                                  )}
                          </p>
                        )}
                      </div>

                      <div className="rounded-xl bg-[#F8FAFC] p-2.5">
                        <p className="text-[11px] font-bold text-[#566058]">
                          {c.onTimeCountLabel.replace(
                            '{n}',
                            String(status.flexOnTimeRepayments)
                          )}
                        </p>
                        <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                          <div
                            className={`h-full rounded-full ${
                              status.flexOverdue ? 'bg-rose-500' : 'bg-[#2E6F40]'
                            }`}
                            style={{ width: `${limitUsagePct}%` }}
                          />
                        </div>
                        <p className="mt-1 text-[10px] font-bold text-[#566058] tabular-nums">
                          {limitUsagePct}% used
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* 1-Click WhatsApp Reminders & Mark Repaid */}
                  {hasDebt && (
                    <div className="flex flex-wrap items-center gap-2 lg:flex-col lg:items-stretch xl:flex-row">
                      {day25Url && (
                        <a
                          href={day25Url}
                          target="_blank"
                          rel="noopener noreferrer"
                          data-testid={`flex-day25-wa-${user.uid}`}
                          className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[#2E6F40] bg-emerald-50 px-3 text-xs font-extrabold text-[#2E6F40] transition-colors hover:bg-emerald-100"
                        >
                          <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span>{c.btnDay25Reminder}</span>
                        </a>
                      )}

                      {day30Url && (
                        <a
                          href={day30Url}
                          target="_blank"
                          rel="noopener noreferrer"
                          data-testid={`flex-day30-wa-${user.uid}`}
                          className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-amber-400 bg-amber-50 px-3 text-xs font-extrabold text-amber-950 transition-colors hover:bg-amber-100"
                        >
                          <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span>{c.btnDay30Overdue}</span>
                        </a>
                      )}

                      {isConfirming ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isMarking}
                            data-testid={`flex-confirm-repaid-${user.uid}`}
                            onClick={() => void handleMarkRepaid(user)}
                            className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[#2E6F40] px-3.5 text-xs font-extrabold text-white hover:bg-[#166534] disabled:opacity-60"
                          >
                            {isMarking ? (
                              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                            ) : (
                              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                            )}
                            <span>
                              {isMarking ? c.markingRepaid : c.confirmMarkRepaid}
                            </span>
                          </button>
                          <button
                            type="button"
                            disabled={isMarking}
                            onClick={() => setConfirmRepaidUid(null)}
                            className="min-h-[42px] rounded-xl border border-[#D4DAD2] bg-white px-3 text-xs font-bold text-[#3C463E]"
                          >
                            {c.cancelBtn}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          data-testid={`flex-mark-repaid-${user.uid}`}
                          onClick={() => setConfirmRepaidUid(user.uid)}
                          className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[#2E6F40] px-3.5 text-xs font-extrabold text-white hover:bg-[#166534]"
                        >
                          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span>{c.btnMarkRepaid}</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
