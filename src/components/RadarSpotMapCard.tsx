import React, { useId, useMemo, useState } from 'react';
import * as d3 from 'd3';
import type { GeoPermissibleObjects } from 'd3';
import {
  Clock,
  Crosshair,
  LocateFixed,
  Navigation,
  Radar,
  RefreshCw,
  ShieldCheck,
  Timer,
} from 'lucide-react';
import {
  BOGOR_CORRIDORS_GEOJSON,
  BOGOR_PARK_GEOJSON,
  BOGOR_RIVER_GEOJSON,
  BOGOR_ZONES_GEOJSON,
} from '../data/bogorGeo';
import type {
  GeoCoords,
  PersonalSpot,
  SpotHotspotStatus,
  TwoHourSlotInfo,
} from '../types/field';
import { buildMapsDirectionsUrl } from '../utils/fieldLogic';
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
  gpsMessage: string | null;
  twoHourSlot: TwoHourSlotInfo;
  selectedSpotId: string | null;
  onSelectSpot: (spotId: string) => void;
  onToggleFollowGps: () => void;
  onRefreshGpsAndHotspots: () => void;
  onUseSpotInTimer: (spotId: string) => void;
}

const SVG_WIDTH = 640;
const SVG_HEIGHT = 380;
const BOGOR_CENTER = { lat: -6.5955, lng: 106.7845 };

function shortSpotLabel(name: string): string {
  const cleaned = name
    .split('&')[0]
    ?.replace(/^(Simpang|Pertigaan|Koridor|Ruko|Kuliner)\s+/i, '')
    .trim();
  const base = cleaned || name;
  if (base.length <= 15) return base;
  return `${base.slice(0, 14).trim()}…`;
}

function getHotspotFill(level: SpotHotspotStatus['hotnessLevel']): string {
  if (level === 'Sangat Ramai') return '#EE4D2D';
  if (level === 'Ramai') return '#F59E0B';
  return '#64748B';
}

interface LabelBox {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

function boxesOverlap(a: LabelBox, b: LabelBox): boolean {
  return !(a.x2 < b.x1 || a.x1 > b.x2 || a.y2 < b.y1 || a.y1 > b.y2);
}

export const RadarSpotMapCard: React.FC<RadarSpotMapCardProps> = ({
  hotspots,
  personalSpots,
  driverCoords,
  isFollowingGps,
  gpsMessage,
  twoHourSlot,
  selectedSpotId,
  onSelectSpot,
  onToggleFollowGps,
  onRefreshGpsAndHotspots,
  onUseSpotInTimer,
}) => {
  const clipId = useId();
  const [zoomMode, setZoomMode] = useState<'focus' | 'full'>('focus');

  const gpsQuality = useMemo(() => getGpsSignalQuality(driverCoords), [driverCoords]);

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

  const selectedHotspot =
    hotspots.find((h) => h.spot.id === selectedSpotId) ?? hotspots[0] ?? null;

  const avgTopAccuracy = useMemo(() => {
    const top = hotspots.slice(0, 3);
    if (top.length === 0) return 0;
    const sum = top.reduce((acc, item) => acc + item.accuracyPercent, 0);
    return Math.round(sum / top.length);
  }, [hotspots]);

  const focusCenter = useMemo(() => {
    if (isFollowingGps && driverCoords && isDriverNearBogor) {
      return { lat: driverCoords.lat, lng: driverCoords.lng, fromGps: true };
    }
    if (selectedHotspot) {
      return {
        lat: selectedHotspot.spot.lat,
        lng: selectedHotspot.spot.lng,
        fromGps: false,
      };
    }
    return { ...BOGOR_CENTER, fromGps: false };
  }, [driverCoords, isDriverNearBogor, isFollowingGps, selectedHotspot]);

  // Dynamic D3 GeoMercator projection supporting Focus (~2.3x GPS zoom) and Full Bogor-Ciomas view
  const {
    zonePaths,
    parkPaths,
    riverPaths,
    corridorPaths,
    zoneLabels,
    radarRings,
    driverPixel,
    hotspotMarkers,
    personalMarkers,
    labelPlacements,
  } = useMemo(() => {
    const fullProj = d3
      .geoMercator()
      .fitExtent(
        [
          [20, 20],
          [SVG_WIDTH - 20, SVG_HEIGHT - 20],
        ],
        BOGOR_ZONES_GEOJSON as unknown as GeoPermissibleObjects
      );

    const proj =
      zoomMode === 'focus'
        ? d3
            .geoMercator()
            .center([focusCenter.lng, focusCenter.lat])
            .scale(fullProj.scale() * 2.25)
            .translate([SVG_WIDTH / 2, SVG_HEIGHT / 2])
        : fullProj;

    const gen = d3.geoPath(proj);

    const smoothLine = d3
      .line<[number, number]>()
      .x((c) => (proj(c) ?? [0, 0])[0])
      .y((c) => (proj(c) ?? [0, 0])[1])
      .curve(d3.curveCatmullRom.alpha(0.5));

    const zPaths = BOGOR_ZONES_GEOJSON.features.map((f) => ({
      id: f.properties.id,
      name: f.properties.name,
      d: gen(f as unknown as GeoPermissibleObjects) ?? '',
    }));

    const pPaths = BOGOR_PARK_GEOJSON.features.map((f) => ({
      id: f.properties.id,
      d: gen(f as unknown as GeoPermissibleObjects) ?? '',
    }));

    const rPaths = BOGOR_RIVER_GEOJSON.features.map((f) => ({
      id: f.properties.id,
      d: smoothLine(f.geometry.coordinates as [number, number][]) ?? '',
    }));

    const cPaths = BOGOR_CORRIDORS_GEOJSON.features.map((f) => ({
      id: f.properties.id,
      d: smoothLine(f.geometry.coordinates as [number, number][]) ?? '',
    }));

    // Radar rings (1 km & 2 km) centered on live driver GPS when inside Bogor
    const ringAnchor =
      driverCoords && isDriverNearBogor
        ? { lat: driverCoords.lat, lng: driverCoords.lng }
        : { lat: focusCenter.lat, lng: focusCenter.lng };
    const ringOriginPx = proj([ringAnchor.lng, ringAnchor.lat]) ?? [
      SVG_WIDTH / 2,
      SVG_HEIGHT / 2,
    ];
    // 1 km east at ~-6.6° latitude ≈ 0.00904 deg
    const oneKmPxEdge = proj([ringAnchor.lng + 0.00904, ringAnchor.lat]) ?? [
      ringOriginPx[0] + 80,
      ringOriginPx[1],
    ];
    const pxPerKm = Math.max(28, Math.abs(oneKmPxEdge[0] - ringOriginPx[0]));

    const rings = [
      { km: 1, cx: ringOriginPx[0], cy: ringOriginPx[1], r: pxPerKm },
      { km: 2, cx: ringOriginPx[0], cy: ringOriginPx[1], r: pxPerKm * 2 },
    ];

    const drvPx =
      driverCoords && isDriverNearBogor ? proj([driverCoords.lng, driverCoords.lat]) : null;
    const drvAccuracyR =
      driverCoords?.accuracy && drvPx
        ? Math.max(12, Math.min(44, (driverCoords.accuracy / 1000) * pxPerKm))
        : 18;

    // Order markers so rank #1 draws last (on top)
    const markers = [...hotspots]
      .reverse()
      .map((item) => {
        const pt = proj([item.spot.lng, item.spot.lat]);
        if (!pt) return null;
        return {
          ...item,
          x: pt[0],
          y: pt[1],
        };
      })
      .filter((m): m is SpotHotspotStatus & { x: number; y: number } => m !== null);

    // Collision-free label placement for Top 3 + selected spot
    const placedBoxes: LabelBox[] = [];
    if (drvPx) {
      placedBoxes.push({
        x1: drvPx[0] - 24,
        y1: drvPx[1] - 12,
        x2: drvPx[0] + 24,
        y2: drvPx[1] + 24,
      });
    }
    // Keep all visible marker circles protected from label overlap
    for (const m of markers) {
      if (m.rank <= 5 || m.spot.id === selectedHotspot?.spot.id) {
        const mr = m.spot.id === selectedHotspot?.spot.id ? 15 : 13;
        placedBoxes.push({
          x1: m.x - mr,
          y1: m.y - mr,
          x2: m.x + mr,
          y2: m.y + mr,
        });
      }
    }

    const placements = new Map<
      string,
      { dx: number; dy: number; anchor: 'middle' | 'start' | 'end' }
    >();

    const priorityForLabels = hotspots.filter(
      (h, idx) => idx < 3 || h.spot.id === selectedHotspot?.spot.id
    );

    for (const item of priorityForLabels) {
      const m = markers.find((mk) => mk.spot.id === item.spot.id);
      if (!m) continue;
      if (m.x < 10 || m.x > SVG_WIDTH - 10 || m.y < 10 || m.y > SVG_HEIGHT - 10) continue;

      const labelText = `#${item.rank} ${shortSpotLabel(item.spot.name)} · ${item.accuracyPercent}%`;
      const estW = Math.max(108, labelText.length * 6.8);
      const r = item.spot.id === selectedHotspot?.spot.id ? 13 : 11;

      const candidates: Array<{
        dx: number;
        dy: number;
        anchor: 'middle' | 'start' | 'end';
        box: LabelBox;
      }> = [
        {
          dx: 0,
          dy: -(r + 8),
          anchor: 'middle',
          box: { x1: m.x - estW / 2, y1: m.y - r - 21, x2: m.x + estW / 2, y2: m.y - r - 5 },
        },
        {
          dx: 0,
          dy: r + 15,
          anchor: 'middle',
          box: { x1: m.x - estW / 2, y1: m.y + r + 3, x2: m.x + estW / 2, y2: m.y + r + 19 },
        },
        {
          dx: r + 8,
          dy: 4,
          anchor: 'start',
          box: { x1: m.x + r + 6, y1: m.y - 8, x2: m.x + r + 8 + estW, y2: m.y + 8 },
        },
        {
          dx: -(r + 8),
          dy: 4,
          anchor: 'end',
          box: { x1: m.x - r - 8 - estW, y1: m.y - 8, x2: m.x - r - 6, y2: m.y + 8 },
        },
      ];

      let chosen = candidates[0];
      for (const cand of candidates) {
        const inBounds =
          cand.box.x1 >= 6 &&
          cand.box.x2 <= SVG_WIDTH - 6 &&
          cand.box.y1 >= 8 &&
          cand.box.y2 <= SVG_HEIGHT - 6;
        const collides = placedBoxes.some((b) => boxesOverlap(cand.box, b));
        if (inBounds && !collides) {
          chosen = cand;
          break;
        }
      }

      placedBoxes.push(chosen.box);
      placements.set(item.spot.id, {
        dx: chosen.dx,
        dy: chosen.dy,
        anchor: chosen.anchor,
      });
    }

    const pMarkers = personalSpots
      .filter((ps) => ps.lat !== null && ps.lng !== null)
      .map((ps) => {
        const pt = proj([ps.lng as number, ps.lat as number]);
        if (!pt) return null;
        return { spot: ps, x: pt[0], y: pt[1] };
      })
      .filter((m): m is { spot: PersonalSpot; x: number; y: number } => m !== null);

    const zLabels = BOGOR_ZONES_GEOJSON.features
      .map((f) => {
        const pt = proj([f.properties.labelLng, f.properties.labelLat]) ?? [-100, -100];
        const w = f.properties.name.length * 6.2;
        const box: LabelBox = { x1: pt[0] - w / 2, y1: pt[1] - 9, x2: pt[0] + w / 2, y2: pt[1] + 5 };
        const collidesWithHotspotLabel = placedBoxes.some((b) => boxesOverlap(box, b));
        return {
          id: f.properties.id,
          name: f.properties.name,
          x: pt[0],
          y: pt[1],
          hidden: collidesWithHotspotLabel,
        };
      })
      .filter((lbl) => !lbl.hidden);

    return {
      zonePaths: zPaths,
      parkPaths: pPaths,
      riverPaths: rPaths,
      corridorPaths: cPaths,
      zoneLabels: zLabels,
      radarRings: rings,
      driverPixel: drvPx ? { x: drvPx[0], y: drvPx[1], accR: drvAccuracyR } : null,
      hotspotMarkers: markers,
      personalMarkers: pMarkers,
      labelPlacements: placements,
    };
  }, [
    driverCoords,
    focusCenter.lat,
    focusCenter.lng,
    hotspots,
    isDriverNearBogor,
    personalSpots,
    selectedHotspot?.spot.id,
    zoomMode,
  ]);

  return (
    <section
      aria-labelledby="radar-map-heading"
      className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition-colors dark:border-zinc-800 dark:bg-zinc-900 sm:p-5"
    >
      {/* 1. Header + 2-Hour Auto Update Status */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Radar className="h-5 w-5 text-[#EE4D2D]" aria-hidden="true" />
            <h2
              id="radar-map-heading"
              className="text-base font-bold text-slate-900 dark:text-zinc-50 sm:text-lg"
            >
              Radar Spot Map (Live)
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-zinc-400">
            Titik ramai mengikuti GPS secara pasif · pembaruan akurasi otomatis tiap 2 jam.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            data-testid="two-hour-slot-badge"
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200"
          >
            <Clock className="h-3.5 w-3.5 shrink-0 text-[#EE4D2D]" aria-hidden="true" />
            <span>Slot {twoHourSlot.slotLabel}</span>
            <span className="text-amber-500 dark:text-amber-600" aria-hidden="true">
              ·
            </span>
            <span className="font-mono-num" title="Hitung mundur update 2 jam berikutnya">
              Update {twoHourSlot.countdownLabel}
            </span>
          </div>

          <button
            type="button"
            data-testid="refresh-radar-btn"
            onClick={onRefreshGpsAndHotspots}
            aria-label="Perbarui GPS dan hitung ulang keakuratan titik ramai"
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 active:scale-[0.97] dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Perbarui</span>
          </button>
        </div>
      </div>

      {/* 2. GPS Follow Toggle & View Zoom Controls */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 dark:bg-zinc-950/70">
        <div className="flex min-w-0 items-center gap-2">
          <span
            aria-hidden="true"
            className={`h-2.5 w-2.5 shrink-0 rounded-full ${
              driverCoords ? 'bg-sky-500 animate-pulse' : 'bg-slate-400'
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
                ? 'border-sky-600 bg-sky-600 text-white dark:border-sky-500 dark:bg-sky-500 dark:text-slate-950'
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
              onClick={() => setZoomMode('focus')}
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
              onClick={() => setZoomMode('full')}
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

      {/* 3. High-Readability Interactive D3 Radar Spot Map */}
      <div className="relative mt-3 overflow-hidden rounded-xl border border-slate-200 bg-slate-100 dark:border-zinc-800 dark:bg-zinc-950">
        <svg
          data-testid="radar-spot-map-svg"
          viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
          role="img"
          aria-label="Peta radar spot ramai Bogor dan Ciomas realtime mengikuti GPS"
          className="block h-auto w-full select-none"
        >
          <defs>
            <clipPath id={clipId}>
              <rect x={0} y={0} width={SVG_WIDTH} height={SVG_HEIGHT} rx={8} />
            </clipPath>
            <radialGradient id="radar-sweep-glow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#0284C7" stopOpacity="0.16" />
              <stop offset="70%" stopColor="#0284C7" stopOpacity="0.05" />
              <stop offset="100%" stopColor="#0284C7" stopOpacity="0" />
            </radialGradient>
          </defs>

          <g clipPath={`url(#${clipId})`}>
            {/* Map Background */}
            <rect
              x={0}
              y={0}
              width={SVG_WIDTH}
              height={SVG_HEIGHT}
              className="fill-slate-100/80 dark:fill-zinc-950"
            />

            {/* District Polygons */}
            <g aria-label="Wilayah kecamatan">
              {zonePaths.map((z) => (
                <path
                  key={z.id}
                  d={z.d}
                  strokeWidth={1.2}
                  strokeLinejoin="round"
                  className={
                    z.id === 'bogor-tengah' || z.id === 'ciomas'
                      ? 'fill-white stroke-slate-300/90 dark:fill-zinc-900 dark:stroke-zinc-800'
                      : 'fill-slate-50 stroke-slate-300/85 dark:fill-zinc-900/75 dark:stroke-zinc-800'
                  }
                />
              ))}
            </g>

            {/* Kebun Raya Park */}
            <g aria-hidden="true">
              {parkPaths.map((p) => (
                <path
                  key={p.id}
                  d={p.d}
                  strokeWidth={1}
                  className="fill-emerald-100/85 stroke-emerald-300/80 dark:fill-emerald-950/55 dark:stroke-emerald-800/60"
                />
              ))}
            </g>

            {/* Sungai Cisadane */}
            <g aria-hidden="true">
              {riverPaths.map((r) => (
                <path
                  key={r.id}
                  d={r.d}
                  fill="none"
                  strokeWidth={3.5}
                  strokeLinecap="round"
                  className="stroke-sky-200/90 dark:stroke-sky-900/65"
                />
              ))}
            </g>

            {/* Primary Courier Roads with clean white casing */}
            <g aria-hidden="true">
              {corridorPaths.map((c) => (
                <g key={c.id}>
                  <path
                    d={c.d}
                    fill="none"
                    strokeWidth={4.6}
                    strokeLinecap="round"
                    className="stroke-white/95 dark:stroke-zinc-950/90"
                  />
                  <path
                    d={c.d}
                    fill="none"
                    strokeWidth={2.4}
                    strokeLinecap="round"
                    className="stroke-slate-300 dark:stroke-zinc-700"
                  />
                </g>
              ))}
            </g>

            {/* Subtle District Watermark Labels (Only in Full View to keep Focus 3km ultra clean) */}
            {zoomMode === 'full' && (
              <g aria-hidden="true">
                {zoneLabels.map((lbl) => (
                  <text
                    key={lbl.id}
                    x={lbl.x}
                    y={lbl.y}
                    textAnchor="middle"
                    style={{ paintOrder: 'stroke' }}
                    strokeWidth={3}
                    strokeLinejoin="round"
                    className="fill-slate-400/70 stroke-white/85 text-[9.5px] font-bold uppercase tracking-wider dark:fill-zinc-600 dark:stroke-zinc-900/85"
                  >
                    {lbl.name}
                  </text>
                ))}
              </g>
            )}

            {/* Concentric Radar Distance Rings (1km & 2km) */}
            <g aria-hidden="true">
              {radarRings.map((ring) => (
                <g key={ring.km}>
                  {ring.km === 1 && (
                    <circle
                      cx={ring.cx}
                      cy={ring.cy}
                      r={ring.r}
                      fill="url(#radar-sweep-glow)"
                    />
                  )}
                  <circle
                    cx={ring.cx}
                    cy={ring.cy}
                    r={ring.r}
                    fill="none"
                    strokeWidth={1.1}
                    strokeDasharray="5 4"
                    className="stroke-sky-500/45 dark:stroke-sky-400/35"
                  />
                  <text
                    x={ring.cx}
                    y={ring.cy - ring.r + 12}
                    textAnchor="middle"
                    style={{ paintOrder: 'stroke' }}
                    strokeWidth={2.5}
                    className="font-mono-num fill-sky-700/85 stroke-white/90 text-[9.5px] font-bold dark:fill-sky-300/85 dark:stroke-zinc-900/90"
                  >
                    {ring.km} km
                  </text>
                </g>
              ))}
            </g>

            {/* Saved Personal Spots (Violet Diamonds) */}
            <g aria-label="Spot gacor pribadi tersimpan">
              {personalMarkers.map(({ spot, x, y }) => (
                <g key={spot.id} transform={`translate(${x}, ${y})`}>
                  <polygon
                    points="0,-6.5 6.5,0 0,6.5 -6.5,0"
                    fill="#7C3AED"
                    stroke="#FFFFFF"
                    strokeWidth={1.6}
                  />
                </g>
              ))}
            </g>

            {/* Ranked Hotspot Markers */}
            <g data-testid="radar-hotspots-layer">
              {hotspotMarkers.map((item) => {
                const isSelected = selectedHotspot?.spot.id === item.spot.id;
                const isTop3 = item.rank <= 3;
                const fill = getHotspotFill(item.hotnessLevel);
                const radius = isSelected ? 13 : isTop3 ? 11 : 8.5;
                const placement = labelPlacements.get(item.spot.id);

                return (
                  <g
                    key={item.spot.id}
                    transform={`translate(${item.x}, ${item.y})`}
                    onClick={() => onSelectSpot(item.spot.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectSpot(item.spot.id);
                      }
                    }}
                    role="button"
                    tabIndex={0}
                    aria-label={`#${item.rank} ${item.spot.name}, ${item.hotnessLevel}, keakuratan ${item.accuracyPercent}%`}
                    className="cursor-pointer outline-none focus:outline-none"
                  >
                    {/* Generous invisible thumb tap area */}
                    <circle r={20} fill="transparent" />

                    {(isTop3 || isSelected) && (
                      <circle
                        r={radius + 6}
                        fill={fill}
                        fillOpacity={isSelected ? 0.24 : 0.14}
                      />
                    )}

                    {isSelected && (
                      <circle
                        r={radius + 3.5}
                        fill="none"
                        stroke={fill}
                        strokeWidth={2}
                      />
                    )}

                    <circle
                      r={radius}
                      fill={fill}
                      stroke="#FFFFFF"
                      strokeWidth={2}
                    />

                    <text
                      y={3.5}
                      textAnchor="middle"
                      className="font-mono-num fill-white text-[10px] font-bold pointer-events-none"
                    >
                      {item.rank}
                    </text>

                    {placement && (
                      <text
                        x={placement.dx}
                        y={placement.dy}
                        textAnchor={placement.anchor}
                        style={{ paintOrder: 'stroke' }}
                        strokeWidth={3.6}
                        strokeLinejoin="round"
                        className="fill-slate-900 stroke-white/95 text-[10.5px] font-bold pointer-events-none dark:fill-zinc-50 dark:stroke-zinc-950/95"
                      >
                        #{item.rank} {shortSpotLabel(item.spot.name)} · {item.accuracyPercent}%
                      </text>
                    )}
                  </g>
                );
              })}
            </g>

            {/* Live Driver GPS Position Dot */}
            {driverPixel && (
              <g
                data-testid="radar-driver-gps-dot"
                transform={`translate(${driverPixel.x}, ${driverPixel.y})`}
                aria-label="Posisi GPS Anda saat ini"
              >
                <circle
                  r={driverPixel.accR}
                  fill="#0284C7"
                  fillOpacity={0.18}
                  stroke="#0284C7"
                  strokeOpacity={0.45}
                  strokeWidth={1}
                />
                <circle
                  r={7}
                  fill="#0284C7"
                  stroke="#FFFFFF"
                  strokeWidth={2.5}
                />
                <text
                  y={19}
                  textAnchor="middle"
                  style={{ paintOrder: 'stroke' }}
                  strokeWidth={3.5}
                  strokeLinejoin="round"
                  className="fill-sky-700 stroke-white text-[10.5px] font-extrabold dark:fill-sky-300 dark:stroke-zinc-950"
                >
                  Anda
                </text>
              </g>
            )}

            {/* North Indicator (Top-Right) */}
            <g transform={`translate(${SVG_WIDTH - 28}, 26)`} aria-hidden="true">
              <circle
                r={13}
                strokeWidth={1}
                className="fill-white/90 stroke-slate-300 dark:fill-zinc-900/90 dark:stroke-zinc-700"
              />
              <polygon points="0,-8 -3,1 0,-1 3,1" className="fill-[#EE4D2D]" />
              <text
                y={8}
                textAnchor="middle"
                className="fill-slate-700 text-[7.5px] font-bold dark:fill-zinc-300"
              >
                U
              </text>
            </g>
          </g>
        </svg>
      </div>

      {/* 4. Quick-Select Top 3 Hotspots Strip */}
      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
        {hotspots.slice(0, 3).map((item) => {
          const isSelected = selectedHotspot?.spot.id === item.spot.id;
          return (
            <button
              key={item.spot.id}
              type="button"
              onClick={() => onSelectSpot(item.spot.id)}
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
                    : item.spot.area}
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

          {/* Slim Visual Accuracy Meter */}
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

      {/* 6. Simple Scannable Map Legend & Overall 2-Hour Accuracy */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-[11px] font-medium text-slate-500 dark:border-zinc-800 dark:text-zinc-400">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <Crosshair className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" aria-hidden="true" />
            <span>Posisi GPS</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#EE4D2D]" aria-hidden="true" />
            <span>Sangat Ramai</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-amber-500" aria-hidden="true" />
            <span>Ramai</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rotate-45 bg-violet-600" aria-hidden="true" />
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
