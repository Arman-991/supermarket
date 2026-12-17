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
  BellRing,
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  Globe,
  Loader2,
  LogOut,
  MessageCircle,
  Phone,
  PlayCircle,
  ShieldCheck,
} from 'lucide-react';
import { InstallAppPrompt } from '../components/InstallAppPrompt';
import { FlexBalanceCard } from '../components/FlexBalanceCard';
import { LifetimeSavingsCard } from '../components/LifetimeSavingsCard';
import { OrderAlertsToggle } from '../components/OrderAlertsToggle';
import {
  ReferralShareButton,
  type ReferralStatsSummary,
} from '../components/ReferralShareButton';
import { SavingsWalletCard } from '../components/SavingsWalletCard';
import { SnapAndEarnCard } from '../components/SnapAndEarnCard';
import { SupperMartClubCard } from '../components/SupperMartClubCard';
import { StreakCard } from '../components/StreakCard';
import { WhatsAppOtpModal } from '../components/WhatsAppOtpModal';
import { APP_CONFIG } from '../config/appConfig';
import type { BrowserAlertStatus } from '../hooks/useBrowserOrderAlerts';
import type { TranslationDictionary } from '../i18n/translations';
import {
  fetchMedianOneSignalInfo,
  isMedianApp,
  syncMedianPushWithUser,
} from '../lib/medianPush';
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
  ZoneConfig,
} from '../types/grocery';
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
import { normalizeDigits, validateProfileForm } from '../utils/supermarketLogic';
import {
  normalizeIraqiWhatsAppPhone,
  shouldRequireWhatsAppOtp,
} from '../utils/whatsappOtpLogic';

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
  browserAlertStatus: BrowserAlertStatus;
  onToggleBrowserAlerts: () => Promise<void>;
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
    whatsappConnectedBadge: 'واتسئاپ بەسترایەوە ✓',
    whatsappVerifySavedToast: 'پڕۆفایلەکەت پاشەکەوتکرا و واتسئاپ بەسترایەوە ✓',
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
    whatsappConnectedBadge: 'تم ربط واتساب ✓',
    whatsappVerifySavedToast: 'تم حفظ الملف الشخصي وربط واتساب بنجاح ✓',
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
    whatsappConnectedBadge: 'WhatsApp Connected ✓',
    whatsappVerifySavedToast: 'Profile saved & WhatsApp verified ✓',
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
  browserAlertStatus,
  onToggleBrowserAlerts,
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
}: ProfilePageProps) {
  const versionTapTrackerRef = useRef(createSecretTapTracker(5, 3000));
  const [fullName, setFullName] = useState(profile?.fullName ?? '');
  const [phoneInput, setPhoneInput] = useState(profile?.phoneDisplay ?? '');
  const [addressText, setAddressText] = useState(profile?.addressText ?? '');
  const [buildingNotes, setBuildingNotes] = useState(
    profile?.buildingNotes ?? ''
  );
  const [gps, setGps] = useState<GpsCoordinates | null>(profile?.gps ?? null);
  const [errors, setErrors] = useState<ProfileValidationErrors>({});
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [justVerifiedWhatsapp, setJustVerifiedWhatsapp] = useState(false);
  const [pendingOtpSave, setPendingOtpSave] = useState<{
    input: ProfileFormInput;
    phoneE164: string;
    formattedPhone: string;
  } | null>(null);

  const [cityId, setCityId] = useState(profile?.cityId || APP_CONFIG.defaultCityId);
  const [zoneId, setZoneId] = useState(profile?.zoneId || APP_CONFIG.defaultZoneId);
  const [salaryDay, setSalaryDay] = useState<number | ''>(profile?.salaryDay ?? '');
  const [whatsappOptIn, setWhatsappOptIn] = useState<boolean>(
    profile?.whatsappOptIn ?? true
  );
  const [prefsSaving, setPrefsSaving] = useState(false);
  const [prefsSaved, setPrefsSaved] = useState(false);

  const [medianBusy, setMedianBusy] = useState(false);
  const [medianEnabledNotice, setMedianEnabledNotice] = useState(false);
  const [medianSubscriptionId, setMedianSubscriptionId] = useState<string | null>(
    profile?.onesignalSubscriptionId ?? null
  );
  const runningInMedian = isMedianApp();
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
    if (profile?.onesignalSubscriptionId) {
      setMedianSubscriptionId(profile.onesignalSubscriptionId);
    }
  }, [profile?.onesignalSubscriptionId]);

  useEffect(() => {
    if (!runningInMedian) return;
    let active = true;
    fetchMedianOneSignalInfo()
      .then((info) => {
        if (active && info.subscriptionId) {
          setMedianSubscriptionId(info.subscriptionId);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [runningInMedian]);

  const handleEnableMedianAlerts = async () => {
    setMedianBusy(true);
    setMedianEnabledNotice(false);
    try {
      const result = await syncMedianPushWithUser(uid, Boolean(profile));
      if (result.subscriptionId) {
        setMedianSubscriptionId(result.subscriptionId);
      }
      setMedianEnabledNotice(true);
    } finally {
      setMedianBusy(false);
    }
  };

  const isMedianPushConnected = Boolean(
    medianSubscriptionId || profile?.onesignalSubscriptionId
  );

  useEffect(() => {
    if (!profile) return;
    setFullName(profile.fullName);
    setPhoneInput(profile.phoneDisplay);
    setAddressText(profile.addressText);
    setBuildingNotes(profile.buildingNotes);
    setGps(profile.gps);
    if (profile.cityId) setCityId(profile.cityId);
    if (profile.zoneId) setZoneId(profile.zoneId);
    if (profile.salaryDay !== undefined) setSalaryDay(profile.salaryDay ?? '');
    if (typeof profile.whatsappOptIn === 'boolean') setWhatsappOptIn(profile.whatsappOptIn);
  }, [profile]);

  const isCurrentPhoneVerified = useMemo(
    () => !shouldRequireWhatsAppOtp(profile, phoneInput),
    [phoneInput, profile]
  );

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSavedNotice(false);
    setJustVerifiedWhatsapp(false);
    const input: ProfileFormInput = {
      fullName,
      phoneInput,
      addressText,
      buildingNotes,
      gps,
      language,
    };
    const validation = validateProfileForm(input);
    const normalizedWa = normalizeIraqiWhatsAppPhone(phoneInput);
    if (!validation.phoneInput && !normalizedWa.valid) {
      validation.phoneInput = 'invalid_iraqi';
    }
    setErrors(validation);
    if (Object.keys(validation).length > 0) return;

    // Require WhatsApp OTP verification whenever the phone is new or changed
    if (shouldRequireWhatsAppOtp(profile, phoneInput)) {
      setPendingOtpSave({
        input,
        phoneE164: normalizedWa.e164,
        formattedPhone: normalizedWa.formattedE164,
      });
      return;
    }

    setSaving(true);
    try {
      await onSaveProfile({
        ...input,
        whatsappVerified: true,
        receiveWhatsappReceipts: true,
      });
      setSavedNotice(true);
    } finally {
      setSaving(false);
    }
  };

  const handleOtpVerified = async () => {
    if (!pendingOtpSave) return;
    setSaving(true);
    try {
      await onSaveProfile({
        ...pendingOtpSave.input,
        whatsappVerified: true,
        receiveWhatsappReceipts: true,
      });
      setPendingOtpSave(null);
      setJustVerifiedWhatsapp(true);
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
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-xl font-extrabold tracking-tight text-[#141A15] sm:text-2xl">
            {t.profile.title}
          </h1>
          <p className="mt-0.5 text-xs text-gray-500 sm:text-sm">
            {t.profile.subtitle}
          </p>
        </div>
        {runningInMedian ? (
          <div className="rounded-2xl border border-[#CBE7D5] bg-[#F2FBF5] p-4">
            <div className="flex flex-col gap-3">
              <div className="flex items-start gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-primary)] text-[var(--brand-primary-fg)]">
                  <BellRing className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-[#141A15]">
                    {t.retention.medianEnableAlertsLabel}
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-[#4E5750]">
                    {t.retention.medianAlertsSubtitle}
                  </p>
                  <p
                    data-testid="median-push-status"
                    className={`mt-1.5 inline-flex items-center gap-1.5 text-[11px] font-semibold ${
                      isMedianPushConnected ? 'text-[#115532]' : 'text-[#8C5B12]'
                    }`}
                  >
                    <span
                      className={`h-2 w-2 rounded-full ${
                        isMedianPushConnected ? 'bg-[#16A34A]' : 'bg-[#D97706]'
                      }`}
                      aria-hidden="true"
                    />
                    <span>
                      {isMedianPushConnected
                        ? t.retention.medianStatusConnected
                        : t.retention.medianStatusNotConnected}
                    </span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                data-testid="median-enable-alerts-btn"
                disabled={medianBusy}
                onClick={() => void handleEnableMedianAlerts()}
                className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--brand-primary)] px-4 text-sm font-semibold text-[var(--brand-primary-fg)] transition-transform active:scale-95 disabled:opacity-60"
              >
                {medianBusy ? (
                  <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
                ) : (
                  <BellRing className="h-4 w-4 shrink-0" aria-hidden="true" />
                )}
                <span>
                  {medianBusy
                    ? t.retention.medianAlertsEnabling
                    : t.retention.medianEnableAlertsLabel}
                </span>
              </button>
              {medianEnabledNotice && (
                <p
                  role="status"
                  data-testid="median-alerts-synced-status"
                  className="flex items-center gap-1.5 text-xs font-semibold text-[#115532]"
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{t.retention.medianAlertsSynced}</span>
                </p>
              )}
            </div>
          </div>
        ) : (
          <OrderAlertsToggle
            status={browserAlertStatus}
            t={t}
            onToggle={onToggleBrowserAlerts}
          />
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
            {isCurrentPhoneVerified && (
              <span
                data-testid="profile-whatsapp-connected-badge"
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700"
              >
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{pc.whatsappConnectedBadge}</span>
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
                isCurrentPhoneVerified ? 'border-emerald-400 pe-10' : 'border-[#D4DAD2]'
              }`}
            />
            {isCurrentPhoneVerified && (
              <CheckCircle2
                className="pointer-events-none absolute end-3 top-1/2 h-4 w-4 -translate-y-1/2 text-emerald-600"
                aria-hidden="true"
              />
            )}
          </div>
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
            <span>
              {justVerifiedWhatsapp ? pc.whatsappVerifySavedToast : t.profile.savedToast}
            </span>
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

      {/* WhatsApp OTP Verification Modal */}
      <WhatsAppOtpModal
        open={Boolean(pendingOtpSave)}
        language={language}
        uid={uid}
        phoneE164={pendingOtpSave?.phoneE164 ?? ''}
        formattedPhone={pendingOtpSave?.formattedPhone ?? ''}
        onClose={() => setPendingOtpSave(null)}
        onVerified={handleOtpVerified}
      />
    </main>
  );
}
