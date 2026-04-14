"use client";

import { useEffect } from "react";
import { use } from "react";
import { useContentStore } from "@/store/contentStore";
import { PageForm } from "@/components/admin/PageForm";
import { LoadingSpinner } from "@/components/shared/LoadingSpinner";
import Link from "next/link";

export default function EditPagePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { currentPage, isLoading, fetchPage } = useContentStore();

  useEffect(() => {
    fetchPage(id);
  }, [id]);

  if (isLoading) {
    return (
      <div className="p-6 flex items-center justify-center min-h-[400px]">
        <LoadingSpinner label="Loading page…" />
      </div>
    );
  }

  if (!currentPage) {
    return (
      <div className="p-6 max-w-2xl mx-auto text-center py-20">
        <p className="text-surface-700 font-medium text-lg">Page not found.</p>
        <p className="text-surface-400 text-sm mt-1">It may have been deleted or the ID is incorrect.</p>
        <Link href="/pages" className="btn-primary mt-4 inline-flex">← Back to Pages</Link>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <div className="mb-6">
        <div className="flex items-center gap-2 text-sm text-surface-400 mb-1">
          <Link href="/pages" className="hover:text-surface-600">Pages</Link>
          <span>/</span>
          <span className="text-surface-700">Edit</span>
        </div>
        <h1 className="text-2xl font-bold text-surface-900">{currentPage.title}</h1>
      </div>
      <PageForm mode="edit" initialData={currentPage} />
    </div>
  );
}
