import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  BookmarkPlus,
  Check,
  CloudRain,
  Compass,
  ExternalLink,
  Navigation,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  SkipForward,
  Timer,
  Trash2,
} from 'lucide-react';
import type {
  DatePhase,
  GeoCoords,
  PersonalSpot,
  RealtimeHourContext,
  SpotHotspotStatus,
  SpotTag,
  TimePhase,
} from '../types/field';
import { buildMapsDirectionsUrl, getNextCorridorSpot } from '../utils/fieldLogic';
import { formatDistanceLabel } from '../utils/radarHotspotLogic';
import { getCurrentPositionPassive, triggerTimerAlert } from '../utils/storage';
import { RadarSpotMapCard } from './RadarSpotMapCard';

const SPOT_TAGS: SpotTag[] = ['Food Ramai', 'SPX Cepat', 'Parkir Aman', 'Berteduh'];

interface RadarSpotTabProps {
  hotspots: SpotHotspotStatus[];
  timePhase: TimePhase;
  datePhase: DatePhase;
  rainMode: boolean;
  homeMode: boolean;
  personalSpots: PersonalSpot[];
  driverCoords: GeoCoords | null;
  isFollowingGps: boolean;
  isRefreshingGps: boolean;
  gpsMessage: string | null;
  realtimeHour: RealtimeHourContext;
  isDarkMode: boolean;
  hasMapsApiKey: boolean;
  onToggleFollowGps: () => void;
  onRefreshGpsAndHotspots: () => void;
  onAddPersonalSpot: (spot: Omit<PersonalSpot, 'id' | 'createdAt'>) => void;
  onDeletePersonalSpot: (id: string) => void;
  onNotify: (message: string) => void;
}

export const RadarSpotTab: React.FC<RadarSpotTabProps> = ({
  hotspots,
  timePhase,
  datePhase,
  rainMode,
  homeMode,
  personalSpots,
  driverCoords,
  isFollowingGps,
  isRefreshingGps,
  gpsMessage,
  realtimeHour,
  isDarkMode,
  hasMapsApiKey,
  onToggleFollowGps,
  onRefreshGpsAndHotspots,
  onAddPersonalSpot,
  onDeletePersonalSpot,
  onNotify,
}) => {
  const spots = hotspots.map((h) => h.spot);

  // Smart Rotation Timer State
  const [durationMinutes, setDurationMinutes] = useState<15 | 20>(15);
  const [secondsLeft, setSecondsLeft] = useState<number>(15 * 60);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [isExpired, setIsExpired] = useState<boolean>(false);
  const [anchorSpotId, setAnchorSpotId] = useState<string | null>(spots[0]?.id ?? null);
  const [hasManualSelection, setHasManualSelection] = useState<boolean>(false);

  // Personal Spot Form State
  const [spotName, setSpotName] = useState('');
  const [selectedTags, setSelectedTags] = useState<SpotTag[]>(['Food Ramai']);
  const [isSavingGps, setIsSavingGps] = useState(false);
  const [formError, setFormError] = useState('');
  const [lastCoords, setLastCoords] = useState<GeoCoords | null>(null);

  // Auto-follow #1 ranked hotspot until user explicitly picks a spot
  useEffect(() => {
    if (spots.length === 0) return;
    if (!hasManualSelection || !anchorSpotId || !spots.some((s) => s.id === anchorSpotId)) {
      setAnchorSpotId(spots[0].id);
    }
  }, [spots, anchorSpotId, hasManualSelection]);

  useEffect(() => {
    if (!isRunning) return;
    const interval = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(interval);
          setIsRunning(false);
          setIsExpired(true);
          triggerTimerAlert();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [isRunning]);

  const handleSelectDuration = (mins: 15 | 20) => {
    setDurationMinutes(mins);
    setIsRunning(false);
    setIsExpired(false);
    setSecondsLeft(mins * 60);
  };

  const handleResetTimer = () => {
    setIsRunning(false);
    setIsExpired(false);
    setSecondsLeft(durationMinutes * 60);
  };

  const nextSuggestedSpot = getNextCorridorSpot(spots, anchorSpotId);

  const handleShiftToNextSpot = () => {
    if (!nextSuggestedSpot) return;
    setAnchorSpotId(nextSuggestedSpot.id);
    setIsExpired(false);
    setSecondsLeft(durationMinutes * 60);
    onNotify(`Titik pantau digeser ke ${nextSuggestedSpot.name}`);
  };

  const toggleTag = (tag: SpotTag) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const handleSaveSpot = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = spotName.trim();
    if (!trimmed) {
      setFormError('Isi nama spot terlebih dahulu.');
      return;
    }
    setFormError('');
    setIsSavingGps(true);

    const coords = (await getCurrentPositionPassive(true)) ?? driverCoords;
    setLastCoords(coords);

    onAddPersonalSpot({
      name: trimmed,
      tags: selectedTags.length > 0 ? selectedTags : ['Food Ramai'],
      lat: coords?.lat ?? null,
      lng: coords?.lng ?? null,
    });

    setSpotName('');
    setIsSavingGps(false);
    onNotify(
      coords
        ? `Spot "${trimmed}" disimpan dengan koordinat GPS.`
        : `Spot "${trimmed}" disimpan (tanpa koordinat GPS).`
    );
  };

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');
  const totalSec = durationMinutes * 60;
  const elapsedPercent = Math.round(((totalSec - secondsLeft) / totalSec) * 100);

  const modeSummary = (() => {
    if (rainMode && homeMode) {
      return 'Mode Hujan & Mode Pulang aktif: titik berteduh layak diurutkan berantai menuju Ciomas.';
    }
    if (rainMode) {
      return 'Mode Hujan aktif: menampilkan spot berteduh aman & ramai pesanan saat hujan.';
    }
    if (homeMode) {
      return 'Mode Pulang aktif: urutan koridor berantai dari Pusat Bogor menuju Ciomas.';
    }
    return `Titik aktif realtime jam ${realtimeHour.currentHourLabel} · ${timePhase} (${datePhase}).`;
  })();

  return (
    <div className="space-y-5">
      {/* 0. Google Maps Styled Realtime Radar Spot Map */}
      <RadarSpotMapCard
        hotspots={hotspots}
        personalSpots={personalSpots}
        driverCoords={driverCoords}
        isFollowingGps={isFollowingGps}
        isRefreshingGps={isRefreshingGps}
        gpsMessage={gpsMessage}
        realtimeHour={realtimeHour}
        isDarkMode={isDarkMode}
        hasMapsApiKey={hasMapsApiKey}
        selectedSpotId={anchorSpotId}
        onSelectSpot={(id) => {
          setHasManualSelection(true);
          setAnchorSpotId(id);
        }}
        onToggleFollowGps={onToggleFollowGps}
        onRefreshGpsAndHotspots={onRefreshGpsAndHotspots}
        onUseSpotInTimer={(id) => {
          const matched = hotspots.find((h) => h.spot.id === id);
          setHasManualSelection(true);
          setAnchorSpotId(id);
          if (matched) {
            onNotify(`Titik timer disetel ke ${matched.spot.name}`);
          }
        }}
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:grid-rows-[auto_1fr] lg:items-start">
        {/* 1. Smart Rotation Timer Card */}
        <section
          aria-labelledby="timer-heading"
          className="order-1 rounded-3xl border border-slate-200 bg-white p-4 shadow-xs transition-colors dark:border-white/[0.08] dark:bg-[#1A1A1A] sm:p-5 lg:order-none lg:col-span-5 lg:col-start-1 lg:row-start-1"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Timer className="h-5 w-5 shrink-0 text-[#EE4D2D] dark:text-[#C6FF4A]" aria-hidden="true" />
              <h2
                id="timer-heading"
                className="truncate text-[15px] font-bold text-slate-900 dark:text-white sm:text-base"
              >
                Timer Rotasi
              </h2>
            </div>

            <div
              role="group"
              aria-label="Pilih durasi rotasi"
              className="inline-flex shrink-0 rounded-xl bg-slate-100 p-1 dark:bg-zinc-800"
            >
              {([15, 20] as const).map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => handleSelectDuration(mins)}
                  aria-pressed={durationMinutes === mins}
                  className={`min-h-[36px] rounded-lg px-2.5 py-1 text-xs font-semibold transition-all duration-150 whitespace-nowrap sm:px-3 ${
                    durationMinutes === mins
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-zinc-950 dark:text-zinc-50'
                      : 'text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-100'
                  }`}
                >
                  {mins} Menit
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4 flex items-end justify-between gap-4">
            <div>
              <div
                data-testid="rotation-timer-display"
                className={`font-mono-num text-4xl font-bold tracking-tight sm:text-5xl ${
                  isExpired ? 'text-[#EE4D2D]' : 'text-slate-900 dark:text-zinc-50'
                }`}
              >
                {mm}:{ss}
              </div>
              <p className="mt-1 text-xs font-medium text-slate-500 dark:text-zinc-400">
                {isExpired
                  ? 'Waktu ngetem selesai — saatnya geser ke titik berikutnya.'
                  : isRunning
                  ? 'Timer berjalan. Jika anyep hingga habis, segera geser.'
                  : 'Pilih durasi 15 atau 20 menit saat mulai menunggu order.'}
              </p>
            </div>
          </div>

          <div
            aria-hidden="true"
            className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-zinc-800"
          >
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                isExpired ? 'bg-amber-500' : 'bg-[#EE4D2D]'
              }`}
              style={{ width: `${elapsedPercent}%` }}
            />
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => {
                setIsExpired(false);
                setIsRunning((prev) => !prev);
              }}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#EE4D2D] px-3 py-2 text-sm font-bold text-white shadow-xs transition-all hover:bg-[#d93f20] active:scale-[0.98]"
            >
              {isRunning ? (
                <>
                  <Pause className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Jeda</span>
                </>
              ) : (
                <>
                  <Play className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Mulai</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleResetTimer}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-700 transition-all hover:bg-slate-100 active:scale-[0.98] dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
            >
              <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Reset</span>
            </button>

            <button
              type="button"
              onClick={handleShiftToNextSpot}
              disabled={!nextSuggestedSpot}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-800 transition-all hover:bg-slate-50 active:scale-[0.98] disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
            >
              <SkipForward className="h-4 w-4 shrink-0 text-[#EE4D2D]" aria-hidden="true" />
              <span>Geser</span>
            </button>
          </div>

          {nextSuggestedSpot && (
            <div className="mt-4 rounded-xl bg-slate-50 p-3 dark:bg-zinc-800/70">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#EE4D2D] dark:text-[#FF7A59]">
                    Saran Geser Koridor Berikutnya
                  </p>
                  <p className="mt-0.5 text-sm font-bold text-slate-900 dark:text-zinc-100">
                    {nextSuggestedSpot.name}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-zinc-400">
                    {nextSuggestedSpot.area} · {nextSuggestedSpot.corridorLabel}
                  </p>
                </div>
                <a
                  href={buildMapsDirectionsUrl(
                    nextSuggestedSpot.lat,
                    nextSuggestedSpot.lng,
                    nextSuggestedSpot.name
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[40px] items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200 whitespace-nowrap shrink-0"
                >
                  <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Maps</span>
                </a>
              </div>
            </div>
          )}
        </section>

        {/* 3. Save Personal Gacor Spot Section */}
        <section
          aria-labelledby="save-spot-heading"
          className="order-3 rounded-3xl border border-slate-200 bg-white p-4 shadow-xs transition-colors dark:border-white/[0.08] dark:bg-[#1A1A1A] sm:p-5 lg:order-none lg:col-span-5 lg:col-start-1 lg:row-start-2"
        >
          <div className="flex items-center gap-2">
            <BookmarkPlus className="h-5 w-5 text-[#EE4D2D] dark:text-[#C6FF4A]" aria-hidden="true" />
            <h2
              id="save-spot-heading"
              className="text-base font-bold text-slate-900 dark:text-white"
            >
              Simpan Spot Gacor Pribadi
            </h2>
          </div>

          <form onSubmit={handleSaveSpot} className="mt-3 space-y-3" noValidate>
            <div>
              <label
                htmlFor="personal-spot-name"
                className="block text-xs font-semibold text-slate-700 dark:text-zinc-300"
              >
                Nama Spot / Warung / Titik Mangkal
              </label>
              <input
                id="personal-spot-name"
                type="text"
                value={spotName}
                onChange={(e) => {
                  setSpotName(e.target.value);
                  if (formError) setFormError('');
                }}
                placeholder="Contoh: Teras Alfamart Ciomas"
                className="mt-1.5 min-h-[46px] w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-[#EE4D2D] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#EE4D2D]/20 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-[#FF7A59]"
              />
              {formError && (
                <p role="alert" className="mt-1 text-xs font-semibold text-red-600 dark:text-red-400">
                  {formError}
                </p>
              )}
            </div>

            <div>
              <span className="block text-xs font-semibold text-slate-700 dark:text-zinc-300">
                Karakter Spot (Pilih satu atau lebih)
              </span>
              <div className="mt-1.5 grid grid-cols-2 gap-2">
                {SPOT_TAGS.map((tag) => {
                  const active = selectedTags.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => toggleTag(tag)}
                      aria-pressed={active}
                      className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-all duration-150 ${
                        active
                          ? 'border-[#EE4D2D] bg-[#EE4D2D]/10 text-[#EE4D2D] dark:border-[#FF7A59] dark:bg-[#EE4D2D]/20 dark:text-[#FF7A59]'
                          : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-800'
                      }`}
                    >
                      {active && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                      <span className="truncate">{tag}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="submit"
              disabled={isSavingGps}
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-bold text-white transition-all hover:bg-slate-800 active:scale-[0.98] disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200"
            >
              <Compass className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {isSavingGps ? 'Mengambil Koordinat GPS...' : 'Simpan Spot & Koordinat GPS'}
              </span>
            </button>

            {lastCoords && (
              <p className="font-mono-num text-[11px] text-slate-500 dark:text-zinc-400">
                GPS terakhir: {lastCoords.lat}, {lastCoords.lng}
              </p>
            )}
          </form>

          <div className="mt-5 border-t border-slate-100 pt-4 dark:border-zinc-800">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                Spot Tersimpan ({personalSpots.length})
              </h3>
            </div>

            {personalSpots.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500 dark:text-zinc-400">
                Belum ada spot pribadi tersimpan. Simpan titik mangkal andalanmu di sini.
              </p>
            ) : (
              <ul className="mt-2.5 divide-y divide-slate-100 dark:divide-zinc-800">
                {personalSpots.map((spot) => {
                  const mapUrl =
                    spot.lat !== null && spot.lng !== null
                      ? buildMapsDirectionsUrl(spot.lat, spot.lng, spot.name)
                      : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                          `${spot.name} Bogor`
                        )}`;
                  return (
                    <li
                      key={spot.id}
                      className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-slate-900 dark:text-zinc-100">
                          {spot.name}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400">
                          {spot.tags.join(' · ')}
                          {spot.lat !== null && spot.lng !== null
                            ? ` · ${spot.lat.toFixed(4)}, ${spot.lng.toFixed(4)}`
                            : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <a
                          href={mapUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Buka ${spot.name} di Google Maps`}
                          className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                        >
                          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Maps</span>
                        </a>
                        <button
                          type="button"
                          onClick={() => onDeletePersonalSpot(spot.id)}
                          aria-label={`Hapus spot ${spot.name}`}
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
          </div>
        </section>

        {/* 2. Curated Bogor & Ciomas Spot Recommendations (Enhanced with 2-Hour Accuracy & GPS Distance) */}
        <section
          aria-labelledby="spot-list-heading"
          className="order-2 space-y-3 lg:order-none lg:col-span-7 lg:col-start-6 lg:row-start-1 lg:row-span-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <div>
              <h2
                id="spot-list-heading"
                className="text-base font-bold text-slate-900 dark:text-zinc-50 sm:text-lg"
              >
                Rekomendasi Spot Bogor &amp; Ciomas
              </h2>
              <p className="mt-0.5 text-xs font-medium text-slate-600 dark:text-zinc-400">
                {modeSummary}
              </p>
            </div>
            <span className="font-mono-num text-xs font-bold text-[#EE4D2D] dark:text-[#FF7A59]">
              {hotspots.length} Titik Aktif
            </span>
          </div>

          <AnimatePresence mode="popLayout">
            <motion.div
              key={`${rainMode}-${homeMode}-${timePhase}-${realtimeHour.hourKey}`}
              initial={{ opacity: 0.4, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0.4, y: -4 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-3"
              data-testid="recommended-spots-list"
            >
              {hotspots.map((item) => {
                const { spot } = item;
                const isAnchored = spot.id === anchorSpotId;

                return (
                  <article
                    key={spot.id}
                    className={`rounded-3xl border p-4 shadow-xs transition-all duration-200 ${
                      isAnchored
                        ? 'border-[#EE4D2D]/60 bg-white dark:border-[#C6FF4A]/50 dark:bg-[#1A1A1A]'
                        : 'border-slate-200 bg-white dark:border-white/[0.08] dark:bg-[#1A1A1A]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-slate-500 dark:text-zinc-400">
                          {homeMode ? (
                            <span className="font-bold text-amber-700 dark:text-amber-400">
                              Koridor {item.rank}
                            </span>
                          ) : (
                            <span>#{item.rank}</span>
                          )}
                          <span aria-hidden="true"> · </span>
                          <span>{spot.area}</span>
                          <span aria-hidden="true"> · </span>
                          <span>{spot.serviceFocus.join(' / ')}</span>
                          <span aria-hidden="true"> · </span>
                          <span
                            className={`font-semibold ${
                              item.hotnessLevel === 'Sangat Ramai'
                                ? 'text-[#EE4D2D] dark:text-[#FF7A59]'
                                : item.hotnessLevel === 'Ramai'
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-slate-600 dark:text-zinc-400'
                            }`}
                          >
                            {item.hotnessLevel}
                          </span>
                          {item.distanceKm !== null && (
                            <>
                              <span aria-hidden="true"> · </span>
                              <span className="font-mono-num font-semibold text-sky-700 dark:text-sky-400">
                                {formatDistanceLabel(item.distanceKm)}
                              </span>
                            </>
                          )}
                        </p>

                        <h3 className="mt-1 text-base font-bold text-slate-900 dark:text-zinc-50">
                          {spot.name}
                        </h3>
                      </div>

                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <span
                          className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-bold ${
                            item.accuracyTier === 'Tinggi'
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'
                              : item.accuracyTier === 'Sedang'
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
                              : 'bg-slate-100 text-slate-700 dark:bg-zinc-800 dark:text-zinc-300'
                          }`}
                        >
                          <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                          <span className="font-mono-num">{item.accuracyPercent}% Akurat</span>
                        </span>

                        {spot.rainSafe && (
                          <span
                            title="Tersedia tempat berteduh"
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-700 dark:text-sky-400"
                          >
                            <CloudRain className="h-3 w-3" aria-hidden="true" />
                            <span>Teduh</span>
                          </span>
                        )}
                      </div>
                    </div>

                    <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-zinc-300">
                      {spot.description}
                    </p>

                    <p className="mt-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                      {item.reason} · Jam ramai: <span className="font-mono-num">{item.activeHourWindowLabel}</span>
                    </p>

                    <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
                      <strong className="font-semibold text-slate-700 dark:text-zinc-300">
                        Berteduh:
                      </strong>{' '}
                      {spot.shelterNote}
                    </p>

                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <a
                        href={buildMapsDirectionsUrl(spot.lat, spot.lng, spot.name)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#EE4D2D] px-4 py-2 text-xs font-bold text-white shadow-xs transition-all hover:bg-[#d93f20] active:scale-[0.98] sm:flex-none"
                      >
                        <Navigation className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>Buka Rute Maps</span>
                      </a>

                      <button
                        type="button"
                        onClick={() => {
                          setHasManualSelection(true);
                          setAnchorSpotId(spot.id);
                          onNotify(`Titik radar & timer disetel ke ${spot.name}`);
                        }}
                        className={`inline-flex min-h-[44px] items-center justify-center rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
                          isAnchored
                            ? 'border-[#EE4D2D]/40 bg-[#EE4D2D]/10 text-[#EE4D2D] dark:border-[#FF7A59]/40 dark:text-[#FF7A59]'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800'
                        }`}
                      >
                        {isAnchored ? 'Dipantau di Radar' : 'Pantau di Radar'}
                      </button>
                    </div>
                  </article>
                );
              })}
            </motion.div>
          </AnimatePresence>
        </section>
      </div>
    </div>
  );
};
