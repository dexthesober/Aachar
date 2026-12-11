import React, { useMemo } from 'react';
import { sanitizeRichHtml } from '../../lib/admin/html-sanitize';
import { extractHeadingsAndInjectIds } from '../../lib/seo/toc';

interface ProseContentProps {
  html: string;
  className?: string;
}

export const ProseContent: React.FC<ProseContentProps> = ({ html, className = '' }) => {
  const safeProcessedHtml = useMemo(() => {
    const clean = sanitizeRichHtml(html || '');
    return extractHeadingsAndInjectIds(clean).htmlWithIds;
  }, [html]);

  return (
    <div
      className={`policy-prose prose-rana space-y-5 text-[15px] leading-[1.78] text-[#252130] [&_h2]:mt-8 [&_h2]:scroll-mt-24 [&_h2]:font-serif [&_h2]:text-2xl [&_h2]:font-bold [&_h2]:text-[#0B0A0F] [&_h3]:mt-6 [&_h3]:scroll-mt-24 [&_h3]:font-serif [&_h3]:text-lg [&_h3]:font-semibold [&_h3]:text-[#0B0A0F] [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:space-y-2 [&_ol]:pl-5 [&_li]:leading-relaxed [&_strong]:font-semibold [&_strong]:text-[#0B0A0F] [&_a]:font-medium [&_a]:text-[#6C42B8] [&_a]:underline [&_a]:underline-offset-2 [&_blockquote]:rounded-lg [&_blockquote]:border [&_blockquote]:border-[#D8C7FA] [&_blockquote]:bg-[#F4F1EB]/70 [&_blockquote]:px-5 [&_blockquote]:py-4 [&_blockquote]:font-serif [&_blockquote]:text-base [&_blockquote]:italic [&_blockquote]:text-[#0B0A0F] ${className}`}
      dangerouslySetInnerHTML={{ __html: safeProcessedHtml }}
    />
  );
};
