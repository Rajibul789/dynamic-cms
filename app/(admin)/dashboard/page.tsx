"use client";

import { useAuthStore } from "@/store/authStore";

export default function DashboardPage() {
  const { user, logout } = useAuthStore();

  return (
    <div className="p-8">
      <div className="max-w-2xl mx-auto">
        <div className="card">
          <div className="flex items-center justify-between mb-6">
            <h1 className="text-xl font-bold text-surface-900">Dashboard</h1>
            <button
              onClick={() => logout()}
              className="btn-secondary text-sm"
            >
              Sign out
            </button>
          </div>

          <div className="rounded-lg bg-success-light border border-success-DEFAULT/30 px-4 py-3 text-sm text-success-dark">
            ✓ Authentication working — you are signed in as{" "}
            <strong>{user?.email}</strong> ({user?.role})
          </div>

          <p className="mt-4 text-sm text-surface-500">
            Full dashboard stats and quick-actions are implemented in Part 3.
          </p>
        </div>
      </div>
    </div>
  );
}
