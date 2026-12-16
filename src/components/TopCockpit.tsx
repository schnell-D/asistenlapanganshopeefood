import React from 'react';
import { CloudRain, Home, Package, Plus, ShoppingBag } from 'lucide-react';
import type { ServiceType, WibClockContext } from '../types/field';
import { APP_VERSION } from '../version';
import { OfflineIndicator, PWAInstallButton } from './PWAControls';
import { Button, Chip } from './ui';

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
      <header className="sticky top-0 z-30 border-b border-line bg-canvas/95 backdrop-blur-md pt-safe">
        <div className="mx-auto flex min-h-[54px] max-w-6xl items-center justify-between gap-3 px-3 py-2 sm:px-6">
          {/* App Name + Version Badge */}
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={onGoHome}
              className="min-w-0 truncate text-left font-display text-sm font-extrabold tracking-tight text-ink transition hover:text-accent sm:text-base"
            >
              Asisten Lapangan ShopeeFood
            </button>
            <button
              type="button"
              data-testid="version-badge-btn"
              onClick={onOpenChangelog}
              aria-label={`Versi aplikasi v${APP_VERSION}, ketuk untuk melihat daftar perubahan`}
              className="font-mono-num inline-flex min-h-[28px] shrink-0 items-center rounded-full border border-line bg-card2 px-2.5 py-0.5 text-[11px] font-extrabold tracking-wide text-accent transition hover:border-accent active:scale-[0.96] whitespace-nowrap"
            >
              v{APP_VERSION}
            </button>
          </div>

          {/* Right: Compact WIB Time + Offline/Install indicators */}
          <div className="flex shrink-0 items-center gap-2">
            <div className="hidden items-center gap-1.5 text-xs font-semibold text-muted md:flex">
              <span>{clock.dateLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="text-ink">{clock.timePhase}</span>
            </div>
            <span
              className="font-mono-num text-xs font-bold text-accent sm:text-sm whitespace-nowrap"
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
      <div className="border-b border-line bg-card">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-muted">
            <span className="font-mono-num text-ink">{clock.timeString} WIB</span>
            <span aria-hidden="true">·</span>
            <span>{clock.timePhase}</span>
            <span aria-hidden="true">·</span>
            <span>{clock.dayType}</span>
            <span aria-hidden="true">·</span>
            <span
              className={
                clock.datePhase === 'Tanggal Muda / Promo' ? 'text-accent' : 'text-ink/80'
              }
            >
              {clock.datePhase}
            </span>
          </p>

          <div className="grid grid-cols-4 gap-1.5 sm:flex sm:items-center sm:gap-2">
            <Chip
              active={rainMode}
              onClick={onToggleRain}
              aria-label="Mode Hujan: filter spot berteduh dan ramai saat hujan"
              icon={<CloudRain className="h-4 w-4 shrink-0" aria-hidden="true" />}
              className="min-h-[44px] w-full px-2 py-2 text-[11px] uppercase tracking-wider sm:w-auto sm:px-3.5"
            >
              <span className="sm:hidden">Hujan</span>
              <span className="hidden sm:inline">Mode Hujan</span>
            </Chip>

            <Chip
              active={homeMode}
              onClick={onToggleHome}
              aria-label="Mode Pulang Arah Ciomas: urutkan spot dari pusat kota ke Ciomas"
              icon={<Home className="h-4 w-4 shrink-0" aria-hidden="true" />}
              className="min-h-[44px] w-full px-2 py-2 text-[11px] uppercase tracking-wider sm:w-auto sm:px-3.5"
            >
              <span className="sm:hidden">Pulang</span>
              <span className="hidden sm:inline">Mode Pulang</span>
            </Chip>

            <Button
              variant="secondary"
              size="md"
              onClick={() => onQuickLog('Food')}
              disabled={isLogging !== null}
              aria-label="Catat cepat order ShopeeFood"
              className="w-full px-2.5 text-[11px] sm:w-auto sm:px-4"
            >
              {isLogging === 'Food' ? (
                <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-ink border-t-transparent" />
              ) : (
                <Plus className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden="true" />
              )}
              <ShoppingBag className="hidden h-3.5 w-3.5 text-muted sm:inline shrink-0" aria-hidden="true" />
              <span>Food</span>
            </Button>

            <Button
              variant="secondary"
              size="md"
              onClick={() => onQuickLog('SPX')}
              disabled={isLogging !== null}
              aria-label="Catat cepat order SPX"
              className="w-full px-2.5 text-[11px] sm:w-auto sm:px-4"
            >
              {isLogging === 'SPX' ? (
                <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-ink border-t-transparent" />
              ) : (
                <Plus className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden="true" />
              )}
              <Package className="hidden h-3.5 w-3.5 text-muted sm:inline shrink-0" aria-hidden="true" />
              <span>SPX</span>
            </Button>
          </div>
        </div>
      </div>
    </>
  );
};
