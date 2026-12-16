import type {
  AppSettings,
  ChatMessage,
  DailyFinance,
  DailyFinanceHistoryEntry,
  GeoCoords,
  ManualOnBidDayOverride,
  OnBidSession,
  PersonalSpot,
  PopupEvaluationRecord,
  RestoNote,
  StructuredOrderLog,
} from '../types/field';
import { calculateDailyNetProfit } from './fieldLogic';
import {
  DEFAULT_APP_SETTINGS,
  migrateLegacyEvaluations,
  migrateLegacyOrders,
  migrateSavedSettings,
} from './homeDashboardLogic';

const KEYS = {
  orders: 'sf_field_orders_v1',
  popupEvaluations: 'sf_field_popup_evals_v1',
  personalSpots: 'sf_field_personal_spots_v1',
  finance: 'sf_field_finance_v1',
  financeHistory: 'sf_field_finance_history_v1',
  restoNotes: 'sf_field_resto_notes_v1',
  modes: 'sf_field_modes_v1',
  theme: 'sf_field_theme_v1',
  settings: 'sf_field_settings_v1',
  lastBackupAt: 'sf_field_last_backup_at_v1',
  chatMessages: 'sf_field_chat_messages_v1',
  onBidSessions: 'sf_field_on_bid_sessions_v1',
  manualOnBidOverrides: 'sf_field_on_bid_overrides_v1',
} as const;

export interface SavedModes {
  rainMode: boolean;
  homeMode: boolean;
}

export function loadFromStorage<T>(key: keyof typeof KEYS, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(KEYS[key]);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function saveToStorage<T>(key: keyof typeof KEYS, value: T): void {
  try {
    window.localStorage.setItem(KEYS[key], JSON.stringify(value));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function getInitialSettings(): AppSettings {
  const saved = loadFromStorage<Partial<AppSettings> | null>('settings', null);
  const { settings, migrated } = migrateSavedSettings(saved);
  if (migrated && saved !== null) {
    saveToStorage('settings', settings);
  }
  return settings;
}

export function createDefaultFinance(
  dateKey: string,
  defaultTarget: number = DEFAULT_APP_SETTINGS.dailyTarget
): DailyFinance {
  return {
    dateKey,
    grossIncome: 0,
    yesterdayIncentive: 0,
    fuelCost: 0,
    foodCost: 0,
    parkingCost: 0,
    dailyTarget: defaultTarget,
    codCash: 0,
    codDeposit: 0,
  };
}

export function getInitialOrders(settings?: AppSettings): StructuredOrderLog[] {
  const raw = loadFromStorage<unknown[]>('orders', []);
  if (!Array.isArray(raw) || raw.length === 0) return [];
  const activeSettings = settings ?? getInitialSettings();
  const { orders, migrated } = migrateLegacyOrders(raw, activeSettings);
  if (migrated) {
    saveToStorage('orders', orders);
  }
  return orders;
}

export function getInitialPersonalSpots(): PersonalSpot[] {
  return loadFromStorage<PersonalSpot[]>('personalSpots', []);
}

export function getInitialRestoNotes(): RestoNote[] {
  return loadFromStorage<RestoNote[]>('restoNotes', []);
}

export function getInitialPopupEvaluations(): PopupEvaluationRecord[] {
  const raw = loadFromStorage<unknown[]>('popupEvaluations', []);
  if (!Array.isArray(raw) || raw.length === 0) return [];
  const { evaluations, migrated } = migrateLegacyEvaluations(raw);
  if (migrated) {
    saveToStorage('popupEvaluations', evaluations);
  }
  return evaluations;
}

export function getInitialOnBidSessions(): OnBidSession[] {
  const raw = loadFromStorage<unknown[]>('onBidSessions', []);
  if (!Array.isArray(raw)) return [];
  return raw.filter((item): item is OnBidSession => {
    if (!item || typeof item !== 'object') return false;
    const s = item as Partial<OnBidSession>;
    return (
      typeof s.id === 'string' &&
      typeof s.dateKey === 'string' &&
      typeof s.startedAt === 'number' &&
      Number.isFinite(s.startedAt)
    );
  });
}

export function saveOnBidSessions(sessions: OnBidSession[]): void {
  saveToStorage('onBidSessions', sessions);
}

export function getInitialManualOnBidOverrides(): ManualOnBidDayOverride[] {
  const raw = loadFromStorage<unknown[]>('manualOnBidOverrides', []);
  if (!Array.isArray(raw)) return [];
  return raw.filter((item): item is ManualOnBidDayOverride => {
    if (!item || typeof item !== 'object') return false;
    const o = item as Partial<ManualOnBidDayOverride>;
    return (
      typeof o.dateKey === 'string' &&
      typeof o.hours === 'number' &&
      Number.isFinite(o.hours)
    );
  });
}

export function saveManualOnBidOverrides(overrides: ManualOnBidDayOverride[]): void {
  saveToStorage('manualOnBidOverrides', overrides);
}

export function getInitialChatMessages(maxMessages = 50): ChatMessage[] {
  const raw = loadFromStorage<unknown[]>('chatMessages', []);
  if (!Array.isArray(raw)) return [];
  const valid = raw.filter((item): item is ChatMessage => {
    if (!item || typeof item !== 'object') return false;
    const m = item as Partial<ChatMessage>;
    return (
      typeof m.id === 'string' &&
      (m.role === 'user' || m.role === 'assistant') &&
      typeof m.text === 'string' &&
      typeof m.timestamp === 'number' &&
      Number.isFinite(m.timestamp)
    );
  });
  return valid.length > maxMessages ? valid.slice(valid.length - maxMessages) : valid;
}

export function saveChatMessages(messages: ChatMessage[], maxMessages = 50): void {
  const trimmed =
    messages.length > maxMessages ? messages.slice(messages.length - maxMessages) : messages;
  saveToStorage('chatMessages', trimmed);
}

export function getInitialLastBackupAt(): number | null {
  try {
    const raw = window.localStorage.getItem(KEYS.lastBackupAt);
    if (!raw) return null;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  } catch {
    return null;
  }
}

export function saveLastBackupAt(timestampMs: number): void {
  try {
    window.localStorage.setItem(KEYS.lastBackupAt, String(Math.round(timestampMs)));
  } catch {
    // Ignore storage errors
  }
}

export function getInitialModes(): SavedModes {
  return loadFromStorage<SavedModes>('modes', { rainMode: false, homeMode: false });
}

export function getInitialFinanceHistory(): DailyFinanceHistoryEntry[] {
  return loadFromStorage<DailyFinanceHistoryEntry[]>('financeHistory', []);
}

export function upsertFinanceHistoryEntry(
  history: DailyFinanceHistoryEntry[],
  finance: DailyFinance
): DailyFinanceHistoryEntry[] {
  const profit = calculateDailyNetProfit(finance);
  const entry: DailyFinanceHistoryEntry = {
    dateKey: finance.dateKey,
    grossIncome: finance.grossIncome,
    yesterdayIncentive: profit.yesterdayIncentive,
    totalExpenses: profit.totalExpenses,
    netProfit: profit.netProfit,
    dailyTarget: finance.dailyTarget,
  };
  const filtered = history.filter((item) => item.dateKey !== finance.dateKey);
  // Keep up to last 30 days sorted newest-first
  return [entry, ...filtered]
    .sort((a, b) => b.dateKey.localeCompare(a.dateKey))
    .slice(0, 30);
}

export function getInitialFinance(
  todayDateKey: string,
  defaultTarget: number = DEFAULT_APP_SETTINGS.dailyTarget
): DailyFinance {
  const saved = loadFromStorage<DailyFinance | null>('finance', null);
  if (!saved) return createDefaultFinance(todayDateKey, defaultTarget);
  if (saved.dateKey !== todayDateKey) {
    // Archive previous day's saved finance into history before rolling over
    if (
      saved.grossIncome > 0 ||
      (saved.yesterdayIncentive ?? 0) > 0 ||
      saved.fuelCost > 0 ||
      saved.foodCost > 0 ||
      saved.parkingCost > 0
    ) {
      const prevHistory = getInitialFinanceHistory();
      saveToStorage('financeHistory', upsertFinanceHistoryEntry(prevHistory, saved));
    }
    // Keep user's preferred daily target and COD balance when rolling to a new day
    return {
      ...createDefaultFinance(todayDateKey, defaultTarget),
      dailyTarget: saved.dailyTarget || defaultTarget,
      codCash: saved.codCash || 0,
      codDeposit: saved.codDeposit || 0,
    };
  }
  return {
    yesterdayIncentive: 0,
    ...saved,
    dailyTarget: saved.dailyTarget || defaultTarget,
  };
}

export function getInitialDarkMode(): boolean {
  try {
    const saved = window.localStorage.getItem(KEYS.theme);
    if (saved === 'dark') return true;
    if (saved === 'light') return false;
    return true;
  } catch {
    return true;
  }
}

export function saveDarkModePreference(isDark: boolean): void {
  try {
    window.localStorage.setItem(KEYS.theme, isDark ? 'dark' : 'light');
  } catch {
    // Ignore storage errors
  }
}

export function getCurrentPositionPassive(forceFresh = false): Promise<GeoCoords | null> {
  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      resolve(null);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
          accuracy: Math.round(pos.coords.accuracy),
          updatedAt: Date.now(),
        });
      },
      () => {
        resolve(null);
      },
      {
        enableHighAccuracy: true,
        timeout: 4500,
        maximumAge: forceFresh ? 0 : 60000,
      }
    );
  });
}

export function watchPositionPassive(
  onUpdate: (coords: GeoCoords) => void,
  onUnavailable?: (reason: string) => void
): () => void {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    onUnavailable?.('GPS browser tidak tersedia di perangkat ini.');
    return () => {};
  }

  const watchId = navigator.geolocation.watchPosition(
    (pos) => {
      onUpdate({
        lat: Number(pos.coords.latitude.toFixed(6)),
        lng: Number(pos.coords.longitude.toFixed(6)),
        accuracy: Math.round(pos.coords.accuracy),
        updatedAt: Date.now(),
      });
    },
    (err) => {
      if (err.code === 1) {
        onUnavailable?.('Izin lokasi belum diaktifkan. Aktifkan GPS untuk mode ikuti posisi.');
      } else {
        onUnavailable?.('Sinyal GPS sedang mencari posisi akurat...');
      }
    },
    {
      enableHighAccuracy: true,
      timeout: 8000,
      maximumAge: 15000,
    }
  );

  return () => {
    try {
      navigator.geolocation.clearWatch(watchId);
    } catch {
      // Ignore cleanup errors
    }
  };
}

export function triggerTimerAlert(): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate([220, 120, 220, 120, 300]);
    }
  } catch {
    // Ignore vibration errors
  }

  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const notes = [659.25, 880, 1046.5];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const start = ctx.currentTime + idx * 0.16;
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.18, start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.24);
    });
  } catch {
    // Ignore audio context autoplay restrictions
  }
}
