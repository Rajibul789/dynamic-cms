'use client';

import { useEffect, useState }          from 'react';
import { useUserStore }                 from '@/store/userStore';
import NearbyWorkers                    from '@/components/public/NearbyWorkers';

export default function ServicesPage() {
  const {
    publicWorkers,
    publicWorkersLoading,
    subscribePublicWorkers,
    unsubscribePublicWorkers,
  } = useUserStore();

  const [search, setSearch] = useState('');

  useEffect(() => {
    subscribePublicWorkers();
    return () => unsubscribePublicWorkers();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const filtered = search
    ? publicWorkers.filter(
        (w) =>
          w.name.toLowerCase().includes(search.toLowerCase()) ||
          (w.categoryName ?? '').toLowerCase().includes(search.toLowerCase()) ||
          (w.bio ?? '').toLowerCase().includes(search.toLowerCase()),
      )
    : publicWorkers;

  return (
    <div className="section-padding">
      <div className="section-wrapper space-y-8">

        {/* Header */}
        <div className="text-center max-w-2xl mx-auto">
          <h1 className="text-4xl sm:text-5xl font-extrabold text-gray-900
                          tracking-tight mb-4">
            Find Skilled Professionals
          </h1>
          <p className="text-gray-500 text-lg leading-relaxed">
            Book trusted, verified workers for any task — sorted by distance from you.
          </p>
        </div>

        {/* Search */}
        <div className="max-w-lg mx-auto relative">
          <svg
            className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400"
            fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}
          >
            <path strokeLinecap="round" strokeLinejoin="round"
              d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" />
          </svg>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, category, or skill…"
            className="w-full pl-12 pr-10 py-4 rounded-2xl border-2 border-gray-200
                       text-gray-900 text-base focus:outline-none focus:border-blue-400
                       transition-colors shadow-sm"
          />
          {search && (
            <button
              onClick={() => setSearch('')}
              className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400
                         hover:text-gray-600 text-xl leading-none"
            >
              ×
            </button>
          )}
        </div>

        {/* Platform stats */}
        <div className="flex items-center justify-center gap-8 flex-wrap">
          {[
            { value: publicWorkers.length,                                              label: 'Available Workers' },
            { value: [...new Set(publicWorkers.map((w) => w.categoryId))].length,       label: 'Categories'        },
            { value: publicWorkers.filter((w) => w.isVerified).length,                 label: 'Verified Pros'     },
          ].map(({ value, label }) => (
            <div key={label} className="text-center">
              <p className="text-2xl font-extrabold text-gray-900">{value}</p>
              <p className="text-xs text-gray-400 font-medium">{label}</p>
            </div>
          ))}
        </div>

        {/* Workers */}
        {publicWorkersLoading ? (
          <div className="py-16 text-center">
            <div className="w-12 h-12 border-4 border-blue-200 border-t-blue-600
                            rounded-full animate-spin mx-auto mb-3" />
            <p className="text-gray-400">Finding professionals near you…</p>
          </div>
        ) : (
          <NearbyWorkers workers={filtered} maxVisible={18} radiusKm={100} />
        )}
      </div>
    </div>
  );
}