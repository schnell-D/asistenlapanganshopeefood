import React from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  GitMerge,
  Loader2,
  Plus,
  Settings,
  Sparkles,
  X,
} from 'lucide-react';
import type { AppSettings } from '../types/field';
import { formatRupiah } from '../utils/fieldLogic';
import {
  calculateTripIncomeAndRate,
  computeTripDurationBreakdown,
  shiftIsoDate,
  type ScreenshotDraftCandidate,
} from '../utils/tripLogic';

export type ImportModalState =
  | { status: 'closed' }
  | { status: 'missing-key' }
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
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-0 backdrop-blur-sm sm:items-center sm:p-4"
    >
      {/* Missing API Key Prompt */}
      {state.status === 'missing-key' && (
        <div
          data-testid="missing-gemini-key-dialog"
          className="w-full max-w-md rounded-t-3xl border border-white/10 bg-[#1A1A1A] p-6 shadow-2xl sm:rounded-3xl"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-400">
                <AlertTriangle className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-widest text-amber-400">
                  GEMINI API KEY DIPERLUKAN
                </p>
                <h2
                  id="screenshot-modal-title"
                  className="font-display text-lg font-extrabold text-white"
                >
                  Kunci Gemini Belum Diisi
                </h2>
              </div>
            </div>
            <button
              type="button"
              onClick={onCancel}
              aria-label="Tutup dialog"
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-[#111111] text-zinc-400 hover:text-white"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <p className="mt-4 text-sm leading-relaxed text-zinc-300">
            Fitur Impor Screenshot membutuhkan <strong className="text-white">Gemini API Key</strong>.
            Environment <span className="font-mono text-xs text-[#C6FF4A]">VITE_GEMINI_API_KEY</span>{' '}
            belum terpasang dan kolom cadangan di Pengaturan masih kosong.
          </p>
          <p className="mt-2 text-xs leading-relaxed text-zinc-400">
            Buka menu <strong className="text-white">Pengaturan</strong> lalu isi kolom{' '}
            <strong className="text-white">Gemini API Key</strong> untuk langsung mengaktifkan impor
            screenshot.
          </p>

          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
            <button
              type="button"
              data-testid="go-to-settings-for-key-btn"
              onClick={onOpenSettings}
              className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#C6FF4A] px-5 py-3 text-xs font-extrabold uppercase tracking-wider text-[#111111] transition hover:brightness-95 active:scale-[0.98]"
            >
              <Settings className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Buka Pengaturan</span>
            </button>
            <button
              type="button"
              onClick={onCancel}
              className="inline-flex min-h-[48px] items-center justify-center rounded-2xl border border-white/15 bg-[#111111] px-5 py-3 text-xs font-bold uppercase tracking-wider text-zinc-300 transition hover:bg-white/10"
            >
              Tutup
            </button>
          </div>
        </div>
      )}

      {/* Friendly Red Error Dialog */}
      {state.status === 'error' && (
        <div
          role="alert"
          data-testid="screenshot-error-dialog"
          className="w-full max-w-md rounded-t-3xl border border-rose-500/40 bg-[#1A1A1A] p-6 shadow-2xl sm:rounded-3xl"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-rose-500/40 bg-rose-500/15 text-rose-400">
                <AlertCircle className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-widest text-rose-400">
                  GAGAL MEMBACA SCREENSHOT
                </p>
                <h2
                  id="screenshot-modal-title"
                  className="font-display text-lg font-extrabold text-white"
                >
                  Proses Tidak Dapat Dilanjutkan
                </h2>
              </div>
            </div>
            <button
              type="button"
              onClick={onCancel}
              aria-label="Tutup dialog error"
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-[#111111] text-zinc-400 hover:text-white"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="mt-4 rounded-2xl border border-rose-500/35 bg-rose-500/10 p-3.5 text-sm leading-relaxed text-rose-100">
            {state.message}
          </div>

          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
            {state.suggestSettings && (
              <button
                type="button"
                data-testid="screenshot-error-settings-btn"
                onClick={onOpenSettings}
                className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#C6FF4A] px-5 py-3 text-xs font-extrabold uppercase tracking-wider text-[#111111] transition hover:brightness-95 active:scale-[0.98]"
              >
                <Settings className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Buka Pengaturan</span>
              </button>
            )}
            <button
              type="button"
              onClick={onCancel}
              className={`inline-flex min-h-[48px] items-center justify-center rounded-2xl border border-white/15 bg-[#111111] px-5 py-3 text-xs font-bold uppercase tracking-wider text-zinc-300 transition hover:bg-white/10 ${
                state.suggestSettings ? '' : 'flex-1'
              }`}
            >
              Tutup
            </button>
          </div>
        </div>
      )}

      {/* Sequential Processing Progress */}
      {state.status === 'processing' && (
        <div
          data-testid="screenshot-processing-dialog"
          className="w-full max-w-md rounded-t-3xl border border-white/10 bg-[#1A1A1A] p-6 text-center shadow-2xl sm:rounded-3xl"
        >
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#C6FF4A]/15 text-[#C6FF4A]">
            <Loader2 className="h-7 w-7 animate-spin" aria-hidden="true" />
          </div>

          <p className="mt-4 text-[11px] font-extrabold uppercase tracking-widest text-[#C6FF4A]">
            MEMBACA SCREENSHOT ({state.currentIndex}/{state.totalFiles})
          </p>
          <h2
            id="screenshot-modal-title"
            className="mt-1 font-display text-lg font-extrabold text-white"
          >
            Gemini sedang memproses gambar...
          </h2>
          <p className="mt-2 truncate text-xs font-medium text-zinc-400">
            {state.currentFileName}
          </p>
          <p className="mt-3 text-[11px] text-zinc-500">
            Gambar dikecilkan ke maks 900px di browser dan otomatis dibuang setelah dibaca.
          </p>

          {state.errors.length > 0 && (
            <div className="mt-4 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-3 text-left text-xs text-rose-300">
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
          className="flex max-h-[92vh] w-full max-w-2xl flex-col rounded-t-3xl border border-white/10 bg-[#1A1A1A] shadow-2xl sm:rounded-3xl"
        >
          {/* Header */}
          <div className="flex items-start justify-between gap-3 border-b border-white/[0.08] px-5 py-4 sm:px-6">
            <div>
              <p className="text-[11px] font-extrabold uppercase tracking-widest text-[#C6FF4A]">
                KONFIRMASI IMPOR SCREENSHOT
              </p>
              <h2
                id="screenshot-modal-title"
                className="font-display text-lg font-extrabold text-white"
              >
                Periksa &amp; Edit Data Trip ({state.candidates.length})
              </h2>
              <p className="mt-0.5 text-xs text-zinc-400">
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
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#111111] text-zinc-400 hover:text-white"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {/* Body: Scrollable Editable Cards */}
          <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-6">
            {state.errors.length > 0 && (
              <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-200">
                <p className="font-extrabold uppercase tracking-wider text-amber-400">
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
                <div
                  key={cand.draftId}
                  data-testid={`confirm-card-${cardIdx}`}
                  className={`rounded-3xl border p-4 transition-colors ${
                    !cand.included
                      ? 'border-white/5 bg-[#141414] opacity-70'
                      : isMerge
                      ? 'border-[#C6FF4A]/45 bg-[#141810]'
                      : 'border-white/10 bg-[#111111]'
                  }`}
                >
                  {/* Card Top Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="inline-flex cursor-pointer items-center gap-2.5 text-xs font-extrabold uppercase tracking-wider text-white">
                      <input
                        type="checkbox"
                        checked={cand.included}
                        onChange={(e) =>
                          onUpdateCandidate(cand.draftId, (prev) => ({
                            ...prev,
                            included: e.target.checked,
                          }))
                        }
                        className="h-5 w-5 rounded border-white/20 bg-[#1A1A1A] accent-[#C6FF4A]"
                      />
                      <span>
                        {cand.sumber === 'rincian' ? 'Rincian Pesanan' : 'Riwayat Pesanan'}
                      </span>
                    </label>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {isDuplicate && (
                        <span
                          data-testid={`duplicate-badge-${cardIdx}`}
                          className="rounded-lg bg-amber-500/20 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-amber-300"
                        >
                          Sudah ada · dilewati
                        </span>
                      )}
                      {!isDuplicate && isMerge && (
                        <span
                          data-testid={`merge-badge-${cardIdx}`}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#C6FF4A] px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-[#111111]"
                        >
                          <GitMerge className="h-3 w-3" aria-hidden="true" />
                          <span>Lengkapi Riwayat</span>
                        </span>
                      )}
                      {cand.gabungan && (
                        <span className="rounded-lg border border-sky-400/40 bg-sky-400/15 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-sky-300">
                          GABUNGAN
                        </span>
                      )}
                      {cand.cod && (
                        <span className="rounded-lg border border-amber-400/40 bg-amber-400/15 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
                          COD
                        </span>
                      )}
                    </div>
                  </div>

                  {isMerge && cand.mergeTargetSummary && (
                    <p className="mt-2 rounded-xl border border-[#C6FF4A]/25 bg-[#C6FF4A]/10 px-3 py-2 text-[11px] text-[#E6FFAD]">
                      Cocok dengan trip Riwayat tersimpan ({cand.mergeTargetSummary}). Menyimpan
                      akan melengkapi data tanpa membuat duplikat.
                    </p>
                  )}

                  {/* Date Picker + Quick "Kemarin" Button */}
                  <div className="mt-3 rounded-2xl border border-white/[0.07] bg-[#1A1A1A] p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label
                        htmlFor={`cand-date-${cand.draftId}`}
                        className="text-[10px] font-extrabold uppercase tracking-wider text-zinc-400"
                      >
                        Tanggal Trip {cand.sumber === 'rincian' ? '(Wajib cek)' : ''}
                      </label>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateCandidate(cand.draftId, (prev) => ({
                              ...prev,
                              tanggal: todayDateKey,
                            }))
                          }
                          className={`rounded-lg px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider transition ${
                            cand.tanggal === todayDateKey
                              ? 'bg-[#C6FF4A] text-[#111111]'
                              : 'border border-white/15 bg-[#111111] text-zinc-300 hover:text-white'
                          }`}
                        >
                          Hari Ini
                        </button>
                        <button
                          type="button"
                          data-testid={`btn-kemarin-${cardIdx}`}
                          onClick={() =>
                            onUpdateCandidate(cand.draftId, (prev) => ({
                              ...prev,
                              tanggal: yesterdayDateKey,
                            }))
                          }
                          className={`rounded-lg px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider transition ${
                            cand.tanggal === yesterdayDateKey
                              ? 'bg-[#C6FF4A] text-[#111111]'
                              : 'border border-white/15 bg-[#111111] text-zinc-300 hover:text-white'
                          }`}
                        >
                          Kemarin
                        </button>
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
                      className="font-mono-num mt-2 min-h-[42px] w-full rounded-xl border border-white/10 bg-[#111111] px-3 py-2 text-sm font-bold text-white focus:border-[#C6FF4A] focus:outline-none"
                    />
                  </div>

                  {/* Resto & Order Number List */}
                  <div className="mt-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-zinc-400">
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
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-[#C6FF4A] hover:underline"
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
                              className="font-mono-num min-h-[42px] w-full rounded-xl border border-white/10 bg-[#1A1A1A] px-3 py-2 text-sm font-bold text-white focus:border-[#C6FF4A] focus:outline-none"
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
                            className="min-h-[42px] w-full rounded-xl border border-white/10 bg-[#1A1A1A] px-3 py-2 text-sm font-semibold text-white placeholder:text-zinc-500 focus:border-[#C6FF4A] focus:outline-none"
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
                          className="block text-[10px] font-extrabold uppercase tracking-wider text-zinc-400"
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
                          className="font-mono-num mt-1 min-h-[42px] w-full rounded-xl border border-white/10 bg-[#1A1A1A] px-3 py-2 text-sm font-bold text-white focus:border-[#C6FF4A] focus:outline-none"
                        />
                      </div>
                    ) : (
                      <div>
                        <label
                          htmlFor={`cand-total-${cand.draftId}`}
                          className="block text-[10px] font-extrabold uppercase tracking-wider text-zinc-400"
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
                          className="font-mono-num mt-1 min-h-[42px] w-full rounded-xl border border-white/10 bg-[#1A1A1A] px-3 py-2 text-sm font-bold text-white focus:border-[#C6FF4A] focus:outline-none"
                        />
                      </div>
                    )}

                    <div>
                      <label
                        htmlFor={`cand-tip-${cand.draftId}`}
                        className="block text-[10px] font-extrabold uppercase tracking-wider text-zinc-400"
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
                        className="font-mono-num mt-1 min-h-[42px] w-full rounded-xl border border-white/10 bg-[#1A1A1A] px-3 py-2 text-sm font-bold text-white focus:border-[#C6FF4A] focus:outline-none"
                      />
                    </div>

                    {cand.sumber === 'rincian' && (
                      <div className="col-span-2 sm:col-span-1">
                        <label
                          htmlFor={`cand-poin-${cand.draftId}`}
                          className="block text-[10px] font-extrabold uppercase tracking-wider text-zinc-400"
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
                          className="font-mono-num mt-1 min-h-[42px] w-full rounded-xl border border-white/10 bg-[#1A1A1A] px-3 py-2 text-sm font-bold text-white focus:border-[#C6FF4A] focus:outline-none"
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
                          className="block text-[10px] font-bold uppercase tracking-wider text-zinc-400"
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
                          className="font-mono-num mt-1 min-h-[40px] w-full rounded-xl border border-white/10 bg-[#1A1A1A] px-2.5 py-1.5 text-sm font-bold text-white focus:border-[#C6FF4A] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor={`cand-tiba-${cand.draftId}`}
                          className="block text-[10px] font-bold uppercase tracking-wider text-zinc-400"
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
                          className="font-mono-num mt-1 min-h-[40px] w-full rounded-xl border border-white/10 bg-[#1A1A1A] px-2.5 py-1.5 text-sm font-bold text-white focus:border-[#C6FF4A] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor={`cand-diambil-${cand.draftId}`}
                          className="block text-[10px] font-bold uppercase tracking-wider text-zinc-400"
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
                          className="font-mono-num mt-1 min-h-[40px] w-full rounded-xl border border-white/10 bg-[#1A1A1A] px-2.5 py-1.5 text-sm font-bold text-white focus:border-[#C6FF4A] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor={`cand-selesai-${cand.draftId}`}
                          className="block text-[10px] font-bold uppercase tracking-wider text-zinc-400"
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
                          className="font-mono-num mt-1 min-h-[40px] w-full rounded-xl border border-white/10 bg-[#1A1A1A] px-2.5 py-1.5 text-sm font-bold text-white focus:border-[#C6FF4A] focus:outline-none"
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="mt-3">
                      <label
                        htmlFor={`cand-selesai-${cand.draftId}`}
                        className="block text-[10px] font-bold uppercase tracking-wider text-zinc-400"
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
                        className="font-mono-num mt-1 min-h-[40px] w-full max-w-[160px] rounded-xl border border-white/10 bg-[#1A1A1A] px-3 py-1.5 text-sm font-bold text-white focus:border-[#C6FF4A] focus:outline-none"
                      />
                    </div>
                  )}

                  {/* Status Toggles (Gabungan & COD) */}
                  <div className="mt-3 flex flex-wrap items-center gap-4">
                    <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-zinc-300">
                      <input
                        type="checkbox"
                        checked={cand.gabungan}
                        onChange={(e) =>
                          onUpdateCandidate(cand.draftId, (prev) => ({
                            ...prev,
                            gabungan: e.target.checked,
                          }))
                        }
                        className="h-4 w-4 rounded accent-sky-400"
                      />
                      <span>Pesanan Gabungan</span>
                    </label>

                    <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-zinc-300">
                      <input
                        type="checkbox"
                        checked={cand.cod}
                        onChange={(e) =>
                          onUpdateCandidate(cand.draftId, (prev) => ({
                            ...prev,
                            cod: e.target.checked,
                          }))
                        }
                        className="h-4 w-4 rounded accent-amber-400"
                      />
                      <span>
                        Order COD
                        {cand.tagihTunai < 0 ? ` (${formatRupiah(cand.tagihTunai)})` : ''}
                      </span>
                    </label>
                  </div>

                  {/* Live Calculated Summary Strip */}
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.08] pt-3 text-xs">
                    <div className="font-mono-num font-bold text-white">
                      Total: <span className="text-[#C6FF4A]">{formatRupiah(calc.total)}</span>
                    </div>
                    <div className="font-mono-num text-zinc-300">
                      {durasi.total > 0 ? `${durasi.total} menit` : 'Belum ada durasi'}
                      {calc.rpPerJam > 0 ? ` · ${formatRupiah(calc.rpPerJam)}/jam` : ''}
                    </div>
                    <div>
                      {calc.label ? (
                        <span
                          className={`rounded-lg px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${
                            calc.label === 'EMAS'
                              ? 'bg-[#C6FF4A] text-[#111111]'
                              : calc.label === 'BAGUS'
                              ? 'bg-sky-400 text-[#111111]'
                              : 'bg-rose-500/20 text-rose-300'
                          }`}
                        >
                          {calc.label}
                        </span>
                      ) : (
                        <span className="text-[11px] font-semibold text-zinc-500">
                          belum ada durasi
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Sticky Footer Actions */}
          <div className="flex flex-col gap-2.5 border-t border-white/[0.08] bg-[#1A1A1A] px-5 py-4 pb-safe sm:flex-row sm:px-6">
            <button
              type="button"
              data-testid="confirm-save-all-btn"
              onClick={onSaveAll}
              disabled={state.candidates.filter((c) => c.included).length === 0}
              className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#C6FF4A] px-5 py-3 text-xs font-extrabold uppercase tracking-wider text-[#111111] transition hover:brightness-95 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                Simpan Semua ({state.candidates.filter((c) => c.included).length})
              </span>
            </button>
            <button
              type="button"
              data-testid="confirm-cancel-btn"
              onClick={onCancel}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-white/15 bg-[#111111] px-5 py-3 text-xs font-bold uppercase tracking-wider text-zinc-300 transition hover:bg-white/10"
            >
              <Sparkles className="hidden" aria-hidden="true" />
              <span>Batal</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
