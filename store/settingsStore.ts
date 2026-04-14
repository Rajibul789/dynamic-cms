import { create } from "zustand";
import { getAdapter } from "@/lib/adapters";
import { useToastStore } from "./toastStore";
import type { SiteSettings } from "@/types";

interface SettingsStore {
  settings: SiteSettings | null;
  isLoading: boolean;
  isSaving: boolean;

  fetchSettings: () => Promise<void>;
  updateSettings: (data: Partial<SiteSettings>) => Promise<boolean>;
}

export const useSettingsStore = create<SettingsStore>((set) => ({
  settings: null,
  isLoading: false,
  isSaving: false,

  fetchSettings: async () => {
    set({ isLoading: true });
    try {
      const adapter = await getAdapter();
      const data = (await adapter.getSettings()) as SiteSettings;
      set({ settings: data, isLoading: false });
    } catch {
      useToastStore.getState().error("Failed to load settings.");
      set({ isLoading: false });
    }
  },

  updateSettings: async (data) => {
    set({ isSaving: true });
    try {
      const adapter = await getAdapter();
      const { user } = (await import("@/store/authStore")).useAuthStore.getState();
      const updated = (await adapter.updateSettings(data, user?.id ?? "")) as SiteSettings;
      set({ settings: updated, isSaving: false });
      useToastStore.getState().success("Settings saved.");
      return true;
    } catch {
      useToastStore.getState().error("Failed to save settings.");
      set({ isSaving: false });
      return false;
    }
  },
}));
