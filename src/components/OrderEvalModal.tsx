import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  Edit3,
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
  OrderQualityLabel,
  PopupEvaluationDecision,
  PopupExtractionData,
  Trip,
} from '../types/field';
import { formatRupiah } from '../utils/fieldLogic';
import { getLabelDisplayName } from '../utils/labelConfig';
import {
  estimatePopupEvaluation,
  type PopupEvaluationComputed,
} from '../utils/orderEvalLogic';
import { Badge, Button, Card, Input } from './ui';

export type OrderEvalModalState =
  | { status: 'closed' }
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

function getLabelBadgeVariant(
  label: OrderQualityLabel
): 'lime' | 'amber' | 'danger' {
  if (label === 'CUAN') return 'lime';
  if (label === 'STANDAR') return 'amber';
  return 'danger';
}

function getConfidenceBadgeVariant(
  tier: 'Tinggi' | 'Sedang' | 'Rendah'
): 'lime-soft' | 'amber' | 'danger' {
  if (tier === 'Tinggi') return 'lime-soft';
  if (tier === 'Sedang') return 'amber';
  return 'danger';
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

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-canvas/85 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="order-eval-modal-title"
      data-testid="order-eval-modal"
    >
      <div className="flex max-h-[92vh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl border border-line bg-card text-ink shadow-2xl sm:rounded-3xl">
        {/* Friendly Red Error State */}
        {state.status === 'error' && (
          <div className="p-6" role="alert" data-testid="order-eval-error-dialog">
            <div className="flex items-start justify-between gap-3">
              <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-danger/45 bg-danger/15 text-danger">
                <AlertCircle className="h-6 w-6" aria-hidden="true" />
              </span>
              <button
                type="button"
                onClick={onCancel}
                aria-label="Tutup dialog error"
                className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-line bg-card2 text-muted transition hover:text-ink"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <p className="mt-4 text-[11px] font-extrabold uppercase tracking-widest text-danger">
              GAGAL MENILAI ORDER
            </p>
            <h2
              id="order-eval-modal-title"
              className="mt-1 font-display text-lg font-extrabold text-ink"
            >
              Popup Tidak Dapat Diproses
            </h2>
            <div className="mt-3 rounded-2xl border border-danger/40 bg-danger/15 p-3.5 text-sm leading-relaxed text-ink">
              {state.message}
            </div>
            <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
              {state.suggestSettings && (
                <Button
                  variant="primary"
                  size="lg"
                  data-testid="order-eval-error-settings-btn"
                  onClick={onOpenSettings}
                  className="flex-1"
                >
                  <Settings className="h-4 w-4" aria-hidden="true" />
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

        {/* Fast Processing State */}
        {state.status === 'processing' && (
          <div className="p-8 text-center" data-testid="order-eval-processing">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-accent/35 bg-accent/15 text-accent">
              <Loader2 className="h-7 w-7 animate-spin" aria-hidden="true" />
            </div>
            <h2
              id="order-eval-modal-title"
              className="mt-4 font-display text-lg font-extrabold text-ink"
            >
              Menilai Popup Order…
            </h2>
            <p className="mt-1.5 truncate text-xs font-medium text-muted">
              {state.fileName}
            </p>
            <p className="mt-3 text-xs text-muted">
              Mengecilkan gambar (&le;700px) &amp; membaca tawaran order. Gambar tidak disimpan.
            </p>
          </div>
        )}

        {/* Result Card & Koreksi Screen */}
        {state.status === 'result' && computed && (
          <>
            {/* Top Header */}
            <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-extrabold uppercase tracking-widest text-muted">
                  {isEditing ? 'KOREKSI DATA ORDER' : 'PENILAI ORDER'}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <span
                  data-testid="order-eval-elapsed"
                  className="font-mono-num inline-flex items-center gap-1 rounded-full border border-line bg-card2 px-2.5 py-1 text-[11px] font-bold text-ink"
                >
                  <Timer className="h-3 w-3 text-muted" aria-hidden="true" />
                  <span>{(state.durationMs / 1000).toFixed(1)} s</span>
                </span>
                <button
                  type="button"
                  onClick={onCancel}
                  aria-label="Tutup kartu penilaian"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-line bg-card2 text-muted transition hover:text-ink"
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
                    className="grid grid-cols-2 gap-1.5 rounded-full border border-line bg-canvas p-1"
                  >
                    <button
                      type="button"
                      data-testid="mode-order-baru-btn"
                      onClick={() => onChangeMode('baru')}
                      className={`min-h-[38px] rounded-full px-3 py-1.5 text-[11px] font-extrabold uppercase tracking-wider transition ${
                        state.mode === 'baru'
                          ? 'border border-accent/60 bg-card2 text-accent'
                          : 'border border-transparent text-muted hover:text-ink'
                      }`}
                    >
                      Order baru
                    </button>
                    <button
                      type="button"
                      data-testid="mode-tambahan-btn"
                      onClick={() => onChangeMode('tambahan')}
                      className={`min-h-[38px] rounded-full px-3 py-1.5 text-[11px] font-extrabold uppercase tracking-wider transition ${
                        state.mode === 'tambahan'
                          ? 'border border-accent/60 bg-card2 text-accent'
                          : 'border border-transparent text-muted hover:text-ink'
                      }`}
                    >
                      Tambahan di resto
                    </button>
                  </div>

                  {/* Hero Summary: Resto, Tarif, Semantic Label, Chips */}
                  <Card variant="elevated" padding="sm">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <h2
                          id="order-eval-modal-title"
                          data-testid="order-eval-resto"
                          className="text-base font-extrabold leading-snug text-ink"
                        >
                          {computed.restoDisplay}
                        </h2>
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          {computed.cod && (
                            <Badge variant="amber" data-testid="order-eval-chip-cod">
                              COD
                            </Badge>
                          )}
                          {computed.gabungan && (
                            <Badge variant="neutral" data-testid="order-eval-chip-gabungan">
                              GABUNGAN{computed.jumlahOrder > 1 ? ` (${computed.jumlahOrder})` : ''}
                            </Badge>
                          )}
                        </div>
                      </div>

                      <Badge
                        variant={getLabelBadgeVariant(computed.label)}
                        data-testid="order-eval-label"
                        className="px-3 py-1.5 text-xs font-black"
                      >
                        {getLabelDisplayName(computed.label)}
                      </Badge>
                    </div>

                    {/* Large Tarif */}
                    <div className="mt-3 flex items-baseline justify-between gap-2 border-t border-line pt-3">
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-muted">
                          TARIF DITAWARKAN
                        </p>
                        <p
                          data-testid="order-eval-tarif"
                          className="font-mono-num text-3xl font-black tracking-tight text-ink"
                        >
                          {computed.tarif !== null ? formatRupiah(computed.tarif) : '-'}
                        </p>
                      </div>
                      {computed.tip > 0 && (
                        <Badge variant="lime-soft" className="font-mono-num">
                          + Tip {formatRupiah(computed.tip)}
                        </Badge>
                      )}
                    </div>
                  </Card>

                  {/* Mini Grid: TARIF | EST. DURASI | Rp/JAM */}
                  <div className="grid grid-cols-3 gap-2">
                    <Card variant="elevated" padding="sm">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-muted">
                        TARIF
                      </p>
                      <p className="font-mono-num mt-1 text-sm font-extrabold text-ink">
                        {computed.tarif !== null ? formatRupiah(computed.grossTarif) : '-'}
                      </p>
                    </Card>

                    <Card variant="elevated" padding="sm">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-muted">
                        EST. DURASI
                      </p>
                      <p
                        data-testid="order-eval-duration"
                        className="font-mono-num mt-1 text-sm font-extrabold text-ink"
                      >
                        {computed.estimasiMenit} mnt
                      </p>
                    </Card>

                    <Card variant="elevated" padding="sm">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-muted">
                        Rp/JAM
                      </p>
                      <p
                        data-testid="order-eval-rp-per-jam"
                        className="font-mono-num mt-1 text-sm font-extrabold text-accent"
                      >
                        {computed.rpPerJam > 0 ? formatRupiah(computed.rpPerJam) : '-'}
                      </p>
                    </Card>
                  </div>

                  {/* Fuel & Net Tarif Strip */}
                  <div className="grid grid-cols-2 gap-2">
                    <Card variant="inset" padding="sm">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-muted">
                        EST. BBM{' '}
                        {computed.totalJarakKm !== null ? `(${computed.totalJarakKm} km)` : ''}
                      </p>
                      <p
                        data-testid="order-eval-bbm"
                        className="font-mono-num mt-0.5 text-xs font-extrabold text-ink"
                      >
                        {computed.bbmRp !== null ? formatRupiah(computed.bbmRp) : '-'}
                      </p>
                    </Card>
                    <Card variant="inset" padding="sm">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-muted">
                        TARIF BERSIH
                      </p>
                      <p
                        data-testid="order-eval-tarif-bersih"
                        className="font-mono-num mt-0.5 text-xs font-extrabold text-ink"
                      >
                        {computed.tarifBersihRp !== null
                          ? formatRupiah(computed.tarifBersihRp)
                          : '-'}
                      </p>
                    </Card>
                  </div>

                  {/* REKOMENDASI Box with Score & Short Reasons */}
                  <Card variant="elevated" padding="sm">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-[10px] font-extrabold uppercase tracking-widest text-muted">
                          REKOMENDASI
                        </p>
                        <p
                          data-testid="order-eval-rekomendasi"
                          className={`mt-0.5 text-xl font-black uppercase tracking-wider ${
                            computed.rekomendasi === 'AMBIL' ? 'text-accent' : 'text-danger'
                          }`}
                        >
                          {computed.rekomendasi}
                        </p>
                      </div>

                      <div className="text-right">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-muted">
                          SKOR
                        </p>
                        <p
                          data-testid="order-eval-skor"
                          className="font-mono-num text-xl font-black text-ink"
                        >
                          {computed.skor}
                          <span className="text-xs font-bold text-muted">/100</span>
                        </p>
                      </div>
                    </div>

                    <div
                      role="progressbar"
                      aria-label="Skor kelayakan order"
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={Math.round(computed.skor)}
                      className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-canvas"
                    >
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          computed.label === 'CUAN'
                            ? 'bg-accent'
                            : computed.label === 'STANDAR'
                            ? 'bg-warn'
                            : 'bg-danger'
                        }`}
                        style={{ width: `${Math.max(0, Math.min(100, computed.skor))}%` }}
                      />
                    </div>

                    <ul
                      data-testid="order-eval-reasons"
                      className="mt-3 space-y-1.5 text-xs leading-relaxed text-ink"
                    >
                      {computed.alasan.map((item, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </Card>

                  {/* Keyakinan Row */}
                  <Card
                    variant="inset"
                    padding="sm"
                    className="flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-[10px] font-extrabold uppercase tracking-wider text-muted">
                        KEYAKINAN
                      </p>
                      <p className="truncate text-[11px] text-muted">
                        {computed.confidenceDetail}
                      </p>
                    </div>
                    <Badge
                      variant={getConfidenceBadgeVariant(computed.confidence)}
                      data-testid="order-eval-confidence"
                    >
                      {computed.confidence}
                    </Badge>
                  </Card>

                  {computed.tarif === null && (
                    <div className="flex items-center gap-2 rounded-2xl border border-warn/40 bg-warn/15 px-3.5 py-2.5 text-xs text-ink">
                      <AlertTriangle className="h-4 w-4 shrink-0 text-warn" aria-hidden="true" />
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
                  <Input
                    id="koreksi-resto"
                    label="Nama Resto (pisahkan koma jika gabungan)"
                    type="text"
                    value={restoInput}
                    onChange={(e) => setRestoInput(e.target.value)}
                    placeholder="Contoh: HokBen Pajajaran"
                  />

                  <div className="grid grid-cols-2 gap-2.5">
                    <Input
                      id="koreksi-tarif"
                      data-testid="koreksi-tarif-input"
                      label="Tarif Total (Rp)"
                      type="text"
                      inputMode="numeric"
                      mono
                      value={tarifInput}
                      onChange={(e) => setTarifInput(e.target.value.replace(/[^0-9]/g, ''))}
                      placeholder="12000"
                    />
                    <Input
                      id="koreksi-tip"
                      label="Tip (Rp, opsional)"
                      type="text"
                      inputMode="numeric"
                      mono
                      value={tipInput}
                      onChange={(e) => setTipInput(e.target.value.replace(/[^0-9]/g, ''))}
                      placeholder="0"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <Input
                      id="koreksi-estimasi"
                      label="Estimasi Menit (kosong = otomatis)"
                      type="text"
                      inputMode="numeric"
                      mono
                      value={estimasiInput}
                      onChange={(e) => setEstimasiInput(e.target.value.replace(/[^0-9]/g, ''))}
                      placeholder="Otomatis"
                    />
                    <Input
                      id="koreksi-jumlah"
                      label="Jumlah Order"
                      type="text"
                      inputMode="numeric"
                      mono
                      value={jumlahOrderInput}
                      onChange={(e) =>
                        setJumlahOrderInput(e.target.value.replace(/[^0-9]/g, ''))
                      }
                      placeholder="1"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <Input
                      id="koreksi-jemput"
                      label="Jarak Jemput (km)"
                      type="text"
                      inputMode="decimal"
                      mono
                      value={jemputInput}
                      onChange={(e) => setJemputInput(e.target.value)}
                      placeholder="0.8"
                    />
                    <Input
                      id="koreksi-antar"
                      label="Jarak Antar (km)"
                      type="text"
                      inputMode="decimal"
                      mono
                      value={antarInput}
                      onChange={(e) => setAntarInput(e.target.value)}
                      placeholder="2.4"
                    />
                  </div>

                  <div className="flex flex-wrap gap-2 pt-1">
                    <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-2xl border border-line bg-canvas px-3 py-2 text-xs font-bold text-ink">
                      <input
                        type="checkbox"
                        checked={codInput}
                        onChange={(e) => setCodInput(e.target.checked)}
                        className="h-4 w-4 accent-accent"
                      />
                      <span>Order COD</span>
                    </label>
                    <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-2xl border border-line bg-canvas px-3 py-2 text-xs font-bold text-ink">
                      <input
                        type="checkbox"
                        checked={gabunganInput}
                        onChange={(e) => setGabunganInput(e.target.checked)}
                        className="h-4 w-4 accent-accent"
                      />
                      <span>Pesanan Gabungan</span>
                    </label>
                  </div>
                </form>
              )}
            </div>

            {/* Bottom Action Bar */}
            <div className="border-t border-line bg-card2 px-5 py-3.5">
              {!isEditing ? (
                <div className="grid grid-cols-3 gap-2">
                  <Button
                    variant="primary"
                    size="lg"
                    data-testid="order-eval-ambil-btn"
                    onClick={() => onDecide('AMBIL', computed)}
                  >
                    <ThumbsUp className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>AMBIL</span>
                  </Button>

                  <Button
                    variant="danger"
                    size="lg"
                    data-testid="order-eval-skip-btn"
                    onClick={() => onDecide('SKIP', computed)}
                  >
                    <ThumbsDown className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>SKIP</span>
                  </Button>

                  <Button
                    variant="secondary"
                    size="lg"
                    data-testid="order-eval-koreksi-btn"
                    onClick={() => setIsEditing(true)}
                  >
                    <Edit3 className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Koreksi</span>
                  </Button>
                </div>
              ) : (
                <div className="flex gap-2.5">
                  <Button
                    variant="secondary"
                    size="lg"
                    onClick={() => setIsEditing(false)}
                  >
                    Batal
                  </Button>
                  <Button
                    type="submit"
                    form="order-koreksi-form"
                    variant="primary"
                    size="lg"
                    data-testid="order-eval-recalc-btn"
                    className="flex-1"
                  >
                    <Check className="h-4 w-4" aria-hidden="true" />
                    <span>Hitung Ulang</span>
                  </Button>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
