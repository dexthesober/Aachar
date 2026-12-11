import React, { useEffect, useState } from 'react';
import { ArrowRight, Search } from 'lucide-react';
import { siteConfig } from '../config/site';
import { MEGA_MENU_CATEGORIES } from '../config/navigation';
import { buildShopUrl } from '../lib/search';
import { applyDocumentSeo } from '../lib/seo';

interface NotFoundPageProps {
  onNavigate: (path: string) => void;
}

export const NotFoundPage: React.FC<NotFoundPageProps> = ({ onNavigate }) => {
  const [query, setQuery] = useState('');

  useEffect(() => {
    return applyDocumentSeo({
      title: '404 · Page Not Found | Rana Aachar',
      description: 'The requested page could not be found in our Jaipur pickle pantry.',
      canonicalUrl: `${siteConfig.url}/404`,
      robots: 'noindex, nofollow',
    });
  }, []);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    onNavigate(buildShopUrl({ search: query.trim() }));
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-16 text-center sm:px-6">
      <p className="font-mono text-xs font-semibold uppercase tracking-wider text-[#6C42B8]">
        404 · Pantry Shelf Not Found
      </p>
      <h1 className="mt-2 font-serif text-3xl font-bold text-[#0B0A0F] sm:text-4xl">
        This Barni Shelf Is Empty
      </h1>
      <p className="mx-auto mt-2 max-w-lg text-sm text-[#4A435C]">
        We could not find that page in our Jaipur kitchen pantry. Search for a pickle flavor or
        jump straight into one of our seasonal categories below.
      </p>

      <form
        onSubmit={handleSearch}
        className="mx-auto mt-6 flex max-w-md items-center gap-2 rounded-lg border border-[#D8C7FA] bg-white p-1.5 shadow-xs"
      >
        <Search className="ml-2 h-4 w-4 shrink-0 text-[#6D6482]" aria-hidden="true" />
        <label htmlFor="notfound-search" className="sr-only">
          Search homemade pickles
        </label>
        <input
          id="notfound-search"
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search mango, lahsun, amla, gift pack..."
          className="h-9 flex-1 bg-transparent px-2 text-sm text-[#0B0A0F] focus:outline-none"
        />
        <button
          type="submit"
          className="h-9 rounded-md bg-[#6C42B8] px-4 text-xs font-semibold text-[#FAF9F6] hover:bg-[#55309A]"
        >
          Search
        </button>
      </form>

      <div className="mt-8 grid gap-3 text-left sm:grid-cols-3">
        {MEGA_MENU_CATEGORIES.slice(0, 3).map((cat) => (
          <a
            key={cat.slug}
            href={cat.path}
            onClick={(e) => {
              e.preventDefault();
              onNavigate(cat.path);
            }}
            className="group rounded-lg border border-[#D8C7FA] bg-white p-4 transition-colors hover:border-[#6C42B8]"
          >
            <p className="font-serif text-sm font-bold text-[#0B0A0F] group-hover:text-[#6C42B8]">
              {cat.name}
            </p>
            <p className="mt-1 text-xs text-[#4A435C] line-clamp-2">{cat.description}</p>
            <span className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-[#6C42B8]">
              Explore <ArrowRight className="h-3 w-3" />
            </span>
          </a>
        ))}
      </div>

      <div className="mt-8 flex justify-center gap-3">
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="rounded-md bg-[#0B0A0F] px-5 py-2.5 text-sm font-semibold text-[#FAF9F6] hover:bg-[#272335]"
        >
          Go Home
        </button>
        <button
          type="button"
          onClick={() => onNavigate('/shop')}
          className="rounded-md border border-[#D8C7FA] bg-white px-5 py-2.5 text-sm font-semibold text-[#0B0A0F] hover:bg-[#F4F1EB]"
        >
          Shop All Pickles
        </button>
      </div>
    </div>
  );
};
