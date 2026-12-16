import React from 'react';

export type BadgeVariant =
  | 'lime'
  | 'lime-soft'
  | 'amber'
  | 'danger'
  | 'neutral';

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
}

const BADGE_CLASSES: Record<BadgeVariant, string> = {
  lime: 'border-transparent bg-accent text-accent-ink',
  'lime-soft': 'border-accent/55 bg-accent/15 text-accent',
  amber: 'border-warn/55 bg-warn/15 text-warn',
  danger: 'border-danger/55 bg-danger/15 text-danger',
  neutral: 'border-line bg-card2 text-muted',
};

export const Badge: React.FC<BadgeProps> = ({
  variant = 'neutral',
  className = '',
  children,
  ...rest
}) => {
  return (
    <span
      className={`inline-flex items-center justify-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider whitespace-nowrap ${BADGE_CLASSES[variant]} ${className}`}
      {...rest}
    >
      {children}
    </span>
  );
};
