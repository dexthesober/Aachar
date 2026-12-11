import { jsPDF } from 'jspdf';
import type { ShippingAddressJson } from '../../db/schema.ts';

export interface ShippingLabelData {
  orderNumber: string;
  createdAt: string | Date;
  customerName: string;
  customerPhone: string;
  shippingAddress: ShippingAddressJson;
  shippingMethod: string;
  paymentMethod: string;
  totalAmount: number;
  courierName?: string | null;
  trackingNumber?: string | null;
  itemCount: number;
  weightGrams?: number;
  fssaiNumber?: string;
  senderName?: string;
  senderAddress?: string;
  hidePrices?: boolean;
}

export function buildShippingLabelPdf(data: ShippingLabelData): jsPDF {
  // A6 portrait shipping label: 105mm x 148mm
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: [105, 148],
  });

  const w = 105;
  const margin = 6;
  const contentW = w - margin * 2;
  let y = 7;

  // Outer frame
  doc.setDrawColor(31, 25, 21);
  doc.setLineWidth(0.5);
  doc.rect(4, 4, w - 8, 140);

  // Header band
  doc.setFillColor(31, 25, 21);
  doc.rect(4, 4, w - 8, 15, 'F');
  doc.setTextColor(250, 247, 242);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('RANA AACHAR', margin + 1, 11);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.text(`FSSAI: ${data.fssaiNumber || '12224027000814'}`, margin + 1, 16);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text(
    data.shippingMethod === 'express' ? 'AIR EXPRESS' : 'SURFACE',
    w - margin - 1,
    12,
    { align: 'right' }
  );

  y = 24;
  doc.setTextColor(31, 25, 21);

  // Courier & Payment mode box
  const isCod = data.paymentMethod === 'cod';
  doc.setFillColor(242, 236, 225);
  doc.rect(margin, y, contentW, 13, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text(data.courierName || 'Shiprocket Surface', margin + 2, y + 5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.text(`AWB: ${data.trackingNumber || 'PENDING-AWB'}`, margin + 2, y + 10);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  const payLabel = isCod
    ? data.hidePrices
      ? 'COD'
      : `COD: Rs.${data.totalAmount}`
    : 'PREPAID';
  doc.text(payLabel, w - margin - 2, y + 7.5, { align: 'right' });

  y += 17;

  // Ship To
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(120, 105, 92);
  doc.text('DELIVER TO:', margin, y);
  y += 4;

  doc.setTextColor(31, 25, 21);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text(data.shippingAddress.fullName || data.customerName, margin, y);
  y += 4.5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  const addrLines = [
    data.shippingAddress.line1,
    data.shippingAddress.line2,
    `${data.shippingAddress.city}, ${data.shippingAddress.state} - ${data.shippingAddress.pincode}`,
  ].filter(Boolean) as string[];
  for (const rawLine of addrLines) {
    const wrapped = doc.splitTextToSize(rawLine, contentW);
    for (const part of wrapped) {
      doc.text(part, margin, y);
      y += 4;
    }
  }
  doc.setFont('helvetica', 'bold');
  doc.text(`Ph: ${data.shippingAddress.phone || data.customerPhone}`, margin, y);
  y += 6;

  // Divider
  doc.setDrawColor(210, 198, 180);
  doc.line(margin, y, w - margin, y);
  y += 5;

  // Pseudo-barcode strip derived deterministically from Order + AWB
  const codeSeed = `${data.trackingNumber || data.orderNumber}`;
  let bx = margin + 4;
  doc.setFillColor(31, 25, 21);
  for (let i = 0; i < 48; i++) {
    const ch = codeSeed.charCodeAt(i % codeSeed.length);
    const barW = ((ch + i) % 3 === 0 ? 1.1 : 0.6);
    if (bx + barW < w - margin - 4) {
      doc.rect(bx, y, barW, 13, 'F');
    }
    bx += barW + ((ch % 2 === 0) ? 0.8 : 1.1);
  }
  y += 16.5;

  doc.setFont('courier', 'bold');
  doc.setFontSize(8.5);
  doc.text(
    `${data.orderNumber}  ·  ${data.itemCount} Jars  ·  ${data.weightGrams || 750}g`,
    w / 2,
    y,
    { align: 'center' }
  );
  y += 6;

  // Handling & fragile note
  doc.setFillColor(253, 240, 237);
  doc.rect(margin, y, contentW, 8, 'F');
  doc.setTextColor(184, 51, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.text('FRAGILE GLASS PICKLE JARS · HANDLE WITH CARE · KEEP UPRIGHT', w / 2, y + 5, {
    align: 'center',
  });
  y += 12;

  // Return address
  doc.setTextColor(94, 82, 72);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.text('IF UNDELIVERED, RETURN TO:', margin, y);
  y += 3.5;
  doc.setFont('helvetica', 'normal');
  const senderAddr = doc.splitTextToSize(
    `${data.senderName || 'Rana Aachar Courtyard Kitchen'} — ${
      data.senderAddress || 'B-42, Heritage Spice Courtyard, C-Scheme, Jaipur, Rajasthan 302001'
    }`,
    contentW
  );
  for (const sLine of senderAddr) {
    doc.text(sLine, margin, y);
    y += 3.5;
  }

  return doc;
}

export function downloadShippingLabelPdf(data: ShippingLabelData): void {
  const doc = buildShippingLabelPdf(data);
  doc.save(`Rana-Aachar-Label-${data.orderNumber}.pdf`);
}
