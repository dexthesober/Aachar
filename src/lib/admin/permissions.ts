export const PERMISSIONS = {
  DASHBOARD_VIEW: 'dashboard.view',
  ORDERS_VIEW: 'orders.view',
  ORDERS_UPDATE: 'orders.update',
  ORDERS_REFUND: 'orders.refund',
  ORDERS_CREATE: 'orders.create',
  PRODUCTS_VIEW: 'products.view',
  PRODUCTS_EDIT: 'products.edit',
  PRODUCTS_DELETE: 'products.delete',
  CATEGORIES_EDIT: 'categories.edit',
  COUPONS_EDIT: 'coupons.edit',
  CONTENT_EDIT: 'content.edit',
  CUSTOMERS_VIEW: 'customers.view',
  CUSTOMERS_EDIT: 'customers.edit',
  REVIEWS_MODERATE: 'reviews.moderate',
  INVENTORY_EDIT: 'inventory.edit',
  ENQUIRIES_MANAGE: 'enquiries.manage',
  REPORTS_VIEW: 'reports.view',
  SETTINGS_EDIT: 'settings.edit',
  STAFF_MANAGE: 'staff.manage',
  AUDIT_VIEW: 'audit.view',
} as const;

export type AdminPermission = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export const ALL_PERMISSIONS: AdminPermission[] = Object.values(PERMISSIONS);

export const PERMISSION_GROUPS: Array<{
  group: string;
  items: Array<{ key: AdminPermission; label: string; description: string }>;
}> = [
  {
    group: 'Dashboard & Reports',
    items: [
      { key: PERMISSIONS.DASHBOARD_VIEW, label: 'View Dashboard', description: 'KPI cards, charts & action queues' },
      { key: PERMISSIONS.REPORTS_VIEW, label: 'View & Export Reports', description: 'GST breakup, sales, category & CSV reports' },
      { key: PERMISSIONS.AUDIT_VIEW, label: 'View Audit Log', description: 'Inspect staff activity & before/after diffs' },
    ],
  },
  {
    group: 'Orders & Fulfilment',
    items: [
      { key: PERMISSIONS.ORDERS_VIEW, label: 'View Orders', description: 'List orders, invoices, packing slips & returns' },
      { key: PERMISSIONS.ORDERS_UPDATE, label: 'Update Order Status & Ship', description: 'Pack, ship, generate AWB, collect COD, handle returns' },
      { key: PERMISSIONS.ORDERS_CREATE, label: 'Create Manual Orders', description: 'Log phone/WhatsApp orders using pricing engine' },
      { key: PERMISSIONS.ORDERS_REFUND, label: 'Issue Razorpay Refunds', description: 'Full/partial online refunds (requires password re-auth)' },
    ],
  },
  {
    group: 'Catalog & Inventory',
    items: [
      { key: PERMISSIONS.PRODUCTS_VIEW, label: 'View Products', description: 'Browse catalog & cost prices' },
      { key: PERMISSIONS.PRODUCTS_EDIT, label: 'Create & Edit Products', description: 'Manage variants, pricing, SEO & CSV imports' },
      { key: PERMISSIONS.PRODUCTS_DELETE, label: 'Delete / Archive Products', description: 'Archive or hard-delete unordered products' },
      { key: PERMISSIONS.CATEGORIES_EDIT, label: 'Manage Categories', description: 'Reorder, create & update pickle categories' },
      { key: PERMISSIONS.INVENTORY_EDIT, label: 'Adjust Stock & Batches', description: 'Record stock movements, expiry dates & notify alerts' },
    ],
  },
  {
    group: 'Marketing, Content & Support',
    items: [
      { key: PERMISSIONS.COUPONS_EDIT, label: 'Manage Coupons', description: 'Create, toggle & bulk-generate discount codes' },
      { key: PERMISSIONS.CONTENT_EDIT, label: 'Manage Banners, Blog & CMS', description: 'Hero banners, home layout, journal & policy pages' },
      { key: PERMISSIONS.REVIEWS_MODERATE, label: 'Moderate Reviews', description: 'Approve, reject, reply & feature customer reviews' },
      { key: PERMISSIONS.ENQUIRIES_MANAGE, label: 'Manage Enquiries', description: 'Wholesale, contact & newsletter replies' },
    ],
  },
  {
    group: 'Customers, Settings & Staff',
    items: [
      { key: PERMISSIONS.CUSTOMERS_VIEW, label: 'View Customers', description: 'Order history, LTV & customer profiles' },
      { key: PERMISSIONS.CUSTOMERS_EDIT, label: 'Edit / Block Customers', description: 'Notes, tags, block access & anonymize' },
      { key: PERMISSIONS.SETTINGS_EDIT, label: 'Edit Store Settings & Shipping', description: 'GST, pincodes, COD limits & branding (re-auth required)' },
      { key: PERMISSIONS.STAFF_MANAGE, label: 'Manage Staff & Permissions', description: 'Invite staff, assign roles & revoke sessions' },
    ],
  },
];

export const DEFAULT_STAFF_PERMISSIONS: AdminPermission[] = [
  PERMISSIONS.DASHBOARD_VIEW,
  PERMISSIONS.ORDERS_VIEW,
  PERMISSIONS.ORDERS_UPDATE,
  PERMISSIONS.PRODUCTS_VIEW,
  PERMISSIONS.PRODUCTS_EDIT,
  PERMISSIONS.INVENTORY_EDIT,
  PERMISSIONS.REVIEWS_MODERATE,
  PERMISSIONS.ENQUIRIES_MANAGE,
  PERMISSIONS.CUSTOMERS_VIEW,
];

export interface PermissionSubject {
  role?: string | null;
  permissions?: string[] | null;
}

export function resolveEffectivePermissions(
  user: PermissionSubject | null | undefined
): string[] {
  if (!user || !user.role) return [];
  if (user.role === 'super_admin') return ALL_PERMISSIONS;
  if (user.role !== 'staff') return [];
  if (Array.isArray(user.permissions) && user.permissions.length > 0) {
    return user.permissions;
  }
  return DEFAULT_STAFF_PERMISSIONS;
}

export function can(
  user: PermissionSubject | null | undefined,
  permission: AdminPermission
): boolean {
  if (!user || !user.role) return false;
  if (user.role === 'super_admin') return true;
  if (user.role !== 'staff') return false;
  const effective = resolveEffectivePermissions(user);
  return effective.includes(permission);
}

export function canAny(
  user: PermissionSubject | null | undefined,
  permissions: readonly AdminPermission[]
): boolean {
  return permissions.some((p) => can(user, p));
}
