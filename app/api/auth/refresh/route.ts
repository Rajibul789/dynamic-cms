import { NextRequest, NextResponse } from "next/server";
import { v4 as uuidv4 } from "uuid";
import { verifyRefreshToken, signAccessToken, signRefreshToken } from "@/lib/auth/jwt";
import { hashToken, verifyTokenHash } from "@/lib/auth/token-hash";
import { prisma } from "@/lib/prisma/client";
import type { AdminUser, ApiResponse } from "@/types";

const IS_PROD = process.env.NODE_ENV === "production";
const ACCESS_MAX_AGE = 15 * 60;
const REFRESH_MAX_AGE = 7 * 24 * 60 * 60;

type RefreshResponseData = {
  accessToken: string;
  sessionExpiresAt: number;
};

export async function POST(request: NextRequest): Promise<NextResponse> {
  if (process.env.NEXT_PUBLIC_BACKEND_MODE !== "server") {
    return NextResponse.json<ApiResponse<never>>(
      {
        ok: false,
        error: "This endpoint is only available in server mode.",
        code: "MODE_MISMATCH",
      },
      { status: 400 }
    );
  }

  // ── Read refresh token from cookie ─────────────────────────────────────────
  // FIX (Issue #2): The cookie path was changed to "/api/auth" in the login
  // route, so this endpoint (at /api/auth/refresh) will correctly receive it.
  const rawRefreshToken = request.cookies.get("__refresh")?.value;

  if (!rawRefreshToken) {
    return clearAndReturn401("No refresh token present.");
  }

  // ── Verify JWT signature ───────────────────────────────────────────────────
  const refreshPayload = await verifyRefreshToken(rawRefreshToken);

  if (!refreshPayload) {
    return clearAndReturn401("Refresh token is invalid or expired.");
  }

  // ── DB lookup by jti (O(1) — indexed primary key lookup) ──────────────────
  const tokenRecord = await prisma.refreshToken.findUnique({
    where: { id: refreshPayload.jti },
    include: { admin: true },
  });

  if (
    !tokenRecord ||
    tokenRecord.revokedAt !== null ||
    tokenRecord.expiresAt < new Date()
  ) {
    return clearAndReturn401("Refresh token has been revoked or has expired.");
  }

  // ── Verify the raw token against its stored hash ───────────────────────────
  // FIX (Issue #3): The original code used bcrypt.compare() here. bcrypt
  // silently truncates input to 72 bytes, so two different JWTs that share the
  // same first 72-character prefix would both pass this check. This is a
  // security vulnerability that allows token substitution.
  //
  // SHA-256 (via verifyTokenHash) has no length limit and provides correct
  // breach-detection behaviour: if the DB is leaked, the raw refresh tokens
  // remain unknown. The JWT signature check above already authenticates the
  // token cryptographically; this hash check is an additional defence against
  // token substitution if an attacker somehow learns a valid jti value.
  const hashValid = await verifyTokenHash(rawRefreshToken, tokenRecord.tokenHash);

  if (!hashValid) {
    // Possible token substitution attack — revoke the record immediately and
    // force a fresh login.
    await prisma.refreshToken.update({
      where: { id: tokenRecord.id },
      data: { revokedAt: new Date() },
    });
    return clearAndReturn401("Refresh token hash mismatch — token revoked.");
  }

  const admin = tokenRecord.admin;

  // ── Rotate tokens: revoke old, issue new ──────────────────────────────────
  await prisma.refreshToken.update({
    where: { id: tokenRecord.id },
    data: { revokedAt: new Date() },
  });

  const newTokenId = uuidv4();
  const [newAccessToken, newRefreshToken] = await Promise.all([
    signAccessToken({
      sub: admin.id,
      email: admin.email,
      name: admin.name,
      role: admin.role as AdminUser["role"],
    }),
    signRefreshToken(admin.id, newTokenId),
  ]);

  // FIX (Issue #3): SHA-256 hash, not bcrypt.
  const newTokenHash = await hashToken(newRefreshToken);

  await prisma.refreshToken.create({
    data: {
      id: newTokenId,
      adminId: admin.id,
      tokenHash: newTokenHash,
      expiresAt: new Date(Date.now() + REFRESH_MAX_AGE * 1000),
    },
  });

  // Update lastLogin non-blocking.
  prisma.admin
    .update({ where: { id: admin.id }, data: { lastLogin: new Date() } })
    .catch(() => {});

  // ── Set new cookies and respond ───────────────────────────────────────────
  const sessionExpiresAt = Date.now() + ACCESS_MAX_AGE * 1000;

  const responseBody: ApiResponse<RefreshResponseData> = {
    ok: true,
    data: { accessToken: newAccessToken, sessionExpiresAt },
  };

  const response = NextResponse.json(responseBody, { status: 200 });

  response.cookies.set("__session", newAccessToken, {
    httpOnly: true,
    secure: IS_PROD,
    sameSite: "lax",
    maxAge: ACCESS_MAX_AGE,
    path: "/",
  });

  // FIX (Issue #2): Path changed from "/api/auth/refresh" to "/api/auth".
  response.cookies.set("__refresh", newRefreshToken, {
    httpOnly: true,
    secure: IS_PROD,
    sameSite: "lax",
    maxAge: REFRESH_MAX_AGE,
    path: "/api/auth",
  });

  return response;
}

// ── Helper ────────────────────────────────────────────────────────────────────

function clearAndReturn401(message: string): NextResponse {
  const response = NextResponse.json<ApiResponse<never>>(
    { ok: false, error: message, code: "AUTH_ERROR" },
    { status: 401 }
  );
  response.cookies.set("__session", "", { maxAge: 0, path: "/" });
  // FIX (Issue #2): Path must match the path used when setting the cookie,
  // otherwise Set-Cookie with maxAge:0 targets a different cookie entry and
  // the old cookie persists in the browser.
  response.cookies.set("__refresh", "", { maxAge: 0, path: "/api/auth" });
  return response;
}
