import { useMemo, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Edit3,
  ExternalLink,
  Megaphone,
  MessageCircle,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { SponsoredTagSvg } from '../../components/icons/BrandIcons';
import type {
  Language,
  OrderRecord,
  PromoCodeRecord,
  PromoDiscountType,
  StoryClaimRecord,
  StoryClaimStatus,
} from '../../types/grocery';
import {
  approveStoryClaimAdmin,
  deletePromoCodeAdmin,
  rejectStoryClaimAdmin,
  savePromoCodeAdmin,
  togglePromoCodeActiveAdmin,
} from '../../services/viralFirestoreService';
import {
  STORY_REWARD_IQD,
  buildStoryApprovedWhatsAppUrl,
  computePromoCodeAnalytics,
  normalizePromoCode,
} from '../../utils/viralGrowthEngine';
import { formatIqdNumber } from '../../utils/supermarketLogic';
import type { AdminActor } from '../services/adminFirestoreService';

interface GrowthPromosTabProps {
  actor: AdminActor;
  language: Language;
  orders: OrderRecord[];
  promoCodes: PromoCodeRecord[];
  storyClaims: StoryClaimRecord[];
  loading: boolean;
  onPromoCodesChange: (next: PromoCodeRecord[]) => void;
  onStoryClaimsChange: (next: StoryClaimRecord[]) => void;
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}

type SubTabId = 'promos' | 'stories';
type StoryFilterId = 'pending_review' | 'approved' | 'rejected' | 'all';

interface PromoFormDraft {
  code: string;
  ownerName: string;
  discountType: PromoDiscountType;
  discountValue: string;
  minOrderIqd: string;
  firstOrderOnly: boolean;
  expiryDate: string;
  maxUses: string;
  active: boolean;
  isEditing: boolean;
}

const EMPTY_PROMO_DRAFT: PromoFormDraft = {
  code: '',
  ownerName: '',
  discountType: 'fixed_iqd',
  discountValue: '3000',
  minOrderIqd: '20000',
  firstOrderOnly: true,
  expiryDate: '',
  maxUses: '',
  active: true,
  isEditing: false,
};

function formatShortDate(ms: number, lang: Language): string {
  try {
    const locale = lang === 'ar' ? 'ar-IQ' : lang === 'ku' ? 'ckb-IQ' : 'en-GB';
    return new Date(ms).toLocaleString(locale, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return new Date(ms).toISOString().slice(0, 16).replace('T', ' ');
  }
}

export function GrowthPromosTab({
  actor,
  language,
  orders,
  promoCodes,
  storyClaims,
  loading,
  onPromoCodesChange,
  onStoryClaimsChange,
  onRefresh,
  onToast,
}: GrowthPromosTabProps) {
  const [subTab, setSubTab] = useState<SubTabId>('promos');
  const [searchQuery, setSearchQuery] = useState('');
  const [promoModalOpen, setPromoModalOpen] = useState(false);
  const [promoDraft, setPromoDraft] = useState<PromoFormDraft>(EMPTY_PROMO_DRAFT);
  const [promoError, setPromoError] = useState<string | null>(null);
  const [savingPromo, setSavingPromo] = useState(false);
  const [busyCode, setBusyCode] = useState<string | null>(null);
  const [confirmDeleteCode, setConfirmDeleteCode] = useState<string | null>(null);

  // Story claims queue state
  const [storyFilter, setStoryFilter] = useState<StoryFilterId>('pending_review');
  const [busyClaimId, setBusyClaimId] = useState<string | null>(null);
  const [rejectNoteById, setRejectNoteById] = useState<Record<string, string>>({});
  const [lightboxImage, setLightboxImage] = useState<{
    src: string;
    title: string;
  } | null>(null);
  const [recentlyApprovedIds, setRecentlyApprovedIds] = useState<Set<string>>(
    () => new Set()
  );

  const iqdLabel = language === 'en' ? 'IQD' : 'د.ع';

  const copy = useMemo(() => {
    if (language === 'ku') {
      return {
        title: 'کۆدەکان، ئینفلوێنسەر و ستۆری',
        subtitle:
          'بەڕێوەبردنی کۆدی ئینفلوێنسەر و کەمپەین بە ئاماری ڕاستەوخۆ، هەروەها پەسەندکردنی داواکارییەکانی «وێنە بگرە و قازانج بکە».',
        promosTab: 'کۆدی داشکاندن و ئینفلوێنسەر',
        storiesTab: 'لیستی داواکاری ستۆری',
        refresh: 'نوێکردنەوە',
        createCode: 'زیادکردنی کۆدی نوێ',
        editCode: 'دەستکاری کۆد',
        searchPlaceholder: 'گەڕان بە کۆد یان ناوی ئینفلوێنسەر…',
        kpiActiveCodes: 'کۆدی چالاک',
        kpiTotalUses: 'کۆی بەکارهێنان',
        kpiDeliveredOrders: 'داواکاری گەیشتوو',
        kpiDeliveredRevenue: 'داهاتی گەیشتوو',
        colCodeOwner: 'کۆد و ئینفلوێنسەر',
        colOffer: 'داشکاندن و مەرجەکان',
        colUses: 'بەکارهێنان',
        colNewCustomers: 'کڕیاری نوێ',
        colDelivered: 'گەیشتوو',
        colCancelled: 'هەڵوەشاوە/ساختە',
        colRevenue: 'داهاتی گەیشتوو',
        colActions: 'کردارەکان',
        activeLabel: 'چالاک',
        pausedLabel: 'وەستاو',
        firstOrderOnly: 'تەنها داواکاری یەکەم',
        minOrderPrefix: 'کەمترین:',
        expiresPrefix: 'بەسەرچوون:',
        capPrefix: 'سنوور:',
        noCodesTitle: 'هێشتا هیچ کۆدێکی ئینفلوێنسەر یان کەمپەین نییە',
        noCodesBody:
          'کۆدێک وەک ERBILFOOD یان ZANA20 دروست بکە بۆ پێوانەکردنی فرۆشی ڕاستەقینەی هەر کەمپەینێک.',
        codeLabel: 'کۆدی داشکاندن (پیتی ئینگلیزی و ژمارە) *',
        ownerLabel: 'ناوی ئینفلوێنسەر یان کەمپەین *',
        discountTypeLabel: 'جۆری داشکاندن',
        fixedIqdOption: 'بڕی دیاریکراو (د.ع)',
        percentOption: 'ڕێژەی سەدی (%)',
        discountValueLabel: 'بڕی داشکاندن *',
        minOrderLabel: 'کەمترین بڕی داواکاری (د.ع)',
        expiryLabel: 'بەرواری بەسەرچوون (ئارەزوومەندانە)',
        maxUsesLabel: 'زۆرترین ژمارەی بەکارهێنان (بەتاڵ = بێسنوور)',
        firstOrderToggle: 'تەنها بۆ داواکاری یەکەمی کڕیار',
        activeToggle: 'کۆدەکە چالاک بێت لە کاتی پارەداندا',
        save: 'پاشەکەوتکردن',
        saving: 'پاشەکەوتکردن…',
        cancel: 'پاشگەزبوونەوە',
        confirmDelete: 'دڵنیایت لە سڕینەوە؟',
        deleteYes: 'بەڵێ، بیسڕەوە',
        pause: 'ڕاگرتن',
        resume: 'چالاککردن',
        edit: 'دەستکاری',
        delete: 'سڕینەوە',
        filterPending: 'چاوەڕوانی پشکنین',
        filterApproved: 'پەسەندکراو',
        filterRejected: 'ڕەتکراوە',
        filterAll: 'هەمووی',
        noStories: 'هیچ داواکارییەکی ستۆری لەم بەشەدا نییە.',
        approveBtn: `پەسەندکردن (+${formatIqdNumber(STORY_REWARD_IQD)} د.ع)`,
        rejectBtn: 'ڕەتکردنەوە',
        rejectNotePlaceholder: 'هۆکاری ڕەتکردنەوە (ئارەزوومەندانە)…',
        whatsappConfirmBtn: 'ناردنی نامەی دڵنیابوونەوە لە واتساپ',
        approvedBadge: 'پەسەندکراو · بانکی کاش زیادکرا',
        rejectedBadge: 'ڕەتکراوە',
        pendingBadge: 'چاوەڕوانی پشکنین',
        viewScreenshot: 'بینینی سکرینشۆت',
        noScreenshot: 'بێ سکرینشۆت (تەنها هاندڵ)',
        orderPrefix: 'داواکاری',
        savedPromoToast: 'کۆدی داشکاندن بە سەرکەوتوویی پاشەکەوت کرا.',
        deletedPromoToast: 'کۆدەکە سڕایەوە.',
        approvedStoryToast: 'ستۆری پەسەند کرا و 2,000 د.ع زیاد کرا بۆ بانکی کاشی کڕیار.',
        rejectedStoryToast: 'داواکاری ستۆری ڕەتکرایەوە.',
        invalidCodeError: 'تکایە کۆدێک بنووسە کە لانی کەم ٣ پیت یان ژمارە بێت.',
        invalidValueError: 'تکایە بڕی داشکاندنی دروست بنووسە.',
      };
    }
    if (language === 'ar') {
      return {
        title: 'الأكواد والمؤثرون وطلبات الستوري',
        subtitle:
          'إدارة أكواد المؤثرين والحملات مع تتبع الإيرادات المباشر، ومراجعة طلبات «صوّر واربح».',
        promosTab: 'أكواد الخصم والمؤثرين',
        storiesTab: 'قائمة طلبات الستوري',
        refresh: 'تحديث',
        createCode: 'إنشاء كود جديد',
        editCode: 'تعديل الكود',
        searchPlaceholder: 'بحث بالكود أو اسم المؤثر…',
        kpiActiveCodes: 'أكواد نشطة',
        kpiTotalUses: 'إجمالي الاستخدام',
        kpiDeliveredOrders: 'طلبات مُسلّمة',
        kpiDeliveredRevenue: 'الإيرادات المُسلّمة',
        colCodeOwner: 'الكود والمؤثر',
        colOffer: 'الخصم والشروط',
        colUses: 'الاستخدام',
        colNewCustomers: 'عملاء جدد',
        colDelivered: 'تم التوصيل',
        colCancelled: 'ملغى/وهمي',
        colRevenue: 'الإيراد المُسلّم',
        colActions: 'إجراءات',
        activeLabel: 'نشط',
        pausedLabel: 'متوقف',
        firstOrderOnly: 'أول طلب فقط',
        minOrderPrefix: 'الحد الأدنى:',
        expiresPrefix: 'ينتهي:',
        capPrefix: 'الحد الأقصى:',
        noCodesTitle: 'لا توجد أكواد مؤثرين أو حملات بعد',
        noCodesBody:
          'أنشئ كوداً مثل ERBILFOOD أو ZANA20 لتتبع الطلبات والإيرادات الحقيقية لكل حملة.',
        codeLabel: 'كود الخصم (حروف إنجليزية وأرقام) *',
        ownerLabel: 'اسم المؤثر أو الحملة *',
        discountTypeLabel: 'نوع الخصم',
        fixedIqdOption: 'مبلغ ثابت (د.ع)',
        percentOption: 'نسبة مئوية (%)',
        discountValueLabel: 'قيمة الخصم *',
        minOrderLabel: 'الحد الأدنى للطلب (د.ع)',
        expiryLabel: 'تاريخ الانتهاء (اختياري)',
        maxUsesLabel: 'الحد الأقصى للاستخدام (فارغ = غير محدود)',
        firstOrderToggle: 'مقتصر على أول طلب للعميل فقط',
        activeToggle: 'الكود نشط ومتاح عند الدفع',
        save: 'حفظ',
        saving: 'جاري الحفظ…',
        cancel: 'إلغاء',
        confirmDelete: 'تأكيد الحذف؟',
        deleteYes: 'نعم، احذف',
        pause: 'إيقاف',
        resume: 'تفعيل',
        edit: 'تعديل',
        delete: 'حذف',
        filterPending: 'قيد المراجعة',
        filterApproved: 'مقبول',
        filterRejected: 'مرفوض',
        filterAll: 'الكل',
        noStories: 'لا توجد طلبات ستوري في هذا القسم.',
        approveBtn: `قبول (+${formatIqdNumber(STORY_REWARD_IQD)} د.ع)`,
        rejectBtn: 'رفض',
        rejectNotePlaceholder: 'سبب الرفض (اختياري)…',
        whatsappConfirmBtn: 'إرسال تأكيد عبر واتساب',
        approvedBadge: 'تمت الموافقة · أُضيف للكاش بنك',
        rejectedBadge: 'مرفوض',
        pendingBadge: 'قيد المراجعة',
        viewScreenshot: 'عرض لقطة الشاشة',
        noScreenshot: 'بدون لقطة شاشة (حساب فقط)',
        orderPrefix: 'طلب',
        savedPromoToast: 'تم حفظ كود الخصم بنجاح.',
        deletedPromoToast: 'تم حذف كود الخصم.',
        approvedStoryToast: 'تمت الموافقة وإضافة 2,000 د.ع إلى كاش بنك العميل.',
        rejectedStoryToast: 'تم رفض طلب الستوري.',
        invalidCodeError: 'أدخل كوداً مكوناً من 3 أحرف أو أرقام على الأقل.',
        invalidValueError: 'أدخل قيمة خصم صالحة.',
      };
    }
    return {
      title: 'Promos, Influencers & Story Claims',
      subtitle:
        'Create trackable campaign codes sorted by delivered revenue and review customer "Snap & Earn" Story repost claims.',
      promosTab: 'Promo & Influencer Codes',
      storiesTab: 'Story Claims Queue',
      refresh: 'Refresh',
      createCode: 'Create Campaign Code',
      editCode: 'Edit Campaign Code',
      searchPlaceholder: 'Search by code or influencer name…',
      kpiActiveCodes: 'Active Codes',
      kpiTotalUses: 'Total Campaign Uses',
      kpiDeliveredOrders: 'Delivered Orders',
      kpiDeliveredRevenue: 'Delivered Revenue',
      colCodeOwner: 'Code & Influencer',
      colOffer: 'Offer & Rules',
      colUses: 'Uses',
      colNewCustomers: 'New Customers',
      colDelivered: 'Delivered',
      colCancelled: 'Cancelled / Fake',
      colRevenue: 'Delivered Revenue',
      colActions: 'Actions',
      activeLabel: 'Active',
      pausedLabel: 'Paused',
      firstOrderOnly: 'First order only',
      minOrderPrefix: 'Min:',
      expiresPrefix: 'Exp:',
      capPrefix: 'Cap:',
      noCodesTitle: 'No influencer or campaign codes yet',
      noCodesBody:
        'Create codes like ERBILFOOD or ZANA20 to track unique new customers and real delivered COD revenue.',
      codeLabel: 'Promo Code (A-Z, 0-9) *',
      ownerLabel: 'Influencer or Campaign Name *',
      discountTypeLabel: 'Discount Type',
      fixedIqdOption: 'Fixed Amount (IQD)',
      percentOption: 'Percentage (%)',
      discountValueLabel: 'Discount Value *',
      minOrderLabel: 'Minimum Order (IQD)',
      expiryLabel: 'Expiry Date (optional)',
      maxUsesLabel: 'Max Uses (blank = unlimited)',
      firstOrderToggle: 'Restrict to customer first order only',
      activeToggle: 'Code is active at checkout',
      save: 'Save Code',
      saving: 'Saving…',
      cancel: 'Cancel',
      confirmDelete: 'Delete code?',
      deleteYes: 'Confirm Delete',
      pause: 'Pause',
      resume: 'Activate',
      edit: 'Edit',
      delete: 'Delete',
      filterPending: 'Pending Review',
      filterApproved: 'Approved',
      filterRejected: 'Rejected',
      filterAll: 'All',
      noStories: 'No Story repost claims match this filter.',
      approveBtn: `Approve (+${formatIqdNumber(STORY_REWARD_IQD)} IQD)`,
      rejectBtn: 'Reject',
      rejectNotePlaceholder: 'Rejection reason (optional)…',
      whatsappConfirmBtn: 'Send WhatsApp Confirmation',
      approvedBadge: 'Approved · Cash Bank Credited',
      rejectedBadge: 'Rejected',
      pendingBadge: 'Pending Review',
      viewScreenshot: 'View Screenshot',
      noScreenshot: 'No screenshot attached (handle only)',
      orderPrefix: 'Order',
      savedPromoToast: 'Campaign promo code saved.',
      deletedPromoToast: 'Promo code deleted.',
      approvedStoryToast: 'Story claim approved and +2,000 IQD credited to Cash Bank.',
      rejectedStoryToast: 'Story claim rejected.',
      invalidCodeError: 'Enter a promo code with at least 3 letters or numbers.',
      invalidValueError: 'Enter a valid discount value.',
    };
  }, [language]);

  const analyticsRows = useMemo(
    () => computePromoCodeAnalytics(promoCodes, orders),
    [promoCodes, orders]
  );

  const filteredAnalytics = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return analyticsRows;
    return analyticsRows.filter(
      (r) =>
        r.promo.code.toLowerCase().includes(q) ||
        r.promo.ownerName.toLowerCase().includes(q)
    );
  }, [analyticsRows, searchQuery]);

  const kpis = useMemo(() => {
    let activeCodes = 0;
    let totalUses = 0;
    let deliveredOrders = 0;
    let deliveredRevenue = 0;
    for (const row of analyticsRows) {
      if (row.promo.active) activeCodes += 1;
      totalUses += row.totalUses;
      deliveredOrders += row.deliveredPaidOrders;
      deliveredRevenue += row.deliveredRevenueIqd;
    }
    return { activeCodes, totalUses, deliveredOrders, deliveredRevenue };
  }, [analyticsRows]);

  const storyCounts = useMemo(() => {
    let pending = 0;
    let approved = 0;
    let rejected = 0;
    for (const c of storyClaims) {
      if (c.status === 'pending_review') pending += 1;
      else if (c.status === 'approved') approved += 1;
      else rejected += 1;
    }
    return { pending, approved, rejected, all: storyClaims.length };
  }, [storyClaims]);

  const filteredStoryClaims = useMemo(() => {
    if (storyFilter === 'all') return storyClaims;
    return storyClaims.filter((c) => c.status === storyFilter);
  }, [storyClaims, storyFilter]);

  const openCreateModal = () => {
    setPromoDraft(EMPTY_PROMO_DRAFT);
    setPromoError(null);
    setPromoModalOpen(true);
  };

  const openEditModal = (promo: PromoCodeRecord) => {
    setPromoDraft({
      code: promo.code,
      ownerName: promo.ownerName,
      discountType: promo.discountType,
      discountValue: String(promo.discountValue),
      minOrderIqd: String(promo.minOrderIqd ?? 0),
      firstOrderOnly: Boolean(promo.firstOrderOnly),
      expiryDate: promo.expiryDate ?? '',
      maxUses: promo.maxUses ? String(promo.maxUses) : '',
      active: promo.active,
      isEditing: true,
    });
    setPromoError(null);
    setPromoModalOpen(true);
  };

  const handleSavePromo = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = normalizePromoCode(promoDraft.code);
    if (cleanCode.length < 3) {
      setPromoError(copy.invalidCodeError);
      return;
    }
    const val = Number(promoDraft.discountValue);
    if (!Number.isFinite(val) || val <= 0 || (promoDraft.discountType === 'percent' && val > 80)) {
      setPromoError(copy.invalidValueError);
      return;
    }
    const minOrder = Math.max(0, Math.round(Number(promoDraft.minOrderIqd) || 0));
    const maxUsesNum = promoDraft.maxUses.trim()
      ? Math.max(1, Math.round(Number(promoDraft.maxUses) || 0))
      : null;

    setSavingPromo(true);
    setPromoError(null);
    try {
      const saved = await savePromoCodeAdmin(actor, {
        code: cleanCode,
        ownerName: promoDraft.ownerName.trim() || cleanCode,
        discountType: promoDraft.discountType,
        discountValue: Math.round(val),
        minOrderIqd: minOrder,
        firstOrderOnly: promoDraft.firstOrderOnly,
        expiryDate: promoDraft.expiryDate.trim() || null,
        maxUses: maxUsesNum,
        active: promoDraft.active,
      });

      const exists = promoCodes.some((p) => p.code === saved.code);
      const nextList = exists
        ? promoCodes.map((p) => (p.code === saved.code ? saved : p))
        : [saved, ...promoCodes];
      onPromoCodesChange(nextList);
      setPromoModalOpen(false);
      onToast(`${copy.savedPromoToast} (${saved.code})`);
    } catch (err) {
      setPromoError(err instanceof Error ? err.message : 'Failed to save promo code.');
    } finally {
      setSavingPromo(false);
    }
  };

  const handleToggleActive = async (promo: PromoCodeRecord) => {
    setBusyCode(promo.code);
    try {
      await togglePromoCodeActiveAdmin(actor, promo);
      onPromoCodesChange(
        promoCodes.map((p) =>
          p.code === promo.code ? { ...p, active: !p.active } : p
        )
      );
    } finally {
      setBusyCode(null);
    }
  };

  const handleDeletePromo = async (code: string) => {
    setBusyCode(code);
    try {
      await deletePromoCodeAdmin(actor, code);
      onPromoCodesChange(promoCodes.filter((p) => p.code !== code));
      setConfirmDeleteCode(null);
      onToast(`${copy.deletedPromoToast} (${code})`);
    } finally {
      setBusyCode(null);
    }
  };

  const handleApproveStory = async (claim: StoryClaimRecord) => {
    setBusyClaimId(claim.id);
    try {
      await approveStoryClaimAdmin(actor, claim);
      onStoryClaimsChange(
        storyClaims.map((c) =>
          c.id === claim.id
            ? {
                ...c,
                status: 'approved' as StoryClaimStatus,
                reviewedBy: actor.email || actor.uid,
                updatedAtMs: Date.now(),
              }
            : c
        )
      );
      setRecentlyApprovedIds((prev) => {
        const next = new Set(prev);
        next.add(claim.id);
        return next;
      });
      onToast(copy.approvedStoryToast);
    } finally {
      setBusyClaimId(null);
    }
  };

  const handleRejectStory = async (claim: StoryClaimRecord) => {
    setBusyClaimId(claim.id);
    try {
      const note = rejectNoteById[claim.id] || '';
      await rejectStoryClaimAdmin(actor, claim, note);
      onStoryClaimsChange(
        storyClaims.map((c) =>
          c.id === claim.id
            ? {
                ...c,
                status: 'rejected' as StoryClaimStatus,
                adminNote: note.trim() || null,
                reviewedBy: actor.email || actor.uid,
                updatedAtMs: Date.now(),
              }
            : c
        )
      );
      onToast(copy.rejectedStoryToast);
    } finally {
      setBusyClaimId(null);
    }
  };

  const platformLabel = (p: StoryClaimRecord['platform']) =>
    p === 'instagram' ? 'Instagram' : p === 'snapchat' ? 'Snapchat' : 'TikTok';

  return (
    <div className="space-y-6">
      {/* Header & Sub-Tab Switcher */}
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-[#15803D]">
            <Megaphone className="h-5 w-5" aria-hidden="true" />
            <h2 className="text-lg font-extrabold text-slate-900">{copy.title}</h2>
          </div>
          <p className="mt-1 text-sm text-slate-600">{copy.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void onRefresh()}
            disabled={loading}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw
              className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>{copy.refresh}</span>
          </button>

          {subTab === 'promos' && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#15803D] px-4 text-xs font-extrabold text-white transition hover:bg-[#116831]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>{copy.createCode}</span>
            </button>
          )}
        </div>
      </div>

      {/* Sub-tabs */}
      <div
        className="flex flex-wrap gap-2 border-b border-slate-200 pb-3"
        role="tablist"
      >
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'promos'}
          onClick={() => setSubTab('promos')}
          className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-sm font-bold transition ${
            subTab === 'promos'
              ? 'bg-[#15803D] text-white'
              : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <SponsoredTagSvg className="h-4 w-4" />
          <span>{copy.promosTab}</span>
          <span
            className={`rounded-md px-1.5 py-0.5 text-xs font-extrabold tabular-nums ${
              subTab === 'promos'
                ? 'bg-white/20 text-white'
                : 'bg-slate-100 text-slate-700'
            }`}
          >
            {promoCodes.length}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'stories'}
          onClick={() => setSubTab('stories')}
          className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-sm font-bold transition ${
            subTab === 'stories'
              ? 'bg-[#15803D] text-white'
              : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <Camera className="h-4 w-4" aria-hidden="true" />
          <span>{copy.storiesTab}</span>
          {storyCounts.pending > 0 && (
            <span className="rounded-md bg-[#F59E0B] px-1.5 py-0.5 text-xs font-extrabold tabular-nums text-white">
              {storyCounts.pending}
            </span>
          )}
        </button>
      </div>

      {/* SUB-TAB 1: PROMO & INFLUENCER CODES */}
      {subTab === 'promos' && (
        <div className="space-y-5">
          {/* KPI Strip */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-semibold text-slate-500">
                {copy.kpiActiveCodes}
              </p>
              <p className="mt-1.5 text-2xl font-extrabold tabular-nums text-slate-900">
                {kpis.activeCodes}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-semibold text-slate-500">
                {copy.kpiTotalUses}
              </p>
              <p className="mt-1.5 text-2xl font-extrabold tabular-nums text-slate-900">
                {kpis.totalUses}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-semibold text-slate-500">
                {copy.kpiDeliveredOrders}
              </p>
              <p className="mt-1.5 text-2xl font-extrabold tabular-nums text-[#15803D]">
                {kpis.deliveredOrders}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-semibold text-slate-500">
                {copy.kpiDeliveredRevenue}
              </p>
              <p className="mt-1.5 text-2xl font-extrabold tabular-nums text-[#15803D]">
                {formatIqdNumber(kpis.deliveredRevenue)}{' '}
                <span className="text-sm font-bold text-slate-500">{iqdLabel}</span>
              </p>
            </div>
          </div>

          {/* Search Bar */}
          <div className="relative max-w-md">
            <Search
              className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={copy.searchPlaceholder}
              className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white pe-4 ps-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#15803D] focus:outline-none"
            />
          </div>

          {/* Attribution Table */}
          {filteredAnalytics.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
              <Megaphone
                className="mx-auto h-9 w-9 text-slate-300"
                aria-hidden="true"
              />
              <h3 className="mt-3 text-base font-bold text-slate-900">
                {copy.noCodesTitle}
              </h3>
              <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">
                {copy.noCodesBody}
              </p>
              <button
                type="button"
                onClick={openCreateModal}
                className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#15803D] px-4 text-xs font-extrabold text-white hover:bg-[#116831]"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>{copy.createCode}</span>
              </button>
            </div>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[780px] border-collapse text-start text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-[#F8FAFC] text-xs font-bold uppercase tracking-wide text-slate-500">
                      <th className="px-4 py-3 text-start">{copy.colCodeOwner}</th>
                      <th className="px-4 py-3 text-start">{copy.colOffer}</th>
                      <th className="px-3 py-3 text-end">{copy.colUses}</th>
                      <th className="px-3 py-3 text-end">{copy.colNewCustomers}</th>
                      <th className="px-3 py-3 text-end">{copy.colDelivered}</th>
                      <th className="px-3 py-3 text-end">{copy.colCancelled}</th>
                      <th className="px-4 py-3 text-end">{copy.colRevenue}</th>
                      <th className="px-4 py-3 text-end">{copy.colActions}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredAnalytics.map((row) => {
                      const p = row.promo;
                      const isBusy = busyCode === p.code;
                      const offerLabel =
                        p.discountType === 'percent'
                          ? `${p.discountValue}%`
                          : `${formatIqdNumber(p.discountValue)} ${iqdLabel}`;
                      return (
                        <tr
                          key={p.code}
                          className="transition-colors hover:bg-slate-50/70"
                        >
                          <td className="px-4 py-3.5 align-top">
                            <div className="flex items-center gap-2">
                              <span
                                dir="ltr"
                                className="font-mono text-sm font-extrabold tracking-wider text-slate-900"
                              >
                                {p.code}
                              </span>
                              <span
                                className={`text-[11px] font-bold ${
                                  p.active ? 'text-[#15803D]' : 'text-amber-700'
                                }`}
                              >
                                · {p.active ? copy.activeLabel : copy.pausedLabel}
                              </span>
                            </div>
                            <p className="mt-0.5 text-xs font-medium text-slate-500">
                              {p.ownerName}
                            </p>
                          </td>

                          <td className="px-4 py-3.5 align-top">
                            <p className="text-sm font-extrabold tabular-nums text-[#15803D]">
                              {offerLabel}
                            </p>
                            <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                              {copy.minOrderPrefix} {formatIqdNumber(p.minOrderIqd)}{' '}
                              {iqdLabel}
                              {p.firstOrderOnly ? ` · ${copy.firstOrderOnly}` : ''}
                            </p>
                            {(p.expiryDate || p.maxUses) && (
                              <p className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
                                {p.expiryDate
                                  ? `${copy.expiresPrefix} ${p.expiryDate}`
                                  : ''}
                                {p.expiryDate && p.maxUses ? ' · ' : ''}
                                {p.maxUses
                                  ? `${copy.capPrefix} ${p.usesCount ?? row.totalUses}/${p.maxUses}`
                                  : ''}
                              </p>
                            )}
                          </td>

                          <td className="px-3 py-3.5 text-end font-bold tabular-nums text-slate-900">
                            {row.totalUses}
                          </td>
                          <td className="px-3 py-3.5 text-end font-bold tabular-nums text-slate-900">
                            {row.uniqueNewCustomers}
                          </td>
                          <td className="px-3 py-3.5 text-end font-extrabold tabular-nums text-[#15803D]">
                            {row.deliveredPaidOrders}
                          </td>
                          <td className="px-3 py-3.5 text-end font-semibold tabular-nums text-rose-600">
                            {row.cancelledFailedCod}
                          </td>
                          <td className="px-4 py-3.5 text-end font-extrabold tabular-nums text-slate-900">
                            {formatIqdNumber(row.deliveredRevenueIqd)} {iqdLabel}
                          </td>

                          <td className="px-4 py-3.5 text-end">
                            {confirmDeleteCode === p.code ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleDeletePromo(p.code)}
                                  className="min-h-[36px] rounded-lg bg-rose-600 px-2.5 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50"
                                >
                                  {copy.deleteYes}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteCode(null)}
                                  className="min-h-[36px] rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                                >
                                  {copy.cancel}
                                </button>
                              </div>
                            ) : (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => openEditModal(p)}
                                  title={copy.edit}
                                  className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100"
                                >
                                  <Edit3 className="h-4 w-4" aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleToggleActive(p)}
                                  title={p.active ? copy.pause : copy.resume}
                                  className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                                >
                                  {p.active ? (
                                    <PauseCircle
                                      className="h-4 w-4 text-amber-600"
                                      aria-hidden="true"
                                    />
                                  ) : (
                                    <PlayCircle
                                      className="h-4 w-4 text-[#15803D]"
                                      aria-hidden="true"
                                    />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => setConfirmDeleteCode(p.code)}
                                  title={copy.delete}
                                  className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                                >
                                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 2: STORY CLAIMS QUEUE */}
      {subTab === 'stories' && (
        <div className="space-y-4">
          {/* Filter Bar */}
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'pending_review', label: copy.filterPending, count: storyCounts.pending },
                { id: 'approved', label: copy.filterApproved, count: storyCounts.approved },
                { id: 'rejected', label: copy.filterRejected, count: storyCounts.rejected },
                { id: 'all', label: copy.filterAll, count: storyCounts.all },
              ] as Array<{ id: StoryFilterId; label: string; count: number }>
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setStoryFilter(f.id)}
                className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-3.5 text-xs font-bold transition ${
                  storyFilter === f.id
                    ? 'bg-slate-900 text-white'
                    : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span>{f.label}</span>
                <span className="tabular-nums opacity-80">{f.count}</span>
              </button>
            ))}
          </div>

          {filteredStoryClaims.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
              {copy.noStories}
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {filteredStoryClaims.map((claim) => {
                const isBusy = busyClaimId === claim.id;
                const waUrl = buildStoryApprovedWhatsAppUrl({
                  phoneNormalized: claim.phoneNormalized,
                  customerName: claim.customerName,
                  orderNumber: claim.orderNumber,
                  bonusIqd: claim.bonusIqd,
                  lang: language,
                });
                const justApproved = recentlyApprovedIds.has(claim.id);

                return (
                  <div
                    key={claim.id}
                    className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4"
                  >
                    <div className="flex items-start gap-3.5">
                      {/* Screenshot Thumbnail */}
                      {claim.screenshotDataUrl ? (
                        <button
                          type="button"
                          onClick={() =>
                            setLightboxImage({
                              src: claim.screenshotDataUrl!,
                              title: `${claim.customerName} · ${claim.orderNumber} · ${claim.socialHandle}`,
                            })
                          }
                          className="group relative h-24 w-20 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-100"
                          title={copy.viewScreenshot}
                        >
                          <img
                            src={claim.screenshotDataUrl}
                            alt={claim.socialHandle}
                            className="h-full w-full object-cover transition group-hover:scale-105"
                          />
                          <span className="absolute inset-x-0 bottom-0 bg-slate-900/70 py-0.5 text-center text-[10px] font-bold text-white">
                            <ExternalLink
                              className="mx-auto h-3 w-3"
                              aria-hidden="true"
                            />
                          </span>
                        </button>
                      ) : (
                        <div className="flex h-24 w-20 shrink-0 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-[#F8FAFC] px-1 text-center text-[10px] font-medium text-slate-400">
                          <Camera className="mb-1 h-4 w-4" aria-hidden="true" />
                          <span>{copy.noScreenshot}</span>
                        </div>
                      )}

                      {/* Claim Details */}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <h3 className="truncate text-sm font-extrabold text-slate-900">
                            {claim.customerName}
                          </h3>
                          <span
                            className={`text-[11px] font-extrabold ${
                              claim.status === 'approved'
                                ? 'text-[#15803D]'
                                : claim.status === 'rejected'
                                  ? 'text-rose-600'
                                  : 'text-amber-700'
                            }`}
                          >
                            {claim.status === 'approved'
                              ? copy.approvedBadge
                              : claim.status === 'rejected'
                                ? copy.rejectedBadge
                                : copy.pendingBadge}
                          </span>
                        </div>

                        <p className="mt-1 text-xs font-semibold text-slate-600 tabular-nums">
                          {copy.orderPrefix} {claim.orderNumber} ·{' '}
                          <span dir="ltr">{claim.phoneDisplay || claim.phoneNormalized}</span>
                        </p>

                        <p className="mt-1 text-xs font-bold text-slate-800">
                          {platformLabel(claim.platform)} ·{' '}
                          <span dir="ltr" className="text-[#15803D]">
                            {claim.socialHandle}
                          </span>
                        </p>

                        <p className="mt-1 text-[11px] text-slate-400 tabular-nums">
                          {formatShortDate(claim.createdAtMs, language)} · +
                          {formatIqdNumber(claim.bonusIqd)} {iqdLabel}
                        </p>

                        {claim.adminNote && (
                          <p className="mt-1.5 text-xs text-rose-700">
                            {claim.adminNote}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Actions */}
                    {claim.status === 'pending_review' ? (
                      <div className="space-y-2.5 border-t border-slate-100 pt-3">
                        <input
                          type="text"
                          value={rejectNoteById[claim.id] ?? ''}
                          onChange={(e) =>
                            setRejectNoteById((prev) => ({
                              ...prev,
                              [claim.id]: e.target.value,
                            }))
                          }
                          placeholder={copy.rejectNotePlaceholder}
                          className="min-h-[40px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#15803D] focus:bg-white focus:outline-none"
                        />
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleApproveStory(claim)}
                            className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#15803D] px-3.5 text-xs font-extrabold text-white transition hover:bg-[#116831] disabled:opacity-50"
                          >
                            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                            <span>{copy.approveBtn}</span>
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleRejectStory(claim)}
                            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 text-xs font-bold text-rose-700 transition hover:bg-rose-100 disabled:opacity-50"
                          >
                            <XCircle className="h-4 w-4" aria-hidden="true" />
                            <span>{copy.rejectBtn}</span>
                          </button>
                        </div>
                      </div>
                    ) : claim.status === 'approved' ? (
                      <div
                        className={`border-t border-slate-100 pt-3 ${
                          justApproved ? 'rounded-xl bg-emerald-50/70 p-2.5' : ''
                        }`}
                      >
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#15803D] px-4 text-xs font-extrabold text-white transition hover:bg-[#116831]"
                        >
                          <MessageCircle className="h-4 w-4" aria-hidden="true" />
                          <span>{copy.whatsappConfirmBtn}</span>
                        </a>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* CREATE / EDIT PROMO MODAL */}
      {promoModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h3 className="text-base font-extrabold text-slate-900">
                {promoDraft.isEditing ? copy.editCode : copy.createCode}
              </h3>
              <button
                type="button"
                onClick={() => setPromoModalOpen(false)}
                aria-label={copy.cancel}
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSavePromo(e)} className="space-y-4 p-5">
              {promoError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
                  {promoError}
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    {copy.codeLabel}
                  </label>
                  <input
                    type="text"
                    required
                    disabled={promoDraft.isEditing}
                    dir="ltr"
                    value={promoDraft.code}
                    onChange={(e) =>
                      setPromoDraft((prev) => ({
                        ...prev,
                        code: normalizePromoCode(e.target.value),
                      }))
                    }
                    placeholder="ERBILFOOD"
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 font-mono text-sm font-bold uppercase text-slate-900 focus:border-[#15803D] focus:outline-none disabled:bg-slate-100 disabled:text-slate-500"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    {copy.ownerLabel}
                  </label>
                  <input
                    type="text"
                    required
                    value={promoDraft.ownerName}
                    onChange={(e) =>
                      setPromoDraft((prev) => ({
                        ...prev,
                        ownerName: e.target.value,
                      }))
                    }
                    placeholder="Zana Food Reviews"
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-[#15803D] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    {copy.discountTypeLabel}
                  </label>
                  <select
                    value={promoDraft.discountType}
                    onChange={(e) =>
                      setPromoDraft((prev) => ({
                        ...prev,
                        discountType:
                          e.target.value === 'percent' ? 'percent' : 'fixed_iqd',
                      }))
                    }
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-900 focus:border-[#15803D] focus:outline-none"
                  >
                    <option value="fixed_iqd">{copy.fixedIqdOption}</option>
                    <option value="percent">{copy.percentOption}</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    {copy.discountValueLabel}
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={promoDraft.discountType === 'percent' ? 80 : 250000}
                    dir="ltr"
                    value={promoDraft.discountValue}
                    onChange={(e) =>
                      setPromoDraft((prev) => ({
                        ...prev,
                        discountValue: e.target.value,
                      }))
                    }
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-bold tabular-nums text-slate-900 focus:border-[#15803D] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    {copy.minOrderLabel}
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={250}
                    dir="ltr"
                    value={promoDraft.minOrderIqd}
                    onChange={(e) =>
                      setPromoDraft((prev) => ({
                        ...prev,
                        minOrderIqd: e.target.value,
                      }))
                    }
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm tabular-nums text-slate-900 focus:border-[#15803D] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    {copy.expiryLabel}
                  </label>
                  <input
                    type="date"
                    dir="ltr"
                    value={promoDraft.expiryDate}
                    onChange={(e) =>
                      setPromoDraft((prev) => ({
                        ...prev,
                        expiryDate: e.target.value,
                      }))
                    }
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm tabular-nums text-slate-900 focus:border-[#15803D] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    {copy.maxUsesLabel}
                  </label>
                  <input
                    type="number"
                    min={1}
                    dir="ltr"
                    value={promoDraft.maxUses}
                    onChange={(e) =>
                      setPromoDraft((prev) => ({
                        ...prev,
                        maxUses: e.target.value,
                      }))
                    }
                    placeholder="∞"
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm tabular-nums text-slate-900 focus:border-[#15803D] focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-2.5 rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5">
                <label className="flex min-h-[36px] cursor-pointer items-center gap-2.5 text-xs font-bold text-slate-800">
                  <input
                    type="checkbox"
                    checked={promoDraft.firstOrderOnly}
                    onChange={(e) =>
                      setPromoDraft((prev) => ({
                        ...prev,
                        firstOrderOnly: e.target.checked,
                      }))
                    }
                    className="h-4 w-4 rounded border-slate-300 text-[#15803D] focus:ring-[#15803D]"
                  />
                  <span>{copy.firstOrderToggle}</span>
                </label>

                <label className="flex min-h-[36px] cursor-pointer items-center gap-2.5 text-xs font-bold text-slate-800">
                  <input
                    type="checkbox"
                    checked={promoDraft.active}
                    onChange={(e) =>
                      setPromoDraft((prev) => ({
                        ...prev,
                        active: e.target.checked,
                      }))
                    }
                    className="h-4 w-4 rounded border-slate-300 text-[#15803D] focus:ring-[#15803D]"
                  />
                  <span>{copy.activeToggle}</span>
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPromoModalOpen(false)}
                  className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-4 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  {copy.cancel}
                </button>
                <button
                  type="submit"
                  disabled={savingPromo}
                  className="min-h-[44px] rounded-xl bg-[#15803D] px-5 text-xs font-extrabold text-white hover:bg-[#116831] disabled:opacity-50"
                >
                  {savingPromo ? copy.saving : copy.save}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* SCREENSHOT LIGHTBOX */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4"
          onClick={() => setLightboxImage(null)}
        >
          <div
            className="relative max-h-[90vh] w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
              <p className="truncate text-xs font-bold text-slate-800">
                {lightboxImage.title}
              </p>
              <button
                type="button"
                onClick={() => setLightboxImage(null)}
                aria-label={copy.cancel}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="flex max-h-[75vh] items-center justify-center bg-slate-900 p-3">
              <img
                src={lightboxImage.src}
                alt={lightboxImage.title}
                className="max-h-[70vh] w-auto rounded-lg object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
