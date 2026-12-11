import React from 'react';
import { ArrowRight, Gift, Plane } from 'lucide-react';
import type { ProductDTO } from '../../lib/catalog';
import type { Language } from '../../lib/i18n';
import { t } from '../../lib/i18n';
import { PageContainer, SectionHeading } from '../ui/index';
import { ProductCard } from '../ProductCard';

interface CombosSectionProps {
  combos: ProductDTO[];
  lang: Language;
  onNavigate: (path: string) => void;
}

export const CombosSection: React.FC<CombosSectionProps> = ({
  combos,
  lang,
  onNavigate,
}) => {
  if (combos.length === 0) return null;

  return (
    <section
      aria-labelledby="combos-heading"
      className="border-t border-[#D8C7FA] bg-[#F4F1EB]/45 py-12"
    >
      <PageContainer>
        <SectionHeading
          kicker="Curated Value Boxes"
          title={t(lang, 'combosTitle')}
          subtitle={t(lang, 'combosSub')}
          action={
            <button
              type="button"
              onClick={() => onNavigate('/shop?category=gift-hampers')}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#6C42B8] hover:underline cursor-pointer"
            >
              <span>Shop All Gift Boxes</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          }
        />

        {/* Highlight Banner for Gifting & NRI Flights */}
        <div className="mt-6 flex flex-col justify-between gap-4 rounded-xl border border-[#D8C7FA] bg-white p-5 sm:flex-row sm:items-center">
          <div className="flex flex-wrap items-center gap-6 text-xs text-[#4A435C]">
            <div className="flex items-center gap-2.5">
              <Gift className="h-5 w-5 shrink-0 text-[#6C42B8]" aria-hidden="true" />
              <div>
                <p className="font-semibold text-[#0B0A0F]">
                  Complimentary Handwritten Gift Message
                </p>
                <p>Add your personal note directly at checkout inside cotton gift boxes.</p>
              </div>
            </div>
            <div className="flex items-center gap-2.5">
              <Plane className="h-5 w-5 shrink-0 text-[#6C42B8]" aria-hidden="true" />
              <div>
                <p className="font-semibold text-[#0B0A0F]">Flight-Checked Leak Sealing</p>
                <p>Double induction-foiled lids built for international luggage.</p>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('/wholesale')}
            className="shrink-0 rounded-md border border-[#0B0A0F] px-4 py-2 text-xs font-semibold text-[#0B0A0F] hover:bg-[#0B0A0F] hover:text-[#FAF9F6] transition-colors cursor-pointer whitespace-nowrap"
          >
            Corporate & Wedding Orders
          </button>
        </div>

        {/* 3 Combo Cards with "Save ₹X" Tag */}
        <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {combos.slice(0, 3).map((combo) => (
            <ProductCard
              key={combo.id}
              product={combo}
              onNavigate={onNavigate}
              showComboSavings
            />
          ))}
        </div>
      </PageContainer>
    </section>
  );
};
