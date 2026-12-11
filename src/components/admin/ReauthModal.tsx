import React, { useState } from 'react';
import { Lock, X } from 'lucide-react';

interface ReauthModalProps {
  open: boolean;
  title?: string;
  description?: string;
  actionLabel?: string;
  loading?: boolean;
  error?: string | null;
  onConfirm: (password: string) => void;
  onClose: () => void;
}

export const ReauthModal: React.FC<ReauthModalProps> = ({
  open,
  title = 'Confirm Your Password',
  description = 'For store security, re-enter your admin account password before executing this sensitive action.',
  actionLabel = 'Verify & Continue',
  loading = false,
  error = null,
  onConfirm,
  onClose,
}) => {
  const [password, setPassword] = useState('');
  if (!open) return null;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!password) return;
    onConfirm(password);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reauth-dialog-title"
    >
      <form
        onSubmit={submit}
        className="w-full max-w-md rounded-xl border border-[#D8C7FA] bg-[#FAF9F6] p-6 shadow-xl space-y-4"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="rounded-lg bg-[#0B0A0F] p-2 text-[#B896FA]">
              <Lock className="h-4 w-4" />
            </div>
            <h3 id="reauth-dialog-title" className="font-serif text-lg font-bold text-[#0B0A0F]">
              {title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close password verification"
            className="rounded p-1 text-[#4A435C] hover:bg-[#F4F1EB]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="text-xs leading-relaxed text-[#4A435C]">{description}</p>

        <div>
          <label htmlFor="reauth-pw-input" className="block text-xs font-semibold text-[#0B0A0F]">
            Account Password
          </label>
          <input
            id="reauth-pw-input"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            autoFocus
            placeholder="Enter your password"
            className="mt-1 w-full rounded-md border border-[#D8C7FA] bg-white px-3 py-2 text-sm focus:border-[#6C42B8] focus:outline-none"
          />
          {error && <p className="mt-1.5 text-xs font-medium text-[#6C42B8]">{error}</p>}
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="rounded-md border border-[#D8C7FA] bg-white px-4 py-2 text-xs font-semibold text-[#0B0A0F]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={loading || !password}
            className="rounded-md bg-[#6C42B8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#55309A] disabled:opacity-50"
          >
            {loading ? 'Verifying...' : actionLabel}
          </button>
        </div>
      </form>
    </div>
  );
};
