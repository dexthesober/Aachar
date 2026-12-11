import React from 'react';

const STATUS_STYLES: Record<string, string> = {
  // Orders
  placed: 'bg-sky-50 text-sky-800 border-sky-200',
  confirmed: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  packed: 'bg-amber-50 text-amber-800 border-amber-200',
  shipped: 'bg-violet-50 text-violet-800 border-violet-200',
  out_for_delivery: 'bg-teal-50 text-teal-800 border-teal-200',
  delivered: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  cancelled: 'bg-rose-50 text-rose-800 border-rose-200',
  return_requested: 'bg-orange-50 text-orange-800 border-orange-200',
  returned: 'bg-stone-100 text-stone-700 border-stone-300',
  refunded: 'bg-purple-50 text-purple-800 border-purple-200',
  pending_payment: 'bg-yellow-50 text-yellow-800 border-yellow-200',

  // Payments
  paid: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  cod_collected: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  cod_pending: 'bg-amber-50 text-amber-800 border-amber-200',
  partially_refunded: 'bg-purple-50 text-purple-800 border-purple-200',
  failed: 'bg-rose-50 text-rose-800 border-rose-200',
  pending: 'bg-amber-50 text-amber-800 border-amber-200',

  // Moderation / Entities
  approved: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  published: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  active: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  draft: 'bg-stone-100 text-stone-700 border-stone-300',
  scheduled: 'bg-sky-50 text-sky-800 border-sky-200',
  rejected: 'bg-rose-50 text-rose-800 border-rose-200',
  blocked: 'bg-rose-50 text-rose-800 border-rose-200',
  new: 'bg-amber-50 text-amber-800 border-amber-200',
  contacted: 'bg-sky-50 text-sky-800 border-sky-200',
  closed: 'bg-stone-100 text-stone-700 border-stone-300',
  requested: 'bg-orange-50 text-orange-800 border-orange-200',
  reviewing: 'bg-sky-50 text-sky-800 border-sky-200',
  resolved: 'bg-emerald-50 text-emerald-800 border-emerald-200',
};

interface StatusBadgeProps {
  status: string;
  label?: string;
  className?: string;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status, label, className = '' }) => {
  const key = (status || 'pending').toLowerCase();
  const style = STATUS_STYLES[key] || 'bg-[#F4F1EB] text-[#4A435C] border-[#D8C7FA]';
  const text = label || key.replace(/_/g, ' ');
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold capitalize tracking-wide ${style} ${className}`}
    >
      {text}
    </span>
  );
};
