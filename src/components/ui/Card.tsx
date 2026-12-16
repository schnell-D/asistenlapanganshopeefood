import React from 'react';
import { THEME_RADIUS } from '../../theme/tokens';

export type CardVariant = 'default' | 'elevated' | 'inset' | 'accent';

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: CardVariant;
  as?: 'div' | 'section' | 'article';
  padding?: 'none' | 'sm' | 'md' | 'lg';
}

const CARD_VARIANTS: Record<CardVariant, string> = {
  default: `${THEME_RADIUS.card} border border-line bg-card`,
  elevated: `${THEME_RADIUS.card} border border-line bg-card2`,
  inset: `${THEME_RADIUS.panel} border border-line bg-canvas`,
  accent: `${THEME_RADIUS.card} border border-accent/40 bg-card`,
};

const PADDING_CLASSES = {
  none: '',
  sm: 'p-3.5',
  md: 'p-4 sm:p-5',
  lg: 'p-5 sm:p-6',
};

export const Card: React.FC<CardProps> = ({
  variant = 'default',
  as = 'div',
  padding = 'md',
  className = '',
  children,
  ...rest
}) => {
  const Tag = as;
  return (
    <Tag
      className={`${CARD_VARIANTS[variant]} ${PADDING_CLASSES[padding]} ${className}`}
      {...rest}
    >
      {children}
    </Tag>
  );
};
