import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInAnonymously,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import {
  Bike,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Crown,
  ExternalLink,
  FileSpreadsheet,
  KeyRound,
  Loader2,
  LogOut,
  MapPin,
  MessageCircle,
  Navigation,
  Package,
  Phone,
  Radio,
  Route,
  ShieldCheck,
  Sun,
  Timer,
  Wallet,
} from 'lucide-react';
import { BrandWordmarkLogo } from '../components/BrandWordmarkLogo';
import { LiveOrderTracker } from '../components/LiveOrderTracker';
import {
  TactileDownloadButton,
  TactileMuteSwitch,
} from '../components/ui/TactileControls';
import { APP_CONFIG } from '../config/appConfig';
import { useLanguage } from '../hooks/useLanguage';
import { formatIqd } from '../i18n/format';
import { auth, db } from '../lib/firebase';
import type {
  ClubSettingsConfig,
  DriverLocation,
  DriverRateConfig,
  FlexSettingsConfig,
  Language,
  MembershipCardTierId,
  OrderRecord,
  OrderStatus,
} from '../types/grocery';
import { recordDeliveredPromoOrder } from '../services/promoService';
import {
  DRIVER_GPS_THROTTLE_MS,
  buildDriverCopyLocationText,
  buildGoogleMapsNavigationUrl,
  buildWazeNavigationUrl,
  calculateEtaMinutes,
  computeLiveDistanceAndEta,
  haversineDistanceKm,
  resolveOrderCustomerLocation,
  sanitizeDriverLocation,
  shouldThrottleGpsWrite,
} from '../utils/deliveryTrackingLogic';
import {
  DEFAULT_DRIVER_RATE_CONFIG,
  DEFAULT_STORE_PICKUP_COORDS,
  calculateDriverFeeIqd,
  computeDriverScorecard,
  computeLiveElapsedState,
  computeTripTelemetry,
  filterCompletedTripsByRange,
  formatDisplayOrderCode,
  normalizeDriverIdentifier,
  normalizeDriverPin,
  normalizeDriverRateConfig,
  resolveCompletedOrderTelemetry,
  resolveOrderCode,
  resolveOrderDistanceKm,
  type DriverReportRange,
} from '../utils/driverMetrics';
import {
  buildDriverExcelTripRows,
  downloadDriverExcelReport,
} from '../utils/exportDriverExcel';
import { DEFAULT_CLUB_CONFIG } from '../utils/clubEngine';
import { DEFAULT_FLEX_CONFIG } from '../utils/flexBnpl';
import {
  fetchClubConfig,
  settleOrderClubRewardsOnDelivery,
} from '../services/clubFirestoreService';
import {
  clearPortalSession,
  establishPortalSession,
} from '../services/firestoreService';
import {
  fetchFlexConfig,
  recordDriverFlexDeliverySettlement,
} from '../services/flexFirestoreService';
import { settleReferralRewardOnOrderStatusChange } from '../services/viralFirestoreService';
import { trackFunnelEvent } from '../services/funnelService';

const DRIVER_SESSION_STORAGE_KEY = 'suppermart_driver_session_v2';
const DRIVER_FLEX_COPY: Record<
  Language,
  {
    flexOrderBadge: string;
    flexSettlementBadge: string;
    collectNowLabel: string;
    deferredToTabLabel: string;
    includesPreviousDebt: string;
    doNotDemandFullNote: string;
  }
> = {
  ku: {
    flexOrderBadge: 'داواکاری فلێکس 70/30',
    flexSettlementBadge: 'پاکتاوکردنی فلێکس',
    collectNowLabel: 'ئێستا وەری بگرە',
    deferredToTabLabel: 'دواخراو بۆ حیسابی فلێکس',
    includesPreviousDebt: '{amount} باڵانسی پێشووی فلێکسی لەگەڵدایە',
    doNotDemandFullNote: 'تەنها بڕی سەرەوە وەربگرە — بڕی دواخراو لەسەر حیسابی فلێکسی کڕیار تۆمار دەکرێت.',
  },
  ar: {
    flexOrderBadge: 'طلب فليكس 70/30',
    flexSettlementBadge: 'تسوية رصيد فليكس',
    collectNowLabel: 'استلم الآن نقداً',
    deferredToTabLabel: 'مؤجل على حساب فليكس',
    includesPreviousDebt: 'يشمل {amount} من رصيد فليكس السابق',
    doNotDemandFullNote: 'استلم المبلغ المستحق الآن فقط — المبلغ المؤجل مسجل على حساب فليكس للعميل.',
  },
  en: {
    flexOrderBadge: 'FLEX 70/30 ORDER',
    flexSettlementBadge: 'FLEX BALANCE SETTLEMENT',
    collectNowLabel: 'COLLECT NOW',
    deferredToTabLabel: 'DEFERRED TO TAB',
    includesPreviousDebt: 'Includes {amount} previous Flex balance',
    doNotDemandFullNote: 'Collect only the upfront amount above — the deferred 30% stays on the customer Flex tab.',
  },
};
const DEMO_ORDERS_STORAGE_KEY = 'suppermart_driver_demo_orders_v2';
const BOOTSTRAPPED_OWNER_EMAIL = 'arevan.dg@gmail.com';

interface DriverSession {
  driverId: string;
  name: string;
  phone: string;
  driverCode: string;
  mode: 'demo' | 'pin' | 'staff';
  loggedInAtMs: number;
}

interface WakeLockSentinelLike {
  released?: boolean;
  release: () => Promise<void>;
}

type DriverTab = 'active' | 'done' | 'excel';

const DRIVER_COPY = {
  ku: {
    appTitle: 'ئەپی شۆفێر',
    loginSubtitle: 'بە ژمارەی مۆبایل و کۆدی ٤ ژمارەیی (PIN) بچۆ ژوورەوە',
    phoneOrIdLabel: 'ژمارەی مۆبایل یان کۆدی شۆفێر',
    phoneOrIdPlaceholder: '0750 123 4567 یان DRV-01',
    pinLabel: 'کۆدی ٤ ژمارەیی (PIN)',
    signInBtn: 'چوونەژوورەوە',
    demoBtn: 'تاقیکردنەوەی خێرا (شۆفێری دێمۆ)',
    demoHint: 'بە یەک کرتە داواکاری چالاک، کاتژمێری گەشت و ڕاپۆرتی ئێکسل تاقی بکەرەوە',
    staffGoogleBtn: 'چوونەژوورەوەی ستاف / بەڕێوەبەر بە Google',
    invalidPin: 'ژمارەی شۆفێر یان کۆدی PIN هەڵەیە. تکایە دووبارە هەوڵبدەرەوە.',
    todayToggle: 'ئەمڕۆ',
    allTimeToggle: 'هەمووی',
    statOrdersDone: 'کردارە تەواوبووەکان',
    statDistance: 'کۆی مەودا (کم)',
    statFees: 'کرێی دەستکەوتوو',
    statFastOnTime: 'لە کاتی خۆیدا',
    tabActive: 'داواکاری چالاک',
    tabDone: 'تەواوبووەکان',
    tabExcel: 'ڕاپۆرتی ئێکسل',
    orderCodeLabel: 'کۆدی داواکاری (پیشانی فرۆشگا و کڕیار بدە)',
    metricDistance: 'مەودا (سەرەتا تا کۆتایی)',
    metricTarget: 'کاتی دیاریکراو',
    metricFee: 'کرێی ئەم گەشتە',
    metricCod: 'پارەی وەرگرتن (COD)',
    minsUnit: 'خولەک',
    kmUnit: 'کم',
    elapsedLabel: 'کاتی تێپەڕیو لە وەرگرتنەوە',
    fasterThanTarget: '{mins} خولەک کەمتر لە کاتی دیاریکراو',
    onTargetNow: 'لە کاتی دیاریکراودایت',
    delayBadge: 'دواکەوتن: +{mins} خولەک',
    step1Accept: '١. وەرگرتنی داواکاری',
    step2Pickup: '٢. وەرگرتن لە فرۆشگا ({code})',
    step3Deliver: '٣. گەیشتە دەستی کڕیار',
    openMap: 'کردنەوەی نەخشە',
    callBtn: 'تەلەفۆن',
    whatsappBtn: 'واتساپ',
    whatsappCallLabel: 'واتساپ / تەلەفۆن',
    gpsLive: 'شوێنپێی GPS چالاکە',
    wakeLockOn: 'شاشە کراوەیە',
    showMap: 'پیشاندانی نەخشەی زیندوو',
    hideMap: 'شاردنەوەی نەخشە',
    noActiveOrders: 'ئێستا هیچ داواکارییەکی چالاک نییە.',
    resetDemoOrders: 'گەڕاندنەوەی داواکارییە دێمۆکان',
    noDoneOrders: 'هێشتا هیچ گەشتێکت تەواو نەکردووە.',
    startToEndTime: 'وەرگرتن ← گەیاندن',
    excelTitle: 'ڕاپۆرتی شیتی ئێکسل (.xlsx)',
    excelSubtitle: 'پێش داگرتن خشتەی گەشتە تەواوبووەکانت ببینە',
    rangeToday: 'ئەمڕۆ',
    rangeWeek: 'ئەم هەفتەیە',
    rangeMonth: 'ئەم مانگە',
    rangeAll: 'هەموو تەواوبووەکان',
    downloadExcelBtn: 'داگرتنی شیتی ئێکسل (.xlsx)',
    toastAccepted: 'داواکاری {code} وەرگیرا! بڕۆ بۆ فرۆشگا بۆ هەڵگرتن.',
    toastPickedUp: 'وەرگرتن تۆمارکرا! کاتژمێر و GPS چالاک بوون.',
    toastDelivered: 'ئافەرین! {code} گەیەندرا — کرێ: {fee}',
    toastExcelDone: 'فایلی ئێکسل دابەزێنرا: {file}',
    demoBanner: 'دۆخی دێمۆ — هەموو هەنگاوەکان و ئێکسل بە تەواوی کار دەکەن',
    itemsCount: '{n} بەرهەم',
    packedReadyBadge: 'کۆکراوەتەوە و ئامادەیە',
    signOut: 'دەرچوون',
    copyLocationBtn: 'کۆپیکردنی شوێن',
    copiedForWaze: 'کۆپیکرا! لە Waze دایبنێ ✓',
    wazeBtn: 'کردنەوە لە Waze',
    googleMapsBtn: 'نەخشەی گووگڵ',
    gpsTelemetryActive: 'GPS چالاکە • {km} کم بۆ کڕیار',
    gpsTelemetryWaiting: 'GPS چالاکە • چاوەڕوانی شوێن',
    driverCoordsLabel: 'شوێنی ئێستات',
    customerDropoffLabel: 'ناونیشانی گەیاندنی کڕیار',
    navBarTitle: 'ڕێنیشاندەری خێرا (Waze / نەخشە)',
  },
  ar: {
    appTitle: 'تطبيق السائق',
    loginSubtitle: 'سجل الدخول برقم الهاتف ورمز PIN من 4 أرقام',
    phoneOrIdLabel: 'رقم الهاتف أو معرف السائق',
    phoneOrIdPlaceholder: '0750 123 4567 أو DRV-01',
    pinLabel: 'رمز PIN (4 أرقام)',
    signInBtn: 'تسجيل الدخول',
    demoBtn: 'دخول تجريبي سريع (سائق تجريبي)',
    demoHint: 'جرب خطوات التوصيل والعداد المباشر وتصدير الإكسل بنقرة واحدة',
    staffGoogleBtn: 'دخول الموظف / الإدارة عبر Google',
    invalidPin: 'رقم السائق أو رمز PIN غير صحيح.',
    todayToggle: 'اليوم',
    allTimeToggle: 'الكل',
    statOrdersDone: 'الطلبات المكتملة',
    statDistance: 'إجمالي المسافة (كم)',
    statFees: 'الأجور المكتسبة',
    statFastOnTime: 'سريع / في الوقت',
    tabActive: 'الطلب النشط',
    tabDone: 'المكتملة',
    tabExcel: 'تقرير إكسل',
    orderCodeLabel: 'رمز الطلب (أظهره للمتجر والعميل)',
    metricDistance: 'المسافة (من البداية للنهاية)',
    metricTarget: 'الوقت المستهدف',
    metricFee: 'أجر هذا الطلب',
    metricCod: 'المبلغ المطلوب (COD)',
    minsUnit: 'دقيقة',
    kmUnit: 'كم',
    elapsedLabel: 'الوقت المنقضي منذ الاستلام',
    fasterThanTarget: 'أسرع من الهدف بـ {mins} دقيقة',
    onTargetNow: 'ضمن الوقت المستهدف',
    delayBadge: 'تأخير: +{mins} دقيقة',
    step1Accept: '1. قبول الطلب',
    step2Pickup: '2. تأكيد الاستلام ({code})',
    step3Deliver: '3. تم التوصيل للعميل',
    openMap: 'فتح الخريطة',
    callBtn: 'اتصال',
    whatsappBtn: 'واتساب',
    whatsappCallLabel: 'واتساب / اتصال',
    gpsLive: 'تتبع GPS مباشر مفعل',
    wakeLockOn: 'الشاشة مضاءة',
    showMap: 'عرض الخريطة المباشرة',
    hideMap: 'إخفاء الخريطة',
    noActiveOrders: 'لا توجد طلبات نشطة حالياً.',
    resetDemoOrders: 'استعادة الطلبات التجريبية',
    noDoneOrders: 'لم تكمل أي رحلات بعد.',
    startToEndTime: 'الاستلام ← التوصيل',
    excelTitle: 'تقرير شيت إكسل (.xlsx)',
    excelSubtitle: 'راجع رحلاتك المكتملة قبل التحميل بنقرة واحدة',
    rangeToday: 'اليوم',
    rangeWeek: 'هذا الأسبوع',
    rangeMonth: 'هذا الشهر',
    rangeAll: 'كل المكتملة',
    downloadExcelBtn: 'تحميل شيت إكسل (.xlsx)',
    toastAccepted: 'تم قبول الطلب {code}! توجه للمتجر للاستلام.',
    toastPickedUp: 'تم تأكيد الاستلام! بدأ العداد وتتبع GPS.',
    toastDelivered: 'أحسنت! تم توصيل {code} — الأجر: {fee}',
    toastExcelDone: 'تم تحميل ملف الإكسل: {file}',
    demoBanner: 'الوضع التجريبي — جميع الخطوات وتصدير الإكسل تعمل مباشرة',
    itemsCount: '{n} منتج',
    packedReadyBadge: 'مجهز وجاهز للاستلام',
    signOut: 'خروج',
    copyLocationBtn: 'نسخ الموقع',
    copiedForWaze: 'تم النسخ! الصق في Waze ✓',
    wazeBtn: 'فتح في Waze',
    googleMapsBtn: 'خرائط جوجل',
    gpsTelemetryActive: 'GPS نشط • {km} كم للعميل',
    gpsTelemetryWaiting: 'GPS نشط • جاري تحديد الموقع',
    driverCoordsLabel: 'موقعك الحالي',
    customerDropoffLabel: 'عنوان توصيل العميل',
    navBarTitle: 'التنقل السريع (Waze / خرائط)',
  },
  en: {
    appTitle: 'Driver App',
    loginSubtitle: 'Sign in with your Driver Phone/ID and 4-digit PIN',
    phoneOrIdLabel: 'Driver Phone or ID',
    phoneOrIdPlaceholder: '0750 123 4567 or DRV-01',
    pinLabel: '4-Digit PIN',
    signInBtn: 'Sign In',
    demoBtn: '1-Tap Demo Driver Login',
    demoHint: 'Test the 3-step delivery flow, live timer, and Excel export instantly',
    staffGoogleBtn: 'Staff / Admin Google Sign-In',
    invalidPin: 'Invalid driver phone/ID or 4-digit PIN.',
    todayToggle: 'Today',
    allTimeToggle: 'All Time',
    statOrdersDone: 'Orders Done',
    statDistance: 'Total Distance',
    statFees: 'Earned Fees',
    statFastOnTime: 'Fast / On-Time',
    tabActive: 'Active Order',
    tabDone: 'Done Orders',
    tabExcel: 'Excel Report',
    orderCodeLabel: 'Order Code (Show at store & handover)',
    metricDistance: 'Distance (Start-to-End)',
    metricTarget: 'Target Time',
    metricFee: 'Fee Per Order',
    metricCod: 'Cash to Collect (COD)',
    minsUnit: 'mins',
    kmUnit: 'km',
    elapsedLabel: 'Live Trip Stopwatch',
    fasterThanTarget: '{mins} mins faster than target',
    onTargetNow: 'Right on target time',
    delayBadge: 'Delay: +{mins} mins',
    step1Accept: '1. Accept Order',
    step2Pickup: '2. Confirm Pickup (Code {code})',
    step3Deliver: '3. Mark Delivered',
    openMap: 'Open Map',
    callBtn: 'Call',
    whatsappBtn: 'WhatsApp',
    whatsappCallLabel: 'WhatsApp / Call',
    gpsLive: 'Live GPS Active',
    wakeLockOn: 'Screen Awake',
    showMap: 'Show Live Route Map',
    hideMap: 'Hide Map',
    noActiveOrders: 'No active deliveries right now.',
    resetDemoOrders: 'Load Sample Delivery Orders',
    noDoneOrders: 'No completed orders yet.',
    startToEndTime: 'Pickup → Delivered',
    excelTitle: 'Excel Report (.xlsx)',
    excelSubtitle: 'Preview your completed deliveries before downloading',
    rangeToday: 'Today',
    rangeWeek: 'This Week',
    rangeMonth: 'This Month',
    rangeAll: 'All Completed Orders',
    downloadExcelBtn: 'Download Excel Sheet (.xlsx)',
    toastAccepted: 'Order {code} accepted! Head to store for pickup.',
    toastPickedUp: 'Pickup confirmed! Stopwatch & live GPS started.',
    toastDelivered: 'Delivered {code} — Earned {fee}',
    toastExcelDone: 'Downloaded Excel report: {file}',
    demoBanner: 'Demo Driver Mode — 3-step deliveries & Excel export work live',
    itemsCount: '{n} items',
    packedReadyBadge: 'Packed & Ready',
    signOut: 'Sign Out',
    copyLocationBtn: 'Copy Location',
    copiedForWaze: 'Copied! Paste in Waze ✓',
    wazeBtn: 'Open in Waze',
    googleMapsBtn: 'Google Maps',
    gpsTelemetryActive: 'GPS Active • {km} km to customer',
    gpsTelemetryWaiting: 'GPS Active • Acquiring coordinates',
    driverCoordsLabel: 'Your GPS',
    customerDropoffLabel: 'Customer Drop-Off Address',
    navBarTitle: 'Quick Navigation (Waze / Maps)',
  },
} as const;

const DRIVER_SESSION_LEGACY_KEY = 'suppermart_driver_session';

function loadSavedDriverSession(): DriverSession | null {
  try {
    const raw =
      window.localStorage.getItem(DRIVER_SESSION_LEGACY_KEY) ||
      window.localStorage.getItem(DRIVER_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<DriverSession>;
    if (!parsed.driverId || !parsed.name || !parsed.mode) return null;
    return {
      driverId: String(parsed.driverId),
      name: String(parsed.name),
      phone: String(parsed.phone || ''),
      driverCode: String(parsed.driverCode || 'DRV-01'),
      mode: parsed.mode,
      loggedInAtMs: Number(parsed.loggedInAtMs || Date.now()),
    };
  } catch {
    return null;
  }
}

function saveDriverSession(session: DriverSession | null): void {
  try {
    if (!session) {
      window.localStorage.removeItem(DRIVER_SESSION_STORAGE_KEY);
      window.localStorage.removeItem(DRIVER_SESSION_LEGACY_KEY);
    } else {
      const serialized = JSON.stringify(session);
      window.localStorage.setItem(DRIVER_SESSION_STORAGE_KEY, serialized);
      window.localStorage.setItem(DRIVER_SESSION_LEGACY_KEY, serialized);
    }
  } catch {
    // ignore storage quota errors
  }
}

function createInitialDemoOrders(): OrderRecord[] {
  const now = Date.now();
  return [
    {
      id: 'demo-sm-1042',
      orderNumber: 'SM-1042',
      orderCode: 'SM-1042',
      userId: 'demo-cust-1',
      customerName: 'Dara Karim',
      phoneDisplay: '0750 441 8821',
      phoneNormalized: '9647504418821',
      zoneId: 'Empire World',
      addressText: 'Empire World, Building B',
      buildingNotes: 'Floor 4, Apt 12',
      gps: { lat: 36.2089, lng: 43.9896 },
      location: { lat: 36.2089, lng: 43.9896 },
      googleMapsUrl: 'https://maps.google.com/?q=36.2089,43.9896',
      items: [
        {
          productId: 'p-1',
          nameKu: 'تەماتەی تازە',
          nameAr: 'طماطم طازجة',
          nameEn: 'Fresh Erbil Tomatoes',
          size: '2 kg',
          quantity: 2,
          ourPrice: 1500,
          marketPrice: 2000,
          lineTotal: 3000,
        },
        {
          productId: 'p-2',
          nameKu: 'برنجی بەسمەتی',
          nameAr: 'أرز بسمتي',
          nameEn: 'Basmati Rice',
          size: '5 kg',
          quantity: 1,
          ourPrice: 12000,
          marketPrice: 14000,
          lineTotal: 12000,
        },
      ],
      subtotal: 15000,
      totalSavings: 3000,
      deliveryFee: 2000,
      grandTotal: 17000,
      codTotal: 17000,
      status: 'Bought',
      departmentId: 'grocery',
      customerLanguage: 'ku',
      createdAtMs: now - 10 * 60_000,
      updatedAtMs: now - 3 * 60_000,
    },
    {
      id: 'demo-sm-1043',
      orderNumber: 'SM-1043',
      orderCode: 'SM-1043',
      userId: 'demo-cust-2',
      customerName: 'Sara Hawler',
      phoneDisplay: '0750 882 3100',
      phoneNormalized: '9647508823100',
      zoneId: 'Ankawa',
      addressText: 'Ankawa, Near Mar Yousif Church',
      buildingNotes: 'House 18, White Gate',
      gps: { lat: 36.2281, lng: 43.9974 },
      location: { lat: 36.2281, lng: 43.9974 },
      googleMapsUrl: 'https://maps.google.com/?q=36.2281,43.9974',
      items: [
        {
          productId: 'p-3',
          nameKu: 'شیری تازەی المراعی',
          nameAr: 'حليب المراعي طازج',
          nameEn: 'Almarai Fresh Milk',
          size: '1 L',
          quantity: 10,
          ourPrice: 2000,
          marketPrice: 2500,
          lineTotal: 20000,
        },
      ],
      subtotal: 20000,
      totalSavings: 5000,
      deliveryFee: 2000,
      grandTotal: 22000,
      codTotal: 16000,
      paymentMethod: 'flex_70_30',
      flexEligibleSubtotalIqd: 20000,
      flexExcludedSubtotalIqd: 0,
      flexUpfront70Iqd: 14000,
      flexDeferred30Iqd: 6000,
      flexSettlePreviousAmountIqd: 0,
      flexCollectNowIqd: 16000,
      status: 'Confirmed',
      departmentId: 'grocery',
      customerLanguage: 'ku',
      createdAtMs: now - 18 * 60_000,
      updatedAtMs: now - 8 * 60_000,
    },
    {
      id: 'demo-sm-1039',
      orderNumber: 'SM-1039',
      orderCode: 'SM-1039',
      userId: 'demo-cust-3',
      customerName: 'Aram Azad',
      phoneDisplay: '0750 311 2200',
      phoneNormalized: '9647503112200',
      zoneId: 'Italian Village 1',
      addressText: 'Italian Village 1, Villa 204',
      buildingNotes: 'Near West Gate',
      gps: { lat: 36.2194, lng: 43.9721 },
      location: { lat: 36.2194, lng: 43.9721 },
      googleMapsUrl: 'https://maps.google.com/?q=36.2194,43.9721',
      items: [
        {
          productId: 'p-4',
          nameKu: 'پاکێجی خواردنی ماڵەوە',
          nameAr: 'سلة تموين منزلية',
          nameEn: 'Weekly Pantry Pack',
          size: '1 box',
          quantity: 1,
          ourPrice: 22000,
          marketPrice: 26000,
          lineTotal: 22000,
        },
      ],
      subtotal: 22000,
      totalSavings: 4000,
      deliveryFee: 2000,
      grandTotal: 24000,
      codTotal: 24000,
      status: 'Delivered',
      departmentId: 'grocery',
      customerLanguage: 'ku',
      assignedDriverId: 'demo-driver-1',
      driverName: 'Karwan Ali',
      driverPhone: '0750 123 4567',
      pickedUpAtMs: now - 95 * 60_000,
      deliveredAtMs: now - 72 * 60_000, // 23 mins (12 mins faster than 35m)
      actualDurationMinutes: 23,
      targetDurationMinutes: 35,
      timeVarianceMinutes: -12,
      earlyMinutes: 12,
      delayMinutes: 0,
      timingStatus: 'Early / On-Time',
      distanceKm: 4.6,
      feePerOrderIqd: 3250,
      createdAtMs: now - 110 * 60_000,
      updatedAtMs: now - 72 * 60_000,
    },
    {
      id: 'demo-sm-1037',
      orderNumber: 'SM-1037',
      orderCode: 'SM-1037',
      userId: 'demo-cust-4',
      customerName: 'Nadia Salih',
      phoneDisplay: '0750 712 9090',
      phoneNormalized: '9647507129090',
      zoneId: 'Dream City',
      addressText: 'Dream City, Street 14',
      buildingNotes: 'House 88',
      gps: { lat: 36.2038, lng: 43.9567 },
      location: { lat: 36.2038, lng: 43.9567 },
      googleMapsUrl: 'https://maps.google.com/?q=36.2038,43.9567',
      items: [
        {
          productId: 'p-5',
          nameKu: 'میوە و سەوزە',
          nameAr: 'فواكه وخضار',
          nameEn: 'Fresh Produce Box',
          size: '3 kg',
          quantity: 1,
          ourPrice: 11000,
          marketPrice: 13500,
          lineTotal: 11000,
        },
      ],
      subtotal: 11000,
      totalSavings: 2500,
      deliveryFee: 2000,
      grandTotal: 13000,
      codTotal: 13000,
      status: 'Delivered',
      departmentId: 'grocery',
      customerLanguage: 'ku',
      assignedDriverId: 'demo-driver-1',
      driverName: 'Karwan Ali',
      driverPhone: '0750 123 4567',
      pickedUpAtMs: now - 180 * 60_000,
      deliveredAtMs: now - 141 * 60_000, // 39 mins (+4 mins delayed)
      actualDurationMinutes: 39,
      targetDurationMinutes: 35,
      timeVarianceMinutes: 4,
      earlyMinutes: 0,
      delayMinutes: 4,
      timingStatus: 'Delayed',
      distanceKm: 5.0,
      feePerOrderIqd: 2750,
      createdAtMs: now - 195 * 60_000,
      updatedAtMs: now - 141 * 60_000,
    },
  ];
}

function loadDemoOrders(): OrderRecord[] {
  try {
    const raw = window.localStorage.getItem(DEMO_ORDERS_STORAGE_KEY);
    if (!raw) return createInitialDemoOrders();
    const parsed = JSON.parse(raw) as OrderRecord[];
    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    return createInitialDemoOrders();
  } catch {
    return createInitialDemoOrders();
  }
}

function saveDemoOrders(orders: OrderRecord[]): void {
  try {
    window.localStorage.setItem(DEMO_ORDERS_STORAGE_KEY, JSON.stringify(orders));
  } catch {
    // ignore storage errors
  }
}

function getCurrentDriverPosition(): Promise<DriverLocation | null> {
  if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve(
          sanitizeDriverLocation({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            heading:
              typeof pos.coords.heading === 'number' &&
              Number.isFinite(pos.coords.heading) &&
              pos.coords.heading >= 0
                ? pos.coords.heading
                : 0,
            updatedAt: Date.now(),
          })
        );
      },
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 5000, maximumAge: 15_000 }
    );
  });
}

function formatClockHm(epochMs: number | undefined): string {
  if (!epochMs || !Number.isFinite(epochMs)) return '--:--';
  const d = new Date(epochMs);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export default function DriverApp() {
  const { language, setLanguage, t } = useLanguage();
  const c = DRIVER_COPY[language] ?? DRIVER_COPY.ku;
  const dir = language === 'en' ? 'ltr' : 'rtl';

  const urlDemoMode = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('demo') === '1';
  }, []);

  const [session, setSession] = useState<DriverSession | null>(() => {
    if (urlDemoMode) {
      return {
        driverId: 'demo-driver-1',
        name: 'Karwan Ali',
        phone: '0750 123 4567',
        driverCode: 'DRV-01',
        mode: 'demo',
        loggedInAtMs: Date.now(),
      };
    }
    return loadSavedDriverSession();
  });

  const [fbUser, setFbUser] = useState<User | null>(null);
  const [chimeMuted, setChimeMuted] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('suppermart_driver_chime_muted') === '1';
    } catch {
      return false;
    }
  });
  const [isFirebaseAdmin, setIsFirebaseAdmin] = useState(false);
  const [hasDriverPortalSession, setHasDriverPortalSession] = useState(false);

  // Login form state
  const [phoneOrIdInput, setPhoneOrIdInput] = useState('');
  const [pinInput, setPinInput] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  // Driver rates (from Firestore `settings/driverRates`)
  const [driverRates, setDriverRates] = useState<DriverRateConfig>(
    DEFAULT_DRIVER_RATE_CONFIG
  );
  const [flexConfig, setFlexConfig] = useState<FlexSettingsConfig>(
    DEFAULT_FLEX_CONFIG
  );
  const [clubConfig, setClubConfig] = useState<ClubSettingsConfig>(
    DEFAULT_CLUB_CONFIG
  );

  // UI tabs & filters
  const [activeTab, setActiveTab] = useState<DriverTab>('active');
  const [scoreScope, setScoreScope] = useState<'today' | 'all'>('today');
  const [excelRange, setExcelRange] = useState<DriverReportRange>('all');
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [showLiveMap, setShowLiveMap] = useState(false);

  // Orders state (live Firestore for staff, or interactive persisted demo orders)
  const [orders, setOrders] = useState<OrderRecord[]>(() =>
    loadDemoOrders()
  );
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Live stopwatch tick (1 second)
  const [nowMs, setNowMs] = useState(() => Date.now());

  // GPS & Wake Lock telemetry
  const [gpsStreamingActive, setGpsStreamingActive] = useState(false);
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const [currentDriverCoords, setCurrentDriverCoords] =
    useState<DriverLocation | null>(null);
  const [copiedOrderId, setCopiedOrderId] = useState<string | null>(null);
  const [trackedRouteKmByOrder, setTrackedRouteKmByOrder] = useState<
    Record<string, number>
  >({});

  const lastGpsWriteMsRef = useRef<number>(0);
  const lastTrackedPosRef = useRef<DriverLocation | null>(null);
  const activeOrdersRef = useRef<OrderRecord[]>([]);
  const wakeLockSentinelRef = useRef<WakeLockSentinelLike | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  const isLiveFirestoreMode = Boolean(
    session &&
      session.mode !== 'demo' &&
      (isFirebaseAdmin || (session.mode === 'pin' && hasDriverPortalSession))
  );

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  const [newlyReadyOrder, setNewlyReadyOrder] = useState<OrderRecord | null>(null);
  const seenReadyOrderIdsRef = useRef<Set<string>>(new Set());
  const readyAlertsPrimedRef = useRef(false);

  const playReadyPickupAlert = useCallback(() => {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate([220, 100, 220]);
      } catch {
        // ignore vibration restriction
      }
    }
    if (typeof window === 'undefined') return;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(784, now);
      osc.frequency.setValueAtTime(1046.5, now + 0.14);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.2, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.38);
      window.setTimeout(() => {
        void ctx.close().catch(() => undefined);
      }, 500);
    } catch {
      // Web Audio may require user gesture
    }
  }, []);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleCopyCustomerLocation = useCallback(
    async (orderId: string, lat: number, lng: number) => {
      const payload = buildDriverCopyLocationText(lat, lng);
      let copied = false;
      try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          await navigator.clipboard.writeText(payload);
          copied = true;
        }
      } catch {
        copied = false;
      }

      if (!copied) {
        try {
          const textarea = document.createElement('textarea');
          textarea.value = payload;
          textarea.setAttribute('readonly', '');
          textarea.style.position = 'fixed';
          textarea.style.opacity = '0';
          textarea.style.pointerEvents = 'none';
          document.body.appendChild(textarea);
          textarea.focus();
          textarea.select();
          copied = document.execCommand('copy');
          document.body.removeChild(textarea);
        } catch {
          copied = false;
        }
      }

      if (copied) {
        setCopiedOrderId(orderId);
        if (copyTimerRef.current) {
          window.clearTimeout(copyTimerRef.current);
        }
        copyTimerRef.current = window.setTimeout(() => {
          setCopiedOrderId((prev) => (prev === orderId ? null : prev));
        }, 2500);
      }
    },
    []
  );

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 4500);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Monitor Firebase Auth for staff/owner & server-verified driver portalSessions
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFbUser(user);
      if (!user) {
        setIsFirebaseAdmin(false);
        setHasDriverPortalSession(false);
        return;
      }

      // Restore live server-verified driver or owner portal session across reloads
      try {
        const portalSnap = await getDoc(doc(db, 'portalSessions', user.uid));
        if (portalSnap.exists()) {
          const pd = portalSnap.data();
          const notExpired =
            typeof pd.expiresAtMs === 'number' && pd.expiresAtMs > Date.now();
          const validDriver = pd.role === 'driver' && notExpired;
          const validOwner = pd.role === 'owner' && notExpired;
          setHasDriverPortalSession(validDriver || validOwner);
          if (validOwner) {
            setIsFirebaseAdmin(true);
            return;
          }
        } else {
          setHasDriverPortalSession(false);
        }
      } catch {
        setHasDriverPortalSession(false);
      }

      if (user.isAnonymous) {
        setIsFirebaseAdmin(false);
        return;
      }
      try {
        if (
          user.email?.toLowerCase() === BOOTSTRAPPED_OWNER_EMAIL &&
          user.emailVerified
        ) {
          setIsFirebaseAdmin(true);
        } else {
          const adminSnap = await getDoc(doc(db, 'admins', user.uid));
          setIsFirebaseAdmin(adminSnap.exists());
        }
      } catch {
        setIsFirebaseAdmin(false);
      }
    });
    return () => unsub();
  }, []);

  // Load admin-configurable driver rates from Firestore `settings/driverRates`
  useEffect(() => {
    let active = true;
    void getDoc(doc(db, 'settings', 'driverRates'))
      .then((snap) => {
        if (!active || !snap.exists()) return;
        const d = snap.data();
        setDriverRates(
          normalizeDriverRateConfig({
            baseFeeIqd: Number(d.baseFeeIqd),
            perKmRateIqd: Number(d.perKmRateIqd),
            targetDurationMinutes: Number(d.targetDurationMinutes),
            fastArrivalBonusIqd: Number(d.fastArrivalBonusIqd),
            storeLat: typeof d.storeLat === 'number' ? d.storeLat : undefined,
            storeLng: typeof d.storeLng === 'number' ? d.storeLng : undefined,
          })
        );
      })
      .catch(() => undefined);
    void fetchFlexConfig()
      .then((cfg) => {
        if (active) setFlexConfig(cfg);
      })
      .catch(() => undefined);
    void fetchClubConfig()
      .then((cfg) => {
        if (active) setClubConfig(cfg);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  // Subscribe to Firestore orders when logged in as authorized staff/admin
  useEffect(() => {
    if (!session) return;
    if (!isLiveFirestoreMode) {
      setOrders(loadDemoOrders());
      setOrdersLoading(false);
      return;
    }

    setOrdersLoading(true);
    const q = query(
      collection(db, 'orders'),
      orderBy('createdAt', 'desc'),
      limit(150)
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        const tsToMs = (val: unknown): number => {
          if (val && typeof (val as { toMillis?: () => number }).toMillis === 'function') {
            return (val as { toMillis: () => number }).toMillis();
          }
          return typeof val === 'number' ? val : 0;
        };

        const mapped: OrderRecord[] = snap.docs
          .map((docSnap) => {
            const d = docSnap.data();
            return {
              id: docSnap.id,
              orderNumber: String(d.orderNumber || docSnap.id),
              orderCode: typeof d.orderCode === 'string' ? d.orderCode : undefined,
              userId: String(d.userId || ''),
              customerName: String(d.customerName || ''),
              phoneDisplay: String(d.phoneDisplay || ''),
              phoneNormalized: String(d.phoneNormalized || ''),
              zoneId: typeof d.zoneId === 'string' ? d.zoneId : undefined,
              addressText: String(d.addressText || ''),
              landmarkNote:
                typeof d.landmarkNote === 'string' && d.landmarkNote.trim()
                  ? d.landmarkNote
                  : undefined,
              buildingNotes: String(d.buildingNotes || ''),
              gps:
                d.gps && typeof d.gps.lat === 'number' && typeof d.gps.lng === 'number'
                  ? { lat: d.gps.lat, lng: d.gps.lng }
                  : null,
              location:
                d.location &&
                typeof d.location.lat === 'number' &&
                typeof d.location.lng === 'number'
                  ? { lat: d.location.lat, lng: d.location.lng }
                  : null,
              googleMapsUrl: String(d.googleMapsUrl || ''),
              items: Array.isArray(d.items) ? d.items : [],
              subtotal: Number(d.subtotal || 0),
              totalSavings: Number(d.totalSavings || 0),
              deliveryFee: Number(d.deliveryFee || 0),
              grandTotal: Number(d.grandTotal || 0),
              codTotal:
                typeof d.codTotal === 'number'
                  ? d.codTotal
                  : Math.max(0, Number(d.grandTotal || 0) - Number(d.walletUsed || 0)),
              paymentMethod:
                d.paymentMethod === 'flex_70_30'
                  ? ('flex_70_30' as const)
                  : ('cod' as const),
              flexEligibleSubtotalIqd:
                typeof d.flexEligibleSubtotalIqd === 'number'
                  ? d.flexEligibleSubtotalIqd
                  : undefined,
              flexExcludedSubtotalIqd:
                typeof d.flexExcludedSubtotalIqd === 'number'
                  ? d.flexExcludedSubtotalIqd
                  : undefined,
              flexUpfront70Iqd:
                typeof d.flexUpfront70Iqd === 'number' ? d.flexUpfront70Iqd : undefined,
              flexDeferred30Iqd:
                typeof d.flexDeferred30Iqd === 'number' ? d.flexDeferred30Iqd : undefined,
              flexSettlePreviousAmountIqd:
                typeof d.flexSettlePreviousAmountIqd === 'number'
                  ? d.flexSettlePreviousAmountIqd
                  : undefined,
              flexCollectNowIqd:
                typeof d.flexCollectNowIqd === 'number' ? d.flexCollectNowIqd : undefined,
              flexLedgerSynced: d.flexLedgerSynced === true ? true : undefined,
              flexUpfrontCollectedIqd:
                typeof d.flexUpfrontCollectedIqd === 'number'
                  ? d.flexUpfrontCollectedIqd
                  : undefined,
              membershipTierAtOrder:
                d.membershipTierAtOrder === 'platinum' ||
                d.membershipTierAtOrder === 'gold' ||
                d.membershipTierAtOrder === 'silver'
                  ? d.membershipTierAtOrder
                  : undefined,
              membershipFeeUpgradeTier:
                d.membershipFeeUpgradeTier === 'platinum' ||
                d.membershipFeeUpgradeTier === 'gold'
                  ? d.membershipFeeUpgradeTier
                  : null,
              membershipFeeIqd:
                typeof d.membershipFeeIqd === 'number' ? d.membershipFeeIqd : undefined,
              salaryWeekBonusEligible: d.salaryWeekBonusEligible === true ? true : undefined,
              warehouseMysteryGift: d.warehouseMysteryGift === true ? true : undefined,
              clubRewardsSettled: d.clubRewardsSettled === true ? true : undefined,
              promoCode: typeof d.promoCode === 'string' ? d.promoCode : undefined,
              promoCodeType:
                d.promoCodeType === 'referral' || d.promoCodeType === 'campaign'
                  ? d.promoCodeType
                  : undefined,
              promoDiscountIqd:
                typeof d.promoDiscountIqd === 'number' ? d.promoDiscountIqd : undefined,
              referrerUid: typeof d.referrerUid === 'string' ? d.referrerUid : undefined,
              referralRewardSettled: d.referralRewardSettled === true ? true : undefined,
              containsMembershipCard: d.containsMembershipCard === true ? true : undefined,
              membershipPlanId:
                typeof d.membershipPlanId === 'string' ? d.membershipPlanId : undefined,
              isVipOrder: d.isVipOrder === true ? true : undefined,
              membershipTierId:
                d.membershipTierId === 'silver' ||
                d.membershipTierId === 'gold' ||
                d.membershipTierId === 'platinum' ||
                d.membershipTierId === 'vip'
                  ? (d.membershipTierId as MembershipCardTierId)
                  : undefined,
              priorityDispatchLabel:
                typeof d.priorityDispatchLabel === 'string'
                  ? d.priorityDispatchLabel
                  : undefined,
              membershipCode:
                typeof d.membershipCode === 'string' ? d.membershipCode : undefined,
              vipDiscountAmount:
                typeof d.vipDiscountAmount === 'number' ? d.vipDiscountAmount : undefined,
              status: (d.status as OrderStatus) || 'New',
              customerLanguage:
                d.customerLanguage === 'ku' ||
                d.customerLanguage === 'ar' ||
                d.customerLanguage === 'en'
                  ? d.customerLanguage
                  : 'ku',
              driverName: typeof d.driverName === 'string' ? d.driverName : undefined,
              driverPhone: typeof d.driverPhone === 'string' ? d.driverPhone : undefined,
              assignedDriverId:
                typeof d.assignedDriverId === 'string' ? d.assignedDriverId : undefined,
              acceptedAtMs: tsToMs(d.acceptedAt) || undefined,
              pickedUpAtMs: tsToMs(d.pickedUpAt) || undefined,
              deliveredAtMs: tsToMs(d.deliveredAt) || undefined,
              actualDurationMinutes:
                typeof d.actualDurationMinutes === 'number'
                  ? d.actualDurationMinutes
                  : undefined,
              targetDurationMinutes:
                typeof d.targetDurationMinutes === 'number'
                  ? d.targetDurationMinutes
                  : undefined,
              timeVarianceMinutes:
                typeof d.timeVarianceMinutes === 'number'
                  ? d.timeVarianceMinutes
                  : undefined,
              earlyMinutes:
                typeof d.earlyMinutes === 'number' ? d.earlyMinutes : undefined,
              delayMinutes:
                typeof d.delayMinutes === 'number' ? d.delayMinutes : undefined,
              timingStatus:
                d.timingStatus === 'Delayed' || d.timingStatus === 'Early / On-Time'
                  ? d.timingStatus
                  : undefined,
              distanceKm:
                typeof d.distanceKm === 'number' ? d.distanceKm : undefined,
              feePerOrderIqd:
                typeof d.feePerOrderIqd === 'number' ? d.feePerOrderIqd : undefined,
              estimatedDeliveryMinutes:
                typeof d.estimatedDeliveryMinutes === 'number'
                  ? d.estimatedDeliveryMinutes
                  : undefined,
              estimatedArrivalAt:
                typeof d.estimatedArrivalAt === 'number'
                  ? d.estimatedArrivalAt
                  : undefined,
              liveDistanceKm:
                typeof d.liveDistanceKm === 'number' && Number.isFinite(d.liveDistanceKm)
                  ? Number(d.liveDistanceKm.toFixed(2))
                  : undefined,
              liveEtaMinutes:
                typeof d.liveEtaMinutes === 'number' && Number.isFinite(d.liveEtaMinutes)
                  ? Math.max(1, Math.round(d.liveEtaMinutes))
                  : undefined,
              driverLocation: sanitizeDriverLocation(d.driverLocation),
              createdAtMs: tsToMs(d.createdAt) || Date.now(),
              updatedAtMs: tsToMs(d.updatedAt) || Date.now(),
            };
          })
          .filter(
            (o) =>
              o.status === 'Ready for Pickup' ||
              o.status === 'Confirmed' ||
              o.status === 'Bought' ||
              o.status === 'Accepted' ||
              o.status === 'On the Way' ||
              o.status === 'Delivered'
          );

        setOrders(mapped);
        setOrdersLoading(false);
      },
      () => {
        setOrdersLoading(false);
      }
    );

    return () => unsub();
  }, [isLiveFirestoreMode, session]);

  // Persist demo orders cleanly whenever they change
  useEffect(() => {
    if (!session || isLiveFirestoreMode) return;
    saveDemoOrders(orders);
  }, [isLiveFirestoreMode, orders, session]);

  // Active orders prioritized: On the Way -> Accepted -> Ready for Pickup (Packed) -> Bought/Confirmed
  const activeOrders = useMemo(() => {
    const priority = (s: OrderStatus): number => {
      if (s === 'On the Way') return 0;
      if (s === 'Accepted') return 1;
      if (s === 'Ready for Pickup') return 2;
      if (s === 'Bought') return 3;
      return 4;
    };
    return orders
      .filter(
        (o) =>
          o.status === 'Ready for Pickup' ||
          o.status === 'Confirmed' ||
          o.status === 'Bought' ||
          o.status === 'Accepted' ||
          o.status === 'On the Way'
      )
      .sort((a, b) => priority(a.status) - priority(b.status) || a.createdAtMs - b.createdAtMs);
  }, [orders]);

  const onTheWayOrders = useMemo(
    () => activeOrders.filter((o) => o.status === 'On the Way'),
    [activeOrders]
  );

  const doneOrders = useMemo(
    () => filterCompletedTripsByRange(orders, 'all', nowMs),
    [orders, nowMs]
  );

  activeOrdersRef.current = onTheWayOrders;

  // Alert driver immediately with chime + vibration when Warehouse marks a new order Ready for Pickup
  useEffect(() => {
    if (!session || ordersLoading) return;
    const readyList = orders.filter((o) => o.status === 'Ready for Pickup');

    if (!readyAlertsPrimedRef.current) {
      readyList.forEach((o) => seenReadyOrderIdsRef.current.add(o.id));
      readyAlertsPrimedRef.current = true;
      return;
    }

    const freshReady = readyList.find((o) => !seenReadyOrderIdsRef.current.has(o.id));
    readyList.forEach((o) => seenReadyOrderIdsRef.current.add(o.id));

    if (freshReady) {
      if (!chimeMuted) {
        playReadyPickupAlert();
      }
      setNewlyReadyOrder(freshReady);
      const timer = window.setTimeout(() => {
        setNewlyReadyOrder((prev) => (prev?.id === freshReady.id ? null : prev));
      }, 12_000);
      return () => window.clearTimeout(timer);
    }
  }, [chimeMuted, orders, ordersLoading, playReadyPickupAlert, session]);

  // Keep selected active order synced
  const currentActiveOrder = useMemo(() => {
    if (activeOrders.length === 0) return null;
    if (selectedOrderId) {
      const match = activeOrders.find((o) => o.id === selectedOrderId);
      if (match) return match;
    }
    return activeOrders[0];
  }, [activeOrders, selectedOrderId]);

  // Live 1-second stopwatch ticker while any order is On the Way
  const hasOnTheWay = onTheWayOrders.length > 0;
  useEffect(() => {
    if (!hasOnTheWay) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [hasOnTheWay]);

  // 5-second throttled live motorcycle GPS + liveDistanceKm/liveEtaMinutes streaming while On the Way
  useEffect(() => {
    if (!session || !hasOnTheWay) {
      setGpsStreamingActive(false);
      setCurrentDriverCoords(null);
      lastTrackedPosRef.current = null;
      return;
    }

    if (!isLiveFirestoreMode) {
      setGpsStreamingActive(true);
      const demoTimer = window.setInterval(() => {
        setOrders((prev) =>
          prev.map((order) => {
            if (order.status !== 'On the Way') return order;
            const customerLoc = resolveOrderCustomerLocation(order);
            const cur = order.driverLocation ?? {
              lat: driverRates.storeLat ?? DEFAULT_STORE_PICKUP_COORDS.lat,
              lng: driverRates.storeLng ?? DEFAULT_STORE_PICKUP_COORDS.lng,
              heading: 330,
              updatedAt: Date.now(),
            };
            if (!customerLoc) return order;
            const nextLat = Number(
              (cur.lat + (customerLoc.lat - cur.lat) * 0.14).toFixed(6)
            );
            const nextLng = Number(
              (cur.lng + (customerLoc.lng - cur.lng) * 0.14).toFixed(6)
            );
            const nextEta = calculateEtaMinutes(
              nextLat,
              nextLng,
              customerLoc.lat,
              customerLoc.lng
            );
            const liveMetrics = computeLiveDistanceAndEta(
              nextLat,
              nextLng,
              customerLoc.lat,
              customerLoc.lng
            );
            const nextDriverLoc: DriverLocation = {
              lat: nextLat,
              lng: nextLng,
              heading: cur.heading,
              updatedAt: Date.now(),
            };
            setCurrentDriverCoords(nextDriverLoc);
            return {
              ...order,
              estimatedDeliveryMinutes: nextEta,
              estimatedArrivalAt: Date.now() + nextEta * 60_000,
              ...(liveMetrics
                ? {
                    liveDistanceKm: liveMetrics.liveDistanceKm,
                    liveEtaMinutes: liveMetrics.liveEtaMinutes,
                  }
                : {}),
              driverLocation: nextDriverLoc,
            };
          })
        );
      }, DRIVER_GPS_THROTTLE_MS);

      return () => {
        window.clearInterval(demoTimer);
        setGpsStreamingActive(false);
      };
    }

    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      return;
    }

    setGpsStreamingActive(true);
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const sanitized = sanitizeDriverLocation({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          heading:
            typeof pos.coords.heading === 'number' &&
            Number.isFinite(pos.coords.heading) &&
            pos.coords.heading >= 0
              ? pos.coords.heading
              : 0,
          updatedAt: Date.now(),
        });
        if (!sanitized) return;

        setCurrentDriverCoords(sanitized);

        // Accumulate actual GPS route distance between valid positions
        if (lastTrackedPosRef.current) {
          const stepKm = haversineDistanceKm(
            lastTrackedPosRef.current.lat,
            lastTrackedPosRef.current.lng,
            sanitized.lat,
            sanitized.lng
          );
          if (stepKm > 0.015 && stepKm < 2.0) {
            setTrackedRouteKmByOrder((prev) => {
              const next = { ...prev };
              for (const trip of activeOrdersRef.current) {
                next[trip.id] = Number(((next[trip.id] ?? 0) + stepKm).toFixed(2));
              }
              return next;
            });
          }
        }
        lastTrackedPosRef.current = sanitized;

        const now = Date.now();
        if (
          shouldThrottleGpsWrite(
            lastGpsWriteMsRef.current,
            now,
            DRIVER_GPS_THROTTLE_MS
          )
        ) {
          return;
        }
        lastGpsWriteMsRef.current = now;

        for (const trip of activeOrdersRef.current) {
          const customerLoc = resolveOrderCustomerLocation(trip);
          const refreshedEta = calculateEtaMinutes(
            sanitized.lat,
            sanitized.lng,
            customerLoc?.lat,
            customerLoc?.lng
          );
          const liveMetrics = computeLiveDistanceAndEta(
            sanitized.lat,
            sanitized.lng,
            customerLoc?.lat,
            customerLoc?.lng
          );
          void updateDoc(doc(db, 'orders', trip.id), {
            driverLocation: sanitized,
            ...(liveMetrics
              ? {
                  liveDistanceKm: liveMetrics.liveDistanceKm,
                  liveEtaMinutes: liveMetrics.liveEtaMinutes,
                }
              : {}),
            estimatedDeliveryMinutes: refreshedEta,
            estimatedArrivalAt: now + refreshedEta * 60_000,
            updatedAt: serverTimestamp(),
          }).catch(() => undefined);
        }
      },
      () => undefined,
      { enableHighAccuracy: true, maximumAge: 3000, timeout: 10_000 }
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
      setGpsStreamingActive(false);
    };
  }, [driverRates.storeLat, driverRates.storeLng, hasOnTheWay, isLiveFirestoreMode, session]);

  // Screen Wake Lock API while driver has an On the Way delivery
  useEffect(() => {
    if (!session || !hasOnTheWay) {
      if (wakeLockSentinelRef.current) {
        void wakeLockSentinelRef.current.release().catch(() => undefined);
        wakeLockSentinelRef.current = null;
      }
      setWakeLockActive(false);
      return;
    }

    let cancelled = false;
    const acquireWakeLock = async () => {
      try {
        const navWithWake = navigator as Navigator & {
          wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
        };
        if (!navWithWake.wakeLock?.request) return;
        const sentinel = await navWithWake.wakeLock.request('screen');
        if (cancelled) {
          await sentinel.release().catch(() => undefined);
          return;
        }
        wakeLockSentinelRef.current = sentinel;
        setWakeLockActive(true);
      } catch {
        setWakeLockActive(false);
      }
    };

    void acquireWakeLock();
    const onVis = () => {
      if (document.visibilityState === 'visible' && !cancelled) {
        void acquireWakeLock();
      }
    };
    document.addEventListener('visibilitychange', onVis);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVis);
      if (wakeLockSentinelRef.current) {
        void wakeLockSentinelRef.current.release().catch(() => undefined);
        wakeLockSentinelRef.current = null;
      }
      setWakeLockActive(false);
    };
  }, [hasOnTheWay, session]);

  // --- Driver Login Handlers ---
  const handleDemoDriverLogin = () => {
    const demoSession: DriverSession = {
      driverId: 'demo-driver-1',
      name: 'Karwan Ali',
      phone: '0750 123 4567',
      driverCode: 'DRV-01',
      mode: 'demo',
      loggedInAtMs: Date.now(),
    };
    saveDriverSession(demoSession);
    setSession(demoSession);
    setOrders(loadDemoOrders());
    setLoginError(null);
  };

  const handlePinLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanId = normalizeDriverIdentifier(phoneOrIdInput);
    const cleanPin = normalizeDriverPin(pinInput);
    if (!cleanId || cleanPin.length !== 4) {
      setLoginError(c.invalidPin);
      return;
    }

    setLoginBusy(true);
    setLoginError(null);
    try {
      // Ensure Firebase Auth session exists (anonymous or staff)
      if (!auth.currentUser) {
        await signInAnonymously(auth);
      }

      const snap = await getDoc(doc(db, 'drivers', cleanId));
      let driverId = cleanId;
      let driverName = 'Suppermart Driver';
      let driverPhone = phoneOrIdInput.trim() || '0750 123 4567';
      let driverCode = cleanId.toUpperCase();

      if (snap.exists()) {
        const d = snap.data();
        if (d.isActive === false || normalizeDriverPin(String(d.pin || '')) !== cleanPin) {
          setLoginError(c.invalidPin);
          return;
        }
        driverId = snap.id;
        driverName = String(d.name || 'Suppermart Driver');
        driverPhone = String(d.phone || phoneOrIdInput.trim());
        driverCode = String(d.driverCode || snap.id);
      } else {
        setLoginError(c.invalidPin);
        return;
      }

      // Establish server-verified driver portalSession in Firestore so live orders stream directly
      await establishPortalSession({
        role: 'driver',
        actorId: driverId,
        pin: cleanPin,
      });

      const nextSession: DriverSession = {
        driverId,
        name: driverName,
        phone: driverPhone,
        driverCode,
        mode: isFirebaseAdmin ? 'staff' : 'pin',
        loggedInAtMs: Date.now(),
      };
      setHasDriverPortalSession(true);
      saveDriverSession(nextSession);
      setSession(nextSession);
    } catch {
      setLoginError(c.invalidPin);
    } finally {
      setLoginBusy(false);
    }
  };

  const handleStaffGoogleLogin = async () => {
    setLoginBusy(true);
    setLoginError(null);
    try {
      const cred = await signInWithPopup(auth, new GoogleAuthProvider());
      const user = cred.user;
      const nextSession: DriverSession = {
        driverId: user.uid,
        name: user.displayName || user.email?.split('@')[0] || 'Suppermart Driver',
        phone: '0750 123 4567',
        driverCode: 'STAFF',
        mode: 'staff',
        loggedInAtMs: Date.now(),
      };
      saveDriverSession(nextSession);
      setSession(nextSession);
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Google sign-in failed');
    } finally {
      setLoginBusy(false);
    }
  };

  const handleSignOut = async () => {
    await clearPortalSession();
    setHasDriverPortalSession(false);
    saveDriverSession(null);
    setSession(null);
    if (fbUser && !fbUser.isAnonymous) {
      await signOut(auth).catch(() => undefined);
    }
  };

  // --- 3-Step Delivery Actions ---
  const handleAcceptOrder = useCallback(
    async (order: OrderRecord) => {
      if (busyOrderId || !session) return;
      setBusyOrderId(order.id);
      const code = resolveOrderCode(order);
      try {
        if (!isLiveFirestoreMode) {
          setOrders((prev) =>
            prev.map((item) =>
              item.id === order.id
                ? {
                    ...item,
                    status: 'Accepted',
                    orderCode: code,
                    assignedDriverId: session.driverId,
                    driverName: session.name,
                    driverPhone: session.phone,
                    acceptedAtMs: Date.now(),
                    updatedAtMs: Date.now(),
                  }
                : item
            )
          );
          setSelectedOrderId(order.id);
          showToast(c.toastAccepted.replace('{code}', `#${code}`));
          return;
        }

        await updateDoc(doc(db, 'orders', order.id), {
          status: 'Accepted',
          orderCode: code,
          assignedDriverId: session.driverId,
          driverName: session.name,
          driverPhone: session.phone,
          acceptedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setSelectedOrderId(order.id);
        showToast(c.toastAccepted.replace('{code}', `#${code}`));
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Could not accept order');
      } finally {
        setBusyOrderId(null);
      }
    },
    [busyOrderId, c.toastAccepted, isLiveFirestoreMode, session, showToast]
  );

  const handleConfirmPickup = useCallback(
    async (order: OrderRecord) => {
      if (busyOrderId || !session) return;
      setBusyOrderId(order.id);
      const code = resolveOrderCode(order);
      try {
        const currentPos = !isLiveFirestoreMode
          ? {
              lat: driverRates.storeLat ?? DEFAULT_STORE_PICKUP_COORDS.lat,
              lng: driverRates.storeLng ?? DEFAULT_STORE_PICKUP_COORDS.lng,
              heading: 325,
              updatedAt: Date.now(),
            }
          : await getCurrentDriverPosition();

        const customerLoc = resolveOrderCustomerLocation(order);
        const estimatedDeliveryMinutes = calculateEtaMinutes(
          currentPos?.lat,
          currentPos?.lng,
          customerLoc?.lat,
          customerLoc?.lng
        );
        const liveMetrics = computeLiveDistanceAndEta(
          currentPos?.lat,
          currentPos?.lng,
          customerLoc?.lat,
          customerLoc?.lng
        );
        const now = Date.now();
        const estimatedArrivalAt = now + estimatedDeliveryMinutes * 60_000;
        const distanceKm = resolveOrderDistanceKm(order, driverRates);

        if (currentPos) {
          setCurrentDriverCoords(currentPos);
        }

        if (!isLiveFirestoreMode) {
          setOrders((prev) =>
            prev.map((item) =>
              item.id === order.id
                ? {
                    ...item,
                    status: 'On the Way',
                    orderCode: code,
                    assignedDriverId: session.driverId,
                    driverName: session.name,
                    driverPhone: session.phone,
                    pickedUpAtMs: now,
                    targetDurationMinutes: driverRates.targetDurationMinutes,
                    distanceKm,
                    estimatedDeliveryMinutes,
                    estimatedArrivalAt,
                    ...(liveMetrics
                      ? {
                          liveDistanceKm: liveMetrics.liveDistanceKm,
                          liveEtaMinutes: liveMetrics.liveEtaMinutes,
                        }
                      : {}),
                    driverLocation: currentPos,
                    updatedAtMs: now,
                  }
                : item
            )
          );
          setSelectedOrderId(order.id);
          showToast(c.toastPickedUp);
          return;
        }

        await updateDoc(doc(db, 'orders', order.id), {
          status: 'On the Way',
          orderCode: code,
          assignedDriverId: session.driverId,
          driverName: session.name,
          driverPhone: session.phone,
          pickedUpAt: serverTimestamp(),
          targetDurationMinutes: driverRates.targetDurationMinutes,
          distanceKm,
          estimatedDeliveryMinutes,
          estimatedArrivalAt,
          ...(liveMetrics
            ? {
                liveDistanceKm: liveMetrics.liveDistanceKm,
                liveEtaMinutes: liveMetrics.liveEtaMinutes,
              }
            : {}),
          ...(currentPos ? { driverLocation: currentPos } : {}),
          updatedAt: serverTimestamp(),
        });

        lastGpsWriteMsRef.current = now;

        setSelectedOrderId(order.id);
        showToast(c.toastPickedUp);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Could not confirm pickup');
      } finally {
        setBusyOrderId(null);
      }
    },
    [busyOrderId, c.toastPickedUp, driverRates, isLiveFirestoreMode, language, session, showToast]
  );

  const handleMarkDelivered = useCallback(
    async (order: OrderRecord) => {
      if (busyOrderId || !session) return;
      setBusyOrderId(order.id);
      const code = resolveOrderCode(order);
      const deliveredAtMs = Date.now();
      const pickedUpAtMs = order.pickedUpAtMs ?? order.acceptedAtMs ?? order.createdAtMs;
      const trackedKm = trackedRouteKmByOrder[order.id];
      const distanceKm = resolveOrderDistanceKm(order, driverRates, trackedKm);
      const telemetry = computeTripTelemetry({
        pickedUpAtMs,
        deliveredAtMs,
        distanceKm,
        rates: driverRates,
        targetDurationMinutes: order.targetDurationMinutes ?? driverRates.targetDurationMinutes,
      });

      try {
        if (!isLiveFirestoreMode) {
          setOrders((prev) =>
            prev.map((item) =>
              item.id === order.id
                ? {
                    ...item,
                    status: 'Delivered',
                    orderCode: code,
                    assignedDriverId: session.driverId,
                    driverName: session.name,
                    driverPhone: session.phone,
                    pickedUpAtMs,
                    deliveredAtMs,
                    actualDurationMinutes: telemetry.actualDurationMinutes,
                    targetDurationMinutes: telemetry.targetDurationMinutes,
                    timeVarianceMinutes: telemetry.timeVarianceMinutes,
                    earlyMinutes: telemetry.earlyMinutes,
                    delayMinutes: telemetry.delayMinutes,
                    timingStatus: telemetry.timingStatus,
                    distanceKm: telemetry.distanceKm,
                    feePerOrderIqd: telemetry.feePerOrderIqd,
                    flexLedgerSynced: true,
                    flexUpfrontCollectedIqd:
                      typeof item.flexCollectNowIqd === 'number'
                        ? item.flexCollectNowIqd
                        : item.codTotal,
                    updatedAtMs: deliveredAtMs,
                  }
                : item
            )
          );
          setSelectedOrderId(null);
          setShowLiveMap(false);
          showToast(
            c.toastDelivered
              .replace('{code}', `#${code}`)
              .replace('{fee}', formatIqd(telemetry.feePerOrderIqd, language))
          );
          return;
        }

        await recordDriverFlexDeliverySettlement({
          order,
          orderUpdatePayload: {
            status: 'Delivered',
            orderCode: code,
            deliveredAt: serverTimestamp(),
            actualDurationMinutes: telemetry.actualDurationMinutes,
            targetDurationMinutes: telemetry.targetDurationMinutes,
            timeVarianceMinutes: telemetry.timeVarianceMinutes,
            earlyMinutes: telemetry.earlyMinutes,
            delayMinutes: telemetry.delayMinutes,
            timingStatus: telemetry.timingStatus,
            distanceKm: telemetry.distanceKm,
            feePerOrderIqd: telemetry.feePerOrderIqd,
          },
          config: flexConfig,
        });

        await settleOrderClubRewardsOnDelivery({
          order,
          clubConfig,
        }).catch(() => undefined);

        void recordDeliveredPromoOrder({
          ...order,
          status: 'Delivered',
          deliveredAtMs,
        }).catch(() => undefined);

        await settleReferralRewardOnOrderStatusChange({
          order,
          nextStatus: 'Delivered',
        }).catch(() => undefined);

        void trackFunnelEvent('order_delivered_paid', {
          uid: order.userId || null,
          orderId: order.id,
          valueIqd: order.grandTotal,
        });

        setSelectedOrderId(null);
        setShowLiveMap(false);
        showToast(
          c.toastDelivered
            .replace('{code}', `#${code}`)
            .replace('{fee}', formatIqd(telemetry.feePerOrderIqd, language))
        );
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Could not mark delivered');
      } finally {
        setBusyOrderId(null);
      }
    },
    [
      busyOrderId,
      c.toastDelivered,
      clubConfig,
      driverRates,
      flexConfig,
      isLiveFirestoreMode,
      language,
      session,
      showToast,
      trackedRouteKmByOrder,
    ]
  );

  // Scorecard & Excel Preview Data
  const scorecard = useMemo(
    () => computeDriverScorecard(orders, driverRates, scoreScope, nowMs),
    [driverRates, nowMs, orders, scoreScope]
  );

  const excelPreviewRows = useMemo(
    () => buildDriverExcelTripRows(orders, driverRates, excelRange, nowMs),
    [driverRates, excelRange, nowMs, orders]
  );

  const excelRangeScorecard = useMemo(
    () => computeDriverScorecard(orders, driverRates, excelRange, nowMs),
    [driverRates, excelRange, nowMs, orders]
  );

  const handleDownloadExcel = () => {
    const { filename } = downloadDriverExcelReport(orders, driverRates, excelRange);
    showToast(c.toastExcelDone.replace('{file}', filename));
  };

  // --- LOGIN SCREEN ---
  if (!session) {
    return (
      <div
        dir={dir}
        data-testid="driver-login-screen"
        className="flex min-h-dvh flex-col items-center justify-center bg-[#F4F7F5] px-4 py-8 text-[#141A15]"
      >
        <div className="w-full max-w-md space-y-5 rounded-3xl border border-[#DCE5DF] bg-white p-6 shadow-sm">
          {/* Brand Header */}
          <div className="flex items-center gap-3">
            <img
              src={APP_CONFIG.logoUrl}
              alt={APP_CONFIG.brandName}
              className="h-14 w-14 shrink-0 rounded-2xl object-cover shadow-xs"
            />
            <div className="min-w-0">
              <BrandWordmarkLogo
                heightClassName="h-8"
                fallbackClassName="text-[#141A15]"
              />
              <h1 className="mt-1 font-display text-base font-extrabold text-emerald-800">
                {c.appTitle}
              </h1>
              <p className="text-xs text-[#566058]">{c.loginSubtitle}</p>
            </div>
          </div>

          {/* Language Switcher */}
          <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-[#F3F5F2] p-1">
            {(['ku', 'ar', 'en'] as Language[]).map((lng) => (
              <button
                key={lng}
                type="button"
                onClick={() => setLanguage(lng)}
                className={`min-h-[44px] rounded-lg text-xs font-extrabold transition-colors ${
                  language === lng
                    ? 'bg-emerald-700 text-white shadow-2xs'
                    : 'text-[#4E5750] hover:bg-white/70'
                }`}
              >
                {lng === 'ku' ? 'کوردی' : lng === 'ar' ? 'العربية' : 'English'}
              </button>
            ))}
          </div>

          {loginError && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-bold text-red-700"
            >
              {loginError}
            </div>
          )}

          {/* Phone/ID + 4-Digit PIN Form */}
          <form onSubmit={(e) => void handlePinLogin(e)} className="space-y-3.5">
            <label className="block space-y-1.5">
              <span className="text-xs font-bold text-[#3C463E]">{c.phoneOrIdLabel}</span>
              <input
                type="text"
                dir="ltr"
                value={phoneOrIdInput}
                onChange={(e) => setPhoneOrIdInput(e.target.value)}
                placeholder={c.phoneOrIdPlaceholder}
                data-testid="driver-phone-input"
                className="min-h-[52px] w-full rounded-xl border border-[#CED7D0] bg-[#FAFBF9] px-4 text-base font-bold text-[#141A15] focus:border-emerald-700 focus:bg-white focus:outline-none"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-bold text-[#3C463E]">{c.pinLabel}</span>
              <input
                type="password"
                dir="ltr"
                inputMode="numeric"
                maxLength={4}
                value={pinInput}
                onChange={(e) => setPinInput(normalizeDriverPin(e.target.value))}
                placeholder="••••"
                data-testid="driver-pin-input"
                className="min-h-[52px] w-full rounded-xl border border-[#CED7D0] bg-[#FAFBF9] px-4 font-mono text-xl font-black tracking-[0.4em] text-[#141A15] focus:border-emerald-700 focus:bg-white focus:outline-none"
              />
            </label>

            <button
              type="submit"
              disabled={loginBusy}
              data-testid="driver-pin-submit-btn"
              className="flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-emerald-700 px-4 text-base font-extrabold text-white shadow-sm transition-transform hover:bg-emerald-800 active:scale-[0.98] disabled:opacity-60"
            >
              {loginBusy ? (
                <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
              ) : (
                <KeyRound className="h-5 w-5" aria-hidden="true" />
              )}
              <span>{c.signInBtn}</span>
            </button>
          </form>

          {/* 1-Tap Demo Driver Button */}
          <div className="space-y-2 border-t border-[#ECEFEA] pt-4">
            <button
              type="button"
              data-testid="driver-demo-login-btn"
              onClick={handleDemoDriverLogin}
              className="flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-[#141A15] px-4 text-sm font-extrabold text-white shadow-xs transition-transform hover:bg-[#232D26] active:scale-[0.98]"
            >
              <Bike className="h-5 w-5 text-emerald-400" aria-hidden="true" />
              <span>{c.demoBtn}</span>
            </button>
            <p className="text-center text-[11px] text-[#566058]">{c.demoHint}</p>
          </div>

          {/* Optional Staff Google Sign-In */}
          <button
            type="button"
            disabled={loginBusy}
            onClick={() => void handleStaffGoogleLogin()}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-[#D4DAD2] bg-white px-4 text-xs font-bold text-[#3C463E] transition-colors hover:bg-[#F3F5F2] disabled:opacity-60"
          >
            <ShieldCheck className="h-4 w-4 text-emerald-700" aria-hidden="true" />
            <span>{c.staffGoogleBtn}</span>
          </button>
        </div>
      </div>
    );
  }

  // --- MAIN DRIVER PORTAL ---
  return (
    <div
      dir={dir}
      data-testid="driver-app-root"
      className="min-h-dvh bg-[#F4F7F5] pb-24 text-[#141A15]"
    >
      {/* Compact Sticky Top Bar */}
      <header className="sticky top-0 z-30 border-b border-emerald-950/15 bg-[#064E3B] text-white shadow-xs">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-4 py-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <img
              src={APP_CONFIG.logoUrl}
              alt={APP_CONFIG.brandName}
              className="h-9 w-9 shrink-0 rounded-xl object-cover ring-2 ring-white/20"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <BrandWordmarkLogo
                  heightClassName="h-6"
                  className="ring-1 ring-white/20"
                  fallbackClassName="text-white"
                />
                <span className="truncate text-xs font-extrabold text-emerald-100">
                  {session.name}
                </span>
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <TactileMuteSwitch
              data-testid="driver-chime-mute-switch"
              muted={chimeMuted}
              onChange={(nextMuted) => {
                setChimeMuted(nextMuted);
                try {
                  window.localStorage.setItem(
                    'suppermart_driver_chime_muted',
                    nextMuted ? '1' : '0'
                  );
                } catch {
                  // ignore storage errors
                }
              }}
              activeLabel={language === 'ku' ? 'دەنگ چالاک' : language === 'ar' ? 'الصوت مفعل' : 'Chime On'}
              mutedLabel={language === 'ku' ? 'بێدەنگ' : language === 'ar' ? 'صامت' : 'Muted'}
              ariaLabel="Toggle driver audio chime"
            />
            <div className="flex items-center rounded-lg bg-white/10 p-0.5 text-[11px] font-bold">
              {(['ku', 'ar', 'en'] as Language[]).map((lng) => (
                <button
                  key={lng}
                  type="button"
                  onClick={() => setLanguage(lng)}
                  className={`min-h-[34px] rounded-md px-2 transition-colors ${
                    language === lng
                      ? 'bg-white text-emerald-950'
                      : 'text-emerald-100 hover:bg-white/10'
                  }`}
                >
                  {lng.toUpperCase()}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              aria-label={c.signOut}
              data-testid="driver-signout-btn"
              className="flex h-10 w-10 items-center justify-center rounded-lg bg-white/10 text-white hover:bg-white/20"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-3 px-4 pt-3 sm:space-y-4 sm:pt-4">
        {/* Top Live Driver Scorecard (Always Visible) */}
        <section
          data-testid="driver-live-scorecard"
          className="rounded-2xl border border-[#DCE5DF] bg-white p-3 shadow-2xs sm:p-4"
        >
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-1.5 text-xs font-extrabold text-[#3C463E]">
              <span>{c.appTitle}</span>
              <span aria-hidden="true">·</span>
              <span dir="ltr" className="font-mono">
                {session.driverCode}
              </span>
            </h2>
            <div className="flex items-center gap-1 rounded-lg bg-[#F3F5F2] p-0.5">
              <button
                type="button"
                data-testid="scorecard-scope-today"
                onClick={() => setScoreScope('today')}
                className={`min-h-[32px] rounded-md px-3 text-xs font-bold transition-colors ${
                  scoreScope === 'today'
                    ? 'bg-emerald-700 text-white'
                    : 'text-[#4E5750] hover:bg-white/70'
                }`}
              >
                {c.todayToggle}
              </button>
              <button
                type="button"
                data-testid="scorecard-scope-all"
                onClick={() => setScoreScope('all')}
                className={`min-h-[32px] rounded-md px-3 text-xs font-bold transition-colors ${
                  scoreScope === 'all'
                    ? 'bg-emerald-700 text-white'
                    : 'text-[#4E5750] hover:bg-white/70'
                }`}
              >
                {c.allTimeToggle}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 lg:grid-cols-4 lg:gap-2.5">
            <div className="rounded-xl bg-[#F5F8F6] px-3 py-2 sm:px-3.5 sm:py-3">
              <p className="text-[11px] font-bold text-[#566058]">{c.statOrdersDone}</p>
              <p
                data-testid="scorecard-orders-done"
                className="mt-0.5 font-display text-xl font-black text-[#141A15] tabular-nums sm:text-2xl"
              >
                {scorecard.ordersDone}
              </p>
            </div>

            <div className="rounded-xl bg-[#F5F8F6] px-3 py-2 sm:px-3.5 sm:py-3">
              <p className="text-[11px] font-bold text-[#566058]">{c.statDistance}</p>
              <p
                data-testid="scorecard-total-km"
                className="mt-0.5 font-display text-xl font-black text-[#141A15] tabular-nums sm:text-2xl"
              >
                {scorecard.totalDistanceKm.toFixed(1)}{' '}
                <span className="text-xs font-bold text-[#566058] sm:text-sm">{c.kmUnit}</span>
              </p>
            </div>

            <div className="rounded-xl bg-[#EBF7F0] px-3 py-2 sm:px-3.5 sm:py-3">
              <p className="text-[11px] font-bold text-emerald-900">{c.statFees}</p>
              <p
                data-testid="scorecard-earned-fees"
                className="mt-0.5 font-display text-lg font-black text-emerald-800 tabular-nums sm:text-2xl"
              >
                {formatIqd(scorecard.earnedFeesIqd, language)}
              </p>
            </div>

            <div className="rounded-xl bg-[#F5F8F6] px-3 py-2 sm:px-3.5 sm:py-3">
              <p className="text-[11px] font-bold text-[#566058]">{c.statFastOnTime}</p>
              <p
                data-testid="scorecard-fast-ontime"
                className="mt-0.5 font-display text-xl font-black text-[#141A15] tabular-nums sm:text-2xl"
              >
                {scorecard.fastOrOnTimeCount}{' '}
                <span className="text-xs font-extrabold text-emerald-700 sm:text-sm">
                  ({scorecard.onTimePercent}%)
                </span>
              </p>
            </div>
          </div>
        </section>

        {/* Demo Mode Info Strip (subtle, unboxed) */}
        {!isLiveFirestoreMode && (
          <p className="text-center text-[11px] font-semibold text-[#566058]">
            {c.demoBanner}
          </p>
        )}

        {/* Live Warehouse Ready-For-Pickup Alert Banner (Audible Chime + Vibration) */}
        {newlyReadyOrder && (
          <button
            type="button"
            data-testid="driver-ready-alert-banner"
            onClick={() => {
              setSelectedOrderId(newlyReadyOrder.id);
              setActiveTab('active');
              setNewlyReadyOrder(null);
            }}
            className="flex w-full items-center justify-between gap-3 rounded-2xl border-2 border-amber-400 bg-amber-50 px-4 py-3 text-start text-slate-950 shadow-md transition-all hover:bg-amber-100 active:scale-[0.99]"
          >
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-400 text-slate-950">
                <Package className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm font-black text-slate-950">
                  {language === 'ku'
                    ? `داواکاری ${formatDisplayOrderCode(newlyReadyOrder)} ئامادەیە بۆ هەڵگرتن!`
                    : language === 'ar'
                      ? `الطلب ${formatDisplayOrderCode(newlyReadyOrder)} جاهز للاستلام الآن!`
                      : `Order ${formatDisplayOrderCode(newlyReadyOrder)} is packed and ready for pickup!`}
                </p>
                <p className="text-xs font-bold text-amber-900">
                  {c.packedReadyBadge}
                </p>
              </div>
            </div>
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-700" aria-hidden="true" />
          </button>
        )}

        {/* Toast Feedback */}
        {toast && (
          <div
            role="status"
            data-testid="driver-toast"
            className="flex items-center gap-2 rounded-2xl bg-emerald-800 px-4 py-3 text-sm font-bold text-white shadow-sm"
          >
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-300" aria-hidden="true" />
            <span>{toast}</span>
          </div>
        )}

        {/* TAB 1: ACTIVE ORDER */}
        {activeTab === 'active' && (
          <section data-testid="driver-tab-panel-active" className="space-y-3">
            {/* Quick Order Code Switcher if multiple active orders exist */}
            {activeOrders.length > 1 && (
              <div className="flex gap-2 overflow-x-auto pb-0.5">
                {activeOrders.map((ord) => {
                  const selected = currentActiveOrder?.id === ord.id;
                  return (
                    <button
                      key={ord.id}
                      type="button"
                      dir="ltr"
                      onClick={() => setSelectedOrderId(ord.id)}
                      className={`min-h-[42px] shrink-0 rounded-xl px-4 font-mono text-sm font-extrabold tabular-nums transition-colors ${
                        selected
                          ? 'bg-[#064E3B] text-white shadow-xs'
                          : 'border border-[#DCE5DF] bg-white text-[#3C463E] hover:bg-[#F3F5F2]'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <span>{formatDisplayOrderCode(ord)}</span>
                        {(ord.isVipOrder || ord.membershipTierId) && (
                          <span
                            className={`rounded-md px-1.5 py-0.5 font-sans text-[10px] font-black uppercase ${
                              ord.membershipTierId === 'platinum'
                                ? 'bg-cyan-300 text-slate-950'
                                : ord.membershipTierId === 'silver'
                                  ? 'bg-slate-200 text-slate-900'
                                  : 'bg-amber-300 text-slate-950'
                            }`}
                          >
                            {(ord.membershipTierId || 'VIP').toUpperCase()}
                          </span>
                        )}
                        {ord.containsMembershipCard && (
                          <span className="rounded-md bg-emerald-700 px-1.5 py-0.5 font-sans text-[10px] font-black text-amber-200">
                            CARD
                          </span>
                        )}
                        {(ord.paymentMethod === 'flex_70_30' ||
                          (ord.flexDeferred30Iqd ?? 0) > 0) && (
                          <span className="rounded-md bg-amber-500 px-1.5 py-0.5 font-sans text-[10px] font-black text-white">
                            70/30
                          </span>
                        )}
                        {ord.status === 'Ready for Pickup' && (
                          <span className="rounded-md bg-amber-400 px-1.5 py-0.5 font-sans text-[10px] font-black text-[#141A15]">
                            {c.packedReadyBadge}
                          </span>
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {ordersLoading ? (
              <div className="flex justify-center py-14">
                <Loader2 className="h-8 w-8 animate-spin text-emerald-700" />
              </div>
            ) : !currentActiveOrder ? (
              <div className="rounded-3xl border border-[#DCE5DF] bg-white px-6 py-12 text-center shadow-2xs">
                <Bike className="mx-auto h-10 w-10 text-emerald-700/60" aria-hidden="true" />
                <p className="mt-3 text-base font-bold text-[#3C463E]">
                  {c.noActiveOrders}
                </p>
                {!isLiveFirestoreMode && (
                  <button
                    type="button"
                    onClick={() => {
                      const fresh = createInitialDemoOrders();
                      setOrders(fresh);
                      saveDemoOrders(fresh);
                    }}
                    className="mt-4 inline-flex min-h-[52px] items-center justify-center rounded-2xl bg-emerald-700 px-6 text-sm font-extrabold text-white hover:bg-emerald-800"
                  >
                    {c.resetDemoOrders}
                  </button>
                )}
              </div>
            ) : (
              (() => {
                const order = currentActiveOrder;
                const displayCode = formatDisplayOrderCode(order);
                const distanceKm = resolveOrderDistanceKm(
                  order,
                  driverRates,
                  trackedRouteKmByOrder[order.id]
                );
                const targetMins =
                  order.targetDurationMinutes ?? driverRates.targetDurationMinutes;
                const estimatedFee = calculateDriverFeeIqd(distanceKm, true, driverRates);
                const codTotal =
                  typeof order.codTotal === 'number'
                    ? order.codTotal
                    : Math.max(0, order.grandTotal - (order.walletUsed ?? 0));
                const collectNowIqd =
                  typeof order.flexCollectNowIqd === 'number'
                    ? order.flexCollectNowIqd
                    : codTotal;
                const deferred30Iqd = Math.max(
                  0,
                  Math.round(order.flexDeferred30Iqd ?? 0)
                );
                const settlePrevIqd = Math.max(
                  0,
                  Math.round(order.flexSettlePreviousAmountIqd ?? 0)
                );
                const isFlexSplit =
                  order.paymentMethod === 'flex_70_30' || deferred30Iqd > 0;
                const isFlexOrder = isFlexSplit || settlePrevIqd > 0;
                const flexCopy = DRIVER_FLEX_COPY[language];
                const customerLoc = resolveOrderCustomerLocation(order);
                const wazeNavUrl = customerLoc
                  ? buildWazeNavigationUrl(customerLoc.lat, customerLoc.lng)
                  : '';
                const googleMapsNavUrl = customerLoc
                  ? buildGoogleMapsNavigationUrl(customerLoc.lat, customerLoc.lng)
                  : order.googleMapsUrl;
                const activeDriverCoords =
                  currentDriverCoords ?? order.driverLocation ?? null;
                const liveTelemetryMetrics =
                  activeDriverCoords && customerLoc
                    ? computeLiveDistanceAndEta(
                        activeDriverCoords.lat,
                        activeDriverCoords.lng,
                        customerLoc.lat,
                        customerLoc.lng
                      )
                    : null;
                const displayLiveDistanceKm =
                  typeof order.liveDistanceKm === 'number'
                    ? order.liveDistanceKm
                    : liveTelemetryMetrics?.liveDistanceKm ?? null;
                const whatsappUrl = order.phoneNormalized
                  ? `https://wa.me/${order.phoneNormalized}`
                  : '';
                const isBusy = busyOrderId === order.id;
                const isOnTheWay = order.status === 'On the Way';
                const isAccepted = order.status === 'Accepted';
                const isLocationCopied = copiedOrderId === order.id;
                const elapsed = isOnTheWay
                  ? computeLiveElapsedState(order.pickedUpAtMs, targetMins, nowMs)
                  : null;

                return (
                  <article
                    data-testid="driver-active-order-card"
                    className="overflow-hidden rounded-3xl border border-[#DCE5DF] bg-white shadow-sm"
                  >
                    {/* Prominent Giant Order Code Banner */}
                    <div className="bg-[#064E3B] px-4 py-3.5 text-white sm:px-5 sm:py-5">
                      <p className="text-[11px] font-bold text-emerald-200 sm:text-xs">
                        {c.orderCodeLabel}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
                        <p
                          data-testid="driver-giant-order-code"
                          dir="ltr"
                          className="font-mono text-3xl font-black tracking-wider tabular-nums text-white sm:text-4xl"
                        >
                          {displayCode}
                        </p>
                        <div className="flex flex-wrap items-center gap-2">
                          {(order.isVipOrder || order.membershipTierId) && (() => {
                            const tId = order.membershipTierId ?? 'vip';
                            const cls =
                              tId === 'vip'
                                ? 'bg-gradient-to-r from-emerald-950 to-slate-950 text-amber-300 ring-1 ring-amber-300/70'
                                : tId === 'platinum'
                                  ? 'bg-gradient-to-r from-cyan-200 to-slate-200 text-slate-950'
                                  : tId === 'gold'
                                    ? 'bg-gradient-to-r from-amber-300 to-yellow-400 text-slate-950'
                                    : 'bg-gradient-to-r from-slate-200 to-slate-300 text-slate-900';
                            return (
                              <span
                                data-testid="driver-vip-member-badge"
                                className={`inline-flex items-center gap-1 rounded-xl px-3 py-1 text-xs font-black shadow-2xs ${cls}`}
                              >
                                <Crown className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>{`${tId.toUpperCase()} MEMBER`}</span>
                              </span>
                            );
                          })()}
                          {order.containsMembershipCard && (() => {
                            const cardTierRaw = (order.membershipPlanId || '')
                              .replace(/^suppermart-/i, '')
                              .replace(/^card-/i, '')
                              .toUpperCase();
                            const cardTierDisplay = ['SILVER', 'GOLD', 'PLATINUM', 'VIP'].includes(cardTierRaw)
                              ? cardTierRaw
                              : 'VIP';
                            return (
                              <span
                                data-testid="driver-physical-vip-card-badge"
                                className="inline-flex items-center gap-1 rounded-xl border border-amber-300/70 bg-emerald-950 px-3 py-1 text-xs font-black text-amber-300 shadow-2xs"
                              >
                                <CreditCard className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>
                                  {language === 'ku'
                                    ? `کارتی فیزیکی ${cardTierDisplay} بگەیەنە`
                                    : language === 'ar'
                                      ? `تسليم بطاقة ${cardTierDisplay} الفعلية`
                                      : `DELIVER PHYSICAL ${cardTierDisplay} CARD`}
                                </span>
                              </span>
                            );
                          })()}
                          {isFlexOrder && (
                            <span
                              data-testid="driver-flex-header-badge"
                              className="rounded-xl bg-[#F59E0B] px-3 py-1 text-xs font-black text-[#141A15] shadow-2xs"
                            >
                              {isFlexSplit
                                ? flexCopy.flexOrderBadge
                                : flexCopy.flexSettlementBadge}
                            </span>
                          )}
                          {order.status === 'Ready for Pickup' && (
                            <span
                              data-testid="driver-packed-ready-badge"
                              className="rounded-xl bg-amber-400 px-3 py-1 text-xs font-black text-[#141A15] shadow-2xs"
                            >
                              {c.packedReadyBadge}
                            </span>
                          )}
                          <span className="rounded-xl bg-white/15 px-3 py-1 text-xs font-extrabold text-white">
                            {order.status !== 'Fake'
                              ? (t.orders.statuses[order.status] ?? order.status)
                              : order.status}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-3.5 p-4 sm:space-y-5 sm:p-5">
                      {/* High-Contrast SupperMart Flex 70/30 Collection Callout */}
                      {isFlexOrder && (
                        <div
                          data-testid="driver-flex-payment-banner"
                          className="rounded-2xl border-2 border-[#15803D] bg-[#F8FAFC] p-3.5 shadow-xs sm:p-4"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="rounded-lg bg-[#F59E0B] px-2.5 py-1 text-[11px] font-black tracking-wide text-[#141A15]">
                              {isFlexSplit
                                ? flexCopy.flexOrderBadge
                                : flexCopy.flexSettlementBadge}
                            </span>
                            {settlePrevIqd > 0 && (
                              <span className="rounded-lg bg-amber-100 px-2.5 py-1 text-[11px] font-extrabold text-amber-950 tabular-nums">
                                {flexCopy.includesPreviousDebt.replace(
                                  '{amount}',
                                  formatIqd(settlePrevIqd, language)
                                )}
                              </span>
                            )}
                          </div>

                          <div
                            className={`mt-3 grid gap-2.5 ${
                              deferred30Iqd > 0 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'
                            }`}
                          >
                            <div
                              data-testid="driver-flex-collect-now"
                              className="rounded-xl bg-[#15803D] px-3.5 py-3 text-white shadow-xs"
                            >
                              <p className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-100">
                                {flexCopy.collectNowLabel}
                              </p>
                              <p className="mt-1 font-display text-2xl font-black tracking-tight tabular-nums text-white">
                                {formatIqd(collectNowIqd, language)}
                              </p>
                            </div>

                            {deferred30Iqd > 0 && (
                              <div
                                data-testid="driver-flex-deferred-tab"
                                className="rounded-xl border border-slate-200 bg-slate-100 px-3.5 py-3 text-slate-600"
                              >
                                <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                                  {flexCopy.deferredToTabLabel}
                                </p>
                                <p className="mt-1 font-display text-2xl font-black tracking-tight tabular-nums text-slate-700">
                                  {formatIqd(deferred30Iqd, language)}
                                </p>
                              </div>
                            )}
                          </div>

                          {deferred30Iqd > 0 && (
                            <p className="mt-2.5 text-xs font-bold text-slate-700">
                              {flexCopy.doNotDemandFullNote}
                            </p>
                          )}
                        </div>
                      )}

                      {/* Live Stopwatch & Early/Delay Indicator (After Pickup) */}
                      {isOnTheWay && elapsed && (
                        <div
                          data-testid="driver-live-stopwatch-card"
                          className={`rounded-2xl border p-4 ${
                            elapsed.isDelayed
                              ? 'border-red-200 bg-red-50'
                              : 'border-emerald-200 bg-emerald-50'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#3C463E]">
                              <Timer className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                              <span>{c.elapsedLabel}</span>
                            </span>
                            <div className="flex items-center gap-2 text-[11px] font-bold">
                              {gpsStreamingActive && (
                                <span className="inline-flex items-center gap-1 text-emerald-800">
                                  <Radio className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>{c.gpsLive}</span>
                                </span>
                              )}
                              {wakeLockActive && (
                                <span className="inline-flex items-center gap-1 text-amber-800">
                                  <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>{c.wakeLockOn}</span>
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="mt-2 flex flex-wrap items-baseline justify-between gap-3">
                            <p
                              data-testid="driver-stopwatch-clock"
                              dir="ltr"
                              className="font-mono text-4xl font-black tracking-tight text-[#141A15] tabular-nums"
                            >
                              {elapsed.formattedClock}
                            </p>
                            <span
                              data-testid="driver-timing-indicator"
                              className={`rounded-xl px-3 py-1.5 text-xs font-extrabold tabular-nums ${
                                elapsed.isDelayed
                                  ? 'bg-red-600 text-white'
                                  : 'bg-emerald-700 text-white'
                              }`}
                            >
                              {elapsed.isDelayed
                                ? c.delayBadge.replace(
                                    '{mins}',
                                    String(elapsed.minutesRemainingOrDelay)
                                  )
                                : elapsed.minutesRemainingOrDelay > 0
                                  ? c.fasterThanTarget.replace(
                                      '{mins}',
                                      String(elapsed.minutesRemainingOrDelay)
                                    )
                                  : c.onTargetNow}
                            </span>
                          </div>
                        </div>
                      )}

                      {/* Driver Live GPS Telemetry Strip (After Pickup) */}
                      {isOnTheWay && (
                        <div
                          data-testid="driver-gps-telemetry-strip"
                          className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-950 px-3.5 py-2.5 text-white"
                        >
                          <div className="flex items-center gap-2 text-xs font-extrabold">
                            <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-emerald-400" />
                            <span className="tabular-nums">
                              {displayLiveDistanceKm !== null
                                ? c.gpsTelemetryActive.replace(
                                    '{km}',
                                    displayLiveDistanceKm.toFixed(1)
                                  )
                                : c.gpsTelemetryWaiting}
                            </span>
                          </div>
                          {activeDriverCoords && (
                            <span
                              data-testid="driver-live-coords"
                              dir="ltr"
                              className="rounded-lg bg-white/10 px-2.5 py-1 font-mono text-[11px] font-bold text-emerald-100 tabular-nums"
                            >
                              {activeDriverCoords.lat.toFixed(4)},{' '}
                              {activeDriverCoords.lng.toFixed(4)}
                            </span>
                          )}
                        </div>
                      )}

                      {/* Readable Customer Location & Landmark Box + 1-Tap Driver Navigation Bar */}
                      <div className="space-y-3 border-b border-[#ECEFEA] pb-4">
                        <div className="rounded-2xl border border-slate-200 bg-[#F8FAF8] p-3.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[11px] font-extrabold uppercase tracking-wide text-emerald-800">
                              {c.customerDropoffLabel}
                            </span>
                            <span className="rounded-lg bg-white px-2 py-0.5 text-xs font-bold text-[#566058] shadow-2xs">
                              {c.itemsCount.replace('{n}', String(order.items.length || 1))}
                            </span>
                          </div>

                          <h3 className="mt-1 text-base font-extrabold text-[#141A15] sm:text-lg">
                            {order.customerName}
                          </h3>

                          <div className="mt-1.5 flex items-start gap-2 text-xs font-semibold text-[#2A332C] sm:text-sm">
                            <MapPin
                              className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700"
                              aria-hidden="true"
                            />
                            <div className="min-w-0 space-y-0.5">
                              <p className="leading-snug">
                                {order.zoneId ? `${order.zoneId} — ` : ''}
                                {order.addressText}
                              </p>
                              {(order.landmarkNote || order.buildingNotes) && (
                                <p className="text-xs font-medium text-[#566058]">
                                  {[order.landmarkNote, order.buildingNotes]
                                    .filter(Boolean)
                                    .join(' · ')}
                                </p>
                              )}
                              {customerLoc && (
                                <p
                                  data-testid="driver-customer-coords"
                                  dir="ltr"
                                  className="inline-block font-mono text-[11px] font-bold text-emerald-800 tabular-nums"
                                >
                                  {customerLoc.lat.toFixed(5)}, {customerLoc.lng.toFixed(5)}
                                </p>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* 3 Large Thumb-Friendly Driver Navigation Buttons (Visible on Accepted & On the Way) */}
                        {(isAccepted || isOnTheWay) && customerLoc && (
                          <div
                            data-testid="driver-navigation-bar"
                            className="space-y-2"
                          >
                            <p className="text-[11px] font-extrabold text-[#566058]">
                              {c.navBarTitle}
                            </p>
                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                              <button
                                type="button"
                                data-testid="driver-copy-location-btn"
                                onClick={() =>
                                  void handleCopyCustomerLocation(
                                    order.id,
                                    customerLoc.lat,
                                    customerLoc.lng
                                  )
                                }
                                className={`flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl border-2 px-3 text-xs font-extrabold transition active:scale-[0.98] sm:text-sm ${
                                  isLocationCopied
                                    ? 'border-emerald-600 bg-emerald-600 text-white shadow-sm'
                                    : 'border-slate-300 bg-white text-slate-900 hover:bg-slate-50'
                                }`}
                              >
                                {isLocationCopied ? (
                                  <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                                ) : (
                                  <Copy className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
                                )}
                                <span className="truncate">
                                  {isLocationCopied
                                    ? c.copiedForWaze
                                    : c.copyLocationBtn}
                                </span>
                              </button>

                              <a
                                href={wazeNavUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                data-testid="driver-waze-btn"
                                className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#0099FF] px-3 text-xs font-extrabold text-white shadow-2xs transition hover:bg-[#0082D9] active:scale-[0.98] sm:text-sm"
                              >
                                <Navigation className="h-4 w-4 shrink-0" aria-hidden="true" />
                                <span className="truncate">{c.wazeBtn}</span>
                                <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-85" aria-hidden="true" />
                              </a>

                              <a
                                href={googleMapsNavUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                data-testid="driver-open-map-btn"
                                className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl border-2 border-emerald-700 bg-emerald-50 px-3 text-xs font-extrabold text-emerald-900 transition hover:bg-emerald-100 active:scale-[0.98] sm:text-sm"
                              >
                                <MapPin className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
                                <span className="truncate">{c.googleMapsBtn}</span>
                                <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-80" aria-hidden="true" />
                              </a>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* 4-Tile Trip Metrics Preview */}
                      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4 lg:gap-3">
                        <div className="rounded-2xl bg-[#F5F8F6] p-3 sm:p-3.5">
                          <p className="inline-flex items-center gap-1 text-[11px] font-bold text-[#566058]">
                            <Route className="h-3.5 w-3.5 shrink-0 text-emerald-700" aria-hidden="true" />
                            <span>{c.metricDistance}</span>
                          </p>
                          <p className="mt-1 font-display text-lg font-black text-[#141A15] tabular-nums sm:text-xl">
                            {distanceKm.toFixed(1)} {c.kmUnit}
                          </p>
                        </div>

                        <div className="rounded-2xl bg-[#F5F8F6] p-3 sm:p-3.5">
                          <p className="inline-flex items-center gap-1 text-[11px] font-bold text-[#566058]">
                            <Clock className="h-3.5 w-3.5 shrink-0 text-emerald-700" aria-hidden="true" />
                            <span>{c.metricTarget}</span>
                          </p>
                          <p className="mt-1 font-display text-lg font-black text-[#141A15] tabular-nums sm:text-xl">
                            {targetMins} {c.minsUnit}
                          </p>
                        </div>

                        <div className="rounded-2xl bg-[#EBF7F0] p-3 sm:p-3.5">
                          <p className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-900">
                            <Wallet className="h-3.5 w-3.5 shrink-0 text-emerald-700" aria-hidden="true" />
                            <span>{c.metricFee}</span>
                          </p>
                          <p className="mt-1 font-display text-lg font-black text-emerald-800 tabular-nums sm:text-xl">
                            {formatIqd(estimatedFee, language)}
                          </p>
                        </div>

                        <div
                          className={`rounded-2xl p-3 sm:p-3.5 ${
                            isFlexOrder
                              ? 'border border-[#15803D]/30 bg-emerald-50'
                              : 'bg-[#FEF7EC]'
                          }`}
                        >
                          <p
                            className={`text-[11px] font-bold ${
                              isFlexOrder ? 'text-[#15803D]' : 'text-amber-900'
                            }`}
                          >
                            {isFlexOrder ? flexCopy.collectNowLabel : c.metricCod}
                          </p>
                          <p
                            className={`mt-1 font-display text-lg font-black tabular-nums sm:text-xl ${
                              isFlexOrder ? 'text-[#14532D]' : 'text-amber-950'
                            }`}
                          >
                            {formatIqd(collectNowIqd, language)}
                          </p>
                        </div>
                      </div>

                      {/* Quick Customer Contact (WhatsApp + Call) & Optional Live Map Preview */}
                      {(isAccepted || isOnTheWay) && (
                        <div className="space-y-2.5">
                          <div className="grid grid-cols-2 gap-2.5">
                            <a
                              href={whatsappUrl || `tel:+${order.phoneNormalized}`}
                              target={whatsappUrl ? '_blank' : undefined}
                              rel={whatsappUrl ? 'noopener noreferrer' : undefined}
                              data-testid="driver-whatsapp-btn"
                              aria-label={c.whatsappBtn}
                              className="flex min-h-[52px] items-center justify-center gap-2 rounded-2xl bg-[#16A34A] px-3 text-sm font-extrabold text-white transition-colors hover:bg-[#15803D]"
                            >
                              <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                              <span className="truncate">{c.whatsappBtn}</span>
                            </a>
                            <a
                              href={`tel:+${order.phoneNormalized}`}
                              data-testid="driver-call-btn"
                              aria-label={c.callBtn}
                              className="flex min-h-[52px] items-center justify-center gap-2 rounded-2xl border border-[#CED7D0] bg-white px-3 text-sm font-extrabold text-[#141A15] transition-colors hover:bg-[#F3F5F2]"
                            >
                              <Phone className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
                              <span className="truncate">{c.callBtn}</span>
                            </a>
                          </div>

                          {isOnTheWay && (
                            <>
                              <button
                                type="button"
                                onClick={() => setShowLiveMap((prev) => !prev)}
                                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#DCE5DF] bg-[#FAFBF9] text-xs font-bold text-[#3C463E] hover:bg-[#F0F4F1]"
                              >
                                <MapPin className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                                <span>{showLiveMap ? c.hideMap : c.showMap}</span>
                              </button>

                              {showLiveMap && (
                                <LiveOrderTracker
                                  order={order}
                                  language={language}
                                  variant="full"
                                  skipLiveFirestore={!isLiveFirestoreMode}
                                />
                              )}
                            </>
                          )}
                        </div>
                      )}

                      {/* Single Giant Primary Action Button (Step 1 -> Step 2 -> Step 3) */}
                      <div className="pt-1">
                        {!isAccepted && !isOnTheWay && (
                          <button
                            type="button"
                            data-testid="driver-step1-accept-btn"
                            disabled={isBusy}
                            onClick={() => void handleAcceptOrder(order)}
                            className="flex min-h-[60px] w-full items-center justify-center gap-2.5 rounded-2xl bg-emerald-600 px-5 text-base font-black text-white shadow-md transition-transform hover:bg-emerald-700 active:scale-[0.98] disabled:opacity-60"
                          >
                            {isBusy ? (
                              <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                            ) : (
                              <CheckCircle2 className="h-6 w-6 shrink-0" aria-hidden="true" />
                            )}
                            <span>{c.step1Accept}</span>
                          </button>
                        )}

                        {isAccepted && (
                          <button
                            type="button"
                            data-testid="driver-step2-pickup-btn"
                            disabled={isBusy}
                            onClick={() => void handleConfirmPickup(order)}
                            className="flex min-h-[60px] w-full items-center justify-center gap-2.5 rounded-2xl bg-amber-600 px-5 text-base font-black text-white shadow-md transition-transform hover:bg-amber-700 active:scale-[0.98] disabled:opacity-60"
                          >
                            {isBusy ? (
                              <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                            ) : (
                              <Bike className="h-6 w-6 shrink-0" aria-hidden="true" />
                            )}
                            <span>{c.step2Pickup.replace('{code}', displayCode)}</span>
                          </button>
                        )}

                        {isOnTheWay && (
                          <button
                            type="button"
                            data-testid="driver-step3-deliver-btn"
                            disabled={isBusy}
                            onClick={() => void handleMarkDelivered(order)}
                            className="flex min-h-[60px] w-full items-center justify-center gap-2.5 rounded-2xl bg-[#064E3B] px-5 text-base font-black text-white shadow-md transition-transform hover:bg-[#053D2E] active:scale-[0.98] disabled:opacity-60"
                          >
                            {isBusy ? (
                              <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                            ) : (
                              <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-300" aria-hidden="true" />
                            )}
                            <span>{c.step3Deliver}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })()
            )}
          </section>
        )}

        {/* TAB 2: DONE ORDERS */}
        {activeTab === 'done' && (
          <section data-testid="driver-tab-panel-done" className="space-y-3">
            {doneOrders.length === 0 ? (
              <div className="rounded-3xl border border-[#DCE5DF] bg-white px-6 py-12 text-center">
                <CheckCircle2
                  className="mx-auto h-10 w-10 text-emerald-600/50"
                  aria-hidden="true"
                />
                <p className="mt-3 text-sm font-bold text-[#566058]">
                  {c.noDoneOrders}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                {doneOrders.map((order) => {
                  const telemetry = resolveCompletedOrderTelemetry(order, driverRates);
                  const isDelayed = telemetry.timingStatus === 'Delayed';
                  return (
                    <article
                      key={order.id}
                      data-testid={`driver-done-card-${order.id}`}
                      className="rounded-2xl border border-[#DCE5DF] bg-white p-4 shadow-2xs"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              dir="ltr"
                              className="font-mono text-lg font-black text-[#141A15] tabular-nums"
                            >
                              {formatDisplayOrderCode(order)}
                            </span>
                            <span
                              className={`text-xs font-extrabold ${
                                isDelayed ? 'text-red-700' : 'text-emerald-700'
                              }`}
                            >
                              {isDelayed
                                ? c.delayBadge.replace('{mins}', String(telemetry.delayMinutes))
                                : telemetry.earlyMinutes > 0
                                  ? c.fasterThanTarget.replace(
                                      '{mins}',
                                      String(telemetry.earlyMinutes)
                                    )
                                  : c.onTargetNow}
                            </span>
                          </div>
                          <p className="mt-1 truncate text-sm font-bold text-[#3C463E]">
                            {order.customerName} · {order.zoneId || order.addressText}
                          </p>
                        </div>

                        <div className="shrink-0 text-end">
                          <p className="font-display text-lg font-black text-emerald-700 tabular-nums">
                            {formatIqd(telemetry.feePerOrderIqd, language)}
                          </p>
                          <p className="text-[11px] font-bold text-[#566058] tabular-nums">
                            {telemetry.distanceKm.toFixed(1)} {c.kmUnit}
                          </p>
                        </div>
                      </div>

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#ECEFEA] pt-2.5 text-xs font-semibold text-[#566058] tabular-nums">
                        <span dir="ltr">
                          {formatClockHm(order.pickedUpAtMs)} → {formatClockHm(order.deliveredAtMs)} (
                          {telemetry.actualDurationMinutes} {c.minsUnit})
                        </span>
                        <span>
                          COD: {formatIqd(order.codTotal ?? order.grandTotal, language)}
                        </span>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* TAB 3: EXCEL REPORT */}
        {activeTab === 'excel' && (
          <section
            data-testid="driver-tab-panel-excel"
            className="space-y-4 rounded-3xl border border-[#DCE5DF] bg-white p-5 shadow-2xs"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="inline-flex items-center gap-2 font-display text-xl font-black text-[#141A15]">
                  <FileSpreadsheet className="h-6 w-6 text-emerald-700" aria-hidden="true" />
                  <span>{c.excelTitle}</span>
                </h2>
                <p className="mt-0.5 text-xs font-semibold text-[#566058]">
                  {c.excelSubtitle}
                </p>
              </div>
            </div>

            {/* Date Range Filter */}
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {(
                [
                  ['today', c.rangeToday],
                  ['week', c.rangeWeek],
                  ['month', c.rangeMonth],
                  ['all', c.rangeAll],
                ] as Array<[DriverReportRange, string]>
              ).map(([rangeKey, label]) => (
                <button
                  key={rangeKey}
                  type="button"
                  data-testid={`driver-excel-range-${rangeKey}`}
                  onClick={() => setExcelRange(rangeKey)}
                  className={`min-h-[48px] rounded-xl px-3 text-xs font-extrabold transition-colors ${
                    excelRange === rangeKey
                      ? 'bg-[#064E3B] text-white shadow-xs'
                      : 'border border-[#DCE5DF] bg-[#FAFBF9] text-[#3C463E] hover:bg-[#EFF4F1]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {/* 1-Tap Tactile Download Button (Click-only SVG ring + checkmark) */}
            <TactileDownloadButton
              data-testid="driver-download-excel-btn"
              label={c.downloadExcelBtn}
              downloadedLabel={
                language === 'ku'
                  ? 'داگیرا ✓'
                  : language === 'ar'
                    ? 'تم التنزيل ✓'
                    : 'Downloaded'
              }
              onDownload={handleDownloadExcel}
              className="min-h-[56px] w-full rounded-2xl text-base"
            />

            {/* Compact Summary Row */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-bold text-[#3C463E] tabular-nums">
              <span>
                {c.statOrdersDone}: <strong>{excelRangeScorecard.ordersDone}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {c.statDistance}: <strong>{excelRangeScorecard.totalDistanceKm.toFixed(1)} km</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span className="text-emerald-800">
                {c.statFees}:{' '}
                <strong>{formatIqd(excelRangeScorecard.earnedFeesIqd, language)}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {c.statFastOnTime}: <strong>{excelRangeScorecard.fastOrOnTimeCount}</strong>
              </span>
            </div>

            {/* Live Preview Table */}
            <div className="overflow-x-auto rounded-2xl border border-[#DCE5DF]">
              {excelPreviewRows.length === 0 ? (
                <p className="py-10 text-center text-sm font-bold text-[#566058]">
                  {c.noDoneOrders}
                </p>
              ) : (
                <table
                  data-testid="driver-excel-preview-table"
                  className="min-w-full divide-y divide-[#ECEFEA] text-start text-xs"
                >
                  <thead className="bg-[#F5F8F6] font-extrabold text-[#3C463E]">
                    <tr>
                      <th className="whitespace-nowrap px-3 py-3 text-start">Order Code</th>
                      <th className="whitespace-nowrap px-3 py-3 text-start">Date</th>
                      <th className="whitespace-nowrap px-3 py-3 text-start">Zone</th>
                      <th className="whitespace-nowrap px-3 py-3 text-start">Start → End</th>
                      <th className="whitespace-nowrap px-3 py-3 text-end">Duration</th>
                      <th className="whitespace-nowrap px-3 py-3 text-start">Status</th>
                      <th className="whitespace-nowrap px-3 py-3 text-end">KM</th>
                      <th className="whitespace-nowrap px-3 py-3 text-end">Fee (IQD)</th>
                      <th className="whitespace-nowrap px-3 py-3 text-end">COD (IQD)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECEFEA] bg-white">
                    {excelPreviewRows.map((row, idx) => (
                      <tr key={`${row['Order Code']}-${idx}`} className="hover:bg-[#FAFBF9]">
                        <td
                          dir="ltr"
                          className="whitespace-nowrap px-3 py-2.5 font-mono font-black text-[#141A15]"
                        >
                          {row['Order Code']}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 tabular-nums text-[#566058]">
                          {row.Date}
                        </td>
                        <td className="max-w-[170px] truncate px-3 py-2.5 text-[#3C463E]">
                          {row['Customer Zone / Address']}
                        </td>
                        <td
                          dir="ltr"
                          className="whitespace-nowrap px-3 py-2.5 font-mono tabular-nums text-[#566058]"
                        >
                          {row['Start Time (Pickup)']} → {row['End Time (Delivered)']}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-end font-bold tabular-nums text-[#141A15]">
                          {row['Trip Duration (mins)']}m
                        </td>
                        <td
                          className={`whitespace-nowrap px-3 py-2.5 font-extrabold ${
                            row['Timing Status'] === 'Delayed'
                              ? 'text-red-700'
                              : 'text-emerald-700'
                          }`}
                        >
                          {row['Timing Status']}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-end font-bold tabular-nums text-[#141A15]">
                          {row['Distance Start-to-End (km)'].toFixed(1)}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-end font-black tabular-nums text-emerald-700">
                          {formatIqd(row['Fee Per Order (IQD)'], language)}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-end font-bold tabular-nums text-[#141A15]">
                          {formatIqd(row['Order Total / COD (IQD)'], language)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </section>
        )}
      </main>

      {/* Fixed 3-Tab Thumb-Friendly Bottom Navigation Bar */}
      <nav
        aria-label="Driver Navigation"
        data-testid="driver-bottom-nav"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-[#DCE5DF] bg-white/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)]"
      >
        <div className="mx-auto grid max-w-5xl grid-cols-3">
          <button
            type="button"
            data-testid="driver-nav-active"
            onClick={() => setActiveTab('active')}
            className={`flex min-h-[64px] flex-col items-center justify-center gap-1 px-2 text-xs font-extrabold transition-colors ${
              activeTab === 'active'
                ? 'text-emerald-700'
                : 'text-[#566058] hover:text-[#141A15]'
            }`}
          >
            <div className="relative">
              <Bike className="h-6 w-6" aria-hidden="true" />
              {activeOrders.length > 0 && (
                <span className="absolute -end-3 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-emerald-700 px-1 text-[10px] font-black text-white tabular-nums">
                  {activeOrders.length}
                </span>
              )}
            </div>
            <span className="whitespace-nowrap">{c.tabActive}</span>
          </button>

          <button
            type="button"
            data-testid="driver-nav-done"
            onClick={() => setActiveTab('done')}
            className={`flex min-h-[64px] flex-col items-center justify-center gap-1 px-2 text-xs font-extrabold transition-colors ${
              activeTab === 'done'
                ? 'text-emerald-700'
                : 'text-[#566058] hover:text-[#141A15]'
            }`}
          >
            <div className="relative">
              <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
              {doneOrders.length > 0 && (
                <span className="absolute -end-3 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#141A15] px-1 text-[10px] font-black text-white tabular-nums">
                  {doneOrders.length}
                </span>
              )}
            </div>
            <span className="whitespace-nowrap">{c.tabDone}</span>
          </button>

          <button
            type="button"
            data-testid="driver-nav-excel"
            onClick={() => setActiveTab('excel')}
            className={`flex min-h-[64px] flex-col items-center justify-center gap-1 px-2 text-xs font-extrabold transition-colors ${
              activeTab === 'excel'
                ? 'text-emerald-700'
                : 'text-[#566058] hover:text-[#141A15]'
            }`}
          >
            <FileSpreadsheet className="h-6 w-6" aria-hidden="true" />
            <span className="whitespace-nowrap">{c.tabExcel}</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
