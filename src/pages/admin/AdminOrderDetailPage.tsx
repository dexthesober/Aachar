import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  FileDown,
  Printer,
  RotateCcw,
  Save,
  Truck,
} from 'lucide-react';
import { FormSection } from '../../components/admin/FormSection';
import { PageHeader } from '../../components/admin/PageHeader';
import { ReauthModal } from '../../components/admin/ReauthModal';
import { StatusBadge } from '../../components/admin/StatusBadge';
import { can, PERMISSIONS } from '../../lib/admin/permissions';
import { downloadOrderInvoicePdf } from '../../lib/invoice';
import { getAllowedNextStatuses } from '../../lib/orders/state-machine';
import { downloadShippingLabelPdf } from '../../lib/orders/shipping-label';
import { buildAuthHeaders, useStore } from '../../store/useStore';

interface OrderDetailPayload {
  order: {
    id: number;
    orderNumber: string;
    invoiceNumber: string | null;
    customerName: string;
    customerEmail: string;
    customerPhone: string;
    buyerGstin: string | null;
    shippingAddress: {
      fullName: string;
      phone: string;
      line1: string;
      line2?: string;
      city: string;
      state: string;
      pincode: string;
      country?: string;
    };
    billingAddress: {
      fullName?: string;
      line1?: string;
      city?: string;
      state?: string;
      pincode?: string;
    } | null;
    shippingMethod: string;
    paymentMethod: string;
    paymentStatus: string;
    orderStatus: string;
    subtotal: number;
    discountAmount: number;
    taxableValue: number;
    gstAmount: number;
    cgstAmount: number;
    sgstAmount: number;
    igstAmount: number;
    isIntraState: boolean;
    shippingFee: number;
    codFee: number;
    totalAmount: number;
    couponCode: string | null;
    giftMessage: string | null;
    hidePricesOnPackingSlip: boolean;
    orderNotes: string | null;
    internalNotes: string | null;
    trackingNumber: string | null;
    courierName: string | null;
    razorpayPaymentId: string | null;
    version: number;
    createdAt: string;
  };
  items: Array<{
    id: number;
    productName: string;
    variantLabel: string;
    sku: string;
    hsnCode: string;
    gstRate: number;
    quantity: number;
    unitPrice: number;
    taxableValue: number;
    gstAmount: number;
    totalPrice: number;
  }>;
  history: Array<{
    id: number;
    fromStatus: string | null;
    toStatus: string;
    actorLabel: string;
    note: string | null;
    createdAt: string;
  }>;
  refunds: Array<{
    id: number;
    razorpayRefundId: string | null;
    amountPaise: number;
    status: string;
    reason: string;
    initiatedBy: string;
    createdAt: string;
  }>;
  refundedRupees: number;
  auditTrail: Array<{
    id: number;
    actorEmail: string;
    action: string;
    summary: string;
    createdAt: string;
  }>;
}

export const AdminOrderDetailPage: React.FC<{
  orderNumber: string;
  onNavigate: (path: string) => void;
}> = ({ orderNumber, onNavigate }) => {
  const { user, sessionToken, pushToast } = useStore();
  const [data, setData] = useState<OrderDetailPayload | null>(null);
  const [loading, setLoading] = useState(true);

  const [nextStatus, setNextStatus] = useState('');
  const [trackingNumber, setTrackingNumber] = useState('');
  const [courierName, setCourierName] = useState('');
  const [statusNote, setStatusNote] = useState('');
  const [internalNotes, setInternalNotes] = useState('');
  const [savingStatus, setSavingStatus] = useState(false);

  // Refund state
  const [refundRupees, setRefundRupees] = useState('');
  const [refundReason, setRefundReason] = useState('');
  const [reauthOpen, setReauthOpen] = useState(false);
  const [reauthError, setReauthError] = useState<string | null>(null);
  const [refundBusy, setRefundBusy] = useState(false);

  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch(`/api/admin/orders/${encodeURIComponent(orderNumber)}`, {
        credentials: 'include',
        headers: buildAuthHeaders(sessionToken),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.order) {
        setData(json);
        setNextStatus(json.order.orderStatus);
        setTrackingNumber(json.order.trackingNumber || '');
        setCourierName(json.order.courierName || 'Shiprocket Surface');
        setInternalNotes(json.order.internalNotes || '');
        const remaining = Math.max(0, json.order.totalAmount - (json.refundedRupees || 0));
        setRefundRupees(remaining > 0 ? String(remaining) : '');
      } else {
        setData(null);
        setLoadError(json.error || `Order ${orderNumber} could not be loaded.`);
      }
    } catch {
      setData(null);
      setLoadError('Network error while loading order details.');
    } finally {
      setLoading(false);
    }
  }, [orderNumber, sessionToken]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => onNavigate('/admin/orders')}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6C42B8]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Orders</span>
        </button>
        <div className="h-64 animate-pulse rounded-xl border border-[#D8C7FA] bg-white" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => onNavigate('/admin/orders')}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6C42B8]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Orders</span>
        </button>
        <div className="rounded-xl border border-[#D8C7FA] bg-white p-8 text-center space-y-3">
          <h1 className="font-serif text-xl font-bold text-[#0B0A0F]">
            Order Unavailable
          </h1>
          <p className="text-sm text-[#4A435C]">
            {loadError || `Order ${orderNumber} was not found.`}
          </p>
          <div className="flex justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => void load()}
              className="rounded-md bg-[#6C42B8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#55309A]"
            >
              Retry
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/admin/orders')}
              className="rounded-md border border-[#D8C7FA] px-4 py-2 text-xs font-semibold text-[#0B0A0F] hover:bg-[#FAF9F6]"
            >
              All Orders
            </button>
          </div>
        </div>
      </div>
    );
  }

  const { order, items, history, refunds: refundsList, refundedRupees, auditTrail } = data;
  const remainingRefundable = Math.max(0, order.totalAmount - refundedRupees);
  const allowedNext = getAllowedNextStatuses(order.orderStatus);
  const statusOptions = Array.from(new Set([order.orderStatus, ...allowedNext]));

  const updateOrderStatus = async (generateAwb = false) => {
    setSavingStatus(true);
    try {
      const res = await fetch(`/api/admin/orders/${order.id}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: buildAuthHeaders(sessionToken, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          orderStatus: nextStatus,
          trackingNumber: trackingNumber || undefined,
          courierName: courierName || undefined,
          note: statusNote || undefined,
          generateAwb,
          version: order.version,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        pushToast(json.error || 'Could not update order.', 'error');
        return;
      }
      pushToast(`Order ${order.orderNumber} updated to ${json.order.orderStatus}`, 'success');
      setStatusNote('');
      await load();
    } finally {
      setSavingStatus(false);
    }
  };

  const generateShiprocketAwb = async () => {
    const res = await fetch(`/api/admin/orders/${order.id}/shiprocket`, {
      method: 'POST',
      credentials: 'include',
      headers: buildAuthHeaders(sessionToken, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ action: 'create_shipment' }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) {
      pushToast(d.error || 'Shiprocket dispatch failed.', 'error');
      return;
    }
    pushToast(`AWB ${d.shipment.awbNumber} generated (${d.shipment.courierName})`, 'success');
    await load();
  };

  const markCodCollected = async () => {
    const res = await fetch(`/api/admin/orders/${order.id}/mark-cod-collected`, {
      method: 'POST',
      credentials: 'include',
      headers: buildAuthHeaders(sessionToken),
    });
    if (res.ok) {
      pushToast('COD remittance marked collected.', 'success');
      await load();
    }
  };

  const saveInternalNotes = async () => {
    const res = await fetch(`/api/admin/orders/${order.id}/notes`, {
      method: 'PATCH',
      credentials: 'include',
      headers: buildAuthHeaders(sessionToken, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ internalNotes }),
    });
    if (res.ok) {
      pushToast('Internal staff notes saved.', 'success');
      await load();
    }
  };

  const handleConfirmRefund = async (reauthPassword: string) => {
    setRefundBusy(true);
    setReauthError(null);
    try {
      const amountVal = Number(refundRupees);
      const res = await fetch(`/api/admin/orders/${order.id}/refund`, {
        method: 'POST',
        credentials: 'include',
        headers: buildAuthHeaders(sessionToken, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          amountRupees: amountVal > 0 ? amountVal : remainingRefundable,
          reason: refundReason.trim() || 'Admin issued refund',
          reauthPassword,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (json.reauthRequired) {
          setReauthError(json.error || 'Incorrect password.');
        } else {
          setReauthOpen(false);
          pushToast(json.error || 'Refund failed.', 'error');
        }
        return;
      }
      setReauthOpen(false);
      setRefundReason('');
      pushToast(`Refund processed for ${order.orderNumber}`, 'success');
      await load();
    } finally {
      setRefundBusy(false);
    }
  };

  const downloadInvoice = (variant: 'invoice' | 'packing_slip') => {
    downloadOrderInvoicePdf(
      {
        orderNumber: order.orderNumber,
        invoiceNumber: order.invoiceNumber,
        createdAt: order.createdAt,
        customerName: order.customerName,
        customerEmail: order.customerEmail,
        customerPhone: order.customerPhone,
        buyerGstin: order.buyerGstin,
        shippingAddress: {
          ...order.shippingAddress,
          country: order.shippingAddress.country || 'India',
        },
        billingAddress: order.billingAddress?.line1
          ? {
              fullName: order.billingAddress.fullName || order.customerName,
              line1: order.billingAddress.line1,
              city: order.billingAddress.city || '',
              state: order.billingAddress.state || '',
              pincode: order.billingAddress.pincode || '',
            }
          : null,
        paymentMethod: order.paymentMethod,
        paymentStatus: order.paymentStatus,
        subtotal: order.subtotal,
        discountAmount: order.discountAmount,
        taxableValue: order.taxableValue,
        gstAmount: order.gstAmount,
        cgstAmount: order.cgstAmount,
        sgstAmount: order.sgstAmount,
        igstAmount: order.igstAmount,
        isIntraState: order.isIntraState,
        shippingFee: order.shippingFee,
        codFee: order.codFee,
        totalAmount: order.totalAmount,
        couponCode: order.couponCode,
        giftMessage: order.giftMessage,
        hidePricesOnPackingSlip: order.hidePricesOnPackingSlip,
        items: items.map((i) => ({
          productName: i.productName,
          variantLabel: i.variantLabel,
          sku: i.sku,
          hsnCode: i.hsnCode,
          gstRate: i.gstRate,
          quantity: i.quantity,
          unitPrice: i.unitPrice,
          taxableValue: i.taxableValue,
          gstAmount: i.gstAmount,
          totalPrice: i.totalPrice,
        })),
      },
      variant
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Order ${order.orderNumber}`}
        subtitle={`Placed ${new Date(order.createdAt).toLocaleString('en-IN')} · Invoice ${order.invoiceNumber || 'Pending'}`}
        breadcrumbs={[
          { label: 'Orders', href: '/admin/orders' },
          { label: order.orderNumber },
        ]}
        onNavigate={onNavigate}
        actions={
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => downloadInvoice('invoice')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8C7FA] bg-white px-3 py-2 text-xs font-semibold text-[#0B0A0F] hover:bg-[#F4F1EB]"
            >
              <FileDown className="h-3.5 w-3.5 text-[#6C42B8]" />
              <span>GST Invoice PDF</span>
            </button>
            <button
              type="button"
              onClick={() => downloadInvoice('packing_slip')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8C7FA] bg-white px-3 py-2 text-xs font-semibold text-[#0B0A0F] hover:bg-[#F4F1EB]"
            >
              <FileDown className="h-3.5 w-3.5 text-[#4A435C]" />
              <span>Packing Slip</span>
            </button>
            <button
              type="button"
              onClick={() =>
                downloadShippingLabelPdf({
                  orderNumber: order.orderNumber,
                  createdAt: order.createdAt,
                  customerName: order.customerName,
                  customerPhone: order.customerPhone,
                  shippingAddress: {
                    ...order.shippingAddress,
                    country: order.shippingAddress.country || 'India',
                  },
                  shippingMethod: order.shippingMethod,
                  paymentMethod: order.paymentMethod,
                  totalAmount: order.totalAmount,
                  courierName: order.courierName,
                  trackingNumber: order.trackingNumber,
                  itemCount: items.reduce((s, i) => s + i.quantity, 0),
                  hidePrices: order.hidePricesOnPackingSlip,
                })
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B0A0F] px-3 py-2 text-xs font-semibold text-[#FAF9F6] hover:bg-[#272335]"
            >
              <Printer className="h-3.5 w-3.5 text-[#B896FA]" />
              <span>A6 Shipping Label</span>
            </button>
          </div>
        }
      />

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left 8 Cols */}
        <div className="lg:col-span-8 space-y-6">
          {/* Line Items + GST Summary */}
          <FormSection
            title="Items & GST Tax Summary"
            actions={
              <div className="flex items-center gap-2">
                <StatusBadge status={order.orderStatus} />
                <StatusBadge status={order.paymentStatus} />
              </div>
            }
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#D8C7FA] text-[11px] uppercase text-[#6D6482]">
                    <th className="py-2">Pickle / Jar</th>
                    <th className="py-2">SKU / HSN</th>
                    <th className="py-2 text-right">Qty</th>
                    <th className="py-2 text-right">Taxable</th>
                    <th className="py-2 text-right">GST</th>
                    <th className="py-2 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFECE6]">
                  {items.map((it) => (
                    <tr key={it.id}>
                      <td className="py-2.5 pr-2 font-medium text-[#0B0A0F]">
                        {it.productName} ({it.variantLabel})
                      </td>
                      <td className="py-2.5 pr-2 font-mono text-[11px] text-[#4A435C]">
                        {it.sku} · {it.hsnCode} ({it.gstRate}%)
                      </td>
                      <td className="py-2.5 text-right font-mono">{it.quantity}</td>
                      <td className="py-2.5 text-right font-mono">₹{it.taxableValue}</td>
                      <td className="py-2.5 text-right font-mono">₹{it.gstAmount}</td>
                      <td className="py-2.5 text-right font-mono font-bold">₹{it.totalPrice}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-4 grid gap-2 border-t border-[#D8C7FA] pt-3 text-xs sm:grid-cols-2">
              <div className="space-y-1 text-[#4A435C]">
                <p>
                  <strong>Tax Regime:</strong>{' '}
                  {order.isIntraState
                    ? `Intra-State Rajasthan (CGST ₹${order.cgstAmount} + SGST ₹${order.sgstAmount})`
                    : `Inter-State IGST (₹${order.igstAmount})`}
                </p>
                {order.couponCode && (
                  <p>
                    <strong>Coupon Applied:</strong>{' '}
                    <span className="font-mono font-semibold text-[#6C42B8]">
                      {order.couponCode} (-₹{order.discountAmount})
                    </span>
                  </p>
                )}
                {order.giftMessage && (
                  <p className="rounded bg-[#FAF9F6] p-2 text-[#0B0A0F]">
                    <strong>Gift Message:</strong> {order.giftMessage}
                  </p>
                )}
              </div>
              <div className="space-y-1 text-right font-mono">
                <p>Subtotal: ₹{order.subtotal}</p>
                {order.discountAmount > 0 && (
                  <p className="text-[#6C42B8]">Discount: -₹{order.discountAmount}</p>
                )}
                <p>Shipping: {order.shippingFee === 0 ? 'FREE' : `₹${order.shippingFee}`}</p>
                {order.codFee > 0 && <p>COD Charge: ₹{order.codFee}</p>}
                <p className="border-t border-[#D8C7FA] pt-1 text-base font-bold text-[#0B0A0F]">
                  Grand Total: ₹{order.totalAmount.toLocaleString('en-IN')}
                </p>
                {refundedRupees > 0 && (
                  <p className="text-xs font-bold text-purple-700">
                    Refunded to date: -₹{refundedRupees}
                  </p>
                )}
              </div>
            </div>
          </FormSection>

          {/* Status History Timeline */}
          <FormSection title="Order Timeline & Audit History">
            <div className="space-y-3 text-xs">
              {history.map((h) => (
                <div key={h.id} className="flex items-start gap-3">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#6C42B8]" />
                  <div>
                    <p className="font-semibold text-[#0B0A0F]">
                      {h.fromStatus ? `${h.fromStatus} -> ` : ''}
                      <span className="uppercase">{h.toStatus}</span>{' '}
                      <span className="font-normal text-[#6D6482]">by {h.actorLabel}</span>
                    </p>
                    {h.note && <p className="text-[#4A435C]">{h.note}</p>}
                    <p className="font-mono text-[10px] text-[#6D6482]">
                      {new Date(h.createdAt).toLocaleString('en-IN')}
                    </p>
                  </div>
                </div>
              ))}
              {auditTrail.length > 0 && (
                <div className="border-t border-[#EFECE6] pt-3">
                  <p className="mb-2 text-[11px] font-bold uppercase text-[#6D6482]">
                    Staff Audit Log
                  </p>
                  {auditTrail.map((a) => (
                    <p key={a.id} className="text-[11px] text-[#4A435C]">
                      <span className="font-mono">{new Date(a.createdAt).toLocaleString('en-IN')}</span>{' '}
                      · <strong>{a.actorEmail}</strong>: {a.summary}
                    </p>
                  ))}
                </div>
              )}
            </div>
          </FormSection>
        </div>

        {/* Right 4 Cols */}
        <div className="lg:col-span-4 space-y-6">
          {/* Fulfilment & Shiprocket Control */}
          {can(user, PERMISSIONS.ORDERS_UPDATE) && (
            <FormSection title="Fulfilment & Courier">
              <div className="space-y-3 text-xs">
                <div>
                  <label className="font-semibold">Order Status</label>
                  <select
                    value={nextStatus}
                    onChange={(e) => setNextStatus(e.target.value)}
                    aria-label="Update order status"
                    className="mt-1 w-full rounded-md border border-[#D8C7FA] bg-[#FAF9F6] px-3 py-2 font-medium"
                  >
                    {statusOptions.map((st) => (
                      <option key={st} value={st}>
                        {st.replace(/_/g, ' ').toUpperCase()}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="font-semibold">Courier Partner</label>
                  <input
                    value={courierName}
                    onChange={(e) => setCourierName(e.target.value)}
                    className="mt-1 w-full rounded-md border border-[#D8C7FA] bg-white px-3 py-2"
                  />
                </div>

                <div>
                  <label className="font-semibold">AWB / Tracking Number</label>
                  <div className="mt-1 flex gap-1.5">
                    <input
                      value={trackingNumber}
                      onChange={(e) => setTrackingNumber(e.target.value)}
                      placeholder="Auto or enter AWB"
                      className="flex-1 rounded-md border border-[#D8C7FA] bg-white px-3 py-2 font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => void generateShiprocketAwb()}
                      title="Generate Mock Shiprocket AWB"
                      className="inline-flex items-center gap-1 rounded-md border border-[#D8C7FA] bg-[#FAF9F6] px-2.5 py-1.5 font-semibold text-[#0B0A0F] hover:bg-[#F4F1EB]"
                    >
                      <Truck className="h-3.5 w-3.5 text-[#6C42B8]" />
                      <span>AWB</span>
                    </button>
                  </div>
                </div>

                <div>
                  <label className="font-semibold">Customer Notification Note</label>
                  <input
                    value={statusNote}
                    onChange={(e) => setStatusNote(e.target.value)}
                    placeholder="Optional dispatch note..."
                    className="mt-1 w-full rounded-md border border-[#D8C7FA] bg-white px-3 py-2"
                  />
                </div>

                <button
                  type="button"
                  disabled={savingStatus}
                  onClick={() => void updateOrderStatus(false)}
                  className="w-full rounded-md bg-[#0B0A0F] py-2 font-semibold text-[#FAF9F6] hover:bg-[#272335] disabled:opacity-50"
                >
                  {savingStatus ? 'Saving Status...' : 'Save Status Update'}
                </button>

                {order.paymentMethod === 'cod' && order.paymentStatus !== 'cod_collected' && (
                  <button
                    type="button"
                    onClick={() => void markCodCollected()}
                    className="w-full rounded-md border border-[#6C42B8] bg-emerald-50 py-2 font-semibold text-[#6C42B8] hover:bg-emerald-100"
                  >
                    Mark COD Cash Collected
                  </button>
                )}
              </div>
            </FormSection>
          )}

          {/* Razorpay Refund Box (SUPER_ADMIN / orders.refund + Re-auth) */}
          {can(user, PERMISSIONS.ORDERS_REFUND) &&
            (order.paymentStatus === 'paid' || order.paymentStatus === 'partially_refunded') &&
            remainingRefundable > 0 && (
              <FormSection
                title="Issue Razorpay Refund"
                description={`Remaining refundable balance: ₹${remainingRefundable}`}
              >
                <div className="space-y-3 text-xs">
                  <div>
                    <label className="font-semibold">Refund Amount (INR)</label>
                    <input
                      type="number"
                      min={1}
                      max={remainingRefundable}
                      value={refundRupees}
                      onChange={(e) => setRefundRupees(e.target.value)}
                      className="mt-1 w-full rounded-md border border-[#D8C7FA] bg-white px-3 py-2 font-mono"
                    />
                  </div>
                  <div>
                    <label className="font-semibold">Reason</label>
                    <input
                      value={refundReason}
                      onChange={(e) => setRefundReason(e.target.value)}
                      placeholder="e.g., Transit jar breakage / customer request"
                      className="mt-1 w-full rounded-md border border-[#D8C7FA] bg-white px-3 py-2"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setReauthError(null);
                      setReauthOpen(true);
                    }}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-[#6C42B8] py-2 font-semibold text-white hover:bg-[#55309A]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Issue Refund (Verify Password)</span>
                  </button>
                </div>
              </FormSection>
            )}

          {refundsList.length > 0 && (
            <FormSection title="Refund Ledger">
              <div className="space-y-2 text-xs">
                {refundsList.map((rf) => (
                  <div key={rf.id} className="rounded-lg bg-[#FAF9F6] p-2.5">
                    <div className="flex justify-between font-mono font-bold text-[#0B0A0F]">
                      <span>₹{Math.round(rf.amountPaise / 100)}</span>
                      <StatusBadge status={rf.status} />
                    </div>
                    <p className="mt-1 text-[#4A435C]">{rf.reason}</p>
                    <p className="font-mono text-[10px] text-[#6D6482]">
                      {rf.razorpayRefundId || 'Test Refund'} · {rf.initiatedBy}
                    </p>
                  </div>
                ))}
              </div>
            </FormSection>
          )}

          {/* Customer & Address + Internal Notes */}
          <FormSection title="Customer & Shipping">
            <div className="space-y-2 text-xs text-[#4A435C]">
              <p className="font-semibold text-[#0B0A0F]">{order.customerName}</p>
              <p>{order.customerEmail}</p>
              <p className="font-mono">{order.customerPhone}</p>
              {order.buyerGstin && <p className="font-mono">Buyer GSTIN: {order.buyerGstin}</p>}
              <div className="border-t border-[#EFECE6] pt-2">
                <p>{order.shippingAddress.line1}</p>
                {order.shippingAddress.line2 && <p>{order.shippingAddress.line2}</p>}
                <p>
                  {order.shippingAddress.city}, {order.shippingAddress.state} -{' '}
                  {order.shippingAddress.pincode}
                </p>
              </div>
              {can(user, PERMISSIONS.ORDERS_UPDATE) && (
                <div className="border-t border-[#EFECE6] pt-3 space-y-2">
                  <label className="block font-semibold text-[#0B0A0F]">Internal Staff Notes</label>
                  <textarea
                    rows={3}
                    value={internalNotes}
                    onChange={(e) => setInternalNotes(e.target.value)}
                    className="w-full rounded-md border border-[#D8C7FA] bg-white p-2 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => void saveInternalNotes()}
                    className="inline-flex items-center gap-1 rounded-md border border-[#D8C7FA] bg-[#FAF9F6] px-3 py-1.5 font-semibold text-[#0B0A0F] hover:bg-[#F4F1EB]"
                  >
                    <Save className="h-3.5 w-3.5" />
                    <span>Save Note</span>
                  </button>
                </div>
              )}
            </div>
          </FormSection>
        </div>
      </div>

      <ReauthModal
        open={reauthOpen}
        title="Authorize Razorpay Refund"
        description={`Confirm your admin password to issue a ₹${refundRupees || remainingRefundable} refund on ${order.orderNumber}. This action is recorded in the Audit Log.`}
        actionLabel="Process Refund"
        loading={refundBusy}
        error={reauthError}
        onConfirm={(pw) => void handleConfirmRefund(pw)}
        onClose={() => setReauthOpen(false)}
      />
    </div>
  );
};
