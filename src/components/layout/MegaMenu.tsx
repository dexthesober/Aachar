import React, { useEffect, useRef } from 'react';
import { ArrowRight, Flame, Package } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  SPICE_LEVEL_LINKS,
  WEIGHT_LINKS,
  hydrateMegaMenuData,
} from '../../config/navigation';
import { formatINR } from '../../lib/pricing';
import { t, type Language } from '../../lib/i18n';
import type { ProductDTO } from '../../lib/catalog';
import type { HomeCategory } from '../../pages/HomePage';

interface MegaMenuProps {
  open: boolean;
  lang: Language;
  categories: HomeCategory[];
  products: ProductDTO[];
  onClose: (restoreFocus?: boolean) => void;
  onNavigate: (path: string) => void;
  onMouseEnter: () => void;
  onMouseLeave: () => void;
}

export const MegaMenu: React.FC<MegaMenuProps> = ({
  open,
  lang,
  categories,
  products,
  onClose,
  onNavigate,
  onMouseEnter,
  onMouseLeave,
}) => {
  const menuRef = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion();
  const { categories: menuCategories, featured } = hydrateMegaMenuData(categories, products);

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose(true);
        return;
      }

      if (!menuRef.current) return;
      const focusables = Array.from(
        menuRef.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled])')
      );
      if (focusables.length === 0) return;

      const idx = focusables.indexOf(document.activeElement as HTMLElement);
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
        e.preventDefault();
        const next = idx === -1 ? 0 : (idx + 1) % focusables.length;
        focusables[next]?.focus();
      } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
        e.preventDefault();
        const prev = idx <= 0 ? focusables.length - 1 : idx - 1;
        focusables[prev]?.focus();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  const go = (path: string) => (e: React.MouseEvent) => {
    e.preventDefault();
    onClose(false);
    onNavigate(path);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          id="shop-mega-menu"
          ref={menuRef}
          role="region"
          aria-label="Pickle categories and filters menu"
          onMouseEnter={onMouseEnter}
          onMouseLeave={onMouseLeave}
          initial={reduceMotion ? false : { opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
          transition={{ duration: 0.16, ease: 'easeOut' }}
          className="hidden md:block absolute inset-x-0 top-full z-40 border-b border-white/65 bg-[#FAF9F6]/86 shadow-[0_20px_50px_rgba(11,10,15,0.14)] backdrop-blur-xl backdrop-saturate-150"
        >
          <div className="mx-auto grid max-w-7xl gap-8 px-6 py-7 lg:grid-cols-12 lg:px-8">
            {/* Column 1-5: Pickle Categories */}
            <div className="lg:col-span-5">
              <div className="mb-3 flex items-center justify-between border-b border-[#D8C7FA] pb-2">
                <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#6C42B8]">
                  {t(lang, 'megaCategoriesHeading')}
                </p>
                <a
                  href="/shop"
                  onClick={go('/shop')}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B0A0F] hover:text-[#6C42B8]"
                >
                  <span>View All</span>
                  <ArrowRight className="h-3 w-3" />
                </a>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {menuCategories.slice(0, 6).map((cat) => (
                  <a
                    key={cat.slug}
                    href={cat.path}
                    onClick={go(cat.path)}
                    className="group rounded-lg border border-transparent p-2.5 transition-colors hover:border-[#D8C7FA] hover:bg-white"
                  >
                    <p className="font-serif text-sm font-semibold text-[#0B0A0F] group-hover:text-[#6C42B8]">
                      {lang === 'hi' ? cat.nameHi : cat.name}
                    </p>
                    <p className="mt-0.5 line-clamp-1 text-[11px] text-[#4A435C]">
                      {cat.description}
                    </p>
                  </a>
                ))}
              </div>
            </div>

            {/* Column 6-8: Shop by Spice Level */}
            <div className="lg:col-span-2">
              <div className="mb-3 flex items-center gap-1.5 border-b border-[#D8C7FA] pb-2">
                <Flame className="h-3.5 w-3.5 text-[#6C42B8]" aria-hidden="true" />
                <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#0B0A0F]">
                  {t(lang, 'megaSpiceHeading')}
                </p>
              </div>
              <ul className="space-y-2">
                {SPICE_LEVEL_LINKS.map((item) => (
                  <li key={item.path}>
                    <a
                      href={item.path}
                      onClick={go(item.path)}
                      className="block rounded-md px-2 py-1.5 transition-colors hover:bg-white"
                    >
                      <span className="block text-xs font-semibold text-[#0B0A0F] hover:text-[#6C42B8]">
                        {item.label}
                      </span>
                      {item.sublabel && (
                        <span className="block text-[11px] text-[#4A435C]">{item.sublabel}</span>
                      )}
                    </a>
                  </li>
                ))}
              </ul>
            </div>

            {/* Column 8-10: Shop by Weight */}
            <div className="lg:col-span-2">
              <div className="mb-3 flex items-center gap-1.5 border-b border-[#D8C7FA] pb-2">
                <Package className="h-3.5 w-3.5 text-[#B896FA]" aria-hidden="true" />
                <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#0B0A0F]">
                  {t(lang, 'megaWeightHeading')}
                </p>
              </div>
              <ul className="space-y-2">
                {WEIGHT_LINKS.map((item) => (
                  <li key={item.path}>
                    <a
                      href={item.path}
                      onClick={go(item.path)}
                      className="block rounded-md px-2 py-1.5 transition-colors hover:bg-white"
                    >
                      <span className="block text-xs font-semibold text-[#0B0A0F] hover:text-[#6C42B8]">
                        {item.label}
                      </span>
                      {item.sublabel && (
                        <span className="block text-[11px] text-[#4A435C]">{item.sublabel}</span>
                      )}
                    </a>
                  </li>
                ))}
              </ul>
            </div>

            {/* Column 10-12: Featured Spotlight Product Card */}
            <div className="lg:col-span-3">
              <p className="mb-3 border-b border-[#D8C7FA] pb-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#6C42B8]">
                {t(lang, 'megaFeaturedHeading')}
              </p>
              <a
                href={`/product/${featured.slug}`}
                onClick={go(`/product/${featured.slug}`)}
                className="group block overflow-hidden rounded-xl border border-[#D8C7FA] bg-white transition-shadow hover:shadow-md"
              >
                <div className="aspect-[16/10] w-full overflow-hidden bg-[#F4F1EB]">
                  <img
                    src={featured.image}
                    alt={featured.name}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                </div>
                <div className="p-3.5">
                  <span className="text-[10px] font-mono uppercase tracking-wider text-[#6C42B8]">
                    {featured.badge}
                  </span>
                  <h4 className="mt-0.5 font-serif text-sm font-bold text-[#0B0A0F] line-clamp-1">
                    {lang === 'hi' ? featured.nameHi : featured.name}
                  </h4>
                  <div className="mt-2 flex items-center justify-between text-xs">
                    <span className="font-mono font-semibold text-[#0B0A0F] tabular-nums">
                      From {formatINR(featured.price)}
                    </span>
                    <span className="inline-flex items-center gap-1 font-semibold text-[#6C42B8]">
                      View Jar <ArrowRight className="h-3 w-3" />
                    </span>
                  </div>
                </div>
              </a>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
