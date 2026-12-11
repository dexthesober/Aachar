import React, { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'motion/react';

interface CountUpProps {
  target: number;
  suffix?: string;
  prefix?: string;
  durationMs?: number;
  formatLocale?: boolean;
  className?: string;
}

export const CountUp: React.FC<CountUpProps> = ({
  target,
  suffix = '',
  prefix = '',
  durationMs = 1100,
  formatLocale = true,
  className = '',
}) => {
  const reduceMotion = useReducedMotion();
  const [displayValue, setDisplayValue] = useState<number>(reduceMotion ? target : 0);
  const hasAnimatedRef = useRef(false);
  const elRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (reduceMotion) {
      setDisplayValue(target);
      return;
    }

    const node = elRef.current;
    if (!node || hasAnimatedRef.current) return;

    const runAnimation = () => {
      if (hasAnimatedRef.current) return;
      hasAnimatedRef.current = true;
      const startTime = performance.now();

      const step = (now: number) => {
        const elapsed = now - startTime;
        const progress = Math.min(1, elapsed / durationMs);
        // Smooth cubic ease-out
        const eased = 1 - Math.pow(1 - progress, 3);
        setDisplayValue(Math.round(eased * target));
        if (progress < 1) {
          requestAnimationFrame(step);
        } else {
          setDisplayValue(target);
        }
      };

      requestAnimationFrame(step);
    };

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          runAnimation();
          observer.disconnect();
        }
      },
      { threshold: 0.2 }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [target, durationMs, reduceMotion]);

  const formatted = formatLocale
    ? displayValue.toLocaleString('en-IN')
    : String(displayValue);

  return (
    <span ref={elRef} className={`tabular-nums ${className}`}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
};
