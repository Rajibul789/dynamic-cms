import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { v4 as uuidv4 } from "uuid";
import { signAccessToken, signRefreshToken } from "@/lib/auth/jwt";
import { loginRateLimiter, getLockoutMs } from "@/lib/auth/rate-limiter";
import { hashToken } from "@/lib/auth/token-hash";
import { LoginSchema } from "@/lib/validators/schemas";
import type { AdminUser, ApiResponse, AuthResult } from "@/types";

const IS_PROD = process.env.NODE_ENV === "production";
const ACCESS_MAX_AGE = 15 * 60;             // 15 minutes in seconds
const REFRESH_MAX_AGE = 7 * 24 * 60 * 60;  // 7 days in seconds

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

  // FIX (Issue #4): Dynamic import — PrismaClient is ONLY instantiated when this
  // code path is actually reached (server mode + POST request). In Firebase mode
  // the early return above fires first, so the import never executes and
  // DATABASE_URL is never required.
  const { prisma } = await import("@/lib/prisma/client");

  // ── Parse + validate body ──────────────────────────────────────────────────
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json<ApiResponse<never>>(
      { ok: false, error: "Request body must be valid JSON.", code: "BAD_REQUEST" },
      { status: 400 }
    );
  }

  const parsed = LoginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json<ApiResponse<never>>(
      {
        ok: false,
        error: parsed.error.errors[0]?.message ?? "Validation failed.",
        code: "VALIDATION_ERROR",
      },
      { status: 422 }
    );
  }

  const { email, password } = parsed.data;

  // ── Rate limiting (per-email) ──────────────────────────────────────────────
  const rateLimitKey = `email:${email}`;

  try {
    await loginRateLimiter.consume(rateLimitKey);
  } catch (rlErr) {
    const lockMs = getLockoutMs(rlErr);
    const lockedUntil = Date.now() + lockMs;

    // Non-blocking — don't delay the response for an analytics write.
    prisma.loginAttempt
      .create({ data: { email, ipAddress: getIp(request), success: false } })
      .catch(() => {});

    return NextResponse.json<ApiResponse<never>>(
      {
        ok: false,
        error: `Too many failed attempts. Try again after ${new Date(
          lockedUntil
        ).toLocaleTimeString()}.`,
        code: "ACCOUNT_LOCKED",
        lockedUntil,
      },
      { status: 429 }
    );
  }

  // ── Look up admin ──────────────────────────────────────────────────────────
  const admin = await prisma.admin.findUnique({ where: { email } });

  if (!admin) {
    await recordFailedAttempt(prisma, email, request);
    // Return the same message as a wrong password to prevent email enumeration.
    return NextResponse.json<ApiResponse<never>>(
      { ok: false, error: "Invalid email or password.", code: "AUTH_ERROR" },
      { status: 401 }
    );
  }

  // ── Verify password ────────────────────────────────────────────────────────
  const passwordValid = await bcrypt.compare(password, admin.passwordHash);

  if (!passwordValid) {
    await recordFailedAttempt(prisma, email, request);
    return NextResponse.json<ApiResponse<never>>(
      { ok: false, error: "Invalid email or password.", code: "AUTH_ERROR" },
      { status: 401 }
    );
  }

  // ── Auth success — reset rate limiter ─────────────────────────────────────
  await loginRateLimiter.delete(rateLimitKey);

  // Record the successful attempt and update lastLogin (non-blocking).
  Promise.all([
    prisma.loginAttempt.create({
      data: { email, ipAddress: getIp(request), success: true },
    }),
    prisma.admin.update({
      where: { id: admin.id },
      data: { lastLogin: new Date() },
    }),
  ]).catch(() => {});

  // ── Issue tokens ───────────────────────────────────────────────────────────
  const tokenId = uuidv4();
  const [accessToken, refreshToken] = await Promise.all([
    signAccessToken({
      sub: admin.id,
      email: admin.email,
      name: admin.name,
      role: admin.role as AdminUser["role"],
    }),
    signRefreshToken(admin.id, tokenId),
  ]);

  // FIX (Issue #3): Store a SHA-256 hash of the refresh token, not a bcrypt hash.
  // bcrypt truncates input to 72 bytes. JWTs are always >200 bytes, so bcrypt
  // would silently hash only the first 72 bytes of every token — two different
  // tokens sharing a common 72-byte prefix would produce the same hash.
  // SHA-256 has no length limit and is appropriate for high-entropy token values.
  const tokenHash = await hashToken(refreshToken);

  await prisma.refreshToken.create({
    data: {
      id: tokenId,
      adminId: admin.id,
      tokenHash,
      expiresAt: new Date(Date.now() + REFRESH_MAX_AGE * 1000),
    },
  });

  // ── Build response ─────────────────────────────────────────────────────────
  const sessionExpiresAt = Date.now() + ACCESS_MAX_AGE * 1000;

  const adminUser: AdminUser = {
    id: admin.id,
    email: admin.email,
    name: admin.name,
    role: admin.role as AdminUser["role"],
    createdAt: admin.createdAt.toISOString(),
    lastLogin: new Date().toISOString(),
  };

  // FIX (Issue #5): Do NOT return the raw refresh token in the JSON body.
  // The refresh token is an HttpOnly cookie — its entire security benefit is
  // that JavaScript cannot read it (XSS protection). Returning it in the
  // response body would make it readable by any script on the page.
  // The ServerAdapter.refreshAccessToken() reads from the cookie, not Zustand
  // state, so storing it client-side provides zero benefit in server mode.
  const responseBody: ApiResponse<AuthResult> = {
    ok: true,
    data: {
      user: adminUser,
      accessToken,
      refreshToken: "", // HttpOnly cookie is the secure channel — not the body.
      sessionExpiresAt,
    },
  };

  const response = NextResponse.json(responseBody, { status: 200 });

  response.cookies.set("__session", accessToken, {
    httpOnly: true,
    secure: IS_PROD,
    sameSite: "lax",
    maxAge: ACCESS_MAX_AGE,
    path: "/",
  });

  // FIX (Issue #2): Cookie path changed from "/api/auth/refresh" to "/api/auth".
  // With path "/api/auth/refresh", the browser ONLY sends this cookie on requests
  // to /api/auth/refresh. The logout endpoint at /api/auth/logout would never
  // receive it, making token revocation on logout impossible.
  // With path "/api/auth", the cookie is sent to all routes under /api/auth/,
  // covering both the refresh and logout endpoints while remaining unexposed to
  // the rest of the application.
  response.cookies.set("__refresh", refreshToken, {
    httpOnly: true,
    secure: IS_PROD,
    sameSite: "lax",
    maxAge: REFRESH_MAX_AGE,
    path: "/api/auth",
  });

  return response;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function getIp(req: NextRequest): string {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown"
  );
}

async function recordFailedAttempt(
  // Prisma is passed in (already dynamically imported by the caller) rather than
  // re-imported here to avoid a second dynamic import on the same request.
  prisma: Awaited<ReturnType<typeof import("@/lib/prisma/client")>>["prisma"],
  email: string,
  req: NextRequest
): Promise<void> {
  await prisma.loginAttempt
    .create({ data: { email, ipAddress: getIp(req), success: false } })
    .catch(() => {});
}
