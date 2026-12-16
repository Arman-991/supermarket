import {
  Suspense,
  lazy,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import {
  RecaptchaVerifier,
  signInWithPhoneNumber,
  type ConfirmationResult,
} from 'firebase/auth';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Gift,
  Loader2,
  MapPin,
  MoreVertical,
  Phone,
  PlayCircle,
  Share,
  ShieldCheck,
  Smartphone,
  User,
  X,
} from 'lucide-react';
import { APP_CONFIG } from '../config/appConfig';
import { BrandWordmarkLogo } from './BrandWordmarkLogo';
import { auth } from '../lib/firebase';
import {
  fetchAppOnboardingSettings,
  recordPendingReferral,
  validateReferralCodeInFirestore,
} from '../services/firestoreService';
import type {
  AppOnboardingSettings,
  GpsCoordinates,
  Language,
  ProfileFormInput,
  UserProfile,
} from '../types/grocery';
import {
  ERBIL_DEFAULT_COORDS,
  formatIraqiPhoneForOtp,
  resolveInstallVideoSource,
} from '../utils/onboardingLogic';
import { normalizeDigits } from '../utils/supermarketLogic';

const SuppermartMapPicker = lazy(() =>
  import('./SuppermartMapPicker').then((m) => ({ default: m.SuppermartMapPicker }))
);

export const ONBOARDING_DONE_STORAGE_KEY = 'suppermart_onboarding_done';
export const LEGACY_ONBOARDING_DONE_STORAGE_KEY = 'snap_onboarding_done';

export interface OnboardingWizardProps {
  language: Language;
  onChangeLanguage: (lang: Language) => void;
  uid: string | null;
  profile: UserProfile | null;
  initialStep?: 'install' | 'profile';
  replayMode?: boolean;
  initialReferralCode?: string | null;
  brandingInstallVideoUrl?: string;
  logoTextUrl?: string;
  logoIconUrl?: string;
  onSaveProfile: (input: ProfileFormInput) => Promise<void>;
  onComplete: () => void;
}

const LANGUAGES: { code: Language; label: string }[] = [
  { code: 'ku', label: 'کوردی' },
  { code: 'ar', label: 'العربية' },
  { code: 'en', label: 'EN' },
];

const WIZARD_COPY = {
  ku: {
    step1Badge: 'هەنگاوی ١ لە ٢',
    step2Badge: 'هەنگاوی ٢ لە ٢',
    installTitle: 'چۆنێتی دامەزراندنی ئەپەکە',
    installSubtitle: `ئەپی ${APP_CONFIG.brandName} لەسەر شاشەی مۆبایلەکەت دابنێ بۆ داواکاری خێراتر و ئاگادارکردنەوەی داواکارییەکان.`,
    videoPlaceholderTitle: 'ڤیدیۆی فێرکاری دامەزراندن بەم زووانە دێت',
    videoPlaceholderSub: 'لەم هەنگاوە ئاسانانەی خوارەوە بەکاربهێنە بۆ دانانی لەسەر شاشەی سەرەکی',
    iosTitle: 'ئایفۆن (Safari)',
    iosStep1: 'پەنجە بنێ بە دوگمەی هاوبەشکردن (Share ↑)',
    iosStep2: 'هەڵبژێرە "Add to Home Screen"',
    androidTitle: 'ئەندرۆید (Chrome)',
    androidStep1: 'پەنجە بنێ بە لیستەی سەرەوە (Menu ⋮)',
    androidStep2: 'هەڵبژێرە "Install App" یان "Add to Home screen"',
    nextCreateProfile: 'دواتر: دروستکردنی هەژمار',
    skip: 'بازدان',
    doneBack: 'تەواو، گەڕانەوە',
    profileTitle: 'هەژمارەکەت دروست بکە',
    profileSubtitle: 'جارێک زانیارییەکانت بنووسە بۆ ئەوەی لە هەموو داواکارییەک بە یەک کرتە بگەینە لات.',
    fullNameLabel: 'ناوی تەواو',
    fullNamePlaceholder: 'نموونە: کارزان عەلی',
    phoneLabel: 'ژمارەی مۆبایل (عێراق +964)',
    phonePlaceholder: '0750 123 4567',
    sameWhatsapp: 'هەمان ژمارەیە بۆ واتساپ',
    whatsappLabel: 'ژمارەی واتساپ',
    whatsappPlaceholder: '0770 123 4567',
    mapLabel: 'شوێنی گەیاندن لەسەر نەخشە',
    neighborhoodLabel: 'ناونیشانی گەڕەک / نیشانەی نزیک',
    optionalTag: 'ئارەزوومەندانە',
    neighborhoodPlaceholder: 'نموونە: ئیمپایەر وۆرڵد، نزیک مارکێتی سەرەکی',
    referralLabel: 'کۆدی بانگهێشتی هاوڕێ',
    referralPlaceholder: 'نموونە: SM-AB12',
    referralHint: 'هەردووکتان ١,٥٠٠ دینار لە بانکی کاش وەردەگرن دوای یەکەم داواکاری گەیشتوو',
    referralCheck: 'پشکنین',
    referralValid: 'کۆدەکە دروستە! ١,٥٠٠ دینار بەسترایەوە ✓',
    referralNotFound: 'ئەم کۆدە نەدۆزرایەوە — دەتوانیت بە بەتاڵی بیهێڵیتەوە',
    referralSelf: 'ناتوانیت کۆدی خۆت بەکاربهێنیت',
    otpSendBtn: 'ناردنی کۆدی SMS',
    otpCodePlaceholder: 'کۆدی ٦ ژمارەیی SMS بنووسە',
    otpVerifyBtn: 'پشتڕاستکردنەوە',
    otpVerified: 'ژمارەی مۆبایل بە SMS پشتڕاستکرایەوە ✓',
    otpRequiredErr: 'تکایە سەرەتا کۆدی SMS پشتڕاست بکەرەوە',
    otpFailedErr: 'ناردنی SMS سەرکەوتوو نەبوو. تکایە دووبارە هەوڵبدە یان پەیوەندی بە پشتگیری بکە.',
    saveEnterBtn: 'هەڵگرتن و چوونە ناو ئەپ',
    saving: 'تۆمارکردن...',
    backBtn: 'گەڕانەوە',
    errName: 'تکایە ناوی تەواوت بنووسە (لانیکەم ٢ پیت)',
    errPhone: 'تکایە ژمارەیەکی مۆبایلی عێراقی دروست بنووسە (0750 / 0770 / 0780)',
    errSave: 'کێشەیەک ڕوویدا لە کاتی تۆمارکردن، تکایە دووبارە هەوڵبدە.',
  },
  ar: {
    step1Badge: 'الخطوة ١ من ٢',
    step2Badge: 'الخطوة ٢ من ٢',
    installTitle: 'كيفية تثبيت التطبيق',
    installSubtitle: `أضف ${APP_CONFIG.brandName} إلى شاشتك الرئيسية لطلب أسرع وإشعارات فورية لتوصيل طلباتك.`,
    videoPlaceholderTitle: 'فيديو شرح التثبيت قريباً',
    videoPlaceholderSub: 'اتبع الخطوتين البسيطتين أدناه لتثبيت التطبيق في ثوانٍ',
    iosTitle: 'آيفون (Safari)',
    iosStep1: 'اضغط على زر المشاركة (Share ↑)',
    iosStep2: 'اختر "إضافة إلى الشاشة الرئيسية"',
    androidTitle: 'أندرويد (Chrome)',
    androidStep1: 'اضغط على القائمة (Menu ⋮)',
    androidStep2: 'اختر "تثبيت التطبيق" أو "إضافة للشاشة الرئيسية"',
    nextCreateProfile: 'التالي: إنشاء الملف الشخصي',
    skip: 'تخطي',
    doneBack: 'تم، العودة',
    profileTitle: 'إنشاء ملفك الشخصي',
    profileSubtitle: 'أدخل بياناتك مرة واحدة لتوصيل سريع ودقيق في كل طلب.',
    fullNameLabel: 'الاسم الكامل',
    fullNamePlaceholder: 'مثال: أحمد كريم',
    phoneLabel: 'رقم الهاتف (العراق +964)',
    phonePlaceholder: '0750 123 4567',
    sameWhatsapp: 'نفس الرقم للواتساب',
    whatsappLabel: 'رقم الواتساب',
    whatsappPlaceholder: '0770 123 4567',
    mapLabel: 'موقع التوصيل على الخريطة',
    neighborhoodLabel: 'وصف الحي / أقرب نقطة دالة',
    optionalTag: 'اختياري',
    neighborhoodPlaceholder: 'مثال: إمباير وورلد، قرب المدخل الرئيسي',
    referralLabel: 'كود دعوة صديق',
    referralPlaceholder: 'مثال: SM-AB12',
    referralHint: 'يحصل كلاكما على ١,٥٠٠ د.ع في رصيد الكاش باك بعد توصيل أول طلب',
    referralCheck: 'تحقق',
    referralValid: 'الكود صحيح! تم ربط مكافأة ١,٥٠٠ د.ع ✓',
    referralNotFound: 'الكود غير موجود — يمكنك تركه فارغاً',
    referralSelf: 'لا يمكنك استخدام كودك الخاص',
    otpSendBtn: 'إرسال رمز SMS',
    otpCodePlaceholder: 'أدخل رمز التحقق المكون من 6 أرقام',
    otpVerifyBtn: 'تأكيد الرمز',
    otpVerified: 'تم توثيق رقم الهاتف عبر SMS ✓',
    otpRequiredErr: 'يرجى توثيق رقم الهاتف عبر رمز SMS أولاً',
    otpFailedErr: 'تعذر إرسال رمز SMS. حاول مرة أخرى.',
    saveEnterBtn: 'حفظ والدخول للتطبيق',
    saving: 'جاري الحفظ...',
    backBtn: 'رجوع',
    errName: 'يرجى إدخال الاسم الكامل (حرفين على الأقل)',
    errPhone: 'يرجى إدخال رقم عراقي صحيح يبدأ بـ 07',
    errSave: 'حدث خطأ أثناء الحفظ، يرجى المحاولة مرة أخرى.',
  },
  en: {
    step1Badge: 'Step 1 of 2',
    step2Badge: 'Step 2 of 2',
    installTitle: 'How to Install the App',
    installSubtitle: `Add ${APP_CONFIG.brandName} to your home screen for 1-tap grocery ordering and live delivery alerts.`,
    videoPlaceholderTitle: 'Install Guide Video Coming Soon',
    videoPlaceholderSub: 'Follow the 2 quick steps below to install on your phone in seconds',
    iosTitle: 'iPhone Safari',
    iosStep1: 'Tap Share ↑ at the bottom bar',
    iosStep2: 'Tap "Add to Home Screen"',
    androidTitle: 'Android Chrome',
    androidStep1: 'Tap Menu ⋮ in the top corner',
    androidStep2: 'Tap "Install App"',
    nextCreateProfile: 'Next: Create Profile',
    skip: 'Skip',
    doneBack: 'Done',
    profileTitle: 'Create Your Profile',
    profileSubtitle: 'Set your phone and doorstep pin once for effortless 45-minute delivery.',
    fullNameLabel: 'Full Name',
    fullNamePlaceholder: 'e.g. Karzan Ali',
    phoneLabel: 'Iraqi Phone Number (+964)',
    phonePlaceholder: '0750 123 4567',
    sameWhatsapp: 'Same number for WhatsApp',
    whatsappLabel: 'WhatsApp Number',
    whatsappPlaceholder: '0770 123 4567',
    mapLabel: 'Pin Your Delivery Location',
    neighborhoodLabel: 'Neighborhood / Landmark Note',
    optionalTag: 'Optional',
    neighborhoodPlaceholder: 'e.g. Empire World, near Gate 2',
    referralLabel: 'Friend Referral Code',
    referralPlaceholder: 'e.g. SM-AB12',
    referralHint: 'Both you and your friend earn 1,500 IQD Cash Bank after your first delivered order',
    referralCheck: 'Check',
    referralValid: 'Referral linked! 1,500 IQD Cash Bank bonus unlocked ✓',
    referralNotFound: 'Code not found — you can leave this blank',
    referralSelf: 'You cannot use your own referral code',
    otpSendBtn: 'Send SMS Verification Code',
    otpCodePlaceholder: 'Enter 6-digit SMS code',
    otpVerifyBtn: 'Verify OTP',
    otpVerified: 'Phone verified via SMS ✓',
    otpRequiredErr: 'Please verify your phone number via SMS first',
    otpFailedErr: 'Could not send SMS code right now. Please try again.',
    saveEnterBtn: 'Save & Enter App',
    saving: 'Saving...',
    backBtn: 'Back',
    errName: 'Please enter your full name (at least 2 characters)',
    errPhone: 'Please enter a valid Iraqi mobile number (0750 / 0770 / 0780)',
    errSave: 'Could not save profile right now. Please try again.',
  },
} as const;

export function OnboardingWizard({
  language,
  onChangeLanguage,
  uid,
  profile,
  initialStep = 'install',
  replayMode = false,
  initialReferralCode = null,
  brandingInstallVideoUrl,
  logoTextUrl,
  logoIconUrl,
  onSaveProfile,
  onComplete,
}: OnboardingWizardProps) {
  const [step, setStep] = useState<'install' | 'profile'>(initialStep);
  const [appSettings, setAppSettings] = useState<AppOnboardingSettings>({
    installVideoUrl: APP_CONFIG.installVideoUrl,
    requireSmsOtp: APP_CONFIG.requireSmsOtp,
  });

  // Form fields (Screen B)
  const [fullName, setFullName] = useState(profile?.fullName || profile?.name || '');
  const [phoneInput, setPhoneInput] = useState(profile?.phoneDisplay || profile?.phone || '');
  const [sameWhatsapp, setSameWhatsapp] = useState(() => {
    if (!profile?.whatsappNumber || !profile?.phoneDisplay) return true;
    return profile.whatsappNumber.trim() === profile.phoneDisplay.trim();
  });
  const [whatsappInput, setWhatsappInput] = useState(profile?.whatsappNumber || '');
  const [coords, setCoords] = useState<GpsCoordinates>(
    () => profile?.location ?? profile?.gps ?? { ...ERBIL_DEFAULT_COORDS }
  );
  const [neighborhoodNote, setNeighborhoodNote] = useState(
    profile?.neighborhoodNote || ''
  );
  const [referralInput, setReferralInput] = useState(
    initialReferralCode || profile?.referredBy || ''
  );
  const [referralState, setReferralState] = useState<
    'idle' | 'checking' | 'valid' | 'not_found' | 'self'
  >('idle');
  const [validatedReferrerUid, setValidatedReferrerUid] = useState<string | undefined>(
    undefined
  );

  // Optional SMS OTP state (active only when settings/app.requireSmsOtp === true)
  const [otpSending, setOtpSending] = useState(false);
  const [otpConfirm, setOtpConfirm] = useState<ConfirmationResult | null>(null);
  const [otpCode, setOtpCode] = useState('');
  const [otpVerifying, setOtpVerifying] = useState(false);
  const [otpVerified, setOtpVerified] = useState(false);
  const [otpError, setOtpError] = useState<string | null>(null);
  const recaptchaRef = useRef<RecaptchaVerifier | null>(null);

  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const isRtl = language === 'ku' || language === 'ar';
  const copy = WIZARD_COPY[language] ?? WIZARD_COPY.ku;
  const ForwardArrow = isRtl ? ArrowLeft : ArrowRight;
  const BackArrow = isRtl ? ArrowRight : ArrowLeft;

  useEffect(() => {
    let active = true;
    void fetchAppOnboardingSettings().then((cfg) => {
      if (active) setAppSettings(cfg);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    return () => {
      try {
        recaptchaRef.current?.clear();
      } catch {
        // ignore cleanup error
      }
      recaptchaRef.current = null;
    };
  }, []);

  const videoSource = useMemo(
    () =>
      resolveInstallVideoSource(
        brandingInstallVideoUrl?.trim() || appSettings.installVideoUrl
      ),
    [appSettings.installVideoUrl, brandingInstallVideoUrl]
  );

  const handleSkipOrClose = () => {
    try {
      window.localStorage.setItem(ONBOARDING_DONE_STORAGE_KEY, 'true');
    } catch {
      // ignore storage errors
    }
    onComplete();
  };

  const handleCheckReferral = async (overrideValue?: string) => {
    const raw = (overrideValue ?? referralInput).trim();
    if (!raw) {
      setReferralState('idle');
      setValidatedReferrerUid(undefined);
      return null;
    }
    setReferralState('checking');
    const res = await validateReferralCodeInFirestore(raw, uid);
    if (res.valid) {
      setReferralInput(res.code);
      setValidatedReferrerUid(res.referrerUid);
      setReferralState('valid');
      return res;
    }
    setValidatedReferrerUid(undefined);
    setReferralState(res.reason === 'self' ? 'self' : 'not_found');
    return null;
  };

  const handleSendOtp = async () => {
    setOtpError(null);
    const formatted = formatIraqiPhoneForOtp(phoneInput);
    if (!formatted.valid) {
      setFormError(copy.errPhone);
      return;
    }
    setOtpSending(true);
    try {
      if (!recaptchaRef.current) {
        recaptchaRef.current = new RecaptchaVerifier(
          auth,
          'onboarding-recaptcha-container',
          { size: 'invisible' }
        );
      }
      const confirmation = await signInWithPhoneNumber(
        auth,
        formatted.e164,
        recaptchaRef.current
      );
      setOtpConfirm(confirmation);
    } catch {
      setOtpError(copy.otpFailedErr);
      try {
        recaptchaRef.current?.clear();
      } catch {
        // ignore
      }
      recaptchaRef.current = null;
    } finally {
      setOtpSending(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (!otpConfirm || otpCode.trim().length < 4) return;
    setOtpError(null);
    setOtpVerifying(true);
    try {
      await otpConfirm.confirm(otpCode.trim());
      setOtpVerified(true);
    } catch {
      setOtpError(copy.otpFailedErr);
    } finally {
      setOtpVerifying(false);
    }
  };

  const handleSubmitProfile = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const trimmedName = fullName.trim();
    if (trimmedName.length < 2) {
      setFormError(copy.errName);
      return;
    }

    const formattedPhone = formatIraqiPhoneForOtp(phoneInput);
    if (!formattedPhone.valid) {
      setFormError(copy.errPhone);
      return;
    }

    if (appSettings.requireSmsOtp && !otpVerified) {
      setFormError(copy.otpRequiredErr);
      return;
    }

    const resolvedWhatsapp = sameWhatsapp
      ? formattedPhone.phoneDisplay
      : whatsappInput.trim() || formattedPhone.phoneDisplay;

    setSaving(true);
    try {
      let cleanRefCode: string | null = null;
      let resolvedRefUid = validatedReferrerUid;
      if (referralInput.trim().length >= 4) {
        if (referralState === 'valid') {
          cleanRefCode = referralInput.trim().toUpperCase();
        } else {
          const checked = await handleCheckReferral(referralInput);
          if (checked?.valid) {
            cleanRefCode = checked.code;
            resolvedRefUid = checked.referrerUid;
          }
        }
      }

      const trimmedNote = neighborhoodNote.trim();
      await onSaveProfile({
        fullName: trimmedName,
        phoneInput: formattedPhone.phoneDisplay,
        whatsappNumber: resolvedWhatsapp,
        addressText: trimmedNote || 'Erbil',
        neighborhoodNote: trimmedNote,
        buildingNotes: '',
        gps: coords,
        language,
        referredBy: cleanRefCode,
      });

      const activeUid = auth.currentUser?.uid || uid;
      if (cleanRefCode && activeUid) {
        void recordPendingReferral(activeUid, cleanRefCode, resolvedRefUid);
      }

      try {
        window.localStorage.setItem(ONBOARDING_DONE_STORAGE_KEY, 'true');
      } catch {
        // ignore
      }
      onComplete();
    } catch {
      setFormError(copy.errSave);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={step === 'install' ? copy.installTitle : copy.profileTitle}
      data-testid="onboarding-wizard"
      dir={isRtl ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-[90] flex flex-col overflow-y-auto bg-[#F6F8F6] text-[#141A15]"
    >
      {/* Top Bar */}
      <header className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-slate-200/80 bg-white/95 px-4 py-3 backdrop-blur-md">
        <div className="flex items-center gap-2.5">
          <div className="flex flex-col items-start gap-0.5">
            <BrandWordmarkLogo
              src={logoTextUrl}
              fallbackClassName="text-[#0B3B24]"
            />
            {!replayMode && (
              <p className="text-[11px] font-semibold text-emerald-700">
                {step === 'install' ? copy.step1Badge : copy.step2Badge}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div
            role="group"
            aria-label="Language"
            className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5"
          >
            {LANGUAGES.map((item) => (
              <button
                key={item.code}
                type="button"
                onClick={() => onChangeLanguage(item.code)}
                className={`min-h-[32px] rounded-lg px-2.5 text-[11px] font-bold transition-colors ${
                  language === item.code
                    ? 'bg-emerald-700 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {replayMode ? (
            <button
              type="button"
              data-testid="onboarding-close-btn"
              onClick={onComplete}
              aria-label={copy.doneBack}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              data-testid="onboarding-skip-btn"
              onClick={handleSkipOrClose}
              className="min-h-[36px] rounded-xl px-3 text-xs font-bold text-slate-500 hover:bg-slate-100 hover:text-slate-800"
            >
              {copy.skip}
            </button>
          )}
        </div>
      </header>

      {/* Main Content Container */}
      <main className="mx-auto flex w-full max-w-lg flex-1 flex-col px-4 py-5 pb-10">
        {step === 'install' ? (
          <div data-testid="onboarding-screen-a" className="space-y-5">
            <div className="space-y-1.5">
              <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#0F172A]">
                {copy.installTitle}
              </h1>
              <p className="text-sm leading-relaxed text-slate-600">
                {copy.installSubtitle}
              </p>
            </div>

            {/* 16:9 Mobile Video Player Card */}
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-[#073F28] shadow-md">
              <div className="relative aspect-video w-full">
                {videoSource.kind === 'youtube' ? (
                  <iframe
                    src={videoSource.src}
                    title={copy.installTitle}
                    className="h-full w-full"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                ) : videoSource.kind === 'video' ? (
                  <video
                    src={videoSource.src}
                    poster={APP_CONFIG.splashPosterUrl}
                    controls
                    playsInline
                    preload="metadata"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div
                    data-testid="onboarding-video-placeholder"
                    className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#064E3B] via-[#0B5D38] to-[#042F2E] px-6 text-center text-white"
                  >
                    <div className="relative mb-3 flex items-center justify-center">
                      <img
                        src={logoIconUrl?.trim() || APP_CONFIG.logoUrl}
                        alt={APP_CONFIG.brandName}
                        className="h-16 w-16 rounded-2xl object-cover shadow-lg ring-2 ring-white/25"
                      />
                      <span className="absolute -bottom-2 -end-2 flex h-8 w-8 items-center justify-center rounded-full bg-emerald-400 text-[#064E3B] shadow-md">
                        <PlayCircle className="h-5 w-5" aria-hidden="true" />
                      </span>
                    </div>
                    <p className="font-display text-base font-extrabold tracking-tight">
                      {copy.videoPlaceholderTitle}
                    </p>
                    <p className="mt-1 max-w-xs text-xs leading-relaxed text-emerald-100/90">
                      {copy.videoPlaceholderSub}
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* 2-Step Visual Guide: iPhone Safari & Android Chrome */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white">
                    <Share className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <h2 className="font-display text-sm font-extrabold text-slate-900">
                    {copy.iosTitle}
                  </h2>
                </div>
                <ol className="mt-3 space-y-2 text-xs text-slate-700">
                  <li className="flex items-start gap-2">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-[11px] font-extrabold text-emerald-800">
                      1
                    </span>
                    <span className="leading-snug">{copy.iosStep1}</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-[11px] font-extrabold text-emerald-800">
                      2
                    </span>
                    <span className="leading-snug font-semibold text-slate-900">
                      {copy.iosStep2}
                    </span>
                  </li>
                </ol>
              </section>

              <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-700 text-white">
                    <MoreVertical className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <h2 className="font-display text-sm font-extrabold text-slate-900">
                    {copy.androidTitle}
                  </h2>
                </div>
                <ol className="mt-3 space-y-2 text-xs text-slate-700">
                  <li className="flex items-start gap-2">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-[11px] font-extrabold text-emerald-800">
                      1
                    </span>
                    <span className="leading-snug">{copy.androidStep1}</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-[11px] font-extrabold text-emerald-800">
                      2
                    </span>
                    <span className="leading-snug font-semibold text-slate-900">
                      {copy.androidStep2}
                    </span>
                  </li>
                </ol>
              </section>
            </div>

            {/* Primary CTA */}
            <div className="space-y-2.5 pt-2">
              {replayMode ? (
                <button
                  type="button"
                  data-testid="onboarding-replay-done-btn"
                  onClick={onComplete}
                  className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-emerald-700 px-5 text-sm font-extrabold text-white shadow-md shadow-emerald-900/15 transition-transform hover:bg-emerald-800 active:scale-[0.98]"
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{copy.doneBack}</span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    data-testid="onboarding-next-btn"
                    onClick={() => setStep('profile')}
                    className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-emerald-700 px-5 text-sm font-extrabold text-white shadow-md shadow-emerald-900/15 transition-transform hover:bg-emerald-800 active:scale-[0.98]"
                  >
                    <span>{copy.nextCreateProfile}</span>
                    <ForwardArrow className="h-4 w-4 shrink-0" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={handleSkipOrClose}
                    className="min-h-[42px] w-full rounded-xl text-xs font-bold text-slate-500 hover:bg-slate-200/60 hover:text-slate-800"
                  >
                    {copy.skip}
                  </button>
                </>
              )}
            </div>
          </div>
        ) : (
          <form
            data-testid="onboarding-screen-b"
            onSubmit={handleSubmitProfile}
            noValidate
            className="space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#0F172A]">
                  {copy.profileTitle}
                </h1>
                <p className="text-xs leading-relaxed text-slate-600">
                  {copy.profileSubtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setStep('install')}
                className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                <BackArrow className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{copy.backBtn}</span>
              </button>
            </div>

            {/* Identity & Phone Card */}
            <div className="space-y-3.5 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
              <div>
                <label
                  htmlFor="ob-fullname"
                  className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-slate-800"
                >
                  <User className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                  <span>{copy.fullNameLabel} *</span>
                </label>
                <input
                  id="ob-fullname"
                  data-testid="onboarding-fullname-input"
                  type="text"
                  autoComplete="name"
                  value={fullName}
                  onChange={(e) => {
                    setFullName(e.target.value);
                    setFormError(null);
                  }}
                  placeholder={copy.fullNamePlaceholder}
                  className="min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="ob-phone"
                  className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-slate-800"
                >
                  <Phone className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                  <span>{copy.phoneLabel} *</span>
                </label>
                <div dir="ltr" className="relative">
                  <span
                    className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 rounded-md bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-600"
                  >
                    +964
                  </span>
                  <input
                    id="ob-phone"
                    data-testid="onboarding-phone-input"
                    type="tel"
                    inputMode="tel"
                    dir="ltr"
                    autoComplete="tel"
                    value={phoneInput}
                    onChange={(e) => {
                      setPhoneInput(normalizeDigits(e.target.value));
                      setOtpVerified(false);
                      setFormError(null);
                    }}
                    placeholder={copy.phonePlaceholder}
                    className="min-h-[48px] w-full rounded-xl border border-slate-300 bg-white ps-16 pe-3.5 text-start text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                  />
                </div>
              </div>

              {/* Optional SMS OTP Gate (controlled by settings/app.requireSmsOtp) */}
              {appSettings.requireSmsOtp && (
                <div className="space-y-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
                  <div id="onboarding-recaptcha-container" />
                  {otpVerified ? (
                    <p className="flex items-center gap-1.5 text-xs font-bold text-emerald-800">
                      <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{copy.otpVerified}</span>
                    </p>
                  ) : !otpConfirm ? (
                    <button
                      type="button"
                      disabled={otpSending}
                      onClick={() => void handleSendOtp()}
                      className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-3 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-60"
                    >
                      {otpSending ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>{copy.otpSendBtn}</span>
                    </button>
                  ) : (
                    <div className="flex gap-2">
                      <input
                        type="text"
                        inputMode="numeric"
                        dir="ltr"
                        maxLength={6}
                        value={otpCode}
                        onChange={(e) => setOtpCode(normalizeDigits(e.target.value))}
                        placeholder={copy.otpCodePlaceholder}
                        className="min-h-[42px] flex-1 rounded-xl border border-emerald-300 bg-white px-3 text-center font-mono text-sm font-bold tracking-widest"
                      />
                      <button
                        type="button"
                        disabled={otpVerifying || otpCode.trim().length < 4}
                        onClick={() => void handleVerifyOtp()}
                        className="min-h-[42px] rounded-xl bg-emerald-700 px-4 text-xs font-bold text-white disabled:opacity-50"
                      >
                        {otpVerifying ? '...' : copy.otpVerifyBtn}
                      </button>
                    </div>
                  )}
                  {otpError && (
                    <p className="text-xs font-semibold text-red-700">{otpError}</p>
                  )}
                </div>
              )}

              {/* Same number for WhatsApp toggle */}
              <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-semibold text-slate-800">
                <input
                  type="checkbox"
                  data-testid="onboarding-same-whatsapp"
                  checked={sameWhatsapp}
                  onChange={(e) => setSameWhatsapp(e.target.checked)}
                  className="h-4 w-4 rounded accent-emerald-600"
                />
                <span>{copy.sameWhatsapp}</span>
              </label>

              {!sameWhatsapp && (
                <div>
                  <label
                    htmlFor="ob-whatsapp"
                    className="mb-1.5 block text-xs font-bold text-slate-800"
                  >
                    {copy.whatsappLabel}
                  </label>
                  <input
                    id="ob-whatsapp"
                    data-testid="onboarding-whatsapp-input"
                    type="tel"
                    inputMode="tel"
                    dir="ltr"
                    value={whatsappInput}
                    onChange={(e) => setWhatsappInput(normalizeDigits(e.target.value))}
                    placeholder={copy.whatsappPlaceholder}
                    className="min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-start text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                  />
                </div>
              )}
            </div>

            {/* Interactive Logo-Pin Map Card */}
            <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                <MapPin className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                <span>{copy.mapLabel}</span>
              </div>
              <Suspense
                fallback={
                  <div className="flex h-64 items-center justify-center rounded-2xl border border-slate-200 bg-slate-100">
                    <Loader2 className="h-5 w-5 animate-spin text-emerald-600" aria-hidden="true" />
                  </div>
                }
              >
                <SuppermartMapPicker
                  language={language}
                  value={coords}
                  onChange={setCoords}
                  autoLocateOnMount={!profile?.gps && !profile?.location}
                  logoIconUrl={logoIconUrl}
                />
              </Suspense>
            </div>

            {/* Optional Neighborhood & Referral Card */}
            <div className="space-y-3.5 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label
                    htmlFor="ob-neighborhood"
                    className="text-xs font-bold text-slate-800"
                  >
                    {copy.neighborhoodLabel}
                  </label>
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-500">
                    {copy.optionalTag}
                  </span>
                </div>
                <input
                  id="ob-neighborhood"
                  data-testid="onboarding-neighborhood-input"
                  type="text"
                  value={neighborhoodNote}
                  onChange={(e) => setNeighborhoodNote(e.target.value)}
                  placeholder={copy.neighborhoodPlaceholder}
                  className="min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                />
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label
                    htmlFor="ob-referral"
                    className="flex items-center gap-1.5 text-xs font-bold text-slate-800"
                  >
                    <Gift className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                    <span>{copy.referralLabel}</span>
                  </label>
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-500">
                    {copy.optionalTag}
                  </span>
                </div>
                <div className="flex gap-2">
                  <input
                    id="ob-referral"
                    data-testid="onboarding-referral-input"
                    type="text"
                    dir="ltr"
                    value={referralInput}
                    onChange={(e) => {
                      setReferralInput(e.target.value.toUpperCase());
                      setReferralState('idle');
                    }}
                    placeholder={copy.referralPlaceholder}
                    className="min-h-[46px] flex-1 rounded-xl border border-slate-300 bg-white px-3.5 text-start font-mono text-sm uppercase text-slate-900 focus:border-emerald-600 focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={referralState === 'checking' || referralInput.trim().length < 4}
                    onClick={() => void handleCheckReferral()}
                    className="min-h-[46px] shrink-0 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100 disabled:opacity-40"
                  >
                    {referralState === 'checking' ? '...' : copy.referralCheck}
                  </button>
                </div>
                <p className="mt-1 text-[11px] text-slate-500">{copy.referralHint}</p>
                {referralState === 'valid' && (
                  <p className="mt-1.5 flex items-center gap-1 text-xs font-bold text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{copy.referralValid}</span>
                  </p>
                )}
                {referralState === 'not_found' && (
                  <p className="mt-1.5 text-xs font-medium text-amber-700">
                    {copy.referralNotFound}
                  </p>
                )}
                {referralState === 'self' && (
                  <p className="mt-1.5 text-xs font-medium text-red-700">
                    {copy.referralSelf}
                  </p>
                )}
              </div>
            </div>

            {formError && (
              <p
                role="alert"
                data-testid="onboarding-form-error"
                className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-bold text-red-700"
              >
                {formError}
              </p>
            )}

            <button
              type="submit"
              data-testid="onboarding-submit-btn"
              disabled={saving}
              className="inline-flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-emerald-700 px-5 text-sm font-extrabold text-white shadow-md shadow-emerald-900/15 transition-transform hover:bg-emerald-800 active:scale-[0.98] disabled:opacity-60"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              <span>{saving ? copy.saving : copy.saveEnterBtn}</span>
            </button>
          </form>
        )}
      </main>
    </div>
  );
}
