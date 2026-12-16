import React, { useState } from 'react';
import {
  Clock3,
  Coffee,
  Compass,
  Database,
  Download,
  ExternalLink,
  Fuel,
  RotateCcw,
  Store,
  Trash2,
  Wrench,
  Zap,
} from 'lucide-react';
import type { GeoCoords, RestoNote } from '../types/field';
import { buildMapsFacilitySearchUrl } from '../utils/fieldLogic';
import { getCurrentPositionPassive } from '../utils/storage';
import { Badge, Button, Card, Input, SectionHeader } from './ui';

interface UtilitasTabProps {
  coords: GeoCoords | null;
  onUpdateCoords: (coords: GeoCoords | null) => void;
  restoNotes: RestoNote[];
  onAddRestoNote: (note: Omit<RestoNote, 'id' | 'createdAt'>) => void;
  onDeleteRestoNote: (id: string) => void;
  onExportCsv: () => void;
  onResetDailyData: () => void;
  onNotify: (message: string) => void;
}

const FACILITY_SHORTCUTS = [
  { label: 'SPBU Terdekat', query: 'SPBU Pertamina', icon: Fuel },
  { label: 'Masjid / Toilet Umum', query: 'Masjid terdekat', icon: Compass },
  { label: 'Tambal Ban Motor', query: 'Tambal ban motor', icon: Wrench },
  { label: 'Warung Kopi / Berteduh', query: 'Warung kopi', icon: Coffee },
];

export const UtilitasTab: React.FC<UtilitasTabProps> = ({
  coords,
  onUpdateCoords,
  restoNotes,
  onAddRestoNote,
  onDeleteRestoNote,
  onExportCsv,
  onResetDailyData,
  onNotify,
}) => {
  const [restoName, setRestoName] = useState('');
  const [restoStatus, setRestoStatus] = useState<'fast' | 'slow'>('fast');
  const [restoReason, setRestoReason] = useState('');
  const [restoError, setRestoError] = useState('');
  const [isLocating, setIsLocating] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  const handleRefreshGps = async () => {
    setIsLocating(true);
    const fresh = await getCurrentPositionPassive();
    onUpdateCoords(fresh);
    setIsLocating(false);
    onNotify(
      fresh
        ? `Lokasi GPS diperbarui (${fresh.lat.toFixed(4)}, ${fresh.lng.toFixed(4)})`
        : 'GPS tidak tersedia atau izin lokasi ditolak; pintasan memakai area Bogor & Ciomas.'
    );
  };

  const handleSubmitResto = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = restoName.trim();
    const trimmedReason = restoReason.trim();
    if (!trimmedName) {
      setRestoError('Masukkan nama resto terlebih dahulu.');
      return;
    }
    setRestoError('');
    onAddRestoNote({
      name: trimmedName,
      status: restoStatus,
      reason: trimmedReason || (restoStatus === 'fast' ? 'Cepat siap' : 'Antrean lama'),
    });
    setRestoName('');
    setRestoReason('');
    onNotify(`Catatan resto "${trimmedName}" disimpan.`);
  };

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
      {/* Left Column: 1-Klik Fasilitas Terdekat + Ekspor & Reset Data */}
      <div className="space-y-5 lg:col-span-5">
        {/* Nearby Facilities */}
        <Card as="section" padding="md" aria-labelledby="facilities-heading">
          <SectionHeader
            headingId="facilities-heading"
            title="Pintasan Fasilitas Terdekat"
            subtitle="1-Klik pencarian Google Maps dari posisi GPS saat ini."
            icon={<Compass className="h-5 w-5" aria-hidden="true" />}
            rightSlot={
              <Button
                variant="secondary"
                size="sm"
                onClick={handleRefreshGps}
                disabled={isLocating}
              >
                <Compass className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{isLocating ? 'Mencari...' : 'Update GPS'}</span>
              </Button>
            }
          />

          {coords && (
            <p className="font-mono-num mt-2.5 text-[11px] text-muted">
              Koordinat aktif: {coords.lat.toFixed(5)}, {coords.lng.toFixed(5)}
            </p>
          )}

          <div className="mt-3.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
            {FACILITY_SHORTCUTS.map((item) => {
              const Icon = item.icon;
              return (
                <a
                  key={item.label}
                  href={buildMapsFacilitySearchUrl(item.query, coords)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-h-[54px] items-center justify-between gap-2 rounded-2xl border border-line bg-canvas px-3.5 py-2.5 text-sm font-semibold text-ink transition-all hover:border-accent/60 hover:bg-card2 active:scale-[0.98]"
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <Icon className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden="true" />
                </a>
              );
            })}
          </div>
        </Card>

        {/* Ekspor & Reset Data */}
        <Card as="section" padding="md" aria-labelledby="settings-heading">
          <SectionHeader
            headingId="settings-heading"
            title="Ekspor & Reset Data"
            icon={<Database className="h-5 w-5" aria-hidden="true" />}
          />

          <div className="mt-3.5 space-y-2.5">
            <Button
              variant="secondary"
              fullWidth
              size="lg"
              onClick={onExportCsv}
            >
              <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Ekspor Data ke CSV</span>
            </Button>

            {!confirmReset ? (
              <Button
                variant="danger"
                fullWidth
                size="lg"
                onClick={() => setConfirmReset(true)}
              >
                <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Reset Data Harian</span>
              </Button>
            ) : (
              <div className="rounded-2xl border border-danger/45 bg-danger/10 p-3.5">
                <p className="text-xs font-semibold text-ink">
                  Hapus catatan order &amp; keuangan hari ini? (Spot pribadi &amp; catatan resto tetap aman)
                </p>
                <div className="mt-2.5 flex gap-2">
                  <Button
                    variant="danger"
                    size="sm"
                    className="flex-1"
                    onClick={() => {
                      onResetDailyData();
                      setConfirmReset(false);
                    }}
                  >
                    Ya, Reset Hari Ini
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    className="flex-1"
                    onClick={() => setConfirmReset(false)}
                  >
                    Batal
                  </Button>
                </div>
              </div>
            )}
          </div>
        </Card>
      </div>

      {/* Right Column: Catatan Resto Pribadi */}
      <Card
        as="section"
        padding="md"
        aria-labelledby="resto-notes-heading"
        className="lg:col-span-7"
      >
        <SectionHeader
          headingId="resto-notes-heading"
          title="Catatan Resto Pribadi"
          icon={<Store className="h-5 w-5" aria-hidden="true" />}
        />

        <form onSubmit={handleSubmitResto} className="mt-4 space-y-3" noValidate>
          <Input
            id="resto-name-input"
            label="Nama Resto / Merchant"
            type="text"
            value={restoName}
            onChange={(e) => {
              setRestoName(e.target.value);
              if (restoError) setRestoError('');
            }}
            placeholder="Contoh: Mie Gacoan Pajajaran"
            error={restoError || undefined}
          />

          <div>
            <span className="block text-[11px] font-bold uppercase tracking-wider text-muted">
              Status Kecepatan Pelayanan
            </span>
            <div className="mt-1.5 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setRestoStatus('fast')}
                aria-pressed={restoStatus === 'fast'}
                className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border px-3 py-2 text-xs font-extrabold uppercase tracking-wider transition-all ${
                  restoStatus === 'fast'
                    ? 'border-accent/65 bg-accent/15 text-accent'
                    : 'border-line bg-canvas text-muted hover:text-ink'
                }`}
              >
                <Zap className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Fast Response</span>
              </button>

              <button
                type="button"
                onClick={() => setRestoStatus('slow')}
                aria-pressed={restoStatus === 'slow'}
                className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border px-3 py-2 text-xs font-extrabold uppercase tracking-wider transition-all ${
                  restoStatus === 'slow'
                    ? 'border-warn/65 bg-warn/15 text-warn'
                    : 'border-line bg-canvas text-muted hover:text-ink'
                }`}
              >
                <Clock3 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Lambat / Hindari</span>
              </button>
            </div>
          </div>

          <Input
            id="resto-reason-input"
            label="Alasan Singkat"
            type="text"
            value={restoReason}
            onChange={(e) => setRestoReason(e.target.value)}
            placeholder="Contoh: Parkir gratis & langsung jadi, atau antre >25 menit"
          />

          <Button type="submit" variant="primary" fullWidth size="lg">
            Simpan Catatan Resto
          </Button>
        </form>

        {/* Saved Resto Notes List */}
        <div className="mt-5 border-t border-line pt-4">
          <h3 className="text-xs font-bold uppercase tracking-wider text-muted">
            Daftar Catatan Resto ({restoNotes.length})
          </h3>

          {restoNotes.length === 0 ? (
            <p className="mt-2 text-xs text-muted">
              Belum ada catatan resto. Tandai resto cepat atau resto yang sering bikin antre lama.
            </p>
          ) : (
            <ul data-testid="resto-notes-list" className="mt-3 divide-y divide-line">
              {restoNotes.map((note) => (
                <li
                  key={note.id}
                  className="flex items-start justify-between gap-3 py-3 first:pt-1 last:pb-1"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      {note.status === 'fast' ? (
                        <Badge variant="lime-soft">
                          <Zap className="h-3 w-3" aria-hidden="true" />
                          <span>Fast Response</span>
                        </Badge>
                      ) : (
                        <Badge variant="amber">
                          <Clock3 className="h-3 w-3" aria-hidden="true" />
                          <span>Lambat / Hindari</span>
                        </Badge>
                      )}
                    </div>
                    <p className="mt-1.5 text-sm font-bold text-ink">{note.name}</p>
                    <p className="mt-0.5 text-xs text-muted">{note.reason}</p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onDeleteRestoNote(note.id)}
                    aria-label={`Hapus catatan resto ${note.name}`}
                    className="inline-flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-danger/15 hover:text-danger"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Card>
    </div>
  );
};
