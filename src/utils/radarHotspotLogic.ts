import type {
  AccuracyTier,
  DatePhase,
  GeoCoords,
  HotnessLevel,
  OrderLog,
  PersonalSpot,
  Spot,
  SpotHotspotStatus,
  TimePhase,
  TwoHourSlotInfo,
} from '../types/field';
import { getWibClockContext, getWibHourFromTimestamp } from './fieldLogic';

const EARTH_RADIUS_KM = 6371;
const NEARBY_SPOT_RADIUS_KM = 1.25;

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

export function getTwoHourSlotContext(date: Date = new Date()): TwoHourSlotInfo {
  const ctx = getWibClockContext(date);
  const parts = ctx.timeString.split(':').map(Number);
  const hour = parts[0] || 0;
  const minute = parts[1] || 0;
  const second = parts[2] || 0;

  const slotIndex = Math.floor(hour / 2);
  const startHour = slotIndex * 2;
  const endHour = (startHour + 2) % 24;

  const fmtHour = (h: number) => `${String(h).padStart(2, '0')}:00`;
  const slotLabel = `${fmtHour(startHour)} – ${fmtHour(endHour)} WIB`;
  const lastUpdatedLabel = `${fmtHour(startHour)} WIB`;

  const secondsIntoSlot = (hour - startHour) * 3600 + minute * 60 + second;
  const secondsUntilNextUpdate = Math.max(1, 7200 - secondsIntoSlot);

  const remH = Math.floor(secondsUntilNextUpdate / 3600);
  const remM = Math.floor((secondsUntilNextUpdate % 3600) / 60);
  const remS = secondsUntilNextUpdate % 60;
  const countdownLabel = `${String(remH).padStart(2, '0')}:${String(remM).padStart(
    2,
    '0'
  )}:${String(remS).padStart(2, '0')}`;

  return {
    slotIndex,
    slotKey: `${ctx.dateKey}-slot-${slotIndex}`,
    startHour,
    endHour,
    slotLabel,
    lastUpdatedLabel,
    secondsUntilNextUpdate,
    countdownLabel,
  };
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
  const acc = typeof coords.accuracy === 'number' && Number.isFinite(coords.accuracy)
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

  const slot = getTwoHourSlotContext(now);
  const prevSlotIndex = (slot.slotIndex + 11) % 12;

  const evaluated = spots.map((spot) => {
    const isPeakTwoHour = spot.peakTwoHourSlots.includes(slot.slotIndex);
    const isAdjacentTwoHour = spot.peakTwoHourSlots.includes(prevSlotIndex);
    const isActivePhase = spot.activePhases.includes(timePhase);

    // Count real logged orders near this spot (in this 2-hour slot vs overall)
    let validatedOrdersInSlot = 0;
    let nearbyOrdersTotal = 0;
    for (const order of orders) {
      if (order.lat === null || order.lng === null) continue;
      const dist = calculateHaversineKm(spot.lat, spot.lng, order.lat, order.lng);
      if (dist <= NEARBY_SPOT_RADIUS_KM) {
        nearbyOrdersTotal += 1;
        const orderSlot = Math.floor(getWibHourFromTimestamp(order.timestamp) / 2);
        if (orderSlot === slot.slotIndex) {
          validatedOrdersInSlot += 1;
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

    // Compute 2-hour hotness score (0..100)
    let hotnessScore = 44;
    if (isPeakTwoHour) hotnessScore += 28;
    else if (isAdjacentTwoHour) hotnessScore += 14;
    if (isActivePhase) hotnessScore += 10;
    if (datePhase === 'Tanggal Muda / Promo' && spot.promoBoost) hotnessScore += 8;
    if (rainMode) {
      hotnessScore += spot.rainSafe && spot.rainBusy ? 10 : -18;
    }
    hotnessScore += Math.min(14, validatedOrdersInSlot * 6 + nearbyPersonalCount * 3);
    hotnessScore = Math.max(20, Math.min(99, hotnessScore));

    // Compute Accuracy % (Keakuratan Titik Ramai)
    let accuracyPercent = 58;
    if (isPeakTwoHour) accuracyPercent += 16;
    if (isActivePhase) accuracyPercent += 6;
    if (rainMode && spot.rainSafe && spot.rainBusy) accuracyPercent += 5;
    accuracyPercent += Math.min(14, validatedOrdersInSlot * 7 + Math.min(4, nearbyOrdersTotal * 2));
    accuracyPercent += Math.min(4, nearbyPersonalCount * 2);

    // Slight precision boost when live GPS is accurate & spot is close enough to verify on road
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

    let reason = `Pola jam ${slot.slotLabel}`;
    if (validatedOrdersInSlot > 0) {
      reason = `Tervalidasi ${validatedOrdersInSlot} order Anda pada blok ${slot.slotLabel}`;
    } else if (rainMode && spot.rainSafe && spot.rainBusy) {
      reason = `Ramai saat hujan & ada tempat berteduh (${slot.slotLabel})`;
    } else if (isPeakTwoHour) {
      reason = `Jam sibuk terprediksi (${slot.slotLabel})`;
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
      isPeakTwoHour,
      validatedOrdersInSlot,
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
