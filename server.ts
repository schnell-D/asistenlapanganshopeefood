import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';
const PORT = Number(process.env.PORT) || 3000;

interface ServerChatContent {
  role: 'user' | 'model';
  parts: Array<{ text: string }>;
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

const SCREENSHOT_SYSTEM_PROMPT = `Kamu adalah pembaca OCR terstruktur untuk screenshot aplikasi ShopeeFood Driver Indonesia.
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
      description:
        'True jika ada penanda COD / bayar tunai / tagih tunai, false jika terlihat non-tunai/ShopeePay, atau null jika tidak jelas.',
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

function getServerGeminiClient(): GoogleGenAI {
  const apiKey = (process.env.GEMINI_API_KEY ?? '').trim();
  if (!apiKey) {
    const err = new Error('MISSING_SERVER_API_KEY') as Error & { status?: number };
    err.status = 503;
    throw err;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function parseUpstreamError(err: unknown): {
  statusCode: number;
  statusText: string;
  message: string;
} {
  let statusCode = 500;
  let statusText = 'INTERNAL';
  let message = 'Permintaan ke layanan Gemini gagal diproses.';

  if (err && typeof err === 'object') {
    const rec = err as Record<string, unknown>;
    if (typeof rec.status === 'number' && rec.status >= 400 && rec.status <= 599) {
      statusCode = rec.status;
    } else if (typeof rec.code === 'number' && rec.code >= 400 && rec.code <= 599) {
      statusCode = rec.code;
    }
    if (typeof rec.status === 'string') {
      statusText = rec.status;
    }
    if (typeof rec.message === 'string' && rec.message.trim()) {
      message = rec.message.trim();
      const jsonStart = message.indexOf('{');
      if (jsonStart >= 0) {
        try {
          const parsed = JSON.parse(message.slice(jsonStart)) as Record<string, unknown>;
          const inner =
            parsed.error && typeof parsed.error === 'object'
              ? (parsed.error as Record<string, unknown>)
              : parsed;
          if (typeof inner.code === 'number' && inner.code >= 400 && inner.code <= 599) {
            statusCode = inner.code;
          }
          if (typeof inner.status === 'string') {
            statusText = inner.status;
          }
          if (typeof inner.message === 'string' && inner.message.trim()) {
            message = inner.message.trim();
          }
        } catch {
          // Keep original message if embedded text is not valid JSON
        }
      }
    }
  } else if (typeof err === 'string' && err.trim()) {
    message = err.trim();
  }

  if (message === 'MISSING_SERVER_API_KEY') {
    return {
      statusCode: 503,
      statusText: 'MISSING_SERVER_API_KEY',
      message:
        'Layanan AI belum aktif karena kunci server belum dikonfigurasi di Settings > Secrets.',
    };
  }

  return { statusCode, statusText, message };
}

function sendGeminiRouteError(res: Response, err: unknown): void {
  const parsed = parseUpstreamError(err);
  res.status(parsed.statusCode).json({
    error: {
      code: parsed.statusCode,
      status: parsed.statusText,
      message: parsed.message,
    },
  });
}

function sanitizeChatContents(rawContents: unknown): ServerChatContent[] {
  if (!Array.isArray(rawContents)) return [];
  const normalized: ServerChatContent[] = [];

  for (const turn of rawContents) {
    if (!turn || typeof turn !== 'object') continue;
    const t = turn as Record<string, unknown>;
    const role: 'user' | 'model' = t.role === 'model' ? 'model' : 'user';
    const rawParts = Array.isArray(t.parts) ? t.parts : [];
    const parts = rawParts
      .map((p) => {
        if (p && typeof p === 'object' && typeof (p as Record<string, unknown>).text === 'string') {
          return { text: String((p as Record<string, unknown>).text) };
        }
        return null;
      })
      .filter((p): p is { text: string } => p !== null && p.text.trim().length > 0);

    if (parts.length > 0) {
      normalized.push({ role, parts });
    }
  }

  while (normalized.length > 0 && normalized[0].role === 'model') {
    normalized.shift();
  }
  while (normalized.length > 0 && normalized[normalized.length - 1].role === 'model') {
    normalized.pop();
  }

  return normalized;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.post('/api/gemini/screenshot', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const mimeType = typeof body.mimeType === 'string' ? body.mimeType.trim() : '';
      const base64 = typeof body.base64 === 'string' ? body.base64.trim() : '';
      const model =
        typeof body.model === 'string' && body.model.trim()
          ? body.model.trim()
          : DEFAULT_GEMINI_MODEL;

      if (!mimeType || !base64) {
        res.status(400).json({
          error: {
            code: 400,
            status: 'INVALID_ARGUMENT',
            message: 'Gambar screenshot tidak lengkap.',
          },
        });
        return;
      }

      const ai = getServerGeminiClient();
      const response = await ai.models.generateContent({
        model,
        contents: [
          {
            role: 'user',
            parts: [
              {
                inlineData: {
                  mimeType,
                  data: base64,
                },
              },
              {
                text: 'Baca screenshot ShopeeFood Driver ini dan keluarkan JSON sesuai skema.',
              },
            ],
          },
        ],
        config: {
          systemInstruction: SCREENSHOT_SYSTEM_PROMPT,
          responseMimeType: 'application/json',
          responseSchema: SCREENSHOT_RESPONSE_SCHEMA,
          thinkingConfig: {
            thinkingLevel: ThinkingLevel.MINIMAL,
          },
        },
      });

      res.json({ text: (response.text ?? '').trim() });
    } catch (err) {
      sendGeminiRouteError(res, err);
    }
  });

  app.post('/api/gemini/popup', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const mimeType = typeof body.mimeType === 'string' ? body.mimeType.trim() : '';
      const base64 = typeof body.base64 === 'string' ? body.base64.trim() : '';
      const model =
        typeof body.model === 'string' && body.model.trim()
          ? body.model.trim()
          : DEFAULT_GEMINI_MODEL;

      if (!mimeType || !base64) {
        res.status(400).json({
          error: {
            code: 400,
            status: 'INVALID_ARGUMENT',
            message: 'Gambar popup order tidak lengkap.',
          },
        });
        return;
      }

      const ai = getServerGeminiClient();
      const startedAt = performance.now();
      const response = await ai.models.generateContent({
        model,
        contents: [
          {
            role: 'user',
            parts: [
              {
                inlineData: {
                  mimeType,
                  data: base64,
                },
              },
              {
                text: 'Baca screenshot popup order masuk ShopeeFood Driver ini. Isi null jika tidak terlihat.',
              },
            ],
          },
        ],
        config: {
          systemInstruction: POPUP_SYSTEM_PROMPT,
          responseMimeType: 'application/json',
          responseSchema: POPUP_RESPONSE_SCHEMA,
          thinkingConfig: {
            thinkingLevel: ThinkingLevel.MINIMAL,
          },
        },
      });
      const durationMs = Math.max(100, Math.round(performance.now() - startedAt));

      res.json({
        text: (response.text ?? '').trim(),
        durationMs,
      });
    } catch (err) {
      sendGeminiRouteError(res, err);
    }
  });

  app.post('/api/gemini/chat', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const model =
        typeof body.model === 'string' && body.model.trim()
          ? body.model.trim()
          : DEFAULT_GEMINI_MODEL;
      const systemInstruction =
        typeof body.systemInstruction === 'string' ? body.systemInstruction : '';
      const contents = sanitizeChatContents(body.contents);

      if (contents.length === 0) {
        res.status(400).json({
          error: {
            code: 400,
            status: 'INVALID_ARGUMENT',
            message: 'Pertanyaan tidak boleh kosong.',
          },
        });
        return;
      }

      const ai = getServerGeminiClient();
      const response = await ai.models.generateContent({
        model,
        contents,
        config: {
          systemInstruction,
        },
      });

      res.json({ text: (response.text ?? '').trim() });
    } catch (err) {
      sendGeminiRouteError(res, err);
    }
  });

  // Ensure unknown /api/* routes return JSON instead of HTML
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({
      error: {
        code: 404,
        status: 'NOT_FOUND',
        message: 'Endpoint API tidak ditemukan.',
      },
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const indexHtml = path.resolve(distDir, 'index.html');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
