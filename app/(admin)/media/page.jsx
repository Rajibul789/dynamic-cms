'use client';

import { useEffect }       from 'react';
import { useContentStore } from '@/store/contentStore';
import MediaUploader       from '@/components/admin/MediaUploader';

export default function MediaPage() {
  const { fetchMedia, subscribeMedia, unsubscribeMedia } = useContentStore();

  useEffect(() => {
    subscribeMedia();
    return () => unsubscribeMedia();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-admin-text">Media Library</h1>
        <p className="text-admin-muted text-sm mt-0.5">Upload and manage images and documents.</p>
      </div>
      <MediaUploader />
    </div>
  );
}