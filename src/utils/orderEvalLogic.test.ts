import assert from 'node:assert/strict';
import test from 'node:test';
import type { PopupEvaluationRecord, PopupExtractionData, Trip } from '../types/field';
import { DEFAULT_APP_SETTINGS, createStructuredOrder } from './homeDashboardLogic';
import {
  doesRestoMatch,
  estimatePopupEvaluation,
  findMatchingEvaluationForTrip,
  matchPopupEvaluationsWithImportedTrips,
} from './orderEvalLogic';

function makeCompletedTrip(params: {
  id: string;
  tanggal?: string;
  resto: string;
  tarif: number;
  durasiMenit: number;
  gabungan?: boolean;
  jamDiterima?: string;
  jamSelesai?: string;
}): Trip {
  const trip = createStructuredOrder(
    {
      id: params.id,
      service: 'Food',
      timestamp: new Date(`${params.tanggal ?? '2026-12-13'}T05:00:00Z`).getTime(),
      lat: null,
      lng: null,
      resto: params.resto,
      tarif: params.tarif,
      durasiMenit: params.durasiMenit,
      gabungan: params.gabungan,
      orders: params.gabungan
        ? [
            { noPesanan: '#101', resto: params.resto },
            { noPesanan: '#102', resto: 'Mixue' },
          ]
        : [{ noPesanan: '#100', resto: params.resto }],
      sumber: 'rincian',
    },
    DEFAULT_APP_SETTINGS
  );
  if (params.tanggal) trip.tanggal = params.tanggal;
  if (params.jamDiterima) trip.jamDiterima = params.jamDiterima;
  if (params.jamSelesai) trip.jamSelesai = params.jamSelesai;
  return trip;
}

const EMPTY_POPUP: PopupExtractionData = {
  tarif: 12000,
  tip: null,
  cod: false,
  gabungan: false,
  jumlahOrder: 1,
  resto: ['HokBen Pajajaran'],
  jarakJemputKm: 0.8,
  jarakAntarKm: 2.4,
  estimasiMenit: null,
};

test('duration priority selects (a) popup estimasiMenit first with Sedang confidence', () => {
  const trips = [
    makeCompletedTrip({ id: '1', resto: 'HokBen', tarif: 12000, durasiMenit: 18 }),
    makeCompletedTrip({ id: '2', resto: 'HokBen', tarif: 12000, durasiMenit: 22 }),
    makeCompletedTrip({ id: '3', resto: 'HokBen', tarif: 12000, durasiMenit: 20 }),
  ];

  const res = estimatePopupEvaluation({
    popup: { ...EMPTY_POPUP, estimasiMenit: 15, tarif: 10000, tip: 2000 },
    mode: 'baru',
    trips,
    settings: DEFAULT_APP_SETTINGS,
  });

  assert.equal(res.durationSource, 'popup');
  assert.equal(res.estimasiMenit, 15);
  assert.equal(res.confidence, 'Sedang');
  // (10000 + 2000) / 15 * 60 = 48000 -> CUAN (>= 47211)
  assert.equal(res.rpPerJam, 48000);
  assert.equal(res.label, 'CUAN');
  assert.equal(res.skor, 100);
  assert.equal(res.rekomendasi, 'AMBIL');
  assert.ok(res.alasan.some((a) => a.includes('vs T ')));
});

test('duration priority uses (b) same-resto history (min 2 -> Sedang, >=3 -> Tinggi)', () => {
  const twoRestoTrips = [
    makeCompletedTrip({ id: '1', resto: 'HokBen - Pajajaran', tarif: 24000, durasiMenit: 28 }),
    makeCompletedTrip({ id: '2', resto: 'HokBen Bogor', tarif: 24000, durasiMenit: 32 }),
    makeCompletedTrip({ id: '3', resto: 'Mie Gacoan', tarif: 12000, durasiMenit: 18 }),
  ];

  const resTwo = estimatePopupEvaluation({
    popup: { ...EMPTY_POPUP, tarif: 24000 },
    mode: 'baru',
    trips: twoRestoTrips,
    settings: DEFAULT_APP_SETTINGS,
  });
  assert.equal(resTwo.durationSource, 'resto_history');
  assert.equal(resTwo.estimasiMenit, 30);
  assert.equal(resTwo.confidence, 'Sedang');
  // 24000 / 30 * 60 = 48000 -> CUAN (>= 47211)
  assert.equal(resTwo.rpPerJam, 48000);
  assert.equal(resTwo.label, 'CUAN');

  const threeRestoTrips = [
    ...twoRestoTrips,
    makeCompletedTrip({ id: '4', resto: 'HokBen', tarif: 24000, durasiMenit: 36 }),
  ];
  const resThree = estimatePopupEvaluation({
    popup: { ...EMPTY_POPUP, tarif: 21000 },
    mode: 'baru',
    trips: threeRestoTrips,
    settings: DEFAULT_APP_SETTINGS,
  });
  assert.equal(resThree.durationSource, 'resto_history');
  assert.equal(resThree.estimasiMenit, 32); // (28+32+36)/3
  assert.equal(resThree.confidence, 'Tinggi');
  // 21000 / 32 * 60 = 39375 -> STANDAR (>= 37769, < 47211)
  assert.equal(resThree.rpPerJam, 39375);
  assert.equal(resThree.label, 'STANDAR');
  assert.equal(resThree.rekomendasi, 'AMBIL');
});

test('duration priority falls back to (c) type history then (d) Pengaturan defaults', () => {
  // Only 1 matching resto + 1 other single trip -> (c) single type history (avg 20 + 40 = 30)
  const typeTrips = [
    makeCompletedTrip({ id: '1', resto: 'HokBen', tarif: 12000, durasiMenit: 20 }),
    makeCompletedTrip({ id: '2', resto: 'Solaria', tarif: 12000, durasiMenit: 40 }),
    makeCompletedTrip({
      id: '3',
      resto: 'Mie Gacoan',
      tarif: 20000,
      durasiMenit: 50,
      gabungan: true,
    }),
  ];

  const singleRes = estimatePopupEvaluation({
    popup: { ...EMPTY_POPUP, resto: ['Bakmi GM'], tarif: 8000 },
    mode: 'baru',
    trips: typeTrips,
    settings: DEFAULT_APP_SETTINGS,
  });
  assert.equal(singleRes.durationSource, 'type_history');
  assert.equal(singleRes.estimasiMenit, 30);
  assert.equal(singleRes.confidence, 'Sedang');
  // 8000 / 30 * 60 = 16000 -> SAMPAH
  assert.equal(singleRes.rpPerJam, 16000);
  assert.equal(singleRes.label, 'SAMPAH');
  assert.equal(singleRes.rekomendasi, 'SKIP');

  const gabRes = estimatePopupEvaluation({
    popup: { ...EMPTY_POPUP, resto: ['Bakmi GM'], gabungan: true, jumlahOrder: 2 },
    mode: 'baru',
    trips: typeTrips,
    settings: DEFAULT_APP_SETTINGS,
  });
  assert.equal(gabRes.durationSource, 'type_history');
  assert.equal(gabRes.estimasiMenit, 50);

  // Empty history -> (d) Pengaturan defaults with Rendah confidence
  const defaultSingle = estimatePopupEvaluation({
    popup: { ...EMPTY_POPUP, jarakJemputKm: null, jarakAntarKm: null, cod: true },
    mode: 'baru',
    trips: [],
    settings: { ...DEFAULT_APP_SETTINGS, defaultSingleDurationMin: 25, defaultGabunganDurationMin: 40 },
  });
  assert.equal(defaultSingle.durationSource, 'default');
  assert.equal(defaultSingle.estimasiMenit, 25);
  assert.equal(defaultSingle.confidence, 'Rendah');
  assert.equal(defaultSingle.bbmRp, null);
  assert.equal(defaultSingle.tarifBersihRp, null);
  assert.ok(defaultSingle.alasan.some((a) => a.includes('COD')));

  const defaultGab = estimatePopupEvaluation({
    popup: { ...EMPTY_POPUP, gabungan: true },
    mode: 'baru',
    trips: [],
    settings: { ...DEFAULT_APP_SETTINGS, defaultGabunganDurationMin: 40 },
  });
  assert.equal(defaultGab.estimasiMenit, 40);
});

test('BBM and tarif bersih calculate only when both jarakJemputKm and jarakAntarKm exist', () => {
  const res = estimatePopupEvaluation({
    popup: { ...EMPTY_POPUP, tarif: 12000, jarakJemputKm: 1.0, jarakAntarKm: 3.0 },
    mode: 'baru',
    trips: [],
    settings: { ...DEFAULT_APP_SETTINGS, fuelPricePerLiter: 10000, fuelKmPerLiter: 40 },
  });
  // (4.0 / 40) * 10000 = 1000
  assert.equal(res.totalJarakKm, 4);
  assert.equal(res.bbmRp, 1000);
  assert.equal(res.tarifBersihRp, 11000);

  const partialDist = estimatePopupEvaluation({
    popup: { ...EMPTY_POPUP, tarif: 12000, jarakJemputKm: 1.0, jarakAntarKm: null },
    mode: 'baru',
    trips: [],
    settings: DEFAULT_APP_SETTINGS,
  });
  assert.equal(partialDist.bbmRp, null);
  assert.equal(partialDist.tarifBersihRp, null);
});

test('Tambahan di resto mode computes marginal rate from history diff or Pengaturan default', () => {
  const trips = [
    makeCompletedTrip({ id: 's1', resto: 'A', tarif: 10000, durasiMenit: 20, gabungan: false }),
    makeCompletedTrip({ id: 'g1', resto: 'A', tarif: 18000, durasiMenit: 35, gabungan: true }),
  ];

  // Historical diff = 35 - 20 = 15 min
  const addonHist = estimatePopupEvaluation({
    popup: { ...EMPTY_POPUP, tarif: 12000 },
    mode: 'tambahan',
    trips,
    settings: DEFAULT_APP_SETTINGS,
  });
  assert.equal(addonHist.durationSource, 'addon_history');
  assert.equal(addonHist.estimasiMenit, 15);
  assert.equal(addonHist.rpPerJam, 48000); // 12000/15*60 = 48000 -> CUAN (>= 47211)
  assert.equal(addonHist.label, 'CUAN');
  assert.ok(addonHist.alasan[0].includes('15 menit'));

  // Without gabungan history -> Pengaturan default 12 min
  const addonDef = estimatePopupEvaluation({
    popup: { ...EMPTY_POPUP, tarif: 8000 },
    mode: 'tambahan',
    trips: [],
    settings: { ...DEFAULT_APP_SETTINGS, defaultAddonDurationMin: 12 },
  });
  assert.equal(addonDef.durationSource, 'addon_default');
  assert.equal(addonDef.estimasiMenit, 12);
  assert.equal(addonDef.rpPerJam, 40000); // 8000/12*60 = 40000 -> STANDAR (>= 37769)
  assert.equal(addonDef.label, 'STANDAR');
  assert.ok(addonDef.alasan[0].includes('12 menit'));
});

test('matchPopupEvaluationsWithImportedTrips pairs AMBIL evaluations to Rincian trips and updates actual duration', () => {
  const importedTrip = makeCompletedTrip({
    id: 'trip-rincian-1',
    tanggal: '2026-12-13',
    resto: 'Mie Gacoan Bogor',
    tarif: 14000,
    durasiMenit: 31,
    jamDiterima: '11:12',
    jamSelesai: '11:43',
  });

  const evals: PopupEvaluationRecord[] = [
    {
      id: 'eval-1',
      tanggal: '2026-12-13',
      jam: '11:10',
      timestamp: Date.now(),
      resto: 'Mie Gacoan',
      restos: ['Mie Gacoan'],
      tarif: 14000,
      tip: 0,
      label: 'CUAN',
      estimasiMenit: 25,
      rpPerJam: 33600,
      mode: 'baru',
      keputusan: 'AMBIL',
      cod: false,
      gabungan: false,
    },
    {
      id: 'eval-2',
      tanggal: '2026-12-13',
      jam: '12:00',
      timestamp: Date.now(),
      resto: 'Mie Gacoan',
      restos: ['Mie Gacoan'],
      tarif: 14000,
      tip: 0,
      label: 'CUAN',
      estimasiMenit: 25,
      rpPerJam: 33600,
      mode: 'baru',
      keputusan: 'SKIP', // Should NOT be matched because SKIP
      cod: false,
      gabungan: false,
    },
  ];

  assert.equal(doesRestoMatch(['Mie Gacoan'], importedTrip), true);

  const matched = matchPopupEvaluationsWithImportedTrips([importedTrip], evals);
  assert.equal(matched.matchedCount, 1);
  assert.equal(matched.evaluations[0].actualDurasiMenit, 31);
  assert.equal(matched.evaluations[0].matchedTripId, 'trip-rincian-1');
  assert.equal(matched.evaluations[1].actualDurasiMenit, undefined);

  const found = findMatchingEvaluationForTrip(importedTrip, matched.evaluations);
  assert.equal(found?.id, 'eval-1');
  assert.equal(found?.estimasiMenit, 25);
  assert.equal(found?.actualDurasiMenit, 31);
});
