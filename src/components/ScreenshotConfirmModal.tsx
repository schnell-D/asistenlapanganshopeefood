import React from 'react';
import {
  AlertCircle,
  Check,
  GitMerge,
  Loader2,
  Plus,
  Settings,
  X,
} from 'lucide-react';
import type { AppSettings, OrderQualityLabel } from '../types/field';
import { formatRupiah } from '../utils/fieldLogic';
import { getLabelDisplayName } from '../utils/labelConfig';
import {
  calculateTripIncomeAndRate,
  computeTripDurationBreakdown,
  shiftIsoDate,
  type ScreenshotDraftCandidate,
} from '../utils/tripLogic';
import { Badge, Button, Card, Chip } from './ui';

export type ImportModalState =
  | { status: 'closed' }
  | { status: 'error'; message: string; suggestSettings: boolean }
  | {
      status: 'processing';
      currentIndex: number;
      totalFiles: number;
      currentFileName: string;
      errors: string[];
    }
  | {
      status: 'confirm';
      candidates: ScreenshotDraftCandidate[];
      errors: string[];
    };

interface ScreenshotConfirmModalProps {
  state: ImportModalState;
  todayDateKey: string;
  settings: AppSettings;
  onUpdateCandidate: (
    draftId: string,
    updater: (prev: ScreenshotDraftCandidate) => ScreenshotDraftCandidate
  ) => void;
  onSaveAll: () => void;
  onCancel: () => void;
  onOpenSettings: () => void;
}

function getRateBadgeVariant(label: OrderQualityLabel): 'lime' | 'amber' | 'danger' {
  if (label === 'CUAN') return 'lime';
  if (label === 'STANDAR') return 'amber';
  return 'danger';
}

export const ScreenshotConfirmModal: React.FC<ScreenshotConfirmModalProps> = ({
  state,
  todayDateKey,
  settings,
  onUpdateCandidate,
  onSaveAll,
  onCancel,
  onOpenSettings,
}) => {
  if (state.status === 'closed') return null;

  const yesterdayDateKey = shiftIsoDate(todayDateKey, -1);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="screenshot-modal-title"
      data-testid="screenshot-import-modal"
      className="fixed inset-0 z-50 flex items-end justify-center bg-canvas/85 p-0 backdrop-blur-sm sm:items-center sm:p-4"
    >
      {/* Friendly Red Error Dialog */}
      {state.status === 'error' && (
        <div
          role="alert"
          data-testid="screenshot-error-dialog"
          className="w-full max-w-md rounded-t-3xl border border-danger/45 bg-card p-6 shadow-2xl sm:rounded-3xl"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-danger/45 bg-danger/15 text-danger">
                <AlertCircle className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-widest text-danger">
                  GAGAL MEMBACA SCREENSHOT
                </p>
                <h2
                  id="screenshot-modal-title"
                  className="font-display text-lg font-extrabold text-ink"
                >
                  Proses Tidak Dapat Dilanjutkan
                </h2>
              </div>
            </div>
            <button
              type="button"
              onClick={onCancel}
              aria-label="Tutup dialog error"
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-line bg-card2 text-muted transition hover:text-ink"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="mt-4 rounded-2xl border border-danger/40 bg-danger/15 p-3.5 text-sm leading-relaxed text-ink">
            {state.message}
          </div>

          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
            {state.suggestSettings && (
              <Button
                variant="primary"
                size="lg"
                data-testid="screenshot-error-settings-btn"
                onClick={onOpenSettings}
                className="flex-1"
              >
                <Settings className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Buka Pengaturan</span>
              </Button>
            )}
            <Button
              variant="secondary"
              size="lg"
              onClick={onCancel}
              className={state.suggestSettings ? '' : 'flex-1'}
            >
              Tutup
            </Button>
          </div>
        </div>
      )}

      {/* Sequential Processing Progress */}
      {state.status === 'processing' && (
        <div
          data-testid="screenshot-processing-dialog"
          className="w-full max-w-md rounded-t-3xl border border-line bg-card p-6 text-center shadow-2xl sm:rounded-3xl"
        >
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-accent/35 bg-accent/15 text-accent">
            <Loader2 className="h-7 w-7 animate-spin" aria-hidden="true" />
          </div>

          <p className="mt-4 text-[11px] font-extrabold uppercase tracking-widest text-muted">
            MEMBACA SCREENSHOT ({state.currentIndex}/{state.totalFiles})
          </p>
          <h2
            id="screenshot-modal-title"
            className="mt-1 font-display text-lg font-extrabold text-ink"
          >
            Gemini sedang memproses gambar...
          </h2>
          <p className="mt-2 truncate text-xs font-medium text-muted">
            {state.currentFileName}
          </p>
          <p className="mt-3 text-[11px] text-muted">
            Gambar dikecilkan ke maks 900px di browser dan otomatis dibuang setelah dibaca.
          </p>

          {state.errors.length > 0 && (
            <div className="mt-4 rounded-2xl border border-danger/40 bg-danger/15 p-3 text-left text-xs text-ink">
              {state.errors.map((err, i) => (
                <p key={i}>{err}</p>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Confirmation Screen */}
      {state.status === 'confirm' && (
        <div
          data-testid="screenshot-confirm-dialog"
          className="flex max-h-[92vh] w-full max-w-2xl flex-col rounded-t-3xl border border-line bg-card shadow-2xl sm:rounded-3xl"
        >
          {/* Header */}
          <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
            <div>
              <p className="text-[11px] font-extrabold uppercase tracking-widest text-muted">
                KONFIRMASI IMPOR SCREENSHOT
              </p>
              <h2
                id="screenshot-modal-title"
                className="font-display text-lg font-extrabold text-ink"
              >
                Periksa &amp; Edit Data Trip ({state.candidates.length})
              </h2>
              <p className="mt-0.5 text-xs text-muted">
                {state.candidates.filter((c) => c.included).length} dipilih untuk disimpan
                {state.candidates.some((c) => c.duplicateReason !== null)
                  ? ` · ${state.candidates.filter((c) => c.duplicateReason !== null).length} duplikat dilewati`
                  : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={onCancel}
              aria-label="Batal impor screenshot"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-line bg-card2 text-muted transition hover:text-ink"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {/* Body: Scrollable Editable Cards */}
          <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-6">
            {state.errors.length > 0 && (
              <div className="rounded-2xl border border-warn/40 bg-warn/15 p-3.5 text-xs text-ink">
                <p className="font-extrabold uppercase tracking-wider text-warn">
                  Catatan Gambar Dilewati:
                </p>
                <ul className="mt-1 space-y-1">
                  {state.errors.map((err, idx) => (
                    <li key={idx}>• {err}</li>
                  ))}
                </ul>
              </div>
            )}

            {state.candidates.map((cand, cardIdx) => {
              const durasi = computeTripDurationBreakdown({
                jamDiterima: cand.jamDiterima,
                jamTiba: cand.jamTiba,
                jamDiambil: cand.jamDiambil,
                jamSelesai: cand.jamSelesai,
              });
              const calc = calculateTripIncomeAndRate({
                sumber: cand.sumber,
                biayaPengantaran: cand.biayaPengantaran,
                tip: cand.tip,
                totalOverride: cand.total,
                poin: cand.poin,
                durasi,
                settings,
              });

              const isDuplicate = cand.duplicateReason !== null;
              const isMerge = Boolean(cand.mergeTargetId);

              return (
                <Card
                  key={cand.draftId}
                  variant={!cand.included ? 'inset' : isMerge ? 'accent' : 'inset'}
                  padding="sm"
                  data-testid={`confirm-card-${cardIdx}`}
                  className={!cand.included ? 'opacity-70' : ''}
                >
                  {/* Card Top Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="inline-flex cursor-pointer items-center gap-2.5 text-xs font-extrabold uppercase tracking-wider text-ink">
                      <input
                        type="checkbox"
                        checked={cand.included}
                        onChange={(e) =>
                          onUpdateCandidate(cand.draftId, (prev) => ({
                            ...prev,
                            included: e.target.checked,
                          }))
                        }
                        className="h-5 w-5 rounded border-line bg-card accent-accent"
                      />
                      <span>
                        {cand.sumber === 'rincian' ? 'Rincian Pesanan' : 'Riwayat Pesanan'}
                      </span>
                    </label>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {isDuplicate && (
                        <Badge variant="amber" data-testid={`duplicate-badge-${cardIdx}`}>
                          Sudah ada · dilewati
                        </Badge>
                      )}
                      {!isDuplicate && isMerge && (
                        <Badge variant="lime" data-testid={`merge-badge-${cardIdx}`}>
                          <GitMerge className="h-3 w-3" aria-hidden="true" />
                          <span>Lengkapi Riwayat</span>
                        </Badge>
                      )}
                      {cand.gabungan && <Badge variant="neutral">GABUNGAN</Badge>}
                      {cand.cod && <Badge variant="amber">COD</Badge>}
                    </div>
                  </div>

                  {isMerge && cand.mergeTargetSummary && (
                    <p className="mt-2 rounded-2xl border border-accent/35 bg-accent/10 px-3 py-2 text-[11px] text-ink">
                      Cocok dengan trip Riwayat tersimpan ({cand.mergeTargetSummary}). Menyimpan
                      akan melengkapi data tanpa membuat duplikat.
                    </p>
                  )}

                  {/* Date Picker + Quick "Kemarin" Chip */}
                  <Card variant="default" padding="sm" className="mt-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label
                        htmlFor={`cand-date-${cand.draftId}`}
                        className="text-[10px] font-extrabold uppercase tracking-wider text-muted"
                      >
                        Tanggal Trip {cand.sumber === 'rincian' ? '(Wajib cek)' : ''}
                      </label>
                      <div className="flex items-center gap-1.5">
                        <Chip
                          variant="neutral"
                          active={cand.tanggal === todayDateKey}
                          onClick={() =>
                            onUpdateCandidate(cand.draftId, (prev) => ({
                              ...prev,
                              tanggal: todayDateKey,
                            }))
                          }
                          className="min-h-[30px] px-2.5 py-1 text-[10px] uppercase tracking-wider"
                        >
                          Hari Ini
                        </Chip>
                        <Chip
                          variant="neutral"
                          data-testid={`btn-kemarin-${cardIdx}`}
                          active={cand.tanggal === yesterdayDateKey}
                          onClick={() =>
                            onUpdateCandidate(cand.draftId, (prev) => ({
                              ...prev,
                              tanggal: yesterdayDateKey,
                            }))
                          }
                          className="min-h-[30px] px-2.5 py-1 text-[10px] uppercase tracking-wider"
                        >
                          Kemarin
                        </Chip>
                      </div>
                    </div>
                    <input
                      id={`cand-date-${cand.draftId}`}
                      type="date"
                      value={cand.tanggal}
                      onChange={(e) =>
                        onUpdateCandidate(cand.draftId, (prev) => ({
                          ...prev,
                          tanggal: e.target.value || todayDateKey,
                        }))
                      }
                      className="font-mono-num mt-2 min-h-[42px] w-full rounded-2xl border border-line bg-canvas px-3 py-2 text-sm font-bold text-ink focus:border-accent focus:outline-none"
                    />
                  </Card>

                  {/* Resto & Order Number List */}
                  <div className="mt-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-muted">
                        Restoran &amp; Nomor Order
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateCandidate(cand.draftId, (prev) => ({
                            ...prev,
                            gabungan: true,
                            orders: [...prev.orders, { noPesanan: '', resto: '' }],
                          }))
                        }
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-accent hover:underline"
                      >
                        <Plus className="h-3 w-3" aria-hidden="true" />
                        <span>Tambah Resto</span>
                      </button>
                    </div>

                    {cand.orders.map((ord, ordIdx) => (
                      <div key={ordIdx} className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                        {cand.sumber === 'rincian' && (
                          <div className="sm:col-span-4">
                            <input
                              type="text"
                              aria-label={`Nomor pesanan ${ordIdx + 1}`}
                              value={ord.noPesanan}
                              onChange={(e) =>
                                onUpdateCandidate(cand.draftId, (prev) => {
                                  const nextOrders = prev.orders.map((o, i) =>
                                    i === ordIdx ? { ...o, noPesanan: e.target.value } : o
                                  );
                                  return { ...prev, orders: nextOrders };
                                })
                              }
                              placeholder="#194"
                              className="font-mono-num min-h-[42px] w-full rounded-2xl border border-line bg-card px-3 py-2 text-sm font-bold text-ink focus:border-accent focus:outline-none"
                            />
                          </div>
                        )}
                        <div className={cand.sumber === 'rincian' ? 'sm:col-span-8' : 'sm:col-span-12'}>
                          <input
                            type="text"
                            aria-label={`Nama resto ${ordIdx + 1}`}
                            value={ord.resto}
                            onChange={(e) =>
                              onUpdateCandidate(cand.draftId, (prev) => {
                                const nextOrders = prev.orders.map((o, i) =>
                                  i === ordIdx ? { ...o, resto: e.target.value } : o
                                );
                                return { ...prev, orders: nextOrders };
                              })
                            }
                            placeholder="Nama resto (boleh kosong jika ter-scroll)"
                            className="min-h-[42px] w-full rounded-2xl border border-line bg-card px-3 py-2 text-sm font-semibold text-ink placeholder:text-muted focus:border-accent focus:outline-none"
                          />
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Pendapatan / Tip / Poin */}
                  <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                    {cand.sumber === 'rincian' ? (
                      <div>
                        <label
                          htmlFor={`cand-ongkir-${cand.draftId}`}
                          className="block text-[10px] font-extrabold uppercase tracking-wider text-muted"
                        >
                          Biaya Antar (Rp)
                        </label>
                        <input
                          id={`cand-ongkir-${cand.draftId}`}
                          type="text"
                          inputMode="numeric"
                          value={String(cand.biayaPengantaran)}
                          onChange={(e) => {
                            const val = Number(e.target.value.replace(/[^0-9]/g, '')) || 0;
                            onUpdateCandidate(cand.draftId, (prev) => ({
                              ...prev,
                              biayaPengantaran: val,
                              total: val + prev.tip,
                            }));
                          }}
                          className="font-mono-num mt-1 min-h-[42px] w-full rounded-2xl border border-line bg-card px-3 py-2 text-sm font-bold text-ink focus:border-accent focus:outline-none"
                        />
                      </div>
                    ) : (
                      <div>
                        <label
                          htmlFor={`cand-total-${cand.draftId}`}
                          className="block text-[10px] font-extrabold uppercase tracking-wider text-muted"
                        >
                          Total (Rp)
                        </label>
                        <input
                          id={`cand-total-${cand.draftId}`}
                          type="text"
                          inputMode="numeric"
                          value={String(cand.total)}
                          onChange={(e) => {
                            const val = Number(e.target.value.replace(/[^0-9]/g, '')) || 0;
                            onUpdateCandidate(cand.draftId, (prev) => ({
                              ...prev,
                              total: val,
                              biayaPengantaran: Math.max(0, val - prev.tip),
                            }));
                          }}
                          className="font-mono-num mt-1 min-h-[42px] w-full rounded-2xl border border-line bg-card px-3 py-2 text-sm font-bold text-ink focus:border-accent focus:outline-none"
                        />
                      </div>
                    )}

                    <div>
                      <label
                        htmlFor={`cand-tip-${cand.draftId}`}
                        className="block text-[10px] font-extrabold uppercase tracking-wider text-muted"
                      >
                        Tip (Rp)
                      </label>
                      <input
                        id={`cand-tip-${cand.draftId}`}
                        type="text"
                        inputMode="numeric"
                        value={String(cand.tip)}
                        onChange={(e) => {
                          const tipVal = Number(e.target.value.replace(/[^0-9]/g, '')) || 0;
                          onUpdateCandidate(cand.draftId, (prev) => ({
                            ...prev,
                            tip: tipVal,
                            total: prev.biayaPengantaran + tipVal,
                          }));
                        }}
                        className="font-mono-num mt-1 min-h-[42px] w-full rounded-2xl border border-line bg-card px-3 py-2 text-sm font-bold text-ink focus:border-accent focus:outline-none"
                      />
                    </div>

                    {cand.sumber === 'rincian' && (
                      <div className="col-span-2 sm:col-span-1">
                        <label
                          htmlFor={`cand-poin-${cand.draftId}`}
                          className="block text-[10px] font-extrabold uppercase tracking-wider text-muted"
                        >
                          Poin Insentif
                        </label>
                        <input
                          id={`cand-poin-${cand.draftId}`}
                          type="text"
                          inputMode="decimal"
                          value={String(cand.poin)}
                          onChange={(e) => {
                            const cleaned = e.target.value.replace(/[^0-9.]/g, '');
                            const num = Number(cleaned);
                            onUpdateCandidate(cand.draftId, (prev) => ({
                              ...prev,
                              poin: Number.isFinite(num) ? num : 0,
                            }));
                          }}
                          className="font-mono-num mt-1 min-h-[42px] w-full rounded-2xl border border-line bg-card px-3 py-2 text-sm font-bold text-ink focus:border-accent focus:outline-none"
                        />
                      </div>
                    )}
                  </div>

                  {/* Timestamps */}
                  {cand.sumber === 'rincian' ? (
                    <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                      <div>
                        <label
                          htmlFor={`cand-diterima-${cand.draftId}`}
                          className="block text-[10px] font-bold uppercase tracking-wider text-muted"
                        >
                          Diterima
                        </label>
                        <input
                          id={`cand-diterima-${cand.draftId}`}
                          type="text"
                          value={cand.jamDiterima}
                          placeholder="HH:MM"
                          onChange={(e) =>
                            onUpdateCandidate(cand.draftId, (prev) => ({
                              ...prev,
                              jamDiterima: e.target.value,
                            }))
                          }
                          className="font-mono-num mt-1 min-h-[40px] w-full rounded-2xl border border-line bg-card px-2.5 py-1.5 text-sm font-bold text-ink focus:border-accent focus:outline-none"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor={`cand-tiba-${cand.draftId}`}
                          className="block text-[10px] font-bold uppercase tracking-wider text-muted"
                        >
                          Tiba
                        </label>
                        <input
                          id={`cand-tiba-${cand.draftId}`}
                          type="text"
                          value={cand.jamTiba}
                          placeholder="HH:MM"
                          onChange={(e) =>
                            onUpdateCandidate(cand.draftId, (prev) => ({
                              ...prev,
                              jamTiba: e.target.value,
                            }))
                          }
                          className="font-mono-num mt-1 min-h-[40px] w-full rounded-2xl border border-line bg-card px-2.5 py-1.5 text-sm font-bold text-ink focus:border-accent focus:outline-none"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor={`cand-diambil-${cand.draftId}`}
                          className="block text-[10px] font-bold uppercase tracking-wider text-muted"
                        >
                          Diambil
                        </label>
                        <input
                          id={`cand-diambil-${cand.draftId}`}
                          type="text"
                          value={cand.jamDiambil}
                          placeholder="HH:MM"
                          onChange={(e) =>
                            onUpdateCandidate(cand.draftId, (prev) => ({
                              ...prev,
                              jamDiambil: e.target.value,
                            }))
                          }
                          className="font-mono-num mt-1 min-h-[40px] w-full rounded-2xl border border-line bg-card px-2.5 py-1.5 text-sm font-bold text-ink focus:border-accent focus:outline-none"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor={`cand-selesai-${cand.draftId}`}
                          className="block text-[10px] font-bold uppercase tracking-wider text-muted"
                        >
                          Selesai
                        </label>
                        <input
                          id={`cand-selesai-${cand.draftId}`}
                          type="text"
                          value={cand.jamSelesai}
                          placeholder="HH:MM"
                          onChange={(e) =>
                            onUpdateCandidate(cand.draftId, (prev) => ({
                              ...prev,
                              jamSelesai: e.target.value,
                            }))
                          }
                          className="font-mono-num mt-1 min-h-[40px] w-full rounded-2xl border border-line bg-card px-2.5 py-1.5 text-sm font-bold text-ink focus:border-accent focus:outline-none"
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="mt-3">
                      <label
                        htmlFor={`cand-selesai-${cand.draftId}`}
                        className="block text-[10px] font-bold uppercase tracking-wider text-muted"
                      >
                        Jam Selesai
                      </label>
                      <input
                        id={`cand-selesai-${cand.draftId}`}
                        type="text"
                        value={cand.jamSelesai}
                        placeholder="HH:MM"
                        onChange={(e) =>
                          onUpdateCandidate(cand.draftId, (prev) => ({
                            ...prev,
                            jamSelesai: e.target.value,
                          }))
                        }
                        className="font-mono-num mt-1 min-h-[40px] w-full max-w-[160px] rounded-2xl border border-line bg-card px-3 py-1.5 text-sm font-bold text-ink focus:border-accent focus:outline-none"
                      />
                    </div>
                  )}

                  {/* Status Toggles (Gabungan & COD) */}
                  <div className="mt-3 flex flex-wrap items-center gap-4">
                    <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-ink">
                      <input
                        type="checkbox"
                        checked={cand.gabungan}
                        onChange={(e) =>
                          onUpdateCandidate(cand.draftId, (prev) => ({
                            ...prev,
                            gabungan: e.target.checked,
                          }))
                        }
                        className="h-4 w-4 rounded accent-accent"
                      />
                      <span>Pesanan Gabungan</span>
                    </label>

                    <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-ink">
                      <input
                        type="checkbox"
                        checked={cand.cod}
                        onChange={(e) =>
                          onUpdateCandidate(cand.draftId, (prev) => ({
                            ...prev,
                            cod: e.target.checked,
                          }))
                        }
                        className="h-4 w-4 rounded accent-accent"
                      />
                      <span>
                        Order COD
                        {cand.tagihTunai < 0 ? ` (${formatRupiah(cand.tagihTunai)})` : ''}
                      </span>
                    </label>
                  </div>

                  {/* Live Calculated Summary Strip */}
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-xs">
                    <div className="font-mono-num font-bold text-ink">
                      Total: <span className="text-accent">{formatRupiah(calc.total)}</span>
                    </div>
                    <div className="font-mono-num text-muted">
                      {durasi.total > 0 ? `${durasi.total} menit` : 'Belum ada durasi'}
                      {calc.rpPerJam > 0 ? ` · ${formatRupiah(calc.rpPerJam)}/jam` : ''}
                    </div>
                    <div>
                      {calc.label ? (
                        <Badge variant={getRateBadgeVariant(calc.label)}>
                          {getLabelDisplayName(calc.label)}
                        </Badge>
                      ) : (
                        <span className="text-[11px] font-semibold text-muted">
                          belum ada durasi
                        </span>
                      )}
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>

          {/* Sticky Footer Actions */}
          <div className="flex flex-col gap-2.5 border-t border-line bg-card px-5 py-4 pb-safe sm:flex-row sm:px-6">
            <Button
              variant="primary"
              size="lg"
              data-testid="confirm-save-all-btn"
              onClick={onSaveAll}
              disabled={state.candidates.filter((c) => c.included).length === 0}
              className="flex-1"
            >
              <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                Simpan Semua ({state.candidates.filter((c) => c.included).length})
              </span>
            </Button>
            <Button
              variant="secondary"
              size="lg"
              data-testid="confirm-cancel-btn"
              onClick={onCancel}
            >
              Batal
            </Button>
          </div>
        </div>
      )}
    </div>
  );
};
