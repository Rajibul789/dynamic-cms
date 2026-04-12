import type {
  AdminUser,
  AuthResult,
  ContentItem,
  DashboardStats,
  Unsubscribe,
  UploadResult,
  AuditAction,
} from "@/types";
import {
  type BackendAdapter,
  AdapterError,
} from "./types";

const NOT_IMPLEMENTED = (): never => {
  throw new AdapterError(
    "FirebaseAdapter method not yet implemented. See Part 2/3.",
    "NOT_IMPLEMENTED",
    501
  );
};

export class FirebaseAdapter implements BackendAdapter {
  // ── Auth ────────────────────────────────────────────────────────────────────

  async login(_email: string, _password: string): Promise<AuthResult> {
    return NOT_IMPLEMENTED();
  }

  async logout(): Promise<void> {
    return NOT_IMPLEMENTED();
  }

  async getSession(): Promise<AdminUser | null> {
    return NOT_IMPLEMENTED();
  }

  async refreshAccessToken(_refreshToken: string): Promise<string | null> {
    return NOT_IMPLEMENTED();
  }

  // ── Content CRUD ─────────────────────────────────────────────────────────────

  async getAll(_collection: string): Promise<ContentItem[]> {
    return NOT_IMPLEMENTED();
  }

  async getById(_collection: string, _id: string): Promise<ContentItem> {
    return NOT_IMPLEMENTED();
  }

  async create(
    _collection: string,
    _data: Partial<ContentItem>,
    _adminId: string
  ): Promise<ContentItem> {
    return NOT_IMPLEMENTED();
  }

  async update(
    _collection: string,
    _id: string,
    _data: Partial<ContentItem>,
    _adminId: string,
    _clientUpdatedAt?: string
  ): Promise<ContentItem> {
    return NOT_IMPLEMENTED();
  }

  async softDelete(
    _collection: string,
    _id: string,
    _adminId: string
  ): Promise<void> {
    return NOT_IMPLEMENTED();
  }

  async restore(
    _collection: string,
    _id: string,
    _adminId: string
  ): Promise<ContentItem> {
    return NOT_IMPLEMENTED();
  }

  // ── Settings ─────────────────────────────────────────────────────────────────

  async getSettings(): Promise<ContentItem> {
    return NOT_IMPLEMENTED();
  }

  async updateSettings(
    _data: Partial<ContentItem>,
    _adminId: string
  ): Promise<ContentItem> {
    return NOT_IMPLEMENTED();
  }

  // ── Media ─────────────────────────────────────────────────────────────────────

  async uploadFile(
    _file: File,
    _path: string,
    _adminId: string
  ): Promise<UploadResult> {
    return NOT_IMPLEMENTED();
  }

  async deleteFile(
    _storagePath: string,
    _mediaId: string,
    _adminId: string
  ): Promise<void> {
    return NOT_IMPLEMENTED();
  }

  // ── Audit ─────────────────────────────────────────────────────────────────────

  async writeAuditLog(
    _adminId: string,
    _action: AuditAction,
    _collection: string,
    _documentId: string,
    _before: Record<string, unknown> | null,
    _after: Record<string, unknown> | null
  ): Promise<void> {
    return NOT_IMPLEMENTED();
  }

  // ── Dashboard ─────────────────────────────────────────────────────────────────

  async getDashboardStats(): Promise<DashboardStats> {
    return NOT_IMPLEMENTED();
  }

  // ── Real-time ─────────────────────────────────────────────────────────────────

  subscribe(
    _collection: string,
    _callback: (data: ContentItem[]) => void
  ): Unsubscribe {
    return NOT_IMPLEMENTED();
  }
}
