import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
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

export function resolveGeminiApiKey(settings: Pick<AppSettings, 'geminiApiKey'>): string {
  const envKey = (import.meta.env?.VITE_GEMINI_API_KEY ?? '').trim();
  if (envKey) return envKey;
  return (settings.geminiApiKey ?? '').trim();
}

export function resolveGeminiModel(
  settings?: Pick<AppSettings, 'geminiModel'> | null
): string {
  const configured = (settings?.geminiModel ?? '').trim();
  return configured || DEFAULT_GEMINI_MODEL;
}

export function hasEnvGeminiApiKey(): boolean {
  return Boolean((import.meta.env?.VITE_GEMINI_API_KEY ?? '').trim());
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

  if (combinedText.includes('MISSING_API_KEY') || lower.includes('api key belum')) {
    return {
      message: 'Gemini API Key belum diatur. Buka menu Pengaturan untuk mengisi API Key terlebih dahulu.',
      suggestSettings: true,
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
      message: 'Gemini API Key tidak valid atau ditolak. Periksa kembali key di menu Pengaturan.',
      suggestSettings: true,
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
    message: 'Permintaan ke Gemini gagal diproses. Coba lagi atau periksa model & API key di Pengaturan.',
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
      thinkingLevel: ThinkingLevel.MINIMAL,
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

const SCREENSHOT_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    jenisLayar: {
      type: Type.STRING,
      enum: ['rincian', 'riwayat', 'lainnya'],
      description:
        'Jenis layar ShopeeFood Driver: "rincian" untuk layar Rincian Pesanan, "riwayat" untuk layar daftar Riwayat Pesanan, atau "lainnya" jika bukan screenshot ShopeeFood.',
    },
    rincian: {
      type: Type.OBJECT,
      description: 'Isi hanya jika jenisLayar adalah "rincian".',
      properties: {
        orders: {
          type: Type.ARRAY,
          description:
            'Daftar 1 atau 2 pesanan (pesanan gabungan seperti #194 dan #195). Jika nama resto tidak terlihat karena layar di-scroll, isi resto dengan string kosong "".',
          items: {
            type: Type.OBJECT,
            properties: {
              noPesanan: {
                type: Type.STRING,
                description: 'Nomor pesanan, misalnya "#194" atau "194".',
              },
              resto: {
                type: Type.STRING,
                description: 'Nama restoran/merchant, atau "" jika tidak terlihat.',
              },
              jamSelesai: {
                type: Type.STRING,
                description: 'Jam selesai khusus order ini dalam format HH:MM jika ada, atau "".',
              },
            },
            required: ['noPesanan', 'resto'],
          },
        },
        gabungan: {
          type: Type.BOOLEAN,
          description: 'True jika pesanan gabungan (>= 2 order dalam satu trip).',
        },
        biayaPengantaran: {
          type: Type.INTEGER,
          description: 'Nominal biaya pengantaran dalam Rupiah (bilangan bulat positif).',
        },
        tip: {
          type: Type.INTEGER,
          description: 'Nominal tip pelanggan dalam Rupiah (0 jika tidak ada).',
        },
        totalPendapatan: {
          type: Type.INTEGER,
          description: 'Total pendapatan trip dalam Rupiah (tidak termasuk tagih tunai).',
        },
        poin: {
          type: Type.NUMBER,
          description: 'Jumlah seluruh poin insentif yang tampil di layar (dijumlahkan semua).',
        },
        tagihTunai: {
          type: Type.INTEGER,
          description:
            'Nominal tagih tunai dalam Rupiah. Angka negatif (misal -45000) berarti order COD. 0 jika bukan COD / tidak ada tagih tunai.',
        },
        jamDiterima: {
          type: Type.STRING,
          description: 'Jam Diterima dalam format HH:MM, atau "" jika tidak ada.',
        },
        jamTiba: {
          type: Type.STRING,
          description: 'Jam Tiba di resto dalam format HH:MM, atau "" jika tidak ada.',
        },
        jamDiambil: {
          type: Type.STRING,
          description: 'Jam Diambil dalam format HH:MM, atau "" jika tidak ada.',
        },
        jamSelesai: {
          type: Type.STRING,
          description:
            'Jam Selesai terakhir dari trip dalam format HH:MM (jika gabungan beda jam selesai, pilih jam selesai paling akhir).',
        },
      },
    },
    riwayat: {
      type: Type.OBJECT,
      description: 'Isi hanya jika jenisLayar adalah "riwayat".',
      properties: {
        tanggalTeks: {
          type: Type.STRING,
          description: 'Teks tanggal dari filter tanggal di bagian atas layar, misalnya "13 Des 2026".',
        },
        items: {
          type: Type.ARRAY,
          description:
            'Daftar kartu riwayat pesanan yang lengkap (abaikan kartu yang terpotong dan tidak punya jam atau total).',
          items: {
            type: Type.OBJECT,
            properties: {
              jamSelesai: {
                type: Type.STRING,
                description: 'Jam selesai kartu dalam format HH:MM.',
              },
              totalPendapatan: {
                type: Type.INTEGER,
                description: 'Total pendapatan kartu dalam Rupiah (bilangan bulat).',
              },
              restos: {
                type: Type.ARRAY,
                description: 'Daftar nama restoran pada kartu.',
                items: { type: Type.STRING },
              },
              gabungan: {
                type: Type.BOOLEAN,
                description: 'True jika ada penanda "Pesanan Gabungan" atau lebih dari 1 resto/order.',
              },
              cod: {
                type: Type.BOOLEAN,
                description: 'True jika tertera penanda COD/tunai pada kartu.',
              },
            },
            required: ['jamSelesai', 'totalPendapatan', 'restos', 'gabungan'],
          },
        },
      },
    },
  },
  required: ['jenisLayar'],
};

const SYSTEM_PROMPT = `Kamu adalah pembaca OCR terstruktur untuk screenshot aplikasi ShopeeFood Driver Indonesia.
Abaikan semua elemen overlay sistem seperti teks "Driver has detected this screenshot", tombol "Saran & Masukan", status bar baterai/jam HP, dan navigasi bawah HP.

Tentukan jenisLayar:
1. "rincian": Layar Rincian Pesanan (memiliki rincian pendapatan seperti Biaya Pengantaran, Tip, Poin, Tagih Tunai, dan log waktu Diterima / Tiba / Diambil / Selesai).
   - Satu layar bisa berisi 1 order atau 2 order gabungan (misal #194 dan #195, resto bisa sama atau berbeda).
   - Pendapatan dan jam Diterima/Tiba/Diambil dipakai bersama; bila tiap order punya jam Selesai berbeda, gunakan jam Selesai paling akhir sebagai jamSelesai trip.
   - Jika layar sudah di-scroll sehingga nama resto tidak terlihat, biarkan resto = "" namun tetap ekstrak semua angka dan jam yang terlihat.
   - Jumlahkan semua poin insentif yang tertera menjadi satu angka poin.
   - Jika ada Tagih Tunai bernilai minus (contoh -Rp45.000), isi tagihTunai sebagai angka negatif (-45000). Tagih tunai bukan pendapatan.
2. "riwayat": Layar Riwayat Pesanan (daftar kartu pesanan harian beserta filter tanggal di atas, misalnya "13 Des 2026").
   - Ambil per kartu: jam selesai (HH:MM), total pendapatan (Rupiah integer), daftar nama resto, dan penanda "Pesanan Gabungan".
   - Abaikan kartu yang terpotong di atas/bawah layar yang tidak menampilkan jam selesai ATAU tidak menampilkan total pendapatan.
3. "lainnya": Jika gambar bukan screenshot ShopeeFood Driver.

Selalu kembalikan JSON murni sesuai skema.`;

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

export async function parseScreenshotWithGemini(params: {
  payload: ResizedScreenshotPayload;
  apiKey: string;
  model?: string;
  todayDateKey: string;
}): Promise<ScreenshotDraftCandidate[]> {
  const { payload, apiKey, model, todayDateKey } = params;
  const activeModel = (model ?? '').trim() || DEFAULT_GEMINI_MODEL;
  const ai = new GoogleGenAI({ apiKey });

  const response = await ai.models.generateContent({
    model: activeModel,
    contents: [
      {
        role: 'user',
        parts: [
          {
            inlineData: {
              mimeType: payload.mimeType,
              data: payload.base64,
            },
          },
          {
            text: 'Baca screenshot ShopeeFood Driver ini dan keluarkan JSON sesuai skema.',
          },
        ],
      },
    ],
    config: buildScreenshotGenerateConfig(SYSTEM_PROMPT, SCREENSHOT_RESPONSE_SCHEMA),
  });

  const text = (response.text ?? '').trim();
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

const POPUP_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    jenisLayar: {
      type: Type.STRING,
      enum: ['popup', 'lainnya'],
      description:
        'Isi "popup" jika gambar adalah layar penawaran / popup order baru ShopeeFood Driver, atau "lainnya" jika bukan.',
    },
    tarif: {
      type: Type.NUMBER,
      nullable: true,
      description:
        'Total pendapatan/ongkos yang ditawarkan pada popup (angka Rupiah, misal 12800). Isi null jika tidak terlihat.',
    },
    tip: {
      type: Type.NUMBER,
      nullable: true,
      description: 'Nominal tip tambahan jika tertera terpisah. Isi null jika tidak terlihat.',
    },
    cod: {
      type: Type.BOOLEAN,
      nullable: true,
      description: 'True jika ada penanda COD / bayar tunai / tagih tunai, false jika terlihat non-tunai/ShopeePay, atau null jika tidak jelas.',
    },
    gabungan: {
      type: Type.BOOLEAN,
      nullable: true,
      description: 'True jika popup menunjukkan pesanan gabungan / >1 order. Null jika tidak terlihat.',
    },
    jumlahOrder: {
      type: Type.INTEGER,
      nullable: true,
      description: 'Jumlah order pada popup (misal 1 atau 2). Isi null jika tidak terlihat.',
    },
    resto: {
      type: Type.ARRAY,
      nullable: true,
      description: 'Daftar nama restoran/merchant yang terlihat pada popup. Null jika tidak terlihat.',
      items: { type: Type.STRING },
    },
    jarakJemputKm: {
      type: Type.NUMBER,
      nullable: true,
      description: 'Jarak menuju resto / jemput dalam km (misal 0.8). Isi null jika tidak terlihat.',
    },
    jarakAntarKm: {
      type: Type.NUMBER,
      nullable: true,
      description: 'Jarak antar dari resto ke pelanggan dalam km (misal 2.4). Isi null jika tidak terlihat.',
    },
    estimasiMenit: {
      type: Type.NUMBER,
      nullable: true,
      description: 'Estimasi waktu / durasi total dalam menit jika tertera di popup. Isi null jika tidak terlihat.',
    },
  },
  required: ['jenisLayar'],
};

const POPUP_SYSTEM_PROMPT = `Kamu adalah pembaca OCR terstruktur untuk screenshot popup order masuk (tawaran pesanan baru) di aplikasi ShopeeFood Driver Indonesia.
Abaikan semua overlay sistem seperti "Driver has detected this screenshot", jam HP, baterai, tombol mengambang, atau navigasi.

ATURAN KRITIS:
- Jangan PERNAH menebak angka atau teks yang tidak terlihat di layar. Jika suatu informasi tidak tertera atau terpotong, WAJIB isi null.
- tarif adalah total pendapatan/ongkos yang tertera untuk driver (dalam Rupiah, tanpa titik/Rp).
- jarakJemputKm dan jarakAntarKm dalam satuan kilometer (jika tertulis meter misalnya 400 m, konversi ke km: 0.4). Jika hanya ada satu jarak tanpa rincian jemput/antar yang jelas, jangan mengarang keduanya—isi null pada yang tidak jelas.
- estimasiMenit hanya diisi jika ada teks estimasi waktu menit yang nyata di layar.
- Kembalikan JSON murni sesuai skema.`;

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
  apiKey: string;
  model?: string;
}): Promise<{ popup: PopupExtractionData; durationMs: number }> {
  const { payload, apiKey, model } = params;
  const activeModel = (model ?? '').trim() || DEFAULT_GEMINI_MODEL;
  const ai = new GoogleGenAI({ apiKey });
  const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();

  const response = await ai.models.generateContent({
    model: activeModel,
    contents: [
      {
        role: 'user',
        parts: [
          {
            inlineData: {
              mimeType: payload.mimeType,
              data: payload.base64,
            },
          },
          {
            text: 'Baca screenshot popup order masuk ShopeeFood Driver ini. Isi null jika tidak terlihat.',
          },
        ],
      },
    ],
    config: buildScreenshotGenerateConfig(POPUP_SYSTEM_PROMPT, POPUP_RESPONSE_SCHEMA),
  });

  const endedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const durationMs = Math.max(100, Math.round(endedAt - startedAt));

  const text = (response.text ?? '').trim();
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

