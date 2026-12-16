import { useEffect, useState } from 'react';
import {
  AlertCircle,
  BellRing,
  CheckCircle2,
  Eye,
  EyeOff,
  Globe,
  LayoutGrid,
  Loader2,
  Power,
  Save,
  Send,
  Trash2,
  Video,
  Wallet,
  Zap,
} from 'lucide-react';
import type {
  AppOnboardingSettings,
  CityConfig,
  DepartmentId,
  DepartmentOverride,
  Language,
  OneSignalPushConfig,
  OrderDepartmentId,
  RewardRulesConfig,
  StoreSettings,
  UserProfile,
  ZoneConfig,
} from '../../types/grocery';
import {
  DEFAULT_DEPARTMENTS_META,
  buildDepartmentDeliveredMessage,
  getDepartmentLabel,
} from '../../utils/departmentsLogic';
import {
  DEFAULT_CITIES,
  DEFAULT_REWARD_RULES,
  DEFAULT_ZONES,
} from '../../utils/rewardEngine';
import { sendOrderDeliveredSwNotification } from '../../utils/mobileNotifications';
import {
  fetchAppOnboardingSettings,
  fetchCitiesAndZones,
  fetchDepartmentsSettings,
  fetchRewardRules,
} from '../../services/firestoreService';
import { normalizeIraqiPhone } from '../../utils/supermarketLogic';
import { resolveTargetUidFromInput } from '../../utils/oneSignalPushLogic';
import {
  DEFAULT_ONESIGNAL_CONFIG,
  checkPushBackendHealth,
  fetchOneSignalConfigAdmin,
  saveOneSignalConfigAdmin,
  sendTestPushAdmin,
  type PushBackendHealth,
} from '../../services/oneSignalPushService';
import type { AdminDictionary } from '../i18n/adminTranslations';
import {
  fetchOwnerAuthSettingsAdmin,
  saveAppOnboardingSettingsAdmin,
  saveCityConfigAdmin,
  saveDepartmentsSettingsAdmin,
  saveOwnerAuthCredentialsAdmin,
  saveRewardRulesAdmin,
  saveStoreSettingsAdmin,
  saveZoneConfigAdmin,
  type AdminActor,
} from '../services/adminFirestoreService';

interface SettingsTabProps {
  t: AdminDictionary;
  language: Language;
  actor: AdminActor;
  settings: StoreSettings;
  users: UserProfile[];
  ordersCount?: number;
  onRefresh: () => Promise<void>;
  onOpenResetOrders?: () => void;
}

export function SettingsTab({
  t,
  language,
  actor,
  settings,
  users,
  ordersCount = 0,
  onRefresh,
  onOpenResetOrders,
}: SettingsTabProps) {
  const [draft, setDraft] = useState<StoreSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  // Mobile Push (OneSignal) state
  const [pushConfig, setPushConfig] = useState<OneSignalPushConfig>(
    DEFAULT_ONESIGNAL_CONFIG
  );
  const [pushLoading, setPushLoading] = useState(true);
  const [pushSaving, setPushSaving] = useState(false);
  const [pushSavedNotice, setPushSavedNotice] = useState(false);
  const [pushError, setPushError] = useState<string | null>(null);
  const [showApiKey, setShowApiKey] = useState(false);

  // Test Delivered Notification state
  const [testDepartment, setTestDepartment] =
    useState<OrderDepartmentId>('grocery');
  const [testTarget, setTestTarget] = useState('');
  const [testSending, setTestSending] = useState(false);
  const [testLocalSending, setTestLocalSending] = useState(false);
  const [testSuccess, setTestSuccess] = useState<string | null>(null);
  const [testError, setTestError] = useState<string | null>(null);
  const [backendHealth, setBackendHealth] = useState<PushBackendHealth | null>(null);

  // Main Departments Active / Hidden toggles (settings/departments)
  const [deptOverrides, setDeptOverrides] = useState<
    Partial<Record<DepartmentId, DepartmentOverride>>
  >({});
  const [deptSavingId, setDeptSavingId] = useState<DepartmentId | null>(null);
  const [deptSavedNotice, setDeptSavedNotice] = useState(false);

  // Cash Bank Reward Rules & Multi-City Zones state
  const [rewardRules, setRewardRules] = useState<RewardRulesConfig>(DEFAULT_REWARD_RULES);
  const [savingRewards, setSavingRewards] = useState(false);
  const [rewardsSavedNotice, setRewardsSavedNotice] = useState(false);
  const [cities, setCities] = useState<CityConfig[]>(DEFAULT_CITIES);
  const [zones, setZones] = useState<ZoneConfig[]>(DEFAULT_ZONES);
  const [savingGeoId, setSavingGeoId] = useState<string | null>(null);
  const [geoSavedNotice, setGeoSavedNotice] = useState(false);

  // Onboarding Install Video & SMS OTP settings (settings/app)
  const [onboardingSettings, setOnboardingSettings] = useState<AppOnboardingSettings>({
    installVideoUrl: '',
    requireSmsOtp: false,
  });
  const [savingOnboarding, setSavingOnboarding] = useState(false);
  const [onboardingSavedNotice, setOnboardingSavedNotice] = useState(false);
  const [onboardingError, setOnboardingError] = useState<string | null>(null);

  // Owner Security credentials (settings/ownerAuth + adminConfig/ownerAuthSecret)
  const [ownerUsername, setOwnerUsername] = useState('owner');
  const [newOwnerPassword, setNewOwnerPassword] = useState('');
  const [confirmOwnerPassword, setConfirmOwnerPassword] = useState('');
  const [savingOwnerAuth, setSavingOwnerAuth] = useState(false);
  const [ownerAuthSavedMsg, setOwnerAuthSavedMsg] = useState<string | null>(null);
  const [ownerAuthError, setOwnerAuthError] = useState<string | null>(null);

  useEffect(() => {
    void fetchOwnerAuthSettingsAdmin().then((cfg) => {
      if (cfg.username) setOwnerUsername(cfg.username);
    });
  }, []);

  async function handleSaveOwnerSecurity(e: React.FormEvent) {
    e.preventDefault();
    setOwnerAuthError(null);
    setOwnerAuthSavedMsg(null);
    if (newOwnerPassword.trim().length < 6) {
      setOwnerAuthError('New owner password must be at least 6 characters.');
      return;
    }
    if (newOwnerPassword.trim() !== confirmOwnerPassword.trim()) {
      setOwnerAuthError('Passwords do not match.');
      return;
    }
    setSavingOwnerAuth(true);
    try {
      const saved = await saveOwnerAuthCredentialsAdmin(actor, {
        username: ownerUsername,
        newPassword: newOwnerPassword,
      });
      setOwnerUsername(saved.username);
      setNewOwnerPassword('');
      setConfirmOwnerPassword('');
      setOwnerAuthSavedMsg(
        `Owner credentials updated for "${saved.username}". Use the new password next time you unlock /admin.`
      );
      await onRefresh();
    } catch (err) {
      setOwnerAuthError(
        err instanceof Error ? err.message : 'Failed to update owner password.'
      );
    } finally {
      setSavingOwnerAuth(false);
    }
  }

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  useEffect(() => {
    let active = true;
    setPushLoading(true);
    fetchOneSignalConfigAdmin()
      .then((cfg) => {
        if (active) setPushConfig(cfg);
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setPushLoading(false);
      });

    fetchDepartmentsSettings()
      .then((doc) => {
        if (active && doc?.departments) {
          setDeptOverrides(doc.departments);
        }
      })
      .catch(() => undefined);

    fetchRewardRules()
      .then((rules) => {
        if (active && rules) setRewardRules(rules);
      })
      .catch(() => undefined);

    fetchAppOnboardingSettings()
      .then((cfg) => {
        if (active) setOnboardingSettings(cfg);
      })
      .catch(() => undefined);

    fetchCitiesAndZones()
      .then(({ cities: loadedCities, zones: loadedZones }) => {
        if (!active) return;
        if (loadedCities.length > 0) setCities(loadedCities);
        if (loadedZones.length > 0) setZones(loadedZones);
      })
      .catch(() => undefined);

    checkPushBackendHealth()
      .then((health) => {
        if (active) setBackendHealth(health);
      })
      .catch(() => {
        if (active) setBackendHealth({ ok: false, envConfigured: false });
      });

    return () => {
      active = false;
    };
  }, []);

  const handleSaveOnboardingSettings = async () => {
    setSavingOnboarding(true);
    setOnboardingSavedNotice(false);
    setOnboardingError(null);
    try {
      await saveAppOnboardingSettingsAdmin(actor, {
        installVideoUrl: onboardingSettings.installVideoUrl.trim(),
        requireSmsOtp: Boolean(onboardingSettings.requireSmsOtp),
      });
      setOnboardingSavedNotice(true);
    } catch (err) {
      setOnboardingError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSavingOnboarding(false);
    }
  };

  const handleSave = async (override?: StoreSettings) => {
    const target = override ?? draft;
    setErrorText(null);
    setSavedNotice(false);

    const normalizedPhone = normalizeIraqiPhone(target.whatsappPhone);
    if (!normalizedPhone.valid) {
      setErrorText(t.settings.invalidPhoneError);
      return;
    }

    setSaving(true);
    try {
      await saveStoreSettingsAdmin(actor, {
        ...target,
        whatsappPhone: normalizedPhone.phoneNormalized,
        deliveryFee: Math.max(0, Math.round(Number(target.deliveryFee) || 0)),
        minimumOrder: Math.max(0, Math.round(Number(target.minimumOrder) || 0)),
        maxOrdersPerHour: (() => {
          const parsed = Number(target.maxOrdersPerHour);
          return Number.isFinite(parsed)
            ? Math.max(0, Math.min(50, Math.round(parsed)))
            : 3;
        })(),
      });
      await onRefresh();
      setSavedNotice(true);
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleOpen = async () => {
    const next = { ...draft, isStoreOpen: !draft.isStoreOpen };
    setDraft(next);
    await handleSave(next);
  };

  const handleToggleLowBandwidth = async () => {
    const next = {
      ...draft,
      lowBandwidthCategorySvgOnly: !draft.lowBandwidthCategorySvgOnly,
    };
    setDraft(next);
    await handleSave(next);
  };

  const handleToggleDepartmentActive = async (deptId: DepartmentId) => {
    const currentActive = deptOverrides[deptId]?.isActive !== false;
    const nextMap: Partial<Record<DepartmentId, DepartmentOverride>> = {
      ...deptOverrides,
      [deptId]: {
        ...deptOverrides[deptId],
        isActive: !currentActive,
      },
    };
    setDeptOverrides(nextMap);
    setDeptSavingId(deptId);
    setDeptSavedNotice(false);
    try {
      await saveDepartmentsSettingsAdmin(actor, nextMap);
      setDeptSavedNotice(true);
    } catch (err) {
      setErrorText(
        err instanceof Error ? err.message : 'Failed to update department visibility'
      );
    } finally {
      setDeptSavingId(null);
    }
  };

  const handleSaveRewardRules = async () => {
    setSavingRewards(true);
    setRewardsSavedNotice(false);
    setErrorText(null);
    try {
      const normalized: RewardRulesConfig = {
        ...rewardRules,
        baseCashbackRate: Math.max(0, Math.min(0.2, rewardRules.cashbackPercent / 100)),
        minOrderIqd: rewardRules.minOrderToEarn,
        minOrderToRedeem: rewardRules.minOrderToEarn,
        bonusTierThresholdIqd: rewardRules.bonusCashBankThresholdIqd,
        bonusTierCashbackIqd: rewardRules.bonusCashBankRewardIqd,
        streakBonusIqd: rewardRules.streakRewardIqd,
        referralBonusIqd: rewardRules.referralRewardIqd,
        cashbackExpiryDays: rewardRules.expiryDays,
      };
      await saveRewardRulesAdmin(actor, normalized);
      setRewardRules(normalized);
      setRewardsSavedNotice(true);
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Failed to save reward rules');
    } finally {
      setSavingRewards(false);
    }
  };

  const handleToggleCityActive = async (city: CityConfig) => {
    const nextCity: CityConfig = { ...city, isActive: !city.isActive };
    setCities((prev) => prev.map((c) => (c.id === city.id ? nextCity : c)));
    setSavingGeoId(city.id);
    setGeoSavedNotice(false);
    try {
      await saveCityConfigAdmin(actor, nextCity);
      setGeoSavedNotice(true);
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Failed to update city');
    } finally {
      setSavingGeoId(null);
    }
  };

  const handleSaveZone = async (zone: ZoneConfig) => {
    setSavingGeoId(zone.id);
    setGeoSavedNotice(false);
    try {
      await saveZoneConfigAdmin(actor, {
        ...zone,
        deliveryFee: zone.deliveryFeeIqd,
      });
      setGeoSavedNotice(true);
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Failed to update zone');
    } finally {
      setSavingGeoId(null);
    }
  };

  const handleSavePushConfig = async (override?: OneSignalPushConfig) => {
    const target = override ?? pushConfig;
    setPushError(null);
    setPushSavedNotice(false);
    setPushSaving(true);
    try {
      await saveOneSignalConfigAdmin(actor, target);
      setPushSavedNotice(true);
    } catch (err) {
      setPushError(err instanceof Error ? err.message : 'Failed to save OneSignal settings');
    } finally {
      setPushSaving(false);
    }
  };

  const handlePreviewLocalNotification = async () => {
    setTestError(null);
    setTestSuccess(null);

    if (typeof window === 'undefined' || !('Notification' in window)) {
      setTestError(t.settings.oneSignalTestLocalUnsupported);
      return;
    }

    setTestLocalSending(true);
    try {
      let permission = Notification.permission;
      if (permission === 'default') {
        permission = await Notification.requestPermission();
      }
      if (permission !== 'granted') {
        setTestError(t.settings.oneSignalTestLocalDenied);
        return;
      }

      const preview = buildDepartmentDeliveredMessage({
        departmentId: testDepartment,
        lang: language,
        orderId: 'SM-1042',
        savings: 2500,
      });

      const sent = await sendOrderDeliveredSwNotification(
        {
          orderId: 'SM-1042',
          lang: language,
          departmentId: testDepartment,
          savings: 2500,
          url: '/?tab=orders&delivered=SM-1042',
        },
        {
          title: preview.title,
          body: preview.body,
          tag: `test-delivered-${testDepartment}`,
        }
      );

      if (sent) {
        setTestSuccess(t.settings.oneSignalTestLocalSent);
      } else {
        setTestError(t.settings.oneSignalTestLocalUnsupported);
      }
    } catch (err) {
      setTestError(err instanceof Error ? err.message : 'Preview failed');
    } finally {
      setTestLocalSending(false);
    }
  };

  const handleSendTestPush = async () => {
    setTestError(null);
    setTestSuccess(null);

    const hasInlineCreds = Boolean(
      pushConfig.appId.trim() && pushConfig.restApiKey.trim()
    );
    if (!hasInlineCreds && !backendHealth?.envConfigured) {
      setTestError(t.settings.oneSignalNotConfiguredError);
      return;
    }

    const resolved = resolveTargetUidFromInput(testTarget, users);
    if (!resolved.uid) {
      setTestError(t.settings.oneSignalTestTargetError);
      return;
    }

    setTestSending(true);
    try {
      const targetLang = resolved.matchedUser?.language ?? language;
      const result = await sendTestPushAdmin({
        config: pushConfig,
        externalUserId: resolved.uid,
        subscriptionId: resolved.matchedUser?.onesignalSubscriptionId ?? null,
        language: targetLang,
        departmentId: testDepartment,
      });
      if (result.ok) {
        setTestSuccess(t.settings.oneSignalTestSent);
      } else {
        setTestError(result.message || 'OneSignal push failed');
      }
    } catch (err) {
      setTestError(err instanceof Error ? err.message : 'Test push failed');
    } finally {
      setTestSending(false);
    }
  };

  const testDeptOptions: Array<{ id: OrderDepartmentId; label: string }> = [
    { id: 'grocery', label: t.settings.testDeptGrocery },
    { id: 'food-restaurants', label: t.settings.testDeptFood },
    { id: 'clothes', label: t.settings.testDeptClothes },
    { id: 'cosmetics', label: t.settings.testDeptCosmetics },
    { id: 'home', label: t.settings.testDeptHome },
    { id: 'electronics', label: t.settings.testDeptElectronics },
    { id: 'mixed', label: t.settings.testDeptMixed },
  ];

  const liveDeliveredPreview = buildDepartmentDeliveredMessage({
    departmentId: testDepartment,
    lang: language,
    orderId: 'SM-1042',
    savings: 2500,
  });

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-[#141A15]">{t.settings.title}</h2>
        <p className="mt-1 text-sm text-[#5B665D]">{t.settings.subtitle}</p>
      </div>

      {/* Prominent Store Open / Closed Toggle */}
      <section className="rounded-xl border border-[#E4E7E2] bg-white p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div
              className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border ${
                draft.isStoreOpen
                  ? 'border-[#B9E2CB] bg-[#EBF7F0] text-[#15663C]'
                  : 'border-[#F2C3C1] bg-[#FDF1F0] text-[#B42318]'
              }`}
            >
              <Power className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-[#141A15]">
                {t.settings.storeStatusTitle}
              </h3>
              <p
                className={`mt-0.5 text-sm font-medium ${
                  draft.isStoreOpen ? 'text-[#15663C]' : 'text-[#B42318]'
                }`}
              >
                {draft.isStoreOpen ? t.settings.storeOpen : t.settings.storeClosed}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={() => void handleToggleOpen()}
            role="switch"
            aria-checked={draft.isStoreOpen}
            className={`inline-flex min-h-[48px] items-center justify-center gap-3 rounded-xl px-5 py-2.5 text-sm font-semibold transition-colors ${
              draft.isStoreOpen
                ? 'bg-[#15663C] text-white hover:bg-[#115331]'
                : 'bg-[#B42318] text-white hover:bg-[#911C13]'
            }`}
          >
            <span
              className={`inline-flex h-6 w-11 items-center rounded-full bg-white/25 p-0.5 transition-all ${
                draft.isStoreOpen ? 'justify-end' : 'justify-start'
              }`}
            >
              <span className="h-5 w-5 rounded-full bg-white shadow-sm" />
            </span>
            <span>
              {draft.isStoreOpen ? t.settings.storeOpen : t.settings.storeClosed}
            </span>
          </button>
        </div>
      </section>

      {/* Low-Bandwidth Mode Toggle (Instant 0ms SVGs Only for Categories) */}
      <section className="rounded-xl border border-[#E4E7E2] bg-white p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div
              className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border ${
                draft.lowBandwidthCategorySvgOnly
                  ? 'border-[#B9E2CB] bg-[#EBF7F0] text-[#15663C]'
                  : 'border-[#E4E7E2] bg-[#F8FAF8] text-[#5B665D]'
              }`}
            >
              <Zap className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-[#141A15]">
                {t.settings.lowBandwidthTitle}
              </h3>
              <p className="mt-0.5 text-xs leading-relaxed text-[#5B665D] sm:text-sm">
                {t.settings.lowBandwidthDesc}
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="low-bandwidth-toggle"
            disabled={saving}
            onClick={() => void handleToggleLowBandwidth()}
            role="switch"
            aria-checked={Boolean(draft.lowBandwidthCategorySvgOnly)}
            className={`inline-flex min-h-[48px] shrink-0 items-center justify-center gap-3 rounded-xl px-5 py-2.5 text-sm font-semibold transition-colors ${
              draft.lowBandwidthCategorySvgOnly
                ? 'bg-[#15663C] text-white hover:bg-[#115331]'
                : 'border border-[#D4DAD2] bg-[#F8FAF8] text-[#3C463E] hover:bg-[#EEF2EE]'
            }`}
          >
            <span
              className={`inline-flex h-6 w-11 items-center rounded-full p-0.5 transition-all ${
                draft.lowBandwidthCategorySvgOnly
                  ? 'justify-end bg-white/25'
                  : 'justify-start bg-[#CBD5E1]'
              }`}
            >
              <span className="h-5 w-5 rounded-full bg-white shadow-sm" />
            </span>
            <span>
              {draft.lowBandwidthCategorySvgOnly
                ? t.settings.lowBandwidthOn
                : t.settings.lowBandwidthOff}
            </span>
          </button>
        </div>
      </section>

      {/* Main Departments Active / Hidden Toggles on Radial Launch Hub */}
      <section
        data-testid="departments-visibility-card"
        className="space-y-4 rounded-xl border border-[#E4E7E2] bg-white p-5"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#B9E2CB] bg-[#EBF7F0] text-[#15663C]">
              <LayoutGrid className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-[#141A15]">
                {language === 'ku'
                  ? 'بەشە سەرەکییەکانی هەب (چالاک / شاراوە)'
                  : language === 'ar'
                    ? 'الأقسام الرئيسية في الشاشة الافتتاحية (مفعّل / مخفي)'
                    : 'Main Hub Departments (Active / Hidden)'}
              </h3>
              <p className="mt-0.5 text-xs leading-relaxed text-[#5B665D] sm:text-sm">
                {language === 'ku'
                  ? 'هەر کاتێک بتەوێت دەتوانیت بەشە نوێیەکان چالاک بکەیت یان بیشاریتەوە — سوپەرمارکێت هەمیشە چالاکە.'
                  : language === 'ar'
                    ? 'فعّل أو أخفِ الأقسام الخمسة الجديدة في أي وقت — السوبرماركت يبقى مفعلاً دائماً.'
                    : 'Toggle any of the 5 additional storefront departments active or hidden on the Radial Launch Hub — Grocery always stays live.'}
              </p>
            </div>
          </div>
          {deptSavedNotice && (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-[#EBF7F0] px-2.5 py-1 text-xs font-semibold text-[#15663C]">
              <CheckCircle2 className="h-3.5 w-3.5" />
              {t.common.saved}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {DEFAULT_DEPARTMENTS_META.filter((d) => d.id !== 'grocery').map(
            (dept) => {
              const isActive = deptOverrides[dept.id]?.isActive !== false;
              const isBusy = deptSavingId === dept.id;
              return (
                <div
                  key={dept.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[#E4E7E2] bg-[#FAFBF9] px-3.5 py-2.5"
                >
                  <span className="truncate text-sm font-semibold text-[#141A15]">
                    {getDepartmentLabel(dept, language)}
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={isActive}
                    data-testid={`dept-toggle-${dept.id}`}
                    disabled={isBusy}
                    onClick={() => void handleToggleDepartmentActive(dept.id)}
                    className={`inline-flex min-h-[38px] shrink-0 items-center gap-2 rounded-lg px-3 text-xs font-bold transition-colors ${
                      isActive
                        ? 'bg-[#15663C] text-white hover:bg-[#115331]'
                        : 'border border-[#D4DAD2] bg-white text-[#5B665D] hover:bg-[#F3F5F2]'
                    }`}
                  >
                    {isBusy ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : isActive ? (
                      language === 'ku'
                        ? 'چالاک'
                        : language === 'ar'
                          ? 'مفعّل'
                          : 'Active'
                    ) : language === 'ku' ? (
                      'شاراوە'
                    ) : language === 'ar' ? (
                      'مخفي'
                    ) : (
                      'Hidden'
                    )}
                  </button>
                </div>
              );
            }
          )}
        </div>
      </section>

      {/* Main Operational Settings Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleSave();
        }}
        className="space-y-5 rounded-xl border border-[#E4E7E2] bg-white p-5"
      >
        {errorText && (
          <div className="flex items-start gap-2.5 rounded-lg border border-[#F2C3C1] bg-[#FDF1F0] p-3 text-sm text-[#B42318]">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{errorText}</span>
          </div>
        )}
        {savedNotice && (
          <div className="flex items-center gap-2 rounded-lg border border-[#B9E2CB] bg-[#EBF7F0] p-3 text-sm font-medium text-[#15663C]">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{t.common.saved}</span>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#3C463E]">
              {t.settings.storeName}
            </label>
            <input
              type="text"
              required
              value={draft.storeName}
              onChange={(e) => setDraft({ ...draft, storeName: e.target.value })}
              className="min-h-[48px] w-full rounded-lg border border-[#D4DAD2] bg-white px-3.5 text-sm text-[#141A15] focus:border-[#15663C] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#3C463E]">
              {t.settings.whatsappPhone}
            </label>
            <input
              type="tel"
              dir="ltr"
              required
              placeholder="9647507442404"
              value={draft.whatsappPhone}
              onChange={(e) =>
                setDraft({ ...draft, whatsappPhone: e.target.value })
              }
              className="min-h-[48px] w-full rounded-lg border border-[#D4DAD2] bg-white px-3.5 text-start font-mono text-sm tabular-nums text-[#141A15] focus:border-[#15663C] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#3C463E]">
              {t.settings.deliveryFee}
            </label>
            <input
              type="number"
              min={0}
              step={250}
              required
              value={draft.deliveryFee}
              onChange={(e) =>
                setDraft({ ...draft, deliveryFee: Number(e.target.value) })
              }
              className="min-h-[48px] w-full rounded-lg border border-[#D4DAD2] bg-white px-3.5 text-sm tabular-nums text-[#141A15] focus:border-[#15663C] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#3C463E]">
              {t.settings.minimumOrder}
            </label>
            <input
              type="number"
              min={0}
              step={250}
              required
              value={draft.minimumOrder}
              onChange={(e) =>
                setDraft({ ...draft, minimumOrder: Number(e.target.value) })
              }
              className="min-h-[48px] w-full rounded-lg border border-[#D4DAD2] bg-white px-3.5 text-sm tabular-nums text-[#141A15] focus:border-[#15663C] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#3C463E]">
              {t.settings.maxOrdersPerHour}
            </label>
            <input
              type="number"
              min={0}
              max={50}
              required
              value={draft.maxOrdersPerHour}
              onChange={(e) => {
                const raw = e.target.value;
                setDraft({
                  ...draft,
                  maxOrdersPerHour: raw === '' ? 0 : Number(raw),
                });
              }}
              className="min-h-[48px] w-full rounded-lg border border-[#D4DAD2] bg-white px-3.5 text-sm tabular-nums text-[#141A15] focus:border-[#15663C] focus:outline-none"
            />
            <p className="mt-1 text-xs text-[#5B665D]">
              {t.settings.maxOrdersPerHourHint}
            </p>
          </div>
        </div>

        <div className="border-t border-[#ECEFE9] pt-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#3C463E]">
                {t.settings.deliveryHoursKu}
              </label>
              <input
                type="text"
                dir="rtl"
                required
                value={draft.deliveryHoursText.ku}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    deliveryHoursText: {
                      ...draft.deliveryHoursText,
                      ku: e.target.value,
                    },
                  })
                }
                className="min-h-[48px] w-full rounded-lg border border-[#D4DAD2] bg-white px-3.5 text-sm text-[#141A15] focus:border-[#15663C] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#3C463E]">
                {t.settings.deliveryHoursAr}
              </label>
              <input
                type="text"
                dir="rtl"
                required
                value={draft.deliveryHoursText.ar}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    deliveryHoursText: {
                      ...draft.deliveryHoursText,
                      ar: e.target.value,
                    },
                  })
                }
                className="min-h-[48px] w-full rounded-lg border border-[#D4DAD2] bg-white px-3.5 text-sm text-[#141A15] focus:border-[#15663C] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#3C463E]">
                {t.settings.deliveryHoursEn}
              </label>
              <input
                type="text"
                dir="ltr"
                required
                value={draft.deliveryHoursText.en}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    deliveryHoursText: {
                      ...draft.deliveryHoursText,
                      en: e.target.value,
                    },
                  })
                }
                className="min-h-[48px] w-full rounded-lg border border-[#D4DAD2] bg-white px-3.5 text-sm text-[#141A15] focus:border-[#15663C] focus:outline-none"
              />
            </div>
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex min-h-[48px] items-center gap-2 rounded-lg bg-[#15663C] px-6 text-sm font-semibold text-white hover:bg-[#115331] disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            <span>{saving ? t.common.saving : t.common.save}</span>
          </button>
        </div>
      </form>

      {/* Mobile Push (OneSignal · Median APK) Settings Card */}
      <section
        data-testid="onesignal-settings-card"
        className="space-y-5 rounded-xl border border-[#E4E7E2] bg-white p-5"
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3">
            <div
              className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border ${
                pushConfig.enabled
                  ? 'border-[#B9E2CB] bg-[#EBF7F0] text-[#15663C]'
                  : 'border-[#E4E7E2] bg-[#F8FAF8] text-[#5B665D]'
              }`}
            >
              <BellRing className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-[#141A15]">
                {t.settings.mobilePushTitle}
              </h3>
              <p className="mt-0.5 text-xs leading-relaxed text-[#5B665D] sm:text-sm">
                {t.settings.mobilePushSubtitle}
              </p>
              <div
                data-testid="push-backend-health"
                className="mt-2 flex flex-wrap items-center gap-2 text-xs font-semibold"
              >
                <span
                  className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 ${
                    backendHealth === null
                      ? 'bg-[#F3F5F2] text-[#5B665D]'
                      : backendHealth.ok
                        ? 'bg-[#EBF7F0] text-[#115532]'
                        : 'bg-[#FDF1F0] text-[#B42318]'
                  }`}
                >
                  <span
                    className={`h-2 w-2 rounded-full ${
                      backendHealth === null
                        ? 'bg-[#94A3B8]'
                        : backendHealth.ok
                          ? 'bg-[#16A34A]'
                          : 'bg-[#DC2626]'
                    }`}
                    aria-hidden="true"
                  />
                  <span>
                    {backendHealth === null
                      ? t.settings.pushBackendChecking
                      : backendHealth.ok
                        ? t.settings.pushBackendOnline
                        : t.settings.pushBackendOffline}
                  </span>
                </span>
                {backendHealth?.envConfigured && (
                  <span className="rounded-md bg-[#EEF6FF] px-2 py-0.5 text-[#1D4ED8]">
                    {t.settings.pushBackendEnvReady}
                  </span>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            data-testid="onesignal-auto-push-toggle"
            disabled={pushSaving || pushLoading}
            onClick={() => {
              const next = { ...pushConfig, enabled: !pushConfig.enabled };
              setPushConfig(next);
              void handleSavePushConfig(next);
            }}
            role="switch"
            aria-checked={pushConfig.enabled}
            className={`inline-flex min-h-[48px] shrink-0 items-center justify-center gap-3 rounded-xl px-5 py-2.5 text-sm font-semibold transition-colors ${
              pushConfig.enabled
                ? 'bg-[#15663C] text-white hover:bg-[#115331]'
                : 'border border-[#D4DAD2] bg-[#F8FAF8] text-[#3C463E] hover:bg-[#EEF2EE]'
            }`}
          >
            <span
              className={`inline-flex h-6 w-11 items-center rounded-full p-0.5 transition-all ${
                pushConfig.enabled
                  ? 'justify-end bg-white/25'
                  : 'justify-start bg-[#CBD5E1]'
              }`}
            >
              <span className="h-5 w-5 rounded-full bg-white shadow-sm" />
            </span>
            <span>
              {pushConfig.enabled
                ? t.settings.oneSignalAutoPushOn
                : t.settings.oneSignalAutoPushOff}
            </span>
          </button>
        </div>

        {pushError && (
          <div className="flex items-start gap-2.5 rounded-lg border border-[#F2C3C1] bg-[#FDF1F0] p-3 text-sm text-[#B42318]">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{pushError}</span>
          </div>
        )}
        {pushSavedNotice && (
          <div className="flex items-center gap-2 rounded-lg border border-[#B9E2CB] bg-[#EBF7F0] p-3 text-sm font-medium text-[#15663C]">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{t.settings.oneSignalSavedToast}</span>
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSavePushConfig();
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label
                htmlFor="onesignal-app-id"
                className="mb-1.5 block text-xs font-semibold text-[#3C463E]"
              >
                {t.settings.oneSignalAppIdLabel}
              </label>
              <input
                id="onesignal-app-id"
                type="text"
                dir="ltr"
                disabled={pushLoading}
                placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
                value={pushConfig.appId}
                onChange={(e) => {
                  setPushConfig({ ...pushConfig, appId: e.target.value });
                  setPushSavedNotice(false);
                }}
                className="min-h-[48px] w-full rounded-lg border border-[#D4DAD2] bg-white px-3.5 font-mono text-sm text-[#141A15] focus:border-[#15663C] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="onesignal-rest-key"
                className="mb-1.5 block text-xs font-semibold text-[#3C463E]"
              >
                {t.settings.oneSignalApiKeyLabel}
              </label>
              <div className="relative">
                <input
                  id="onesignal-rest-key"
                  type={showApiKey ? 'text' : 'password'}
                  dir="ltr"
                  disabled={pushLoading}
                  autoComplete="off"
                  placeholder="os_v2_app_…"
                  value={pushConfig.restApiKey}
                  onChange={(e) => {
                    setPushConfig({ ...pushConfig, restApiKey: e.target.value });
                    setPushSavedNotice(false);
                  }}
                  className="min-h-[48px] w-full rounded-lg border border-[#D4DAD2] bg-white ps-3.5 pe-12 font-mono text-sm text-[#141A15] focus:border-[#15663C] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowApiKey((prev) => !prev)}
                  aria-label={showApiKey ? t.settings.hideKey : t.settings.showKey}
                  className="absolute end-1.5 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-[#5B665D] hover:bg-[#F3F5F2]"
                >
                  {showApiKey ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-medium text-[#5B665D]">
              {t.settings.oneSignalAutoPushLabel}
            </span>
            <button
              type="submit"
              disabled={pushSaving || pushLoading}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-lg bg-[#15663C] px-5 text-sm font-semibold text-white hover:bg-[#115331] disabled:opacity-60"
            >
              {pushSaving ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Save className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{pushSaving ? t.common.saving : t.settings.oneSignalSaveBtn}</span>
            </button>
          </div>
        </form>

        {/* Test Delivered Notification */}
        <div className="space-y-4 border-t border-[#ECEFE9] pt-4">
          <div>
            <h4 className="text-sm font-semibold text-[#141A15]">
              {t.settings.oneSignalTestTitle}
            </h4>
            <p className="mt-0.5 text-xs text-[#5B665D]">
              {t.settings.oneSignalTestHint}
            </p>
          </div>

          {testError && (
            <div className="flex items-start gap-2 rounded-lg border border-[#F2C3C1] bg-[#FDF1F0] p-3 text-xs font-medium text-[#B42318]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{testError}</span>
            </div>
          )}
          {testSuccess && (
            <div className="flex items-center gap-2 rounded-lg border border-[#B9E2CB] bg-[#EBF7F0] p-3 text-xs font-semibold text-[#15663C]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{testSuccess}</span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,220px)_1fr]">
            <div>
              <label
                htmlFor="test-notif-department"
                className="mb-1.5 block text-xs font-semibold text-[#3C463E]"
              >
                {t.settings.oneSignalTestDepartmentLabel}
              </label>
              <select
                id="test-notif-department"
                data-testid="test-notif-department-select"
                value={testDepartment}
                onChange={(e) => {
                  setTestDepartment(e.target.value as OrderDepartmentId);
                  setTestError(null);
                  setTestSuccess(null);
                }}
                className="min-h-[48px] w-full rounded-lg border border-[#D4DAD2] bg-white px-3 text-sm font-semibold text-[#141A15] focus:border-[#15663C] focus:outline-none"
              >
                {testDeptOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div
              data-testid="test-notif-preview"
              dir={liveDeliveredPreview.dir}
              className="rounded-xl border border-[#DCE6DF] bg-[#F7FBF8] px-4 py-3 text-start"
            >
              <p className="text-[11px] font-bold uppercase tracking-wide text-[#3C664D]">
                {t.settings.oneSignalTestPreviewLabel}
              </p>
              <p className="mt-1 font-display text-sm font-bold text-[#141A15]">
                {liveDeliveredPreview.title}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[#3B443D]">
                {liveDeliveredPreview.body}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              data-testid="test-notif-local-sw-btn"
              disabled={testLocalSending}
              onClick={() => void handlePreviewLocalNotification()}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[#15663C] px-4 text-xs font-semibold text-white hover:bg-[#115331] disabled:opacity-60"
            >
              {testLocalSending ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <BellRing className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{t.settings.oneSignalTestLocalBtn}</span>
            </button>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row">
            <input
              type="text"
              dir="ltr"
              list="onesignal-customer-targets"
              value={testTarget}
              onChange={(e) => {
                setTestTarget(e.target.value);
                setTestError(null);
                setTestSuccess(null);
              }}
              placeholder={t.settings.oneSignalTestPlaceholder}
              className="min-h-[48px] flex-1 rounded-lg border border-[#D4DAD2] bg-white px-3.5 text-start font-mono text-sm text-[#141A15] focus:border-[#15663C] focus:outline-none"
            />
            <datalist id="onesignal-customer-targets">
              {users.slice(0, 50).map((u) => (
                <option
                  key={u.uid}
                  value={u.phoneDisplay || u.uid}
                  label={`${u.fullName} · ${u.uid.slice(0, 10)}`}
                />
              ))}
            </datalist>
            <button
              type="button"
              data-testid="onesignal-send-test-btn"
              disabled={testSending || !testTarget.trim()}
              onClick={() => void handleSendTestPush()}
              className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-lg border border-[#15663C] bg-[#EFF6F2] px-5 text-sm font-semibold text-[#15663C] hover:bg-[#DCF0E4] disabled:opacity-50"
            >
              {testSending ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Send className="h-4 w-4" aria-hidden="true" />
              )}
              <span>
                {testSending
                  ? t.settings.oneSignalTestSending
                  : t.settings.oneSignalTestBtn}
              </span>
            </button>
          </div>
        </div>
      </section>

      {/* First-Time Onboarding Video & SMS OTP Controls (settings/app) */}
      <section
        data-testid="onboarding-app-settings-card"
        className="space-y-4 rounded-xl border border-[#E4E7E2] bg-white p-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#B9E2CB] bg-[#EBF7F0] text-[#15663C]">
              <Video className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-[#141A15]">
                First-Time Onboarding &amp; Install Guide Video
              </h3>
              <p className="mt-0.5 text-xs text-[#5B665D]">
                Configure the 16:9 &ldquo;How to Install App&rdquo; tutorial video URL (YouTube or direct MP4) and toggle optional Firebase SMS OTP verification.
              </p>
            </div>
          </div>
          {onboardingSavedNotice && (
            <span className="inline-flex items-center gap-1 rounded-md bg-[#EBF7F0] px-2.5 py-1 text-xs font-semibold text-[#15663C]">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              {t.common.saved}
            </span>
          )}
        </div>

        <div className="space-y-3">
          <div>
            <label
              htmlFor="admin-onboarding-video-url"
              className="mb-1 block text-xs font-semibold text-[#3C463E]"
            >
              Onboarding Install Video URL
            </label>
            <input
              id="admin-onboarding-video-url"
              data-testid="admin-onboarding-video-url"
              type="url"
              dir="ltr"
              value={onboardingSettings.installVideoUrl}
              onChange={(e) => {
                setOnboardingSettings((prev) => ({
                  ...prev,
                  installVideoUrl: e.target.value,
                }));
                setOnboardingSavedNotice(false);
              }}
              placeholder="https://www.youtube.com/watch?v=... or https://.../install-guide.mp4"
              className="min-h-[46px] w-full rounded-lg border border-[#D4DAD2] bg-white px-3.5 text-start text-sm text-[#141A15] focus:border-[#15663C] focus:outline-none"
            />
            <p className="mt-1 text-[11px] text-[#616B63]">
              Leave blank to show the branded &ldquo;Install Guide Video Coming Soon&rdquo; card with 2-step iPhone Safari &amp; Android Chrome instructions.
            </p>
          </div>

          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-[#E4E7E2] bg-[#FAFBF9] px-4 py-3">
            <div>
              <p className="text-sm font-semibold text-[#141A15]">
                Require SMS OTP Verification on Onboarding
              </p>
              <p className="text-xs text-[#5B665D]">
                Off by default so test/pilot customers can complete onboarding immediately without SMS billing.
              </p>
            </div>
            <input
              type="checkbox"
              data-testid="admin-require-sms-otp-toggle"
              checked={onboardingSettings.requireSmsOtp}
              onChange={(e) => {
                setOnboardingSettings((prev) => ({
                  ...prev,
                  requireSmsOtp: e.target.checked,
                }));
                setOnboardingSavedNotice(false);
              }}
              className="h-5 w-5 shrink-0 rounded accent-[#15663C]"
            />
          </label>
        </div>

        {onboardingError && (
          <p className="flex items-center gap-1.5 text-xs font-semibold text-[#B42318]">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{onboardingError}</span>
          </p>
        )}

        <div className="flex justify-end">
          <button
            type="button"
            data-testid="save-onboarding-settings-btn"
            disabled={savingOnboarding}
            onClick={() => void handleSaveOnboardingSettings()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#15663C] px-5 text-sm font-semibold text-white hover:bg-[#115331] disabled:opacity-60"
          >
            <Save className="h-4 w-4" aria-hidden="true" />
            <span>{savingOnboarding ? t.common.saving : t.common.save}</span>
          </button>
        </div>
      </section>

      {/* Cash Bank & Reward Rules Editor (settings/rewardRules) */}
      <section
        data-testid="reward-rules-settings-card"
        className="space-y-4 rounded-xl border border-[#E4E7E2] bg-white p-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#B9E2CB] bg-[#EBF7F0] text-[#15663C]">
              <Wallet className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-[#141A15]">
                Cash Bank &amp; Reward Rules
              </h3>
              <p className="mt-0.5 text-xs text-[#5B665D]">
                Configure spendable Cash Bank cashback, 3-tier cart goals, 3-order streaks, referrals, and the 25% gross-margin guardrail.
              </p>
            </div>
          </div>
          {rewardsSavedNotice && (
            <span className="inline-flex items-center gap-1 rounded-md bg-[#EBF7F0] px-2.5 py-1 text-xs font-semibold text-[#15663C]">
              <CheckCircle2 className="h-3.5 w-3.5" />
              {t.common.saved}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#3C463E]">
              Base Cashback (%)
            </label>
            <input
              type="number"
              min={0}
              max={15}
              step={0.5}
              value={rewardRules.cashbackPercent}
              onChange={(e) =>
                setRewardRules({ ...rewardRules, cashbackPercent: Number(e.target.value) })
              }
              className="min-h-[44px] w-full rounded-lg border border-[#D4DAD2] px-3 text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#3C463E]">
              Min Order to Earn / Redeem (IQD)
            </label>
            <input
              type="number"
              min={1000}
              step={1000}
              value={rewardRules.minOrderToEarn}
              onChange={(e) =>
                setRewardRules({ ...rewardRules, minOrderToEarn: Number(e.target.value) })
              }
              className="min-h-[44px] w-full rounded-lg border border-[#D4DAD2] px-3 text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#3C463E]">
              Max Wallet Redeem (% of subtotal)
            </label>
            <input
              type="number"
              min={5}
              max={50}
              step={5}
              value={rewardRules.maxRedeemPercent}
              onChange={(e) =>
                setRewardRules({ ...rewardRules, maxRedeemPercent: Number(e.target.value) })
              }
              className="min-h-[44px] w-full rounded-lg border border-[#D4DAD2] px-3 text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#3C463E]">
              Tier 2 Free Delivery Threshold (IQD)
            </label>
            <input
              type="number"
              min={5000}
              step={1000}
              value={rewardRules.freeDeliveryThresholdIqd}
              onChange={(e) =>
                setRewardRules({
                  ...rewardRules,
                  freeDeliveryThresholdIqd: Number(e.target.value),
                })
              }
              className="min-h-[44px] w-full rounded-lg border border-[#D4DAD2] px-3 text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#3C463E]">
              Tier 3 Bonus Threshold (IQD)
            </label>
            <input
              type="number"
              min={10000}
              step={1000}
              value={rewardRules.bonusCashBankThresholdIqd}
              onChange={(e) =>
                setRewardRules({
                  ...rewardRules,
                  bonusCashBankThresholdIqd: Number(e.target.value),
                })
              }
              className="min-h-[44px] w-full rounded-lg border border-[#D4DAD2] px-3 text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#3C463E]">
              Tier 3 Bonus Reward (IQD)
            </label>
            <input
              type="number"
              min={0}
              step={250}
              value={rewardRules.bonusCashBankRewardIqd}
              onChange={(e) =>
                setRewardRules({
                  ...rewardRules,
                  bonusCashBankRewardIqd: Number(e.target.value),
                })
              }
              className="min-h-[44px] w-full rounded-lg border border-[#D4DAD2] px-3 text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#3C463E]">
              3-Order Streak Bonus (IQD / {rewardRules.streakWindowDays}d)
            </label>
            <input
              type="number"
              min={0}
              step={250}
              value={rewardRules.streakRewardIqd}
              onChange={(e) =>
                setRewardRules({ ...rewardRules, streakRewardIqd: Number(e.target.value) })
              }
              className="min-h-[44px] w-full rounded-lg border border-[#D4DAD2] px-3 text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#3C463E]">
              Referral Bonus (IQD each)
            </label>
            <input
              type="number"
              min={0}
              step={250}
              value={rewardRules.referralRewardIqd}
              onChange={(e) =>
                setRewardRules({ ...rewardRules, referralRewardIqd: Number(e.target.value) })
              }
              className="min-h-[44px] w-full rounded-lg border border-[#D4DAD2] px-3 text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#3C463E]">
              Max Reward Share of Margin (%)
            </label>
            <input
              type="number"
              min={5}
              max={50}
              step={1}
              value={Math.round(rewardRules.maxRewardShareOfMargin * 100)}
              onChange={(e) =>
                setRewardRules({
                  ...rewardRules,
                  maxRewardShareOfMargin: Math.max(0.05, Math.min(0.5, Number(e.target.value) / 100)),
                })
              }
              className="min-h-[44px] w-full rounded-lg border border-[#D4DAD2] px-3 text-sm tabular-nums"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            disabled={savingRewards}
            onClick={() => void handleSaveRewardRules()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#15663C] px-5 text-sm font-semibold text-white hover:bg-[#115331] disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            <span>{savingRewards ? t.common.saving : t.common.save}</span>
          </button>
        </div>
      </section>

      {/* Multi-City & Delivery Zones Management */}
      <section
        data-testid="cities-zones-settings-card"
        className="space-y-4 rounded-xl border border-[#E4E7E2] bg-white p-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#B9E2CB] bg-[#EBF7F0] text-[#15663C]">
              <Globe className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-[#141A15]">
                Cities &amp; Delivery Zones
              </h3>
              <p className="mt-0.5 text-xs text-[#5B665D]">
                Launch new cities across Iraq and tune per-zone delivery fees &amp; ETA promises.
              </p>
            </div>
          </div>
          {geoSavedNotice && (
            <span className="inline-flex items-center gap-1 rounded-md bg-[#EBF7F0] px-2.5 py-1 text-xs font-semibold text-[#15663C]">
              <CheckCircle2 className="h-3.5 w-3.5" />
              {t.common.saved}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {cities.map((city) => (
            <div
              key={city.id}
              className="flex items-center justify-between gap-3 rounded-xl border border-[#E4E7E2] bg-[#FAFBF9] px-3.5 py-2.5"
            >
              <div>
                <p className="text-sm font-semibold text-[#141A15]">
                  {city.nameEn} · {city.nameKu}
                </p>
                <p className="text-[11px] text-[#5B665D]">{city.currency}</p>
              </div>
              <button
                type="button"
                disabled={savingGeoId === city.id}
                onClick={() => void handleToggleCityActive(city)}
                className={`min-h-[38px] rounded-lg px-3 text-xs font-bold ${
                  city.isActive
                    ? 'bg-[#15663C] text-white'
                    : 'border border-[#D4DAD2] bg-white text-[#5B665D]'
                }`}
              >
                {city.isActive ? 'Active' : 'Coming Soon'}
              </button>
            </div>
          ))}
        </div>

        <div className="space-y-2 border-t border-[#ECEFE9] pt-3">
          {zones.map((zone) => (
            <div
              key={zone.id}
              className="grid grid-cols-1 items-center gap-2 rounded-xl border border-[#E4E7E2] bg-[#FAFBF9] p-3 sm:grid-cols-[1fr_110px_90px_auto]"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-[#141A15]">
                  {zone.nameEn} ({zone.nameKu})
                </p>
                <p className="text-[11px] text-[#5B665D]">{zone.cityId}</p>
              </div>
              <input
                type="number"
                min={0}
                step={250}
                aria-label={`${zone.nameEn} delivery fee`}
                value={zone.deliveryFeeIqd}
                onChange={(e) => {
                  const nextFee = Math.max(0, Number(e.target.value));
                  setZones((prev) =>
                    prev.map((z) =>
                      z.id === zone.id
                        ? { ...z, deliveryFeeIqd: nextFee, deliveryFee: nextFee }
                        : z
                    )
                  );
                }}
                className="min-h-[40px] rounded-lg border border-[#D4DAD2] bg-white px-2.5 text-xs font-semibold tabular-nums"
              />
              <input
                type="number"
                min={10}
                max={180}
                step={5}
                aria-label={`${zone.nameEn} ETA minutes`}
                value={zone.etaMinutes}
                onChange={(e) => {
                  const nextEta = Math.max(10, Number(e.target.value));
                  setZones((prev) =>
                    prev.map((z) => (z.id === zone.id ? { ...z, etaMinutes: nextEta } : z))
                  );
                }}
                className="min-h-[40px] rounded-lg border border-[#D4DAD2] bg-white px-2.5 text-xs font-semibold tabular-nums"
              />
              <button
                type="button"
                disabled={savingGeoId === zone.id}
                onClick={() => void handleSaveZone(zone)}
                className="min-h-[40px] rounded-lg border border-[#15663C] bg-white px-3 text-xs font-bold text-[#15663C] hover:bg-[#EFF6F2]"
              >
                {savingGeoId === zone.id ? '…' : t.common.save}
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Owner Security & Admin Password Card */}
      <section
        data-testid="owner-security-card"
        className="rounded-2xl border border-[#DCE5DE] bg-white p-5 shadow-xs"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-black text-[#141A15]">
              {language === 'ku'
                ? 'ئاسایشی خاوەن و وشەی نهێنی /admin'
                : language === 'ar'
                  ? 'أمان المالك وكلمة مرور /admin'
                  : 'Owner Security & /admin Password'}
            </h3>
            <p className="mt-1 text-xs font-medium text-[#5B665D]">
              {language === 'ku'
                ? 'ناوی بەکارهێنەر و وشەی نهێنی قفڵی خاوەن لە Firestore دەگۆڕێت (بە هاشکراوی SHA-256).'
                : language === 'ar'
                  ? 'تحديث اسم مستخدم وكلمة مرور قفل المالك في Firestore (مشفر بـ SHA-256).'
                  : 'Update the Owner-Only lock username and password stored hashed in Firestore (adminConfig/ownerAuthSecret).'}
            </p>
          </div>
        </div>

        <form onSubmit={handleSaveOwnerSecurity} className="mt-4 grid gap-3 sm:grid-cols-3">
          <div>
            <label className="block text-xs font-bold text-[#3C463E]">
              Owner Username
            </label>
            <input
              type="text"
              dir="ltr"
              required
              value={ownerUsername}
              onChange={(e) => setOwnerUsername(e.target.value)}
              className="mt-1 min-h-[44px] w-full rounded-xl border border-[#D4DAD2] px-3 font-mono text-sm font-bold"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#3C463E]">
              New Owner Password
            </label>
            <input
              type="password"
              dir="ltr"
              required
              minLength={6}
              value={newOwnerPassword}
              onChange={(e) => setNewOwnerPassword(e.target.value)}
              placeholder="Min 6 characters"
              className="mt-1 min-h-[44px] w-full rounded-xl border border-[#D4DAD2] px-3 text-sm font-semibold"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#3C463E]">
              Confirm New Password
            </label>
            <input
              type="password"
              dir="ltr"
              required
              minLength={6}
              value={confirmOwnerPassword}
              onChange={(e) => setConfirmOwnerPassword(e.target.value)}
              placeholder="Repeat password"
              className="mt-1 min-h-[44px] w-full rounded-xl border border-[#D4DAD2] px-3 text-sm font-semibold"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-3">
            <div className="text-xs font-bold">
              {ownerAuthError && <span className="text-rose-700">{ownerAuthError}</span>}
              {ownerAuthSavedMsg && (
                <span className="text-emerald-700">{ownerAuthSavedMsg}</span>
              )}
            </div>
            <button
              type="submit"
              disabled={savingOwnerAuth}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-slate-900 px-4 text-xs font-extrabold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {savingOwnerAuth ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Save className="h-4 w-4" aria-hidden="true" />
              )}
              <span>Update Owner Password</span>
            </button>
          </div>
        </form>

        {onOpenResetOrders && actor.role === 'owner' && (
          <div
            data-testid="security-reset-orders-panel"
            className="mt-5 flex flex-col gap-3 rounded-xl border border-rose-200 bg-rose-50/70 p-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="min-w-0">
              <h4 className="text-sm font-black text-rose-900">
                {language === 'ku'
                  ? 'سڕینەوەی داواکارییە تاقیکارییەکان و ڕیسێتکردنی تۆمار'
                  : language === 'ar'
                    ? 'حذف طلبات الاختبار وإعادة ضبط السجل والعدادات'
                    : 'Reset Test Orders & History (Password Protected)'}
              </h4>
              <p className="mt-0.5 text-xs font-medium text-rose-800/90 tabular-nums">
                {language === 'ku'
                  ? `${ordersCount} داواکاری ئێستا لە تۆماردایە · پێویستی بە وشەی نهێنی خاوەن کار هەیە. کاڵاکان و هەژمارەکان پارێزراون.`
                  : language === 'ar'
                    ? `يوجد حالياً ${ordersCount} طلب · يتطلب كلمة مرور المالك. المنتجات والحسابات محمية.`
                    : `${ordersCount} orders currently stored · Requires Owner password. Products, categories, media & accounts are never deleted.`}
              </p>
            </div>
            <button
              type="button"
              data-testid="security-open-reset-modal-btn"
              onClick={onOpenResetOrders}
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl border-2 border-rose-600 bg-white px-4 text-xs font-extrabold text-rose-700 transition hover:bg-rose-100 active:scale-[0.98]"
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
          </div>
        )}
      </section>
    </div>
  );
}
