import crypto from 'node:crypto';
import { count, eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  auditLogs,
  enquiries,
  invoiceSequences,
  orderItems,
  orderStatusHistory,
  orders,
  payments,
  products,
  productVariants,
  refunds,
  returnRequests,
  reviews,
  shipments,
  staticPages,
  stockMovements,
  users,
} from './schema.ts';
import { hashPassword, verifyPassword } from '../lib/auth/password.ts';
import { DEFAULT_STAFF_PERMISSIONS, PERMISSIONS } from '../lib/admin/permissions.ts';
import { HOME_FAQ_ITEMS } from '../lib/home-config.ts';

export async function runPhase8SeedEnhancements(): Promise<void> {
  // 1. In non-production dev/preview environments only, ensure documented admin/staff demo accounts exist
  if (process.env.NODE_ENV !== 'production') {
    const [superAdmin] = await db
      .select()
      .from(users)
      .where(eq(users.email, 'admin@ranaaachar.in'));
    if (
      superAdmin &&
      (!superAdmin.passwordHash || !verifyPassword('Admin@Rana2026', superAdmin.passwordHash))
    ) {
      await db
        .update(users)
        .set({
          passwordHash: hashPassword('Admin@Rana2026'),
          role: 'super_admin',
          emailVerified: true,
          failedLoginAttempts: 0,
          lockedUntil: null,
        })
        .where(eq(users.id, superAdmin.id));
    }

    const [kitchenStaff] = await db
      .select()
      .from(users)
      .where(eq(users.email, 'kitchen.staff@ranaaachar.in'));
    if (kitchenStaff) {
      const needsPw =
        !kitchenStaff.passwordHash || !verifyPassword('Staff@Rana2026', kitchenStaff.passwordHash);
      const needsPerms = !kitchenStaff.permissions || kitchenStaff.permissions.length === 0;
      if (needsPw || needsPerms) {
        await db
          .update(users)
          .set({
            ...(needsPw ? { passwordHash: hashPassword('Staff@Rana2026'), failedLoginAttempts: 0, lockedUntil: null } : {}),
            ...(needsPerms ? { permissions: DEFAULT_STAFF_PERMISSIONS } : {}),
          })
          .where(eq(users.id, kitchenStaff.id));
      }
    }

    const [dispatchStaff] = await db
      .select()
      .from(users)
      .where(eq(users.email, 'dispatch.staff@ranaaachar.in'));
    if (!dispatchStaff) {
      await db
        .insert(users)
        .values({
          uid: `seed_${crypto.randomUUID()}`,
          email: 'dispatch.staff@ranaaachar.in',
          name: 'Vikram Shekhawat (Dispatch)',
          phone: '9829044199',
          phoneVerified: true,
          passwordHash: hashPassword('Dispatch@2026'),
          role: 'staff',
          permissions: [
            PERMISSIONS.DASHBOARD_VIEW,
            PERMISSIONS.ORDERS_VIEW,
            PERMISSIONS.ORDERS_UPDATE,
            PERMISSIONS.PRODUCTS_VIEW,
            PERMISSIONS.INVENTORY_EDIT,
          ],
          emailVerified: true,
          authProviders: ['password'],
        })
        .onConflictDoNothing();
    }
  }

  // 2. Seed static CMS pages (About, FAQ, Shipping, Returns, Privacy, Terms)
  const existingPages = await db.select({ value: count() }).from(staticPages);
  if (Number(existingPages[0]?.value ?? 0) === 0) {
    await db
      .insert(staticPages)
      .values([
        {
          slug: 'about',
          title: 'Our Family Legacy · Est. 1984',
          contentHtml:
            '<p>Rana Aachar started on a sunlit Jaipur terrace where Kamla Devi Rana began sun-curing Ramkela mangoes in breathable cotton muslin for neighbours, newlyweds, and relatives travelling overseas.</p><p>Four decades later, our kitchen still cures every jar in ceramic barnis with cold-pressed kacchi ghani Alwar mustard oil and stone-ground spices — zero synthetic preservatives.</p>',
          faqItems: [],
          seoTitle: 'Our Heritage Story | Rana Aachar Jaipur',
          seoDescription: 'Sun-cured Rajasthani pickles handcrafted in small batches since 1984.',
          updatedBy: 'Rajendra Singh Rana',
        },
        {
          slug: 'faq',
          title: 'Frequently Asked Questions',
          contentHtml:
            '<p>Answers about our 21-day natural sun curing, NRI flight-safe induction seals, oil-free Jain jars, and pan-India courier delivery.</p>',
          faqItems: HOME_FAQ_ITEMS,
          seoTitle: 'FAQs | Rana Aachar',
          seoDescription: 'Storage, shelf life, preservatives, NRI travel packaging and delivery FAQs.',
          updatedBy: 'Rajendra Singh Rana',
        },
        {
          slug: 'shipping',
          title: 'Shipping Policy',
          contentHtml:
            '<p>All Rana Aachar jars are freshly packed and dispatched from our Jaipur Heritage Kitchen (FSSAI Lic. 12224027000814) within 24 working hours.</p><p><strong>Free Pan-India Shipping:</strong> Standard surface delivery is free on orders above ₹699. Orders below ₹699 carry a flat ₹60 shipping fee. BlueDart Air Express (1–3 business days) is available at ₹130.</p><p><strong>NRI Travel Packaging:</strong> Every glass jar is sealed with an inner induction foil liner, outer tamper-evident sleeve, and honeycomb protective wrap.</p>',
          faqItems: [],
          seoTitle: 'Shipping Policy | Rana Aachar',
          seoDescription: 'Pan-India courier dispatch times, free shipping threshold and NRI glass jar packaging.',
          updatedBy: 'Rajendra Singh Rana',
        },
        {
          slug: 'returns',
          title: 'Returns & Refunds Policy',
          contentHtml:
            '<p>Because artisan pickles are perishable food products, opened jars cannot be returned once delivered unless damaged or spoiled in transit.</p><p><strong>48-Hour Breakage Guarantee:</strong> If a glass jar arrives cracked, leaked, or damaged, share an unboxing photo within 48 hours via your Account Dashboard, WhatsApp (+91 98290 44112), or namaste@ranaaachar.in for a free instant replacement or full Razorpay refund.</p>',
          faqItems: [],
          seoTitle: 'Returns & Refunds | Rana Aachar',
          seoDescription: '48-hour transit breakage guarantee and Razorpay refund timelines.',
          updatedBy: 'Rajendra Singh Rana',
        },
        {
          slug: 'privacy',
          title: 'Privacy Policy',
          contentHtml:
            '<p>We collect only the contact, shipping address, and order details necessary to prepare, dispatch, and support your Rana Aachar orders under Indian DPDP guidelines.</p><p>Payment card and UPI credentials are processed directly by PCI-DSS compliant Razorpay servers and are never stored on Rana Aachar databases.</p>',
          faqItems: [],
          seoTitle: 'Privacy Policy | Rana Aachar',
          seoDescription: 'How Rana Aachar protects customer address, phone and order records.',
          updatedBy: 'Rajendra Singh Rana',
        },
        {
          slug: 'terms',
          title: 'Terms & Conditions',
          contentHtml:
            '<p>All orders placed on ranaaachar.in are subject to seasonal harvest availability and serviceable pincode verification. All listed prices include applicable Indian GST (12% on pickles, 18% on hampers) unless stated otherwise for B2B invoices.</p>',
          faqItems: [],
          seoTitle: 'Terms & Conditions | Rana Aachar',
          seoDescription: 'Terms of sale, GST invoicing, and order cancellation policy.',
          updatedBy: 'Rajendra Singh Rana',
        },
      ])
      .onConflictDoNothing();
  }

  // 3. Ensure realistic variant costPrice, expiry dates (including near-expiry alerts), and stock movements
  const allProducts = await db.select().from(products);
  const allVariants = await db.select().from(productVariants);
  const prodById = Object.fromEntries(allProducts.map((p) => [p.id, p]));

  const existingMovements = await db.select({ value: count() }).from(stockMovements);
  if (Number(existingMovements[0]?.value ?? 0) === 0 && allVariants.length > 0) {
    for (let i = 0; i < allVariants.length; i++) {
      const v = allVariants[i];
      const estCost = Math.max(60, Math.round(v.price * 0.48));
      const daysUntilExpiry = i === 1 ? 22 : i === 4 ? 48 : 240 + (i % 6) * 35;
      const expiryDate = new Date(Date.now() + daysUntilExpiry * 86400000);
      const batchNumber = `RA-26${String.fromCharCode(65 + (i % 6))}-${String(101 + i)}`;

      await db
        .update(productVariants)
        .set({
          costPrice: estCost,
          batchNumber,
          expiryDate,
          weightGrams: v.weightLabel.includes('1kg')
            ? 1000
            : v.weightLabel.includes('250')
              ? 250
              : 500,
          lowStockThreshold: 10,
        })
        .where(eq(productVariants.id, v.id));

      if (i < 10) {
        await db.insert(stockMovements).values({
          productId: v.productId,
          variantId: v.id,
          type: 'restock',
          quantityDelta: v.stock,
          stockBefore: 0,
          stockAfter: v.stock,
          batchNumber,
          expiryDate,
          reason: `Initial courtyard batch jar count (${prodById[v.productId]?.name || 'Pickle'})`,
          actorEmail: 'admin@ranaaachar.in',
        });
      }
    }
  }

  // 4. Seed 90-day distributed historical orders for rich Dashboard & Reports analytics
  const existingHistOrders = await db
    .select({ id: orders.id })
    .from(orders)
    .where(eq(orders.orderNumber, 'RA-2026-8001'));

  if (existingHistOrders.length === 0 && allVariants.length >= 4) {
    const [priya] = await db
      .select()
      .from(users)
      .where(eq(users.email, 'priya.verma@ranaaachar.in'));
    const [rohan] = await db
      .select()
      .from(users)
      .where(eq(users.email, 'rohan.sharma@ranaaachar.in'));

    const cities = [
      { city: 'Jaipur', state: 'Rajasthan', pincode: '302006' },
      { city: 'Mumbai', state: 'Maharashtra', pincode: '400050' },
      { city: 'New Delhi', state: 'Delhi', pincode: '110016' },
      { city: 'Bengaluru', state: 'Karnataka', pincode: '560038' },
      { city: 'Ahmedabad', state: 'Gujarat', pincode: '380015' },
      { city: 'Udaipur', state: 'Rajasthan', pincode: '313001' },
      { city: 'Kolkata', state: 'West Bengal', pincode: '700019' },
      { city: 'Pune', state: 'Maharashtra', pincode: '411004' },
    ];

    const names = [
      'Ananya Agarwal',
      'Karan Malhotra',
      'Neha Kulkarni',
      'Suresh Joshi',
      'Meera Krishnan',
      'Aarav Mehta',
      'Divya Chatterjee',
      'Priya Verma',
      'Rohan Sharma',
    ];

    const specs: Array<{
      num: string;
      daysAgo: number;
      status: string;
      payMethod: 'razorpay' | 'cod';
      payStatus: string;
      coupon?: string | null;
      varIdx: number;
      qty: number;
      cityIdx: number;
      nameIdx: number;
    }> = [
      { num: 'RA-2026-8001', daysAgo: 82, status: 'delivered', payMethod: 'razorpay', payStatus: 'paid', coupon: 'RANA10', varIdx: 0, qty: 2, cityIdx: 0, nameIdx: 0 },
      { num: 'RA-2026-8002', daysAgo: 74, status: 'delivered', payMethod: 'cod', payStatus: 'cod_collected', varIdx: 1, qty: 2, cityIdx: 1, nameIdx: 1 },
      { num: 'RA-2026-8003', daysAgo: 66, status: 'delivered', payMethod: 'razorpay', payStatus: 'paid', varIdx: 2, qty: 1, cityIdx: 2, nameIdx: 2 },
      { num: 'RA-2026-8004', daysAgo: 58, status: 'cancelled', payMethod: 'razorpay', payStatus: 'refunded', varIdx: 3, qty: 2, cityIdx: 3, nameIdx: 3 },
      { num: 'RA-2026-8005', daysAgo: 51, status: 'delivered', payMethod: 'razorpay', payStatus: 'paid', coupon: 'WELCOME15', varIdx: 4, qty: 3, cityIdx: 4, nameIdx: 4 },
      { num: 'RA-2026-8006', daysAgo: 44, status: 'delivered', payMethod: 'cod', payStatus: 'cod_collected', varIdx: 5, qty: 2, cityIdx: 5, nameIdx: 5 },
      { num: 'RA-2026-8007', daysAgo: 38, status: 'delivered', payMethod: 'razorpay', payStatus: 'paid', varIdx: 6, qty: 2, cityIdx: 6, nameIdx: 6 },
      { num: 'RA-2026-8008', daysAgo: 31, status: 'delivered', payMethod: 'razorpay', payStatus: 'paid', coupon: 'FESTIVE200', varIdx: 7 % allVariants.length, qty: 4, cityIdx: 7, nameIdx: 7 },
      { num: 'RA-2026-8009', daysAgo: 26, status: 'delivered', payMethod: 'cod', payStatus: 'cod_collected', varIdx: 8 % allVariants.length, qty: 2, cityIdx: 0, nameIdx: 8 },
      { num: 'RA-2026-8010', daysAgo: 21, status: 'delivered', payMethod: 'razorpay', payStatus: 'paid', varIdx: 9 % allVariants.length, qty: 2, cityIdx: 1, nameIdx: 0 },
      { num: 'RA-2026-8011', daysAgo: 17, status: 'refunded', payMethod: 'razorpay', payStatus: 'partially_refunded', varIdx: 10 % allVariants.length, qty: 3, cityIdx: 2, nameIdx: 1 },
      { num: 'RA-2026-8012', daysAgo: 14, status: 'delivered', payMethod: 'razorpay', payStatus: 'paid', coupon: 'RANA10', varIdx: 11 % allVariants.length, qty: 2, cityIdx: 3, nameIdx: 2 },
      { num: 'RA-2026-8013', daysAgo: 11, status: 'delivered', payMethod: 'cod', payStatus: 'cod_collected', varIdx: 12 % allVariants.length, qty: 1, cityIdx: 4, nameIdx: 3 },
      { num: 'RA-2026-8014', daysAgo: 8, status: 'delivered', payMethod: 'razorpay', payStatus: 'paid', varIdx: 13 % allVariants.length, qty: 2, cityIdx: 5, nameIdx: 4 },
      { num: 'RA-2026-8015', daysAgo: 6, status: 'return_requested', payMethod: 'razorpay', payStatus: 'paid', varIdx: 1, qty: 2, cityIdx: 1, nameIdx: 7 },
      { num: 'RA-2026-8016', daysAgo: 5, status: 'shipped', payMethod: 'razorpay', payStatus: 'paid', varIdx: 2, qty: 2, cityIdx: 2, nameIdx: 5 },
      { num: 'RA-2026-8017', daysAgo: 3, status: 'packed', payMethod: 'cod', payStatus: 'cod_pending', varIdx: 3, qty: 1, cityIdx: 6, nameIdx: 6 },
      { num: 'RA-2026-8018', daysAgo: 2, status: 'placed', payMethod: 'razorpay', payStatus: 'paid', coupon: 'RANA10', varIdx: 0, qty: 3, cityIdx: 3, nameIdx: 1 },
      { num: 'RA-2026-8019', daysAgo: 1, status: 'confirmed', payMethod: 'cod', payStatus: 'cod_pending', varIdx: 4, qty: 2, cityIdx: 7, nameIdx: 2 },
      { num: 'RA-2026-8020', daysAgo: 0, status: 'placed', payMethod: 'razorpay', payStatus: 'paid', varIdx: 5, qty: 2, cityIdx: 0, nameIdx: 0 },
      { num: 'RA-2026-8021', daysAgo: 0, status: 'pending_payment', payMethod: 'razorpay', payStatus: 'failed', varIdx: 6, qty: 1, cityIdx: 1, nameIdx: 3 },
    ];

    let invCounter = 50;
    for (const sp of specs) {
      const v = allVariants[sp.varIdx] ?? allVariants[0];
      const p = prodById[v.productId];
      const loc = cities[sp.cityIdx];
      const custName = names[sp.nameIdx];
      const custEmail =
        custName === 'Priya Verma'
          ? 'priya.verma@ranaaachar.in'
          : custName === 'Rohan Sharma'
            ? 'rohan.sharma@ranaaachar.in'
            : `${custName.toLowerCase().replace(/\s+/g, '.')}@example.in`;
      const linkedUserId =
        custName === 'Priya Verma' ? priya?.id ?? null : custName === 'Rohan Sharma' ? rohan?.id ?? null : null;

      const createdAt = new Date(Date.now() - sp.daysAgo * 86400000 - (sp.varIdx * 1900_000));
      const subtotal = v.price * sp.qty;
      const discountAmount = sp.coupon ? Math.round(subtotal * 0.1) : 0;
      const net = Math.max(0, subtotal - discountAmount);
      const shippingFee = net >= 699 ? 0 : 60;
      const codFee = sp.payMethod === 'cod' ? 40 : 0;
      const totalAmount = net + shippingFee + codFee;
      const gstAmount = Math.round(net - net / 1.12);
      const taxableValue = Math.max(0, net - gstAmount);
      const isIntra = loc.state.toLowerCase() === 'rajasthan';
      const cgstAmount = isIntra ? Math.floor(gstAmount / 2) : 0;
      const sgstAmount = isIntra ? gstAmount - cgstAmount : 0;
      const igstAmount = isIntra ? 0 : gstAmount;

      invCounter++;
      const invNum =
        sp.status !== 'cancelled' && sp.status !== 'pending_payment'
          ? `RA/26-27/${String(invCounter).padStart(5, '0')}`
          : null;

      const [ord] = await db
        .insert(orders)
        .values({
          orderNumber: sp.num,
          userId: linkedUserId,
          customerName: custName,
          customerEmail: custEmail,
          customerPhone: `98290${String(10000 + invCounter * 37).slice(-5)}`,
          shippingAddress: {
            fullName: custName,
            phone: `98290${String(10000 + invCounter * 37).slice(-5)}`,
            line1: `${14 + invCounter}, Heritage Enclave`,
            city: loc.city,
            state: loc.state,
            pincode: loc.pincode,
            country: 'India',
          },
          shippingMethod: sp.daysAgo % 3 === 0 ? 'express' : 'standard',
          paymentMethod: sp.payMethod,
          paymentStatus: sp.payStatus,
          razorpayOrderId: sp.payMethod === 'razorpay' ? `order_seed_${invCounter}` : null,
          razorpayPaymentId:
            sp.payMethod === 'razorpay' && sp.payStatus !== 'failed'
              ? `pay_seed_${invCounter}`
              : null,
          orderStatus: sp.status,
          subtotal,
          discountAmount,
          taxableValue,
          gstAmount,
          cgstAmount,
          sgstAmount,
          igstAmount,
          isIntraState: isIntra,
          gstInclusive: true,
          shippingFee,
          codFee,
          totalAmount,
          couponCode: sp.coupon ?? null,
          trackingNumber:
            sp.status === 'shipped' || sp.status === 'delivered' || sp.status === 'return_requested'
              ? `SRSFC${invCounter}89`
              : null,
          courierName: sp.status === 'shipped' || sp.status === 'delivered' ? 'Delhivery Surface' : null,
          invoiceNumber: invNum,
          invoiceGeneratedAt: invNum ? createdAt : null,
          estimatedDeliveryDate: new Date(createdAt.getTime() + 4 * 86400000),
          deliveredAt: sp.status === 'delivered' ? new Date(createdAt.getTime() + 3 * 86400000) : null,
          timeline: [
            {
              status: sp.status,
              title: `Order ${sp.status.replace(/_/g, ' ')}`,
              description: `Seeded historical order in ${loc.city}`,
              timestamp: createdAt.toISOString(),
            },
          ],
          createdAt,
          updatedAt: createdAt,
        })
        .returning();

      await db.insert(orderItems).values({
        orderId: ord.id,
        productId: v.productId,
        variantId: v.id,
        productName: p?.name || 'Rana Aachar Pickle Jar',
        variantLabel: v.weightLabel,
        sku: v.sku,
        hsnCode: p?.hsnCode || '20019000',
        gstRate: p?.gstRate || 12,
        mrp: v.mrp,
        quantity: sp.qty,
        unitPrice: v.price,
        discountAmount,
        taxableValue,
        cgstAmount,
        sgstAmount,
        igstAmount,
        gstAmount,
        totalPrice: net,
      });

      const [payRow] = await db
        .insert(payments)
        .values({
          orderId: ord.id,
          provider: sp.payMethod,
          razorpayOrderId: ord.razorpayOrderId,
          razorpayPaymentId: ord.razorpayPaymentId,
          method: sp.payMethod === 'cod' ? 'cod' : 'upi',
          amountPaise: totalAmount * 100,
          currency: 'INR',
          status: sp.payStatus,
          failureReason: sp.payStatus === 'failed' ? 'UPI bank timeout reported by gateway' : null,
          verifiedAt: sp.payStatus === 'paid' ? createdAt : null,
          createdAt,
        })
        .returning();

      await db.insert(orderStatusHistory).values({
        orderId: ord.id,
        fromStatus: null,
        toStatus: sp.status,
        toPaymentStatus: sp.payStatus,
        actorType: 'system',
        actorLabel: 'Seed Backfill',
        note: 'Initial status',
        createdAt,
      });

      if (ord.trackingNumber) {
        await db.insert(shipments).values({
          orderId: ord.id,
          courierName: ord.courierName || 'Delhivery Surface',
          awbNumber: ord.trackingNumber,
          trackingUrl: `/track-order?orderNumber=${ord.orderNumber}`,
          shippingMethod: ord.shippingMethod,
          shippingCost: shippingFee,
          weightGrams: (v.weightGrams || 500) * sp.qty,
          status: sp.status === 'delivered' ? 'delivered' : 'shipped',
          shippedAt: new Date(createdAt.getTime() + 86400000),
          deliveredAt: ord.deliveredAt,
          createdAt,
        });
      }

      if (sp.payStatus === 'refunded' || sp.payStatus === 'partially_refunded') {
        await db.insert(refunds).values({
          orderId: ord.id,
          paymentId: payRow.id,
          razorpayRefundId: `rfnd_seed_${invCounter}`,
          amountPaise:
            sp.payStatus === 'partially_refunded'
              ? Math.round(totalAmount * 45)
              : totalAmount * 100,
          reason:
            sp.payStatus === 'partially_refunded'
              ? 'Partial refund for one dented jar cap'
              : 'Customer cancelled prior to dispatch',
          status: 'processed',
          initiatedBy: 'admin@ranaaachar.in',
          processedAt: new Date(createdAt.getTime() + 43200000),
          createdAt,
        });
      }

      if (sp.status === 'return_requested') {
        await db.insert(returnRequests).values({
          orderId: ord.id,
          userId: linkedUserId,
          reason: 'Oil leakage on outer cap during monsoon transit',
          details: 'Outer seal tape loosened slightly; 1 of 2 jars sticky on outside.',
          photos: ['/src/assets/images/product_mango_achar_1796205207440.jpg'],
          status: 'requested',
          createdAt: new Date(createdAt.getTime() + 4 * 86400000),
        });
      }
    }

    await db
      .insert(invoiceSequences)
      .values({ financialYear: '26-27', lastSequence: invCounter + 5 })
      .onConflictDoUpdate({
        target: invoiceSequences.financialYear,
        set: { lastSequence: invCounter + 5, updatedAt: new Date() },
      });
  }

  // 5. Sample open enquiries & additional pending review if none exist
  const existingEnq = await db.select({ value: count() }).from(enquiries);
  if (Number(existingEnq[0]?.value ?? 0) === 0) {
    await db.insert(enquiries).values([
      {
        type: 'wholesale',
        name: 'Shubham Kirana & Organic Mart',
        email: 'procurement@shubhamorganic.in',
        phone: '9810455120',
        company: 'Shubham Foods Pvt. Ltd.',
        quantityKg: '40 kg',
        message: 'Looking for monthly 500g jars of Kacchi Kairi and Banarasi Lal Mirch for 4 stores in Gurugram.',
        status: 'new',
      },
      {
        type: 'contact',
        name: 'Kavita Deshmukh',
        email: 'kavita.d@example.in',
        phone: '9822019384',
        message: 'Can you pack 15 custom wedding favour hampers with personalized greeting tags for 18 Nov?',
        status: 'contacted',
        assignedTo: 'kitchen.staff@ranaaachar.in',
        internalNotes: 'Shared corporate hamper rate card on WhatsApp.',
      },
    ]);
  }

  const pendingReviews = await db
    .select({ value: count() })
    .from(reviews)
    .where(eq(reviews.status, 'pending'));
  if (Number(pendingReviews[0]?.value ?? 0) === 0 && allProducts.length > 1) {
    await db.insert(reviews).values({
      productId: allProducts[1].id,
      authorName: 'Harshvardhan Joshi, Udaipur',
      rating: 5,
      title: 'Authentic Varanasi stuffed mirch flavour',
      comment: 'Amchur tang with warm mustard oil tastes homemade. Zero harsh vinegar.',
      verifiedPurchase: true,
      status: 'pending',
    });
  }

  // 6. Seed initial audit log entry if empty
  const existingAudit = await db.select({ value: count() }).from(auditLogs);
  if (Number(existingAudit[0]?.value ?? 0) === 0) {
    await db.insert(auditLogs).values({
      actorEmail: 'admin@ranaaachar.in',
      actorRole: 'super_admin',
      action: 'update',
      entityType: 'settings',
      entityId: 'store',
      summary: 'Initialized store GST, FSSAI, and shipping configuration',
      beforeValues: null,
      afterValues: { freeShippingThreshold: 699, gstin: '08AABCR4921M1Z5' },
      ipAddress: '127.0.0.1',
    });
  }
}
