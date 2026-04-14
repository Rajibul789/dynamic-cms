"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuthStore } from "@/store/authStore";

const NAV_ITEMS = [
  { href: "/dashboard", label: "Dashboard", icon: "📊" },
  { href: "/pages",     label: "Pages",     icon: "📄" },
  { href: "/media",     label: "Media",     icon: "🖼️" },
  { href: "/settings",  label: "Settings",  icon: "⚙️" },
];

export function AdminSidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuthStore();

  const handleLogout = async () => {
    await logout();
    router.replace("/auth/login");
  };

  return (
    <aside className="admin-sidebar">
      {/* Logo / brand */}
      <div className="px-4 py-5 border-b border-surface-800">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-primary-500 flex items-center justify-center text-white text-sm font-bold shrink-0">
            ⚡
          </div>
          <span className="font-semibold text-white text-sm leading-tight">
            Admin Panel
          </span>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-2 py-3 space-y-0.5" aria-label="Admin navigation">
        {NAV_ITEMS.map(({ href, label, icon }) => {
          const active = pathname === href || pathname.startsWith(`${href}/`);
          return (
            <Link
              key={href}
              href={href}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                active
                  ? "bg-surface-800 text-white"
                  : "text-surface-400 hover:bg-surface-800 hover:text-white"
              }`}
              aria-current={active ? "page" : undefined}
            >
              <span className="text-base" aria-hidden="true">{icon}</span>
              {label}
            </Link>
          );
        })}
      </nav>

      {/* User section */}
      {user && (
        <div className="border-t border-surface-800 px-3 py-4">
          <div className="mb-2 px-2">
            <p className="text-xs font-medium text-white truncate">{user.name}</p>
            <p className="text-xs text-surface-500 truncate">{user.email}</p>
            <span className="badge badge-surface mt-1 text-surface-400 bg-surface-800">
              {user.role}
            </span>
          </div>
          <button
            onClick={handleLogout}
            className="flex items-center gap-2 w-full px-3 py-2 rounded-lg text-sm text-surface-400 hover:text-white hover:bg-surface-800 transition-colors"
          >
            <span aria-hidden="true">→</span>
            Sign out
          </button>
        </div>
      )}
    </aside>
  );
}
