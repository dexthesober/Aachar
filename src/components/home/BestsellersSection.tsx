import React from 'react';
import { ArrowRight } from 'lucide-react';
import type { ProductDTO } from '../../lib/catalog';
import type { Language } from '../../lib/i18n';
import { t } from '../../lib/i18n';
import { PageContainer, SectionHeading, Skeleton } from '../ui/index';
import { ProductCarousel } from './ProductCarousel';

interface BestsellersSectionProps {
  products: ProductDTO[];
  loading: boolean;
  lang: Language;
  onNavigate: (path: string) => void;
}

export const BestsellersSection: React.FC<BestsellersSectionProps> = ({
  products,
  loading,
  lang,
  onNavigate,
}) => (
  <section aria-labelledby="bestsellers-heading" className="py-10">
    <PageContainer>
      <SectionHeading
        kicker="Most Reordered Jars"
        title={t(lang, 'bestsellersTitle')}
        subtitle={t(lang, 'bestsellersSub')}
        action={
          <button
            type="button"
            onClick={() => onNavigate('/shop?sort=bestsellers')}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#6C42B8] hover:underline cursor-pointer"
          >
            <span>Shop All Bestsellers</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        }
      />

      <div className="mt-6">
        {loading && products.length === 0 ? (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4].map((n) => (
              <Skeleton key={n} className="h-96 rounded-lg" />
            ))}
          </div>
        ) : (
          <ProductCarousel
            products={products}
            onNavigate={onNavigate}
            ariaLabel="Bestselling homemade pickles"
          />
        )}
      </div>
    </PageContainer>
  </section>
);
