import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, BellRing, Download, Edit3, Upload, X } from 'lucide-react';
import { DataTable, type DataTableColumn } from '../../components/admin/DataTable';
import { PageHeader } from '../../components/admin/PageHeader';
import { can, PERMISSIONS } from '../../lib/admin/permissions';
import { buildAuthHeaders, useStore } from '../../store/useStore';

interface InventoryVariantRow {
  id: number;
  productId: number;
  productName: string;
  productActive: boolean;
  weightLabel: string;
  sku: string;
  stock: number;
  lowStockThreshold: number;
  costPrice: number;
  price: number;
  batchNumber: string;
  expiryDate: string | null;
  daysUntilExpiry: number | null;
  pendingNotifyCount: number;
}

interface StockMovementRow {
  id: number;
  variantId: number;
  type: string;
  quantityDelta: number;
  stockBefore: number;
  stockAfter: number;
  batchNumber: string | null;
  reason: string;
  actorEmail: string;
  createdAt: string;
}

export const AdminInventoryPage: React.FC = () => {
  const { user, sessionToken, pushToast } = useStore();
  const [variants, setVariants] = useState<InventoryVariantRow[]>([]);
  const [movements, setMovements] = useState<StockMovementRow[]>([]);
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'low' | 'expiry'>('all');
  const [loading, setLoading] = useState(true);

  // Adjust modal
  const [adjustTarget, setAdjustTarget] = useState<InventoryVariantRow | null>(null);
  const [adjForm, setAdjForm] = useState({
    type: 'restock' as 'restock' | 'damage' | 'correction',
    quantityDelta: 20,
    batchNumber: '',
    expiryDate: '',
    lowStockThreshold: 10,
    reason: 'Fresh sun-cured kitchen batch restock',
  });
  const [adjBusy, setAdjBusy] = useState(false);

  // Bulk CSV import modal
  const [csvOpen, setCsvOpen] = useState(false);
  const [csvText, setCsvText] = useState('sku,stock,batchNumber\n');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/inventory', {
        credentials: 'include',
        headers: buildAuthHeaders(sessionToken),
      });
      const d = await res.json().catch(() => ({}));
      if (res.ok) {
        setVariants(d.variants ?? []);
        setMovements(d.movements ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [sessionToken]);

  useEffect(() => {
    void load();
  }, [load]);

  const nearExpiryCount = variants.filter(
    (v) => v.daysUntilExpiry !== null && v.daysUntilExpiry <= 60
  ).length;
  const lowStockCount = variants.filter((v) => v.stock <= (v.lowStockThreshold || 10)).length;

  const filtered = variants.filter((v) => {
    const matchesSearch =
      !search.trim() ||
      v.sku.toLowerCase().includes(search.toLowerCase()) ||
      v.productName.toLowerCase().includes(search.toLowerCase()) ||
      v.batchNumber.toLowerCase().includes(search.toLowerCase());
    if (!matchesSearch) return false;
    if (filterMode === 'low') return v.stock <= (v.lowStockThreshold || 10);
    if (filterMode === 'expiry') return v.daysUntilExpiry !== null && v.daysUntilExpiry <= 60;
    return true;
  });

  const submitAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustTarget) return;
    setAdjBusy(true);
    try {
      const res = await fetch('/api/admin/inventory/adjust', {
        method: 'POST',
        credentials: 'include',
        headers: buildAuthHeaders(sessionToken, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          variantId: adjustTarget.id,
          type: adjForm.type,
          quantityDelta: Number(adjForm.quantityDelta),
          batchNumber: adjForm.batchNumber || undefined,
          expiryDate: adjForm.expiryDate || null,
          lowStockThreshold: Number(adjForm.lowStockThreshold),
          reason: adjForm.reason,
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        pushToast(d.error || 'Adjustment failed.', 'error');
        return;
      }
      pushToast(
        `Updated ${adjustTarget.sku} -> ${d.variant.stock} jars${
          d.notifiedSubscribers > 0 ? ` (${d.notifiedSubscribers} waitlisted buyers emailed!)` : ''
        }`,
        'success'
      );
      setAdjustTarget(null);
      void load();
    } finally {
      setAdjBusy(false);
    }
  };

  const submitCsvUpdate = async () => {
    const res = await fetch('/api/admin/inventory/import-csv', {
      method: 'POST',
      credentials: 'include',
      headers: buildAuthHeaders(sessionToken, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ csv: csvText }),
    });
    const d = await res.json().catch(() => ({}));
    if (res.ok) {
      pushToast(`Updated stock for ${d.updatedCount} SKUs.`, 'success');
      setCsvOpen(false);
      void load();
    } else {
      pushToast(d.error || 'CSV update failed.', 'error');
    }
  };

  const columns: DataTableColumn<InventoryVariantRow>[] = [
    {
      key: 'sku',
      header: 'SKU & Product',
      csvValue: (v) => v.sku,
      render: (v) => (
        <div>
          <p className="font-mono text-xs font-bold text-[#0B0A0F]">{v.sku}</p>
          <p className="text-xs text-[#4A435C]">
            {v.productName} ({v.weightLabel})
          </p>
        </div>
      ),
    },
    {
      key: 'batchNumber',
      header: 'Batch & Expiry',
      render: (v) => (
        <div className="text-xs">
          <p className="font-mono font-semibold text-[#0B0A0F]">{v.batchNumber}</p>
          {v.daysUntilExpiry !== null ? (
            <p
              className={`font-mono text-[11px] font-semibold ${
                v.daysUntilExpiry <= 60 ? 'text-[#6C42B8]' : 'text-[#4A435C]'
              }`}
            >
              {v.daysUntilExpiry <= 0 ? 'EXPIRED' : `${v.daysUntilExpiry}d left`} (
              {String(v.expiryDate).slice(0, 10)})
            </p>
          ) : (
            <span className="text-[#6D6482]">No expiry</span>
          )}
        </div>
      ),
    },
    {
      key: 'stock',
      header: 'Available Stock',
      align: 'right',
      render: (v) => (
        <div className="text-right">
          <span
            className={`font-mono text-sm font-bold ${
              v.stock <= 0
                ? 'text-rose-700'
                : v.stock <= v.lowStockThreshold
                  ? 'text-amber-700'
                  : 'text-[#6C42B8]'
            }`}
          >
            {v.stock}
          </span>
          {v.pendingNotifyCount > 0 && (
            <p className="inline-flex items-center gap-0.5 text-[10px] text-[#6C42B8] ml-1.5">
              <BellRing className="h-3 w-3" /> {v.pendingNotifyCount} waiting
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'valuation',
      header: 'Cost Valuation',
      align: 'right',
      render: (v) => (
        <span className="font-mono text-xs text-[#4A435C]">
          ₹{(v.stock * v.costPrice).toLocaleString('en-IN')}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Adjust',
      align: 'right',
      render: (v) =>
        can(user, PERMISSIONS.INVENTORY_EDIT) ? (
          <button
            type="button"
            onClick={() => {
              setAdjustTarget(v);
              setAdjForm({
                type: 'restock',
                quantityDelta: 20,
                batchNumber: v.batchNumber,
                expiryDate: v.expiryDate ? String(v.expiryDate).slice(0, 10) : '',
                lowStockThreshold: v.lowStockThreshold,
                reason: 'Fresh kitchen batch restock',
              });
            }}
            className="inline-flex items-center gap-1 rounded border border-[#D8C7FA] bg-[#FAF9F6] px-2.5 py-1 text-xs font-semibold text-[#0B0A0F]"
          >
            <Edit3 className="h-3 w-3" /> Adjust
          </button>
        ) : null,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Inventory & Food-Safety Expiry Ledger"
        subtitle="Track SKU batch numbers, expiry alerts, stock movements, and automated back-in-stock emails."
        actions={
          <div className="flex flex-wrap gap-2">
            <a
              href="/api/admin/inventory/export-csv"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8C7FA] bg-white px-3 py-2 text-xs font-semibold text-[#0B0A0F]"
            >
              <Download className="h-3.5 w-3.5" /> Export Stock CSV
            </a>
            {can(user, PERMISSIONS.INVENTORY_EDIT) && (
              <button
                type="button"
                onClick={() => setCsvOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B0A0F] px-3.5 py-2 text-xs font-semibold text-white"
              >
                <Upload className="h-3.5 w-3.5" /> Bulk CSV Update
              </button>
            )}
          </div>
        }
      />

      {(nearExpiryCount > 0 || lowStockCount > 0) && (
        <div className="grid gap-3 sm:grid-cols-2">
          {nearExpiryCount > 0 && (
            <div className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-900">
              <span className="flex items-center gap-2 font-semibold">
                <AlertTriangle className="h-4 w-4 text-rose-700" />
                {nearExpiryCount} batch(es) nearing expiry (&lt;= 60 days)
              </span>
              <button
                type="button"
                onClick={() => setFilterMode('expiry')}
                className="font-bold underline"
              >
                Filter Near Expiry
              </button>
            </div>
          )}
          {lowStockCount > 0 && (
            <div className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
              <span className="flex items-center gap-2 font-semibold">
                <AlertTriangle className="h-4 w-4 text-amber-700" />
                {lowStockCount} SKU(s) at or below reorder threshold
              </span>
              <button
                type="button"
                onClick={() => setFilterMode('low')}
                className="font-bold underline"
              >
                Filter Low Stock
              </button>
            </div>
          )}
        </div>
      )}

      <DataTable
        rows={filtered}
        columns={columns}
        getRowId={(r) => r.id}
        loading={loading}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search SKU, pickle name or batch..."
        filterSlot={
          <div className="flex gap-1.5">
            {(['all', 'low', 'expiry'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setFilterMode(m)}
                className={`rounded-md border px-3 py-1.5 text-xs font-semibold ${
                  filterMode === m
                    ? 'border-[#6C42B8] bg-[#6C42B8] text-white'
                    : 'border-[#D8C7FA] bg-white text-[#4A435C]'
                }`}
              >
                {m === 'all' ? 'All SKUs' : m === 'low' ? 'Low Stock' : 'Near Expiry (<60d)'}
              </button>
            ))}
          </div>
        }
      />

      {/* Stock Movement Ledger */}
      <div className="rounded-xl border border-[#D8C7FA] bg-white p-5 space-y-3">
        <h2 className="font-serif text-lg font-bold text-[#0B0A0F]">Recent Stock Movement Ledger</h2>
        <div className="max-h-64 overflow-y-auto divide-y divide-[#EFECE6] text-xs">
          {movements.map((m) => (
            <div key={m.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <div>
                <span className="font-mono font-bold uppercase text-[#0B0A0F]">{m.type}</span>{' '}
                <span className="font-mono font-semibold text-[#6C42B8]">
                  {m.quantityDelta > 0 ? `+${m.quantityDelta}` : m.quantityDelta}
                </span>{' '}
                ({m.stockBefore} -&gt; {m.stockAfter}) · {m.reason}
              </div>
              <span className="font-mono text-[11px] text-[#6D6482]">
                {m.actorEmail} · {new Date(m.createdAt).toLocaleString('en-IN')}
              </span>
            </div>
          ))}
        </div>
      </div>

      {adjustTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={submitAdjustment}
            className="w-full max-w-md rounded-xl border border-[#D8C7FA] bg-[#FAF9F6] p-6 shadow-xl space-y-4 text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-lg font-bold">
                Adjust {adjustTarget.sku} (Current: {adjustTarget.stock})
              </h3>
              <button type="button" onClick={() => setAdjustTarget(null)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="font-semibold">Movement Type</label>
                <select
                  value={adjForm.type}
                  onChange={(e) => setAdjForm({ ...adjForm, type: e.target.value as typeof adjForm.type })}
                  className="mt-1 w-full rounded-md border border-[#D8C7FA] bg-white px-3 py-2"
                >
                  <option value="restock">Restock (+)</option>
                  <option value="damage">Spoilage / Damage (-)</option>
                  <option value="correction">Audit Correction (+/-)</option>
                </select>
              </div>
              <div>
                <label className="font-semibold">Quantity Change</label>
                <input
                  type="number"
                  required
                  value={adjForm.quantityDelta}
                  onChange={(e) => setAdjForm({ ...adjForm, quantityDelta: Number(e.target.value) })}
                  className="mt-1 w-full rounded-md border border-[#D8C7FA] bg-white px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="font-semibold">Batch Number</label>
                <input
                  value={adjForm.batchNumber}
                  onChange={(e) => setAdjForm({ ...adjForm, batchNumber: e.target.value })}
                  className="mt-1 w-full rounded-md border border-[#D8C7FA] bg-white px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="font-semibold">Batch Expiry Date</label>
                <input
                  type="date"
                  value={adjForm.expiryDate}
                  onChange={(e) => setAdjForm({ ...adjForm, expiryDate: e.target.value })}
                  className="mt-1 w-full rounded-md border border-[#D8C7FA] bg-white px-3 py-2"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="font-semibold">Audit Reason</label>
                <input
                  required
                  value={adjForm.reason}
                  onChange={(e) => setAdjForm({ ...adjForm, reason: e.target.value })}
                  className="mt-1 w-full rounded-md border border-[#D8C7FA] bg-white px-3 py-2"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAdjustTarget(null)}
                className="rounded-md border border-[#D8C7FA] bg-white px-4 py-2 font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={adjBusy}
                className="rounded-md bg-[#6C42B8] px-4 py-2 font-semibold text-white"
              >
                {adjBusy ? 'Updating...' : 'Record Stock Movement'}
              </button>
            </div>
          </form>
        </div>
      )}

      {csvOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-xl border border-[#D8C7FA] bg-[#FAF9F6] p-6 shadow-xl space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-lg font-bold">Bulk Stock CSV Update</h3>
              <button type="button" onClick={() => setCsvOpen(false)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <textarea
              rows={6}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              className="w-full rounded-md border border-[#D8C7FA] bg-white p-3 font-mono text-[11px]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCsvOpen(false)}
                className="rounded-md border border-[#D8C7FA] bg-white px-4 py-2 font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void submitCsvUpdate()}
                className="rounded-md bg-[#0B0A0F] px-4 py-2 font-semibold text-white"
              >
                Apply Stock CSV
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
