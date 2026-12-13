import React, { useMemo, useState } from 'react';
import * as d3 from 'd3';
import { CalendarRange, Clock, Eye, MapPin } from 'lucide-react';
import type { OrderLog } from '../types/field';
import {
  createSampleWeeklyOrders,
  summarizeWeeklyHotspots,
} from '../utils/weeklyHotspotSummary';

interface WeeklyHotspotSummaryCardProps {
  orders: OrderLog[];
  todayDateKey: string;
}

const SVG_WIDTH = 620;
const SVG_HEIGHT = 156;
const MARGIN = { top: 14, right: 10, bottom: 26, left: 28 };
const INNER_W = SVG_WIDTH - MARGIN.left - MARGIN.right;
const INNER_H = SVG_HEIGHT - MARGIN.top - MARGIN.bottom;

export const WeeklyHotspotSummaryCard: React.FC<WeeklyHotspotSummaryCardProps> = ({
  orders,
  todayDateKey,
}) => {
  const [showPreview, setShowPreview] = useState(false);
  const [selectedHour, setSelectedHour] = useState<number | null>(null);

  const activeOrders = useMemo(() => {
    if (!showPreview) return orders;
    return createSampleWeeklyOrders(todayDateKey);
  }, [showPreview, orders, todayDateKey]);

  const summary = useMemo(
    () =>
      summarizeWeeklyHotspots({
        orders: activeOrders,
        todayDateKey,
      }),
    [activeOrders, todayDateKey]
  );

  const chart = useMemo(() => {
    const maxVal = Math.max(2, d3.max(summary.hourlyBuckets, (b) => b.totalCount) ?? 2);
    const xScale = d3
      .scaleBand<number>()
      .domain(summary.hourlyBuckets.map((b) => b.hour))
      .range([0, INNER_W])
      .padding(0.24);

    const yScale = d3
      .scaleLinear()
      .domain([0, maxVal])
      .nice(3)
      .range([INNER_H, 0]);

    const yTicks = yScale.ticks(3).filter((t) => Number.isInteger(t));

    return {
      xScale,
      yScale,
      yTicks,
      maxVal,
    };
  }, [summary.hourlyBuckets]);

  const activeBucket =
    selectedHour !== null
      ? summary.hourlyBuckets.find((b) => b.hour === selectedHour) ?? null
      : null;

  return (
    <section
      aria-labelledby="weekly-hotspot-heading"
      data-testid="weekly-hotspot-summary-card"
      className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-zinc-800 dark:bg-zinc-900 sm:p-5"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <CalendarRange className="h-5 w-5 text-[#EE4D2D]" aria-hidden="true" />
            <h2
              id="weekly-hotspot-heading"
              className="text-base font-bold text-slate-900 dark:text-zinc-50"
            >
              Rangkuman Titik Ramai Seminggu (7 Hari)
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400">
            Rekap rentang jam paling ramai (dari jam berapa ke jam berapa) dan lokasi aktif 7 hari terakhir.
          </p>
        </div>

        <button
          type="button"
          data-testid="weekly-hotspot-preview-btn"
          onClick={() => {
            setShowPreview((v) => !v);
            setSelectedHour(null);
          }}
          aria-pressed={showPreview}
          className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
            showPreview
              ? 'border-[#EE4D2D]/50 bg-[#EE4D2D]/10 text-[#EE4D2D] dark:border-[#FF7A59]/50 dark:text-[#FF7A59]'
              : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
          }`}
        >
          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{showPreview ? 'Tutup Contoh' : 'Pratinjau Contoh'}</span>
        </button>
      </div>

      {/* Top 2 Summary KPI Blocks */}
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-xl bg-slate-100/80 p-3.5 dark:bg-zinc-800/60">
          <p className="text-xs font-medium text-slate-500 dark:text-zinc-400">
            Jam Paling Ramai Seminggu
          </p>
          <p
            data-testid="weekly-peak-hours-range"
            className="font-mono-num mt-1 text-lg font-bold text-[#EE4D2D] dark:text-[#FF7A59] sm:text-xl"
          >
            {summary.primaryPeakRange}
          </p>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-zinc-400">
            {summary.primaryPeakOrders > 0
              ? `${summary.primaryPeakOrders} order di jam puncak`
              : 'Catat order untuk melacak rentang jam ramai mingguan'}
            {summary.secondaryPeakRange ? ` · Jam kedua: ${summary.secondaryPeakRange}` : ''}
          </p>
        </div>

        <div className="rounded-xl bg-slate-100/80 p-3.5 dark:bg-zinc-800/60">
          <p className="text-xs font-medium text-slate-500 dark:text-zinc-400">
            Total Aktivitas 7 Hari ({summary.startDateKey.slice(5)} s/d {summary.endDateKey.slice(5)})
          </p>
          <p className="font-mono-num mt-1 text-lg font-bold text-slate-900 dark:text-zinc-50 sm:text-xl">
            {summary.totalOrdersWeek} Order{' '}
            <span className="text-xs font-semibold text-slate-500 dark:text-zinc-400">
              · {summary.activeDaysCount}/7 hari aktif
            </span>
          </p>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-zinc-400">
            Food: <strong className="font-mono-num">{summary.totalFoodWeek}</strong> · SPX:{' '}
            <strong className="font-mono-num">{summary.totalSpxWeek}</strong>
          </p>
        </div>
      </div>

      {/* 24-Hour Weekly Activity Bar Chart */}
      <div className="mt-4 rounded-xl bg-slate-50/90 p-3 dark:bg-zinc-950/80">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700 dark:text-zinc-200">
            <Clock className="h-3.5 w-3.5 text-[#EE4D2D]" aria-hidden="true" />
            <span>Distribusi Jam Order Seminggu (00:00 – 23:00 WIB)</span>
          </span>
          {activeBucket && (
            <span className="font-mono-num font-bold text-[#EE4D2D] dark:text-[#FF7A59]">
              {activeBucket.hourLabel}: {activeBucket.totalCount} order ({activeBucket.foodCount} Food · {activeBucket.spxCount} SPX)
            </span>
          )}
        </div>

        <svg
          data-testid="weekly-hotspot-hours-svg"
          viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
          role="img"
          aria-label="Grafik jam ramai selama 7 hari terakhir"
          className="block h-auto w-full select-none"
        >
          <g transform={`translate(${MARGIN.left}, ${MARGIN.top})`}>
            {chart.yTicks.map((tick) => {
              const y = chart.yScale(tick);
              return (
                <g key={tick} transform={`translate(0, ${y})`}>
                  <line
                    x1={0}
                    x2={INNER_W}
                    y1={0}
                    y2={0}
                    strokeWidth={1}
                    strokeDasharray={tick === 0 ? undefined : '3 4'}
                    className={
                      tick === 0
                        ? 'stroke-slate-300 dark:stroke-zinc-700'
                        : 'stroke-slate-200 dark:stroke-zinc-800'
                    }
                  />
                  <text
                    x={-6}
                    y={3.5}
                    textAnchor="end"
                    className="font-mono-num fill-slate-400 text-[9.5px] dark:fill-zinc-500"
                  >
                    {tick}
                  </text>
                </g>
              );
            })}

            {summary.hourlyBuckets.map((b) => {
              const x = chart.xScale(b.hour) ?? 0;
              const bw = chart.xScale.bandwidth();
              const y = chart.yScale(b.totalCount);
              const h = Math.max(b.totalCount > 0 ? 4 : 2, INNER_H - y);
              const isSelected = selectedHour === b.hour;
              const isHigh = b.totalCount > 0 && b.totalCount >= Math.ceil(chart.maxVal * 0.65);

              let fillClass = 'fill-slate-200 dark:fill-zinc-800';
              if (b.totalCount > 0) {
                fillClass = isHigh
                  ? 'fill-[#EE4D2D] dark:fill-[#FF7A59]'
                  : 'fill-amber-400 dark:fill-amber-500/85';
              }

              return (
                <g
                  key={b.hour}
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelectedHour(isSelected ? null : b.hour)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedHour(isSelected ? null : b.hour);
                    }
                  }}
                  aria-label={`${b.hourLabel}: ${b.totalCount} order`}
                  className="cursor-pointer outline-none focus:outline-none"
                >
                  <rect x={x - 2} y={0} width={bw + 4} height={INNER_H + 20} fill="transparent" />
                  <rect
                    x={x}
                    y={y}
                    width={bw}
                    height={h}
                    rx={3}
                    className={`${fillClass} transition-opacity ${
                      isSelected ? 'opacity-100 stroke-slate-900 dark:stroke-white' : 'opacity-90 hover:opacity-100'
                    }`}
                    strokeWidth={isSelected ? 1.5 : 0}
                  />
                  {b.hour % 3 === 0 && (
                    <text
                      x={x + bw / 2}
                      y={INNER_H + 15}
                      textAnchor="middle"
                      className="font-mono-num fill-slate-500 text-[9.5px] font-medium dark:fill-zinc-400"
                    >
                      {b.shortLabel}
                    </text>
                  )}
                </g>
              );
            })}
          </g>
        </svg>
      </div>

      {/* Per-Spot Weekly Busy Hours List */}
      <div className="mt-4">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
          Titik Ramai &amp; Rentang Jam Aktif (7 Hari Terakhir)
        </h3>

        {summary.topSpots.length === 0 ? (
          <div className="mt-2.5 rounded-xl border border-dashed border-slate-300 p-4 text-center text-xs text-slate-500 dark:border-zinc-700 dark:text-zinc-400">
            Belum ada catatan order minggu ini. Ketuk <strong>+ Food</strong> / <strong>+ SPX</strong> saat narik atau klik <strong>Pratinjau Contoh</strong> untuk melihat contoh rangkuman mingguan.
          </div>
        ) : (
          <ul
            data-testid="weekly-hotspot-spots-list"
            className="mt-2.5 divide-y divide-slate-100 dark:divide-zinc-800"
          >
            {summary.topSpots.slice(0, 6).map((spot, idx) => (
              <li
                key={spot.spotId}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-1 last:pb-1"
              >
                <div className="flex min-w-0 items-start gap-2.5">
                  <span className="font-mono-num mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#EE4D2D]/10 text-xs font-bold text-[#EE4D2D] dark:bg-[#EE4D2D]/20 dark:text-[#FF7A59]">
                    {idx + 1}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-slate-900 dark:text-zinc-100">
                      {spot.spotName}
                    </p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-zinc-400">
                      <MapPin className="h-3 w-3 shrink-0 text-slate-400" aria-hidden="true" />
                      <span>{spot.area}</span>
                      <span aria-hidden="true">·</span>
                      <span>{spot.activeDaysCount} hari aktif</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-num">
                        {spot.foodCount} Food / {spot.spxCount} SPX
                      </span>
                    </p>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <p className="font-mono-num text-xs font-bold text-[#EE4D2D] dark:text-[#FF7A59]">
                    Jam {spot.busyRangeLabel}
                  </p>
                  <p className="font-mono-num mt-0.5 text-[11px] text-slate-500 dark:text-zinc-400">
                    {spot.totalOrders} order · puncak {spot.peakHourLabel}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
};
