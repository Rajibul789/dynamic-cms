"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useContentStore } from "@/store/contentStore";
import { PageTable } from "@/components/admin/PageTable";
import { useAuthStore } from "@/store/authStore";
import type { Page } from "@/types";

export default function PagesPage() {
  const { pages, isLoading, fetchPages, deletePage, updatePage } = useContentStore();
  const { user } = useAuthStore();

  useEffect(() => { fetchPages(); }, []);

  const handleTogglePublish = async (page: Page) => {
    await updatePage(page.id, { isPublished: !page.isPublished }, page.updatedAt);
  };

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-surface-900">Pages</h1>
          <p className="text-sm text-surface-500 mt-0.5">{pages.length} page{pages.length !== 1 ? "s" : ""} total</p>
        </div>
        <Link href="/pages/new" className="btn-primary">+ New Page</Link>
      </div>

      <PageTable
        pages={pages}
        onDelete={deletePage}
        onTogglePublish={handleTogglePublish}
        isLoading={isLoading}
      />
    </div>
  );
}
