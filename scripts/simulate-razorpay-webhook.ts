import 'dotenv/config';
import crypto from 'node:crypto';
import { eq } from 'drizzle-orm';
import { db } from '../src/db/index.ts';
import { orders } from '../src/db/schema.ts';
import { getServerEnv } from '../src/lib/env.ts';

function parseArg(name: string, fallback = ''): string {
  const prefix = `--${name}=`;
  const hit = process.argv.find((a) => a.startsWith(prefix));
  return hit ? hit.slice(prefix.length).trim() : fallback;
}

const hasFlag = (name: string) => process.argv.includes(`--${name}`);

async function main() {
  const orderNumber = parseArg('order').toUpperCase();
  const eventType = parseArg('event', 'payment.captured');
  const url = parseArg('url', 'http://localhost:3000/api/webhooks/razorpay');
  const sendTwice = hasFlag('duplicate');
  const env = getServerEnv();
  const secret = parseArg('secret', env.RAZORPAY_WEBHOOK_SECRET || 'rana_dev_webhook_secret');

  if (!orderNumber) {
    console.error(
      'Usage: npm run webhook:simulate -- --order=RA-2026-XXXXXX [--event=payment.captured|payment.failed|refund.processed] [--duplicate]'
    );
    process.exit(1);
  }

  const [ord] = await db
    .select()
    .from(orders)
    .where(eq(orders.orderNumber, orderNumber));

  if (!ord) {
    console.error(`Order not found in database: ${orderNumber}`);
    process.exit(1);
  }

  const rzpOrderId =
    ord.razorpayOrderId || `order_sim_${crypto.randomBytes(6).toString('hex')}`;
  if (!ord.razorpayOrderId) {
    await db
      .update(orders)
      .set({ razorpayOrderId: rzpOrderId })
      .where(eq(orders.id, ord.id));
  }

  const rzpPaymentId =
    ord.razorpayPaymentId || `pay_sim_${crypto.randomBytes(6).toString('hex')}`;
  const amountPaise = ord.totalAmount * 100;
  const eventId = `evt_sim_${crypto.randomBytes(6).toString('hex')}`;

  const payload =
    eventType === 'refund.processed'
      ? {
          entity: 'event',
          account_id: 'acc_rana_aachar',
          event: 'refund.processed',
          event_id: eventId,
          payload: {
            refund: {
              entity: {
                id: `rfnd_sim_${crypto.randomBytes(6).toString('hex')}`,
                entity: 'refund',
                amount: amountPaise,
                currency: 'INR',
                payment_id: rzpPaymentId,
                status: 'processed',
                notes: { reason: 'Simulated webhook refund' },
              },
            },
            payment: {
              entity: {
                id: rzpPaymentId,
                order_id: rzpOrderId,
                amount: amountPaise,
                currency: 'INR',
              },
            },
          },
        }
      : {
          entity: 'event',
          account_id: 'acc_rana_aachar',
          event: eventType,
          event_id: eventId,
          payload: {
            payment: {
              entity: {
                id: rzpPaymentId,
                entity: 'payment',
                order_id: rzpOrderId,
                amount: amountPaise,
                currency: 'INR',
                method: 'upi',
                status: eventType === 'payment.failed' ? 'failed' : 'captured',
                error_code: eventType === 'payment.failed' ? 'BAD_REQUEST_ERROR' : null,
                error_description:
                  eventType === 'payment.failed' ? 'Simulated bank decline' : null,
              },
            },
          },
        };

  const rawBody = JSON.stringify(payload);
  const signature = crypto
    .createHmac('sha256', secret)
    .update(rawBody)
    .digest('hex');

  const sendOnce = async (label: string) => {
    const resp = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Razorpay-Signature': signature,
        'X-Razorpay-Event-Id': eventId,
      },
      body: rawBody,
    });
    const text = await resp.text();
    console.log(`[${label}] ${resp.status} ${text}`);
  };

  console.log(`Simulating "${eventType}" for ${orderNumber} (rzpOrderId=${rzpOrderId}) -> ${url}`);
  await sendOnce('Delivery #1');
  if (sendTwice) {
    await sendOnce('Duplicate Delivery #2');
  }

  process.exit(0);
}

main().catch((err) => {
  console.error('Webhook simulation failed:', err);
  process.exit(1);
});
