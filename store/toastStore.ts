import { create } from "zustand";
import { v4 as uuidv4 } from "uuid";

export type ToastType = "success" | "error" | "warning" | "info";

export interface Toast {
  id: string;
  type: ToastType;
  message: string;
}

interface ToastStore {
  toasts: Toast[];
  toast: (type: ToastType, message: string, durationMs?: number) => void;
  success: (message: string) => void;
  error: (message: string) => void;
  warning: (message: string) => void;
  remove: (id: string) => void;
}

export const useToastStore = create<ToastStore>((set) => ({
  toasts: [],

  toast: (type, message, durationMs = 4500) => {
    const id = uuidv4();
    set((s) => ({ toasts: [...s.toasts, { id, type, message }] }));
    if (durationMs > 0) {
      setTimeout(() => {
        set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
      }, durationMs);
    }
  },

  success: (message) =>
    useToastStore.getState().toast("success", message),

  error: (message) =>
    useToastStore.getState().toast("error", message, 6000),

  warning: (message) =>
    useToastStore.getState().toast("warning", message),

  remove: (id) =>
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}));
