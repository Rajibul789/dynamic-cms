import { NextRequest, NextResponse } from "next/server";
import { verifyAccessToken } from "@/lib/auth/jwt";

// ── Route classification ───────────────────────────────────────────────────────

/** Admin paths that require an authenticated session. */
const ADMIN_PATH_PREFIXES = [
  "/dashboard",
  "/pages",
  "/media",
  "/settings",
];

/** Paths that are always public — no authentication check. */
const PUBLIC_PATH_PREFIXES = [
  "/auth/",
  "/api/auth/",
  "/_next/",
  "/favicon",
  "/home",
];

function isAdminPath(pathname: string): boolean {
  return ADMIN_PATH_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

function isPublicPath(pathname: string): boolean {
  if (pathname === "/") return true;
  return PUBLIC_PATH_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

// ── Middleware ─────────────────────────────────────────────────────────────────

export async function middleware(request: NextRequest): Promise<NextResponse> {
  const { pathname } = request.nextUrl;

  // Always pass through public paths and static assets.
  if (isPublicPath(pathname)) {
    return NextResponse.next();
  }

  // Only gate admin paths — let the public dynamic [slug] routes through.
  if (!isAdminPath(pathname)) {
    return NextResponse.next();
  }

  // ── Verify session JWT ───────────────────────────────────────────────────
  const sessionToken = request.cookies.get("__session")?.value;

  if (!sessionToken) {
    return redirectToLogin(request, "no_session");
  }

  const payload = await verifyAccessToken(sessionToken);

  if (!payload) {
    // Token is malformed or expired — clear the stale cookie and redirect.
    const response = redirectToLogin(request, "session_expired");
    response.cookies.set("__session", "", { maxAge: 0, path: "/" });
    return response;
  }

  // ── Role-based access control ─────────────────────────────────────────────
  // Currently all admin paths require at minimum the "editor" role.
  // Add superadmin-only paths here as needed in future parts.
  if (payload.role !== "superadmin" && payload.role !== "editor") {
    return redirectToLogin(request, "insufficient_role");
  }

  // ── Inject identity headers for downstream Server Components ─────────────
  // API routes already verify via getAuthenticatedAdmin(); these headers are
  // for Server Components that need the admin identity without a DB call.
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-admin-id", payload.sub);
  requestHeaders.set("x-admin-email", payload.email);
  requestHeaders.set("x-admin-role", payload.role);

  return NextResponse.next({ request: { headers: requestHeaders } });
}

function redirectToLogin(
  request: NextRequest,
  reason: string
): NextResponse {
  const loginUrl = new URL("/auth/login", request.url);
  loginUrl.searchParams.set("redirect", request.nextUrl.pathname);
  loginUrl.searchParams.set("reason", reason);
  return NextResponse.redirect(loginUrl);
}

// ── Matcher ───────────────────────────────────────────────────────────────────
// Explicitly lists protected routes so the middleware doesn't run on every
// request (avoids overhead for the public site and static files).

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/pages/:path*",
    "/media/:path*",
    "/settings/:path*",
  ],
};
