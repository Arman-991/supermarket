import { useCallback, useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Award,
  Banknote,
  Calendar,
  CheckCircle2,
  Download,
  Eye,
  Loader2,
  MessageCircle,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  Save,
  Settings2,
  Trophy,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useStoreConfig } from '../../context/StoreConfigContext';
import { formatIqd } from '../../i18n/format';
import {
  fetchPromoMonthBundleAdmin,
  getMonthKey,
  normalizePromoterCode,
  rankPromoterLeaderboard,
  recalculateMonthStats,
  savePromoterAdmin,
  settlePromoterMonth,
  togglePromoterActiveAdmin,
  type PromoterLeaderboardRow,
} from '../../services/promoService';
import { saveStoreMasterConfigAdmin } from '../../services/storeConfigService';
import type {
  Language,
  OrderRecord,
  PromoMonthlyStatRecord,
  PromoPayoutRecord,
  PromoRulesConfig,
  PromoterRateMode,
  PromoterRecord,
  UserProfile,
} from '../../types/grocery';
import { roundTo250Iqd } from '../../utils/storeConfigEngine';
import type { AdminActor } from '../services/adminFirestoreService';

interface TopPersonPromoTabProps {
  language: Language;
  actor: AdminActor;
  orders: OrderRecord[];
  users: UserProfile[];
  onRefresh: () => Promise<void>;
  onToast?: (msg: string) => void;
}

interface PromoterFormState {
  isEditing: boolean;
  code: string;
  fullName: string;
  phone: string;
  customerUid: string;
  rateMode: PromoterRateMode;
  customRateIqd: number;
  active: boolean;
  notes: string;
}

const EMPTY_FORM: PromoterFormState = {
  isEditing: false,
  code: '',
  fullName: '',
  phone: '',
  customerUid: '',
  rateMode: 'auto_tier',
  customRateIqd: 250,
  active: true,
  notes: '',
};

function buildWhatsAppMonthlyReportUrl(
  row: PromoterLeaderboardRow,
  language: Language
): string {
  const digits = row.promoter.phone.replace(/[^\d]/g, '');
  const cleanPhone = digits.startsWith('0')
    ? `964${digits.slice(1)}`
    : digits.startsWith('964')
      ? digits
      : `964${digits}`;
  const earned = formatIqd(row.calculatedEarningsIqd, language);
  const rate = formatIqd(row.effectiveRateIqd, language);

  const msg =
    language === 'ku'
      ? `سڵاو ${row.promoter.fullName}!\nراپۆرتی مانگانەی پڕۆمۆی سوپەرمارت (${row.monthKey}):\n• کۆد: ${row.promoter.code}\n• پلەی مانگانە: #${row.rank}\n• کڕیاری شایستە (≥ ٣٠٬٠٠٠ د.ع): ${row.qualifiedBuyerCount} کەس\n• نرخ بۆ هەر کەسێک: ${rate}\n• کۆی پاداشت: ${earned}\nسوپاس بۆ هاوبەشیت لەگەڵ سوپەرمارت!`
      : language === 'ar'
        ? `مرحباً ${row.promoter.fullName}!\nتقريرك الشهري لمكافآت المروجين في سوبرمارت (${row.monthKey}):\n• الكود: ${row.promoter.code}\n• الترتيب الشهري: #${row.rank}\n• المشترون المؤهلون (≥ 30,000 د.ع): ${row.qualifiedBuyerCount}\n• المكافأة لكل شخص: ${rate}\n• إجمالي المستحق: ${earned}\nشكراً لشراكتك مع سوبرمارت!`
        : `Hello ${row.promoter.fullName}!\nYour Suppermart Top Person Promo monthly report (${row.monthKey}):\n• Code: ${row.promoter.code}\n• Rank: #${row.rank}\n• Qualified Buyers (≥ 30,000 IQD): ${row.qualifiedBuyerCount}\n• Active Rate: ${rate}/person\n• Total Monthly Payout: ${earned}\nThank you for growing Suppermart Erbil!`;

  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(msg)}`;
}

function getRankMedal(rank: number): { label: string; className: string } {
  if (rank === 1) {
    return {
      label: '#1',
      className:
        'bg-gradient-to-br from-amber-300 via-yellow-400 to-amber-500 text-amber-950 ring-2 ring-amber-200',
    };
  }
  if (rank === 2) {
    return {
      label: '#2',
      className:
        'bg-gradient-to-br from-slate-200 via-slate-300 to-slate-400 text-slate-900 ring-1 ring-slate-300',
    };
  }
  if (rank === 3) {
    return {
      label: '#3',
      className:
        'bg-gradient-to-br from-orange-300 via-amber-500 to-orange-700 text-white ring-1 ring-orange-300',
    };
  }
  return {
    label: `#${rank}`,
    className: 'bg-slate-100 text-slate-600',
  };
}

export function TopPersonPromoTab({
  language,
  actor,
  orders,
  users,
  onRefresh,
  onToast,
}: TopPersonPromoTabProps) {
  const { storeConfig } = useStoreConfig();

  const [monthKey, setMonthKey] = useState<string>(() => getMonthKey());
  const [promoters, setPromoters] = useState<PromoterRecord[]>([]);
  const [statsByCode, setStatsByCode] = useState<
    Map<string, PromoMonthlyStatRecord>
  >(new Map());
  const [payoutsByCode, setPayoutsByCode] = useState<
    Map<string, PromoPayoutRecord>
  >(new Map());
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);

  // Global Rules Editor
  const [rulesOpen, setRulesOpen] = useState(false);
  const [rulesDraft, setRulesDraft] = useState<PromoRulesConfig>(
    storeConfig.promoRules
  );
  const [savingRules, setSavingRules] = useState(false);

  // Create/Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<PromoterFormState>(EMPTY_FORM);
  const [savingPromoter, setSavingPromoter] = useState(false);

  // Inspect Buyers Modal
  const [inspectRow, setInspectRow] = useState<PromoterLeaderboardRow | null>(
    null
  );

  // Settlement busy tracker
  const [settlingCode, setSettlingCode] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setRulesDraft(storeConfig.promoRules);
  }, [storeConfig.promoRules]);

  const loadMonthBundle = useCallback(async (targetMonth: string) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const bundle = await fetchPromoMonthBundleAdmin(targetMonth);
      setPromoters(bundle.promoters);
      setStatsByCode(bundle.statsByCode);
      setPayoutsByCode(bundle.payoutsByCode);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to load promoter stats'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMonthBundle(monthKey);
  }, [monthKey, loadMonthBundle]);

  const leaderboard = useMemo(
    () =>
      rankPromoterLeaderboard(
        promoters,
        statsByCode,
        payoutsByCode,
        monthKey,
        storeConfig.promoRules
      ),
    [promoters, statsByCode, payoutsByCode, monthKey, storeConfig.promoRules]
  );

  const kpis = useMemo(() => {
    let activePromoters = 0;
    let totalQualifiedBuyers = 0;
    let topTierPromoters = 0;
    let totalPayableIqd = 0;
    let totalSettledIqd = 0;

    for (const row of leaderboard) {
      if (row.promoter.active) activePromoters += 1;
      totalQualifiedBuyers += row.qualifiedBuyerCount;
      if (
        row.qualifiedBuyerCount >= storeConfig.promoRules.topTierMinBuyers ||
        row.effectiveRateIqd >= storeConfig.promoRules.topRewardPerPersonIqd
      ) {
        if (row.qualifiedBuyerCount > 0) topTierPromoters += 1;
      }
      if (
        row.payoutStatus === 'paid_cash' ||
        row.payoutStatus === 'credited_cashbank'
      ) {
        totalSettledIqd += row.payout?.amountIqd || row.calculatedEarningsIqd;
      } else {
        totalPayableIqd += row.calculatedEarningsIqd;
      }
    }

    return {
      activePromoters,
      totalQualifiedBuyers,
      topTierPromoters,
      totalPayableIqd,
      totalSettledIqd,
    };
  }, [leaderboard, storeConfig.promoRules]);

  const handleSaveGlobalRules = async () => {
    setSavingRules(true);
    setErrorMsg(null);
    try {
      const nextRules: PromoRulesConfig = {
        ...rulesDraft,
        minMonthlyOrderIqd: roundTo250Iqd(rulesDraft.minMonthlyOrderIqd),
        baseRewardPerPersonIqd: roundTo250Iqd(rulesDraft.baseRewardPerPersonIqd),
        topRewardPerPersonIqd: roundTo250Iqd(rulesDraft.topRewardPerPersonIqd),
        topTierMinBuyers: Math.max(1, Math.round(rulesDraft.topTierMinBuyers)),
        qualificationMode: 'single_or_cumulative',
      };
      await saveStoreMasterConfigAdmin(actor, {
        ...storeConfig,
        promoRules: nextRules,
      });
      await onRefresh();
      const msg = 'Saved Top Person Promo global rules live!';
      setNotice(msg);
      onToast?.(msg);
      setRulesOpen(false);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to save promo rules'
      );
    } finally {
      setSavingRules(false);
    }
  };

  const handleSyncMonth = async () => {
    setSyncing(true);
    setErrorMsg(null);
    try {
      const count = await recalculateMonthStats(
        actor,
        monthKey,
        orders,
        promoters,
        storeConfig.promoRules
      );
      await loadMonthBundle(monthKey);
      const msg = `Synced ${count} promoter monthly ledger(s) from Delivered orders for ${monthKey}!`;
      setNotice(msg);
      onToast?.(msg);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Month sync failed');
    } finally {
      setSyncing(false);
    }
  };

  const openCreateModal = () => {
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEditModal = (p: PromoterRecord) => {
    setForm({
      isEditing: true,
      code: p.code,
      fullName: p.fullName,
      phone: p.phone,
      customerUid: p.customerUid || '',
      rateMode: p.rateMode,
      customRateIqd: p.customRateIqd ?? 250,
      active: p.active,
      notes: p.notes || '',
    });
    setModalOpen(true);
  };

  const handleSavePromoter = async () => {
    if (!form.code.trim() || !form.fullName.trim() || !form.phone.trim()) {
      setErrorMsg('Promo Code, Full Name, and Phone Number are required.');
      return;
    }
    setSavingPromoter(true);
    setErrorMsg(null);
    try {
      // Auto-match customerUid by phone if left blank
      let matchedUid = form.customerUid.trim() || null;
      if (!matchedUid) {
        const digits = form.phone.replace(/[^\d]/g, '').slice(-10);
        const found = users.find((u) =>
          (u.phoneNormalized || u.phoneDisplay || '')
            .replace(/[^\d]/g, '')
            .endsWith(digits)
        );
        if (found) matchedUid = found.uid;
      }

      await savePromoterAdmin(actor, {
        code: form.code,
        fullName: form.fullName,
        phone: form.phone,
        customerUid: matchedUid,
        rateMode: form.rateMode,
        customRateIqd:
          form.rateMode === 'custom' ? form.customRateIqd : undefined,
        active: form.active,
        notes: form.notes,
      });
      await loadMonthBundle(monthKey);
      setModalOpen(false);
      const msg = `Saved promoter ${normalizePromoterCode(form.code)}!`;
      setNotice(msg);
      onToast?.(msg);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to save promoter'
      );
    } finally {
      setSavingPromoter(false);
    }
  };

  const handleToggleActive = async (p: PromoterRecord) => {
    try {
      await togglePromoterActiveAdmin(actor, p.code, !p.active);
      await loadMonthBundle(monthKey);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Toggle failed');
    }
  };

  const handleSettle = async (
    row: PromoterLeaderboardRow,
    method: 'paid_cash' | 'credited_cashbank'
  ) => {
    setSettlingCode(row.promoter.code);
    setErrorMsg(null);
    try {
      await settlePromoterMonth(actor, {
        promoter: row.promoter,
        monthKey,
        qualifiedBuyerCount: row.qualifiedBuyerCount,
        ratePerPersonIqd: row.effectiveRateIqd,
        amountIqd: row.calculatedEarningsIqd,
        method,
      });
      await loadMonthBundle(monthKey);
      const msg =
        method === 'credited_cashbank'
          ? `Credited ${formatIqd(row.calculatedEarningsIqd, 'en')} to ${row.promoter.fullName}'s Cash Bank!`
          : `Marked ${formatIqd(row.calculatedEarningsIqd, 'en')} Paid (Cash) for ${row.promoter.fullName}!`;
      setNotice(msg);
      onToast?.(msg);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Settlement failed');
    } finally {
      setSettlingCode(null);
    }
  };

  const handleExportExcel = () => {
    if (leaderboard.length === 0) {
      setErrorMsg('No promoter data to export for this month.');
      return;
    }
    const rows = leaderboard.map((r) => ({
      Rank: `#${r.rank}`,
      Month: r.monthKey,
      Code: r.promoter.code,
      'Promoter Name': r.promoter.fullName,
      Phone: r.promoter.phone,
      'Rate Mode': r.promoter.rateMode,
      'Total Invited Buyers': r.totalInvitedBuyers,
      'Qualified Buyers (>=30k IQD)': r.qualifiedBuyerCount,
      'Active Rate (IQD/Person)': r.effectiveRateIqd,
      'Monthly Payout (IQD)': r.calculatedEarningsIqd,
      'Delivered Revenue (IQD)': r.totalDeliveredRevenueIqd,
      Status: r.payoutStatus,
      'Settled At': r.payout?.settledAtMs
        ? new Date(r.payout.settledAtMs).toISOString().slice(0, 10)
        : '',
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, `TopPromo_${monthKey}`);
    const filename = `suppermart-top-person-promo-${monthKey}.xlsx`;
    XLSX.writeFile(wb, filename);
    setNotice(`Exported ${rows.length} promoter rows to ${filename}`);
  };

  return (
    <div data-testid="admin-top-person-promo-tab" className="space-y-6 pb-10">
      {/* Executive Header */}
      <div className="rounded-3xl bg-gradient-to-br from-neutral-950 via-emerald-950 to-slate-900 p-5 text-white shadow-lg ring-1 ring-amber-400/35">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-400/20 text-amber-300 ring-1 ring-amber-300/40">
              <Trophy className="h-6 w-6" aria-hidden="true" />
            </div>
            <div>
              <h2 className="font-display text-lg font-extrabold text-white">
                {language === 'ku'
                  ? 'پڕۆمۆی باشترین کەس (سیستەمی ئافلیێتی مانگانە)'
                  : language === 'ar'
                    ? 'أفضل المروجين (نظام المكافآت الشهري)'
                    : 'Top Person Promo — Monthly Affiliate Leaderboard'}
              </h2>
              <p className="text-xs text-emerald-100/85">
                {formatIqd(storeConfig.promoRules.baseRewardPerPersonIqd, 'en')}{' '}
                / qualified buyer (≥{' '}
                {formatIqd(storeConfig.promoRules.minMonthlyOrderIqd, 'en')}{' '}
                delivered) · Auto-upgrades to{' '}
                {formatIqd(storeConfig.promoRules.topRewardPerPersonIqd, 'en')}{' '}
                at {storeConfig.promoRules.topTierMinBuyers}+ buyers/month!
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 text-xs font-bold text-white">
              <Calendar className="h-3.5 w-3.5 text-amber-300" />
              <input
                type="month"
                dir="ltr"
                value={monthKey}
                onChange={(e) => setMonthKey(e.target.value || getMonthKey())}
                className="bg-transparent font-mono text-xs font-black text-white focus:outline-none"
              />
            </label>

            <button
              type="button"
              data-testid="promo-sync-month-btn"
              disabled={syncing}
              onClick={() => void handleSyncMonth()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-600/30 px-3.5 text-xs font-extrabold text-emerald-100 hover:bg-emerald-600/50 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`}
              />
              <span>Sync Month</span>
            </button>

            <button
              type="button"
              onClick={() => setRulesOpen((v) => !v)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3.5 text-xs font-extrabold text-white hover:bg-white/20"
            >
              <Settings2 className="h-3.5 w-3.5" />
              <span>Rules</span>
            </button>

            <button
              type="button"
              data-testid="promo-export-excel-btn"
              onClick={handleExportExcel}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-amber-300/50 bg-amber-400/20 px-3.5 text-xs font-extrabold text-amber-200 hover:bg-amber-400/30"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export (.xlsx)</span>
            </button>

            <button
              type="button"
              data-testid="create-promoter-btn"
              onClick={openCreateModal}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-amber-400 px-4 text-xs font-black text-slate-950 shadow-sm hover:bg-amber-300"
            >
              <Plus className="h-4 w-4" />
              <span>New Promoter</span>
            </button>
          </div>
        </div>
      </div>

      {/* 5 LIVE KPI CARDS */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
          <p className="text-[11px] font-bold text-slate-500">
            Active Promoters
          </p>
          <p className="mt-1 font-display text-2xl font-black text-slate-900 tabular-nums">
            {kpis.activePromoters}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
          <p className="text-[11px] font-bold text-slate-500">
            Qualified Buyers (≥30k)
          </p>
          <p className="mt-1 font-display text-2xl font-black text-emerald-700 tabular-nums">
            {kpis.totalQualifiedBuyers}
          </p>
        </div>
        <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4 shadow-2xs">
          <p className="text-[11px] font-bold text-amber-800">
            500 IQD Top Tier ({storeConfig.promoRules.topTierMinBuyers}+)
          </p>
          <p className="mt-1 font-display text-2xl font-black text-amber-700 tabular-nums">
            {kpis.topTierPromoters}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
          <p className="text-[11px] font-bold text-slate-500">
            Pending Payable ({monthKey})
          </p>
          <p className="mt-1 font-display text-xl font-black text-red-600 tabular-nums">
            {formatIqd(kpis.totalPayableIqd, 'en')}
          </p>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 shadow-2xs">
          <p className="text-[11px] font-bold text-emerald-800">
            Paid / Credited
          </p>
          <p className="mt-1 font-display text-xl font-black text-emerald-800 tabular-nums">
            {formatIqd(kpis.totalSettledIqd, 'en')}
          </p>
        </div>
      </div>

      {notice && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-800"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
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

      {/* COLLAPSIBLE GLOBAL RULES EDITOR */}
      {rulesOpen && (
        <section className="space-y-4 rounded-2xl border border-emerald-200 bg-emerald-50/40 p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-black text-emerald-950">
              Global Top Person Promo Qualification & Payout Rules
            </h3>
            <button
              type="button"
              disabled={savingRules}
              onClick={() => void handleSaveGlobalRules()}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[#15803D] px-4 text-xs font-extrabold text-white hover:bg-[#166534] disabled:opacity-60"
            >
              {savingRules ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              <span>Save Rules</span>
            </button>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="space-y-1">
              <label className="block text-[11px] font-bold text-slate-600">
                Min Monthly Order (IQD)
              </label>
              <input
                type="number"
                step={250}
                dir="ltr"
                value={rulesDraft.minMonthlyOrderIqd}
                onChange={(e) =>
                  setRulesDraft((p) => ({
                    ...p,
                    minMonthlyOrderIqd: Number(e.target.value) || 0,
                  }))
                }
                className="min-h-[38px] w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-black tabular-nums"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-[11px] font-bold text-slate-600">
                Base Rate / Person (IQD)
              </label>
              <input
                type="number"
                step={250}
                dir="ltr"
                value={rulesDraft.baseRewardPerPersonIqd}
                onChange={(e) =>
                  setRulesDraft((p) => ({
                    ...p,
                    baseRewardPerPersonIqd: Number(e.target.value) || 0,
                  }))
                }
                className="min-h-[38px] w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-black tabular-nums"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-[11px] font-bold text-slate-600">
                Top Tier Rate / Person (IQD)
              </label>
              <input
                type="number"
                step={250}
                dir="ltr"
                value={rulesDraft.topRewardPerPersonIqd}
                onChange={(e) =>
                  setRulesDraft((p) => ({
                    ...p,
                    topRewardPerPersonIqd: Number(e.target.value) || 0,
                  }))
                }
                className="min-h-[38px] w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-black tabular-nums"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-[11px] font-bold text-slate-600">
                Auto-Upgrade Threshold (Buyers)
              </label>
              <input
                type="number"
                min={1}
                dir="ltr"
                value={rulesDraft.topTierMinBuyers}
                onChange={(e) =>
                  setRulesDraft((p) => ({
                    ...p,
                    topTierMinBuyers: Math.max(1, Number(e.target.value) || 50),
                  }))
                }
                className="min-h-[38px] w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-black tabular-nums"
              />
            </div>
          </div>
        </section>
      )}

      {/* RANKED MONTHLY LEADERBOARD TABLE */}
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Award className="h-4 w-4 text-amber-600" />
            <h3 className="font-display text-base font-extrabold text-slate-900">
              Monthly Leaderboard ({monthKey}) — {leaderboard.length} Promoters
            </h3>
          </div>
        </div>

        {loading ? (
          <div className="h-48 animate-pulse rounded-2xl bg-slate-200/70" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] border-collapse text-start text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-extrabold uppercase tracking-wider text-slate-600">
                  <th className="px-3 py-2.5">Rank</th>
                  <th className="px-3 py-2.5">Promoter & Code</th>
                  <th className="px-3 py-2.5">Qualified Buyers</th>
                  <th className="px-3 py-2.5">Active Rate</th>
                  <th className="px-3 py-2.5">Monthly Payout</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5 text-end">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {leaderboard.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="py-12 text-center text-xs font-semibold text-slate-400"
                    >
                      No promoters created yet. Click “New Promoter” to issue your first Top Person Promo code (e.g. ARAM, SARA2026).
                    </td>
                  </tr>
                ) : (
                  leaderboard.map((row) => {
                    const medal = getRankMedal(row.rank);
                    const isSettled =
                      row.payoutStatus === 'paid_cash' ||
                      row.payoutStatus === 'credited_cashbank';
                    const isBusy = settlingCode === row.promoter.code;

                    return (
                      <tr
                        key={row.promoter.code}
                        className="hover:bg-slate-50/60"
                      >
                        <td className="px-3 py-3">
                          <span
                            className={`inline-flex h-8 w-8 items-center justify-center rounded-full text-xs font-black tabular-nums ${medal.className}`}
                          >
                            {medal.label}
                          </span>
                        </td>
                        <td className="px-3 py-3">
                          <div className="flex items-center gap-2">
                            <span className="rounded-lg bg-emerald-950 px-2 py-0.5 font-mono text-xs font-black text-amber-300">
                              {row.promoter.code}
                            </span>
                            {!row.promoter.active && (
                              <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
                                PAUSED
                              </span>
                            )}
                          </div>
                          <p className="mt-1 font-bold text-slate-900">
                            {row.promoter.fullName}
                          </p>
                          <p dir="ltr" className="text-[11px] text-slate-500">
                            {row.promoter.phone}
                            {row.promoter.customerUid ? ' · CashBank Linked ✓' : ''}
                          </p>
                        </td>
                        <td className="px-3 py-3">
                          <p className="font-display text-base font-black text-emerald-700 tabular-nums">
                            {row.qualifiedBuyerCount}
                          </p>
                          <p className="text-[10px] text-slate-500 tabular-nums">
                            {row.totalInvitedBuyers} invited ·{' '}
                            {formatIqd(row.totalDeliveredRevenueIqd, 'en')} rev
                          </p>
                        </td>
                        <td className="px-3 py-3">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-black tabular-nums ${
                              row.effectiveRateIqd >=
                              storeConfig.promoRules.topRewardPerPersonIqd
                                ? 'bg-amber-100 text-amber-900'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {formatIqd(row.effectiveRateIqd, 'en')} / person
                          </span>
                          <p className="mt-0.5 text-[10px] text-slate-400">
                            Mode: {row.promoter.rateMode}
                          </p>
                        </td>
                        <td className="px-3 py-3">
                          <p className="font-display text-base font-black text-slate-900 tabular-nums">
                            {formatIqd(row.calculatedEarningsIqd, 'en')}
                          </p>
                        </td>
                        <td className="px-3 py-3">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase ${
                              row.payoutStatus === 'credited_cashbank'
                                ? 'bg-emerald-100 text-emerald-800'
                                : row.payoutStatus === 'paid_cash'
                                  ? 'bg-sky-100 text-sky-800'
                                  : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {row.payoutStatus === 'credited_cashbank'
                              ? 'Credited CashBank'
                              : row.payoutStatus === 'paid_cash'
                                ? 'Paid Cash'
                                : 'Pending'}
                          </span>
                        </td>
                        <td className="px-3 py-3 text-end">
                          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setInspectRow(row)}
                              className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-bold text-slate-700 hover:bg-slate-50"
                              title="Inspect qualified buyers"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              <span>Buyers</span>
                            </button>

                            <a
                              href={buildWhatsAppMonthlyReportUrl(row, language)}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100"
                              title="Send monthly WhatsApp report"
                            >
                              <MessageCircle className="h-3.5 w-3.5" />
                              <span>WA</span>
                            </a>

                            {!isSettled && row.calculatedEarningsIqd > 0 && (
                              <>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() =>
                                    void handleSettle(row, 'paid_cash')
                                  }
                                  className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-slate-900 px-2.5 text-[11px] font-extrabold text-white hover:bg-slate-800 disabled:opacity-50"
                                >
                                  <Banknote className="h-3.5 w-3.5" />
                                  <span>Pay Cash</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy || !row.promoter.customerUid}
                                  onClick={() =>
                                    void handleSettle(row, 'credited_cashbank')
                                  }
                                  className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-[#15803D] px-2.5 text-[11px] font-extrabold text-white hover:bg-[#166534] disabled:opacity-40"
                                  title={
                                    row.promoter.customerUid
                                      ? 'Credit directly to Cash Bank wallet'
                                      : 'Edit promoter & link Customer UID first'
                                  }
                                >
                                  <Wallet className="h-3.5 w-3.5" />
                                  <span>Cash Bank</span>
                                </button>
                              </>
                            )}

                            <button
                              type="button"
                              onClick={() => openEditModal(row.promoter)}
                              className="min-h-[32px] rounded-lg border border-slate-200 px-2 text-[11px] font-bold text-slate-600 hover:bg-slate-50"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void handleToggleActive(row.promoter)
                              }
                              className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50"
                              title={
                                row.promoter.active
                                  ? 'Pause promoter'
                                  : 'Activate promoter'
                              }
                            >
                              {row.promoter.active ? (
                                <PauseCircle className="h-4 w-4 text-amber-600" />
                              ) : (
                                <PlayCircle className="h-4 w-4 text-emerald-600" />
                              )}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* CREATE / EDIT PROMOTER MODAL */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-3xl bg-white p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-display text-base font-black text-slate-900">
                {form.isEditing ? `Edit Promoter ${form.code}` : 'Create Top Person Promoter'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="block text-[11px] font-bold text-slate-600">
                    Promo Code *
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    disabled={form.isEditing}
                    value={form.code}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        code: normalizePromoterCode(e.target.value),
                      }))
                    }
                    placeholder="e.g. ARAM or SARA2026"
                    className="min-h-[40px] w-full rounded-xl border border-slate-300 px-3 font-mono text-xs font-black uppercase disabled:bg-slate-100"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-[11px] font-bold text-slate-600">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    value={form.fullName}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, fullName: e.target.value }))
                    }
                    placeholder="Promoter Full Name"
                    className="min-h-[40px] w-full rounded-xl border border-slate-300 px-3 text-xs font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="block text-[11px] font-bold text-slate-600">
                    Iraqi Phone / WhatsApp *
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={form.phone}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, phone: e.target.value }))
                    }
                    placeholder="0750 123 4567"
                    className="min-h-[40px] w-full rounded-xl border border-slate-300 px-3 text-xs font-bold"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-[11px] font-bold text-slate-600">
                    Rate Mode
                  </label>
                  <select
                    value={form.rateMode}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        rateMode: e.target.value as PromoterRateMode,
                      }))
                    }
                    className="min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold"
                  >
                    <option value="auto_tier">
                      Auto Tier (250 → 500 IQD at 50+ buyers)
                    </option>
                    <option value="fixed_250">Fixed 250 IQD / buyer</option>
                    <option value="fixed_500">Fixed 500 IQD / buyer</option>
                    <option value="custom">Custom IQD / buyer</option>
                  </select>
                </div>
              </div>

              {form.rateMode === 'custom' && (
                <div className="space-y-1">
                  <label className="block text-[11px] font-bold text-slate-600">
                    Custom Rate per Qualified Buyer (IQD)
                  </label>
                  <input
                    type="number"
                    step={250}
                    dir="ltr"
                    value={form.customRateIqd}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        customRateIqd: Number(e.target.value) || 0,
                      }))
                    }
                    className="min-h-[40px] w-full rounded-xl border border-slate-300 px-3 text-xs font-black tabular-nums"
                  />
                </div>
              )}

              <div className="space-y-1">
                <label className="block text-[11px] font-bold text-slate-600">
                  Linked Customer UID (Optional — auto-matches by phone for Cash Bank payouts)
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={form.customerUid}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, customerUid: e.target.value }))
                  }
                  placeholder="Leave blank to auto-match customer phone"
                  className="min-h-[40px] w-full rounded-xl border border-slate-300 px-3 font-mono text-xs"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-[11px] font-bold text-slate-600">
                  Internal Notes
                </label>
                <input
                  type="text"
                  value={form.notes}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, notes: e.target.value }))
                  }
                  placeholder="e.g. Erbil Instagram Creator / University Ambassador"
                  className="min-h-[40px] w-full rounded-xl border border-slate-300 px-3 text-xs"
                />
              </div>

              <div className="flex items-center justify-between pt-2">
                <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700">
                  <input
                    type="checkbox"
                    checked={form.active}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, active: e.target.checked }))
                    }
                    className="h-4 w-4 rounded border-slate-300 text-emerald-600"
                  />
                  <span>Active Code</span>
                </label>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="min-h-[40px] rounded-xl border border-slate-300 px-4 text-xs font-bold text-slate-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={savingPromoter}
                    onClick={() => void handleSavePromoter()}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#15803D] px-5 text-xs font-black text-white hover:bg-[#166534] disabled:opacity-60"
                  >
                    {savingPromoter ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="h-4 w-4" />
                    )}
                    <span>Save Promoter</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* INSPECT BUYERS AUDIT MODAL */}
      {inspectRow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Users className="h-5 w-5 text-emerald-700" />
                <div>
                  <h3 className="font-display text-base font-black text-slate-900">
                    Buyers for {inspectRow.promoter.code} ({inspectRow.monthKey})
                  </h3>
                  <p className="text-xs text-slate-500">
                    {inspectRow.qualifiedBuyerCount} qualified out of{' '}
                    {inspectRow.totalInvitedBuyers} invited buyers (threshold ≥{' '}
                    {formatIqd(storeConfig.promoRules.minMonthlyOrderIqd, 'en')})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInspectRow(null)}
                className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full border-collapse text-start text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-extrabold uppercase text-slate-600">
                    <th className="px-3 py-2">Buyer</th>
                    <th className="px-3 py-2">Phone (Masked)</th>
                    <th className="px-3 py-2">Orders</th>
                    <th className="px-3 py-2">Monthly Delivered</th>
                    <th className="px-3 py-2">Qualified</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {inspectRow.buyers.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="py-8 text-center text-xs text-slate-400"
                      >
                        No delivered orders recorded for this promoter in{' '}
                        {inspectRow.monthKey} yet. Click “Sync Month” if orders were recently delivered.
                      </td>
                    </tr>
                  ) : (
                    inspectRow.buyers.map((b) => {
                      const clean = (b.phone || '').replace(/[^\d]/g, '');
                      const masked =
                        clean.length >= 7
                          ? `${clean.slice(0, 4)}•••${clean.slice(-3)}`
                          : b.phone || '—';
                      return (
                        <tr key={b.key}>
                          <td className="px-3 py-2.5 font-bold text-slate-900">
                            {b.name}
                          </td>
                          <td dir="ltr" className="px-3 py-2.5 font-mono text-slate-600">
                            {masked}
                          </td>
                          <td className="px-3 py-2.5 tabular-nums font-bold">
                            {b.orderCount}
                          </td>
                          <td className="px-3 py-2.5 tabular-nums font-black text-slate-900">
                            {formatIqd(b.totalDeliveredIqd, 'en')}
                          </td>
                          <td className="px-3 py-2.5">
                            <span
                              className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-black uppercase ${
                                b.qualified
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-slate-100 text-slate-500'
                              }`}
                            >
                              {b.qualified ? 'Qualified ✓' : 'Below 30k'}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
