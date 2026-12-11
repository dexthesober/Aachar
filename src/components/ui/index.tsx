import React, { useEffect, useRef } from 'react';
import { Flame, Minus, Plus, Star, X } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { formatINR } from '../../lib/pricing';
import { getSpiceLabel } from '../../lib/catalog';
import { computeDiscountPercent } from '../../lib/search';

/* 1. Button */
export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'turmeric' | 'outline' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
}

export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  size = 'md',
  loading = false,
  className = '',
  children,
  disabled,
  type = 'button',
  ...rest
}) => {
  const variantClasses: Record<NonNullable<ButtonProps['variant']>, string> = {
    primary: 'bg-[#6C42B8] text-[#FAF9F6] hover:bg-[#55309A] disabled:bg-[#B5A4DE]',
    secondary: 'bg-[#0B0A0F] text-[#FAF9F6] hover:bg-[#272335] disabled:opacity-50',
    turmeric: 'bg-[#B896FA] text-[#0B0A0F] hover:bg-[#A67DF7] disabled:opacity-50',
    outline:
      'border border-[#D8C7FA] bg-white text-[#0B0A0F] hover:bg-[#F4F1EB] disabled:opacity-50',
    ghost: 'bg-transparent text-[#0B0A0F] hover:bg-[#F4F1EB] disabled:opacity-50',
  };

  const sizeClasses: Record<NonNullable<ButtonProps['size']>, string> = {
    sm: 'h-9 px-3 text-xs',
    md: 'h-10 px-4 text-sm',
    lg: 'h-12 px-6 text-sm',
  };

  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center gap-2 rounded-md font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed ${variantClasses[variant]} ${sizeClasses[size]} ${className}`}
      {...rest}
    >
      {loading ? 'Please wait...' : children}
    </button>
  );
};

/* 2. Badge */
export interface BadgeProps {
  variant?: 'default' | 'chilli' | 'olive' | 'turmeric' | 'outline';
  className?: string;
  children: React.ReactNode;
}

export const Badge: React.FC<BadgeProps> = ({
  variant = 'default',
  className = '',
  children,
}) => {
  const variants: Record<NonNullable<BadgeProps['variant']>, string> = {
    default: 'bg-[#F4F1EB] text-[#0B0A0F]',
    chilli: 'bg-[#6C42B8] text-[#FAF9F6]',
    olive: 'bg-[#6C42B8] text-[#FAF9F6]',
    turmeric: 'bg-[#B896FA]/15 text-[#4C2889] border border-[#B896FA]/30',
    outline: 'border border-[#D8C7FA] bg-white text-[#4A435C]',
  };
  return (
    <span
      className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-semibold tracking-wide ${variants[variant]} ${className}`}
    >
      {children}
    </span>
  );
};

/* 3. PageContainer */
export const PageContainer: React.FC<{
  children: React.ReactNode;
  className?: string;
}> = ({ children, className = '' }) => (
  <div className={`mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 ${className}`}>{children}</div>
);

/* 4. SectionHeading (with subtle Indian motif divider option) */
export const SectionHeading: React.FC<{
  kicker?: string;
  title: string;
  subtitle?: string;
  align?: 'left' | 'center';
  showDivider?: boolean;
  action?: React.ReactNode;
}> = ({ kicker, title, subtitle, align = 'left', showDivider = true, action }) => (
  <div
    className={`flex flex-col gap-3 ${
      align === 'center'
        ? 'items-center text-center'
        : 'sm:flex-row sm:items-end sm:justify-between'
    }`}
  >
    <div className={align === 'center' ? 'max-w-2xl' : 'max-w-xl'}>
      {kicker && (
        <p className="font-mono text-xs font-semibold uppercase tracking-wider text-[#6C42B8]">
          {kicker}
        </p>
      )}
      <h2 className="mt-1 font-serif text-2xl font-bold text-[#0B0A0F] sm:text-3xl">{title}</h2>
      {subtitle && <p className="mt-2 text-sm leading-relaxed text-[#4A435C]">{subtitle}</p>}
      {showDivider && (
        <div className={`motif-divider mt-3 ${align === 'center' ? 'mx-auto w-28' : 'w-28'}`} />
      )}
    </div>
    {action && <div className="shrink-0">{action}</div>}
  </div>
);

/* 5. RatingStars */
export const RatingStars: React.FC<{
  rating: number | string;
  reviewCount?: number;
  size?: 'sm' | 'md';
}> = ({ rating, reviewCount, size = 'sm' }) => {
  const num = Number(rating) || 0;
  const rounded = Math.round(num);
  const starSize = size === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4';
  return (
    <div
      className="inline-flex items-center gap-1.5 tabular-nums"
      aria-label={`Rated ${num.toFixed(1)} out of 5${
        typeof reviewCount === 'number' ? ` from ${reviewCount} reviews` : ''
      }`}
    >
      <div className="flex items-center gap-0.5 text-[#B896FA]">
        {[1, 2, 3, 4, 5].map((i) => (
          <Star
            key={i}
            className={`${starSize} ${
              i <= rounded ? 'fill-[#B896FA] text-[#B896FA]' : 'text-[#C9B9EE]'
            }`}
          />
        ))}
      </div>
      <span className="font-mono text-xs font-semibold text-[#0B0A0F]">{num.toFixed(1)}</span>
      {typeof reviewCount === 'number' && (
        <span className="text-xs text-[#4A435C]">({reviewCount})</span>
      )}
    </div>
  );
};

/* 6. PriceDisplay */
export const PriceDisplay: React.FC<{
  price: number;
  mrp?: number;
  size?: 'sm' | 'md' | 'lg';
}> = ({ price, mrp, size = 'md' }) => {
  const discountPct = mrp ? computeDiscountPercent(price, mrp) : 0;
  const priceSize =
    size === 'lg' ? 'text-2xl' : size === 'sm' ? 'text-sm' : 'text-base';
  return (
    <div className="inline-flex flex-wrap items-baseline gap-2 tabular-nums">
      <span className={`font-mono font-bold text-[#0B0A0F] ${priceSize}`}>
        {formatINR(price)}
      </span>
      {mrp && mrp > price && (
        <span className="font-mono text-xs text-[#6D6482] line-through">{formatINR(mrp)}</span>
      )}
      {discountPct > 0 && (
        <span className="font-mono text-xs font-semibold text-[#6C42B8]">
          {discountPct}% OFF
        </span>
      )}
    </div>
  );
};

/* 7. QuantityStepper */
export const QuantityStepper: React.FC<{
  value: number;
  min?: number;
  max?: number;
  itemName?: string;
  size?: 'sm' | 'md';
  onChange: (nextValue: number) => void;
}> = ({ value, min = 1, max = 99, itemName = 'item', size = 'md', onChange }) => {
  const dim = size === 'sm' ? 'h-8 w-8' : 'h-10 w-10';
  return (
    <div className="inline-flex items-center rounded-md border border-[#D8C7FA] bg-white">
      <button
        type="button"
        onClick={() => onChange(Math.max(min, value - 1))}
        disabled={value <= min}
        aria-label={`Decrease quantity of ${itemName}`}
        className={`inline-flex ${dim} items-center justify-center text-[#0B0A0F] hover:bg-[#F4F1EB] disabled:opacity-40`}
      >
        <Minus className="h-3.5 w-3.5" />
      </button>
      <span
        aria-live="polite"
        className="w-8 text-center font-mono text-xs font-semibold text-[#0B0A0F] tabular-nums"
      >
        {value}
      </span>
      <button
        type="button"
        onClick={() => onChange(Math.min(max, value + 1))}
        disabled={value >= max}
        aria-label={`Increase quantity of ${itemName}`}
        className={`inline-flex ${dim} items-center justify-center text-[#0B0A0F] hover:bg-[#F4F1EB] disabled:opacity-40`}
      >
        <Plus className="h-3.5 w-3.5" />
      </button>
    </div>
  );
};

/* 8. SpiceIndicator */
export const SpiceIndicator: React.FC<{
  level: number;
  lang?: 'en' | 'hi';
  showLabel?: boolean;
}> = ({ level, lang = 'en', showLabel = true }) => {
  const safeLevel = Math.max(1, Math.min(5, Math.round(level)));
  const label = getSpiceLabel(safeLevel, lang);
  return (
    <div className="inline-flex items-center gap-1.5" title={label}>
      <div className="flex items-center gap-0.5" aria-hidden="true">
        {[1, 2, 3, 4, 5].map((idx) => (
          <Flame
            key={idx}
            className={`h-3.5 w-3.5 ${
              idx <= safeLevel ? 'fill-[#6C42B8] text-[#6C42B8]' : 'text-[#D8C7FA]'
            }`}
          />
        ))}
      </div>
      {showLabel && <span className="text-xs font-medium text-[#4A435C]">{label}</span>}
    </div>
  );
};

/* 9. Skeleton */
export const Skeleton: React.FC<{ className?: string }> = ({ className = 'h-6 w-full' }) => (
  <div className={`animate-pulse rounded-md bg-[#F4F1EB] ${className}`} aria-hidden="true" />
);

/* 10. EmptyState */
export const EmptyState: React.FC<{
  icon?: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}> = ({ icon, title, description, action }) => (
  <div className="flex flex-col items-center justify-center rounded-xl border border-[#D8C7FA] bg-white px-6 py-12 text-center">
    {icon && <div className="mb-3 text-[#B5A4DE]">{icon}</div>}
    <h2 className="font-serif text-xl font-bold text-[#0B0A0F]">{title}</h2>
    <p className="mt-2 max-w-md text-sm text-[#4A435C]">{description}</p>
    {action && <div className="mt-5">{action}</div>}
  </div>
);

/* 11. Accessible Modal */
export const Modal: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  maxWidthClass?: string;
}> = ({ open, onClose, title, children, maxWidthClass = 'max-w-lg' }) => {
  const reduceMotion = useReducedMotion();
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={title}
        >
          <motion.div
            initial={reduceMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/55 backdrop-blur-[2px]"
          />
          <motion.div
            ref={dialogRef}
            initial={reduceMotion ? false : { opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.18 }}
            className={`relative z-10 w-full ${maxWidthClass} rounded-xl border border-[#D8C7FA] bg-[#FAF9F6] shadow-2xl`}
          >
            <div className="flex items-center justify-between border-b border-[#D8C7FA] px-5 py-4">
              <h2 className="font-serif text-lg font-bold text-[#0B0A0F]">{title}</h2>
              <button
                type="button"
                onClick={onClose}
                aria-label={`Close ${title}`}
                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#4A435C] hover:bg-[#F4F1EB] hover:text-[#0B0A0F]"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>
            <div className="p-5">{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
