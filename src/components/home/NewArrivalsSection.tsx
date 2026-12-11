import React from 'react';
import { ArrowRight } from 'lucide-react';
import type { ProductDTO } from '../../lib/catalog';
import { PageContainer, SectionHeading, Skeleton } from '../ui/index';
import { ProductCard } from '../ProductCard';

interface NewArrivalsSectionProps {
  products: ProductDTO[];
  loading: boolean;
  onNavigate: (path: string) => void;
}

export const NewArrivalsSection: React.FC<NewArrivalsSectionProps> = ({
  products,
  loading,
  onNavigate,
}) => {
  if (!loading && products.length === 0) return null;

  return (
    <section aria-labelledby="new-arrivals-heading" className="py-12">
      <PageContainer>
        <SectionHeading
          kicker="Fresh From The Barni"
          title="Seasonal New Arrivals"
          subtitle="Small-batch winter carrot medleys, Jain-friendly oil-free jars, and heirloom Pratapgarh amla."
          action={
            <button
              type="button"
              onClick={() => onNavigate('/shop?sort=newest')}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#6C42B8] hover:underline cursor-pointer"
            >
              <span>View all</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          }
        />

        <div className="mt-7 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {loading && products.length === 0
            ? [1, 2, 3, 4].map((n) => <Skeleton key={n} className="h-96 rounded-lg" />)
            : products.slice(0, 4).map((product) => (
                <ProductCard key={product.id} product={product} onNavigate={onNavigate} />
              ))}
        </div>
      </PageContainer>
    </section>
  );
};
