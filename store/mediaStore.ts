import { create } from "zustand";
import { getAdapter } from "@/lib/adapters";
import { useToastStore } from "./toastStore";
import type { MediaItem } from "@/types";

interface MediaStore {
  media: MediaItem[];
  isLoading: boolean;
  isUploading: boolean;

  fetchMedia: () => Promise<void>;
  uploadFile: (file: File) => Promise<MediaItem | null>;
  deleteMedia: (id: string, storagePath: string) => Promise<boolean>;
}

export const useMediaStore = create<MediaStore>((set) => ({
  media: [],
  isLoading: false,
  isUploading: false,

  fetchMedia: async () => {
    set({ isLoading: true });
    try {
      const adapter = await getAdapter();
      const items = (await adapter.getAll("media")) as MediaItem[];
      set({ media: items, isLoading: false });
    } catch {
      useToastStore.getState().error("Failed to load media.");
      set({ isLoading: false });
    }
  },

  uploadFile: async (file) => {
    set({ isUploading: true });
    try {
      const adapter = await getAdapter();
      const { user } = (await import("@/store/authStore")).useAuthStore.getState();
      const result = await adapter.uploadFile(file, "media", user?.id ?? "");
      const newItem: MediaItem = {
        id: crypto.randomUUID(),
        filename: result.filename,
        url: result.url,
        storagePath: result.storagePath,
        mimeType: result.mimeType,
        sizeBytes: result.sizeBytes,
        uploadedBy: user?.id ?? "",
        createdAt: new Date().toISOString(),
        deletedAt: null,
      };
      // Re-fetch to get the server-assigned ID
      const fresh = (await adapter.getAll("media")) as MediaItem[];
      set({ media: fresh, isUploading: false });
      useToastStore.getState().success("File uploaded.");
      return fresh[0] ?? newItem;
    } catch (err) {
      useToastStore.getState().error((err as Error).message ?? "Upload failed.");
      set({ isUploading: false });
      return null;
    }
  },

  deleteMedia: async (id, storagePath) => {
    try {
      const adapter = await getAdapter();
      const { user } = (await import("@/store/authStore")).useAuthStore.getState();
      await adapter.deleteFile(storagePath, id, user?.id ?? "");
      set((s) => ({ media: s.media.filter((m) => m.id !== id) }));
      useToastStore.getState().success("File deleted.");
      return true;
    } catch {
      useToastStore.getState().error("Failed to delete file.");
      return false;
    }
  },
}));
