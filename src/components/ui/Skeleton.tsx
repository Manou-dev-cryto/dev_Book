import type { HTMLAttributes } from 'react';

export type SkeletonShape = 'text' | 'circle' | 'rect' | 'card';

export interface SkeletonProps extends HTMLAttributes<HTMLDivElement> {
  shape?: SkeletonShape;
  width?: string | number;
  height?: string | number;
  lines?: number;
}

export function Skeleton({
  shape = 'rect',
  width,
  height,
  lines = 3,
  className = '',
  style,
  ...props
}: SkeletonProps) {
  if (shape === 'text') {
    return (
      <div className={`space-y-2 ${className}`} style={style} {...props}>
        {Array.from({ length: lines }).map((_, index) => (
          <div
            key={index}
            className="h-3 animate-pulse rounded-ui-sm bg-action-secondary"
            style={{ width: index === lines - 1 ? '72%' : '100%' }}
          />
        ))}
      </div>
    );
  }

  const shapeClasses = {
    circle: 'rounded-full',
    rect: 'rounded-ui-md',
    card: 'rounded-ui-xl',
  };

  return (
    <div
      aria-hidden="true"
      className={`animate-pulse bg-action-secondary ${shapeClasses[shape]} ${className}`}
      style={{ width, height, ...style }}
      {...props}
    />
  );
}
