import assert from 'node:assert/strict';
import test from 'node:test';
import type { OrderLog, PopupEvaluationRecord } from '../types/field';
import {
  buildAppBackupPayload,
  mergeBackupData,
  parseAndSummarizeBackup,
  shouldShowBackupReminder,
  stripSensitiveSettings,
} from './backupLogic';
import { DEFAULT_APP_SETTINGS, createStructuredOrder } from './homeDashboardLogic';

function makeEval(id: string, tanggal: string, resto: string, tarif: number): PopupEvaluationRecord {
  return {
    id,
    tanggal,
    jam: '12:00',
    timestamp: new Date(`${tanggal}T05:00:00Z`).getTime(),
    resto,
    restos: [resto],
    tarif,
    tip: 0,
    label: 'EMAS',
    estimasiMenit: 25,
    rpPerJam: 30000,
    mode: 'baru',
    keputusan: 'AMBIL',
    cod: false,
    gabungan: false,
  };
}

test('buildAppBackupPayload exports all data and strictly excludes Gemini API Key', () => {
  const settingsWithKey = {
    ...DEFAULT_APP_SETTINGS,
    dailyTarget: 600000,
    geminiApiKey: 'AIzaSecretKeyShouldNeverBeExported',
  };

  assert.equal('geminiApiKey' in stripSensitiveSettings(settingsWithKey), false);

  const legacyQuickOrder: OrderLog = {
    id: 'quick-1',
    service: 'Food',
    timestamp: new Date('2026-12-10T04:00:00Z').getTime(),
    lat: -6.59,
    lng: 106.79,
  };

  const fullTrip = createStructuredOrder(
    {
      id: 'trip-1',
      service: 'Food',
      timestamp: new Date('2026-12-13T05:30:00Z').getTime(),
      lat: null,
      lng: null,
      tarif: 22000,
      durasiMenit: 30,
      gabungan: true,
      orders: [
        { noPesanan: '#194', resto: 'Mie Gacoan' },
        { noPesanan: '#195', resto: 'Mixue' },
      ],
      sumber: 'rincian',
    },
    settingsWithKey
  );

  const payload = buildAppBackupPayload({
    orders: [legacyQuickOrder, fullTrip],
    popupEvaluations: [makeEval('ev-1', '2026-12-13', 'Mie Gacoan', 14000)],
    settings: settingsWithKey,
    exportedDateKey: '2026-12-14',
  });

  const json = JSON.stringify(payload);
  assert.equal(json.includes('AIzaSecretKeyShouldNeverBeExported'), false);
  assert.equal('geminiApiKey' in payload.data.settings, false);
  assert.equal(payload.data.settings.dailyTarget, 600000);
  assert.equal(payload.data.orders.length, 1);
  assert.equal(payload.data.trips?.length, 1);

  const parsed = parseAndSummarizeBackup(json, DEFAULT_APP_SETTINGS);
  assert.equal(parsed.summary.tripCount, 2); // 1 quick order + 1 full trip
  assert.equal(parsed.summary.orderCount, 3); // 1 quick order + 2 orders in gabungan trip
  assert.equal(parsed.summary.evaluationCount, 1);
  assert.equal(parsed.summary.oldestDate, '2026-12-10');
  assert.equal(parsed.summary.newestDate, '2026-12-13');
});

test('mergeBackupData with merge mode skips duplicates across id, noPesanan, riwayat key, and legacy timestamps', () => {
  const currentTrip1 = createStructuredOrder(
    {
      id: 'cur-1',
      service: 'Food',
      timestamp: new Date('2026-12-13T05:00:00Z').getTime(),
      lat: null,
      lng: null,
      tarif: 14000,
      jamSelesai: '12:25',
      durasiMenit: 25,
      orders: [{ noPesanan: '#194', resto: 'Mie Gacoan' }],
      sumber: 'rincian',
    },
    DEFAULT_APP_SETTINGS
  );

  const currentTrip2 = createStructuredOrder(
    {
      id: 'cur-2',
      service: 'Food',
      timestamp: new Date('2026-12-13T06:00:00Z').getTime(),
      lat: null,
      lng: null,
      tarif: 18000,
      jamSelesai: '13:30',
      orders: [{ noPesanan: '', resto: 'HokBen' }],
      sumber: 'riwayat',
    },
    DEFAULT_APP_SETTINGS
  );

  const currentLegacy = createStructuredOrder(
    {
      id: 'cur-legacy',
      service: 'SPX',
      timestamp: 1765600000000,
      lat: null,
      lng: null,
    },
    DEFAULT_APP_SETTINGS
  );

  // Incoming backup contains:
  // - dup by id ('cur-1')
  // - dup by noPesanan ('194') with different id
  // - dup by riwayat key ('2026-12-13' + '13:31' <= 2 min + 18000)
  // - dup legacy quick order (same timestamp + service)
  // - 1 brand new trip ('new-1', #555)
  const incomingRaw = JSON.stringify({
    backupVersion: 1,
    appVersion: '1.3',
    exportedAt: '2026-12-14T00:00:00Z',
    exportedDateKey: '2026-12-14',
    data: {
      orders: [
        {
          id: 'dup-legacy-id',
          service: 'SPX',
          timestamp: 1765600000000,
          lat: null,
          lng: null,
        },
      ],
      trips: [
        currentTrip1,
        {
          ...currentTrip1,
          id: 'different-id-same-order-no',
          orders: [{ noPesanan: '194', resto: 'Mie Gacoan' }],
        },
        {
          ...currentTrip2,
          id: 'different-id-same-riwayat',
          jamSelesai: '13:31',
        },
        {
          ...currentTrip1,
          id: 'new-1',
          tanggal: '2026-12-12',
          jamSelesai: '11:00',
          tarif: 16500,
          total: 16500,
          biayaPengantaran: 16500,
          orders: [{ noPesanan: '#555', resto: 'Solaria' }],
        },
      ],
      popupEvaluations: [
        makeEval('ev-1', '2026-12-13', 'Mie Gacoan', 14000), // dup by id
        makeEval('ev-dup-key', '2026-12-13', 'Mie Gacoan', 14000), // dup by fields
        makeEval('ev-new', '2026-12-12', 'Solaria', 16500), // new
      ],
      settings: { ...DEFAULT_APP_SETTINGS, dailyTarget: 750000 },
    },
  });

  const parsed = parseAndSummarizeBackup(incomingRaw, DEFAULT_APP_SETTINGS);
  const currentSettings = {
    ...DEFAULT_APP_SETTINGS,
    dailyTarget: 500000,
    geminiApiKey: 'AIzaLocalKeyMustStay',
  };

  const merged = mergeBackupData({
    current: {
      orders: [currentTrip1, currentTrip2, currentLegacy],
      popupEvaluations: [makeEval('ev-1', '2026-12-13', 'Mie Gacoan', 14000)],
      settings: currentSettings,
      personalSpots: [],
      restoNotes: [],
      finance: {
        dateKey: '2026-12-14',
        grossIncome: 0,
        fuelCost: 0,
        foodCost: 0,
        parkingCost: 0,
        dailyTarget: 500000,
        codCash: 0,
        codDeposit: 0,
      },
      financeHistory: [],
      modes: { rainMode: false, homeMode: false },
    },
    incoming: parsed,
    mode: 'merge',
  });

  assert.equal(merged.addedTrips, 1);
  assert.equal(merged.skippedDuplicateTrips, 3); // 1 deduped during parse, 3 matched against current
  assert.equal(merged.nextOrders.length, 4);
  assert.equal(merged.addedEvals, 1);
  assert.equal(merged.skippedDuplicateEvals, 1);
  assert.equal(merged.nextEvaluations.length, 2);
  // Merge preserves current settings & Gemini API key
  assert.equal(merged.nextSettings.dailyTarget, 500000);
  assert.equal(merged.nextSettings.geminiApiKey, 'AIzaLocalKeyMustStay');

  // Replace mode overwrites trips/evals/settings but still preserves local Gemini API key
  const replaced = mergeBackupData({
    current: {
      orders: [currentTrip1, currentTrip2, currentLegacy],
      popupEvaluations: [makeEval('ev-1', '2026-12-13', 'Mie Gacoan', 14000)],
      settings: currentSettings,
      personalSpots: [],
      restoNotes: [],
      finance: {
        dateKey: '2026-12-14',
        grossIncome: 0,
        fuelCost: 0,
        foodCost: 0,
        parkingCost: 0,
        dailyTarget: 500000,
        codCash: 0,
        codDeposit: 0,
      },
      financeHistory: [],
      modes: { rainMode: false, homeMode: false },
    },
    incoming: parsed,
    mode: 'replace',
  });

  assert.equal(replaced.nextOrders.length, parsed.normalizedTrips.length);
  assert.equal(replaced.nextSettings.dailyTarget, 750000);
  assert.equal(replaced.nextSettings.geminiApiKey, 'AIzaLocalKeyMustStay');
});

test('shouldShowBackupReminder triggers only when > 7 days since last backup or oldest unbacked data', () => {
  const now = new Date('2026-12-14T10:00:00Z').getTime();
  const sixDaysAgo = now - 6 * 24 * 60 * 60 * 1000;
  const eightDaysAgo = now - 8 * 24 * 60 * 60 * 1000;

  assert.equal(
    shouldShowBackupReminder({
      lastBackupAt: sixDaysAgo,
      orders: [],
      popupEvaluations: [],
      nowMs: now,
    }).show,
    false
  );

  const overdue = shouldShowBackupReminder({
    lastBackupAt: eightDaysAgo,
    orders: [],
    popupEvaluations: [],
    nowMs: now,
  });
  assert.equal(overdue.show, true);
  assert.equal(overdue.daysSinceBackup, 8);

  // Never backed up + empty app -> no false alarm
  assert.equal(
    shouldShowBackupReminder({
      lastBackupAt: null,
      orders: [],
      popupEvaluations: [],
      nowMs: now,
    }).show,
    false
  );

  // Never backed up + 8-day-old trip -> show reminder
  const oldTrip = createStructuredOrder(
    {
      id: 'old-1',
      service: 'Food',
      timestamp: eightDaysAgo,
      lat: null,
      lng: null,
    },
    DEFAULT_APP_SETTINGS
  );
  assert.equal(
    shouldShowBackupReminder({
      lastBackupAt: null,
      orders: [oldTrip],
      popupEvaluations: [],
      nowMs: now,
    }).show,
    true
  );
});
