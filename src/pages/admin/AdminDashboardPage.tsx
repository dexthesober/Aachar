import React, { useCallback, useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  CreditCard,
  IndianRupee,
  MessageSquare,
  Package,
  RefreshCcw,
  RotateCcw,
  ShoppingBag,
  TrendingUp,
  UserPlus,
} from 'lucide-react';
import { DateRangePicker, type DatePreset } from '../../components/admin/DateRangePicker';
import { PageHeader } from '../../components/admin/PageHeader';
import { StatCard } from '../../components/admin/StatCard';
import { StatusBadge } from '../../components/admin/StatusBadge';
import { buildAuthHeaders, useStore } from '../../store/useStore';

interface DashboardData {
  range: { from: string; to: string };
  stats: {
    revenue: { value: number; prior: number; deltaPct: number };
    orders: { value: number; prior: number; deltaPct: number };
    aov: { value: number; prior: number; deltaPct: number };
    newCustomers: { value: number; prior: number; deltaPct: number };
    conversionRate: { value: number; deltaPct: number };
    pendingOrders: { value: number };
    codVsPrepaid: { codPct: number; prepaidPct: number; codCount: number; prepaidCount: number };
    refunds: { value: number; count: number; prior: number; deltaPct: number };
  };
  charts: {
    revenueOverTime: Array<{
      date: string;
      label: string;
      revenue: number;
      orders: number;
      newCustomers: number;
      returningCustomers: number;
    }>;
    salesByCategory: Array<{ category: string; revenue: number; units: number }>;
    paymentSplit: Array<{ name: string; count: number; revenue: number }>;
    topProducts: Array<{ productId: number; name: string; revenue: number; units: number }>;
    ordersByState: Array<{ state: string; orders: number; revenue: number }>;
  };
  widgets: {
    toPackCount: number;
    toShipCount: number;
    lowStockItems: Array<{ id: number; sku: string; weightLabel: string; stock: number; productName: string }>;
    outOfStockItems: Array<{ id: number; sku: string; weightLabel: string; stock: number; productName: string }>;
    nearExpiryItems: Array<{
      id: number;
      sku: string;
      weightLabel: string;
      batchNumber: string;
      productName: string;
      daysRemaining: number;
    }>;
    pendingReviewsCount: number;
    pendingReturnsCount: number;
    openEnquiriesCount: number;
    recentOrders: Array<{
      id: number;
      orderNumber: string;
      customerName: string;
      totalAmount: number;
      orderStatus: string;
      paymentMethod: string;
      createdAt: string;
    }>;
    failedPayments: Array<{
      id: number;
      orderNumber: string;
      customerName: string;
      totalAmount: number;
      paymentStatus: string;
    }>;
  };
}

const CHART_COLORS = ['#6C42B8', '#B896FA', '#0B0A0F', '#8B62D9', '#4A435C', '#D6C2FF'];

export const AdminDashboardPage: React.FC<{ onNavigate: (path: string) => void }> = ({
  onNavigate,
}) => {
  const { sessionToken } = useStore();
  const [preset, setPreset] = useState<DatePreset>('30d');
  const [from, setFrom] = useState(() => new Date(Date.now() - 30 * 86400_000).toISOString().slice(0, 10));
  const [to, setTo] = useState(() => new Date().toISOString().slice(0, 10));
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ preset, ...(preset === 'custom' ? { from, to } : {}) });
      const res = await fetch(`/api/admin/dashboard?${qs.toString()}`, {
        credentials: 'include',
        headers: buildAuthHeaders(sessionToken),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || 'Could not load dashboard metrics.');
        return;
      }
      setData(json);
    } catch {
      setError('Network error while loading dashboard.');
    } finally {
      setLoading(false);
    }
  }, [preset, from, to, sessionToken]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Kitchen & Store Overview"
        subtitle="Real-time revenue, dispatch queue, food-safety batch alerts & GST activity."
        actions={
          <div className="flex flex-wrap items-center gap-2">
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
            <button
              type="button"
              onClick={() => void load()}
              aria-label="Refresh analytics"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8C7FA] bg-white px-3 py-2 text-xs font-semibold text-[#0B0A0F] hover:bg-[#F4F1EB]"
            >
              <RefreshCcw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        }
      />

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
          {error}
        </div>
      )}

      {/* 8 KPI Cards */}
      {loading && !data ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div key={idx} className="h-24 animate-pulse rounded-xl border border-[#D8C7FA] bg-white" />
          ))}
        </div>
      ) : data ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Total Revenue"
              value={`₹${data.stats.revenue.value.toLocaleString('en-IN')}`}
              deltaPct={data.stats.revenue.deltaPct}
              sublabel={`Prior period: ₹${data.stats.revenue.prior.toLocaleString('en-IN')}`}
              icon={<IndianRupee className="h-4 w-4 text-[#6C42B8]" />}
            />
            <StatCard
              label="Orders Placed"
              value={data.stats.orders.value}
              deltaPct={data.stats.orders.deltaPct}
              sublabel={`Prior period: ${data.stats.orders.prior}`}
              icon={<ShoppingBag className="h-4 w-4 text-[#6C42B8]" />}
              onClick={() => onNavigate('/admin/orders')}
            />
            <StatCard
              label="Average Order Value"
              value={`₹${data.stats.aov.value.toLocaleString('en-IN')}`}
              deltaPct={data.stats.aov.deltaPct}
              sublabel="Net realized order value"
              icon={<TrendingUp className="h-4 w-4 text-[#B896FA]" />}
            />
            <StatCard
              label="New Customers"
              value={data.stats.newCustomers.value}
              deltaPct={data.stats.newCustomers.deltaPct}
              sublabel="Registered buyers in window"
              icon={<UserPlus className="h-4 w-4 text-[#6C42B8]" />}
              onClick={() => onNavigate('/admin/customers')}
            />
            <StatCard
              label="Est. Conversion Rate"
              value={`${data.stats.conversionRate.value}%`}
              sublabel="Completed vs active cart intent"
              icon={<TrendingUp className="h-4 w-4 text-[#4A435C]" />}
            />
            <StatCard
              label="Pending Fulfilment"
              value={data.stats.pendingOrders.value}
              sublabel={`${data.widgets.toPackCount} to pack · ${data.widgets.toShipCount} packed`}
              tone={data.stats.pendingOrders.value > 0 ? 'warning' : 'default'}
              icon={<Clock className="h-4 w-4 text-amber-700" />}
              onClick={() => onNavigate('/admin/orders?status=placed')}
            />
            <StatCard
              label="COD vs Prepaid Share"
              value={`${data.stats.codVsPrepaid.prepaidPct}% Prepaid`}
              sublabel={`${data.stats.codVsPrepaid.prepaidCount} Razorpay · ${data.stats.codVsPrepaid.codCount} COD`}
              icon={<CreditCard className="h-4 w-4 text-[#0B0A0F]" />}
            />
            <StatCard
              label="Refunds Processed"
              value={`₹${data.stats.refunds.value.toLocaleString('en-IN')}`}
              deltaPct={data.stats.refunds.deltaPct}
              sublabel={`${data.stats.refunds.count} refund transaction(s)`}
              tone={data.stats.refunds.count > 0 ? 'danger' : 'default'}
              icon={<RotateCcw className="h-4 w-4 text-rose-700" />}
              onClick={() => onNavigate('/admin/reports')}
            />
          </div>

          {/* Primary Charts Grid */}
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Revenue & Orders Time Series */}
            <div className="min-w-0 lg:col-span-8 rounded-xl border border-[#D8C7FA] bg-white p-5">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="font-serif text-lg font-bold text-[#0B0A0F]">
                    Revenue & Order Velocity
                  </h2>
                  <p className="text-xs text-[#4A435C]">Daily gross revenue (INR) across selected window</p>
                </div>
              </div>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.charts.revenueOverTime}>
                    <defs>
                      <linearGradient id="ranaRevGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#6C42B8" stopOpacity={0.28} />
                        <stop offset="95%" stopColor="#6C42B8" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#EFECE6" />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#6D6482' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#6D6482' }} />
                    <Tooltip
                      formatter={(val, name) => {
                        const num = Number(val ?? 0);
                        return String(name) === 'revenue'
                          ? [`₹${num.toLocaleString('en-IN')}`, 'Revenue']
                          : [num, 'Orders'];
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="revenue"
                      stroke="#6C42B8"
                      strokeWidth={2}
                      fillOpacity={1}
                      fill="url(#ranaRevGrad)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Payment Split Donut */}
            <div className="min-w-0 lg:col-span-4 rounded-xl border border-[#D8C7FA] bg-white p-5">
              <h2 className="font-serif text-lg font-bold text-[#0B0A0F]">Payment Method Split</h2>
              <p className="mb-3 text-xs text-[#4A435C]">Razorpay Prepaid vs Cash on Delivery</p>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={data.charts.paymentSplit}
                      dataKey="revenue"
                      nameKey="name"
                      innerRadius={48}
                      outerRadius={78}
                      paddingAngle={4}
                    >
                      {data.charts.paymentSplit.map((_, idx) => (
                        <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(val) => `₹${Number(val ?? 0).toLocaleString('en-IN')}`} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-2 space-y-1.5 text-xs">
                {data.charts.paymentSplit.map((p, idx) => (
                  <div key={p.name} className="flex items-center justify-between">
                    <span className="flex items-center gap-2 text-[#4A435C]">
                      <span
                        className="h-2.5 w-2.5 rounded-sm"
                        style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                      />
                      {p.name} ({p.count})
                    </span>
                    <span className="font-mono font-semibold text-[#0B0A0F]">
                      ₹{p.revenue.toLocaleString('en-IN')}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Secondary Charts: Sales by Category & Top Products & Top States */}
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="min-w-0 lg:col-span-5 rounded-xl border border-[#D8C7FA] bg-white p-5">
              <h2 className="font-serif text-lg font-bold text-[#0B0A0F]">Sales by Category</h2>
              <p className="mb-3 text-xs text-[#4A435C]">Category revenue performance</p>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.charts.salesByCategory} layout="vertical" margin={{ left: 16 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#EFECE6" />
                    <XAxis type="number" tick={{ fontSize: 11, fill: '#6D6482' }} />
                    <YAxis
                      type="category"
                      dataKey="category"
                      width={110}
                      tick={{ fontSize: 11, fill: '#0B0A0F' }}
                    />
                    <Tooltip formatter={(v) => `₹${Number(v ?? 0).toLocaleString('en-IN')}`} />
                    <Bar dataKey="revenue" fill="#6C42B8" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="min-w-0 lg:col-span-4 rounded-xl border border-[#D8C7FA] bg-white p-5">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="font-serif text-lg font-bold text-[#0B0A0F]">Top 10 Pickles</h2>
                <button
                  type="button"
                  onClick={() => onNavigate('/admin/products')}
                  className="text-xs font-semibold text-[#6C42B8] hover:underline"
                >
                  Catalog
                </button>
              </div>
              <div className="max-h-64 space-y-2 overflow-y-auto pr-1 text-xs">
                {data.charts.topProducts.length === 0 ? (
                  <p className="text-[#6D6482]">No sales recorded in selected range.</p>
                ) : (
                  data.charts.topProducts.map((tp, idx) => (
                    <div
                      key={tp.productId}
                      className="flex items-center justify-between rounded-lg bg-[#FAF9F6] px-3 py-2"
                    >
                      <span className="truncate pr-2 font-medium text-[#0B0A0F]">
                        <span className="mr-1.5 font-mono text-[#6D6482]">#{idx + 1}</span>
                        {tp.name}
                      </span>
                      <span className="shrink-0 font-mono text-[#6C42B8]">
                        {tp.units} jars · ₹{tp.revenue.toLocaleString('en-IN')}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="min-w-0 lg:col-span-3 rounded-xl border border-[#D8C7FA] bg-white p-5">
              <h2 className="font-serif text-lg font-bold text-[#0B0A0F]">Top States</h2>
              <p className="mb-3 text-xs text-[#4A435C]">Pan-India dispatch footprint</p>
              <div className="space-y-2 text-xs">
                {data.charts.ordersByState.map((st) => (
                  <div
                    key={st.state}
                    className="flex items-center justify-between border-b border-[#EFECE6] pb-1.5"
                  >
                    <span className="font-medium text-[#0B0A0F]">{st.state}</span>
                    <span className="font-mono text-[#4A435C]">
                      {st.orders} · ₹{st.revenue.toLocaleString('en-IN')}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Action Queues & Alerts */}
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Operational Queues */}
            <div className="min-w-0 lg:col-span-5 rounded-xl border border-[#D8C7FA] bg-white p-5 space-y-4">
              <h2 className="font-serif text-lg font-bold text-[#0B0A0F]">
                Daily Action Queues
              </h2>
              <div className="grid gap-2.5 sm:grid-cols-2 text-xs">
                <button
                  type="button"
                  onClick={() => onNavigate('/admin/orders?status=placed')}
                  className="flex items-center justify-between rounded-lg border border-[#D8C7FA] bg-[#FAF9F6] p-3 text-left hover:border-[#6C42B8]"
                >
                  <div>
                    <p className="font-semibold text-[#0B0A0F]">Orders to Pack</p>
                    <p className="font-mono text-lg font-bold text-[#6C42B8]">
                      {data.widgets.toPackCount}
                    </p>
                  </div>
                  <ArrowRight className="h-4 w-4 text-[#6D6482]" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/admin/orders?status=packed')}
                  className="flex items-center justify-between rounded-lg border border-[#D8C7FA] bg-[#FAF9F6] p-3 text-left hover:border-[#6C42B8]"
                >
                  <div>
                    <p className="font-semibold text-[#0B0A0F]">Ready to Dispatch</p>
                    <p className="font-mono text-lg font-bold text-[#B896FA]">
                      {data.widgets.toShipCount}
                    </p>
                  </div>
                  <ArrowRight className="h-4 w-4 text-[#6D6482]" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/admin/orders?tab=returns')}
                  className="flex items-center justify-between rounded-lg border border-[#D8C7FA] bg-[#FAF9F6] p-3 text-left hover:border-[#6C42B8]"
                >
                  <div>
                    <p className="font-semibold text-[#0B0A0F]">Pending Returns</p>
                    <p className="font-mono text-lg font-bold text-[#0B0A0F]">
                      {data.widgets.pendingReturnsCount}
                    </p>
                  </div>
                  <RotateCcw className="h-4 w-4 text-[#6D6482]" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/admin/enquiries')}
                  className="flex items-center justify-between rounded-lg border border-[#D8C7FA] bg-[#FAF9F6] p-3 text-left hover:border-[#6C42B8]"
                >
                  <div>
                    <p className="font-semibold text-[#0B0A0F]">Open Enquiries</p>
                    <p className="font-mono text-lg font-bold text-[#6C42B8]">
                      {data.widgets.openEnquiriesCount}
                    </p>
                  </div>
                  <MessageSquare className="h-4 w-4 text-[#6D6482]" />
                </button>
              </div>

              {/* Near-Expiry & Low Stock Food Safety Alerts */}
              <div className="space-y-2 border-t border-[#EFECE6] pt-3">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-bold text-[#6C42B8]">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    Batch Expiry & Low Stock Alerts
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigate('/admin/inventory')}
                    className="text-[11px] font-semibold text-[#6C42B8] hover:underline"
                  >
                    Manage Inventory
                  </button>
                </div>
                {data.widgets.nearExpiryItems.slice(0, 3).map((item) => (
                  <div
                    key={`exp-${item.id}`}
                    className="flex items-center justify-between rounded-md bg-rose-50 px-2.5 py-1.5 text-xs text-rose-900"
                  >
                    <span className="truncate">
                      <strong>{item.productName}</strong> ({item.batchNumber})
                    </span>
                    <span className="shrink-0 font-mono font-bold">
                      {item.daysRemaining <= 0 ? 'EXPIRED' : `${item.daysRemaining}d left`}
                    </span>
                  </div>
                ))}
                {data.widgets.lowStockItems.slice(0, 3).map((item) => (
                  <div
                    key={`low-${item.id}`}
                    className="flex items-center justify-between rounded-md bg-amber-50 px-2.5 py-1.5 text-xs text-amber-900"
                  >
                    <span className="flex items-center gap-1.5 truncate">
                      <Package className="h-3 w-3 shrink-0" />
                      {item.productName} ({item.weightLabel})
                    </span>
                    <span className="shrink-0 font-mono font-bold">{item.stock} jars left</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Recent Orders */}
            <div className="min-w-0 lg:col-span-7 rounded-xl border border-[#D8C7FA] bg-white p-5">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="font-serif text-lg font-bold text-[#0B0A0F]">Recent Orders</h2>
                <button
                  type="button"
                  onClick={() => onNavigate('/admin/orders')}
                  className="text-xs font-semibold text-[#6C42B8] hover:underline"
                >
                  View all orders
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#D8C7FA] text-[11px] uppercase text-[#6D6482]">
                      <th className="py-2 pr-3">Order #</th>
                      <th className="py-2 pr-3">Customer</th>
                      <th className="py-2 pr-3">Payment</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFECE6]">
                    {data.widgets.recentOrders.map((o) => (
                      <tr
                        key={o.id}
                        onClick={() =>
                          onNavigate(`/admin/orders/${encodeURIComponent(o.orderNumber)}`)
                        }
                        className="cursor-pointer hover:bg-[#FAF9F6]"
                      >
                        <td className="py-2.5 pr-3 font-mono font-semibold text-[#6C42B8]">
                          {o.orderNumber}
                        </td>
                        <td className="py-2.5 pr-3 font-medium text-[#0B0A0F]">{o.customerName}</td>
                        <td className="py-2.5 pr-3 uppercase text-[11px] text-[#4A435C]">
                          {o.paymentMethod}
                        </td>
                        <td className="py-2.5 pr-3">
                          <StatusBadge status={o.orderStatus} />
                        </td>
                        <td className="py-2.5 text-right font-mono font-semibold text-[#0B0A0F]">
                          ₹{o.totalAmount.toLocaleString('en-IN')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
};
