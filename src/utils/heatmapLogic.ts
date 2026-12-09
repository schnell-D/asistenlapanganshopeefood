import { BOGOR_MAP_BOUNDS, BOGOR_ZONES_GEOJSON } from '../data/bogorGeo';
import type { OrderLog, ServiceType } from '../types/field';
import { getWibDateKeyFromTimestamp } from './fieldLogic';

export type HeatmapServiceFilter = 'all' | ServiceType;

export interface HeatmapPoint {
  id: string;
  service: ServiceType;
  lat: number;
  lng: number;
  timestamp: number;
}

export interface TodayHeatmapDataset {
  totalTodayOrders: number;
  totalWithCoords: number;
  insidePoints: HeatmapPoint[];
  outsidePoints: HeatmapPoint[];
  hottestZoneName: string | null;
}

export function isInsideBogorBounds(lat: number, lng: number): boolean {
  return (
    lat >= BOGOR_MAP_BOUNDS.minLat &&
    lat <= BOGOR_MAP_BOUNDS.maxLat &&
    lng >= BOGOR_MAP_BOUNDS.minLng &&
    lng <= BOGOR_MAP_BOUNDS.maxLng
  );
}

export function findNearestBogorZoneName(lat: number, lng: number): string {
  let bestName = 'Bogor Tengah';
  let bestDistSq = Number.POSITIVE_INFINITY;

  for (const feature of BOGOR_ZONES_GEOJSON.features) {
    const dLat = lat - feature.properties.labelLat;
    const dLng = lng - feature.properties.labelLng;
    const distSq = dLat * dLat + dLng * dLng;
    if (distSq < bestDistSq) {
      bestDistSq = distSq;
      bestName = feature.properties.name;
    }
  }

  return bestName;
}

export function prepareTodayHeatmapData(
  orders: OrderLog[],
  todayDateKey: string,
  serviceFilter: HeatmapServiceFilter = 'all'
): TodayHeatmapDataset {
  const todayOrders = orders.filter(
    (o) => getWibDateKeyFromTimestamp(o.timestamp) === todayDateKey
  );

  const filteredByService =
    serviceFilter === 'all'
      ? todayOrders
      : todayOrders.filter((o) => o.service === serviceFilter);

  const withCoords: HeatmapPoint[] = filteredByService
    .filter((o): o is OrderLog & { lat: number; lng: number } => o.lat !== null && o.lng !== null)
    .map((o) => ({
      id: o.id,
      service: o.service,
      lat: o.lat,
      lng: o.lng,
      timestamp: o.timestamp,
    }));

  const insidePoints: HeatmapPoint[] = [];
  const outsidePoints: HeatmapPoint[] = [];

  for (const pt of withCoords) {
    if (isInsideBogorBounds(pt.lat, pt.lng)) {
      insidePoints.push(pt);
    } else {
      outsidePoints.push(pt);
    }
  }

  let hottestZoneName: string | null = null;
  if (insidePoints.length > 0) {
    const zoneCounts = new Map<string, number>();
    for (const pt of insidePoints) {
      const zone = findNearestBogorZoneName(pt.lat, pt.lng);
      zoneCounts.set(zone, (zoneCounts.get(zone) ?? 0) + 1);
    }
    let maxCount = -1;
    for (const [zone, count] of zoneCounts.entries()) {
      if (count > maxCount) {
        maxCount = count;
        hottestZoneName = zone;
      }
    }
  }

  return {
    totalTodayOrders: filteredByService.length,
    totalWithCoords: withCoords.length,
    insidePoints,
    outsidePoints,
    hottestZoneName,
  };
}
