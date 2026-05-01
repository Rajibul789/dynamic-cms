'use client';

import { useEffect, useState }  from 'react';
import { useUserStore }         from '@/store/userStore';
import { useToast }             from '@/components/shared/Toast';
import LoadingSpinner           from '@/components/shared/LoadingSpinner';
import { VerifiedIcon }         from '@/components/icons';

function Stars({ rating }) {
  return (
    <div className="flex items-center gap-0.5">
      {[1,2,3,4,5].map((s) => (
        <svg key={s}
             className={`w-3.5 h-3.5 ${s <= Math.round(rating) ? 'text-amber-400' : 'text-admin-border'}`}
             fill="currentColor" viewBox="0 0 20 20">
          <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z"/>
        </svg>
      ))}
      <span className="text-admin-muted text-xs ml-1">{(rating ?? 0).toFixed(1)}</span>
    </div>
  );
}

function formatDate(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric',
  });
}

export default function WorkersAdminPage() {
  const {
    allWorkers,
    allWorkersLoading,
    fetchAllWorkers,
    verifyWorker,
    setWorkerAvailability,
  } = useUserStore();
  const toast = useToast((s) => s.show);

  const [search,         setSearch]         = useState('');
  const [availFilter,    setAvailFilter]    = useState('all');
  const [verifiedFilter, setVerifiedFilter] = useState('all');

  useEffect(() => {
    fetchAllWorkers();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const filtered = allWorkers.filter((w) => {
    const matchSearch =
      !search ||
      w.name.toLowerCase().includes(search.toLowerCase()) ||
      w.email.toLowerCase().includes(search.toLowerCase()) ||
      (w.categoryName ?? '').toLowerCase().includes(search.toLowerCase());
    const matchAvail =
      availFilter === 'all' ||
      (availFilter === 'available'   && w.isAvailable) ||
      (availFilter === 'unavailable' && !w.isAvailable);
    const matchVerified =
      verifiedFilter === 'all' ||
      (verifiedFilter === 'verified'   && w.isVerified) ||
      (verifiedFilter === 'unverified' && !w.isVerified);
    return matchSearch && matchAvail && matchVerified;
  });

  const pendingVerification = allWorkers.filter((w) => !w.isVerified).length;

  async function handleVerify(worker) {
    try {
      await verifyWorker(worker.id);
      toast(`${worker.name} verified ✓`, 'success');
    } catch (err) {
      toast(err.message ?? 'Verification failed.', 'error');
    }
  }

  async function handleToggleAvailability(worker) {
    try {
      await setWorkerAvailability(worker.id, !worker.isAvailable);
      toast(
        `${worker.name} marked as ${!worker.isAvailable ? 'available' : 'unavailable'}.`,
        'success',
      );
    } catch (err) {
      toast(err.message ?? 'Update failed.', 'error');
    }
  }

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">

      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-bold text-admin-text">Workers</h1>
          <p className="text-admin-muted text-sm mt-0.5">
            {allWorkers.length} registered worker{allWorkers.length !== 1 ? 's' : ''}
            {pendingVerification > 0 && (
              <span className="ml-2 px-2 py-0.5 rounded-full text-xs font-semibold
                               bg-amber-500/20 text-amber-400 border border-amber-500/20">
                {pendingVerification} pending verification
              </span>
            )}
          </p>
        </div>
        <button
          onClick={fetchAllWorkers}
          className="px-4 py-2.5 bg-admin-card border border-admin-border rounded-xl
                     text-admin-muted hover:text-admin-text text-sm font-medium transition-colors"
        >
          Refresh
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-0 max-w-sm">
          <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-admin-muted"
               fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round"
              d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" />
          </svg>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, email, category…"
            className="w-full pl-9 pr-4 py-2.5 bg-admin-card border border-admin-border
                       rounded-xl text-admin-text text-sm placeholder-admin-muted/40
                       focus:outline-none focus:ring-2 focus:ring-brand-500"
          />
        </div>
        <select
          value={availFilter}
          onChange={(e) => setAvailFilter(e.target.value)}
          className="px-3 py-2.5 bg-admin-card border border-admin-border rounded-xl
                     text-admin-text text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
        >
          <option value="all">All availability</option>
          <option value="available">Available</option>
          <option value="unavailable">Unavailable</option>
        </select>
        <select
          value={verifiedFilter}
          onChange={(e) => setVerifiedFilter(e.target.value)}
          className="px-3 py-2.5 bg-admin-card border border-admin-border rounded-xl
                     text-admin-text text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
        >
          <option value="all">All verification</option>
          <option value="verified">Verified</option>
          <option value="unverified">Unverified</option>
        </select>
      </div>

      {/* Loading */}
      {allWorkersLoading && (
        <div className="flex justify-center py-16">
          <LoadingSpinner size="lg" label="Loading workers…" />
        </div>
      )}

      {/* Empty */}
      {!allWorkersLoading && filtered.length === 0 && (
        <div className="bg-admin-card border border-admin-border rounded-2xl p-12 text-center">
          <p className="text-5xl mb-4">👷</p>
          <p className="text-admin-muted">
            {search ? 'No workers match the search' : 'No workers registered yet'}
          </p>
        </div>
      )}

      {/* Grid */}
      {!allWorkersLoading && filtered.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((worker) => (
            <div
              key={worker.id}
              className="bg-admin-card border border-admin-border rounded-2xl p-5 space-y-4
                         hover:border-white/10 transition-colors"
            >
              {/* Worker header */}
              <div className="flex items-start gap-3">
                <div className="w-12 h-12 rounded-2xl overflow-hidden bg-admin-bg
                                border border-admin-border shrink-0">
                  {worker.profileImageUrl ? (
                    <img src={worker.profileImageUrl} alt={worker.name}
                         className="w-full h-full object-cover"
                         onError={(e) => { e.target.style.display = 'none'; }} />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-2xl">
                      👷
                    </div>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-semibold text-admin-text truncate">{worker.name}</h3>
                    {worker.isVerified && (
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-bold
                                       bg-brand-600/20 text-brand-400 border border-brand-500/20">
                        ✓ VERIFIED
                      </span>
                    )}
                  </div>
                  <p className="text-admin-muted text-xs truncate">{worker.email}</p>
                </div>
              </div>

              {/* Details */}
              <div className="space-y-1.5 text-sm">
                <div className="flex items-center gap-2">
                  <span className="text-admin-muted">Category:</span>
                  <span className="text-admin-text font-medium">
                    {worker.categoryName || '—'}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-admin-muted">Rating:</span>
                  <Stars rating={worker.rating ?? 0} />
                  <span className="text-admin-muted text-xs">
                    ({worker.reviewCount ?? 0})
                  </span>
                </div>
                {worker.pricePerHour > 0 && (
                  <div className="flex items-center gap-2">
                    <span className="text-admin-muted">Rate:</span>
                    <span className="text-admin-text font-medium">
                      ₹{worker.pricePerHour}/hr
                    </span>
                  </div>
                )}
                {typeof worker.ordersCompleted === 'number' && (
                  <div className="flex items-center gap-2">
                    <span className="text-admin-muted">Orders:</span>
                    <span className="text-admin-text font-medium">
                      {worker.ordersCompleted}
                      {worker.ordersCompleted >= 999
                        ? ' — Auto-verified'
                        : ` / 999 to auto-verify`}
                    </span>
                  </div>
                )}
                <div className="flex items-center gap-2">
                  <span className="text-admin-muted">Location:</span>
                  <span className={worker.location?.lat ? 'text-emerald-400' : 'text-red-400/70'}>
                    {worker.location?.lat ? '📍 Set' : 'Not set'}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-admin-muted">Joined:</span>
                  <span className="text-admin-text">{formatDate(worker.createdAt)}</span>
                </div>
              </div>

              {/* Bio snippet */}
              {worker.bio && (
                <p className="text-admin-muted text-xs leading-relaxed line-clamp-2
                               border-t border-admin-border pt-3">
                  {worker.bio}
                </p>
              )}

              {/* Status badges */}
              <div className="flex gap-2 flex-wrap">
                <span className={`px-2.5 py-1 rounded-full text-xs font-semibold border
                                  ${worker.isAvailable
                                    ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                                    : 'bg-gray-500/10    text-gray-400    border-gray-500/20'}`}>
                  {worker.isAvailable ? 'Available' : 'Unavailable'}
                </span>
              </div>

              {/* Actions */}
              <div className="flex gap-2 flex-wrap border-t border-admin-border pt-3">
                {!worker.isVerified && (
                  <button
                    onClick={() => handleVerify(worker)}
                    className="flex-1 py-2 text-xs font-semibold rounded-xl
                               bg-brand-600/15 border border-brand-500/30 text-brand-400
                               hover:bg-brand-600/25 transition-colors"
                    title="Grant verified badge — does not affect login access"
                  >
                    <VerifiedIcon className="w-3.5 h-3.5 inline mr-1" />
                    Grant Verified Badge
                  </button>
                )}
                {worker.isVerified && (
                  <div className="flex-1 py-2 text-xs font-semibold rounded-xl
                                  bg-emerald-500/10 border border-emerald-500/20 text-emerald-400
                                  text-center">
                    <VerifiedIcon className="w-3.5 h-3.5 inline mr-1" />
                    Verified
                  </div>
                )}
                <button
                  onClick={() => handleToggleAvailability(worker)}
                  className={`flex-1 py-2 text-xs font-medium rounded-xl border transition-colors
                              ${worker.isAvailable
                                ? 'bg-admin-bg border-admin-border text-admin-muted hover:text-admin-text'
                                : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'}`}
                >
                  {worker.isAvailable ? 'Set Unavailable' : 'Set Available'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}