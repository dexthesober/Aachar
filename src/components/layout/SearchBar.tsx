import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Clock, Search, X } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { formatINR } from '../../lib/pricing';
import { t } from '../../lib/i18n';
import type { SearchProductHit } from '../../lib/search';
import { useClickOutside } from '../../hooks/useClickOutside';
import { useStore } from '../../store/useStore';
import type { HomeCategory } from '../../pages/HomePage';

interface SearchBarProps {
  onNavigate: (path: string) => void;
}

type HighlightTarget =
  | { kind: 'recent'; value: string }
  | { kind: 'category'; item: HomeCategory }
  | { kind: 'product'; item: SearchProductHit };

export const SearchBar: React.FC<SearchBarProps> = ({ onNavigate }) => {
  const { lang, recentSearches, addRecentSearch, clearRecentSearches } = useStore();
  const [expanded, setExpanded] = useState(false);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [categories, setCategories] = useState<HomeCategory[]>([]);
  const [products, setProducts] = useState<SearchProductHit[]>([]);
  const [activeIdx, setActiveIdx] = useState(-1);

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const reduceMotion = useReducedMotion();

  useClickOutside(containerRef, () => setExpanded(false), expanded);

  useEffect(() => {
    if (!expanded) return;
    let active = true;
    const handle = window.setTimeout(() => {
      setLoading(true);
      fetch(`/api/search/suggest?q=${encodeURIComponent(query.trim())}&limit=5`)
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error('Search failed'))))
        .then((data) => {
          if (!active) return;
          setCategories(data.categories ?? []);
          setProducts(data.products ?? []);
          setActiveIdx(-1);
        })
        .catch(() => {
          if (active) {
            setCategories([]);
            setProducts([]);
          }
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 220);

    return () => {
      active = false;
      window.clearTimeout(handle);
    };
  }, [query, expanded]);

  const navigableItems: HighlightTarget[] = [
    ...(!query.trim()
      ? recentSearches.slice(0, 3).map((value) => ({ kind: 'recent' as const, value }))
      : []),
    ...categories.slice(0, 3).map((item) => ({ kind: 'category' as const, item })),
    ...products.slice(0, 5).map((item) => ({ kind: 'product' as const, item })),
  ];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = query.trim();
    if (clean) addRecentSearch(clean);
    setExpanded(false);
    onNavigate(clean ? `/search?q=${encodeURIComponent(clean)}` : '/search');
  };

  const activateTarget = (target: HighlightTarget) => {
    if (target.kind === 'recent') {
      addRecentSearch(target.value);
      setExpanded(false);
      onNavigate(`/search?q=${encodeURIComponent(target.value)}`);
    } else if (target.kind === 'category') {
      setExpanded(false);
      onNavigate(
        target.item.slug === 'gift-hampers'
          ? '/shop/combos'
          : `/shop/${encodeURIComponent(target.item.slug)}`
      );
    } else {
      addRecentSearch(target.item.name);
      setExpanded(false);
      onNavigate(`/product/${target.item.slug}`);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      setExpanded(false);
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (navigableItems.length > 0) {
        setActiveIdx((prev) => (prev + 1) % navigableItems.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (navigableItems.length > 0) {
        setActiveIdx((prev) => (prev <= 0 ? navigableItems.length - 1 : prev - 1));
      }
    } else if (e.key === 'Enter' && activeIdx >= 0 && navigableItems[activeIdx]) {
      e.preventDefault();
      activateTarget(navigableItems[activeIdx]);
    }
  };

  let runningIndex = -1;

  return (
    <div ref={containerRef} className="relative hidden md:block">
      {!expanded ? (
        <button
          type="button"
          onClick={() => {
            setExpanded(true);
            window.setTimeout(() => inputRef.current?.focus(), 40);
          }}
          aria-label="Open product search"
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/60 bg-white/55 text-[#0B0A0F] backdrop-blur-md transition-colors hover:bg-white/85"
        >
          <Search className="h-4.5 w-4.5" />
        </button>
      ) : (
        <form
          onSubmit={handleSubmit}
          role="search"
          aria-label="Search Rana Aachar pickles"
          className="flex h-9 w-56 items-center rounded-lg border border-white/75 bg-white/75 px-2.5 shadow-xs backdrop-blur-md lg:w-72"
        >
          <Search className="h-4 w-4 shrink-0 text-[#6D6482]" aria-hidden="true" />
          <label htmlFor="header-desktop-search" className="sr-only">
            Search pickles
          </label>
          <input
            id="header-desktop-search"
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={t(lang, 'searchPlaceholder')}
            aria-autocomplete="list"
            aria-expanded={expanded}
            className="w-full bg-transparent px-2 text-xs text-[#0B0A0F] focus:outline-none"
          />
          <button
            type="button"
            onClick={() => {
              if (query) setQuery('');
              else setExpanded(false);
            }}
            aria-label={query ? 'Clear search text' : 'Close search bar'}
            className="text-[#6D6482] hover:text-[#0B0A0F]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </form>
      )}

      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={reduceMotion ? false : { opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 4 }}
            transition={{ duration: 0.14 }}
            className="glass-popover absolute right-0 top-full z-50 mt-2 w-80 overflow-hidden rounded-xl border border-[#D8C7FA] sm:w-96"
          >
            <div className="max-h-[70vh] overflow-y-auto p-3.5">
              {/* Recent searches */}
              {!query.trim() && recentSearches.length > 0 && (
                <div className="mb-3 border-b border-[#D8C7FA] pb-3">
                  <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[#4A435C]">
                    <span>Recent Searches</span>
                    <button
                      type="button"
                      onClick={clearRecentSearches}
                      className="text-[10px] font-medium text-[#6C42B8] hover:underline"
                    >
                      Clear
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {recentSearches.slice(0, 3).map((term) => {
                      runningIndex++;
                      const isActive = activeIdx === runningIndex;
                      return (
                        <button
                          key={term}
                          type="button"
                          onClick={() => activateTarget({ kind: 'recent', value: term })}
                          className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-xs ${
                            isActive
                              ? 'border-[#6C42B8] bg-[#F4F1EB] text-[#0B0A0F]'
                              : 'border-[#D8C7FA] bg-white text-[#4A435C] hover:text-[#0B0A0F]'
                          }`}
                        >
                          <Clock className="h-3 w-3" />
                          <span>{term}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Categories */}
              {categories.length > 0 && (
                <div className="mb-3">
                  <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#4A435C]">
                    Categories
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {categories.slice(0, 3).map((cat) => {
                      runningIndex++;
                      const isActive = activeIdx === runningIndex;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => activateTarget({ kind: 'category', item: cat })}
                          className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                            isActive
                              ? 'bg-[#6C42B8] text-[#FAF9F6]'
                              : 'bg-[#F4F1EB] text-[#0B0A0F] hover:bg-[#D8C7FA]'
                          }`}
                        >
                          {lang === 'hi' ? cat.nameHi : cat.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Products */}
              <div>
                <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#4A435C]">
                  {loading ? 'Searching kitchen shelves...' : query.trim() ? 'Matching Jars' : 'Popular Pickles'}
                </p>

                {!loading && products.length === 0 ? (
                  <div className="py-5 text-center">
                    <p className="text-xs text-[#4A435C]">
                      No pickles matched “{query}”. Try mango, lahsun, or amla.
                    </p>
                  </div>
                ) : (
                  <ul className="divide-y divide-[#D8C7FA]/60">
                    {products.slice(0, 5).map((item) => {
                      runningIndex++;
                      const isActive = activeIdx === runningIndex;
                      return (
                        <li key={item.id}>
                          <button
                            type="button"
                            onClick={() => activateTarget({ kind: 'product', item })}
                            className={`flex w-full items-center justify-between gap-2.5 rounded-md px-2 py-2 text-left transition-colors ${
                              isActive ? 'bg-[#F4F1EB]' : 'hover:bg-white'
                            }`}
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <img
                                src={item.image}
                                alt={item.name}
                                referrerPolicy="no-referrer"
                                className="h-10 w-10 shrink-0 rounded object-cover bg-[#F4F1EB]"
                              />
                              <div className="min-w-0">
                                <p className="truncate font-serif text-xs font-semibold text-[#0B0A0F]">
                                  {lang === 'hi' ? item.nameHi : item.name}
                                </p>
                                <p className="truncate text-[11px] text-[#4A435C]">
                                  {item.categoryName}
                                </p>
                              </div>
                            </div>
                            <span className="shrink-0 font-mono text-xs font-semibold text-[#0B0A0F] tabular-nums">
                              {formatINR(item.startingPrice)}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              {query.trim() && (
                <button
                  type="button"
                  onClick={() => {
                    addRecentSearch(query.trim());
                    setExpanded(false);
                    onNavigate(`/search?q=${encodeURIComponent(query.trim())}`);
                  }}
                  className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-md bg-[#0B0A0F] py-2 text-xs font-semibold text-[#FAF9F6] hover:bg-[#272335]"
                >
                  <span>See all results for “{query.trim()}”</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
