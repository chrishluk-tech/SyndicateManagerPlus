import React from 'react';
import { cn } from '../../lib/utils';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg' | 'icon';
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'primary', size = 'md', ...props }, ref) => {
    const variants = {
      primary: 'bg-m3-primary text-white hover:shadow-lg shadow-md',
      secondary: 'bg-m3-primary-container text-m3-on-primary-container hover:bg-m3-outline-variant',
      outline: 'border border-m3-outline-variant bg-transparent hover:bg-m3-surface-variant text-m3-primary',
      ghost: 'hover:bg-m3-surface-variant text-m3-on-surface-variant',
      danger: 'bg-red-50 text-red-600 hover:bg-red-100 border border-red-100',
    };

    const sizes = {
      sm: 'h-8 px-4 text-xs',
      md: 'h-10 px-6 text-sm',
      lg: 'h-12 px-8 text-base',
      icon: 'h-10 w-10 flex items-center justify-center',
    };

    return (
      <button
        ref={ref}
        className={cn(
          'inline-flex items-center justify-center rounded-full font-semibold transition-all focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-m3-primary disabled:pointer-events-none disabled:opacity-50 cursor-pointer',
          variants[variant],
          sizes[size],
          className
        )}
        {...props}
      />
    );
  }
);

export const Card = ({ className, children, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
  <div className={cn('bg-m3-card-bg rounded-3xl border border-m3-outline-variant shadow-xs p-6 transition-all duration-300', className)} {...props}>
    {children}
  </div>
);

export const Badge = ({ children, className, variant = 'default' }: { children: React.ReactNode; className?: string; variant?: 'default' | 'success' | 'warning' | 'info' | 'outline' }) => {
  const variants = {
    default: 'bg-m3-surface-variant text-m3-on-surface-variant transition-colors duration-300',
    success: 'bg-emerald-50 dark:bg-emerald-950/20 text-emerald-900 dark:text-emerald-400 border border-emerald-200/60 dark:border-emerald-800/20 transition-colors duration-300',
    warning: 'bg-amber-50 dark:bg-amber-950/20 text-amber-900 dark:text-amber-400 border border-amber-200/60 dark:border-amber-800/20 transition-colors duration-300',
    info: 'bg-m3-primary-container text-m3-on-primary-container border border-transparent transition-colors duration-300',
    outline: 'border border-m3-outline-variant bg-transparent text-m3-on-surface-variant transition-colors duration-300',
  };
  return (
    <span className={cn('px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider border', variants[variant], className)}>
      {children}
    </span>
  );
};
