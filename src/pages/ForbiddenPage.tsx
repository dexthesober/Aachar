import React from 'react';
import { ShieldAlert } from 'lucide-react';

interface ForbiddenPageProps {
  onNavigate: (path: string) => void;
}

export const ForbiddenPage: React.FC<ForbiddenPageProps> = ({ onNavigate }) => {
  return (
    <div className="mx-auto max-w-lg px-4 py-16 text-center">
      <div className="rounded-2xl border border-[#D8C7FA] bg-white p-8 sm:p-10 space-y-4">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#6C42B8]/10 text-[#6C42B8]">
          <ShieldAlert className="h-7 w-7" aria-hidden="true" />
        </div>
        <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[#6C42B8]">
          403 · Access Restricted
        </p>
        <h1 className="font-serif text-3xl font-bold text-[#0B0A0F]">
          Permission Denied
        </h1>
        <p className="text-sm text-[#4A435C]">
          This area requires Jaipur Kitchen staff or administrator privileges. If you need help
          with an order, return to your customer pantry account.
        </p>
        <div className="flex flex-wrap justify-center gap-3 pt-3">
          <button
            type="button"
            onClick={() => onNavigate('/account')}
            className="h-11 rounded-md bg-[#0B0A0F] px-6 text-sm font-semibold text-[#FAF9F6] hover:bg-[#272335]"
          >
            Go to My Account
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="h-11 rounded-md border border-[#D8C7FA] bg-[#FAF9F6] px-5 text-sm font-semibold text-[#0B0A0F] hover:bg-[#F4F1EB]"
          >
            Back to Home
          </button>
        </div>
      </div>
    </div>
  );
};
