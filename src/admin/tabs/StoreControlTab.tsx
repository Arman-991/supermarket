import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Globe,
  Loader2,
  Megaphone,
  Phone,
  Power,
  Save,
  Sliders,
  Store,
  Timer,
  Wallet,
} from 'lucide-react';
import { useStoreConfig } from '../../context/StoreConfigContext';
import { DEPARTMENT_DEFAULT_IMAGES } from '../../data/departmentAssets';
import { mergeDepartmentConfigs } from '../../utils/departmentsLogic';
import { fetchDepartmentsSettings } from '../../services/firestoreService';
import { saveStoreMasterConfigAdmin } from '../../services/storeConfigService';
import type {
  DepartmentId,
  DepartmentsSettingsDoc,
  Language,
  StoreMasterConfig,
} from '../../types/grocery';
import { roundTo250Iqd } from '../../utils/storeConfigEngine';
import {
  saveDepartmentsSettingsAdmin,
  type AdminActor,
} from '../services/adminFirestoreService';

interface StoreControlTabProps {
  language: Language;
  actor: AdminActor;
  onRefresh: () => Promise<void>;
  onToast?: (msg: string) => void;
}

export function StoreControlTab({
  language,
  actor,
  onRefresh,
  onToast,
}: StoreControlTabProps) {
  const { storeConfig } = useStoreConfig();
  const [draft, setDraft] = useState<StoreMasterConfig>(storeConfig);
  const [deptSettings, setDeptSettings] = useState<DepartmentsSettingsDoc>({
    departments: {},
  });
  const [saving, setSaving] = useState(false);
  const [savingDepts, setSavingDepts] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setDraft(storeConfig);
  }, [storeConfig]);

  useEffect(() => {
    let active = true;
    void fetchDepartmentsSettings().then((doc) => {
      if (active && doc) setDeptSettings(doc);
    });
    return () => {
      active = false;
    };
  }, []);

  const mergedDepartments = mergeDepartmentConfigs(
    DEPARTMENT_DEFAULT_IMAGES,
    deptSettings
  );

  const handleSaveAll = async () => {
    setSaving(true);
    setErrorMsg(null);
    setSavedNotice(null);
    try {
      const saved = await saveStoreMasterConfigAdmin(actor, {
        ...draft,
        deliveryFeeIqd: roundTo250Iqd(draft.deliveryFeeIqd),
        freeDeliveryThresholdIqd: roundTo250Iqd(draft.freeDeliveryThresholdIqd),
        minimumOrderIqd: roundTo250Iqd(draft.minimumOrderIqd),
      });
      setDraft(saved);
      await onRefresh();
      const msg =
        language === 'ku'
          ? 'هەموو ڕێکخستنەکانی فرۆشگا بە سەرکەوتوویی پاشەکەوت کران!'
          : language === 'ar'
            ? 'تم حفظ جميع إعدادات المتجر بنجاح!'
            : 'All store settings saved live to Firestore!';
      setSavedNotice(msg);
      onToast?.(msg);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to save store settings'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleToggleDepartment = async (deptId: DepartmentId) => {
    setSavingDepts(true);
    setErrorMsg(null);
    try {
      const current = mergedDepartments.find((d) => d.id === deptId);
      const nextActive = !(current?.isActive ?? true);
      const nextDoc: DepartmentsSettingsDoc = {
        departments: {
          ...deptSettings.departments,
          [deptId]: {
            ...deptSettings.departments[deptId],
            isActive: nextActive,
          },
        },
        updatedAtMs: Date.now(),
      };
      setDeptSettings(nextDoc);
      await saveDepartmentsSettingsAdmin(actor, nextDoc.departments);
      onToast?.(
        language === 'ku'
          ? 'دۆخی بەش نوێکرایەوە.'
          : language === 'ar'
            ? 'تم تحديث حالة القسم.'
            : 'Department status updated.'
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to update department status'
      );
    } finally {
      setSavingDepts(false);
    }
  };

  return (
    <div data-testid="admin-store-control-tab" className="space-y-6 pb-10">
      {/* Header + Master Save Button */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-emerald-200 bg-white p-5 shadow-2xs">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
            <Sliders className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="font-display text-lg font-extrabold text-slate-900">
              {language === 'ku'
                ? 'کۆنترۆڵی گشتیی فرۆشگا و نرخەکان'
                : language === 'ar'
                  ? 'التحكم الشامل بالمتجر والأسعار'
                  : 'Master Store Control & Live Values'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-600">
              {language === 'ku'
                ? 'هەموو کرێی گەیاندن، کەمترین داواکاری، کاش بانک، پانێڵی ئۆفەر، پەیوەندی و کاتژمێرەکانی کار ڕاستەوخۆ لێرەوە بگۆڕە.'
                : language === 'ar'
                  ? 'تحكم مباشرة برسوم التوصيل والحد الأدنى للطلب والكاش بنك ولافتات العروض ومعلومات الاتصال وتنبيهات المخزن.'
                  : 'Control delivery fees, free delivery threshold, minimum order, Cash Bank %, flash banners, contact info, onboarding, and warehouse alerts live.'}
            </p>
          </div>
        </div>
        <button
          type="button"
          data-testid="save-all-store-settings-btn"
          disabled={saving}
          onClick={() => void handleSaveAll()}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#2E6F40] px-5 text-sm font-extrabold text-white shadow-sm transition hover:bg-[#166534] disabled:opacity-60"
        >
          {saving ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Save className="h-4 w-4" aria-hidden="true" />
          )}
          <span>
            {language === 'ku'
              ? 'پاشەکەوتکردنی هەموو ڕێکخستنەکان'
              : language === 'ar'
                ? 'حفظ جميع إعدادات المتجر'
                : 'Save All Store Settings'}
          </span>
        </button>
      </div>

      {savedNotice && (
        <div
          role="status"
          data-testid="store-control-toast"
          className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-800"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{savedNotice}</span>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-bold text-red-700"
        >
          {errorMsg}
        </div>
      )}

      {/* 1. PRICING & DELIVERY CONTROLS */}
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
        <h3 className="flex items-center gap-2 font-display text-base font-extrabold text-slate-900">
          <Wallet className="h-4 w-4 text-emerald-700" aria-hidden="true" />
          <span>
            {language === 'ku'
              ? '١. نرخەکان، گەیاندن و کاش بانک'
              : language === 'ar'
                ? '١. الأسعار والتوصيل والكاش بنك'
                : '1. Pricing, Delivery & Cash Bank Rules'}
          </span>
        </h3>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1">
            <label className="block text-xs font-bold text-slate-700">
              {language === 'ku'
                ? 'کرێی گەیاندنی ئاسایی (د.ع)'
                : language === 'ar'
                  ? 'رسوم التوصيل الأساسية (د.ع)'
                  : 'Standard Delivery Fee (IQD)'}
            </label>
            <input
              type="number"
              step={250}
              min={0}
              dir="ltr"
              data-testid="store-delivery-fee-input"
              value={draft.deliveryFeeIqd}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  deliveryFeeIqd: Math.max(0, Number(e.target.value) || 0),
                }))
              }
              className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-slate-50 px-3 text-sm font-extrabold tabular-nums text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-bold text-slate-700">
              {language === 'ku'
                ? 'کەمترین بڕ بۆ گەیاندنی خۆڕایی (د.ع)'
                : language === 'ar'
                  ? 'الحد الأدنى للتوصيل المجاني (د.ع)'
                  : 'Free Delivery Threshold (IQD)'}
            </label>
            <input
              type="number"
              step={250}
              min={0}
              dir="ltr"
              data-testid="store-free-delivery-threshold-input"
              value={draft.freeDeliveryThresholdIqd}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  freeDeliveryThresholdIqd: Math.max(
                    0,
                    Number(e.target.value) || 0
                  ),
                }))
              }
              className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-slate-50 px-3 text-sm font-extrabold tabular-nums text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-bold text-slate-700">
              {language === 'ku'
                ? 'کەمترین بڕی داواکاری (د.ع)'
                : language === 'ar'
                  ? 'الحد الأدنى للطلب (د.ع)'
                  : 'Minimum Order Amount (IQD)'}
            </label>
            <input
              type="number"
              step={250}
              min={0}
              dir="ltr"
              data-testid="store-min-order-input"
              value={draft.minimumOrderIqd}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  minimumOrderIqd: Math.max(0, Number(e.target.value) || 0),
                }))
              }
              className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-slate-50 px-3 text-sm font-extrabold tabular-nums text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-bold text-slate-700">
              {language === 'ku'
                ? 'ڕێژەی پاداشتی کاش بانک (%)'
                : language === 'ar'
                  ? 'نسبة مكافأة الكاش بنك (%)'
                  : 'Cash Bank Reward Rate (%)'}
            </label>
            <input
              type="number"
              step={0.5}
              min={0}
              max={25}
              dir="ltr"
              data-testid="store-cashbank-pct-input"
              value={draft.cashBankPercent}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  cashBankPercent: Math.max(
                    0,
                    Math.min(25, Number(e.target.value) || 0)
                  ),
                }))
              }
              className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-slate-50 px-3 text-sm font-extrabold tabular-nums text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        {/* Currency Display Labels */}
        <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-3">
          <div className="space-y-1">
            <label className="block text-[11px] font-bold text-slate-600">
              Currency Label (Kurdish)
            </label>
            <input
              type="text"
              dir="rtl"
              value={draft.currencyLabelKu}
              onChange={(e) =>
                setDraft((p) => ({ ...p, currencyLabelKu: e.target.value }))
              }
              className="min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-bold"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-[11px] font-bold text-slate-600">
              Currency Label (Arabic)
            </label>
            <input
              type="text"
              dir="rtl"
              value={draft.currencyLabelAr}
              onChange={(e) =>
                setDraft((p) => ({ ...p, currencyLabelAr: e.target.value }))
              }
              className="min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-bold"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-[11px] font-bold text-slate-600">
              Currency Label (English)
            </label>
            <input
              type="text"
              dir="ltr"
              value={draft.currencyLabelEn}
              onChange={(e) =>
                setDraft((p) => ({ ...p, currencyLabelEn: e.target.value }))
              }
              className="min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-bold"
            />
          </div>
        </div>

        {/* Global Flash Sale / Promo Banner */}
        <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50/50 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Megaphone className="h-4 w-4 text-amber-600" aria-hidden="true" />
              <span className="text-xs font-extrabold text-slate-900">
                {language === 'ku'
                  ? 'شریتی ئۆفەری گشتی / Flash Sale Banner'
                  : language === 'ar'
                    ? 'شريط العروض العام / Flash Sale Banner'
                    : 'Global Flash Sale / Promo Banner'}
              </span>
            </div>
            <button
              type="button"
              onClick={() =>
                setDraft((p) => ({
                  ...p,
                  flashBannerEnabled: !p.flashBannerEnabled,
                }))
              }
              className={`min-h-[36px] rounded-xl px-3.5 text-xs font-extrabold transition ${
                draft.flashBannerEnabled
                  ? 'bg-amber-500 text-white shadow-xs'
                  : 'bg-slate-200 text-slate-700'
              }`}
            >
              {draft.flashBannerEnabled ? 'Banner: ON' : 'Banner: OFF'}
            </button>
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <input
              type="text"
              dir="rtl"
              value={draft.flashBannerKu}
              onChange={(e) =>
                setDraft((p) => ({ ...p, flashBannerKu: e.target.value }))
              }
              placeholder="Kurdish banner text"
              className="min-h-[38px] w-full rounded-lg border border-amber-200 bg-white px-3 text-xs"
            />
            <input
              type="text"
              dir="rtl"
              value={draft.flashBannerAr}
              onChange={(e) =>
                setDraft((p) => ({ ...p, flashBannerAr: e.target.value }))
              }
              placeholder="Arabic banner text"
              className="min-h-[38px] w-full rounded-lg border border-amber-200 bg-white px-3 text-xs"
            />
            <input
              type="text"
              dir="ltr"
              value={draft.flashBannerEn}
              onChange={(e) =>
                setDraft((p) => ({ ...p, flashBannerEn: e.target.value }))
              }
              placeholder="English banner text"
              className="min-h-[38px] w-full rounded-lg border border-amber-200 bg-white px-3 text-xs"
            />
          </div>
        </div>
      </section>

      {/* 2. OPERATIONS, CONTACT & TIMERS */}
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
        <h3 className="flex items-center gap-2 font-display text-base font-extrabold text-slate-900">
          <Power className="h-4 w-4 text-emerald-700" aria-hidden="true" />
          <span>
            {language === 'ku'
              ? '٢. کارپێکردن، پەیوەندی و کاتی کۆگا'
              : language === 'ar'
                ? '٢. التشغيل والتواصل وتنبيهات المخزن'
                : '2. Store Operations, Contact & Timers'}
          </span>
        </h3>

        {/* Master Open/Closed & Onboarding Toggles */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <button
            type="button"
            onClick={() =>
              setDraft((p) => ({ ...p, isStoreOpen: !p.isStoreOpen }))
            }
            className={`flex min-h-[56px] items-center justify-between rounded-xl border p-3.5 text-start transition ${
              draft.isStoreOpen
                ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                : 'border-red-300 bg-red-50 text-red-900'
            }`}
          >
            <div>
              <p className="text-xs font-extrabold">Store Open / Closed</p>
              <p className="text-[11px] opacity-80">
                {draft.isStoreOpen ? 'Accepting live orders' : 'Paused with closed notice'}
              </p>
            </div>
            <span
              className={`rounded-lg px-2.5 py-1 text-xs font-black ${
                draft.isStoreOpen
                  ? 'bg-emerald-600 text-white'
                  : 'bg-red-600 text-white'
              }`}
            >
              {draft.isStoreOpen ? 'OPEN' : 'CLOSED'}
            </span>
          </button>

          <button
            type="button"
            onClick={() =>
              setDraft((p) => ({
                ...p,
                onboardingEnabled: !p.onboardingEnabled,
              }))
            }
            className={`flex min-h-[56px] items-center justify-between rounded-xl border p-3.5 text-start transition ${
              draft.onboardingEnabled
                ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                : 'border-slate-300 bg-slate-100 text-slate-700'
            }`}
          >
            <div>
              <p className="text-xs font-extrabold">First-Time Onboarding Wizard</p>
              <p className="text-[11px] opacity-80">
                {draft.onboardingEnabled ? 'Shown to new visitors' : 'Disabled globally'}
              </p>
            </div>
            <span
              className={`rounded-lg px-2.5 py-1 text-xs font-black ${
                draft.onboardingEnabled
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-400 text-white'
              }`}
            >
              {draft.onboardingEnabled ? 'ON' : 'OFF'}
            </span>
          </button>

          <div className="flex flex-col justify-center rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
            <label className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800">
              <Timer className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
              <span>Warehouse Late Alert (Minutes)</span>
            </label>
            <input
              type="number"
              min={1}
              max={120}
              dir="ltr"
              value={draft.warehouseLateMinutes}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  warehouseLateMinutes: Math.max(
                    1,
                    Math.min(120, Number(e.target.value) || 5)
                  ),
                }))
              }
              className="mt-1 min-h-[34px] w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-extrabold tabular-nums"
            />
          </div>
        </div>

        {/* Contact Info */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1">
            <label className="flex items-center gap-1 text-xs font-bold text-slate-700">
              <Phone className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
              <span>Store WhatsApp (+964...)</span>
            </label>
            <input
              type="text"
              dir="ltr"
              value={draft.whatsappNumber}
              onChange={(e) =>
                setDraft((p) => ({ ...p, whatsappNumber: e.target.value }))
              }
              className="min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold"
            />
          </div>
          <div className="space-y-1">
            <label className="flex items-center gap-1 text-xs font-bold text-slate-700">
              <Phone className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
              <span>Support Phone Number</span>
            </label>
            <input
              type="text"
              dir="ltr"
              value={draft.supportPhone}
              onChange={(e) =>
                setDraft((p) => ({ ...p, supportPhone: e.target.value }))
              }
              className="min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold"
            />
          </div>
          <div className="space-y-1">
            <label className="flex items-center gap-1 text-xs font-bold text-slate-700">
              <Globe className="h-3.5 w-3.5 text-pink-600" aria-hidden="true" />
              <span>Instagram URL</span>
            </label>
            <input
              type="text"
              dir="ltr"
              value={draft.instagramUrl}
              onChange={(e) =>
                setDraft((p) => ({ ...p, instagramUrl: e.target.value }))
              }
              className="min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-3 text-xs"
            />
          </div>
          <div className="space-y-1">
            <label className="flex items-center gap-1 text-xs font-bold text-slate-700">
              <Globe className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
              <span>Facebook URL</span>
            </label>
            <input
              type="text"
              dir="ltr"
              value={draft.facebookUrl}
              onChange={(e) =>
                setDraft((p) => ({ ...p, facebookUrl: e.target.value }))
              }
              className="min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-3 text-xs"
            />
          </div>
        </div>

        {/* Working Hours & Estimated Delivery Time */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="space-y-1">
            <label className="flex items-center gap-1 text-[11px] font-bold text-slate-600">
              <Clock className="h-3 w-3" aria-hidden="true" />
              <span>Working Hours (Kurdish)</span>
            </label>
            <input
              type="text"
              dir="rtl"
              value={draft.workingHoursKu}
              onChange={(e) =>
                setDraft((p) => ({ ...p, workingHoursKu: e.target.value }))
              }
              className="min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
            />
          </div>
          <div className="space-y-1">
            <label className="flex items-center gap-1 text-[11px] font-bold text-slate-600">
              <Clock className="h-3 w-3" aria-hidden="true" />
              <span>Working Hours (Arabic)</span>
            </label>
            <input
              type="text"
              dir="rtl"
              value={draft.workingHoursAr}
              onChange={(e) =>
                setDraft((p) => ({ ...p, workingHoursAr: e.target.value }))
              }
              className="min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
            />
          </div>
          <div className="space-y-1">
            <label className="flex items-center gap-1 text-[11px] font-bold text-slate-600">
              <Clock className="h-3 w-3" aria-hidden="true" />
              <span>Working Hours (English)</span>
            </label>
            <input
              type="text"
              dir="ltr"
              value={draft.workingHoursEn}
              onChange={(e) =>
                setDraft((p) => ({ ...p, workingHoursEn: e.target.value }))
              }
              className="min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="space-y-1">
            <label className="block text-[11px] font-bold text-slate-600">
              Estimated Delivery Time (Kurdish)
            </label>
            <input
              type="text"
              dir="rtl"
              value={draft.estimatedDeliveryTimeKu}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  estimatedDeliveryTimeKu: e.target.value,
                }))
              }
              className="min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-[11px] font-bold text-slate-600">
              Estimated Delivery Time (Arabic)
            </label>
            <input
              type="text"
              dir="rtl"
              value={draft.estimatedDeliveryTimeAr}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  estimatedDeliveryTimeAr: e.target.value,
                }))
              }
              className="min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-[11px] font-bold text-slate-600">
              Estimated Delivery Time (English)
            </label>
            <input
              type="text"
              dir="ltr"
              value={draft.estimatedDeliveryTimeEn}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  estimatedDeliveryTimeEn: e.target.value,
                }))
              }
              className="min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
            />
          </div>
        </div>

        {/* Custom Store Closed Message */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="space-y-1">
            <label className="block text-[11px] font-bold text-slate-600">
              Store Closed Message (Kurdish)
            </label>
            <input
              type="text"
              dir="rtl"
              value={draft.closedMessageKu}
              onChange={(e) =>
                setDraft((p) => ({ ...p, closedMessageKu: e.target.value }))
              }
              className="min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-[11px] font-bold text-slate-600">
              Store Closed Message (Arabic)
            </label>
            <input
              type="text"
              dir="rtl"
              value={draft.closedMessageAr}
              onChange={(e) =>
                setDraft((p) => ({ ...p, closedMessageAr: e.target.value }))
              }
              className="min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-[11px] font-bold text-slate-600">
              Store Closed Message (English)
            </label>
            <input
              type="text"
              dir="ltr"
              value={draft.closedMessageEn}
              onChange={(e) =>
                setDraft((p) => ({ ...p, closedMessageEn: e.target.value }))
              }
              className="min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
            />
          </div>
        </div>
      </section>

      {/* 3. QUICK 12-DEPARTMENT ACTIVE / INACTIVE SWITCHES */}
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div className="flex items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 font-display text-base font-extrabold text-slate-900">
            <Store className="h-4 w-4 text-emerald-700" aria-hidden="true" />
            <span>
              {language === 'ku'
                ? '٣. چالاک/ناچالاککردنی ١٢ بەشەکە'
                : language === 'ar'
                  ? '٣. تفعيل/إيقاف الأقسام الـ ١٢'
                  : '3. 12-Department Quick Status Switches'}
            </span>
          </h3>
          {savingDepts && (
            <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
          )}
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
          {mergedDepartments.map((merged) => (
            <button
              key={merged.id}
              type="button"
              disabled={savingDepts || merged.id === 'grocery'}
              onClick={() => void handleToggleDepartment(merged.id)}
              className={`flex min-h-[52px] items-center justify-between gap-2 rounded-xl border px-3 py-2 text-start transition ${
                merged.isActive
                  ? 'border-emerald-200 bg-emerald-50/70 text-emerald-950'
                  : 'border-slate-200 bg-slate-100 text-slate-500'
              }`}
            >
              <div className="flex min-w-0 items-center gap-2">
                <img
                  src={merged.imageUrl}
                  alt={merged.nameEn}
                  className="h-8 w-8 shrink-0 rounded-full object-cover ring-2 ring-emerald-500/40"
                />
                <span className="truncate text-xs font-extrabold">
                  {language === 'ku'
                    ? merged.nameKu
                    : language === 'ar'
                      ? merged.nameAr
                      : merged.nameEn}
                </span>
              </div>
              <span
                className={`shrink-0 rounded-md px-2 py-0.5 text-[10px] font-black ${
                  merged.isActive
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-300 text-slate-700'
                }`}
              >
                {merged.isActive ? 'ON' : 'OFF'}
              </span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
