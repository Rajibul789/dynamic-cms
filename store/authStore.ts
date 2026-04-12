import { create } from "zustand";
import type { AdminUser } from "@/types";
import { getAdapter } from "@/lib/adapters";
import { LockoutError, AuthError, AdapterError } from "@/lib/adapters/types";

// Module-level timer handles (not Zustand state — avoids serialisation issues)
let _warningTimer: ReturnType<typeof setTimeout> | null = null;
let _expiryTimer: ReturnType<typeof setTimeout> | null = null;

// 2 minutes before expiry → show warning banner
const WARNING_LEAD_MS = 2 * 60 * 1000;

// ── State + Actions interface ─────────────────────────────────────────────────

interface AuthStore {
  user: AdminUser | null;
  accessToken: string | null;   // Firebase: ID token | Server: JWT (also in cookie)
  refreshToken: string | null;  // Firebase: SDK refresh token | Server: null (in cookie)
  sessionExpiresAt: number | null;
  isLoading: boolean;
  isSessionExpiringSoon: boolean;
  loginError: string | null;
  lockedUntil: number | null;

  // Actions
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  initSession: () => Promise<void>;
  refreshSession: () => Promise<boolean>;
  clearLoginError: () => void;
  startExpiryWatcher: (expiresAt: number) => void;
  clearExpiryWatcher: () => void;
}

// ── Store ─────────────────────────────────────────────────────────────────────

export const useAuthStore = create<AuthStore>((set, get) => ({
  user: null,
  accessToken: null,
  refreshToken: null,
  sessionExpiresAt: null,
  isLoading: false,
  isSessionExpiringSoon: false,
  loginError: null,
  lockedUntil: null,

  clearLoginError: () => set({ loginError: null, lockedUntil: null }),

  // ── login ───────────────────────────────────────────────────────────────────
  login: async (email, password) => {
    set({ isLoading: true, loginError: null, lockedUntil: null });
    try {
      const adapter = await getAdapter();
      const result = await adapter.login(email, password);

      get().startExpiryWatcher(result.sessionExpiresAt);

      set({
        user: result.user,
        accessToken: result.accessToken,
        refreshToken: result.refreshToken,
        sessionExpiresAt: result.sessionExpiresAt,
        isLoading: false,
        isSessionExpiringSoon: false,
        loginError: null,
        lockedUntil: null,
      });
    } catch (err) {
      let loginError = "An unexpected error occurred. Please try again.";
      let lockedUntil: number | null = null;

      if (err instanceof LockoutError) {
        loginError = err.message;
        lockedUntil = err.lockedUntil;
      } else if (err instanceof AuthError) {
        loginError = err.message;
      } else if (err instanceof AdapterError) {
        loginError = err.message;
      }

      set({ isLoading: false, loginError, lockedUntil });
      throw err; // re-throw so login page can react (e.g., focus the form)
    }
  },

  // ── logout ──────────────────────────────────────────────────────────────────
  logout: async () => {
    get().clearExpiryWatcher();
    set({ isLoading: true });
    try {
      const adapter = await getAdapter();
      await adapter.logout();
    } catch {
      // Always clear local state even if the server call fails.
    } finally {
      set({
        user: null,
        accessToken: null,
        refreshToken: null,
        sessionExpiresAt: null,
        isLoading: false,
        isSessionExpiringSoon: false,
        loginError: null,
        lockedUntil: null,
      });
    }
  },

  // ── initSession ─────────────────────────────────────────────────────────────
  // Called once on admin layout mount to rehydrate an existing session.
  initSession: async () => {
    set({ isLoading: true });

    // 1. Try to read the existing __session cookie via /api/auth/me
    let meRes: Response;
    try {
      meRes = await fetch("/api/auth/me", { credentials: "include" });
    } catch {
      set({ isLoading: false, user: null });
      return;
    }

    if (meRes.ok) {
      const meData = (await meRes.json()) as {
        ok: boolean;
        data?: { user: AdminUser; sessionExpiresAt: number };
      };

      if (meData.ok && meData.data) {
        const { user, sessionExpiresAt } = meData.data;
        get().startExpiryWatcher(sessionExpiresAt);
        set({ user, sessionExpiresAt, isLoading: false });
        return;
      }
    }

    // 2. __session expired — attempt silent refresh
    const refreshed = await get().refreshSession();
    if (refreshed) {
      // refreshSession already updated the store state
      set({ isLoading: false });
      return;
    }

    // 3. Both failed — no valid session
    set({ user: null, sessionExpiresAt: null, isLoading: false });
  },

  // ── refreshSession ──────────────────────────────────────────────────────────
  refreshSession: async () => {
    try {
      const adapter = await getAdapter();
      const result = await adapter.refreshAccessToken(
        get().refreshToken ?? ""
      );

      if (!result) {
        // Refresh token is expired — force logout
        get().clearExpiryWatcher();
        set({
          user: null,
          accessToken: null,
          refreshToken: null,
          sessionExpiresAt: null,
          isSessionExpiringSoon: false,
        });
        return false;
      }

      // Re-fetch user to get fresh data
      const meRes = await fetch("/api/auth/me", { credentials: "include" });
      if (meRes.ok) {
        const meData = (await meRes.json()) as {
          ok: boolean;
          data?: { user: AdminUser; sessionExpiresAt: number };
        };
        if (meData.ok && meData.data) {
          get().startExpiryWatcher(result.sessionExpiresAt);
          set({
            user: meData.data.user,
            accessToken: result.accessToken,
            sessionExpiresAt: result.sessionExpiresAt,
            isSessionExpiringSoon: false,
          });
          return true;
        }
      }

      return false;
    } catch {
      return false;
    }
  },

  // ── expiry watcher ──────────────────────────────────────────────────────────
  startExpiryWatcher: (expiresAt: number) => {
    get().clearExpiryWatcher();

    const now = Date.now();
    const msUntilExpiry = expiresAt - now;
    const msUntilWarning = msUntilExpiry - WARNING_LEAD_MS;

    // Warning banner: show at T-2min
    if (msUntilWarning > 0) {
      _warningTimer = setTimeout(() => {
        set({ isSessionExpiringSoon: true });
      }, msUntilWarning);
    } else if (msUntilExpiry > 0) {
      // Already in the warning window
      set({ isSessionExpiringSoon: true });
    }

    // Auto-refresh at expiry
    if (msUntilExpiry > 0) {
      _expiryTimer = setTimeout(async () => {
        const ok = await get().refreshSession();
        if (!ok) {
          // Redirect to login — must happen in browser context
          if (typeof window !== "undefined") {
            window.location.href = "/auth/login?reason=session_expired";
          }
        }
      }, msUntilExpiry);
    }
  },

  clearExpiryWatcher: () => {
    if (_warningTimer) {
      clearTimeout(_warningTimer);
      _warningTimer = null;
    }
    if (_expiryTimer) {
      clearTimeout(_expiryTimer);
      _expiryTimer = null;
    }
    set({ isSessionExpiringSoon: false });
  },
}));
