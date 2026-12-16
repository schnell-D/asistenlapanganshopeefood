import React, { useEffect } from 'react';
import { History, X } from 'lucide-react';
import { APP_VERSION, CHANGELOG } from '../version';
import { Badge, Card } from './ui';

interface ChangelogModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ChangelogModal: React.FC<ChangelogModalProps> = ({ isOpen, onClose }) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="changelog-dialog-title"
      data-testid="changelog-modal"
      className="fixed inset-0 z-50 flex items-end justify-center bg-canvas/85 p-3 backdrop-blur-sm sm:items-center sm:p-4 pb-safe"
      onClick={onClose}
    >
      <div
        className="max-h-[85vh] w-full max-w-lg overflow-hidden rounded-3xl border border-line bg-card text-ink shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl border border-line bg-card2 text-muted">
              <History className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted">
                RIWAYAT VERSI
              </p>
              <h2
                id="changelog-dialog-title"
                className="truncate text-base font-bold text-ink"
              >
                Catatan Pembaruan v{APP_VERSION}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panel daftar perubahan"
            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full border border-line bg-card2 text-muted transition hover:text-ink"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="max-h-[65vh] space-y-4 overflow-y-auto p-5">
          {CHANGELOG.map((entry) => (
            <Card key={entry.version} as="article" variant="inset" padding="sm">
              <div className="flex items-center justify-between gap-2">
                <Badge variant="lime" className="font-mono-num">
                  v{entry.version}
                </Badge>
                <span className="text-[11px] font-bold uppercase tracking-wider text-muted">
                  {entry.date}
                </span>
              </div>
              <ul className="mt-3 space-y-2 text-xs leading-relaxed text-ink sm:text-sm">
                {entry.changes.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span
                      aria-hidden="true"
                      className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent"
                    />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
};
