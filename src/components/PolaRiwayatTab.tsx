import React from 'react';
import { BarChart3, Clock, ExternalLink, MapPin, Package, ShoppingBag, Trash2 } from 'lucide-react';
import type { OrderLog } from '../types/field';
import {
  analyzeOrderPatterns,
  buildMapsDirectionsUrl,
  getWibClockContext,
} from '../utils/fieldLogic';
import { OrderHeatmapCard } from './OrderHeatmapCard';
import { WeeklyHotspotSummaryCard } from './WeeklyHotspotSummaryCard';
import { Button } from './ui/Button';
import { Card } from './ui/Card';
import { SectionHeader } from './ui/SectionHeader';

interface PolaRiwayatTabProps {
  orders: OrderLog[];
  todayDateKey: string;
  onDeleteOrder: (id: string) => void;
}

export const PolaRiwayatTab: React.FC<PolaRiwayatTabProps> = ({
  orders,
  todayDateKey,
  onDeleteOrder,
}) => {
  const summary = analyzeOrderPatterns(orders, todayDateKey);
  const allOrdersSorted = [...orders].sort((a, b) => b.timestamp - a.timestamp);

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:grid-rows-[auto_1fr] lg:items-start">
      {/* 1. Jam Tersibuk Akun Summary */}
      <Card
        as="section"
        aria-labelledby="pattern-summary-heading"
        padding="md"
        className="order-1 lg:order-none lg:col-span-5 lg:col-start-1 lg:row-start-1"
      >
        <SectionHeader
          headingId="pattern-summary-heading"
          title="Jam Tersibuk Akun"
          icon={<BarChart3 className="h-5 w-5" />}
        />

        <div className="mt-4 grid grid-cols-2 gap-3">
          <Card variant="inset" padding="sm">
            <p className="text-[11px] font-bold uppercase tracking-wider text-muted">
              Total Order Hari Ini
            </p>
            <p
              data-testid="today-order-total"
              className="font-mono-num mt-1 text-3xl font-bold text-ink"
            >
              {summary.totalToday}
            </p>
          </Card>

          <Card variant="inset" padding="sm">
            <p className="text-[11px] font-bold uppercase tracking-wider text-muted">
              Jam Paling Produktif
            </p>
            <p
              data-testid="peak-hour-range"
              className={`font-mono-num mt-1.5 whitespace-nowrap text-[13px] font-bold sm:text-base ${
                summary.peakHourCount > 0 ? 'text-accent' : 'text-muted'
              }`}
            >
              {summary.peakHourRange}
            </p>
            {summary.peakHourCount > 0 && (
              <p className="mt-0.5 text-[11px] text-muted">
                {summary.peakHourCount} order tercatat di rentang ini
              </p>
            )}
          </Card>
        </div>

        {/* Neutral Food vs SPX Comparison */}
        <Card variant="inset" padding="md" className="mt-4">
          <div className="flex items-center justify-between text-xs font-semibold">
            <span className="inline-flex items-center gap-1.5 text-ink">
              <ShoppingBag className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
              <span>Food: {summary.foodCount} ({summary.foodPercent}%)</span>
            </span>
            <span className="inline-flex items-center gap-1.5 text-muted">
              <Package className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
              <span>SPX: {summary.spxCount} ({summary.spxPercent}%)</span>
            </span>
          </div>

          <div
            aria-label="Perbandingan order Food dan SPX"
            className="mt-2.5 flex h-2.5 w-full overflow-hidden rounded-full bg-card2"
          >
            {summary.totalToday > 0 ? (
              <>
                <div
                  className="h-full bg-ink transition-all duration-300"
                  style={{ width: `${summary.foodPercent}%` }}
                />
                <div
                  className="h-full bg-muted transition-all duration-300"
                  style={{ width: `${summary.spxPercent}%` }}
                />
              </>
            ) : null}
          </div>

          <p className="mt-2 text-xs text-muted">
            Data dihitung otomatis dari tombol catat cepat <strong className="text-ink">+ Food</strong> dan{' '}
            <strong className="text-ink">+ SPX</strong> di kokpit atas.
          </p>
        </Card>
      </Card>

      {/* 2. OpenStreetMap Order Intensity Heatmap */}
      <div className="order-2 lg:order-none lg:col-span-7 lg:col-start-6 lg:row-start-1 lg:row-span-2">
        <OrderHeatmapCard orders={orders} todayDateKey={todayDateKey} />
      </div>

      {/* 3. Daftar Riwayat Order Masuk */}
      <Card
        as="section"
        aria-labelledby="order-history-heading"
        padding="md"
        className="order-3 lg:order-none lg:col-span-5 lg:col-start-1 lg:row-start-2"
      >
        <SectionHeader
          headingId="order-history-heading"
          title="Riwayat Order Masuk"
          icon={<Clock className="h-5 w-5" />}
          rightSlot={
            <span className="font-mono-num text-xs font-semibold text-muted">
              {allOrdersSorted.length} Catatan
            </span>
          }
        />

        {allOrdersSorted.length === 0 ? (
          <Card variant="inset" padding="md" className="mt-4 border-dashed text-center">
            <p className="text-sm font-semibold text-ink">
              Belum ada order yang dicatat hari ini
            </p>
            <p className="mt-1 text-xs text-muted">
              Setiap kali order masuk, ketuk <strong className="text-ink">+ Food</strong> atau{' '}
              <strong className="text-ink">+ SPX</strong> di kokpit atas untuk merekam jam &amp; lokasi.
            </p>
          </Card>
        ) : (
          <ul
            data-testid="order-history-list"
            className="mt-3 divide-y divide-line"
          >
            {allOrdersSorted.map((order) => {
              const ctx = getWibClockContext(new Date(order.timestamp));
              const hasCoords = order.lat !== null && order.lng !== null;

              return (
                <li
                  key={order.id}
                  className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-1"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-line bg-card2 text-muted">
                      {order.service === 'Food' ? (
                        <ShoppingBag className="h-5 w-5" aria-hidden="true" />
                      ) : (
                        <Package className="h-5 w-5" aria-hidden="true" />
                      )}
                    </div>

                    <div className="min-w-0">
                      <p className="text-sm font-bold text-ink">
                        {order.service === 'Food' ? 'ShopeeFood' : 'SPX Instant'}
                      </p>
                      <p className="font-mono-num mt-0.5 text-xs text-muted">
                        {ctx.timeString} WIB · {ctx.dateLabel}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {hasCoords ? (
                      <a
                        href={buildMapsDirectionsUrl(order.lat!, order.lng!)}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Lihat lokasi order ${order.service} jam ${ctx.shortTime} di Maps`}
                        className="inline-flex min-h-[38px] items-center gap-1 rounded-full border border-line bg-card2 px-3 py-1.5 text-xs font-semibold text-ink transition hover:border-accent/60"
                      >
                        <MapPin className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
                        <span>Lokasi</span>
                        <ExternalLink className="h-3 w-3 opacity-60" aria-hidden="true" />
                      </a>
                    ) : (
                      <span className="px-2 text-xs text-muted">
                        Tanpa GPS
                      </span>
                    )}

                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => onDeleteOrder(order.id)}
                      aria-label={`Hapus riwayat order ${order.service} jam ${ctx.shortTime}`}
                      className="min-w-[38px] px-2 hover:text-danger"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      {/* 4. Rangkuman Titik Ramai Seminggu */}
      <div className="order-4 lg:order-none lg:col-span-12">
        <WeeklyHotspotSummaryCard orders={orders} todayDateKey={todayDateKey} />
      </div>
    </div>
  );
};
