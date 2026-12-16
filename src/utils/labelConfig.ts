import { THEME_COLORS } from '../theme/tokens';
import type { OrderQualityLabel } from '../types/field';

export interface LabelVisualConfig {
  code: OrderQualityLabel;
  displayName: string;
  compactName: string;
  colorHex: string;
  textClass: string;
  badgeSolidClass: string;
  badgeSoftClass: string;
  borderClass: string;
  barFillClass: string;
}

export const QUALITY_LABEL_ORDER: OrderQualityLabel[] = [
  'CUAN',
  'STANDAR',
  'SAMPAH',
];

export const LABEL_CONFIG: Record<OrderQualityLabel, LabelVisualConfig> = {
  CUAN: {
    code: 'CUAN',
    displayName: 'CUAN!',
    compactName: 'CUAN!',
    colorHex: THEME_COLORS.lime,
    textClass: 'text-accent',
    badgeSolidClass: 'bg-accent text-accent-ink',
    badgeSoftClass: 'border-accent/55 bg-accent/15 text-accent',
    borderClass: 'border-accent/35',
    barFillClass: 'bg-accent',
  },
  STANDAR: {
    code: 'STANDAR',
    displayName: 'STANDAR SNI',
    compactName: 'STANDAR',
    colorHex: THEME_COLORS.amber,
    textClass: 'text-warn',
    badgeSolidClass: 'bg-warn text-accent-ink',
    badgeSoftClass: 'border-warn/55 bg-warn/15 text-warn',
    borderClass: 'border-warn/35',
    barFillClass: 'bg-warn',
  },
  SAMPAH: {
    code: 'SAMPAH',
    displayName: 'SAMPAH!',
    compactName: 'SAMPAH!',
    colorHex: THEME_COLORS.danger,
    textClass: 'text-danger',
    badgeSolidClass: 'border border-danger/55 bg-danger/20 text-danger',
    badgeSoftClass: 'border-danger/55 bg-danger/15 text-danger',
    borderClass: 'border-danger/35',
    barFillClass: 'bg-danger',
  },
};

export function normalizeQualityLabel(raw: unknown): OrderQualityLabel | null {
  if (typeof raw !== 'string') return null;
  const upper = raw.trim().toUpperCase().replace(/!+$/, '');
  if (upper === 'CUAN' || upper === 'EMAS') return 'CUAN';
  if (upper === 'STANDAR' || upper === 'STANDAR SNI' || upper === 'BAGUS') {
    return 'STANDAR';
  }
  if (upper === 'SAMPAH') return 'SAMPAH';
  return null;
}

export function getLabelDisplayName(
  label: OrderQualityLabel,
  compact = false
): string {
  const cfg = LABEL_CONFIG[label];
  return compact ? cfg.compactName : cfg.displayName;
}
