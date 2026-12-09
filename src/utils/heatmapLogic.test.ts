import test from 'node:test';
import assert from 'node:assert/strict';
import {
  findNearestBogorZoneName,
  isInsideBogorBounds,
  prepareTodayHeatmapData,
} from './heatmapLogic';

test('isInsideBogorBounds validates Bogor & Ciomas bounding box accurately', () => {
  // Taman Kencana Bogor
  assert.equal(isInsideBogorBounds(-6.5892, 106.7988), true);
  // Kreteg Ciomas
  assert.equal(isInsideBogorBounds(-6.5979, 106.7621), true);
  // Jakarta Monas (outside Bogor)
  assert.equal(isInsideBogorBounds(-6.1754, 106.8272), false);
});

test('findNearestBogorZoneName resolves district names for key spots', () => {
  assert.equal(findNearestBogorZoneName(-6.5997, 106.7535), 'Ciomas & Pagelaran');
  assert.equal(findNearestBogorZoneName(-6.5944, 106.7950), 'Bogor Tengah');
  assert.equal(findNearestBogorZoneName(-6.5640, 106.7940), 'Tanah Sareal');
});

test('prepareTodayHeatmapData filters today orders with coordinates, classifies bounds, and finds hottest zone', () => {
  const todayTs = new Date('2026-04-06T05:10:00Z').getTime(); // 12:10 WIB on 2026-04-06
  const yesterdayTs = new Date('2026-04-05T05:10:00Z').getTime();

  const orders = [
    { id: '1', service: 'Food' as const, timestamp: todayTs, lat: -6.599, lng: 106.754 }, // Ciomas
    { id: '2', service: 'Food' as const, timestamp: todayTs + 60000, lat: -6.598, lng: 106.762 }, // Ciomas
    { id: '3', service: 'SPX' as const, timestamp: todayTs + 120000, lat: -6.594, lng: 106.796 }, // Bogor Tengah
    { id: '4', service: 'Food' as const, timestamp: todayTs + 180000, lat: null, lng: null }, // No GPS
    { id: '5', service: 'SPX' as const, timestamp: todayTs + 240000, lat: -6.175, lng: 106.827 }, // Outside Bogor
    { id: '6', service: 'Food' as const, timestamp: yesterdayTs, lat: -6.590, lng: 106.799 }, // Yesterday
  ];

  const allRes = prepareTodayHeatmapData(orders, '2026-04-06', 'all');
  assert.equal(allRes.totalTodayOrders, 5);
  assert.equal(allRes.totalWithCoords, 4);
  assert.equal(allRes.insidePoints.length, 3);
  assert.equal(allRes.outsidePoints.length, 1);
  assert.equal(allRes.hottestZoneName, 'Ciomas & Pagelaran');

  const spxOnly = prepareTodayHeatmapData(orders, '2026-04-06', 'SPX');
  assert.equal(spxOnly.totalTodayOrders, 2);
  assert.equal(spxOnly.insidePoints.length, 1);
  assert.equal(spxOnly.hottestZoneName, 'Bogor Tengah');
});
