import { NextRequest, NextResponse } from "next/server";
import { verifyRefreshToken } from "@/lib/auth/jwt";

const IS_PROD = process.env.NODE_ENV === "production";

export async function POST(request: NextRequest): Promise<NextResponse> {
  const response = NextResponse.json({ ok: true, data: null }, { status: 200 });

  // ── Clear both auth cookies unconditionally ────────────────────────────────
  // Always clear cookies first — even if downstream revocation fails, the user
  // is effectively logged out from the browser's perspective.
  response.cookies.set("__session", "", {
    httpOnly: true,
    secure: IS_PROD,
    sameSite: "lax",
    maxAge: 0,
    path: "/",
  });

  // FIX (Issue #2): Path must be "/api/auth" — the same path used when the
  // cookie was originally set (in login and refresh routes).
  //
  // Original bug: path was "/api/auth/refresh". The browser only sends a cookie
  // to a request path that starts with the cookie's path attribute. A POST to
  // /api/auth/logout does NOT start with /api/auth/refresh, so the browser
  // would never include __refresh in the logout request, making
  // request.cookies.get("__refresh") always return undefined, and rendering
  // all server-side token revocation logic unreachable.
  //
  // Fix: use path "/api/auth" for the refresh cookie everywhere. The logout
  // endpoint at /api/auth/logout and the refresh endpoint at /api/auth/refresh
  // both start with /api/auth, so the browser correctly sends the cookie to both.
  response.cookies.set("__refresh", "", {
    httpOnly: true,
    secure: IS_PROD,
    sameSite: "lax",
    maxAge: 0,
    path: "/api/auth",
  });

  // ── Server mode: DB revocation via jti ───────────────────────────────────
  if (process.env.NEXT_PUBLIC_BACKEND_MODE === "server") {
    const rawRefreshToken = request.cookies.get("__refresh")?.value;

    if (rawRefreshToken) {
      try {
        const payload = await verifyRefreshToken(rawRefreshToken);
        if (payload?.jti) {
          // Dynamic import — avoids loading PrismaClient in Firebase mode.
          const { prisma } = await import("@/lib/prisma/client");
          await prisma.refreshToken.updateMany({
            where: { id: payload.jti, revokedAt: null },
            data: { revokedAt: new Date() },
          });
        }
      } catch {
        // Non-fatal — the cookie is already cleared above, so the user is
        // logged out regardless of whether the DB record is marked revoked.
      }
    }
  }

  // ── Firebase mode: revoke all Firebase refresh tokens for this user ───────
  if (process.env.NEXT_PUBLIC_BACKEND_MODE === "firebase") {
    const sessionToken = request.cookies.get("__session")?.value;
    if (sessionToken) {
      try {
        const { verifyAccessToken } = await import("@/lib/auth/jwt");
        const payload = await verifyAccessToken(sessionToken);
        if (payload?.sub) {
          const { getAdminAuth } = await import("@/lib/firebase/config");
          const adminAuth = await getAdminAuth();
          // Revokes all Firebase refresh tokens for this UID across all devices.
          await adminAuth.revokeRefreshTokens(payload.sub);
        }
      } catch {
        // Non-fatal.
      }
    }
  }

  return response;
}
