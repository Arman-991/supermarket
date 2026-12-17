import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Gift,
  Loader2,
  Package,
  Play,
  Timer,
  Zap,
} from 'lucide-react';
import type { Language } from '../../types/grocery';
import {
  computeOrderElapsedSeconds,
  formatOrderStopwatch,
  isWarehouseDoneStatus,
  isWarehouseOrderLate,
  type WarehouseOrderItemView,
  type WarehouseOrderView,
} from '../../utils/warehouseLogic';

export interface OrderPickingDrawerProps {
  order: WarehouseOrderView;
  language: Language;
  nowMs: number;
  lateMinutes: number;
  collectedKeys: string[];
  busy: boolean;
  onToggleItem: (order: WarehouseOrderView, itemKey: string) => void;
  onStartOrder: (order: WarehouseOrderView) => void;
  onMarkOrderReady: (order: WarehouseOrderView) => Promise<void> | void;
  onClose: () => void;
}

const DRAWER_COPY: Record<
  Language,
  {
    backBtn: string;
    collectedProgress: string;
    lateBadge: string;
    doneInLabel: string;
    startOrderBtn: string;
    doneReadyBtn: string;
    completingBtn: string;
    allCollectedHint: string;
    tapCardsHint: string;
    collectedLabel: string;
    tapToPickLabel: string;
    orderCompleteBanner: string;
    fragileTag: string;
    noPhotoFallbackLabel: string;
    priorityPickBanner: string;
    mysteryGiftBanner: string;
  }
> = {
  ku: {
    backBtn: 'گەڕانەوە',
    collectedProgress: 'کۆکراوەتەوە',
    lateBadge: 'LATE • دواکەوتوو',
    doneInLabel: 'تەواوبوو لە',
    startOrderBtn: 'دەستپێکردنی کۆکردنەوە',
    doneReadyBtn: 'تەواوبوو • ئامادەیە بۆ شۆفێر',
    completingBtn: 'ئاگادارکردنەوەی شۆفێر…',
    allCollectedHint: 'هەموو کاڵاکان کۆکرانەوە — ئامادەیە بۆ شۆفێر!',
    tapCardsHint: 'پەنجە بنێ بە هەر کاڵایەکدا کە دەیخەیتە زەرفەکەوە',
    collectedLabel: 'کۆکرایەوە ✓',
    tapToPickLabel: 'پەنجە بنێ',
    orderCompleteBanner: 'ئەم داواکارییە ئامادەکراوە بۆ شۆفێر',
    fragileTag: 'ئاگاداری • شکاوە',
    noPhotoFallbackLabel: 'کۆدی کاڵا',
    priorityPickBanner: '30-MIN PICK · ئەولەویەتی Gold/Platinum',
    mysteryGiftBanner: 'MYSTERY GIFT · دیاری نهێنی مانگانەی Platinum VIP بخەرە ناو زەرفەکە!',
  },
  ar: {
    backBtn: 'رجوع',
    collectedProgress: 'تم التجميع',
    lateBadge: 'LATE • متأخر',
    doneInLabel: 'تم خلال',
    startOrderBtn: 'بدء تجهيز الطلب',
    doneReadyBtn: 'تم التجهيز • جاهز للسائق',
    completingBtn: 'جاري إشعار السائق…',
    allCollectedHint: 'تم تجميع جميع المنتجات — جاهز لإشعار السائق!',
    tapCardsHint: 'اضغط على كل بطاقة منتج بعد وضعه في السلة',
    collectedLabel: 'تم التجميع ✓',
    tapToPickLabel: 'اضغط للتأكيد',
    orderCompleteBanner: 'هذا الطلب مجهّز وجاهز للسائق',
    fragileTag: 'قابل للكسر',
    noPhotoFallbackLabel: 'كود المنتج',
    priorityPickBanner: '30-MIN PICK · أولوية Gold/Platinum',
    mysteryGiftBanner: 'MYSTERY GIFT · ضع هدية Platinum VIP الشهرية داخل الطلب!',
  },
  en: {
    backBtn: 'Back',
    collectedProgress: 'Collected',
    lateBadge: 'LATE • دواکەوتوو',
    doneInLabel: 'Done in',
    startOrderBtn: 'Start Order',
    doneReadyBtn: 'DONE • ORDER READY FOR DRIVER',
    completingBtn: 'Alerting Driver…',
    allCollectedHint: 'All items collected — ready to alert driver!',
    tapCardsHint: 'Tap any item card once placed in the bag',
    collectedLabel: 'Collected ✓',
    tapToPickLabel: 'Tap to pick',
    orderCompleteBanner: 'Order packed and ready for driver',
    fragileTag: 'Fragile',
    noPhotoFallbackLabel: 'ITEM CODE',
    priorityPickBanner: '30-MIN PICK · Gold/Platinum Priority',
    mysteryGiftBanner: 'MYSTERY GIFT · Pack monthly Platinum VIP Mystery Gift in this bag!',
  },
};

function WarehouseItemPhoto({
  item,
  alt,
  fallbackLabel,
}: {
  item: WarehouseOrderItemView;
  alt: string;
  fallbackLabel: string;
}) {
  const [stage, setStage] = useState<0 | 1 | 2>(() => {
    if (item.imageUrl && item.imageUrl.trim()) return 0;
    if (item.fallbackImageUrl && item.fallbackImageUrl.trim()) return 1;
    return 2;
  });

  useEffect(() => {
    if (item.imageUrl && item.imageUrl.trim()) {
      setStage(0);
    } else if (item.fallbackImageUrl && item.fallbackImageUrl.trim()) {
      setStage(1);
    } else {
      setStage(2);
    }
  }, [item.imageUrl, item.fallbackImageUrl]);

  const activeSrc =
    stage === 0
      ? item.imageUrl.trim()
      : stage === 1
        ? (item.fallbackImageUrl || '').trim()
        : '';

  if (!activeSrc || stage === 2) {
    return (
      <div
        data-testid={`warehouse-photo-fallback-${item.itemCode}`}
        className="flex h-full w-full flex-col items-center justify-center gap-2 rounded-xl bg-slate-100 p-3 text-center"
      >
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-900 text-amber-400 shadow-xs">
          <Package className="h-8 w-8" aria-hidden="true" />
        </div>
        <div>
          <p className="text-[10px] font-bold text-slate-500">{fallbackLabel}</p>
          <p
            dir="ltr"
            className="mt-0.5 font-mono text-sm font-black tracking-wide text-slate-900"
          >
            {item.itemCode}
          </p>
        </div>
      </div>
    );
  }

  return (
    <img
      src={activeSrc}
      alt={alt}
      loading="eager"
      referrerPolicy="no-referrer"
      onError={() => {
        setStage((prev) => {
          if (
            prev === 0 &&
            item.fallbackImageUrl &&
            item.fallbackImageUrl.trim() &&
            item.fallbackImageUrl.trim() !== item.imageUrl.trim()
          ) {
            return 1;
          }
          return 2;
        });
      }}
      className="h-full w-full object-contain"
    />
  );
}

export function OrderPickingDrawer({
  order,
  language,
  nowMs,
  lateMinutes,
  collectedKeys,
  busy,
  onToggleItem,
  onStartOrder,
  onMarkOrderReady,
  onClose,
}: OrderPickingDrawerProps) {
  const copy = DRAWER_COPY[language];
  const isRtl = language === 'ku' || language === 'ar';
  const isDone = isWarehouseDoneStatus(order.status);
  const isPacking = order.status === 'Packing';
  const isLate = isWarehouseOrderLate(order, nowMs, lateMinutes);

  const elapsedSeconds = computeOrderElapsedSeconds(order, nowMs);
  const stopwatchText = formatOrderStopwatch(elapsedSeconds);

  const collectedSet = new Set(collectedKeys);
  const collectedCount = order.items.filter(
    (item, idx) =>
      collectedSet.has(`${item.productId}__${idx}`) ||
      collectedSet.has(item.productId)
  ).length;
  const totalLines = order.items.length;
  const allCollected = totalLines > 0 && collectedCount === totalLines;
  const progressPct =
    totalLines > 0 ? Math.round((collectedCount / totalLines) * 100) : 0;

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [busy, onClose]);

  function getLocalizedName(item: WarehouseOrderItemView): string {
    if (language === 'ku') return item.nameKu || item.nameEn;
    if (language === 'ar') return item.nameAr || item.nameEn;
    return item.nameEn || item.nameKu;
  }

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      role="dialog"
      aria-modal="true"
      aria-label={`Order #${order.orderNumber}`}
      data-testid="order-picking-drawer"
      className="fixed inset-0 z-50 flex flex-col bg-slate-50 text-slate-900"
    >
      {/* Top Sticky Order Header */}
      <header
        className={`shrink-0 border-b px-4 py-3 text-white shadow-md ${
          isLate
            ? 'border-red-500 bg-red-950'
            : isDone
              ? 'border-emerald-700 bg-emerald-950'
              : 'border-slate-800 bg-slate-900'
        }`}
      >
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
          {/* Back Button */}
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            data-testid="picking-drawer-back-btn"
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl bg-white/15 px-3.5 text-sm font-black text-white transition-colors hover:bg-white/25 active:scale-95 disabled:opacity-50"
          >
            {isRtl ? (
              <ArrowRight className="h-5 w-5" aria-hidden="true" />
            ) : (
              <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            )}
            <span className="whitespace-nowrap">{copy.backBtn}</span>
          </button>

          {/* Giant Order Code */}
          <div className="min-w-0 text-center">
            <div className="flex items-center justify-center gap-2">
              <span
                dir="ltr"
                data-testid="picking-drawer-order-code"
                className="font-mono text-2xl font-black tracking-tight text-white tabular-nums sm:text-3xl"
              >
                #{order.orderNumber}
              </span>
              {isDone && (
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white shadow-xs">
                  <Check className="h-4 w-4 stroke-[3]" aria-hidden="true" />
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs font-bold text-slate-300 tabular-nums">
              <span data-testid="picking-drawer-progress">
                {collectedCount} / {totalLines} {copy.collectedProgress}
              </span>
              {order.packedByName ? ` · ${order.packedByName}` : ''}
            </p>
          </div>

          {/* Live Stopwatch / Frozen Duration */}
          <div className="shrink-0">
            {isDone ? (
              <div
                dir="ltr"
                data-testid="picking-drawer-timer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 font-mono text-sm font-black text-white tabular-nums"
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                <span>{stopwatchText}</span>
              </div>
            ) : (
              <div
                dir="ltr"
                data-testid="picking-drawer-timer"
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 font-mono text-base font-black tabular-nums ${
                  isLate
                    ? 'animate-pulse bg-red-600 text-white shadow-sm'
                    : 'bg-white/15 text-emerald-300'
                }`}
              >
                <Timer className="h-4 w-4" aria-hidden="true" />
                <span>{stopwatchText}</span>
              </div>
            )}
          </div>
        </div>

        {/* Progress Bar + Late Warning Strip */}
        <div className="mx-auto mt-2.5 max-w-6xl">
          <div className="h-2 w-full overflow-hidden rounded-full bg-white/15">
            <div
              className={`h-full rounded-full transition-all duration-200 ${
                allCollected || isDone
                  ? 'bg-emerald-400'
                  : isLate
                    ? 'bg-red-400'
                    : 'bg-amber-400'
              }`}
              style={{ width: `${isDone ? 100 : progressPct}%` }}
            />
          </div>
          {isLate && !isDone && (
            <div className="mt-2 flex items-center justify-center gap-1.5 rounded-xl bg-red-600/90 px-3 py-1.5 text-xs font-black text-white">
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{copy.lateBadge}</span>
            </div>
          )}
          {(order.warehousePriorityPick || order.warehouseMysteryGift) && (
            <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
              {order.warehousePriorityPick && (
                <span className="inline-flex items-center gap-1 rounded-lg bg-[#F59E0B] px-2.5 py-1 text-xs font-black text-[#141A15]">
                  <Zap className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                  <span>{copy.priorityPickBanner}</span>
                </span>
              )}
              {order.warehouseMysteryGift && (
                <span className="inline-flex items-center gap-1 rounded-lg border border-amber-400/50 bg-[#064E3B] px-2.5 py-1 text-xs font-black text-amber-300">
                  <Gift className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{copy.mysteryGiftBanner}</span>
                </span>
              )}
            </div>
          )}
        </div>
      </header>

      {/* Scrollable Big-Photo Picking Grid (ZERO PRICES ANYWHERE) */}
      <main className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-6xl">
          {!isDone && !isPacking && (
            <div className="px-4 pt-3.5">
              <button
                type="button"
                disabled={busy}
                onClick={() => onStartOrder(order)}
                data-testid="picking-drawer-start-btn"
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-slate-900 px-4 text-sm font-black text-white shadow-sm transition-all hover:bg-slate-800 active:scale-[0.98] disabled:opacity-60"
              >
                <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                <span>{copy.startOrderBtn}</span>
              </button>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3.5 p-4 pb-36 md:grid-cols-3 lg:grid-cols-4">
            {order.items.map((item, idx) => {
              const itemKey = `${item.productId}__${idx}`;
              const isCollected =
                isDone ||
                collectedSet.has(itemKey) ||
                collectedSet.has(item.productId);
              const itemName = getLocalizedName(item);

              return (
                <button
                  key={itemKey}
                  type="button"
                  disabled={isDone}
                  onClick={() => onToggleItem(order, itemKey)}
                  data-testid={`drawer-pick-item-${idx}`}
                  aria-pressed={isCollected}
                  className={`relative flex flex-col rounded-3xl border-2 p-3 text-start transition-all active:scale-[0.98] ${
                    isCollected
                      ? 'border-emerald-600 bg-emerald-100 shadow-sm'
                      : 'border-slate-300 bg-white shadow-sm hover:border-indigo-400'
                  } ${isDone ? 'cursor-default' : 'cursor-pointer'}`}
                >
                  {/* Large Green Checkmark Corner Badge When Collected */}
                  {isCollected && (
                    <span
                      data-testid={`drawer-pick-item-check-${idx}`}
                      className="absolute end-2.5 top-2.5 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-emerald-600 text-white shadow-md ring-2 ring-white"
                    >
                      <Check className="h-6 w-6 stroke-[3]" aria-hidden="true" />
                    </span>
                  )}

                  {/* Extra-Large Square Photo Frame */}
                  <div
                    className={`relative flex aspect-square max-h-44 w-full items-center justify-center overflow-hidden rounded-2xl bg-white p-2 ${
                      isCollected ? 'ring-2 ring-emerald-500/40' : 'ring-1 ring-slate-100'
                    }`}
                  >
                    <WarehouseItemPhoto
                      item={item}
                      alt={itemName}
                      fallbackLabel={copy.noPhotoFallbackLabel}
                    />
                  </div>

                  {/* SKU Pill + Oversized Quantity Badge */}
                  <div className="mt-3 flex items-center justify-between gap-2">
                    <span
                      dir="ltr"
                      className="truncate rounded-lg bg-amber-400 px-2.5 py-1 font-mono text-xs font-black tracking-wide text-slate-950"
                    >
                      {item.itemCode}
                    </span>
                    <span
                      dir="ltr"
                      data-testid={`drawer-pick-qty-${idx}`}
                      className={`shrink-0 rounded-xl px-3.5 py-1.5 font-display text-xl font-black tabular-nums shadow-2xs ${
                        isCollected
                          ? 'bg-emerald-700 text-white'
                          : 'bg-indigo-600 text-white'
                      }`}
                    >
                      x{item.quantity}
                    </span>
                  </div>

                  {/* High-Contrast Item Title & Pack Size (NO PRICES) */}
                  <p
                    className={`mt-2.5 line-clamp-2 text-base font-bold leading-snug ${
                      isCollected
                        ? 'text-emerald-950 line-through decoration-emerald-700/60'
                        : 'text-slate-900'
                    }`}
                  >
                    {itemName}
                  </p>

                  <p className="mt-1 text-xs font-bold text-slate-600">
                    {item.size}
                    {item.selectedOptionLabel ? ` · ${item.selectedOptionLabel}` : ''}
                  </p>

                  {item.isFragile && (
                    <p className="mt-1 text-xs font-black text-rose-700">
                      {copy.fragileTag}
                    </p>
                  )}

                  {item.kitchenNote && (
                    <p className="mt-1 rounded-lg bg-amber-100 px-2 py-1 text-xs font-bold text-amber-950">
                      {item.kitchenNote}
                    </p>
                  )}

                  {/* Bottom Tap Status Footer */}
                  <div className="mt-auto pt-2.5">
                    <span
                      className={`block text-xs font-black ${
                        isCollected ? 'text-emerald-800' : 'text-indigo-700'
                      }`}
                    >
                      {isCollected ? copy.collectedLabel : copy.tapToPickLabel}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </main>

      {/* Sticky Bottom Action Bar */}
      <div className="fixed inset-x-0 bottom-0 z-10 border-t border-slate-200 bg-white/95 p-4 backdrop-blur-md">
        <div className="mx-auto max-w-6xl">
          {isDone ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-emerald-800">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
                  <Check className="h-6 w-6 stroke-[3]" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-sm font-black">{copy.orderCompleteBanner}</p>
                  <p className="text-xs font-bold text-emerald-700 tabular-nums" dir="ltr">
                    {copy.doneInLabel} {stopwatchText}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[48px] rounded-2xl bg-slate-900 px-6 text-sm font-black text-white hover:bg-slate-800"
              >
                {copy.backBtn}
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              <p
                className={`text-center text-xs font-extrabold ${
                  allCollected ? 'text-emerald-700' : 'text-slate-600'
                }`}
              >
                {allCollected ? copy.allCollectedHint : copy.tapCardsHint}
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={() => void onMarkOrderReady(order)}
                data-testid="drawer-done-ready-btn"
                className={`flex min-h-[60px] w-full items-center justify-center gap-2.5 rounded-2xl bg-[#059669] px-5 text-lg font-black text-white shadow-lg transition-all hover:bg-emerald-700 active:scale-[0.98] disabled:opacity-60 ${
                  allCollected ? 'ring-4 ring-emerald-200' : ''
                }`}
              >
                {busy ? (
                  <>
                    <Loader2 className="h-6 w-6 animate-spin" aria-hidden="true" />
                    <span>{copy.completingBtn}</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
                    <span>{copy.doneReadyBtn}</span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
