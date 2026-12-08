import { useId, type TextareaHTMLAttributes } from 'react';

export interface TextAreaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
  hint?: string;
  resize?: 'none' | 'vertical' | 'both';
}

const resizeClasses = {
  none: 'resize-none',
  vertical: 'resize-y',
  both: 'resize',
};

export function TextArea({
  id,
  label,
  error,
  hint,
  resize = 'vertical',
  className = '',
  disabled,
  ...props
}: TextAreaProps) {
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
      <textarea
        id={inputId}
        disabled={disabled}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : hint ? hintId : undefined}
        className={`min-h-24 w-full rounded-ui-md border bg-ivory-50 px-3.5 py-2.5 ui-text-body text-text-primary placeholder:text-text-muted/70 transition-[border-color,box-shadow] duration-180 disabled:cursor-not-allowed disabled:opacity-55 ${resizeClasses[resize]} ${error ? 'border-state-error' : 'border-border-strong'} ${className}`}
        {...props}
      />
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
