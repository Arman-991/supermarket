import { useEffect, useMemo, useRef, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { Clock, Loader2, MapPin, Navigation, Phone } from 'lucide-react';
import { db } from '../lib/firebase';
import { DELIVERY_TRACKING_AR } from '../i18n/ar';
import { DELIVERY_TRACKING_EN } from '../i18n/en';
import { DELIVERY_TRACKING_KU, type DeliveryTrackingCopy } from '../i18n/ku';
import type { DriverLocation, GpsCoordinates, Language, OrderRecord } from '../types/grocery';
import {
  computeRemainingEtaMinutes,
  formatEstimatedArrivalClock,
  resolveOrderCustomerLocation,
  sanitizeDriverLocation,
} from '../utils/deliveryTrackingLogic';
import { ERBIL_DEFAULT_COORDS } from '../utils/onboardingLogic';

interface LiveDriverTrackerMapProps {
  order: OrderRecord;
  language: Language;
  /** Disables Firestore onSnapshot when rendering local preview/demo data */
  skipLiveFirestore?: boolean;
}

interface LiveOrderTrackingSnapshot {
  driverName?: string;
  driverPhone?: string;
  estimatedDeliveryMinutes?: number;
  estimatedArrivalAt?: number;
  driverLocation?: DriverLocation | null;
  customerLocation: GpsCoordinates | null;
}

const COPY_BY_LANG: Record<Language, DeliveryTrackingCopy> = {
  ku: DELIVERY_TRACKING_KU,
  ar: DELIVERY_TRACKING_AR,
  en: DELIVERY_TRACKING_EN,
};

function escapeHtml(raw: string): string {
  return raw
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function buildCustomerPinHtml(label: string): string {
  const safeLabel = escapeHtml(label);
  return `
    <div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-100%);pointer-events:auto;">
      <div style="background:#064e3b;color:#ffffff;font-size:11px;font-weight:700;padding:3px 9px;border-radius:9999px;white-space:nowrap;box-shadow:0 4px 10px rgba(6,78,59,0.28);margin-bottom:4px;border:1.5px solid #ffffff;">
        ${safeLabel}
      </div>
      <div style="width:34px;height:34px;border-radius:9999px;background:#059669;border:3px solid #ffffff;box-shadow:0 6px 14px rgba(5,150,105,0.4);display:flex;align-items:center;justify-content:center;color:#ffffff;">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/>
          <circle cx="12" cy="10" r="3"/>
        </svg>
      </div>
      <div style="width:0;height:0;border-left:6px solid transparent;border-right:6px solid transparent;border-top:8px solid #059669;margin-top:-2px;"></div>
    </div>
  `;
}

function buildMotorcycleMarkerHtml(label: string): string {
  const safeLabel = escapeHtml(label);
  return `
    <div style="position:relative;display:flex;align-items:center;justify-content:center;width:54px;height:54px;transform:translate(-50%,-50%);" aria-label="${safeLabel}">
      <span class="animate-ping" style="position:absolute;inset:4px;border-radius:9999px;background:rgba(16,185,129,0.42);"></span>
      <span style="position:relative;display:flex;align-items:center;justify-content:center;width:44px;height:44px;border-radius:9999px;background:#ffffff;border:3px solid #059669;box-shadow:0 8px 20px rgba(5,150,105,0.42);color:#047857;">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <circle cx="5.5" cy="17.5" r="3"/>
          <circle cx="18.5" cy="17.5" r="3"/>
          <path d="M15 6h2.5l2 6.5"/>
          <path d="M12 17.5V14l-3-3 4-3 2 3h2"/>
          <path d="M8.5 17.5h7"/>
          <path d="M5 11.5h4"/>
        </svg>
      </span>
    </div>
  `;
}

export function LiveDriverTrackerMap({
  order,
  language,
  skipLiveFirestore = false,
}: LiveDriverTrackerMapProps) {
  const copy = COPY_BY_LANG[language] ?? COPY_BY_LANG.ku;

  const [liveData, setLiveData] = useState<LiveOrderTrackingSnapshot>(() => ({
    driverName: order.driverName,
    driverPhone: order.driverPhone,
    estimatedDeliveryMinutes: order.estimatedDeliveryMinutes,
    estimatedArrivalAt: order.estimatedArrivalAt,
    driverLocation: sanitizeDriverLocation(order.driverLocation),
    customerLocation: resolveOrderCustomerLocation(order),
  }));

  // Keep local state in sync when parent order prop updates
  useEffect(() => {
    setLiveData((prev) => ({
      driverName: order.driverName ?? prev.driverName,
      driverPhone: order.driverPhone ?? prev.driverPhone,
      estimatedDeliveryMinutes:
        order.estimatedDeliveryMinutes ?? prev.estimatedDeliveryMinutes,
      estimatedArrivalAt: order.estimatedArrivalAt ?? prev.estimatedArrivalAt,
      driverLocation:
        sanitizeDriverLocation(order.driverLocation) ?? prev.driverLocation,
      customerLocation:
        resolveOrderCustomerLocation(order) ?? prev.customerLocation,
    }));
    setNowMs(Date.now());
  }, [order]);

  // Real-time Firestore document listener on orders/{orderId}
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
          driverName:
            typeof d.driverName === 'string' && d.driverName.trim()
              ? d.driverName
              : order.driverName,
          driverPhone:
            typeof d.driverPhone === 'string' && d.driverPhone.trim()
              ? d.driverPhone
              : order.driverPhone,
          estimatedDeliveryMinutes:
            typeof d.estimatedDeliveryMinutes === 'number'
              ? d.estimatedDeliveryMinutes
              : order.estimatedDeliveryMinutes,
          estimatedArrivalAt:
            typeof d.estimatedArrivalAt === 'number'
              ? d.estimatedArrivalAt
              : order.estimatedArrivalAt,
          driverLocation: sanitizeDriverLocation(d.driverLocation),
          customerLocation: loc ?? resolveOrderCustomerLocation(order),
        });
      },
      () => {
        // Silently retain latest prop/state snapshot if offline or unauthenticated
      }
    );

    return () => unsub();
  }, [order, skipLiveFirestore]);

  // Refresh dynamic ETA countdown every 15 seconds
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, []);

  const remainingMins = useMemo(
    () =>
      computeRemainingEtaMinutes(
        liveData.estimatedArrivalAt,
        liveData.estimatedDeliveryMinutes,
        nowMs
      ),
    [liveData.estimatedArrivalAt, liveData.estimatedDeliveryMinutes, nowMs]
  );

  const arrivalClock = useMemo(
    () => formatEstimatedArrivalClock(liveData.estimatedArrivalAt, language),
    [liveData.estimatedArrivalAt, language]
  );

  const etaHeadline =
    remainingMins <= 2
      ? copy.arrivingVerySoon
      : copy.arrivingInMins.replace('{mins}', String(remainingMins));

  const customerCoords: GpsCoordinates =
    liveData.customerLocation ?? ERBIL_DEFAULT_COORDS;
  const driverLoc = liveData.driverLocation ?? null;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const leafletRef = useRef<typeof import('leaflet') | null>(null);
  const mapRef = useRef<import('leaflet').Map | null>(null);
  const customerMarkerRef = useRef<import('leaflet').Marker | null>(null);
  const driverMarkerRef = useRef<import('leaflet').Marker | null>(null);
  const polylineRef = useRef<import('leaflet').Polyline | null>(null);
  const hasFittedBoundsRef = useRef(false);

  const [mapReady, setMapReady] = useState(false);

  // Lazy-load Leaflet only when this tracking component mounts
  useEffect(() => {
    let cancelled = false;
    let mapInstance: import('leaflet').Map | null = null;

    async function initMap() {
      const [leafletModule] = await Promise.all([
        import('leaflet'),
        import('leaflet/dist/leaflet.css'),
      ]);
      if (cancelled || !containerRef.current) return;

      const L = (leafletModule.default ?? leafletModule) as typeof import('leaflet');
      leafletRef.current = L;

      mapInstance = L.map(containerRef.current, {
        center: [customerCoords.lat, customerCoords.lng],
        zoom: 15,
        zoomControl: false,
        attributionControl: false,
      });

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        subdomains: ['a', 'b', 'c'],
      }).addTo(mapInstance);

      const customerIcon = L.divIcon({
        className: 'suppermart-customer-dest-pin',
        html: buildCustomerPinHtml(copy.yourLocation),
        iconSize: [0, 0],
        iconAnchor: [0, 0],
      });

      customerMarkerRef.current = L.marker(
        [customerCoords.lat, customerCoords.lng],
        {
          icon: customerIcon,
          interactive: false,
          zIndexOffset: 200,
        }
      ).addTo(mapInstance);

      mapRef.current = mapInstance;
      setMapReady(true);

      window.setTimeout(() => {
        mapInstance?.invalidateSize();
      }, 180);
    }

    void initMap();

    return () => {
      cancelled = true;
      if (mapInstance) {
        mapInstance.remove();
      }
      mapRef.current = null;
      customerMarkerRef.current = null;
      driverMarkerRef.current = null;
      polylineRef.current = null;
      hasFittedBoundsRef.current = false;
    };
    // Mount map once; coordinates & markers update reactively below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update customer pin if coordinates or language change
  useEffect(() => {
    const L = leafletRef.current;
    const marker = customerMarkerRef.current;
    if (!L || !marker) return;
    marker.setLatLng([customerCoords.lat, customerCoords.lng]);
    marker.setIcon(
      L.divIcon({
        className: 'suppermart-customer-dest-pin',
        html: buildCustomerPinHtml(copy.yourLocation),
        iconSize: [0, 0],
        iconAnchor: [0, 0],
      })
    );
  }, [copy.yourLocation, customerCoords.lat, customerCoords.lng, mapReady]);

  // Update live motorcycle marker, dashed emerald route line, and fitBounds
  useEffect(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    if (!L || !map || !mapReady) return;

    if (!driverLoc) {
      if (driverMarkerRef.current) {
        driverMarkerRef.current.remove();
        driverMarkerRef.current = null;
      }
      if (polylineRef.current) {
        polylineRef.current.remove();
        polylineRef.current = null;
      }
      map.setView([customerCoords.lat, customerCoords.lng], 15, {
        animate: true,
      });
      return;
    }

    const driverLatLng: [number, number] = [driverLoc.lat, driverLoc.lng];
    const customerLatLng: [number, number] = [
      customerCoords.lat,
      customerCoords.lng,
    ];

    if (!driverMarkerRef.current) {
      const motoIcon = L.divIcon({
        className: 'suppermart-driver-moto-icon',
        html: buildMotorcycleMarkerHtml(copy.driverLocationLabel),
        iconSize: [0, 0],
        iconAnchor: [0, 0],
      });
      driverMarkerRef.current = L.marker(driverLatLng, {
        icon: motoIcon,
        interactive: false,
        zIndexOffset: 500,
      }).addTo(map);
    } else {
      driverMarkerRef.current.setLatLng(driverLatLng);
    }

    if (!polylineRef.current) {
      polylineRef.current = L.polyline([driverLatLng, customerLatLng], {
        color: '#059669',
        weight: 3.5,
        opacity: 0.85,
        dashArray: '8 8',
      }).addTo(map);
    } else {
      polylineRef.current.setLatLngs([driverLatLng, customerLatLng]);
    }

    const bounds = L.latLngBounds([driverLatLng, customerLatLng]);
    if (!hasFittedBoundsRef.current || !map.getBounds().contains(driverLatLng)) {
      map.fitBounds(bounds, {
        paddingTopLeft: [44, 82],
        paddingBottomRight: [44, 38],
        maxZoom: 16,
        animate: hasFittedBoundsRef.current,
      });
      hasFittedBoundsRef.current = true;
    }
  }, [
    copy.driverLocationLabel,
    customerCoords.lat,
    customerCoords.lng,
    driverLoc,
    mapReady,
  ]);

  return (
    <section
      data-testid={`live-driver-tracker-${order.id}`}
      className="mt-4 space-y-2.5"
      aria-label={copy.driverOnTheWay}
    >
      {/* Emerald Live ETA & Driver Banner */}
      <div className="rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-600 to-emerald-700 p-3.5 text-white shadow-sm sm:p-4">
        <div className="flex flex-wrap items-start justify-between gap-2.5">
          <div className="min-w-0 space-y-1">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-bold tracking-wide text-emerald-50">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-200 opacity-85" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-white" />
              </span>
              <span>{copy.onTheWayBadge}</span>
            </div>

            <p
              data-testid={`live-eta-headline-${order.id}`}
              className="font-display text-base font-extrabold tracking-tight text-white tabular-nums sm:text-lg"
            >
              {etaHeadline}
            </p>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-emerald-100">
              {arrivalClock && (
                <span
                  data-testid={`live-eta-clock-${order.id}`}
                  className="inline-flex items-center gap-1 font-bold text-white tabular-nums"
                >
                  <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{copy.estClockPrefix}</span>
                  <bdi dir="ltr">{arrivalClock}</bdi>
                </span>
              )}
              <span className="inline-flex items-center gap-1">
                <Navigation className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{liveData.driverName || 'Suppermart Driver'}</span>
              </span>
            </div>
          </div>

          {liveData.driverPhone && (
            <a
              href={`tel:${liveData.driverPhone.replace(/\s+/g, '')}`}
              data-testid={`live-call-driver-btn-${order.id}`}
              className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl bg-white px-3.5 text-xs font-extrabold text-emerald-800 shadow-xs transition-transform hover:bg-emerald-50 active:scale-95"
            >
              <Phone className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{copy.callDriver}</span>
            </a>
          )}
        </div>
      </div>

      {/* Live Motorcycle Leaflet Map */}
      <div
        data-testid={`live-driver-map-${order.id}`}
        className="suppermart-live-driver-map relative h-60 w-full overflow-hidden rounded-2xl border border-emerald-200 bg-emerald-50/60"
      >
        <div ref={containerRef} className="z-0 h-full w-full" />

        {!mapReady && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-emerald-50/90 text-xs font-semibold text-emerald-900">
            <Loader2
              className="h-5 w-5 animate-spin text-emerald-600"
              aria-hidden="true"
            />
            <span>{copy.loadingLiveMap}</span>
          </div>
        )}

        {mapReady && !driverLoc && (
          <div
            data-testid={`live-driver-fallback-badge-${order.id}`}
            className="pointer-events-none absolute inset-x-3 bottom-3 z-[400] flex items-center justify-center"
          >
            <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-white/95 px-3.5 py-2 text-xs font-bold text-emerald-900 shadow-md backdrop-blur-xs">
              <MapPin
                className="h-4 w-4 shrink-0 text-emerald-600"
                aria-hidden="true"
              />
              <span>
                {copy.driverOnWayEtaFallback.replace(
                  '{mins}',
                  String(remainingMins)
                )}
              </span>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
