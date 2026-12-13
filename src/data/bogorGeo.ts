export interface BogorZoneFeatureProperties {
  id: string;
  name: string;
  labelLat: number;
  labelLng: number;
}

export interface BogorCorridorFeatureProperties {
  id: string;
  name: string;
  roadTier: 'highway' | 'arterial';
  roadLabel?: string;
}

export interface BogorLandmark {
  id: string;
  name: string;
  lat: number;
  lng: number;
  align?: 'left' | 'right' | 'top';
}

export const BOGOR_MAP_BOUNDS = {
  minLat: -6.645,
  maxLat: -6.545,
  minLng: 106.735,
  maxLng: 106.845,
} as const;

export const BOGOR_PARK_GEOJSON = {
  type: 'FeatureCollection' as const,
  features: [
    {
      type: 'Feature' as const,
      properties: { id: 'kebun-raya-park', name: 'Kebun Raya' },
      geometry: {
        type: 'Polygon' as const,
        coordinates: [
          [
            [106.7948, -6.5956],
            [106.8042, -6.5956],
            [106.8048, -6.6018],
            [106.7988, -6.6032],
            [106.7952, -6.6012],
            [106.7948, -6.5956],
          ],
        ],
      },
    },
  ],
};

export const BOGOR_RIVER_GEOJSON = {
  type: 'FeatureCollection' as const,
  features: [
    {
      type: 'Feature' as const,
      properties: { id: 'cisadane', name: 'Sungai Cisadane' },
      geometry: {
        type: 'LineString' as const,
        coordinates: [
          [106.785, -6.636],
          [106.784, -6.614],
          [106.779, -6.604],
          [106.775, -6.591],
          [106.777, -6.576],
          [106.781, -6.554],
        ],
      },
    },
  ],
};

export const BOGOR_ZONES_GEOJSON = {
  type: 'FeatureCollection' as const,
  features: [
    {
      type: 'Feature' as const,
      properties: {
        id: 'ciomas',
        name: 'Ciomas & Pagelaran',
        labelLat: -6.602,
        labelLng: 106.756,
      },
      geometry: {
        type: 'Polygon' as const,
        coordinates: [
          [
            [106.738, -6.578],
            [106.770, -6.582],
            [106.774, -6.618],
            [106.752, -6.634],
            [106.738, -6.616],
            [106.738, -6.578],
          ],
        ],
      },
    },
    {
      type: 'Feature' as const,
      properties: {
        id: 'bogor-barat',
        name: 'Bogor Barat',
        labelLat: -6.585,
        labelLng: 106.774,
      },
      geometry: {
        type: 'Polygon' as const,
        coordinates: [
          [
            [106.754, -6.556],
            [106.788, -6.558],
            [106.791, -6.586],
            [106.784, -6.606],
            [106.770, -6.606],
            [106.770, -6.582],
            [106.750, -6.576],
            [106.754, -6.556],
          ],
        ],
      },
    },
    {
      type: 'Feature' as const,
      properties: {
        id: 'tanah-sareal',
        name: 'Tanah Sareal',
        labelLat: -6.564,
        labelLng: 106.794,
      },
      geometry: {
        type: 'Polygon' as const,
        coordinates: [
          [
            [106.776, -6.548],
            [106.812, -6.548],
            [106.809, -6.583],
            [106.788, -6.584],
            [106.776, -6.565],
            [106.776, -6.548],
          ],
        ],
      },
    },
    {
      type: 'Feature' as const,
      properties: {
        id: 'bogor-tengah',
        name: 'Bogor Tengah',
        labelLat: -6.595,
        labelLng: 106.797,
      },
      geometry: {
        type: 'Polygon' as const,
        coordinates: [
          [
            [106.786, -6.583],
            [106.810, -6.583],
            [106.812, -6.607],
            [106.786, -6.609],
            [106.784, -6.595],
            [106.786, -6.583],
          ],
        ],
      },
    },
    {
      type: 'Feature' as const,
      properties: {
        id: 'bogor-utara',
        name: 'Bogor Utara',
        labelLat: -6.572,
        labelLng: 106.822,
      },
      geometry: {
        type: 'Polygon' as const,
        coordinates: [
          [
            [106.809, -6.552],
            [106.838, -6.554],
            [106.838, -6.590],
            [106.810, -6.590],
            [106.809, -6.552],
          ],
        ],
      },
    },
    {
      type: 'Feature' as const,
      properties: {
        id: 'bogor-timur',
        name: 'Bogor Timur',
        labelLat: -6.612,
        labelLng: 106.822,
      },
      geometry: {
        type: 'Polygon' as const,
        coordinates: [
          [
            [106.810, -6.590],
            [106.838, -6.590],
            [106.836, -6.628],
            [106.808, -6.626],
            [106.810, -6.590],
          ],
        ],
      },
    },
    {
      type: 'Feature' as const,
      properties: {
        id: 'bogor-selatan',
        name: 'Bogor Selatan',
        labelLat: -6.624,
        labelLng: 106.792,
      },
      geometry: {
        type: 'Polygon' as const,
        coordinates: [
          [
            [106.774, -6.607],
            [106.810, -6.607],
            [106.808, -6.638],
            [106.774, -6.638],
            [106.774, -6.607],
          ],
        ],
      },
    },
  ],
};

export const BOGOR_CORRIDORS_GEOJSON = {
  type: 'FeatureCollection' as const,
  features: [
    {
      type: 'Feature' as const,
      properties: {
        id: 'pajajaran',
        name: 'Koridor Pajajaran',
        roadTier: 'highway' as const,
        roadLabel: 'Jl. Pajajaran',
      },
      geometry: {
        type: 'LineString' as const,
        coordinates: [
          [106.803, -6.565],
          [106.800, -6.585],
          [106.805, -6.601],
          [106.816, -6.624],
        ],
      },
    },
    {
      type: 'Feature' as const,
      properties: {
        id: 'ciomas-line',
        name: 'Poros Merdeka - Gunung Batu - Ciomas',
        roadTier: 'highway' as const,
        roadLabel: 'Jl. Raya Ciomas',
      },
      geometry: {
        type: 'LineString' as const,
        coordinates: [
          [106.794, -6.594],
          [106.783, -6.595],
          [106.774, -6.597],
          [106.762, -6.598],
          [106.753, -6.600],
        ],
      },
    },
    {
      type: 'Feature' as const,
      properties: {
        id: 'pemuda-laladon',
        name: 'Air Mancur - Yasmin - Laladon',
        roadTier: 'highway' as const,
        roadLabel: 'Jl. Sholeh Iskandar',
      },
      geometry: {
        type: 'LineString' as const,
        coordinates: [
          [106.799, -6.585],
          [106.793, -6.583],
          [106.773, -6.563],
          [106.754, -6.578],
        ],
      },
    },
    {
      type: 'Feature' as const,
      properties: {
        id: 'suryakencana',
        name: 'Suryakencana - Empang',
        roadTier: 'arterial' as const,
        roadLabel: 'Jl. Suryakencana',
      },
      geometry: {
        type: 'LineString' as const,
        coordinates: [
          [106.799, -6.600],
          [106.800, -6.607],
          [106.784, -6.608],
        ],
      },
    },
    {
      type: 'Feature' as const,
      properties: {
        id: 'ciomas-ciapus',
        name: 'Kreteg - Pasar Ciomas - Ciapus',
        roadTier: 'arterial' as const,
        roadLabel: 'Jl. Ciapus',
      },
      geometry: {
        type: 'LineString' as const,
        coordinates: [
          [106.762, -6.598],
          [106.765, -6.606],
          [106.764, -6.620],
        ],
      },
    },
    {
      type: 'Feature' as const,
      properties: {
        id: 'laladon-ciomas',
        name: 'Laladon - Pagelaran - Vila Ciomas',
        roadTier: 'arterial' as const,
        roadLabel: 'Jl. Pagelaran',
      },
      geometry: {
        type: 'LineString' as const,
        coordinates: [
          [106.754, -6.578],
          [106.755, -6.591],
          [106.753, -6.600],
          [106.752, -6.614],
        ],
      },
    },
    {
      type: 'Feature' as const,
      properties: {
        id: 'pancasan-gn-batu',
        name: 'Empang - Pancasan - Gunung Batu',
        roadTier: 'arterial' as const,
      },
      geometry: {
        type: 'LineString' as const,
        coordinates: [
          [106.784, -6.608],
          [106.780, -6.605],
          [106.774, -6.597],
        ],
      },
    },
  ],
};

export const BOGOR_LANDMARKS: BogorLandmark[] = [
  { id: 'kebun-raya', name: 'Kebun Raya / Botani', lat: -6.599, lng: 106.803, align: 'right' },
  { id: 'stasiun', name: 'St. Bogor', lat: -6.594, lng: 106.790, align: 'top' },
  { id: 'air-mancur', name: 'Air Mancur', lat: -6.583, lng: 106.793, align: 'right' },
  { id: 'gunung-batu', name: 'Gn. Batu', lat: -6.597, lng: 106.774, align: 'top' },
  { id: 'kreteg', name: 'Kreteg Ciomas', lat: -6.598, lng: 106.762, align: 'top' },
  { id: 'vila-ciomas', name: 'Vila Ciomas', lat: -6.600, lng: 106.753, align: 'left' },
  { id: 'laladon', name: 'Laladon', lat: -6.578, lng: 106.754, align: 'top' },
];

export const BOGOR_SAMPLE_HEAT_POINTS: Array<{
  id: string;
  service: 'Food' | 'SPX';
  lat: number;
  lng: number;
  label: string;
}> = [
  { id: 'demo-1', service: 'Food', lat: -6.590, lng: 106.799, label: 'Taman Kencana' },
  { id: 'demo-2', service: 'Food', lat: -6.591, lng: 106.800, label: 'Pangrango' },
  { id: 'demo-3', service: 'Food', lat: -6.601, lng: 106.806, label: 'Botani Square' },
  { id: 'demo-4', service: 'SPX', lat: -6.595, lng: 106.790, label: 'Stasiun Bogor' },
  { id: 'demo-5', service: 'Food', lat: -6.597, lng: 106.774, label: 'Simpang Gn. Batu' },
  { id: 'demo-6', service: 'Food', lat: -6.598, lng: 106.762, label: 'Kreteg Ciomas' },
  { id: 'demo-7', service: 'Food', lat: -6.599, lng: 106.754, label: 'Vila Ciomas' },
  { id: 'demo-8', service: 'SPX', lat: -6.583, lng: 106.793, label: 'Air Mancur' },
];
