import React from 'react';
import { THEME_RADIUS } from '../../theme/tokens';

export type ChipVariant = 'neutral' | 'accent';

export interface ChipProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean;
  variant?: ChipVariant;
  icon?: React.ReactNode;
}

export const Chip: React.FC<ChipProps> = ({
  active = false,
  variant = 'neutral',
  icon,
  type = 'button',
  className = '',
  children,
  ...rest
}) => {
  const stateClass = active
    ? variant === 'accent'
      ? 'border-accent bg-accent text-accent-ink'
      : 'border-accent/70 bg-card2 text-accent'
    : 'border-line bg-card text-ink hover:border-muted/60 hover:bg-card2';

  return (
    <button
      type={type}
      aria-pressed={active}
      className={`inline-flex min-h-[36px] shrink-0 items-center justify-center gap-1.5 ${THEME_RADIUS.chip} border px-3 py-1.5 text-xs font-bold transition-all duration-150 active:scale-[0.97] disabled:opacity-50 whitespace-nowrap ${stateClass} ${className}`}
      {...rest}
    >
      {icon ? <span className="inline-flex shrink-0">{icon}</span> : null}
      <span>{children}</span>
    </button>
  );
};
