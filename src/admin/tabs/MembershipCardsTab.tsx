import { useCallback, useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Ban,
  CalendarPlus,
  Check,
  CheckCircle2,
  Copy,
  Crown,
  Download,
  Loader2,
  MessageCircle,
  Package,
  Phone,
  Plus,
  RefreshCw,
  Save,
  Search,
  Sparkles,
} from 'lucide-react';
import { useStoreConfig } from '../../context/StoreConfigContext';
import { formatIqd } from '../../i18n/format';
import {
  fetchAllMembershipCodesAdmin,
  generateMembershipCodesAdmin,
  saveStoreMasterConfigAdmin,
  updateMembershipCodeAdmin,
} from '../../services/storeConfigService';
import type {
  Language,
  MembershipCodeRecord,
  MembershipCodeStatus,
  MembershipPlanConfig,
  OrderRecord,
} from '../../types/grocery';
import {
  getEffectiveMembershipCodeStatus,
  roundTo250Iqd,
} from '../../utils/storeConfigEngine';
import type { AdminActor } from '../services/adminFirestoreService';

interface MembershipCardsTabProps {
  language: Language;
  actor: AdminActor;
  orders: OrderRecord[];
  onRefresh: () => Promise<void>;
  onToast?: (msg: string) => void;
}

export function MembershipCardsTab({
  language,
  actor,
  orders,
  onRefresh,
  onToast,
}: MembershipCardsTabProps) {
  const { storeConfig } = useStoreConfig();
  const [planDraft, setPlanDraft] = useState<MembershipPlanConfig>(
    storeConfig.membership
  );
  const [benefitsKuText, setBenefitsKuText] = useState(() =>
    storeConfig.membership.benefitsKu.join('\n')
  );
  const [benefitsArText, setBenefitsArText] = useState(() =>
    storeConfig.membership.benefitsAr.join('\n')
  );
  const [benefitsEnText, setBenefitsEnText] = useState(() =>
    storeConfig.membership.benefitsEn.join('\n')
  );

  const [codes, setCodes] = useState<MembershipCodeRecord[]>([]);
  const [loadingCodes, setLoadingCodes] = useState(true);
  const [savingPlan, setSavingPlan] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [busyCode, setBusyCode] = useState<string | null>(null);

  // Generator controls
  const [genCount, setGenCount] = useState<number>(10);
  const [genNote, setGenNote] = useState('');
  const [genLinkedOrderId, setGenLinkedOrderId] = useState('');

  // Table filter
  const [statusFilter, setStatusFilter] = useState<
    'all' | MembershipCodeStatus
  >('all');
  const [search, setSearch] = useState('');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setPlanDraft(storeConfig.membership);
    setBenefitsKuText(storeConfig.membership.benefitsKu.join('\n'));
    setBenefitsArText(storeConfig.membership.benefitsAr.join('\n'));
    setBenefitsEnText(storeConfig.membership.benefitsEn.join('\n'));
  }, [storeConfig.membership]);

  const loadCodes = useCallback(async () => {
    setLoadingCodes(true);
    try {
      const list = await fetchAllMembershipCodesAdmin();
      setCodes(list);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to load membership codes'
      );
    } finally {
      setLoadingCodes(false);
    }
  }, []);

  useEffect(() => {
    void loadCodes();
  }, [loadCodes]);

  const cardOrders = useMemo(
    () =>
      orders
        .filter((o) => o.containsMembershipCard)
        .sort((a, b) => b.createdAtMs - a.createdAtMs),
    [orders]
  );

  const filteredCodes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return codes.filter((rec) => {
      const effStatus = getEffectiveMembershipCodeStatus(rec);
      if (statusFilter !== 'all' && effStatus !== statusFilter) return false;
      if (q) {
        const hay = `${rec.code} ${rec.activatedByName || ''} ${rec.activatedByPhone || ''} ${rec.note || ''} ${rec.linkedOrderId || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [codes, search, statusFilter]);

  const stats = useMemo(() => {
    let unused = 0;
    let active = 0;
    let expired = 0;
    let revoked = 0;
    for (const c of codes) {
      const st = getEffectiveMembershipCodeStatus(c);
      if (st === 'unused') unused += 1;
      else if (st === 'active') active += 1;
      else if (st === 'expired') expired += 1;
      else revoked += 1;
    }
    return { unused, active, expired, revoked };
  }, [codes]);

  const handleSavePlanSettings = async () => {
    setSavingPlan(true);
    setErrorMsg(null);
    setNotice(null);
    try {
      const splitLines = (txt: string) =>
        txt
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean);

      const nextMembership: MembershipPlanConfig = {
        ...planDraft,
        priceIqd: roundTo250Iqd(planDraft.priceIqd),
        benefitsKu: splitLines(benefitsKuText),
        benefitsAr: splitLines(benefitsArText),
        benefitsEn: splitLines(benefitsEnText),
      };

      await saveStoreMasterConfigAdmin(actor, {
        ...storeConfig,
        membership: nextMembership,
      });
      await onRefresh();
      const msg =
        language === 'ku'
          ? 'ڕێکخستنەکانی کارتی VIP پاشەکەوت کران!'
          : language === 'ar'
            ? 'تم حفظ إعدادات بطاقة VIP بنجاح!'
            : 'VIP Membership Card plan settings saved!';
      setNotice(msg);
      onToast?.(msg);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to save membership settings'
      );
    } finally {
      setSavingPlan(false);
    }
  };

  const handleGenerateCodes = async (
    countOverride?: number,
    orderOverride?: OrderRecord
  ) => {
    const count = countOverride ?? genCount;
    setGenerating(true);
    setErrorMsg(null);
    try {
      const created = await generateMembershipCodesAdmin(actor, {
        count,
        planId: planDraft.planId || 'suppermart-vip',
        planName: planDraft.cardNameEn || 'Suppermart VIP Card',
        priceIqd: planDraft.priceIqd,
        validityDays: planDraft.validityDays,
        discountPercent: planDraft.discountPercent,
        freeDelivery: planDraft.freeDelivery,
        cashbackMultiplier: planDraft.cashbackMultiplier,
        note: orderOverride
          ? `Card Order ${orderOverride.orderNumber} (${orderOverride.customerName})`
          : genNote,
        linkedOrderId: orderOverride ? orderOverride.orderNumber : genLinkedOrderId || null,
        existingCodes: codes.map((c) => c.code),
      });
      setCodes((prev) => [...created, ...prev]);
      setGenNote('');
      setGenLinkedOrderId('');
      const msg =
        created.length === 1
          ? `Generated code ${created[0].code}!`
          : `Generated ${created.length} unique VIP card codes!`;
      setNotice(msg);
      onToast?.(msg);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to generate codes'
      );
    } finally {
      setGenerating(false);
    }
  };

  const handleExportUnusedExcel = () => {
    const unused = codes.filter(
      (c) => getEffectiveMembershipCodeStatus(c) === 'unused'
    );
    if (unused.length === 0) {
      setErrorMsg('No unused codes available to export.');
      return;
    }
    const rows = unused.map((c, idx) => ({
      '#': idx + 1,
      Code: c.code,
      Plan: c.planName,
      'Price (IQD)': c.priceIqd,
      'Validity (Days)': c.validityDays,
      'VIP Discount (%)': c.discountPercent,
      'Free Delivery': c.freeDelivery ? 'YES' : 'NO',
      'Cashback Multiplier': `${c.cashbackMultiplier}x`,
      Note: c.note || '',
      'Linked Order': c.linkedOrderId || '',
      'Created Date': new Date(c.createdAtMs).toISOString().slice(0, 10),
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Unused VIP Codes');
    const filename = `suppermart-vip-codes-${new Date().toISOString().slice(0, 10)}.xlsx`;
    XLSX.writeFile(wb, filename);
    setNotice(`Exported ${unused.length} unused VIP codes to ${filename}`);
  };

  const handleExtendCode = async (rec: MembershipCodeRecord, extraDays = 30) => {
    setBusyCode(rec.code);
    setErrorMsg(null);
    try {
      const baseExpiry =
        rec.expiresAtMs && rec.expiresAtMs > Date.now()
          ? rec.expiresAtMs
          : Date.now();
      const nextExpiry = baseExpiry + extraDays * 86_400_000;
      await updateMembershipCodeAdmin(actor, rec.code, {
        status: 'active',
        expiresAtMs: nextExpiry,
        activatedByUid: rec.activatedByUid,
      });
      await loadCodes();
      setNotice(`Extended ${rec.code} by +${extraDays} days.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to extend code');
    } finally {
      setBusyCode(null);
    }
  };

  const handleRevokeCode = async (rec: MembershipCodeRecord) => {
    setBusyCode(rec.code);
    setErrorMsg(null);
    try {
      await updateMembershipCodeAdmin(actor, rec.code, {
        status: 'revoked',
        activatedByUid: rec.activatedByUid,
      });
      await loadCodes();
      setNotice(`Revoked code ${rec.code}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to revoke code');
    } finally {
      setBusyCode(null);
    }
  };

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      window.setTimeout(() => setCopiedCode(null), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div data-testid="admin-membership-cards-tab" className="space-y-6 pb-10">
      {/* Header Summary */}
      <div className="rounded-3xl bg-gradient-to-br from-emerald-900 via-emerald-800 to-teal-950 p-5 text-white shadow-lg ring-1 ring-amber-300/40">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-400/20 text-amber-300 ring-1 ring-amber-300/40">
              <Crown className="h-6 w-6" aria-hidden="true" />
            </div>
            <div>
              <h2 className="font-display text-lg font-extrabold text-white">
                {language === 'ku'
                  ? 'بەڕێوەبردنی کارتی فیزیکی VIP و کۆدەکان'
                  : language === 'ar'
                    ? 'إدارة بطاقات العضوية الفعلية VIP والأكواد'
                    : 'Physical VIP Membership Cards & Codes'}
              </h2>
              <p className="text-xs text-emerald-100/85">
                {language === 'ku'
                  ? 'کۆدی چاپکراو دروست بکە، ئێکسل دابەزێنە، داواکاری کارتی فیزیکی ببینە و ئەندامەکان بەڕێوەببە.'
                  : language === 'ar'
                    ? 'أنشئ أكواد البطاقات للطباعة، صدّر إكسل، تابع طلبات البطاقة الفعلية وأدر الأعضاء المفعلين.'
                    : 'Configure VIP card pricing & benefits, generate print-ready codes, export .xlsx batches, and fulfill physical card orders.'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-2 text-center">
            <div className="rounded-xl bg-white/10 px-3 py-2">
              <p className="text-[10px] font-bold text-emerald-200">Unused</p>
              <p className="text-base font-black tabular-nums">{stats.unused}</p>
            </div>
            <div className="rounded-xl bg-amber-400/20 px-3 py-2 ring-1 ring-amber-300/40">
              <p className="text-[10px] font-bold text-amber-200">Active</p>
              <p className="text-base font-black tabular-nums text-amber-200">
                {stats.active}
              </p>
            </div>
            <div className="rounded-xl bg-white/10 px-3 py-2">
              <p className="text-[10px] font-bold text-emerald-200">Expired</p>
              <p className="text-base font-black tabular-nums">{stats.expired}</p>
            </div>
            <div className="rounded-xl bg-white/10 px-3 py-2">
              <p className="text-[10px] font-bold text-emerald-200">Card Orders</p>
              <p className="text-base font-black tabular-nums">
                {cardOrders.length}
              </p>
            </div>
          </div>
        </div>
      </div>

      {notice && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-800"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{notice}</span>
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

      {/* SECTION 1: PENDING PHYSICAL CARD ORDERS */}
      {cardOrders.length > 0 && (
        <section className="space-y-3 rounded-2xl border border-amber-300 bg-amber-50/60 p-5 shadow-2xs">
          <div className="flex items-center gap-2">
            <Package className="h-4 w-4 text-amber-700" aria-hidden="true" />
            <h3 className="font-display text-sm font-extrabold text-amber-950">
              Physical Membership Card Orders ({cardOrders.length})
            </h3>
          </div>
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {cardOrders.slice(0, 8).map((order) => {
              const cleanPhone = order.phoneNormalized.replace(/[^\d]/g, '');
              return (
                <div
                  key={order.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-white p-3.5"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-black text-emerald-800">
                        {order.orderNumber}
                      </span>
                      <span className="rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-900">
                        {order.status}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-xs font-bold text-slate-900">
                      {order.customerName} ·{' '}
                      <span dir="ltr">{order.phoneDisplay}</span>
                    </p>
                    <p className="truncate text-[11px] text-slate-500">
                      {order.addressText} · {formatIqd(order.grandTotal, language)}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <a
                      href={`tel:${order.phoneDisplay}`}
                      className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                      title="Call customer"
                    >
                      <Phone className="h-4 w-4" />
                    </a>
                    <a
                      href={`https://wa.me/${cleanPhone}`}
                      target="_blank"
                      rel="noreferrer"
                      className="flex h-9 w-9 items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                      title="WhatsApp customer"
                    >
                      <MessageCircle className="h-4 w-4" />
                    </a>
                    <button
                      type="button"
                      disabled={generating}
                      onClick={() => void handleGenerateCodes(1, order)}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-amber-500 px-3 text-[11px] font-extrabold text-white hover:bg-amber-600 disabled:opacity-50"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>Generate Code</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* SECTION 2: MEMBERSHIP PLAN SETTINGS EDITOR */}
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-display text-base font-extrabold text-slate-900">
            1. Membership Card Settings (Live on Customer App)
          </h3>
          <button
            type="button"
            data-testid="save-membership-plan-btn"
            disabled={savingPlan}
            onClick={() => void handleSavePlanSettings()}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#15803D] px-4 text-xs font-extrabold text-white hover:bg-[#166534] disabled:opacity-60"
          >
            {savingPlan ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Save className="h-3.5 w-3.5" />
            )}
            <span>Save Card Settings</span>
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="space-y-1">
            <label className="block text-[11px] font-bold text-slate-600">
              Card Name (Kurdish)
            </label>
            <input
              type="text"
              dir="rtl"
              value={planDraft.cardNameKu}
              onChange={(e) =>
                setPlanDraft((p) => ({ ...p, cardNameKu: e.target.value }))
              }
              className="min-h-[38px] w-full rounded-lg border border-slate-300 px-3 text-xs font-bold"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-[11px] font-bold text-slate-600">
              Card Name (Arabic)
            </label>
            <input
              type="text"
              dir="rtl"
              value={planDraft.cardNameAr}
              onChange={(e) =>
                setPlanDraft((p) => ({ ...p, cardNameAr: e.target.value }))
              }
              className="min-h-[38px] w-full rounded-lg border border-slate-300 px-3 text-xs font-bold"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-[11px] font-bold text-slate-600">
              Card Name (English)
            </label>
            <input
              type="text"
              dir="ltr"
              value={planDraft.cardNameEn}
              onChange={(e) =>
                setPlanDraft((p) => ({ ...p, cardNameEn: e.target.value }))
              }
              className="min-h-[38px] w-full rounded-lg border border-slate-300 px-3 text-xs font-bold"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          <div className="space-y-1">
            <label className="block text-[11px] font-bold text-slate-600">
              Card Price (IQD)
            </label>
            <input
              type="number"
              step={250}
              min={1000}
              dir="ltr"
              value={planDraft.priceIqd}
              onChange={(e) =>
                setPlanDraft((p) => ({
                  ...p,
                  priceIqd: Number(e.target.value) || 0,
                }))
              }
              className="min-h-[38px] w-full rounded-lg border border-slate-300 px-3 text-xs font-black tabular-nums"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-[11px] font-bold text-slate-600">
              Validity (Days)
            </label>
            <select
              value={planDraft.validityDays}
              onChange={(e) =>
                setPlanDraft((p) => ({
                  ...p,
                  validityDays: Number(e.target.value) || 30,
                }))
              }
              className="min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-bold"
            >
              <option value={30}>30 Days (1 Month)</option>
              <option value={90}>90 Days (3 Months)</option>
              <option value={180}>180 Days (6 Months)</option>
              <option value={365}>365 Days (1 Year)</option>
            </select>
          </div>

          <div className="space-y-1">
            <label className="block text-[11px] font-bold text-slate-600">
              Extra VIP Discount (%)
            </label>
            <input
              type="number"
              min={0}
              max={50}
              dir="ltr"
              value={planDraft.discountPercent}
              onChange={(e) =>
                setPlanDraft((p) => ({
                  ...p,
                  discountPercent: Math.max(
                    0,
                    Math.min(50, Number(e.target.value) || 0)
                  ),
                }))
              }
              className="min-h-[38px] w-full rounded-lg border border-slate-300 px-3 text-xs font-black tabular-nums"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-[11px] font-bold text-slate-600">
              Cash Bank Multiplier
            </label>
            <input
              type="number"
              step={0.5}
              min={1}
              max={5}
              dir="ltr"
              value={planDraft.cashbackMultiplier}
              onChange={(e) =>
                setPlanDraft((p) => ({
                  ...p,
                  cashbackMultiplier: Math.max(
                    1,
                    Math.min(5, Number(e.target.value) || 1)
                  ),
                }))
              }
              className="min-h-[38px] w-full rounded-lg border border-slate-300 px-3 text-xs font-black tabular-nums"
            />
          </div>

          <div className="flex flex-col justify-end">
            <button
              type="button"
              onClick={() =>
                setPlanDraft((p) => ({ ...p, freeDelivery: !p.freeDelivery }))
              }
              className={`min-h-[38px] rounded-lg px-3 text-xs font-extrabold ${
                planDraft.freeDelivery
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-200 text-slate-700'
              }`}
            >
              Free Delivery: {planDraft.freeDelivery ? 'YES' : 'NO'}
            </button>
          </div>
        </div>

        {/* Custom Benefits Lists */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="space-y-1">
            <label className="block text-[11px] font-bold text-slate-600">
              Benefits List — Kurdish (one per line)
            </label>
            <textarea
              rows={4}
              dir="rtl"
              value={benefitsKuText}
              onChange={(e) => setBenefitsKuText(e.target.value)}
              className="w-full rounded-lg border border-slate-300 p-2.5 text-xs leading-relaxed"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-[11px] font-bold text-slate-600">
              Benefits List — Arabic (one per line)
            </label>
            <textarea
              rows={4}
              dir="rtl"
              value={benefitsArText}
              onChange={(e) => setBenefitsArText(e.target.value)}
              className="w-full rounded-lg border border-slate-300 p-2.5 text-xs leading-relaxed"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-[11px] font-bold text-slate-600">
              Benefits List — English (one per line)
            </label>
            <textarea
              rows={4}
              dir="ltr"
              value={benefitsEnText}
              onChange={(e) => setBenefitsEnText(e.target.value)}
              className="w-full rounded-lg border border-slate-300 p-2.5 text-xs leading-relaxed"
            />
          </div>
        </div>
      </section>

      {/* SECTION 3: CODE GENERATOR & BATCH EXCEL EXPORT */}
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-extrabold text-slate-900">
              2. Physical Card Code Generator & Print Export
            </h3>
            <p className="text-xs text-slate-500">
              Generate unique SM-VIP-XXXX activation codes to print onto physical cards.
            </p>
          </div>
          <button
            type="button"
            data-testid="export-unused-vip-codes-btn"
            onClick={handleExportUnusedExcel}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-4 text-xs font-extrabold text-emerald-800 hover:bg-emerald-100"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Export Unused Codes (.xlsx)</span>
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="flex flex-wrap items-center gap-1.5 md:col-span-5">
            {[1, 10, 25, 50].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setGenCount(n)}
                className={`min-h-[40px] flex-1 rounded-xl border px-3 text-xs font-extrabold transition ${
                  genCount === n
                    ? 'border-emerald-600 bg-emerald-600 text-white'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {n === 1 ? 'Single (1)' : `Batch (${n})`}
              </button>
            ))}
          </div>

          <input
            type="text"
            value={genNote}
            onChange={(e) => setGenNote(e.target.value)}
            placeholder="Optional print batch note (e.g. Print Run #2)"
            className="min-h-[40px] rounded-xl border border-slate-300 px-3 text-xs md:col-span-4"
          />

          <button
            type="button"
            data-testid="generate-vip-codes-btn"
            disabled={generating}
            onClick={() => void handleGenerateCodes()}
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-amber-500 px-4 text-xs font-extrabold text-white shadow-xs hover:bg-amber-600 disabled:opacity-60 md:col-span-3"
          >
            {generating ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Plus className="h-4 w-4" />
            )}
            <span>Generate {genCount} Code{genCount > 1 ? 's' : ''}</span>
          </button>
        </div>
      </section>

      {/* SECTION 4: LIVE CODES & ACTIVE MEMBERS TRACKER */}
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-display text-base font-extrabold text-slate-900">
            3. Live Codes & Active VIP Members ({filteredCodes.length})
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute start-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search code / name / phone…"
                className="min-h-[36px] rounded-lg border border-slate-300 pe-3 ps-8 text-xs"
              />
            </div>
            {(['all', 'unused', 'active', 'expired', 'revoked'] as const).map(
              (st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`min-h-[34px] rounded-lg px-2.5 text-[11px] font-extrabold capitalize ${
                    statusFilter === st
                      ? 'bg-emerald-700 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {st}
                </button>
              )
            )}
            <button
              type="button"
              onClick={() => void loadCodes()}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
              title="Refresh codes"
            >
              <RefreshCw
                className={`h-4 w-4 ${loadingCodes ? 'animate-spin' : ''}`}
              />
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] border-collapse text-start text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-extrabold uppercase tracking-wider text-slate-600">
                <th className="px-3 py-2.5">Code</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5">Member / Note</th>
                <th className="px-3 py-2.5">Perks</th>
                <th className="px-3 py-2.5">Activated / Expires</th>
                <th className="px-3 py-2.5 text-end">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredCodes.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="py-10 text-center text-xs font-semibold text-slate-400"
                  >
                    No membership codes found. Click “Generate” above to create physical card codes.
                  </td>
                </tr>
              ) : (
                filteredCodes.slice(0, 120).map((rec) => {
                  const effStatus = getEffectiveMembershipCodeStatus(rec);
                  const isBusy = busyCode === rec.code;
                  const cleanPhone = (rec.activatedByPhone || '').replace(
                    /[^\d]/g,
                    ''
                  );
                  return (
                    <tr key={rec.code} className="hover:bg-slate-50/60">
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-xs font-black text-slate-900">
                            {rec.code}
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleCopyCode(rec.code)}
                            className="rounded p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
                            title="Copy code"
                          >
                            {copiedCode === rec.code ? (
                              <Check className="h-3.5 w-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                      </td>

                      <td className="px-3 py-2.5">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase ${
                            effStatus === 'active'
                              ? 'bg-emerald-100 text-emerald-800'
                              : effStatus === 'unused'
                                ? 'bg-amber-100 text-amber-800'
                                : effStatus === 'expired'
                                  ? 'bg-slate-200 text-slate-700'
                                  : 'bg-red-100 text-red-700'
                          }`}
                        >
                          {effStatus}
                        </span>
                      </td>

                      <td className="px-3 py-2.5">
                        {rec.activatedByName ? (
                          <div>
                            <p className="font-bold text-slate-900">
                              {rec.activatedByName}
                            </p>
                            {rec.activatedByPhone && (
                              <div className="mt-0.5 flex items-center gap-2">
                                <span
                                  dir="ltr"
                                  className="text-[11px] font-semibold text-slate-600"
                                >
                                  {rec.activatedByPhone}
                                </span>
                                {cleanPhone && (
                                  <a
                                    href={`https://wa.me/${cleanPhone}`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="text-emerald-700 hover:underline"
                                  >
                                    WhatsApp
                                  </a>
                                )}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-500">
                            {rec.note || rec.linkedOrderId || 'Ready to print'}
                          </span>
                        )}
                      </td>

                      <td className="px-3 py-2.5">
                        <span className="font-bold text-slate-700">
                          {rec.discountPercent}% OFF · {rec.cashbackMultiplier}x CB
                          {rec.freeDelivery ? ' · Free Del.' : ''}
                        </span>
                        <p className="text-[10px] text-slate-400">
                          {rec.validityDays} days ·{' '}
                          {formatIqd(rec.priceIqd, language)}
                        </p>
                      </td>

                      <td className="px-3 py-2.5 tabular-nums text-[11px] text-slate-600">
                        {rec.activatedAtMs ? (
                          <div>
                            <p>
                              Start:{' '}
                              {new Date(rec.activatedAtMs)
                                .toISOString()
                                .slice(0, 10)}
                            </p>
                            {rec.expiresAtMs && (
                              <p className="font-bold text-emerald-800">
                                Exp:{' '}
                                {new Date(rec.expiresAtMs)
                                  .toISOString()
                                  .slice(0, 10)}
                              </p>
                            )}
                          </div>
                        ) : (
                          <span>—</span>
                        )}
                      </td>

                      <td className="px-3 py-2.5 text-end">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleExtendCode(rec, 30)}
                            className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
                            title="Extend +30 days"
                          >
                            <CalendarPlus className="h-3.5 w-3.5" />
                            <span>+30d</span>
                          </button>
                          {effStatus !== 'revoked' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleRevokeCode(rec)}
                              className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 text-[11px] font-bold text-red-700 hover:bg-red-100 disabled:opacity-50"
                              title="Revoke / disable code"
                            >
                              <Ban className="h-3.5 w-3.5" />
                              <span>Revoke</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
