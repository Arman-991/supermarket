import { useMemo, useRef, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Clock,
  Crown,
  Download,
  ExternalLink,
  MapPin,
  MessageCircle,
  Phone,
  Search,
  ShieldCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { CrownVipSvg } from '../../components/icons/BrandIcons';
import { formatIqd, formatOrderTimestamp } from '../../i18n/format';
import type {
  BlockedPhoneRecord,
  Language,
  OrderRecord,
  UserProfile,
} from '../../types/grocery';
import {
  buildExpiringCashBankWhatsAppNudge,
  evaluateUserClubStatus,
  getActiveWalletSummary,
} from '../../utils/clubEngine';
import {
  buildCustomersExcelWorkbook,
  computeCustomerDisplayStats,
  formatJoinedDateIso,
} from '../../utils/customerExport';
import { downloadExcelBytes } from '../../utils/excelProducts';
import type { AdminDictionary } from '../i18n/adminTranslations';
import {
  blockPhoneAdmin,
  unblockPhoneAdmin,
  verifyCustomerAdmin,
  type AdminActor,
} from '../services/adminFirestoreService';

interface CustomersTabProps {
  t: AdminDictionary;
  language: Language;
  actor: AdminActor;
  users: UserProfile[];
  orders: OrderRecord[];
  blockedPhones: BlockedPhoneRecord[];
  loading: boolean;
  onRefresh: () => Promise<void>;
}

const CUSTOMER_TAB_COPY = {
  ku: {
    downloadExcel: 'داگرتنی لیستی کڕیاران (Excel .xlsx)',
    kpiTotalCustomers: 'کۆی کڕیارە تۆمارکراوەکان',
    kpiTotalSpend: 'کۆی کڕینی کڕیاران (دینار)',
    kpiTotalSavings: 'کۆی پاشەکەوتی کڕیاران (دینار)',
    colName: 'ناو',
    colPhoneWhatsapp: 'مۆبایل / واتساپ',
    colOrders: 'داواکارییەکان',
    colBought: 'کۆی کڕین (دینار)',
    colSavings: 'پاشەکەوت (دینار)',
    colCashBank: 'بانکی کاش (دینار)',
    colNeighborhood: 'گەڕەک / ناونیشان',
    colMap: 'نەخشە',
    colStatus: 'دۆخ',
    openMap: 'کردنەوەی نەخشە',
    noMap: 'دیاری نەکراوە',
    activeBadge: 'چالاک',
    joinedLabel: 'تۆمارکراوە لە',
    whatsappLabel: 'واتساپ',
    filterAll: 'هەموو کڕیاران',
    filterExpiring7d: 'کرێدیتە بەسەرچووەکان لە ٧ ڕۆژدا',
    filterVip: 'Gold / Platinum VIP',
    filterFounding500: 'دامەزرێنەرانی 500',
    expiryQueueTitle: 'ئاگادارکەرەوەی ڕۆژی ٢٣ — بانکی کاشی نزیک لە بەسەرچوون (≤ ٧ ڕۆژ)',
    expiryQueueSubtitle: 'بە یەک کرتە یادخستنەوەی واتساپ بە کوردی، عەرەبی یان ئینگلیزی بنێرە بۆ گەڕاندنەوەی کڕیاران پێش بەسەرچوونی کرێدیتەکانیان.',
    sendWhatsappNudge: 'ناردنی واتساپ',
    expiresInDays: '{days} ڕۆژی ماوە',
    expiringAmount: 'نزیکە لە بەسەرچوون',
    nudgeLangLabel: 'زمانی نامە:',
    filterPendingVerify: 'پشتڕاستکردنەوەی یەکەمجار',
    verifyQueueTitle: 'لیستی پشتڕاستکردنەوەی کڕیارە نوێیەکان',
    verifyQueueSubtitle: 'بە یەک کرتە پەیوەندی یان واتساپ بنێرە و کڕیارەکە وەک پشتڕاستکراو تۆمار بکە.',
    callBtn: 'پەیوەندی',
    whatsappBtn: 'واتساپ',
    markVerifiedBtn: 'پشتڕاستکراو ✓',
    verifiedBadge: 'پشتڕاستکراو ✓',
    pendingBadge: 'چاوەڕوانی پشتڕاستکردنەوە',
    hasWhatsappTag: 'واتساپی هەیە',
  },
  ar: {
    downloadExcel: 'تحميل بيانات العملاء (Excel .xlsx)',
    kpiTotalCustomers: 'إجمالي العملاء المسجلين',
    kpiTotalSpend: 'إجمالي مشتريات العملاء (د.ع)',
    kpiTotalSavings: 'إجمالي توفير العملاء (د.ع)',
    colName: 'الاسم',
    colPhoneWhatsapp: 'الهاتف / واتساب',
    colOrders: 'الطلبات',
    colBought: 'إجمالي الشراء (د.ع)',
    colSavings: 'التوفير (د.ع)',
    colCashBank: 'الكاش باك (د.ع)',
    colNeighborhood: 'وصف الحي',
    colMap: 'الخريطة',
    colStatus: 'الحالة',
    openMap: 'فتح الخريطة',
    noMap: 'غير محدد',
    activeBadge: 'نشط',
    joinedLabel: 'تاريخ الانضمام',
    whatsappLabel: 'واتساب',
    filterAll: 'كل العملاء',
    filterExpiring7d: 'أرصدة تنتهي خلال 7 أيام',
    filterVip: 'Gold / Platinum VIP',
    filterFounding500: 'المؤسسون 500',
    expiryQueueTitle: 'قائمة تذكير اليوم 23 — أرصدة كاش بنك تنتهي خلال 7 أيام',
    expiryQueueSubtitle: 'أرسل تذكيرات واتساب جاهزة بضغطة واحدة لتشجيع العملاء على استخدام أرصدتهم قبل انتهاء الصلاحية.',
    sendWhatsappNudge: 'إرسال تذكير واتساب',
    expiresInDays: 'ينتهي خلال {days} أيام',
    expiringAmount: 'ينتهي قريباً',
    nudgeLangLabel: 'لغة الرسالة:',
    filterPendingVerify: 'التحقق لأول مرة',
    verifyQueueTitle: 'قائمة التحقق من العملاء الجدد',
    verifyQueueSubtitle: 'اتصل أو راسل العميل عبر واتساب بضغطة واحدة ثم اضغط تم التحقق.',
    callBtn: 'اتصال',
    whatsappBtn: 'واتساب',
    markVerifiedBtn: 'تم التحقق ✓',
    verifiedBadge: 'موثّق ✓',
    pendingBadge: 'بانتظار التحقق',
    hasWhatsappTag: 'لديه واتساب',
  },
  en: {
    downloadExcel: 'Download Customers Excel (.xlsx)',
    kpiTotalCustomers: 'Total Registered Customers',
    kpiTotalSpend: 'Total Customer Spend (IQD)',
    kpiTotalSavings: 'Total Customer Savings (IQD)',
    colName: 'Name',
    colPhoneWhatsapp: 'Phone / WhatsApp',
    colOrders: 'Orders',
    colBought: 'Total Bought (IQD)',
    colSavings: 'Total Savings (IQD)',
    colCashBank: 'Cash Bank (IQD)',
    colNeighborhood: 'Neighborhood Note',
    colMap: 'Map Link',
    colStatus: 'Status',
    openMap: 'Open Map',
    noMap: 'No pin',
    activeBadge: 'Active',
    joinedLabel: 'Joined',
    whatsappLabel: 'WhatsApp',
    filterAll: 'All Customers',
    filterExpiring7d: 'Credits Expiring in 7 Days',
    filterVip: 'Gold / Platinum VIP',
    filterFounding500: 'Founding 500',
    expiryQueueTitle: 'Day 23 Expiry Reminder Queue — Credits Expiring in 7 Days',
    expiryQueueSubtitle: 'Send 1-click pre-filled WhatsApp nudges in EN, KU, or AR so members spend expiring Cash Bank before Day 30.',
    sendWhatsappNudge: 'Send WhatsApp Nudge',
    expiresInDays: '{days}d left',
    expiringAmount: 'Expiring soon',
    nudgeLangLabel: 'Nudge language:',
    filterPendingVerify: 'Pending Verification',
    verifyQueueTitle: 'First-Time Customer Verification Queue',
    verifyQueueSubtitle: 'New registrations flow here directly (no OTP). Call or WhatsApp in 1 tap, then mark verified.',
    callBtn: 'Call',
    whatsappBtn: 'WhatsApp',
    markVerifiedBtn: 'Mark Verified ✓',
    verifiedBadge: 'Verified ✓',
    pendingBadge: 'Pending Verification',
    hasWhatsappTag: 'WhatsApp',
  },
} as const;

export function CustomersTab({
  t,
  language,
  actor,
  users,
  orders,
  blockedPhones,
  loading,
  onRefresh,
}: CustomersTabProps) {
  const [search, setSearch] = useState('');
  const [segmentFilter, setSegmentFilter] = useState<
    'all' | 'pending_verify' | 'expiring_7d' | 'vip' | 'founding500'
  >('all');
  const [nudgeLang, setNudgeLang] = useState<Language>(language);
  const [selectedUser, setSelectedUser] = useState<UserProfile | null>(null);
  const [blockReason, setBlockReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [verifyingUid, setVerifyingUid] = useState<string | null>(null);
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const busyRef = useRef(false);

  const copy = CUSTOMER_TAB_COPY[language] ?? CUSTOMER_TAB_COPY.en;

  const blockedMap = useMemo(
    () => new Map(blockedPhones.map((b) => [b.phoneNormalized, b])),
    [blockedPhones]
  );

  const statsByUid = useMemo(() => {
    const map = new Map<string, ReturnType<typeof computeCustomerDisplayStats>>();
    for (const user of users) {
      map.set(user.uid, computeCustomerDisplayStats(user, orders));
    }
    return map;
  }, [orders, users]);

  const clubByUid = useMemo(() => {
    const nowMs = Date.now();
    const map = new Map<
      string,
      {
        status: ReturnType<typeof evaluateUserClubStatus>;
        wallet: ReturnType<typeof getActiveWalletSummary>;
      }
    >();
    for (const user of users) {
      map.set(user.uid, {
        status: evaluateUserClubStatus(user, undefined, nowMs),
        wallet: getActiveWalletSummary(user, nowMs),
      });
    }
    return map;
  }, [users]);

  const pendingVerificationQueue = useMemo(() => {
    return users
      .filter(
        (u) =>
          u.verificationStatus !== 'verified' &&
          !u.isVerified &&
          !u.whatsappVerified &&
          Boolean((u.phoneNormalized || u.phoneDisplay || u.phone || '').trim())
      )
      .sort((a, b) => Number(b.createdAt ?? 0) - Number(a.createdAt ?? 0));
  }, [users]);

  const segmentCounts = useMemo(() => {
    let expiring7d = 0;
    let vip = 0;
    let founding500 = 0;
    for (const user of users) {
      const c = clubByUid.get(user.uid);
      if (!c) continue;
      if (c.wallet.expiringWithin7DaysIqd > 0) expiring7d += 1;
      if (c.status.tier === 'gold' || c.status.tier === 'platinum') vip += 1;
      if (c.status.isFoundingMember) founding500 += 1;
    }
    return {
      pendingVerify: pendingVerificationQueue.length,
      expiring7d,
      vip,
      founding500,
    };
  }, [clubByUid, pendingVerificationQueue.length, users]);

  const handleMarkCustomerVerified = async (user: UserProfile) => {
    if (verifyingUid) return;
    setVerifyingUid(user.uid);
    try {
      await verifyCustomerAdmin(actor, user);
      await onRefresh();
      setSelectedUser((prev) =>
        prev && prev.uid === user.uid
          ? {
              ...prev,
              verificationStatus: 'verified',
              isVerified: true,
              whatsappVerified: true,
            }
          : prev
      );
    } finally {
      setVerifyingUid(null);
    }
  };

  const expiringUsersQueue = useMemo(() => {
    return users
      .map((user) => ({
        user,
        club: clubByUid.get(user.uid),
      }))
      .filter((entry) => (entry.club?.wallet.expiringWithin7DaysIqd ?? 0) > 0)
      .sort(
        (a, b) =>
          (a.club?.wallet.soonest7DayExpiryDays ?? 99) -
          (b.club?.wallet.soonest7DayExpiryDays ?? 99)
      );
  }, [clubByUid, users]);

  const kpis = useMemo(() => {
    let totalSpendIqd = 0;
    let totalSavingsIqd = 0;
    for (const user of users) {
      const st = statsByUid.get(user.uid);
      if (st) {
        totalSpendIqd += st.totalBoughtIqd;
        totalSavingsIqd += st.totalSavingsIqd;
      }
    }
    return {
      totalCustomers: users.length,
      totalSpendIqd,
      totalSavingsIqd,
    };
  }, [statsByUid, users]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      const club = clubByUid.get(u.uid);
      if (
        segmentFilter === 'pending_verify' &&
        (u.verificationStatus === 'verified' || u.isVerified || u.whatsappVerified)
      ) {
        return false;
      }
      if (segmentFilter === 'expiring_7d' && !(club && club.wallet.expiringWithin7DaysIqd > 0)) {
        return false;
      }
      if (
        segmentFilter === 'vip' &&
        !(club && (club.status.tier === 'gold' || club.status.tier === 'platinum'))
      ) {
        return false;
      }
      if (segmentFilter === 'founding500' && !(club && club.status.isFoundingMember)) {
        return false;
      }
      if (!q) return true;
      return `${u.fullName} ${u.name ?? ''} ${u.phoneDisplay} ${u.phoneNormalized} ${u.whatsappNumber ?? ''} ${u.neighborhoodNote ?? ''} ${u.addressText}`
        .toLowerCase()
        .includes(q);
    });
  }, [clubByUid, search, segmentFilter, users]);

  const selectedBlock = selectedUser
    ? blockedMap.get(selectedUser.phoneNormalized) ?? null
    : null;
  const selectedStats = selectedUser
    ? statsByUid.get(selectedUser.uid) ?? computeCustomerDisplayStats(selectedUser, orders)
    : null;
  const selectedClub = selectedUser ? clubByUid.get(selectedUser.uid) ?? null : null;

  const handleDownloadCustomersExcel = () => {
    const { filename, bytes, rowCount } = buildCustomersExcelWorkbook(users, orders);
    downloadExcelBytes(filename, bytes);
    setExportNotice(`${filename} (${rowCount})`);
    window.setTimeout(() => setExportNotice(null), 4000);
  };

  const handleBlock = async () => {
    if (!selectedUser || !blockReason.trim() || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      await blockPhoneAdmin(actor, selectedUser.phoneNormalized, blockReason.trim());
      setBlockReason('');
      await onRefresh();
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const handleUnblock = async () => {
    if (!selectedUser || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      await unblockPhoneAdmin(actor, selectedUser.phoneNormalized);
      await onRefresh();
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header + Download Excel CTA */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#141A15]">
            {t.customers.title}
          </h1>
          <p className="text-sm text-[#566058]">{t.customers.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {exportNotice && (
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#EBF7F0] px-3 py-1.5 text-xs font-semibold text-[#15663C]">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{exportNotice}</span>
            </span>
          )}
          <button
            type="button"
            data-testid="download-customers-excel-btn"
            disabled={loading}
            onClick={handleDownloadCustomersExcel}
            className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#15663C] px-4 text-sm font-bold text-white shadow-xs transition-transform hover:bg-[#105230] active:scale-[0.98] disabled:opacity-50"
          >
            <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{copy.downloadExcel}</span>
          </button>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div
          data-testid="kpi-total-customers"
          className="rounded-xl border border-[#E5E7E4] bg-white p-4"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-[#566058]">
              {copy.kpiTotalCustomers}
            </p>
            <Users className="h-4 w-4 text-[#15663C]" aria-hidden="true" />
          </div>
          <p className="mt-2 font-display text-2xl font-extrabold text-[#141A15] tabular-nums">
            {kpis.totalCustomers}
          </p>
        </div>

        <div
          data-testid="kpi-total-spend"
          className="rounded-xl border border-[#E5E7E4] bg-white p-4"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-[#566058]">
              {copy.kpiTotalSpend}
            </p>
            <Wallet className="h-4 w-4 text-[#15663C]" aria-hidden="true" />
          </div>
          <p className="mt-2 font-display text-2xl font-extrabold text-[#15663C] tabular-nums">
            {formatIqd(kpis.totalSpendIqd, language)}
          </p>
        </div>

        <div
          data-testid="kpi-total-savings"
          className="rounded-xl border border-[#E5E7E4] bg-white p-4"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-[#566058]">
              {copy.kpiTotalSavings}
            </p>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
          </div>
          <p className="mt-2 font-display text-2xl font-extrabold text-emerald-700 tabular-nums">
            {formatIqd(kpis.totalSavingsIqd, language)}
          </p>
        </div>
      </div>

      {/* Club Segment Filters + Search Bar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2" data-testid="customers-club-filters">
          {(
            [
              { id: 'all', label: copy.filterAll, count: users.length },
              {
                id: 'pending_verify',
                label: copy.filterPendingVerify,
                count: segmentCounts.pendingVerify,
              },
              {
                id: 'expiring_7d',
                label: copy.filterExpiring7d,
                count: segmentCounts.expiring7d,
                accent: 'amber',
              },
              { id: 'vip', label: copy.filterVip, count: segmentCounts.vip },
              {
                id: 'founding500',
                label: copy.filterFounding500,
                count: segmentCounts.founding500,
              },
            ] as const
          ).map((tab) => {
            const active = segmentFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                data-testid={`customers-filter-${tab.id}`}
                onClick={() => setSegmentFilter(tab.id)}
                className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border px-3.5 text-xs font-bold transition-colors ${
                  active
                    ? tab.id === 'expiring_7d'
                      ? 'border-amber-500 bg-amber-500 text-slate-950'
                      : 'border-[#2E6F40] bg-[#2E6F40] text-white'
                    : tab.id === 'pending_verify' && tab.count > 0
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
                      : tab.id === 'expiring_7d' && tab.count > 0
                        ? 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                        : 'border-[#D4DAD2] bg-white text-[#3F4841] hover:bg-[#F3F5F2]'
                }`}
              >
                {tab.id === 'pending_verify' && <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />}
                {tab.id === 'expiring_7d' && <Clock className="h-3.5 w-3.5" aria-hidden="true" />}
                {tab.id === 'vip' && <Crown className="h-3.5 w-3.5" aria-hidden="true" />}
                {tab.id === 'founding500' && <CrownVipSvg className="h-3.5 w-3.5" />}
                <span>{tab.label}</span>
                <span
                  className={`rounded-md px-1.5 py-0.5 text-[11px] tabular-nums ${
                    active
                      ? tab.id === 'expiring_7d'
                        ? 'bg-slate-950/15 text-slate-950'
                        : 'bg-white/20 text-white'
                      : 'bg-black/5 text-current'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full lg:max-w-xs">
          <Search
            className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B756D]"
            aria-hidden="true"
          />
          <input
            type="search"
            data-testid="customers-search-input"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.customers.searchPlaceholder}
            className="min-h-[44px] w-full rounded-xl border border-[#D4DAD2] bg-white ps-10 pe-4 text-sm"
          />
        </div>
      </div>

      {/* First-Time Customer Verification Queue (Direct Registration — Call / WhatsApp / Mark Verified) */}
      {(segmentFilter === 'pending_verify' || pendingVerificationQueue.length > 0) && (
        <section
          data-testid="first-time-verification-queue"
          className="space-y-3 rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50/75 to-white p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 font-display text-sm font-extrabold text-emerald-950">
                <ShieldCheck className="h-4 w-4 shrink-0 text-[#2E6F40]" aria-hidden="true" />
                <span>
                  {copy.verifyQueueTitle} ({pendingVerificationQueue.length})
                </span>
              </h2>
              <p className="mt-0.5 text-xs text-emerald-900/80">
                {copy.verifyQueueSubtitle}
              </p>
            </div>
          </div>

          {pendingVerificationQueue.length === 0 ? (
            <p className="rounded-xl border border-emerald-200/70 bg-white px-3.5 py-3 text-xs font-medium text-[#566058]">
              {t.common.empty}
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
              {pendingVerificationQueue
                .slice(0, segmentFilter === 'pending_verify' ? 50 : 8)
                .map((u) => {
                  const phoneDigits = (u.phoneNormalized || u.phoneDisplay || u.phone || '').replace(/\D/g, '');
                  const coords = u.location ?? u.gps ?? null;
                  const neighborhood = (u.neighborhoodNote || u.addressText || '').trim() || 'Erbil';
                  const isVerifying = verifyingUid === u.uid;
                  return (
                    <div
                      key={`verify-${u.uid}`}
                      data-testid={`pending-customer-card-${u.uid}`}
                      className="flex flex-col justify-between gap-2.5 rounded-xl border border-emerald-200 bg-white p-3.5 shadow-2xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="truncate text-sm font-extrabold text-[#141A15]">
                              {u.fullName || u.name || '—'}
                            </p>
                            {u.whatsappEnabled !== false && (
                              <span className="rounded-md bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-[#2E6F40]">
                                {copy.hasWhatsappTag}
                              </span>
                            )}
                          </div>
                          <p dir="ltr" className="mt-0.5 font-mono text-xs font-semibold text-slate-700 tabular-nums text-start">
                            {u.phoneDisplay || u.phone || u.phoneNormalized}
                          </p>
                          <p className="mt-0.5 truncate text-xs text-slate-500">
                            {neighborhood}
                          </p>
                        </div>
                        {coords && (
                          <a
                            href={`https://maps.google.com/?q=${coords.lat},${coords.lng}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-bold text-[#2E6F40] hover:bg-emerald-100"
                          >
                            <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{copy.openMap}</span>
                          </a>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {phoneDigits && (
                          <a
                            href={`tel:+${phoneDigits}`}
                            data-testid={`verify-call-btn-${u.uid}`}
                            className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-slate-800 hover:bg-slate-100"
                          >
                            <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{copy.callBtn}</span>
                          </a>
                        )}
                        {phoneDigits && (
                          <a
                            href={`https://wa.me/${phoneDigits}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            data-testid={`verify-whatsapp-btn-${u.uid}`}
                            className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-xs font-bold text-[#2E6F40] hover:bg-emerald-100"
                          >
                            <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{copy.whatsappBtn}</span>
                          </a>
                        )}
                        <button
                          type="button"
                          data-testid={`mark-verified-btn-${u.uid}`}
                          disabled={isVerifying}
                          onClick={() => void handleMarkCustomerVerified(u)}
                          className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#2E6F40] px-3 text-xs font-extrabold text-white transition hover:bg-[#116430] disabled:opacity-60"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{copy.markVerifiedBtn}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
            </div>
          )}
        </section>
      )}

      {/* Day 23 Expiry Reminder Queue (WhatsApp Nudges) */}
      {(segmentFilter === 'expiring_7d' || expiringUsersQueue.length > 0) && (
        <section
          data-testid="day23-expiry-reminder-queue"
          className="space-y-3 rounded-2xl border border-amber-300 bg-gradient-to-br from-amber-50/85 to-white p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="min-w-0">
              <h2 className="flex items-center gap-2 font-display text-sm font-extrabold text-amber-950">
                <Clock className="h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
                <span>
                  {copy.expiryQueueTitle} ({expiringUsersQueue.length})
                </span>
              </h2>
              <p className="mt-0.5 text-xs text-amber-900/80">{copy.expiryQueueSubtitle}</p>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-bold text-amber-900">{copy.nudgeLangLabel}</span>
              {(['ku', 'ar', 'en'] as const).map((lng) => (
                <button
                  key={lng}
                  type="button"
                  onClick={() => setNudgeLang(lng)}
                  className={`min-h-[32px] rounded-lg px-2.5 text-[11px] font-extrabold uppercase ${
                    nudgeLang === lng
                      ? 'bg-[#2E6F40] text-white'
                      : 'border border-amber-300 bg-white text-amber-900'
                  }`}
                >
                  {lng}
                </button>
              ))}
            </div>
          </div>

          {expiringUsersQueue.length === 0 ? (
            <p className="rounded-xl border border-amber-200/70 bg-white px-3.5 py-3 text-xs font-medium text-[#566058]">
              {t.common.empty}
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
              {expiringUsersQueue
                .slice(0, segmentFilter === 'expiring_7d' ? 30 : 6)
                .map(({ user, club }) => {
                  const expiringIqd = club?.wallet.expiringWithin7DaysIqd ?? 0;
                  const daysLeft = club?.wallet.soonest7DayExpiryDays ?? 7;
                  const { whatsappUrl } = buildExpiringCashBankWhatsAppNudge({
                    user,
                    expiringIqd,
                    daysLeft,
                    lang: nudgeLang,
                  });
                  return (
                    <div
                      key={`exp-${user.uid}`}
                      className="flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-white px-3.5 py-2.5 shadow-2xs"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-extrabold text-[#141A15]">
                          {user.fullName || user.name || user.phoneDisplay}
                        </p>
                        <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[#566058]">
                          <span className="font-bold text-amber-800 tabular-nums">
                            {formatIqd(expiringIqd, language)}
                          </span>
                          <span>·</span>
                          <span className="rounded bg-amber-100 px-1.5 py-0.5 font-bold text-amber-900 tabular-nums">
                            {copy.expiresInDays.replace('{days}', String(daysLeft))}
                          </span>
                        </p>
                      </div>
                      <a
                        href={whatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        data-testid={`whatsapp-expiry-nudge-${user.uid}`}
                        className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl bg-[#2E6F40] px-3 text-xs font-bold text-white transition-colors hover:bg-[#116430]"
                      >
                        <MessageCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>{copy.sendWhatsappNudge}</span>
                      </a>
                    </div>
                  );
                })}
            </div>
          )}
        </section>
      )}

      {/* Customers Table */}
      <div className="overflow-x-auto rounded-xl border border-[#E5E7E4] bg-white">
        {loading ? (
          <div className="p-8 text-center text-sm text-[#616B63]">
            {t.common.loading}
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#616B63]">
            {t.common.empty}
          </div>
        ) : (
          <table className="w-full min-w-[960px] border-collapse text-start text-sm">
            <thead>
              <tr className="border-b border-[#E5E7E4] bg-[#FAFBF9] text-xs font-semibold text-[#566058]">
                <th className="px-4 py-3 text-start">{copy.colName}</th>
                <th className="px-4 py-3 text-start">{copy.colPhoneWhatsapp}</th>
                <th className="px-4 py-3 text-end">{copy.colOrders}</th>
                <th className="px-4 py-3 text-end">{copy.colBought}</th>
                <th className="px-4 py-3 text-end">{copy.colSavings}</th>
                <th className="px-4 py-3 text-end">{copy.colCashBank}</th>
                <th className="px-4 py-3 text-start">{copy.colNeighborhood}</th>
                <th className="px-4 py-3 text-start">{copy.colMap}</th>
                <th className="px-4 py-3 text-start">{copy.colStatus}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECEFEA]">
              {filteredUsers.map((u) => {
                const st = statsByUid.get(u.uid);
                const club = clubByUid.get(u.uid);
                const isBlocked = blockedMap.has(u.phoneNormalized);
                const coords = u.location ?? u.gps ?? null;
                const displayName = u.fullName || u.name || '—';
                const phoneText = u.phoneDisplay || u.phone || u.phoneNormalized;
                const waText = u.whatsappNumber && u.whatsappNumber !== phoneText
                  ? u.whatsappNumber
                  : null;
                const neighborhood = (u.neighborhoodNote || u.addressText || '').trim() || '—';
                const activeCashBank = club?.wallet.availableBalanceIqd ?? st?.walletBalanceIqd ?? 0;
                const expiringIqd = club?.wallet.expiringWithin7DaysIqd ?? 0;
                const tier = club?.status.tier ?? 'silver';

                return (
                  <tr
                    key={u.uid}
                    onClick={() => setSelectedUser(u)}
                    className="cursor-pointer hover:bg-[#F7FAF8]"
                  >
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="font-semibold text-[#141A15]">{displayName}</p>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-extrabold uppercase ${
                            tier === 'platinum'
                              ? 'border border-amber-400/70 bg-slate-900 text-amber-300'
                              : tier === 'gold'
                                ? 'bg-amber-100 text-amber-900'
                                : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {tier}
                        </span>
                        {club?.status.isFoundingMember && (
                          <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-[#2E6F40]">
                            F500
                          </span>
                        )}
                      </div>
                      {u.createdAt && (
                        <p className="text-[11px] text-[#616B63]">
                          {formatJoinedDateIso(u.createdAt)}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <p dir="ltr" className="text-xs font-semibold text-[#141A15] tabular-nums text-start">
                        {phoneText}
                      </p>
                      {waText && (
                        <p dir="ltr" className="text-[11px] text-emerald-700 tabular-nums text-start">
                          WA: {waText}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-end font-bold tabular-nums text-[#141A15]">
                      {st?.totalOrders ?? 0}
                    </td>
                    <td className="px-4 py-3 text-end font-semibold tabular-nums text-[#141A15]">
                      {formatIqd(st?.totalBoughtIqd ?? 0, language)}
                    </td>
                    <td className="px-4 py-3 text-end font-semibold tabular-nums text-emerald-700">
                      {formatIqd(st?.totalSavingsIqd ?? 0, language)}
                    </td>
                    <td className="px-4 py-3 text-end font-semibold tabular-nums text-[#15663C]">
                      <div>{formatIqd(activeCashBank, language)}</div>
                      {expiringIqd > 0 && (
                        <div className="mt-0.5 inline-block rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                          {copy.expiresInDays.replace(
                            '{days}',
                            String(club?.wallet.soonest7DayExpiryDays ?? 7)
                          )}
                        </div>
                      )}
                    </td>
                    <td className="max-w-[200px] truncate px-4 py-3 text-xs text-[#4E5750]">
                      {neighborhood}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {coords ? (
                        <a
                          href={`https://maps.google.com/?q=${coords.lat},${coords.lng}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#CBE7D5] bg-[#EFF6F2] px-2.5 py-1 text-[11px] font-bold text-[#15663C] hover:bg-[#DCF0E4]"
                        >
                          <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                          <span>{copy.openMap}</span>
                          <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                        </a>
                      ) : (
                        <span className="text-[11px] text-[#78827A]">{copy.noMap}</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold">
                      {isBlocked ? (
                        <span className="rounded-lg bg-[#FEE2E2] px-2.5 py-1 text-[#991B1B]">
                          {t.customers.blockedBadge}
                        </span>
                      ) : u.verificationStatus === 'verified' || u.isVerified || u.whatsappVerified ? (
                        <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-[#2E6F40]">
                          {copy.verifiedBadge}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2.5 py-1 text-amber-800">
                          {copy.pendingBadge}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Customer Detail Drawer */}
      {selectedUser && selectedStats && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          onClick={() => setSelectedUser(null)}
        >
          <div
            className="flex h-full w-full max-w-lg flex-col bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#E5E7E4] px-5 py-3">
              <div>
                <h2 className="font-display text-lg font-bold text-[#141A15]">
                  {selectedUser.fullName || selectedUser.name}
                </h2>
                <p dir="ltr" className="text-xs text-[#616B63] tabular-nums text-start">
                  {selectedUser.phoneDisplay} ({selectedUser.phoneNormalized})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedUser(null)}
                aria-label={t.common.close}
                className="flex h-12 w-12 items-center justify-center rounded-xl"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-5">
              {/* Summary Strip */}
              <div className="grid grid-cols-2 gap-3 text-center sm:grid-cols-4">
                <div className="rounded-xl border border-[#E5E7E4] bg-[#FAFBF9] p-3">
                  <p className="text-[11px] text-[#616B63]">{copy.colOrders}</p>
                  <p className="mt-1 font-display text-lg font-bold tabular-nums">
                    {selectedStats.totalOrders}
                  </p>
                </div>
                <div className="rounded-xl border border-[#E5E7E4] bg-[#FAFBF9] p-3">
                  <p className="text-[11px] text-[#616B63]">{copy.colBought}</p>
                  <p className="mt-1 font-display text-sm font-bold text-[#15663C] tabular-nums">
                    {formatIqd(selectedStats.totalBoughtIqd, language)}
                  </p>
                </div>
                <div className="rounded-xl border border-[#E5E7E4] bg-[#FAFBF9] p-3">
                  <p className="text-[11px] text-[#616B63]">{copy.colSavings}</p>
                  <p className="mt-1 font-display text-sm font-bold text-emerald-700 tabular-nums">
                    {formatIqd(selectedStats.totalSavingsIqd, language)}
                  </p>
                </div>
                <div className="rounded-xl border border-[#E5E7E4] bg-[#FAFBF9] p-3">
                  <p className="text-[11px] text-[#616B63]">{copy.colCashBank}</p>
                  <p className="mt-1 font-display text-sm font-bold text-[#15663C] tabular-nums">
                    {formatIqd(
                      selectedClub?.wallet.availableBalanceIqd ?? selectedStats.walletBalanceIqd,
                      language
                    )}
                  </p>
                </div>
              </div>

              {/* SupperMart Club Status & Expiring Credit Nudge inside Drawer */}
              {selectedClub && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#DCE5DE] bg-[#F8FAFC] p-3.5 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-md px-2 py-0.5 text-[11px] font-extrabold uppercase ${
                        selectedClub.status.tier === 'platinum'
                          ? 'border border-amber-400/70 bg-slate-900 text-amber-300'
                          : selectedClub.status.tier === 'gold'
                            ? 'bg-amber-400 text-slate-950'
                            : 'bg-slate-200 text-slate-800'
                      }`}
                    >
                      {selectedClub.status.tier} · {selectedClub.status.memberId}
                    </span>
                    {selectedClub.status.isFoundingMember && (
                      <span className="rounded-md bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-[#2E6F40]">
                        Founding 500
                      </span>
                    )}
                  </div>
                  {selectedClub.wallet.expiringWithin7DaysIqd > 0 && (
                    <a
                      href={
                        buildExpiringCashBankWhatsAppNudge({
                          user: selectedUser,
                          expiringIqd: selectedClub.wallet.expiringWithin7DaysIqd,
                          daysLeft: selectedClub.wallet.soonest7DayExpiryDays ?? 7,
                          lang: nudgeLang,
                        }).whatsappUrl
                      }
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#2E6F40] px-3 text-[11px] font-bold text-white hover:bg-[#116430]"
                    >
                      <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {copy.sendWhatsappNudge} (
                        {formatIqd(selectedClub.wallet.expiringWithin7DaysIqd, language)})
                      </span>
                    </a>
                  )}
                </div>
              )}

              {/* Contact & Location Details */}
              <div className="space-y-2 rounded-xl border border-[#E5E7E4] bg-[#FAFBF9] p-4 text-xs">
                <p>
                  <span className="font-semibold text-[#566058]">{copy.whatsappLabel}: </span>
                  <span dir="ltr" className="font-mono font-semibold text-[#141A15]">
                    {selectedUser.whatsappNumber || selectedUser.phoneDisplay}
                  </span>
                </p>
                <p>
                  <span className="font-semibold text-[#566058]">{copy.colNeighborhood}: </span>
                  <span className="text-[#141A15]">
                    {selectedUser.neighborhoodNote || selectedUser.addressText || '—'}
                  </span>
                </p>
                {selectedUser.createdAt && (
                  <p>
                    <span className="font-semibold text-[#566058]">{copy.joinedLabel}: </span>
                    <span className="text-[#141A15]">
                      {formatJoinedDateIso(selectedUser.createdAt)}
                    </span>
                  </p>
                )}
                {(selectedUser.location ?? selectedUser.gps) && (
                  <a
                    href={`https://maps.google.com/?q=${(selectedUser.location ?? selectedUser.gps)!.lat},${(selectedUser.location ?? selectedUser.gps)!.lng}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-[#CBE7D5] bg-white px-3 py-1.5 font-bold text-[#15663C] hover:bg-[#EFF6F2]"
                  >
                    <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{copy.openMap}</span>
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                )}

                {selectedUser.verificationStatus !== 'verified' &&
                  !selectedUser.isVerified &&
                  !selectedUser.whatsappVerified && (
                    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#E5E7E4] pt-3">
                      <button
                        type="button"
                        disabled={verifyingUid === selectedUser.uid}
                        onClick={() => void handleMarkCustomerVerified(selectedUser)}
                        className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#2E6F40] px-3 text-xs font-extrabold text-white hover:bg-[#116430] disabled:opacity-60"
                      >
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        <span>{copy.markVerifiedBtn}</span>
                      </button>
                    </div>
                  )}
              </div>

              {/* Block / Unblock Control */}
              {selectedBlock ? (
                <div className="space-y-3 rounded-xl border border-[#F0C9C4] bg-[#FDF2F0] p-4">
                  <p className="text-xs font-bold text-[#9A2E20]">
                    {t.customers.blockedBadge}: {selectedBlock.reason}
                  </p>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleUnblock()}
                    className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#15663C] px-4 text-xs font-bold text-white"
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    <span>{t.customers.unblockNumber}</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5 rounded-xl border border-[#E5E7E4] bg-[#FAFBF9] p-4">
                  <label className="block text-xs font-semibold text-[#3F4841]">
                    {t.customers.blockReasonLabel} *
                  </label>
                  <input
                    type="text"
                    value={blockReason}
                    onChange={(e) => setBlockReason(e.target.value)}
                    placeholder="e.g. Repeated fake orders"
                    className="min-h-[48px] w-full rounded-xl border border-[#D4DAD2] bg-white px-3.5 text-xs"
                  />
                  <button
                    type="button"
                    disabled={busy || !blockReason.trim()}
                    onClick={() => void handleBlock()}
                    className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#B42318] px-4 text-xs font-bold text-white disabled:opacity-40"
                  >
                    <Ban className="h-4 w-4" aria-hidden="true" />
                    <span>{t.customers.blockNumber}</span>
                  </button>
                </div>
              )}

              {/* Order History */}
              <section className="space-y-2.5">
                <h3 className="text-xs font-bold text-[#3F4841]">
                  {t.customers.orderHistory} ({selectedStats.orders.length})
                </h3>
                {selectedStats.orders.length === 0 ? (
                  <p className="text-xs text-[#78827A]">{t.common.empty}</p>
                ) : (
                  <ul className="space-y-2">
                    {selectedStats.orders.map((order) => (
                      <li
                        key={order.id}
                        className="flex items-center justify-between rounded-xl border border-[#E5E7E4] p-3 text-xs"
                      >
                        <div>
                          <p className="font-mono font-bold text-[#141A15]">
                            {order.orderNumber} · {order.status}
                          </p>
                          <p className="text-[#616B63]">
                            {formatOrderTimestamp(order.createdAtMs, language)}
                          </p>
                        </div>
                        <span className="font-bold text-[#15663C] tabular-nums">
                          {formatIqd(order.grandTotal, language)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
