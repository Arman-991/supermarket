import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Crosshair,
  Layers,
  Loader2,
  Map as MapIcon,
  MapPin,
} from 'lucide-react';
import 'leaflet/dist/leaflet.css';
import { APP_CONFIG } from '../config/appConfig';
import type { GpsCoordinates, Language } from '../types/grocery';
import { ERBIL_DEFAULT_COORDS } from '../utils/onboardingLogic';

export interface SuppermartMapPickerProps {
  language: Language;
  value: GpsCoordinates | null;
  onChange: (coords: GpsCoordinates) => void;
  /** Automatically attempt GPS detection once on mount when no saved coords exist yet */
  autoLocateOnMount?: boolean;
  /** Optional custom logo icon URL override */
  logoIconUrl?: string;
  /** Optional custom button label for GPS trigger */
  gpsButtonLabel?: string;
}

type MapLayerMode = 'street' | 'satellite';
type GpsBannerState = 'idle' | 'locating' | 'captured' | 'fallback';

const STREET_TILE_PRIMARY =
  'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png';
const STREET_TILE_FALLBACK = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const SATELLITE_IMAGERY_TILE =
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
const SATELLITE_LABELS_TILE =
  'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}';

const COPY = {
  ku: {
    useGps: 'بەکارهێنانی شوێنی GPS ی من',
    locating: 'دۆزینەوەی شوێنی GPS...',
    gpsCaptured: 'شوێنەکەت دیاریکرا',
    gpsFallbackBanner:
      'GPS کارناکات — نیشانەی Suppermart بە دەست بخەرە سەر ماڵەکەت',
    streetMap: 'نەخشە',
    satellite: 'سەتەلایت',
    pinSetPrefix: 'شوێن دانرا:',
    dragHint: 'نەخشەکە بجوڵێنە یان پەنجە بنێ بەسەر ماڵەکەت',
    loadingMap: 'بارکردنی نەخشە...',
    recenterGpsAria: 'دیاریکردنی شوێنی GPS',
  },
  ar: {
    useGps: 'استخدام موقع GPS الخاص بي',
    locating: 'جاري تحديد موقعك...',
    gpsCaptured: 'تم تحديد موقعك',
    gpsFallbackBanner:
      'GPS غير متاح — حرك دبوس Suppermart يدوياً إلى منزلك',
    streetMap: 'خريطة',
    satellite: 'قمر صناعي',
    pinSetPrefix: 'تم تثبيت الموقع:',
    dragHint: 'حرّك الخريطة أو اضغط على منزلك للتعديل',
    loadingMap: 'جاري تحميل الخريطة...',
    recenterGpsAria: 'تحديد موقع GPS',
  },
  en: {
    useGps: 'Use my GPS location',
    locating: 'Detecting GPS location...',
    gpsCaptured: 'Location pinned',
    gpsFallbackBanner:
      'GPS unavailable — move the Suppermart pin manually to your house',
    streetMap: 'Street Map',
    satellite: 'Satellite',
    pinSetPrefix: 'Pin Set:',
    dragHint: 'Drag map to adjust',
    loadingMap: 'Loading map...',
    recenterGpsAria: 'Use my GPS location',
  },
} as const;

export function SuppermartMapPicker({
  language,
  value,
  onChange,
  autoLocateOnMount = true,
  logoIconUrl,
  gpsButtonLabel,
}: SuppermartMapPickerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<import('leaflet').Map | null>(null);
  const leafletRef = useRef<typeof import('leaflet') | null>(null);
  const activeLayerGroupRef = useRef<import('leaflet').LayerGroup | null>(null);
  const onChangeRef = useRef(onChange);
  const valueRef = useRef(value);
  const autoLocateAttemptedRef = useRef(false);

  const [layerMode, setLayerMode] = useState<MapLayerMode>('street');
  const [mapReady, setMapReady] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [gpsState, setGpsState] = useState<GpsBannerState>(
    value ? 'captured' : 'idle'
  );
  const [liveCoords, setLiveCoords] = useState<GpsCoordinates>(
    () => value ?? { ...ERBIL_DEFAULT_COORDS }
  );

  onChangeRef.current = onChange;
  valueRef.current = value;

  const t = COPY[language] ?? COPY.ku;
  const resolvedLogoSrc = logoIconUrl?.trim() || APP_CONFIG.logoUrl;

  const applyTileLayer = useCallback((mode: MapLayerMode) => {
    const L = leafletRef.current;
    const map = mapRef.current;
    if (!L || !map) return;

    if (activeLayerGroupRef.current) {
      map.removeLayer(activeLayerGroupRef.current);
      activeLayerGroupRef.current = null;
    }

    const group = L.layerGroup();

    if (mode === 'satellite') {
      L.tileLayer(SATELLITE_IMAGERY_TILE, {
        maxZoom: 19,
        attribution: '&copy; Esri',
      }).addTo(group);

      L.tileLayer(SATELLITE_LABELS_TILE, {
        maxZoom: 19,
        opacity: 0.9,
        attribution: '&copy; Esri',
      }).addTo(group);
    } else {
      let switchedToOsmFallback = false;
      const voyager = L.tileLayer(STREET_TILE_PRIMARY, {
        subdomains: 'abcd',
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap &copy; CARTO',
      });

      voyager.on('tileerror', () => {
        if (switchedToOsmFallback || !activeLayerGroupRef.current) return;
        switchedToOsmFallback = true;
        L.tileLayer(STREET_TILE_FALLBACK, {
          maxZoom: 19,
          attribution: '&copy; OpenStreetMap',
        }).addTo(group);
      });

      voyager.addTo(group);
    }

    group.addTo(map);
    activeLayerGroupRef.current = group;
  }, []);

  const triggerGpsLocate = useCallback((silentFallback = false) => {
    const applyFallbackToManual = () => {
      const target = valueRef.current ?? { ...ERBIL_DEFAULT_COORDS };
      setGpsState('fallback');
      setLiveCoords(target);
      if (!valueRef.current) {
        onChangeRef.current(target);
      }
      if (mapRef.current) {
        mapRef.current.flyTo([target.lat, target.lng], 15, {
          animate: !silentFallback,
          duration: 0.55,
        });
      }
    };

    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      applyFallbackToManual();
      return;
    }

    setGpsState('locating');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const next: GpsCoordinates = {
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        };
        setGpsState('captured');
        setLiveCoords(next);
        onChangeRef.current(next);
        if (mapRef.current) {
          mapRef.current.flyTo([next.lat, next.lng], 17, {
            animate: true,
            duration: 0.65,
          });
        }
      },
      () => {
        applyFallbackToManual();
      },
      {
        enableHighAccuracy: true,
        timeout: 5000,
        maximumAge: 10000,
      }
    );
  }, []);

  // Initialize lazy-loaded Leaflet map
  useEffect(() => {
    let mounted = true;

    void import('leaflet').then((leafletModule) => {
      if (!mounted || !containerRef.current || mapRef.current) return;
      const L = leafletModule.default ?? leafletModule;
      leafletRef.current = L;

      const initial = valueRef.current ?? { ...ERBIL_DEFAULT_COORDS };
      const initialZoom = valueRef.current ? 16 : 15;

      const map = L.map(containerRef.current, {
        center: [initial.lat, initial.lng],
        zoom: initialZoom,
        zoomControl: false,
        attributionControl: false,
      });

      mapRef.current = map;
      applyTileLayer('street');

      map.on('movestart', () => {
        if (mounted) setIsDragging(true);
      });

      map.on('move', () => {
        if (!mounted) return;
        const c = map.getCenter();
        setLiveCoords({
          lat: Number(c.lat.toFixed(6)),
          lng: Number(c.lng.toFixed(6)),
        });
      });

      map.on('moveend', () => {
        if (!mounted) return;
        setIsDragging(false);
        const c = map.getCenter();
        const next: GpsCoordinates = {
          lat: Number(c.lat.toFixed(6)),
          lng: Number(c.lng.toFixed(6)),
        };
        setLiveCoords(next);
        onChangeRef.current(next);
      });

      // Tap anywhere on the map to glide smoothly to that house
      map.on('click', (e: import('leaflet').LeafletMouseEvent) => {
        if (!mounted) return;
        const targetZoom = Math.max(map.getZoom(), 17);
        map.flyTo([e.latlng.lat, e.latlng.lng], targetZoom, {
          animate: true,
          duration: 0.45,
        });
      });

      // Ensure Leaflet recalculates dimensions cleanly inside modals / drawers / flex layouts
      window.setTimeout(() => {
        if (mounted && mapRef.current) {
          mapRef.current.invalidateSize();
        }
      }, 150);

      setMapReady(true);

      // Automatic GPS detection on mount if user has no saved coordinates yet
      if (autoLocateOnMount && !valueRef.current && !autoLocateAttemptedRef.current) {
        autoLocateAttemptedRef.current = true;
        triggerGpsLocate(true);
      }
    });

    return () => {
      mounted = false;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
      activeLayerGroupRef.current = null;
    };
  }, [applyTileLayer, autoLocateOnMount, triggerGpsLocate]);

  // Switch Street / Satellite layers cleanly without destroying map state
  useEffect(() => {
    if (!mapReady) return;
    applyTileLayer(layerMode);
  }, [applyTileLayer, layerMode, mapReady]);

  // Sync map view if external `value` changes significantly (e.g. profile finishes loading)
  useEffect(() => {
    if (!value) return;
    setLiveCoords(value);
    const map = mapRef.current;
    if (!map) return;
    const center = map.getCenter();
    const diff =
      Math.abs(center.lat - value.lat) + Math.abs(center.lng - value.lng);
    if (diff > 0.0004) {
      map.setView([value.lat, value.lng], Math.max(map.getZoom(), 16), {
        animate: false,
      });
    }
  }, [value]);

  const handleZoom = (delta: number) => {
    const map = mapRef.current;
    if (!map) return;
    map.setZoom(Math.max(11, Math.min(19, map.getZoom() + delta)));
  };

  return (
    <div data-testid="suppermart-map-picker" className="space-y-2.5">
      {/* Primary GPS Action Button */}
      <button
        type="button"
        data-testid="map-picker-gps-btn"
        onClick={() => triggerGpsLocate(false)}
        disabled={gpsState === 'locating'}
        className={`flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border px-4 text-sm font-semibold transition-colors active:scale-[0.99] disabled:opacity-65 ${
          gpsState === 'captured' && value
            ? 'border-[#059669] bg-[#ECFDF5] text-[#065F46]'
            : 'border-[#059669] bg-white text-[#059669] hover:bg-[#ECFDF5]'
        }`}
      >
        {gpsState === 'locating' ? (
          <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
        ) : gpsState === 'captured' && value ? (
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
        ) : (
          <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
        )}
        <span>
          {gpsState === 'locating'
            ? t.locating
            : gpsButtonLabel ||
              (gpsState === 'captured' && value
                ? `${t.gpsCaptured} (${liveCoords.lat.toFixed(4)}, ${liveCoords.lng.toFixed(4)})`
                : t.useGps)}
        </span>
      </button>

      {/* Amber Fallback Helper Banner When GPS Is Unavailable / Blocked / Timed Out */}
      {gpsState === 'fallback' && (
        <div
          role="status"
          data-testid="map-picker-gps-fallback-banner"
          className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold leading-relaxed text-amber-900"
        >
          <AlertTriangle
            className="mt-0.5 h-4 w-4 shrink-0 text-amber-600"
            aria-hidden="true"
          />
          <span>{t.gpsFallbackBanner}</span>
        </div>
      )}

      {/* Interactive Map Canvas */}
      <div className="relative z-0 h-64 w-full overflow-hidden rounded-2xl border-2 border-slate-200 bg-slate-100 shadow-xs sm:h-72">
        <div ref={containerRef} className="h-full w-full" />

        {!mapReady && (
          <div className="absolute inset-0 z-[350] flex items-center justify-center gap-2 bg-slate-100/90 text-xs font-semibold text-slate-600">
            <Loader2
              className="h-5 w-5 animate-spin text-[#059669]"
              aria-hidden="true"
            />
            <span>{t.loadingMap}</span>
          </div>
        )}

        {/* Top-Start Layer Toggle: Street Map / Satellite */}
        <div
          role="group"
          aria-label="Map layer"
          className="absolute start-2.5 top-2.5 z-[400] inline-flex items-center rounded-xl border border-slate-200/90 bg-white/95 p-0.5 shadow-md backdrop-blur-xs"
        >
          <button
            type="button"
            data-testid="map-layer-street-btn"
            aria-pressed={layerMode === 'street'}
            onClick={() => setLayerMode('street')}
            className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-bold transition-colors ${
              layerMode === 'street'
                ? 'bg-[#059669] text-white shadow-2xs'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            <MapIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{t.streetMap}</span>
          </button>
          <button
            type="button"
            data-testid="map-layer-satellite-btn"
            aria-pressed={layerMode === 'satellite'}
            onClick={() => setLayerMode('satellite')}
            className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-bold transition-colors ${
              layerMode === 'satellite'
                ? 'bg-[#059669] text-white shadow-2xs'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            <Layers className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{t.satellite}</span>
          </button>
        </div>

        {/* Top-End Compact Zoom & Quick Re-center Controls */}
        <div className="absolute end-2.5 top-2.5 z-[400] flex flex-col gap-1.5">
          <div className="flex flex-col overflow-hidden rounded-xl border border-slate-200/90 bg-white/95 shadow-md backdrop-blur-xs">
            <button
              type="button"
              onClick={() => handleZoom(1)}
              aria-label="Zoom in"
              className="flex h-9 w-9 items-center justify-center text-base font-extrabold text-slate-800 hover:bg-slate-100 active:bg-slate-200"
            >
              +
            </button>
            <span className="h-px w-full bg-slate-200" aria-hidden="true" />
            <button
              type="button"
              onClick={() => handleZoom(-1)}
              aria-label="Zoom out"
              className="flex h-9 w-9 items-center justify-center text-base font-extrabold text-slate-800 hover:bg-slate-100 active:bg-slate-200"
            >
              −
            </button>
          </div>

          <button
            type="button"
            onClick={() => triggerGpsLocate(false)}
            disabled={gpsState === 'locating'}
            aria-label={t.recenterGpsAria}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200/90 bg-white/95 text-[#059669] shadow-md backdrop-blur-xs transition-transform hover:bg-emerald-50 active:scale-95 disabled:opacity-60"
          >
            {gpsState === 'locating' ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Crosshair className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>

        {/* Centered Suppermart Logo Pin Pointer (Stays Centered While Map Pans Underneath) */}
        <div className="pointer-events-none absolute inset-0 z-[390] flex items-center justify-center">
          <div
            className={`-mt-7 flex flex-col items-center transition-transform duration-150 ${
              isDragging ? '-translate-y-2 scale-105' : 'translate-y-0 scale-100'
            }`}
          >
            <div className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-full border-[3px] border-[#059669] bg-white shadow-lg ring-4 ring-emerald-500/20">
              <img
                src={resolvedLogoSrc}
                alt={APP_CONFIG.brandName}
                className="h-8 w-8 rounded-full object-contain"
              />
            </div>
            <div
              className="-mt-0.5 h-0 w-0 border-x-[7px] border-t-[10px] border-x-transparent border-t-[#059669]"
              aria-hidden="true"
            />
            <div
              className={`mt-0.5 h-1.5 rounded-full bg-slate-900/35 blur-[1px] transition-all ${
                isDragging ? 'w-3 opacity-60' : 'w-4 opacity-90'
              }`}
              aria-hidden="true"
            />
          </div>
        </div>

        {/* Bottom Compact Coordinate + Status Bar */}
        <div
          data-testid="map-picker-coords-bar"
          className="pointer-events-none absolute inset-x-2.5 bottom-2.5 z-[400] flex items-center justify-between gap-2 rounded-xl border border-slate-200/90 bg-white/95 px-3 py-2 text-[11px] font-semibold text-slate-800 shadow-md backdrop-blur-xs"
        >
          <span className="flex min-w-0 items-center gap-1.5 truncate">
            <span
              className="h-2 w-2 shrink-0 rounded-full bg-[#059669]"
              aria-hidden="true"
            />
            <span className="truncate">
              {t.pinSetPrefix}{' '}
              <span dir="ltr" className="font-mono font-bold tabular-nums text-slate-950">
                {liveCoords.lat.toFixed(5)}, {liveCoords.lng.toFixed(5)}
              </span>
            </span>
          </span>
          <span className="hidden shrink-0 text-[10px] font-medium text-slate-500 sm:inline">
            • {t.dragHint}
          </span>
        </div>
      </div>

      <p className="text-[11px] font-medium text-slate-500 sm:hidden">
        {t.dragHint}
      </p>
    </div>
  );
}
