export type OsmLayerMode = 'standard' | 'satellite';

export interface OsmTileLayerConfig {
  id: OsmLayerMode;
  label: string;
  url: string;
  attribution: string;
  maxZoom: number;
}

export const BOGOR_CENTER = { lat: -6.5965, lng: 106.784 } as const;
export const BOGOR_HEATMAP_CENTER = { lat: -6.5945, lng: 106.783 } as const;

// Covers Kota Bogor + Ciomas + adjacent corridors cleanly
export const BOGOR_CIOMAS_VIEWBOX = {
  minLng: 106.71,
  maxLat: -6.52,
  maxLng: 106.87,
  minLat: -6.67,
} as const;

export const MIN_NOMINATIM_INTERVAL_MS = 1000;
export const NOMINATIM_CACHE_KEY = 'sf_nominatim_cache_v1';
export const NOMINATIM_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const MAX_NOMINATIM_CACHE_ENTRIES = 40;

export const OSM_TILE_LAYERS: Record<OsmLayerMode, OsmTileLayerConfig> = {
  standard: {
    id: 'standard',
    label: 'Standar',
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> kontributor',
    maxZoom: 19,
  },
  satellite: {
    id: 'satellite',
    label: 'Satelit',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{x}/{y}',
    attribution:
      'Citra &copy; Esri, Maxar, Earthstar Geographics · Peta &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> kontributor',
    maxZoom: 18,
  },
};

export interface NominatimSearchResult {
  placeId: string;
  displayName: string;
  shortName: string;
  lat: number;
  lng: number;
}

export interface NominatimSearchOutcome {
  status: 'ok' | 'empty' | 'throttled' | 'offline' | 'error';
  results: NominatimSearchResult[];
  fromCache: boolean;
  message: string | null;
}

interface NominatimCacheEntry {
  results: NominatimSearchResult[];
  cachedAt: number;
}

type NominatimCacheStore = Record<string, NominatimCacheEntry>;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function getSafeStorage(storage?: StorageLike): StorageLike | null {
  if (storage) return storage;
  if (typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage;
  }
  return null;
}

export function normalizeNominatimQuery(query: string): string {
  return query.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function isWithinBogorCiomasBounds(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= BOGOR_CIOMAS_VIEWBOX.minLat &&
    lat <= BOGOR_CIOMAS_VIEWBOX.maxLat &&
    lng >= BOGOR_CIOMAS_VIEWBOX.minLng &&
    lng <= BOGOR_CIOMAS_VIEWBOX.maxLng
  );
}

export function buildNominatimSearchUrl(query: string): string {
  const { minLng, maxLat, maxLng, minLat } = BOGOR_CIOMAS_VIEWBOX;
  const params = new URLSearchParams({
    format: 'jsonv2',
    q: query.trim(),
    countrycodes: 'id',
    viewbox: `${minLng},${maxLat},${maxLng},${minLat}`,
    bounded: '1',
    limit: '5',
    addressdetails: '1',
  });
  return `https://nominatim.openstreetmap.org/search?${params.toString()}`;
}

export function parseNominatimResults(raw: unknown): NominatimSearchResult[] {
  if (!Array.isArray(raw)) return [];
  const results: NominatimSearchResult[] = [];

  for (let i = 0; i < raw.length; i++) {
    const item = raw[i] as Record<string, unknown> | null;
    if (!item || typeof item !== 'object') continue;
    const lat = Number(item.lat);
    const lng = Number(item.lon);
    if (!isWithinBogorCiomasBounds(lat, lng)) continue;

    const displayName =
      typeof item.display_name === 'string' ? item.display_name.trim() : '';
    const namedParts = displayName
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const shortName =
      typeof item.name === 'string' && item.name.trim()
        ? item.name.trim()
        : namedParts.slice(0, 2).join(', ') || 'Lokasi Bogor/Ciomas';

    results.push({
      placeId: String(item.place_id ?? `${lat.toFixed(5)}-${lng.toFixed(5)}-${i}`),
      displayName: displayName || shortName,
      shortName,
      lat,
      lng,
    });
  }

  return results;
}

function readCacheStore(storage: StorageLike | null): NominatimCacheStore {
  if (!storage) return {};
  try {
    const raw = storage.getItem(NOMINATIM_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed as NominatimCacheStore;
  } catch {
    return {};
  }
}

export function readNominatimCache(
  query: string,
  nowMs: number = Date.now(),
  storage?: StorageLike
): NominatimSearchResult[] | null {
  const key = normalizeNominatimQuery(query);
  if (!key) return null;
  const store = readCacheStore(getSafeStorage(storage));
  const entry = store[key];
  if (!entry || !Array.isArray(entry.results)) return null;
  if (nowMs - entry.cachedAt > NOMINATIM_CACHE_TTL_MS) {
    return null;
  }
  return entry.results;
}

export function writeNominatimCache(
  query: string,
  results: NominatimSearchResult[],
  nowMs: number = Date.now(),
  storage?: StorageLike
): void {
  const safeStorage = getSafeStorage(storage);
  const key = normalizeNominatimQuery(query);
  if (!safeStorage || !key) return;

  const store = readCacheStore(safeStorage);
  store[key] = {
    results,
    cachedAt: nowMs,
  };

  // Prune expired and limit total entries
  const entries = Object.entries(store)
    .filter(([, val]) => val && nowMs - val.cachedAt <= NOMINATIM_CACHE_TTL_MS)
    .sort((a, b) => b[1].cachedAt - a[1].cachedAt)
    .slice(0, MAX_NOMINATIM_CACHE_ENTRIES);

  try {
    safeStorage.setItem(NOMINATIM_CACHE_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export async function searchBogorCiomasNominatim(options: {
  query: string;
  lastRequestAtMs: number;
  onUpdateLastRequestAt?: (ts: number) => void;
  nowMs?: number;
  isOnline?: boolean;
  storage?: StorageLike;
  fetchFn?: typeof fetch;
}): Promise<NominatimSearchOutcome> {
  const {
    query,
    lastRequestAtMs,
    onUpdateLastRequestAt,
    nowMs = Date.now(),
    isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true,
    storage,
    fetchFn = typeof fetch !== 'undefined' ? fetch : undefined,
  } = options;

  const trimmed = query.trim();
  if (trimmed.length < 2) {
    return {
      status: 'empty',
      results: [],
      fromCache: false,
      message: 'Ketik minimal 2 huruf lalu tekan Cari.',
    };
  }

  // 1. Check local cache first (works even offline or inside throttle window)
  const cached = readNominatimCache(trimmed, nowMs, storage);
  if (cached !== null) {
    return {
      status: cached.length > 0 ? 'ok' : 'empty',
      results: cached,
      fromCache: true,
      message:
        cached.length > 0
          ? null
          : `Tidak ditemukan hasil "${trimmed}" di area Bogor & Ciomas.`,
    };
  }

  // 2. Offline handling
  if (!isOnline) {
    return {
      status: 'offline',
      results: [],
      fromCache: false,
      message: 'Sedang offline. Pencarian area baru memerlukan koneksi internet.',
    };
  }

  // 3. Enforce >= 1 second delay between Nominatim network calls
  if (lastRequestAtMs > 0 && nowMs - lastRequestAtMs < MIN_NOMINATIM_INTERVAL_MS) {
    return {
      status: 'throttled',
      results: [],
      fromCache: false,
      message: 'Tunggu 1 detik sebelum pencarian area berikutnya.',
    };
  }

  if (!fetchFn) {
    return {
      status: 'error',
      results: [],
      fromCache: false,
      message: 'Layanan pencarian tidak tersedia di lingkungan ini.',
    };
  }

  onUpdateLastRequestAt?.(nowMs);

  try {
    const response = await fetchFn(buildNominatimSearchUrl(trimmed), {
      headers: {
        Accept: 'application/json',
      },
    });
    if (!response.ok) {
      return {
        status: 'error',
        results: [],
        fromCache: false,
        message: 'Layanan Nominatim sedang sibuk. Coba lagi sebentar.',
      };
    }

    const raw = (await response.json()) as unknown;
    const results = parseNominatimResults(raw);
    writeNominatimCache(trimmed, results, nowMs, storage);

    return {
      status: results.length > 0 ? 'ok' : 'empty',
      results,
      fromCache: false,
      message:
        results.length > 0
          ? null
          : `Tidak ditemukan lokasi "${trimmed}" di area Bogor & Ciomas.`,
    };
  } catch {
    return {
      status: 'error',
      results: [],
      fromCache: false,
      message: 'Gagal menghubungi pencarian Nominatim. Periksa koneksi internet Anda.',
    };
  }
}
