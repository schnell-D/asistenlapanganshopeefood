import React, { useMemo, useState } from 'react';
import * as d3 from 'd3';
import { CalendarRange, Clock, Eye, MapPin } from 'lucide-react';
import { THEME_COLORS } from '../theme/tokens';
import type { OrderLog } from '../types/field';
import {
  createSampleWeeklyOrders,
  summarizeWeeklyHotspots,
} from '../utils/weeklyHotspotSummary';
import { Button } from './ui/Button';
import { Card } from './ui/Card';
import { SectionHeader } from './ui/SectionHeader';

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
    <Card
      as="section"
      aria-labelledby="weekly-hotspot-heading"
      data-testid="weekly-hotspot-summary-card"
      padding="md"
    >
      <SectionHeader
        headingId="weekly-hotspot-heading"
        title="Rangkuman Titik Ramai Seminggu (7 Hari)"
        subtitle="Rekap rentang jam paling ramai (dari jam berapa ke jam berapa) dan lokasi aktif 7 hari terakhir."
        icon={<CalendarRange className="h-5 w-5" />}
        rightSlot={
          <Button
            variant="secondary"
            size="sm"
            data-testid="weekly-hotspot-preview-btn"
            onClick={() => {
              setShowPreview((v) => !v);
              setSelectedHour(null);
            }}
            aria-pressed={showPreview}
            className={showPreview ? 'border-accent/70 text-accent' : ''}
          >
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{showPreview ? 'Tutup Contoh' : 'Pratinjau Contoh'}</span>
          </Button>
        }
      />

      {/* Top 2 Summary KPI Blocks */}
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Card variant="inset" padding="sm">
          <p className="text-xs font-medium text-muted">
            Jam Paling Ramai Seminggu
          </p>
          <p
            data-testid="weekly-peak-hours-range"
            className="font-mono-num mt-1 text-lg font-bold text-accent sm:text-xl"
          >
            {summary.primaryPeakRange}
          </p>
          <p className="mt-0.5 text-xs text-muted">
            {summary.primaryPeakOrders > 0
              ? `${summary.primaryPeakOrders} order di jam puncak`
              : 'Catat order untuk melacak rentang jam ramai mingguan'}
            {summary.secondaryPeakRange ? ` · Jam kedua: ${summary.secondaryPeakRange}` : ''}
          </p>
        </Card>

        <Card variant="inset" padding="sm">
          <p className="text-xs font-medium text-muted">
            Total Aktivitas 7 Hari ({summary.startDateKey.slice(5)} s/d {summary.endDateKey.slice(5)})
          </p>
          <p className="font-mono-num mt-1 text-lg font-bold text-ink sm:text-xl">
            {summary.totalOrdersWeek} Order{' '}
            <span className="text-xs font-semibold text-muted">
              · {summary.activeDaysCount}/7 hari aktif
            </span>
          </p>
          <p className="mt-0.5 text-xs text-muted">
            Food: <strong className="font-mono-num text-ink">{summary.totalFoodWeek}</strong> · SPX:{' '}
            <strong className="font-mono-num text-ink">{summary.totalSpxWeek}</strong>
          </p>
        </Card>
      </div>

      {/* 24-Hour Weekly Activity Bar Chart */}
      <Card variant="inset" padding="sm" className="mt-4">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
            <Clock className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
            <span>Distribusi Jam Order Seminggu (00:00 – 23:00 WIB)</span>
          </span>
          {activeBucket && (
            <span className="font-mono-num font-bold text-accent">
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
                    stroke={tick === 0 ? THEME_COLORS.border : THEME_COLORS.card2}
                  />
                  <text
                    x={-6}
                    y={3.5}
                    textAnchor="end"
                    className="font-mono-num fill-muted text-[9.5px]"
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

              let fillColor: string = THEME_COLORS.card2;
              if (b.totalCount > 0) {
                fillColor = isHigh ? THEME_COLORS.lime : THEME_COLORS.amber;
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
                    fill={fillColor}
                    fillOpacity={isSelected ? 1 : 0.88}
                    stroke={isSelected ? THEME_COLORS.text : 'none'}
                    strokeWidth={isSelected ? 1.5 : 0}
                  />
                  {b.hour % 3 === 0 && (
                    <text
                      x={x + bw / 2}
                      y={INNER_H + 15}
                      textAnchor="middle"
                      className="font-mono-num fill-muted text-[9.5px] font-medium"
                    >
                      {b.shortLabel}
                    </text>
                  )}
                </g>
              );
            })}
          </g>
        </svg>
      </Card>

      {/* Per-Spot Weekly Busy Hours List */}
      <div className="mt-4">
        <h3 className="text-xs font-extrabold uppercase tracking-wider text-muted">
          Titik Ramai &amp; Rentang Jam Aktif (7 Hari Terakhir)
        </h3>

        {summary.topSpots.length === 0 ? (
          <Card variant="inset" padding="md" className="mt-2.5 border-dashed text-center text-xs text-muted">
            Belum ada catatan order minggu ini. Ketuk <strong className="text-ink">+ Food</strong> / <strong className="text-ink">+ SPX</strong> saat narik atau klik <strong className="text-ink">Pratinjau Contoh</strong> untuk melihat contoh rangkuman mingguan.
          </Card>
        ) : (
          <ul
            data-testid="weekly-hotspot-spots-list"
            className="mt-2.5 divide-y divide-line"
          >
            {summary.topSpots.slice(0, 6).map((spot, idx) => (
              <li
                key={spot.spotId}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-1 last:pb-1"
              >
                <div className="flex min-w-0 items-start gap-2.5">
                  <span className="font-mono-num mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-line bg-card2 text-xs font-bold text-ink">
                    {idx + 1}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-ink">
                      {spot.spotName}
                    </p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted">
                      <MapPin className="h-3 w-3 shrink-0 text-muted" aria-hidden="true" />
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

                <div className="shrink-0 text-right">
                  <p className="font-mono-num text-xs font-bold text-accent">
                    Jam {spot.busyRangeLabel}
                  </p>
                  <p className="font-mono-num mt-0.5 text-[11px] text-muted">
                    {spot.totalOrders} order · puncak {spot.peakHourLabel}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
};
