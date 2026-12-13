import { BOGOR_CIOMAS_SPOTS } from '../data/bogorSpots';
import type { OrderLog } from '../types/field';
import { getWibDateKeyFromTimestamp, getWibHourFromTimestamp } from './fieldLogic';
import { calculateHaversineKm } from './radarHotspotLogic';
import { shiftDateKey } from './weeklyTrendLogic';

export interface WeeklyHourlyBucket {
  hour: number;
  hourLabel: string;
  shortLabel: string;
  totalCount: number;
  foodCount: number;
  spxCount: number;
}

export interface WeeklySpotSummary {
  spotId: string;
  spotName: string;
  area: string;
  totalOrders: number;
  foodCount: number;
  spxCount: number;
  busyFromHour: number;
  busyToHour: number;
  busyRangeLabel: string;
  peakHourLabel: string;
  activeDaysCount: number;
}

export interface WeeklyHotspotSummary {
  startDateKey: string;
  endDateKey: string;
  totalOrdersWeek: number;
  totalFoodWeek: number;
  totalSpxWeek: number;
  activeDaysCount: number;
  primaryPeakRange: string;
  primaryPeakOrders: number;
  secondaryPeakRange: string | null;
  secondaryPeakOrders: number;
  hourlyBuckets: WeeklyHourlyBucket[];
  topSpots: WeeklySpotSummary[];
}

function fmtHour(h: number): string {
  return `${String(((h % 24) + 24) % 24).padStart(2, '0')}:00`;
}

function findBestHourWindow(
  hourCounts: number[],
  excludeHours: Set<number> = new Set()
): { startHour: number; endHour: number; count: number; rangeLabel: string } | null {
  let bestScore = 0;
  let bestStart = -1;
  let bestLen = 2;

  // Evaluate 2-hour and 3-hour contiguous windows to capture natural busy periods
  for (const len of [3, 2]) {
    for (let h = 0; h < 24; h++) {
      let overlaps = false;
      let sum = 0;
      for (let offset = 0; offset < len; offset++) {
        const hr = (h + offset) % 24;
        if (excludeHours.has(hr)) {
          overlaps = true;
          break;
        }
        sum += hourCounts[hr] || 0;
      }
      if (overlaps || sum === 0) continue;

      // Prefer compact windows if a 3-hour window adds 0 orders over a 2-hour window
      if (len === 3 && (hourCounts[h] === 0 || hourCounts[(h + 2) % 24] === 0)) {
        continue;
      }

      if (sum > bestScore) {
        bestScore = sum;
        bestStart = h;
        bestLen = len;
      }
    }
  }

  // Fallback to single busiest hour if all orders sit in 1 isolated hour
  if (bestStart === -1) {
    let maxH = -1;
    let maxVal = 0;
    for (let h = 0; h < 24; h++) {
      if (excludeHours.has(h)) continue;
      if ((hourCounts[h] || 0) > maxVal) {
        maxVal = hourCounts[h];
        maxH = h;
      }
    }
    if (maxH === -1) return null;
    bestStart = maxH;
    bestLen = 1;
    bestScore = maxVal;
  }

  const endHour = (bestStart + bestLen) % 24;
  return {
    startHour: bestStart,
    endHour,
    count: bestScore,
    rangeLabel: `${fmtHour(bestStart)} – ${fmtHour(endHour)} WIB`,
  };
}

function matchSpotForOrder(order: OrderLog): {
  spotId: string;
  spotName: string;
  area: string;
} {
  if (order.lat === null || order.lng === null) {
    return {
      spotId: 'tanpa-gps',
      spotName: 'Catatan Tanpa Koordinat GPS',
      area: 'Bogor & Ciomas',
    };
  }

  let bestSpot = BOGOR_CIOMAS_SPOTS[0];
  let bestDist = Infinity;
  for (const spot of BOGOR_CIOMAS_SPOTS) {
    const dist = calculateHaversineKm(order.lat, order.lng, spot.lat, spot.lng);
    if (dist < bestDist) {
      bestDist = dist;
      bestSpot = spot;
    }
  }

  if (bestDist <= 2.4 && bestSpot) {
    return {
      spotId: bestSpot.id,
      spotName: bestSpot.name,
      area: bestSpot.area,
    };
  }

  return {
    spotId: 'area-luar',
    spotName: 'Koridor Sekitar Bogor / Lainnya',
    area: 'Luar 12 Titik Utama',
  };
}

export function summarizeWeeklyHotspots(params: {
  orders: OrderLog[];
  todayDateKey: string;
}): WeeklyHotspotSummary {
  const { orders, todayDateKey } = params;
  const startDateKey = shiftDateKey(todayDateKey, -6);

  const weeklyOrders = orders.filter((order) => {
    const dk = getWibDateKeyFromTimestamp(order.timestamp);
    return dk >= startDateKey && dk <= todayDateKey;
  });

  const hourlyBuckets: WeeklyHourlyBucket[] = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    hourLabel: `${fmtHour(hour)} – ${fmtHour((hour + 1) % 24)} WIB`,
    shortLabel: String(hour).padStart(2, '0'),
    totalCount: 0,
    foodCount: 0,
    spxCount: 0,
  }));

  const activeDaysSet = new Set<string>();

  const spotGroupMap = new Map<
    string,
    {
      spotId: string;
      spotName: string;
      area: string;
      totalOrders: number;
      foodCount: number;
      spxCount: number;
      hourCounts: number[];
      daysSet: Set<string>;
    }
  >();

  let totalFoodWeek = 0;
  let totalSpxWeek = 0;

  for (const order of weeklyOrders) {
    const dk = getWibDateKeyFromTimestamp(order.timestamp);
    const hr = getWibHourFromTimestamp(order.timestamp);
    activeDaysSet.add(dk);

    const bucket = hourlyBuckets[hr];
    if (bucket) {
      bucket.totalCount += 1;
      if (order.service === 'Food') {
        bucket.foodCount += 1;
        totalFoodWeek += 1;
      } else {
        bucket.spxCount += 1;
        totalSpxWeek += 1;
      }
    }

    const matched = matchSpotForOrder(order);
    let grp = spotGroupMap.get(matched.spotId);
    if (!grp) {
      grp = {
        spotId: matched.spotId,
        spotName: matched.spotName,
        area: matched.area,
        totalOrders: 0,
        foodCount: 0,
        spxCount: 0,
        hourCounts: new Array<number>(24).fill(0),
        daysSet: new Set<string>(),
      };
      spotGroupMap.set(matched.spotId, grp);
    }

    grp.totalOrders += 1;
    if (order.service === 'Food') grp.foodCount += 1;
    else grp.spxCount += 1;
    grp.hourCounts[hr] += 1;
    grp.daysSet.add(dk);
  }

  const totalCounts = hourlyBuckets.map((b) => b.totalCount);
  const primary = findBestHourWindow(totalCounts);

  const excludePrimary = new Set<number>();
  if (primary) {
    let cur = primary.startHour;
    for (let i = 0; i < 4; i++) {
      excludePrimary.add(cur);
      cur = (cur + 1) % 24;
      if (cur === primary.endHour) break;
    }
  }
  const secondary = primary ? findBestHourWindow(totalCounts, excludePrimary) : null;

  const topSpots: WeeklySpotSummary[] = Array.from(spotGroupMap.values())
    .map((grp) => {
      const bestSpotWindow = findBestHourWindow(grp.hourCounts);
      let peakH = 0;
      let peakVal = -1;
      for (let h = 0; h < 24; h++) {
        if (grp.hourCounts[h] > peakVal) {
          peakVal = grp.hourCounts[h];
          peakH = h;
        }
      }

      return {
        spotId: grp.spotId,
        spotName: grp.spotName,
        area: grp.area,
        totalOrders: grp.totalOrders,
        foodCount: grp.foodCount,
        spxCount: grp.spxCount,
        busyFromHour: bestSpotWindow?.startHour ?? peakH,
        busyToHour: bestSpotWindow?.endHour ?? (peakH + 1) % 24,
        busyRangeLabel:
          bestSpotWindow?.rangeLabel ?? `${fmtHour(peakH)} – ${fmtHour((peakH + 1) % 24)} WIB`,
        peakHourLabel: `${fmtHour(peakH)} WIB`,
        activeDaysCount: grp.daysSet.size,
      };
    })
    .sort((a, b) => b.totalOrders - a.totalOrders);

  return {
    startDateKey,
    endDateKey: todayDateKey,
    totalOrdersWeek: weeklyOrders.length,
    totalFoodWeek,
    totalSpxWeek,
    activeDaysCount: activeDaysSet.size,
    primaryPeakRange: primary ? primary.rangeLabel : 'Belum ada data',
    primaryPeakOrders: primary ? primary.count : 0,
    secondaryPeakRange: secondary && secondary.count >= 2 ? secondary.rangeLabel : null,
    secondaryPeakOrders: secondary ? secondary.count : 0,
    hourlyBuckets,
    topSpots,
  };
}

export function createSampleWeeklyOrders(todayDateKey: string): OrderLog[] {
  // Build deterministic 7-day sample orders in WIB (+07:00) reflecting Bogor & Ciomas rush hours
  const templates: Array<{
    dayOffset: number;
    hourWib: number;
    minuteWib: number;
    service: 'Food' | 'SPX';
    spotId: string;
  }> = [
    { dayOffset: -6, hourWib: 11, minuteWib: 20, service: 'Food', spotId: 'taman-kencana' },
    { dayOffset: -6, hourWib: 12, minuteWib: 15, service: 'Food', spotId: 'botani-square' },
    { dayOffset: -6, hourWib: 18, minuteWib: 10, service: 'Food', spotId: 'kreteg-ciomas' },
    { dayOffset: -6, hourWib: 19, minuteWib: 25, service: 'Food', spotId: 'vila-ciomas-pagelaran' },

    { dayOffset: -5, hourWib: 9, minuteWib: 40, service: 'SPX', spotId: 'jembatan-merah' },
    { dayOffset: -5, hourWib: 11, minuteWib: 45, service: 'Food', spotId: 'taman-kencana' },
    { dayOffset: -5, hourWib: 12, minuteWib: 30, service: 'Food', spotId: 'botani-square' },
    { dayOffset: -5, hourWib: 18, minuteWib: 35, service: 'Food', spotId: 'gunung-batu' },
    { dayOffset: -5, hourWib: 19, minuteWib: 15, service: 'Food', spotId: 'vila-ciomas-pagelaran' },

    { dayOffset: -4, hourWib: 12, minuteWib: 5, service: 'Food', spotId: 'taman-kencana' },
    { dayOffset: -4, hourWib: 13, minuteWib: 10, service: 'SPX', spotId: 'air-mancur' },
    { dayOffset: -4, hourWib: 17, minuteWib: 50, service: 'Food', spotId: 'kreteg-ciomas' },
    { dayOffset: -4, hourWib: 18, minuteWib: 45, service: 'Food', spotId: 'kreteg-ciomas' },

    { dayOffset: -3, hourWib: 11, minuteWib: 15, service: 'Food', spotId: 'botani-square' },
    { dayOffset: -3, hourWib: 12, minuteWib: 40, service: 'Food', spotId: 'taman-kencana' },
    { dayOffset: -3, hourWib: 18, minuteWib: 20, service: 'Food', spotId: 'vila-ciomas-pagelaran' },
    { dayOffset: -3, hourWib: 19, minuteWib: 30, service: 'Food', spotId: 'vila-ciomas-pagelaran' },
    { dayOffset: -3, hourWib: 20, minuteWib: 10, service: 'SPX', spotId: 'kreteg-ciomas' },

    { dayOffset: -2, hourWib: 10, minuteWib: 30, service: 'SPX', spotId: 'air-mancur' },
    { dayOffset: -2, hourWib: 12, minuteWib: 20, service: 'Food', spotId: 'botani-square' },
    { dayOffset: -2, hourWib: 18, minuteWib: 5, service: 'Food', spotId: 'kreteg-ciomas' },
    { dayOffset: -2, hourWib: 19, minuteWib: 10, service: 'Food', spotId: 'gunung-batu' },

    { dayOffset: -1, hourWib: 11, minuteWib: 35, service: 'Food', spotId: 'taman-kencana' },
    { dayOffset: -1, hourWib: 12, minuteWib: 50, service: 'Food', spotId: 'botani-square' },
    { dayOffset: -1, hourWib: 17, minuteWib: 40, service: 'SPX', spotId: 'kreteg-ciomas' },
    { dayOffset: -1, hourWib: 18, minuteWib: 55, service: 'Food', spotId: 'vila-ciomas-pagelaran' },
    { dayOffset: -1, hourWib: 19, minuteWib: 40, service: 'Food', spotId: 'vila-ciomas-pagelaran' },

    { dayOffset: 0, hourWib: 11, minuteWib: 50, service: 'Food', spotId: 'taman-kencana' },
    { dayOffset: 0, hourWib: 18, minuteWib: 15, service: 'Food', spotId: 'kreteg-ciomas' },
  ];

  return templates.map((item, idx) => {
    const dk = shiftDateKey(todayDateKey, item.dayOffset);
    const hh = String(item.hourWib).padStart(2, '0');
    const mm = String(item.minuteWib).padStart(2, '0');
    const timestamp = new Date(`${dk}T${hh}:${mm}:00+07:00`).getTime();
    const spot = BOGOR_CIOMAS_SPOTS.find((s) => s.id === item.spotId) ?? BOGOR_CIOMAS_SPOTS[0];
    return {
      id: `sample-week-${idx}`,
      service: item.service,
      timestamp,
      lat: spot.lat,
      lng: spot.lng,
    };
  });
}
