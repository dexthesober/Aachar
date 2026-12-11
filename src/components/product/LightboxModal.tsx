import React, { useEffect, useRef } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';

interface LightboxModalProps {
  open: boolean;
  images: string[];
  activeIdx: number;
  productName: string;
  onClose: () => void;
  onSelect: (idx: number) => void;
}

export const LightboxModal: React.FC<LightboxModalProps> = ({
  open,
  images,
  activeIdx,
  productName,
  onClose,
  onSelect,
}) => {
  const reduceMotion = useReducedMotion();
  const touchStartX = useRef<number | null>(null);
  const safeImages = images.length > 0 ? images : ['/src/assets/images/product_mango_achar_1796205207440.jpg'];
  const currentIdx = ((activeIdx % safeImages.length) + safeImages.length) % safeImages.length;

  const goPrev = () => {
    onSelect((currentIdx - 1 + safeImages.length) % safeImages.length);
  };

  const goNext = () => {
    onSelect((currentIdx + 1) % safeImages.length);
  };

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowLeft' && safeImages.length > 1) {
        e.preventDefault();
        onSelect((currentIdx - 1 + safeImages.length) % safeImages.length);
      } else if (e.key === 'ArrowRight' && safeImages.length > 1) {
        e.preventDefault();
        onSelect((currentIdx + 1) % safeImages.length);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, currentIdx, safeImages.length, onClose, onSelect]);

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#0B0A0F]/92 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={`${productName} full-size gallery`}
          onClick={onClose}
        >
          {/* Top Bar */}
          <div
            className="flex w-full max-w-5xl items-center justify-between pb-3 text-[#FAF9F6]"
            onClick={(e) => e.stopPropagation()}
          >
            <span className="font-mono text-xs tabular-nums text-[#D8C7FA]">
              {productName} · {currentIdx + 1} / {safeImages.length}
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close lightbox gallery"
              className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Main Zoom Stage */}
          <motion.div
            initial={reduceMotion ? false : { opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.97 }}
            transition={{ duration: 0.16 }}
            onClick={(e) => e.stopPropagation()}
            onTouchStart={(e) => {
              touchStartX.current = e.touches[0]?.clientX ?? null;
            }}
            onTouchEnd={(e) => {
              if (touchStartX.current === null || safeImages.length <= 1) return;
              const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
              const delta = endX - touchStartX.current;
              if (delta > 45) goPrev();
              else if (delta < -45) goNext();
              touchStartX.current = null;
            }}
            className="relative flex max-h-[75vh] w-full max-w-4xl items-center justify-center"
          >
            {safeImages.length > 1 && (
              <button
                type="button"
                onClick={goPrev}
                aria-label="Previous image"
                className="absolute left-2 z-10 inline-flex h-11 w-11 items-center justify-center rounded-full bg-black/55 text-white hover:bg-black/80 cursor-pointer"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
            )}

            <img
              src={safeImages[currentIdx]}
              alt={`${productName} photo ${currentIdx + 1}`}
              referrerPolicy="no-referrer"
              className="max-h-[74vh] max-w-full rounded-xl object-contain shadow-2xl select-none"
            />

            {safeImages.length > 1 && (
              <button
                type="button"
                onClick={goNext}
                aria-label="Next image"
                className="absolute right-2 z-10 inline-flex h-11 w-11 items-center justify-center rounded-full bg-black/55 text-white hover:bg-black/80 cursor-pointer"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            )}
          </motion.div>

          {/* Bottom Thumbnail Strip */}
          {safeImages.length > 1 && (
            <div
              className="mt-4 flex max-w-full items-center gap-2.5 overflow-x-auto px-2 py-1"
              onClick={(e) => e.stopPropagation()}
            >
              {safeImages.map((src, idx) => (
                <button
                  key={`${src}-${idx}`}
                  type="button"
                  onClick={() => onSelect(idx)}
                  aria-label={`View photo ${idx + 1}`}
                  className={`h-14 w-16 shrink-0 overflow-hidden rounded-md border-2 transition-all cursor-pointer ${
                    idx === currentIdx
                      ? 'border-[#B896FA] opacity-100 scale-105'
                      : 'border-white/25 opacity-60 hover:opacity-90'
                  }`}
                >
                  <img
                    src={src}
                    alt=""
                    aria-hidden="true"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </AnimatePresence>
  );
};

export default LightboxModal;
