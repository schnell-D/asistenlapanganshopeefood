import assert from 'node:assert/strict';
import test from 'node:test';
import { BOGOR_CIOMAS_SPOTS } from '../data/bogorSpots.ts';
import type { OrderLog } from '../types/field.ts';
import {
  calculateHaversineKm,
  evaluateSpotHotspots,
  formatDistanceLabel,
  getGpsSignalQuality,
  getRealtimeHourContext,
  getSpotActiveWindowLabel,
} from './radarHotspotLogic.ts';

test('getRealtimeHourContext resolves exact current WIB hour and active period label', () => {
  // 2026-12-08T11:25:00Z == 18:25:00 WIB (Puncak Makan Malam)
  const sampleDate = new Date('2026-12-08T11:25:00.000Z');
  const ctx = getRealtimeHourContext(sampleDate);

  assert.equal(ctx.hour, 18);
  assert.equal(ctx.minute, 25);
  assert.equal(ctx.currentHourLabel, '18:00 – 19:00 WIB');
  assert.equal(ctx.currentTimeLabel, '18:25 WIB');
  assert.equal(ctx.periodLabel, 'Puncak Makan Malam');
});

test('getSpotActiveWindowLabel computes contiguous peak hours around current time', () => {
  const kreteg = BOGOR_CIOMAS_SPOTS.find((s) => s.id === 'kreteg-ciomas')!;
  const label = getSpotActiveWindowLabel(kreteg, 18);
  assert.equal(label, '16:00 – 00:00 WIB');
});

test('calculateHaversineKm calculates realistic Bogor road corridor distances', () => {
  const tamanKencana = BOGOR_CIOMAS_SPOTS.find((s) => s.id === 'taman-kencana')!;
  const botani = BOGOR_CIOMAS_SPOTS.find((s) => s.id === 'botani-square')!;
  const km = calculateHaversineKm(tamanKencana.lat, tamanKencana.lng, botani.lat, botani.lng);

  assert.ok(km > 1.2 && km < 2.1, `Expected ~1.6km, got ${km}`);
  assert.equal(formatDistanceLabel(0.45), '450 m');
  assert.equal(formatDistanceLabel(1.68), '1.7 km');
});

test('evaluateSpotHotspots prioritizes recent realtime logged GPS orders at exact current hour', () => {
  // 20:30 WIB -> 13:30 UTC
  const now = new Date('2026-12-08T13:30:00.000Z');
  const kreteg = BOGOR_CIOMAS_SPOTS.find((s) => s.id === 'kreteg-ciomas')!;

  const baseline = evaluateSpotHotspots({
    spots: [kreteg],
    orders: [],
    personalSpots: [],
    driverCoords: { lat: -6.598, lng: 106.763, accuracy: 18 },
    now,
    rainMode: false,
    homeMode: false,
    timePhase: 'Malam',
    datePhase: 'Tanggal Muda / Promo',
  });

  const sampleOrders: OrderLog[] = [
    {
      id: 'ord-a',
      service: 'Food',
      timestamp: now.getTime() - 10 * 60 * 1000,
      lat: kreteg.lat,
      lng: kreteg.lng,
    },
    {
      id: 'ord-b',
      service: 'SPX',
      timestamp: now.getTime() - 25 * 60 * 1000,
      lat: kreteg.lat + 0.001,
      lng: kreteg.lng - 0.001,
    },
  ];

  const boosted = evaluateSpotHotspots({
    spots: [kreteg],
    orders: sampleOrders,
    personalSpots: [],
    driverCoords: { lat: -6.598, lng: 106.763, accuracy: 18 },
    now,
    rainMode: false,
    homeMode: false,
    timePhase: 'Malam',
    datePhase: 'Tanggal Muda / Promo',
  });

  assert.equal(boosted[0].isActiveNow, true);
  assert.equal(boosted[0].recentOrdersIn90m, 2);
  assert.ok(boosted[0].accuracyPercent > baseline[0].accuracyPercent);
  assert.equal(boosted[0].accuracyTier, 'Tinggi');
  assert.ok(boosted[0].distanceKm !== null && boosted[0].distanceKm < 0.3);
});

test('getGpsSignalQuality classifies accuracy thresholds cleanly', () => {
  assert.equal(getGpsSignalQuality(null).status, 'Belum Aktif');
  assert.equal(getGpsSignalQuality({ lat: -6.59, lng: 106.79, accuracy: 16 }).status, 'Tinggi');
  assert.equal(getGpsSignalQuality({ lat: -6.59, lng: 106.79, accuracy: 65 }).status, 'Sedang');
  assert.equal(getGpsSignalQuality({ lat: -6.59, lng: 106.79, accuracy: 180 }).status, 'Lemah');
});
