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
  // ── Auth ──────────────────────────────────────────────────────────────
  /**
   * Authenticates an admin by email + password.
   * Throws on invalid credentials or lockout.
   */
  login(email: string, password: string): Promise<AuthResult>;

  /**
   * Clears the server session / revokes Firebase ID token.
   */
  logout(): Promise<void>;

  /**
   * Returns the currently authenticated AdminUser, or null if no session.
   * In server mode reads the HttpOnly refresh token cookie.
   * In Firebase mode reads the cached Firebase currentUser.
   */
  getSession(): Promise<AdminUser | null>;

  /**
   * Server mode only: exchanges a valid refresh token for a new access token.
   * Firebase mode: re-issues Firebase ID token silently.
   * Returns null when refresh token is expired — caller must redirect to login.
   */
  refreshAccessToken(refreshToken: string): Promise<string | null>;

  // ── Content CRUD ──────────────────────────────────────────────────────

  /**
   * Fetches all non-deleted documents in a collection.
   * Filters deletedAt === null automatically.
   */
  getAll(collection: string): Promise<ContentItem[]>;

  /**
   * Fetches a single document by ID. Throws if not found or soft-deleted.
   */
  getById(collection: string, id: string): Promise<ContentItem>;

  /**
   * Creates a new document and writes an audit log entry.
   * Returns the created document including server-assigned id + timestamps.
   */
  create(
    collection: string,
    data: Partial<ContentItem>,
    adminId: string
  ): Promise<ContentItem>;

  /**
   * Updates an existing document and writes an audit log entry.
   * Accepts a clientUpdatedAt for optimistic-lock conflict detection.
   * Throws ConflictError when server's updatedAt is newer than clientUpdatedAt.
   */
  update(
    collection: string,
    id: string,
    data: Partial<ContentItem>,
    adminId: string,
    clientUpdatedAt?: string
  ): Promise<ContentItem>;

  /**
   * Soft-deletes a document by setting deletedAt = now().
   * Writes an audit log entry with action="delete".
   */
  softDelete(
    collection: string,
    id: string,
    adminId: string
  ): Promise<void>;

  /**
   * Restores a soft-deleted document by clearing deletedAt.
   * Throws if document was deleted more than 30 days ago.
   */
  restore(
    collection: string,
    id: string,
    adminId: string
  ): Promise<ContentItem>;

  // ── Settings ──────────────────────────────────────────────────────────

  /**
   * Returns the singleton settings document.
   * Creates it with safe defaults if it doesn't exist yet.
   */
  getSettings(): Promise<ContentItem>;

  /**
   * Upserts the singleton settings document.
   */
  updateSettings(
    data: Partial<ContentItem>,
    adminId: string
  ): Promise<ContentItem>;

  // ── Media ─────────────────────────────────────────────────────────────

  /**
   * Uploads a file and returns URL + metadata.
   * Server mode: writes to disk + runs Sharp optimisation for images.
   * Firebase mode: uploads to Firebase Storage.
   * Throws on MIME type mismatch or size violation.
   * If upload fails mid-stream, must NOT create a DB record.
   */
  uploadFile(
    file: File,
    path: string,
    adminId: string
  ): Promise<UploadResult>;

  /**
   * Deletes a file from storage by its storage path.
   * Also soft-deletes the corresponding Media document.
   */
  deleteFile(storagePath: string, mediaId: string, adminId: string): Promise<void>;

  // ── Audit ─────────────────────────────────────────────────────────────

  /**
   * Writes an audit log entry. Called internally by create/update/softDelete.
   * Exposed on the interface so the API proxy layer can also call it directly.
   */
  writeAuditLog(
    adminId: string,
    action: AuditAction,
    collection: string,
    documentId: string,
    before: Record<string, unknown> | null,
    after: Record<string, unknown> | null
  ): Promise<void>;

  // ── Dashboard ─────────────────────────────────────────────────────────

  /**
   * Returns aggregated stats: page counts, media count, last 5 audit entries.
   */
  getDashboardStats(): Promise<DashboardStats>;

  // ── Real-time / Polling ───────────────────────────────────────────────

  /**
   * Firebase mode: attaches an onSnapshot listener. Returns unsubscribe fn.
   * Server mode: sets up a polling interval (default 30s). Returns clearInterval fn.
   * The callback receives the full fresh dataset on every emission.
   */
  subscribe(
    collection: string,
    callback: (data: ContentItem[]) => void
  ): Unsubscribe;
}

// ── Error types thrown by adapters ──────────────────────────────────────────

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
  public serverUpdatedAt: string;
  public modifiedBy: string;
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
      `Too many failed attempts. Account locked until ${new Date(lockedUntil).toISOString()}`,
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
      `Backend mode changed from ${fromMode} to ${toMode}. Data migration may be required. Acknowledge in Settings before proceeding.`,
      "MIGRATION_WARNING",
      503
    );
    this.name = "MigrationWarningError";
  }
}
