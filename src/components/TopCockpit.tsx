import React from 'react';
import { CloudRain, Home, Package, Plus, ShoppingBag } from 'lucide-react';
import type { ServiceType, WibClockContext } from '../types/field';
import { APP_VERSION } from '../version';
import { OfflineIndicator, PWAInstallButton } from './PWAControls';

interface TopCockpitProps {
  clock: WibClockContext;
  rainMode: boolean;
  homeMode: boolean;
  isLogging: ServiceType | null;
  onToggleRain: () => void;
  onToggleHome: () => void;
  onQuickLog: (service: ServiceType) => void;
  onOpenChangelog: () => void;
  onGoHome: () => void;
}

export const TopCockpit: React.FC<TopCockpitProps> = ({
  clock,
  rainMode,
  homeMode,
  isLogging,
  onToggleRain,
  onToggleHome,
  onQuickLog,
  onOpenChangelog,
  onGoHome,
}) => {
  return (
    <>
      <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#111111]/95 backdrop-blur-md pt-safe">
        <div className="mx-auto flex min-h-[54px] max-w-6xl items-center justify-between gap-3 px-3 py-2 sm:px-6">
          {/* App Name + Version Badge */}
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={onGoHome}
              className="min-w-0 truncate text-left font-display text-sm font-extrabold tracking-tight text-white transition hover:text-[#C6FF4A] sm:text-base"
            >
              Asisten Lapangan ShopeeFood
            </button>
            <button
              type="button"
              data-testid="version-badge-btn"
              onClick={onOpenChangelog}
              aria-label={`Versi aplikasi v${APP_VERSION}, ketuk untuk melihat daftar perubahan`}
              className="font-mono-num inline-flex min-h-[28px] shrink-0 items-center rounded-full bg-[#C6FF4A] px-2.5 py-0.5 text-[11px] font-extrabold tracking-wide text-[#111111] transition hover:brightness-95 active:scale-[0.96] whitespace-nowrap"
            >
              v{APP_VERSION}
            </button>
          </div>

          {/* Right: Compact WIB Time + Offline/Install indicators */}
          <div className="flex shrink-0 items-center gap-2">
            <div className="hidden items-center gap-1.5 text-xs font-semibold text-zinc-400 md:flex">
              <span>{clock.dateLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="text-white">{clock.timePhase}</span>
            </div>
            <span
              className="font-mono-num text-xs font-bold text-[#C6FF4A] sm:text-sm whitespace-nowrap"
              aria-label={`Waktu saat ini ${clock.timeString} WIB`}
            >
              {clock.shortTime} WIB
            </span>
            <OfflineIndicator />
            <PWAInstallButton />
          </div>
        </div>
      </header>

      {/* Non-sticky Quick Cockpit Bar so mobile sticky cap remains < 15% */}
      <div className="border-b border-white/[0.06] bg-[#141414]">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-zinc-400">
            <span className="font-mono-num text-white">{clock.timeString} WIB</span>
            <span aria-hidden="true">·</span>
            <span>{clock.timePhase}</span>
            <span aria-hidden="true">·</span>
            <span>{clock.dayType}</span>
            <span aria-hidden="true">·</span>
            <span
              className={
                clock.datePhase === 'Tanggal Muda / Promo' ? 'text-[#C6FF4A]' : 'text-zinc-300'
              }
            >
              {clock.datePhase}
            </span>
          </p>

          <div className="grid grid-cols-4 gap-1.5 sm:flex sm:items-center sm:gap-2">
            <button
              type="button"
              onClick={onToggleRain}
              aria-pressed={rainMode}
              aria-label="Mode Hujan: filter spot berteduh dan ramai saat hujan"
              className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl border px-2 py-2 text-[11px] font-bold uppercase tracking-wider transition-all duration-200 active:scale-[0.97] whitespace-nowrap shrink-0 sm:px-3.5 ${
                rainMode
                  ? 'border-sky-400 bg-sky-400 text-[#111111]'
                  : 'border-white/10 bg-[#1A1A1A] text-zinc-200 hover:bg-white/10'
              }`}
            >
              <CloudRain className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="sm:hidden">Hujan</span>
              <span className="hidden sm:inline">Mode Hujan</span>
            </button>

            <button
              type="button"
              onClick={onToggleHome}
              aria-pressed={homeMode}
              aria-label="Mode Pulang Arah Ciomas: urutkan spot dari pusat kota ke Ciomas"
              className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl border px-2 py-2 text-[11px] font-bold uppercase tracking-wider transition-all duration-200 active:scale-[0.97] whitespace-nowrap shrink-0 sm:px-3.5 ${
                homeMode
                  ? 'border-amber-400 bg-amber-400 text-[#111111]'
                  : 'border-white/10 bg-[#1A1A1A] text-zinc-200 hover:bg-white/10'
              }`}
            >
              <Home className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="sm:hidden">Pulang</span>
              <span className="hidden sm:inline">Mode Pulang</span>
            </button>

            <button
              type="button"
              onClick={() => onQuickLog('Food')}
              disabled={isLogging !== null}
              aria-label="Catat cepat order ShopeeFood"
              className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-2xl bg-[#C6FF4A] px-2.5 py-2 text-[11px] font-extrabold uppercase tracking-wider text-[#111111] transition-all duration-200 hover:brightness-95 active:scale-[0.97] disabled:opacity-70 whitespace-nowrap shrink-0 sm:px-4"
            >
              {isLogging === 'Food' ? (
                <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-[#111111] border-t-transparent" />
              ) : (
                <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              )}
              <ShoppingBag className="hidden h-3.5 w-3.5 sm:inline shrink-0" aria-hidden="true" />
              <span>Food</span>
            </button>

            <button
              type="button"
              onClick={() => onQuickLog('SPX')}
              disabled={isLogging !== null}
              aria-label="Catat cepat order SPX"
              className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-2xl border border-white/15 bg-[#1A1A1A] px-2.5 py-2 text-[11px] font-extrabold uppercase tracking-wider text-white transition-all duration-200 hover:bg-white/10 active:scale-[0.97] disabled:opacity-70 whitespace-nowrap shrink-0 sm:px-4"
            >
              {isLogging === 'SPX' ? (
                <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
              ) : (
                <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              )}
              <Package className="hidden h-3.5 w-3.5 sm:inline shrink-0" aria-hidden="true" />
              <span>SPX</span>
            </button>
          </div>
        </div>
      </div>
    </>
  );
};
