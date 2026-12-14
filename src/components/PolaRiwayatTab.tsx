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

interface PolaRiwayatTabProps {
  orders: OrderLog[];
  todayDateKey: string;
  isDarkMode: boolean;
  hasMapsApiKey: boolean;
  onDeleteOrder: (id: string) => void;
}

export const PolaRiwayatTab: React.FC<PolaRiwayatTabProps> = ({
  orders,
  todayDateKey,
  isDarkMode,
  hasMapsApiKey,
  onDeleteOrder,
}) => {
  const summary = analyzeOrderPatterns(orders, todayDateKey);
  const allOrdersSorted = [...orders].sort((a, b) => b.timestamp - a.timestamp);

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:grid-rows-[auto_1fr] lg:items-start">
      {/* 1. Jam Tersibuk Akun Summary (1st on mobile, Top-Left on desktop) */}
      <section
        aria-labelledby="pattern-summary-heading"
        className="order-1 rounded-3xl border border-slate-200 bg-white p-4 shadow-xs dark:border-white/[0.08] dark:bg-[#1A1A1A] sm:p-5 lg:order-none lg:col-span-5 lg:col-start-1 lg:row-start-1"
      >
        <div className="flex items-center gap-2">
          <BarChart3 className="h-5 w-5 text-[#EE4D2D] dark:text-[#C6FF4A]" aria-hidden="true" />
          <h2
            id="pattern-summary-heading"
            className="text-base font-bold text-slate-900 dark:text-white"
          >
            Jam Tersibuk Akun
          </h2>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3">
          <div className="rounded-2xl bg-slate-100/80 p-3.5 dark:bg-[#111111]">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
              Total Order Hari Ini
            </p>
            <p
              data-testid="today-order-total"
              className="font-mono-num mt-1 text-3xl font-bold text-slate-900 dark:text-white"
            >
              {summary.totalToday}
            </p>
          </div>

          <div className="rounded-2xl bg-slate-100/80 p-3.5 dark:bg-[#111111]">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
              Jam Paling Produktif
            </p>
            <p
              data-testid="peak-hour-range"
              className="font-mono-num mt-1.5 whitespace-nowrap text-[13px] font-bold text-[#EE4D2D] dark:text-[#C6FF4A] sm:text-base"
            >
              {summary.peakHourRange}
            </p>
            {summary.peakHourCount > 0 && (
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-zinc-400">
                {summary.peakHourCount} order tercatat di rentang ini
              </p>
            )}
          </div>
        </div>

        {/* Food vs SPX Comparison */}
        <div className="mt-4 rounded-xl bg-slate-100/80 p-4 dark:bg-zinc-800/60">
          <div className="flex items-center justify-between text-xs font-semibold">
            <span className="inline-flex items-center gap-1.5 text-[#EE4D2D] dark:text-[#FF7A59]">
              <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Food: {summary.foodCount} ({summary.foodPercent}%)</span>
            </span>
            <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-zinc-300">
              <Package className="h-3.5 w-3.5" aria-hidden="true" />
              <span>SPX: {summary.spxCount} ({summary.spxPercent}%)</span>
            </span>
          </div>

          <div
            aria-label="Perbandingan order Food dan SPX"
            className="mt-2.5 flex h-3 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-zinc-800"
          >
            {summary.totalToday > 0 ? (
              <>
                <div
                  className="h-full bg-[#EE4D2D] transition-all duration-300"
                  style={{ width: `${summary.foodPercent}%` }}
                />
                <div
                  className="h-full bg-slate-800 transition-all duration-300 dark:bg-zinc-300"
                  style={{ width: `${summary.spxPercent}%` }}
                />
              </>
            ) : null}
          </div>

          <p className="mt-2 text-xs text-slate-500 dark:text-zinc-400">
            Data dihitung otomatis dari tombol catat cepat <strong>+ Food</strong> dan{' '}
            <strong>+ SPX</strong> di kokpit atas.
          </p>
        </div>
      </section>

      {/* 2. Google Maps Order Intensity Heatmap (2nd on mobile, Right Column spanning 2 rows on desktop) */}
      <div className="order-2 lg:order-none lg:col-span-7 lg:col-start-6 lg:row-start-1 lg:row-span-2">
        <OrderHeatmapCard
          orders={orders}
          todayDateKey={todayDateKey}
          isDarkMode={isDarkMode}
          hasMapsApiKey={hasMapsApiKey}
        />
      </div>

      {/* 3. Daftar Riwayat Order Masuk (3rd on mobile, Bottom-Left on desktop) */}
      <section
        aria-labelledby="order-history-heading"
        className="order-3 rounded-3xl border border-slate-200 bg-white p-4 shadow-xs dark:border-white/[0.08] dark:bg-[#1A1A1A] sm:p-5 lg:order-none lg:col-span-5 lg:col-start-1 lg:row-start-2"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Clock className="h-5 w-5 text-[#EE4D2D] dark:text-[#C6FF4A]" aria-hidden="true" />
            <h2
              id="order-history-heading"
              className="text-base font-bold text-slate-900 dark:text-white"
            >
              Riwayat Order Masuk
            </h2>
          </div>
          <span className="font-mono-num text-xs font-semibold text-slate-500 dark:text-zinc-400">
            {allOrdersSorted.length} Catatan
          </span>
        </div>

        {allOrdersSorted.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-slate-300 p-6 text-center dark:border-zinc-700">
            <p className="text-sm font-semibold text-slate-700 dark:text-zinc-200">
              Belum ada order yang dicatat hari ini
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
              Setiap kali order masuk, ketuk <strong>+ Food</strong> atau{' '}
              <strong>+ SPX</strong> di kokpit atas untuk merekam jam &amp; lokasi.
            </p>
          </div>
        ) : (
          <ul
            data-testid="order-history-list"
            className="mt-3 divide-y divide-slate-100 dark:divide-zinc-800"
          >
            {allOrdersSorted.map((order) => {
              const ctx = getWibClockContext(new Date(order.timestamp));
              const hasCoords = order.lat !== null && order.lng !== null;

              return (
                <li
                  key={order.id}
                  className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-1"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                        order.service === 'Food'
                          ? 'bg-[#EE4D2D]/10 text-[#EE4D2D] dark:bg-[#EE4D2D]/20 dark:text-[#FF7A59]'
                          : 'bg-slate-900/10 text-slate-800 dark:bg-zinc-100/10 dark:text-zinc-200'
                      }`}
                    >
                      {order.service === 'Food' ? (
                        <ShoppingBag className="h-5 w-5" aria-hidden="true" />
                      ) : (
                        <Package className="h-5 w-5" aria-hidden="true" />
                      )}
                    </div>

                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 dark:text-zinc-100">
                        {order.service === 'Food' ? 'ShopeeFood' : 'SPX Instant'}
                      </p>
                      <p className="font-mono-num mt-0.5 text-xs text-slate-500 dark:text-zinc-400">
                        {ctx.timeString} WIB · {ctx.dateLabel}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {hasCoords ? (
                      <a
                        href={buildMapsDirectionsUrl(order.lat!, order.lng!)}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Lihat lokasi order ${order.service} jam ${ctx.shortTime} di Maps`}
                        className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                      >
                        <MapPin className="h-3.5 w-3.5 text-[#EE4D2D]" aria-hidden="true" />
                        <span>Lokasi</span>
                        <ExternalLink className="h-3 w-3 opacity-60" aria-hidden="true" />
                      </a>
                    ) : (
                      <span className="px-2 text-xs text-slate-400 dark:text-zinc-500">
                        Tanpa GPS
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={() => onDeleteOrder(order.id)}
                      aria-label={`Hapus riwayat order ${order.service} jam ${ctx.shortTime}`}
                      className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600 dark:text-zinc-500 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* 4. Rangkuman Titik Ramai Seminggu (Full-width bottom summary) */}
      <div className="order-4 lg:order-none lg:col-span-12">
        <WeeklyHotspotSummaryCard orders={orders} todayDateKey={todayDateKey} />
      </div>
    </div>
  );
};
