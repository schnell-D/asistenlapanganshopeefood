import type { DailyFinance, DailyFinanceHistoryEntry } from '../types/field';
import { calculateDailyNetProfit } from './fieldLogic';

export type WeeklyChartMetric = 'net' | 'gross';

export interface SevenDayPoint {
  dateKey: string;
  shortDay: string;
  shortDate: string;
  fullLabel: string;
  grossIncome: number;
  yesterdayIncentive: number;
  totalExpenses: number;
  netProfit: number;
  dailyTarget: number;
  isToday: boolean;
  hasData: boolean;
  metTarget: boolean;
}

export interface SevenDayTrendSummary {
  points: SevenDayPoint[];
  totalGross7Days: number;
  totalNet7Days: number;
  averageNetPerDay: number;
  daysWithData: number;
  daysMetTarget: number;
  bestDayLabel: string | null;
  bestDayNet: number;
}

const SHORT_DAYS_ID = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const FULL_DAYS_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const SHORT_MONTHS_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

function parseDateKeyUtcNoon(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1, 12, 0, 0));
}

export function shiftDateKey(dateKey: string, offsetDays: number): string {
  const dt = parseDateKeyUtcNoon(dateKey);
  dt.setUTCDate(dt.getUTCDate() + offsetDays);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatShortRupiahAxis(value: number): string {
  const abs = Math.abs(value);
  if (abs === 0) return 'Rp0';
  if (abs >= 1_000_000) {
    const jt = value / 1_000_000;
    return `Rp${Number.isInteger(jt) ? jt : jt.toFixed(1)}jt`;
  }
  if (abs >= 1000) {
    return `Rp${Math.round(value / 1000)}rb`;
  }
  return `Rp${Math.round(value)}`;
}

export function buildSevenDayIncomeSeries(params: {
  todayDateKey: string;
  currentFinance: DailyFinance;
  historyEntries: DailyFinanceHistoryEntry[];
}): SevenDayTrendSummary {
  const { todayDateKey, currentFinance, historyEntries } = params;
  const historyMap = new Map<string, DailyFinanceHistoryEntry>();

  for (const entry of historyEntries) {
    historyMap.set(entry.dateKey, entry);
  }

  // Upsert live current day values so edits update the chart immediately
  const todaySummary = calculateDailyNetProfit(currentFinance);
  historyMap.set(todayDateKey, {
    dateKey: todayDateKey,
    grossIncome: currentFinance.grossIncome,
    yesterdayIncentive: todaySummary.yesterdayIncentive,
    totalExpenses: todaySummary.totalExpenses,
    netProfit: todaySummary.netProfit,
    dailyTarget: currentFinance.dailyTarget,
  });

  const points: SevenDayPoint[] = [];
  for (let offset = -6; offset <= 0; offset++) {
    const dk = shiftDateKey(todayDateKey, offset);
    const dt = parseDateKeyUtcNoon(dk);
    const dayIdx = dt.getUTCDay();
    const dayNum = dt.getUTCDate();
    const monthIdx = dt.getUTCMonth();

    const record = historyMap.get(dk);
    const grossIncome = record?.grossIncome ?? 0;
    const yesterdayIncentive = record?.yesterdayIncentive ?? 0;
    const totalExpenses = record?.totalExpenses ?? 0;
    const netProfit = record?.netProfit ?? 0;
    const dailyTarget = record?.dailyTarget || currentFinance.dailyTarget || 150000;
    const isToday = dk === todayDateKey;
    const hasData = grossIncome > 0 || yesterdayIncentive > 0 || totalExpenses > 0;
    const metTarget = netProfit >= dailyTarget && dailyTarget > 0;

    points.push({
      dateKey: dk,
      shortDay: isToday ? 'Hari Ini' : SHORT_DAYS_ID[dayIdx],
      shortDate: `${dayNum}/${String(monthIdx + 1).padStart(2, '0')}`,
      fullLabel: `${FULL_DAYS_ID[dayIdx]}, ${dayNum} ${SHORT_MONTHS_ID[monthIdx]}`,
      grossIncome,
      yesterdayIncentive,
      totalExpenses,
      netProfit,
      dailyTarget,
      isToday,
      hasData,
      metTarget,
    });
  }

  const totalGross7Days = points.reduce((acc, p) => acc + p.grossIncome, 0);
  const totalNet7Days = points.reduce((acc, p) => acc + p.netProfit, 0);
  const daysWithData = points.filter((p) => p.hasData).length;
  const daysMetTarget = points.filter((p) => p.metTarget).length;
  const averageNetPerDay =
    daysWithData > 0 ? Math.round(totalNet7Days / daysWithData) : 0;

  let bestDayLabel: string | null = null;
  let bestDayNet = 0;
  for (const p of points) {
    if (p.hasData && (bestDayLabel === null || p.netProfit > bestDayNet)) {
      bestDayNet = p.netProfit;
      bestDayLabel = p.fullLabel;
    }
  }

  return {
    points,
    totalGross7Days,
    totalNet7Days,
    averageNetPerDay,
    daysWithData,
    daysMetTarget,
    bestDayLabel,
    bestDayNet,
  };
}

export function createSampleSevenDayHistory(todayDateKey: string, dailyTarget: number): DailyFinanceHistoryEntry[] {
  const sampleOffsets = [
    { offset: -6, gross: 145000, exp: 32000 },
    { offset: -5, gross: 178000, exp: 38000 },
    { offset: -4, gross: 132000, exp: 30000 },
    { offset: -3, gross: 195000, exp: 42000 },
    { offset: -2, gross: 210000, exp: 45000 },
    { offset: -1, gross: 168000, exp: 35000 },
  ];

  return sampleOffsets.map((item) => ({
    dateKey: shiftDateKey(todayDateKey, item.offset),
    grossIncome: item.gross,
    totalExpenses: item.exp,
    netProfit: item.gross - item.exp,
    dailyTarget,
  }));
}
