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
import { Button, Card } from './ui';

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
      className="fixed inset-0 z-50 flex items-end justify-center bg-canvas/85 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="restore-modal-title"
      data-testid="restore-confirm-modal"
    >
      <div className="flex max-h-[90vh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl border border-line bg-card text-ink shadow-2xl sm:rounded-3xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl border border-line bg-card2 text-muted">
              <DatabaseBackup className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-[10px] font-extrabold uppercase tracking-widest text-muted">
                KONFIRMASI PULIHKAN
              </p>
              <h2
                id="restore-modal-title"
                className="truncate font-display text-base font-extrabold text-ink"
              >
                Ringkasan File Cadangan
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Tutup dialog pulihkan"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-line bg-card2 text-muted transition hover:text-ink"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          <Card variant="inset" padding="sm" className="flex items-center gap-2 text-xs text-ink">
            <FileJson className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
            <span className="truncate font-mono-num">{fileName}</span>
          </Card>

          {/* Summary Counts */}
          <div className="grid grid-cols-3 gap-2">
            <Card variant="elevated" padding="sm" className="text-center">
              <p className="text-[10px] font-bold uppercase tracking-wider text-muted">
                TRIP
              </p>
              <p
                data-testid="restore-summary-trips"
                className="font-mono-num mt-1 text-xl font-black text-ink"
              >
                {summary.tripCount}
              </p>
            </Card>

            <Card variant="elevated" padding="sm" className="text-center">
              <p className="text-[10px] font-bold uppercase tracking-wider text-muted">
                ORDER
              </p>
              <p
                data-testid="restore-summary-orders"
                className="font-mono-num mt-1 text-xl font-black text-accent"
              >
                {summary.orderCount}
              </p>
            </Card>

            <Card variant="elevated" padding="sm" className="text-center">
              <p className="text-[10px] font-bold uppercase tracking-wider text-muted">
                PENILAIAN
              </p>
              <p
                data-testid="restore-summary-evals"
                className="font-mono-num mt-1 text-xl font-black text-ink"
              >
                {summary.evaluationCount}
              </p>
            </Card>
          </div>

          {/* Date Span */}
          <Card variant="elevated" padding="sm">
            <div className="flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-wider text-muted">
              <CalendarRange className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
              <span>RENTANG TANGGAL DATA</span>
            </div>
            <div className="mt-2.5 grid grid-cols-2 gap-3 text-xs">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">
                  Tanggal Terlama
                </p>
                <p
                  data-testid="restore-summary-oldest"
                  className="font-mono-num mt-0.5 text-sm font-bold text-ink"
                >
                  {summary.oldestDate ?? '-'}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">
                  Tanggal Terbaru
                </p>
                <p
                  data-testid="restore-summary-newest"
                  className="font-mono-num mt-0.5 text-sm font-bold text-ink"
                >
                  {summary.newestDate ?? '-'}
                </p>
              </div>
            </div>
          </Card>

          <div className="flex items-start gap-2.5 rounded-2xl border border-warn/40 bg-warn/10 p-3.5 text-xs leading-relaxed text-ink">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warn" aria-hidden="true" />
            <p>
              <strong>Gabungkan</strong> menambahkan data baru dan melewati data yang sudah
              ada. <strong>Timpa semua</strong> mengganti data saat ini dengan isi file
              (Gemini API Key lokal tetap dipertahankan).
            </p>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="space-y-2 border-t border-line bg-card2 px-5 py-4">
          <Button
            variant="primary"
            fullWidth
            size="lg"
            data-testid="restore-merge-btn"
            onClick={() => onConfirm('merge')}
          >
            <Layers className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Gabungkan (Lewati Duplikat)</span>
          </Button>

          <div className="grid grid-cols-2 gap-2">
            <Button
              variant="danger"
              size="md"
              data-testid="restore-replace-btn"
              onClick={() => onConfirm('replace')}
            >
              <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Timpa Semua</span>
            </Button>

            <Button variant="secondary" size="md" onClick={onCancel}>
              Batal
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};
