import React, { useState } from 'react';
import { Check, ChevronLeft, ChevronRight, ThumbsUp, X } from 'lucide-react';
import type { ProductReviewDTO } from '../../lib/data/products';

interface ReviewListProps {
  reviews: ProductReviewDTO[];
  productName: string;
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  sort: 'recent' | 'rating' | 'helpful';
  activeRating?: number;
  loading?: boolean;
  onSortChange: (nextSort: 'recent' | 'rating' | 'helpful') => void;
  onPageChange: (nextPage: number) => void;
  onHelpfulVoted?: (reviewId: number, newCount: number) => void;
}

const VOTED_STORAGE_KEY = 'rana-aachar-helpful-votes';

function getVotedIds(): number[] {
  try {
    const raw = window.localStorage.getItem(VOTED_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as number[]) : [];
  } catch {
    return [];
  }
}

export const ReviewList: React.FC<ReviewListProps> = ({
  reviews,
  productName,
  pagination,
  sort,
  activeRating,
  loading = false,
  onSortChange,
  onPageChange,
  onHelpfulVoted,
}) => {
  const [votedIds, setVotedIds] = useState<number[]>(() =>
    typeof window !== 'undefined' ? getVotedIds() : []
  );
  const [votingId, setVotingId] = useState<number | null>(null);
  const [previewImg, setPreviewImg] = useState<string | null>(null);

  const handleHelpful = async (revId: number) => {
    if (votedIds.includes(revId) || votingId === revId) return;
    setVotingId(revId);
    try {
      const res = await fetch(`/api/reviews/${revId}/helpful`, { method: 'POST' });
      const data = await res.json();
      if (res.ok && typeof data.helpfulCount === 'number') {
        const nextVoted = [...votedIds, revId];
        setVotedIds(nextVoted);
        try {
          window.localStorage.setItem(VOTED_STORAGE_KEY, JSON.stringify(nextVoted));
        } catch {
          // Non-blocking
        }
        onHelpfulVoted?.(revId, data.helpfulCount);
      }
    } catch {
      // Non-blocking
    } finally {
      setVotingId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-[#4A435C] tabular-nums">
          {activeRating
            ? `Showing ${pagination.total} ${activeRating}-star review${pagination.total === 1 ? '' : 's'}`
            : `${pagination.total} verified kitchen review${pagination.total === 1 ? '' : 's'}`}
        </p>

        <div className="inline-flex items-center gap-2">
          <label htmlFor="review-sort-select" className="text-xs text-[#4A435C]">
            Sort reviews
          </label>
          <select
            id="review-sort-select"
            value={sort}
            onChange={(e) => onSortChange(e.target.value as 'recent' | 'rating' | 'helpful')}
            className="h-9 rounded-md border border-[#D8C7FA] bg-white px-2.5 text-xs font-medium text-[#0B0A0F]"
          >
            <option value="recent">Most Recent</option>
            <option value="helpful">Most Helpful</option>
            <option value="rating">Highest Rating</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2].map((n) => (
            <div key={n} className="h-36 animate-pulse rounded-xl bg-[#F4F1EB]" />
          ))}
        </div>
      ) : reviews.length === 0 ? (
        <div className="rounded-xl border border-[#D8C7FA] bg-white p-6 text-center text-sm text-[#4A435C]">
          {activeRating
            ? `No ${activeRating}-star reviews yet for ${productName}.`
            : `Be the first household to share your experience with ${productName}.`}
        </div>
      ) : (
        <div className="space-y-3.5">
          {reviews.map((rev) => {
            const galleryPhotos =
              rev.photos && rev.photos.length > 0
                ? rev.photos
                : rev.photoUrl
                  ? [rev.photoUrl]
                  : [];
            const alreadyVoted = votedIds.includes(rev.id);

            return (
              <article
                key={rev.id}
                className="rounded-xl border border-[#D8C7FA] bg-white p-5 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className="font-mono text-xs font-semibold text-[#B896FA]"
                      aria-label={`Rated ${rev.rating} out of 5`}
                    >
                      {'★'.repeat(rev.rating)}
                      {'☆'.repeat(5 - rev.rating)}
                    </span>
                    {rev.status === 'pending' && (
                      <span className="rounded bg-[#B896FA]/15 px-2 py-0.5 text-[10px] font-semibold text-[#4C2889]">
                        Pending Moderation
                      </span>
                    )}
                  </div>
                  {rev.verifiedPurchase && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#6C42B8]">
                      <Check className="h-3.5 w-3.5" /> Verified Buyer
                    </span>
                  )}
                </div>

                <h3 className="font-serif text-base font-bold text-[#0B0A0F]">{rev.title}</h3>
                <p className="text-sm leading-relaxed text-[#4A435C]">{rev.comment}</p>

                {galleryPhotos.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {galleryPhotos.slice(0, 3).map((src, idx) => (
                      <button
                        key={`${rev.id}-photo-${idx}`}
                        type="button"
                        onClick={() => setPreviewImg(src)}
                        aria-label={`Enlarge customer photo ${idx + 1}`}
                        className="h-20 w-20 overflow-hidden rounded-lg border border-[#D8C7FA] bg-[#F4F1EB] hover:border-[#6C42B8] cursor-pointer"
                      >
                        <img
                          src={src}
                          alt={`Customer review ${idx + 1} for ${productName}`}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      </button>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#F4F1EB] pt-2.5 text-xs text-[#6D6482]">
                  <span>
                    <strong className="font-medium text-[#0B0A0F]">{rev.authorName}</strong> ·{' '}
                    {new Date(rev.createdAt).toLocaleDateString('en-IN', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </span>

                  <button
                    type="button"
                    disabled={alreadyVoted || votingId === rev.id || rev.status === 'pending'}
                    onClick={() => handleHelpful(rev.id)}
                    aria-label={`Mark review by ${rev.authorName} as helpful`}
                    className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors cursor-pointer disabled:cursor-default ${
                      alreadyVoted
                        ? 'border-[#6C42B8]/30 bg-[#6C42B8]/10 text-[#6C42B8]'
                        : 'border-[#D8C7FA] bg-[#FAF9F6] text-[#4A435C] hover:border-[#0B0A0F] hover:text-[#0B0A0F]'
                    }`}
                  >
                    <ThumbsUp className="h-3.5 w-3.5" />
                    <span className="tabular-nums">
                      {alreadyVoted ? 'Helpful' : 'Helpful'} ({rev.helpfulCount ?? 0})
                    </span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Paginated Review Controls */}
      {pagination.totalPages > 1 && (
        <div className="flex items-center justify-between pt-2">
          <button
            type="button"
            disabled={pagination.page <= 1}
            onClick={() => onPageChange(pagination.page - 1)}
            className="inline-flex h-9 items-center gap-1 rounded-md border border-[#D8C7FA] bg-white px-3 text-xs font-semibold text-[#0B0A0F] hover:bg-[#F4F1EB] disabled:opacity-40 cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
            <span>Previous</span>
          </button>
          <span className="font-mono text-xs text-[#4A435C] tabular-nums">
            Page {pagination.page} of {pagination.totalPages}
          </span>
          <button
            type="button"
            disabled={pagination.page >= pagination.totalPages}
            onClick={() => onPageChange(pagination.page + 1)}
            className="inline-flex h-9 items-center gap-1 rounded-md border border-[#D8C7FA] bg-white px-3 text-xs font-semibold text-[#0B0A0F] hover:bg-[#F4F1EB] disabled:opacity-40 cursor-pointer"
          >
            <span>Next</span>
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Lightbox preview for review customer photos */}
      {previewImg && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Customer review photograph"
          onClick={() => setPreviewImg(null)}
        >
          <button
            type="button"
            onClick={() => setPreviewImg(null)}
            aria-label="Close photo preview"
            className="absolute right-4 top-4 rounded-full bg-white p-2 text-[#0B0A0F]"
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={previewImg}
            alt="Customer review upload"
            referrerPolicy="no-referrer"
            className="max-h-[82vh] max-w-full rounded-xl object-contain"
          />
        </div>
      )}
    </div>
  );
};
