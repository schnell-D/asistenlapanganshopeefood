import React, { useMemo, useState } from 'react';
import * as d3 from 'd3';
import type { GeoPermissibleObjects } from 'd3';
import { Eye, Flame, MapPin } from 'lucide-react';
import {
  BOGOR_CORRIDORS_GEOJSON,
  BOGOR_LANDMARKS,
  BOGOR_SAMPLE_HEAT_POINTS,
  BOGOR_ZONES_GEOJSON,
} from '../data/bogorGeo';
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
}

interface PlottedPoint {
  id: string;
  service: 'Food' | 'SPX';
  x: number;
  y: number;
  lat: number;
  lng: number;
  zoneName: string;
  timeLabel: string;
  isPreview: boolean;
}

const SVG_WIDTH = 640;
const SVG_HEIGHT = 440;

export const OrderHeatmapCard: React.FC<OrderHeatmapCardProps> = ({
  orders,
  todayDateKey,
}) => {
  const [serviceFilter, setServiceFilter] = useState<HeatmapServiceFilter>('all');
  const [showPreview, setShowPreview] = useState(false);
  const [selectedPointId, setSelectedPointId] = useState<string | null>(null);

  const dataset = useMemo(
    () => prepareTodayHeatmapData(orders, todayDateKey, serviceFilter),
    [orders, todayDateKey, serviceFilter]
  );

  // D3 Mercator projection fitted cleanly to Bogor & Ciomas GeoJSON bounds
  const { projection, pathGenerator, zonePaths, corridorPaths, zoneLabels, landmarkCoords } =
    useMemo(() => {
      const proj = d3
        .geoMercator()
        .fitExtent(
          [
            [26, 26],
            [SVG_WIDTH - 26, SVG_HEIGHT - 26],
          ],
          BOGOR_ZONES_GEOJSON as unknown as GeoPermissibleObjects
        );
      const gen = d3.geoPath(proj);

      const zPaths = BOGOR_ZONES_GEOJSON.features.map((feature) => ({
        id: feature.properties.id,
        name: feature.properties.name,
        d: gen(feature as unknown as GeoPermissibleObjects) ?? '',
      }));

      const cPaths = BOGOR_CORRIDORS_GEOJSON.features.map((feature) => ({
        id: feature.properties.id,
        name: feature.properties.name,
        d: gen(feature as unknown as GeoPermissibleObjects) ?? '',
      }));

      const zLabels = BOGOR_ZONES_GEOJSON.features.map((feature) => {
        const pt = proj([feature.properties.labelLng, feature.properties.labelLat]) ?? [0, 0];
        return {
          id: feature.properties.id,
          name: feature.properties.name,
          x: pt[0],
          y: pt[1],
        };
      });

      const lCoords = BOGOR_LANDMARKS.map((lm) => {
        const pt = proj([lm.lng, lm.lat]) ?? [0, 0];
        return {
          ...lm,
          x: pt[0],
          y: pt[1],
        };
      });

      return {
        projection: proj,
        pathGenerator: gen,
        zonePaths: zPaths,
        corridorPaths: cPaths,
        zoneLabels: zLabels,
        landmarkCoords: lCoords,
      };
    }, []);

  // Build active points (real today GPS orders, or optional Bogor sample preview)
  const plottedPoints: PlottedPoint[] = useMemo(() => {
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

    return sourcePoints
      .map((pt) => {
        const projected = projection([pt.lng, pt.lat]);
        if (!projected) return null;
        const ctx = getWibClockContext(new Date(pt.timestamp));
        return {
          id: pt.id,
          service: pt.service,
          x: projected[0],
          y: projected[1],
          lat: pt.lat,
          lng: pt.lng,
          zoneName: pt.label || findNearestBogorZoneName(pt.lat, pt.lng),
          timeLabel: pt.isPreview ? 'Contoh Titik' : `${ctx.shortTime} WIB`,
          isPreview: pt.isPreview,
        };
      })
      .filter((p): p is PlottedPoint => p !== null);
  }, [dataset.insidePoints, projection, showPreview, serviceFilter]);

  // Compute D3 kernel density contours for heat intensity visualization
  const { contourPaths, colorScale } = useMemo(() => {
    if (plottedPoints.length === 0) {
      return {
        contourPaths: [] as Array<{ d: string; value: number; fill: string }>,
        colorScale: d3.scaleSequential(d3.interpolateYlOrRd).domain([0, 1]),
      };
    }

    const density = d3
      .contourDensity<PlottedPoint>()
      .x((d) => d.x)
      .y((d) => d.y)
      .size([SVG_WIDTH, SVG_HEIGHT])
      .bandwidth(30)
      .thresholds(10)(plottedPoints);

    const maxVal = d3.max(density, (d) => d.value) ?? 0.01;
    const scale = d3
      .scaleSequential((t) => d3.interpolateYlOrRd(0.2 + t * 0.78))
      .domain([0, maxVal]);

    const pixelPath = d3.geoPath();
    const cPaths = density.map((contour) => ({
      d: pixelPath(contour as unknown as GeoPermissibleObjects) ?? '',
      value: contour.value,
      fill: scale(contour.value),
    }));

    return { contourPaths: cPaths, colorScale: scale };
  }, [plottedPoints]);

  const selectedPoint = plottedPoints.find((p) => p.id === selectedPointId) ?? null;

  const activeHottestZone = useMemo(() => {
    if (!showPreview) return dataset.hottestZoneName;
    if (plottedPoints.length === 0) return null;
    const counts = new Map<string, number>();
    for (const pt of plottedPoints) {
      const z = findNearestBogorZoneName(pt.lat, pt.lng);
      counts.set(z, (counts.get(z) ?? 0) + 1);
    }
    let best: string | null = null;
    let max = -1;
    for (const [k, v] of counts.entries()) {
      if (v > max) {
        max = v;
        best = k;
      }
    }
    return best;
  }, [showPreview, dataset.hottestZoneName, plottedPoints]);

  return (
    <section
      aria-labelledby="heatmap-heading"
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
            Sebaran koordinat order hari ini di peta wilayah Bogor &amp; Ciomas.
          </p>
        </div>

        {/* Service Filter Segmented Control */}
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

      {/* Summary Metadata Line (Zero-pill discipline) */}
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
          onClick={() => {
            setShowPreview((v) => !v);
            setSelectedPointId(null);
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

      {/* D3 SVG Map Container */}
      <div className="relative mt-3 overflow-hidden rounded-xl bg-slate-100/90 dark:bg-zinc-950">
        <svg
          data-testid="bogor-heatmap-svg"
          viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
          role="img"
          aria-label="Peta heatmap intensitas order wilayah Bogor dan Ciomas"
          className="block h-auto w-full select-none"
        >
          <defs>
            <filter id="heat-blur" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="5" />
            </filter>
            <radialGradient id="point-glow-food" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#EE4D2D" stopOpacity="0.6" />
              <stop offset="100%" stopColor="#EE4D2D" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="point-glow-spx" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#F59E0B" stopOpacity="0.55" />
              <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* 1. Bogor & Ciomas District Polygons */}
          <g aria-label="Wilayah kecamatan Bogor dan Ciomas">
            {zonePaths.map((zone) => (
              <path
                key={zone.id}
                d={zone.d}
                className="fill-white stroke-slate-300/90 transition-colors dark:fill-zinc-900 dark:stroke-zinc-800"
                strokeWidth={1.2}
              />
            ))}
          </g>

          {/* 2. Main Road Corridors */}
          <g aria-label="Koridor jalan utama">
            {corridorPaths.map((corridor) => (
              <path
                key={corridor.id}
                d={corridor.d}
                fill="none"
                className="stroke-slate-300 dark:stroke-zinc-700"
                strokeWidth={2.2}
                strokeLinecap="round"
                strokeDasharray="4 4"
              />
            ))}
          </g>

          {/* 3. D3 Kernel Density Contours */}
          {contourPaths.length > 0 && (
            <g filter="url(#heat-blur)" opacity={0.72} aria-hidden="true">
              {contourPaths.map((c, idx) => (
                <path
                  key={idx}
                  d={c.d}
                  fill={c.fill}
                  fillOpacity={Math.min(0.85, 0.25 + (idx / contourPaths.length) * 0.6)}
                />
              ))}
            </g>
          )}

          {/* 4. Zone Name Labels */}
          <g aria-hidden="true">
            {zoneLabels.map((lbl) => (
              <text
                key={lbl.id}
                x={lbl.x}
                y={lbl.y}
                textAnchor="middle"
                className="fill-slate-400 text-[10px] font-semibold uppercase tracking-wide dark:fill-zinc-600"
              >
                {lbl.name}
              </text>
            ))}
          </g>

          {/* 5. Key Landmarks */}
          <g aria-hidden="true">
            {landmarkCoords.map((lm) => {
              const isLeftLabel = lm.id === 'stasiun' || lm.id === 'gunung-batu';
              return (
                <g key={lm.id} transform={`translate(${lm.x}, ${lm.y})`}>
                  <circle
                    r={2.5}
                    className="fill-slate-500 dark:fill-zinc-400"
                  />
                  <text
                    x={isLeftLabel ? -6 : 5}
                    y={lm.id === 'stasiun' ? -5 : 3}
                    textAnchor={isLeftLabel ? 'end' : 'start'}
                    className="fill-slate-600 text-[9.5px] font-medium dark:fill-zinc-400"
                  >
                    {lm.name}
                  </text>
                </g>
              );
            })}
          </g>

          {/* 6. Individual Order Heat Points */}
          <g data-testid="heatmap-points-layer">
            {plottedPoints.map((pt) => {
              const isSelected = pt.id === selectedPointId;
              return (
                <g
                  key={pt.id}
                  transform={`translate(${pt.x}, ${pt.y})`}
                  onClick={() => setSelectedPointId(isSelected ? null : pt.id)}
                  className="cursor-pointer outline-none focus:outline-none"
                  role="button"
                  tabIndex={0}
                  aria-label={`${pt.service} di ${pt.zoneName} (${pt.timeLabel})`}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedPointId(isSelected ? null : pt.id);
                    }
                  }}
                >
                  <circle
                    r={18}
                    pointerEvents="none"
                    fill={
                      pt.service === 'Food'
                        ? 'url(#point-glow-food)'
                        : 'url(#point-glow-spx)'
                    }
                  />
                  {isSelected && (
                    <circle
                      r={9}
                      fill="none"
                      stroke="#EE4D2D"
                      strokeWidth={1.5}
                      strokeOpacity={0.75}
                      pointerEvents="none"
                    />
                  )}
                  <circle
                    r={isSelected ? 6 : 4.5}
                    fill={pt.service === 'Food' ? '#EE4D2D' : '#0F172A'}
                    stroke="#FFFFFF"
                    strokeWidth={1.6}
                    className={
                      pt.service === 'SPX'
                        ? 'dark:fill-sky-400'
                        : ''
                    }
                  />
                </g>
              );
            })}
          </g>
        </svg>

        {/* Interactive Point Detail Bar */}
        {selectedPoint && (
          <div className="border-t border-slate-200/80 bg-white/95 px-3 py-2 text-xs dark:border-zinc-800 dark:bg-zinc-900/95">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-slate-900 dark:text-zinc-100">
                {selectedPoint.service === 'Food' ? 'ShopeeFood' : 'SPX Instant'} ·{' '}
                {selectedPoint.zoneName}
              </span>
              <span className="font-mono-num text-slate-500 dark:text-zinc-400">
                {selectedPoint.timeLabel}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Empty GPS Notice & Outside Bounds Notice */}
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

      {/* Legend Bar */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 text-[11px] font-medium text-slate-500 dark:border-zinc-800 dark:text-zinc-400">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#EE4D2D]" aria-hidden="true" />
            <span>Food</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-slate-900 dark:bg-sky-400" aria-hidden="true" />
            <span>SPX</span>
          </span>
        </div>

        <div className="flex items-center gap-1.5" aria-label="Skala intensitas panas">
          <span>Sepi</span>
          <div className="flex h-2 w-20 overflow-hidden rounded-full">
            {[0.1, 0.35, 0.6, 0.85, 1].map((t, i) => (
              <span
                key={i}
                className="h-full flex-1"
                style={{
                  backgroundColor: colorScale(
                    (colorScale.domain()[1] || 1) * t
                  ),
                }}
              />
            ))}
          </div>
          <span>Padat</span>
        </div>
      </div>
    </section>
  );
};
