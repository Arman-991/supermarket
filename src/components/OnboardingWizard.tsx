import { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Compass,
  Download,
  MapPin,
  Phone,
  PlusSquare,
  Share,
  ShieldCheck,
  Truck,
  User,
  X,
} from 'lucide-react';
import { StoreHubSvg } from './icons/BrandIcons';
import { APP_CONFIG } from '../config/appConfig';
import { DEPARTMENT_DEFAULT_IMAGES } from '../data/departmentAssets';
import { usePwaInstall } from '../hooks/usePWAInstall';
import type {
  DepartmentConfigItem,
  DepartmentId,
  GpsCoordinates,
  Language,
  ProfileFormInput,
  UserProfile,
} from '../types/grocery';
import {
  DEFAULT_DEPARTMENTS_META,
  getDepartmentFallbackSvgDataUri,
  getDepartmentLabel,
} from '../utils/departmentsLogic';
import { ONBOARDING_SKIPPED_SESSION_KEY } from '../utils/hubBubbleLayout';
import { ERBIL_DEFAULT_COORDS } from '../utils/onboardingLogic';
import { normalizeIraqiPhone } from '../utils/supermarketLogic';
import { BrandWordmarkLogo } from './BrandWordmarkLogo';
import { SuppermartMapPicker } from './SuppermartMapPicker';

export type OnboardingStep = 'install' | 'profile';

export interface OnboardingWizardProps {
  language: Language;
  onChangeLanguage: (lang: Language) => void;
  uid: string | null;
  profile: UserProfile | null;
  initialStep?: OnboardingStep;
  replayMode?: boolean;
  initialReferralCode?: string | null;
  brandingInstallVideoUrl?: string;
  logoTextUrl?: string;
  logoIconUrl?: string;
  onSaveProfile: (input: ProfileFormInput) => Promise<void>;
  onComplete: () => void;
}

const LANGUAGE_OPTIONS: Array<{ code: Language; label: string }> = [
  { code: 'ku', label: 'کوردی' },
  { code: 'ar', label: 'عربي' },
  { code: 'en', label: 'EN' },
];

const DEPT_BLURBS: Record<DepartmentId, Record<Language, string>> = {
  grocery: {
    ku: 'خواردەمەنی، ئاو و غاز و پێداویستی ڕۆژانە بە نرخی هەرزان',
    ar: 'بقالة، مياه، غاز ومستلزمات يومية بأسعار منافسة',
    en: 'Daily groceries, Water & Gas at wholesale savings',
  },
  'food-restaurants': {
    ku: 'خواردنی گەرم و چێشتخانەکانی هەولێر',
    ar: 'وجبات ساخنة من أفضل مطاعم أربيل',
    en: 'Hot meals delivered from top Erbil restaurants',
  },
  pharmacy: {
    ku: 'دەرمان، ڤیتامین و چاودێری تەندروستی خێرا',
    ar: 'أدوية وفيتامينات وعناية صحية سريعة',
    en: 'Medicines, vitamins & fast wellness care',
  },
  'flowers-gifts': {
    ku: 'گوڵی تازە و دیاری تایبەت بۆ هەموو بۆنەیەک',
    ar: 'باقات زهور طازجة وهدايا لجميع المناسبات',
    en: 'Fresh bouquets & curated gifts for every moment',
  },
  home: {
    ku: 'کەلوپەلی ماڵەوە و چێشتخانە بە کوالێتی بەرز',
    ar: 'أدوات منزلية ومطبخية بجودة عالية',
    en: 'Home essentials, kitchenware & smart living',
  },
  cosmetics: {
    ku: 'جوانکاری و عەتر و چاودێری پێست لە براندەکان',
    ar: 'مستحضرات تجميل وعطور وعناية بالبشرة',
    en: 'Original beauty, fragrances & skincare picks',
  },
  electronics: {
    ku: 'ئەلیکترۆنیات، مۆبایل و ئیکسسواراتی زیرەک',
    ar: 'إلكترونيات وهواتف وإكسسوارات ذكية',
    en: 'Smart gadgets, chargers & home electronics',
  },
  clothes: {
    ku: 'جلوبەرگی هاوچەرخ بۆ هەموو ئەندامانی خێزان',
    ar: 'أزياء عصرية لكل أفراد العائلة',
    en: 'Modern fashion for women, men & kids',
  },
  'sweets-nuts': {
    ku: 'شیرینی تازە، چەرەزات و قاوەی هەولێر',
    ar: 'حلويات طازجة ومكسرات وقهوة مختارة',
    en: 'Artisan sweets, roasted nuts & specialty coffee',
  },
  'mobile-cards': {
    ku: 'کارتی مۆبایل، ئینتەرنێت و کارتی یاری یەکسەر',
    ar: 'بطاقات رصيد وإنترنت وألعاب فوراً',
    en: 'Instant mobile recharge, internet & game cards',
  },
  'pet-shop': {
    ku: 'خواردنی ئاژەڵی ماڵی و پێداویستی ئاژەڵان',
    ar: 'طعام ومستلزمات الحيوانات الأليفة',
    en: 'Pet food, treats & care accessories',
  },
  'baby-toys': {
    ku: 'پێداویستی منداڵان، دایبی و یاری سەرنجڕاکێش',
    ar: 'مستلزمات الأطفال وحفاضات وألعاب ممتعة',
    en: 'Baby care essentials, diapers & fun toys',
  },
};

const COPY: Record<
  Language,
  {
    skipForNow: string;
    skipForThisTime: string;
    step1Tag: string;
    step2Tag: string;
    welcomeTitle: string;
    welcomeSubtitle: string;
    tut1Title: string;
    tut1Sub: string;
    tut2Title: string;
    tut2Sub: string;
    tut3Title: string;
    tut3Sub: string;
    departmentsHeading: string;
    openChip: string;
    soonChip: string;
    installBtn: string;
    installedBadge: string;
    installHelper: string;
    continueToRegister: string;
    iosModalTitle: string;
    iosStep1: string;
    iosStep2: string;
    iosDone: string;
    regTitle: string;
    regSubtitle: string;
    backBtn: string;
    nameLabel: string;
    namePlaceholder: string;
    phoneLabel: string;
    phonePlaceholder: string;
    hasWhatsAppLabel: string;
    mapLabel: string;
    mapHint: string;
    addressLabel: string;
    addressPlaceholder: string;
    registerAndContinue: string;
    savingLabel: string;
    errNameRequired: string;
    errPhoneInvalid: string;
    errMapRequired: string;
    errSaveFailed: string;
    verifiedSuccess: string;
  }
> = {
  ku: {
    skipForNow: 'پاشگەزبوونەوە بۆ ئێستا',
    skipForThisTime: 'تێپەڕاندن بۆ ئەم جارە',
    step1Tag: 'هەنگاوی ١ · ناساندن و ئەپ',
    step2Tag: 'هەنگاوی ٢ · تۆمارکردن',
    welcomeTitle: 'بەخێربێیت بۆ Suppermart',
    welcomeSubtitle: 'هەموو ١٢ بەشەکانی هەولێر بە نرخی کەمتر لە بازاڕ و پارەدانی کاش.',
    tut1Title: '١. بەش هەڵبژێرە',
    tut1Sub: 'سوپەرمارکێت و ١١ بەشی تر',
    tut2Title: '٢. ماڵەکەت دیاریبکە',
    tut2Sub: 'پینی نەخشە لە هەولێر',
    tut3Title: '٣. پارەدانی کاش لە دەرگا',
    tut3Sub: 'پشکنینی کاڵا و نرخی کەمتر لە بازاڕ',
    departmentsHeading: 'بەشەکانی Suppermart لە هەولێر',
    openChip: 'کراوەیە',
    soonChip: 'بەم زووانە',
    installBtn: 'دابەزاندنی ئەپ بۆ مۆبایل',
    installedBadge: 'ئەپەکە لەسەر مۆبایلەکەت دابەزێنراوە',
    installHelper: 'بۆ کردنەوەی خێراتر بە یەک لێدان لەسەر شاشەی سەرەکی مۆبایلەکەت.',
    continueToRegister: 'بەردەوامبە بۆ تۆمارکردن',
    iosModalTitle: 'دابەزاندنی Suppermart لەسەر ئایفۆن و مۆبایل',
    iosStep1: '١. دوگمەی Share (↑) لە خوارەوەی شاشەکەت دابگرە.',
    iosStep2: '٢. "Add to Home Screen" هەڵبژێرە و پاشان Add دابگرە.',
    iosDone: 'باشە، تێگەیشتم',
    regTitle: 'زانیاری گەیاندن تۆماربکە',
    regSubtitle: 'ناو، ژمارەی مۆبایل و شوێنەکەت لەسەر نەخشە پێویستن بۆ گەیاندن بۆ دەرگای ماڵت.',
    backBtn: 'گەڕانەوە',
    nameLabel: 'ناوی تەواو *',
    namePlaceholder: 'بۆ نموونە: ئارمان کوردی',
    phoneLabel: 'ژمارەی مۆبایل (+964) *',
    phonePlaceholder: '0750 123 4567',
    hasWhatsAppLabel: 'ئەم ژمارەیە واتسئەپی هەیە',
    mapLabel: 'شوێنەکەت لەسەر نەخشە دیاریبکە *',
    mapHint: 'ئەگەر GPS کوژاوەیە، پینی Suppermart ڕاکێشە سەر ماڵەکەت لە هەولێر.',
    addressLabel: 'گەڕەک یان نیشانەی نزیک (ئارەزوومەندانە)',
    addressPlaceholder: 'بۆ نموونە: ئیمپایەر وۆرڵد، شوقەی ٤',
    registerAndContinue: 'پاشەکەوتکردن و چوونەژوورەوە',
    savingLabel: 'پاشەکەوت دەکرێت...',
    errNameRequired: 'تکایە ناوی تەواوەکەت بنووسە.',
    errPhoneInvalid: 'تکایە ژمارەیەکی دروستی عێراقی بنووسە (بۆ نموونە 07501234567).',
    errMapRequired: 'تکایە شوێنی ماڵەکەت لەسەر نەخشە دیاریبکە.',
    errSaveFailed: 'هەڵەیەک لە پاشەکەوتکردن ڕوویدا — تکایە دووبارە هەوڵبدەوە.',
    verifiedSuccess: 'پڕۆفایلەکەت پاشەکەوتکرا! دەچیتە ناو بەشەکان...',
  },
  ar: {
    skipForNow: 'تخطي الآن',
    skipForThisTime: 'تخطي لهذه المرة',
    step1Tag: 'الخطوة ١ · التعرف والتطبيق',
    step2Tag: 'الخطوة ٢ · التسجيل',
    welcomeTitle: 'مرحباً بك في Suppermart',
    welcomeSubtitle: 'جميع أقسام أربيل الـ ١٢ بأسعار أقل من السوق والدفع عند الباب.',
    tut1Title: '١. اختر القسم',
    tut1Sub: 'السوبرماركت و١١ قسماً آخر',
    tut2Title: '٢. حدد موقع بيتك',
    tut2Sub: 'دبوس الخريطة في أربيل',
    tut3Title: '٣. الدفع نقداً عند الباب',
    tut3Sub: 'افحص طلبك بأسعار أقل من السوق',
    departmentsHeading: 'أقسام Suppermart في أربيل',
    openChip: 'مفتوح',
    soonChip: 'قريباً',
    installBtn: 'تثبيت Suppermart على هاتفك',
    installedBadge: 'التطبيق مثبت بالفعل على هاتفك',
    installHelper: 'وصول أسرع بلمسة واحدة من الشاشة الرئيسية بدون متصفح.',
    continueToRegister: 'المتابعة للتسجيل',
    iosModalTitle: 'تثبيت Suppermart على هاتفك',
    iosStep1: '١. اضغط على زر المشاركة Share (↑) أسفل المتصفح.',
    iosStep2: '٢. اختر "إضافة إلى الشاشة الرئيسية" ثم اضغط إضافة.',
    iosDone: 'حسناً، فهمت',
    regTitle: 'سجّل بيانات التوصيل',
    regSubtitle: 'الاسم، رقم الهاتف وموقعك على الخريطة مطلوبة للوصول الدقيق إلى باب منزلك.',
    backBtn: 'رجوع',
    nameLabel: 'الاسم الكامل *',
    namePlaceholder: 'مثال: سارة كريم',
    phoneLabel: 'رقم الهاتف (+964) *',
    phonePlaceholder: '0750 123 4567',
    hasWhatsAppLabel: 'هذا الرقم لديه واتساب',
    mapLabel: 'حدد موقعك على الخريطة *',
    mapHint: 'إذا كان الـ GPS متوقفاً، حرّك دبوس Suppermart إلى موقع منزلك في أربيل.',
    addressLabel: 'الحي أو أقرب نقطة دالة (اختياري)',
    addressPlaceholder: 'مثال: إمباير وورلد، بناية ٤',
    registerAndContinue: 'حفظ والمتابعة',
    savingLabel: 'جاري الحفظ...',
    errNameRequired: 'يرجى إدخال اسمك الكامل.',
    errPhoneInvalid: 'يرجى إدخال رقم عراقي صحيح (مثال: 07501234567).',
    errMapRequired: 'يرجى تحديد موقعك على الخريطة.',
    errSaveFailed: 'حدث خطأ أثناء الحفظ — يرجى المحاولة مرة أخرى.',
    verifiedSuccess: 'تم حفظ ملفك الشخصي! جاري الدخول إلى الأقسام...',
  },
  en: {
    skipForNow: 'Skip for now',
    skipForThisTime: 'Skip for this time',
    step1Tag: 'Step 1 · Discover & Install',
    step2Tag: 'Step 2 · Quick Register',
    welcomeTitle: 'Welcome to Suppermart',
    welcomeSubtitle: 'All 12 Erbil departments in one basket at lower prices than the bazaar.',
    tut1Title: '1. Pick Department',
    tut1Sub: 'Grocery & 11 more hubs',
    tut2Title: '2. Pin Your House',
    tut2Sub: 'Easy Erbil map pin',
    tut3Title: '3. Cash at Your Door',
    tut3Sub: 'Check your items before paying',
    departmentsHeading: 'Explore Suppermart Departments',
    openChip: 'Open',
    soonChip: 'Soon',
    installBtn: 'Install Suppermart on Your Phone',
    installedBadge: 'Suppermart is installed on your phone',
    installHelper: 'Open Suppermart in one tap right from your home screen.',
    continueToRegister: 'Continue to Register',
    iosModalTitle: 'Install Suppermart on Your Phone',
    iosStep1: '1. Tap the Share (↑) button in your browser toolbar.',
    iosStep2: '2. Tap "Add to Home Screen", then tap Add.',
    iosDone: 'Got it',
    regTitle: 'Complete Quick Registration',
    regSubtitle: 'Name, Iraqi phone number, and map pin are required for accurate doorstep delivery.',
    backBtn: 'Back',
    nameLabel: 'Full Name *',
    namePlaceholder: 'e.g. Arman Kurdi',
    phoneLabel: 'Iraqi Phone Number (+964) *',
    phonePlaceholder: '0750 123 4567',
    hasWhatsAppLabel: 'This number has WhatsApp',
    mapLabel: 'Pin Your Location on Map *',
    mapHint: 'GPS off? Drag the Suppermart logo pin manually onto your home in Erbil.',
    addressLabel: 'Neighborhood / Landmark (Optional)',
    addressPlaceholder: 'e.g. Empire World, Building 4',
    registerAndContinue: 'Save & Continue',
    savingLabel: 'Saving...',
    errNameRequired: 'Please enter your full name.',
    errPhoneInvalid: 'Please enter a valid Iraqi mobile number (e.g. 07501234567).',
    errMapRequired: 'Please pin your delivery location on the map.',
    errSaveFailed: 'Could not save right now — please try again.',
    verifiedSuccess: 'Profile saved! Entering Suppermart...',
  },
};

export function OnboardingWizard({
  language,
  onChangeLanguage,
  uid,
  profile,
  initialStep = 'install',
  replayMode = false,
  initialReferralCode = null,
  logoTextUrl,
  logoIconUrl,
  onSaveProfile,
  onComplete,
}: OnboardingWizardProps) {
  const [step, setStep] = useState<OnboardingStep>(initialStep);
  const [slideDir, setSlideDir] = useState<'next' | 'prev'>('next');
  const [iosGuideOpen, setIosGuideOpen] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  // Step 2 Required Registration Form State
  const [fullName, setFullName] = useState(profile?.fullName ?? '');
  const [phoneInput, setPhoneInput] = useState(profile?.phoneDisplay ?? '');
  const [whatsappEnabled, setWhatsappEnabled] = useState<boolean>(
    profile?.whatsappEnabled ?? profile?.whatsappOptIn ?? true
  );
  const [addressText, setAddressText] = useState(profile?.addressText ?? '');
  const [coords, setCoords] = useState<GpsCoordinates>(() => ({
    lat:
      typeof profile?.gps?.lat === 'number' && Number.isFinite(profile.gps.lat)
        ? profile.gps.lat
        : ERBIL_DEFAULT_COORDS.lat,
    lng:
      typeof profile?.gps?.lng === 'number' && Number.isFinite(profile.gps.lng)
        ? profile.gps.lng
        : ERBIL_DEFAULT_COORDS.lng,
  }));
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savingDone, setSavingDone] = useState(false);

  const pwaInstall = usePwaInstall();
  const isRtl = language === 'ku' || language === 'ar';
  const c = COPY[language] ?? COPY.ku;

  const showcaseDepartments: DepartmentConfigItem[] = useMemo(() => {
    return DEFAULT_DEPARTMENTS_META.map((dept) => ({
      ...dept,
      isActive: dept.defaultActive,
      imageUrl: DEPARTMENT_DEFAULT_IMAGES[dept.id] || '',
    }));
  }, []);

  const handleSessionSkip = () => {
    if (!replayMode) {
      try {
        window.sessionStorage.setItem(ONBOARDING_SKIPPED_SESSION_KEY, 'true');
      } catch {
        // ignore storage errors
      }
    }
    onComplete();
  };

  const handleInstallClick = async () => {
    if (pwaInstall.canInstall) {
      const outcome = await pwaInstall.triggerInstall();
      if (outcome !== 'unavailable') return;
    }
    setIosGuideOpen(true);
  };

  const goToStep2 = () => {
    setSlideDir('next');
    setStep('profile');
  };

  const goToStep1 = () => {
    setSlideDir('prev');
    setStep('install');
    setFormError(null);
  };

  const handleSubmitStep2 = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || savingDone) return;
    setFormError(null);

    const trimmedName = fullName.trim();
    if (trimmedName.length < 2) {
      setFormError(c.errNameRequired);
      return;
    }

    const parsedPhone = normalizeIraqiPhone(phoneInput);
    if (!parsedPhone.valid) {
      setFormError(c.errPhoneInvalid);
      return;
    }

    if (!Number.isFinite(coords.lat) || !Number.isFinite(coords.lng)) {
      setFormError(c.errMapRequired);
      return;
    }

    const e164 = `+${parsedPhone.phoneNormalized}`;
    const existingStatus =
      profile?.verificationStatus === 'verified' || profile?.isVerified
        ? 'verified'
        : 'pending';

    const payload: ProfileFormInput = {
      fullName: trimmedName,
      phoneInput: parsedPhone.phoneDisplay,
      whatsappNumber: e164,
      whatsappEnabled,
      whatsappVerified: existingStatus === 'verified',
      receiveWhatsappReceipts: whatsappEnabled,
      verificationStatus: existingStatus,
      addressText:
        addressText.trim() ||
        `Erbil (${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)})`,
      neighborhoodNote: addressText.trim(),
      buildingNotes: profile?.buildingNotes ?? '',
      gps: coords,
      language,
      referredBy: initialReferralCode || profile?.referredBy || null,
    };

    setSaving(true);
    try {
      await onSaveProfile(payload);
      setSavingDone(true);
      try {
        window.sessionStorage.removeItem(ONBOARDING_SKIPPED_SESSION_KEY);
      } catch {
        // ignore storage errors
      }
      window.setTimeout(() => {
        onComplete();
      }, 320);
    } catch {
      setFormError(c.errSaveFailed);
    } finally {
      setSaving(false);
    }
  };

  const slideClass =
    slideDir === 'next'
      ? 'animate-onboarding-slide-next'
      : 'animate-onboarding-slide-prev';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={c.welcomeTitle}
      data-testid="onboarding-wizard"
      dir={isRtl ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-[90] flex flex-col overflow-hidden bg-[#F4FBF7]"
    >
      {/* TOP BAR: Wordmark, Language Switcher & Always-Available Skip For Now */}
      <header className="safe-area-top relative z-10 shrink-0 border-b border-emerald-200/70 bg-white/95 px-4 py-2.5 backdrop-blur-md">
        <div className="mx-auto flex w-full max-w-xl items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BrandWordmarkLogo
              src={logoTextUrl}
              className="h-7"
              fallbackClassName="text-[#059669]"
            />
          </div>

          <div className="flex items-center gap-2">
            <div
              role="group"
              aria-label="Language"
              className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50/70 p-0.5"
            >
              {LANGUAGE_OPTIONS.map((opt) => {
                const active = language === opt.code;
                return (
                  <button
                    key={opt.code}
                    type="button"
                    data-testid={`onboarding-lang-${opt.code}`}
                    onClick={() => onChangeLanguage(opt.code)}
                    className={`min-h-[26px] rounded-full px-2 text-[11px] font-bold transition-colors ${
                      active
                        ? 'bg-[#059669] text-white shadow-xs'
                        : 'text-emerald-900/75 hover:text-emerald-950'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              data-testid="onboarding-skip-btn"
              onClick={handleSessionSkip}
              className="inline-flex min-h-[32px] items-center gap-1 rounded-full border border-slate-200 bg-white px-3 text-xs font-bold text-slate-600 transition-colors hover:border-emerald-300 hover:text-emerald-800 active:scale-95"
            >
              <span>{c.skipForNow}</span>
            </button>
          </div>
        </div>

        {/* ANIMATED 2-STEP PROGRESS BAR */}
        <div className="mx-auto mt-2.5 w-full max-w-xl">
          <div className="flex items-center justify-between text-[11px] font-extrabold">
            <span
              className={
                step === 'install' ? 'text-[#059669]' : 'text-emerald-700/70'
              }
            >
              {c.step1Tag}
            </span>
            <span
              className={
                step === 'profile' ? 'text-[#059669]' : 'text-slate-400'
              }
            >
              {c.step2Tag}
            </span>
          </div>
          <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-emerald-100">
            <div
              data-testid="onboarding-progress-fill"
              className="h-full rounded-full bg-gradient-to-r from-[#059669] to-emerald-400 transition-all duration-300 ease-out"
              style={{ width: step === 'install' ? '50%' : '100%' }}
            />
          </div>
        </div>
      </header>

      {/* SCROLLABLE BODY */}
      <div className="relative z-10 flex-1 overflow-y-auto px-4 pb-8 pt-4">
        <div className="mx-auto w-full max-w-xl">
          {step === 'install' ? (
            <div
              key="step-install"
              data-testid="onboarding-step-1"
              className={`${slideClass} space-y-5`}
            >
              {/* Welcome Heading */}
              <div className="text-center">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-[11px] font-extrabold text-[#059669]">
                  <StoreHubSvg className="h-3.5 w-3.5" />
                  <span>{APP_CONFIG.brandName} · Erbil</span>
                </span>
                <h1 className="mt-2 font-display text-2xl font-black tracking-tight text-slate-950 sm:text-3xl">
                  {c.welcomeTitle}
                </h1>
                <p className="mt-1 text-xs font-medium text-slate-600 sm:text-sm">
                  {c.welcomeSubtitle}
                </p>
              </div>

              {/* 3-Step Visual Mini-Tutorial */}
              <div
                data-testid="onboarding-mini-tutorial"
                className="grid grid-cols-3 gap-2.5"
              >
                {[
                  {
                    icon: Compass,
                    title: c.tut1Title,
                    sub: c.tut1Sub,
                    bg: 'bg-emerald-50 border-emerald-200/80',
                  },
                  {
                    icon: MapPin,
                    title: c.tut2Title,
                    sub: c.tut2Sub,
                    bg: 'bg-amber-50/80 border-amber-200/80',
                  },
                  {
                    icon: Truck,
                    title: c.tut3Title,
                    sub: c.tut3Sub,
                    bg: 'bg-emerald-50 border-emerald-200/80',
                  },
                ].map((item, idx) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={idx}
                      className={`flex flex-col items-center rounded-2xl border p-3 text-center shadow-2xs ${item.bg}`}
                    >
                      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#059669] text-white shadow-sm">
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <p className="mt-2 font-display text-[11px] font-extrabold leading-tight text-slate-900 sm:text-xs">
                        {item.title}
                      </p>
                      <p className="mt-0.5 text-[10px] leading-snug text-slate-600">
                        {item.sub}
                      </p>
                    </div>
                  );
                })}
              </div>

              {/* Scrollable Visual Department Intro Carousel */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-sm font-extrabold text-slate-900">
                    {c.departmentsHeading}
                  </h2>
                  <span className="text-[11px] font-bold text-[#059669]">
                    12
                  </span>
                </div>

                <div
                  data-testid="onboarding-dept-carousel"
                  className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 no-scrollbar"
                >
                  {showcaseDepartments.map((dept) => {
                    const label = getDepartmentLabel(dept, language);
                    const blurb = DEPT_BLURBS[dept.id]?.[language] ?? '';
                    const imgSrc =
                      !failedImages[dept.id] && dept.imageUrl
                        ? dept.imageUrl
                        : getDepartmentFallbackSvgDataUri(dept.id);

                    return (
                      <div
                        key={dept.id}
                        className="flex w-[158px] shrink-0 snap-start flex-col items-center rounded-3xl border border-emerald-200/75 bg-white p-3.5 text-center shadow-sm"
                      >
                        <div className="relative">
                          <div className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-full border-[2.5px] border-[#059669] bg-emerald-50/40 shadow-sm">
                            <img
                              src={imgSrc}
                              alt={label}
                              loading="lazy"
                              onError={() =>
                                setFailedImages((prev) => ({
                                  ...prev,
                                  [dept.id]: true,
                                }))
                              }
                              className="h-[88%] w-[88%] rounded-full object-contain"
                            />
                          </div>
                          <span
                            className={`absolute -bottom-1 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full px-2 py-0.5 text-[9px] font-extrabold shadow-xs ring-2 ring-white ${
                              dept.isActive
                                ? 'bg-[#059669] text-white'
                                : 'bg-amber-400 text-slate-950'
                            }`}
                          >
                            {dept.isActive ? c.openChip : c.soonChip}
                          </span>
                        </div>
                        <p className="mt-3 font-display text-xs font-extrabold text-slate-900">
                          {label}
                        </p>
                        <p className="mt-1 line-clamp-2 text-[10px] leading-snug text-slate-500">
                          {blurb}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Temporary Prominent "Install Suppermart on Your Phone" Card */}
              <div className="rounded-3xl border border-emerald-300/80 bg-gradient-to-br from-emerald-50 via-white to-emerald-100/50 p-4 shadow-sm">
                {pwaInstall.isInstalled ? (
                  <div className="flex items-center justify-center gap-2 rounded-2xl bg-emerald-100 px-4 py-3 text-xs font-extrabold text-[#059669]">
                    <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{c.installedBadge}</span>
                  </div>
                ) : (
                  <div className="space-y-2.5 text-center">
                    <button
                      type="button"
                      data-testid="onboarding-install-app-btn"
                      onClick={() => void handleInstallClick()}
                      className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-[#059669] px-5 font-display text-sm font-extrabold text-white shadow-lg shadow-emerald-700/25 transition-transform hover:bg-emerald-700 active:scale-[0.98]"
                    >
                      <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{c.installBtn}</span>
                    </button>
                    <p className="text-[11px] font-medium text-slate-600">
                      {c.installHelper}
                    </p>
                  </div>
                )}
              </div>

              {/* Continue to Step 2 CTA */}
              <div className="space-y-2 pt-1">
                <button
                  type="button"
                  data-testid="onboarding-continue-btn"
                  onClick={goToStep2}
                  className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full bg-slate-950 px-6 font-display text-sm font-extrabold text-white shadow-lg transition-transform hover:bg-slate-800 active:scale-[0.98]"
                >
                  <span>{c.continueToRegister}</span>
                  <ArrowRight
                    className="h-4 w-4 shrink-0 rtl:rotate-180"
                    aria-hidden="true"
                  />
                </button>
              </div>
            </div>
          ) : (
            <form
              key="step-profile"
              data-testid="onboarding-step-2"
              onSubmit={handleSubmitStep2}
              className={`${slideClass} space-y-4`}
            >
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  data-testid="onboarding-back-btn"
                  onClick={goToStep1}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-50 active:scale-95"
                >
                  <ArrowLeft
                    className="h-3.5 w-3.5 rtl:rotate-180"
                    aria-hidden="true"
                  />
                  <span>{c.backBtn}</span>
                </button>
              </div>

              <div>
                <h1 className="font-display text-xl font-black text-slate-950 sm:text-2xl">
                  {c.regTitle}
                </h1>
                <p className="mt-1 text-xs font-medium text-slate-600 sm:text-sm">
                  {c.regSubtitle}
                </p>
              </div>

              {/* Full Name (Required) */}
              <div className="space-y-1.5">
                <label
                  htmlFor="onboarding-full-name"
                  className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800"
                >
                  <User className="h-3.5 w-3.5 text-[#059669]" aria-hidden="true" />
                  <span>{c.nameLabel}</span>
                </label>
                <input
                  id="onboarding-full-name"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => {
                    setFullName(e.target.value);
                    setFormError(null);
                  }}
                  placeholder={c.namePlaceholder}
                  data-testid="onboarding-name-input"
                  className="h-12 w-full rounded-2xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-900 shadow-2xs placeholder:text-slate-400 focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-emerald-500/25"
                />
              </div>

              {/* Iraqi Phone / WhatsApp (Required) */}
              <div className="space-y-1.5">
                <label
                  htmlFor="onboarding-phone"
                  className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800"
                >
                  <Phone className="h-3.5 w-3.5 text-[#059669]" aria-hidden="true" />
                  <span>{c.phoneLabel}</span>
                </label>
                <input
                  id="onboarding-phone"
                  type="tel"
                  dir="ltr"
                  required
                  value={phoneInput}
                  onChange={(e) => {
                    setPhoneInput(e.target.value);
                    setFormError(null);
                  }}
                  placeholder={c.phonePlaceholder}
                  data-testid="onboarding-phone-input"
                  className="h-12 w-full rounded-2xl border border-slate-200 bg-white px-4 text-start font-mono text-sm font-bold text-slate-900 shadow-2xs placeholder:text-slate-400 focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-emerald-500/25"
                />
                <label className="mt-1.5 flex cursor-pointer items-center gap-2.5 rounded-xl border border-emerald-200/80 bg-emerald-50/60 px-3.5 py-2.5 text-xs font-bold text-emerald-900">
                  <input
                    type="checkbox"
                    data-testid="onboarding-whatsapp-checkbox"
                    checked={whatsappEnabled}
                    onChange={(e) => setWhatsappEnabled(e.target.checked)}
                    className="h-4 w-4 rounded accent-[#059669]"
                  />
                  <span>{c.hasWhatsAppLabel}</span>
                </label>
              </div>

              {/* Required Zero-API-Key Leaflet Map Pin */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800">
                    <MapPin className="h-3.5 w-3.5 text-[#059669]" aria-hidden="true" />
                    <span>{c.mapLabel}</span>
                  </span>
                </div>
                <p className="text-[11px] font-medium text-slate-500">
                  {c.mapHint}
                </p>
                <div
                  data-testid="onboarding-map-picker-wrap"
                  className="overflow-hidden rounded-2xl border border-emerald-200 bg-white shadow-sm"
                >
                  <SuppermartMapPicker
                    language={language}
                    value={coords}
                    autoLocateOnMount
                    logoIconUrl={logoIconUrl}
                    onChange={(nextCoords) => {
                      setCoords(nextCoords);
                      setFormError(null);
                    }}
                  />
                </div>
              </div>

              {/* Optional Neighborhood / Landmark Note */}
              <div className="space-y-1.5">
                <label
                  htmlFor="onboarding-address"
                  className="block text-xs font-bold text-slate-700"
                >
                  {c.addressLabel}
                </label>
                <input
                  id="onboarding-address"
                  type="text"
                  value={addressText}
                  onChange={(e) => setAddressText(e.target.value)}
                  placeholder={c.addressPlaceholder}
                  data-testid="onboarding-address-input"
                  className="h-11 w-full rounded-2xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>

              {formError && (
                <div
                  role="alert"
                  data-testid="onboarding-form-error"
                  className="flex items-center gap-2 rounded-2xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-bold text-red-700"
                >
                  <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{formError}</span>
                </div>
              )}

              {savingDone && (
                <div
                  role="status"
                  className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-bold text-emerald-800"
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[#059669]" aria-hidden="true" />
                  <span>{c.verifiedSuccess}</span>
                </div>
              )}

              {/* Primary Instant Save & Continue CTA */}
              <button
                type="submit"
                data-testid="onboarding-register-submit-btn"
                disabled={saving || savingDone}
                className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full bg-[#059669] px-6 font-display text-sm font-extrabold text-white shadow-lg shadow-emerald-700/30 transition-transform hover:bg-emerald-700 active:scale-[0.98] disabled:opacity-60"
              >
                <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{saving ? c.savingLabel : c.registerAndContinue}</span>
              </button>

              {/* Subtle Session-Only Skip Link */}
              <div className="flex justify-center pt-1">
                <button
                  type="button"
                  data-testid="onboarding-step2-skip-btn"
                  onClick={handleSessionSkip}
                  className="min-h-[36px] rounded-full px-4 text-xs font-bold text-slate-500 underline-offset-4 hover:text-slate-800 hover:underline"
                >
                  {c.skipForThisTime}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      {/* 2-STEP iOS "SHARE -> ADD TO HOME SCREEN" VISUAL MODAL */}
      {iosGuideOpen && (
        <div
          role="dialog"
          aria-modal="true"
          data-testid="onboarding-ios-install-modal"
          className="fixed inset-0 z-[95] flex items-end justify-center bg-slate-950/60 p-4 backdrop-blur-xs sm:items-center"
          onClick={() => setIosGuideOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-3xl border border-emerald-200 bg-white p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-base font-extrabold text-slate-900">
                {c.iosModalTitle}
              </h3>
              <button
                type="button"
                onClick={() => setIosGuideOpen(false)}
                aria-label={c.iosDone}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-500"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="mt-4 space-y-3">
              <div className="flex items-center gap-3 rounded-2xl border border-emerald-100 bg-emerald-50/75 p-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#059669] text-white">
                  <Share className="h-5 w-5" aria-hidden="true" />
                </span>
                <p className="text-xs font-bold leading-snug text-slate-800">
                  {c.iosStep1}
                </p>
              </div>
              <div className="flex items-center gap-3 rounded-2xl border border-emerald-100 bg-emerald-50/75 p-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#059669] text-white">
                  <PlusSquare className="h-5 w-5" aria-hidden="true" />
                </span>
                <p className="text-xs font-bold leading-snug text-slate-800">
                  {c.iosStep2}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIosGuideOpen(false)}
              className="mt-4 flex min-h-[44px] w-full items-center justify-center rounded-full bg-[#059669] text-xs font-extrabold text-white shadow-md"
            >
              {c.iosDone}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
