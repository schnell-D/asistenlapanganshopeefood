import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import {
  Circle,
  MapContainer,
  Marker,
  Popup,
  TileLayer,
  useMap,
} from 'react-leaflet';
import {
  Clock,
  CloudRain,
  Crosshair,
  ExternalLink,
  Layers,
  LocateFixed,
  MapPin,
  Minus,
  Navigation,
  Package,
  Plus,
  Radar,
  RefreshCw,
  Search,
  ShieldCheck,
  Star,
  Timer,
  UtensilsCrossed,
  WifiOff,
  X,
} from 'lucide-react';
import type {
  GeoCoords,
  PersonalSpot,
  RealtimeHourContext,
  SpotHotspotStatus,
} from '../types/field';
import {
  buildGoogleMapsTrafficUrl,
  buildMapsDirectionsUrl,
  getWibClockContext,
} from '../utils/fieldLogic';
import {
  BOGOR_CENTER,
  OSM_TILE_LAYERS,
  searchBogorCiomasNominatim,
  type NominatimSearchResult,
  type OsmLayerMode,
} from '../utils/osmMapLogic';
import {
  calculateHaversineKm,
  formatDistanceLabel,
  getGpsSignalQuality,
} from '../utils/radarHotspotLogic';

interface RadarSpotMapCardProps {
  hotspots: SpotHotspotStatus[];
  personalSpots: PersonalSpot[];
  driverCoords: GeoCoords | null;
  isFollowingGps: boolean;
  isRefreshingGps?: boolean;
  gpsMessage: string | null;
  realtimeHour: RealtimeHourContext;
  isDarkMode: boolean;
  selectedSpotId: string | null;
  onSelectSpot: (spotId: string) => void;
  onToggleFollowGps: () => void;
  onRefreshGpsAndHotspots: () => void;
  onUseSpotInTimer: (spotId: string) => void;
}

type MapFilterCategory = 'all' | 'food' | 'spx' | 'shelter' | 'personal';

function shortSpotLabel(name: string): string {
  const cleaned = name
    .split('&')[0]
    ?.replace(/^(Simpang|Pertigaan|Koridor|Ruko|Kuliner)\s+/i, '')
    .trim();
  const base = cleaned || name;
  if (base.length <= 16) return base;
  return `${base.slice(0, 15).trim()}…`;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getHotspotPinColor(level: SpotHotspotStatus['hotnessLevel']): string {
  if (level === 'Sangat Ramai') return '#EA4335';
  if (level === 'Ramai') return '#F59E0B';
  return '#5F6368';
}

function createHotspotDivIcon(item: SpotHotspotStatus, isSelected: boolean): L.DivIcon {
  const pinColor = getHotspotPinColor(item.hotnessLevel);
  const isTop3 = item.rank <= 3;
  const size = isSelected ? 32 : isTop3 ? 28 : 24;
  const fontSize = isSelected || isTop3 ? 11 : 10;
  const showLabel = isTop3 || isSelected;
  const labelHtml = showLabel
    ? `<div style="margin-bottom:3px;white-space:nowrap;border-radius:9999px;padding:2px 8px;font-size:10px;font-weight:700;line-height:1.2;box-shadow:0 2px 6px rgba(0,0,0,0.28);border:1px solid ${
        isSelected ? '#EE4D2D' : 'rgba(148,163,184,0.65)'
      };background:${isSelected ? '#EE4D2D' : 'rgba(20,20,20,0.92)'};color:#ffffff;">#${
        item.rank
      } ${escapeHtml(shortSpotLabel(item.spot.name))} · ${item.accuracyPercent}%</div>`
    : '';

  const ringShadow = isSelected
    ? '0 0 0 4px rgba(238,77,45,0.3), 0 3px 8px rgba(0,0,0,0.35)'
    : '0 2px 6px rgba(0,0,0,0.35)';

  return L.divIcon({
    className: 'sf-leaflet-hotspot-icon',
    html: `<div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-100%);pointer-events:auto;">${labelHtml}<div style="width:${size}px;height:${size}px;border-radius:9999px;border:2px solid #ffffff;background:${pinColor};color:#ffffff;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:${fontSize}px;box-shadow:${ringShadow};">${item.rank}</div></div>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
    popupAnchor: [0, -size - (showLabel ? 22 : 4)],
  });
}

function createPersonalSpotIcon(): L.DivIcon {
  return L.divIcon({
    className: 'sf-leaflet-personal-icon',
    html: `<div style="width:24px;height:24px;border-radius:9999px;border:2px solid #ffffff;background:#F59E0B;color:#ffffff;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:800;box-shadow:0 2px 6px rgba(0,0,0,0.35);transform:translate(-50%,-50%);">★</div>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
    popupAnchor: [0, -14],
  });
}

function createDriverGpsIcon(): L.DivIcon {
  return L.divIcon({
    className: 'sf-leaflet-gps-icon',
    html: `<div data-testid="radar-driver-gps-dot" style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-50%);"><div style="width:18px;height:18px;border-radius:9999px;border:3px solid #ffffff;background:#1A73E8;box-shadow:0 0 0 6px rgba(26,115,232,0.28),0 2px 6px rgba(0,0,0,0.35);"></div><span style="margin-top:3px;border-radius:9999px;background:rgba(17,17,17,0.92);color:#60A5FA;padding:1px 6px;font-size:10px;font-weight:800;border:1px solid rgba(255,255,255,0.16);white-space:nowrap;">Anda</span></div>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
    popupAnchor: [0, -12],
  });
}

function createSearchPinIcon(): L.DivIcon {
  return L.divIcon({
    className: 'sf-leaflet-search-icon',
    html: `<div style="width:28px;height:28px;border-radius:9999px;border:2.5px solid #111111;background:#C6FF4A;color:#111111;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:900;box-shadow:0 3px 10px rgba(0,0,0,0.4);transform:translate(-50%,-50%);">📍</div>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
    popupAnchor: [0, -16],
  });
}

const FILTER_CHIPS: Array<{
  id: MapFilterCategory;
  label: string;
  Icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
}> = [
  { id: 'all', label: 'Semua', Icon: Radar },
  { id: 'food', label: 'Food Ramai', Icon: UtensilsCrossed },
  { id: 'spx', label: 'SPX Cepat', Icon: Package },
  { id: 'shelter', label: 'Berteduh', Icon: CloudRain },
  { id: 'personal', label: 'Spot Pribadi', Icon: Star },
];

interface LeafletCameraControllerProps {
  focusCenter: { lat: number; lng: number };
  zoomMode: 'focus' | 'full';
  cameraRequestTick: number;
  zoomStepSignal: { delta: number; tick: number } | null;
  onMapReady: (map: L.Map) => void;
}

const LeafletCameraController: React.FC<LeafletCameraControllerProps> = ({
  focusCenter,
  zoomMode,
  cameraRequestTick,
  zoomStepSignal,
  onMapReady,
}) => {
  const map = useMap();
  const lastCameraSignatureRef = useRef<string>('');
  const lastZoomTickRef = useRef<number>(0);

  useEffect(() => {
    onMapReady(map);
  }, [map, onMapReady]);

  useEffect(() => {
    const signature = `${focusCenter.lat.toFixed(5)},${focusCenter.lng.toFixed(
      5
    )}:${zoomMode}:${cameraRequestTick}`;
    if (lastCameraSignatureRef.current === signature) return;
    lastCameraSignatureRef.current = signature;

    const targetZoom = zoomMode === 'focus' ? 14 : 13;
    map.setView([focusCenter.lat, focusCenter.lng], targetZoom, { animate: true });
  }, [map, focusCenter.lat, focusCenter.lng, zoomMode, cameraRequestTick]);

  useEffect(() => {
    if (!zoomStepSignal || zoomStepSignal.tick === lastZoomTickRef.current) return;
    lastZoomTickRef.current = zoomStepSignal.tick;
    const nextZoom = Math.max(10, Math.min(18, map.getZoom() + zoomStepSignal.delta));
    map.setZoom(nextZoom);
  }, [map, zoomStepSignal]);

  return null;
};

export const RadarSpotMapCard: React.FC<RadarSpotMapCardProps> = ({
  hotspots,
  personalSpots,
  driverCoords,
  isFollowingGps,
  isRefreshingGps = false,
  gpsMessage,
  realtimeHour,
  selectedSpotId,
  onSelectSpot,
  onToggleFollowGps,
  onRefreshGpsAndHotspots,
  onUseSpotInTimer,
}) => {
  const mapRef = useRef<L.Map | null>(null);
  const lastNominatimRequestRef = useRef<number>(0);

  const [zoomMode, setZoomMode] = useState<'focus' | 'full'>('focus');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeSearchFilter, setActiveSearchFilter] = useState('');
  const [isSearchingArea, setIsSearchingArea] = useState(false);
  const [searchFeedback, setSearchFeedback] = useState<string | null>(null);
  const [nominatimResults, setNominatimResults] = useState<NominatimSearchResult[]>([]);
  const [activeSearchPin, setActiveSearchPin] = useState<NominatimSearchResult | null>(
    null
  );

  const [activeFilter, setActiveFilter] = useState<MapFilterCategory>('all');
  const [layerMode, setLayerMode] = useState<OsmLayerMode>('standard');
  const [layersOpen, setLayersOpen] = useState<boolean>(false);
  const [cameraRequestTick, setCameraRequestTick] = useState<number>(0);
  const [zoomStepSignal, setZoomStepSignal] = useState<{
    delta: number;
    tick: number;
  } | null>(null);

  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [hasTileFailure, setHasTileFailure] = useState<boolean>(false);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      setHasTileFailure(false);
    };
    const handleOffline = () => {
      setIsOnline(false);
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const gpsQuality = useMemo(() => getGpsSignalQuality(driverCoords), [driverCoords]);

  const gpsUpdatedLabel = useMemo(() => {
    if (!driverCoords?.updatedAt) return null;
    return getWibClockContext(new Date(driverCoords.updatedAt)).timeString;
  }, [driverCoords?.updatedAt]);

  const driverDistFromBogorKm = useMemo(() => {
    if (!driverCoords) return null;
    return calculateHaversineKm(
      driverCoords.lat,
      driverCoords.lng,
      BOGOR_CENTER.lat,
      BOGOR_CENTER.lng
    );
  }, [driverCoords]);

  const isDriverNearBogor =
    driverDistFromBogorKm !== null && driverDistFromBogorKm <= 25;

  const filteredHotspots = useMemo(() => {
    const q = activeSearchFilter.trim().toLowerCase();
    return hotspots.filter((item) => {
      if (activeFilter === 'food' && !item.spot.serviceFocus.includes('Food'))
        return false;
      if (activeFilter === 'spx' && !item.spot.serviceFocus.includes('SPX'))
        return false;
      if (activeFilter === 'shelter' && !item.spot.rainSafe) return false;
      if (activeFilter === 'personal') return false;

      if (!q) return true;
      return (
        item.spot.name.toLowerCase().includes(q) ||
        item.spot.area.toLowerCase().includes(q) ||
        item.spot.description.toLowerCase().includes(q)
      );
    });
  }, [hotspots, activeFilter, activeSearchFilter]);

  const filteredPersonalSpots = useMemo(() => {
    const q = activeSearchFilter.trim().toLowerCase();
    return personalSpots.filter((ps) => {
      if (ps.lat === null || ps.lng === null) return false;
      if (activeFilter !== 'all' && activeFilter !== 'personal') return false;
      if (!q) return true;
      return (
        ps.name.toLowerCase().includes(q) ||
        ps.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [personalSpots, activeFilter, activeSearchFilter]);

  const selectedHotspot =
    filteredHotspots.find((h) => h.spot.id === selectedSpotId) ??
    hotspots.find((h) => h.spot.id === selectedSpotId) ??
    filteredHotspots[0] ??
    hotspots[0] ??
    null;

  const avgTopAccuracy = useMemo(() => {
    const top = hotspots.slice(0, 3);
    if (top.length === 0) return 0;
    const sum = top.reduce((acc, item) => acc + item.accuracyPercent, 0);
    return Math.round(sum / top.length);
  }, [hotspots]);

  const focusCenter = useMemo(() => {
    if (activeSearchPin) {
      return { lat: activeSearchPin.lat, lng: activeSearchPin.lng };
    }
    if (activeSearchFilter.trim() && filteredHotspots[0]) {
      return {
        lat: filteredHotspots[0].spot.lat,
        lng: filteredHotspots[0].spot.lng,
      };
    }
    if (isFollowingGps && driverCoords && isDriverNearBogor) {
      return { lat: driverCoords.lat, lng: driverCoords.lng };
    }
    if (selectedHotspot) {
      return {
        lat: selectedHotspot.spot.lat,
        lng: selectedHotspot.spot.lng,
      };
    }
    return { ...BOGOR_CENTER };
  }, [
    activeSearchFilter,
    activeSearchPin,
    driverCoords,
    filteredHotspots,
    isDriverNearBogor,
    isFollowingGps,
    selectedHotspot,
  ]);

  const ringAnchor = useMemo(() => {
    if (driverCoords && isDriverNearBogor) {
      return { lat: driverCoords.lat, lng: driverCoords.lng };
    }
    return focusCenter;
  }, [driverCoords, focusCenter, isDriverNearBogor]);

  const handleSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setActiveSearchFilter('');
      setNominatimResults([]);
      setActiveSearchPin(null);
      setSearchFeedback(null);
      return;
    }

    setActiveSearchFilter(trimmed);
    setIsSearchingArea(true);
    setSearchFeedback(null);

    const outcome = await searchBogorCiomasNominatim({
      query: trimmed,
      lastRequestAtMs: lastNominatimRequestRef.current,
      onUpdateLastRequestAt: (ts) => {
        lastNominatimRequestRef.current = ts;
      },
      isOnline,
    });

    setIsSearchingArea(false);

    if (outcome.status === 'ok' && outcome.results.length > 0) {
      setNominatimResults(outcome.results);
      setActiveSearchPin(outcome.results[0]);
      setCameraRequestTick((t) => t + 1);
      setSearchFeedback(
        outcome.fromCache
          ? `${outcome.results[0].shortName} (dari cache lokal)`
          : `${outcome.results[0].shortName} · Bogor & Ciomas`
      );
    } else {
      setNominatimResults([]);
      setActiveSearchPin(null);
      setSearchFeedback(outcome.message);
    }
  };

  const handleClearSearch = () => {
    setSearchQuery('');
    setActiveSearchFilter('');
    setNominatimResults([]);
    setActiveSearchPin(null);
    setSearchFeedback(null);
    setCameraRequestTick((t) => t + 1);
  };

  const handleZoomStep = (delta: number) => {
    if (mapRef.current) {
      const current = mapRef.current.getZoom() ?? 14;
      mapRef.current.setZoom(Math.max(10, Math.min(18, current + delta)));
      return;
    }
    setZoomStepSignal((prev) => ({ delta, tick: (prev?.tick ?? 0) + 1 }));
  };

  const handleRecenterGps = () => {
    setActiveSearchPin(null);
    onRefreshGpsAndHotspots();
    setCameraRequestTick((t) => t + 1);
  };

  const personalIcon = useMemo(() => createPersonalSpotIcon(), []);
  const driverGpsIcon = useMemo(() => createDriverGpsIcon(), []);
  const searchPinIcon = useMemo(() => createSearchPinIcon(), []);
  const layerConfig = OSM_TILE_LAYERS[layerMode];
  const showOfflineBanner = !isOnline || hasTileFailure;

  return (
    <section
      aria-labelledby="radar-map-heading"
      className="rounded-3xl border border-slate-200 bg-white p-4 shadow-xs transition-colors dark:border-white/[0.08] dark:bg-[#1A1A1A] sm:p-5"
    >
      {/* 1. Header + Realtime Hour & Instant Manual GPS Update */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Radar className="h-5 w-5 text-[#EE4D2D] dark:text-[#C6FF4A]" aria-hidden="true" />
            <h2
              id="radar-map-heading"
              className="text-base font-bold text-slate-900 dark:text-white sm:text-lg"
            >
              Peta Radar Titik Ramai
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-zinc-400">
            Peta OpenStreetMap Bogor &amp; Ciomas · rekomendasi aktif realtime &amp; GPS manual.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            data-testid="realtime-hour-badge"
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200"
          >
            <Clock className="h-3.5 w-3.5 shrink-0 text-[#1A73E8] dark:text-[#C6FF4A]" aria-hidden="true" />
            <span className="font-mono-num">Aktif {realtimeHour.currentHourLabel}</span>
            <span className="text-emerald-400 dark:text-emerald-700" aria-hidden="true">
              ·
            </span>
            <span>{realtimeHour.periodLabel}</span>
          </div>

          <button
            type="button"
            data-testid="refresh-radar-btn"
            onClick={handleRecenterGps}
            disabled={isRefreshingGps}
            aria-label="Update GPS sekarang dan segarkan titik ramai jam ini"
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#C6FF4A] px-3 py-1.5 text-xs font-extrabold text-[#111111] shadow-xs transition hover:brightness-95 active:scale-[0.97] disabled:opacity-70"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isRefreshingGps ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>{isRefreshingGps ? 'Memperbarui...' : 'Update GPS'}</span>
          </button>
        </div>
      </div>

      {/* 2. GPS Signal Bar & Scale Mode */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-slate-50 px-3 py-2 dark:bg-[#111111]">
        <div className="flex min-w-0 items-center gap-2">
          <span
            aria-hidden="true"
            className={`h-2.5 w-2.5 shrink-0 rounded-full ${
              driverCoords ? 'bg-[#1A73E8] animate-pulse' : 'bg-slate-400'
            }`}
          />
          <div className="min-w-0">
            <p
              data-testid="gps-signal-label"
              className="truncate text-xs font-semibold text-slate-800 dark:text-zinc-200"
            >
              {gpsQuality.label}
              {driverCoords && !isDriverNearBogor && driverDistFromBogorKm !== null
                ? ` · ${Math.round(driverDistFromBogorKm)} km dari Bogor`
                : ''}
              {gpsUpdatedLabel ? ` · Update ${gpsUpdatedLabel} WIB` : ''}
            </p>
            {gpsMessage && !driverCoords && (
              <p className="truncate text-[11px] text-slate-500 dark:text-zinc-400">
                {gpsMessage}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            data-testid="toggle-follow-gps-btn"
            onClick={onToggleFollowGps}
            aria-pressed={isFollowingGps}
            className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition whitespace-nowrap ${
              isFollowingGps
                ? 'border-[#1A73E8] bg-[#1A73E8] text-white'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300'
            }`}
          >
            <LocateFixed className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{isFollowingGps ? 'Ikuti GPS Aktif' : 'Ikuti GPS'}</span>
          </button>

          <div
            role="group"
            aria-label="Skala peta radar"
            className="inline-flex rounded-lg bg-slate-200/70 p-0.5 dark:bg-zinc-800"
          >
            <button
              type="button"
              data-testid="radar-zoom-focus"
              onClick={() => {
                setZoomMode('focus');
                setCameraRequestTick((t) => t + 1);
              }}
              aria-pressed={zoomMode === 'focus'}
              className={`min-h-[32px] rounded-md px-2.5 py-1 text-xs font-semibold transition whitespace-nowrap ${
                zoomMode === 'focus'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-zinc-950 dark:text-zinc-50'
                  : 'text-slate-600 hover:text-slate-900 dark:text-zinc-400'
              }`}
            >
              Fokus 3 km
            </button>
            <button
              type="button"
              data-testid="radar-zoom-full"
              onClick={() => {
                setZoomMode('full');
                setCameraRequestTick((t) => t + 1);
              }}
              aria-pressed={zoomMode === 'full'}
              className={`min-h-[32px] rounded-md px-2.5 py-1 text-xs font-semibold transition whitespace-nowrap ${
                zoomMode === 'full'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-zinc-950 dark:text-zinc-50'
                  : 'text-slate-600 hover:text-slate-900 dark:text-zinc-400'
              }`}
            >
              Semua Area
            </button>
          </div>
        </div>
      </div>

      {/* 3. OpenStreetMap + Leaflet Map Container */}
      <div
        data-testid="radar-osm-map-container"
        className="relative isolate z-0 mt-3 h-[400px] w-full overflow-hidden rounded-2xl border border-slate-300/90 bg-[#E8EAED] shadow-inner dark:border-zinc-800 dark:bg-[#1E2631] sm:h-[450px]"
      >
        {/* Top Floating Search Form (Nominatim via Cari button) & Category Filter Chips */}
        <div className="pointer-events-none absolute inset-x-0 top-0 z-[850] flex flex-col gap-2 p-2.5 sm:p-3">
          <form
            onSubmit={handleSearchSubmit}
            className="pointer-events-auto flex items-center gap-1.5 rounded-full border border-slate-200/90 bg-white/95 py-1 pl-3 pr-1.5 shadow-md backdrop-blur-xs dark:border-zinc-700/80 dark:bg-zinc-900/95"
          >
            <MapPin className="h-4 w-4 shrink-0 text-[#EA4335]" aria-hidden="true" />
            <label htmlFor="radar-map-search-input" className="sr-only">
              Cari area atau jalan di Bogor dan Ciomas
            </label>
            <input
              id="radar-map-search-input"
              data-testid="radar-map-search-input"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari area Bogor & Ciomas..."
              className="min-w-0 flex-1 bg-transparent text-xs font-medium text-slate-900 placeholder:text-slate-500 focus:outline-none dark:text-zinc-100 dark:placeholder:text-zinc-400 sm:text-sm"
            />
            {searchQuery && (
              <button
                type="button"
                data-testid="radar-map-search-clear"
                onClick={handleClearSearch}
                aria-label="Hapus pencarian peta"
                className="flex h-7 w-7 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
            <button
              type="submit"
              data-testid="radar-map-search-btn"
              disabled={isSearchingArea}
              className="inline-flex min-h-[30px] shrink-0 items-center gap-1 rounded-full bg-[#C6FF4A] px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-[#111111] transition hover:brightness-95 active:scale-95 disabled:opacity-60"
            >
              <Search className="h-3 w-3" aria-hidden="true" />
              <span>{isSearchingArea ? '...' : 'Cari'}</span>
            </button>
          </form>

          {/* Search Status Feedback or Multiple Nominatim Candidates */}
          {(searchFeedback || nominatimResults.length > 1) && (
            <div
              data-testid="radar-search-feedback"
              className="pointer-events-auto flex flex-wrap items-center gap-1.5 rounded-xl border border-white/10 bg-[#111111]/90 px-2.5 py-1.5 text-[11px] text-zinc-200 shadow-md backdrop-blur-xs"
            >
              {searchFeedback && <span className="font-medium">{searchFeedback}</span>}
              {nominatimResults.length > 1 && (
                <div className="flex flex-wrap items-center gap-1">
                  {nominatimResults.slice(0, 3).map((res) => (
                    <button
                      key={res.placeId}
                      type="button"
                      onClick={() => {
                        setActiveSearchPin(res);
                        setCameraRequestTick((t) => t + 1);
                      }}
                      className={`rounded-lg px-2 py-0.5 text-[10px] font-bold transition ${
                        activeSearchPin?.placeId === res.placeId
                          ? 'bg-[#C6FF4A] text-[#111111]'
                          : 'bg-white/10 text-zinc-200 hover:bg-white/20'
                      }`}
                    >
                      {res.shortName}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Horizontal Scrollable Filter Chips */}
          <div
            role="group"
            aria-label="Filter kategori titik pada peta"
            className="pointer-events-auto flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar"
          >
            {FILTER_CHIPS.map(({ id, label, Icon }) => {
              const active = activeFilter === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveFilter(id)}
                  aria-pressed={active}
                  className={`inline-flex min-h-[32px] shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold shadow-sm transition whitespace-nowrap ${
                    active
                      ? 'border-[#C6FF4A] bg-[#C6FF4A] text-[#111111]'
                      : 'border-slate-200/90 bg-white/95 text-slate-800 hover:bg-slate-50 dark:border-zinc-700/80 dark:bg-zinc-900/95 dark:text-zinc-200'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          {/* Layers Button & Popover aligned cleanly beneath filter chips */}
          <div className="pointer-events-auto flex flex-col items-end gap-2 self-end">
            <button
              type="button"
              data-testid="radar-map-layers-btn"
              onClick={() => setLayersOpen((v) => !v)}
              aria-expanded={layersOpen}
              aria-label="Ubah tampilan lapisan peta"
              title="Lapisan Peta"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-[#1A1A1A]/95 text-[#C6FF4A] shadow-md transition hover:bg-[#252525] active:scale-95"
            >
              <Layers className="h-4.5 w-4.5" aria-hidden="true" />
            </button>

            {layersOpen && (
              <div
                data-testid="radar-layers-popover"
                className="w-52 rounded-2xl border border-slate-200 bg-white/98 p-3 shadow-xl backdrop-blur-xs dark:border-zinc-700 dark:bg-zinc-900/98"
              >
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-zinc-400">
                  Lapisan Peta
                </p>
                <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                  {(['standard', 'satellite'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      data-testid={`radar-layer-${mode}`}
                      onClick={() => setLayerMode(mode)}
                      aria-pressed={layerMode === mode}
                      className={`min-h-[34px] rounded-xl px-2 py-1 text-xs font-bold transition ${
                        layerMode === mode
                          ? 'bg-[#C6FF4A] text-[#111111]'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-zinc-800 dark:text-zinc-300'
                      }`}
                    >
                      {OSM_TILE_LAYERS[mode].label}
                    </button>
                  ))}
                </div>

                <div className="mt-2.5 border-t border-slate-100 pt-2.5 dark:border-zinc-800">
                  <a
                    href={buildGoogleMapsTrafficUrl(focusCenter.lat, focusCenter.lng)}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-testid="check-traffic-link"
                    className="flex min-h-[34px] w-full items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-bold text-slate-800 transition hover:bg-slate-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
                  >
                    <span>Cek Lalu Lintas</span>
                    <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[#EE4D2D]" aria-hidden="true" />
                  </a>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Floating Bottom-Right Zoom + GPS Target + Quick Directions Stack (above Leaflet attribution) */}
        <div className="absolute bottom-8 right-2.5 z-[850] flex flex-col items-end gap-2 sm:right-3">
          <div className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white/95 shadow-md dark:border-zinc-700 dark:bg-zinc-900/95">
            <button
              type="button"
              onClick={() => handleZoomStep(1)}
              aria-label="Perbesar peta"
              className="flex h-8 w-9 items-center justify-center border-b border-slate-200 text-slate-700 transition hover:bg-slate-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => handleZoomStep(-1)}
              aria-label="Perkecil peta"
              className="flex h-8 w-9 items-center justify-center text-slate-700 transition hover:bg-slate-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              <Minus className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleRecenterGps}
            aria-label="Pusatkan ke GPS saya dan perbarui posisi"
            title="Pusatkan ke GPS Saya"
            className="flex h-11 w-11 items-center justify-center rounded-full border border-slate-200 bg-white text-[#1A73E8] shadow-lg transition hover:bg-slate-50 active:scale-95 dark:border-zinc-700 dark:bg-zinc-900 dark:text-[#60A5FA]"
          >
            <Crosshair
              className={`h-5 w-5 ${isRefreshingGps ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
          </button>

          {selectedHotspot && (
            <a
              href={buildMapsDirectionsUrl(
                selectedHotspot.spot.lat,
                selectedHotspot.spot.lng
              )}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Buka rute navigasi ke ${selectedHotspot.spot.name}`}
              title={`Rute ke ${selectedHotspot.spot.name}`}
              className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#006A72] text-white shadow-lg transition hover:bg-[#00575E] active:scale-95"
            >
              <Navigation className="h-5 w-5" aria-hidden="true" />
            </a>
          )}
        </div>

        {/* Graceful Offline Notice inside Map Area */}
        {showOfflineBanner && (
          <div
            role="status"
            data-testid="radar-offline-banner"
            className="pointer-events-auto absolute bottom-8 left-2.5 z-[850] max-w-[260px] rounded-xl border border-amber-400/40 bg-[#111111]/95 px-3 py-2 text-[11px] text-amber-200 shadow-lg"
          >
            <div className="flex items-start gap-2">
              <WifiOff className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" aria-hidden="true" />
              <p className="leading-snug">
                {!isOnline
                  ? 'Mode offline: tile peta membutuhkan internet, tetapi daftar spot, radius, dan timer tetap aktif.'
                  : 'Sebagian gambar peta gagal dimuat. Periksa koneksi internet Anda.'}
              </p>
            </div>
          </div>
        )}

        {/* Leaflet Map */}
        <MapContainer
          center={[BOGOR_CENTER.lat, BOGOR_CENTER.lng]}
          zoom={14}
          minZoom={10}
          maxZoom={18}
          zoomControl={false}
          attributionControl={true}
          className="h-full w-full"
        >
          <TileLayer
            key={layerConfig.id}
            url={layerConfig.url}
            attribution={layerConfig.attribution}
            maxZoom={layerConfig.maxZoom}
            eventHandlers={{
              tileerror: () => {
                setHasTileFailure(true);
              },
              load: () => {
                setHasTileFailure(false);
              },
            }}
          />

          <LeafletCameraController
            focusCenter={focusCenter}
            zoomMode={zoomMode}
            cameraRequestTick={cameraRequestTick}
            zoomStepSignal={zoomStepSignal}
            onMapReady={(m) => {
              mapRef.current = m;
            }}
          />

          {/* 1 km & 2 km Radar Radius Circles + Optional GPS Accuracy Ring */}
          <Circle
            center={[ringAnchor.lat, ringAnchor.lng]}
            radius={1000}
            pathOptions={{
              color: '#1A73E8',
              opacity: 0.4,
              weight: 1.4,
              fillColor: '#1A73E8',
              fillOpacity: 0.06,
            }}
          />
          <Circle
            center={[ringAnchor.lat, ringAnchor.lng]}
            radius={2000}
            pathOptions={{
              color: '#1A73E8',
              opacity: 0.28,
              weight: 1.1,
              fillOpacity: 0,
            }}
          />
          {driverCoords?.accuracy && driverCoords.accuracy > 0 && (
            <Circle
              center={[ringAnchor.lat, ringAnchor.lng]}
              radius={Math.max(25, Math.min(250, driverCoords.accuracy))}
              pathOptions={{
                color: '#1A73E8',
                opacity: 0.45,
                weight: 1,
                fillColor: '#4285F4',
                fillOpacity: 0.16,
              }}
            />
          )}

          {/* Ranked Bogor & Ciomas Hotspot Markers */}
          {filteredHotspots.map((item) => {
            const isSelected = selectedHotspot?.spot.id === item.spot.id;
            return (
              <Marker
                key={item.spot.id}
                position={[item.spot.lat, item.spot.lng]}
                icon={createHotspotDivIcon(item, isSelected)}
                zIndexOffset={isSelected ? 400 : item.rank <= 3 ? 250 - item.rank * 10 : 100}
                eventHandlers={{
                  click: () => onSelectSpot(item.spot.id),
                }}
              >
                <Popup maxWidth={250}>
                  <div className="p-0.5 text-slate-900">
                    <p className="text-[11px] font-bold text-[#EE4D2D]">
                      Peringkat #{item.rank} · {item.hotnessLevel} ({item.accuracyPercent}%)
                    </p>
                    <p className="mt-0.5 text-sm font-bold leading-snug text-slate-900">
                      {item.spot.name}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-600">
                      {item.activeHourWindowLabel}
                      {item.distanceKm !== null
                        ? ` · ${formatDistanceLabel(item.distanceKm)}`
                        : ''}
                    </p>
                    <div className="mt-2 flex items-center gap-1.5">
                      <a
                        href={buildMapsDirectionsUrl(item.spot.lat, item.spot.lng)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg bg-[#EE4D2D] px-2.5 py-1 text-[11px] font-bold text-white"
                      >
                        <Navigation className="h-3 w-3" aria-hidden="true" />
                        <span>Rute</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => onUseSpotInTimer(item.spot.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-800"
                      >
                        <Timer className="h-3 w-3 text-[#EE4D2D]" aria-hidden="true" />
                        <span>Setel Timer</span>
                      </button>
                    </div>
                  </div>
                </Popup>
              </Marker>
            );
          })}

          {/* Personal Saved Spots */}
          {filteredPersonalSpots.map((ps) => (
            <Marker
              key={ps.id}
              position={[ps.lat as number, ps.lng as number]}
              icon={personalIcon}
              zIndexOffset={280}
            >
              <Popup maxWidth={220}>
                <div className="p-0.5 text-slate-900">
                  <p className="text-[11px] font-bold text-amber-600">Spot Pribadi</p>
                  <p className="mt-0.5 text-sm font-bold text-slate-900">{ps.name}</p>
                  <p className="mt-0.5 text-[11px] text-slate-600">{ps.tags.join(' · ')}</p>
                  <a
                    href={buildMapsDirectionsUrl(ps.lat as number, ps.lng as number)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-2 inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-bold text-white"
                  >
                    <Navigation className="h-3 w-3" aria-hidden="true" />
                    <span>Rute</span>
                  </a>
                </div>
              </Popup>
            </Marker>
          ))}

          {/* Nominatim Search Pin */}
          {activeSearchPin && (
            <Marker
              position={[activeSearchPin.lat, activeSearchPin.lng]}
              icon={searchPinIcon}
              zIndexOffset={450}
            >
              <Popup maxWidth={240}>
                <div className="p-0.5 text-slate-900">
                  <p className="text-[11px] font-bold text-emerald-700">Hasil Pencarian Area</p>
                  <p className="mt-0.5 text-sm font-bold text-slate-900">
                    {activeSearchPin.shortName}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-600">
                    {activeSearchPin.displayName}
                  </p>
                  <a
                    href={buildMapsDirectionsUrl(activeSearchPin.lat, activeSearchPin.lng)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-2 inline-flex items-center gap-1 rounded-lg bg-[#EE4D2D] px-2.5 py-1 text-[11px] font-bold text-white"
                  >
                    <Navigation className="h-3 w-3" aria-hidden="true" />
                    <span>Rute ke Sini</span>
                  </a>
                </div>
              </Popup>
            </Marker>
          )}

          {/* Live Driver GPS Blue Dot ("Anda") */}
          {driverCoords && (
            <Marker
              position={[driverCoords.lat, driverCoords.lng]}
              icon={driverGpsIcon}
              zIndexOffset={500}
            >
              <Popup>
                <div className="text-slate-900">
                  <p className="text-xs font-bold">Posisi GPS Anda</p>
                  <p className="font-mono-num text-[11px] text-slate-600">
                    {driverCoords.lat.toFixed(5)}, {driverCoords.lng.toFixed(5)}
                  </p>
                </div>
              </Popup>
            </Marker>
          )}
        </MapContainer>
      </div>

      {/* 4. Quick-Select Top 3 Realtime Hotspots Strip */}
      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
        {(filteredHotspots.length > 0 ? filteredHotspots : hotspots).slice(0, 3).map((item) => {
          const isSelected = selectedHotspot?.spot.id === item.spot.id;
          return (
            <button
              key={item.spot.id}
              type="button"
              onClick={() => {
                onSelectSpot(item.spot.id);
                setCameraRequestTick((t) => t + 1);
              }}
              aria-pressed={isSelected}
              className={`flex min-h-[48px] items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition ${
                isSelected
                  ? 'border-[#EE4D2D] bg-[#EE4D2D]/8 dark:border-[#C6FF4A]/70 dark:bg-[#C6FF4A]/10'
                  : 'border-slate-200 bg-slate-50/70 hover:bg-slate-100 dark:border-zinc-800 dark:bg-[#111111] dark:hover:bg-zinc-800'
              }`}
            >
              <div className="min-w-0">
                <p className="truncate text-xs font-bold text-slate-900 dark:text-zinc-100">
                  #{item.rank} {shortSpotLabel(item.spot.name)}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-zinc-400">
                  {item.distanceKm !== null
                    ? `${formatDistanceLabel(item.distanceKm)} · ~${item.etaMinutes} mnt`
                    : item.activeHourWindowLabel}
                </p>
              </div>
              <span
                className={`font-mono-num shrink-0 rounded-lg px-2 py-0.5 text-[11px] font-bold ${
                  item.accuracyTier === 'Tinggi'
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'
                    : 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
                }`}
              >
                {item.accuracyPercent}%
              </span>
            </button>
          );
        })}
      </div>

      {/* 5. Selected Hotspot Detailed Accuracy & Action Card */}
      {selectedHotspot && (
        <div
          data-testid="selected-hotspot-detail"
          className="mt-3 rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5 dark:border-zinc-800 dark:bg-[#111111]"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="font-mono-num font-bold text-[#EE4D2D] dark:text-[#C6FF4A]">
                  Peringkat #{selectedHotspot.rank}
                </span>
                <span aria-hidden="true" className="text-slate-300 dark:text-zinc-700">
                  ·
                </span>
                <span className="font-semibold text-slate-800 dark:text-zinc-200">
                  {selectedHotspot.hotnessLevel}
                </span>
                <span aria-hidden="true" className="text-slate-300 dark:text-zinc-700">
                  ·
                </span>
                <span
                  data-testid="selected-hotspot-accuracy"
                  className="font-semibold text-emerald-700 dark:text-emerald-400"
                >
                  Keakuratan {selectedHotspot.accuracyPercent}% ({selectedHotspot.accuracyTier})
                </span>
              </div>

              <h3 className="mt-1 text-sm font-bold text-slate-900 dark:text-zinc-50 sm:text-base">
                {selectedHotspot.spot.name}
              </h3>

              <p className="mt-0.5 text-xs text-slate-600 dark:text-zinc-400">
                {selectedHotspot.reason}
                {selectedHotspot.distanceKm !== null
                  ? ` · Jarak ${formatDistanceLabel(selectedHotspot.distanceKm)} (~${selectedHotspot.etaMinutes} mnt)`
                  : ''}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <a
                href={buildMapsDirectionsUrl(
                  selectedHotspot.spot.lat,
                  selectedHotspot.spot.lng
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#EE4D2D] px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#d93f20] active:scale-[0.98]"
              >
                <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Rute Maps</span>
              </a>
              <button
                type="button"
                onClick={() => onUseSpotInTimer(selectedHotspot.spot.id)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 transition hover:bg-slate-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
              >
                <Timer className="h-3.5 w-3.5 text-[#EE4D2D]" aria-hidden="true" />
                <span>Setel Timer</span>
              </button>
            </div>
          </div>

          <div className="mt-2.5">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-zinc-800">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                style={{ width: `${selectedHotspot.accuracyPercent}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {/* 6. Legend, Traffic Link & Active Hour Accuracy */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-[11px] font-medium text-slate-500 dark:border-zinc-800 dark:text-zinc-400">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <Crosshair className="h-3.5 w-3.5 text-[#1A73E8] dark:text-sky-400" aria-hidden="true" />
            <span>Posisi GPS</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#EA4335]" aria-hidden="true" />
            <span>Sangat Ramai</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-amber-500" aria-hidden="true" />
            <span>Ramai</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" aria-hidden="true" />
            <span>Spot Pribadi</span>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <a
            href={buildGoogleMapsTrafficUrl(focusCenter.lat, focusCenter.lng)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-sky-600 hover:underline dark:text-[#C6FF4A]"
          >
            <span>Cek Lalu Lintas</span>
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </a>

          <span className="inline-flex items-center gap-1 font-semibold text-slate-700 dark:text-zinc-300">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            <span>Akurasi Top 3: {avgTopAccuracy}%</span>
          </span>
        </div>
      </div>
    </section>
  );
};
