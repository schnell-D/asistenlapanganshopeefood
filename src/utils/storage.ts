import type {
  DailyFinance,
  GeoCoords,
  OrderLog,
  PersonalSpot,
  RestoNote,
} from '../types/field';

const KEYS = {
  orders: 'sf_field_orders_v1',
  personalSpots: 'sf_field_personal_spots_v1',
  finance: 'sf_field_finance_v1',
  restoNotes: 'sf_field_resto_notes_v1',
  modes: 'sf_field_modes_v1',
  theme: 'sf_field_theme_v1',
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

export function createDefaultFinance(dateKey: string): DailyFinance {
  return {
    dateKey,
    grossIncome: 0,
    fuelCost: 0,
    foodCost: 0,
    parkingCost: 0,
    dailyTarget: 150000,
    codCash: 0,
    codDeposit: 0,
  };
}

export function getInitialOrders(): OrderLog[] {
  return loadFromStorage<OrderLog[]>('orders', []);
}

export function getInitialPersonalSpots(): PersonalSpot[] {
  return loadFromStorage<PersonalSpot[]>('personalSpots', []);
}

export function getInitialRestoNotes(): RestoNote[] {
  return loadFromStorage<RestoNote[]>('restoNotes', []);
}

export function getInitialModes(): SavedModes {
  return loadFromStorage<SavedModes>('modes', { rainMode: false, homeMode: false });
}

export function getInitialFinance(todayDateKey: string): DailyFinance {
  const saved = loadFromStorage<DailyFinance | null>('finance', null);
  if (!saved) return createDefaultFinance(todayDateKey);
  if (saved.dateKey !== todayDateKey) {
    // Keep user's preferred daily target and COD balance when rolling to a new day
    return {
      ...createDefaultFinance(todayDateKey),
      dailyTarget: saved.dailyTarget || 150000,
      codCash: saved.codCash || 0,
      codDeposit: saved.codDeposit || 0,
    };
  }
  return saved;
}

export function getInitialDarkMode(): boolean {
  try {
    const saved = window.localStorage.getItem(KEYS.theme);
    if (saved === 'dark') return true;
    if (saved === 'light') return false;
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
  } catch {
    return false;
  }
}

export function saveDarkModePreference(isDark: boolean): void {
  try {
    window.localStorage.setItem(KEYS.theme, isDark ? 'dark' : 'light');
  } catch {
    // Ignore storage errors
  }
}

export function getCurrentPositionPassive(): Promise<GeoCoords | null> {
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
        maximumAge: 60000,
      }
    );
  });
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
