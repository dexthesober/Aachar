import React, { useEffect, useState } from 'react';
import { ArrowRight, ChevronDown } from 'lucide-react';
import { HOME_FAQ_ITEMS } from '../../lib/home-config';
import { PageContainer, SectionHeading } from '../ui/index';

interface FaqTeaserSectionProps {
  onNavigate: (path: string) => void;
}

export const FaqTeaserSection: React.FC<FaqTeaserSectionProps> = ({ onNavigate }) => {
  const [openIdx, setOpenIdx] = useState<number | null>(0);

  useEffect(() => {
    const scriptId = 'rana-home-faq-jsonld';
    let scriptEl = document.getElementById(scriptId) as HTMLScriptElement | null;
    if (!scriptEl) {
      scriptEl = document.createElement('script');
      scriptEl.id = scriptId;
      scriptEl.type = 'application/ld+json';
      document.head.appendChild(scriptEl);
    }
    scriptEl.textContent = JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: HOME_FAQ_ITEMS.map((item) => ({
        '@type': 'Question',
        name: item.q,
        acceptedAnswer: {
          '@type': 'Answer',
          text: item.a,
        },
      })),
    });

    return () => {
      document.getElementById(scriptId)?.remove();
    };
  }, []);

  return (
    <section
      aria-labelledby="faq-teaser-heading"
      className="border-t border-[#D8C7FA] bg-white py-12"
    >
      <PageContainer>
        <div className="grid gap-10 lg:grid-cols-12">
          <div className="lg:col-span-5 space-y-4">
            <SectionHeading
              kicker="Kitchen Answers"
              title="Frequently Asked Questions"
              subtitle="Everything households ask about oil purity, sun-curing, COD, shelf life, and NRI baggage packing."
            />
            <button
              type="button"
              onClick={() => onNavigate('/faq')}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#6C42B8] hover:underline cursor-pointer"
            >
              <span>View all FAQs</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          <div className="lg:col-span-7">
            <div className="divide-y divide-[#D8C7FA] rounded-xl border border-[#D8C7FA] bg-[#FAF9F6]">
              {HOME_FAQ_ITEMS.map((item, idx) => {
                const isOpen = openIdx === idx;
                const buttonId = `home-faq-trigger-${idx}`;
                const panelId = `home-faq-panel-${idx}`;
                return (
                  <div key={item.q} className="px-5 py-4">
                    <button
                      id={buttonId}
                      type="button"
                      aria-expanded={isOpen}
                      aria-controls={panelId}
                      onClick={() => setOpenIdx(isOpen ? null : idx)}
                      className="flex w-full items-center justify-between gap-4 text-left text-sm font-semibold text-[#0B0A0F] hover:text-[#6C42B8] transition-colors cursor-pointer"
                    >
                      <span>{item.q}</span>
                      <ChevronDown
                        className={`h-4 w-4 shrink-0 text-[#4A435C] transition-transform duration-200 ${
                          isOpen ? 'rotate-180 text-[#6C42B8]' : ''
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                    {isOpen && (
                      <div
                        id={panelId}
                        role="region"
                        aria-labelledby={buttonId}
                        className="mt-2.5 text-sm leading-relaxed text-[#4A435C]"
                      >
                        {item.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </PageContainer>
    </section>
  );
};
