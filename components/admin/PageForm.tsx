"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useContentStore } from "@/store/contentStore";
import { SectionEditor } from "@/components/admin/SectionEditor";
import { PageCreateSchema, type PageCreateInput } from "@/lib/validators/schemas";
import { LoadingSpinner } from "@/components/shared/LoadingSpinner";
import type { Page, Section } from "@/types";

function generateSlug(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

interface PageFormProps {
  mode: "create" | "edit";
  initialData?: Page;
}

export function PageForm({ mode, initialData }: PageFormProps) {
  const router = useRouter();
  const { createPage, updatePage, isSaving, conflict, clearConflict } = useContentStore();
  const [sections, setSections] = useState<Section[]>(initialData?.sections ?? []);
  const [slugEdited, setSlugEdited] = useState(mode === "edit");

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors },
  } = useForm<PageCreateInput>({
    resolver: zodResolver(PageCreateSchema),
    defaultValues: {
      title: initialData?.title ?? "",
      slug: initialData?.slug ?? "",
      metaDescription: initialData?.metaDescription ?? "",
      isPublished: initialData?.isPublished ?? false,
    },
  });

  const titleValue = watch("title");

  // Auto-generate slug from title (only when slug hasn't been manually edited)
  useEffect(() => {
    if (!slugEdited && titleValue) {
      setValue("slug", generateSlug(titleValue), { shouldValidate: false });
    }
  }, [titleValue, slugEdited, setValue]);

  const onSubmit = async (data: PageCreateInput) => {
    const payload = { ...data, sections };

    if (mode === "create") {
      const page = await createPage(payload);
      if (page) router.push("/pages");
    } else if (initialData) {
      const updated = await updatePage(initialData.id, payload, initialData.updatedAt);
      if (updated) router.push("/pages");
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-6" noValidate>
      {/* Conflict warning banner */}
      {conflict && (
        <div className="rounded-xl bg-warning-light border border-warning-DEFAULT/30 p-4 text-sm text-warning-dark flex items-start gap-3">
          <span className="text-xl shrink-0" aria-hidden="true">⚠️</span>
          <div className="flex-1">
            <p className="font-semibold">Concurrent edit detected</p>
            <p className="mt-0.5">
              This page was modified by <strong>{conflict.modifiedBy}</strong> at{" "}
              {new Date(conflict.serverUpdatedAt).toLocaleTimeString()}.
              Saving now will overwrite their changes.
            </p>
          </div>
          <button type="button" onClick={clearConflict} className="btn-ghost text-xs shrink-0">
            Dismiss
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: main fields */}
        <div className="lg:col-span-2 space-y-5">
          <div className="card">
            <h2 className="text-sm font-semibold text-surface-700 mb-4">Page Details</h2>

            <div className="space-y-4">
              <div>
                <label htmlFor="title" className="form-label">Title *</label>
                <input id="title" className="form-input" placeholder="My Page" {...register("title")} />
                {errors.title && <p className="form-error">{errors.title.message}</p>}
              </div>

              <div>
                <label htmlFor="slug" className="form-label">Slug *</label>
                <div className="flex items-center gap-0">
                  <span className="flex items-center px-3 h-10 rounded-l-lg border border-r-0 border-surface-300 bg-surface-100 text-surface-500 text-sm shrink-0">
                    /
                  </span>
                  <input
                    id="slug"
                    className="form-input rounded-l-none"
                    placeholder="my-page"
                    {...register("slug")}
                    onChange={(e) => {
                      setSlugEdited(true);
                      register("slug").onChange(e);
                    }}
                  />
                </div>
                {errors.slug && <p className="form-error">{errors.slug.message}</p>}
              </div>

              <div>
                <label htmlFor="metaDescription" className="form-label">Meta Description</label>
                <textarea
                  id="metaDescription"
                  className="form-input resize-none"
                  rows={2}
                  placeholder="Brief description for search engines (max 300 chars)"
                  {...register("metaDescription")}
                />
                {errors.metaDescription && <p className="form-error">{errors.metaDescription.message}</p>}
              </div>
            </div>
          </div>

          {/* Sections */}
          <div className="card">
            <h2 className="text-sm font-semibold text-surface-700 mb-4">Sections</h2>
            <SectionEditor sections={sections} onChange={setSections} />
          </div>
        </div>

        {/* Right: publish sidebar */}
        <div className="space-y-4">
          <div className="card">
            <h2 className="text-sm font-semibold text-surface-700 mb-4">Publish</h2>

            <label className="flex items-center gap-3 cursor-pointer select-none">
              <input type="checkbox" className="h-4 w-4 rounded accent-primary-600" {...register("isPublished")} />
              <span className="text-sm text-surface-700">Published</span>
            </label>
            <p className="text-xs text-surface-400 mt-1.5">
              When checked, this page is visible on the public site.
            </p>

            <div className="mt-5 space-y-2">
              <button
                type="submit"
                disabled={isSaving}
                className="btn-primary w-full"
              >
                {isSaving ? (
                  <span className="flex items-center justify-center gap-2">
                    <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                    </svg>
                    Saving…
                  </span>
                ) : mode === "create" ? "Create Page" : "Save Changes"}
              </button>
              <button
                type="button"
                onClick={() => router.push("/pages")}
                className="btn-secondary w-full"
                disabled={isSaving}
              >
                Cancel
              </button>
            </div>
          </div>

          {initialData && (
            <div className="card text-xs text-surface-400 space-y-1">
              <p>Created: {new Date(initialData.createdAt).toLocaleDateString()}</p>
              <p>Updated: {new Date(initialData.updatedAt).toLocaleString()}</p>
              <p>ID: <span className="font-mono">{initialData.id.slice(0, 12)}…</span></p>
            </div>
          )}
        </div>
      </div>
    </form>
  );
}
