import React, { useEffect, useMemo, useState } from 'react';
import L from 'leaflet';
import {
  Circle,
  CircleMarker,
  MapContainer,
  Popup,
  TileLayer,
  useMap,
} from 'react-leaflet';
import { Eye, Flame, MapPin, WifiOff } from 'lucide-react';
import { BOGOR_SAMPLE_HEAT_POINTS } from '../data/bogorGeo';
import type { OrderLog } from '../types/field';
import { getWibClockContext } from '../utils/fieldLogic';
import {
  findNearestBogorZoneName,
  prepareTodayHeatmapData,
  type HeatmapServiceFilter,
} from '../utils/heatmapLogic';
import { BOGOR_HEATMAP_CENTER, OSM_TILE_LAYERS } from '../utils/osmMapLogic';

interface OrderHeatmapCardProps {
  orders: OrderLog[];
  todayDateKey: string;
  isDarkMode: boolean;
}

interface PlottedHeatPoint {
  id: string;
  service: 'Food' | 'SPX';
  lat: number;
  lng: number;
  zoneName: string;
  timeLabel: string;
  isPreview: boolean;
  nearbyIntensity: number;
}

interface HeatmapBoundsControllerProps {
  points: PlottedHeatPoint[];
}

const HeatmapBoundsController: React.FC<HeatmapBoundsControllerProps> = ({ points }) => {
  const map = useMap();

  useEffect(() => {
    if (points.length === 0) {
      map.setView([BOGOR_HEATMAP_CENTER.lat, BOGOR_HEATMAP_CENTER.lng], 13);
      return;
    }
    if (points.length === 1) {
      map.setView([points[0].lat, points[0].lng], 14);
      return;
    }
    const bounds = L.latLngBounds(points.map((pt) => [pt.lat, pt.lng] as [number, number]));
    map.fitBounds(bounds, { padding: [36, 36], maxZoom: 15 });
  }, [map, points]);

  return null;
};

export const OrderHeatmapCard: React.FC<OrderHeatmapCardProps> = ({
  orders,
  todayDateKey,
}) => {
  const [serviceFilter, setServiceFilter] = useState<HeatmapServiceFilter>('all');
  const [showPreview, setShowPreview] = useState(false);
  const [selectedPointId, setSelectedPointId] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [hasTileFailure, setHasTileFailure] = useState<boolean>(false);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      setHasTileFailure(false);
    };
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const dataset = useMemo(
    () => prepareTodayHeatmapData(orders, todayDateKey, serviceFilter),
    [orders, todayDateKey, serviceFilter]
  );

  const plottedPoints: PlottedHeatPoint[] = useMemo(() => {
    const sourcePoints = showPreview
      ? BOGOR_SAMPLE_HEAT_POINTS.filter(
          (p) => serviceFilter === 'all' || p.service === serviceFilter
        ).map((p) => ({
          id: p.id,
          service: p.service,
          lat: p.lat,
          lng: p.lng,
          timestamp: Date.now(),
          label: p.label,
          isPreview: true,
        }))
      : dataset.insidePoints.map((p) => ({
          ...p,
          label: '',
          isPreview: false,
        }));

    return sourcePoints.map((pt) => {
      const ctx = getWibClockContext(new Date(pt.timestamp));
      const nearbyCount = sourcePoints.filter((other) => {
        const dLat = (other.lat - pt.lat) * 111;
        const dLng = (other.lng - pt.lng) * 110;
        return Math.hypot(dLat, dLng) <= 1.1;
      }).length;
      return {
        id: pt.id,
        service: pt.service,
        lat: pt.lat,
        lng: pt.lng,
        zoneName: pt.label || findNearestBogorZoneName(pt.lat, pt.lng),
        timeLabel: pt.isPreview ? 'Contoh Titik' : `${ctx.shortTime} WIB`,
        isPreview: pt.isPreview,
        nearbyIntensity: Math.min(1, nearbyCount / 3),
      };
    });
  }, [dataset.insidePoints, showPreview, serviceFilter]);

  const activeHottestZone = useMemo(() => {
    if (!showPreview) return dataset.hottestZoneName;
    if (plottedPoints.length === 0) return null;
    const counts: Record<string, number> = {};
    for (const pt of plottedPoints) {
      const z = findNearestBogorZoneName(pt.lat, pt.lng);
      counts[z] = (counts[z] ?? 0) + 1;
    }
    let best: string | null = null;
    let max = -1;
    for (const [k, v] of Object.entries(counts)) {
      if (v > max) {
        max = v;
        best = k;
      }
    }
    return best;
  }, [showPreview, dataset.hottestZoneName, plottedPoints]);

  const osmStandard = OSM_TILE_LAYERS.standard;
  const showOfflineBanner = !isOnline || hasTileFailure;

  return (
    <section
      aria-labelledby="heatmap-heading"
      data-testid="order-heatmap-card"
      className="rounded-3xl border border-slate-200 bg-white p-4 shadow-xs dark:border-white/[0.08] dark:bg-[#1A1A1A] sm:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Flame className="h-5 w-5 text-[#EE4D2D] dark:text-[#C6FF4A]" aria-hidden="true" />
            <h2
              id="heatmap-heading"
              className="text-base font-bold text-slate-900 dark:text-white"
            >
              Heatmap Intensitas Order
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400">
            Sebaran koordinat order hari ini di peta OpenStreetMap Bogor &amp; Ciomas.
          </p>
        </div>

        <div
          role="group"
          aria-label="Filter layanan pada heatmap"
          className="inline-flex rounded-xl bg-slate-100 p-1 dark:bg-zinc-800"
        >
          {(
            [
              { id: 'all', label: 'Semua' },
              { id: 'Food', label: 'Food' },
              { id: 'SPX', label: 'SPX' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setServiceFilter(item.id);
                setSelectedPointId(null);
              }}
              aria-pressed={serviceFilter === item.id}
              className={`min-h-[34px] rounded-lg px-2.5 py-1 text-xs font-semibold transition-all whitespace-nowrap ${
                serviceFilter === item.id
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-zinc-950 dark:text-zinc-50'
                  : 'text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-100'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-zinc-400">
        <p>
          <span className="font-mono-num font-bold text-slate-900 dark:text-zinc-100">
            {plottedPoints.length}
          </span>{' '}
          {showPreview ? 'titik contoh Bogor' : 'order GPS terplot hari ini'}
          {activeHottestZone && (
            <>
              <span aria-hidden="true"> · </span>
              <span>
                Zona terpanas:{' '}
                <strong className="font-semibold text-[#EE4D2D] dark:text-[#C6FF4A]">
                  {activeHottestZone}
                </strong>
              </span>
            </>
          )}
        </p>

        <button
          type="button"
          data-testid="heatmap-preview-btn"
          onClick={() => {
            setShowPreview((v) => !v);
            setSelectedPointId(null);
          }}
          aria-pressed={showPreview}
          className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
            showPreview
              ? 'border-[#EE4D2D]/50 bg-[#EE4D2D]/10 text-[#EE4D2D] dark:border-[#C6FF4A]/50 dark:text-[#C6FF4A]'
              : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
          }`}
        >
          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{showPreview ? 'Tutup Contoh' : 'Pratinjau Contoh'}</span>
        </button>
      </div>

      {/* Leaflet OpenStreetMap Weighted-Circle Heatmap */}
      <div
        data-testid="bogor-heatmap-map"
        className="relative isolate z-0 mt-3 h-[340px] w-full overflow-hidden rounded-2xl border border-slate-300/90 bg-[#E8EAED] dark:border-zinc-800 dark:bg-[#1B232E] sm:h-[390px]"
      >
        {showOfflineBanner && (
          <div
            role="status"
            data-testid="heatmap-offline-banner"
            className="pointer-events-auto absolute bottom-8 left-2.5 z-[850] max-w-[260px] rounded-xl border border-amber-400/40 bg-[#111111]/95 px-3 py-2 text-[11px] text-amber-200 shadow-lg"
          >
            <div className="flex items-start gap-2">
              <WifiOff className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" aria-hidden="true" />
              <p className="leading-snug">
                {!isOnline
                  ? 'Mode offline: peta dasar tidak termuat, lingkaran sebaran order tetap tampil.'
                  : 'Sebagian tile peta gagal dimuat. Periksa koneksi internet Anda.'}
              </p>
            </div>
          </div>
        )}

        <MapContainer
          center={[BOGOR_HEATMAP_CENTER.lat, BOGOR_HEATMAP_CENTER.lng]}
          zoom={13}
          minZoom={10}
          maxZoom={18}
          attributionControl={true}
          className="h-full w-full"
        >
          <TileLayer
            url={osmStandard.url}
            attribution={osmStandard.attribution}
            maxZoom={osmStandard.maxZoom}
            eventHandlers={{
              tileerror: () => setHasTileFailure(true),
              load: () => setHasTileFailure(false),
            }}
          />

          <HeatmapBoundsController points={plottedPoints} />

          {/* Weighted Heat Circles (outer + core) */}
          {plottedPoints.map((pt) => {
            const outerColor = pt.service === 'Food' ? '#FB923C' : '#38BDF8';
            const coreColor = pt.service === 'Food' ? '#EA4335' : '#1A73E8';
            return (
              <React.Fragment key={`heat-${pt.id}`}>
                <Circle
                  center={[pt.lat, pt.lng]}
                  radius={520 + pt.nearbyIntensity * 240}
                  pathOptions={{
                    stroke: false,
                    fillColor: outerColor,
                    fillOpacity: 0.16 + pt.nearbyIntensity * 0.12,
                  }}
                />
                <Circle
                  center={[pt.lat, pt.lng]}
                  radius={230 + pt.nearbyIntensity * 90}
                  pathOptions={{
                    stroke: false,
                    fillColor: coreColor,
                    fillOpacity: 0.28 + pt.nearbyIntensity * 0.18,
                  }}
                />
              </React.Fragment>
            );
          })}

          {/* Interactive Order Points */}
          {plottedPoints.map((pt) => {
            const isSelected = selectedPointId === pt.id;
            const dotColor = pt.service === 'Food' ? '#EA4335' : '#1A73E8';
            return (
              <CircleMarker
                key={`pin-${pt.id}`}
                center={[pt.lat, pt.lng]}
                radius={isSelected ? 8 : 6}
                pathOptions={{
                  color: '#ffffff',
                  weight: 2,
                  fillColor: dotColor,
                  fillOpacity: 1,
                }}
                eventHandlers={{
                  click: () => setSelectedPointId(pt.id),
                }}
              >
                <Popup maxWidth={210}>
                  <div className="text-slate-900">
                    <p className="text-xs font-bold">
                      {pt.service === 'Food' ? 'ShopeeFood' : 'SPX Instant'} · {pt.zoneName}
                    </p>
                    <p className="font-mono-num mt-0.5 text-[11px] text-slate-600">
                      {pt.timeLabel}
                    </p>
                  </div>
                </Popup>
              </CircleMarker>
            );
          })}
        </MapContainer>
      </div>

      {!showPreview && plottedPoints.length === 0 && (
        <div className="mt-3 flex items-start gap-2 rounded-xl bg-slate-100/80 p-3 text-xs text-slate-600 dark:bg-zinc-800/60 dark:text-zinc-300">
          <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#EE4D2D]" aria-hidden="true" />
          <div>
            {dataset.outsidePoints.length > 0 ? (
              <p>
                Ada <strong>{dataset.outsidePoints.length}</strong> order hari ini dengan GPS di luar area peta Bogor &amp; Ciomas.
              </p>
            ) : (
              <p>
                Belum ada order hari ini dengan koordinat GPS di Bogor. Aktifkan izin lokasi lalu tekan <strong>+ Food</strong> / <strong>+ SPX</strong>, atau klik <strong>Pratinjau Contoh</strong> untuk melihat simulasi kepadatan.
              </p>
            )}
          </div>
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 text-[11px] font-medium text-slate-500 dark:border-zinc-800 dark:text-zinc-400">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#EA4335]" aria-hidden="true" />
            <span>Food</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#1A73E8]" aria-hidden="true" />
            <span>SPX</span>
          </span>
        </div>

        <div className="flex items-center gap-1.5" aria-label="Skala intensitas panas">
          <span>Sepi</span>
          <div className="flex h-2 w-20 overflow-hidden rounded-full">
            {['#FDE047', '#FDBA74', '#FB923C', '#F97316', '#EA4335'].map((hex, i) => (
              <span key={i} className="h-full flex-1" style={{ backgroundColor: hex }} />
            ))}
          </div>
          <span>Padat</span>
        </div>
      </div>
    </section>
  );
};
