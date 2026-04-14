import type {
  AdminUser,
  AuditAction,
  AuthResult,
  ContentItem,
  DashboardStats,
  Unsubscribe,
  UploadResult,
} from "@/types";
import {
  type BackendAdapter,
  AdapterError,
  AuthError,
  LockoutError,
  NotFoundError,
  ConflictError,
  ValidationError,
} from "./types";

// ── Internal fetch helper ─────────────────────────────────────────────────────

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

  let body: unknown;
  try {
    body = await res.json();
  } catch {
    throw new AdapterError(
      `Non-JSON response from ${path} (${res.status})`,
      "PARSE_ERROR",
      res.status
    );
  }

  const data = body as {
    ok: boolean;
    data?: T;
    error?: string;
    code?: string;
    lockedUntil?: number;
    serverUpdatedAt?: string;
    modifiedBy?: string;
  };

  if (!data.ok) {
    if (data.code === "ACCOUNT_LOCKED" && data.lockedUntil) {
      throw new LockoutError(data.lockedUntil);
    }
    if (data.code === "AUTH_ERROR") {
      throw new AuthError(data.error ?? "Unauthorized.");
    }
    if (data.code === "NOT_FOUND") {
      throw new NotFoundError(path, "");
    }
    if (data.code === "EDIT_CONFLICT" && data.serverUpdatedAt) {
      throw new ConflictError(
        data.serverUpdatedAt,
        data.modifiedBy ?? "another user"
      );
    }
    if (
      data.code === "VALIDATION_ERROR" ||
      data.code === "DUPLICATE" ||
      data.code === "RESTORE_EXPIRED"
    ) {
      throw new ValidationError(data.error ?? "Validation failed.");
    }
    throw new AdapterError(
      data.error ?? "Request failed.",
      data.code ?? "UNKNOWN",
      res.status
    );
  }

  return data.data as T;
}

// ── Adapter ───────────────────────────────────────────────────────────────────

export class ServerAdapter implements BackendAdapter {

  // ── AUTH ────────────────────────────────────────────────────────────────────

  async login(email: string, password: string): Promise<AuthResult> {
    return apiFetch<AuthResult>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
  }

  async logout(): Promise<void> {
    await fetch("/api/auth/logout", {
      method: "POST",
      credentials: "include",
    }).catch(() => {});
  }

  async getSession(): Promise<AdminUser | null> {
    // FIX (Issue #4): /api/auth/me returns { user: AdminUser; sessionExpiresAt: number }.
    // apiFetch extracts data.data, which is that full object — NOT the AdminUser directly.
    // The original code used apiFetch<AdminUser>(...) and returned the result directly,
    // so callers received { user: {...}, sessionExpiresAt: ... } typed as AdminUser.
    // Every property access (result.email, result.role, etc.) returned undefined,
    // causing the auth store to never correctly populate in server mode.
    try {
      const result = await apiFetch<{
        user: AdminUser;
        sessionExpiresAt: number;
      }>("/api/auth/me");
      return result.user ?? null;
    } catch {
      return null;
    }
  }

  async refreshAccessToken(
    _token: string
  ): Promise<{ accessToken: string; sessionExpiresAt: number } | null> {
    // The __refresh HttpOnly cookie is sent automatically by the browser.
    // The _token parameter is ignored in server mode (token is in the cookie).
    try {
      return await apiFetch<{ accessToken: string; sessionExpiresAt: number }>(
        "/api/auth/refresh",
        { method: "POST" }
      );
    } catch {
      return null;
    }
  }

  // ── CONTENT CRUD ─────────────────────────────────────────────────────────────

  async getAll(collectionName: string): Promise<ContentItem[]> {
    return apiFetch<ContentItem[]>(`/api/${collectionName}`);
  }

  async getById(collectionName: string, id: string): Promise<ContentItem> {
    return apiFetch<ContentItem>(`/api/${collectionName}/${id}`);
  }

  async create(
    collectionName: string,
    data: Partial<ContentItem>,
    _adminId: string
  ): Promise<ContentItem> {
    return apiFetch<ContentItem>(`/api/${collectionName}`, {
      method: "POST",
      body: JSON.stringify(data),
    });
  }

  async update(
    collectionName: string,
    id: string,
    data: Partial<ContentItem>,
    _adminId: string,
    clientUpdatedAt?: string
  ): Promise<ContentItem> {
    return apiFetch<ContentItem>(`/api/${collectionName}/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ ...data, clientUpdatedAt }),
    });
  }

  async softDelete(
    collectionName: string,
    id: string,
    _adminId: string
  ): Promise<void> {
    await apiFetch<null>(`/api/${collectionName}/${id}`, { method: "DELETE" });
  }

  async restore(
    collectionName: string,
    id: string,
    _adminId: string
  ): Promise<ContentItem> {
    return apiFetch<ContentItem>(`/api/${collectionName}/${id}/restore`, {
      method: "POST",
    });
  }

  // ── SETTINGS ─────────────────────────────────────────────────────────────────

  async getSettings(): Promise<ContentItem> {
    return apiFetch<ContentItem>("/api/settings");
  }

  async updateSettings(
    data: Partial<ContentItem>,
    _adminId: string
  ): Promise<ContentItem> {
    return apiFetch<ContentItem>("/api/settings", {
      method: "PATCH",
      body: JSON.stringify(data),
    });
  }

  // ── MEDIA ─────────────────────────────────────────────────────────────────────

  async uploadFile(
    file: File,
    _path: string,
    _adminId: string
  ): Promise<UploadResult> {
    const formData = new FormData();
    formData.append("file", file);

    // Do NOT set Content-Type — the browser must set it with the correct
    // multipart boundary. Setting it manually omits the boundary and breaks parsing.
    const res = await fetch("/api/media", {
      method: "POST",
      credentials: "include",
      body: formData,
    });

    const body = (await res.json()) as {
      ok: boolean;
      data?: UploadResult;
      error?: string;
      code?: string;
    };

    if (!body.ok) {
      throw new AdapterError(
        body.error ?? "Upload failed.",
        body.code ?? "UPLOAD_ERROR",
        res.status
      );
    }

    return body.data!;
  }

  async deleteFile(
    _storagePath: string,
    mediaId: string,
    _adminId: string
  ): Promise<void> {
    await apiFetch<null>(`/api/media/${mediaId}`, { method: "DELETE" });
  }

  // ── AUDIT ─────────────────────────────────────────────────────────────────────

  async writeAuditLog(
    _adminId: string,
    _action: AuditAction,
    _collection: string,
    _documentId: string,
    _before: Record<string, unknown> | null,
    _after: Record<string, unknown> | null
  ): Promise<void> {
    // In server mode, audit logs are written server-side inside each API route handler.
    // This client-side method is intentionally a no-op — audit data never leaves the server.
  }

  // ── DASHBOARD ─────────────────────────────────────────────────────────────────

  async getDashboardStats(): Promise<DashboardStats> {
    return apiFetch<DashboardStats>("/api/dashboard");
  }

  // ── POLLING (server-mode real-time substitute) ────────────────────────────────

  subscribe(
    collectionName: string,
    callback: (data: ContentItem[]) => void
  ): Unsubscribe {
    // Immediate initial fetch
    this.getAll(collectionName).then(callback).catch(() => {});

    // Poll every 30 seconds
    const intervalId = setInterval(async () => {
      try {
        const data = await this.getAll(collectionName);
        callback(data);
      } catch {
        // Non-fatal — keep polling
      }
    }, 30_000);

    return () => clearInterval(intervalId);
  }
}
