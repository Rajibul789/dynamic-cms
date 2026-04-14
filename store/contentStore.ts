import { create } from "zustand";
import { getAdapter } from "@/lib/adapters";
import { ConflictError, ValidationError } from "@/lib/adapters/types";
import { useToastStore } from "./toastStore";
import type { EditConflict, Page, Unsubscribe } from "@/types";

interface ContentStore {
  pages: Page[];
  currentPage: Page | null;
  isLoading: boolean;
  isSaving: boolean;
  conflict: EditConflict | null;

  fetchPages: () => Promise<void>;
  fetchPage: (id: string) => Promise<void>;
  createPage: (data: Partial<Page>) => Promise<Page | null>;
  updatePage: (id: string, data: Partial<Page>, clientUpdatedAt?: string) => Promise<Page | null>;
  deletePage: (id: string) => Promise<boolean>;
  restorePage: (id: string) => Promise<boolean>;
  setCurrentPage: (page: Page | null) => void;
  clearConflict: () => void;
  subscribeToPages: () => Unsubscribe;
}

export const useContentStore = create<ContentStore>((set, get) => ({
  pages: [],
  currentPage: null,
  isLoading: false,
  isSaving: false,
  conflict: null,

  fetchPages: async () => {
    set({ isLoading: true });
    try {
      const adapter = await getAdapter();
      const pages = (await adapter.getAll("pages")) as Page[];
      set({ pages, isLoading: false });
    } catch {
      useToastStore.getState().error("Failed to load pages.");
      set({ isLoading: false });
    }
  },

  fetchPage: async (id) => {
    set({ isLoading: true, currentPage: null });
    try {
      const adapter = await getAdapter();
      const page = (await adapter.getById("pages", id)) as Page;
      set({ currentPage: page, isLoading: false });
    } catch {
      useToastStore.getState().error("Failed to load page.");
      set({ isLoading: false });
    }
  },

  createPage: async (data) => {
    set({ isSaving: true });
    try {
      const adapter = await getAdapter();
      const { user } = (await import("@/store/authStore")).useAuthStore.getState();
      const page = (await adapter.create("pages", data, user?.id ?? "")) as Page;
      set((s) => ({ pages: [page, ...s.pages], isSaving: false }));
      useToastStore.getState().success("Page created.");
      return page;
    } catch (err) {
      const msg = err instanceof ValidationError ? err.message : "Failed to create page.";
      useToastStore.getState().error(msg);
      set({ isSaving: false });
      return null;
    }
  },

  updatePage: async (id, data, clientUpdatedAt) => {
    set({ isSaving: true, conflict: null });
    try {
      const adapter = await getAdapter();
      const { user } = (await import("@/store/authStore")).useAuthStore.getState();
      const updated = (await adapter.update("pages", id, data, user?.id ?? "", clientUpdatedAt)) as Page;
      set((s) => ({
        pages: s.pages.map((p) => (p.id === id ? updated : p)),
        currentPage: updated,
        isSaving: false,
      }));
      useToastStore.getState().success("Page saved.");
      return updated;
    } catch (err) {
      if (err instanceof ConflictError) {
        set({
          isSaving: false,
          conflict: {
            detectedAt: new Date().toISOString(),
            modifiedBy: err.modifiedBy,
            serverUpdatedAt: err.serverUpdatedAt,
          },
        });
        useToastStore.getState().warning("Page was modified by another user.");
        return null;
      }
      const msg = err instanceof ValidationError ? err.message : "Failed to save page.";
      useToastStore.getState().error(msg);
      set({ isSaving: false });
      return null;
    }
  },

  deletePage: async (id) => {
    try {
      const adapter = await getAdapter();
      const { user } = (await import("@/store/authStore")).useAuthStore.getState();
      await adapter.softDelete("pages", id, user?.id ?? "");
      set((s) => ({ pages: s.pages.filter((p) => p.id !== id) }));
      useToastStore.getState().success("Page moved to trash.");
      return true;
    } catch {
      useToastStore.getState().error("Failed to delete page.");
      return false;
    }
  },

  restorePage: async (id) => {
    try {
      const adapter = await getAdapter();
      const { user } = (await import("@/store/authStore")).useAuthStore.getState();
      const page = (await adapter.restore("pages", id, user?.id ?? "")) as Page;
      set((s) => ({ pages: [page, ...s.pages] }));
      useToastStore.getState().success("Page restored.");
      return true;
    } catch (err) {
      const msg = (err as Error).message ?? "Failed to restore page.";
      useToastStore.getState().error(msg);
      return false;
    }
  },

  setCurrentPage: (page) => set({ currentPage: page, conflict: null }),
  clearConflict: () => set({ conflict: null }),

  subscribeToPages: () => {
    let unsub: Unsubscribe = () => {};
    getAdapter().then((adapter) => {
      unsub = adapter.subscribe("pages", (items) => {
        set({ pages: items as Page[] });
      });
    });
    return () => unsub();
  },
}));
