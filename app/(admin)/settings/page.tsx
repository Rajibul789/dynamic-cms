"use client";

import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useSettingsStore } from "@/store/settingsStore";
import { SettingsSchema, type SettingsInput } from "@/lib/validators/schemas";
import { LoadingSpinner } from "@/components/shared/LoadingSpinner";
import { MigrationWarning } from "@/components/admin/MigrationWarning";

export default function SettingsPage() {
  const { settings, isLoading, isSaving, fetchSettings, updateSettings } =
    useSettingsStore();
  const [mode] = useState(
    process.env.NEXT_PUBLIC_BACKEND_MODE ?? "unknown"
  );

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isDirty },
  } = useForm<SettingsInput>({
    resolver: zodResolver(SettingsSchema),
  });

  useEffect(() => {
    fetchSettings();
  }, []);

  useEffect(() => {
    if (settings) {
      reset({
        siteName: settings.siteName,
        logoUrl: settings.logoUrl,
        primaryColor: settings.primaryColor,
        socialLinks: settings.socialLinks,
        contactEmail: settings.contactEmail,
        footerText: settings.footerText,
      });
    }
  }, [settings, reset]);

  const onSubmit = async (data: SettingsInput) => {
    await updateSettings(data);
    reset(data);
  };

  if (isLoading) {
    return (
      <div className="p-6 flex items-center justify-center min-h-[400px]">
        <LoadingSpinner label="Loading settings…" />
      </div>
    );
  }

  return (
    <div className="p-6 max-w-3xl mx-auto">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-surface-900">Settings</h1>
        <p className="text-sm text-surface-500 mt-0.5">
          Configure your site's appearance and information.
        </p>
      </div>

      {/* Migration warning — shown when backend mode changes */}
      <div className="mb-6">
        <MigrationWarning />
      </div>

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-6">

        {/* Backend mode indicator */}
        <div className="card bg-surface-50 flex items-center gap-4">
          <div className="text-2xl" aria-hidden="true">
            {mode === "firebase" ? "🔥" : "🗄️"}
          </div>
          <div>
            <p className="text-sm font-medium text-surface-700">
              Backend Mode
            </p>
            <p className="text-xs text-surface-400 mt-0.5">
              Active mode:{" "}
              <code className="font-mono bg-surface-200 px-1.5 py-0.5 rounded">
                {mode}
              </code>
              {" — "}
              {mode === "firebase"
                ? "Firebase Firestore + Storage"
                : "MySQL + local file storage"}
            </p>
          </div>
        </div>

        {/* Site identity */}
        <div className="card space-y-4">
          <h2 className="text-sm font-semibold text-surface-700">
            Site Identity
          </h2>

          <div>
            <label htmlFor="siteName" className="form-label">
              Site Name *
            </label>
            <input
              id="siteName"
              className="form-input"
              placeholder="My Awesome Site"
              {...register("siteName")}
            />
            {errors.siteName && (
              <p className="form-error">{errors.siteName.message}</p>
            )}
          </div>

          <div>
            <label htmlFor="logoUrl" className="form-label">
              Logo URL
            </label>
            <input
              id="logoUrl"
              type="url"
              className="form-input"
              placeholder="https://…/logo.png"
              {...register("logoUrl")}
            />
            {errors.logoUrl && (
              <p className="form-error">{errors.logoUrl.message}</p>
            )}
          </div>

          <div>
            <label htmlFor="primaryColor" className="form-label">
              Primary Brand Color
            </label>
            <div className="flex items-center gap-3">
              <input
                type="color"
                id="primaryColorPicker"
                className="h-10 w-14 rounded-lg border border-surface-300 cursor-pointer p-1"
                {...register("primaryColor")}
              />
              <input
                type="text"
                className="form-input font-mono"
                placeholder="#3B82F6"
                {...register("primaryColor")}
              />
            </div>
            {errors.primaryColor && (
              <p className="form-error">{errors.primaryColor.message}</p>
            )}
          </div>
        </div>

        {/* Social links */}
        <div className="card space-y-4">
          <h2 className="text-sm font-semibold text-surface-700">
            Social Links
          </h2>
          {(["facebook", "twitter", "instagram"] as const).map(
            (platform) => (
              <div key={platform}>
                <label htmlFor={platform} className="form-label capitalize">
                  {platform}
                </label>
                <input
                  id={platform}
                  type="url"
                  className="form-input"
                  placeholder={`https://${platform}.com/…`}
                  {...register(`socialLinks.${platform}`)}
                />
                {errors.socialLinks?.[platform] && (
                  <p className="form-error">
                    {errors.socialLinks[platform]?.message}
                  </p>
                )}
              </div>
            )
          )}
        </div>

        {/* Contact & Footer */}
        <div className="card space-y-4">
          <h2 className="text-sm font-semibold text-surface-700">
            Contact & Footer
          </h2>

          <div>
            <label htmlFor="contactEmail" className="form-label">
              Contact Email
            </label>
            <input
              id="contactEmail"
              type="email"
              className="form-input"
              placeholder="hello@example.com"
              {...register("contactEmail")}
            />
            {errors.contactEmail && (
              <p className="form-error">{errors.contactEmail.message}</p>
            )}
          </div>

          <div>
            <label htmlFor="footerText" className="form-label">
              Footer Text
            </label>
            <textarea
              id="footerText"
              className="form-input resize-none"
              rows={2}
              placeholder="© 2024 My Site. All rights reserved."
              {...register("footerText")}
            />
          </div>
        </div>

        {/* Save */}
        <div className="flex items-center gap-3">
          <button
            type="submit"
            disabled={isSaving || !isDirty}
            className="btn-primary"
          >
            {isSaving ? (
              <span className="flex items-center gap-2">
                <svg
                  className="h-4 w-4 animate-spin"
                  viewBox="0 0 24 24"
                  fill="none"
                  aria-hidden="true"
                >
                  <circle
                    className="opacity-25"
                    cx="12"
                    cy="12"
                    r="10"
                    stroke="currentColor"
                    strokeWidth="4"
                  />
                  <path
                    className="opacity-75"
                    fill="currentColor"
                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
                  />
                </svg>
                Saving…
              </span>
            ) : (
              "Save Settings"
            )}
          </button>
          {!isDirty && !isSaving && (
            <span className="text-sm text-surface-400">
              All changes saved.
            </span>
          )}
        </div>
      </form>
    </div>
  );
}
