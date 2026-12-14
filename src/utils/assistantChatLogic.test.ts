import assert from 'node:assert/strict';
import test from 'node:test';
import { BOGOR_CIOMAS_SPOTS } from '../data/bogorSpots';
import type { ChatMessage, DailyFinance, Trip } from '../types/field';
import {
  ASSISTANT_SYSTEM_INSTRUCTION,
  CHAT_COOLDOWN_MS,
  MAX_CHAT_HISTORY_MESSAGES,
  MAX_CONTEXT_TOKENS,
  MAX_PROMPT_HISTORY_MESSAGES,
  QUICK_CHAT_QUESTIONS,
  buildAssistantContext,
  formatAssistantErrorMessage,
  sendAssistantChatMessage,
  sliceRecentConversation,
  trimChatHistory,
} from './assistantChatLogic';
import { GEMINI_VISION_MODEL } from './geminiScreenshotService';
import { DEFAULT_APP_SETTINGS, createStructuredOrder } from './homeDashboardLogic';
import { evaluateSpotHotspots } from './radarHotspotLogic';
import { computeFullStatistics } from './statisticsLogic';

function makeTrips(count: number): Trip[] {
  const trips: Trip[] = [];
  for (let i = 0; i < count; i++) {
    const day = 1 + (i % 13);
    const dd = String(day).padStart(2, '0');
    const baseTrip = createStructuredOrder(
      {
        id: `trip-${i}`,
        service: 'Food',
        timestamp: new Date(`2026-12-${dd}T05:15:00Z`).getTime() + i * 60_000,
        lat: -6.596,
        lng: 106.784,
        resto:
          i % 3 === 0
            ? `Resto Panjang Sekali Cabang Bogor Barat Nomor ${i} Ayam Bakar`
            : `Mie Gacoan ${i % 4}`,
        tarif: 14000 + (i % 5) * 1500,
        durasiMenit: 25 + (i % 10),
        sumber: 'rincian',
      },
      DEFAULT_APP_SETTINGS
    );
    const waitMin = i % 3 === 0 ? 13 : 4;
    trips.push({
      ...baseTrip,
      jamDiterima: '12:00',
      jamTiba: '12:05',
      jamDiambil: i % 3 === 0 ? '12:18' : '12:09',
      jamSelesai: '12:30',
      durasi: {
        menujuResto: 5,
        tunggu: waitMin,
        antar: Math.max(5, baseTrip.durasiMenit - 5 - waitMin),
        total: baseTrip.durasiMenit,
      },
    });
  }
  return trips;
}

const BASE_FINANCE: DailyFinance = {
  dateKey: '2026-12-13',
  grossIncome: 0,
  yesterdayIncentive: 0,
  fuelCost: 0,
  foodCost: 0,
  parkingCost: 0,
  dailyTarget: 500000,
  codCash: 0,
  codDeposit: 0,
};

test('buildAssistantContext matches computeFullStatistics("30d"), strips API keys, and caps tokens <= 6000', () => {
  const settings = {
    ...DEFAULT_APP_SETTINGS,
    geminiApiKey: 'AIzaSECRET_DO_NOT_LEAK_IN_CHAT_CONTEXT',
  };
  const trips = makeTrips(45);
  const now = new Date('2026-12-13T06:00:00Z'); // 13:00 WIB Sunday
  const hotspots = evaluateSpotHotspots({
    spots: BOGOR_CIOMAS_SPOTS,
    orders: trips,
    personalSpots: [],
    driverCoords: null,
    now,
    rainMode: false,
    homeMode: false,
    timePhase: 'Siang',
    datePhase: 'Tanggal Tua',
  });

  const built = buildAssistantContext({
    orders: trips,
    popupEvaluations: [],
    finance: BASE_FINANCE,
    settings,
    hotspots,
    now,
  });

  assert.equal(built.jsonText.includes('AIzaSECRET_DO_NOT_LEAK'), false);
  assert.equal('geminiApiKey' in built.context.pengaturan, false);
  assert.ok(built.estimatedTokens <= MAX_CONTEXT_TOKENS);
  assert.ok(built.context.tripsTerakhir.length <= 30);
  assert.equal(built.context.waktuWib.tanggal, '2026-12-13');
  assert.equal(built.context.waktuWib.jam, '13:00');
  assert.equal(built.context.waktuWib.hari, 'Minggu');

  // Verify exact parity with computeFullStatistics('30d')
  const expected30d = computeFullStatistics({
    trips,
    popupEvaluations: [],
    period: '30d',
    todayDateKey: '2026-12-13',
    settings,
  });
  assert.equal(
    built.context.statistik30Hari.rpPerJamAktif,
    expected30d.summary.rpPerJamAktif
  );
  assert.equal(
    built.context.statistik30Hari.rpPerJamTermasukJeda,
    expected30d.summary.rpPerJamTermasukJeda
  );
  assert.equal(
    built.context.statistik30Hari.jumlahTrip,
    expected30d.summary.jumlahTrip
  );
  assert.equal(QUICK_CHAT_QUESTIONS.length, 5);
});

test('trimChatHistory keeps 50 messages and sliceRecentConversation keeps 10 latest turns', () => {
  const messages: ChatMessage[] = Array.from({ length: 65 }, (_, i) => ({
    id: `m-${i}`,
    role: i % 2 === 0 ? 'user' : 'assistant',
    text: `Pesan ke-${i}`,
    timestamp: 1000 + i,
  }));

  const stored = trimChatHistory(messages);
  assert.equal(stored.length, MAX_CHAT_HISTORY_MESSAGES);
  assert.equal(stored[0].id, 'm-15');
  assert.equal(stored[stored.length - 1].id, 'm-64');

  const promptTurns = sliceRecentConversation(stored);
  assert.equal(promptTurns.length, MAX_PROMPT_HISTORY_MESSAGES);
  assert.equal(promptTurns[0].id, 'm-55');
  assert.equal(promptTurns[promptTurns.length - 1].id, 'm-64');
});

test('formatAssistantErrorMessage handles missing key, quota 429, offline, timeout, and auth cleanly', () => {
  assert.ok(
    formatAssistantErrorMessage(new Error('MISSING_API_KEY'), true).includes(
      'Pengaturan'
    )
  );
  assert.ok(
    formatAssistantErrorMessage(new Error('429 RESOURCE_EXHAUSTED'), true).includes(
      'Coba lagi sebentar lagi'
    )
  );
  assert.ok(
    formatAssistantErrorMessage(new Error('anything'), false)
      .toLowerCase()
      .includes('internet')
  );
  assert.ok(
    formatAssistantErrorMessage(new Error('TIMEOUT'), true).includes('30 detik')
  );
  assert.ok(
    formatAssistantErrorMessage(new Error('API_KEY_INVALID 403'), true).includes(
      'Pengaturan'
    )
  );
});

test('sendAssistantChatMessage reuses GEMINI_VISION_MODEL, enforces 2s cooldown, 10-turn history, and 30s timeout', async () => {
  let capturedModel = '';
  let capturedSystem = '';
  let capturedContentsCount = 0;

  const settings = { ...DEFAULT_APP_SETTINGS, geminiApiKey: 'AIzaTestKey123' };
  const history: ChatMessage[] = Array.from({ length: 14 }, (_, i) => ({
    id: `h-${i}`,
    role: i % 2 === 0 ? 'user' : 'assistant',
    text: `History ${i}`,
    timestamp: 100 + i,
  }));

  const res = await sendAssistantChatMessage({
    question: 'Resto mana paling untung?',
    history,
    contextJson: '{"ringkasanHariIni":{"totalPendapatan":50000}}',
    settings,
    lastSentAtMs: 0,
    nowMs: 10_000,
    isOnline: true,
    generateContentFn: async (args) => {
      capturedModel = args.model;
      capturedSystem = args.systemInstruction;
      capturedContentsCount = args.contents.length;
      return 'Mie Gacoan paling untung.';
    },
  });

  assert.equal(res.replyText, 'Mie Gacoan paling untung.');
  assert.equal(capturedModel, GEMINI_VISION_MODEL);
  assert.equal(capturedSystem, ASSISTANT_SYSTEM_INSTRUCTION);
  assert.equal(capturedContentsCount, 11); // 10 recent history turns + 1 current question

  // Cooldown < 2000ms rejects immediately
  await assert.rejects(
    () =>
      sendAssistantChatMessage({
        question: 'Lagi dong',
        history,
        contextJson: '{}',
        settings,
        lastSentAtMs: 10_000,
        nowMs: 10_000 + CHAT_COOLDOWN_MS - 100,
        isOnline: true,
        generateContentFn: async () => 'ok',
      }),
    /Tunggu/
  );

  // Timeout triggers cleanly when model hangs
  await assert.rejects(
    () =>
      sendAssistantChatMessage({
        question: 'Halo',
        history: [],
        contextJson: '{}',
        settings,
        lastSentAtMs: 0,
        nowMs: 20_000,
        timeoutMs: 25,
        isOnline: true,
        generateContentFn: () => new Promise<string>(() => {}),
      }),
    /TIMEOUT/
  );
});
