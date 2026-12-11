import React from 'react';
import { CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { useStore } from '../store/useStore';

export const ToastContainer: React.FC = () => {
  const { toasts, dismissToast } = useStore();

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-3 top-24 z-[60] flex flex-col gap-2 sm:inset-x-auto sm:right-4 sm:top-24 sm:w-full sm:max-w-sm"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`pointer-events-auto flex items-start gap-2.5 rounded-xl border px-4 py-3 text-xs font-medium shadow-xl backdrop-blur-xl ${
            toast.tone === 'error'
              ? 'border-rose-300 bg-rose-50/95 text-rose-900'
              : toast.tone === 'success'
              ? 'border-[#6C42B8]/35 bg-[#EFE8FF]/95 text-[#3B1F73]'
              : 'border-[#D8C7FA]/85 bg-white/95 text-[#0B0A0F]'
          }`}
        >
          {toast.tone === 'error' ? (
            <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
          ) : toast.tone === 'success' ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <Info className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <span className="min-w-0 flex-1 break-words leading-snug">{toast.message}</span>
          <button
            type="button"
            onClick={() => dismissToast(toast.id)}
            aria-label="Dismiss notification"
            className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded opacity-70 transition-opacity hover:bg-black/5 hover:opacity-100"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
};
