import React, { useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  Calculator,
  CheckCircle2,
  Coins,
  Fuel,
  MinusCircle,
  Target,
  Wallet,
} from 'lucide-react';
import type { AppSettings, DailyFinance, DailyFinanceHistoryEntry } from '../types/field';
import {
  calculateDailyNetProfit,
  estimateYesterdayIncentiveFromTrips,
  evaluateTripEfficiency,
  formatRupiah,
} from '../utils/fieldLogic';
import { DEFAULT_APP_SETTINGS } from '../utils/homeDashboardLogic';
import { WeeklyIncomeChartCard } from './WeeklyIncomeChartCard';

interface DompetBbmTabProps {
  finance: DailyFinance;
  financeHistory: DailyFinanceHistoryEntry[];
  settings?: AppSettings;
  onUpdateFinance: (patch: Partial<DailyFinance>) => void;
}

function parseNumericInput(raw: string): number {
  const digits = raw.replace(/[^0-9]/g, '');
  return digits ? Number(digits) : 0;
}

function parseDecimalInput(raw: string): number {
  const normalized = raw.replace(',', '.').replace(/[^0-9.]/g, '');
  const val = parseFloat(normalized);
  return Number.isFinite(val) ? val : 0;
}

export const DompetBbmTab: React.FC<DompetBbmTabProps> = ({
  finance,
  financeHistory,
  settings = DEFAULT_APP_SETTINGS,
  onUpdateFinance,
}) => {
  // Trip Efficiency Calculator State
  const [distanceRaw, setDistanceRaw] = useState('5');
  const [fareRaw, setFareRaw] = useState('16000');
  const [parkingRaw, setParkingRaw] = useState('2000');
  const [isEditingTarget, setIsEditingTarget] = useState(false);

  // Yesterday Incentive Estimator State
  const [showIncentiveCalc, setShowIncentiveCalc] = useState(false);
  const [yesterdayTripsRaw, setYesterdayTripsRaw] = useState('12');
  const [extraPerTripRaw, setExtraPerTripRaw] = useState('2500');

  const profit = calculateDailyNetProfit(finance);
  const incentiveEstimate = estimateYesterdayIncentiveFromTrips(
    parseNumericInput(yesterdayTripsRaw),
    parseNumericInput(extraPerTripRaw)
  );
  const tripEval = evaluateTripEfficiency({
    distanceKm: parseDecimalInput(distanceRaw),
    fare: parseNumericInput(fareRaw),
    parking: parseNumericInput(parkingRaw),
    fuelKmPerLiter: settings.fuelKmPerLiter,
    fuelPricePerLiter: settings.fuelPricePerLiter,
  });

  const statusStyles = {
    cuan: {
      box: 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-100',
      label: 'text-emerald-700 dark:text-emerald-300',
      Icon: CheckCircle2,
    },
    standar: {
      box: 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-100',
      label: 'text-amber-700 dark:text-amber-300',
      Icon: MinusCircle,
    },
    boncos: {
      box: 'border-red-300 bg-red-50 text-red-900 dark:border-red-800 dark:bg-red-950/50 dark:text-red-100',
      label: 'text-red-700 dark:text-red-300',
      Icon: AlertTriangle,
    },
  }[tripEval.status];

  const StatusIcon = statusStyles.Icon;

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
      {/* Left: Pelacak Laba Bersih Harian */}
      <section
        aria-labelledby="daily-profit-heading"
        className="rounded-3xl border border-slate-200 bg-white p-4 shadow-xs dark:border-white/[0.08] dark:bg-[#1A1A1A] sm:p-5 lg:col-span-6"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Wallet className="h-5 w-5 text-[#EE4D2D] dark:text-[#C6FF4A]" aria-hidden="true" />
            <h2
              id="daily-profit-heading"
              className="text-base font-bold text-slate-900 dark:text-white"
            >
              Pelacak Laba Bersih Harian
            </h2>
          </div>

          <button
            type="button"
            onClick={() => setIsEditingTarget((v) => !v)}
            className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-white/15 dark:bg-[#111111] dark:text-zinc-200 dark:hover:bg-white/10"
          >
            <Target className="h-3.5 w-3.5 text-[#EE4D2D] dark:text-[#C6FF4A]" aria-hidden="true" />
            <span>{isEditingTarget ? 'Selesai' : 'Ubah Target'}</span>
          </button>
        </div>

        {/* Net Profit & Target Progress Banner */}
        <div className="mt-4 rounded-2xl bg-slate-100/80 p-4 dark:bg-[#111111]">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                Total Dibawa Pulang Hari Ini
              </p>
              <p
                data-testid="net-profit-value"
                className={`font-mono-num mt-0.5 text-3xl font-bold ${
                  profit.netProfit < 0
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-slate-900 dark:text-white'
                }`}
              >
                {formatRupiah(profit.netProfit)}
              </p>
            </div>

            <div className="text-right">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                Progres Target ({formatRupiah(finance.dailyTarget)})
              </p>
              <p
                data-testid="target-progress-percent"
                className="font-mono-num mt-0.5 text-lg font-extrabold text-[#EE4D2D] dark:text-[#C6FF4A]"
              >
                {profit.progressPercent}%
              </p>
            </div>
          </div>

          <div
            aria-hidden="true"
            className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-white/10"
          >
            <div
              className="h-full rounded-full bg-[#EE4D2D] transition-all duration-300 dark:bg-[#C6FF4A]"
              style={{ width: `${profit.progressPercent}%` }}
            />
          </div>

          <p className="mt-2 text-xs font-medium text-slate-600 dark:text-zinc-400">
            Laba trip: <span className="font-mono-num font-semibold text-slate-800 dark:text-zinc-200">{formatRupiah(profit.tripNetProfit)}</span>
            {' · '}Insentif kemarin:{' '}
            <span className="font-mono-num font-semibold text-emerald-700 dark:text-emerald-400">
              +{formatRupiah(profit.yesterdayIncentive)}
            </span>
            {' · '}Keluar: <span className="font-mono-num">{formatRupiah(profit.totalExpenses)}</span>
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
            {profit.remainingToTarget === 0
              ? 'Target harian tercapai! Tetap jaga keselamatan di jalan.'
              : `Kurang ${formatRupiah(profit.remainingToTarget)} lagi untuk mencapai target harian.`}
          </p>

          {isEditingTarget && (
            <div className="mt-3 border-t border-slate-200 pt-3 dark:border-zinc-800">
              <label
                htmlFor="daily-target-input"
                className="block text-xs font-semibold text-slate-700 dark:text-zinc-300"
              >
                Target Bersih Harian (Rp)
              </label>
              <input
                id="daily-target-input"
                type="text"
                inputMode="numeric"
                value={finance.dailyTarget === 0 ? '' : String(finance.dailyTarget)}
                onChange={(e) =>
                  onUpdateFinance({ dailyTarget: parseNumericInput(e.target.value) })
                }
                placeholder="150000"
                className="font-mono-num mt-1.5 min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base font-semibold text-slate-900 focus:border-[#EE4D2D] focus:outline-none focus:ring-2 focus:ring-[#EE4D2D]/20 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
              />
            </div>
          )}
        </div>

        {/* Daily Income & Expense Inputs */}
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="gross-income-input"
              className="block text-xs font-semibold text-slate-700 dark:text-zinc-300"
            >
              Pendapatan Kotor (Rp)
            </label>
            <input
              id="gross-income-input"
              type="text"
              inputMode="numeric"
              value={finance.grossIncome === 0 ? '' : String(finance.grossIncome)}
              onChange={(e) =>
                onUpdateFinance({ grossIncome: parseNumericInput(e.target.value) })
              }
              placeholder="0"
              className="font-mono-num mt-1.5 min-h-[46px] w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-base font-semibold text-slate-900 placeholder:text-slate-400 focus:border-[#EE4D2D] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#EE4D2D]/20 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
          </div>

          <div>
            <label
              htmlFor="fuel-cost-input"
              className="block text-xs font-semibold text-slate-700 dark:text-zinc-300"
            >
              Biaya Bensin (Rp)
            </label>
            <input
              id="fuel-cost-input"
              type="text"
              inputMode="numeric"
              value={finance.fuelCost === 0 ? '' : String(finance.fuelCost)}
              onChange={(e) =>
                onUpdateFinance({ fuelCost: parseNumericInput(e.target.value) })
              }
              placeholder="0"
              className="font-mono-num mt-1.5 min-h-[46px] w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-base font-semibold text-slate-900 placeholder:text-slate-400 focus:border-[#EE4D2D] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#EE4D2D]/20 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
          </div>

          <div>
            <label
              htmlFor="food-cost-input"
              className="block text-xs font-semibold text-slate-700 dark:text-zinc-300"
            >
              Makan / Kopi (Rp)
            </label>
            <input
              id="food-cost-input"
              type="text"
              inputMode="numeric"
              value={finance.foodCost === 0 ? '' : String(finance.foodCost)}
              onChange={(e) =>
                onUpdateFinance({ foodCost: parseNumericInput(e.target.value) })
              }
              placeholder="0"
              className="font-mono-num mt-1.5 min-h-[46px] w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-base font-semibold text-slate-900 placeholder:text-slate-400 focus:border-[#EE4D2D] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#EE4D2D]/20 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
          </div>

          <div>
            <label
              htmlFor="parking-cost-input"
              className="block text-xs font-semibold text-slate-700 dark:text-zinc-300"
            >
              Biaya Parkir (Rp)
            </label>
            <input
              id="parking-cost-input"
              type="text"
              inputMode="numeric"
              value={finance.parkingCost === 0 ? '' : String(finance.parkingCost)}
              onChange={(e) =>
                onUpdateFinance({ parkingCost: parseNumericInput(e.target.value) })
              }
              placeholder="0"
              className="font-mono-num mt-1.5 min-h-[46px] w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-base font-semibold text-slate-900 placeholder:text-slate-400 focus:border-[#EE4D2D] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#EE4D2D]/20 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
          </div>
        </div>

        {/* Insentif Kemarin (Cair Hari Ini) */}
        <div className="mt-5 border-t border-slate-100 pt-4 dark:border-zinc-800">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Coins className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-zinc-100">
                Insentif Hari Kemarin (Cair Hari Ini)
              </h3>
            </div>
            <button
              type="button"
              data-testid="toggle-incentive-calc-btn"
              onClick={() => setShowIncentiveCalc((v) => !v)}
              aria-expanded={showIncentiveCalc}
              className="inline-flex min-h-[34px] items-center rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              {showIncentiveCalc ? 'Tutup Hitungan' : 'Hitung dari Trip Kemarin'}
            </button>
          </div>

          <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
            Insentif hasil kerja kemarin dibayarkan hari setelahnya (hari ini) dan otomatis masuk total uang dibawa pulang.
          </p>

          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <div className="min-w-[170px] flex-1">
              <label htmlFor="yesterday-incentive-input" className="sr-only">
                Nominal Insentif Kemarin Cair Hari Ini (Rp)
              </label>
              <input
                id="yesterday-incentive-input"
                type="text"
                inputMode="numeric"
                value={(finance.yesterdayIncentive ?? 0) === 0 ? '' : String(finance.yesterdayIncentive)}
                onChange={(e) =>
                  onUpdateFinance({ yesterdayIncentive: parseNumericInput(e.target.value) })
                }
                placeholder="Nominal cair hari ini (Rp)"
                className="font-mono-num min-h-[46px] w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-base font-semibold text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </div>

            <div className="flex items-center gap-1.5">
              {[15000, 30000, 50000].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => onUpdateFinance({ yesterdayIncentive: preset })}
                  className="font-mono-num min-h-[46px] rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-100 active:scale-[0.97] dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
                >
                  +{preset / 1000}rb
                </button>
              ))}
            </div>
          </div>

          {showIncentiveCalc && (
            <div
              data-testid="incentive-calculator-panel"
              className="mt-3 rounded-xl bg-slate-100/80 p-3.5 dark:bg-zinc-800/60"
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="yesterday-trips-input"
                    className="block text-xs font-semibold text-slate-700 dark:text-zinc-300"
                  >
                    Jumlah Trip Selesai Kemarin
                  </label>
                  <input
                    id="yesterday-trips-input"
                    type="text"
                    inputMode="numeric"
                    value={yesterdayTripsRaw}
                    onChange={(e) => setYesterdayTripsRaw(e.target.value)}
                    placeholder="12"
                    className="font-mono-num mt-1 min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                  />
                </div>
                <div>
                  <label
                    htmlFor="yesterday-bonus-extra-input"
                    className="block text-xs font-semibold text-slate-700 dark:text-zinc-300"
                  >
                    Bonus Ekstra / Trip Lanjutan (Rp)
                  </label>
                  <input
                    id="yesterday-bonus-extra-input"
                    type="text"
                    inputMode="numeric"
                    value={extraPerTripRaw}
                    onChange={(e) => setExtraPerTripRaw(e.target.value)}
                    placeholder="2500"
                    className="font-mono-num mt-1 min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                  />
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-2.5 dark:border-zinc-700">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 dark:text-zinc-100">
                    {incentiveEstimate.tierName} ·{' '}
                    <span className="font-mono-num text-emerald-700 dark:text-emerald-400">
                      {formatRupiah(incentiveEstimate.estimatedAmount)}
                    </span>
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    {incentiveEstimate.nextTierHint}
                  </p>
                </div>

                <button
                  type="button"
                  data-testid="apply-incentive-estimate-btn"
                  onClick={() =>
                    onUpdateFinance({ yesterdayIncentive: incentiveEstimate.estimatedAmount })
                  }
                  className="inline-flex min-h-[38px] items-center rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-emerald-700 active:scale-[0.98]"
                >
                  Pakai Estimasi Ini
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Catatan Modal COD */}
        <div className="mt-5 border-t border-slate-100 pt-4 dark:border-zinc-800">
          <div className="flex items-center gap-2">
            <Banknote className="h-4 w-4 text-[#EE4D2D]" aria-hidden="true" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-zinc-100">
              Catatan Modal COD
            </h3>
          </div>

          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="cod-cash-input"
                className="block text-xs font-semibold text-slate-700 dark:text-zinc-300"
              >
                Uang Tunai Kembalian (Rp)
              </label>
              <input
                id="cod-cash-input"
                type="text"
                inputMode="numeric"
                value={finance.codCash === 0 ? '' : String(finance.codCash)}
                onChange={(e) =>
                  onUpdateFinance({ codCash: parseNumericInput(e.target.value) })
                }
                placeholder="100000"
                className="font-mono-num mt-1.5 min-h-[46px] w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-base font-semibold text-slate-900 placeholder:text-slate-400 focus:border-[#EE4D2D] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#EE4D2D]/20 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </div>

            <div>
              <label
                htmlFor="cod-deposit-input"
                className="block text-xs font-semibold text-slate-700 dark:text-zinc-300"
              >
                Saldo Deposit Aplikasi (Rp)
              </label>
              <input
                id="cod-deposit-input"
                type="text"
                inputMode="numeric"
                value={finance.codDeposit === 0 ? '' : String(finance.codDeposit)}
                onChange={(e) =>
                  onUpdateFinance({ codDeposit: parseNumericInput(e.target.value) })
                }
                placeholder="50000"
                className="font-mono-num mt-1.5 min-h-[46px] w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-base font-semibold text-slate-900 placeholder:text-slate-400 focus:border-[#EE4D2D] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#EE4D2D]/20 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </div>
          </div>

          <p className="mt-2 text-xs text-slate-500 dark:text-zinc-400">
            Total daya tampung COD siap jalan:{' '}
            <strong className="font-mono-num text-slate-800 dark:text-zinc-200">
              {formatRupiah(finance.codCash + finance.codDeposit)}
            </strong>
          </p>
        </div>
      </section>

      {/* Right: Kalkulator Efisiensi Trip */}
      <section
        aria-labelledby="trip-calc-heading"
        className="rounded-3xl border border-slate-200 bg-white p-4 shadow-xs dark:border-white/[0.08] dark:bg-[#1A1A1A] sm:p-5 lg:col-span-6"
      >
        <div className="flex items-center gap-2">
          <Calculator className="h-5 w-5 text-[#EE4D2D] dark:text-[#C6FF4A]" aria-hidden="true" />
          <h2
            id="trip-calc-heading"
            className="text-base font-bold text-slate-900 dark:text-white"
          >
            Kalkulator Efisiensi Trip (Cek Cuan / Boncos)
          </h2>
        </div>

        <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500 dark:text-zinc-400">
          <Fuel className="h-3.5 w-3.5 shrink-0 text-[#C6FF4A]" aria-hidden="true" />
          <span>
            Setelan aktif: 1 liter / {settings.fuelKmPerLiter} km · BBM{' '}
            {formatRupiah(settings.fuelPricePerLiter)}/L
          </span>
        </p>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label
              htmlFor="trip-distance-input"
              className="block text-xs font-semibold text-slate-700 dark:text-zinc-300"
            >
              Jarak Tempuh (km)
            </label>
            <input
              id="trip-distance-input"
              type="text"
              inputMode="decimal"
              value={distanceRaw}
              onChange={(e) => setDistanceRaw(e.target.value)}
              placeholder="5"
              className="font-mono-num mt-1.5 min-h-[46px] w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-base font-semibold text-slate-900 focus:border-[#EE4D2D] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#EE4D2D]/20 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
          </div>

          <div>
            <label
              htmlFor="trip-fare-input"
              className="block text-xs font-semibold text-slate-700 dark:text-zinc-300"
            >
              Ongkir Diterima (Rp)
            </label>
            <input
              id="trip-fare-input"
              type="text"
              inputMode="numeric"
              value={fareRaw}
              onChange={(e) => setFareRaw(e.target.value)}
              placeholder="16000"
              className="font-mono-num mt-1.5 min-h-[46px] w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-base font-semibold text-slate-900 focus:border-[#EE4D2D] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#EE4D2D]/20 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
          </div>

          <div>
            <label
              htmlFor="trip-parking-input"
              className="block text-xs font-semibold text-slate-700 dark:text-zinc-300"
            >
              Biaya Parkir (Rp)
            </label>
            <input
              id="trip-parking-input"
              type="text"
              inputMode="numeric"
              value={parkingRaw}
              onChange={(e) => setParkingRaw(e.target.value)}
              placeholder="2000"
              className="font-mono-num mt-1.5 min-h-[46px] w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-base font-semibold text-slate-900 focus:border-[#EE4D2D] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#EE4D2D]/20 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
          </div>
        </div>

        {/* Result Indicator Card */}
        <div
          data-testid="trip-eval-result"
          data-status={tripEval.status}
          className={`mt-4 rounded-xl border p-4 transition-colors duration-200 ${statusStyles.box}`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <StatusIcon className={`h-5 w-5 shrink-0 ${statusStyles.label}`} aria-hidden="true" />
              <span className={`text-base font-bold ${statusStyles.label}`}>
                Status: {tripEval.label}
              </span>
            </div>
            <span className="font-mono-num text-sm font-bold">
              {formatRupiah(tripEval.profitPerKm)}/km
            </span>
          </div>

          <p className="mt-1.5 text-xs leading-relaxed opacity-90">
            {tripEval.summary}
          </p>

          <dl className="mt-3 grid grid-cols-3 gap-2 border-t border-current/15 pt-3 text-xs">
            <div>
              <dt className="opacity-75">Est. Bensin</dt>
              <dd className="font-mono-num mt-0.5 font-bold">
                {formatRupiah(tripEval.fuelCost)}
              </dd>
            </div>
            <div>
              <dt className="opacity-75">Parkir</dt>
              <dd className="font-mono-num mt-0.5 font-bold">
                {formatRupiah(tripEval.parking)}
              </dd>
            </div>
            <div>
              <dt className="opacity-75">Bersih Trip</dt>
              <dd className="font-mono-num mt-0.5 font-bold">
                {formatRupiah(tripEval.netProfit)}
              </dd>
            </div>
          </dl>
        </div>
      </section>

      {/* Bottom Full-Width: Tren Pendapatan 7 Hari Terakhir (D3.js) */}
      <div className="lg:col-span-12">
        <WeeklyIncomeChartCard
          todayDateKey={finance.dateKey}
          currentFinance={finance}
          historyEntries={financeHistory}
        />
      </div>
    </div>
  );
};
