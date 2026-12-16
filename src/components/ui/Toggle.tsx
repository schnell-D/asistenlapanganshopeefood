import React from 'react';

export interface ToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
  description?: string;
  disabled?: boolean;
  testId?: string;
  id?: string;
}

export const Toggle: React.FC<ToggleProps> = ({
  checked,
  onChange,
  label,
  description,
  disabled = false,
  testId,
  id,
}) => {
  const button = (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={!label ? 'Aktifkan pengaturan' : undefined}
      data-testid={testId}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border p-0.5 transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 disabled:opacity-50 ${
        checked ? 'border-accent bg-accent' : 'border-line bg-card2'
      }`}
    >
      <span
        aria-hidden="true"
        className={`inline-block h-5 w-5 rounded-full transition-transform duration-150 ${
          checked
            ? 'translate-x-5 bg-accent-ink'
            : 'translate-x-0 bg-muted'
        }`}
      />
    </button>
  );

  if (!label && !description) return button;

  return (
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0">
        {label ? (
          <p className="text-xs font-extrabold uppercase tracking-wider text-ink">
            {label}
          </p>
        ) : null}
        {description ? (
          <p className="mt-0.5 text-[11px] leading-relaxed text-muted">
            {description}
          </p>
        ) : null}
      </div>
      {button}
    </div>
  );
};
