import React, { useCallback, useEffect, useState } from 'react';
import { CheckSquare, Download, Eye, Plus, RotateCcw, X } from 'lucide-react';
import { DataTable, type DataTableColumn } from '../../components/admin/DataTable';
import { PageHeader } from '../../components/admin/PageHeader';
import { StatusBadge } from '../../components/admin/StatusBadge';
import { can, PERMISSIONS } from '../../lib/admin/permissions';
import { buildAuthHeaders, useStore } from '../../store/useStore';

interface AdminOrderRow {
  id: number;
  orderNumber: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  paymentMethod: string;
  paymentStatus: string;
  orderStatus: string;
  totalAmount: number;
  shippingAddress: { city?: string; state?: string; pincode?: string };
  trackingNumber: string | null;
  isManualOrder: boolean;
  createdAt: string;
  items: Array<{ productName: string; variantLabel: string; quantity: number }>;
}

interface ReturnRequestRow {
  id: number;
  orderId: number;
  orderNumber: string;
  customerName: string;
  reason: string;
  details: string;
  status: string;
  restockApproved: boolean;
  resolutionNote: string | null;
  totalAmount: number;
  createdAt: string;
}

const ORDER_STATUS_TABS = [
  'all',
  'placed',
  'confirmed',
  'packed',
  'shipped',
  'out_for_delivery',
  'delivered',
  'cancelled',
  'refunded',
];

export const AdminOrdersPage: React.FC<{
  currentUrl: string;
  onNavigate: (path: string) => void;
}> = ({ currentUrl, onNavigate }) => {
  const { user, sessionToken, pushToast } = useStore();
  const urlParams = new URLSearchParams(currentUrl.split('?')[1] || '');
  const [activeTab, setActiveTab] = useState<'orders' | 'returns'>(
    urlParams.get('tab') === 'returns' ? 'returns' : 'orders'
  );
  const [statusFilter, setStatusFilter] = useState(urlParams.get('status') || 'all');
  const [paymentMethodFilter, setPaymentMethodFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const [rows, setRows] = useState<AdminOrderRow[]>([]);
  const [returnsList, setReturnsList] = useState<ReturnRequestRow[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState<Array<string | number>>([]);

  // Return modal
  const [reviewReturn, setReviewReturn] = useState<ReturnRequestRow | null>(null);
  const [retStatus, setRetStatus] = useState<'reviewing' | 'approved' | 'rejected' | 'resolved'>('approved');
  const [retNote, setRetNote] = useState('');
  const [retRestoreStock, setRetRestoreStock] = useState(true);
  const [retBusy, setRetBusy] = useState(false);

  // Manual order modal
  const [manualOpen, setManualOpen] = useState(false);
  const [catalogVariants, setCatalogVariants] = useState<
    Array<{ variantId: number; label: string; price: number; stock: number }>
  >([]);
  const [manualForm, setManualForm] = useState({
    customerName: '',
    customerEmail: '',
    customerPhone: '',
    line1: '',
    city: 'Jaipur',
    state: 'Rajasthan',
    pincode: '302001',
    paymentMethod: 'cod' as 'cod' | 'razorpay',
    shippingMethod: 'standard' as 'standard' | 'express',
    variantId: 0,
    quantity: 1,
    orderNotes: 'WhatsApp manual order',
  });
  const [manualBusy, setManualBusy] = useState(false);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        status: statusFilter,
        paymentMethod: paymentMethodFilter,
        q: search.trim(),
        page: String(page),
        limit: '20',
      });
      const res = await fetch(`/api/admin/orders?${qs.toString()}`, {
        credentials: 'include',
        headers: buildAuthHeaders(sessionToken),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setRows(data.rows ?? []);
        setCounts(data.countsByStatus ?? {});
        setReturnsList(data.returnRequests ?? []);
        setPagination(data.pagination ?? { page: 1, limit: 20, total: 0, totalPages: 1 });
      }
    } finally {
      setLoading(false);
    }
  }, [statusFilter, paymentMethodFilter, search, page, sessionToken]);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  const openManualOrderModal = async () => {
    setManualOpen(true);
    if (catalogVariants.length === 0) {
      const res = await fetch('/api/admin/products?limit=100', {
        credentials: 'include',
        headers: buildAuthHeaders(sessionToken),
      });
      const d = await res.json().catch(() => ({}));
      const list: Array<{ variantId: number; label: string; price: number; stock: number }> = [];
      for (const p of d.rows ?? []) {
        for (const v of p.variants ?? []) {
          if (v.active && v.stock > 0) {
            list.push({
              variantId: v.id,
              label: `${p.name} — ${v.weightLabel} (${v.stock} in stock · ₹${v.price})`,
              price: v.price,
              stock: v.stock,
            });
          }
        }
      }
      setCatalogVariants(list);
      if (list[0]) setManualForm((f) => ({ ...f, variantId: list[0].variantId }));
    }
  };

  const handleBulkAction = async (action: 'mark_packed' | 'export_csv') => {
    const ids = selectedIds.map(Number);
    if (ids.length === 0) return;
    const res = await fetch('/api/admin/orders/bulk-action', {
      method: 'POST',
      credentials: 'include',
      headers: buildAuthHeaders(sessionToken, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ action, ids }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) {
      pushToast(d.error || 'Bulk action failed.', 'error');
      return;
    }
    if (action === 'export_csv' && d.csv) {
      const blob = new Blob([d.csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'rana-aachar-selected-orders.csv';
      a.click();
      URL.revokeObjectURL(url);
      pushToast(`Exported ${ids.length} orders`, 'success');
    } else {
      pushToast(`Marked ${d.updatedCount ?? 0} placed/confirmed order(s) as Packed.`, 'success');
      setSelectedIds([]);
      void loadOrders();
    }
  };

  const handleCreateManualOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualForm.variantId) return;
    setManualBusy(true);
    try {
      const res = await fetch('/api/admin/orders/manual', {
        method: 'POST',
        credentials: 'include',
        headers: buildAuthHeaders(sessionToken, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          customerName: manualForm.customerName,
          customerEmail: manualForm.customerEmail,
          customerPhone: manualForm.customerPhone,
          shippingAddress: {
            fullName: manualForm.customerName,
            phone: manualForm.customerPhone,
            line1: manualForm.line1,
            city: manualForm.city,
            state: manualForm.state,
            pincode: manualForm.pincode,
            country: 'India',
          },
          paymentMethod: manualForm.paymentMethod,
          paymentStatus: manualForm.paymentMethod === 'cod' ? 'cod_pending' : 'paid',
          shippingMethod: manualForm.shippingMethod,
          orderNotes: manualForm.orderNotes,
          items: [{ variantId: Number(manualForm.variantId), quantity: Number(manualForm.quantity) }],
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        pushToast(d.error || 'Could not create manual order.', 'error');
        return;
      }
      pushToast(`Created manual order ${d.order.orderNumber}`, 'success');
      setManualOpen(false);
      void loadOrders();
    } finally {
      setManualBusy(false);
    }
  };

  const submitReturnDecision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewReturn) return;
    setRetBusy(true);
    try {
      const res = await fetch(`/api/admin/returns/${reviewReturn.id}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: buildAuthHeaders(sessionToken, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          status: retStatus,
          resolutionNote: retNote,
          restoreStock: retRestoreStock,
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        pushToast(d.error || 'Failed to update return request.', 'error');
        return;
      }
      pushToast(`Return #${reviewReturn.id} updated (${retStatus}).`, 'success');
      setReviewReturn(null);
      void loadOrders();
    } finally {
      setRetBusy(false);
    }
  };

  const columns: DataTableColumn<AdminOrderRow>[] = [
    {
      key: 'orderNumber',
      header: 'Order #',
      csvValue: (r) => r.orderNumber,
      render: (r) => (
        <div>
          <span className="font-mono font-bold text-[#6C42B8]">{r.orderNumber}</span>
          {r.isManualOrder && (
            <span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">
              Manual
            </span>
          )}
          <p className="text-[11px] text-[#6D6482]">
            {new Date(r.createdAt).toLocaleDateString('en-IN', {
              day: '2-digit',
              month: 'short',
              hour: '2-digit',
              minute: '2-digit',
            })}
          </p>
        </div>
      ),
    },
    {
      key: 'customerName',
      header: 'Customer',
      csvValue: (r) => `${r.customerName} (${r.customerPhone})`,
      render: (r) => (
        <div>
          <p className="font-semibold text-[#0B0A0F]">{r.customerName}</p>
          <p className="text-[11px] text-[#4A435C]">
            {r.shippingAddress?.city || ''}, {r.shippingAddress?.state || ''} · {r.customerPhone}
          </p>
        </div>
      ),
    },
    {
      key: 'items',
      header: 'Jars',
      render: (r) => (
        <span className="text-xs text-[#4A435C]">
          {r.items?.length || 0} item(s)
          {r.items?.[0] ? ` · ${r.items[0].productName}` : ''}
        </span>
      ),
    },
    {
      key: 'paymentMethod',
      header: 'Payment',
      csvValue: (r) => `${r.paymentMethod} / ${r.paymentStatus}`,
      render: (r) => (
        <div className="space-y-1">
          <p className="text-[11px] font-bold uppercase text-[#4A435C]">{r.paymentMethod}</p>
          <StatusBadge status={r.paymentStatus} />
        </div>
      ),
    },
    {
      key: 'orderStatus',
      header: 'Fulfilment',
      csvValue: (r) => r.orderStatus,
      render: (r) => (
        <div className="space-y-1">
          <StatusBadge status={r.orderStatus} />
          {r.trackingNumber && (
            <p className="font-mono text-[10px] text-[#6D6482]">AWB: {r.trackingNumber}</p>
          )}
        </div>
      ),
    },
    {
      key: 'totalAmount',
      header: 'Total',
      align: 'right',
      csvValue: (r) => r.totalAmount,
      render: (r) => (
        <span className="font-mono font-bold text-[#0B0A0F]">
          ₹{r.totalAmount.toLocaleString('en-IN')}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'View',
      align: 'right',
      render: (r) => (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onNavigate(`/admin/orders/${encodeURIComponent(r.orderNumber)}`);
          }}
          className="inline-flex items-center gap-1 rounded-md border border-[#D8C7FA] bg-[#FAF9F6] px-2.5 py-1 text-xs font-semibold text-[#0B0A0F] hover:bg-[#F4F1EB]"
        >
          <Eye className="h-3.5 w-3.5" />
          <span>Open</span>
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Orders & Returns"
        subtitle="Track fulfilment stages, bulk mark packed, review returns, or log manual phone orders."
        actions={
          can(user, PERMISSIONS.ORDERS_CREATE) && (
            <button
              type="button"
              onClick={() => void openManualOrderModal()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B0A0F] px-4 py-2 text-xs font-semibold text-[#FAF9F6] hover:bg-[#272335]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Create Manual Order</span>
            </button>
          )
        }
      />

      {/* Mode Switch */}
      <div className="glass-tablist inline-flex max-w-full overflow-x-auto no-scrollbar gap-1.5 rounded-xl border border-[#D8C7FA]/75 p-1.5">
        <button
          type="button"
          onClick={() => setActiveTab('orders')}
          className={`rounded-lg px-4 py-2 text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
            activeTab === 'orders'
              ? 'glass-tab-active border border-white/85 text-[#6C42B8]'
              : 'border border-transparent text-[#4A435C] hover:bg-white/45 hover:text-[#0B0A0F]'
          }`}
        >
          Orders ({counts.all ?? pagination.total})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('returns')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
            activeTab === 'returns'
              ? 'glass-tab-active border border-white/85 text-[#6C42B8]'
              : 'border border-transparent text-[#4A435C] hover:bg-white/45 hover:text-[#0B0A0F]'
          }`}
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Return Requests ({returnsList.length})</span>
        </button>
      </div>

      {activeTab === 'orders' ? (
        <>
          <div className="glass-tablist flex w-full overflow-x-auto no-scrollbar gap-1.5 rounded-xl border border-[#D8C7FA]/70 p-1.5 sm:flex-wrap">
            {ORDER_STATUS_TABS.map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => {
                  setStatusFilter(st);
                  setPage(1);
                }}
                className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold capitalize transition-all whitespace-nowrap cursor-pointer ${
                  statusFilter === st
                    ? 'glass-tab-active border border-white/85 text-[#6C42B8]'
                    : 'border border-transparent text-[#4A435C] hover:bg-white/45 hover:text-[#0B0A0F]'
                }`}
              >
                {st.replace(/_/g, ' ')} ({counts[st] ?? 0})
              </button>
            ))}
          </div>

          <DataTable
            rows={rows}
            columns={columns}
            getRowId={(r) => r.id}
            loading={loading}
            searchValue={search}
            onSearchChange={(val) => {
              setSearch(val);
              setPage(1);
            }}
            searchPlaceholder="Search order #, name, email or phone..."
            filterSlot={
              <select
                value={paymentMethodFilter}
                onChange={(e) => {
                  setPaymentMethodFilter(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter by payment method"
                className="rounded-lg border border-[#D8C7FA] bg-white px-3 py-2 text-xs font-medium text-[#0B0A0F]"
              >
                <option value="all">All Payments</option>
                <option value="razorpay">Razorpay</option>
                <option value="cod">Cash on Delivery</option>
              </select>
            }
            selectedIds={can(user, PERMISSIONS.ORDERS_UPDATE) ? selectedIds : undefined}
            onSelectedIdsChange={
              can(user, PERMISSIONS.ORDERS_UPDATE) ? setSelectedIds : undefined
            }
            bulkActions={
              <>
                <button
                  type="button"
                  onClick={() => void handleBulkAction('mark_packed')}
                  className="inline-flex items-center gap-1 rounded-md bg-[#0B0A0F] px-3 py-1.5 text-xs font-semibold text-white"
                >
                  <CheckSquare className="h-3.5 w-3.5" />
                  <span>Mark Packed</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleBulkAction('export_csv')}
                  className="inline-flex items-center gap-1 rounded-md border border-[#D8C7FA] bg-white px-3 py-1.5 text-xs font-semibold text-[#0B0A0F]"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Export Selected CSV</span>
                </button>
              </>
            }
            pagination={pagination}
            onPageChange={setPage}
            onRowClick={(row) =>
              onNavigate(`/admin/orders/${encodeURIComponent(row.orderNumber)}`)
            }
            exportFilename="rana-aachar-orders.csv"
          />
        </>
      ) : (
        <div className="space-y-3">
          {returnsList.length === 0 ? (
            <div className="rounded-xl border border-[#D8C7FA] bg-white p-8 text-center text-xs text-[#6D6482]">
              No return or breakage replacement requests yet.
            </div>
          ) : (
            returnsList.map((ret) => (
              <div
                key={ret.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#D8C7FA] bg-white p-4"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-[#6C42B8]">
                      {ret.orderNumber}
                    </span>
                    <StatusBadge status={ret.status} />
                    {ret.restockApproved && (
                      <span className="rounded bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                        Stock Restored
                      </span>
                    )}
                  </div>
                  <p className="text-sm font-semibold text-[#0B0A0F]">
                    {ret.customerName} — {ret.reason}
                  </p>
                  <p className="text-xs text-[#4A435C]">{ret.details}</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onNavigate(`/admin/orders/${encodeURIComponent(ret.orderNumber)}`)}
                    className="rounded-md border border-[#D8C7FA] bg-[#FAF9F6] px-3 py-1.5 text-xs font-semibold text-[#0B0A0F]"
                  >
                    Inspect Order
                  </button>
                  {can(user, PERMISSIONS.ORDERS_UPDATE) && (
                    <button
                      type="button"
                      onClick={() => {
                        setReviewReturn(ret);
                        setRetStatus('approved');
                        setRetNote(ret.resolutionNote || '');
                        setRetRestoreStock(false);
                      }}
                      className="rounded-md bg-[#0B0A0F] px-3 py-1.5 text-xs font-semibold text-[#FAF9F6]"
                    >
                      Review Return
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Return Review Modal */}
      {reviewReturn && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={submitReturnDecision}
            className="w-full max-w-md rounded-xl border border-[#D8C7FA] bg-[#FAF9F6] p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-lg font-bold text-[#0B0A0F]">
                Review Return · {reviewReturn.orderNumber}
              </h3>
              <button
                type="button"
                onClick={() => setReviewReturn(null)}
                className="rounded p-1 text-[#4A435C]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0B0A0F]">Decision Status</label>
              <select
                value={retStatus}
                onChange={(e) => setRetStatus(e.target.value as typeof retStatus)}
                className="mt-1 w-full rounded-md border border-[#D8C7FA] bg-white px-3 py-2 text-xs"
              >
                <option value="reviewing">Reviewing</option>
                <option value="approved">Approved (Accept Return / Replacement)</option>
                <option value="resolved">Resolved</option>
                <option value="rejected">Rejected</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0B0A0F]">Resolution Note</label>
              <textarea
                rows={2}
                value={retNote}
                onChange={(e) => setRetNote(e.target.value)}
                placeholder="e.g., Replacement mango jar dispatched or refund approved"
                className="mt-1 w-full rounded-md border border-[#D8C7FA] bg-white px-3 py-2 text-xs"
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-[#0B0A0F]">
              <input
                type="checkbox"
                checked={retRestoreStock}
                onChange={(e) => setRetRestoreStock(e.target.checked)}
              />
              <span>Restore sealed jars back into resellable SKU inventory</span>
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReviewReturn(null)}
                className="rounded-md border border-[#D8C7FA] bg-white px-4 py-2 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={retBusy}
                className="rounded-md bg-[#6C42B8] px-4 py-2 text-xs font-semibold text-white"
              >
                {retBusy ? 'Saving...' : 'Save Decision'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Manual Phone/WhatsApp Order Creator Modal */}
      {manualOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4">
          <form
            onSubmit={handleCreateManualOrder}
            className="w-full max-w-lg rounded-xl border border-[#D8C7FA] bg-[#FAF9F6] p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-[#D8C7FA] pb-3">
              <h3 className="font-serif text-lg font-bold text-[#0B0A0F]">
                Log Manual Phone / WhatsApp Order
              </h3>
              <button type="button" onClick={() => setManualOpen(false)}>
                <X className="h-4 w-4 text-[#4A435C]" />
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 text-xs">
              <div>
                <label className="font-semibold">Customer Name</label>
                <input
                  required
                  value={manualForm.customerName}
                  onChange={(e) => setManualForm({ ...manualForm, customerName: e.target.value })}
                  className="mt-1 w-full rounded-md border border-[#D8C7FA] bg-white px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold">Phone (10 digits)</label>
                <input
                  required
                  value={manualForm.customerPhone}
                  onChange={(e) => setManualForm({ ...manualForm, customerPhone: e.target.value })}
                  className="mt-1 w-full rounded-md border border-[#D8C7FA] bg-white px-3 py-2"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="font-semibold">Customer Email</label>
                <input
                  type="email"
                  required
                  value={manualForm.customerEmail}
                  onChange={(e) => setManualForm({ ...manualForm, customerEmail: e.target.value })}
                  className="mt-1 w-full rounded-md border border-[#D8C7FA] bg-white px-3 py-2"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="font-semibold">Delivery Street Address</label>
                <input
                  required
                  value={manualForm.line1}
                  onChange={(e) => setManualForm({ ...manualForm, line1: e.target.value })}
                  className="mt-1 w-full rounded-md border border-[#D8C7FA] bg-white px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold">City</label>
                <input
                  required
                  value={manualForm.city}
                  onChange={(e) => setManualForm({ ...manualForm, city: e.target.value })}
                  className="mt-1 w-full rounded-md border border-[#D8C7FA] bg-white px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold">State & Pincode</label>
                <div className="mt-1 flex gap-1.5">
                  <input
                    required
                    value={manualForm.state}
                    onChange={(e) => setManualForm({ ...manualForm, state: e.target.value })}
                    className="w-1/2 rounded-md border border-[#D8C7FA] bg-white px-2.5 py-2"
                  />
                  <input
                    required
                    maxLength={6}
                    value={manualForm.pincode}
                    onChange={(e) => setManualForm({ ...manualForm, pincode: e.target.value })}
                    className="w-1/2 rounded-md border border-[#D8C7FA] bg-white px-2.5 py-2"
                  />
                </div>
              </div>
              <div className="sm:col-span-2">
                <label className="font-semibold">Select Jar SKU</label>
                <select
                  value={manualForm.variantId}
                  onChange={(e) => setManualForm({ ...manualForm, variantId: Number(e.target.value) })}
                  className="mt-1 w-full rounded-md border border-[#D8C7FA] bg-white px-3 py-2"
                >
                  {catalogVariants.map((v) => (
                    <option key={v.variantId} value={v.variantId}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="font-semibold">Quantity</label>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={manualForm.quantity}
                  onChange={(e) => setManualForm({ ...manualForm, quantity: Number(e.target.value) })}
                  className="mt-1 w-full rounded-md border border-[#D8C7FA] bg-white px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold">Payment Mode</label>
                <select
                  value={manualForm.paymentMethod}
                  onChange={(e) =>
                    setManualForm({ ...manualForm, paymentMethod: e.target.value as 'cod' | 'razorpay' })
                  }
                  className="mt-1 w-full rounded-md border border-[#D8C7FA] bg-white px-3 py-2"
                >
                  <option value="cod">Cash on Delivery</option>
                  <option value="razorpay">Prepaid (UPI / Bank Transfer)</option>
                </select>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setManualOpen(false)}
                className="rounded-md border border-[#D8C7FA] bg-white px-4 py-2 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={manualBusy}
                className="rounded-md bg-[#6C42B8] px-4 py-2 text-xs font-semibold text-white"
              >
                {manualBusy ? 'Creating...' : 'Create Order & Deduct Stock'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
