import React, { useId, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import {
  ArrowRight,
  BarChart2,
  BarChart3,
  Camera,
  DatabaseBackup,
  History,
  MessageSquare,
  Radar,
  Settings,
  Sparkles,
  Wallet,
  Wrench,
} from 'lucide-react';
import type {
  AppSettings,
  DailyFinance,
  OrderLog,
  PopupEvaluationRecord,
  TabId,
} from '../types/field';
import { formatRupiah } from '../utils/fieldLogic';
import {
  computeHomeDashboardStats,
  type HourlyIncomePoint,
} from '../utils/homeDashboardLogic';
import { formatShortRupiahAxis } from '../utils/weeklyTrendLogic';

interface BerandaTabProps {
  orders: OrderLog[];
  popupEvaluations: PopupEvaluationRecord[];
  finance: DailyFinance;
  settings: AppSettings;
  todayDateKey: string;
  currentHourWib: number;
  hasGeminiApiKey: boolean;
  backupReminder: { show: boolean; daysSinceBackup: number | null };
  onNavigate: (tab: TabId) => void;
  onImportScreenshots: (files: FileList) => void;
  onEvaluatePopupOrder: (file: File) => void;
  onMissingGeminiKey: () => void;
}

const CHART_W = 540;
const CHART_H = 164;
const MARGIN = { top: 16, right: 14, bottom: 26, left: 50 };
const INNER_W = CHART_W - MARGIN.left - MARGIN.right;
const INNER_H = CHART_H - MARGIN.top - MARGIN.bottom;

export const BerandaTab: React.FC<BerandaTabProps> = ({
  orders,
  popupEvaluations,
  finance,
  settings,
  todayDateKey,
  currentHourWib,
  hasGeminiApiKey,
  backupReminder,
  onNavigate,
  onImportScreenshots,
  onEvaluatePopupOrder,
  onMissingGeminiKey,
}) => {
  const gradientId = useId();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const popupFileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedHour, setSelectedHour] = useState<number | null>(null);

  const handleImportButtonClick = () => {
    if (!hasGeminiApiKey) {
      onMissingGeminiKey();
      return;
    }
    fileInputRef.current?.click();
  };

  const handleNilaiOrderClick = () => {
    if (!hasGeminiApiKey) {
      onMissingGeminiKey();
      return;
    }
    popupFileInputRef.current?.click();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      onImportScreenshots(files);
    }
    e.target.value = '';
  };

  const handlePopupFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onEvaluatePopupOrder(file);
    }
    e.target.value = '';
  };

  const dashboard = useMemo(
    () =>
      computeHomeDashboardStats({
        orders,
        popupEvaluations,
        finance,
        settings,
        todayDateKey,
        currentHourWib,
      }),
    [orders, popupEvaluations, finance, settings, todayDateKey, currentHourWib]
  );

  // Circular SVG Ring Geometry
  const ringSize = 96;
  const strokeWidth = 9;
  const radius = (ringSize - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset =
    circumference - (dashboard.progressPercent / 100) * circumference;

  // Hourly Income Line Chart Geometry (D3 scales + SVG path)
  const chart = useMemo(() => {
    const series = dashboard.hourlySeries;
    const maxHourIncome = d3.max(series, (d) => d.incomeRp) ?? 0;
    const yMax = Math.max(50000, Math.ceil((maxHourIncome * 1.2) / 10000) * 10000);

    const xScale = d3
      .scalePoint<number>()
      .domain(series.map((d) => d.hour))
      .range([0, INNER_W])
      .padding(0.25);

    const yScale = d3.scaleLinear().domain([0, yMax]).nice(3).range([INNER_H, 0]);
    const yTicks = yScale.ticks(3);

    const lineGen = d3
      .line<HourlyIncomePoint>()
      .x((d) => xScale(d.hour) ?? 0)
      .y((d) => yScale(d.incomeRp))
      .curve(d3.curveMonotoneX);

    const areaGen = d3
      .area<HourlyIncomePoint>()
      .x((d) => xScale(d.hour) ?? 0)
      .y0(INNER_H)
      .y1((d) => yScale(d.incomeRp))
      .curve(d3.curveMonotoneX);

    const points = series.map((pt) => ({
      point: pt,
      cx: xScale(pt.hour) ?? 0,
      cy: yScale(pt.incomeRp),
    }));

    return {
      yTicks,
      yScale,
      linePath: lineGen(series) ?? '',
      areaPath: areaGen(series) ?? '',
      points,
      hasHourlyValues: maxHourIncome > 0,
    };
  }, [dashboard.hourlySeries]);

  const activeHourPoint =
    selectedHour !== null
      ? dashboard.hourlySeries.find((p) => p.hour === selectedHour) ?? null
      : null;

  const MENU_GRID_ITEMS: Array<{
    id: TabId;
    title: string;
    subtitle: string;
    icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
    accent?: boolean;
    fullWidth?: boolean;
  }> = [
    {
      id: 'histori',
      title: 'Histori',
      subtitle: 'Daftar trip & durasi',
      icon: History,
    },
    {
      id: 'statistik',
      title: 'Statistik',
      subtitle: 'Performa & evaluasi',
      icon: BarChart2,
    },
    {
      id: 'radar',
      title: 'Cari Area',
      subtitle: 'Radar spot & peta OSM',
      icon: Radar,
      accent: true,
    },
    {
      id: 'pengaturan',
      title: 'Pengaturan',
      subtitle: 'BBM, target & poin',
      icon: Settings,
    },
    {
      id: 'chat',
      title: 'Chat Asisten',
      subtitle: 'Tanya resto untung, jam gacor & target hari ini',
      icon: MessageSquare,
      accent: true,
      fullWidth: true,
    },
  ];

  return (
    <div className="space-y-5 lg:grid lg:grid-cols-12 lg:items-start lg:gap-5 lg:space-y-0">
      {/* Left / Main Column: Hero Pendapatan Card + Stat Row */}
      <div className="space-y-5 lg:col-span-7">
        {/* PENDAPATAN HARI INI Card */}
        <section
          aria-labelledby="today-income-heading"
          data-testid="today-income-card"
          className="rounded-3xl border border-white/[0.08] bg-[#1A1A1A] p-5 sm:p-6"
        >
          <div className="flex items-center justify-between gap-3">
            <h2
              id="today-income-heading"
              className="text-xs font-extrabold uppercase tracking-widest text-[#C6FF4A]"
            >
              PENDAPATAN HARI INI
            </h2>
            <span className="font-mono-num text-[11px] font-bold uppercase tracking-wider text-zinc-400">
              {dashboard.orderCount} ORDER HARI INI
            </span>
          </div>

          {/* Total Rp + Remaining + Circular Progress Ring */}
          <div className="mt-4 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p
                data-testid="beranda-today-income-rp"
                className="font-mono-num text-3xl font-extrabold tracking-tight text-white sm:text-4xl"
              >
                {formatRupiah(dashboard.todayIncomeRp)}
              </p>

              <div className="mt-2.5 space-y-1">
                <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  SISA KE TARGET{' '}
                  <span
                    data-testid="beranda-remaining-rp"
                    className="font-mono-num normal-case text-white"
                  >
                    {formatRupiah(dashboard.remainingRp)}
                  </span>
                </p>
                <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                  TARGET HARIAN{' '}
                  <span
                    data-testid="beranda-target-rp"
                    className="font-mono-num normal-case text-zinc-300"
                  >
                    {formatRupiah(dashboard.targetRp)}
                  </span>
                </p>
              </div>
            </div>

            {/* Target Progress Ring */}
            <div
              className="relative flex shrink-0 items-center justify-center"
              style={{ width: ringSize, height: ringSize }}
              aria-label={`Progres target hari ini ${dashboard.progressPercent}%`}
              data-testid="beranda-progress-ring"
            >
              <svg
                width={ringSize}
                height={ringSize}
                viewBox={`0 0 ${ringSize} ${ringSize}`}
                className="-rotate-90"
              >
                <circle
                  cx={ringSize / 2}
                  cy={ringSize / 2}
                  r={radius}
                  fill="none"
                  stroke="#2B2B2B"
                  strokeWidth={strokeWidth}
                />
                <circle
                  cx={ringSize / 2}
                  cy={ringSize / 2}
                  r={radius}
                  fill="none"
                  stroke="#C6FF4A"
                  strokeWidth={strokeWidth}
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={strokeDashoffset}
                  className="transition-all duration-300"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span
                  data-testid="beranda-progress-percent"
                  className="font-mono-num text-base font-extrabold text-white"
                >
                  {dashboard.progressPercent}%
                </span>
                <span className="text-[9px] font-bold uppercase tracking-wider text-zinc-400">
                  TARGET
                </span>
              </div>
            </div>
          </div>

          {/* Hourly Income Line Chart Today */}
          <div className="mt-5 rounded-2xl border border-white/[0.06] bg-[#111111] p-3 sm:p-4">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 sm:text-[11px]">
                PENDAPATAN PER JAM HARI INI
              </span>
              {activeHourPoint ? (
                <span className="font-mono-num whitespace-nowrap text-[10px] font-bold text-[#C6FF4A] sm:text-[11px]">
                  {activeHourPoint.label} · {formatRupiah(activeHourPoint.incomeRp)} ({activeHourPoint.orderCount})
                </span>
              ) : (
                <span className="whitespace-nowrap text-[10px] font-semibold text-zinc-500 sm:text-[11px]">
                  Ketuk titik jam
                </span>
              )}
            </div>

            <svg
              data-testid="beranda-hourly-line-chart"
              viewBox={`0 0 ${CHART_W} ${CHART_H}`}
              role="img"
              aria-label="Grafik garis pendapatan per jam hari ini"
              className="block h-auto w-full select-none"
            >
              <defs>
                <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#C6FF4A" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="#C6FF4A" stopOpacity="0.01" />
                </linearGradient>
              </defs>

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
                        stroke={tick === 0 ? '#333333' : '#242424'}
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

                <path
                  d={chart.areaPath}
                  fill={`url(#${gradientId})`}
                  pointerEvents="none"
                />

                <path
                  d={chart.linePath}
                  fill="none"
                  stroke="#C6FF4A"
                  strokeWidth={2.5}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  pointerEvents="none"
                />

                {chart.points.map(({ point, cx, cy }) => {
                  const isSelected = selectedHour === point.hour;
                  const showXLabel = point.hour % 4 === 2 || point.hour === 6 || point.hour === 22;

                  return (
                    <g
                      key={point.hour}
                      role="button"
                      tabIndex={0}
                      onClick={() => setSelectedHour(isSelected ? null : point.hour)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedHour(isSelected ? null : point.hour);
                        }
                      }}
                      aria-label={`Jam ${point.label}: ${formatRupiah(point.incomeRp)}`}
                      className="cursor-pointer outline-none focus:outline-none"
                    >
                      <rect
                        x={cx - 12}
                        y={0}
                        width={24}
                        height={INNER_H + 22}
                        fill="transparent"
                      />

                      {isSelected && (
                        <circle
                          cx={cx}
                          cy={cy}
                          r={8}
                          fill="none"
                          stroke="#C6FF4A"
                          strokeWidth={1.5}
                          strokeOpacity={0.6}
                          pointerEvents="none"
                        />
                      )}

                      {(point.incomeRp > 0 || isSelected) && (
                        <circle
                          cx={cx}
                          cy={cy}
                          r={isSelected ? 4.5 : 3.5}
                          fill="#C6FF4A"
                          stroke="#111111"
                          strokeWidth={1.5}
                          pointerEvents="none"
                        />
                      )}

                      {showXLabel && (
                        <text
                          x={cx}
                          y={INNER_H + 16}
                          textAnchor="middle"
                          className={`font-mono-num text-[10px] font-semibold ${
                            isSelected ? 'fill-[#C6FF4A]' : 'fill-zinc-500'
                          }`}
                        >
                          {String(point.hour).padStart(2, '0')}
                        </text>
                      )}
                    </g>
                  );
                })}
              </g>
            </svg>

            {!chart.hasHourlyValues && (
              <p className="mt-1 text-center text-[11px] font-medium text-zinc-500">
                Catat order atau isi pendapatan hari ini untuk menampilkan kurva per jam.
              </p>
            )}
          </div>
        </section>

        {/* Stat Row: EMAS, BAGUS, DITERIMA, ORDER */}
        <section aria-label="Ringkasan kualitas order hari ini">
          <div className="grid grid-cols-4 gap-2 sm:gap-3">
            <div className="rounded-3xl border border-[#C6FF4A]/30 bg-[#1A1A1A] px-2 py-3.5 text-center sm:p-4">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#C6FF4A] sm:text-[11px]">
                EMAS
              </p>
              <p
                data-testid="stat-emas"
                className="font-mono-num mt-1 text-xl font-extrabold text-white sm:text-2xl"
              >
                {dashboard.stats.emas}
              </p>
            </div>

            <div className="rounded-3xl border border-white/[0.08] bg-[#1A1A1A] px-2 py-3.5 text-center sm:p-4">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-sky-400 sm:text-[11px]">
                BAGUS
              </p>
              <p
                data-testid="stat-bagus"
                className="font-mono-num mt-1 text-xl font-extrabold text-white sm:text-2xl"
              >
                {dashboard.stats.bagus}
              </p>
            </div>

            <div className="rounded-3xl border border-white/[0.08] bg-[#1A1A1A] px-2 py-3.5 text-center sm:p-4">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-zinc-400 sm:text-[11px]">
                DITERIMA
              </p>
              <p
                data-testid="stat-diterima"
                className="font-mono-num mt-1 text-xl font-extrabold text-white sm:text-2xl"
              >
                {dashboard.stats.diterima}
              </p>
            </div>

            <div className="rounded-3xl border border-white/[0.08] bg-[#1A1A1A] px-2 py-3.5 text-center sm:p-4">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-zinc-400 sm:text-[11px]">
                ORDER
              </p>
              <p
                data-testid="stat-order"
                className="font-mono-num mt-1 text-xl font-extrabold text-white sm:text-2xl"
              >
                {dashboard.stats.order}
              </p>
            </div>
          </div>
        </section>

        {backupReminder.show && (
          <div
            role="note"
            data-testid="beranda-backup-reminder"
            className="flex items-center justify-between gap-3 rounded-2xl border border-amber-400/30 bg-[#1A1A1A] px-4 py-2.5"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <DatabaseBackup
                className="h-4 w-4 shrink-0 text-amber-300"
                aria-hidden="true"
              />
              <p className="text-xs font-medium text-zinc-300">
                {backupReminder.daysSinceBackup !== null
                  ? `Sudah ${backupReminder.daysSinceBackup} hari sejak cadangan terakhir.`
                  : 'Sudah lebih dari 7 hari sejak cadangan terakhir.'}
              </p>
            </div>
            <button
              type="button"
              data-testid="beranda-backup-link"
              onClick={() => onNavigate('pengaturan')}
              className="shrink-0 rounded-xl border border-amber-400/40 bg-amber-400/15 px-3 py-1.5 text-[11px] font-extrabold uppercase tracking-wider text-amber-300 transition hover:bg-amber-400/25"
            >
              Cadangkan
            </button>
          </div>
        )}
      </div>

      {/* Right Column: Nilai Order + Impor Screenshot + Menu Grid + Existing Field Tools */}
      <div className="space-y-5 lg:col-span-5">
        {/* Big CTA Pair: Nilai Order + Impor Screenshot */}
        <section aria-label="Nilai order baru dan impor screenshot ShopeeFood">
          <input
            ref={popupFileInputRef}
            type="file"
            accept="image/*"
            data-testid="nilai-order-file-input"
            onChange={handlePopupFileChange}
            className="sr-only"
            aria-label="Pilih 1 screenshot popup order baru"
          />
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            data-testid="screenshot-file-input"
            onChange={handleFileChange}
            className="sr-only"
            aria-label="Pilih screenshot Rincian atau Riwayat ShopeeFood"
          />

          <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
            <button
              type="button"
              data-testid="beranda-nilai-order-btn"
              onClick={handleNilaiOrderClick}
              className="flex min-h-[84px] flex-col items-start justify-between rounded-3xl bg-[#C6FF4A] p-4 text-left text-[#111111] shadow-lg transition hover:brightness-95 active:scale-[0.98]"
            >
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-[#111111] text-[#C6FF4A]">
                <Sparkles className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="mt-2.5 w-full">
                <p className="text-xs font-black uppercase tracking-wider sm:text-sm">
                  Nilai Order
                </p>
                <p className="mt-0.5 text-[11px] font-semibold leading-tight text-[#111111]/75">
                  Cek cepat popup order baru
                </p>
              </div>
            </button>

            <button
              type="button"
              data-testid="beranda-import-screenshot-btn"
              onClick={handleImportButtonClick}
              className="flex min-h-[84px] flex-col items-start justify-between rounded-3xl border border-[#C6FF4A]/45 bg-[#1A1A1A] p-4 text-left text-white shadow-lg transition hover:border-[#C6FF4A] hover:bg-[#202418] active:scale-[0.98]"
            >
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-[#C6FF4A]/15 text-[#C6FF4A] border border-[#C6FF4A]/30">
                <Camera className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="mt-2.5 w-full">
                <p className="text-xs font-black uppercase tracking-wider sm:text-sm">
                  Impor Screenshot
                </p>
                <p className="mt-0.5 text-[11px] font-medium leading-tight text-zinc-400">
                  Hingga 6 Rincian / Riwayat
                </p>
              </div>
            </button>
          </div>
        </section>

        {/* Menu Grid: Histori, Statistik, Cari Area, Pengaturan */}
        <section aria-labelledby="menu-grid-heading">
          <div className="mb-3 flex items-center justify-between px-1">
            <h2
              id="menu-grid-heading"
              className="text-xs font-extrabold uppercase tracking-widest text-zinc-400"
            >
              MENU UTAMA
            </h2>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {MENU_GRID_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-testid={`menu-grid-${item.id}`}
                  onClick={() => onNavigate(item.id)}
                  className={`group flex ${
                    item.fullWidth
                      ? 'col-span-2 min-h-[82px] flex-row items-center gap-3.5'
                      : 'min-h-[112px] flex-col items-start justify-between'
                  } rounded-3xl border p-4 text-left transition-all duration-200 active:scale-[0.98] ${
                    item.accent
                      ? 'border-[#C6FF4A]/40 bg-[#1A1A1A] hover:border-[#C6FF4A] hover:bg-[#202418]'
                      : 'border-white/[0.08] bg-[#1A1A1A] hover:border-white/20 hover:bg-[#222222]'
                  }`}
                >
                  <span
                    className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${
                      item.accent
                        ? 'bg-[#C6FF4A] text-[#111111]'
                        : 'bg-[#111111] text-[#C6FF4A] border border-white/10'
                    }`}
                  >
                    <Icon className="h-5 w-5" aria-hidden={true} />
                  </span>

                  <div className={item.fullWidth ? 'min-w-0 flex-1' : 'mt-3 w-full'}>
                    <p className="text-sm font-extrabold uppercase tracking-wide text-white">
                      {item.title}
                    </p>
                    <p className="mt-0.5 text-xs font-medium text-zinc-400">
                      {item.subtitle}
                    </p>
                  </div>

                  {item.fullWidth && (
                    <ArrowRight className="h-4 w-4 shrink-0 text-[#C6FF4A]" aria-hidden="true" />
                  )}
                </button>
              );
            })}
          </div>
        </section>

        {/* Existing Tools Preserved & Reachable 1-Tap from Beranda */}
        <section
          aria-labelledby="field-tools-heading"
          className="rounded-3xl border border-white/[0.08] bg-[#1A1A1A] p-4 sm:p-5"
        >
          <h2
            id="field-tools-heading"
            className="text-xs font-extrabold uppercase tracking-widest text-zinc-400"
          >
            PENCATAT &amp; KALKULATOR LAPANGAN
          </h2>

          <div className="mt-3 space-y-2.5">
            <button
              type="button"
              data-testid="beranda-link-pola"
              onClick={() => onNavigate('pola')}
              className="flex min-h-[60px] w-full items-center justify-between gap-3 rounded-2xl border border-white/[0.07] bg-[#111111] px-4 py-3 text-left transition hover:border-[#C6FF4A]/50 active:scale-[0.99]"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#C6FF4A]/15 text-[#C6FF4A]">
                  <BarChart3 className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-white">
                    Pencatat &amp; Pola Order
                  </p>
                  <p className="text-xs leading-snug text-zinc-400">
                    Riwayat order, heatmap intensitas &amp; jam ramai mingguan
                  </p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 shrink-0 text-zinc-500" aria-hidden="true" />
            </button>

            <button
              type="button"
              data-testid="beranda-link-dompet"
              onClick={() => onNavigate('dompet')}
              className="flex min-h-[60px] w-full items-center justify-between gap-3 rounded-2xl border border-white/[0.07] bg-[#111111] px-4 py-3 text-left transition hover:border-[#C6FF4A]/50 active:scale-[0.99]"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#C6FF4A]/15 text-[#C6FF4A]">
                  <Wallet className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-white">
                    Dompet &amp; Kalkulator BBM
                  </p>
                  <p className="text-xs leading-snug text-zinc-400">
                    Laba bersih, insentif kemarin, cek cuan/boncos &amp; tren 7 hari
                  </p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 shrink-0 text-zinc-500" aria-hidden="true" />
            </button>

            <button
              type="button"
              data-testid="beranda-link-utilitas"
              onClick={() => onNavigate('utilitas')}
              className="flex min-h-[60px] w-full items-center justify-between gap-3 rounded-2xl border border-white/[0.07] bg-[#111111] px-4 py-3 text-left transition hover:border-[#C6FF4A]/50 active:scale-[0.99]"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 text-zinc-200">
                  <Wrench className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-white">
                    Utilitas &amp; Ekspor CSV
                  </p>
                  <p className="text-xs leading-snug text-zinc-400">
                    Pintasan SPBU, catatan resto, ekspor CSV &amp; reset harian
                  </p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 shrink-0 text-zinc-500" aria-hidden="true" />
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};
