import React from 'react';
import { ChevronRight } from 'lucide-react';

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  breadcrumbs?: Array<{ label: string; href?: string }>;
  onNavigate?: (href: string) => void;
  actions?: React.ReactNode;
}

export const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  subtitle,
  breadcrumbs,
  onNavigate,
  actions,
}) => {
  return (
    <div className="flex flex-col gap-3 border-b border-[#D8C7FA] pb-4 sm:flex-row sm:items-center sm:justify-between">
      <div>
        {breadcrumbs && breadcrumbs.length > 0 && (
          <nav aria-label="Breadcrumb" className="mb-1 flex items-center gap-1 text-xs text-[#6D6482]">
            {breadcrumbs.map((bc, idx) => (
              <React.Fragment key={bc.label}>
                {idx > 0 && <ChevronRight className="h-3 w-3" />}
                {bc.href && onNavigate ? (
                  <a
                    href={bc.href}
                    onClick={(e) => {
                      e.preventDefault();
                      onNavigate(bc.href!);
                    }}
                    className="hover:text-[#6C42B8]"
                  >
                    {bc.label}
                  </a>
                ) : (
                  <span className="font-medium text-[#4A435C]">{bc.label}</span>
                )}
              </React.Fragment>
            ))}
          </nav>
        )}
        <h1 className="font-serif text-2xl font-bold text-[#0B0A0F] sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 text-xs text-[#4A435C] sm:text-sm">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
};
