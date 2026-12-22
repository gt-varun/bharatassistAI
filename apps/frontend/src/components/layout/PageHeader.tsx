import React from 'react';
import { cn } from '../../lib/utils';

interface PageHeaderProps {
  /** Mono eyebrow — names the section this page belongs to. */
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: React.ReactNode;
  className?: string;
}

export const PageHeader: React.FC<PageHeaderProps> = ({
  eyebrow,
  title,
  description,
  actions,
  className
}) => (
  <div className={cn('mb-7 flex flex-wrap items-end justify-between gap-4 sm:mb-9', className)}>
    <div className="min-w-0 max-w-2xl">
      {eyebrow && <p className="page-eyebrow mb-2">{eyebrow}</p>}
      <h1 className="font-display text-[1.875rem] font-bold leading-tight tracking-[-0.025em] text-ink sm:text-[2.25rem]">
        {title}
      </h1>
      {description && (
        <p className="mt-3 max-w-2xl text-[0.9375rem] leading-7 text-ink-2 text-pretty sm:text-base">{description}</p>
      )}
    </div>
    {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
  </div>
);

/** Standard page gutter — every page inside the shell uses this. */
export const PageBody: React.FC<{ children: React.ReactNode; className?: string }> = ({
  children,
  className
}) => <div className={cn('mx-auto w-full max-w-7xl px-4 py-7 sm:px-6 sm:py-9 lg:px-8 lg:py-10', className)}>{children}</div>;
