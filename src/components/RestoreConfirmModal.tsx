import React from 'react';
import {
  AlertTriangle,
  CalendarRange,
  Check,
  DatabaseBackup,
  FileJson,
  Layers,
  X,
} from 'lucide-react';
import type { RestoreMode } from '../types/field';
import type { ParsedBackupBundle } from '../utils/backupLogic';

interface RestoreConfirmModalProps {
  bundle: ParsedBackupBundle | null;
  fileName: string;
  onConfirm: (mode: RestoreMode) => void;
  onCancel: () => void;
}

export const RestoreConfirmModal: React.FC<RestoreConfirmModalProps> = ({
  bundle,
  fileName,
  onConfirm,
  onCancel,
}) => {
  if (!bundle) return null;

  const { summary } = bundle;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="restore-modal-title"
      data-testid="restore-confirm-modal"
    >
      <div className="flex max-h-[90vh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl border border-white/10 bg-[#161616] text-white shadow-2xl sm:rounded-3xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] px-5 py-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#C6FF4A]/15 text-[#C6FF4A]">
              <DatabaseBackup className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-[10px] font-extrabold uppercase tracking-widest text-[#C6FF4A]">
                KONFIRMASI PULIHKAN
              </p>
              <h2
                id="restore-modal-title"
                className="truncate font-display text-base font-extrabold text-white"
              >
                Ringkasan File Cadangan
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Tutup dialog pulihkan"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#111111] text-zinc-400 hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          <div className="flex items-center gap-2 rounded-2xl border border-white/[0.06] bg-[#111111] px-3.5 py-2.5 text-xs text-zinc-300">
            <FileJson className="h-4 w-4 shrink-0 text-[#C6FF4A]" aria-hidden="true" />
            <span className="truncate font-mono">{fileName}</span>
          </div>

          {/* Summary Counts */}
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-2xl border border-white/[0.08] bg-[#1A1A1A] p-3 text-center">
              <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                TRIP
              </p>
              <p
                data-testid="restore-summary-trips"
                className="font-mono-num mt-1 text-xl font-black text-white"
              >
                {summary.tripCount}
              </p>
            </div>

            <div className="rounded-2xl border border-white/[0.08] bg-[#1A1A1A] p-3 text-center">
              <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                ORDER
              </p>
              <p
                data-testid="restore-summary-orders"
                className="font-mono-num mt-1 text-xl font-black text-[#C6FF4A]"
              >
                {summary.orderCount}
              </p>
            </div>

            <div className="rounded-2xl border border-white/[0.08] bg-[#1A1A1A] p-3 text-center">
              <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                PENILAIAN
              </p>
              <p
                data-testid="restore-summary-evals"
                className="font-mono-num mt-1 text-xl font-black text-white"
              >
                {summary.evaluationCount}
              </p>
            </div>
          </div>

          {/* Date Span */}
          <div className="rounded-2xl border border-white/[0.08] bg-[#1A1A1A] p-4">
            <div className="flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-wider text-zinc-400">
              <CalendarRange className="h-3.5 w-3.5 text-[#C6FF4A]" aria-hidden="true" />
              <span>RENTANG TANGGAL DATA</span>
            </div>
            <div className="mt-2.5 grid grid-cols-2 gap-3 text-xs">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                  Tanggal Terlama
                </p>
                <p
                  data-testid="restore-summary-oldest"
                  className="font-mono-num mt-0.5 text-sm font-bold text-white"
                >
                  {summary.oldestDate ?? '-'}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                  Tanggal Terbaru
                </p>
                <p
                  data-testid="restore-summary-newest"
                  className="font-mono-num mt-0.5 text-sm font-bold text-white"
                >
                  {summary.newestDate ?? '-'}
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-start gap-2.5 rounded-2xl border border-amber-400/30 bg-amber-400/10 p-3.5 text-xs leading-relaxed text-amber-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p>
              <strong>Gabungkan</strong> menambahkan data baru dan melewati data yang sudah
              ada. <strong>Timpa semua</strong> mengganti data saat ini dengan isi file
              (Gemini API Key lokal tetap dipertahankan).
            </p>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="space-y-2 border-t border-white/[0.08] bg-[#141414] px-5 py-4">
          <button
            type="button"
            data-testid="restore-merge-btn"
            onClick={() => onConfirm('merge')}
            className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#C6FF4A] px-4 py-3 text-xs font-black uppercase tracking-wider text-[#111111] transition hover:brightness-95 active:scale-[0.98]"
          >
            <Layers className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Gabungkan (Lewati Duplikat)</span>
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              data-testid="restore-replace-btn"
              onClick={() => onConfirm('replace')}
              className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-2xl border border-rose-500/40 bg-rose-500/20 px-3 py-2.5 text-xs font-extrabold uppercase tracking-wider text-rose-300 transition hover:bg-rose-500/30 active:scale-[0.98]"
            >
              <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Timpa Semua</span>
            </button>

            <button
              type="button"
              onClick={onCancel}
              className="inline-flex min-h-[46px] items-center justify-center rounded-2xl border border-white/15 bg-[#111111] px-3 py-2.5 text-xs font-bold uppercase tracking-wider text-zinc-300 hover:text-white"
            >
              Batal
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
