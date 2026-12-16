import test from 'node:test';
import assert from 'node:assert/strict';
import { BOGOR_CIOMAS_SPOTS } from '../data/bogorSpots';
import {
  analyzeOrderPatterns,
  buildMapsDirectionsUrl,
  buildMapsFacilitySearchUrl,
  calculateDailyNetProfit,
  estimateYesterdayIncentiveFromTrips,
  evaluateTripEfficiency,
  filterAndSortSpots,
  formatRupiah,
  generateCsvReport,
  getNextCorridorSpot,
  getWibClockContext,
} from './fieldLogic';

test('getWibClockContext detects Pagi/Siang/Sore/Malam, Weekday/Weekend, and Tanggal Muda vs Tua in WIB', () => {
  // 2026-04-06 is Monday, 02:30 UTC => 09:30 WIB (Pagi, Weekday, Tanggal Muda <= 10)
  const pagiCtx = getWibClockContext(new Date('2026-04-06T02:30:00Z'));
  assert.equal(pagiCtx.timePhase, 'Pagi');
  assert.equal(pagiCtx.dayType, 'Weekday');
  assert.equal(pagiCtx.datePhase, 'Tanggal Muda / Promo');
  assert.equal(pagiCtx.shortTime, '09:30');
  assert.equal(pagiCtx.dateKey, '2026-04-06');

  // 2026-04-18 is Saturday, 05:15 UTC => 12:15 WIB (Siang, Weekend, Tanggal Tua 11-24)
  const siangWeekend = getWibClockContext(new Date('2026-04-18T05:15:00Z'));
  assert.equal(siangWeekend.timePhase, 'Siang');
  assert.equal(siangWeekend.dayType, 'Weekend');
  assert.equal(siangWeekend.datePhase, 'Tanggal Tua');

  // 2026-04-26 is Sunday, 09:00 UTC => 16:00 WIB (Sore, Weekend, Tanggal Muda >= 25)
  const soreCtx = getWibClockContext(new Date('2026-04-26T09:00:00Z'));
  assert.equal(soreCtx.timePhase, 'Sore');
  assert.equal(soreCtx.datePhase, 'Tanggal Muda / Promo');

  // 2026-04-20 is Monday, 13:00 UTC => 20:00 WIB (Malam)
  const malamCtx = getWibClockContext(new Date('2026-04-20T13:00:00Z'));
  assert.equal(malamCtx.timePhase, 'Malam');
});

test('filterAndSortSpots filters rain-safe spots in Mode Hujan and orders corridor in Mode Pulang', () => {
  const rainOnly = filterAndSortSpots(BOGOR_CIOMAS_SPOTS, {
    timePhase: 'Sore',
    rainMode: true,
    homeMode: false,
    datePhase: 'Tanggal Tua',
  });
  assert.ok(rainOnly.length > 0);
  assert.ok(rainOnly.every((s) => s.rainSafe && s.rainBusy));

  const homeCorridor = filterAndSortSpots(BOGOR_CIOMAS_SPOTS, {
    timePhase: 'Malam',
    rainMode: false,
    homeMode: true,
    datePhase: 'Tanggal Tua',
  });
  for (let i = 1; i < homeCorridor.length; i++) {
    assert.ok(homeCorridor[i].corridorOrder > homeCorridor[i - 1].corridorOrder);
  }
  assert.equal(homeCorridor[0].id, 'taman-kencana');
  assert.equal(homeCorridor[homeCorridor.length - 1].area.includes('Ciomas'), true);
});

test('getNextCorridorSpot cycles cleanly to the next spot in the active list', () => {
  const list = BOGOR_CIOMAS_SPOTS.slice(0, 3);
  assert.equal(getNextCorridorSpot(list, list[0].id)?.id, list[1].id);
  assert.equal(getNextCorridorSpot(list, list[2].id)?.id, list[0].id);
  assert.equal(getNextCorridorSpot(list, null)?.id, list[0].id);
});

test('analyzeOrderPatterns counts daily totals, Food vs SPX split, and peak 2-hour window', () => {
  const orders = [
    { id: '1', service: 'Food' as const, timestamp: new Date('2026-04-06T04:10:00Z').getTime(), lat: -6.59, lng: 106.79 }, // 11:10 WIB
    { id: '2', service: 'Food' as const, timestamp: new Date('2026-04-06T05:20:00Z').getTime(), lat: -6.59, lng: 106.79 }, // 12:20 WIB
    { id: '3', service: 'SPX' as const, timestamp: new Date('2026-04-06T05:45:00Z').getTime(), lat: -6.60, lng: 106.76 }, // 12:45 WIB
    { id: '4', service: 'SPX' as const, timestamp: new Date('2026-04-05T11:00:00Z').getTime(), lat: null, lng: null }, // prev day 18:00 WIB
  ];

  const summary = analyzeOrderPatterns(orders, '2026-04-06');
  assert.equal(summary.totalToday, 3);
  assert.equal(summary.foodCount, 2);
  assert.equal(summary.spxCount, 1);
  assert.equal(summary.foodPercent, 67);
  assert.equal(summary.spxPercent, 33);
  assert.equal(summary.peakHourRange, '11:00 – 13:00 WIB');
  assert.equal(summary.peakHourCount, 3);
});

test('calculateDailyNetProfit computes net profit, yesterday incentive payout, expenses, and target progress', () => {
  const res = calculateDailyNetProfit({
    dateKey: '2026-04-06',
    grossIncome: 185000,
    yesterdayIncentive: 25000,
    fuelCost: 20000,
    foodCost: 15000,
    parkingCost: 5000,
    dailyTarget: 150000,
    codCash: 100000,
    codDeposit: 50000,
  });
  assert.equal(res.totalExpenses, 40000);
  assert.equal(res.tripNetProfit, 145000);
  assert.equal(res.yesterdayIncentive, 25000);
  assert.equal(res.netProfit, 170000);
  assert.equal(res.progressPercent, 100);
  assert.equal(res.remainingToTarget, 0);

  const tier0 = estimateYesterdayIncentiveFromTrips(5);
  assert.equal(tier0.estimatedAmount, 0);
  const tier2 = estimateYesterdayIncentiveFromTrips(13, 2500);
  assert.equal(tier2.estimatedAmount, 32500);
  const tier3 = estimateYesterdayIncentiveFromTrips(18, 2500);
  assert.equal(tier3.estimatedAmount, 55000);
});

test('evaluateTripEfficiency computes matic 115cc fuel cost (42 km/L @ Rp10.000) and status', () => {
  // 10 km, fare 16000, parking 2000 -> fuel = round(10/42 * 10000) = 2381 -> net = 11619 (~1162/km -> cuan? wait 11619/10 = 1162 < 1200 => boncos if 10km!)
  // Wait: let's test a clear cuan (5 km, fare 16000, parking 2000 -> fuel 1190, net 12810, 2562/km -> cuan)
  const cuan = evaluateTripEfficiency({ distanceKm: 5, fare: 16000, parking: 2000 });
  assert.equal(cuan.fuelCost, 1190);
  assert.equal(cuan.netProfit, 12810);
  assert.equal(cuan.status, 'cuan');

  // Standar: 8 km, fare 14400, parking 1000 -> fuel 1905, net 11495, 1437/km -> standar
  const standar = evaluateTripEfficiency({ distanceKm: 8, fare: 14400, parking: 1000 });
  assert.equal(standar.status, 'standar');

  // Boncos: 14 km, fare 8000, parking 4000 -> fuel 3333, net 667 -> boncos
  const boncos = evaluateTripEfficiency({ distanceKm: 14, fare: 8000, parking: 4000 });
  assert.equal(boncos.status, 'boncos');
});

test('Maps URLs, Rupiah formatting, and CSV export format cleanly', () => {
  assert.equal(formatRupiah(150000), 'Rp150.000');
  assert.equal(formatRupiah(-5000), '-Rp5.000');
  assert.equal(
    buildMapsDirectionsUrl(-6.59, 106.79),
    'https://www.google.com/maps/dir/?api=1&destination=-6.59,106.79'
  );
  assert.ok(buildMapsFacilitySearchUrl('SPBU Terdekat', { lat: -6.597, lng: 106.762 }).includes('SPBU%20Terdekat'));

  const csv = generateCsvReport({
    orders: [
      {
        id: '1',
        service: 'Food',
        timestamp: new Date('2026-04-06T04:10:00Z').getTime(),
        lat: -6.59,
        lng: 106.79,
        tanggal: '2026-04-06',
        jamDiterima: '11:10',
        jamTiba: '11:15',
        jamDiambil: '11:22',
        jamSelesai: '11:40',
        resto: 'Mie Gacoan',
        total: 18000,
        durasi: { menujuResto: 5, tunggu: 7, antar: 18, total: 30 },
        durasiMenit: 30,
        rpPerJam: 36000,
        label: 'CUAN',
        sumber: 'rincian',
        lengkap: true,
      },
    ],
    popupEvaluations: [
      {
        id: 'ev-1',
        tanggal: '2026-04-06',
        jam: '11:08',
        timestamp: new Date('2026-04-06T04:08:00Z').getTime(),
        resto: 'Mie Gacoan',
        restos: ['Mie Gacoan'],
        tarif: 18000,
        tip: 0,
        label: 'CUAN',
        estimasiMenit: 25,
        rpPerJam: 43200,
        mode: 'baru',
        keputusan: 'AMBIL',
        cod: false,
        gabungan: false,
        actualDurasiMenit: 30,
        matchedTripId: '1',
      },
    ],
    finance: {
      dateKey: '2026-04-06',
      grossIncome: 120000,
      fuelCost: 15000,
      foodCost: 10000,
      parkingCost: 4000,
      dailyTarget: 150000,
      codCash: 50000,
      codDeposit: 25000,
    },
  });
  assert.ok(csv.includes('RINGKASAN KEUANGAN HARIAN'));
  assert.ok(csv.includes('RIWAYAT ORDER MASUK'));
  assert.ok(csv.includes('RIWAYAT PENILAIAN POPUP'));
  assert.ok(csv.includes('Tanggal,Jam Diterima,Jam Tiba,Jam Diambil,Jam Selesai'));
  assert.ok(csv.includes('Tanggal,Jam,Mode,Resto'));
  assert.ok(csv.includes('Mie Gacoan'));
  assert.ok(csv.includes('STANDAR SNI')); // 43200/jam recalculated against default T=37769
  assert.ok(csv.includes('SAMPAH!')); // 36000/jam recalculated against default T=37769
  assert.ok(csv.includes('91000'));
});
