import type { ReactNode } from 'react';
import { CheckCircle2, CircleAlert, Info, TriangleAlert } from 'lucide-react';

export type AlertVariant = 'success' | 'warning' | 'error' | 'info';

export interface AlertProps {
  variant?: AlertVariant;
  title?: string;
  children: ReactNode;
  action?: ReactNode;
  className?: string;
}

const variants: Record<AlertVariant, { container: string; icon: ReactNode }> = {
  success: {
    container: 'border-state-success/25 bg-state-success-soft text-state-success',
    icon: <CheckCircle2 className="h-5 w-5" aria-hidden="true" />,
  },
  warning: {
    container: 'border-state-warning/25 bg-state-warning-soft text-state-warning',
    icon: <TriangleAlert className="h-5 w-5" aria-hidden="true" />,
  },
  error: {
    container: 'border-state-error/25 bg-state-error-soft text-state-error',
    icon: <CircleAlert className="h-5 w-5" aria-hidden="true" />,
  },
  info: {
    container: 'border-state-info/25 bg-state-info-soft text-state-info',
    icon: <Info className="h-5 w-5" aria-hidden="true" />,
  },
};

export function Alert({
  variant = 'info',
  title,
  children,
  action,
  className = '',
}: AlertProps) {
  return (
    <div
      role={variant === 'error' ? 'alert' : 'status'}
      className={`flex items-start gap-3 rounded-ui-md border px-4 py-3 ${variants[variant].container} ${className}`}
    >
      <span className="mt-0.5 shrink-0">{variants[variant].icon}</span>
      <div className="min-w-0 flex-1">
        {title && <p className="ui-text-body font-semibold">{title}</p>}
        <div className="ui-text-caption opacity-90">{children}</div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
