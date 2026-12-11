import { jsPDF } from 'jspdf';

const STATE_GST_CODES: Record<string, string> = {
  'andaman and nicobar islands': '35',
  'andhra pradesh': '37',
  'arunachal pradesh': '12',
  assam: '18',
  bihar: '10',
  chandigarh: '04',
  chhattisgarh: '22',
  'dadra and nagar haveli and daman and diu': '26',
  delhi: '07',
  'new delhi': '07',
  goa: '30',
  gujarat: '24',
  haryana: '06',
  'himachal pradesh': '02',
  'jammu and kashmir': '01',
  jharkhand: '20',
  karnataka: '29',
  kerala: '32',
  ladakh: '38',
  lakshadweep: '31',
  'madhya pradesh': '23',
  maharashtra: '27',
  manipur: '14',
  meghalaya: '17',
  mizoram: '15',
  nagaland: '13',
  odisha: '21',
  puducherry: '34',
  punjab: '03',
  rajasthan: '08',
  sikkim: '11',
  'tamil nadu': '33',
  telangana: '36',
  tripura: '16',
  'uttar pradesh': '09',
  uttarakhand: '05',
  'west bengal': '19',
};

export function getGstStateCode(stateName: string | null | undefined): string {
  const key = (stateName || '').trim().toLowerCase();
  return STATE_GST_CODES[key] ?? '00';
}

/**
 * Indian Financial Year runs April 1 to March 31.
 * E.g. Dec 2026 -> "26-27"; Feb 2027 -> "26-27"; Apr 2027 -> "27-28".
 */
export function getIndianFinancialYear(date = new Date()): string {
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth(); // 0 = Jan, 3 = Apr
  const startYear = month >= 3 ? year : year - 1;
  const endYear = startYear + 1;
  const s = String(startYear % 100).padStart(2, '0');
  const e = String(endYear % 100).padStart(2, '0');
  return `${s}-${e}`;
}

export function formatInvoiceNumber(financialYear: string, sequence: number): string {
  return `RA/${financialYear}/${String(Math.max(1, sequence)).padStart(5, '0')}`;
}

const ONES = [
  '',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
];

const TENS = [
  '',
  '',
  'Twenty',
  'Thirty',
  'Forty',
  'Fifty',
  'Sixty',
  'Seventy',
  'Eighty',
  'Ninety',
];

function twoDigitsToWords(n: number): string {
  if (n === 0) return '';
  if (n < 20) return ONES[n];
  const t = Math.floor(n / 10);
  const o = n % 10;
  return o > 0 ? `${TENS[t]} ${ONES[o]}` : TENS[t];
}

function threeDigitsToWords(n: number): string {
  const h = Math.floor(n / 100);
  const rem = n % 100;
  const parts: string[] = [];
  if (h > 0) parts.push(`${ONES[h]} Hundred`);
  if (rem > 0) parts.push(twoDigitsToWords(rem));
  return parts.join(' ');
}

/**
 * Converts whole INR rupees into Indian numbering system words (Crore / Lakh / Thousand / Hundred).
 */
export function amountInWordsINR(amountRupees: number): string {
  const n = Math.max(0, Math.round(Number.isFinite(amountRupees) ? amountRupees : 0));
  if (n === 0) return 'Rupees Zero Only';

  const parts: string[] = [];
  const crore = Math.floor(n / 10000000);
  const lakh = Math.floor((n % 10000000) / 100000);
  const thousand = Math.floor((n % 100000) / 1000);
  const hundred = n % 1000;

  if (crore > 0) parts.push(`${threeDigitsToWords(crore)} Crore`);
  if (lakh > 0) parts.push(`${twoDigitsToWords(lakh)} Lakh`);
  if (thousand > 0) parts.push(`${twoDigitsToWords(thousand)} Thousand`);
  if (hundred > 0) parts.push(threeDigitsToWords(hundred));

  return `Rupees ${parts.join(' ')} Only`;
}

export interface ItemTaxSnapshotInput {
  unitPrice: number;
  quantity: number;
  gstRate: number;
  hsnCode?: string;
}

export interface ItemTaxSnapshotResult {
  lineGross: number;
  discountAmount: number;
  netLineAmount: number;
  taxableValue: number;
  gstAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  hsnCode: string;
  gstRate: number;
}

export function computeOrderItemsTaxSnapshot(params: {
  items: ItemTaxSnapshotInput[];
  discountRupees: number;
  isIntraState: boolean;
  gstInclusive: boolean;
}): ItemTaxSnapshotResult[] {
  const grossTotal = params.items.reduce(
    (s, item) => s + Math.max(0, item.unitPrice) * Math.max(1, item.quantity),
    0
  );
  const cappedDiscount = Math.min(Math.max(0, Math.round(params.discountRupees)), grossTotal);
  let remainingDiscount = cappedDiscount;

  return params.items.map((item, idx) => {
    const qty = Math.max(1, item.quantity);
    const lineGross = Math.max(0, item.unitPrice) * qty;
    let discountAmount = 0;
    if (grossTotal > 0 && cappedDiscount > 0) {
      if (idx === params.items.length - 1) {
        discountAmount = Math.min(lineGross, remainingDiscount);
      } else {
        discountAmount = Math.min(lineGross, Math.round((lineGross / grossTotal) * cappedDiscount));
        remainingDiscount = Math.max(0, remainingDiscount - discountAmount);
      }
    }
    const netLineAmount = Math.max(0, lineGross - discountAmount);
    const rate = item.gstRate || 12;
    let gstAmount = 0;
    let taxableValue = netLineAmount;
    if (params.gstInclusive) {
      gstAmount = Math.round(netLineAmount - netLineAmount / (1 + rate / 100));
      taxableValue = Math.max(0, netLineAmount - gstAmount);
    } else {
      gstAmount = Math.round((netLineAmount * rate) / 100);
      taxableValue = netLineAmount;
    }

    const cgstAmount = params.isIntraState ? Math.floor(gstAmount / 2) : 0;
    const sgstAmount = params.isIntraState ? gstAmount - cgstAmount : 0;
    const igstAmount = params.isIntraState ? 0 : gstAmount;

    return {
      lineGross,
      discountAmount,
      netLineAmount,
      taxableValue,
      gstAmount,
      cgstAmount,
      sgstAmount,
      igstAmount,
      hsnCode: item.hsnCode || '20019000',
      gstRate: rate,
    };
  });
}

export interface OrderPdfItem {
  productName: string;
  variantLabel: string;
  sku: string;
  hsnCode?: string | null;
  gstRate?: number | null;
  quantity: number;
  unitPrice: number;
  discountAmount?: number | null;
  taxableValue?: number | null;
  cgstAmount?: number | null;
  sgstAmount?: number | null;
  igstAmount?: number | null;
  gstAmount?: number | null;
  totalPrice: number;
}

export interface OrderPdfAddress {
  fullName?: string;
  phone?: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  pincode: string;
  country?: string;
}

export interface OrderPdfData {
  orderNumber: string;
  invoiceNumber?: string | null;
  invoiceGeneratedAt?: string | Date | null;
  createdAt: string | Date;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  paymentMethod: string;
  paymentStatus: string;
  shippingMethod?: string;
  subtotal: number;
  discountAmount: number;
  taxableValue?: number | null;
  gstAmount: number;
  cgstAmount?: number | null;
  sgstAmount?: number | null;
  igstAmount?: number | null;
  isIntraState?: boolean | null;
  gstInclusive?: boolean | null;
  shippingFee: number;
  codFee: number;
  totalAmount: number;
  couponCode?: string | null;
  buyerGstin?: string | null;
  giftMessage?: string | null;
  hidePricesOnPackingSlip?: boolean;
  orderNotes?: string | null;
  shippingAddress: OrderPdfAddress;
  billingAddress?: OrderPdfAddress | null;
  billingSameAsShipping?: boolean;
  items: OrderPdfItem[];
}

export interface BusinessSellerInfo {
  legalName: string;
  gstin: string;
  fssai: string;
  address: string;
  state: string;
  stateCode: string;
  supportEmail: string;
}

export const DEFAULT_SELLER_INFO: BusinessSellerInfo = {
  legalName: 'Rana Aachar Foods Pvt. Ltd.',
  gstin: '08AABCR4921M1Z5',
  fssai: '12224027000814',
  address: 'B-42, Heritage Spice Courtyard, C-Scheme, Jaipur, Rajasthan 302001',
  state: 'Rajasthan',
  stateCode: '08',
  supportEmail: 'namaste@ranaaachar.in',
};

function formatDateIn(d: string | Date | null | undefined): string {
  const date = d ? (d instanceof Date ? d : new Date(d)) : new Date();
  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function cleanPdfText(value: unknown, maxLen = 180): string {
  return String(value ?? '')
    .replace(/[\x00-\x1f\x7f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function buildOrderPdfDocument(
  order: OrderPdfData,
  options?: {
    variant?: 'invoice' | 'packing_slip';
    seller?: BusinessSellerInfo;
  }
): jsPDF {
  const variant = options?.variant ?? 'invoice';
  const seller = options?.seller ?? DEFAULT_SELLER_INFO;
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const isPackingSlip = variant === 'packing_slip';
  const hidePrices = isPackingSlip && Boolean(order.hidePricesOnPackingSlip);

  // Header band
  doc.setFillColor(31, 25, 21);
  doc.rect(0, 0, 595, 92, 'F');
  doc.setTextColor(250, 247, 242);
  doc.setFontSize(20);
  doc.text('RANA AACHAR', 36, 36);
  doc.setFontSize(10);
  doc.setTextColor(217, 138, 26);
  doc.text(
    isPackingSlip ? 'PACKING SLIP · DISPATCH MANIFEST' : 'TAX INVOICE (ORIGINAL FOR RECIPIENT)',
    36,
    54
  );
  doc.setFontSize(8.5);
  doc.setTextColor(227, 217, 198);
  doc.text(seller.legalName, 36, 72);

  doc.setFontSize(8.5);
  doc.setTextColor(250, 247, 242);
  doc.text(`GSTIN: ${seller.gstin}`, 370, 32);
  doc.text(`FSSAI Lic: ${seller.fssai}`, 370, 46);
  doc.text(`Origin: ${seller.state} (${seller.stateCode})`, 370, 60);
  doc.text(`Support: ${seller.supportEmail}`, 370, 74);

  // Invoice & Place of Supply block
  doc.setTextColor(31, 25, 21);
  doc.setFontSize(9.5);
  const invNum = cleanPdfText(order.invoiceNumber || `PENDING-${order.orderNumber}`, 64);
  const invDate = formatDateIn(order.invoiceGeneratedAt || order.createdAt);
  const shipState = cleanPdfText(order.shippingAddress.state, 60);
  const placeOfSupply = `${shipState} (${getGstStateCode(shipState)})`;

  doc.text(`Order #: ${cleanPdfText(order.orderNumber, 40)}`, 36, 118);
  if (!isPackingSlip) {
    doc.text(`Invoice #: ${invNum}`, 36, 133);
    doc.text(`Invoice Date: ${invDate}`, 36, 148);
    doc.text(`Place of Supply: ${placeOfSupply}`, 36, 163);
    doc.text(
      `Payment: ${cleanPdfText(order.paymentMethod, 20).toUpperCase()} (${cleanPdfText(order.paymentStatus, 24).toUpperCase()})`,
      36,
      178
    );
  } else {
    doc.text(`Order Date: ${invDate}`, 36, 133);
    doc.text(`Shipping: ${cleanPdfText(order.shippingMethod || 'standard', 24).toUpperCase()}`, 36, 148);
    if (order.giftMessage) {
      doc.setTextColor(184, 51, 42);
      doc.text('GIFT ORDER — HANDLE WITH CARE', 36, 168);
      doc.setTextColor(31, 25, 21);
    }
  }

  // Bill To & Ship To blocks
  const billAddr =
    !order.billingSameAsShipping && order.billingAddress
      ? order.billingAddress
      : order.shippingAddress;

  doc.setFontSize(9);
  if (!isPackingSlip) {
    doc.text('Billed To:', 235, 118);
    doc.text(cleanPdfText(billAddr.fullName || order.customerName, 48), 235, 132);
    doc.text(cleanPdfText(billAddr.line1, 32), 235, 145);
    doc.text(
      `${cleanPdfText(billAddr.city, 30)}, ${cleanPdfText(billAddr.state, 30)} - ${cleanPdfText(billAddr.pincode, 12)}`,
      235,
      158
    );
    if (order.buyerGstin) {
      doc.text(`Buyer GSTIN: ${cleanPdfText(order.buyerGstin, 20)}`, 235, 171);
    } else {
      doc.text(`Ph: ${cleanPdfText(order.customerPhone, 20)}`, 235, 171);
    }
  }

  const shipX = isPackingSlip ? 300 : 415;
  doc.text('Ship To:', shipX, 118);
  doc.text(cleanPdfText(order.shippingAddress.fullName || order.customerName, 48), shipX, 132);
  doc.text(cleanPdfText(order.shippingAddress.line1, 34), shipX, 145);
  if (order.shippingAddress.line2) {
    doc.text(cleanPdfText(order.shippingAddress.line2, 34), shipX, 158);
  }
  doc.text(
    `${cleanPdfText(order.shippingAddress.city, 30)}, ${cleanPdfText(order.shippingAddress.state, 30)} - ${cleanPdfText(order.shippingAddress.pincode, 12)}`,
    shipX,
    order.shippingAddress.line2 ? 171 : 158
  );
  doc.text(`Ph: ${cleanPdfText(order.shippingAddress.phone || order.customerPhone, 20)}`, shipX, 184);

  // Table header
  let y = 216;
  doc.setFillColor(242, 236, 225);
  doc.rect(36, y - 14, 523, 22, 'F');
  doc.setFontSize(8.5);
  doc.setTextColor(31, 25, 21);

  if (hidePrices) {
    doc.text('Product & Jar Weight', 44, y);
    doc.text('SKU', 340, y);
    doc.text('HSN', 435, y);
    doc.text('Qty', 515, y);
  } else {
    doc.text('Item Description', 42, y);
    doc.text('HSN', 216, y);
    doc.text('Qty', 268, y);
    doc.text('Rate', 298, y);
    doc.text('Taxable', 350, y);
    doc.text(order.isIntraState ? 'CGST+SGST' : 'IGST', 416, y);
    doc.text('Total', 506, y);
  }

  y += 20;
  const computedLines = computeOrderItemsTaxSnapshot({
    items: order.items.map((it) => ({
      unitPrice: it.unitPrice,
      quantity: it.quantity,
      gstRate: it.gstRate ?? 12,
      hsnCode: it.hsnCode || '20019000',
    })),
    discountRupees: order.discountAmount || 0,
    isIntraState: Boolean(order.isIntraState),
    gstInclusive: order.gstInclusive ?? true,
  });

  for (let i = 0; i < order.items.length; i++) {
    const item = order.items[i];
    const snap = computedLines[i];
    const hsn = item.hsnCode || snap.hsnCode;
    const rate = item.gstRate ?? snap.gstRate;
    const taxable = item.taxableValue && item.taxableValue > 0 ? item.taxableValue : snap.taxableValue;
    const gstAmt = item.gstAmount && item.gstAmount > 0 ? item.gstAmount : snap.gstAmount;
    const lineNet = item.totalPrice - (item.discountAmount ?? snap.discountAmount);

    if (hidePrices) {
      doc.text(cleanPdfText(`${item.productName} (${item.variantLabel})`, 52), 44, y);
      doc.text(cleanPdfText(item.sku, 24), 340, y);
      doc.text(cleanPdfText(hsn, 16), 435, y);
      doc.text(String(item.quantity), 518, y);
    } else {
      doc.text(cleanPdfText(`${item.productName} (${item.variantLabel})`, 34), 42, y);
      doc.text(cleanPdfText(hsn, 16), 216, y);
      doc.text(String(item.quantity), 272, y);
      doc.text(`Rs.${item.unitPrice}`, 298, y);
      doc.text(`Rs.${taxable}`, 350, y);
      doc.text(`Rs.${gstAmt} (${rate}%)`, 416, y);
      doc.text(`Rs.${Math.max(0, lineNet)}`, 506, y);
    }
    y += 18;
    if (y > 670) {
      doc.addPage();
      y = 50;
    }
  }

  y += 10;
  doc.setDrawColor(227, 217, 198);
  doc.line(36, y, 559, y);
  y += 20;

  if (hidePrices) {
    doc.setFontSize(10);
    doc.text('Prices hidden as requested for gift delivery.', 36, y);
    y += 22;
  } else {
    const isIntra = Boolean(order.isIntraState);
    const totalTaxable =
      order.taxableValue && order.taxableValue > 0
        ? order.taxableValue
        : Math.max(0, order.subtotal - order.discountAmount - order.gstAmount);
    const cgst = order.cgstAmount ?? (isIntra ? Math.floor(order.gstAmount / 2) : 0);
    const sgst = order.sgstAmount ?? (isIntra ? order.gstAmount - cgst : 0);
    const igst = order.igstAmount ?? (isIntra ? 0 : order.gstAmount);

    const rows: Array<[string, string]> = [
      ['Merchandise Subtotal', `Rs.${order.subtotal}`],
    ];
    if (order.discountAmount > 0) {
      rows.push([
        `Coupon Discount${order.couponCode ? ` (${cleanPdfText(order.couponCode, 24)})` : ''}`,
        `- Rs.${order.discountAmount}`,
      ]);
    }
    rows.push(['Taxable Value (Excl. GST)', `Rs.${totalTaxable}`]);
    if (isIntra) {
      rows.push(['CGST (6%)', `Rs.${cgst}`]);
      rows.push(['SGST (6%)', `Rs.${sgst}`]);
    } else {
      rows.push(['IGST (12%)', `Rs.${igst}`]);
    }
    rows.push(['Shipping & Handling', order.shippingFee === 0 ? 'FREE' : `Rs.${order.shippingFee}`]);
    if (order.codFee > 0) {
      rows.push(['Cash on Delivery Fee', `Rs.${order.codFee}`]);
    }

    doc.setFontSize(9);
    for (const [label, val] of rows) {
      doc.text(label, 330, y);
      doc.text(val, 502, y);
      y += 16;
    }

    doc.setFontSize(11);
    doc.text('Grand Total:', 330, y + 6);
    doc.text(`Rs.${order.totalAmount}`, 502, y + 6);
    y += 28;

    doc.setFontSize(8.5);
    doc.setTextColor(94, 82, 72);
    doc.text(`Amount in Words: ${amountInWordsINR(order.totalAmount)}`, 36, y);
    y += 20;
  }

  if (order.giftMessage) {
    doc.setFontSize(9);
    doc.setTextColor(184, 51, 42);
    doc.text(`Gift Message: "${cleanPdfText(order.giftMessage, 140)}"`, 36, y);
    y += 18;
  }
  if (order.orderNotes) {
    doc.setFontSize(8.5);
    doc.setTextColor(94, 82, 72);
    doc.text(`Delivery Note: ${cleanPdfText(order.orderNotes, 140)}`, 36, y);
    y += 18;
  }

  // Footer
  doc.setDrawColor(227, 217, 198);
  doc.line(36, 750, 559, 750);
  doc.setFontSize(8);
  doc.setTextColor(94, 82, 72);
  doc.text(`For ${seller.legalName} — Authorized Signatory (Computer Generated)`, 36, 766);
  doc.text(
    `Registered Kitchen: ${seller.address}`,
    36,
    780
  );
  doc.text(
    'Subject to Jaipur, Rajasthan jurisdiction. Thank you for choosing Rana Aachar.',
    36,
    794
  );

  return doc;
}

export function generateOrderPdfBuffer(
  order: OrderPdfData,
  options?: {
    variant?: 'invoice' | 'packing_slip';
    seller?: BusinessSellerInfo;
  }
): Buffer {
  const doc = buildOrderPdfDocument(order, options);
  const ab = doc.output('arraybuffer');
  return Buffer.from(ab);
}
