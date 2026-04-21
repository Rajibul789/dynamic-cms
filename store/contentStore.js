import { create } from 'zustand';

export const useContentStore = create((set, get) => ({
  pages:      [],
  media:      [],
  auditLogs:  [],
  trashPages: [],

  pagesLoading: false,
  mediaLoading: false,
  trashLoading: false,

  _unsubscribePages: null,
  _unsubscribeMedia: null,

  // ── Pages ──────────────────────────────────────────────────────────────────

  async fetchPages() {
    set({ pagesLoading: true });
    try {
      const { getAdapter } = await import('@/lib/adapters/index');
      const adapter = await getAdapter();
      const pages   = await adapter.getAll('pages');
      set({ pages });
    } catch (err) {
      console.error('[contentStore] fetchPages failed:', err.message);
    } finally {
      set({ pagesLoading: false });
    }
  },

  async subscribePages() {
    get()._unsubscribePages?.();
    const { getAdapter } = await import('@/lib/adapters/index');
    const adapter        = await getAdapter();
    const unsub          = adapter.subscribe('pages', (pages) => set({ pages }));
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
    set((s) => ({ pages: [page, ...s.pages] }));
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
    set((s) => ({ pages: s.pages.filter((p) => p.id !== id) }));
  },

  async getPageById(id) {
    const { getAdapter } = await import('@/lib/adapters/index');
    const adapter = await getAdapter();
    return adapter.getById('pages', id);
  },

  // ── Trash (soft-deleted pages) ─────────────────────────────────────────────

  async fetchTrashPages() {
    set({ trashLoading: true });
    const mode = process.env.NEXT_PUBLIC_BACKEND_MODE;
    try {
      if (mode === 'server') {
        const res = await fetch('/api/pages?trash=true', { credentials: 'include' });
        if (!res.ok) throw new Error('Failed to load trash.');
        const pages = await res.json();
        set({ trashPages: pages });
        return;
      }

      if (mode === 'firebase') {
        const { db }           = await import('@/lib/firebase/config');
        const { collection, query, where, orderBy, getDocs } = await import('firebase/firestore');
        const cutoff  = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
        const q       = query(
          collection(db, 'pages'),
          where('deletedAt', '!=', null),
        );
        const snap    = await getDocs(q);
        const pages   = snap.docs
          .map((d) => {
            const data = d.data();
            return {
              id: d.id,
              ...data,
              deletedAt: data.deletedAt?.toDate?.()?.toISOString() ?? null,
              createdAt: data.createdAt?.toDate?.()?.toISOString() ?? null,
              updatedAt: data.updatedAt?.toDate?.()?.toISOString() ?? null,
            };
          })
          // Only show pages deleted within 30 days
          .filter((p) => p.deletedAt && new Date(p.deletedAt) > cutoff)
          .sort((a, b) => new Date(b.deletedAt) - new Date(a.deletedAt));
        set({ trashPages: pages });
      }
    } catch (err) {
      console.error('[contentStore] fetchTrashPages failed:', err.message);
    } finally {
      set({ trashLoading: false });
    }
  },

  async restorePage(id) {
    const mode = process.env.NEXT_PUBLIC_BACKEND_MODE;

    if (mode === 'server') {
      const res = await fetch(`/api/pages/${id}/restore`, {
        method:      'PATCH',
        credentials: 'include',
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.message ?? 'Restore failed.');
      }
      const restored = await res.json();
      // Remove from trash list, add to active pages as draft
      set((s) => ({
        trashPages: s.trashPages.filter((p) => p.id !== id),
        pages:      [restored, ...s.pages],
      }));
      return restored;
    }

    if (mode === 'firebase') {
      const { db }           = await import('@/lib/firebase/config');
      const { doc, updateDoc, getDoc, Timestamp } = await import('firebase/firestore');
      const ref = doc(db, 'pages', id);

      // Check 30-day window client-side first
      const snap = await getDoc(ref);
      if (!snap.exists()) throw new Error('Page not found.');
      const data = snap.data();
      const deletedAt = data.deletedAt?.toDate?.();
      if (!deletedAt) throw new Error('Page is not in trash.');
      const cutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      if (deletedAt < cutoff) throw new Error('Recovery window (30 days) has expired.');

      await updateDoc(ref, {
        deletedAt:   null,
        isPublished: false,
        updatedAt:   Timestamp.now(),
      });

      const restoredSnap = await getDoc(ref);
      const restored = {
        id: restoredSnap.id,
        ...restoredSnap.data(),
        deletedAt: null,
        updatedAt: new Date().toISOString(),
      };

      set((s) => ({
        trashPages: s.trashPages.filter((p) => p.id !== id),
        pages:      [restored, ...s.pages],
      }));
      return restored;
    }
  },

  // ── Media ──────────────────────────────────────────────────────────────────

  async fetchMedia() {
    set({ mediaLoading: true });
    try {
      const { getAdapter } = await import('@/lib/adapters/index');
      const adapter = await getAdapter();
      const media   = await adapter.getAll('media');
      set({ media });
    } catch (err) {
      console.error('[contentStore] fetchMedia failed:', err.message);
    } finally {
      set({ mediaLoading: false });
    }
  },

  async subscribeMedia() {
    get()._unsubscribeMedia?.();
    const { getAdapter } = await import('@/lib/adapters/index');
    const adapter        = await getAdapter();
    const unsub          = adapter.subscribe('media', (media) => set({ media }));
    set({ _unsubscribeMedia: unsub });
  },

  unsubscribeMedia() {
    get()._unsubscribeMedia?.();
    set({ _unsubscribeMedia: null });
  },

  async uploadMedia(file, uploaderUid) {
    const { getAdapter } = await import('@/lib/adapters/index');
    const adapter = await getAdapter();
    const uploadResult = await adapter.uploadFile(file);
    const mediaItem    = await adapter.create('media', { ...uploadResult, uploadedBy: uploaderUid });
    set((s) => ({ media: [mediaItem, ...s.media] }));
    return mediaItem;
  },

  async deleteMedia(id, url) {
    const { getAdapter } = await import('@/lib/adapters/index');
    const adapter = await getAdapter();
    await adapter.softDelete('media', id);
    await adapter.deleteFile(url);
    set((s) => ({ media: s.media.filter((m) => m.id !== id) }));
  },

  // ── Audit logs ─────────────────────────────────────────────────────────────

  async fetchAuditLogs(limit = 5) {
    const mode = process.env.NEXT_PUBLIC_BACKEND_MODE;

    if (mode === 'server') {
      try {
        const res = await fetch(`/api/audit-logs?limit=${limit}`, { credentials: 'include' });
        if (res.ok) set({ auditLogs: await res.json() });
      } catch (err) {
        console.error('[contentStore] fetchAuditLogs failed:', err.message);
      }
      return;
    }

    if (mode === 'firebase') {
      const { db } = await import('@/lib/firebase/config');
      const { collection, query, orderBy, limit: fsLimit, getDocs } = await import('firebase/firestore');
      try {
        const q    = query(collection(db, 'audit_logs'), orderBy('timestamp', 'desc'), fsLimit(limit));
        const snap = await getDocs(q);
        const logs = snap.docs.map((d) => {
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
        });
        set({ auditLogs: logs });
      } catch (err) {
        console.error('[contentStore] fetchAuditLogs (firebase) failed:', err.message);
      }
    }
  },
}));