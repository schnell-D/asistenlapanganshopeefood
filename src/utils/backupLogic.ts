import { APP_VERSION } from '../version';
import type {
  AppBackupFile,
  AppSettings,
  BackupSummary,
  DailyFinance,
  DailyFinanceHistoryEntry,
  ManualOnBidDayOverride,
  OnBidSession,
  OrderLog,
  PersonalSpot,
  PopupEvaluationRecord,
  RestoNote,
  RestoreMode,
  StructuredOrderLog,
} from '../types/field';
import { getWibDateKeyFromTimestamp } from './fieldLogic';
import {
  DEFAULT_APP_SETTINGS,
  migrateLegacyEvaluations,
  migrateLegacyOrders,
  migrateSavedSettings,
} from './homeDashboardLogic';
import { normalizeRestoName } from './orderEvalLogic';
import {
  buildRiwayatDuplicateKey,
  getCircularClockDiffMinutes,
  normalizeClockTime,
  normalizeOrderNumber,
} from './tripLogic';

export const BACKUP_REMINDER_THRESHOLD_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;
const SEVEN_DAYS_MS = BACKUP_REMINDER_THRESHOLD_DAYS * DAY_MS;

export interface ParsedBackupBundle {
  backup: AppBackupFile;
  normalizedTrips: StructuredOrderLog[];
  popupEvaluations: PopupEvaluationRecord[];
  incomingSettings: Omit<AppSettings, 'geminiApiKey'> | null;
  personalSpots: PersonalSpot[];
  restoNotes: RestoNote[];
  finance: DailyFinance | null;
  financeHistory: DailyFinanceHistoryEntry[];
  modes: { rainMode: boolean; homeMode: boolean } | null;
  onBidSessions: OnBidSession[];
  manualOnBidOverrides: ManualOnBidDayOverride[];
  summary: BackupSummary;
}

export interface MergeBackupResult {
  mode: RestoreMode;
  nextOrders: StructuredOrderLog[];
  nextEvaluations: PopupEvaluationRecord[];
  nextSettings: AppSettings;
  nextPersonalSpots: PersonalSpot[];
  nextRestoNotes: RestoNote[];
  nextFinance: DailyFinance | null;
  nextFinanceHistory: DailyFinanceHistoryEntry[];
  nextModes: { rainMode: boolean; homeMode: boolean } | null;
  nextOnBidSessions: OnBidSession[];
  nextManualOnBidOverrides: ManualOnBidDayOverride[];
  addedTrips: number;
  skippedDuplicateTrips: number;
  addedEvals: number;
  skippedDuplicateEvals: number;
}

export function stripSensitiveSettings(
  settings: AppSettings
): Omit<AppSettings, 'geminiApiKey'> {
  const { geminiApiKey: _omitKey, ...safeSettings } = settings;
  return { ...safeSettings };
}

function isLegacyQuickOrder(order: OrderLog): boolean {
  const total = Math.max(0, order.total ?? order.tarif ?? 0);
  const hasFinish = Boolean(normalizeClockTime(order.jamSelesai));
  const hasOrderNo = Boolean(
    Array.isArray(order.orders) &&
      order.orders.some((o) => normalizeOrderNumber(o?.noPesanan))
  );
  return total === 0 && !hasFinish && !hasOrderNo && order.sumber !== 'rincian';
}

export function buildAppBackupPayload(params: {
  orders: OrderLog[];
  popupEvaluations: PopupEvaluationRecord[];
  settings: AppSettings;
  personalSpots?: PersonalSpot[];
  restoNotes?: RestoNote[];
  finance?: DailyFinance;
  financeHistory?: DailyFinanceHistoryEntry[];
  modes?: { rainMode: boolean; homeMode: boolean };
  onBidSessions?: OnBidSession[];
  manualOnBidOverrides?: ManualOnBidDayOverride[];
  exportedDateKey: string;
  now?: Date;
}): AppBackupFile {
  const now = params.now ?? new Date();
  const migratedAll = migrateLegacyOrders(params.orders, params.settings).orders;

  const legacyOrders: OrderLog[] = [];
  const fullTrips: StructuredOrderLog[] = [];

  for (const item of migratedAll) {
    if (isLegacyQuickOrder(item)) {
      legacyOrders.push(item);
    } else {
      fullTrips.push(item);
    }
  }

  return {
    backupVersion: 1,
    appVersion: APP_VERSION,
    exportedAt: now.toISOString(),
    exportedDateKey: params.exportedDateKey,
    data: {
      orders: legacyOrders,
      trips: fullTrips,
      popupEvaluations: params.popupEvaluations,
      settings: stripSensitiveSettings(params.settings),
      personalSpots: params.personalSpots ?? [],
      restoNotes: params.restoNotes ?? [],
      finance: params.finance,
      financeHistory: params.financeHistory ?? [],
      modes: params.modes,
      onBidSessions: params.onBidSessions ?? [],
      manualOnBidOverrides: params.manualOnBidOverrides ?? [],
    },
  };
}

function isValidEvalRecord(raw: unknown): raw is PopupEvaluationRecord {
  if (!raw || typeof raw !== 'object') return false;
  const r = raw as Partial<PopupEvaluationRecord>;
  return (
    typeof r.tanggal === 'string' &&
    r.tanggal.length > 0 &&
    typeof r.tarif === 'number' &&
    (r.keputusan === 'AMBIL' || r.keputusan === 'SKIP')
  );
}

export function isDuplicateTripOrOrder(
  candidate: StructuredOrderLog,
  existingList: StructuredOrderLog[]
): boolean {
  const candId = (candidate.id ?? '').trim();
  const candOrderNos = (candidate.orders ?? [])
    .map((o) => normalizeOrderNumber(o.noPesanan))
    .filter(Boolean);
  const candFinish = normalizeClockTime(candidate.jamSelesai);
  const candTotal = Math.round(candidate.total ?? candidate.tarif ?? 0);
  const candKey =
    candidate.tanggal && candFinish && candTotal > 0
      ? buildRiwayatDuplicateKey(candidate.tanggal, candFinish, candTotal)
      : '';

  for (const existing of existingList) {
    if (candId && existing.id === candId) {
      return true;
    }

    const existingOrderNos = (existing.orders ?? [])
      .map((o) => normalizeOrderNumber(o.noPesanan))
      .filter(Boolean);

    if (
      candOrderNos.length > 0 &&
      candOrderNos.some((no) => existingOrderNos.includes(no))
    ) {
      return true;
    }

    const existingFinish = normalizeClockTime(existing.jamSelesai);
    const existingTotal = Math.round(existing.total ?? existing.tarif ?? 0);

    if (candKey && existing.tanggal === candidate.tanggal && existingTotal === candTotal) {
      const existingKey =
        existing.tanggal && existingFinish && existingTotal > 0
          ? buildRiwayatDuplicateKey(existing.tanggal, existingFinish, existingTotal)
          : '';
      if (existingKey === candKey) {
        return true;
      }
      const diff = getCircularClockDiffMinutes(candFinish, existingFinish);
      if (diff !== null && diff <= 2) {
        return true;
      }
    }

    // Legacy quick-log duplicate check: identical timestamp & service
    if (
      candTotal === 0 &&
      existingTotal === 0 &&
      !candFinish &&
      !existingFinish &&
      candidate.timestamp === existing.timestamp &&
      candidate.service === existing.service
    ) {
      return true;
    }
  }

  return false;
}

export function isDuplicateEvaluation(
  candidate: PopupEvaluationRecord,
  existingList: PopupEvaluationRecord[]
): boolean {
  const candId = (candidate.id ?? '').trim();
  const candResto = normalizeRestoName(
    candidate.restos?.[0] || candidate.resto
  );

  for (const existing of existingList) {
    if (candId && existing.id === candId) {
      return true;
    }
    const exResto = normalizeRestoName(existing.restos?.[0] || existing.resto);
    if (
      existing.tanggal === candidate.tanggal &&
      existing.jam === candidate.jam &&
      Math.round(existing.tarif) === Math.round(candidate.tarif) &&
      existing.keputusan === candidate.keputusan &&
      exResto === candResto
    ) {
      return true;
    }
  }

  return false;
}

export function parseAndSummarizeBackup(
  rawJsonText: string,
  currentSettings: AppSettings = DEFAULT_APP_SETTINGS
): ParsedBackupBundle {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJsonText);
  } catch {
    throw new Error('File cadangan bukan format JSON yang valid.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Struktur file cadangan tidak valid.');
  }

  const root = parsed as Record<string, unknown>;
  const dataObj =
    root.data && typeof root.data === 'object'
      ? (root.data as Record<string, unknown>)
      : root;

  const rawOrders = Array.isArray(dataObj.orders) ? dataObj.orders : [];
  const rawTrips = Array.isArray(dataObj.trips) ? dataObj.trips : [];

  const combinedRaw = [...rawTrips, ...rawOrders];
  const hasAnyRecognizedKey =
    'orders' in dataObj ||
    'trips' in dataObj ||
    'popupEvaluations' in dataObj ||
    'settings' in dataObj;

  if (!hasAnyRecognizedKey) {
    throw new Error(
      'File JSON tidak berisi data cadangan Asisten Lapangan ShopeeFood.'
    );
  }

  const migratedCombined = migrateLegacyOrders(combinedRaw, currentSettings).orders;

  // Deduplicate inside the backup file itself in case orders & trips overlap
  const normalizedTrips: StructuredOrderLog[] = [];
  for (const item of migratedCombined) {
    if (!isDuplicateTripOrOrder(item, normalizedTrips)) {
      normalizedTrips.push(item);
    }
  }
  normalizedTrips.sort((a, b) => b.timestamp - a.timestamp);

  const rawEvals = Array.isArray(dataObj.popupEvaluations)
    ? dataObj.popupEvaluations
    : Array.isArray(dataObj.evaluations)
    ? dataObj.evaluations
    : [];
  const popupEvaluations: PopupEvaluationRecord[] = [];
  for (const ev of rawEvals) {
    if (isValidEvalRecord(ev) && !isDuplicateEvaluation(ev, popupEvaluations)) {
      popupEvaluations.push(ev);
    }
  }

  let incomingSettings: Omit<AppSettings, 'geminiApiKey'> | null = null;
  if (dataObj.settings && typeof dataObj.settings === 'object') {
    const rawSettings = dataObj.settings as Partial<AppSettings>;
    const migratedSettings = migrateSavedSettings({
      ...rawSettings,
      geminiApiKey: undefined,
    }).settings;
    incomingSettings = stripSensitiveSettings(migratedSettings);
  }

  const migratedEvals = migrateLegacyEvaluations(popupEvaluations).evaluations;

  const personalSpots = Array.isArray(dataObj.personalSpots)
    ? (dataObj.personalSpots as PersonalSpot[])
    : [];
  const restoNotes = Array.isArray(dataObj.restoNotes)
    ? (dataObj.restoNotes as RestoNote[])
    : [];
  const finance =
    dataObj.finance && typeof dataObj.finance === 'object'
      ? (dataObj.finance as DailyFinance)
      : null;
  const financeHistory = Array.isArray(dataObj.financeHistory)
    ? (dataObj.financeHistory as DailyFinanceHistoryEntry[])
    : [];
  const modes =
    dataObj.modes && typeof dataObj.modes === 'object'
      ? (dataObj.modes as { rainMode: boolean; homeMode: boolean })
      : null;
  const onBidSessions = Array.isArray(dataObj.onBidSessions)
    ? (dataObj.onBidSessions as OnBidSession[]).filter(
        (s) =>
          s &&
          typeof s.id === 'string' &&
          typeof s.dateKey === 'string' &&
          typeof s.startedAt === 'number' &&
          Number.isFinite(s.startedAt)
      )
    : [];
  const manualOnBidOverrides = Array.isArray(dataObj.manualOnBidOverrides)
    ? (dataObj.manualOnBidOverrides as ManualOnBidDayOverride[]).filter(
        (o) =>
          o &&
          typeof o.dateKey === 'string' &&
          typeof o.hours === 'number' &&
          Number.isFinite(o.hours)
      )
    : [];

  const orderCount = normalizedTrips.reduce(
    (sum, t) => sum + Math.max(1, t.orders?.length ?? 1),
    0
  );

  const allDates: string[] = [];
  for (const t of normalizedTrips) {
    const d = t.tanggal || getWibDateKeyFromTimestamp(t.timestamp);
    if (/^\d{4}-\d{2}-\d{2}$/.test(d)) allDates.push(d);
  }
  for (const ev of popupEvaluations) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(ev.tanggal)) allDates.push(ev.tanggal);
  }
  allDates.sort((a, b) => a.localeCompare(b));

  const summary: BackupSummary = {
    tripCount: normalizedTrips.length,
    orderCount,
    evaluationCount: popupEvaluations.length,
    oldestDate: allDates.length > 0 ? allDates[0] : null,
    newestDate: allDates.length > 0 ? allDates[allDates.length - 1] : null,
    exportedAt: typeof root.exportedAt === 'string' ? root.exportedAt : null,
    hasSettings: incomingSettings !== null,
  };

  const backup: AppBackupFile = {
    backupVersion: typeof root.backupVersion === 'number' ? root.backupVersion : 1,
    appVersion: typeof root.appVersion === 'string' ? root.appVersion : '1.0',
    exportedAt: summary.exportedAt ?? new Date().toISOString(),
    exportedDateKey:
      typeof root.exportedDateKey === 'string' ? root.exportedDateKey : '',
    data: {
      orders: rawOrders as OrderLog[],
      trips: rawTrips as StructuredOrderLog[],
      popupEvaluations: migratedEvals,
      settings: incomingSettings ?? stripSensitiveSettings(currentSettings),
      personalSpots,
      restoNotes,
      finance: finance ?? undefined,
      financeHistory,
      modes: modes ?? undefined,
      onBidSessions,
      manualOnBidOverrides,
    },
  };

  return {
    backup,
    normalizedTrips,
    popupEvaluations: migratedEvals,
    incomingSettings,
    personalSpots,
    restoNotes,
    finance,
    financeHistory,
    modes,
    onBidSessions,
    manualOnBidOverrides,
    summary,
  };
}

export function mergeBackupData(params: {
  current: {
    orders: OrderLog[];
    popupEvaluations: PopupEvaluationRecord[];
    settings: AppSettings;
    personalSpots: PersonalSpot[];
    restoNotes: RestoNote[];
    finance: DailyFinance;
    financeHistory: DailyFinanceHistoryEntry[];
    modes: { rainMode: boolean; homeMode: boolean };
    onBidSessions?: OnBidSession[];
    manualOnBidOverrides?: ManualOnBidDayOverride[];
  };
  incoming: ParsedBackupBundle;
  mode: RestoreMode;
}): MergeBackupResult {
  const { current, incoming, mode } = params;
  const currentMigrated = migrateLegacyOrders(
    current.orders,
    current.settings
  ).orders;

  // Always preserve existing local Gemini API key because backups exclude it
  const preservedGeminiKey = (current.settings.geminiApiKey ?? '').trim();

  if (mode === 'replace') {
    const nextSettings: AppSettings = incoming.incomingSettings
      ? {
          ...incoming.incomingSettings,
          geminiApiKey: preservedGeminiKey,
        }
      : { ...current.settings };

    return {
      mode,
      nextOrders: [...incoming.normalizedTrips].sort(
        (a, b) => b.timestamp - a.timestamp
      ),
      nextEvaluations: [...incoming.popupEvaluations].sort(
        (a, b) => b.timestamp - a.timestamp
      ),
      nextSettings,
      nextPersonalSpots: [...incoming.personalSpots],
      nextRestoNotes: [...incoming.restoNotes],
      nextFinance: incoming.finance,
      nextFinanceHistory: [...incoming.financeHistory],
      nextModes: incoming.modes,
      nextOnBidSessions: [...incoming.onBidSessions],
      nextManualOnBidOverrides: [...incoming.manualOnBidOverrides],
      addedTrips: incoming.normalizedTrips.length,
      skippedDuplicateTrips: 0,
      addedEvals: incoming.popupEvaluations.length,
      skippedDuplicateEvals: 0,
    };
  }

  // mode === 'merge' ("Gabungkan", skip duplicates)
  const mergedTrips: StructuredOrderLog[] = [...currentMigrated];
  let addedTrips = 0;
  let skippedDuplicateTrips = 0;

  for (const cand of incoming.normalizedTrips) {
    if (isDuplicateTripOrOrder(cand, mergedTrips)) {
      skippedDuplicateTrips += 1;
    } else {
      mergedTrips.push(cand);
      addedTrips += 1;
    }
  }
  mergedTrips.sort((a, b) => b.timestamp - a.timestamp);

  const mergedEvals: PopupEvaluationRecord[] = [...current.popupEvaluations];
  let addedEvals = 0;
  let skippedDuplicateEvals = 0;

  for (const ev of incoming.popupEvaluations) {
    if (isDuplicateEvaluation(ev, mergedEvals)) {
      skippedDuplicateEvals += 1;
    } else {
      mergedEvals.push(ev);
      addedEvals += 1;
    }
  }
  mergedEvals.sort((a, b) => b.timestamp - a.timestamp);

  const mergedSpots = [...current.personalSpots];
  for (const spot of incoming.personalSpots) {
    const exists = mergedSpots.some(
      (s) =>
        s.id === spot.id ||
        s.name.trim().toLowerCase() === spot.name.trim().toLowerCase()
    );
    if (!exists) mergedSpots.push(spot);
  }

  const mergedNotes = [...current.restoNotes];
  for (const note of incoming.restoNotes) {
    const exists = mergedNotes.some(
      (n) =>
        n.id === note.id ||
        (n.name.trim().toLowerCase() === note.name.trim().toLowerCase() &&
          n.status === note.status)
    );
    if (!exists) mergedNotes.push(note);
  }

  const mergedHist = [...current.financeHistory];
  for (const h of incoming.financeHistory) {
    if (!mergedHist.some((x) => x.dateKey === h.dateKey)) {
      mergedHist.push(h);
    }
  }
  mergedHist.sort((a, b) => b.dateKey.localeCompare(a.dateKey));

  const mergedSessions = [...(current.onBidSessions ?? [])];
  for (const s of incoming.onBidSessions) {
    const exists = mergedSessions.some(
      (x) =>
        x.id === s.id ||
        (x.dateKey === s.dateKey && x.startedAt === s.startedAt)
    );
    if (!exists) mergedSessions.push(s);
  }
  mergedSessions.sort((a, b) => b.startedAt - a.startedAt);

  const mergedOverrides = [...(current.manualOnBidOverrides ?? [])];
  for (const ov of incoming.manualOnBidOverrides) {
    if (!mergedOverrides.some((x) => x.dateKey === ov.dateKey)) {
      mergedOverrides.push(ov);
    }
  }

  return {
    mode,
    nextOrders: mergedTrips,
    nextEvaluations: mergedEvals,
    nextSettings: { ...current.settings, geminiApiKey: preservedGeminiKey },
    nextPersonalSpots: mergedSpots,
    nextRestoNotes: mergedNotes,
    nextFinance: null,
    nextFinanceHistory: mergedHist.slice(0, 30),
    nextModes: null,
    nextOnBidSessions: mergedSessions,
    nextManualOnBidOverrides: mergedOverrides,
    addedTrips,
    skippedDuplicateTrips,
    addedEvals,
    skippedDuplicateEvals,
  };
}

export function shouldShowBackupReminder(params: {
  lastBackupAt: number | null;
  orders: OrderLog[];
  popupEvaluations: PopupEvaluationRecord[];
  nowMs?: number;
}): {
  show: boolean;
  daysSinceBackup: number | null;
} {
  const nowMs = params.nowMs ?? Date.now();

  if (typeof params.lastBackupAt === 'number' && params.lastBackupAt > 0) {
    const elapsed = Math.max(0, nowMs - params.lastBackupAt);
    const days = Math.floor(elapsed / DAY_MS);
    return {
      show: elapsed > SEVEN_DAYS_MS,
      daysSinceBackup: days,
    };
  }

  // Never backed up yet: check if user already has data older than 7 days
  let oldestTs: number | null = null;
  for (const o of params.orders) {
    if (typeof o.timestamp === 'number' && Number.isFinite(o.timestamp)) {
      oldestTs = oldestTs === null ? o.timestamp : Math.min(oldestTs, o.timestamp);
    }
  }
  for (const ev of params.popupEvaluations) {
    if (typeof ev.timestamp === 'number' && Number.isFinite(ev.timestamp)) {
      oldestTs = oldestTs === null ? ev.timestamp : Math.min(oldestTs, ev.timestamp);
    }
  }

  if (oldestTs !== null) {
    const elapsed = Math.max(0, nowMs - oldestTs);
    if (elapsed > SEVEN_DAYS_MS) {
      return {
        show: true,
        daysSinceBackup: Math.floor(elapsed / DAY_MS),
      };
    }
  }

  return { show: false, daysSinceBackup: null };
}
