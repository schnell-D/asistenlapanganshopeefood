import React, { useId, useMemo, useState } from 'react';
import * as d3 from 'd3';
import { Eye, TrendingUp } from 'lucide-react';
import { THEME_COLORS } from '../theme/tokens';
import type { DailyFinance, DailyFinanceHistoryEntry } from '../types/field';
import { formatRupiah } from '../utils/fieldLogic';
import {
  buildSevenDayIncomeSeries,
  createSampleSevenDayHistory,
  formatShortRupiahAxis,
  type SevenDayPoint,
  type WeeklyChartMetric,
} from '../utils/weeklyTrendLogic';
import { Button } from './ui/Button';
import { Card } from './ui/Card';
import { Chip } from './ui/Chip';
import { SectionHeader } from './ui/SectionHeader';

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
    <Card
      as="section"
      aria-labelledby="weekly-trend-heading"
      padding="md"
    >
      {/* Header & Metric Toggle */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <SectionHeader
          headingId="weekly-trend-heading"
          title="Tren Pendapatan 7 Hari Terakhir"
          subtitle="Pantau konsistensi cuan harian dan pencapaian target selama sepekan."
          icon={<TrendingUp className="h-5 w-5" />}
        />

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Pilih metrik grafik mingguan"
            className="flex items-center gap-1.5"
          >
            {(
              [
                { id: 'net', label: 'Laba Bersih' },
                { id: 'gross', label: 'Pendapatan Kotor' },
              ] as const
            ).map((opt) => (
              <Chip
                key={opt.id}
                variant="neutral"
                active={metric === opt.id}
                onClick={() => setMetric(opt.id)}
              >
                {opt.label}
              </Chip>
            ))}
          </div>

          <Button
            variant="secondary"
            size="sm"
            onClick={() => setShowPreview((v) => !v)}
            aria-pressed={showPreview}
            className={showPreview ? 'border-accent/70 text-accent' : ''}
          >
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{showPreview ? 'Tutup Contoh' : 'Pratinjau Contoh'}</span>
          </Button>
        </div>
      </div>

      {/* D3 Responsive Line + Bar Chart */}
      <Card variant="inset" padding="sm" className="mt-4 overflow-hidden">
        <svg
          data-testid="weekly-income-svg"
          viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
          role="img"
          aria-label="Grafik tren pendapatan harian mitra selama 7 hari terakhir"
          className="block h-auto w-full select-none"
        >
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={THEME_COLORS.lime} stopOpacity="0.24" />
              <stop offset="100%" stopColor={THEME_COLORS.lime} stopOpacity="0.01" />
            </linearGradient>
          </defs>

          <g transform={`translate(${MARGIN.left}, ${MARGIN.top})`}>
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
                    stroke={isZero ? THEME_COLORS.border : THEME_COLORS.card2}
                  />
                  <text
                    x={-8}
                    y={3.5}
                    textAnchor="end"
                    className="font-mono-num fill-muted text-[10px] font-medium"
                  >
                    {formatShortRupiahAxis(tickVal)}
                  </text>
                </g>
              );
            })}

            {chartGeometry.targetY !== null && (
              <line
                x1={0}
                x2={INNER_WIDTH}
                y1={chartGeometry.targetY}
                y2={chartGeometry.targetY}
                stroke={THEME_COLORS.amber}
                strokeWidth={1.5}
                strokeDasharray="5 4"
                strokeOpacity={0.85}
                pointerEvents="none"
              />
            )}

            <path
              d={chartGeometry.areaPath}
              fill={`url(#${gradientId})`}
              pointerEvents="none"
            />

            {chartGeometry.bars.map(({ point, value, bandX, bandW, barY, barHeight }) => {
              const isSelected = selectedPoint?.dateKey === point.dateKey;
              let barFill: string = THEME_COLORS.card2;
              let barOpacity = 0.85;
              if (value < 0) {
                barFill = THEME_COLORS.danger;
                barOpacity = 0.75;
              } else if (point.isToday) {
                barFill = THEME_COLORS.lime;
                barOpacity = 0.9;
              } else if (metric === 'net' && point.metTarget) {
                barFill = THEME_COLORS.lime;
                barOpacity = 0.5;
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
                      fill={THEME_COLORS.card2}
                      fillOpacity={0.65}
                    />
                  )}
                  <rect
                    x={bandX}
                    y={barY}
                    width={bandW}
                    height={barHeight}
                    rx={5}
                    fill={barFill}
                    fillOpacity={barOpacity}
                    className="transition-all duration-200"
                  />
                </g>
              );
            })}

            <path
              d={chartGeometry.linePath}
              fill="none"
              stroke={THEME_COLORS.lime}
              strokeWidth={2.4}
              strokeLinecap="round"
              strokeLinejoin="round"
              pointerEvents="none"
            />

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
                      stroke={THEME_COLORS.lime}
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
                        ? THEME_COLORS.danger
                        : point.isToday
                        ? THEME_COLORS.lime
                        : THEME_COLORS.bg
                    }
                    stroke={value < 0 ? THEME_COLORS.text : THEME_COLORS.lime}
                    strokeWidth={2}
                    pointerEvents="none"
                  />

                  <text
                    x={cx}
                    y={INNER_HEIGHT + 16}
                    textAnchor="middle"
                    className={`text-[10.5px] font-semibold ${
                      isSelected || point.isToday ? 'fill-accent' : 'fill-muted'
                    }`}
                  >
                    {point.shortDay}
                  </text>
                  <text
                    x={cx}
                    y={INNER_HEIGHT + 29}
                    textAnchor="middle"
                    className="font-mono-num fill-muted text-[9px] font-medium"
                  >
                    {point.shortDate}
                  </text>
                </g>
              );
            })}
          </g>
        </svg>

        {/* Chart Legend */}
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-line px-2 pt-2 text-[11px] font-medium text-muted">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-xs bg-accent" aria-hidden="true" />
              <span>Hari Ini</span>
            </span>
            {metric === 'net' && (
              <>
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-2.5 w-2.5 rounded-xs bg-accent/50" aria-hidden="true" />
                  <span>Tembus Target</span>
                </span>
                {currentFinance.dailyTarget > 0 && (
                  <span className="inline-flex items-center gap-1.5 text-warn">
                    <span className="inline-block w-4 border-t-2 border-dashed border-warn" aria-hidden="true" />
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
            className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-line px-2 pt-2.5 text-xs"
          >
            <span className="font-bold text-ink">
              {selectedPoint.fullLabel}
              {selectedPoint.isToday ? ' (Hari Ini)' : ''}
              {showPreview ? ' · Contoh' : ''}
            </span>
            <div className="font-mono-num flex flex-wrap items-center gap-3 text-muted">
              <span>
                Kotor: <strong className="text-ink">{formatRupiah(selectedPoint.grossIncome)}</strong>
              </span>
              {selectedPoint.yesterdayIncentive > 0 && (
                <span>
                  Insentif: <strong className="text-accent">+{formatRupiah(selectedPoint.yesterdayIncentive)}</strong>
                </span>
              )}
              <span>
                Keluar: <strong className="text-ink">{formatRupiah(selectedPoint.totalExpenses)}</strong>
              </span>
              <span>
                Bersih:{' '}
                <strong
                  className={
                    selectedPoint.netProfit < 0 ? 'text-danger' : 'text-accent'
                  }
                >
                  {formatRupiah(selectedPoint.netProfit)}
                </strong>
              </span>
            </div>
          </div>
        )}
      </Card>

      {!showPreview && trend.daysWithData === 0 && (
        <p className="mt-3 text-xs text-muted">
          Isi Pendapatan Kotor &amp; pengeluaran di atas untuk merekam titik hari ini, atau klik{' '}
          <strong className="text-ink">Pratinjau Contoh</strong> untuk melihat simulasi grafik 7 hari.
        </p>
      )}

      {/* Weekly Summary Metrics */}
      <dl className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <Card variant="inset" padding="sm">
          <dt className="text-[11px] font-medium text-muted">
            Total 7 Hari ({metric === 'net' ? 'Bersih' : 'Kotor'})
          </dt>
          <dd
            data-testid="weekly-total-value"
            className="font-mono-num mt-1 text-base font-bold text-ink"
          >
            {formatRupiah(totalShown7Days)}
          </dd>
        </Card>

        <Card variant="inset" padding="sm">
          <dt className="text-[11px] font-medium text-muted">
            Rata-rata / Hari Aktif
          </dt>
          <dd className="font-mono-num mt-1 text-base font-bold text-ink">
            {formatRupiah(avgShownPerDay)}
          </dd>
        </Card>

        <Card variant="inset" padding="sm">
          <dt className="text-[11px] font-medium text-muted">
            Tembus Target
          </dt>
          <dd className="font-mono-num mt-1 text-base font-bold text-accent">
            {trend.daysMetTarget}/7 hari
          </dd>
        </Card>

        <Card variant="inset" padding="sm">
          <dt className="text-[11px] font-medium text-muted">
            Hari Terbaik
          </dt>
          <dd className="mt-1 truncate text-sm font-bold text-ink">
            {trend.bestDayLabel ? (
              <span title={`${trend.bestDayLabel} (${formatRupiah(trend.bestDayNet)})`}>
                {trend.bestDayLabel.split(',')[0]} ·{' '}
                <span className="font-mono-num text-accent">
                  {formatShortRupiahAxis(trend.bestDayNet)}
                </span>
              </span>
            ) : (
              <span className="text-muted">Belum ada</span>
            )}
          </dd>
        </Card>
      </dl>
    </Card>
  );
};
