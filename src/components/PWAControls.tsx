import React, { useState } from 'react';
import { Download, WifiOff, X } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { Badge, Button, Card } from './ui';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <Button
        variant="secondary"
        size="sm"
        onClick={() => void install()}
        className="min-h-[34px] px-3 py-1 text-[11px]"
      >
        <Download className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
        <span>Pasang App</span>
      </Button>
    );
  }

  if (isIOS) {
    return (
      <>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => setShowIOSGuide(true)}
          className="min-h-[34px] px-3 py-1 text-[11px]"
        >
          <Download className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
          <span>Pasang iOS</span>
        </Button>

        {showIOSGuide && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-canvas/80 p-4 backdrop-blur-xs"
          >
            <Card className="w-full max-w-sm shadow-2xl" padding="md">
              <div className="flex items-start justify-between gap-3">
                <h3
                  id="ios-install-title"
                  className="font-display text-base font-extrabold text-ink"
                >
                  Pasang di iPhone / iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Tutup panduan pasang iOS"
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-line bg-card2 text-muted hover:text-ink"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              <ol className="mt-3 space-y-2 text-sm text-muted">
                <li>
                  1. Ketuk tombol <strong className="text-ink">Bagikan (Share)</strong> di bar bawah Safari.
                </li>
                <li>
                  2. Gulir ke bawah lalu pilih{' '}
                  <strong className="text-ink">Tambah ke Layar Utama (Add to Home Screen)</strong>.
                </li>
              </ol>
              <Button
                variant="primary"
                size="md"
                fullWidth
                onClick={() => setShowIOSGuide(false)}
                className="mt-4"
              >
                Mengerti
              </Button>
            </Card>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <Badge
      role="status"
      aria-live="polite"
      variant="amber"
      className="px-2.5 py-1 text-[11px]"
    >
      <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
      <span>Offline</span>
    </Badge>
  );
};
