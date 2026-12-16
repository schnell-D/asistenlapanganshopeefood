import React from 'react';

export interface SectionHeaderProps {
  title: string;
  subtitle?: string;
  eyebrow?: string;
  icon?: React.ReactNode;
  rightSlot?: React.ReactNode;
  headingId?: string;
  as?: 'h1' | 'h2' | 'h3';
  className?: string;
}

export const SectionHeader: React.FC<SectionHeaderProps> = ({
  title,
  subtitle,
  eyebrow,
  icon,
  rightSlot,
  headingId,
  as = 'h2',
  className = '',
}) => {
  const HeadingTag = as;
  return (
    <div className={`flex flex-wrap items-start justify-between gap-3 ${className}`}>
      <div className="flex min-w-0 items-start gap-3">
        {icon ? (
          <span
            aria-hidden="true"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-line bg-card2 text-muted"
          >
            {icon}
          </span>
        ) : null}
        <div className="min-w-0">
          {eyebrow ? (
            <p className="text-[11px] font-extrabold uppercase tracking-widest text-muted">
              {eyebrow}
            </p>
          ) : null}
          <HeadingTag
            id={headingId}
            className="font-display text-base font-extrabold leading-snug text-ink sm:text-lg"
          >
            {title}
          </HeadingTag>
          {subtitle ? (
            <p className="mt-0.5 text-xs leading-relaxed text-muted">{subtitle}</p>
          ) : null}
        </div>
      </div>
      {rightSlot ? <div className="shrink-0">{rightSlot}</div> : null}
    </div>
  );
};
