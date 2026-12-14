import { GoogleGenAI, Type } from '@google/genai';
import type { AppSettings, TripOrderItem } from '../types/field';
import type { ResizedScreenshotPayload } from './imageResize';
import {
  normalizeClockTime,
  parseIndonesianDateToIso,
  type ScreenshotDraftCandidate,
} from './tripLogic';

export const GEMINI_VISION_MODEL = 'gemini-4-hydrogen';

export function resolveGeminiApiKey(settings: Pick<AppSettings, 'geminiApiKey'>): string {
  const envKey = (import.meta.env.VITE_GEMINI_API_KEY ?? '').trim();
  if (envKey) return envKey;
  return (settings.geminiApiKey ?? '').trim();
}

export function hasEnvGeminiApiKey(): boolean {
  return Boolean((import.meta.env.VITE_GEMINI_API_KEY ?? '').trim());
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
  todayDateKey: string;
}): Promise<ScreenshotDraftCandidate[]> {
  const { payload, apiKey, todayDateKey } = params;
  const ai = new GoogleGenAI({ apiKey });

  const response = await ai.models.generateContent({
    model: GEMINI_VISION_MODEL,
    contents: {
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
    config: {
      systemInstruction: SYSTEM_PROMPT,
      responseMimeType: 'application/json',
      responseSchema: SCREENSHOT_RESPONSE_SCHEMA,
    },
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
