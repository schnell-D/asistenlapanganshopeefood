import type {
  AppSettings,
  DailyFinance,
  OrderLog,
  OrderQualityLabel,
  PopupEvaluationRecord,
  ServiceType,
  StructuredOrderLog,
  TripDurationBreakdown,
  TripOrderItem,
  TripSource,
} from '../types/field';
import { getWibClockContext, getWibDateKeyFromTimestamp, getWibHourFromTimestamp } from './fieldLogic';
import { findNearestBogorZoneName } from './heatmapLogic';
import { DEFAULT_GEMINI_MODEL } from './geminiScreenshotService';
import {
  classifyTripLabel,
  computeTripDurationBreakdown,
  normalizeClockTime,
  parseTimeToMinutes,
  summarizeTripRestos,
} from './tripLogic';

export const DEFAULT_APP_SETTINGS: AppSettings = {
  fuelPricePerLiter: 10000,
  fuelKmPerLiter: 40,
  dailyTarget: 500000,
  bagusRpPerHour: 20000,
  emasRpPerHour: 24000,
  incentivePerPoint: 0,
  defaultSingleDurationMin: 25,
  defaultGabunganDurationMin: 40,
  defaultAddonDurationMin: 12,
  geminiApiKey: '',
  geminiModel: DEFAULT_GEMINI_MODEL,
  thresholdsV11Migrated: true,
};

export function sanitizeSettings(raw: Partial<AppSettings> | null | undefined): AppSettings {
  if (!raw) return { ...DEFAULT_APP_SETTINGS };
  const numOr = (val: unknown, fallback: number, min = 0) => {
    const n = typeof val === 'number' ? val : Number(val);
    return Number.isFinite(n) && n >= min ? Math.round(n) : fallback;
  };
  const bagus = numOr(raw.bagusRpPerHour, DEFAULT_APP_SETTINGS.bagusRpPerHour, 0);
  const emasRaw = numOr(raw.emasRpPerHour, DEFAULT_APP_SETTINGS.emasRpPerHour, 0);

  return {
    fuelPricePerLiter: numOr(raw.fuelPricePerLiter, DEFAULT_APP_SETTINGS.fuelPricePerLiter, 1000),
    fuelKmPerLiter: Math.max(1, numOr(raw.fuelKmPerLiter, DEFAULT_APP_SETTINGS.fuelKmPerLiter, 1)),
    dailyTarget: Math.max(10000, numOr(raw.dailyTarget, DEFAULT_APP_SETTINGS.dailyTarget, 10000)),
    bagusRpPerHour: bagus,
    emasRpPerHour: Math.max(bagus, emasRaw),
    incentivePerPoint: numOr(raw.incentivePerPoint, DEFAULT_APP_SETTINGS.incentivePerPoint, 0),
    defaultSingleDurationMin: Math.max(
      1,
      numOr(raw.defaultSingleDurationMin, DEFAULT_APP_SETTINGS.defaultSingleDurationMin, 1)
    ),
    defaultGabunganDurationMin: Math.max(
      1,
      numOr(raw.defaultGabunganDurationMin, DEFAULT_APP_SETTINGS.defaultGabunganDurationMin, 1)
    ),
    defaultAddonDurationMin: Math.max(
      1,
      numOr(raw.defaultAddonDurationMin, DEFAULT_APP_SETTINGS.defaultAddonDurationMin, 1)
    ),
    geminiApiKey: typeof raw.geminiApiKey === 'string' ? raw.geminiApiKey.trim() : '',
    geminiModel:
      typeof raw.geminiModel === 'string' && raw.geminiModel.trim()
        ? raw.geminiModel.trim()
        : DEFAULT_GEMINI_MODEL,
    thresholdsV11Migrated: raw.thresholdsV11Migrated ?? true,
  };
}

export function migrateSavedSettings(raw: Partial<AppSettings> | null | undefined): {
  settings: AppSettings;
  migrated: boolean;
} {
  if (!raw) {
    return { settings: { ...DEFAULT_APP_SETTINGS }, migrated: false };
  }

  let migrated = false;
  const patched: Partial<AppSettings> = { ...raw };

  // Automatic migration for legacy v1.0 users still holding old 25000 / 35000 defaults
  if (
    raw.thresholdsV11Migrated !== true &&
    raw.bagusRpPerHour === 25000 &&
    raw.emasRpPerHour === 35000
  ) {
    patched.bagusRpPerHour = DEFAULT_APP_SETTINGS.bagusRpPerHour; // 20000
    patched.emasRpPerHour = DEFAULT_APP_SETTINGS.emasRpPerHour; // 24000
    patched.thresholdsV11Migrated = true;
    migrated = true;
  } else if (raw.thresholdsV11Migrated !== true) {
    patched.thresholdsV11Migrated = true;
    migrated = true;
  }

  return {
    settings: sanitizeSettings(patched),
    migrated,
  };
}

export function classifyOrderLabel(
  rpPerHour: number,
  settings: Pick<AppSettings, 'bagusRpPerHour' | 'emasRpPerHour'>
): OrderQualityLabel {
  if (rpPerHour >= settings.emasRpPerHour) return 'EMAS';
  if (rpPerHour >= settings.bagusRpPerHour) return 'BAGUS';
  return 'SAMPAH';
}

export function calculateOrderMetrics(
  input: {
    tarif: number;
    poin: number;
    durasiMenit: number;
  },
  settings: Pick<AppSettings, 'bagusRpPerHour' | 'emasRpPerHour' | 'incentivePerPoint'>
): {
  durasiMenit: number;
  rpPerJam: number;
  label: OrderQualityLabel;
} {
  const durasiMenit = Math.max(0, Math.round(input.durasiMenit));
  const tarif = Math.max(0, Math.round(input.tarif));
  const poin = Math.max(0, input.poin);
  const poinBonus = settings.incentivePerPoint > 0 ? poin * settings.incentivePerPoint : 0;
  const totalValue = tarif + poinBonus;
  const rpPerJam = durasiMenit > 0 ? Math.round((totalValue / durasiMenit) * 60) : 0;

  return {
    durasiMenit,
    rpPerJam,
    label: classifyOrderLabel(rpPerJam, settings),
  };
}

export function createStructuredOrder(
  params: {
    id: string;
    service: ServiceType;
    timestamp: number;
    lat: number | null;
    lng: number | null;
    resto?: string;
    area?: string;
    tarif?: number;
    poin?: number;
    cod?: boolean;
    jamTiba?: string;
    jamDiambil?: string;
    jamSelesai?: string;
    durasiMenit?: number;
    orders?: TripOrderItem[];
    gabungan?: boolean;
    biayaPengantaran?: number;
    tip?: number;
    tagihTunai?: number;
    sumber?: TripSource;
  },
  settings: AppSettings = DEFAULT_APP_SETTINGS
): StructuredOrderLog {
  const clock = getWibClockContext(new Date(params.timestamp));
  const tip = Math.max(0, Math.round(params.tip ?? 0));
  const biayaPengantaran = Math.max(
    0,
    Math.round(params.biayaPengantaran ?? Math.max(0, (params.tarif ?? 0) - tip))
  );
  const total = biayaPengantaran + tip;
  const poin = Math.max(0, params.poin ?? 0);
  const tagihTunai = Math.round(params.tagihTunai ?? 0);
  const cod = Boolean(params.cod || tagihTunai < 0);

  const jamDiterima = clock.shortTime;
  const jamTiba = normalizeClockTime(params.jamTiba);
  const jamDiambil = normalizeClockTime(params.jamDiambil);
  const jamSelesai = normalizeClockTime(params.jamSelesai);

  const computedBreakdown = computeTripDurationBreakdown({
    jamDiterima,
    jamTiba,
    jamDiambil,
    jamSelesai,
  });
  const durasiMenit =
    typeof params.durasiMenit === 'number' && params.durasiMenit > 0
      ? Math.round(params.durasiMenit)
      : computedBreakdown.total;
  const durasi: TripDurationBreakdown = {
    ...computedBreakdown,
    total: durasiMenit,
  };

  const sumber: TripSource =
    params.sumber ?? (durasiMenit > 0 ? 'rincian' : 'riwayat');
  const lengkap = sumber === 'rincian' && durasiMenit > 0;

  const poinBonus = settings.incentivePerPoint > 0 ? poin * settings.incentivePerPoint : 0;
  const rpPerJam = lengkap ? Math.round(((total + poinBonus) / durasiMenit) * 60) : 0;
  const label = classifyTripLabel(rpPerJam, durasiMenit, sumber, settings);

  const defaultResto = params.service === 'Food' ? 'Order ShopeeFood' : 'Order SPX Instant';
  const resto = params.resto?.trim() || defaultResto;
  const orders: TripOrderItem[] =
    params.orders && params.orders.length > 0
      ? params.orders
      : [{ noPesanan: '', resto }];
  const defaultArea =
    params.lat !== null && params.lng !== null
      ? findNearestBogorZoneName(params.lat, params.lng)
      : 'Bogor & Ciomas';

  return {
    id: params.id,
    service: params.service,
    timestamp: params.timestamp,
    lat: params.lat,
    lng: params.lng,
    tanggal: clock.dateKey,
    resto: summarizeTripRestos(orders) || resto,
    area: params.area?.trim() || defaultArea,
    tarif: total,
    poin,
    cod,
    jamDiterima,
    jamTiba,
    jamDiambil,
    jamSelesai,
    durasiMenit,
    rpPerJam,
    label,
    orders,
    gabungan: Boolean(params.gabungan || orders.length > 1),
    biayaPengantaran,
    tip,
    total,
    tagihTunai,
    durasi,
    sumber,
    lengkap,
  };
}

function isValidQualityLabel(value: unknown): value is OrderQualityLabel {
  return value === 'EMAS' || value === 'BAGUS' || value === 'SAMPAH';
}

export function migrateLegacyOrders(
  rawOrders: unknown[],
  settings: AppSettings = DEFAULT_APP_SETTINGS
): { orders: StructuredOrderLog[]; migrated: boolean } {
  let migrated = false;
  const normalized: StructuredOrderLog[] = [];

  for (const item of rawOrders) {
    if (!item || typeof item !== 'object') {
      migrated = true;
      continue;
    }
    const raw = item as Partial<OrderLog>;
    const service: ServiceType = raw.service === 'SPX' ? 'SPX' : 'Food';
    const timestamp =
      typeof raw.timestamp === 'number' && Number.isFinite(raw.timestamp)
        ? raw.timestamp
        : Date.now();
    const lat = typeof raw.lat === 'number' && Number.isFinite(raw.lat) ? raw.lat : null;
    const lng = typeof raw.lng === 'number' && Number.isFinite(raw.lng) ? raw.lng : null;
    const clock = getWibClockContext(new Date(timestamp));

    const hasDurasiObj =
      Boolean(raw.durasi) &&
      typeof raw.durasi?.total === 'number' &&
      Number.isFinite(raw.durasi.total) &&
      typeof raw.durasi?.menujuResto === 'number' &&
      Number.isFinite(raw.durasi.menujuResto) &&
      typeof raw.durasi?.tunggu === 'number' &&
      Number.isFinite(raw.durasi.tunggu) &&
      typeof raw.durasi?.antar === 'number' &&
      Number.isFinite(raw.durasi.antar);

    const needsMigration =
      typeof raw.tanggal !== 'string' ||
      typeof raw.resto !== 'string' ||
      typeof raw.area !== 'string' ||
      typeof raw.tarif !== 'number' ||
      typeof raw.poin !== 'number' ||
      typeof raw.cod !== 'boolean' ||
      typeof raw.jamDiterima !== 'string' ||
      typeof raw.jamTiba !== 'string' ||
      typeof raw.jamDiambil !== 'string' ||
      typeof raw.jamSelesai !== 'string' ||
      typeof raw.durasiMenit !== 'number' ||
      typeof raw.rpPerJam !== 'number' ||
      !Array.isArray(raw.orders) ||
      typeof raw.gabungan !== 'boolean' ||
      typeof raw.biayaPengantaran !== 'number' ||
      typeof raw.tip !== 'number' ||
      typeof raw.total !== 'number' ||
      typeof raw.tagihTunai !== 'number' ||
      !hasDurasiObj ||
      (raw.sumber !== 'rincian' && raw.sumber !== 'riwayat') ||
      typeof raw.lengkap !== 'boolean' ||
      (raw.label !== null && !isValidQualityLabel(raw.label));

    if (needsMigration) {
      migrated = true;
    }

    const defaultResto =
      service === 'Food' ? 'Order ShopeeFood' : 'Order SPX Instant';
    const rawResto =
      typeof raw.resto === 'string' ? raw.resto.trim() : defaultResto;

    const ordersList: TripOrderItem[] =
      Array.isArray(raw.orders) && raw.orders.length > 0
        ? raw.orders.map((o) => ({
            noPesanan: typeof o?.noPesanan === 'string' ? o.noPesanan : '',
            resto: typeof o?.resto === 'string' ? o.resto : rawResto,
          }))
        : [{ noPesanan: '', resto: rawResto }];

    const tip =
      typeof raw.tip === 'number' && Number.isFinite(raw.tip)
        ? Math.max(0, Math.round(raw.tip))
        : 0;
    const rawTotal =
      typeof raw.total === 'number' && Number.isFinite(raw.total)
        ? Math.max(0, Math.round(raw.total))
        : typeof raw.tarif === 'number' && Number.isFinite(raw.tarif)
        ? Math.max(0, Math.round(raw.tarif))
        : 0;
    const biayaPengantaran =
      typeof raw.biayaPengantaran === 'number' && Number.isFinite(raw.biayaPengantaran)
        ? Math.max(0, Math.round(raw.biayaPengantaran))
        : Math.max(0, rawTotal - tip);
    const total = biayaPengantaran + tip;

    const poin =
      typeof raw.poin === 'number' && Number.isFinite(raw.poin) ? Math.max(0, raw.poin) : 0;
    const tagihTunai =
      typeof raw.tagihTunai === 'number' && Number.isFinite(raw.tagihTunai)
        ? Math.round(raw.tagihTunai)
        : 0;
    const cod = typeof raw.cod === 'boolean' ? raw.cod || tagihTunai < 0 : tagihTunai < 0;

    const jamDiterima =
      typeof raw.jamDiterima === 'string' && raw.jamDiterima
        ? raw.jamDiterima
        : raw.sumber === 'riwayat'
        ? ''
        : clock.shortTime;
    const jamTiba = typeof raw.jamTiba === 'string' ? raw.jamTiba : '';
    const jamDiambil = typeof raw.jamDiambil === 'string' ? raw.jamDiambil : '';
    const jamSelesai = typeof raw.jamSelesai === 'string' ? raw.jamSelesai : '';

    const breakdownFromTimes = computeTripDurationBreakdown({
      jamDiterima,
      jamTiba,
      jamDiambil,
      jamSelesai,
    });

    const durasiTotal = hasDurasiObj
      ? Math.max(0, Math.round(raw.durasi!.total))
      : typeof raw.durasiMenit === 'number' && Number.isFinite(raw.durasiMenit) && raw.durasiMenit > 0
      ? Math.round(raw.durasiMenit)
      : breakdownFromTimes.total;

    const durasi: TripDurationBreakdown = hasDurasiObj
      ? {
          menujuResto: Number.isFinite(raw.durasi?.menujuResto)
            ? Math.max(0, Math.round(raw.durasi!.menujuResto))
            : breakdownFromTimes.menujuResto,
          tunggu: Number.isFinite(raw.durasi?.tunggu)
            ? Math.max(0, Math.round(raw.durasi!.tunggu))
            : breakdownFromTimes.tunggu,
          antar: Number.isFinite(raw.durasi?.antar)
            ? Math.max(0, Math.round(raw.durasi!.antar))
            : breakdownFromTimes.antar,
          total: durasiTotal,
        }
      : {
          ...breakdownFromTimes,
          total: durasiTotal,
        };

    const sumber: TripSource =
      raw.sumber === 'rincian' || raw.sumber === 'riwayat'
        ? raw.sumber
        : durasiTotal > 0
        ? 'rincian'
        : 'riwayat';
    const lengkap = sumber === 'rincian' && durasiTotal > 0;

    const poinBonus = settings.incentivePerPoint > 0 ? poin * settings.incentivePerPoint : 0;
    const rpPerJam = lengkap
      ? typeof raw.rpPerJam === 'number' && Number.isFinite(raw.rpPerJam) && raw.rpPerJam > 0
        ? Math.round(raw.rpPerJam)
        : Math.round(((total + poinBonus) / durasiTotal) * 60)
      : 0;

    const label = !lengkap
      ? null
      : isValidQualityLabel(raw.label)
      ? raw.label
      : classifyTripLabel(rpPerJam, durasiTotal, sumber, settings);

    normalized.push({
      id: typeof raw.id === 'string' && raw.id ? raw.id : `${timestamp}-${normalized.length}`,
      service,
      timestamp,
      lat,
      lng,
      tanggal: typeof raw.tanggal === 'string' && raw.tanggal ? raw.tanggal : clock.dateKey,
      resto: summarizeTripRestos(ordersList) || rawResto,
      area:
        typeof raw.area === 'string' && raw.area
          ? raw.area
          : lat !== null && lng !== null
          ? findNearestBogorZoneName(lat, lng)
          : 'Bogor & Ciomas',
      tarif: total,
      poin,
      cod,
      jamDiterima,
      jamTiba,
      jamDiambil,
      jamSelesai,
      durasiMenit: durasiTotal,
      rpPerJam,
      label,
      orders: ordersList,
      gabungan:
        typeof raw.gabungan === 'boolean' ? raw.gabungan || ordersList.length > 1 : ordersList.length > 1,
      biayaPengantaran,
      tip,
      total,
      tagihTunai,
      durasi,
      sumber,
      lengkap,
    });
  }

  return { orders: normalized, migrated };
}

export interface HourlyIncomePoint {
  hour: number;
  label: string;
  incomeRp: number;
  cumulativeRp: number;
  orderCount: number;
}

export interface HomeDashboardStats {
  todayIncomeRp: number;
  orderCount: number;
  targetRp: number;
  remainingRp: number;
  progressPercent: number;
  hourlySeries: HourlyIncomePoint[];
  stats: {
    emas: number;
    bagus: number;
    diterima: number;
    order: number;
  };
}

function getTripHourBucket(trip: OrderLog): number {
  const finishMin = parseTimeToMinutes(trip.jamSelesai);
  if (finishMin !== null) return Math.floor(finishMin / 60);
  const acceptMin = parseTimeToMinutes(trip.jamDiterima);
  if (acceptMin !== null) return Math.floor(acceptMin / 60);
  return getWibHourFromTimestamp(trip.timestamp);
}

export function computeHomeDashboardStats(params: {
  orders: OrderLog[];
  popupEvaluations?: PopupEvaluationRecord[];
  finance: DailyFinance;
  settings: AppSettings;
  todayDateKey: string;
  currentHourWib?: number;
}): HomeDashboardStats {
  const {
    orders,
    popupEvaluations = [],
    finance,
    settings,
    todayDateKey,
    currentHourWib,
  } = params;

  const todayTrips = orders.filter(
    (order) => (order.tanggal || getWibDateKeyFromTimestamp(order.timestamp)) === todayDateKey
  );

  const incentiveRate = settings.incentivePerPoint > 0 ? settings.incentivePerPoint : 0;
  let tripsRevenueRp = 0;
  let totalOrdersCount = 0;

  const hourTotals = new Array<number>(24).fill(0);
  const hourCounts = new Array<number>(24).fill(0);

  for (const trip of todayTrips) {
    const baseTotal = Math.max(0, trip.total ?? trip.tarif ?? 0);
    const poinBonus = Math.max(0, trip.poin ?? 0) * incentiveRate;
    const tripRp = baseTotal + poinBonus;
    tripsRevenueRp += tripRp;

    const indOrders = Math.max(1, trip.orders?.length ?? 1);
    totalOrdersCount += indOrders;

    const hour = getTripHourBucket(trip);
    hourTotals[hour] += tripRp;
    hourCounts[hour] += indOrders;
  }

  // Tahap 3: Beranda stat row reflects today's popup order evaluations
  const todayEvals = popupEvaluations.filter((ev) => ev.tanggal === todayDateKey);
  let evalEmas = 0;
  let evalBagus = 0;
  let evalDiterima = 0;
  for (const ev of todayEvals) {
    if (ev.label === 'EMAS') evalEmas += 1;
    else if (ev.label === 'BAGUS') evalBagus += 1;
    if (ev.keputusan === 'AMBIL') evalDiterima += 1;
  }

  const grossFinanceRp = Math.max(0, finance.grossIncome);
  const todayIncomeRp =
    tripsRevenueRp > 0
      ? Math.max(tripsRevenueRp, grossFinanceRp)
      : grossFinanceRp;

  // If today's income comes from finance.grossIncome while trips have Rp0,
  // distribute cleanly across logged trip hours (or anchor on currentHourWib).
  if (tripsRevenueRp === 0 && grossFinanceRp > 0) {
    if (todayTrips.length > 0) {
      const perTripShare = Math.round(grossFinanceRp / todayTrips.length);
      todayTrips.forEach((trip, index) => {
        const hour = getTripHourBucket(trip);
        const amount =
          index === todayTrips.length - 1
            ? grossFinanceRp - perTripShare * (todayTrips.length - 1)
            : perTripShare;
        hourTotals[hour] += amount;
      });
    } else {
      const anchorHour =
        typeof currentHourWib === 'number' && currentHourWib >= 0 && currentHourWib <= 23
          ? currentHourWib
          : 12;
      hourTotals[anchorHour] = grossFinanceRp;
    }
  }

  // Clean display window for today's hourly line chart (06:00..22:00 expanded if activity outside window)
  let minHour = 6;
  let maxHour = 22;
  for (let h = 0; h < 24; h++) {
    if (hourTotals[h] > 0 || hourCounts[h] > 0) {
      minHour = Math.min(minHour, h);
      maxHour = Math.max(maxHour, h);
    }
  }

  const hourlySeries: HourlyIncomePoint[] = [];
  let runningTotal = 0;
  for (let h = minHour; h <= maxHour; h++) {
    runningTotal += hourTotals[h];
    hourlySeries.push({
      hour: h,
      label: `${String(h).padStart(2, '0')}:00`,
      incomeRp: hourTotals[h],
      cumulativeRp: runningTotal,
      orderCount: hourCounts[h],
    });
  }

  const targetRp = Math.max(1, settings.dailyTarget || finance.dailyTarget || 500000);
  const remainingRp = Math.max(0, targetRp - todayIncomeRp);
  const progressPercent = Math.max(
    0,
    Math.min(100, Math.round((todayIncomeRp / targetRp) * 100))
  );

  return {
    todayIncomeRp,
    orderCount: totalOrdersCount,
    targetRp,
    remainingRp,
    progressPercent,
    hourlySeries,
    stats: {
      emas: evalEmas,
      bagus: evalBagus,
      diterima: evalDiterima,
      order: todayEvals.length,
    },
  };
}
