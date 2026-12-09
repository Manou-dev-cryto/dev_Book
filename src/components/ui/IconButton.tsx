import type { ButtonHTMLAttributes, ReactNode } from 'react';

export type IconButtonVariant = 'default' | 'outline' | 'ghost' | 'danger';
export type IconButtonSize = 'sm' | 'md' | 'lg';

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  'aria-label': string;
  icon: ReactNode;
  variant?: IconButtonVariant;
  size?: IconButtonSize;
}

const sizes: Record<IconButtonSize, string> = {
  sm: 'h-9 w-9',
  md: 'h-11 w-11',
  lg: 'h-12 w-12',
};

const variants: Record<IconButtonVariant, string> = {
  default: 'bg-surface-panel text-text-secondary border border-border-soft hover:text-text-primary hover:bg-action-secondary',
  outline: 'bg-transparent text-text-primary border border-border-strong hover:bg-action-secondary',
  ghost: 'bg-transparent text-text-secondary hover:bg-action-secondary hover:text-text-primary',
  danger: 'bg-transparent text-state-error hover:bg-state-error-soft',
};

export function IconButton({
  icon,
  variant = 'ghost',
  size = 'md',
  className = '',
  type = 'button',
  ...props
}: IconButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex shrink-0 items-center justify-center rounded-ui-md transition-colors duration-180 disabled:opacity-55 ${sizes[size]} ${variants[variant]} ${className}`}
      {...props}
    >
      {icon}
    </button>
  );
}
