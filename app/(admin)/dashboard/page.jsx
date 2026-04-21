'use client';

import { useEffect }       from 'react';
import Link                from 'next/link';
import { useContentStore } from '@/store/contentStore';
import StatsCard           from '@/components/admin/StatsCard';

const ACTION_LABELS = {
  create: 'Created',
  update: 'Updated',
  delete: 'Deleted',
};

export default function DashboardPage() {
  const { pages, media, auditLogs, pagesLoading, mediaLoading, subscribePages, subscribeMedia, fetchAuditLogs, unsubscribePages, unsubscribeMedia } =
    useContentStore();

  useEffect(() => {
    subscribePages();
    subscribeMedia();
    fetchAuditLogs(5);
    return () => {
      unsubscribePages();
      unsubscribeMedia();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const publishedCount = pages.filter((p) => p.isPublished).length;
  const loading        = pagesLoading || mediaLoading;

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-8">

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-admin-text">Dashboard</h1>
          <p className="text-admin-muted text-sm mt-0.5">Welcome back. Here's what's happening.</p>
        </div>
        <div className="flex gap-2">
          <Link
            href="/pages/new"
            className="px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold rounded-lg transition-colors"
          >
            + New Page
          </Link>
          <Link
            href="/media"
            className="px-4 py-2 bg-admin-card border border-admin-border hover:border-brand-500/50 text-admin-text text-sm font-semibold rounded-lg transition-colors"
          >
            Upload Media
          </Link>
        </div>
      </div>

      {/* Stats grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatsCard label="Total Pages"     value={pages.length}     icon="📄" loading={loading} />
        <StatsCard label="Published"       value={publishedCount}   icon="🌐" loading={loading} sub={`${pages.length - publishedCount} draft(s)`} />
        <StatsCard label="Media Files"     value={media.length}     icon="🖼" loading={loading} />
        <StatsCard label="Draft Pages"     value={pages.length - publishedCount} icon="✏️" loading={loading} />
      </div>

      {/* Recent activity */}
      <div className="bg-admin-card border border-admin-border rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-admin-border">
          <h2 className="text-base font-semibold text-admin-text">Recent Activity</h2>
          <p className="text-admin-muted text-xs mt-0.5">Last 5 changes across all content</p>
        </div>

        {auditLogs.length === 0 ? (
          <p className="px-5 py-8 text-admin-muted text-sm text-center">No activity yet.</p>
        ) : (
          <ul className="divide-y divide-admin-border">
            {auditLogs.map((log) => (
              <li key={log.id} className="px-5 py-3.5 flex items-center gap-4">
                <span
                  className={`text-xs font-semibold px-2 py-0.5 rounded-full border
                    ${log.action === 'create' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                    : log.action === 'delete' ? 'bg-red-500/10 text-red-400 border-red-500/20'
                    : 'bg-blue-500/10 text-blue-400 border-blue-500/20'}`}
                >
                  {ACTION_LABELS[log.action] ?? log.action}
                </span>
                <span className="text-sm text-admin-text flex-1 truncate">
                  {log.collection}/{log.documentId}
                </span>
                <span className="text-xs text-admin-muted shrink-0">
                  {log.adminName && `by ${log.adminName} · `}
                  {new Date(log.timestamp).toLocaleString('en-US', {
                    month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
                  })}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}