import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  KeyRound,
  Loader2,
  MessageCircle,
  Plus,
  RefreshCw,
  Send,
  Trash2,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import type {
  Language,
  OrderRecord,
  PartnerActionRequest,
  PartnerCurrency,
  PartnerDailyAlertMode,
  PartnerLang,
  PartnerPayoutRecord,
  PartnerRecord,
  PartnerSaleRecord,
  PartnerType,
  Product,
} from '../../types/grocery';
import {
  DEFAULT_USD_TO_IQD_RATE,
  buildDailyInvestorDigestPayload,
  computePartnerDashboardSummary,
  derivePartnerSalesFromOrdersAdmin,
  formatPartnerCurrency,
  generatePartnerSettlementCsv,
  getLocalDateKey,
} from '../../utils/partnerEconomics';
import {
  deletePartnerAdmin,
  markPartnerDailyAlertSentAdmin,
  markPartnerPayoutPaidAdmin,
  normalizePartnerId,
  reviewPartnerActionRequestAdmin,
  savePartnerAdmin,
} from '../../services/partnerFirestoreService';
import type { AdminActor } from '../services/adminFirestoreService';
import { navigateAppRoute } from '../../utils/secretAdminUnlock';

interface InvestorsTabProps {
  language: Language;
  actor: AdminActor;
  partners: PartnerRecord[];
  products: Product[];
  orders: OrderRecord[];
  partnerSales: PartnerSaleRecord[];
  partnerPayouts: PartnerPayoutRecord[];
  partnerRequests: PartnerActionRequest[];
  loading: boolean;
  onRefresh: () => Promise<void>;
  onToast?: (msg: string) => void;
}

type HubSection = 'dispatch' | 'partners' | 'payouts' | 'requests';

interface PartnerFormState {
  id: string;
  name: string;
  phone: string;
  hasWhatsApp: boolean;
  preferredLang: PartnerLang;
  displayCurrency: PartnerCurrency;
  partnerType: PartnerType;
  dailyAlertMode: PartnerDailyAlertMode;
  usdToIqdRate: number;
  bankOrWalletNote: string;
  active: boolean;
  newPasscode: string;
}

const EMPTY_FORM: PartnerFormState = {
  id: '',
  name: '',
  phone: '+964750',
  hasWhatsApp: true,
  preferredLang: 'ckb',
  displayCurrency: 'IQD',
  partnerType: 'fba_merchant',
  dailyAlertMode: 'always',
  usdToIqdRate: DEFAULT_USD_TO_IQD_RATE,
  bankOrWalletNote: '',
  active: true,
  newPasscode: '',
};

const LABELS = {
  en: {
    title: 'Investor & FBA Alerts Hub',
    subtitle: 'Manage FBA merchants & investor lots, dispatch daily WhatsApp reports, settle payouts, and review requests.',
    openPortal: 'Open Partner Portal',
    addPartner: 'Add Partner',
    refresh: 'Refresh',
    tabDispatch: 'Daily WhatsApp Dispatch',
    tabPartners: 'Partners Directory',
    tabPayouts: 'Settlements & Payouts',
    tabRequests: 'Partner Requests',
    copyAll: 'Copy All Reports',
    copiedAll: 'All active daily reports copied to clipboard.',
    webhookJson: 'Webhook JSON Payload',
    sendWhatsApp: 'Send Daily WhatsApp',
    sentToday: 'Sent Today',
    readyToSend: 'Ready to Send',
    skipZeroSales: 'Skip Today (0 Sales)',
    alwaysSend: 'Daily Always',
    onlyIfSold: 'Only If Sold',
    soldToday: 'SOLD TODAY',
    noSalesToday: 'NO SALES TODAY',
    lowStock: 'Low Stock',
    slowMovers: 'Slow Movers',
    pendingPayout: 'Pending Payout',
    noPhone: 'No WhatsApp phone',
    markPaid: 'Mark Payout Paid',
    paid: 'Paid',
    pending: 'Pending',
    exportCsv: 'CSV',
    approve: 'Approve',
    approveApplyDiscount: 'Approve & Apply Price',
    reject: 'Reject',
    emptyPartners: 'No FBA merchants or investors yet. Click "Add Partner" to create your first partner account.',
    emptyRequests: 'No partner restock or flash-discount requests yet.',
    emptyPayouts: 'No settlement statements yet. Tag products to a partner to track monthly payouts.',
    savePartner: 'Save Partner',
    saving: 'Saving...',
    cancel: 'Cancel',
    passcodeHint: 'Portal passcode (min 4 chars). Stored as SHA-256 hash — leave blank when editing to keep existing passcode.',
    deleteConfirm: 'Delete this partner account? Their tagged products will remain in the catalog.',
    fbaBadge: 'FBA Merchant',
    investorBadge: 'Investor Lot',
  },
  ku: {
    title: 'وەبەرهێنەران و ئاگاداری ڕۆژانە',
    subtitle: 'بەڕێوەبردنی بازرگانانی FBA و وەبەرهێنەران، ناردنی ڕاپۆرتی واتساپ، حیساباتی مانگانە و داواکارییەکان.',
    openPortal: 'کردنەوەی پۆرتاڵی هاوبەش',
    addPartner: 'زیادکردنی هاوبەش',
    refresh: 'نوێکردنەوە',
    tabDispatch: 'ناردنی واتساپی ڕۆژانە',
    tabPartners: 'لیستی هاوبەشەکان',
    tabPayouts: 'حیسابات و پارەدان',
    tabRequests: 'داواکاری هاوبەشەکان',
    copyAll: 'کۆپیکردنی هەموو ڕاپۆرتەکان',
    copiedAll: 'هەموو ڕاپۆرتە ڕۆژانەکان کۆپی کران.',
    webhookJson: 'کۆدی JSON بۆ Webhook',
    sendWhatsApp: 'ناردنی واتساپی ڕۆژانە',
    sentToday: 'ئەمڕۆ نێردرا',
    readyToSend: 'ئامادەیە بۆ ناردن',
    skipZeroSales: 'تێپەڕاندن (٠ فرۆشتن)',
    alwaysSend: 'هەموو ڕۆژێک',
    onlyIfSold: 'تەنها ئەگەر فرۆشتن هەبێت',
    soldToday: 'ئەمڕۆ فرۆشرا',
    noSalesToday: 'ئەمڕۆ فرۆشتن نییە',
    lowStock: 'کەمی کاڵا',
    slowMovers: 'کاڵای خاو',
    pendingPayout: 'چاوەڕوانکراو',
    noPhone: 'بێ واتساپ',
    markPaid: 'تۆمارکردن وەک دراوە',
    paid: 'دراوە',
    pending: 'چاوەڕوانکراو',
    exportCsv: 'CSV',
    approve: 'پەسەندکردن',
    approveApplyDiscount: 'پەسەند و جێبەجێکردنی نرخ',
    reject: 'ڕەتکردنەوە',
    emptyPartners: 'هێشتا هیچ بازرگان یان وەبەرهێنەرێک تۆمار نەکراوە. کلیک لە «زیادکردنی هاوبەش» بکە.',
    emptyRequests: 'هێشتا هیچ داواکارییەکی پڕکردنەوە یان داشکاندن نییە.',
    emptyPayouts: 'هێشتا هیچ حیساباتێک نییە. کاڵاکان بە هاوبەشێک ببەستەوە بۆ بینینی حیسابات.',
    savePartner: 'پاشەکەوتکردنی هاوبەش',
    saving: 'پاشەکەوتکردن...',
    cancel: 'هەڵوەشاندنەوە',
    passcodeHint: 'وشەی نهێنی پۆرتاڵ (لانیکەم ٤ پیت/ژمارە). وەک SHA-256 هەڵدەگیرێت — لە کاتی دەستکاریدا بەتاڵی بهێڵە بۆ پاراستنی وشەی پێشوو.',
    deleteConfirm: 'دڵنیایت لە سڕینەوەی ئەم هاوبەشە؟ کاڵاکان لە کەتەلۆگ دەمێننەوە.',
    fbaBadge: 'بازرگانی FBA',
    investorBadge: 'وەبەرهێنەر',
  },
  ar: {
    title: 'مركز المستثمرين وتنبيهات واتساب',
    subtitle: 'إدارة تجار FBA ودفعات المستثمرين، إرسال التحديث اليومي عبر واتساب، تسوية المستحقات ومراجعة الطلبات.',
    openPortal: 'فتح بوابة الشركاء',
    addPartner: 'إضافة شريك',
    refresh: 'تحديث',
    tabDispatch: 'إرسال واتساب اليومي',
    tabPartners: 'دليل الشركاء',
    tabPayouts: 'التسويات والمستحقات',
    tabRequests: 'طلبات الشركاء',
    copyAll: 'نسخ جميع التقارير',
    copiedAll: 'تم نسخ جميع التقارير اليومية النشطة.',
    webhookJson: 'بيانات Webhook JSON',
    sendWhatsApp: 'إرسال واتساب اليومي',
    sentToday: 'تم الإرسال اليوم',
    readyToSend: 'جاهز للإرسال',
    skipZeroSales: 'تخطي اليوم (0 مبيعات)',
    alwaysSend: 'يومياً دائماً',
    onlyIfSold: 'فقط عند البيع',
    soldToday: 'مبيعات اليوم',
    noSalesToday: 'لا مبيعات اليوم',
    lowStock: 'مخزون منخفض',
    slowMovers: 'بطيء الحركة',
    pendingPayout: 'مستحق للدفع',
    noPhone: 'بدون واتساب',
    markPaid: 'تحديد كمدفوع',
    paid: 'مدفوع',
    pending: 'قيد الانتظار',
    exportCsv: 'CSV',
    approve: 'موافقة',
    approveApplyDiscount: 'موافقة وتطبيق السعر',
    reject: 'رفض',
    emptyPartners: 'لا يوجد شركاء FBA أو مستثمرون بعد. اضغط «إضافة شريك» لإنشاء أول حساب.',
    emptyRequests: 'لا توجد طلبات إعادة تزويد أو خصومات سريعة بعد.',
    emptyPayouts: 'لا توجد كشوفات تسوية بعد. اربط المنتجات بشريك لتتبع المدفوعات الشهرية.',
    savePartner: 'حفظ الشريك',
    saving: 'جاري الحفظ...',
    cancel: 'إلغاء',
    passcodeHint: 'رمز دخول البوابة (4 أحرف على الأقل). يُحفظ مشفراً بـ SHA-256 — اتركه فارغاً عند التعديل للإبقاء على الرمز الحالي.',
    deleteConfirm: 'حذف حساب هذا الشريك؟ ستبقى منتجاته في الكتالوج.',
    fbaBadge: 'تاجر FBA',
    investorBadge: 'دفعة مستثمر',
  },
} as const;

function downloadCsvFile(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function InvestorsTab({
  language,
  actor,
  partners,
  products,
  orders,
  partnerSales,
  partnerPayouts,
  partnerRequests,
  loading,
  onRefresh,
  onToast,
}: InvestorsTabProps) {
  const L = LABELS[language];
  const [section, setSection] = useState<HubSection>('dispatch');
  const [selectedDate, setSelectedDate] = useState<string>(() => getLocalDateKey());
  const [showWebhookJson, setShowWebhookJson] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Add/Edit Partner Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [isNewPartner, setIsNewPartner] = useState(true);
  const [form, setForm] = useState<PartnerFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [savingForm, setSavingForm] = useState(false);

  // Mark Payout Paid inline note
  const [payoutModal, setPayoutModal] = useState<{
    partner: PartnerRecord;
    periodMonth: string;
    unitsSold: number;
    grossSalesIqd: number;
    commissionOrShareIqd: number;
    shelfRentUsd: number;
    shelfRentIqd: number;
    netPayoutIqd: number;
    note: string;
  } | null>(null);

  // Combine persisted partnerSales with derived historical order sales (Admin-only view)
  const combinedSales = useMemo(
    () => derivePartnerSalesFromOrdersAdmin(orders, products, partnerSales),
    [orders, products, partnerSales]
  );

  const partnerSummaries = useMemo(() => {
    const nowMs = Date.parse(`${selectedDate}T23:59:59`) || Date.now();
    return partners.map((partner) =>
      computePartnerDashboardSummary({
        partner,
        products,
        sales: combinedSales,
        payouts: partnerPayouts,
        nowMs,
        targetDate: selectedDate,
      })
    );
  }, [partners, products, combinedSales, partnerPayouts, selectedDate]);

  const digestPayloads = useMemo(
    () =>
      buildDailyInvestorDigestPayload(
        selectedDate,
        partners,
        products,
        combinedSales,
        partnerPayouts
      ),
    [selectedDate, partners, products, combinedSales, partnerPayouts]
  );

  const pendingRequestsCount = useMemo(
    () => partnerRequests.filter((r) => r.status === 'pending').length,
    [partnerRequests]
  );

  const summaryByPartnerId = useMemo(
    () => new Map(partnerSummaries.map((s) => [s.partner.id, s])),
    [partnerSummaries]
  );

  const openAddPartnerModal = () => {
    setIsNewPartner(true);
    setForm(EMPTY_FORM);
    setFormError(null);
    setModalOpen(true);
  };

  const openEditPartnerModal = (p: PartnerRecord) => {
    setIsNewPartner(false);
    setForm({
      id: p.id,
      name: p.name,
      phone: p.phone,
      hasWhatsApp: p.hasWhatsApp,
      preferredLang: p.preferredLang,
      displayCurrency: p.displayCurrency,
      partnerType: p.partnerType,
      dailyAlertMode: p.dailyAlertMode,
      usdToIqdRate: p.usdToIqdRate || DEFAULT_USD_TO_IQD_RATE,
      bankOrWalletNote: p.bankOrWalletNote || '',
      active: p.active,
      newPasscode: '',
    });
    setFormError(null);
    setModalOpen(true);
  };

  const handleSavePartner = async () => {
    setFormError(null);
    const cleanName = form.name.trim();
    const cleanId = normalizePartnerId(form.id || cleanName);
    if (!cleanName || !cleanId) {
      setFormError('Partner name and ID are required.');
      return;
    }
    if (isNewPartner && form.newPasscode.trim().length < 4) {
      setFormError('Please set an initial portal passcode (at least 4 characters).');
      return;
    }
    if (!isNewPartner && form.newPasscode.trim().length > 0 && form.newPasscode.trim().length < 4) {
      setFormError('New passcode must be at least 4 characters.');
      return;
    }

    setSavingForm(true);
    try {
      await savePartnerAdmin(
        actor,
        {
          id: cleanId,
          name: cleanName,
          phone: form.phone.trim(),
          hasWhatsApp: form.hasWhatsApp,
          preferredLang: form.preferredLang,
          displayCurrency: form.displayCurrency,
          partnerType: form.partnerType,
          dailyAlertMode: form.dailyAlertMode,
          usdToIqdRate: Number(form.usdToIqdRate) || DEFAULT_USD_TO_IQD_RATE,
          bankOrWalletNote: form.bankOrWalletNote.trim(),
          active: form.active,
        },
        {
          isNew: isNewPartner,
          newPasscode: form.newPasscode.trim() || undefined,
        }
      );
      setModalOpen(false);
      onToast?.(
        isNewPartner
          ? `Partner "${cleanName}" created (ID: ${cleanId}).`
          : `Partner "${cleanName}" updated.`
      );
      await onRefresh();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save partner.');
    } finally {
      setSavingForm(false);
    }
  };

  const handleDeletePartner = async (p: PartnerRecord) => {
    setErrorBanner(null);
    setActionBusyId(`del_${p.id}`);
    try {
      await deletePartnerAdmin(actor, p);
      onToast?.(`Deleted partner "${p.name}".`);
      await onRefresh();
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to delete partner.');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleMarkWhatsAppSent = async (partnerId: string) => {
    setErrorBanner(null);
    setActionBusyId(`wa_${partnerId}`);
    try {
      await markPartnerDailyAlertSentAdmin(actor, partnerId, selectedDate);
      await onRefresh();
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Could not update alert status.');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleCopyAllReports = async () => {
    const actionable = digestPayloads.filter((d) => d.shouldSendToday);
    const list = actionable.length > 0 ? actionable : digestPayloads;
    if (list.length === 0) return;
    const combined = list
      .map((d) => `=== ${d.partnerName} (${d.phone}) ===\n${d.messageText}`)
      .join('\n\n────────────────────────\n\n');
    try {
      await navigator.clipboard.writeText(combined);
      setCopiedKey('all');
      onToast?.(L.copiedAll);
      setTimeout(() => setCopiedKey(null), 2200);
    } catch {
      setErrorBanner('Clipboard permission blocked in this browser.');
    }
  };

  const handleCopySingleReport = async (partnerId: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(partnerId);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      setErrorBanner('Clipboard permission blocked in this browser.');
    }
  };

  const handleConfirmMarkPaid = async () => {
    if (!payoutModal) return;
    setActionBusyId(`pay_${payoutModal.partner.id}_${payoutModal.periodMonth}`);
    setErrorBanner(null);
    try {
      await markPartnerPayoutPaidAdmin(actor, {
        partner: payoutModal.partner,
        periodMonth: payoutModal.periodMonth,
        unitsSold: payoutModal.unitsSold,
        grossSalesIqd: payoutModal.grossSalesIqd,
        commissionOrShareIqd: payoutModal.commissionOrShareIqd,
        shelfRentUsd: payoutModal.shelfRentUsd,
        shelfRentIqd: payoutModal.shelfRentIqd,
        netPayoutIqd: payoutModal.netPayoutIqd,
        paidNote: payoutModal.note,
      });
      onToast?.(
        `Marked ${payoutModal.periodMonth} payout PAID for ${payoutModal.partner.name}.`
      );
      setPayoutModal(null);
      await onRefresh();
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to mark payout paid.');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleReviewRequest = async (
    req: PartnerActionRequest,
    decision: 'approved' | 'rejected',
    applyPrice: boolean
  ) => {
    setErrorBanner(null);
    setActionBusyId(`req_${req.id}`);
    try {
      const targetProd = products.find((p) => p.id === req.productId);
      await reviewPartnerActionRequestAdmin(
        actor,
        req,
        decision,
        decision === 'approved'
          ? applyPrice
            ? 'Approved and flash discount applied to live price.'
            : 'Approved by SupperMart Admin.'
          : 'Declined by SupperMart Admin.',
        applyPrice && targetProd
          ? { currentPrice: targetProd.sellingPrice ?? targetProd.ourPrice }
          : undefined
      );
      onToast?.(`Request ${decision} for ${req.productNameEn}.`);
      await onRefresh();
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to update request.');
    } finally {
      setActionBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0F172A]">
            {L.title}
          </h1>
          <p className="mt-0.5 text-sm text-[#475569]">{L.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => navigateAppRoute('/investor')}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3.5 text-xs font-bold text-[#0F172A] hover:bg-[#F8FAFC]"
          >
            <ExternalLink className="h-4 w-4 text-[#2E6F40]" aria-hidden="true" />
            <span>{L.openPortal}</span>
          </button>
          <button
            type="button"
            onClick={() => void onRefresh()}
            disabled={loading}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3.5 text-xs font-semibold text-[#334155] hover:bg-[#F8FAFC] disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>{L.refresh}</span>
          </button>
          <button
            type="button"
            data-testid="admin-add-partner-btn"
            onClick={openAddPartnerModal}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#2E6F40] px-4 text-xs font-bold text-white hover:bg-[#166534] active:scale-95"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>{L.addPartner}</span>
          </button>
        </div>
      </div>

      {errorBanner && (
        <div
          role="alert"
          className="flex items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-800"
        >
          <span className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{errorBanner}</span>
          </span>
          <button
            type="button"
            onClick={() => setErrorBanner(null)}
            className="rounded-lg p-1 hover:bg-rose-100"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Sub-Navigation Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-white p-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'dispatch', label: L.tabDispatch, count: digestPayloads.filter((d) => d.shouldSendToday && !d.sentToday).length },
              { id: 'partners', label: L.tabPartners, count: partners.length },
              { id: 'payouts', label: L.tabPayouts, count: null },
              { id: 'requests', label: L.tabRequests, count: pendingRequestsCount },
            ] as const
          ).map((tab) => {
            const active = section === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                data-testid={`investors-subtab-${tab.id}`}
                onClick={() => setSection(tab.id)}
                className={`inline-flex min-h-[42px] items-center gap-2 rounded-lg px-3.5 text-xs font-bold transition-colors ${
                  active
                    ? 'bg-[#2E6F40] text-white'
                    : 'text-[#334155] hover:bg-[#F1F5F9]'
                }`}
              >
                <span>{tab.label}</span>
                {tab.count !== null && tab.count > 0 && (
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-[11px] tabular-nums ${
                      active
                        ? 'bg-white/20 text-white'
                        : tab.id === 'requests'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-[#E2E8F0] text-[#334155]'
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {section === 'dispatch' && (
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value || getLocalDateKey())}
              className="min-h-[40px] rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3 text-xs font-semibold text-[#0F172A] tabular-nums"
            />
            <button
              type="button"
              onClick={() => void handleCopyAllReports()}
              disabled={digestPayloads.length === 0}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 text-xs font-bold text-[#0F172A] hover:bg-[#F8FAFC] disabled:opacity-40"
            >
              {copiedKey === 'all' ? (
                <Check className="h-3.5 w-3.5 text-[#2E6F40]" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5 text-[#475569]" aria-hidden="true" />
              )}
              <span>{L.copyAll}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowWebhookJson((prev) => !prev)}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold ${
                showWebhookJson
                  ? 'border-[#2E6F40] bg-[#F0FDF4] text-[#2E6F40]'
                  : 'border-[#CBD5E1] bg-white text-[#475569]'
              }`}
            >
              <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{L.webhookJson}</span>
            </button>
          </div>
        )}
      </div>

      {/* Loading Skeleton */}
      {loading && partners.length === 0 && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {[1, 2, 3, 4].map((idx) => (
            <div
              key={idx}
              className="h-44 animate-pulse rounded-2xl border border-[#E2E8F0] bg-white p-5"
            />
          ))}
        </div>
      )}

      {/* SECTION 1: DAILY WHATSAPP DISPATCH QUEUE */}
      {section === 'dispatch' && (
        <div className="space-y-4">
          {showWebhookJson && (
            <div className="rounded-2xl border border-[#CBD5E1] bg-[#0F172A] p-4 text-slate-100">
              <div className="mb-2 flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-emerald-400">
                  buildDailyInvestorDigestPayload(&quot;{selectedDate}&quot;) — Ready for Firebase Scheduled Function / WhatsApp Cloud API / n8n
                </p>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard
                      .writeText(JSON.stringify(digestPayloads, null, 2))
                      .then(() => onToast?.('Webhook JSON copied.'));
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-slate-700"
                >
                  <Copy className="h-3 w-3" aria-hidden="true" />
                  <span>Copy JSON</span>
                </button>
              </div>
              <pre className="max-h-72 overflow-auto rounded-lg bg-slate-950 p-3 text-[11px] leading-relaxed text-emerald-200" dir="ltr">
                {JSON.stringify(digestPayloads, null, 2)}
              </pre>
            </div>
          )}

          {digestPayloads.length === 0 ? (
            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-8 text-center">
              <Building2 className="mx-auto h-9 w-9 text-[#94A3B8]" aria-hidden="true" />
              <p className="mt-3 text-sm font-semibold text-[#334155]">{L.emptyPartners}</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              {digestPayloads.map((item) => {
                const summary = summaryByPartnerId.get(item.partnerId);
                const highlightCard = item.shouldSendToday && !item.sentToday;
                const isSkipped = !item.shouldSendToday;
                const revenueFormatted = formatPartnerCurrency(
                  item.revenueTodayIqd,
                  item.displayCurrency,
                  summary?.partner.usdToIqdRate || DEFAULT_USD_TO_IQD_RATE,
                  item.lang
                );

                return (
                  <article
                    key={item.partnerId}
                    data-testid={`dispatch-card-${item.partnerId}`}
                    className={`flex flex-col justify-between rounded-2xl border p-4 transition-colors ${
                      highlightCard
                        ? 'border-[#2E6F40]/40 bg-white shadow-xs'
                        : 'border-[#E2E8F0] bg-[#F8FAFC]'
                    }`}
                  >
                    <div className="space-y-3">
                      {/* Card Header */}
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-base font-bold text-[#0F172A]">
                              {item.partnerName}
                            </h3>
                            <span
                              className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${
                                item.partnerType === 'fba_merchant'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-emerald-100 text-[#2E6F40]'
                              }`}
                            >
                              {item.partnerType === 'fba_merchant'
                                ? L.fbaBadge
                                : L.investorBadge}
                            </span>
                            <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold uppercase text-slate-600">
                              {item.lang} · {item.displayCurrency}
                            </span>
                          </div>
                          <p className="mt-0.5 text-xs text-[#64748B] tabular-nums" dir="ltr">
                            {item.phone || '—'} ·{' '}
                            {item.dailyAlertMode === 'always' ? L.alwaysSend : L.onlyIfSold}
                          </p>
                        </div>

                        {/* Alert Mode / Sent Status Badge */}
                        <div className="flex items-center gap-1.5">
                          {item.sentToday ? (
                            <span className="inline-flex items-center gap-1 rounded-lg bg-[#DCFCE7] px-2.5 py-1 text-xs font-bold text-[#2E6F40]">
                              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>{L.sentToday}</span>
                            </span>
                          ) : isSkipped ? (
                            <span className="rounded-lg bg-slate-200/80 px-2.5 py-1 text-xs font-bold text-slate-600">
                              {L.skipZeroSales}
                            </span>
                          ) : (
                            <span className="rounded-lg bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-800">
                              {L.readyToSend}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Today Metrics Strip */}
                      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                        <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
                          <p className="text-[11px] font-semibold text-[#64748B]">
                            {item.soldToday ? L.soldToday : L.noSalesToday}
                          </p>
                          <p
                            className={`mt-1 text-sm font-extrabold tabular-nums ${
                              item.soldToday ? 'text-[#2E6F40]' : 'text-[#64748B]'
                            }`}
                          >
                            {item.unitsSoldToday} units
                          </p>
                          <p className="text-[11px] font-semibold text-[#334155] tabular-nums">
                            {revenueFormatted}
                          </p>
                        </div>

                        <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
                          <p className="text-[11px] font-semibold text-[#64748B]">{L.lowStock}</p>
                          <p
                            className={`mt-1 text-sm font-extrabold tabular-nums ${
                              item.lowStock.length > 0 ? 'text-rose-600' : 'text-[#0F172A]'
                            }`}
                          >
                            {item.lowStock.length}
                          </p>
                        </div>

                        <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
                          <p className="text-[11px] font-semibold text-[#64748B]">{L.slowMovers}</p>
                          <p
                            className={`mt-1 text-sm font-extrabold tabular-nums ${
                              item.slowMovers.length > 0 ? 'text-[#D97706]' : 'text-[#0F172A]'
                            }`}
                          >
                            {item.slowMovers.length}
                          </p>
                        </div>

                        <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
                          <p className="text-[11px] font-semibold text-[#64748B]">
                            {L.pendingPayout}
                          </p>
                          <p className="mt-1 text-sm font-extrabold text-[#2E6F40] tabular-nums">
                            {item.pendingPayoutFormatted}
                          </p>
                        </div>
                      </div>

                      {/* Message Preview */}
                      <pre
                        dir={item.lang === 'en' ? 'ltr' : 'rtl'}
                        className="whitespace-pre-wrap rounded-xl border border-[#E2E8F0] bg-white p-3 font-sans text-xs leading-relaxed text-[#334155]"
                      >
                        {item.messageText}
                      </pre>
                    </div>

                    {/* Action Footer */}
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] pt-3">
                      <button
                        type="button"
                        onClick={() => void handleCopySingleReport(item.partnerId, item.messageText)}
                        className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 text-xs font-semibold text-[#334155] hover:bg-[#F1F5F9]"
                      >
                        {copiedKey === item.partnerId ? (
                          <Check className="h-3.5 w-3.5 text-[#2E6F40]" aria-hidden="true" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        <span>Copy</span>
                      </button>

                      {item.hasWhatsApp && item.whatsappUrl ? (
                        <a
                          href={item.whatsappUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          data-testid={`send-wa-btn-${item.partnerId}`}
                          onClick={() => {
                            void handleMarkWhatsAppSent(item.partnerId);
                          }}
                          className={`inline-flex min-h-[42px] items-center gap-2 rounded-xl px-4 text-xs font-bold transition-colors ${
                            item.sentToday
                              ? 'border border-[#2E6F40] bg-[#F0FDF4] text-[#2E6F40] hover:bg-[#DCFCE7]'
                              : isSkipped
                                ? 'border border-[#CBD5E1] bg-white text-[#475569] hover:bg-[#F1F5F9]'
                                : 'bg-[#2E6F40] text-white hover:bg-[#166534]'
                          }`}
                        >
                          <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span>{L.sendWhatsApp}</span>
                          <Send className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        </a>
                      ) : (
                        <span className="text-xs font-semibold text-slate-400">
                          {L.noPhone}
                        </span>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SECTION 2: PARTNERS DIRECTORY */}
      {section === 'partners' && (
        <div className="overflow-x-auto rounded-2xl border border-[#E2E8F0] bg-white">
          {partners.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm font-semibold text-[#475569]">{L.emptyPartners}</p>
            </div>
          ) : (
            <table className="w-full min-w-[780px] border-collapse text-start text-sm">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#475569]">
                  <th className="px-4 py-3 text-start">Partner</th>
                  <th className="px-4 py-3 text-start">Type & Alert</th>
                  <th className="px-4 py-3 text-start">Phone</th>
                  <th className="px-4 py-3 text-end">SKUs / Units Left</th>
                  <th className="px-4 py-3 text-end">Rate / Currency</th>
                  <th className="px-4 py-3 text-start">Status</th>
                  <th className="px-4 py-3 text-end">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {partners.map((p) => {
                  const summary = summaryByPartnerId.get(p.id);
                  return (
                    <tr key={p.id} className="hover:bg-[#F8FAFC]">
                      <td className="px-4 py-3">
                        <p className="font-bold text-[#0F172A]">{p.name}</p>
                        <p className="font-mono text-xs text-[#64748B]">ID: {p.id}</p>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <span
                          className={`inline-block rounded-md px-2 py-0.5 font-bold ${
                            p.partnerType === 'fba_merchant'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-emerald-100 text-[#2E6F40]'
                          }`}
                        >
                          {p.partnerType === 'fba_merchant' ? L.fbaBadge : L.investorBadge}
                        </span>
                        <p className="mt-1 text-[11px] text-[#64748B]">
                          {p.dailyAlertMode === 'always' ? L.alwaysSend : L.onlyIfSold} ·{' '}
                          {p.preferredLang.toUpperCase()}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs font-medium text-[#334155] tabular-nums" dir="ltr">
                        {p.phone || '—'}
                      </td>
                      <td className="px-4 py-3 text-end text-xs font-bold text-[#0F172A] tabular-nums">
                        {summary?.skuMetrics.length ?? 0} SKUs · {summary?.totalUnitsLeft ?? 0} units
                      </td>
                      <td className="px-4 py-3 text-end text-xs tabular-nums">
                        <span className="font-bold text-[#0F172A]">{p.displayCurrency}</span>
                        <span className="block text-[11px] text-[#64748B]">
                          1 USD = {p.usdToIqdRate} IQD
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs font-bold">
                        <span className={p.active ? 'text-[#2E6F40]' : 'text-slate-400'}>
                          {p.active ? 'Active' : 'Paused'}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditPartnerModal(p)}
                            className="flex h-10 w-10 items-center justify-center rounded-lg text-[#475569] hover:bg-[#F1F5F9]"
                            aria-label={`Edit ${p.name}`}
                          >
                            <Edit3 className="h-4 w-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            disabled={actionBusyId === `del_${p.id}`}
                            onClick={() => void handleDeletePartner(p)}
                            className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"
                            aria-label={`Delete ${p.name}`}
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* SECTION 3: SETTLEMENTS & MARK PAYOUT PAID */}
      {section === 'payouts' && (
        <div className="space-y-4">
          {partnerSummaries.every((s) => s.monthlyLedger.length === 0) ? (
            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-8 text-center">
              <Wallet className="mx-auto h-9 w-9 text-[#94A3B8]" aria-hidden="true" />
              <p className="mt-3 text-sm font-semibold text-[#475569]">{L.emptyPayouts}</p>
            </div>
          ) : (
            partnerSummaries
              .filter((s) => s.monthlyLedger.length > 0)
              .map((summary) => {
                const { partner } = summary;
                const cur = partner.displayCurrency;
                const rate = partner.usdToIqdRate || DEFAULT_USD_TO_IQD_RATE;
                return (
                  <div
                    key={partner.id}
                    className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3">
                      <div>
                        <h3 className="text-sm font-bold text-[#0F172A]">
                          {partner.name}{' '}
                          <span className="font-normal text-[#64748B]">
                            ({partner.bankOrWalletNote || partner.phone})
                          </span>
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          downloadCsvFile(
                            `suppermart-settlement-${partner.id}.csv`,
                            generatePartnerSettlementCsv(partner, summary.monthlyLedger)
                          )
                        }
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 text-xs font-bold text-[#0F172A] hover:bg-[#F1F5F9]"
                      >
                        <Download className="h-3.5 w-3.5 text-[#2E6F40]" aria-hidden="true" />
                        <span>{L.exportCsv}</span>
                      </button>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[700px] border-collapse text-start text-xs">
                        <thead>
                          <tr className="border-b border-[#E2E8F0] text-[#64748B]">
                            <th className="px-4 py-2.5 text-start">Month</th>
                            <th className="px-4 py-2.5 text-end">Units</th>
                            <th className="px-4 py-2.5 text-end">Gross Sales</th>
                            <th className="px-4 py-2.5 text-end">Commission / Share</th>
                            <th className="px-4 py-2.5 text-end">Shelf Rent</th>
                            <th className="px-4 py-2.5 text-end">Net Payout</th>
                            <th className="px-4 py-2.5 text-start">Status</th>
                            <th className="px-4 py-2.5 text-end">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E2E8F0]">
                          {summary.monthlyLedger.map((row) => (
                            <tr key={`${partner.id}_${row.periodMonth}`}>
                              <td className="px-4 py-3 font-mono font-bold text-[#0F172A]">
                                {row.periodMonth}
                              </td>
                              <td className="px-4 py-3 text-end font-semibold tabular-nums">
                                {row.unitsSold}
                              </td>
                              <td className="px-4 py-3 text-end tabular-nums">
                                {formatPartnerCurrency(row.grossSalesIqd, cur, rate, language)}
                              </td>
                              <td className="px-4 py-3 text-end text-rose-700 tabular-nums">
                                −{formatPartnerCurrency(row.commissionOrShareIqd, cur, rate, language)}
                              </td>
                              <td className="px-4 py-3 text-end text-amber-800 tabular-nums">
                                −{formatPartnerCurrency(row.shelfRentIqd, cur, rate, language)}
                              </td>
                              <td className="px-4 py-3 text-end font-extrabold text-[#2E6F40] tabular-nums">
                                {formatPartnerCurrency(row.netPayoutIqd, cur, rate, language)}
                              </td>
                              <td className="px-4 py-3">
                                {row.status === 'paid' ? (
                                  <span className="inline-flex items-center gap-1 rounded-md bg-[#DCFCE7] px-2 py-0.5 font-bold text-[#2E6F40]">
                                    <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                                    {L.paid}
                                  </span>
                                ) : (
                                  <span className="rounded-md bg-amber-100 px-2 py-0.5 font-bold text-amber-800">
                                    {L.pending}
                                  </span>
                                )}
                              </td>
                              <td className="px-4 py-3 text-end">
                                {row.status !== 'paid' ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPayoutModal({
                                        partner,
                                        periodMonth: row.periodMonth,
                                        unitsSold: row.unitsSold,
                                        grossSalesIqd: row.grossSalesIqd,
                                        commissionOrShareIqd: row.commissionOrShareIqd,
                                        shelfRentUsd: row.shelfRentUsd,
                                        shelfRentIqd: row.shelfRentIqd,
                                        netPayoutIqd: row.netPayoutIqd,
                                        note: partner.bankOrWalletNote || 'Cash / FIB transfer',
                                      })
                                    }
                                    className="inline-flex min-h-[34px] items-center rounded-lg bg-[#2E6F40] px-3 text-xs font-bold text-white hover:bg-[#166534]"
                                  >
                                    {L.markPaid}
                                  </button>
                                ) : (
                                  <span className="text-[11px] text-[#64748B]">
                                    {row.paidNote || 'Settled'}
                                  </span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })
          )}
        </div>
      )}

      {/* SECTION 4: PARTNER REQUESTS QUEUE */}
      {section === 'requests' && (
        <div className="space-y-3">
          {partnerRequests.length === 0 ? (
            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-8 text-center">
              <p className="text-sm font-semibold text-[#475569]">{L.emptyRequests}</p>
            </div>
          ) : (
            partnerRequests.map((req) => (
              <div
                key={req.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E2E8F0] bg-white p-4"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${
                        req.requestType === 'flash_discount'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-emerald-100 text-[#2E6F40]'
                      }`}
                    >
                      {req.requestType === 'flash_discount'
                        ? `Flash Discount (−${req.suggestedDiscountPct ?? 15}%)`
                        : `Restock (+${req.requestedQty ?? 0} units)`}
                    </span>
                    <span className="text-sm font-bold text-[#0F172A]">
                      {req.productNameEn || req.productNameKu}
                    </span>
                    {req.shelfSlot && (
                      <span className="font-mono text-xs text-[#64748B]">
                        Slot {req.shelfSlot}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#475569]">
                    Partner: <strong>{req.partnerName}</strong>
                    {req.note ? ` · "${req.note}"` : ''}
                  </p>
                  {req.adminNote && (
                    <p className="text-[11px] text-[#64748B]">Admin: {req.adminNote}</p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {req.status === 'pending' ? (
                    <>
                      {req.requestType === 'flash_discount' ? (
                        <button
                          type="button"
                          disabled={actionBusyId === `req_${req.id}`}
                          onClick={() => void handleReviewRequest(req, 'approved', true)}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#2E6F40] px-3.5 text-xs font-bold text-white hover:bg-[#166534] disabled:opacity-40"
                        >
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{L.approveApplyDiscount}</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={actionBusyId === `req_${req.id}`}
                          onClick={() => void handleReviewRequest(req, 'approved', false)}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#2E6F40] px-3.5 text-xs font-bold text-white hover:bg-[#166534] disabled:opacity-40"
                        >
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{L.approve}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={actionBusyId === `req_${req.id}`}
                        onClick={() => void handleReviewRequest(req, 'rejected', false)}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 text-xs font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-40"
                      >
                        <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{L.reject}</span>
                      </button>
                    </>
                  ) : (
                    <span
                      className={`rounded-lg px-2.5 py-1 text-xs font-bold uppercase ${
                        req.status === 'approved'
                          ? 'bg-[#DCFCE7] text-[#2E6F40]'
                          : 'bg-rose-100 text-rose-700'
                      }`}
                    >
                      {req.status}
                    </span>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* ADD / EDIT PARTNER MODAL */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[90dvh] w-full max-w-xl overflow-y-auto rounded-2xl border border-[#E2E8F0] bg-white p-5 sm:p-6">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h2 className="font-display text-lg font-bold text-[#0F172A]">
                {isNewPartner ? L.addPartner : `Edit ${form.name}`}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="flex h-10 w-10 items-center justify-center rounded-xl text-[#475569] hover:bg-[#F1F5F9]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            {formError && (
              <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-800">
                {formError}
              </div>
            )}

            <div className="mt-4 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-[#334155]">
                  Partner Name *
                </label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => {
                    const name = e.target.value;
                    setForm((prev) => ({
                      ...prev,
                      name,
                      ...(isNewPartner && !prev.id ? { id: normalizePartnerId(name) } : {}),
                    }));
                  }}
                  placeholder="e.g. Karwan Trading"
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-[#CBD5E1] px-3 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155]">
                  Partner Portal ID *
                </label>
                <input
                  type="text"
                  dir="ltr"
                  disabled={!isNewPartner}
                  value={form.id}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, id: normalizePartnerId(e.target.value) }))
                  }
                  placeholder="karwan-trading"
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-[#CBD5E1] px-3 font-mono text-sm disabled:bg-[#F8FAFC]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155]">
                  WhatsApp Phone (+964...)
                </label>
                <input
                  type="tel"
                  dir="ltr"
                  value={form.phone}
                  onChange={(e) => setForm((prev) => ({ ...prev, phone: e.target.value }))}
                  placeholder="+9647501234567"
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-[#CBD5E1] px-3 text-sm tabular-nums"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155]">
                  Partner Type
                </label>
                <select
                  value={form.partnerType}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      partnerType: e.target.value as PartnerType,
                    }))
                  }
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm"
                >
                  <option value="fba_merchant">{L.fbaBadge}</option>
                  <option value="investor_lot">{L.investorBadge}</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155]">
                  Preferred Language
                </label>
                <select
                  value={form.preferredLang}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      preferredLang: e.target.value as PartnerLang,
                    }))
                  }
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm"
                >
                  <option value="ckb">Kurdish Sorani (کوردی)</option>
                  <option value="ar">Arabic (العربية)</option>
                  <option value="en">English</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155]">
                  Display Currency
                </label>
                <select
                  value={form.displayCurrency}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      displayCurrency: e.target.value as PartnerCurrency,
                    }))
                  }
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm"
                >
                  <option value="IQD">IQD (د.ع)</option>
                  <option value="USD">USD ($)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155]">
                  Daily Alert Mode
                </label>
                <select
                  value={form.dailyAlertMode}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      dailyAlertMode: e.target.value as PartnerDailyAlertMode,
                    }))
                  }
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm"
                >
                  <option value="always">{L.alwaysSend}</option>
                  <option value="only_if_sold">{L.onlyIfSold}</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155]">
                  USD to IQD Rate
                </label>
                <input
                  type="number"
                  min={500}
                  max={10000}
                  step={10}
                  value={form.usdToIqdRate}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      usdToIqdRate: Number(e.target.value) || DEFAULT_USD_TO_IQD_RATE,
                    }))
                  }
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-[#CBD5E1] px-3 text-sm tabular-nums"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#334155]">
                  Bank / Wallet Settlement Note (FIB, FastPay, Cash)
                </label>
                <input
                  type="text"
                  value={form.bankOrWalletNote}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, bankOrWalletNote: e.target.value }))
                  }
                  placeholder="e.g. FIB 0750-XXX-XXXX or Cash pickup"
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-[#CBD5E1] px-3 text-sm"
                />
              </div>

              <div className="rounded-xl border border-[#CBE7D5] bg-[#F0FDF4] p-3.5 sm:col-span-2">
                <label className="flex items-center gap-1.5 text-xs font-bold text-[#2E6F40]">
                  <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {isNewPartner ? 'Portal Passcode / PIN *' : 'Reset Portal Passcode (optional)'}
                  </span>
                </label>
                <input
                  type="password"
                  dir="ltr"
                  value={form.newPasscode}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, newPasscode: e.target.value }))
                  }
                  placeholder={isNewPartner ? 'Min 4 characters' : 'Leave blank to keep unchanged'}
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#BCE0CA] bg-white px-3 text-sm"
                />
                <p className="mt-1.5 text-[11px] text-[#166534]">{L.passcodeHint}</p>
              </div>

              <div className="flex flex-wrap items-center gap-4 sm:col-span-2">
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#0F172A]">
                  <input
                    type="checkbox"
                    checked={form.hasWhatsApp}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, hasWhatsApp: e.target.checked }))
                    }
                    className="h-4 w-4 accent-[#2E6F40]"
                  />
                  <span>Has WhatsApp</span>
                </label>
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#0F172A]">
                  <input
                    type="checkbox"
                    checked={form.active}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, active: e.target.checked }))
                    }
                    className="h-4 w-4 accent-[#2E6F40]"
                  />
                  <span>Account Active</span>
                </label>
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="min-h-[44px] rounded-xl border border-[#CBD5E1] bg-white px-4 text-xs font-semibold text-[#334155]"
              >
                {L.cancel}
              </button>
              <button
                type="button"
                disabled={savingForm}
                onClick={() => void handleSavePartner()}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#2E6F40] px-5 text-xs font-bold text-white hover:bg-[#166534] disabled:opacity-50"
              >
                {savingForm && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                <span>{savingForm ? L.saving : L.savePartner}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MARK PAYOUT PAID MODAL */}
      {payoutModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-white p-5">
            <h3 className="font-display text-lg font-bold text-[#0F172A]">
              {L.markPaid} — {payoutModal.periodMonth}
            </h3>
            <p className="mt-1 text-xs text-[#475569]">
              {payoutModal.partner.name} ·{' '}
              <strong className="text-[#2E6F40] tabular-nums">
                {formatPartnerCurrency(
                  payoutModal.netPayoutIqd,
                  payoutModal.partner.displayCurrency,
                  payoutModal.partner.usdToIqdRate,
                  language
                )}
              </strong>
            </p>
            <div className="mt-4">
              <label className="block text-xs font-semibold text-[#334155]">
                Payment Reference / Note
              </label>
              <input
                type="text"
                value={payoutModal.note}
                onChange={(e) =>
                  setPayoutModal((prev) => (prev ? { ...prev, note: e.target.value } : null))
                }
                className="mt-1 min-h-[44px] w-full rounded-xl border border-[#CBD5E1] px-3 text-sm"
              />
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPayoutModal(null)}
                className="min-h-[42px] rounded-xl border border-[#CBD5E1] px-4 text-xs font-semibold"
              >
                {L.cancel}
              </button>
              <button
                type="button"
                disabled={Boolean(actionBusyId)}
                onClick={() => void handleConfirmMarkPaid()}
                className="min-h-[42px] rounded-xl bg-[#2E6F40] px-4 text-xs font-bold text-white hover:bg-[#166534] disabled:opacity-50"
              >
                {L.markPaid}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
