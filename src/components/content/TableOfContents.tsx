import React from 'react';
import { List } from 'lucide-react';
import type { TocHeading } from '../../lib/seo/toc';

interface TableOfContentsProps {
  headings: TocHeading[];
  title?: string;
}

export const TableOfContents: React.FC<TableOfContentsProps> = ({
  headings,
  title = 'On This Page',
}) => {
  if (!headings || headings.length === 0) return null;

  const scrollToHeading = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <aside
      aria-label={title}
      className="rounded-lg border border-[#D8C7FA] bg-white p-4 lg:sticky lg:top-24"
    >
      <p className="mb-3 flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#4A435C]">
        <List className="h-3.5 w-3.5 text-[#6C42B8]" aria-hidden="true" />
        <span>{title}</span>
      </p>
      <nav>
        <ul className="space-y-1.5 text-xs">
          {headings.map((h) => (
            <li key={h.id} className={h.level === 3 ? 'pl-3' : ''}>
              <a
                href={`#${h.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  scrollToHeading(h.id);
                }}
                className="block rounded px-2 py-1 text-[#4A435C] transition-colors hover:bg-[#F4F1EB] hover:text-[#6C42B8]"
              >
                {h.text}
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </aside>
  );
};
