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
import { normalizeQualityLabel } from './labelConfig';
import {
  classifyByRpPerHour,
  computeTargetMetrics,
  DEFAULT_CUAN_FACTOR,
  DEFAULT_DAILY_FUEL_COST,
  DEFAULT_DAILY_ON_BID_HOURS,
  DEFAULT_MONTHLY_NET_TARGET,
  DEFAULT_WORK_DAYS_PER_MONTH,
  selectDailyGrossRevenue,
} from './targetAndOnBidLogic';
import {
  classifyTripLabel,
  computeTripDurationBreakdown,
  normalizeClockTime,
  parseTimeToMinutes,
  summarizeTripRestos,
} from './tripLogic';

const INITIAL_TARGET_METRICS = computeTargetMetrics({
  monthlyNetTarget: DEFAULT_MONTHLY_NET_TARGET,
  workDaysPerMonth: DEFAULT_WORK_DAYS_PER_MONTH,
  dailyOnBidHours: DEFAULT_DAILY_ON_BID_HOURS,
  dailyFuelCost: DEFAULT_DAILY_FUEL_COST,
  cuanFactor: DEFAULT_CUAN_FACTOR,
  manualThresholdsEnabled: false,
});

export const DEFAULT_APP_SETTINGS: AppSettings = {
  fuelPricePerLiter: 10000,
  fuelKmPerLiter: 40,
  dailyTarget: 500000,
  monthlyNetTarget: DEFAULT_MONTHLY_NET_TARGET,
  workDaysPerMonth: DEFAULT_WORK_DAYS_PER_MONTH,
  dailyOnBidHours: DEFAULT_DAILY_ON_BID_HOURS,
  dailyFuelCost: DEFAULT_DAILY_FUEL_COST,
  cuanFactor: DEFAULT_CUAN_FACTOR,
  manualThresholdsEnabled: false,
  manualStandarRpPerHour: INITIAL_TARGET_METRICS.targetRpPerHour, // 37769
  manualCuanRpPerHour: INITIAL_TARGET_METRICS.cuanThreshold, // 47211
  bagusRpPerHour: INITIAL_TARGET_METRICS.standarThreshold,
  emasRpPerHour: INITIAL_TARGET_METRICS.cuanThreshold,
  incentivePerPoint: 0,
  defaultSingleDurationMin: 25,
  defaultGabunganDurationMin: 40,
  defaultAddonDurationMin: 12,
  geminiApiKey: '',
  geminiModel: DEFAULT_GEMINI_MODEL,
  thresholdsV11Migrated: true,
  targetV16Migrated: true,
};

export function sanitizeSettings(raw: Partial<AppSettings> | null | undefined): AppSettings {
  if (!raw) return { ...DEFAULT_APP_SETTINGS };
  const intOr = (val: unknown, fallback: number, min = 0) => {
    const n = typeof val === 'number' ? val : Number(val);
    return Number.isFinite(n) && n >= min ? Math.round(n) : fallback;
  };
  const floatOr = (val: unknown, fallback: number, min = 0, decimals = 2) => {
    const n = typeof val === 'number' ? val : Number(val);
    if (!Number.isFinite(n) || n < min) return fallback;
    const factor = 10 ** decimals;
    return Math.round(n * factor) / factor;
  };

  const monthlyNetTarget = intOr(raw.monthlyNetTarget, DEFAULT_APP_SETTINGS.monthlyNetTarget, 0);
  const workDaysPerMonth = Math.max(
    1,
    intOr(raw.workDaysPerMonth, DEFAULT_APP_SETTINGS.workDaysPerMonth, 1)
  );
  const dailyOnBidHours = floatOr(
    raw.dailyOnBidHours,
    DEFAULT_APP_SETTINGS.dailyOnBidHours,
    0.5,
    2
  );
  const dailyFuelCost = intOr(raw.dailyFuelCost, DEFAULT_APP_SETTINGS.dailyFuelCost, 0);
  const cuanFactor = floatOr(raw.cuanFactor, DEFAULT_APP_SETTINGS.cuanFactor, 1, 2);

  const autoMetrics = computeTargetMetrics({
    monthlyNetTarget,
    workDaysPerMonth,
    dailyOnBidHours,
    dailyFuelCost,
    cuanFactor,
    manualThresholdsEnabled: false,
  });

  const manualThresholdsEnabled = Boolean(raw.manualThresholdsEnabled);
  const manualStandarRpPerHour = intOr(
    raw.manualStandarRpPerHour ?? raw.bagusRpPerHour,
    autoMetrics.targetRpPerHour,
    0
  );
  const manualCuanRaw = intOr(
    raw.manualCuanRpPerHour ?? raw.emasRpPerHour,
    autoMetrics.cuanThreshold,
    0
  );
  const manualCuanRpPerHour = Math.max(manualStandarRpPerHour, manualCuanRaw);

  const activeMetrics = computeTargetMetrics({
    monthlyNetTarget,
    workDaysPerMonth,
    dailyOnBidHours,
    dailyFuelCost,
    cuanFactor,
    manualThresholdsEnabled,
    manualStandarRpPerHour,
    manualCuanRpPerHour,
  });

  return {
    fuelPricePerLiter: intOr(raw.fuelPricePerLiter, DEFAULT_APP_SETTINGS.fuelPricePerLiter, 1000),
    fuelKmPerLiter: Math.max(1, intOr(raw.fuelKmPerLiter, DEFAULT_APP_SETTINGS.fuelKmPerLiter, 1)),
    dailyTarget: Math.max(10000, intOr(raw.dailyTarget, DEFAULT_APP_SETTINGS.dailyTarget, 10000)),
    monthlyNetTarget,
    workDaysPerMonth,
    dailyOnBidHours,
    dailyFuelCost,
    cuanFactor,
    manualThresholdsEnabled,
    manualStandarRpPerHour,
    manualCuanRpPerHour,
    bagusRpPerHour: activeMetrics.standarThreshold,
    emasRpPerHour: activeMetrics.cuanThreshold,
    incentivePerPoint: intOr(raw.incentivePerPoint, DEFAULT_APP_SETTINGS.incentivePerPoint, 0),
    defaultSingleDurationMin: Math.max(
      1,
      intOr(raw.defaultSingleDurationMin, DEFAULT_APP_SETTINGS.defaultSingleDurationMin, 1)
    ),
    defaultGabunganDurationMin: Math.max(
      1,
      intOr(raw.defaultGabunganDurationMin, DEFAULT_APP_SETTINGS.defaultGabunganDurationMin, 1)
    ),
    defaultAddonDurationMin: Math.max(
      1,
      intOr(raw.defaultAddonDurationMin, DEFAULT_APP_SETTINGS.defaultAddonDurationMin, 1)
    ),
    geminiApiKey: typeof raw.geminiApiKey === 'string' ? raw.geminiApiKey.trim() : '',
    geminiModel:
      typeof raw.geminiModel === 'string' && raw.geminiModel.trim()
        ? raw.geminiModel.trim()
        : DEFAULT_GEMINI_MODEL,
    thresholdsV11Migrated: raw.thresholdsV11Migrated ?? true,
    targetV16Migrated: raw.targetV16Migrated ?? true,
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

  if (raw.thresholdsV11Migrated !== true) {
    patched.thresholdsV11Migrated = true;
    migrated = true;
  }

  // v1.6 migration: upgrade to target-based system unless manual mode was already explicitly configured
  if (raw.targetV16Migrated !== true) {
    patched.monthlyNetTarget =
      typeof raw.monthlyNetTarget === 'number'
        ? raw.monthlyNetTarget
        : DEFAULT_APP_SETTINGS.monthlyNetTarget;
    patched.workDaysPerMonth =
      typeof raw.workDaysPerMonth === 'number'
        ? raw.workDaysPerMonth
        : DEFAULT_APP_SETTINGS.workDaysPerMonth;
    patched.dailyOnBidHours =
      typeof raw.dailyOnBidHours === 'number'
        ? raw.dailyOnBidHours
        : DEFAULT_APP_SETTINGS.dailyOnBidHours;
    patched.dailyFuelCost =
      typeof raw.dailyFuelCost === 'number'
        ? raw.dailyFuelCost
        : DEFAULT_APP_SETTINGS.dailyFuelCost;
    patched.cuanFactor =
      typeof raw.cuanFactor === 'number'
        ? raw.cuanFactor
        : DEFAULT_APP_SETTINGS.cuanFactor;

    // Legacy 20000/24000 (or 25000/35000) values are NOT used unless manual mode is explicitly active
    patched.manualThresholdsEnabled = Boolean(raw.manualThresholdsEnabled);
    patched.manualStandarRpPerHour =
      typeof raw.manualStandarRpPerHour === 'number'
        ? raw.manualStandarRpPerHour
        : DEFAULT_APP_SETTINGS.manualStandarRpPerHour;
    patched.manualCuanRpPerHour =
      typeof raw.manualCuanRpPerHour === 'number'
        ? raw.manualCuanRpPerHour
        : DEFAULT_APP_SETTINGS.manualCuanRpPerHour;
    patched.targetV16Migrated = true;
    migrated = true;
  }

  return {
    settings: sanitizeSettings(patched),
    migrated,
  };
}

export function classifyOrderLabel(
  rpPerHour: number,
  settings: Partial<AppSettings> = DEFAULT_APP_SETTINGS
): OrderQualityLabel {
  return classifyByRpPerHour(rpPerHour, settings);
}

export function calculateOrderMetrics(
  input: {
    tarif: number;
    poin: number;
    durasiMenit: number;
  },
  settings: Partial<AppSettings> & Pick<AppSettings, 'incentivePerPoint'> = DEFAULT_APP_SETTINGS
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

function isCurrentQualityCode(value: unknown): value is OrderQualityLabel {
  return value === 'CUAN' || value === 'STANDAR' || value === 'SAMPAH';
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
    const raw = item as Partial<OrderLog> & { label?: unknown };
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
      (raw.label !== null && !isCurrentQualityCode(raw.label));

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

    // Recalculate dynamically from rpPerJam + current settings when lengkap; normalize legacy label if fallback needed
    const normalizedOldLabel = normalizeQualityLabel(raw.label);
    const label = !lengkap
      ? null
      : rpPerJam > 0
      ? classifyTripLabel(rpPerJam, durasiTotal, sumber, settings)
      : normalizedOldLabel ?? classifyTripLabel(rpPerJam, durasiTotal, sumber, settings);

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

export function migrateLegacyEvaluations(
  rawEvaluations: unknown[]
): { evaluations: PopupEvaluationRecord[]; migrated: boolean } {
  let migrated = false;
  const list: PopupEvaluationRecord[] = [];
  for (const item of rawEvaluations) {
    if (!item || typeof item !== 'object') {
      migrated = true;
      continue;
    }
    const raw = item as Partial<PopupEvaluationRecord> & { label?: unknown };
    const normalizedLabel = normalizeQualityLabel(raw.label);
    if (normalizedLabel === null || raw.label !== normalizedLabel) {
      migrated = true;
    }
    list.push({
      ...(raw as PopupEvaluationRecord),
      label: normalizedLabel ?? 'SAMPAH',
    });
  }
  return { evaluations: list, migrated };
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
    cuan: number;
    standar: number;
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

  // Recalculate today's popup evaluation labels dynamically from stored rpPerJam & current settings
  const todayEvals = popupEvaluations.filter((ev) => ev.tanggal === todayDateKey);
  let evalCuan = 0;
  let evalStandar = 0;
  let evalDiterima = 0;
  for (const ev of todayEvals) {
    const dynamicLabel =
      typeof ev.rpPerJam === 'number' && Number.isFinite(ev.rpPerJam)
        ? classifyByRpPerHour(ev.rpPerJam, settings)
        : normalizeQualityLabel(ev.label) ?? 'SAMPAH';
    if (dynamicLabel === 'CUAN') evalCuan += 1;
    else if (dynamicLabel === 'STANDAR') evalStandar += 1;
    if (ev.keputusan === 'AMBIL') evalDiterima += 1;
  }

  // Single unified finance selector for today's gross revenue
  const todayIncomeRp = selectDailyGrossRevenue({
    orders,
    finance,
    settings,
    targetDateKey: todayDateKey,
  });
  const grossFinanceRp = Math.max(0, finance.grossIncome);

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

  const targetMetrics = computeTargetMetrics(settings);
  const targetRp = Math.max(1, targetMetrics.dailyGrossTarget || settings.dailyTarget || 188846);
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
      cuan: evalCuan,
      standar: evalStandar,
      diterima: evalDiterima,
      order: todayEvals.length,
    },
  };
}
