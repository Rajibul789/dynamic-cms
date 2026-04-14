"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { useMediaStore } from "@/store/mediaStore";
import { MediaUploader } from "@/components/admin/MediaUploader";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { LoadingSpinner } from "@/components/shared/LoadingSpinner";
import { useToastStore } from "@/store/toastStore";
import type { MediaItem } from "@/types";

export default function MediaPage() {
  const { media, isLoading, fetchMedia, deleteMedia } = useMediaStore();
  const { success } = useToastStore();
  const [deleteTarget, setDeleteTarget] = useState<MediaItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => { fetchMedia(); }, []);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    await deleteMedia(deleteTarget.id, deleteTarget.storagePath);
    setIsDeleting(false);
    setDeleteTarget(null);
  };

  const copyUrl = (url: string) => {
    navigator.clipboard.writeText(url).then(() => success("URL copied to clipboard."));
  };

  const formatSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  };

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-surface-900">Media Library</h1>
        <p className="text-sm text-surface-500 mt-0.5">{media.length} file{media.length !== 1 ? "s" : ""}</p>
      </div>

      {/* Upload zone */}
      <div className="mb-6">
        <MediaUploader />
      </div>

      {/* Grid */}
      {isLoading ? (
        <LoadingSpinner label="Loading media…" className="py-16" />
      ) : media.length === 0 ? (
        <div className="card text-center py-16">
          <div className="text-4xl mb-3" aria-hidden="true">🖼️</div>
          <p className="text-surface-700 font-medium">No files uploaded yet</p>
          <p className="text-sm text-surface-400 mt-1">Upload your first file above.</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-4">
          {media.map((item) => (
            <div key={item.id} className="group relative card p-0 overflow-hidden">
              {/* Thumbnail */}
              <div className="aspect-square bg-surface-100 relative">
                {item.mimeType.startsWith("image/") ? (
                  <Image
                    src={item.url}
                    alt={item.filename}
                    fill
                    className="object-cover"
                    sizes="200px"
                    unoptimized={item.mimeType === "image/svg+xml"}
                  />
                ) : (
                  <div className="flex items-center justify-center h-full text-4xl" aria-hidden="true">
                    {item.mimeType === "application/pdf" ? "📄" : "📁"}
                  </div>
                )}

                {/* Hover overlay */}
                <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                  <button
                    onClick={() => copyUrl(item.url)}
                    className="bg-white/90 hover:bg-white text-surface-900 text-xs font-medium px-2 py-1 rounded-lg transition-colors"
                    title="Copy URL"
                  >
                    Copy URL
                  </button>
                  <button
                    onClick={() => setDeleteTarget(item)}
                    className="bg-danger-DEFAULT hover:bg-danger-dark text-white text-xs font-medium px-2 py-1 rounded-lg transition-colors"
                    title="Delete"
                  >
                    Delete
                  </button>
                </div>
              </div>

              {/* Metadata */}
              <div className="p-2">
                <p className="text-xs text-surface-700 font-medium truncate" title={item.filename}>
                  {item.filename}
                </p>
                <p className="text-xs text-surface-400">{formatSize(item.sizeBytes)}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete File"
        description={`"${deleteTarget?.filename}" will be permanently deleted. This cannot be undone.`}
        confirmLabel="Delete Permanently"
        isLoading={isDeleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
