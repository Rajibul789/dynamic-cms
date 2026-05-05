'use client';

import { useEffect, useMemo }  from 'react';
import Link                    from 'next/link';
import { usePublicAuthStore }  from '@/store/publicAuthStore';
import { useUserStore }        from '@/store/userStore';
import NearbyWorkers           from '@/components/public/NearbyWorkers';
import NotificationBell        from '@/components/public/NotificationBell';
import LoadingSpinner          from '@/components/shared/LoadingSpinner';
import {
  BookingIcon, ServicesIcon, ArrowRightIcon,
  LogoutIcon, UserIcon,
}                              from '@/components/icons';

export default function CustomerDashboardPage() {
  const { user, logout } = usePublicAuthStore();

  const {
    publicWorkers,
    publicWorkersLoading,
    subscribePublicWorkers,
    unsubscribePublicWorkers,
  } = useUserStore();

  useEffect(() => {
    subscribePublicWorkers();
    return () => unsubscribePublicWorkers();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /**
   * PART 4: If the user has a stored location in their profile, pre-sort
   * workers by distance before passing them to NearbyWorkers. This means
   * the dashboard shows nearest workers immediately without GPS re-detection.
   */
  const workersForDisplay = useMemo(() => {
    const storedLat = user?.location?.lat;
    const storedLng = user?.location?.lng;

    if (!storedLat || !storedLng || publicWorkers.length === 0) {
      return publicWorkers;
    }

    // Attach distance and sort — NearbyWorkers will also do this, but
    // having it pre-sorted here means the first render is already correct.
    return [...publicWorkers]
      .map((w) => {
        if (!w.location?.lat || !w.location?.lng) {
          return { ...w, distance: Infinity };
        }
        const dLat  = ((w.location.lat - storedLat) * Math.PI) / 180;
        const dLng  = ((w.location.lng - storedLng) * Math.PI) / 180;
        const a     =
          Math.sin(dLat / 2) ** 2 +
          Math.cos((storedLat * Math.PI) / 180) *
            Math.cos((w.location.lat * Math.PI) / 180) *
            Math.sin(dLng / 2) ** 2;
        const km    = 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        return { ...w, distance: km };
      })
      .sort((a, b) => (a.distance ?? Infinity) - (b.distance ?? Infinity));
  }, [publicWorkers, user?.location?.lat, user?.location?.lng]);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-8">

      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <p className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-1">
            Customer Dashboard
          </p>
          <h1 className="text-3xl font-bold text-gray-900">
            Welcome back, {user?.name?.split(' ')[0] ?? 'there'}!
          </h1>
          <p className="text-gray-400 mt-1 text-sm">
            Find skilled professionals and manage your service requests.
            {user?.location?.address && (
              <span className="ml-1 text-blue-500 font-medium">
                📍 {user.location.address}
              </span>
            )}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <NotificationBell />
          <button
            onClick={logout}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl border
                       border-gray-200 text-gray-500 hover:border-gray-300
                       text-sm font-medium transition-colors"
          >
            <LogoutIcon className="w-4 h-4" />
            Sign out
          </button>
        </div>
      </div>

      {/* Quick stats */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
        {[
          {
            label: 'Workers Available',
            value: publicWorkers.length,
            icon:  <UserIcon className="w-5 h-5 text-blue-500" />,
            bg:    'bg-blue-50',
          },
          {
            label: 'Categories',
            value: [...new Set(publicWorkers.map((w) => w.categoryId))].length,
            icon:  <ServicesIcon className="w-5 h-5 text-emerald-500" />,
            bg:    'bg-emerald-50',
          },
          {
            label: 'Verified Pros',
            value: publicWorkers.filter((w) => w.isVerified).length,
            icon:  (
              <svg className="w-5 h-5 text-purple-500" fill="none"
                   viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
                <path strokeLinecap="round" strokeLinejoin="round"
                  d="M9 12.75L11.25 15 15 9.75M21 12c0 1.268-.63 2.39-1.593
                     3.068a3.745 3.745 0 01-1.043 3.296 3.745 3.745 0 01-3.296
                     1.043A3.745 3.745 0 0112 21c-1.268 0-2.39-.63-3.068-1.593a3.746
                     3.746 0 01-3.296-1.043 3.745 3.745 0 01-1.043-3.296A3.745 3.745
                     0 013 12c0-1.268.63-2.39 1.593-3.068a3.745 3.745 0 011.043-3.296
                     3.746 3.746 0 013.296-1.043A3.746 3.746 0 0112 3c1.268 0 2.39.63
                     3.068 1.593a3.746 3.746 0 013.296 1.043 3.746 3.746 0 011.043
                     3.296A3.745 3.745 0 0121 12z" />
              </svg>
            ),
            bg: 'bg-purple-50',
          },
        ].map(({ label, value, icon, bg }) => (
          <div key={label}
               className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
            <div className={`w-10 h-10 ${bg} rounded-xl flex items-center
                            justify-center mb-3`}>
              {icon}
            </div>
            <p className="text-2xl font-bold text-gray-900">{value}</p>
            <p className="text-xs text-gray-400 font-medium mt-0.5">{label}</p>
          </div>
        ))}
      </div>

      {/* Quick actions */}
      <div>
        <p className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-4">
          Quick Actions
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">

          {/* Job Requests */}
          <Link href="/job-requests"
                className="group bg-white rounded-2xl border border-gray-100 shadow-sm
                           p-6 hover:shadow-md hover:border-blue-200 transition-all">
            <div className="flex items-center justify-between mb-3">
              <div className="w-12 h-12 bg-blue-100 rounded-2xl flex items-center
                              justify-center">
                <BookingIcon className="w-6 h-6 text-blue-600" />
              </div>
              <ArrowRightIcon className="w-5 h-5 text-gray-300 group-hover:text-blue-500
                                         group-hover:translate-x-0.5 transition-all" />
            </div>
            <h3 className="font-bold text-gray-900 mb-1">My Job Requests</h3>
            <p className="text-gray-500 text-sm leading-relaxed">
              Post a request, compare quotes, and book.
            </p>
          </Link>

          {/* Browse Workers */}
          <Link href="/services"
                className="group bg-white rounded-2xl border border-gray-100 shadow-sm
                           p-6 hover:shadow-md hover:border-emerald-200 transition-all">
            <div className="flex items-center justify-between mb-3">
              <div className="w-12 h-12 bg-emerald-100 rounded-2xl flex items-center
                              justify-center">
                <ServicesIcon className="w-6 h-6 text-emerald-600" />
              </div>
              <ArrowRightIcon className="w-5 h-5 text-gray-300 group-hover:text-emerald-500
                                         group-hover:translate-x-0.5 transition-all" />
            </div>
            <h3 className="font-bold text-gray-900 mb-1">Browse Workers</h3>
            <p className="text-gray-500 text-sm leading-relaxed">
              Find professionals near you and book directly.
            </p>
          </Link>

          {/* My Chats */}
          <Link href="/chats"
                className="group bg-white rounded-2xl border border-gray-100 shadow-sm
                           p-6 hover:shadow-md hover:border-purple-200 transition-all">
            <div className="flex items-center justify-between mb-3">
              <div className="w-12 h-12 bg-purple-100 rounded-2xl flex items-center
                              justify-center">
                <svg className="w-6 h-6 text-purple-600" fill="none"
                     viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
                  <path strokeLinecap="round" strokeLinejoin="round"
                    d="M20.25 8.511c.884.284 1.5 1.128 1.5 2.097v4.286c0 1.136-.847
                       2.1-1.98 2.193-.34.027-.68.052-1.02.072v3.091l-3-3c-1.354
                       0-2.694-.055-4.02-.163a2.115 2.115 0 01-.825-.242m9.345-8.334a2.126
                       2.126 0 00-.476-.095 48.64 48.64 0 00-8.048 0c-1.131.094-1.976
                       1.057-1.976 2.192v4.286c0 .837.46 1.58 1.155 1.951m9.345-8.334V6.637
                       c0-1.621-1.152-3.026-2.76-3.235A48.455 48.455 0 0011.25 3c-2.115
                       0-4.198.137-6.24.402-1.608.209-2.76 1.614-2.76 3.235v6.226c0 1.621
                       1.152 3.026 2.76 3.235.577.075 1.157.14 1.74.194V21l4.155-4.155" />
                </svg>
              </div>
              <ArrowRightIcon className="w-5 h-5 text-gray-300 group-hover:text-purple-500
                                         group-hover:translate-x-0.5 transition-all" />
            </div>
            <h3 className="font-bold text-gray-900 mb-1">My Chats</h3>
            <p className="text-gray-500 text-sm leading-relaxed">
              Discuss job details and agree on prices.
            </p>
          </Link>
        </div>
      </div>

      {/* Nearby workers
          PART 4: Pass pre-sorted workers so the first render already shows
          nearest workers. NearbyWorkers will also detect GPS if no location
          is stored yet, which persists it for future visits. */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-xl font-bold text-gray-900">
              {user?.location ? 'Workers Near You' : 'Available Workers'}
            </h2>
            {user?.location?.address && (
              <p className="text-sm text-gray-400 mt-0.5">
                Near {user.location.address}
              </p>
            )}
          </div>
          <Link href="/services"
                className="text-sm font-semibold text-blue-600 hover:underline">
            View all →
          </Link>
        </div>

        {publicWorkersLoading ? (
          <div className="flex justify-center py-10">
            <LoadingSpinner size="md" label="Finding workers…" />
          </div>
        ) : (
          /**
           * Pass initialLocation so NearbyWorkers uses it immediately
           * instead of waiting for GPS detection.
           */
          <NearbyWorkers
            workers={workersForDisplay}
            maxVisible={6}
            compact
            initialLocation={user?.location ?? null}
          />
        )}
      </div>
    </div>
  );
}