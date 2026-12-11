import React from 'react';
import { ChevronRight, Download, RotateCcw, XCircle } from 'lucide-react';
import { canCustomerCancelOrder } from '../../lib/orders/state-machine';
import { formatINR } from '../../lib/pricing';
import { downloadOrderInvoicePdf, type InvoiceOrder } from '../../lib/invoice';

export interface AccountOrderDTO extends InvoiceOrder {
  id: number;
  orderStatus: string;
  courierName?: string | null;
  trackingNumber?: string | null;
  timeline: Array<{
    status: string;
    title: string;
    description: string;
    timestamp: string;
  }>;
  items: Array<{
    id: number;
    productId: number;
    variantId: number;
    productName: string;
    variantLabel: string;
    sku: string;
    quantity: number;
    unitPrice: number;
    totalPrice: number;
    productSlug?: string;
    image?: string;
  }>;
}

interface OrderCardProps {
  order: AccountOrderDTO;
  onViewDetail: (orderNumber: string) => void;
  onReorder: (order: AccountOrderDTO) => void;
  onRequestCancel?: (orderNumber: string) => void;
}

const STATUS_BADGE_CLASS: Record<string, string> = {
  delivered: 'bg-[#6C42B8]/12 text-[#3B1F73] border-[#6C42B8]/30',
  shipped: 'bg-[#B896FA]/15 text-[#4C2889] border-[#B896FA]/35',
  out_for_delivery: 'bg-[#B896FA]/15 text-[#4C2889] border-[#B896FA]/35',
  pending_payment: 'bg-[#B896FA]/15 text-[#4C2889] border-[#B896FA]/35',
  confirmed: 'bg-[#6C42B8]/10 text-[#3B1F73] border-[#6C42B8]/25',
  packed: 'bg-[#F4F1EB] text-[#0B0A0F] border-[#D8C7FA]',
  placed: 'bg-[#F4F1EB] text-[#0B0A0F] border-[#D8C7FA]',
  cancelled: 'bg-[#6C42B8]/10 text-[#4C2889] border-[#6C42B8]/30',
  return_requested: 'bg-[#B896FA]/15 text-[#4C2889] border-[#B896FA]/35',
  returned: 'bg-[#6C42B8]/10 text-[#4C2889] border-[#6C42B8]/30',
  refunded: 'bg-[#6C42B8]/10 text-[#3B1F73] border-[#6C42B8]/25',
};

export const OrderCard: React.FC<OrderCardProps> = ({
  order,
  onViewDetail,
  onReorder,
  onRequestCancel,
}) => {
  const canCancel = canCustomerCancelOrder(order.orderStatus);
  const statusBadge =
    STATUS_BADGE_CLASS[order.orderStatus] ?? 'bg-[#F4F1EB] text-[#0B0A0F] border-[#D8C7FA]';

  return (
    <article className="rounded-xl border border-[#D8C7FA] bg-white p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#F4F1EB] pb-4">
        <div>
          <button
            type="button"
            onClick={() => onViewDetail(order.orderNumber)}
            className="inline-flex items-center gap-1 font-mono text-sm font-bold text-[#0B0A0F] hover:text-[#6C42B8]"
          >
            <span>Order #{order.orderNumber}</span>
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
          <p className="mt-0.5 text-xs text-[#4A435C]">
            Placed {new Date(order.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })} ·{' '}
            {order.paymentMethod.toUpperCase()} ({order.paymentStatus})
          </p>
        </div>

        <div className="flex items-center gap-3">
          <span
            className={`rounded border px-2.5 py-1 font-mono text-[11px] font-semibold uppercase ${statusBadge}`}
          >
            {order.orderStatus.replace(/_/g, ' ')}
          </span>
          <span className="font-mono text-base font-bold text-[#0B0A0F] tabular-nums">
            {formatINR(order.totalAmount)}
          </span>
        </div>
      </div>

      <ul className="space-y-1.5 text-sm text-[#4A435C]">
        {order.items.map((it) => (
          <li key={it.id} className="flex items-center justify-between gap-3">
            <span className="truncate">
              {it.productName} <span className="text-xs text-[#6D6482]">({it.variantLabel}) × {it.quantity}</span>
            </span>
            <span className="font-mono text-xs font-semibold text-[#0B0A0F] tabular-nums shrink-0">
              {formatINR(it.totalPrice)}
            </span>
          </li>
        ))}
      </ul>

      {order.trackingNumber && (
        <p className="rounded-md bg-[#FAF9F6] px-3 py-2 text-xs text-[#4A435C]">
          Courier: <strong className="text-[#0B0A0F]">{order.courierName || 'Shiprocket'}</strong> · AWB{' '}
          <span className="font-mono font-semibold text-[#0B0A0F]">{order.trackingNumber}</span>
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2.5 pt-1">
        <button
          type="button"
          onClick={() => onViewDetail(order.orderNumber)}
          className="inline-flex h-10 items-center gap-1 rounded-md bg-[#0B0A0F] px-4 text-xs font-semibold text-[#FAF9F6] hover:bg-[#272335]"
        >
          <span>View Details</span>
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() => onReorder(order)}
          className="inline-flex h-10 items-center gap-1.5 rounded-md border border-[#D8C7FA] bg-[#FAF9F6] px-3.5 text-xs font-semibold text-[#0B0A0F] hover:bg-[#F4F1EB]"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Reorder</span>
        </button>

        <button
          type="button"
          onClick={() => downloadOrderInvoicePdf(order)}
          className="inline-flex h-10 items-center gap-1.5 rounded-md border border-[#D8C7FA] bg-white px-3.5 text-xs font-semibold text-[#0B0A0F] hover:bg-[#F4F1EB]"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Invoice PDF</span>
        </button>

        {canCancel && onRequestCancel && (
          <button
            type="button"
            onClick={() => onRequestCancel(order.orderNumber)}
            className="inline-flex h-10 items-center gap-1.5 rounded-md px-3 text-xs font-semibold text-[#6C42B8] hover:bg-[#6C42B8]/10"
          >
            <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Cancel</span>
          </button>
        )}
      </div>
    </article>
  );
};
