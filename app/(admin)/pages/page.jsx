'use client';

import { useEffect }       from 'react';
import Link                from 'next/link';
import { useContentStore } from '@/store/contentStore';
import PageTable           from '@/components/admin/PageTable';
import LoadingSpinner      from '@/components/shared/LoadingSpinner';

export default function PagesPage() {
  const { pages, pagesLoading, subscribePages, unsubscribePages } = useContentStore();

  useEffect(() => {
    subscribePages();
    return () => unsubscribePages();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-admin-text">Pages</h1>
          <p className="text-admin-muted text-sm mt-0.5">{pages.length} page(s)</p>
        </div>
        <Link
          href="/pages/new"
          className="px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold rounded-lg transition-colors"
        >
          + New Page
        </Link>
      </div>

      {pagesLoading ? (
        <div className="flex justify-center py-16">
          <LoadingSpinner size="lg" label="Loading pages…" />
        </div>
      ) : (
        <PageTable pages={pages} />
      )}
    </div>
  );
}