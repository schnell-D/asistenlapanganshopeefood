export type TimePhase = 'Pagi' | 'Siang' | 'Sore' | 'Malam';
export type DayType = 'Weekday' | 'Weekend';
export type DatePhase = 'Tanggal Muda / Promo' | 'Tanggal Tua';
export type ServiceType = 'Food' | 'SPX';
export type SpotTag = 'Food Ramai' | 'SPX Cepat' | 'Parkir Aman' | 'Berteduh';
export type TabId = 'radar' | 'pola' | 'dompet' | 'utilitas';

export interface GeoCoords {
  lat: number;
  lng: number;
  accuracy?: number;
  updatedAt?: number;
}

export type AccuracyTier = 'Tinggi' | 'Sedang' | 'Rendah';
export type HotnessLevel = 'Sangat Ramai' | 'Ramai' | 'Sedang';

export interface TwoHourSlotInfo {
  slotIndex: number;
  slotKey: string;
  startHour: number;
  endHour: number;
  slotLabel: string;
  lastUpdatedLabel: string;
  secondsUntilNextUpdate: number;
  countdownLabel: string;
}

export interface SpotHotspotStatus {
  spot: Spot;
  rank: number;
  hotnessScore: number;
  hotnessLevel: HotnessLevel;
  accuracyPercent: number;
  accuracyTier: AccuracyTier;
  isPeakTwoHour: boolean;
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
}

export interface DailyFinance {
  dateKey: string;
  grossIncome: number;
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
