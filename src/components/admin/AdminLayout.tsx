import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BarChart3,
  Bell,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileText,
  FolderTree,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  MessageSquare,
  Package,
  Search,
  Settings,
  Shield,
  ShoppingBag,
  Star,
  Ticket,
  Users,
  UserCog,
  Warehouse,
  X,
} from 'lucide-react';
import { can, PERMISSIONS, type AdminPermission } from '../../lib/admin/permissions';
import { isAdminRole } from '../../lib/auth/guards';
import { buildAuthHeaders, useStore } from '../../store/useStore';
import { BrandLoader } from '../shared/BrandLoader';

export interface AdminNavItem {
  href: string;
  label: string;
  icon: React.FC<{ className?: string }>;
  permission: AdminPermission;
}

export const ADMIN_NAV_ITEMS: AdminNavItem[] = [
  { href: '/admin', label: 'Dashboard', icon: LayoutDashboard, permission: PERMISSIONS.DASHBOARD_VIEW },
  { href: '/admin/orders', label: 'Orders & Returns', icon: ShoppingBag, permission: PERMISSIONS.ORDERS_VIEW },
  { href: '/admin/products', label: 'Products', icon: Package, permission: PERMISSIONS.PRODUCTS_VIEW },
  { href: '/admin/categories', label: 'Categories', icon: FolderTree, permission: PERMISSIONS.CATEGORIES_EDIT },
  { href: '/admin/inventory', label: 'Inventory & Expiry', icon: Warehouse, permission: PERMISSIONS.PRODUCTS_VIEW },
  { href: '/admin/coupons', label: 'Coupons', icon: Ticket, permission: PERMISSIONS.COUPONS_EDIT },
  { href: '/admin/content', label: 'Content & CMS', icon: FileText, permission: PERMISSIONS.CONTENT_EDIT },
  { href: '/admin/customers', label: 'Customers', icon: Users, permission: PERMISSIONS.CUSTOMERS_VIEW },
  { href: '/admin/reviews', label: 'Reviews', icon: Star, permission: PERMISSIONS.REVIEWS_MODERATE },
  { href: '/admin/enquiries', label: 'Enquiries', icon: MessageSquare, permission: PERMISSIONS.ENQUIRIES_MANAGE },
  { href: '/admin/reports', label: 'Reports & GST', icon: BarChart3, permission: PERMISSIONS.REPORTS_VIEW },
  { href: '/admin/settings', label: 'Store Settings', icon: Settings, permission: PERMISSIONS.SETTINGS_EDIT },
  { href: '/admin/staff', label: 'Staff & Roles', icon: UserCog, permission: PERMISSIONS.STAFF_MANAGE },
  { href: '/admin/audit-log', label: 'Audit Log', icon: Activity, permission: PERMISSIONS.AUDIT_VIEW },
];

interface SearchResults {
  orders: Array<{ id: number; orderNumber: string; customerName: string; orderStatus: string; totalAmount: number }>;
  products: Array<{ id: number; name: string; slug: string; active: boolean }>;
  customers: Array<{ id: number; name: string; email: string; role: string }>;
}

interface NotificationItem {
  id: string;
  label: string;
  href: string;
}

interface AdminLayoutProps {
  currentPath: string;
  onNavigate: (path: string) => void;
  children: React.ReactNode;
}

export const AdminLayout: React.FC<AdminLayoutProps> = ({
  currentPath,
  onNavigate,
  children,
}) => {
  const { user, sessionToken, authInitialized, setAuth, logout, pushToast } = useStore();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  // Global search
  const [searchQ, setSearchQ] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResults | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);

  // Notifications
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const notifBoxRef = useRef<HTMLDivElement | null>(null);

  // Inline admin login form
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  const visibleNav = useMemo(
    () => ADMIN_NAV_ITEMS.filter((item) => can(user, item.permission)),
    [user]
  );

  useEffect(() => {
    setMobileOpen(false);
    setSearchOpen(false);
    setNotifOpen(false);
  }, [currentPath]);

  // Close search and notification dropdowns on outside click or Escape
  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
      if (notifBoxRef.current && !notifBoxRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSearchOpen(false);
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  // Load notifications for staff/admin
  useEffect(() => {
    if (!user || !isAdminRole(user.role)) return;
    if (!can(user, PERMISSIONS.DASHBOARD_VIEW)) return;
    let active = true;
    fetch('/api/admin/dashboard?preset=30d', {
      credentials: 'include',
      headers: buildAuthHeaders(sessionToken),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && d?.notifications) {
          setNotifications(d.notifications);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user, sessionToken, currentPath]);

  // Debounced topbar search
  useEffect(() => {
    if (!user || !isAdminRole(user.role)) return;
    const trimmed = searchQ.trim();
    if (trimmed.length < 2) {
      setSearchResults(null);
      return;
    }
    const timer = setTimeout(() => {
      fetch(`/api/admin/search?q=${encodeURIComponent(trimmed)}`, {
        credentials: 'include',
        headers: buildAuthHeaders(sessionToken),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data) {
            setSearchResults(data);
            setSearchOpen(true);
          }
        })
        .catch(() => {});
    }, 220);
    return () => clearTimeout(timer);
  }, [searchQ, user, sessionToken]);

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginBusy(true);
    setLoginError(null);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password, rememberMe: true }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.user) {
        setLoginError(data.error || 'Invalid credentials.');
        return;
      }
      if (!isAdminRole(data.user.role)) {
        setLoginError('This account does not have store admin or staff access.');
        return;
      }
      setAuth(data.user, data.token || 'cookie-session');
      setEmail('');
      setPassword('');
      pushToast(`Signed in as ${data.user.name}`, 'success');
    } catch {
      setLoginError('Unable to reach server. Please retry.');
    } finally {
      setLoginBusy(false);
    }
  };

  if (!authInitialized) {
    return (
      <div className="min-h-screen bg-[#FAF9F6] flex items-center justify-center">
        <BrandLoader label="Verifying store console session..." />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-[#FAF9F6] px-4 py-12 flex flex-col items-center justify-center">
        <div className="w-full max-w-md rounded-xl border border-[#D8C7FA] bg-white p-7 shadow-sm space-y-5">
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-[#0B0A0F] p-2.5 text-[#B896FA]">
              <Shield className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-serif text-xl font-bold text-[#0B0A0F]">
                Rana Aachar · Store Console
              </h1>
              <p className="text-xs text-[#4A435C]">Sign in with a super admin or staff account</p>
            </div>
          </div>

          <form onSubmit={handleAdminLogin} className="space-y-4">
            <div>
              <label htmlFor="admin-login-email" className="block text-xs font-semibold text-[#0B0A0F]">
                Staff Email
              </label>
              <input
                id="admin-login-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@ranaaachar.in"
                className="mt-1 w-full rounded-md border border-[#D8C7FA] bg-[#FAF9F6] px-3 py-2 text-sm focus:border-[#6C42B8] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="admin-login-password" className="block text-xs font-semibold text-[#0B0A0F]">
                Password
              </label>
              <input
                id="admin-login-password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="mt-1 w-full rounded-md border border-[#D8C7FA] bg-[#FAF9F6] px-3 py-2 text-sm focus:border-[#6C42B8] focus:outline-none"
              />
            </div>

            {loginError && (
              <p className="rounded-md bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                {loginError}
              </p>
            )}

            <button
              type="submit"
              disabled={loginBusy}
              className="w-full rounded-md bg-[#0B0A0F] px-4 py-2.5 text-sm font-semibold text-[#FAF9F6] hover:bg-[#272335] disabled:opacity-50"
            >
              {loginBusy ? 'Signing in...' : 'Sign In to Console'}
            </button>
          </form>

          <div className="border-t border-[#EFECE6] pt-3 text-center">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="text-xs font-semibold text-[#6C42B8] hover:underline"
            >
              Return to Storefront
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!isAdminRole(user.role)) {
    return (
      <div className="min-h-screen bg-[#FAF9F6] px-4 py-16 flex flex-col items-center justify-center">
        <div className="max-w-md rounded-xl border border-[#D8C7FA] bg-white p-8 text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-rose-50 text-rose-700">
            <Lock className="h-6 w-6" />
          </div>
          <h1 className="font-serif text-2xl font-bold text-[#0B0A0F]">Access Denied (403)</h1>
          <p className="text-sm text-[#4A435C]">
            Signed in as <strong>{user.email}</strong> ({user.role}). Only Super Admins and
            authorized Kitchen Staff can open the Store Console.
          </p>
          <div className="flex justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="rounded-md bg-[#0B0A0F] px-4 py-2 text-xs font-semibold text-[#FAF9F6]"
            >
              Go to Storefront
            </button>
            <button
              type="button"
              onClick={() => void logout()}
              className="rounded-md border border-[#D8C7FA] bg-white px-4 py-2 text-xs font-semibold text-[#0B0A0F]"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  const isNavActive = (href: string) => {
    if (href === '/admin') return currentPath === '/admin' || currentPath === '/admin/';
    return currentPath === href || currentPath.startsWith(`${href}/`);
  };

  const renderNavList = (isCollapsed: boolean) => (
    <nav aria-label="Admin navigation" className="flex-1 space-y-1 overflow-y-auto px-2.5 py-4">
      {visibleNav.map((item) => {
        const Icon = item.icon;
        const active = isNavActive(item.href);
        return (
          <a
            key={item.href}
            href={item.href}
            onClick={(e) => {
              e.preventDefault();
              onNavigate(item.href);
            }}
            title={isCollapsed ? item.label : undefined}
            className={`flex items-center gap-3 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
              active
                ? 'bg-[#D4BFFF] text-[#0B0A0F] shadow-sm'
                : 'text-[#D8CCF2] hover:bg-[#1C1926] hover:text-white'
            }`}
          >
            <Icon className="h-4 w-4 shrink-0" />
            {!isCollapsed && <span className="truncate">{item.label}</span>}
          </a>
        );
      })}
    </nav>
  );

  return (
    <div className="flex min-h-screen bg-[#FAF9F6] text-[#0B0A0F]">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden md:flex flex-col shrink-0 border-r border-[#272335] bg-[#0B0A0F] text-[#FAF9F6] transition-all duration-200 ${
          collapsed ? 'w-[68px]' : 'w-60'
        }`}
      >
        <div className="flex h-14 items-center justify-between border-b border-[#272335] px-3.5">
          {!collapsed && (
            <button
              type="button"
              onClick={() => onNavigate('/admin')}
              className="flex items-center gap-2 text-left"
            >
              <Shield className="h-4 w-4 text-[#B896FA]" />
              <div>
                <p className="font-serif text-sm font-bold leading-none text-[#FAF9F6]">
                  Rana Aachar
                </p>
                <p className="mt-0.5 text-[10px] uppercase tracking-wider text-[#B5A4DE]">
                  Store Console
                </p>
              </div>
            </button>
          )}
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="rounded p-1.5 text-[#B5A4DE] hover:bg-[#1C1926] hover:text-white"
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        </div>

        {renderNavList(collapsed)}

        <div className="border-t border-[#272335] p-3 text-[11px] text-[#B5A4DE]">
          {!collapsed ? (
            <div className="space-y-1">
              <p className="truncate font-semibold text-[#FAF9F6]">{user.name}</p>
              <p className="truncate font-mono text-[10px] uppercase text-[#B896FA]">
                {user.role === 'super_admin' ? 'SUPER_ADMIN' : 'STAFF'}
              </p>
            </div>
          ) : (
            <div className="flex justify-center font-bold text-[#B896FA]">
              {user.name.slice(0, 1).toUpperCase()}
            </div>
          )}
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex w-64 flex-col bg-[#0B0A0F] text-[#FAF9F6]">
            <div className="flex h-14 items-center justify-between border-b border-[#272335] px-4">
              <span className="font-serif text-base font-bold">Rana Aachar Admin</span>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation drawer"
                className="rounded p-1 text-[#B5A4DE]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {renderNavList(false)}
          </aside>
        </div>
      )}

      {/* Main Content Column */}
      <div className="flex min-w-0 flex-1 flex-col overflow-x-hidden">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b border-white/65 px-3 sm:gap-3 sm:px-6">
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 glass-header" />
          <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open admin menu"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/70 bg-white/65 text-[#0B0A0F] backdrop-blur-md md:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>

            <div ref={searchBoxRef} className="relative min-w-0 w-full max-w-sm">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#6D6482]" />
              <input
                type="search"
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
                onFocus={() => {
                  if (searchResults) setSearchOpen(true);
                }}
                placeholder="Search order #, product or customer..."
                aria-label="Global admin search"
                className="w-full rounded-lg border border-white/75 bg-white/65 py-1.5 pl-8 pr-3 text-xs backdrop-blur-md focus:border-[#6C42B8] focus:bg-white focus:outline-none"
              />
              {searchOpen && searchResults && (
                <div className="glass-popover fixed inset-x-3 top-16 z-40 max-h-80 overflow-y-auto rounded-xl border border-[#D8C7FA] p-2 text-xs sm:inset-x-auto sm:absolute sm:left-0 sm:right-0 sm:top-full sm:mt-1">
                  {searchResults.orders.length === 0 &&
                  searchResults.products.length === 0 &&
                  searchResults.customers.length === 0 ? (
                    <p className="p-2 text-center text-[#6D6482]">No matches found.</p>
                  ) : (
                    <div className="space-y-2">
                      {searchResults.orders.length > 0 && (
                        <div>
                          <p className="px-2 py-1 text-[10px] font-bold uppercase text-[#6D6482]">
                            Orders
                          </p>
                          {searchResults.orders.map((o) => (
                            <button
                              key={o.id}
                              type="button"
                              onClick={() => {
                                setSearchOpen(false);
                                onNavigate(`/admin/orders/${encodeURIComponent(o.orderNumber)}`);
                              }}
                              className="flex w-full items-center justify-between rounded px-2 py-1.5 text-left hover:bg-[#FAF9F6]"
                            >
                              <span>
                                <strong className="font-mono">{o.orderNumber}</strong> ·{' '}
                                {o.customerName}
                              </span>
                              <span className="font-mono text-[#6C42B8]">₹{o.totalAmount}</span>
                            </button>
                          ))}
                        </div>
                      )}
                      {searchResults.products.length > 0 && (
                        <div>
                          <p className="px-2 py-1 text-[10px] font-bold uppercase text-[#6D6482]">
                            Products
                          </p>
                          {searchResults.products.map((p) => (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => {
                                setSearchOpen(false);
                                onNavigate(`/admin/products?q=${encodeURIComponent(p.name)}`);
                              }}
                              className="flex w-full items-center justify-between rounded px-2 py-1.5 text-left hover:bg-[#FAF9F6]"
                            >
                              <span className="truncate">{p.name}</span>
                              <span className="text-[10px] text-[#6D6482]">
                                {p.active ? 'Active' : 'Draft'}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                      {searchResults.customers.length > 0 && (
                        <div>
                          <p className="px-2 py-1 text-[10px] font-bold uppercase text-[#6D6482]">
                            Customers
                          </p>
                          {searchResults.customers.map((c) => (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() => {
                                setSearchOpen(false);
                                onNavigate(`/admin/customers?q=${encodeURIComponent(c.email)}`);
                              }}
                              className="flex w-full items-center justify-between rounded px-2 py-1.5 text-left hover:bg-[#FAF9F6]"
                            >
                              <span>{c.name}</span>
                              <span className="text-[11px] text-[#6D6482]">{c.email}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
            {/* Notifications Bell */}
            <div ref={notifBoxRef} className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                aria-expanded={notifOpen}
                aria-haspopup="dialog"
                aria-label={`Action notifications (${notifications.length})`}
                className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/75 bg-white/65 text-[#0B0A0F] backdrop-blur-md transition-colors hover:bg-white/90"
              >
                <Bell className="h-4 w-4" />
                {notifications.length > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#6C42B8] px-1 font-mono text-[10px] font-bold text-white tabular-nums">
                    {notifications.length}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div
                  role="dialog"
                  aria-label="Kitchen action alerts"
                  className="glass-popover fixed inset-x-3 top-16 z-50 max-h-[72vh] overflow-y-auto rounded-2xl border border-[#D8C7FA] p-3.5 sm:inset-x-auto sm:absolute sm:right-0 sm:top-full sm:mt-2 sm:w-80"
                >
                  <div className="mb-2.5 flex items-center justify-between gap-2 border-b border-[#D8C7FA]/80 pb-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="truncate font-serif text-sm font-bold text-[#0B0A0F]">
                        Kitchen Action Alerts
                      </span>
                      {notifications.length > 0 && (
                        <span className="shrink-0 rounded-full bg-[#6C42B8]/12 px-2 py-0.5 font-mono text-[10px] font-bold text-[#6C42B8] tabular-nums">
                          {notifications.length} active
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setNotifOpen(false)}
                      aria-label="Close notifications"
                      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[#4A435C] hover:bg-[#F4F1EB] hover:text-[#0B0A0F]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  {notifications.length === 0 ? (
                    <div className="py-5 text-center">
                      <Bell className="mx-auto mb-1.5 h-5 w-5 text-[#B5A4DE]" />
                      <p className="text-xs font-medium text-[#4A435C]">
                        All kitchen queues are caught up!
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {notifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            setNotifOpen(false);
                            onNavigate(n.href);
                          }}
                          className="flex w-full items-start justify-between gap-2.5 rounded-xl border border-[#D8C7FA]/80 bg-white/95 px-3 py-2.5 text-left text-xs font-medium text-[#0B0A0F] shadow-xs transition-colors hover:border-[#6C42B8]/50 hover:bg-white"
                        >
                          <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#6C42B8]" aria-hidden="true" />
                          <span className="min-w-0 flex-1 break-words leading-snug">{n.label}</span>
                          <ChevronRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#6D6482]" aria-hidden="true" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/');
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/75 bg-white/65 px-2.5 sm:px-3 text-xs font-semibold text-[#0B0A0F] backdrop-blur-md hover:bg-white/90"
            >
              <ExternalLink className="h-3.5 w-3.5 text-[#6C42B8]" />
              <span className="hidden sm:inline">View Storefront</span>
            </a>

            <button
              type="button"
              onClick={() => void logout()}
              aria-label="Sign out"
              title="Sign out"
              className="inline-flex h-9 items-center gap-1 rounded-lg border border-white/75 bg-white/65 px-2.5 text-xs font-semibold text-[#4A435C] backdrop-blur-md hover:border-rose-300 hover:bg-white/90 hover:text-rose-700"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">Logout</span>
            </button>
          </div>
        </header>

        <main id="main-content" className="mx-auto w-full max-w-[1440px] flex-1 p-4 sm:p-6 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
};
