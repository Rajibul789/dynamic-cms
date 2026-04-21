'use client';

import { useEffect, useState }  from 'react';
import { useForm }              from 'react-hook-form';
import { zodResolver }          from '@hookform/resolvers/zod';
import { useSettingsStore }     from '@/store/settingsStore';
import { useContentStore }      from '@/store/contentStore';
import { useToast }             from '@/components/shared/Toast';
import MediaUploader            from '@/components/admin/MediaUploader';
import LoadingSpinner           from '@/components/shared/LoadingSpinner';
import { settingsSchema }       from '@/lib/validators/schemas';

export default function SettingsPage() {
  const { settings, isLoading, isSaving, showModeWarning, fetchSettings, saveSettings, dismissModeWarning } =
    useSettingsStore();
  const { fetchMedia } = useContentStore();
  const toast = useToast((s) => s.show);

  const [showMediaPicker, setShowMediaPicker] = useState(false);

  const { register, handleSubmit, reset, formState: { errors, isDirty } } = useForm({
    resolver:      zodResolver(settingsSchema),
    defaultValues: settings,
  });

  useEffect(() => {
    fetchSettings();
    fetchMedia();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Sync form values when settings load from the store
  useEffect(() => {
    reset(settings);
  }, [settings, reset]);

  async function onSubmit(data) {
    try {
      await saveSettings(data);
      toast('Settings saved.', 'success');
    } catch (err) {
      toast(err.message ?? 'Failed to save settings.', 'error');
    }
  }

  const inputCls =
    'w-full px-4 py-3 rounded-lg bg-admin-bg border border-admin-border text-admin-text text-sm ' +
    'placeholder-admin-muted/40 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent';

  const labelCls = 'block text-sm font-medium text-admin-muted mb-1.5';

  if (isLoading) {
    return (
      <div className="p-6 flex justify-center py-16">
        <LoadingSpinner size="lg" label="Loading settings…" />
      </div>
    );
  }

  return (
    <div className="p-6 max-w-3xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold text-admin-text">Settings</h1>

      {/* ── Migration warning banner ─────────────────────────────────────── */}
      {showModeWarning && (
        <div className="flex items-start gap-3 bg-amber-500/10 border border-amber-500/30 rounded-2xl px-5 py-4">
          <span className="text-amber-400 text-2xl shrink-0">⚠</span>
          <div className="flex-1">
            <p className="font-semibold text-amber-300">Backend mode mismatch detected</p>
            <p className="text-amber-300/70 text-sm mt-1">
              Your site's content was last saved under{' '}
              <code className="font-mono text-xs bg-amber-500/10 px-1 py-0.5 rounded">
                {settings._backendMode}
              </code>{' '}
              mode, but the app is currently running in{' '}
              <code className="font-mono text-xs bg-amber-500/10 px-1 py-0.5 rounded">
                {process.env.NEXT_PUBLIC_BACKEND_MODE}
              </code>{' '}
              mode. Data from the previous backend is not automatically migrated. Ensure you
              have migrated all content before proceeding.
            </p>
          </div>
          <button
            onClick={dismissModeWarning}
            className="text-amber-400/60 hover:text-amber-400 transition-colors text-lg leading-none shrink-0"
            aria-label="Dismiss"
          >
            ×
          </button>
        </div>
      )}

      {/* ── Backend mode indicator (read-only) ───────────────────────────── */}
      <div className="bg-admin-card border border-admin-border rounded-2xl px-5 py-4 flex items-center justify-between">
        <div>
          <p className="text-sm font-medium text-admin-text">Active Backend Mode</p>
          <p className="text-admin-muted text-xs mt-0.5">Controlled by NEXT_PUBLIC_BACKEND_MODE in .env.local</p>
        </div>
        <span className="px-3 py-1.5 rounded-lg bg-brand-600/15 text-brand-400 border border-brand-500/20 text-sm font-mono font-semibold">
          {process.env.NEXT_PUBLIC_BACKEND_MODE}
        </span>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-6">

        {/* Site Name */}
        <div>
          <label htmlFor="siteName" className={labelCls}>Site Name</label>
          <input id="siteName" {...register('siteName')} placeholder="My Awesome Site" className={inputCls} />
          {errors.siteName && <p className="mt-1.5 text-xs text-red-400">{errors.siteName.message}</p>}
        </div>

        {/* Logo URL */}
        <div>
          <label className={labelCls}>Logo URL</label>
          <div className="flex gap-2">
            <input {...register('logoUrl')} placeholder="https://..." className={`${inputCls} flex-1`} />
            <button
              type="button"
              onClick={() => setShowMediaPicker(!showMediaPicker)}
              className="px-3 py-2.5 rounded-lg bg-admin-bg border border-admin-border text-admin-muted
                         hover:border-brand-500/50 hover:text-brand-400 text-sm transition-colors"
            >
              Browse
            </button>
          </div>
          {errors.logoUrl && <p className="mt-1.5 text-xs text-red-400">{errors.logoUrl.message}</p>}

          {showMediaPicker && (
            <div className="mt-4 bg-admin-bg border border-admin-border rounded-xl p-4">
              <p className="text-xs font-medium text-admin-muted mb-3 uppercase tracking-wider">
                Select from Media Library
              </p>
              <MediaUploader
                onSelect={(url) => {
                  register('logoUrl').onChange({ target: { value: url } });
                  setShowMediaPicker(false);
                }}
              />
            </div>
          )}
        </div>

        {/* Primary color */}
        <div>
          <label htmlFor="primaryColor" className={labelCls}>Primary Brand Color</label>
          <div className="flex items-center gap-3">
            <input
              type="color"
              {...register('primaryColor')}
              className="w-12 h-12 rounded-lg border border-admin-border bg-admin-bg cursor-pointer p-1"
            />
            <input {...register('primaryColor')} placeholder="#3B82F6" className={`${inputCls} flex-1`} />
          </div>
          {errors.primaryColor && <p className="mt-1.5 text-xs text-red-400">{errors.primaryColor.message}</p>}
        </div>

        {/* Social Links */}
        <div className="space-y-3">
          <label className={labelCls}>Social Links</label>
          {['facebook', 'twitter', 'instagram'].map((platform) => (
            <div key={platform}>
              <label htmlFor={`socialLinks.${platform}`} className="block text-xs text-admin-muted mb-1 capitalize">
                {platform}
              </label>
              <input
                id={`socialLinks.${platform}`}
                {...register(`socialLinks.${platform}`)}
                placeholder={`https://${platform}.com/yourpage`}
                className={inputCls}
              />
              {errors.socialLinks?.[platform] && (
                <p className="mt-1 text-xs text-red-400">{errors.socialLinks[platform].message}</p>
              )}
            </div>
          ))}
        </div>

        {/* Contact Email */}
        <div>
          <label htmlFor="contactEmail" className={labelCls}>Contact Email</label>
          <input
            id="contactEmail"
            type="email"
            {...register('contactEmail')}
            placeholder="hello@example.com"
            className={inputCls}
          />
          {errors.contactEmail && <p className="mt-1.5 text-xs text-red-400">{errors.contactEmail.message}</p>}
        </div>

        {/* Footer Text */}
        <div>
          <label htmlFor="footerText" className={labelCls}>Footer Text</label>
          <textarea
            id="footerText"
            {...register('footerText')}
            placeholder="© 2025 My Site. All rights reserved."
            className={`${inputCls} resize-none`}
            rows={3}
          />
          {errors.footerText && <p className="mt-1.5 text-xs text-red-400">{errors.footerText.message}</p>}
        </div>

        {/* Save */}
        <div className="pt-2 flex justify-end">
          <button
            type="submit"
            disabled={isSaving || !isDirty}
            className="px-6 py-2.5 bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold rounded-lg
                       transition-colors disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-2"
          >
            {isSaving && (
              <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            )}
            {isSaving ? 'Saving…' : 'Save Settings'}
          </button>
        </div>
      </form>
    </div>
  );
}