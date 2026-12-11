import React, { useEffect } from 'react';
import { Clock, MessageCircle, ShieldCheck } from 'lucide-react';
import { siteConfig } from '../config/site';
import { applyDocumentSeo } from '../lib/seo';

interface MaintenancePageProps {
  onNavigate?: (path: string) => void;
}

export const MaintenancePage: React.FC<MaintenancePageProps> = ({ onNavigate }) => {
  useEffect(() => {
    return applyDocumentSeo({
      title: 'Scheduled Pantry Maintenance | Rana Aachar',
      description:
        'Rana Aachar storefront is undergoing scheduled seasonal inventory maintenance. Reach us on WhatsApp for urgent orders.',
      canonicalUrl: `${siteConfig.url}/maintenance`,
      robots: 'noindex, nofollow',
    });
  }, []);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#FAF9F6] px-6 py-16 text-center text-[#0B0A0F]">
      <div className="w-full max-w-lg rounded-2xl border border-[#D8C7FA] bg-white p-8 shadow-sm sm:p-10">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#B896FA]/15 text-[#6C42B8]">
          <Clock className="h-6 w-6" aria-hidden="true" />
        </div>
        <p className="mt-4 font-mono text-xs font-semibold uppercase tracking-widest text-[#6C42B8]">
          Jaipur Heritage Kitchen · Pantry Refresh
        </p>
        <h1 className="mt-2 font-serif text-3xl font-bold text-[#0B0A0F]">
          Resting the Barnis for a Brief Maintenance
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-[#4A435C]">
          Our kitchen team is updating seasonal batch stocks and testing storefront systems so
          your next pickle order packs smoothly. We will be back online shortly.
        </p>

        <div className="mt-6 rounded-xl border border-[#D8C7FA] bg-[#FAF9F6] p-4 text-xs text-[#252130]">
          <p className="flex items-center justify-center gap-1.5 font-semibold text-[#0B0A0F]">
            <ShieldCheck className="h-4 w-4 text-[#6C42B8]" aria-hidden="true" />
            <span>Already placed an order?</span>
          </p>
          <p className="mt-1 text-[#4A435C]">
            Existing shipments are dispatching normally from Jaipur. Reach us on WhatsApp or email{' '}
            <a
              href={`mailto:${siteConfig.supportEmail}`}
              className="font-semibold text-[#6C42B8] underline"
            >
              {siteConfig.supportEmail}
            </a>{' '}
            for live AWB tracking.
          </p>
        </div>

        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <a
            href={siteConfig.whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-11 items-center gap-2 rounded-md bg-[#3E5C3A] px-5 text-sm font-semibold text-white hover:bg-[#314A2E]"
          >
            <MessageCircle className="h-4 w-4" aria-hidden="true" />
            <span>WhatsApp {siteConfig.phone}</span>
          </a>
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('/login?callbackUrl=%2Fadmin')}
              className="inline-flex h-11 items-center rounded-md border border-[#D8C7FA] bg-white px-4 text-xs font-semibold text-[#4A435C] hover:bg-[#F4F1EB]"
            >
              Admin Console Sign In
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default MaintenancePage;
