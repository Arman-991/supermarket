import { useMemo, useState } from 'react';
import {
  Bike,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileSpreadsheet,
  KeyRound,
  Loader2,
  MapPin,
  Plus,
  Route,
  Save,
  Trash2,
  UserCheck,
  UserX,
  Wallet,
} from 'lucide-react';
import { formatIqd } from '../../i18n/format';
import type {
  DriverAccountRecord,
  DriverRateConfig,
  Language,
  OrderRecord,
} from '../../types/grocery';
import {
  DEFAULT_DRIVER_RATE_CONFIG,
  calculateDriverFeeIqd,
  computeDriverScorecard,
  normalizeDriverPin,
  normalizeDriverRateConfig,
  type DriverReportRange,
} from '../../utils/driverMetrics';
import {
  buildDriverExcelTripRows,
  downloadDriverExcelReport,
} from '../../utils/exportDriverExcel';
import {
  deleteDriverAccountAdmin,
  saveDriverAccountAdmin,
  saveDriverRatesAdmin,
  type AdminActor,
} from '../services/adminFirestoreService';

interface DriversTabProps {
  language: Language;
  actor: AdminActor;
  drivers: DriverAccountRecord[];
  driverRates: DriverRateConfig;
  orders: OrderRecord[];
  loading: boolean;
  onRefresh: () => Promise<void>;
}

const COPY = {
  ku: {
    title: 'شۆفێرەکان و نرخەکانی گەیاندن',
    subtitle: 'ڕێکخستنی کرێی گەیاندن، هەژماری شۆفێرەکان بە PIN و دابەزاندنی ڕاپۆرتی ئێکسل',
    openDriverApp: 'کردنەوەی ئەپی شۆفێر (/driver)',
    ratesTitle: 'ڕێکخستنی نرخ و کاتی گەیاندن',
    baseFee: 'کرێی بنەڕەتی بۆ هەر داواکارییەک (د.ع)',
    perKmRate: 'نرخ بۆ هەر کیلۆمەترێک (د.ع)',
    targetMinutes: 'کاتی دیاریکراوی گەیاندن (خولەک)',
    fastBonus: 'خەڵاتی گەیاندنی خێرا (د.ع)',
    ratePreview: 'نموونەی گەشتی ٤.٠ کم:',
    fastLabel: 'گەیشتنی خێرا',
    standardLabel: 'ئاسایی',
    saveRates: 'پاشەکەوتکردنی نرخەکان',
    ratesSaved: 'نرخەکانی شۆفێر پاشەکەوت کران',
    rosterTitle: 'لیستی شۆفێرەکان (چوونەژوورەوە بە ژمارە و PIN)',
    addDriverTitle: 'زیادکردنی شۆفێری نوێ',
    nameLabel: 'ناوی شۆفێر',
    phoneLabel: 'مۆبایل / کۆدی شۆفێر',
    pinLabel: 'PIN (٤ ژمارە)',
    vehicleLabel: 'ئۆتۆمبێل / ماتۆڕ',
    addBtn: 'زیادکردنی شۆفێر',
    driverSaved: 'شۆفێر پاشەکەوت کرا',
    active: 'چالاک',
    inactive: 'ناچالاک',
    noDrivers: 'هیچ شۆفێرێک تۆمار نەکراوە. شۆفێرێک زیاد بکە بۆ چوونەژوورەوە لە /driver.',
    excelTitle: 'ڕاپۆرتی ئێکسلی گەشتە تەواوبووەکان',
    allDrivers: 'هەموو شۆفێرەکان',
    today: 'ئەمڕۆ',
    week: 'ئەم هەفتەیە',
    month: 'ئەم مانگە',
    all: 'هەموو گەشتەکان',
    downloadExcel: 'داگرتنی شیتی ئێکسل (.xlsx)',
    ordersDone: 'داواکاری تەواوبوو',
    totalKm: 'کۆی کیلۆمەتر',
    totalFees: 'کۆی کرێی شۆفێر',
    onTimeRate: 'گەیاندنی خێرا / لە کاتدا',
    emptyTrips: 'هیچ گەشتێکی تەواوبوو لەم ماوەیەدا نییە.',
    colCode: 'کۆدی داواکاری',
    colDate: 'بەروار',
    colDriver: 'شۆفێر',
    colZone: 'ناوچە',
    colStartEnd: 'دەستپێک → کۆتایی',
    colDuration: 'ماوە',
    colTiming: 'دۆخی کات',
    colKm: 'کم',
    colFee: 'کرێ (د.ع)',
    colCod: 'کۆی داواکاری',
  },
  ar: {
    title: 'السائقون وأسعار التوصيل',
    subtitle: 'ضبط أجور السائقين وإدارة حسابات PIN وتصدير تقارير الإكسل',
    openDriverApp: 'فتح تطبيق السائق (/driver)',
    ratesTitle: 'إعدادات أجر السائق والوقت المستهدف',
    baseFee: 'الأجر الأساسي للطلب (د.ع)',
    perKmRate: 'السعر لكل كيلومتر (د.ع)',
    targetMinutes: 'وقت التوصيل المستهدف (دقيقة)',
    fastBonus: 'مكافأة الوصول السريع (د.ع)',
    ratePreview: 'مثال رحلة 4.0 كم:',
    fastLabel: 'وصول سريع',
    standardLabel: 'عادي',
    saveRates: 'حفظ الأسعار',
    ratesSaved: 'تم حفظ إعدادات السائقين',
    rosterTitle: 'قائمة السائقين (دخول بالهاتف ورمز PIN)',
    addDriverTitle: 'إضافة سائق جديد',
    nameLabel: 'اسم السائق',
    phoneLabel: 'الهاتف / معرف السائق',
    pinLabel: 'رمز PIN (4 أرقام)',
    vehicleLabel: 'المركبة / الدراجة',
    addBtn: 'إضافة سائق',
    driverSaved: 'تم حفظ بيانات السائق',
    active: 'نشط',
    inactive: 'موقوف',
    noDrivers: 'لا يوجد سائقون مسجلون بعد. أضف سائقاً لتسجيل الدخول في /driver.',
    excelTitle: 'تقرير إكسل للرحلات المكتملة',
    allDrivers: 'جميع السائقين',
    today: 'اليوم',
    week: 'هذا الأسبوع',
    month: 'هذا الشهر',
    all: 'كل الرحلات',
    downloadExcel: 'تحميل ملف إكسل (.xlsx)',
    ordersDone: 'الطلبات المكتملة',
    totalKm: 'إجمالي المسافة (كم)',
    totalFees: 'إجمالي أجور السائقين',
    onTimeRate: 'سريع / في الوقت',
    emptyTrips: 'لا توجد رحلات مكتملة ضمن هذه الفترة.',
    colCode: 'رمز الطلب',
    colDate: 'التاريخ',
    colDriver: 'السائق',
    colZone: 'المنطقة',
    colStartEnd: 'البدء ← الانتهاء',
    colDuration: 'المدة',
    colTiming: 'حالة الوقت',
    colKm: 'كم',
    colFee: 'الأجر (د.ع)',
    colCod: 'الإجمالي',
  },
  en: {
    title: 'Drivers & Delivery Rates',
    subtitle: 'Configure driver payout rates, manage 4-digit PIN accounts, and export trip Excel reports',
    openDriverApp: 'Open Driver App (/driver)',
    ratesTitle: 'Driver Rate & Target Time Settings',
    baseFee: 'Base Fee Per Order (IQD)',
    perKmRate: 'Rate Per KM (IQD)',
    targetMinutes: 'Target Delivery Time (mins)',
    fastBonus: 'Fast Arrival Bonus (IQD)',
    ratePreview: '4.0 km trip preview:',
    fastLabel: 'Fast arrival',
    standardLabel: 'Standard',
    saveRates: 'Save Driver Rates',
    ratesSaved: 'Driver rate settings saved',
    rosterTitle: 'Driver Roster (Phone / ID + 4-Digit PIN)',
    addDriverTitle: 'Add Driver Account',
    nameLabel: 'Driver Name',
    phoneLabel: 'Phone / Driver ID',
    pinLabel: '4-Digit PIN',
    vehicleLabel: 'Vehicle',
    addBtn: 'Add Driver',
    driverSaved: 'Driver account saved',
    active: 'Active',
    inactive: 'Inactive',
    noDrivers: 'No drivers added yet. Add a driver account for /driver PIN login.',
    excelTitle: 'Completed Trips Excel Report',
    allDrivers: 'All Drivers',
    today: 'Today',
    week: 'This Week',
    month: 'This Month',
    all: 'All Completed',
    downloadExcel: 'Download Excel Sheet (.xlsx)',
    ordersDone: 'Orders Done',
    totalKm: 'Total Distance',
    totalFees: 'Total Driver Fees',
    onTimeRate: 'Fast / On-Time',
    emptyTrips: 'No completed deliveries found in this date range.',
    colCode: 'Order Code',
    colDate: 'Date',
    colDriver: 'Driver',
    colZone: 'Zone / Address',
    colStartEnd: 'Pickup → Delivered',
    colDuration: 'Duration',
    colTiming: 'Timing',
    colKm: 'KM',
    colFee: 'Fee (IQD)',
    colCod: 'COD (IQD)',
  },
} as const;

export function DriversTab({
  language,
  actor,
  drivers,
  driverRates,
  orders,
  loading,
  onRefresh,
}: DriversTabProps) {
  const c = COPY[language] ?? COPY.ku;

  // Rate form state
  const [rateDraft, setRateDraft] = useState<DriverRateConfig>(() =>
    normalizeDriverRateConfig(driverRates ?? DEFAULT_DRIVER_RATE_CONFIG)
  );
  const [savingRates, setSavingRates] = useState(false);

  // New driver form state
  const [driverName, setDriverName] = useState('');
  const [driverPhone, setDriverPhone] = useState('');
  const [driverPin, setDriverPin] = useState('');
  const [driverVehicle, setDriverVehicle] = useState('Motorcycle');
  const [savingDriver, setSavingDriver] = useState(false);
  const [busyDriverId, setBusyDriverId] = useState<string | null>(null);

  // Excel report filters
  const [reportRange, setReportRange] = useState<DriverReportRange>('all');
  const [selectedDriverFilter, setSelectedDriverFilter] = useState<string>('all');
  const [toast, setToast] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setErrorMsg(null);
    setToast(msg);
    window.setTimeout(() => setToast(null), 3500);
  };

  const handleSaveRates = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingRates(true);
    setErrorMsg(null);
    try {
      const saved = await saveDriverRatesAdmin(actor, rateDraft);
      setRateDraft(saved);
      await onRefresh();
      showToast(c.ratesSaved);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save rates');
    } finally {
      setSavingRates(false);
    }
  };

  const handleAddDriver = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPin = normalizeDriverPin(driverPin);
    if (driverName.trim().length < 2 || driverPhone.trim().length < 4 || cleanPin.length !== 4) {
      setErrorMsg('Enter driver name, phone/ID, and a 4-digit PIN.');
      return;
    }
    setSavingDriver(true);
    setErrorMsg(null);
    try {
      await saveDriverAccountAdmin(actor, {
        name: driverName.trim(),
        phone: driverPhone.trim(),
        pin: cleanPin,
        vehicle: driverVehicle.trim() || 'Motorcycle',
        isActive: true,
      });
      setDriverName('');
      setDriverPhone('');
      setDriverPin('');
      await onRefresh();
      showToast(c.driverSaved);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save driver');
    } finally {
      setSavingDriver(false);
    }
  };

  const handleToggleDriverActive = async (driver: DriverAccountRecord) => {
    setBusyDriverId(driver.id);
    setErrorMsg(null);
    try {
      await saveDriverAccountAdmin(actor, {
        ...driver,
        isActive: !driver.isActive,
      });
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Update failed');
    } finally {
      setBusyDriverId(null);
    }
  };

  const handleDeleteDriver = async (driver: DriverAccountRecord) => {
    setBusyDriverId(driver.id);
    setErrorMsg(null);
    try {
      await deleteDriverAccountAdmin(actor, driver);
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Delete failed');
    } finally {
      setBusyDriverId(null);
    }
  };

  const filteredOrdersForReport = useMemo(() => {
    if (selectedDriverFilter === 'all') return orders;
    return orders.filter(
      (o) =>
        o.assignedDriverId === selectedDriverFilter ||
        (o.driverName || '').trim().toLowerCase() === selectedDriverFilter.toLowerCase()
    );
  }, [orders, selectedDriverFilter]);

  const scorecard = useMemo(
    () => computeDriverScorecard(filteredOrdersForReport, rateDraft, reportRange),
    [filteredOrdersForReport, rateDraft, reportRange]
  );

  const previewRows = useMemo(
    () => buildDriverExcelTripRows(filteredOrdersForReport, rateDraft, reportRange),
    [filteredOrdersForReport, rateDraft, reportRange]
  );

  const driverFilterOptions = useMemo(() => {
    const names = new Set<string>();
    drivers.forEach((d) => {
      if (d.name.trim()) names.add(d.name.trim());
    });
    orders.forEach((o) => {
      if (o.status === 'Delivered' && o.driverName?.trim()) {
        names.add(o.driverName.trim());
      }
    });
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [drivers, orders]);

  const previewFastFee = calculateDriverFeeIqd(4.0, true, rateDraft);
  const previewStandardFee = calculateDriverFeeIqd(4.0, false, rateDraft);

  const handleDownloadExcel = () => {
    const { filename, rowCount } = downloadDriverExcelReport(
      filteredOrdersForReport,
      rateDraft,
      reportRange
    );
    showToast(`${filename} (${rowCount})`);
  };

  return (
    <div className="space-y-6" data-testid="admin-drivers-tab">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#141A15]">{c.title}</h1>
          <p className="mt-0.5 text-sm text-[#566058]">{c.subtitle}</p>
        </div>
        <a
          href="/driver"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-emerald-700 px-4 text-xs font-extrabold text-white shadow-xs transition-colors hover:bg-emerald-800"
        >
          <Bike className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{c.openDriverApp}</span>
          <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        </a>
      </div>

      {toast && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-900"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
          <span>{toast}</span>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-bold text-red-800"
        >
          {errorMsg}
        </div>
      )}

      {/* Section 1: Admin Driver Rate Controls */}
      <section className="rounded-2xl border border-[#E4E7E2] bg-white p-5 shadow-2xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="inline-flex items-center gap-2 text-base font-bold text-[#141A15]">
            <Wallet className="h-5 w-5 text-emerald-700" aria-hidden="true" />
            <span>{c.ratesTitle}</span>
          </h2>
          <p className="text-xs font-semibold text-[#566058] tabular-nums">
            {c.ratePreview}{' '}
            <strong className="text-emerald-700">
              {c.fastLabel}: {formatIqd(previewFastFee, language)}
            </strong>{' '}
            · {c.standardLabel}: {formatIqd(previewStandardFee, language)}
          </p>
        </div>

        <form onSubmit={(e) => void handleSaveRates(e)} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <label className="space-y-1.5">
              <span className="block text-xs font-bold text-[#3C463E]">{c.baseFee}</span>
              <input
                type="number"
                min={0}
                max={50000}
                step={250}
                value={rateDraft.baseFeeIqd}
                onChange={(e) =>
                  setRateDraft((prev) => ({
                    ...prev,
                    baseFeeIqd: Math.max(0, Number(e.target.value) || 0),
                  }))
                }
                data-testid="admin-driver-base-fee-input"
                className="min-h-[46px] w-full rounded-xl border border-[#D4DAD2] bg-[#FAFBF9] px-3.5 text-sm font-bold tabular-nums text-[#141A15] focus:border-emerald-600 focus:bg-white focus:outline-none"
              />
            </label>

            <label className="space-y-1.5">
              <span className="block text-xs font-bold text-[#3C463E]">{c.perKmRate}</span>
              <input
                type="number"
                min={0}
                max={10000}
                step={50}
                value={rateDraft.perKmRateIqd}
                onChange={(e) =>
                  setRateDraft((prev) => ({
                    ...prev,
                    perKmRateIqd: Math.max(0, Number(e.target.value) || 0),
                  }))
                }
                data-testid="admin-driver-km-rate-input"
                className="min-h-[46px] w-full rounded-xl border border-[#D4DAD2] bg-[#FAFBF9] px-3.5 text-sm font-bold tabular-nums text-[#141A15] focus:border-emerald-600 focus:bg-white focus:outline-none"
              />
            </label>

            <label className="space-y-1.5">
              <span className="block text-xs font-bold text-[#3C463E]">{c.targetMinutes}</span>
              <input
                type="number"
                min={5}
                max={180}
                step={1}
                value={rateDraft.targetDurationMinutes}
                onChange={(e) =>
                  setRateDraft((prev) => ({
                    ...prev,
                    targetDurationMinutes: Math.max(5, Number(e.target.value) || 35),
                  }))
                }
                data-testid="admin-driver-target-mins-input"
                className="min-h-[46px] w-full rounded-xl border border-[#D4DAD2] bg-[#FAFBF9] px-3.5 text-sm font-bold tabular-nums text-[#141A15] focus:border-emerald-600 focus:bg-white focus:outline-none"
              />
            </label>

            <label className="space-y-1.5">
              <span className="block text-xs font-bold text-[#3C463E]">{c.fastBonus}</span>
              <input
                type="number"
                min={0}
                max={25000}
                step={250}
                value={rateDraft.fastArrivalBonusIqd}
                onChange={(e) =>
                  setRateDraft((prev) => ({
                    ...prev,
                    fastArrivalBonusIqd: Math.max(0, Number(e.target.value) || 0),
                  }))
                }
                data-testid="admin-driver-fast-bonus-input"
                className="min-h-[46px] w-full rounded-xl border border-[#D4DAD2] bg-[#FAFBF9] px-3.5 text-sm font-bold tabular-nums text-[#141A15] focus:border-emerald-600 focus:bg-white focus:outline-none"
              />
            </label>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingRates}
              data-testid="admin-save-driver-rates-btn"
              className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-emerald-700 px-5 text-sm font-extrabold text-white shadow-xs transition-colors hover:bg-emerald-800 disabled:opacity-60"
            >
              {savingRates ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Save className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{c.saveRates}</span>
            </button>
          </div>
        </form>
      </section>

      {/* Section 2: Driver Accounts Roster */}
      <section className="rounded-2xl border border-[#E4E7E2] bg-white p-5 shadow-2xs">
        <h2 className="mb-4 inline-flex items-center gap-2 text-base font-bold text-[#141A15]">
          <KeyRound className="h-5 w-5 text-emerald-700" aria-hidden="true" />
          <span>{c.rosterTitle}</span>
        </h2>

        <form
          onSubmit={(e) => void handleAddDriver(e)}
          className="mb-5 grid grid-cols-1 gap-3 rounded-xl border border-[#ECEFEA] bg-[#FAFBF9] p-4 sm:grid-cols-2 lg:grid-cols-5"
        >
          <input
            type="text"
            value={driverName}
            onChange={(e) => setDriverName(e.target.value)}
            placeholder={c.nameLabel}
            className="min-h-[46px] rounded-xl border border-[#D4DAD2] bg-white px-3 text-sm font-semibold text-[#141A15] focus:border-emerald-600 focus:outline-none"
          />
          <input
            type="text"
            dir="ltr"
            value={driverPhone}
            onChange={(e) => setDriverPhone(e.target.value)}
            placeholder={c.phoneLabel}
            className="min-h-[46px] rounded-xl border border-[#D4DAD2] bg-white px-3 text-sm font-semibold tabular-nums text-[#141A15] focus:border-emerald-600 focus:outline-none"
          />
          <input
            type="text"
            dir="ltr"
            inputMode="numeric"
            maxLength={4}
            value={driverPin}
            onChange={(e) => setDriverPin(normalizeDriverPin(e.target.value))}
            placeholder={c.pinLabel}
            className="min-h-[46px] rounded-xl border border-[#D4DAD2] bg-white px-3 font-mono text-sm font-bold tracking-widest tabular-nums text-[#141A15] focus:border-emerald-600 focus:outline-none"
          />
          <input
            type="text"
            value={driverVehicle}
            onChange={(e) => setDriverVehicle(e.target.value)}
            placeholder={c.vehicleLabel}
            className="min-h-[46px] rounded-xl border border-[#D4DAD2] bg-white px-3 text-sm font-semibold text-[#141A15] focus:border-emerald-600 focus:outline-none"
          />
          <button
            type="submit"
            disabled={savingDriver}
            className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl bg-[#141A15] px-4 text-sm font-extrabold text-white transition-colors hover:bg-[#242D26] disabled:opacity-60"
          >
            {savingDriver ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Plus className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{c.addBtn}</span>
          </button>
        </form>

        {loading && drivers.length === 0 ? (
          <div className="flex justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-emerald-700" />
          </div>
        ) : drivers.length === 0 ? (
          <p className="py-6 text-center text-sm text-[#566058]">{c.noDrivers}</p>
        ) : (
          <div className="divide-y divide-[#ECEFEA]">
            {drivers.map((drv) => {
              const busy = busyDriverId === drv.id;
              return (
                <div
                  key={drv.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-extrabold text-[#141A15]">
                        {drv.name}
                      </span>
                      <span className="font-mono text-xs font-bold text-[#566058]" dir="ltr">
                        {drv.phone}
                      </span>
                      <span className="text-xs text-[#6B756D]">·</span>
                      <span className="font-mono text-xs font-extrabold text-emerald-800" dir="ltr">
                        PIN: {drv.pin}
                      </span>
                      {drv.vehicle && (
                        <>
                          <span className="text-xs text-[#6B756D]">·</span>
                          <span className="text-xs text-[#566058]">{drv.vehicle}</span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleToggleDriverActive(drv)}
                      className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-3 text-xs font-bold transition-colors ${
                        drv.isActive
                          ? 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                          : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                      }`}
                    >
                      {drv.isActive ? (
                        <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <UserX className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>{drv.isActive ? c.active : c.inactive}</span>
                    </button>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleDeleteDriver(drv)}
                      aria-label={`Delete ${drv.name}`}
                      className="flex h-10 w-10 items-center justify-center rounded-lg border border-red-200 text-red-600 hover:bg-red-50 disabled:opacity-50"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Section 3: Completed Trips Excel Sheet Exporter */}
      <section className="rounded-2xl border border-[#E4E7E2] bg-white p-5 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="inline-flex items-center gap-2 text-base font-bold text-[#141A15]">
            <FileSpreadsheet className="h-5 w-5 text-emerald-700" aria-hidden="true" />
            <span>{c.excelTitle}</span>
          </h2>

          <button
            type="button"
            data-testid="admin-download-driver-excel-btn"
            onClick={handleDownloadExcel}
            className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-emerald-700 px-5 text-sm font-extrabold text-white shadow-xs transition-colors hover:bg-emerald-800 active:scale-[0.98]"
          >
            <FileSpreadsheet className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{c.downloadExcel}</span>
          </button>
        </div>

        {/* Filters */}
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <div className="flex flex-wrap items-center gap-1 rounded-xl bg-[#F3F5F2] p-1">
            {(
              [
                ['today', c.today],
                ['week', c.week],
                ['month', c.month],
                ['all', c.all],
              ] as Array<[DriverReportRange, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setReportRange(key)}
                className={`min-h-[40px] rounded-lg px-3 text-xs font-bold transition-colors ${
                  reportRange === key
                    ? 'bg-emerald-700 text-white shadow-2xs'
                    : 'text-[#4E5750] hover:bg-white/70'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <select
            value={selectedDriverFilter}
            onChange={(e) => setSelectedDriverFilter(e.target.value)}
            aria-label={c.colDriver}
            className="min-h-[44px] rounded-xl border border-[#D4DAD2] bg-white px-3 text-xs font-bold text-[#141A15] focus:border-emerald-600 focus:outline-none"
          >
            <option value="all">{c.allDrivers}</option>
            {driverFilterOptions.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </div>

        {/* Scorecard Strip */}
        <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-xl border border-[#ECEFEA] bg-[#FAFBF9] p-3.5">
            <p className="text-xs font-semibold text-[#566058]">{c.ordersDone}</p>
            <p className="mt-1 font-display text-2xl font-extrabold text-[#141A15] tabular-nums">
              {scorecard.ordersDone}
            </p>
          </div>
          <div className="rounded-xl border border-[#ECEFEA] bg-[#FAFBF9] p-3.5">
            <p className="inline-flex items-center gap-1 text-xs font-semibold text-[#566058]">
              <Route className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
              <span>{c.totalKm}</span>
            </p>
            <p className="mt-1 font-display text-2xl font-extrabold text-[#141A15] tabular-nums">
              {scorecard.totalDistanceKm.toFixed(1)} km
            </p>
          </div>
          <div className="rounded-xl border border-[#ECEFEA] bg-[#FAFBF9] p-3.5">
            <p className="text-xs font-semibold text-[#566058]">{c.totalFees}</p>
            <p className="mt-1 font-display text-2xl font-extrabold text-emerald-700 tabular-nums">
              {formatIqd(scorecard.earnedFeesIqd, language)}
            </p>
          </div>
          <div className="rounded-xl border border-[#ECEFEA] bg-[#FAFBF9] p-3.5">
            <p className="inline-flex items-center gap-1 text-xs font-semibold text-[#566058]">
              <Clock className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
              <span>{c.onTimeRate}</span>
            </p>
            <p className="mt-1 font-display text-2xl font-extrabold text-[#141A15] tabular-nums">
              {scorecard.fastOrOnTimeCount} ({scorecard.onTimePercent}%)
            </p>
          </div>
        </div>

        {/* Preview Table */}
        <div className="mt-4 overflow-x-auto rounded-xl border border-[#ECEFEA]">
          {previewRows.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 py-10 text-center">
              <MapPin className="h-6 w-6 text-[#8C968E]" aria-hidden="true" />
              <p className="text-sm font-semibold text-[#566058]">{c.emptyTrips}</p>
            </div>
          ) : (
            <table className="min-w-full divide-y divide-[#ECEFEA] text-start text-xs">
              <thead className="bg-[#F6F8F7] font-bold text-[#4E5750]">
                <tr>
                  <th className="whitespace-nowrap px-3 py-2.5 text-start">{c.colCode}</th>
                  <th className="whitespace-nowrap px-3 py-2.5 text-start">{c.colDate}</th>
                  <th className="whitespace-nowrap px-3 py-2.5 text-start">{c.colDriver}</th>
                  <th className="whitespace-nowrap px-3 py-2.5 text-start">{c.colZone}</th>
                  <th className="whitespace-nowrap px-3 py-2.5 text-start">{c.colStartEnd}</th>
                  <th className="whitespace-nowrap px-3 py-2.5 text-end">{c.colDuration}</th>
                  <th className="whitespace-nowrap px-3 py-2.5 text-start">{c.colTiming}</th>
                  <th className="whitespace-nowrap px-3 py-2.5 text-end">{c.colKm}</th>
                  <th className="whitespace-nowrap px-3 py-2.5 text-end">{c.colFee}</th>
                  <th className="whitespace-nowrap px-3 py-2.5 text-end">{c.colCod}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEFEA] bg-white">
                {previewRows.slice(0, 50).map((row, idx) => (
                  <tr key={`${row['Order Code']}-${idx}`} className="hover:bg-[#FAFBF9]">
                    <td className="whitespace-nowrap px-3 py-2.5 font-mono font-extrabold text-[#141A15]">
                      {row['Order Code']}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 tabular-nums text-[#566058]">
                      {row.Date}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 font-semibold text-[#141A15]">
                      {row['Driver Name']}
                    </td>
                    <td className="max-w-[180px] truncate px-3 py-2.5 text-[#566058]">
                      {row['Customer Zone / Address']}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 font-mono tabular-nums text-[#566058]" dir="ltr">
                      {row['Start Time (Pickup)']} → {row['End Time (Delivered)']}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-end font-bold tabular-nums text-[#141A15]">
                      {row['Trip Duration (mins)']}m
                    </td>
                    <td
                      className={`whitespace-nowrap px-3 py-2.5 font-bold ${
                        row['Timing Status'] === 'Delayed'
                          ? 'text-red-700'
                          : 'text-emerald-700'
                      }`}
                    >
                      {row['Timing Status']}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-end font-semibold tabular-nums text-[#141A15]">
                      {row['Distance Start-to-End (km)'].toFixed(1)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-end font-extrabold tabular-nums text-emerald-700">
                      {formatIqd(row['Fee Per Order (IQD)'], language)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-end font-semibold tabular-nums text-[#141A15]">
                      {formatIqd(row['Order Total / COD (IQD)'], language)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
}
