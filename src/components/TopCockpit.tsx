import React from 'react';
import { CloudRain, Home, Plus, ShoppingBag, Package } from 'lucide-react';
import type { ServiceType, WibClockContext } from '../types/field';
import { OfflineIndicator, PWAInstallButton } from './PWAControls';

interface TopCockpitProps {
  clock: WibClockContext;
  rainMode: boolean;
  homeMode: boolean;
  isLogging: ServiceType | null;
  onToggleRain: () => void;
  onToggleHome: () => void;
  onQuickLog: (service: ServiceType) => void;
}

export const TopCockpit: React.FC<TopCockpitProps> = ({
  clock,
  rainMode,
  homeMode,
  isLogging,
  onToggleRain,
  onToggleHome,
  onQuickLog,
}) => {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/90 bg-white/95 backdrop-blur-md transition-colors duration-200 dark:border-zinc-800/90 dark:bg-zinc-950/95 pt-safe">
      <div className="mx-auto max-w-6xl px-3 py-2 sm:px-6 lg:flex lg:items-center lg:justify-between lg:gap-6 lg:py-3">
        {/* Row 1: Real-time WIB Clock + Automatic Context */}
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-baseline gap-2">
              <span
                className="font-mono-num text-lg font-bold tracking-tight text-slate-900 dark:text-zinc-50 sm:text-xl"
                aria-label={`Waktu saat ini ${clock.timeString} WIB`}
              >
                {clock.timeString}
              </span>
              <span className="text-xs font-semibold text-[#EE4D2D] whitespace-nowrap">
                WIB
              </span>
              <span className="hidden text-xs text-slate-400 dark:text-zinc-500 sm:inline">
                ·
              </span>
              <span className="hidden text-xs font-medium text-slate-500 dark:text-zinc-400 sm:inline truncate">
                {clock.dateLabel}
              </span>
            </div>
            <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-zinc-400">
              <span className="font-semibold text-slate-800 dark:text-zinc-200">
                {clock.timePhase}
              </span>
              <span aria-hidden="true" className="text-slate-300 dark:text-zinc-700">
                ·
              </span>
              <span>{clock.dayType}</span>
              <span aria-hidden="true" className="text-slate-300 dark:text-zinc-700">
                ·
              </span>
              <span
                className={
                  clock.datePhase === 'Tanggal Muda / Promo'
                    ? 'font-semibold text-[#EE4D2D] dark:text-[#FF7A59]'
                    : ''
                }
              >
                {clock.datePhase}
              </span>
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0 lg:hidden">
            <OfflineIndicator />
            <PWAInstallButton />
          </div>
        </div>

        {/* Row 2: 2 Situation Toggles + 2 1-Tap Quick Log Buttons */}
        <div className="mt-2 grid grid-cols-4 gap-1.5 sm:gap-2 lg:mt-0 lg:flex lg:items-center">
          <button
            type="button"
            onClick={onToggleRain}
            aria-pressed={rainMode}
            aria-label="Mode Hujan: filter spot berteduh dan ramai saat hujan"
            className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-2 py-2 text-xs font-semibold transition-all duration-200 active:scale-[0.97] whitespace-nowrap shrink-0 sm:px-3.5 ${
              rainMode
                ? 'border-sky-600 bg-sky-600 text-white shadow-sm dark:border-sky-500 dark:bg-sky-500 dark:text-slate-950'
                : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800'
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
            className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-2 py-2 text-xs font-semibold transition-all duration-200 active:scale-[0.97] whitespace-nowrap shrink-0 sm:px-3.5 ${
              homeMode
                ? 'border-amber-600 bg-amber-500 text-slate-950 shadow-sm dark:border-amber-400 dark:bg-amber-400'
                : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800'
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
            className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-xl bg-[#EE4D2D] px-2 py-2 text-xs font-bold text-white shadow-sm transition-all duration-200 hover:bg-[#d93f20] active:scale-[0.97] disabled:opacity-70 whitespace-nowrap shrink-0 sm:px-4"
          >
            {isLogging === 'Food' ? (
              <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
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
            className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-xl bg-slate-900 px-2 py-2 text-xs font-bold text-white shadow-sm transition-all duration-200 hover:bg-slate-800 active:scale-[0.97] disabled:opacity-70 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200 whitespace-nowrap shrink-0 sm:px-4"
          >
            {isLogging === 'SPX' ? (
              <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" />
            ) : (
              <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            )}
            <Package className="hidden h-3.5 w-3.5 sm:inline shrink-0" aria-hidden="true" />
            <span>SPX</span>
          </button>

          <div className="hidden items-center gap-2 lg:flex">
            <OfflineIndicator />
            <PWAInstallButton />
          </div>
        </div>
      </div>
    </header>
  );
};
