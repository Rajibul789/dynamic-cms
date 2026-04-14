"use client";

import { useState } from "react";
import Link from "next/link";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import type { Page } from "@/types";

interface PageTableProps {
  pages: Page[];
  onDelete: (id: string) => Promise<boolean>;
  onTogglePublish: (page: Page) => Promise<void>;
  isLoading?: boolean;
}

export function PageTable({ pages, onDelete, onTogglePublish, isLoading }: PageTableProps) {
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [isDeletingId, setIsDeletingId] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const handleDelete = async () => {
    if (!deleteId) return;
    setIsDeletingId(deleteId);
    await onDelete(deleteId);
    setIsDeletingId(null);
    setDeleteId(null);
  };

  const handleToggle = async (page: Page) => {
    setTogglingId(page.id);
    await onTogglePublish(page);
    setTogglingId(null);
  };

  if (isLoading) {
    return (
      <div className="card text-center py-12 text-surface-400">
        <div className="text-3xl mb-2">⏳</div>
        <p className="text-sm">Loading pages…</p>
      </div>
    );
  }

  if (pages.length === 0) {
    return (
      <div className="card text-center py-12">
        <div className="text-4xl mb-3">📄</div>
        <p className="text-surface-700 font-medium">No pages yet</p>
        <p className="text-sm text-surface-400 mt-1">Create your first page to get started.</p>
        <Link href="/pages/new" className="btn-primary mt-4 inline-flex">
          + New Page
        </Link>
      </div>
    );
  }

  return (
    <>
      <div className="overflow-x-auto rounded-xl border border-surface-200 bg-white shadow-card">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-surface-100 bg-surface-50">
              <th className="text-left px-4 py-3 font-medium text-surface-500">Title</th>
              <th className="text-left px-4 py-3 font-medium text-surface-500">Slug</th>
              <th className="text-left px-4 py-3 font-medium text-surface-500">Status</th>
              <th className="text-left px-4 py-3 font-medium text-surface-500">Updated</th>
              <th className="text-right px-4 py-3 font-medium text-surface-500">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-surface-100">
            {pages.map((page) => (
              <tr key={page.id} className="hover:bg-surface-50 transition-colors">
                <td className="px-4 py-3 font-medium text-surface-900 max-w-[200px] truncate">
                  {page.title}
                </td>
                <td className="px-4 py-3 text-surface-500 font-mono text-xs">
                  /{page.slug}
                </td>
                <td className="px-4 py-3">
                  <button
                    onClick={() => handleToggle(page)}
                    disabled={togglingId === page.id}
                    className={`badge transition-colors ${
                      page.isPublished
                        ? "badge-success hover:bg-danger-light hover:text-danger-dark"
                        : "badge-surface hover:bg-success-light hover:text-success-dark"
                    }`}
                    title={page.isPublished ? "Click to unpublish" : "Click to publish"}
                  >
                    {togglingId === page.id ? "…" : page.isPublished ? "Published" : "Draft"}
                  </button>
                </td>
                <td className="px-4 py-3 text-surface-400 text-xs whitespace-nowrap">
                  {new Date(page.updatedAt).toLocaleDateString(undefined, {
                    month: "short", day: "numeric", year: "numeric",
                  })}
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center justify-end gap-2">
                    <Link
                      href={`/${page.slug}`}
                      target="_blank"
                      className="btn-ghost text-xs py-1 px-2"
                      title="View on public site"
                    >
                      View ↗
                    </Link>
                    <Link href={`/pages/${page.id}/edit`} className="btn-secondary text-xs py-1 px-2">
                      Edit
                    </Link>
                    <button
                      onClick={() => setDeleteId(page.id)}
                      className="btn-ghost text-xs py-1 px-2 text-danger-DEFAULT hover:bg-danger-light"
                    >
                      Delete
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ConfirmDialog
        open={deleteId !== null}
        title="Delete Page"
        description="This page will be moved to trash and can be recovered for 30 days."
        confirmLabel="Move to Trash"
        isLoading={isDeletingId !== null}
        onConfirm={handleDelete}
        onCancel={() => setDeleteId(null)}
      />
    </>
  );
}
