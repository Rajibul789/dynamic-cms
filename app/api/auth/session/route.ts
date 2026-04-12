import { NextRequest, NextResponse } from "next/server";
import { getAdminAuth, getAdminFirestore, COLLECTIONS } from "@/lib/firebase/config";
import { signAccessToken } from "@/lib/auth/jwt";
import { loginRateLimiter, getLockoutMs } from "@/lib/auth/rate-limiter";
import type { AdminUser, ApiResponse } from "@/types";

const IS_PROD = process.env.NODE_ENV === "production";
const SESSION_MAX_AGE = 60 * 60; // 1 hour — matches Firebase ID token lifetime

type SessionResponseData = {
  user: AdminUser;
  accessToken: string;
  sessionExpiresAt: number;
};

export async function POST(request: NextRequest): Promise<NextResponse> {
  if (process.env.NEXT_PUBLIC_BACKEND_MODE !== "firebase") {
    return NextResponse.json<ApiResponse<never>>(
      {
        ok: false,
        error: "This endpoint is only available in firebase mode.",
        code: "MODE_MISMATCH",
      },
      { status: 400 }
    );
  }

  // ── Parse body ────────────────────────────────────────────────────────────
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json<ApiResponse<never>>(
      { ok: false, error: "Request body must be valid JSON.", code: "BAD_REQUEST" },
      { status: 400 }
    );
  }

  // FIX (Issue #7): Only destructure `idToken` — `email` was previously
  // destructured but never used (the email comes from the verified Firebase
  // token, not from the untrusted request body).
  const { idToken } = body as { idToken?: unknown };

  if (typeof idToken !== "string" || !idToken) {
    return NextResponse.json<ApiResponse<never>>(
      {
        ok: false,
        error: "idToken (string) is required.",
        code: "VALIDATION_ERROR",
      },
      { status: 422 }
    );
  }

  // ── IP-based rate limiting ─────────────────────────────────────────────────
  const ip = getIp(request);
  const rateLimitKey = `ip:${ip}`;

  try {
    await loginRateLimiter.consume(rateLimitKey);
  } catch (rlErr) {
    const lockMs = getLockoutMs(rlErr);
    const lockedUntil = Date.now() + lockMs;
    return NextResponse.json<ApiResponse<never>>(
      {
        ok: false,
        error: "Too many session requests from this IP.",
        code: "ACCOUNT_LOCKED",
        lockedUntil,
      },
      { status: 429 }
    );
  }

  // ── Verify Firebase ID token via Admin SDK ────────────────────────────────
  let decodedToken: import("firebase-admin/auth").DecodedIdToken;
  try {
    const adminAuth = await getAdminAuth();
    // checkRevoked: true ensures tokens revoked via revokeRefreshTokens() are
    // rejected immediately rather than being valid until their 1-hour expiry.
    decodedToken = await adminAuth.verifyIdToken(idToken, true);
  } catch {
    return NextResponse.json<ApiResponse<never>>(
      {
        ok: false,
        error: "Invalid or expired Firebase token.",
        code: "AUTH_ERROR",
      },
      { status: 401 }
    );
  }

  // ── Fetch the admin document from Firestore ───────────────────────────────
  const db = await getAdminFirestore();
  const adminQuery = await db
    .collection(COLLECTIONS.ADMINS)
    .where("email", "==", decodedToken.email)
    .limit(1)
    .get();

  if (adminQuery.empty) {
    return NextResponse.json<ApiResponse<never>>(
      {
        ok: false,
        error: "No admin account is associated with this email address.",
        code: "AUTH_ERROR",
      },
      { status: 401 }
    );
  }

  const adminDoc = adminQuery.docs[0]!;
  const adminData = adminDoc.data();

  // Update lastLogin asynchronously — don't block the response.
  adminDoc.ref
    .update({ lastLogin: new Date().toISOString() })
    .catch(() => {});

  // Reset the rate limiter counter on successful authentication.
  await loginRateLimiter.delete(rateLimitKey);

  // ── Issue our own session JWT ──────────────────────────────────────────────
  // We issue our own JWT (not Firebase's) so that Next.js middleware can verify
  // the session using `jose` (Edge-compatible) without needing the Firebase
  // Admin SDK in the Edge runtime.
  const adminUser: AdminUser = {
    id: adminDoc.id,
    email: adminData["email"] as string,
    name: adminData["name"] as string,
    role: adminData["role"] as AdminUser["role"],
    createdAt: adminData["createdAt"] as string,
    lastLogin: new Date().toISOString(),
  };

  const sessionToken = await signAccessToken({
    sub: adminUser.id,
    email: adminUser.email,
    name: adminUser.name,
    role: adminUser.role,
  });

  const sessionExpiresAt = Date.now() + SESSION_MAX_AGE * 1000;

  const responseBody: ApiResponse<SessionResponseData> = {
    ok: true,
    data: {
      user: adminUser,
      // Return the original Firebase ID token to the client so the Firebase
      // client SDK can use it for direct Firestore reads/writes.
      accessToken: idToken,
      sessionExpiresAt,
    },
  };

  const response = NextResponse.json(responseBody, { status: 200 });

  // Set our own session cookie (not the Firebase token — it's too large for a
  // cookie and contains unnecessary claims).
  response.cookies.set("__session", sessionToken, {
    httpOnly: true,
    secure: IS_PROD,
    sameSite: "lax",
    maxAge: SESSION_MAX_AGE,
    path: "/",
  });

  return response;
}

function getIp(req: NextRequest): string {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown"
  );
}
