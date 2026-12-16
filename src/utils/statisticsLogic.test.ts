import assert from 'node:assert/strict';
import test from 'node:test';
import type { PopupEvaluationRecord, Trip } from '../types/field';
import { DEFAULT_APP_SETTINGS } from './homeDashboardLogic';
import {
  computeEvaluationAccuracy,
  computeFullStatistics,
  computeGabunganVsTunggal,
  computeHourlySlotStats,
  computePerRestoStats,
  computeSummaryStats,
  computeWeekdayStats,
  filterTripsByPeriod,
  generateAutoInsights,
} from './statisticsLogic';
import { deriveWibTimestamp } from './tripLogic';

function makeTrip(overrides: {
  id: string;
  tanggal: string;
  jamDiterima: string;
  jamTiba?: string;
  jamDiambil?: string;
  jamSelesai: string;
  resto: string;
  tarif: number;
  tip?: number;
  gabungan?: boolean;
  ordersCount?: number;
  sumber?: 'rincian' | 'riwayat';
}): Trip {
  const sumber = overrides.sumber ?? 'rincian';
  const jamTiba = overrides.jamTiba ?? overrides.jamDiterima;
  const jamDiambil = overrides.jamDiambil ?? overrides.jamTiba ?? overrides.jamDiterima;

  const parseM = (t: string) => {
    const [h, m] = t.split(':').map(Number);
    return h * 60 + m;
  };
  const diffM = (a: string, b: string) => {
    const d = parseM(b) - parseM(a);
    return d < 0 ? d + 1440 : d;
  };

  const menujuResto = sumber === 'rincian' ? diffM(overrides.jamDiterima, jamTiba) : 0;
  const tunggu = sumber === 'rincian' ? diffM(jamTiba, jamDiambil) : 0;
  const antar = sumber === 'rincian' ? diffM(jamDiambil, overrides.jamSelesai) : 0;
  const totalDur = sumber === 'rincian' ? diffM(overrides.jamDiterima, overrides.jamSelesai) : 0;

  const tip = overrides.tip ?? 0;
  const biayaPengantaran = overrides.tarif;
  const total = biayaPengantaran + tip;
  const lengkap = sumber === 'rincian' && totalDur > 0;
  const rpPerJam = lengkap ? Math.round((total / totalDur) * 60) : 0;
  const label = !lengkap
    ? null
    : rpPerJam >= DEFAULT_APP_SETTINGS.emasRpPerHour
    ? 'CUAN'
    : rpPerJam >= DEFAULT_APP_SETTINGS.bagusRpPerHour
    ? 'STANDAR'
    : 'SAMPAH';

  const orderCount = overrides.ordersCount ?? (overrides.gabungan ? 2 : 1);
  const orders = Array.from({ length: orderCount }, (_, idx) => ({
    noPesanan: `#${overrides.id}-${idx + 1}`,
    resto: overrides.resto,
  }));

  return {
    id: overrides.id,
    service: 'Food',
    timestamp: deriveWibTimestamp(overrides.tanggal, overrides.jamDiterima || overrides.jamSelesai),
    lat: null,
    lng: null,
    tanggal: overrides.tanggal,
    resto: overrides.resto,
    area: 'Bogor',
    tarif: total,
    poin: 0,
    cod: false,
    jamDiterima: sumber === 'rincian' ? overrides.jamDiterima : '',
    jamTiba: sumber === 'rincian' ? jamTiba : '',
    jamDiambil: sumber === 'rincian' ? jamDiambil : '',
    jamSelesai: overrides.jamSelesai,
    durasiMenit: totalDur,
    rpPerJam,
    label,
    orders,
    gabungan: Boolean(overrides.gabungan),
    biayaPengantaran,
    tip,
    total,
    tagihTunai: 0,
    durasi: {
      menujuResto,
      tunggu,
      antar,
      total: totalDur,
    },
    sumber,
    lengkap,
  };
}

function makeEval(overrides: Partial<PopupEvaluationRecord>): PopupEvaluationRecord {
  return {
    id: overrides.id ?? 'ev-1',
    tanggal: overrides.tanggal ?? '2026-12-14',
    jam: overrides.jam ?? '11:00',
    timestamp: overrides.timestamp ?? deriveWibTimestamp('2026-12-14', '11:00'),
    resto: overrides.resto ?? 'Mie Gacoan',
    restos: overrides.restos ?? [overrides.resto ?? 'Mie Gacoan'],
    tarif: overrides.tarif ?? 15000,
    tip: overrides.tip ?? 0,
    label: overrides.label ?? 'CUAN',
    estimasiMenit: overrides.estimasiMenit ?? 25,
    rpPerJam: overrides.rpPerJam ?? 50000,
    mode: overrides.mode ?? 'baru',
    keputusan: overrides.keputusan ?? 'AMBIL',
    cod: Boolean(overrides.cod),
    gabungan: Boolean(overrides.gabungan),
    actualDurasiMenit: overrides.actualDurasiMenit,
    matchedTripId: overrides.matchedTripId,
  };
}

test('computePerRestoStats enforces minimum 2 trips, computes waits, tags SERING LAMA (>=10m), and sorts by Rp/jam', () => {
  const trips: Trip[] = [
    // Hokben: 2 trips, long wait (12m, 14m -> avg 13m >= 10 => SERING LAMA), 18.000/jam (SAMPAH)
    makeTrip({
      id: 'h1',
      tanggal: '2026-12-14',
      jamDiterima: '10:00',
      jamTiba: '10:04',
      jamDiambil: '10:16', // wait 12
      jamSelesai: '10:30', // total 30m, tarif 9000 -> 18000/jam
      resto: 'HokBen Bogor',
      tarif: 9000,
    }),
    makeTrip({
      id: 'h2',
      tanggal: '2026-12-14',
      jamDiterima: '11:00',
      jamTiba: '11:06',
      jamDiambil: '11:20', // wait 14
      jamSelesai: '11:40', // total 40m, tarif 12000 -> 18000/jam
      resto: 'Hokben Bogor',
      tarif: 12000,
    }),
    // Gacoan: 2 trips, fast wait (4m, 6m -> avg 5m), 48.000/jam (CUAN >= 47211)
    makeTrip({
      id: 'g1',
      tanggal: '2026-12-14',
      jamDiterima: '12:00',
      jamTiba: '12:05',
      jamDiambil: '12:09', // wait 4
      jamSelesai: '12:30', // total 30m, tarif 24000 -> 48000/jam
      resto: 'Mie Gacoan',
      tarif: 24000,
    }),
    makeTrip({
      id: 'g2',
      tanggal: '2026-12-14',
      jamDiterima: '13:00',
      jamTiba: '13:03',
      jamDiambil: '13:09', // wait 6
      jamSelesai: '13:30', // total 30m, tarif 24000 -> 48000/jam
      resto: 'Mie Gacoan',
      tarif: 24000,
    }),
    // Only 1 trip -> MUST NOT appear in per-resto list
    makeTrip({
      id: 's1',
      tanggal: '2026-12-14',
      jamDiterima: '14:00',
      jamTiba: '14:02',
      jamDiambil: '14:04',
      jamSelesai: '14:20',
      resto: 'Solo Resto',
      tarif: 20000,
    }),
    // Riwayat trip (no duration) -> MUST NOT count towards per-resto
    makeTrip({
      id: 'r1',
      tanggal: '2026-12-14',
      jamDiterima: '',
      jamSelesai: '15:00',
      resto: 'Solo Resto',
      tarif: 15000,
      sumber: 'riwayat',
    }),
  ];

  const perResto = computePerRestoStats(trips, DEFAULT_APP_SETTINGS);
  assert.equal(perResto.length, 2);
  assert.equal(perResto[0].restoName, 'Mie Gacoan');
  assert.equal(perResto[0].avgRpPerJam, 48000);
  assert.equal(perResto[0].avgWaitMin, 5);
  assert.equal(perResto[0].avgPickupMin, 4);
  assert.equal(perResto[0].dominantLabel, 'CUAN');
  assert.equal(perResto[0].isSeringLama, false);

  assert.equal(perResto[1].restoName, 'HokBen Bogor');
  assert.equal(perResto[1].tripCount, 2);
  assert.equal(perResto[1].avgRpPerJam, 18000);
  assert.equal(perResto[1].avgWaitMin, 13);
  assert.equal(perResto[1].dominantLabel, 'SAMPAH');
  assert.equal(perResto[1].isSeringLama, true);
});

test('computeSummaryStats calculates Rp/jam aktif vs Rp/jam termasuk jeda across days with long idle gaps and excludes riwayat from Rp/jam', () => {
  const trips: Trip[] = [
    // Day 1 (2026-12-13):
    // Trip 1: 10:00 - 10:30 (30m) Rp15.000
    // Idle gap: 10:30 -> 13:30 (3 hours idle!)
    // Trip 2: 13:30 - 14:00 (30m) Rp15.000
    // Span = 10:00 -> 14:00 = 240m (4 hours), active = 60m (1 hour), income = Rp30.000
    makeTrip({
      id: 'd1-1',
      tanggal: '2026-12-13',
      jamDiterima: '10:00',
      jamSelesai: '10:30',
      resto: 'Gacoan',
      tarif: 15000,
      gabungan: true,
      ordersCount: 2,
    }),
    makeTrip({
      id: 'd1-2',
      tanggal: '2026-12-13',
      jamDiterima: '13:30',
      jamSelesai: '14:00',
      resto: 'Mixue',
      tarif: 15000,
    }),
    // Day 2 (2026-12-14):
    // Trip 3: 08:00 - 09:00 (60m) Rp30.000
    // Span = 60m (1 hour), active = 60m (1 hour), income = Rp30.000
    makeTrip({
      id: 'd2-1',
      tanggal: '2026-12-14',
      jamDiterima: '08:00',
      jamSelesai: '09:00',
      resto: 'Solaria',
      tarif: 30000,
    }),
    // Riwayat trip (no duration) -> adds Rp20.000 to totalPendapatan, +1 trip, +1 order, NOT in Rp/jam
    makeTrip({
      id: 'd2-riw',
      tanggal: '2026-12-14',
      jamDiterima: '',
      jamSelesai: '10:15',
      resto: 'KFC',
      tarif: 20000,
      sumber: 'riwayat',
    }),
  ];

  const summary = computeSummaryStats(trips, DEFAULT_APP_SETTINGS);
  assert.equal(summary.totalPendapatan, 80000);
  assert.equal(summary.jumlahTrip, 4);
  assert.equal(summary.jumlahOrder, 5); // 2 + 1 + 1 + 1
  assert.equal(summary.tripsWithDurationCount, 3);
  assert.equal(summary.tripsWithoutDurationCount, 1);
  assert.equal(summary.totalActiveMinutes, 120);
  assert.equal(summary.totalActiveHours, 2);
  // Active rate: 60.000 / 2 hours = 30.000/jam
  assert.equal(summary.rpPerJamAktif, 30000);
  // Idle-inclusive rate across 2 days: 60.000 / (4h + 1h = 5h) = 12.000/jam
  assert.equal(summary.totalSpanMinutes, 300);
  assert.equal(summary.rpPerJamTermasukJeda, 12000);
});

test('computeHourlySlotStats and computeWeekdayStats group trips into 2-hour buckets and Sen-Min with lowData flags', () => {
  const trips: Trip[] = [
    // 2026-12-14 is Monday (Senin); 3 trips at 10-12 => NOT lowData, avg (54k+48k+48k)/3 = 50k => CUAN
    makeTrip({ id: 'm1', tanggal: '2026-12-14', jamDiterima: '10:05', jamSelesai: '10:35', resto: 'A', tarif: 27000 }), // 54k
    makeTrip({ id: 'm2', tanggal: '2026-12-14', jamDiterima: '11:10', jamSelesai: '11:40', resto: 'A', tarif: 24000 }), // 48k
    makeTrip({ id: 'm3', tanggal: '2026-12-14', jamDiterima: '11:45', jamSelesai: '12:15', resto: 'A', tarif: 24000 }), // 48k
    // 2026-12-13 is Sunday (Minggu); 1 trip at 16-18 => lowData = true, 18k => SAMPAH
    makeTrip({ id: 'su1', tanggal: '2026-12-13', jamDiterima: '16:20', jamSelesai: '16:50', resto: 'B', tarif: 9000 }), // 18k
  ];

  const hourly = computeHourlySlotStats(trips, DEFAULT_APP_SETTINGS);
  const slot10 = hourly.find((h) => h.shortRange === '10-12');
  const slot16 = hourly.find((h) => h.shortRange === '16-18');
  assert.equal(slot10?.tripCount, 3);
  assert.equal(slot10?.avgRpPerJam, 50000);
  assert.equal(slot10?.qualityLabel, 'CUAN');
  assert.equal(slot10?.lowData, false);

  assert.equal(slot16?.tripCount, 1);
  assert.equal(slot16?.avgRpPerJam, 18000);
  assert.equal(slot16?.qualityLabel, 'SAMPAH');
  assert.equal(slot16?.lowData, true);

  const weekdays = computeWeekdayStats(trips, DEFAULT_APP_SETTINGS);
  assert.equal(weekdays.length, 7);
  assert.equal(weekdays[0].label, 'Sen');
  assert.equal(weekdays[0].tripCount, 3);
  assert.equal(weekdays[0].lowData, false);
  assert.equal(weekdays[6].label, 'Min');
  assert.equal(weekdays[6].tripCount, 1);
  assert.equal(weekdays[6].lowData, true);
});

test('computeEvaluationAccuracy computes MAE, <=5 min percent, and dynamically recalculated label distribution', () => {
  const evals: PopupEvaluationRecord[] = [
    makeEval({ id: '1', label: 'CUAN', rpPerJam: 50000, keputusan: 'AMBIL', estimasiMenit: 25, actualDurasiMenit: 28 }), // diff 3 (<=5)
    makeEval({ id: '2', label: 'CUAN', rpPerJam: 49000, keputusan: 'AMBIL', estimasiMenit: 20, actualDurasiMenit: 25 }), // diff 5 (<=5)
    makeEval({ id: '3', label: 'STANDAR', rpPerJam: 40000, keputusan: 'AMBIL', estimasiMenit: 22, actualDurasiMenit: 30 }), // diff 8 (>5)
    makeEval({ id: '4', label: 'STANDAR', rpPerJam: 38000, keputusan: 'SKIP' }),
    makeEval({ id: '5', label: 'SAMPAH', rpPerJam: 20000, keputusan: 'SKIP' }),
    makeEval({ id: '6', label: 'SAMPAH', rpPerJam: 18000, keputusan: 'AMBIL' }),
  ];

  const acc = computeEvaluationAccuracy(evals, DEFAULT_APP_SETTINGS);
  assert.equal(acc.totalEvaluations, 6);
  assert.equal(acc.matchedCount, 3);
  // (3 + 5 + 8) / 3 = 5.333 -> 5.3
  assert.equal(acc.avgAbsDiffMenit, 5.3);
  assert.equal(acc.within5MinCount, 2);
  assert.equal(acc.within5MinPercent, 67);

  const cuanDist = acc.labelDistribution.find((d) => d.label === 'CUAN');
  const standarDist = acc.labelDistribution.find((d) => d.label === 'STANDAR');
  const sampahDist = acc.labelDistribution.find((d) => d.label === 'SAMPAH');
  assert.equal(cuanDist?.count, 2);
  assert.equal(cuanDist?.ambilPercent, 100);
  assert.equal(standarDist?.count, 2);
  assert.equal(standarDist?.ambilPercent, 50);
  assert.equal(sampahDist?.count, 2);
  assert.equal(sampahDist?.ambilPercent, 50);
});

test('generateAutoInsights respects max 4 insights and >= 3 trips threshold per finding', () => {
  // With only 2 trips at Hokben and 2 trips in slot 10-12 -> NO insights should be emitted
  const sparseTrips: Trip[] = [
    makeTrip({ id: 't1', tanggal: '2026-12-14', jamDiterima: '10:00', jamTiba: '10:02', jamDiambil: '10:15', jamSelesai: '10:30', resto: 'Hokben', tarif: 9000 }),
    makeTrip({ id: 't2', tanggal: '2026-12-14', jamDiterima: '11:00', jamTiba: '11:02', jamDiambil: '11:15', jamSelesai: '11:30', resto: 'Hokben', tarif: 9000 }),
  ];
  const sparseFull = computeFullStatistics({
    trips: sparseTrips,
    popupEvaluations: [],
    period: 'all',
    todayDateKey: '2026-12-14',
    settings: DEFAULT_APP_SETTINGS,
  });
  assert.equal(sparseFull.hasSufficientData, false);
  assert.equal(sparseFull.insights.length, 0);

  // Add rich dataset (>=3 slow Hokben trips, >=3 10-12 trips, >=3 Monday trips, >=3 gabungan & tunggal)
  const richTrips: Trip[] = [
    makeTrip({ id: 'r1', tanggal: '2026-12-14', jamDiterima: '10:00', jamTiba: '10:02', jamDiambil: '10:15', jamSelesai: '10:30', resto: 'Hokben', tarif: 9000, gabungan: false }),
    makeTrip({ id: 'r2', tanggal: '2026-12-14', jamDiterima: '10:40', jamTiba: '10:42', jamDiambil: '10:55', jamSelesai: '11:10', resto: 'Hokben', tarif: 9000, gabungan: false }),
    makeTrip({ id: 'r3', tanggal: '2026-12-14', jamDiterima: '11:15', jamTiba: '11:17', jamDiambil: '11:30', jamSelesai: '11:45', resto: 'Hokben', tarif: 9300, gabungan: false }),
    makeTrip({ id: 'r4', tanggal: '2026-12-14', jamDiterima: '12:00', jamTiba: '12:02', jamDiambil: '12:06', jamSelesai: '12:30', resto: 'Gacoan', tarif: 15000, gabungan: true }),
    makeTrip({ id: 'r5', tanggal: '2026-12-14', jamDiterima: '12:40', jamTiba: '12:42', jamDiambil: '12:45', jamSelesai: '13:10', resto: 'Gacoan', tarif: 16000, gabungan: true }),
    makeTrip({ id: 'r6', tanggal: '2026-12-14', jamDiterima: '13:15', jamTiba: '13:17', jamDiambil: '13:20', jamSelesai: '13:45', resto: 'Gacoan', tarif: 17000, gabungan: true }),
  ];

  const richFull = computeFullStatistics({
    trips: richTrips,
    popupEvaluations: [],
    period: 'all',
    todayDateKey: '2026-12-14',
    settings: DEFAULT_APP_SETTINGS,
  });

  assert.equal(richFull.hasSufficientData, true);
  assert.ok(richFull.insights.length >= 3 && richFull.insights.length <= 4);
  assert.ok(richFull.insights[0].includes('Hokben'));
  assert.ok(richFull.insights[0].includes('di bawah batas STANDAR SNI'));
  assert.ok(richFull.insights.some((s) => s.includes('Jam 12-14 paling tinggi')));
  assert.ok(richFull.insights.some((s) => s.includes('Order gabungan')));

  // Verify period filter respects today vs 7d
  const oldTrip = makeTrip({
    id: 'old',
    tanggal: '2026-11-01',
    jamDiterima: '10:00',
    jamSelesai: '10:30',
    resto: 'Lama',
    tarif: 20000,
  });
  assert.equal(filterTripsByPeriod([...richTrips, oldTrip], '7d', '2026-12-14').length, 6);
  assert.equal(filterTripsByPeriod([...richTrips, oldTrip], 'all', '2026-12-14').length, 7);

  // Gabungan vs Tunggal check
  const gvt = computeGabunganVsTunggal(richTrips, DEFAULT_APP_SETTINGS);
  assert.equal(gvt.gabungan.tripCount, 3);
  assert.equal(gvt.tunggal.tripCount, 3);
  assert.ok(gvt.gabungan.avgRpPerJam > gvt.tunggal.avgRpPerJam);

  // Direct generateAutoInsights cap check
  const capped = generateAutoInsights({
    perResto: richFull.perResto,
    hourlyBuckets: richFull.hourlyBuckets,
    weekdayBuckets: richFull.weekdayBuckets,
    gabunganVsTunggal: richFull.gabunganVsTunggal,
    summary: richFull.summary,
    evaluationAccuracy: richFull.evaluationAccuracy,
    settings: DEFAULT_APP_SETTINGS,
  });
  assert.ok(capped.length <= 4);
});
