'use client';

import { useState } from 'react';
import type { ReviewDto } from '@/modules/marketing/marketing.types';

export function AdminReviewsClient({ initialReviews }: { initialReviews: ReviewDto[] }) {
  const [reviews, setReviews] = useState<ReviewDto[]>(initialReviews);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const moderate = async (reviewId: string, status: 'approved' | 'rejected') => {
    setBusyId(reviewId);
    setError(null);
    try {
      const res = await fetch(`/api/v1/admin/reviews/${reviewId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      const data = (await res.json()) as { review?: ReviewDto; error?: { message?: string } };
      if (!res.ok || !data.review) {
        setError(data.error?.message ?? 'Unable to update review status.');
        return;
      }
      setReviews((prev) => prev.map((r) => (r.id === reviewId ? data.review! : r)));
    } catch {
      setError('Network error while moderating review.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div>
      {error ? (
        <p
          role="alert"
          className="mb-4 border border-red-400/40 bg-red-950/40 p-3 text-xs text-red-200"
        >
          {error}
        </p>
      ) : null}

      <div className="overflow-x-auto border border-[#f5f0e6]/15">
        <table className="w-full min-w-[700px] border-collapse text-left text-xs">
          <thead className="border-b border-[#f5f0e6]/15 bg-[#141414] uppercase tracking-[0.14em] text-[#b5afa4]">
            <tr>
              <th className="px-4 py-3">Rating</th>
              <th className="px-4 py-3">Review</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#f5f0e6]/10">
            {reviews.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-8 text-center text-[#b5afa4]">
                  No customer reviews to moderate yet.
                </td>
              </tr>
            ) : (
              reviews.map((review) => (
                <tr key={review.id} className="hover:bg-[#141414]/60">
                  <td className="px-4 py-3 font-medium">{review.rating} / 5</td>
                  <td className="max-w-md px-4 py-3 text-[#f5f0e6]/85">{review.body}</td>
                  <td className="px-4 py-3 uppercase tracking-[0.12em]">{review.status}</td>
                  <td className="px-4 py-3">
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={busyId === review.id || review.status === 'approved'}
                        onClick={() => void moderate(review.id, 'approved')}
                        className="border border-emerald-400/50 px-2.5 py-1 text-[11px] uppercase tracking-[0.12em] text-emerald-200 disabled:opacity-40"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        disabled={busyId === review.id || review.status === 'rejected'}
                        onClick={() => void moderate(review.id, 'rejected')}
                        className="border border-red-400/50 px-2.5 py-1 text-[11px] uppercase tracking-[0.12em] text-red-200 disabled:opacity-40"
                      >
                        Reject
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
