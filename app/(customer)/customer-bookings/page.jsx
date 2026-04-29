'use client';

import { useEffect, useState }  from 'react';
import Link                     from 'next/link';
import { useBookingStore }      from '@/store/bookingStore';
import { usePublicAuthStore }   from '@/store/publicAuthStore';
import { useToast }             from '@/components/shared/Toast';
import ReviewModal              from '@/components/public/ReviewModal';
import LoadingSpinner           from '@/components/shared/LoadingSpinner';
import { formatPrice }          from '@/lib/payment';

const STATUS_STYLES = {
  pending:     'bg-amber-100  text-amber-700  border-amber-200',
  accepted:    'bg-blue-100   text-blue-700   border-blue-200',
  in_progress: 'bg-purple-100 text-purple-700 border-purple-200',
  completed:   'bg-green-100  text-green-700  border-green-200',
  cancelled:   'bg-gray-100   text-gray-500   border-gray-200',
};

const STATUS_LABELS = {
  pending:     'Pending',
  accepted:    'Accepted',
  in_progress: 'In Progress',
  completed:   'Completed',
  cancelled:   'Cancelled',
};

function formatDateTime(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('en-IN', {
    dateStyle: 'medium', timeStyle: 'short',
  });
}

export default function CustomerBookingsPage() {
  const { user }           = usePublicAuthStore();
  const {
    customerBookings,
    customerBookingsLoading,
    subscribeCustomerBookings,
    unsubscribeCustomerBookings,
    cancelBooking,
  }                        = useBookingStore();
  const toast              = useToast((s) => s.show);

  const [statusFilter,  setStatusFilter]  = useState('all');
  const [reviewBooking, setReviewBooking] = useState(null);
  const [cancellingId,  setCancellingId]  = useState(null);

  useEffect(() => {
    if (user?.uid) subscribeCustomerBookings(user.uid);
    return () => unsubscribeCustomerBookings();
  }, [user?.uid]); // eslint-disable-line react-hooks/exhaustive-deps

  const filtered = statusFilter === 'all'
    ? customerBookings
    : customerBookings.filter((b) => b.status === statusFilter);

  async function handleCancel(booking) {
    if (!window.confirm(`Cancel your booking with ${booking.workerName}?`)) return;
    setCancellingId(booking.id);
    try {
      await cancelBooking(booking.id, booking);
      toast('Booking cancelled.', 'success');
    } catch (err) {
      toast(err.message ?? 'Cancel failed.', 'error');
    } finally {
      setCancellingId(null);
    }
  }

  const tabCounts = {
    pending:   customerBookings.filter((b) => b.status === 'pending').length,
    accepted:  customerBookings.filter((b) => b.status === 'accepted').length,
    completed: customerBookings.filter((b) => b.status === 'completed').length,
    cancelled: customerBookings.filter((b) => b.status === 'cancelled').length,
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">

      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <Link href="/customer-dashboard"
                className="text-sm text-gray-400 hover:text-gray-600 transition-colors
                           mb-2 inline-block">
            ← Dashboard
          </Link>
          <h1 className="text-2xl font-bold text-gray-900">My Bookings</h1>
          <p className="text-gray-400 text-sm mt-0.5">
            {customerBookings.length} booking{customerBookings.length !== 1 ? 's' : ''} total
          </p>
        </div>
        <Link href="/services"
              className="px-4 py-2.5 rounded-xl text-white text-sm font-semibold transition-all"
              style={{ backgroundColor: 'var(--color-brand, #2563eb)' }}>
          + Book a Service
        </Link>
      </div>

      {/* Status tabs */}
      <div className="flex gap-1 bg-gray-100 rounded-xl p-1 flex-wrap">
        {[
          { id: 'all',       label: `All (${customerBookings.length})`  },
          { id: 'pending',   label: `Pending (${tabCounts.pending})`    },
          { id: 'accepted',  label: `Accepted (${tabCounts.accepted})`  },
          { id: 'completed', label: `Done (${tabCounts.completed})`     },
          { id: 'cancelled', label: `Cancelled (${tabCounts.cancelled})` },
        ].map(({ id, label }) => (
          <button
            key={id}
            onClick={() => setStatusFilter(id)}
            className={`px-3 py-2 rounded-lg text-xs font-semibold transition-colors flex-1
                        ${statusFilter === id
                          ? 'bg-white text-gray-900 shadow-sm'
                          : 'text-gray-500 hover:text-gray-700'}`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Loading */}
      {customerBookingsLoading && (
        <div className="flex justify-center py-16">
          <LoadingSpinner size="lg" label="Loading bookings…" />
        </div>
      )}

      {/* Empty */}
      {!customerBookingsLoading && filtered.length === 0 && (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-12 text-center">
          <p className="text-5xl mb-3">📋</p>
          <p className="font-semibold text-gray-500">
            {statusFilter === 'all' ? 'No bookings yet' : `No ${statusFilter} bookings`}
          </p>
          {statusFilter === 'all' && (
            <Link href="/services"
                  className="mt-4 inline-block px-5 py-2.5 rounded-xl text-white text-sm font-semibold"
                  style={{ backgroundColor: 'var(--color-brand, #2563eb)' }}>
              Find a Service →
            </Link>
          )}
        </div>
      )}

      {/* Booking cards */}
      {!customerBookingsLoading && filtered.length > 0 && (
        <div className="space-y-4">
          {filtered.map((booking) => (
            <div key={booking.id}
                 className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 space-y-4">

              {/* Top row */}
              <div className="flex items-start justify-between gap-3 flex-wrap">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-bold text-gray-900">{booking.workerName}</h3>
                    <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border
                                      ${STATUS_STYLES[booking.status] ?? STATUS_STYLES.pending}`}>
                      {STATUS_LABELS[booking.status] ?? booking.status}
                    </span>
                  </div>
                  <p className="text-gray-500 text-sm">{booking.categoryName}</p>
                </div>
                <div className="text-right shrink-0">
                  <p className="font-bold text-gray-900 text-lg">
                    {formatPrice(booking.priceQuoted)}
                  </p>
                  <p className={`text-xs font-medium
                                 ${booking.paymentStatus === 'paid'
                                   ? 'text-green-600' : 'text-gray-400'}`}>
                    {booking.paymentStatus === 'paid' ? 'Paid' : 'Unpaid'}
                  </p>
                </div>
              </div>

              {/* Details */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm">
                <div className="flex gap-2">
                  <span className="text-gray-400">📅</span>
                  <span className="text-gray-600">{formatDateTime(booking.scheduledAt)}</span>
                </div>
                <div className="flex gap-2">
                  <span className="text-gray-400">📍</span>
                  <span className="text-gray-600 truncate">{booking.address}</span>
                </div>
                {booking.description && (
                  <div className="flex gap-2 sm:col-span-2">
                    <span className="text-gray-400">📝</span>
                    <span className="text-gray-600 line-clamp-2">{booking.description}</span>
                  </div>
                )}
              </div>

              {/* Actions */}
              <div className="flex gap-2 flex-wrap pt-2 border-t border-gray-50 items-center">
                {booking.status === 'pending' && (
                  <button
                    onClick={() => handleCancel(booking)}
                    disabled={cancellingId === booking.id}
                    className="px-4 py-2 text-sm font-medium rounded-xl border-2 border-red-200
                               text-red-600 hover:bg-red-50 transition-colors disabled:opacity-50"
                  >
                    {cancellingId === booking.id ? 'Cancelling…' : 'Cancel Booking'}
                  </button>
                )}

                {booking.status === 'completed' && (
                  <button
                    onClick={() => setReviewBooking(booking)}
                    className="px-4 py-2 text-sm font-semibold rounded-xl border-2 border-amber-300
                               bg-amber-50 text-amber-700 hover:bg-amber-100 transition-colors"
                  >
                    ⭐ Leave Review
                  </button>
                )}

                <p className="text-xs text-gray-300 ml-auto">
                  Booked {formatDateTime(booking.createdAt)}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Review modal */}
      {reviewBooking && (
        <ReviewModal
          booking={reviewBooking}
          onClose={() => setReviewBooking(null)}
          onSuccess={() => setReviewBooking(null)}
        />
      )}
    </div>
  );
}