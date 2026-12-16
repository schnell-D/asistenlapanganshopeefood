export const THEME_COLORS = {
  bg: '#111111',
  card: '#1A1A1A',
  card2: '#222222',
  border: '#2E2E2E',
  text: '#F5F5F5',
  muted: '#9A9A9A',
  lime: '#C6FF4A',
  limeText: '#111111',
  danger: '#FF5A4F',
  amber: '#FFB020',
  /** Blue is reserved strictly for driver GPS marker ("Anda") & accuracy circle */
  gpsBlue: '#3B82F6',
} as const;

export const CSS_VARIABLES = {
  '--bg': THEME_COLORS.bg,
  '--card': THEME_COLORS.card,
  '--card-2': THEME_COLORS.card2,
  '--border': THEME_COLORS.border,
  '--text': THEME_COLORS.text,
  '--muted': THEME_COLORS.muted,
  '--lime': THEME_COLORS.lime,
  '--lime-text': THEME_COLORS.limeText,
  '--danger': THEME_COLORS.danger,
  '--amber': THEME_COLORS.amber,
  '--gps-blue': THEME_COLORS.gpsBlue,
  '--font-ui': "'DM Sans', system-ui, -apple-system, sans-serif",
  '--font-mono': "'JetBrains Mono', ui-monospace, SFMono-Regular, monospace",
} as const;

export const THEME_RADIUS = {
  card: 'rounded-3xl',
  panel: 'rounded-2xl',
  button: 'rounded-full',
  chip: 'rounded-full',
  input: 'rounded-2xl',
} as const;

export const THEME_SPACING = {
  1: '4px',
  2: '8px',
  3: '12px',
  4: '16px',
  5: '20px',
  6: '24px',
  8: '32px',
} as const;

export const THEME_FONTS = {
  ui: "'DM Sans', system-ui, -apple-system, sans-serif",
  mono: "'JetBrains Mono', ui-monospace, SFMono-Regular, monospace",
} as const;

export const MAP_TOKENS = {
  hotspotSangatRamai: THEME_COLORS.danger,
  hotspotRamai: THEME_COLORS.amber,
  hotspotNormal: THEME_COLORS.muted,
  spotPribadi: THEME_COLORS.lime,
  searchPin: THEME_COLORS.lime,
  radarRing: THEME_COLORS.muted,
  gpsDot: THEME_COLORS.gpsBlue,
  gpsAccuracyCircle: THEME_COLORS.gpsBlue,
  gpsText: THEME_COLORS.text,
  markerStroke: THEME_COLORS.text,
  markerDarkInk: THEME_COLORS.bg,
  markerPopupBg: THEME_COLORS.card,
  markerPopupBorder: THEME_COLORS.border,
  heatOuterDefault: THEME_COLORS.amber,
  heatCoreDense: THEME_COLORS.danger,
  heatDotFood: THEME_COLORS.text,
  heatDotSpx: THEME_COLORS.muted,
  heatScale: [
    THEME_COLORS.card2,
    THEME_COLORS.muted,
    THEME_COLORS.amber,
    THEME_COLORS.danger,
  ] as const,
} as const;

export const THEME_TOKENS = {
  colors: THEME_COLORS,
  cssVars: CSS_VARIABLES,
  radius: THEME_RADIUS,
  spacing: THEME_SPACING,
  fonts: THEME_FONTS,
  map: MAP_TOKENS,
} as const;
