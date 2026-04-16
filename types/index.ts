// ─────────────────────────────────────────────
// Primitive / Utility Types
// ─────────────────────────────────────────────

export type Timestamp = string;
export type Unsubscribe = () => void;

// ─────────────────────────────────────────────
// Auth Types
// ─────────────────────────────────────────────

export type AdminRole = "superadmin" | "editor";

export interface AdminUser {
  id: string;
  email: string;
  name: string;
  role: AdminRole;
  createdAt: Timestamp;
  lastLogin: Timestamp | null;
}

export interface AuthResult {
  user: AdminUser;
  accessToken: string;
  refreshToken: string;
  sessionExpiresAt: number;
}

export interface LoginAttemptState {
  count: number;
  lastAttempt: number;
  lockedUntil: number | null;
}

// ─────────────────────────────────────────────
// Section Types
// ─────────────────────────────────────────────

export interface HeroSection {
  type: "hero";
  heading: string;
  subheading: string;
  backgroundImageUrl: string;
  ctaText: string;
  ctaLink: string;
}

export interface TextSection {
  type: "text";
  heading: string;
  body: string;
}

export interface GalleryImage {
  url: string;
  caption: string;
}

export interface GallerySection {
  type: "gallery";
  images: GalleryImage[];
}

export interface ContactSection {
  type: "contact";
  email: string;
  phone: string;
  address: string;
}

export interface CustomSection {
  type: "custom";
  html: string;
}

export type Section =
  | HeroSection
  | TextSection
  | GallerySection
  | ContactSection
  | CustomSection;

export type SectionType = Section["type"];

// ─────────────────────────────────────────────
// Content Types
// ─────────────────────────────────────────────

export interface Page {
  id: string;
  slug: string;
  title: string;
  metaDescription: string;
  sections: Section[];
  isPublished: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
  deletedAt: Timestamp | null;
}

export interface MediaItem {
  id: string;
  filename: string;
  url: string;
  storagePath: string;
  mimeType: string;
  sizeBytes: number;
  uploadedBy: string;
  createdAt: Timestamp;
  deletedAt: Timestamp | null;
}

export interface SocialLinks {
  facebook: string;
  twitter: string;
  instagram: string;
}

export interface SiteSettings {
  siteName: string;
  logoUrl: string;
  primaryColor: string;
  socialLinks: SocialLinks;
  contactEmail: string;
  footerText: string;
  updatedAt: Timestamp;
}

export type ContentItem = Page | MediaItem | SiteSettings | AuditLog;

// ─────────────────────────────────────────────
// Audit Log
// ─────────────────────────────────────────────

// FIX (Issue #4): Added "xss_attempt" so writeAuditLog() calls with this
// action compile correctly. Without it, Prisma throws a validation error
// at runtime because the DB enum value is unknown to the TypeScript layer.
export type AuditAction =
  | "create"
  | "update"
  | "delete"
  | "restore"
  | "publish"
  | "unpublish"
  | "xss_attempt";

export interface AuditLog {
  id: string;
  adminId: string;
  action: AuditAction;
  collection: string;
  documentId: string;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  timestamp: Timestamp;
}

// ─────────────────────────────────────────────
// Media Upload
// ─────────────────────────────────────────────

export interface UploadResult {
  url: string;
  storagePath: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
}

// ─────────────────────────────────────────────
// API Response Envelopes
// ─────────────────────────────────────────────

export interface ApiSuccess<T> {
  ok: true;
  data: T;
}

export interface ApiError {
  ok: false;
  error: string;
  code?: string;
  lockedUntil?: number;
}

export type ApiResponse<T> = ApiSuccess<T> | ApiError;

// ─────────────────────────────────────────────
// Edit Conflict / Migration
// ─────────────────────────────────────────────

export interface EditConflict {
  detectedAt: Timestamp;
  modifiedBy: string;
  serverUpdatedAt: Timestamp;
}

export interface MigrationStatus {
  fromMode: "firebase" | "server";
  toMode: "firebase" | "server";
  warningAcknowledged: boolean;
}

// ─────────────────────────────────────────────
// Dashboard Stats
// ─────────────────────────────────────────────

export interface DashboardStats {
  totalPages: number;
  publishedPages: number;
  mediaCount: number;
  recentActivity: AuditLog[];
}

// ─────────────────────────────────────────────
// JWT Payloads
// ─────────────────────────────────────────────

export interface JwtAccessPayload {
  sub: string;
  email: string;
  name: string;
  role: AdminRole;
  type: "access";
  iat: number;
  exp: number;
}

export interface JwtRefreshPayload {
  sub: string;
  jti: string;
  type: "refresh";
  iat: number;
  exp: number;
}

// ─────────────────────────────────────────────
// Zustand Store Shapes
// ─────────────────────────────────────────────

export interface AuthStoreState {
  user: AdminUser | null;
  accessToken: string | null;
  refreshToken: string | null;
  isLoading: boolean;
  isSessionExpiringSoon: boolean;
  sessionExpiresAt: number | null;
}

export interface ContentStoreState {
  pages: Page[];
  currentPage: Page | null;
  isLoading: boolean;
  conflict: EditConflict | null;
}

export interface SettingsStoreState {
  settings: SiteSettings | null;
  isLoading: boolean;
}
