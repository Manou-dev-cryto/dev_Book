import type { ReactNode } from 'react';

export interface EmptyStateProps {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className = '',
}: EmptyStateProps) {
  return (
    <div className={`rounded-ui-xl border border-border-soft bg-surface-panel px-6 py-10 text-center shadow-ui-sm ${className}`}>
      {icon && (
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-ui-lg border border-border-soft bg-action-secondary text-bronze-600">
          {icon}
        </div>
      )}
      <h2 className="mt-4 ui-text-title-md font-semibold text-text-primary">{title}</h2>
      {description && (
        <p className="mx-auto mt-2 max-w-md ui-text-body text-text-secondary">
          {description}
        </p>
      )}
      {action && <div className="mt-6 flex justify-center">{action}</div>}
    </div>
  );
}
