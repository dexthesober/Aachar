import React from 'react';
import {
  Heart,
  LayoutDashboard,
  LogOut,
  MapPin,
  MessageSquare,
  Package,
  Shield,
  UserCheck,
} from 'lucide-react';

export type AccountSection =
  | 'overview'
  | 'orders'
  | 'addresses'
  | 'wishlist'
  | 'reviews'
  | 'profile';

interface AccountSidebarProps {
  activeSection: AccountSection;
  counts: {
    orders: number;
    addresses: number;
    wishlist: number;
    reviews: number;
  };
  isAdmin: boolean;
  onNavigate: (path: string) => void;
  onLogout: () => void;
}

const NAV_ITEMS: Array<{
  id: AccountSection;
  label: string;
  path: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'overview', label: 'Overview', path: '/account', icon: LayoutDashboard },
  { id: 'orders', label: 'Orders', path: '/account/orders', icon: Package },
  { id: 'addresses', label: 'Addresses', path: '/account/addresses', icon: MapPin },
  { id: 'wishlist', label: 'Wishlist', path: '/account/wishlist', icon: Heart },
  { id: 'reviews', label: 'My Reviews', path: '/account/reviews', icon: MessageSquare },
  { id: 'profile', label: 'Profile & Security', path: '/account/profile', icon: UserCheck },
];

export const AccountSidebar: React.FC<AccountSidebarProps> = ({
  activeSection,
  counts,
  isAdmin,
  onNavigate,
  onLogout,
}) => {
  const getCount = (id: AccountSection): number | null => {
    if (id === 'orders') return counts.orders;
    if (id === 'addresses') return counts.addresses;
    if (id === 'wishlist') return counts.wishlist;
    if (id === 'reviews') return counts.reviews;
    return null;
  };

  return (
    <>
      {/* Mobile Horizontal Scrollable Glassmorphic Navigation Tabs */}
      <nav
        aria-label="Account sections"
        className="glass-tablist flex w-full min-w-0 max-w-full gap-1.5 overflow-x-auto no-scrollbar rounded-xl border border-[#D8C7FA]/70 p-1.5 lg:hidden"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.id;
          const countVal = getCount(item.id);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.path)}
              aria-current={active ? 'page' : undefined}
              className={`inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                active
                  ? 'glass-tab-active border border-white/85 text-[#6C42B8]'
                  : 'border border-transparent text-[#4A435C] hover:bg-white/45 hover:text-[#0B0A0F]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{item.label}</span>
              {countVal !== null && (
                <span className="font-mono text-[11px] opacity-80">({countVal})</span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Desktop Sticky Glass Sidebar */}
      <aside className="hidden lg:block lg:col-span-3">
        <nav
          aria-label="Account dashboard navigation"
          className="glass-surface sticky top-28 space-y-1 rounded-2xl border border-white/75 p-3"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            const countVal = getCount(item.id);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.path)}
                aria-current={active ? 'page' : undefined}
                className={`flex h-11 w-full items-center justify-between rounded-xl px-3.5 text-left text-xs font-semibold transition-all cursor-pointer ${
                  active
                    ? 'glass-tab-active border border-white/85 text-[#6C42B8]'
                    : 'border border-transparent text-[#252130] hover:bg-white/55 hover:text-[#0B0A0F]'
                }`}
              >
                <span className="inline-flex items-center gap-2.5">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  <span>{item.label}</span>
                </span>
                {countVal !== null && (
                  <span
                    className={`font-mono text-[11px] tabular-nums ${
                      active ? 'text-[#6C42B8]' : 'text-[#6D6482]'
                    }`}
                  >
                    {countVal}
                  </span>
                )}
              </button>
            );
          })}

          {isAdmin && (
            <button
              type="button"
              onClick={() => onNavigate('/admin')}
              className="mt-2 flex h-11 w-full items-center gap-2.5 rounded-lg border-t border-[#D8C7FA] px-3.5 text-left text-xs font-semibold text-[#0B0A0F] hover:bg-[#F4F1EB]"
            >
              <Shield className="h-4 w-4 text-[#6C42B8]" aria-hidden="true" />
              <span>Admin Console</span>
            </button>
          )}

          <button
            type="button"
            onClick={onLogout}
            className="flex h-11 w-full items-center gap-2.5 rounded-lg border-t border-[#D8C7FA] px-3.5 text-left text-xs font-semibold text-[#6C42B8] hover:bg-[#6C42B8]/10"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>Sign Out</span>
          </button>
        </nav>
      </aside>
    </>
  );
};
