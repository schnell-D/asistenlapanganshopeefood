import React, { useMemo, useState } from 'react';
import { ArrowLeft, Camera, Clock, Edit3, History, RotateCcw, Trash2 } from 'lucide-react';
import type {
  AppSettings,
  ManualOnBidDayOverride,
  OnBidSession,
  OrderLog,
  PopupEvaluationRecord,
  Trip,
} from '../types/field';
import { formatRupiah } from '../utils/fieldLogic';
import { migrateLegacyOrders } from '../utils/homeDashboardLogic';
import { getLabelDisplayName } from '../utils/labelConfig';
import { findMatchingEvaluationForTrip } from '../utils/orderEvalLogic';
import { resolveDayOnBidDuration } from '../utils/targetAndOnBidLogic';
import {
  calculateTripIncomeAndRate,
  groupTripsByDate,
  summarizeTripRestos,
} from '../utils/tripLogic';
import { Badge } from './ui/Badge';
import { Button } from './ui/Button';
import { Card } from './ui/Card';
import { Input } from './ui/Input';
import { SectionHeader } from './ui/SectionHeader';

interface HistoriTabProps {
  orders: OrderLog[];
  popupEvaluations: PopupEvaluationRecord[];
  settings: AppSettings;
  onBidSessions?: OnBidSession[];
  manualOnBidOverrides?: ManualOnBidDayOverride[];
  todayDateKey: string;
  onSaveManualOnBidDay?: (dateKey: string, hours: number | null) => void;
  onDeleteTrip: (id: string) => void;
  onBackHome: () => void;
  onTriggerImport?: () => void;
}

export const HistoriTab: React.FC<HistoriTabProps> = ({
  orders,
  popupEvaluations,
  settings,
  onBidSessions = [],
  manualOnBidOverrides = [],
  todayDateKey,
  onSaveManualOnBidDay,
  onDeleteTrip,
  onBackHome,
  onTriggerImport,
}) => {
  const [editingDateKey, setEditingDateKey] = useState<string | null>(null);
  const [manualHoursInput, setManualHoursInput] = useState<string>('');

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
        <Button variant="secondary" onClick={onBackHome}>
          <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Beranda</span>
        </Button>

        {onTriggerImport && (
          <Button variant="primary" onClick={onTriggerImport}>
            <Camera className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Impor Screenshot</span>
          </Button>
        )}
      </div>

      {/* Header Card */}
      <Card as="section" padding="lg">
        <SectionHeader
          eyebrow="ARSIP PERJALANAN"
          title="Histori Trip & Evaluasi Rate"
          icon={<History className="h-5 w-5" />}
          rightSlot={
            <span className="font-mono-num shrink-0 whitespace-nowrap text-xs font-bold text-muted">
              {trips.length} Trip
            </span>
          }
        />
      </Card>

      {/* Empty State */}
      {groups.length === 0 ? (
        <Card
          as="section"
          data-testid="histori-empty-state"
          padding="lg"
          className="px-6 py-12 text-center"
        >
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-line bg-card2 text-muted">
            <Clock className="h-6 w-6" aria-hidden="true" />
          </div>
          <h3 className="mt-4 font-display text-lg font-extrabold text-ink">
            Belum ada histori trip
          </h3>
          <p className="mt-1.5 text-sm text-muted">
            Impor screenshot Rincian atau Riwayat ShopeeFood dari Beranda untuk mencatat trip secara otomatis.
          </p>
        </Card>
      ) : (
        <div className="space-y-6" data-testid="histori-date-groups">
          {groups.map((group) => {
            const dayOnBid = resolveDayOnBidDuration({
              dateKey: group.tanggal,
              sessions: onBidSessions,
              manualOverrides: manualOnBidOverrides,
              orders: group.trips,
            });
            const isEditingDay = editingDateKey === group.tanggal;

            return (
              <section
                key={group.tanggal}
                aria-labelledby={`hist-date-${group.tanggal}`}
                className="space-y-3"
              >
                {/* Date Group Header */}
                <Card variant="elevated" padding="sm">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h3
                        id={`hist-date-${group.tanggal}`}
                        className="text-xs font-extrabold uppercase tracking-widest text-ink"
                      >
                        {group.dateLabel}
                      </h3>
                      <p className="font-mono-num text-[11px] font-semibold text-muted">
                        {group.tanggal} · {group.tripCount} trip · {group.orderCount} order
                      </p>
                    </div>
                    <p className="font-mono-num text-base font-extrabold text-accent">
                      {formatRupiah(group.totalRp)}
                    </p>
                  </div>

                  {/* Daily On-Bid Row + Manual Edit */}
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono-num font-bold text-muted">
                        On-bid:{' '}
                        <strong className="text-ink">
                          {dayOnBid.hours > 0 ? `${dayOnBid.hours.toFixed(1)} jam` : '—'}
                        </strong>
                      </span>
                      {dayOnBid.isEstimate && (
                        <Badge
                          variant="amber"
                          data-testid={`histori-onbid-estimate-${group.tanggal}`}
                        >
                          perkiraan
                        </Badge>
                      )}
                      {dayOnBid.source === 'manual' && (
                        <Badge
                          variant="neutral"
                          data-testid={`histori-onbid-manual-${group.tanggal}`}
                        >
                          manual
                        </Badge>
                      )}
                    </div>

                    {onSaveManualOnBidDay && !isEditingDay && (
                      <Button
                        variant="secondary"
                        size="sm"
                        data-testid={`edit-onbid-day-${group.tanggal}`}
                        onClick={() => {
                          setEditingDateKey(group.tanggal);
                          setManualHoursInput(
                            dayOnBid.hours > 0 ? dayOnBid.hours.toFixed(1) : ''
                          );
                        }}
                        className="min-h-[32px] px-3 py-1 text-[10px]"
                      >
                        <Edit3 className="h-3 w-3" aria-hidden="true" />
                        <span>Edit jam on-bid</span>
                      </Button>
                    )}
                  </div>

                  {isEditingDay && onSaveManualOnBidDay && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const cleaned = manualHoursInput.replace(',', '.').trim();
                        const parsed = Number(cleaned);
                        if (!Number.isFinite(parsed) || parsed < 0 || parsed > 24) {
                          return;
                        }
                        onSaveManualOnBidDay(group.tanggal, parsed);
                        setEditingDateKey(null);
                      }}
                      className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-line pt-2.5"
                    >
                      <label
                        htmlFor={`manual-onbid-${group.tanggal}`}
                        className="sr-only"
                      >
                        Jam on-bid tanggal {group.tanggal}
                      </label>
                      <Input
                        id={`manual-onbid-${group.tanggal}`}
                        data-testid={`manual-onbid-input-${group.tanggal}`}
                        type="number"
                        step="0.1"
                        min="0"
                        max="24"
                        mono
                        value={manualHoursInput}
                        onChange={(e) => setManualHoursInput(e.target.value)}
                        placeholder="Contoh: 5.5"
                        containerClassName="w-28"
                        className="min-h-[38px] px-3 py-1.5 text-xs font-bold"
                      />
                      <Button
                        type="submit"
                        variant="secondary"
                        size="sm"
                        data-testid={`manual-onbid-save-${group.tanggal}`}
                        className="border-accent/60 text-accent"
                      >
                        Simpan
                      </Button>
                      {dayOnBid.source === 'manual' && (
                        <Button
                          variant="secondary"
                          size="sm"
                          data-testid={`manual-onbid-reset-${group.tanggal}`}
                          onClick={() => {
                            onSaveManualOnBidDay(group.tanggal, null);
                            setEditingDateKey(null);
                          }}
                        >
                          <RotateCcw className="h-3 w-3" aria-hidden="true" />
                          <span>Reset</span>
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setEditingDateKey(null)}
                      >
                        Batal
                      </Button>
                    </form>
                  )}
                </Card>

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
                      <Card
                        as="article"
                        key={trip.id}
                        data-testid={`histori-trip-card-${trip.id}`}
                        padding="md"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <h4 className="text-base font-extrabold leading-snug text-ink">
                              {restoDisplay}
                            </h4>

                            <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted">
                              <span className="font-mono-num">{timeSpan}</span>
                              {orderNums && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-mono-num text-ink/85">{orderNums}</span>
                                </>
                              )}
                              {trip.poin > 0 && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-mono-num text-accent">
                                    +{trip.poin} poin
                                  </span>
                                </>
                              )}
                            </p>

                            {/* Badges: Semantic Quality Label + neutral GABUNGAN + COD */}
                            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                              {calc.label === 'CUAN' && (
                                <Badge variant="lime">{getLabelDisplayName('CUAN')}</Badge>
                              )}
                              {calc.label === 'STANDAR' && (
                                <Badge variant="amber">{getLabelDisplayName('STANDAR')}</Badge>
                              )}
                              {calc.label === 'SAMPAH' && (
                                <Badge variant="danger">{getLabelDisplayName('SAMPAH')}</Badge>
                              )}
                              {calc.label === null && (
                                <Badge variant="neutral">belum ada durasi</Badge>
                              )}

                              {trip.gabungan && (
                                <Badge variant="neutral">GABUNGAN</Badge>
                              )}

                              {trip.cod && (
                                <Badge variant="amber">COD</Badge>
                              )}
                            </div>
                          </div>

                          <div className="flex shrink-0 flex-col items-end gap-2">
                            <div className="text-right">
                              <p className="font-mono-num text-lg font-extrabold text-ink">
                                {formatRupiah(calc.total)}
                              </p>
                              {trip.tip > 0 && (
                                <p className="font-mono-num text-[11px] font-semibold text-accent">
                                  termasuk tip {formatRupiah(trip.tip)}
                                </p>
                              )}
                            </div>

                            <Button
                              variant="ghost"
                              size="sm"
                              data-testid={`delete-trip-${trip.id}`}
                              onClick={() => onDeleteTrip(trip.id)}
                              aria-label={`Hapus trip ${restoDisplay}`}
                              className="border-line text-muted hover:border-danger/50 hover:text-danger"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Hapus</span>
                            </Button>
                          </div>
                        </div>

                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2.5 text-xs">
                          <span className="font-mono-num font-semibold text-muted">
                            Durasi:{' '}
                            <strong className={durTotal > 0 ? 'text-ink' : 'text-muted'}>
                              {durTotal > 0 ? `${durTotal} menit` : '—'}
                            </strong>
                          </span>

                          <span className="font-mono-num font-semibold text-muted">
                            Rate:{' '}
                            <strong className={calc.rpPerJam > 0 ? 'text-accent' : 'text-muted'}>
                              {calc.rpPerJam > 0 ? `${formatRupiah(calc.rpPerJam)}/jam` : '—'}
                            </strong>
                          </span>
                        </div>

                        {matchedEval && typeof matchedEval.actualDurasiMenit === 'number' && (
                          <Card
                            variant="inset"
                            padding="none"
                            data-testid={`histori-eval-compare-${trip.id}`}
                            className="mt-2 rounded-xl border-accent/30 px-3 py-1.5 text-[11px] font-semibold text-muted"
                          >
                            <span className="text-accent">Pembelajaran Nilai Order:</span>{' '}
                            <span className="font-mono-num text-ink">
                              estimasi {matchedEval.estimasiMenit} mnt, aktual{' '}
                              {matchedEval.actualDurasiMenit} mnt
                            </span>
                          </Card>
                        )}
                      </Card>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
};
