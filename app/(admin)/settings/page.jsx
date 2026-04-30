'use client';

import { PaymentIcon, WarningIcon } from '@/components/icons';
import { useEffect, useState, useCallback } from 'react';
import { useForm }                          from 'react-hook-form';
import { zodResolver }                      from '@hookform/resolvers/zod';
import { useToast }                         from '@/components/shared/Toast';
import { settingsSchema }                   from '@/lib/validators/schemas';
import LoadingSpinner                       from '@/components/shared/LoadingSpinner';
import { SettingsIcon, SpinnerIcon, CheckIcon, GlobeIcon } from '@/components/icons';

const MODE = process.env.NEXT_PUBLIC_BACKEND_MODE;

// ─── Safe settings fetcher ───────────────────────────────────────────────────

async function fetchSettings() {
  if (MODE === 'firebase') {
    const { db }          = await import('@/lib/firebase/config');
    const { doc, getDoc } = await import('firebase/firestore');
    try {
      const snap = await getDoc(doc(db, 'settings', 'global'));
      // Document may not exist on a fresh database — return defaults
      return snap.exists() ? snap.data() : null;
    } catch (err) {
      console.error('[settings] fetch error:', err.message);
      return null;
    }
  }
  if (MODE === 'server') {
    try {
      const res = await fetch('/api/settings', { credentials: 'include' });
      if (!res.ok) return null;
      const data = await res.json();
      return Array.isArray(data) ? data[0] : data;
    } catch (err) {
      console.error('[settings] fetch error:', err.message);
      return null;
    }
  }
  return null;
}

async function saveSettings(data) {
  if (MODE === 'firebase') {
    const { db }                    = await import('@/lib/firebase/config');
    const { doc, setDoc, Timestamp } = await import('firebase/firestore');
    await setDoc(doc(db, 'settings', 'global'), {
      siteName:     data.siteName     || 'My Site',
      logoUrl:      data.logoUrl      || '',
      primaryColor: data.primaryColor || '#3B82F6',
      socialLinks:  data.socialLinks  || { facebook: '', twitter: '', instagram: '' },
      contactEmail: data.contactEmail || '',
      footerText:   data.footerText   || '',
      updatedAt:    Timestamp.now(),
    });
    return;
  }
  if (MODE === 'server') {
    const res = await fetch('/api/settings', {
      method:      'PUT',
      credentials: 'include',
      headers:     { 'Content-Type': 'application/json' },
      body:        JSON.stringify(data),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.message ?? 'Failed to save settings.');
    }
  }
}

// ─── Color picker helper ─────────────────────────────────────────────────────

const PRESET_COLORS = [
  '#3B82F6', '#2563EB', '#7C3AED', '#DB2777',
  '#DC2626', '#EA580C', '#16A34A', '#0D9488',
  '#0891B2', '#4F46E5', '#9333EA', '#1D4ED8',
];

function ColorPicker({ value, onChange }) {
  const [showCustom, setShowCustom] = useState(false);
  const safeValue = value || '#3B82F6';

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {PRESET_COLORS.map((color) => (
          <button
            key={color}
            type="button"
            onClick={() => onChange(color)}
            className={`w-8 h-8 rounded-lg border-2 transition-all
                        ${safeValue === color
                          ? 'border-white scale-110 shadow-lg'
                          : 'border-transparent hover:scale-105'}`}
            style={{ backgroundColor: color }}
            title={color}
          />
        ))}
        <button
          type="button"
          onClick={() => setShowCustom(!showCustom)}
          className="w-8 h-8 rounded-lg border-2 border-admin-border bg-admin-bg
                     text-admin-muted text-xs font-bold hover:border-admin-muted
                     transition-colors flex items-center justify-center"
        >
          +
        </button>
      </div>
      {showCustom && (
        <div className="flex items-center gap-3">
          <input
            type="color"
            value={safeValue}
            onChange={(e) => onChange(e.target.value)}
            className="w-10 h-10 rounded-lg cursor-pointer border border-admin-border bg-admin-bg"
          />
          <input
            type="text"
            value={safeValue}
            onChange={(e) => {
              const v = e.target.value;
              if (/^#[0-9A-Fa-f]{0,6}$/.test(v)) onChange(v);
            }}
            placeholder="#3B82F6"
            className="flex-1 px-3 py-2 rounded-lg bg-admin-bg border border-admin-border
                       text-admin-text text-sm font-mono focus:outline-none
                       focus:ring-2 focus:ring-brand-500"
            maxLength={7}
          />
          <div
            className="w-10 h-10 rounded-lg border border-admin-border shrink-0"
            style={{ backgroundColor: safeValue }}
          />
        </div>
      )}
    </div>
  );
}

// ─── Main settings page ───────────────────────────────────────────────────────

export default function SettingsPage() {
  const toast = useToast((s) => s.show);

  const [loading, setLoading] = useState(true);
  const [saving,  setSaving]  = useState(false);
  const [error,   setError]   = useState('');

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    reset,
    formState: { errors, isDirty },
  } = useForm({
    resolver: zodResolver(settingsSchema),
    defaultValues: {
      siteName:     'My Site',
      logoUrl:      '',
      primaryColor: '#3B82F6',
      socialLinks:  { facebook: '', twitter: '', instagram: '' },
      contactEmail: '',
      footerText:   '',
    },
  });

  const primaryColor = watch('primaryColor');
  const siteName     = watch('siteName');

  // Load settings on mount with full null safety
  const loadSettings = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchSettings();
      if (data) {
        // Safely merge — never pass undefined to react-hook-form
        reset({
          siteName:     data.siteName     || 'My Site',
          logoUrl:      data.logoUrl      || '',
          primaryColor: data.primaryColor || '#3B82F6',
          socialLinks: {
            facebook:  data.socialLinks?.facebook  || '',
            twitter:   data.socialLinks?.twitter   || '',
            instagram: data.socialLinks?.instagram || '',
          },
          contactEmail: data.contactEmail || '',
          footerText:   data.footerText   || '',
        });
      }
    } catch (err) {
      setError('Failed to load settings. Please try refreshing the page.');
      console.error('[SettingsPage] load error:', err.message);
    } finally {
      setLoading(false);
    }
  }, [reset]);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  async function onSubmit(data) {
    setSaving(true);
    try {
      await saveSettings(data);
      toast('Settings saved successfully!', 'success');
      // Reset dirty state without re-fetching
      reset(data);
    } catch (err) {
      toast(err.message ?? 'Failed to save settings.', 'error');
    } finally {
      setSaving(false);
    }
  }

  const inputCls =
    'w-full px-4 py-3 rounded-xl bg-admin-bg border border-admin-border text-admin-text ' +
    'text-sm placeholder-admin-muted/40 focus:outline-none focus:ring-2 focus:ring-brand-500 ' +
    'focus:border-transparent transition-colors';

  const labelCls = 'block text-sm font-medium text-admin-muted mb-1.5';

  if (loading) {
    return (
      <div className="p-6 flex items-center justify-center min-h-[400px]">
        <LoadingSpinner size="lg" label="Loading settings…" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6 max-w-2xl mx-auto">
        <div className="bg-red-500/10 border border-red-500/20 rounded-2xl p-8 text-center">
          <p className="text-red-400 font-semibold mb-2">Failed to Load Settings</p>
          <p className="text-red-400/70 text-sm mb-4">{error}</p>
          <button
            onClick={loadSettings}
            className="px-4 py-2 bg-red-500/20 hover:bg-red-500/30 text-red-400
                       rounded-xl text-sm font-medium transition-colors"
          >
            Try Again
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6">

      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-bold text-admin-text flex items-center gap-2.5">
            <SettingsIcon className="w-6 h-6 text-admin-muted" />
            Site Settings
          </h1>
          <p className="text-admin-muted text-sm mt-0.5">
            Configure your public site appearance and information
          </p>
        </div>
        {isDirty && (
          <span className="px-3 py-1 rounded-full text-xs font-semibold
                           bg-amber-500/15 text-amber-400 border border-amber-500/20">
            Unsaved changes
          </span>
        )}
      </div>

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-6">

        {/* Branding */}
        <div className="bg-admin-card border border-admin-border rounded-2xl p-6 space-y-5">
          <h2 className="font-semibold text-admin-text flex items-center gap-2">
            <GlobeIcon className="w-4 h-4 text-admin-muted" />
            Branding
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
              <label className={labelCls}>Site Name *</label>
              <input {...register('siteName')} placeholder="My Site" className={inputCls} />
              {errors.siteName && (
                <p className="mt-1 text-xs text-red-400">{errors.siteName.message}</p>
              )}
            </div>
            <div>
              <label className={labelCls}>Contact Email</label>
              <input
                {...register('contactEmail')}
                type="email" placeholder="hello@yoursite.com"
                className={inputCls}
              />
              {errors.contactEmail && (
                <p className="mt-1 text-xs text-red-400">{errors.contactEmail.message}</p>
              )}
            </div>
          </div>

          <div>
            <label className={labelCls}>Logo URL</label>
            <input
              {...register('logoUrl')}
              placeholder="https://res.cloudinary.com/..."
              className={inputCls}
            />
            <p className="mt-1 text-xs text-admin-muted/60">
              Upload to Media Library and paste the URL here.
            </p>
            {errors.logoUrl && (
              <p className="mt-1 text-xs text-red-400">{errors.logoUrl.message}</p>
            )}
          </div>

          {/* Brand color */}
          <div>
            <label className={labelCls}>
              Brand Color
              <span className="ml-2 font-mono text-brand-400 text-xs">{primaryColor || '#3B82F6'}</span>
            </label>
            <ColorPicker
              value={primaryColor || '#3B82F6'}
              onChange={(c) => setValue('primaryColor', c, { shouldDirty: true })}
            />
            {errors.primaryColor && (
              <p className="mt-1 text-xs text-red-400">{errors.primaryColor.message}</p>
            )}
          </div>

          {/* Live preview */}
          <div className="rounded-xl overflow-hidden border border-admin-border">
            <div className="bg-admin-bg px-4 py-2 text-xs text-admin-muted font-medium border-b border-admin-border">
              Live Preview — Header
            </div>
            <div className="bg-white px-4 py-3 flex items-center gap-3">
              <div
                className="w-8 h-8 rounded-lg flex items-center justify-center
                           text-white font-bold text-sm"
                style={{ backgroundColor: primaryColor || '#3B82F6' }}
              >
                {(siteName || 'S')[0].toUpperCase()}
              </div>
              <span className="font-bold text-gray-900 text-sm">{siteName || 'My Site'}</span>
              <div className="ml-auto">
                <span
                  className="px-3 py-1 rounded-lg text-white text-xs font-semibold"
                  style={{ backgroundColor: primaryColor || '#3B82F6' }}
                >
                  Get Started
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Social Links */}
        <div className="bg-admin-card border border-admin-border rounded-2xl p-6 space-y-5">
          <h2 className="font-semibold text-admin-text">Social Links</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {[
              { name: 'socialLinks.facebook',  label: 'Facebook',  placeholder: 'https://facebook.com/...' },
              { name: 'socialLinks.twitter',   label: 'X/Twitter', placeholder: 'https://twitter.com/...' },
              { name: 'socialLinks.instagram', label: 'Instagram', placeholder: 'https://instagram.com/...' },
            ].map(({ name, label, placeholder }) => (
              <div key={name}>
                <label className={labelCls}>{label}</label>
                <input
                  {...register(name)}
                  placeholder={placeholder}
                  className={inputCls}
                />
              </div>
            ))}
          </div>
        </div>

        {/* Footer */}
        <div className="bg-admin-card border border-admin-border rounded-2xl p-6 space-y-4">
          <h2 className="font-semibold text-admin-text">Footer</h2>
          <div>
            <label className={labelCls}>Footer Text</label>
            <input
              {...register('footerText')}
              placeholder={`© ${new Date().getFullYear()} My Site. All rights reserved.`}
              className={inputCls}
            />
            <p className="mt-1 text-xs text-admin-muted/60">
              Leave blank to use the default copyright text.
            </p>
          </div>
        </div>

        {/* Razorpay Payment Settings */}
<div className="bg-admin-card border border-admin-border rounded-2xl p-6 space-y-5">
  <div className="flex items-start justify-between">
    <div>
      <h2 className="font-semibold text-admin-text flex items-center gap-2">
        <PaymentIcon className="w-4 h-4 text-admin-muted" />
        Payment Settings — Razorpay
      </h2>
      <p className="text-admin-muted text-xs mt-1">
        Add your Razorpay credentials to enable online payments for bookings.
      </p>
    </div>
    <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border shrink-0
                      ${watch('razorpayKeyId')
                        ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                        : 'bg-gray-500/10   text-gray-400   border-gray-500/20'}`}>
      {watch('razorpayKeyId') ? 'Configured' : 'Not configured'}
    </span>
  </div>

  {/* Option A notice */}
  <div className="bg-admin-bg border border-admin-border rounded-xl p-4">
    <p className="text-admin-muted text-xs leading-relaxed">
      <strong className="text-admin-text">Option A (Recommended):</strong> Add keys to{' '}
      <code className="bg-admin-bg border border-admin-border px-1.5 py-0.5 rounded text-brand-400 text-xs">
        .env.local
      </code>{' '}
      instead of storing here. Keys in environment variables are never written to the database.
      <br />
      <span className="text-admin-muted/60 mt-1 block">
        RAZORPAY_KEY_ID=rzp_live_xxx &nbsp;&nbsp; RAZORPAY_KEY_SECRET=xxx &nbsp;&nbsp; NEXT_PUBLIC_PAYMENT_ENABLED=true
      </span>
    </p>
  </div>

  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
    <div>
      <label className={labelCls}>Key ID</label>
      <input
        {...register('razorpayKeyId')}
        placeholder="rzp_live_xxxxxxxxxx"
        className={inputCls}
      />
      <p className="mt-1 text-xs text-admin-muted/60">
        Starts with rzp_live_ (production) or rzp_test_ (testing).
      </p>
    </div>
    <div>
      <label className={labelCls}>
        Key Secret
        <span className="ml-1.5 text-amber-400 text-xs font-normal">— stored encrypted</span>
      </label>
      <input
        {...register('razorpayKeySecret')}
        type="password"
        placeholder="••••••••••••••••••••"
        className={inputCls}
        autoComplete="new-password"
      />
      <p className="mt-1 text-xs text-admin-muted/60">
        Never shown in plaintext after saving.
      </p>
    </div>
    <div>
      <label className={labelCls}>Merchant Name</label>
      <input
        {...register('razorpayMerchantName')}
        placeholder="HYS Services"
        className={inputCls}
      />
    </div>
    <div>
      <label className={labelCls}>Support Email</label>
      <input
        {...register('razorpaySupportEmail')}
        type="email"
        placeholder="payments@hysservices.com"
        className={inputCls}
      />
    </div>
  </div>

  <div className="flex items-start gap-3 bg-amber-500/10 border border-amber-500/20 rounded-xl p-4">
    <WarningIcon className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
    <p className="text-amber-300 text-xs leading-relaxed">
      The Key Secret is sensitive. It is stored in Firestore and protected by your security rules.
      Only superadmin accounts can read or write payment settings.
      For maximum security, use Option A (.env.local) instead.
    </p>
  </div>
</div>

        {/* Save */}
        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={loadSettings}
            disabled={!isDirty || saving}
            className="px-5 py-2.5 text-admin-muted hover:text-admin-text text-sm
                       font-medium transition-colors disabled:opacity-40"
          >
            Discard changes
          </button>
          <button
            type="submit"
            disabled={saving || !isDirty}
            className="px-6 py-2.5 bg-brand-600 hover:bg-brand-700 text-white text-sm
                       font-semibold rounded-xl transition-colors disabled:opacity-40
                       disabled:cursor-not-allowed flex items-center gap-2"
          >
            {saving ? (
              <>
                <SpinnerIcon className="w-4 h-4" />
                Saving…
              </>
            ) : (
              <>
                <CheckIcon className="w-4 h-4" />
                Save Settings
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}