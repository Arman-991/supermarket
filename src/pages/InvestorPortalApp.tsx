import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  Boxes,
  CheckCircle2,
  Clock,
  Download,
  Flame,
  KeyRound,
  Loader2,
  LogOut,
  Package,
  Percent,
  RefreshCw,
  ShieldCheck,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import { BrandWordmarkLogo } from '../components/BrandWordmarkLogo';
import { ProductMediaImage } from '../components/ProductMediaImage';
import { APP_CONFIG } from '../config/appConfig';
import { auth } from '../lib/firebase';
import {
  loadCachedLanguage,
  saveCachedLanguage,
} from '../services/firestoreService';
import {
  clearStoredPartnerSession,
  fetchAllPartnersAdmin,
  fetchIsolatedPartnerPortalData,
  loadStoredPartnerSession,
  loginPartnerWithPasscode,
  signOutPartnerPortal,
  submitPartnerActionRequest,
  updatePartnerSelfPreferences,
} from '../services/partnerFirestoreService';
import type {
  Language,
  PartnerActionRequest,
  PartnerCurrency,
  PartnerPayoutRecord,
  PartnerRecord,
  PartnerSaleRecord,
  Product,
} from '../types/grocery';
import {
  DEFAULT_USD_TO_IQD_RATE,
  computePartnerDashboardSummary,
  formatPartnerCurrency,
  generatePartnerSettlementCsv,
  getProductTitleForLang,
  normalizeAppLangToPartnerLang,
  normalizePartnerLangToAppLang,
  type PartnerSkuMetrics,
} from '../utils/partnerEconomics';
import { navigateAppRoute } from '../utils/secretAdminUnlock';
import { loadActiveOwnerAuthSession } from '../utils/unifiedAuth';

const PORTAL_COPY = {
  en: {
    portalTitle: 'Investor & FBA Merchant Portal',
    portalSubtitle: 'Real-time shelf inventory, daily sales velocity, and payout statements.',
    backToStore: 'Storefront',
    signOut: 'Sign Out',
    refresh: 'Refresh',
    loginTitle: 'Partner Sign-In',
    loginSubtitle: 'Sign in with your SupperMart Partner ID and passcode to view your private shelf & payout dashboard.',
    partnerIdLabel: 'Partner ID',
    partnerIdPlaceholder: 'e.g. karwan-trading',
    passcodeLabel: 'Passcode',
    passcodePlaceholder: 'Enter portal passcode',
    signInBtn: 'Open Partner Dashboard',
    signingIn: 'Verifying access...',
    isolationNote: 'Strictly isolated view: You only see your own tagged SKUs, sales totals, and payouts. Customer personal data is never exposed.',
    ownerPreviewTitle: 'Owner Preview Mode',
    ownerPreviewSubtitle: 'Inspect any active partner dashboard as seen by that partner:',
    fbaBadge: 'FBA Merchant',
    investorBadge: 'Managed Investor Lot',
    kpiUnitsLeft: 'Units Left on Shelf',
    kpiSellThrough: 'Sell-through',
    kpiSoldToday: 'Sold Today',
    soldTodayBadge: 'SOLD TODAY',
    noSalesTodayBadge: 'NO SALES TODAY',
    kpiPendingPayout: 'Pending Payout',
    viewLedger: 'View settlement ledger',
    kpiStockHealth: 'Stock Health',
    restockSoon: 'Restock Soon',
    slowMovers: 'Slow Movers',
    inventoryTitle: 'My Shelf Inventory',
    inventoryEmpty: 'No SKUs are currently assigned to your partner account. Ask SupperMart Admin to tag your shelf items.',
    shelfSlot: 'Slot',
    daysOnShelf: 'days on shelf',
    outOfStock: 'Out of Stock',
    avg7d: '7d Avg',
    unitsPerDay: '/day',
    estSoldOut: 'Est. Sold Out',
    days: 'days',
    noRecentSales: 'No 7d sales',
    hotSeller: 'Hot Seller',
    steady: 'Steady',
    slowMover: 'Slow Mover',
    rentWarningTitle: '45-Day Shelf Rent Warning',
    rentWarningDesc: 'Item on shelf 45+ days — monthly shelf rent doubles unless cleared. Approve a 10–25% flash discount to accelerate sales.',
    cost: 'Cost',
    retail: 'Retail',
    yourShare: 'Net/unit',
    totalEarned: 'Total Net Earned',
    requestRestock: 'Request Restock',
    approveFlashDiscount: 'Approve Flash Discount',
    payoutsTitle: 'Monthly Payout & Settlement History',
    payoutFormula: 'Gross Sales − Commission / Profit Share − Shelf Rent = Net Payout',
    exportCsv: 'Export CSV',
    month: 'Month',
    unitsSold: 'Units Sold',
    grossSales: 'Gross Sales',
    commissionShare: 'Commission / Share',
    shelfRent: 'Shelf Rent',
    netPayout: 'Net Payout',
    status: 'Status',
    paid: 'Paid',
    pending: 'Pending',
    emptyPayouts: 'No settlement statements generated yet.',
    requestsTitle: 'My Submitted Requests',
    restockModalTitle: 'Request Shelf Restock',
    restockQtyLabel: 'Units to Deliver to Warehouse',
    discountModalTitle: 'Approve Flash Discount (10–25%)',
    discountPctLabel: 'Discount Percentage',
    noteLabel: 'Note for SupperMart Ops (optional)',
    notePlaceholder: 'e.g. Delivery ready tomorrow morning',
    submitRequest: 'Submit Request',
    submitting: 'Submitting...',
    cancel: 'Cancel',
    requestSent: 'Request sent to SupperMart Admin for review.',
  },
  ku: {
    portalTitle: 'پۆرتاڵی وەبەرهێنەر و بازرگانی FBA',
    portalSubtitle: 'چاودێری ڕاستەوخۆی کاڵای سەر ڕەفە، خێرایی فرۆشتنی ڕۆژانە و حیساباتی مانگانە.',
    backToStore: 'فرۆشگا',
    signOut: 'چوونەدەرەوە',
    refresh: 'نوێکردنەوە',
    loginTitle: 'چوونەژوورەوەی هاوبەش',
    loginSubtitle: 'بە ناسنامەی هاوبەش و وشەی نهێنی بچۆ ژوورەوە بۆ بینینی ڕەفە و داهاتی تایبەتی خۆت.',
    partnerIdLabel: 'ناسنامەی هاوبەش (Partner ID)',
    partnerIdPlaceholder: 'نموونە: karwan-trading',
    passcodeLabel: 'وشەی نهێنی',
    passcodePlaceholder: 'وشەی نهێنی پۆرتاڵ بنووسە',
    signInBtn: 'کردنەوەی داشبۆردی هاوبەش',
    signingIn: 'پشکنینی ڕێگەپێدان...',
    isolationNote: 'تایبەتمەندی تەواو: تەنها کاڵا و فرۆش و حیساباتی خۆت دەبینیت. زانیاری کەسی کڕیاران هەرگیز پیشان نادرێت.',
    ownerPreviewTitle: 'دۆخی پێشبینینی خاوەن',
    ownerPreviewSubtitle: 'هاوبەشێک هەڵبژێرە بۆ بینینی داشبۆردە تایبەتەکەی:',
    fbaBadge: 'بازرگانی FBA',
    investorBadge: 'وەبەرهێنەر (بەشی قازانج)',
    kpiUnitsLeft: 'ماوە لەسەر ڕەفە',
    kpiSellThrough: 'ڕێژەی فرۆشتن',
    kpiSoldToday: 'فرۆشراوی ئەمڕۆ',
    soldTodayBadge: 'ئەمڕۆ فرۆشرا',
    noSalesTodayBadge: 'ئەمڕۆ فرۆشتن نییە',
    kpiPendingPayout: 'پارەی چاوەڕوانکراو',
    viewLedger: 'بینینی خشتەی حیسابات',
    kpiStockHealth: 'تەندروستی کۆگا',
    restockSoon: 'پڕکردنەوەی خێرا',
    slowMovers: 'کاڵای خاو',
    inventoryTitle: 'کاڵاکانم لەسەر ڕەفە',
    inventoryEmpty: 'هێشتا هیچ کاڵایەک بە هەژمارەکەت نەبەستراوەتەوە.',
    shelfSlot: 'ڕەفە',
    daysOnShelf: 'ڕۆژ لەسەر ڕەفە',
    outOfStock: 'نەماوە',
    avg7d: 'تێکڕای ٧ ڕۆژ',
    unitsPerDay: '/ڕۆژ',
    estSoldOut: 'خەمڵاندنی تەواوبوون',
    days: 'ڕۆژ',
    noRecentSales: 'بێ فرۆش لە ٧ ڕۆژدا',
    hotSeller: 'پڕفرۆش',
    steady: 'جێگیر',
    slowMover: 'کاڵای خاو',
    rentWarningTitle: 'ئاگاداری کرێی ڕەفەی ٤٥ ڕۆژ',
    rentWarningDesc: 'کاڵاکە زیاتر لە ٤٥ ڕۆژە لەسەر ڕەفەیە — کرێی مانگانە دەبێتە دوو هێندە. داشکاندنی خێرای ١٠–٢٥٪ پەسەند بکە.',
    cost: 'تێچوو',
    retail: 'نرخی فرۆش',
    yourShare: 'قازانج/دانە',
    totalEarned: 'کۆی داهاتی سافی',
    requestRestock: 'داوای پڕکردنەوە',
    approveFlashDiscount: 'پەسەندی داشکاندنی خێرا',
    payoutsTitle: 'مێژووی حیسابات و پارەدانی مانگانە',
    payoutFormula: 'کۆی فرۆش − کۆمیشن / بەشی قازانج − کرێی ڕەفە = پارەی سافی',
    exportCsv: 'هەناردەکردنی CSV',
    month: 'مانگ',
    unitsSold: 'دانەی فرۆشراو',
    grossSales: 'کۆی فرۆش',
    commissionShare: 'کۆمیشن / بەش',
    shelfRent: 'کرێی ڕەفە',
    netPayout: 'پارەی سافی',
    status: 'دۆخ',
    paid: 'دراوە',
    pending: 'چاوەڕوانکراو',
    emptyPayouts: 'هێشتا هیچ حیساباتێکی مانگانە تۆمار نەکراوە.',
    requestsTitle: 'داواکارییە نێردراوەکانم',
    restockModalTitle: 'داواکاری پڕکردنەوەی ڕەفە',
    restockQtyLabel: 'ژمارەی دانە بۆ ناردن بۆ کۆگا',
    discountModalTitle: 'پەسەندکردنی داشکاندنی خێرا (١٠–٢٥٪)',
    discountPctLabel: 'ڕێژەی داشکاندن',
    noteLabel: 'تێبینی بۆ تیمی سوپەرمارت (ئارەزوومەندانە)',
    notePlaceholder: 'نموونە: سبەینێ بەیانی کاڵاکان دەنێرین',
    submitRequest: 'ناردنی داواکاری',
    submitting: 'ناردن...',
    cancel: 'هەڵوەشاندنەوە',
    requestSent: 'داواکارییەکەت بۆ ئەدمینی سوپەرمارت نێردرا.',
  },
  ar: {
    portalTitle: 'بوابة المستثمرين وتجار FBA',
    portalSubtitle: 'متابعة مباشرة لمخزون الرف، سرعة المبيعات اليومية، وكشوفات التسوية الشهرية.',
    backToStore: 'المتجر',
    signOut: 'تسجيل الخروج',
    refresh: 'تحديث',
    loginTitle: 'دخول الشركاء',
    loginSubtitle: 'سجّل الدخول بمعرّف الشريك والرمز السري للاطلاع على منتجاتك ومستحقاتك الخاصة.',
    partnerIdLabel: 'معرّف الشريك (Partner ID)',
    partnerIdPlaceholder: 'مثال: karwan-trading',
    passcodeLabel: 'الرمز السري',
    passcodePlaceholder: 'أدخل رمز دخول البوابة',
    signInBtn: 'فتح لوحة الشريك',
    signingIn: 'جاري التحقق...',
    isolationNote: 'عزل تام للبيانات: ترى فقط منتجاتك ومبيعاتك ومستحقاتك. بيانات العملاء الشخصية محمية ولا تظهر أبداً.',
    ownerPreviewTitle: 'وضع معاينة المالك',
    ownerPreviewSubtitle: 'اختر أي شريك نشط لمعاينة لوحته المعزولة:',
    fbaBadge: 'تاجر FBA',
    investorBadge: 'دفعة مستثمر',
    kpiUnitsLeft: 'المتبقي على الرف',
    kpiSellThrough: 'نسبة البيع',
    kpiSoldToday: 'مبيعات اليوم',
    soldTodayBadge: 'مبيعات اليوم',
    noSalesTodayBadge: 'لا مبيعات اليوم',
    kpiPendingPayout: 'الرصيد المستحق',
    viewLedger: 'عرض سجل التسويات',
    kpiStockHealth: 'صحة المخزون',
    restockSoon: 'تزويد قريب',
    slowMovers: 'بطيء الحركة',
    inventoryTitle: 'مخزوني على الرف',
    inventoryEmpty: 'لا توجد منتجات مربوطة بحسابك حالياً. تواصل مع إدارة سوبرمارت لربط منتجاتك.',
    shelfSlot: 'الرف',
    daysOnShelf: 'يوم على الرف',
    outOfStock: 'نفد المخزون',
    avg7d: 'متوسط 7 أيام',
    unitsPerDay: '/يوم',
    estSoldOut: 'النفاد المتوقع',
    days: 'يوم',
    noRecentSales: 'لا مبيعات آخر 7 أيام',
    hotSeller: 'سريع البيع',
    steady: 'مستقر',
    slowMover: 'بطيء الحركة',
    rentWarningTitle: 'تنبيه إيجار الرف بعد 45 يوماً',
    rentWarningDesc: 'المنتج على الرف منذ 45+ يوماً — يتضاعف إيجار الرف الشهري ما لم يُصفّى. وافق على خصم سريع 10–25% لتسريع البيع.',
    cost: 'التكلفة',
    retail: 'البيع',
    yourShare: 'صافي/وحدة',
    totalEarned: 'إجمالي صافي الأرباح',
    requestRestock: 'طلب إعادة تزويد',
    approveFlashDiscount: 'الموافقة على خصم سريع',
    payoutsTitle: 'سجل التسويات والمدفوعات الشهرية',
    payoutFormula: 'إجمالي المبيعات − العمولة / حصة الأرباح − إيجار الرف = صافي المستحق',
    exportCsv: 'تصدير CSV',
    month: 'الشهر',
    unitsSold: 'الوحدات المباعة',
    grossSales: 'إجمالي المبيعات',
    commissionShare: 'العمولة / الحصة',
    shelfRent: 'إيجار الرف',
    netPayout: 'صافي المستحق',
    status: 'الحالة',
    paid: 'مدفوع',
    pending: 'قيد الانتظار',
    emptyPayouts: 'لا توجد كشوفات تسوية بعد.',
    requestsTitle: 'طلباتي المرسلة',
    restockModalTitle: 'طلب إعادة تزويد الرف',
    restockQtyLabel: 'الكمية المراد توريدها للمخزن',
    discountModalTitle: 'الموافقة على خصم سريع (10–25%)',
    discountPctLabel: 'نسبة الخصم',
    noteLabel: 'ملاحظة لفريق سوبرمارت (اختياري)',
    notePlaceholder: 'مثال: التوريد جاهز غداً صباحاً',
    submitRequest: 'إرسال الطلب',
    submitting: 'جاري الإرسال...',
    cancel: 'إلغاء',
    requestSent: 'تم إرسال طلبك إلى إدارة سوبرمارت للمراجعة.',
  },
} as const;

const LANG_BUTTONS: Array<{ code: Language; label: string }> = [
  { code: 'en', label: 'EN' },
  { code: 'ku', label: 'کوردی' },
  { code: 'ar', label: 'عربي' },
];

function downloadCsv(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function InvestorPortalApp() {
  const [language, setLanguage] = useState<Language>(() => loadCachedLanguage());
  const [currency, setCurrency] = useState<PartnerCurrency>('IQD');

  // Auth & Owner preview state
  const [activePartnerId, setActivePartnerId] = useState<string | null>(null);
  const [isOwnerPreview, setIsOwnerPreview] = useState(false);
  const [ownerPartnerList, setOwnerPartnerList] = useState<PartnerRecord[]>([]);
  const [authChecking, setAuthChecking] = useState(true);

  // Login form state
  const [partnerIdInput, setPartnerIdInput] = useState('');
  const [passcodeInput, setPasscodeInput] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  // Isolated partner data
  const [partner, setPartner] = useState<PartnerRecord | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [sales, setSales] = useState<PartnerSaleRecord[]>([]);
  const [payouts, setPayouts] = useState<PartnerPayoutRecord[]>([]);
  const [requests, setRequests] = useState<PartnerActionRequest[]>([]);
  const [dataLoading, setDataLoading] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Request modal (restock or flash_discount)
  const [requestModal, setRequestModal] = useState<{
    product: Product;
    type: 'restock' | 'flash_discount';
    qty: number;
    discountPct: number;
    note: string;
  } | null>(null);
  const [submittingRequest, setSubmittingRequest] = useState(false);

  const ledgerRef = useRef<HTMLElement | null>(null);
  const L = PORTAL_COPY[language];
  const dir = language === 'en' ? 'ltr' : 'rtl';

  useEffect(() => {
    document.documentElement.dir = dir;
    document.documentElement.lang = language === 'ku' ? 'ckb' : language;
    saveCachedLanguage(language);
  }, [dir, language]);

  const loadPartnerWorkspace = useCallback(async (pid: string, syncPrefs = true) => {
    setDataLoading(true);
    setDataError(null);
    try {
      const result = await fetchIsolatedPartnerPortalData(pid);
      setPartner(result.partner);
      setProducts(result.products);
      setSales(result.sales);
      setPayouts(result.payouts);
      setRequests(result.requests);
      if (syncPrefs) {
        setCurrency(result.partner.displayCurrency || 'IQD');
        setLanguage(normalizePartnerLangToAppLang(result.partner.preferredLang));
      }
    } catch (err) {
      setDataError(
        err instanceof Error
          ? err.message
          : 'Unable to load your partner dashboard. Please sign in again.'
      );
      if (!isOwnerPreview) {
        clearStoredPartnerSession();
        setActivePartnerId(null);
      }
    } finally {
      setDataLoading(false);
    }
  }, [isOwnerPreview]);

  // Initial session check: restore Partner session or offer Owner Preview list
  useEffect(() => {
    let active = true;
    const init = async () => {
      try {
        const storedPartner = loadStoredPartnerSession();
        if (storedPartner && auth.currentUser) {
          if (!active) return;
          setActivePartnerId(storedPartner.partnerId);
          setIsOwnerPreview(false);
          setAuthChecking(false);
          await loadPartnerWorkspace(storedPartner.partnerId, true);
          return;
        }

        const ownerSession = loadActiveOwnerAuthSession();
        if (ownerSession && auth.currentUser) {
          const allPartners = await fetchAllPartnersAdmin().catch(() => []);
          if (!active) return;
          setOwnerPartnerList(allPartners.filter((p) => p.active));
        }
      } finally {
        if (active) setAuthChecking(false);
      }
    };
    void init();
    return () => {
      active = false;
    };
  }, [loadPartnerWorkspace]);

  const summary = useMemo(() => {
    if (!partner) return null;
    return computePartnerDashboardSummary({
      partner,
      products,
      sales,
      payouts,
    });
  }, [partner, products, sales, payouts]);

  const handleLoginSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setLoginBusy(true);
    try {
      const res = await loginPartnerWithPasscode(partnerIdInput, passcodeInput);
      if (!res.ok) {
        setLoginError(res.error);
        return;
      }
      setIsOwnerPreview(false);
      setActivePartnerId(res.partner.id);
      setPasscodeInput('');
      await loadPartnerWorkspace(res.partner.id, true);
    } finally {
      setLoginBusy(false);
    }
  };

  const handleOwnerSelectPartner = async (pid: string) => {
    setIsOwnerPreview(true);
    setActivePartnerId(pid);
    await loadPartnerWorkspace(pid, true);
  };

  const handleSignOut = async () => {
    if (!isOwnerPreview) {
      await signOutPartnerPortal();
    }
    setActivePartnerId(null);
    setPartner(null);
    setProducts([]);
    setSales([]);
    setPayouts([]);
    setRequests([]);
    setIsOwnerPreview(false);
  };

  const handleSwitchCurrency = (next: PartnerCurrency) => {
    setCurrency(next);
    if (partner && !isOwnerPreview) {
      void updatePartnerSelfPreferences(partner.id, { displayCurrency: next });
    }
  };

  const handleSwitchLanguage = (next: Language) => {
    setLanguage(next);
    if (partner && !isOwnerPreview) {
      void updatePartnerSelfPreferences(partner.id, {
        preferredLang: normalizeAppLangToPartnerLang(next),
      });
    }
  };

  const handleSubmitRequest = async () => {
    if (!partner || !requestModal) return;
    setSubmittingRequest(true);
    setDataError(null);
    try {
      const created = await submitPartnerActionRequest({
        partner,
        product: requestModal.product,
        requestType: requestModal.type,
        requestedQty: requestModal.type === 'restock' ? requestModal.qty : undefined,
        suggestedDiscountPct:
          requestModal.type === 'flash_discount' ? requestModal.discountPct : undefined,
        note: requestModal.note,
      });
      setRequests((prev) => [created, ...prev]);
      setRequestModal(null);
      setToast(L.requestSent);
    } catch (err) {
      setDataError(err instanceof Error ? err.message : 'Failed to submit request.');
    } finally {
      setSubmittingRequest(false);
    }
  };

  const usdRate = partner?.usdToIqdRate || DEFAULT_USD_TO_IQD_RATE;

  const formatMoney = (iqd: number) =>
    formatPartnerCurrency(iqd, currency, usdRate, language);

  const renderVelocityBadge = (m: PartnerSkuMetrics) => {
    if (m.velocityStatus === 'hot_seller') {
      return (
        <span className="inline-flex items-center gap-1 rounded-md bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-[#15803D]">
          <Flame className="h-3 w-3" aria-hidden="true" />
          <span>{L.hotSeller}</span>
        </span>
      );
    }
    if (m.velocityStatus === 'slow_mover') {
      return (
        <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">
          <Clock className="h-3 w-3" aria-hidden="true" />
          <span>{L.slowMover}</span>
        </span>
      );
    }
    return (
      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
        {L.steady}
      </span>
    );
  };

  const renderShelfBar = (m: PartnerSkuMetrics) => {
    const pct =
      m.qtyInitial > 0
        ? Math.max(0, Math.min(100, Math.round((m.qtyOnShelf / m.qtyInitial) * 100)))
        : m.qtyOnShelf > 0
          ? 100
          : 0;
    const barColor =
      m.shelfTier === 'healthy'
        ? 'bg-[#15803D]'
        : m.shelfTier === 'medium'
          ? 'bg-[#F59E0B]'
          : 'bg-rose-600';
    const textColor =
      m.shelfTier === 'healthy'
        ? 'text-[#15803D]'
        : m.shelfTier === 'medium'
          ? 'text-[#B45309]'
          : 'text-rose-700';

    return (
      <div className="space-y-1">
        <div className="flex items-center justify-between text-xs font-bold tabular-nums">
          <span className={textColor}>
            {m.qtyOnShelf === 0 ? L.outOfStock : `${m.qtyOnShelf} / ${m.qtyInitial}`}
          </span>
          <span className="text-[11px] font-semibold text-[#64748B]">{pct}%</span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-[#E2E8F0]">
          <div
            className={`h-full rounded-full transition-all ${barColor}`}
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>
    );
  };

  // 1. Checking Auth
  if (authChecking) {
    return (
      <div dir={dir} className="flex min-h-screen items-center justify-center bg-[#F8FAFC] p-6">
        <div className="w-full max-w-sm rounded-2xl border border-[#E2E8F0] bg-white p-8 text-center">
          <div className="mx-auto h-9 w-9 animate-spin rounded-full border-2 border-[#E2E8F0] border-t-[#15803D]" />
          <p className="mt-4 text-sm font-semibold text-[#475569]">{L.signingIn}</p>
        </div>
      </div>
    );
  }

  // 2. Role-Restricted Partner Login Gate
  if (!activePartnerId) {
    return (
      <div dir={dir} className="min-h-screen bg-[#F8FAFC] px-4 py-8 text-[#0F172A]">
        <div className="mx-auto max-w-md space-y-5">
          {/* Top Utility Row */}
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => navigateAppRoute('/')}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3.5 text-xs font-bold text-[#0F172A] hover:bg-[#F1F5F9]"
            >
              <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
              <span>{L.backToStore}</span>
            </button>

            <div className="inline-flex rounded-xl border border-[#CBD5E1] bg-white p-0.5">
              {LANG_BUTTONS.map((btn) => (
                <button
                  key={btn.code}
                  type="button"
                  onClick={() => setLanguage(btn.code)}
                  className={`min-h-[36px] rounded-lg px-2.5 text-xs font-bold transition-colors ${
                    language === btn.code
                      ? 'bg-[#15803D] text-white'
                      : 'text-[#475569] hover:bg-[#F1F5F9]'
                  }`}
                >
                  {btn.label}
                </button>
              ))}
            </div>
          </div>

          {/* Main Login Card */}
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs sm:p-7">
            <div className="flex items-center gap-3">
              <img
                src={APP_CONFIG.logoUrl}
                alt={APP_CONFIG.brandName}
                className="h-11 w-11 shrink-0 rounded-xl object-cover"
              />
              <div className="min-w-0">
                <BrandWordmarkLogo heightClassName="h-6" fallbackClassName="text-[#0F172A]" />
                <p className="text-xs font-semibold text-[#15803D]">{L.portalTitle}</p>
              </div>
            </div>

            <div className="mt-5">
              <h1 className="font-display text-xl font-bold text-[#0F172A]">{L.loginTitle}</h1>
              <p className="mt-1 text-xs leading-relaxed text-[#475569]">{L.loginSubtitle}</p>
            </div>

            {loginError && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{loginError}</span>
              </div>
            )}

            <form onSubmit={(e) => void handleLoginSubmit(e)} className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="partner-id-input"
                  className="block text-xs font-bold text-[#334155]"
                >
                  {L.partnerIdLabel}
                </label>
                <input
                  id="partner-id-input"
                  data-testid="partner-login-id"
                  type="text"
                  dir="ltr"
                  autoComplete="username"
                  required
                  value={partnerIdInput}
                  onChange={(e) => setPartnerIdInput(e.target.value)}
                  placeholder={L.partnerIdPlaceholder}
                  className="mt-1.5 min-h-[48px] w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 text-sm font-medium text-[#0F172A] focus:border-[#15803D] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="partner-passcode-input"
                  className="block text-xs font-bold text-[#334155]"
                >
                  {L.passcodeLabel}
                </label>
                <input
                  id="partner-passcode-input"
                  data-testid="partner-login-passcode"
                  type="password"
                  dir="ltr"
                  autoComplete="current-password"
                  required
                  value={passcodeInput}
                  onChange={(e) => setPasscodeInput(e.target.value)}
                  placeholder={L.passcodePlaceholder}
                  className="mt-1.5 min-h-[48px] w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 text-sm font-medium text-[#0F172A] focus:border-[#15803D] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                data-testid="partner-login-submit"
                disabled={loginBusy}
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#15803D] px-4 text-sm font-bold text-white hover:bg-[#166534] disabled:opacity-50"
              >
                {loginBusy ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <KeyRound className="h-4 w-4" aria-hidden="true" />
                )}
                <span>{loginBusy ? L.signingIn : L.signInBtn}</span>
              </button>
            </form>

            <div className="mt-5 flex items-start gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-[11px] leading-relaxed text-[#475569]">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#15803D]" aria-hidden="true" />
              <span>{L.isolationNote}</span>
            </div>
          </div>

          {/* Owner Preview Selector (Only visible when Owner is already signed in) */}
          {ownerPartnerList.length > 0 && (
            <div className="rounded-2xl border border-[#CBE7D5] bg-white p-5">
              <p className="text-xs font-bold text-[#15803D]">{L.ownerPreviewTitle}</p>
              <p className="mt-0.5 text-xs text-[#475569]">{L.ownerPreviewSubtitle}</p>
              <div className="mt-3 space-y-2">
                {ownerPartnerList.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => void handleOwnerSelectPartner(p.id)}
                    className="flex min-h-[46px] w-full items-center justify-between rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 text-start text-xs font-bold text-[#0F172A] hover:border-[#15803D] hover:bg-[#F0FDF4]"
                  >
                    <span>
                      {p.name}{' '}
                      <span className="font-mono font-normal text-[#64748B]">({p.id})</span>
                    </span>
                    <ArrowUpRight className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // 3. Authenticated Isolated Partner Dashboard
  return (
    <div dir={dir} className="min-h-screen bg-[#F8FAFC] pb-14 text-[#0F172A]">
      {/* Sticky Executive Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[#E2E8F0] bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <img
              src={APP_CONFIG.logoUrl}
              alt={APP_CONFIG.brandName}
              className="h-9 w-9 shrink-0 rounded-lg object-cover"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate font-display text-base font-bold text-[#0F172A] sm:text-lg">
                  {partner?.name || activePartnerId}
                </h1>
                {partner && (
                  <span
                    className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] font-bold ${
                      partner.partnerType === 'fba_merchant'
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-emerald-100 text-[#15803D]'
                    }`}
                  >
                    {partner.partnerType === 'fba_merchant' ? L.fbaBadge : L.investorBadge}
                  </span>
                )}
                {isOwnerPreview && (
                  <span className="rounded-md bg-slate-900 px-2 py-0.5 text-[10px] font-bold text-white">
                    Owner Preview
                  </span>
                )}
              </div>
              <p className="truncate text-xs text-[#64748B]">{L.portalTitle}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Live Currency Toggle */}
            <div
              className="inline-flex rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] p-0.5"
              role="group"
              aria-label="Currency"
            >
              {(['IQD', 'USD'] as const).map((cur) => (
                <button
                  key={cur}
                  type="button"
                  data-testid={`partner-currency-${cur}`}
                  onClick={() => handleSwitchCurrency(cur)}
                  className={`min-h-[38px] rounded-lg px-3 text-xs font-extrabold transition-colors ${
                    currency === cur
                      ? 'bg-[#15803D] text-white'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  {cur}
                </button>
              ))}
            </div>

            {/* Trilingual Switcher */}
            <div
              className="inline-flex rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] p-0.5"
              role="group"
              aria-label="Language"
            >
              {LANG_BUTTONS.map((btn) => (
                <button
                  key={btn.code}
                  type="button"
                  onClick={() => handleSwitchLanguage(btn.code)}
                  className={`min-h-[38px] rounded-lg px-2.5 text-xs font-bold transition-colors ${
                    language === btn.code
                      ? 'bg-[#0F172A] text-white'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  {btn.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => void loadPartnerWorkspace(activePartnerId, false)}
              disabled={dataLoading}
              aria-label={L.refresh}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#CBD5E1] bg-white text-[#334155] hover:bg-[#F1F5F9]"
            >
              <RefreshCw className={`h-4 w-4 ${dataLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 text-xs font-bold text-rose-700 hover:bg-rose-100"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">{L.signOut}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 pt-6 sm:px-6">
        {toast && (
          <div
            role="status"
            className="flex items-center justify-between gap-2 rounded-xl border border-[#BCE0CA] bg-[#F0FDF4] px-4 py-3 text-xs font-bold text-[#15803D]"
          >
            <span className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{toast}</span>
            </span>
            <button type="button" onClick={() => setToast(null)} className="rounded-lg p-1">
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {dataError && (
          <div
            role="alert"
            className="flex items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-800"
          >
            <span className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{dataError}</span>
            </span>
            <button type="button" onClick={() => setDataError(null)} className="rounded-lg p-1">
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Loading Skeleton */}
        {dataLoading && !summary ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="h-32 animate-pulse rounded-2xl border border-[#E2E8F0] bg-white" />
              ))}
            </div>
            <div className="h-64 animate-pulse rounded-2xl border border-[#E2E8F0] bg-white" />
          </div>
        ) : summary ? (
          <>
            {/* 4 Executive KPI Cards */}
            <section
              aria-label="Key Performance Indicators"
              className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
            >
              {/* KPI 1: Units Left on Shelf */}
              <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#64748B]">{L.kpiUnitsLeft}</span>
                  <Boxes className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
                </div>
                <p className="mt-2 font-display text-3xl font-extrabold text-[#0F172A] tabular-nums">
                  {summary.totalUnitsLeft.toLocaleString('en-US')}
                </p>
                <div className="mt-3 space-y-1">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-[#475569] tabular-nums">
                    <span>{L.kpiSellThrough}</span>
                    <span>{summary.overallSellThroughPct}%</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E2E8F0]">
                    <div
                      className="h-full rounded-full bg-[#15803D]"
                      style={{ width: `${summary.overallSellThroughPct}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* KPI 2: Sold Today */}
              <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#64748B]">{L.kpiSoldToday}</span>
                  <span
                    className={`rounded-md px-2 py-0.5 text-[10px] font-extrabold ${
                      summary.hasSoldToday
                        ? 'bg-[#DCFCE7] text-[#15803D]'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {summary.hasSoldToday ? L.soldTodayBadge : L.noSalesTodayBadge}
                  </span>
                </div>
                <p className="mt-2 font-display text-3xl font-extrabold text-[#0F172A] tabular-nums">
                  {summary.unitsSoldToday.toLocaleString('en-US')}
                </p>
                <p className="mt-1 text-sm font-bold text-[#15803D] tabular-nums">
                  {formatMoney(summary.revenueTodayIqd)}
                </p>
              </div>

              {/* KPI 3: Pending Payout (clickable -> scrolls to ledger) */}
              <button
                type="button"
                onClick={() => ledgerRef.current?.scrollIntoView({ behavior: 'smooth' })}
                className="rounded-2xl border border-[#E2E8F0] bg-white p-5 text-start transition-colors hover:border-[#15803D]"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#64748B]">{L.kpiPendingPayout}</span>
                  <Wallet className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
                </div>
                <p className="mt-2 font-display text-2xl font-extrabold text-[#15803D] tabular-nums sm:text-3xl">
                  {formatMoney(summary.pendingPayoutIqd)}
                </p>
                <p className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-[#475569]">
                  <span>{L.viewLedger}</span>
                  <ArrowUpRight className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
                </p>
              </button>

              {/* KPI 4: Stock Health */}
              <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#64748B]">{L.kpiStockHealth}</span>
                  <TrendingUp className="h-4 w-4 text-[#F59E0B]" aria-hidden="true" />
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <div className="rounded-xl bg-[#F8FAFC] p-2.5">
                    <p className="text-xl font-extrabold text-rose-600 tabular-nums">
                      {summary.restockSoonCount}
                    </p>
                    <p className="text-[11px] font-semibold text-[#475569]">{L.restockSoon}</p>
                  </div>
                  <div className="rounded-xl bg-[#F8FAFC] p-2.5">
                    <p className="text-xl font-extrabold text-[#D97706] tabular-nums">
                      {summary.slowMoverCount}
                    </p>
                    <p className="text-[11px] font-semibold text-[#475569]">{L.slowMovers}</p>
                  </div>
                </div>
              </div>
            </section>

            {/* Inventory Section: Mobile Cards + Desktop Responsive Table */}
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-lg font-bold text-[#0F172A]">
                  {L.inventoryTitle}{' '}
                  <span className="text-sm font-semibold text-[#64748B] tabular-nums">
                    ({summary.skuMetrics.length})
                  </span>
                </h2>
              </div>

              {summary.skuMetrics.length === 0 ? (
                <div className="rounded-2xl border border-[#E2E8F0] bg-white p-10 text-center">
                  <Package className="mx-auto h-10 w-10 text-[#94A3B8]" aria-hidden="true" />
                  <p className="mt-3 text-sm font-semibold text-[#475569]">{L.inventoryEmpty}</p>
                </div>
              ) : (
                <>
                  {/* Mobile & Tablet Card Stack */}
                  <div className="grid grid-cols-1 gap-4 lg:hidden">
                    {summary.skuMetrics.map((m) => (
                      <article
                        key={m.product.id}
                        className="rounded-2xl border border-[#E2E8F0] bg-white p-4 space-y-3.5"
                      >
                        <div className="flex items-start gap-3">
                          <ProductMediaImage
                            product={m.product}
                            categories={[]}
                            alt={getProductTitleForLang(m.product, language)}
                            className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-[#E2E8F0] bg-[#F8FAFC]"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center justify-between gap-1.5">
                              <h3 className="truncate text-sm font-bold text-[#0F172A]">
                                {getProductTitleForLang(m.product, language)}
                              </h3>
                              {renderVelocityBadge(m)}
                            </div>
                            <p className="mt-0.5 text-xs text-[#64748B] tabular-nums">
                              {m.product.shelfSlot ? `${L.shelfSlot}: ${m.product.shelfSlot} · ` : ''}
                              {m.daysOnShelf} {L.daysOnShelf}
                            </p>
                            <div className="mt-2">{renderShelfBar(m)}</div>
                          </div>
                        </div>

                        {m.rentWarning45Days && (
                          <div className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
                            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#F59E0B]" aria-hidden="true" />
                            <div>
                              <p className="font-bold">{L.rentWarningTitle}</p>
                              <p className="mt-0.5 text-[11px]">{L.rentWarningDesc}</p>
                            </div>
                          </div>
                        )}

                        <div className="grid grid-cols-2 gap-2 rounded-xl bg-[#F8FAFC] p-3 text-xs tabular-nums">
                          <div>
                            <span className="text-[#64748B]">{L.avg7d}: </span>
                            <strong className="text-[#0F172A]">
                              {m.avgDailySales7d}
                              {L.unitsPerDay}
                            </strong>
                          </div>
                          <div>
                            <span className="text-[#64748B]">{L.estSoldOut}: </span>
                            <strong className="text-[#0F172A]">
                              {m.estDaysUntilSoldOut !== null
                                ? `${m.estDaysUntilSoldOut} ${L.days}`
                                : L.noRecentSales}
                            </strong>
                          </div>
                          <div>
                            <span className="text-[#64748B]">{L.cost}: </span>
                            <strong className="text-[#0F172A]">{formatMoney(m.wholesaleCostIqd)}</strong>
                          </div>
                          <div>
                            <span className="text-[#64748B]">{L.retail}: </span>
                            <strong className="text-[#0F172A]">{formatMoney(m.sellingPriceIqd)}</strong>
                          </div>
                          <div>
                            <span className="text-[#64748B]">{L.yourShare}: </span>
                            <strong className="text-[#15803D]">{formatMoney(m.partnerUnitShareIqd)}</strong>
                          </div>
                          <div>
                            <span className="text-[#64748B]">{L.totalEarned}: </span>
                            <strong className="text-[#15803D]">
                              {formatMoney(m.totalPartnerNetEarnedIqd)}
                            </strong>
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setRequestModal({
                                product: m.product,
                                type: 'restock',
                                qty: Math.max(10, m.qtyInitial - m.qtyOnShelf || 20),
                                discountPct: 15,
                                note: '',
                              })
                            }
                            className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#15803D] px-3 text-xs font-bold text-white hover:bg-[#166534]"
                          >
                            <Package className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{L.requestRestock}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setRequestModal({
                                product: m.product,
                                type: 'flash_discount',
                                qty: 0,
                                discountPct: 15,
                                note: '',
                              })
                            }
                            className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 text-xs font-bold text-amber-900 hover:bg-amber-100"
                          >
                            <Percent className="h-3.5 w-3.5 text-[#F59E0B]" aria-hidden="true" />
                            <span>{L.approveFlashDiscount}</span>
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>

                  {/* Desktop Executive Table */}
                  <div className="hidden overflow-x-auto rounded-2xl border border-[#E2E8F0] bg-white lg:block">
                    <table className="w-full min-w-[980px] border-collapse text-start text-sm">
                      <thead>
                        <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#475569]">
                          <th className="px-4 py-3 text-start">SKU / Slot</th>
                          <th className="w-44 px-4 py-3 text-start">Shelf Qty</th>
                          <th className="px-4 py-3 text-start">Velocity & Forecast</th>
                          <th className="px-4 py-3 text-start">Unit Economics</th>
                          <th className="px-4 py-3 text-end">{L.totalEarned}</th>
                          <th className="px-4 py-3 text-end">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0]">
                        {summary.skuMetrics.map((m) => (
                          <tr key={m.product.id} className="hover:bg-[#F8FAFC]">
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-3">
                                <ProductMediaImage
                                  product={m.product}
                                  categories={[]}
                                  alt={getProductTitleForLang(m.product, language)}
                                  className="relative h-12 w-12 shrink-0 overflow-hidden rounded-xl border border-[#E2E8F0] bg-[#F8FAFC]"
                                />
                                <div className="min-w-0">
                                  <p className="truncate font-bold text-[#0F172A]">
                                    {getProductTitleForLang(m.product, language)}
                                  </p>
                                  <p className="text-xs text-[#64748B] tabular-nums">
                                    {m.product.shelfSlot ? (
                                      <span className="font-mono font-semibold text-[#334155]">
                                        {m.product.shelfSlot}
                                      </span>
                                    ) : (
                                      '—'
                                    )}{' '}
                                    · {m.daysOnShelf} {L.daysOnShelf}
                                  </p>
                                  {m.rentWarning45Days && (
                                    <span className="mt-1 inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                                      <AlertTriangle className="h-3 w-3 text-[#F59E0B]" aria-hidden="true" />
                                      {L.rentWarningTitle}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-3">{renderShelfBar(m)}</td>
                            <td className="px-4 py-3 text-xs tabular-nums">
                              <div className="mb-1">{renderVelocityBadge(m)}</div>
                              <p className="text-[#334155]">
                                {L.avg7d}: <strong>{m.avgDailySales7d}{L.unitsPerDay}</strong>
                              </p>
                              <p className="text-[#64748B]">
                                {L.estSoldOut}:{' '}
                                <strong>
                                  {m.estDaysUntilSoldOut !== null
                                    ? `${m.estDaysUntilSoldOut} ${L.days}`
                                    : L.noRecentSales}
                                </strong>
                              </p>
                            </td>
                            <td className="px-4 py-3 text-xs tabular-nums">
                              <p className="text-[#475569]">
                                {L.cost}: <strong className="text-[#0F172A]">{formatMoney(m.wholesaleCostIqd)}</strong> ·{' '}
                                {L.retail}: <strong className="text-[#0F172A]">{formatMoney(m.sellingPriceIqd)}</strong>
                              </p>
                              <p className="mt-0.5 text-[#15803D] font-bold">
                                {L.yourShare}: {formatMoney(m.partnerUnitShareIqd)}{' '}
                                <span className="font-normal text-[#64748B]">
                                  (
                                  {m.ownerType === 'investor_lot'
                                    ? `${m.profitSharePct}% share`
                                    : `${m.commissionPct}% fee`}
                                  )
                                </span>
                              </p>
                            </td>
                            <td className="px-4 py-3 text-end font-extrabold text-[#15803D] tabular-nums">
                              {formatMoney(m.totalPartnerNetEarnedIqd)}
                              <span className="block text-[11px] font-normal text-[#64748B]">
                                {m.totalUnitsSold} sold
                              </span>
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex flex-col items-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setRequestModal({
                                      product: m.product,
                                      type: 'restock',
                                      qty: Math.max(10, m.qtyInitial - m.qtyOnShelf || 20),
                                      discountPct: 15,
                                      note: '',
                                    })
                                  }
                                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-[#15803D] px-3 text-xs font-bold text-white hover:bg-[#166534]"
                                >
                                  <Package className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>{L.requestRestock}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setRequestModal({
                                      product: m.product,
                                      type: 'flash_discount',
                                      qty: 0,
                                      discountPct: 15,
                                      note: '',
                                    })
                                  }
                                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-3 text-xs font-bold text-amber-900 hover:bg-amber-100"
                                >
                                  <Percent className="h-3.5 w-3.5 text-[#F59E0B]" aria-hidden="true" />
                                  <span>{L.approveFlashDiscount}</span>
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </section>

            {/* Monthly Payout & Settlement History */}
            <section
              ref={ledgerRef}
              className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] bg-[#F8FAFC] px-5 py-4">
                <div>
                  <h2 className="font-display text-base font-bold text-[#0F172A]">
                    {L.payoutsTitle}
                  </h2>
                  <p className="text-xs text-[#64748B]">{L.payoutFormula}</p>
                </div>
                {partner && summary.monthlyLedger.length > 0 && (
                  <button
                    type="button"
                    data-testid="partner-export-csv-btn"
                    onClick={() =>
                      downloadCsv(
                        `suppermart-payouts-${partner.id}.csv`,
                        generatePartnerSettlementCsv(partner, summary.monthlyLedger)
                      )
                    }
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3.5 text-xs font-bold text-[#0F172A] hover:bg-[#F1F5F9]"
                  >
                    <Download className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
                    <span>{L.exportCsv}</span>
                  </button>
                )}
              </div>

              {summary.monthlyLedger.length === 0 ? (
                <div className="p-8 text-center text-sm font-semibold text-[#64748B]">
                  {L.emptyPayouts}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[680px] border-collapse text-start text-xs">
                    <thead>
                      <tr className="border-b border-[#E2E8F0] text-[#64748B]">
                        <th className="px-5 py-3 text-start">{L.month}</th>
                        <th className="px-4 py-3 text-end">{L.unitsSold}</th>
                        <th className="px-4 py-3 text-end">{L.grossSales}</th>
                        <th className="px-4 py-3 text-end">{L.commissionShare}</th>
                        <th className="px-4 py-3 text-end">{L.shelfRent}</th>
                        <th className="px-4 py-3 text-end">{L.netPayout}</th>
                        <th className="px-5 py-3 text-start">{L.status}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {summary.monthlyLedger.map((row) => (
                        <tr key={row.periodMonth} className="hover:bg-[#F8FAFC]">
                          <td className="px-5 py-3.5 font-mono font-bold text-[#0F172A]">
                            {row.periodMonth}
                          </td>
                          <td className="px-4 py-3.5 text-end font-semibold tabular-nums">
                            {row.unitsSold}
                          </td>
                          <td className="px-4 py-3.5 text-end tabular-nums">
                            {formatMoney(row.grossSalesIqd)}
                          </td>
                          <td className="px-4 py-3.5 text-end text-rose-700 tabular-nums">
                            −{formatMoney(row.commissionOrShareIqd)}
                          </td>
                          <td className="px-4 py-3.5 text-end text-amber-800 tabular-nums">
                            −{formatMoney(row.shelfRentIqd)}
                          </td>
                          <td className="px-4 py-3.5 text-end text-sm font-extrabold text-[#15803D] tabular-nums">
                            {formatMoney(row.netPayoutIqd)}
                          </td>
                          <td className="px-5 py-3.5">
                            {row.status === 'paid' ? (
                              <span className="inline-flex items-center gap-1 rounded-md bg-[#DCFCE7] px-2 py-0.5 font-bold text-[#15803D]">
                                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                                {L.paid}
                              </span>
                            ) : (
                              <span className="rounded-md bg-amber-100 px-2 py-0.5 font-bold text-amber-800">
                                {L.pending}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* Partner's Submitted Requests History */}
            {requests.length > 0 && (
              <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
                <h2 className="font-display text-base font-bold text-[#0F172A]">
                  {L.requestsTitle}
                </h2>
                <div className="mt-3 divide-y divide-[#E2E8F0]">
                  {requests.slice(0, 10).map((req) => (
                    <div
                      key={req.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
                    >
                      <div>
                        <span className="font-bold text-[#0F172A]">
                          {req.requestType === 'flash_discount'
                            ? `Flash Discount (−${req.suggestedDiscountPct ?? 15}%)`
                            : `Restock (+${req.requestedQty ?? 0})`}
                        </span>
                        <span className="mx-1.5 text-[#94A3B8]">·</span>
                        <span className="text-[#334155]">
                          {language === 'ku'
                            ? req.productNameKu || req.productNameEn
                            : language === 'ar'
                              ? req.productNameAr || req.productNameEn
                              : req.productNameEn}
                        </span>
                        {req.adminNote && (
                          <p className="mt-0.5 text-[11px] text-[#64748B]">{req.adminNote}</p>
                        )}
                      </div>
                      <span
                        className={`rounded-md px-2 py-0.5 text-[11px] font-bold uppercase ${
                          req.status === 'approved'
                            ? 'bg-[#DCFCE7] text-[#15803D]'
                            : req.status === 'rejected'
                              ? 'bg-rose-100 text-rose-700'
                              : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {req.status}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </>
        ) : null}
      </main>

      {/* Restock / Flash Discount Request Modal */}
      {requestModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-white p-5">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h3 className="font-display text-base font-bold text-[#0F172A]">
                {requestModal.type === 'restock'
                  ? L.restockModalTitle
                  : L.discountModalTitle}
              </h3>
              <button
                type="button"
                onClick={() => setRequestModal(null)}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-[#475569] hover:bg-[#F1F5F9]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <p className="mt-3 text-xs font-bold text-[#15803D]">
              {getProductTitleForLang(requestModal.product, language)}
              {requestModal.product.shelfSlot ? ` (${requestModal.product.shelfSlot})` : ''}
            </p>

            <div className="mt-4 space-y-3.5">
              {requestModal.type === 'restock' ? (
                <div>
                  <label className="block text-xs font-semibold text-[#334155]">
                    {L.restockQtyLabel}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={5000}
                    value={requestModal.qty}
                    onChange={(e) =>
                      setRequestModal((prev) =>
                        prev ? { ...prev, qty: Math.max(1, Number(e.target.value) || 1) } : null
                      )
                    }
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-[#CBD5E1] px-3 text-sm font-bold tabular-nums"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-semibold text-[#334155]">
                    {L.discountPctLabel}:{' '}
                    <strong className="text-[#15803D] tabular-nums">
                      {requestModal.discountPct}%
                    </strong>
                  </label>
                  <div className="mt-2 flex gap-2">
                    {[10, 15, 20, 25].map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        onClick={() =>
                          setRequestModal((prev) =>
                            prev ? { ...prev, discountPct: pct } : null
                          )
                        }
                        className={`min-h-[42px] flex-1 rounded-xl border text-xs font-extrabold tabular-nums ${
                          requestModal.discountPct === pct
                            ? 'border-[#15803D] bg-[#15803D] text-white'
                            : 'border-[#CBD5E1] bg-white text-[#334155]'
                        }`}
                      >
                        −{pct}%
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#334155]">
                  {L.noteLabel}
                </label>
                <textarea
                  rows={2}
                  value={requestModal.note}
                  onChange={(e) =>
                    setRequestModal((prev) =>
                      prev ? { ...prev, note: e.target.value.slice(0, 300) } : null
                    )
                  }
                  placeholder={L.notePlaceholder}
                  className="mt-1 w-full rounded-xl border border-[#CBD5E1] p-3 text-xs"
                />
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRequestModal(null)}
                className="min-h-[42px] rounded-xl border border-[#CBD5E1] px-4 text-xs font-semibold text-[#334155]"
              >
                {L.cancel}
              </button>
              <button
                type="button"
                disabled={submittingRequest}
                onClick={() => void handleSubmitRequest()}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#15803D] px-5 text-xs font-bold text-white hover:bg-[#166534] disabled:opacity-50"
              >
                {submittingRequest && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                )}
                <span>{submittingRequest ? L.submitting : L.submitRequest}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
