import { NextRequest, NextResponse } from "next/server";
import {
  getAuthenticatedAdmin,
  hasRole,
  unauthorizedResponse,
  forbiddenResponse,
} from "@/lib/auth/middleware";
import DOMPurify from "isomorphic-dompurify";
import { v4 as uuidv4 } from "uuid";
import type { AdminRole, ApiResponse, JwtAccessPayload, Section } from "@/types";

// ── Auth guard ────────────────────────────────────────────────────────────────

type AuthResult =
  | { admin: JwtAccessPayload; error: null }
  | { admin: null; error: NextResponse };

export async function requireAuth(
  request: NextRequest,
  role: AdminRole = "editor"
): Promise<AuthResult> {
  const admin = await getAuthenticatedAdmin(request);
  if (!admin) return { admin: null, error: unauthorizedResponse() };
  if (!hasRole(admin, role)) return { admin: null, error: forbiddenResponse() };
  return { admin, error: null };
}

// ── Response factories ────────────────────────────────────────────────────────

export function ok<T>(data: T, status = 200): NextResponse<ApiResponse<T>> {
  return NextResponse.json({ ok: true as const, data }, { status });
}

export function fail(
  message: string,
  code: string,
  status: number
): NextResponse<ApiResponse<never>> {
  return NextResponse.json(
    { ok: false as const, error: message, code },
    { status }
  );
}

// ── Mode guard ────────────────────────────────────────────────────────────────

export function requireServerMode(): NextResponse | null {
  if (process.env.NEXT_PUBLIC_BACKEND_MODE !== "server") {
    return fail(
      "This endpoint is only available in server mode.",
      "MODE_MISMATCH",
      400
    );
  }
  return null;
}

// ── Prisma error parser ───────────────────────────────────────────────────────

export function parsePrismaError(error: unknown): {
  message: string;
  code: string;
  status: number;
} {
  const e = error as { code?: string; meta?: { target?: string[] } };
  if (e.code === "P2002") {
    const field = e.meta?.target?.[0] ?? "field";
    return {
      message: `A record with this ${field} already exists.`,
      code: "DUPLICATE",
      status: 409,
    };
  }
  if (e.code === "P2025") {
    return { message: "Record not found.", code: "NOT_FOUND", status: 404 };
  }
  return {
    message: "An unexpected database error occurred.",
    code: "DB_ERROR",
    status: 500,
  };
}

// ── Section sanitizer ─────────────────────────────────────────────────────────

/**
 * Metadata returned when a custom HTML section contained dangerous content.
 */
export interface XssAttemptDetail {
  sectionIndex: number;
  /** First 500 characters of the original HTML before sanitization. */
  truncatedOriginal: string;
}

/**
 * The result of sanitizing a sections array.
 * `xssDetected` is true when at least one custom section contained script
 * tags, inline event handlers, or javascript: URIs that DOMPurify stripped.
 */
export interface SanitizeResult {
  sections: Section[];
  xssDetected: boolean;
  xssDetails: XssAttemptDetail[];
}

/**
 * Detects common XSS patterns BEFORE sanitization.
 * This is intentionally broad: we want to catch anything DOMPurify would strip,
 * so we can write an audit log entry before the dangerous content disappears.
 */
const XSS_PATTERN =
  /<script[\s\S]*?>[\s\S]*?<\/script>|on\w+\s*=\s*(?:["']|[^\s>])|javascript\s*:/gi;

const SANITIZE_OPTIONS: Parameters<typeof DOMPurify.sanitize>[1] = {
  ALLOWED_TAGS: [
    "p", "br", "strong", "em", "u", "s",
    "h1", "h2", "h3", "h4", "h5", "h6",
    "ul", "ol", "li",
    "a", "img",
    "table", "thead", "tbody", "tfoot", "tr", "th", "td",
    "blockquote", "code", "pre",
    "hr", "div", "span", "figure", "figcaption",
  ],
  ALLOWED_ATTR: [
    "href", "src", "alt", "class", "id", "style",
    "target", "rel", "width", "height",
    "colspan", "rowspan", "scope",
  ],
  FORCE_BODY: true,
};

/**
 * FIX (Issue #2):
 *
 * Original code returned `Section[]` and silently discarded any information
 * about what was stripped. The original prompt requires:
 *   "Custom HTML section contains a script tag → DOMPurify strips it;
 *    log the attempt to audit_logs."
 *
 * This function now returns SanitizeResult. Callers that detect xssDetected=true
 * must call writeAuditLog() with action="xss_attempt". This keeps sanitization
 * logic pure while giving callers the information they need to write the audit entry
 * with the correct adminId (which sanitizeSections cannot know on its own).
 */
export function sanitizeSections(sections: Section[]): SanitizeResult {
  const xssDetails: XssAttemptDetail[] = [];

  const sanitized = sections.map((section, index) => {
    if (section.type !== "custom") return section;

    // Test for dangerous patterns BEFORE sanitizing.
    // Reset lastIndex after test() because the regex has the /g flag.
    XSS_PATTERN.lastIndex = 0;
    const hadDangerousContent = XSS_PATTERN.test(section.html);
    XSS_PATTERN.lastIndex = 0;

    if (hadDangerousContent) {
      xssDetails.push({
        sectionIndex: index,
        truncatedOriginal: section.html.slice(0, 500),
      });
    }

    return {
      ...section,
      html: DOMPurify.sanitize(section.html, SANITIZE_OPTIONS),
    };
  });

  return {
    sections: sanitized,
    xssDetected: xssDetails.length > 0,
    xssDetails,
  };
}

// ── Audit log writer ──────────────────────────────────────────────────────────

/**
 * Writes an entry to audit_logs. Non-fatal — a failure must never break the
 * calling operation.
 *
 * Uses dynamic Prisma import so this module is safe to evaluate in Firebase
 * mode (where DATABASE_URL may be empty).
 */
export async function writeAuditLog(params: {
  adminId: string;
  action: string;
  collection: string;
  documentId: string;
  before: unknown;
  after: unknown;
}): Promise<void> {
  try {
    const { prisma } = await import("@/lib/prisma/client");
    await prisma.auditLog.create({
      data: {
        id: uuidv4(),
        adminId: params.adminId,
        action: params.action as import("@prisma/client").AuditAction,
        collection: params.collection,
        documentId: params.documentId,
        beforeJson: params.before ? (params.before as object) : undefined,
        afterJson: params.after ? (params.after as object) : undefined,
      },
    });
  } catch {
    // Non-fatal: a failed audit log must never break the main operation.
  }
}
