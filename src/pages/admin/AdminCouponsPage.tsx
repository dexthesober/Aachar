import React, { useCallback, useEffect, useState } from 'react';
import { Copy, Edit3, Plus, Sparkles, Trash2, X } from 'lucide-react';
import { DataTable, type DataTableColumn } from '../../components/admin/DataTable';
import { PageHeader } from '../../components/admin/PageHeader';
import { StatusBadge } from '../../components/admin/StatusBadge';
import { buildAuthHeaders, useStore } from '../../store/useStore';

interface AdminCouponRow {
  id: number;
  code: string;
  description: string;
  type: 'percentage' | 'flat' | 'free_shipping';
  value: number;
  minCartValue: number;
  maxDiscount: number | null;
  usageLimit: number;
  usedCount: number;
  perUserLimit: number;
  firstOrderOnly: boolean;
  isPublic: boolean;
  startsAt: string | null;
  expiresAt: string | null;
  active: boolean;
}

export const AdminCouponsPage: React.FC = () => {
  const { sessionToken, pushToast } = useStore();
  const [coupons, setCoupons] = useState<AdminCouponRow[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editId, setEditId] = useState<number | null>(null);
  const [form, setForm] = useState({
    code: '',
    description: '',
    type: 'percentage' as 'percentage' | 'flat' | 'free_shipping',
    value: 15,
    minCartValue: 499,
    maxDiscount: 300,
    usageLimit: 500,
    perUserLimit: 1,
    firstOrderOnly: false,
    isPublic: true,
    expiresAt: '',
    active: true,
  });

  // Bulk generator modal
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkForm, setBulkForm] = useState({
    prefix: 'FESTIVE',
    count: 10,
    type: 'percentage' as 'percentage' | 'flat' | 'free_shipping',
    value: 15,
    minCartValue: 599,
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/coupons', {
        credentials: 'include',
        headers: buildAuthHeaders(sessionToken),
      });
      const d = await res.json().catch(() => ({}));
      if (res.ok) setCoupons(d.coupons ?? []);
    } finally {
      setLoading(false);
    }
  }, [sessionToken]);

  useEffect(() => {
    void load();
  }, [load]);

  const openCreate = () => {
    setEditId(null);
    setForm({
      code: '',
      description: '',
      type: 'percentage',
      value: 15,
      minCartValue: 499,
      maxDiscount: 300,
      usageLimit: 500,
      perUserLimit: 1,
      firstOrderOnly: false,
      isPublic: true,
      expiresAt: '',
      active: true,
    });
    setModalOpen(true);
  };

  const openEdit = (c: AdminCouponRow) => {
    setEditId(c.id);
    setForm({
      code: c.code,
      description: c.description,
      type: c.type,
      value: c.value,
      minCartValue: c.minCartValue,
      maxDiscount: c.maxDiscount ?? 0,
      usageLimit: c.usageLimit,
      perUserLimit: c.perUserLimit,
      firstOrderOnly: c.firstOrderOnly,
      isPublic: c.isPublic,
      expiresAt: c.expiresAt ? String(c.expiresAt).slice(0, 10) : '',
      active: c.active,
    });
    setModalOpen(true);
  };

  const saveCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    const url = editId ? `/api/admin/coupons/${editId}` : '/api/admin/coupons';
    const method = editId ? 'PUT' : 'POST';
    const res = await fetch(url, {
      method,
      credentials: 'include',
      headers: buildAuthHeaders(sessionToken, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        ...form,
        maxDiscount: form.maxDiscount > 0 ? Number(form.maxDiscount) : null,
        expiresAt: form.expiresAt || null,
      }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) {
      pushToast(d.error || 'Could not save coupon.', 'error');
      return;
    }
    pushToast(editId ? 'Coupon updated.' : `Coupon ${d.coupon.code} created.`, 'success');
    setModalOpen(false);
    void load();
  };

  const toggleActive = async (c: AdminCouponRow) => {
    const res = await fetch(`/api/admin/coupons/${c.id}`, {
      method: 'PATCH',
      credentials: 'include',
      headers: buildAuthHeaders(sessionToken, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ active: !c.active }),
    });
    if (res.ok) {
      pushToast(`${c.code} ${!c.active ? 'activated' : 'paused'}`, 'info');
      void load();
    }
  };

  const duplicateCoupon = async (c: AdminCouponRow) => {
    const res = await fetch(`/api/admin/coupons/${c.id}/duplicate`, {
      method: 'POST',
      credentials: 'include',
      headers: buildAuthHeaders(sessionToken),
    });
    if (res.ok) {
      pushToast(`Duplicated ${c.code} as paused draft.`, 'success');
      void load();
    }
  };

  const deleteCoupon = async (c: AdminCouponRow) => {
    const res = await fetch(`/api/admin/coupons/${c.id}`, {
      method: 'DELETE',
      credentials: 'include',
      headers: buildAuthHeaders(sessionToken),
    });
    if (res.ok) {
      pushToast(`Deleted ${c.code}`, 'info');
      void load();
    }
  };

  const runBulkGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/coupons/bulk-generate', {
      method: 'POST',
      credentials: 'include',
      headers: buildAuthHeaders(sessionToken, { 'Content-Type': 'application/json' }),
      body: JSON.stringify(bulkForm),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) {
      pushToast(d.error || 'Bulk generation failed.', 'error');
      return;
    }
    pushToast(`Generated ${d.created?.length ?? bulkForm.count} single-use codes.`, 'success');
    setBulkOpen(false);
    void load();
  };

  const filtered = coupons.filter(
    (c) =>
      !search.trim() ||
      c.code.toLowerCase().includes(search.trim().toLowerCase()) ||
      c.description.toLowerCase().includes(search.trim().toLowerCase())
  );

  const columns: DataTableColumn<AdminCouponRow>[] = [
    {
      key: 'code',
      header: 'Code',
      csvValue: (c) => c.code,
      render: (c) => (
        <div>
          <span className="font-mono font-bold text-[#6C42B8]">{c.code}</span>
          <p className="text-[11px] text-[#4A435C]">{c.description}</p>
        </div>
      ),
    },
    {
      key: 'discount',
      header: 'Offer',
      csvValue: (c) => `${c.type}:${c.value}`,
      render: (c) => (
        <span className="font-mono text-xs font-semibold">
          {c.type === 'percentage'
            ? `${c.value}% OFF${c.maxDiscount ? ` (cap ₹${c.maxDiscount})` : ''}`
            : c.type === 'flat'
              ? `₹${c.value} OFF`
              : 'Free Shipping'}
        </span>
      ),
    },
    {
      key: 'minCartValue',
      header: 'Min Bag',
      align: 'right',
      render: (c) => <span className="font-mono">₹{c.minCartValue}</span>,
    },
    {
      key: 'usage',
      header: 'Redemptions',
      align: 'right',
      render: (c) => (
        <span className="font-mono">
          {c.usedCount} / {c.usageLimit}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (c) => (
        <button type="button" onClick={() => void toggleActive(c)}>
          <StatusBadge status={c.active ? 'active' : 'draft'} label={c.active ? 'Active' : 'Paused'} />
        </button>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (c) => (
        <div className="flex justify-end gap-1.5">
          <button
            type="button"
            onClick={() => openEdit(c)}
            className="rounded border border-[#D8C7FA] bg-white p-1.5"
            title="Edit"
          >
            <Edit3 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => void duplicateCoupon(c)}
            className="rounded border border-[#D8C7FA] bg-white p-1.5"
            title="Duplicate"
          >
            <Copy className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => void deleteCoupon(c)}
            className="rounded border border-[#D8C7FA] bg-white p-1.5 text-rose-600"
            title="Delete"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Discount Coupons & Offers"
        subtitle="Create public cart offers, first-order rules, or bulk generate unique campaign codes."
        actions={
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setBulkOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8C7FA] bg-white px-3.5 py-2 text-xs font-semibold text-[#0B0A0F]"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#B896FA]" />
              <span>Bulk Generate</span>
            </button>
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#6C42B8] px-4 py-2 text-xs font-semibold text-white"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>New Coupon</span>
            </button>
          </div>
        }
      />

      <DataTable
        rows={filtered}
        columns={columns}
        getRowId={(r) => r.id}
        loading={loading}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Filter coupon code or description..."
        exportFilename="rana-aachar-coupons.csv"
      />

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={saveCoupon}
            className="w-full max-w-lg rounded-xl border border-[#D8C7FA] bg-[#FAF9F6] p-6 shadow-xl space-y-4 text-xs"
          >
            <div className="flex items-center justify-between border-b border-[#D8C7FA] pb-3">
              <h3 className="font-serif text-lg font-bold text-[#0B0A0F]">
                {editId ? `Edit Coupon: ${form.code}` : 'Create Coupon'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="font-semibold">Code</label>
                <input
                  required
                  value={form.code}
                  onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                  placeholder="RANA15"
                  className="mt-1 w-full rounded-md border border-[#D8C7FA] bg-white px-3 py-2 font-mono uppercase"
                />
              </div>
              <div>
                <label className="font-semibold">Discount Type</label>
                <select
                  value={form.type}
                  onChange={(e) => setForm({ ...form, type: e.target.value as typeof form.type })}
                  className="mt-1 w-full rounded-md border border-[#D8C7FA] bg-white px-3 py-2"
                >
                  <option value="percentage">Percentage (%)</option>
                  <option value="flat">Flat Amount (₹)</option>
                  <option value="free_shipping">Free Shipping</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="font-semibold">Description</label>
                <input
                  required
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="mt-1 w-full rounded-md border border-[#D8C7FA] bg-white px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold">Value</label>
                <input
                  type="number"
                  min={0}
                  value={form.value}
                  onChange={(e) => setForm({ ...form, value: Number(e.target.value) })}
                  className="mt-1 w-full rounded-md border border-[#D8C7FA] bg-white px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="font-semibold">Min Cart Value (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={form.minCartValue}
                  onChange={(e) => setForm({ ...form, minCartValue: Number(e.target.value) })}
                  className="mt-1 w-full rounded-md border border-[#D8C7FA] bg-white px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="font-semibold">Max Discount Cap (₹, 0=none)</label>
                <input
                  type="number"
                  min={0}
                  value={form.maxDiscount}
                  onChange={(e) => setForm({ ...form, maxDiscount: Number(e.target.value) })}
                  className="mt-1 w-full rounded-md border border-[#D8C7FA] bg-white px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="font-semibold">Expiry Date</label>
                <input
                  type="date"
                  value={form.expiresAt}
                  onChange={(e) => setForm({ ...form, expiresAt: e.target.value })}
                  className="mt-1 w-full rounded-md border border-[#D8C7FA] bg-white px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold">Total Usage Limit</label>
                <input
                  type="number"
                  min={1}
                  value={form.usageLimit}
                  onChange={(e) => setForm({ ...form, usageLimit: Number(e.target.value) })}
                  className="mt-1 w-full rounded-md border border-[#D8C7FA] bg-white px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="font-semibold">Per-User Limit</label>
                <input
                  type="number"
                  min={1}
                  value={form.perUserLimit}
                  onChange={(e) => setForm({ ...form, perUserLimit: Number(e.target.value) })}
                  className="mt-1 w-full rounded-md border border-[#D8C7FA] bg-white px-3 py-2 font-mono"
                />
              </div>
              <div className="sm:col-span-2 flex flex-wrap gap-4 pt-1">
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={form.active}
                    onChange={(e) => setForm({ ...form, active: e.target.checked })}
                  />
                  <span>Active</span>
                </label>
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={form.isPublic}
                    onChange={(e) => setForm({ ...form, isPublic: e.target.checked })}
                  />
                  <span>Show in Cart Offer Drawer</span>
                </label>
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={form.firstOrderOnly}
                    onChange={(e) => setForm({ ...form, firstOrderOnly: e.target.checked })}
                  />
                  <span>First Order Only</span>
                </label>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-md border border-[#D8C7FA] bg-white px-4 py-2 font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-md bg-[#6C42B8] px-4 py-2 font-semibold text-white"
              >
                Save Coupon
              </button>
            </div>
          </form>
        </div>
      )}

      {bulkOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={runBulkGenerate}
            className="w-full max-w-md rounded-xl border border-[#D8C7FA] bg-[#FAF9F6] p-6 shadow-xl space-y-4 text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-lg font-bold text-[#0B0A0F]">
                Bulk Generate Single-Use Codes
              </h3>
              <button type="button" onClick={() => setBulkOpen(false)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="font-semibold">Prefix</label>
                <input
                  required
                  value={bulkForm.prefix}
                  onChange={(e) => setBulkForm({ ...bulkForm, prefix: e.target.value.toUpperCase() })}
                  className="mt-1 w-full rounded-md border border-[#D8C7FA] bg-white px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="font-semibold">Count (max 50)</label>
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={bulkForm.count}
                  onChange={(e) => setBulkForm({ ...bulkForm, count: Number(e.target.value) })}
                  className="mt-1 w-full rounded-md border border-[#D8C7FA] bg-white px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="font-semibold">Value (% or ₹)</label>
                <input
                  type="number"
                  min={1}
                  value={bulkForm.value}
                  onChange={(e) => setBulkForm({ ...bulkForm, value: Number(e.target.value) })}
                  className="mt-1 w-full rounded-md border border-[#D8C7FA] bg-white px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="font-semibold">Min Cart (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={bulkForm.minCartValue}
                  onChange={(e) => setBulkForm({ ...bulkForm, minCartValue: Number(e.target.value) })}
                  className="mt-1 w-full rounded-md border border-[#D8C7FA] bg-white px-3 py-2 font-mono"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBulkOpen(false)}
                className="rounded-md border border-[#D8C7FA] bg-white px-4 py-2 font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-md bg-[#0B0A0F] px-4 py-2 font-semibold text-white"
              >
                Generate Codes
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
