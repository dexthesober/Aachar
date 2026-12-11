import React, { useRef } from 'react';
import { BadgeCheck, ChevronLeft, ChevronRight } from 'lucide-react';
import type { HomeReview } from '../../lib/home-config';
import { deriveInitials, extractReviewerCity } from '../../lib/home-config';
import { PageContainer, RatingStars, SectionHeading } from '../ui/index';

interface TestimonialsSectionProps {
  reviews: HomeReview[];
}

const FALLBACK_REVIEWS: HomeReview[] = [
  {
    id: 101,
    productId: 1,
    authorName: 'Meera Rathore',
    city: 'Jaipur',
    rating: 5,
    title: 'Tastes exactly like my Dadi’s barni',
    comment:
      'The kacchi ghani mustard oil aroma hits the moment you open the jar. Zero harsh vinegar tang—just pure sun-cured spices.',
    verifiedPurchase: true,
  },
  {
    id: 102,
    productId: 1,
    authorName: 'Siddharth Malhotra',
    city: 'Bengaluru',
    rating: 5,
    title: 'Leak-proof packing and crisp mango pieces',
    comment:
      'Ordered the 1kg jar for my parents and they finished half in three weeks with dal-chawal and parathas.',
    verifiedPurchase: true,
  },
  {
    id: 103,
    productId: 4,
    authorName: 'Rajeshwari Iyer',
    city: 'Chennai',
    rating: 5,
    title: 'Best oil-free lemon pickle for travel',
    comment:
      'Packed two jars in my daughter’s luggage to London. No oil leak and amazing sweet-tangy balance.',
    verifiedPurchase: true,
  },
];

export const TestimonialsSection: React.FC<TestimonialsSectionProps> = ({ reviews }) => {
  const list = reviews.length > 0 ? reviews : FALLBACK_REVIEWS;
  const trackRef = useRef<HTMLDivElement>(null);

  const scrollTrack = (direction: 'prev' | 'next') => {
    const el = trackRef.current;
    if (!el) return;
    const step = Math.max(280, el.clientWidth * 0.72);
    el.scrollBy({
      left: direction === 'next' ? step : -step,
      behavior: 'smooth',
    });
  };

  return (
    <section aria-labelledby="testimonials-heading" className="bg-white py-12 border-b border-[#D8C7FA]">
      <PageContainer>
        <SectionHeading
          kicker="Verified Family Pantries"
          title="From Jaipur Dining Tables to London Suitcases"
          subtitle="Real notes from households and NRIs who stock Rana Aachar year-round."
          action={
            list.length > 2 ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => scrollTrack('prev')}
                  aria-label="Previous customer testimonials"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-[#D8C7FA] bg-[#FAF9F6] text-[#0B0A0F] hover:bg-[#F4F1EB] transition-colors cursor-pointer"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollTrack('next')}
                  aria-label="Next customer testimonials"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-[#D8C7FA] bg-[#FAF9F6] text-[#0B0A0F] hover:bg-[#F4F1EB] transition-colors cursor-pointer"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            ) : undefined
          }
        />

        <div
          ref={trackRef}
          role="region"
          aria-roledescription="carousel"
          aria-label="Verified customer testimonials"
          className="mt-7 flex snap-x snap-mandatory gap-5 overflow-x-auto pb-2 scroll-smooth"
        >
          {list.map((rev) => {
            const parsed = extractReviewerCity(rev.authorName, rev.city);
            const initials = deriveInitials(parsed.name);
            return (
              <blockquote
                key={rev.id}
                className="flex w-[86%] shrink-0 snap-start flex-col justify-between rounded-xl border border-[#D8C7FA] bg-[#FAF9F6] p-5 sm:w-[47%] lg:w-[31.8%]"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <RatingStars rating={rev.rating} size="sm" />
                    {rev.verifiedPurchase && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#6C42B8]">
                        <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Verified Purchase</span>
                      </span>
                    )}
                  </div>
                  <p className="mt-3 font-serif text-base font-semibold text-[#0B0A0F]">
                    &ldquo;{rev.title}&rdquo;
                  </p>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#4A435C]">{rev.comment}</p>
                </div>

                <footer className="mt-5 flex items-center gap-3 border-t border-[#D8C7FA] pt-3.5">
                  <div
                    aria-hidden="true"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0B0A0F] font-mono text-xs font-bold text-[#FAF9F6]"
                  >
                    {initials}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[#0B0A0F]">{parsed.name}</p>
                    <p className="truncate text-xs text-[#4A435C]">{parsed.city}</p>
                  </div>
                </footer>
              </blockquote>
            );
          })}
        </div>
      </PageContainer>
    </section>
  );
};
