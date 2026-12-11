import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Clock, Search, X } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { getStartingPrice, type ProductDTO } from '../lib/catalog';
import { formatINR } from '../lib/pricing';
import { t } from '../lib/i18n';
import type { SearchProductHit } from '../lib/search';
import { useStore } from '../store/useStore';
import type { HomeCategory } from '../pages/HomePage';

interface SearchModalProps {
  products: ProductDTO[];
  onNavigate: (path: string) => void;
}

export const SearchModal: React.FC<SearchModalProps> = ({ products, onNavigate }) => {
  const { searchOpen, setSearchOpen, lang, recentSearches, addRecentSearch } = useStore();
  const [query, setQuery] = useState('');
  const [remoteProducts, setRemoteProducts] = useState<SearchProductHit[]>([]);
  const [remoteCategories, setRemoteCategories] = useState<HomeCategory[]>([]);
  const [activeIdx, setActiveIdx] = useState(-1);
  const reduceMotion = useReducedMotion();
  const modalRef = useRef<HTMLDivElement>(null);
  const previousOpenerRef = useRef<HTMLElement | null>(null);

  const closeSearchModal = () => {
    setSearchOpen(false);
    const opener = previousOpenerRef.current;
    previousOpenerRef.current = null;
    if (opener && opener.isConnected) {
      window.setTimeout(() => opener.focus(), 50);
    }
  };

  useEffect(() => {
    if (searchOpen && !previousOpenerRef.current && document.activeElement instanceof HTMLElement) {
      previousOpenerRef.current = document.activeElement;
    }
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (!searchOpen && document.activeElement instanceof HTMLElement) {
          previousOpenerRef.current = document.activeElement;
        }
        setSearchOpen(true);
      } else if (e.key === 'Escape' && searchOpen) {
        closeSearchModal();
      } else if (e.key === 'Tab' && searchOpen && modalRef.current) {
        const focusable = Array.from(
          modalRef.current.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        ).filter((el) => el.offsetParent !== null);
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [searchOpen, setSearchOpen]);

  useEffect(() => {
    if (!searchOpen) return;
    let active = true;
    const timer = window.setTimeout(() => {
      fetch(`/api/search/suggest?q=${encodeURIComponent(query.trim())}&limit=6`)
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error('Search failed'))))
        .then((data) => {
          if (!active) return;
          setRemoteCategories(data.categories ?? []);
          setRemoteProducts(data.products ?? []);
          setActiveIdx(-1);
        })
        .catch(() => {
          if (!active) return;
          const q = query.trim().toLowerCase();
          const fallback = (q
            ? products.filter((p) =>
                [p.name, p.nameHi, p.shortDesc, p.ingredients, p.categoryName ?? '', ...p.tags]
                  .join(' ')
                  .toLowerCase()
                  .includes(q)
              )
            : products.filter((p) => p.isBestseller)
          )
            .slice(0, 6)
            .map((p) => ({
              id: p.id,
              name: p.name,
              nameHi: p.nameHi,
              slug: p.slug,
              categoryName: p.categoryName,
              categorySlug: p.categorySlug,
              image: p.images[0],
              spiceLevel: p.spiceLevel,
              startingPrice: getStartingPrice(p),
            }));
          setRemoteProducts(fallback);
        });
    }, 180);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [query, searchOpen, products]);

  const submitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (activeIdx >= 0 && remoteProducts[activeIdx]) {
      const target = remoteProducts[activeIdx];
      addRecentSearch(target.name);
      setSearchOpen(false);
      onNavigate(`/product/${target.slug}`);
      return;
    }
    const clean = query.trim();
    if (clean) addRecentSearch(clean);
    setSearchOpen(false);
    onNavigate(clean ? `/search?q=${encodeURIComponent(clean)}` : '/search');
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' && remoteProducts.length > 0) {
      e.preventDefault();
      setActiveIdx((prev) => (prev + 1) % remoteProducts.length);
    } else if (e.key === 'ArrowUp' && remoteProducts.length > 0) {
      e.preventDefault();
      setActiveIdx((prev) => (prev <= 0 ? remoteProducts.length - 1 : prev - 1));
    }
  };

  return (
    <AnimatePresence>
      {searchOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center p-4 pt-16 sm:pt-24"
          role="dialog"
          aria-modal="true"
          aria-label="Search Rana Aachar catalog"
        >
          <motion.div
            initial={reduceMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={closeSearchModal}
            className="fixed inset-0 bg-black/50 backdrop-blur-[2px]"
          />
          <motion.div
            ref={modalRef}
            initial={reduceMotion ? false : { opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -10 }}
            transition={{ duration: 0.16 }}
            className="relative z-10 w-full max-w-xl overflow-hidden rounded-xl border border-[#D8C7FA] bg-[#FAF9F6] shadow-2xl"
          >
            <form onSubmit={submitSearch} className="flex items-center border-b border-[#D8C7FA] px-4">
              <Search className="h-4.5 w-4.5 shrink-0 text-[#4A435C]" aria-hidden="true" />
              <label htmlFor="global-search-input" className="sr-only">
                Search pickles
              </label>
              <input
                id="global-search-input"
                autoFocus
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={handleInputKeyDown}
                placeholder={t(lang, 'searchPlaceholder')}
                className="h-12 w-full bg-transparent px-3 text-sm text-[#0B0A0F] focus:outline-none"
              />
              <button
                type="button"
                onClick={closeSearchModal}
                aria-label="Close search"
                className="p-1.5 text-[#4A435C] hover:text-[#0B0A0F]"
              >
                <X className="h-4.5 w-4.5" aria-hidden="true" />
              </button>
            </form>

            <div className="max-h-[70vh] overflow-y-auto p-4 space-y-3">
              {!query.trim() && recentSearches.length > 0 && (
                <div>
                  <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#4A435C]">
                    Recent Searches
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {recentSearches.slice(0, 4).map((term) => (
                      <button
                        key={term}
                        type="button"
                        onClick={() => setQuery(term)}
                        className="inline-flex items-center gap-1 rounded border border-[#D8C7FA] bg-white px-2.5 py-1 text-xs text-[#4A435C] hover:text-[#0B0A0F]"
                      >
                        <Clock className="h-3 w-3" />
                        <span>{term}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {remoteCategories.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {remoteCategories.slice(0, 4).map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        setSearchOpen(false);
                        onNavigate(
                          c.slug === 'gift-hampers'
                            ? '/shop/combos'
                            : `/shop/${encodeURIComponent(c.slug)}`
                        );
                      }}
                      className="rounded-md bg-[#F4F1EB] px-2.5 py-1 text-xs font-medium text-[#0B0A0F] hover:bg-[#D8C7FA]"
                    >
                      {lang === 'hi' ? c.nameHi : c.name}
                    </button>
                  ))}
                </div>
              )}

              <div>
                <p className="mb-2 text-xs font-medium text-[#4A435C]">
                  {query.trim()
                    ? `Matching pickles (${remoteProducts.length})`
                    : 'Popular in Jaipur & NRI Kitchens'}
                </p>
                {remoteProducts.length === 0 ? (
                  <p className="py-6 text-center text-sm text-[#4A435C]">
                    No pickles matched “{query}”. Try searching mango, garlic, nimbu, or oil-free.
                  </p>
                ) : (
                  <ul className="divide-y divide-[#F4F1EB]">
                    {remoteProducts.map((p, idx) => (
                      <li key={p.id}>
                        <button
                          type="button"
                          onClick={() => {
                            addRecentSearch(p.name);
                            setSearchOpen(false);
                            onNavigate(`/product/${p.slug}`);
                          }}
                          className={`flex w-full items-center justify-between gap-3 rounded px-2 py-2.5 text-left transition-colors ${
                            idx === activeIdx ? 'bg-[#F4F1EB]' : 'hover:bg-[#F4F1EB]/60'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <img
                              src={p.image}
                              alt={p.name}
                              referrerPolicy="no-referrer"
                              className="h-11 w-11 shrink-0 rounded object-cover bg-[#F4F1EB]"
                            />
                            <div className="min-w-0">
                              <p className="truncate font-serif text-sm font-semibold text-[#0B0A0F]">
                                {lang === 'hi' ? p.nameHi : p.name}
                              </p>
                              <p className="truncate text-xs text-[#4A435C]">{p.categoryName}</p>
                            </div>
                          </div>
                          <span className="shrink-0 font-mono text-xs font-semibold text-[#0B0A0F] tabular-nums">
                            From {formatINR(p.startingPrice)}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {query.trim() && (
                <button
                  type="button"
                  onClick={submitSearch}
                  className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-md bg-[#0B0A0F] py-2.5 text-xs font-semibold text-[#FAF9F6] hover:bg-[#272335]"
                >
                  <span>View all results for “{query}”</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
