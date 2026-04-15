import Link from "next/link";
import type { Metadata } from "next";
import { getPublicSettings } from "@/lib/public-data";

// FIX (Issue #3): Added revalidate = 60.
//
// Without this, Next.js App Router has no instruction to cache the layout
// segment's data. The layout's async getPublicSettings() call was executed
// on every single inbound request to every public page, completely bypassing
// the ISR model for the header, footer, and brand color.
//
// With revalidate = 60:
//   - The layout segment is cached for 60 seconds (matching [slug]/page.tsx)
//   - on-demand revalidatePath("/", "layout") in the settings PATCH handler
//     still works as an immediate override when admin saves settings
//   - Together these two mechanisms mean: settings changes appear within
//     ~0 seconds (on-demand revalidation) or at most 60 seconds (TTL fallback)
export const revalidate = 60;

export const metadata: Metadata = {
  robots: { index: true, follow: true },
};

export default async function PublicLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const settings = await getPublicSettings();
  const { siteName, logoUrl, primaryColor, socialLinks, footerText } = settings;

  const socialItems = [
    { href: socialLinks.facebook,  label: "Facebook",   icon: "f" },
    { href: socialLinks.twitter,   label: "Twitter / X", icon: "𝕏" },
    { href: socialLinks.instagram, label: "Instagram",  icon: "◎" },
  ].filter((s) => Boolean(s.href));

  return (
    <>
      {/*
        Inject CSS custom properties derived from admin settings.
        Using a <style> tag in a Server Component avoids a flash of un-themed
        content that would occur with a client-side approach. The primaryColor
        value is validated by Zod as /^#[0-9A-Fa-f]{6}$/ before being stored,
        so it is safe to embed directly into a style block.
      */}
      <style
        dangerouslySetInnerHTML={{
          __html: `
            :root {
              --color-brand: ${primaryColor};
              --color-brand-light: ${primaryColor}22;
            }
            .btn-brand {
              background-color: var(--color-brand);
              color: #ffffff;
            }
            .btn-brand:hover { opacity: 0.9; }
            .text-brand  { color: var(--color-brand); }
            .border-brand { border-color: var(--color-brand); }

            /* Base typography for custom HTML sections */
            .custom-html-content h1 { font-size: 2rem; font-weight: 700; margin-bottom: 1rem; color: #0f172a; }
            .custom-html-content h2 { font-size: 1.5rem; font-weight: 700; margin-bottom: 0.75rem; color: #0f172a; }
            .custom-html-content h3 { font-size: 1.25rem; font-weight: 600; margin-bottom: 0.5rem; color: #0f172a; }
            .custom-html-content p  { margin-bottom: 1rem; line-height: 1.75; color: #334155; }
            .custom-html-content ul { list-style: disc; padding-left: 1.5rem; margin-bottom: 1rem; }
            .custom-html-content ol { list-style: decimal; padding-left: 1.5rem; margin-bottom: 1rem; }
            .custom-html-content li { margin-bottom: 0.25rem; color: #334155; }
            .custom-html-content a  { color: var(--color-brand); text-decoration: underline; }
            .custom-html-content a:hover { opacity: 0.8; }
            .custom-html-content blockquote {
              border-left: 4px solid var(--color-brand);
              padding-left: 1rem; margin: 1.5rem 0;
              color: #64748b; font-style: italic;
            }
            .custom-html-content pre {
              background: #f1f5f9; padding: 1rem;
              border-radius: 0.5rem; overflow-x: auto;
            }
            .custom-html-content code {
              font-family: ui-monospace, monospace;
              font-size: 0.875rem; background: #f1f5f9;
              padding: 0.125rem 0.375rem; border-radius: 0.25rem;
            }
            .custom-html-content pre code { background: none; padding: 0; }
            .custom-html-content img { max-width: 100%; border-radius: 0.5rem; height: auto; }
            .custom-html-content table { width: 100%; border-collapse: collapse; margin-bottom: 1rem; }
            .custom-html-content th,
            .custom-html-content td { border: 1px solid #e2e8f0; padding: 0.5rem 0.75rem; text-align: left; }
            .custom-html-content th { background: #f8fafc; font-weight: 600; }
            .custom-html-content hr { border: none; border-top: 1px solid #e2e8f0; margin: 2rem 0; }
          `,
        }}
      />

      <div className="flex flex-col min-h-screen">
        {/* ── Header ── */}
        <header className="sticky top-0 z-50 bg-white/95 backdrop-blur-sm border-b border-surface-200 shadow-sm">
          <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
            <Link
              href="/home"
              className="flex items-center gap-3 hover:opacity-80 transition-opacity"
            >
              {logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={logoUrl}
                  alt={`${siteName} logo`}
                  className="h-8 w-auto object-contain"
                />
              ) : (
                <div
                  className="h-8 w-8 rounded-lg flex items-center justify-center text-white text-sm font-bold shrink-0"
                  style={{ backgroundColor: primaryColor }}
                  aria-hidden="true"
                >
                  {siteName.charAt(0).toUpperCase()}
                </div>
              )}
              <span className="font-semibold text-surface-900 text-lg">
                {siteName}
              </span>
            </Link>
          </div>
        </header>

        {/* ── Main content ── */}
        <main className="flex-1" id="main-content">
          {children}
        </main>

        {/* ── Footer ── */}
        <footer className="bg-surface-900 text-surface-400">
          <div className="max-w-6xl mx-auto px-6 py-10">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-6">
              {/* Branding */}
              <div className="flex items-center gap-2">
                <div
                  className="h-6 w-6 rounded flex items-center justify-center text-white text-xs font-bold shrink-0"
                  style={{ backgroundColor: primaryColor }}
                  aria-hidden="true"
                >
                  {siteName.charAt(0).toUpperCase()}
                </div>
                <span className="text-sm text-surface-300 font-medium">
                  {siteName}
                </span>
              </div>

              {/* Footer text */}
              {footerText && (
                <p className="text-sm text-center text-surface-500">
                  {footerText}
                </p>
              )}

              {/* Social links */}
              {socialItems.length > 0 && (
                <div className="flex items-center gap-4">
                  {socialItems.map(({ href, label, icon }) => (
                    
                      key={label}
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={label}
                      className="text-surface-500 hover:text-white transition-colors text-sm font-bold"
                    >
                      {icon}
                    </a>
                  ))}
                </div>
              )}
            </div>
          </div>
        </footer>
      </div>
    </>
  );
}
