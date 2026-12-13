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
import { Eye, Flame, MapPin } from 'lucide-react';
import { BOGOR_SAMPLE_HEAT_POINTS } from '../data/bogorGeo';
import type { OrderLog } from '../types/field';
import { getWibClockContext } from '../utils/fieldLogic';
import {
  findNearestBogorZoneName,
  prepareTodayHeatmapData,
  type HeatmapServiceFilter,
} from '../utils/heatmapLogic';

interface OrderHeatmapCardProps {
  orders: OrderLog[];
  todayDateKey: string;
  isDarkMode: boolean;
  hasMapsApiKey: boolean;
}

interface PlottedHeatPoint {
  id: string;
  service: 'Food' | 'SPX';
  lat: number;
  lng: number;
  zoneName: string;
  timeLabel: string;
  isPreview: boolean;
}

const HEATMAP_MAP_ID = 'heatmap-gmap';
const BOGOR_HEATMAP_CENTER = { lat: -6.5945, lng: 106.783 };

interface HeatCirclesLayerProps {
  points: PlottedHeatPoint[];
}

const HeatCirclesLayer: React.FC<HeatCirclesLayerProps> = ({ points }) => {
  const map = useMap(HEATMAP_MAP_ID);
  const circlesRef = useRef<google.maps.Circle[]>([]);

  useEffect(() => {
    if (!map || typeof google === 'undefined' || !google.maps) return;

    circlesRef.current.forEach((circle) => circle.setMap(null));
    circlesRef.current = [];

    const nextCircles: google.maps.Circle[] = [];

    for (const pt of points) {
      // Count nearby points (~1.1 km) to intensify density radius and fill
      const nearbyCount = points.filter((other) => {
        const dLat = (other.lat - pt.lat) * 111;
        const dLng = (other.lng - pt.lng) * 110;
        return Math.hypot(dLat, dLng) <= 1.1;
      }).length;

      const intensity = Math.min(1, nearbyCount / 3);
      const outerColor = pt.service === 'Food' ? '#FB923C' : '#38BDF8';
      const coreColor = pt.service === 'Food' ? '#EA4335' : '#1A73E8';

      nextCircles.push(
        new google.maps.Circle({
          map,
          center: { lat: pt.lat, lng: pt.lng },
          radius: 520 + intensity * 240,
          fillColor: outerColor,
          fillOpacity: 0.14 + intensity * 0.12,
          strokeWeight: 0,
          clickable: false,
        }),
        new google.maps.Circle({
          map,
          center: { lat: pt.lat, lng: pt.lng },
          radius: 230 + intensity * 90,
          fillColor: coreColor,
          fillOpacity: 0.24 + intensity * 0.18,
          strokeWeight: 0,
          clickable: false,
        })
      );
    }

    circlesRef.current = nextCircles;

    if (points.length > 0) {
      const bounds = new google.maps.LatLngBounds();
      points.forEach((pt) => bounds.extend({ lat: pt.lat, lng: pt.lng }));
      if (points.length === 1) {
        map.panTo({ lat: points[0].lat, lng: points[0].lng });
        map.setZoom(14);
      } else {
        map.fitBounds(bounds, 48);
      }
    } else {
      map.panTo(BOGOR_HEATMAP_CENTER);
      map.setZoom(13);
    }

    return () => {
      circlesRef.current.forEach((circle) => circle.setMap(null));
      circlesRef.current = [];
    };
  }, [map, points]);

  return null;
};

interface OrderPointMarkerProps {
  pt: PlottedHeatPoint;
  isSelected: boolean;
  onSelect: (pt: PlottedHeatPoint, markerEl: google.maps.marker.AdvancedMarkerElement | null) => void;
}

const OrderPointMarker: React.FC<OrderPointMarkerProps> = ({
  pt,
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

  return (
    <AdvancedMarker
      ref={refCallback}
      position={{ lat: pt.lat, lng: pt.lng }}
      zIndex={isSelected ? 30 : 12}
      title={`${pt.service} di ${pt.zoneName} (${pt.timeLabel})`}
      onClick={() => onSelect(pt, markerInstance)}
    >
      <div
        className={`rounded-full border-2 border-white shadow-md transition-transform ${
          isSelected ? 'h-4.5 w-4.5 scale-125 ring-4 ring-white/40' : 'h-3.5 w-3.5 hover:scale-110'
        }`}
        style={{
          backgroundColor: pt.service === 'Food' ? '#EA4335' : '#1A73E8',
        }}
      />
    </AdvancedMarker>
  );
};

export const OrderHeatmapCard: React.FC<OrderHeatmapCardProps> = ({
  orders,
  todayDateKey,
  isDarkMode,
  hasMapsApiKey,
}) => {
  const apiStatus = useApiLoadingStatus();
  const [serviceFilter, setServiceFilter] = useState<HeatmapServiceFilter>('all');
  const [showPreview, setShowPreview] = useState(false);
  const [selectedPoint, setSelectedPoint] = useState<PlottedHeatPoint | null>(null);
  const [infoAnchor, setInfoAnchor] =
    useState<google.maps.marker.AdvancedMarkerElement | null>(null);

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
      return {
        id: pt.id,
        service: pt.service,
        lat: pt.lat,
        lng: pt.lng,
        zoneName: pt.label || findNearestBogorZoneName(pt.lat, pt.lng),
        timeLabel: pt.isPreview ? 'Contoh Titik' : `${ctx.shortTime} WIB`,
        isPreview: pt.isPreview,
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

  const handleSelectPoint = useCallback(
    (pt: PlottedHeatPoint, markerEl: google.maps.marker.AdvancedMarkerElement | null) => {
      setSelectedPoint(pt);
      setInfoAnchor(markerEl);
    },
    []
  );

  const isMapError =
    !hasMapsApiKey ||
    apiStatus === APILoadingStatus.AUTH_FAILURE ||
    apiStatus === APILoadingStatus.FAILED;

  return (
    <section
      aria-labelledby="heatmap-heading"
      data-testid="order-heatmap-card"
      className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-zinc-800 dark:bg-zinc-900 sm:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Flame className="h-5 w-5 text-[#EE4D2D]" aria-hidden="true" />
            <h2
              id="heatmap-heading"
              className="text-base font-bold text-slate-900 dark:text-zinc-50"
            >
              Heatmap Intensitas Order
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400">
            Sebaran koordinat order hari ini di peta Google Maps Bogor &amp; Ciomas.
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
                setSelectedPoint(null);
                setInfoAnchor(null);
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
                <strong className="font-semibold text-[#EE4D2D] dark:text-[#FF7A59]">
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
            setSelectedPoint(null);
            setInfoAnchor(null);
          }}
          aria-pressed={showPreview}
          className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
            showPreview
              ? 'border-[#EE4D2D]/50 bg-[#EE4D2D]/10 text-[#EE4D2D] dark:border-[#FF7A59]/50 dark:text-[#FF7A59]'
              : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
          }`}
        >
          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{showPreview ? 'Tutup Contoh' : 'Pratinjau Contoh'}</span>
        </button>
      </div>

      {/* Real Google Maps Heatmap Container */}
      <div
        data-testid="bogor-heatmap-map"
        className="relative mt-3 h-[340px] w-full overflow-hidden rounded-xl border border-slate-300/90 bg-[#E8EAED] dark:border-zinc-800 dark:bg-[#1B232E] sm:h-[390px]"
      >
        {isMapError ? (
          <div className="flex h-full w-full flex-col items-center justify-center px-6 text-center">
            <MapPin className="h-7 w-7 text-[#EA4335]" aria-hidden="true" />
            <p className="mt-2 text-sm font-bold text-slate-800 dark:text-zinc-100">
              Peta Heatmap Google Maps tidak dapat dimuat
            </p>
            <p className="mt-1 max-w-sm text-xs text-slate-600 dark:text-zinc-400">
              {!hasMapsApiKey
                ? 'Kunci Google Maps belum terbaca oleh browser. Tekan Muat Ulang untuk menyegarkan.'
                : 'Gagal terhubung ke Google Maps Platform.'}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-3 inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[#1A73E8] px-3.5 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-[#1557B0]"
            >
              <span>Muat Ulang Peta</span>
            </button>
          </div>
        ) : (
          <GoogleMap
            id={HEATMAP_MAP_ID}
            mapId="DEMO_MAP_ID"
            defaultCenter={BOGOR_HEATMAP_CENTER}
            defaultZoom={13}
            colorScheme={isDarkMode ? ColorScheme.DARK : ColorScheme.LIGHT}
            gestureHandling="greedy"
            disableDefaultUI={true}
            scaleControl={true}
            zoomControl={true}
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
            style={{ width: '100%', height: '100%' }}
            onClick={() => {
              setSelectedPoint(null);
              setInfoAnchor(null);
            }}
          >
            <HeatCirclesLayer points={plottedPoints} />

            {plottedPoints.map((pt) => (
              <OrderPointMarker
                key={pt.id}
                pt={pt}
                isSelected={selectedPoint?.id === pt.id}
                onSelect={handleSelectPoint}
              />
            ))}

            {selectedPoint && infoAnchor && (
              <InfoWindow
                anchor={infoAnchor}
                maxWidth={210}
                onCloseClick={() => {
                  setSelectedPoint(null);
                  setInfoAnchor(null);
                }}
              >
                <div className="text-slate-900">
                  <p className="text-xs font-bold">
                    {selectedPoint.service === 'Food' ? 'ShopeeFood' : 'SPX Instant'} ·{' '}
                    {selectedPoint.zoneName}
                  </p>
                  <p className="font-mono-num mt-0.5 text-[11px] text-slate-600">
                    {selectedPoint.timeLabel}
                  </p>
                </div>
              </InfoWindow>
            )}
          </GoogleMap>
        )}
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
