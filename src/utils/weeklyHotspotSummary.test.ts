import assert from 'node:assert/strict';
import test from 'node:test';
import { BOGOR_CIOMAS_SPOTS } from '../data/bogorSpots.ts';
import type { OrderLog } from '../types/field.ts';
import {
  createSampleWeeklyOrders,
  summarizeWeeklyHotspots,
} from './weeklyHotspotSummary.ts';

test('summarizeWeeklyHotspots calculates 7-day peak hour window and per-spot busy hours', () => {
  const kreteg = BOGOR_CIOMAS_SPOTS.find((s) => s.id === 'kreteg-ciomas')!;
  const taman = BOGOR_CIOMAS_SPOTS.find((s) => s.id === 'taman-kencana')!;

  const orders: OrderLog[] = [
    // Inside 7-day window (2026-12-02 .. 2026-12-08)
    {
      id: 'w1',
      service: 'Food',
      timestamp: new Date('2026-12-06T18:10:00+07:00').getTime(),
      lat: kreteg.lat,
      lng: kreteg.lng,
    },
    {
      id: 'w2',
      service: 'Food',
      timestamp: new Date('2026-12-07T19:20:00+07:00').getTime(),
      lat: kreteg.lat,
      lng: kreteg.lng,
    },
    {
      id: 'w3',
      service: 'SPX',
      timestamp: new Date('2026-12-08T18:45:00+07:00').getTime(),
      lat: kreteg.lat,
      lng: kreteg.lng,
    },
    {
      id: 'w4',
      service: 'Food',
      timestamp: new Date('2026-12-05T12:15:00+07:00').getTime(),
      lat: taman.lat,
      lng: taman.lng,
    },
    {
      id: 'w5',
      service: 'Food',
      timestamp: new Date('2026-12-08T11:30:00+07:00').getTime(),
      lat: taman.lat,
      lng: taman.lng,
    },
    // Outside 7-day window (must be excluded)
    {
      id: 'old',
      service: 'Food',
      timestamp: new Date('2026-11-25T18:00:00+07:00').getTime(),
      lat: kreteg.lat,
      lng: kreteg.lng,
    },
  ];

  const summary = summarizeWeeklyHotspots({
    orders,
    todayDateKey: '2026-12-08',
  });

  assert.equal(summary.startDateKey, '2026-12-02');
  assert.equal(summary.endDateKey, '2026-12-08');
  assert.equal(summary.totalOrdersWeek, 5);
  assert.equal(summary.totalFoodWeek, 4);
  assert.equal(summary.totalSpxWeek, 1);
  assert.equal(summary.activeDaysCount, 4);
  assert.equal(summary.primaryPeakRange, '18:00 – 20:00 WIB');
  assert.equal(summary.primaryPeakOrders, 3);
  assert.equal(summary.secondaryPeakRange, '11:00 – 13:00 WIB');

  assert.equal(summary.topSpots[0].spotId, 'kreteg-ciomas');
  assert.equal(summary.topSpots[0].totalOrders, 3);
  assert.equal(summary.topSpots[0].busyRangeLabel, '18:00 – 20:00 WIB');
  assert.equal(summary.topSpots[1].spotId, 'taman-kencana');
  assert.equal(summary.topSpots[1].busyRangeLabel, '11:00 – 13:00 WIB');
});

test('createSampleWeeklyOrders builds 7-day Bogor/Ciomas preview orders within window', () => {
  const sample = createSampleWeeklyOrders('2026-12-12');
  assert.ok(sample.length >= 20);
  const summary = summarizeWeeklyHotspots({
    orders: sample,
    todayDateKey: '2026-12-12',
  });
  assert.equal(summary.activeDaysCount, 7);
  assert.ok(summary.topSpots.length >= 4);
  assert.notEqual(summary.primaryPeakRange, 'Belum ada data');
});
