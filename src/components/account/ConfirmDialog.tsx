import React, { useEffect } from 'react';
import { AlertTriangle, X } from 'lucide-react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'neutral';
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  children?: React.ReactNode;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'danger',
  loading = false,
  onConfirm,
  onCancel,
  children,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loading) {
        onCancel();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, loading, onCancel]);

  if (!open) return null;

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      aria-describedby="confirm-dialog-desc"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
    >
      <div className="w-full max-w-md rounded-xl border border-[#D8C7FA] bg-[#FAF9F6] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div
              className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                tone === 'danger'
                  ? 'bg-[#6C42B8]/12 text-[#6C42B8]'
                  : 'bg-[#F4F1EB] text-[#0B0A0F]'
              }`}
            >
              <AlertTriangle className="h-4.5 w-4.5" aria-hidden="true" />
            </div>
            <div>
              <h2 id="confirm-dialog-title" className="font-serif text-lg font-bold text-[#0B0A0F]">
                {title}
              </h2>
              <p id="confirm-dialog-desc" className="mt-1 text-sm text-[#4A435C]">
                {description}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={onCancel}
            aria-label="Close confirmation dialog"
            className="rounded p-1 text-[#4A435C] hover:bg-[#F4F1EB] hover:text-[#0B0A0F]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {children && <div className="mt-4">{children}</div>}

        <div className="mt-6 flex flex-wrap justify-end gap-2.5">
          <button
            type="button"
            disabled={loading}
            onClick={onCancel}
            className="h-10 rounded-md border border-[#D8C7FA] bg-white px-4 text-xs font-semibold text-[#0B0A0F] hover:bg-[#F4F1EB]"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={onConfirm}
            className={`h-10 rounded-md px-4 text-xs font-semibold text-[#FAF9F6] disabled:opacity-60 ${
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
