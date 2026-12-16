import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import type { Language, OrderRecord } from '../../types/grocery';
import {
  countTargetOrdersForReset,
  type ResetOrdersMode,
} from '../../utils/resetOrdersLogic';
import {
  OwnerPasswordVerificationError,
  resetStoreOrders,
  type ResetStoreOrdersActor,
  type ResetStoreOrdersResult,
} from '../../utils/resetOrdersService';

export interface ResetOrdersModalProps {
  isOpen: boolean;
  language: Language;
  orders: OrderRecord[];
  actor: ResetStoreOrdersActor;
  onClose: () => void;
  onSuccess: (result: ResetStoreOrdersResult) => void;
}

const COPY = {
  ku: {
    title: 'سڕینەوەی داواکارییەکان و ڕیسێتکردنی تۆمار',
    subtitle:
      'تەنها داواکارییە تاقیکارییەکان و ژمێرەرەکان دەسڕێنەوە — کاڵاکان، پۆلەکان، وێنەکان و هەژماری کارمەندان پارێزراون.',
    scopeLabel: 'جۆری سڕینەوە هەڵبژێرە',
    optionATitle: 'سڕینەوەی هەموو داواکارییەکان و ڕیسێتکردنی ژمێرەری ستاف و شۆفێر',
    optionADesc:
      'هەموو داواکارییەکان (چالاک و تەواوبوو) دەسڕێتەوە، ژمارەی داواکاری داهاتوو لە #SM-1001 دەستپێدەکات، و ئاماری تاقیکاری کۆگا و شۆفێر سفر دەکاتەوە (وشەی نهێنی و PINەکان وەک خۆیان دەمێننەوە).',
    optionBTitle: 'تەنها سڕینەوەی داواکارییە تەواوبوو و هەڵوەشاوەکان',
    optionBDesc:
      'تەنها داواکارییەکانی گەیشتوو (Delivered) و هەڵوەشاوە (Cancelled) دەسڕێتەوە و داواکارییە چالاکەکان دەستکاری ناکات.',
    warningAll:
      'ئاگاداری گرنگ: ئەم کردارە بە هەمیشەیی {count} داواکاری دەسڕێتەوە، ژمارەی داواکاری دەکاتەوە #SM-1001 و ژمێرەرە تاقیکارییەکان سفر دەکاتەوە.',
    warningAllZero:
      'ئێستا هیچ داواکارییەک نییە، بەڵام ژمارەی داواکاری داهاتوو ڕێکدەخرێتەوە بۆ #SM-1001 و ژمێرەری کۆگا و شۆفێر سفر دەکرێنەوە.',
    warningHistory:
      'ئاگاداری گرنگ: ئەم کردارە بە هەمیشەیی {count} داواکاری تەواوبوو / هەڵوەشاوە لە مێژوو دەسڕێتەوە ({active} داواکاری چالاک دەمێننەوە).',
    warningHistoryZero:
      'هیچ داواکارییەکی تەواوبوو یان هەڵوەشاوە نییە بۆ سڕینەوە.',
    passwordLabel: 'وشەی نهێنی خاوەن کار بنووسە بۆ پشتڕاستکردنەوە',
    passwordPlaceholder: 'وشەی نهێنی چوونەژوورەوەی خاوەن کار',
    showPasswordAria: 'پیشاندانی وشەی نهێنی',
    hidePasswordAria: 'شاردنەوەی وشەی نهێنی',
    wrongPassword: 'وشەی نهێنی خاوەن کار هەڵەیە. سڕینەوە ڕاگیرا.',
    genericError: 'هەڵەیەک ڕوویدا لە کاتی سڕینەوەی داواکارییەکان. تکایە دووبارە هەوڵبدەرەوە.',
    confirmBtn: 'پشتڕاستکردنەوە و سڕینەوەی داواکارییەکان',
    deletingProgress: 'سڕینەوەی داواکارییە تاقیکارییەکان...',
    deletingProgressCount: 'سڕینەوەی داواکارییەکان ({done} / {total})...',
    resettingCountersProgress: 'ڕیسێتکردنی ژمێرەرەکان بۆ #SM-1001...',
    cancelBtn: 'پاشگەزبوونەوە',
    closeAria: 'داخستن',
    preservedNote:
      'پارێزراوە: کاڵاکان، پۆلەکان، بانەرەکان، وێنە/ڤیدیۆکان، و هەژمارەکانی ستاف و شۆفێر.',
    countBadge: '{count} داواکاری',
  },
  ar: {
    title: 'حذف الطلبات وإعادة ضبط سجل الاختبار',
    subtitle:
      'يتم حذف الطلبات والعدادات التجريبية فقط — المنتجات والأقسام والصور وحسابات الفريق والعملاء محمية بالكامل.',
    scopeLabel: 'اختر نطاق الحذف',
    optionATitle: 'حذف جميع الطلبات وإعادة ضبط عدادات المخزن والسائقين',
    optionADesc:
      'يحذف جميع الطلبات (النشطة والمكتملة)، يعيد رقم الطلب التالي إلى #SM-1001، ويصفّر إحصائيات المخزن والسائقين مع الإبقاء على جميع الحسابات وكلمات المرور والـ PIN سليمة.',
    optionBTitle: 'حذف سجل الطلبات المكتملة فقط',
    optionBDesc:
      'يحذف الطلبات المكتملة (Delivered) والملغاة (Cancelled) فقط، ويبقي الطلبات الجارية دون مساس.',
    warningAll:
      'تحذير دائم: سيؤدي هذا الإجراء إلى حذف {count} طلب نهائياً وإعادة ضبط السجل والعدادات إلى #SM-1001.',
    warningAllZero:
      'لا توجد طلبات حالياً، ولكن سيتم إعادة ضبط عداد الطلبات إلى #SM-1001 وتصفير عدادات المخزن والسائقين.',
    warningHistory:
      'تحذير دائم: سيؤدي هذا الإجراء إلى حذف {count} طلب مكتمل/ملغى نهائياً (مع بقاء {active} طلب نشط دون تغيير).',
    warningHistoryZero:
      'لا توجد طلبات مكتملة أو ملغاة لحذفها حالياً.',
    passwordLabel: 'أدخل كلمة مرور المالك للتأكيد',
    passwordPlaceholder: 'كلمة مرور تسجيل دخول المالك',
    showPasswordAria: 'إظهار كلمة المرور',
    hidePasswordAria: 'إخفاء كلمة المرور',
    wrongPassword: 'كلمة مرور المالك غير صحيحة. تم إيقاف الحذف.',
    genericError: 'حدث خطأ أثناء حذف الطلبات. يرجى المحاولة مرة أخرى.',
    confirmBtn: 'تأكيد وحذف الطلبات',
    deletingProgress: 'جاري حذف الطلبات التجريبية...',
    deletingProgressCount: 'جاري حذف الطلبات ({done} / {total})...',
    resettingCountersProgress: 'جاري إعادة ضبط العدادات إلى #SM-1001...',
    cancelBtn: 'إلغاء',
    closeAria: 'إغلاق',
    preservedNote:
      'محمي ولا يتأثر: المنتجات، الأقسام، البنرات، الصور/الفيديو، وحسابات الموظفين والسائقين.',
    countBadge: '{count} طلب',
  },
  en: {
    title: 'Delete Orders & Reset Test History',
    subtitle:
      'Wipe test orders and counters cleanly — Products, Categories, Banners, Media, and Staff/Driver accounts are never deleted.',
    scopeLabel: 'Select Reset Scope',
    optionATitle: 'Delete All Orders & Reset Staff/Driver Counters',
    optionADesc:
      'Permanently deletes all active and completed orders, resets the next order number to #SM-1001, and zeroes Warehouse & Driver test counters while keeping all logins and PINs intact.',
    optionBTitle: 'Delete Completed Order History Only',
    optionBDesc:
      'Deletes only Delivered and Cancelled orders while keeping any active in-progress orders untouched.',
    warningAll:
      'This will permanently delete {count} test orders and reset history & counters.',
    warningAllZero:
      'There are currently 0 orders. Confirming will reset the order sequence to #SM-1001 and zero Warehouse & Driver counters.',
    warningHistory:
      'This will permanently delete {count} completed/cancelled orders ({active} active orders will remain untouched).',
    warningHistoryZero:
      'There are currently 0 completed or cancelled orders to delete.',
    passwordLabel: 'Owner Login Password (Required)',
    passwordPlaceholder: 'Enter your Owner password',
    showPasswordAria: 'Show password',
    hidePasswordAria: 'Hide password',
    wrongPassword: 'Incorrect Owner password. Deletion blocked.',
    genericError: 'Failed to delete orders. Please try again.',
    confirmBtn: 'Confirm & Delete Orders',
    deletingProgress: 'Deleting test orders...',
    deletingProgressCount: 'Deleting test orders ({done} / {total})...',
    resettingCountersProgress: 'Resetting counters to #SM-1001...',
    cancelBtn: 'Cancel',
    closeAria: 'Close',
    preservedNote:
      'Always preserved: Products, Categories, Banners, Media, Owner credentials, and Staff/Driver accounts.',
    countBadge: '{count} orders',
  },
} as const;

export function ResetOrdersModal({
  isOpen,
  language,
  orders,
  actor,
  onClose,
  onSuccess,
}: ResetOrdersModalProps) {
  const copy = COPY[language] ?? COPY.ku;
  const dir = language === 'en' ? 'ltr' : 'rtl';

  const [mode, setMode] = useState<ResetOrdersMode>('all');
  const [ownerPassword, setOwnerPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [running, setRunning] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const passwordInputRef = useRef<HTMLInputElement | null>(null);

  const counts = useMemo(() => countTargetOrdersForReset(orders), [orders]);

  const targetCount =
    mode === 'all' ? counts.totalCount : counts.historyOnlyCount;

  useEffect(() => {
    if (!isOpen) return;
    setMode('all');
    setOwnerPassword('');
    setShowPassword(false);
    setErrorMessage(null);
    setProgressText('');
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !running) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose, running]);

  if (!isOpen) return null;

  const warningText =
    mode === 'all'
      ? targetCount > 0
        ? copy.warningAll.replace('{count}', String(targetCount))
        : copy.warningAllZero
      : targetCount > 0
        ? copy.warningHistory
            .replace('{count}', String(targetCount))
            .replace('{active}', String(counts.activeInProgressCount))
        : copy.warningHistoryZero;

  const canSubmit = ownerPassword.trim().length > 0 && !running;

  async function handleConfirmDelete(event: FormEvent) {
    event.preventDefault();
    if (!canSubmit) return;

    setRunning(true);
    setErrorMessage(null);
    setProgressText(copy.deletingProgress);

    try {
      const result = await resetStoreOrders({
        mode,
        ownerPassword: ownerPassword.trim(),
        actor,
        onProgress: (p) => {
          if (p.stage === 'deleting' && p.totalTarget > 0) {
            setProgressText(
              copy.deletingProgressCount
                .replace('{done}', String(p.deletedSoFar))
                .replace('{total}', String(p.totalTarget))
            );
          } else if (p.stage === 'resetting_counters') {
            setProgressText(copy.resettingCountersProgress);
          } else {
            setProgressText(copy.deletingProgress);
          }
        },
      });

      setOwnerPassword('');
      onSuccess(result);
      onClose();
    } catch (error) {
      if (
        error instanceof OwnerPasswordVerificationError &&
        error.code === 'OWNER_LOCKED_OUT'
      ) {
        setErrorMessage(error.message);
      } else if (
        error instanceof OwnerPasswordVerificationError ||
        (error instanceof Error &&
          'code' in error &&
          (error as { code?: string }).code === 'INVALID_OWNER_PASSWORD')
      ) {
        setErrorMessage(copy.wrongPassword);
        passwordInputRef.current?.focus();
      } else {
        setErrorMessage(
          error instanceof Error && error.message
            ? error.message
            : copy.genericError
        );
      }
    } finally {
      setRunning(false);
      setProgressText('');
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="reset-orders-modal-title"
      dir={dir}
      data-testid="reset-orders-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget && !running) {
          onClose();
        }
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
    >
      <div className="relative max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-rose-200 bg-white shadow-2xl">
        {/* Top Danger Header */}
        <div className="relative border-b border-rose-100 bg-gradient-to-br from-rose-700 via-rose-600 to-red-700 px-5 py-4 text-white">
          <button
            type="button"
            data-testid="reset-orders-close-btn"
            aria-label={copy.closeAria}
            disabled={running}
            onClick={onClose}
            className="absolute end-3.5 top-3.5 flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-white transition hover:bg-white/25 active:scale-95 disabled:opacity-50"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>

          <div className="flex items-center gap-3 pe-10">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15">
              <ShieldAlert className="h-6 w-6 text-white" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="reset-orders-modal-title"
                className="font-display text-lg font-black tracking-tight text-white"
              >
                {copy.title}
              </h2>
              <p className="mt-0.5 text-xs leading-relaxed text-rose-50/95">
                {copy.subtitle}
              </p>
            </div>
          </div>
        </div>

        {/* Form Body */}
        <form onSubmit={handleConfirmDelete} className="space-y-4 p-5">
          {/* Scope Radio Selection */}
          <fieldset className="space-y-2.5" disabled={running}>
            <legend className="text-xs font-extrabold text-slate-700">
              {copy.scopeLabel}
            </legend>

            <label
              data-testid="reset-scope-all"
              className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition ${
                mode === 'all'
                  ? 'border-rose-500 bg-rose-50/60 ring-1 ring-rose-500/30'
                  : 'border-slate-200 bg-white hover:bg-slate-50'
              }`}
            >
              <input
                type="radio"
                name="reset-orders-scope"
                value="all"
                checked={mode === 'all'}
                onChange={() => {
                  setMode('all');
                  setErrorMessage(null);
                }}
                className="mt-1 h-4 w-4 shrink-0 accent-rose-600"
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-extrabold text-slate-900">
                    {copy.optionATitle}
                  </span>
                  <span className="rounded-md bg-rose-100 px-2 py-0.5 text-[11px] font-bold tabular-nums text-rose-800">
                    {copy.countBadge.replace(
                      '{count}',
                      String(counts.totalCount)
                    )}
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  {copy.optionADesc}
                </p>
              </div>
            </label>

            <label
              data-testid="reset-scope-history"
              className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition ${
                mode === 'historyOnly'
                  ? 'border-rose-500 bg-rose-50/60 ring-1 ring-rose-500/30'
                  : 'border-slate-200 bg-white hover:bg-slate-50'
              }`}
            >
              <input
                type="radio"
                name="reset-orders-scope"
                value="historyOnly"
                checked={mode === 'historyOnly'}
                onChange={() => {
                  setMode('historyOnly');
                  setErrorMessage(null);
                }}
                className="mt-1 h-4 w-4 shrink-0 accent-rose-600"
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-extrabold text-slate-900">
                    {copy.optionBTitle}
                  </span>
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-bold tabular-nums text-slate-700">
                    {copy.countBadge.replace(
                      '{count}',
                      String(counts.historyOnlyCount)
                    )}
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  {copy.optionBDesc}
                </p>
              </div>
            </label>
          </fieldset>

          {/* Red Warning Banner with Exact Count */}
          <div
            role="alert"
            data-testid="reset-orders-warning-banner"
            className="flex items-start gap-2.5 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-3 text-xs font-bold leading-relaxed text-rose-900"
          >
            <AlertTriangle
              className="mt-0.5 h-4 w-4 shrink-0 text-rose-600"
              aria-hidden="true"
            />
            <span className="tabular-nums">{warningText}</span>
          </div>

          {/* Mandatory Owner Password Verification */}
          <div>
            <label
              htmlFor="reset-orders-owner-password"
              className="mb-1.5 block text-xs font-extrabold text-slate-800"
            >
              {copy.passwordLabel}
            </label>
            <div className="relative">
              <Lock
                className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                ref={passwordInputRef}
                id="reset-orders-owner-password"
                data-testid="reset-orders-password-input"
                type={showPassword ? 'text' : 'password'}
                dir="ltr"
                autoComplete="current-password"
                disabled={running}
                value={ownerPassword}
                onChange={(e) => {
                  setOwnerPassword(e.target.value);
                  if (errorMessage) setErrorMessage(null);
                }}
                placeholder={copy.passwordPlaceholder}
                className="h-12 w-full rounded-xl border border-slate-300 bg-white ps-10 pe-12 text-start text-sm font-semibold text-slate-900 placeholder:text-slate-400 transition focus:border-rose-600 focus:outline-none focus:ring-2 focus:ring-rose-500/20 disabled:opacity-60"
              />
              <button
                type="button"
                data-testid="reset-orders-toggle-password"
                aria-label={
                  showPassword ? copy.hidePasswordAria : copy.showPasswordAria
                }
                disabled={running}
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute end-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          {/* Inline Error Banner */}
          {errorMessage && (
            <div
              role="alert"
              data-testid="reset-orders-error"
              className="flex items-start gap-2 rounded-xl border border-rose-300 bg-rose-100/80 px-3.5 py-2.5 text-xs font-extrabold text-rose-900"
            >
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0 text-rose-700"
                aria-hidden="true"
              />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-col-reverse gap-2.5 pt-1 sm:flex-row sm:justify-end">
            <button
              type="button"
              disabled={running}
              onClick={onClose}
              className="min-h-[48px] rounded-xl border border-slate-300 bg-white px-5 text-sm font-bold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
            >
              {copy.cancelBtn}
            </button>
            <button
              type="submit"
              data-testid="reset-orders-confirm-btn"
              disabled={!canSubmit}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-rose-600 px-5 text-sm font-black text-white shadow-xs transition hover:bg-rose-700 active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-rose-300"
            >
              {running ? (
                <>
                  <Loader2
                    className="h-4 w-4 shrink-0 animate-spin"
                    aria-hidden="true"
                  />
                  <span>{progressText || copy.deletingProgress}</span>
                </>
              ) : (
                <>
                  <Trash2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{copy.confirmBtn}</span>
                </>
              )}
            </button>
          </div>

          <p className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-[11px] font-semibold text-emerald-900">
            {copy.preservedNote}
          </p>
        </form>
      </div>
    </div>
  );
}
