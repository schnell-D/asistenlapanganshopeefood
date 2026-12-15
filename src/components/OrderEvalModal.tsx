import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  Edit3,
  KeyRound,
  Loader2,
  Settings,
  ThumbsDown,
  ThumbsUp,
  Timer,
  X,
} from 'lucide-react';
import type {
  AppSettings,
  OrderEvalMode,
  PopupEvaluationDecision,
  PopupExtractionData,
  Trip,
} from '../types/field';
import { formatRupiah } from '../utils/fieldLogic';
import {
  estimatePopupEvaluation,
  type PopupEvaluationComputed,
} from '../utils/orderEvalLogic';

export type OrderEvalModalState =
  | { status: 'closed' }
  | { status: 'missing-key' }
  | { status: 'error'; message: string; suggestSettings: boolean }
  | { status: 'processing'; fileName: string }
  | {
      status: 'result';
      popup: PopupExtractionData;
      mode: OrderEvalMode;
      durationMs: number;
    };

interface OrderEvalModalProps {
  state: OrderEvalModalState;
  trips: Trip[];
  settings: AppSettings;
  onChangeMode: (mode: OrderEvalMode) => void;
  onUpdatePopup: (nextPopup: PopupExtractionData) => void;
  onDecide: (
    decision: PopupEvaluationDecision,
    computed: PopupEvaluationComputed
  ) => void;
  onCancel: () => void;
  onOpenSettings: () => void;
}

function parseOptionalNumber(raw: string): number | null {
  const cleaned = raw.trim().replace(',', '.');
  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) && num >= 0 ? num : null;
}

function parseOptionalInt(raw: string): number | null {
  const digits = raw.replace(/[^0-9]/g, '');
  if (!digits) return null;
  return Number(digits);
}

export const OrderEvalModal: React.FC<OrderEvalModalProps> = ({
  state,
  trips,
  settings,
  onChangeMode,
  onUpdatePopup,
  onDecide,
  onCancel,
  onOpenSettings,
}) => {
  const [isEditing, setIsEditing] = useState(false);

  // Koreksi form state
  const [restoInput, setRestoInput] = useState('');
  const [tarifInput, setTarifInput] = useState('');
  const [tipInput, setTipInput] = useState('');
  const [estimasiInput, setEstimasiInput] = useState('');
  const [jemputInput, setJemputInput] = useState('');
  const [antarInput, setAntarInput] = useState('');
  const [jumlahOrderInput, setJumlahOrderInput] = useState('1');
  const [codInput, setCodInput] = useState(false);
  const [gabunganInput, setGabunganInput] = useState(false);

  useEffect(() => {
    if (state.status !== 'result') {
      setIsEditing(false);
      return;
    }
    const p = state.popup;
    setIsEditing(false);
    setRestoInput((p.resto ?? []).join(', '));
    setTarifInput(p.tarif !== null ? String(p.tarif) : '');
    setTipInput(p.tip !== null ? String(p.tip) : '');
    setEstimasiInput(p.estimasiMenit !== null ? String(p.estimasiMenit) : '');
    setJemputInput(p.jarakJemputKm !== null ? String(p.jarakJemputKm) : '');
    setAntarInput(p.jarakAntarKm !== null ? String(p.jarakAntarKm) : '');
    setJumlahOrderInput(
      p.jumlahOrder !== null ? String(p.jumlahOrder) : p.gabungan ? '2' : '1'
    );
    setCodInput(Boolean(p.cod));
    setGabunganInput(Boolean(p.gabungan));
  }, [state.status, state.status === 'result' ? state.popup : null]);

  const computed = useMemo(() => {
    if (state.status !== 'result') return null;
    return estimatePopupEvaluation({
      popup: state.popup,
      mode: state.mode,
      trips,
      settings,
    });
  }, [state, trips, settings]);

  if (state.status === 'closed') return null;

  const handleApplyKoreksi = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedRestos = restoInput
      .split(/[,+]/)
      .map((s) => s.trim())
      .filter(Boolean);
    const parsedJumlah = parseOptionalInt(jumlahOrderInput);

    onUpdatePopup({
      tarif: parseOptionalInt(tarifInput),
      tip: parseOptionalInt(tipInput),
      cod: codInput,
      gabungan: gabunganInput || (parsedJumlah !== null && parsedJumlah > 1),
      jumlahOrder: parsedJumlah,
      resto: parsedRestos.length > 0 ? parsedRestos : null,
      jarakJemputKm: parseOptionalNumber(jemputInput),
      jarakAntarKm: parseOptionalNumber(antarInput),
      estimasiMenit: parseOptionalInt(estimasiInput),
    });
    setIsEditing(false);
  };

  // Label styles strictly per Tahap 3 spec:
  // EMAS = gold/amber, BAGUS = green, SAMPAH = red
  const getLabelBadgeClass = (label: 'EMAS' | 'BAGUS' | 'SAMPAH') => {
    if (label === 'EMAS') {
      return 'border-amber-400/60 bg-amber-400/20 text-amber-300';
    }
    if (label === 'BAGUS') {
      return 'border-emerald-400/60 bg-emerald-500/20 text-emerald-300';
    }
    return 'border-rose-500/60 bg-rose-500/20 text-rose-300';
  };

  const getConfidenceBadgeClass = (tier: 'Tinggi' | 'Sedang' | 'Rendah') => {
    if (tier === 'Tinggi') {
      return 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40';
    }
    if (tier === 'Sedang') {
      return 'bg-amber-400/20 text-amber-300 border-amber-400/40';
    }
    return 'bg-rose-500/20 text-rose-300 border-rose-500/40';
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="order-eval-modal-title"
      data-testid="order-eval-modal"
    >
      <div className="flex max-h-[92vh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl border border-white/10 bg-[#161616] text-white shadow-2xl sm:rounded-3xl">
        {/* Missing API Key */}
        {state.status === 'missing-key' && (
          <div className="p-6">
            <div className="flex items-start justify-between gap-3">
              <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-400/15 text-amber-300 border border-amber-400/30">
                <KeyRound className="h-6 w-6" aria-hidden="true" />
              </span>
              <button
                type="button"
                onClick={onCancel}
                aria-label="Tutup dialog"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-[#111111] text-zinc-400 hover:text-white"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <h2
              id="order-eval-modal-title"
              className="mt-4 font-display text-lg font-extrabold text-white"
            >
              Gemini API Key belum diatur
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-zinc-300">
              Untuk membaca popup order dengan <strong>Nilai Order</strong>, isi terlebih
              dahulu <strong>Gemini API Key</strong> di halaman Pengaturan (atau pasang{' '}
              <span className="font-mono text-xs">VITE_GEMINI_API_KEY</span>).
            </p>
            <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
              <button
                type="button"
                onClick={onOpenSettings}
                className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#C6FF4A] px-4 py-3 text-xs font-extrabold uppercase tracking-wider text-[#111111] transition hover:brightness-95"
              >
                <Settings className="h-4 w-4" aria-hidden="true" />
                <span>Buka Pengaturan</span>
              </button>
              <button
                type="button"
                onClick={onCancel}
                className="inline-flex min-h-[48px] items-center justify-center rounded-2xl border border-white/15 bg-[#111111] px-4 py-3 text-xs font-bold uppercase tracking-wider text-zinc-300 hover:text-white"
              >
                Tutup
              </button>
            </div>
          </div>
        )}

        {/* Friendly Red Error State */}
        {state.status === 'error' && (
          <div className="p-6" role="alert" data-testid="order-eval-error-dialog">
            <div className="flex items-start justify-between gap-3">
              <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-rose-500/40 bg-rose-500/15 text-rose-400">
                <AlertCircle className="h-6 w-6" aria-hidden="true" />
              </span>
              <button
                type="button"
                onClick={onCancel}
                aria-label="Tutup dialog error"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-[#111111] text-zinc-400 hover:text-white"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <p className="mt-4 text-[11px] font-extrabold uppercase tracking-widest text-rose-400">
              GAGAL MENILAI ORDER
            </p>
            <h2
              id="order-eval-modal-title"
              className="mt-1 font-display text-lg font-extrabold text-white"
            >
              Popup Tidak Dapat Diproses
            </h2>
            <div className="mt-3 rounded-2xl border border-rose-500/35 bg-rose-500/10 p-3.5 text-sm leading-relaxed text-rose-100">
              {state.message}
            </div>
            <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
              {state.suggestSettings && (
                <button
                  type="button"
                  data-testid="order-eval-error-settings-btn"
                  onClick={onOpenSettings}
                  className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#C6FF4A] px-4 py-3 text-xs font-extrabold uppercase tracking-wider text-[#111111] transition hover:brightness-95"
                >
                  <Settings className="h-4 w-4" aria-hidden="true" />
                  <span>Buka Pengaturan</span>
                </button>
              )}
              <button
                type="button"
                onClick={onCancel}
                className={`inline-flex min-h-[48px] items-center justify-center rounded-2xl border border-white/15 bg-[#111111] px-4 py-3 text-xs font-bold uppercase tracking-wider text-zinc-300 hover:text-white ${
                  state.suggestSettings ? '' : 'flex-1'
                }`}
              >
                Tutup
              </button>
            </div>
          </div>
        )}

        {/* Fast Processing State */}
        {state.status === 'processing' && (
          <div className="p-8 text-center" data-testid="order-eval-processing">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#C6FF4A]/15 text-[#C6FF4A] border border-[#C6FF4A]/30">
              <Loader2 className="h-7 w-7 animate-spin" aria-hidden="true" />
            </div>
            <h2
              id="order-eval-modal-title"
              className="mt-4 font-display text-lg font-extrabold text-white"
            >
              Menilai Popup Order…
            </h2>
            <p className="mt-1.5 truncate text-xs font-medium text-zinc-400">
              {state.fileName}
            </p>
            <p className="mt-3 text-xs text-zinc-500">
              Mengecilkan gambar (≤700px) &amp; membaca tawaran order. Gambar tidak disimpan.
            </p>
          </div>
        )}

        {/* Result Card & Koreksi Screen */}
        {state.status === 'result' && computed && (
          <>
            {/* Top Header */}
            <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] px-5 py-3.5">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-extrabold uppercase tracking-widest text-[#C6FF4A]">
                  {isEditing ? 'KOREKSI DATA ORDER' : 'PENILAI ORDER'}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <span
                  data-testid="order-eval-elapsed"
                  className="font-mono-num inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#111111] px-2.5 py-1 text-[11px] font-bold text-zinc-300"
                >
                  <Timer className="h-3 w-3 text-[#C6FF4A]" aria-hidden="true" />
                  <span>{(state.durationMs / 1000).toFixed(1)} s</span>
                </span>
                <button
                  type="button"
                  onClick={onCancel}
                  aria-label="Tutup kartu penilaian"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-[#111111] text-zinc-400 hover:text-white"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-5">
              {!isEditing ? (
                <div className="space-y-4">
                  {/* Mode Switcher: Order baru | Tambahan di resto */}
                  <div
                    role="group"
                    aria-label="Mode penilaian order"
                    className="grid grid-cols-2 gap-1.5 rounded-2xl border border-white/10 bg-[#111111] p-1"
                  >
                    <button
                      type="button"
                      data-testid="mode-order-baru-btn"
                      onClick={() => onChangeMode('baru')}
                      className={`min-h-[40px] rounded-xl px-3 py-2 text-[11px] font-extrabold uppercase tracking-wider transition ${
                        state.mode === 'baru'
                          ? 'bg-[#C6FF4A] text-[#111111]'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      Order baru
                    </button>
                    <button
                      type="button"
                      data-testid="mode-tambahan-btn"
                      onClick={() => onChangeMode('tambahan')}
                      className={`min-h-[40px] rounded-xl px-3 py-2 text-[11px] font-extrabold uppercase tracking-wider transition ${
                        state.mode === 'tambahan'
                          ? 'bg-[#C6FF4A] text-[#111111]'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      Tambahan di resto
                    </button>
                  </div>

                  {/* Hero Summary: Resto, Tarif, Colored Label, Chips */}
                  <div className="rounded-3xl border border-white/[0.08] bg-[#1A1A1A] p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <h2
                          id="order-eval-modal-title"
                          data-testid="order-eval-resto"
                          className="text-base font-extrabold leading-snug text-white"
                        >
                          {computed.restoDisplay}
                        </h2>
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          {computed.cod && (
                            <span
                              data-testid="order-eval-chip-cod"
                              className="rounded-md border border-amber-400/50 bg-amber-400/20 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-amber-300"
                            >
                              COD
                            </span>
                          )}
                          {computed.gabungan && (
                            <span
                              data-testid="order-eval-chip-gabungan"
                              className="rounded-md border border-sky-400/50 bg-sky-400/20 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-sky-300"
                            >
                              GABUNGAN{computed.jumlahOrder > 1 ? ` (${computed.jumlahOrder})` : ''}
                            </span>
                          )}
                        </div>
                      </div>

                      <span
                        data-testid="order-eval-label"
                        className={`shrink-0 rounded-xl border px-3 py-1.5 text-sm font-black uppercase tracking-wider ${getLabelBadgeClass(
                          computed.label
                        )}`}
                      >
                        {computed.label}
                      </span>
                    </div>

                    {/* Large Tarif */}
                    <div className="mt-3 flex items-baseline justify-between gap-2 border-t border-white/[0.06] pt-3">
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                          TARIF DITAWARKAN
                        </p>
                        <p
                          data-testid="order-eval-tarif"
                          className="font-mono-num text-3xl font-black tracking-tight text-white"
                        >
                          {computed.tarif !== null ? formatRupiah(computed.tarif) : '-'}
                        </p>
                      </div>
                      {computed.tip > 0 && (
                        <span className="font-mono-num rounded-lg border border-emerald-400/30 bg-emerald-500/15 px-2.5 py-1 text-xs font-bold text-emerald-300">
                          + Tip {formatRupiah(computed.tip)}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Mini Grid: TARIF | EST. DURASI | Rp/JAM + BBM / BERSIH */}
                  <div className="grid grid-cols-3 gap-2">
                    <div className="rounded-2xl border border-white/[0.08] bg-[#1A1A1A] p-3">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                        TARIF
                      </p>
                      <p className="font-mono-num mt-1 text-sm font-extrabold text-white">
                        {computed.tarif !== null ? formatRupiah(computed.grossTarif) : '-'}
                      </p>
                    </div>

                    <div className="rounded-2xl border border-white/[0.08] bg-[#1A1A1A] p-3">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                        EST. DURASI
                      </p>
                      <p
                        data-testid="order-eval-duration"
                        className="font-mono-num mt-1 text-sm font-extrabold text-white"
                      >
                        {computed.estimasiMenit} mnt
                      </p>
                    </div>

                    <div className="rounded-2xl border border-white/[0.08] bg-[#1A1A1A] p-3">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                        Rp/JAM
                      </p>
                      <p
                        data-testid="order-eval-rp-per-jam"
                        className="font-mono-num mt-1 text-sm font-extrabold text-[#C6FF4A]"
                      >
                        {computed.rpPerJam > 0 ? formatRupiah(computed.rpPerJam) : '-'}
                      </p>
                    </div>
                  </div>

                  {/* Fuel & Net Tarif Strip */}
                  <div className="grid grid-cols-2 gap-2">
                    <div className="rounded-2xl border border-white/[0.06] bg-[#111111] px-3.5 py-2.5">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                        EST. BBM{' '}
                        {computed.totalJarakKm !== null ? `(${computed.totalJarakKm} km)` : ''}
                      </p>
                      <p
                        data-testid="order-eval-bbm"
                        className="font-mono-num mt-0.5 text-xs font-extrabold text-zinc-200"
                      >
                        {computed.bbmRp !== null ? formatRupiah(computed.bbmRp) : '-'}
                      </p>
                    </div>
                    <div className="rounded-2xl border border-white/[0.06] bg-[#111111] px-3.5 py-2.5">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                        TARIF BERSIH
                      </p>
                      <p
                        data-testid="order-eval-tarif-bersih"
                        className="font-mono-num mt-0.5 text-xs font-extrabold text-white"
                      >
                        {computed.tarifBersihRp !== null
                          ? formatRupiah(computed.tarifBersihRp)
                          : '-'}
                      </p>
                    </div>
                  </div>

                  {/* REKOMENDASI Box with Score & Short Reasons */}
                  <div className="rounded-3xl border border-white/[0.08] bg-[#1A1A1A] p-4">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-[10px] font-extrabold uppercase tracking-widest text-zinc-400">
                          REKOMENDASI
                        </p>
                        <p
                          data-testid="order-eval-rekomendasi"
                          className={`mt-0.5 text-xl font-black uppercase tracking-wider ${
                            computed.rekomendasi === 'AMBIL'
                              ? 'text-emerald-400'
                              : 'text-rose-400'
                          }`}
                        >
                          {computed.rekomendasi}
                        </p>
                      </div>

                      <div className="text-right">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                          SKOR
                        </p>
                        <p
                          data-testid="order-eval-skor"
                          className="font-mono-num text-xl font-black text-white"
                        >
                          {computed.skor}
                          <span className="text-xs font-bold text-zinc-500">/100</span>
                        </p>
                      </div>
                    </div>

                    <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-[#111111]">
                      <div
                        className={`h-full rounded-full transition-all ${
                          computed.label === 'EMAS'
                            ? 'bg-amber-400'
                            : computed.label === 'BAGUS'
                            ? 'bg-emerald-400'
                            : 'bg-rose-500'
                        }`}
                        style={{ width: `${computed.skor}%` }}
                      />
                    </div>

                    <ul
                      data-testid="order-eval-reasons"
                      className="mt-3 space-y-1.5 text-xs leading-relaxed text-zinc-300"
                    >
                      {computed.alasan.map((item, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#C6FF4A]" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Keyakinan Row */}
                  <div className="flex items-center justify-between gap-3 rounded-2xl border border-white/[0.06] bg-[#111111] px-3.5 py-2.5">
                    <div className="min-w-0">
                      <p className="text-[10px] font-extrabold uppercase tracking-wider text-zinc-400">
                        KEYAKINAN
                      </p>
                      <p className="truncate text-[11px] text-zinc-400">
                        {computed.confidenceDetail}
                      </p>
                    </div>
                    <span
                      data-testid="order-eval-confidence"
                      className={`shrink-0 rounded-lg border px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-wider ${getConfidenceBadgeClass(
                        computed.confidence
                      )}`}
                    >
                      {computed.confidence}
                    </span>
                  </div>

                  {computed.tarif === null && (
                    <div className="flex items-center gap-2 rounded-2xl border border-amber-400/30 bg-amber-400/10 px-3.5 py-2.5 text-xs text-amber-200">
                      <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Tarif tidak terbaca otomatis. Tekan Koreksi untuk mengisi manual.</span>
                    </div>
                  )}
                </div>
              ) : (
                /* Koreksi Edit Screen */
                <form
                  id="order-koreksi-form"
                  onSubmit={handleApplyKoreksi}
                  className="space-y-3.5"
                  data-testid="order-eval-koreksi-form"
                >
                  <div>
                    <label
                      htmlFor="koreksi-resto"
                      className="block text-[10px] font-bold uppercase tracking-wider text-zinc-400"
                    >
                      Nama Resto (pisahkan koma jika gabungan)
                    </label>
                    <input
                      id="koreksi-resto"
                      type="text"
                      value={restoInput}
                      onChange={(e) => setRestoInput(e.target.value)}
                      placeholder="Contoh: HokBen Pajajaran"
                      className="mt-1 min-h-[44px] w-full rounded-xl border border-white/10 bg-[#111111] px-3 py-2 text-sm font-semibold text-white focus:border-[#C6FF4A] focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label
                        htmlFor="koreksi-tarif"
                        className="block text-[10px] font-bold uppercase tracking-wider text-zinc-400"
                      >
                        Tarif Total (Rp)
                      </label>
                      <input
                        id="koreksi-tarif"
                        data-testid="koreksi-tarif-input"
                        type="text"
                        inputMode="numeric"
                        value={tarifInput}
                        onChange={(e) => setTarifInput(e.target.value.replace(/[^0-9]/g, ''))}
                        placeholder="12000"
                        className="font-mono-num mt-1 min-h-[44px] w-full rounded-xl border border-white/10 bg-[#111111] px-3 py-2 text-sm font-bold text-white focus:border-[#C6FF4A] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="koreksi-tip"
                        className="block text-[10px] font-bold uppercase tracking-wider text-zinc-400"
                      >
                        Tip (Rp, opsional)
                      </label>
                      <input
                        id="koreksi-tip"
                        type="text"
                        inputMode="numeric"
                        value={tipInput}
                        onChange={(e) => setTipInput(e.target.value.replace(/[^0-9]/g, ''))}
                        placeholder="0"
                        className="font-mono-num mt-1 min-h-[44px] w-full rounded-xl border border-white/10 bg-[#111111] px-3 py-2 text-sm font-bold text-white focus:border-[#C6FF4A] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label
                        htmlFor="koreksi-estimasi"
                        className="block text-[10px] font-bold uppercase tracking-wider text-zinc-400"
                      >
                        Estimasi Menit (kosong = otomatis)
                      </label>
                      <input
                        id="koreksi-estimasi"
                        type="text"
                        inputMode="numeric"
                        value={estimasiInput}
                        onChange={(e) => setEstimasiInput(e.target.value.replace(/[^0-9]/g, ''))}
                        placeholder="Otomatis"
                        className="font-mono-num mt-1 min-h-[44px] w-full rounded-xl border border-white/10 bg-[#111111] px-3 py-2 text-sm font-bold text-white focus:border-[#C6FF4A] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="koreksi-jumlah"
                        className="block text-[10px] font-bold uppercase tracking-wider text-zinc-400"
                      >
                        Jumlah Order
                      </label>
                      <input
                        id="koreksi-jumlah"
                        type="text"
                        inputMode="numeric"
                        value={jumlahOrderInput}
                        onChange={(e) =>
                          setJumlahOrderInput(e.target.value.replace(/[^0-9]/g, ''))
                        }
                        placeholder="1"
                        className="font-mono-num mt-1 min-h-[44px] w-full rounded-xl border border-white/10 bg-[#111111] px-3 py-2 text-sm font-bold text-white focus:border-[#C6FF4A] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label
                        htmlFor="koreksi-jemput"
                        className="block text-[10px] font-bold uppercase tracking-wider text-zinc-400"
                      >
                        Jarak Jemput (km)
                      </label>
                      <input
                        id="koreksi-jemput"
                        type="text"
                        inputMode="decimal"
                        value={jemputInput}
                        onChange={(e) => setJemputInput(e.target.value)}
                        placeholder="0.8"
                        className="font-mono-num mt-1 min-h-[44px] w-full rounded-xl border border-white/10 bg-[#111111] px-3 py-2 text-sm font-bold text-white focus:border-[#C6FF4A] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="koreksi-antar"
                        className="block text-[10px] font-bold uppercase tracking-wider text-zinc-400"
                      >
                        Jarak Antar (km)
                      </label>
                      <input
                        id="koreksi-antar"
                        type="text"
                        inputMode="decimal"
                        value={antarInput}
                        onChange={(e) => setAntarInput(e.target.value)}
                        placeholder="2.4"
                        className="font-mono-num mt-1 min-h-[44px] w-full rounded-xl border border-white/10 bg-[#111111] px-3 py-2 text-sm font-bold text-white focus:border-[#C6FF4A] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 pt-1">
                    <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-xl border border-white/10 bg-[#111111] px-3 py-2 text-xs font-bold text-zinc-200">
                      <input
                        type="checkbox"
                        checked={codInput}
                        onChange={(e) => setCodInput(e.target.checked)}
                        className="h-4 w-4 accent-[#C6FF4A]"
                      />
                      <span>Order COD</span>
                    </label>
                    <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-xl border border-white/10 bg-[#111111] px-3 py-2 text-xs font-bold text-zinc-200">
                      <input
                        type="checkbox"
                        checked={gabunganInput}
                        onChange={(e) => setGabunganInput(e.target.checked)}
                        className="h-4 w-4 accent-[#C6FF4A]"
                      />
                      <span>Pesanan Gabungan</span>
                    </label>
                  </div>
                </form>
              )}
            </div>

            {/* Bottom Action Bar */}
            <div className="border-t border-white/[0.08] bg-[#141414] px-5 py-3.5">
              {!isEditing ? (
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    data-testid="order-eval-ambil-btn"
                    onClick={() => onDecide('AMBIL', computed)}
                    className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl bg-emerald-500 px-3 py-3 text-xs font-black uppercase tracking-wider text-[#111111] transition hover:brightness-105 active:scale-[0.98]"
                  >
                    <ThumbsUp className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>AMBIL</span>
                  </button>

                  <button
                    type="button"
                    data-testid="order-eval-skip-btn"
                    onClick={() => onDecide('SKIP', computed)}
                    className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl border border-rose-500/40 bg-rose-500/20 px-3 py-3 text-xs font-black uppercase tracking-wider text-rose-300 transition hover:bg-rose-500/30 active:scale-[0.98]"
                  >
                    <ThumbsDown className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>SKIP</span>
                  </button>

                  <button
                    type="button"
                    data-testid="order-eval-koreksi-btn"
                    onClick={() => setIsEditing(true)}
                    className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl border border-white/15 bg-[#1A1A1A] px-3 py-3 text-xs font-extrabold uppercase tracking-wider text-white transition hover:bg-white/10 active:scale-[0.98]"
                  >
                    <Edit3 className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Koreksi</span>
                  </button>
                </div>
              ) : (
                <div className="flex gap-2.5">
                  <button
                    type="button"
                    onClick={() => setIsEditing(false)}
                    className="inline-flex min-h-[48px] items-center justify-center rounded-2xl border border-white/15 bg-[#111111] px-4 py-3 text-xs font-bold uppercase tracking-wider text-zinc-300 hover:text-white"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    form="order-koreksi-form"
                    data-testid="order-eval-recalc-btn"
                    className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#C6FF4A] px-4 py-3 text-xs font-black uppercase tracking-wider text-[#111111] transition hover:brightness-95"
                  >
                    <Check className="h-4 w-4" aria-hidden="true" />
                    <span>Hitung Ulang</span>
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
