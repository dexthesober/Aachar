import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileText,
  Package,
  ShieldCheck,
  Truck,
  UserPlus,
} from 'lucide-react';
import { trackEcommercePurchaseOnce } from '../lib/analytics-events';
import {
  downloadOrderInvoicePdf,
  getServerPdfUrl,
  type InvoiceOrder,
} from '../lib/invoice';
import { formatINR } from '../lib/pricing';
import { buildAuthHeaders, useStore } from '../store/useStore';

interface OrderSuccessDTO extends InvoiceOrder {
  id: number;
  userId?: number | null;
  orderStatus: string;
  estimatedDeliveryDate?: string | null;
}

interface OrderSuccessPageProps {
  orderNumber: string;
  initialToken?: string;
  onNavigate: (path: string) => void;
}

export const OrderSuccessPage: React.FC<OrderSuccessPageProps> = ({
  orderNumber,
  initialToken = '',
  onNavigate,
}) => {
  const { sessionToken, user, cookieConsent, setAuth, pushToast } = useStore();
  const [guestToken, setGuestToken] = useState<string>(() => {
    if (initialToken) return initialToken;
    try {
      return window.sessionStorage.getItem(`rana_guest_token_${orderNumber}`) || '';
    } catch {
      return '';
    }
  });
  const [order, setOrder] = useState<OrderSuccessDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Guest account conversion state
  const [password, setPassword] = useState('');
  const [creatingAccount, setCreatingAccount] = useState(false);
  const [accountCreated, setAccountCreated] = useState(false);

  useEffect(() => {
    if (initialToken) {
      setGuestToken(initialToken);
      try {
        window.sessionStorage.setItem(`rana_guest_token_${orderNumber}`, initialToken);
      } catch {
        // ignore
      }
    }
  }, [initialToken, orderNumber]);

  useEffect(() => {
    const qs = guestToken ? `?token=${encodeURIComponent(guestToken)}` : '';
    fetch(`/api/orders/${encodeURIComponent(orderNumber)}/summary${qs}`, {
      credentials: 'include',
      headers: buildAuthHeaders(sessionToken),
    })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Could not retrieve order confirmation.');
        }
        return data;
      })
      .then((data) => {
        if (data?.order) {
          const loaded: OrderSuccessDTO = { ...data.order, items: data.items ?? [] };
          setOrder(loaded);
          trackEcommercePurchaseOnce(loaded, cookieConsent);
        }
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Unable to load order.');
      })
      .finally(() => setLoading(false));
  }, [orderNumber, guestToken, sessionToken, cookieConsent]);

  const handleGuestCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!guestToken || password.length < 8) {
      pushToast('Enter a password of at least 8 characters.', 'error');
      return;
    }
    setCreatingAccount(true);
    try {
      const res = await fetch(
        `/api/orders/${encodeURIComponent(orderNumber)}/guest-register`,
        {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ password, guestToken }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        pushToast(data.error || 'Unable to create account.', 'error');
        return;
      }
      setAuth(data.user, data.token);
      setAccountCreated(true);
      pushToast('Account created & order linked!', 'success');
    } catch {
      pushToast('Network error creating account.', 'error');
    } finally {
      setCreatingAccount(false);
    }
  };

  const triggerServerDownload = async (type: 'invoice' | 'packing-slip') => {
    if (!order) return;
    const url = getServerPdfUrl(order.orderNumber, { type, guestToken });
    try {
      const res = await fetch(url, {
        credentials: 'include',
        headers: buildAuthHeaders(sessionToken),
      });
      if (!res.ok) {
        downloadOrderInvoicePdf(order, type === 'packing-slip' ? 'packing_slip' : 'invoice');
        return;
      }
      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objUrl;
      a.download =
        type === 'packing-slip'
          ? `Rana-Aachar-Packing-Slip-${order.orderNumber}.pdf`
          : `Rana-Aachar-Invoice-${order.orderNumber}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(objUrl);
    } catch {
      downloadOrderInvoicePdf(order, type === 'packing-slip' ? 'packing_slip' : 'invoice');
    }
  };

  const etaFormatted = order?.estimatedDeliveryDate
    ? new Date(order.estimatedDeliveryDate).toLocaleDateString('en-IN', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : '3–5 business days';

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-12">
      <div className="rounded-xl border border-[#D8C7FA] bg-white p-6 sm:p-8 shadow-sm">
        <div className="flex flex-col items-center text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#6C42B8]/10 text-[#6C42B8]">
            <CheckCircle2 className="h-8 w-8" />
          </div>
          <p className="mt-4 font-mono text-xs font-semibold text-[#6C42B8] uppercase">
            Order Confirmed · Jaipur Heritage Kitchen
          </p>
          <h1 className="mt-1 font-serif text-3xl font-bold text-[#0B0A0F]">
            Dhanyavaad! Your Jars Are Confirmed
          </h1>
          <p className="mt-2 text-sm text-[#4A435C]">
            Order Reference:{' '}
            <strong className="font-mono text-[#0B0A0F]">{orderNumber}</strong>
            {order?.invoiceNumber && (
              <>
                {' '}
                · Invoice{' '}
                <strong className="font-mono text-[#0B0A0F]">{order.invoiceNumber}</strong>
              </>
            )}
          </p>
        </div>

        {loading ? (
          <div className="mt-8 h-40 animate-pulse rounded-lg bg-[#F4F1EB]" />
        ) : error || !order ? (
          <div className="mt-8 rounded-lg border border-[#D8C7FA] bg-[#FAF9F6] p-6 text-center space-y-3">
            <p className="text-sm text-[#4A435C]">
              {error || 'Sign in or enter your email/phone on the Track Order page to view full order details.'}
            </p>
            <button
              type="button"
              onClick={() =>
                onNavigate(`/track-order?orderNumber=${encodeURIComponent(orderNumber)}`)
              }
              className="h-10 rounded-md bg-[#6C42B8] px-5 text-xs font-semibold text-white"
            >
              Track Order With Email / Phone
            </button>
          </div>
        ) : (
          <div className="mt-8 space-y-6 border-t border-[#D8C7FA] pt-6">
            <div className="grid gap-4 rounded-lg bg-[#FAF9F6] p-4 text-xs sm:grid-cols-2">
              <div className="space-y-1">
                <p className="font-semibold text-[#0B0A0F]">Delivery Destination</p>
                <p className="text-[#4A435C]">{order.customerName}</p>
                <p className="text-[#4A435C]">{order.shippingAddress.line1}</p>
                <p className="text-[#4A435C]">
                  {order.shippingAddress.city}, {order.shippingAddress.state} -{' '}
                  {order.shippingAddress.pincode}
                </p>
                <p className="font-medium text-[#6C42B8]">Est. Delivery: {etaFormatted}</p>
              </div>
              <div className="space-y-1">
                <p className="font-semibold text-[#0B0A0F]">Payment & GST Details</p>
                <p className="text-[#4A435C]">
                  Method: {order.paymentMethod.toUpperCase()} ({order.paymentStatus.replace(/_/g, ' ')})
                </p>
                {order.buyerGstin && (
                  <p className="font-mono text-[#0B0A0F]">Buyer GSTIN: {order.buyerGstin}</p>
                )}
                <p className="text-[#4A435C]">Confirmation & invoice sent to {order.customerEmail}</p>
              </div>
            </div>

            <div className="space-y-2 text-sm">
              <p className="font-serif font-bold text-[#0B0A0F]">Ordered Jars & Packs</p>
              <ul className="divide-y divide-[#F4F1EB]">
                {order.items.map((item, idx) => (
                  <li key={idx} className="flex justify-between py-2">
                    <span className="text-[#0B0A0F]">
                      {item.productName} ({item.variantLabel}) × {item.quantity}
                    </span>
                    <span className="font-mono font-semibold text-[#0B0A0F] tabular-nums">
                      {formatINR(item.totalPrice)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-1.5 border-t border-[#D8C7FA] pt-4 text-sm text-[#4A435C] tabular-nums">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span className="font-mono">{formatINR(order.subtotal)}</span>
              </div>
              {order.discountAmount > 0 && (
                <div className="flex justify-between text-[#6C42B8]">
                  <span>Coupon Discount</span>
                  <span className="font-mono">-{formatINR(order.discountAmount)}</span>
                </div>
              )}
              <div className="flex justify-between text-xs">
                <span>
                  {order.isIntraState ? 'Includes CGST + SGST' : 'Includes IGST'}
                </span>
                <span className="font-mono">{formatINR(order.gstAmount)}</span>
              </div>
              <div className="flex justify-between">
                <span>Shipping</span>
                <span className="font-mono">
                  {order.shippingFee === 0 ? 'FREE' : formatINR(order.shippingFee)}
                </span>
              </div>
              {order.codFee > 0 && (
                <div className="flex justify-between">
                  <span>COD Handling Fee</span>
                  <span className="font-mono">{formatINR(order.codFee)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-[#D8C7FA] pt-2 text-base font-bold text-[#0B0A0F]">
                <span>
                  {order.paymentMethod === 'cod' ? 'Payable on Delivery' : 'Total Paid'}
                </span>
                <span className="font-mono">{formatINR(order.totalAmount)}</span>
              </div>
            </div>

            {/* Guest -> Account Conversion Box */}
            {!user && !order.userId && guestToken && !accountCreated && (
              <form
                onSubmit={handleGuestCreateAccount}
                className="rounded-xl border border-[#B896FA]/40 bg-[#FAF9F6] p-4 space-y-3"
              >
                <div className="flex items-start gap-2.5">
                  <UserPlus className="mt-0.5 h-5 w-5 shrink-0 text-[#6C42B8]" />
                  <div>
                    <h2 className="font-serif text-base font-bold text-[#0B0A0F]">
                      Save Your Address &amp; Track Orders Easily
                    </h2>
                    <p className="text-xs text-[#4A435C]">
                      Choose a password for <strong>{order.customerEmail}</strong> to create a
                      Rana Aachar pantry account and link this order automatically.
                    </p>
                  </div>
                </div>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="password"
                    minLength={8}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Create a password (8+ chars)"
                    className="h-10 flex-1 rounded-md border border-[#D8C7FA] bg-white px-3 text-sm"
                  />
                  <button
                    type="submit"
                    disabled={creatingAccount}
                    className="h-10 rounded-md bg-[#0B0A0F] px-5 text-xs font-semibold text-[#FAF9F6] hover:bg-[#272335] disabled:opacity-60"
                  >
                    {creatingAccount ? 'Creating...' : 'Create Pantry Account'}
                  </button>
                </div>
              </form>
            )}

            {accountCreated && (
              <p className="flex items-center gap-2 rounded-lg border border-[#6C42B8]/30 bg-[#6C42B8]/10 px-4 py-2.5 text-xs font-semibold text-[#3B1F73]">
                <ShieldCheck className="h-4 w-4" />
                <span>Account created and order {order.orderNumber} linked to your profile!</span>
              </p>
            )}

            <div className="flex flex-wrap gap-3 pt-2">
              <button
                type="button"
                onClick={() => void triggerServerDownload('invoice')}
                className="inline-flex h-11 items-center gap-2 rounded-md border border-[#0B0A0F] px-4 text-xs sm:text-sm font-semibold text-[#0B0A0F] hover:bg-[#F4F1EB]"
              >
                <Download className="h-4 w-4" />
                <span>Download GST Invoice (PDF)</span>
              </button>
              <button
                type="button"
                onClick={() => void triggerServerDownload('packing-slip')}
                className="inline-flex h-11 items-center gap-2 rounded-md border border-[#D8C7FA] px-4 text-xs sm:text-sm font-semibold text-[#0B0A0F] hover:bg-[#FAF9F6]"
              >
                <FileText className="h-4 w-4" />
                <span>Packing Slip (PDF)</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onNavigate(
                    `/track-order?orderNumber=${encodeURIComponent(order.orderNumber)}${
                      guestToken ? `&token=${encodeURIComponent(guestToken)}` : ''
                    }`
                  )
                }
                className="inline-flex h-11 items-center gap-2 rounded-md bg-[#6C42B8] px-5 text-xs sm:text-sm font-semibold text-[#FAF9F6] hover:bg-[#55309A]"
              >
                <Truck className="h-4 w-4" />
                <span>Track Shipment</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/shop')}
                className="inline-flex h-11 items-center gap-2 rounded-md bg-[#F4F1EB] px-4 text-xs sm:text-sm font-semibold text-[#0B0A0F]"
              >
                <Package className="h-4 w-4" />
                <span>Continue Shopping</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
