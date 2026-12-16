import type {
  AppSettings,
  ManualOnBidDayOverride,
  OnBidSession,
  OrderQualityLabel,
  PopupEvaluationRecord,
  Trip,
} from '../types/field';
import { getWibDateKeyFromTimestamp, getWibHourFromTimestamp } from './fieldLogic';
import { classifyOrderLabel, DEFAULT_APP_SETTINGS } from './homeDashboardLogic';
import {
  getLabelDisplayName,
  normalizeQualityLabel,
  QUALITY_LABEL_ORDER,
} from './labelConfig';
import { getTripRestoNames, normalizeRestoName } from './orderEvalLogic';
import {
  computeTargetMetrics,
  resolveDayOnBidDuration,
  select30DayAverageRevenuePerTrip,
} from './targetAndOnBidLogic';
import { parseTimeToMinutes, shiftIsoDate } from './tripLogic';

export type StatsPeriodFilter = 'today' | '7d' | '30d' | 'all';

export interface SummaryStatsResult {
  totalPendapatan: number;
  jumlahTrip: number;
  jumlahOrder: number;
  tripsWithDurationCount: number;
  tripsWithoutDurationCount: number;
  totalActiveMinutes: number;
  totalActiveHours: number;
  rpPerJamAktif: number;
  totalSpanMinutes: number;
  rpPerJamTermasukJeda: number;
  validSpanDaysCount: number;
}

export interface RestoStatItem {
  key: string;
  restoName: string;
  tripCount: number;
  avgRpPerJam: number;
  avgWaitMin: number;
  avgPickupMin: number;
  dominantLabel: OrderQualityLabel;
  isSeringLama: boolean;
}

export interface RateBarBucket {
  id: string;
  label: string;
  shortRange: string;
  fullName: string;
  tripCount: number;
  avgRpPerJam: number;
  qualityLabel: OrderQualityLabel | null;
  lowData: boolean;
}

export interface SegmentComparisonMetrics {
  tripCount: number;
  avgRpPerJam: number;
  avgDurasiMenit: number;
  avgIncomePerTrip: number;
}

export interface GabunganVsTunggalStats {
  gabungan: SegmentComparisonMetrics;
  tunggal: SegmentComparisonMetrics;
}

export interface LabelDistributionItem {
  label: OrderQualityLabel;
  count: number;
  ambilCount: number;
  skipCount: number;
  ambilPercent: number;
}

export interface EvaluationAccuracyStats {
  totalEvaluations: number;
  matchedCount: number;
  avgAbsDiffMenit: number;
  within5MinCount: number;
  within5MinPercent: number;
  labelDistribution: LabelDistributionItem[];
}

export interface DailyOnBidBucket {
  dateKey: string;
  label: string;
  shortDate: string;
  grossIncome: number;
  onBidHours: number;
  rpPerJamOnBid: number;
  qualityLabel: OrderQualityLabel | null;
  isEstimate: boolean;
  source: 'manual' | 'sessions' | 'perkiraan' | 'none';
  tripCount: number;
  orderCount: number;
}

export interface OnBidStatsSummary {
  totalOnBidHours: number;
  totalWorkingMinutes: number;
  avgRpPerJamOnBid: number;
  ordersPerOnBidHour: number;
  workingVsOnBidPercent: number;
  avgRevenuePerTrip: number;
  usedTripAvgFallback: boolean;
  requiredOrdersPerHour: number;
  targetRpPerHour: number;
  estimatedDaysCount: number;
}

export interface FullStatisticsResult {
  period: StatsPeriodFilter;
  hasSufficientData: boolean;
  summary: SummaryStatsResult;
  perResto: RestoStatItem[];
  hourlyBuckets: RateBarBucket[];
  weekdayBuckets: RateBarBucket[];
  gabunganVsTunggal: GabunganVsTunggalStats;
  evaluationAccuracy: EvaluationAccuracyStats;
  dailyOnBidBuckets: DailyOnBidBucket[];
  onBidMetrics: OnBidStatsSummary;
  insights: string[];
}

const WEEKDAY_NAMES: Array<{ short: string; full: string }> = [
  { short: 'Sen', full: 'Senin' },
  { short: 'Sel', full: 'Selasa' },
  { short: 'Rab', full: 'Rabu' },
  { short: 'Kam', full: 'Kamis' },
  { short: 'Jum', full: 'Jumat' },
  { short: 'Sab', full: 'Sabtu' },
  { short: 'Min', full: 'Minggu' },
];

export const MIN_TRIPS_FOR_ACCURATE_STATS = 5;
export const MIN_RESTO_TRIPS = 2;
export const MIN_BAR_DATA_TRIPS = 3;
export const MIN_INSIGHT_TRIPS = 3;
export const SERING_LAMA_WAIT_MINUTES = 10;

function formatIdThousands(amount: number): string {
  return new Intl.NumberFormat('id-ID').format(Math.round(amount));
}

export function getTripEffectiveIncome(
  trip: Pick<Trip, 'total' | 'tarif' | 'poin'>,
  incentivePerPoint: number
): number {
  const base = Math.max(0, trip.total ?? trip.tarif ?? 0);
  const pointBonus =
    incentivePerPoint > 0 ? Math.max(0, trip.poin ?? 0) * incentivePerPoint : 0;
  return base + pointBonus;
}

export function getTripDurationMinutes(trip: Pick<Trip, 'durasi' | 'durasiMenit' | 'sumber' | 'lengkap'>): number {
  const total = trip.durasi?.total ?? trip.durasiMenit ?? 0;
  if (trip.sumber === 'riwayat' || !total || total <= 0) {
    return 0;
  }
  return Math.round(total);
}

export function isDurationTrip(trip: Pick<Trip, 'durasi' | 'durasiMenit' | 'sumber' | 'lengkap'>): boolean {
  return getTripDurationMinutes(trip) > 0;
}

function resolveDateKey(rawTanggal: string | undefined, timestamp: number): string {
  if (rawTanggal && /^\d{4}-\d{2}-\d{2}$/.test(rawTanggal)) {
    return rawTanggal;
  }
  return getWibDateKeyFromTimestamp(timestamp);
}

function isDateKeyInPeriod(
  dateKey: string,
  period: StatsPeriodFilter,
  todayDateKey: string
): boolean {
  if (period === 'all') return true;
  if (period === 'today') return dateKey === todayDateKey;
  const startDateKey =
    period === '7d'
      ? shiftIsoDate(todayDateKey, -6)
      : shiftIsoDate(todayDateKey, -29);
  return dateKey >= startDateKey && dateKey <= todayDateKey;
}

export function filterTripsByPeriod(
  trips: Trip[],
  period: StatsPeriodFilter,
  todayDateKey: string
): Trip[] {
  return trips.filter((t) =>
    isDateKeyInPeriod(resolveDateKey(t.tanggal, t.timestamp), period, todayDateKey)
  );
}

export function filterEvaluationsByPeriod(
  evaluations: PopupEvaluationRecord[],
  period: StatsPeriodFilter,
  todayDateKey: string
): PopupEvaluationRecord[] {
  return evaluations.filter((ev) =>
    isDateKeyInPeriod(resolveDateKey(ev.tanggal, ev.timestamp), period, todayDateKey)
  );
}

export function computeSummaryStats(
  trips: Trip[],
  settings: AppSettings
): SummaryStatsResult {
  let totalPendapatan = 0;
  let jumlahOrder = 0;
  let totalActiveMinutes = 0;
  let totalIncomeWithDuration = 0;
  let tripsWithDurationCount = 0;
  let tripsWithoutDurationCount = 0;

  const dailyBuckets = new Map<
    string,
    {
      incomeWithDuration: number;
      minAcceptMin: number | null;
      maxFinishMin: number | null;
    }
  >();

  for (const trip of trips) {
    const income = getTripEffectiveIncome(trip, settings.incentivePerPoint);
    totalPendapatan += income;
    jumlahOrder += Math.max(1, trip.orders?.length ?? 1);

    const durMin = getTripDurationMinutes(trip);
    if (durMin <= 0) {
      tripsWithoutDurationCount += 1;
      continue;
    }

    tripsWithDurationCount += 1;
    totalActiveMinutes += durMin;
    totalIncomeWithDuration += income;

    const dateKey = resolveDateKey(trip.tanggal, trip.timestamp);
    const acceptMin = parseTimeToMinutes(trip.jamDiterima);
    const finishMinRaw = parseTimeToMinutes(trip.jamSelesai);
    const finishMin =
      acceptMin !== null && finishMinRaw !== null && finishMinRaw < acceptMin
        ? finishMinRaw + 1440
        : finishMinRaw;

    const existing = dailyBuckets.get(dateKey) ?? {
      incomeWithDuration: 0,
      minAcceptMin: null,
      maxFinishMin: null,
    };

    existing.incomeWithDuration += income;
    if (acceptMin !== null) {
      existing.minAcceptMin =
        existing.minAcceptMin === null
          ? acceptMin
          : Math.min(existing.minAcceptMin, acceptMin);
    }
    if (finishMin !== null) {
      existing.maxFinishMin =
        existing.maxFinishMin === null
          ? finishMin
          : Math.max(existing.maxFinishMin, finishMin);
    }
    dailyBuckets.set(dateKey, existing);
  }

  let totalSpanMinutes = 0;
  let spanIncomeSum = 0;
  let validSpanDaysCount = 0;

  for (const bucket of dailyBuckets.values()) {
    if (
      bucket.minAcceptMin !== null &&
      bucket.maxFinishMin !== null &&
      bucket.maxFinishMin > bucket.minAcceptMin
    ) {
      totalSpanMinutes += bucket.maxFinishMin - bucket.minAcceptMin;
      spanIncomeSum += bucket.incomeWithDuration;
      validSpanDaysCount += 1;
    }
  }

  const totalActiveHours = Number((totalActiveMinutes / 60).toFixed(2));
  const rpPerJamAktif =
    totalActiveMinutes > 0
      ? Math.round((totalIncomeWithDuration / totalActiveMinutes) * 60)
      : 0;
  const rpPerJamTermasukJeda =
    totalSpanMinutes > 0
      ? Math.round((spanIncomeSum / totalSpanMinutes) * 60)
      : 0;

  return {
    totalPendapatan,
    jumlahTrip: trips.length,
    jumlahOrder,
    tripsWithDurationCount,
    tripsWithoutDurationCount,
    totalActiveMinutes,
    totalActiveHours,
    rpPerJamAktif,
    totalSpanMinutes,
    rpPerJamTermasukJeda,
    validSpanDaysCount,
  };
}

function getTripEffectiveRpPerJam(trip: Trip, settings: AppSettings): number {
  const durMin = getTripDurationMinutes(trip);
  if (durMin <= 0) return 0;
  if (typeof trip.rpPerJam === 'number' && trip.rpPerJam > 0) {
    return Math.round(trip.rpPerJam);
  }
  const income = getTripEffectiveIncome(trip, settings.incentivePerPoint);
  return Math.round((income / durMin) * 60);
}

export function computePerRestoStats(
  trips: Trip[],
  settings: AppSettings
): RestoStatItem[] {
  const groups = new Map<
    string,
    {
      displayCounts: Map<string, number>;
      tripCount: number;
      sumRpPerJam: number;
      sumWaitMin: number;
      sumPickupMin: number;
      labelCounts: Record<OrderQualityLabel, number>;
    }
  >();

  for (const trip of trips) {
    const durMin = getTripDurationMinutes(trip);
    if (durMin <= 0) continue;

    const rawNames = getTripRestoNames(trip);
    const seenKeysInTrip = new Set<string>();
    const rpPerJam = getTripEffectiveRpPerJam(trip, settings);
    const label = classifyOrderLabel(rpPerJam, settings);
    const waitMin = Math.max(0, trip.durasi?.tunggu ?? 0);
    const pickupMin = Math.max(0, trip.durasi?.menujuResto ?? 0);

    for (const rawName of rawNames) {
      const trimmed = rawName.trim();
      const normKey = normalizeRestoName(trimmed);
      if (!normKey || seenKeysInTrip.has(normKey)) continue;
      seenKeysInTrip.add(normKey);

      let entry = groups.get(normKey);
      if (!entry) {
        entry = {
          displayCounts: new Map<string, number>(),
          tripCount: 0,
          sumRpPerJam: 0,
          sumWaitMin: 0,
          sumPickupMin: 0,
          labelCounts: { CUAN: 0, STANDAR: 0, SAMPAH: 0 },
        };
        groups.set(normKey, entry);
      }

      entry.displayCounts.set(trimmed, (entry.displayCounts.get(trimmed) ?? 0) + 1);
      entry.tripCount += 1;
      entry.sumRpPerJam += rpPerJam;
      entry.sumWaitMin += waitMin;
      entry.sumPickupMin += pickupMin;
      entry.labelCounts[label] += 1;
    }
  }

  const results: RestoStatItem[] = [];

  for (const [key, entry] of groups.entries()) {
    if (entry.tripCount < MIN_RESTO_TRIPS) continue;

    let bestDisplay = key;
    let bestDisplayCount = -1;
    for (const [name, cnt] of entry.displayCounts.entries()) {
      if (cnt > bestDisplayCount) {
        bestDisplayCount = cnt;
        bestDisplay = name;
      }
    }

    const avgRpPerJam = Math.round(entry.sumRpPerJam / entry.tripCount);
    const rawAvgWait = entry.sumWaitMin / entry.tripCount;
    const avgWaitMin = Math.round(rawAvgWait);
    const avgPickupMin = Math.round(entry.sumPickupMin / entry.tripCount);

    const fallbackLabel = classifyOrderLabel(avgRpPerJam, settings);
    const orderLabels: OrderQualityLabel[] = [...QUALITY_LABEL_ORDER];
    let dominantLabel: OrderQualityLabel = fallbackLabel;
    let topCount = -1;
    for (const lbl of orderLabels) {
      const c = entry.labelCounts[lbl];
      if (c > topCount || (c === topCount && lbl === fallbackLabel)) {
        topCount = c;
        dominantLabel = lbl;
      }
    }

    results.push({
      key,
      restoName: bestDisplay,
      tripCount: entry.tripCount,
      avgRpPerJam,
      avgWaitMin,
      avgPickupMin,
      dominantLabel,
      isSeringLama: rawAvgWait >= SERING_LAMA_WAIT_MINUTES,
    });
  }

  return results.sort((a, b) => {
    if (b.avgRpPerJam !== a.avgRpPerJam) return b.avgRpPerJam - a.avgRpPerJam;
    return b.tripCount - a.tripCount;
  });
}

function getTripStartHourWib(trip: Trip): number {
  const mins = parseTimeToMinutes(trip.jamDiterima);
  if (mins !== null) {
    return Math.floor(mins / 60) % 24;
  }
  return getWibHourFromTimestamp(trip.timestamp);
}

export function computeHourlySlotStats(
  trips: Trip[],
  settings: AppSettings
): RateBarBucket[] {
  const slotSums = new Array<number>(12).fill(0);
  const slotCounts = new Array<number>(12).fill(0);

  for (const trip of trips) {
    if (!isDurationTrip(trip)) continue;
    const startHour = getTripStartHourWib(trip);
    const slotIndex = Math.floor(startHour / 2);
    slotCounts[slotIndex] += 1;
    slotSums[slotIndex] += getTripEffectiveRpPerJam(trip, settings);
  }

  // Always show 06-24 (slots 3..11), plus any 00-06 slot that has trips
  const buckets: RateBarBucket[] = [];
  for (let i = 0; i < 12; i++) {
    const startH = i * 2;
    const endH = (startH + 2) % 24;
    const count = slotCounts[i];
    if (startH < 6 && count === 0) continue;

    const avg = count > 0 ? Math.round(slotSums[i] / count) : 0;
    const pad = (n: number) => String(n).padStart(2, '0');
    const shortEnd = startH === 22 ? '24' : pad(endH);

    buckets.push({
      id: `slot-${pad(startH)}`,
      label: `${pad(startH)}-${shortEnd}`,
      shortRange: `${pad(startH)}-${shortEnd}`,
      fullName: `Jam ${pad(startH)}:00 – ${shortEnd}:00 WIB`,
      tripCount: count,
      avgRpPerJam: avg,
      qualityLabel: count > 0 ? classifyOrderLabel(avg, settings) : null,
      lowData: count > 0 && count < MIN_BAR_DATA_TRIPS,
    });
  }

  return buckets;
}

export function computeWeekdayStats(
  trips: Trip[],
  settings: AppSettings
): RateBarBucket[] {
  const daySums = new Array<number>(7).fill(0);
  const dayCounts = new Array<number>(7).fill(0);

  for (const trip of trips) {
    if (!isDurationTrip(trip)) continue;
    const dateKey = resolveDateKey(trip.tanggal, trip.timestamp);
    const match = dateKey.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!match) continue;
    const utcDay = new Date(
      Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    ).getUTCDay();
    const monFirstIndex = (utcDay + 6) % 7; // 0 = Sen ... 6 = Min

    dayCounts[monFirstIndex] += 1;
    daySums[monFirstIndex] += getTripEffectiveRpPerJam(trip, settings);
  }

  return WEEKDAY_NAMES.map((dayInfo, idx) => {
    const count = dayCounts[idx];
    const avg = count > 0 ? Math.round(daySums[idx] / count) : 0;
    return {
      id: `day-${idx}`,
      label: dayInfo.short,
      shortRange: dayInfo.short,
      fullName: dayInfo.full,
      tripCount: count,
      avgRpPerJam: avg,
      qualityLabel: count > 0 ? classifyOrderLabel(avg, settings) : null,
      lowData: count > 0 && count < MIN_BAR_DATA_TRIPS,
    };
  });
}

function summarizeSegment(
  segmentTrips: Trip[],
  settings: AppSettings
): SegmentComparisonMetrics {
  const count = segmentTrips.length;
  if (count === 0) {
    return {
      tripCount: 0,
      avgRpPerJam: 0,
      avgDurasiMenit: 0,
      avgIncomePerTrip: 0,
    };
  }

  let sumRpPerJam = 0;
  let sumDur = 0;
  let sumIncome = 0;

  for (const trip of segmentTrips) {
    sumRpPerJam += getTripEffectiveRpPerJam(trip, settings);
    sumDur += getTripDurationMinutes(trip);
    sumIncome += getTripEffectiveIncome(trip, settings.incentivePerPoint);
  }

  return {
    tripCount: count,
    avgRpPerJam: Math.round(sumRpPerJam / count),
    avgDurasiMenit: Math.round(sumDur / count),
    avgIncomePerTrip: Math.round(sumIncome / count),
  };
}

export function computeGabunganVsTunggal(
  trips: Trip[],
  settings: AppSettings
): GabunganVsTunggalStats {
  const durationTrips = trips.filter(isDurationTrip);
  return {
    gabungan: summarizeSegment(
      durationTrips.filter((t) => Boolean(t.gabungan)),
      settings
    ),
    tunggal: summarizeSegment(
      durationTrips.filter((t) => !t.gabungan),
      settings
    ),
  };
}

export function computeEvaluationAccuracy(
  evaluations: PopupEvaluationRecord[],
  settings: AppSettings = DEFAULT_APP_SETTINGS
): EvaluationAccuracyStats {
  const matched = evaluations.filter(
    (ev) =>
      typeof ev.actualDurasiMenit === 'number' &&
      ev.actualDurasiMenit > 0 &&
      typeof ev.estimasiMenit === 'number' &&
      ev.estimasiMenit > 0
  );

  let sumAbsDiff = 0;
  let within5MinCount = 0;

  for (const ev of matched) {
    const diff = Math.abs(ev.estimasiMenit - ev.actualDurasiMenit!);
    sumAbsDiff += diff;
    if (diff <= 5) {
      within5MinCount += 1;
    }
  }

  const matchedCount = matched.length;
  const avgAbsDiffMenit =
    matchedCount > 0 ? Number((sumAbsDiff / matchedCount).toFixed(1)) : 0;
  const within5MinPercent =
    matchedCount > 0 ? Math.round((within5MinCount / matchedCount) * 100) : 0;

  const recalculated = evaluations.map((ev) => ({
    ...ev,
    computedLabel:
      ev.rpPerJam > 0
        ? classifyOrderLabel(ev.rpPerJam, settings)
        : normalizeQualityLabel(ev.label),
  }));

  const labelDistribution: LabelDistributionItem[] = QUALITY_LABEL_ORDER.map((label) => {
    const items = recalculated.filter((ev) => ev.computedLabel === label);
    const count = items.length;
    const ambilCount = items.filter((ev) => ev.keputusan === 'AMBIL').length;
    const skipCount = count - ambilCount;
    const ambilPercent = count > 0 ? Math.round((ambilCount / count) * 100) : 0;
    return {
      label,
      count,
      ambilCount,
      skipCount,
      ambilPercent,
    };
  });

  return {
    totalEvaluations: evaluations.length,
    matchedCount,
    avgAbsDiffMenit,
    within5MinCount,
    within5MinPercent,
    labelDistribution,
  };
}

export function generateAutoInsights(params: {
  perResto: RestoStatItem[];
  hourlyBuckets: RateBarBucket[];
  weekdayBuckets: RateBarBucket[];
  gabunganVsTunggal: GabunganVsTunggalStats;
  summary: SummaryStatsResult;
  evaluationAccuracy: EvaluationAccuracyStats;
  settings: AppSettings;
}): string[] {
  const {
    perResto,
    hourlyBuckets,
    weekdayBuckets,
    gabunganVsTunggal,
    summary,
    evaluationAccuracy,
    settings,
  } = params;

  const insights: string[] = [];
  const metrics = computeTargetMetrics(settings);
  const standarName = getLabelDisplayName('STANDAR');

  // 1. Slow / under-STANDAR resto alert (requires >= 3 trips)
  const problemRestos = perResto
    .filter(
      (r) =>
        r.tripCount >= MIN_INSIGHT_TRIPS &&
        (r.isSeringLama || r.avgRpPerJam < metrics.standarThreshold)
    )
    .sort((a, b) => a.avgRpPerJam - b.avgRpPerJam);

  if (problemRestos.length > 0) {
    const r = problemRestos[0];
    const rateNote =
      r.avgRpPerJam < metrics.standarThreshold ? `, di bawah batas ${standarName}` : '';
    insights.push(
      `${r.restoName}: rata-rata menunggu ${r.avgWaitMin} mnt, Rp/jam ${formatIdThousands(
        r.avgRpPerJam
      )}${rateNote}.`
    );
  } else {
    const topResto = perResto.find((r) => r.tripCount >= MIN_INSIGHT_TRIPS);
    if (topResto) {
      insights.push(
        `${topResto.restoName}: rata-rata menunggu ${topResto.avgWaitMin} mnt, Rp/jam ${formatIdThousands(
          topResto.avgRpPerJam
        )} (${topResto.tripCount} trip).`
      );
    }
  }

  // 2. Peak 2-hour slot (requires >= 3 trips in that bucket)
  const qualifyingHours = hourlyBuckets
    .filter((b) => b.tripCount >= MIN_INSIGHT_TRIPS)
    .sort((a, b) => b.avgRpPerJam - a.avgRpPerJam);

  if (qualifyingHours.length > 0) {
    const bestHour = qualifyingHours[0];
    insights.push(
      `Jam ${bestHour.shortRange} paling tinggi: Rp/jam ${formatIdThousands(
        bestHour.avgRpPerJam
      )}.`
    );
  }

  // 3. Best day of week (requires >= 3 trips in that weekday)
  const qualifyingDays = weekdayBuckets
    .filter((d) => d.tripCount >= MIN_INSIGHT_TRIPS)
    .sort((a, b) => b.avgRpPerJam - a.avgRpPerJam);

  if (qualifyingDays.length > 0) {
    const bestDay = qualifyingDays[0];
    insights.push(
      `Hari ${bestDay.fullName} paling tinggi: Rp/jam ${formatIdThousands(
        bestDay.avgRpPerJam
      )} (${bestDay.tripCount} trip).`
    );
  }

  // 4. Gabungan vs Tunggal (requires >= 3 trips in BOTH) or Idle gap / Accuracy (>= 3)
  const { gabungan, tunggal } = gabunganVsTunggal;
  if (
    gabungan.tripCount >= MIN_INSIGHT_TRIPS &&
    tunggal.tripCount >= MIN_INSIGHT_TRIPS
  ) {
    if (gabungan.avgRpPerJam >= tunggal.avgRpPerJam + 1000) {
      insights.push(
        `Order gabungan lebih tinggi: Rp/jam ${formatIdThousands(
          gabungan.avgRpPerJam
        )} dibanding tunggal ${formatIdThousands(tunggal.avgRpPerJam)}.`
      );
    } else if (tunggal.avgRpPerJam >= gabungan.avgRpPerJam + 1000) {
      insights.push(
        `Order tunggal lebih efisien: Rp/jam ${formatIdThousands(
          tunggal.avgRpPerJam
        )} dibanding gabungan ${formatIdThousands(gabungan.avgRpPerJam)}.`
      );
    } else {
      insights.push(
        `Order gabungan dan tunggal seimbang di kisaran Rp/jam ${formatIdThousands(
          tunggal.avgRpPerJam
        )}.`
      );
    }
  } else if (
    summary.tripsWithDurationCount >= MIN_INSIGHT_TRIPS &&
    summary.rpPerJamAktif > 0 &&
    summary.rpPerJamTermasukJeda > 0 &&
    summary.rpPerJamTermasukJeda < summary.rpPerJamAktif * 0.75
  ) {
    insights.push(
      `Waktu jeda memangkas rate dari Rp/jam ${formatIdThousands(
        summary.rpPerJamAktif
      )} menjadi ${formatIdThousands(summary.rpPerJamTermasukJeda)}.`
    );
  } else if (evaluationAccuracy.matchedCount >= MIN_INSIGHT_TRIPS) {
    insights.push(
      `Estimasi Nilai Order tepat <= 5 mnt pada ${evaluationAccuracy.within5MinPercent}% trip (${evaluationAccuracy.matchedCount} data).`
    );
  }

  return insights.slice(0, 4);
}

function formatShortDayMonth(dateKey: string): string {
  const m = dateKey.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return dateKey;
  return `${m[3]}/${m[2]}`;
}

export function computeOnBidStatistics(params: {
  filteredTrips: Trip[];
  allTrips: Trip[];
  summary: SummaryStatsResult;
  period: StatsPeriodFilter;
  todayDateKey: string;
  settings: AppSettings;
  onBidSessions?: OnBidSession[];
  manualOnBidOverrides?: ManualOnBidDayOverride[];
}): {
  dailyOnBidBuckets: DailyOnBidBucket[];
  onBidMetrics: OnBidStatsSummary;
} {
  const {
    filteredTrips,
    allTrips,
    summary,
    period,
    todayDateKey,
    settings,
    onBidSessions = [],
    manualOnBidOverrides = [],
  } = params;

  const tripsByDate = new Map<string, Trip[]>();
  for (const trip of filteredTrips) {
    const dk = resolveDateKey(trip.tanggal, trip.timestamp);
    const list = tripsByDate.get(dk) ?? [];
    list.push(trip);
    tripsByDate.set(dk, list);
  }

  const dateKeySet = new Set<string>(tripsByDate.keys());
  for (const session of onBidSessions) {
    if (isDateKeyInPeriod(session.dateKey, period, todayDateKey)) {
      dateKeySet.add(session.dateKey);
    }
  }
  for (const ov of manualOnBidOverrides) {
    if (ov.hours > 0 && isDateKeyInPeriod(ov.dateKey, period, todayDateKey)) {
      dateKeySet.add(ov.dateKey);
    }
  }

  const sortedDates = Array.from(dateKeySet).sort((a, b) => a.localeCompare(b));
  const metrics = computeTargetMetrics(settings);

  const dailyOnBidBuckets: DailyOnBidBucket[] = [];
  let totalOnBidHours = 0;
  let estimatedDaysCount = 0;

  for (const dateKey of sortedDates) {
    const dayTrips = tripsByDate.get(dateKey) ?? [];
    const duration = resolveDayOnBidDuration({
      dateKey,
      sessions: onBidSessions,
      manualOverrides: manualOnBidOverrides,
      orders: dayTrips,
    });

    const grossIncome = dayTrips.reduce(
      (sum, t) => sum + getTripEffectiveIncome(t, settings.incentivePerPoint),
      0
    );
    const orderCount = dayTrips.reduce(
      (sum, t) => sum + Math.max(1, t.orders?.length ?? 1),
      0
    );

    const onBidHours = duration.hours;
    const rpPerJamOnBid =
      onBidHours > 0 ? Math.round(grossIncome / onBidHours) : 0;

    if (onBidHours > 0) {
      totalOnBidHours += onBidHours;
      if (duration.isEstimate) {
        estimatedDaysCount += 1;
      }
    }

    if (onBidHours > 0 || dayTrips.length > 0) {
      dailyOnBidBuckets.push({
        dateKey,
        label: formatShortDayMonth(dateKey),
        shortDate: formatShortDayMonth(dateKey),
        grossIncome,
        onBidHours: Number(onBidHours.toFixed(2)),
        rpPerJamOnBid,
        qualityLabel:
          onBidHours > 0 && grossIncome > 0
            ? classifyOrderLabel(rpPerJamOnBid, settings)
            : null,
        isEstimate: duration.isEstimate,
        source: duration.source,
        tripCount: dayTrips.length,
        orderCount,
      });
    }
  }

  const roundedOnBidHours = Number(totalOnBidHours.toFixed(2));
  const avgRpPerJamOnBid =
    totalOnBidHours > 0 ? Math.round(summary.totalPendapatan / totalOnBidHours) : 0;
  const ordersPerOnBidHour =
    totalOnBidHours > 0 ? Number((summary.jumlahOrder / totalOnBidHours).toFixed(2)) : 0;
  const totalOnBidMinutes = totalOnBidHours * 60;
  const workingVsOnBidPercent =
    totalOnBidMinutes > 0
      ? Math.min(100, Math.round((summary.totalActiveMinutes / totalOnBidMinutes) * 100))
      : 0;

  const avgTripInfo =
    filteredTrips.length > 0
      ? {
          avgRevenuePerTrip: Math.round(summary.totalPendapatan / filteredTrips.length),
          usedFallback: false,
        }
      : select30DayAverageRevenuePerTrip({
          orders: allTrips,
          settings,
          todayDateKey,
        });

  const avgRevenuePerTrip = Math.max(1, avgTripInfo.avgRevenuePerTrip);
  const requiredOrdersPerHour = Number(
    (metrics.targetRpPerHour / avgRevenuePerTrip).toFixed(2)
  );

  return {
    dailyOnBidBuckets,
    onBidMetrics: {
      totalOnBidHours: roundedOnBidHours,
      totalWorkingMinutes: summary.totalActiveMinutes,
      avgRpPerJamOnBid,
      ordersPerOnBidHour,
      workingVsOnBidPercent,
      avgRevenuePerTrip,
      usedTripAvgFallback: avgTripInfo.usedFallback,
      requiredOrdersPerHour,
      targetRpPerHour: metrics.targetRpPerHour,
      estimatedDaysCount,
    },
  };
}

export function computeFullStatistics(params: {
  trips: Trip[];
  popupEvaluations: PopupEvaluationRecord[];
  period: StatsPeriodFilter;
  todayDateKey: string;
  settings: AppSettings;
  onBidSessions?: OnBidSession[];
  manualOnBidOverrides?: ManualOnBidDayOverride[];
}): FullStatisticsResult {
  const filteredTrips = filterTripsByPeriod(
    params.trips,
    params.period,
    params.todayDateKey
  );
  const filteredEvals = filterEvaluationsByPeriod(
    params.popupEvaluations,
    params.period,
    params.todayDateKey
  );

  const summary = computeSummaryStats(filteredTrips, params.settings);
  const perResto = computePerRestoStats(filteredTrips, params.settings);
  const hourlyBuckets = computeHourlySlotStats(filteredTrips, params.settings);
  const weekdayBuckets = computeWeekdayStats(filteredTrips, params.settings);
  const gabunganVsTunggal = computeGabunganVsTunggal(
    filteredTrips,
    params.settings
  );
  const evaluationAccuracy = computeEvaluationAccuracy(
    filteredEvals,
    params.settings
  );
  const { dailyOnBidBuckets, onBidMetrics } = computeOnBidStatistics({
    filteredTrips,
    allTrips: params.trips,
    summary,
    period: params.period,
    todayDateKey: params.todayDateKey,
    settings: params.settings,
    onBidSessions: params.onBidSessions,
    manualOnBidOverrides: params.manualOnBidOverrides,
  });
  const insights = generateAutoInsights({
    perResto,
    hourlyBuckets,
    weekdayBuckets,
    gabunganVsTunggal,
    summary,
    evaluationAccuracy,
    settings: params.settings,
  });

  return {
    period: params.period,
    hasSufficientData:
      summary.tripsWithDurationCount >= MIN_TRIPS_FOR_ACCURATE_STATS,
    summary,
    perResto,
    hourlyBuckets,
    weekdayBuckets,
    gabunganVsTunggal,
    evaluationAccuracy,
    dailyOnBidBuckets,
    onBidMetrics,
    insights,
  };
}
