import React, { useCallback, useEffect, useState } from 'react';
import { Check, Flag, MessageCircle, Star, Trash2, X } from 'lucide-react';
import { PageHeader } from '../../components/admin/PageHeader';
import { StatusBadge } from '../../components/admin/StatusBadge';
import { buildAuthHeaders, useStore } from '../../store/useStore';

interface AdminReviewRow {
  id: number;
  productId: number;
  productName: string;
  productSlug: string;
  authorName: string;
  rating: number;
  title: string;
  comment: string;
  verifiedPurchase: boolean;
  status: 'pending' | 'approved' | 'rejected';
  adminReply: string | null;
  isFeatured: boolean;
  isSuspicious: boolean;
  createdAt: string;
}

export const AdminReviewsPage: React.FC = () => {
  const { sessionToken, pushToast } = useStore();
  const [reviews, setReviews] = useState<AdminReviewRow[]>([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [replyTarget, setReplyTarget] = useState<AdminReviewRow | null>(null);
  const [replyText, setReplyText] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/reviews?status=${statusFilter}`, {
        credentials: 'include',
        headers: buildAuthHeaders(sessionToken),
      });
      const d = await res.json().catch(() => ({}));
      if (res.ok) setReviews(d.reviews ?? []);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, sessionToken]);

  useEffect(() => {
    void load();
  }, [load]);

  const updateReview = async (
    id: number,
    patch: {
      status?: 'pending' | 'approved' | 'rejected';
      adminReply?: string | null;
      isFeatured?: boolean;
      isSuspicious?: boolean;
    }
  ) => {
    const res = await fetch(`/api/admin/reviews/${id}`, {
      method: 'PATCH',
      credentials: 'include',
      headers: buildAuthHeaders(sessionToken, { 'Content-Type': 'application/json' }),
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      pushToast('Review updated & product rating recalculated.', 'success');
      setReplyTarget(null);
      void load();
    }
  };

  const deleteReview = async (id: number) => {
    const res = await fetch(`/api/admin/reviews/${id}`, {
      method: 'DELETE',
      credentials: 'include',
      headers: buildAuthHeaders(sessionToken),
    });
    if (res.ok) {
      pushToast('Review deleted.', 'info');
      void load();
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Customer Reviews Moderation"
        subtitle="Approve genuine feedback, reply as Rana Aachar Kitchen, feature testimonials, or flag spam."
      />

      <div className="flex flex-wrap gap-2">
        {['all', 'pending', 'approved', 'rejected'].map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={`rounded-md border px-3.5 py-1.5 text-xs font-semibold capitalize ${
              statusFilter === st
                ? 'border-[#6C42B8] bg-[#6C42B8] text-white'
                : 'border-[#D8C7FA] bg-white text-[#4A435C]'
            }`}
          >
            {st}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="h-48 animate-pulse rounded-xl border border-[#D8C7FA] bg-white" />
      ) : reviews.length === 0 ? (
        <div className="rounded-xl border border-[#D8C7FA] bg-white p-8 text-center text-xs text-[#6D6482]">
          No reviews match this moderation filter.
        </div>
      ) : (
        <div className="space-y-3">
          {reviews.map((r) => (
            <div
              key={r.id}
              className="rounded-xl border border-[#D8C7FA] bg-white p-4 space-y-2.5 text-xs"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-serif text-sm font-bold text-[#0B0A0F]">
                      {r.productName}
                    </span>
                    <StatusBadge status={r.status} />
                    {r.verifiedPurchase && (
                      <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                        Verified Buyer
                      </span>
                    )}
                    {r.isFeatured && (
                      <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">
                        Featured
                      </span>
                    )}
                    {r.isSuspicious && (
                      <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-semibold text-rose-800">
                        Flagged
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-[#4A435C]">
                    By <strong>{r.authorName}</strong> ·{' '}
                    <span className="font-mono font-bold text-[#B896FA]">
                      {'★'.repeat(r.rating)}{'☆'.repeat(Math.max(0, 5 - r.rating))}
                    </span>{' '}
                    · {new Date(r.createdAt).toLocaleDateString('en-IN')}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {r.status !== 'approved' && (
                    <button
                      type="button"
                      onClick={() => void updateReview(r.id, { status: 'approved' })}
                      className="inline-flex items-center gap-1 rounded bg-[#6C42B8] px-2.5 py-1.5 font-semibold text-white"
                    >
                      <Check className="h-3 w-3" /> Approve
                    </button>
                  )}
                  {r.status !== 'rejected' && (
                    <button
                      type="button"
                      onClick={() => void updateReview(r.id, { status: 'rejected' })}
                      className="inline-flex items-center gap-1 rounded border border-[#D8C7FA] px-2.5 py-1.5 font-semibold text-[#4A435C]"
                    >
                      <X className="h-3 w-3" /> Reject
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void updateReview(r.id, { isFeatured: !r.isFeatured })}
                    className={`rounded border px-2 py-1.5 ${
                      r.isFeatured ? 'border-amber-400 bg-amber-50 text-amber-800' : 'border-[#D8C7FA]'
                    }`}
                    title="Toggle Featured Testimonial"
                  >
                    <Star className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void updateReview(r.id, { isSuspicious: !r.isSuspicious })}
                    className={`rounded border px-2 py-1.5 ${
                      r.isSuspicious ? 'border-rose-400 bg-rose-50 text-rose-700' : 'border-[#D8C7FA]'
                    }`}
                    title="Flag Suspicious"
                  >
                    <Flag className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setReplyTarget(r);
                      setReplyText(r.adminReply || '');
                    }}
                    className="inline-flex items-center gap-1 rounded border border-[#D8C7FA] px-2.5 py-1.5 font-semibold"
                  >
                    <MessageCircle className="h-3 w-3" /> Reply
                  </button>
                  <button
                    type="button"
                    onClick={() => void deleteReview(r.id)}
                    className="rounded border border-[#D8C7FA] p-1.5 text-rose-600"
                    title="Delete Review"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div>
                {r.title && <p className="font-semibold text-[#0B0A0F]">{r.title}</p>}
                <p className="mt-0.5 text-[#4A435C]">{r.comment}</p>
              </div>

              {r.adminReply && (
                <div className="rounded-lg border-l-2 border-[#6C42B8] bg-[#FAF9F6] px-3 py-2">
                  <span className="font-semibold text-[#6C42B8]">Kitchen Reply: </span>
                  <span className="text-[#0B0A0F]">{r.adminReply}</span>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {replyTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-xl border border-[#D8C7FA] bg-[#FAF9F6] p-6 shadow-xl space-y-4 text-xs">
            <h3 className="font-serif text-lg font-bold">
              Reply to {replyTarget.authorName}
            </h3>
            <textarea
              rows={3}
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              placeholder="Write warm response from Rana Aachar Jaipur Kitchen..."
              className="w-full rounded-md border border-[#D8C7FA] bg-white p-2.5"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReplyTarget(null)}
                className="rounded-md border border-[#D8C7FA] bg-white px-4 py-2 font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void updateReview(replyTarget.id, { adminReply: replyText || null })}
                className="rounded-md bg-[#0B0A0F] px-4 py-2 font-semibold text-white"
              >
                Publish Reply
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
