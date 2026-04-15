import Link from "next/link";

// This file handles notFound() calls from app/(public)/[slug]/page.tsx.
//
// WHY THIS FILE IS NEEDED (Issue #4):
// Next.js resolves not-found.tsx by traversing UP the route tree from the
// component that called notFound(). With only app/not-found.tsx present:
//
//   app/(public)/[slug]/page.tsx calls notFound()
//     → looks for app/(public)/[slug]/not-found.tsx  → missing
//     → looks for app/(public)/not-found.tsx          → missing (was the bug)
//     → falls back to app/not-found.tsx               → wrapped by app/layout.tsx only
//
// Result: public 404 pages rendered WITHOUT the public site header/footer/branding.
//
// With this file at app/(public)/not-found.tsx:
//     → looks for app/(public)/not-found.tsx          → FOUND ✓
//
// Result: this file is wrapped by:
//   1. app/layout.tsx            (root — <html>, <body>, fonts)
//   2. app/(public)/layout.tsx   (public — header, footer, brand CSS vars)
// So the 404 page has the full public site chrome. ✓
//
// The root app/not-found.tsx remains in place for admin/auth route 404s which
// should NOT show the public site header/footer.

export default function PublicNotFound() {
  return (
    <div className="min-h-[70vh] flex items-center justify-center px-6">
      <div className="text-center max-w-md">
        {/* Large 404 numeral */}
        <p
          className="text-9xl font-bold leading-none select-none"
          style={{ color: "var(--color-brand-light, #dbeafe)" }}
          aria-hidden="true"
        >
          404
        </p>

        <h1 className="mt-2 text-2xl font-bold text-surface-900">
          Page not found
        </h1>

        <p className="mt-3 text-surface-500 leading-relaxed">
          The page you're looking for doesn't exist or may have been moved.
        </p>

        <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
          <Link
            href="/home"
            className="btn-primary px-6 py-3 text-sm font-medium inline-flex items-center gap-2"
            style={{ backgroundColor: "var(--color-brand, #3b82f6)" }}
          >
            <span aria-hidden="true">←</span>
            Back to Home
          </Link>
        </div>

        <div
          className="mt-12 mx-auto w-16 h-1 rounded-full"
          style={{ backgroundColor: "var(--color-brand-light, #dbeafe)" }}
          aria-hidden="true"
        />
      </div>
    </div>
  );
}
