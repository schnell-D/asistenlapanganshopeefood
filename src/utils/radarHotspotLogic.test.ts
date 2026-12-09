import assert from 'node:assert/strict';
import test from 'node:test';
import { BOGOR_CIOMAS_SPOTS } from '../data/bogorSpots.ts';
import type { OrderLog } from '../types/field.ts';
import {
  calculateHaversineKm,
  evaluateSpotHotspots,
  formatDistanceLabel,
  getGpsSignalQuality,
  getTwoHourSlotContext,
} from './radarHotspotLogic.ts';

test('getTwoHourSlotContext resolves 2-hour WIB block and countdown accurately', () => {
  // 2026-12-08T15:15:00Z == 22:15:00 WIB (slot 11: 22:00 - 00:00 WIB)
  const sampleDate = new Date('2026-12-08T15:15:00.000Z');
  const slot = getTwoHourSlotContext(sampleDate);

  assert.equal(slot.slotIndex, 11);
  assert.equal(slot.startHour, 22);
  assert.equal(slot.endHour, 0);
  assert.equal(slot.slotLabel, '22:00 – 00:00 WIB');
  assert.equal(slot.lastUpdatedLabel, '22:00 WIB');
  assert.equal(slot.secondsUntilNextUpdate, 6300); // 1h 45m = 6300s
  assert.equal(slot.countdownLabel, '01:45:00');
});

test('calculateHaversineKm calculates realistic Bogor road corridor distances', () => {
  const tamanKencana = BOGOR_CIOMAS_SPOTS.find((s) => s.id === 'taman-kencana')!;
  const botani = BOGOR_CIOMAS_SPOTS.find((s) => s.id === 'botani-square')!;
  const km = calculateHaversineKm(tamanKencana.lat, tamanKencana.lng, botani.lat, botani.lng);

  assert.ok(km > 1.2 && km < 2.1, `Expected ~1.6km, got ${km}`);
  assert.equal(formatDistanceLabel(0.45), '450 m');
  assert.equal(formatDistanceLabel(1.68), '1.7 km');
});

test('evaluateSpotHotspots boosts accuracy with logged GPS orders in the active 2-hour slot', () => {
  // 20:30 WIB = slot 10 (20:00 - 22:00 WIB) -> 13:30 UTC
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

  assert.equal(boosted[0].validatedOrdersInSlot, 2);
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
