import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium tracking-wide',
  {
    variants: {
      variant: {
        gold: 'border-gold-500/40 bg-gold-500/12 text-gold-300',
        success:
          'border-emerald-600/30 bg-emerald-500/12 text-emerald-800 dark:border-emerald-500/35 dark:text-emerald-300',
        warning:
          'border-amber-600/30 bg-amber-500/12 text-amber-800 dark:border-amber-500/35 dark:text-amber-300',
        danger:
          'border-red-600/30 bg-red-500/12 text-red-700 dark:border-red-500/35 dark:text-red-300',
        info: 'border-sky-600/30 bg-sky-500/12 text-sky-800 dark:border-sky-500/35 dark:text-sky-300',
        neutral: 'border-charcoal-600 bg-charcoal-750 text-ivory-muted',
      },
    },
    defaultVariants: {
      variant: 'neutral',
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
