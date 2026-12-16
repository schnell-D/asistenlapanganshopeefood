import assert from 'node:assert/strict';
import test from 'node:test';
import type { DailyFinance, OnBidSession, PopupEvaluationRecord } from '../types/field';
import { buildAppBackupPayload, mergeBackupData, parseAndSummarizeBackup } from './backupLogic';
import {
  DEFAULT_APP_SETTINGS,
  computeHomeDashboardStats,
  createStructuredOrder,
  migrateLegacyEvaluations,
  migrateLegacyOrders,
  migrateSavedSettings,
} from './homeDashboardLogic';
import { getLabelDisplayName, normalizeQualityLabel } from './labelConfig';
import { computeFullStatistics } from './statisticsLogic';
import {
  DEFAULT_AVG_TRIP_REVENUE_FALLBACK,
  classifyByRpPerHour,
  computeDailyPaceStats,
  computeTargetMetrics,
  isOnBidSessionOver12Hours,
  resolveDayOnBidDuration,
  select30DayAverageRevenuePerTrip,
  startOnBidSession,
  stopOnBidSession,
  stopOnBidSessionAtClockTime,
  upsertManualOnBidOverride,
} from './targetAndOnBidLogic';

const BASE_FINANCE: DailyFinance = {
  dateKey: '2026-12-15',
  grossIncome: 0,
  yesterdayIncentive: 0,
  fuelCost: 0,
  foodCost: 0,
  parkingCost: 0,
  dailyTarget: 188846,
  codCash: 0,
  codDeposit: 0,
};

test('computeTargetMetrics calculates exact daily net, daily gross, T, and CUAN thresholds for 5h and 8h', () => {
  const m5 = computeTargetMetrics(DEFAULT_APP_SETTINGS);
  assert.equal(m5.dailyNetTarget, 153846);
  assert.equal(m5.dailyGrossTarget, 188846);
  assert.equal(m5.targetRpPerHour, 37769);
  assert.equal(m5.standarThreshold, 37769);
  assert.equal(m5.cuanThreshold, 47211);

  const m8 = computeTargetMetrics({ ...DEFAULT_APP_SETTINGS, dailyOnBidHours: 8 });
  assert.equal(m8.targetRpPerHour, 23606);
  assert.equal(m8.standarThreshold, 23606);
  assert.equal(m8.cuanThreshold, 29508); // Math.round(23606 * 1.25)

  // Classification boundaries for 5h default
  assert.equal(classifyByRpPerHour(47211, DEFAULT_APP_SETTINGS), 'CUAN');
  assert.equal(classifyByRpPerHour(47210, DEFAULT_APP_SETTINGS), 'STANDAR');
  assert.equal(classifyByRpPerHour(37769, DEFAULT_APP_SETTINGS), 'STANDAR');
  assert.equal(classifyByRpPerHour(37768, DEFAULT_APP_SETTINGS), 'SAMPAH');

  // Manual override supersedes calculated T & CUAN factor
  const manualSettings = {
    ...DEFAULT_APP_SETTINGS,
    manualThresholdsEnabled: true,
    manualStandarRpPerHour: 22000,
    manualCuanRpPerHour: 28000,
  };
  const mManual = computeTargetMetrics(manualSettings);
  assert.equal(mManual.isManualMode, true);
  assert.equal(mManual.standarThreshold, 22000);
  assert.equal(mManual.cuanThreshold, 28000);
  assert.equal(classifyByRpPerHour(28000, manualSettings), 'CUAN');
  assert.equal(classifyByRpPerHour(25000, manualSettings), 'STANDAR');
  assert.equal(classifyByRpPerHour(21999, manualSettings), 'SAMPAH');
});

test('label config & legacy EMAS/BAGUS migration normalize correctly and ignore old 20k/24k when manual mode is off', () => {
  assert.equal(normalizeQualityLabel('EMAS'), 'CUAN');
  assert.equal(normalizeQualityLabel('BAGUS'), 'STANDAR');
  assert.equal(normalizeQualityLabel('STANDAR SNI'), 'STANDAR');
  assert.equal(normalizeQualityLabel('SAMPAH'), 'SAMPAH');
  assert.equal(getLabelDisplayName('CUAN'), 'CUAN!');
  assert.equal(getLabelDisplayName('STANDAR'), 'STANDAR SNI');
  assert.equal(getLabelDisplayName('STANDAR', true), 'STANDAR');
  assert.equal(getLabelDisplayName('SAMPAH'), 'SAMPAH!');

  // Old v1.5.2 settings (20000/24000 without targetV16Migrated) switch to auto target formula
  const migratedSettings = migrateSavedSettings({
    bagusRpPerHour: 20000,
    emasRpPerHour: 24000,
    dailyTarget: 500000,
  });
  assert.equal(migratedSettings.migrated, true);
  assert.equal(migratedSettings.settings.manualThresholdsEnabled, false);
  assert.equal(migratedSettings.settings.bagusRpPerHour, 37769);
  assert.equal(migratedSettings.settings.emasRpPerHour, 47211);

  // Legacy trip with stored EMAS label at 30.000/jam recalculates dynamically:
  // under 5h target (T=37769) -> SAMPAH; under 8h target (T=23606, CUAN=29508) -> CUAN!
  const legacyTripRaw = [
    {
      id: 'legacy-emas-trip',
      service: 'Food',
      timestamp: Date.parse('2026-12-15T05:00:00Z'),
      lat: null,
      lng: null,
      tanggal: '2026-12-15',
      resto: 'Mie Gacoan',
      area: 'Bogor',
      tarif: 15000,
      poin: 0,
      cod: false,
      jamDiterima: '12:00',
      jamTiba: '12:05',
      jamDiambil: '12:10',
      jamSelesai: '12:30',
      durasiMenit: 30,
      rpPerJam: 30000,
      label: 'EMAS',
      orders: [{ noPesanan: '#10', resto: 'Mie Gacoan' }],
      gabungan: false,
      biayaPengantaran: 15000,
      tip: 0,
      total: 15000,
      tagihTunai: 0,
      durasi: { menujuResto: 5, tunggu: 5, antar: 20, total: 30 },
      sumber: 'rincian',
      lengkap: true,
    },
  ];

  const under5h = migrateLegacyOrders(legacyTripRaw, DEFAULT_APP_SETTINGS);
  assert.equal(under5h.migrated, true);
  assert.equal(under5h.orders[0].label, 'SAMPAH');

  const under8h = migrateLegacyOrders(legacyTripRaw, {
    ...DEFAULT_APP_SETTINGS,
    dailyOnBidHours: 8,
  });
  assert.equal(under8h.orders[0].label, 'CUAN');

  // Evaluations migrate EMAS->CUAN, BAGUS->STANDAR and dashboard recalculates dynamically from rpPerJam
  const legacyEvals = [
    {
      id: 'ev-old-1',
      tanggal: '2026-12-15',
      jam: '11:00',
      timestamp: 1,
      resto: 'HokBen',
      restos: ['HokBen'],
      tarif: 15000,
      tip: 0,
      label: 'EMAS',
      estimasiMenit: 30,
      rpPerJam: 30000,
      mode: 'baru',
      keputusan: 'AMBIL',
      cod: false,
      gabungan: false,
    },
  ];
  const migratedEvals = migrateLegacyEvaluations(legacyEvals);
  assert.equal(migratedEvals.migrated, true);
  assert.equal(migratedEvals.evaluations[0].label, 'CUAN');

  const dash5h = computeHomeDashboardStats({
    orders: [],
    popupEvaluations: migratedEvals.evaluations,
    finance: BASE_FINANCE,
    settings: DEFAULT_APP_SETTINGS,
    todayDateKey: '2026-12-15',
  });
  assert.equal(dash5h.stats.cuan, 0); // 30000 < 37769

  const dash8h = computeHomeDashboardStats({
    orders: [],
    popupEvaluations: migratedEvals.evaluations,
    finance: BASE_FINANCE,
    settings: { ...DEFAULT_APP_SETTINGS, dailyOnBidHours: 8 },
    todayDateKey: '2026-12-15',
  });
  assert.equal(dash8h.stats.cuan, 1); // 30000 >= 29508
});

test('on-bid sessions track multiple sessions, detect >12h overdue, stop at clock time, prioritize manual overrides, and estimate perkiraan', () => {
  const s1Start = Date.parse('2026-12-15T08:00:00+07:00');
  const s1 = stopOnBidSession(
    startOnBidSession({ id: 's1', dateKey: '2026-12-15', nowMs: s1Start }),
    s1Start + 90 * 60_000 // 1.5h
  );
  const s2Start = Date.parse('2026-12-15T11:00:00+07:00');
  const s2 = stopOnBidSession(
    startOnBidSession({ id: 's2', dateKey: '2026-12-15', nowMs: s2Start }),
    s2Start + 60 * 60_000 // 1.0h
  );

  // Sum of multiple sessions = 2.5h
  const fromSessions = resolveDayOnBidDuration({
    dateKey: '2026-12-15',
    sessions: [s1, s2],
    manualOverrides: [],
    orders: [],
  });
  assert.equal(fromSessions.source, 'sessions');
  assert.equal(fromSessions.hours, 2.5);
  assert.equal(fromSessions.isEstimate, false);

  // Manual override supersedes sessions
  const overrides = upsertManualOnBidOverride([], '2026-12-15', 4.25, 1000);
  const fromManual = resolveDayOnBidDuration({
    dateKey: '2026-12-15',
    sessions: [s1, s2],
    manualOverrides: overrides,
    orders: [],
  });
  assert.equal(fromManual.source, 'manual');
  assert.equal(fromManual.hours, 4.25);

  // Fallback perkiraan from earliest jamDiterima (09:00) to latest jamSelesai (12:30) = 3.5h
  const tripA = createStructuredOrder(
    {
      id: 'ta',
      service: 'Food',
      timestamp: Date.parse('2026-12-14T09:00:00+07:00'),
      lat: null,
      lng: null,
      tarif: 15000,
      jamSelesai: '09:30',
      durasiMenit: 30,
      sumber: 'rincian',
    },
    DEFAULT_APP_SETTINGS
  );
  const tripB = createStructuredOrder(
    {
      id: 'tb',
      service: 'Food',
      timestamp: Date.parse('2026-12-14T12:00:00+07:00'),
      lat: null,
      lng: null,
      tarif: 20000,
      jamSelesai: '12:30',
      durasiMenit: 30,
      sumber: 'rincian',
    },
    DEFAULT_APP_SETTINGS
  );
  const fromPerkiraan = resolveDayOnBidDuration({
    dateKey: '2026-12-14',
    sessions: [],
    manualOverrides: [],
    orders: [tripA, tripB],
  });
  assert.equal(fromPerkiraan.source, 'perkiraan');
  assert.equal(fromPerkiraan.isEstimate, true);
  assert.equal(fromPerkiraan.hours, 3.5);

  // >12h overdue detection & stopOnBidSessionAtClockTime
  const openStart = Date.parse('2026-12-15T07:00:00+07:00');
  const openSession = startOnBidSession({
    id: 'open-1',
    dateKey: '2026-12-15',
    nowMs: openStart,
  });
  assert.equal(
    isOnBidSessionOver12Hours(openSession, openStart + 11 * 3_600_000),
    false
  );
  assert.equal(
    isOnBidSessionOver12Hours(openSession, openStart + 12 * 3_600_000 + 1),
    true
  );

  const stoppedAt1530 = stopOnBidSessionAtClockTime(openSession, '15:30');
  assert.equal(stoppedAt1530.endedAt, Date.parse('2026-12-15T15:30:00+07:00'));

  // Next-day rollover if stop clock < start clock (e.g., started 22:00, stopped 01:00)
  const lateSession = startOnBidSession({
    id: 'late-1',
    dateKey: '2026-12-15',
    nowMs: Date.parse('2026-12-15T22:00:00+07:00'),
  });
  const stoppedAfterMidnight = stopOnBidSessionAtClockTime(lateSession, '01:00');
  assert.equal(
    stoppedAfterMidnight.endedAt,
    Date.parse('2026-12-16T01:00:00+07:00')
  );
});

test('computeDailyPaceStats calculates pace status, required rate, remaining orders (30d avg & Rp8000 fallback), and net income', () => {
  // Fallback Rp8000 when no 30d trips exist
  const fallbackAvg = select30DayAverageRevenuePerTrip({
    orders: [],
    settings: DEFAULT_APP_SETTINGS,
    todayDateKey: '2026-12-15',
  });
  assert.equal(fallbackAvg.usedFallback, true);
  assert.equal(fallbackAvg.avgRevenuePerTrip, DEFAULT_AVG_TRIP_REVENUE_FALLBACK);

  const sessions: OnBidSession[] = [
    {
      id: 's-today',
      dateKey: '2026-12-15',
      startedAt: Date.parse('2026-12-15T08:00:00+07:00'),
      endedAt: Date.parse('2026-12-15T10:00:00+07:00'), // 2h on-bid
    },
  ];

  // Pace Di atas jalur: 2h on-bid, Rp100.000 gross (50.000/jam >= 1.05 * 37769)
  const tripHigh = createStructuredOrder(
    {
      id: 'high-1',
      service: 'Food',
      timestamp: Date.parse('2026-12-15T09:00:00+07:00'),
      lat: null,
      lng: null,
      tarif: 100000,
      durasiMenit: 60,
      sumber: 'rincian',
    },
    DEFAULT_APP_SETTINGS
  );
  const paceAhead = computeDailyPaceStats({
    orders: [tripHigh],
    finance: BASE_FINANCE,
    settings: DEFAULT_APP_SETTINGS,
    onBidSessions: sessions,
    todayDateKey: '2026-12-15',
  });
  assert.equal(paceAhead.paceStatus, 'Di atas jalur');
  assert.equal(paceAhead.currentRpPerOnBidHour, 50000);
  assert.equal(paceAhead.onBidHoursUsed, 2);
  assert.equal(paceAhead.remainingOnBidHours, 3);
  assert.equal(paceAhead.remainingToGrossTarget, 88846);
  assert.equal(paceAhead.requiredRpPerRemainingHour, Math.round(88846 / 3));
  assert.equal(paceAhead.estimatedNetIncomeToday, 100000 - 35000);
  assert.equal(paceAhead.estimatedRemainingOrders, 1); // ceil(88846 / 100000)

  // Pace Tertinggal: 2h on-bid, Rp40.000 gross (20.000/jam < 0.95 * 37769), 30d avg = 20.000
  const tripLow1 = createStructuredOrder(
    {
      id: 'low-1',
      service: 'Food',
      timestamp: Date.parse('2026-12-15T08:30:00+07:00'),
      lat: null,
      lng: null,
      tarif: 20000,
      durasiMenit: 30,
      sumber: 'rincian',
    },
    DEFAULT_APP_SETTINGS
  );
  const tripLow2 = createStructuredOrder(
    {
      id: 'low-2',
      service: 'Food',
      timestamp: Date.parse('2026-12-15T09:30:00+07:00'),
      lat: null,
      lng: null,
      tarif: 20000,
      durasiMenit: 30,
      sumber: 'rincian',
    },
    DEFAULT_APP_SETTINGS
  );
  const paceBehind = computeDailyPaceStats({
    orders: [tripLow1, tripLow2],
    finance: BASE_FINANCE,
    settings: DEFAULT_APP_SETTINGS,
    onBidSessions: sessions,
    todayDateKey: '2026-12-15',
  });
  assert.equal(paceBehind.paceStatus, 'Tertinggal');
  assert.equal(paceBehind.avgRevenuePerTrip30d, 20000);
  assert.equal(paceBehind.estimatedRemainingOrders, Math.ceil(148846 / 20000)); // 8
});

test('Statistik on-bid metrics & backup roundtrip preserve onBidSessions and manualOnBidOverrides', () => {
  const trip = createStructuredOrder(
    {
      id: 'stat-t1',
      service: 'Food',
      timestamp: Date.parse('2026-12-15T10:00:00+07:00'),
      lat: null,
      lng: null,
      tarif: 80000,
      durasiMenit: 60, // 1h active work
      jamSelesai: '11:00',
      sumber: 'rincian',
      orders: [
        { noPesanan: '#1', resto: 'Gacoan' },
        { noPesanan: '#2', resto: 'Mixue' },
      ],
      gabungan: true,
    },
    DEFAULT_APP_SETTINGS
  );
  const session: OnBidSession = {
    id: 'stat-s1',
    dateKey: '2026-12-15',
    startedAt: Date.parse('2026-12-15T09:00:00+07:00'),
    endedAt: Date.parse('2026-12-15T11:00:00+07:00'), // 2h on-bid
  };

  const fullStats = computeFullStatistics({
    trips: [trip],
    popupEvaluations: [] as PopupEvaluationRecord[],
    period: 'today',
    todayDateKey: '2026-12-15',
    settings: DEFAULT_APP_SETTINGS,
    onBidSessions: [session],
    manualOnBidOverrides: [],
  });
  assert.equal(fullStats.dailyOnBidBuckets.length, 1);
  assert.equal(fullStats.dailyOnBidBuckets[0].rpPerJamOnBid, 40000);
  assert.equal(fullStats.dailyOnBidBuckets[0].qualityLabel, 'STANDAR');
  assert.equal(fullStats.onBidMetrics.totalOnBidHours, 2);
  assert.equal(fullStats.onBidMetrics.ordersPerOnBidHour, 1); // 2 orders / 2 hours
  assert.equal(fullStats.onBidMetrics.workingVsOnBidPercent, 50); // 60m / 120m = 50%

  // Backup roundtrip for on-bid sessions & manual overrides
  const overrides = upsertManualOnBidOverride([], '2026-12-14', 6.5, 12345);
  const payload = buildAppBackupPayload({
    orders: [trip],
    popupEvaluations: [],
    settings: DEFAULT_APP_SETTINGS,
    onBidSessions: [session],
    manualOnBidOverrides: overrides,
    exportedDateKey: '2026-12-15',
  });
  const parsed = parseAndSummarizeBackup(JSON.stringify(payload), DEFAULT_APP_SETTINGS);
  assert.equal(parsed.onBidSessions.length, 1);
  assert.equal(parsed.manualOnBidOverrides.length, 1);

  const merged = mergeBackupData({
    current: {
      orders: [],
      popupEvaluations: [],
      settings: DEFAULT_APP_SETTINGS,
      personalSpots: [],
      restoNotes: [],
      finance: BASE_FINANCE,
      financeHistory: [],
      modes: { rainMode: false, homeMode: false },
      onBidSessions: [],
      manualOnBidOverrides: [],
    },
    incoming: parsed,
    mode: 'merge',
  });
  assert.equal(merged.nextOnBidSessions.length, 1);
  assert.equal(merged.nextManualOnBidOverrides.length, 1);
  assert.equal(merged.nextManualOnBidOverrides[0].hours, 6.5);
});
