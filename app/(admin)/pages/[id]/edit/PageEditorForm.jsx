'use client';

import { useEffect, useState, useCallback } from 'react';
import { useForm, Controller }              from 'react-hook-form';
import { zodResolver }                      from '@hookform/resolvers/zod';
import { useRouter }                        from 'next/navigation';
import { useContentStore }                  from '@/store/contentStore';
import { useToast }                         from '@/components/shared/Toast';
import SectionEditor                        from '@/components/admin/SectionEditor';
import { pageSchema, slugRegex }            from '@/lib/validators/schemas';

function generateSlug(title) {
  return title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 100);
}

/**
 * @param {{ page: Object|null }} props — page=null for new page creation
 */
export default function PageEditorForm({ page }) {
  const router = useRouter();
  const toast  = useToast((s) => s.show);
  const { pages, createPage, updatePage, getPageById } = useContentStore();

  const [saving,          setSaving]          = useState(false);
  const [slugManual,      setSlugManual]       = useState(false);
  const [staleWarning,    setStaleWarning]     = useState(false);
  const [loadedUpdatedAt, setLoadedUpdatedAt] = useState(page?.updatedAt ?? null);
  const [sections,        setSections]         = useState(page?.sections ?? []);

  const { register, handleSubmit, setValue, watch, control, formState: { errors } } =
    useForm({
      resolver: zodResolver(pageSchema),
      defaultValues: {
        title:           page?.title           ?? '',
        slug:            page?.slug            ?? '',
        metaDescription: page?.metaDescription ?? '',
        sections:        page?.sections        ?? [],
        isPublished:     page?.isPublished      ?? false,
      },
    });

  const titleValue = watch('title');
  const slugValue  = watch('slug');

  // Auto-generate slug from title (unless user has manually edited it)
  useEffect(() => {
    if (!slugManual && titleValue) {
      setValue('slug', generateSlug(titleValue), { shouldValidate: true });
    }
  }, [titleValue, slugManual, setValue]);

  // Slug uniqueness validation (client-side, against loaded pages)
  const slugError = useCallback(() => {
    if (!slugValue || errors.slug) return null;
    const conflict = pages.find(
      (p) =>
        p.slug === slugValue &&
        p.deletedAt === null &&          // only active pages
        (!page || p.id !== page.id),     // exclude the current page when editing
    );
    return conflict ? `Slug "${slugValue}" is already in use by another page.` : null;
  }, [slugValue, pages, page, errors.slug]);

  // Stale detection: before save, fetch the latest updatedAt and compare
  async function checkFreshness() {
    if (!page?.id) return true; // new page — no stale check needed
    try {
      const fresh = await getPageById(page.id);
      if (fresh.updatedAt !== loadedUpdatedAt) {
        setStaleWarning(true);
        return false;
      }
    } catch {
      // If fetch fails, allow save (non-blocking)
    }
    return true;
  }

  async function onSubmit(data) {
    const clientSlugError = slugError();
    if (clientSlugError) {
      toast(clientSlugError, 'error');
      return;
    }

    setSaving(true);
    try {
      const payload = { ...data, sections };

      if (page?.id) {
        // ── Edit: stale check first ──────────────────────────────────────────
        const fresh = await checkFreshness();
        if (!fresh) {
          toast('This page was modified by another user. Please reload before saving.', 'warning', 0);
          setSaving(false);
          return;
        }
        // Pass the updatedAt we loaded with, so the server can do its own stale check
        await updatePage(page.id, { ...payload, _loadedUpdatedAt: loadedUpdatedAt });
        setLoadedUpdatedAt(new Date().toISOString()); // optimistically update
        toast('Page saved successfully.', 'success');
      } else {
        // ── Create ────────────────────────────────────────────────────────────
        const newPage = await createPage(payload);
        toast('Page created!', 'success');
        router.replace(`/pages/${newPage.id}/edit`);
      }
    } catch (err) {
      if (err.message?.includes('stale') || err.message?.includes('another user')) {
        setStaleWarning(true);
        toast('Conflict detected: another user edited this page. Reload to see their changes.', 'error', 0);
      } else {
        toast(err.message ?? 'Failed to save page.', 'error');
      }
    } finally {
      setSaving(false);
    }
  }

  const inputCls =
    'w-full px-4 py-3 rounded-lg bg-admin-bg border border-admin-border text-admin-text text-sm ' +
    'placeholder-admin-muted/40 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent';

  const labelCls = 'block text-sm font-medium text-admin-muted mb-1.5';

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-6">

      {/* Stale warning banner */}
      {staleWarning && (
        <div className="flex items-start gap-3 bg-amber-500/10 border border-amber-500/30 rounded-xl px-4 py-3">
          <span className="text-amber-400 text-lg shrink-0">⚠</span>
          <div className="flex-1 text-sm">
            <p className="font-semibold text-amber-300">Page modified by another user</p>
            <p className="text-amber-300/70 text-xs mt-0.5">
              Your changes were not saved. Reload the page to see the latest version before saving.
            </p>
          </div>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="px-3 py-1.5 bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 text-xs font-semibold rounded-lg"
          >
            Reload
          </button>
        </div>
      )}

      {/* Title */}
      <div>
        <label htmlFor="title" className={labelCls}>Title</label>
        <input id="title" {...register('title')} placeholder="My Page Title" className={inputCls} />
        {errors.title && <p className="mt-1.5 text-xs text-red-400">{errors.title.message}</p>}
      </div>

      {/* Slug */}
      <div>
        <label htmlFor="slug" className={labelCls}>
          Slug
          <span className="ml-2 text-admin-muted/60 font-normal text-xs">(auto-generated from title)</span>
        </label>
        <div className="flex items-center gap-2">
          <span className="text-admin-muted text-sm">/</span>
          <input
            id="slug"
            {...register('slug')}
            placeholder="my-page-title"
            className={`${inputCls} flex-1`}
            onChange={(e) => {
              setSlugManual(true);
              register('slug').onChange(e);
            }}
          />
        </div>
        {errors.slug && <p className="mt-1.5 text-xs text-red-400">{errors.slug.message}</p>}
        {slugError() && !errors.slug && <p className="mt-1.5 text-xs text-red-400">{slugError()}</p>}
      </div>

      {/* Meta description */}
      <div>
        <label htmlFor="metaDescription" className={labelCls}>
          Meta Description
          <span className="ml-2 text-admin-muted/60 font-normal text-xs">max 160 chars</span>
        </label>
        <textarea
          id="metaDescription"
          {...register('metaDescription')}
          placeholder="Brief description for search engines…"
          className={`${inputCls} resize-none`}
          rows={2}
        />
        {errors.metaDescription && (
          <p className="mt-1.5 text-xs text-red-400">{errors.metaDescription.message}</p>
        )}
      </div>

      {/* Sections */}
      <div>
        <label className={labelCls}>Page Sections</label>
        <SectionEditor sections={sections} onChange={setSections} />
      </div>

      {/* Publish toggle + Save */}
      <div className="flex items-center justify-between pt-2 border-t border-admin-border">
        <Controller
          name="isPublished"
          control={control}
          render={({ field }) => (
            <label className="flex items-center gap-3 cursor-pointer select-none">
              <div
                onClick={() => field.onChange(!field.value)}
                className={`relative w-11 h-6 rounded-full transition-colors
                            ${field.value ? 'bg-brand-600' : 'bg-admin-border'}`}
              >
                <span
                  className={`absolute top-1 w-4 h-4 bg-white rounded-full shadow transition-transform
                              ${field.value ? 'translate-x-6' : 'translate-x-1'}`}
                />
              </div>
              <span className="text-sm font-medium text-admin-text">
                {field.value ? 'Published' : 'Draft'}
              </span>
            </label>
          )}
        />

        <button
          type="submit"
          disabled={saving}
          className="px-6 py-2.5 bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold rounded-lg
                     transition-colors disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-2"
        >
          {saving && (
            <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
          )}
          {page?.id ? 'Save Changes' : 'Create Page'}
        </button>
      </div>
    </form>
  );
}