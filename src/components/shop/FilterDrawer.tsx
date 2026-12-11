import React, { useEffect, useState } from 'react';
import { SlidersHorizontal, X } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import type { ShopFacetData } from '../../lib/data/products';
import type { ShopUrlState } from '../../lib/shop-url';
import { FilterSidebar } from './FilterSidebar';

interface FilterDrawerProps {
  open: boolean;
  onClose: () => void;
  state: ShopUrlState;
  facets: ShopFacetData;
  resultCount: number;
  onApply: (nextState: ShopUrlState) => void;
  onClearAll: () => void;
}

export const FilterDrawer: React.FC<FilterDrawerProps> = ({
  open,
  onClose,
  state,
  facets,
  resultCount,
  onApply,
  onClearAll,
}) => {
  const [draft, setDraft] = useState<ShopUrlState>(state);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    if (open) setDraft(state);
  }, [open, state]);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex flex-col justify-end lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Filter and sort pickles"
        >
          <motion.div
            initial={reduceMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/50 backdrop-blur-[2px]"
          />

          <motion.div
            initial={reduceMotion ? false : { y: '100%' }}
            animate={{ y: 0 }}
            exit={reduceMotion ? { opacity: 0 } : { y: '100%' }}
            transition={{ type: 'spring', damping: 30, stiffness: 320 }}
            className="relative z-10 flex max-h-[86vh] w-full flex-col rounded-t-2xl border-t border-[#D8C7FA] bg-[#FAF9F6] shadow-2xl"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-[#D8C7FA] px-5 py-4">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="h-4 w-4 text-[#6C42B8]" />
                <h2 className="font-serif text-lg font-bold text-[#0B0A0F]">
                  Filter &amp; Sort Pantry
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close filter drawer"
                className="inline-flex h-10 w-10 items-center justify-center rounded-md text-[#4A435C] hover:bg-[#F4F1EB]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto px-5 py-5">
              <FilterSidebar
                idPrefix="mobile"
                state={draft}
                facets={facets}
                onChange={(patch) => setDraft((prev) => ({ ...prev, ...patch }))}
                onReset={() => {
                  onClearAll();
                  onClose();
                }}
              />
            </div>

            {/* Sticky Bottom Action Bar */}
            <div className="grid grid-cols-2 gap-3 border-t border-[#D8C7FA] bg-white px-5 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
              <button
                type="button"
                onClick={() => {
                  onClearAll();
                  onClose();
                }}
                className="inline-flex h-11 items-center justify-center rounded-md border border-[#D8C7FA] bg-white text-sm font-semibold text-[#0B0A0F] hover:bg-[#F4F1EB]"
              >
                Clear all
              </button>
              <button
                type="button"
                onClick={() => {
                  onApply(draft);
                  onClose();
                }}
                className="inline-flex h-11 items-center justify-center rounded-md bg-[#6C42B8] text-sm font-semibold text-[#FAF9F6] hover:bg-[#55309A]"
              >
                Apply Filters ({resultCount})
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
