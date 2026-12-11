import React, { useCallback, useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { DateRangePicker, type DatePreset } from '../../components/admin/DateRangePicker';
import { PageHeader } from '../../components/admin/PageHeader';
import { buildAuthHeaders, useStore } from '../../store/useStore';

const REPORT_TYPES = [
  { key: 'sales', label: 'Sales Summary' },
  { key: 'gst', label: 'GST Tax Breakup (5% / 12%)' },
  { key: 'products', label: 'Product Margins & Units' },
  { key: 'categories', label: 'Category Revenue' },
  { key: 'coupons', label: 'Coupon ROI' },
  { key: 'payments', label: 'Payments Reconciliation' },
  { key: 'refunds', label: 'Refund Ledger' },
  { key: 'customers', label: 'Customer Acquisition & Spend' },
  { key: 'inventory', label: 'Inventory Valuation' },
];

export const AdminReportsPage: React.FC = () => {
  const { sessionToken } = useStore();
  const [type, setType] = useState('sales');
  const [granularity, setGranularity] = useState<'day' | 'week' | 'month'>('day');
  const [preset, setPreset] = useState<DatePreset>('30d');
  const [from, setFrom] = useState(() => new Date(Date.now() - 30 * 86400_000).toISOString().slice(0, 10));
  const [to, setTo] = useState(() => new Date().toISOString().slice(0, 10));

  const [columns, setColumns] = useState<string[]>([]);
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        type,
        granularity,
        preset,
        ...(preset === 'custom' ? { from, to } : {}),
      });
      const res = await fetch(`/api/admin/reports?${qs.toString()}`, {
        credentials: 'include',
        headers: buildAuthHeaders(sessionToken),
      });
      const d = await res.json().catch(() => ({}));
      if (res.ok) {
        setColumns(d.columns ?? []);
        setRows(d.rows ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [type, granularity, preset, from, to, sessionToken]);

  useEffect(() => {
    void load();
  }, [load]);

  const csvUrl = `/api/admin/reports?${new URLSearchParams({
    type,
    granularity,
    preset,
    format: 'csv',
    ...(preset === 'custom' ? { from, to } : {}),
  }).toString()}`;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Financial, Tax & Store Reports"
        subtitle="Generate CA-ready GST tax filings (5% & 12% HSN breakup), product margins, and CSV exports."
        actions={
          <a
            href={csvUrl}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B0A0F] px-4 py-2 text-xs font-semibold text-white"
          >
            <Download className="h-3.5 w-3.5 text-[#B896FA]" />
            <span>Download CSV</span>
          </a>
        }
      />

      <div className="flex flex-wrap gap-1.5">
        {REPORT_TYPES.map((rt) => (
          <button
            key={rt.key}
            type="button"
            onClick={() => setType(rt.key)}
            className={`rounded-md border px-3 py-1.5 text-xs font-semibold ${
              type === rt.key
                ? 'border-[#6C42B8] bg-[#6C42B8] text-white'
                : 'border-[#D8C7FA] bg-white text-[#4A435C]'
            }`}
          >
            {rt.label}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <DateRangePicker
          preset={preset}
          from={from}
          to={to}
          onChange={(next) => {
            setPreset(next.preset);
            setFrom(next.from);
            setTo(next.to);
          }}
        />
        {type === 'sales' && (
          <select
            value={granularity}
            onChange={(e) => setGranularity(e.target.value as typeof granularity)}
            className="rounded-lg border border-[#D8C7FA] bg-white px-3 py-1.5 text-xs font-semibold"
          >
            <option value="day">Daily</option>
            <option value="week">Weekly</option>
            <option value="month">Monthly</option>
          </select>
        )}
      </div>

      <div className="overflow-hidden rounded-xl border border-[#D8C7FA] bg-white">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#D8C7FA] bg-[#FAF9F6] text-[11px] font-semibold uppercase text-[#4A435C]">
                {columns.map((c) => (
                  <th key={c} className="px-4 py-3">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFECE6]">
              {loading ? (
                <tr>
                  <td colSpan={Math.max(1, columns.length)} className="p-6 text-center text-[#6D6482]">
                    Generating report...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={Math.max(1, columns.length)} className="p-6 text-center text-[#6D6482]">
                    No report rows in selected range.
                  </td>
                </tr>
              ) : (
                rows.map((r, idx) => (
                  <tr key={idx} className="hover:bg-[#FAF9F6]">
                    {columns.map((col) => (
                      <td key={col} className="px-4 py-2.5 font-mono text-xs text-[#0B0A0F]">
                        {String(r[col] ?? '—')}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
