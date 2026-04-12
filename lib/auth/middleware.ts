import type { NextRequest } from "next/server";
import { verifyAccessToken } from "./jwt";
import type { AdminRole, JwtAccessPayload } from "@/types";

/**
 * Extracts and verifies the access token from an API request.
 * Precedence: Authorization: Bearer header → __session cookie.
 */
export async function getAuthenticatedAdmin(
  request: NextRequest
): Promise<JwtAccessPayload | null> {
  const authHeader = request.headers.get("authorization");
  if (authHeader?.startsWith("Bearer ")) {
    const token = authHeader.slice(7);
    const payload = await verifyAccessToken(token);
    if (payload) return payload;
  }

  const sessionCookie = request.cookies.get("__session")?.value;
  if (sessionCookie) {
    return verifyAccessToken(sessionCookie);
  }

  return null;
}

/** Returns true when the JWT payload satisfies the required role. */
export function hasRole(
  payload: JwtAccessPayload,
  requiredRole: AdminRole
): boolean {
  if (payload.role === "superadmin") return true;
  return payload.role === requiredRole;
}

export function unauthorizedResponse(message = "Unauthorized"): Response {
  return new Response(
    JSON.stringify({ ok: false, error: message, code: "AUTH_ERROR" }),
    { status: 401, headers: { "Content-Type": "application/json" } }
  );
}

export function forbiddenResponse(message = "Forbidden"): Response {
  return new Response(
    JSON.stringify({ ok: false, error: message, code: "FORBIDDEN" }),
    { status: 403, headers: { "Content-Type": "application/json" } }
  );
}
