import React from 'react';
import { ShieldCheck, Sparkles } from 'lucide-react';
import { siteConfig } from '../../config/site';

interface AuthCardProps {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  errorSummary?: string | null;
  children: React.ReactNode;
}

export const AuthCard: React.FC<AuthCardProps> = ({
  eyebrow = 'Rana Aachar Pantry',
  title,
  subtitle,
  errorSummary,
  children,
}) => {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:py-12">
      <div className="grid overflow-hidden rounded-2xl border border-[#D8C7FA] bg-white shadow-sm lg:grid-cols-12">
        {/* Heritage Visual Split Panel */}
        <aside className="relative hidden flex-col justify-between bg-[#0B0A0F] p-8 text-[#FAF9F6] lg:col-span-5 lg:flex">
          <img
            src="/src/assets/images/story_sun_curing_1796205210420.jpg"
            alt="Sun-cured Rana Aachar jars in Jaipur courtyard"
            className="absolute inset-0 h-full w-full object-cover opacity-35"
          />
          <div className="relative z-10 space-y-3">
            <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-widest text-[#B896FA]">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Jaipur Heritage Kitchen
            </span>
            <h2 className="font-serif text-3xl font-bold leading-snug text-[#FAF9F6]">
              Ghar Jaisa Swaad, Jarred the Traditional Way.
            </h2>
            <p className="text-sm leading-relaxed text-[#D8C7FA]">
              Small-batch pickles sun-cured in glazed barnis with cold-pressed mustard oil, whole
              spices, and zero synthetic preservatives.
            </p>
          </div>

          <div className="relative z-10 space-y-4 border-t border-white/15 pt-5">
            <blockquote className="text-xs italic leading-relaxed text-[#FAF9F6]/90">
              “Opening a jar of Rana Kacchi Kairi feels exactly like my grandmother’s terrace
              table in Jaipur.”
              <footer className="mt-1.5 font-semibold not-italic text-[#B896FA]">
                — Meera Shekhawat, Bengaluru
              </footer>
            </blockquote>
            <div className="flex items-center gap-2 text-[11px] text-[#B5A4DE]">
              <ShieldCheck className="h-4 w-4 text-[#B896FA]" aria-hidden="true" />
              <span>FSSAI {siteConfig.fssaiNumber} · 100% Vegetarian Kitchen</span>
            </div>
          </div>
        </aside>

        {/* Form Content Column */}
        <div className="p-6 sm:p-8 lg:col-span-7 lg:p-10">
          <div className="mx-auto max-w-md space-y-5">
            <div>
              <p className="font-mono text-xs font-semibold uppercase tracking-wider text-[#6C42B8]">
                {eyebrow}
              </p>
              <h1 className="mt-1 font-serif text-2xl font-bold text-[#0B0A0F] sm:text-3xl">
                {title}
              </h1>
              {subtitle && <p className="mt-1.5 text-sm text-[#4A435C]">{subtitle}</p>}
            </div>

            {errorSummary && (
              <div
                role="alert"
                aria-live="assertive"
                className="rounded-lg border border-[#6C42B8]/40 bg-[#6C42B8]/10 px-4 py-3 text-xs font-medium text-[#4C2889]"
              >
                {errorSummary}
              </div>
            )}

            {children}
          </div>
        </div>
      </div>
    </div>
  );
};
