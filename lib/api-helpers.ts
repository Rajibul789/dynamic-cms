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

/**
 * Verifies the __session JWT on an API request.
 * Optionally enforces a minimum role.
 */
export async function requireAuth(
  request: NextRequest,
  role: AdminRole = "editor"
): Promise<AuthResult> {
  const admin = await getAuthenticatedAdmin(request);

  if (!admin) {
    return { admin: null, error: unauthorizedResponse() };
  }

  if (!hasRole(admin, role)) {
    return { admin: null, error: forbiddenResponse() };
  }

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

/**
 * Returns a 400 response when the active backend mode is not "server".
 * All /api/pages, /api/media, /api/settings, /api/dashboard routes call this
 * as their first statement so they short-circuit before any Prisma code runs.
 */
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
 * FIX (Issues #1 & #2): Moved here from app/api/pages/route.ts.
 * Exporting utilities from a Next.js route file is an antipattern — any file
 * that imports them also evaluates the route module, pulling in its top-level
 * Prisma import and crashing Firebase-mode builds.
 */
export function sanitizeSections(sections: Section[]): Section[] {
  return sections.map((s) => {
    if (s.type !== "custom") return s;
    return {
      ...s,
      html: DOMPurify.sanitize(s.html, {
        ALLOWED_TAGS: [
          "p", "br", "strong", "em", "u",
          "h1", "h2", "h3", "h4", "h5", "h6",
          "ul", "ol", "li", "a", "img",
          "table", "thead", "tbody", "tr", "th", "td",
          "blockquote", "code", "pre", "hr", "div", "span",
        ],
        ALLOWED_ATTR: ["href", "src", "alt", "class", "id", "style", "target", "rel"],
      }),
    };
  });
}

// ── Audit log writer ──────────────────────────────────────────────────────────

/**
 * FIX (Issues #1 & #2): Moved here from app/api/pages/route.ts.
 * Uses a dynamic import for Prisma so this function is safe to define at
 * module level — Prisma is only instantiated when the function is CALLED,
 * which only happens inside server-mode route handlers (after requireServerMode()).
 * Audit writes are non-fatal — a failure must never break the main operation.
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
    // Non-fatal: a failed audit log must never break the calling operation.
  }
}
