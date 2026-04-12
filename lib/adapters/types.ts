import type {
  AdminUser,
  AuthResult,
  ContentItem,
  Unsubscribe,
  UploadResult,
  DashboardStats,
  AuditAction,
} from "@/types";

export interface BackendAdapter {
  // ── Auth ───────────────────────────────────────────────────────────────────
  login(email: string, password: string): Promise<AuthResult>;
  logout(): Promise<void>;
  getSession(): Promise<AdminUser | null>;

  /**
   * Silently refreshes the session.
   * Server mode: reads __refresh HttpOnly cookie — refreshToken param ignored.
   * Firebase mode: calls getIdToken(true) then re-creates session cookie.
   * Returns null when the refresh itself is expired/revoked — caller must redirect to login.
   */
  refreshAccessToken(
    refreshToken: string
  ): Promise<{ accessToken: string; sessionExpiresAt: number } | null>;

  // ── Content CRUD ───────────────────────────────────────────────────────────
  getAll(collection: string): Promise<ContentItem[]>;
  getById(collection: string, id: string): Promise<ContentItem>;
  create(
    collection: string,
    data: Partial<ContentItem>,
    adminId: string
  ): Promise<ContentItem>;
  update(
    collection: string,
    id: string,
    data: Partial<ContentItem>,
    adminId: string,
    clientUpdatedAt?: string
  ): Promise<ContentItem>;
  softDelete(collection: string, id: string, adminId: string): Promise<void>;
  restore(collection: string, id: string, adminId: string): Promise<ContentItem>;

  // ── Settings ───────────────────────────────────────────────────────────────
  getSettings(): Promise<ContentItem>;
  updateSettings(data: Partial<ContentItem>, adminId: string): Promise<ContentItem>;

  // ── Media ──────────────────────────────────────────────────────────────────
  uploadFile(file: File, path: string, adminId: string): Promise<UploadResult>;
  deleteFile(storagePath: string, mediaId: string, adminId: string): Promise<void>;

  // ── Audit ──────────────────────────────────────────────────────────────────
  writeAuditLog(
    adminId: string,
    action: AuditAction,
    collection: string,
    documentId: string,
    before: Record<string, unknown> | null,
    after: Record<string, unknown> | null
  ): Promise<void>;

  // ── Dashboard ──────────────────────────────────────────────────────────────
  getDashboardStats(): Promise<DashboardStats>;

  // ── Real-time / Polling ────────────────────────────────────────────────────
  subscribe(
    collection: string,
    callback: (data: ContentItem[]) => void
  ): Unsubscribe;
}

// ── Typed errors ───────────────────────────────────────────────────────────────

export class AdapterError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly status: number = 500
  ) {
    super(message);
    this.name = "AdapterError";
  }
}

export class NotFoundError extends AdapterError {
  constructor(collection: string, id: string) {
    super(`Document ${id} not found in ${collection}`, "NOT_FOUND", 404);
    this.name = "NotFoundError";
  }
}

export class ConflictError extends AdapterError {
  public serverUpdatedAt: string;
  public modifiedBy: string;
  constructor(serverUpdatedAt: string, modifiedBy: string) {
    super(
      `Page was modified by another user at ${serverUpdatedAt}`,
      "EDIT_CONFLICT",
      409
    );
    this.name = "ConflictError";
    this.serverUpdatedAt = serverUpdatedAt;
    this.modifiedBy = modifiedBy;
  }
}

export class AuthError extends AdapterError {
  constructor(message: string) {
    super(message, "AUTH_ERROR", 401);
    this.name = "AuthError";
  }
}

export class LockoutError extends AdapterError {
  constructor(public readonly lockedUntil: number) {
    super(
      `Too many failed attempts. Try again after ${new Date(lockedUntil).toISOString()}`,
      "ACCOUNT_LOCKED",
      429
    );
    this.name = "LockoutError";
  }
}

export class ValidationError extends AdapterError {
  constructor(message: string) {
    super(message, "VALIDATION_ERROR", 422);
    this.name = "ValidationError";
  }
}

export class MigrationWarningError extends AdapterError {
  constructor(fromMode: string, toMode: string) {
    super(
      `Backend mode changed from ${fromMode} to ${toMode}. Data migration may be required.`,
      "MIGRATION_WARNING",
      503
    );
    this.name = "MigrationWarningError";
  }
}
