import React, { useEffect } from 'react';
import { Heart, Home, Search, ShoppingBag, Store, User } from 'lucide-react';
import { useHasHydrated } from '../../hooks/useHasHydrated';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { t } from '../../lib/i18n';
import { useStore } from '../../store/useStore';

interface MobileBottomNavProps {
  currentPath: string;
  onNavigate: (path: string) => void;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  currentPath,
  onNavigate,
}) => {
  const hydrated = useHasHydrated();
  const isDesktop = useMediaQuery('(min-width: 768px)');
  const { cart, wishlistIds, user, lang, setCartOpen, setSearchOpen } = useStore();

  const basePath = currentPath.split('?')[0];
  const hiddenRoute =
    basePath.startsWith('/checkout') ||
    basePath.startsWith('/admin') ||
    basePath === '/auth' ||
    basePath === '/login' ||
    basePath === '/register' ||
    basePath === '/forgot-password' ||
    basePath.startsWith('/reset-password') ||
    basePath.startsWith('/verify-email') ||
    basePath === '/verify-phone';

  const isVisible = !hiddenRoute && !isDesktop;

  useEffect(() => {
    document.documentElement.style.setProperty(
      '--mobile-bottom-nav-h',
      isVisible ? '60px' : '0px'
    );
    return () => {
      document.documentElement.style.setProperty('--mobile-bottom-nav-h', '0px');
    };
  }, [isVisible]);

  if (hiddenRoute) return null;

  const cartCount = hydrated ? cart.reduce((s, item) => s + item.quantity, 0) : 0;
  const wishlistCount = hydrated ? wishlistIds.length : 0;

  const navButtons = [
    {
      id: 'home',
      label: t(lang, 'mobileNavHome'),
      icon: Home,
      active: basePath === '/',
      onClick: () => onNavigate('/'),
    },
    {
      id: 'shop',
      label: t(lang, 'mobileNavShop'),
      icon: Store,
      active: basePath === '/shop' || basePath.startsWith('/product/'),
      onClick: () => onNavigate('/shop'),
    },
    {
      id: 'search',
      label: t(lang, 'mobileNavSearch'),
      icon: Search,
      active: false,
      onClick: () => setSearchOpen(true),
    },
    {
      id: 'wishlist',
      label: t(lang, 'mobileNavWishlist'),
      icon: Heart,
      badge: wishlistCount,
      active: basePath === '/wishlist' || currentPath.includes('tab=wishlist'),
      onClick: () => onNavigate('/wishlist'),
    },
    {
      id: 'bag',
      label: t(lang, 'mobileNavBag'),
      icon: ShoppingBag,
      badge: cartCount,
      active: basePath === '/cart',
      onClick: (e?: React.MouseEvent<HTMLButtonElement>) =>
        setCartOpen(true, e?.currentTarget ?? null),
    },
    {
      id: 'account',
      label: t(lang, 'mobileNavAccount'),
      icon: User,
      active: basePath.startsWith('/account') && basePath !== '/account/wishlist',
      onClick: () => onNavigate(user ? '/account' : '/login'),
    },
  ];

  return (
    <nav
      aria-label="Mobile quick navigation"
      className="fixed inset-x-0 bottom-0 z-35 border-t border-white/65 glass-header pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_28px_rgba(11,10,15,0.1)] md:hidden"
    >
      <div className="grid h-[60px] grid-cols-6">
        {navButtons.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={(e) => item.onClick(e)}
              aria-label={item.label}
              aria-current={item.active ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center gap-0.5 px-0.5 text-[10px] font-medium transition-colors ${
                item.active ? 'text-[#6C42B8] font-semibold' : 'text-[#4A435C] hover:text-[#0B0A0F]'
              }`}
            >
              {item.active && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 h-0.5 w-8 rounded-b bg-[#6C42B8]"
                />
              )}
              <span className="relative inline-flex">
                <Icon className="h-4.5 w-4.5" aria-hidden="true" />
                {typeof item.badge === 'number' && item.badge > 0 && (
                  <span className="absolute -right-2 -top-1.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#6C42B8] px-1 font-mono text-[9px] font-bold text-white tabular-nums">
                    {item.badge > 99 ? '99+' : item.badge}
                  </span>
                )}
              </span>
              <span className="max-w-full truncate leading-tight">{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
