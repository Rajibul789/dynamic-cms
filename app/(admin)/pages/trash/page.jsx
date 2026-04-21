'use client';

import { useEffect }       from 'react';
import Link                from 'next/link';
import { useContentStore } from '@/store/contentStore';
import { useToast }        from '@/components/shared/Toast';
import LoadingSpinner      from '@/components/shared/LoadingSpinner';

function daysUntilExpiry(deletedAt) {
  const deletedMs  = new Date(deletedAt).getTime();
  const expiresAt  = deletedMs + 30 * 24 * 60 * 60 * 1000;
  const remaining  = Math.ceil((expiresAt - Date.now()) / (24 * 60 * 60 * 1000));
  return Math.max(0, remaining);
}

export default function TrashPage() {
  const { trashPages, trashLoading, fetchTrashPages, restorePage } = useContentStore();
  const toast = useToast((s) => s.show);

  useEffect(() => {
    fetchTrashPages();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function handleRestore(page) {
    try {
      await restorePage(page.id);
      toast(`"${page.title}" restored as a draft.`, 'success');
    } catch (err) {
      toast(err.message ?? 'Restore failed.', 'error');
    }
  }

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-admin-text">Trash</h1>
          <p className="text-admin-muted text-sm mt-0.5">
            Pages deleted within the last 30 days. After 30 days they are permanently removed.
          </p>
        </div>
        <Link
          href="/pages"
          className="px-4 py-2 bg-admin-card border border-admin-border rounded-lg text-admin-muted
                     hover:text-admin-text text-sm font-medium transition-colors"
        >
          ← Back to Pages
        </Link>
      </div>

      {trashLoading && (
        <div className="flex justify-center py-16">
          <LoadingSpinner size="lg" label="Loading trash…" />
        </div>
      )}

      {!trashLoading && trashPages.length === 0 && (
        <div className="bg-admin-card border border-admin-border rounded-2xl p-12 text-center">
          <p className="text-4xl mb-3">🗑</p>
          <p className="text-admin-muted">Trash is empty.</p>
        </div>
      )}

      {!trashLoading && trashPages.length > 0 && (
        <div className="bg-admin-card border border-admin-border rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-admin-border">
                  {['Title', 'Slug', 'Deleted', 'Expires In', 'Actions'].map((h) => (
                    <th
                      key={h}
                      className="text-left text-xs font-semibold text-admin-muted uppercase
                                 tracking-wider px-5 py-3"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-admin-border">
                {trashPages.map((page) => {
                  const days = daysUntilExpiry(page.deletedAt);
                  const urgentColor = days <= 3
                    ? 'text-red-400'
                    : days <= 7
                    ? 'text-amber-400'
                    : 'text-admin-muted';

                  return (
                    <tr key={page.id} className="hover:bg-white/[0.02] transition-colors">
                      <td className="px-5 py-3.5 font-medium text-admin-text max-w-[200px] truncate">
                        {page.title}
                      </td>
                      <td className="px-5 py-3.5 text-admin-muted font-mono text-xs">
                        /{page.slug}
                      </td>
                      <td className="px-5 py-3.5 text-admin-muted text-xs whitespace-nowrap">
                        {page.deletedAt
                          ? new Date(page.deletedAt).toLocaleDateString('en-US', {
                              month: 'short', day: 'numeric', year: 'numeric',
                            })
                          : '—'}
                      </td>
                      <td className={`px-5 py-3.5 text-xs font-medium whitespace-nowrap ${urgentColor}`}>
                        {days === 0 ? 'Expires today' : `${days} day${days === 1 ? '' : 's'}`}
                      </td>
                      <td className="px-5 py-3.5">
                        <button
                          onClick={() => handleRestore(page)}
                          className="px-3 py-1.5 text-xs font-medium rounded-lg
                                     bg-emerald-500/10 border border-emerald-500/30 text-emerald-400
                                     hover:bg-emerald-500/20 transition-colors"
                        >
                          Restore
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}