import { NextRequest, NextResponse } from "next/server";
import {
  getAuthenticatedAdmin,
  hasRole,
  unauthorizedResponse,
  forbiddenResponse,
} from "@/lib/auth/middleware";
import type { AdminRole, ApiResponse, JwtAccessPayload } from "@/types";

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
 * Returns a 400 response if the active mode is not "server".
 * All /api/pages, /api/media, /api/settings routes use this guard so they
 * return a meaningful error when accidentally hit in Firebase mode.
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
