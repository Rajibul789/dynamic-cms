import { create } from 'zustand';

/**
 * BUG FIX: Previous code called both fetchPages() AND subscribePages() on mount.
 * This caused two separate Firestore reads. The correct pattern is:
 * - subscribe() sets up onSnapshot which fires immediately with current data
 * - No separate fetch() call needed when subscribed
 */
export const useContentStore = create((set, get) => ({
  pages:      [],
  media:      [],
  auditLogs:  [],
  trashPages: [],
  categories: [],

  pagesLoading:      false,
  mediaLoading:      false,
  trashLoading:      false,
  categoriesLoading: false,

  _unsubscribePages:      null,
  _unsubscribeMedia:      null,
  _unsubscribeCategories: null,

  // ── Pages ──────────────────────────────────────────────────────────────────

  /**
   * BUG FIX: subscribePages now sets pagesLoading=true immediately,
   * then onSnapshot's first callback sets it to false.
   * This eliminates the separate fetchPages() call.
   */
  async subscribePages() {
    // Tear down any existing subscription to prevent duplicate listeners
    get()._unsubscribePages?.();
    set({ pagesLoading: true });

    const { getAdapter } = await import('@/lib/adapters/index');
    const adapter        = await getAdapter();

    let firstCall = true;
    const unsub = adapter.subscribe('pages', (pages) => {
      set({ pages, ...(firstCall ? { pagesLoading: false } : {}) });
      firstCall = false;
    });

    set({ _unsubscribePages: unsub });
  },

  unsubscribePages() {
    get()._unsubscribePages?.();
    set({ _unsubscribePages: null });
  },

  async createPage(data) {
    const { getAdapter } = await import('@/lib/adapters/index');
    const adapter = await getAdapter();
    const page    = await adapter.create('pages', data);
    // Optimistic update — subscription will confirm shortly
    set((s) => ({ pages: [page, ...s.pages.filter((p) => p.id !== page.id)] }));
    return page;
  },

  async updatePage(id, data) {
    const { getAdapter } = await import('@/lib/adapters/index');
    const adapter = await getAdapter();
    const updated = await adapter.update('pages', id, data);
    set((s) => ({ pages: s.pages.map((p) => (p.id === id ? updated : p)) }));
    return updated;
  },

  async deletePage(id) {
    const { getAdapter } = await import('@/lib/adapters/index');
    const adapter = await getAdapter();
    await adapter.softDelete('pages', id);
    // Optimistic remove
    set((s) => ({ pages: s.pages.filter((p) => p.id !== id) }));
  },

  async getPageById(id) {
    const { getAdapter } = await import('@/lib/adapters/index');
    const adapter = await getAdapter();
    return adapter.getById('pages', id);
  },

  // ── Trash ──────────────────────────────────────────────────────────────────

  async fetchTrashPages() {
    set({ trashLoading: true });
    const mode = process.env.NEXT_PUBLIC_BACKEND_MODE;
    try {
      if (mode === 'server') {
        const res = await fetch('/api/pages?trash=true', { credentials: 'include' });
        if (!res.ok) throw new Error('Failed to load trash.');
        set({ trashPages: await res.json() });
        return;
      }
      if (mode === 'firebase') {
        const { db } = await import('@/lib/firebase/config');
        const { collection, query, where, getDocs } = await import('firebase/firestore');
        const cutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
        const q      = query(collection(db, 'pages'), where('deletedAt', '!=', null));
        const snap   = await getDocs(q);
        const pages  = snap.docs
          .map((d) => {
            const data = d.data();
            return {
              id:        d.id,
              ...data,
              deletedAt: data.deletedAt?.toDate?.()?.toISOString() ?? null,
              createdAt: data.createdAt?.toDate?.()?.toISOString() ?? null,
              updatedAt: data.updatedAt?.toDate?.()?.toISOString() ?? null,
            };
          })
          .filter((p) => p.deletedAt && new Date(p.deletedAt) > cutoff)
          .sort((a, b) => new Date(b.deletedAt) - new Date(a.deletedAt));
        set({ trashPages: pages });
      }
    } catch (err) {
      console.error('[contentStore] fetchTrashPages:', err.message);
    } finally {
      set({ trashLoading: false });
    }
  },

  async restorePage(id) {
    const mode = process.env.NEXT_PUBLIC_BACKEND_MODE;
    if (mode === 'server') {
      const res = await fetch(`/api/pages/${id}/restore`, { method: 'PATCH', credentials: 'include' });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.message ?? 'Restore failed.');
      }
      const restored = await res.json();
      set((s) => ({
        trashPages: s.trashPages.filter((p) => p.id !== id),
        pages:      [restored, ...s.pages],
      }));
      return restored;
    }
    if (mode === 'firebase') {
      const { db } = await import('@/lib/firebase/config');
      const { doc, updateDoc, getDoc, Timestamp } = await import('firebase/firestore');
      const ref  = doc(db, 'pages', id);
      const snap = await getDoc(ref);
      if (!snap.exists()) throw new Error('Page not found.');
      const data      = snap.data();
      const deletedAt = data.deletedAt?.toDate?.();
      if (!deletedAt) throw new Error('Page is not in trash.');
      if (deletedAt < new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)) {
        throw new Error('Recovery window (30 days) has expired.');
      }
      await updateDoc(ref, { deletedAt: null, isPublished: false, updatedAt: Timestamp.now() });
      const restored = { id, ...data, deletedAt: null, isPublished: false };
      set((s) => ({
        trashPages: s.trashPages.filter((p) => p.id !== id),
        pages:      [restored, ...s.pages],
      }));
      return restored;
    }
  },

  // ── Media ──────────────────────────────────────────────────────────────────

  async subscribeMedia() {
    get()._unsubscribeMedia?.();
    set({ mediaLoading: true });

    const { getAdapter } = await import('@/lib/adapters/index');
    const adapter        = await getAdapter();

    let firstCall = true;
    const unsub = adapter.subscribe('media', (media) => {
      set({ media, ...(firstCall ? { mediaLoading: false } : {}) });
      firstCall = false;
    });

    set({ _unsubscribeMedia: unsub });
  },

  unsubscribeMedia() {
    get()._unsubscribeMedia?.();
    set({ _unsubscribeMedia: null });
  },

  async uploadMedia(file, uploaderUid) {
    const { getAdapter } = await import('@/lib/adapters/index');
    const adapter = await getAdapter();
    const result  = await adapter.uploadFile(file);
    const item    = await adapter.create('media', { ...result, uploadedBy: uploaderUid });
    set((s) => ({ media: [item, ...s.media] }));
    return item;
  },

  async deleteMedia(id, url) {
    const { getAdapter } = await import('@/lib/adapters/index');
    const adapter = await getAdapter();
    await adapter.softDelete('media', id);
    await adapter.deleteFile(url);
    set((s) => ({ media: s.media.filter((m) => m.id !== id) }));
  },

  // ── Categories ─────────────────────────────────────────────────────────────

  async subscribeCategories() {
    get()._unsubscribeCategories?.();
    set({ categoriesLoading: true });

    const { getAdapter } = await import('@/lib/adapters/index');
    const adapter        = await getAdapter();

    let firstCall = true;
    const unsub = adapter.subscribe('categories', (categories) => {
      set({ categories, ...(firstCall ? { categoriesLoading: false } : {}) });
      firstCall = false;
    });

    set({ _unsubscribeCategories: unsub });
  },

  unsubscribeCategories() {
    get()._unsubscribeCategories?.();
    set({ _unsubscribeCategories: null });
  },

  async createCategory(data) {
    const { getAdapter } = await import('@/lib/adapters/index');
    const adapter = await getAdapter();
    return adapter.create('categories', data);
  },

  async updateCategory(id, data) {
    const { getAdapter } = await import('@/lib/adapters/index');
    const adapter = await getAdapter();
    return adapter.update('categories', id, data);
  },

  async deleteCategory(id) {
    const { getAdapter } = await import('@/lib/adapters/index');
    const adapter = await getAdapter();
    // Categories are hard-deleted (no trash/recovery)
    if (adapter.hardDelete) {
      await adapter.hardDelete('categories', id);
    } else {
      await adapter.softDelete('categories', id);
    }
    set((s) => ({ categories: s.categories.filter((c) => c.id !== id) }));
  },

  async approveCategory(id) {
    const { getAdapter } = await import('@/lib/adapters/index');
    const adapter = await getAdapter();
    return adapter.update('categories', id, { status: 'active' });
  },

  // ── Audit logs ─────────────────────────────────────────────────────────────

  async fetchAuditLogs(limit = 5) {
    const mode = process.env.NEXT_PUBLIC_BACKEND_MODE;
    if (mode === 'server') {
      try {
        const res = await fetch(`/api/audit-logs?limit=${limit}`, { credentials: 'include' });
        if (res.ok) set({ auditLogs: await res.json() });
      } catch (err) {
        console.error('[contentStore] fetchAuditLogs:', err.message);
      }
      return;
    }
    if (mode === 'firebase') {
      const { db } = await import('@/lib/firebase/config');
      const { collection, query, orderBy, limit: fsLimit, getDocs } = await import('firebase/firestore');
      try {
        const q    = query(collection(db, 'audit_logs'), orderBy('timestamp', 'desc'), fsLimit(limit));
        const snap = await getDocs(q);
        set({
          auditLogs: snap.docs.map((d) => {
            const data = d.data();
            return {
              id:         d.id,
              adminId:    data.adminId,
              adminName:  data.adminName ?? 'Admin',
              action:     data.action,
              collection: data.collection,
              documentId: data.documentId,
              timestamp:  data.timestamp?.toDate?.()?.toISOString() ?? new Date().toISOString(),
            };
          }),
        });
      } catch (err) {
        console.error('[contentStore] fetchAuditLogs (firebase):', err.message);
      }
    }
  },
}));