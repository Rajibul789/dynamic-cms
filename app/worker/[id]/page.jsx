'use client';

import { useEffect, useState }     from 'react';
import { useParams, useRouter }    from 'next/navigation';
import Link                        from 'next/link';
import { useUserStore }            from '@/store/userStore';
import { useReviewStore }          from '@/store/reviewStore';
import { usePublicAuthStore }      from '@/store/publicAuthStore';
import BookingModal                from '@/components/public/BookingModal';
import LoadingSpinner              from '@/components/shared/LoadingSpinner';
import { formatPrice }             from '@/lib/pricing';
import {
  VerifiedIcon, StarIcon, LocationIcon,
  ArrowRightIcon, BookingIcon, WrenchIcon,
}                                  from '@/components/icons';

// ── Star row ──────────────────────────────────────────────────────────────────
function Stars({ rating = 0, size = 'md' }) {
  const cls = size === 'sm' ? 'w-3.5 h-3.5' : 'w-5 h-5';
  return (
    <div className="flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((s) => (
        <svg
          key={s}
          className={`${cls} ${s <= Math.round(rating) ? 'text-amber-400' : 'text-gray-200'}`}
          fill="currentColor" viewBox="0 0 20 20"
        >
          <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
        </svg>
      ))}
    </div>
  );
}

// ── Review card ───────────────────────────────────────────────────────────────
function ReviewCard({ review }) {
  return (
    <div className="bg-gray-50 rounded-2xl p-4 space-y-2">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center
                          text-blue-700 font-bold text-sm">
            {(review.customerName || 'A')[0].toUpperCase()}
          </div>
          <p className="font-semibold text-gray-800 text-sm">{review.customerName}</p>
        </div>
        <Stars rating={review.rating} size="sm" />
      </div>
      {review.comment && (
        <p className="text-gray-600 text-sm leading-relaxed">{review.comment}</p>
      )}
      <p className="text-gray-300 text-xs">
        {review.createdAt
          ? new Date(review.createdAt).toLocaleDateString('en-IN', {
              month: 'short', day: 'numeric', year: 'numeric',
            })
          : ''}
      </p>
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────
export default function WorkerPublicProfilePage() {
  const params              = useParams();
  const router              = useRouter();
  const { id }              = params;
  const { user }            = usePublicAuthStore();
  const { getWorkerProfile } = useUserStore();
  const { workerReviews, workerReviewsLoading, fetchWorkerReviews } = useReviewStore();

  const [worker,      setWorker]      = useState(null);
  const [loading,     setLoading]     = useState(true);
  const [notFound,    setNotFound]    = useState(false);
  const [showBooking, setShowBooking] = useState(false);

  useEffect(() => {
    if (!id) return;
    Promise.all([
      getWorkerProfile(String(id)),
      fetchWorkerReviews(String(id)),
    ])
      .then(([profile]) => {
        if (!profile) { setNotFound(true); }
        else          { setWorker(profile); }
        setLoading(false);
      })
      .catch(() => { setLoading(false); setNotFound(true); });
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  function handleBook() {
    if (!user) {
      router.push(`/auth/login?redirect=/worker/${id}`);
      return;
    }
    if (user.role !== 'customer') return;
    setShowBooking(true);
  }

  // ── Loading ──────────────────────────────────────────────────────────────
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <LoadingSpinner size="lg" label="Loading profile…" />
      </div>
    );
  }

  // ── Not found ────────────────────────────────────────────────────────────
  if (notFound || !worker) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 px-4">
        <WrenchIcon className="w-16 h-16 text-gray-200" />
        <h1 className="text-2xl font-bold text-gray-700">Worker not found</h1>
        <p className="text-gray-400 text-sm">
          This profile may no longer be available.
        </p>
        <Link href="/services"
              className="px-5 py-2.5 bg-blue-600 text-white font-semibold rounded-xl
                         hover:bg-blue-700 transition-colors">
          Browse Workers
        </Link>
      </div>
    );
  }

  const startingPrice = worker.pricePerHour ?? 0;

  return (
    <>
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">

        {/* Back */}
        <button
          onClick={() => router.back()}
          className="flex items-center gap-2 text-gray-400 hover:text-gray-600 text-sm
                     font-medium transition-colors"
        >
          ← Back
        </button>

        {/* ── Hero card ────────────────────────────────────────────────── */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">

          {/* Profile header */}
          <div className="p-6 flex items-start gap-5">
            <div className="w-20 h-20 rounded-2xl overflow-hidden bg-gray-100 shrink-0">
              {worker.profileImageUrl ? (
                <img
                  src={worker.profileImageUrl}
                  alt={worker.name}
                  className="w-full h-full object-cover"
                  onError={(e) => { e.target.style.display = 'none'; }}
                />
              ) : (
                <div className="w-full h-full bg-blue-100 flex items-center justify-center
                                text-blue-600 text-3xl font-bold">
                  {(worker.name || 'W')[0].toUpperCase()}
                </div>
              )}
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-2xl font-bold text-gray-900">{worker.name}</h1>
                {worker.isVerified && (
                  <VerifiedIcon className="w-5 h-5 text-blue-500 shrink-0" />
                )}
              </div>
              <p className="text-gray-500 font-medium mt-0.5">{worker.categoryName}</p>

              <div className="flex items-center gap-3 mt-2 flex-wrap">
                <div className="flex items-center gap-1.5">
                  <Stars rating={worker.rating ?? 0} size="sm" />
                  <span className="text-gray-700 font-semibold text-sm">
                    {(worker.rating ?? 0).toFixed(1)}
                  </span>
                  <span className="text-gray-400 text-sm">
                    ({worker.reviewCount ?? 0} reviews)
                  </span>
                </div>

                {worker.location?.address && (
                  <div className="flex items-center gap-1 text-gray-400 text-sm">
                    <LocationIcon className="w-3.5 h-3.5" />
                    <span>{worker.location.address}</span>
                  </div>
                )}
              </div>

              {/* Skills */}
              {worker.skills?.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mt-3">
                  {worker.skills.map((skill) => (
                    <span key={skill}
                          className="px-2.5 py-0.5 rounded-full bg-gray-100 text-gray-600
                                     text-xs font-medium">
                      {skill}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Pricing + Book Now */}
          <div className="border-t border-gray-100 px-6 py-4 flex items-center
                          justify-between gap-4 flex-wrap">
            <div>
              {startingPrice > 0 ? (
                <>
                  <p className="text-2xl font-extrabold text-gray-900">
                    Starting from {formatPrice(startingPrice)}
                  </p>
                  <p className="text-xs text-gray-400 mt-0.5">
                    Price may vary based on work required
                  </p>
                </>
              ) : (
                <p className="text-gray-500 text-sm">Price on request</p>
              )}
            </div>
            {worker.isAvailable ? (
              <button
                onClick={handleBook}
                className="flex items-center gap-2 px-6 py-3 bg-blue-600 hover:bg-blue-700
                           text-white font-bold rounded-xl transition-colors shadow-md
                           hover:shadow-lg"
              >
                <BookingIcon className="w-4 h-4" />
                Book Now
              </button>
            ) : (
              <span className="px-6 py-3 bg-gray-100 text-gray-400 font-semibold
                               rounded-xl text-sm">
                Currently Unavailable
              </span>
            )}
          </div>
        </div>

        {/* ── Bio ──────────────────────────────────────────────────────── */}
        {worker.bio && (
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
            <h2 className="font-bold text-gray-900 mb-2">About</h2>
            <p className="text-gray-600 leading-relaxed">{worker.bio}</p>
          </div>
        )}

        {/* ── Availability status ──────────────────────────────────────── */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
          <h2 className="font-bold text-gray-900 mb-3">Details</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            <div>
              <p className="text-gray-400 text-xs font-medium uppercase tracking-wide mb-1">
                Status
              </p>
              <div className="flex items-center gap-1.5">
                <span className={`w-2 h-2 rounded-full ${
                  worker.isAvailable ? 'bg-green-500' : 'bg-gray-300'
                }`} />
                <span className="text-gray-700 text-sm font-semibold">
                  {worker.isAvailable ? 'Available' : 'Unavailable'}
                </span>
              </div>
            </div>
            <div>
              <p className="text-gray-400 text-xs font-medium uppercase tracking-wide mb-1">
                Jobs Done
              </p>
              <p className="text-gray-700 text-sm font-semibold">
                {worker.ordersCompleted ?? 0}
              </p>
            </div>
            <div>
              <p className="text-gray-400 text-xs font-medium uppercase tracking-wide mb-1">
                Verified
              </p>
              <p className="text-gray-700 text-sm font-semibold">
                {worker.isVerified ? 'Yes ✓' : 'No'}
              </p>
            </div>
          </div>
        </div>

        {/* ── Reviews ──────────────────────────────────────────────────── */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
          <h2 className="font-bold text-gray-900 mb-4">
            Reviews
            {(worker.reviewCount ?? 0) > 0 && (
              <span className="ml-2 text-gray-400 font-normal text-base">
                ({worker.reviewCount})
              </span>
            )}
          </h2>

          {workerReviewsLoading ? (
            <div className="flex justify-center py-8">
              <LoadingSpinner size="sm" label="Loading reviews…" />
            </div>
          ) : workerReviews.length === 0 ? (
            <div className="text-center py-8">
              <StarIcon className="w-8 h-8 text-gray-200 mx-auto mb-2" />
              <p className="text-gray-400 text-sm">No reviews yet</p>
            </div>
          ) : (
            <div className="space-y-3">
              {workerReviews.slice(0, 10).map((review) => (
                <ReviewCard key={review.id} review={review} />
              ))}
            </div>
          )}
        </div>

      </div>

      {/* Booking modal */}
      {showBooking && worker && (
        <BookingModal
          worker={worker}
          onClose={() => setShowBooking(false)}
        />
      )}
    </>
  );
}