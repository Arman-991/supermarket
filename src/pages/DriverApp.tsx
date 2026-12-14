import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithEmailAndPassword,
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
  CheckCircle2,
  ExternalLink,
  Loader2,
  LogOut,
  MapPin,
  Navigation,
  Phone,
  Radio,
  ShieldCheck,
  Sun,
  User as UserIcon,
} from 'lucide-react';
import { BrandWordmarkLogo } from '../components/BrandWordmarkLogo';
import { APP_CONFIG } from '../config/appConfig';
import { auth, db } from '../lib/firebase';
import { useLanguage } from '../hooks/useLanguage';
import { DELIVERY_TRACKING_AR } from '../i18n/ar';
import { DELIVERY_TRACKING_EN } from '../i18n/en';
import { DELIVERY_TRACKING_KU, type DeliveryTrackingCopy } from '../i18n/ku';
import { formatIqd, formatOrderTimestamp } from '../i18n/format';
import type {
  DriverLocation,
  Language,
  OrderRecord,
  OrderStatus,
} from '../types/grocery';
import {
  DRIVER_GPS_THROTTLE_MS,
  calculateEtaMinutes,
  resolveOrderCustomerLocation,
  sanitizeDriverLocation,
  shouldThrottleGpsWrite,
} from '../utils/deliveryTrackingLogic';
import { sendDriverPickupOneSignalPush } from '../utils/oneSignalPush';
import { LiveDriverTrackerMap } from '../components/LiveDriverTrackerMap';

const DRIVER_PROFILE_STORAGE_KEY = 'snap_driver_profile_v1';
const BOOTSTRAPPED_OWNER_EMAIL = 'arevan.dg@gmail.com';

const COPY_BY_LANG: Record<Language, DeliveryTrackingCopy> = {
  ku: DELIVERY_TRACKING_KU,
  ar: DELIVERY_TRACKING_AR,
  en: DELIVERY_TRACKING_EN,
};

interface DriverProfile {
  name: string;
  phone: string;
}

interface WakeLockSentinelLike {
  released?: boolean;
  release: () => Promise<void>;
}

function loadSavedDriverProfile(): DriverProfile {
  try {
    const raw = window.localStorage.getItem(DRIVER_PROFILE_STORAGE_KEY);
    if (!raw) return { name: 'Karwan', phone: '0750 123 4567' };
    const parsed = JSON.parse(raw) as Partial<DriverProfile>;
    return {
      name: (parsed.name || 'Karwan').trim(),
      phone: (parsed.phone || '0750 123 4567').trim(),
    };
  } catch {
    return { name: 'Karwan', phone: '0750 123 4567' };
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
      { enableHighAccuracy: true, timeout: 6000, maximumAge: 15_000 }
    );
  });
}

function createDemoDriverOrders(): OrderRecord[] {
  const now = Date.now();
  return [
    {
      id: 'demo-order-ready',
      orderNumber: 'SM-8421',
      userId: 'demo-customer-1',
      customerName: 'Dara Karim',
      phoneDisplay: '0750 441 8821',
      phoneNormalized: '9647504418821',
      addressText: 'Empire World, Building B',
      buildingNotes: 'Floor 4, Apt 12',
      gps: { lat: 36.2089, lng: 43.9896 },
      location: { lat: 36.2089, lng: 43.9896 },
      googleMapsUrl: 'https://maps.google.com/?q=36.2089,43.9896',
      items: [
        {
          productId: 'p-1',
          nameKu: 'تەماتەی هەولێر',
          nameAr: 'طماطم أربيل',
          nameEn: 'Erbil Vine Tomatoes',
          size: '2 kg',
          quantity: 2,
          ourPrice: 1250,
          marketPrice: 1750,
          lineTotal: 2500,
        },
        {
          productId: 'p-2',
          nameKu: 'برنجی بەسمەتی',
          nameAr: 'أرز بسمتي',
          nameEn: 'Basmati Rice',
          size: '5 kg',
          quantity: 1,
          ourPrice: 11500,
          marketPrice: 13500,
          lineTotal: 11500,
        },
      ],
      subtotal: 14000,
      totalSavings: 3000,
      deliveryFee: 2000,
      grandTotal: 16000,
      codTotal: 16000,
      status: 'Bought',
      departmentId: 'grocery',
      customerLanguage: 'ku',
      createdAtMs: now - 14 * 60_000,
      updatedAtMs: now - 4 * 60_000,
    },
    {
      id: 'demo-order-live',
      orderNumber: 'SM-8419',
      userId: 'demo-customer-2',
      customerName: 'Sara Hawler',
      phoneDisplay: '0750 882 3100',
      phoneNormalized: '9647508823100',
      addressText: 'Ankawa, Near Mar Yousif Church',
      buildingNotes: 'House 18, White Gate',
      gps: { lat: 36.2281, lng: 43.9974 },
      location: { lat: 36.2281, lng: 43.9974 },
      googleMapsUrl: 'https://maps.google.com/?q=36.2281,43.9974',
      items: [
        {
          productId: 'p-3',
          nameKu: 'شیر و ماست',
          nameAr: 'حليب ولبن',
          nameEn: 'Fresh Erbil Dairy Pack',
          size: '1 pack',
          quantity: 1,
          ourPrice: 8500,
          marketPrice: 10000,
          lineTotal: 8500,
        },
      ],
      subtotal: 8500,
      totalSavings: 1500,
      deliveryFee: 2000,
      grandTotal: 10500,
      codTotal: 10500,
      status: 'On the Way',
      departmentId: 'grocery',
      customerLanguage: 'ku',
      assignedDriverId: 'demo-driver-1',
      driverName: 'Karwan',
      driverPhone: '0750 123 4567',
      pickedUpAtMs: now - 3 * 60_000,
      estimatedDeliveryMinutes: 12,
      estimatedArrivalAt: now + 12 * 60_000,
      driverLocation: {
        lat: 36.2095,
        lng: 44.0032,
        heading: 342,
        updatedAt: now,
      },
      createdAtMs: now - 25 * 60_000,
      updatedAtMs: now - 2 * 60_000,
    },
  ];
}

export default function DriverApp() {
  const { language, setLanguage } = useLanguage();
  const copy = COPY_BY_LANG[language] ?? COPY_BY_LANG.ku;

  const isDemoMode = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('demo') === '1';
  }, []);

  const [authLoading, setAuthLoading] = useState(!isDemoMode);
  const [user, setUser] = useState<User | null>(null);
  const [isAuthorizedDriver, setIsAuthorizedDriver] = useState(isDemoMode);
  const [authError, setAuthError] = useState<string | null>(null);
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [signingIn, setSigningIn] = useState(false);

  const [driverProfile, setDriverProfile] = useState<DriverProfile>(
    loadSavedDriverProfile
  );
  const [profileSavedToast, setProfileSavedToast] = useState(false);

  const [activeTab, setActiveTab] = useState<'ready' | 'active'>('ready');
  const [orders, setOrders] = useState<OrderRecord[]>(() =>
    isDemoMode ? createDemoDriverOrders() : []
  );
  const [ordersLoading, setOrdersLoading] = useState(!isDemoMode);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [gpsStreamingActive, setGpsStreamingActive] = useState(false);
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const [latestDriverPos, setLatestDriverPos] = useState<DriverLocation | null>(
    null
  );

  const lastGpsWriteMsRef = useRef<number>(0);
  const activeOrdersRef = useRef<OrderRecord[]>([]);
  const wakeLockSentinelRef = useRef<WakeLockSentinelLike | null>(null);

  // Verify driver/admin Firebase Auth
  useEffect(() => {
    if (isDemoMode) return;
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      setUser(fbUser);
      setAuthError(null);

      if (!fbUser || fbUser.isAnonymous) {
        setIsAuthorizedDriver(false);
        setAuthLoading(false);
        return;
      }

      try {
        if (
          fbUser.email?.toLowerCase() === BOOTSTRAPPED_OWNER_EMAIL &&
          fbUser.emailVerified
        ) {
          setIsAuthorizedDriver(true);
        } else {
          const adminSnap = await getDoc(doc(db, 'admins', fbUser.uid));
          setIsAuthorizedDriver(adminSnap.exists());
        }
      } catch {
        setIsAuthorizedDriver(false);
      } finally {
        setAuthLoading(false);
      }
    });
    return () => unsub();
  }, [isDemoMode]);

  // Subscribe to Firestore orders queue for authorized drivers
  useEffect(() => {
    if (isDemoMode || !isAuthorizedDriver) return;
    setOrdersLoading(true);
    const q = query(
      collection(db, 'orders'),
      orderBy('createdAt', 'desc'),
      limit(120)
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        const next: OrderRecord[] = snap.docs
          .map((docSnap) => {
            const d = docSnap.data();
            const tsToMs = (val: unknown): number => {
              if (val && typeof (val as { toMillis?: () => number }).toMillis === 'function') {
                return (val as { toMillis: () => number }).toMillis();
              }
              return typeof val === 'number' ? val : Date.now();
            };
            return {
              id: docSnap.id,
              orderNumber: String(d.orderNumber || docSnap.id),
              userId: String(d.userId || ''),
              customerName: String(d.customerName || ''),
              phoneDisplay: String(d.phoneDisplay || ''),
              phoneNormalized: String(d.phoneNormalized || ''),
              addressText: String(d.addressText || ''),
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
              status: (d.status as OrderStatus) || 'New',
              customerLanguage:
                d.customerLanguage === 'ku' ||
                d.customerLanguage === 'ar' ||
                d.customerLanguage === 'en'
                  ? d.customerLanguage
                  : 'ku',
              oneSignalSubscriptionId:
                typeof d.oneSignalSubscriptionId === 'string'
                  ? d.oneSignalSubscriptionId
                  : null,
              driverName: typeof d.driverName === 'string' ? d.driverName : undefined,
              driverPhone: typeof d.driverPhone === 'string' ? d.driverPhone : undefined,
              assignedDriverId:
                typeof d.assignedDriverId === 'string' ? d.assignedDriverId : undefined,
              estimatedDeliveryMinutes:
                typeof d.estimatedDeliveryMinutes === 'number'
                  ? d.estimatedDeliveryMinutes
                  : undefined,
              estimatedArrivalAt:
                typeof d.estimatedArrivalAt === 'number'
                  ? d.estimatedArrivalAt
                  : undefined,
              driverLocation: sanitizeDriverLocation(d.driverLocation),
              createdAtMs: tsToMs(d.createdAt),
              updatedAtMs: tsToMs(d.updatedAt),
            };
          })
          .filter(
            (o) =>
              o.status === 'Confirmed' ||
              o.status === 'Bought' ||
              o.status === 'On the Way'
          );

        setOrders(next);
        setOrdersLoading(false);
      },
      () => {
        setOrdersLoading(false);
      }
    );

    return () => unsub();
  }, [isAuthorizedDriver, isDemoMode]);

  const readyOrders = useMemo(
    () =>
      orders.filter(
        (o) => o.status === 'Confirmed' || o.status === 'Bought'
      ),
    [orders]
  );

  const activeTrips = useMemo(
    () => orders.filter((o) => o.status === 'On the Way'),
    [orders]
  );

  activeOrdersRef.current = activeTrips;

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 5000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Live throttled GPS streaming (at most 1 Firestore write every 6 seconds) while any order is 'On the Way'
  const hasActiveTrips = activeTrips.length > 0;
  useEffect(() => {
    if (!isAuthorizedDriver || !hasActiveTrips) {
      setGpsStreamingActive(false);
      return;
    }

    if (isDemoMode) {
      setGpsStreamingActive(true);
      const demoTimer = window.setInterval(() => {
        setOrders((prev) =>
          prev.map((order) => {
            if (order.status !== 'On the Way') return order;
            const customerLoc = resolveOrderCustomerLocation(order);
            const cur = order.driverLocation ?? {
              lat: 36.199,
              lng: 44.006,
              heading: 340,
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
            return {
              ...order,
              estimatedDeliveryMinutes: nextEta,
              estimatedArrivalAt: Date.now() + nextEta * 60_000,
              driverLocation: {
                lat: nextLat,
                lng: nextLng,
                heading: cur.heading,
                updatedAt: Date.now(),
              },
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
        setLatestDriverPos(sanitized);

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
          const refreshedArrivalAt = now + refreshedEta * 60_000;

          void updateDoc(doc(db, 'orders', trip.id), {
            driverLocation: sanitized,
            estimatedDeliveryMinutes: refreshedEta,
            estimatedArrivalAt: refreshedArrivalAt,
            updatedAt: serverTimestamp(),
          }).catch(() => undefined);
        }
      },
      () => {
        // Non-fatal: GPS signal may momentarily drop indoors
      },
      {
        enableHighAccuracy: true,
        maximumAge: 3000,
        timeout: 10_000,
      }
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
      setGpsStreamingActive(false);
    };
  }, [hasActiveTrips, isAuthorizedDriver, isDemoMode]);

  // Screen Wake Lock API: keep screen awake while driver has active 'On the Way' deliveries
  useEffect(() => {
    if (!isAuthorizedDriver || !hasActiveTrips) {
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

    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && !cancelled) {
        void acquireWakeLock();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', handleVisibility);
      if (wakeLockSentinelRef.current) {
        void wakeLockSentinelRef.current.release().catch(() => undefined);
        wakeLockSentinelRef.current = null;
      }
      setWakeLockActive(false);
    };
  }, [hasActiveTrips, isAuthorizedDriver]);

  const handleSaveDriverProfile = () => {
    const cleaned = {
      name: driverProfile.name.trim() || 'Suppermart Driver',
      phone: driverProfile.phone.trim(),
    };
    setDriverProfile(cleaned);
    try {
      window.localStorage.setItem(
        DRIVER_PROFILE_STORAGE_KEY,
        JSON.stringify(cleaned)
      );
    } catch {
      // ignore storage errors
    }
    setProfileSavedToast(true);
    window.setTimeout(() => setProfileSavedToast(false), 2500);
  };

  const handleConfirmPickup = useCallback(
    async (order: OrderRecord) => {
      if (busyOrderId) return;
      setBusyOrderId(order.id);
      try {
        const currentPos = isDemoMode
          ? {
              lat: 36.1912,
              lng: 44.0092,
              heading: 318,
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
        const estimatedArrivalAt =
          Date.now() + estimatedDeliveryMinutes * 60_000;
        const activeDriverName = driverProfile.name.trim() || 'Suppermart Driver';
        const activeDriverPhone = driverProfile.phone.trim();
        const assignedDriverId = user?.uid || 'demo-driver-1';

        if (isDemoMode) {
          setOrders((prev) =>
            prev.map((item) =>
              item.id === order.id
                ? {
                    ...item,
                    status: 'On the Way',
                    assignedDriverId,
                    driverName: activeDriverName,
                    driverPhone: activeDriverPhone,
                    pickedUpAtMs: Date.now(),
                    estimatedDeliveryMinutes,
                    estimatedArrivalAt,
                    driverLocation: currentPos,
                    updatedAtMs: Date.now(),
                  }
                : item
            )
          );
          setActiveTab('active');
          setToast(
            copy.pickupSuccessNotice.replace(
              '{mins}',
              String(estimatedDeliveryMinutes)
            )
          );
          return;
        }

        await updateDoc(doc(db, 'orders', order.id), {
          status: 'On the Way',
          assignedDriverId,
          driverName: activeDriverName,
          driverPhone: activeDriverPhone,
          pickedUpAt: serverTimestamp(),
          estimatedDeliveryMinutes,
          estimatedArrivalAt,
          ...(currentPos ? { driverLocation: currentPos } : {}),
          updatedAt: serverTimestamp(),
        });

        lastGpsWriteMsRef.current = Date.now();
        if (currentPos) setLatestDriverPos(currentPos);

        // Notify customer immediately via OneSignal push with driver name & ETA
        void sendDriverPickupOneSignalPush({
          order,
          driverName: activeDriverName,
          estimatedDeliveryMinutes,
          fallbackLanguage: language,
          brandName: APP_CONFIG.brandName,
        });

        setActiveTab('active');
        setToast(
          copy.pickupSuccessNotice.replace(
            '{mins}',
            String(estimatedDeliveryMinutes)
          )
        );
      } catch (err) {
        setToast(
          err instanceof Error ? err.message : 'Could not confirm pickup.'
        );
      } finally {
        setBusyOrderId(null);
      }
    },
    [busyOrderId, copy.pickupSuccessNotice, driverProfile, isDemoMode, language, user?.uid]
  );

  const handleMarkDelivered = useCallback(
    async (order: OrderRecord) => {
      if (busyOrderId) return;
      setBusyOrderId(order.id);
      try {
        if (isDemoMode) {
          setOrders((prev) => prev.filter((item) => item.id !== order.id));
          setToast(
            copy.deliveredSuccessNotice.replace(
              '{orderNumber}',
              order.orderNumber
            )
          );
          return;
        }

        await updateDoc(doc(db, 'orders', order.id), {
          status: 'Delivered',
          updatedAt: serverTimestamp(),
        });
        setToast(
          copy.deliveredSuccessNotice.replace(
            '{orderNumber}',
            order.orderNumber
          )
        );
      } catch (err) {
        setToast(
          err instanceof Error ? err.message : 'Could not update delivery.'
        );
      } finally {
        setBusyOrderId(null);
      }
    },
    [busyOrderId, copy.deliveredSuccessNotice, isDemoMode]
  );

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, new GoogleAuthProvider());
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google sign-in failed');
    } finally {
      setSigningIn(false);
    }
  };

  const handleEmailSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailInput.trim() || !passwordInput) return;
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithEmailAndPassword(auth, emailInput.trim(), passwordInput);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in failed');
    } finally {
      setSigningIn(false);
    }
  };

  if (authLoading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#F6F8F7] p-6">
        <Loader2 className="h-8 w-8 animate-spin text-emerald-700" />
      </div>
    );
  }

  if (!isAuthorizedDriver) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center bg-[#F4F7F5] px-4 py-8">
        <div className="w-full max-w-md space-y-5 rounded-3xl border border-emerald-100 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <img
                src={APP_CONFIG.logoUrl}
                alt={APP_CONFIG.brandName}
                className="h-12 w-12 shrink-0 rounded-2xl object-cover shadow-xs"
              />
              <div className="min-w-0 space-y-0.5">
                <BrandWordmarkLogo
                  heightClassName="h-8"
                  fallbackClassName="text-[#141A15]"
                />
                <h1 className="font-display text-xs font-extrabold text-emerald-800">
                  {copy.driverPortalTitle}
                </h1>
                <p className="text-xs text-[#566058]">
                  {copy.driverPortalSubtitle}
                </p>
              </div>
            </div>
          </div>

          {/* Language Switcher */}
          <div className="flex items-center gap-1.5 rounded-xl bg-[#F3F5F2] p-1">
            {(['ku', 'ar', 'en'] as Language[]).map((lng) => (
              <button
                key={lng}
                type="button"
                onClick={() => setLanguage(lng)}
                className={`flex-1 rounded-lg py-2 text-xs font-bold transition-colors ${
                  language === lng
                    ? 'bg-emerald-700 text-white shadow-2xs'
                    : 'text-[#4E5750] hover:bg-white/60'
                }`}
              >
                {lng === 'ku' ? 'کوردی' : lng === 'ar' ? 'العربية' : 'English'}
              </button>
            ))}
          </div>

          {authError && (
            <p className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700">
              {authError}
            </p>
          )}

          <button
            type="button"
            disabled={signingIn}
            onClick={() => void handleGoogleSignIn()}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 text-sm font-bold text-white shadow-xs transition-colors hover:bg-emerald-800 disabled:opacity-60"
          >
            <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Sign in with Google (Driver / Staff)</span>
          </button>

          <form onSubmit={(e) => void handleEmailSignIn(e)} className="space-y-3 border-t border-[#ECEFEA] pt-4">
            <input
              type="email"
              value={emailInput}
              onChange={(e) => setEmailInput(e.target.value)}
              placeholder="driver@suppermart.iq"
              className="min-h-[46px] w-full rounded-xl border border-[#D4DAD2] bg-white px-3.5 text-sm text-[#141A15] focus:border-emerald-600 focus:outline-none"
            />
            <input
              type="password"
              value={passwordInput}
              onChange={(e) => setPasswordInput(e.target.value)}
              placeholder="Password"
              className="min-h-[46px] w-full rounded-xl border border-[#D4DAD2] bg-white px-3.5 text-sm text-[#141A15] focus:border-emerald-600 focus:outline-none"
            />
            <button
              type="submit"
              disabled={signingIn}
              className="min-h-[46px] w-full rounded-xl border border-[#141A15] bg-[#141A15] px-4 text-sm font-bold text-white hover:bg-[#242D26] disabled:opacity-60"
            >
              Sign in with Email
            </button>
          </form>
        </div>
      </div>
    );
  }

  const displayedOrders = activeTab === 'ready' ? readyOrders : activeTrips;

  return (
    <div
      data-testid="driver-app-root"
      className="min-h-dvh bg-[#F4F7F5] pb-12 text-[#141A15]"
    >
      {/* Sticky Top Header */}
      <header className="sticky top-0 z-30 border-b border-emerald-900/10 bg-[#073F28] text-white shadow-xs">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <img
              src={APP_CONFIG.logoUrl}
              alt={APP_CONFIG.brandName}
              className="h-10 w-10 shrink-0 rounded-xl object-cover ring-2 ring-white/20"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <BrandWordmarkLogo
                  heightClassName="h-7 sm:h-8"
                  className="ring-1 ring-white/20"
                  fallbackClassName="text-white"
                />
                <h1 className="truncate font-display text-xs font-extrabold text-emerald-100 sm:text-sm">
                  {copy.driverPortalTitle}
                </h1>
              </div>
              <p className="mt-0.5 truncate text-[11px] text-emerald-200">
                {copy.driverPortalSubtitle}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <div className="flex items-center rounded-lg bg-white/10 p-0.5 text-[11px] font-bold">
              {(['ku', 'ar', 'en'] as Language[]).map((lng) => (
                <button
                  key={lng}
                  type="button"
                  onClick={() => setLanguage(lng)}
                  className={`rounded-md px-2 py-1 transition-colors ${
                    language === lng
                      ? 'bg-white text-emerald-900'
                      : 'text-emerald-100 hover:bg-white/10'
                  }`}
                >
                  {lng.toUpperCase()}
                </button>
              ))}
            </div>

            {!isDemoMode && (
              <button
                type="button"
                onClick={() => void signOut(auth)}
                aria-label="Sign out"
                className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 text-white hover:bg-white/20"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-2xl space-y-4 px-4 pt-4">
        {/* Live GPS + Wake Lock Banner while trips are active */}
        {hasActiveTrips && (
          <div
            data-testid="driver-live-telemetry-banner"
            className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-950"
          >
            <span className="inline-flex items-center gap-2">
              <Radio
                className={`h-4 w-4 text-emerald-600 ${
                  gpsStreamingActive ? 'animate-pulse' : ''
                }`}
                aria-hidden="true"
              />
              <span>{copy.gpsTrackingActive}</span>
            </span>

            <div className="flex items-center gap-2">
              {wakeLockActive && (
                <span className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[11px] text-emerald-800 shadow-2xs">
                  <Sun className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
                  <span>{copy.wakeLockActive}</span>
                </span>
              )}
              {latestDriverPos && (
                <span dir="ltr" className="font-mono text-[11px] text-emerald-700 tabular-nums">
                  {latestDriverPos.lat.toFixed(4)}, {latestDriverPos.lng.toFixed(4)}
                </span>
              )}
            </div>
          </div>
        )}

        {/* Toast Feedback */}
        {toast && (
          <div
            role="status"
            data-testid="driver-action-toast"
            className="flex items-center gap-2 rounded-2xl bg-emerald-700 px-4 py-3 text-xs font-bold text-white shadow-sm"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{toast}</span>
          </div>
        )}

        {/* Compact Driver Profile Card */}
        <section className="rounded-2xl border border-[#E4E7E2] bg-white p-4 shadow-2xs">
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <h2 className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#3F4841]">
              <UserIcon className="h-4 w-4 text-emerald-700" aria-hidden="true" />
              <span>{copy.driverProfileTitle}</span>
            </h2>
            {profileSavedToast && (
              <span className="text-[11px] font-bold text-emerald-700">✓</span>
            )}
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_auto]">
            <input
              type="text"
              value={driverProfile.name}
              onChange={(e) =>
                setDriverProfile((prev) => ({ ...prev, name: e.target.value }))
              }
              placeholder={copy.driverNamePlaceholder}
              className="min-h-[44px] rounded-xl border border-[#D4DAD2] bg-[#FAFBF9] px-3 text-xs font-semibold text-[#141A15] focus:border-emerald-600 focus:bg-white focus:outline-none"
            />
            <input
              type="tel"
              dir="ltr"
              value={driverProfile.phone}
              onChange={(e) =>
                setDriverProfile((prev) => ({ ...prev, phone: e.target.value }))
              }
              placeholder={copy.driverPhonePlaceholder}
              className="min-h-[44px] rounded-xl border border-[#D4DAD2] bg-[#FAFBF9] px-3 text-xs font-semibold tabular-nums text-[#141A15] focus:border-emerald-600 focus:bg-white focus:outline-none"
            />
            <button
              type="button"
              onClick={handleSaveDriverProfile}
              className="min-h-[44px] rounded-xl bg-[#141A15] px-4 text-xs font-bold text-white transition-colors hover:bg-[#2A332D]"
            >
              {copy.saveDriverProfile}
            </button>
          </div>
        </section>

        {/* Queue Tabs */}
        <div className="grid grid-cols-2 gap-2 rounded-2xl border border-[#E4E7E2] bg-white p-1.5">
          <button
            type="button"
            data-testid="driver-tab-ready"
            onClick={() => setActiveTab('ready')}
            className={`min-h-[46px] rounded-xl px-3 text-xs font-extrabold transition-colors tabular-nums ${
              activeTab === 'ready'
                ? 'bg-emerald-700 text-white shadow-xs'
                : 'text-[#4E5750] hover:bg-[#F3F5F2]'
            }`}
          >
            {copy.readyForPickupTab} ({readyOrders.length})
          </button>
          <button
            type="button"
            data-testid="driver-tab-active"
            onClick={() => setActiveTab('active')}
            className={`min-h-[46px] rounded-xl px-3 text-xs font-extrabold transition-colors tabular-nums ${
              activeTab === 'active'
                ? 'bg-emerald-700 text-white shadow-xs'
                : 'text-[#4E5750] hover:bg-[#F3F5F2]'
            }`}
          >
            {copy.activeTripsTab} ({activeTrips.length})
          </button>
        </div>

        {/* Orders Queue List */}
        {ordersLoading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-7 w-7 animate-spin text-emerald-700" />
          </div>
        ) : displayedOrders.length === 0 ? (
          <div className="rounded-2xl border border-[#E4E7E2] bg-white px-6 py-12 text-center">
            <Bike
              className="mx-auto h-8 w-8 text-emerald-600/60"
              aria-hidden="true"
            />
            <p className="mt-3 text-sm font-semibold text-[#566058]">
              {copy.noOrdersInQueue}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {displayedOrders.map((order) => {
              const customerLoc = resolveOrderCustomerLocation(order);
              const mapsUrl =
                order.googleMapsUrl ||
                (customerLoc
                  ? `https://maps.google.com/?q=${customerLoc.lat},${customerLoc.lng}`
                  : '');
              const codTotal =
                typeof order.codTotal === 'number'
                  ? order.codTotal
                  : Math.max(0, order.grandTotal - (order.walletUsed ?? 0));
              const isBusy = busyOrderId === order.id;

              return (
                <article
                  key={order.id}
                  data-testid={`driver-order-card-${order.id}`}
                  className="rounded-2xl border border-[#E4E7E2] bg-white p-4 shadow-2xs sm:p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#ECEFEA] pb-3.5">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-base font-extrabold text-[#141A15] tabular-nums">
                          {order.orderNumber}
                        </span>
                        <span
                          className={`rounded-lg px-2.5 py-0.5 text-[11px] font-bold ${
                            order.status === 'On the Way'
                              ? 'bg-emerald-100 text-emerald-900'
                              : 'bg-amber-100 text-amber-900'
                          }`}
                        >
                          {order.status === 'On the Way'
                            ? copy.onTheWayBadge
                            : order.status}
                        </span>
                      </div>
                      <p className="mt-1 text-sm font-bold text-[#141A15]">
                        {order.customerName}
                      </p>
                      <p className="mt-0.5 text-xs text-[#566058]">
                        {order.addressText}
                        {order.buildingNotes ? ` · ${order.buildingNotes}` : ''}
                      </p>
                      <p className="mt-1 text-[11px] text-[#6B756D]">
                        {formatOrderTimestamp(order.createdAtMs, language)}
                      </p>
                    </div>

                    <div className="text-start sm:text-end">
                      <p className="font-display text-lg font-extrabold text-emerald-700 tabular-nums">
                        {formatIqd(codTotal, language)}
                      </p>
                    </div>
                  </div>

                  {/* Live Map Preview for Active Trips */}
                  {order.status === 'On the Way' && (
                    <LiveDriverTrackerMap
                      order={order}
                      language={language}
                      skipLiveFirestore={isDemoMode}
                    />
                  )}

                  {/* Quick Call & Maps Row */}
                  <div className="mt-3.5 grid grid-cols-2 gap-2">
                    <a
                      href={`tel:+${order.phoneNormalized}`}
                      className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#D4DAD2] bg-[#FAFBF9] px-3 text-xs font-bold text-[#141A15] hover:bg-[#ECEFEA]"
                    >
                      <Phone className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                      <span>{copy.callCustomer}</span>
                    </a>
                    {mapsUrl ? (
                      <a
                        href={mapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
                      >
                        <MapPin className="h-4 w-4" aria-hidden="true" />
                        <span>{copy.openInMaps}</span>
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    ) : (
                      <div className="flex min-h-[44px] items-center justify-center rounded-xl border border-dashed border-[#D4DAD2] px-3 text-xs text-[#78827A]">
                        GPS N/A
                      </div>
                    )}
                  </div>

                  {/* Primary Action CTA */}
                  <div className="mt-3">
                    {order.status === 'On the Way' ? (
                      <button
                        type="button"
                        data-testid={`driver-deliver-btn-${order.id}`}
                        disabled={isBusy}
                        onClick={() => void handleMarkDelivered(order)}
                        className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-[#141A15] px-4 text-sm font-extrabold text-white shadow-xs transition-transform hover:bg-[#232C25] active:scale-[0.98] disabled:opacity-60"
                      >
                        {isBusy ? (
                          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        ) : (
                          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        )}
                        <span>{copy.markDelivered}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        data-testid={`driver-confirm-pickup-btn-${order.id}`}
                        disabled={isBusy}
                        onClick={() => void handleConfirmPickup(order)}
                        className="flex min-h-[52px] w-full flex-col items-center justify-center rounded-xl bg-emerald-600 px-4 py-2 text-white shadow-sm transition-transform hover:bg-emerald-700 active:scale-[0.98] disabled:opacity-60"
                      >
                        <span className="inline-flex items-center gap-2 text-sm font-extrabold">
                          {isBusy ? (
                            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                          ) : (
                            <Navigation className="h-4 w-4" aria-hidden="true" />
                          )}
                          <span>{copy.confirmPickup}</span>
                        </span>
                        <span className="text-[11px] font-medium text-emerald-100">
                          {copy.confirmPickupSubtitle}
                        </span>
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
