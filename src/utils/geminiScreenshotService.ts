import type {
  AppSettings,
  PopupExtractionData,
  TripOrderItem,
} from '../types/field';
import type { ResizedScreenshotPayload } from './imageResize';
import {
  normalizeClockTime,
  parseIndonesianDateToIso,
  type ScreenshotDraftCandidate,
} from './tripLogic';

// Satu konstanta terpusat untuk model default Gemini di seluruh aplikasi
export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';
export const GEMINI_VISION_MODEL = DEFAULT_GEMINI_MODEL;

export function resolveGeminiModel(
  settings?: Pick<AppSettings, 'geminiModel'> | null
): string {
  const configured = (settings?.geminiModel ?? '').trim();
  return configured || DEFAULT_GEMINI_MODEL;
}

export interface GeminiErrorDetails {
  message: string;
  suggestSettings: boolean;
  isNotFound: boolean;
}

function collectErrorTextAndStatus(err: unknown): {
  statusCode: number | null;
  statusText: string;
  combinedText: string;
} {
  let statusCode: number | null = null;
  let statusText = '';
  const parts: string[] = [];

  if (err && typeof err === 'object') {
    const rec = err as Record<string, unknown>;
    if (typeof rec.status === 'number') statusCode = rec.status;
    if (typeof rec.code === 'number' && statusCode === null) statusCode = rec.code;
    if (typeof rec.status === 'string') statusText = rec.status;
    if (typeof rec.message === 'string') parts.push(rec.message);
    if (rec.error && typeof rec.error === 'object') {
      const inner = rec.error as Record<string, unknown>;
      if (typeof inner.code === 'number' && statusCode === null) statusCode = inner.code;
      if (typeof inner.status === 'string' && !statusText) statusText = inner.status;
      if (typeof inner.message === 'string') parts.push(inner.message);
    }
  } else if (typeof err === 'string') {
    parts.push(err);
  }

  // Try extracting embedded JSON error payload (e.g., '{"error":{"code":404,"status":"NOT_FOUND",...}}')
  for (const rawPart of [...parts]) {
    const trimmed = rawPart.trim();
    const jsonStart = trimmed.indexOf('{');
    if (jsonStart >= 0) {
      try {
        const parsed = JSON.parse(trimmed.slice(jsonStart)) as Record<string, unknown>;
        const errObj =
          parsed.error && typeof parsed.error === 'object'
            ? (parsed.error as Record<string, unknown>)
            : parsed;
        if (typeof errObj.code === 'number' && statusCode === null) {
          statusCode = errObj.code;
        }
        if (typeof errObj.status === 'string' && !statusText) {
          statusText = errObj.status;
        }
        if (typeof errObj.message === 'string') {
          parts.push(errObj.message);
        }
      } catch {
        // Ignore non-JSON braces
      }
    }
  }

  return {
    statusCode,
    statusText,
    combinedText: `${statusText} ${parts.join(' ')}`.trim(),
  };
}

export function formatGeminiErrorDetails(
  err: unknown,
  isOnline: boolean = typeof navigator !== 'undefined' ? navigator.onLine : true
): GeminiErrorDetails {
  if (!isOnline) {
    return {
      message: 'Tidak ada koneksi internet. Cek sinyal seluler atau Wi-Fi lalu coba lagi.',
      suggestSettings: false,
      isNotFound: false,
    };
  }

  const { statusCode, statusText, combinedText } = collectErrorTextAndStatus(err);
  const lower = combinedText.toLowerCase();

  if (
    statusCode === 404 ||
    statusText.toUpperCase() === 'NOT_FOUND' ||
    lower.includes('not_found') ||
    lower.includes('404') ||
    lower.includes('no longer available') ||
    (lower.includes('models/') && lower.includes('not found'))
  ) {
    return {
      message: 'Model Gemini tidak tersedia. Ganti nama model di Pengaturan.',
      suggestSettings: true,
      isNotFound: true,
    };
  }

  if (
    statusCode === 503 ||
    combinedText.includes('MISSING_SERVER_API_KEY') ||
    combinedText.includes('MISSING_API_KEY') ||
    lower.includes('settings > secrets')
  ) {
    return {
      message:
        'Layanan AI belum siap. Periksa kunci Gemini server di panel Settings > Secrets.',
      suggestSettings: false,
      isNotFound: false,
    };
  }

  if (
    statusCode === 401 ||
    statusCode === 403 ||
    lower.includes('401') ||
    lower.includes('403') ||
    lower.includes('api_key_invalid') ||
    lower.includes('api key not valid') ||
    lower.includes('permission_denied')
  ) {
    return {
      message:
        'Kunci Gemini server tidak valid atau ditolak. Periksa pengaturan di panel Settings > Secrets.',
      suggestSettings: false,
      isNotFound: false,
    };
  }

  if (
    statusCode === 429 ||
    lower.includes('429') ||
    lower.includes('resource_exhausted') ||
    lower.includes('quota') ||
    lower.includes('rate limit')
  ) {
    return {
      message: 'Batas kuota permintaan AI sedang penuh. Coba lagi sebentar lagi.',
      suggestSettings: false,
      isNotFound: false,
    };
  }

  if (
    combinedText.includes('TIMEOUT') ||
    lower.includes('timeout') ||
    lower.includes('aborted') ||
    lower.includes('30 detik')
  ) {
    return {
      message: 'Waktu tunggu respons AI habis (30 detik). Koneksi lambat — coba lagi sebentar lagi.',
      suggestSettings: false,
      isNotFound: false,
    };
  }

  if (
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('network request failed') ||
    lower.includes('offline')
  ) {
    return {
      message: 'Gagal terhubung ke layanan AI. Periksa koneksi internet Anda lalu coba lagi.',
      suggestSettings: false,
      isNotFound: false,
    };
  }

  // Keep clean user-facing validation/domain errors (never raw JSON)
  const rawMessage = err instanceof Error ? err.message.trim() : '';
  const looksLikeRawJson =
    rawMessage.startsWith('{') ||
    rawMessage.startsWith('[') ||
    rawMessage.includes('"error"') ||
    rawMessage.includes('"status"');

  if (
    rawMessage &&
    !looksLikeRawJson &&
    (rawMessage.includes('bukan screenshot') ||
      rawMessage.includes('Tidak ada data pesanan') ||
      rawMessage.includes('Format JSON') ||
      rawMessage.includes('tidak mengembalikan data') ||
      rawMessage.includes('Pertanyaan tidak boleh kosong'))
  ) {
    return {
      message: rawMessage,
      suggestSettings: false,
      isNotFound: false,
    };
  }

  return {
    message: 'Permintaan ke Gemini gagal diproses. Coba lagi atau periksa nama model di Pengaturan.',
    suggestSettings: false,
    isNotFound: false,
  };
}

export function buildScreenshotGenerateConfig(
  systemInstruction: string,
  responseSchema: Record<string, unknown>
) {
  return {
    systemInstruction,
    responseMimeType: 'application/json',
    responseSchema,
    thinkingConfig: {
      thinkingLevel: 'MINIMAL',
    },
  };
}

interface GeminiRincianOrderRaw {
  noPesanan?: string;
  resto?: string;
  jamSelesai?: string;
}

interface GeminiRiwayatCardRaw {
  jamSelesai?: string;
  totalPendapatan?: number;
  restos?: string[];
  gabungan?: boolean;
  cod?: boolean;
}

export interface GeminiScreenshotResponseRaw {
  jenisLayar: 'rincian' | 'riwayat' | 'lainnya';
  rincian?: {
    orders?: GeminiRincianOrderRaw[];
    gabungan?: boolean;
    biayaPengantaran?: number;
    tip?: number;
    totalPendapatan?: number;
    poin?: number;
    tagihTunai?: number;
    jamDiterima?: string;
    jamTiba?: string;
    jamDiambil?: string;
    jamSelesai?: string;
  };
  riwayat?: {
    tanggalTeks?: string;
    items?: GeminiRiwayatCardRaw[];
  };
}

function toIntRp(val: unknown): number {
  if (typeof val === 'number' && Number.isFinite(val)) return Math.round(val);
  if (typeof val === 'string') {
    const neg = val.includes('-');
    const digits = val.replace(/[^0-9]/g, '');
    if (!digits) return 0;
    const parsed = Number(digits);
    return neg ? -parsed : parsed;
  }
  return 0;
}

function makeDraftId(suffix: number): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${crypto.randomUUID()}-${suffix}`;
  }
  return `draft-${Date.now()}-${Math.random().toString(36).slice(2, 7)}-${suffix}`;
}

export function mapGeminiResultToCandidates(
  raw: GeminiScreenshotResponseRaw,
  options: {
    fileName: string;
    todayDateKey: string;
  }
): ScreenshotDraftCandidate[] {
  const { fileName, todayDateKey } = options;

  if (raw.jenisLayar === 'rincian' && raw.rincian) {
    const r = raw.rincian;
    const rawOrders = Array.isArray(r.orders) ? r.orders : [];
    const orders: TripOrderItem[] = rawOrders.map((o) => ({
      noPesanan: (o.noPesanan ?? '').trim(),
      resto: (o.resto ?? '').trim(),
    }));
    if (orders.length === 0) {
      orders.push({ noPesanan: '', resto: '' });
    }

    // Determine latest finish time if multiple order finish times exist
    let latestFinish = normalizeClockTime(r.jamSelesai);
    const allFinishCandidates = [
      latestFinish,
      ...rawOrders.map((o) => normalizeClockTime(o.jamSelesai)),
    ].filter(Boolean);
    if (allFinishCandidates.length > 0) {
      latestFinish = allFinishCandidates[allFinishCandidates.length - 1];
    }

    const tip = Math.max(0, toIntRp(r.tip));
    const totalRaw = Math.max(0, toIntRp(r.totalPendapatan));
    let biayaPengantaran = Math.max(0, toIntRp(r.biayaPengantaran));
    if (biayaPengantaran === 0 && totalRaw > 0) {
      biayaPengantaran = Math.max(0, totalRaw - tip);
    }
    const total = biayaPengantaran + tip;

    const tagihTunai = toIntRp(r.tagihTunai);
    const cod = tagihTunai < 0;
    const gabungan = Boolean(r.gabungan || orders.length > 1);
    const poin = typeof r.poin === 'number' && Number.isFinite(r.poin) ? Math.max(0, r.poin) : 0;

    return [
      {
        draftId: makeDraftId(0),
        sourceFileName: fileName,
        sumber: 'rincian',
        tanggal: todayDateKey, // User can adjust with date picker or "Kemarin" button on confirmation
        jamDiterima: normalizeClockTime(r.jamDiterima),
        jamTiba: normalizeClockTime(r.jamTiba),
        jamDiambil: normalizeClockTime(r.jamDiambil),
        jamSelesai: latestFinish,
        orders,
        gabungan,
        biayaPengantaran,
        tip,
        total,
        poin,
        cod,
        tagihTunai,
        included: true,
        duplicateReason: null,
        mergeTargetId: null,
        mergeTargetSummary: null,
      },
    ];
  }

  if (raw.jenisLayar === 'riwayat' && raw.riwayat) {
    const tanggal = parseIndonesianDateToIso(raw.riwayat.tanggalTeks, todayDateKey);
    const rawItems = Array.isArray(raw.riwayat.items) ? raw.riwayat.items : [];
    const results: ScreenshotDraftCandidate[] = [];

    rawItems.forEach((item, idx) => {
      const jamSelesai = normalizeClockTime(item.jamSelesai);
      const totalPendapatan = Math.max(0, toIntRp(item.totalPendapatan));

      // Ignore cut-off cards missing jamSelesai OR totalPendapatan
      if (!jamSelesai || totalPendapatan <= 0) {
        return;
      }

      const restos = Array.isArray(item.restos)
        ? item.restos.map((s) => (s ?? '').trim()).filter(Boolean)
        : [];
      const orders: TripOrderItem[] =
        restos.length > 0
          ? restos.map((resto) => ({ noPesanan: '', resto }))
          : [{ noPesanan: '', resto: '' }];

      results.push({
        draftId: makeDraftId(idx),
        sourceFileName: fileName,
        sumber: 'riwayat',
        tanggal,
        jamDiterima: '',
        jamTiba: '',
        jamDiambil: '',
        jamSelesai,
        orders,
        gabungan: Boolean(item.gabungan || orders.length > 1),
        biayaPengantaran: totalPendapatan,
        tip: 0,
        total: totalPendapatan,
        poin: 0,
        cod: Boolean(item.cod),
        tagihTunai: 0,
        included: true,
        duplicateReason: null,
        mergeTargetId: null,
        mergeTargetSummary: null,
      });
    });

    return results;
  }

  return [];
}

async function postGeminiApi<T>(
  endpoint: string,
  body: Record<string, unknown>,
  signal?: AbortSignal
): Promise<T> {
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  });

  let parsedBody: Record<string, unknown> | null = null;
  try {
    parsedBody = (await response.json()) as Record<string, unknown>;
  } catch {
    parsedBody = null;
  }

  if (!response.ok) {
    throw {
      status: response.status,
      ...(parsedBody ?? {}),
      message:
        parsedBody &&
        parsedBody.error &&
        typeof (parsedBody.error as Record<string, unknown>).message === 'string'
          ? String((parsedBody.error as Record<string, unknown>).message)
          : `HTTP ${response.status}`,
    };
  }

  return (parsedBody ?? {}) as T;
}

export async function parseScreenshotWithGemini(params: {
  payload: ResizedScreenshotPayload;
  model?: string;
  todayDateKey: string;
}): Promise<ScreenshotDraftCandidate[]> {
  const { payload, model, todayDateKey } = params;
  const activeModel = (model ?? '').trim() || DEFAULT_GEMINI_MODEL;

  const data = await postGeminiApi<{ text?: string }>('/api/gemini/screenshot', {
    mimeType: payload.mimeType,
    base64: payload.base64,
    model: activeModel,
  });

  const text = (data.text ?? '').trim();
  if (!text) {
    throw new Error(`Gemini tidak mengembalikan data dari "${payload.fileName}".`);
  }

  let parsed: GeminiScreenshotResponseRaw;
  try {
    parsed = JSON.parse(text) as GeminiScreenshotResponseRaw;
  } catch {
    throw new Error(`Format JSON dari Gemini tidak valid untuk "${payload.fileName}".`);
  }

  if (parsed.jenisLayar === 'lainnya') {
    throw new Error(`"${payload.fileName}" bukan screenshot Rincian atau Riwayat ShopeeFood.`);
  }

  const candidates = mapGeminiResultToCandidates(parsed, {
    fileName: payload.fileName,
    todayDateKey,
  });

  if (candidates.length === 0) {
    throw new Error(`Tidak ada data pesanan valid yang terbaca di "${payload.fileName}".`);
  }

  return candidates;
}

interface GeminiPopupResponseRaw {
  jenisLayar: 'popup' | 'lainnya';
  tarif?: number | null;
  tip?: number | null;
  cod?: boolean | null;
  gabungan?: boolean | null;
  jumlahOrder?: number | null;
  resto?: Array<string | null> | null;
  jarakJemputKm?: number | null;
  jarakAntarKm?: number | null;
  estimasiMenit?: number | null;
}

function toNullableNumber(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : null;
  }
  if (typeof val === 'string') {
    const cleaned = val.trim().replace(',', '.').replace(/[^0-9.-]/g, '');
    if (!cleaned) return null;
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function toNullableIntRp(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'number') {
    return Number.isFinite(val) ? Math.max(0, Math.round(val)) : null;
  }
  if (typeof val === 'string') {
    const digits = val.replace(/[^0-9]/g, '');
    if (!digits) return null;
    return Number(digits);
  }
  return null;
}

export function normalizePopupExtraction(raw: GeminiPopupResponseRaw): PopupExtractionData {
  const restos = Array.isArray(raw.resto)
    ? raw.resto
        .map((r) => (typeof r === 'string' ? r.trim() : ''))
        .filter((r) => r.length > 0)
    : [];

  const jumlahOrderNum = toNullableNumber(raw.jumlahOrder);
  const estimasiNum = toNullableNumber(raw.estimasiMenit);

  return {
    tarif: toNullableIntRp(raw.tarif),
    tip: toNullableIntRp(raw.tip),
    cod: typeof raw.cod === 'boolean' ? raw.cod : null,
    gabungan: typeof raw.gabungan === 'boolean' ? raw.gabungan : null,
    jumlahOrder:
      jumlahOrderNum !== null && jumlahOrderNum >= 1
        ? Math.round(jumlahOrderNum)
        : null,
    resto: restos.length > 0 ? restos : null,
    jarakJemputKm: toNullableNumber(raw.jarakJemputKm),
    jarakAntarKm: toNullableNumber(raw.jarakAntarKm),
    estimasiMenit:
      estimasiNum !== null && estimasiNum > 0 ? Math.round(estimasiNum) : null,
  };
}

export async function parsePopupScreenshotWithGemini(params: {
  payload: ResizedScreenshotPayload;
  model?: string;
}): Promise<{ popup: PopupExtractionData; durationMs: number }> {
  const { payload, model } = params;
  const activeModel = (model ?? '').trim() || DEFAULT_GEMINI_MODEL;
  const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();

  const data = await postGeminiApi<{ text?: string; durationMs?: number }>(
    '/api/gemini/popup',
    {
      mimeType: payload.mimeType,
      base64: payload.base64,
      model: activeModel,
    }
  );

  const endedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const durationMs = Math.max(100, Math.round(endedAt - startedAt));

  const text = (data.text ?? '').trim();
  if (!text) {
    throw new Error(`Gemini tidak mengembalikan data dari popup "${payload.fileName}".`);
  }

  let parsed: GeminiPopupResponseRaw;
  try {
    parsed = JSON.parse(text) as GeminiPopupResponseRaw;
  } catch {
    throw new Error(`Format JSON popup dari Gemini tidak valid untuk "${payload.fileName}".`);
  }

  if (parsed.jenisLayar === 'lainnya') {
    throw new Error(`"${payload.fileName}" bukan screenshot popup order ShopeeFood.`);
  }

  return {
    popup: normalizePopupExtraction(parsed),
    durationMs,
  };
}
