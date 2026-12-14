import type {
  DailyFinance,
  DatePhase,
  DayType,
  GeoCoords,
  OrderLog,
  Spot,
  TimePhase,
  TripEvalInput,
  TripEvalResult,
  WibClockContext,
} from '../types/field';

export const FUEL_KM_PER_LITER = 42;
export const PERTALITE_PRICE_PER_LITER = 10000;

export function getWibClockContext(date: Date = new Date()): WibClockContext {
  const wibFormatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
    weekday: 'short',
  });

  const parts = wibFormatter.formatToParts(date);
  const getPart = (type: string) => parts.find((p) => p.type === type)?.value ?? '';

  const year = getPart('year');
  const month = getPart('month');
  const day = getPart('day');
  const hourRaw = Number(getPart('hour'));
  const hour = hourRaw === 24 ? 0 : hourRaw;
  const minute = getPart('minute');
  const second = getPart('second');
  const weekday = getPart('weekday');
  const dayOfMonth = Number(day);

  let timePhase: TimePhase = 'Malam';
  if (hour >= 5 && hour <= 10) timePhase = 'Pagi';
  else if (hour >= 11 && hour <= 14) timePhase = 'Siang';
  else if (hour >= 15 && hour <= 17) timePhase = 'Sore';

  const dayType: DayType = weekday === 'Sat' || weekday === 'Sun' ? 'Weekend' : 'Weekday';
  const datePhase: DatePhase =
    dayOfMonth <= 10 || dayOfMonth >= 25 ? 'Tanggal Muda / Promo' : 'Tanggal Tua';

  const idDateFormatter = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    weekday: 'long',
    day: 'numeric',
    month: 'short',
  });

  const hh = String(hour).padStart(2, '0');

  return {
    timeString: `${hh}:${minute}:${second}`,
    shortTime: `${hh}:${minute}`,
    dateLabel: idDateFormatter.format(date),
    dateKey: `${year}-${month}-${day}`,
    hour,
    dayOfMonth,
    timePhase,
    dayType,
    datePhase,
  };
}

export interface SpotFilterOptions {
  timePhase: TimePhase;
  rainMode: boolean;
  homeMode: boolean;
  datePhase: DatePhase;
}

export function filterAndSortSpots(spots: Spot[], options: SpotFilterOptions): Spot[] {
  const { timePhase, rainMode, homeMode, datePhase } = options;

  const filtered = rainMode
    ? spots.filter((spot) => spot.rainSafe && spot.rainBusy)
    : [...spots];

  if (homeMode) {
    return filtered.sort((a, b) => a.corridorOrder - b.corridorOrder);
  }

  return filtered.sort((a, b) => {
    const aActive = a.activePhases.includes(timePhase) ? 1 : 0;
    const bActive = b.activePhases.includes(timePhase) ? 1 : 0;
    if (aActive !== bActive) return bActive - aActive;

    if (datePhase === 'Tanggal Muda / Promo') {
      const aPromo = a.promoBoost ? 1 : 0;
      const bPromo = b.promoBoost ? 1 : 0;
      if (aPromo !== bPromo) return bPromo - aPromo;
    }

    return a.corridorOrder - b.corridorOrder;
  });
}

export function getNextCorridorSpot(
  orderedSpots: Spot[],
  currentSpotId: string | null
): Spot | null {
  if (orderedSpots.length === 0) return null;
  if (!currentSpotId) return orderedSpots[0];
  const idx = orderedSpots.findIndex((s) => s.id === currentSpotId);
  if (idx === -1) return orderedSpots[0];
  return orderedSpots[(idx + 1) % orderedSpots.length];
}

export interface OrderPatternSummary {
  todayOrders: OrderLog[];
  totalToday: number;
  foodCount: number;
  spxCount: number;
  foodPercent: number;
  spxPercent: number;
  peakHourRange: string;
  peakHourCount: number;
}

export function getWibDateKeyFromTimestamp(timestamp: number): string {
  return getWibClockContext(new Date(timestamp)).dateKey;
}

export function getWibHourFromTimestamp(timestamp: number): number {
  return getWibClockContext(new Date(timestamp)).hour;
}

export function analyzeOrderPatterns(
  orders: OrderLog[],
  targetDateKey: string
): OrderPatternSummary {
  const todayOrders = orders
    .filter((o) => getWibDateKeyFromTimestamp(o.timestamp) === targetDateKey)
    .sort((a, b) => b.timestamp - a.timestamp);

  const totalToday = todayOrders.length;
  const foodCount = todayOrders.filter((o) => o.service === 'Food').length;
  const spxCount = todayOrders.filter((o) => o.service === 'SPX').length;
  const foodPercent = totalToday > 0 ? Math.round((foodCount / totalToday) * 100) : 0;
  const spxPercent = totalToday > 0 ? 100 - foodPercent : 0;

  if (orders.length === 0) {
    return {
      todayOrders,
      totalToday,
      foodCount,
      spxCount,
      foodPercent,
      spxPercent,
      peakHourRange: 'Belum ada data',
      peakHourCount: 0,
    };
  }

  // Analyze across all recorded history to reveal account's busiest 2-hour window
  const hourCounts = new Array<number>(24).fill(0);
  for (const order of orders) {
    const h = getWibHourFromTimestamp(order.timestamp);
    hourCounts[h] += 1;
  }

  let bestStartHour = 0;
  let bestWindowCount = -1;
  for (let h = 0; h < 24; h++) {
    const windowSum = hourCounts[h] + hourCounts[(h + 1) % 24];
    if (windowSum > bestWindowCount) {
      bestWindowCount = windowSum;
      bestStartHour = h;
    }
  }

  const endHour = (bestStartHour + 2) % 24;
  const fmt = (n: number) => `${String(n).padStart(2, '0')}:00`;

  return {
    todayOrders,
    totalToday,
    foodCount,
    spxCount,
    foodPercent,
    spxPercent,
    peakHourRange: `${fmt(bestStartHour)} – ${fmt(endHour)} WIB`,
    peakHourCount: bestWindowCount,
  };
}

export interface DailyProfitSummary {
  totalExpenses: number;
  tripNetProfit: number;
  yesterdayIncentive: number;
  netProfit: number;
  progressPercent: number;
  remainingToTarget: number;
}

export function calculateDailyNetProfit(finance: DailyFinance): DailyProfitSummary {
  const totalExpenses =
    Math.max(0, finance.fuelCost) +
    Math.max(0, finance.foodCost) +
    Math.max(0, finance.parkingCost);
  const yesterdayIncentive = Math.max(0, finance.yesterdayIncentive ?? 0);
  const tripNetProfit = Math.round(finance.grossIncome - totalExpenses);
  const netProfit = Math.round(tripNetProfit + yesterdayIncentive);
  const target = Math.max(1, finance.dailyTarget);
  const progressPercent = Math.max(0, Math.min(100, Math.round((netProfit / target) * 100)));
  const remainingToTarget = Math.max(0, target - netProfit);

  return {
    totalExpenses,
    tripNetProfit,
    yesterdayIncentive,
    netProfit,
    progressPercent,
    remainingToTarget,
  };
}

export interface YesterdayIncentiveEstimate {
  tierName: string;
  estimatedAmount: number;
  nextTierHint: string;
}

export function estimateYesterdayIncentiveFromTrips(
  completedOrdersYesterday: number,
  bonusPerExtraOrder = 2500
): YesterdayIncentiveEstimate {
  const count = Math.max(0, Math.floor(completedOrdersYesterday));
  if (count < 8) {
    return {
      tierName: 'Belum Tembus Skema Minimum',
      estimatedAmount: 0,
      nextTierHint: `Kurang ${8 - count} trip lagi untuk tembus skema dasar (8 trip).`,
    };
  }
  if (count < 12) {
    return {
      tierName: 'Tier 1 (8–11 Trip Kemarin)',
      estimatedAmount: 15000 + (count - 8) * Math.round(bonusPerExtraOrder * 0.5),
      nextTierHint: `${12 - count} trip lagi menuju Tier 2 (12 trip).`,
    };
  }
  if (count < 16) {
    return {
      tierName: 'Tier 2 (12–15 Trip Kemarin)',
      estimatedAmount: 30000 + (count - 12) * bonusPerExtraOrder,
      nextTierHint: `${16 - count} trip lagi menuju Tier 3 (16 trip).`,
    };
  }
  return {
    tierName: 'Tier 3 Gacor (16+ Trip Kemarin)',
    estimatedAmount: 50000 + (count - 16) * bonusPerExtraOrder,
    nextTierHint: 'Skema puncak tercapai; bonus cair ke dompet hari ini.',
  };
}

export function evaluateTripEfficiency(input: TripEvalInput): TripEvalResult {
  const distanceKm = Math.max(0, input.distanceKm);
  const fare = Math.max(0, input.fare);
  const parking = Math.max(0, input.parking);
  const kmPerLiter =
    input.fuelKmPerLiter && input.fuelKmPerLiter > 0
      ? input.fuelKmPerLiter
      : FUEL_KM_PER_LITER;
  const pricePerLiter =
    input.fuelPricePerLiter && input.fuelPricePerLiter > 0
      ? input.fuelPricePerLiter
      : PERTALITE_PRICE_PER_LITER;

  const fuelCost = Math.round((distanceKm / kmPerLiter) * pricePerLiter);
  const netProfit = Math.round(fare - fuelCost - parking);
  const profitPerKm = distanceKm > 0 ? Math.round(netProfit / distanceKm) : 0;

  let status: 'cuan' | 'standar' | 'boncos';
  let label: string;
  let summary: string;

  if (netProfit <= 0 || profitPerKm < 1200) {
    status = 'boncos';
    label = 'Boncos';
    summary =
      netProfit <= 0
        ? 'Ongkir tidak menutup biaya bensin dan parkir.'
        : 'Margin per km terlalu tipis (< Rp1.200/km), pertimbangkan lewati.';
  } else if (netProfit >= 6000 && profitPerKm >= 2200) {
    status = 'cuan';
    label = 'Layak / Cuan';
    summary = `Margin bersih sehat dan efisien (${kmPerLiter} km/L).`;
  } else {
    status = 'standar';
    label = 'Standar';
    summary = 'Masih masuk hitungan aman, cocok jika searah ke spot ramai atau pulang.';
  }

  return {
    distanceKm,
    fare,
    parking,
    fuelCost,
    netProfit,
    profitPerKm,
    status,
    label,
    summary,
  };
}

export function formatRupiah(amount: number): string {
  const abs = Math.abs(Math.round(amount));
  const formatted = new Intl.NumberFormat('id-ID').format(abs);
  return amount < 0 ? `-Rp${formatted}` : `Rp${formatted}`;
}

export function buildMapsDirectionsUrl(lat: number, lng: number, label?: string): string {
  const query = label ? `${lat},${lng}` : `${lat},${lng}`;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

export function buildMapsFacilitySearchUrl(
  keyword: string,
  coords: GeoCoords | null
): string {
  const query = coords
    ? `${keyword} near ${coords.lat.toFixed(5)},${coords.lng.toFixed(5)}`
    : `${keyword} Bogor Ciomas`;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

function escapeCsvField(value: string | number): string {
  const str = String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function generateCsvReport(params: {
  orders: OrderLog[];
  finance: DailyFinance;
}): string {
  const { orders, finance } = params;
  const profit = calculateDailyNetProfit(finance);

  const lines: string[] = [];
  lines.push('RINGKASAN KEUANGAN HARIAN');
  lines.push('Tanggal,Pendapatan Kotor,Insentif Kemarin Cair Hari Ini,Bensin,Makan/Kopi,Parkir,Laba Bersih + Insentif,Target Harian,Uang Tunai COD,Saldo Deposit');
  lines.push(
    [
      finance.dateKey,
      finance.grossIncome,
      profit.yesterdayIncentive,
      finance.fuelCost,
      finance.foodCost,
      finance.parkingCost,
      profit.netProfit,
      finance.dailyTarget,
      finance.codCash,
      finance.codDeposit,
    ]
      .map(escapeCsvField)
      .join(',')
  );

  lines.push('');
  lines.push('RIWAYAT ORDER MASUK');
  lines.push('No,Tanggal WIB,Jam WIB,Layanan,Latitude,Longitude,Tautan Maps');

  const sorted = [...orders].sort((a, b) => b.timestamp - a.timestamp);
  sorted.forEach((order, index) => {
    const ctx = getWibClockContext(new Date(order.timestamp));
    const mapsUrl =
      order.lat !== null && order.lng !== null
        ? buildMapsDirectionsUrl(order.lat, order.lng)
        : '-';
    lines.push(
      [
        index + 1,
        ctx.dateKey,
        ctx.timeString,
        order.service,
        order.lat ?? '-',
        order.lng ?? '-',
        mapsUrl,
      ]
        .map(escapeCsvField)
        .join(',')
    );
  });

  return '\uFEFF' + lines.join('\n');
}
