'use client';

import { create }    from 'zustand';
import { useEffect } from 'react';

// ── Toast store — importable everywhere, including non-React contexts ──────────
export const useToast = create((set, get) => ({
  toasts: [],

  /**
   * @param {string} message
   * @param {'success'|'error'|'info'|'warning'} type
   * @param {number} duration — ms until auto-dismiss (0 = manual only)
   */
  show(message, type = 'success', duration = 4000) {
    const id = `${Date.now()}-${Math.random()}`;
    set((s) => ({ toasts: [...s.toasts, { id, message, type }] }));
    if (duration > 0) {
      setTimeout(() => get().dismiss(id), duration);
    }
  },

  dismiss(id) {
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
  },
}));

// ── Styles per type ────────────────────────────────────────────────────────────
const STYLES = {
  success: 'bg-emerald-900/90 border-emerald-500/40 text-emerald-100',
  error:   'bg-red-900/90    border-red-500/40    text-red-100',
  warning: 'bg-amber-900/90  border-amber-500/40  text-amber-100',
  info:    'bg-blue-900/90   border-blue-500/40   text-blue-100',
};

const ICONS = {
  success: '✓',
  error:   '✕',
  warning: '⚠',
  info:    'ℹ',
};

// ── Container rendered in admin layout ────────────────────────────────────────
export function ToastContainer() {
  const { toasts, dismiss } = useToast();

  if (!toasts.length) return null;

  return (
    <div
      className="fixed bottom-5 right-5 z-[100] flex flex-col gap-2 max-w-sm w-full pointer-events-none"
      aria-live="polite"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`pointer-events-auto flex items-start gap-3 px-4 py-3 rounded-xl border
                      shadow-2xl backdrop-blur-sm animate-fade-in ${STYLES[t.type] ?? STYLES.info}`}
        >
          <span className="text-base font-bold shrink-0 mt-0.5">{ICONS[t.type]}</span>
          <p className="text-sm flex-1 leading-snug">{t.message}</p>
          <button
            onClick={() => dismiss(t.id)}
            className="shrink-0 opacity-60 hover:opacity-100 transition-opacity text-lg leading-none"
            aria-label="Dismiss"
          >
            ×
          </button>
        </div>
      ))}
    </div>
  );
}