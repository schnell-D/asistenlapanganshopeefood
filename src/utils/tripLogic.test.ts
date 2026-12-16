import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_APP_SETTINGS } from './homeDashboardLogic';
import {
  applyConfirmedCandidatesToTrips,
  buildTripFromCandidate,
  calculateClockDiffMinutes,
  calculateTripIncomeAndRate,
  classifyTripLabel,
  computeTripDurationBreakdown,
  evaluateCandidatesAgainstExisting,
  groupTripsByDate,
  parseIndonesianDateToIso,
  type ScreenshotDraftCandidate,
} from './tripLogic';

function makeBaseCandidate(
  overrides: Partial<ScreenshotDraftCandidate> = {}
): ScreenshotDraftCandidate {
  return {
    draftId: 'draft-1',
    sourceFileName: 'ss1.jpg',
    sumber: 'rincian',
    tanggal: '2026-12-13',
    jamDiterima: '12:00',
    jamTiba: '12:05',
    jamDiambil: '12:12',
    jamSelesai: '12:30',
    orders: [{ noPesanan: '#194', resto: 'Gacoan Bogor' }],
    gabungan: false,
    biayaPengantaran: 12000,
    tip: 2000,
    total: 14000,
    poin: 2,
    cod: false,
    tagihTunai: 0,
    included: true,
    duplicateReason: null,
    mergeTargetId: null,
    mergeTargetSummary: null,
    ...overrides,
  };
}

test('duration breakdown handles normal trips and midnight crossings accurately', () => {
  assert.equal(calculateClockDiffMinutes('12:10', '12:34'), 24);
  assert.equal(calculateClockDiffMinutes('23:50', '00:15'), 25);

  const midnight = computeTripDurationBreakdown({
    jamDiterima: '23:50',
    jamTiba: '23:58',
    jamDiambil: '00:05',
    jamSelesai: '00:20',
  });
  assert.equal(midnight.menujuResto, 8);
  assert.equal(midnight.tunggu, 7);
  assert.equal(midnight.antar, 15);
  assert.equal(midnight.total, 30);
});

test('rpPerJam excludes tagihTunai, counts poin only when incentivePerPoint > 0, and sets label correctly', () => {
  const durasi = computeTripDurationBreakdown({
    jamDiterima: '12:00',
    jamSelesai: '12:30', // 30 mins
  });

  // With incentivePerPoint = 0: poin is ignored, total = 22000 + 2000 = 24000 -> 48000/hr -> CUAN (>= 47211)
  const calcZeroPoin = calculateTripIncomeAndRate({
    sumber: 'rincian',
    biayaPengantaran: 22000,
    tip: 2000,
    poin: 5,
    durasi,
    settings: { ...DEFAULT_APP_SETTINGS, incentivePerPoint: 0 },
  });
  assert.equal(calcZeroPoin.total, 24000);
  assert.equal(calcZeroPoin.rpPerJam, 48000);
  assert.equal(calcZeroPoin.label, 'CUAN');
  assert.equal(calcZeroPoin.lengkap, true);

  // With incentivePerPoint = 1000: 22000 + 0 + (2*1000) = 24000 over 30 min -> 48000/hr -> CUAN
  const calcWithPoin = calculateTripIncomeAndRate({
    sumber: 'rincian',
    biayaPengantaran: 22000,
    tip: 0,
    poin: 2,
    durasi,
    settings: { ...DEFAULT_APP_SETTINGS, incentivePerPoint: 1000 },
  });
  assert.equal(calcWithPoin.total, 22000); // total stays biaya + tip
  assert.equal(calcWithPoin.rpPerJam, 48000);
  assert.equal(calcWithPoin.label, 'CUAN');

  // COD tagihTunai negative does NOT inflate income
  const codTrip = buildTripFromCandidate(
    makeBaseCandidate({
      biayaPengantaran: 9000,
      tip: 0,
      total: 9000,
      tagihTunai: -55000,
      cod: false, // should become true automatically from negative tagihTunai
      jamDiterima: '12:00',
      jamSelesai: '12:30', // 9000 / 30 * 60 = 18000 -> SAMPAH (< 37769)
    }),
    DEFAULT_APP_SETTINGS
  );
  assert.equal(codTrip.cod, true);
  assert.equal(codTrip.total, 9000);
  assert.equal(codTrip.rpPerJam, 18000);
  assert.equal(codTrip.label, 'SAMPAH');

  // STANDAR threshold check (37769..47210)
  assert.equal(classifyTripLabel(40000, 30, 'rincian', DEFAULT_APP_SETTINGS), 'STANDAR');

  // Riwayat without duration must have null label & lengkap=false
  const riwayatTrip = buildTripFromCandidate(
    makeBaseCandidate({
      sumber: 'riwayat',
      jamDiterima: '',
      jamTiba: '',
      jamDiambil: '',
      jamSelesai: '14:15',
      biayaPengantaran: 15000,
      tip: 0,
      total: 15000,
    }),
    DEFAULT_APP_SETTINGS
  );
  assert.equal(riwayatTrip.label, null);
  assert.equal(riwayatTrip.lengkap, false);
  assert.equal(riwayatTrip.rpPerJam, 0);
});

test('anti-duplicate detects duplicate Rincian (noPesanan) and duplicate Riwayat (tanggal+jamSelesai+total)', () => {
  const existingRincian = buildTripFromCandidate(
    makeBaseCandidate({
      draftId: 'saved-rincian-1',
      orders: [
        { noPesanan: '#194', resto: 'Bakso' },
        { noPesanan: '#195', resto: 'Mie Ayam' },
      ],
      gabungan: true,
      jamSelesai: '13:10',
      total: 24000,
    }),
    DEFAULT_APP_SETTINGS
  );

  const existingRiwayat = buildTripFromCandidate(
    makeBaseCandidate({
      draftId: 'saved-riwayat-1',
      sumber: 'riwayat',
      tanggal: '2026-12-13',
      jamDiterima: '',
      jamTiba: '',
      jamDiambil: '',
      jamSelesai: '15:20',
      biayaPengantaran: 12000,
      tip: 0,
      total: 12000,
      orders: [{ noPesanan: '', resto: 'Sate Taichan' }],
    }),
    DEFAULT_APP_SETTINGS
  );

  const dupRincianCand = makeBaseCandidate({
    draftId: 'cand-dup-rincian',
    orders: [{ noPesanan: '195', resto: 'Mie Ayam' }], // matches #195 without '#'
  });

  const dupRiwayatCand = makeBaseCandidate({
    draftId: 'cand-dup-riwayat',
    sumber: 'riwayat',
    tanggal: '2026-12-13',
    jamDiterima: '',
    jamSelesai: '15:20',
    total: 12000,
    biayaPengantaran: 12000,
    tip: 0,
  });

  const newCand = makeBaseCandidate({
    draftId: 'cand-new',
    orders: [{ noPesanan: '#200', resto: 'Kopi Kenangan' }],
    jamSelesai: '16:45',
    biayaPengantaran: 16000,
    tip: 0,
    total: 16000,
  });

  const evaluated = evaluateCandidatesAgainstExisting(
    [dupRincianCand, dupRiwayatCand, newCand],
    [existingRincian, existingRiwayat]
  );

  assert.equal(evaluated[0].duplicateReason, 'noPesanan');
  assert.equal(evaluated[0].included, false);

  assert.equal(evaluated[1].duplicateReason, 'riwayatKey');
  assert.equal(evaluated[1].included, false);

  assert.equal(evaluated[2].duplicateReason, null);
  assert.equal(evaluated[2].included, true);
});

test('Rincian upload merges into matching Riwayat trip (same tanggal, total, finish <= 2 min) without creating duplicate', () => {
  const existingRiwayat = buildTripFromCandidate(
    makeBaseCandidate({
      draftId: 'riwayat-trip-id',
      sumber: 'riwayat',
      tanggal: '2026-12-13',
      jamDiterima: '',
      jamTiba: '',
      jamDiambil: '',
      jamSelesai: '18:45',
      orders: [{ noPesanan: '', resto: 'Martabak Air Mancur' }],
      biayaPengantaran: 15000,
      tip: 0,
      total: 15000,
    }),
    DEFAULT_APP_SETTINGS
  );

  // Scrolled Rincian screenshot: resto blank, jamSelesai differs by 2 minutes (18:47 vs 18:45), same total 15000
  const incomingRincian = makeBaseCandidate({
    draftId: 'rincian-upload-1',
    sumber: 'rincian',
    tanggal: '2026-12-13',
    jamDiterima: '18:17',
    jamTiba: '18:22',
    jamDiambil: '18:30',
    jamSelesai: '18:47',
    orders: [{ noPesanan: '#301', resto: '' }], // scrolled off screen
    biayaPengantaran: 13000,
    tip: 2000,
    total: 15000,
    poin: 1,
  });

  const evaluated = evaluateCandidatesAgainstExisting([incomingRincian], [existingRiwayat]);
  assert.equal(evaluated[0].duplicateReason, null);
  assert.equal(evaluated[0].mergeTargetId, 'riwayat-trip-id');
  assert.equal(evaluated[0].included, true);

  const saved = applyConfirmedCandidatesToTrips(
    evaluated,
    [existingRiwayat],
    DEFAULT_APP_SETTINGS
  );

  assert.equal(saved.addedCount, 0);
  assert.equal(saved.updatedCount, 1);
  assert.equal(saved.nextTrips.length, 1);

  const upgraded = saved.nextTrips[0];
  assert.equal(upgraded.id, 'riwayat-trip-id');
  assert.equal(upgraded.sumber, 'rincian');
  assert.equal(upgraded.lengkap, true);
  assert.equal(upgraded.orders[0].noPesanan, '#301');
  assert.equal(upgraded.orders[0].resto, 'Martabak Air Mancur'); // Preserved from Riwayat!
  assert.equal(upgraded.durasi.total, 30);
  assert.equal(upgraded.rpPerJam, 30000);
  assert.equal(upgraded.label, 'SAMPAH'); // 30000 < T (37769)
});

test('Indonesian date header parsing and Histori date grouping work as expected', () => {
  assert.equal(parseIndonesianDateToIso('13 Des 2026', '2026-12-14'), '2026-12-13');
  assert.equal(parseIndonesianDateToIso('2 Agu 2026', '2026-12-14'), '2026-12-14'.replace('12-14', '08-02'));

  const tToday = buildTripFromCandidate(
    makeBaseCandidate({ draftId: 't1', tanggal: '2026-12-13', total: 14000 }),
    DEFAULT_APP_SETTINGS
  );
  const tYesterday = buildTripFromCandidate(
    makeBaseCandidate({ draftId: 't2', tanggal: '2026-12-12', total: 18000, biayaPengantaran: 18000, tip: 0 }),
    DEFAULT_APP_SETTINGS
  );

  const groups = groupTripsByDate([tYesterday, tToday], '2026-12-13');
  assert.equal(groups.length, 2);
  assert.equal(groups[0].tanggal, '2026-12-13');
  assert.equal(groups[0].dateLabel, 'Hari Ini');
  assert.equal(groups[1].tanggal, '2026-12-12');
  assert.equal(groups[1].dateLabel, 'Kemarin');
});
