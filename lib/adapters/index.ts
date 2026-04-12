import type { BackendAdapter } from "./types";

// Lazily-loaded singletons — prevents importing both adapters in every bundle.
let _adapter: BackendAdapter | null = null;

function getMode(): "firebase" | "server" {
  const mode = process.env.NEXT_PUBLIC_BACKEND_MODE;
  if (mode !== "firebase" && mode !== "server") {
    throw new Error(
      `[AdapterFactory] NEXT_PUBLIC_BACKEND_MODE must be "firebase" or "server". ` +
        `Received: "${mode ?? "(unset)"}". ` +
        `Check your .env.local file.`
    );
  }
  return mode;
}

export async function getAdapter(): Promise<BackendAdapter> {
  if (_adapter) return _adapter;

  const mode = getMode();

  if (mode === "firebase") {
    const { FirebaseAdapter } = await import("./firebase-adapter");
    _adapter = new FirebaseAdapter();
  } else {
    const { ServerAdapter } = await import("./server-adapter");
    _adapter = new ServerAdapter();
  }

  return _adapter;
}

/**
 * Synchronous accessor — safe ONLY after getAdapter() has resolved at least once.
 * Use inside React components after the app is bootstrapped.
 */
export function getAdapterSync(): BackendAdapter {
  if (!_adapter) {
    throw new Error(
      "[AdapterFactory] Adapter not initialized. " +
        "Ensure getAdapter() is awaited during app bootstrap before calling getAdapterSync()."
    );
  }
  return _adapter;
}

/**
 * Resets the singleton — used in tests only.
 */
export function _resetAdapter(): void {
  _adapter = null;
}

export { getMode };
export type { BackendAdapter };
