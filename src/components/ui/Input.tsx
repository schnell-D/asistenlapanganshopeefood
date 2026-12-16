import React from 'react';
import { THEME_RADIUS } from '../../theme/tokens';

export interface InputProps
  extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hint?: string;
  error?: string;
  mono?: boolean;
  labelClassName?: string;
  containerClassName?: string;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  (
    {
      id,
      label,
      hint,
      error,
      mono = false,
      labelClassName = '',
      containerClassName = '',
      className = '',
      ...rest
    },
    ref
  ) => {
    return (
      <div className={containerClassName}>
        {label ? (
          <label
            htmlFor={id}
            className={`block text-[11px] font-bold uppercase tracking-wider text-muted ${labelClassName}`}
          >
            {label}
          </label>
        ) : null}
        <input
          ref={ref}
          id={id}
          className={`${mono ? 'font-mono-num' : ''} ${
            label ? 'mt-1.5' : ''
          } min-h-[44px] w-full ${
            THEME_RADIUS.input
          } border border-line bg-canvas px-3.5 py-2.5 text-sm font-semibold text-ink placeholder:text-muted/65 transition-colors focus:border-accent focus:outline-none disabled:opacity-50 ${className}`}
          {...rest}
        />
        {error ? (
          <p role="alert" className="mt-1 text-xs font-semibold text-danger">
            {error}
          </p>
        ) : hint ? (
          <p className="mt-1 text-[11px] text-muted">{hint}</p>
        ) : null}
      </div>
    );
  }
);

Input.displayName = 'Input';
