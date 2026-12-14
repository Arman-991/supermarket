import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Crosshair, Loader2, MapPin } from 'lucide-react';
import { APP_CONFIG } from '../config/appConfig';
import type { GpsCoordinates, Language } from '../types/grocery';
import { ERBIL_DEFAULT_COORDS } from '../utils/onboardingLogic';

interface LogoPinMapProps {
  language: Language;
  value: GpsCoordinates;
  onChange: (coords: GpsCoordinates) => void;
}

const MAP_COPY = {
  ku: {
    useCurrentLocation: 'شوێنی ئێستام بەکاربهێنە',
    locating: 'دۆزینەوەی شوێن...',
    pinnedBadge: 'شوێن دیاریکرا ✓',
    tapOrDragHint: 'پەنجە لەسەر نەخشەکە دابنێ یان نیشانەکە ڕابکێشە بۆ دیاریکردنی ماڵەکەت',
    gpsDenied: 'ڕێگەپێدانی GPS ڕەتکرایەوە — دەتوانیت ڕاستەوخۆ پەنجە لەسەر نەخشەکە دابنێیت',
    loadingMap: 'بارکردنی نەخشەی هەولێر...',
  },
  ar: {
    useCurrentLocation: 'استخدام موقعي الحالي',
    locating: 'جاري تحديد الموقع...',
    pinnedBadge: 'تم تثبيت الموقع ✓',
    tapOrDragHint: 'اضغط على الخريطة أو اسحب الدبوس لتحديد موقع التوصيل بدقة',
    gpsDenied: 'تم رفض إذن الموقع — يمكنك الضغط مباشرة على الخريطة للتحديد',
    loadingMap: 'جاري تحميل خريطة أربيل...',
  },
  en: {
    useCurrentLocation: 'Use Current Location',
    locating: 'Locating...',
    pinnedBadge: 'Location Pinned ✓',
    tapOrDragHint: `Tap anywhere on the map or drag the ${APP_CONFIG.brandName} pin to your exact doorstep`,
    gpsDenied: 'Location permission denied — tap or drag the pin directly on the map',
    loadingMap: 'Loading Erbil map...',
  },
} as const;

export function LogoPinMap({ language, value, onChange }: LogoPinMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<import('leaflet').Map | null>(null);
  const markerRef = useRef<import('leaflet').Marker | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const [mapReady, setMapReady] = useState(false);
  const [locating, setLocating] = useState(false);
  const [gpsError, setGpsError] = useState(false);
  const [userPinned, setUserPinned] = useState(
    () =>
      Math.abs(value.lat - ERBIL_DEFAULT_COORDS.lat) > 0.0002 ||
      Math.abs(value.lng - ERBIL_DEFAULT_COORDS.lng) > 0.0002
  );

  const copy = MAP_COPY[language] ?? MAP_COPY.ku;

  useEffect(() => {
    let cancelled = false;
    let mapInstance: import('leaflet').Map | null = null;

    async function initMap() {
      const [leafletModule] = await Promise.all([
        import('leaflet'),
        import('leaflet/dist/leaflet.css'),
      ]);
      if (cancelled || !containerRef.current) return;

      const L = leafletModule.default ?? leafletModule;

      mapInstance = L.map(containerRef.current, {
        center: [value.lat, value.lng],
        zoom: 14,
        zoomControl: true,
        attributionControl: false,
      });

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        subdomains: ['a', 'b', 'c'],
      }).addTo(mapInstance);

      const logoPinIcon = L.divIcon({
        className: 'snap-logo-pin-icon',
        html: `
          <div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-100%);pointer-events:auto;">
            <div style="width:44px;height:44px;border-radius:9999px;background:#ffffff;padding:3px;border:3px solid #059669;box-shadow:0 8px 18px rgba(5,150,105,0.38);display:flex;align-items:center;justify-content:center;overflow:hidden;">
              <img src="${APP_CONFIG.logoUrl}" alt="${APP_CONFIG.brandName}" style="width:100%;height:100%;object-fit:cover;border-radius:9999px;" />
            </div>
            <div style="width:0;height:0;border-left:8px solid transparent;border-right:8px solid transparent;border-top:11px solid #059669;margin-top:-2px;filter:drop-shadow(0 3px 3px rgba(0,0,0,0.22));"></div>
          </div>
        `,
        iconSize: [0, 0],
        iconAnchor: [0, 0],
      });

      const marker = L.marker([value.lat, value.lng], {
        icon: logoPinIcon,
        draggable: true,
        keyboard: true,
        title: APP_CONFIG.brandName,
      }).addTo(mapInstance);

      marker.on('dragend', () => {
        const pos = marker.getLatLng();
        setUserPinned(true);
        onChangeRef.current({
          lat: Number(pos.lat.toFixed(6)),
          lng: Number(pos.lng.toFixed(6)),
        });
      });

      mapInstance.on('click', (e: import('leaflet').LeafletMouseEvent) => {
        const nextLat = Number(e.latlng.lat.toFixed(6));
        const nextLng = Number(e.latlng.lng.toFixed(6));
        marker.setLatLng([nextLat, nextLng]);
        setUserPinned(true);
        onChangeRef.current({ lat: nextLat, lng: nextLng });
      });

      mapRef.current = mapInstance;
      markerRef.current = marker;
      setMapReady(true);

      // Ensure tiles render cleanly inside modal animations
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
      markerRef.current = null;
    };
    // Mount map once; subsequent value updates pan marker via separate effect
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const marker = markerRef.current;
    const map = mapRef.current;
    if (!marker || !map) return;
    const cur = marker.getLatLng();
    if (
      Math.abs(cur.lat - value.lat) > 0.00001 ||
      Math.abs(cur.lng - value.lng) > 0.00001
    ) {
      marker.setLatLng([value.lat, value.lng]);
      map.panTo([value.lat, value.lng], { animate: true });
    }
  }, [value.lat, value.lng]);

  const handleLocateMe = () => {
    setGpsError(false);
    if (!('geolocation' in navigator)) {
      setGpsError(true);
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const next = {
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        };
        onChange(next);
        setUserPinned(true);
        if (mapRef.current) {
          mapRef.current.setView([next.lat, next.lng], 16, { animate: true });
        }
        setLocating(false);
      },
      () => {
        setGpsError(true);
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 60_000 }
    );
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          data-testid="onboarding-use-gps-btn"
          disabled={locating}
          onClick={handleLocateMe}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-xs font-bold text-emerald-800 transition-colors hover:bg-emerald-100 active:scale-95 disabled:opacity-60"
        >
          {locating ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" aria-hidden="true" />
          ) : (
            <Crosshair className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          )}
          <span>{locating ? copy.locating : copy.useCurrentLocation}</span>
        </button>

        <span
          data-testid="onboarding-pin-coords"
          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600/10 px-2.5 py-1 text-[11px] font-bold text-emerald-800 tabular-nums"
        >
          {userPinned ? (
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
          ) : (
            <MapPin className="h-3.5 w-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
          )}
          <span>
            {copy.pinnedBadge} ({value.lat.toFixed(4)}, {value.lng.toFixed(4)})
          </span>
        </span>
      </div>

      <div
        data-testid="onboarding-logo-map"
        className="relative h-56 w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-100"
      >
        <div ref={containerRef} className="h-full w-full z-0" />
        {!mapReady && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-100/95 text-xs font-semibold text-slate-500">
            <Loader2 className="h-5 w-5 animate-spin text-emerald-600" aria-hidden="true" />
            <span>{copy.loadingMap}</span>
          </div>
        )}
      </div>

      <p className="text-[11px] leading-relaxed text-slate-500">{copy.tapOrDragHint}</p>

      {gpsError && (
        <p className="rounded-xl bg-amber-50 px-3 py-2 text-[11px] font-medium text-amber-800">
          {copy.gpsDenied}
        </p>
      )}
    </div>
  );
}
