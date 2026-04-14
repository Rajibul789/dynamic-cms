"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useAuthStore } from "@/store/authStore";
import { StatsCard } from "@/components/admin/StatsCard";
import { LoadingSpinner } from "@/components/shared/LoadingSpinner";
import { getAdapter } from "@/lib/adapters";
import { useState } from "react";
import type { DashboardStats } from "@/types";

export default function DashboardPage() {
  const { user } = useAuthStore();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    getAdapter()
      .then((adapter) => adapter.getDashboardStats())
      .then((s) => setStats(s))
      .catch(() => {})
      .finally(() => setIsLoading(false));
  }, []);

  const ACTION_LABELS: Record<string, string> = {
    create: "Created",
    update: "Updated",
    delete: "Deleted",
    restore: "Restored",
    publish: "Published",
    unpublish: "Unpublished",
  };

  return (
    <div className="p-6 max-w-6xl mx-auto">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-surface-900">
          Good {getGreeting()}, {user?.name?.split(" ")[0] ?? "Admin"} 👋
        </h1>
        <p className="text-surface-500 text-sm mt-1">Here's an overview of your site.</p>
      </div>

      {isLoading ? (
        <LoadingSpinner label="Loading stats…" className="py-12" />
      ) : stats ? (
        <>
          {/* Stats grid */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
            <StatsCard
              label="Total Pages"
              value={stats.totalPages}
              icon="📄"
              colorClass="bg-primary-50 text-primary-600"
            />
            <StatsCard
              label="Published"
              value={stats.publishedPages}
              icon="✅"
              colorClass="bg-success-light text-success-dark"
              description={`${stats.totalPages - stats.publishedPages} draft(s)`}
            />
            <StatsCard
              label="Media Files"
              value={stats.mediaCount}
              icon="🖼️"
              colorClass="bg-warning-light text-warning-dark"
            />
          </div>

          {/* Quick actions */}
          <div className="flex flex-wrap gap-3 mb-8">
            <Link href="/pages/new" className="btn-primary">
              + New Page
            </Link>
            <Link href="/media" className="btn-secondary">
              Upload Media
            </Link>
          </div>

          {/* Recent activity */}
          <div className="card">
            <h2 className="text-base font-semibold text-surface-900 mb-4">Recent Activity</h2>
            {stats.recentActivity.length === 0 ? (
              <p className="text-sm text-surface-400 text-center py-6">No activity yet.</p>
            ) : (
              <ul className="divide-y divide-surface-100">
                {stats.recentActivity.map((log) => (
                  <li key={log.id} className="flex items-center gap-3 py-3">
                    <span className="text-lg" aria-hidden="true">
                      {log.action === "create" ? "✨" : log.action === "delete" ? "🗑️" : log.action === "publish" ? "🌐" : "✏️"}
                    </span>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-surface-700">
                        <span className="font-medium">{ACTION_LABELS[log.action] ?? log.action}</span>{" "}
                        <span className="text-surface-500">{log.collection}/{log.documentId.slice(0, 8)}…</span>
                      </p>
                    </div>
                    <time className="text-xs text-surface-400 shrink-0 whitespace-nowrap">
                      {new Date(log.timestamp).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
                    </time>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      ) : (
        <div className="card text-center py-12 text-surface-400">
          <p>Could not load dashboard stats.</p>
        </div>
      )}
    </div>
  );
}

function getGreeting() {
  const h = new Date().getHours();
  if (h < 12) return "morning";
  if (h < 17) return "afternoon";
  return "evening";
}
