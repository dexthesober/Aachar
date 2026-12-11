import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Download, Search, Truck, XCircle } from 'lucide-react';
import { canCustomerCancelOrder, getOrderStatusLabel } from '../lib/orders/state-machine';
import { downloadOrderInvoicePdf, getServerPdfUrl, type InvoiceOrder } from '../lib/invoice';
import { formatINR } from '../lib/pricing';
import { useStore } from '../store/useStore';

interface TrackedOrder extends InvoiceOrder {
  orderStatus: string;
  courierName?: string | null;
  trackingNumber?: string | null;
  estimatedDeliveryDate?: string | null;
  timeline: Array<{
    status: string;
    title: string;
    description: string;
    timestamp: string;
  }>;
}

interface TrackOrderPageProps {
  initialOrderNumber?: string;
  initialToken?: string;
}

export const TrackOrderPage: React.FC<TrackOrderPageProps> = ({
  initialOrderNumber = '',
  initialToken = '',
}) => {
  const { pushToast } = useStore();
  const [orderNumber, setOrderNumber] = useState(initialOrderNumber);
  const [contact, setContact] = useState('');
  const [guestToken, setGuestToken] = useState(initialToken);
  const [loading, setLoading] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState('');
  const [order, setOrder] = useState<TrackedOrder | null>(null);

  const performLookup = useCallback(
    async (ordNum: string, contactVal = '', tok = '') => {
      if (!ordNum.trim()) return;
      setLoading(true);
      setError('');
      try {
        const qs = new URLSearchParams({ orderNumber: ordNum.trim() });
        if (contactVal.trim()) qs.set('contact', contactVal.trim());
        if (tok.trim()) qs.set('token', tok.trim());
        const res = await fetch(`/api/orders/track?${qs.toString()}`);
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || 'Order not found.');
          setOrder(null);
          return;
        }
        if (data.guestToken) setGuestToken(data.guestToken);
        setOrder({ ...data.order, items: data.items ?? [] });
      } catch {
        setError('Network error looking up shipment.');
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    if (initialOrderNumber && initialToken) {
      void performLookup(initialOrderNumber, '', initialToken);
    }
  }, [initialOrderNumber, initialToken, performLookup]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void performLookup(orderNumber, contact, guestToken);
  };

  const handleCancelOrder = async () => {
    if (!order) return;
    setCancelling(true);
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(order.orderNumber)}/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reason: 'Customer cancelled via Track Order page',
          guestToken,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        pushToast(data.error || 'Could not cancel order.', 'error');
        return;
      }
      pushToast(`Order ${order.orderNumber} cancelled.`, 'info');
      setOrder({ ...order, ...data.order });
    } catch {
      pushToast('Network error cancelling order.', 'error');
    } finally {
      setCancelling(false);
    }
  };

  const handleInvoicePdf = async () => {
    if (!order) return;
    const url = getServerPdfUrl(order.orderNumber, { type: 'invoice', guestToken });
    try {
      const res = await fetch(url);
      if (!res.ok) {
        downloadOrderInvoicePdf(order);
        return;
      }
      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objUrl;
      a.download = `Rana-Aachar-Invoice-${order.orderNumber}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(objUrl);
    } catch {
      downloadOrderInvoicePdf(order);
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
      <div className="text-center max-w-xl mx-auto">
        <p className="font-mono text-xs text-[#6C42B8] uppercase">
          Guest &amp; Member Shipment Lookup
        </p>
        <h1 className="mt-1 font-serif text-3xl font-bold text-[#0B0A0F] sm:text-4xl">
          Track Your Pickle Dispatch
        </h1>
        <p className="mt-2 text-sm text-[#4A435C]">
          Enter your Rana Aachar order number and checkout email or phone (try sample{' '}
          <button
            type="button"
            onClick={() => {
              setOrderNumber('RA-2026-1001');
              setContact('ananya.sharma@example.in');
              void performLookup('RA-2026-1001', 'ananya.sharma@example.in');
            }}
            className="font-mono font-semibold text-[#6C42B8] underline"
          >
            RA-2026-1001
          </button>
          ) to view live courier milestones.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="mt-8 grid gap-3 rounded-xl border border-[#D8C7FA] bg-white p-5 sm:grid-cols-12"
      >
        <div className="sm:col-span-5">
          <label htmlFor="track-order-num" className="block text-xs font-semibold text-[#0B0A0F] mb-1">
            Order Number *
          </label>
          <input
            id="track-order-num"
            required
            value={orderNumber}
            onChange={(e) => setOrderNumber(e.target.value.toUpperCase())}
            placeholder="RA-2026-1001"
            className="h-10 w-full rounded-md border border-[#D8C7FA] px-3 font-mono text-sm uppercase"
          />
        </div>
        <div className="sm:col-span-4">
          <label htmlFor="track-contact" className="block text-xs font-semibold text-[#0B0A0F] mb-1">
            Email or 10-Digit Phone *
          </label>
          <input
            id="track-contact"
            required={!guestToken}
            value={contact}
            onChange={(e) => setContact(e.target.value)}
            placeholder="ananya.sharma@example.in"
            className="h-10 w-full rounded-md border border-[#D8C7FA] px-3 text-sm"
          />
        </div>
        <div className="sm:col-span-3 flex items-end">
          <button
            type="submit"
            disabled={loading}
            className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-md bg-[#6C42B8] text-sm font-semibold text-[#FAF9F6] hover:bg-[#55309A]"
          >
            <Search className="h-4 w-4" />
            <span>{loading ? 'Searching...' : 'Track'}</span>
          </button>
        </div>
      </form>

      {error && (
        <p role="alert" className="mt-4 rounded-lg border border-[#6C42B8]/30 bg-[#6C42B8]/10 p-4 text-sm text-[#6C42B8]">
          {error}
        </p>
      )}

      {order && (
        <div className="mt-8 rounded-xl border border-[#D8C7FA] bg-white p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#D8C7FA] pb-4">
            <div>
              <p className="font-mono text-lg font-bold text-[#0B0A0F]">{order.orderNumber}</p>
              <p className="text-xs text-[#4A435C]">
                Courier: {order.courierName || 'Shiprocket Surface'}
                {order.trackingNumber ? ` · AWB ${order.trackingNumber}` : ''}
                {order.invoiceNumber ? ` · Invoice ${order.invoiceNumber}` : ''}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 rounded bg-[#6C42B8]/10 px-3 py-1 font-mono text-xs font-semibold uppercase text-[#6C42B8]">
                <Truck className="h-3.5 w-3.5" />
                {getOrderStatusLabel(order.orderStatus)}
              </span>
              <button
                type="button"
                onClick={() => void handleInvoicePdf()}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#D8C7FA] px-3 py-1.5 text-xs font-semibold text-[#0B0A0F] hover:bg-[#F4F1EB]"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Invoice PDF</span>
              </button>
              {canCustomerCancelOrder(order.orderStatus) && (
                <button
                  type="button"
                  disabled={cancelling}
                  onClick={() => void handleCancelOrder()}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#6C42B8]/40 px-3 py-1.5 text-xs font-semibold text-[#6C42B8] hover:bg-[#6C42B8]/10"
                >
                  <XCircle className="h-3.5 w-3.5" />
                  <span>{cancelling ? 'Cancelling...' : 'Cancel Order'}</span>
                </button>
              )}
            </div>
          </div>

          <ol className="space-y-4">
            {(order.timeline ?? []).map((step, idx) => (
              <li key={idx} className="flex gap-3.5">
                <CheckCircle2 className="h-5 w-5 shrink-0 text-[#6C42B8] mt-0.5" />
                <div>
                  <p className="font-serif text-sm font-semibold text-[#0B0A0F]">{step.title}</p>
                  <p className="text-xs text-[#4A435C]">{step.description}</p>
                  <p className="mt-0.5 font-mono text-[11px] text-[#6D6482]">
                    {new Date(step.timestamp).toLocaleString('en-IN')}
                  </p>
                </div>
              </li>
            ))}
          </ol>

          <div className="border-t border-[#D8C7FA] pt-4 text-sm">
            <p className="font-semibold text-[#0B0A0F] mb-2">Packed Jars</p>
            <ul className="space-y-1 text-[#4A435C]">
              {order.items.map((item, i) => (
                <li key={i} className="flex justify-between">
                  <span>
                    {item.productName} ({item.variantLabel}) × {item.quantity}
                  </span>
                  <span className="font-mono text-[#0B0A0F]">{formatINR(item.totalPrice)}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
};
