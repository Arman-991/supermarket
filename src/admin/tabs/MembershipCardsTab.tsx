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
  UserCheck,
} from 'lucide-react';
import { CrownVipSvg } from '../../components/icons/BrandIcons';
import { useStoreConfig } from '../../context/StoreConfigContext';
import { formatIqd } from '../../i18n/format';
import {
  fetchAllMembershipCodes,
  generateCodeBatch,
  revokeOrExtendMembershipCode,
} from '../../services/membershipService';
import { saveStoreMasterConfigAdmin } from '../../services/storeConfigService';
import type {
  Language,
  MembershipCardTierId,
  MembershipCodeRecord,
  MembershipCodeStatus,
  MembershipTierRule,
  MembershipTiersMap,
  NormalUserBaselineRules,
  OrderRecord,
} from '../../types/grocery';
import {
  MEMBERSHIP_TIER_ORDER,
  parsePhysicalCardTierId,
} from '../../utils/pricingEngine';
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

const TIER_BADGE_STYLES: Record<MembershipCardTierId, string> = {
  silver: 'bg-slate-200 text-slate-900 border-slate-300',
  gold: 'bg-amber-200 text-amber-950 border-amber-400',
  platinum: 'bg-teal-900 text-cyan-100 border-cyan-500/50',
  vip: 'bg-neutral-950 text-amber-300 border-amber-400',
};

function inferOrderCardTier(order: OrderRecord): MembershipCardTierId {
  if (order.membershipTierId) return order.membershipTierId;
  const fromPlan = (order.membershipPlanId || '')
    .replace(/^suppermart-/i, '')
    .replace(/^card-/i, '')
    .toLowerCase();
  if (
    fromPlan === 'silver' ||
    fromPlan === 'gold' ||
    fromPlan === 'platinum' ||
    fromPlan === 'vip'
  ) {
    return fromPlan;
  }
  for (const item of order.items) {
    const parsed = parsePhysicalCardTierId(item.productId);
    if (parsed) return parsed;
  }
  return 'vip';
}

export function MembershipCardsTab({
  language,
  actor,
  orders,
  onRefresh,
  onToast,
}: MembershipCardsTabProps) {
  const { storeConfig } = useStoreConfig();

  const [normalDraft, setNormalDraft] = useState<NormalUserBaselineRules>(
    storeConfig.normalUserRules
  );
  const [tiersDraft, setTiersDraft] = useState<MembershipTiersMap>(
    storeConfig.membershipTiers
  );
  const [editingTier, setEditingTier] = useState<MembershipCardTierId>('gold');

  const [codes, setCodes] = useState<MembershipCodeRecord[]>([]);
  const [loadingCodes, setLoadingCodes] = useState(true);
  const [savingPlan, setSavingPlan] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [busyCode, setBusyCode] = useState<string | null>(null);

  // Generator controls
  const [genTier, setGenTier] = useState<MembershipCardTierId>('gold');
  const [genCount, setGenCount] = useState<number>(10);
  const [genNote, setGenNote] = useState('');
  const [genLinkedOrderId, setGenLinkedOrderId] = useState('');

  // Table filters
  const [statusFilter, setStatusFilter] = useState<
    'all' | MembershipCodeStatus
  >('all');
  const [tierFilter, setTierFilter] = useState<'all' | MembershipCardTierId>(
    'all'
  );
  const [search, setSearch] = useState('');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setNormalDraft(storeConfig.normalUserRules);
    setTiersDraft(storeConfig.membershipTiers);
  }, [storeConfig.normalUserRules, storeConfig.membershipTiers]);

  const loadCodes = useCallback(async () => {
    setLoadingCodes(true);
    try {
      const list = await fetchAllMembershipCodes();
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
      const recTier = rec.tierId ?? 'vip';
      if (statusFilter !== 'all' && effStatus !== statusFilter) return false;
      if (tierFilter !== 'all' && recTier !== tierFilter) return false;
      if (q) {
        const hay = `${rec.code} ${recTier} ${rec.activatedByName || ''} ${rec.activatedByPhone || ''} ${rec.note || ''} ${rec.linkedOrderId || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [codes, search, statusFilter, tierFilter]);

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

  const activeTierRule = tiersDraft[editingTier];

  const updateTierField = <K extends keyof MembershipTierRule>(
    tierId: MembershipCardTierId,
    field: K,
    value: MembershipTierRule[K]
  ) => {
    setTiersDraft((prev) => ({
      ...prev,
      [tierId]: {
        ...prev[tierId],
        [field]: value,
      },
    }));
  };

  const handleSaveAllMembershipRules = async () => {
    setSavingPlan(true);
    setErrorMsg(null);
    setNotice(null);
    try {
      const cleanNormal: NormalUserBaselineRules = {
        ...normalDraft,
        freeDeliveryMinIqd: roundTo250Iqd(normalDraft.freeDeliveryMinIqd),
        baseDeliveryFeeIqd: roundTo250Iqd(normalDraft.baseDeliveryFeeIqd),
      };

      const cleanTiers = { ...tiersDraft };
      for (const tid of MEMBERSHIP_TIER_ORDER) {
        cleanTiers[tid] = {
          ...cleanTiers[tid],
          priceIqd: roundTo250Iqd(cleanTiers[tid].priceIqd),
          freeDeliveryMinIqd: roundTo250Iqd(cleanTiers[tid].freeDeliveryMinIqd),
        };
      }

      const vipRule = cleanTiers.vip;
      await saveStoreMasterConfigAdmin(actor, {
        ...storeConfig,
        deliveryFeeIqd: cleanNormal.baseDeliveryFeeIqd,
        freeDeliveryThresholdIqd: cleanNormal.freeDeliveryMinIqd,
        cashBankPercent: cleanNormal.cashBankPercent,
        normalUserRules: cleanNormal,
        membershipTiers: cleanTiers,
        membership: {
          ...storeConfig.membership,
          enabled: vipRule.enabled,
          cardNameKu: vipRule.nameKu,
          cardNameAr: vipRule.nameAr,
          cardNameEn: vipRule.nameEn,
          priceIqd: vipRule.priceIqd,
          validityDays: vipRule.validityDays,
          discountPercent: vipRule.discountPercent,
          freeDelivery: vipRule.freeDeliveryMinIqd === 0,
          cashbackMultiplier: Math.max(
            1,
            Number(
              (
                vipRule.cashBankPercent /
                Math.max(0.5, cleanNormal.cashBankPercent || 1)
              ).toFixed(1)
            )
          ),
          benefitsKu: vipRule.benefitsKu,
          benefitsAr: vipRule.benefitsAr,
          benefitsEn: vipRule.benefitsEn,
        },
      });
      await onRefresh();
      const msg =
        language === 'ku'
          ? 'هەموو ٤ ئاستی کارت و یاسای بەکارهێنەری ئاسایی پاشەکەوت کران!'
          : language === 'ar'
            ? 'تم حفظ قواعد البطاقات الـ٤ وخطة المستخدم العادي بنجاح!'
            : 'Saved Normal User Baseline + all 4 Metallic Membership Tiers live!';
      setNotice(msg);
      onToast?.(msg);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Failed to save 4-tier membership settings'
      );
    } finally {
      setSavingPlan(false);
    }
  };

  const handleGenerateCodes = async (
    countOverride?: number,
    orderOverride?: OrderRecord,
    tierOverride?: MembershipCardTierId
  ) => {
    const count = countOverride ?? genCount;
    const tierId =
      tierOverride ?? (orderOverride ? inferOrderCardTier(orderOverride) : genTier);
    const tierRule = tiersDraft[tierId];

    setGenerating(true);
    setErrorMsg(null);
    try {
      const created = await generateCodeBatch(actor, {
        tierId,
        count,
        validityDays: tierRule.validityDays,
        storeConfig: { membershipTiers: tiersDraft },
        note: orderOverride
          ? `Card Order ${orderOverride.orderNumber} (${orderOverride.customerName})`
          : genNote,
        linkedOrderId: orderOverride
          ? orderOverride.orderNumber
          : genLinkedOrderId || null,
        existingCodes: codes.map((c) => c.code),
      });
      setCodes((prev) => [...created, ...prev]);
      setGenNote('');
      setGenLinkedOrderId('');
      const msg =
        created.length === 1
          ? `Generated ${tierId.toUpperCase()} code ${created[0].code}!`
          : `Generated ${created.length} unique ${tierId.toUpperCase()} card codes!`;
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
      (c) =>
        getEffectiveMembershipCodeStatus(c) === 'unused' &&
        (tierFilter === 'all' || (c.tierId ?? 'vip') === tierFilter)
    );
    if (unused.length === 0) {
      setErrorMsg('No unused codes available to export for the current filter.');
      return;
    }
    const rows = unused.map((c, idx) => ({
      '#': idx + 1,
      Tier: (c.tierId ?? 'vip').toUpperCase(),
      Code: c.code,
      Plan: c.planName,
      'Price (IQD)': c.priceIqd,
      'Validity (Days)': c.validityDays,
      'Discount (%)': c.discountPercent,
      'Free Delivery Min (IQD)':
        c.freeDeliveryMinIqd ?? (c.freeDelivery ? 0 : 30000),
      'Cash Bank (%)': c.cashBankPercent ?? c.cashbackMultiplier,
      Note: c.note || '',
      'Linked Order': c.linkedOrderId || '',
      'Created Date': new Date(c.createdAtMs).toISOString().slice(0, 10),
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Unused Membership Codes');
    const filename = `suppermart-membership-codes-${tierFilter}-${new Date().toISOString().slice(0, 10)}.xlsx`;
    XLSX.writeFile(wb, filename);
    setNotice(`Exported ${unused.length} unused membership codes to ${filename}`);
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
      await revokeOrExtendMembershipCode(actor, rec.code, {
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
      await revokeOrExtendMembershipCode(actor, rec.code, {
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
      <div className="rounded-3xl bg-gradient-to-br from-neutral-950 via-emerald-950 to-teal-950 p-5 text-white shadow-lg ring-1 ring-amber-400/40">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-400/20 text-amber-300 ring-1 ring-amber-300/40">
              <Crown className="h-6 w-6" aria-hidden="true" />
            </div>
            <div>
              <h2 className="font-display text-lg font-extrabold text-white">
                {language === 'ku'
                  ? 'کارتە ٤ ئاستە کانزاییەکان (Silver / Gold / Platinum / VIP)'
                  : language === 'ar'
                    ? 'بطاقات العضوية الـ٤ الفاخرة (Silver / Gold / Platinum / VIP)'
                    : '4-Tier Luxury Membership Cards & Printed Codes'}
              </h2>
              <p className="text-xs text-emerald-100/85">
                {language === 'ku'
                  ? 'یاسای بەکارهێنەری ئاسایی (٣٠٬٠٠٠ د.ع / ١٪) و هەر ٤ ئاستی کارت بگۆڕە، کۆدی چاپکراو دروست بکە و داواکارییەکان ببەستە.'
                  : language === 'ar'
                    ? 'تحكم بخطة المستخدم العادي (30,000 د.ع / 1%) وفئات البطاقات الـ4 مع توليد أكواد الطباعة وتتبع الطلبات.'
                    : 'Configure Normal User Baseline (30,000 IQD / 1% Cash Bank) & all 4 metallic tiers, generate print-ready tier code batches, and fulfill physical card orders.'}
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
              const orderedTier = inferOrderCardTier(order);
              return (
                <div
                  key={order.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-white p-3.5"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-xs font-black text-emerald-800">
                        {order.orderNumber}
                      </span>
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[10px] font-black uppercase ${TIER_BADGE_STYLES[orderedTier]}`}
                      >
                        {orderedTier}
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
                      onClick={() =>
                        void handleGenerateCodes(1, order, orderedTier)
                      }
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-amber-500 px-3 text-[11px] font-extrabold text-white hover:bg-amber-600 disabled:opacity-50"
                    >
                      <CrownVipSvg className="h-3.5 w-3.5" />
                      <span>Generate {orderedTier.toUpperCase()} Code</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* SECTION 2: NORMAL USER BASELINE + 4-TIER RULES EDITOR */}
      <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-extrabold text-slate-900">
              1. Normal User Baseline & 4-Tier Membership Rules (Live Pricing Engine)
            </h3>
            <p className="text-xs text-slate-500">
              Changes sync immediately to the Cart calculator, savings banner, and 4-tier metallic cards.
            </p>
          </div>
          <button
            type="button"
            data-testid="save-membership-plan-btn"
            disabled={savingPlan}
            onClick={() => void handleSaveAllMembershipRules()}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#15803D] px-4 text-xs font-extrabold text-white hover:bg-[#166534] disabled:opacity-60"
          >
            {savingPlan ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Save className="h-3.5 w-3.5" />
            )}
            <span>Save Baseline & All 4 Tiers</span>
          </button>
        </div>

        {/* Normal User Baseline Row */}
        <div className="rounded-2xl border border-slate-200 bg-slate-50/75 p-4">
          <div className="mb-3 flex items-center gap-2">
            <UserCheck className="h-4 w-4 text-slate-600" aria-hidden="true" />
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
              Normal User Baseline (No Active Card)
            </h4>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="space-y-1">
              <label className="block text-[11px] font-bold text-slate-600">
                Free Delivery Min (IQD)
              </label>
              <input
                type="number"
                step={250}
                min={0}
                dir="ltr"
                value={normalDraft.freeDeliveryMinIqd}
                onChange={(e) =>
                  setNormalDraft((p) => ({
                    ...p,
                    freeDeliveryMinIqd: Number(e.target.value) || 0,
                  }))
                }
                className="min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-black tabular-nums"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-[11px] font-bold text-slate-600">
                Base Delivery Fee (IQD)
              </label>
              <input
                type="number"
                step={250}
                min={0}
                dir="ltr"
                value={normalDraft.baseDeliveryFeeIqd}
                onChange={(e) =>
                  setNormalDraft((p) => ({
                    ...p,
                    baseDeliveryFeeIqd: Number(e.target.value) || 0,
                  }))
                }
                className="min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-black tabular-nums"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-[11px] font-bold text-slate-600">
                Normal Discount (%)
              </label>
              <input
                type="number"
                min={0}
                max={25}
                dir="ltr"
                value={normalDraft.discountPercent}
                onChange={(e) =>
                  setNormalDraft((p) => ({
                    ...p,
                    discountPercent: Math.max(0, Number(e.target.value) || 0),
                  }))
                }
                className="min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-black tabular-nums"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-[11px] font-bold text-slate-600">
                Normal Cash Bank (%)
              </label>
              <input
                type="number"
                step={0.5}
                min={0}
                max={25}
                dir="ltr"
                value={normalDraft.cashBankPercent}
                onChange={(e) =>
                  setNormalDraft((p) => ({
                    ...p,
                    cashBankPercent: Math.max(0, Number(e.target.value) || 0),
                  }))
                }
                className="min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-black tabular-nums"
              />
            </div>
          </div>
        </div>

        {/* 4-Tier Selector Tabs */}
        <div className="grid grid-cols-4 gap-2">
          {MEMBERSHIP_TIER_ORDER.map((tid) => {
            const rule = tiersDraft[tid];
            const isSelected = editingTier === tid;
            return (
              <button
                key={tid}
                type="button"
                data-testid={`admin-edit-tier-${tid}`}
                onClick={() => setEditingTier(tid)}
                className={`flex flex-col items-center justify-center rounded-2xl border-2 px-3 py-2.5 text-center transition ${
                  isSelected
                    ? `${TIER_BADGE_STYLES[tid]} shadow-sm`
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <span className="text-xs font-black uppercase">{tid}</span>
                <span
                  dir="ltr"
                  className="mt-0.5 text-[10px] font-bold opacity-85 tabular-nums"
                >
                  {formatIqd(rule.priceIqd, 'en')} · {rule.discountPercent}% OFF
                </span>
              </button>
            );
          })}
        </div>

        {/* Selected Tier Editor Form */}
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-slate-50/40 p-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <label className="block text-[11px] font-bold text-slate-600">
                Card Name (Kurdish)
              </label>
              <input
                type="text"
                dir="rtl"
                value={activeTierRule.nameKu}
                onChange={(e) =>
                  updateTierField(editingTier, 'nameKu', e.target.value)
                }
                className="min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-bold"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-[11px] font-bold text-slate-600">
                Card Name (Arabic)
              </label>
              <input
                type="text"
                dir="rtl"
                value={activeTierRule.nameAr}
                onChange={(e) =>
                  updateTierField(editingTier, 'nameAr', e.target.value)
                }
                className="min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-bold"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-[11px] font-bold text-slate-600">
                Card Name (English)
              </label>
              <input
                type="text"
                dir="ltr"
                value={activeTierRule.nameEn}
                onChange={(e) =>
                  updateTierField(editingTier, 'nameEn', e.target.value)
                }
                className="min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-bold"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-6">
            <div className="space-y-1">
              <label className="block text-[11px] font-bold text-slate-600">
                Card Price (IQD)
              </label>
              <input
                type="number"
                step={250}
                min={1000}
                dir="ltr"
                value={activeTierRule.priceIqd}
                onChange={(e) =>
                  updateTierField(
                    editingTier,
                    'priceIqd',
                    Number(e.target.value) || 0
                  )
                }
                className="min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-black tabular-nums"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-[11px] font-bold text-slate-600">
                Validity (Days)
              </label>
              <input
                type="number"
                min={1}
                max={1095}
                dir="ltr"
                value={activeTierRule.validityDays}
                onChange={(e) =>
                  updateTierField(
                    editingTier,
                    'validityDays',
                    Math.max(1, Number(e.target.value) || 30)
                  )
                }
                className="min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-black tabular-nums"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-[11px] font-bold text-slate-600">
                Discount (%)
              </label>
              <input
                type="number"
                min={0}
                max={50}
                dir="ltr"
                value={activeTierRule.discountPercent}
                onChange={(e) =>
                  updateTierField(
                    editingTier,
                    'discountPercent',
                    Math.max(0, Math.min(50, Number(e.target.value) || 0))
                  )
                }
                className="min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-black tabular-nums"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-[11px] font-bold text-slate-600">
                Free Del. Min (0=Always)
              </label>
              <input
                type="number"
                step={250}
                min={0}
                dir="ltr"
                value={activeTierRule.freeDeliveryMinIqd}
                onChange={(e) =>
                  updateTierField(
                    editingTier,
                    'freeDeliveryMinIqd',
                    Math.max(0, Number(e.target.value) || 0)
                  )
                }
                className="min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-black tabular-nums"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-[11px] font-bold text-slate-600">
                Cash Bank (%)
              </label>
              <input
                type="number"
                step={0.5}
                min={0}
                max={25}
                dir="ltr"
                value={activeTierRule.cashBankPercent}
                onChange={(e) =>
                  updateTierField(
                    editingTier,
                    'cashBankPercent',
                    Math.max(0, Math.min(25, Number(e.target.value) || 0))
                  )
                }
                className="min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-black tabular-nums"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-[11px] font-bold text-slate-600">
                Code Prefix
              </label>
              <input
                type="text"
                dir="ltr"
                value={activeTierRule.codePrefix}
                onChange={(e) =>
                  updateTierField(
                    editingTier,
                    'codePrefix',
                    e.target.value.toUpperCase()
                  )
                }
                className="min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-xs font-black uppercase"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <label className="block text-[11px] font-bold text-slate-600">
                Benefits — Kurdish (one per line)
              </label>
              <textarea
                rows={3}
                dir="rtl"
                value={activeTierRule.benefitsKu.join('\n')}
                onChange={(e) =>
                  updateTierField(
                    editingTier,
                    'benefitsKu',
                    e.target.value
                      .split('\n')
                      .map((s) => s.trim())
                      .filter(Boolean)
                  )
                }
                className="w-full rounded-lg border border-slate-300 bg-white p-2.5 text-xs leading-relaxed"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-[11px] font-bold text-slate-600">
                Benefits — Arabic (one per line)
              </label>
              <textarea
                rows={3}
                dir="rtl"
                value={activeTierRule.benefitsAr.join('\n')}
                onChange={(e) =>
                  updateTierField(
                    editingTier,
                    'benefitsAr',
                    e.target.value
                      .split('\n')
                      .map((s) => s.trim())
                      .filter(Boolean)
                  )
                }
                className="w-full rounded-lg border border-slate-300 bg-white p-2.5 text-xs leading-relaxed"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-[11px] font-bold text-slate-600">
                Benefits — English (one per line)
              </label>
              <textarea
                rows={3}
                dir="ltr"
                value={activeTierRule.benefitsEn.join('\n')}
                onChange={(e) =>
                  updateTierField(
                    editingTier,
                    'benefitsEn',
                    e.target.value
                      .split('\n')
                      .map((s) => s.trim())
                      .filter(Boolean)
                  )
                }
                className="w-full rounded-lg border border-slate-300 bg-white p-2.5 text-xs leading-relaxed"
              />
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 3: 4-TIER PRINT CODE GENERATOR & EXCEL EXPORT */}
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-extrabold text-slate-900">
              2. 4-Tier Printed Code Generator & Excel Export
            </h3>
            <p className="text-xs text-slate-500">
              Generate unique tier-prefixed codes (SM-SLV-, SM-GLD-, SM-PLT-, SM-VIP-) for physical printing.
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
          <div className="md:col-span-3">
            <select
              data-testid="gen-tier-select"
              value={genTier}
              onChange={(e) =>
                setGenTier(e.target.value as MembershipCardTierId)
              }
              className="min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-black uppercase"
            >
              {MEMBERSHIP_TIER_ORDER.map((tid) => (
                <option key={tid} value={tid}>
                  {tid.toUpperCase()} ({tiersDraft[tid].codePrefix}XXXX)
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 md:col-span-4">
            {[1, 10, 25, 50].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setGenCount(n)}
                className={`min-h-[40px] flex-1 rounded-xl border px-2 text-xs font-extrabold transition ${
                  genCount === n
                    ? 'border-emerald-600 bg-emerald-600 text-white'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {n === 1 ? '1' : `${n}`}
              </button>
            ))}
          </div>

          <input
            type="text"
            value={genNote}
            onChange={(e) => setGenNote(e.target.value)}
            placeholder="Batch note (e.g. Gold Print #4)"
            className="min-h-[40px] rounded-xl border border-slate-300 px-3 text-xs md:col-span-3"
          />

          <button
            type="button"
            data-testid="generate-vip-codes-btn"
            disabled={generating}
            onClick={() => void handleGenerateCodes()}
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-amber-500 px-4 text-xs font-extrabold text-white shadow-xs hover:bg-amber-600 disabled:opacity-60 md:col-span-2"
          >
            {generating ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Plus className="h-4 w-4" />
            )}
            <span>
              +{genCount} {genTier.toUpperCase()}
            </span>
          </button>
        </div>
      </section>

      {/* SECTION 4: LIVE CODES & ACTIVE MEMBERS TRACKER */}
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-display text-base font-extrabold text-slate-900">
            3. Live Codes & Active Members ({filteredCodes.length})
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
            <select
              value={tierFilter}
              onChange={(e) =>
                setTierFilter(e.target.value as 'all' | MembershipCardTierId)
              }
              className="min-h-[36px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-bold uppercase"
            >
              <option value="all">All Tiers</option>
              {MEMBERSHIP_TIER_ORDER.map((tid) => (
                <option key={tid} value={tid}>
                  {tid.toUpperCase()}
                </option>
              ))}
            </select>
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
          <table className="w-full min-w-[820px] border-collapse text-start text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-extrabold uppercase tracking-wider text-slate-600">
                <th className="px-3 py-2.5">Tier & Code</th>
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
                    No membership codes found. Pick a tier and generate physical card codes above.
                  </td>
                </tr>
              ) : (
                filteredCodes.slice(0, 120).map((rec) => {
                  const effStatus = getEffectiveMembershipCodeStatus(rec);
                  const recTier = rec.tierId ?? 'vip';
                  const isBusy = busyCode === rec.code;
                  const cleanPhone = (rec.activatedByPhone || '').replace(
                    /[^\d]/g,
                    ''
                  );
                  return (
                    <tr key={rec.code} className="hover:bg-slate-50/60">
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`rounded border px-1.5 py-0.5 text-[9px] font-black uppercase ${TIER_BADGE_STYLES[recTier]}`}
                          >
                            {recTier}
                          </span>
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
                          {rec.discountPercent}% OFF ·{' '}
                          {rec.cashBankPercent ?? rec.cashbackMultiplier}% CB
                          {(rec.freeDeliveryMinIqd ?? (rec.freeDelivery ? 0 : 30000)) === 0
                            ? ' · Free Del.'
                            : ` · Free ≥ ${formatIqd(rec.freeDeliveryMinIqd ?? 30000, language)}`}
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
