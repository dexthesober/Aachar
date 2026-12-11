import React, { useEffect } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { siteConfig } from '../config/site';
import { applyDocumentSeo } from '../lib/seo';

interface ServerErrorPageProps {
  onNavigate: (path: string) => void;
}

export const ServerErrorPage: React.FC<ServerErrorPageProps> = ({ onNavigate }) => {
  useEffect(() => {
    return applyDocumentSeo({
      title: '500 · Pantry Service Unavailable | Rana Aachar',
      description: 'An unexpected server error occurred. Please retry or contact Rana Aachar support.',
      canonicalUrl: `${siteConfig.url}/500`,
      robots: 'noindex, nofollow',
    });
  }, []);

  return (
    <div className="mx-auto max-w-2xl px-4 py-16 text-center sm:px-6">
      <div className="rounded-2xl border border-[#D8C7FA] bg-white p-8 shadow-xs sm:p-10">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#6C42B8]/10 text-[#6C42B8]">
          <AlertTriangle className="h-6 w-6" aria-hidden="true" />
        </div>
        <p className="mt-4 font-mono text-xs font-semibold uppercase tracking-wider text-[#6C42B8]">
          500 · Kitchen System Interruption
        </p>
        <h1 className="mt-2 font-serif text-3xl font-bold text-[#0B0A0F]">
          Something Unexpected Happened
        </h1>
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[#4A435C]">
          Our Jaipur pantry servers hit a temporary snag. No cart items or order records were lost.
          Please retry or reach out to our customer desk.
        </p>

        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex h-11 items-center gap-2 rounded-md bg-[#6C42B8] px-5 text-sm font-semibold text-[#FAF9F6] hover:bg-[#55309A]"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>Retry Page</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="inline-flex h-11 items-center rounded-md border border-[#D8C7FA] bg-white px-5 text-sm font-semibold text-[#0B0A0F] hover:bg-[#F4F1EB]"
          >
            Return Home
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/contact')}
            className="inline-flex h-11 items-center rounded-md border border-[#D8C7FA] bg-[#FAF9F6] px-5 text-sm font-semibold text-[#4A435C] hover:text-[#0B0A0F]"
          >
            Contact Support
          </button>
        </div>
      </div>
    </div>
  );
};

export default ServerErrorPage;
