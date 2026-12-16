import React from 'react';

export interface ProgressBarProps {
  value: number;
  max?: number;
  label?: string;
  heightClassName?: string;
  className?: string;
}

export const ProgressBar: React.FC<ProgressBarProps> = ({
  value,
  max = 100,
  label,
  heightClassName = 'h-2',
  className = '',
}) => {
  const safeMax = max > 0 ? max : 100;
  const clamped = Math.max(0, Math.min(100, (value / safeMax) * 100));

  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={safeMax}
      aria-valuenow={Math.round(value)}
      className={`w-full overflow-hidden rounded-full bg-card2 ${heightClassName} ${className}`}
    >
      <div
        className="h-full rounded-full bg-accent transition-all duration-300"
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
};
