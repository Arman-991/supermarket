import { Suspense, lazy } from 'react';
import {
  Check,
  ClipboardList,
  Clock,
  Loader2,
  Phone,
  RotateCcw,
  Truck,
  Wallet,
  XCircle,
} from 'lucide-react';
import { LifetimeSavingsCard } from '../components/LifetimeSavingsCard';
import { OrderAlertsToggle } from '../components/OrderAlertsToggle';
import {
  OrderStatusBanner,
  type ActiveOrderAlert,
} from '../components/OrderStatusBanner';
import { SnapAndEarnCard } from '../components/SnapAndEarnCard';
import { SurpriseRewardCard } from '../components/SurpriseRewardCard';
import { APP_CONFIG } from '../config/appConfig';
import type { BrowserAlertStatus } from '../hooks/useBrowserOrderAlerts';
import {
  formatIqd,
  formatOrderTimestamp,
  getNameByLang,
} from '../i18n/format';
import type { TranslationDictionary } from '../i18n/translations';
import type {
  Language,
  OrderRecord,
  StoryClaimRecord,
  SurpriseScratchCard,
  UserProfile,
} from '../types/grocery';
import { selectPrimaryActiveOrderForTracker } from '../utils/deliveryTrackingLogic';
import { mapCustomerVisibleStatus } from '../utils/supermarketLogic';
import { normalizeCustomerFiveStageIndex } from '../utils/warehouseLogic';

const LiveOrderTracker = lazy(() =>
  import('../components/LiveOrderTracker').then((m) => ({
    default: m.LiveOrderTracker,
  }))
);

interface OrdersPageProps {
  t: TranslationDictionary;
  language: Language;
  orders: OrderRecord[];
  loading: boolean;
  lifetimeSavings: number;
  deliveredOrderCount: number;
  scratchCards?: SurpriseScratchCard[];
  onClaimScratchCard?: (card: SurpriseScratchCard) => Promise<void>;
  browserAlertStatus: BrowserAlertStatus;
  onToggleBrowserAlerts: () => Promise<void>;
  orderAlert?: ActiveOrderAlert | null;
  onDismissOrderAlert?: () => void;
  onOrderAgain: (order: OrderRecord) => void;
  onStartShopping: () => void;
  uid?: string | null;
  profile?: UserProfile | null;
  storeWhatsappPhone?: string;
  storyClaims?: StoryClaimRecord[];
  onStoryClaimSubmitted?: (claim: StoryClaimRecord) => void;
}

const FIVE_STEP_TRACKER = {
  ku: [
    'داواکاری نێردرا',
    'کۆگا خەریکی کۆکردنەوەیە',
    'ئامادەیە و چاوەڕێی شۆفێرە',
    'شۆفێر بەڕێوەیە',
    'گەیەندرا',
  ],
  ar: [
    'تم إرسال الطلب',
    'جاري التجهيز في المخزن',
    'جاهز وبانتظار السائق',
    'السائق في الطريق',
    'تم التوصيل',
  ],
  en: [
    'Order Sent',
    'Warehouse Packing',
    'Waiting for Driver',
    'Driver On the Way',
    'Delivered',
  ],
} as const;

const ORDER_PRO_COPY = {
  ku: {
    codPay: 'کاش بۆ شۆفێر',
    walletApplied: 'بانکی کاش بەکارهاتوو',
    cashbackEarned: 'بانکی کاش',
    driverLabel: 'شۆفێر',
    callDriver: 'پەیوەندی بە شۆفێرەوە',
    slotPrefix: 'کاتی گەیاندن',
  },
  ar: {
    codPay: 'الدفع للسائق',
    walletApplied: 'كاش بنك مستخدم',
    cashbackEarned: 'كاش بنك مكتسب',
    driverLabel: 'السائق',
    callDriver: 'اتصال بالسائق',
    slotPrefix: 'موعد التوصيل',
  },
  en: {
    codPay: 'Cash to Driver (COD)',
    walletApplied: 'Cash Bank Used',
    cashbackEarned: 'Cash Bank',
    driverLabel: 'Driver',
    callDriver: 'Call Driver',
    slotPrefix: 'Slot',
  },
} as const;

export function OrdersPage({
  t,
  language,
  orders,
  loading,
  lifetimeSavings,
  deliveredOrderCount,
  scratchCards = [],
  onClaimScratchCard,
  browserAlertStatus,
  onToggleBrowserAlerts,
  orderAlert = null,
  onDismissOrderAlert,
  onOrderAgain,
  onStartShopping,
  uid = null,
  profile = null,
  storeWhatsappPhone = APP_CONFIG.supportWhatsappPhone,
  storyClaims = [],
  onStoryClaimSubmitted,
}: OrdersPageProps) {
  const stepLabels = FIVE_STEP_TRACKER[language] ?? FIVE_STEP_TRACKER.ku;
  const oc = ORDER_PRO_COPY[language] ?? ORDER_PRO_COPY.ku;

  const findScratchCardForOrder = (order: OrderRecord) =>
    scratchCards.find(
      (c) => c.orderId === order.id || c.orderId === order.orderNumber
    ) ?? null;

  const primaryActiveOrder = selectPrimaryActiveOrderForTracker(orders);

  return (
    <main className="mx-auto w-full max-w-4xl space-y-4 pt-4 pb-6 sm:space-y-5 sm:pt-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-xl font-extrabold tracking-tight text-[#141A15] sm:text-2xl">
            {t.orders.title}
          </h1>
          <p className="mt-0.5 text-xs text-gray-500 sm:text-sm">
            {t.orders.subtitle}
          </p>
        </div>
        <OrderAlertsToggle
          status={browserAlertStatus}
          t={t}
          onToggle={onToggleBrowserAlerts}
        />
      </div>

      {/* Prominent Live Order Tracker (Real-Time Map + Low-Data Text Tracker) at Top of Orders Tab */}
      {!loading && primaryActiveOrder && (
        <Suspense
          fallback={
            <div className="flex h-36 items-center justify-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/50 text-xs font-semibold text-emerald-800">
              <Loader2
                className="h-5 w-5 animate-spin text-emerald-600"
                aria-hidden="true"
              />
              <span>{t.orders.statuses['On the Way']}…</span>
            </div>
          }
        >
          <LiveOrderTracker
            order={primaryActiveOrder}
            language={language}
            variant="full"
          />
        </Suspense>
      )}

      <LifetimeSavingsCard
        lifetimeSavings={lifetimeSavings}
        deliveredOrderCount={deliveredOrderCount}
        t={t}
      />

      {orderAlert && onDismissOrderAlert && (
        <OrderStatusBanner
          alert={orderAlert}
          t={t}
          onDismiss={onDismissOrderAlert}
        />
      )}

      {loading ? (
        <div className="space-y-4">
          {Array.from({ length: 2 }).map((_, idx) => (
            <div
              key={idx}
              className="rounded-2xl border border-[#E5E7E4] bg-white p-5"
            >
              <div className="h-5 w-1/3 animate-pulse rounded bg-[#ECEFEA]" />
              <div className="mt-4 h-12 w-full animate-pulse rounded-xl bg-[#ECEFEA]" />
              <div className="mt-4 h-4 w-2/3 animate-pulse rounded bg-[#ECEFEA]" />
            </div>
          ))}
        </div>
      ) : orders.length === 0 ? (
        <div className="rounded-2xl border border-[#E5E7E4] bg-white px-6 py-12 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F3F5F2] text-[#616B63]">
            <ClipboardList className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="mt-4 font-display text-lg font-bold text-[#141A15]">
            {t.orders.emptyTitle}
          </h2>
          <p className="mx-auto mt-1.5 max-w-sm text-sm text-[#566058]">
            {t.orders.emptyBody}
          </p>
          <button
            type="button"
            onClick={onStartShopping}
            className="mt-6 min-h-[48px] rounded-xl bg-[#15663C] px-6 text-sm font-semibold text-white hover:bg-[#105230]"
          >
            {t.orders.startShopping}
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => {
            const visibleStatus = mapCustomerVisibleStatus(order.status);
            const isCancelled = visibleStatus === 'Cancelled';
            const activeStepIndex = normalizeCustomerFiveStageIndex(visibleStatus);
            const totalUnits = order.items.reduce(
              (acc, item) => acc + item.quantity,
              0
            );
            const codPayable =
              typeof order.codTotal === 'number'
                ? order.codTotal
                : Math.max(0, order.grandTotal - (order.walletUsed ?? 0));
            const scratchCard =
              visibleStatus === 'Delivered'
                ? findScratchCardForOrder(order)
                : null;

            return (
              <article
                key={order.id}
                data-testid={`order-card-${order.id}`}
                className="rounded-2xl border border-[#E5E7E4] bg-white p-4 sm:p-6"
              >
                {/* Header Row */}
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#ECEFEA] pb-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h2 className="font-display text-base font-bold text-[#141A15] tabular-nums sm:text-lg">
                        {order.orderNumber}
                      </h2>
                      <span
                        className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                          isCancelled
                            ? 'bg-[#FDF2F0] text-[#9A2E20]'
                            : visibleStatus === 'Packing'
                              ? 'bg-amber-100 text-amber-900'
                              : visibleStatus === 'Ready for Pickup'
                                ? 'bg-sky-100 text-sky-900'
                                : visibleStatus === 'On the Way'
                                  ? 'bg-emerald-100 text-emerald-900'
                                  : visibleStatus === 'Delivered'
                                    ? 'bg-[#EFF6F2] text-[#15663C]'
                                    : 'bg-[#F3F5F2] text-[#141A15]'
                        }`}
                      >
                        {t.orders.statuses[visibleStatus]}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[#616B63]">
                      {formatOrderTimestamp(order.createdAtMs, language)} ·{' '}
                      <span className="tabular-nums">
                        {totalUnits} {t.orders.itemsLabel}
                      </span>{' '}
                      · {t.orders.codBadge}
                    </p>
                    {order.deliverySlot && (
                      <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800">
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {oc.slotPrefix}: {order.deliverySlot}
                        </span>
                      </p>
                    )}
                  </div>

                  <div className="text-start sm:text-end">
                    <p className="text-[11px] font-semibold text-slate-500">
                      {oc.codPay}
                    </p>
                    <p className="font-display text-lg font-extrabold text-[#15663C] tabular-nums">
                      {formatIqd(codPayable, language)}
                    </p>
                    {(order.walletUsed ?? 0) > 0 && (
                      <p className="text-[11px] font-semibold text-emerald-700 tabular-nums">
                        {oc.walletApplied}: -{formatIqd(order.walletUsed ?? 0, language)}
                      </p>
                    )}
                    {(order.cashbackEarned ?? 0) > 0 && (
                      <p className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 tabular-nums">
                        <Wallet className="h-3 w-3" aria-hidden="true" />
                        <span>
                          +{formatIqd(order.cashbackEarned ?? 0, language)} {oc.cashbackEarned}
                        </span>
                      </p>
                    )}
                  </div>
                </div>

                {/* 5-Stage Live Visual Order Tracker */}
                {isCancelled ? (
                  <div className="mt-4 flex items-center gap-2 rounded-xl border border-[#F0C9C4] bg-[#FDF2F0] px-3.5 py-2.5 text-xs font-semibold text-[#9A2E20]">
                    <XCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{t.orders.statuses.Cancelled}</span>
                  </div>
                ) : (
                  <ol
                    aria-label="Order progress"
                    data-testid={`order-tracker-${order.id}`}
                    className="mt-4 grid grid-cols-5 gap-1 sm:gap-2"
                  >
                    {stepLabels.map((stepLabel, index) => {
                      const reached = index <= activeStepIndex;
                      const isCurrent = index === activeStepIndex;
                      return (
                        <li
                          key={stepLabel}
                          className="flex flex-col items-center text-center"
                        >
                          <div className="flex w-full items-center">
                            <span
                              className={`h-0.5 flex-1 ${
                                index === 0
                                  ? 'bg-transparent'
                                  : reached
                                    ? 'bg-[#15663C]'
                                    : 'bg-[#E2E6E1]'
                              }`}
                            />
                            <span
                              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                                reached
                                  ? 'bg-[#15663C] text-white'
                                  : 'border border-[#D4DAD2] bg-white text-[#78827A]'
                              } ${isCurrent ? 'ring-4 ring-[#EFF6F2]' : ''}`}
                            >
                              {reached ? (
                                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                              ) : (
                                index + 1
                              )}
                            </span>
                            <span
                              className={`h-0.5 flex-1 ${
                                index === stepLabels.length - 1
                                  ? 'bg-transparent'
                                  : index < activeStepIndex
                                    ? 'bg-[#15663C]'
                                    : 'bg-[#E2E6E1]'
                              }`}
                            />
                          </div>
                          <span
                            className={`mt-1.5 text-[10px] leading-tight sm:text-xs ${
                              reached
                                ? 'font-bold text-[#141A15]'
                                : 'font-medium text-[#78827A]'
                            }`}
                          >
                            {stepLabel}
                          </span>
                        </li>
                      );
                    })}
                  </ol>
                )}

                {/* Additional Live Tracker if customer has multiple simultaneous On the Way orders */}
                {visibleStatus === 'On the Way' &&
                  order.id !== primaryActiveOrder?.id && (
                  <div className="mt-4">
                    <Suspense
                      fallback={
                        <div className="flex h-60 items-center justify-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/50 text-xs font-semibold text-emerald-800">
                          <Loader2
                            className="h-5 w-5 animate-spin text-emerald-600"
                            aria-hidden="true"
                          />
                          <span>{t.orders.statuses['On the Way']}…</span>
                        </div>
                      }
                    >
                      <LiveOrderTracker
                        order={order}
                        language={language}
                        variant="full"
                      />
                    </Suspense>
                  </div>
                )}

                {/* Assigned Driver + 1-Tap Call Driver CTA (for non-live statuses) */}
                {visibleStatus !== 'On the Way' &&
                  (order.driverName || order.driverPhone) &&
                  !isCancelled && (
                  <div
                    data-testid={`order-driver-card-${order.id}`}
                    className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5"
                  >
                    <div className="flex items-center gap-2 text-xs font-bold text-emerald-950">
                      <Truck className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                      <span>
                        {oc.driverLabel}: {order.driverName || 'Suppermart Driver'}
                      </span>
                    </div>
                    {order.driverPhone && (
                      <a
                        href={`tel:${order.driverPhone.replace(/\s+/g, '')}`}
                        data-testid={`call-driver-btn-${order.id}`}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-extrabold text-white shadow-2xs hover:bg-emerald-700 active:scale-95"
                      >
                        <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{oc.callDriver}</span>
                      </a>
                    )}
                  </div>
                )}

                {/* Delivered Surprise Reward Scratch Card */}
                {scratchCard && onClaimScratchCard && (
                  <div className="mt-4">
                    <SurpriseRewardCard
                      language={language}
                      card={scratchCard}
                      onClaim={onClaimScratchCard}
                    />
                  </div>
                )}

                {/* Snap & Earn Story Claim Card on Delivered Orders */}
                {visibleStatus === 'Delivered' && (
                  <div className="mt-4">
                    <SnapAndEarnCard
                      language={language}
                      uid={uid}
                      customerName={profile?.fullName || order.customerName}
                      phoneDisplay={profile?.phoneDisplay || order.phoneDisplay}
                      phoneNormalized={profile?.phoneNormalized || order.phoneNormalized}
                      storeWhatsappPhone={storeWhatsappPhone}
                      deliveredOrders={[order]}
                      defaultOrder={order}
                      existingClaims={storyClaims}
                      onClaimSubmitted={onStoryClaimSubmitted}
                      compact
                    />
                  </div>
                )}

                {/* Order Items */}
                <ul className="mt-4 space-y-1.5 border-t border-[#ECEFEA] pt-3.5 text-sm">
                  {order.items.map((item) => (
                    <li
                      key={`${order.id}-${item.productId}`}
                      className="flex items-center justify-between gap-3 text-[#3F4841]"
                    >
                      <span className="min-w-0 truncate">
                        <span className="font-semibold text-[#141A15] tabular-nums">
                          {item.quantity} ×
                        </span>{' '}
                        {getNameByLang(item, language)}{' '}
                        <span className="text-xs text-[#6B756D]">
                          ({item.size})
                        </span>
                      </span>
                      <span className="shrink-0 font-medium text-[#141A15] tabular-nums">
                        {formatIqd(item.lineTotal, language)}
                      </span>
                    </li>
                  ))}
                </ul>

                {/* Order Again Action */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#ECEFEA] pt-4">
                  <p className="text-xs text-[#616B63]">
                    {order.addressText}
                    {order.landmarkNote ? ` · ${order.landmarkNote}` : ''}
                    {order.buildingNotes ? ` · ${order.buildingNotes}` : ''}
                  </p>
                  <button
                    type="button"
                    onClick={() => onOrderAgain(order)}
                    className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[var(--brand-primary)] bg-[#EFF6F2] px-4 text-sm font-semibold text-[var(--brand-primary)] transition-all hover:bg-[#DFEDE5] active:scale-[0.98]"
                  >
                    <RotateCcw
                      className="h-4 w-4 shrink-0 rtl:-scale-x-100"
                      aria-hidden="true"
                    />
                    <span>{t.orders.orderAgain}</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
}
