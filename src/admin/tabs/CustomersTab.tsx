import { useMemo, useRef, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Download,
  ExternalLink,
  MapPin,
  Search,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { formatIqd, formatOrderTimestamp } from '../../i18n/format';
import type {
  BlockedPhoneRecord,
  Language,
  OrderRecord,
  UserProfile,
} from '../../types/grocery';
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
  const [selectedUser, setSelectedUser] = useState<UserProfile | null>(null);
  const [blockReason, setBlockReason] = useState('');
  const [busy, setBusy] = useState(false);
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
    if (!q) return users;
    return users.filter((u) =>
      `${u.fullName} ${u.name ?? ''} ${u.phoneDisplay} ${u.phoneNormalized} ${u.whatsappNumber ?? ''} ${u.neighborhoodNote ?? ''} ${u.addressText}`
        .toLowerCase()
        .includes(q)
    );
  }, [search, users]);

  const selectedBlock = selectedUser
    ? blockedMap.get(selectedUser.phoneNormalized) ?? null
    : null;
  const selectedStats = selectedUser
    ? statsByUid.get(selectedUser.uid) ?? computeCustomerDisplayStats(selectedUser, orders)
    : null;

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

      {/* Search Bar */}
      <div className="relative max-w-md">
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
          className="min-h-[48px] w-full rounded-xl border border-[#D4DAD2] bg-white ps-10 pe-4 text-sm"
        />
      </div>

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
                const isBlocked = blockedMap.has(u.phoneNormalized);
                const coords = u.location ?? u.gps ?? null;
                const displayName = u.fullName || u.name || '—';
                const phoneText = u.phoneDisplay || u.phone || u.phoneNormalized;
                const waText = u.whatsappNumber && u.whatsappNumber !== phoneText
                  ? u.whatsappNumber
                  : null;
                const neighborhood = (u.neighborhoodNote || u.addressText || '').trim() || '—';

                return (
                  <tr
                    key={u.uid}
                    onClick={() => setSelectedUser(u)}
                    className="cursor-pointer hover:bg-[#F7FAF8]"
                  >
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#141A15]">{displayName}</p>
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
                      {formatIqd(st?.walletBalanceIqd ?? 0, language)}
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
                      ) : (
                        <span className="text-[#15663C]">{copy.activeBadge}</span>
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
                    {formatIqd(selectedStats.walletBalanceIqd, language)}
                  </p>
                </div>
              </div>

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
