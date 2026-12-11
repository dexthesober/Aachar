# Admin Panel User Guide — Rana Aachar

## Accessing the Admin Console
Navigate to `/admin` and sign in with an authorized `super_admin` or `staff` account. Every admin view and API route validates both authenticated identity and specific RBAC permissions.

## Roles & Permissions
- **Super Admin (`super_admin`)**: Full access across orders, refunds, products, inventory, coupons, content/CMS, customers, reviews, enquiries, reports, store settings, staff management, and audit logs.
- **Staff (`staff`)**: Scoped by granular permissions assigned in `/admin/staff` (e.g., `dashboard.view`, `orders.view`, `orders.update`, `products.view`, `products.edit`, `inventory.edit`, `coupons.edit`, `content.edit`, `reviews.moderate`, `enquiries.manage`). Refunds (`orders.refund`), settings (`settings.edit`), and staff management (`staff.manage`) require explicit authorization and password re-authentication for sensitive actions.

## Admin Modules
1. **Dashboard (`/admin`)**: Revenue trends, pending orders, low-stock alerts, and fulfillment SLA metrics.
2. **Orders (`/admin/orders` & `/admin/orders/:orderNumber`)**: Filter by status/payment/date, update fulfillment stages (`placed -> confirmed -> packed -> shipped -> out_for_delivery -> delivered`), record tracking AWBs, download GST invoices & packing slips, and issue partial/full Razorpay refunds (re-authentication required).
3. **Products & Categories (`/admin/products`, `/admin/categories`)**: Manage pickle jars, variants (`250g`/`500g`/`1kg`), HSN/GST rates, nutrition metadata, spice levels, and bulk CSV imports.
4. **Inventory (`/admin/inventory`)**: Adjust stock batches, batch numbers, expiry dates, and review `stock_movements` history.
5. **Coupons (`/admin/coupons`)**: Create flat/percentage/free-shipping promos, toggle availability, duplicate campaigns, and bulk-generate single-use voucher codes.
6. **Content & SEO (`/admin/content`)**: Edit hero banners, homepage sections, announcement bar, TipTap sanitized blog posts (including scheduled publishing & preview tokens), CMS policy pages, URL redirects (`301`/`302`), and newsletter subscribers CSV export.
7. **Customers, Reviews & Enquiries (`/admin/customers`, `/admin/reviews`, `/admin/enquiries`)**: Customer LTV summary, review moderation/verification, and customer/wholesale enquiry responses.
8. **Reports, Settings, Staff & Audit Log (`/admin/reports`, `/admin/settings`, `/admin/staff`, `/admin/audit-log`)**: Tax/CSV exports, shipping zones, store maintenance mode, RBAC permissions, and immutable audit trail filtering.
