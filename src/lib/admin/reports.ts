export function escapeCsvCell(val: unknown): string {
  if (val === null || val === undefined) return '';
  const raw = String(val).replace(/\0/g, '');
  const safe = /^\s*[=+\-@]|^[\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function buildCsvDocument(headers: string[], rows: Array<Array<unknown>>): string {
  const headerLine = headers.map(escapeCsvCell).join(',');
  const dataLines = rows.map((row) => row.map(escapeCsvCell).join(','));
  return [headerLine, ...dataLines].join('\n');
}

export interface GstOrderItemForReport {
  gstRate: number;
  hsnCode: string;
  taxableValue: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  gstAmount: number;
  totalPrice: number;
}

export function aggregateGstReportByRate(items: GstOrderItemForReport[]) {
  const byRate = new Map<
    number,
    {
      gstRate: number;
      taxableValue: number;
      cgstAmount: number;
      sgstAmount: number;
      igstAmount: number;
      totalGst: number;
      invoiceValue: number;
      itemLines: number;
    }
  >();

  for (const item of items) {
    const rate = Number(item.gstRate || 12);
    const entry = byRate.get(rate) ?? {
      gstRate: rate,
      taxableValue: 0,
      cgstAmount: 0,
      sgstAmount: 0,
      igstAmount: 0,
      totalGst: 0,
      invoiceValue: 0,
      itemLines: 0,
    };
    entry.taxableValue += Number(item.taxableValue || 0);
    entry.cgstAmount += Number(item.cgstAmount || 0);
    entry.sgstAmount += Number(item.sgstAmount || 0);
    entry.igstAmount += Number(item.igstAmount || 0);
    entry.totalGst += Number(item.gstAmount || 0);
    entry.invoiceValue += Number(item.totalPrice || 0);
    entry.itemLines += 1;
    byRate.set(rate, entry);
  }

  return Array.from(byRate.values()).sort((a, b) => a.gstRate - b.gstRate);
}

export function aggregateSalesByPeriod(
  orders: Array<{
    createdAt: Date | string;
    totalAmount: number;
    subtotal: number;
    discountAmount: number;
    gstAmount: number;
    shippingFee: number;
    orderStatus: string;
    paymentStatus: string;
  }>,
  granularity: 'day' | 'week' | 'month'
) {
  const buckets = new Map<
    string,
    {
      period: string;
      orders: number;
      grossSales: number;
      discounts: number;
      shipping: number;
      gstCollected: number;
      netRevenue: number;
    }
  >();

  for (const o of orders) {
    if (o.orderStatus === 'cancelled' || o.orderStatus === 'pending_payment') continue;
    const d = o.createdAt instanceof Date ? o.createdAt : new Date(o.createdAt);
    let key = d.toISOString().slice(0, 10);
    if (granularity === 'month') {
      key = d.toISOString().slice(0, 7);
    } else if (granularity === 'week') {
      const utc = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
      const day = utc.getUTCDay() || 7;
      utc.setUTCDate(utc.getUTCDate() - day + 1);
      key = `W/${utc.toISOString().slice(0, 10)}`;
    }
    const row = buckets.get(key) ?? {
      period: key,
      orders: 0,
      grossSales: 0,
      discounts: 0,
      shipping: 0,
      gstCollected: 0,
      netRevenue: 0,
    };
    row.orders += 1;
    row.grossSales += o.subtotal;
    row.discounts += o.discountAmount;
    row.shipping += o.shippingFee;
    row.gstCollected += o.gstAmount;
    row.netRevenue += o.totalAmount;
    buckets.set(key, row);
  }

  return Array.from(buckets.values()).sort((a, b) => a.period.localeCompare(b.period));
}
