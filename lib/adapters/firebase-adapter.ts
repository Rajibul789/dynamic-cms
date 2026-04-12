import type {
  AdminUser,
  AuthResult,
  ContentItem,
  DashboardStats,
  Unsubscribe,
  UploadResult,
  AuditAction,
} from "@/types";
import { AdapterError, AuthError, LockoutError, type BackendAdapter } from "./types";

// ── Helpers ───────────────────────────────────────────────────────────────────

const NOT_IMPLEMENTED = (): never => {
  throw new AdapterError(
    "FirebaseAdapter: method not yet implemented (Part 3).",
    "NOT_IMPLEMENTED",
    501
  );
};

/** All fetch calls use relative URLs — this adapter runs in the browser only. */
async function apiFetch<T>(
  path: string,
  options?: RequestInit
): Promise<T> {
  const res = await fetch(path, {
    ...options,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(options?.headers ?? {}),
    },
  });

  let data: unknown;
  try {
    data = await res.json();
  } catch {
    throw new AdapterError(`Server returned non-JSON response from ${path}`, "PARSE_ERROR", res.status);
  }

  return data as T;
}

// ── Adapter ───────────────────────────────────────────────────────────────────

export class FirebaseAdapter implements BackendAdapter {
  // ── AUTH ────────────────────────────────────────────────────────────────────

  async login(email: string, password: string): Promise<AuthResult> {
    // 1. Pre-check lockout status (IP-based)
    try {
      const lockoutData = await apiFetch<{ locked: boolean; lockedUntil?: number }>(
        "/api/auth/lockout-status"
      );
      if (lockoutData.locked && lockoutData.lockedUntil) {
        throw new LockoutError(lockoutData.lockedUntil);
      }
    } catch (err) {
      if (err instanceof LockoutError) throw err;
      // Non-critical — proceed with login attempt even if the pre-check fails.
    }

    // 2. Firebase client-side authentication
    const { signInWithEmailAndPassword } = await import("firebase/auth");
    const { firebaseAuth } = await import("@/lib/firebase/config");

    let userCredential: import("firebase/auth").UserCredential;

    try {
      userCredential = await signInWithEmailAndPassword(
        firebaseAuth,
        email,
        password
      );
    } catch (firebaseError: unknown) {
      // Record failed attempt against the IP-based rate limiter
      apiFetch("/api/auth/record-attempt", { method: "POST", body: JSON.stringify({ email }) })
        .then((res: unknown) => {
          const data = res as { locked?: boolean; lockedUntil?: number };
          if (data.locked && data.lockedUntil) {
            // The next login attempt will be blocked; no action needed here.
          }
        })
        .catch(() => {});

      const code = (firebaseError as { code?: string }).code;
      if (
        code === "auth/user-not-found" ||
        code === "auth/wrong-password" ||
        code === "auth/invalid-credential" ||
        code === "auth/invalid-email"
      ) {
        throw new AuthError("Invalid email or password.");
      }
      if (code === "auth/too-many-requests") {
        throw new AuthError(
          "Account temporarily locked by the authentication provider. Try again later."
        );
      }
      throw new AuthError(
        (firebaseError as Error).message ?? "Authentication failed."
      );
    }

    // 3. Get Firebase ID token
    const idToken = await userCredential.user.getIdToken();
    const firebaseRefreshToken = userCredential.user.refreshToken;

    // 4. Exchange ID token for a server session cookie
    type SessionData = { user: AdminUser; accessToken: string; sessionExpiresAt: number };
    const sessionData = await apiFetch<{ ok: boolean; data?: SessionData; error?: string; code?: string; lockedUntil?: number }>(
      "/api/auth/session",
      { method: "POST", body: JSON.stringify({ idToken, email }) }
    );

    if (!sessionData.ok) {
      if (sessionData.code === "ACCOUNT_LOCKED" && sessionData.lockedUntil) {
        throw new LockoutError(sessionData.lockedUntil);
      }
      throw new AuthError(sessionData.error ?? "Session creation failed.");
    }

    return {
      user: sessionData.data!.user,
      accessToken: idToken,              // used for client-side Firestore calls
      refreshToken: firebaseRefreshToken, // Firebase's own refresh token
      sessionExpiresAt: sessionData.data!.sessionExpiresAt,
    };
  }

  async logout(): Promise<void> {
    const { signOut } = await import("firebase/auth");
    const { firebaseAuth } = await import("@/lib/firebase/config");

    await Promise.allSettled([
      signOut(firebaseAuth),
      fetch("/api/auth/logout", { method: "POST", credentials: "include" }),
    ]);
  }

  async getSession(): Promise<AdminUser | null> {
    // Quick check: if Firebase has no current user, there's no valid session.
    const { firebaseAuth } = await import("@/lib/firebase/config");
    if (!firebaseAuth.currentUser) return null;

    try {
      const data = await apiFetch<{ ok: boolean; data?: { user: AdminUser } }>(
        "/api/auth/me"
      );
      return data.ok ? (data.data?.user ?? null) : null;
    } catch {
      return null;
    }
  }

  async refreshAccessToken(
    _refreshToken: string
  ): Promise<{ accessToken: string; sessionExpiresAt: number } | null> {
    const { firebaseAuth } = await import("@/lib/firebase/config");
    const { getIdToken } = await import("firebase/auth");

    const currentUser = firebaseAuth.currentUser;
    if (!currentUser) return null;

    try {
      // Force Firebase to issue a fresh ID token.
      const newIdToken = await getIdToken(currentUser, /* forceRefresh= */ true);

      type SessionData = {
        user: AdminUser;
        accessToken: string;
        sessionExpiresAt: number;
      };
      const sessionData = await apiFetch<{
        ok: boolean;
        data?: SessionData;
        code?: string;
        lockedUntil?: number;
      }>("/api/auth/session", {
        method: "POST",
        body: JSON.stringify({
          idToken: newIdToken,
          email: currentUser.email,
        }),
      });

      if (!sessionData.ok) return null;

      return {
        accessToken: newIdToken,
        sessionExpiresAt: sessionData.data!.sessionExpiresAt,
      };
    } catch {
      return null;
    }
  }

  // ── CONTENT CRUD (Part 3) ───────────────────────────────────────────────────

  async getAll(_collection: string): Promise<ContentItem[]> { return NOT_IMPLEMENTED(); }
  async getById(_collection: string, _id: string): Promise<ContentItem> { return NOT_IMPLEMENTED(); }
  async create(_collection: string, _data: Partial<ContentItem>, _adminId: string): Promise<ContentItem> { return NOT_IMPLEMENTED(); }
  async update(_collection: string, _id: string, _data: Partial<ContentItem>, _adminId: string, _clientUpdatedAt?: string): Promise<ContentItem> { return NOT_IMPLEMENTED(); }
  async softDelete(_collection: string, _id: string, _adminId: string): Promise<void> { return NOT_IMPLEMENTED(); }
  async restore(_collection: string, _id: string, _adminId: string): Promise<ContentItem> { return NOT_IMPLEMENTED(); }
  async getSettings(): Promise<ContentItem> { return NOT_IMPLEMENTED(); }
  async updateSettings(_data: Partial<ContentItem>, _adminId: string): Promise<ContentItem> { return NOT_IMPLEMENTED(); }
  async uploadFile(_file: File, _path: string, _adminId: string): Promise<UploadResult> { return NOT_IMPLEMENTED(); }
  async deleteFile(_storagePath: string, _mediaId: string, _adminId: string): Promise<void> { return NOT_IMPLEMENTED(); }
  async writeAuditLog(_adminId: string, _action: AuditAction, _collection: string, _documentId: string, _before: Record<string, unknown> | null, _after: Record<string, unknown> | null): Promise<void> { return NOT_IMPLEMENTED(); }
  async getDashboardStats(): Promise<DashboardStats> { return NOT_IMPLEMENTED(); }
  subscribe(_collection: string, _callback: (data: ContentItem[]) => void): Unsubscribe { return NOT_IMPLEMENTED(); }
}
