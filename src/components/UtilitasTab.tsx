import React, { useState } from 'react';
import {
  Clock3,
  Coffee,
  Compass,
  Download,
  ExternalLink,
  Fuel,
  Moon,
  RotateCcw,
  Store,
  Sun,
  Trash2,
  Wrench,
  Zap,
} from 'lucide-react';
import type { GeoCoords, RestoNote } from '../types/field';
import { buildMapsFacilitySearchUrl } from '../utils/fieldLogic';
import { getCurrentPositionPassive } from '../utils/storage';

interface UtilitasTabProps {
  coords: GeoCoords | null;
  onUpdateCoords: (coords: GeoCoords | null) => void;
  restoNotes: RestoNote[];
  onAddRestoNote: (note: Omit<RestoNote, 'id' | 'createdAt'>) => void;
  onDeleteRestoNote: (id: string) => void;
  isDarkMode: boolean;
  onToggleDarkMode: () => void;
  onExportCsv: () => void;
  onResetDailyData: () => void;
  onNotify: (message: string) => void;
}

const FACILITY_SHORTCUTS = [
  { label: 'SPBU Terdekat', query: 'SPBU Pertamina', icon: Fuel },
  { label: 'Masjid / Toilet Umum', query: 'Masjid terdekat', icon: Compass },
  { label: 'Tambal Ban Motor', query: 'Tambal ban motor', icon: Wrench },
  { label: 'Warung Kopi / Berteduh', query: 'Warung kopi', icon: Coffee },
];

export const UtilitasTab: React.FC<UtilitasTabProps> = ({
  coords,
  onUpdateCoords,
  restoNotes,
  onAddRestoNote,
  onDeleteRestoNote,
  isDarkMode,
  onToggleDarkMode,
  onExportCsv,
  onResetDailyData,
  onNotify,
}) => {
  const [restoName, setRestoName] = useState('');
  const [restoStatus, setRestoStatus] = useState<'fast' | 'slow'>('fast');
  const [restoReason, setRestoReason] = useState('');
  const [restoError, setRestoError] = useState('');
  const [isLocating, setIsLocating] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  const handleRefreshGps = async () => {
    setIsLocating(true);
    const fresh = await getCurrentPositionPassive();
    onUpdateCoords(fresh);
    setIsLocating(false);
    onNotify(
      fresh
        ? `Lokasi GPS diperbarui (${fresh.lat.toFixed(4)}, ${fresh.lng.toFixed(4)})`
        : 'GPS tidak tersedia atau izin lokasi ditolak; pintasan memakai area Bogor & Ciomas.'
    );
  };

  const handleSubmitResto = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = restoName.trim();
    const trimmedReason = restoReason.trim();
    if (!trimmedName) {
      setRestoError('Masukkan nama resto terlebih dahulu.');
      return;
    }
    setRestoError('');
    onAddRestoNote({
      name: trimmedName,
      status: restoStatus,
      reason: trimmedReason || (restoStatus === 'fast' ? 'Cepat siap' : 'Antrean lama'),
    });
    setRestoName('');
    setRestoReason('');
    onNotify(`Catatan resto "${trimmedName}" disimpan.`);
  };

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
      {/* Left Column: 1-Klik Fasilitas Terdekat + Pengaturan Data */}
      <div className="space-y-5 lg:col-span-5">
        {/* Nearby Facilities */}
        <section
          aria-labelledby="facilities-heading"
          className="rounded-3xl border border-slate-200 bg-white p-4 shadow-xs dark:border-white/[0.08] dark:bg-[#1A1A1A] sm:p-5"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2
                id="facilities-heading"
                className="text-base font-bold text-slate-900 dark:text-white"
              >
                Pintasan Fasilitas Terdekat
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400">
                1-Klik pencarian Google Maps dari posisi GPS saat ini.
              </p>
            </div>
            <button
              type="button"
              onClick={handleRefreshGps}
              disabled={isLocating}
              className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-60 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800 whitespace-nowrap shrink-0"
            >
              <Compass className="h-3.5 w-3.5 text-[#EE4D2D]" aria-hidden="true" />
              <span>{isLocating ? 'Mencari...' : 'Update GPS'}</span>
            </button>
          </div>

          {coords && (
            <p className="font-mono-num mt-2 text-[11px] text-slate-500 dark:text-zinc-400">
              Koordinat aktif: {coords.lat.toFixed(5)}, {coords.lng.toFixed(5)}
            </p>
          )}

          <div className="mt-3.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
            {FACILITY_SHORTCUTS.map((item) => {
              const Icon = item.icon;
              return (
                <a
                  key={item.label}
                  href={buildMapsFacilitySearchUrl(item.query, coords)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-h-[54px] items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-semibold text-slate-800 transition-all hover:border-[#EE4D2D]/50 hover:bg-white active:scale-[0.98] dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100 dark:hover:border-[#FF7A59]/50 dark:hover:bg-zinc-900"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className="h-4 w-4 shrink-0 text-[#EE4D2D]" aria-hidden="true" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-50" aria-hidden="true" />
                </a>
              );
            })}
          </div>
        </section>

        {/* Pengaturan Data & Tampilan */}
        <section
          aria-labelledby="settings-heading"
          className="rounded-3xl border border-slate-200 bg-white p-4 shadow-xs dark:border-white/[0.08] dark:bg-[#1A1A1A] sm:p-5"
        >
          <h2
            id="settings-heading"
            className="text-base font-bold text-slate-900 dark:text-white"
          >
            Tampilan &amp; Ekspor Data
          </h2>

          <div className="mt-3.5 space-y-2.5">
            {/* Dark / Light Mode Toggle */}
            <button
              type="button"
              onClick={onToggleDarkMode}
              aria-pressed={isDarkMode}
              className="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-100 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100 dark:hover:bg-zinc-800"
            >
              <span className="flex items-center gap-2.5">
                {isDarkMode ? (
                  <Moon className="h-4 w-4 text-amber-400" aria-hidden="true" />
                ) : (
                  <Sun className="h-4 w-4 text-[#EE4D2D]" aria-hidden="true" />
                )}
                <span>Tampilan {isDarkMode ? 'Dark Mode' : 'Light Mode'}</span>
              </span>
              <span className="text-xs font-bold text-[#EE4D2D] dark:text-[#FF7A59]">
                {isDarkMode ? 'Ganti Terang' : 'Ganti Gelap'}
              </span>
            </button>

            {/* Export CSV */}
            <button
              type="button"
              onClick={onExportCsv}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-white transition-all hover:bg-slate-800 active:scale-[0.98] dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200"
            >
              <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Ekspor Data ke CSV</span>
            </button>

            {/* Daily Reset with safe inline confirmation */}
            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50/70 px-4 py-2.5 text-sm font-semibold text-red-700 transition-colors hover:bg-red-100 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300 dark:hover:bg-red-950/60"
              >
                <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Reset Data Harian</span>
              </button>
            ) : (
              <div className="rounded-xl border border-red-300 bg-red-50 p-3 dark:border-red-800 dark:bg-red-950/50">
                <p className="text-xs font-semibold text-red-900 dark:text-red-100">
                  Hapus catatan order &amp; keuangan hari ini? (Spot pribadi &amp; catatan resto tetap aman)
                </p>
                <div className="mt-2.5 flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onResetDailyData();
                      setConfirmReset(false);
                    }}
                    className="min-h-[42px] flex-1 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-red-700"
                  >
                    Ya, Reset Hari Ini
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="min-h-[42px] flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                  >
                    Batal
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Right Column: Catatan Resto Pribadi */}
      <section
        aria-labelledby="resto-notes-heading"
        className="rounded-3xl border border-slate-200 bg-white p-4 shadow-xs dark:border-white/[0.08] dark:bg-[#1A1A1A] sm:p-5 lg:col-span-7"
      >
        <div className="flex items-center gap-2">
          <Store className="h-5 w-5 text-[#EE4D2D] dark:text-[#C6FF4A]" aria-hidden="true" />
          <h2
            id="resto-notes-heading"
            className="text-base font-bold text-slate-900 dark:text-white"
          >
            Catatan Resto Pribadi
          </h2>
        </div>

        <form onSubmit={handleSubmitResto} className="mt-4 space-y-3" noValidate>
          <div>
            <label
              htmlFor="resto-name-input"
              className="block text-xs font-semibold text-slate-700 dark:text-zinc-300"
            >
              Nama Resto / Merchant
            </label>
            <input
              id="resto-name-input"
              type="text"
              value={restoName}
              onChange={(e) => {
                setRestoName(e.target.value);
                if (restoError) setRestoError('');
              }}
              placeholder="Contoh: Mie Gacoan Pajajaran"
              className="mt-1.5 min-h-[46px] w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-[#EE4D2D] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#EE4D2D]/20 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
            {restoError && (
              <p role="alert" className="mt-1 text-xs font-semibold text-red-600 dark:text-red-400">
                {restoError}
              </p>
            )}
          </div>

          <div>
            <span className="block text-xs font-semibold text-slate-700 dark:text-zinc-300">
              Status Kecepatan Pelayanan
            </span>
            <div className="mt-1.5 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setRestoStatus('fast')}
                aria-pressed={restoStatus === 'fast'}
                className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition-all ${
                  restoStatus === 'fast'
                    ? 'border-emerald-600 bg-emerald-600 text-white dark:border-emerald-500 dark:bg-emerald-500 dark:text-slate-950'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300'
                }`}
              >
                <Zap className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Fast Response</span>
              </button>

              <button
                type="button"
                onClick={() => setRestoStatus('slow')}
                aria-pressed={restoStatus === 'slow'}
                className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition-all ${
                  restoStatus === 'slow'
                    ? 'border-amber-600 bg-amber-500 text-slate-950 dark:border-amber-400 dark:bg-amber-400'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300'
                }`}
              >
                <Clock3 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Lambat / Hindari</span>
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="resto-reason-input"
              className="block text-xs font-semibold text-slate-700 dark:text-zinc-300"
            >
              Alasan Singkat
            </label>
            <input
              id="resto-reason-input"
              type="text"
              value={restoReason}
              onChange={(e) => setRestoReason(e.target.value)}
              placeholder="Contoh: Parkir gratis & langsung jadi, atau antre >25 menit"
              className="mt-1.5 min-h-[46px] w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-[#EE4D2D] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#EE4D2D]/20 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
          </div>

          <button
            type="submit"
            className="min-h-[48px] w-full rounded-xl bg-[#EE4D2D] px-4 py-3 text-sm font-bold text-white shadow-xs transition-all hover:bg-[#d93f20] active:scale-[0.98]"
          >
            Simpan Catatan Resto
          </button>
        </form>

        {/* Saved Resto Notes List */}
        <div className="mt-5 border-t border-slate-100 pt-4 dark:border-zinc-800">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
            Daftar Catatan Resto ({restoNotes.length})
          </h3>

          {restoNotes.length === 0 ? (
            <p className="mt-2 text-xs text-slate-500 dark:text-zinc-400">
              Belum ada catatan resto. Tandai resto cepat atau resto yang sering bikin antre lama.
            </p>
          ) : (
            <ul data-testid="resto-notes-list" className="mt-3 divide-y divide-slate-100 dark:divide-zinc-800">
              {restoNotes.map((note) => (
                <li
                  key={note.id}
                  className="flex items-start justify-between gap-3 py-3 first:pt-1 last:pb-1"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold">
                      {note.status === 'fast' ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                          <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Fast Response</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400">
                          <Clock3 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Lambat / Hindari</span>
                        </span>
                      )}
                    </p>
                    <p className="mt-0.5 text-sm font-bold text-slate-900 dark:text-zinc-100">
                      {note.name}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-600 dark:text-zinc-400">
                      {note.reason}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onDeleteRestoNote(note.id)}
                    aria-label={`Hapus catatan resto ${note.name}`}
                    className="inline-flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600 dark:text-zinc-500 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
};
