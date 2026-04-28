'use client';

import { useEffect, useState } from 'react';
import Link                    from 'next/link';
import { usePathname }         from 'next/navigation';
import { usePublicAuthStore, ROLE_REDIRECTS } from '@/store/publicAuthStore';

const NAV_LINKS = [
  { href: '/home',     label: 'Home'     },
  { href: '/services', label: 'Services' },
];

export default function PublicNav({ siteName = 'My Site', logoUrl = '', primaryColor = '#3B82F6' }) {
  const pathname = usePathname();
  const { user, isLoading, initialize, logout } = usePublicAuthStore();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled,   setScrolled]   = useState(false);

  // Initialize auth state once
  useEffect(() => {
    initialize();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Close mobile menu on route change
  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  // Header shadow on scroll
  useEffect(() => {
    const handler = () => setScrolled(window.scrollY > 10);
    window.addEventListener('scroll', handler, { passive: true });
    return () => window.removeEventListener('scroll', handler);
  }, []);

  // Prevent body scroll when mobile menu is open
  useEffect(() => {
    document.body.style.overflow = mobileOpen ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [mobileOpen]);

  const dashboardHref = user ? (ROLE_REDIRECTS[user.role] ?? '/auth/login') : '/auth/login';

  return (
    <header
      className={`sticky top-0 z-40 bg-white transition-all duration-200
                  ${scrolled ? 'shadow-sm border-b border-gray-100' : 'border-b border-transparent'}`}
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">

        {/* Logo */}
        <Link
          href="/home"
          className="flex items-center gap-3 shrink-0 hover:opacity-80 transition-opacity"
        >
          {logoUrl ? (
            <img src={logoUrl} alt={siteName} className="h-9 w-auto object-contain" />
          ) : (
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center
                         text-white font-bold text-sm shadow-sm"
              style={{ backgroundColor: primaryColor }}
            >
              {siteName[0]?.toUpperCase() ?? 'S'}
            </div>
          )}
          <span className="font-bold text-gray-900 text-lg tracking-tight hidden sm:block">
            {siteName}
          </span>
        </Link>

        {/* Desktop nav links */}
        <nav className="hidden md:flex items-center gap-1">
          {NAV_LINKS.map(({ href, label }) => (
            <Link
              key={href}
              href={href}
              className={`px-4 py-2 rounded-xl text-sm font-medium transition-colors
                          ${pathname === href || pathname.startsWith(href + '/')
                            ? 'text-gray-900 bg-gray-100'
                            : 'text-gray-500 hover:text-gray-900 hover:bg-gray-50'}`}
            >
              {label}
            </Link>
          ))}
        </nav>

        {/* Desktop auth buttons */}
        <div className="hidden md:flex items-center gap-2">
          {isLoading ? (
            <div className="w-8 h-8 border-2 border-gray-200 border-t-gray-500
                            rounded-full animate-spin" />
          ) : user ? (
            <>
              <Link
                href={dashboardHref}
                className="px-4 py-2 rounded-xl text-sm font-semibold text-white shadow-sm"
                style={{ backgroundColor: primaryColor }}
              >
                My Dashboard
              </Link>
              <button
                onClick={logout}
                className="px-4 py-2 rounded-xl text-sm font-medium text-gray-500
                           hover:text-gray-700 hover:bg-gray-100 transition-colors"
              >
                Sign out
              </button>
            </>
          ) : (
            <>
              <Link
                href="/auth/login"
                className="px-4 py-2 rounded-xl text-sm font-medium text-gray-600
                           hover:text-gray-900 hover:bg-gray-50 transition-colors"
              >
                Sign in
              </Link>
              <Link
                href="/auth/signup"
                className="px-4 py-2 rounded-xl text-sm font-semibold text-white shadow-sm"
                style={{ backgroundColor: primaryColor }}
              >
                Get Started
              </Link>
            </>
          )}
        </div>

        {/* Mobile hamburger */}
        <button
          onClick={() => setMobileOpen(!mobileOpen)}
          className="md:hidden p-2.5 rounded-xl text-gray-500 hover:bg-gray-100 transition-colors"
          aria-label="Toggle menu"
        >
          {mobileOpen ? (
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          ) : (
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5M3.75 17.25h16.5" />
            </svg>
          )}
        </button>
      </div>

      {/* Mobile menu */}
      {mobileOpen && (
        <div className="md:hidden border-t border-gray-100 bg-white animate-fade-in">
          <div className="max-w-6xl mx-auto px-4 py-4 space-y-1">
            {NAV_LINKS.map(({ href, label }) => (
              <Link
                key={href}
                href={href}
                className={`block px-4 py-3 rounded-xl text-sm font-medium transition-colors
                            ${pathname === href
                              ? 'bg-gray-100 text-gray-900'
                              : 'text-gray-600 hover:bg-gray-50'}`}
              >
                {label}
              </Link>
            ))}
            <div className="pt-3 border-t border-gray-100 space-y-2">
              {user ? (
                <>
                  <Link
                    href={dashboardHref}
                    className="block w-full px-4 py-3 rounded-xl text-center text-sm
                               font-semibold text-white"
                    style={{ backgroundColor: primaryColor }}
                  >
                    My Dashboard
                  </Link>
                  <button
                    onClick={logout}
                    className="block w-full px-4 py-3 rounded-xl text-sm font-medium
                               text-gray-500 text-center hover:bg-gray-50 transition-colors"
                  >
                    Sign out
                  </button>
                </>
              ) : (
                <>
                  <Link
                    href="/auth/signup"
                    className="block w-full px-4 py-3 rounded-xl text-center text-sm
                               font-semibold text-white"
                    style={{ backgroundColor: primaryColor }}
                  >
                    Get Started — Free
                  </Link>
                  <Link
                    href="/auth/login"
                    className="block w-full px-4 py-3 rounded-xl text-center text-sm
                               font-medium text-gray-600 border border-gray-200
                               hover:bg-gray-50 transition-colors"
                  >
                    Sign in
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}