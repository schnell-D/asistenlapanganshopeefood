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
import type {
  AppSettings,
  OrderLog,
  OrderQualityLabel,
  PopupEvaluationRecord,
  Trip,
} from '../types/field';
import { formatRupiah } from '../utils/fieldLogic';
import { migrateLegacyOrders } from '../utils/homeDashboardLogic';
import {
  computeFullStatistics,
  type RateBarBucket,
  type StatsPeriodFilter,
} from '../utils/statisticsLogic';
import { formatShortRupiahAxis } from '../utils/weeklyTrendLogic';

interface StatistikTabProps {
  orders: OrderLog[];
  popupEvaluations: PopupEvaluationRecord[];
  settings: AppSettings;
  todayDateKey: string;
  hasGeminiApiKey: boolean;
  onImportScreenshots: (files: FileList) => void;
  onMissingGeminiKey: () => void;
  onBackHome: () => void;
}

const PERIOD_OPTIONS: Array<{ id: StatsPeriodFilter; label: string }> = [
  { id: 'today', label: 'Hari ini' },
  { id: '7d', label: '7 hari' },
  { id: '30d', label: '30 hari' },
  { id: 'all', label: 'Semua' },
];

const BAR_COLORS: Record<OrderQualityLabel, string> = {
  EMAS: '#FBBF24',
  BAGUS: '#22C55E',
  SAMPAH: '#F43F5E',
};

function getLabelBadgeStyle(label: OrderQualityLabel): string {
  if (label === 'EMAS') {
    return 'border-amber-400/50 bg-amber-400/20 text-amber-300';
  }
  if (label === 'BAGUS') {
    return 'border-emerald-400/50 bg-emerald-500/20 text-emerald-300';
  }
  return 'border-rose-500/50 bg-rose-500/20 text-rose-300';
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

  const chart = useMemo(() => {
    const maxAvg = d3.max(buckets, (b) => b.avgRpPerJam) ?? 0;
    const rawTop = Math.max(maxAvg, settings.emasRpPerHour, settings.bagusRpPerHour, 25000);
    const yMax = Math.ceil((rawTop * 1.18) / 5000) * 5000;

    const xScale = d3
      .scaleBand<string>()
      .domain(buckets.map((b) => b.id))
      .range([0, INNER_W])
      .padding(0.28);

    const yScale = d3.scaleLinear().domain([0, yMax]).nice(3).range([INNER_H, 0]);
    const yTicks = yScale.ticks(3);

    return { xScale, yScale, yTicks, yMax };
  }, [buckets, settings.bagusRpPerHour, settings.emasRpPerHour]);

  const selectedBucket =
    selectedId !== null ? buckets.find((b) => b.id === selectedId) ?? null : null;
  const lowDataBuckets = buckets.filter((b) => b.lowData);

  return (
    <section
      data-testid={testId}
      className="rounded-3xl border border-white/[0.08] bg-[#1A1A1A] p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-xs font-extrabold uppercase tracking-widest text-[#C6FF4A]">
            {title}
          </h3>
          <p className="mt-0.5 text-[11px] text-zinc-400">{subtitle}</p>
        </div>

        {selectedBucket ? (
          <div className="font-mono-num text-right text-[11px] font-bold text-white">
            <span className="text-[#C6FF4A]">{selectedBucket.fullName}</span>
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
          <span className="text-[11px] font-medium text-zinc-500">
            Ketuk batang untuk detail
          </span>
        )}
      </div>

      <div className="mt-3 rounded-2xl border border-white/[0.06] bg-[#111111] p-2.5 sm:p-3">
        <svg
          viewBox={`0 0 ${CHART_W} ${CHART_H}`}
          role="img"
          aria-label={title}
          className="block h-auto w-full select-none"
        >
          <g transform={`translate(${MARGIN.left}, ${MARGIN.top})`}>
            {/* Horizontal grid lines */}
            {chart.yTicks.map((tick) => {
              const y = chart.yScale(tick);
              return (
                <g key={tick} transform={`translate(0, ${y})`}>
                  <line
                    x1={0}
                    x2={INNER_W}
                    y1={0}
                    y2={0}
                    stroke={tick === 0 ? '#333333' : '#232323'}
                    strokeDasharray={tick === 0 ? undefined : '3 4'}
                    strokeWidth={1}
                  />
                  <text
                    x={-8}
                    y={3.5}
                    textAnchor="end"
                    className="font-mono-num fill-zinc-500 text-[10px] font-semibold"
                  >
                    {formatShortRupiahAxis(tick)}
                  </text>
                </g>
              );
            })}

            {/* Threshold reference lines for BAGUS and EMAS */}
            {settings.bagusRpPerHour <= chart.yMax && (
              <line
                x1={0}
                x2={INNER_W}
                y1={chart.yScale(settings.bagusRpPerHour)}
                y2={chart.yScale(settings.bagusRpPerHour)}
                stroke="#22C55E"
                strokeOpacity={0.4}
                strokeDasharray="4 4"
                strokeWidth={1}
              />
            )}
            {settings.emasRpPerHour <= chart.yMax && (
              <line
                x1={0}
                x2={INNER_W}
                y1={chart.yScale(settings.emasRpPerHour)}
                y2={chart.yScale(settings.emasRpPerHour)}
                stroke="#FBBF24"
                strokeOpacity={0.45}
                strokeDasharray="4 4"
                strokeWidth={1}
              />
            )}

            {/* Bars */}
            {buckets.map((bucket) => {
              const x = chart.xScale(bucket.id) ?? 0;
              const bw = chart.xScale.bandwidth();
              const hasTrips = bucket.tripCount > 0;
              const barTop = hasTrips ? chart.yScale(bucket.avgRpPerJam) : INNER_H;
              const barHeight = hasTrips ? Math.max(4, INNER_H - barTop) : 0;
              const fillColor = bucket.qualityLabel
                ? BAR_COLORS[bucket.qualityLabel]
                : '#2A2A2A';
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
                  {/* Tap hit area */}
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
                      stroke={isSelected ? '#FFFFFF' : bucket.lowData ? fillColor : 'none'}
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
                      fill="#27272A"
                    />
                  )}

                  {/* Trip count above bar */}
                  <text
                    x={x + bw / 2}
                    y={Math.max(10, barTop - 6)}
                    textAnchor="middle"
                    className={`font-mono-num text-[10px] font-bold ${
                      hasTrips
                        ? bucket.lowData
                          ? 'fill-zinc-300'
                          : 'fill-white'
                        : 'fill-zinc-600'
                    }`}
                  >
                    {bucket.tripCount}
                    {bucket.lowData ? '*' : ''}
                  </text>

                  {/* X-axis label */}
                  <text
                    x={x + bw / 2}
                    y={INNER_H + 17}
                    textAnchor="middle"
                    className={`font-mono-num text-[10px] font-semibold ${
                      isSelected ? 'fill-[#C6FF4A]' : 'fill-zinc-400'
                    }`}
                  >
                    {bucket.label}
                  </text>
                </g>
              );
            })}
          </g>
        </svg>
      </div>

      {/* Legend & Low-Data Tag */}
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[10px] font-semibold text-zinc-400">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-xs bg-[#FBBF24]" aria-hidden="true" />
            EMAS (&ge; {formatShortRupiahAxis(settings.emasRpPerHour)})
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-xs bg-[#22C55E]" aria-hidden="true" />
            BAGUS (&ge; {formatShortRupiahAxis(settings.bagusRpPerHour)})
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-xs bg-[#F43F5E]" aria-hidden="true" />
            SAMPAH
          </span>
        </div>

        {lowDataBuckets.length > 0 && (
          <span className="text-amber-300" data-testid={`${testId}-low-data-note`}>
            * data sedikit (&lt; 3 trip)
          </span>
        )}
      </div>
    </section>
  );
};

export const StatistikTab: React.FC<StatistikTabProps> = ({
  orders,
  popupEvaluations,
  settings,
  todayDateKey,
  hasGeminiApiKey,
  onImportScreenshots,
  onMissingGeminiKey,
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
      }),
    [trips, popupEvaluations, period, todayDateKey, settings]
  );

  const handleShortcutImport = () => {
    if (!hasGeminiApiKey) {
      onMissingGeminiKey();
      return;
    }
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
        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl border border-white/10 bg-[#1A1A1A] px-4 py-2 text-xs font-extrabold uppercase tracking-wider text-white transition hover:bg-white/10"
        >
          <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Beranda</span>
        </button>

        <button
          type="button"
          onClick={handleShortcutImport}
          data-testid="statistik-header-import-btn"
          className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl border border-[#C6FF4A]/40 bg-[#1A1A1A] px-4 py-2 text-xs font-extrabold uppercase tracking-wider text-[#C6FF4A] transition hover:bg-[#222818]"
        >
          <Camera className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Impor Screenshot</span>
        </button>
      </div>

      {/* Header + Period Filter */}
      <section className="rounded-3xl border border-white/[0.08] bg-[#1A1A1A] p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-white/10 bg-[#111111] text-[#C6FF4A]">
              <BarChart2 className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-[11px] font-extrabold uppercase tracking-widest text-[#C6FF4A]">
                ANALITIK PERFORMA
              </p>
              <h2 className="font-display text-lg font-extrabold text-white">
                Statistik Order &amp; Produktivitas
              </h2>
            </div>
          </div>

          <div
            role="group"
            aria-label="Filter periode statistik"
            data-testid="statistik-period-filter"
            className="grid grid-cols-4 gap-1 rounded-2xl border border-white/10 bg-[#111111] p-1 sm:w-auto"
          >
            {PERIOD_OPTIONS.map((opt) => {
              const active = period === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`period-btn-${opt.id}`}
                  aria-pressed={active}
                  onClick={() => setPeriod(opt.id)}
                  className={`min-h-[38px] whitespace-nowrap rounded-xl px-2.5 py-1.5 text-[11px] font-extrabold transition sm:px-3.5 ${
                    active
                      ? 'bg-[#C6FF4A] text-[#111111]'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Summary Card */}
      <section
        aria-labelledby="statistik-summary-heading"
        data-testid="statistik-summary-card"
        className="rounded-3xl border border-white/[0.08] bg-[#1A1A1A] p-5 sm:p-6"
      >
        <div className="flex items-center justify-between gap-2">
          <h3
            id="statistik-summary-heading"
            className="text-xs font-extrabold uppercase tracking-widest text-[#C6FF4A]"
          >
            RINGKASAN PERIODE
          </h3>
          <span className="font-mono-num text-[11px] font-bold text-zinc-400">
            {summary.tripsWithDurationCount} trip berdurasi
          </span>
        </div>

        {/* 4 Core Totals */}
        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
          <div className="rounded-2xl border border-white/[0.06] bg-[#111111] p-3.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
              TOTAL PENDAPATAN
            </p>
            <p
              data-testid="stat-total-pendapatan"
              className="font-mono-num mt-1 text-lg font-extrabold text-white sm:text-xl"
            >
              {formatRupiah(summary.totalPendapatan)}
            </p>
          </div>

          <div className="rounded-2xl border border-white/[0.06] bg-[#111111] p-3.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
              JUMLAH TRIP
            </p>
            <p
              data-testid="stat-jumlah-trip"
              className="font-mono-num mt-1 text-lg font-extrabold text-white sm:text-xl"
            >
              {summary.jumlahTrip}
            </p>
          </div>

          <div className="rounded-2xl border border-white/[0.06] bg-[#111111] p-3.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
              JUMLAH ORDER
            </p>
            <p
              data-testid="stat-jumlah-order"
              className="font-mono-num mt-1 text-lg font-extrabold text-white sm:text-xl"
            >
              {summary.jumlahOrder}
            </p>
          </div>

          <div className="rounded-2xl border border-white/[0.06] bg-[#111111] p-3.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
              TOTAL JAM AKTIF
            </p>
            <p
              data-testid="stat-jam-aktif"
              className="font-mono-num mt-1 text-lg font-extrabold text-white sm:text-xl"
            >
              {summary.totalActiveMinutes > 0
                ? `${summary.totalActiveHours.toFixed(1)} jam`
                : '0 jam'}
            </p>
            {summary.totalActiveMinutes > 0 && (
              <p className="font-mono-num text-[10px] text-zinc-500">
                {summary.totalActiveMinutes} menit
              </p>
            )}
          </div>
        </div>

        {/* Two Rp/Jam Rates */}
        <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3">
          <div className="rounded-2xl border border-[#C6FF4A]/25 bg-[#111111] p-4">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#C6FF4A]">
              Rp/JAM AKTIF
            </p>
            <p
              data-testid="stat-rp-aktif"
              className="font-mono-num mt-1 text-2xl font-black text-white"
            >
              {hasSufficientData ? `${formatRupiah(summary.rpPerJamAktif)}/jam` : '—'}
            </p>
            <p className="mt-0.5 text-[11px] text-zinc-400">
              {hasSufficientData
                ? 'Hanya menghitung waktu aktif selama menjalankan trip.'
                : 'Menunggu minimal 5 trip berdurasi.'}
            </p>
          </div>

          <div className="rounded-2xl border border-white/[0.08] bg-[#111111] p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-zinc-300">
                Rp/JAM TERMASUK JEDA
              </p>
              <button
                type="button"
                data-testid="stat-idle-info-btn"
                onClick={() => setShowIdleInfo((prev) => !prev)}
                aria-expanded={showIdleInfo}
                aria-label="Penjelasan Rp/jam termasuk jeda"
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 bg-[#1A1A1A] text-zinc-300 hover:border-[#C6FF4A]/50 hover:text-[#C6FF4A]"
              >
                <Info className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
            <p
              data-testid="stat-rp-jeda"
              className="font-mono-num mt-1 text-2xl font-black text-zinc-100"
            >
              {hasSufficientData && summary.rpPerJamTermasukJeda > 0
                ? `${formatRupiah(summary.rpPerJamTermasukJeda)}/jam`
                : '—'}
            </p>
            <p
              data-testid="stat-idle-info-text"
              className={`mt-1 text-[11px] leading-relaxed ${
                showIdleInfo ? 'text-[#C6FF4A]' : 'text-zinc-400'
              }`}
            >
              {showIdleInfo
                ? 'Lebih realistis karena memasukkan waktu menunggu order di antara jam diterima pertama dan jam selesai terakhir tiap hari.'
                : 'Termasuk waktu tunggu antar-order (ketuk ikon info).'}
            </p>
          </div>
        </div>

        {summary.tripsWithoutDurationCount > 0 && (
          <p
            data-testid="stat-no-duration-note"
            className="mt-3 rounded-xl border border-white/[0.06] bg-[#111111] px-3.5 py-2 text-[11px] text-zinc-400"
          >
            Catatan: <strong className="text-zinc-200">{summary.tripsWithoutDurationCount} trip</strong>{' '}
            dari Riwayat tidak memiliki rincian durasi, sehingga ikut dihitung di pendapatan dan jumlah
            trip, namun tidak masuk hitungan Rp/jam.
          </p>
        )}
      </section>

      {/* Low Data Guard (< 5 durationed trips) */}
      {!hasSufficientData ? (
        <section
          data-testid="statistik-low-data-banner"
          className="rounded-3xl border border-amber-400/30 bg-[#1A1A1A] p-6 text-center"
        >
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-amber-400/30 bg-amber-400/10 text-amber-300">
            <Clock className="h-6 w-6" aria-hidden="true" />
          </div>
          <h3 className="mt-4 font-display text-lg font-extrabold text-white">
            Impor lebih banyak Rincian Pesanan agar statistik akurat
          </h3>
          <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-zinc-400">
            Baru ada <strong className="text-white">{summary.tripsWithDurationCount}</strong> dari
            minimal 5 trip berdurasi pada periode ini. Angka rata-rata per resto, per jam, dan
            temuan otomatis disembunyikan agar tidak menyesatkan.
          </p>
          <button
            type="button"
            data-testid="statistik-import-shortcut-btn"
            onClick={handleShortcutImport}
            className="mt-5 inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-[#C6FF4A] px-6 py-3 text-xs font-black uppercase tracking-wider text-[#111111] transition hover:brightness-95 active:scale-[0.98]"
          >
            <Camera className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Impor Screenshot</span>
          </button>
        </section>
      ) : (
        <>
          {/* Temuan Otomatis (max 4, >= 3 trips each) */}
          {insights.length > 0 && (
            <section
              aria-labelledby="statistik-insights-heading"
              data-testid="statistik-insights-section"
              className="rounded-3xl border border-[#C6FF4A]/30 bg-[#1A1A1A] p-5 sm:p-6"
            >
              <div className="flex items-center gap-2.5">
                <Sparkles className="h-4 w-4 text-[#C6FF4A]" aria-hidden="true" />
                <h3
                  id="statistik-insights-heading"
                  className="text-xs font-extrabold uppercase tracking-widest text-[#C6FF4A]"
                >
                  TEMUAN OTOMATIS
                </h3>
              </div>

              <ul className="mt-3 space-y-2">
                {insights.map((line, idx) => (
                  <li
                    key={idx}
                    className="rounded-2xl border border-white/[0.06] bg-[#111111] px-4 py-2.5 text-xs font-medium leading-relaxed text-zinc-100"
                  >
                    {line}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Bar Charts: Per 2-Jam & Per Hari (Sen-Min) */}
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
              subtitle="Performa per hari dalam seminggu sesuai batas BAGUS & EMAS."
              buckets={weekdayBuckets}
              settings={settings}
              testId="statistik-weekday-chart"
            />
          </div>

          {/* Per Resto (min 2 trips) + Gabungan vs Tunggal */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <section
              aria-labelledby="statistik-resto-heading"
              data-testid="statistik-per-resto-section"
              className="rounded-3xl border border-white/[0.08] bg-[#1A1A1A] p-5 lg:col-span-7"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Store className="h-4 w-4 text-[#C6FF4A]" aria-hidden="true" />
                  <h3
                    id="statistik-resto-heading"
                    className="text-xs font-extrabold uppercase tracking-widest text-[#C6FF4A]"
                  >
                    PER RESTO (MIN. 2 TRIP)
                  </h3>
                </div>
                <span className="font-mono-num text-[11px] font-bold text-zinc-400">
                  {perResto.length} resto
                </span>
              </div>

              {perResto.length === 0 ? (
                <p className="mt-4 rounded-2xl border border-white/[0.06] bg-[#111111] p-4 text-xs text-zinc-400">
                  Belum ada resto yang memiliki minimal 2 trip berdurasi pada periode ini.
                </p>
              ) : (
                <div className="mt-3.5 space-y-2.5">
                  {perResto.map((item) => (
                    <div
                      key={item.key}
                      data-testid={`resto-stat-row-${item.key}`}
                      className="rounded-2xl border border-white/[0.06] bg-[#111111] p-3.5"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="truncate text-sm font-extrabold text-white">
                              {item.restoName}
                            </p>
                            {item.isSeringLama && (
                              <span
                                data-testid="resto-sering-lama-tag"
                                className="rounded-md border border-rose-500/40 bg-rose-500/20 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-rose-300"
                              >
                                SERING LAMA
                              </span>
                            )}
                          </div>
                          <p className="font-mono-num mt-1 text-[11px] text-zinc-400">
                            {item.tripCount} trip · Tunggu {item.avgWaitMin} mnt · Menuju{' '}
                            {item.avgPickupMin} mnt
                          </p>
                        </div>

                        <div className="shrink-0 text-right">
                          <p className="font-mono-num text-sm font-black text-white">
                            {formatRupiah(item.avgRpPerJam)}/jam
                          </p>
                          <span
                            className={`mt-1 inline-block rounded-md border px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${getLabelBadgeStyle(
                              item.dominantLabel
                            )}`}
                          >
                            {item.dominantLabel}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Right Column: Gabungan vs Tunggal + Akurasi Penilaian */}
            <div className="space-y-5 lg:col-span-5">
              {/* Gabungan vs Tunggal */}
              <section
                aria-labelledby="statistik-gvt-heading"
                data-testid="statistik-gabungan-vs-tunggal"
                className="rounded-3xl border border-white/[0.08] bg-[#1A1A1A] p-5"
              >
                <div className="flex items-center gap-2">
                  <Layers className="h-4 w-4 text-[#C6FF4A]" aria-hidden="true" />
                  <h3
                    id="statistik-gvt-heading"
                    className="text-xs font-extrabold uppercase tracking-widest text-[#C6FF4A]"
                  >
                    GABUNGAN VS TUNGGAL
                  </h3>
                </div>

                <div className="mt-3.5 grid grid-cols-2 gap-2.5">
                  {[
                    {
                      key: 'gabungan',
                      title: 'Gabungan',
                      accentClass: 'text-sky-300',
                      data: gabunganVsTunggal.gabungan,
                    },
                    {
                      key: 'tunggal',
                      title: 'Tunggal',
                      accentClass: 'text-[#C6FF4A]',
                      data: gabunganVsTunggal.tunggal,
                    },
                  ].map((col) => (
                    <div
                      key={col.key}
                      data-testid={`stat-col-${col.key}`}
                      className="rounded-2xl border border-white/[0.06] bg-[#111111] p-3.5"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <p className={`text-xs font-extrabold uppercase ${col.accentClass}`}>
                          {col.title}
                        </p>
                        <span className="font-mono-num text-[10px] font-bold text-zinc-500">
                          {col.data.tripCount} trip
                        </span>
                      </div>

                      <div className="mt-3 space-y-2 text-xs">
                        <div>
                          <p className="text-[10px] font-bold uppercase text-zinc-500">
                            Rp/JAM
                          </p>
                          <p className="font-mono-num font-extrabold text-white">
                            {col.data.tripCount > 0
                              ? `${formatRupiah(col.data.avgRpPerJam)}/jam`
                              : '—'}
                          </p>
                        </div>

                        <div>
                          <p className="text-[10px] font-bold uppercase text-zinc-500">
                            RATA DURASI
                          </p>
                          <p className="font-mono-num font-bold text-zinc-200">
                            {col.data.tripCount > 0
                              ? `${col.data.avgDurasiMenit} mnt`
                              : '—'}
                          </p>
                        </div>

                        <div>
                          <p className="text-[10px] font-bold uppercase text-zinc-500">
                            RATA TARIF/TRIP
                          </p>
                          <p className="font-mono-num font-bold text-zinc-200">
                            {col.data.tripCount > 0
                              ? formatRupiah(col.data.avgIncomePerTrip)
                              : '—'}
                          </p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* Akurasi Penilaian */}
              <section
                aria-labelledby="statistik-accuracy-heading"
                data-testid="statistik-accuracy-section"
                className="rounded-3xl border border-white/[0.08] bg-[#1A1A1A] p-5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Target className="h-4 w-4 text-[#C6FF4A]" aria-hidden="true" />
                    <h3
                      id="statistik-accuracy-heading"
                      className="text-xs font-extrabold uppercase tracking-widest text-[#C6FF4A]"
                    >
                      AKURASI PENILAIAN
                    </h3>
                  </div>
                  <span className="font-mono-num text-[11px] font-bold text-zinc-400">
                    {evaluationAccuracy.totalEvaluations} popup
                  </span>
                </div>

                {evaluationAccuracy.totalEvaluations === 0 ? (
                  <p className="mt-3.5 rounded-2xl border border-white/[0.06] bg-[#111111] p-4 text-xs text-zinc-400">
                    Belum ada riwayat Nilai Order pada periode ini.
                  </p>
                ) : (
                  <div className="mt-3.5 space-y-3">
                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="rounded-2xl border border-white/[0.06] bg-[#111111] p-3">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                          SELISIH RATA-RATA
                        </p>
                        <p
                          data-testid="accuracy-avg-diff"
                          className="font-mono-num mt-1 text-lg font-black text-white"
                        >
                          {evaluationAccuracy.matchedCount > 0
                            ? `${evaluationAccuracy.avgAbsDiffMenit} mnt`
                            : '—'}
                        </p>
                        <p className="text-[10px] text-zinc-500">
                          {evaluationAccuracy.matchedCount > 0
                            ? `${evaluationAccuracy.matchedCount} cocok Rincian`
                            : 'Belum ada durasi aktual'}
                        </p>
                      </div>

                      <div className="rounded-2xl border border-white/[0.06] bg-[#111111] p-3">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                          MELESET &le; 5 MNT
                        </p>
                        <p
                          data-testid="accuracy-within-5m"
                          className="font-mono-num mt-1 text-lg font-black text-[#C6FF4A]"
                        >
                          {evaluationAccuracy.matchedCount > 0
                            ? `${evaluationAccuracy.within5MinPercent}%`
                            : '—'}
                        </p>
                        <p className="text-[10px] text-zinc-500">
                          {evaluationAccuracy.matchedCount > 0
                            ? `${evaluationAccuracy.within5MinCount}/${evaluationAccuracy.matchedCount} akurat`
                            : 'Impor Rincian untuk bandingkan'}
                        </p>
                      </div>
                    </div>

                    {/* Label Distribution + % AMBIL */}
                    <div className="space-y-2 rounded-2xl border border-white/[0.06] bg-[#111111] p-3.5">
                      <p className="text-[10px] font-extrabold uppercase tracking-wider text-zinc-400">
                        DISTRIBUSI PENILAIAN &amp; % AMBIL
                      </p>
                      {evaluationAccuracy.labelDistribution.map((row) => (
                        <div
                          key={row.label}
                          data-testid={`accuracy-dist-${row.label.toLowerCase()}`}
                          className="flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="flex items-center gap-2">
                            <span
                              className={`inline-block w-16 rounded-md border px-2 py-0.5 text-center text-[10px] font-extrabold uppercase tracking-wider ${getLabelBadgeStyle(
                                row.label
                              )}`}
                            >
                              {row.label}
                            </span>
                            <span className="font-mono-num font-bold text-white">
                              {row.count}
                            </span>
                          </div>
                          <span className="font-mono-num text-[11px] font-semibold text-zinc-300">
                            {row.count > 0
                              ? `${row.ambilPercent}% AMBIL (${row.ambilCount}/${row.count})`
                              : '0% AMBIL'}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
