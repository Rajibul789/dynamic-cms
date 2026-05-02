'use client';

import { useEffect, useState, useRef }    from 'react';
import { useForm }                        from 'react-hook-form';
import { zodResolver }                    from '@hookform/resolvers/zod';
import { useRouter }                      from 'next/navigation';
import Link                               from 'next/link';
import { usePublicAuthStore }             from '@/store/publicAuthStore';
import { useUserStore }                   from '@/store/userStore';
import { useContentStore }                from '@/store/contentStore';
import { useToast }                       from '@/components/shared/Toast';
import { getCurrentPosition }             from '@/lib/location';
import { workerProfileSchema }            from '@/lib/validators/schemas';
import LoadingSpinner                     from '@/components/shared/LoadingSpinner';
import {
  LocationIcon, UploadIcon, SpinnerIcon,
  ArrowRightIcon, CheckIcon,
}                                         from '@/components/icons';

const COMMON_SKILLS = [
  'Repair', 'Installation', 'Cleaning', 'Maintenance',
  'Inspection', 'Emergency Service', '24/7 Available', 'Free Estimate',
];

const CLOUDINARY_URL    = process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_URL;
const CLOUDINARY_PRESET = process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET;
const CLOUDINARY_FOLDER = process.env.NEXT_PUBLIC_CLOUDINARY_FOLDER;

// ─── Cloudinary upload helper ─────────────────────────────────────────────────

async function uploadToCloudinary(file) {
  if (!CLOUDINARY_URL || !CLOUDINARY_PRESET) {
    throw new Error(
      'Cloudinary is not configured. Add NEXT_PUBLIC_CLOUDINARY_UPLOAD_URL and ' +
      'NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET to .env.local',
    );
  }

  const body = new FormData();
  body.append('file',          file);
  body.append('upload_preset', CLOUDINARY_PRESET);
  body.append('folder',        CLOUDINARY_FOLDER ?? 'site-images');

  const res = await fetch(CLOUDINARY_URL, { method: 'POST', body });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error?.message ?? `Upload failed (HTTP ${res.status})`);
  }

  const data = await res.json();
  return data.secure_url;
}

// ─── Profile image uploader ───────────────────────────────────────────────────

function ProfileImageUploader({ currentUrl, onUpload }) {
  const [uploading, setUploading] = useState(false);
  const [preview,   setPreview]   = useState(currentUrl ?? '');
  const [error,     setError]     = useState('');
  const inputRef                  = useRef(null);

  // Sync preview when parent updates currentUrl (e.g. after profile loads)
  useEffect(() => {
    if (currentUrl && !preview) setPreview(currentUrl);
  }, [currentUrl]); // eslint-disable-line react-hooks/exhaustive-deps

  async function handleFile(file) {
    if (!file) return;

    // Validate type and size client-side first
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    if (!allowed.includes(file.type)) {
      setError('Please select a JPG, PNG, WebP, or GIF image.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Image must be smaller than 5 MB.');
      return;
    }

    setError('');
    setUploading(true);

    // Show local preview immediately while uploading
    const localUrl = URL.createObjectURL(file);
    setPreview(localUrl);

    try {
      const cloudUrl = await uploadToCloudinary(file);
      setPreview(cloudUrl);
      onUpload(cloudUrl);
    } catch (err) {
      setError(err.message);
      setPreview(currentUrl ?? '');
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="flex items-start gap-5">

      {/* Preview circle */}
      <div
        className="w-24 h-24 rounded-2xl bg-gray-100 border-2 border-dashed border-gray-300
                   overflow-hidden flex items-center justify-center shrink-0 cursor-pointer
                   hover:border-blue-400 transition-colors relative"
        onClick={() => !uploading && inputRef.current?.click()}
      >
        {preview ? (
          <img
            src={preview}
            alt="Profile preview"
            className="w-full h-full object-cover"
            onError={() => setPreview('')}
          />
        ) : (
          <div className="text-center px-2">
            <UploadIcon className="w-6 h-6 text-gray-400 mx-auto mb-1" />
            <p className="text-[10px] text-gray-400 leading-tight">Click to upload</p>
          </div>
        )}
        {uploading && (
          <div className="absolute inset-0 bg-white/70 flex items-center justify-center">
            <SpinnerIcon className="w-6 h-6 text-blue-500" />
          </div>
        )}
      </div>

      <div className="flex-1">
        <p className="font-semibold text-gray-700 text-sm mb-1">Profile Photo</p>
        <p className="text-gray-400 text-xs mb-3 leading-relaxed">
          JPG, PNG or WebP · Max 5 MB.
          A clear professional photo helps customers trust you.
        </p>

        <button
          type="button"
          disabled={uploading}
          onClick={() => inputRef.current?.click()}
          className="flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-50 border
                     border-blue-200 text-blue-700 hover:bg-blue-100 text-sm font-semibold
                     transition-colors disabled:opacity-50"
        >
          {uploading ? (
            <>
              <SpinnerIcon className="w-4 h-4" />
              Uploading…
            </>
          ) : (
            <>
              <UploadIcon className="w-4 h-4" />
              {preview ? 'Change Photo' : 'Upload Photo'}
            </>
          )}
        </button>

        {error && (
          <p className="text-red-500 text-xs mt-2">{error}</p>
        )}

        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          className="sr-only"
          onChange={(e) => handleFile(e.target.files?.[0])}
        />
      </div>
    </div>
  );
}

// ─── Location section ─────────────────────────────────────────────────────────

function LocationSection({ currentLocation, onLocationSet }) {
  const [detecting, setDetecting]         = useState(false);
  const [locationError, setLocationError] = useState('');
  const [manualAddress, setManualAddress] = useState(
    currentLocation?.address ?? '',
  );
  const [mode, setMode]                   = useState('auto'); // 'auto' | 'manual'

  async function handleDetect() {
    setDetecting(true);
    setLocationError('');

    try {
      const pos = await getCurrentPosition();
      onLocationSet({
        lat:     pos.lat,
        lng:     pos.lng,
        address: 'Location detected via GPS',
      });
      setManualAddress('Location detected via GPS');
    } catch (err) {
      setLocationError(err.message);
      // Auto-switch to manual input on GPS failure
      setMode('manual');
    } finally {
      setDetecting(false);
    }
  }

  function handleManualSave() {
    if (!manualAddress.trim()) {
      setLocationError('Please enter your location.');
      return;
    }
    setLocationError('');
    onLocationSet({ lat: null, lng: null, address: manualAddress.trim() });
  }

  const hasLocation = currentLocation?.lat || currentLocation?.address;

  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 space-y-4">
      <div>
        <h2 className="font-bold text-gray-900 flex items-center gap-2">
          <LocationIcon className="w-5 h-5 text-gray-400" />
          Your Location
        </h2>
        <p className="text-gray-400 text-sm mt-0.5">
          Used to show you to nearby customers.
          Your precise address is never shown publicly.
        </p>
      </div>

      {/* Current location indicator */}
      {hasLocation ? (
        <div className="flex items-center gap-3 px-4 py-3 bg-green-50 border
                        border-green-200 rounded-xl">
          <CheckIcon className="w-4 h-4 text-green-600 shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="font-semibold text-green-800 text-sm">Location Set</p>
            <p className="text-green-600 text-xs truncate mt-0.5">
              {currentLocation.address ||
                (currentLocation.lat
                  ? `${currentLocation.lat.toFixed(4)}, ${currentLocation.lng.toFixed(4)}`
                  : '—')}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onLocationSet(null)}
            className="text-green-500 hover:text-green-700 text-sm font-medium
                       shrink-0 transition-colors"
          >
            Clear
          </button>
        </div>
      ) : (
        <div className="px-4 py-3 bg-amber-50 border border-amber-200 rounded-xl">
          <p className="text-amber-700 text-sm font-medium">No location set</p>
          <p className="text-amber-600 text-xs mt-0.5">
            Customers cannot find you by distance until you set your location.
          </p>
        </div>
      )}

      {/* Mode toggle */}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setMode('auto')}
          className={`flex-1 py-2 rounded-xl text-sm font-semibold border-2 transition-colors
                      ${mode === 'auto'
                        ? 'border-blue-500 bg-blue-50 text-blue-700'
                        : 'border-gray-200 text-gray-500 hover:border-gray-300'}`}
        >
          Use GPS
        </button>
        <button
          type="button"
          onClick={() => setMode('manual')}
          className={`flex-1 py-2 rounded-xl text-sm font-semibold border-2 transition-colors
                      ${mode === 'manual'
                        ? 'border-blue-500 bg-blue-50 text-blue-700'
                        : 'border-gray-200 text-gray-500 hover:border-gray-300'}`}
        >
          Enter Manually
        </button>
      </div>

      {/* GPS mode */}
      {mode === 'auto' && (
        <div className="space-y-3">
          <button
            type="button"
            onClick={handleDetect}
            disabled={detecting}
            className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl
                       border-2 border-blue-200 bg-blue-50 text-blue-700 font-semibold text-sm
                       hover:bg-blue-100 transition-colors disabled:opacity-50"
          >
            {detecting ? (
              <>
                <SpinnerIcon className="w-4 h-4" />
                Detecting your location…
              </>
            ) : (
              <>
                <LocationIcon className="w-4 h-4" />
                Use My Current Location (GPS)
              </>
            )}
          </button>
          <p className="text-xs text-gray-400 text-center">
            Your browser will ask for location permission.
            If GPS fails, switch to "Enter Manually".
          </p>
        </div>
      )}

      {/* Manual mode */}
      {mode === 'manual' && (
        <div className="space-y-3">
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1.5">
              Your Area / Address
            </label>
            <input
              value={manualAddress}
              onChange={(e) => setManualAddress(e.target.value)}
              placeholder="e.g. Indiranagar, Bangalore, Karnataka"
              className="w-full px-4 py-3 rounded-xl border border-gray-200 text-gray-900
                         text-sm focus:outline-none focus:ring-2 focus:ring-blue-500
                         placeholder-gray-400 transition-colors"
            />
          </div>
          <button
            type="button"
            onClick={handleManualSave}
            className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white font-semibold
                       text-sm rounded-xl transition-colors flex items-center justify-center gap-2"
          >
            <CheckIcon className="w-4 h-4" />
            Save Location
          </button>
          <p className="text-xs text-gray-400 text-center">
            Enter your city, neighbourhood, or service area.
          </p>
        </div>
      )}

      {locationError && (
        <div className="px-4 py-3 bg-red-50 border border-red-200 rounded-xl">
          <p className="text-red-700 text-sm">{locationError}</p>
          {mode === 'auto' && (
            <button
              type="button"
              onClick={() => setMode('manual')}
              className="text-red-600 text-xs font-semibold underline mt-1"
            >
              Switch to manual entry
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Main page ────────────────────────────────────────────────────────────────

export default function WorkerProfilePage() {
  const router   = useRouter();
  const { user } = usePublicAuthStore();
  const { updateWorkerProfile, getWorkerProfile } = useUserStore();
  const {
    categories,
    categoriesLoading,
    subscribeCategories,
    unsubscribeCategories,
  }              = useContentStore();
  const toast    = useToast((s) => s.show);

  const [loading,         setLoading]         = useState(true);
  const [saving,          setSaving]          = useState(false);
  const [currentLocation, setCurrentLocation] = useState(null);
  const [selectedSkills,  setSelectedSkills]  = useState([]);
  const [profileImageUrl, setProfileImageUrl] = useState('');

  // BUG FIX 1: Track whether profile has been loaded so we can pre-fill
  // the category correctly once categories are also loaded.
  const [loadedProfile, setLoadedProfile] = useState(null);

  const {
    register, handleSubmit, setValue, watch, reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(workerProfileSchema),
    defaultValues: {
      name:         '',
      bio:          '',
      categoryId:   '',
      categoryName: '',
      pricePerHour: 0,
      isAvailable:  false,
      phone:        '',
    },
  });

  const isAvailable = watch('isAvailable');
  const categoryId  = watch('categoryId');
  const bio         = watch('bio');

  // Load categories
  useEffect(() => {
    subscribeCategories();
    return () => unsubscribeCategories();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Load worker profile
  useEffect(() => {
    if (!user?.uid) return;
    getWorkerProfile(user.uid)
      .then((p) => {
        if (p) {
          setLoadedProfile(p);
          setCurrentLocation(p.location ?? null);
          setSelectedSkills(p.skills ?? []);
          setProfileImageUrl(p.profileImageUrl ?? '');
          reset({
            name:         p.name            ?? user.name ?? '',
            bio:          p.bio             ?? '',
            categoryId:   p.categoryId      ?? '',
            categoryName: p.categoryName    ?? '',
            pricePerHour: p.pricePerHour    ?? 0,
            isAvailable:  p.isAvailable     ?? false,
            phone:        p.phone           ?? '',
          });
        }
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [user?.uid]); // eslint-disable-line react-hooks/exhaustive-deps

  /**
   * BUG FIX 1 — Category pre-fill:
   *
   * Problem: The profile loads and sets categoryId in the form, but
   * the <select> shows empty because categories haven't loaded yet.
   * When categories finally load, the form field already has a value
   * but the select doesn't visually reflect it.
   *
   * Fix: Once both (a) profile is loaded AND (b) categories are loaded,
   * re-set the categoryId so the select re-renders with the correct
   * option selected.
   */
  useEffect(() => {
    if (!loadedProfile || categoriesLoading || categories.length === 0) return;
    if (loadedProfile.categoryId) {
      setValue('categoryId',   loadedProfile.categoryId,   { shouldDirty: false });
      setValue('categoryName', loadedProfile.categoryName ?? '', { shouldDirty: false });
    }
  }, [loadedProfile, categories, categoriesLoading]); // eslint-disable-line react-hooks/exhaustive-deps

  function handleCategoryChange(e) {
    const id  = e.target.value;
    const cat = activeCategories.find((c) => c.id === id);
    setValue('categoryId',   id,          { shouldValidate: true });
    setValue('categoryName', cat?.name ?? '');
  }

  function toggleSkill(skill) {
    setSelectedSkills((prev) =>
      prev.includes(skill)
        ? prev.filter((s) => s !== skill)
        : [...prev, skill],
    );
  }

  async function onSubmit(data) {
    setSaving(true);
    try {
      await updateWorkerProfile(user.uid, {
        ...data,
        skills:          selectedSkills,
        location:        currentLocation ?? null,
        profileImageUrl: profileImageUrl,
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

      {/* Header */}
      <div className="mb-8">
        <Link
          href="/worker-dashboard"
          className="text-gray-400 hover:text-gray-600 text-sm font-medium
                     mb-3 inline-flex items-center gap-1 transition-colors"
        >
          ← Back to Dashboard
        </Link>
        <h1 className="text-3xl font-bold text-gray-900 mt-2">Your Profile</h1>
        <p className="text-gray-500 mt-1">
          A complete profile gets more bookings from nearby customers.
        </p>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-6">

        {/* ── Profile Image ── BUG FIX 4: File upload replaces URL input ──── */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
          <h2 className="font-bold text-gray-900 mb-4">Profile Photo</h2>
          <ProfileImageUploader
            currentUrl={profileImageUrl}
            onUpload={(url) => setProfileImageUrl(url)}
          />
        </div>

        {/* ── Basic Information ─────────────────────────────────────────── */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 space-y-4">
          <h2 className="font-bold text-gray-900">Basic Information</h2>

          {/* Name */}
          <div>
            <label className={labelCls}>Full Name *</label>
            <input
              {...register('name')}
              placeholder="Your full name"
              className={inputCls}
            />
            {errors.name && (
              <p className="mt-1 text-xs text-red-500">{errors.name.message}</p>
            )}
          </div>

          {/* Phone */}
          <div>
            <label className={labelCls}>Phone Number</label>
            <input
              {...register('phone')}
              type="tel"
              placeholder="+91 9876 543210"
              className={inputCls}
            />
          </div>

          {/* Category ── BUG FIX 1: pre-fills correctly after both data sources load */}
          <div>
            <label className={labelCls}>Service Category *</label>
            {categoriesLoading ? (
              <div className="flex items-center gap-2 px-4 py-3 rounded-xl border
                              border-gray-200 bg-gray-50">
                <SpinnerIcon className="w-4 h-4 text-gray-400" />
                <span className="text-gray-400 text-sm">Loading categories…</span>
              </div>
            ) : (
              <select
                value={categoryId}
                onChange={handleCategoryChange}
                className={inputCls}
              >
                <option value="">Select your service category…</option>
                {activeCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            )}
            {errors.categoryId && (
              <p className="mt-1 text-xs text-red-500">{errors.categoryId.message}</p>
            )}
          </div>

          {/* Bio */}
          <div>
            <label className={labelCls}>Bio</label>
            <textarea
              {...register('bio')}
              placeholder="Tell customers about your experience, skills, and work style…"
              className={`${inputCls} min-h-[90px] resize-y`}
              rows={3}
            />
            <p className="text-right text-xs text-gray-300 mt-1">
              {bio?.length ?? 0} / 500
            </p>
          </div>

          {/*
            BUG FIX 5: Renamed "Hourly Rate" → "Starting Price"
            Display note: "price may vary based on work"
          */}
          <div>
            <label className={labelCls}>
              Starting Price (₹) *
            </label>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400
                               font-semibold text-sm">₹</span>
              <input
                {...register('pricePerHour', { valueAsNumber: true })}
                type="number"
                min="0"
                step="50"
                placeholder="500"
                className={`${inputCls} pl-8`}
              />
            </div>
            <p className="text-xs text-gray-400 mt-1">
              Shown to customers as "Starting from ₹{watch('pricePerHour') || 0}"
              — final price may vary based on the work required.
            </p>
            {errors.pricePerHour && (
              <p className="mt-1 text-xs text-red-500">{errors.pricePerHour.message}</p>
            )}
          </div>
        </div>

        {/* ── Skills ───────────────────────────────────────────────────────── */}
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
                {selectedSkills.includes(skill) && (
                  <CheckIcon className="w-3.5 h-3.5 inline mr-1 text-blue-500" />
                )}
                {skill}
              </button>
            ))}
          </div>
        </div>

        {/* ── Location ─ BUG FIX 2 + 3: GPS with error handling + manual input ── */}
        <LocationSection
          currentLocation={currentLocation}
          onLocationSet={setCurrentLocation}
        />

        {/* ── Availability ─────────────────────────────────────────────────── */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6
                        flex items-center justify-between gap-4">
          <div>
            <h2 className="font-bold text-gray-900">Available for Bookings</h2>
            <p className="text-sm text-gray-500 mt-0.5">
              {isAvailable
                ? 'You are visible to customers right now.'
                : 'You are currently hidden from search results.'}
            </p>
          </div>
          <div
            role="switch"
            aria-checked={isAvailable}
            onClick={() => setValue('isAvailable', !isAvailable)}
            className={`relative w-14 h-7 rounded-full cursor-pointer transition-colors
                        duration-200 shrink-0
                        ${isAvailable ? 'bg-green-500' : 'bg-gray-300'}`}
          >
            <span
              className={`absolute top-1 w-5 h-5 bg-white rounded-full shadow-md
                          transition-transform duration-200
                          ${isAvailable ? 'translate-x-8' : 'translate-x-1'}`}
            />
          </div>
        </div>

        {/* ── Save ─────────────────────────────────────────────────────────── */}
        <div className="flex gap-3">
          <button
            type="submit"
            disabled={saving}
            className="flex-1 py-4 bg-blue-600 hover:bg-blue-700 text-white font-bold
                       rounded-xl transition-colors disabled:opacity-40
                       flex items-center justify-center gap-2"
          >
            {saving ? (
              <>
                <SpinnerIcon className="w-5 h-5" />
                Saving…
              </>
            ) : (
              <>
                <CheckIcon className="w-5 h-5" />
                Save Profile
              </>
            )}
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