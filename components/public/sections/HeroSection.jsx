'use client';

import Link                   from 'next/link';
import { usePublicAuthStore } from '@/store/publicAuthStore';

export default function HeroSection({
  heading            = '',
  subheading         = '',
  backgroundImageUrl = '',
  ctaText            = '',
  ctaLink            = '',
}) {
  const { user, isLoading } = usePublicAuthStore();

  /**
   * Hero button logic (per spec):
   * - Logged in  → /services (find/book workers)
   * - Logged out → /auth/signup (join the platform)
   * - External ctaLink (http/mailto) → use as-is regardless of auth state
   */
  const resolvedHref = (() => {
    // External link — always use as provided
    if (ctaLink && (ctaLink.startsWith('http') || ctaLink.startsWith('mailto'))) {
      return ctaLink;
    }
    // Smart routing — do not show until auth is resolved to avoid flicker
    if (!isLoading) {
      return user ? '/services' : '/auth/signup';
    }
    return ctaLink || '/auth/signup';
  })();

  return (
    <div
      className="relative min-h-[85vh] flex items-center justify-center text-center overflow-hidden"
      style={
        backgroundImageUrl
          ? {
              backgroundImage:    `url(${backgroundImageUrl})`,
              backgroundSize:     'cover',
              backgroundPosition: 'center',
            }
          : {}
      }
    >
      {/* Gradient background (no image) */}
      {!backgroundImageUrl && (
        <div
          className="absolute inset-0"
          style={{
            background: `linear-gradient(135deg,
              var(--color-brand, #2563eb) 0%,
              color-mix(in srgb, var(--color-brand, #2563eb) 60%, #7c3aed) 100%)`,
          }}
        />
      )}

      {backgroundImageUrl && (
        <>
          <div className="absolute inset-0 bg-black/55" />
          <div className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-black/40 to-transparent" />
        </>
      )}

      {/* Decorative blobs */}
      {!backgroundImageUrl && (
        <>
          <div className="absolute -top-32 -right-32 w-96 h-96 rounded-full bg-white/5 blur-3xl pointer-events-none" />
          <div className="absolute -bottom-32 -left-32 w-96 h-96 rounded-full bg-white/5 blur-3xl pointer-events-none" />
        </>
      )}

      {/* Content */}
      <div className="relative z-10 section-wrapper section-padding animate-fade-in-up">
        <div className="max-w-4xl mx-auto">
          {heading && (
            <h1 className="text-5xl sm:text-6xl md:text-7xl font-extrabold text-white
                           leading-[1.08] tracking-tight mb-6 text-balance drop-shadow-sm">
              {heading}
            </h1>
          )}
          {subheading && (
            <p className="text-lg sm:text-xl md:text-2xl text-white/80 max-w-2xl mx-auto
                          mb-10 leading-relaxed font-light">
              {subheading}
            </p>
          )}
          {ctaText && (
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
              <Link
                href={resolvedHref}
                className="inline-flex items-center gap-2 px-8 py-4 rounded-2xl
                           bg-white text-gray-900 font-bold text-base
                           hover:bg-gray-100 active:scale-95 transition-all duration-150
                           shadow-xl hover:shadow-2xl"
              >
                {ctaText}
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24"
                     stroke="currentColor" strokeWidth={2.5}>
                  <path strokeLinecap="round" strokeLinejoin="round"
                    d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" />
                </svg>
              </Link>

              {/* Secondary CTA for logged-out users */}
              {!user && !isLoading && (
                <Link
                  href="/auth/login"
                  className="inline-flex items-center gap-2 px-8 py-4 rounded-2xl
                             bg-white/10 hover:bg-white/20 text-white font-semibold text-base
                             border border-white/20 transition-all duration-150"
                >
                  Sign in
                </Link>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Wave divider */}
      <div className="absolute bottom-0 inset-x-0 pointer-events-none">
        <svg viewBox="0 0 1440 48" fill="none" xmlns="http://www.w3.org/2000/svg"
             className="w-full h-8 sm:h-12" preserveAspectRatio="none">
          <path
            d="M0 48L60 42C120 36 240 24 360 20C480 16 600 20 720 26C840 32 960 40 1080 40C1200 40 1320 32 1380 28L1440 24V48H0Z"
            fill="white"
          />
        </svg>
      </div>
    </div>
  );
}