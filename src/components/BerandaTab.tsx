import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import {
  AlertTriangle,
  ArrowRight,
  BarChart2,
  BarChart3,
  Camera,
  Clock,
  DatabaseBackup,
  Gauge,
  History,
  MessageSquare,
  Play,
  Radar,
  Settings,
  Sparkles,
  Square,
  Wallet,
  Wrench,
  X,
} from 'lucide-react';
import { THEME_COLORS } from '../theme/tokens';
import type {
  AppSettings,
  DailyFinance,
  ManualOnBidDayOverride,
  OnBidSession,
  OrderLog,
  PopupEvaluationRecord,
  TabId,
} from '../types/field';
import { formatRupiah, getWibClockContext } from '../utils/fieldLogic';
import {
  computeHomeDashboardStats,
  type HourlyIncomePoint,
} from '../utils/homeDashboardLogic';
import { getLabelDisplayName } from '../utils/labelConfig';
import {
  computeDailyPaceStats,
  findActiveOnBidSession,
  isOnBidSessionOver12Hours,
  type PaceStatus,
} from '../utils/targetAndOnBidLogic';
import { formatShortRupiahAxis } from '../utils/weeklyTrendLogic';
import { Badge, type BadgeVariant } from './ui/Badge';
import { Button } from './ui/Button';
import { Card } from './ui/Card';
import { Input } from './ui/Input';

interface BerandaTabProps {
  orders: OrderLog[];
  popupEvaluations: PopupEvaluationRecord[];
  finance: DailyFinance;
  settings: AppSettings;
  onBidSessions: OnBidSession[];
  manualOnBidOverrides: ManualOnBidDayOverride[];
  overdueStopSession: OnBidSession | null;
  todayDateKey: string;
  currentHourWib: number;
  nowMs: number;
  backupReminder: { show: boolean; daysSinceBackup: number | null };
  onNavigate: (tab: TabId) => void;
  onImportScreenshots: (files: FileList) => void;
  onEvaluatePopupOrder: (file: File) => void;
  onStartOnBid: () => void;
  onStopOnBid: () => void;
  onConfirmOverdueStop: (clockHHMM: string) => void;
  onDismissOverdueModal: () => void;
}

function formatElapsedHMS(elapsedMs: number): string {
  const totalSec = Math.max(0, Math.floor(elapsedMs / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function getPaceStatusVariant(status: PaceStatus): BadgeVariant {
  if (status === 'Di atas jalur') return 'lime-soft';
  if (status === 'Di jalur') return 'amber';
  return 'danger';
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
  onBidSessions,
  manualOnBidOverrides,
  overdueStopSession,
  todayDateKey,
  currentHourWib,
  nowMs,
  backupReminder,
  onNavigate,
  onImportScreenshots,
  onEvaluatePopupOrder,
  onStartOnBid,
  onStopOnBid,
  onConfirmOverdueStop,
  onDismissOverdueModal,
}) => {
  const gradientId = useId();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const popupFileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedHour, setSelectedHour] = useState<number | null>(null);
  const [overdueStopTime, setOverdueStopTime] = useState<string>('21:00');

  useEffect(() => {
    if (!overdueStopSession) return;
    const fallbackEndMs = overdueStopSession.startedAt + 8 * 60 * 60 * 1000;
    setOverdueStopTime(getWibClockContext(new Date(fallbackEndMs)).shortTime);
  }, [overdueStopSession]);

  const handleImportButtonClick = () => {
    fileInputRef.current?.click();
  };

  const handleNilaiOrderClick = () => {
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

  const activeSession = useMemo(
    () => findActiveOnBidSession(onBidSessions),
    [onBidSessions]
  );
  const isOverdueActive = isOnBidSessionOver12Hours(activeSession, nowMs);

  const pace = useMemo(
    () =>
      computeDailyPaceStats({
        orders,
        finance,
        settings,
        onBidSessions,
        manualOnBidOverrides,
        todayDateKey,
        nowMs,
      }),
    [orders, finance, settings, onBidSessions, manualOnBidOverrides, todayDateKey, nowMs]
  );

  const ringSize = 96;
  const strokeWidth = 9;
  const radius = (ringSize - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset =
    circumference - (dashboard.progressPercent / 100) * circumference;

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
      fullWidth: true,
    },
  ];

  return (
    <div className="space-y-5 lg:grid lg:grid-cols-12 lg:items-start lg:gap-5 lg:space-y-0">
      {/* Left / Main Column */}
      <div className="space-y-5 lg:col-span-7">
        {/* On-Bid Control Bar */}
        <Card
          as="section"
          aria-label="Kontrol sesi On-Bid harian"
          data-testid="beranda-onbid-bar"
          padding="md"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span
                  className={`inline-block h-2.5 w-2.5 rounded-full ${
                    activeSession
                      ? isOverdueActive
                        ? 'bg-warn animate-pulse'
                        : 'bg-accent animate-pulse'
                      : 'bg-muted/50'
                  }`}
                  aria-hidden="true"
                />
                <p className="text-[11px] font-extrabold uppercase tracking-widest text-muted">
                  {activeSession ? 'SESI ON-BID AKTIF' : 'STATUS ON-BID HARI INI'}
                </p>
              </div>
              {activeSession ? (
                <div className="mt-1 flex flex-wrap items-baseline gap-2">
                  <span
                    data-testid="beranda-onbid-elapsed"
                    className="font-mono-num text-xl font-black text-ink"
                  >
                    {formatElapsedHMS(nowMs - activeSession.startedAt)}
                  </span>
                  <span className="font-mono-num text-xs font-medium text-muted">
                    mulai {getWibClockContext(new Date(activeSession.startedAt)).shortTime} WIB
                  </span>
                  {isOverdueActive && (
                    <Badge variant="amber">
                      &gt; 12 jam · konfirmasi jam selesai
                    </Badge>
                  )}
                </div>
              ) : (
                <p className="mt-1 font-mono-num text-sm font-bold text-ink">
                  Terpakai hari ini:{' '}
                  <span className="text-accent">{pace.onBidHoursUsed.toFixed(1)} jam</span>{' '}
                  {pace.isOnBidEstimate && (
                    <Badge variant="amber" className="ml-1">
                      perkiraan
                    </Badge>
                  )}
                </p>
              )}
            </div>

            {!activeSession ? (
              <Button
                variant="secondary"
                size="lg"
                data-testid="beranda-start-onbid-btn"
                onClick={onStartOnBid}
              >
                <Play className="h-4 w-4 fill-current text-accent" aria-hidden="true" />
                <span>MULAI ON-BID</span>
              </Button>
            ) : (
              <Button
                variant="danger"
                size="lg"
                data-testid="beranda-stop-onbid-btn"
                onClick={onStopOnBid}
              >
                <Square className="h-4 w-4 fill-current" aria-hidden="true" />
                <span>BERHENTI</span>
              </Button>
            )}
          </div>
        </Card>

        {/* Kartu Pace Harian */}
        <Card
          as="section"
          aria-labelledby="pace-harian-heading"
          data-testid="beranda-pace-harian-card"
          padding="md"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Gauge className="h-4 w-4 text-muted" aria-hidden="true" />
              <h2
                id="pace-harian-heading"
                className="text-xs font-extrabold uppercase tracking-widest text-muted"
              >
                KARTU PACE HARIAN
              </h2>
            </div>

            <Badge
              variant={getPaceStatusVariant(pace.paceStatus)}
              data-testid="pace-status-badge"
            >
              {pace.paceStatus}
            </Badge>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            <Card variant="inset" padding="sm">
              <p className="text-[10px] font-bold uppercase tracking-wider text-muted">
                KOTOR / TARGET KOTOR
              </p>
              <p
                data-testid="pace-gross-income"
                className="font-mono-num mt-1 text-sm font-black text-ink"
              >
                {formatRupiah(pace.grossIncomeToday)}
              </p>
              <p className="font-mono-num mt-0.5 text-[10px] text-muted">
                Sisa {formatRupiah(pace.remainingToGrossTarget)} ke{' '}
                {formatRupiah(pace.dailyGrossTarget)}
              </p>
            </Card>

            <Card variant="inset" padding="sm">
              <div className="flex items-center justify-between gap-1">
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted">
                  JAM ON-BID
                </p>
                {pace.isOnBidEstimate && (
                  <Badge variant="amber" data-testid="pace-onbid-estimate-badge">
                    perkiraan
                  </Badge>
                )}
                {pace.onBidSource === 'manual' && (
                  <Badge variant="neutral">manual</Badge>
                )}
              </div>
              <p
                data-testid="pace-onbid-hours"
                className="font-mono-num mt-1 text-sm font-black text-ink"
              >
                {pace.onBidHoursUsed.toFixed(1)} / {pace.targetOnBidHours} jam
              </p>
              <p className="font-mono-num mt-0.5 text-[10px] text-muted">
                Sisa {pace.remainingOnBidHours.toFixed(1)} jam
              </p>
            </Card>

            <Card variant="inset" padding="sm">
              <p className="text-[10px] font-bold uppercase tracking-wider text-muted">
                Rp/JAM ON-BID vs T
              </p>
              <p
                data-testid="pace-rp-per-jam"
                className="font-mono-num mt-1 text-sm font-black text-accent"
              >
                {pace.onBidHoursUsed > 0
                  ? `${formatRupiah(pace.currentRpPerOnBidHour)}/jam`
                  : '—'}
              </p>
              <p className="font-mono-num mt-0.5 text-[10px] text-muted">
                T: {formatRupiah(pace.targetRpPerHour)}/jam
              </p>
            </Card>

            <Card variant="inset" padding="sm">
              <p className="text-[10px] font-bold uppercase tracking-wider text-muted">
                BUTUH Rp/JAM SISA
              </p>
              <p
                data-testid="pace-required-rate"
                className="font-mono-num mt-1 text-sm font-black text-ink"
              >
                {pace.requiredRpPerRemainingHour === null
                  ? 'Sisa jam habis'
                  : pace.requiredRpPerRemainingHour === 0
                  ? 'Target tercapai'
                  : `${formatRupiah(pace.requiredRpPerRemainingHour)}/jam`}
              </p>
              <p className="mt-0.5 text-[10px] text-muted">Untuk sisa jam on-bid</p>
            </Card>

            <Card variant="inset" padding="sm">
              <p className="text-[10px] font-bold uppercase tracking-wider text-muted">
                PERKIRAAN SISA ORDER
              </p>
              <p
                data-testid="pace-est-orders"
                className="font-mono-num mt-1 text-sm font-black text-ink"
              >
                {pace.estimatedRemainingOrders} order
              </p>
              <p className="font-mono-num mt-0.5 text-[10px] text-muted">
                Rata {formatRupiah(pace.avgRevenuePerTrip30d)}/trip
                {pace.usedTripRevenueFallback ? ' (standar)' : ''}
              </p>
            </Card>

            <Card variant="inset" padding="sm">
              <p className="text-[10px] font-bold uppercase tracking-wider text-muted">
                ESTIMASI BERSIH HARI INI
              </p>
              <p
                data-testid="pace-est-net"
                className={`font-mono-num mt-1 text-sm font-black ${
                  pace.estimatedNetIncomeToday >= 0 ? 'text-accent' : 'text-danger'
                }`}
              >
                {formatRupiah(pace.estimatedNetIncomeToday)}
              </p>
              <p className="font-mono-num mt-0.5 text-[10px] text-muted">
                Potong bensin {formatRupiah(pace.dailyFuelCost)}
              </p>
            </Card>
          </div>
        </Card>

        {/* PENDAPATAN HARI INI Card */}
        <Card
          as="section"
          aria-labelledby="today-income-heading"
          data-testid="today-income-card"
          padding="lg"
        >
          <div className="flex items-center justify-between gap-3">
            <h2
              id="today-income-heading"
              className="text-xs font-extrabold uppercase tracking-widest text-muted"
            >
              PENDAPATAN HARI INI
            </h2>
            <span className="font-mono-num text-[11px] font-bold uppercase tracking-wider text-muted">
              {dashboard.orderCount} ORDER HARI INI
            </span>
          </div>

          <div className="mt-4 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p
                data-testid="beranda-today-income-rp"
                className="font-mono-num text-3xl font-extrabold tracking-tight text-ink sm:text-4xl"
              >
                {formatRupiah(dashboard.todayIncomeRp)}
              </p>

              <div className="mt-2.5 space-y-1">
                <p className="text-[11px] font-bold uppercase tracking-wider text-muted">
                  SISA KE TARGET{' '}
                  <span
                    data-testid="beranda-remaining-rp"
                    className="font-mono-num normal-case text-ink"
                  >
                    {formatRupiah(dashboard.remainingRp)}
                  </span>
                </p>
                <p className="text-[11px] font-bold uppercase tracking-wider text-muted">
                  TARGET HARIAN{' '}
                  <span
                    data-testid="beranda-target-rp"
                    className="font-mono-num normal-case text-ink"
                  >
                    {formatRupiah(dashboard.targetRp)}
                  </span>
                </p>
              </div>
            </div>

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
                  stroke={THEME_COLORS.border}
                  strokeWidth={strokeWidth}
                />
                <circle
                  cx={ringSize / 2}
                  cy={ringSize / 2}
                  r={radius}
                  fill="none"
                  stroke={THEME_COLORS.lime}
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
                  className="font-mono-num text-base font-extrabold text-ink"
                >
                  {dashboard.progressPercent}%
                </span>
                <span className="text-[9px] font-bold uppercase tracking-wider text-muted">
                  TARGET
                </span>
              </div>
            </div>
          </div>

          {/* Hourly Income Line Chart Today */}
          <Card variant="inset" padding="sm" className="mt-5">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-muted sm:text-[11px]">
                PENDAPATAN PER JAM HARI INI
              </span>
              {activeHourPoint ? (
                <span className="font-mono-num whitespace-nowrap text-[10px] font-bold text-accent sm:text-[11px]">
                  {activeHourPoint.label} · {formatRupiah(activeHourPoint.incomeRp)} ({activeHourPoint.orderCount})
                </span>
              ) : (
                <span className="whitespace-nowrap text-[10px] font-semibold text-muted sm:text-[11px]">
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
                  <stop offset="0%" stopColor={THEME_COLORS.lime} stopOpacity="0.28" />
                  <stop offset="100%" stopColor={THEME_COLORS.lime} stopOpacity="0.01" />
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

                <path
                  d={chart.areaPath}
                  fill={`url(#${gradientId})`}
                  pointerEvents="none"
                />

                <path
                  d={chart.linePath}
                  fill="none"
                  stroke={THEME_COLORS.lime}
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
                          stroke={THEME_COLORS.lime}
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
                          fill={THEME_COLORS.lime}
                          stroke={THEME_COLORS.bg}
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
                            isSelected ? 'fill-accent' : 'fill-muted'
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
              <p className="mt-1 text-center text-[11px] font-medium text-muted">
                Catat order atau isi pendapatan hari ini untuk menampilkan kurva per jam.
              </p>
            )}
          </Card>
        </Card>

        {/* Stat Row: CUAN!, STANDAR, DITERIMA, ORDER */}
        <section aria-label="Ringkasan kualitas order hari ini">
          <div className="grid grid-cols-4 gap-2 sm:gap-3">
            <Card variant="accent" padding="none" className="px-2 py-3.5 text-center sm:p-4">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-accent sm:text-[11px]">
                {getLabelDisplayName('CUAN', true)}
              </p>
              <p
                data-testid="stat-cuan"
                className="font-mono-num mt-1 text-xl font-extrabold text-ink sm:text-2xl"
              >
                {dashboard.stats.cuan}
              </p>
            </Card>

            <Card padding="none" className="border-warn/35 px-2 py-3.5 text-center sm:p-4">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-warn sm:text-[11px]">
                {getLabelDisplayName('STANDAR', true)}
              </p>
              <p
                data-testid="stat-standar"
                className="font-mono-num mt-1 text-xl font-extrabold text-ink sm:text-2xl"
              >
                {dashboard.stats.standar}
              </p>
            </Card>

            <Card padding="none" className="px-2 py-3.5 text-center sm:p-4">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-muted sm:text-[11px]">
                DITERIMA
              </p>
              <p
                data-testid="stat-diterima"
                className="font-mono-num mt-1 text-xl font-extrabold text-ink sm:text-2xl"
              >
                {dashboard.stats.diterima}
              </p>
            </Card>

            <Card padding="none" className="px-2 py-3.5 text-center sm:p-4">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-muted sm:text-[11px]">
                ORDER
              </p>
              <p
                data-testid="stat-order"
                className="font-mono-num mt-1 text-xl font-extrabold text-ink sm:text-2xl"
              >
                {dashboard.stats.order}
              </p>
            </Card>
          </div>
        </section>

        {backupReminder.show && (
          <Card
            role="note"
            data-testid="beranda-backup-reminder"
            padding="none"
            className="flex items-center justify-between gap-3 rounded-2xl border-warn/35 px-4 py-2.5"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <DatabaseBackup
                className="h-4 w-4 shrink-0 text-warn"
                aria-hidden="true"
              />
              <p className="text-xs font-medium text-ink">
                {backupReminder.daysSinceBackup !== null
                  ? `Sudah ${backupReminder.daysSinceBackup} hari sejak cadangan terakhir.`
                  : 'Sudah lebih dari 7 hari sejak cadangan terakhir.'}
              </p>
            </div>
            <Button
              variant="secondary"
              size="sm"
              data-testid="beranda-backup-link"
              onClick={() => onNavigate('pengaturan')}
            >
              Cadangkan
            </Button>
          </Card>
        )}
      </div>

      {/* Right Column: Nilai Order (single primary lime CTA) + Impor Screenshot + Menu Grid */}
      <div className="space-y-5 lg:col-span-5">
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
              className="flex min-h-[84px] flex-col items-start justify-between rounded-3xl bg-accent p-4 text-left text-accent-ink shadow-sm transition hover:brightness-95 active:scale-[0.98]"
            >
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-accent-ink text-accent">
                <Sparkles className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="mt-2.5 w-full">
                <p className="text-xs font-black uppercase tracking-wider sm:text-sm">
                  Nilai Order
                </p>
                <p className="mt-0.5 text-[11px] font-semibold leading-tight text-accent-ink/80">
                  Cek cepat popup order baru
                </p>
              </div>
            </button>

            <button
              type="button"
              data-testid="beranda-import-screenshot-btn"
              onClick={handleImportButtonClick}
              className="flex min-h-[84px] flex-col items-start justify-between rounded-3xl border border-line bg-card p-4 text-left text-ink transition hover:border-accent/60 hover:bg-card2 active:scale-[0.98]"
            >
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-line bg-card2 text-muted">
                <Camera className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="mt-2.5 w-full">
                <p className="text-xs font-black uppercase tracking-wider sm:text-sm">
                  Impor Screenshot
                </p>
                <p className="mt-0.5 text-[11px] font-medium leading-tight text-muted">
                  Hingga 6 Rincian / Riwayat
                </p>
              </div>
            </button>
          </div>
        </section>

        {/* Menu Grid */}
        <section aria-labelledby="menu-grid-heading">
          <div className="mb-3 flex items-center justify-between px-1">
            <h2
              id="menu-grid-heading"
              className="text-xs font-extrabold uppercase tracking-widest text-muted"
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
                  } rounded-3xl border border-line bg-card p-4 text-left transition-all duration-150 hover:border-accent/55 hover:bg-card2 active:scale-[0.98]`}
                >
                  <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-line bg-card2 text-muted transition-colors group-hover:text-ink">
                    <Icon className="h-5 w-5" aria-hidden={true} />
                  </span>

                  <div className={item.fullWidth ? 'min-w-0 flex-1' : 'mt-3 w-full'}>
                    <p className="text-sm font-extrabold uppercase tracking-wide text-ink">
                      {item.title}
                    </p>
                    <p className="mt-0.5 text-xs font-medium text-muted">
                      {item.subtitle}
                    </p>
                  </div>

                  {item.fullWidth && (
                    <ArrowRight className="h-4 w-4 shrink-0 text-muted group-hover:text-ink" aria-hidden="true" />
                  )}
                </button>
              );
            })}
          </div>
        </section>

        {/* Existing Field Tools */}
        <Card
          as="section"
          aria-labelledby="field-tools-heading"
          padding="md"
        >
          <h2
            id="field-tools-heading"
            className="text-xs font-extrabold uppercase tracking-widest text-muted"
          >
            PENCATAT &amp; KALKULATOR LAPANGAN
          </h2>

          <div className="mt-3 space-y-2.5">
            <button
              type="button"
              data-testid="beranda-link-pola"
              onClick={() => onNavigate('pola')}
              className="flex min-h-[60px] w-full items-center justify-between gap-3 rounded-2xl border border-line bg-canvas px-4 py-3 text-left transition hover:border-accent/50 active:scale-[0.99]"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-line bg-card2 text-muted">
                  <BarChart3 className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-ink">
                    Pencatat &amp; Pola Order
                  </p>
                  <p className="text-xs leading-snug text-muted">
                    Riwayat order, heatmap intensitas &amp; jam ramai mingguan
                  </p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
            </button>

            <button
              type="button"
              data-testid="beranda-link-dompet"
              onClick={() => onNavigate('dompet')}
              className="flex min-h-[60px] w-full items-center justify-between gap-3 rounded-2xl border border-line bg-canvas px-4 py-3 text-left transition hover:border-accent/50 active:scale-[0.99]"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-line bg-card2 text-muted">
                  <Wallet className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-ink">
                    Dompet &amp; Kalkulator BBM
                  </p>
                  <p className="text-xs leading-snug text-muted">
                    Laba bersih, insentif kemarin, cek cuan/boncos &amp; tren 7 hari
                  </p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
            </button>

            <button
              type="button"
              data-testid="beranda-link-utilitas"
              onClick={() => onNavigate('utilitas')}
              className="flex min-h-[60px] w-full items-center justify-between gap-3 rounded-2xl border border-line bg-canvas px-4 py-3 text-left transition hover:border-accent/50 active:scale-[0.99]"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-line bg-card2 text-muted">
                  <Wrench className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-ink">
                    Utilitas &amp; Ekspor CSV
                  </p>
                  <p className="text-xs leading-snug text-muted">
                    Pintasan SPBU, catatan resto, ekspor CSV &amp; reset harian
                  </p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
            </button>
          </div>
        </Card>
      </div>

      {/* Overdue (> 12h) On-Bid Stop-Time Confirmation Modal */}
      {overdueStopSession && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="overdue-onbid-title"
          data-testid="overdue-onbid-modal"
          className="fixed inset-0 z-50 flex items-end justify-center bg-canvas/85 p-0 backdrop-blur-sm sm:items-center sm:p-4"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onConfirmOverdueStop(overdueStopTime);
            }}
            className="w-full max-w-md rounded-t-3xl border border-warn/45 bg-card p-6 text-ink shadow-2xl sm:rounded-3xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-warn/45 bg-warn/15 text-warn">
                  <AlertTriangle className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-[11px] font-extrabold uppercase tracking-widest text-warn">
                    SESI ON-BID LEBIH DARI 12 JAM
                  </p>
                  <h2
                    id="overdue-onbid-title"
                    className="font-display text-lg font-extrabold text-ink"
                  >
                    Konfirmasi Jam Selesai
                  </h2>
                </div>
              </div>
              <button
                type="button"
                onClick={onDismissOverdueModal}
                aria-label="Tutup modal konfirmasi on-bid"
                className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-line bg-canvas text-muted hover:text-ink"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <p className="mt-3 text-xs leading-relaxed text-muted">
              Sesi On-Bid tanggal{' '}
              <strong className="font-mono-num text-ink">
                {overdueStopSession.dateKey}
              </strong>{' '}
              dimulai pukul{' '}
              <strong className="font-mono-num text-accent">
                {getWibClockContext(new Date(overdueStopSession.startedAt)).shortTime} WIB
              </strong>{' '}
              dan belum dihentikan. Masukkan jam selesai sebenarnya agar durasi tetap akurat.
            </p>

            <div className="mt-4">
              <label
                htmlFor="overdue-stop-time"
                className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-muted"
              >
                <Clock className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
                <span>Jam Selesai (HH:MM WIB)</span>
              </label>
              <Input
                id="overdue-stop-time"
                data-testid="overdue-stop-time-input"
                type="time"
                required
                mono
                value={overdueStopTime}
                onChange={(e) => setOverdueStopTime(e.target.value)}
                containerClassName="mt-1.5"
                className="text-base font-bold"
              />
            </div>

            <div className="mt-5 flex gap-2.5">
              <Button
                variant="secondary"
                size="md"
                onClick={onDismissOverdueModal}
              >
                Nanti
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="md"
                fullWidth
                data-testid="overdue-stop-confirm-btn"
                className="flex-1"
              >
                Simpan Jam Selesai
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
