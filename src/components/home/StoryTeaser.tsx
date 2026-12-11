import React from 'react';
import { ArrowRight } from 'lucide-react';
import type { Language } from '../../lib/i18n';
import { t } from '../../lib/i18n';
import { ScrollReveal } from '../shared/MotionPrimitives';
import { Button, PageContainer } from '../ui/index';

interface StoryTeaserProps {
  lang: Language;
  onNavigate: (path: string) => void;
}

export const StoryTeaser: React.FC<StoryTeaserProps> = ({ lang, onNavigate }) => (
  <section
    aria-labelledby="story-teaser-heading"
    className="border-y border-[#D8C7FA] bg-[#F4F1EB]/70 py-14"
  >
    <PageContainer>
      <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
        {/* Image Collage */}
        <ScrollReveal className="lg:col-span-6">
          <div className="grid grid-cols-12 gap-4 items-stretch">
            <div className="col-span-7 overflow-hidden rounded-xl border border-[#D8C7FA] bg-white shadow-sm">
              <img
                src="/src/assets/images/story_sun_curing_1796205210420.jpg"
                alt="Sun-curing ceramic pickle barnis draped in cotton muslin in Jaipur courtyard"
                loading="lazy"
                referrerPolicy="no-referrer"
                className="h-full min-h-[240px] w-full object-cover"
              />
            </div>
            <div className="col-span-5 flex flex-col gap-4">
              <div className="flex-1 overflow-hidden rounded-xl border border-[#D8C7FA] bg-white shadow-sm">
                <img
                  src="/src/assets/images/product_mango_achar_1796205207440.jpg"
                  alt="Freshly hand-cut Ramkela mangoes mixed with kacchi ghani mustard oil and fenugreek"
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="rounded-xl border border-[#D8C7FA] bg-white p-4">
                <p className="font-mono text-xs font-semibold text-[#6C42B8]">SINCE 1984</p>
                <p className="mt-1 font-serif text-sm font-semibold text-[#0B0A0F]">
                  Savitri Devi Rana&apos;s Jaipur Courtyard Recipe
                </p>
              </div>
            </div>
          </div>
        </ScrollReveal>

        {/* Narrative Column */}
        <ScrollReveal delay={0.08} className="space-y-5 lg:col-span-6">
          <p className="font-mono text-xs font-semibold uppercase tracking-wider text-[#6C42B8]">
            Our Heritage Craft
          </p>
          <h2
            id="story-teaser-heading"
            className="font-serif text-3xl font-bold leading-tight text-[#0B0A0F] sm:text-4xl"
          >
            {t(lang, 'storyTitle')}
          </h2>
          <div className="motif-divider w-32" />
          <p className="text-base leading-relaxed text-[#4A435C]">{t(lang, 'storySub')}</p>
          <p className="text-sm leading-relaxed text-[#4A435C]">
            Every summer, baskets of tart Ramkela mangoes and Pushkar chillies are washed in
            filtered water, wiped dry by hand on unbleached cotton dhotis, and rested in clay
            barnis until cold-pressed mustard oil and freshly pounded spices meld into pure
            ghar jaisa swaad.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Button
              variant="secondary"
              size="lg"
              onClick={() => onNavigate('/about')}
            >
              <span>Read our story</span>
              <ArrowRight className="h-4 w-4" />
            </Button>
            <Button
              variant="outline"
              size="lg"
              onClick={() => onNavigate('/kitchen-world')}
            >
              <span>Tour 3D Courtyard</span>
            </Button>
          </div>
        </ScrollReveal>
      </div>
    </PageContainer>
  </section>
);
