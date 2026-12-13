import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AdvancedMarker,
  APILoadingStatus,
  ColorScheme,
  InfoWindow,
  Map as GoogleMap,
  useApiLoadingStatus,
  useMap,
} from '@vis.gl/react-google-maps';
import {
  Clock,
  CloudRain,
  Crosshair,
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
  X,
} from 'lucide-react';
import type {
  GeoCoords,
  PersonalSpot,
  RealtimeHourContext,
  SpotHotspotStatus,
} from '../types/field';
import { buildMapsDirectionsUrl, getWibClockContext } from '../utils/fieldLogic';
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
  hasMapsApiKey: boolean;
  selectedSpotId: string | null;
  onSelectSpot: (spotId: string) => void;
  onToggleFollowGps: () => void;
  onRefreshGpsAndHotspots: () => void;
  onUseSpotInTimer: (spotId: string) => void;
}

type MapFilterCategory = 'all' | 'food' | 'spx' | 'shelter' | 'personal';
type MapLayerMode = 'roadmap' | 'hybrid' | 'terrain';

const BOGOR_CENTER = { lat: -6.5965, lng: 106.784 };
const RADAR_MAP_ID = 'radar-spot-gmap';

function shortSpotLabel(name: string): string {
  const cleaned = name
    .split('&')[0]
    ?.replace(/^(Simpang|Pertigaan|Koridor|Ruko|Kuliner)\s+/i, '')
    .trim();
  const base = cleaned || name;
  if (base.length <= 16) return base;
  return `${base.slice(0, 15).trim()}…`;
}

function getHotspotPinColor(level: SpotHotspotStatus['hotnessLevel']): string {
  if (level === 'Sangat Ramai') return '#EA4335';
  if (level === 'Ramai') return '#F59E0B';
  return '#5F6368';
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

interface RadarOverlaysControllerProps {
  focusCenter: { lat: number; lng: number };
  ringAnchor: { lat: number; lng: number };
  gpsAccuracyMeters: number | null;
  zoomMode: 'focus' | 'full';
  showTraffic: boolean;
  showTransit: boolean;
  cameraRequestTick: number;
}

const RadarOverlaysController: React.FC<RadarOverlaysControllerProps> = ({
  focusCenter,
  ringAnchor,
  gpsAccuracyMeters,
  zoomMode,
  showTraffic,
  showTransit,
  cameraRequestTick,
}) => {
  const map = useMap(RADAR_MAP_ID);
  const circlesRef = useRef<google.maps.Circle[]>([]);
  const trafficLayerRef = useRef<google.maps.TrafficLayer | null>(null);
  const transitLayerRef = useRef<google.maps.TransitLayer | null>(null);
  const lastCameraSignatureRef = useRef<string>('');

  // Render 1 km & 2 km radar range circles + GPS accuracy circle imperatively via refs
  useEffect(() => {
    if (!map || typeof google === 'undefined' || !google.maps) return;

    circlesRef.current.forEach((circle) => circle.setMap(null));
    circlesRef.current = [];

    const ringOne = new google.maps.Circle({
      map,
      center: ringAnchor,
      radius: 1000,
      fillColor: '#1A73E8',
      fillOpacity: 0.06,
      strokeColor: '#1A73E8',
      strokeOpacity: 0.35,
      strokeWeight: 1.2,
      clickable: false,
    });

    const ringTwo = new google.maps.Circle({
      map,
      center: ringAnchor,
      radius: 2000,
      fillOpacity: 0,
      strokeColor: '#1A73E8',
      strokeOpacity: 0.25,
      strokeWeight: 1.1,
      clickable: false,
    });

    const nextCircles = [ringOne, ringTwo];

    if (gpsAccuracyMeters && gpsAccuracyMeters > 0) {
      const accCircle = new google.maps.Circle({
        map,
        center: ringAnchor,
        radius: Math.max(25, Math.min(250, gpsAccuracyMeters)),
        fillColor: '#4285F4',
        fillOpacity: 0.16,
        strokeColor: '#1A73E8',
        strokeOpacity: 0.4,
        strokeWeight: 1,
        clickable: false,
      });
      nextCircles.push(accCircle);
    }

    circlesRef.current = nextCircles;

    return () => {
      circlesRef.current.forEach((circle) => circle.setMap(null));
      circlesRef.current = [];
    };
  }, [map, ringAnchor.lat, ringAnchor.lng, gpsAccuracyMeters]);

  // Traffic layer toggle
  useEffect(() => {
    if (!map || typeof google === 'undefined' || !google.maps) return;
    if (showTraffic) {
      if (!trafficLayerRef.current) {
        trafficLayerRef.current = new google.maps.TrafficLayer();
      }
      trafficLayerRef.current.setMap(map);
    } else if (trafficLayerRef.current) {
      trafficLayerRef.current.setMap(null);
    }
    return () => {
      trafficLayerRef.current?.setMap(null);
    };
  }, [map, showTraffic]);

  // Transit (KRL & Corridor) layer toggle — matches Google Maps Android red transit rail look
  useEffect(() => {
    if (!map || typeof google === 'undefined' || !google.maps) return;
    if (showTransit) {
      if (!transitLayerRef.current) {
        transitLayerRef.current = new google.maps.TransitLayer();
      }
      transitLayerRef.current.setMap(map);
    } else if (transitLayerRef.current) {
      transitLayerRef.current.setMap(null);
    }
    return () => {
      transitLayerRef.current?.setMap(null);
    };
  }, [map, showTransit]);

  // Smooth pan & zoom when focus target, zoom mode, or explicit GPS recenter changes
  useEffect(() => {
    if (!map) return;
    const signature = `${focusCenter.lat.toFixed(5)},${focusCenter.lng.toFixed(5)}:${zoomMode}:${cameraRequestTick}`;
    if (lastCameraSignatureRef.current === signature) return;
    lastCameraSignatureRef.current = signature;

    map.panTo(focusCenter);
    map.setZoom(zoomMode === 'focus' ? 14 : 13);
  }, [map, focusCenter.lat, focusCenter.lng, zoomMode, cameraRequestTick]);

  return null;
};

interface HotspotAdvancedMarkerProps {
  item: SpotHotspotStatus;
  isSelected: boolean;
  onSelect: (spotId: string, markerEl: google.maps.marker.AdvancedMarkerElement | null) => void;
}

const HotspotAdvancedMarker: React.FC<HotspotAdvancedMarkerProps> = ({
  item,
  isSelected,
  onSelect,
}) => {
  const [markerInstance, setMarkerInstance] =
    useState<google.maps.marker.AdvancedMarkerElement | null>(null);

  const refCallback = useCallback(
    (m: google.maps.marker.AdvancedMarkerElement | null) => {
      setMarkerInstance(m);
    },
    []
  );

  const pinColor = getHotspotPinColor(item.hotnessLevel);
  const isTop3 = item.rank <= 3;

  return (
    <AdvancedMarker
      ref={refCallback}
      position={{ lat: item.spot.lat, lng: item.spot.lng }}
      zIndex={isSelected ? 40 : isTop3 ? 25 - item.rank : 10}
      title={`#${item.rank} ${item.spot.name} (${item.accuracyPercent}%)`}
      onClick={() => onSelect(item.spot.id, markerInstance)}
    >
      <div className="group flex flex-col items-center">
        {(isTop3 || isSelected) && (
          <div
            className={`mb-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-bold shadow-sm transition-transform ${
              isSelected
                ? 'border-[#EE4D2D] bg-[#EE4D2D] text-white scale-105'
                : 'border-slate-200/90 bg-white/95 text-slate-900 dark:border-zinc-700 dark:bg-zinc-900/95 dark:text-zinc-50'
            }`}
          >
            #{item.rank} {shortSpotLabel(item.spot.name)} · {item.accuracyPercent}%
          </div>
        )}

        <div
          className={`flex items-center justify-center rounded-full border-2 border-white font-mono-num text-[11px] font-extrabold text-white shadow-md transition-transform ${
            isSelected
              ? 'h-8 w-8 scale-110 ring-4 ring-[#EE4D2D]/25'
              : isTop3
              ? 'h-7 w-7 group-hover:scale-105'
              : 'h-6 w-6 text-[10px] opacity-90 group-hover:scale-105'
          }`}
          style={{ backgroundColor: pinColor }}
        >
          {item.rank}
        </div>
      </div>
    </AdvancedMarker>
  );
};

export const RadarSpotMapCard: React.FC<RadarSpotMapCardProps> = ({
  hotspots,
  personalSpots,
  driverCoords,
  isFollowingGps,
  isRefreshingGps = false,
  gpsMessage,
  realtimeHour,
  isDarkMode,
  hasMapsApiKey,
  selectedSpotId,
  onSelectSpot,
  onToggleFollowGps,
  onRefreshGpsAndHotspots,
  onUseSpotInTimer,
}) => {
  const apiStatus = useApiLoadingStatus();
  const mapInstance = useMap(RADAR_MAP_ID);

  const [zoomMode, setZoomMode] = useState<'focus' | 'full'>('focus');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<MapFilterCategory>('all');
  const [mapTypeId, setMapTypeId] = useState<MapLayerMode>('roadmap');
  const [showTraffic, setShowTraffic] = useState<boolean>(true);
  const [showTransit, setShowTransit] = useState<boolean>(true);
  const [layersOpen, setLayersOpen] = useState<boolean>(false);
  const [cameraRequestTick, setCameraRequestTick] = useState<number>(0);
  const [infoAnchor, setInfoAnchor] =
    useState<google.maps.marker.AdvancedMarkerElement | null>(null);
  const [showInfoWindow, setShowInfoWindow] = useState<boolean>(false);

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

  const isDriverNearBogor = driverDistFromBogorKm !== null && driverDistFromBogorKm <= 25;

  const filteredHotspots = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return hotspots.filter((item) => {
      if (activeFilter === 'food' && !item.spot.serviceFocus.includes('Food')) return false;
      if (activeFilter === 'spx' && !item.spot.serviceFocus.includes('SPX')) return false;
      if (activeFilter === 'shelter' && !item.spot.rainSafe) return false;
      if (activeFilter === 'personal') return false;

      if (!q) return true;
      return (
        item.spot.name.toLowerCase().includes(q) ||
        item.spot.area.toLowerCase().includes(q) ||
        item.spot.description.toLowerCase().includes(q)
      );
    });
  }, [hotspots, activeFilter, searchQuery]);

  const filteredPersonalSpots = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return personalSpots.filter((ps) => {
      if (ps.lat === null || ps.lng === null) return false;
      if (activeFilter !== 'all' && activeFilter !== 'personal') return false;
      if (!q) return true;
      return (
        ps.name.toLowerCase().includes(q) ||
        ps.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [personalSpots, activeFilter, searchQuery]);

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
    if (searchQuery.trim() && filteredHotspots[0]) {
      return { lat: filteredHotspots[0].spot.lat, lng: filteredHotspots[0].spot.lng };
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
    return BOGOR_CENTER;
  }, [driverCoords, filteredHotspots, isDriverNearBogor, isFollowingGps, searchQuery, selectedHotspot]);

  const ringAnchor = useMemo(() => {
    if (driverCoords && isDriverNearBogor) {
      return { lat: driverCoords.lat, lng: driverCoords.lng };
    }
    return focusCenter;
  }, [driverCoords, focusCenter, isDriverNearBogor]);

  const handleSelectMarker = useCallback(
    (spotId: string, markerEl: google.maps.marker.AdvancedMarkerElement | null) => {
      onSelectSpot(spotId);
      setInfoAnchor(markerEl);
      setShowInfoWindow(Boolean(markerEl));
    },
    [onSelectSpot]
  );

  const handleZoomStep = (delta: number) => {
    if (mapInstance) {
      const current = mapInstance.getZoom() ?? 14;
      mapInstance.setZoom(Math.max(10, Math.min(18, current + delta)));
      return;
    }
    setZoomMode(delta > 0 ? 'focus' : 'full');
  };

  const handleRecenterGps = () => {
    onRefreshGpsAndHotspots();
    setCameraRequestTick((t) => t + 1);
  };

  const isMapError =
    !hasMapsApiKey ||
    apiStatus === APILoadingStatus.AUTH_FAILURE ||
    apiStatus === APILoadingStatus.FAILED;

  return (
    <section
      aria-labelledby="radar-map-heading"
      className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition-colors dark:border-zinc-800 dark:bg-zinc-900 sm:p-5"
    >
      {/* 1. Header + Realtime Hour & Instant Manual GPS Update */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Radar className="h-5 w-5 text-[#1A73E8] dark:text-[#60A5FA]" aria-hidden="true" />
            <h2
              id="radar-map-heading"
              className="text-base font-bold text-slate-900 dark:text-zinc-50 sm:text-lg"
            >
              Peta Radar Titik Ramai
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-zinc-400">
            Rekomendasi aktif realtime mengikuti jam sekarang · update GPS manual kapan saja.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            data-testid="realtime-hour-badge"
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200"
          >
            <Clock className="h-3.5 w-3.5 shrink-0 text-[#1A73E8] dark:text-sky-400" aria-hidden="true" />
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
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#1A73E8] px-3 py-1.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#1557B0] active:scale-[0.97] disabled:opacity-70"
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
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 dark:bg-zinc-950/70">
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

      {/* 3. Real Google Maps Container with Android-Style Floating Controls */}
      <div
        data-testid="radar-google-map-container"
        className="relative mt-3 h-[390px] w-full overflow-hidden rounded-2xl border border-slate-300/90 bg-[#E8EAED] shadow-inner dark:border-zinc-800 dark:bg-[#1E2631] sm:h-[440px]"
      >
        {/* Top Floating Google Maps Android Search Pill & Category Filter Chips */}
        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex flex-col gap-2 p-2.5 sm:p-3">
          {/* Search Bar */}
          <div className="pointer-events-auto flex items-center gap-2 rounded-full border border-slate-200/90 bg-white/95 px-3 py-1.5 shadow-md backdrop-blur-xs dark:border-zinc-700/80 dark:bg-zinc-900/95">
            <MapPin className="h-4 w-4 shrink-0 text-[#EA4335]" aria-hidden="true" />
            <label htmlFor="radar-map-search-input" className="sr-only">
              Cari spot ramai atau area di Bogor dan Ciomas
            </label>
            <input
              id="radar-map-search-input"
              data-testid="radar-map-search-input"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari titik ramai / area Bogor..."
              className="min-w-0 flex-1 bg-transparent text-xs font-medium text-slate-900 placeholder:text-slate-500 focus:outline-none dark:text-zinc-100 dark:placeholder:text-zinc-400 sm:text-sm"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Hapus pencarian peta"
                className="flex h-6 w-6 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : (
              <Search className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
            )}
          </div>

          {/* Horizontal Scrollable Google Maps Filter Pills */}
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
                  onClick={() => {
                    setActiveFilter(id);
                    setShowInfoWindow(false);
                  }}
                  aria-pressed={active}
                  className={`inline-flex min-h-[32px] shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold shadow-sm transition whitespace-nowrap ${
                    active
                      ? 'border-[#1A73E8] bg-[#D3E3FD] text-[#041E49] dark:border-sky-400 dark:bg-sky-950 dark:text-sky-100'
                      : 'border-slate-200/90 bg-white/95 text-slate-800 hover:bg-slate-50 dark:border-zinc-700/80 dark:bg-zinc-900/95 dark:text-zinc-200'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Floating Top-Right Layers Button & Popover (below search + chips) */}
        <div className="absolute right-2.5 top-[92px] z-10 flex flex-col items-end gap-2 sm:right-3 sm:top-[96px]">
          <button
            type="button"
            data-testid="radar-map-layers-btn"
            onClick={() => setLayersOpen((v) => !v)}
            aria-expanded={layersOpen}
            aria-label="Ubah tampilan lapisan peta Google Maps"
            title="Lapisan Peta"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-sky-200/90 bg-[#D3E3FD] text-[#041E49] shadow-md transition hover:bg-[#C2D7FC] active:scale-95 dark:border-sky-800 dark:bg-[#1E3A5F] dark:text-sky-100"
          >
            <Layers className="h-4.5 w-4.5" aria-hidden="true" />
          </button>

          {layersOpen && (
            <div className="w-52 rounded-2xl border border-slate-200 bg-white/98 p-3 shadow-xl backdrop-blur-xs dark:border-zinc-700 dark:bg-zinc-900/98">
              <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-zinc-400">
                Jenis Peta
              </p>
              <div className="mt-1.5 grid grid-cols-3 gap-1">
                {(
                  [
                    { id: 'roadmap', label: 'Standar' },
                    { id: 'hybrid', label: 'Satelit' },
                    { id: 'terrain', label: 'Medan' },
                  ] as const
                ).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => setMapTypeId(mode.id)}
                    aria-pressed={mapTypeId === mode.id}
                    className={`min-h-[30px] rounded-lg px-1.5 py-1 text-[11px] font-semibold transition ${
                      mapTypeId === mode.id
                        ? 'bg-[#1A73E8] text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-zinc-800 dark:text-zinc-300'
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>

              <div className="mt-2.5 border-t border-slate-100 pt-2 dark:border-zinc-800">
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-zinc-400">
                  Lapisan Aktif
                </p>
                <div className="mt-1.5 flex flex-col gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowTraffic((v) => !v)}
                    aria-pressed={showTraffic}
                    className={`flex min-h-[30px] items-center justify-between rounded-lg px-2 py-1 text-xs font-semibold transition ${
                      showTraffic
                        ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200'
                        : 'bg-slate-50 text-slate-600 dark:bg-zinc-800 dark:text-zinc-400'
                    }`}
                  >
                    <span>Lalu Lintas</span>
                    <span>{showTraffic ? 'Aktif' : 'Mati'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowTransit((v) => !v)}
                    aria-pressed={showTransit}
                    className={`flex min-h-[30px] items-center justify-between rounded-lg px-2 py-1 text-xs font-semibold transition ${
                      showTransit
                        ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200'
                        : 'bg-slate-50 text-slate-600 dark:bg-zinc-800 dark:text-zinc-400'
                    }`}
                  >
                    <span>Jalur KRL &amp; Transit</span>
                    <span>{showTransit ? 'Aktif' : 'Mati'}</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Floating Bottom-Right Google Maps GPS Target + Zoom + Teal Directions Stack */}
        <div className="absolute bottom-6 right-2.5 z-10 flex flex-col items-end gap-2 sm:right-3">
          <div className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white/95 shadow-md dark:border-zinc-700 dark:bg-zinc-900/95">
            <button
              type="button"
              onClick={() => handleZoomStep(1)}
              aria-label="Perbesar peta Google Maps"
              className="flex h-8 w-9 items-center justify-center border-b border-slate-200 text-slate-700 transition hover:bg-slate-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => handleZoomStep(-1)}
              aria-label="Perkecil peta Google Maps"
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
                selectedHotspot.spot.lng,
                selectedHotspot.spot.name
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

        {/* Google Maps Canvas or Fallback State */}
        {isMapError ? (
          <div className="flex h-full w-full flex-col items-center justify-center px-6 text-center">
            <MapPin className="h-8 w-8 text-[#EA4335]" aria-hidden="true" />
            <p className="mt-2 text-sm font-bold text-slate-800 dark:text-zinc-100">
              Peta Google Maps tidak dapat dimuat
            </p>
            <p className="mt-1 max-w-sm text-xs text-slate-600 dark:text-zinc-400">
              {!hasMapsApiKey
                ? 'Kunci Google Maps belum terbaca oleh browser. Tekan Muat Ulang untuk menyegarkan environment.'
                : 'Gagal terhubung ke layanan Google Maps Platform. Pastikan koneksi internet aktif atau kuota kunci mencukupi.'}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-3 inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[#1A73E8] px-3.5 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-[#1557B0]"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Muat Ulang Peta</span>
            </button>
          </div>
        ) : (
          <GoogleMap
            id={RADAR_MAP_ID}
            mapId="DEMO_MAP_ID"
            defaultCenter={BOGOR_CENTER}
            defaultZoom={14}
            mapTypeId={mapTypeId}
            colorScheme={isDarkMode ? ColorScheme.DARK : ColorScheme.LIGHT}
            gestureHandling="greedy"
            disableDefaultUI={true}
            scaleControl={true}
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
            style={{ width: '100%', height: '100%' }}
            onClick={() => setShowInfoWindow(false)}
          >
            <RadarOverlaysController
              focusCenter={focusCenter}
              ringAnchor={ringAnchor}
              gpsAccuracyMeters={driverCoords?.accuracy ?? null}
              zoomMode={zoomMode}
              showTraffic={showTraffic}
              showTransit={showTransit}
              cameraRequestTick={cameraRequestTick}
            />

            {/* Ranked Bogor & Ciomas Hotspot Advanced Markers */}
            {filteredHotspots.map((item) => (
              <HotspotAdvancedMarker
                key={item.spot.id}
                item={item}
                isSelected={selectedHotspot?.spot.id === item.spot.id}
                onSelect={handleSelectMarker}
              />
            ))}

            {/* Personal Saved Spots (Gold Star Pin like Google Maps Saved Places) */}
            {filteredPersonalSpots.map((ps) => (
              <AdvancedMarker
                key={ps.id}
                position={{ lat: ps.lat as number, lng: ps.lng as number }}
                zIndex={28}
                title={`Spot Pribadi: ${ps.name}`}
              >
                <div className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-[#F59E0B] text-white shadow-md">
                  <Star className="h-3.5 w-3.5 fill-white" aria-hidden="true" />
                </div>
              </AdvancedMarker>
            ))}

            {/* Live Driver GPS Blue Dot ("Anda") */}
            {driverCoords && (
              <AdvancedMarker
                position={{ lat: driverCoords.lat, lng: driverCoords.lng }}
                zIndex={50}
                title="Posisi GPS Anda"
              >
                <div
                  data-testid="radar-driver-gps-dot"
                  className="relative flex flex-col items-center"
                >
                  <span
                    aria-hidden="true"
                    className="h-9 w-9 rounded-full bg-[#1A73E8]/25 animate-ping absolute -top-2.5"
                  />
                  <div className="relative h-4.5 w-4.5 rounded-full border-[3px] border-white bg-[#1A73E8] shadow-md" />
                  <span className="mt-1 rounded-full bg-white/95 px-1.5 py-0.5 text-[10px] font-extrabold text-[#1A73E8] shadow-xs dark:bg-zinc-900/95 dark:text-[#60A5FA]">
                    Anda
                  </span>
                </div>
              </AdvancedMarker>
            )}

            {/* Anchored InfoWindow for Selected Marker */}
            {showInfoWindow && infoAnchor && selectedHotspot && (
              <InfoWindow
                anchor={infoAnchor}
                maxWidth={250}
                onCloseClick={() => setShowInfoWindow(false)}
              >
                <div className="p-0.5 text-slate-900">
                  <p className="text-[11px] font-bold text-[#EE4D2D]">
                    Peringkat #{selectedHotspot.rank} · {selectedHotspot.hotnessLevel} (
                    {selectedHotspot.accuracyPercent}%)
                  </p>
                  <p className="mt-0.5 text-sm font-bold leading-snug text-slate-900">
                    {selectedHotspot.spot.name}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-600">
                    {selectedHotspot.activeHourWindowLabel}
                    {selectedHotspot.distanceKm !== null
                      ? ` · ${formatDistanceLabel(selectedHotspot.distanceKm)}`
                      : ''}
                  </p>
                  <div className="mt-2 flex items-center gap-1.5">
                    <a
                      href={buildMapsDirectionsUrl(
                        selectedHotspot.spot.lat,
                        selectedHotspot.spot.lng,
                        selectedHotspot.spot.name
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg bg-[#EE4D2D] px-2.5 py-1 text-[11px] font-bold text-white"
                    >
                      <Navigation className="h-3 w-3" aria-hidden="true" />
                      <span>Rute</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        onUseSpotInTimer(selectedHotspot.spot.id);
                        setShowInfoWindow(false);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-800"
                    >
                      <Timer className="h-3 w-3 text-[#EE4D2D]" aria-hidden="true" />
                      <span>Setel Timer</span>
                    </button>
                  </div>
                </div>
              </InfoWindow>
            )}
          </GoogleMap>
        )}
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
                setShowInfoWindow(false);
                setCameraRequestTick((t) => t + 1);
              }}
              aria-pressed={isSelected}
              className={`flex min-h-[48px] items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition ${
                isSelected
                  ? 'border-[#EE4D2D] bg-[#EE4D2D]/8 dark:border-[#FF7A59] dark:bg-[#EE4D2D]/15'
                  : 'border-slate-200 bg-slate-50/70 hover:bg-slate-100 dark:border-zinc-800 dark:bg-zinc-950/60 dark:hover:bg-zinc-800'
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
          className="mt-3 rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 dark:border-zinc-800 dark:bg-zinc-950/70"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="font-mono-num font-bold text-[#EE4D2D] dark:text-[#FF7A59]">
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
                  selectedHotspot.spot.lng,
                  selectedHotspot.spot.name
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

      {/* 6. Legend & Active Hour Accuracy */}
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

        <span className="inline-flex items-center gap-1 font-semibold text-slate-700 dark:text-zinc-300">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          <span>Akurasi Top 3: {avgTopAccuracy}%</span>
        </span>
      </div>
    </section>
  );
};
