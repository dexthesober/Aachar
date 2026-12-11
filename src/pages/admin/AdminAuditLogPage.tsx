import React, { useCallback, useEffect, useState } from 'react';
import { Eye, X } from 'lucide-react';
import { DataTable, type DataTableColumn } from '../../components/admin/DataTable';
import { PageHeader } from '../../components/admin/PageHeader';
import { buildAuthHeaders, useStore } from '../../store/useStore';

interface AuditRow {
  id: number;
  actorEmail: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  beforeValues: Record<string, unknown> | null;
  afterValues: Record<string, unknown> | null;
  ipAddress: string | null;
  createdAt: string;
}

export const AdminAuditLogPage: React.FC = () => {
  const { sessionToken } = useStore();
  const [rows, setRows] = useState<AuditRow[]>([]);
  const [actor, setActor] = useState('');
  const [entityType, setEntityType] = useState('');
  const [action, setAction] = useState('');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, limit: 25, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [inspectRow, setInspectRow] = useState<AuditRow | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        limit: '25',
        ...(actor.trim() ? { actor: actor.trim() } : {}),
        ...(entityType ? { entityType } : {}),
        ...(action ? { action } : {}),
      });
      const res = await fetch(`/api/admin/audit-log?${qs.toString()}`, {
        credentials: 'include',
        headers: buildAuthHeaders(sessionToken),
      });
      const d = await res.json().catch(() => ({}));
      if (res.ok) {
        setRows(d.rows ?? []);
        setPagination(d.pagination ?? { page: 1, limit: 25, total: 0, totalPages: 1 });
      }
    } finally {
      setLoading(false);
    }
  }, [page, actor, entityType, action, sessionToken]);

  useEffect(() => {
    void load();
  }, [load]);

  const columns: DataTableColumn<AuditRow>[] = [
    {
      key: 'createdAt',
      header: 'Timestamp',
      csvValue: (r) => r.createdAt,
      render: (r) => (
        <span className="font-mono text-[11px] text-[#4A435C]">
          {new Date(r.createdAt).toLocaleString('en-IN')}
        </span>
      ),
    },
    {
      key: 'actorEmail',
      header: 'Actor',
      csvValue: (r) => r.actorEmail,
      render: (r) => (
        <div>
          <p className="font-semibold text-[#0B0A0F]">{r.actorEmail}</p>
          <p className="font-mono text-[10px] uppercase text-[#6D6482]">{r.actorRole}</p>
        </div>
      ),
    },
    {
      key: 'entity',
      header: 'Entity / Action',
      render: (r) => (
        <span className="font-mono text-xs">
          <strong>{r.entityType}</strong> #{r.entityId} · {r.action}
        </span>
      ),
    },
    {
      key: 'summary',
      header: 'Summary',
      csvValue: (r) => r.summary,
      render: (r) => <span className="text-xs text-[#0B0A0F]">{r.summary}</span>,
    },
    {
      key: 'diff',
      header: 'Diff',
      align: 'right',
      render: (r) =>
        r.beforeValues || r.afterValues ? (
          <button
            type="button"
            onClick={() => setInspectRow(r)}
            className="inline-flex items-center gap-1 rounded border border-[#D8C7FA] px-2 py-1 text-[11px] font-semibold"
          >
            <Eye className="h-3 w-3" /> JSON
          </button>
        ) : (
          <span className="text-[#6D6482]">—</span>
        ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Security & Operations Audit Log"
        subtitle="Immutable trail of product edits, order transitions, refunds, settings changes, and staff roles."
      />

      <DataTable
        rows={rows}
        columns={columns}
        getRowId={(r) => r.id}
        loading={loading}
        searchValue={actor}
        onSearchChange={(val) => {
          setActor(val);
          setPage(1);
        }}
        searchPlaceholder="Filter by actor email..."
        filterSlot={
          <div className="flex flex-wrap gap-2">
            <select
              value={entityType}
              onChange={(e) => {
                setEntityType(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by entity"
              className="rounded-lg border border-[#D8C7FA] bg-white px-3 py-2 text-xs"
            >
              <option value="">All Entities</option>
              <option value="order">Order</option>
              <option value="product">Product</option>
              <option value="inventory">Inventory</option>
              <option value="coupon">Coupon</option>
              <option value="settings">Settings</option>
              <option value="staff">Staff</option>
              <option value="customer">Customer</option>
              <option value="static_page">CMS Page</option>
            </select>
            <select
              value={action}
              onChange={(e) => {
                setAction(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by action"
              className="rounded-lg border border-[#D8C7FA] bg-white px-3 py-2 text-xs"
            >
              <option value="">All Actions</option>
              <option value="create">Create</option>
              <option value="update">Update</option>
              <option value="delete">Delete</option>
              <option value="status_change">Status Change</option>
              <option value="refund">Refund</option>
              <option value="security">Security</option>
            </select>
          </div>
        }
        pagination={pagination}
        onPageChange={setPage}
        exportFilename="rana-aachar-audit-log.csv"
      />

      {inspectRow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-2xl rounded-xl border border-[#D8C7FA] bg-[#FAF9F6] p-6 shadow-xl space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-[#D8C7FA] pb-3">
              <h3 className="font-serif text-lg font-bold">
                Audit Diff · #{inspectRow.id}
              </h3>
              <button type="button" onClick={() => setInspectRow(null)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="font-semibold text-[#0B0A0F]">{inspectRow.summary}</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <p className="mb-1 font-bold uppercase text-[#6D6482]">Before</p>
                <pre className="max-h-60 overflow-auto rounded-lg border border-[#D8C7FA] bg-white p-3 font-mono text-[11px]">
                  {JSON.stringify(inspectRow.beforeValues || {}, null, 2)}
                </pre>
              </div>
              <div>
                <p className="mb-1 font-bold uppercase text-[#6D6482]">After</p>
                <pre className="max-h-60 overflow-auto rounded-lg border border-[#D8C7FA] bg-white p-3 font-mono text-[11px]">
                  {JSON.stringify(inspectRow.afterValues || {}, null, 2)}
                </pre>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
