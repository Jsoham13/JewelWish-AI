import * as React from 'react';
import { AlertTriangle, FlaskConical, CheckCircle2, Info } from 'lucide-react';
import { cn } from '@/lib/utils';

export function SimulationBanner({
  title = 'Safe Simulation Mode Active',
  message = 'External phone calls (Exotel), WhatsApp deliveries (Meta Cloud API), and sample gold/silver rates are simulated in this demo workspace. No real messages or charges are incurred.',
  className,
}: {
  title?: string;
  message?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex items-start gap-3 rounded-xl border border-gold-500/30 bg-gold-500/[0.07] px-4 py-3 text-xs text-ivory-muted',
        className,
      )}
    >
      <FlaskConical className="mt-0.5 h-4 w-4 shrink-0 text-gold-400" />
      <div>
        <span className="font-semibold text-gold-300">{title}: </span>
        <span>{message}</span>
      </div>
    </div>
  );
}

export function InlineAlert({
  variant = 'info',
  children,
  className,
}: {
  variant?: 'error' | 'success' | 'warning' | 'info';
  children: React.ReactNode;
  className?: string;
}) {
  const styles = {
    error:
      'border-red-600/30 bg-red-500/10 text-red-800 dark:border-red-500/35 dark:text-red-200',
    success:
      'border-emerald-600/30 bg-emerald-500/10 text-emerald-800 dark:border-emerald-500/35 dark:text-emerald-200',
    warning:
      'border-amber-600/30 bg-amber-500/10 text-amber-900 dark:border-amber-500/35 dark:text-amber-200',
    info: 'border-sky-600/30 bg-sky-500/10 text-sky-900 dark:border-sky-500/35 dark:text-sky-200',
  };
  const Icon =
    variant === 'error'
      ? AlertTriangle
      : variant === 'success'
        ? CheckCircle2
        : variant === 'warning'
          ? AlertTriangle
          : Info;

  return (
    <div className={cn('flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 text-xs', styles[variant], className)}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <div>{children}</div>
    </div>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-charcoal-600 bg-charcoal-850/60 px-6 py-12 text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full border border-gold-500/25 bg-gold-500/10 text-gold-400">
        <Icon className="h-5 w-5" />
      </div>
      <h4 className="text-sm font-semibold text-ivory">{title}</h4>
      <p className="mt-1 max-w-sm text-xs text-ivory-muted">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="font-serif text-3xl font-semibold tracking-tight text-ivory">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-ivory-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
    </div>
  );
}
