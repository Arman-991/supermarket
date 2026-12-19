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
  AlertCircle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  Crown,
  ExternalLink,
  Gift,
  Globe,
  Loader2,
  LogOut,
  MessageCircle,
  Phone,
  PlayCircle,
  ShieldCheck,
  Tag,
} from 'lucide-react';
import { bindCustomerPromoterCode } from '../services/promoService';
import { normalizeCustomerCardMembership } from '../utils/pricingEngine';
import { InstallAppPrompt } from '../components/InstallAppPrompt';
import { FlexBalanceCard } from '../components/FlexBalanceCard';
import { LifetimeSavingsCard } from '../components/LifetimeSavingsCard';
import {
  ReferralShareButton,
  type ReferralStatsSummary,
} from '../components/ReferralShareButton';
import { SavingsWalletCard } from '../components/SavingsWalletCard';
import { SnapAndEarnCard } from '../components/SnapAndEarnCard';
import { SupperMartClubCard } from '../components/SupperMartClubCard';
import { StreakCard } from '../components/StreakCard';
import { APP_CONFIG } from '../config/appConfig';
import type { TranslationDictionary } from '../i18n/translations';
import type {
  CityConfig,
  ClubSettingsConfig,
  ContactLinkItem,
  FlexSettingsConfig,
  GpsCoordinates,
  Language,
  OrderRecord,
  ProfileFormInput,
  ProfileValidationErrors,
  RewardRulesConfig,
  StoryClaimRecord,
  StreakRecord,
  UserProfile,
  VipMembershipProfile,
  ZoneConfig,
} from '../types/grocery';
import { isVipMembershipActive } from '../utils/storeConfigEngine';
import {
  DEFAULT_CITIES,
  DEFAULT_REWARD_RULES,
  DEFAULT_ZONES,
  computeMonthlySavingsIqd,
  generateUserReferralCode,
} from '../utils/rewardEngine';
import {
  createSecretTapTracker,
  navigateAppRoute,
} from '../utils/secretAdminUnlock';
import {
  normalizeDigits,
  normalizeIraqiPhone,
  validateProfileForm,
} from '../utils/supermarketLogic';

const SuppermartMapPicker = lazy(() =>
  import('../components/SuppermartMapPicker').then((m) => ({
    default: m.SuppermartMapPicker,
  }))
);

interface ProfilePageProps {
  t: TranslationDictionary;
  language: Language;
  onChangeLanguage: (lang: Language) => void;
  profile: UserProfile | null;
  uid: string | null;
  isVerifiedAdmin?: boolean;
  anonymousDisabled: boolean;
  contactLinks: ContactLinkItem[];
  lifetimeSavings: number;
  deliveredOrderCount: number;
  orders?: OrderRecord[];
  rewardRules?: RewardRulesConfig;
  flexConfig?: FlexSettingsConfig;
  clubConfig?: ClubSettingsConfig;
  pendingUpgradeTier?: 'gold' | 'platinum' | null;
  onAttachUpgradeToCart?: (tier: 'gold' | 'platinum') => void;
  onClearPendingUpgrade?: () => void;
  streak?: StreakRecord | null;
  cities?: CityConfig[];
  zones?: ZoneConfig[];
  onSaveProfile: (input: ProfileFormInput) => Promise<void>;
  onSaveRetentionPrefs?: (prefs: {
    salaryDay?: number | null;
    cityId?: string;
    zoneId?: string;
    whatsappOptIn?: boolean;
  }) => Promise<void>;
  onUseWalletNextOrder?: () => void;
  onPayFlexNextOrder?: () => void;
  onOpenInstallGuide?: () => void;
  onLogoutReset: () => Promise<void>;
  onOpenAdminPanel?: () => void;
  referralStats?: ReferralStatsSummary | null;
  storyClaims?: StoryClaimRecord[];
  storeWhatsappPhone?: string;
  onStoryClaimSubmitted?: (claim: StoryClaimRecord) => void;
  activeVip?: VipMembershipProfile | null;
  onOpenMembership?: () => void;
}

const LANGUAGES: Language[] = ['ku', 'ar', 'en'];

const PROFILE_PRO_COPY = {
  ku: {
    prefsTitle: 'شار، گەڕەک و ڕۆژی مووچە',
    cityLabel: 'شار',
    zoneLabel: 'گەڕەک / ناوچە',
    salaryLabel: 'ڕۆژی وەرگرتنی مووچە (بۆ پاکێجی تایبەتی هەفتەی مووچە)',
    salaryNone: 'دیاری نەکراوە',
    salaryDayPrefix: 'ڕۆژی',
    whatsappOptInLabel: 'پسوڵەی داواکاری و دۆخی گەیاندن لە واتساپ وەربگرە',
    savePrefsBtn: 'هەڵگرتنی ڕێکخستنەکان',
    prefsSaved: 'ڕێکخستنەکان هەڵگیران!',
    howToInstallBtn: 'چۆنێتی دامەزراندنی ئەپ',
    hasWhatsAppLabel: 'ئەم ژمارەیە واتسئەپی هەیە',
    verifiedBadge: 'پشتڕاستکراوە ✓',
    pendingVerifyBadge: 'چاوەڕێی پشتڕاستکردنەوەی تەلەفۆن',
    savedToast: 'پڕۆفایلەکەت پاشەکەوتکرا!',
  },
  ar: {
    prefsTitle: 'المدينة، المنطقة ويوم الراتب',
    cityLabel: 'المدينة',
    zoneLabel: 'الحي / المنطقة',
    salaryLabel: 'يوم استلام الراتب (لعروض صندوق المؤونة الشهري)',
    salaryNone: 'غير محدد',
    salaryDayPrefix: 'يوم',
    whatsappOptInLabel: 'إرسال إيصالات الطلبات وتحديثات التوصيل عبر واتساب',
    savePrefsBtn: 'حفظ الإعدادات',
    prefsSaved: 'تم حفظ الإعدادات!',
    howToInstallBtn: 'كيفية تثبيت التطبيق',
    hasWhatsAppLabel: 'هذا الرقم لديه واتساب',
    verifiedBadge: 'تم التوثيق ✓',
    pendingVerifyBadge: 'بانتظار مكالمة التأكيد',
    savedToast: 'تم حفظ الملف الشخصي!',
  },
  en: {
    prefsTitle: 'City, Zone & Salary-Week Preferences',
    cityLabel: 'City',
    zoneLabel: 'Delivery Zone',
    salaryLabel: 'Monthly Salary Day (unlocks Salary-Week Pantry Box offers)',
    salaryNone: 'Not set',
    salaryDayPrefix: 'Day',
    whatsappOptInLabel: 'Receive transactional WhatsApp order receipts & updates',
    savePrefsBtn: 'Save Preferences',
    prefsSaved: 'Preferences saved!',
    howToInstallBtn: 'How to Install App',
    hasWhatsAppLabel: 'This number has WhatsApp',
    verifiedBadge: 'Verified ✓',
    pendingVerifyBadge: 'Pending team call verification',
    savedToast: 'Profile saved!',
  },
} as const;

function getContactLabel(link: ContactLinkItem, lang: Language): string {
  if (lang === 'ku') return link.labelKu || link.labelEn;
  if (lang === 'ar') return link.labelAr || link.labelEn;
  return link.labelEn || link.labelKu;
}

export function ProfilePage({
  t,
  language,
  onChangeLanguage,
  profile,
  uid,
  isVerifiedAdmin = false,
  anonymousDisabled,
  contactLinks,
  lifetimeSavings,
  deliveredOrderCount,
  orders = [],
  rewardRules = DEFAULT_REWARD_RULES,
  flexConfig,
  clubConfig,
  pendingUpgradeTier = null,
  onAttachUpgradeToCart,
  onClearPendingUpgrade,
  streak = null,
  cities = DEFAULT_CITIES,
  zones = DEFAULT_ZONES,
  onSaveProfile,
  onSaveRetentionPrefs,
  onUseWalletNextOrder,
  onPayFlexNextOrder,
  onOpenInstallGuide,
  onLogoutReset,
  onOpenAdminPanel,
  referralStats = null,
  storyClaims = [],
  storeWhatsappPhone = APP_CONFIG.supportWhatsappPhone,
  onStoryClaimSubmitted,
  activeVip = null,
  onOpenMembership,
}: ProfilePageProps) {
  const versionTapTrackerRef = useRef(createSecretTapTracker(5, 3000));
  const [fullName, setFullName] = useState(profile?.fullName ?? '');
  const [phoneInput, setPhoneInput] = useState(profile?.phoneDisplay ?? '');
  const [whatsappEnabled, setWhatsappEnabled] = useState<boolean>(
    profile?.whatsappEnabled ?? profile?.whatsappOptIn ?? true
  );
  const [addressText, setAddressText] = useState(profile?.addressText ?? '');
  const [buildingNotes, setBuildingNotes] = useState(
    profile?.buildingNotes ?? ''
  );
  const [gps, setGps] = useState<GpsCoordinates | null>(profile?.gps ?? null);
  const [errors, setErrors] = useState<ProfileValidationErrors>({});
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const [cityId, setCityId] = useState(profile?.cityId || APP_CONFIG.defaultCityId);
  const [zoneId, setZoneId] = useState(profile?.zoneId || APP_CONFIG.defaultZoneId);
  const [salaryDay, setSalaryDay] = useState<number | ''>(profile?.salaryDay ?? '');
  const [whatsappOptIn, setWhatsappOptIn] = useState<boolean>(
    profile?.whatsappOptIn ?? true
  );
  const [prefsSaving, setPrefsSaving] = useState(false);
  const [prefsSaved, setPrefsSaved] = useState(false);
  const [promoBoxOpen, setPromoBoxOpen] = useState(false);
  const [promoterCodeInput, setPromoterCodeInput] = useState('');
  const [promoterBinding, setPromoterBinding] = useState(false);
  const [boundPromoterCode, setBoundPromoterCode] = useState<string | null>(
    profile?.referredByPromoCode ?? null
  );
  const [promoterFeedback, setPromoterFeedback] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  const activeTierMembership = useMemo(
    () => normalizeCustomerCardMembership(activeVip ?? profile?.membership ?? profile?.vipMembership),
    [activeVip, profile?.membership, profile?.vipMembership]
  );
  const isTierActive = Boolean(
    activeTierMembership &&
      activeTierMembership.active &&
      activeTierMembership.expiresAt > Date.now()
  );

  useEffect(() => {
    if (profile?.referredByPromoCode) {
      setBoundPromoterCode(profile.referredByPromoCode);
    }
  }, [profile?.referredByPromoCode]);

  const handleBindPromoterCode = async () => {
    setPromoterFeedback(null);
    setPromoterBinding(true);
    try {
      const res = await bindCustomerPromoterCode({
        uid,
        customerPhone: profile?.phoneNormalized || phoneInput,
        rawCode: promoterCodeInput,
        existingBoundCode: boundPromoterCode,
      });
      if (res.ok) {
        setBoundPromoterCode(res.promoter.code);
        setPromoterCodeInput('');
        setPromoterFeedback({
          ok: true,
          text:
            language === 'ku'
              ? `کۆدی ${res.promoter.code} بە سەرکەوتوویی پەیوەست کرا (${res.promoter.fullName})`
              : language === 'ar'
                ? `تم ربط الكود ${res.promoter.code} بنجاح (${res.promoter.fullName})`
                : `Code ${res.promoter.code} linked (${res.promoter.fullName})`,
        });
      } else {
        const msg =
          res.reason === 'self_referral'
            ? language === 'ku'
              ? 'ناتوانیت کۆدی خۆت بەکاربهێنیت.'
              : language === 'ar'
                ? 'لا يمكنك استخدام كود الدعوة الخاص بك.'
                : 'You cannot use your own promoter code.'
            : res.reason === 'already_bound'
              ? language === 'ku'
                ? 'پێشتر کۆدی بانگهێشتت پەیوەست کردووە.'
                : language === 'ar'
                  ? 'لقد قمت بربط كود دعوة مسبقاً.'
                  : 'An invite code is already linked to your account.'
              : language === 'ku'
                ? 'ئەم کۆدە نەدۆزرایەوە یان ناچالاکە.'
                : language === 'ar'
                  ? 'هذا الكود غير موجود أو غير مفعل.'
                  : 'Code not found or inactive.';
        setPromoterFeedback({ ok: false, text: msg });
      }
    } finally {
      setPromoterBinding(false);
    }
  };

  const pc = PROFILE_PRO_COPY[language] ?? PROFILE_PRO_COPY.ku;

  const savedThisMonthIqd = useMemo(
    () => computeMonthlySavingsIqd(orders),
    [orders]
  );

  const referralCode = useMemo(
    () => profile?.referralCode || generateUserReferralCode(uid || 'ERBIL1'),
    [profile?.referralCode, uid]
  );

  const filteredZones = useMemo(
    () => zones.filter((z) => z.isActive && z.cityId === cityId),
    [cityId, zones]
  );

  useEffect(() => {
    if (!profile) return;
    setFullName(profile.fullName);
    setPhoneInput(profile.phoneDisplay);
    setWhatsappEnabled(profile.whatsappEnabled ?? profile.whatsappOptIn ?? true);
    setAddressText(profile.addressText);
    setBuildingNotes(profile.buildingNotes);
    setGps(profile.gps);
    if (profile.cityId) setCityId(profile.cityId);
    if (profile.zoneId) setZoneId(profile.zoneId);
    if (profile.salaryDay !== undefined) setSalaryDay(profile.salaryDay ?? '');
    if (typeof profile.whatsappOptIn === 'boolean') setWhatsappOptIn(profile.whatsappOptIn);
  }, [profile]);

  const isAccountVerified = Boolean(
    profile?.verificationStatus === 'verified' || profile?.isVerified
  );

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSavedNotice(false);
    const parsedPhone = normalizeIraqiPhone(phoneInput);
    const existingStatus = isAccountVerified ? 'verified' : 'pending';
    const input: ProfileFormInput = {
      fullName,
      phoneInput,
      whatsappNumber: parsedPhone.valid ? `+${parsedPhone.phoneNormalized}` : undefined,
      whatsappEnabled,
      whatsappVerified: existingStatus === 'verified',
      receiveWhatsappReceipts: whatsappEnabled,
      verificationStatus: existingStatus,
      addressText,
      buildingNotes,
      gps,
      language,
    };
    const validation = validateProfileForm(input);
    if (!validation.phoneInput && !parsedPhone.valid) {
      validation.phoneInput = 'invalid_iraqi';
    }
    setErrors(validation);
    if (Object.keys(validation).length > 0) return;

    setSaving(true);
    try {
      await onSaveProfile(input);
      setSavedNotice(true);
    } finally {
      setSaving(false);
    }
  };

  const handleSavePrefs = async (e: FormEvent) => {
    e.preventDefault();
    if (!onSaveRetentionPrefs) return;
    setPrefsSaving(true);
    setPrefsSaved(false);
    try {
      await onSaveRetentionPrefs({
        cityId,
        zoneId,
        salaryDay: salaryDay === '' ? null : Number(salaryDay),
        whatsappOptIn,
      });
      setPrefsSaved(true);
    } finally {
      setPrefsSaving(false);
    }
  };

  const visibleContacts = [...contactLinks]
    .filter((link) => link.visible && link.url.trim().length > 0)
    .sort((a, b) => a.sortOrder - b.sortOrder);

  const streakCompleted =
    streak?.completedOrders ?? streak?.completedOrdersInWindow ?? 0;

  return (
    <main className="mx-auto w-full max-w-3xl space-y-4 pt-4 pb-6 sm:space-y-5 sm:pt-6">
      <div className="flex flex-col gap-1">
        <p className="text-xs text-gray-500 sm:text-sm">
          {t.profile.subtitle}
        </p>
      </div>

      {/* Physical Suppermart 4-Tier Membership Cards Banner */}
      {onOpenMembership && (
        <button
          type="button"
          data-testid="profile-vip-card-banner"
          onClick={onOpenMembership}
          className={`group relative flex w-full items-center justify-between gap-3 overflow-hidden rounded-3xl border p-4 text-start shadow-lg transition hover:brightness-105 active:scale-[0.99] ${
            activeTierMembership?.tierId === 'silver'
              ? 'border-slate-300 bg-gradient-to-br from-slate-700 via-slate-600 to-slate-800 text-white'
              : activeTierMembership?.tierId === 'gold'
                ? 'border-amber-300 bg-gradient-to-br from-amber-600 via-amber-500 to-yellow-600 text-slate-950'
                : activeTierMembership?.tierId === 'platinum'
                  ? 'border-cyan-300/60 bg-gradient-to-br from-slate-900 via-teal-950 to-slate-800 text-white'
                  : 'border-amber-400/70 bg-gradient-to-br from-neutral-950 via-zinc-900 to-emerald-950 text-white'
          }`}
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -end-8 -top-8 h-28 w-28 rounded-full bg-amber-300/20 blur-2xl"
          />
          <div className="relative z-10 flex items-center gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-amber-300/50 bg-amber-400/20 text-amber-300">
              <Crown className="h-6 w-6" aria-hidden="true" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-display text-sm font-black sm:text-base">
                  {isTierActive && activeTierMembership
                    ? activeTierMembership.planName
                    : language === 'ku'
                      ? 'کارتەکانی Silver / Gold / Platinum / VIP'
                      : language === 'ar'
                        ? 'بطاقات Silver / Gold / Platinum / VIP'
                        : 'Silver • Gold • Platinum • VIP Cards'}
                </span>
                {isTierActive && activeTierMembership && (
                  <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-black text-slate-950 uppercase">
                    {activeTierMembership.tierId} ✓
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-[11px] font-medium opacity-90 sm:text-xs">
                {isTierActive && activeTierMembership
                  ? `${activeTierMembership.code} · ${activeTierMembership.discountPercent}% OFF · ${activeTierMembership.cashBankPercent}% Cash Bank`
                  : language === 'ku'
                    ? 'داوای کارتی کانزایی بکە یان کۆدەکەت چالاک بکە بۆ داشکاندنی تا ١٠٪ و گەیاندنی خۆڕایی!'
                    : language === 'ar'
                      ? 'اطلب بطاقتك المعدنية أو فعّل الكود لخصم حتى ١٠٪ وتوصيل مجاني!'
                      : 'Explore 4 metallic membership tiers or activate your printed card code!'}
              </p>
            </div>
          </div>
          <span className="relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/15 text-amber-300 transition-transform group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5">
            <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
          </span>
        </button>
      )}

      {/* Collapsible Invite / Top Person Promoter Code Box */}
      <div
        data-testid="profile-promoter-code-card"
        className="overflow-hidden rounded-2xl border border-emerald-200/80 bg-white shadow-2xs"
      >
        <button
          type="button"
          onClick={() => setPromoBoxOpen((v) => !v)}
          className="flex min-h-[48px] w-full items-center justify-between gap-2 px-4 py-3 text-start transition hover:bg-emerald-50/40"
        >
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
              <Tag className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xs font-extrabold text-slate-900">
                {language === 'ku'
                  ? 'کۆدی پڕۆمۆ / بانگهێشت'
                  : language === 'ar'
                    ? 'كود البرومو / الدعوة'
                    : 'Invite / Promo Code'}
              </p>
              <p className="text-[11px] font-medium text-slate-500">
                {boundPromoterCode
                  ? `${boundPromoterCode} ✓`
                  : language === 'ku'
                    ? 'کۆدی هاوڕێ یان پرۆمۆتەرەکەت لێرە بنووسە'
                    : language === 'ar'
                      ? 'أدخل كود الصديق أو المسوّق هنا'
                      : 'Enter a promoter or invite code once'}
              </p>
            </div>
          </div>
          <ChevronDown
            className={`h-4 w-4 text-slate-400 transition-transform ${
              promoBoxOpen ? 'rotate-180' : ''
            }`}
            aria-hidden="true"
          />
        </button>

        {promoBoxOpen && (
          <div className="border-t border-slate-100 px-4 pb-4 pt-3">
            {boundPromoterCode ? (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs font-bold text-emerald-900">
                <Gift className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
                <span>
                  {language === 'ku'
                    ? 'کۆدی بانگهێشتی تۆمارکراو:'
                    : language === 'ar'
                      ? 'كود الدعوة المرتبط بحسابك:'
                      : 'Linked Invite Code:'}{' '}
                  <strong dir="ltr" className="font-mono">
                    {boundPromoterCode}
                  </strong>
                </span>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex gap-2">
                  <input
                    type="text"
                    dir="ltr"
                    data-testid="profile-promoter-code-input"
                    value={promoterCodeInput}
                    onChange={(e) =>
                      setPromoterCodeInput(e.target.value.toUpperCase())
                    }
                    placeholder="e.g. ARMAN25"
                    maxLength={24}
                    className="min-h-[42px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono text-xs font-bold uppercase tracking-wider text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
                  />
                  <button
                    type="button"
                    data-testid="profile-promoter-code-save-btn"
                    disabled={promoterBinding || promoterCodeInput.trim().length < 3}
                    onClick={() => void handleBindPromoterCode()}
                    className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[#15803D] px-4 text-xs font-extrabold text-white hover:bg-[#166534] disabled:opacity-50"
                  >
                    {promoterBinding && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    )}
                    <span>
                      {language === 'ku'
                        ? 'تۆمارکردن'
                        : language === 'ar'
                          ? 'تطبيق'
                          : 'Apply'}
                    </span>
                  </button>
                </div>
                {promoterFeedback && (
                  <p
                    className={`text-xs font-bold ${
                      promoterFeedback.ok ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  >
                    {promoterFeedback.text}
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* SupperMart Club Digital Membership Card */}
      <SupperMartClubCard
        language={language}
        profile={profile}
        clubConfig={clubConfig}
        pendingUpgradeTier={pendingUpgradeTier}
        onAttachUpgradeToCart={onAttachUpgradeToCart}
        onClearPendingUpgrade={onClearPendingUpgrade}
      />

      {/* Spendable Cash Bank Wallet + 3-Order Streak + 1-Tap WhatsApp Referral */}
      <SavingsWalletCard
        language={language}
        savedThisMonthIqd={savedThisMonthIqd}
        walletBalanceIqd={Math.max(0, Math.round(profile?.walletBalance ?? 0))}
        pendingCashbackIqd={Math.max(0, Math.round(profile?.pendingCashback ?? 0))}
        walletExpiresAtMs={profile?.walletExpiresAtMs ?? null}
        walletEntries={profile?.walletEntries}
        onUseOnNextOrder={onUseWalletNextOrder}
      />

      <FlexBalanceCard
        language={language}
        profile={profile}
        deliveredOrderCount={deliveredOrderCount}
        flexConfig={flexConfig}
        onPayFlexNextOrder={onPayFlexNextOrder}
      />

      <StreakCard
        language={language}
        completedOrders={streakCompleted}
        targetOrders={rewardRules.streakTargetOrders}
        windowDays={rewardRules.streakWindowDays}
        bonusIqd={rewardRules.streakBonusIqd || rewardRules.streakRewardIqd}
      />

      <ReferralShareButton
        language={language}
        referralCode={referralCode}
        firstName={profile?.fullName}
        stats={referralStats}
      />

      <SnapAndEarnCard
        language={language}
        uid={uid}
        customerName={profile?.fullName || fullName || 'Customer'}
        phoneDisplay={profile?.phoneDisplay || phoneInput}
        phoneNormalized={profile?.phoneNormalized || ''}
        storeWhatsappPhone={storeWhatsappPhone}
        deliveredOrders={orders}
        existingClaims={storyClaims}
        onClaimSubmitted={onStoryClaimSubmitted}
      />

      <LifetimeSavingsCard
        lifetimeSavings={lifetimeSavings}
        deliveredOrderCount={deliveredOrderCount}
        t={t}
      />

      {/* City, Zone, Salary Day & WhatsApp Transactional Opt-in */}
      {onSaveRetentionPrefs && (
        <form
          onSubmit={handleSavePrefs}
          data-testid="profile-retention-prefs-form"
          className="space-y-3.5 rounded-2xl border border-[#E5E7E4] bg-white p-5"
        >
          <div className="flex items-center gap-2">
            <CalendarClock className="h-4 w-4 text-emerald-700" aria-hidden="true" />
            <h2 className="font-display text-sm font-bold text-[#141A15]">
              {pc.prefsTitle}
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="profile-city"
                className="block text-xs font-semibold text-[#3F4841]"
              >
                {pc.cityLabel}
              </label>
              <select
                id="profile-city"
                value={cityId}
                onChange={(e) => {
                  setCityId(e.target.value);
                  setPrefsSaved(false);
                }}
                className="mt-1.5 min-h-[46px] w-full rounded-xl border border-[#D4DAD2] bg-white px-3 text-sm text-[#141A15] focus:border-emerald-600 focus:outline-none"
              >
                {cities
                  .filter((c) => c.isActive)
                  .map((city) => (
                    <option key={city.id} value={city.id}>
                      {language === 'ku'
                        ? city.nameKu
                        : language === 'ar'
                          ? city.nameAr
                          : city.nameEn}
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="profile-zone"
                className="block text-xs font-semibold text-[#3F4841]"
              >
                {pc.zoneLabel}
              </label>
              <select
                id="profile-zone"
                value={zoneId}
                onChange={(e) => {
                  setZoneId(e.target.value);
                  setPrefsSaved(false);
                }}
                className="mt-1.5 min-h-[46px] w-full rounded-xl border border-[#D4DAD2] bg-white px-3 text-sm text-[#141A15] focus:border-emerald-600 focus:outline-none"
              >
                {filteredZones.map((zone) => (
                  <option key={zone.id} value={zone.id}>
                    {language === 'ku'
                      ? zone.nameKu
                      : language === 'ar'
                        ? zone.nameAr
                        : zone.nameEn}{' '}
                    (~{zone.etaMinutes}m)
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="profile-salary-day"
              className="block text-xs font-semibold text-[#3F4841]"
            >
              {pc.salaryLabel}
            </label>
            <select
              id="profile-salary-day"
              data-testid="profile-salary-day-select"
              value={salaryDay}
              onChange={(e) => {
                setSalaryDay(e.target.value ? Number(e.target.value) : '');
                setPrefsSaved(false);
              }}
              className="mt-1.5 min-h-[46px] w-full rounded-xl border border-[#D4DAD2] bg-white px-3 text-sm text-[#141A15] focus:border-emerald-600 focus:outline-none"
            >
              <option value="">{pc.salaryNone}</option>
              {Array.from({ length: 31 }, (_, i) => i + 1).map((day) => (
                <option key={day} value={day}>
                  {pc.salaryDayPrefix} {day}
                </option>
              ))}
            </select>
          </div>

          <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-semibold text-slate-700">
            <input
              type="checkbox"
              checked={whatsappOptIn}
              onChange={(e) => {
                setWhatsappOptIn(e.target.checked);
                setPrefsSaved(false);
              }}
              className="h-4 w-4 rounded accent-emerald-600"
            />
            <span>{pc.whatsappOptInLabel}</span>
          </label>

          {prefsSaved && (
            <p className="flex items-center gap-1.5 text-xs font-bold text-emerald-700">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              <span>{pc.prefsSaved}</span>
            </p>
          )}

          <button
            type="submit"
            disabled={prefsSaving}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 text-xs font-extrabold text-white hover:bg-slate-800 active:scale-95 disabled:opacity-60"
          >
            {prefsSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
            <span>{pc.savePrefsBtn}</span>
          </button>
        </form>
      )}

      {/* Language Selection Card */}
      <section className="rounded-2xl border border-[#E5E7E4] bg-white p-5">
        <h2 className="font-display text-sm font-bold text-[#141A15]">
          {t.profile.languageSection}
        </h2>
        <div
          role="group"
          aria-label={t.profile.languageSection}
          className="mt-3 grid grid-cols-3 gap-2"
        >
          {LANGUAGES.map((code) => {
            const active = language === code;
            return (
              <button
                key={code}
                type="button"
                onClick={() => onChangeLanguage(code)}
                aria-pressed={active}
                className={`min-h-[48px] rounded-xl text-sm font-semibold transition-colors ${
                  active
                    ? 'bg-[var(--brand-primary)] text-[var(--brand-primary-fg)]'
                    : 'border border-[#E5E7E4] bg-[#FAFBF9] text-[#4E5750] hover:bg-[#ECEFEA]'
                }`}
              >
                {t.languageNames[code]}
              </button>
            );
          })}
        </div>
      </section>

      {/* Customer Profile Edit Form */}
      <form
        onSubmit={handleSubmit}
        noValidate
        className="space-y-4 rounded-2xl border border-[#E5E7E4] bg-white p-5 sm:p-6"
      >
        {anonymousDisabled && (
          <div className="flex items-start gap-2.5 rounded-xl border border-[#F2DEC0] bg-[#FEF9EE] p-3.5 text-xs leading-relaxed text-[#8C5B12]">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{t.onboarding.anonAuthHint}</span>
          </div>
        )}

        <div>
          <label
            htmlFor="profile-fullname"
            className="block text-xs font-semibold text-[#3F4841]"
          >
            {t.onboarding.fullNameLabel} *
          </label>
          <input
            id="profile-fullname"
            type="text"
            autoComplete="name"
            value={fullName}
            onChange={(e) => {
              setFullName(e.target.value);
              setErrors((prev) => ({ ...prev, fullName: undefined }));
              setSavedNotice(false);
            }}
            placeholder={t.onboarding.fullNamePlaceholder}
            className="mt-1.5 min-h-[48px] w-full rounded-xl border border-[#D4DAD2] bg-white px-3.5 text-sm text-[#141A15] focus:border-[var(--brand-primary)] focus:outline-none"
          />
          {errors.fullName && (
            <p className="mt-1 text-xs font-medium text-[#B42318]">
              {errors.fullName === 'required'
                ? t.onboarding.errors.nameRequired
                : t.onboarding.errors.nameTooShort}
            </p>
          )}
        </div>

        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="profile-phone"
              className="block text-xs font-semibold text-[#3F4841]"
            >
              {t.onboarding.phoneLabel} *
            </label>
            {profile?.phoneDisplay && (
              <span
                data-testid="profile-verification-badge"
                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-bold ${
                  isAccountVerified
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                    : 'border-amber-200 bg-amber-50 text-amber-800'
                }`}
              >
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {isAccountVerified ? pc.verifiedBadge : pc.pendingVerifyBadge}
                </span>
              </span>
            )}
          </div>
          <div className="relative mt-1.5">
            <input
              id="profile-phone"
              type="tel"
              inputMode="tel"
              dir="ltr"
              autoComplete="tel"
              value={phoneInput}
              onChange={(e) => {
                setPhoneInput(normalizeDigits(e.target.value));
                setErrors((prev) => ({ ...prev, phoneInput: undefined }));
                setSavedNotice(false);
              }}
              placeholder={t.onboarding.phonePlaceholder}
              className={`min-h-[48px] w-full rounded-xl border bg-white px-3.5 text-start text-sm text-[#141A15] focus:border-[var(--brand-primary)] focus:outline-none ${
                isAccountVerified ? 'border-emerald-400 pe-10' : 'border-[#D4DAD2]'
              }`}
            />
            {isAccountVerified && (
              <CheckCircle2
                className="pointer-events-none absolute end-3 top-1/2 h-4 w-4 -translate-y-1/2 text-emerald-600"
                aria-hidden="true"
              />
            )}
          </div>
          <label className="mt-2 flex cursor-pointer items-center gap-2.5 rounded-xl border border-emerald-200/80 bg-emerald-50/50 px-3.5 py-2.5 text-xs font-semibold text-emerald-900">
            <input
              type="checkbox"
              data-testid="profile-whatsapp-checkbox"
              checked={whatsappEnabled}
              onChange={(e) => {
                setWhatsappEnabled(e.target.checked);
                setSavedNotice(false);
              }}
              className="h-4 w-4 rounded accent-[#059669]"
            />
            <span>{pc.hasWhatsAppLabel}</span>
          </label>
          <p className="mt-1 text-xs text-[#6B756D]">{t.onboarding.phoneHint}</p>
          {errors.phoneInput && (
            <p className="mt-1 text-xs font-medium text-[#B42318]">
              {errors.phoneInput === 'required'
                ? t.onboarding.errors.phoneRequired
                : t.onboarding.errors.phoneInvalid}
            </p>
          )}
        </div>

        {/* Interactive Best-View Map Picker with Suppermart Logo Pin & Auto GPS Fallback */}
        <div>
          <Suspense
            fallback={
              <div className="flex h-64 items-center justify-center rounded-2xl border-2 border-slate-200 bg-slate-100 sm:h-72">
                <Loader2 className="h-5 w-5 animate-spin text-[#059669]" aria-hidden="true" />
              </div>
            }
          >
            <SuppermartMapPicker
              language={language}
              value={gps}
              onChange={(nextCoords) => {
                setGps(nextCoords);
                setSavedNotice(false);
              }}
              autoLocateOnMount={!profile?.gps}
              gpsButtonLabel={gps ? undefined : t.onboarding.gpsButton}
            />
          </Suspense>
        </div>

        <div>
          <label
            htmlFor="profile-address"
            className="block text-xs font-semibold text-[#3F4841]"
          >
            {t.onboarding.addressLabel} *
          </label>
          <input
            id="profile-address"
            type="text"
            value={addressText}
            onChange={(e) => {
              setAddressText(e.target.value);
              setErrors((prev) => ({ ...prev, addressText: undefined }));
              setSavedNotice(false);
            }}
            placeholder={t.onboarding.addressPlaceholder}
            className="mt-1.5 min-h-[48px] w-full rounded-xl border border-[#D4DAD2] bg-white px-3.5 text-sm text-[#141A15] focus:border-[var(--brand-primary)] focus:outline-none"
          />
          {errors.addressText && (
            <p className="mt-1 text-xs font-medium text-[#B42318]">
              {errors.addressText === 'required'
                ? t.onboarding.errors.addressRequired
                : t.onboarding.errors.addressTooShort}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="profile-notes"
            className="block text-xs font-semibold text-[#3F4841]"
          >
            {t.onboarding.buildingNotesLabel}
          </label>
          <input
            id="profile-notes"
            type="text"
            value={buildingNotes}
            onChange={(e) => {
              setBuildingNotes(e.target.value);
              setSavedNotice(false);
            }}
            placeholder={t.onboarding.buildingNotesPlaceholder}
            className="mt-1.5 min-h-[48px] w-full rounded-xl border border-[#D4DAD2] bg-white px-3.5 text-sm text-[#141A15] focus:border-[var(--brand-primary)] focus:outline-none"
          />
        </div>

        {savedNotice && (
          <div
            role="status"
            data-testid="profile-saved-toast"
            className="flex items-center gap-2 rounded-xl border border-[#BCE0CA] bg-[#EFF6F2] px-3.5 py-2.5 text-xs font-semibold text-[#115532]"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{pc.savedToast}</span>
          </div>
        )}

        <div className="flex flex-col gap-3 pt-2 sm:flex-row sm:items-center sm:justify-between">
          <button
            type="submit"
            disabled={saving}
            aria-busy={saving}
            className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--brand-primary)] px-5 text-sm font-semibold text-[var(--brand-primary-fg)] transition-all hover:opacity-92 active:scale-[0.98] disabled:opacity-60"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />}
            <span>{saving ? t.onboarding.saving : t.profile.saveChanges}</span>
          </button>

          <button
            type="button"
            onClick={() => void onLogoutReset()}
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[#F0C9C4] bg-[#FDF2F0] px-4 text-sm font-semibold text-[#9A2E20] hover:bg-[#FCE6E2]"
          >
            <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{t.profile.logoutReset}</span>
          </button>
        </div>

        <p className="text-xs text-[#78827A]">{t.profile.logoutConfirmHint}</p>
      </form>

      {/* Contact & Social Buttons */}
      {visibleContacts.length > 0 && (
        <section className="space-y-3 rounded-2xl border border-[#E5E7E4] bg-white p-5">
          <h2 className="font-display text-sm font-bold text-[#141A15]">
            {t.profile.contactHelpTitle}
          </h2>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {visibleContacts.map((link) => {
              const isExternal = !link.url.startsWith('tel:');
              return (
                <a
                  key={link.id}
                  href={link.url}
                  target={isExternal ? '_blank' : undefined}
                  rel={isExternal ? 'noopener noreferrer' : undefined}
                  className="flex min-h-[48px] items-center justify-between gap-2 rounded-xl border border-[#E5E7E4] bg-[#FAFBF9] px-4 text-sm font-semibold text-[#141A15] transition-colors hover:border-[var(--brand-primary)] hover:bg-[#EFF6F2]"
                >
                  <span className="flex items-center gap-2.5">
                    {link.type === 'whatsapp' ? (
                      <MessageCircle
                        className="h-4 w-4 shrink-0 text-[var(--brand-primary)]"
                        aria-hidden="true"
                      />
                    ) : link.type === 'phone' ? (
                      <Phone
                        className="h-4 w-4 shrink-0 text-[var(--brand-primary)]"
                        aria-hidden="true"
                      />
                    ) : (
                      <Globe
                        className="h-4 w-4 shrink-0 text-[var(--brand-primary)]"
                        aria-hidden="true"
                      />
                    )}
                    <span>{getContactLabel(link, language)}</span>
                  </span>
                  {isExternal && (
                    <ExternalLink
                      className="h-3.5 w-3.5 shrink-0 text-[#6B756D]"
                      aria-hidden="true"
                    />
                  )}
                </a>
              );
            })}
          </div>
        </section>
      )}

      {/* Verified Admin One-Tap Shortcut */}
      {isVerifiedAdmin && (
        <section className="rounded-2xl border border-[#CBE7D5] bg-[#F2FBF5] p-4">
          <button
            type="button"
            data-testid="profile-open-admin-btn"
            onClick={() =>
              onOpenAdminPanel ? onOpenAdminPanel() : navigateAppRoute('/admin')
            }
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#15663C] px-4 text-sm font-bold text-white shadow-sm transition-transform duration-100 hover:bg-[#105230] active:scale-95"
          >
            <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{t.profile.openAdminPanel}</span>
          </button>
        </section>
      )}

      {/* PWA Install Card */}
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E5E7E4] bg-white p-5">
        <div>
          <h2 className="font-display text-sm font-bold text-[#141A15]">
            {t.profile.pwaSectionTitle}
          </h2>
          {uid && (
            <p className="mt-0.5 text-xs text-[#78827A]">
              {t.profile.anonStatusNote}:{' '}
              <span className="font-mono">{uid.slice(0, 10)}…</span>
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {onOpenInstallGuide && (
            <button
              type="button"
              data-testid="profile-install-guide-btn"
              onClick={onOpenInstallGuide}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 text-xs font-bold text-emerald-800 transition-colors hover:bg-emerald-100 active:scale-95"
            >
              <PlayCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{pc.howToInstallBtn}</span>
            </button>
          )}
          <InstallAppPrompt language={language} variant="profile" />
        </div>
      </section>

      {/* Subtle Version Footer */}
      <div className="pb-2 pt-1 text-center">
        <button
          type="button"
          data-testid="profile-version-text"
          onClick={() => {
            if (versionTapTrackerRef.current.recordTap()) {
              navigateAppRoute('/admin');
            }
          }}
          className="inline-flex min-h-[36px] items-center justify-center rounded-lg px-3 text-[11px] font-medium text-gray-400 select-none"
        >
          {t.profile.appVersionText}
        </button>
      </div>
    </main>
  );
}
