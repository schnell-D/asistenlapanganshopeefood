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
import { Eye, Flame, MapPin, Moon, Package, ShoppingBag, Sun, WifiOff } from 'lucide-react';
import { BOGOR_SAMPLE_HEAT_POINTS } from '../data/bogorGeo';
import { MAP_TOKENS } from '../theme/tokens';
import type { OrderLog } from '../types/field';
import { getWibClockContext } from '../utils/fieldLogic';
import {
  findNearestBogorZoneName,
  prepareTodayHeatmapData,
  type HeatmapServiceFilter,
} from '../utils/heatmapLogic';
import { BOGOR_HEATMAP_CENTER, OSM_TILE_LAYERS } from '../utils/osmMapLogic';
import { Button } from './ui/Button';
import { Card } from './ui/Card';
import { Chip } from './ui/Chip';
import { SectionHeader } from './ui/SectionHeader';

interface OrderHeatmapCardProps {
  orders: OrderLog[];
  todayDateKey: string;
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
  const [isMapDark, setIsMapDark] = useState(true);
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
    <Card
      as="section"
      aria-labelledby="heatmap-heading"
      data-testid="order-heatmap-card"
      padding="md"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <SectionHeader
          headingId="heatmap-heading"
          title="Heatmap Intensitas Order"
          subtitle="Sebaran koordinat order hari ini di peta OpenStreetMap Bogor & Ciomas."
          icon={<Flame className="h-5 w-5" />}
        />

        <div
          role="group"
          aria-label="Filter layanan pada heatmap"
          className="flex items-center gap-1.5"
        >
          {(
            [
              { id: 'all', label: 'Semua' },
              { id: 'Food', label: 'Food' },
              { id: 'SPX', label: 'SPX' },
            ] as const
          ).map((item) => (
            <Chip
              key={item.id}
              variant="neutral"
              active={serviceFilter === item.id}
              onClick={() => {
                setServiceFilter(item.id);
                setSelectedPointId(null);
              }}
            >
              {item.label}
            </Chip>
          ))}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
        <p>
          <span className="font-mono-num font-bold text-ink">
            {plottedPoints.length}
          </span>{' '}
          {showPreview ? 'titik contoh Bogor' : 'order GPS terplot hari ini'}
          {activeHottestZone && (
            <>
              <span aria-hidden="true"> · </span>
              <span>
                Zona terpanas:{' '}
                <strong className="font-semibold text-accent">
                  {activeHottestZone}
                </strong>
              </span>
            </>
          )}
        </p>

        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            variant="secondary"
            size="sm"
            data-testid="heatmap-map-theme-toggle"
            onClick={() => setIsMapDark((v) => !v)}
          >
            {isMapDark ? (
              <Sun className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Moon className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{isMapDark ? 'Peta Terang' : 'Peta Gelap'}</span>
          </Button>

          <Button
            variant="secondary"
            size="sm"
            data-testid="heatmap-preview-btn"
            onClick={() => {
              setShowPreview((v) => !v);
              setSelectedPointId(null);
            }}
            aria-pressed={showPreview}
            className={showPreview ? 'border-accent/70 text-accent' : ''}
          >
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{showPreview ? 'Tutup Contoh' : 'Pratinjau Contoh'}</span>
          </Button>
        </div>
      </div>

      {/* Leaflet OpenStreetMap Weighted-Circle Heatmap */}
      <div
        data-testid="bogor-heatmap-map"
        className={`relative isolate z-0 mt-3 h-[340px] w-full overflow-hidden rounded-2xl border border-line bg-canvas sm:h-[390px] ${
          isMapDark ? 'sf-map-dark' : ''
        }`}
      >
        {showOfflineBanner && (
          <div
            role="status"
            data-testid="heatmap-offline-banner"
            className="pointer-events-auto absolute bottom-8 left-2.5 z-[850] max-w-[260px] rounded-2xl border border-warn/45 bg-card/95 px-3 py-2 text-[11px] text-warn shadow-lg"
          >
            <div className="flex items-start gap-2">
              <WifiOff className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warn" aria-hidden="true" />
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

          {/* Weighted Heat Circles using Theme Tokens */}
          {plottedPoints.map((pt) => {
            const outerColor = MAP_TOKENS.heatOuterDefault;
            const coreColor =
              pt.nearbyIntensity > 0.5
                ? MAP_TOKENS.heatCoreDense
                : MAP_TOKENS.heatOuterDefault;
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
            const dotColor =
              pt.service === 'Food' ? MAP_TOKENS.heatDotFood : MAP_TOKENS.heatDotSpx;
            return (
              <CircleMarker
                key={`pin-${pt.id}`}
                center={[pt.lat, pt.lng]}
                radius={isSelected ? 8 : 6}
                pathOptions={{
                  color: MAP_TOKENS.markerDarkInk,
                  weight: 2,
                  fillColor: dotColor,
                  fillOpacity: 1,
                }}
                eventHandlers={{
                  click: () => setSelectedPointId(pt.id),
                }}
              >
                <Popup maxWidth={210}>
                  <div className="text-ink">
                    <p className="text-xs font-bold">
                      {pt.service === 'Food' ? 'ShopeeFood' : 'SPX Instant'} · {pt.zoneName}
                    </p>
                    <p className="font-mono-num mt-0.5 text-[11px] text-muted">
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
        <Card variant="inset" padding="sm" className="mt-3 flex items-start gap-2 text-xs text-muted">
          <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
          <div>
            {dataset.outsidePoints.length > 0 ? (
              <p>
                Ada <strong className="text-ink">{dataset.outsidePoints.length}</strong> order hari ini dengan GPS di luar area peta Bogor &amp; Ciomas.
              </p>
            ) : (
              <p>
                Belum ada order hari ini dengan koordinat GPS di Bogor. Aktifkan izin lokasi lalu tekan <strong className="text-ink">+ Food</strong> / <strong className="text-ink">+ SPX</strong>, atau klik <strong className="text-ink">Pratinjau Contoh</strong> untuk melihat simulasi kepadatan.
              </p>
            )}
          </div>
        </Card>
      )}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3 text-[11px] font-medium text-muted">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5 text-ink">
            <ShoppingBag className="h-3.5 w-3.5 text-ink" aria-hidden="true" />
            <span>Food</span>
          </span>
          <span className="inline-flex items-center gap-1.5 text-muted">
            <Package className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
            <span>SPX</span>
          </span>
        </div>

        <div className="flex items-center gap-1.5" aria-label="Skala intensitas panas">
          <span>Sepi</span>
          <div className="flex h-2 w-20 overflow-hidden rounded-full border border-line">
            {MAP_TOKENS.heatScale.map((hex, i) => (
              <span key={i} className="h-full flex-1" style={{ backgroundColor: hex }} />
            ))}
          </div>
          <span>Padat</span>
        </div>
      </div>
    </Card>
  );
};
