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
import { Button } from './ui/Button';
import { Card } from './ui/Card';
import { Input } from './ui/Input';
import { ProgressBar } from './ui/ProgressBar';
import { SectionHeader } from './ui/SectionHeader';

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
  const [distanceRaw, setDistanceRaw] = useState('5');
  const [fareRaw, setFareRaw] = useState('16000');
  const [parkingRaw, setParkingRaw] = useState('2000');
  const [isEditingTarget, setIsEditingTarget] = useState(false);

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
      box: 'border-accent/45 bg-accent/10 text-ink',
      label: 'text-accent',
      Icon: CheckCircle2,
    },
    standar: {
      box: 'border-warn/45 bg-warn/10 text-ink',
      label: 'text-warn',
      Icon: MinusCircle,
    },
    boncos: {
      box: 'border-danger/45 bg-danger/10 text-ink',
      label: 'text-danger',
      Icon: AlertTriangle,
    },
  }[tripEval.status];

  const StatusIcon = statusStyles.Icon;

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
      {/* Left: Pelacak Laba Bersih Harian */}
      <Card
        as="section"
        aria-labelledby="daily-profit-heading"
        padding="md"
        className="lg:col-span-6"
      >
        <SectionHeader
          headingId="daily-profit-heading"
          title="Pelacak Laba Bersih Harian"
          icon={<Wallet className="h-5 w-5" />}
          rightSlot={
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setIsEditingTarget((v) => !v)}
            >
              <Target className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
              <span>{isEditingTarget ? 'Selesai' : 'Ubah Target'}</span>
            </Button>
          }
        />

        {/* Net Profit & Target Progress Banner */}
        <Card variant="inset" padding="md" className="mt-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted">
                Total Dibawa Pulang Hari Ini
              </p>
              <p
                data-testid="net-profit-value"
                className={`font-mono-num mt-0.5 text-3xl font-bold ${
                  profit.netProfit < 0 ? 'text-danger' : 'text-ink'
                }`}
              >
                {formatRupiah(profit.netProfit)}
              </p>
            </div>

            <div className="text-right">
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted">
                Progres Target ({formatRupiah(finance.dailyTarget)})
              </p>
              <p
                data-testid="target-progress-percent"
                className="font-mono-num mt-0.5 text-lg font-extrabold text-accent"
              >
                {profit.progressPercent}%
              </p>
            </div>
          </div>

          <ProgressBar
            value={profit.progressPercent}
            max={100}
            heightClassName="h-2.5"
            label="Progres target harian"
            className="mt-3"
          />

          <p className="mt-2 text-xs font-medium text-muted">
            Laba trip:{' '}
            <span className="font-mono-num font-semibold text-ink">
              {formatRupiah(profit.tripNetProfit)}
            </span>
            {' · '}Insentif kemarin:{' '}
            <span className="font-mono-num font-semibold text-accent">
              +{formatRupiah(profit.yesterdayIncentive)}
            </span>
            {' · '}Keluar:{' '}
            <span className="font-mono-num text-ink">{formatRupiah(profit.totalExpenses)}</span>
          </p>
          <p className="mt-1 text-xs text-muted">
            {profit.remainingToTarget === 0
              ? 'Target harian tercapai! Tetap jaga keselamatan di jalan.'
              : `Kurang ${formatRupiah(profit.remainingToTarget)} lagi untuk mencapai target harian.`}
          </p>

          {isEditingTarget && (
            <div className="mt-3 border-t border-line pt-3">
              <Input
                id="daily-target-input"
                type="text"
                inputMode="numeric"
                mono
                label="Target Bersih Harian (Rp)"
                value={finance.dailyTarget === 0 ? '' : String(finance.dailyTarget)}
                onChange={(e) =>
                  onUpdateFinance({ dailyTarget: parseNumericInput(e.target.value) })
                }
                placeholder="150000"
              />
            </div>
          )}
        </Card>

        {/* Daily Income & Expense Inputs */}
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Input
            id="gross-income-input"
            type="text"
            inputMode="numeric"
            mono
            label="Pendapatan Kotor (Rp)"
            value={finance.grossIncome === 0 ? '' : String(finance.grossIncome)}
            onChange={(e) =>
              onUpdateFinance({ grossIncome: parseNumericInput(e.target.value) })
            }
            placeholder="0"
          />

          <Input
            id="fuel-cost-input"
            type="text"
            inputMode="numeric"
            mono
            label="Biaya Bensin (Rp)"
            value={finance.fuelCost === 0 ? '' : String(finance.fuelCost)}
            onChange={(e) =>
              onUpdateFinance({ fuelCost: parseNumericInput(e.target.value) })
            }
            placeholder="0"
          />

          <Input
            id="food-cost-input"
            type="text"
            inputMode="numeric"
            mono
            label="Makan / Kopi (Rp)"
            value={finance.foodCost === 0 ? '' : String(finance.foodCost)}
            onChange={(e) =>
              onUpdateFinance({ foodCost: parseNumericInput(e.target.value) })
            }
            placeholder="0"
          />

          <Input
            id="parking-cost-input"
            type="text"
            inputMode="numeric"
            mono
            label="Biaya Parkir (Rp)"
            value={finance.parkingCost === 0 ? '' : String(finance.parkingCost)}
            onChange={(e) =>
              onUpdateFinance({ parkingCost: parseNumericInput(e.target.value) })
            }
            placeholder="0"
          />
        </div>

        {/* Insentif Kemarin (Cair Hari Ini) */}
        <div className="mt-5 border-t border-line pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Coins className="h-4 w-4 text-muted" aria-hidden="true" />
              <h3 className="text-sm font-bold text-ink">
                Insentif Hari Kemarin (Cair Hari Ini)
              </h3>
            </div>
            <Button
              variant="secondary"
              size="sm"
              data-testid="toggle-incentive-calc-btn"
              onClick={() => setShowIncentiveCalc((v) => !v)}
              aria-expanded={showIncentiveCalc}
            >
              {showIncentiveCalc ? 'Tutup Hitungan' : 'Hitung dari Trip Kemarin'}
            </Button>
          </div>

          <p className="mt-1 text-xs text-muted">
            Insentif hasil kerja kemarin dibayarkan hari setelahnya (hari ini) dan otomatis masuk total uang dibawa pulang.
          </p>

          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <div className="min-w-[170px] flex-1">
              <label htmlFor="yesterday-incentive-input" className="sr-only">
                Nominal Insentif Kemarin Cair Hari Ini (Rp)
              </label>
              <Input
                id="yesterday-incentive-input"
                type="text"
                inputMode="numeric"
                mono
                value={(finance.yesterdayIncentive ?? 0) === 0 ? '' : String(finance.yesterdayIncentive)}
                onChange={(e) =>
                  onUpdateFinance({ yesterdayIncentive: parseNumericInput(e.target.value) })
                }
                placeholder="Nominal cair hari ini (Rp)"
              />
            </div>

            <div className="flex items-center gap-1.5">
              {[15000, 30000, 50000].map((preset) => (
                <Button
                  key={preset}
                  variant="secondary"
                  size="md"
                  onClick={() => onUpdateFinance({ yesterdayIncentive: preset })}
                  className="font-mono-num px-3"
                >
                  +{preset / 1000}rb
                </Button>
              ))}
            </div>
          </div>

          {showIncentiveCalc && (
            <Card
              variant="inset"
              padding="sm"
              data-testid="incentive-calculator-panel"
              className="mt-3"
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Input
                  id="yesterday-trips-input"
                  type="text"
                  inputMode="numeric"
                  mono
                  label="Jumlah Trip Selesai Kemarin"
                  value={yesterdayTripsRaw}
                  onChange={(e) => setYesterdayTripsRaw(e.target.value)}
                  placeholder="12"
                />
                <Input
                  id="yesterday-bonus-extra-input"
                  type="text"
                  inputMode="numeric"
                  mono
                  label="Bonus Ekstra / Trip Lanjutan (Rp)"
                  value={extraPerTripRaw}
                  onChange={(e) => setExtraPerTripRaw(e.target.value)}
                  placeholder="2500"
                />
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2.5">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-ink">
                    {incentiveEstimate.tierName} ·{' '}
                    <span className="font-mono-num text-accent">
                      {formatRupiah(incentiveEstimate.estimatedAmount)}
                    </span>
                  </p>
                  <p className="text-[11px] text-muted">
                    {incentiveEstimate.nextTierHint}
                  </p>
                </div>

                <Button
                  variant="secondary"
                  size="sm"
                  data-testid="apply-incentive-estimate-btn"
                  onClick={() =>
                    onUpdateFinance({ yesterdayIncentive: incentiveEstimate.estimatedAmount })
                  }
                  className="border-accent/60 text-accent"
                >
                  Pakai Estimasi Ini
                </Button>
              </div>
            </Card>
          )}
        </div>

        {/* Catatan Modal COD */}
        <div className="mt-5 border-t border-line pt-4">
          <div className="flex items-center gap-2">
            <Banknote className="h-4 w-4 text-muted" aria-hidden="true" />
            <h3 className="text-sm font-bold text-ink">
              Catatan Modal COD
            </h3>
          </div>

          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              id="cod-cash-input"
              type="text"
              inputMode="numeric"
              mono
              label="Uang Tunai Kembalian (Rp)"
              value={finance.codCash === 0 ? '' : String(finance.codCash)}
              onChange={(e) =>
                onUpdateFinance({ codCash: parseNumericInput(e.target.value) })
              }
              placeholder="100000"
            />

            <Input
              id="cod-deposit-input"
              type="text"
              inputMode="numeric"
              mono
              label="Saldo Deposit Aplikasi (Rp)"
              value={finance.codDeposit === 0 ? '' : String(finance.codDeposit)}
              onChange={(e) =>
                onUpdateFinance({ codDeposit: parseNumericInput(e.target.value) })
              }
              placeholder="50000"
            />
          </div>

          <p className="mt-2 text-xs text-muted">
            Total daya tampung COD siap jalan:{' '}
            <strong className="font-mono-num text-ink">
              {formatRupiah(finance.codCash + finance.codDeposit)}
            </strong>
          </p>
        </div>
      </Card>

      {/* Right: Kalkulator Efisiensi Trip */}
      <Card
        as="section"
        aria-labelledby="trip-calc-heading"
        padding="md"
        className="lg:col-span-6"
      >
        <SectionHeader
          headingId="trip-calc-heading"
          title="Kalkulator Efisiensi Trip (Cek Cuan / Boncos)"
          icon={<Calculator className="h-5 w-5" />}
        />

        <p className="mt-2 flex items-center gap-1.5 text-xs text-muted">
          <Fuel className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden="true" />
          <span>
            Setelan aktif: 1 liter / {settings.fuelKmPerLiter} km · BBM{' '}
            {formatRupiah(settings.fuelPricePerLiter)}/L
          </span>
        </p>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Input
            id="trip-distance-input"
            type="text"
            inputMode="decimal"
            mono
            label="Jarak Tempuh (km)"
            value={distanceRaw}
            onChange={(e) => setDistanceRaw(e.target.value)}
            placeholder="5"
          />

          <Input
            id="trip-fare-input"
            type="text"
            inputMode="numeric"
            mono
            label="Ongkir Diterima (Rp)"
            value={fareRaw}
            onChange={(e) => setFareRaw(e.target.value)}
            placeholder="16000"
          />

          <Input
            id="trip-parking-input"
            type="text"
            inputMode="numeric"
            mono
            label="Biaya Parkir (Rp)"
            value={parkingRaw}
            onChange={(e) => setParkingRaw(e.target.value)}
            placeholder="2000"
          />
        </div>

        {/* Result Indicator Card (Semantic colors strictly for data verdict) */}
        <div
          data-testid="trip-eval-result"
          data-status={tripEval.status}
          className={`mt-4 rounded-2xl border p-4 transition-colors duration-200 ${statusStyles.box}`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <StatusIcon className={`h-5 w-5 shrink-0 ${statusStyles.label}`} aria-hidden="true" />
              <span className={`text-base font-bold ${statusStyles.label}`}>
                Status: {tripEval.label}
              </span>
            </div>
            <span className="font-mono-num text-sm font-bold text-ink">
              {formatRupiah(tripEval.profitPerKm)}/km
            </span>
          </div>

          <p className="mt-1.5 text-xs leading-relaxed text-ink/90">
            {tripEval.summary}
          </p>

          <dl className="mt-3 grid grid-cols-3 gap-2 border-t border-line pt-3 text-xs">
            <div>
              <dt className="text-muted">Est. Bensin</dt>
              <dd className="font-mono-num mt-0.5 font-bold text-ink">
                {formatRupiah(tripEval.fuelCost)}
              </dd>
            </div>
            <div>
              <dt className="text-muted">Parkir</dt>
              <dd className="font-mono-num mt-0.5 font-bold text-ink">
                {formatRupiah(tripEval.parking)}
              </dd>
            </div>
            <div>
              <dt className="text-muted">Bersih Trip</dt>
              <dd className="font-mono-num mt-0.5 font-bold text-ink">
                {formatRupiah(tripEval.netProfit)}
              </dd>
            </div>
          </dl>
        </div>
      </Card>

      {/* Bottom Full-Width: Tren Pendapatan 7 Hari Terakhir */}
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
