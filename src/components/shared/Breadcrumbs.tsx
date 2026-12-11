import React, { useEffect } from 'react';
import { ChevronRight, Home } from 'lucide-react';
import { siteConfig } from '../../config/site';

export interface BreadcrumbItem {
  label: string;
  path?: string;
}

interface BreadcrumbsProps {
  items: BreadcrumbItem[];
  onNavigate: (path: string) => void;
  className?: string;
}

export const Breadcrumbs: React.FC<BreadcrumbsProps> = ({
  items,
  onNavigate,
  className = '',
}) => {
  const fullItems: BreadcrumbItem[] = [{ label: 'Home', path: '/' }, ...items];

  useEffect(() => {
    const scriptId = 'rana-breadcrumb-jsonld';
    let scriptEl = document.getElementById(scriptId) as HTMLScriptElement | null;
    if (!scriptEl) {
      scriptEl = document.createElement('script');
      scriptEl.id = scriptId;
      scriptEl.type = 'application/ld+json';
      document.head.appendChild(scriptEl);
    }

    scriptEl.textContent = JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: fullItems.map((item, idx) => ({
        '@type': 'ListItem',
        position: idx + 1,
        name: item.label,
        ...(item.path ? { item: `${siteConfig.url}${item.path}` } : {}),
      })),
    });

    return () => {
      scriptEl?.remove();
    };
  }, [items]);

  return (
    <nav aria-label="Breadcrumb" className={`mb-5 text-xs text-[#4A435C] ${className}`}>
      <ol className="flex flex-wrap items-center gap-1.5">
        {fullItems.map((item, idx) => {
          const isLast = idx === fullItems.length - 1;
          return (
            <li key={`${item.label}-${idx}`} className="inline-flex items-center gap-1.5">
              {idx > 0 && <ChevronRight className="h-3.5 w-3.5 text-[#B5A4DE]" aria-hidden="true" />}
              {isLast || !item.path ? (
                <span
                  aria-current={isLast ? 'page' : undefined}
                  className={isLast ? 'font-semibold text-[#0B0A0F]' : ''}
                >
                  {item.label}
                </span>
              ) : (
                <a
                  href={item.path}
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate(item.path!);
                  }}
                  className="inline-flex items-center gap-1 hover:text-[#6C42B8] transition-colors"
                >
                  {idx === 0 && <Home className="h-3.5 w-3.5" aria-hidden="true" />}
                  <span>{item.label}</span>
                </a>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
};
