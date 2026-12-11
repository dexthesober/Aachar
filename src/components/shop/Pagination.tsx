import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface PaginationProps {
  page: number;
  totalPages: number;
  totalItems: number;
  pageSize: number;
  shownCount: number;
  onPageChange: (nextPage: number) => void;
  onLoadMoreMobile?: () => void;
  loadingMore?: boolean;
}

export const Pagination: React.FC<PaginationProps> = ({
  page,
  totalPages,
  totalItems,
  pageSize,
  shownCount,
  onPageChange,
  onLoadMoreMobile,
  loadingMore = false,
}) => {
  if (totalItems === 0) return null;

  const startIdx = (page - 1) * pageSize + 1;
  const endIdx = Math.min(totalItems, startIdx + shownCount - 1);

  return (
    <div className="mt-8 space-y-4">
      <div
        aria-live="polite"
        className="text-center text-xs text-[#4A435C] tabular-nums"
      >
        Showing <span className="font-semibold text-[#0B0A0F]">{startIdx}–{endIdx}</span> of{' '}
        <span className="font-semibold text-[#0B0A0F]">{totalItems}</span> jars
      </div>

      {/* Mobile Load More option */}
      {page < totalPages && onLoadMoreMobile && (
        <div className="flex justify-center sm:hidden">
          <button
            type="button"
            disabled={loadingMore}
            onClick={onLoadMoreMobile}
            className="inline-flex h-11 w-full max-w-xs items-center justify-center rounded-md border border-[#0B0A0F] bg-white px-5 text-sm font-semibold text-[#0B0A0F] hover:bg-[#F4F1EB] disabled:opacity-50"
          >
            {loadingMore ? 'Loading more jars...' : `Load more jars (${totalItems - endIdx} remaining)`}
          </button>
        </div>
      )}

      {/* Numbered pagination (always accessible; primary on tablet/desktop & available below load-more) */}
      {totalPages > 1 && (
        <nav
          aria-label="Catalog pagination"
          className="flex flex-wrap items-center justify-center gap-1.5"
        >
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => onPageChange(page - 1)}
            aria-label="Previous page"
            className="inline-flex h-10 items-center gap-1 rounded-md border border-[#D8C7FA] bg-white px-3 text-xs font-semibold text-[#0B0A0F] hover:bg-[#F4F1EB] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
          >
            <ChevronLeft className="h-4 w-4" />
            <span className="hidden sm:inline">Previous</span>
          </button>

          {Array.from({ length: totalPages }, (_, idx) => idx + 1).map((num) => {
            const active = num === page;
            return (
              <button
                key={num}
                type="button"
                aria-current={active ? 'page' : undefined}
                aria-label={`Page ${num}`}
                onClick={() => onPageChange(num)}
                className={`h-10 min-w-10 rounded-md px-2.5 font-mono text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#0B0A0F] text-[#FAF9F6]'
                    : 'border border-[#D8C7FA] bg-white text-[#0B0A0F] hover:bg-[#F4F1EB]'
                }`}
              >
                {num}
              </button>
            );
          })}

          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => onPageChange(page + 1)}
            aria-label="Next page"
            className="inline-flex h-10 items-center gap-1 rounded-md border border-[#D8C7FA] bg-white px-3 text-xs font-semibold text-[#0B0A0F] hover:bg-[#F4F1EB] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
          >
            <span className="hidden sm:inline">Next</span>
            <ChevronRight className="h-4 w-4" />
          </button>
        </nav>
      )}
    </div>
  );
};
