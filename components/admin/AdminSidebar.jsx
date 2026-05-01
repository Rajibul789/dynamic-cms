'use client';

import { useState, useEffect } from 'react';
import Link                    from 'next/link';
import { usePathname }         from 'next/navigation';
import { useAuthStore }        from '@/store/authStore';
import {
  DashboardIcon, PageIcon, CategoryIcon, UserIcon,
  WorkerIcon, BookingIcon, MediaIcon, SettingsIcon,
  TrashIcon, ServicesIcon,
} from '@/components/icons';

const NAV = [
  { href: '/dashboard',          label: 'Dashboard',     Icon: DashboardIcon, exact: true },
  { href: '/pages',              label: 'Pages',          Icon: PageIcon,      exact: true },
  { href: '/categories',         label: 'Categories',     Icon: CategoryIcon,  exact: true },
  { href: '/users',              label: 'Users',          Icon: UserIcon,      exact: true },
  { href: '/workers-admin',      label: 'Workers',        Icon: WorkerIcon,    exact: true },
  { href: '/bookings',           label: 'Bookings',       Icon: BookingIcon,   exact: true },
  { href: '/admin-job-requests', label: 'Job Requests',   Icon: ServicesIcon,  exact: true },
  { href: '/media',              label: 'Media',          Icon: MediaIcon,     exact: true },
  { href: '/settings',           label: 'Settings',       Icon: SettingsIcon,  exact: true },
];

const NAV_SECONDARY = [
  { href: '/pages/trash', label: 'Trash', Icon: TrashIcon, exact: true },
];

function NavLink({ href, label, Icon, exact, onClick }) {
  const pathname = usePathname();
  const active   = exact
    ? pathname === href
    : pathname.startsWith(href + '/') || pathname === href;

  return (
    <Link
      href={href}
      onClick={onClick}
      className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium
                  transition-all duration-150
                  ${active
                    ? 'bg-brand-600/20 text-brand-400'
                    : 'text-admin-muted hover:bg-white/[0.05] hover:text-admin-text'}`}
    >
      <Icon className="w-4 h-4 shrink-0" />
      <span>{label}</span>
      {active && (
        <span className="ml-auto w-1.5 h-1.5 rounded-full bg-brand-400" />
      )}
    </Link>
  );
}

function SidebarContent({ onClose }) {
  const { user, logout } = useAuthStore();

  return (
    <div className="flex flex-col h-full">

      {/* Brand */}
      <div className="px-5 py-5 border-b border-admin-border flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-brand-600 flex items-center justify-center shadow-glow-brand">
            <span className="text-white text-xs font-bold">C</span>
          </div>
          <span className="text-base font-bold text-admin-text tracking-tight">CMS Admin</span>
        </div>
        {/* Close button — mobile only */}
        {onClose && (
          <button
            onClick={onClose}
            className="lg:hidden p-1.5 rounded-lg text-admin-muted hover:text-admin-text
                       hover:bg-white/[0.05] transition-colors"
            aria-label="Close menu"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 py-4 overflow-y-auto scrollbar-thin space-y-0.5">
        <p className="px-3 mb-2 text-2xs font-semibold text-admin-muted/50 uppercase tracking-widest">
          Main
        </p>
        {NAV.map((item) => (
          <NavLink key={item.href} {...item} onClick={onClose} />
        ))}

        <div className="my-3 border-t border-admin-border" />

        <p className="px-3 mb-2 text-2xs font-semibold text-admin-muted/50 uppercase tracking-widest">
          Other
        </p>
        {NAV_SECONDARY.map((item) => (
          <NavLink key={item.href} {...item} onClick={onClose} />
        ))}
      </nav>

      {/* User footer */}
      {user && (
        <div className="px-4 py-4 border-t border-admin-border space-y-3">
          <div className="flex items-center gap-3 px-1">
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-brand-500 to-brand-700
                            flex items-center justify-center text-white text-xs font-bold shrink-0 shadow-md">
              {(user.name ?? user.email ?? '?')[0].toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-admin-text truncate">
                {user.name ?? 'Admin'}
              </p>
              <p className="text-[10px] text-admin-muted truncate">{user.email}</p>
            </div>
            <span className="shrink-0 px-1.5 py-0.5 rounded text-[10px] font-medium
                             bg-brand-600/20 text-brand-400 border border-brand-500/20">
              {user.role ?? 'admin'}
            </span>
          </div>

          <button
            onClick={() => { onClose?.(); logout(); }}
            className="w-full py-2 px-3 rounded-lg bg-admin-bg border border-admin-border
                       text-admin-muted hover:text-red-400 hover:border-red-500/40
                       text-xs font-medium transition-colors duration-150 text-left
                       flex items-center gap-2"
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round"
                d="M15.75 9V5.25A2.25 2.25 0 0013.5 3h-6a2.25 2.25 0 00-2.25 2.25v13.5A2.25 2.25 0 007.5 21h6a2.25 2.25 0 002.25-2.25V15M12 9l-3 3m0 0l3 3m-3-3h12.75" />
            </svg>
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}

export default function AdminSidebar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const pathname = usePathname();

  // Close drawer on route change
  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  // Prevent body scroll when drawer is open
  useEffect(() => {
    if (mobileOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [mobileOpen]);

  return (
    <>
      {/* ── Mobile hamburger button ─────────────────────────────────────────── */}
      <button
        onClick={() => setMobileOpen(true)}
        className="lg:hidden fixed top-4 left-4 z-40 p-2.5 rounded-xl bg-admin-sidebar
                   border border-admin-border text-admin-muted hover:text-admin-text
                   shadow-card transition-colors"
        aria-label="Open navigation menu"
      >
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5M3.75 17.25h16.5" />
        </svg>
      </button>

      {/* ── Mobile overlay backdrop ─────────────────────────────────────────── */}
      {mobileOpen && (
        <div
          className="lg:hidden fixed inset-0 z-40 bg-black/70 backdrop-blur-sm animate-fade-in"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* ── Mobile drawer ───────────────────────────────────────────────────── */}
      <aside
        className={`
          lg:hidden fixed inset-y-0 left-0 z-50 w-72 bg-admin-sidebar border-r border-admin-border
          transform transition-transform duration-300 ease-smooth shadow-modal
          ${mobileOpen ? 'translate-x-0 animate-slide-in-left' : '-translate-x-full'}
        `}
        aria-label="Navigation"
      >
        <SidebarContent onClose={() => setMobileOpen(false)} />
      </aside>

      {/* ── Desktop sidebar (always visible ≥ lg) ──────────────────────────── */}
      <aside
        className="hidden lg:flex flex-col w-60 shrink-0 bg-admin-sidebar border-r border-admin-border h-screen sticky top-0"
        aria-label="Navigation"
      >
        <SidebarContent />
      </aside>
    </>
  );
}