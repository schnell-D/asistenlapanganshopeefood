import React, { useEffect, useState } from 'react';
import { ArrowLeft, Check, Eye, EyeOff, KeyRound, RotateCcw, Settings, Wrench } from 'lucide-react';
import type { AppSettings } from '../types/field';
import { formatRupiah } from '../utils/fieldLogic';
import { hasEnvGeminiApiKey } from '../utils/geminiScreenshotService';
import { DEFAULT_APP_SETTINGS, sanitizeSettings } from '../utils/homeDashboardLogic';

interface PengaturanTabProps {
  settings: AppSettings;
  onUpdateSettings: (next: AppSettings) => void;
  onOpenUtilitas: () => void;
  onBackHome: () => void;
  onNotify: (msg: string) => void;
}

function parseIntInput(raw: string): number {
  const digits = raw.replace(/[^0-9]/g, '');
  return digits ? Number(digits) : 0;
}

export const PengaturanTab: React.FC<PengaturanTabProps> = ({
  settings,
  onUpdateSettings,
  onOpenUtilitas,
  onBackHome,
  onNotify,
}) => {
  const [fuelPriceRaw, setFuelPriceRaw] = useState(String(settings.fuelPricePerLiter));
  const [kmPerLiterRaw, setKmPerLiterRaw] = useState(String(settings.fuelKmPerLiter));
  const [dailyTargetRaw, setDailyTargetRaw] = useState(String(settings.dailyTarget));
  const [bagusRaw, setBagusRaw] = useState(String(settings.bagusRpPerHour));
  const [emasRaw, setEmasRaw] = useState(String(settings.emasRpPerHour));
  const [incentiveRaw, setIncentiveRaw] = useState(String(settings.incentivePerPoint));
  const [geminiApiKeyRaw, setGeminiApiKeyRaw] = useState(settings.geminiApiKey ?? '');
  const [showApiKey, setShowApiKey] = useState(false);

  const envHasKey = hasEnvGeminiApiKey();

  useEffect(() => {
    setFuelPriceRaw(String(settings.fuelPricePerLiter));
    setKmPerLiterRaw(String(settings.fuelKmPerLiter));
    setDailyTargetRaw(String(settings.dailyTarget));
    setBagusRaw(String(settings.bagusRpPerHour));
    setEmasRaw(String(settings.emasRpPerHour));
    setIncentiveRaw(String(settings.incentivePerPoint));
    setGeminiApiKeyRaw(settings.geminiApiKey ?? '');
  }, [settings]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const sanitized = sanitizeSettings({
      fuelPricePerLiter: parseIntInput(fuelPriceRaw),
      fuelKmPerLiter: parseIntInput(kmPerLiterRaw),
      dailyTarget: parseIntInput(dailyTargetRaw),
      bagusRpPerHour: parseIntInput(bagusRaw),
      emasRpPerHour: parseIntInput(emasRaw),
      incentivePerPoint: parseIntInput(incentiveRaw),
      geminiApiKey: geminiApiKeyRaw.trim(),
      thresholdsV11Migrated: true,
    });
    onUpdateSettings(sanitized);
    onNotify('Pengaturan disimpan dan langsung diterapkan.');
  };

  const handleResetDefaults = () => {
    onUpdateSettings({
      ...DEFAULT_APP_SETTINGS,
      geminiApiKey: geminiApiKeyRaw.trim(),
    });
    onNotify('Pengaturan BBM, target & grade dikembalikan ke standar awal.');
  };

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl border border-white/10 bg-[#1A1A1A] px-4 py-2 text-xs font-extrabold uppercase tracking-wider text-white transition hover:bg-white/10"
        >
          <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Beranda</span>
        </button>

        <button
          type="button"
          onClick={onOpenUtilitas}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl border border-white/10 bg-[#1A1A1A] px-4 py-2 text-xs font-bold uppercase tracking-wider text-zinc-300 transition hover:border-[#C6FF4A]/50 hover:text-white"
        >
          <Wrench className="h-4 w-4 shrink-0 text-[#C6FF4A]" aria-hidden="true" />
          <span>Utilitas &amp; CSV</span>
        </button>
      </div>

      <section
        aria-labelledby="pengaturan-heading"
        className="rounded-3xl border border-white/[0.08] bg-[#1A1A1A] p-5 sm:p-6"
      >
        <div className="flex items-center gap-3">
          <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#C6FF4A] text-[#111111]">
            <Settings className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-widest text-[#C6FF4A]">
              KONFIGURASI LAPANGAN
            </p>
            <h2
              id="pengaturan-heading"
              className="font-display text-lg font-extrabold text-white"
            >
              Pengaturan BBM, Target, Grade &amp; Gemini
            </h2>
          </div>
        </div>

        <form onSubmit={handleSave} className="mt-5 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="setting-fuel-price"
                className="block text-[11px] font-bold uppercase tracking-wider text-zinc-400"
              >
                Harga BBM per Liter (Rp)
              </label>
              <input
                id="setting-fuel-price"
                type="text"
                inputMode="numeric"
                value={fuelPriceRaw}
                onChange={(e) => setFuelPriceRaw(e.target.value.replace(/[^0-9]/g, ''))}
                placeholder="10000"
                className="font-mono-num mt-1.5 min-h-[48px] w-full rounded-2xl border border-white/10 bg-[#111111] px-4 py-3 text-base font-bold text-white focus:border-[#C6FF4A] focus:outline-none"
              />
              <p className="mt-1 text-[11px] text-zinc-500">
                Default: {formatRupiah(DEFAULT_APP_SETTINGS.fuelPricePerLiter)}
              </p>
            </div>

            <div>
              <label
                htmlFor="setting-fuel-kml"
                className="block text-[11px] font-bold uppercase tracking-wider text-zinc-400"
              >
                Konsumsi Motor (km per liter)
              </label>
              <input
                id="setting-fuel-kml"
                type="text"
                inputMode="numeric"
                value={kmPerLiterRaw}
                onChange={(e) => setKmPerLiterRaw(e.target.value.replace(/[^0-9]/g, ''))}
                placeholder="40"
                className="font-mono-num mt-1.5 min-h-[48px] w-full rounded-2xl border border-white/10 bg-[#111111] px-4 py-3 text-base font-bold text-white focus:border-[#C6FF4A] focus:outline-none"
              />
              <p className="mt-1 text-[11px] text-zinc-500">
                Default: {DEFAULT_APP_SETTINGS.fuelKmPerLiter} km/L
              </p>
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="setting-daily-target"
                className="block text-[11px] font-bold uppercase tracking-wider text-zinc-400"
              >
                Target Pendapatan Harian (Rp)
              </label>
              <input
                id="setting-daily-target"
                type="text"
                inputMode="numeric"
                value={dailyTargetRaw}
                onChange={(e) => setDailyTargetRaw(e.target.value.replace(/[^0-9]/g, ''))}
                placeholder="500000"
                className="font-mono-num mt-1.5 min-h-[48px] w-full rounded-2xl border border-white/10 bg-[#111111] px-4 py-3 text-base font-bold text-white focus:border-[#C6FF4A] focus:outline-none"
              />
              <p className="mt-1 text-[11px] text-zinc-500">
                Default: {formatRupiah(DEFAULT_APP_SETTINGS.dailyTarget)}
              </p>
            </div>

            <div>
              <label
                htmlFor="setting-bagus-rp"
                className="block text-[11px] font-bold uppercase tracking-wider text-sky-400"
              >
                Batas Rp/Jam untuk BAGUS
              </label>
              <input
                id="setting-bagus-rp"
                type="text"
                inputMode="numeric"
                value={bagusRaw}
                onChange={(e) => setBagusRaw(e.target.value.replace(/[^0-9]/g, ''))}
                placeholder="20000"
                className="font-mono-num mt-1.5 min-h-[48px] w-full rounded-2xl border border-white/10 bg-[#111111] px-4 py-3 text-base font-bold text-white focus:border-[#C6FF4A] focus:outline-none"
              />
              <p className="mt-1 text-[11px] text-zinc-500">
                Default: {formatRupiah(DEFAULT_APP_SETTINGS.bagusRpPerHour)}/jam
              </p>
            </div>

            <div>
              <label
                htmlFor="setting-emas-rp"
                className="block text-[11px] font-bold uppercase tracking-wider text-[#C6FF4A]"
              >
                Batas Rp/Jam untuk EMAS
              </label>
              <input
                id="setting-emas-rp"
                type="text"
                inputMode="numeric"
                value={emasRaw}
                onChange={(e) => setEmasRaw(e.target.value.replace(/[^0-9]/g, ''))}
                placeholder="24000"
                className="font-mono-num mt-1.5 min-h-[48px] w-full rounded-2xl border border-white/10 bg-[#111111] px-4 py-3 text-base font-bold text-white focus:border-[#C6FF4A] focus:outline-none"
              />
              <p className="mt-1 text-[11px] text-zinc-500">
                Default: {formatRupiah(DEFAULT_APP_SETTINGS.emasRpPerHour)}/jam
              </p>
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="setting-incentive-point"
                className="block text-[11px] font-bold uppercase tracking-wider text-zinc-400"
              >
                Nilai Rupiah per 1 Poin Insentif (Rp)
              </label>
              <input
                id="setting-incentive-point"
                type="text"
                inputMode="numeric"
                value={incentiveRaw}
                onChange={(e) => setIncentiveRaw(e.target.value.replace(/[^0-9]/g, ''))}
                placeholder="0"
                className="font-mono-num mt-1.5 min-h-[48px] w-full rounded-2xl border border-white/10 bg-[#111111] px-4 py-3 text-base font-bold text-white focus:border-[#C6FF4A] focus:outline-none"
              />
              <p className="mt-1 text-[11px] text-zinc-500">
                Default: Rp0 (poin hanya dihitung ke pendapatan/rate jika nilai di sini lebih dari 0).
              </p>
            </div>

            {/* Gemini API Key Field */}
            <div className="sm:col-span-2 rounded-2xl border border-white/[0.08] bg-[#141414] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="setting-gemini-api-key"
                  className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#C6FF4A]"
                >
                  <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Gemini API Key</span>
                </label>
                {envHasKey ? (
                  <span className="text-[11px] font-bold text-emerald-400">
                    Environment key aktif
                  </span>
                ) : geminiApiKeyRaw.trim() ? (
                  <span className="text-[11px] font-bold text-[#C6FF4A]">
                    Cadangan lokal aktif
                  </span>
                ) : (
                  <span className="text-[11px] font-semibold text-zinc-400">
                    Opsional (cadangan)
                  </span>
                )}
              </div>

              <div className="mt-2 flex items-center gap-2">
                <input
                  id="setting-gemini-api-key"
                  data-testid="setting-gemini-api-key"
                  type={showApiKey ? 'text' : 'password'}
                  value={geminiApiKeyRaw}
                  onChange={(e) => setGeminiApiKeyRaw(e.target.value)}
                  placeholder="AIza..."
                  autoComplete="off"
                  className="font-mono min-h-[46px] flex-1 rounded-xl border border-white/10 bg-[#111111] px-3.5 py-2.5 text-sm font-medium text-white placeholder:text-zinc-600 focus:border-[#C6FF4A] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowApiKey((v) => !v)}
                  aria-label={showApiKey ? 'Sembunyikan Gemini API Key' : 'Tampilkan Gemini API Key'}
                  className="inline-flex min-h-[46px] min-w-[46px] items-center justify-center rounded-xl border border-white/10 bg-[#111111] text-zinc-300 transition hover:text-white"
                >
                  {showApiKey ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>

              <p className="mt-2 text-[11px] leading-relaxed text-zinc-400">
                Disimpan di browser (<span className="font-mono">localStorage</span>) sebagai
                cadangan apabila <span className="font-mono">VITE_GEMINI_API_KEY</span> tidak
                terpasang di environment.
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-2.5 pt-2 sm:flex-row">
            <button
              type="submit"
              data-testid="save-settings-btn"
              className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#C6FF4A] px-5 py-3 text-xs font-extrabold uppercase tracking-wider text-[#111111] transition hover:brightness-95 active:scale-[0.98]"
            >
              <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Simpan Pengaturan</span>
            </button>

            <button
              type="button"
              onClick={handleResetDefaults}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-white/15 bg-[#111111] px-4 py-3 text-xs font-bold uppercase tracking-wider text-zinc-300 transition hover:bg-white/10 hover:text-white active:scale-[0.98]"
            >
              <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Reset Default</span>
            </button>
          </div>
        </form>
      </section>
    </div>
  );
};

