import React, { useMemo } from 'react';
import { ArrowLeft, Camera, Clock, History, Trash2 } from 'lucide-react';
import type {
  AppSettings,
  OrderLog,
  PopupEvaluationRecord,
  Trip,
} from '../types/field';
import { formatRupiah } from '../utils/fieldLogic';
import { migrateLegacyOrders } from '../utils/homeDashboardLogic';
import { findMatchingEvaluationForTrip } from '../utils/orderEvalLogic';
import {
  calculateTripIncomeAndRate,
  groupTripsByDate,
  summarizeTripRestos,
} from '../utils/tripLogic';

interface HistoriTabProps {
  orders: OrderLog[];
  popupEvaluations: PopupEvaluationRecord[];
  settings: AppSettings;
  todayDateKey: string;
  onDeleteTrip: (id: string) => void;
  onBackHome: () => void;
  onTriggerImport?: () => void;
}

export const HistoriTab: React.FC<HistoriTabProps> = ({
  orders,
  popupEvaluations,
  settings,
  todayDateKey,
  onDeleteTrip,
  onBackHome,
  onTriggerImport,
}) => {
  const trips: Trip[] = useMemo(() => {
    return migrateLegacyOrders(orders, settings).orders;
  }, [orders, settings]);

  const groups = useMemo(
    () => groupTripsByDate(trips, todayDateKey, settings.incentivePerPoint),
    [trips, todayDateKey, settings.incentivePerPoint]
  );

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl border border-white/10 bg-[#1A1A1A] px-4 py-2 text-xs font-extrabold uppercase tracking-wider text-white transition hover:bg-white/10"
        >
          <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Beranda</span>
        </button>

        {onTriggerImport && (
          <button
            type="button"
            onClick={onTriggerImport}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl bg-[#C6FF4A] px-4 py-2 text-xs font-extrabold uppercase tracking-wider text-[#111111] transition hover:brightness-95 active:scale-[0.98]"
          >
            <Camera className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Impor Screenshot</span>
          </button>
        )}
      </div>

      {/* Header Card */}
      <section className="rounded-3xl border border-white/[0.08] bg-[#1A1A1A] p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#111111] text-[#C6FF4A] border border-white/10">
              <History className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-[11px] font-extrabold uppercase tracking-widest text-[#C6FF4A]">
                ARSIP PERJALANAN
              </p>
              <h2 className="font-display text-lg font-extrabold text-white">
                Histori Trip &amp; Evaluasi Rate
              </h2>
            </div>
          </div>
          <span className="font-mono-num shrink-0 whitespace-nowrap text-xs font-bold text-zinc-400">
            {trips.length} Trip
          </span>
        </div>
      </section>

      {/* Empty State */}
      {groups.length === 0 ? (
        <section
          data-testid="histori-empty-state"
          className="rounded-3xl border border-white/[0.08] bg-[#1A1A1A] px-6 py-12 text-center"
        >
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#111111] text-zinc-400 border border-white/10">
            <Clock className="h-6 w-6" aria-hidden="true" />
          </div>
          <h3 className="mt-4 font-display text-lg font-extrabold text-white">
            Belum ada histori trip
          </h3>
          <p className="mt-1.5 text-sm text-zinc-400">
            Impor screenshot Rincian atau Riwayat ShopeeFood dari Beranda untuk mencatat trip secara otomatis.
          </p>
        </section>
      ) : (
        <div className="space-y-6" data-testid="histori-date-groups">
          {groups.map((group) => (
            <section
              key={group.tanggal}
              aria-labelledby={`hist-date-${group.tanggal}`}
              className="space-y-3"
            >
              {/* Date Group Header */}
              <div className="flex items-center justify-between gap-3 px-1">
                <div>
                  <h3
                    id={`hist-date-${group.tanggal}`}
                    className="text-xs font-extrabold uppercase tracking-widest text-white"
                  >
                    {group.dateLabel}
                  </h3>
                  <p className="font-mono-num text-[11px] font-semibold text-zinc-400">
                    {group.tanggal} · {group.tripCount} trip · {group.orderCount} order
                  </p>
                </div>
                <p className="font-mono-num text-base font-extrabold text-[#C6FF4A]">
                  {formatRupiah(group.totalRp)}
                </p>
              </div>

              {/* Trip Cards in Date Group */}
              <div className="space-y-3">
                {group.trips.map((trip) => {
                  const calc = calculateTripIncomeAndRate({
                    sumber: trip.sumber,
                    biayaPengantaran: trip.biayaPengantaran,
                    tip: trip.tip,
                    totalOverride: trip.total,
                    poin: trip.poin,
                    durasi: trip.durasi,
                    settings,
                  });

                  const restoDisplay =
                    summarizeTripRestos(trip.orders) ||
                    trip.resto ||
                    'Nama resto tidak terlihat';
                  const orderNums = trip.orders
                    .map((o) => o.noPesanan.trim())
                    .filter(Boolean)
                    .join(', ');

                  const durTotal = trip.durasi?.total ?? trip.durasiMenit ?? 0;
                  const matchedEval = findMatchingEvaluationForTrip(trip, popupEvaluations);
                  const timeSpan =
                    trip.jamDiterima && trip.jamSelesai
                      ? `${trip.jamDiterima} – ${trip.jamSelesai}`
                      : trip.jamSelesai
                      ? `Selesai ${trip.jamSelesai}`
                      : trip.jamDiterima
                      ? `Masuk ${trip.jamDiterima}`
                      : 'Jam belum dicatat';

                  return (
                    <article
                      key={trip.id}
                      data-testid={`histori-trip-card-${trip.id}`}
                      className="rounded-3xl border border-white/[0.08] bg-[#1A1A1A] p-4 sm:p-5"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          {/* Resto Title */}
                          <h4 className="text-base font-extrabold leading-snug text-white">
                            {restoDisplay}
                          </h4>

                          {/* Metadata Row */}
                          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-zinc-400">
                            <span className="font-mono-num">{timeSpan}</span>
                            {orderNums && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono-num text-zinc-300">{orderNums}</span>
                              </>
                            )}
                            {trip.poin > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono-num text-[#C6FF4A]">
                                  +{trip.poin} poin
                                </span>
                              </>
                            )}
                          </p>

                          {/* Badges: Colored Label + GABUNGAN + COD */}
                          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                            {calc.label === 'EMAS' && (
                              <span className="rounded-lg bg-[#C6FF4A] px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#111111]">
                                EMAS
                              </span>
                            )}
                            {calc.label === 'BAGUS' && (
                              <span className="rounded-lg bg-sky-400 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#111111]">
                                BAGUS
                              </span>
                            )}
                            {calc.label === 'SAMPAH' && (
                              <span className="rounded-lg border border-rose-500/40 bg-rose-500/20 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-rose-300">
                                SAMPAH
                              </span>
                            )}
                            {calc.label === null && (
                              <span className="rounded-lg border border-white/10 bg-[#111111] px-2.5 py-0.5 text-[10px] font-bold tracking-wide text-zinc-400">
                                belum ada durasi
                              </span>
                            )}

                            {trip.gabungan && (
                              <span className="rounded-lg border border-sky-400/40 bg-sky-400/15 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-sky-300">
                                GABUNGAN
                              </span>
                            )}

                            {trip.cod && (
                              <span className="rounded-lg border border-amber-400/40 bg-amber-400/15 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
                                COD
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Right Column: Total Rp & Delete */}
                        <div className="flex shrink-0 flex-col items-end gap-2">
                          <div className="text-right">
                            <p className="font-mono-num text-lg font-extrabold text-white">
                              {formatRupiah(calc.total)}
                            </p>
                            {trip.tip > 0 && (
                              <p className="font-mono-num text-[11px] font-semibold text-[#C6FF4A]">
                                termasuk tip {formatRupiah(trip.tip)}
                              </p>
                            )}
                          </div>

                          <button
                            type="button"
                            data-testid={`delete-trip-${trip.id}`}
                            onClick={() => onDeleteTrip(trip.id)}
                            aria-label={`Hapus trip ${restoDisplay}`}
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/10 bg-[#111111] px-3 py-1.5 text-[11px] font-bold text-zinc-400 transition hover:border-rose-500/50 hover:text-rose-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Hapus</span>
                          </button>
                        </div>
                      </div>

                      {/* Bottom Metrics Bar */}
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-2.5 text-xs">
                        <span className="font-mono-num font-semibold text-zinc-400">
                          Durasi:{' '}
                          <strong className={durTotal > 0 ? 'text-white' : 'text-zinc-500'}>
                            {durTotal > 0 ? `${durTotal} menit` : '—'}
                          </strong>
                        </span>

                        <span className="font-mono-num font-semibold text-zinc-400">
                          Rate:{' '}
                          <strong className={calc.rpPerJam > 0 ? 'text-[#C6FF4A]' : 'text-zinc-500'}>
                            {calc.rpPerJam > 0 ? `${formatRupiah(calc.rpPerJam)}/jam` : '—'}
                          </strong>
                        </span>
                      </div>

                      {matchedEval && typeof matchedEval.actualDurasiMenit === 'number' && (
                        <div
                          data-testid={`histori-eval-compare-${trip.id}`}
                          className="mt-2 rounded-xl border border-[#C6FF4A]/25 bg-[#111111] px-3 py-1.5 text-[11px] font-semibold text-zinc-300"
                        >
                          <span className="text-[#C6FF4A]">Pembelajaran Nilai Order:</span>{' '}
                          <span className="font-mono-num text-white">
                            estimasi {matchedEval.estimasiMenit} mnt, aktual{' '}
                            {matchedEval.actualDurasiMenit} mnt
                          </span>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
};
