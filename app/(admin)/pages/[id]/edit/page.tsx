"use client";

import { useEffect, useState } from "react";
import { useContentStore } from "@/store/contentStore";
import { PageForm } from "@/components/admin/PageForm";
import { LoadingSpinner } from "@/components/shared/LoadingSpinner";
import Link from "next/link";

interface EditPageProps {
  // FIX (Issue #5): In Next.js 14, `params` is a plain synchronous object.
  // The original code used `use(params)` which is a Next.js 15 / React 19 API
  // for unwrapping Promise-based params. Calling `use()` with a plain object
  // throws in React 18 / Next.js 14. Fix: destructure directly.
  params: { id: string };
}

export default function EditPagePage({ params }: EditPageProps) {
  const { id } = params;
  const { currentPage, isLoading, fetchPage } = useContentStore();

  // FIX (Issue #6): The store initialises with `{ isLoading: false, currentPage: null }`.
  // On the very first render, both guards fail — the component briefly shows "Page not
  // found" before the useEffect fires and fetchPage sets isLoading=true.
  //
  // Fix: use a local `isInitializing` flag that starts as `true` and flips to `false`
  // only after the first fetchPage call has been initiated. This ensures the spinner
  // is shown on the initial paint rather than the error state.
  const [isInitializing, setIsInitializing] = useState(true);

  useEffect(() => {
    fetchPage(id).finally(() => setIsInitializing(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  // ^ fetchPage is stable (from Zustand) but including it would require wrapping
  //   it in useCallback in the store. The id dependency is the meaningful one.

  if (isInitializing || isLoading) {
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
        <p className="text-surface-400 text-sm mt-1">
          It may have been deleted or the ID is incorrect.
        </p>
        <Link href="/pages" className="btn-primary mt-4 inline-flex">
          ← Back to Pages
        </Link>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <div className="mb-6">
        <div className="flex items-center gap-2 text-sm text-surface-400 mb-1">
          <Link href="/pages" className="hover:text-surface-600">
            Pages
          </Link>
          <span>/</span>
          <span className="text-surface-700">Edit</span>
        </div>
        <h1 className="text-2xl font-bold text-surface-900">
          {currentPage.title}
        </h1>
      </div>
      <PageForm mode="edit" initialData={currentPage} />
    </div>
  );
}
