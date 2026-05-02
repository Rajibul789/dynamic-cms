'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import { getCurrentPosition, sortWorkersByDistance } from '@/lib/location';
import WorkerCard                                     from '@/components/public/WorkerCard';
import BookingModal                                   from '@/components/public/BookingModal';
import { usePublicAuthStore }                         from '@/store/publicAuthStore';
import { LocationIcon, ArrowRightIcon }               from '@/components/icons';

export default function NearbyWorkers({
  workers    = [],
  maxVisible = 12,
  compact    = false,
  radiusKm   = 100,
  onBook,     // Optional: parent overrides the default booking handler
}) {
  const { user } = usePublicAuthStore();

  const [userLocation,    setUserLocation]    = useState(null);
  const [locationError,   setLocationError]   = useState(null);
  const [locationLoading, setLocationLoading] = useState(false);
  const [categoryFilter,  setCategoryFilter]  = useState('all');
  const [sortMode,        setSortMode]        = useState('distance');

  // BookingModal state — wired in Part 5
  const [bookingWorker,   setBookingWorker]   = useState(null);

  // Silently attempt geolocation on mount
  useEffect(() => {
    requestLocation(true);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function requestLocation(silent = false) {
    if (locationLoading) return;
    setLocationLoading(true);
    try {
      const pos = await getCurrentPosition();
      setUserLocation(pos);
      setLocationError(null);
    } catch (err) {
      if (!silent) setLocationError(err.message);
      setSortMode('rating'); // Fall back to rating sort
    } finally {
      setLocationLoading(false);
    }
  }

  /**
   * Default booking handler:
   *  - Not logged in → redirect to login
   *  - Logged in as customer → open BookingModal
   *  - Logged in as worker/admin → no-op (they cannot book)
   *
   * Parent can override by passing onBook prop.
   */
  const handleBook = useCallback((worker) => {
    // Parent override (e.g. from job-request flow)
    if (onBook) {
      onBook(worker);
      return;
    }

    if (!user) {
      window.location.href = '/auth/login?redirect=/services';
      return;
    }

    if (user.role !== 'customer') return;

    setBookingWorker(worker);
  }, [user, onBook]);

  // Memoized processed + sorted + filtered worker list
  const processedWorkers = useMemo(() => {
    let list = [...workers];

    if (categoryFilter !== 'all') {
      list = list.filter((w) => w.categoryId === categoryFilter);
    }

    if (userLocation && sortMode === 'distance') {
      list = sortWorkersByDistance(list, userLocation.lat, userLocation.lng);
    } else if (sortMode === 'rating') {
      list = [...list].sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
    } else if (sortMode === 'price') {
      list = [...list].sort(
        (a, b) => (a.pricePerHour ?? 0) - (b.pricePerHour ?? 0),
      );
    }

    return list.slice(0, maxVisible);
  }, [workers, categoryFilter, userLocation, sortMode, maxVisible]);

  const uniqueCategories = useMemo(() => [
    ...new Map(
      workers
        .filter((w) => w.categoryId && w.categoryName)
        .map((w) => [w.categoryId, { id: w.categoryId, name: w.categoryName }]),
    ).values(),
  ], [workers]);

  if (workers.length === 0) {
    return (
      <div className="py-16 text-center">
        <div className="w-14 h-14 bg-gray-100 rounded-2xl flex items-center justify-center
                        mx-auto mb-4">
          <LocationIcon className="w-7 h-7 text-gray-400" />
        </div>
        <p className="font-semibold text-gray-500 text-lg">No workers available right now</p>
        <p className="text-gray-400 text-sm mt-1">Check back soon — more are joining!</p>
      </div>
    );
  }

  return (
    <div className="space-y-5">

      {/* Location status banners */}
      {!userLocation && !locationLoading && (
        <div className="flex items-center justify-between flex-wrap gap-3 px-4 py-3
                        bg-blue-50 border border-blue-200 rounded-xl">
          <div className="flex items-center gap-2">
            <LocationIcon className="w-5 h-5 text-blue-600 shrink-0" />
            <div>
              <p className="font-semibold text-blue-800 text-sm">
                {locationError ? 'Location unavailable' : 'Share your location?'}
              </p>
              <p className="text-blue-600 text-xs">
                {locationError
                  ? 'Workers sorted by rating instead.'
                  : 'See the workers closest to you first.'}
              </p>
            </div>
          </div>
          <button
            onClick={() => requestLocation(false)}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700
                       text-white text-sm font-semibold rounded-xl transition-colors"
          >
            <LocationIcon className="w-4 h-4" />
            Share Location
          </button>
        </div>
      )}

      {locationLoading && (
        <div className="flex items-center gap-3 px-4 py-3 bg-blue-50 border
                        border-blue-200 rounded-xl">
          <span className="w-5 h-5 border-2 border-blue-300 border-t-blue-600
                           rounded-full animate-spin shrink-0" />
          <p className="text-blue-700 text-sm font-medium">Detecting your location…</p>
        </div>
      )}

      {userLocation && (
        <div className="flex items-center gap-2 px-4 py-2.5 bg-green-50 border
                        border-green-200 rounded-xl">
          <LocationIcon className="w-4 h-4 text-green-600 shrink-0" />
          <p className="text-green-700 text-sm font-medium flex-1">
            Showing workers nearest to you
          </p>
          <button
            onClick={() => { setUserLocation(null); setSortMode('rating'); }}
            className="text-green-500 hover:text-green-700 text-xs font-medium transition-colors"
          >
            Clear
          </button>
        </div>
      )}

      {/* Filters + sort controls */}
      <div className="flex flex-wrap gap-3 items-center">
        {uniqueCategories.length > 1 && (
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-2 border border-gray-200 rounded-xl text-sm text-gray-700
                       focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
          >
            <option value="all">All categories</option>
            {uniqueCategories.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        )}

        <div className="flex gap-1 bg-gray-100 rounded-xl p-1 ml-auto">
          {[
            { id: 'distance', label: 'Nearest',      disabled: !userLocation },
            { id: 'rating',   label: 'Top Rated'                             },
            { id: 'price',    label: 'Lowest Price'                          },
          ].map(({ id, label, disabled }) => (
            <button
              key={id}
              onClick={() => !disabled && setSortMode(id)}
              disabled={!!disabled}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors
                          ${sortMode === id
                            ? 'bg-white text-gray-900 shadow-sm'
                            : disabled
                            ? 'text-gray-300 cursor-not-allowed'
                            : 'text-gray-500 hover:text-gray-700'}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <p className="text-sm text-gray-400">
        Showing {processedWorkers.length} of {workers.length} available workers
      </p>

      {/* Worker grid */}
      {compact ? (
        <div className="space-y-3">
          {processedWorkers.map((worker) => (
            <WorkerCard
              key={worker.id}
              worker={worker}
              compact
              onBook={handleBook}
            />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {processedWorkers.map((worker) => (
            <WorkerCard
              key={worker.id}
              worker={worker}
              onBook={handleBook}
            />
          ))}
        </div>
      )}

      {/* Booking Modal — opens when customer clicks "Book Now" on a WorkerCard */}
      {bookingWorker && (
        <BookingModal
          worker={bookingWorker}
          onClose={() => setBookingWorker(null)}
        />
      )}
    </div>
  );
}