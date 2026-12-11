import React, { useMemo, useState } from 'react';
import { ChevronDown, Search } from 'lucide-react';

export interface FaqCategoryDTO {
  id: number;
  slug: string;
  name: string;
  description: string;
  sortOrder: number;
}

export interface FaqItemDTO {
  id: number;
  categoryId: number;
  categorySlug: string;
  question: string;
  answer: string;
  sortOrder: number;
}

interface FaqAccordionProps {
  categories: FaqCategoryDTO[];
  items: FaqItemDTO[];
}

export const FaqAccordion: React.FC<FaqAccordionProps> = ({ categories, items }) => {
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [openId, setOpenId] = useState<number | null>(items[0]?.id ?? null);

  const filtered = useMemo(() => {
    const cleanQ = query.trim().toLowerCase();
    return items.filter((item) => {
      if (selectedCategory !== 'all' && item.categorySlug !== selectedCategory) {
        return false;
      }
      if (cleanQ) {
        const hay = `${item.question} ${item.answer}`.toLowerCase();
        if (!hay.includes(cleanQ)) return false;
      }
      return true;
    });
  }, [items, selectedCategory, query]);

  const catNameBySlug = useMemo(
    () => Object.fromEntries(categories.map((c) => [c.slug, c.name])),
    [categories]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <label htmlFor="faq-search-input" className="sr-only">
            Search Frequently Asked Questions
          </label>
          <Search
            className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-[#6D6482]"
            aria-hidden="true"
          />
          <input
            id="faq-search-input"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search sun-curing, NRI travel, COD, GST invoice..."
            className="h-11 w-full rounded-md border border-[#D8C7FA] bg-white pl-9 pr-3 text-sm text-[#0B0A0F] placeholder:text-[#6D6482]"
          />
        </div>
        <p className="font-mono text-xs text-[#4A435C] tabular-nums">
          Showing {filtered.length} of {items.length} answers
        </p>
      </div>

      {/* Category Filter Tabs */}
      <div
        className="glass-tablist flex w-full overflow-x-auto no-scrollbar gap-1.5 rounded-xl border border-[#D8C7FA]/70 p-1.5 sm:flex-wrap"
        role="tablist"
        aria-label="FAQ categories"
      >
        <button
          type="button"
          role="tab"
          aria-selected={selectedCategory === 'all'}
          onClick={() => setSelectedCategory('all')}
          className={`min-h-10 shrink-0 rounded-lg px-3.5 text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
            selectedCategory === 'all'
              ? 'glass-tab-active border border-white/85 text-[#6C42B8]'
              : 'border border-transparent text-[#4A435C] hover:bg-white/45 hover:text-[#0B0A0F]'
          }`}
        >
          All Topics ({items.length})
        </button>
        {categories.map((cat) => {
          const countForCat = items.filter((i) => i.categorySlug === cat.slug).length;
          return (
            <button
              key={cat.slug}
              type="button"
              role="tab"
              aria-selected={selectedCategory === cat.slug}
              onClick={() => setSelectedCategory(cat.slug)}
              className={`min-h-10 shrink-0 rounded-lg px-3.5 text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                selectedCategory === cat.slug
                  ? 'glass-tab-active border border-white/85 text-[#6C42B8]'
                  : 'border border-transparent text-[#4A435C] hover:bg-white/45 hover:text-[#0B0A0F]'
              }`}
            >
              {cat.name} ({countForCat})
            </button>
          );
        })}
      </div>

      {/* Accordion Items */}
      {filtered.length === 0 ? (
        <div className="rounded-lg border border-[#D8C7FA] bg-white p-8 text-center">
          <p className="font-serif text-lg font-semibold text-[#0B0A0F]">
            No matching answers found
          </p>
          <p className="mt-1 text-sm text-[#4A435C]">
            Try clearing your search or WhatsApp our Jaipur team directly at +91 98290 44112.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[#D8C7FA] overflow-hidden rounded-lg border border-[#D8C7FA] bg-white">
          {filtered.map((item) => {
            const isOpen = openId === item.id;
            return (
              <div key={item.id}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenId(isOpen ? null : item.id)}
                  className="flex min-h-14 w-full items-center justify-between gap-4 px-5 py-4 text-left transition-colors hover:bg-[#FAF9F6]"
                >
                  <div className="space-y-0.5">
                    <p className="font-mono text-[10px] uppercase tracking-wider text-[#6C42B8]">
                      {catNameBySlug[item.categorySlug] || item.categorySlug}
                    </p>
                    <p className="font-medium text-sm text-[#0B0A0F] sm:text-[15px]">
                      {item.question}
                    </p>
                  </div>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-[#4A435C] transition-transform ${
                      isOpen ? 'rotate-180 text-[#6C42B8]' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>
                {isOpen && (
                  <div className="border-t border-[#F4F1EB] bg-[#FAF9F6]/60 px-5 py-4 text-sm leading-relaxed text-[#252130]">
                    {item.answer}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
