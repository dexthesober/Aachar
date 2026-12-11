import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  Download,
  ExternalLink,
  FileText,
  MessageSquare,
  Package,
  RotateCcw,
  ShieldAlert,
  Star,
  X,
  XCircle,
} from 'lucide-react';
import type { ProductDTO } from '../lib/catalog';
import { downloadOrderInvoicePdf, getServerPdfUrl } from '../lib/invoice';
import { canCustomerCancelOrder } from '../lib/orders/state-machine';
import { formatINR } from '../lib/pricing';
import { orderReturnRequestSchema } from '../lib/validations/auth';
import { buildAuthHeaders, useStore } from '../store/useStore';
import { ConfirmDialog } from '../components/account/ConfirmDialog';
import type { AccountOrderDTO } from '../components/account/OrderCard';
import { OrderTimeline } from '../components/account/OrderTimeline';
import { Skeleton } from '../components/ui/index';

interface ReturnRequestDTO {
  id: number;
  reason: string;
  details: string;
  photos?: string[];
  status: string;
  createdAt: string;
}

interface OrderDetailDTO extends AccountOrderDTO {
  couponCode?: string | null;
  shippingMethod?: string;
  giftMessage?: string | null;
  orderNotes?: string | null;
  shippingAddress: AccountOrderDTO['shippingAddress'] & {
    fullName?: string;
    phone?: string;
  };
  returnRequests?: ReturnRequestDTO[];
}

interface OrderDetailPageProps {
  orderNumber: string;
  catalogProducts: ProductDTO[];
  onNavigate: (path: string) => void;
}

const RETURN_REASONS = [
  { value: 'damaged_jar', label: 'Damaged / Leaking Jar in Transit' },
  { value: 'wrong_item', label: 'Wrong Pickle Variant Delivered' },
  { value: 'quality_issue', label: 'Taste / Seal Quality Issue' },
  { value: 'missing_item', label: 'Missing Jar from Pack' },
] as const;

async function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read file'));
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 640;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.72));
      };
      img.onerror = () => resolve(String(reader.result));
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export const OrderDetailPage: React.FC<OrderDetailPageProps> = ({
  orderNumber,
  catalogProducts,
  onNavigate,
}) => {
  const { sessionToken, addToCart, pushToast } = useStore();
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [order, setOrder] = useState<OrderDetailDTO | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  // Return request form state with up to 3 photos
  const [returnOpen, setReturnOpen] = useState(false);
  const [returnReason, setReturnReason] = useState<
    'damaged_jar' | 'wrong_item' | 'quality_issue' | 'missing_item'
  >('damaged_jar');
  const [returnDetails, setReturnDetails] = useState('');
  const [returnPhotos, setReturnPhotos] = useState<string[]>([]);
  const [returnError, setReturnError] = useState<string | null>(null);
  const [returnSubmitting, setReturnSubmitting] = useState(false);

  const loadOrder = async () => {
    setLoading(true);
    setNotFound(false);
    try {
      const res = await fetch(
        `/api/account/orders/${encodeURIComponent(orderNumber)}`,
        {
          credentials: 'include',
          headers: buildAuthHeaders(sessionToken),
        }
      );
      if (res.status === 404) {
        setNotFound(true);
        setOrder(null);
        return;
      }
      if (!res.ok) {
        throw new Error('Could not load order');
      }
      const data = await res.json();
      setOrder(data.order);
    } catch {
      pushToast('Unable to load order details right now.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadOrder();
  }, [orderNumber, sessionToken]);

  const handleReorder = async () => {
    if (!order) return;
    let addedCount = 0;
    const skippedNames: string[] = [];

    for (const item of order.items) {
      const prod = catalogProducts.find((p) => p.id === item.productId);
      const variant = prod?.variants.find((v) => v.id === item.variantId);
      if (!prod || !variant || variant.stock <= 0) {
        skippedNames.push(`${item.productName} (${item.variantLabel})`);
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
      addedCount++;
    }

    if (skippedNames.length > 0) {
      pushToast(
        `${skippedNames.join(', ')} currently out of stock. Added ${addedCount} available item(s).`,
        'info'
      );
    } else if (addedCount > 0) {
      pushToast('All items from this order added to your bag.', 'success');
    }
  };

  const handleConfirmCancel = async () => {
    if (!order) return;
    setCancelling(true);
    try {
      const res = await fetch(
        `/api/orders/${encodeURIComponent(order.orderNumber)}/cancel`,
        {
          method: 'POST',
          credentials: 'include',
          headers: buildAuthHeaders(sessionToken, { 'Content-Type': 'application/json' }),
          body: JSON.stringify({ reason: 'Customer cancelled from My Orders' }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        pushToast(data.error || 'Could not cancel order.', 'error');
        return;
      }
      pushToast(`Order #${order.orderNumber} cancelled and stock restored.`, 'info');
      setCancelOpen(false);
      await loadOrder();
    } catch {
      pushToast('Unable to cancel order right now.', 'error');
    } finally {
      setCancelling(false);
    }
  };

  const handlePhotoFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    const remainingSlots = Math.max(0, 3 - returnPhotos.length);
    const chosen = files.slice(0, remainingSlots);
    const encoded: string[] = [];
    for (const f of chosen) {
      try {
        encoded.push(await compressImageToDataUrl(f));
      } catch {
        // ignore unreadable image
      }
    }
    setReturnPhotos((prev) => [...prev, ...encoded].slice(0, 3));
    e.target.value = '';
  };

  const handleSubmitReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order) return;
    setReturnError(null);

    const parsed = orderReturnRequestSchema.safeParse({
      reason: returnReason,
      details: returnDetails,
      photos: returnPhotos,
    });
    if (!parsed.success) {
      setReturnError(parsed.error.issues[0]?.message || 'Please describe the issue.');
      return;
    }

    setReturnSubmitting(true);
    try {
      const res = await fetch(
        `/api/account/orders/${encodeURIComponent(order.orderNumber)}/return`,
        {
          method: 'POST',
          credentials: 'include',
          headers: buildAuthHeaders(sessionToken, { 'Content-Type': 'application/json' }),
          body: JSON.stringify(parsed.data),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setReturnError(data.error || 'Unable to submit return request.');
        return;
      }
      pushToast('Jar replacement / return request submitted.', 'success');
      setReturnDetails('');
      setReturnPhotos([]);
      setReturnOpen(false);
      await loadOrder();
    } catch {
      setReturnError('Network error while submitting request.');
    } finally {
      setReturnSubmitting(false);
    }
  };

  const triggerPdfDownload = async (type: 'invoice' | 'packing-slip') => {
    if (!order) return;
    const url = getServerPdfUrl(order.orderNumber, { type });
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

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8 space-y-6">
        <Skeleton className="h-8 w-56 rounded-lg" />
        <Skeleton className="h-44 w-full rounded-xl" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }

  if (notFound || !order) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center">
        <div className="rounded-2xl border border-[#D8C7FA] bg-white p-8 space-y-4">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#6C42B8]/10 text-[#6C42B8]">
            <ShieldAlert className="h-7 w-7" aria-hidden="true" />
          </div>
          <p className="font-mono text-xs font-semibold uppercase tracking-wider text-[#6C42B8]">
            404 · Order Not Found
          </p>
          <h1 className="font-serif text-2xl font-bold text-[#0B0A0F]">
            We Couldn&apos;t Find That Order
          </h1>
          <p className="text-sm text-[#4A435C]">
            Order #{orderNumber} either does not exist or belongs to a different account.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('/account/orders')}
            className="h-10 rounded-md bg-[#0B0A0F] px-5 text-xs font-semibold text-[#FAF9F6]"
          >
            Back to My Orders
          </button>
        </div>
      </div>
    );
  }

  const canCancel = canCustomerCancelOrder(order.orderStatus);
  const isDelivered = order.orderStatus === 'delivered' || order.orderStatus === 'return_requested';

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D8C7FA] pb-5">
        <div>
          <button
            type="button"
            onClick={() => onNavigate('/account/orders')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#4A435C] hover:text-[#6C42B8]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to Orders</span>
          </button>
          <h1 className="mt-2 font-serif text-2xl sm:text-3xl font-bold text-[#0B0A0F]">
            Order <span className="font-mono">#{order.orderNumber}</span>
          </h1>
          <p className="mt-0.5 text-xs text-[#4A435C]">
            Placed on{' '}
            {new Date(order.createdAt).toLocaleString('en-IN', {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            })}{' '}
            · {order.paymentMethod.toUpperCase()} ({order.paymentStatus.replace(/_/g, ' ')})
            {order.invoiceNumber ? ` · Invoice ${order.invoiceNumber}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void triggerPdfDownload('invoice')}
            className="inline-flex h-10 items-center gap-1.5 rounded-md border border-[#D8C7FA] bg-white px-4 text-xs font-semibold text-[#0B0A0F] hover:bg-[#F4F1EB]"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Tax Invoice PDF</span>
          </button>

          <button
            type="button"
            onClick={() => void triggerPdfDownload('packing-slip')}
            className="inline-flex h-10 items-center gap-1.5 rounded-md border border-[#D8C7FA] bg-white px-3.5 text-xs font-semibold text-[#0B0A0F] hover:bg-[#F4F1EB]"
          >
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Packing Slip</span>
          </button>

          <button
            type="button"
            onClick={() => void handleReorder()}
            className="inline-flex h-10 items-center gap-1.5 rounded-md bg-[#0B0A0F] px-4 text-xs font-semibold text-[#FAF9F6] hover:bg-[#272335]"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reorder</span>
          </button>

          {canCancel && (
            <button
              type="button"
              onClick={() => setCancelOpen(true)}
              className="inline-flex h-10 items-center gap-1.5 rounded-md border border-[#6C42B8]/40 bg-[#6C42B8]/8 px-4 text-xs font-semibold text-[#6C42B8] hover:bg-[#6C42B8]/15"
            >
              <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Cancel Order</span>
            </button>
          )}
        </div>
      </div>

      {/* Live Timeline */}
      <section className="min-w-0 rounded-xl border border-[#D8C7FA] bg-white p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-serif text-lg font-bold text-[#0B0A0F]">
            Shipment &amp; Packaging Timeline
          </h2>
          <span className="rounded bg-[#F4F1EB] px-2.5 py-1 font-mono text-xs font-semibold uppercase text-[#0B0A0F]">
            {order.orderStatus.replace(/_/g, ' ')}
          </span>
        </div>
        <OrderTimeline
          orderStatus={order.orderStatus}
          timeline={order.timeline}
          courierName={order.courierName}
          trackingNumber={order.trackingNumber}
        />
      </section>

      {/* Items & GST Breakup */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="min-w-0 lg:col-span-7 rounded-xl border border-[#D8C7FA] bg-white p-4 sm:p-6 space-y-4">
          <div className="flex items-center gap-2 border-b border-[#F4F1EB] pb-3">
            <Package className="h-4.5 w-4.5 text-[#6C42B8]" aria-hidden="true" />
            <h2 className="font-serif text-lg font-bold text-[#0B0A0F]">
              Pickles &amp; Jars ({order.items.length})
            </h2>
          </div>

          <ul className="divide-y divide-[#F4F1EB]">
            {order.items.map((item) => (
              <li key={item.id} className="flex items-start justify-between gap-4 py-3.5">
                <div className="flex items-start gap-3 min-w-0">
                  {item.image && (
                    <img
                      src={item.image}
                      alt={item.productName}
                      className="h-14 w-14 rounded-lg border border-[#D8C7FA] object-cover shrink-0 bg-[#F4F1EB]"
                    />
                  )}
                  <div className="min-w-0">
                    {item.productSlug ? (
                      <a
                        href={`/product/${item.productSlug}`}
                        onClick={(e) => {
                          e.preventDefault();
                          onNavigate(`/product/${item.productSlug}`);
                        }}
                        className="inline-flex max-w-full items-center gap-1 font-serif text-sm font-semibold text-[#0B0A0F] hover:text-[#6C42B8]"
                      >
                        <span className="truncate">{item.productName}</span>
                        <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                      </a>
                    ) : (
                      <p className="font-serif text-sm font-semibold text-[#0B0A0F]">
                        {item.productName}
                      </p>
                    )}
                    <p className="break-words text-xs text-[#4A435C]">
                      Pack: {item.variantLabel} · Qty {item.quantity} ·{' '}
                      <span className="font-mono break-all">{item.sku}</span>
                    </p>
                    {isDelivered && item.productSlug && (
                      <button
                        type="button"
                        onClick={() => onNavigate(`/product/${item.productSlug}#reviews`)}
                        className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-[#6C42B8] hover:underline"
                      >
                        <Star className="h-3 w-3" aria-hidden="true" />
                        <span>Write Review</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="text-right font-mono tabular-nums shrink-0">
                  <p className="text-sm font-bold text-[#0B0A0F]">
                    {formatINR(item.totalPrice)}
                  </p>
                  <p className="text-[11px] text-[#6D6482]">
                    {formatINR(item.unitPrice)} each
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="min-w-0 lg:col-span-5 space-y-5">
          {/* Delivery Address */}
          <div className="rounded-xl border border-[#D8C7FA] bg-white p-5 space-y-2">
            <h2 className="font-serif text-base font-bold text-[#0B0A0F]">
              Delivery Address
            </h2>
            <p className="text-sm font-semibold text-[#0B0A0F]">
              {order.shippingAddress.fullName || order.customerName}
            </p>
            <p className="text-xs text-[#4A435C]">{order.shippingAddress.line1}</p>
            {order.shippingAddress.line2 && (
              <p className="text-xs text-[#4A435C]">{order.shippingAddress.line2}</p>
            )}
            <p className="text-xs text-[#4A435C]">
              {order.shippingAddress.city}, {order.shippingAddress.state} —{' '}
              <span className="font-mono font-semibold">{order.shippingAddress.pincode}</span>
            </p>
            <p className="font-mono text-xs text-[#4A435C]">
              Phone: +91 {order.shippingAddress.phone || order.customerPhone}
            </p>
            {order.buyerGstin && (
              <p className="font-mono text-xs text-[#0B0A0F]">
                Buyer GSTIN: {order.buyerGstin}
              </p>
            )}
            {(order.giftMessage || order.orderNotes) && (
              <div className="mt-2 border-t border-[#F4F1EB] pt-2 text-xs text-[#4A435C] space-y-1">
                {order.giftMessage && <p>Gift Note: {order.giftMessage}</p>}
                {order.orderNotes && <p>Order Note: {order.orderNotes}</p>}
              </div>
            )}
          </div>

          {/* Invoice Breakup */}
          <div className="rounded-xl border border-[#D8C7FA] bg-white p-5 space-y-2.5 text-xs">
            <h2 className="font-serif text-base font-bold text-[#0B0A0F]">
              Payment &amp; GST Summary
            </h2>
            <div className="flex justify-between text-[#4A435C]">
              <span>Items Subtotal</span>
              <span className="font-mono text-[#0B0A0F] tabular-nums">
                {formatINR(order.subtotal)}
              </span>
            </div>
            {order.discountAmount > 0 && (
              <div className="flex justify-between text-[#6C42B8]">
                <span>
                  Coupon Discount {order.couponCode ? `(${order.couponCode})` : ''}
                </span>
                <span className="font-mono tabular-nums">
                  −{formatINR(order.discountAmount)}
                </span>
              </div>
            )}
            <div className="flex justify-between text-[#4A435C]">
              <span>Shipping ({order.shippingMethod || 'standard'})</span>
              <span className="font-mono text-[#0B0A0F] tabular-nums">
                {order.shippingFee > 0 ? formatINR(order.shippingFee) : 'FREE'}
              </span>
            </div>
            {order.codFee > 0 && (
              <div className="flex justify-between text-[#4A435C]">
                <span>COD Handling Fee</span>
                <span className="font-mono text-[#0B0A0F] tabular-nums">
                  {formatINR(order.codFee)}
                </span>
              </div>
            )}
            <div className="flex justify-between text-[#4A435C]">
              <span>
                {order.isIntraState ? 'Included CGST + SGST' : 'Included IGST'}
              </span>
              <span className="font-mono text-[#0B0A0F] tabular-nums">
                {formatINR(order.gstAmount)}
              </span>
            </div>
            <div className="flex justify-between border-t border-[#D8C7FA] pt-2.5 text-sm font-bold text-[#0B0A0F]">
              <span>Grand Total</span>
              <span className="font-mono tabular-nums">{formatINR(order.totalAmount)}</span>
            </div>
          </div>
        </section>
      </div>

      {/* Return / Damage Claim with up to 3 Photo Attachments */}
      {isDelivered && (
        <section className="rounded-xl border border-[#D8C7FA] bg-white p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-serif text-lg font-bold text-[#0B0A0F]">
                Need Help With a Jar? (Return / Replacement)
              </h2>
              <p className="text-xs text-[#4A435C]">
                Leaking lid, damaged parcel, or wrong pack? Report within 7 days of delivery with up
                to 3 photos for a fast replacement.
              </p>
            </div>
            {order.orderStatus === 'delivered' && (
              <button
                type="button"
                onClick={() => setReturnOpen((p) => !p)}
                className="inline-flex h-10 items-center gap-1.5 rounded-md border border-[#D8C7FA] bg-[#FAF9F6] px-4 text-xs font-semibold text-[#0B0A0F] hover:bg-[#F4F1EB]"
              >
                <MessageSquare className="h-3.5 w-3.5 text-[#6C42B8]" aria-hidden="true" />
                <span>{returnOpen ? 'Hide Form' : 'Request Return / Issue'}</span>
              </button>
            )}
          </div>

          {returnOpen && (
            <form
              onSubmit={handleSubmitReturn}
              className="rounded-xl border border-[#D8C7FA] bg-[#FAF9F6] p-4 space-y-3"
            >
              <div>
                <label htmlFor="ret-reason" className="block text-xs font-semibold text-[#0B0A0F] mb-1">
                  Reason
                </label>
                <select
                  id="ret-reason"
                  value={returnReason}
                  onChange={(e) => setReturnReason(e.target.value as typeof returnReason)}
                  className="h-10 w-full rounded-md border border-[#D8C7FA] bg-white px-3 text-sm"
                >
                  {RETURN_REASONS.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="ret-details" className="block text-xs font-semibold text-[#0B0A0F] mb-1">
                  Issue Details (min 10 characters)
                </label>
                <textarea
                  id="ret-details"
                  rows={3}
                  value={returnDetails}
                  onChange={(e) => setReturnDetails(e.target.value)}
                  placeholder="Describe the jar seal or parcel condition..."
                  className="w-full rounded-md border border-[#D8C7FA] bg-white p-3 text-sm"
                />
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-semibold text-[#0B0A0F]">
                  Upload Parcel / Jar Photos (up to 3, optional)
                </label>
                <div className="flex flex-wrap items-center gap-3">
                  {returnPhotos.length < 3 && (
                    <label className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-md border border-[#D8C7FA] bg-white px-3.5 text-xs font-semibold text-[#0B0A0F] hover:bg-[#F4F1EB]">
                      <Camera className="h-3.5 w-3.5 text-[#6C42B8]" />
                      <span>Add Photos ({returnPhotos.length}/3)</span>
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        onChange={(e) => void handlePhotoFiles(e)}
                        className="sr-only"
                      />
                    </label>
                  )}
                  {returnPhotos.map((src, idx) => (
                    <div key={idx} className="relative">
                      <img
                        src={src}
                        alt={`Upload ${idx + 1}`}
                        className="h-14 w-14 rounded-md border border-[#D8C7FA] object-cover"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setReturnPhotos((prev) => prev.filter((_, i) => i !== idx))
                        }
                        aria-label={`Remove photo ${idx + 1}`}
                        className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#0B0A0F] text-white"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {returnError && (
                <p role="alert" className="text-xs font-medium text-[#6C42B8]">
                  {returnError}
                </p>
              )}

              <button
                type="submit"
                disabled={returnSubmitting}
                className="h-10 rounded-md bg-[#6C42B8] px-5 text-xs font-semibold text-[#FAF9F6] hover:bg-[#55309A] disabled:opacity-60"
              >
                {returnSubmitting ? 'Submitting...' : 'Submit Replacement Request'}
              </button>
            </form>
          )}

          {order.returnRequests && order.returnRequests.length > 0 && (
            <div className="space-y-2 border-t border-[#F4F1EB] pt-3">
              <p className="text-xs font-semibold text-[#0B0A0F]">Submitted Issue Tickets</p>
              {order.returnRequests.map((req) => (
                <div
                  key={req.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#D8C7FA] bg-[#FAF9F6] px-3.5 py-2.5 text-xs"
                >
                  <div className="space-y-1">
                    <p className="font-semibold text-[#0B0A0F] capitalize">
                      {req.reason.replace(/_/g, ' ')}
                    </p>
                    <p className="text-[#4A435C]">{req.details}</p>
                    {req.photos && req.photos.length > 0 && (
                      <div className="flex gap-2 pt-1">
                        {req.photos.map((p, i) => (
                          <img
                            key={i}
                            src={p}
                            alt={`Claim photo ${i + 1}`}
                            className="h-10 w-10 rounded border border-[#D8C7FA] object-cover"
                          />
                        ))}
                      </div>
                    )}
                  </div>
                  <span className="rounded bg-[#B896FA]/15 px-2 py-0.5 font-mono text-[11px] font-semibold uppercase text-[#4C2889]">
                    {req.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      <ConfirmDialog
        open={cancelOpen}
        title={`Cancel Order #${order.orderNumber}?`}
        description={
          order.paymentStatus === 'paid'
            ? 'Your jars have not been packed yet. Cancelling restores stock immediately and initiates a full Razorpay refund.'
            : 'Your jars have not been packed yet. Cancelling restores the inventory immediately.'
        }
        confirmLabel="Yes, Cancel Order"
        loading={cancelling}
        onConfirm={handleConfirmCancel}
        onCancel={() => setCancelOpen(false)}
      />
    </div>
  );
};
