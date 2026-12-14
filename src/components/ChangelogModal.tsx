import React, { useEffect } from 'react';
import { History, X } from 'lucide-react';
import { APP_VERSION, CHANGELOG } from '../version';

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
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 backdrop-blur-sm sm:items-center sm:p-4 pb-safe"
      onClick={onClose}
    >
      <div
        className="max-h-[85vh] w-full max-w-lg overflow-hidden rounded-3xl border border-white/10 bg-[#1A1A1A] text-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] px-5 py-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#C6FF4A] text-[#111111]">
              <History className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#C6FF4A]">
                RIWAYAT VERSI
              </p>
              <h2
                id="changelog-dialog-title"
                className="truncate text-base font-bold text-white"
              >
                Catatan Pembaruan v{APP_VERSION}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panel daftar perubahan"
            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-2xl border border-white/10 bg-[#111111] text-zinc-300 transition hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="max-h-[65vh] space-y-4 overflow-y-auto p-5">
          {CHANGELOG.map((entry) => (
            <article
              key={entry.version}
              className="rounded-2xl border border-white/[0.08] bg-[#111111] p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center rounded-lg bg-[#C6FF4A] px-2.5 py-0.5 text-xs font-extrabold uppercase tracking-wider text-[#111111] font-mono-num">
                  v{entry.version}
                </span>
                <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  {entry.date}
                </span>
              </div>
              <ul className="mt-3 space-y-2 text-xs leading-relaxed text-zinc-200 sm:text-sm">
                {entry.changes.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span
                      aria-hidden="true"
                      className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#C6FF4A]"
                    />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </div>
    </div>
  );
};
