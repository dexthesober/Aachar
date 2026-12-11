import React, { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import { onAuthStateChanged } from 'firebase/auth';
import { ArrowLeft, Lock, Shield } from 'lucide-react';
import { siteConfig } from './config/site';
import { can, canAny, PERMISSIONS, type AdminPermission } from './lib/admin/permissions';
import { validateCallbackUrl } from './lib/auth/redirect';
import { auth } from './lib/firebase';
import { t } from './lib/i18n';
import type { ProductDTO } from './lib/catalog';
import { isNoIndexRoute } from './lib/seo/canonical';
import { useStore, initCrossTabStoreSync } from './store/useStore';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Header } from './components/Header';
import { Footer } from './components/Footer';
import { CartDrawer } from './components/CartDrawer';
import { SearchModal } from './components/SearchModal';
import { ToastContainer } from './components/ToastContainer';
import { OfflineIndicator } from './components/PWAInstallButton';
import { AnnouncementBar } from './components/layout/AnnouncementBar';
import { MobileBottomNav } from './components/layout/MobileBottomNav';
import type { AccountSection } from './components/account/AccountSidebar';
import { AnalyticsScripts } from './components/shared/AnalyticsScripts';
import { BackToTop } from './components/shared/BackToTop';
import { BrandLoader } from './components/shared/BrandLoader';
import { CookieConsentBanner } from './components/shared/CookieConsentBanner';
import { LanguageSwitcher } from './components/shared/LanguageSwitcher';
import { PageTransition } from './components/shared/MotionPrimitives';
import { NewsletterPopup } from './components/shared/NewsletterPopup';
import { WhatsAppButton } from './components/shared/WhatsAppButton';

import { HomePage, type HomeCategory, type HomeData } from './pages/HomePage';
import { ShopPage } from './pages/ShopPage';
import { SearchPage } from './pages/SearchPage';
import { ProductDetailPage } from './pages/ProductDetailPage';
import { CartPage } from './pages/CartPage';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { ResetPasswordPage } from './pages/ResetPasswordPage';
import { VerifyEmailPage } from './pages/VerifyEmailPage';
import { VerifyPhonePage } from './pages/VerifyPhonePage';
import { UnauthorizedPage } from './pages/UnauthorizedPage';
import { ForbiddenPage } from './pages/ForbiddenPage';
import { MaintenancePage } from './pages/MaintenancePage';
import { ServerErrorPage } from './pages/ServerErrorPage';
import { AdminLayout, ADMIN_NAV_ITEMS } from './components/admin/AdminLayout';
import { NotFoundPage } from './pages/NotFoundPage';

const WishlistPage = lazy(() =>
  import('./pages/WishlistPage').then((m) => ({ default: m.WishlistPage }))
);
const CheckoutPage = lazy(() =>
  import('./pages/CheckoutPage').then((m) => ({ default: m.CheckoutPage }))
);
const OrderSuccessPage = lazy(() =>
  import('./pages/OrderSuccessPage').then((m) => ({ default: m.OrderSuccessPage }))
);
const OrderFailurePage = lazy(() =>
  import('./pages/OrderFailurePage').then((m) => ({ default: m.OrderFailurePage }))
);
const AccountPage = lazy(() =>
  import('./pages/AccountPage').then((m) => ({ default: m.AccountPage }))
);
const OrderDetailPage = lazy(() =>
  import('./pages/OrderDetailPage').then((m) => ({ default: m.OrderDetailPage }))
);
const TrackOrderPage = lazy(() =>
  import('./pages/TrackOrderPage').then((m) => ({ default: m.TrackOrderPage }))
);
const AboutPage = lazy(() => import('./pages/AboutPage').then((m) => ({ default: m.AboutPage })));
const ContactPage = lazy(() =>
  import('./pages/ContactPage').then((m) => ({ default: m.ContactPage }))
);
const BlogPage = lazy(() => import('./pages/BlogPage').then((m) => ({ default: m.BlogPage })));
const WholesalePage = lazy(() =>
  import('./pages/WholesalePage').then((m) => ({ default: m.WholesalePage }))
);
const FaqPolicyPage = lazy(() =>
  import('./pages/FaqPolicyPage').then((m) => ({ default: m.FaqPolicyPage }))
);
const AccessibilityPage = lazy(() =>
  import('./pages/AccessibilityPage').then((m) => ({ default: m.AccessibilityPage }))
);
const NewsletterPage = lazy(() =>
  import('./pages/NewsletterPage').then((m) => ({ default: m.NewsletterPage }))
);
const KitchenWorldPage = lazy(() =>
  import('./pages/KitchenWorldPage').then((m) => ({ default: m.KitchenWorldPage }))
);
const AdminDashboardPage = lazy(() =>
  import('./pages/admin/AdminDashboardPage').then((m) => ({ default: m.AdminDashboardPage }))
);
const AdminOrdersPage = lazy(() =>
  import('./pages/admin/AdminOrdersPage').then((m) => ({ default: m.AdminOrdersPage }))
);
const AdminOrderDetailPage = lazy(() =>
  import('./pages/admin/AdminOrderDetailPage').then((m) => ({ default: m.AdminOrderDetailPage }))
);
const AdminProductsPage = lazy(() =>
  import('./pages/admin/AdminProductsPage').then((m) => ({ default: m.AdminProductsPage }))
);
const AdminCategoriesPage = lazy(() =>
  import('./pages/admin/AdminCategoriesPage').then((m) => ({ default: m.AdminCategoriesPage }))
);
const AdminInventoryPage = lazy(() =>
  import('./pages/admin/AdminInventoryPage').then((m) => ({ default: m.AdminInventoryPage }))
);
const AdminCouponsPage = lazy(() =>
  import('./pages/admin/AdminCouponsPage').then((m) => ({ default: m.AdminCouponsPage }))
);
const AdminContentPage = lazy(() =>
  import('./pages/admin/AdminContentPage').then((m) => ({ default: m.AdminContentPage }))
);
const AdminCustomersPage = lazy(() =>
  import('./pages/admin/AdminCustomersPage').then((m) => ({ default: m.AdminCustomersPage }))
);
const AdminReviewsPage = lazy(() =>
  import('./pages/admin/AdminReviewsPage').then((m) => ({ default: m.AdminReviewsPage }))
);
const AdminEnquiriesPage = lazy(() =>
  import('./pages/admin/AdminEnquiriesPage').then((m) => ({ default: m.AdminEnquiriesPage }))
);
const AdminReportsPage = lazy(() =>
  import('./pages/admin/AdminReportsPage').then((m) => ({ default: m.AdminReportsPage }))
);
const AdminSettingsPage = lazy(() =>
  import('./pages/admin/AdminSettingsPage').then((m) => ({ default: m.AdminSettingsPage }))
);
const AdminStaffPage = lazy(() =>
  import('./pages/admin/AdminStaffPage').then((m) => ({ default: m.AdminStaffPage }))
);
const AdminAuditLogPage = lazy(() =>
  import('./pages/admin/AdminAuditLogPage').then((m) => ({ default: m.AdminAuditLogPage }))
);

function AppShell() {
  const { lang, user, authInitialized, setAuth, restoreSession } = useStore();
  const [locationUrl, setLocationUrl] = useState(
    () => `${window.location.pathname}${window.location.search}`
  );
  const [homeData, setHomeData] = useState<HomeData | null>(null);
  const [catalogProducts, setCatalogProducts] = useState<ProductDTO[]>([]);
  const [catalogCategories, setCatalogCategories] = useState<HomeCategory[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  const navigate = useCallback((to: string) => {
    const normalized = to.startsWith('/') ? to : `/${to}`;
    window.history.pushState({}, '', normalized);
    setLocationUrl(normalized);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // Sync <html lang="..."> with active EN/HI preference
  useEffect(() => {
    document.documentElement.lang = lang === 'hi' ? 'hi' : 'en';
  }, [lang]);

  useEffect(() => {
    const onPop = () => {
      setLocationUrl(`${window.location.pathname}${window.location.search}`);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // Case A Google Maps Quota & Auth Error Listener
  useEffect(() => {
    const handleQuota = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuota);
  }, []);

  // Cross-tab Zustand localStorage sync, cookie session hydration & initial guest cart check
  useEffect(() => {
    const cleanupCrossTab = initCrossTabStoreSync();
    void restoreSession().then(() => {
      if (!useStore.getState().user && useStore.getState().cart.length > 0) {
        void useStore.getState().revalidateCartOnLoad();
      }
    });
    return cleanupCrossTab;
  }, [restoreSession]);

  // Sync Firebase auth session if user signed in via Google without overwriting existing DB session
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) return;
      if (useStore.getState().user) return;
      try {
        const token = await fbUser.getIdToken();
        const res = await fetch('/api/auth/me', {
          credentials: 'include',
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await res.json();
        if (res.ok && data.user) {
          setAuth(data.user, token);
          void useStore.getState().mergeGuestSessionOnLogin(token, data.user.id);
        }
      } catch {
        // Non-blocking
      }
    });
    return () => unsub();
  }, [setAuth]);

  // Load Storefront, Catalog & Public Store Settings from Cloud SQL API
  useEffect(() => {
    let active = true;
    setLoadingCatalog(true);
    Promise.all([
      fetch('/api/home').then((r) => (r.ok ? r.json() : null)),
      fetch('/api/products').then((r) => (r.ok ? r.json() : null)),
      fetch('/api/settings/public').then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([homeJson, prodJson, pubCfg]) => {
        if (!active) return;
        if (homeJson) setHomeData(homeJson);
        if (prodJson) {
          setCatalogProducts(prodJson.products ?? []);
          setCatalogCategories(prodJson.categories ?? []);
        }
        if (pubCfg) {
          setMaintenanceMode(Boolean(pubCfg.maintenanceMode));
        }
      })
      .finally(() => {
        if (active) setLoadingCatalog(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const parsedUrl = new URL(locationUrl, siteConfig.url);
  const pathname = parsedUrl.pathname;
  const searchParams = parsedUrl.searchParams;
  const callbackParam = searchParams.get('callbackUrl');

  const isAccountPath = pathname === '/account' || pathname.startsWith('/account/');
  const isLoginOrRegister = pathname === '/login' || pathname === '/register' || pathname === '/auth';

  // Route Guards: redirect unauthenticated /account* to /login?callbackUrl=... and authenticated guests away from /login or /register
  useEffect(() => {
    if (!authInitialized) return;
    if (isAccountPath && !user) {
      navigate(`/login?callbackUrl=${encodeURIComponent(locationUrl)}`);
      return;
    }
    if (isLoginOrRegister && user) {
      const dest = validateCallbackUrl(callbackParam, '/account');
      navigate(dest);
    }
  }, [authInitialized, user, isAccountPath, isLoginOrRegister, locationUrl, callbackParam, navigate]);

  const isAuthShell =
    pathname === '/auth' ||
    pathname === '/login' ||
    pathname === '/register' ||
    pathname === '/forgot-password' ||
    pathname.startsWith('/reset-password') ||
    pathname.startsWith('/verify-email') ||
    pathname === '/verify-phone';

  const isAdminShell = pathname === '/admin' || pathname.startsWith('/admin/');
  const isCheckoutShell = pathname === '/checkout';
  const shouldForceNoIndex = isAdminShell || isNoIndexRoute(pathname, parsedUrl.search);

  // Ensure transactional/private/filtered routes always carry noindex, nofollow for search crawlers
  useEffect(() => {
    if (!shouldForceNoIndex) return;
    const metaId = 'rana-route-robots';
    let meta = document.getElementById(metaId) as HTMLMetaElement | null;
    if (!meta) {
      meta = document.createElement('meta');
      meta.id = metaId;
      meta.name = 'robots';
      document.head.appendChild(meta);
    }
    meta.content = 'noindex, nofollow';
    return () => {
      document.getElementById(metaId)?.remove();
    };
  }, [shouldForceNoIndex]);

  const resolveAccountSection = (): AccountSection => {
    if (pathname === '/account/orders') return 'orders';
    if (pathname === '/account/addresses') return 'addresses';
    if (pathname === '/account/wishlist') return 'wishlist';
    if (pathname === '/account/reviews') return 'reviews';
    if (pathname === '/account/profile') return 'profile';
    const legacyTab = searchParams.get('tab');
    if (legacyTab === 'orders') return 'orders';
    if (legacyTab === 'addresses') return 'addresses';
    if (legacyTab === 'wishlist') return 'wishlist';
    if (legacyTab === 'profile') return 'profile';
    return 'overview';
  };

  const renderPage = () => {
    if (pathname === '/') {
      return <HomePage data={homeData} loading={loadingCatalog} onNavigate={navigate} />;
    }
    if (pathname === '/shop' || pathname.startsWith('/shop/')) {
      return (
        <ShopPage
          currentUrl={locationUrl}
          categories={catalogCategories}
          onNavigate={navigate}
        />
      );
    }
    if (pathname === '/search') {
      return (
        <SearchPage
          currentUrl={locationUrl}
          categories={catalogCategories}
          onNavigate={navigate}
        />
      );
    }
    if (pathname.startsWith('/product/')) {
      const slug = pathname.replace('/product/', '').split('/')[0];
      return (
        <ProductDetailPage
          slug={slug}
          initialVariant={searchParams.get('variant') || ''}
          catalogProducts={catalogProducts}
          onNavigate={navigate}
        />
      );
    }
    if (pathname === '/cart') {
      return <CartPage onNavigate={navigate} catalogProducts={catalogProducts} />;
    }
    if (pathname === '/wishlist') {
      return (
        <WishlistPage
          shareToken={searchParams.get('share') || undefined}
          shareIdsParam={searchParams.get('shareIds') || undefined}
          onNavigate={navigate}
        />
      );
    }
    if (pathname === '/checkout') {
      return <CheckoutPage onNavigate={navigate} />;
    }
    if (pathname.startsWith('/order/success/')) {
      const orderNum = decodeURIComponent(pathname.replace('/order/success/', '').split('/')[0]);
      return (
        <OrderSuccessPage
          orderNumber={orderNum}
          initialToken={searchParams.get('token') || ''}
          onNavigate={navigate}
        />
      );
    }
    if (pathname.startsWith('/order-success/')) {
      const orderNum = decodeURIComponent(pathname.replace('/order-success/', '').split('/')[0]);
      return (
        <OrderSuccessPage
          orderNumber={orderNum}
          initialToken={searchParams.get('token') || ''}
          onNavigate={navigate}
        />
      );
    }
    if (pathname === '/order/failure' || pathname.startsWith('/order/failure/')) {
      const pathNum = pathname.startsWith('/order/failure/')
        ? decodeURIComponent(pathname.replace('/order/failure/', '').split('/')[0])
        : '';
      const orderNum = pathNum || searchParams.get('orderNumber') || '';
      return (
        <OrderFailurePage
          orderNumber={orderNum}
          initialToken={searchParams.get('token') || ''}
          onNavigate={navigate}
        />
      );
    }
    if (pathname.startsWith('/order-failure/')) {
      const orderNum = decodeURIComponent(pathname.replace('/order-failure/', '').split('/')[0]);
      return (
        <OrderFailurePage
          orderNumber={orderNum}
          initialToken={searchParams.get('token') || ''}
          onNavigate={navigate}
        />
      );
    }

    // Dedicated Phase 6 Auth Routes
    if (pathname === '/login') {
      if (authInitialized && user) return <BrandLoader label="Opening your pantry account..." />;
      return <LoginPage callbackUrl={callbackParam} onNavigate={navigate} />;
    }
    if (pathname === '/register') {
      if (authInitialized && user) return <BrandLoader label="Opening your pantry account..." />;
      return <RegisterPage callbackUrl={callbackParam} onNavigate={navigate} />;
    }
    if (pathname === '/auth') {
      if (authInitialized && user) return <BrandLoader label="Opening your pantry account..." />;
      return searchParams.get('mode') === 'register' ? (
        <RegisterPage callbackUrl={callbackParam} onNavigate={navigate} />
      ) : (
        <LoginPage callbackUrl={callbackParam} onNavigate={navigate} />
      );
    }
    if (pathname === '/forgot-password') {
      return <ForgotPasswordPage onNavigate={navigate} />;
    }
    if (pathname === '/reset-password' || pathname.startsWith('/reset-password/')) {
      const token = pathname.startsWith('/reset-password/')
        ? decodeURIComponent(pathname.replace('/reset-password/', '').split('/')[0])
        : searchParams.get('token') || '';
      return <ResetPasswordPage token={token} onNavigate={navigate} />;
    }
    if (pathname === '/verify-email' || pathname.startsWith('/verify-email/')) {
      const token = pathname.startsWith('/verify-email/')
        ? decodeURIComponent(pathname.replace('/verify-email/', '').split('/')[0])
        : searchParams.get('token') || '';
      return (
        <VerifyEmailPage
          token={token}
          previewToken={searchParams.get('preview') || undefined}
          callbackUrl={callbackParam}
          onNavigate={navigate}
        />
      );
    }
    if (pathname === '/verify-phone') {
      return <VerifyPhonePage callbackUrl={callbackParam} onNavigate={navigate} />;
    }
    if (pathname === '/401') {
      return <UnauthorizedPage callbackUrl={callbackParam || '/account'} onNavigate={navigate} />;
    }
    if (pathname === '/403') {
      return <ForbiddenPage onNavigate={navigate} />;
    }

    // Protected Customer Account Dashboard & Order Detail Routes
    if (pathname.startsWith('/account/orders/')) {
      if (!authInitialized || !user) {
        return <BrandLoader label="Verifying your pantry session..." />;
      }
      const orderNum = decodeURIComponent(pathname.replace('/account/orders/', '').split('/')[0]);
      return (
        <OrderDetailPage
          orderNumber={orderNum}
          catalogProducts={catalogProducts}
          onNavigate={navigate}
        />
      );
    }
    if (isAccountPath) {
      if (!authInitialized || !user) {
        return <BrandLoader label="Verifying your pantry session..." />;
      }
      return (
        <AccountPage
          section={resolveAccountSection()}
          products={catalogProducts}
          onNavigate={navigate}
        />
      );
    }

    if (pathname === '/track-order') {
      return (
        <TrackOrderPage
          initialOrderNumber={searchParams.get('orderNumber') || ''}
          initialToken={searchParams.get('token') || ''}
        />
      );
    }
    if (pathname === '/about') {
      return <AboutPage onNavigate={navigate} />;
    }
    if (pathname === '/contact') {
      return <ContactPage />;
    }
    if (pathname === '/blog') {
      return <BlogPage onNavigate={navigate} />;
    }
    if (pathname.startsWith('/blog/category/')) {
      const cat = decodeURIComponent(pathname.replace('/blog/category/', '').split('/')[0]);
      return <BlogPage categoryFilter={cat} onNavigate={navigate} />;
    }
    if (pathname.startsWith('/blog/tag/')) {
      const tag = decodeURIComponent(pathname.replace('/blog/tag/', '').split('/')[0]);
      return <BlogPage tagFilter={tag} onNavigate={navigate} />;
    }
    if (pathname.startsWith('/blog/')) {
      const slug = decodeURIComponent(pathname.replace('/blog/', '').split('/')[0]);
      return (
        <BlogPage
          slug={slug}
          previewToken={searchParams.get('preview') || undefined}
          onNavigate={navigate}
        />
      );
    }
    if (pathname === '/wholesale') {
      return <WholesalePage />;
    }
    if (pathname === '/faq') {
      return <FaqPolicyPage mode="faq" onNavigate={navigate} />;
    }
    if (pathname === '/policies/shipping') {
      return <FaqPolicyPage mode="shipping" onNavigate={navigate} />;
    }
    if (pathname === '/policies/returns') {
      return <FaqPolicyPage mode="returns" onNavigate={navigate} />;
    }
    if (pathname === '/policies/privacy') {
      return <FaqPolicyPage mode="privacy" onNavigate={navigate} />;
    }
    if (pathname === '/policies/terms') {
      return <FaqPolicyPage mode="terms" onNavigate={navigate} />;
    }
    if (pathname === '/policies/cancellation') {
      return <FaqPolicyPage mode="cancellation" onNavigate={navigate} />;
    }
    if (pathname === '/policies/cookies') {
      return <FaqPolicyPage mode="cookies" onNavigate={navigate} />;
    }
    if (pathname === '/accessibility') {
      return <AccessibilityPage onNavigate={navigate} />;
    }
    if (pathname === '/newsletter/confirm') {
      return (
        <NewsletterPage
          mode="confirm"
          token={searchParams.get('token') || ''}
          onNavigate={navigate}
        />
      );
    }
    if (pathname === '/newsletter/preferences') {
      return (
        <NewsletterPage
          mode="preferences"
          token={searchParams.get('token') || ''}
          onNavigate={navigate}
        />
      );
    }
    if (pathname === '/maintenance') {
      return <MaintenancePage onNavigate={navigate} />;
    }
    if (pathname === '/500') {
      return <ServerErrorPage onNavigate={navigate} />;
    }
    if (pathname === '/kitchen-world') {
      return <KitchenWorldPage />;
    }
    if (isAdminShell) {
      const renderForbiddenPanel = (requiredPerm: string) => {
        const firstAllowed = ADMIN_NAV_ITEMS.find((item) => can(user, item.permission));
        return (
          <div className="mx-auto max-w-lg rounded-xl border border-[#D8C7FA] bg-white p-8 text-center shadow-sm">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#6C42B8]/10 text-[#6C42B8]">
              <Lock className="h-6 w-6" />
            </div>
            <h1 className="font-serif text-xl font-bold text-[#0B0A0F]">
              403 · Permission Required
            </h1>
            <p className="mt-2 text-xs text-[#4A435C]">
              Your account role (<span className="font-mono">{user?.role}</span>) does not include{' '}
              <span className="font-mono font-semibold">{requiredPerm}</span>.
            </p>
            <div className="mt-5 flex justify-center gap-3">
              {firstAllowed && (
                <button
                  type="button"
                  onClick={() => navigate(firstAllowed.href)}
                  className="rounded-md bg-[#6C42B8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#55309A]"
                >
                  Open {firstAllowed.label}
                </button>
              )}
              <button
                type="button"
                onClick={() => navigate('/')}
                className="rounded-md border border-[#D8C7FA] px-4 py-2 text-xs font-semibold text-[#0B0A0F] hover:bg-[#FAF9F6]"
              >
                View Storefront
              </button>
            </div>
          </div>
        );
      };

      const checkPerm = (perm: AdminPermission | AdminPermission[], element: React.ReactNode) => {
        const list = Array.isArray(perm) ? perm : [perm];
        if (!canAny(user, list)) {
          return renderForbiddenPanel(list.join(' or '));
        }
        return element;
      };

      if (pathname === '/admin' || pathname === '/admin/') {
        return checkPerm(PERMISSIONS.DASHBOARD_VIEW, <AdminDashboardPage onNavigate={navigate} />);
      }
      if (pathname === '/admin/orders') {
        return checkPerm(
          PERMISSIONS.ORDERS_VIEW,
          <AdminOrdersPage currentUrl={locationUrl} onNavigate={navigate} />
        );
      }
      if (pathname.startsWith('/admin/orders/')) {
        const orderNumber = decodeURIComponent(pathname.replace('/admin/orders/', '').split('/')[0]);
        return checkPerm(
          PERMISSIONS.ORDERS_VIEW,
          <AdminOrderDetailPage orderNumber={orderNumber} onNavigate={navigate} />
        );
      }
      if (pathname === '/admin/products') {
        return checkPerm(
          PERMISSIONS.PRODUCTS_VIEW,
          <AdminProductsPage currentUrl={locationUrl} />
        );
      }
      if (pathname === '/admin/categories') {
        return checkPerm(PERMISSIONS.CATEGORIES_EDIT, <AdminCategoriesPage />);
      }
      if (pathname === '/admin/inventory') {
        return checkPerm(
          [PERMISSIONS.PRODUCTS_VIEW, PERMISSIONS.INVENTORY_EDIT],
          <AdminInventoryPage />
        );
      }
      if (pathname === '/admin/coupons') {
        return checkPerm(PERMISSIONS.COUPONS_EDIT, <AdminCouponsPage />);
      }
      if (pathname === '/admin/content') {
        return checkPerm(PERMISSIONS.CONTENT_EDIT, <AdminContentPage />);
      }
      if (pathname === '/admin/customers') {
        return checkPerm(
          PERMISSIONS.CUSTOMERS_VIEW,
          <AdminCustomersPage currentUrl={locationUrl} onNavigate={navigate} />
        );
      }
      if (pathname === '/admin/reviews') {
        return checkPerm(PERMISSIONS.REVIEWS_MODERATE, <AdminReviewsPage />);
      }
      if (pathname === '/admin/enquiries') {
        return checkPerm(PERMISSIONS.ENQUIRIES_MANAGE, <AdminEnquiriesPage />);
      }
      if (pathname === '/admin/reports') {
        return checkPerm(PERMISSIONS.REPORTS_VIEW, <AdminReportsPage />);
      }
      if (pathname === '/admin/settings') {
        return checkPerm(PERMISSIONS.SETTINGS_EDIT, <AdminSettingsPage />);
      }
      if (pathname === '/admin/staff') {
        return checkPerm(PERMISSIONS.STAFF_MANAGE, <AdminStaffPage />);
      }
      if (pathname === '/admin/audit-log') {
        return checkPerm(PERMISSIONS.AUDIT_VIEW, <AdminAuditLogPage />);
      }
      return <NotFoundPage onNavigate={navigate} />;
    }
    return <NotFoundPage onNavigate={navigate} />;
  };

  const skipLink = (
    <a
      href="#main-content"
      className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[100] focus:rounded-md focus:bg-[#6C42B8] focus:px-4 focus:py-2 focus:text-xs focus:font-semibold focus:text-white focus:shadow-lg"
    >
      {t(lang, 'skipToContent')}
    </a>
  );

  /* Layout Group 0: Scheduled Maintenance Screen */
  if (
    pathname === '/maintenance' ||
    (maintenanceMode && !isAdminShell && pathname !== '/login')
  ) {
    return (
      <>
        <MaintenancePage onNavigate={navigate} />
        <ToastContainer />
      </>
    );
  }

  /* Layout Group 1: Minimal Auth Chrome (/login, /register, /forgot-password, /reset-password, /verify-*) */
  if (isAuthShell) {
    return (
      <div className="flex min-h-screen flex-col bg-[#FAF9F6] text-[#0B0A0F]">
        {skipLink}
        <OfflineIndicator />
        <header className="sticky top-0 z-40 border-b border-white/65 glass-header">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-6">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                navigate('/');
              }}
              className="font-serif text-xl font-bold text-[#0B0A0F]"
            >
              {t(lang, 'brand')}
            </a>
            <div className="flex items-center gap-3">
              <LanguageSwitcher compact />
              <a
                href="/"
                onClick={(e) => {
                  e.preventDefault();
                  navigate('/');
                }}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#4A435C] hover:text-[#6C42B8]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span className="hidden xs:inline sm:inline">Storefront</span>
              </a>
            </div>
          </div>
        </header>
        <main id="main-content" className="flex-1">
          <PageTransition routeKey={pathname}>
            <Suspense fallback={<BrandLoader />}>{renderPage()}</Suspense>
          </PageTransition>
        </main>
        <footer className="border-t border-[#D8C7FA] bg-[#F4F1EB] px-4 py-4 text-center text-xs text-[#4A435C]">
          © {new Date().getFullYear()} {siteConfig.legalName} · FSSAI {siteConfig.fssaiNumber}
        </footer>
        <ToastContainer />
      </div>
    );
  }

  /* Layout Group 2: Dedicated Admin Shell (/admin/*) */
  if (isAdminShell) {
    return (
      <>
        <OfflineIndicator />
        <AdminLayout currentPath={locationUrl} onNavigate={navigate}>
          <Suspense fallback={<BrandLoader />}>{renderPage()}</Suspense>
        </AdminLayout>
        <ToastContainer />
      </>
    );
  }

  /* Layout Group 2.5: Distraction-Free Checkout Shell (/checkout) */
  if (isCheckoutShell) {
    return (
      <div className="flex min-h-screen flex-col bg-[#FAF9F6] text-[#0B0A0F]">
        {skipLink}
        <OfflineIndicator />
        <header className="sticky top-0 z-40 border-b border-white/65 glass-header">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-3 sm:gap-4 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-2.5 sm:gap-4">
              <a
                href="/cart"
                onClick={(e) => {
                  e.preventDefault();
                  navigate('/cart');
                }}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#4A435C] hover:text-[#6C42B8] whitespace-nowrap"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Back to Bag</span>
              </a>
              <span className="h-4 w-px bg-[#D8C7FA]" aria-hidden="true" />
              <a
                href="/"
                onClick={(e) => {
                  e.preventDefault();
                  navigate('/');
                }}
                className="truncate font-serif text-lg sm:text-xl font-bold text-[#0B0A0F]"
              >
                {t(lang, 'brand')}
              </a>
            </div>
            <div className="flex shrink-0 items-center gap-2.5 sm:gap-4 text-xs">
              <LanguageSwitcher compact />
              <span className="hidden items-center gap-1.5 font-mono text-[11px] font-semibold text-[#6C42B8] md:inline-flex">
                <Shield className="h-3.5 w-3.5" />
                <span>256-Bit Encrypted Checkout</span>
              </span>
              <a
                href="/contact"
                onClick={(e) => {
                  e.preventDefault();
                  navigate('/contact');
                }}
                className="hidden sm:inline font-semibold text-[#4A435C] hover:text-[#6C42B8]"
              >
                Need help?
              </a>
            </div>
          </div>
        </header>
        <main id="main-content" className="flex-1">
          <Suspense fallback={<BrandLoader />}>{renderPage()}</Suspense>
        </main>
        <ToastContainer />
      </div>
    );
  }

  const hideMobileWhatsapp = pathname.startsWith('/product/');

  /* Layout Group 3: Full Storefront / Shop Chrome */
  return (
    <div className="flex min-h-screen flex-col bg-[#FAF9F6] text-[#0B0A0F]">
      {skipLink}

      {/* Case A Mandatory Google Maps Quota Exceeded Sticky Banner */}
      {mapsQuotaExceeded && (
        <div
          role="alert"
          className="sticky top-0 z-50 border-b border-amber-300 bg-amber-100 px-4 py-2.5 text-center text-xs text-amber-950"
        >
          <strong>Google Maps quota notice:</strong> Interactive map quota has been reached for
          this preview key.{' '}
          <a
            href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold underline"
          >
            Learn how to configure billing or resolve quota errors
          </a>
          .
        </div>
      )}

      <OfflineIndicator />

      <AnnouncementBar messages={homeData?.settings?.announcements} />

      <Header
        currentPath={locationUrl}
        onNavigate={navigate}
        categories={catalogCategories}
        products={catalogProducts}
      />

      <main id="main-content" className="flex-1">
        <PageTransition routeKey={pathname}>
          <Suspense fallback={<BrandLoader />}>{renderPage()}</Suspense>
        </PageTransition>
      </main>

      <Footer onNavigate={navigate} />

      <MobileBottomNav currentPath={locationUrl} onNavigate={navigate} />

      <CartDrawer
        onNavigate={navigate}
        bestsellers={
          homeData?.bestsellers?.length
            ? homeData.bestsellers
            : catalogProducts.filter((p) => p.isBestseller).slice(0, 4)
        }
      />
      <SearchModal products={catalogProducts} onNavigate={navigate} />
      <CookieConsentBanner onNavigate={navigate} />
      <AnalyticsScripts />
      <NewsletterPopup currentPath={pathname} />
      <BackToTop />
      <WhatsAppButton hideOnMobileProduct={hideMobileWhatsapp} />
      <ToastContainer />
    </div>
  );
}

export default function App() {
  const mapsApiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;

  return (
    <ErrorBoundary>
      {mapsApiKey ? (
        <APIProvider apiKey={mapsApiKey} libraries={['places', 'marker']}>
          <AppShell />
        </APIProvider>
      ) : (
        <AppShell />
      )}
    </ErrorBoundary>
  );
}
