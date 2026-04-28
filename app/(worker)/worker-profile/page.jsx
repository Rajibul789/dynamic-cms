'use client';

import { useEffect, useState }  from 'react';
import { useForm }              from 'react-hook-form';
import { zodResolver }          from '@hookform/resolvers/zod';
import { useRouter }            from 'next/navigation';
import Link                     from 'next/link';
import { usePublicAuthStore }   from '@/store/publicAuthStore';
import { useUserStore }         from '@/store/userStore';
import { useContentStore }      from '@/store/contentStore';
import { useToast }             from '@/components/shared/Toast';
import { getCurrentPosition }   from '@/lib/location';
import { workerProfileSchema }  from '@/lib/validators/schemas';
import LoadingSpinner           from '@/components/shared/LoadingSpinner';

const COMMON_SKILLS = [
  'Repair', 'Installation', 'Cleaning', 'Maintenance',
  'Inspection', 'Emergency Service', '24/7 Available', 'Free Estimate',
];

export default function WorkerProfilePage() {
  const router   = useRouter();
  const { user } = usePublicAuthStore();
  const { updateWorkerProfile, getWorkerProfile } = useUserStore();
  const {
    categories,
    subscribeCategories,
    unsubscribeCategories,
  } = useContentStore();
  const toast = useToast((s) => s.show);

  const [loading,         setLoading]         = useState(true);
  const [saving,          setSaving]           = useState(false);
  const [locationLoading, setLocationLoading] = useState(false);
  const [currentLocation, setCurrentLocation] = useState(null);
  const [selectedSkills,  setSelectedSkills]  = useState([]);

  const {
    register, handleSubmit, setValue, watch, reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(workerProfileSchema),
    defaultValues: {
      name:            '',
      bio:             '',
      categoryId:      '',
      categoryName:    '',
      pricePerHour:    0,
      isAvailable:     false,
      profileImageUrl: '',
      phone:           '',
    },
  });

  const isAvailable = watch('isAvailable');
  const categoryId  = watch('categoryId');
  const imgUrl      = watch('profileImageUrl');

  useEffect(() => {
    subscribeCategories();
    return () => unsubscribeCategories();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!user?.uid) return;
    getWorkerProfile(user.uid)
      .then((p) => {
        if (p) {
          setCurrentLocation(p.location);
          setSelectedSkills(p.skills ?? []);
          reset({
            name:            p.name            ?? user.name ?? '',
            bio:             p.bio             ?? '',
            categoryId:      p.categoryId      ?? '',
            categoryName:    p.categoryName    ?? '',
            pricePerHour:    p.pricePerHour    ?? 0,
            isAvailable:     p.isAvailable     ?? false,
            profileImageUrl: p.profileImageUrl ?? '',
            phone:           p.phone           ?? '',
          });
        }
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [user?.uid]); // eslint-disable-line react-hooks/exhaustive-deps

  async function handleGetLocation() {
    setLocationLoading(true);
    try {
      const pos = await getCurrentPosition();
      setCurrentLocation({ lat: pos.lat, lng: pos.lng, address: 'Location detected' });
      toast('Location set successfully!', 'success');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setLocationLoading(false);
    }
  }

  function toggleSkill(skill) {
    setSelectedSkills((prev) => {
      const next = prev.includes(skill)
        ? prev.filter((s) => s !== skill)
        : [...prev, skill];
      setValue('skills', next);
      return next;
    });
  }

  function handleCategoryChange(e) {
    const id  = e.target.value;
    const cat = activeCategories.find((c) => c.id === id);
    setValue('categoryId',   id,          { shouldValidate: true });
    setValue('categoryName', cat?.name ?? '');
  }

  async function onSubmit(data) {
    setSaving(true);
    try {
      await updateWorkerProfile(user.uid, {
        ...data,
        skills:   selectedSkills,
        location: currentLocation ?? null,
      });
      toast('Profile saved!', 'success');
      router.push('/worker-dashboard');
    } catch (err) {
      toast(err.message ?? 'Save failed.', 'error');
    } finally {
      setSaving(false);
    }
  }

  const inputCls =
    'w-full px-4 py-3 rounded-xl border border-gray-200 text-gray-900 text-sm ' +
    'placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 ' +
    'focus:border-transparent transition-colors bg-white';

  const labelCls = 'block text-sm font-semibold text-gray-700 mb-1.5';

  if (loading) {
    return (
      <div className="flex justify-center py-24">
        <LoadingSpinner size="lg" label="Loading profile…" />
      </div>
    );
  }

  const activeCategories = categories.filter((c) => c.status === 'active');

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 py-8">
      <div className="mb-8">
        <Link
          href="/worker-dashboard"
          className="text-gray-400 hover:text-gray-600 text-sm font-medium
                     mb-4 inline-flex items-center gap-1 transition-colors"
        >
          ← Back to Dashboard
        </Link>
        <h1 className="text-3xl font-bold text-gray-900 mt-2">Your Profile</h1>
        <p className="text-gray-500 mt-1">A complete profile gets more bookings.</p>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-6">

        {/* Profile image */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 space-y-4">
          <h2 className="font-bold text-gray-900">Profile Image</h2>
          <div className="flex items-center gap-4">
            <div className="w-20 h-20 rounded-2xl bg-gray-100 border border-gray-200
                            overflow-hidden flex items-center justify-center shrink-0">
              {imgUrl ? (
                <img src={imgUrl} alt="Preview"
                     className="w-full h-full object-cover"
                     onError={(e) => { e.target.style.display = 'none'; }} />
              ) : (
                <span className="text-4xl">👷</span>
              )}
            </div>
            <div className="flex-1">
              <label className={labelCls}>Image URL</label>
              <input
                {...register('profileImageUrl')}
                placeholder="https://your-image-url.com/photo.jpg"
                className={inputCls}
              />
              <p className="text-xs text-gray-400 mt-1">
                Upload to Media Library and paste the URL.
              </p>
            </div>
          </div>
        </div>

        {/* Basic info */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 space-y-4">
          <h2 className="font-bold text-gray-900">Basic Information</h2>

          <div>
            <label className={labelCls}>Full Name *</label>
            <input {...register('name')} placeholder="Your full name" className={inputCls} />
            {errors.name && <p className="mt-1 text-xs text-red-500">{errors.name.message}</p>}
          </div>

          <div>
            <label className={labelCls}>Phone Number</label>
            <input {...register('phone')} type="tel" placeholder="+91 9876 543210"
                   className={inputCls} />
          </div>

          <div>
            <label className={labelCls}>Service Category *</label>
            <select value={categoryId} onChange={handleCategoryChange} className={inputCls}>
              <option value="">Select category…</option>
              {activeCategories.map((c) => (
                <option key={c.id} value={c.id}>{c.icon} {c.name}</option>
              ))}
            </select>
            {errors.categoryId && (
              <p className="mt-1 text-xs text-red-500">{errors.categoryId.message}</p>
            )}
          </div>

          <div>
            <label className={labelCls}>Bio</label>
            <textarea
              {...register('bio')}
              placeholder="Tell customers about your experience and skills…"
              className={`${inputCls} min-h-[90px] resize-y`}
              rows={3}
            />
            <p className="text-right text-xs text-gray-300 mt-1">
              {watch('bio')?.length ?? 0}/500
            </p>
          </div>

          <div>
            <label className={labelCls}>Hourly Rate (₹) *</label>
            <input
              {...register('pricePerHour', { valueAsNumber: true })}
              type="number" min="0" step="50" placeholder="500"
              className={inputCls}
            />
            {errors.pricePerHour && (
              <p className="mt-1 text-xs text-red-500">{errors.pricePerHour.message}</p>
            )}
          </div>
        </div>

        {/* Skills */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
          <h2 className="font-bold text-gray-900 mb-1">Skills</h2>
          <p className="text-sm text-gray-500 mb-4">Select all that apply:</p>
          <div className="flex flex-wrap gap-2">
            {COMMON_SKILLS.map((skill) => (
              <button
                key={skill}
                type="button"
                onClick={() => toggleSkill(skill)}
                className={`px-4 py-2 rounded-xl border-2 text-sm font-medium transition-all
                            ${selectedSkills.includes(skill)
                              ? 'border-blue-500 bg-blue-50 text-blue-700'
                              : 'border-gray-200 text-gray-600 hover:border-gray-300'}`}
              >
                {selectedSkills.includes(skill) ? '✓ ' : ''}{skill}
              </button>
            ))}
          </div>
        </div>

        {/* Location */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
          <h2 className="font-bold text-gray-900 mb-1">Your Location</h2>
          <p className="text-sm text-gray-500 mb-4">
            Used to show you to nearby customers. Your exact address is never shown publicly.
          </p>

          {currentLocation?.lat ? (
            <div className="flex items-center gap-3 p-4 bg-green-50 border border-green-200
                            rounded-xl mb-3">
              <span className="text-2xl">📍</span>
              <div>
                <p className="font-semibold text-green-800 text-sm">Location Set</p>
                <p className="text-green-600 text-xs mt-0.5">
                  {currentLocation.address ||
                    `${currentLocation.lat.toFixed(4)}, ${currentLocation.lng.toFixed(4)}`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCurrentLocation(null)}
                className="ml-auto text-green-600 hover:text-green-800 text-sm font-medium"
              >
                Clear
              </button>
            </div>
          ) : (
            <div className="p-4 bg-gray-50 border border-gray-200 rounded-xl mb-3 text-center">
              <p className="text-gray-500 text-sm">
                No location set — customers cannot find you by distance.
              </p>
            </div>
          )}

          <button
            type="button"
            onClick={handleGetLocation}
            disabled={locationLoading}
            className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl
                       border-2 border-blue-200 bg-blue-50 text-blue-700 font-semibold text-sm
                       hover:bg-blue-100 transition-colors disabled:opacity-50"
          >
            {locationLoading ? (
              <>
                <span className="w-4 h-4 border-2 border-blue-300 border-t-blue-700
                                 rounded-full animate-spin" />
                Detecting…
              </>
            ) : (
              <>📍 Use My Current Location</>
            )}
          </button>
          <p className="text-xs text-gray-400 mt-2 text-center">
            Your browser will ask for location permission.
          </p>
        </div>

        {/* Availability */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6
                        flex items-center justify-between gap-4">
          <div>
            <h2 className="font-bold text-gray-900">Available for Bookings</h2>
            <p className="text-sm text-gray-500 mt-0.5">
              {isAvailable ? 'Visible to customers' : 'Hidden from search results'}
            </p>
          </div>
          <div
            role="switch"
            aria-checked={isAvailable}
            onClick={() => setValue('isAvailable', !isAvailable)}
            className={`relative w-14 h-7 rounded-full cursor-pointer transition-colors
                        ${isAvailable ? 'bg-green-500' : 'bg-gray-300'}`}
          >
            <span
              className={`absolute top-1 w-5 h-5 bg-white rounded-full shadow transition-transform
                          ${isAvailable ? 'translate-x-8' : 'translate-x-1'}`}
            />
          </div>
        </div>

        {/* Save */}
        <div className="flex gap-3">
          <button
            type="submit"
            disabled={saving}
            className="flex-1 py-4 bg-blue-600 hover:bg-blue-700 text-white font-bold
                       rounded-xl transition-colors disabled:opacity-40
                       flex items-center justify-center gap-2"
          >
            {saving && (
              <span className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            )}
            {saving ? 'Saving…' : 'Save Profile'}
          </button>
          <button
            type="button"
            onClick={() => router.push('/worker-dashboard')}
            className="px-6 py-4 border-2 border-gray-200 text-gray-600 font-semibold
                       rounded-xl hover:border-gray-300 transition-colors"
          >
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}