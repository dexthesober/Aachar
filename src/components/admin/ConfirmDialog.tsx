import React, { useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'primary';
  requireReason?: boolean;
  reasonPlaceholder?: string;
  loading?: boolean;
  onConfirm: (reason?: string) => void;
  onClose: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'primary',
  requireReason = false,
  reasonPlaceholder = 'Enter reason / note...',
  loading = false,
  onConfirm,
  onClose,
}) => {
  const [reason, setReason] = useState('');
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
    >
      <div className="w-full max-w-md rounded-xl border border-[#D8C7FA] bg-[#FAF9F6] p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div
              className={`rounded-lg p-2 ${
                tone === 'danger' ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-800'
              }`}
            >
              <AlertTriangle className="h-4 w-4" />
            </div>
            <h3 id="confirm-dialog-title" className="font-serif text-lg font-bold text-[#0B0A0F]">
              {title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close confirmation"
            className="rounded p-1 text-[#4A435C] hover:bg-[#F4F1EB]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-[#4A435C]">{message}</p>

        {requireReason && (
          <div className="mt-4">
            <label className="block text-xs font-semibold text-[#0B0A0F]">
              Reason / Audit Note
            </label>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={reasonPlaceholder}
              className="mt-1 w-full rounded-md border border-[#D8C7FA] bg-white px-3 py-2 text-sm focus:border-[#6C42B8] focus:outline-none"
            />
          </div>
        )}

        <div className="mt-6 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="rounded-md border border-[#D8C7FA] bg-white px-4 py-2 text-xs font-semibold text-[#0B0A0F] hover:bg-[#F4F1EB]"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={loading || (requireReason && reason.trim().length < 2)}
            onClick={() => onConfirm(reason.trim() || undefined)}
            className={`rounded-md px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 ${
              tone === 'danger'
                ? 'bg-[#6C42B8] hover:bg-[#55309A]'
                : 'bg-[#0B0A0F] hover:bg-[#272335]'
            }`}
          >
            {loading ? 'Processing...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
