import assert from 'node:assert/strict';
import test from 'node:test';
import { APP_VERSION, CHANGELOG } from '../version';
import { DEFAULT_GEMINI_MODEL, GEMINI_VISION_MODEL } from './geminiScreenshotService';
import {
  DEFAULT_APP_SETTINGS,
  calculateOrderMetrics,
  classifyOrderLabel,
  computeHomeDashboardStats,
  createStructuredOrder,
  migrateLegacyOrders,
  migrateSavedSettings,
  sanitizeSettings,
} from './homeDashboardLogic';

test('version system exposes APP_VERSION 1.7 and structured CHANGELOG', () => {
  assert.equal(APP_VERSION, '1.7');
  assert.ok(CHANGELOG.length >= 11);
  assert.equal(CHANGELOG[0].version, '1.7');
  assert.equal(CHANGELOG[1].version, '1.6');
  assert.equal(CHANGELOG[2].version, '1.5.2');
  assert.equal(CHANGELOG[3].version, '1.5.1');
  assert.equal(CHANGELOG[4].version, '1.5');
  assert.equal(CHANGELOG[5].version, '1.4');
  assert.equal(CHANGELOG[6].version, '1.3');
  assert.equal(CHANGELOG[7].version, '1.2');
  assert.equal(CHANGELOG[8].version, '1.1.1');
  assert.equal(CHANGELOG[9].version, '1.1');
  assert.equal(CHANGELOG[10].version, '1.0');
  assert.ok(CHANGELOG[0].changes.length >= 2);
  assert.equal(DEFAULT_GEMINI_MODEL, 'gemini-3.5-flash-lite');
  assert.equal(GEMINI_VISION_MODEL, 'gemini-3.5-flash-lite');
});

test('DEFAULT_APP_SETTINGS uses v1.6 target thresholds (37769/47211) and migrates legacy settings cleanly', () => {
  assert.equal(DEFAULT_APP_SETTINGS.fuelPricePerLiter, 10000);
  assert.equal(DEFAULT_APP_SETTINGS.fuelKmPerLiter, 40);
  assert.equal(DEFAULT_APP_SETTINGS.monthlyNetTarget, 4000000);
  assert.equal(DEFAULT_APP_SETTINGS.workDaysPerMonth, 26);
  assert.equal(DEFAULT_APP_SETTINGS.dailyOnBidHours, 5);
  assert.equal(DEFAULT_APP_SETTINGS.dailyFuelCost, 35000);
  assert.equal(DEFAULT_APP_SETTINGS.cuanFactor, 1.25);
  assert.equal(DEFAULT_APP_SETTINGS.manualThresholdsEnabled, false);
  assert.equal(DEFAULT_APP_SETTINGS.bagusRpPerHour, 37769);
  assert.equal(DEFAULT_APP_SETTINGS.emasRpPerHour, 47211);
  assert.equal(DEFAULT_APP_SETTINGS.incentivePerPoint, 0);
  assert.equal(DEFAULT_APP_SETTINGS.geminiModel, 'gemini-3.5-flash-lite');

  // Legacy user still on 1.1 default (20000/24000) gets auto-upgraded to v1.6 target formula (37769/47211)
  const upgraded = migrateSavedSettings({
    fuelPricePerLiter: 10000,
    fuelKmPerLiter: 40,
    dailyTarget: 500000,
    bagusRpPerHour: 20000,
    emasRpPerHour: 24000,
    incentivePerPoint: 0,
  });
  assert.equal(upgraded.migrated, true);
  assert.equal(upgraded.settings.targetV16Migrated, true);
  assert.equal(upgraded.settings.manualThresholdsEnabled, false);
  assert.equal(upgraded.settings.bagusRpPerHour, 37769);
  assert.equal(upgraded.settings.emasRpPerHour, 47211);
  assert.equal(upgraded.settings.geminiModel, 'gemini-3.5-flash-lite');

  // User who explicitly enabled manual thresholds & custom model retains them
  const custom = migrateSavedSettings({
    manualThresholdsEnabled: true,
    manualStandarRpPerHour: 22000,
    manualCuanRpPerHour: 30000,
    geminiApiKey: 'AIzaTestKey123',
    geminiModel: 'gemini-4-hydrogen',
  });
  assert.equal(custom.settings.manualThresholdsEnabled, true);
  assert.equal(custom.settings.bagusRpPerHour, 22000);
  assert.equal(custom.settings.emasRpPerHour, 30000);
  assert.equal(custom.settings.geminiApiKey, 'AIzaTestKey123');
  assert.equal(custom.settings.geminiModel, 'gemini-4-hydrogen');

  const sanitized = sanitizeSettings({
    fuelPricePerLiter: -500,
    fuelKmPerLiter: 0,
    dailyTarget: 600000,
    manualThresholdsEnabled: true,
    manualStandarRpPerHour: 30000,
    manualCuanRpPerHour: 20000, // clamped to >= manualStandarRpPerHour
    incentivePerPoint: 500,
    geminiModel: '   ',
  });
  assert.equal(sanitized.fuelPricePerLiter, 10000);
  assert.equal(sanitized.fuelKmPerLiter, 40);
  assert.equal(sanitized.dailyTarget, 600000);
  assert.equal(sanitized.bagusRpPerHour, 30000);
  assert.equal(sanitized.emasRpPerHour, 30000);
  assert.equal(sanitized.incentivePerPoint, 500);
  assert.equal(sanitized.geminiModel, 'gemini-3.5-flash-lite');
});

test('classifyOrderLabel and calculateOrderMetrics categorize CUAN, STANDAR, and SAMPAH with T=37769 / CUAN=47211', () => {
  assert.equal(classifyOrderLabel(47211, DEFAULT_APP_SETTINGS), 'CUAN');
  assert.equal(classifyOrderLabel(47210, DEFAULT_APP_SETTINGS), 'STANDAR');
  assert.equal(classifyOrderLabel(37769, DEFAULT_APP_SETTINGS), 'STANDAR');
  assert.equal(classifyOrderLabel(37768, DEFAULT_APP_SETTINGS), 'SAMPAH');

  const m = calculateOrderMetrics(
    { tarif: 15000, poin: 2, durasiMenit: 20 },
    { ...DEFAULT_APP_SETTINGS, incentivePerPoint: 1000 }
  );
  assert.equal(m.rpPerJam, 51000);
  assert.equal(m.label, 'CUAN');
});

test('migrateLegacyOrders converts legacy records to full Trip structure without losing fields', () => {
  const legacyRaw = [
    {
      id: 'legacy-1',
      service: 'Food',
      timestamp: new Date('2026-12-13T05:15:00Z').getTime(), // 12:15 WIB on 2026-12-13
      lat: -6.5979,
      lng: 106.7621,
    },
    {
      id: 'legacy-2',
      service: 'SPX',
      timestamp: new Date('2026-12-13T08:40:00Z').getTime(), // 15:40 WIB
      lat: null,
      lng: null,
    },
  ];

  const result = migrateLegacyOrders(legacyRaw, DEFAULT_APP_SETTINGS);
  assert.equal(result.migrated, true);
  assert.equal(result.orders.length, 2);

  assert.equal(result.orders[0].tanggal, '2026-12-13');
  assert.equal(result.orders[0].jamDiterima, '12:15');
  assert.equal(result.orders[0].area, 'Ciomas & Pagelaran');
  assert.equal(result.orders[0].resto, 'Order ShopeeFood');
  assert.equal(result.orders[0].total, 0);
  assert.equal(result.orders[0].sumber, 'riwayat');
  assert.equal(result.orders[0].lengkap, false);
  assert.equal(result.orders[0].label, null);

  assert.equal(result.orders[1].jamDiterima, '15:40');
  assert.equal(result.orders[1].area, 'Bogor & Ciomas');

  // Re-running migration on already structured trips must report migrated: false
  const secondPass = migrateLegacyOrders(result.orders, DEFAULT_APP_SETTINGS);
  assert.equal(secondPass.migrated, false);
});

test('computeHomeDashboardStats counts DITERIMA as trips and ORDER as individual orders (including gabungan)', () => {
  const settings = { ...DEFAULT_APP_SETTINGS, dailyTarget: 500000, incentivePerPoint: 1000 };
  const orders = [
    createStructuredOrder(
      {
        id: 't1',
        service: 'Food',
        timestamp: new Date('2026-12-13T03:10:00Z').getTime(), // 10:10 WIB
        lat: -6.594,
        lng: 106.795,
        tarif: 22000,
        poin: 2,
        durasiMenit: 30, // (22000 + 2000)/30*60 = 48000 -> EMAS
        gabungan: true,
        orders: [
          { noPesanan: '#194', resto: 'Mie Gacoan' },
          { noPesanan: '#195', resto: 'Mixue' },
        ],
      },
      settings
    ),
    createStructuredOrder(
      {
        id: 't2',
        service: 'Food',
        timestamp: new Date('2026-12-13T05:30:00Z').getTime(), // 12:30 WIB
        lat: -6.598,
        lng: 106.762,
        resto: 'Bakso Seuseupan',
        tarif: 11000,
        poin: 0,
        durasiMenit: 30, // 22000/hr -> BAGUS (under new 20k/24k)
      },
      settings
    ),
    createStructuredOrder(
      {
        id: 't3',
        service: 'Food',
        timestamp: new Date('2026-12-12T05:30:00Z').getTime(), // Yesterday
        lat: null,
        lng: null,
        tarif: 20000,
        durasiMenit: 20,
      },
      settings
    ),
  ];

  const dashboard = computeHomeDashboardStats({
    orders,
    popupEvaluations: [
      {
        id: 'e1',
        tanggal: '2026-12-13',
        jam: '10:05',
        timestamp: 1,
        resto: 'Mie Gacoan',
        restos: ['Mie Gacoan'],
        tarif: 22000,
        tip: 0,
        label: 'CUAN',
        estimasiMenit: 25,
        rpPerJam: 52800, // >= 47211 -> CUAN
        mode: 'baru',
        keputusan: 'AMBIL',
        cod: false,
        gabungan: false,
      },
      {
        id: 'e2',
        tanggal: '2026-12-13',
        jam: '12:25',
        timestamp: 2,
        resto: 'Bakso Seuseupan',
        restos: ['Bakso Seuseupan'],
        tarif: 19500,
        tip: 0,
        label: 'STANDAR',
        estimasiMenit: 30,
        rpPerJam: 39000, // >= 37769 -> STANDAR
        mode: 'baru',
        keputusan: 'AMBIL',
        cod: false,
        gabungan: false,
      },
      {
        id: 'e3',
        tanggal: '2026-12-13',
        jam: '13:00',
        timestamp: 3,
        resto: 'Resto Jauh',
        restos: ['Resto Jauh'],
        tarif: 8000,
        tip: 0,
        label: 'SAMPAH',
        estimasiMenit: 35,
        rpPerJam: 13714, // < 37769 -> SAMPAH
        mode: 'baru',
        keputusan: 'SKIP',
        cod: false,
        gabungan: false,
      },
    ],
    finance: {
      dateKey: '2026-12-13',
      grossIncome: 0,
      yesterdayIncentive: 0,
      fuelCost: 0,
      foodCost: 0,
      parkingCost: 0,
      dailyTarget: 188846,
      codCash: 0,
      codDeposit: 0,
    },
    settings,
    todayDateKey: '2026-12-13',
    currentHourWib: 14,
  });

  // 22000 + 2000 + 11000 = 35000 (todayIncomeRp remains driven by actual trips)
  assert.equal(dashboard.todayIncomeRp, 35000);
  assert.equal(dashboard.orderCount, 3); // 2 orders in gabungan + 1 single order
  // 4-stat row reflects today's popup evaluations dynamically from rpPerJam
  assert.equal(dashboard.stats.cuan, 1);
  assert.equal(dashboard.stats.standar, 1);
  assert.equal(dashboard.stats.diterima, 2); // 2 AMBIL decisions
  assert.equal(dashboard.stats.order, 3); // 3 total popup evaluations
  assert.equal(dashboard.targetRp, 188846);
  assert.equal(dashboard.remainingRp, 153846);

  const hour10 = dashboard.hourlySeries.find((p) => p.hour === 10);
  const hour12 = dashboard.hourlySeries.find((p) => p.hour === 12);
  assert.equal(hour10?.incomeRp, 24000);
  assert.equal(hour12?.incomeRp, 11000);
});
