'use client';

import { useEffect, useState }  from 'react';
import Link                     from 'next/link';
import { usePathname }          from 'next/navigation';
import {
  usePublicAuthStore,
  ROLE_REDIRECTS,
}                               from '@/store/publicAuthStore';
import {
  HomeIcon, ServicesIcon, UserIcon,
  DashboardIcon, MenuIcon, CloseIcon, LogoutIcon,
}                               from '@/components/icons';

const NAV_LINKS = [
  { href: '/home',     label: 'Home',     Icon: HomeIcon     },
  { href: '/services', label: 'Services', Icon: ServicesIcon },
];

export default function PublicNav({
  siteName     = 'HYS Services',
  logoUrl      = '',
  primaryColor = '#3B82F6',
}) {
  const pathname = usePathname();
  const { user, isLoading, initialize, logout } = usePublicAuthStore();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled,   setScrolled]   = useState(false);

  useEffect(() => { initialize(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setMobileOpen(false); }, [pathname]);

  useEffect(() => {
    const handler = () => setScrolled(window.scrollY > 10);
    window.addEventListener('scroll', handler, { passive: true });
    return () => window.removeEventListener('scroll', handler);
  }, []);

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

        {/* ── Logo — FIXED: always visible on all screen sizes ───────────── */}
        <Link
          href="/home"
          className="flex items-center gap-2.5 shrink-0 hover:opacity-80 transition-opacity
                     min-w-0"
        >
          {logoUrl ? (
            <img src={logoUrl} alt={siteName}
                 className="h-8 w-auto object-contain flex-shrink-0" />
          ) : (
            <div
              className="w-8 h-8 rounded-lg flex items-center justify-center
                         text-white font-bold text-sm shadow-sm flex-shrink-0"
              style={{ backgroundColor: primaryColor }}
            >
              {siteName[0]?.toUpperCase() ?? 'H'}
            </div>
          )}
          {/*
            BUG FIX: Previously used `hidden sm:block` which hid the text on mobile.
            Now uses flex with min-w-0 + truncate so text is always visible
            but never overflows on small screens.
          */}
          <span className="font-bold text-gray-900 text-base sm:text-lg tracking-tight
                           truncate max-w-[140px] sm:max-w-none">
            {siteName}
          </span>
        </Link>

        {/* ── Desktop nav ───────────────────────────────────────────────── */}
        <nav className="hidden md:flex items-center gap-1">
          {NAV_LINKS.map(({ href, label, Icon }) => (
            <Link
              key={href}
              href={href}
              className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-medium
                          transition-colors
                          ${pathname === href || pathname.startsWith(href + '/')
                            ? 'text-gray-900 bg-gray-100'
                            : 'text-gray-500 hover:text-gray-900 hover:bg-gray-50'}`}
            >
              <Icon className="w-4 h-4" />
              {label}
            </Link>
          ))}
        </nav>

        {/* ── Desktop auth ──────────────────────────────────────────────── */}
        <div className="hidden md:flex items-center gap-2">
          {isLoading ? (
            <div className="w-8 h-8 border-2 border-gray-200 border-t-gray-500
                            rounded-full animate-spin" />
          ) : user ? (
            <>
              <Link
                href={dashboardHref}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm
                           font-semibold text-white shadow-sm transition-all"
                style={{ backgroundColor: primaryColor }}
              >
                <DashboardIcon className="w-4 h-4" />
                My Dashboard
              </Link>
              <button
                onClick={logout}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm
                           font-medium text-gray-500 hover:text-gray-700 hover:bg-gray-100
                           transition-colors"
              >
                <LogoutIcon className="w-4 h-4" />
                Sign out
              </button>
            </>
          ) : (
            <>
              <Link
                href="/auth/login"
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm
                           font-medium text-gray-600 hover:text-gray-900 hover:bg-gray-50
                           transition-colors"
              >
                <UserIcon className="w-4 h-4" />
                Sign in
              </Link>
              <Link
                href="/auth/signup"
                className="px-4 py-2 rounded-xl text-sm font-semibold text-white
                           shadow-sm transition-all"
                style={{ backgroundColor: primaryColor }}
              >
                Get Started
              </Link>
            </>
          )}
        </div>

        {/* ── Mobile hamburger ──────────────────────────────────────────── */}
        <button
          onClick={() => setMobileOpen(!mobileOpen)}
          className="md:hidden p-2.5 rounded-xl text-gray-500 hover:bg-gray-100
                     transition-colors flex-shrink-0"
          aria-label="Toggle menu"
        >
          {mobileOpen ? <CloseIcon /> : <MenuIcon />}
        </button>
      </div>

      {/* ── Mobile menu ───────────────────────────────────────────────── */}
      {mobileOpen && (
        <div className="md:hidden border-t border-gray-100 bg-white animate-fade-in">
          <div className="max-w-6xl mx-auto px-4 py-4 space-y-1">
            {NAV_LINKS.map(({ href, label, Icon }) => (
              <Link
                key={href}
                href={href}
                className={`flex items-center gap-2.5 px-4 py-3 rounded-xl text-sm
                            font-medium transition-colors
                            ${pathname === href
                              ? 'bg-gray-100 text-gray-900'
                              : 'text-gray-600 hover:bg-gray-50'}`}
              >
                <Icon className="w-4 h-4" />
                {label}
              </Link>
            ))}

            <div className="pt-3 border-t border-gray-100 space-y-2">
              {user ? (
                <>
                  <Link
                    href={dashboardHref}
                    className="flex items-center justify-center gap-2 w-full px-4 py-3
                               rounded-xl text-sm font-semibold text-white"
                    style={{ backgroundColor: primaryColor }}
                  >
                    <DashboardIcon className="w-4 h-4" />
                    My Dashboard
                  </Link>
                  <button
                    onClick={logout}
                    className="flex items-center justify-center gap-2 w-full px-4 py-3
                               rounded-xl text-sm font-medium text-gray-500
                               hover:bg-gray-50 transition-colors"
                  >
                    <LogoutIcon className="w-4 h-4" />
                    Sign out
                  </button>
                </>
              ) : (
                <>
                  <Link
                    href="/auth/signup"
                    className="flex items-center justify-center gap-2 w-full px-4 py-3
                               rounded-xl text-sm font-semibold text-white"
                    style={{ backgroundColor: primaryColor }}
                  >
                    Get Started — Free
                  </Link>
                  <Link
                    href="/auth/login"
                    className="flex items-center justify-center gap-2 w-full px-4 py-3
                               rounded-xl text-center text-sm font-medium text-gray-600
                               border border-gray-200 hover:bg-gray-50 transition-colors"
                  >
                    <UserIcon className="w-4 h-4" />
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