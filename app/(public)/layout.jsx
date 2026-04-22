import Link from 'next/link';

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
      const prisma   = (await import('@/lib/prisma/client')).default;
      const settings = await prisma.settings.findUnique({ where: { id: 1 } });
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
      const { db }          = await import('@/lib/firebase/config');
      const { doc, getDoc } = await import('firebase/firestore');
      const snap            = await getDoc(doc(db, 'settings', 'global'));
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
    console.error('[public layout] getSettings failed:', err.message);
  }
  return DEFAULT_SETTINGS;
}

const SOCIAL_META = {
  facebook:  { label: 'Facebook',  icon: 'f'  },
  twitter:   { label: 'X / Twitter', icon: '𝕏' },
  instagram: { label: 'Instagram', icon: '◎'  },
};

export default async function PublicLayout({ children }) {
  const { siteName, logoUrl, primaryColor, socialLinks, footerText } = await getSettings();

  const year = new Date().getFullYear();

  return (
    <div className="min-h-screen flex flex-col bg-white text-gray-900">

      {/*
        Inject dynamic brand color as a CSS custom property.
        .btn-brand, .text-brand, .bg-brand, .border-brand in globals.css
        all read this variable — no inline styles needed in child components.
      */}
      <style>{`:root{--color-brand:${primaryColor}}`}</style>

      {/* ── Sticky Header ─────────────────────────────────────────────────── */}
      <header className="sticky top-0 z-40 border-b border-gray-100 bg-white/90 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">

          {/* Logo + Site Name */}
          <Link
            href="/home"
            className="flex items-center gap-3 shrink-0 hover:opacity-80 transition-opacity"
          >
            {logoUrl ? (
              <img
                src={logoUrl}
                alt={`${siteName} logo`}
                className="h-9 w-auto object-contain"
                loading="eager"
              />
            ) : (
              <div
                className="w-9 h-9 rounded-xl flex items-center justify-center
                           text-white text-sm font-bold shadow-md"
                style={{ backgroundColor: primaryColor }}
              >
                {siteName[0]?.toUpperCase() ?? 'S'}
              </div>
            )}
            <span className="font-bold text-gray-900 text-lg tracking-tight">
              {siteName}
            </span>
          </Link>

          {/* Right — social links */}
          {Object.entries(socialLinks ?? {}).some(([, v]) => !!v) && (
            <div className="flex items-center gap-2">
              {Object.entries(socialLinks ?? {}).map(([platform, url]) =>
                url ? (
                  <a
                    key={platform}
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={SOCIAL_META[platform]?.label ?? platform}
                    className="w-9 h-9 rounded-lg flex items-center justify-center
                               text-gray-400 hover:text-gray-700 hover:bg-gray-100
                               text-sm font-bold transition-all duration-150"
                  >
                    {SOCIAL_META[platform]?.icon ?? platform[0].toUpperCase()}
                  </a>
                ) : null,
              )}
            </div>
          )}
        </div>
      </header>

      {/* ── Page content ──────────────────────────────────────────────────── */}
      <main className="flex-1 animate-fade-in">
        {children}
      </main>

      {/* ── Footer ────────────────────────────────────────────────────────── */}
      <footer className="border-t border-gray-100">
        {/* Upper footer */}
        <div className="bg-gray-50">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 flex flex-col sm:flex-row
                          items-start sm:items-center justify-between gap-6">
            {/* Brand */}
            <div className="flex items-center gap-3">
              {logoUrl ? (
                <img src={logoUrl} alt={siteName} className="h-7 w-auto object-contain opacity-70" />
              ) : (
                <div
                  className="w-7 h-7 rounded-lg flex items-center justify-center text-white text-xs font-bold"
                  style={{ backgroundColor: primaryColor }}
                >
                  {siteName[0]?.toUpperCase()}
                </div>
              )}
              <span className="font-semibold text-gray-700 text-sm">{siteName}</span>
            </div>

            {/* Social */}
            {Object.entries(socialLinks ?? {}).some(([, v]) => !!v) && (
              <div className="flex items-center gap-3">
                {Object.entries(socialLinks ?? {}).map(([platform, url]) =>
                  url ? (
                    <a
                      key={platform}
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={SOCIAL_META[platform]?.label ?? platform}
                      className="w-9 h-9 rounded-lg border border-gray-200 flex items-center justify-center
                                 text-gray-400 hover:border-gray-400 hover:text-gray-700
                                 text-xs font-bold transition-all duration-150"
                    >
                      {SOCIAL_META[platform]?.icon ?? platform[0].toUpperCase()}
                    </a>
                  ) : null,
                )}
              </div>
            )}
          </div>
        </div>

        {/* Lower footer */}
        <div className="bg-gray-100">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col sm:flex-row
                          items-center justify-between gap-2 text-xs text-gray-400">
            <p>
              {footerText || `© ${year} ${siteName}. All rights reserved.`}
            </p>
            <p>Powered by Dynamic CMS</p>
          </div>
        </div>
      </footer>
    </div>
  );
}