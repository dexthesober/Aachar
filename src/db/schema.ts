import { relations } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export interface NutritionInfo {
  servingSize: string;
  calories: string;
  protein: string;
  carbs: string;
  fat: string;
  sodium: string;
}

export interface ShippingAddressJson {
  fullName: string;
  phone: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  pincode: string;
  country: string;
}

export interface OrderTimelineEvent {
  status: string;
  title: string;
  description: string;
  timestamp: string;
}

export interface NotificationPreferences {
  orderUpdates: boolean;
  offers: boolean;
  whatsappOptIn: boolean;
}

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull().unique(),
  name: text('name').notNull(),
  phone: text('phone').default(''),
  phoneVerified: boolean('phone_verified').notNull().default(false),
  birthday: text('birthday'),
  avatarUrl: text('avatar_url'),
  pendingEmail: text('pending_email'),
  passwordHash: text('password_hash'),
  role: text('role').notNull().default('customer'), // customer | staff | super_admin
  permissions: jsonb('permissions').$type<string[]>().notNull().default([]),
  adminNotes: text('admin_notes').notNull().default(''),
  tags: jsonb('tags').$type<string[]>().notNull().default([]),
  isBlocked: boolean('is_blocked').notNull().default(false),
  emailVerified: boolean('email_verified').notNull().default(false),
  verificationToken: text('verification_token'),
  resetToken: text('reset_token'),
  resetTokenExpiry: timestamp('reset_token_expiry'),
  failedLoginAttempts: integer('failed_login_attempts').notNull().default(0),
  lockedUntil: timestamp('locked_until'),
  tokenVersion: integer('token_version').notNull().default(0),
  notificationPrefs: jsonb('notification_prefs')
    .$type<NotificationPreferences>()
    .notNull()
    .default({ orderUpdates: true, offers: true, whatsappOptIn: false }),
  authProviders: jsonb('auth_providers').$type<string[]>().notNull().default(['password']),
  deletedAt: timestamp('deleted_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const sessions = pgTable(
  'sessions',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    tokenHash: text('token_hash').notNull().unique(),
    userAgent: text('user_agent').notNull().default(''),
    ipAddress: text('ip_address').notNull().default(''),
    rememberMe: boolean('remember_me').notNull().default(false),
    expiresAt: timestamp('expires_at').notNull(),
    revokedAt: timestamp('revoked_at'),
    lastActiveAt: timestamp('last_active_at').defaultNow().notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_sessions_user_revoked').on(table.userId, table.revokedAt),
  ]
);

export const verificationTokens = pgTable(
  'verification_tokens',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id').references(() => users.id, { onDelete: 'cascade' }),
    identifier: text('identifier').notNull(),
    type: text('type').notNull(), // email_verify | password_reset | email_change | phone_otp
    tokenHash: text('token_hash').notNull(),
    attempts: integer('attempts').notNull().default(0),
    expiresAt: timestamp('expires_at').notNull(),
    usedAt: timestamp('used_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_vtokens_identifier_type').on(table.identifier, table.type),
    index('idx_vtokens_hash_type').on(table.tokenHash, table.type),
  ]
);

export const securityEvents = pgTable(
  'security_events',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
    email: text('email'),
    eventType: text('event_type').notNull(),
    ipAddress: text('ip_address').notNull().default(''),
    userAgent: text('user_agent').notNull().default(''),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_security_events_user_time').on(table.userId, table.createdAt),
  ]
);

export const addresses = pgTable('addresses', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  label: text('label').notNull().default('Home'),
  addressType: text('address_type').notNull().default('home'), // home | work | other
  fullName: text('full_name').notNull(),
  phone: text('phone').notNull(),
  line1: text('line1').notNull(),
  line2: text('line2').default(''),
  landmark: text('landmark').default(''),
  city: text('city').notNull(),
  state: text('state').notNull(),
  pincode: text('pincode').notNull(),
  country: text('country').notNull().default('India'),
  isDefault: boolean('is_default').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const returnRequests = pgTable(
  'return_requests',
  {
    id: serial('id').primaryKey(),
    orderId: integer('order_id')
      .references(() => orders.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
    reason: text('reason').notNull(),
    details: text('details').notNull(),
    photos: jsonb('photos').$type<string[]>().notNull().default([]),
    status: text('status').notNull().default('requested'), // requested | reviewing | approved | rejected | resolved
    resolutionNote: text('resolution_note'),
    restockApproved: boolean('restock_approved').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_return_requests_order_user').on(table.orderId, table.userId),
  ]
);

export const categories = pgTable('categories', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  nameHi: text('name_hi').notNull(),
  slug: text('slug').notNull().unique(),
  description: text('description').notNull(),
  image: text('image').notNull(),
  parentId: integer('parent_id'),
  seoTitle: text('seo_title').notNull().default(''),
  seoDescription: text('seo_description').notNull().default(''),
  showOnHome: boolean('show_on_home').notNull().default(true),
  sortOrder: integer('sort_order').notNull().default(0),
});

export const products = pgTable(
  'products',
  {
    id: serial('id').primaryKey(),
    name: text('name').notNull(),
    nameHi: text('name_hi').notNull(),
    slug: text('slug').notNull().unique(),
    brand: text('brand').notNull().default('Rana Aachar'),
    categoryId: integer('category_id')
      .references(() => categories.id)
      .notNull(),
    shortDesc: text('short_desc').notNull(),
    description: text('description').notNull(),
    ingredients: text('ingredients').notNull(),
    nutritionInfo: jsonb('nutrition_info').$type<NutritionInfo>().notNull(),
    storageTips: text('storage_tips').notNull(),
    howToUse: text('how_to_use').notNull().default(''),
    servingSuggestions: text('serving_suggestions')
      .notNull()
      .default('Pair with hot dal-chawal, stuffed parathas, khichdi, or crisp mathri.'),
    shelfLife: text('shelf_life').notNull(),
    spiceLevel: integer('spice_level').notNull().default(3), // 1 (Mild) to 5 (Extra Hot)
    isOilFree: boolean('is_oil_free').notNull().default(false),
    isJainFriendly: boolean('is_jain_friendly').notNull().default(false),
    isVegetarian: boolean('is_vegetarian').notNull().default(true),
    isBestseller: boolean('is_bestseller').notNull().default(false),
    isNewArrival: boolean('is_new_arrival').notNull().default(false),
    isFeatured: boolean('is_featured').notNull().default(false),
    gstRate: integer('gst_rate').notNull().default(12),
    hsnCode: text('hsn_code').notNull().default('20019000'),
    tags: jsonb('tags').$type<string[]>().notNull(),
    images: jsonb('images').$type<string[]>().notNull(),
    seoTitle: text('seo_title').notNull(),
    seoDescription: text('seo_description').notNull(),
    ogImage: text('og_image'),
    ratingAvg: numeric('rating_avg', { precision: 3, scale: 2 }).notNull().default('4.80'),
    reviewCount: integer('review_count').notNull().default(0),
    active: boolean('active').notNull().default(true),
    version: integer('version').notNull().default(1),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_products_cat_active').on(table.categoryId, table.active),
    index('idx_products_slug_active').on(table.slug, table.active),
    index('idx_products_filter_flags').on(table.spiceLevel, table.isOilFree, table.isJainFriendly, table.ratingAvg),
    index('idx_products_sort_flags').on(table.isBestseller, table.isNewArrival, table.createdAt),
  ]
);

export const productVariants = pgTable(
  'product_variants',
  {
    id: serial('id').primaryKey(),
    productId: integer('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    weightLabel: text('weight_label').notNull(), // e.g., 250g, 500g, 1kg, Set of 3
    sku: text('sku').notNull().unique(),
    price: integer('price').notNull(),
    mrp: integer('mrp').notNull(),
    costPrice: integer('cost_price').notNull().default(120),
    stock: integer('stock').notNull().default(25),
    lowStockThreshold: integer('low_stock_threshold').notNull().default(10),
    maxPerOrder: integer('max_per_order').notNull().default(10),
    weightGrams: integer('weight_grams').notNull().default(500),
    batchNumber: text('batch_number').notNull().default('BATCH-2026-A'),
    expiryDate: timestamp('expiry_date'),
    version: integer('version').notNull().default(1),
    active: boolean('active').notNull().default(true),
  },
  (table) => [
    index('idx_variants_product_filter').on(table.productId, table.weightLabel, table.price, table.stock),
    index('idx_variants_active_stock').on(table.active, table.stock),
  ]
);

export const coupons = pgTable('coupons', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  description: text('description').notNull(),
  type: text('type').notNull().default('percentage'), // percentage | flat | free_shipping
  value: integer('value').notNull(),
  minCartValue: integer('min_cart_value').notNull().default(0),
  maxDiscount: integer('max_discount'),
  usageLimit: integer('usage_limit').notNull().default(500),
  usedCount: integer('used_count').notNull().default(0),
  perUserLimit: integer('per_user_limit').notNull().default(1),
  firstOrderOnly: boolean('first_order_only').notNull().default(false),
  applicableCategoryIds: jsonb('applicable_category_ids').$type<number[]>().notNull().default([]),
  applicableProductIds: jsonb('applicable_product_ids').$type<number[]>().notNull().default([]),
  excludedProductIds: jsonb('excluded_product_ids').$type<number[]>().notNull().default([]),
  isPublic: boolean('is_public').notNull().default(true),
  startsAt: timestamp('starts_at'),
  expiresAt: timestamp('expires_at'),
  active: boolean('active').notNull().default(true),
});

export const couponUsages = pgTable(
  'coupon_usages',
  {
    id: serial('id').primaryKey(),
    couponId: integer('coupon_id')
      .references(() => coupons.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
    customerEmail: text('customer_email').notNull(),
    orderId: integer('order_id').references(() => orders.id, { onDelete: 'set null' }),
    discountAmount: integer('discount_amount').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_coupon_usages_coupon_user').on(table.couponId, table.userId),
    index('idx_coupon_usages_coupon_email').on(table.couponId, table.customerEmail),
  ]
);

// TODO Phase 10: Abandoned cart recovery email dispatch querying carts(updatedAt, email)
export const carts = pgTable(
  'carts',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id').references(() => users.id, { onDelete: 'cascade' }),
    guestToken: text('guest_token').unique(),
    email: text('email'),
    couponCode: text('coupon_code'),
    giftWrap: boolean('gift_wrap').notNull().default(false),
    giftMessage: text('gift_message'),
    orderNote: text('order_note'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_carts_user_id').on(table.userId),
    index('idx_carts_abandoned_lookup').on(table.updatedAt, table.email),
  ]
);

export const cartItems = pgTable(
  'cart_items',
  {
    id: serial('id').primaryKey(),
    cartId: integer('cart_id')
      .references(() => carts.id, { onDelete: 'cascade' })
      .notNull(),
    productId: integer('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    variantId: integer('variant_id')
      .references(() => productVariants.id, { onDelete: 'cascade' })
      .notNull(),
    quantity: integer('quantity').notNull().default(1),
    priceSnapshot: integer('price_snapshot').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('idx_cart_items_cart_variant').on(table.cartId, table.variantId),
  ]
);

export const orders = pgTable(
  'orders',
  {
    id: serial('id').primaryKey(),
    orderNumber: text('order_number').notNull().unique(),
    idempotencyKey: text('idempotency_key'),
    userId: integer('user_id').references(() => users.id),
    customerName: text('customer_name').notNull(),
    customerEmail: text('customer_email').notNull(),
    customerPhone: text('customer_phone').notNull(),
    whatsappOptIn: boolean('whatsapp_opt_in').notNull().default(false),
    shippingAddress: jsonb('shipping_address').$type<ShippingAddressJson>().notNull(),
    billingAddress: jsonb('billing_address').$type<ShippingAddressJson | null>(),
    billingSameAsShipping: boolean('billing_same_as_shipping').notNull().default(true),
    buyerGstin: text('buyer_gstin'),
    shippingMethod: text('shipping_method').notNull().default('standard'), // standard | express
    paymentMethod: text('payment_method').notNull().default('razorpay'), // razorpay | cod
    paymentStatus: text('payment_status').notNull().default('pending'), // pending | authorized | paid | failed | refunded | partially_refunded | cod_pending | cod_collected
    razorpayOrderId: text('razorpay_order_id'),
    razorpayPaymentId: text('razorpay_payment_id'),
    orderStatus: text('order_status').notNull().default('placed'), // pending_payment | placed | confirmed | packed | shipped | out_for_delivery | delivered | cancelled | return_requested | returned | refunded
    subtotal: integer('subtotal').notNull(),
    discountAmount: integer('discount_amount').notNull().default(0),
    taxableValue: integer('taxable_value').notNull().default(0),
    gstAmount: integer('gst_amount').notNull().default(0),
    cgstAmount: integer('cgst_amount').notNull().default(0),
    sgstAmount: integer('sgst_amount').notNull().default(0),
    igstAmount: integer('igst_amount').notNull().default(0),
    isIntraState: boolean('is_intra_state').notNull().default(false),
    gstInclusive: boolean('gst_inclusive').notNull().default(true),
    shippingFee: integer('shipping_fee').notNull().default(0),
    codFee: integer('cod_fee').notNull().default(0),
    totalAmount: integer('total_amount').notNull(),
    couponCode: text('coupon_code'),
    giftMessage: text('gift_message'),
    hidePricesOnPackingSlip: boolean('hide_prices_on_packing_slip').notNull().default(false),
    orderNotes: text('order_notes'),
    trackingNumber: text('tracking_number'),
    courierName: text('courier_name'),
    invoiceNumber: text('invoice_number'),
    invoiceGeneratedAt: timestamp('invoice_generated_at'),
    estimatedDeliveryDate: timestamp('estimated_delivery_date'),
    paymentExpiresAt: timestamp('payment_expires_at'),
    deliveredAt: timestamp('delivered_at'),
    codConfirmedAt: timestamp('cod_confirmed_at'),
    guestAccessTokenHash: text('guest_access_token_hash'),
    internalNotes: text('internal_notes').notNull().default(''),
    isManualOrder: boolean('is_manual_order').notNull().default(false),
    version: integer('version').notNull().default(1),
    timeline: jsonb('timeline').$type<OrderTimelineEvent[]>().notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('idx_orders_idempotency_key').on(table.idempotencyKey),
    uniqueIndex('idx_orders_invoice_number').on(table.invoiceNumber),
    index('idx_orders_user_created').on(table.userId, table.createdAt),
    index('idx_orders_status_created').on(table.orderStatus, table.createdAt),
    index('idx_orders_payment_created').on(table.paymentStatus, table.createdAt),
    index('idx_orders_status_expires').on(table.orderStatus, table.paymentExpiresAt),
    index('idx_orders_rzp_order_id').on(table.razorpayOrderId),
    index('idx_orders_customer_email').on(table.customerEmail),
    index('idx_orders_customer_phone').on(table.customerPhone, table.paymentStatus),
  ]
);

export const orderItems = pgTable('order_items', {
  id: serial('id').primaryKey(),
  orderId: integer('order_id')
    .references(() => orders.id, { onDelete: 'cascade' })
    .notNull(),
  productId: integer('product_id')
    .references(() => products.id)
    .notNull(),
  variantId: integer('variant_id')
    .references(() => productVariants.id)
    .notNull(),
  productName: text('product_name').notNull(),
  variantLabel: text('variant_label').notNull(),
  sku: text('sku').notNull(),
  hsnCode: text('hsn_code').notNull().default('20019000'),
  gstRate: integer('gst_rate').notNull().default(12),
  mrp: integer('mrp').notNull().default(0),
  quantity: integer('quantity').notNull(),
  unitPrice: integer('unit_price').notNull(),
  discountAmount: integer('discount_amount').notNull().default(0),
  taxableValue: integer('taxable_value').notNull().default(0),
  cgstAmount: integer('cgst_amount').notNull().default(0),
  sgstAmount: integer('sgst_amount').notNull().default(0),
  igstAmount: integer('igst_amount').notNull().default(0),
  gstAmount: integer('gst_amount').notNull().default(0),
  totalPrice: integer('total_price').notNull(),
},
  (table) => [
    index('idx_order_items_order_id').on(table.orderId),
    index('idx_order_items_product_id').on(table.productId),
  ]
);

export const payments = pgTable(
  'payments',
  {
    id: serial('id').primaryKey(),
    orderId: integer('order_id')
      .references(() => orders.id, { onDelete: 'cascade' })
      .notNull(),
    provider: text('provider').notNull().default('razorpay'), // razorpay | cod
    razorpayOrderId: text('razorpay_order_id'),
    razorpayPaymentId: text('razorpay_payment_id').unique(),
    razorpaySignature: text('razorpay_signature'),
    method: text('method').default('upi'), // upi | card | netbanking | wallet | cod
    amountPaise: integer('amount_paise').notNull(),
    currency: text('currency').notNull().default('INR'),
    status: text('status').notNull().default('pending'), // pending | authorized | paid | failed | refunded | partially_refunded | cod_pending | cod_collected
    failureCode: text('failure_code'),
    failureReason: text('failure_reason'),
    rawPayload: jsonb('raw_payload').$type<Record<string, unknown>>().notNull().default({}),
    verifiedAt: timestamp('verified_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_payments_order_id').on(table.orderId),
    index('idx_payments_rzp_order_id').on(table.razorpayOrderId),
  ]
);

export const shipments = pgTable(
  'shipments',
  {
    id: serial('id').primaryKey(),
    orderId: integer('order_id')
      .references(() => orders.id, { onDelete: 'cascade' })
      .notNull(),
    courierName: text('courier_name').notNull().default('Shiprocket Surface'),
    awbNumber: text('awb_number'),
    trackingUrl: text('tracking_url'),
    shippingMethod: text('shipping_method').notNull().default('standard'),
    shippingCost: integer('shipping_cost').notNull().default(0),
    weightGrams: integer('weight_grams').notNull().default(500),
    status: text('status').notNull().default('pending'), // pending | packed | shipped | out_for_delivery | delivered | cancelled | returned
    estimatedDeliveryDate: timestamp('estimated_delivery_date'),
    shippedAt: timestamp('shipped_at'),
    deliveredAt: timestamp('delivered_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_shipments_order_id').on(table.orderId),
    index('idx_shipments_awb').on(table.awbNumber),
  ]
);

export const orderStatusHistory = pgTable(
  'order_status_history',
  {
    id: serial('id').primaryKey(),
    orderId: integer('order_id')
      .references(() => orders.id, { onDelete: 'cascade' })
      .notNull(),
    fromStatus: text('from_status'),
    toStatus: text('to_status').notNull(),
    fromPaymentStatus: text('from_payment_status'),
    toPaymentStatus: text('to_payment_status'),
    actorType: text('actor_type').notNull().default('system'), // customer | admin | system | webhook
    actorId: integer('actor_id'),
    actorLabel: text('actor_label').notNull().default('System'),
    note: text('note').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_order_history_order_time').on(table.orderId, table.createdAt),
  ]
);

export const refunds = pgTable(
  'refunds',
  {
    id: serial('id').primaryKey(),
    orderId: integer('order_id')
      .references(() => orders.id, { onDelete: 'cascade' })
      .notNull(),
    paymentId: integer('payment_id').references(() => payments.id, { onDelete: 'set null' }),
    razorpayRefundId: text('razorpay_refund_id').unique(),
    amountPaise: integer('amount_paise').notNull(),
    reason: text('reason').notNull().default('Order cancellation / refund'),
    status: text('status').notNull().default('pending'), // pending | processed | failed
    initiatedBy: text('initiated_by').notNull().default('system'),
    rawPayload: jsonb('raw_payload').$type<Record<string, unknown>>().notNull().default({}),
    processedAt: timestamp('processed_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_refunds_order_id').on(table.orderId),
  ]
);

export const inventoryReservations = pgTable(
  'inventory_reservations',
  {
    id: serial('id').primaryKey(),
    orderId: integer('order_id')
      .references(() => orders.id, { onDelete: 'cascade' })
      .notNull(),
    variantId: integer('variant_id')
      .references(() => productVariants.id, { onDelete: 'cascade' })
      .notNull(),
    quantity: integer('quantity').notNull(),
    status: text('status').notNull().default('active'), // active | committed | released | expired
    expiresAt: timestamp('expires_at').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_inv_res_order_status').on(table.orderId, table.status),
    index('idx_inv_res_expires').on(table.status, table.expiresAt),
  ]
);

export const razorpayWebhookEvents = pgTable(
  'razorpay_webhook_events',
  {
    id: serial('id').primaryKey(),
    eventId: text('event_id').notNull().unique(),
    eventType: text('event_type').notNull(),
    razorpayOrderId: text('razorpay_order_id'),
    razorpayPaymentId: text('razorpay_payment_id'),
    razorpayRefundId: text('razorpay_refund_id'),
    payloadHash: text('payload_hash').notNull(),
    status: text('status').notNull().default('processed'), // processed | ignored | failed
    errorMessage: text('error_message'),
    receivedAt: timestamp('received_at').defaultNow().notNull(),
    processedAt: timestamp('processed_at'),
  },
  (table) => [
    index('idx_rzp_webhook_event_type').on(table.eventType, table.receivedAt),
  ]
);

export const invoiceSequences = pgTable('invoice_sequences', {
  id: serial('id').primaryKey(),
  financialYear: text('financial_year').notNull().unique(), // e.g. '26-27'
  lastSequence: integer('last_sequence').notNull().default(0),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const reviews = pgTable(
  'reviews',
  {
    id: serial('id').primaryKey(),
    productId: integer('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id').references(() => users.id),
    authorName: text('author_name').notNull(),
    rating: integer('rating').notNull(),
    title: text('title').notNull(),
    comment: text('comment').notNull(),
    photoUrl: text('photo_url'),
    photos: jsonb('photos').$type<string[]>().notNull().default([]),
    helpfulCount: integer('helpful_count').notNull().default(0),
    verifiedPurchase: boolean('verified_purchase').notNull().default(false),
    status: text('status').notNull().default('approved'), // approved | pending | rejected
    adminReply: text('admin_reply'),
    repliedAt: timestamp('replied_at'),
    isFeatured: boolean('is_featured').notNull().default(false),
    isSuspicious: boolean('is_suspicious').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_reviews_product_status').on(table.productId, table.status, table.createdAt),
    index('idx_reviews_user_id').on(table.userId),
  ]
);

export const stockNotifications = pgTable(
  'stock_notifications',
  {
    id: serial('id').primaryKey(),
    productId: integer('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    variantId: integer('variant_id')
      .references(() => productVariants.id, { onDelete: 'cascade' })
      .notNull(),
    email: text('email').notNull(),
    status: text('status').notNull().default('pending'), // pending | notified
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_stock_notify_variant_email').on(table.variantId, table.email),
  ]
);

export const wishlists = pgTable(
  'wishlists',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    productId: integer('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    addedPrice: integer('added_price'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('idx_wishlists_user_product').on(table.userId, table.productId),
  ]
);

export const wishlistShares = pgTable('wishlist_shares', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  token: text('token').notNull().unique(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export interface BlogRecipeData {
  prepTime: string; // ISO 8601 duration e.g. PT30M
  cookTime: string; // ISO 8601 duration e.g. P21D
  totalTime: string;
  recipeYield: string;
  recipeCategory: string;
  recipeCuisine: string;
  ingredients: string[];
  instructions: string[];
  keywords?: string[];
}

export const blogCategories = pgTable('blog_categories', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  description: text('description').notNull().default(''),
  seoTitle: text('seo_title').notNull().default(''),
  seoDescription: text('seo_description').notNull().default(''),
  sortOrder: integer('sort_order').notNull().default(0),
});

export const blogTags = pgTable('blog_tags', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  description: text('description').notNull().default(''),
  seoTitle: text('seo_title').notNull().default(''),
  seoDescription: text('seo_description').notNull().default(''),
});

export const blogPosts = pgTable(
  'blog_posts',
  {
    id: serial('id').primaryKey(),
    title: text('title').notNull(),
    slug: text('slug').notNull().unique(),
    excerpt: text('excerpt').notNull(),
    content: text('content').notNull(),
    coverImage: text('cover_image').notNull(),
    ogImage: text('og_image').notNull().default(''),
    category: text('category').notNull(),
    author: text('author').notNull(),
    readTime: text('read_time').notNull(),
    tags: jsonb('tags').$type<string[]>().notNull().default([]),
    isFeatured: boolean('is_featured').notNull().default(false),
    relatedProductSlugs: jsonb('related_product_slugs').$type<string[]>().notNull().default([]),
    recipeJson: jsonb('recipe_json').$type<BlogRecipeData | null>(),
    seoTitle: text('seo_title').notNull().default(''),
    seoDescription: text('seo_description').notNull().default(''),
    status: text('status').notNull().default('published'), // draft | scheduled | published
    scheduledAt: timestamp('scheduled_at'),
    published: boolean('published').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_blog_posts_status_created').on(table.status, table.published, table.createdAt),
    index('idx_blog_posts_category').on(table.category),
  ]
);

export const banners = pgTable('banners', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  subtitle: text('subtitle').notNull(),
  ctaLabel: text('cta_label').notNull(),
  ctaHref: text('cta_href').notNull(),
  image: text('image').notNull(),
  startsAt: timestamp('starts_at'),
  endsAt: timestamp('ends_at'),
  active: boolean('active').notNull().default(true),
  sortOrder: integer('sort_order').notNull().default(0),
});

export const enquiries = pgTable(
  'enquiries',
  {
    id: serial('id').primaryKey(),
    type: text('type').notNull().default('contact'), // contact | wholesale | newsletter
    name: text('name').notNull(),
    email: text('email').notNull(),
    phone: text('phone').default(''),
    company: text('company').default(''),
    quantityKg: text('quantity_kg').default(''),
    message: text('message').notNull(),
    status: text('status').notNull().default('new'), // new | contacted | closed
    assignedTo: text('assigned_to').notNull().default(''),
    internalNotes: text('internal_notes').notNull().default(''),
    replyMessage: text('reply_message').notNull().default(''),
    repliedAt: timestamp('replied_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_enquiries_status_created').on(table.status, table.createdAt),
  ]
);

export const shippingRates = pgTable('shipping_rates', {
  id: serial('id').primaryKey(),
  pincodePrefix: text('pincode_prefix').notNull().unique(),
  regionName: text('region_name').notNull(),
  city: text('city').notNull(),
  state: text('state').notNull(),
  deliveryDays: integer('delivery_days').notNull().default(4),
  serviceable: boolean('serviceable').notNull().default(true),
  codAvailable: boolean('cod_available').notNull().default(true),
  standardRate: integer('standard_rate').notNull().default(60),
  expressRate: integer('express_rate').notNull().default(130),
});

export const settings = pgTable('settings', {
  id: serial('id').primaryKey(),
  key: text('key').notNull().unique(),
  value: jsonb('value').$type<Record<string, unknown>>().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: serial('id').primaryKey(),
    actorId: integer('actor_id').references(() => users.id, { onDelete: 'set null' }),
    actorEmail: text('actor_email').notNull().default('system'),
    actorRole: text('actor_role').notNull().default('system'),
    action: text('action').notNull(), // create | update | delete | status_change | refund | login | security
    entityType: text('entity_type').notNull(), // product | variant | category | coupon | order | customer | review | inventory | banner | blog | static_page | settings | staff | enquiry
    entityId: text('entity_id').notNull(),
    summary: text('summary').notNull().default(''),
    beforeValues: jsonb('before_values').$type<Record<string, unknown> | null>(),
    afterValues: jsonb('after_values').$type<Record<string, unknown> | null>(),
    ipAddress: text('ip_address').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_audit_entity').on(table.entityType, table.entityId),
    index('idx_audit_actor_time').on(table.actorId, table.createdAt),
    index('idx_audit_created_at').on(table.createdAt),
  ]
);

export const stockMovements = pgTable(
  'stock_movements',
  {
    id: serial('id').primaryKey(),
    productId: integer('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    variantId: integer('variant_id')
      .references(() => productVariants.id, { onDelete: 'cascade' })
      .notNull(),
    type: text('type').notNull(), // restock | sale | return_restore | damage | correction
    quantityDelta: integer('quantity_delta').notNull(),
    stockBefore: integer('stock_before').notNull(),
    stockAfter: integer('stock_after').notNull(),
    batchNumber: text('batch_number').notNull().default(''),
    expiryDate: timestamp('expiry_date'),
    reason: text('reason').notNull().default(''),
    actorId: integer('actor_id').references(() => users.id, { onDelete: 'set null' }),
    actorEmail: text('actor_email').notNull().default('system'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_stock_movements_variant_time').on(table.variantId, table.createdAt),
  ]
);

export const productSlugRedirects = pgTable('product_slug_redirects', {
  id: serial('id').primaryKey(),
  oldSlug: text('old_slug').notNull().unique(),
  newSlug: text('new_slug').notNull(),
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const staffInvites = pgTable(
  'staff_invites',
  {
    id: serial('id').primaryKey(),
    email: text('email').notNull(),
    name: text('name').notNull(),
    role: text('role').notNull().default('staff'),
    permissions: jsonb('permissions').$type<string[]>().notNull().default([]),
    tokenHash: text('token_hash').notNull(),
    invitedById: integer('invited_by_id').references(() => users.id, { onDelete: 'set null' }),
    expiresAt: timestamp('expires_at').notNull(),
    acceptedAt: timestamp('accepted_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_staff_invites_email').on(table.email),
  ]
);

export interface StaticFaqItem {
  q: string;
  a: string;
}

export const staticPages = pgTable('static_pages', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(), // about | faq | shipping | returns | privacy | terms | cancellation | cookies
  title: text('title').notNull(),
  subtitle: text('subtitle').notNull().default(''),
  heroImage: text('hero_image').notNull().default(''),
  ogImage: text('og_image').notNull().default(''),
  contentHtml: text('content_html').notNull().default(''),
  faqItems: jsonb('faq_items').$type<StaticFaqItem[]>().notNull().default([]),
  seoTitle: text('seo_title').notNull().default(''),
  seoDescription: text('seo_description').notNull().default(''),
  isLegalDraft: boolean('is_legal_draft').notNull().default(false),
  lastReviewedAt: timestamp('last_reviewed_at').defaultNow().notNull(),
  updatedBy: text('updated_by').notNull().default('Admin'),
  version: integer('version').notNull().default(1),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const faqCategories = pgTable('faq_categories', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  description: text('description').notNull().default(''),
  sortOrder: integer('sort_order').notNull().default(0),
});

export const faqItems = pgTable(
  'faq_items',
  {
    id: serial('id').primaryKey(),
    categoryId: integer('category_id')
      .references(() => faqCategories.id, { onDelete: 'cascade' })
      .notNull(),
    categorySlug: text('category_slug').notNull(),
    question: text('question').notNull(),
    answer: text('answer').notNull(),
    sortOrder: integer('sort_order').notNull().default(0),
    active: boolean('active').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_faq_items_cat_order').on(table.categorySlug, table.sortOrder),
  ]
);

export const redirects = pgTable(
  'redirects',
  {
    id: serial('id').primaryKey(),
    sourcePath: text('source_path').notNull().unique(),
    destinationPath: text('destination_path').notNull(),
    statusCode: integer('status_code').notNull().default(301),
    active: boolean('active').notNull().default(true),
    hitCount: integer('hit_count').notNull().default(0),
    note: text('note').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_redirects_source_active').on(table.sourcePath, table.active),
  ]
);

export interface SubscriberPreferences {
  seasonalBatches: boolean;
  recipes: boolean;
  offers: boolean;
}

export const subscribers = pgTable(
  'subscribers',
  {
    id: serial('id').primaryKey(),
    email: text('email').notNull().unique(),
    name: text('name').notNull().default(''),
    status: text('status').notNull().default('pending'), // pending | confirmed | unsubscribed
    confirmTokenHash: text('confirm_token_hash'),
    unsubscribeTokenHash: text('unsubscribe_token_hash'),
    source: text('source').notNull().default('footer'), // footer | popup | blog | checkout
    consentGiven: boolean('consent_given').notNull().default(true),
    consentTimestamp: timestamp('consent_timestamp').defaultNow().notNull(),
    ipHash: text('ip_hash').notNull().default(''),
    preferences: jsonb('preferences')
      .$type<SubscriberPreferences>()
      .notNull()
      .default({ seasonalBatches: true, recipes: true, offers: true }),
    confirmedAt: timestamp('confirmed_at'),
    unsubscribedAt: timestamp('unsubscribed_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_subscribers_status').on(table.status),
    index('idx_subscribers_confirm_hash').on(table.confirmTokenHash),
    index('idx_subscribers_unsub_hash').on(table.unsubscribeTokenHash),
  ]
);

// Relations
export const categoriesRelations = relations(categories, ({ many }) => ({
  products: many(products),
}));

export const productsRelations = relations(products, ({ one, many }) => ({
  category: one(categories, {
    fields: [products.categoryId],
    references: [categories.id],
  }),
  variants: many(productVariants),
  reviews: many(reviews),
}));

export const productVariantsRelations = relations(productVariants, ({ one }) => ({
  product: one(products, {
    fields: [productVariants.productId],
    references: [products.id],
  }),
}));

export const ordersRelations = relations(orders, ({ one, many }) => ({
  user: one(users, {
    fields: [orders.userId],
    references: [users.id],
  }),
  items: many(orderItems),
  payments: many(payments),
  shipments: many(shipments),
  statusHistory: many(orderStatusHistory),
  refunds: many(refunds),
}));

export const orderItemsRelations = relations(orderItems, ({ one }) => ({
  order: one(orders, {
    fields: [orderItems.orderId],
    references: [orders.id],
  }),
  product: one(products, {
    fields: [orderItems.productId],
    references: [products.id],
  }),
  variant: one(productVariants, {
    fields: [orderItems.variantId],
    references: [productVariants.id],
  }),
}));

export const reviewsRelations = relations(reviews, ({ one }) => ({
  product: one(products, {
    fields: [reviews.productId],
    references: [products.id],
  }),
  user: one(users, {
    fields: [reviews.userId],
    references: [users.id],
  }),
}));
