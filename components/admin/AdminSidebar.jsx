'use client';

import Link             from 'next/link';
import { usePathname }  from 'next/navigation';
import { useAuthStore } from '@/store/authStore';

const NAV = [
  { href: '/dashboard', label: 'Dashboard', icon: '◫' },
  { href: '/pages',     label: 'Pages',     icon: '📄' },
  { href: '/media',     label: 'Media',     icon: '🖼' },
  { href: '/settings',  label: 'Settings',  icon: '⚙' },
];

const NAV_SECONDARY = [
  { href: '/pages/trash', label: 'Trash', icon: '🗑' },
];

export default function AdminSidebar() {
  const pathname = usePathname();
  const { user, logout } = useAuthStore();

  const linkClass = (href) => {
    const active = pathname === href || (href !== '/pages' && pathname.startsWith(`${href}/`));
    return `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors
            ${active
              ? 'bg-brand-600/15 text-brand-400'
              : 'text-admin-muted hover:bg-white/[0.04] hover:text-admin-text'}`;
  };

  return (
    <aside className="w-60 shrink-0 bg-admin-sidebar border-r border-admin-border flex flex-col h-screen sticky top-0">
      <div className="px-6 py-5 border-b border-admin-border">
        <span className="text-lg font-bold text-admin-text tracking-tight">⚡ CMS Admin</span>
      </div>

      <nav className="flex-1 px-3 py-4 overflow-y-auto scrollbar-thin">
        <div className="space-y-0.5">
          {NAV.map(({ href, label, icon }) => (
            <Link key={href} href={href} className={linkClass(href)}>
              <span className="text-base">{icon}</span>
              {label}
            </Link>
          ))}
        </div>

        <div className="mt-4 pt-4 border-t border-admin-border space-y-0.5">
          {NAV_SECONDARY.map(({ href, label, icon }) => (
            <Link key={href} href={href} className={linkClass(href)}>
              <span className="text-base">{icon}</span>
              {label}
            </Link>
          ))}
        </div>
      </nav>

      {user && (
        <div className="px-4 py-4 border-t border-admin-border">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-8 h-8 rounded-full bg-brand-600 flex items-center justify-center text-white text-xs font-bold shrink-0">
              {(user.name ?? user.email ?? '?')[0].toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-admin-text truncate">{user.name ?? 'Admin'}</p>
              <p className="text-[10px] text-admin-muted truncate">{user.email}</p>
            </div>
          </div>
          <button
            onClick={logout}
            className="w-full py-2 px-3 rounded-lg bg-admin-bg border border-admin-border
                       text-admin-muted hover:text-admin-text hover:border-admin-muted
                       text-xs font-medium transition-colors text-left"
          >
            Sign out
          </button>
        </div>
      )}
    </aside>
  );
}