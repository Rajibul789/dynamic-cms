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

const NOT_IMPLEMENTED = (): never => {
  throw new AdapterError(
    "ServerAdapter: method not yet implemented (Part 3).",
    "NOT_IMPLEMENTED",
    501
  );
};

async function apiFetch<T>(path: string, options?: RequestInit): Promise<T> {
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
    throw new AdapterError(
      `Server returned non-JSON from ${path}`,
      "PARSE_ERROR",
      res.status
    );
  }

  return data as T;
}

export class ServerAdapter implements BackendAdapter {
  // ── AUTH ────────────────────────────────────────────────────────────────────

  async login(email: string, password: string): Promise<AuthResult> {
    const data = await apiFetch<{
      ok: boolean;
      data?: AuthResult;
      error?: string;
      code?: string;
      lockedUntil?: number;
    }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });

    if (!data.ok) {
      if (data.code === "ACCOUNT_LOCKED" && data.lockedUntil) {
        throw new LockoutError(data.lockedUntil);
      }
      if (data.code === "AUTH_ERROR") {
        throw new AuthError(data.error ?? "Invalid credentials.");
      }
      throw new AdapterError(
        data.error ?? "Login failed.",
        data.code ?? "UNKNOWN",
        500
      );
    }

    return data.data!;
  }

  async logout(): Promise<void> {
    await fetch("/api/auth/logout", {
      method: "POST",
      credentials: "include",
    }).catch(() => {}); // best-effort
  }

  async getSession(): Promise<AdminUser | null> {
    try {
      const data = await apiFetch<{
        ok: boolean;
        data?: { user: AdminUser };
      }>("/api/auth/me");
      return data.ok ? (data.data?.user ?? null) : null;
    } catch {
      return null;
    }
  }

  async refreshAccessToken(
    _refreshToken: string
  ): Promise<{ accessToken: string; sessionExpiresAt: number } | null> {
    // __refresh cookie is sent automatically by the browser (same-origin, scoped path).
    // We don't need to pass the token explicitly.
    try {
      const data = await apiFetch<{
        ok: boolean;
        data?: { accessToken: string; sessionExpiresAt: number };
      }>("/api/auth/refresh", { method: "POST" });
      return data.ok ? (data.data ?? null) : null;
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
