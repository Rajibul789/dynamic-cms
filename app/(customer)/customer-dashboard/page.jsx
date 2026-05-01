'use client';
import { BookingIcon, ServicesIcon, ArrowRightIcon } from '@/components/icons';
import { useEffect }          from 'react';
import Link                   from 'next/link';
import { usePublicAuthStore } from '@/store/publicAuthStore';
import { useUserStore }       from '@/store/userStore';
import NearbyWorkers          from '@/components/public/NearbyWorkers';
import LoadingSpinner         from '@/components/shared/LoadingSpinner';
import NotificationBell       from '@/components/public/NotificationBell';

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

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <p className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-1">
            Customer Dashboard
          </p>
          <h1 className="text-3xl font-bold text-gray-900">
            Welcome back, {user?.name?.split(' ')[0] ?? 'there'}! 👋
          </h1>
          <p className="text-gray-400 mt-1 text-sm">
            Find skilled professionals near you.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <NotificationBell />
          <Link
            href="/services"
            className="px-5 py-2.5 rounded-xl text-white text-sm font-semibold
                       flex items-center gap-2 transition-all shadow-md btn-brand"
            style={{ backgroundColor: 'var(--color-brand, #2563eb)' }}
          >
            🔍 Find Services
          </Link>
          <button
            onClick={logout}
            className="px-4 py-2.5 rounded-xl border border-gray-200 text-gray-500
                       hover:border-gray-300 text-sm font-medium transition-colors"
          >
            Sign out
          </button>
        </div>
      </div>

      {/* Quick stats */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
        {[
          { label: 'Workers Available', value: publicWorkers.length,                                        icon: '👷' },
          { label: 'Categories',        value: [...new Set(publicWorkers.map(w => w.categoryId))].length,   icon: '🗂'  },
          { label: 'Verified Pros',     value: publicWorkers.filter(w => w.isVerified).length,              icon: '✅' },
        ].map(({ label, value, icon }) => (
          <div key={label} className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
            <p className="text-3xl mb-2">{icon}</p>
            <p className="text-2xl font-bold text-gray-900">{value}</p>
            <p className="text-xs text-gray-400 font-medium mt-0.5">{label}</p>
          </div>
        ))}
      </div>

      {/* Quick Actions */}
<div className="grid grid-cols-1 sm:grid-cols-2 gap-4">

  {/* Job Requests card */}
  <Link
    href="/job-requests"
    className="group bg-white rounded-2xl border border-gray-100 shadow-sm p-6
               hover:shadow-md hover:border-blue-200 transition-all duration-200"
  >
    <div className="flex items-center justify-between mb-3">
      <div className="w-12 h-12 bg-blue-100 rounded-2xl flex items-center justify-center">
        <BookingIcon className="w-6 h-6 text-blue-600" />
      </div>
      <ArrowRightIcon className="w-5 h-5 text-gray-300 group-hover:text-blue-500
                                  group-hover:translate-x-0.5 transition-all" />
    </div>
    <h3 className="font-bold text-gray-900 mb-1">My Job Requests</h3>
    <p className="text-gray-500 text-sm leading-relaxed">
      Post a request, compare worker quotes, and book at the best price.
    </p>
  </Link>

  {/* Book a Service card */}
  <Link
    href="/services"
    className="group bg-white rounded-2xl border border-gray-100 shadow-sm p-6
               hover:shadow-md hover:border-blue-200 transition-all duration-200"
  >
    <div className="flex items-center justify-between mb-3">
      <div className="w-12 h-12 bg-emerald-100 rounded-2xl flex items-center justify-center">
        <ServicesIcon className="w-6 h-6 text-emerald-600" />
      </div>
      <ArrowRightIcon className="w-5 h-5 text-gray-300 group-hover:text-emerald-500
                                  group-hover:translate-x-0.5 transition-all" />
    </div>
    <h3 className="font-bold text-gray-900 mb-1">Browse Workers</h3>
    <p className="text-gray-500 text-sm leading-relaxed">
      Find available professionals near you and book directly.
    </p>
  </Link>
</div>

      {/* Workers near you */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-bold text-gray-900">Workers Near You</h2>
          <Link
            href="/services"
            className="text-sm font-semibold hover:underline text-brand"
            style={{ color: 'var(--color-brand, #2563eb)' }}
          >
            View all →
          </Link>
        </div>
        {publicWorkersLoading ? (
          <div className="flex justify-center py-8">
            <LoadingSpinner size="md" label="Finding workers…" />
          </div>
        ) : (
          <NearbyWorkers workers={publicWorkers} maxVisible={6} compact />
        )}
      </div>
    </div>
  );
}