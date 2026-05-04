'use client';

import { useEffect, useState }   from 'react';
import Link                      from 'next/link';
import { usePublicAuthStore }    from '@/store/publicAuthStore';
import { useUserStore }          from '@/store/userStore';
import { useBookingStore }       from '@/store/bookingStore';
import NotificationBell          from '@/components/public/NotificationBell';
import LoadingSpinner            from '@/components/shared/LoadingSpinner';
import { useToast }              from '@/components/shared/Toast';
import { formatPrice }           from '@/lib/pricing';
import {
  BookingIcon, ServicesIcon, ArrowRightIcon,
  CheckIcon, LogoutIcon, EditIcon,
  BellIcon, PaymentIcon, VerifiedIcon,
}                                from '@/components/icons';

const STATUS_STYLES = {
  pending:   { label: 'New Request', color: 'bg-amber-100  text-amber-700'  },
  accepted:  { label: 'Accepted',    color: 'bg-blue-100   text-blue-700'   },
  completed: { label: 'Completed',   color: 'bg-green-100  text-green-700'  },
  cancelled: { label: 'Cancelled',   color: 'bg-gray-100   text-gray-500'   },
};

function formatDateTime(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('en-IN', {
    dateStyle: 'medium', timeStyle: 'short',
  });
}

function ProfileBanner({ profile }) {
  const steps = [
    { label: 'Profile image',   done: !!profile?.profileImageUrl              },
    { label: 'Bio (20+ chars)', done: (profile?.bio?.length ?? 0) >= 20       },
    { label: 'Starting price',  done: (profile?.pricePerHour ?? 0) > 0        },
    { label: 'Location set',    done: !!profile?.location?.lat || !!profile?.location?.address },
  ];
  const pct = Math.round(steps.filter((s) => s.done).length / steps.length * 100);
  if (pct === 100) return null;

  return (
    <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5">
      <div className="flex items-start gap-4">
        <EditIcon className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
        <div className="flex-1">
          <h3 className="font-bold text-amber-900">Complete your profile ({pct}%)</h3>
          <div className="h-2 bg-amber-200 rounded-full overflow-hidden my-2">
            <div
              className="h-full bg-amber-500 rounded-full transition-all duration-500"
              style={{ width: `${pct}%` }}
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {steps.map(({ label, done }) => (
              <span
                key={label}
                className={`px-2 py-0.5 rounded-full text-xs font-medium
                            ${done
                              ? 'bg-green-100 text-green-700'
                              : 'bg-amber-100 text-amber-700'}`}
              >
                {done ? '✓ ' : '○ '}{label}
              </span>
            ))}
          </div>
        </div>
        <Link href="/worker-profile"
              className="px-3 py-2 bg-amber-500 hover:bg-amber-600 text-white text-sm
                         font-semibold rounded-xl transition-colors shrink-0">
          Edit Profile
        </Link>
      </div>
    </div>
  );
}

export default function WorkerDashboardPage() {
  const { user, logout }                            = usePublicAuthStore();
  const { getWorkerProfile, setWorkerAvailability } = useUserStore();
  const {
    workerBookings,
    workerBookingsLoading,
    subscribeWorkerBookings,
    unsubscribeWorkerBookings,
    acceptBooking,
    rejectBooking,
    completeBooking,
  }                                                 = useBookingStore();
  const toast = useToast((s) => s.show);

  const [profile,      setProfile]      = useState(null);
  const [loading,      setLoading]      = useState(true);
  const [toggling,     setToggling]     = useState(false);
  const [actionId,     setActionId]     = useState(null);
  const [statusFilter, setStatusFilter] = useState('pending');

  useEffect(() => {
    if (!user?.uid) return;
    getWorkerProfile(user.uid)
      .then((p) => { setProfile(p); setLoading(false); })
      .catch((err) => { console.error('[WorkerDashboard]', err.message); setLoading(false); });
    subscribeWorkerBookings(user.uid);
    return () => unsubscribeWorkerBookings();
  }, [user?.uid]); // eslint-disable-line react-hooks/exhaustive-deps

  async function handleAvailability() {
    if (!profile || toggling) return;
    setToggling(true);
    const newVal = !profile.isAvailable;
    try {
      await setWorkerAvailability(user.uid, newVal);
      setProfile((p) => ({ ...p, isAvailable: newVal }));
      toast(newVal ? 'You are now visible to customers!' : 'You are now hidden.', 'success');
    } catch (err) {
      toast(err.message ?? 'Update failed.', 'error');
    } finally {
      setToggling(false);
    }
  }

  async function doAction(fn, bookingId, booking) {
    setActionId(bookingId);
    try {
      await fn(bookingId, booking);
      toast('Updated successfully.', 'success');
    } catch (err) {
      toast(err.message ?? 'Action failed.', 'error');
    } finally {
      setActionId(null);
    }
  }

  const pendingCount   = workerBookings.filter((b) => b.status === 'pending').length;
  const completedCount = workerBookings.filter((b) => b.status === 'completed').length;
  const totalEarnings  = workerBookings
    .filter((b) => b.status === 'completed' && b.paymentStatus === 'paid')
    .reduce((sum, b) => sum + (b.priceQuoted ?? 0), 0);

  const filteredBookings = statusFilter === 'all'
    ? workerBookings
    : workerBookings.filter((b) => b.status === statusFilter);

  const AUTO_VERIFY_AT   = 999;
  const ordersCompleted  = profile?.ordersCompleted ?? 0;
  const verifyPct        = Math.min(100, (ordersCompleted / AUTO_VERIFY_AT) * 100);
  const ordersRemaining  = Math.max(0, AUTO_VERIFY_AT - ordersCompleted);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">

      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <p className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-1">
            Worker Dashboard
          </p>
          <h1 className="text-3xl font-bold text-gray-900">
            Hello, {user?.name?.split(' ')[0] ?? 'Worker'}!
          </h1>
          <p className="text-gray-400 text-sm mt-0.5">
            {profile?.categoryName
              ? `Service: ${profile.categoryName}`
              : 'Set your category in profile settings'}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <NotificationBell />
          <Link href="/worker-profile"
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl border
                           border-gray-200 text-gray-600 text-sm font-medium
                           hover:border-gray-300 transition-colors">
            <EditIcon className="w-4 h-4" />
            Edit Profile
          </Link>
          <button onClick={logout}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-xl border
                             border-gray-200 text-gray-500 text-sm font-medium
                             hover:border-gray-300 transition-colors">
            <LogoutIcon className="w-4 h-4" />
            Sign out
          </button>
        </div>
      </div>

      {/* Profile completion banner */}
      {!loading && profile && <ProfileBanner profile={profile} />}

      {/* Availability toggle */}
      {profile && (
        <div
          className={`rounded-2xl border-2 p-5 transition-all duration-300
                      ${profile.isAvailable
                        ? 'bg-green-50 border-green-300'
                        : 'bg-gray-50 border-gray-200'}`}
        >
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0
                              transition-all duration-300
                              ${profile.isAvailable ? 'bg-green-200' : 'bg-gray-200'}`}>
                <span className={`w-4 h-4 rounded-full transition-all duration-300
                                  ${profile.isAvailable
                                    ? 'bg-green-500 shadow-lg shadow-green-300'
                                    : 'bg-gray-400'}`} />
              </div>
              <div>
                <h3 className={`font-bold text-lg transition-colors
                                ${profile.isAvailable ? 'text-green-800' : 'text-gray-600'}`}>
                  {profile.isAvailable ? 'Available' : 'Unavailable'}
                </h3>
                <p className={`text-sm transition-colors
                               ${profile.isAvailable ? 'text-green-600' : 'text-gray-400'}`}>
                  {profile.isAvailable
                    ? 'Customers can see and book you right now.'
                    : 'You are hidden from all search results.'}
                </p>
              </div>
            </div>

            <button
              onClick={handleAvailability}
              disabled={toggling}
              className={`relative flex items-center gap-3 px-5 py-3 rounded-2xl font-bold
                          text-sm transition-all duration-200 shrink-0 select-none
                          disabled:opacity-60 disabled:cursor-not-allowed
                          ${profile.isAvailable
                            ? 'bg-green-500 hover:bg-green-600 text-white shadow-md shadow-green-200'
                            : 'bg-gray-300 hover:bg-gray-400 text-gray-700'}`}
            >
              <span className={`relative w-10 h-5 rounded-full transition-colors duration-300
                                ${profile.isAvailable ? 'bg-green-400' : 'bg-gray-400'}`}>
                <span className={`absolute top-0.5 w-4 h-4 bg-white rounded-full shadow
                                  transition-transform duration-300
                                  ${profile.isAvailable ? 'translate-x-5' : 'translate-x-0.5'}`} />
              </span>
              <span className="min-w-[80px] text-center">
                {toggling ? 'Updating…' : profile.isAvailable ? 'Turn Off' : 'Turn On'}
              </span>
            </button>
          </div>

          {profile.isAvailable && (
            <div className="mt-4 pt-4 border-t border-green-200 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
              <p className="text-green-600 text-xs font-medium">
                You are live — new booking requests will appear below.
              </p>
            </div>
          )}
        </div>
      )}

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[
          { label: 'Total Bookings', value: workerBookings.length, Icon: BookingIcon  },
          { label: 'New Requests',   value: pendingCount,           Icon: BellIcon     },
          { label: 'Completed',      value: completedCount,         Icon: CheckIcon    },
          { label: 'Paid Earnings',  value: formatPrice(totalEarnings), Icon: PaymentIcon },
        ].map(({ label, value, Icon }) => (
          <div key={label}
               className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 text-center">
            <div className="flex justify-center mb-2 text-gray-400">
              <Icon className="w-6 h-6" />
            </div>
            <p className="text-2xl font-bold text-gray-900">{value}</p>
            <p className="text-xs text-gray-400 font-medium mt-0.5">{label}</p>
          </div>
        ))}
      </div>

      {/* Auto-verification progress */}
      {profile && !profile.isVerified && (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
          <div className="flex items-center justify-between mb-2">
            <div>
              <div className="flex items-center gap-2">
                <VerifiedIcon className="w-4 h-4 text-gray-400" />
                <p className="font-semibold text-gray-900 text-sm">Verification Progress</p>
              </div>
              <p className="text-gray-400 text-xs mt-0.5">
                Auto-verified after {AUTO_VERIFY_AT} completed orders.
                Admin can also verify you manually.
              </p>
            </div>
            <span className="text-sm font-bold text-gray-700">
              {ordersCompleted} / {AUTO_VERIFY_AT}
            </span>
          </div>
          <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
            <div className="h-full bg-blue-500 rounded-full transition-all duration-500"
                 style={{ width: `${verifyPct}%` }} />
          </div>
          <p className="text-gray-400 text-xs mt-1.5">
            {ordersRemaining} order{ordersRemaining !== 1 ? 's' : ''} remaining.
          </p>
        </div>
      )}

      {/* Verified badge */}
      {profile?.isVerified && (
        <div className="flex items-center gap-3 px-5 py-3 bg-blue-50 border
                        border-blue-200 rounded-2xl">
          <VerifiedIcon className="w-5 h-5 text-blue-600 shrink-0" />
          <div>
            <p className="font-semibold text-blue-800 text-sm">Verified Professional</p>
            <p className="text-blue-600 text-xs">
              Your profile shows a verified badge to customers.
            </p>
          </div>
        </div>
      )}

      {/* ── Quick action cards ────────────────────────────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">

        {/* Job Board */}
        <Link
          href="/job-board"
          className="group block bg-white rounded-2xl border border-gray-100 shadow-sm
                     p-6 hover:shadow-md hover:border-blue-200 transition-all duration-200"
        >
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 bg-blue-100 rounded-2xl flex items-center
                            justify-center shrink-0">
              <ServicesIcon className="w-7 h-7 text-blue-600" />
            </div>
            <div className="flex-1">
              <h3 className="font-bold text-gray-900 text-lg mb-0.5">Job Board</h3>
              <p className="text-gray-500 text-sm">
                Browse open customer requests and send quotes.
              </p>
            </div>
            <ArrowRightIcon
              className="w-5 h-5 text-gray-300 group-hover:text-blue-500
                         group-hover:translate-x-0.5 transition-all shrink-0"
            />
          </div>
        </Link>

        {/* Customer Chats */}
        <Link
          href="/worker-chats"
          className="group block bg-white rounded-2xl border border-gray-100 shadow-sm
                     p-6 hover:shadow-md hover:border-purple-200 transition-all duration-200"
        >
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 bg-purple-100 rounded-2xl flex items-center
                            justify-center shrink-0">
              <svg className="w-7 h-7 text-purple-600" fill="none" viewBox="0 0 24 24"
                   stroke="currentColor" strokeWidth={1.75}>
                <path strokeLinecap="round" strokeLinejoin="round"
                  d="M20.25 8.511c.884.284 1.5 1.128 1.5 2.097v4.286c0 1.136-.847 2.1-1.98 2.193-.34.027-.68.052-1.02.072v3.091l-3-3c-1.354 0-2.694-.055-4.02-.163a2.115 2.115 0 01-.825-.242m9.345-8.334a2.126 2.126 0 00-.476-.095 48.64 48.64 0 00-8.048 0c-1.131.094-1.976 1.057-1.976 2.192v4.286c0 .837.46 1.58 1.155 1.951m9.345-8.334V6.637c0-1.621-1.152-3.026-2.76-3.235A48.455 48.455 0 0011.25 3c-2.115 0-4.198.137-6.24.402-1.608.209-2.76 1.614-2.76 3.235v6.226c0 1.621 1.152 3.026 2.76 3.235.577.075 1.157.14 1.74.194V21l4.155-4.155" />
              </svg>
            </div>
            <div className="flex-1">
              <h3 className="font-bold text-gray-900 text-lg mb-0.5">Customer Chats</h3>
              <p className="text-gray-500 text-sm">
                Discuss job details and agree on pricing.
              </p>
            </div>
            <ArrowRightIcon
              className="w-5 h-5 text-gray-300 group-hover:text-purple-500
                         group-hover:translate-x-0.5 transition-all shrink-0"
            />
          </div>
        </Link>
      </div>

      {/* Booking requests */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-100">
          <h2 className="font-bold text-gray-900 mb-3">Booking Requests</h2>
          <div className="flex gap-1 bg-gray-100 rounded-xl p-1">
            {[
              { id: 'pending',   label: `New (${pendingCount})`   },
              { id: 'accepted',  label: 'Accepted'                },
              { id: 'completed', label: `Done (${completedCount})`},
              { id: 'all',       label: 'All'                     },
            ].map(({ id, label }) => (
              <button
                key={id}
                onClick={() => setStatusFilter(id)}
                className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition-colors
                            ${statusFilter === id
                              ? 'bg-white text-gray-900 shadow-sm'
                              : 'text-gray-500 hover:text-gray-700'}`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {workerBookingsLoading ? (
          <div className="flex justify-center py-12">
            <LoadingSpinner size="md" label="Loading requests…" />
          </div>
        ) : filteredBookings.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <BookingIcon className="w-10 h-10 text-gray-200 mx-auto mb-3" />
            <p className="font-medium text-gray-500">
              {statusFilter === 'pending' ? 'No new requests' : `No ${statusFilter} bookings`}
            </p>
            {statusFilter === 'pending' && !profile?.isAvailable && (
              <p className="text-sm text-gray-400 mt-1">
                Turn on availability above to start receiving requests.
              </p>
            )}
          </div>
        ) : (
          <div className="divide-y divide-gray-50">
            {filteredBookings.map((booking) => {
              const statusInfo = STATUS_STYLES[booking.status] ?? STATUS_STYLES.pending;
              const isActing   = actionId === booking.id;

              return (
                <div key={booking.id} className="p-5 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-bold text-gray-900">{booking.customerName}</h3>
                        <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold
                                          ${statusInfo.color}`}>
                          {statusInfo.label}
                        </span>
                      </div>
                      <p className="text-gray-500 text-sm">{booking.categoryName}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-bold text-gray-900">{formatPrice(booking.priceQuoted)}</p>
                      <p className={`text-xs ${
                        booking.paymentStatus === 'paid' ? 'text-green-600' : 'text-gray-400'
                      }`}>
                        {booking.paymentStatus === 'paid' ? 'Paid' : 'Unpaid'}
                      </p>
                    </div>
                  </div>

                  <div className="text-sm space-y-1 text-gray-600">
                    {booking.scheduledAt && (
                      <p>
                        <span className="text-gray-400">Date: </span>
                        {formatDateTime(booking.scheduledAt)}
                      </p>
                    )}
                    {booking.address && (
                      <p className="truncate">
                        <span className="text-gray-400">Address: </span>
                        {booking.address}
                      </p>
                    )}
                    {booking.description && (
                      <p className="line-clamp-2">
                        <span className="text-gray-400">Job: </span>
                        {booking.description}
                      </p>
                    )}
                  </div>

                  {booking.status === 'pending' && (
                    <div className="flex gap-2">
                      <button
                        onClick={() => doAction(acceptBooking, booking.id, booking)}
                        disabled={isActing}
                        className="flex-1 py-2.5 bg-green-600 hover:bg-green-700 text-white
                                   text-sm font-semibold rounded-xl transition-colors
                                   disabled:opacity-50 flex items-center justify-center gap-2"
                      >
                        {isActing ? (
                          <LoadingSpinner size="xs" />
                        ) : (
                          <><CheckIcon className="w-4 h-4" /> Accept</>
                        )}
                      </button>
                      <button
                        onClick={() => doAction(rejectBooking, booking.id, booking)}
                        disabled={isActing}
                        className="flex-1 py-2.5 border-2 border-red-200 text-red-600
                                   text-sm font-semibold rounded-xl hover:bg-red-50
                                   transition-colors disabled:opacity-50"
                      >
                        Decline
                      </button>
                    </div>
                  )}

                  {booking.status === 'accepted' && (
                    <button
                      onClick={() => doAction(completeBooking, booking.id, booking)}
                      disabled={isActing}
                      className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white
                                 text-sm font-semibold rounded-xl transition-colors
                                 disabled:opacity-50 flex items-center justify-center gap-2"
                    >
                      {isActing ? <LoadingSpinner size="xs" /> : 'Mark as Completed'}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}