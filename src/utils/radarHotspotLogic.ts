import type {
  AccuracyTier,
  DatePhase,
  GeoCoords,
  HotnessLevel,
  OrderLog,
  PersonalSpot,
  RealtimeHourContext,
  Spot,
  SpotHotspotStatus,
  TimePhase,
} from '../types/field';
import { getWibClockContext, getWibHourFromTimestamp } from './fieldLogic';

const EARTH_RADIUS_KM = 6371;
const NEARBY_SPOT_RADIUS_KM = 1.25;
const NINETY_MINUTES_MS = 90 * 60 * 1000;

function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function calculateHaversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((EARTH_RADIUS_KM * c).toFixed(2));
}

export function getRealtimeHourContext(date: Date = new Date()): RealtimeHourContext {
  const ctx = getWibClockContext(date);
  const parts = ctx.timeString.split(':').map(Number);
  const hour = parts[0] || 0;
  const minute = parts[1] || 0;

  const fmtHour = (h: number) => `${String(h).padStart(2, '0')}:00`;
  const nextHour = (hour + 1) % 24;

  let periodLabel = 'Jam Malam & Larut';
  if (hour >= 6 && hour < 10) periodLabel = 'Jam Sarapan & Pagi';
  else if (hour >= 10 && hour < 14) periodLabel = 'Jam Makan Siang';
  else if (hour >= 14 && hour < 17) periodLabel = 'Jam Sore & Kopi';
  else if (hour >= 17 && hour < 21) periodLabel = 'Puncak Makan Malam';

  return {
    hour,
    minute,
    hourKey: `${ctx.dateKey}-h-${hour}`,
    currentHourLabel: `${fmtHour(hour)} – ${fmtHour(nextHour)} WIB`,
    currentTimeLabel: `${ctx.shortTime} WIB`,
    periodLabel,
  };
}

function getSpotPeakHours(spot: Spot): Set<number> {
  const hours = new Set<number>();
  for (const slot of spot.peakTwoHourSlots) {
    const startH = (slot * 2) % 24;
    hours.add(startH);
    hours.add((startH + 1) % 24);
  }
  return hours;
}

export function getSpotActiveWindowLabel(spot: Spot, currentHour: number): string {
  const peakHours = getSpotPeakHours(spot);
  if (peakHours.size === 0) return 'Sepanjang Hari';

  const fmt = (h: number) => `${String(h % 24).padStart(2, '0')}:00`;

  // Expand contiguous peak block containing currentHour or nearest active hour
  let anchor = currentHour;
  if (!peakHours.has(anchor)) {
    for (let offset = 1; offset < 24; offset++) {
      const candidate = (currentHour + offset) % 24;
      if (peakHours.has(candidate)) {
        anchor = candidate;
        break;
      }
    }
  }

  let start = anchor;
  let guard = 0;
  while (peakHours.has((start + 23) % 24) && guard < 23) {
    start = (start + 23) % 24;
    guard++;
  }

  let end = (anchor + 1) % 24;
  guard = 0;
  while (peakHours.has(end) && guard < 23) {
    end = (end + 1) % 24;
    guard++;
  }

  return `${fmt(start)} – ${fmt(end)} WIB`;
}

export interface GpsSignalSummary {
  status: 'Tinggi' | 'Sedang' | 'Lemah' | 'Belum Aktif';
  accuracyMeters: number | null;
  label: string;
}

export function getGpsSignalQuality(coords: GeoCoords | null): GpsSignalSummary {
  if (!coords) {
    return {
      status: 'Belum Aktif',
      accuracyMeters: null,
      label: 'GPS belum aktif',
    };
  }
  const acc =
    typeof coords.accuracy === 'number' && Number.isFinite(coords.accuracy)
      ? Math.max(1, Math.round(coords.accuracy))
      : null;

  if (acc === null) {
    return {
      status: 'Sedang',
      accuracyMeters: null,
      label: 'GPS aktif',
    };
  }
  if (acc <= 35) {
    return {
      status: 'Tinggi',
      accuracyMeters: acc,
      label: `Akurat ±${acc} m`,
    };
  }
  if (acc <= 100) {
    return {
      status: 'Sedang',
      accuracyMeters: acc,
      label: `Cukup ±${acc} m`,
    };
  }
  return {
    status: 'Lemah',
    accuracyMeters: acc,
    label: `Lemah ±${acc} m`,
  };
}

export interface EvaluateHotspotsParams {
  spots: Spot[];
  orders: OrderLog[];
  personalSpots: PersonalSpot[];
  driverCoords: GeoCoords | null;
  now?: Date;
  rainMode: boolean;
  homeMode: boolean;
  timePhase: TimePhase;
  datePhase: DatePhase;
}

export function evaluateSpotHotspots(params: EvaluateHotspotsParams): SpotHotspotStatus[] {
  const {
    spots,
    orders,
    personalSpots,
    driverCoords,
    now = new Date(),
    rainMode,
    homeMode,
    timePhase,
    datePhase,
  } = params;

  const hourCtx = getRealtimeHourContext(now);
  const currentHour = hourCtx.hour;
  const nextHour = (currentHour + 1) % 24;
  const prevHour = (currentHour + 23) % 24;
  const nowMs = now.getTime();

  const evaluated = spots.map((spot) => {
    const peakHours = getSpotPeakHours(spot);
    const isExactHourPeak = peakHours.has(currentHour);
    const isUpcomingHourPeak = hourCtx.minute >= 40 && peakHours.has(nextHour);
    const isTrailingHourPeak = hourCtx.minute <= 15 && peakHours.has(prevHour);
    const isActivePhase = spot.activePhases.includes(timePhase);
    const isActiveNow = isExactHourPeak || isUpcomingHourPeak;
    const activeHourWindowLabel = getSpotActiveWindowLabel(spot, currentHour);

    // Count real logged orders near this spot:
    // 1) Recent orders in last 90 mins (live active crowd signal)
    // 2) Orders at this exact hour across history
    // 3) Overall orders near spot
    let recentOrdersIn90m = 0;
    let validatedOrdersAtHour = 0;
    let nearbyOrdersTotal = 0;

    for (const order of orders) {
      if (order.lat === null || order.lng === null) continue;
      const dist = calculateHaversineKm(spot.lat, spot.lng, order.lat, order.lng);
      if (dist <= NEARBY_SPOT_RADIUS_KM) {
        nearbyOrdersTotal += 1;
        const orderHour = getWibHourFromTimestamp(order.timestamp);
        if (orderHour === currentHour || orderHour === nextHour) {
          validatedOrdersAtHour += 1;
        }
        const ageMs = nowMs - order.timestamp;
        if (ageMs >= 0 && ageMs <= NINETY_MINUTES_MS) {
          recentOrdersIn90m += 1;
        }
      }
    }

    // Check if user marked a personal gacor spot nearby
    const nearbyPersonalCount = personalSpots.filter((ps) => {
      if (ps.lat === null || ps.lng === null) return false;
      return calculateHaversineKm(spot.lat, spot.lng, ps.lat, ps.lng) <= NEARBY_SPOT_RADIUS_KM;
    }).length;

    const distanceKm = driverCoords
      ? calculateHaversineKm(driverCoords.lat, driverCoords.lng, spot.lat, spot.lng)
      : null;

    // Average urban Bogor matic speed ~22 km/h -> ~2.7 min per km + 1 min buffer
    const etaMinutes =
      distanceKm !== null ? Math.max(1, Math.round(distanceKm * 2.7 + 1)) : null;

    // Compute realtime active hotness score (0..99) for THIS exact hour
    let hotnessScore = 40;
    if (isExactHourPeak) hotnessScore += 30;
    else if (isUpcomingHourPeak) hotnessScore += 20;
    else if (isTrailingHourPeak) hotnessScore += 12;

    if (isActivePhase) hotnessScore += 10;
    if (datePhase === 'Tanggal Muda / Promo' && spot.promoBoost) hotnessScore += 7;
    if (rainMode) {
      hotnessScore += spot.rainSafe && spot.rainBusy ? 11 : -20;
    }

    // Real-time activity boost from driver's own recent orders + same-hour history
    hotnessScore += Math.min(
      18,
      recentOrdersIn90m * 9 + validatedOrdersAtHour * 4 + nearbyPersonalCount * 3
    );

    // Practical reachability nudge when live GPS is near the spot (< 2.5 km)
    if (distanceKm !== null && distanceKm <= 2.5 && (isExactHourPeak || isActivePhase)) {
      hotnessScore += distanceKm <= 1.0 ? 5 : 2;
    }

    hotnessScore = Math.max(20, Math.min(99, hotnessScore));

    // Compute Accuracy % (Keakuratan Titik Aktif Jam Ini)
    let accuracyPercent = 58;
    if (isExactHourPeak) accuracyPercent += 17;
    else if (isUpcomingHourPeak) accuracyPercent += 11;
    if (isActivePhase) accuracyPercent += 6;
    if (rainMode && spot.rainSafe && spot.rainBusy) accuracyPercent += 5;
    accuracyPercent += Math.min(
      15,
      recentOrdersIn90m * 8 + validatedOrdersAtHour * 4 + Math.min(4, nearbyOrdersTotal * 2)
    );
    accuracyPercent += Math.min(4, nearbyPersonalCount * 2);

    if (driverCoords) {
      const gpsAcc = driverCoords.accuracy ?? 50;
      if (gpsAcc <= 35) accuracyPercent += 3;
      else if (gpsAcc > 120) accuracyPercent -= 4;
    }

    accuracyPercent = Math.max(42, Math.min(98, accuracyPercent));

    const accuracyTier: AccuracyTier =
      accuracyPercent >= 80 ? 'Tinggi' : accuracyPercent >= 65 ? 'Sedang' : 'Rendah';

    const hotnessLevel: HotnessLevel =
      hotnessScore >= 78 ? 'Sangat Ramai' : hotnessScore >= 60 ? 'Ramai' : 'Sedang';

    let reason = `Aktif jam ${activeHourWindowLabel}`;
    if (recentOrdersIn90m > 0) {
      reason = `Titik sedang ramai (${recentOrdersIn90m} order tercatat dalam 90 menit terakhir)`;
    } else if (validatedOrdersAtHour > 0) {
      reason = `Tervalidasi ${validatedOrdersAtHour} order Anda pada jam ${String(currentHour).padStart(2, '0')}:00 WIB`;
    } else if (rainMode && spot.rainSafe && spot.rainBusy) {
      reason = `Ramai saat hujan & ada tempat berteduh (${activeHourWindowLabel})`;
    } else if (isExactHourPeak) {
      reason = `Sedang jam sibuk saat ini (${activeHourWindowLabel})`;
    } else if (isUpcomingHourPeak) {
      reason = `Mulai ramai menjelang jam berikutnya (${activeHourWindowLabel})`;
    } else if (nearbyOrdersTotal > 0) {
      reason = `Didukung ${nearbyOrdersTotal} riwayat order Anda di sekitar titik`;
    }

    return {
      spot,
      rank: 0,
      hotnessScore,
      hotnessLevel,
      accuracyPercent,
      accuracyTier,
      isActiveNow,
      activeHourWindowLabel,
      recentOrdersIn90m,
      validatedOrdersInSlot: validatedOrdersAtHour,
      nearbyOrdersTotal,
      distanceKm,
      etaMinutes,
      reason,
    };
  });

  evaluated.sort((a, b) => {
    if (homeMode) {
      return a.spot.corridorOrder - b.spot.corridorOrder;
    }
    if (a.hotnessScore !== b.hotnessScore) {
      return b.hotnessScore - a.hotnessScore;
    }
    if (a.accuracyPercent !== b.accuracyPercent) {
      return b.accuracyPercent - a.accuracyPercent;
    }
    if (a.distanceKm !== null && b.distanceKm !== null && a.distanceKm !== b.distanceKm) {
      return a.distanceKm - b.distanceKm;
    }
    return a.spot.corridorOrder - b.spot.corridorOrder;
  });

  return evaluated.map((item, idx) => ({
    ...item,
    rank: idx + 1,
  }));
}

export function formatDistanceLabel(distanceKm: number | null): string {
  if (distanceKm === null) return 'Jarak —';
  if (distanceKm < 1) {
    return `${Math.round(distanceKm * 1000)} m`;
  }
  return `${distanceKm.toFixed(1)} km`;
}
