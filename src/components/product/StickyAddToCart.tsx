import React, { useEffect, useState } from 'react';
import { ShoppingBag } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { formatINR } from '../../lib/pricing';
import { t } from '../../lib/i18n';
import type { Language } from '../../lib/i18n';

interface StickyAddToCartProps {
  targetRef: React.RefObject<HTMLDivElement | null>;
  productName: string;
  weightLabel?: string;
  price?: number;
  inStock: boolean;
  lang: Language;
  onAddToBag: () => void;
}

export const StickyAddToCart: React.FC<StickyAddToCartProps> = ({
  targetRef,
  productName,
  weightLabel,
  price,
  inStock,
  lang,
  onAddToBag,
}) => {
  const [visible, setVisible] = useState(false);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    const el = targetRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        setVisible(!entry.isIntersecting && entry.boundingClientRect.top < 140);
      },
      { threshold: 0 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [targetRef]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={reduceMotion ? false : { y: 24, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={reduceMotion ? { opacity: 0 } : { y: 24, opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-x-0 bottom-[var(--mobile-bottom-nav-h,0px)] z-30 border-t border-[#D8C7FA] bg-[#FAF9F6]/96 px-4 py-2.5 backdrop-blur-md shadow-xl lg:inset-x-auto lg:left-auto lg:right-20 lg:bottom-4 lg:w-auto lg:min-w-[420px] lg:max-w-lg lg:translate-x-0 lg:rounded-xl lg:border"
        >
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate font-serif text-xs font-bold text-[#0B0A0F] sm:text-sm">
                {productName}
              </p>
              <p className="flex items-center gap-2 text-xs text-[#4A435C] tabular-nums">
                <span>{weightLabel || 'Standard Jar'}</span>
                <span>·</span>
                <span className="font-mono font-bold text-[#0B0A0F]">
                  {typeof price === 'number' ? formatINR(price) : '—'}
                </span>
              </p>
            </div>

            <button
              type="button"
              onClick={onAddToBag}
              disabled={!inStock}
              className="inline-flex h-10 shrink-0 items-center gap-2 rounded-md bg-[#6C42B8] px-5 text-xs font-semibold text-[#FAF9F6] hover:bg-[#55309A] disabled:bg-[#B5A4DE] cursor-pointer disabled:cursor-not-allowed sm:text-sm"
            >
              <ShoppingBag className="h-4 w-4" />
              <span>{inStock ? t(lang, 'addToBag') : t(lang, 'outOfStock')}</span>
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
