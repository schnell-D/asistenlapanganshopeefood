import type {
  AppSettings,
  ChatMessage,
  DailyFinance,
  ManualOnBidDayOverride,
  OnBidSession,
  OrderLog,
  PopupEvaluationRecord,
  SpotHotspotStatus,
} from '../types/field';
import { getWibClockContext } from './fieldLogic';
import {
  formatGeminiErrorDetails,
  resolveGeminiModel,
} from './geminiScreenshotService';
import { computeHomeDashboardStats, migrateLegacyOrders } from './homeDashboardLogic';
import { getLabelDisplayName } from './labelConfig';
import { computeFullStatistics } from './statisticsLogic';
import { computeDailyPaceStats, computeTargetMetrics } from './targetAndOnBidLogic';

export const QUICK_CHAT_QUESTIONS = [
  'Resto mana paling untung?',
  'Jam berapa paling bagus?',
  'Berapa lagi ke target hari ini?',
  'Order gabungan layak diambil?',
  'Ringkas hari ini',
] as const;

export const ASSISTANT_SYSTEM_INSTRUCTION =
  'Kamu asisten lapangan untuk driver ShopeeFood di Bogor dan Ciomas. Jawab singkat, santai, praktis, maksimal 5 kalimat atau daftar pendek. Hanya pakai angka yang ada di data konteks, jangan mengarang. Kalau data belum cukup, bilang apa yang kurang dan sarankan mengimpor Rincian Pesanan. Rp/jam termasuk jeda adalah ukuran penghasilan yang lebih jujur. Jangan memberi saran yang mendorong ngebut atau melanggar lalu lintas. Jangan memberi nasihat keuangan atau hukum. Jangan membahas hal di luar pekerjaan driver kecuali singkat.';

export const MAX_CHAT_HISTORY_MESSAGES = 50;
export const MAX_PROMPT_HISTORY_MESSAGES = 10;
export const MAX_TRIPS_IN_CONTEXT = 30;
export const MAX_CONTEXT_TOKENS = 6000;
export const CHAT_COOLDOWN_MS = 2000;
export const CHAT_TIMEOUT_MS = 30000;

export interface CompactTripContext {
  tanggal: string;
  jam: string;
  resto: string;
  total: number;
  durasi: number | null;
  rpPerJam: number | null;
  label: string | null;
  gabungan: boolean;
  cod: boolean;
}

export interface CompactSpotContext {
  nama: string;
  area: string;
  jamRamai: string;
  level: string;
}

export interface AssistantDataContext {
  waktuWib: {
    tanggal: string;
    jam: string;
    hari: string;
  };
  pengaturan: {
    targetKotorHarian: number;
    targetBersihHarian: number;
    targetRpPerJamT: number;
    batasStandar: number;
    batasCuan: number;
    jamOnBidTarget: number;
    bensinPerHari: number;
    modeBatasManual: boolean;
    fuelPricePerLiter: number;
    fuelKmPerLiter: number;
  };
  ringkasanHariIni: {
    totalPendapatan: number;
    sisaKeTarget: number;
    jumlahTrip: number;
    jumlahOrder: number;
  };
  paceHarian: {
    pendapatanKotor: number;
    sisaKeTargetKotor: number;
    jamOnBidTerpakai: number;
    sisaJamOnBid: number;
    sumberOnBid: string;
    rpPerJamOnBid: number;
    statusPace: string;
    butuhRpPerJamSisa: number | null;
    perkiraanSisaOrder: number;
    perkiraanBersihHariIni: number;
  };
  statistik30Hari: {
    rpPerJamAktif: number;
    rpPerJamTermasukJeda: number;
    rataRpPerJamOnBid: number;
    orderPerJamOnBid: number;
    persenWaktuKerjaVsOnBid: number;
    kebutuhanOrderPerJam: number;
    totalPendapatan: number;
    jumlahTrip: number;
    jumlahOrder: number;
    tripTanpaDurasi: number;
    perResto: Array<{
      restoName: string;
      tripCount: number;
      avgRpPerJam: number;
      avgWaitMin: number;
      dominantLabel: string;
      isSeringLama: boolean;
    }>;
    perJam: Array<{
      jam: string;
      tripCount: number;
      avgRpPerJam: number;
      lowData: boolean;
    }>;
    perHari: Array<{
      hari: string;
      tripCount: number;
      avgRpPerJam: number;
      lowData: boolean;
    }>;
    gabunganVsTunggal: {
      gabungan: {
        tripCount: number;
        avgRpPerJam: number;
        avgDurasiMenit: number;
        avgIncomePerTrip: number;
      };
      tunggal: {
        tripCount: number;
        avgRpPerJam: number;
        avgDurasiMenit: number;
        avgIncomePerTrip: number;
      };
    };
    evaluationAccuracy: {
      totalEvaluations: number;
      matchedCount: number;
      avgAbsDiffMenit: number;
      within5MinPercent: number;
    };
  };
  tripsTerakhir: CompactTripContext[];
  spotRadar?: CompactSpotContext[];
}

export function estimateTokens(text: string): number {
  if (!text) return 0;
  // Conservative estimate (~3.5 chars per token for compact JSON & Indonesian text)
  return Math.ceil(text.length / 3.5);
}

export function trimChatHistory(
  messages: ChatMessage[],
  maxMessages: number = MAX_CHAT_HISTORY_MESSAGES
): ChatMessage[] {
  if (messages.length <= maxMessages) return messages;
  return messages.slice(messages.length - maxMessages);
}

export function sliceRecentConversation(
  messages: ChatMessage[],
  maxTurns: number = MAX_PROMPT_HISTORY_MESSAGES
): ChatMessage[] {
  const valid = messages.filter((m) => m.text.trim().length > 0);
  if (valid.length <= maxTurns) return valid;
  return valid.slice(valid.length - maxTurns);
}

function getIndonesianWeekdayWib(date: Date): string {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      weekday: 'long',
    }).format(date);
  } catch {
    return '';
  }
}

export function buildAssistantContext(params: {
  orders: OrderLog[];
  popupEvaluations: PopupEvaluationRecord[];
  finance: DailyFinance;
  settings: AppSettings;
  onBidSessions?: OnBidSession[];
  manualOnBidOverrides?: ManualOnBidDayOverride[];
  hotspots?: SpotHotspotStatus[];
  now?: Date;
}): { context: AssistantDataContext; jsonText: string; estimatedTokens: number } {
  const now = params.now ?? new Date();
  const clock = getWibClockContext(now);
  const weekdayName = getIndonesianWeekdayWib(now);
  const todayDateKey = clock.dateKey;
  const onBidSessions = params.onBidSessions ?? [];
  const manualOnBidOverrides = params.manualOnBidOverrides ?? [];

  const { orders: structuredTrips } = migrateLegacyOrders(
    params.orders,
    params.settings
  );

  // 1. Today's summary via existing dashboard logic
  const todayDashboard = computeHomeDashboardStats({
    orders: structuredTrips,
    popupEvaluations: params.popupEvaluations,
    finance: params.finance,
    settings: params.settings,
    todayDateKey,
    currentHourWib: clock.hour,
  });

  const targetMetrics = computeTargetMetrics(params.settings);
  const paceHarianStats = computeDailyPaceStats({
    orders: structuredTrips,
    finance: params.finance,
    settings: params.settings,
    onBidSessions,
    manualOnBidOverrides,
    todayDateKey,
    nowMs: now.getTime(),
  });

  const todayTrips = structuredTrips.filter((t) => t.tanggal === todayDateKey);

  // 2. 30-day statistics via existing computeFullStatistics('30d')
  const stats30d = computeFullStatistics({
    trips: structuredTrips,
    popupEvaluations: params.popupEvaluations,
    period: '30d',
    todayDateKey,
    settings: params.settings,
    onBidSessions,
    manualOnBidOverrides,
  });

  // Pick top profitable & bottom/slowest restos without duplicating
  const topRestos = stats30d.perResto.slice(0, 8);
  const bottomRestos = stats30d.perResto.slice(-4);
  const seenRestoKeys = new Set<string>();
  const combinedRestos = [...topRestos, ...bottomRestos]
    .filter((r) => {
      if (seenRestoKeys.has(r.key)) return false;
      seenRestoKeys.add(r.key);
      return true;
    })
    .map((r) => ({
      restoName: r.restoName,
      tripCount: r.tripCount,
      avgRpPerJam: r.avgRpPerJam,
      avgWaitMin: r.avgWaitMin,
      dominantLabel: getLabelDisplayName(r.dominantLabel),
      isSeringLama: r.isSeringLama,
    }));

  // 3. Up to 30 latest trips with compact fields only (no images/notes/keys)
  const sortedTrips = [...structuredTrips].sort((a, b) => {
    const byDate = b.tanggal.localeCompare(a.tanggal);
    if (byDate !== 0) return byDate;
    return b.timestamp - a.timestamp;
  });

  const allCompactTrips: CompactTripContext[] = sortedTrips
    .slice(0, MAX_TRIPS_IN_CONTEXT)
    .map((t) => {
      const hasDuration =
        t.sumber !== 'riwayat' &&
        typeof (t.durasi?.total ?? t.durasiMenit) === 'number' &&
        (t.durasi?.total ?? t.durasiMenit) > 0;
      const durasi = hasDuration
        ? Math.round(t.durasi?.total ?? t.durasiMenit)
        : null;
      const jam =
        t.jamDiterima ||
        t.jamSelesai ||
        getWibClockContext(new Date(t.timestamp)).shortTime;
      return {
        tanggal: t.tanggal,
        jam,
        resto: t.resto,
        total: Math.max(0, Math.round(t.total ?? t.tarif ?? 0)),
        durasi,
        rpPerJam:
          durasi && typeof t.rpPerJam === 'number' && t.rpPerJam > 0
            ? Math.round(t.rpPerJam)
            : null,
        label: t.label ? getLabelDisplayName(t.label) : null,
        gabungan: Boolean(t.gabungan),
        cod: Boolean(t.cod),
      };
    });

  // 4. Optional Radar Spot summary (top 10 active hotspots)
  const allSpotSummaries: CompactSpotContext[] = (params.hotspots ?? [])
    .slice(0, 10)
    .map((h) => ({
      nama: h.spot.name,
      area: h.spot.area,
      jamRamai: h.activeHourWindowLabel,
      level: h.hotnessLevel,
    }));

  const buildPayload = (
    tripLimit: number,
    spotLimit: number,
    restoLimit: number
  ): AssistantDataContext => {
    const base: AssistantDataContext = {
      waktuWib: {
        tanggal: clock.dateKey,
        jam: clock.shortTime,
        hari: weekdayName,
      },
      pengaturan: {
        targetKotorHarian: targetMetrics.dailyGrossTarget,
        targetBersihHarian: targetMetrics.dailyNetTarget,
        targetRpPerJamT: targetMetrics.targetRpPerHour,
        batasStandar: targetMetrics.standarThreshold,
        batasCuan: targetMetrics.cuanThreshold,
        jamOnBidTarget: params.settings.dailyOnBidHours,
        bensinPerHari: params.settings.dailyFuelCost,
        modeBatasManual: targetMetrics.isManualMode,
        fuelPricePerLiter: params.settings.fuelPricePerLiter,
        fuelKmPerLiter: params.settings.fuelKmPerLiter,
      },
      ringkasanHariIni: {
        totalPendapatan: todayDashboard.todayIncomeRp,
        sisaKeTarget: todayDashboard.remainingRp,
        jumlahTrip: todayTrips.length,
        jumlahOrder: todayDashboard.orderCount,
      },
      paceHarian: {
        pendapatanKotor: paceHarianStats.grossIncomeToday,
        sisaKeTargetKotor: paceHarianStats.remainingToGrossTarget,
        jamOnBidTerpakai: paceHarianStats.onBidHoursUsed,
        sisaJamOnBid: paceHarianStats.remainingOnBidHours,
        sumberOnBid: paceHarianStats.onBidSource,
        rpPerJamOnBid: paceHarianStats.currentRpPerOnBidHour,
        statusPace: paceHarianStats.paceStatus,
        butuhRpPerJamSisa: paceHarianStats.requiredRpPerRemainingHour,
        perkiraanSisaOrder: paceHarianStats.estimatedRemainingOrders,
        perkiraanBersihHariIni: paceHarianStats.estimatedNetIncomeToday,
      },
      statistik30Hari: {
        rpPerJamAktif: stats30d.summary.rpPerJamAktif,
        rpPerJamTermasukJeda: stats30d.summary.rpPerJamTermasukJeda,
        rataRpPerJamOnBid: stats30d.onBidMetrics.avgRpPerJamOnBid,
        orderPerJamOnBid: stats30d.onBidMetrics.ordersPerOnBidHour,
        persenWaktuKerjaVsOnBid: stats30d.onBidMetrics.workingVsOnBidPercent,
        kebutuhanOrderPerJam: stats30d.onBidMetrics.requiredOrdersPerHour,
        totalPendapatan: stats30d.summary.totalPendapatan,
        jumlahTrip: stats30d.summary.jumlahTrip,
        jumlahOrder: stats30d.summary.jumlahOrder,
        tripTanpaDurasi: stats30d.summary.tripsWithoutDurationCount,
        perResto: combinedRestos.slice(0, restoLimit),
        perJam: stats30d.hourlyBuckets
          .filter((b) => b.tripCount > 0)
          .map((b) => ({
            jam: b.shortRange,
            tripCount: b.tripCount,
            avgRpPerJam: b.avgRpPerJam,
            lowData: b.lowData,
          })),
        perHari: stats30d.weekdayBuckets
          .filter((d) => d.tripCount > 0)
          .map((d) => ({
            hari: d.fullName,
            tripCount: d.tripCount,
            avgRpPerJam: d.avgRpPerJam,
            lowData: d.lowData,
          })),
        gabunganVsTunggal: stats30d.gabunganVsTunggal,
        evaluationAccuracy: {
          totalEvaluations: stats30d.evaluationAccuracy.totalEvaluations,
          matchedCount: stats30d.evaluationAccuracy.matchedCount,
          avgAbsDiffMenit: stats30d.evaluationAccuracy.avgAbsDiffMenit,
          within5MinPercent: stats30d.evaluationAccuracy.within5MinPercent,
        },
      },
      tripsTerakhir: allCompactTrips.slice(0, tripLimit),
    };

    if (allSpotSummaries.length > 0 && spotLimit > 0) {
      base.spotRadar = allSpotSummaries.slice(0, spotLimit);
    }

    return base;
  };

  // Enforce ~6000-token cap: trim tripsTerakhir count first, then radar spots/restos if needed
  const tripSteps = [30, 20, 12, 6, 2, 0];
  let chosen = buildPayload(30, allSpotSummaries.length, combinedRestos.length);
  let jsonText = JSON.stringify(chosen, null, 2);

  if (estimateTokens(jsonText) > MAX_CONTEXT_TOKENS) {
    for (const limit of tripSteps) {
      chosen = buildPayload(limit, allSpotSummaries.length, combinedRestos.length);
      jsonText = JSON.stringify(chosen);
      if (estimateTokens(jsonText) <= MAX_CONTEXT_TOKENS) {
        jsonText = JSON.stringify(chosen, null, 2);
        break;
      }
    }
  }

  if (estimateTokens(jsonText) > MAX_CONTEXT_TOKENS) {
    for (const spotLimit of [5, 0]) {
      chosen = buildPayload(0, spotLimit, Math.min(8, combinedRestos.length));
      jsonText = JSON.stringify(chosen);
      if (estimateTokens(jsonText) <= MAX_CONTEXT_TOKENS) {
        jsonText = JSON.stringify(chosen, null, 2);
        break;
      }
    }
  }

  return {
    context: chosen,
    jsonText,
    estimatedTokens: estimateTokens(jsonText),
  };
}

export function formatAssistantErrorMessage(
  err: unknown,
  isOnline: boolean = typeof navigator !== 'undefined' ? navigator.onLine : true
): string {
  const details = formatGeminiErrorDetails(err, isOnline);
  if (
    details.message.startsWith('Permintaan ke Gemini gagal')
  ) {
    return 'Asisten AI sedang mengalami gangguan sementara. Coba lagi sebentar lagi.';
  }
  return details.message;
}

export interface ChatPromptContent {
  role: 'user' | 'model';
  parts: Array<{ text: string }>;
}

export function buildSafeConversationContents(
  history: ChatMessage[],
  finalUserText: string
): ChatPromptContent[] {
  const recentHistory = sliceRecentConversation(history, MAX_PROMPT_HISTORY_MESSAGES);
  const contents: ChatPromptContent[] = recentHistory.map((msg) => ({
    role: msg.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: msg.text }],
  }));

  // Drop leading 'model' turns so conversation always starts cleanly from 'user'
  while (contents.length > 0 && contents[0].role === 'model') {
    contents.shift();
  }

  contents.push({
    role: 'user',
    parts: [{ text: finalUserText }],
  });

  // Safety guard: guarantee the payload never ends with a 'model' role message
  while (contents.length > 0 && contents[contents.length - 1].role === 'model') {
    contents.pop();
  }

  return contents;
}

export async function sendAssistantChatMessage(params: {
  question: string;
  history: ChatMessage[];
  contextJson: string;
  settings: AppSettings;
  lastSentAtMs: number;
  nowMs?: number;
  isOnline?: boolean;
  timeoutMs?: number;
  generateContentFn?: (args: {
    model: string;
    systemInstruction: string;
    contents: ChatPromptContent[];
    signal?: AbortSignal;
  }) => Promise<string>;
}): Promise<{
  replyText: string;
  sentAtMs: number;
}> {
  const {
    question,
    history,
    contextJson,
    settings,
    lastSentAtMs,
    nowMs = Date.now(),
    isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true,
    timeoutMs = CHAT_TIMEOUT_MS,
    generateContentFn,
  } = params;

  const trimmedQuestion = question.trim();
  if (!trimmedQuestion) {
    throw new Error('Pertanyaan tidak boleh kosong.');
  }

  if (!isOnline) {
    throw new Error('OFFLINE');
  }

  if (lastSentAtMs > 0 && nowMs - lastSentAtMs < CHAT_COOLDOWN_MS) {
    const waitSec = Math.ceil((CHAT_COOLDOWN_MS - (nowMs - lastSentAtMs)) / 1000);
    throw new Error(`COOLDOWN:Tunggu ${Math.max(1, waitSec)} detik sebelum mengirim lagi.`);
  }

  const modelName = resolveGeminiModel(settings);
  const promptText = `Data konteks driver ShopeeFood (JSON):\n${contextJson}\n\nPertanyaan driver:\n${trimmedQuestion}`;
  const contents = buildSafeConversationContents(history, promptText);

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  let timerId: ReturnType<typeof setTimeout> | null = null;

  const timeoutPromise = new Promise<never>((_, reject) => {
    timerId = setTimeout(() => {
      controller?.abort();
      reject(new Error('TIMEOUT'));
    }, timeoutMs);
  });

  const invokeModel = async (): Promise<string> => {
    if (generateContentFn) {
      return generateContentFn({
        model: modelName,
        systemInstruction: ASSISTANT_SYSTEM_INSTRUCTION,
        contents,
        signal: controller?.signal,
      });
    }

    const response = await fetch('/api/gemini/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: modelName,
        systemInstruction: ASSISTANT_SYSTEM_INSTRUCTION,
        contents,
      }),
      signal: controller?.signal,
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

    return String(parsedBody?.text ?? '').trim();
  };

  try {
    const rawReply = await Promise.race([invokeModel(), timeoutPromise]);
    const cleaned = (rawReply ?? '').trim();
    if (!cleaned) {
      throw new Error('EMPTY_RESPONSE');
    }
    return {
      replyText: cleaned,
      sentAtMs: Date.now(),
    };
  } finally {
    if (timerId !== null) {
      clearTimeout(timerId);
    }
  }
}
