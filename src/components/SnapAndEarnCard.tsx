import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Camera,
  CheckCircle2,
  Clock,
  ImagePlus,
  Loader2,
  MessageCircle,
  Send,
  Trash2,
  XCircle,
} from 'lucide-react';
import { HighlightBadgeSvg } from './icons/BrandIcons';
import { formatIqd } from '../i18n/format';
import { submitStoryClaim } from '../services/viralFirestoreService';
import { trackFunnelEvent } from '../services/funnelService';
import type {
  Language,
  OrderRecord,
  StoryClaimPlatform,
  StoryClaimRecord,
} from '../types/grocery';
import { compressImageFileToDataUrl } from '../utils/imageCompress';
import {
  STORY_REWARD_IQD,
  buildStoryClaimWhatsAppUrl,
} from '../utils/viralGrowthEngine';

interface SnapAndEarnCardProps {
  language: Language;
  uid: string | null;
  customerName: string;
  phoneDisplay: string;
  phoneNormalized: string;
  storeWhatsappPhone: string;
  deliveredOrders: OrderRecord[];
  defaultOrder?: OrderRecord | null;
  existingClaims?: StoryClaimRecord[];
  onClaimSubmitted?: (claim: StoryClaimRecord) => void;
  compact?: boolean;
}

const PLATFORMS: { id: StoryClaimPlatform; label: string }[] = [
  { id: 'instagram', label: 'Instagram' },
  { id: 'snapchat', label: 'Snapchat' },
  { id: 'tiktok', label: 'TikTok' },
];

const COPY = {
  ku: {
    eyebrow: 'وێنە بگرە و قازانج بکە',
    title: '٢٬٠٠٠ د.ع بانکی کاش بۆ ستۆرییەکەت!',
    subtitle:
      'وێنەی جانتای SupperMart لە ستۆری ئینستاگرام، سناپچات یان تیکتۆک بڵاوبکەرەوە و تاگی @SupperMart.iq بکە بۆ وەرگرتنی ٢٬٠٠٠ د.ع بانکی کاش!',
    whatsappBtn: 'ناردنی سکرینشۆت لە واتساپ',
    openInAppBtn: 'تۆمارکردنی داواکاری لە ئەپدا',
    hideInAppBtn: 'داخستنی فۆرم',
    orderLabel: 'داواکاری گەیەندراو',
    platformLabel: 'پلاتفۆرم',
    handleLabel: 'ناوی ئەکاونتەکەت (@username)',
    handlePlaceholder: '@sara.erbil',
    screenshotLabel: 'وێنەی سکرینشۆت (ئارەزوومەندانە)',
    uploadBtn: 'هەڵبژاردنی سکرینشۆت',
    uploading: 'خەریکە بچووک دەکرێتەوە...',
    submitBtn: 'ناردنی داواکاری (+٢٬٠٠٠ د.ع)',
    submitting: 'دەنێردرێت...',
    noDeliveredYet:
      'لەگەڵ گەیشتنی یەکەم داواکارییەکەت دەتوانیت لێرەوە سکرینشۆت بنێریت و ٢٬٠٠٠ د.ع وەربگریت.',
    handleRequired: 'تکایە ناوی ئەکاونتەکەت بنووسە (بۆ نموونە @username).',
    alreadyClaimedErr: 'پێشتر بۆ ئەم داواکارییە داواکاری ستۆریت تۆمار کردووە.',
    genericErr: 'نەتوانرا بنێردرێت. تکایە دووبارە هەوڵبدە یان لە واتساپ بینێرە.',
    statusPending: 'لەژێر پشکنیندایە — پاش پەسەندکردن ٢٬٠٠٠ د.ع دەچێتە سەر بانکی کاشەکەت',
    statusApproved: 'پەسەندکرا! +٢٬٠٠٠ د.ع چووە سەر بانکی کاشەکەت',
    statusRejected: 'ئەم داواکارییە پەسەند نەکرا',
    submittedToast: 'داواکاری ستۆرییەکەت وەرگیرا! تیمی ئێمە بە خێرایی پشکنینی بۆ دەکات.',
  },
  ar: {
    eyebrow: 'صوّر واربح',
    title: 'اربح 2,000 د.ع كاش بنك مقابل الستوري!',
    subtitle:
      'انشر صورة حقيبة SupperMart على ستوري إنستغرام أو سناب شات أو تيك توك مع تاغ @SupperMart.iq واحصل على 2,000 د.ع في كاش بنك!',
    whatsappBtn: 'إرسال لقطة الشاشة عبر واتساب',
    openInAppBtn: 'تقديم الطلب داخل التطبيق',
    hideInAppBtn: 'إخفاء النموذج',
    orderLabel: 'الطلب المُسلّم',
    platformLabel: 'المنصة',
    handleLabel: 'حسابك (@username)',
    handlePlaceholder: '@sara.erbil',
    screenshotLabel: 'لقطة شاشة الستوري (اختياري)',
    uploadBtn: 'إرفاق لقطة شاشة',
    uploading: 'جاري ضغط الصورة...',
    submitBtn: 'إرسال المطالبة (+2,000 د.ع)',
    submitting: 'جاري الإرسال...',
    noDeliveredYet:
      'بمجرد استلام أول طلب لك، يمكنك رفع ستوري الحقيبة هنا لكسب 2,000 د.ع كاش بنك.',
    handleRequired: 'يرجى إدخال اسم حسابك (مثال: @username).',
    alreadyClaimedErr: 'لقد قدّمت مطالبة ستوري لهذا الطلب مسبقاً.',
    genericErr: 'تعذّر الإرسال. حاول مرة أخرى أو أرسل اللقطة عبر واتساب.',
    statusPending: 'قيد المراجعة — سيُضاف 2,000 د.ع إلى كاش بنك فور الموافقة',
    statusApproved: 'تمت الموافقة! أُضيف +2,000 د.ع إلى رصيد كاش بنك',
    statusRejected: 'لم تتم الموافقة على هذه المطالبة',
    submittedToast: 'تم استلام مطالبتك! سيراجعها فريقنا قريباً.',
  },
  en: {
    eyebrow: 'Snap & Earn Story Bonus',
    title: 'Earn 2,000 IQD Cash Bank for Your Story!',
    subtitle:
      'Post your SupperMart bag on Instagram, Snapchat, or TikTok Story tagging @SupperMart.iq to earn 2,000 IQD Cash Bank!',
    whatsappBtn: 'Send Screenshot on WhatsApp',
    openInAppBtn: 'Submit Claim in App',
    hideInAppBtn: 'Hide Claim Form',
    orderLabel: 'Delivered Order',
    platformLabel: 'Platform',
    handleLabel: 'Your Handle (@username)',
    handlePlaceholder: '@sara.erbil',
    screenshotLabel: 'Story Screenshot (optional)',
    uploadBtn: 'Attach Screenshot',
    uploading: 'Compressing image...',
    submitBtn: 'Submit Claim (+2,000 IQD)',
    submitting: 'Submitting...',
    noDeliveredYet:
      'Once your first order is delivered, post a quick Story of your bag here to earn 2,000 IQD Cash Bank.',
    handleRequired: 'Please enter your social handle (e.g. @username).',
    alreadyClaimedErr: 'A Story claim has already been submitted for this order.',
    genericErr: 'Could not submit right now. Try again or send via WhatsApp.',
    statusPending: 'Pending review — 2,000 IQD will be credited once approved',
    statusApproved: 'Approved! +2,000 IQD credited to your Cash Bank',
    statusRejected: 'Claim was not approved',
    submittedToast: 'Story claim submitted! Our team will review it shortly.',
  },
} as const;

export function SnapAndEarnCard({
  language,
  uid,
  customerName,
  phoneDisplay,
  phoneNormalized,
  storeWhatsappPhone,
  deliveredOrders,
  defaultOrder = null,
  existingClaims = [],
  onClaimSubmitted,
  compact = false,
}: SnapAndEarnCardProps) {
  const c = COPY[language] ?? COPY.ku;
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const eligibleOrders = useMemo(() => {
    if (defaultOrder) return [defaultOrder];
    return deliveredOrders.filter((o) => o.status === 'Delivered');
  }, [defaultOrder, deliveredOrders]);

  const [selectedOrderId, setSelectedOrderId] = useState<string>(
    defaultOrder?.id ?? eligibleOrders[0]?.id ?? ''
  );
  const [formOpen, setFormOpen] = useState(false);
  const [platform, setPlatform] = useState<StoryClaimPlatform>('instagram');
  const [socialHandle, setSocialHandle] = useState('');
  const [screenshotDataUrl, setScreenshotDataUrl] = useState<string | null>(null);
  const [compressing, setCompressing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [justSubmitted, setJustSubmitted] = useState(false);

  const activeOrder = useMemo(() => {
    if (defaultOrder) return defaultOrder;
    return (
      eligibleOrders.find((o) => o.id === selectedOrderId) ??
      eligibleOrders[0] ??
      null
    );
  }, [defaultOrder, eligibleOrders, selectedOrderId]);

  const existingClaimForOrder = useMemo(() => {
    if (!activeOrder) return null;
    return (
      existingClaims.find(
        (cl) => cl.orderId === activeOrder.id || cl.orderNumber === activeOrder.orderNumber
      ) ?? null
    );
  }, [activeOrder, existingClaims]);

  const whatsappUrl = buildStoryClaimWhatsAppUrl({
    orderNumber: activeOrder?.orderNumber ?? '#SM',
    customerName: customerName || 'Customer',
    phoneDisplay: phoneDisplay || phoneNormalized || '',
    storeWhatsappPhone,
    lang: language,
  });

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setCompressing(true);
    try {
      const compressed = await compressImageFileToDataUrl(
        file,
        720,
        42_000,
        0.72,
        false
      );
      setScreenshotDataUrl(compressed);
    } catch {
      setErrorMsg(c.genericErr);
    } finally {
      setCompressing(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!uid || !activeOrder) return;
    const trimmed = socialHandle.trim();
    if (trimmed.length < 2) {
      setErrorMsg(c.handleRequired);
      return;
    }

    setErrorMsg(null);
    setSubmitting(true);
    try {
      const created = await submitStoryClaim({
        uid,
        customerName: customerName || 'Customer',
        phoneDisplay,
        phoneNormalized,
        orderId: activeOrder.id,
        orderNumber: activeOrder.orderNumber,
        platform,
        socialHandle: trimmed,
        screenshotDataUrl,
      });
      setJustSubmitted(true);
      setFormOpen(false);
      setSocialHandle('');
      setScreenshotDataUrl(null);
      void trackFunnelEvent('story_claim_submitted', {
        uid,
        orderId: activeOrder.id,
        valueIqd: created.bonusIqd,
        language,
      });
      onClaimSubmitted?.(created);
    } catch (err) {
      if (err instanceof Error && err.message === 'ALREADY_CLAIMED') {
        setErrorMsg(c.alreadyClaimedErr);
      } else {
        setErrorMsg(c.genericErr);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      data-testid={
        activeOrder ? `snap-earn-card-${activeOrder.id}` : 'snap-earn-card'
      }
      className={`rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-50/80 via-white to-emerald-50/40 shadow-2xs ${
        compact ? 'p-3.5' : 'p-5'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-amber-700">
            <Camera className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{c.eyebrow}</span>
          </p>
          <h3
            className={`mt-1 font-display font-extrabold tracking-tight text-slate-900 ${
              compact ? 'text-sm' : 'text-base'
            }`}
          >
            {c.title}
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-slate-600">
            {c.subtitle}
          </p>
        </div>

        <div className="shrink-0 rounded-xl border border-amber-200 bg-white px-2.5 py-1.5 text-center shadow-2xs">
          <p className="font-display text-xs font-extrabold text-[#15803D] tabular-nums">
            +{formatIqd(STORY_REWARD_IQD, language)}
          </p>
        </div>
      </div>

      {/* Existing claim status badge for active order */}
      {existingClaimForOrder && (
        <div
          data-testid="snap-earn-claim-status"
          className={`mt-3 flex items-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-bold ${
            existingClaimForOrder.status === 'approved'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : existingClaimForOrder.status === 'rejected'
                ? 'border-rose-200 bg-rose-50 text-rose-800'
                : 'border-amber-200 bg-amber-50 text-amber-900'
          }`}
        >
          {existingClaimForOrder.status === 'approved' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
          ) : existingClaimForOrder.status === 'rejected' ? (
            <XCircle className="h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
          ) : (
            <Clock className="h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
          )}
          <span className="min-w-0 flex-1">
            {existingClaimForOrder.status === 'approved'
              ? c.statusApproved
              : existingClaimForOrder.status === 'rejected'
                ? c.statusRejected
                : c.statusPending}{' '}
            <span className="font-mono font-semibold opacity-80" dir="ltr">
              ({existingClaimForOrder.socialHandle})
            </span>
          </span>
        </div>
      )}

      {justSubmitted && !existingClaimForOrder && (
        <div className="mt-3 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-900">
          <HighlightBadgeSvg className="h-4 w-4 shrink-0 text-emerald-700" />
          <span>{c.submittedToast}</span>
        </div>
      )}

      {/* Action Buttons: WhatsApp + In-App Claim Toggle */}
      {!existingClaimForOrder && (
        <div className="mt-3.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="snap-earn-whatsapp-btn"
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#15803D] px-3.5 text-xs font-extrabold text-white shadow-xs transition-transform hover:bg-[#166534] active:scale-[0.98]"
          >
            <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{c.whatsappBtn}</span>
          </a>

          {eligibleOrders.length > 0 && uid ? (
            <button
              type="button"
              data-testid="snap-earn-toggle-form-btn"
              onClick={() => {
                setFormOpen((v) => !v);
                setErrorMsg(null);
              }}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-white px-3.5 text-xs font-extrabold text-amber-900 transition-colors hover:bg-amber-50 active:scale-[0.98]"
            >
              <Send className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{formOpen ? c.hideInAppBtn : c.openInAppBtn}</span>
            </button>
          ) : (
            <div className="flex items-center rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-[11px] font-medium text-slate-500">
              {c.noDeliveredYet}
            </div>
          )}
        </div>
      )}

      {/* Order Picker when multiple delivered orders exist in Profile view */}
      {!defaultOrder && eligibleOrders.length > 1 && (
        <div className="mt-3">
          <label className="block text-[11px] font-semibold text-slate-600">
            {c.orderLabel}
          </label>
          <select
            value={activeOrder?.id ?? ''}
            onChange={(e) => setSelectedOrderId(e.target.value)}
            className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 focus:border-[#15803D] focus:outline-none"
          >
            {eligibleOrders.map((ord) => (
              <option key={ord.id} value={ord.id}>
                {ord.orderNumber} — {formatIqd(ord.grandTotal, language)}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* In-App Story Claim Form */}
      {formOpen && !existingClaimForOrder && activeOrder && uid && (
        <form
          onSubmit={handleSubmit}
          data-testid="snap-earn-in-app-form"
          className="mt-3.5 space-y-3 rounded-xl border border-slate-200 bg-white p-3.5"
        >
          {/* Platform Picker */}
          <div>
            <p className="text-[11px] font-bold text-slate-700">{c.platformLabel}</p>
            <div className="mt-1.5 grid grid-cols-3 gap-2">
              {PLATFORMS.map((item) => {
                const selected = platform === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setPlatform(item.id)}
                    aria-pressed={selected}
                    className={`min-h-[40px] rounded-xl text-xs font-bold transition-colors ${
                      selected
                        ? 'bg-slate-900 text-white'
                        : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Handle Input */}
          <div>
            <label className="block text-[11px] font-bold text-slate-700">
              {c.handleLabel} *
            </label>
            <input
              type="text"
              dir="ltr"
              required
              value={socialHandle}
              onChange={(e) => {
                setSocialHandle(e.target.value);
                setErrorMsg(null);
              }}
              placeholder={c.handlePlaceholder}
              className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-start text-sm text-slate-900 focus:border-[#15803D] focus:outline-none"
            />
          </div>

          {/* Optional Compressed Screenshot Upload */}
          <div>
            <p className="text-[11px] font-bold text-slate-700">
              {c.screenshotLabel}
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => void handleFileChange(e)}
              className="hidden"
            />
            {screenshotDataUrl ? (
              <div className="mt-1.5 flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50/50 p-2">
                <img
                  src={screenshotDataUrl}
                  alt="Story screenshot preview"
                  className="h-14 w-14 rounded-lg object-cover"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-emerald-900">
                    {activeOrder.orderNumber}
                  </p>
                  <button
                    type="button"
                    onClick={() => setScreenshotDataUrl(null)}
                    className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-rose-700 hover:underline"
                  >
                    <Trash2 className="h-3 w-3" aria-hidden="true" />
                    <span>Remove</span>
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                disabled={compressing}
                onClick={() => fileInputRef.current?.click()}
                className="mt-1.5 inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 text-xs font-bold text-slate-700 hover:border-[#15803D] hover:bg-emerald-50/40 disabled:opacity-60"
              >
                {compressing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>{c.uploading}</span>
                  </>
                ) : (
                  <>
                    <ImagePlus className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
                    <span>{c.uploadBtn}</span>
                  </>
                )}
              </button>
            )}
          </div>

          {errorMsg && (
            <p className="text-xs font-semibold text-rose-700">{errorMsg}</p>
          )}

          <button
            type="submit"
            disabled={submitting || compressing}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 text-xs font-extrabold text-slate-950 shadow-xs transition-transform hover:bg-amber-400 active:scale-[0.98] disabled:opacity-60"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            <span>{submitting ? c.submitting : c.submitBtn}</span>
          </button>
        </form>
      )}
    </section>
  );
}
