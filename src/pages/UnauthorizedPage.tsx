import React from 'react';
import { LockKeyhole } from 'lucide-react';
import { validateCallbackUrl } from '../lib/auth/redirect';

interface UnauthorizedPageProps {
  callbackUrl?: string;
  onNavigate: (path: string) => void;
}

export const UnauthorizedPage: React.FC<UnauthorizedPageProps> = ({
  callbackUrl = '/account',
  onNavigate,
}) => {
  const safeNext = validateCallbackUrl(callbackUrl, '/account');

  return (
    <div className="mx-auto max-w-lg px-4 py-16 text-center">
      <div className="rounded-2xl border border-[#D8C7FA] bg-white p-8 sm:p-10 space-y-4">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#6C42B8]/10 text-[#6C42B8]">
          <LockKeyhole className="h-7 w-7" aria-hidden="true" />
        </div>
        <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[#6C42B8]">
          401 · Sign In Required
        </p>
        <h1 className="font-serif text-3xl font-bold text-[#0B0A0F]">
          Please Sign In To Continue
        </h1>
        <p className="text-sm text-[#4A435C]">
          Your pantry dashboard, saved addresses, and order history are private to your Rana
          Aachar account.
        </p>
        <div className="flex flex-wrap justify-center gap-3 pt-3">
          <button
            type="button"
            onClick={() => onNavigate(`/login?callbackUrl=${encodeURIComponent(safeNext)}`)}
            className="h-11 rounded-md bg-[#6C42B8] px-6 text-sm font-semibold text-[#FAF9F6] hover:bg-[#55309A]"
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/shop')}
            className="h-11 rounded-md border border-[#D8C7FA] bg-[#FAF9F6] px-5 text-sm font-semibold text-[#0B0A0F] hover:bg-[#F4F1EB]"
          >
            Browse Pickles
          </button>
        </div>
      </div>
    </div>
  );
};
