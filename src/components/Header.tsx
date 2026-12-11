import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Heart,
  LogOut,
  MapPin,
  Menu,
  Package,
  Search,
  Shield,
  ShoppingBag,
  User,
  X,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  HEADER_NAV_LINKS,
  MEGA_MENU_CATEGORIES,
  hydrateMegaMenuData,
} from '../config/navigation';
import { siteConfig } from '../config/site';
import { useClickOutside } from '../hooks/useClickOutside';
import { useHasHydrated } from '../hooks/useHasHydrated';
import { useScrollDirection } from '../hooks/useScrollDirection';
import type { ProductDTO } from '../lib/catalog';
import { t } from '../lib/i18n';
import type { HomeCategory } from '../pages/HomePage';
import { useStore } from '../store/useStore';
import { LanguageSwitcher } from './shared/LanguageSwitcher';
import { MegaMenu } from './layout/MegaMenu';
import { SearchBar } from './layout/SearchBar';

interface HeaderProps {
  currentPath: string;
  onNavigate: (path: string) => void;
  categories?: HomeCategory[];
  products?: ProductDTO[];
}

export const Header: React.FC<HeaderProps> = ({
  currentPath,
  onNavigate,
  categories = [],
  products = [],
}) => {
  const hydrated = useHasHydrated();
  const {
    cart,
    wishlistIds,
    lang,
    user,
    setCartOpen,
    setSearchOpen,
    setLang,
    logout,
    pushToast,
  } = useStore();

  const { direction, isScrolled } = useScrollDirection(84, 10);
  const reduceMotion = useReducedMotion();

  const [megaOpen, setMegaOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileCatsOpen, setMobileCatsOpen] = useState(true);

  const openTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const shopTriggerRef = useRef<HTMLButtonElement>(null);
  const accountRef = useRef<HTMLDivElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);

  useClickOutside(accountRef, () => setAccountOpen(false), accountOpen);

  // Close menus on route change
  useEffect(() => {
    setMobileOpen(false);
    setMegaOpen(false);
    setAccountOpen(false);
  }, [currentPath]);

  // Body scroll lock & Focus trap for mobile drawer
  useEffect(() => {
    if (!mobileOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setMobileOpen(false);
        return;
      }
      if (e.key === 'Tab' && drawerRef.current) {
        const focusables = Array.from(
          drawerRef.current.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), input:not([disabled])'
          )
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    const focusTimer = window.setTimeout(() => {
      const firstBtn = drawerRef.current?.querySelector<HTMLElement>('button, a[href]');
      firstBtn?.focus();
    }, 40);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
      window.clearTimeout(focusTimer);
    };
  }, [mobileOpen]);

  // Esc closes account dropdown
  useEffect(() => {
    if (!accountOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAccountOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [accountOpen]);

  const clearHoverTimers = () => {
    if (openTimerRef.current) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  const handleMegaEnter = () => {
    clearHoverTimers();
    openTimerRef.current = window.setTimeout(() => {
      setMegaOpen(true);
    }, 110);
  };

  const handleMegaLeave = () => {
    clearHoverTimers();
    closeTimerRef.current = window.setTimeout(() => {
      setMegaOpen(false);
    }, 150);
  };

  const closeMega = useCallback((restoreFocus = false) => {
    clearHoverTimers();
    setMegaOpen(false);
    if (restoreFocus) {
      shopTriggerRef.current?.focus();
    }
  }, []);

  const handleNav = (path: string) => {
    setMobileOpen(false);
    setMegaOpen(false);
    setAccountOpen(false);
    onNavigate(path);
  };

  const handleLogout = async () => {
    setAccountOpen(false);
    setMobileOpen(false);
    await logout();
    pushToast('Signed out from Rana Aachar.', 'info');
    if (currentPath.startsWith('/account') || currentPath.startsWith('/admin')) {
      onNavigate('/');
    }
  };

  const totalItems = hydrated ? cart.reduce((sum, item) => sum + item.quantity, 0) : 0;
  const wishlistCount = hydrated ? wishlistIds.length : 0;
  const isAdmin = user?.role === 'super_admin' || user?.role === 'staff';
  const shouldHideHeader =
    direction === 'down' && isScrolled && !megaOpen && !mobileOpen && !accountOpen;

  const { categories: drawerCategories } = hydrateMegaMenuData(categories, products);
  const categoryList = drawerCategories.length > 0 ? drawerCategories : MEGA_MENU_CATEGORIES;

  return (
    <>
      <header
        className={`sticky top-0 z-40 border-b border-white/65 transition-all duration-200 ${
          shouldHideHeader ? '-translate-y-full' : ''
        }`}
      >
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 -z-10 transition-all duration-200 ${
            isScrolled ? 'glass-header-scrolled' : 'glass-header'
          }`}
        />
        {/* Top Utility & Choose Language Bar (visible at top across mobile, tablet & desktop) */}
        <div className="border-b border-[#D8C7FA]/70 bg-[#F4F1EB]/65 backdrop-blur-md">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-1.5 sm:px-6 lg:px-8">
            <p className="min-w-0 truncate text-[11px] font-medium text-[#4A435C]">
              <span className="sm:hidden">Jaipur Kitchen · Est. 1984</span>
              <span className="hidden sm:inline">{t(lang, 'topTagline')}</span>
            </p>
            <LanguageSwitcher className="shrink-0" />
          </div>
        </div>

        <div className="relative mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-2.5 sm:gap-4 sm:px-6 lg:px-8">
          {/* Zone 1: Mobile Hamburger + Brand Logo */}
          <div className="flex min-w-0 shrink-0 items-center gap-1.5 sm:gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              aria-expanded={mobileOpen}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/60 bg-white/55 text-[#0B0A0F] backdrop-blur-md transition-colors hover:bg-white/85 md:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                handleNav('/');
              }}
              className="shrink-0 whitespace-nowrap font-serif text-lg font-bold tracking-tight text-[#0B0A0F] sm:text-2xl"
            >
              {t(lang, 'brand')}
            </a>
          </div>

          {/* Zone 2: Desktop Glassmorphic Nav Tabs + Shop Mega Menu Trigger */}
          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-1 rounded-xl border border-white/65 glass-tablist p-1 text-xs font-medium text-[#4A435C] md:flex lg:gap-1.5 lg:text-[13px]"
          >
            {HEADER_NAV_LINKS.map((item) => {
              const [basePath, baseQuery] = currentPath.split('?');
              const isGiftFilter = baseQuery?.includes('category=gift-hampers') ?? false;
              const isActive =
                item.path === '/shop?category=gift-hampers'
                  ? (basePath === '/shop' && isGiftFilter) || basePath === '/shop/combos'
                  : item.path === '/shop'
                  ? (basePath === '/shop' || basePath.startsWith('/shop/')) &&
                    !isGiftFilter &&
                    basePath !== '/shop/combos'
                  : basePath.startsWith(item.path.split('?')[0]);

              // Show primary links at md, expand remaining links cleanly at lg/xl
              const responsiveVisibility =
                item.id === 'track' || item.id === 'contact'
                  ? 'hidden xl:inline-flex'
                  : item.id === 'blog'
                  ? 'hidden lg:inline-flex'
                  : 'inline-flex';

              if (item.hasMegaMenu) {
                return (
                  <div
                    key={item.id}
                    onMouseEnter={handleMegaEnter}
                    onMouseLeave={handleMegaLeave}
                    className="inline-flex items-center"
                  >
                    <button
                      ref={shopTriggerRef}
                      type="button"
                      aria-expanded={megaOpen}
                      aria-haspopup="menu"
                      aria-controls="shop-mega-menu"
                      onFocus={() => setMegaOpen(true)}
                      onClick={() => handleNav('/shop')}
                      className={`inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-lg px-2.5 py-1.5 transition-all lg:px-3 cursor-pointer ${
                        isActive || megaOpen
                          ? 'glass-tab-active border border-white/80 font-semibold text-[#6C42B8]'
                          : 'border border-transparent hover:bg-white/55 hover:text-[#0B0A0F]'
                      }`}
                    >
                      <span>{t(lang, item.labelKey) || item.fallbackLabel}</span>
                      <ChevronDown
                        className={`h-3.5 w-3.5 transition-transform duration-150 ${
                          megaOpen ? 'rotate-180 text-[#6C42B8]' : ''
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                  </div>
                );
              }

              return (
                <a
                  key={item.id}
                  href={item.path}
                  onClick={(e) => {
                    e.preventDefault();
                    handleNav(item.path);
                  }}
                  className={`${responsiveVisibility} whitespace-nowrap shrink-0 rounded-lg px-2.5 py-1.5 transition-all lg:px-3 ${
                    isActive
                      ? 'glass-tab-active border border-white/80 font-semibold text-[#6C42B8]'
                      : 'border border-transparent hover:bg-white/55 hover:text-[#0B0A0F]'
                  }`}
                >
                  {t(lang, item.labelKey) || item.fallbackLabel}
                </a>
              );
            })}
          </nav>

          {/* Zone 3: SearchBar, Wishlist, Account Dropdown & Bag */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <SearchBar onNavigate={handleNav} />

            {/* Mobile search trigger */}
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Search pickles"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/60 bg-white/55 text-[#0B0A0F] backdrop-blur-md transition-colors hover:bg-white/85 md:hidden"
            >
              <Search className="h-4.5 w-4.5" />
            </button>

            {/* Wishlist badge */}
            <button
              type="button"
              onClick={() => handleNav('/wishlist')}
              aria-label={`Wishlist (${wishlistCount} saved items)`}
              className="relative hidden h-9 w-9 items-center justify-center rounded-lg border border-white/60 bg-white/55 text-[#0B0A0F] backdrop-blur-md transition-colors hover:bg-white/85 lg:inline-flex"
            >
              <Heart className="h-4.5 w-4.5" />
              {wishlistCount > 0 && (
                <motion.span
                  key={`wl-${wishlistCount}`}
                  initial={reduceMotion ? false : { scale: 0.7 }}
                  animate={{ scale: 1 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 20 }}
                  className="absolute right-0.5 top-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#6C42B8] px-1 font-mono text-[9px] font-bold text-white tabular-nums"
                >
                  {wishlistCount}
                </motion.span>
              )}
            </button>

            {/* Account dropdown */}
            <div ref={accountRef} className="relative">
              <button
                type="button"
                onClick={() => setAccountOpen((prev) => !prev)}
                aria-expanded={accountOpen}
                aria-haspopup="menu"
                aria-label={user ? `Account menu for ${user.name}` : 'Account & Sign In menu'}
                className="inline-flex h-9 items-center gap-1 rounded-lg border border-white/60 bg-white/55 px-2.5 text-xs sm:text-sm font-medium text-[#0B0A0F] backdrop-blur-md transition-colors hover:bg-white/85 whitespace-nowrap shrink-0"
              >
                <User className="h-4.5 w-4.5" />
                <span className="hidden lg:inline">
                  {user ? user.name.split(' ')[0] : 'Sign In'}
                </span>
                <ChevronDown className="hidden h-3.5 w-3.5 text-[#4A435C] sm:inline" />
              </button>

              <AnimatePresence>
                {accountOpen && (
                  <motion.div
                    initial={reduceMotion ? false : { opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 4 }}
                    transition={{ duration: 0.14 }}
                    role="menu"
                    aria-label="Account options"
                    className="glass-popover absolute right-0 top-full z-50 mt-2 w-56 overflow-hidden rounded-xl border border-[#D8C7FA] py-1.5"
                  >
                    {!user ? (
                      <>
                        <div className="border-b border-[#D8C7FA] px-4 py-2.5">
                          <p className="font-serif text-sm font-bold text-[#0B0A0F]">
                            Welcome to Rana Aachar
                          </p>
                          <p className="text-[11px] text-[#4A435C]">
                            Sign in for saved jars &amp; order tracking
                          </p>
                        </div>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => handleNav('/login')}
                          className="flex w-full items-center gap-2 px-4 py-2 text-left text-xs font-semibold text-[#0B0A0F] hover:bg-[#F4F1EB]"
                        >
                          <User className="h-3.5 w-3.5 text-[#6C42B8]" />
                          <span>Sign In</span>
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => handleNav('/register')}
                          className="flex w-full items-center gap-2 px-4 py-2 text-left text-xs font-medium text-[#4A435C] hover:bg-[#F4F1EB] hover:text-[#0B0A0F]"
                        >
                          <ChevronRight className="h-3.5 w-3.5" />
                          <span>Create New Account</span>
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => handleNav('/track-order')}
                          className="flex w-full items-center gap-2 border-t border-[#D8C7FA] px-4 py-2 text-left text-xs font-medium text-[#4A435C] hover:bg-[#F4F1EB] hover:text-[#0B0A0F]"
                        >
                          <Package className="h-3.5 w-3.5" />
                          <span>Guest Order Tracking</span>
                        </button>
                      </>
                    ) : (
                      <>
                        <div className="border-b border-[#D8C7FA] px-4 py-2.5">
                          <p className="truncate font-serif text-sm font-bold text-[#0B0A0F]">
                            {user.name}
                          </p>
                          <p className="truncate text-[11px] text-[#4A435C]">{user.email}</p>
                        </div>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => handleNav('/account')}
                          className="flex w-full items-center gap-2 px-4 py-2 text-left text-xs font-medium text-[#0B0A0F] hover:bg-[#F4F1EB]"
                        >
                          <User className="h-3.5 w-3.5 text-[#4A435C]" />
                          <span>Dashboard &amp; Profile</span>
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => handleNav('/account/orders')}
                          className="flex w-full items-center gap-2 px-4 py-2 text-left text-xs font-medium text-[#0B0A0F] hover:bg-[#F4F1EB]"
                        >
                          <Package className="h-3.5 w-3.5 text-[#4A435C]" />
                          <span>My Orders</span>
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => handleNav('/account/wishlist')}
                          className="flex w-full items-center gap-2 px-4 py-2 text-left text-xs font-medium text-[#0B0A0F] hover:bg-[#F4F1EB]"
                        >
                          <Heart className="h-3.5 w-3.5 text-[#4A435C]" />
                          <span>Wishlist ({wishlistCount})</span>
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => handleNav('/account/addresses')}
                          className="flex w-full items-center gap-2 px-4 py-2 text-left text-xs font-medium text-[#0B0A0F] hover:bg-[#F4F1EB]"
                        >
                          <MapPin className="h-3.5 w-3.5 text-[#4A435C]" />
                          <span>Saved Addresses</span>
                        </button>
                        {isAdmin && (
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => handleNav('/admin')}
                            className="flex w-full items-center gap-2 border-t border-[#D8C7FA] px-4 py-2 text-left text-xs font-semibold text-[#6C42B8] hover:bg-[#F4F1EB]"
                          >
                            <Shield className="h-3.5 w-3.5" />
                            <span>Admin Console</span>
                          </button>
                        )}
                        <button
                          type="button"
                          role="menuitem"
                          onClick={handleLogout}
                          className="flex w-full items-center gap-2 border-t border-[#D8C7FA] px-4 py-2 text-left text-xs font-medium text-[#6C42B8] hover:bg-[#F4F1EB]"
                        >
                          <LogOut className="h-3.5 w-3.5" />
                          <span>Logout</span>
                        </button>
                      </>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Primary Bag CTA */}
            <button
              type="button"
              onClick={(e) => setCartOpen(true, e.currentTarget)}
              aria-label={`Open shopping bag (${totalItems} items)`}
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#0B0A0F] px-2.5 sm:px-3.5 text-xs sm:text-sm font-semibold text-white transition-colors hover:bg-[#231E30] whitespace-nowrap shrink-0"
            >
              <ShoppingBag className="h-4 w-4 text-[#D4BFFF]" />
              <span className="hidden sm:inline">Bag</span>
              <motion.span
                key={`bag-${totalItems}`}
                initial={reduceMotion ? false : { scale: 1.25 }}
                animate={{ scale: 1 }}
                transition={{ duration: 0.18 }}
                className="font-mono text-xs text-[#D4BFFF] tabular-nums"
              >
                ({totalItems})
              </motion.span>
            </button>
          </div>
        </div>

        {/* Desktop Mega Menu */}
        <MegaMenu
          open={megaOpen}
          lang={lang}
          categories={categories}
          products={products}
          onClose={closeMega}
          onNavigate={handleNav}
          onMouseEnter={handleMegaEnter}
          onMouseLeave={handleMegaLeave}
        />
      </header>

      {/* Mobile Slide-In Navigation Drawer (Framer Motion / Motion) */}
      <AnimatePresence>
        {mobileOpen && (
          <div
            className="fixed inset-0 z-50 flex md:hidden"
            role="dialog"
            aria-modal="true"
            aria-label="Mobile store navigation"
          >
            <motion.div
              initial={reduceMotion ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileOpen(false)}
              className="fixed inset-0 bg-black/50 backdrop-blur-[2px]"
            />

            <motion.aside
              ref={drawerRef}
              initial={reduceMotion ? false : { x: '-100%' }}
              animate={{ x: 0 }}
              exit={reduceMotion ? { opacity: 0 } : { x: '-100%' }}
              transition={{ type: 'spring', damping: 28, stiffness: 280 }}
              className="relative z-10 flex h-full w-80 max-w-[85vw] flex-col border-r border-white/60 bg-[#FAF9F6]/90 backdrop-blur-xl shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-[#D8C7FA] px-4 py-3.5">
                <span className="font-serif text-lg font-bold text-[#0B0A0F]">
                  {t(lang, 'brand')}
                </span>
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  aria-label="Close mobile menu"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#4A435C] hover:bg-[#F4F1EB]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto px-4 py-4">
                <nav className="space-y-1" aria-label="Mobile menu links">
                  {/* Category Accordion */}
                  <div className="rounded-lg border border-[#D8C7FA] bg-white">
                    <button
                      type="button"
                      onClick={() => setMobileCatsOpen((prev) => !prev)}
                      aria-expanded={mobileCatsOpen}
                      className="flex w-full items-center justify-between px-3.5 py-2.5 text-sm font-semibold text-[#0B0A0F]"
                    >
                      <span>{t(lang, 'navShop')}</span>
                      <ChevronDown
                        className={`h-4 w-4 transition-transform ${
                          mobileCatsOpen ? 'rotate-180 text-[#6C42B8]' : ''
                        }`}
                      />
                    </button>
                    {mobileCatsOpen && (
                      <div className="border-t border-[#D8C7FA] px-2 py-2 space-y-0.5">
                        <a
                          href="/shop"
                          onClick={(e) => {
                            e.preventDefault();
                            handleNav('/shop');
                          }}
                          className="block rounded px-2.5 py-1.5 text-xs font-semibold text-[#6C42B8] hover:bg-[#F4F1EB]"
                        >
                          All Artisanal Pickles
                        </a>
                        {categoryList.map((cat) => (
                          <a
                            key={cat.slug}
                            href={cat.path}
                            onClick={(e) => {
                              e.preventDefault();
                              handleNav(cat.path);
                            }}
                            className="block rounded px-2.5 py-1.5 text-xs font-medium text-[#4A435C] hover:bg-[#F4F1EB] hover:text-[#0B0A0F]"
                          >
                            {lang === 'hi' ? cat.nameHi : cat.name}
                          </a>
                        ))}
                      </div>
                    )}
                  </div>

                  {[
                    { label: t(lang, 'navCombos'), path: '/shop?category=gift-hampers' },
                    { label: t(lang, 'navStory'), path: '/about' },
                    { label: t(lang, 'navBlog'), path: '/blog' },
                    { label: t(lang, 'navTrack'), path: '/track-order' },
                    { label: 'Wholesale & Corporate Gifting', path: '/wholesale' },
                    { label: '3D Courtyard Tour', path: '/kitchen-world' },
                    { label: t(lang, 'navContact'), path: '/contact' },
                  ].map((item) => (
                    <a
                      key={item.path}
                      href={item.path}
                      onClick={(e) => {
                        e.preventDefault();
                        handleNav(item.path);
                      }}
                      className="block rounded-md px-3 py-2.5 text-sm font-medium text-[#0B0A0F] hover:bg-[#F4F1EB]"
                    >
                      {item.label}
                    </a>
                  ))}
                </nav>

                {/* Account & Wishlist links */}
                <div className="mt-4 border-t border-[#D8C7FA] pt-4 space-y-1">
                  <a
                    href="/wishlist"
                    onClick={(e) => {
                      e.preventDefault();
                      handleNav('/wishlist');
                    }}
                    className="flex items-center justify-between rounded-md px-3 py-2 text-sm font-medium text-[#0B0A0F] hover:bg-[#F4F1EB]"
                  >
                    <span>Saved Wishlist</span>
                    {wishlistCount > 0 && (
                      <span className="rounded-full bg-[#6C42B8] px-2 py-0.5 font-mono text-[10px] font-bold text-white tabular-nums">
                        {wishlistCount}
                      </span>
                    )}
                  </a>
                  {user ? (
                    <>
                      <a
                        href="/account"
                        onClick={(e) => {
                          e.preventDefault();
                          handleNav('/account');
                        }}
                        className="block rounded-md px-3 py-2 text-sm font-semibold text-[#0B0A0F] hover:bg-[#F4F1EB]"
                      >
                        My Account ({user.name.split(' ')[0]})
                      </a>
                      {isAdmin && (
                        <a
                          href="/admin"
                          onClick={(e) => {
                            e.preventDefault();
                            handleNav('/admin');
                          }}
                          className="block rounded-md px-3 py-2 text-sm font-semibold text-[#6C42B8] hover:bg-[#F4F1EB]"
                        >
                          Admin Console
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={handleLogout}
                        className="block w-full rounded-md px-3 py-2 text-left text-sm font-medium text-[#6C42B8] hover:bg-[#F4F1EB]"
                      >
                        Logout
                      </button>
                    </>
                  ) : (
                    <a
                      href="/login"
                      onClick={(e) => {
                        e.preventDefault();
                        handleNav('/login');
                      }}
                      className="block rounded-md bg-[#0B0A0F] px-3 py-2.5 text-center text-sm font-semibold text-[#FAF9F6]"
                    >
                      Sign In / Register
                    </a>
                  )}
                </div>

                {/* Language Toggle */}
                <div className="mt-4 flex items-center justify-between border-t border-[#D8C7FA] pt-4">
                  <span className="text-xs font-medium text-[#4A435C]">Language / भाषा</span>
                  <div className="flex items-center gap-1 rounded-md bg-[#F4F1EB] p-1">
                    <button
                      type="button"
                      onClick={() => setLang('en')}
                      className={`rounded px-2.5 py-1 text-xs font-medium ${
                        lang === 'en' ? 'bg-white text-[#0B0A0F] shadow-xs' : 'text-[#4A435C]'
                      }`}
                    >
                      EN
                    </button>
                    <button
                      type="button"
                      onClick={() => setLang('hi')}
                      className={`rounded px-2.5 py-1 text-xs font-medium ${
                        lang === 'hi' ? 'bg-white text-[#0B0A0F] shadow-xs' : 'text-[#4A435C]'
                      }`}
                    >
                      हिन्दी
                    </button>
                  </div>
                </div>

                {/* Social Links */}
                <div className="mt-4 border-t border-[#D8C7FA] pt-4 text-xs text-[#4A435C]">
                  <p className="mb-2 font-mono uppercase tracking-wider text-[10px]">
                    Connect With Jaipur Kitchen
                  </p>
                  <div className="flex flex-wrap gap-3">
                    <a
                      href={siteConfig.socialLinks.instagram}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline hover:text-[#6C42B8]"
                    >
                      Instagram
                    </a>
                    <a
                      href={siteConfig.socialLinks.facebook}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline hover:text-[#6C42B8]"
                    >
                      Facebook
                    </a>
                    <a
                      href={siteConfig.whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline hover:text-[#6C42B8]"
                    >
                      WhatsApp
                    </a>
                  </div>
                </div>
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  );
};
