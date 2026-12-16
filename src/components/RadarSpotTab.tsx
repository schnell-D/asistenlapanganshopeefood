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
import { Badge } from './ui/Badge';
import { Button } from './ui/Button';
import { Card } from './ui/Card';
import { Chip } from './ui/Chip';
import { Input } from './ui/Input';
import { ProgressBar } from './ui/ProgressBar';
import { SectionHeader } from './ui/SectionHeader';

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
  onToggleFollowGps,
  onRefreshGpsAndHotspots,
  onAddPersonalSpot,
  onDeletePersonalSpot,
  onNotify,
}) => {
  const spots = hotspots.map((h) => h.spot);

  const [durationMinutes, setDurationMinutes] = useState<15 | 20>(15);
  const [secondsLeft, setSecondsLeft] = useState<number>(15 * 60);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [isExpired, setIsExpired] = useState<boolean>(false);
  const [anchorSpotId, setAnchorSpotId] = useState<string | null>(spots[0]?.id ?? null);
  const [hasManualSelection, setHasManualSelection] = useState<boolean>(false);

  const [spotName, setSpotName] = useState('');
  const [selectedTags, setSelectedTags] = useState<SpotTag[]>(['Food Ramai']);
  const [isSavingGps, setIsSavingGps] = useState(false);
  const [formError, setFormError] = useState('');
  const [lastCoords, setLastCoords] = useState<GeoCoords | null>(null);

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
      {/* 0. OpenStreetMap Realtime Radar Spot Map */}
      <RadarSpotMapCard
        hotspots={hotspots}
        personalSpots={personalSpots}
        driverCoords={driverCoords}
        isFollowingGps={isFollowingGps}
        isRefreshingGps={isRefreshingGps}
        gpsMessage={gpsMessage}
        realtimeHour={realtimeHour}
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
        <Card
          as="section"
          aria-labelledby="timer-heading"
          padding="md"
          className="order-1 lg:order-none lg:col-span-5 lg:col-start-1 lg:row-start-1"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <Timer className="h-5 w-5 shrink-0 text-muted" aria-hidden="true" />
              <h2
                id="timer-heading"
                className="truncate text-[15px] font-extrabold text-ink sm:text-base"
              >
                Timer Rotasi
              </h2>
            </div>

            <div
              role="group"
              aria-label="Pilih durasi rotasi"
              className="flex shrink-0 items-center gap-1.5"
            >
              {([15, 20] as const).map((mins) => (
                <Chip
                  key={mins}
                  variant="neutral"
                  active={durationMinutes === mins}
                  onClick={() => handleSelectDuration(mins)}
                >
                  {mins} Menit
                </Chip>
              ))}
            </div>
          </div>

          <div className="mt-4 flex items-end justify-between gap-4">
            <div>
              <div
                data-testid="rotation-timer-display"
                className={`font-mono-num text-4xl font-bold tracking-tight sm:text-5xl ${
                  isExpired ? 'text-danger' : 'text-ink'
                }`}
              >
                {mm}:{ss}
              </div>
              <p className="mt-1 text-xs font-medium text-muted">
                {isExpired
                  ? 'Waktu ngetem selesai — saatnya geser ke titik berikutnya.'
                  : isRunning
                  ? 'Timer berjalan. Jika anyep hingga habis, segera geser.'
                  : 'Pilih durasi 15 atau 20 menit saat mulai menunggu order.'}
              </p>
            </div>
          </div>

          <ProgressBar
            value={elapsedPercent}
            max={100}
            label="Progres timer rotasi"
            className="mt-3"
          />

          <div className="mt-4 grid grid-cols-3 gap-2">
            <Button
              variant="secondary"
              size="md"
              onClick={() => {
                setIsExpired(false);
                setIsRunning((prev) => !prev);
              }}
              className={isRunning ? 'border-accent/60 text-accent' : ''}
            >
              {isRunning ? (
                <>
                  <Pause className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Jeda</span>
                </>
              ) : (
                <>
                  <Play className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
                  <span>Mulai</span>
                </>
              )}
            </Button>

            <Button variant="secondary" size="md" onClick={handleResetTimer}>
              <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Reset</span>
            </Button>

            <Button
              variant="secondary"
              size="md"
              onClick={handleShiftToNextSpot}
              disabled={!nextSuggestedSpot}
            >
              <SkipForward className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Geser</span>
            </Button>
          </div>

          {nextSuggestedSpot && (
            <Card variant="inset" padding="sm" className="mt-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-extrabold uppercase tracking-wider text-muted">
                    Saran Geser Koridor Berikutnya
                  </p>
                  <p className="mt-0.5 text-sm font-bold text-ink">
                    {nextSuggestedSpot.name}
                  </p>
                  <p className="text-xs text-muted">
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
                  className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-full border border-line bg-card2 px-3 py-1.5 text-xs font-extrabold uppercase tracking-wider text-ink transition hover:border-accent/60 whitespace-nowrap"
                >
                  <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Maps</span>
                </a>
              </div>
            </Card>
          )}
        </Card>

        {/* 3. Save Personal Gacor Spot Section */}
        <Card
          as="section"
          aria-labelledby="save-spot-heading"
          padding="md"
          className="order-3 lg:order-none lg:col-span-5 lg:col-start-1 lg:row-start-2"
        >
          <SectionHeader
            headingId="save-spot-heading"
            title="Simpan Spot Gacor Pribadi"
            icon={<BookmarkPlus className="h-5 w-5" />}
          />

          <form onSubmit={handleSaveSpot} className="mt-4 space-y-3" noValidate>
            <Input
              id="personal-spot-name"
              type="text"
              label="Nama Spot / Warung / Titik Mangkal"
              value={spotName}
              onChange={(e) => {
                setSpotName(e.target.value);
                if (formError) setFormError('');
              }}
              placeholder="Contoh: Teras Alfamart Ciomas"
              error={formError}
            />

            <div>
              <span className="block text-[11px] font-bold uppercase tracking-wider text-muted">
                Karakter Spot (Pilih satu atau lebih)
              </span>
              <div className="mt-1.5 grid grid-cols-2 gap-2">
                {SPOT_TAGS.map((tag) => {
                  const active = selectedTags.includes(tag);
                  return (
                    <Chip
                      key={tag}
                      variant="neutral"
                      active={active}
                      onClick={() => toggleTag(tag)}
                      icon={active ? <Check className="h-3.5 w-3.5" /> : undefined}
                      className="w-full justify-center"
                    >
                      {tag}
                    </Chip>
                  );
                })}
              </div>
            </div>

            <Button
              type="submit"
              variant="secondary"
              size="lg"
              fullWidth
              disabled={isSavingGps}
            >
              <Compass className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {isSavingGps ? 'Mengambil Koordinat GPS...' : 'Simpan Spot & Koordinat GPS'}
              </span>
            </Button>

            {lastCoords && (
              <p className="font-mono-num text-[11px] text-muted">
                GPS terakhir: {lastCoords.lat}, {lastCoords.lng}
              </p>
            )}
          </form>

          <div className="mt-5 border-t border-line pt-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-muted">
                Spot Tersimpan ({personalSpots.length})
              </h3>
            </div>

            {personalSpots.length === 0 ? (
              <p className="mt-2 text-xs text-muted">
                Belum ada spot pribadi tersimpan. Simpan titik mangkal andalanmu di sini.
              </p>
            ) : (
              <ul className="mt-2.5 divide-y divide-line">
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
                        <p className="truncate text-sm font-bold text-ink">
                          {spot.name}
                        </p>
                        <p className="mt-0.5 text-xs text-muted">
                          {spot.tags.join(' · ')}
                          {spot.lat !== null && spot.lng !== null
                            ? ` · ${spot.lat.toFixed(4)}, ${spot.lng.toFixed(4)}`
                            : ''}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <a
                          href={mapUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Buka ${spot.name} di Google Maps`}
                          className="inline-flex min-h-[38px] items-center gap-1 rounded-full border border-line bg-card2 px-3 py-1.5 text-xs font-bold text-ink transition hover:border-accent/60"
                        >
                          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Maps</span>
                        </a>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => onDeletePersonalSpot(spot.id)}
                          aria-label={`Hapus spot ${spot.name}`}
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
          </div>
        </Card>

        {/* 2. Curated Bogor & Ciomas Spot Recommendations */}
        <section
          aria-labelledby="spot-list-heading"
          className="order-2 space-y-3 lg:order-none lg:col-span-7 lg:col-start-6 lg:row-start-1 lg:row-span-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <div>
              <h2
                id="spot-list-heading"
                className="text-base font-extrabold text-ink sm:text-lg"
              >
                Rekomendasi Spot Bogor &amp; Ciomas
              </h2>
              <p className="mt-0.5 text-xs font-medium text-muted">
                {modeSummary}
              </p>
            </div>
            <span className="font-mono-num text-xs font-extrabold text-accent">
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
                  <Card
                    as="article"
                    key={spot.id}
                    variant={isAnchored ? 'accent' : 'default'}
                    padding="md"
                    className="transition-all duration-150"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-muted">
                          {homeMode ? (
                            <span className="font-bold text-warn">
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
                                ? 'text-danger'
                                : item.hotnessLevel === 'Ramai'
                                ? 'text-warn'
                                : 'text-muted'
                            }`}
                          >
                            {item.hotnessLevel}
                          </span>
                          {item.distanceKm !== null && (
                            <>
                              <span aria-hidden="true"> · </span>
                              <span className="font-mono-num font-semibold text-ink">
                                {formatDistanceLabel(item.distanceKm)}
                              </span>
                            </>
                          )}
                        </p>

                        <h3 className="mt-1 text-base font-bold text-ink">
                          {spot.name}
                        </h3>
                      </div>

                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <Badge
                          variant={
                            item.accuracyTier === 'Tinggi'
                              ? 'lime-soft'
                              : item.accuracyTier === 'Sedang'
                              ? 'amber'
                              : 'neutral'
                          }
                        >
                          <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                          <span className="font-mono-num">{item.accuracyPercent}% Akurat</span>
                        </Badge>

                        {spot.rainSafe && (
                          <Badge variant="neutral" title="Tersedia tempat berteduh">
                            <CloudRain className="h-3 w-3" aria-hidden="true" />
                            <span>Teduh</span>
                          </Badge>
                        )}
                      </div>
                    </div>

                    <p className="mt-1.5 text-sm leading-relaxed text-ink/85">
                      {spot.description}
                    </p>

                    <p className="mt-1.5 text-xs font-medium text-accent">
                      {item.reason} · Jam ramai: <span className="font-mono-num">{item.activeHourWindowLabel}</span>
                    </p>

                    <p className="mt-1 text-xs text-muted">
                      <strong className="font-semibold text-ink">
                        Berteduh:
                      </strong>{' '}
                      {spot.shelterNote}
                    </p>

                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <a
                        href={buildMapsDirectionsUrl(spot.lat, spot.lng, spot.name)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-full border border-line bg-card2 px-4 py-2 text-xs font-extrabold uppercase tracking-wider text-ink transition hover:border-accent/60 active:scale-[0.98] sm:flex-none"
                      >
                        <Navigation className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>Buka Rute Maps</span>
                      </a>

                      <Button
                        variant="secondary"
                        size="md"
                        onClick={() => {
                          setHasManualSelection(true);
                          setAnchorSpotId(spot.id);
                          onNotify(`Titik radar & timer disetel ke ${spot.name}`);
                        }}
                        className={isAnchored ? 'border-accent/70 text-accent' : ''}
                      >
                        {isAnchored ? 'Dipantau di Radar' : 'Pantau di Radar'}
                      </Button>
                    </div>
                  </Card>
                );
              })}
            </motion.div>
          </AnimatePresence>
        </section>
      </div>
    </div>
  );
};
