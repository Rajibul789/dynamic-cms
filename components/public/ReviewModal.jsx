'use client';

import { useState }          from 'react';
import { useReviewStore }    from '@/store/reviewStore';
import { usePublicAuthStore } from '@/store/publicAuthStore';
import { useToast }           from '@/components/shared/Toast';

const RATING_LABELS = {
  1: 'Poor',
  2: 'Fair',
  3: 'Good',
  4: 'Very Good',
  5: 'Excellent',
};

/**
 * @param {{
 *   booking:   object,   — the completed booking being reviewed
 *   onClose:   function,
 *   onSuccess?: function,
 * }} props
 */
export default function ReviewModal({ booking, onClose, onSuccess }) {
  const { user }       = usePublicAuthStore();
  const { submitReview } = useReviewStore();
  const toast          = useToast((s) => s.show);

  const [rating,     setRating]     = useState(0);
  const [hovered,    setHovered]    = useState(0);
  const [comment,    setComment]    = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit() {
    if (rating === 0) {
      toast('Please select a star rating.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      await submitReview({
        workerId:     booking.workerId,
        customerId:   user.uid,
        customerName: user.name,
        bookingId:    booking.id,
        rating,
        comment,
      });
      toast('Review submitted! Thank you for your feedback.', 'success');
      onSuccess?.();
      onClose();
    } catch (err) {
      toast(err.message ?? 'Failed to submit review.', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm
                 flex items-center justify-center p-4 animate-fade-in"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl
                      overflow-hidden animate-bounce-in">

        {/* Header */}
        <div className="px-6 py-5 border-b border-gray-100">
          <h2 className="font-bold text-gray-900 text-xl">Rate Your Experience</h2>
          <p className="text-gray-500 text-sm mt-1">
            How was your service from{' '}
            <strong className="text-gray-700">{booking.workerName}</strong>?
          </p>
        </div>

        <div className="p-6 space-y-6">

          {/* Star selector */}
          <div className="text-center">
            <div className="flex items-center justify-center gap-2 mb-2">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRating(star)}
                  onMouseEnter={() => setHovered(star)}
                  onMouseLeave={() => setHovered(0)}
                  className="transition-transform hover:scale-110 active:scale-95"
                  aria-label={`Rate ${star} star${star !== 1 ? 's' : ''}`}
                >
                  <svg
                    className={`w-10 h-10 transition-colors duration-100
                                ${star <= (hovered || rating)
                                  ? 'text-amber-400'
                                  : 'text-gray-200'}`}
                    fill="currentColor" viewBox="0 0 20 20"
                  >
                    <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                  </svg>
                </button>
              ))}
            </div>
            {(hovered || rating) > 0 && (
              <p className="font-semibold text-amber-600 text-lg animate-fade-in">
                {RATING_LABELS[hovered || rating]}
              </p>
            )}
          </div>

          {/* Comment */}
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1.5">
              Your Review{' '}
              <span className="text-gray-400 font-normal">(optional)</span>
            </label>
            <textarea
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Share details about quality of work, punctuality, communication…"
              className="w-full px-4 py-3 rounded-xl border border-gray-200 text-gray-900
                         text-sm focus:outline-none focus:ring-2 focus:ring-blue-500
                         resize-none placeholder-gray-400 transition-colors"
              maxLength={500}
              rows={3}
            />
            <p className="text-right text-xs text-gray-300 mt-1">
              {comment.length}/500
            </p>
          </div>
        </div>

        {/* Actions */}
        <div className="px-6 py-4 border-t border-gray-100 flex gap-3">
          <button
            onClick={onClose}
            className="flex-1 py-3 border-2 border-gray-200 text-gray-600 font-semibold
                       rounded-xl hover:border-gray-300 transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleSubmit}
            disabled={submitting || rating === 0}
            className="flex-1 py-3 bg-amber-500 hover:bg-amber-600 text-white font-bold
                       rounded-xl transition-colors disabled:opacity-40 disabled:cursor-not-allowed
                       flex items-center justify-center gap-2"
          >
            {submitting ? (
              <span className="w-4 h-4 border-2 border-white/30 border-t-white
                               rounded-full animate-spin" />
            ) : '⭐ Submit Review'}
          </button>
        </div>
      </div>
    </div>
  );
}