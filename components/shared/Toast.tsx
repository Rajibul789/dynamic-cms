"use client";

import { useToastStore } from "@/store/toastStore";

const ICONS: Record<string, string> = {
  success: "✓",
  error: "✕",
  warning: "⚠",
  info: "ℹ",
};

const STYLES: Record<string, string> = {
  success: "bg-success-DEFAULT text-white",
  error:   "bg-danger-DEFAULT text-white",
  warning: "bg-warning-DEFAULT text-white",
  info:    "bg-primary-600 text-white",
};

export function ToastContainer() {
  const { toasts, remove } = useToastStore();

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      className="fixed bottom-4 right-4 z-100 flex flex-col gap-2 max-w-sm w-full pointer-events-none"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`flex items-start gap-3 rounded-lg px-4 py-3 shadow-elevated animate-slide-up pointer-events-auto ${STYLES[toast.type] ?? STYLES.info}`}
          role="alert"
        >
          <span className="shrink-0 font-bold mt-0.5" aria-hidden="true">
            {ICONS[toast.type]}
          </span>
          <span className="flex-1 text-sm leading-snug">{toast.message}</span>
          <button
            onClick={() => remove(toast.id)}
            aria-label="Dismiss notification"
            className="shrink-0 opacity-80 hover:opacity-100 text-lg leading-none"
          >
            ×
          </button>
        </div>
      ))}
    </div>
  );
}
