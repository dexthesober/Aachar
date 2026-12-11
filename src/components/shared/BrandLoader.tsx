import React from 'react';

export const BrandLoader: React.FC<{ label?: string }> = ({
  label = 'Warming up the Jaipur pickle pantry...',
}) => (
  <div
    role="status"
    aria-live="polite"
    className="flex min-h-[45vh] flex-col items-center justify-center px-4 py-16 text-center"
  >
    <div className="relative flex h-12 w-12 items-center justify-center rounded-full border-2 border-[#D8C7FA] bg-[#F4F1EB]">
      <div className="h-6 w-6 animate-spin rounded-full border-2 border-[#6C42B8] border-t-transparent" />
    </div>
    <p className="mt-4 font-serif text-base font-semibold text-[#0B0A0F]">Rana Aachar</p>
    <p className="mt-1 text-xs text-[#4A435C]">{label}</p>
  </div>
);
