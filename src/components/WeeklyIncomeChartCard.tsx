import React, { useId, useMemo, useState } from 'react';
import * as d3 from 'd3';
import { Eye, TrendingUp } from 'lucide-react';
import type { DailyFinance, DailyFinanceHistoryEntry } from '../types/field';
import { formatRupiah } from '../utils/fieldLogic';
import {
  buildSevenDayIncomeSeries,
  createSampleSevenDayHistory,
  formatShortRupiahAxis,
  type SevenDayPoint,
  type WeeklyChartMetric,
} from '../utils/weeklyTrendLogic';

interface WeeklyIncomeChartCardProps {
  todayDateKey: string;
  currentFinance: DailyFinance;
  historyEntries: DailyFinanceHistoryEntry[];
}

const SVG_WIDTH = 560;
const SVG_HEIGHT = 236;
const MARGIN = { top: 18, right: 14, bottom: 40, left: 60 };
const INNER_WIDTH = SVG_WIDTH - MARGIN.left - MARGIN.right;
const INNER_HEIGHT = SVG_HEIGHT - MARGIN.top - MARGIN.bottom;

export const WeeklyIncomeChartCard: React.FC<WeeklyIncomeChartCardProps> = ({
  todayDateKey,
  currentFinance,
  historyEntries,
}) => {
  const gradientId = useId();
  const [metric, setMetric] = useState<WeeklyChartMetric>('net');
  const [showPreview, setShowPreview] = useState(false);
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(todayDateKey);

  const activeHistory = useMemo(() => {
    if (!showPreview) return historyEntries;
    return createSampleSevenDayHistory(todayDateKey, currentFinance.dailyTarget || 150000);
  }, [showPreview, historyEntries, todayDateKey, currentFinance.dailyTarget]);

  const effectiveTodayFinance = useMemo<DailyFinance>(() => {
    if (!showPreview) return currentFinance;
    if (currentFinance.grossIncome > 0 || currentFinance.fuelCost > 0) {
      return currentFinance;
    }
    // In preview mode when today has no entries yet, show a realistic today value without mutating storage
    return {
      ...currentFinance,
      grossIncome: 185000,
      fuelCost: 22000,
      foodCost: 12000,
      parkingCost: 4000,
    };
  }, [showPreview, currentFinance]);

  const trend = useMemo(
    () =>
      buildSevenDayIncomeSeries({
        todayDateKey,
        currentFinance: effectiveTodayFinance,
        historyEntries: activeHistory,
      }),
    [todayDateKey, effectiveTodayFinance, activeHistory]
  );

  const chartGeometry = useMemo(() => {
    const getVal = (p: SevenDayPoint) => (metric === 'net' ? p.netProfit : p.grossIncome);
    const values = trend.points.map(getVal);
    const targetVal =
      metric === 'net' && currentFinance.dailyTarget > 0 ? currentFinance.dailyTarget : 0;

    const rawMax = Math.max(d3.max(values) ?? 0, targetVal, 50000);
    const rawMin = d3.min(values) ?? 0;

    const yMax = Math.ceil((rawMax * 1.15) / 10000) * 10000;
    const yMin = rawMin < 0 ? Math.floor((rawMin * 1.15) / 10000) * 10000 : 0;

    const xScale = d3
      .scaleBand<string>()
      .domain(trend.points.map((p) => p.dateKey))
      .range([0, INNER_WIDTH])
      .padding(0.36);

    const yScale = d3
      .scaleLinear()
      .domain([yMin, yMax])
      .nice(4)
      .range([INNER_HEIGHT, 0]);

    const yTicks = yScale.ticks(4);
    const zeroY = yScale(0);
    const targetY =
      metric === 'net' &&
      currentFinance.dailyTarget > 0 &&
      currentFinance.dailyTarget <= yScale.domain()[1]
        ? yScale(currentFinance.dailyTarget)
        : null;

    const areaGen = d3
      .area<SevenDayPoint>()
      .x((p) => (xScale(p.dateKey) ?? 0) + xScale.bandwidth() / 2)
      .y0(zeroY)
      .y1((p) => yScale(getVal(p)))
      .curve(d3.curveMonotoneX);

    const lineGen = d3
      .line<SevenDayPoint>()
      .x((p) => (xScale(p.dateKey) ?? 0) + xScale.bandwidth() / 2)
      .y((p) => yScale(getVal(p)))
      .curve(d3.curveMonotoneX);

    const bars = trend.points.map((pt) => {
      const val = getVal(pt);
      const bandX = xScale(pt.dateKey) ?? 0;
      const bandW = xScale.bandwidth();
      const cx = bandX + bandW / 2;
      const cy = yScale(val);
      const barY = val >= 0 ? cy : zeroY;
      const barHeight = Math.max(2, Math.abs(zeroY - cy));

      return {
        point: pt,
        value: val,
        bandX,
        bandW,
        cx,
        cy,
        barY,
        barHeight,
      };
    });

    return {
      yTicks,
      yScale,
      zeroY,
      targetY,
      areaPath: areaGen(trend.points) ?? '',
      linePath: lineGen(trend.points) ?? '',
      bars,
    };
  }, [trend.points, metric, currentFinance.dailyTarget]);

  const selectedPoint =
    trend.points.find((p) => p.dateKey === selectedDateKey) ??
    trend.points[trend.points.length - 1] ??
    null;

  const totalShown7Days =
    metric === 'net' ? trend.totalNet7Days : trend.totalGross7Days;

  const avgShownPerDay =
    trend.daysWithData > 0 ? Math.round(totalShown7Days / trend.daysWithData) : 0;

  return (
    <section
      aria-labelledby="weekly-trend-heading"
      className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-zinc-800 dark:bg-zinc-900 sm:p-5"
    >
      {/* Header & Metric Toggle */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <TrendingUp className="h-5 w-5 text-[#EE4D2D]" aria-hidden="true" />
            <h2
              id="weekly-trend-heading"
              className="text-base font-bold text-slate-900 dark:text-zinc-50"
            >
              Tren Pendapatan 7 Hari Terakhir
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400">
            Pantau konsistensi cuan harian dan pencapaian target selama sepekan.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Pilih metrik grafik mingguan"
            className="inline-flex rounded-xl bg-slate-100 p-1 dark:bg-zinc-800"
          >
            {(
              [
                { id: 'net', label: 'Laba Bersih' },
                { id: 'gross', label: 'Pendapatan Kotor' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setMetric(opt.id)}
                aria-pressed={metric === opt.id}
                className={`min-h-[34px] rounded-lg px-2.5 py-1 text-xs font-semibold transition-all whitespace-nowrap ${
                  metric === opt.id
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-zinc-950 dark:text-zinc-50'
                    : 'text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowPreview((v) => !v)}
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
      </div>

      {/* D3 Responsive Line + Bar Chart */}
      <div className="mt-4 overflow-hidden rounded-xl bg-slate-50/90 p-2 dark:bg-zinc-950/90 sm:p-3">
        <svg
          data-testid="weekly-income-svg"
          viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
          role="img"
          aria-label="Grafik tren pendapatan harian mitra selama 7 hari terakhir"
          className="block h-auto w-full select-none"
        >
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#EE4D2D" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#EE4D2D" stopOpacity="0.02" />
            </linearGradient>
          </defs>

          <g transform={`translate(${MARGIN.left}, ${MARGIN.top})`}>
            {/* Horizontal Gridlines & Y-Axis Ticks */}
            {chartGeometry.yTicks.map((tickVal) => {
              const y = chartGeometry.yScale(tickVal);
              const isZero = tickVal === 0;
              return (
                <g key={tickVal} transform={`translate(0, ${y})`}>
                  <line
                    x1={0}
                    x2={INNER_WIDTH}
                    y1={0}
                    y2={0}
                    strokeWidth={isZero ? 1.2 : 1}
                    strokeDasharray={isZero ? undefined : '3 4'}
                    className={
                      isZero
                        ? 'stroke-slate-300 dark:stroke-zinc-700'
                        : 'stroke-slate-200 dark:stroke-zinc-800'
                    }
                  />
                  <text
                    x={-8}
                    y={3.5}
                    textAnchor="end"
                    className="font-mono-num fill-slate-500 text-[10px] font-medium dark:fill-zinc-400"
                  >
                    {formatShortRupiahAxis(tickVal)}
                  </text>
                </g>
              );
            })}

            {/* Daily Target Reference Line (Net Profit view) */}
            {chartGeometry.targetY !== null && (
              <line
                x1={0}
                x2={INNER_WIDTH}
                y1={chartGeometry.targetY}
                y2={chartGeometry.targetY}
                stroke="#10B981"
                strokeWidth={1.5}
                strokeDasharray="5 4"
                strokeOpacity={0.9}
                pointerEvents="none"
              />
            )}

            {/* D3 Smooth Trend Area */}
            <path
              d={chartGeometry.areaPath}
              fill={`url(#${gradientId})`}
              pointerEvents="none"
            />

            {/* Vertical Bars per Day */}
            {chartGeometry.bars.map(({ point, value, bandX, bandW, barY, barHeight }) => {
              const isSelected = selectedPoint?.dateKey === point.dateKey;
              let barClass = 'fill-slate-300/80 dark:fill-zinc-700/80';
              if (value < 0) {
                barClass = 'fill-red-400/75 dark:fill-red-500/70';
              } else if (point.isToday) {
                barClass = 'fill-[#EE4D2D]/85 dark:fill-[#FF7A59]/85';
              } else if (metric === 'net' && point.metTarget) {
                barClass = 'fill-emerald-500/75 dark:fill-emerald-500/70';
              }

              return (
                <g key={point.dateKey} pointerEvents="none">
                  {isSelected && (
                    <rect
                      x={bandX - 5}
                      y={0}
                      width={bandW + 10}
                      height={INNER_HEIGHT}
                      rx={6}
                      className="fill-slate-200/50 dark:fill-zinc-800/55"
                    />
                  )}
                  <rect
                    x={bandX}
                    y={barY}
                    width={bandW}
                    height={barHeight}
                    rx={5}
                    className={`${barClass} transition-all duration-200`}
                  />
                </g>
              );
            })}

            {/* D3 Smooth Trend Line */}
            <path
              d={chartGeometry.linePath}
              fill="none"
              stroke="#EE4D2D"
              strokeWidth={2.4}
              strokeLinecap="round"
              strokeLinejoin="round"
              pointerEvents="none"
              className="dark:stroke-[#FF7A59]"
            />

            {/* Interactive Day Column Hit Areas, Data Markers & X-Axis Labels */}
            {chartGeometry.bars.map(({ point, value, bandX, bandW, cx, cy }) => {
              const isSelected = selectedPoint?.dateKey === point.dateKey;
              return (
                <g
                  key={point.dateKey}
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelectedDateKey(point.dateKey)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedDateKey(point.dateKey);
                    }
                  }}
                  aria-label={`${point.fullLabel}: ${
                    metric === 'net' ? 'Laba bersih' : 'Pendapatan kotor'
                  } ${formatRupiah(value)}`}
                  className="cursor-pointer outline-none focus:outline-none"
                >
                  {/* Full-height invisible hit target for easy thumb selection */}
                  <rect
                    x={bandX - 4}
                    y={0}
                    width={bandW + 8}
                    height={INNER_HEIGHT + 28}
                    fill="transparent"
                  />

                  {isSelected && (
                    <circle
                      cx={cx}
                      cy={cy}
                      r={8}
                      fill="none"
                      stroke="#EE4D2D"
                      strokeWidth={1.6}
                      strokeOpacity={0.6}
                      pointerEvents="none"
                    />
                  )}

                  <circle
                    cx={cx}
                    cy={cy}
                    r={isSelected ? 4.8 : 3.5}
                    fill={
                      value < 0
                        ? '#EF4444'
                        : point.isToday
                        ? '#EE4D2D'
                        : '#FFFFFF'
                    }
                    stroke={value < 0 ? '#FFFFFF' : '#EE4D2D'}
                    strokeWidth={2}
                    pointerEvents="none"
                  />

                  {/* Day Label */}
                  <text
                    x={cx}
                    y={INNER_HEIGHT + 16}
                    textAnchor="middle"
                    className={`text-[10.5px] font-semibold ${
                      isSelected || point.isToday
                        ? 'fill-[#EE4D2D] dark:fill-[#FF7A59]'
                        : 'fill-slate-600 dark:fill-zinc-300'
                    }`}
                  >
                    {point.shortDay}
                  </text>
                  <text
                    x={cx}
                    y={INNER_HEIGHT + 29}
                    textAnchor="middle"
                    className="font-mono-num fill-slate-400 text-[9px] font-medium dark:fill-zinc-500"
                  >
                    {point.shortDate}
                  </text>
                </g>
              );
            })}
          </g>
        </svg>

        {/* Chart Legend */}
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 px-2 pt-2 text-[11px] font-medium text-slate-500 dark:border-zinc-800 dark:text-zinc-400">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-xs bg-[#EE4D2D]" aria-hidden="true" />
              <span>Hari Ini</span>
            </span>
            {metric === 'net' && (
              <>
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-2.5 w-2.5 rounded-xs bg-emerald-500/80" aria-hidden="true" />
                  <span>Tembus Target</span>
                </span>
                {currentFinance.dailyTarget > 0 && (
                  <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400">
                    <span className="inline-block w-4 border-t-2 border-dashed border-emerald-500" aria-hidden="true" />
                    <span className="font-mono-num">
                      Target {formatShortRupiahAxis(currentFinance.dailyTarget)}
                    </span>
                  </span>
                )}
              </>
            )}
          </div>
          <span>Ketuk hari untuk detail</span>
        </div>

        {/* Interactive Selected Day Breakdown */}
        {selectedPoint && (
          <div
            data-testid="weekly-selected-day-detail"
            className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 px-2 pt-2.5 text-xs dark:border-zinc-800"
          >
            <span className="font-bold text-slate-900 dark:text-zinc-100">
              {selectedPoint.fullLabel}
              {selectedPoint.isToday ? ' (Hari Ini)' : ''}
              {showPreview ? ' · Contoh' : ''}
            </span>
            <div className="font-mono-num flex flex-wrap items-center gap-3 text-slate-600 dark:text-zinc-300">
              <span>
                Kotor: <strong className="text-slate-900 dark:text-zinc-100">{formatRupiah(selectedPoint.grossIncome)}</strong>
              </span>
              {selectedPoint.yesterdayIncentive > 0 && (
                <span>
                  Insentif: <strong className="text-emerald-700 dark:text-emerald-400">+{formatRupiah(selectedPoint.yesterdayIncentive)}</strong>
                </span>
              )}
              <span>
                Keluar: <strong className="text-slate-900 dark:text-zinc-100">{formatRupiah(selectedPoint.totalExpenses)}</strong>
              </span>
              <span>
                Bersih:{' '}
                <strong
                  className={
                    selectedPoint.netProfit < 0
                      ? 'text-red-600 dark:text-red-400'
                      : 'text-[#EE4D2D] dark:text-[#FF7A59]'
                  }
                >
                  {formatRupiah(selectedPoint.netProfit)}
                </strong>
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Empty history hint */}
      {!showPreview && trend.daysWithData === 0 && (
        <p className="mt-3 text-xs text-slate-500 dark:text-zinc-400">
          Isi Pendapatan Kotor &amp; pengeluaran di atas untuk merekam titik hari ini, atau klik{' '}
          <strong className="text-slate-700 dark:text-zinc-200">Pratinjau Contoh</strong> untuk melihat simulasi grafik 7 hari.
        </p>
      )}

      {/* Weekly Summary Metrics */}
      <dl className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <div className="rounded-xl bg-slate-100/80 p-3 dark:bg-zinc-800/60">
          <dt className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
            Total 7 Hari ({metric === 'net' ? 'Bersih' : 'Kotor'})
          </dt>
          <dd
            data-testid="weekly-total-value"
            className="font-mono-num mt-1 text-base font-bold text-slate-900 dark:text-zinc-50"
          >
            {formatRupiah(totalShown7Days)}
          </dd>
        </div>

        <div className="rounded-xl bg-slate-100/80 p-3 dark:bg-zinc-800/60">
          <dt className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
            Rata-rata / Hari Aktif
          </dt>
          <dd className="font-mono-num mt-1 text-base font-bold text-slate-900 dark:text-zinc-50">
            {formatRupiah(avgShownPerDay)}
          </dd>
        </div>

        <div className="rounded-xl bg-slate-100/80 p-3 dark:bg-zinc-800/60">
          <dt className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
            Tembus Target
          </dt>
          <dd className="font-mono-num mt-1 text-base font-bold text-emerald-600 dark:text-emerald-400">
            {trend.daysMetTarget}/7 hari
          </dd>
        </div>

        <div className="rounded-xl bg-slate-100/80 p-3 dark:bg-zinc-800/60">
          <dt className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
            Hari Terbaik
          </dt>
          <dd className="mt-1 truncate text-sm font-bold text-slate-900 dark:text-zinc-50">
            {trend.bestDayLabel ? (
              <span title={`${trend.bestDayLabel} (${formatRupiah(trend.bestDayNet)})`}>
                {trend.bestDayLabel.split(',')[0]} ·{' '}
                <span className="font-mono-num text-[#EE4D2D] dark:text-[#FF7A59]">
                  {formatShortRupiahAxis(trend.bestDayNet)}
                </span>
              </span>
            ) : (
              <span className="text-slate-400 dark:text-zinc-500">Belum ada</span>
            )}
          </dd>
        </div>
      </dl>
    </section>
  );
};
