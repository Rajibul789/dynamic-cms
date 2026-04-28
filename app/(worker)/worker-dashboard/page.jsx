'use client';

import { useEffect, useState }  from 'react';
import Link                     from 'next/link';
import { usePublicAuthStore }   from '@/store/publicAuthStore';
import { useUserStore }         from '@/store/userStore';
import { useToast }             from '@/components/shared/Toast';
import LoadingSpinner           from '@/components/shared/LoadingSpinner';

function ProfileBanner({ profile }) {
  const steps = [
    { label: 'Profile image',   done: !!profile?.profileImageUrl },
    { label: 'Bio (20+ chars)', done: (profile?.bio?.length ?? 0) >= 20 },
    { label: 'Hourly rate',     done: (profile?.pricePerHour ?? 0) > 0 },
    { label: 'Location set',    done: !!profile?.location?.lat },
  ];
  const completed = steps.filter((s) => s.done).length;
  const percent   = Math.round((completed / steps.length) * 100);
  if (percent === 100) return null;

  return (
    <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5">
      <div className="flex items-start gap-4">
        <span className="text-2xl shrink-0">📝</span>
        <div className="flex-1">
          <h3 className="font-bold text-amber-900">Complete your profile ({percent}%)</h3>
          <div className="h-2 bg-amber-200 rounded-full overflow-hidden my-2">
            <div
              className="h-full bg-amber-500 rounded-full transition-all duration-500"
              style={{ width: `${percent}%` }}
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {steps.map(({ label, done }) => (
              <span
                key={label}
                className={`px-2 py-0.5 rounded-full text-xs font-medium
                            ${done ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-700'}`}
              >
                {done ? '✓' : '○'} {label}
              </span>
            ))}
          </div>
        </div>
        <Link
          href="/worker-profile"
          className="px-3 py-2 bg-amber-500 hover:bg-amber-600 text-white text-sm
                     font-semibold rounded-xl transition-colors shrink-0"
        >
          Edit Profile
        </Link>
      </div>
    </div>
  );
}

export default function WorkerDashboardPage() {
  const { user, logout }                        = usePublicAuthStore();
  const { getWorkerProfile, setWorkerAvailability } = useUserStore();
  const toast = useToast((s) => s.show);

  const [profile,  setProfile]  = useState(null);
  const [loading,  setLoading]  = useState(true);
  const [toggling, setToggling] = useState(false);

  useEffect(() => {
    if (!user?.uid) return;
    getWorkerProfile(user.uid)
      .then(setProfile)
      .catch((err) => console.error('[WorkerDashboard]', err.message))
      .finally(() => setLoading(false));
  }, [user?.uid]); // eslint-disable-line react-hooks/exhaustive-deps

  async function handleAvailabilityToggle() {
    if (!profile || toggling) return;
    setToggling(true);
    const newValue = !profile.isAvailable;
    try {
      await setWorkerAvailability(user.uid, newValue);
      setProfile((p) => ({ ...p, isAvailable: newValue }));
      toast(
        newValue ? 'You are now visible to customers!' : 'You are now hidden from search.',
        newValue ? 'success' : 'info',
      );
    } catch (err) {
      toast(err.message ?? 'Update failed.', 'error');
    } finally {
      setToggling(false);
    }
  }

  if (loading) {
    return (
      <div className="flex justify-center py-24">
        <LoadingSpinner size="lg" label="Loading dashboard…" />
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">

      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <p className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-1">
            Worker Dashboard
          </p>
          <h1 className="text-3xl font-bold text-gray-900">
            Hello, {user?.name?.split(' ')[0] ?? 'Worker'}! 👷
          </h1>
          <p className="text-gray-400 text-sm mt-0.5">
            {profile?.categoryName
              ? `📦 ${profile.categoryName}`
              : 'Set your category in profile settings'}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Link
            href="/worker-profile"
            className="px-4 py-2.5 rounded-xl border border-gray-200 text-gray-600
                       text-sm font-medium transition-colors hover:border-gray-300"
          >
            Edit Profile
          </Link>
          <button
            onClick={logout}
            className="px-4 py-2.5 rounded-xl border border-gray-200 text-gray-500
                       text-sm font-medium transition-colors hover:text-gray-700"
          >
            Sign out
          </button>
        </div>
      </div>

      {/* Profile completion banner */}
      {profile && <ProfileBanner profile={profile} />}

      {/* Availability toggle */}
      {profile && (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6
                        flex items-center justify-between gap-4">
          <div>
            <h3 className="font-bold text-gray-900">Availability</h3>
            <p className="text-sm text-gray-500 mt-0.5">
              {profile.isAvailable
                ? '✅ Visible to customers — accepting bookings'
                : '⏸️ Hidden from search results'}
            </p>
          </div>
          <button
            onClick={handleAvailabilityToggle}
            disabled={toggling}
            aria-label="Toggle availability"
            className={`relative w-14 h-7 rounded-full cursor-pointer transition-colors duration-200
                        ${profile.isAvailable ? 'bg-green-500' : 'bg-gray-300'}
                        ${toggling ? 'opacity-60' : ''}`}
          >
            <span
              className={`absolute top-1 w-5 h-5 bg-white rounded-full shadow transition-transform duration-200
                          ${profile.isAvailable ? 'translate-x-8' : 'translate-x-1'}`}
            />
          </button>
        </div>
      )}

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[
          { label: 'Rating',       value: profile ? profile.rating.toFixed(1) : '—', icon: '⭐' },
          { label: 'Reviews',      value: profile?.reviewCount ?? 0,                  icon: '💬' },
          { label: 'Bookings',     value: '0',                                        icon: '📋' },
          { label: 'This Month',   value: '₹0',                                       icon: '💰' },
        ].map(({ label, value, icon }) => (
          <div key={label}
               className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 text-center">
            <p className="text-3xl mb-2">{icon}</p>
            <p className="text-2xl font-bold text-gray-900">{value}</p>
            <p className="text-xs text-gray-400 font-medium mt-0.5">{label}</p>
          </div>
        ))}
      </div>

      {/* Bookings placeholder */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-bold text-gray-900">Booking Requests</h2>
          <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold
                           bg-gray-100 text-gray-500">
            Coming in Part 5
          </span>
        </div>
        <div className="text-center py-8">
          <p className="text-4xl mb-3">📥</p>
          <p className="font-medium text-gray-500">No booking requests yet</p>
          <p className="text-sm text-gray-400 mt-1">
            {profile?.isAvailable
              ? 'Complete your profile to attract customers.'
              : 'Turn on availability above to start receiving requests.'}
          </p>
        </div>
      </div>
    </div>
  );
}