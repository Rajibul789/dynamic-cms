import { NextRequest, NextResponse } from "next/server";
import { verifyAccessToken } from "@/lib/auth/jwt";

// ── Route classification ───────────────────────────────────────────────────────

const ADMIN_PATHS = [
  "/dashboard",
  "/pages",
  "/media",
  "/settings",
];

const ADMIN_API_PATHS = [
  "/api/pages",
  "/api/media",
  "/api/settings",
  "/api/dashboard",
  "/api/auth/logout",
  "/api/auth/refresh",
  "/api/auth/me",
];

// Public API paths that intentionally accept cross-origin GET requests
const PUBLIC_API_PATHS_READONLY = [
  // none currently — all /api/* mutations are admin-only
];

function isAdminUiPath(pathname: string): boolean {
  return ADMIN_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

function isAdminApiPath(pathname: string): boolean {
  return ADMIN_API_PATHS.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`)
  );
}

function isPublicPath(pathname: string): boolean {
  if (pathname === "/") return true;
  return ["/auth/", "/api/auth/login", "/api/auth/session",
          "/api/auth/record-attempt", "/api/auth/lockout-status",
          "/_next/", "/favicon", "/uploads/"].some(
    (p) => pathname.startsWith(p)
  );
}

// ── CORS origin check for admin API routes ─────────────────────────────────────

function isSameOrigin(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "";

  // Requests without an Origin header (e.g., server-to-server, curl) are
  // treated as same-origin since only browsers send Origin headers.
  if (!origin) return true;

  // In development, allow localhost on any port
  if (process.env.NODE_ENV !== "production") {
    try {
      const originUrl = new URL(origin);
      return (
        originUrl.hostname === "localhost" ||
        originUrl.hostname === "127.0.0.1" ||
        origin === appUrl
      );
    } catch {
      return false;
    }
  }

  return origin === appUrl;
}

// ── Middleware ─────────────────────────────────────────────────────────────────

export async function middleware(request: NextRequest): Promise<NextResponse> {
  const { pathname } = request.nextUrl;

  // ── Handle CORS preflight for admin API routes ──────────────────────────────
  if (request.method === "OPTIONS" && isAdminApiPath(pathname)) {
    const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "";
    return new NextResponse(null, {
      status: 204,
      headers: {
        "Access-Control-Allow-Origin": appUrl,
        "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type, Authorization",
        "Access-Control-Allow-Credentials": "true",
        "Access-Control-Max-Age": "86400",
      },
    });
  }

  // ── Enforce same-origin on admin API mutations ──────────────────────────────
  if (
    isAdminApiPath(pathname) &&
    ["POST", "PATCH", "PUT", "DELETE"].includes(request.method)
  ) {
    if (!isSameOrigin(request)) {
      return NextResponse.json(
        { ok: false, error: "Cross-origin requests are not permitted.", code: "CORS_DENIED" },
        { status: 403 }
      );
    }
  }

  // ── Always pass through public paths ───────────────────────────────────────
  if (isPublicPath(pathname)) {
    return NextResponse.next();
  }

  // ── Guard admin API paths with JWT ─────────────────────────────────────────
  if (isAdminApiPath(pathname)) {
    const sessionToken = request.cookies.get("__session")?.value;
    if (!sessionToken) {
      return NextResponse.json(
        { ok: false, error: "Unauthorized.", code: "AUTH_ERROR" },
        { status: 401 }
      );
    }
    const payload = await verifyAccessToken(sessionToken);
    if (!payload) {
      const res = NextResponse.json(
        { ok: false, error: "Session expired.", code: "AUTH_ERROR" },
        { status: 401 }
      );
      res.cookies.set("__session", "", { maxAge: 0, path: "/" });
      return res;
    }
    // Inject identity headers for downstream handlers
    const requestHeaders = new Headers(request.headers);
    requestHeaders.set("x-admin-id", payload.sub);
    requestHeaders.set("x-admin-email", payload.email);
    requestHeaders.set("x-admin-role", payload.role);
    return NextResponse.next({ request: { headers: requestHeaders } });
  }

  // ── Guard admin UI paths ───────────────────────────────────────────────────
  if (isAdminUiPath(pathname)) {
    const sessionToken = request.cookies.get("__session")?.value;
    if (!sessionToken) {
      return redirectToLogin(request, "no_session");
    }
    const payload = await verifyAccessToken(sessionToken);
    if (!payload) {
      const response = redirectToLogin(request, "session_expired");
      response.cookies.set("__session", "", { maxAge: 0, path: "/" });
      return response;
    }
    if (payload.role !== "superadmin" && payload.role !== "editor") {
      return redirectToLogin(request, "insufficient_role");
    }
    const requestHeaders = new Headers(request.headers);
    requestHeaders.set("x-admin-id", payload.sub);
    requestHeaders.set("x-admin-email", payload.email);
    requestHeaders.set("x-admin-role", payload.role);
    return NextResponse.next({ request: { headers: requestHeaders } });
  }

  return NextResponse.next();
}

function redirectToLogin(request: NextRequest, reason: string): NextResponse {
  const loginUrl = new URL("/auth/login", request.url);
  loginUrl.searchParams.set("redirect", request.nextUrl.pathname);
  loginUrl.searchParams.set("reason", reason);
  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/pages/:path*",
    "/media/:path*",
    "/settings/:path*",
    "/api/pages/:path*",
    "/api/media/:path*",
    "/api/settings/:path*",
    "/api/dashboard/:path*",
    "/api/auth/logout",
    "/api/auth/refresh",
    "/api/auth/me",
  ],
};
