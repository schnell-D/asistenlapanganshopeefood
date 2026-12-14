import type {
  AppSettings,
  OrderQualityLabel,
  StructuredOrderLog,
  Trip,
  TripDurationBreakdown,
  TripOrderItem,
  TripSource,
} from '../types/field';
import { getWibClockContext } from './fieldLogic';

export interface ScreenshotDraftCandidate {
  draftId: string;
  sourceFileName: string;
  sumber: TripSource;
  tanggal: string; // YYYY-MM-DD
  jamDiterima: string;
  jamTiba: string;
  jamDiambil: string;
  jamSelesai: string;
  orders: TripOrderItem[];
  gabungan: boolean;
  biayaPengantaran: number;
  tip: number;
  total: number;
  poin: number;
  cod: boolean;
  tagihTunai: number;
  // Evaluation flags against existing trips
  included: boolean;
  duplicateReason: 'noPesanan' | 'riwayatKey' | null;
  mergeTargetId: string | null;
  mergeTargetSummary: string | null;
}

export interface EvaluatedTripGroup {
  tanggal: string;
  dateLabel: string;
  totalRp: number;
  tripCount: number;
  orderCount: number;
  trips: Trip[];
}

const INDONESIAN_MONTHS: Record<string, string> = {
  jan: '01',
  januari: '01',
  feb: '02',
  februari: '02',
  mar: '03',
  maret: '03',
  apr: '04',
  april: '04',
  mei: '05',
  jun: '06',
  juni: '06',
  jul: '07',
  juli: '07',
  agu: '08',
  agt: '08',
  agustus: '08',
  sep: '09',
  sept: '09',
  september: '09',
  okt: '10',
  oktober: '10',
  nov: '11',
  november: '11',
  des: '12',
  desember: '12',
};

export function normalizeClockTime(raw: string | null | undefined): string {
  if (!raw || typeof raw !== 'string') return '';
  const cleaned = raw.trim().replace(/\./g, ':');
  const match = cleaned.match(/\b(\d{1,2}):(\d{2})(?::\d{2})?\b/);
  if (!match) return '';
  const hh = Number(match[1]);
  const mm = Number(match[2]);
  if (!Number.isInteger(hh) || !Number.isInteger(mm) || hh < 0 || hh > 23 || mm < 0 || mm > 59) {
    return '';
  }
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function parseTimeToMinutes(timeStr: string | null | undefined): number | null {
  const normalized = normalizeClockTime(timeStr);
  if (!normalized) return null;
  const [hh, mm] = normalized.split(':').map(Number);
  return hh * 60 + mm;
}

export function calculateClockDiffMinutes(
  startTime: string | null | undefined,
  endTime: string | null | undefined
): number {
  const start = parseTimeToMinutes(startTime);
  const end = parseTimeToMinutes(endTime);
  if (start === null || end === null) return 0;
  let diff = end - start;
  if (diff < 0) {
    diff += 1440; // Handles midnight rollover cleanly
  }
  return diff;
}

export function getCircularClockDiffMinutes(
  timeA: string | null | undefined,
  timeB: string | null | undefined
): number | null {
  const a = parseTimeToMinutes(timeA);
  const b = parseTimeToMinutes(timeB);
  if (a === null || b === null) return null;
  const raw = Math.abs(a - b);
  return Math.min(raw, 1440 - raw);
}

export function computeTripDurationBreakdown(times: {
  jamDiterima?: string;
  jamTiba?: string;
  jamDiambil?: string;
  jamSelesai?: string;
}): TripDurationBreakdown {
  const diterima = normalizeClockTime(times.jamDiterima);
  const tiba = normalizeClockTime(times.jamTiba);
  const diambil = normalizeClockTime(times.jamDiambil);
  const selesai = normalizeClockTime(times.jamSelesai);

  const menujuResto = diterima && tiba ? calculateClockDiffMinutes(diterima, tiba) : 0;
  const tunggu = tiba && diambil ? calculateClockDiffMinutes(tiba, diambil) : 0;
  const antar = diambil && selesai ? calculateClockDiffMinutes(diambil, selesai) : 0;

  let total = 0;
  if (diterima && selesai) {
    total = calculateClockDiffMinutes(diterima, selesai);
  } else {
    total = menujuResto + tunggu + antar;
  }

  return {
    menujuResto,
    tunggu,
    antar,
    total,
  };
}

export function classifyTripLabel(
  rpPerJam: number,
  durasiTotal: number,
  sumber: TripSource,
  settings: Pick<AppSettings, 'bagusRpPerHour' | 'emasRpPerHour'>
): OrderQualityLabel | null {
  if (sumber === 'riwayat' || durasiTotal <= 0) {
    return null;
  }
  if (rpPerJam >= settings.emasRpPerHour) return 'EMAS';
  if (rpPerJam >= settings.bagusRpPerHour) return 'BAGUS';
  return 'SAMPAH';
}

export function calculateTripIncomeAndRate(params: {
  sumber: TripSource;
  biayaPengantaran: number;
  tip: number;
  totalOverride?: number;
  poin: number;
  durasi: TripDurationBreakdown;
  settings: Pick<AppSettings, 'bagusRpPerHour' | 'emasRpPerHour' | 'incentivePerPoint'>;
}): {
  biayaPengantaran: number;
  tip: number;
  total: number;
  rpPerJam: number;
  label: OrderQualityLabel | null;
  lengkap: boolean;
} {
  const tip = Math.max(0, Math.round(params.tip || 0));
  let biayaPengantaran = Math.max(0, Math.round(params.biayaPengantaran || 0));

  if (
    typeof params.totalOverride === 'number' &&
    Number.isFinite(params.totalOverride) &&
    params.totalOverride > 0 &&
    biayaPengantaran === 0
  ) {
    biayaPengantaran = Math.max(0, Math.round(params.totalOverride) - tip);
  }

  // Rule: Total = biaya pengantaran + tip. Tagih tunai is NEVER counted as income.
  const total = biayaPengantaran + tip;
  const poinValueRp =
    params.settings.incentivePerPoint > 0
      ? Math.max(0, params.poin || 0) * params.settings.incentivePerPoint
      : 0;

  const hasValidDuration = params.sumber === 'rincian' && params.durasi.total > 0;
  const rpPerJam = hasValidDuration
    ? Math.round(((total + poinValueRp) / params.durasi.total) * 60)
    : 0;

  const label = classifyTripLabel(rpPerJam, params.durasi.total, params.sumber, params.settings);

  return {
    biayaPengantaran,
    tip,
    total,
    rpPerJam,
    label,
    lengkap: hasValidDuration,
  };
}

export function parseIndonesianDateToIso(
  rawText: string | null | undefined,
  fallbackIsoDate: string
): string {
  if (!rawText || typeof rawText !== 'string') return fallbackIsoDate;
  const trimmed = rawText.trim();
  if (!trimmed) return fallbackIsoDate;

  // Already YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return trimmed;
  }

  const lower = trimmed.toLowerCase();
  if (lower.includes('hari ini') || lower.includes('today')) {
    return fallbackIsoDate;
  }
  if (lower.includes('kemarin') || lower.includes('yesterday')) {
    return shiftIsoDate(fallbackIsoDate, -1);
  }

  // Match "13 Des 2026" or "Minggu, 13 Desember 2026"
  const match = lower.match(/(\d{1,2})\s+([a-z]+)\s+(\d{4})/);
  if (match) {
    const day = match[1].padStart(2, '0');
    const monthNum = INDONESIAN_MONTHS[match[2]];
    const year = match[3];
    if (monthNum) {
      return `${year}-${monthNum}-${day}`;
    }
  }

  // Match DD/MM/YYYY or DD-MM-YYYY
  const numericMatch = lower.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (numericMatch) {
    return `${numericMatch[3]}-${numericMatch[2].padStart(2, '0')}-${numericMatch[1].padStart(2, '0')}`;
  }

  return fallbackIsoDate;
}

export function shiftIsoDate(isoDate: string, deltaDays: number): string {
  const match = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return isoDate;
  const dt = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function deriveWibTimestamp(tanggal: string, timeStr: string): number {
  const cleanTime = normalizeClockTime(timeStr) || '12:00';
  const match = tanggal.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return Date.now();
  const parsed = Date.parse(`${tanggal}T${cleanTime}:00+07:00`);
  return Number.isFinite(parsed) ? parsed : Date.now();
}

export function normalizeOrderNumber(raw: string | null | undefined): string {
  if (!raw || typeof raw !== 'string') return '';
  return raw.trim().replace(/^#+/, '').toUpperCase();
}

export function buildRiwayatDuplicateKey(tanggal: string, jamSelesai: string, total: number): string {
  return `${tanggal}|${normalizeClockTime(jamSelesai)}|${Math.round(total)}`;
}

export function summarizeTripRestos(orders: TripOrderItem[]): string {
  const names = orders
    .map((o) => o.resto.trim())
    .filter((name, idx, arr) => name.length > 0 && arr.indexOf(name) === idx);
  if (names.length === 0) return '';
  return names.join(' + ');
}

export function findMatchingRiwayatForRincian(
  candidate: Pick<ScreenshotDraftCandidate, 'sumber' | 'tanggal' | 'jamSelesai' | 'total'>,
  existingTrips: Trip[]
): Trip | null {
  if (candidate.sumber !== 'rincian') return null;
  const candFinish = normalizeClockTime(candidate.jamSelesai);
  if (!candFinish || candidate.total <= 0) return null;

  for (const existing of existingTrips) {
    if (existing.sumber !== 'riwayat' && existing.lengkap) continue;
    if (existing.tanggal !== candidate.tanggal) continue;
    if (Math.round(existing.total ?? existing.tarif ?? 0) !== Math.round(candidate.total)) continue;

    const existingFinish = normalizeClockTime(existing.jamSelesai);
    const diff = getCircularClockDiffMinutes(candFinish, existingFinish);
    if (diff !== null && diff <= 2) {
      return existing;
    }
  }

  return null;
}

export function evaluateCandidatesAgainstExisting(
  candidates: ScreenshotDraftCandidate[],
  existingTrips: Trip[]
): ScreenshotDraftCandidate[] {
  const existingOrderNos = new Set<string>();
  const existingRiwayatKeys = new Set<string>();

  for (const trip of existingTrips) {
    for (const ord of trip.orders ?? []) {
      const norm = normalizeOrderNumber(ord.noPesanan);
      if (norm) existingOrderNos.add(norm);
    }
    const finish = normalizeClockTime(trip.jamSelesai);
    const total = Math.round(trip.total ?? trip.tarif ?? 0);
    if (trip.tanggal && finish && total > 0) {
      existingRiwayatKeys.add(buildRiwayatDuplicateKey(trip.tanggal, finish, total));
    }
  }

  // Also deduplicate within the same upload batch
  const batchOrderNos = new Set<string>();
  const batchRiwayatKeys = new Set<string>();

  return candidates.map((cand) => {
    const cleanFinish = normalizeClockTime(cand.jamSelesai);
    const cleanTotal = Math.round(cand.total);

    if (cand.sumber === 'rincian') {
      const orderNums = cand.orders
        .map((o) => normalizeOrderNumber(o.noPesanan))
        .filter(Boolean);

      const isDupNo =
        orderNums.length > 0 &&
        orderNums.some((num) => existingOrderNos.has(num) || batchOrderNos.has(num));

      if (isDupNo) {
        return {
          ...cand,
          duplicateReason: 'noPesanan',
          mergeTargetId: null,
          mergeTargetSummary: null,
          included: false,
        };
      }

      const mergeTarget = findMatchingRiwayatForRincian(cand, existingTrips);
      orderNums.forEach((num) => batchOrderNos.add(num));

      return {
        ...cand,
        duplicateReason: null,
        mergeTargetId: mergeTarget?.id ?? null,
        mergeTargetSummary: mergeTarget
          ? `${summarizeTripRestos(mergeTarget.orders) || mergeTarget.resto} · ${mergeTarget.jamSelesai}`
          : null,
        included: true,
      };
    }

    // Riwayat duplicate key: tanggal + jamSelesai + total
    const rKey = buildRiwayatDuplicateKey(cand.tanggal, cleanFinish, cleanTotal);
    const isDupRiwayat =
      (cleanFinish.length > 0 &&
        cleanTotal > 0 &&
        (existingRiwayatKeys.has(rKey) || batchRiwayatKeys.has(rKey))) ||
      // Also detect if an existing Rincian trip already sits within <= 2 minutes at same tanggal & total
      existingTrips.some((trip) => {
        if (trip.tanggal !== cand.tanggal) return false;
        if (Math.round(trip.total ?? trip.tarif ?? 0) !== cleanTotal) return false;
        const diff = getCircularClockDiffMinutes(cleanFinish, trip.jamSelesai);
        return diff !== null && diff <= 2;
      });

    if (isDupRiwayat) {
      return {
        ...cand,
        duplicateReason: 'riwayatKey',
        mergeTargetId: null,
        mergeTargetSummary: null,
        included: false,
      };
    }

    if (cleanFinish && cleanTotal > 0) {
      batchRiwayatKeys.add(rKey);
    }

    return {
      ...cand,
      duplicateReason: null,
      mergeTargetId: null,
      mergeTargetSummary: null,
      included: true,
    };
  });
}

export function buildTripFromCandidate(
  candidate: ScreenshotDraftCandidate,
  settings: AppSettings,
  existingTarget?: Trip
): StructuredOrderLog {
  const jamDiterima = normalizeClockTime(candidate.jamDiterima);
  const jamTiba = normalizeClockTime(candidate.jamTiba);
  const jamDiambil = normalizeClockTime(candidate.jamDiambil);
  const jamSelesai = normalizeClockTime(candidate.jamSelesai);

  // If Rincian had scrolled off restaurant name, preserve matching Riwayat resto name(s)
  const mergedOrders: TripOrderItem[] = candidate.orders.map((ord, idx) => {
    const cleanResto = ord.resto.trim();
    const fallbackExistingResto = existingTarget?.orders?.[idx]?.resto?.trim() ?? '';
    return {
      noPesanan: ord.noPesanan.trim(),
      resto: cleanResto || fallbackExistingResto,
    };
  });

  if (mergedOrders.length === 0) {
    mergedOrders.push({
      noPesanan: '',
      resto: existingTarget?.resto ?? '',
    });
  }

  const durasi = computeTripDurationBreakdown({
    jamDiterima,
    jamTiba,
    jamDiambil,
    jamSelesai,
  });

  const tagihTunai = Math.round(candidate.tagihTunai || 0);
  const cod = Boolean(candidate.cod || tagihTunai < 0);
  const gabungan = Boolean(candidate.gabungan || mergedOrders.length > 1);
  const poin = Math.max(0, candidate.poin || 0);

  const metrics = calculateTripIncomeAndRate({
    sumber: candidate.sumber,
    biayaPengantaran: candidate.biayaPengantaran,
    tip: candidate.tip,
    totalOverride: candidate.total,
    poin,
    durasi,
    settings,
  });

  const restoText = summarizeTripRestos(mergedOrders);
  const timestamp = deriveWibTimestamp(
    candidate.tanggal,
    jamSelesai || jamDiterima || '12:00'
  );

  return {
    id: existingTarget?.id ?? candidate.draftId,
    service: existingTarget?.service ?? 'Food',
    timestamp,
    lat: existingTarget?.lat ?? null,
    lng: existingTarget?.lng ?? null,
    tanggal: candidate.tanggal,
    resto: restoText,
    area: existingTarget?.area ?? 'Bogor & Ciomas',
    tarif: metrics.total,
    poin,
    cod,
    jamDiterima,
    jamTiba,
    jamDiambil,
    jamSelesai,
    durasiMenit: durasi.total,
    rpPerJam: metrics.rpPerJam,
    label: metrics.label,
    orders: mergedOrders,
    gabungan,
    biayaPengantaran: metrics.biayaPengantaran,
    tip: metrics.tip,
    total: metrics.total,
    tagihTunai,
    durasi,
    sumber: candidate.sumber,
    lengkap: metrics.lengkap,
  };
}

export function applyConfirmedCandidatesToTrips(
  candidates: ScreenshotDraftCandidate[],
  existingTrips: Trip[],
  settings: AppSettings
): {
  nextTrips: Trip[];
  addedCount: number;
  updatedCount: number;
  skippedCount: number;
} {
  let updatedList = [...existingTrips];
  let addedCount = 0;
  let updatedCount = 0;
  let skippedCount = 0;

  for (const cand of candidates) {
    if (!cand.included) {
      skippedCount += 1;
      continue;
    }

    const explicitTarget = cand.mergeTargetId
      ? updatedList.find((t) => t.id === cand.mergeTargetId)
      : undefined;
    const dynamicTarget = explicitTarget ?? findMatchingRiwayatForRincian(cand, updatedList) ?? undefined;

    const builtTrip = buildTripFromCandidate(cand, settings, dynamicTarget);

    if (dynamicTarget) {
      updatedList = updatedList.map((t) => (t.id === dynamicTarget.id ? builtTrip : t));
      updatedCount += 1;
    } else {
      updatedList = [builtTrip, ...updatedList];
      addedCount += 1;
    }
  }

  updatedList.sort((a, b) => b.timestamp - a.timestamp);

  return {
    nextTrips: updatedList,
    addedCount,
    updatedCount,
    skippedCount,
  };
}

export function formatIndonesianDateHeader(tanggal: string, todayDateKey: string): string {
  if (tanggal === todayDateKey) {
    return 'Hari Ini';
  }
  if (tanggal === shiftIsoDate(todayDateKey, -1)) {
    return 'Kemarin';
  }
  const ts = deriveWibTimestamp(tanggal, '12:00');
  return getWibClockContext(new Date(ts)).dateLabel;
}

export function groupTripsByDate(
  trips: Trip[],
  todayDateKey: string,
  incentivePerPoint = 0
): EvaluatedTripGroup[] {
  const byDate = new Map<string, Trip[]>();

  for (const trip of trips) {
    const dateKey = trip.tanggal || getWibClockContext(new Date(trip.timestamp)).dateKey;
    const bucket = byDate.get(dateKey);
    if (bucket) {
      bucket.push(trip);
    } else {
      byDate.set(dateKey, [trip]);
    }
  }

  const rate = incentivePerPoint > 0 ? incentivePerPoint : 0;

  return Array.from(byDate.entries())
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([tanggal, items]) => {
      const sortedItems = [...items].sort((a, b) => {
        const tA = a.jamSelesai || a.jamDiterima || '00:00';
        const tB = b.jamSelesai || b.jamDiterima || '00:00';
        if (tA !== tB) return tB.localeCompare(tA);
        return b.timestamp - a.timestamp;
      });
      const totalRp = sortedItems.reduce(
        (sum, t) => sum + Math.max(0, t.total ?? t.tarif ?? 0) + Math.max(0, t.poin ?? 0) * rate,
        0
      );
      const orderCount = sortedItems.reduce(
        (sum, t) => sum + Math.max(1, t.orders?.length ?? 1),
        0
      );
      return {
        tanggal,
        dateLabel: formatIndonesianDateHeader(tanggal, todayDateKey),
        totalRp,
        tripCount: sortedItems.length,
        orderCount,
        trips: sortedItems,
      };
    });
}
