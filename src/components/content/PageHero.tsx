import React from 'react';
import { ChevronRight } from 'lucide-react';

export interface BreadcrumbCrumb {
  label: string;
  href?: string;
}

interface PageHeroProps {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  metaLine?: string;
  breadcrumbs?: BreadcrumbCrumb[];
  onNavigate?: (path: string) => void;
  imageUrl?: string;
  imageAlt?: string;
  children?: React.ReactNode;
}

export const PageHero: React.FC<PageHeroProps> = ({
  eyebrow,
  title,
  subtitle,
  metaLine,
  breadcrumbs,
  onNavigate,
  imageUrl,
  imageAlt,
  children,
}) => {
  return (
    <section className="border-b border-[#D8C7FA] bg-[#F4F1EB]/70">
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8 lg:py-12">
        {breadcrumbs && breadcrumbs.length > 0 && (
          <nav aria-label="Breadcrumb" className="mb-4 flex flex-wrap items-center gap-1.5 text-xs text-[#4A435C]">
            {breadcrumbs.map((crumb, idx) => {
              const isLast = idx === breadcrumbs.length - 1;
              return (
                <React.Fragment key={`${crumb.label}-${idx}`}>
                  {crumb.href && !isLast ? (
                    <a
                      href={crumb.href}
                      onClick={(e) => {
                        if (onNavigate) {
                          e.preventDefault();
                          onNavigate(crumb.href!);
                        }
                      }}
                      className="font-medium hover:text-[#6C42B8]"
                    >
                      {crumb.label}
                    </a>
                  ) : (
                    <span className={isLast ? 'font-semibold text-[#0B0A0F]' : ''}>
                      {crumb.label}
                    </span>
                  )}
                  {!isLast && <ChevronRight className="h-3.5 w-3.5 text-[#6D6482]" aria-hidden="true" />}
                </React.Fragment>
              );
            })}
          </nav>
        )}

        <div className={imageUrl ? 'grid items-center gap-8 lg:grid-cols-12' : 'max-w-3xl'}>
          <div className={imageUrl ? 'space-y-4 lg:col-span-7' : 'space-y-4'}>
            {eyebrow && (
              <p className="font-mono text-xs font-semibold uppercase tracking-[0.16em] text-[#6C42B8]">
                {eyebrow}
              </p>
            )}
            <h1 className="font-serif text-3xl font-bold tracking-tight text-[#0B0A0F] sm:text-4xl lg:text-[42px] lg:leading-[1.15]">
              {title}
            </h1>
            {subtitle && (
              <p className="text-base leading-relaxed text-[#4A435C] sm:text-lg">
                {subtitle}
              </p>
            )}
            {metaLine && (
              <p className="font-mono text-xs text-[#4A435C]">{metaLine}</p>
            )}
            {children}
          </div>

          {imageUrl && (
            <div className="overflow-hidden rounded-xl border border-[#D8C7FA] bg-white lg:col-span-5">
              <img
                src={imageUrl}
                alt={imageAlt || title}
                className="h-60 w-full object-cover sm:h-72"
              />
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
