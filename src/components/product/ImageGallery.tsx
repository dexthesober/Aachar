import React, { Suspense, lazy, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, ZoomIn } from 'lucide-react';

const LightboxModal = lazy(() => import('./LightboxModal'));

interface ImageGalleryProps {
  images: string[];
  productName: string;
  badgeText?: string;
}

export const ImageGallery: React.FC<ImageGalleryProps> = ({
  images,
  productName,
  badgeText,
}) => {
  const safeImages =
    images.length > 0
      ? images
      : ['/src/assets/images/product_mango_achar_1796205207440.jpg'];

  const [activeIdx, setActiveIdx] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [zoomOrigin, setZoomOrigin] = useState<{ x: number; y: number } | null>(null);
  const touchStartX = useRef<number | null>(null);

  const clampedIdx = activeIdx >= safeImages.length ? 0 : activeIdx;

  const goPrev = () => {
    setActiveIdx((prev) => (prev - 1 + safeImages.length) % safeImages.length);
  };

  const goNext = () => {
    setActiveIdx((prev) => (prev + 1) % safeImages.length);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    setZoomOrigin({ x: Math.max(0, Math.min(100, x)), y: Math.max(0, Math.min(100, y)) });
  };

  return (
    <div className="flex flex-col-reverse gap-3 lg:flex-row lg:items-start">
      {/* Vertical Thumbnails on Desktop / Horizontal Scrollable Strip on Mobile */}
      {safeImages.length > 1 && (
        <div
          role="group"
          aria-label="Product photograph thumbnails"
          className="flex gap-2.5 overflow-x-auto pb-1 lg:w-20 lg:shrink-0 lg:flex-col lg:overflow-visible lg:pb-0"
        >
          {safeImages.map((src, idx) => {
            const isActive = idx === clampedIdx;
            return (
              <button
                key={`${src}-${idx}`}
                type="button"
                onClick={() => setActiveIdx(idx)}
                aria-label={`Select photo ${idx + 1} of ${safeImages.length}`}
                aria-current={isActive ? 'true' : undefined}
                className={`h-16 w-20 shrink-0 overflow-hidden rounded-lg border-2 bg-[#F4F1EB] transition-all lg:h-20 lg:w-20 cursor-pointer ${
                  isActive
                    ? 'border-[#6C42B8] ring-2 ring-[#6C42B8]/20'
                    : 'border-[#D8C7FA] opacity-75 hover:opacity-100'
                }`}
              >
                <img
                  src={src}
                  alt={`${productName} thumbnail ${idx + 1}`}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </button>
            );
          })}
        </div>
      )}

      {/* Main Stage */}
      <div
        className="relative flex-1 aspect-[4/3] overflow-hidden rounded-xl border border-[#D8C7FA] bg-[#F4F1EB] group"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft' && safeImages.length > 1) {
            e.preventDefault();
            goPrev();
          } else if (e.key === 'ArrowRight' && safeImages.length > 1) {
            e.preventDefault();
            goNext();
          } else if (e.key === 'Enter') {
            setLightboxOpen(true);
          }
        }}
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
        onMouseMove={handleMouseMove}
        onMouseLeave={() => setZoomOrigin(null)}
        aria-label={`${productName} image gallery, ${clampedIdx + 1} of ${safeImages.length}`}
      >
        <img
          src={safeImages[clampedIdx]}
          alt={`${productName} jar view ${clampedIdx + 1}`}
          referrerPolicy="no-referrer"
          onClick={() => setLightboxOpen(true)}
          style={
            zoomOrigin
              ? {
                  transformOrigin: `${zoomOrigin.x}% ${zoomOrigin.y}%`,
                  transform: 'scale(1.55)',
                }
              : undefined
          }
          className="h-full w-full object-cover cursor-zoom-in transition-transform duration-200 will-change-transform"
        />

        {badgeText && (
          <span className="pointer-events-none absolute left-3 top-3 rounded bg-[#0B0A0F]/90 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-[#FAF9F6]">
            {badgeText}
          </span>
        )}

        {/* Quick Prev/Next Controls for Swipe/Click */}
        {safeImages.length > 1 && (
          <>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                goPrev();
              }}
              aria-label="Previous product photo"
              className="absolute left-2.5 top-1/2 -translate-y-1/2 inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-[#0B0A0F] shadow-sm opacity-90 hover:bg-white cursor-pointer lg:opacity-0 lg:group-hover:opacity-100 transition-opacity"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                goNext();
              }}
              aria-label="Next product photo"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-[#0B0A0F] shadow-sm opacity-90 hover:bg-white cursor-pointer lg:opacity-0 lg:group-hover:opacity-100 transition-opacity"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </>
        )}

        <button
          type="button"
          onClick={() => setLightboxOpen(true)}
          aria-label="Open full-screen lightbox zoom"
          className="absolute bottom-3 right-3 inline-flex h-10 items-center gap-1.5 rounded-md bg-white/92 px-3 text-xs font-semibold text-[#0B0A0F] shadow-sm hover:bg-white cursor-pointer"
        >
          <ZoomIn className="h-4 w-4" />
          <span className="hidden sm:inline">Zoom</span>
        </button>

        {safeImages.length > 1 && (
          <span className="pointer-events-none absolute bottom-3 left-3 rounded bg-black/55 px-2 py-0.5 font-mono text-[11px] text-white tabular-nums">
            {clampedIdx + 1} / {safeImages.length}
          </span>
        )}
      </div>

      {/* Lazy Lightbox Modal */}
      {lightboxOpen && (
        <Suspense fallback={null}>
          <LightboxModal
            open={lightboxOpen}
            images={safeImages}
            activeIdx={clampedIdx}
            productName={productName}
            onClose={() => setLightboxOpen(false)}
            onSelect={setActiveIdx}
          />
        </Suspense>
      )}
    </div>
  );
};
