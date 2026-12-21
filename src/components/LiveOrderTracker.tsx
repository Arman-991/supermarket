import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  ChevronDown,
  ChevronUp,
  Crosshair,
  Layers,
  Loader2,
  Map as MapIcon,
  MapPin,
  MessageCircle,
  Package,
  Phone,
  RefreshCw,
  SignalLow,
  Truck,
} from 'lucide-react';
import { RiderScooterIcon } from './icons/MarketIcons';
import { db } from '../lib/firebase';
import type {
  DriverLocation,
  GpsCoordinates,
  Language,
  OrderRecord,
  OrderStatus,
} from '../types/grocery';
import {
  computeDeliveryProgressPercent,
  computeLiveDistanceAndEta,
  computeRemainingEtaMinutes,
  formatEstimatedArrivalClock,
  formatLiveDistanceStatus,
  formatUpdatedAgo,
  resolveOrderCustomerLocation,
  sanitizeDriverLocation,
} from '../utils/deliveryTrackingLogic';
import { ERBIL_DEFAULT_COORDS } from '../utils/onboardingLogic';
import { mapCustomerVisibleStatus } from '../utils/supermarketLogic';

export interface LiveOrderTrackerProps {
  order: OrderRecord;
  language: Language;
  variant?: 'full' | 'compact';
  onOpenOrders?: () => void;
  /** Disables Firestore onSnapshot when rendering local demo/preview data */
  skipLiveFirestore?: boolean;
}

interface LiveOrderSnapshotState {
  status: OrderStatus;
  driverName?: string;
  driverPhone?: string;
  zoneId?: string;
  addressText?: string;
  landmarkNote?: string;
  liveDistanceKm?: number;
  liveEtaMinutes?: number;
  estimatedDeliveryMinutes?: number;
  estimatedArrivalAt?: number;
  distanceKm?: number;
  driverLocation?: DriverLocation | null;
  customerLocation: GpsCoordinates | null;
}

const TRACKER_COPY = {
  ku: {
    liveBadge: 'شوێنپێی زیندوو',
    arrivingBadge: 'شۆفێر گەیشتە نزیکت!',
    orderPrefix: 'داواکاری',
    movingToward: 'بەرەو',
    yourHome: 'شوێنەکەت',
    storeLabel: 'کۆگای Suppermart',
    driverLabel: 'شۆفێر',
    defaultDriver: 'شۆفێری Suppermart',
    callDriver: 'پەیوەندی',
    whatsappDriver: 'واتساپ',
    lowDataModeBtn: 'دۆخی داتای کەم',
    showMapBtn: 'نیشاندانی نەخشە',
    reloadMapBtn: 'بارکردنەوەی نەخشە',
    recenterMap: 'ناوەندکردن',
    loadingMap: 'نەخشەی زیندوو باردەبێت…',
    tileFallbackHint: 'ئینتەرنێت خاوە — دۆخی دەقی داتای کەم چالاکە',
    viewOrderDetails: 'بینینی داواکاری',
    expandMap: 'نەخشەی زیندوو',
    collapseMap: 'شاردنەوەی نەخشە',
    arrivalClockPrefix: 'کاتی گەیشتن',
    waitingGps: 'چاوەڕوانی نیشانەی GPS ی شۆفێر…',
    stagePending: 'داواکاری وەرگیرا',
    stagePacking: 'کۆگا خەریکی کۆکردنەوەیە',
    stageReady: 'ئامادەیە و چاوەڕێی شۆفێرە',
    stageOnWay: 'شۆفێر بەڕێوەیە',
    stageDelivered: 'داواکاری گەیەندرا',
    streetMap: 'نەخشە',
    satellite: 'سەتەلایت',
  },
  ar: {
    liveBadge: 'تتبع مباشر',
    arrivingBadge: 'السائق قريب جداً منك!',
    orderPrefix: 'الطلب',
    movingToward: 'متجه إلى',
    yourHome: 'موقعك',
    storeLabel: 'مخزن Suppermart',
    driverLabel: 'السائق',
    defaultDriver: 'سائق Suppermart',
    callDriver: 'اتصال',
    whatsappDriver: 'واتساب',
    lowDataModeBtn: 'وضع البيانات المنخفضة',
    showMapBtn: 'عرض الخريطة',
    reloadMapBtn: 'إعادة تحميل الخريطة',
    recenterMap: 'توسيط الخريطة',
    loadingMap: 'جاري تحميل الخريطة المباشرة…',
    tileFallbackHint: 'الاتصال ضعيف — تم تفعيل التتبع النصي السريع',
    viewOrderDetails: 'عرض الطلب',
    expandMap: 'الخريطة المباشرة',
    collapseMap: 'إخفاء الخريطة',
    arrivalClockPrefix: 'الوصول المتوقع',
    waitingGps: 'بانتظار إشارة GPS من السائق…',
    stagePending: 'تم استلام الطلب',
    stagePacking: 'جاري التجهيز في المخزن',
    stageReady: 'جاهز وبانتظار السائق',
    stageOnWay: 'السائق في الطريق',
    stageDelivered: 'تم التوصيل',
    streetMap: 'خريطة',
    satellite: 'قمر صناعي',
  },
  en: {
    liveBadge: 'Live Tracking',
    arrivingBadge: 'Driver Arriving Now!',
    orderPrefix: 'Order',
    movingToward: 'Moving toward',
    yourHome: 'Your Location',
    storeLabel: 'Suppermart Store',
    driverLabel: 'Driver',
    defaultDriver: 'Suppermart Driver',
    callDriver: 'Call',
    whatsappDriver: 'WhatsApp',
    lowDataModeBtn: 'Low-Data Text Mode',
    showMapBtn: 'Show Live Map',
    reloadMapBtn: 'Reload Map',
    recenterMap: 'Recenter',
    loadingMap: 'Loading live delivery map…',
    tileFallbackHint: 'Slow mobile connection — Low-Data Text Mode active',
    viewOrderDetails: 'View Order',
    expandMap: 'Live Map',
    collapseMap: 'Hide Map',
    arrivalClockPrefix: 'ETA',
    waitingGps: 'Waiting for driver GPS signal…',
    stagePending: 'Order Received',
    stagePacking: 'Warehouse Packing',
    stageReady: 'Ready for Driver Pickup',
    stageOnWay: 'Driver On the Way',
    stageDelivered: 'Order Delivered',
    streetMap: 'Street',
    satellite: 'Satellite',
  },
} as const;

const TRACKER_STREET_TILE_PRIMARY =
  'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png';
const TRACKER_STREET_TILE_FALLBACK = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const TRACKER_SATELLITE_TILE =
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';

function escapeHtml(raw: string): string {
  return raw
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function normalizeWhatsAppDigits(phone: string): string {
  const digits = phone.replace(/[^\d]/g, '');
  if (digits.startsWith('00')) return digits.slice(2);
  if (digits.startsWith('07') && digits.length === 11) return `964${digits.slice(1)}`;
  return digits;
}

function buildCustomerHomePinHtml(label: string): string {
  const safeLabel = escapeHtml(label);
  return `
    <div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-100%);pointer-events:auto;">
      <div style="background:#064e3b;color:#ffffff;font-size:11px;font-weight:700;padding:3px 9px;border-radius:9999px;white-space:nowrap;box-shadow:0 4px 10px rgba(6,78,59,0.28);margin-bottom:4px;border:1.5px solid #ffffff;">
        ${safeLabel}
      </div>
      <div style="width:40px;height:40px;border-radius:9999px;background:#ffffff;border:3px solid #059669;box-shadow:0 6px 14px rgba(5,150,105,0.42);display:flex;align-items:center;justify-content:center;overflow:hidden;">
        <img src="/logo-icon.png" alt="" style="width:28px;height:28px;object-fit:contain;" />
      </div>
      <div style="width:0;height:0;border-left:6px solid transparent;border-right:6px solid transparent;border-top:8px solid #059669;margin-top:-2px;"></div>
    </div>
  `;
}

function buildDriverMotorcyclePinHtml(label: string): string {
  const safeLabel = escapeHtml(label);
  return `
    <div style="position:relative;display:flex;align-items:center;justify-content:center;width:54px;height:54px;transform:translate(-50%,-50%);" aria-label="${safeLabel}">
      <span class="animate-ping" style="position:absolute;inset:4px;border-radius:9999px;background:rgba(16,185,129,0.45);"></span>
      <span style="position:relative;display:flex;align-items:center;justify-content:center;width:44px;height:44px;border-radius:9999px;background:#2E6F40;border:3px solid #ffffff;box-shadow:0 8px 20px rgba(46,111,64,0.45);color:#ffffff;">
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <circle cx="6.5" cy="17.5" r="2.75" />
          <circle cx="17.5" cy="17.5" r="2.75" />
          <path d="M9.25 17.5H13l2-6h2.5" />
          <path d="M5 12.5h5.5l1.5 5" />
          <path d="M13.5 7.5H16l1.5 4" />
          <path d="M4.5 9.5h4" />
        </svg>
      </span>
    </div>
  `;
}

export function LiveOrderTracker({
  order,
  language,
  variant = 'full',
  onOpenOrders,
  skipLiveFirestore = false,
}: LiveOrderTrackerProps) {
  const copy = TRACKER_COPY[language] ?? TRACKER_COPY.ku;

  const [liveData, setLiveData] = useState<LiveOrderSnapshotState>(() => ({
    status: order.status,
    driverName: order.driverName,
    driverPhone: order.driverPhone,
    zoneId: order.zoneId,
    addressText: order.addressText,
    landmarkNote: order.landmarkNote,
    liveDistanceKm: order.liveDistanceKm,
    liveEtaMinutes: order.liveEtaMinutes,
    estimatedDeliveryMinutes: order.estimatedDeliveryMinutes,
    estimatedArrivalAt: order.estimatedArrivalAt,
    distanceKm: order.distanceKm,
    driverLocation: sanitizeDriverLocation(order.driverLocation),
    customerLocation: resolveOrderCustomerLocation(order),
  }));

  // Keep snapshot synced when parent order prop changes
  useEffect(() => {
    setLiveData((prev) => ({
      status: order.status ?? prev.status,
      driverName: order.driverName ?? prev.driverName,
      driverPhone: order.driverPhone ?? prev.driverPhone,
      zoneId: order.zoneId ?? prev.zoneId,
      addressText: order.addressText || prev.addressText,
      landmarkNote: order.landmarkNote ?? prev.landmarkNote,
      liveDistanceKm:
        typeof order.liveDistanceKm === 'number'
          ? order.liveDistanceKm
          : prev.liveDistanceKm,
      liveEtaMinutes:
        typeof order.liveEtaMinutes === 'number'
          ? order.liveEtaMinutes
          : prev.liveEtaMinutes,
      estimatedDeliveryMinutes:
        order.estimatedDeliveryMinutes ?? prev.estimatedDeliveryMinutes,
      estimatedArrivalAt: order.estimatedArrivalAt ?? prev.estimatedArrivalAt,
      distanceKm: order.distanceKm ?? prev.distanceKm,
      driverLocation:
        sanitizeDriverLocation(order.driverLocation) ?? prev.driverLocation,
      customerLocation:
        resolveOrderCustomerLocation(order) ?? prev.customerLocation,
    }));
    setNowMs(Date.now());
  }, [order]);

  // Direct Firestore onSnapshot subscription on orders/{orderId}
  useEffect(() => {
    if (skipLiveFirestore || !order.id || order.id.startsWith('demo-')) {
      return;
    }

    const orderRef = doc(db, 'orders', order.id);
    const unsub = onSnapshot(
      orderRef,
      (snap) => {
        if (!snap.exists()) return;
        const d = snap.data();
        const loc =
          d.location &&
          typeof d.location.lat === 'number' &&
          typeof d.location.lng === 'number'
            ? { lat: d.location.lat, lng: d.location.lng }
            : d.gps &&
                typeof d.gps.lat === 'number' &&
                typeof d.gps.lng === 'number'
              ? { lat: d.gps.lat, lng: d.gps.lng }
              : null;

        setLiveData({
          status:
            typeof d.status === 'string' ? (d.status as OrderStatus) : order.status,
          driverName:
            typeof d.driverName === 'string' && d.driverName.trim()
              ? d.driverName
              : order.driverName,
          driverPhone:
            typeof d.driverPhone === 'string' && d.driverPhone.trim()
              ? d.driverPhone
              : order.driverPhone,
          zoneId:
            typeof d.zoneId === 'string' && d.zoneId.trim()
              ? d.zoneId
              : order.zoneId,
          addressText:
            typeof d.addressText === 'string' && d.addressText.trim()
              ? d.addressText
              : order.addressText,
          landmarkNote:
            typeof d.landmarkNote === 'string' && d.landmarkNote.trim()
              ? d.landmarkNote
              : order.landmarkNote,
          liveDistanceKm:
            typeof d.liveDistanceKm === 'number' && Number.isFinite(d.liveDistanceKm)
              ? Number(d.liveDistanceKm.toFixed(2))
              : undefined,
          liveEtaMinutes:
            typeof d.liveEtaMinutes === 'number' && Number.isFinite(d.liveEtaMinutes)
              ? Math.max(1, Math.round(d.liveEtaMinutes))
              : undefined,
          estimatedDeliveryMinutes:
            typeof d.estimatedDeliveryMinutes === 'number'
              ? d.estimatedDeliveryMinutes
              : order.estimatedDeliveryMinutes,
          estimatedArrivalAt:
            typeof d.estimatedArrivalAt === 'number'
              ? d.estimatedArrivalAt
              : order.estimatedArrivalAt,
          distanceKm:
            typeof d.distanceKm === 'number' ? d.distanceKm : order.distanceKm,
          driverLocation: sanitizeDriverLocation(d.driverLocation),
          customerLocation: loc ?? resolveOrderCustomerLocation(order),
        });
        setNowMs(Date.now());
      },
      () => {
        // Retain latest snapshot cleanly on transient offline errors
      }
    );

    return () => unsub();
  }, [order, skipLiveFirestore]);

  const visibleStatus = mapCustomerVisibleStatus(liveData.status);
  const isOnTheWay = visibleStatus === 'On the Way';

  // Live relative-time ticker ("Updated 3s ago") while driver is on the way
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  useEffect(() => {
    if (!isOnTheWay) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 3000);
    return () => window.clearInterval(timer);
  }, [isOnTheWay]);

  const customerCoords: GpsCoordinates =
    liveData.customerLocation ?? ERBIL_DEFAULT_COORDS;
  const driverLoc = liveData.driverLocation ?? null;

  // Compute live distance & ETA from Firestore fields or fallback live Haversine
  const computedLive = useMemo(() => {
    if (!driverLoc) return null;
    return computeLiveDistanceAndEta(
      driverLoc.lat,
      driverLoc.lng,
      customerCoords.lat,
      customerCoords.lng
    );
  }, [driverLoc, customerCoords.lat, customerCoords.lng]);

  const liveDistanceKm =
    typeof liveData.liveDistanceKm === 'number'
      ? liveData.liveDistanceKm
      : computedLive?.liveDistanceKm ?? null;

  const liveEtaMinutes =
    typeof liveData.liveEtaMinutes === 'number'
      ? liveData.liveEtaMinutes
      : computedLive?.liveEtaMinutes ??
        computeRemainingEtaMinutes(
          liveData.estimatedArrivalAt,
          liveData.estimatedDeliveryMinutes,
          nowMs
        );

  const initialDistanceKmRef = useRef<number | null>(null);
  useEffect(() => {
    if (
      typeof liveDistanceKm === 'number' &&
      Number.isFinite(liveDistanceKm) &&
      (initialDistanceKmRef.current === null || liveDistanceKm > initialDistanceKmRef.current)
    ) {
      initialDistanceKmRef.current = Math.max(liveDistanceKm, liveData.distanceKm ?? 0);
    }
  }, [liveDistanceKm, liveData.distanceKm]);

  const distanceStatus = useMemo(
    () => formatLiveDistanceStatus(liveDistanceKm, liveEtaMinutes, language),
    [liveDistanceKm, liveEtaMinutes, language]
  );

  // Trigger a gentle one-time vibration when driver first enters the 300m arrival radius
  const vibratedOrderIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (!isOnTheWay || !distanceStatus.isArrivingSoon) return;
    if (vibratedOrderIdRef.current === order.id) return;
    vibratedOrderIdRef.current = order.id;
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate([200, 100, 200]);
      }
    } catch {
      // Ignore browsers that disallow vibrate
    }
  }, [isOnTheWay, distanceStatus.isArrivingSoon, order.id]);

  const updatedAgoLabel = useMemo(
    () => formatUpdatedAgo(driverLoc?.updatedAt, nowMs, language),
    [driverLoc?.updatedAt, nowMs, language]
  );

  const arrivalClock = useMemo(
    () => formatEstimatedArrivalClock(liveData.estimatedArrivalAt, language),
    [liveData.estimatedArrivalAt, language]
  );

  const progressPercent = useMemo(
    () =>
      computeDeliveryProgressPercent(
        liveDistanceKm,
        initialDistanceKmRef.current ?? liveData.distanceKm ?? 4.0
      ),
    [liveDistanceKm, liveData.distanceKm]
  );

  const destinationLabel = useMemo(() => {
    const parts = [liveData.zoneId, liveData.addressText]
      .map((s) => (s || '').trim())
      .filter(Boolean);
    return parts.length > 0 ? parts.join(' — ') : copy.yourHome;
  }, [liveData.zoneId, liveData.addressText, copy.yourHome]);

  // Low-data text mode toggle + tile error fallback + compact map expansion + layer toggle
  const [lowDataMode, setLowDataMode] = useState(false);
  const [tileErrorTriggered, setTileErrorTriggered] = useState(false);
  const [compactMapExpanded, setCompactMapExpanded] = useState(false);
  const [mapReloadCounter, setMapReloadCounter] = useState(0);
  const [mapLayerMode, setMapLayerMode] = useState<'street' | 'satellite'>('street');

  const shouldRenderMap =
    isOnTheWay &&
    !lowDataMode &&
    (variant === 'full' || compactMapExpanded);

  // Direct zero-API-key Leaflet refs
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const activeTileLayerRef = useRef<L.TileLayer | null>(null);
  const customerMarkerRef = useRef<L.Marker | null>(null);
  const driverMarkerRef = useRef<L.Marker | null>(null);
  const polylineRef = useRef<L.Polyline | null>(null);
  const hasFittedBoundsRef = useRef(false);
  const [mapReady, setMapReady] = useState(false);

  const attachTrackerTileLayer = useCallback(
    (mapInstance: L.Map, mode: 'street' | 'satellite') => {
      if (activeTileLayerRef.current) {
        mapInstance.removeLayer(activeTileLayerRef.current);
        activeTileLayerRef.current = null;
      }

      if (mode === 'satellite') {
        const satLayer = L.tileLayer(TRACKER_SATELLITE_TILE, {
          maxZoom: 19,
          attribution: '&copy; Esri',
        });
        satLayer.addTo(mapInstance);
        activeTileLayerRef.current = satLayer;
        return;
      }

      let switchedToOsm = false;
      let osmErrorCount = 0;

      const voyagerLayer = L.tileLayer(TRACKER_STREET_TILE_PRIMARY, {
        subdomains: 'abcd',
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap &copy; CARTO',
      });

      voyagerLayer.on('tileerror', () => {
        if (switchedToOsm || !mapRef.current) return;
        switchedToOsm = true;
        if (activeTileLayerRef.current === voyagerLayer) {
          mapRef.current.removeLayer(voyagerLayer);
        }
        const osmLayer = L.tileLayer(TRACKER_STREET_TILE_FALLBACK, {
          maxZoom: 19,
          attribution: '&copy; OpenStreetMap',
        });
        osmLayer.on('tileerror', () => {
          osmErrorCount += 1;
          if (osmErrorCount >= 6) {
            setTileErrorTriggered(true);
            setLowDataMode(true);
          }
        });
        osmLayer.addTo(mapRef.current);
        activeTileLayerRef.current = osmLayer;
      });

      voyagerLayer.addTo(mapInstance);
      activeTileLayerRef.current = voyagerLayer;
    },
    []
  );

  // Initialize Leaflet directly with free zero-API-key CartoDB Voyager / OSM / Esri tiles
  useEffect(() => {
    if (!shouldRenderMap || !mapContainerRef.current) {
      setMapReady(false);
      return;
    }

    const mapInstance = L.map(mapContainerRef.current, {
      center: [customerCoords.lat, customerCoords.lng],
      zoom: 15,
      zoomControl: false,
      attributionControl: false,
    });

    mapRef.current = mapInstance;
    attachTrackerTileLayer(mapInstance, mapLayerMode);

    const customerIcon = L.divIcon({
      className: 'suppermart-live-home-pin',
      html: buildCustomerHomePinHtml(copy.yourHome),
      iconSize: [0, 0],
      iconAnchor: [0, 0],
    });

    customerMarkerRef.current = L.marker(
      [customerCoords.lat, customerCoords.lng],
      {
        icon: customerIcon,
        interactive: false,
        zIndexOffset: 250,
      }
    ).addTo(mapInstance);

    setMapReady(true);

    const resizeTimer = window.setTimeout(() => {
      mapInstance.invalidateSize();
    }, 160);

    return () => {
      window.clearTimeout(resizeTimer);
      mapInstance.remove();
      mapRef.current = null;
      activeTileLayerRef.current = null;
      customerMarkerRef.current = null;
      driverMarkerRef.current = null;
      polylineRef.current = null;
      hasFittedBoundsRef.current = false;
      setMapReady(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shouldRenderMap, mapReloadCounter]);

  // Swap Street / Satellite layers cleanly without destroying map state
  useEffect(() => {
    if (!mapReady || !mapRef.current) return;
    attachTrackerTileLayer(mapRef.current, mapLayerMode);
  }, [attachTrackerTileLayer, mapLayerMode, mapReady]);

  // Keep customer home pin updated without remounting map
  useEffect(() => {
    const marker = customerMarkerRef.current;
    if (!marker || !mapReady) return;
    marker.setLatLng([customerCoords.lat, customerCoords.lng]);
    marker.setIcon(
      L.divIcon({
        className: 'suppermart-live-home-pin',
        html: buildCustomerHomePinHtml(copy.yourHome),
        iconSize: [0, 0],
        iconAnchor: [0, 0],
      })
    );
  }, [copy.yourHome, customerCoords.lat, customerCoords.lng, mapReady]);

  // Smoothly update motorcycle pin, dashed emerald polyline & fitBounds every 5s without remounting
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    if (!driverLoc) {
      if (driverMarkerRef.current) {
        driverMarkerRef.current.remove();
        driverMarkerRef.current = null;
      }
      if (polylineRef.current) {
        polylineRef.current.remove();
        polylineRef.current = null;
      }
      map.setView([customerCoords.lat, customerCoords.lng], 15, { animate: true });
      return;
    }

    const driverLatLng: [number, number] = [driverLoc.lat, driverLoc.lng];
    const customerLatLng: [number, number] = [customerCoords.lat, customerCoords.lng];

    if (!driverMarkerRef.current) {
      const driverIcon = L.divIcon({
        className: 'suppermart-live-driver-pin',
        html: buildDriverMotorcyclePinHtml(liveData.driverName || copy.defaultDriver),
        iconSize: [0, 0],
        iconAnchor: [0, 0],
      });
      driverMarkerRef.current = L.marker(driverLatLng, {
        icon: driverIcon,
        interactive: false,
        zIndexOffset: 500,
      }).addTo(map);
    } else {
      driverMarkerRef.current.setLatLng(driverLatLng);
    }

    if (!polylineRef.current) {
      polylineRef.current = L.polyline([driverLatLng, customerLatLng], {
        color: '#059669',
        weight: 4,
        opacity: 0.85,
        dashArray: '8 10',
      }).addTo(map);
    } else {
      polylineRef.current.setLatLngs([driverLatLng, customerLatLng]);
    }

    const bounds = L.latLngBounds([driverLatLng, customerLatLng]);
    map.fitBounds(bounds, {
      padding: [45, 45],
      maxZoom: 16,
      animate: hasFittedBoundsRef.current,
    });
    hasFittedBoundsRef.current = true;
  }, [
    driverLoc,
    customerCoords.lat,
    customerCoords.lng,
    liveData.driverName,
    copy.defaultDriver,
    mapReady,
  ]);

  const handleRecenter = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;
    if (driverLoc) {
      const bounds = L.latLngBounds([
        [driverLoc.lat, driverLoc.lng],
        [customerCoords.lat, customerCoords.lng],
      ]);
      map.fitBounds(bounds, { padding: [45, 45], maxZoom: 16, animate: true });
    } else {
      map.setView([customerCoords.lat, customerCoords.lng], 15, { animate: true });
    }
  }, [driverLoc, customerCoords.lat, customerCoords.lng]);

  const handleReloadMap = useCallback(() => {
    setTileErrorTriggered(false);
    setLowDataMode(false);
    setMapReloadCounter((c) => c + 1);
  }, []);

  const driverDisplayName = liveData.driverName?.trim() || copy.defaultDriver;
  const driverTelHref = liveData.driverPhone
    ? `tel:${liveData.driverPhone.replace(/\s+/g, '')}`
    : '';
  const driverWaDigits = liveData.driverPhone
    ? normalizeWhatsAppDigits(liveData.driverPhone)
    : '';
  const driverWaHref = driverWaDigits
    ? `https://wa.me/${driverWaDigits}?text=${encodeURIComponent(
        `${order.orderNumber} — ${destinationLabel}`
      )}`
    : '';

  // Non-"On the Way" active orders (Pending, Packing, Ready for Pickup)
  if (!isOnTheWay) {
    const stageText =
      visibleStatus === 'Packing'
        ? copy.stagePacking
        : visibleStatus === 'Ready for Pickup'
          ? copy.stageReady
          : visibleStatus === 'Delivered'
            ? copy.stageDelivered
            : copy.stagePending;

    return (
      <section
        data-testid={`live-order-tracker-${order.id}`}
        className="overflow-hidden rounded-2xl border border-emerald-200 bg-white shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              {visibleStatus === 'Ready for Pickup' ? (
                <Truck className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Package className="h-5 w-5" aria-hidden="true" />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-100 px-2 py-0.5 text-[11px] font-extrabold text-emerald-900">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-600" />
                  {stageText}
                </span>
                <span className="font-mono text-xs font-bold text-slate-500 tabular-nums">
                  #{order.orderNumber}
                </span>
              </div>
              <p className="mt-1 truncate text-xs font-medium text-slate-600">
                {destinationLabel}
              </p>
            </div>
          </div>

          {onOpenOrders && (
            <button
              type="button"
              onClick={onOpenOrders}
              data-testid="live-tracker-open-orders-btn"
              className="inline-flex min-h-[40px] shrink-0 items-center justify-center rounded-xl bg-emerald-600 px-3.5 text-xs font-extrabold text-white shadow-2xs transition hover:bg-emerald-700 active:scale-95"
            >
              {copy.viewOrderDetails}
            </button>
          )}
        </div>
      </section>
    );
  }

  // "On the Way" — High-Visibility Live Text Tracker + Lazy-Loaded Leaflet Map + Low-Data Fallback
  return (
    <section
      data-testid={`live-order-tracker-${order.id}`}
      className={`overflow-hidden rounded-2xl border shadow-sm transition-colors ${
        distanceStatus.isArrivingSoon
          ? 'border-emerald-500 bg-emerald-50/70 ring-2 ring-emerald-400/50'
          : 'border-emerald-200 bg-white'
      }`}
    >
      {/* 1. Always-On Low-Data Live Text Status Header */}
      <div
        className={`px-4 py-3.5 ${
          distanceStatus.isArrivingSoon
            ? 'bg-gradient-to-r from-emerald-700 via-emerald-600 to-teal-600 text-white'
            : 'border-b border-emerald-100 bg-gradient-to-r from-emerald-50/90 to-white text-slate-900'
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-2.5">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                data-testid="live-tracker-status-pill"
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-extrabold ${
                  distanceStatus.isArrivingSoon
                    ? 'animate-pulse bg-white text-emerald-800 shadow-xs'
                    : 'bg-emerald-600 text-white'
                }`}
              >
                {distanceStatus.isArrivingSoon ? (
                  <Truck className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-200" />
                )}
                <span>
                  {distanceStatus.isArrivingSoon
                    ? copy.arrivingBadge
                    : copy.liveBadge}
                </span>
              </span>
              {arrivalClock && !distanceStatus.isArrivingSoon && (
                <span className="text-[11px] font-bold text-emerald-800 tabular-nums">
                  {copy.arrivalClockPrefix}: {arrivalClock}
                </span>
              )}
            </div>

            <h3
              data-testid="live-tracker-distance-headline"
              className={`mt-2 font-display text-base font-black leading-snug tracking-tight tabular-nums sm:text-lg ${
                distanceStatus.isArrivingSoon ? 'text-white' : 'text-slate-900'
              }`}
            >
              {distanceStatus.headline}
            </h3>

            <p
              data-testid="live-tracker-subtitle"
              className={`mt-1 text-xs font-semibold ${
                distanceStatus.isArrivingSoon
                  ? 'text-emerald-50'
                  : 'text-slate-600'
              }`}
            >
              {copy.orderPrefix} #{order.orderNumber} • {copy.movingToward}{' '}
              {destinationLabel} • {updatedAgoLabel}
            </p>
          </div>

          {/* Toggle Low-Data Text Mode or Expand/Collapse compact map */}
          <div className="flex shrink-0 items-center gap-1.5">
            {variant === 'compact' ? (
              <button
                type="button"
                onClick={() => {
                  setLowDataMode(false);
                  setCompactMapExpanded((v) => !v);
                }}
                data-testid="live-tracker-compact-map-toggle"
                className={`inline-flex min-h-[38px] items-center gap-1 rounded-xl px-3 text-xs font-extrabold transition active:scale-95 ${
                  distanceStatus.isArrivingSoon
                    ? 'bg-white/20 text-white hover:bg-white/30'
                    : 'border border-emerald-200 bg-white text-emerald-800 hover:bg-emerald-50'
                }`}
              >
                <MapIcon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {compactMapExpanded ? copy.collapseMap : copy.expandMap}
                </span>
                {compactMapExpanded ? (
                  <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  if (lowDataMode) {
                    handleReloadMap();
                  } else {
                    setLowDataMode(true);
                  }
                }}
                data-testid="live-tracker-low-data-toggle"
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3 text-xs font-extrabold transition active:scale-95 ${
                  distanceStatus.isArrivingSoon
                    ? 'bg-white/20 text-white hover:bg-white/30'
                    : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {lowDataMode ? (
                  <>
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{copy.reloadMapBtn}</span>
                  </>
                ) : (
                  <>
                    <SignalLow className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{copy.lowDataModeBtn}</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 2. Low-Data Text Progress Track OR Interactive Lazy-Loaded Leaflet Map */}
      {lowDataMode || (variant === 'compact' && !compactMapExpanded) ? (
        <div
          data-testid="live-tracker-low-data-bar"
          className="bg-slate-50/90 px-4 py-3.5"
        >
          {tileErrorTriggered && (
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-bold text-amber-900">
              <span className="inline-flex items-center gap-1.5">
                <SignalLow className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {copy.tileFallbackHint}
              </span>
              <button
                type="button"
                onClick={handleReloadMap}
                className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[11px] font-extrabold text-amber-900 shadow-2xs hover:bg-amber-100"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                <span>{copy.reloadMapBtn}</span>
              </button>
            </div>
          )}

          {/* Clean Zero-Bandwidth Route Progress Bar: Store -> Your Location */}
          <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-3">
            <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-slate-600">
              <span className="inline-flex items-center gap-1 truncate">
                <Package className="h-3.5 w-3.5 shrink-0 text-[#2E6F40]" aria-hidden="true" />
                <span className="truncate">{copy.storeLabel}</span>
              </span>
              <span className="inline-flex items-center gap-1 truncate text-[#2E6F40]">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-[#2E6F40]" aria-hidden="true" />
                <span className="truncate">{copy.yourHome}</span>
              </span>
            </div>

            <div className="relative mt-3 h-3 w-full rounded-full bg-[#E5F1E8]">
              <div
                className="h-full rounded-full bg-[#2E6F40] transition-all duration-700"
                style={{ width: `${progressPercent}%` }}
              />
              <span
                aria-hidden="true"
                className="absolute top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full border-2 border-[#2E6F40] bg-white text-[#2E6F40] shadow-sm transition-all duration-700"
                style={{
                  insetInlineStart: `calc(${progressPercent}% - 14px)`,
                }}
              >
                <RiderScooterIcon className="h-4 w-4" />
              </span>
            </div>

            <div className="mt-2.5 flex items-center justify-between gap-2 text-[11px] font-bold text-slate-500 tabular-nums">
              <span>{distanceStatus.shortBadge}</span>
              <span>{updatedAgoLabel}</span>
            </div>
          </div>
        </div>
      ) : (
        <div className="p-3">
          <div
            data-testid="live-tracker-map-frame"
            className="relative h-56 w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 sm:h-64"
          >
            <div ref={mapContainerRef} className="z-0 h-full w-full" />

            {!mapReady && (
              <div className="absolute inset-0 z-10 flex items-center justify-center gap-2 bg-slate-100/90 text-xs font-bold text-slate-600">
                <Loader2 className="h-4 w-4 animate-spin text-emerald-600" aria-hidden="true" />
                <span>{copy.loadingMap}</span>
              </div>
            )}

            {mapReady && !driverLoc && (
              <div className="pointer-events-none absolute inset-x-3 bottom-3 z-[400] flex justify-center">
                <span className="rounded-full border border-slate-200 bg-white/95 px-3 py-1.5 text-[11px] font-bold text-slate-700 shadow-sm">
                  {copy.waitingGps}
                </span>
              </div>
            )}

            {mapReady && (
              <>
                <div
                  role="group"
                  aria-label="Map layer"
                  className="absolute start-2.5 top-2.5 z-[400] inline-flex items-center rounded-xl border border-slate-200/90 bg-white/95 p-0.5 shadow-sm backdrop-blur-xs"
                >
                  <button
                    type="button"
                    aria-pressed={mapLayerMode === 'street'}
                    onClick={() => setMapLayerMode('street')}
                    className={`inline-flex min-h-[30px] items-center gap-1 rounded-lg px-2 text-[11px] font-bold transition-colors ${
                      mapLayerMode === 'street'
                        ? 'bg-[#059669] text-white'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <MapIcon className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>{copy.streetMap}</span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={mapLayerMode === 'satellite'}
                    onClick={() => setMapLayerMode('satellite')}
                    className={`inline-flex min-h-[30px] items-center gap-1 rounded-lg px-2 text-[11px] font-bold transition-colors ${
                      mapLayerMode === 'satellite'
                        ? 'bg-[#059669] text-white'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <Layers className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>{copy.satellite}</span>
                  </button>
                </div>

                <div className="absolute end-3 top-3 z-[400] flex flex-col gap-1.5">
                  <button
                    type="button"
                    onClick={handleRecenter}
                    aria-label={copy.recenterMap}
                    title={copy.recenterMap}
                    className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white/95 text-slate-700 shadow-sm hover:bg-emerald-50 hover:text-emerald-700 active:scale-95"
                  >
                    <Crosshair className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* 3. Driver Info + 1-Tap Call & WhatsApp Footer */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-100 bg-white px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#E5F1E8] text-[#2E6F40]">
            <RiderScooterIcon className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-slate-500">
              {copy.driverLabel}
            </p>
            <p className="truncate text-sm font-extrabold text-slate-900">
              {driverDisplayName}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {driverTelHref && (
            <a
              href={driverTelHref}
              data-testid={`live-tracker-call-${order.id}`}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-extrabold text-white shadow-2xs transition hover:bg-emerald-700 active:scale-95"
            >
              <Phone className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{copy.callDriver}</span>
            </a>
          )}
          {driverWaHref && (
            <a
              href={driverWaHref}
              target="_blank"
              rel="noopener noreferrer"
              data-testid={`live-tracker-whatsapp-${order.id}`}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-xs font-extrabold text-emerald-800 transition hover:bg-emerald-100 active:scale-95"
            >
              <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{copy.whatsappDriver}</span>
            </a>
          )}
          {onOpenOrders && (
            <button
              type="button"
              onClick={onOpenOrders}
              data-testid="live-tracker-open-orders-btn"
              className="inline-flex min-h-[40px] items-center rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-extrabold text-slate-700 transition hover:bg-slate-100 active:scale-95"
            >
              {copy.viewOrderDetails}
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
