import {
  buildOrderPdfDocument,
  type OrderPdfData,
  type OrderPdfItem,
} from './orders/gst-invoice';

export interface InvoiceOrderItem extends OrderPdfItem {}

export interface InvoiceOrder extends OrderPdfData {}

export function downloadOrderInvoicePdf(
  order: InvoiceOrder,
  variant: 'invoice' | 'packing_slip' = 'invoice'
): void {
  const doc = buildOrderPdfDocument(order, { variant });
  const prefix =
    variant === 'packing_slip' ? 'Rana-Aachar-Packing-Slip' : 'Rana-Aachar-Invoice';
  doc.save(`${prefix}-${order.orderNumber}.pdf`);
}

export function getServerPdfUrl(
  orderNumber: string,
  options?: { type?: 'invoice' | 'packing-slip'; guestToken?: string | null }
): string {
  const params = new URLSearchParams();
  if (options?.type) params.set('type', options.type);
  if (options?.guestToken) params.set('token', options.guestToken);
  const qs = params.toString();
  return `/api/invoices/${encodeURIComponent(orderNumber)}${qs ? `?${qs}` : ''}`;
}
