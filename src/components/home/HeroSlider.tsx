import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import { useReducedMotion } from 'motion/react';
import type { HomeBanner } from '../../lib/home-config';
import type { Language } from '../../lib/i18n';
import { PageContainer } from '../ui/index';

interface HeroSliderProps {
  banners: HomeBanner[];
  lang: Language;
  onNavigate: (path: string) => void;
}

const FALLBACK_BANNERS: HomeBanner[] = [
  {
    id: 1,
    kicker: 'Jaipur Heritage Kitchen · Since 1984',
    title: 'Sun-Cured in Jaipur. Ghar Jaisa Swaad.',
    titleHi: 'धूप में पका असली घर जैसा स्वाद',
    subtitle:
      'Small-batch Indian pickles handcrafted in cold-pressed mustard oil with zero preservatives.',
    subtitleHi:
      'ताज़ी कच्ची कैरी व कच्ची घानी सरसों तेल में छोटे बैच में बना पारंपरिक अचार।',
    ctaLabel: 'Shop Bestsellers',
    ctaHref: '/shop',
    secondaryCtaLabel: 'Explore Our Courtyard',
    secondaryCtaHref: '/kitchen-world',
    image: '/src/assets/images/hero_rana_aachar_1796205206534.jpg',
    mobileImage: '/src/assets/images/hero_rana_aachar_1796205206534.jpg',
    active: true,
    sortOrder: 1,
  },
];

export const HeroSlider: React.FC<HeroSliderProps> = ({ banners, lang, onNavigate }) => {
  const slides = banners.length > 0 ? banners : FALLBACK_BANNERS;
  const reduceMotion = useReducedMotion();

  const [activeIdx, setActiveIdx] = useState(0);
  const [userPaused, setUserPaused] = useState(false);
  const [hoverPaused, setHoverPaused] = useState(false);
  const [focusPaused, setFocusPaused] = useState(false);
  const [imgErrors, setImgErrors] = useState<Record<number, boolean>>({});
  const touchStartX = useRef<number | null>(null);

  const safeIdx = activeIdx >= slides.length ? 0 : activeIdx;
  const current = slides[safeIdx];

  const goNext = useCallback(() => {
    setActiveIdx((prev) => (prev + 1) % slides.length);
  }, [slides.length]);

  const goPrev = useCallback(() => {
    setActiveIdx((prev) => (prev - 1 + slides.length) % slides.length);
  }, [slides.length]);

  const isAutoplayActive =
    slides.length > 1 && !reduceMotion && !userPaused && !hoverPaused && !focusPaused;

  useEffect(() => {
    if (!isAutoplayActive) return;
    const timer = window.setInterval(goNext, 5500);
    return () => window.clearInterval(timer);
  }, [isAutoplayActive, goNext]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      goNext();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      goPrev();
    }
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
    const deltaX = endX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(deltaX) >= 44) {
      if (deltaX < 0) goNext();
      else goPrev();
    }
  };

  const headline =
    lang === 'hi' && current.titleHi ? current.titleHi : current.title;
  const subheadline =
    lang === 'hi' && current.subtitleHi ? current.subtitleHi : current.subtitle;

  return (
    <section
      role="region"
      aria-roledescription="carousel"
      aria-label="Featured seasonal pickle collections"
      onMouseEnter={() => setHoverPaused(true)}
      onMouseLeave={() => setHoverPaused(false)}
      onFocus={() => setFocusPaused(true)}
      onBlur={() => setFocusPaused(false)}
      onKeyDown={handleKeyDown}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className="border-b border-[#D8C7FA] bg-gradient-to-br from-[#FAF9F6] via-[#FFFFFF] to-[#F4F1EB]"
    >
      <PageContainer className="py-8 md:py-12">
        <div className="grid items-center gap-8 lg:grid-cols-12 lg:gap-12">
          {/* Copy Column */}
          <div className="space-y-5 lg:col-span-6">
            <div className="flex items-center justify-between gap-2">
              <p className="font-mono text-xs font-semibold uppercase tracking-wider text-[#6C42B8]">
                {current.kicker || 'Jaipur Heritage Kitchen · Since 1984'}
              </p>
              {slides.length > 1 && (
                <span className="font-mono text-xs text-[#4A435C] tabular-nums">
                  {String(safeIdx + 1).padStart(2, '0')} / {String(slides.length).padStart(2, '0')}
                </span>
              )}
            </div>

            <div aria-live={isAutoplayActive ? 'off' : 'polite'}>
              <h1 className="font-serif text-3xl font-bold leading-[1.08] tracking-tight text-[#0B0A0F] sm:text-5xl lg:text-[3.25rem]">
                {headline}
              </h1>
              <p className="mt-4 max-w-xl text-base leading-relaxed text-[#4A435C] sm:text-lg">
                {subheadline}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onNavigate(current.ctaHref)}
                className="inline-flex h-12 items-center gap-2 rounded-md border border-[#0B0A0F]/20 bg-[#D4BFFF] px-6 text-sm font-bold text-[#0B0A0F] shadow-xs hover:bg-[#C2A4FF] transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>{current.ctaLabel}</span>
                <ArrowRight className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() =>
                  onNavigate(current.secondaryCtaHref || '/kitchen-world')
                }
                className="inline-flex h-12 items-center gap-2 rounded-md border border-[#0B0A0F] bg-white px-5 text-sm font-semibold text-[#0B0A0F] hover:bg-[#0B0A0F] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>{current.secondaryCtaLabel || 'Explore Our Courtyard'}</span>
              </button>
            </div>

            {/* Carousel Controls + Proof Row */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#D8C7FA] pt-4">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#4A435C] tabular-nums">
                <span>4.9/5 Rating (1,200+ Families)</span>
                <span aria-hidden="true">·</span>
                <span>Zero Preservatives</span>
                <span aria-hidden="true">·</span>
                <span>NRI Travel Sealed</span>
              </div>

              {slides.length > 1 && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setUserPaused((p) => !p)}
                    aria-pressed={userPaused}
                    aria-label={userPaused ? 'Play hero slides' : 'Pause hero slides'}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-[#D8C7FA] bg-white text-[#0B0A0F] hover:bg-[#FAF9F6] transition-colors cursor-pointer"
                  >
                    {userPaused ? (
                      <Play className="h-3.5 w-3.5" />
                    ) : (
                      <Pause className="h-3.5 w-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={goPrev}
                    aria-label="Previous hero slide"
                    className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-[#D8C7FA] bg-white text-[#0B0A0F] hover:bg-[#FAF9F6] transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={goNext}
                    aria-label="Next hero slide"
                    className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-[#D8C7FA] bg-white text-[#0B0A0F] hover:bg-[#FAF9F6] transition-colors cursor-pointer"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Art-Directed Image Frame (Fixed aspect to prevent CLS) */}
          <div className="lg:col-span-6">
            <div className="relative aspect-[16/10] w-full overflow-hidden rounded-xl border border-[#D8C7FA] bg-[#EAE5DC] shadow-sm">
              {slides.map((slide, idx) => {
                const isActive = idx === safeIdx;
                const hasError = imgErrors[slide.id];
                return (
                  <div
                    key={slide.id}
                    aria-hidden={!isActive}
                    className={`absolute inset-0 transition-opacity duration-500 ${
                      isActive ? 'opacity-100 z-10' : 'opacity-0 pointer-events-none z-0'
                    }`}
                  >
                    {!hasError ? (
                      <picture className="block h-full w-full">
                        <source
                          media="(max-width: 767px)"
                          srcSet={slide.mobileImage || slide.image}
                        />
                        <img
                          src={slide.image}
                          alt={slide.title}
                          loading={idx === 0 ? 'eager' : 'lazy'}
                          fetchPriority={idx === 0 ? 'high' : 'auto'}
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setImgErrors((prev) => ({ ...prev, [slide.id]: true }))
                          }
                          className="h-full w-full object-cover"
                        />
                      </picture>
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#F4F1EB] to-[#E6E0D6] p-6 text-center">
                        <p className="font-serif text-2xl font-bold text-[#0B0A0F]">
                          {slide.title}
                        </p>
                        <p className="mt-2 max-w-sm text-sm text-[#4A435C]">{slide.subtitle}</p>
                      </div>
                    )}
                  </div>
                );
              })}

              {/* Slide Dot Indicators */}
              {slides.length > 1 && (
                <div
                  className="absolute bottom-3 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 rounded-md bg-black/45 px-3 py-1.5 backdrop-blur-xs"
                  role="tablist"
                  aria-label="Choose hero slide"
                >
                  {slides.map((slide, idx) => {
                    const active = idx === safeIdx;
                    return (
                      <button
                        key={slide.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        aria-label={`Go to slide ${idx + 1}: ${slide.title}`}
                        onClick={() => setActiveIdx(idx)}
                        className={`h-2 rounded-full transition-all cursor-pointer ${
                          active
                            ? 'w-6 bg-[#FAF9F6]'
                            : 'w-2 bg-[#FAF9F6]/55 hover:bg-[#FAF9F6]/85'
                        }`}
                      />
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </PageContainer>
    </section>
  );
};
