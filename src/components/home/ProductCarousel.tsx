import React, { useRef } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { ProductDTO } from '../../lib/catalog';
import { ProductCard } from '../ProductCard';

interface ProductCarouselProps {
  products: ProductDTO[];
  onNavigate: (path: string) => void;
  ariaLabel?: string;
}

export const ProductCarousel: React.FC<ProductCarouselProps> = ({
  products,
  onNavigate,
  ariaLabel = 'Product carousel',
}) => {
  const trackRef = useRef<HTMLDivElement>(null);

  const scrollTrack = (direction: 'prev' | 'next') => {
    const el = trackRef.current;
    if (!el) return;
    const step = Math.max(280, el.clientWidth * 0.78);
    el.scrollBy({
      left: direction === 'next' ? step : -step,
      behavior: 'smooth',
    });
  };

  if (products.length === 0) return null;

  return (
    <div className="relative" role="region" aria-roledescription="carousel" aria-label={ariaLabel}>
      {products.length > 3 && (
        <div className="mb-4 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => scrollTrack('prev')}
            aria-label="Scroll products left"
            className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-[#D8C7FA] bg-white text-[#0B0A0F] hover:bg-[#F4F1EB] transition-colors cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => scrollTrack('next')}
            aria-label="Scroll products right"
            className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-[#D8C7FA] bg-white text-[#0B0A0F] hover:bg-[#F4F1EB] transition-colors cursor-pointer"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      )}

      <div
        ref={trackRef}
        className="flex snap-x snap-mandatory gap-5 overflow-x-auto pb-3 scroll-smooth"
      >
        {products.map((product) => (
          <div
            key={product.id}
            className="w-[82%] shrink-0 snap-start sm:w-[46%] md:w-[31%] lg:w-[23.6%]"
          >
            <ProductCard product={product} onNavigate={onNavigate} />
          </div>
        ))}
      </div>
    </div>
  );
};
