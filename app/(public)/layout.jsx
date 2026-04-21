import Link from 'next/link';

// ISR: re-fetch settings every 60 seconds in both modes
export const revalidate = 60;

const DEFAULT_SETTINGS = {
  siteName:     'My Site',
  logoUrl:      '',
  primaryColor: '#3B82F6',
  socialLinks:  { facebook: '', twitter: '', instagram: '' },
  contactEmail: '',
  footerText:   '',
};

async function getSettings() {
  const mode = process.env.NEXT_PUBLIC_BACKEND_MODE;

  try {
    if (mode === 'server') {
      const prisma    = (await import('@/lib/prisma/client')).default;
      const settings  = await prisma.settings.findUnique({ where: { id: 1 } });
      if (!settings) return DEFAULT_SETTINGS;
      return {
        siteName:     settings.siteName,
        logoUrl:      settings.logoUrl      ?? '',
        primaryColor: settings.primaryColor ?? '#3B82F6',
        socialLinks:  settings.socialLinksJson ?? {},
        contactEmail: settings.contactEmail ?? '',
        footerText:   settings.footerText   ?? '',
      };
    }

    if (mode === 'firebase') {
      // Firebase client SDK works in Node.js (uses fetch under the hood).
      // This is a one-time read for SSR; onSnapshot is handled per-page client-side.
      const { db }      = await import('@/lib/firebase/config');
      const { doc, getDoc } = await import('firebase/firestore');
      const snap        = await getDoc(doc(db, 'settings', 'global'));
      if (!snap.exists()) return DEFAULT_SETTINGS;
      const d = snap.data();
      return {
        siteName:     d.siteName     ?? DEFAULT_SETTINGS.siteName,
        logoUrl:      d.logoUrl      ?? '',
        primaryColor: d.primaryColor ?? '#3B82F6',
        socialLinks:  d.socialLinks  ?? {},
        contactEmail: d.contactEmail ?? '',
        footerText:   d.footerText   ?? '',
      };
    }
  } catch (err) {
    console.error('[public layout] getSettings failed — using defaults:', err.message);
  }

  return DEFAULT_SETTINGS;
}

export default async function PublicLayout({ children }) {
  const settings = await getSettings();
  const {
    siteName,
    logoUrl,
    primaryColor,
    socialLinks,
    footerText,
  } = settings;

  const SOCIAL_ICONS = {
    facebook:  'f',
    twitter:   '𝕏',
    instagram: '◎',
  };

  return (
    <div
      className="min-h-screen flex flex-col bg-white text-gray-900"
      style={{ '--color-brand': primaryColor }}
    >
      {/*
        Inject primary color as a CSS custom property.
        Components that need the brand color use:
          style={{ color: 'var(--color-brand)' }} or
          style={{ backgroundColor: 'var(--color-brand)' }}
      */}
      <style>{`
        :root { --color-brand: ${primaryColor}; }
        .btn-brand {
          background-color: ${primaryColor};
          color: #fff;
        }
        .btn-brand:hover {
          filter: brightness(0.9);
        }
        a.text-brand { color: ${primaryColor}; }
      `}</style>

      {/* ── Header ─────────────────────────────────────────────────────── */}
      <header className="border-b border-gray-200 bg-white/80 backdrop-blur-sm sticky top-0 z-40">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Link href="/home" className="flex items-center gap-3 shrink-0 hover:opacity-80 transition-opacity">
            {logoUrl ? (
              <img
                src={logoUrl}
                alt={`${siteName} logo`}
                className="h-8 w-auto object-contain"
                loading="eager"
              />
            ) : (
              <span
                className="w-8 h-8 rounded-lg flex items-center justify-center text-white text-sm font-bold"
                style={{ backgroundColor: primaryColor }}
              >
                {siteName[0]?.toUpperCase() ?? 'S'}
              </span>
            )}
            <span className="font-bold text-gray-900 text-lg">{siteName}</span>
          </Link>
        </div>
      </header>

      {/* ── Page content ───────────────────────────────────────────────── */}
      <main className="flex-1">
        {children}
      </main>

      {/* ── Footer ─────────────────────────────────────────────────────── */}
      <footer className="border-t border-gray-200 bg-gray-50">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <p className="text-gray-500 text-sm text-center sm:text-left">
            {footerText || `© ${new Date().getFullYear()} ${siteName}. All rights reserved.`}
          </p>

          {/* Social links */}
          {Object.entries(socialLinks ?? {}).some(([, v]) => !!v) && (
            <div className="flex items-center gap-4">
              {Object.entries(socialLinks ?? {}).map(([platform, url]) =>
                url ? (
                  <a
                    key={platform}
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={platform}
                    className="text-gray-400 hover:text-gray-600 transition-colors text-sm font-medium"
                  >
                    {SOCIAL_ICONS[platform] ?? platform}
                  </a>
                ) : null,
              )}
            </div>
          )}
        </div>
      </footer>
    </div>
  );
}