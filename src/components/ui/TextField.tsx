import { useId, type InputHTMLAttributes, type ReactNode } from 'react';

export interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'size'> {
  label?: string;
  error?: string;
  hint?: string;
  leadingIcon?: ReactNode;
}

export function TextField({
  id,
  label,
  error,
  hint,
  leadingIcon,
  className = '',
  disabled,
  ...props
}: TextFieldProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const hintId = `${inputId}-hint`;
  const errorId = `${inputId}-error`;

  return (
    <div className="w-full">
      {label && (
        <label htmlFor={inputId} className="mb-1.5 block ui-text-caption font-medium text-text-primary">
          {label}
        </label>
      )}
      <div className="relative">
        {leadingIcon && (
          <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-text-secondary">
            {leadingIcon}
          </span>
        )}
        <input
          id={inputId}
          disabled={disabled}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : hint ? hintId : undefined}
          className={`min-h-11 w-full rounded-ui-md border bg-ivory-50 px-3.5 py-2.5 ui-text-body text-text-primary placeholder:text-text-muted/70 transition-[border-color,box-shadow] duration-180 disabled:cursor-not-allowed disabled:opacity-55 ${leadingIcon ? 'pl-10' : ''} ${error ? 'border-state-error' : 'border-border-strong'} ${className}`}
          {...props}
        />
      </div>
      {error ? (
        <p id={errorId} role="alert" className="mt-1.5 ui-text-caption text-state-error">
          {error}
        </p>
      ) : hint ? (
        <p id={hintId} className="mt-1.5 ui-text-caption text-text-secondary">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
