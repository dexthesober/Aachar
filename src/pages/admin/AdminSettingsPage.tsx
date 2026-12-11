import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Plus, Save, Upload, XCircle } from 'lucide-react';
import { FormSection } from '../../components/admin/FormSection';
import { PageHeader } from '../../components/admin/PageHeader';
import { ReauthModal } from '../../components/admin/ReauthModal';
import { buildAuthHeaders, useStore } from '../../store/useStore';

interface ShippingRateRow {
  id: number;
  pincodePrefix: string;
  regionName: string;
  city: string;
  state: string;
  deliveryDays: number;
  serviceable: boolean;
  codAvailable: boolean;
  standardRate: number;
  expressRate: number;
}

interface IntegrationFlags {
  razorpayConfigured: boolean;
  razorpayMode: string;
  resendConfigured: boolean;
  cloudinaryConfigured: boolean;
  shiprocketConfigured: boolean;
}

export const AdminSettingsPage: React.FC = () => {
  const { sessionToken, pushToast } = useStore();
  const [cfg, setCfg] = useState<Record<string, unknown>>({});
  const [rates, setRates] = useState<ShippingRateRow[]>([]);
  const [integrations, setIntegrations] = useState<IntegrationFlags | null>(null);
  const [loading, setLoading] = useState(true);

  const [reauthOpen, setReauthOpen] = useState(false);
  const [reauthErr, setReauthErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [newZone, setNewZone] = useState({
    pincodePrefix: '',
    regionName: '',
    city: '',
    state: 'Rajasthan',
    deliveryDays: 3,
    standardRate: 60,
    expressRate: 130,
    serviceable: true,
    codAvailable: true,
  });
  const [csvOpen, setCsvOpen] = useState(false);
  const [csvText, setCsvText] = useState(
    'pincodePrefix,regionName,city,state,deliveryDays,serviceable,codAvailable,standardRate,expressRate\n302,Jaipur Metro,Jaipur,Rajasthan,2,true,true,40,110'
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/settings', {
        credentials: 'include',
        headers: buildAuthHeaders(sessionToken),
      });
      const d = await res.json().catch(() => ({}));
      if (res.ok) {
        setCfg(d.settings ?? {});
        setRates(d.shippingRates ?? []);
        setIntegrations(d.integrations ?? null);
      }
    } finally {
      setLoading(false);
    }
  }, [sessionToken]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSaveSettings = async (reauthPassword: string) => {
    setSaving(true);
    setReauthErr(null);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        credentials: 'include',
        headers: buildAuthHeaders(sessionToken, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ value: cfg, reauthPassword }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setReauthErr(d.error || 'Password verification failed.');
        return;
      }
      setCfg(d.settings);
      setReauthOpen(false);
      pushToast('Store settings saved & cache refreshed.', 'success');
    } finally {
      setSaving(false);
    }
  };

  const addOrUpdateZone = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/shipping', {
      method: 'POST',
      credentials: 'include',
      headers: buildAuthHeaders(sessionToken, { 'Content-Type': 'application/json' }),
      body: JSON.stringify(newZone),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) {
      pushToast(d.error || 'Could not save pincode zone.', 'error');
      return;
    }
    pushToast(`Saved pincode zone ${d.rate.pincodePrefix}`, 'success');
    setNewZone({
      pincodePrefix: '',
      regionName: '',
      city: '',
      state: 'Rajasthan',
      deliveryDays: 3,
      standardRate: 60,
      expressRate: 130,
      serviceable: true,
      codAvailable: true,
    });
    void load();
  };

  const toggleZoneFlag = async (r: ShippingRateRow, field: 'serviceable' | 'codAvailable') => {
    const res = await fetch(`/api/admin/shipping/${r.id}`, {
      method: 'PATCH',
      credentials: 'include',
      headers: buildAuthHeaders(sessionToken, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ [field]: !r[field] }),
    });
    if (res.ok) void load();
  };

  const importZonesCsv = async () => {
    const res = await fetch('/api/admin/shipping/import-csv', {
      method: 'POST',
      credentials: 'include',
      headers: buildAuthHeaders(sessionToken, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ csv: csvText }),
    });
    const d = await res.json().catch(() => ({}));
    if (res.ok) {
      pushToast(`Imported ${d.imported} pincode zones.`, 'success');
      setCsvOpen(false);
      void load();
    } else {
      pushToast(d.error || 'CSV import failed.', 'error');
    }
  };

  if (loading) {
    return <div className="h-64 animate-pulse rounded-xl border border-[#D8C7FA] bg-white" />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Store Settings & Shipping Zones"
        subtitle="Configure GST/FSSAI rules, shipping thresholds, COD caps, maintenance mode, and pincode coverage."
        actions={
          <button
            type="button"
            onClick={() => {
              setReauthErr(null);
              setReauthOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#6C42B8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#55309A]"
          >
            <Save className="h-3.5 w-3.5" />
            <span>Save Settings (Verify Password)</span>
          </button>
        }
      />

      {integrations && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-xs">
          {[
            { label: `Razorpay (${integrations.razorpayMode})`, ok: integrations.razorpayConfigured },
            { label: 'Resend Order Emails', ok: integrations.resendConfigured },
            { label: 'Cloudinary Media CDN', ok: integrations.cloudinaryConfigured },
            { label: 'Shiprocket Courier API', ok: integrations.shiprocketConfigured },
          ].map((item) => (
            <div
              key={item.label}
              className="flex items-center justify-between rounded-xl border border-[#D8C7FA] bg-white px-4 py-3"
            >
              <span className="font-semibold text-[#0B0A0F]">{item.label}</span>
              {item.ok ? (
                <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Connected
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-[#6D6482]">
                  <XCircle className="h-3.5 w-3.5" /> Sandbox / Dev
                </span>
              )}
            </div>
          ))}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2 text-xs">
        <FormSection title="Pricing, Shipping & COD Rules">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="font-semibold">Free Shipping Threshold (₹)</label>
              <input
                type="number"
                value={Number(cfg.freeShippingThreshold ?? 699)}
                onChange={(e) => setCfg({ ...cfg, freeShippingThreshold: Number(e.target.value) })}
                className="mt-1 w-full rounded-md border border-[#D8C7FA] px-3 py-2 font-mono"
              />
            </div>
            <div>
              <label className="font-semibold">Standard Shipping Fee (₹)</label>
              <input
                type="number"
                value={Number(cfg.shippingCharge ?? 60)}
                onChange={(e) => setCfg({ ...cfg, shippingCharge: Number(e.target.value) })}
                className="mt-1 w-full rounded-md border border-[#D8C7FA] px-3 py-2 font-mono"
              />
            </div>
            <div>
              <label className="font-semibold">Express Air Shipping Fee (₹)</label>
              <input
                type="number"
                value={Number(cfg.expressShippingCharge ?? 130)}
                onChange={(e) => setCfg({ ...cfg, expressShippingCharge: Number(e.target.value) })}
                className="mt-1 w-full rounded-md border border-[#D8C7FA] px-3 py-2 font-mono"
              />
            </div>
            <div>
              <label className="font-semibold">Cash on Delivery Fee (₹)</label>
              <input
                type="number"
                value={Number(cfg.codFee ?? 40)}
                onChange={(e) => setCfg({ ...cfg, codFee: Number(e.target.value) })}
                className="mt-1 w-full rounded-md border border-[#D8C7FA] px-3 py-2 font-mono"
              />
            </div>
            <div>
              <label className="font-semibold">COD Max Order Limit (₹)</label>
              <input
                type="number"
                value={Number(cfg.codMaxLimit ?? 5000)}
                onChange={(e) => setCfg({ ...cfg, codMaxLimit: Number(e.target.value) })}
                className="mt-1 w-full rounded-md border border-[#D8C7FA] px-3 py-2 font-mono"
              />
            </div>
            <div>
              <label className="font-semibold">Gift Wrap Fee (₹)</label>
              <input
                type="number"
                value={Number(cfg.giftWrapFee ?? 49)}
                onChange={(e) => setCfg({ ...cfg, giftWrapFee: Number(e.target.value) })}
                className="mt-1 w-full rounded-md border border-[#D8C7FA] px-3 py-2 font-mono"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="font-semibold">Blocked COD Pincodes (comma separated)</label>
              <input
                value={
                  Array.isArray(cfg.blockedCodPincodes)
                    ? (cfg.blockedCodPincodes as string[]).join(', ')
                    : '999001, 799001'
                }
                onChange={(e) =>
                  setCfg({
                    ...cfg,
                    blockedCodPincodes: e.target.value
                      .split(',')
                      .map((x) => x.trim())
                      .filter(Boolean),
                  })
                }
                className="mt-1 w-full rounded-md border border-[#D8C7FA] px-3 py-2 font-mono"
              />
            </div>
          </div>
        </FormSection>

        <FormSection title="Store Legal, GST & Operations">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="font-semibold">Store Support Email</label>
              <input
                value={String(cfg.supportEmail ?? 'namaste@ranaaachar.in')}
                onChange={(e) => setCfg({ ...cfg, supportEmail: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#D8C7FA] px-3 py-2"
              />
            </div>
            <div>
              <label className="font-semibold">Support Phone / WhatsApp</label>
              <input
                value={String(cfg.supportPhone ?? '+91 98290 44112')}
                onChange={(e) => setCfg({ ...cfg, supportPhone: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#D8C7FA] px-3 py-2 font-mono"
              />
            </div>
            <div>
              <label className="font-semibold">FSSAI License No.</label>
              <input
                value={String(cfg.fssaiNumber ?? '12224027000814')}
                onChange={(e) => setCfg({ ...cfg, fssaiNumber: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#D8C7FA] px-3 py-2 font-mono"
              />
            </div>
            <div>
              <label className="font-semibold">Invoice Prefix</label>
              <input
                value={String(cfg.invoicePrefix ?? 'RA-INV')}
                onChange={(e) => setCfg({ ...cfg, invoicePrefix: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#D8C7FA] px-3 py-2 font-mono"
              />
            </div>
            <div className="sm:col-span-2 flex flex-wrap gap-4 pt-2">
              <label className="flex items-center gap-2 font-semibold">
                <input
                  type="checkbox"
                  checked={cfg.gstInclusive !== false}
                  onChange={(e) => setCfg({ ...cfg, gstInclusive: e.target.checked })}
                />
                <span>Prices are GST-Inclusive</span>
              </label>
              <label className="flex items-center gap-2 font-semibold text-rose-700">
                <input
                  type="checkbox"
                  checked={Boolean(cfg.maintenanceMode)}
                  onChange={(e) => setCfg({ ...cfg, maintenanceMode: e.target.checked })}
                />
                <span>Maintenance Mode (Pause Storefront)</span>
              </label>
            </div>
          </div>
        </FormSection>
      </div>

      {/* Pincode Zones Table */}
      <FormSection
        title="Pincode Delivery & COD Zones"
        actions={
          <button
            type="button"
            onClick={() => setCsvOpen((v) => !v)}
            className="inline-flex items-center gap-1 rounded-md border border-[#D8C7FA] bg-[#FAF9F6] px-3 py-1.5 text-xs font-semibold"
          >
            <Upload className="h-3.5 w-3.5" /> Import CSV
          </button>
        }
      >
        {csvOpen && (
          <div className="mb-4 rounded-lg border border-[#D8C7FA] bg-[#FAF9F6] p-3 space-y-2 text-xs">
            <textarea
              rows={4}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              className="w-full rounded border border-[#D8C7FA] bg-white p-2 font-mono text-[11px]"
            />
            <button
              type="button"
              onClick={() => void importZonesCsv()}
              className="rounded bg-[#0B0A0F] px-3 py-1.5 font-semibold text-white"
            >
              Upload Pincode Zones
            </button>
          </div>
        )}

        <form onSubmit={addOrUpdateZone} className="mb-4 grid gap-2 sm:grid-cols-6 text-xs">
          <input
            required
            placeholder="Prefix (302)"
            value={newZone.pincodePrefix}
            onChange={(e) => setNewZone({ ...newZone, pincodePrefix: e.target.value })}
            className="rounded border border-[#D8C7FA] px-2.5 py-1.5 font-mono"
          />
          <input
            required
            placeholder="City"
            value={newZone.city}
            onChange={(e) => setNewZone({ ...newZone, city: e.target.value })}
            className="rounded border border-[#D8C7FA] px-2.5 py-1.5"
          />
          <input
            required
            placeholder="State"
            value={newZone.state}
            onChange={(e) => setNewZone({ ...newZone, state: e.target.value })}
            className="rounded border border-[#D8C7FA] px-2.5 py-1.5"
          />
          <input
            required
            placeholder="Region Name"
            value={newZone.regionName}
            onChange={(e) => setNewZone({ ...newZone, regionName: e.target.value })}
            className="rounded border border-[#D8C7FA] px-2.5 py-1.5"
          />
          <input
            type="number"
            min={1}
            placeholder="Days"
            value={newZone.deliveryDays}
            onChange={(e) => setNewZone({ ...newZone, deliveryDays: Number(e.target.value) })}
            className="rounded border border-[#D8C7FA] px-2.5 py-1.5 font-mono"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1 rounded bg-[#0B0A0F] px-3 py-1.5 font-semibold text-white"
          >
            <Plus className="h-3.5 w-3.5" /> Upsert Zone
          </button>
        </form>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#D8C7FA] text-[11px] uppercase text-[#6D6482]">
                <th className="py-2 pr-3">Prefix</th>
                <th className="py-2 pr-3">City / State</th>
                <th className="py-2 pr-3">ETA</th>
                <th className="py-2 pr-3">Std / Exp</th>
                <th className="py-2 pr-3">Serviceable</th>
                <th className="py-2">COD</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFECE6]">
              {rates.map((r) => (
                <tr key={r.id}>
                  <td className="py-2 pr-3 font-mono font-bold">{r.pincodePrefix}</td>
                  <td className="py-2 pr-3">
                    {r.city}, {r.state} ({r.regionName})
                  </td>
                  <td className="py-2 pr-3 font-mono">{r.deliveryDays}d</td>
                  <td className="py-2 pr-3 font-mono">
                    ₹{r.standardRate} / ₹{r.expressRate}
                  </td>
                  <td className="py-2 pr-3">
                    <button
                      type="button"
                      onClick={() => void toggleZoneFlag(r, 'serviceable')}
                      className={`rounded px-2 py-0.5 font-semibold ${
                        r.serviceable ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                      }`}
                    >
                      {r.serviceable ? 'Yes' : 'Blocked'}
                    </button>
                  </td>
                  <td className="py-2">
                    <button
                      type="button"
                      onClick={() => void toggleZoneFlag(r, 'codAvailable')}
                      className={`rounded px-2 py-0.5 font-semibold ${
                        r.codAvailable ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800'
                      }`}
                    >
                      {r.codAvailable ? 'COD On' : 'Prepaid Only'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </FormSection>

      <ReauthModal
        open={reauthOpen}
        title="Verify Password to Update Store Settings"
        actionLabel="Save Settings"
        loading={saving}
        error={reauthErr}
        onConfirm={(pw) => void handleSaveSettings(pw)}
        onClose={() => setReauthOpen(false)}
      />
    </div>
  );
};
