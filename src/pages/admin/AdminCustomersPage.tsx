import React, { useCallback, useEffect, useState } from 'react';
import { Ban, Download, Save, ShieldAlert, UserCheck, X } from 'lucide-react';
import { DataTable, type DataTableColumn } from '../../components/admin/DataTable';
import { PageHeader } from '../../components/admin/PageHeader';
import { ReauthModal } from '../../components/admin/ReauthModal';
import { StatusBadge } from '../../components/admin/StatusBadge';
import { can, PERMISSIONS } from '../../lib/admin/permissions';
import { buildAuthHeaders, useStore } from '../../store/useStore';

interface AdminCustomerRow {
  id: number;
  name: string;
  email: string;
  phone: string;
  tags: string[];
  adminNotes: string | null;
  isBlocked: boolean;
  emailVerified: boolean;
  ordersCount: number;
  ltv: number;
  aov: number;
  lastOrderAt: string | null;
  createdAt: string;
}

export const AdminCustomersPage: React.FC<{
  currentUrl?: string;
  onNavigate: (path: string) => void;
}> = ({ currentUrl = '', onNavigate }) => {
  const { user, sessionToken, pushToast } = useStore();
  const initialQ = new URLSearchParams(currentUrl.split('?')[1] || '').get('q') || '';
  const [customers, setCustomers] = useState<AdminCustomerRow[]>([]);
  const [search, setSearch] = useState(initialQ);
  const [loading, setLoading] = useState(true);

  // Detail drawer
  const [selected, setSelected] = useState<AdminCustomerRow | null>(null);
  const [custOrders, setCustOrders] = useState<
    Array<{ id: number; orderNumber: string; orderStatus: string; totalAmount: number; createdAt: string }>
  >([]);
  const [notes, setNotes] = useState('');
  const [tagsText, setTagsText] = useState('');

  // Anonymize re-auth
  const [reauthOpen, setReauthOpen] = useState(false);
  const [reauthErr, setReauthErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/customers?q=${encodeURIComponent(search.trim())}`, {
        credentials: 'include',
        headers: buildAuthHeaders(sessionToken),
      });
      const d = await res.json().catch(() => ({}));
      if (res.ok) setCustomers(d.customers ?? []);
    } finally {
      setLoading(false);
    }
  }, [search, sessionToken]);

  useEffect(() => {
    void load();
  }, [load]);

  const openDetail = async (c: AdminCustomerRow) => {
    setSelected(c);
    setNotes(c.adminNotes || '');
    setTagsText((c.tags || []).join(', '));
    const res = await fetch(`/api/admin/customers/${c.id}`, {
      credentials: 'include',
      headers: buildAuthHeaders(sessionToken),
    });
    const d = await res.json().catch(() => ({}));
    if (res.ok) setCustOrders(d.orders ?? []);
  };

  const saveNotesAndTags = async () => {
    if (!selected) return;
    const res = await fetch(`/api/admin/customers/${selected.id}`, {
      method: 'PATCH',
      credentials: 'include',
      headers: buildAuthHeaders(sessionToken, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        adminNotes: notes,
        tags: tagsText
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
      }),
    });
    if (res.ok) {
      pushToast('Customer notes & tags updated.', 'success');
      void load();
    }
  };

  const toggleBlock = async (c: AdminCustomerRow) => {
    const res = await fetch(`/api/admin/customers/${c.id}`, {
      method: 'PATCH',
      credentials: 'include',
      headers: buildAuthHeaders(sessionToken, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ isBlocked: !c.isBlocked }),
    });
    if (res.ok) {
      pushToast(c.isBlocked ? `${c.name} unblocked.` : `${c.name} blocked & sessions revoked.`, 'info');
      setSelected((prev) => (prev ? { ...prev, isBlocked: !c.isBlocked } : null));
      void load();
    }
  };

  const handleAnonymize = async (reauthPassword: string) => {
    if (!selected) return;
    setReauthErr(null);
    const res = await fetch(`/api/admin/customers/${selected.id}/anonymize`, {
      method: 'POST',
      credentials: 'include',
      headers: buildAuthHeaders(sessionToken, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ reauthPassword }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) {
      setReauthErr(d.error || 'Password verification failed.');
      return;
    }
    setReauthOpen(false);
    setSelected(null);
    pushToast('Customer account anonymized per DPDP request.', 'info');
    void load();
  };

  const columns: DataTableColumn<AdminCustomerRow>[] = [
    {
      key: 'name',
      header: 'Customer',
      csvValue: (c) => c.name,
      render: (c) => (
        <div>
          <p className="font-semibold text-[#0B0A0F]">{c.name}</p>
          <p className="text-[11px] text-[#4A435C]">{c.email}</p>
        </div>
      ),
    },
    {
      key: 'phone',
      header: 'Phone',
      render: (c) => <span className="font-mono text-xs">{c.phone || '—'}</span>,
    },
    {
      key: 'ordersCount',
      header: 'Orders',
      align: 'right',
      render: (c) => <span className="font-mono font-semibold">{c.ordersCount}</span>,
    },
    {
      key: 'ltv',
      header: 'Lifetime Value',
      align: 'right',
      csvValue: (c) => c.ltv,
      render: (c) => <span className="font-mono font-bold text-[#6C42B8]">₹{c.ltv.toLocaleString('en-IN')}</span>,
    },
    {
      key: 'aov',
      header: 'AOV',
      align: 'right',
      render: (c) => <span className="font-mono">₹{c.aov}</span>,
    },
    {
      key: 'status',
      header: 'Access',
      render: (c) => <StatusBadge status={c.isBlocked ? 'blocked' : 'active'} />,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Customers & CRM"
        subtitle="Inspect household LTV, order history, VIP tags, and DPDP compliance actions."
        actions={
          <a
            href="/api/admin/customers?format=csv"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8C7FA] bg-white px-3.5 py-2 text-xs font-semibold text-[#0B0A0F]"
          >
            <Download className="h-3.5 w-3.5" /> Export All CSV
          </a>
        }
      />

      <DataTable
        rows={customers}
        columns={columns}
        getRowId={(r) => r.id}
        loading={loading}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search customer name, email or phone..."
        onRowClick={(c) => void openDetail(c)}
      />

      {selected && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/40">
          <div className="flex h-full w-full max-w-md flex-col overflow-y-auto border-l border-[#D8C7FA] bg-[#FAF9F6] p-6 shadow-2xl space-y-5 text-xs">
            <div className="flex items-start justify-between border-b border-[#D8C7FA] pb-3">
              <div>
                <h2 className="font-serif text-xl font-bold text-[#0B0A0F]">{selected.name}</h2>
                <p className="text-[#4A435C]">{selected.email}</p>
              </div>
              <button type="button" onClick={() => setSelected(null)}>
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg border border-[#D8C7FA] bg-white p-2.5">
                <p className="text-[10px] uppercase text-[#6D6482]">Orders</p>
                <p className="font-mono text-base font-bold">{selected.ordersCount}</p>
              </div>
              <div className="rounded-lg border border-[#D8C7FA] bg-white p-2.5">
                <p className="text-[10px] uppercase text-[#6D6482]">LTV</p>
                <p className="font-mono text-base font-bold text-[#6C42B8]">₹{selected.ltv}</p>
              </div>
              <div className="rounded-lg border border-[#D8C7FA] bg-white p-2.5">
                <p className="text-[10px] uppercase text-[#6D6482]">AOV</p>
                <p className="font-mono text-base font-bold">₹{selected.aov}</p>
              </div>
            </div>

            {can(user, PERMISSIONS.CUSTOMERS_EDIT) && (
              <div className="space-y-3 rounded-xl border border-[#D8C7FA] bg-white p-4">
                <div>
                  <label className="font-semibold">CRM Tags (comma separated)</label>
                  <input
                    value={tagsText}
                    onChange={(e) => setTagsText(e.target.value)}
                    placeholder="VIP, NRI Buyer, Wholesale"
                    className="mt-1 w-full rounded-md border border-[#D8C7FA] px-2.5 py-1.5"
                  />
                </div>
                <div>
                  <label className="font-semibold">Internal Admin Notes</label>
                  <textarea
                    rows={3}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="mt-1 w-full rounded-md border border-[#D8C7FA] p-2"
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void saveNotesAndTags()}
                    className="inline-flex items-center gap-1 rounded-md bg-[#0B0A0F] px-3 py-1.5 font-semibold text-white"
                  >
                    <Save className="h-3.5 w-3.5" /> Save Notes
                  </button>
                  <button
                    type="button"
                    onClick={() => void toggleBlock(selected)}
                    className={`inline-flex items-center gap-1 rounded-md border px-3 py-1.5 font-semibold ${
                      selected.isBlocked
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                        : 'border-rose-300 bg-rose-50 text-rose-700'
                    }`}
                  >
                    {selected.isBlocked ? (
                      <>
                        <UserCheck className="h-3.5 w-3.5" /> Unblock User
                      </>
                    ) : (
                      <>
                        <Ban className="h-3.5 w-3.5" /> Block Account
                      </>
                    )}
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setReauthErr(null);
                    setReauthOpen(true);
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700 hover:underline"
                >
                  <ShieldAlert className="h-3.5 w-3.5" /> DPDP Anonymize / Delete Account
                </button>
              </div>
            )}

            <div className="space-y-2">
              <h3 className="font-serif text-sm font-bold text-[#0B0A0F]">Order History</h3>
              {custOrders.length === 0 ? (
                <p className="text-[#6D6482]">No orders yet.</p>
              ) : (
                custOrders.map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => onNavigate(`/admin/orders/${encodeURIComponent(o.orderNumber)}`)}
                    className="flex w-full items-center justify-between rounded-lg border border-[#D8C7FA] bg-white px-3 py-2 text-left hover:border-[#6C42B8]"
                  >
                    <div>
                      <p className="font-mono font-bold text-[#6C42B8]">{o.orderNumber}</p>
                      <p className="text-[11px] text-[#6D6482]">
                        {new Date(o.createdAt).toLocaleDateString('en-IN')}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-mono font-bold">₹{o.totalAmount}</p>
                      <StatusBadge status={o.orderStatus} />
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      <ReauthModal
        open={reauthOpen}
        title="Confirm DPDP Account Anonymization"
        description={`This permanently scrubs PII for ${selected?.email} while retaining anonymized GST accounting records.`}
        actionLabel="Anonymize Customer"
        error={reauthErr}
        onConfirm={(pw) => void handleAnonymize(pw)}
        onClose={() => setReauthOpen(false)}
      />
    </div>
  );
};
