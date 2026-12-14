import assert from 'node:assert/strict';
import test from 'node:test';
import { buildGoogleMapsTrafficUrl, buildMapsDirectionsUrl } from './fieldLogic';
import {
  BOGOR_CIOMAS_VIEWBOX,
  OSM_TILE_LAYERS,
  buildNominatimSearchUrl,
  isWithinBogorCiomasBounds,
  parseNominatimResults,
  readNominatimCache,
  searchBogorCiomasNominatim,
  writeNominatimCache,
  type StorageLike,
} from './osmMapLogic';

function makeMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
  };
}

test('OSM tile layers include Standard OSM and Satellite Esri with proper attributions and Google Maps URLs require no key', () => {
  assert.ok(OSM_TILE_LAYERS.standard.url.includes('openstreetmap.org'));
  assert.ok(OSM_TILE_LAYERS.standard.attribution.includes('OpenStreetMap'));
  assert.ok(OSM_TILE_LAYERS.satellite.url.includes('arcgisonline.com'));
  assert.ok(OSM_TILE_LAYERS.satellite.attribution.includes('OpenStreetMap'));

  assert.equal(
    buildMapsDirectionsUrl(-6.5965, 106.784),
    'https://www.google.com/maps/dir/?api=1&destination=-6.5965,106.784'
  );
  assert.ok(
    buildGoogleMapsTrafficUrl(-6.5965, 106.784).startsWith(
      'https://www.google.com/maps/@-6.5965,106.784,14z'
    )
  );
});

test('Nominatim search URL enforces Bogor & Ciomas viewbox + bounded=1 and filters outside results', () => {
  const url = buildNominatimSearchUrl('Ciomas');
  assert.ok(url.includes('nominatim.openstreetmap.org/search'));
  assert.ok(url.includes('bounded=1'));
  assert.ok(url.includes('countrycodes=id'));
  assert.ok(
    url.includes(
      encodeURIComponent(
        `${BOGOR_CIOMAS_VIEWBOX.minLng},${BOGOR_CIOMAS_VIEWBOX.maxLat},${BOGOR_CIOMAS_VIEWBOX.maxLng},${BOGOR_CIOMAS_VIEWBOX.minLat}`
      )
    )
  );

  assert.equal(isWithinBogorCiomasBounds(-6.597, 106.762), true); // Ciomas
  assert.equal(isWithinBogorCiomasBounds(-6.594, 106.795), true); // Botani/Bogor Tengah
  assert.equal(isWithinBogorCiomasBounds(-6.175, 106.827), false); // Jakarta Monas (outside!)

  const parsed = parseNominatimResults([
    {
      place_id: 101,
      display_name: 'Kecamatan Ciomas, Kabupaten Bogor, Jawa Barat',
      name: 'Ciomas',
      lat: '-6.598',
      lon: '106.761',
    },
    {
      place_id: 202,
      display_name: 'Monas, Jakarta Pusat',
      name: 'Monas',
      lat: '-6.1754',
      lon: '106.8272',
    },
  ]);

  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].shortName, 'Ciomas');
});

test('searchBogorCiomasNominatim caches results locally, enforces >=1s throttle, and handles offline mode', async () => {
  const storage = makeMemoryStorage();
  let fetchCount = 0;
  let lastReqAt = 0;

  const mockFetch = (async () => {
    fetchCount += 1;
    return {
      ok: true,
      json: async () => [
        {
          place_id: 501,
          display_name: 'Botani Square, Bogor Tengah, Kota Bogor',
          name: 'Botani Square',
          lat: '-6.6012',
          lon: '106.8075',
        },
      ],
    } as Response;
  }) as unknown as typeof fetch;

  // 1st search hits Nominatim and caches
  const first = await searchBogorCiomasNominatim({
    query: 'Botani Square',
    lastRequestAtMs: lastReqAt,
    onUpdateLastRequestAt: (ts) => {
      lastReqAt = ts;
    },
    nowMs: 10_000,
    isOnline: true,
    storage,
    fetchFn: mockFetch,
  });
  assert.equal(first.status, 'ok');
  assert.equal(first.fromCache, false);
  assert.equal(first.results.length, 1);
  assert.equal(fetchCount, 1);
  assert.equal(readNominatimCache('botani square', 10_100, storage)?.length, 1);

  // Repeat query (even offline!) reads from local cache without network call
  const cachedHit = await searchBogorCiomasNominatim({
    query: '  botani   square ',
    lastRequestAtMs: lastReqAt,
    nowMs: 10_200,
    isOnline: false,
    storage,
    fetchFn: mockFetch,
  });
  assert.equal(cachedHit.status, 'ok');
  assert.equal(cachedHit.fromCache, true);
  assert.equal(fetchCount, 1);

  // Uncached search within < 1000ms is throttled without hitting fetch
  const throttled = await searchBogorCiomasNominatim({
    query: 'Taman Kencana',
    lastRequestAtMs: lastReqAt,
    nowMs: 10_500,
    isOnline: true,
    storage,
    fetchFn: mockFetch,
  });
  assert.equal(throttled.status, 'throttled');
  assert.equal(fetchCount, 1);

  // Uncached search while offline fails gracefully without crashing
  const offlineRes = await searchBogorCiomasNominatim({
    query: 'Empang',
    lastRequestAtMs: 0,
    nowMs: 20_000,
    isOnline: false,
    storage,
    fetchFn: mockFetch,
  });
  assert.equal(offlineRes.status, 'offline');
  assert.ok(offlineRes.message?.toLowerCase().includes('offline'));

  // Cache write preserves case normalization
  writeNominatimCache('Dramaga', [], 20_000, storage);
  assert.deepEqual(readNominatimCache('dramaga', 21_000, storage), []);
});
