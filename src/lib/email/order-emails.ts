import fs from 'node:fs';
import { getPublicAppBaseUrl, getServerEnv } from '../env.ts';
import {
  generateOrderPdfBuffer,
  type OrderPdfData,
} from '../orders/gst-invoice.ts';

function esc(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function wrapOrderEmailHtml(title: string, bodyHtml: string): string {
  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>${esc(title)}</title></head>
<body style="margin:0;padding:0;background:#FAF9F6;font-family:Georgia,serif;color:#0B0A0F;">
  <table width="100%" cellpadding="0" cellspacing="0" style="padding:28px 14px;background:#FAF9F6;">
    <tr>
      <td align="center">
        <table width="100%" style="max-width:600px;background:#FFFFFF;border:1px solid #D8C7FA;border-radius:12px;overflow:hidden;">
          <tr>
            <td style="background:#0B0A0F;padding:22px 26px;color:#FAF9F6;">
              <div style="font-size:21px;font-weight:bold;">Rana Aachar</div>
              <div style="font-family:Arial,sans-serif;font-size:11px;color:#B896FA;letter-spacing:1.4px;text-transform:uppercase;margin-top:4px;">Ghar Jaisa Swaad · Jaipur Heritage Kitchen</div>
            </td>
          </tr>
          <tr>
            <td style="padding:26px;font-family:Arial,sans-serif;font-size:14px;line-height:1.65;color:#252130;">
              ${bodyHtml}
            </td>
          </tr>
          <tr>
            <td style="background:#F4F1EB;padding:16px 26px;font-family:Arial,sans-serif;font-size:11px;color:#4A435C;border-top:1px solid #D8C7FA;">
              Rana Aachar Foods Pvt. Ltd. · B-42, Heritage Spice Courtyard, C-Scheme, Jaipur 302001 · FSSAI 12224027000814 · GSTIN 08AABCR4921M1Z5
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export interface OrderEmailPayload extends OrderPdfData {
  guestToken?: string;
  trackingNumber?: string | null;
  courierName?: string | null;
  estimatedDeliveryDate?: string | Date | null;
  refundAmount?: number;
  cancelReason?: string;
  failureReason?: string;
}

export function buildOrderConfirmedEmail(order: OrderEmailPayload): {
  subject: string;
  html: string;
  text: string;
} {
  const baseUrl = getPublicAppBaseUrl();
  const trackUrl = `${baseUrl}/track-order?orderNumber=${encodeURIComponent(order.orderNumber)}${
    order.guestToken ? `&token=${encodeURIComponent(order.guestToken)}` : ''
  }`;
  const isCod = order.paymentMethod === 'cod';
  const itemsHtml = order.items
    .map(
      (i) =>
        `<tr><td style="padding:8px 0;border-bottom:1px solid #EFECE6;">${esc(i.productName)} (${esc(
          i.variantLabel
        )}) × ${i.quantity}</td><td align="right" style="padding:8px 0;border-bottom:1px solid #EFECE6;font-weight:bold;">₹${
          i.totalPrice
        }</td></tr>`
    )
    .join('');

  const itemsText = order.items
    .map((i) => `- ${i.productName} (${i.variantLabel}) x${i.quantity}: INR ${i.totalPrice}`)
    .join('\n');

  const etaText = order.estimatedDeliveryDate
    ? new Date(order.estimatedDeliveryDate).toLocaleDateString('en-IN', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
      })
    : '3–5 business days';

  const subject = isCod
    ? `COD Order Confirmed: ${order.orderNumber} — Rana Aachar`
    : `Order Confirmed & Paid: ${order.orderNumber} — Rana Aachar`;

  const html = wrapOrderEmailHtml(
    subject,
    `<h2 style="font-family:Georgia,serif;color:#0B0A0F;margin:0 0 10px;">Namaste ${esc(
      order.customerName
    )},</h2>
     <p>Thank you for bringing homemade Rana Aachar to your dining table! Your order <strong>${esc(
       order.orderNumber
     )}</strong> is confirmed and being freshly packed at our Jaipur courtyard kitchen.</p>
     <div style="background:#FAF9F6;border:1px solid #D8C7FA;border-radius:8px;padding:14px 16px;margin:16px 0;">
       <div><strong>Payment Mode:</strong> ${
         isCod ? `Cash on Delivery (Pay ₹${order.totalAmount} on delivery)` : `Paid Online (Razorpay · ₹${order.totalAmount})`
       }</div>
       ${order.invoiceNumber ? `<div><strong>GST Invoice #:</strong> ${esc(order.invoiceNumber)}</div>` : ''}
       <div><strong>Estimated Delivery:</strong> ${esc(etaText)}</div>
     </div>
     <table width="100%" cellpadding="0" cellspacing="0" style="margin:12px 0;">${itemsHtml}</table>
     <p style="margin:14px 0 0;"><strong>Deliver To:</strong><br>${esc(
       order.shippingAddress.line1
     )}, ${esc(order.shippingAddress.city)}, ${esc(order.shippingAddress.state)} - ${esc(
      order.shippingAddress.pincode
    )}</p>
     <p style="margin:22px 0;">
       <a href="${esc(
         trackUrl
       )}" style="display:inline-block;background:#6C42B8;color:#FAF9F6;text-decoration:none;font-weight:bold;padding:12px 22px;border-radius:6px;">Track Order &amp; Download Invoice</a>
     </p>`
  );

  const text = `Namaste ${order.customerName},
Your Rana Aachar order ${order.orderNumber} is confirmed!
Payment: ${isCod ? `Cash on Delivery (INR ${order.totalAmount})` : `Paid INR ${order.totalAmount}`}
Estimated Delivery: ${etaText}

Items:
${itemsText}

Track Order: ${trackUrl}`;

  return { subject, html, text };
}

export function buildPaymentFailedEmail(order: OrderEmailPayload): {
  subject: string;
  html: string;
  text: string;
} {
  const baseUrl = getPublicAppBaseUrl();
  const retryUrl = `${baseUrl}/order/failure?orderNumber=${encodeURIComponent(order.orderNumber)}${
    order.guestToken ? `&token=${encodeURIComponent(order.guestToken)}` : ''
  }`;
  const subject = `Complete payment for your Rana Aachar order ${order.orderNumber}`;
  const html = wrapOrderEmailHtml(
    subject,
    `<h2 style="font-family:Georgia,serif;color:#0B0A0F;margin:0 0 10px;">Payment Pending for ${esc(
      order.orderNumber
    )}</h2>
     <p>Namaste ${esc(order.customerName)}, your online payment of <strong>₹${
      order.totalAmount
    }</strong> did not complete${order.failureReason ? ` (${esc(order.failureReason)})` : ''}.</p>
     <p>Your pickle jars remain reserved for 15 minutes so you can retry payment or switch to Cash on Delivery without re-entering your cart.</p>
     <p style="margin:22px 0;">
       <a href="${esc(
         retryUrl
       )}" style="display:inline-block;background:#6C42B8;color:#FAF9F6;text-decoration:none;font-weight:bold;padding:12px 22px;border-radius:6px;">Retry Payment</a>
     </p>`
  );
  const text = `Namaste ${order.customerName}, your payment of INR ${order.totalAmount} for ${order.orderNumber} was not completed. Retry here: ${retryUrl}`;
  return { subject, html, text };
}

export function buildOrderStatusEmail(
  order: OrderEmailPayload,
  newStatus: 'shipped' | 'out_for_delivery' | 'delivered' | 'cancelled' | 'refunded'
): { subject: string; html: string; text: string } {
  const baseUrl = getPublicAppBaseUrl();
  const trackUrl = `${baseUrl}/track-order?orderNumber=${encodeURIComponent(order.orderNumber)}`;

  if (newStatus === 'shipped') {
    const subject = `Shipped: Rana Aachar Order ${order.orderNumber} is on its way!`;
    const html = wrapOrderEmailHtml(
      subject,
      `<h2 style="font-family:Georgia,serif;margin:0 0 10px;">Dispatched from Jaipur!</h2>
       <p>Namaste ${esc(order.customerName)}, order <strong>${esc(
        order.orderNumber
      )}</strong> has been packed in shockproof sleeves and handed over to <strong>${esc(
        order.courierName || 'Shiprocket Courier'
      )}</strong>.</p>
       ${
         order.trackingNumber
           ? `<p><strong>Tracking ID (AWB):</strong> <span style="font-family:monospace;font-weight:bold;">${esc(
               order.trackingNumber
             )}</span></p>`
           : ''
       }
       <p style="margin:22px 0;"><a href="${esc(
         trackUrl
       )}" style="display:inline-block;background:#6C42B8;color:#FAF9F6;text-decoration:none;font-weight:bold;padding:12px 22px;border-radius:6px;">Track Shipment</a></p>`
    );
    return {
      subject,
      html,
      text: `Order ${order.orderNumber} shipped via ${order.courierName || 'Courier'}. Tracking: ${
        order.trackingNumber || 'Updated soon'
      }. Track: ${trackUrl}`,
    };
  }

  if (newStatus === 'out_for_delivery') {
    const subject = `Out for Delivery today: Order ${order.orderNumber}`;
    const html = wrapOrderEmailHtml(
      subject,
      `<h2 style="font-family:Georgia,serif;margin:0 0 10px;">Out for Delivery Today</h2>
       <p>Namaste ${esc(order.customerName)}, your Rana Aachar jars (${esc(
        order.orderNumber
      )}) are out for delivery with ${esc(order.courierName || 'our delivery partner')}.</p>
       ${
         order.paymentMethod === 'cod'
           ? `<p>Please keep <strong>₹${order.totalAmount}</strong> ready in cash or UPI for doorstep collection.</p>`
           : ''
       }`
    );
    return {
      subject,
      html,
      text: `Order ${order.orderNumber} is out for delivery today. Track: ${trackUrl}`,
    };
  }

  if (newStatus === 'delivered') {
    const subject = `Delivered: Enjoy your Rana Aachar jars (${order.orderNumber})`;
    const html = wrapOrderEmailHtml(
      subject,
      `<h2 style="font-family:Georgia,serif;margin:0 0 10px;">Delivered to Your Doorstep</h2>
       <p>Namaste ${esc(order.customerName)}, order <strong>${esc(
        order.orderNumber
      )}</strong> has been delivered! Keep your jars tightly sealed and always use a clean, dry spoon.</p>
       <p style="margin:22px 0;"><a href="${esc(
         trackUrl
       )}" style="display:inline-block;background:#6C42B8;color:#FAF9F6;text-decoration:none;font-weight:bold;padding:12px 22px;border-radius:6px;">View Order &amp; Invoice</a></p>`
    );
    return {
      subject,
      html,
      text: `Order ${order.orderNumber} delivered! View details & invoice: ${trackUrl}`,
    };
  }

  if (newStatus === 'cancelled') {
    const subject = `Order Cancelled: ${order.orderNumber} — Rana Aachar`;
    const html = wrapOrderEmailHtml(
      subject,
      `<h2 style="font-family:Georgia,serif;margin:0 0 10px;">Order Cancelled</h2>
       <p>Namaste ${esc(order.customerName)}, order <strong>${esc(
        order.orderNumber
      )}</strong> has been cancelled.${
        order.cancelReason ? ` Reason: ${esc(order.cancelReason)}.` : ''
      }</p>
       ${
         order.paymentStatus === 'paid' || order.paymentStatus === 'refunded'
           ? `<p>A full refund of <strong>₹${order.refundAmount ?? order.totalAmount}</strong> has been initiated to your original payment source (5–7 business days).</p>`
           : ''
       }`
    );
    return {
      subject,
      html,
      text: `Order ${order.orderNumber} has been cancelled. ${
        order.paymentStatus === 'paid' || order.paymentStatus === 'refunded'
          ? `Refund of INR ${order.refundAmount ?? order.totalAmount} initiated.`
          : ''
      }`,
    };
  }

  const subject = `Refund Processed: ₹${order.refundAmount ?? order.totalAmount} (${order.orderNumber})`;
  const html = wrapOrderEmailHtml(
    subject,
    `<h2 style="font-family:Georgia,serif;margin:0 0 10px;">Refund Processed</h2>
     <p>Namaste ${esc(order.customerName)}, we have processed a refund of <strong>₹${
      order.refundAmount ?? order.totalAmount
    }</strong> for order <strong>${esc(
      order.orderNumber
    )}</strong>. It will reflect in your account within 5–7 business days.</p>`
  );
  return {
    subject,
    html,
    text: `Refund of INR ${order.refundAmount ?? order.totalAmount} processed for order ${order.orderNumber}.`,
  };
}

export function buildAdminNewOrderEmail(order: OrderEmailPayload): {
  subject: string;
  html: string;
  text: string;
} {
  const subject = `[New Order] ${order.orderNumber} · ₹${order.totalAmount} (${order.paymentMethod.toUpperCase()})`;
  const html = wrapOrderEmailHtml(
    subject,
    `<h2 style="font-family:Georgia,serif;margin:0 0 10px;">New Kitchen Order Received</h2>
     <p><strong>Order:</strong> ${esc(order.orderNumber)}<br>
        <strong>Customer:</strong> ${esc(order.customerName)} (${esc(order.customerPhone)} · ${esc(
      order.customerEmail
    )})<br>
        <strong>Total:</strong> ₹${order.totalAmount} (${esc(order.paymentMethod.toUpperCase())} / ${esc(
      order.paymentStatus
    )})<br>
        <strong>City:</strong> ${esc(order.shippingAddress.city)}, ${esc(
      order.shippingAddress.state
    )} - ${esc(order.shippingAddress.pincode)}</p>`
  );
  const text = `New Order ${order.orderNumber}: INR ${order.totalAmount} by ${order.customerName} (${order.customerPhone}) -> ${order.shippingAddress.city}`;
  return { subject, html, text };
}

/**
 * Sends transactional email with exponential backoff retry (max 3 attempts).
 * Logs cleanly in development when RESEND_API_KEY is unset and attaches invoice PDF when requested.
 */
export async function dispatchOrderEmailWithRetry(params: {
  to: string;
  subject: string;
  html: string;
  text: string;
  attachPdfOrder?: OrderPdfData;
}): Promise<{ delivered: boolean; provider: 'resend' | 'dev-log' }> {
  const env = getServerEnv();
  const attachments: Array<{ filename: string; content: string }> = [];

  if (params.attachPdfOrder && env.ATTACH_INVOICE_PDF) {
    try {
      const pdfBuf = generateOrderPdfBuffer(params.attachPdfOrder, {
        variant: 'invoice',
        seller: {
          legalName: env.BUSINESS_LEGAL_NAME,
          gstin: env.BUSINESS_GSTIN,
          fssai: env.BUSINESS_FSSAI,
          address: env.BUSINESS_ADDRESS,
          state: env.BUSINESS_STATE,
          stateCode: env.BUSINESS_STATE_CODE,
          supportEmail: env.REPLY_TO_EMAIL,
        },
      });
      attachments.push({
        filename: `Rana-Aachar-Invoice-${params.attachPdfOrder.orderNumber}.pdf`,
        content: pdfBuf.toString('base64'),
      });
    } catch (err) {
      console.warn('Invoice PDF attachment generation warning:', err);
    }
  }

  if (!env.RESEND_API_KEY) {
    const entry = `[${new Date().toISOString()}] ORDER EMAIL -> ${params.to} | "${params.subject}"${
      attachments.length > 0 ? ` | Attachment: ${attachments[0].filename}` : ''
    }`;
    console.info(entry);
    try {
      fs.appendFileSync('/tmp/rana-dev-emails.log', `${entry}\n${params.text}\n---\n`);
    } catch {
      // ignore fs error in restricted sandboxes
    }
    return { delivered: true, provider: 'dev-log' };
  }

  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const resp = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.RESEND_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: env.RESEND_FROM_EMAIL,
          reply_to: env.REPLY_TO_EMAIL,
          to: [params.to],
          subject: params.subject,
          html: params.html,
          text: params.text,
          ...(attachments.length > 0 ? { attachments } : {}),
        }),
      });
      if (resp.ok) {
        return { delivered: true, provider: 'resend' };
      }
      const errText = await resp.text().catch(() => '');
      console.warn(`Resend attempt ${attempt} failed (${resp.status}):`, errText.slice(0, 200));
    } catch (err) {
      console.warn(`Resend attempt ${attempt} network error:`, err);
    }
    if (attempt < 3) {
      await new Promise((r) => setTimeout(r, attempt * 350));
    }
  }

  return { delivered: false, provider: 'resend' };
}

export function queueOrderEmailAsync(params: {
  to: string;
  subject: string;
  html: string;
  text: string;
  attachPdfOrder?: OrderPdfData;
}): void {
  void dispatchOrderEmailWithRetry(params).catch((err) => {
    console.error('Background order email failed:', err);
  });
}
