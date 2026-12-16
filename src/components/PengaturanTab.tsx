import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  DatabaseBackup,
  Download,
  RotateCcw,
  Settings,
  Sparkles,
  Target,
  Upload,
  Wrench,
} from 'lucide-react';
import type { AppSettings } from '../types/field';
import { formatRupiah, getWibClockContext } from '../utils/fieldLogic';
import { DEFAULT_GEMINI_MODEL } from '../utils/geminiScreenshotService';
import { DEFAULT_APP_SETTINGS, sanitizeSettings } from '../utils/homeDashboardLogic';
import { getLabelDisplayName } from '../utils/labelConfig';
import { computeTargetMetrics } from '../utils/targetAndOnBidLogic';
import { Button, Card, Input, SectionHeader, Toggle } from './ui';

interface PengaturanTabProps {
  settings: AppSettings;
  lastBackupAt: number | null;
  onUpdateSettings: (next: AppSettings) => void;
  onDownloadBackup: () => void;
  onSelectRestoreFile: (file: File) => void;
  onOpenUtilitas: () => void;
  onBackHome: () => void;
  onNotify: (msg: string) => void;
}

function parseIntInput(raw: string): number {
  const digits = raw.replace(/[^0-9]/g, '');
  return digits ? Number(digits) : 0;
}

function parseDecimalInput(raw: string, fallback: number): number {
  const cleaned = raw.replace(',', '.').replace(/[^0-9.]/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export const PengaturanTab: React.FC<PengaturanTabProps> = ({
  settings,
  lastBackupAt,
  onUpdateSettings,
  onDownloadBackup,
  onSelectRestoreFile,
  onOpenUtilitas,
  onBackHome,
  onNotify,
}) => {
  const restoreInputRef = useRef<HTMLInputElement | null>(null);
  const [fuelPriceRaw, setFuelPriceRaw] = useState(String(settings.fuelPricePerLiter));
  const [kmPerLiterRaw, setKmPerLiterRaw] = useState(String(settings.fuelKmPerLiter));
  const [monthlyNetRaw, setMonthlyNetRaw] = useState(String(settings.monthlyNetTarget));
  const [workDaysRaw, setWorkDaysRaw] = useState(String(settings.workDaysPerMonth));
  const [onBidHoursRaw, setOnBidHoursRaw] = useState(String(settings.dailyOnBidHours));
  const [dailyFuelRaw, setDailyFuelRaw] = useState(String(settings.dailyFuelCost));
  const [cuanFactorRaw, setCuanFactorRaw] = useState(String(settings.cuanFactor));
  const [manualEnabled, setManualEnabled] = useState(Boolean(settings.manualThresholdsEnabled));
  const [manualStandarRaw, setManualStandarRaw] = useState(
    String(settings.manualStandarRpPerHour)
  );
  const [manualCuanRaw, setManualCuanRaw] = useState(
    String(settings.manualCuanRpPerHour)
  );
  const [incentiveRaw, setIncentiveRaw] = useState(String(settings.incentivePerPoint));
  const [defaultSingleRaw, setDefaultSingleRaw] = useState(
    String(settings.defaultSingleDurationMin)
  );
  const [defaultGabunganRaw, setDefaultGabunganRaw] = useState(
    String(settings.defaultGabunganDurationMin)
  );
  const [defaultAddonRaw, setDefaultAddonRaw] = useState(
    String(settings.defaultAddonDurationMin)
  );
  const [geminiModelRaw, setGeminiModelRaw] = useState(
    settings.geminiModel ?? DEFAULT_GEMINI_MODEL
  );

  const lastBackupText = lastBackupAt
    ? (() => {
        const ctx = getWibClockContext(new Date(lastBackupAt));
        return `${ctx.dateLabel} · ${ctx.shortTime} WIB`;
      })()
    : 'Belum pernah mencadangkan';

  const handleRestoreFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onSelectRestoreFile(file);
    }
    e.target.value = '';
  };

  useEffect(() => {
    setFuelPriceRaw(String(settings.fuelPricePerLiter));
    setKmPerLiterRaw(String(settings.fuelKmPerLiter));
    setMonthlyNetRaw(String(settings.monthlyNetTarget));
    setWorkDaysRaw(String(settings.workDaysPerMonth));
    setOnBidHoursRaw(String(settings.dailyOnBidHours));
    setDailyFuelRaw(String(settings.dailyFuelCost));
    setCuanFactorRaw(String(settings.cuanFactor));
    setManualEnabled(Boolean(settings.manualThresholdsEnabled));
    setManualStandarRaw(String(settings.manualStandarRpPerHour));
    setManualCuanRaw(String(settings.manualCuanRpPerHour));
    setIncentiveRaw(String(settings.incentivePerPoint));
    setDefaultSingleRaw(String(settings.defaultSingleDurationMin));
    setDefaultGabunganRaw(String(settings.defaultGabunganDurationMin));
    setDefaultAddonRaw(String(settings.defaultAddonDurationMin));
    setGeminiModelRaw(settings.geminiModel ?? DEFAULT_GEMINI_MODEL);
  }, [settings]);

  const previewMetrics = useMemo(() => {
    const monthlyNetTarget = parseIntInput(monthlyNetRaw);
    const workDaysPerMonth = Math.max(1, parseIntInput(workDaysRaw));
    const dailyOnBidHours = Math.max(
      0.5,
      parseDecimalInput(onBidHoursRaw, DEFAULT_APP_SETTINGS.dailyOnBidHours)
    );
    const dailyFuelCost = parseIntInput(dailyFuelRaw);
    const cuanFactor = Math.max(
      1,
      parseDecimalInput(cuanFactorRaw, DEFAULT_APP_SETTINGS.cuanFactor)
    );
    return computeTargetMetrics({
      monthlyNetTarget,
      workDaysPerMonth,
      dailyOnBidHours,
      dailyFuelCost,
      cuanFactor,
      manualThresholdsEnabled: manualEnabled,
      manualStandarRpPerHour: parseIntInput(manualStandarRaw),
      manualCuanRpPerHour: parseIntInput(manualCuanRaw),
    });
  }, [
    monthlyNetRaw,
    workDaysRaw,
    onBidHoursRaw,
    dailyFuelRaw,
    cuanFactorRaw,
    manualEnabled,
    manualStandarRaw,
    manualCuanRaw,
  ]);

  const handleToggleManual = (nextVal: boolean) => {
    setManualEnabled(nextVal);
    if (nextVal && !parseIntInput(manualStandarRaw)) {
      setManualStandarRaw(String(previewMetrics.targetRpPerHour));
      setManualCuanRaw(
        String(
          Math.round(
            previewMetrics.targetRpPerHour *
              parseDecimalInput(cuanFactorRaw, DEFAULT_APP_SETTINGS.cuanFactor)
          )
        )
      );
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const sanitized = sanitizeSettings({
      fuelPricePerLiter: parseIntInput(fuelPriceRaw),
      fuelKmPerLiter: parseIntInput(kmPerLiterRaw),
      dailyTarget: Math.max(10000, previewMetrics.dailyGrossTarget),
      monthlyNetTarget: parseIntInput(monthlyNetRaw),
      workDaysPerMonth: Math.max(1, parseIntInput(workDaysRaw)),
      dailyOnBidHours: Math.max(
        0.5,
        parseDecimalInput(onBidHoursRaw, DEFAULT_APP_SETTINGS.dailyOnBidHours)
      ),
      dailyFuelCost: parseIntInput(dailyFuelRaw),
      cuanFactor: Math.max(
        1,
        parseDecimalInput(cuanFactorRaw, DEFAULT_APP_SETTINGS.cuanFactor)
      ),
      manualThresholdsEnabled: manualEnabled,
      manualStandarRpPerHour: parseIntInput(manualStandarRaw),
      manualCuanRpPerHour: parseIntInput(manualCuanRaw),
      incentivePerPoint: parseIntInput(incentiveRaw),
      defaultSingleDurationMin: parseIntInput(defaultSingleRaw),
      defaultGabunganDurationMin: parseIntInput(defaultGabunganRaw),
      defaultAddonDurationMin: parseIntInput(defaultAddonRaw),
      geminiModel: geminiModelRaw.trim() || DEFAULT_GEMINI_MODEL,
      thresholdsV11Migrated: true,
      targetV16Migrated: true,
    });
    onUpdateSettings(sanitized);
    onNotify('Pengaturan disimpan dan langsung diterapkan ke histori & statistik.');
  };

  const handleResetDefaults = () => {
    onUpdateSettings({
      ...DEFAULT_APP_SETTINGS,
    });
    onNotify('Pengaturan BBM, target, batas label & model Gemini dikembalikan ke standar awal.');
  };

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div className="flex items-center justify-between gap-3">
        <Button variant="secondary" onClick={onBackHome}>
          <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Beranda</span>
        </Button>

        <Button variant="secondary" onClick={onOpenUtilitas}>
          <Wrench className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
          <span>Utilitas &amp; CSV</span>
        </Button>
      </div>

      <Card as="section" padding="lg" aria-labelledby="pengaturan-heading">
        <SectionHeader
          headingId="pengaturan-heading"
          eyebrow="KONFIGURASI LAPANGAN"
          title="Pengaturan BBM, Target, Grade & Gemini"
          icon={<Settings className="h-5 w-5" aria-hidden="true" />}
        />

        <form onSubmit={handleSave} className="mt-5 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              id="setting-fuel-price"
              label="Harga BBM per Liter (Rp)"
              type="text"
              inputMode="numeric"
              mono
              value={fuelPriceRaw}
              onChange={(e) => setFuelPriceRaw(e.target.value.replace(/[^0-9]/g, ''))}
              placeholder="10000"
              hint={`Default: ${formatRupiah(DEFAULT_APP_SETTINGS.fuelPricePerLiter)}`}
            />

            <Input
              id="setting-fuel-kml"
              label="Konsumsi Motor (km per liter)"
              type="text"
              inputMode="numeric"
              mono
              value={kmPerLiterRaw}
              onChange={(e) => setKmPerLiterRaw(e.target.value.replace(/[^0-9]/g, ''))}
              placeholder="40"
              hint={`Default: ${DEFAULT_APP_SETTINGS.fuelKmPerLiter} km/L`}
            />

            {/* Pengaturan Target Bulanan & Jam On-Bid */}
            <Card variant="elevated" padding="sm" className="sm:col-span-2 space-y-4">
              <div className="flex items-center gap-2">
                <Target className="h-4 w-4 text-muted" aria-hidden="true" />
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-ink">
                  PENGATURAN TARGET &amp; PACE ON-BID
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <Input
                  id="setting-monthly-net-target"
                  data-testid="setting-monthly-net-target"
                  containerClassName="sm:col-span-2"
                  label="Target Pendapatan Bersih per Bulan (Rp)"
                  type="text"
                  inputMode="numeric"
                  mono
                  value={monthlyNetRaw}
                  onChange={(e) => setMonthlyNetRaw(e.target.value.replace(/[^0-9]/g, ''))}
                  placeholder="4000000"
                  hint={`Default: ${formatRupiah(DEFAULT_APP_SETTINGS.monthlyNetTarget)}`}
                />

                <Input
                  id="setting-work-days"
                  data-testid="setting-work-days"
                  label="Hari Kerja per Bulan"
                  type="text"
                  inputMode="numeric"
                  mono
                  value={workDaysRaw}
                  onChange={(e) => setWorkDaysRaw(e.target.value.replace(/[^0-9]/g, ''))}
                  placeholder="26"
                  hint={`Default: ${DEFAULT_APP_SETTINGS.workDaysPerMonth} hari`}
                />

                <Input
                  id="setting-on-bid-hours"
                  data-testid="setting-on-bid-hours"
                  label="Jam On-Bid per Hari"
                  type="text"
                  inputMode="decimal"
                  mono
                  value={onBidHoursRaw}
                  onChange={(e) =>
                    setOnBidHoursRaw(e.target.value.replace(/[^0-9.,]/g, ''))
                  }
                  placeholder="5"
                  hint={`Default: ${DEFAULT_APP_SETTINGS.dailyOnBidHours} jam`}
                />

                <Input
                  id="setting-daily-fuel-cost"
                  data-testid="setting-daily-fuel-cost"
                  label="Bensin per Hari (Rp)"
                  type="text"
                  inputMode="numeric"
                  mono
                  value={dailyFuelRaw}
                  onChange={(e) => setDailyFuelRaw(e.target.value.replace(/[^0-9]/g, ''))}
                  placeholder="35000"
                  hint={`Default: ${formatRupiah(DEFAULT_APP_SETTINGS.dailyFuelCost)}`}
                />

                <Input
                  id="setting-cuan-factor"
                  data-testid="setting-cuan-factor"
                  label={`Faktor ${getLabelDisplayName('CUAN')}`}
                  labelClassName="text-accent"
                  type="text"
                  inputMode="decimal"
                  mono
                  value={cuanFactorRaw}
                  onChange={(e) =>
                    setCuanFactorRaw(e.target.value.replace(/[^0-9.,]/g, ''))
                  }
                  placeholder="1.25"
                  hint={`Default: ${DEFAULT_APP_SETTINGS.cuanFactor}x dari T`}
                />
              </div>

              {/* Live Derived Preview Box */}
              <Card
                variant="inset"
                padding="sm"
                data-testid="pengaturan-target-preview"
              >
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-muted">
                  HITUNGAN OTOMATIS TARGET &amp; BATAS LABEL
                </p>
                <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <div>
                    <p className="text-[10px] font-bold uppercase text-muted">
                      Target Bersih Harian
                    </p>
                    <p
                      data-testid="preview-daily-net"
                      className="font-mono-num text-sm font-extrabold text-ink"
                    >
                      {formatRupiah(previewMetrics.dailyNetTarget)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase text-muted">
                      Target Kotor Harian
                    </p>
                    <p
                      data-testid="preview-daily-gross"
                      className="font-mono-num text-sm font-extrabold text-ink"
                    >
                      {formatRupiah(previewMetrics.dailyGrossTarget)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase text-accent">
                      T (Target / Jam On-Bid)
                    </p>
                    <p
                      data-testid="preview-target-t"
                      className="font-mono-num text-base font-black text-accent"
                    >
                      {formatRupiah(previewMetrics.targetRpPerHour)}/jam
                    </p>
                  </div>
                </div>
                <div className="mt-2.5 flex flex-wrap items-center gap-3 border-t border-line pt-2.5 text-[11px]">
                  <span className="font-mono-num font-bold text-warn">
                    {getLabelDisplayName('STANDAR')}: &ge;{' '}
                    {formatRupiah(previewMetrics.standarThreshold)}/jam
                  </span>
                  <span className="font-mono-num font-bold text-accent">
                    {getLabelDisplayName('CUAN')}: &ge;{' '}
                    {formatRupiah(previewMetrics.cuanThreshold)}/jam
                  </span>
                </div>
              </Card>

              {/* Manual Threshold Toggle */}
              <Card variant="inset" padding="sm">
                <Toggle
                  testId="toggle-manual-thresholds"
                  checked={manualEnabled}
                  onChange={handleToggleManual}
                  label="Atur batas manual"
                  description="Isi batas Rp/jam sendiri jika ingin menimpa hitungan otomatis T."
                />

                {manualEnabled && (
                  <div className="mt-3 grid grid-cols-1 gap-3 border-t border-line pt-3 sm:grid-cols-2">
                    <Input
                      id="setting-manual-standar"
                      data-testid="setting-manual-standar"
                      label={`Batas ${getLabelDisplayName('STANDAR')} (Rp/jam)`}
                      labelClassName="text-warn"
                      type="text"
                      inputMode="numeric"
                      mono
                      value={manualStandarRaw}
                      onChange={(e) =>
                        setManualStandarRaw(e.target.value.replace(/[^0-9]/g, ''))
                      }
                    />
                    <Input
                      id="setting-manual-cuan"
                      data-testid="setting-manual-cuan"
                      label={`Batas ${getLabelDisplayName('CUAN')} (Rp/jam)`}
                      labelClassName="text-accent"
                      type="text"
                      inputMode="numeric"
                      mono
                      value={manualCuanRaw}
                      onChange={(e) =>
                        setManualCuanRaw(e.target.value.replace(/[^0-9]/g, ''))
                      }
                    />
                  </div>
                )}
              </Card>
            </Card>

            <Input
              id="setting-incentive-point"
              containerClassName="sm:col-span-2"
              label="Nilai Rupiah per 1 Poin Insentif (Rp)"
              type="text"
              inputMode="numeric"
              mono
              value={incentiveRaw}
              onChange={(e) => setIncentiveRaw(e.target.value.replace(/[^0-9]/g, ''))}
              placeholder="0"
              hint="Default: Rp0 (poin hanya dihitung ke pendapatan/rate jika nilai di sini lebih dari 0)."
            />

            {/* Default Durations for Nilai Order */}
            <Card variant="elevated" padding="sm" className="sm:col-span-2">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-ink">
                DURASI DEFAULT PENILAI ORDER (MENIT)
              </p>
              <p className="mt-0.5 text-[11px] text-muted">
                Dipakai saat popup tidak mencantumkan estimasi dan histori resto belum tersedia.
              </p>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <Input
                  id="setting-default-single-min"
                  data-testid="setting-default-single-min"
                  label="Order Tunggal (mnt)"
                  type="text"
                  inputMode="numeric"
                  mono
                  value={defaultSingleRaw}
                  onChange={(e) =>
                    setDefaultSingleRaw(e.target.value.replace(/[^0-9]/g, ''))
                  }
                  placeholder="25"
                  hint={`Default: ${DEFAULT_APP_SETTINGS.defaultSingleDurationMin} mnt`}
                />

                <Input
                  id="setting-default-gabungan-min"
                  data-testid="setting-default-gabungan-min"
                  label="Order Gabungan (mnt)"
                  type="text"
                  inputMode="numeric"
                  mono
                  value={defaultGabunganRaw}
                  onChange={(e) =>
                    setDefaultGabunganRaw(e.target.value.replace(/[^0-9]/g, ''))
                  }
                  placeholder="40"
                  hint={`Default: ${DEFAULT_APP_SETTINGS.defaultGabunganDurationMin} mnt`}
                />

                <Input
                  id="setting-default-addon-min"
                  data-testid="setting-default-addon-min"
                  label="Tambahan di Resto (mnt)"
                  type="text"
                  inputMode="numeric"
                  mono
                  value={defaultAddonRaw}
                  onChange={(e) =>
                    setDefaultAddonRaw(e.target.value.replace(/[^0-9]/g, ''))
                  }
                  placeholder="12"
                  hint={`Default: ${DEFAULT_APP_SETTINGS.defaultAddonDurationMin} mnt`}
                />
              </div>
            </Card>

            {/* Gemini Model Name Field */}
            <Card variant="elevated" padding="sm" className="sm:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="setting-gemini-model"
                  className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-ink"
                >
                  <Sparkles className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
                  <span>Nama Model Gemini</span>
                </label>
                <button
                  type="button"
                  onClick={() => setGeminiModelRaw(DEFAULT_GEMINI_MODEL)}
                  className="text-[11px] font-bold text-muted underline-offset-2 transition hover:text-accent hover:underline"
                >
                  Pakai default ({DEFAULT_GEMINI_MODEL})
                </button>
              </div>
              <Input
                id="setting-gemini-model"
                data-testid="setting-gemini-model"
                containerClassName="mt-2"
                type="text"
                mono
                value={geminiModelRaw}
                onChange={(e) => setGeminiModelRaw(e.target.value)}
                placeholder={DEFAULT_GEMINI_MODEL}
                autoComplete="off"
                spellCheck={false}
              />
              <p className="mt-2 text-[11px] leading-relaxed text-muted">
                Dipakai oleh server untuk Impor Screenshot, Nilai Order, dan Chat Asisten. Default:{' '}
                <span className="font-mono-num text-ink">{DEFAULT_GEMINI_MODEL}</span>.
              </p>
            </Card>
          </div>

          <div className="flex flex-col gap-2.5 pt-2 sm:flex-row">
            <Button
              type="submit"
              variant="primary"
              size="lg"
              data-testid="save-settings-btn"
              className="flex-1"
            >
              <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Simpan Pengaturan</span>
            </Button>

            <Button
              type="button"
              variant="secondary"
              size="lg"
              onClick={handleResetDefaults}
            >
              <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Reset Default</span>
            </Button>
          </div>
        </form>
      </Card>

      {/* Cadangkan & Pulihkan */}
      <Card
        as="section"
        padding="lg"
        aria-labelledby="backup-restore-heading"
        data-testid="settings-backup-section"
      >
        <SectionHeader
          headingId="backup-restore-heading"
          eyebrow="KEAMANAN DATA LOKAL"
          title="Cadangkan & Pulihkan"
          subtitle="Unduh seluruh order lama, trip, penilaian popup, dan pengaturan ke satu file JSON untuk cadangan antar-perangkat."
          icon={<DatabaseBackup className="h-5 w-5" aria-hidden="true" />}
        />

        <Card variant="inset" padding="sm" className="mt-3 text-xs">
          <span className="text-[10px] font-bold uppercase tracking-wider text-muted">
            Cadangan Terakhir:{' '}
          </span>
          <span data-testid="last-backup-label" className="font-semibold text-ink">
            {lastBackupText}
          </span>
        </Card>

        <input
          ref={restoreInputRef}
          type="file"
          accept=".json,application/json"
          data-testid="backup-file-input"
          onChange={handleRestoreFileChange}
          className="sr-only"
          aria-label="Pilih file JSON cadangan aplikasi"
        />

        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <Button
            variant="secondary"
            size="lg"
            data-testid="backup-download-btn"
            onClick={onDownloadBackup}
          >
            <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Cadangkan</span>
          </Button>

          <Button
            variant="secondary"
            size="lg"
            data-testid="backup-restore-btn"
            onClick={() => restoreInputRef.current?.click()}
          >
            <Upload className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Pulihkan</span>
          </Button>
        </div>
      </Card>
    </div>
  );
};
