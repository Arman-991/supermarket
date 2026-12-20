import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  CreditCard,
  Crown,
  Eye,
  EyeOff,
  Gift,
  Loader2,
  LogOut,
  Package,
  PackageCheck,
  RefreshCw,
  Timer,
  Zap,
} from 'lucide-react';
import {
  Timestamp,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import { OrderPickingDrawer } from '../components/warehouse/OrderPickingDrawer';
import { TactileMuteSwitch } from '../components/ui/TactileControls';
import { useStoreConfig } from '../context/StoreConfigContext';
import { APP_CONFIG } from '../config/appConfig';
import { SEED_PRODUCTS } from '../data/erbilSeedData';
import {
  OperationType,
  auth,
  buildFirestoreErrorInfo,
  db,
} from '../lib/firebase';
import {
  clearPortalSession,
  establishPortalSession,
  loadCachedLanguage,
  saveCachedLanguage,
} from '../services/firestoreService';
import { syncOrderPartnerInventory } from '../services/partnerFirestoreService';
import type { Language, OrderRecord } from '../types/grocery';
import {
  WAREHOUSE_AUTH_SALT,
  WAREHOUSE_SESSION_STORAGE_KEY,
  computePortalCredentialHash,
  normalizePortalUsername,
} from '../utils/ownerAuthLogic';
import {
  DEFAULT_WAREHOUSE_LATE_MINUTES,
  computeOrderElapsedSeconds,
  computeWarehouseEmployeeScorecard,
  formatOrderStopwatch,
  formatPackingDuration,
  formatRelativeOrderTime,
  getLocalDateKey,
  isOrderActiveInWarehouse,
  isOrderVisibleOnWarehouseToday,
  isWarehouseDoneStatus,
  isWarehouseWaitingStatus,
  isWarehouseOrderLate,
  projectOrderForWarehouse,
  sortWarehouseDailyOrders,
  type WarehouseOrderView,
  type WarehouseProductVisualEntry,
} from '../utils/warehouseLogic';

interface WarehouseSession {
  staffId: string;
  username: string;
  name: string;
  assignedZone: string;
  proofHash: string;
  loggedInAtMs: number;
}

type QueueFilterMode = 'all' | 'active' | 'done';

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
    filterAllToday: string;
    filterActive: string;
    filterDone: string;
    openItemsLabel: string;
    viewItemsLabel: string;
    statusWaiting: string;
    statusPacking: string;
    statusReady: string;
    lateWarningBadge: string;
    doneInPrefix: string;
    itemsCountLabel: string;
    collectedCountLabel: string;
    emptyTodayTitle: string;
    emptyTodayBody: string;
    emptyFilterBody: string;
    readyToast: string;
    startedToast: string;
    zeroPriceBadge: string;
    todayHeaderPrefix: string;
    doneSectionLabel: string;
    activeSectionLabel: string;
    priorityPickBadge: string;
    mysteryGiftBadge: string;
  }
> = {
  ku: {
    portalTitle: `کۆگای ${APP_CONFIG.brandName}`,
    portalSubtitle: 'پۆرتاڵی کۆکردنەوە و ئامادەکردنی داواکاری',
    loginTitle: 'چوونەژوورەوەی کارمەندی کۆگا',
    loginSubtitle:
      'ناوی بەکارهێنەر و وشەی نهێنی کۆگاکەت بنووسە بۆ دەستپێکردنی کۆکردنەوەی داواکارییەکان.',
    usernameLabel: 'ناوی بەکارهێنەر',
    passwordLabel: 'وشەی نهێنی',
    signInBtn: 'چوونەژوورەوە بۆ کۆگا',
    signingIn: 'پشکنینی هەژمار…',
    invalidCreds:
      'ناوی بەکارهێنەر یان وشەی نهێنی هەڵەیە، یان هەژمارەکە ناچالاکە.',
    logout: 'چوونەدەرەوە',
    statPackedToday: 'ئەمڕۆ ئامادەکراو',
    statAvgSpeed: 'تێکڕای خێرایی',
    statWaitingQueue: 'چاوەڕوانی کۆگا',
    filterAllToday: 'هەموو داواکارییەکانی ئەمڕۆ',
    filterActive: 'چالاک',
    filterDone: 'تەواوبوو ✓',
    openItemsLabel: 'کردنەوەی کاڵاکان',
    viewItemsLabel: 'بینینی کاڵاکان',
    statusWaiting: 'چاوەڕوانە',
    statusPacking: 'لە کۆکردنەوەدایە',
    statusReady: 'ئامادەیە بۆ شۆفێر',
    lateWarningBadge: 'LATE • دواکەوتوو',
    doneInPrefix: 'تەواوبوو لە',
    itemsCountLabel: 'کاڵا',
    collectedCountLabel: 'کۆکراوە',
    emptyTodayTitle: 'هیچ داواکارییەک بۆ ئەمڕۆ نییە',
    emptyTodayBody:
      'هەر کە کڕیارێک داواکاری بنێرێت ڕاستەوخۆ لێرە دەردەکەوێت.',
    emptyFilterBody: 'هیچ داواکارییەک لەم بەشەدا نییە.',
    readyToast: 'داواکاری #{order} ئامادەکرا و شۆفێر ئاگادارکرایەوە!',
    startedToast: 'کۆکردنەوەی داواکاری #{order} دەستی پێکرد.',
    zeroPriceBadge: 'مۆدی کۆگا · بێ نرخ',
    todayHeaderPrefix: 'داواکارییەکانی ئەمڕۆ',
    doneSectionLabel: 'تەواوبووەکان (ئەمڕۆ)',
    activeSectionLabel: 'داواکاری چالاک',
    priorityPickBadge: '30-MIN PICK · ئەولەویەتی Gold/VIP',
    mysteryGiftBadge: 'MYSTERY GIFT · دیاری نهێنی VIP',
  },
  ar: {
    portalTitle: `مخزن ${APP_CONFIG.brandName}`,
    portalSubtitle: 'بوابة تجهيز وتجميع الطلبات',
    loginTitle: 'دخول موظف المخزن',
    loginSubtitle:
      'أدخل اسم المستخدم وكلمة المرور لبدء تجميع وتجهيز طلبات العملاء.',
    usernameLabel: 'اسم المستخدم',
    passwordLabel: 'كلمة المرور',
    signInBtn: 'دخول بوابة المخزن',
    signingIn: 'جاري التحقق…',
    invalidCreds:
      'اسم المستخدم أو كلمة المرور غير صحيحة أو الحساب غير مفعّل.',
    logout: 'خروج',
    statPackedToday: 'مجهّز اليوم',
    statAvgSpeed: 'متوسط السرعة',
    statWaitingQueue: 'قيد الانتظار',
    filterAllToday: 'جميع طلبات اليوم',
    filterActive: 'نشط',
    filterDone: 'مكتمل ✓',
    openItemsLabel: 'فتح المنتجات',
    viewItemsLabel: 'عرض المنتجات',
    statusWaiting: 'بانتظار التجهيز',
    statusPacking: 'جاري التجهيز',
    statusReady: 'جاهز للسائق',
    lateWarningBadge: 'LATE • متأخر',
    doneInPrefix: 'تم خلال',
    itemsCountLabel: 'منتج',
    collectedCountLabel: 'تم تجميعه',
    emptyTodayTitle: 'لا توجد طلبات لليوم حالياً',
    emptyTodayBody: 'بمجرد إرسال أي طلب جديد من العميل سيظهر هنا فوراً.',
    emptyFilterBody: 'لا توجد طلبات في هذا التصنيف حالياً.',
    readyToast: 'تم تجهيز الطلب #{order} وإشعار السائق للاستلام!',
    startedToast: 'بدأ تجهيز الطلب #{order}.',
    zeroPriceBadge: 'وضع المخزن · بدون أسعار',
    todayHeaderPrefix: 'طلبات اليوم',
    doneSectionLabel: 'مكتملة اليوم',
    activeSectionLabel: 'الطلبات النشطة',
    priorityPickBadge: '30-MIN PICK · أولوية Gold/VIP',
    mysteryGiftBadge: 'MYSTERY GIFT · هدية مفاجأة VIP',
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
    invalidCreds:
      'Invalid username or password, or your picker account is paused.',
    logout: 'Logout',
    statPackedToday: 'Packed Today',
    statAvgSpeed: 'Avg Speed',
    statWaitingQueue: 'Waiting Queue',
    filterAllToday: "Today's Orders",
    filterActive: 'Active',
    filterDone: 'Done ✓',
    openItemsLabel: 'Open Items',
    viewItemsLabel: 'View Items',
    statusWaiting: 'Waiting',
    statusPacking: 'Packing',
    statusReady: 'Ready for Pickup',
    lateWarningBadge: 'LATE • دواکەوتوو',
    doneInPrefix: 'Done in',
    itemsCountLabel: 'items',
    collectedCountLabel: 'collected',
    emptyTodayTitle: 'Clean slate for today',
    emptyTodayBody:
      'New customer orders appear here live the moment they are placed.',
    emptyFilterBody: 'No orders in this filter right now.',
    readyToast: 'Order #{order} is packed and ready for pickup! Driver alerted.',
    startedToast: 'Started picking #{order}.',
    zeroPriceBadge: 'Picker Mode · Zero Prices',
    todayHeaderPrefix: "Today's Queue",
    doneSectionLabel: 'Completed Today',
    activeSectionLabel: 'Active Queue',
    priorityPickBadge: '30-MIN PICK',
    mysteryGiftBadge: 'MYSTERY GIFT',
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

function playLateOrderChime(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(660, now);
    osc1.frequency.setValueAtTime(520, now + 0.14);
    gain1.gain.setValueAtTime(0.001, now);
    gain1.gain.exponentialRampToValueAtTime(0.16, now + 0.02);
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    osc1.connect(gain1);
    gain1.connect(ctx.destination);
    osc1.start(now);
    osc1.stop(now + 0.36);

    window.setTimeout(() => {
      void ctx.close().catch(() => undefined);
    }, 500);
  } catch {
    // Web Audio may be blocked until first user gesture
  }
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

function buildSeedVisualLookup(): Record<string, WarehouseProductVisualEntry> {
  const map: Record<string, WarehouseProductVisualEntry> = {};
  for (const p of SEED_PRODUCTS) {
    map[p.id] = {
      id: p.id,
      itemCode: p.itemCode,
      sku: p.sku,
      imageUrl: p.imageUrl || '',
      nameKu: p.nameKu,
      nameAr: p.nameAr,
      nameEn: p.nameEn,
    };
  }
  return map;
}

export default function WarehouseApp() {
  const { storeConfig } = useStoreConfig();
  const [language, setLanguage] = useState<Language>(() => loadCachedLanguage());
  const [chimeMuted, setChimeMuted] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('suppermart_warehouse_chime_muted') === '1';
    } catch {
      return false;
    }
  });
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
    Record<string, WarehouseProductVisualEntry>
  >(() => buildSeedVisualLookup());
  const [lateMinutes, setLateMinutes] = useState<number>(
    storeConfig.warehouseLateMinutes || DEFAULT_WAREHOUSE_LATE_MINUTES
  );

  useEffect(() => {
    if (storeConfig.warehouseLateMinutes >= 1) {
      setLateMinutes(storeConfig.warehouseLateMinutes);
    }
  }, [storeConfig.warehouseLateMinutes]);

  // UI state
  const [filterMode, setFilterMode] = useState<QueueFilterMode>('all');
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [localCollectedMap, setLocalCollectedMap] = useState<
    Record<string, string[]>
  >({});
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const alertedLateOrderIdsRef = useRef<Set<string>>(new Set());

  const copy = WAREHOUSE_COPY[language];
  const isRtl = language === 'ku' || language === 'ar';

  useEffect(() => {
    document.documentElement.dir = isRtl ? 'rtl' : 'ltr';
    document.documentElement.lang = language === 'ku' ? 'ckb' : language;
    saveCachedLanguage(language);
  }, [isRtl, language]);

  // 1-second live ticking clock for order stopwatches & midnight auto-clean rollover
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  async function ensureWarehouseWriteAccess(forceReestablish = false): Promise<boolean> {
    if (!session) return false;
    try {
      if (typeof auth.authStateReady === 'function') {
        await auth.authStateReady();
      }
    } catch {
      // continue
    }

    const currentUser = auth.currentUser;
    const currentUid = currentUser?.uid;
    if (currentUid && !forceReestablish) {
      try {
        const existingPortal = await getDoc(
          doc(db, 'portalSessions', currentUid)
        );
        const pd = existingPortal.exists() ? existingPortal.data() : null;
        if (
          (pd?.role === 'owner' || pd?.role === 'warehouse') &&
          typeof pd?.expiresAtMs === 'number' &&
          pd.expiresAtMs > Date.now() + 60_000
        ) {
          return true;
        }
      } catch {
        // fall through to establish warehouse session
      }
    }

    try {
      await establishPortalSession({
        role: 'warehouse',
        actorId: session.staffId,
        proofHash: session.proofHash,
      });
      return true;
    } catch (err) {
      // If signed in as a verified Google Owner, allow proceeding directly via isOwner() rules
      if (currentUser && !currentUser.isAnonymous && currentUser.emailVerified) {
        return true;
      }
      throw err;
    }
  }

  // Re-establish server-verified portalSessions/{uid} when returning with stored session
  useEffect(() => {
    let cancelled = false;
    async function verifyStored() {
      if (!session) {
        setSessionReady(true);
        return;
      }
      try {
        await ensureWarehouseWriteAccess(false);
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

  // Fetch live product photos + SKUs + names (ZERO prices) and optional warehouseLateMinutes setting
  useEffect(() => {
    if (!session || !sessionReady) return;
    let cancelled = false;
    async function loadCatalogVisualsAndConfig() {
      try {
        const [productsSnap, storeSnap] = await Promise.all([
          getDocs(collection(db, 'products')),
          getDoc(doc(db, 'settings', 'store')).catch(() => null),
        ]);
        if (cancelled) return;

        const map = buildSeedVisualLookup();
        productsSnap.docs.forEach((docSnap) => {
          const d = docSnap.data();
          map[docSnap.id] = {
            id: docSnap.id,
            itemCode: typeof d.itemCode === 'string' ? d.itemCode : undefined,
            sku: typeof d.sku === 'string' ? d.sku : undefined,
            imageUrl: typeof d.imageUrl === 'string' ? d.imageUrl : '',
            nameKu: typeof d.nameKu === 'string' ? d.nameKu : undefined,
            nameAr: typeof d.nameAr === 'string' ? d.nameAr : undefined,
            nameEn: typeof d.nameEn === 'string' ? d.nameEn : undefined,
          };
        });
        setProductLookup(map);

        if (storeSnap?.exists()) {
          const storeData = storeSnap.data();
          const configuredLate = Number(storeData.warehouseLateMinutes);
          if (Number.isFinite(configuredLate) && configuredLate >= 1) {
            setLateMinutes(Math.round(configuredLate));
          }
        }
      } catch {
        // Seed lookup already provides fallback photos & names
      }
    }
    void loadCatalogVisualsAndConfig();
    return () => {
      cancelled = true;
    };
  }, [session, sessionReady]);

  // Live Firestore orders subscription for Warehouse Portal (read-only; NEVER deletes orders)
  useEffect(() => {
    if (!session || !sessionReady) return;
    setOrdersLoading(true);
    const q = query(
      collection(db, 'orders'),
      orderBy('createdAt', 'desc'),
      limit(150)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const mapped: OrderRecord[] = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            orderNumber: String(d.orderNumber || docSnap.id),
            orderCode:
              typeof d.orderCode === 'string' ? d.orderCode : undefined,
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
            packedById:
              typeof d.packedById === 'string' ? d.packedById : undefined,
            packedByName:
              typeof d.packedByName === 'string' ? d.packedByName : undefined,
            collectedProductIds: Array.isArray(d.collectedProductIds)
              ? d.collectedProductIds.filter(
                  (x): x is string => typeof x === 'string'
                )
              : [],
            membershipTierAtOrder:
              d.membershipTierAtOrder === 'platinum' ||
              d.membershipTierAtOrder === 'gold' ||
              d.membershipTierAtOrder === 'silver'
                ? d.membershipTierAtOrder
                : undefined,
            warehousePriorityPick: d.warehousePriorityPick === true ? true : undefined,
            warehouseMysteryGift: d.warehouseMysteryGift === true ? true : undefined,
            isVipOrder: d.isVipOrder === true ? true : undefined,
            membershipTierId:
              d.membershipTierId === 'silver' ||
              d.membershipTierId === 'gold' ||
              d.membershipTierId === 'platinum' ||
              d.membershipTierId === 'vip'
                ? d.membershipTierId
                : undefined,
            membershipPlanId:
              typeof d.membershipPlanId === 'string' ? d.membershipPlanId : undefined,
            priorityDispatchLabel:
              typeof d.priorityDispatchLabel === 'string'
                ? d.priorityDispatchLabel
                : undefined,
            containsMembershipCard: d.containsMembershipCard === true ? true : undefined,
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
    () =>
      rawOrders.map((order) => projectOrderForWarehouse(order, productLookup)),
    [rawOrders, productLookup]
  );

  // Daily Automatic Clean Main Page (Today's local date YYYY-MM-DD + uncompleted active orders)
  // Sorted: Active orders on top (FIFO), Done orders automatically sorted to the bottom with green tick
  const todayDateKey = getLocalDateKey(nowMs);
  const dailyOrders = useMemo(() => {
    const visibleToday = projectedOrders.filter((order) =>
      isOrderVisibleOnWarehouseToday(order, nowMs)
    );
    return sortWarehouseDailyOrders(visibleToday, session?.staffId);
  }, [projectedOrders, todayDateKey, session?.staffId]);

  const activeCount = useMemo(
    () => dailyOrders.filter((o) => isOrderActiveInWarehouse(o.status)).length,
    [dailyOrders]
  );
  const doneCount = useMemo(
    () => dailyOrders.filter((o) => isWarehouseDoneStatus(o.status)).length,
    [dailyOrders]
  );

  const filteredDailyOrders = useMemo(() => {
    if (filterMode === 'active') {
      return dailyOrders.filter((o) => isOrderActiveInWarehouse(o.status));
    }
    if (filterMode === 'done') {
      return dailyOrders.filter((o) => isWarehouseDoneStatus(o.status));
    }
    return dailyOrders;
  }, [dailyOrders, filterMode]);

  const selectedOrder = useMemo(
    () =>
      selectedOrderId
        ? projectedOrders.find((o) => o.id === selectedOrderId) ?? null
        : null,
    [projectedOrders, selectedOrderId]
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

  // Play a subtle alert chime ONCE per active order that crosses the late threshold
  useEffect(() => {
    if (!session) return;
    let shouldChime = false;
    for (const order of dailyOrders) {
      if (isWarehouseOrderLate(order, nowMs, lateMinutes)) {
        if (!alertedLateOrderIdsRef.current.has(order.id)) {
          alertedLateOrderIdsRef.current.add(order.id);
          shouldChime = true;
        }
      }
    }
    if (shouldChime && !chimeMuted) {
      playLateOrderChime();
    }
  }, [chimeMuted, dailyOrders, lateMinutes, nowMs, session]);

  function showToast(message: string) {
    setToast(message);
    window.setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 3800);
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
    setSelectedOrderId(null);
    setUsernameInput('');
    setPasswordInput('');
  }

  function getCollectedIds(order: WarehouseOrderView): string[] {
    return localCollectedMap[order.id] ?? order.collectedProductIds;
  }

  function isPermissionDeniedError(err: unknown): boolean {
    const code =
      err && typeof err === 'object' && 'code' in err
        ? String((err as { code?: unknown }).code || '').toLowerCase()
        : '';
    const msg =
      err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
    return (
      code.includes('permission-denied') ||
      msg.includes('permission-denied') ||
      msg.includes('missing or insufficient permissions')
    );
  }

  async function updateWarehouseOrderWithRetry(
    orderId: string,
    payload: Record<string, unknown>
  ): Promise<void> {
    try {
      if (typeof auth.authStateReady === 'function') {
        await auth.authStateReady();
      }
    } catch {
      // continue
    }

    if (!auth.currentUser) {
      await ensureWarehouseWriteAccess(true);
    }

    try {
      await updateDoc(doc(db, 'orders', orderId), payload);
    } catch (err) {
      if (isPermissionDeniedError(err)) {
        try {
          await ensureWarehouseWriteAccess(true);
        } catch (sessionErr) {
          console.warn(
            'Warehouse portal session refresh failed:',
            JSON.stringify(
              buildFirestoreErrorInfo(
                sessionErr,
                OperationType.WRITE,
                `portalSessions/${auth.currentUser?.uid ?? 'unknown'}`
              )
            )
          );
          throw err;
        }
        await updateDoc(doc(db, 'orders', orderId), payload);
        return;
      }
      throw err;
    }
  }

  async function handleToggleItemCollected(
    order: WarehouseOrderView,
    productKey: string
  ) {
    if (isWarehouseDoneStatus(order.status)) return;
    const current = getCollectedIds(order);
    const exists = current.includes(productKey);
    const next = (
      exists
        ? current.filter((id) => id !== productKey)
        : [...current, productKey]
    ).slice(0, 120);

    setLocalCollectedMap((prev) => ({ ...prev, [order.id]: next }));

    if (order.status === 'Packing') {
      try {
        await updateWarehouseOrderWithRetry(order.id, {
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
    if (order.status === 'Packing' || isWarehouseDoneStatus(order.status)) return;
    setBusyOrderId(order.id);
    try {
      await updateWarehouseOrderWithRetry(order.id, {
        status: 'Packing',
        packingStartedAt: serverTimestamp(),
        packedById: session.staffId.slice(0, 80),
        packedByName: session.name.slice(0, 100),
        collectedProductIds: getCollectedIds(order).slice(0, 120),
        updatedAt: serverTimestamp(),
      });
      showToast(copy.startedToast.replace('{order}', order.orderNumber));
    } catch (err) {
      const info = buildFirestoreErrorInfo(
        err,
        OperationType.UPDATE,
        `orders/${order.id}`
      );
      console.error('Failed to start order packing:', JSON.stringify(info));
    } finally {
      setBusyOrderId(null);
    }
  }

  function handleOpenOrderPicking(order: WarehouseOrderView) {
    setSelectedOrderId(order.id);
    // Auto-start packing when opening a waiting order so picking timer & attribution record immediately
    if (isWarehouseWaitingStatus(order.status) && !order.packingStartedAtMs) {
      void handleStartOrder(order);
    }
  }

  async function handleMarkOrderReady(order: WarehouseOrderView) {
    if (!session) return;
    setBusyOrderId(order.id);
    try {
      const now = Date.now();
      const startedMs = order.packingStartedAtMs ?? order.createdAtMs ?? now - 5000;
      const durationSeconds = Math.max(
        1,
        Math.min(604800, Math.round((now - startedMs) / 1000))
      );
      const durationMinutes = Math.min(
        10080,
        Math.round((durationSeconds / 60) * 10) / 10
      );

      const allItemKeys = order.items.map(
        (item, idx) => `${item.productId}__${idx}`
      );
      const collected = getCollectedIds(order);
      const finalCollected = (
        collected.length > 0 ? collected : allItemKeys
      ).slice(0, 120);

      await updateWarehouseOrderWithRetry(order.id, {
        status: 'Ready for Pickup',
        packingCompletedAt: serverTimestamp(),
        packingDurationSeconds: durationSeconds,
        packingDurationMinutes: durationMinutes,
        packedById: session.staffId.slice(0, 80),
        packedByName: session.name.slice(0, 100),
        collectedProductIds: finalCollected,
        updatedAt: serverTimestamp(),
      });

      // Best-effort update of warehouseStaff counters (using exact firestore.rules allowed keys)
      try {
        const staffRef = doc(db, 'warehouseStaff', session.staffId);
        const staffSnap = await getDoc(staffRef);
        if (staffSnap.exists()) {
          const d = staffSnap.data();
          const prevCount = Number(d.ordersPackedCount || 0);
          const prevTotal = Number(d.totalPackingSeconds || 0);
          const prevFastest =
            typeof d.fastestPackingSeconds === 'number' &&
            d.fastestPackingSeconds > 0
              ? d.fastestPackingSeconds
              : null;
          await updateDoc(staffRef, {
            ordersPackedCount: prevCount + 1,
            totalPackingSeconds: prevTotal + durationSeconds,
            fastestPackingSeconds:
              prevFastest === null
                ? durationSeconds
                : Math.min(prevFastest, durationSeconds),
            activeOrderId: null,
            lastActiveAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch {
        // Admin speed table also computes live aggregates directly from orders
      }

      // Atomic partner shelf stock decrement (idempotent if already decremented on Confirm)
      const matchingRawOrder = rawOrders.find((r) => r.id === order.id);
      if (matchingRawOrder) {
        void syncOrderPartnerInventory(matchingRawOrder, 'decrement').catch(
          () => undefined
        );
      }

      // Close full-screen picking drawer and return to main page where order now sits at bottom with ✓
      setSelectedOrderId(null);
      showToast(copy.readyToast.replace('{order}', order.orderNumber));
    } catch (err) {
      const info = buildFirestoreErrorInfo(
        err,
        OperationType.UPDATE,
        `orders/${order.id}`
      );
      console.error('Failed to mark order ready:', JSON.stringify(info));
    } finally {
      setBusyOrderId(null);
    }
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
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-amber-300">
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
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0 text-rose-400"
                aria-hidden="true"
              />
              <span>{loginError}</span>
            </div>
          )}

          <form onSubmit={handleLoginSubmit} className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="warehouse-username"
                className="block text-xs font-extrabold text-slate-300"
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
                className="block text-xs font-extrabold text-slate-300"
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
                  <Loader2
                    className="h-5 w-5 animate-spin"
                    aria-hidden="true"
                  />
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

  // --- MAIN WAREHOUSE ORDER QUEUE (ZERO PRICES ANYWHERE) ---
  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      data-testid="warehouse-portal-workspace"
      className="min-h-screen bg-[#F3F5F4] pb-16 text-slate-900"
    >
      {/* Top Sticky Picker Header */}
      <header className="sticky top-0 z-30 border-b border-slate-800 bg-slate-900 text-white shadow-sm">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500 text-slate-950">
              <PackageCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate font-display text-base font-black tracking-tight text-white">
                {copy.portalTitle}
              </h1>
              <p className="truncate text-xs font-semibold text-slate-300">
                {session.name} ·{' '}
                <span className="text-emerald-300">{session.assignedZone}</span>
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <TactileMuteSwitch
              data-testid="warehouse-chime-mute-switch"
              muted={chimeMuted}
              onChange={(nextMuted) => {
                setChimeMuted(nextMuted);
                try {
                  window.localStorage.setItem(
                    'suppermart_warehouse_chime_muted',
                    nextMuted ? '1' : '0'
                  );
                } catch {
                  // ignore storage errors
                }
              }}
              activeLabel={language === 'ku' ? 'دەنگ چالاک' : language === 'ar' ? 'الصوت مفعل' : 'Chime On'}
              mutedLabel={language === 'ku' ? 'بێدەنگ' : language === 'ar' ? 'صامت' : 'Muted'}
              ariaLabel="Toggle warehouse audio chime"
            />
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
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/15 px-3 text-xs font-extrabold text-rose-200 hover:bg-rose-500/25"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden whitespace-nowrap sm:inline">
                {copy.logout}
              </span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 pt-4 sm:px-6">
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
          className="grid grid-cols-3 gap-2.5 sm:gap-4"
        >
          <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs">
            <p className="truncate text-xs font-bold text-slate-500">
              {copy.statPackedToday}
            </p>
            <p
              data-testid="scorecard-packed-today"
              className="mt-1 font-display text-2xl font-black text-slate-900 tabular-nums sm:text-3xl"
            >
              {scorecard.ordersPackedToday}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs">
            <p className="truncate text-xs font-bold text-slate-500">
              {copy.statAvgSpeed}
            </p>
            <p
              data-testid="scorecard-avg-speed"
              className="mt-1 font-display text-xl font-black text-emerald-700 tabular-nums sm:text-3xl"
              dir="ltr"
            >
              {(scorecard.averagePackingSeconds ?? 0) > 0
                ? formatPackingDuration(scorecard.averagePackingSeconds)
                : '—'}
            </p>
          </div>

          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3.5 shadow-2xs">
            <p className="truncate text-xs font-bold text-amber-900">
              {copy.statWaitingQueue}
            </p>
            <p
              data-testid="scorecard-waiting-queue"
              className="mt-1 font-display text-2xl font-black text-amber-950 tabular-nums sm:text-3xl"
            >
              {scorecard.waitingQueueCount}
            </p>
          </div>
        </section>

        {/* Daily Queue Header + Segmented Filter */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-black text-slate-900">
              {copy.todayHeaderPrefix}
            </h2>
            <p className="text-xs font-semibold text-slate-500 tabular-nums">
              <span dir="ltr">{todayDateKey}</span> · {activeCount}{' '}
              {copy.activeSectionLabel} · {doneCount} {copy.filterDone}
            </p>
          </div>

          <div className="flex items-center gap-1 rounded-xl bg-slate-200/80 p-1">
            {(
              [
                { id: 'all', label: `${copy.filterAllToday} (${dailyOrders.length})` },
                { id: 'active', label: `${copy.filterActive} (${activeCount})` },
                { id: 'done', label: `${copy.filterDone} (${doneCount})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterMode(tab.id)}
                data-testid={`warehouse-filter-${tab.id}`}
                className={`min-h-[38px] whitespace-nowrap rounded-lg px-3 text-xs font-black transition-all ${
                  filterMode === tab.id
                    ? 'bg-white text-slate-950 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Today's Order Code Button Cards (Active Top -> Done Sorted Bottom with Green Tick) */}
        {ordersLoading ? (
          <div className="mt-6 flex flex-col items-center justify-center gap-2 rounded-3xl bg-white py-14 text-sm font-bold text-slate-500">
            <RefreshCw
              className="h-6 w-6 animate-spin text-emerald-600"
              aria-hidden="true"
            />
            <span>Loading live warehouse queue…</span>
          </div>
        ) : filteredDailyOrders.length === 0 ? (
          <div className="mt-6 rounded-3xl border border-slate-200 bg-white px-6 py-14 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
              <PackageCheck className="h-7 w-7" aria-hidden="true" />
            </div>
            <h3 className="mt-3 font-display text-lg font-black text-slate-900">
              {copy.emptyTodayTitle}
            </h3>
            <p className="mt-1 text-sm font-medium text-slate-500">
              {dailyOrders.length === 0
                ? copy.emptyTodayBody
                : copy.emptyFilterBody}
            </p>
          </div>
        ) : (
          <div
            data-testid="warehouse-daily-orders-list"
            className="mt-4 grid grid-cols-1 gap-3.5 lg:grid-cols-2"
          >
            {filteredDailyOrders.map((order) => {
              const isDone = isWarehouseDoneStatus(order.status);
              const isPacking = order.status === 'Packing';
              const isLate = isWarehouseOrderLate(order, nowMs, lateMinutes);
              const elapsedSec = computeOrderElapsedSeconds(order, nowMs);
              const stopwatchText = formatOrderStopwatch(elapsedSec);
              const collectedIds = getCollectedIds(order);
              const collectedCount = isDone
                ? order.items.length
                : order.items.filter(
                    (item, idx) =>
                      collectedIds.includes(`${item.productId}__${idx}`) ||
                      collectedIds.includes(item.productId)
                  ).length;

              return (
                <article
                  key={order.id}
                  data-testid={`warehouse-order-card-${order.id}`}
                  data-order-done={isDone ? 'true' : 'false'}
                  data-order-late={isLate ? 'true' : 'false'}
                  className={`rounded-3xl p-4 shadow-xs transition-all ${
                    isDone
                      ? 'border-2 border-emerald-400 bg-emerald-50/70 opacity-90'
                      : isLate
                        ? 'border-2 border-red-500 bg-red-50/60 shadow-red-100'
                        : isPacking
                          ? 'border-2 border-emerald-500 bg-white shadow-emerald-100'
                          : 'border-2 border-slate-200 bg-white'
                  }`}
                >
                  {/* Top Row: Order Code Tactile Button + Live Stopwatch / Frozen Duration */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => handleOpenOrderPicking(order)}
                      data-testid={`warehouse-order-code-btn-${order.id}`}
                      className={`flex min-h-[56px] items-center gap-3 rounded-2xl px-5 py-3 text-start shadow-sm transition-all active:scale-[0.98] ${
                        isDone
                          ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                          : 'bg-slate-900 text-white hover:bg-slate-800'
                      }`}
                    >
                      <span
                        dir="ltr"
                        className="font-mono text-2xl font-black tracking-tight tabular-nums"
                      >
                        #{order.orderNumber}
                      </span>

                      {isDone ? (
                        <span
                          data-testid={`warehouse-done-tick-${order.id}`}
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-400 text-emerald-950 shadow-xs"
                          aria-label="Done"
                        >
                          <Check className="h-5 w-5 stroke-[3.5]" aria-hidden="true" />
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-extrabold text-emerald-300">
                          <span className="whitespace-nowrap">
                            {copy.openItemsLabel}
                          </span>
                          {isRtl ? (
                            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            <ChevronRight className="h-4 w-4" aria-hidden="true" />
                          )}
                        </span>
                      )}
                    </button>

                    {/* Live Ticking Stopwatch OR Frozen Done Duration */}
                    <div className="flex flex-col items-end gap-1.5">
                      {isDone ? (
                        <div
                          dir="ltr"
                          data-testid={`warehouse-order-timer-${order.id}`}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 font-mono text-sm font-black text-white tabular-nums"
                        >
                          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                          <span>
                            {copy.doneInPrefix} {stopwatchText}
                          </span>
                        </div>
                      ) : (
                        <div
                          dir="ltr"
                          data-testid={`warehouse-order-timer-${order.id}`}
                          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 font-mono text-lg font-black tabular-nums ${
                            isLate
                              ? 'animate-pulse bg-red-600 text-white shadow-sm'
                              : isPacking
                                ? 'bg-slate-900 text-emerald-400'
                                : 'bg-slate-100 text-slate-900'
                          }`}
                        >
                          <Timer className="h-4 w-4" aria-hidden="true" />
                          <span>{stopwatchText}</span>
                        </div>
                      )}

                      {isLate && !isDone && (
                        <span
                          data-testid={`warehouse-late-badge-${order.id}`}
                          className="inline-flex items-center gap-1 text-xs font-black text-red-700"
                        >
                          <AlertTriangle
                            className="h-3.5 w-3.5 shrink-0"
                            aria-hidden="true"
                          />
                          <span>{copy.lateWarningBadge}</span>
                        </span>
                      )}
                    </div>
                  </div>

                  {/* 4-Tier Membership Priority, Physical Card & Mystery Gift Picker Flags */}
                  {(order.warehousePriorityPick ||
                    order.warehouseMysteryGift ||
                    order.isVipOrder ||
                    order.membershipTierId ||
                    order.containsMembershipCard) && (() => {
                    const tierId = order.membershipTierId ?? (order.isVipOrder ? 'vip' : null);
                    const tierBadgeStyle =
                      tierId === 'vip'
                        ? 'bg-gradient-to-r from-emerald-950 to-slate-950 text-amber-300 ring-1 ring-amber-400/70'
                        : tierId === 'platinum'
                          ? 'bg-gradient-to-r from-slate-800 to-cyan-950 text-cyan-200 ring-1 ring-cyan-400/50'
                          : tierId === 'gold'
                            ? 'bg-gradient-to-r from-amber-400 to-yellow-300 text-slate-950 ring-1 ring-amber-500/40'
                            : 'bg-gradient-to-r from-slate-200 to-slate-300 text-slate-900 ring-1 ring-slate-400/50';
                    const tierLabel = tierId ? `${tierId.toUpperCase()} EXPRESS` : 'VIP EXPRESS';
                    const cardTierRaw = (order.membershipPlanId || '')
                      .replace(/^suppermart-/i, '')
                      .replace(/^card-/i, '')
                      .toUpperCase();
                    const cardTierDisplay = ['SILVER', 'GOLD', 'PLATINUM', 'VIP'].includes(cardTierRaw)
                      ? cardTierRaw
                      : 'VIP';
                    return (
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      {tierId && (
                        <span
                          data-testid={`warehouse-vip-express-badge-${order.id}`}
                          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-black shadow-2xs ${tierBadgeStyle}`}
                        >
                          <Crown className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{order.priorityDispatchLabel ? `${tierId.toUpperCase()} · ${order.priorityDispatchLabel}` : tierLabel}</span>
                        </span>
                      )}
                      {order.containsMembershipCard && (
                        <span
                          data-testid={`warehouse-pack-vip-card-badge-${order.id}`}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-800 px-2.5 py-1 text-xs font-black text-amber-300 shadow-2xs ring-1 ring-amber-400/50"
                        >
                          <CreditCard className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            {language === 'ku'
                              ? `کارتی فیزیکی ${cardTierDisplay} ببەستە`
                              : language === 'ar'
                                ? `جهّز بطاقة ${cardTierDisplay} الفعلية`
                                : `PACK PHYSICAL ${cardTierDisplay} CARD`}
                          </span>
                        </span>
                      )}
                      {order.warehousePriorityPick && (
                        <span
                          data-testid={`warehouse-priority-badge-${order.id}`}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#F59E0B] px-2.5 py-1 text-xs font-black text-[#141A15] shadow-2xs"
                        >
                          <Zap className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                          <span>{copy.priorityPickBadge}</span>
                        </span>
                      )}
                      {order.warehouseMysteryGift && (
                        <span
                          data-testid={`warehouse-mystery-gift-badge-${order.id}`}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#064E3B] px-2.5 py-1 text-xs font-black text-amber-300 shadow-2xs"
                        >
                          <Gift className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{copy.mysteryGiftBadge}</span>
                        </span>
                      )}
                    </div>
                    );
                  })()}

                  {/* Clean Metadata Row (ZERO PRICES) */}
                  <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-3 text-xs font-bold text-slate-600">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={
                          isDone
                            ? 'font-black text-emerald-800'
                            : isLate
                              ? 'font-black text-red-700'
                              : isPacking
                                ? 'font-black text-emerald-700'
                                : 'font-black text-amber-800'
                        }
                      >
                        {isDone
                          ? copy.statusReady
                          : isPacking
                            ? copy.statusPacking
                            : copy.statusWaiting}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="text-slate-900 tabular-nums">
                        {order.totalUnits} {copy.itemsCountLabel}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        {collectedCount}/{order.items.length}{' '}
                        {copy.collectedCountLabel}
                      </span>
                      {order.packedByName && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{order.packedByName}</span>
                        </>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1 text-slate-500">
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {formatRelativeOrderTime(
                            order.createdAtMs,
                            nowMs,
                            language
                          )}
                        </span>
                      </span>
                      {isDone && (
                        <button
                          type="button"
                          onClick={() => handleOpenOrderPicking(order)}
                          className="font-black text-emerald-800 underline-offset-2 hover:underline"
                        >
                          {copy.viewItemsLabel}
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>

      {/* Full-Screen Dedicated Big-Photo Picking View */}
      {selectedOrder && (
        <OrderPickingDrawer
          order={selectedOrder}
          language={language}
          nowMs={nowMs}
          lateMinutes={lateMinutes}
          collectedKeys={getCollectedIds(selectedOrder)}
          busy={busyOrderId === selectedOrder.id}
          onToggleItem={(order, itemKey) =>
            void handleToggleItemCollected(order, itemKey)
          }
          onStartOrder={(order) => void handleStartOrder(order)}
          onMarkOrderReady={handleMarkOrderReady}
          onClose={() => setSelectedOrderId(null)}
        />
      )}
    </div>
  );
}
