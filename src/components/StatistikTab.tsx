import React, { useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import {
  ArrowLeft,
  BarChart2,
  Camera,
  Clock,
  Info,
  Layers,
  Sparkles,
  Store,
  Target,
} from 'lucide-react';
import { THEME_COLORS } from '../theme/tokens';
import type {
  AppSettings,
  ManualOnBidDayOverride,
  OnBidSession,
  OrderLog,
  OrderQualityLabel,
  PopupEvaluationRecord,
  Trip,
} from '../types/field';
import { formatRupiah } from '../utils/fieldLogic';
import { migrateLegacyOrders } from '../utils/homeDashboardLogic';
import { getLabelDisplayName, LABEL_CONFIG } from '../utils/labelConfig';
import {
  computeFullStatistics,
  type DailyOnBidBucket,
  type RateBarBucket,
  type StatsPeriodFilter,
} from '../utils/statisticsLogic';
import { computeTargetMetrics } from '../utils/targetAndOnBidLogic';
import { formatShortRupiahAxis } from '../utils/weeklyTrendLogic';
import { Badge, type BadgeVariant } from './ui/Badge';
import { Button } from './ui/Button';
import { Card } from './ui/Card';
import { Chip } from './ui/Chip';
import { SectionHeader } from './ui/SectionHeader';

interface StatistikTabProps {
  orders: OrderLog[];
  popupEvaluations: PopupEvaluationRecord[];
  settings: AppSettings;
  onBidSessions?: OnBidSession[];
  manualOnBidOverrides?: ManualOnBidDayOverride[];
  todayDateKey: string;
  onImportScreenshots: (files: FileList) => void;
  onBackHome: () => void;
}

const PERIOD_OPTIONS: Array<{ id: StatsPeriodFilter; label: string }> = [
  { id: 'today', label: 'Hari ini' },
  { id: '7d', label: '7 hari' },
  { id: '30d', label: '30 hari' },
  { id: 'all', label: 'Semua' },
];

const BAR_COLORS: Record<OrderQualityLabel, string> = {
  CUAN: LABEL_CONFIG.CUAN.colorHex,
  STANDAR: LABEL_CONFIG.STANDAR.colorHex,
  SAMPAH: LABEL_CONFIG.SAMPAH.colorHex,
};

function getLabelBadgeVariant(label: OrderQualityLabel): BadgeVariant {
  if (label === 'CUAN') return 'lime-soft';
  if (label === 'STANDAR') return 'amber';
  return 'danger';
}

interface RateBarChartProps {
  title: string;
  subtitle: string;
  buckets: RateBarBucket[];
  settings: AppSettings;
  testId: string;
}

const CHART_W = 540;
const CHART_H = 212;
const MARGIN = { top: 24, right: 14, bottom: 32, left: 50 };
const INNER_W = CHART_W - MARGIN.left - MARGIN.right;
const INNER_H = CHART_H - MARGIN.top - MARGIN.bottom;

const RateBarChart: React.FC<RateBarChartProps> = ({
  title,
  subtitle,
  buckets,
  settings,
  testId,
}) => {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const metrics = useMemo(() => computeTargetMetrics(settings), [settings]);

  const chart = useMemo(() => {
    const maxAvg = d3.max(buckets, (b) => b.avgRpPerJam) ?? 0;
    const rawTop = Math.max(
      maxAvg,
      metrics.cuanThreshold,
      metrics.standarThreshold,
      25000
    );
    const yMax = Math.ceil((rawTop * 1.18) / 5000) * 5000;

    const xScale = d3
      .scaleBand<string>()
      .domain(buckets.map((b) => b.id))
      .range([0, INNER_W])
      .padding(0.28);

    const yScale = d3.scaleLinear().domain([0, yMax]).nice(3).range([INNER_H, 0]);
    const yTicks = yScale.ticks(3);

    return { xScale, yScale, yTicks, yMax };
  }, [buckets, metrics.cuanThreshold, metrics.standarThreshold]);

  const selectedBucket =
    selectedId !== null ? buckets.find((b) => b.id === selectedId) ?? null : null;
  const lowDataBuckets = buckets.filter((b) => b.lowData);

  return (
    <Card as="section" data-testid={testId} padding="md">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-xs font-extrabold uppercase tracking-widest text-muted">
            {title}
          </h3>
          <p className="mt-0.5 text-[11px] text-muted">{subtitle}</p>
        </div>

        {selectedBucket ? (
          <div className="font-mono-num text-right text-[11px] font-bold text-ink">
            <span className="text-accent">{selectedBucket.fullName}</span>
            {' · '}
            <span>
              {selectedBucket.tripCount > 0
                ? `${formatRupiah(selectedBucket.avgRpPerJam)}/jam (${selectedBucket.tripCount} trip${
                    selectedBucket.lowData ? ', data sedikit' : ''
                  })`
                : '0 trip'}
            </span>
          </div>
        ) : (
          <span className="text-[11px] font-medium text-muted">
            Ketuk batang untuk detail
          </span>
        )}
      </div>

      <Card variant="inset" padding="sm" className="mt-3 p-2.5 sm:p-3">
        <svg
          viewBox={`0 0 ${CHART_W} ${CHART_H}`}
          role="img"
          aria-label={title}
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
                    stroke={tick === 0 ? THEME_COLORS.border : THEME_COLORS.card2}
                    strokeDasharray={tick === 0 ? undefined : '3 4'}
                    strokeWidth={1}
                  />
                  <text
                    x={-8}
                    y={3.5}
                    textAnchor="end"
                    className="font-mono-num fill-muted text-[10px] font-semibold"
                  >
                    {formatShortRupiahAxis(tick)}
                  </text>
                </g>
              );
            })}

            {metrics.standarThreshold <= chart.yMax && (
              <line
                x1={0}
                x2={INNER_W}
                y1={chart.yScale(metrics.standarThreshold)}
                y2={chart.yScale(metrics.standarThreshold)}
                stroke={LABEL_CONFIG.STANDAR.colorHex}
                strokeOpacity={0.45}
                strokeDasharray="4 4"
                strokeWidth={1}
              />
            )}
            {metrics.cuanThreshold <= chart.yMax && (
              <line
                x1={0}
                x2={INNER_W}
                y1={chart.yScale(metrics.cuanThreshold)}
                y2={chart.yScale(metrics.cuanThreshold)}
                stroke={LABEL_CONFIG.CUAN.colorHex}
                strokeOpacity={0.45}
                strokeDasharray="4 4"
                strokeWidth={1}
              />
            )}

            {buckets.map((bucket) => {
              const x = chart.xScale(bucket.id) ?? 0;
              const bw = chart.xScale.bandwidth();
              const hasTrips = bucket.tripCount > 0;
              const barTop = hasTrips ? chart.yScale(bucket.avgRpPerJam) : INNER_H;
              const barHeight = hasTrips ? Math.max(4, INNER_H - barTop) : 0;
              const fillColor = bucket.qualityLabel
                ? BAR_COLORS[bucket.qualityLabel]
                : THEME_COLORS.card2;
              const isSelected = selectedId === bucket.id;

              return (
                <g
                  key={bucket.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelectedId(isSelected ? null : bucket.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedId(isSelected ? null : bucket.id);
                    }
                  }}
                  aria-label={`${bucket.fullName}: ${
                    hasTrips
                      ? `${formatRupiah(bucket.avgRpPerJam)} per jam, ${bucket.tripCount} trip${
                          bucket.lowData ? ', data sedikit' : ''
                        }`
                      : '0 trip'
                  }`}
                  className="cursor-pointer outline-none focus:outline-none"
                >
                  <rect
                    x={x - 3}
                    y={0}
                    width={bw + 6}
                    height={INNER_H + 26}
                    fill="transparent"
                  />

                  {hasTrips ? (
                    <rect
                      x={x}
                      y={barTop}
                      width={bw}
                      height={barHeight}
                      rx={5}
                      fill={fillColor}
                      fillOpacity={bucket.lowData ? 0.52 : 0.92}
                      stroke={isSelected ? THEME_COLORS.text : bucket.lowData ? fillColor : 'none'}
                      strokeWidth={isSelected ? 2 : bucket.lowData ? 1.5 : 0}
                      strokeDasharray={bucket.lowData && !isSelected ? '3 2' : undefined}
                    />
                  ) : (
                    <rect
                      x={x}
                      y={INNER_H - 2}
                      width={bw}
                      height={2}
                      rx={1}
                      fill={THEME_COLORS.border}
                    />
                  )}

                  <text
                    x={x + bw / 2}
                    y={Math.max(10, barTop - 6)}
                    textAnchor="middle"
                    className={`font-mono-num text-[10px] font-bold ${
                      hasTrips ? 'fill-ink' : 'fill-muted'
                    }`}
                  >
                    {bucket.tripCount}
                    {bucket.lowData ? '*' : ''}
                  </text>

                  <text
                    x={x + bw / 2}
                    y={INNER_H + 17}
                    textAnchor="middle"
                    className={`font-mono-num text-[10px] font-semibold ${
                      isSelected ? 'fill-accent' : 'fill-muted'
                    }`}
                  >
                    {bucket.label}
                  </text>
                </g>
              );
            })}
          </g>
        </svg>
      </Card>

      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[10px] font-semibold text-muted">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-xs bg-accent" aria-hidden="true" />
            {getLabelDisplayName('CUAN')} (&ge; {formatShortRupiahAxis(metrics.cuanThreshold)})
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-xs bg-warn" aria-hidden="true" />
            {getLabelDisplayName('STANDAR')} (&ge; {formatShortRupiahAxis(metrics.standarThreshold)})
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-xs bg-danger" aria-hidden="true" />
            {getLabelDisplayName('SAMPAH')}
          </span>
        </div>

        {lowDataBuckets.length > 0 && (
          <span className="text-warn" data-testid={`${testId}-low-data-note`}>
            * data sedikit (&lt; 3 trip)
          </span>
        )}
      </div>
    </Card>
  );
};

interface DailyOnBidChartProps {
  buckets: DailyOnBidBucket[];
  targetT: number;
}

const DailyOnBidChart: React.FC<DailyOnBidChartProps> = ({ buckets, targetT }) => {
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const visibleBuckets = buckets.slice(-14);

  const chart = useMemo(() => {
    const maxRate = d3.max(visibleBuckets, (b) => b.rpPerJamOnBid) ?? 0;
    const rawTop = Math.max(maxRate, targetT, 25000);
    const yMax = Math.ceil((rawTop * 1.18) / 5000) * 5000;

    const xScale = d3
      .scaleBand<string>()
      .domain(visibleBuckets.map((b) => b.dateKey))
      .range([0, INNER_W])
      .padding(0.28);

    const yScale = d3.scaleLinear().domain([0, yMax]).nice(3).range([INNER_H, 0]);
    const yTicks = yScale.ticks(3);

    return { xScale, yScale, yTicks, yMax };
  }, [visibleBuckets, targetT]);

  const selectedBucket =
    selectedDate !== null
      ? visibleBuckets.find((b) => b.dateKey === selectedDate) ?? null
      : null;

  return (
    <Card
      variant="inset"
      padding="sm"
      data-testid="statistik-daily-onbid-chart"
      className="mt-4 p-3 sm:p-4"
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-extrabold uppercase tracking-wider text-muted">
          Rp/JAM ON-BID PER HARI (GARIS PUTUS = T)
        </span>
        {selectedBucket ? (
          <span className="font-mono-num text-[11px] font-bold text-accent">
            {selectedBucket.dateKey} · {formatRupiah(selectedBucket.rpPerJamOnBid)}/jam (
            {selectedBucket.onBidHours.toFixed(1)} jam{selectedBucket.isEstimate ? ', perkiraan' : ''})
          </span>
        ) : (
          <span className="font-mono-num text-[11px] font-semibold text-muted">
            T = {formatRupiah(targetT)}/jam
          </span>
        )}
      </div>

      <svg
        viewBox={`0 0 ${CHART_W} ${CHART_H}`}
        role="img"
        aria-label="Grafik Rp per jam on-bid per hari"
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
                  stroke={tick === 0 ? THEME_COLORS.border : THEME_COLORS.card2}
                  strokeDasharray={tick === 0 ? undefined : '3 4'}
                  strokeWidth={1}
                />
                <text
                  x={-8}
                  y={3.5}
                  textAnchor="end"
                  className="font-mono-num fill-muted text-[10px] font-semibold"
                >
                  {formatShortRupiahAxis(tick)}
                </text>
              </g>
            );
          })}

          {targetT <= chart.yMax && (
            <line
              x1={0}
              x2={INNER_W}
              y1={chart.yScale(targetT)}
              y2={chart.yScale(targetT)}
              stroke={THEME_COLORS.amber}
              strokeOpacity={0.75}
              strokeDasharray="5 4"
              strokeWidth={1.5}
            />
          )}

          {visibleBuckets.map((b) => {
            const x = chart.xScale(b.dateKey) ?? 0;
            const bw = chart.xScale.bandwidth();
            const hasRate = b.onBidHours > 0 && b.rpPerJamOnBid > 0;
            const barTop = hasRate ? chart.yScale(b.rpPerJamOnBid) : INNER_H;
            const barHeight = hasRate ? Math.max(4, INNER_H - barTop) : 0;
            const fillColor = b.qualityLabel
              ? BAR_COLORS[b.qualityLabel]
              : THEME_COLORS.card2;
            const isSelected = selectedDate === b.dateKey;

            return (
              <g
                key={b.dateKey}
                role="button"
                tabIndex={0}
                onClick={() => setSelectedDate(isSelected ? null : b.dateKey)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedDate(isSelected ? null : b.dateKey);
                  }
                }}
                aria-label={`${b.dateKey}: ${formatRupiah(b.rpPerJamOnBid)} per jam on-bid`}
                className="cursor-pointer outline-none"
              >
                <rect x={x - 3} y={0} width={bw + 6} height={INNER_H + 24} fill="transparent" />
                {hasRate ? (
                  <rect
                    x={x}
                    y={barTop}
                    width={bw}
                    height={barHeight}
                    rx={5}
                    fill={fillColor}
                    fillOpacity={b.isEstimate ? 0.55 : 0.92}
                    stroke={isSelected ? THEME_COLORS.text : b.isEstimate ? fillColor : 'none'}
                    strokeWidth={isSelected ? 2 : b.isEstimate ? 1.5 : 0}
                    strokeDasharray={b.isEstimate && !isSelected ? '3 2' : undefined}
                  />
                ) : (
                  <rect
                    x={x}
                    y={INNER_H - 2}
                    width={bw}
                    height={2}
                    rx={1}
                    fill={THEME_COLORS.border}
                  />
                )}
                {hasRate && (
                  <text
                    x={x + bw / 2}
                    y={Math.max(10, barTop - 6)}
                    textAnchor="middle"
                    className="font-mono-num fill-ink text-[9px] font-bold"
                  >
                    {b.onBidHours.toFixed(1)}j{b.isEstimate ? '*' : ''}
                  </text>
                )}
                <text
                  x={x + bw / 2}
                  y={INNER_H + 17}
                  textAnchor="middle"
                  className={`font-mono-num text-[9px] font-semibold ${
                    isSelected ? 'fill-accent' : 'fill-muted'
                  }`}
                >
                  {b.shortDate}
                </text>
              </g>
            );
          })}
        </g>
      </svg>
    </Card>
  );
};

export const StatistikTab: React.FC<StatistikTabProps> = ({
  orders,
  popupEvaluations,
  settings,
  onBidSessions = [],
  manualOnBidOverrides = [],
  todayDateKey,
  onImportScreenshots,
  onBackHome,
}) => {
  const [period, setPeriod] = useState<StatsPeriodFilter>('all');
  const [showIdleInfo, setShowIdleInfo] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const trips: Trip[] = useMemo(
    () => migrateLegacyOrders(orders, settings).orders,
    [orders, settings]
  );

  const stats = useMemo(
    () =>
      computeFullStatistics({
        trips,
        popupEvaluations,
        period,
        todayDateKey,
        settings,
        onBidSessions,
        manualOnBidOverrides,
      }),
    [trips, popupEvaluations, period, todayDateKey, settings, onBidSessions, manualOnBidOverrides]
  );

  const handleShortcutImport = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      onImportScreenshots(files);
    }
    e.target.value = '';
  };

  const {
    hasSufficientData,
    summary,
    perResto,
    hourlyBuckets,
    weekdayBuckets,
    gabunganVsTunggal,
    evaluationAccuracy,
    dailyOnBidBuckets,
    onBidMetrics,
    insights,
  } = stats;

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        data-testid="statistik-file-input"
        onChange={handleFileChange}
        className="sr-only"
        aria-label="Pilih screenshot Rincian ShopeeFood"
      />

      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="secondary" onClick={onBackHome}>
          <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Beranda</span>
        </Button>

        <Button
          variant={hasSufficientData ? 'primary' : 'secondary'}
          onClick={handleShortcutImport}
          data-testid="statistik-header-import-btn"
        >
          <Camera className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Impor Screenshot</span>
        </Button>
      </div>

      {/* Header + Period Filter */}
      <Card as="section" padding="lg">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <SectionHeader
            eyebrow="ANALITIK PERFORMA"
            title="Statistik Order & Produktivitas"
            icon={<BarChart2 className="h-5 w-5" />}
          />

          <div
            role="group"
            aria-label="Filter periode statistik"
            data-testid="statistik-period-filter"
            className="flex flex-wrap items-center gap-1.5"
          >
            {PERIOD_OPTIONS.map((opt) => (
              <Chip
                key={opt.id}
                variant="neutral"
                active={period === opt.id}
                data-testid={`period-btn-${opt.id}`}
                onClick={() => setPeriod(opt.id)}
              >
                {opt.label}
              </Chip>
            ))}
          </div>
        </div>
      </Card>

      {/* Summary Card */}
      <Card
        as="section"
        aria-labelledby="statistik-summary-heading"
        data-testid="statistik-summary-card"
        padding="lg"
      >
        <div className="flex items-center justify-between gap-2">
          <h3
            id="statistik-summary-heading"
            className="text-xs font-extrabold uppercase tracking-widest text-muted"
          >
            RINGKASAN PERIODE
          </h3>
          <span className="font-mono-num text-[11px] font-bold text-muted">
            {summary.tripsWithDurationCount} trip berdurasi
          </span>
        </div>

        {/* 4 Core Totals */}
        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
          <Card variant="inset" padding="sm">
            <p className="text-[10px] font-bold uppercase tracking-wider text-muted">
              TOTAL PENDAPATAN
            </p>
            <p
              data-testid="stat-total-pendapatan"
              className="font-mono-num mt-1 text-lg font-extrabold text-ink sm:text-xl"
            >
              {formatRupiah(summary.totalPendapatan)}
            </p>
          </Card>

          <Card variant="inset" padding="sm">
            <p className="text-[10px] font-bold uppercase tracking-wider text-muted">
              JUMLAH TRIP
            </p>
            <p
              data-testid="stat-jumlah-trip"
              className="font-mono-num mt-1 text-lg font-extrabold text-ink sm:text-xl"
            >
              {summary.jumlahTrip}
            </p>
          </Card>

          <Card variant="inset" padding="sm">
            <p className="text-[10px] font-bold uppercase tracking-wider text-muted">
              JUMLAH ORDER
            </p>
            <p
              data-testid="stat-jumlah-order"
              className="font-mono-num mt-1 text-lg font-extrabold text-ink sm:text-xl"
            >
              {summary.jumlahOrder}
            </p>
          </Card>

          <Card variant="inset" padding="sm">
            <p className="text-[10px] font-bold uppercase tracking-wider text-muted">
              TOTAL JAM AKTIF
            </p>
            <p
              data-testid="stat-jam-aktif"
              className="font-mono-num mt-1 text-lg font-extrabold text-ink sm:text-xl"
            >
              {summary.totalActiveMinutes > 0
                ? `${summary.totalActiveHours.toFixed(1)} jam`
                : '0 jam'}
            </p>
            {summary.totalActiveMinutes > 0 && (
              <p className="font-mono-num text-[10px] text-muted">
                {summary.totalActiveMinutes} menit
              </p>
            )}
          </Card>
        </div>

        {/* Two Rp/Jam Rates */}
        <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3">
          <Card variant="inset" padding="md" className="border-accent/30">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-accent">
              Rp/JAM AKTIF
            </p>
            <p
              data-testid="stat-rp-aktif"
              className="font-mono-num mt-1 text-2xl font-black text-ink"
            >
              {hasSufficientData ? `${formatRupiah(summary.rpPerJamAktif)}/jam` : '—'}
            </p>
            <p className="mt-0.5 text-[11px] text-muted">
              {hasSufficientData
                ? 'Hanya menghitung waktu aktif selama menjalankan trip.'
                : 'Menunggu minimal 5 trip berdurasi.'}
            </p>
          </Card>

          <Card variant="inset" padding="md">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-muted">
                Rp/JAM TERMASUK JEDA
              </p>
              <button
                type="button"
                data-testid="stat-idle-info-btn"
                onClick={() => setShowIdleInfo((prev) => !prev)}
                aria-expanded={showIdleInfo}
                aria-label="Penjelasan Rp/jam termasuk jeda"
                className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-line bg-card2 text-muted hover:border-accent/50 hover:text-ink"
              >
                <Info className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
            <p
              data-testid="stat-rp-jeda"
              className="font-mono-num mt-1 text-2xl font-black text-ink"
            >
              {hasSufficientData && summary.rpPerJamTermasukJeda > 0
                ? `${formatRupiah(summary.rpPerJamTermasukJeda)}/jam`
                : '—'}
            </p>
            <p
              data-testid="stat-idle-info-text"
              className={`mt-1 text-[11px] leading-relaxed ${
                showIdleInfo ? 'text-accent' : 'text-muted'
              }`}
            >
              {showIdleInfo
                ? 'Lebih realistis karena memasukkan waktu menunggu order di antara jam diterima pertama dan jam selesai terakhir tiap hari.'
                : 'Termasuk waktu tunggu antar-order (ketuk ikon info).'}
            </p>
          </Card>
        </div>

        {summary.tripsWithoutDurationCount > 0 && (
          <Card
            variant="inset"
            padding="none"
            data-testid="stat-no-duration-note"
            className="mt-3 rounded-xl px-3.5 py-2 text-[11px] text-muted"
          >
            Catatan: <strong className="text-ink">{summary.tripsWithoutDurationCount} trip</strong>{' '}
            dari Riwayat tidak memiliki rincian durasi, sehingga ikut dihitung di pendapatan dan jumlah
            trip, namun tidak masuk hitungan Rp/jam.
          </Card>
        )}
      </Card>

      {/* Produktivitas On-Bid & Grafik Rp/jam On-Bid per Hari */}
      {(dailyOnBidBuckets.length > 0 || summary.jumlahTrip > 0) && (
        <Card
          as="section"
          aria-labelledby="statistik-onbid-heading"
          data-testid="statistik-onbid-section"
          padding="lg"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3
              id="statistik-onbid-heading"
              className="text-xs font-extrabold uppercase tracking-widest text-muted"
            >
              PRODUKTIVITAS ON-BID HARIAN
            </h3>
            <span className="font-mono-num text-[11px] font-bold text-muted">
              Total on-bid: {onBidMetrics.totalOnBidHours.toFixed(1)} jam
              {onBidMetrics.estimatedDaysCount > 0
                ? ` (${onBidMetrics.estimatedDaysCount} hari perkiraan)`
                : ''}
            </span>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3 sm:gap-3">
            <Card variant="inset" padding="sm">
              <p className="text-[10px] font-bold uppercase tracking-wider text-muted">
                ORDER / JAM ON-BID
              </p>
              <p
                data-testid="stat-orders-per-onbid-hour"
                className="font-mono-num mt-1 text-xl font-black text-ink"
              >
                {onBidMetrics.totalOnBidHours > 0
                  ? onBidMetrics.ordersPerOnBidHour.toFixed(2)
                  : '—'}
              </p>
              <p className="mt-0.5 text-[10px] text-muted">
                {summary.jumlahOrder} order / {onBidMetrics.totalOnBidHours.toFixed(1)} jam
              </p>
            </Card>

            <Card variant="inset" padding="sm">
              <p className="text-[10px] font-bold uppercase tracking-wider text-muted">
                % WAKTU ORDER vs ON-BID
              </p>
              <p
                data-testid="stat-working-vs-onbid"
                className="font-mono-num mt-1 text-xl font-black text-accent"
              >
                {onBidMetrics.totalOnBidHours > 0
                  ? `${onBidMetrics.workingVsOnBidPercent}%`
                  : '—'}
              </p>
              <p className="mt-0.5 text-[10px] text-muted">
                {onBidMetrics.totalWorkingMinutes} mnt aktif vs{' '}
                {Math.round(onBidMetrics.totalOnBidHours * 60)} mnt on-bid
              </p>
            </Card>

            <Card variant="inset" padding="sm">
              <p className="text-[10px] font-bold uppercase tracking-wider text-muted">
                KEBUTUHAN ORDER / JAM
              </p>
              <p
                data-testid="stat-required-orders-per-hour"
                className="font-mono-num mt-1 text-xl font-black text-warn"
              >
                {onBidMetrics.requiredOrdersPerHour.toFixed(2)} order/jam
              </p>
              <p className="mt-0.5 text-[10px] text-muted">
                T {formatRupiah(onBidMetrics.targetRpPerHour)} &divide;{' '}
                {formatRupiah(onBidMetrics.avgRevenuePerTrip)}/trip
              </p>
            </Card>
          </div>

          {dailyOnBidBuckets.length > 0 && (
            <DailyOnBidChart
              buckets={dailyOnBidBuckets}
              targetT={onBidMetrics.targetRpPerHour}
            />
          )}
        </Card>
      )}

      {/* Low Data Guard (< 5 durationed trips) */}
      {!hasSufficientData ? (
        <Card
          as="section"
          data-testid="statistik-low-data-banner"
          padding="lg"
          className="border-warn/35 text-center"
        >
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-line bg-card2 text-muted">
            <Clock className="h-6 w-6" aria-hidden="true" />
          </div>
          <h3 className="mt-4 font-display text-lg font-extrabold text-ink">
            Impor lebih banyak Rincian Pesanan agar statistik akurat
          </h3>
          <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-muted">
            Baru ada <strong className="text-ink">{summary.tripsWithDurationCount}</strong> dari
            minimal 5 trip berdurasi pada periode ini. Angka rata-rata per resto, per jam, dan
            temuan otomatis disembunyikan agar tidak menyesatkan.
          </p>
          <Button
            variant="primary"
            size="lg"
            data-testid="statistik-import-shortcut-btn"
            onClick={handleShortcutImport}
            className="mt-5"
          >
            <Camera className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Impor Screenshot</span>
          </Button>
        </Card>
      ) : (
        <>
          {insights.length > 0 && (
            <Card
              as="section"
              variant="accent"
              aria-labelledby="statistik-insights-heading"
              data-testid="statistik-insights-section"
              padding="lg"
            >
              <div className="flex items-center gap-2.5">
                <Sparkles className="h-4 w-4 text-muted" aria-hidden="true" />
                <h3
                  id="statistik-insights-heading"
                  className="text-xs font-extrabold uppercase tracking-widest text-muted"
                >
                  TEMUAN OTOMATIS
                </h3>
              </div>

              <ul className="mt-3 space-y-2">
                {insights.map((line, idx) => (
                  <li
                    key={idx}
                    className="rounded-2xl border border-line bg-canvas px-4 py-2.5 text-xs font-medium leading-relaxed text-ink"
                  >
                    {line}
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <RateBarChart
              title="RATA-RATA Rp/JAM PER 2 JAM"
              subtitle="Berdasarkan jam diterima trip; angka di atas batang = jumlah trip."
              buckets={hourlyBuckets}
              settings={settings}
              testId="statistik-hourly-chart"
            />

            <RateBarChart
              title="RATA-RATA Rp/JAM PER HARI (SEN–MIN)"
              subtitle="Performa per hari dalam seminggu sesuai batas STANDAR SNI & CUAN!."
              buckets={weekdayBuckets}
              settings={settings}
              testId="statistik-weekday-chart"
            />
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <Card
              as="section"
              aria-labelledby="statistik-resto-heading"
              data-testid="statistik-per-resto-section"
              padding="md"
              className="lg:col-span-7"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Store className="h-4 w-4 text-muted" aria-hidden="true" />
                  <h3
                    id="statistik-resto-heading"
                    className="text-xs font-extrabold uppercase tracking-widest text-muted"
                  >
                    PER RESTO (MIN. 2 TRIP)
                  </h3>
                </div>
                <span className="font-mono-num text-[11px] font-bold text-muted">
                  {perResto.length} resto
                </span>
              </div>

              {perResto.length === 0 ? (
                <Card variant="inset" padding="md" className="mt-4 text-xs text-muted">
                  Belum ada resto yang memiliki minimal 2 trip berdurasi pada periode ini.
                </Card>
              ) : (
                <div className="mt-3.5 space-y-2.5">
                  {perResto.map((item) => (
                    <Card
                      variant="inset"
                      padding="sm"
                      key={item.key}
                      data-testid={`resto-stat-row-${item.key}`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="truncate text-sm font-extrabold text-ink">
                              {item.restoName}
                            </p>
                            {item.isSeringLama && (
                              <Badge variant="danger" data-testid="resto-sering-lama-tag">
                                SERING LAMA
                              </Badge>
                            )}
                          </div>
                          <p className="font-mono-num mt-1 text-[11px] text-muted">
                            {item.tripCount} trip · Tunggu {item.avgWaitMin} mnt · Menuju{' '}
                            {item.avgPickupMin} mnt
                          </p>
                        </div>

                        <div className="shrink-0 text-right">
                          <p className="font-mono-num text-sm font-black text-ink">
                            {formatRupiah(item.avgRpPerJam)}/jam
                          </p>
                          <Badge
                            variant={getLabelBadgeVariant(item.dominantLabel)}
                            className="mt-1"
                          >
                            {getLabelDisplayName(item.dominantLabel)}
                          </Badge>
                        </div>
                      </div>
                    </Card>
                  ))}
                </div>
              )}
            </Card>

            <div className="space-y-5 lg:col-span-5">
              <Card
                as="section"
                aria-labelledby="statistik-gvt-heading"
                data-testid="statistik-gabungan-vs-tunggal"
                padding="md"
              >
                <div className="flex items-center gap-2">
                  <Layers className="h-4 w-4 text-muted" aria-hidden="true" />
                  <h3
                    id="statistik-gvt-heading"
                    className="text-xs font-extrabold uppercase tracking-widest text-muted"
                  >
                    GABUNGAN VS TUNGGAL
                  </h3>
                </div>

                <div className="mt-3.5 grid grid-cols-2 gap-2.5">
                  {[
                    {
                      key: 'gabungan',
                      title: 'Gabungan',
                      data: gabunganVsTunggal.gabungan,
                    },
                    {
                      key: 'tunggal',
                      title: 'Tunggal',
                      data: gabunganVsTunggal.tunggal,
                    },
                  ].map((col) => (
                    <Card
                      variant="inset"
                      padding="sm"
                      key={col.key}
                      data-testid={`stat-col-${col.key}`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <p className="text-xs font-extrabold uppercase text-ink">
                          {col.title}
                        </p>
                        <span className="font-mono-num text-[10px] font-bold text-muted">
                          {col.data.tripCount} trip
                        </span>
                      </div>

                      <div className="mt-3 space-y-2 text-xs">
                        <div>
                          <p className="text-[10px] font-bold uppercase text-muted">
                            Rp/JAM
                          </p>
                          <p className="font-mono-num font-extrabold text-accent">
                            {col.data.tripCount > 0
                              ? `${formatRupiah(col.data.avgRpPerJam)}/jam`
                              : '—'}
                          </p>
                        </div>

                        <div>
                          <p className="text-[10px] font-bold uppercase text-muted">
                            RATA DURASI
                          </p>
                          <p className="font-mono-num font-bold text-ink">
                            {col.data.tripCount > 0
                              ? `${col.data.avgDurasiMenit} mnt`
                              : '—'}
                          </p>
                        </div>

                        <div>
                          <p className="text-[10px] font-bold uppercase text-muted">
                            RATA TARIF/TRIP
                          </p>
                          <p className="font-mono-num font-bold text-ink">
                            {col.data.tripCount > 0
                              ? formatRupiah(col.data.avgIncomePerTrip)
                              : '—'}
                          </p>
                        </div>
                      </div>
                    </Card>
                  ))}
                </div>
              </Card>

              <Card
                as="section"
                aria-labelledby="statistik-accuracy-heading"
                data-testid="statistik-accuracy-section"
                padding="md"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Target className="h-4 w-4 text-muted" aria-hidden="true" />
                    <h3
                      id="statistik-accuracy-heading"
                      className="text-xs font-extrabold uppercase tracking-widest text-muted"
                    >
                      AKURASI PENILAIAN
                    </h3>
                  </div>
                  <span className="font-mono-num text-[11px] font-bold text-muted">
                    {evaluationAccuracy.totalEvaluations} popup
                  </span>
                </div>

                {evaluationAccuracy.totalEvaluations === 0 ? (
                  <Card variant="inset" padding="md" className="mt-3.5 text-xs text-muted">
                    Belum ada riwayat Nilai Order pada periode ini.
                  </Card>
                ) : (
                  <div className="mt-3.5 space-y-3">
                    <div className="grid grid-cols-2 gap-2.5">
                      <Card variant="inset" padding="sm">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-muted">
                          SELISIH RATA-RATA
                        </p>
                        <p
                          data-testid="accuracy-avg-diff"
                          className="font-mono-num mt-1 text-lg font-black text-ink"
                        >
                          {evaluationAccuracy.matchedCount > 0
                            ? `${evaluationAccuracy.avgAbsDiffMenit} mnt`
                            : '—'}
                        </p>
                        <p className="text-[10px] text-muted">
                          {evaluationAccuracy.matchedCount > 0
                            ? `${evaluationAccuracy.matchedCount} cocok Rincian`
                            : 'Belum ada durasi aktual'}
                        </p>
                      </Card>

                      <Card variant="inset" padding="sm">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-muted">
                          MELESET &le; 5 MNT
                        </p>
                        <p
                          data-testid="accuracy-within-5m"
                          className="font-mono-num mt-1 text-lg font-black text-accent"
                        >
                          {evaluationAccuracy.matchedCount > 0
                            ? `${evaluationAccuracy.within5MinPercent}%`
                            : '—'}
                        </p>
                        <p className="text-[10px] text-muted">
                          {evaluationAccuracy.matchedCount > 0
                            ? `${evaluationAccuracy.within5MinCount}/${evaluationAccuracy.matchedCount} akurat`
                            : 'Impor Rincian untuk bandingkan'}
                        </p>
                      </Card>
                    </div>

                    <Card variant="inset" padding="sm" className="space-y-2">
                      <p className="text-[10px] font-extrabold uppercase tracking-wider text-muted">
                        DISTRIBUSI PENILAIAN &amp; % AMBIL
                      </p>
                      {evaluationAccuracy.labelDistribution.map((row) => (
                        <div
                          key={row.label}
                          data-testid={`accuracy-dist-${row.label.toLowerCase()}`}
                          className="flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="flex items-center gap-2">
                            <Badge
                              variant={getLabelBadgeVariant(row.label)}
                              className="w-24"
                            >
                              {getLabelDisplayName(row.label)}
                            </Badge>
                            <span className="font-mono-num font-bold text-ink">
                              {row.count}
                            </span>
                          </div>
                          <span className="font-mono-num text-[11px] font-semibold text-muted">
                            {row.count > 0
                              ? `${row.ambilPercent}% AMBIL (${row.ambilCount}/${row.count})`
                              : '0% AMBIL'}
                          </span>
                        </div>
                      ))}
                    </Card>
                  </div>
                )}
              </Card>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
