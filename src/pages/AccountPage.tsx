import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Bell,
  Calendar,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Heart,
  KeyRound,
  LogOut,
  Mail,
  MapPin,
  Package,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Smartphone,
  Star,
  Trash2,
  UserCheck,
} from 'lucide-react';
import type { ProductDTO } from '../lib/catalog';
import { formatINR } from '../lib/pricing';
import {
  accountReviewUpdateSchema,
  changeEmailSchema,
  changePasswordSchema,
  profileUpdateSchema,
} from '../lib/validations/auth';
import { buildAuthHeaders, useStore } from '../store/useStore';
import { AccountSidebar, type AccountSection } from '../components/account/AccountSidebar';
import { AddressCard, type AccountAddressDTO } from '../components/account/AddressCard';
import { AddressForm } from '../components/account/AddressForm';
import { ConfirmDialog } from '../components/account/ConfirmDialog';
import { OrderCard, type AccountOrderDTO } from '../components/account/OrderCard';
import { PasswordInput } from '../components/auth/PasswordInput';
import { PasswordStrength } from '../components/auth/PasswordStrength';
import { Skeleton } from '../components/ui/index';
import { WishlistPage } from './WishlistPage';

interface AccountReviewDTO {
  id: number;
  productId: number;
  productName: string;
  productSlug: string;
  productImage: string;
  rating: number;
  title: string;
  comment: string;
  status: string;
  verifiedPurchase: boolean;
  helpfulCount: number;
  createdAt: string;
}

interface SecurityEventDTO {
  id: number;
  eventType: string;
  ipAddress: string;
  createdAt: string;
}

interface ActiveSessionDTO {
  id: number;
  lastActiveAt: string;
  userAgent: string;
}

interface DashboardStats {
  totalOrders: number;
  activeOrdersCount: number;
  totalSpent: number;
  savedAddressesCount: number;
  wishlistCount: number;
  reviewCount: number;
  activeSessionsCount: number;
}

interface AccountPageProps {
  section?: AccountSection;
  products: ProductDTO[];
  onNavigate: (path: string) => void;
}

const ORDER_STATUS_FILTERS = [
  { id: 'all', label: 'All Orders' },
  { id: 'placed', label: 'Placed' },
  { id: 'packed', label: 'Packed' },
  { id: 'shipped', label: 'Shipped' },
  { id: 'delivered', label: 'Delivered' },
  { id: 'cancelled', label: 'Cancelled' },
] as const;

async function uploadAvatarImage(file: File): Promise<string> {
  const cloudName = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME as string | undefined;
  const uploadPreset = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET as string | undefined;

  if (cloudName && uploadPreset) {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('upload_preset', uploadPreset);
    const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, {
      method: 'POST',
      body: fd,
    });
    if (res.ok) {
      const json = (await res.json()) as { secure_url?: string };
      if (json.secure_url) return json.secure_url;
    }
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 256;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable'));
          return;
        }
        const scale = Math.max(size / img.width, size / img.height);
        const w = img.width * scale;
        const h = img.height * scale;
        ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = () => reject(new Error('Invalid image'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Read error'));
    reader.readAsDataURL(file);
  });
}

export const AccountPage: React.FC<AccountPageProps> = ({
  section = 'overview',
  products,
  onNavigate,
}) => {
  const {
    user,
    sessionToken,
    wishlistIds,
    setAuth,
    logout,
    logoutAll,
    addToCart,
    pushToast,
  } = useStore();

  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<DashboardStats>({
    totalOrders: 0,
    activeOrdersCount: 0,
    totalSpent: 0,
    savedAddressesCount: 0,
    wishlistCount: 0,
    reviewCount: 0,
    activeSessionsCount: 1,
  });
  const [recentOrders, setRecentOrders] = useState<AccountOrderDTO[]>([]);
  const [addresses, setAddresses] = useState<AccountAddressDTO[]>([]);
  const [activeSessions, setActiveSessions] = useState<ActiveSessionDTO[]>([]);
  const [securityEvents, setSecurityEvents] = useState<SecurityEventDTO[]>([]);

  // Orders Section state (server-paginated & filtered)
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [filteredOrders, setFilteredOrders] = useState<AccountOrderDTO[]>([]);
  const [ordersTotal, setOrdersTotal] = useState(0);
  const [ordersPage, setOrdersPage] = useState(1);
  const [ordersTotalPages, setOrdersTotalPages] = useState(1);
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState('all');
  const [orderFromDate, setOrderFromDate] = useState('');
  const [orderToDate, setOrderToDate] = useState('');

  // Cancel order modal
  const [cancelOrderNum, setCancelOrderNum] = useState<string | null>(null);
  const [cancellingOrder, setCancellingOrder] = useState(false);

  // Addresses state
  const [editingAddress, setEditingAddress] = useState<AccountAddressDTO | null>(null);
  const [showAddressForm, setShowAddressForm] = useState(false);
  const [savingAddress, setSavingAddress] = useState(false);
  const [deletingAddress, setDeletingAddress] = useState<AccountAddressDTO | null>(null);
  const [deletingAddrLoading, setDeletingAddrLoading] = useState(false);

  // Reviews state
  const [myReviews, setMyReviews] = useState<AccountReviewDTO[]>([]);
  const [reviewsLoading, setReviewsLoading] = useState(false);
  const [editingReviewId, setEditingReviewId] = useState<number | null>(null);
  const [editRevRating, setEditRevRating] = useState(5);
  const [editRevTitle, setEditRevTitle] = useState('');
  const [editRevComment, setEditRevComment] = useState('');
  const [savingReview, setSavingReview] = useState(false);
  const [deletingReview, setDeletingReview] = useState<AccountReviewDTO | null>(null);
  const [deletingReviewLoading, setDeletingReviewLoading] = useState(false);

  // Profile & Security state
  const [profileName, setProfileName] = useState(user?.name || '');
  const [profilePhone, setProfilePhone] = useState(user?.phone || '');
  const [profileBirthday, setProfileBirthday] = useState(user?.birthday || '');
  const [profileAvatar, setProfileAvatar] = useState(user?.avatarUrl || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [notifPrefs, setNotifPrefs] = useState({
    orderUpdates: user?.notificationPrefs?.orderUpdates ?? true,
    offers: user?.notificationPrefs?.offers ?? true,
    whatsappOptIn: user?.notificationPrefs?.whatsappOptIn ?? true,
  });

  // Change Email
  const [newEmailInput, setNewEmailInput] = useState('');
  const [emailCurrPassword, setEmailCurrPassword] = useState('');
  const [changingEmail, setChangingEmail] = useState(false);
  const [devEmailVerifyToken, setDevEmailVerifyToken] = useState<string | null>(null);

  // Change Password
  const [currPw, setCurrPw] = useState('');
  const [nextPw, setNextPw] = useState('');
  const [confirmNextPw, setConfirmNextPw] = useState('');
  const [changingPw, setChangingPw] = useState(false);

  // Logout all & Delete account dialogs
  const [logoutAllOpen, setLogoutAllOpen] = useState(false);
  const [loggingOutAll, setLoggingOutAll] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletePassword, setDeletePassword] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [resendingEmailVerify, setResendingEmailVerify] = useState(false);

  const loadDashboard = async () => {
    if (!sessionToken) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/account/dashboard', {
        credentials: 'include',
        headers: buildAuthHeaders(sessionToken),
      });
      if (!res.ok) throw new Error('Dashboard failed');
      const data = await res.json();
      if (data.profile) {
        setAuth(data.profile, sessionToken);
        setProfileName(data.profile.name || '');
        setProfilePhone(data.profile.phone || '');
        setProfileBirthday(data.profile.birthday || '');
        setProfileAvatar(data.profile.avatarUrl || '');
        if (data.profile.notificationPrefs) {
          setNotifPrefs(data.profile.notificationPrefs);
        }
      }
      if (data.stats) setStats(data.stats);
      setRecentOrders(data.orders ?? []);
      setAddresses(data.addresses ?? []);
      setActiveSessions(data.activeSessions ?? []);
      setSecurityEvents(data.securityEvents ?? []);
    } catch {
      pushToast('Unable to refresh your account dashboard.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const loadOrdersPage = async (targetPage = ordersPage) => {
    if (!sessionToken) return;
    setOrdersLoading(true);
    try {
      const params = new URLSearchParams();
      params.set('page', String(targetPage));
      params.set('limit', '6');
      if (orderSearch.trim()) params.set('q', orderSearch.trim());
      if (orderStatusFilter !== 'all') params.set('status', orderStatusFilter);
      if (orderFromDate) params.set('from', orderFromDate);
      if (orderToDate) params.set('to', orderToDate);

      const res = await fetch(`/api/account/orders?${params.toString()}`, {
        credentials: 'include',
        headers: buildAuthHeaders(sessionToken),
      });
      if (!res.ok) throw new Error('Orders fetch failed');
      const data = await res.json();
      setFilteredOrders(data.orders ?? []);
      setOrdersTotal(Number(data.total ?? 0));
      setOrdersTotalPages(Number(data.totalPages ?? 1));
    } catch {
      pushToast('Unable to filter your orders.', 'error');
    } finally {
      setOrdersLoading(false);
    }
  };

  const loadMyReviews = async () => {
    if (!sessionToken) return;
    setReviewsLoading(true);
    try {
      const res = await fetch('/api/account/reviews', {
        credentials: 'include',
        headers: buildAuthHeaders(sessionToken),
      });
      if (!res.ok) throw new Error('Reviews fetch failed');
      const data = await res.json();
      setMyReviews(data.reviews ?? []);
    } catch {
      pushToast('Unable to load your reviews.', 'error');
    } finally {
      setReviewsLoading(false);
    }
  };

  useEffect(() => {
    void loadDashboard();
  }, [sessionToken]);

  useEffect(() => {
    if (section === 'orders') {
      void loadOrdersPage(ordersPage);
    }
  }, [section, ordersPage, orderStatusFilter, orderFromDate, orderToDate, sessionToken]);

  useEffect(() => {
    if (section === 'reviews') {
      void loadMyReviews();
    }
  }, [section, sessionToken]);

  if (!user) return null;

  const isAdmin = user.role === 'super_admin' || user.role === 'staff';
  const defaultAddress = addresses.find((a) => a.isDefault) ?? addresses[0] ?? null;

  const handleLogout = async () => {
    await logout();
    pushToast('Signed out from Rana Aachar.', 'info');
    onNavigate('/');
  };

  const handleResendVerification = async () => {
    setResendingEmailVerify(true);
    try {
      const res = await fetch('/api/auth/resend-verification', {
        method: 'POST',
        credentials: 'include',
        headers: buildAuthHeaders(sessionToken, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ email: user.pendingEmail || user.email }),
      });
      const data = await res.json();
      if (!res.ok) {
        pushToast(data.error || 'Please wait before resending.', 'error');
        return;
      }
      if (data.devVerificationToken) {
        setDevEmailVerifyToken(data.devVerificationToken);
      }
      pushToast(data.message || 'Verification email sent!', 'success');
    } catch {
      pushToast('Unable to send verification link.', 'error');
    } finally {
      setResendingEmailVerify(false);
    }
  };

  const handleReorder = async (ord: AccountOrderDTO) => {
    let added = 0;
    const unavailable: string[] = [];
    for (const item of ord.items) {
      const prod = products.find((p) => p.id === item.productId);
      const variant = prod?.variants.find((v) => v.id === item.variantId);
      if (!prod || !variant || variant.stock <= 0) {
        unavailable.push(item.productName);
        continue;
      }
      await addToCart(
        {
          productId: prod.id,
          variantId: variant.id,
          categoryId: prod.categoryId,
          name: prod.name,
          nameHi: prod.nameHi,
          slug: prod.slug,
          weightLabel: variant.weightLabel,
          sku: variant.sku,
          price: variant.price,
          mrp: variant.mrp,
          gstRate: prod.gstRate,
          image: prod.images[0] || '',
          maxStock: variant.stock,
        },
        item.quantity
      );
      added++;
    }
    if (unavailable.length > 0) {
      pushToast(
        `${unavailable.join(', ')} unavailable right now. Added ${added} jar(s).`,
        'info'
      );
    }
  };

  const handleConfirmCancelOrder = async () => {
    if (!cancelOrderNum) return;
    setCancellingOrder(true);
    try {
      const res = await fetch(
        `/api/orders/${encodeURIComponent(cancelOrderNum)}/cancel`,
        {
          method: 'POST',
          credentials: 'include',
          headers: buildAuthHeaders(sessionToken),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        pushToast(data.error || 'Could not cancel order.', 'error');
        return;
      }
      pushToast(`Order #${cancelOrderNum} cancelled and inventory restored.`, 'info');
      setCancelOrderNum(null);
      await loadDashboard();
      if (section === 'orders') await loadOrdersPage(ordersPage);
    } catch {
      pushToast('Network error cancelling order.', 'error');
    } finally {
      setCancellingOrder(false);
    }
  };

  const handleAddressSubmit = async (values: any) => {
    setSavingAddress(true);
    try {
      const url = editingAddress
        ? `/api/account/addresses/${editingAddress.id}`
        : '/api/account/addresses';
      const method = editingAddress ? 'PATCH' : 'POST';
      const res = await fetch(url, {
        method,
        credentials: 'include',
        headers: buildAuthHeaders(sessionToken, { 'Content-Type': 'application/json' }),
        body: JSON.stringify(values),
      });
      const data = await res.json();
      if (!res.ok) {
        pushToast(data.error || 'Could not save address.', 'error');
        return;
      }
      pushToast(editingAddress ? 'Address updated.' : 'New delivery address saved.', 'success');
      setEditingAddress(null);
      setShowAddressForm(false);
      await loadDashboard();
    } catch {
      pushToast('Network error saving address.', 'error');
    } finally {
      setSavingAddress(false);
    }
  };

  const handleSetDefaultAddress = async (id: number) => {
    const res = await fetch(`/api/account/addresses/${id}/default`, {
      method: 'POST',
      credentials: 'include',
      headers: buildAuthHeaders(sessionToken),
    });
    if (res.ok) {
      pushToast('Default delivery address updated.', 'success');
      await loadDashboard();
    } else {
      pushToast('Could not update default address.', 'error');
    }
  };

  const handleConfirmDeleteAddress = async () => {
    if (!deletingAddress) return;
    setDeletingAddrLoading(true);
    try {
      const res = await fetch(`/api/account/addresses/${deletingAddress.id}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: buildAuthHeaders(sessionToken),
      });
      if (res.ok) {
        pushToast('Address removed.', 'info');
        setDeletingAddress(null);
        await loadDashboard();
      } else {
        pushToast('Could not remove address.', 'error');
      }
    } finally {
      setDeletingAddrLoading(false);
    }
  };

  const handleSaveReviewEdit = async (reviewId: number) => {
    const parsed = accountReviewUpdateSchema.safeParse({
      rating: editRevRating,
      title: editRevTitle,
      comment: editRevComment,
    });
    if (!parsed.success) {
      pushToast(parsed.error.issues[0]?.message || 'Check review details.', 'error');
      return;
    }
    setSavingReview(true);
    try {
      const res = await fetch(`/api/account/reviews/${reviewId}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: buildAuthHeaders(sessionToken, { 'Content-Type': 'application/json' }),
        body: JSON.stringify(parsed.data),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        pushToast(d.error || 'Could not update review.', 'error');
        return;
      }
      pushToast('Review updated.', 'success');
      setEditingReviewId(null);
      await loadMyReviews();
    } finally {
      setSavingReview(false);
    }
  };

  const handleConfirmDeleteReview = async () => {
    if (!deletingReview) return;
    setDeletingReviewLoading(true);
    try {
      const res = await fetch(`/api/account/reviews/${deletingReview.id}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: buildAuthHeaders(sessionToken),
      });
      if (res.ok) {
        pushToast('Review deleted.', 'info');
        setDeletingReview(null);
        await loadMyReviews();
        await loadDashboard();
      }
    } finally {
      setDeletingReviewLoading(false);
    }
  };

  const handleAvatarFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const url = await uploadAvatarImage(file);
      setProfileAvatar(url);
      pushToast('Avatar ready — click Save Profile to store.', 'info');
    } catch {
      pushToast('Could not process image file.', 'error');
    } finally {
      e.target.value = '';
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = profileUpdateSchema.safeParse({
      name: profileName,
      phone: profilePhone,
      birthday: profileBirthday || null,
      avatarUrl: profileAvatar || null,
    });
    if (!parsed.success) {
      pushToast(parsed.error.issues[0]?.message || 'Check profile inputs.', 'error');
      return;
    }
    setSavingProfile(true);
    try {
      const res = await fetch('/api/account/profile', {
        method: 'PATCH',
        credentials: 'include',
        headers: buildAuthHeaders(sessionToken, { 'Content-Type': 'application/json' }),
        body: JSON.stringify(parsed.data),
      });
      const data = await res.json();
      if (!res.ok) {
        pushToast(data.error || 'Profile update failed.', 'error');
        return;
      }
      setAuth(data.profile, sessionToken);
      pushToast('Profile saved.', 'success');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleTogglePref = async (key: keyof typeof notifPrefs) => {
    const next = { ...notifPrefs, [key]: !notifPrefs[key] };
    setNotifPrefs(next);
    const res = await fetch('/api/account/preferences', {
      method: 'PATCH',
      credentials: 'include',
      headers: buildAuthHeaders(sessionToken, { 'Content-Type': 'application/json' }),
      body: JSON.stringify(next),
    });
    if (res.ok) {
      const data = await res.json();
      setAuth(data.profile, sessionToken);
      pushToast('Notification preference saved.', 'success');
    } else {
      setNotifPrefs(notifPrefs);
      pushToast('Could not save preference.', 'error');
    }
  };

  const handleChangeEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = changeEmailSchema.safeParse({
      newEmail: newEmailInput,
      currentPassword: emailCurrPassword,
    });
    if (!parsed.success) {
      pushToast(parsed.error.issues[0]?.message || 'Check email change fields.', 'error');
      return;
    }
    setChangingEmail(true);
    try {
      const res = await fetch('/api/account/change-email', {
        method: 'POST',
        credentials: 'include',
        headers: buildAuthHeaders(sessionToken, { 'Content-Type': 'application/json' }),
        body: JSON.stringify(parsed.data),
      });
      const data = await res.json();
      if (!res.ok) {
        pushToast(data.error || 'Unable to request email change.', 'error');
        return;
      }
      if (data.devVerificationToken) {
        setDevEmailVerifyToken(data.devVerificationToken);
      }
      setNewEmailInput('');
      setEmailCurrPassword('');
      pushToast(data.message || 'Verification sent to new email.', 'success');
      await loadDashboard();
    } finally {
      setChangingEmail(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = changePasswordSchema.safeParse({
      currentPassword: currPw,
      newPassword: nextPw,
      confirmPassword: confirmNextPw,
    });
    if (!parsed.success) {
      pushToast(parsed.error.issues[0]?.message || 'Check password requirements.', 'error');
      return;
    }
    setChangingPw(true);
    try {
      const res = await fetch('/api/account/change-password', {
        method: 'POST',
        credentials: 'include',
        headers: buildAuthHeaders(sessionToken, { 'Content-Type': 'application/json' }),
        body: JSON.stringify(parsed.data),
      });
      const data = await res.json();
      if (!res.ok) {
        pushToast(data.error || 'Could not change password.', 'error');
        return;
      }
      setCurrPw('');
      setNextPw('');
      setConfirmNextPw('');
      pushToast(data.message || 'Password updated.', 'success');
      await loadDashboard();
    } finally {
      setChangingPw(false);
    }
  };

  const handleConfirmLogoutAll = async () => {
    setLoggingOutAll(true);
    const ok = await logoutAll(false);
    setLoggingOutAll(false);
    setLogoutAllOpen(false);
    if (ok) {
      pushToast('Logged out from all devices.', 'info');
      onNavigate('/login');
    } else {
      pushToast('Could not revoke all sessions.', 'error');
    }
  };

  const handleDownloadData = async () => {
    const res = await fetch('/api/account/export', {
      credentials: 'include',
      headers: buildAuthHeaders(sessionToken),
    });
    if (!res.ok) {
      pushToast('Failed to export account archive.', 'error');
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'rana-aachar-my-data.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    pushToast('Downloaded your personal data archive (JSON).', 'success');
  };

  const handleConfirmDeleteAccount = async () => {
    if (deleteConfirmText.trim().toUpperCase() !== 'DELETE') {
      pushToast('Please type DELETE to confirm permanent account removal.', 'error');
      return;
    }
    setDeletingAccount(true);
    try {
      const res = await fetch('/api/account/delete', {
        method: 'POST',
        credentials: 'include',
        headers: buildAuthHeaders(sessionToken, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          confirmation: 'DELETE',
          password: deletePassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        pushToast(data.error || 'Could not delete account.', 'error');
        return;
      }
      setAuth(null, null);
      setDeleteOpen(false);
      pushToast('Your account has been deleted and personal details anonymized.', 'info');
      onNavigate('/');
    } finally {
      setDeletingAccount(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="mb-7 flex flex-wrap items-center justify-between gap-4 border-b border-[#D8C7FA] pb-5">
        <div className="flex min-w-0 items-center gap-3.5">
          {profileAvatar ? (
            <img
              src={profileAvatar}
              alt={user.name}
              className="h-14 w-14 shrink-0 rounded-full border-2 border-[#D8C7FA] object-cover bg-[#F4F1EB]"
            />
          ) : (
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-[#D8C7FA] bg-[#F4F1EB] font-serif text-xl font-bold text-[#6C42B8]">
              {user.name.slice(0, 1).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#6C42B8]">
              {isAdmin ? `${user.role.replace('_', ' ')} Account` : 'Family Pantry Member'}
            </p>
            <h1 className="font-serif text-2xl sm:text-3xl font-bold text-[#0B0A0F] break-words">
              Namaste, {user.name}
            </h1>
            <p className="truncate text-xs text-[#4A435C]">{user.email}</p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('/shop')}
          className="inline-flex h-10 items-center gap-1.5 rounded-md bg-[#0B0A0F] px-4 text-xs font-semibold text-[#FAF9F6] hover:bg-[#272335]"
        >
          <span>Continue Shopping</span>
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      {/* Main 2-column layout */}
      <div className="grid gap-6 lg:grid-cols-12">
        <AccountSidebar
          activeSection={section}
          counts={{
            orders: stats.totalOrders,
            addresses: addresses.length,
            wishlist: wishlistIds.length,
            reviews: stats.reviewCount,
          }}
          isAdmin={isAdmin}
          onNavigate={onNavigate}
          onLogout={() => void handleLogout()}
        />

        <div className="min-w-0 lg:col-span-9 space-y-6">
          {/* OVERVIEW SECTION */}
          {section === 'overview' && (
            <div className="space-y-6">
              {/* Verification Alert Banners */}
              {(!user.emailVerified || !user.phoneVerified) && (
                <div className="space-y-2.5">
                  {!user.emailVerified && (
                    <div
                      role="status"
                      className="flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-xl border border-[#B896FA]/40 bg-[#B896FA]/10 px-4 py-3 text-xs text-[#4C2889]"
                    >
                      <div className="flex min-w-0 flex-1 items-start gap-2">
                        <Mail className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                        <span className="min-w-0 break-words">
                          Verify your email address (<strong>{user.email}</strong>) to unlock instant invoice emails &amp; account recovery.
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {devEmailVerifyToken && (
                          <button
                            type="button"
                            onClick={() =>
                              onNavigate(`/verify-email/${encodeURIComponent(devEmailVerifyToken)}`)
                            }
                            className="rounded bg-[#6C42B8] px-2.5 py-1 font-semibold text-white"
                          >
                            Verify Link Ready
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={resendingEmailVerify}
                          onClick={() => void handleResendVerification()}
                          className="rounded bg-[#0B0A0F] px-3 py-1.5 font-semibold text-[#FAF9F6] hover:bg-[#272335]"
                        >
                          {resendingEmailVerify ? 'Sending...' : 'Send Verification Link'}
                        </button>
                      </div>
                    </div>
                  )}

                  {!user.phoneVerified && (
                    <div className="flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-xl border border-[#D8C7FA] bg-white px-4 py-3 text-xs text-[#4A435C]">
                      <div className="flex min-w-0 flex-1 items-start gap-2">
                        <Smartphone className="mt-0.5 h-4 w-4 text-[#6C42B8] shrink-0" aria-hidden="true" />
                        <span className="min-w-0 break-words">
                          Verify your Indian mobile number for COD delivery &amp; Shiprocket SMS alerts.
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onNavigate('/verify-phone?callbackUrl=%2Faccount')}
                        className="rounded-md border border-[#D8C7FA] bg-[#FAF9F6] px-3 py-1.5 font-semibold text-[#0B0A0F] hover:bg-[#F4F1EB]"
                      >
                        Verify Mobile OTP
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* 4 Stat Cards */}
              {loading ? (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <Skeleton className="h-24 rounded-xl" />
                  <Skeleton className="h-24 rounded-xl" />
                  <Skeleton className="h-24 rounded-xl" />
                  <Skeleton className="h-24 rounded-xl" />
                </div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <button
                    type="button"
                    onClick={() => onNavigate('/account/orders')}
                    className="rounded-xl border border-[#D8C7FA] bg-white p-4 text-left hover:border-[#6C42B8]"
                  >
                    <p className="font-mono text-[11px] uppercase text-[#4A435C]">Total Orders</p>
                    <p className="mt-1 font-mono text-2xl font-bold text-[#0B0A0F] tabular-nums">
                      {stats.totalOrders}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#6C42B8]">
                      {stats.activeOrdersCount} active shipment(s)
                    </p>
                  </button>

                  <div className="rounded-xl border border-[#D8C7FA] bg-white p-4">
                    <p className="font-mono text-[11px] uppercase text-[#4A435C]">Lifetime Pantry Spend</p>
                    <p className="mt-1 font-mono text-2xl font-bold text-[#0B0A0F] tabular-nums">
                      {formatINR(stats.totalSpent)}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#4A435C]">Excludes cancelled orders</p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onNavigate('/account/addresses')}
                    className="rounded-xl border border-[#D8C7FA] bg-white p-4 text-left hover:border-[#6C42B8]"
                  >
                    <p className="font-mono text-[11px] uppercase text-[#4A435C]">Saved Addresses</p>
                    <p className="mt-1 font-mono text-2xl font-bold text-[#0B0A0F] tabular-nums">
                      {addresses.length} / 10
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-[#4A435C]">
                      {defaultAddress ? `Default: ${defaultAddress.city}` : 'Add delivery address'}
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => onNavigate('/account/wishlist')}
                    className="rounded-xl border border-[#D8C7FA] bg-white p-4 text-left hover:border-[#6C42B8]"
                  >
                    <p className="font-mono text-[11px] uppercase text-[#4A435C]">Wishlist Jars</p>
                    <p className="mt-1 font-mono text-2xl font-bold text-[#0B0A0F] tabular-nums">
                      {wishlistIds.length}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#6C42B8]">Price drop alerts active</p>
                  </button>
                </div>
              )}

              {/* Default Address Summary */}
              <div className="rounded-xl border border-[#D8C7FA] bg-white p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <MapPin className="h-4 w-4 text-[#6C42B8]" aria-hidden="true" />
                    <h2 className="font-serif text-lg font-bold text-[#0B0A0F]">
                      Default Delivery Address
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('/account/addresses')}
                    className="text-xs font-semibold text-[#6C42B8] hover:underline"
                  >
                    Manage Address Book
                  </button>
                </div>
                {defaultAddress ? (
                  <p className="mt-2 text-sm text-[#252130]">
                    <strong>{defaultAddress.label}</strong> ({defaultAddress.fullName}) —{' '}
                    {defaultAddress.line1}, {defaultAddress.city}, {defaultAddress.state}{' '}
                    <span className="font-mono font-semibold">{defaultAddress.pincode}</span>
                  </p>
                ) : (
                  <p className="mt-2 text-xs text-[#4A435C]">
                    No saved address yet. Save your home or family address for one-click checkout.
                  </p>
                )}
              </div>

              {/* Recent 3 Orders */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-serif text-xl font-bold text-[#0B0A0F]">Recent Orders</h2>
                  {recentOrders.length > 0 && (
                    <button
                      type="button"
                      onClick={() => onNavigate('/account/orders')}
                      className="text-xs font-semibold text-[#6C42B8] hover:underline"
                    >
                      View All Orders ({stats.totalOrders})
                    </button>
                  )}
                </div>
                {loading ? (
                  <Skeleton className="h-40 w-full rounded-xl" />
                ) : recentOrders.length === 0 ? (
                  <div className="rounded-xl border border-[#D8C7FA] bg-white p-10 text-center">
                    <Package className="mx-auto h-8 w-8 text-[#6C42B8]" aria-hidden="true" />
                    <p className="mt-3 font-serif text-lg font-bold text-[#0B0A0F]">No Orders Yet</p>
                    <p className="mt-1 text-sm text-[#4A435C]">
                      Order your first jar of sun-cured Ramkela mango or garlic achar.
                    </p>
                    <button
                      type="button"
                      onClick={() => onNavigate('/shop')}
                      className="mt-4 h-10 rounded-md bg-[#6C42B8] px-5 text-xs font-semibold text-[#FAF9F6]"
                    >
                      Browse Shop
                    </button>
                  </div>
                ) : (
                  recentOrders.slice(0, 3).map((ord) => (
                    <OrderCard
                      key={ord.id}
                      order={ord}
                      onViewDetail={(num) => onNavigate(`/account/orders/${encodeURIComponent(num)}`)}
                      onReorder={(o) => void handleReorder(o)}
                      onRequestCancel={(num) => setCancelOrderNum(num)}
                    />
                  ))
                )}
              </div>
            </div>
          )}

          {/* ORDERS SECTION (Search, Status & Date Range Filter, Pagination) */}
          {section === 'orders' && (
            <div className="space-y-5">
              <div className="rounded-xl border border-[#D8C7FA] bg-white p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-serif text-xl font-bold text-[#0B0A0F]">
                    Order History ({ordersTotal})
                  </h2>
                  {(orderSearch || orderStatusFilter !== 'all' || orderFromDate || orderToDate) && (
                    <button
                      type="button"
                      onClick={() => {
                        setOrderSearch('');
                        setOrderStatusFilter('all');
                        setOrderFromDate('');
                        setOrderToDate('');
                        setOrdersPage(1);
                      }}
                      className="text-xs font-semibold text-[#6C42B8] hover:underline"
                    >
                      Clear Filters
                    </button>
                  )}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    setOrdersPage(1);
                    void loadOrdersPage(1);
                  }}
                  className="grid gap-3 sm:grid-cols-12"
                >
                  <div className="relative sm:col-span-5">
                    <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#6D6482]" />
                    <input
                      type="text"
                      value={orderSearch}
                      onChange={(e) => setOrderSearch(e.target.value)}
                      placeholder="Order # or AWB tracking..."
                      className="h-10 w-full rounded-md border border-[#D8C7FA] pl-9 pr-3 text-xs"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <input
                      type="date"
                      aria-label="From date"
                      value={orderFromDate}
                      onChange={(e) => {
                        setOrderFromDate(e.target.value);
                        setOrdersPage(1);
                      }}
                      className="h-10 w-full rounded-md border border-[#D8C7FA] px-2.5 text-xs"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <input
                      type="date"
                      aria-label="To date"
                      value={orderToDate}
                      onChange={(e) => {
                        setOrderToDate(e.target.value);
                        setOrdersPage(1);
                      }}
                      className="h-10 w-full rounded-md border border-[#D8C7FA] px-2.5 text-xs"
                    />
                  </div>
                  <button
                    type="submit"
                    className="h-10 rounded-md bg-[#0B0A0F] px-4 text-xs font-semibold text-[#FAF9F6] sm:col-span-1"
                  >
                    Go
                  </button>
                </form>

                <div
                  role="tablist"
                  aria-label="Filter orders by status"
                  className="glass-tablist flex w-full overflow-x-auto no-scrollbar gap-1.5 rounded-xl border border-[#D8C7FA]/70 p-1.5 sm:flex-wrap"
                >
                  {ORDER_STATUS_FILTERS.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      role="tab"
                      aria-selected={orderStatusFilter === st.id}
                      onClick={() => {
                        setOrderStatusFilter(st.id);
                        setOrdersPage(1);
                      }}
                      className={`min-h-9 shrink-0 rounded-lg px-3.5 text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                        orderStatusFilter === st.id
                          ? 'glass-tab-active border border-white/85 text-[#6C42B8]'
                          : 'text-[#4A435C] hover:bg-white/45 hover:text-[#0B0A0F]'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>

              {ordersLoading ? (
                <div className="space-y-4">
                  <Skeleton className="h-44 w-full rounded-xl" />
                  <Skeleton className="h-44 w-full rounded-xl" />
                </div>
              ) : filteredOrders.length === 0 ? (
                <div className="rounded-xl border border-[#D8C7FA] bg-white p-10 text-center space-y-2">
                  <p className="font-serif text-lg font-bold text-[#0B0A0F]">No matching orders</p>
                  <p className="text-xs text-[#4A435C]">
                    Try adjusting your status filter or explore our fresh seasonal batches.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {filteredOrders.map((ord) => (
                    <OrderCard
                      key={ord.id}
                      order={ord}
                      onViewDetail={(num) => onNavigate(`/account/orders/${encodeURIComponent(num)}`)}
                      onReorder={(o) => void handleReorder(o)}
                      onRequestCancel={(num) => setCancelOrderNum(num)}
                    />
                  ))}
                </div>
              )}

              {ordersTotalPages > 1 && (
                <div className="flex items-center justify-between rounded-xl border border-[#D8C7FA] bg-white px-4 py-3 text-xs">
                  <span className="text-[#4A435C]">
                    Page <strong className="font-mono text-[#0B0A0F]">{ordersPage}</strong> of{' '}
                    <strong className="font-mono text-[#0B0A0F]">{ordersTotalPages}</strong>
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={ordersPage <= 1}
                      onClick={() => setOrdersPage((p) => Math.max(1, p - 1))}
                      className="inline-flex h-8 items-center gap-1 rounded border border-[#D8C7FA] px-3 font-semibold text-[#0B0A0F] disabled:opacity-45"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                      <span>Prev</span>
                    </button>
                    <button
                      type="button"
                      disabled={ordersPage >= ordersTotalPages}
                      onClick={() => setOrdersPage((p) => Math.min(ordersTotalPages, p + 1))}
                      className="inline-flex h-8 items-center gap-1 rounded border border-[#D8C7FA] px-3 font-semibold text-[#0B0A0F] disabled:opacity-45"
                    >
                      <span>Next</span>
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ADDRESSES SECTION */}
          {section === 'addresses' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#D8C7FA] bg-white p-5">
                <div>
                  <h2 className="font-serif text-xl font-bold text-[#0B0A0F]">
                    Saved Indian Addresses ({addresses.length} / 10)
                  </h2>
                  <p className="text-xs text-[#4A435C]">
                    Save family, office, and gifting addresses with instant pincode city/state autofill.
                  </p>
                </div>
                {addresses.length < 10 && !showAddressForm && !editingAddress && (
                  <button
                    type="button"
                    onClick={() => setShowAddressForm(true)}
                    className="inline-flex h-10 items-center gap-1.5 rounded-md bg-[#6C42B8] px-4 text-xs font-semibold text-[#FAF9F6] hover:bg-[#55309A]"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>Add New Address</span>
                  </button>
                )}
              </div>

              {(showAddressForm || editingAddress) && (
                <AddressForm
                  initialAddress={editingAddress}
                  defaultName={user.name}
                  defaultPhone={user.phone || ''}
                  submitting={savingAddress}
                  onSubmit={handleAddressSubmit}
                  onCancel={() => {
                    setShowAddressForm(false);
                    setEditingAddress(null);
                  }}
                />
              )}

              {addresses.length === 0 && !showAddressForm ? (
                <div className="rounded-xl border border-[#D8C7FA] bg-white p-10 text-center space-y-3">
                  <MapPin className="mx-auto h-8 w-8 text-[#6C42B8]" aria-hidden="true" />
                  <p className="font-serif text-lg font-bold text-[#0B0A0F]">No Saved Addresses Yet</p>
                  <p className="text-xs text-[#4A435C]">
                    Add your home or gifting delivery address for faster checkout.
                  </p>
                </div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2">
                  {addresses.map((addr) => (
                    <AddressCard
                      key={addr.id}
                      address={addr}
                      onEdit={(a) => {
                        setEditingAddress(a);
                        setShowAddressForm(false);
                      }}
                      onSetDefault={(id) => void handleSetDefaultAddress(id)}
                      onDelete={(a) => setDeletingAddress(a)}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* WISHLIST SECTION */}
          {section === 'wishlist' && <WishlistPage embedded onNavigate={onNavigate} />}

          {/* MY REVIEWS SECTION */}
          {section === 'reviews' && (
            <div className="space-y-4">
              <div className="rounded-xl border border-[#D8C7FA] bg-white p-5">
                <h2 className="font-serif text-xl font-bold text-[#0B0A0F]">
                  My Pickle Reviews ({myReviews.length})
                </h2>
                <p className="text-xs text-[#4A435C]">
                  Edit or remove your tasting notes anytime. Changes update product ratings automatically.
                </p>
              </div>

              {reviewsLoading ? (
                <Skeleton className="h-40 w-full rounded-xl" />
              ) : myReviews.length === 0 ? (
                <div className="rounded-xl border border-[#D8C7FA] bg-white p-10 text-center space-y-3">
                  <Star className="mx-auto h-8 w-8 text-[#B896FA]" aria-hidden="true" />
                  <p className="font-serif text-lg font-bold text-[#0B0A0F]">No Reviews Submitted Yet</p>
                  <p className="text-xs text-[#4A435C]">
                    Share how our sun-cured mango or garlic achar paired with your meals.
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigate('/shop')}
                    className="h-10 rounded-md bg-[#0B0A0F] px-5 text-xs font-semibold text-[#FAF9F6]"
                  >
                    Explore Pickles
                  </button>
                </div>
              ) : (
                myReviews.map((rev) => {
                  const isEditing = editingReviewId === rev.id;
                  return (
                    <article
                      key={rev.id}
                      className="rounded-xl border border-[#D8C7FA] bg-white p-5 space-y-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex items-center gap-3">
                          {rev.productImage && (
                            <img
                              src={rev.productImage}
                              alt={rev.productName}
                              className="h-12 w-12 rounded-lg border border-[#D8C7FA] object-cover bg-[#F4F1EB]"
                            />
                          )}
                          <div>
                            <a
                              href={`/product/${rev.productSlug}`}
                              onClick={(e) => {
                                e.preventDefault();
                                onNavigate(`/product/${rev.productSlug}`);
                              }}
                              className="inline-flex items-center gap-1 font-serif text-base font-bold text-[#0B0A0F] hover:text-[#6C42B8]"
                            >
                              <span>{rev.productName}</span>
                              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                            </a>
                            <div className="flex items-center gap-2 text-xs text-[#4A435C]">
                              <span className="font-mono">
                                {new Date(rev.createdAt).toLocaleDateString('en-IN')}
                              </span>
                              {rev.verifiedPurchase && (
                                <span className="rounded bg-[#6C42B8]/10 px-2 py-0.5 text-[10px] font-semibold text-[#3B1F73]">
                                  Verified Buyer
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <span
                          className={`rounded border px-2.5 py-0.5 font-mono text-[11px] font-semibold uppercase ${
                            rev.status === 'approved'
                              ? 'border-[#6C42B8]/30 bg-[#6C42B8]/10 text-[#3B1F73]'
                              : rev.status === 'rejected'
                              ? 'border-[#6C42B8]/30 bg-[#6C42B8]/10 text-[#4C2889]'
                              : 'border-[#B896FA]/40 bg-[#B896FA]/12 text-[#4C2889]'
                          }`}
                        >
                          {rev.status}
                        </span>
                      </div>

                      {isEditing ? (
                        <div className="rounded-lg border border-[#D8C7FA] bg-[#FAF9F6] p-4 space-y-3">
                          <div className="flex items-center gap-1">
                            {[1, 2, 3, 4, 5].map((s) => (
                              <button
                                key={s}
                                type="button"
                                onClick={() => setEditRevRating(s)}
                                aria-label={`Rate ${s} stars`}
                                className="p-1"
                              >
                                <Star
                                  className={`h-5 w-5 ${
                                    s <= editRevRating
                                      ? 'fill-[#B896FA] text-[#B896FA]'
                                      : 'text-[#C9B9EE]'
                                  }`}
                                />
                              </button>
                            ))}
                          </div>
                          <input
                            type="text"
                            value={editRevTitle}
                            onChange={(e) => setEditRevTitle(e.target.value)}
                            className="h-10 w-full rounded-md border border-[#D8C7FA] bg-white px-3 text-sm"
                            placeholder="Review title"
                          />
                          <textarea
                            rows={3}
                            value={editRevComment}
                            onChange={(e) => setEditRevComment(e.target.value)}
                            className="w-full rounded-md border border-[#D8C7FA] bg-white p-3 text-sm"
                            placeholder="Your tasting feedback"
                          />
                          <div className="flex gap-2">
                            <button
                              type="button"
                              disabled={savingReview}
                              onClick={() => void handleSaveReviewEdit(rev.id)}
                              className="h-9 rounded-md bg-[#6C42B8] px-4 text-xs font-semibold text-white"
                            >
                              {savingReview ? 'Saving...' : 'Save Changes'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingReviewId(null)}
                              className="h-9 rounded-md border border-[#D8C7FA] bg-white px-4 text-xs font-semibold text-[#0B0A0F]"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="flex items-center gap-1">
                            {[1, 2, 3, 4, 5].map((s) => (
                              <Star
                                key={s}
                                className={`h-4 w-4 ${
                                  s <= rev.rating
                                    ? 'fill-[#B896FA] text-[#B896FA]'
                                    : 'text-[#C9B9EE]'
                                }`}
                              />
                            ))}
                            <span className="ml-2 font-serif text-sm font-bold text-[#0B0A0F]">
                              {rev.title}
                            </span>
                          </div>
                          <p className="text-sm text-[#252130]">{rev.comment}</p>
                          <div className="flex flex-wrap gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingReviewId(rev.id);
                                setEditRevRating(rev.rating);
                                setEditRevTitle(rev.title);
                                setEditRevComment(rev.comment);
                              }}
                              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#D8C7FA] bg-[#FAF9F6] px-3 text-xs font-semibold text-[#0B0A0F] hover:bg-[#F4F1EB]"
                            >
                              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Edit Review</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeletingReview(rev)}
                              className="inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-xs font-semibold text-[#6C42B8] hover:bg-[#6C42B8]/10"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Delete</span>
                            </button>
                          </div>
                        </>
                      )}
                    </article>
                  );
                })
              )}
            </div>
          )}

          {/* PROFILE & SECURITY SECTION */}
          {section === 'profile' && (
            <div className="space-y-6">
              {/* Personal Info & Avatar */}
              <form
                onSubmit={handleSaveProfile}
                className="rounded-xl border border-[#D8C7FA] bg-white p-5 sm:p-6 space-y-5"
              >
                <div className="flex items-center gap-2 border-b border-[#F4F1EB] pb-3">
                  <UserCheck className="h-4.5 w-4.5 text-[#6C42B8]" aria-hidden="true" />
                  <h2 className="font-serif text-xl font-bold text-[#0B0A0F]">Personal Profile</h2>
                </div>

                <div className="flex flex-wrap items-center gap-4">
                  {profileAvatar ? (
                    <img
                      src={profileAvatar}
                      alt={profileName}
                      className="h-16 w-16 rounded-full border border-[#D8C7FA] object-cover"
                    />
                  ) : (
                    <div className="flex h-16 w-16 items-center justify-center rounded-full border border-[#D8C7FA] bg-[#F4F1EB] font-serif text-2xl font-bold text-[#6C42B8]">
                      {(profileName || user.name).slice(0, 1).toUpperCase()}
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-2.5">
                    <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-md border border-[#D8C7FA] bg-[#FAF9F6] px-3.5 text-xs font-semibold text-[#0B0A0F] hover:bg-[#F4F1EB]">
                      <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Upload Photo</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handleAvatarFile}
                        className="sr-only"
                      />
                    </label>
                    {profileAvatar && (
                      <button
                        type="button"
                        onClick={() => setProfileAvatar('')}
                        className="h-9 rounded-md px-3 text-xs font-semibold text-[#6C42B8] hover:bg-[#6C42B8]/10"
                      >
                        Remove Photo
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="prof-name" className="block text-xs font-semibold text-[#0B0A0F] mb-1">
                      Full Name *
                    </label>
                    <input
                      id="prof-name"
                      required
                      value={profileName}
                      onChange={(e) => setProfileName(e.target.value)}
                      className="h-11 w-full rounded-md border border-[#D8C7FA] px-3 text-sm"
                    />
                  </div>

                  <div>
                    <div className="mb-1 flex items-center justify-between">
                      <label htmlFor="prof-phone" className="text-xs font-semibold text-[#0B0A0F]">
                        Mobile Number
                      </label>
                      {user.phoneVerified ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#6C42B8]">
                          <CheckCircle2 className="h-3 w-3" /> Verified
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onNavigate('/verify-phone?callbackUrl=%2Faccount%2Fprofile')}
                          className="text-[11px] font-semibold text-[#6C42B8] underline"
                        >
                          Verify via OTP
                        </button>
                      )}
                    </div>
                    <input
                      id="prof-phone"
                      value={profilePhone}
                      onChange={(e) => setProfilePhone(e.target.value)}
                      placeholder="9829055441"
                      className="h-11 w-full rounded-md border border-[#D8C7FA] px-3 font-mono text-sm"
                    />
                  </div>

                  <div>
                    <label htmlFor="prof-bday" className="block text-xs font-semibold text-[#0B0A0F] mb-1">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5 text-[#4A435C]" aria-hidden="true" />
                        Birthday (For Festive Pickle Treats)
                      </span>
                    </label>
                    <input
                      id="prof-bday"
                      type="date"
                      value={profileBirthday || ''}
                      onChange={(e) => setProfileBirthday(e.target.value)}
                      className="h-11 w-full rounded-md border border-[#D8C7FA] px-3 text-sm"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={savingProfile}
                  className="h-11 rounded-md bg-[#0B0A0F] px-6 text-xs font-semibold text-[#FAF9F6] hover:bg-[#272335] disabled:opacity-60"
                >
                  {savingProfile ? 'Saving...' : 'Save Profile'}
                </button>
              </form>

              {/* Notification Preferences */}
              <section
                aria-label="Communication and notification preferences"
                className="rounded-xl border border-[#D8C7FA] bg-white p-4 sm:p-6 space-y-4"
              >
                <div className="flex flex-col gap-2.5 border-b border-[#F4F1EB] pb-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 items-start gap-2.5">
                    <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#B896FA]/12 text-[#B896FA]">
                      <Bell className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <h2 className="font-serif text-base font-bold text-[#0B0A0F] sm:text-lg">
                        Notification Preferences
                      </h2>
                      <p className="text-xs text-[#4A435C]">
                        Choose how we send batch alerts and courier updates.
                      </p>
                    </div>
                  </div>
                  <span className="self-start shrink-0 rounded-full border border-[#D8C7FA] bg-[#FAF9F6] px-2.5 py-1 font-mono text-[11px] font-semibold text-[#6C42B8] tabular-nums sm:self-center">
                    {Object.values(notifPrefs).filter(Boolean).length} of 3 active
                  </span>
                </div>

                <div className="space-y-3">
                  {[
                    {
                      key: 'orderUpdates' as const,
                      title: 'Order & Dispatch Updates',
                      desc: 'Receive GST invoice emails, packing alerts, and courier tracking.',
                    },
                    {
                      key: 'offers' as const,
                      title: 'Seasonal Batch Drops & Offers',
                      desc: 'Summer Ramkela mango & winter gajar-gobhi batch announcements.',
                    },
                    {
                      key: 'whatsappOptIn' as const,
                      title: 'WhatsApp Delivery Alerts',
                      desc: 'Quick Shiprocket out-for-delivery notifications on +91 mobile.',
                    },
                  ].map((pref) => {
                    const enabled = Boolean(notifPrefs[pref.key]);
                    return (
                      <div
                        key={pref.key}
                        className="flex flex-col gap-3 rounded-xl border border-[#D8C7FA]/80 bg-[#FAF9F6]/80 p-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-[#0B0A0F] break-words">
                            {pref.title}
                          </p>
                          <p className="mt-0.5 text-xs leading-relaxed text-[#4A435C] break-words">
                            {pref.desc}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center justify-between gap-3 border-t border-[#D8C7FA]/50 pt-2.5 sm:justify-end sm:border-t-0 sm:pt-0">
                          <span
                            className={`font-mono text-[11px] font-semibold uppercase ${
                              enabled ? 'text-[#6C42B8]' : 'text-[#6D6482]'
                            }`}
                          >
                            {enabled ? 'Enabled' : 'Paused'}
                          </span>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={enabled}
                            aria-label={`${pref.title} notification`}
                            onClick={() => void handleTogglePref(pref.key)}
                            className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
                              enabled
                                ? 'border-[#6C42B8] bg-[#6C42B8]'
                                : 'border-[#C9B9EE] bg-[#D8C7FA]'
                            }`}
                          >
                            <span
                              className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform ${
                                enabled ? 'translate-x-6' : 'translate-x-1'
                              }`}
                            />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Change Email & Change Password */}
              <div className="grid gap-6 lg:grid-cols-2">
                <form
                  onSubmit={handleChangeEmail}
                  className="rounded-xl border border-[#D8C7FA] bg-white p-5 space-y-4"
                >
                  <div className="flex items-center gap-2 border-b border-[#F4F1EB] pb-3">
                    <Mail className="h-4 w-4 text-[#6C42B8]" aria-hidden="true" />
                    <h2 className="font-serif text-lg font-bold text-[#0B0A0F]">Change Email</h2>
                  </div>

                  <p className="text-xs text-[#4A435C]">
                    Current email: <strong className="text-[#0B0A0F]">{user.email}</strong>
                  </p>
                  {user.pendingEmail && (
                    <div className="rounded-lg border border-[#B896FA]/35 bg-[#B896FA]/10 p-3 text-xs text-[#4C2889] space-y-1.5">
                      <p>
                        Pending change to: <strong>{user.pendingEmail}</strong>
                      </p>
                      {devEmailVerifyToken && (
                        <button
                          type="button"
                          onClick={() =>
                            onNavigate(`/verify-email/${encodeURIComponent(devEmailVerifyToken)}`)
                          }
                          className="rounded bg-[#6C42B8] px-2.5 py-1 text-[11px] font-semibold text-white"
                        >
                          Confirm Email Change Now
                        </button>
                      )}
                    </div>
                  )}

                  <div>
                    <label htmlFor="new-email-in" className="block text-xs font-semibold text-[#0B0A0F] mb-1">
                      New Email Address
                    </label>
                    <input
                      id="new-email-in"
                      type="email"
                      required
                      value={newEmailInput}
                      onChange={(e) => setNewEmailInput(e.target.value)}
                      placeholder="new.email@example.in"
                      className="h-10 w-full rounded-md border border-[#D8C7FA] px-3 text-sm"
                    />
                  </div>

                  {user.hasPassword !== false && (
                    <PasswordInput
                      id="email-curr-pw"
                      label="Current Password"
                      value={emailCurrPassword}
                      onChange={(e) => setEmailCurrPassword(e.target.value)}
                    />
                  )}

                  <button
                    type="submit"
                    disabled={changingEmail}
                    className="h-10 rounded-md bg-[#0B0A0F] px-4 text-xs font-semibold text-[#FAF9F6] disabled:opacity-60"
                  >
                    {changingEmail ? 'Sending...' : 'Send Confirmation Link'}
                  </button>
                </form>

                <form
                  onSubmit={handleChangePassword}
                  className="rounded-xl border border-[#D8C7FA] bg-white p-5 space-y-4"
                >
                  <div className="flex items-center gap-2 border-b border-[#F4F1EB] pb-3">
                    <KeyRound className="h-4 w-4 text-[#6C42B8]" aria-hidden="true" />
                    <h2 className="font-serif text-lg font-bold text-[#0B0A0F]">
                      {user.hasPassword === false ? 'Set Account Password' : 'Change Password'}
                    </h2>
                  </div>

                  {user.hasPassword !== false && (
                    <PasswordInput
                      id="sec-curr-pw"
                      label="Current Password"
                      autoComplete="current-password"
                      value={currPw}
                      onChange={(e) => setCurrPw(e.target.value)}
                    />
                  )}

                  <PasswordInput
                    id="sec-new-pw"
                    label="New Password"
                    autoComplete="new-password"
                    value={nextPw}
                    onChange={(e) => setNextPw(e.target.value)}
                  />

                  <PasswordStrength password={nextPw} />

                  <PasswordInput
                    id="sec-confirm-pw"
                    label="Confirm New Password"
                    autoComplete="new-password"
                    value={confirmNextPw}
                    onChange={(e) => setConfirmNextPw(e.target.value)}
                  />

                  <button
                    type="submit"
                    disabled={changingPw}
                    className="h-10 rounded-md bg-[#6C42B8] px-4 text-xs font-semibold text-[#FAF9F6] hover:bg-[#55309A] disabled:opacity-60"
                  >
                    {changingPw ? 'Updating...' : 'Update Password'}
                  </button>
                </form>
              </div>

              {/* Connected Accounts, Active Sessions & Security Log */}
              <div className="rounded-xl border border-[#D8C7FA] bg-white p-5 sm:p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F4F1EB] pb-3">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-4.5 w-4.5 text-[#6C42B8]" aria-hidden="true" />
                    <h2 className="font-serif text-lg font-bold text-[#0B0A0F]">
                      Connected Providers &amp; Sessions
                    </h2>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {(user.authProviders ?? ['password']).map((p) => (
                      <span
                        key={p}
                        className="rounded-md border border-[#D8C7FA] bg-[#FAF9F6] px-2.5 py-1 font-mono text-[11px] font-semibold uppercase text-[#0B0A0F]"
                      >
                        {p.replace('_', ' ')}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-[#FAF9F6] p-4">
                  <div className="text-xs text-[#4A435C]">
                    <p className="font-semibold text-[#0B0A0F]">
                      Active Signed-In Sessions ({activeSessions.length || stats.activeSessionsCount})
                    </p>
                    <p className="mt-0.5">
                      Use &ldquo;Log out of all devices&rdquo; if you signed in on a shared browser.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void handleLogout()}
                      className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#D8C7FA] bg-white px-3.5 text-xs font-semibold text-[#0B0A0F] hover:bg-[#F4F1EB]"
                    >
                      <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Sign Out This Device</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setLogoutAllOpen(true)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#0B0A0F] px-3.5 text-xs font-semibold text-[#FAF9F6] hover:bg-[#272335]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Log Out of All Devices</span>
                    </button>
                  </div>
                </div>

                {securityEvents.length > 0 && (
                  <div>
                    <p className="mb-2 text-xs font-semibold text-[#0B0A0F]">Recent Security Activity</p>
                    <ul className="divide-y divide-[#F4F1EB] rounded-lg border border-[#D8C7FA] text-xs">
                      {securityEvents.slice(0, 5).map((ev) => (
                        <li
                          key={ev.id}
                          className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3.5 py-2.5"
                        >
                          <span className="font-mono font-semibold text-[#0B0A0F]">
                            {ev.eventType.replace(/_/g, ' ')}
                          </span>
                          <span className="text-[#4A435C]">
                            {ev.ipAddress} · {new Date(ev.createdAt).toLocaleString('en-IN')}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {/* Privacy Export & Delete Account */}
              <div className="rounded-xl border border-[#6C42B8]/30 bg-white p-5 sm:p-6 space-y-4">
                <div className="flex items-center gap-2 text-[#6C42B8]">
                  <AlertCircle className="h-4.5 w-4.5" aria-hidden="true" />
                  <h2 className="font-serif text-lg font-bold text-[#0B0A0F]">
                    Privacy &amp; Account Removal
                  </h2>
                </div>
                <p className="text-xs leading-relaxed text-[#4A435C]">
                  Download a complete JSON copy of your profile, saved addresses, orders, and reviews, or permanently delete your account. Statutory GST order totals remain anonymized per Indian tax rules.
                </p>
                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => void handleDownloadData()}
                    className="inline-flex h-10 items-center gap-1.5 rounded-md border border-[#D8C7FA] bg-[#FAF9F6] px-4 text-xs font-semibold text-[#0B0A0F] hover:bg-[#F4F1EB]"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Download My Data (JSON)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteOpen(true)}
                    className="inline-flex h-10 items-center gap-1.5 rounded-md bg-[#6C42B8] px-4 text-xs font-semibold text-[#FAF9F6] hover:bg-[#55309A]"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Delete My Account</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Confirm Order Cancellation */}
      <ConfirmDialog
        open={Boolean(cancelOrderNum)}
        title={`Cancel Order #${cancelOrderNum}?`}
        description="Your jars have not shipped yet. Cancelling restores the inventory immediately."
        confirmLabel="Yes, Cancel Order"
        loading={cancellingOrder}
        onConfirm={handleConfirmCancelOrder}
        onCancel={() => setCancelOrderNum(null)}
      />

      {/* Confirm Delete Address */}
      <ConfirmDialog
        open={Boolean(deletingAddress)}
        title={`Delete "${deletingAddress?.label}" Address?`}
        description="This saved delivery address will be permanently removed from your address book."
        confirmLabel="Delete Address"
        loading={deletingAddrLoading}
        onConfirm={handleConfirmDeleteAddress}
        onCancel={() => setDeletingAddress(null)}
      />

      {/* Confirm Delete Review */}
      <ConfirmDialog
        open={Boolean(deletingReview)}
        title="Delete Your Review?"
        description={`Remove your review for ${deletingReview?.productName || 'this pickle'}?`}
        confirmLabel="Delete Review"
        loading={deletingReviewLoading}
        onConfirm={handleConfirmDeleteReview}
        onCancel={() => setDeletingReview(null)}
      />

      {/* Confirm Logout All Devices */}
      <ConfirmDialog
        open={logoutAllOpen}
        title="Log Out of All Devices?"
        description="Every active session across phones and browsers—including this one—will be signed out immediately."
        confirmLabel="Log Out Everywhere"
        tone="neutral"
        loading={loggingOutAll}
        onConfirm={handleConfirmLogoutAll}
        onCancel={() => setLogoutAllOpen(false)}
      />

      {/* Confirm Delete Account */}
      <ConfirmDialog
        open={deleteOpen}
        title="Permanently Delete Account?"
        description="Your profile, saved addresses, and wishlist will be deleted. Past GST invoices are anonymized. This cannot be undone."
        confirmLabel="Delete Permanently"
        loading={deletingAccount}
        onConfirm={handleConfirmDeleteAccount}
        onCancel={() => {
          setDeleteOpen(false);
          setDeleteConfirmText('');
          setDeletePassword('');
        }}
      >
        <div className="space-y-3">
          <div>
            <label htmlFor="del-confirm-word" className="block text-xs font-semibold text-[#0B0A0F] mb-1">
              Type <span className="font-mono text-[#6C42B8]">DELETE</span> to confirm
            </label>
            <input
              id="del-confirm-word"
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
              placeholder="DELETE"
              className="h-10 w-full rounded-md border border-[#D8C7FA] bg-white px-3 font-mono text-sm"
            />
          </div>
          {user.hasPassword !== false && (
            <PasswordInput
              id="del-acct-pw"
              label="Enter Password to Confirm"
              value={deletePassword}
              onChange={(e) => setDeletePassword(e.target.value)}
            />
          )}
        </div>
      </ConfirmDialog>
    </div>
  );
};
