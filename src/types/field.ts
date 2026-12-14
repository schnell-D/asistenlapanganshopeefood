export type TimePhase = 'Pagi' | 'Siang' | 'Sore' | 'Malam';
export type DayType = 'Weekday' | 'Weekend';
export type DatePhase = 'Tanggal Muda / Promo' | 'Tanggal Tua';
export type ServiceType = 'Food' | 'SPX';
export type SpotTag = 'Food Ramai' | 'SPX Cepat' | 'Parkir Aman' | 'Berteduh';
export type OrderQualityLabel = 'EMAS' | 'BAGUS' | 'SAMPAH';
export type TripSource = 'rincian' | 'riwayat';
export type TabId =
  | 'beranda'
  | 'radar'
  | 'pola'
  | 'dompet'
  | 'histori'
  | 'statistik'
  | 'pengaturan'
  | 'utilitas';

export interface AppSettings {
  fuelPricePerLiter: number;
  fuelKmPerLiter: number;
  dailyTarget: number;
  bagusRpPerHour: number;
  emasRpPerHour: number;
  incentivePerPoint: number;
  geminiApiKey?: string;
  thresholdsV11Migrated?: boolean;
}

export interface TripOrderItem {
  noPesanan: string;
  resto: string;
}

export interface TripDurationBreakdown {
  menujuResto: number;
  tunggu: number;
  antar: number;
  total: number;
}

export interface GeoCoords {
  lat: number;
  lng: number;
  accuracy?: number;
  updatedAt?: number;
}

export type AccuracyTier = 'Tinggi' | 'Sedang' | 'Rendah';
export type HotnessLevel = 'Sangat Ramai' | 'Ramai' | 'Sedang';

export interface RealtimeHourContext {
  hour: number;
  minute: number;
  hourKey: string;
  currentHourLabel: string;
  currentTimeLabel: string;
  periodLabel: string;
}

export interface SpotHotspotStatus {
  spot: Spot;
  rank: number;
  hotnessScore: number;
  hotnessLevel: HotnessLevel;
  accuracyPercent: number;
  accuracyTier: AccuracyTier;
  isActiveNow: boolean;
  activeHourWindowLabel: string;
  recentOrdersIn90m: number;
  validatedOrdersInSlot: number;
  nearbyOrdersTotal: number;
  distanceKm: number | null;
  etaMinutes: number | null;
  reason: string;
}

export interface Spot {
  id: string;
  name: string;
  area: string;
  corridorLabel: string;
  corridorOrder: number;
  description: string;
  lat: number;
  lng: number;
  activePhases: TimePhase[];
  peakTwoHourSlots: number[];
  rainSafe: boolean;
  rainBusy: boolean;
  shelterNote: string;
  serviceFocus: ServiceType[];
  promoBoost: boolean;
}

export interface PersonalSpot {
  id: string;
  name: string;
  tags: SpotTag[];
  lat: number | null;
  lng: number | null;
  createdAt: string;
}

export interface OrderLog {
  id: string;
  service: ServiceType;
  timestamp: number;
  lat: number | null;
  lng: number | null;
  // Extended Trip fields (Tahap 1 & Tahap 2)
  tanggal?: string;
  resto?: string;
  area?: string;
  tarif?: number;
  poin?: number;
  cod?: boolean;
  jamDiterima?: string;
  jamTiba?: string;
  jamDiambil?: string;
  jamSelesai?: string;
  durasiMenit?: number;
  rpPerJam?: number;
  label?: OrderQualityLabel | null;
  orders?: TripOrderItem[];
  gabungan?: boolean;
  biayaPengantaran?: number;
  tip?: number;
  total?: number;
  tagihTunai?: number;
  durasi?: TripDurationBreakdown;
  sumber?: TripSource;
  lengkap?: boolean;
}

export interface StructuredOrderLog extends OrderLog {
  tanggal: string;
  resto: string;
  area: string;
  tarif: number;
  poin: number;
  cod: boolean;
  jamDiterima: string;
  jamTiba: string;
  jamDiambil: string;
  jamSelesai: string;
  durasiMenit: number;
  rpPerJam: number;
  label: OrderQualityLabel | null;
  orders: TripOrderItem[];
  gabungan: boolean;
  biayaPengantaran: number;
  tip: number;
  total: number;
  tagihTunai: number;
  durasi: TripDurationBreakdown;
  sumber: TripSource;
  lengkap: boolean;
}

export type Trip = StructuredOrderLog;

export interface DailyFinance {
  dateKey: string;
  grossIncome: number;
  yesterdayIncentive?: number;
  fuelCost: number;
  foodCost: number;
  parkingCost: number;
  dailyTarget: number;
  codCash: number;
  codDeposit: number;
}

export interface DailyFinanceHistoryEntry {
  dateKey: string;
  grossIncome: number;
  yesterdayIncentive?: number;
  totalExpenses: number;
  netProfit: number;
  dailyTarget: number;
}

export interface RestoNote {
  id: string;
  name: string;
  status: 'fast' | 'slow';
  reason: string;
  createdAt: string;
}

export interface TripEvalInput {
  distanceKm: number;
  fare: number;
  parking: number;
  fuelKmPerLiter?: number;
  fuelPricePerLiter?: number;
}

export interface TripEvalResult {
  distanceKm: number;
  fare: number;
  parking: number;
  fuelCost: number;
  netProfit: number;
  profitPerKm: number;
  status: 'cuan' | 'standar' | 'boncos';
  label: string;
  summary: string;
}

export interface WibClockContext {
  timeString: string;
  shortTime: string;
  dateLabel: string;
  dateKey: string;
  hour: number;
  dayOfMonth: number;
  timePhase: TimePhase;
  dayType: DayType;
  datePhase: DatePhase;
}
