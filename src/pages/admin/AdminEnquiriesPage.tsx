import React, { useCallback, useEffect, useState } from 'react';
import { Download, Mail, Send, X } from 'lucide-react';
import { PageHeader } from '../../components/admin/PageHeader';
import { StatusBadge } from '../../components/admin/StatusBadge';
import { buildAuthHeaders, useStore } from '../../store/useStore';

interface EnquiryRow {
  id: number;
  type: 'contact' | 'wholesale' | 'newsletter';
  name: string;
  email: string;
  phone: string | null;
  company: string | null;
  quantityKg: string | null;
  message: string;
  status: 'new' | 'contacted' | 'closed';
  assignedTo: string;
  internalNotes: string | null;
  replyMessage: string | null;
  repliedAt: string | null;
  createdAt: string;
}

export const AdminEnquiriesPage: React.FC = () => {
  const { sessionToken, pushToast } = useStore();
  const [enquiries, setEnquiries] = useState<EnquiryRow[]>([]);
  const [typeFilter, setTypeFilter] = useState('all');
  const [loading, setLoading] = useState(true);

  const [active, setActive] = useState<EnquiryRow | null>(null);
  const [status, setStatus] = useState<'new' | 'contacted' | 'closed'>('contacted');
  const [assignedTo, setAssignedTo] = useState('');
  const [internalNotes, setInternalNotes] = useState('');
  const [replyMessage, setReplyMessage] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/enquiries', {
        credentials: 'include',
        headers: buildAuthHeaders(sessionToken),
      });
      const d = await res.json().catch(() => ({}));
      if (res.ok) setEnquiries(d.enquiries ?? []);
    } finally {
      setLoading(false);
    }
  }, [sessionToken]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = enquiries.filter((e) => typeFilter === 'all' || e.type === typeFilter);

  const openModal = (enq: EnquiryRow) => {
    setActive(enq);
    setStatus(enq.status);
    setAssignedTo(enq.assignedTo || 'Unassigned');
    setInternalNotes(enq.internalNotes || '');
    setReplyMessage('');
  };

  const saveEnquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!active) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/enquiries/${active.id}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: buildAuthHeaders(sessionToken, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          status,
          assignedTo,
          internalNotes,
          ...(replyMessage.trim() ? { replyMessage: replyMessage.trim() } : {}),
        }),
      });
      if (res.ok) {
        pushToast(
          replyMessage.trim() ? `Reply emailed to ${active.email}` : 'Enquiry updated.',
          'success'
        );
        setActive(null);
        void load();
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Enquiries & Wholesale Leads"
        subtitle="Assign B2B bulk leads, track contact status, and dispatch direct kitchen email replies."
        actions={
          <a
            href="/api/admin/enquiries?format=csv"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8C7FA] bg-white px-3.5 py-2 text-xs font-semibold text-[#0B0A0F]"
          >
            <Download className="h-3.5 w-3.5" /> Export CSV
          </a>
        }
      />

      <div className="flex flex-wrap gap-2">
        {['all', 'wholesale', 'contact', 'newsletter'].map((tp) => (
          <button
            key={tp}
            type="button"
            onClick={() => setTypeFilter(tp)}
            className={`rounded-md border px-3.5 py-1.5 text-xs font-semibold capitalize ${
              typeFilter === tp
                ? 'border-[#6C42B8] bg-[#6C42B8] text-white'
                : 'border-[#D8C7FA] bg-white text-[#4A435C]'
            }`}
          >
            {tp}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="h-48 animate-pulse rounded-xl border border-[#D8C7FA] bg-white" />
      ) : (
        <div className="space-y-3">
          {filtered.map((enq) => (
            <div
              key={enq.id}
              className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-[#D8C7FA] bg-white p-4 text-xs"
            >
              <div className="space-y-1 max-w-2xl">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded bg-[#F4F1EB] px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-[#0B0A0F]">
                    {enq.type}
                  </span>
                  <StatusBadge status={enq.status} />
                  <span className="text-[#6D6482]">
                    Assignee: <strong>{enq.assignedTo}</strong>
                  </span>
                </div>
                <p className="text-sm font-bold text-[#0B0A0F]">
                  {enq.name} {enq.company ? `(${enq.company})` : ''}{' '}
                  {enq.quantityKg ? `· ${enq.quantityKg} Kg` : ''}
                </p>
                <p className="text-[#4A435C]">
                  {enq.email} {enq.phone ? `· ${enq.phone}` : ''}
                </p>
                <p className="mt-1 text-[#0B0A0F]">{enq.message}</p>
                {enq.replyMessage && (
                  <p className="rounded bg-emerald-50 px-2.5 py-1.5 text-emerald-900">
                    <strong>Sent Reply:</strong> {enq.replyMessage}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => openModal(enq)}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#0B0A0F] px-3.5 py-2 font-semibold text-white"
              >
                <Mail className="h-3.5 w-3.5" /> Manage / Reply
              </button>
            </div>
          ))}
        </div>
      )}

      {active && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={saveEnquiry}
            className="w-full max-w-lg rounded-xl border border-[#D8C7FA] bg-[#FAF9F6] p-6 shadow-xl space-y-4 text-xs"
          >
            <div className="flex items-center justify-between border-b border-[#D8C7FA] pb-3">
              <h3 className="font-serif text-lg font-bold">
                Enquiry from {active.name}
              </h3>
              <button type="button" onClick={() => setActive(null)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-semibold">Status</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as typeof status)}
                  className="mt-1 w-full rounded-md border border-[#D8C7FA] bg-white px-3 py-2"
                >
                  <option value="new">New</option>
                  <option value="contacted">Contacted</option>
                  <option value="closed">Closed</option>
                </select>
              </div>
              <div>
                <label className="font-semibold">Assigned Staff</label>
                <input
                  value={assignedTo}
                  onChange={(e) => setAssignedTo(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[#D8C7FA] bg-white px-3 py-2"
                />
              </div>
            </div>
            <div>
              <label className="font-semibold">Internal Staff Note</label>
              <textarea
                rows={2}
                value={internalNotes}
                onChange={(e) => setInternalNotes(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#D8C7FA] bg-white p-2.5"
              />
            </div>
            <div>
              <label className="font-semibold">Send Email Reply to {active.email} (optional)</label>
              <textarea
                rows={3}
                value={replyMessage}
                onChange={(e) => setReplyMessage(e.target.value)}
                placeholder="Type your response to email directly..."
                className="mt-1 w-full rounded-md border border-[#D8C7FA] bg-white p-2.5"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setActive(null)}
                className="rounded-md border border-[#D8C7FA] bg-white px-4 py-2 font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#6C42B8] px-4 py-2 font-semibold text-white"
              >
                <Send className="h-3.5 w-3.5" />
                <span>{saving ? 'Saving...' : replyMessage.trim() ? 'Send Reply & Save' : 'Update Enquiry'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
