import type {
  AppSettings,
  EvalConfidence,
  OrderEvalMode,
  OrderQualityLabel,
  PopupEvaluationDecision,
  PopupEvaluationRecord,
  PopupExtractionData,
  Trip,
} from '../types/field';
import { formatRupiah } from './fieldLogic';
import { classifyOrderLabel } from './homeDashboardLogic';
import { getLabelDisplayName } from './labelConfig';
import { computeTargetMetrics } from './targetAndOnBidLogic';
import { getCircularClockDiffMinutes, summarizeTripRestos } from './tripLogic';

export type DurationSourceKind =
  | 'popup'
  | 'resto_history'
  | 'type_history'
  | 'default'
  | 'addon_history'
  | 'addon_default';

export interface PopupEvaluationComputed {
  mode: OrderEvalMode;
  restos: string[];
  restoDisplay: string;
  tarif: number | null;
  tip: number;
  grossTarif: number;
  cod: boolean;
  gabungan: boolean;
  jumlahOrder: number;
  jarakJemputKm: number | null;
  jarakAntarKm: number | null;
  totalJarakKm: number | null;
  estimasiMenit: number;
  durationSource: DurationSourceKind;
  durationSourceCount: number;
  confidence: EvalConfidence;
  confidenceDetail: string;
  rpPerJam: number;
  bbmRp: number | null;
  tarifBersihRp: number | null;
  label: OrderQualityLabel;
  skor: number;
  rekomendasi: PopupEvaluationDecision;
  alasan: string[];
}

export function normalizeRestoName(name: string | null | undefined): string {
  if (!name || typeof name !== 'string') return '';
  return name
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function getTripRestoNames(trip: Pick<Trip, 'resto' | 'orders'>): string[] {
  const names: string[] = [];
  if (Array.isArray(trip.orders)) {
    for (const o of trip.orders) {
      const r = o?.resto?.trim();
      if (r) names.push(r);
    }
  }
  if (names.length === 0 && trip.resto?.trim()) {
    for (const part of trip.resto.split('+')) {
      const p = part.trim();
      if (p) names.push(p);
    }
  }
  return names;
}

const GENERIC_RESTO_TOKENS = new Set([
  'warung',
  'kedai',
  'depot',
  'rumah',
  'makan',
  'rm',
  'restoran',
  'resto',
  'cafe',
  'kafe',
  'coffee',
  'kopi',
  'nasi',
  'ayam',
  'bakso',
  'mie',
  'soto',
  'sate',
  'martabak',
  'geprek',
  'goreng',
  'bakar',
  'bogor',
  'ciomas',
  'pajajaran',
  'dramaga',
  'sukasari',
  'tajur',
  'cibinong',
  'sentul',
  'raya',
  'jalan',
  'jl',
  'cabang',
  'kota',
  'barat',
  'timur',
  'selatan',
  'utara',
]);

function areNormalizedRestosSimilar(aNorm: string, bNorm: string): boolean {
  if (!aNorm || !bNorm) return false;
  if (aNorm === bNorm) return true;
  if (aNorm.length >= 4 && bNorm.includes(aNorm)) return true;
  if (bNorm.length >= 4 && aNorm.includes(bNorm)) return true;

  const tokensA = aNorm.split(' ').filter((t) => t.length >= 3);
  const tokensB = bNorm.split(' ').filter((t) => t.length >= 3);
  if (tokensA.length === 0 || tokensB.length === 0) return false;

  const overlap = tokensA.filter((t) => tokensB.includes(t));
  const minTokens = Math.min(tokensA.length, tokensB.length);
  if (overlap.length > 0 && overlap.length >= Math.min(2, minTokens)) {
    return true;
  }

  // Distinct non-generic brand token match (e.g. "HokBen Pajajaran" vs "HokBen Bogor")
  const brandOverlap = overlap.filter((t) => t.length >= 4 && !GENERIC_RESTO_TOKENS.has(t));
  return brandOverlap.length >= 1;
}

export function doesRestoMatch(
  popupRestos: string[] | null | undefined,
  trip: Pick<Trip, 'resto' | 'orders'>
): boolean {
  const popupNorms = (popupRestos ?? [])
    .map((r) => normalizeRestoName(r))
    .filter(Boolean);
  if (popupNorms.length === 0) return false;

  const tripNorms = getTripRestoNames(trip)
    .map((r) => normalizeRestoName(r))
    .filter(Boolean);
  if (tripNorms.length === 0) return false;

  return popupNorms.some((p) =>
    tripNorms.some((t) => areNormalizedRestosSimilar(p, t))
  );
}

function getCompletedTripDuration(trip: Trip): number {
  const total = trip.durasi?.total ?? trip.durasiMenit ?? 0;
  const isComplete = trip.lengkap === true || trip.sumber === 'rincian';
  return isComplete && total > 0 ? Math.round(total) : 0;
}

export function estimatePopupEvaluation(params: {
  popup: PopupExtractionData;
  mode: OrderEvalMode;
  trips: Trip[];
  settings: AppSettings;
}): PopupEvaluationComputed {
  const { popup, mode, trips, settings } = params;

  const cleanRestos = (popup.resto ?? [])
    .map((r) => r.trim())
    .filter(Boolean);
  const restoDisplay =
    cleanRestos.length > 0 ? cleanRestos.join(' + ') : 'Resto tidak terbaca';

  const isGabungan = Boolean(
    popup.gabungan ||
      (typeof popup.jumlahOrder === 'number' && popup.jumlahOrder > 1) ||
      cleanRestos.length > 1
  );
  const jumlahOrder =
    typeof popup.jumlahOrder === 'number' && popup.jumlahOrder >= 1
      ? Math.round(popup.jumlahOrder)
      : Math.max(isGabungan ? 2 : 1, cleanRestos.length || 1);

  const tarif =
    typeof popup.tarif === 'number' && Number.isFinite(popup.tarif) && popup.tarif >= 0
      ? Math.round(popup.tarif)
      : null;
  const tip =
    typeof popup.tip === 'number' && Number.isFinite(popup.tip) && popup.tip > 0
      ? Math.round(popup.tip)
      : 0;
  const grossTarif = (tarif ?? 0) + tip;
  const cod = Boolean(popup.cod);

  const jarakJemputKm =
    typeof popup.jarakJemputKm === 'number' &&
    Number.isFinite(popup.jarakJemputKm) &&
    popup.jarakJemputKm >= 0
      ? Number(popup.jarakJemputKm.toFixed(2))
      : null;
  const jarakAntarKm =
    typeof popup.jarakAntarKm === 'number' &&
    Number.isFinite(popup.jarakAntarKm) &&
    popup.jarakAntarKm >= 0
      ? Number(popup.jarakAntarKm.toFixed(2))
      : null;

  const completedTrips = trips.filter((t) => getCompletedTripDuration(t) > 0);
  const singleCompleted = completedTrips.filter((t) => !t.gabungan);
  const gabunganCompleted = completedTrips.filter((t) => t.gabungan);

  let estimasiMenit = settings.defaultSingleDurationMin || 25;
  let durationSource: DurationSourceKind = 'default';
  let durationSourceCount = 0;
  let confidence: EvalConfidence = 'Rendah';
  let confidenceDetail = 'Belum ada data pembanding, memakai default Pengaturan';

  if (mode === 'tambahan') {
    const avgSingle =
      singleCompleted.length > 0
        ? singleCompleted.reduce((sum, t) => sum + getCompletedTripDuration(t), 0) /
          singleCompleted.length
        : null;
    const avgGabungan =
      gabunganCompleted.length > 0
        ? gabunganCompleted.reduce((sum, t) => sum + getCompletedTripDuration(t), 0) /
          gabunganCompleted.length
        : null;

    const deltaHist =
      avgSingle !== null && avgGabungan !== null
        ? Math.round(avgGabungan - avgSingle)
        : null;

    if (deltaHist !== null && deltaHist > 0) {
      estimasiMenit = deltaHist;
      durationSource = 'addon_history';
      durationSourceCount = gabunganCompleted.length;
      confidence = 'Sedang';
      confidenceDetail = `Dari selisih rata-rata ${gabunganCompleted.length} trip gabungan & ${singleCompleted.length} trip tunggal`;
    } else {
      estimasiMenit = Math.max(1, settings.defaultAddonDurationMin || 12);
      durationSource = 'addon_default';
      durationSourceCount = 0;
      confidence = 'Rendah';
      confidenceDetail = 'Belum cukup histori gabungan, memakai default tambahan Pengaturan';
    }
  } else {
    // Mode "Order baru" priority:
    // (a) estimasiMenit from popup
    // (b) mean durasi.total of same resto in Histori (min 2 trips)
    // (c) mean durasi.total of single (or gabungan) trips across Histori
    // (d) Pengaturan default
    const popupEst =
      typeof popup.estimasiMenit === 'number' &&
      Number.isFinite(popup.estimasiMenit) &&
      popup.estimasiMenit > 0
        ? Math.round(popup.estimasiMenit)
        : null;

    if (popupEst !== null) {
      estimasiMenit = popupEst;
      durationSource = 'popup';
      durationSourceCount = 1;
      confidence = 'Sedang';
      confidenceDetail = 'Estimasi durasi terbaca langsung dari popup order';
    } else {
      const sameRestoTrips = completedTrips.filter((t) =>
        doesRestoMatch(cleanRestos, t)
      );

      if (sameRestoTrips.length >= 2) {
        const avg =
          sameRestoTrips.reduce((sum, t) => sum + getCompletedTripDuration(t), 0) /
          sameRestoTrips.length;
        estimasiMenit = Math.max(1, Math.round(avg));
        durationSource = 'resto_history';
        durationSourceCount = sameRestoTrips.length;
        confidence = sameRestoTrips.length >= 3 ? 'Tinggi' : 'Sedang';
        confidenceDetail =
          sameRestoTrips.length >= 3
            ? `Didukung ${sameRestoTrips.length} order ${cleanRestos[0] ?? 'resto sama'} di histori`
            : `Didukung ${sameRestoTrips.length} order ${cleanRestos[0] ?? 'resto sama'} di histori`;
      } else {
        const typePool = isGabungan ? gabunganCompleted : singleCompleted;
        if (typePool.length > 0) {
          const avg =
            typePool.reduce((sum, t) => sum + getCompletedTripDuration(t), 0) /
            typePool.length;
          estimasiMenit = Math.max(1, Math.round(avg));
          durationSource = 'type_history';
          durationSourceCount = typePool.length;
          confidence = 'Sedang';
          confidenceDetail = `Rata-rata ${typePool.length} trip ${
            isGabungan ? 'gabungan' : 'tunggal'
          } di histori`;
        } else {
          estimasiMenit = Math.max(
            1,
            isGabungan
              ? settings.defaultGabunganDurationMin || 40
              : settings.defaultSingleDurationMin || 25
          );
          durationSource = 'default';
          durationSourceCount = 0;
          confidence = 'Rendah';
          confidenceDetail = `Memakai durasi default order ${
            isGabungan ? 'gabungan' : 'tunggal'
          } dari Pengaturan`;
        }
      }
    }
  }

  const rpPerJam =
    estimasiMenit > 0 && grossTarif > 0
      ? Math.round((grossTarif / estimasiMenit) * 60)
      : 0;

  let totalJarakKm: number | null = null;
  let bbmRp: number | null = null;
  let tarifBersihRp: number | null = null;

  if (jarakJemputKm !== null && jarakAntarKm !== null) {
    totalJarakKm = Number((jarakJemputKm + jarakAntarKm).toFixed(2));
    bbmRp = Math.round(
      (totalJarakKm / Math.max(1, settings.fuelKmPerLiter)) *
        settings.fuelPricePerLiter
    );
    tarifBersihRp = tarif !== null ? tarif - bbmRp : null;
  }

  const metrics = computeTargetMetrics(settings);
  const label = classifyOrderLabel(rpPerJam, settings);
  const skor = Math.max(
    0,
    Math.min(100, Math.round((rpPerJam / Math.max(1, metrics.cuanThreshold)) * 100))
  );
  const rekomendasi: PopupEvaluationDecision =
    label === 'CUAN' || label === 'STANDAR' ? 'AMBIL' : 'SKIP';

  const alasan: string[] = [];

  if (durationSource === 'popup') {
    alasan.push(`Estimasi ${estimasiMenit} mnt langsung dari layar popup`);
  } else if (durationSource === 'resto_history') {
    alasan.push(
      `Estimasi ${estimasiMenit} mnt dari ${durationSourceCount} order ${
        cleanRestos[0] || 'resto ini'
      }`
    );
  } else if (durationSource === 'type_history') {
    alasan.push(
      `Estimasi ${estimasiMenit} mnt dari ${durationSourceCount} trip ${
        isGabungan ? 'gabungan' : 'tunggal'
      } histori`
    );
  } else if (durationSource === 'addon_history') {
    alasan.push(
      `Tambahan sekitar ${estimasiMenit} menit (selisih histori gabungan vs tunggal)`
    );
  } else if (durationSource === 'addon_default') {
    alasan.push(`Tambahan sekitar ${estimasiMenit} menit (default Pengaturan)`);
  } else {
    alasan.push(
      `Estimasi ${estimasiMenit} mnt dari default ${
        isGabungan ? 'gabungan' : 'tunggal'
      } Pengaturan`
    );
  }

  const cuanName = getLabelDisplayName('CUAN');
  const standarName = getLabelDisplayName('STANDAR');

  if (tarif === null) {
    alasan.push('Tarif belum terbaca — ketuk Koreksi untuk mengisi nominal');
  } else if (label === 'CUAN') {
    alasan.push(
      `Rp/jam estimasi ${formatRupiah(rpPerJam)} vs T ${formatRupiah(
        metrics.targetRpPerHour
      )} (melampaui batas ${cuanName} ${formatRupiah(metrics.cuanThreshold)})`
    );
  } else if (label === 'STANDAR') {
    alasan.push(
      `Rp/jam estimasi ${formatRupiah(rpPerJam)} vs T ${formatRupiah(
        metrics.targetRpPerHour
      )} (masuk batas ${standarName} ${formatRupiah(metrics.standarThreshold)})`
    );
  } else {
    alasan.push(
      `Rp/jam estimasi ${formatRupiah(rpPerJam)} vs T ${formatRupiah(
        metrics.targetRpPerHour
      )} (di bawah batas ${standarName} ${formatRupiah(metrics.standarThreshold)})`
    );
  }

  if (cod) {
    alasan.push('Order COD: siapkan uang kembalian & cek tagih tunai');
  } else if (bbmRp !== null && tarifBersihRp !== null && totalJarakKm !== null) {
    alasan.push(
      `BBM sekitar ${formatRupiah(bbmRp)} (${totalJarakKm} km), bersih ${formatRupiah(
        tarifBersihRp
      )}`
    );
  } else if (mode === 'baru' && isGabungan) {
    alasan.push(`Order gabungan (${jumlahOrder} order): perhitungkan waktu tunggu`);
  }

  return {
    mode,
    restos: cleanRestos,
    restoDisplay,
    tarif,
    tip,
    grossTarif,
    cod,
    gabungan: isGabungan,
    jumlahOrder,
    jarakJemputKm,
    jarakAntarKm,
    totalJarakKm,
    estimasiMenit,
    durationSource,
    durationSourceCount,
    confidence,
    confidenceDetail,
    rpPerJam,
    bbmRp,
    tarifBersihRp,
    label,
    skor,
    rekomendasi,
    alasan,
  };
}

export function matchPopupEvaluationsWithImportedTrips(
  trips: Trip[],
  evaluations: PopupEvaluationRecord[]
): {
  evaluations: PopupEvaluationRecord[];
  matchedCount: number;
} {
  const completeRincianTrips = trips.filter((trip) => {
    const dur = trip.durasi?.total ?? trip.durasiMenit ?? 0;
    return trip.sumber === 'rincian' && trip.lengkap && dur > 0;
  });

  if (completeRincianTrips.length === 0 || evaluations.length === 0) {
    return { evaluations, matchedCount: 0 };
  }

  const usedTripIds = new Set<string>(
    evaluations.map((e) => e.matchedTripId).filter((id): id is string => Boolean(id))
  );

  let matchedCount = 0;

  const updated = evaluations.map((ev) => {
    if (ev.keputusan !== 'AMBIL' || typeof ev.actualDurasiMenit === 'number') {
      return ev;
    }

    const evalRestos =
      ev.restos && ev.restos.length > 0
        ? ev.restos
        : ev.resto && ev.resto !== 'Resto tidak terbaca'
        ? [ev.resto]
        : [];
    const evalExpectedTotal = Math.max(0, ev.tarif + (ev.tip || 0));

    let bestTrip: Trip | null = null;
    let bestScore = -1;

    for (const trip of completeRincianTrips) {
      if (usedTripIds.has(trip.id)) continue;
      if (trip.tanggal !== ev.tanggal) continue;

      const tripTotal = Math.max(0, trip.total ?? trip.tarif ?? 0);
      const tripDelivery = Math.max(0, trip.biayaPengantaran ?? tripTotal);
      const exactTotalMatch =
        tripTotal === evalExpectedTotal ||
        tripTotal === ev.tarif ||
        tripDelivery === ev.tarif;
      const closeTotalMatch =
        Math.abs(tripTotal - evalExpectedTotal) <= 500 ||
        Math.abs(tripTotal - ev.tarif) <= 500;

      if (!exactTotalMatch && !closeTotalMatch) continue;

      const tripHasResto = Boolean(summarizeTripRestos(trip.orders) || trip.resto?.trim());
      const restoMatched = doesRestoMatch(evalRestos, trip);

      // Require restaurant match whenever both sides have restaurant text
      if (evalRestos.length > 0 && tripHasResto && !restoMatched) {
        continue;
      }

      let score = 0;
      if (restoMatched) score += 10;
      if (exactTotalMatch) score += 5;
      if (Boolean(trip.gabungan) === Boolean(ev.gabungan)) score += 2;

      const timeDiff = getCircularClockDiffMinutes(
        ev.jam,
        trip.jamDiterima || trip.jamSelesai
      );
      if (timeDiff !== null && timeDiff <= 15) {
        score += 3;
      }

      if (score > bestScore) {
        bestScore = score;
        bestTrip = trip;
      }
    }

    if (!bestTrip) return ev;

    usedTripIds.add(bestTrip.id);
    matchedCount += 1;
    return {
      ...ev,
      actualDurasiMenit: bestTrip.durasi?.total ?? bestTrip.durasiMenit,
      matchedTripId: bestTrip.id,
    };
  });

  return {
    evaluations: updated,
    matchedCount,
  };
}

export function findMatchingEvaluationForTrip(
  trip: Trip,
  evaluations: PopupEvaluationRecord[]
): PopupEvaluationRecord | null {
  const byId = evaluations.find(
    (e) => e.matchedTripId === trip.id && typeof e.actualDurasiMenit === 'number'
  );
  if (byId) return byId;

  const tripTotal = Math.max(0, trip.total ?? trip.tarif ?? 0);
  const dur = trip.durasi?.total ?? trip.durasiMenit ?? 0;
  if (!trip.lengkap || dur <= 0) return null;

  return (
    evaluations.find((ev) => {
      if (ev.keputusan !== 'AMBIL' || typeof ev.actualDurasiMenit !== 'number') {
        return false;
      }
      if (ev.tanggal !== trip.tanggal) return false;
      const evalTotal = Math.max(0, ev.tarif + (ev.tip || 0));
      if (Math.abs(tripTotal - evalTotal) > 500 && Math.abs(tripTotal - ev.tarif) > 500) {
        return false;
      }
      const evalRestos = ev.restos?.length ? ev.restos : ev.resto ? [ev.resto] : [];
      const tripHasResto = Boolean(summarizeTripRestos(trip.orders) || trip.resto?.trim());
      if (evalRestos.length > 0 && tripHasResto) {
        return doesRestoMatch(evalRestos, trip);
      }
      return true;
    }) ?? null
  );
}
