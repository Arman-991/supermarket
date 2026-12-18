import { useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Cpu,
  Crown,
  Gift,
  KeyRound,
  Loader2,
  Package,
  Percent,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Truck,
  Zap,
} from 'lucide-react';
import { useStoreConfig } from '../context/StoreConfigContext';
import { formatIqd } from '../i18n/format';
import {
  redeemMembershipCodeTransaction,
  type RedeemCodeErrorCode,
} from '../services/storeConfigService';
import type {
  Language,
  UserProfile,
  VipMembershipProfile,
} from '../types/grocery';
import {
  getLocalizedCardBenefits,
  getLocalizedCardName,
  isVipMembershipActive,
  normalizeVipCode,
} from '../utils/storeConfigEngine';

interface MembershipPageProps {
  language: Language;
  uid: string | null;
  profile: UserProfile | null;
  activeVip: VipMembershipProfile | null;
  onBack: () => void;
  onOrderPhysicalCardToCart: () => void;
  onQuickOrderPhysicalCardCod?: () => Promise<void>;
  onVipActivated: (vip: VipMembershipProfile) => void;
}

const COPY: Record<
  Language,
  {
    back: string;
    pageTitle: string;
    pageSubtitle: string;
    activeStatus: string;
    inactiveStatus: string;
    validUntil: string;
    cardHolder: string;
    guestHolder: string;
    benefitsTitle: string;
    freeDeliveryTag: string;
    extraDiscountTag: string;
    cashBankTag: string;
    expressTag: string;
    orderSectionTitle: string;
    orderSectionDesc: string;
    orderCardCta: string;
    quickCodCta: string;
    quickCodDone: string;
    activateTitle: string;
    activateSubtitle: string;
    codePlaceholder: string;
    activateBtn: string;
    activating: string;
    successTitle: string;
    successBody: string;
    errors: Record<RedeemCodeErrorCode, string>;
  }
> = {
  ku: {
    back: 'گەڕانەوە',
    pageTitle: 'کارتی فیزیکی VIP سوپەرمارت',
    pageSubtitle:
      'گەیاندنی خۆڕایی، داشکاندنی خێرای زیادە و دووهێندە کاش بانک بۆ هەموو داواکارییەکانت.',
    activeStatus: 'ئەندامێتی VIP چالاکە ✓',
    inactiveStatus: 'کارتی فیزیکی بەردەستە',
    validUntil: 'بەردەوامە تا',
    cardHolder: 'خاوەن کارت',
    guestHolder: 'کڕیاری بەڕێزی سوپەرمارت',
    benefitsTitle: 'سوودە تایبەتەکانی کارتی VIP',
    freeDeliveryTag: 'گەیاندنی خۆڕایی',
    extraDiscountTag: 'داشکاندنی زیادە',
    cashBankTag: 'کاش بانک',
    expressTag: 'ئامادەکردنی خێرا VIP',
    orderSectionTitle: 'هێشتا کارتی VIPت نییە؟',
    orderSectionDesc:
      'داوای کارتی فیزیکی زێڕینی سوپەرمارت بکە و بە پارەدانی کاش لە کاتی گەیشتن (COD) بۆتی دەهێنینە بەر دەرگا.',
    orderCardCta: 'داواکردنی کارتی فیزیکی',
    quickCodCta: 'داواکردنی خێرا بە یەک کرتە (COD)',
    quickCodDone: 'داواکاری کارتی فیزیکیت تۆمارکرا! لەگەڵ تیمەکەمان پەیوەندیت پێوە دەکەین.',
    activateTitle: 'کارتی فیزیکیت لەدەستە؟ کۆدەکە لێرە بنووسە',
    activateSubtitle:
      'کۆدی سەر کارتە چاپکراوەکەت بنووسە (بۆ نموونە SM-VIP-8492) بۆ چالاککردنی یەکسەر.',
    codePlaceholder: 'بۆ نموونە SM-VIP-8492',
    activateBtn: 'چالاککردنی کارتی ئەندامێتی',
    activating: 'پشکنینی کۆد…',
    successTitle: 'پیرۆزە! کارتی VIP سوپەرمارت چالاک کرا!',
    successBody:
      'لە ئێستاوە گەیاندنی خۆڕایی، داشکاندنی خێرای VIP و خەڵاتی زیادەی کاش بانک بە خۆکاری لە سەبەتەکەتدا جێبەجێ دەبێت.',
    errors: {
      empty: 'تکایە کۆدی سەر کارتی فیزیکییەکەت بنووسە.',
      not_authenticated: 'تکایە کەمێک چاوەڕوان بە تا پڕۆفایلەکەت ئامادە دەبێت و دووبارە هەوڵبدەرەوە.',
      not_found: 'ئەم کۆدە نەدۆزرایەوە. تکایە دڵنیابە لە نووسینی دروستی کۆدەکە.',
      already_used: 'ئەم کۆدە پێشتر بەکارهێنراوە و ناکرێت دووبارە چالاک بکرێت.',
      revoked: 'ئەم کۆدە ڕاگیراوە. تکایە پەیوەندی بە خزمەتگوزاری کڕیارانەوە بکە.',
      expired: 'ماوەی ئەم کۆدە بەسەرچووە.',
      unknown: 'کێشەیەک ڕوویدا لە چالاککردنی کۆدەکە. تکایە دووبارە هەوڵبدەرەوە.',
    },
  },
  ar: {
    back: 'رجوع',
    pageTitle: 'بطاقة VIP الفعلية من سوبرمارت',
    pageSubtitle:
      'توصيل مجاني غير محدود، خصم فوري إضافي ومضاعفة مكافآت الكاش بنك على كل طلب.',
    activeStatus: 'عضوية VIP مفعّلة ✓',
    inactiveStatus: 'البطاقة الفعلية متوفرة',
    validUntil: 'صالحة حتى',
    cardHolder: 'حامل البطاقة',
    guestHolder: 'عميل سوبرمارت المميز',
    benefitsTitle: 'مزايا بطاقة VIP الحصرية',
    freeDeliveryTag: 'توصيل مجاني',
    extraDiscountTag: 'خصم إضافي',
    cashBankTag: 'كاش بنك',
    expressTag: 'أولوية VIP سريعة',
    orderSectionTitle: 'ليس لديك بطاقة VIP بعد؟',
    orderSectionDesc:
      'اطلب بطاقة العضوية الفعلية الذهبية وستصل إلى باب منزلك مع الدفع نقداً عند الاستلام (COD).',
    orderCardCta: 'اطلب البطاقة الفعلية',
    quickCodCta: 'طلب فوري بضغطة واحدة (COD)',
    quickCodDone: 'تم استلام طلب بطاقة VIP الفعلية بنجاح! سنوصلها لك قريباً.',
    activateTitle: 'لديك البطاقة الفعلية؟ أدخل الكود هنا',
    activateSubtitle:
      'أدخل الكود المطبوع على بطاقتك (مثال: SM-VIP-8492) لتفعيل المزايا فوراً.',
    codePlaceholder: 'مثال: SM-VIP-8492',
    activateBtn: 'تفعيل بطاقة العضوية',
    activating: 'جاري التحقق من الكود…',
    successTitle: 'مبروك! تم تفعيل عضوية VIP بنجاح!',
    successBody:
      'تم تفعيل التوصيل المجاني والخصم الفوري ومضاعفة الكاش بنك تلقائياً في سلة التسوق.',
    errors: {
      empty: 'يرجى إدخال كود البطاقة المطبوع.',
      not_authenticated: 'يرجى الانتظار لحظة حتى يجهز حسابك ثم أعد المحاولة.',
      not_found: 'هذا الكود غير صحيح أو غير موجود. تأكد من الأحرف والأرقام.',
      already_used: 'تم استخدام هذا الكود مسبقاً ولا يمكن تفعيله مرة أخرى.',
      revoked: 'تم إيقاف هذا الكود. يرجى التواصل مع دعم سوبرمارت.',
      expired: 'انتهت صلاحية هذا الكود.',
      unknown: 'حدث خطأ أثناء تفعيل الكود. يرجى المحاولة مرة أخرى.',
    },
  },
  en: {
    back: 'Back',
    pageTitle: 'Suppermart Physical VIP Card',
    pageSubtitle:
      'Enjoy free delivery, extra instant VIP basket discounts, and boosted Cash Bank rewards on every order.',
    activeStatus: 'VIP Member Active ✓',
    inactiveStatus: 'Physical Card Available',
    validUntil: 'Valid until',
    cardHolder: 'Card Holder',
    guestHolder: 'Suppermart Valued Member',
    benefitsTitle: 'Exclusive VIP Card Benefits',
    freeDeliveryTag: 'Free Delivery',
    extraDiscountTag: 'Extra Discount',
    cashBankTag: 'Cash Bank',
    expressTag: 'VIP Express Dispatch',
    orderSectionTitle: 'Don’t Have Your Physical VIP Card Yet?',
    orderSectionDesc:
      'Order your glossy emerald & gold Physical VIP Card delivered straight to your Erbil door with Cash on Delivery.',
    orderCardCta: 'Order Physical Card',
    quickCodCta: '1-Tap Order Card Now (COD)',
    quickCodDone: 'Your Physical VIP Card order has been placed! Our driver will deliver it to you.',
    activateTitle: 'Have Your Physical Card? Enter Code Here',
    activateSubtitle:
      'Type the unique code printed on your physical card (e.g. SM-VIP-8492) to unlock instant VIP savings.',
    codePlaceholder: 'e.g. SM-VIP-8492',
    activateBtn: 'Activate Membership',
    activating: 'Verifying code…',
    successTitle: 'Welcome to Suppermart VIP!',
    successBody:
      'Your VIP benefits are now live — Free Delivery, extra instant VIP discount, and boosted Cash Bank apply automatically in Cart.',
    errors: {
      empty: 'Please enter the printed code from your physical card.',
      not_authenticated: 'Setting up your session — please tap Activate again in a moment.',
      not_found: 'Code not found. Double-check the printed code on your card.',
      already_used: 'This membership code has already been redeemed.',
      revoked: 'This membership code has been disabled by Suppermart.',
      expired: 'This membership code has expired.',
      unknown: 'Could not activate this code right now. Please try again.',
    },
  },
};

export function MembershipPage({
  language,
  uid,
  profile,
  activeVip,
  onBack,
  onOrderPhysicalCardToCart,
  onQuickOrderPhysicalCardCod,
  onVipActivated,
}: MembershipPageProps) {
  const { storeConfig } = useStoreConfig();
  const plan = storeConfig.membership;
  const copy = COPY[language] ?? COPY.ku;
  const dir = language === 'en' ? 'ltr' : 'rtl';

  const [codeInput, setCodeInput] = useState('');
  const [redeeming, setRedeeming] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [justActivatedVip, setJustActivatedVip] =
    useState<VipMembershipProfile | null>(null);
  const [orderingCod, setOrderingCod] = useState(false);
  const [codOrderPlaced, setCodOrderPlaced] = useState(false);

  const effectiveVip = justActivatedVip ?? activeVip;
  const isActive = isVipMembershipActive(effectiveVip);
  const cardTitle = getLocalizedCardName(plan, language);
  const benefitsList = getLocalizedCardBenefits(plan, language);
  const formattedPrice = formatIqd(plan.priceIqd, language);
  const hasSavedProfile = Boolean(
    profile?.fullName && profile?.phoneNormalized && profile?.addressText
  );

  const handleRedeemSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const normalized = normalizeVipCode(codeInput);
    if (!normalized || normalized.length < 4) {
      setErrorMsg(copy.errors.empty);
      return;
    }

    setRedeeming(true);
    try {
      const res = await redeemMembershipCodeTransaction({
        rawCode: normalized,
        uid,
        fullName: profile?.fullName || copy.guestHolder,
        phoneDisplay: profile?.phoneDisplay || '',
      });
      if (!res.ok || !res.vipMembership) {
        const errKey: RedeemCodeErrorCode = res.errorCode ?? 'unknown';
        setErrorMsg(copy.errors[errKey] ?? copy.errors.unknown);
        return;
      }
      setJustActivatedVip(res.vipMembership);
      setCodeInput('');
      onVipActivated(res.vipMembership);
    } finally {
      setRedeeming(false);
    }
  };

  const handleQuickCod = async () => {
    if (!onQuickOrderPhysicalCardCod) {
      onOrderPhysicalCardToCart();
      return;
    }
    setOrderingCod(true);
    setErrorMsg(null);
    try {
      await onQuickOrderPhysicalCardCod();
      setCodOrderPlaced(true);
    } catch {
      onOrderPhysicalCardToCart();
    } finally {
      setOrderingCod(false);
    }
  };

  return (
    <div
      dir={dir}
      data-testid="membership-page"
      className="mx-auto w-full max-w-2xl px-4 pb-28 pt-4 sm:px-6"
    >
      {/* Top Back Bar */}
      <div className="mb-4 flex items-center justify-between gap-3">
        <button
          type="button"
          data-testid="membership-back-btn"
          onClick={onBack}
          className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full border border-emerald-200 bg-white px-4 text-xs font-extrabold text-emerald-900 shadow-2xs transition hover:bg-emerald-50 active:scale-95"
        >
          <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
          <span>{copy.back}</span>
        </button>

        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-extrabold ${
            isActive
              ? 'bg-amber-100 text-amber-900 ring-1 ring-amber-300'
              : 'bg-emerald-100 text-emerald-900'
          }`}
        >
          <Crown className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
          <span>{isActive ? copy.activeStatus : copy.inactiveStatus}</span>
        </span>
      </div>

      {/* Heading */}
      <div className="mb-4">
        <h1 className="font-display text-2xl font-black tracking-tight text-slate-900">
          {copy.pageTitle}
        </h1>
        <p className="mt-1 text-xs leading-relaxed text-slate-600 sm:text-sm">
          {copy.pageSubtitle}
        </p>
      </div>

      {/* GLOSSY EMERALD & GOLD PHYSICAL VIP CARD VISUAL */}
      <div
        data-testid="vip-physical-card-visual"
        className="relative overflow-hidden rounded-3xl border border-amber-300/60 bg-gradient-to-br from-emerald-800 via-emerald-700 to-teal-900 p-5 text-white shadow-xl"
      >
        {/* Subtle golden radial sheen */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -end-12 -top-12 h-44 w-44 rounded-full bg-amber-300/20 blur-2xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-16 -start-10 h-44 w-44 rounded-full bg-emerald-400/20 blur-2xl"
        />

        <div className="relative z-10 flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <img
              src="/logo-text.png"
              alt="Suppermart"
              className="h-8 w-auto rounded-lg bg-white/95 px-2 py-1 object-contain shadow-xs"
            />
          </div>
          <div className="flex items-center gap-1.5 rounded-full border border-amber-300/50 bg-amber-400/20 px-3 py-1 text-[11px] font-black tracking-wide text-amber-200">
            <Crown className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
            <span>VIP CLUB</span>
          </div>
        </div>

        {/* Golden Metallic Chip + Card Name */}
        <div className="relative z-10 mt-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-12 items-center justify-center rounded-xl border border-amber-200/70 bg-gradient-to-br from-amber-200 via-amber-400 to-amber-600 text-amber-950 shadow-inner">
              <Cpu className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="font-display text-lg font-black leading-tight text-white">
                {cardTitle}
              </p>
              <p className="mt-0.5 text-xs font-bold text-amber-200 tabular-nums">
                {formattedPrice} · {plan.validityDays}{' '}
                {language === 'ku' ? 'ڕۆژ' : language === 'ar' ? 'يوم' : 'Days'}
              </p>
            </div>
          </div>
        </div>

        {/* Bottom Card Details */}
        <div className="relative z-10 mt-6 flex flex-wrap items-end justify-between gap-3 border-t border-white/15 pt-4">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-200/80">
              {copy.cardHolder}
            </p>
            <p className="text-sm font-extrabold text-white">
              {profile?.fullName?.trim() || copy.guestHolder}
            </p>
          </div>

          {isActive && effectiveVip ? (
            <div className="text-end">
              <p
                dir="ltr"
                data-testid="vip-active-code-display"
                className="font-mono text-sm font-black tracking-wider text-amber-300"
              >
                {effectiveVip.code}
              </p>
              <p className="text-[11px] font-semibold text-emerald-100 tabular-nums">
                {copy.validUntil}:{' '}
                <span dir="ltr">
                  {new Date(effectiveVip.expiresAt).toISOString().slice(0, 10)}
                </span>
              </p>
            </div>
          ) : (
            <div className="text-end">
              <p dir="ltr" className="font-mono text-xs font-bold text-amber-200/90">
                SM-VIP-••••
              </p>
              <p className="text-[10px] font-semibold text-emerald-100/85">
                {language === 'ku'
                  ? `داشکاندنی ${plan.discountPercent}% · ${plan.cashbackMultiplier}× کاش بانک`
                  : language === 'ar'
                    ? `خصم ${plan.discountPercent}% · ${plan.cashbackMultiplier}× كاش بنك`
                    : `${plan.discountPercent}% OFF · ${plan.cashbackMultiplier}x Cash Bank`}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* CELEBRATORY ACTIVATION SUCCESS BANNER */}
      {justActivatedVip && (
        <div
          role="status"
          data-testid="vip-activation-success"
          className="mt-4 flex items-start gap-3 rounded-2xl border border-amber-300 bg-gradient-to-r from-emerald-50 via-amber-50 to-emerald-50 p-4 shadow-sm"
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
            <Sparkles className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="font-display text-sm font-black text-emerald-950">
              {copy.successTitle}
            </h2>
            <p className="mt-0.5 text-xs leading-relaxed text-emerald-900">
              {copy.successBody}
            </p>
          </div>
        </div>
      )}

      {/* QUICK METRIC PERKS STRIP */}
      <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <div className="rounded-2xl border border-emerald-100 bg-white p-3 text-center shadow-2xs">
          <Truck className="mx-auto h-5 w-5 text-emerald-700" aria-hidden="true" />
          <p dir="ltr" className="mt-1.5 text-xs font-black text-slate-900">
            {plan.freeDelivery
              ? language === 'en'
                ? '0 IQD'
                : '0 د.ع'
              : 'VIP'}
          </p>
          <p className="text-[10px] font-semibold text-slate-500">
            {copy.freeDeliveryTag}
          </p>
        </div>
        <div className="rounded-2xl border border-amber-200 bg-white p-3 text-center shadow-2xs">
          <Percent className="mx-auto h-5 w-5 text-amber-600" aria-hidden="true" />
          <p dir="ltr" className="mt-1.5 text-xs font-black tabular-nums text-slate-900">
            {plan.discountPercent}% OFF
          </p>
          <p className="text-[10px] font-semibold text-slate-500">
            {copy.extraDiscountTag}
          </p>
        </div>
        <div className="rounded-2xl border border-emerald-100 bg-white p-3 text-center shadow-2xs">
          <Gift className="mx-auto h-5 w-5 text-emerald-700" aria-hidden="true" />
          <p dir="ltr" className="mt-1.5 text-xs font-black tabular-nums text-slate-900">
            {plan.cashbackMultiplier}x
          </p>
          <p className="text-[10px] font-semibold text-slate-500">
            {copy.cashBankTag}
          </p>
        </div>
        <div className="rounded-2xl border border-amber-200 bg-white p-3 text-center shadow-2xs">
          <Zap className="mx-auto h-5 w-5 text-amber-600" aria-hidden="true" />
          <p className="mt-1.5 text-xs font-black text-slate-900">VIP</p>
          <p className="text-[10px] font-semibold text-slate-500">
            {copy.expressTag}
          </p>
        </div>
      </div>

      {/* ACTION 2: ACTIVATE PRINTED MEMBERSHIP CODE BOX */}
      <section
        data-testid="vip-activate-code-box"
        className="mt-5 rounded-3xl border border-emerald-200 bg-white p-5 shadow-sm"
      >
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
            <KeyRound className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="font-display text-base font-extrabold text-slate-900">
              {copy.activateTitle}
            </h2>
            <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
              {copy.activateSubtitle}
            </p>
          </div>
        </div>

        <form onSubmit={handleRedeemSubmit} className="mt-4 space-y-3">
          <input
            type="text"
            dir="ltr"
            data-testid="vip-code-input"
            value={codeInput}
            onChange={(e) => {
              setErrorMsg(null);
              setCodeInput(e.target.value.toUpperCase());
            }}
            placeholder={copy.codePlaceholder}
            className="min-h-[48px] w-full rounded-2xl border-2 border-emerald-200 bg-slate-50 px-4 text-center font-mono text-base font-black tracking-widest text-slate-900 uppercase placeholder:font-sans placeholder:text-xs placeholder:font-medium placeholder:tracking-normal placeholder:text-slate-400 focus:border-emerald-600 focus:bg-white focus:outline-none"
          />

          {errorMsg && (
            <div
              role="alert"
              data-testid="vip-code-error"
              className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-bold text-red-700"
            >
              {errorMsg}
            </div>
          )}

          <button
            type="submit"
            data-testid="vip-activate-submit-btn"
            disabled={redeeming}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#15803D] via-[#059669] to-[#047857] px-5 text-sm font-black text-white shadow-md shadow-emerald-700/25 transition hover:brightness-105 active:scale-[0.98] disabled:opacity-60"
          >
            {redeeming ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <ShieldCheck className="h-4 w-4 text-amber-300" aria-hidden="true" />
            )}
            <span>{redeeming ? copy.activating : copy.activateBtn}</span>
          </button>
        </form>
      </section>

      {/* ACTION 1: ORDER PHYSICAL MEMBERSHIP CARD */}
      <section
        data-testid="vip-order-card-box"
        className="mt-5 rounded-3xl border border-amber-200 bg-gradient-to-br from-amber-50/70 via-white to-emerald-50/60 p-5 shadow-sm"
      >
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-800">
            <Package className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="font-display text-base font-extrabold text-slate-900">
              {copy.orderSectionTitle}
            </h2>
            <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
              {copy.orderSectionDesc}
            </p>
          </div>
        </div>

        {codOrderPlaced && (
          <div
            role="status"
            data-testid="vip-cod-order-success"
            className="mt-3 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-bold text-emerald-800"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{copy.quickCodDone}</span>
          </div>
        )}

        <div className="mt-4 flex flex-col gap-2.5 sm:flex-row">
          <button
            type="button"
            data-testid="vip-order-card-cart-btn"
            onClick={onOrderPhysicalCardToCart}
            className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-2xl bg-amber-500 px-5 text-sm font-black text-slate-950 shadow-md shadow-amber-500/25 transition hover:bg-amber-400 active:scale-[0.98]"
          >
            <ShoppingBag className="h-4 w-4" aria-hidden="true" />
            <span>
              {copy.orderCardCta} • {formattedPrice}
            </span>
          </button>

          {hasSavedProfile && onQuickOrderPhysicalCardCod && !codOrderPlaced && (
            <button
              type="button"
              data-testid="vip-quick-cod-btn"
              disabled={orderingCod}
              onClick={() => void handleQuickCod()}
              className="flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border-2 border-emerald-600 bg-white px-4 text-xs font-extrabold text-emerald-800 transition hover:bg-emerald-50 active:scale-[0.98] disabled:opacity-60"
            >
              {orderingCod ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Zap className="h-4 w-4 text-amber-500" aria-hidden="true" />
              )}
              <span>{copy.quickCodCta}</span>
            </button>
          )}
        </div>
      </section>

      {/* DYNAMIC BENEFITS SHOWCASE (EDITABLE FROM /admin) */}
      <section className="mt-5 rounded-3xl border border-slate-200 bg-white p-5 shadow-2xs">
        <h2 className="font-display text-sm font-extrabold text-slate-900">
          {copy.benefitsTitle}
        </h2>
        <ul className="mt-3 space-y-2.5">
          {benefitsList.map((item, idx) => (
            <li key={idx} className="flex items-start gap-2.5 text-xs text-slate-700">
              <CheckCircle2
                className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"
                aria-hidden="true"
              />
              <span className="font-semibold leading-snug">{item}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
