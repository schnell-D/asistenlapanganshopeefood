import type {
  AppSettings,
  DailyFinance,
  ManualOnBidDayOverride,
  OnBidSession,
  OrderLog,
  OrderQualityLabel,
} from '../types/field';
import { getWibDateKeyFromTimestamp } from './fieldLogic';
import { parseTimeToMinutes, shiftIsoDate } from './tripLogic';

export const DEFAULT_MONTHLY_NET_TARGET = 4_000_000;
export const DEFAULT_WORK_DAYS_PER_MONTH = 26;
export const DEFAULT_DAILY_ON_BID_HOURS = 5;
export const DEFAULT_DAILY_FUEL_COST = 35_000;
export const DEFAULT_CUAN_FACTOR = 1.25;
export const DEFAULT_AVG_TRIP_REVENUE_FALLBACK = 8_000;
export const OVERDUE_ON_BID_SESSION_MS = 12 * 60 * 60 * 1000;

export type TargetSettingsPick = Pick<
  AppSettings,
  | 'monthlyNetTarget'
  | 'workDaysPerMonth'
  | 'dailyOnBidHours'
  | 'dailyFuelCost'
  | 'cuanFactor'
  | 'manualThresholdsEnabled'
  | 'manualStandarRpPerHour'
  | 'manualCuanRpPerHour'
> &
  Partial<Pick<AppSettings, 'bagusRpPerHour' | 'emasRpPerHour'>>;

export interface ComputedTargetMetrics {
  dailyNetTarget: number;
  dailyGrossTarget: number;
  targetRpPerHour: number; // T
  standarThreshold: number;
  cuanThreshold: number;
  isManualMode: boolean;
}

export function computeTargetMetrics(
  settings: Partial<TargetSettingsPick> | null | undefined
): ComputedTargetMetrics {
  const monthlyNet =
    typeof settings?.monthlyNetTarget === 'number' &&
    Number.isFinite(settings.monthlyNetTarget) &&
    settings.monthlyNetTarget >= 0
      ? settings.monthlyNetTarget
      : DEFAULT_MONTHLY_NET_TARGET;
  const workDays =
    typeof settings?.workDaysPerMonth === 'number' &&
    Number.isFinite(settings.workDaysPerMonth) &&
    settings.workDaysPerMonth > 0
      ? settings.workDaysPerMonth
      : DEFAULT_WORK_DAYS_PER_MONTH;
  const onBidHours =
    typeof settings?.dailyOnBidHours === 'number' &&
    Number.isFinite(settings.dailyOnBidHours) &&
    settings.dailyOnBidHours > 0
      ? settings.dailyOnBidHours
      : DEFAULT_DAILY_ON_BID_HOURS;
  const fuelCost =
    typeof settings?.dailyFuelCost === 'number' &&
    Number.isFinite(settings.dailyFuelCost) &&
    settings.dailyFuelCost >= 0
      ? settings.dailyFuelCost
      : DEFAULT_DAILY_FUEL_COST;
  const cuanFactor =
    typeof settings?.cuanFactor === 'number' &&
    Number.isFinite(settings.cuanFactor) &&
    settings.cuanFactor >= 1
      ? settings.cuanFactor
      : DEFAULT_CUAN_FACTOR;

  const dailyNetRaw = monthlyNet / workDays;
  const dailyGrossRaw = dailyNetRaw + fuelCost;
  const targetRpPerHour = Math.round(dailyGrossRaw / onBidHours);

  const isManualMode = Boolean(settings?.manualThresholdsEnabled);
  const manualStandar =
    typeof settings?.manualStandarRpPerHour === 'number' &&
    Number.isFinite(settings.manualStandarRpPerHour) &&
    settings.manualStandarRpPerHour >= 0
      ? Math.round(settings.manualStandarRpPerHour)
      : targetRpPerHour;
  const manualCuanRaw =
    typeof settings?.manualCuanRpPerHour === 'number' &&
    Number.isFinite(settings.manualCuanRpPerHour) &&
    settings.manualCuanRpPerHour >= 0
      ? Math.round(settings.manualCuanRpPerHour)
      : Math.round(targetRpPerHour * cuanFactor);

  const standarThreshold = isManualMode ? manualStandar : targetRpPerHour;
  const cuanThreshold = isManualMode
    ? Math.max(manualStandar, manualCuanRaw)
    : Math.round(targetRpPerHour * cuanFactor);

  return {
    dailyNetTarget: Math.round(dailyNetRaw),
    dailyGrossTarget: Math.round(dailyGrossRaw),
    targetRpPerHour,
    standarThreshold,
    cuanThreshold,
    isManualMode,
  };
}

export function classifyByRpPerHour(
  rpPerHour: number,
  settings: Partial<TargetSettingsPick> | null | undefined
): OrderQualityLabel {
  const { standarThreshold, cuanThreshold } = computeTargetMetrics(settings);
  if (rpPerHour >= cuanThreshold) return 'CUAN';
  if (rpPerHour >= standarThreshold) return 'STANDAR';
  return 'SAMPAH';
}

export function selectDailyGrossRevenue(params: {
  orders: OrderLog[];
  finance?: Pick<DailyFinance, 'dateKey' | 'grossIncome'> | null;
  settings: Pick<AppSettings, 'incentivePerPoint'>;
  targetDateKey: string;
}): number {
  const incentiveRate =
    params.settings.incentivePerPoint > 0 ? params.settings.incentivePerPoint : 0;

  let tripsRevenueRp = 0;
  for (const order of params.orders) {
    const dateKey =
      order.tanggal || getWibDateKeyFromTimestamp(order.timestamp);
    if (dateKey !== params.targetDateKey) continue;
    const baseTotal = Math.max(0, order.total ?? order.tarif ?? 0);
    const poinBonus = Math.max(0, order.poin ?? 0) * incentiveRate;
    tripsRevenueRp += baseTotal + poinBonus;
  }

  const grossFinanceRp =
    params.finance && params.finance.dateKey === params.targetDateKey
      ? Math.max(0, params.finance.grossIncome)
      : 0;

  return tripsRevenueRp > 0
    ? Math.max(tripsRevenueRp, grossFinanceRp)
    : grossFinanceRp;
}

export function select30DayAverageRevenuePerTrip(params: {
  orders: OrderLog[];
  settings: Pick<AppSettings, 'incentivePerPoint'>;
  todayDateKey: string;
}): { avgRevenuePerTrip: number; tripCount: number; usedFallback: boolean } {
  const startDateKey = shiftIsoDate(params.todayDateKey, -29);
  const incentiveRate =
    params.settings.incentivePerPoint > 0 ? params.settings.incentivePerPoint : 0;

  let sum = 0;
  let count = 0;
  for (const order of params.orders) {
    const dateKey =
      order.tanggal || getWibDateKeyFromTimestamp(order.timestamp);
    if (dateKey < startDateKey || dateKey > params.todayDateKey) continue;
    const revenue =
      Math.max(0, order.total ?? order.tarif ?? 0) +
      Math.max(0, order.poin ?? 0) * incentiveRate;
    if (revenue > 0) {
      sum += revenue;
      count += 1;
    }
  }

  if (count === 0) {
    return {
      avgRevenuePerTrip: DEFAULT_AVG_TRIP_REVENUE_FALLBACK,
      tripCount: 0,
      usedFallback: true,
    };
  }

  return {
    avgRevenuePerTrip: Math.round(sum / count),
    tripCount: count,
    usedFallback: false,
  };
}

export function findActiveOnBidSession(
  sessions: OnBidSession[]
): OnBidSession | null {
  const open = sessions.filter((s) => s.endedAt === null);
  if (open.length === 0) return null;
  return open.sort((a, b) => b.startedAt - a.startedAt)[0];
}

export function isOnBidSessionOver12Hours(
  session: OnBidSession | null | undefined,
  nowMs: number = Date.now()
): boolean {
  if (!session || session.endedAt !== null) return false;
  return nowMs - session.startedAt > OVERDUE_ON_BID_SESSION_MS;
}

export function startOnBidSession(params: {
  id: string;
  dateKey: string;
  nowMs?: number;
}): OnBidSession {
  const nowMs = params.nowMs ?? Date.now();
  return {
    id: params.id,
    dateKey: params.dateKey,
    startedAt: nowMs,
    endedAt: null,
  };
}

export function stopOnBidSession(
  session: OnBidSession,
  endedAtMs: number = Date.now()
): OnBidSession {
  return {
    ...session,
    endedAt: Math.max(session.startedAt, Math.round(endedAtMs)),
  };
}

export function stopOnBidSessionAtClockTime(
  session: OnBidSession,
  stopClockHHMM: string
): OnBidSession {
  const mins = parseTimeToMinutes(stopClockHHMM);
  if (mins === null) {
    throw new Error('Format jam selesai tidak valid (gunakan HH:MM).');
  }
  const hh = String(Math.floor(mins / 60)).padStart(2, '0');
  const mm = String(mins % 60).padStart(2, '0');
  let endedAt = Date.parse(`${session.dateKey}T${hh}:${mm}:00+07:00`);
  if (!Number.isFinite(endedAt)) {
    throw new Error('Tanggal sesi on-bid tidak valid.');
  }
  if (endedAt < session.startedAt) {
    const nextDateKey = shiftIsoDate(session.dateKey, 1);
    endedAt = Date.parse(`${nextDateKey}T${hh}:${mm}:00+07:00`);
  }
  return stopOnBidSession(session, endedAt);
}

export function upsertManualOnBidOverride(
  overrides: ManualOnBidDayOverride[],
  dateKey: string,
  hours: number | null,
  nowMs: number = Date.now()
): ManualOnBidDayOverride[] {
  const filtered = overrides.filter((o) => o.dateKey !== dateKey);
  if (hours === null || !Number.isFinite(hours) || hours < 0) {
    return filtered;
  }
  return [
    ...filtered,
    {
      dateKey,
      hours: Number(hours.toFixed(2)),
      updatedAt: nowMs,
    },
  ].sort((a, b) => b.dateKey.localeCompare(a.dateKey));
}

export type OnBidDurationSource = 'manual' | 'sessions' | 'perkiraan' | 'none';

export interface DailyOnBidSummary {
  dateKey: string;
  hours: number;
  minutes: number;
  source: OnBidDurationSource;
  isEstimate: boolean;
  sessionCount: number;
  hasActiveSession: boolean;
  hasOverdueSession: boolean;
}

export function resolveDayOnBidDuration(params: {
  dateKey: string;
  sessions: OnBidSession[];
  manualOverrides?: ManualOnBidDayOverride[];
  orders: OrderLog[];
  nowMs?: number;
}): DailyOnBidSummary {
  const { dateKey, sessions, manualOverrides = [], orders } = params;
  const nowMs = params.nowMs ?? Date.now();
  const daySessions = sessions.filter((s) => s.dateKey === dateKey);
  const manual = manualOverrides.find((m) => m.dateKey === dateKey);

  if (manual && Number.isFinite(manual.hours) && manual.hours >= 0) {
    const hours = Number(manual.hours.toFixed(2));
    return {
      dateKey,
      hours,
      minutes: Math.round(hours * 60),
      source: 'manual',
      isEstimate: false,
      sessionCount: daySessions.length,
      hasActiveSession: daySessions.some((s) => s.endedAt === null),
      hasOverdueSession: daySessions.some((s) =>
        isOnBidSessionOver12Hours(s, nowMs)
      ),
    };
  }

  if (daySessions.length > 0) {
    let totalMs = 0;
    let hasActiveSession = false;
    let hasOverdueSession = false;

    for (const s of daySessions) {
      if (s.endedAt === null) {
        hasActiveSession = true;
        if (isOnBidSessionOver12Hours(s, nowMs)) {
          hasOverdueSession = true;
        }
      }
      const end = s.endedAt ?? nowMs;
      if (end > s.startedAt) {
        totalMs += end - s.startedAt;
      }
    }

    const minutes = totalMs / 60_000;
    const hours = totalMs / 3_600_000;
    return {
      dateKey,
      hours,
      minutes,
      source: 'sessions',
      isEstimate: false,
      sessionCount: daySessions.length,
      hasActiveSession,
      hasOverdueSession,
    };
  }

  // Fallback estimate: earliest jamDiterima to latest jamSelesai on that day
  let minAcceptMin: number | null = null;
  let maxFinishMin: number | null = null;

  for (const order of orders) {
    const orderDate =
      order.tanggal || getWibDateKeyFromTimestamp(order.timestamp);
    if (orderDate !== dateKey) continue;

    const acceptMin = parseTimeToMinutes(order.jamDiterima);
    const finishMinRaw = parseTimeToMinutes(order.jamSelesai);
    if (acceptMin === null || finishMinRaw === null) continue;

    const finishMin =
      finishMinRaw < acceptMin ? finishMinRaw + 1440 : finishMinRaw;
    minAcceptMin =
      minAcceptMin === null ? acceptMin : Math.min(minAcceptMin, acceptMin);
    maxFinishMin =
      maxFinishMin === null ? finishMin : Math.max(maxFinishMin, finishMin);
  }

  if (
    minAcceptMin !== null &&
    maxFinishMin !== null &&
    maxFinishMin > minAcceptMin
  ) {
    const minutes = maxFinishMin - minAcceptMin;
    return {
      dateKey,
      hours: minutes / 60,
      minutes,
      source: 'perkiraan',
      isEstimate: true,
      sessionCount: 0,
      hasActiveSession: false,
      hasOverdueSession: false,
    };
  }

  return {
    dateKey,
    hours: 0,
    minutes: 0,
    source: 'none',
    isEstimate: false,
    sessionCount: 0,
    hasActiveSession: false,
    hasOverdueSession: false,
  };
}

export type PaceStatus = 'Di atas jalur' | 'Di jalur' | 'Tertinggal';

export interface DailyPaceStats {
  grossIncomeToday: number;
  dailyGrossTarget: number;
  remainingToGrossTarget: number;
  progressPercent: number;
  targetOnBidHours: number;
  onBidHoursUsed: number;
  onBidMinutesUsed: number;
  remainingOnBidHours: number;
  onBidSource: OnBidDurationSource;
  isOnBidEstimate: boolean;
  targetRpPerHour: number; // T
  currentRpPerOnBidHour: number;
  paceStatus: PaceStatus;
  requiredRpPerRemainingHour: number | null;
  avgRevenuePerTrip30d: number;
  usedTripRevenueFallback: boolean;
  estimatedRemainingOrders: number;
  dailyFuelCost: number;
  estimatedNetIncomeToday: number;
}

export function computeDailyPaceStats(params: {
  orders: OrderLog[];
  finance: DailyFinance;
  settings: AppSettings;
  onBidSessions: OnBidSession[];
  manualOnBidOverrides?: ManualOnBidDayOverride[];
  todayDateKey: string;
  nowMs?: number;
}): DailyPaceStats {
  const {
    orders,
    finance,
    settings,
    onBidSessions,
    manualOnBidOverrides = [],
    todayDateKey,
    nowMs = Date.now(),
  } = params;

  const targetMetrics = computeTargetMetrics(settings);
  const grossIncomeToday = selectDailyGrossRevenue({
    orders,
    finance,
    settings,
    targetDateKey: todayDateKey,
  });

  const remainingToGrossTarget = Math.max(
    0,
    targetMetrics.dailyGrossTarget - grossIncomeToday
  );
  const progressPercent =
    targetMetrics.dailyGrossTarget > 0
      ? Math.max(
          0,
          Math.min(
            100,
            Math.round(
              (grossIncomeToday / targetMetrics.dailyGrossTarget) * 100
            )
          )
        )
      : 0;

  const onBidSummary = resolveDayOnBidDuration({
    dateKey: todayDateKey,
    sessions: onBidSessions,
    manualOverrides: manualOnBidOverrides,
    orders,
    nowMs,
  });

  const targetOnBidHours = Math.max(0.5, settings.dailyOnBidHours || DEFAULT_DAILY_ON_BID_HOURS);
  const onBidHoursUsed = onBidSummary.hours;
  const remainingOnBidHours = Math.max(0, targetOnBidHours - onBidHoursUsed);

  const currentRpPerOnBidHour =
    onBidHoursUsed > 0 ? Math.round(grossIncomeToday / onBidHoursUsed) : 0;

  const T = targetMetrics.targetRpPerHour;
  let paceStatus: PaceStatus = 'Di jalur';
  if (onBidHoursUsed <= 0) {
    paceStatus =
      grossIncomeToday >= targetMetrics.dailyGrossTarget
        ? 'Di atas jalur'
        : 'Di jalur';
  } else if (
    currentRpPerOnBidHour >= Math.round(T * 1.05) ||
    grossIncomeToday >= targetMetrics.dailyGrossTarget
  ) {
    paceStatus = 'Di atas jalur';
  } else if (currentRpPerOnBidHour >= Math.round(T * 0.95)) {
    paceStatus = 'Di jalur';
  } else {
    paceStatus = 'Tertinggal';
  }

  const requiredRpPerRemainingHour =
    remainingToGrossTarget === 0
      ? 0
      : remainingOnBidHours > 0
      ? Math.round(remainingToGrossTarget / remainingOnBidHours)
      : null;

  const avg30d = select30DayAverageRevenuePerTrip({
    orders,
    settings,
    todayDateKey,
  });
  const estimatedRemainingOrders =
    remainingToGrossTarget > 0
      ? Math.ceil(remainingToGrossTarget / avg30d.avgRevenuePerTrip)
      : 0;

  const dailyFuelCost = Math.max(
    0,
    settings.dailyFuelCost ?? DEFAULT_DAILY_FUEL_COST
  );
  const estimatedNetIncomeToday = grossIncomeToday - dailyFuelCost;

  return {
    grossIncomeToday,
    dailyGrossTarget: targetMetrics.dailyGrossTarget,
    remainingToGrossTarget,
    progressPercent,
    targetOnBidHours,
    onBidHoursUsed,
    onBidMinutesUsed: onBidSummary.minutes,
    remainingOnBidHours,
    onBidSource: onBidSummary.source,
    isOnBidEstimate: onBidSummary.isEstimate,
    targetRpPerHour: T,
    currentRpPerOnBidHour,
    paceStatus,
    requiredRpPerRemainingHour,
    avgRevenuePerTrip30d: avg30d.avgRevenuePerTrip,
    usedTripRevenueFallback: avg30d.usedFallback,
    estimatedRemainingOrders,
    dailyFuelCost,
    estimatedNetIncomeToday,
  };
}
