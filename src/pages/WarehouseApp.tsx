import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  Loader2,
  LogOut,
  Package,
  PackageCheck,
  Play,
  RefreshCw,
  Timer,
} from 'lucide-react';
import {
  Timestamp,
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  limit,
} from 'firebase/firestore';
import { APP_CONFIG } from '../config/appConfig';
import { db } from '../lib/firebase';
import {
  clearPortalSession,
  establishPortalSession,
  loadCachedLanguage,
  saveCachedLanguage,
} from '../services/firestoreService';
import type { Language, OrderRecord, Product } from '../types/grocery';
import {
  WAREHOUSE_AUTH_SALT,
  WAREHOUSE_SESSION_STORAGE_KEY,
  computePortalCredentialHash,
  normalizePortalUsername,
} from '../utils/ownerAuthLogic';
import { sendWarehouseOrderReadyDriverPush } from '../utils/oneSignalPush';
import {
  computeWarehouseEmployeeScorecard,
  formatElapsedTimer,
  formatPackingDuration,
  formatRelativeOrderTime,
  isWarehouseWaitingStatus,
  projectOrderForWarehouse,
  type WarehouseOrderView,
} from '../utils/warehouseLogic';

interface WarehouseSession {
  staffId: string;
  username: string;
  name: string;
  assignedZone: string;
  proofHash: string;
  loggedInAtMs: number;
}

const WAREHOUSE_COPY: Record<
  Language,
  {
    portalTitle: string;
    portalSubtitle: string;
    loginTitle: string;
    loginSubtitle: string;
    usernameLabel: string;
    passwordLabel: string;
    signInBtn: string;
    signingIn: string;
    invalidCreds: string;
    logout: string;
    statPackedToday: string;
    statAvgSpeed: string;
    statWaitingQueue: string;
    tabActive: string;
    tabReady: string;
    statusWaiting: string;
    statusPacking: string;
    statusReady: string;
    itemsCountLabel: string;
    codePrefix: string;
    tapToCollect: string;
    collectedBadge: string;
    startOrderBtn: string;
    orderReadyBtn: string;
    allItemsCollectedHint: string;
    collectAllHint: string;
    emptyQueueTitle: string;
    emptyQueueBody: string;
    emptyReadyTitle: string;
    readyToast: string;
    startedToast: string;
    packedInLabel: string;
    zeroPriceBadge: string;
  }
> = {
  ku: {
    portalTitle: `کۆگای ${APP_CONFIG.brandName}`,
    portalSubtitle: 'پۆرتاڵی کۆکردنەوە و ئامادەکردنی داواکاری',
    loginTitle: 'چوونەژوورەوەی کارمەندی کۆگا',
    loginSubtitle: 'ناوی بەکارهێنەر و وشەی نهێنی کۆگاکەت بنووسە بۆ دەستپێکردنی کۆکردنەوەی داواکارییەکان.',
    usernameLabel: 'ناوی بەکارهێنەر',
    passwordLabel: 'وشەی نهێنی',
    signInBtn: 'چوونەژوورەوە بۆ کۆگا',
    signingIn: 'پشکنینی هەژمار…',
    invalidCreds: 'ناوی بەکارهێنەر یان وشەی نهێنی هەڵەیە، یان هەژمارەکە ناچالاکە.',
    logout: 'چوونەدەرەوە',
    statPackedToday: 'ئەمڕۆ ئامادەکراو',
    statAvgSpeed: 'تێکڕای خێرایی',
    statWaitingQueue: 'چاوەڕوانی کۆگا',
    tabActive: 'داواکاری چالاک',
    tabReady: 'ئامادەکراو (تەواو)',
    statusWaiting: 'چاوەڕوانە',
    statusPacking: 'لە کۆکردنەوەدایە',
    statusReady: 'ئامادەیە بۆ شۆفێر',
    itemsCountLabel: 'کاڵا',
    codePrefix: 'کۆد',
    tapToCollect: 'پەنجە بنێ بۆ کۆکردنەوە',
    collectedBadge: 'کۆکرایەوە ✓',
    startOrderBtn: '١. دەستپێکردنی داواکاری',
    orderReadyBtn: '٢. داواکاری ئامادەیە (تەواو)',
    allItemsCollectedHint: 'هەموو کاڵاکان کۆکرانەوە — ئامادەیە بۆ ناردن بۆ شۆفێر!',
    collectAllHint: 'کاڵاکان هەڵبگرە و نیشانەیان بکە',
    emptyQueueTitle: 'هیچ داواکارییەکی چاوەڕوان نییە',
    emptyQueueBody: 'هەر کە کڕیارێک داواکاری بنێرێت ڕاستەوخۆ لێرە دەردەکەوێت.',
    emptyReadyTitle: 'هێشتا هیچ داواکارییەک ئامادە نەکراوە.',
    readyToast: 'داواکاری #{order} ئامادەکرا و شۆفێر ئاگادارکرایەوە!',
    startedToast: 'کۆکردنەوەی داواکاری #{order} دەستی پێکرد — کاتژمێر کاردەکات.',
    packedInLabel: 'کاتی ئامادەکردن',
    zeroPriceBadge: 'مۆدی کۆگا · بێ نرخ',
  },
  ar: {
    portalTitle: `مخزن ${APP_CONFIG.brandName}`,
    portalSubtitle: 'بوابة تجهيز وتجميع الطلبات',
    loginTitle: 'دخول موظف المخزن',
    loginSubtitle: 'أدخل اسم المستخدم وكلمة المرور لبدء تجميع وتجهيز طلبات العملاء.',
    usernameLabel: 'اسم المستخدم',
    passwordLabel: 'كلمة المرور',
    signInBtn: 'دخول بوابة المخزن',
    signingIn: 'جاري التحقق…',
    invalidCreds: 'اسم المستخدم أو كلمة المرور غير صحيحة أو الحساب غير مفعّل.',
    logout: 'خروج',
    statPackedToday: 'مجهّز اليوم',
    statAvgSpeed: 'متوسط السرعة',
    statWaitingQueue: 'قيد الانتظار',
    tabActive: 'الطلبات النشطة',
    tabReady: 'جاهز للسائق',
    statusWaiting: 'بانتظار التجهيز',
    statusPacking: 'جاري التجهيز',
    statusReady: 'جاهز للاستلام',
    itemsCountLabel: 'منتج',
    codePrefix: 'كود',
    tapToCollect: 'اضغط عند التجميع',
    collectedBadge: 'تم التجميع ✓',
    startOrderBtn: '1. بدء تجهيز الطلب',
    orderReadyBtn: '2. الطلب جاهز (تم)',
    allItemsCollectedHint: 'تم تجميع كل المنتجات — جاهز لإشعار السائق!',
    collectAllHint: 'اضغط على كل منتج بعد وضعه في السلة',
    emptyQueueTitle: 'لا توجد طلبات بانتظار التجهيز حالياً',
    emptyQueueBody: 'بمجرد إرسال أي طلب جديد من العميل سيظهر هنا فوراً.',
    emptyReadyTitle: 'لا توجد طلبات جاهزة للاستلام بعد.',
    readyToast: 'تم تجهيز الطلب #{order} وإشعار السائق للاستلام!',
    startedToast: 'بدأ تجهيز الطلب #{order} — مؤقت السرعة يعمل الآن.',
    packedInLabel: 'مدة التجهيز',
    zeroPriceBadge: 'وضع المخزن · بدون أسعار',
  },
  en: {
    portalTitle: `${APP_CONFIG.brandName} Warehouse`,
    portalSubtitle: 'Order Picking & Packing Portal',
    loginTitle: 'Warehouse Picker Sign-In',
    loginSubtitle:
      'Enter your employee username and password to start picking orders. Fast, photo-first, zero prices.',
    usernameLabel: 'Employee Username',
    passwordLabel: 'Password',
    signInBtn: 'Sign In to Warehouse',
    signingIn: 'Verifying employee…',
    invalidCreds: 'Invalid username or password, or your picker account is paused.',
    logout: 'Logout',
    statPackedToday: 'Packed Today',
    statAvgSpeed: 'Avg Speed',
    statWaitingQueue: 'Waiting Queue',
    tabActive: 'Picking Queue',
    tabReady: 'Ready / Packed',
    statusWaiting: 'Waiting',
    statusPacking: 'Packing Live',
    statusReady: 'Ready for Pickup',
    itemsCountLabel: 'items',
    codePrefix: 'CODE',
    tapToCollect: 'Tap to collect',
    collectedBadge: 'Collected ✓',
    startOrderBtn: '1. Start Order',
    orderReadyBtn: '2. Order Ready (Done)',
    allItemsCollectedHint: 'All items collected — tap to alert driver!',
    collectAllHint: 'Tap each item photo as you collect it',
    emptyQueueTitle: 'No waiting orders right now',
    emptyQueueBody: 'New customer orders appear here live the moment they are placed.',
    emptyReadyTitle: 'No orders marked Ready for Pickup yet.',
    readyToast: 'Order #{order} is packed and ready for pickup! Driver alerted.',
    startedToast: 'Started picking #{order} — live speed timer running.',
    packedInLabel: 'Packed in',
    zeroPriceBadge: 'Picker Mode · Zero Prices',
  },
};

function tsToMs(val: unknown): number {
  if (!val) return Date.now();
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number') return val;
  if (typeof val === 'object' && 'seconds' in (val as Record<string, unknown>)) {
    return Number((val as { seconds: number }).seconds) * 1000;
  }
  return Date.now();
}

function loadStoredWarehouseSession(): WarehouseSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(WAREHOUSE_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<WarehouseSession>;
    if (
      typeof parsed.staffId === 'string' &&
      typeof parsed.username === 'string' &&
      typeof parsed.name === 'string' &&
      typeof parsed.proofHash === 'string'
    ) {
      return {
        staffId: parsed.staffId,
        username: parsed.username,
        name: parsed.name,
        assignedZone: parsed.assignedZone || 'Main Warehouse',
        proofHash: parsed.proofHash,
        loggedInAtMs: Number(parsed.loggedInAtMs || Date.now()),
      };
    }
    return null;
  } catch {
    return null;
  }
}

export default function WarehouseApp() {
  const [language, setLanguage] = useState<Language>(() => loadCachedLanguage());
  const [session, setSession] = useState<WarehouseSession | null>(() =>
    loadStoredWarehouseSession()
  );
  const [sessionReady, setSessionReady] = useState(false);

  // Login form state
  const [usernameInput, setUsernameInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  // Live Firestore data (raw orders are immediately stripped through projectOrderForWarehouse)
  const [rawOrders, setRawOrders] = useState<OrderRecord[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [productLookup, setProductLookup] = useState<
    Record<string, Pick<Product, 'id' | 'itemCode' | 'sku' | 'imageUrl'>>
  >({});

  // UI state
  const [activeTab, setActiveTab] = useState<'active' | 'ready'>('active');
  const [localCollectedMap, setLocalCollectedMap] = useState<Record<string, string[]>>({});
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const copy = WAREHOUSE_COPY[language];
  const isRtl = language === 'ku' || language === 'ar';

  useEffect(() => {
    document.documentElement.dir = isRtl ? 'rtl' : 'ltr';
    document.documentElement.lang = language === 'ku' ? 'ckb' : language;
    saveCachedLanguage(language);
  }, [isRtl, language]);

  // 1-second live ticking clock for active packing timers
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Re-establish server-verified portalSessions/{uid} when returning with stored session
  useEffect(() => {
    let cancelled = false;
    async function verifyStored() {
      if (!session) {
        setSessionReady(true);
        return;
      }
      try {
        await establishPortalSession({
          role: 'warehouse',
          actorId: session.staffId,
          proofHash: session.proofHash,
        });
        if (!cancelled) setSessionReady(true);
      } catch {
        if (!cancelled) {
          try {
            window.localStorage.removeItem(WAREHOUSE_SESSION_STORAGE_KEY);
          } catch {
            // ignore
          }
          setSession(null);
          setSessionReady(true);
        }
      }
    }
    void verifyStored();
    return () => {
      cancelled = true;
    };
  }, [session]);

  // Fetch product photo + SKU lookup once logged in (zero prices stored!)
  useEffect(() => {
    if (!session || !sessionReady) return;
    let cancelled = false;
    async function loadProductVisuals() {
      try {
        const snap = await getDocs(collection(db, 'products'));
        if (cancelled) return;
        const map: Record<string, Pick<Product, 'id' | 'itemCode' | 'sku' | 'imageUrl'>> = {};
        snap.docs.forEach((docSnap) => {
          const d = docSnap.data();
          map[docSnap.id] = {
            id: docSnap.id,
            itemCode: typeof d.itemCode === 'string' ? d.itemCode : undefined,
            sku: typeof d.sku === 'string' ? d.sku : undefined,
            imageUrl: typeof d.imageUrl === 'string' ? d.imageUrl : '',
          };
        });
        setProductLookup(map);
      } catch {
        // non-fatal: itemsSnapshot already includes itemCode and imageUrl
      }
    }
    void loadProductVisuals();
    return () => {
      cancelled = true;
    };
  }, [session, sessionReady]);

  // Live Firestore orders subscription for Warehouse Portal
  useEffect(() => {
    if (!session || !sessionReady) return;
    setOrdersLoading(true);
    const q = query(
      collection(db, 'orders'),
      orderBy('createdAt', 'desc'),
      limit(120)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const mapped: OrderRecord[] = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            orderNumber: String(d.orderNumber || docSnap.id),
            userId: String(d.userId || ''),
            customerName: String(d.customerName || ''),
            phoneDisplay: '',
            phoneNormalized: '',
            addressText: '',
            buildingNotes: '',
            gps: null,
            googleMapsUrl: '',
            items: Array.isArray(d.items) ? d.items : [],
            subtotal: 0,
            totalSavings: 0,
            deliveryFee: 0,
            grandTotal: 0,
            status: d.status || 'New',
            packingStartedAtMs: d.packingStartedAt
              ? tsToMs(d.packingStartedAt)
              : undefined,
            packingCompletedAtMs: d.packingCompletedAt
              ? tsToMs(d.packingCompletedAt)
              : undefined,
            packingDurationSeconds:
              typeof d.packingDurationSeconds === 'number'
                ? d.packingDurationSeconds
                : undefined,
            packingDurationMinutes:
              typeof d.packingDurationMinutes === 'number'
                ? d.packingDurationMinutes
                : undefined,
            packedById: typeof d.packedById === 'string' ? d.packedById : undefined,
            packedByName: typeof d.packedByName === 'string' ? d.packedByName : undefined,
            collectedProductIds: Array.isArray(d.collectedProductIds)
              ? d.collectedProductIds.filter((x): x is string => typeof x === 'string')
              : [],
            createdAtMs: tsToMs(d.createdAt),
            updatedAtMs: tsToMs(d.updatedAt),
          };
        });
        setRawOrders(mapped);
        setOrdersLoading(false);
      },
      () => {
        setOrdersLoading(false);
      }
    );
    return () => unsub();
  }, [session, sessionReady]);

  // Project all orders strictly through ZERO-PRICE projection
  const projectedOrders: WarehouseOrderView[] = useMemo(
    () => rawOrders.map((order) => projectOrderForWarehouse(order, productLookup)),
    [rawOrders, productLookup]
  );

  const scorecard = useMemo(
    () =>
      session
        ? computeWarehouseEmployeeScorecard(rawOrders, session.staffId, nowMs)
        : {
            ordersPackedToday: 0,
            averagePackingSeconds: null,
            averagePackingFormatted: '--',
            waitingQueueCount: 0,
            packingActiveCount: 0,
            fastestPackingSeconds: null,
          },
    [rawOrders, session, nowMs]
  );

  // Active picking queue: Packing orders assigned to this picker first, then other Packing, then Waiting (FIFO oldest first!)
  const activePickingOrders = useMemo(() => {
    const active = projectedOrders.filter(
      (o) => isWarehouseWaitingStatus(o.status) || o.status === 'Packing'
    );
    return active.sort((a, b) => {
      const aMine = a.status === 'Packing' && a.packedById === session?.staffId ? 0 : 1;
      const bMine = b.status === 'Packing' && b.packedById === session?.staffId ? 0 : 1;
      if (aMine !== bMine) return aMine - bMine;
      const aPacking = a.status === 'Packing' ? 0 : 1;
      const bPacking = b.status === 'Packing' ? 0 : 1;
      if (aPacking !== bPacking) return aPacking - bPacking;
      return a.createdAtMs - b.createdAtMs;
    });
  }, [projectedOrders, session?.staffId]);

  const readyOrders = useMemo(
    () =>
      projectedOrders
        .filter((o) => o.status === 'Ready for Pickup' || Boolean(o.packingCompletedAtMs))
        .sort(
          (a, b) =>
            (b.packingCompletedAtMs ?? b.createdAtMs) -
            (a.packingCompletedAtMs ?? a.createdAtMs)
        )
        .slice(0, 30),
    [projectedOrders]
  );

  function showToast(message: string) {
    setToast(message);
    window.setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 3500);
  }

  async function handleLoginSubmit(e: FormEvent) {
    e.preventDefault();
    setLoginError(null);
    const cleanUser = normalizePortalUsername(usernameInput);
    const cleanPass = passwordInput.trim();
    if (!cleanUser || !cleanPass) {
      setLoginError(copy.invalidCreds);
      return;
    }

    setLoginBusy(true);
    try {
      const proofHash = await computePortalCredentialHash(
        WAREHOUSE_AUTH_SALT,
        cleanUser,
        cleanPass
      );

      // Server-enforced Firestore Security Rules verify proofHash against warehouseStaff/{cleanUser}
      // (or the built-in test account staff1/1234 if not yet seeded)
      await establishPortalSession({
        role: 'warehouse',
        actorId: cleanUser,
        proofHash,
      });

      let staffName =
        cleanUser === 'staff1' ? 'Karwan Picker' : cleanUser.toUpperCase();
      let assignedZone = 'Erbil Central Aisle';

      try {
        const staffSnap = await getDoc(doc(db, 'warehouseStaff', cleanUser));
        if (staffSnap.exists()) {
          const d = staffSnap.data();
          if (typeof d.name === 'string' && d.name.trim()) {
            staffName = d.name.trim();
          }
          if (typeof d.assignedZone === 'string' && d.assignedZone.trim()) {
            assignedZone = d.assignedZone.trim();
          }
        }
      } catch {
        // Fallback name for built-in test account before seeding
      }

      const nextSession: WarehouseSession = {
        staffId: cleanUser,
        username: cleanUser,
        name: staffName,
        assignedZone,
        proofHash,
        loggedInAtMs: Date.now(),
      };
      try {
        window.localStorage.setItem(
          WAREHOUSE_SESSION_STORAGE_KEY,
          JSON.stringify(nextSession)
        );
      } catch {
        // ignore storage errors
      }
      setSession(nextSession);
      setSessionReady(true);
    } catch {
      setLoginError(copy.invalidCreds);
    } finally {
      setLoginBusy(false);
    }
  }

  async function handleLogout() {
    try {
      window.localStorage.removeItem(WAREHOUSE_SESSION_STORAGE_KEY);
    } catch {
      // ignore
    }
    await clearPortalSession().catch(() => undefined);
    setSession(null);
    setRawOrders([]);
    setUsernameInput('');
    setPasswordInput('');
  }

  function getCollectedIds(order: WarehouseOrderView): string[] {
    return localCollectedMap[order.id] ?? order.collectedProductIds;
  }

  async function handleToggleItemCollected(
    order: WarehouseOrderView,
    productKey: string
  ) {
    const current = getCollectedIds(order);
    const exists = current.includes(productKey);
    const next = exists
      ? current.filter((id) => id !== productKey)
      : [...current, productKey];

    setLocalCollectedMap((prev) => ({ ...prev, [order.id]: next }));

    if (order.status === 'Packing') {
      try {
        await updateDoc(doc(db, 'orders', order.id), {
          collectedProductIds: next,
          updatedAt: serverTimestamp(),
        });
      } catch {
        // local state remains responsive
      }
    }
  }

  async function handleStartOrder(order: WarehouseOrderView) {
    if (!session) return;
    setBusyOrderId(order.id);
    try {
      await updateDoc(doc(db, 'orders', order.id), {
        status: 'Packing',
        packingStartedAt: serverTimestamp(),
        packedById: session.staffId,
        packedByName: session.name,
        collectedProductIds: getCollectedIds(order),
        updatedAt: serverTimestamp(),
      });
      showToast(copy.startedToast.replace('{order}', order.orderNumber));
    } catch (err) {
      console.error('Failed to start order packing:', err);
    } finally {
      setBusyOrderId(null);
    }
  }

  async function handleMarkOrderReady(order: WarehouseOrderView) {
    if (!session) return;
    setBusyOrderId(order.id);
    try {
      const startedMs = order.packingStartedAtMs ?? Date.now() - 5000;
      const durationSeconds = Math.max(1, Math.round((Date.now() - startedMs) / 1000));
      const durationMinutes = Math.round((durationSeconds / 60) * 10) / 10;

      const allItemKeys = order.items.map((item, idx) => `${item.productId}__${idx}`);
      const collected = getCollectedIds(order);
      const finalCollected = collected.length > 0 ? collected : allItemKeys;

      await updateDoc(doc(db, 'orders', order.id), {
        status: 'Ready for Pickup',
        packingCompletedAt: serverTimestamp(),
        packingDurationSeconds: durationSeconds,
        packingDurationMinutes: durationMinutes,
        packedById: session.staffId,
        packedByName: session.name,
        collectedProductIds: finalCollected,
        updatedAt: serverTimestamp(),
      });

      // Best-effort update of warehouseStaff counters for Admin speed dashboard
      try {
        const staffRef = doc(db, 'warehouseStaff', session.staffId);
        const staffSnap = await getDoc(staffRef);
        if (staffSnap.exists()) {
          const d = staffSnap.data();
          const prevCount = Number(d.ordersPackedCount || 0);
          const prevTotal = Number(d.totalPackingSeconds || 0);
          const prevFastest =
            typeof d.fastestPackingSeconds === 'number' && d.fastestPackingSeconds > 0
              ? d.fastestPackingSeconds
              : null;
          await updateDoc(staffRef, {
            ordersPackedCount: prevCount + 1,
            totalPackingSeconds: prevTotal + durationSeconds,
            fastestPackingSeconds:
              prevFastest === null
                ? durationSeconds
                : Math.min(prevFastest, durationSeconds),
            updatedAt: serverTimestamp(),
          });
        }
      } catch {
        // Admin speed table also computes live aggregates directly from orders!
      }

      // Trigger OneSignal driver notification (non-blocking)
      void sendWarehouseOrderReadyDriverPush({
        orderNumber: order.orderNumber,
        itemCount: order.totalUnits,
        packerName: session.name,
        lang: language,
        brandName: APP_CONFIG.brandName,
      });

      showToast(copy.readyToast.replace('{order}', order.orderNumber));
    } catch (err) {
      console.error('Failed to mark order ready:', err);
    } finally {
      setBusyOrderId(null);
    }
  }

  function getLocalizedItemName(item: WarehouseOrderView['items'][number]): string {
    if (language === 'ku') return item.nameKu || item.nameEn;
    if (language === 'ar') return item.nameAr || item.nameEn;
    return item.nameEn || item.nameKu;
  }

  // --- LOGIN VIEW ---
  if (!session) {
    return (
      <div
        dir={isRtl ? 'rtl' : 'ltr'}
        data-testid="warehouse-login-screen"
        className="flex min-h-screen flex-col items-center justify-center bg-slate-950 px-4 py-8 text-white"
      >
        <div className="w-full max-w-md rounded-3xl border border-slate-800 bg-slate-900 p-6 shadow-2xl sm:p-8">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-3 py-1 text-xs font-extrabold text-amber-300 ring-1 ring-amber-500/30">
              <Package className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{copy.zeroPriceBadge}</span>
            </span>
            <div className="flex items-center gap-1 rounded-xl bg-slate-800 p-1 text-xs font-bold">
              {(['ku', 'ar', 'en'] as Language[]).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setLanguage(code)}
                  className={`rounded-lg px-2 py-1 ${
                    language === code
                      ? 'bg-emerald-500 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {code === 'ku' ? 'کوردی' : code === 'ar' ? 'العربية' : 'EN'}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-5 flex items-center gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-500 text-slate-950 shadow-lg">
              <PackageCheck className="h-6 w-6" aria-hidden="true" />
            </div>
            <div>
              <h1 className="font-display text-xl font-black text-white">
                {copy.loginTitle}
              </h1>
              <p className="mt-0.5 text-xs font-medium text-slate-400">
                {copy.loginSubtitle}
              </p>
            </div>
          </div>

          {loginError && (
            <div
              role="alert"
              data-testid="warehouse-login-error"
              className="mt-5 flex items-start gap-2 rounded-2xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-3 text-xs font-bold text-rose-200"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
              <span>{loginError}</span>
            </div>
          )}

          <form onSubmit={handleLoginSubmit} className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="warehouse-username"
                className="block text-xs font-extrabold uppercase tracking-wider text-slate-400"
              >
                {copy.usernameLabel}
              </label>
              <input
                id="warehouse-username"
                data-testid="warehouse-username-input"
                type="text"
                dir="ltr"
                required
                autoComplete="username"
                value={usernameInput}
                onChange={(e) => setUsernameInput(e.target.value)}
                placeholder="staff1"
                className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-800 px-4 py-3.5 text-base font-bold text-white placeholder-slate-500 focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-400/20"
              />
            </div>

            <div>
              <label
                htmlFor="warehouse-password"
                className="block text-xs font-extrabold uppercase tracking-wider text-slate-400"
              >
                {copy.passwordLabel}
              </label>
              <div className="relative mt-1.5">
                <input
                  id="warehouse-password"
                  data-testid="warehouse-password-input"
                  type={showPassword ? 'text' : 'password'}
                  dir="ltr"
                  required
                  autoComplete="current-password"
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="1234"
                  className="w-full rounded-xl border border-slate-700 bg-slate-800 px-4 py-3.5 pe-12 text-base font-bold text-white placeholder-slate-500 focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-400/20"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute inset-y-0 end-2 flex items-center px-2 text-slate-400 hover:text-white"
                >
                  {showPassword ? (
                    <EyeOff className="h-5 w-5" aria-hidden="true" />
                  ) : (
                    <Eye className="h-5 w-5" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loginBusy}
              data-testid="warehouse-login-submit"
              className="flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-5 text-base font-black text-slate-950 shadow-lg transition-all hover:bg-emerald-400 active:scale-[0.98] disabled:opacity-60"
            >
              {loginBusy ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                  <span>{copy.signingIn}</span>
                </>
              ) : (
                <>
                  <PackageCheck className="h-5 w-5" aria-hidden="true" />
                  <span>{copy.signInBtn}</span>
                </>
              )}
            </button>
          </form>
        </div>
      </div>
    );
  }

  // --- MAIN WAREHOUSE PICKER PORTAL (ZERO PRICES ANYWHERE) ---
  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      data-testid="warehouse-portal-workspace"
      className="min-h-screen bg-[#F3F5F4] pb-16 text-slate-900"
    >
      {/* Top Sticky Picker Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-slate-900 text-white shadow-sm">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-2 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500 text-slate-950">
              <PackageCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-display text-base font-black tracking-tight text-white">
                  {copy.portalTitle}
                </h1>
                <span className="rounded-md bg-amber-400/20 px-2 py-0.5 text-[10px] font-extrabold text-amber-300">
                  {copy.zeroPriceBadge}
                </span>
              </div>
              <p className="text-xs font-semibold text-slate-300">
                {session.name} · <span className="text-emerald-300">{session.assignedZone}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-0.5 rounded-xl bg-slate-800 p-1 text-[11px] font-bold">
              {(['ku', 'ar', 'en'] as Language[]).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setLanguage(code)}
                  className={`rounded-lg px-2 py-1 transition-colors ${
                    language === code
                      ? 'bg-emerald-500 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {code === 'ku' ? 'کوردی' : code === 'ar' ? 'العربية' : 'EN'}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => void handleLogout()}
              data-testid="warehouse-logout-btn"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/15 px-3 text-xs font-extrabold text-rose-200 hover:bg-rose-500/25"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{copy.logout}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-3.5 pt-4 sm:px-5">
        {/* Live Toast Banner */}
        {toast && (
          <div
            role="status"
            data-testid="warehouse-toast"
            className="mb-4 flex items-center gap-2 rounded-2xl border border-emerald-300 bg-emerald-600 px-4 py-3 text-sm font-extrabold text-white shadow-md"
          >
            <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>{toast}</span>
          </div>
        )}

        {/* Top Live 3-Stat Employee Speed Scorecard */}
        <section
          data-testid="warehouse-speed-scorecard"
          className="grid grid-cols-3 gap-2.5 sm:gap-3.5"
        >
          <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs">
            <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-slate-500">
              <PackageCheck className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
              <span className="truncate">{copy.statPackedToday}</span>
            </div>
            <p
              data-testid="scorecard-packed-today"
              className="mt-1.5 font-display text-2xl font-black text-slate-900 tabular-nums sm:text-3xl"
            >
              {scorecard.ordersPackedToday}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs">
            <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-slate-500">
              <Timer className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
              <span className="truncate">{copy.statAvgSpeed}</span>
            </div>
            <p
              data-testid="scorecard-avg-speed"
              className="mt-1.5 font-display text-xl font-black text-emerald-700 tabular-nums sm:text-2xl"
              dir="ltr"
            >
              {(scorecard.averagePackingSeconds ?? 0) > 0
                ? formatPackingDuration(scorecard.averagePackingSeconds)
                : '—'}
            </p>
          </div>

          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3.5 shadow-2xs">
            <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-amber-800">
              <Clock className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
              <span className="truncate">{copy.statWaitingQueue}</span>
            </div>
            <p
              data-testid="scorecard-waiting-queue"
              className="mt-1.5 font-display text-2xl font-black text-amber-900 tabular-nums sm:text-3xl"
            >
              {scorecard.waitingQueueCount}
            </p>
          </div>
        </section>

        {/* Queue / Ready Tabs */}
        <div className="mt-4 flex items-center gap-2 rounded-2xl bg-slate-200/75 p-1">
          <button
            type="button"
            onClick={() => setActiveTab('active')}
            data-testid="warehouse-tab-active"
            className={`flex-1 rounded-xl py-2.5 text-sm font-black transition-all ${
              activeTab === 'active'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {copy.tabActive} ({activePickingOrders.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('ready')}
            data-testid="warehouse-tab-ready"
            className={`flex-1 rounded-xl py-2.5 text-sm font-black transition-all ${
              activeTab === 'ready'
                ? 'bg-white text-emerald-800 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {copy.tabReady} ({readyOrders.length})
          </button>
        </div>

        {/* Orders Stream */}
        {ordersLoading ? (
          <div className="mt-6 flex flex-col items-center justify-center gap-2 rounded-3xl bg-white py-14 text-sm font-bold text-slate-500">
            <RefreshCw className="h-6 w-6 animate-spin text-emerald-600" aria-hidden="true" />
            <span>Loading live warehouse queue…</span>
          </div>
        ) : activeTab === 'active' ? (
          activePickingOrders.length === 0 ? (
            <div className="mt-6 rounded-3xl border border-slate-200 bg-white px-6 py-14 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
                <PackageCheck className="h-7 w-7" aria-hidden="true" />
              </div>
              <h2 className="mt-3 font-display text-lg font-black text-slate-900">
                {copy.emptyQueueTitle}
              </h2>
              <p className="mt-1 text-sm font-medium text-slate-500">
                {copy.emptyQueueBody}
              </p>
            </div>
          ) : (
            <div className="mt-4 space-y-4">
              {activePickingOrders.map((order) => {
                const isPacking = order.status === 'Packing';
                const collectedIds = getCollectedIds(order);
                const collectedCount = order.items.filter((item, idx) =>
                  collectedIds.includes(`${item.productId}__${idx}`)
                ).length;
                const allCollected =
                  order.items.length > 0 && collectedCount === order.items.length;
                const isBusy = busyOrderId === order.id;

                return (
                  <article
                    key={order.id}
                    data-testid={`warehouse-order-card-${order.id}`}
                    className={`overflow-hidden rounded-3xl border-2 bg-white shadow-sm transition-all ${
                      isPacking ? 'border-emerald-500 shadow-emerald-100' : 'border-slate-200'
                    }`}
                  >
                    {/* Card Header: Giant Order Code + Relative Time + Live Timer (ZERO PRICES) */}
                    <div
                      className={`flex flex-wrap items-center justify-between gap-2 px-4 py-3.5 ${
                        isPacking ? 'bg-emerald-50/90' : 'bg-slate-50'
                      }`}
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span
                            dir="ltr"
                            className="font-display text-2xl font-black tracking-tight text-slate-950"
                          >
                            #{order.orderNumber}
                          </span>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-extrabold ${
                              isPacking
                                ? 'bg-emerald-600 text-white'
                                : 'bg-amber-200 text-amber-950'
                            }`}
                          >
                            {isPacking ? copy.statusPacking : copy.statusWaiting}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs font-bold text-slate-500">
                          {formatRelativeOrderTime(order.createdAtMs, nowMs, language)} ·{' '}
                          <span className="text-slate-900">
                            {order.totalUnits} {copy.itemsCountLabel}
                          </span>{' '}
                          ({collectedCount}/{order.items.length})
                        </p>
                      </div>

                      {isPacking && (
                        <div
                          dir="ltr"
                          data-testid={`warehouse-live-timer-${order.id}`}
                          className="inline-flex items-center gap-1.5 rounded-2xl bg-slate-900 px-3.5 py-2 font-mono text-base font-black text-emerald-400 shadow-xs tabular-nums"
                        >
                          <Timer className="h-4 w-4 animate-pulse" aria-hidden="true" />
                          <span>{formatElapsedTimer(order.packingStartedAtMs, nowMs)}</span>
                        </div>
                      )}
                    </div>

                    {/* Big-Photo SKU Item Picking Checklist Grid (ZERO PRICES) */}
                    <div className="divide-y divide-slate-100 p-3 sm:grid sm:grid-cols-2 sm:gap-2.5 sm:divide-y-0">
                      {order.items.map((item, idx) => {
                        const itemKey = `${item.productId}__${idx}`;
                        const isChecked = collectedIds.includes(itemKey);
                        const itemName = getLocalizedItemName(item);

                        return (
                          <button
                            key={itemKey}
                            type="button"
                            onClick={() => void handleToggleItemCollected(order, itemKey)}
                            data-testid={`pick-item-${order.id}-${idx}`}
                            className={`flex w-full items-center gap-3 rounded-2xl border-2 p-2.5 text-start transition-all active:scale-[0.99] ${
                              isChecked
                                ? 'border-emerald-400 bg-emerald-50/70'
                                : 'border-slate-100 bg-white hover:border-slate-300'
                            }`}
                          >
                            {/* Big Item Photo (w-20 h-20) */}
                            <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                              {item.imageUrl ? (
                                <img
                                  src={item.imageUrl}
                                  alt={itemName}
                                  loading="lazy"
                                  className={`h-full w-full object-contain p-1 transition-opacity ${
                                    isChecked ? 'opacity-50' : 'opacity-100'
                                  }`}
                                />
                              ) : (
                                <div className="flex h-full w-full items-center justify-center text-slate-300">
                                  <Package className="h-8 w-8" aria-hidden="true" />
                                </div>
                              )}
                              {isChecked && (
                                <div className="absolute inset-0 flex items-center justify-center bg-emerald-600/35">
                                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-600 text-white shadow-md">
                                    <Check className="h-5 w-5 stroke-[3]" aria-hidden="true" />
                                  </span>
                                </div>
                              )}
                            </div>

                            {/* SKU Badge + Localized Name + Pack Size */}
                            <div className="min-w-0 flex-1">
                              <span
                                dir="ltr"
                                className="inline-block rounded-md bg-slate-900 px-2 py-0.5 font-mono text-[11px] font-black tracking-wide text-amber-300"
                              >
                                {copy.codePrefix}: {item.itemCode}
                              </span>
                              <p
                                className={`mt-1 line-clamp-2 text-sm font-black leading-snug ${
                                  isChecked
                                    ? 'text-slate-400 line-through'
                                    : 'text-slate-900'
                                }`}
                              >
                                {itemName}
                              </p>
                              <p className="mt-0.5 text-xs font-bold text-slate-500">
                                {item.size}
                                {item.selectedOptionLabel
                                  ? ` · ${item.selectedOptionLabel}`
                                  : ''}
                              </p>
                              {item.kitchenNote && (
                                <p className="mt-0.5 text-[11px] font-bold text-amber-700">
                                  {item.kitchenNote}
                                </p>
                              )}
                            </div>

                            {/* Giant Quantity Badge + Check Indicator */}
                            <div className="flex shrink-0 flex-col items-end gap-1.5">
                              <span
                                dir="ltr"
                                className={`flex h-11 min-w-[46px] items-center justify-center rounded-xl px-2 font-display text-lg font-black tabular-nums ${
                                  isChecked
                                    ? 'bg-emerald-600 text-white'
                                    : 'bg-amber-100 text-amber-950 ring-1 ring-amber-300'
                                }`}
                              >
                                x{item.quantity}
                              </span>
                              <span className="text-[10px] font-extrabold text-emerald-700">
                                {isChecked ? copy.collectedBadge : copy.tapToCollect}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {/* 2 Big Speed-Tracking Action Buttons */}
                    <div className="border-t border-slate-100 bg-slate-50/70 p-3.5">
                      {!isPacking ? (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleStartOrder(order)}
                          data-testid={`warehouse-start-btn-${order.id}`}
                          className="flex min-h-[56px] w-full items-center justify-center gap-2.5 rounded-2xl bg-slate-900 px-5 text-base font-black text-white shadow-md transition-all hover:bg-slate-800 active:scale-[0.98] disabled:opacity-60"
                        >
                          {isBusy ? (
                            <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                          ) : (
                            <Play className="h-5 w-5 fill-current" aria-hidden="true" />
                          )}
                          <span>{copy.startOrderBtn}</span>
                        </button>
                      ) : (
                        <div className="space-y-2">
                          <p
                            className={`text-center text-xs font-extrabold ${
                              allCollected ? 'text-emerald-700' : 'text-slate-500'
                            }`}
                          >
                            {allCollected
                              ? copy.allItemsCollectedHint
                              : copy.collectAllHint}
                          </p>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleMarkOrderReady(order)}
                            data-testid={`warehouse-ready-btn-${order.id}`}
                            className={`flex min-h-[56px] w-full items-center justify-center gap-2.5 rounded-2xl px-5 text-base font-black text-white shadow-lg transition-all active:scale-[0.98] disabled:opacity-60 ${
                              allCollected
                                ? 'bg-emerald-600 ring-4 ring-emerald-200 hover:bg-emerald-700'
                                : 'bg-emerald-600/90 hover:bg-emerald-700'
                            }`}
                          >
                            {isBusy ? (
                              <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                            ) : (
                              <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                            )}
                            <span>{copy.orderReadyBtn}</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )
        ) : readyOrders.length === 0 ? (
          <div className="mt-6 rounded-3xl border border-slate-200 bg-white px-6 py-12 text-center text-sm font-bold text-slate-500">
            {copy.emptyReadyTitle}
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            {readyOrders.map((order) => (
              <div
                key={order.id}
                data-testid={`warehouse-ready-card-${order.id}`}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-white p-4 shadow-2xs"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span dir="ltr" className="font-display text-lg font-black text-slate-900">
                      #{order.orderNumber}
                    </span>
                    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-extrabold text-emerald-800">
                      {copy.statusReady}
                    </span>
                  </div>
                  <p className="mt-1 text-xs font-semibold text-slate-500">
                    {order.totalUnits} {copy.itemsCountLabel}
                    {order.packedByName ? ` · ${order.packedByName}` : ''}
                  </p>
                </div>
                {typeof order.packingDurationSeconds === 'number' &&
                  order.packingDurationSeconds > 0 && (
                    <div className="rounded-xl bg-emerald-50 px-3 py-1.5 text-end">
                      <p className="text-[10px] font-bold uppercase text-emerald-700">
                        {copy.packedInLabel}
                      </p>
                      <p
                        dir="ltr"
                        className="font-display text-sm font-black text-emerald-900 tabular-nums"
                      >
                        {formatPackingDuration(order.packingDurationSeconds)}
                      </p>
                    </div>
                  )}
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
