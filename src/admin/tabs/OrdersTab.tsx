import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Clock,
  ExternalLink,
  Loader2,
  MapPin,
  MessageCircle,
  Phone,
  Search,
  Send,
  Sparkles,
  Trash2,
  Truck,
  Wallet,
  X,
} from 'lucide-react';
import { formatIqd, formatOrderTimestamp, getNameByLang } from '../../i18n/format';
import { TRANSLATIONS } from '../../i18n/translations';
import type {
  CmsTranslationsDoc,
  Language,
  OrderAdminNote,
  OrderRecord,
  OrderStatus,
} from '../../types/grocery';
import {
  buildCustomerConfirmationWhatsAppUrl,
  buildDeliveredThankYouWhatsAppUrl,
  computeCustomerLifetimeSavingsFromOrders,
} from '../../utils/adminLogic';
import type { AdminDictionary } from '../i18n/adminTranslations';
import {
  addOrderAdminNote,
  assignOrderDriverAdmin,
  blockPhoneAdmin,
  refundOrderWalletOnCancelAdmin,
  settleOrderDeliveredRewardsAdmin,
  subscribeToOrderAdminNotes,
  updateOrderStatusAdmin,
  type AdminActor,
  type DeliveredSettlementPayload,
} from '../services/adminFirestoreService';
import { fetchRewardRules, fetchUserRewardsSnapshot } from '../../services/firestoreService';
import { triggerOrderStatusPushAdmin } from '../../services/oneSignalPushService';
import { sendAdminOrderArrivedWebPush } from '../../utils/webPushSubscription';
import { sendAdminOrderDeliveredOneSignalPush } from '../../utils/oneSignalPush';

import { formatPackingDuration } from '../../utils/warehouseLogic';

interface OrdersTabProps {
  t: AdminDictionary;
  language: Language;
  actor: AdminActor;
  orders: OrderRecord[];
  loading: boolean;
  cms?: CmsTranslationsDoc;
  onOpenResetOrders?: () => void;
}

const ALL_STATUSES: OrderStatus[] = [
  'Pending',
  'New',
  'Called',
  'Confirmed',
  'Packing',
  'Ready for Pickup',
  'Bought',
  'Accepted',
  'On the Way',
  'Delivered',
  'Cancelled',
  'Fake',
];

function playSubtleNewOrderTone(): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.setValueAtTime(880, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.36);
  } catch {
    // Browser autoplay policy may block audio until first click
  }
}

export function OrdersTab({
  t,
  language,
  actor,
  orders,
  loading,
  cms,
  onOpenResetOrders,
}: OrdersTabProps) {
  const [statusFilter, setStatusFilter] = useState<'All' | OrderStatus>('All');
  const [dateFilter, setDateFilter] = useState<'all' | 'today' | '7d' | 'custom'>('all');
  const [customDate, setCustomDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [search, setSearch] = useState('');
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [newOrderToast, setNewOrderToast] = useState<string | null>(null);
  const [pushToast, setPushToast] = useState<{
    tone: 'success' | 'info' | 'error';
    text: string;
  } | null>(null);

  // Admin notes for selected order
  const [notes, setNotes] = useState<OrderAdminNote[]>([]);
  const [noteInput, setNoteInput] = useState('');
  const [savingNote, setSavingNote] = useState(false);

  // Status & Fake confirmation modal
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [pendingStatus, setPendingStatus] = useState<OrderStatus | null>(null);
  const updatingStatusRef = useRef(false);
  const [fakeModalOpen, setFakeModalOpen] = useState(false);
  const [blockWithFake, setBlockWithFake] = useState(false);
  const [blockReason, setBlockReason] = useState('Fake order');
  const [actionError, setActionError] = useState<string | null>(null);

  // Driver assignment for selected order
  const [driverNameInput, setDriverNameInput] = useState('');
  const [driverPhoneInput, setDriverPhoneInput] = useState('');
  const [savingDriver, setSavingDriver] = useState(false);
  const [driverNotice, setDriverNotice] = useState<string | null>(null);

  const prevNewIdsRef = useRef<Set<string> | null>(null);

  // Detect newly arriving 'New' orders in real time
  useEffect(() => {
    const currentNewIds = new Set(
      orders.filter((o) => o.status === 'New').map((o) => o.id)
    );
    if (prevNewIdsRef.current !== null) {
      for (const id of currentNewIds) {
        if (!prevNewIdsRef.current.has(id)) {
          const arriving = orders.find((o) => o.id === id);
          setNewOrderToast(arriving ? `${t.orders.newOrderAlert}: ${arriving.orderNumber}` : t.orders.newOrderAlert);
          playSubtleNewOrderTone();
          break;
        }
      }
    }
    prevNewIdsRef.current = currentNewIds;
  }, [orders, t.orders.newOrderAlert]);

  useEffect(() => {
    if (!newOrderToast) return;
    const timer = window.setTimeout(() => setNewOrderToast(null), 6000);
    return () => window.clearTimeout(timer);
  }, [newOrderToast]);

  useEffect(() => {
    if (!pushToast) return;
    const timer = window.setTimeout(() => setPushToast(null), 6500);
    return () => window.clearTimeout(timer);
  }, [pushToast]);

  const selectedOrder = useMemo(
    () => orders.find((o) => o.id === selectedOrderId) ?? null,
    [orders, selectedOrderId]
  );

  const selectedCustomerSavings = useMemo(() => {
    if (!selectedOrder) {
      return { lifetimeSavings: 0, deliveredOrderCount: 0 };
    }
    return computeCustomerLifetimeSavingsFromOrders(orders, selectedOrder);
  }, [orders, selectedOrder]);

  useEffect(() => {
    setDriverNameInput(selectedOrder?.driverName ?? '');
    setDriverPhoneInput(selectedOrder?.driverPhone ?? '');
    setDriverNotice(null);
  }, [selectedOrder?.id, selectedOrder?.driverName, selectedOrder?.driverPhone]);

  // Subscribe to admin-only notes subcollection when an order drawer is open
  useEffect(() => {
    if (!selectedOrderId) {
      setNotes([]);
      return;
    }
    const unsub = subscribeToOrderAdminNotes(
      selectedOrderId,
      (liveNotes) => setNotes(liveNotes),
      () => setNotes([])
    );
    return () => unsub();
  }, [selectedOrderId]);

  const filteredOrders = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const q = search.trim().toLowerCase();

    return orders.filter((order) => {
      if (statusFilter !== 'All' && order.status !== statusFilter) return false;

      if (dateFilter === 'today' && order.createdAtMs < startOfToday) return false;
      if (dateFilter === '7d' && order.createdAtMs < sevenDaysAgo) return false;
      if (dateFilter === 'custom' && customDate) {
        const orderDate = new Date(order.createdAtMs).toISOString().slice(0, 10);
        if (orderDate !== customDate) return false;
      }

      if (q) {
        const hay = `${order.orderNumber} ${order.phoneDisplay} ${order.phoneNormalized} ${order.customerName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [customDate, dateFilter, orders, search, statusFilter]);

  const newOrderCount = useMemo(
    () => orders.filter((o) => o.status === 'New').length,
    [orders]
  );

  const handleStatusChange = async (nextStatus: OrderStatus) => {
    if (!selectedOrder || updatingStatusRef.current) return;
    if (nextStatus === 'Fake') {
      setFakeModalOpen(true);
      setBlockWithFake(false);
      setBlockReason('Fake order');
      return;
    }
    updatingStatusRef.current = true;
    setUpdatingStatus(true);
    setPendingStatus(nextStatus);
    setActionError(null);
    try {
      const orderSnapshot = selectedOrder;
      await updateOrderStatusAdmin(actor, orderSnapshot, nextStatus);

      if (nextStatus === 'Delivered') {
        const hasWebPushSub = Boolean(orderSnapshot.pushSubscription);

        void (async () => {
          let settledSummary = '';
          let pushAlreadySent = false;

          // 1. Server-authoritative Cash Bank + Streak + Scratch Card + OneSignal push endpoint
          if (orderSnapshot.userId) {
            try {
              const [rewardRules, userRewards] = await Promise.all([
                fetchRewardRules().catch(() => undefined),
                fetchUserRewardsSnapshot(orderSnapshot.userId).catch(() => null),
              ]);
              const resp = await fetch('/.netlify/functions/on-order-delivered', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  orderId: orderSnapshot.id,
                  orderNumber: orderSnapshot.orderNumber,
                  userId: orderSnapshot.userId,
                  subscriptionId: orderSnapshot.oneSignalSubscriptionId || undefined,
                  department: orderSnapshot.departmentId || 'grocery',
                  lang: orderSnapshot.customerLanguage || language,
                  savingsIqd: orderSnapshot.totalSavings || 0,
                  subtotalIqd: orderSnapshot.subtotal || 0,
                  deliveryFeeIqd: orderSnapshot.deliveryFee || 0,
                  walletUsedIqd: orderSnapshot.walletUsed || 0,
                  cashbackEarnedIqd: orderSnapshot.cashbackEarned,
                  grossMarginIqd: orderSnapshot.grossMarginIqd,
                  alreadyCredited: orderSnapshot.cashbackCredited === true,
                  currentStreakCount:
                    userRewards?.streak?.completedOrders ??
                    userRewards?.streak?.completedOrdersInWindow ??
                    0,
                  streakWindowStartMs:
                    userRewards?.streak?.windowStartMs ??
                    userRewards?.streak?.windowStartedAtMs ??
                    0,
                  hasPendingReferral: true,
                  rules: rewardRules,
                }),
              });

              if (resp.ok) {
                const payload = (await resp.json()) as {
                  ok?: boolean;
                  settlement?: DeliveredSettlementPayload;
                  push?: { sent?: boolean; error?: string };
                };
                if (payload.ok && payload.settlement) {
                  const res = await settleOrderDeliveredRewardsAdmin(
                    actor,
                    orderSnapshot,
                    payload.settlement
                  );
                  if (res.settled && res.totalCreditedIqd > 0) {
                    settledSummary = ` · +${formatIqd(res.totalCreditedIqd, language)} Cash Bank`;
                  }
                }
                if (payload.push?.sent) {
                  pushAlreadySent = true;
                  setPushToast({
                    tone: 'success',
                    text: `${t.orders.webPushSentToast.replace(
                      '{orderNumber}',
                      orderSnapshot.orderNumber
                    )}${settledSummary}`,
                  });
                }
              }
            } catch (err) {
              console.warn('on-order-delivered settlement fallback:', err);
            }
          }

          if (pushAlreadySent) return;

          const oneSignalResult = await sendAdminOrderDeliveredOneSignalPush({
            order: orderSnapshot,
            fallbackLanguage: language,
          });

          if (oneSignalResult.status === 'sent') {
            setPushToast({
              tone: 'success',
              text: `${t.orders.webPushSentToast.replace(
                '{orderNumber}',
                orderSnapshot.orderNumber
              )}${settledSummary}`,
            });
            return;
          }

          if (hasWebPushSub) {
            const webPushResult = await sendAdminOrderArrivedWebPush({
              order: orderSnapshot,
              fallbackLanguage: language,
            });
            if (webPushResult.status === 'sent') {
              setPushToast({
                tone: 'success',
                text: `${t.orders.webPushSentToast.replace(
                  '{orderNumber}',
                  orderSnapshot.orderNumber
                )}${settledSummary}`,
              });
              return;
            }
          }

          if (oneSignalResult.status === 'not_configured') {
            setPushToast({
              tone: 'info',
              text: `${t.orders.pushSkippedToast}${settledSummary}`,
            });
          } else if (oneSignalResult.status === 'no_user') {
            setPushToast({
              tone: 'info',
              text: `${t.orders.webPushNotEnabledToast}${settledSummary}`,
            });
          } else {
            setPushToast({
              tone: 'error',
              text: `${t.orders.webPushFailedToast.replace(
                '{reason}',
                oneSignalResult.error || 'OneSignal push error'
              )}${settledSummary}`,
            });
          }
        })();
      } else if (nextStatus === 'Cancelled') {
        void refundOrderWalletOnCancelAdmin(actor, orderSnapshot).then((res) => {
          if (res.refunded && res.refundedIqd > 0) {
            setPushToast({
              tone: 'info',
              text: `Refunded ${formatIqd(res.refundedIqd, language)} Cash Bank to customer wallet.`,
            });
          }
        });
      } else if (nextStatus === 'Confirmed') {
        void triggerOrderStatusPushAdmin({
          order: orderSnapshot,
          nextStatus,
          allOrders: orders,
          fallbackLanguage: language,
        }).then((pushResult) => {
          if (pushResult.status === 'sent') {
            setPushToast({
              tone: 'success',
              text: t.orders.pushSentToast.replace(
                '{orderNumber}',
                orderSnapshot.orderNumber
              ),
            });
          } else if (
            pushResult.status === 'not_configured' ||
            pushResult.status === 'disabled'
          ) {
            setPushToast({
              tone: 'info',
              text: t.orders.pushSkippedToast,
            });
          } else {
            setPushToast({
              tone: 'error',
              text: t.orders.pushFailedToast.replace(
                '{reason}',
                pushResult.message || 'API error'
              ),
            });
          }
        });
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Status update failed');
    } finally {
      updatingStatusRef.current = false;
      setUpdatingStatus(false);
      setPendingStatus(null);
    }
  };

  const handleConfirmFake = async () => {
    if (!selectedOrder || updatingStatusRef.current) return;
    updatingStatusRef.current = true;
    setUpdatingStatus(true);
    setPendingStatus('Fake');
    setActionError(null);
    try {
      await updateOrderStatusAdmin(actor, selectedOrder, 'Fake');
      await refundOrderWalletOnCancelAdmin(actor, selectedOrder);
      if (actor.role === 'owner' && blockWithFake && blockReason.trim()) {
        await blockPhoneAdmin(actor, selectedOrder.phoneNormalized, blockReason.trim());
      }
      setFakeModalOpen(false);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to update order');
    } finally {
      updatingStatusRef.current = false;
      setUpdatingStatus(false);
      setPendingStatus(null);
    }
  };

  const handleSaveDriver = async () => {
    if (!selectedOrder || !driverNameInput.trim()) return;
    setSavingDriver(true);
    setDriverNotice(null);
    try {
      await assignOrderDriverAdmin(
        actor,
        selectedOrder,
        driverNameInput,
        driverPhoneInput
      );
      setDriverNotice(t.common.saved);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Driver save failed');
    } finally {
      setSavingDriver(false);
    }
  };

  const handleAddNote = async () => {
    if (!selectedOrder || !noteInput.trim()) return;
    setSavingNote(true);
    try {
      await addOrderAdminNote(actor, selectedOrder.id, selectedOrder.orderNumber, noteInput);
      setNoteInput('');
    } finally {
      setSavingNote(false);
    }
  };

  const statusLabel = (s: OrderStatus) => {
    if (s === 'Fake') return 'Fake';
    return TRANSLATIONS[language].orders.statuses[s];
  };

  const statusTone = (s: OrderStatus) => {
    if (s === 'New') return 'bg-[#FEF3C7] text-[#92400E]';
    if (s === 'On the Way') return 'bg-[#D1FAE5] text-[#065F46]';
    if (s === 'Delivered') return 'bg-[#DCFCE7] text-[#166534]';
    if (s === 'Fake' || s === 'Cancelled') return 'bg-[#FEE2E2] text-[#991B1B]';
    return 'bg-[#EFF6F2] text-[#15663C]';
  };

  const mapsLink = selectedOrder
    ? selectedOrder.googleMapsUrl ||
      (selectedOrder.gps
        ? `https://maps.google.com/?q=${selectedOrder.gps.lat},${selectedOrder.gps.lng}`
        : '')
    : '';

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#141A15]">
            {t.orders.title}
          </h1>
          <p className="text-sm text-[#566058]">{t.orders.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {newOrderCount > 0 && (
            <div className="inline-flex items-center gap-2 rounded-xl border border-[#F5D08A] bg-[#FEF9EE] px-4 py-2 text-xs font-bold text-[#92400E] tabular-nums">
              <Bell className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {newOrderCount} {statusLabel('New')}
              </span>
            </div>
          )}

          {onOpenResetOrders && actor.role === 'owner' && (
            <button
              type="button"
              data-testid="orders-open-reset-modal-btn"
              onClick={onOpenResetOrders}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border-2 border-rose-500 bg-white px-4 text-xs font-extrabold text-rose-700 transition hover:bg-rose-50 active:scale-[0.98]"
            >
              <Trash2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {language === 'ku'
                  ? 'سڕینەوەی داواکارییەکان'
                  : language === 'ar'
                    ? 'حذف الطلبات والسجل'
                    : 'Delete Orders / Reset History'}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Live New Order Toast */}
      {newOrderToast && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-xl border border-[#BCE0CA] bg-[#15663C] px-4 py-3 text-sm font-semibold text-white"
        >
          <span className="flex items-center gap-2">
            <Bell className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{newOrderToast}</span>
          </span>
          <button
            type="button"
            onClick={() => setNewOrderToast(null)}
            aria-label={t.common.close}
            className="flex h-10 w-10 items-center justify-center rounded-lg hover:bg-white/10"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Non-blocking Mobile Push Status Toast */}
      {pushToast && (
        <div
          role="status"
          data-testid="admin-push-toast"
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-semibold sm:text-sm ${
            pushToast.tone === 'success'
              ? 'border-[#BCE0CA] bg-[#EFF6F2] text-[#115532]'
              : pushToast.tone === 'error'
                ? 'border-[#F2C3C1] bg-[#FDF1F0] text-[#B42318]'
                : 'border-[#D4DAD2] bg-[#FAFBF9] text-[#4E5750]'
          }`}
        >
          <span className="flex items-center gap-2">
            <Bell className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{pushToast.text}</span>
          </span>
          <button
            type="button"
            onClick={() => setPushToast(null)}
            aria-label={t.common.close}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg hover:bg-black/5"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Search & Date Filters */}
      <div className="flex flex-col gap-3 rounded-xl border border-[#E5E7E4] bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B756D]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.orders.searchPlaceholder}
            className="min-h-[48px] w-full rounded-xl border border-[#D4DAD2] bg-white ps-10 pe-4 text-sm text-[#141A15] focus:border-[#15663C] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(['all', 'today', '7d', 'custom'] as const).map((df) => (
            <button
              key={df}
              type="button"
              onClick={() => setDateFilter(df)}
              className={`min-h-[48px] rounded-xl px-3.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                dateFilter === df
                  ? 'bg-[#141A15] text-white'
                  : 'border border-[#E5E7E4] bg-[#FAFBF9] text-[#4E5750] hover:bg-[#ECEFEA]'
              }`}
            >
              {df === 'all'
                ? t.orders.allDates
                : df === 'today'
                  ? t.orders.today
                  : df === '7d'
                    ? t.orders.last7Days
                    : t.orders.customDate}
            </button>
          ))}
          {dateFilter === 'custom' && (
            <input
              type="date"
              value={customDate}
              onChange={(e) => setCustomDate(e.target.value)}
              className="min-h-[48px] rounded-xl border border-[#D4DAD2] bg-white px-3 text-xs font-semibold text-[#141A15]"
            />
          )}
        </div>
      </div>

      {/* Status Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setStatusFilter('All')}
          className={`min-h-[48px] shrink-0 rounded-xl px-4 text-xs font-semibold whitespace-nowrap ${
            statusFilter === 'All'
              ? 'bg-[#15663C] text-white'
              : 'border border-[#E5E7E4] bg-white text-[#4E5750] hover:bg-[#F3F5F2]'
          }`}
        >
          {t.orders.allStatuses} ({orders.length})
        </button>
        {ALL_STATUSES.map((st) => {
          const count = orders.filter((o) => o.status === st).length;
          return (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`min-h-[48px] shrink-0 rounded-xl px-4 text-xs font-semibold whitespace-nowrap tabular-nums ${
                statusFilter === st
                  ? 'bg-[#15663C] text-white'
                  : 'border border-[#E5E7E4] bg-white text-[#4E5750] hover:bg-[#F3F5F2]'
              }`}
            >
              {statusLabel(st)} ({count})
            </button>
          );
        })}
      </div>

      {/* Orders Table */}
      <div className="overflow-x-auto rounded-xl border border-[#E5E7E4] bg-white">
        {loading ? (
          <div className="p-8 text-center text-sm text-[#616B63]">
            {t.common.loading}
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#616B63]">
            {t.common.empty}
          </div>
        ) : (
          <table className="w-full min-w-[680px] border-collapse text-start text-sm">
            <thead>
              <tr className="border-b border-[#E5E7E4] bg-[#FAFBF9] text-xs font-semibold text-[#566058]">
                <th className="px-4 py-3 text-start">ID</th>
                <th className="px-4 py-3 text-start">Customer</th>
                <th className="px-4 py-3 text-start">Neighborhood</th>
                <th className="px-4 py-3 text-end">Total</th>
                <th className="px-4 py-3 text-start">Status</th>
                <th className="px-4 py-3 text-end">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECEFEA]">
              {filteredOrders.map((order) => (
                <tr
                  key={order.id}
                  className={`cursor-pointer transition-colors hover:bg-[#F7FAF8] ${
                    order.status === 'New' ? 'bg-[#FFFDF5]' : ''
                  }`}
                  onClick={() => {
                    setSelectedOrderId(order.id);
                    setActionError(null);
                  }}
                >
                  <td className="px-4 py-3 font-mono text-xs font-bold text-[#141A15] tabular-nums">
                    {order.orderNumber}
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-[#141A15]">
                      {order.customerName}
                    </p>
                    <p dir="ltr" className="text-xs text-[#616B63] tabular-nums text-start">
                      {order.phoneDisplay}
                    </p>
                  </td>
                  <td className="max-w-[220px] truncate px-4 py-3 text-xs text-[#4E5750]">
                    {order.addressText}
                  </td>
                  <td className="px-4 py-3 text-end font-semibold text-[#141A15] tabular-nums">
                    {formatIqd(order.grandTotal, language)}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-block rounded-lg px-2.5 py-1 text-xs font-semibold ${statusTone(order.status)}`}
                    >
                      {statusLabel(order.status)}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-end text-xs text-[#616B63] tabular-nums">
                    {formatOrderTimestamp(order.createdAtMs, language)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Order Detail Slide-over Drawer */}
      {selectedOrder && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={selectedOrder.orderNumber}
          onClick={() => setSelectedOrderId(null)}
        >
          <div
            className="flex h-full w-full max-w-xl flex-col bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#E5E7E4] px-5 py-3">
              <div>
                <h2 className="font-display text-lg font-bold text-[#141A15] tabular-nums">
                  {selectedOrder.orderNumber}
                </h2>
                <p className="text-xs text-[#616B63]">
                  {formatOrderTimestamp(selectedOrder.createdAtMs, language)} ·{' '}
                  {statusLabel(selectedOrder.status)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrderId(null)}
                aria-label={t.common.close}
                className="flex h-12 w-12 items-center justify-center rounded-xl text-[#4E5750] hover:bg-[#F3F5F2]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-5">
              {/* Customer Info & One-Tap Actions */}
              <section className="space-y-3 rounded-xl border border-[#E5E7E4] bg-[#FAFBF9] p-4">
                <div>
                  <p className="font-display text-base font-bold text-[#141A15]">
                    {selectedOrder.customerName}
                  </p>
                  <p dir="ltr" className="text-sm font-medium text-[#4E5750] tabular-nums text-start">
                    {selectedOrder.phoneDisplay} (+{selectedOrder.phoneNormalized})
                  </p>
                  <p className="mt-1 text-xs text-[#566058]">
                    {selectedOrder.addressText}
                    {selectedOrder.buildingNotes
                      ? ` · ${selectedOrder.buildingNotes}`
                      : ''}
                  </p>
                  {(selectedOrder.deliverySlot || selectedOrder.landmarkNote || selectedOrder.zoneId) && (
                    <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] font-semibold">
                      {selectedOrder.deliverySlot && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-white border border-[#D4DAD2] px-2 py-0.5 text-[#141A15]">
                          <Clock className="h-3 w-3 text-[#15663C]" aria-hidden="true" />
                          <span>{selectedOrder.deliverySlot}</span>
                        </span>
                      )}
                      {selectedOrder.zoneId && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-white border border-[#D4DAD2] px-2 py-0.5 text-[#3F4841]">
                          <MapPin className="h-3 w-3 text-[#15663C]" aria-hidden="true" />
                          <span>{selectedOrder.zoneId}</span>
                        </span>
                      )}
                      {selectedOrder.landmarkNote && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-[#FEF9EE] border border-[#F5D08A] px-2 py-0.5 text-[#92400E]">
                          Landmark: {selectedOrder.landmarkNote}
                        </span>
                      )}
                      {selectedOrder.whatsappOptIn && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-[#EFF6F2] px-2 py-0.5 text-[#15663C]">
                          WhatsApp Opt-In ✓
                        </span>
                      )}
                      {selectedOrder.packedByName && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-0.5 font-bold text-amber-900">
                          Packed by: {selectedOrder.packedByName}
                          {typeof selectedOrder.packingDurationSeconds === 'number' &&
                            selectedOrder.packingDurationSeconds > 0 &&
                            ` (${formatPackingDuration(selectedOrder.packingDurationSeconds)})`}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  <a
                    href={`tel:+${selectedOrder.phoneNormalized}`}
                    className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#141A15] px-4 text-xs font-semibold text-white hover:bg-[#2A332D] whitespace-nowrap"
                  >
                    <Phone className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{t.orders.callCustomer}</span>
                  </a>
                  <a
                    href={buildCustomerConfirmationWhatsAppUrl(selectedOrder, language)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#1FA855] px-4 text-xs font-semibold text-white hover:bg-[#178F47] whitespace-nowrap"
                  >
                    <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{t.orders.whatsappCustomer}</span>
                  </a>
                  {selectedOrder.status === 'Delivered' && (
                    <a
                      href={buildDeliveredThankYouWhatsAppUrl({
                        order: selectedOrder,
                        lifetimeSavings: selectedCustomerSavings.lifetimeSavings,
                        deliveredOrderCount:
                          selectedCustomerSavings.deliveredOrderCount,
                        lang: language,
                        customBodyTemplate:
                          cms?.deliveredThankYouBody?.[language],
                      })}
                      target="_blank"
                      rel="noopener noreferrer"
                      data-testid="admin-whatsapp-thank-you-btn"
                      className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#15663C] px-4 text-xs font-bold text-white shadow-xs transition-colors hover:bg-[#105230]"
                    >
                      <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{t.orders.whatsappThankYou}</span>
                      <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    </a>
                  )}
                  {mapsLink && (
                    <a
                      href={mapsLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-[#15663C] bg-white px-4 text-xs font-semibold text-[#15663C] hover:bg-[#EFF6F2]"
                    >
                      <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{t.orders.openMaps}</span>
                      <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    </a>
                  )}
                </div>
              </section>

              {/* Green Customer Savings Highlight (Order + Lifetime) */}
              {(selectedOrder.totalSavings > 0 ||
                selectedCustomerSavings.lifetimeSavings > 0) && (
                <div className="space-y-1.5 rounded-xl border border-[#BCE0CA] bg-[#EFF6F2] px-4 py-3 text-sm font-semibold text-[#115532] tabular-nums">
                  {selectedOrder.totalSavings > 0 && (
                    <p>
                      {t.orders.customerSavings}:{' '}
                      <span className="font-bold">
                        {formatIqd(selectedOrder.totalSavings, language)}
                      </span>
                    </p>
                  )}
                  {selectedCustomerSavings.lifetimeSavings > 0 && (
                    <p className="text-xs text-[#15663C]">
                      {t.orders.customerLifetimeSavings}:{' '}
                      <span className="font-bold">
                        {formatIqd(
                          selectedCustomerSavings.lifetimeSavings,
                          language
                        )}
                      </span>{' '}
                      ({selectedCustomerSavings.deliveredOrderCount})
                    </p>
                  )}
                </div>
              )}

              {/* One-Tap Status Workflow */}
              <section className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-bold text-[#3F4841]">
                    {t.orders.statusActions}
                  </h3>
                  <span
                    data-testid="order-webpush-badge"
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      selectedOrder.pushEnabled ||
                      selectedOrder.oneSignalSubscriptionId ||
                      selectedOrder.customerPushToken ||
                      selectedOrder.customerFcmToken ||
                      selectedOrder.pushSubscription
                        ? 'bg-[#EFF6F2] text-[#115532]'
                        : 'bg-[#F3F5F2] text-[#616B63]'
                    }`}
                  >
                    <Bell className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>
                      {selectedOrder.pushEnabled ||
                      selectedOrder.oneSignalSubscriptionId ||
                      selectedOrder.customerPushToken ||
                      selectedOrder.customerFcmToken ||
                      selectedOrder.pushSubscription
                        ? t.orders.webPushReadyBadge
                        : t.orders.webPushOffBadge}
                    </span>
                  </span>
                </div>

                {selectedOrder.status !== 'Delivered' && (
                  <button
                    type="button"
                    data-testid="admin-arrive-items-btn"
                    disabled={updatingStatus}
                    aria-busy={updatingStatus && pendingStatus === 'Delivered'}
                    onClick={() => void handleStatusChange('Delivered')}
                    className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#15663C] px-4 text-xs font-bold text-white shadow-xs transition-all hover:bg-[#105230] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {updatingStatus && pendingStatus === 'Delivered' ? (
                      <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
                    ) : (
                      <Bell className="h-4 w-4 shrink-0" aria-hidden="true" />
                    )}
                    <span>{t.orders.arriveItemsBtn}</span>
                  </button>
                )}

                {actionError && (
                  <p className="rounded-lg bg-[#FEE2E2] px-3 py-2 text-xs font-medium text-[#991B1B]">
                    {actionError}
                  </p>
                )}
                {pushToast && (
                  <p
                    role="status"
                    data-testid="admin-push-toast"
                    className={`rounded-lg border px-3 py-2 text-xs font-semibold ${
                      pushToast.tone === 'success'
                        ? 'border-[#BCE0CA] bg-[#EFF6F2] text-[#115532]'
                        : pushToast.tone === 'error'
                          ? 'border-[#F2C3C1] bg-[#FDF1F0] text-[#B42318]'
                          : 'border-[#D4DAD2] bg-[#FAFBF9] text-[#4E5750]'
                    }`}
                  >
                    {pushToast.text}
                  </p>
                )}
                <div className="flex flex-wrap gap-2">
                  {ALL_STATUSES.map((st) => {
                    const active = selectedOrder.status === st;
                    const isPending = updatingStatus && pendingStatus === st;
                    return (
                      <button
                        key={st}
                        type="button"
                        disabled={updatingStatus || active}
                        aria-busy={isPending}
                        onClick={() => void handleStatusChange(st)}
                        className={`inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition-all active:scale-[0.98] disabled:cursor-not-allowed ${
                          active
                            ? 'bg-[#15663C] text-white'
                            : st === 'Fake' || st === 'Cancelled'
                              ? 'border border-[#F0C9C4] bg-[#FDF2F0] text-[#9A2E20] hover:bg-[#FCE6E2] disabled:opacity-55'
                              : 'border border-[#D4DAD2] bg-white text-[#141A15] hover:bg-[#F3F5F2] disabled:opacity-55'
                        }`}
                      >
                        {isPending && (
                          <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" aria-hidden="true" />
                        )}
                        <span>{statusLabel(st)}</span>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Itemized List */}
              <section className="rounded-xl border border-[#E5E7E4] bg-white p-4">
                <ul className="divide-y divide-[#ECEFEA] text-sm">
                  {selectedOrder.items.map((item) => (
                    <li
                      key={item.productId}
                      className="flex items-center justify-between gap-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-[#141A15]">
                          {item.quantity} × {getNameByLang(item, language)}
                        </p>
                        <p className="text-xs text-[#616B63]">
                          <bdi dir="ltr">{item.size}</bdi> ·{' '}
                          <bdi className="tabular-nums">
                            {formatIqd(item.ourPrice, language)}
                          </bdi>
                        </p>
                      </div>
                      <span className="shrink-0 font-semibold text-[#141A15] tabular-nums">
                        {formatIqd(item.lineTotal, language)}
                      </span>
                    </li>
                  ))}
                </ul>

                <dl className="mt-3 space-y-1.5 border-t border-[#E5E7E4] pt-3 text-xs">
                  <div className="flex justify-between text-[#566058]">
                    <dt>{TRANSLATIONS[language].cart.subtotal}</dt>
                    <dd className="font-semibold text-[#141A15] tabular-nums">
                      {formatIqd(selectedOrder.subtotal, language)}
                    </dd>
                  </div>
                  <div className="flex justify-between text-[#566058]">
                    <dt>{TRANSLATIONS[language].cart.deliveryFee}</dt>
                    <dd className="font-semibold text-[#141A15] tabular-nums">
                      {formatIqd(selectedOrder.deliveryFee, language)}
                    </dd>
                  </div>
                  {(selectedOrder.walletUsed ?? 0) > 0 && (
                    <div className="flex justify-between text-[#15663C]">
                      <dt className="inline-flex items-center gap-1">
                        <Wallet className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Cash Bank Used</span>
                      </dt>
                      <dd className="font-bold tabular-nums">
                        −{formatIqd(selectedOrder.walletUsed ?? 0, language)}
                      </dd>
                    </div>
                  )}
                  <div className="flex justify-between pt-1 font-display text-sm font-bold text-[#141A15]">
                    <dt>Cash to Pay Driver (COD)</dt>
                    <dd className="text-[#15663C] tabular-nums">
                      {formatIqd(
                        selectedOrder.codTotal ??
                          Math.max(0, selectedOrder.grandTotal - (selectedOrder.walletUsed ?? 0)),
                        language
                      )}
                    </dd>
                  </div>
                  {(selectedOrder.cashbackEarned ?? 0) > 0 && (
                    <div className="flex justify-between pt-0.5 text-[11px] font-semibold text-[#0F766E]">
                      <dt>
                        Cash Bank Reward {selectedOrder.cashbackCredited ? '(Credited ✓)' : '(Pending)'}
                      </dt>
                      <dd className="tabular-nums">
                        +{formatIqd(selectedOrder.cashbackEarned ?? 0, language)}
                      </dd>
                    </div>
                  )}
                </dl>
              </section>

              {/* Driver Dispatch Assignment */}
              <section className="space-y-2.5 rounded-xl border border-[#E5E7E4] bg-[#FAFBF9] p-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="inline-flex items-center gap-1.5 text-xs font-bold text-[#3F4841]">
                    <Truck className="h-4 w-4 text-[#15663C]" aria-hidden="true" />
                    <span>Driver Assignment</span>
                  </h3>
                  {driverNotice && (
                    <span className="rounded-md bg-[#EFF6F2] px-2 py-0.5 text-[11px] font-bold text-[#15663C]">
                      {driverNotice}
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <input
                    type="text"
                    value={driverNameInput}
                    onChange={(e) => setDriverNameInput(e.target.value)}
                    placeholder="Driver name (e.g. Karwan)"
                    className="min-h-[44px] rounded-xl border border-[#D4DAD2] bg-white px-3 text-xs text-[#141A15]"
                  />
                  <input
                    type="tel"
                    dir="ltr"
                    value={driverPhoneInput}
                    onChange={(e) => setDriverPhoneInput(e.target.value)}
                    placeholder="0750 000 0000"
                    className="min-h-[44px] rounded-xl border border-[#D4DAD2] bg-white px-3 text-xs tabular-nums text-[#141A15]"
                  />
                </div>
                <button
                  type="button"
                  disabled={savingDriver || !driverNameInput.trim()}
                  onClick={() => void handleSaveDriver()}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#141A15] px-4 text-xs font-semibold text-white hover:bg-[#2A332D] disabled:opacity-50"
                >
                  {savingDriver && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                  <span>Save Driver</span>
                </button>
              </section>

              {/* Internal Staff Notes (Admin-Only Subcollection) */}
              <section className="space-y-3 rounded-xl border border-[#E5E7E4] bg-[#FAFBF9] p-4">
                <h3 className="text-xs font-bold text-[#3F4841]">
                  {t.orders.internalNotes}
                </h3>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={noteInput}
                    onChange={(e) => setNoteInput(e.target.value)}
                    placeholder={t.orders.notePlaceholder}
                    className="min-h-[48px] flex-1 rounded-xl border border-[#D4DAD2] bg-white px-3.5 text-xs text-[#141A15] focus:border-[#15663C] focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={savingNote || !noteInput.trim()}
                    onClick={() => void handleAddNote()}
                    className="inline-flex min-h-[48px] items-center gap-1.5 rounded-xl bg-[#15663C] px-4 text-xs font-semibold text-white hover:bg-[#105230] disabled:opacity-50"
                  >
                    <Send className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t.orders.addNote}</span>
                  </button>
                </div>

                {notes.length === 0 ? (
                  <p className="text-xs text-[#78827A]">{t.orders.noNotes}</p>
                ) : (
                  <ul className="space-y-2">
                    {notes.map((n) => (
                      <li
                        key={n.id}
                        className="rounded-lg border border-[#E5E7E4] bg-white p-3 text-xs"
                      >
                        <p className="text-[#141A15]">{n.note}</p>
                        <p className="mt-1 text-[11px] text-[#78827A]">
                          {n.authorEmail} ·{' '}
                          {formatOrderTimestamp(n.createdAtMs, language)}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Fake Modal */}
      {fakeModalOpen && selectedOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md space-y-4 rounded-2xl border border-[#E5E7E4] bg-white p-6">
            <div className="flex items-center gap-2 text-[#991B1B]">
              <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden="true" />
              <h3 className="font-display text-base font-bold">
                {t.orders.confirmFakeTitle}
              </h3>
            </div>
            <p className="text-sm text-[#4E5750]">{t.orders.confirmFakeBody}</p>

            {actor.role === 'owner' && (
              <div className="space-y-2.5 rounded-xl border border-[#F0C9C4] bg-[#FDF2F0] p-3.5">
                <label className="flex min-h-[48px] cursor-pointer items-center gap-2.5 text-xs font-semibold text-[#7F291E]">
                  <input
                    type="checkbox"
                    checked={blockWithFake}
                    onChange={(e) => setBlockWithFake(e.target.checked)}
                    className="h-4 w-4 accent-[#9A2E20]"
                  />
                  <span>
                    {t.orders.alsoBlockPhone} ({selectedOrder.phoneDisplay})
                  </span>
                </label>
                {blockWithFake && (
                  <input
                    type="text"
                    value={blockReason}
                    onChange={(e) => setBlockReason(e.target.value)}
                    placeholder={t.orders.blockReasonPlaceholder}
                    className="min-h-[48px] w-full rounded-xl border border-[#E5C2BC] bg-white px-3 text-xs text-[#141A15]"
                  />
                )}
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setFakeModalOpen(false)}
                className="min-h-[48px] rounded-xl border border-[#D4DAD2] bg-white px-4 text-xs font-semibold text-[#141A15]"
              >
                {t.common.cancel}
              </button>
              <button
                type="button"
                disabled={updatingStatus || (blockWithFake && !blockReason.trim())}
                onClick={() => void handleConfirmFake()}
                className="min-h-[48px] rounded-xl bg-[#B42318] px-4 text-xs font-semibold text-white hover:bg-[#912018] disabled:opacity-50"
              >
                {t.common.confirm}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
