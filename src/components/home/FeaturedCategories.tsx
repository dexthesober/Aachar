import React, { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import type { HomeCategory } from '../../lib/home-config';
import type { Language } from '../../lib/i18n';
import { t } from '../../lib/i18n';
import { PageContainer, SectionHeading, Skeleton } from '../ui/index';

interface FeaturedCategoriesProps {
  categories: HomeCategory[];
  loading?: boolean;
  lang: Language;
  onNavigate: (path: string) => void;
}

export const FeaturedCategories: React.FC<FeaturedCategoriesProps> = ({
  categories,
  loading = false,
  lang,
  onNavigate,
}) => {
  const [imgErrors, setImgErrors] = useState<Record<number, boolean>>({});

  if (!loading && categories.length === 0) return null;

  return (
    <section aria-labelledby="categories-heading" className="py-12">
      <PageContainer>
        <SectionHeading
          kicker="Curated By Tradition"
          title="Explore Our Pickle Pantry"
          subtitle="From sun-matured Rajasthani kacchi kairi and rare ker sangri to zero-oil digestive lemon pickles."
          action={
            <a
              href="/shop"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/shop');
              }}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#6C42B8] hover:underline"
            >
              <span>{t(lang, 'viewAll')}</span>
              <ArrowRight className="h-4 w-4" />
            </a>
          }
        />

        {loading && categories.length === 0 ? (
          <div className="mt-7 grid grid-cols-2 gap-4 sm:grid-cols-4">
            {[1, 2, 3, 4].map((n) => (
              <Skeleton key={n} className="h-44 rounded-lg" />
            ))}
          </div>
        ) : (
          <div className="mt-7 flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2 sm:grid sm:grid-cols-4 sm:overflow-visible sm:pb-0">
          {categories.map((cat) => {
            const count = cat.productCount ?? 0;
            const title = lang === 'hi' ? cat.nameHi : cat.name;
            return (
              <a
                key={cat.id}
                href={`/shop?category=${cat.slug}`}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate(`/shop?category=${cat.slug}`);
                }}
                className="group w-44 shrink-0 snap-start overflow-hidden rounded-lg border border-[#D8C7FA] bg-white text-left transition-all hover:-translate-y-0.5 hover:shadow-md sm:w-auto"
              >
                <div className="aspect-[4/3] w-full overflow-hidden bg-[#F4F1EB]">
                  {!imgErrors[cat.id] && cat.image ? (
                    <img
                      src={cat.image}
                      alt={cat.name}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setImgErrors((prev) => ({ ...prev, [cat.id]: true }))
                      }
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#F4F1EB] to-[#EAE5DC] p-3 text-center">
                      <span className="font-serif text-sm font-semibold text-[#0B0A0F]">
                        {title}
                      </span>
                    </div>
                  )}
                </div>
                <div className="p-3.5">
                  <p className="font-serif text-sm font-semibold text-[#0B0A0F] group-hover:text-[#6C42B8] transition-colors">
                    {title}
                  </p>
                  <p className="mt-1 font-mono text-xs text-[#4A435C] tabular-nums">
                    {count === 1 ? '1 Variety' : `${count} Varieties`}
                  </p>
                </div>
              </a>
            );
          })}
          </div>
        )}
      </PageContainer>
    </section>
  );
};
