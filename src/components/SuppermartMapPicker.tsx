import { useCallback, useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  AlertTriangle,
  CheckCircle2,
  Crosshair,
  ExternalLink,
  Layers,
  Loader2,
  Map as MapIcon,
  MapPin,
  Navigation,
  Search,
  X,
} from 'lucide-react';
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

interface NominatimResult {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
}

const OSM_STREET_TILE = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const CARTO_FALLBACK_TILE =
  'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png';
const SATELLITE_IMAGERY_TILE =
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';

const COPY = {
  ku: {
    useGps: 'بەکارهێنانی شوێنی GPS ی من',
    locating: 'دۆزینەوەی شوێنی GPS...',
    gpsCaptured: 'شوێنەکەت دیاریکرا',
    gpsFallbackBanner:
      'GPS کوژاوەیە — نیشانەی Suppermart بە دەست بخەرە سەر شوێنەکەت',
    streetMap: 'نەخشە',
    satellite: 'سەتەلایت',
    searchPlaceholder: 'گەڕان بۆ گەڕەک لە هەولێر (وەک: ئیمپایەر، عەنکاوە، دریم سیتی)...',
    searchBtn: 'گەڕان',
    noSearchResults: 'هیچ ئەنجامێک نەدۆزرایەوە — ناوی گەڕەکێکی تر بنووسە یان نەخشەکە بجوڵێنە',
    pinSetPrefix: 'شوێن دانرا:',
    dragHint: 'نەخشەکە بجوڵێنە یان پەنجە بنێ بەسەر ماڵەکەت',
    recenterGpsAria: 'دیاریکردنی شوێنی GPS',
    openInWaze: 'کردنەوە لە Waze',
  },
  ar: {
    useGps: 'استخدام موقع GPS الخاص بي',
    locating: 'جاري تحديد موقعك...',
    gpsCaptured: 'تم تحديد موقعك',
    gpsFallbackBanner:
      'GPS مغلق — اسحب دبوس Suppermart يدوياً إلى موقعك',
    streetMap: 'خريطة',
    satellite: 'قمر صناعي',
    searchPlaceholder: 'ابحث عن منطقة في أربيل (مثل: إمباير، عنكاوا، دريم سيتي)...',
    searchBtn: 'بحث',
    noSearchResults: 'لم يتم العثور على نتائج — جرب اسماً آخر أو حرّك الخريطة يدوياً',
    pinSetPrefix: 'تم تثبيت الموقع:',
    dragHint: 'حرّك الخريطة أو اضغط على منزلك للتعديل',
    recenterGpsAria: 'تحديد موقع GPS',
    openInWaze: 'فتح في Waze',
  },
  en: {
    useGps: 'Use My GPS',
    locating: 'Detecting GPS location...',
    gpsCaptured: 'Location pinned',
    gpsFallbackBanner:
      'GPS off — drag the Suppermart pin manually to your location',
    streetMap: 'Street',
    satellite: 'Satellite',
    searchPlaceholder: 'Search area in Erbil (e.g. Empire, Ankawa, Dream City)...',
    searchBtn: 'Search',
    noSearchResults: 'No matching area found — try another name or drag the map manually',
    pinSetPrefix: 'Pin Set:',
    dragHint: 'Drag map or tap your house to adjust',
    recenterGpsAria: 'Use My GPS',
    openInWaze: 'Open in Waze',
  },
} as const;

function sanitizeLogoSrc(raw?: string): string {
  const trimmed = (raw || '').trim();
  if (
    trimmed.startsWith('/') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('data:image/')
  ) {
    return trimmed.replace(/["'<>]/g, '');
  }
  return APP_CONFIG.logoUrl;
}

function buildSuppermartTeardropIcon(logoSrc: string): L.DivIcon {
  const safeLogo = sanitizeLogoSrc(logoSrc);
  return L.divIcon({
    className: 'suppermart-logo-pin-icon',
    html: `
      <div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-100%);pointer-events:auto;">
        <div style="position:relative;width:46px;height:46px;border-radius:9999px 9999px 9999px 4px;transform:rotate(-45deg);background:#ffffff;border:3px solid #059669;box-shadow:0 8px 20px rgba(5,150,105,0.42);display:flex;align-items:center;justify-content:center;overflow:hidden;">
          <img src="${safeLogo}" alt="Suppermart" style="width:30px;height:30px;border-radius:9999px;object-fit:contain;transform:rotate(45deg);" />
        </div>
        <div style="width:14px;height:5px;border-radius:9999px;background:rgba(15,23,42,0.32);margin-top:4px;"></div>
      </div>
    `,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

export function SuppermartMapPicker({
  language,
  value,
  onChange,
  autoLocateOnMount = true,
  logoIconUrl,
  gpsButtonLabel,
}: SuppermartMapPickerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const activeTileLayerRef = useRef<L.TileLayer | null>(null);
  const onChangeRef = useRef(onChange);
  const valueRef = useRef(value);
  const autoLocateAttemptedRef = useRef(false);
  const isMarkerDraggingRef = useRef(false);

  const [layerMode, setLayerMode] = useState<MapLayerMode>('street');
  const [gpsState, setGpsState] = useState<GpsBannerState>(
    value ? 'captured' : 'idle'
  );
  const [liveCoords, setLiveCoords] = useState<GpsCoordinates>(
    () => value ?? { ...ERBIL_DEFAULT_COORDS }
  );

  // Free OpenStreetMap Nominatim neighborhood/street search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<NominatimResult[]>([]);
  const [searchNotFound, setSearchNotFound] = useState(false);

  onChangeRef.current = onChange;
  valueRef.current = value;

  const t = COPY[language] ?? COPY.ku;
  const resolvedLogoSrc = sanitizeLogoSrc(logoIconUrl);

  const applyTileLayer = useCallback((mode: MapLayerMode) => {
    const map = mapRef.current;
    if (!map) return;

    if (activeTileLayerRef.current) {
      map.removeLayer(activeTileLayerRef.current);
      activeTileLayerRef.current = null;
    }

    if (mode === 'satellite') {
      const satelliteLayer = L.tileLayer(SATELLITE_IMAGERY_TILE, {
        maxZoom: 19,
        attribution: '&copy; Esri',
      });
      satelliteLayer.addTo(map);
      activeTileLayerRef.current = satelliteLayer;
      return;
    }

    let switchedToFallback = false;
    const osmLayer = L.tileLayer(OSM_STREET_TILE, {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors',
    });

    osmLayer.on('tileerror', () => {
      if (switchedToFallback || !mapRef.current) return;
      switchedToFallback = true;
      if (activeTileLayerRef.current === osmLayer) {
        mapRef.current.removeLayer(osmLayer);
      }
      const cartoLayer = L.tileLayer(CARTO_FALLBACK_TILE, {
        subdomains: 'abcd',
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap &copy; CARTO',
      });
      cartoLayer.addTo(mapRef.current);
      activeTileLayerRef.current = cartoLayer;
    });

    osmLayer.addTo(map);
    activeTileLayerRef.current = osmLayer;
  }, []);

  const triggerGpsLocate = useCallback((silentFallback = false) => {
    const applyFallbackToManual = () => {
      const target = valueRef.current ?? { ...ERBIL_DEFAULT_COORDS };
      setGpsState('fallback');
      setLiveCoords(target);
      if (!valueRef.current) {
        onChangeRef.current(target);
      }
      if (markerRef.current) {
        markerRef.current.setLatLng([target.lat, target.lng]);
      }
      if (mapRef.current) {
        mapRef.current.flyTo([target.lat, target.lng], 15, {
          animate: !silentFallback,
          duration: 0.5,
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
        if (markerRef.current) {
          markerRef.current.setLatLng([next.lat, next.lng]);
        }
        if (mapRef.current) {
          mapRef.current.flyTo([next.lat, next.lng], 17, {
            animate: true,
            duration: 0.6,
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

  // Initialize free zero-API-key OpenStreetMap Leaflet map immediately centered on Erbil (36.1911, 44.0092)
  useEffect(() => {
    const container = containerRef.current;
    if (!container || mapRef.current) return;

    const initial = valueRef.current ?? { ...ERBIL_DEFAULT_COORDS };
    const initialZoom = valueRef.current ? 16 : 15;

    const map = L.map(container, {
      center: [initial.lat, initial.lng],
      zoom: initialZoom,
      zoomControl: false,
      attributionControl: false,
    });

    mapRef.current = map;
    applyTileLayer('street');

    const marker = L.marker([initial.lat, initial.lng], {
      icon: buildSuppermartTeardropIcon(resolvedLogoSrc),
      draggable: true,
      zIndexOffset: 500,
    }).addTo(map);
    markerRef.current = marker;

    marker.on('dragstart', () => {
      isMarkerDraggingRef.current = true;
    });

    marker.on('drag', () => {
      const pos = marker.getLatLng();
      setLiveCoords({
        lat: Number(pos.lat.toFixed(6)),
        lng: Number(pos.lng.toFixed(6)),
      });
    });

    marker.on('dragend', () => {
      isMarkerDraggingRef.current = false;
      const pos = marker.getLatLng();
      const next: GpsCoordinates = {
        lat: Number(pos.lat.toFixed(6)),
        lng: Number(pos.lng.toFixed(6)),
      };
      setLiveCoords(next);
      onChangeRef.current(next);
      map.panTo([next.lat, next.lng], { animate: true });
    });

    map.on('move', () => {
      if (isMarkerDraggingRef.current) return;
      const c = map.getCenter();
      marker.setLatLng(c);
      setLiveCoords({
        lat: Number(c.lat.toFixed(6)),
        lng: Number(c.lng.toFixed(6)),
      });
    });

    map.on('moveend', () => {
      if (isMarkerDraggingRef.current) return;
      const c = map.getCenter();
      const next: GpsCoordinates = {
        lat: Number(c.lat.toFixed(6)),
        lng: Number(c.lng.toFixed(6)),
      };
      marker.setLatLng([next.lat, next.lng]);
      setLiveCoords(next);
      onChangeRef.current(next);
    });

    map.on('click', (e: L.LeafletMouseEvent) => {
      const next: GpsCoordinates = {
        lat: Number(e.latlng.lat.toFixed(6)),
        lng: Number(e.latlng.lng.toFixed(6)),
      };
      marker.setLatLng([next.lat, next.lng]);
      setLiveCoords(next);
      onChangeRef.current(next);
      map.flyTo([next.lat, next.lng], Math.max(map.getZoom(), 17), {
        animate: true,
        duration: 0.45,
      });
    });

    const resizeTimer = window.setTimeout(() => {
      map.invalidateSize();
    }, 150);

    if (autoLocateOnMount && !valueRef.current && !autoLocateAttemptedRef.current) {
      autoLocateAttemptedRef.current = true;
      triggerGpsLocate(true);
    }

    return () => {
      window.clearTimeout(resizeTimer);
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
      activeTileLayerRef.current = null;
    };
  }, [applyTileLayer, autoLocateOnMount, resolvedLogoSrc, triggerGpsLocate]);

  // Switch Street / Satellite layers cleanly without destroying map state
  useEffect(() => {
    if (!mapRef.current) return;
    applyTileLayer(layerMode);
  }, [applyTileLayer, layerMode]);

  // Sync map view & marker if external `value` changes significantly
  useEffect(() => {
    if (!value) return;
    setLiveCoords(value);
    const map = mapRef.current;
    const marker = markerRef.current;
    if (!map || !marker) return;
    const center = map.getCenter();
    const diff =
      Math.abs(center.lat - value.lat) + Math.abs(center.lng - value.lng);
    if (diff > 0.0004) {
      marker.setLatLng([value.lat, value.lng]);
      map.setView([value.lat, value.lng], Math.max(map.getZoom(), 16), {
        animate: false,
      });
    }
  }, [value]);

  const handleSearchArea = async () => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) return;
    setSearching(true);
    setSearchNotFound(false);
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(
        `${trimmed} Erbil Iraq`
      )}&limit=5`;
      const res = await fetch(url, {
        headers: {
          Accept: 'application/json',
        },
      });
      if (!res.ok) {
        setSearchResults([]);
        setSearchNotFound(true);
        return;
      }
      const data = (await res.json()) as NominatimResult[];
      const validResults = Array.isArray(data)
        ? data.filter(
            (item) =>
              item &&
              Number.isFinite(Number(item.lat)) &&
              Number.isFinite(Number(item.lon))
          )
        : [];
      setSearchResults(validResults);
      setSearchNotFound(validResults.length === 0);
    } catch {
      setSearchResults([]);
      setSearchNotFound(true);
    } finally {
      setSearching(false);
    }
  };

  const handleSelectSearchResult = (item: NominatimResult) => {
    const lat = Number(Number(item.lat).toFixed(6));
    const lng = Number(Number(item.lon).toFixed(6));
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
    const next: GpsCoordinates = { lat, lng };
    setLiveCoords(next);
    onChangeRef.current(next);
    setSearchResults([]);
    setSearchNotFound(false);
    setSearchQuery(item.display_name.split(',')[0] || searchQuery);
    if (markerRef.current) {
      markerRef.current.setLatLng([lat, lng]);
    }
    if (mapRef.current) {
      mapRef.current.flyTo([lat, lng], 16, {
        animate: true,
        duration: 0.65,
      });
    }
  };

  const handleZoom = (delta: number) => {
    const map = mapRef.current;
    if (!map) return;
    map.setZoom(Math.max(11, Math.min(19, map.getZoom() + delta)));
  };

  const wazeUrl = `https://waze.com/ul?ll=${liveCoords.lat},${liveCoords.lng}&navigate=yes`;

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

      {/* Free OpenStreetMap Nominatim Neighborhood / Street Search Bar */}
      <div className="relative">
        <div className="flex items-center gap-1.5">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="text"
              data-testid="map-picker-search-input"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSearchNotFound(false);
                if (!e.target.value.trim()) setSearchResults([]);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleSearchArea();
                }
              }}
              placeholder={t.searchPlaceholder}
              className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white ps-9 pe-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#059669] focus:outline-none sm:text-sm"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  setSearchQuery('');
                  setSearchResults([]);
                  setSearchNotFound(false);
                }}
                className="absolute end-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
          <button
            type="button"
            data-testid="map-picker-search-btn"
            disabled={searching || searchQuery.trim().length < 2}
            onClick={() => void handleSearchArea()}
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3.5 text-xs font-bold text-white transition-colors hover:bg-slate-800 active:scale-95 disabled:opacity-50"
          >
            {searching ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <span>{t.searchBtn}</span>
            )}
          </button>
        </div>

        {/* Search Results Dropdown */}
        {searchResults.length > 0 && (
          <ul
            data-testid="map-picker-search-results"
            className="mt-1.5 max-h-48 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg divide-y divide-slate-100"
          >
            {searchResults.map((item) => (
              <li key={item.place_id}>
                <button
                  type="button"
                  onClick={() => handleSelectSearchResult(item)}
                  className="flex w-full items-start gap-2 px-3 py-2.5 text-start text-xs text-slate-800 transition-colors hover:bg-emerald-50"
                >
                  <MapPin
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#059669]"
                    aria-hidden="true"
                  />
                  <span className="line-clamp-2 leading-snug">{item.display_name}</span>
                </button>
              </li>
            ))}
          </ul>
        )}

        {searchNotFound && (
          <p className="mt-1.5 text-[11px] font-medium text-amber-800">
            {t.noSearchResults}
          </p>
        )}
      </div>

      {/* Amber Fallback Helper Banner When GPS Is Off / Blocked / Timed Out */}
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

      {/* Interactive Zero-API-Key OpenStreetMap + Satellite Leaflet Canvas */}
      <div className="relative z-0 h-64 w-full overflow-hidden rounded-2xl border-2 border-slate-200 bg-slate-100 shadow-xs sm:h-72">
        <div ref={containerRef} className="h-full w-full" />

        {/* Top-Start Layer Toggle: Street / Satellite */}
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

      {/* Footer Hint + Open in Waze Helper Link */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] font-medium text-slate-500">{t.dragHint}</p>
        <a
          href={wazeUrl}
          target="_blank"
          rel="noopener noreferrer"
          data-testid="map-picker-waze-link"
          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-2.5 text-[11px] font-bold text-sky-800 transition-colors hover:bg-sky-100"
        >
          <Navigation className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span>{t.openInWaze}</span>
          <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
        </a>
      </div>
    </div>
  );
}
