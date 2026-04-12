import { SignJWT, jwtVerify } from "jose";
import type { AdminRole, JwtAccessPayload, JwtRefreshPayload } from "@/types";

const encoder = new TextEncoder();

// ── Secret accessors ──────────────────────────────────────────────────────────
// Called lazily so a missing ENV produces a clear error at the point of use,
// not at module-import time (which would break the Firebase-mode build).

function getAccessSecret(): Uint8Array {
  const s = process.env.JWT_ACCESS_SECRET;
  if (!s) throw new Error("[jwt] JWT_ACCESS_SECRET is not set in environment.");
  return encoder.encode(s);
}

function getRefreshSecret(): Uint8Array {
  const s = process.env.JWT_REFRESH_SECRET;
  if (!s) throw new Error("[jwt] JWT_REFRESH_SECRET is not set in environment.");
  return encoder.encode(s);
}

// ── Sign ─────────────────────────────────────────────────────────────────────

export async function signAccessToken(payload: {
  sub: string;
  email: string;
  name: string;
  role: AdminRole;
}): Promise<string> {
  return new SignJWT({
    email: payload.email,
    name: payload.name,
    role: payload.role,
    type: "access" as const,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(payload.sub)
    .setIssuedAt()
    .setExpirationTime(process.env.JWT_ACCESS_EXPIRES_IN ?? "15m")
    .sign(getAccessSecret());
}

/**
 * @param adminId  The admin's database ID — stored as the JWT `sub` claim.
 * @param tokenId  The DB record ID for this refresh token — stored as JWT `jti`.
 *                 Enables O(1) revocation via a direct DB lookup without scanning.
 */
export async function signRefreshToken(
  adminId: string,
  tokenId: string
): Promise<string> {
  return new SignJWT({ type: "refresh" as const })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(adminId)
    .setJti(tokenId)
    .setIssuedAt()
    .setExpirationTime(process.env.JWT_REFRESH_EXPIRES_IN ?? "7d")
    .sign(getRefreshSecret());
}

// ── Verify ────────────────────────────────────────────────────────────────────

export async function verifyAccessToken(
  token: string
): Promise<JwtAccessPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getAccessSecret());
    if (payload["type"] !== "access") return null;
    if (!payload.sub || !payload.exp || !payload.iat) return null;

    return {
      sub: payload.sub,
      email: payload["email"] as string,
      name: payload["name"] as string,
      role: payload["role"] as AdminRole,
      type: "access",
      iat: payload.iat,
      exp: payload.exp,
    };
  } catch {
    return null;
  }
}

export async function verifyRefreshToken(
  token: string
): Promise<JwtRefreshPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getRefreshSecret());
    if (payload["type"] !== "refresh") return null;
    if (!payload.sub || !payload.jti || !payload.exp || !payload.iat) return null;

    return {
      sub: payload.sub,
      jti: payload.jti,
      type: "refresh",
      iat: payload.iat,
      exp: payload.exp,
    };
  } catch {
    return null;
  }
}

// ── Client-side utility ───────────────────────────────────────────────────────

/**
 * Decodes a JWT's `exp` claim WITHOUT verifying the signature.
 * Safe to call on the client to drive the session expiry countdown.
 * Never trust any other field from this result — signature verification is
 * server-only via verifyAccessToken / verifyRefreshToken above.
 *
 * FIX (Issue #1): The original implementation used Buffer.from(..., "base64url")
 * which is a Node.js-only API absent from the Edge runtime. middleware.ts imports
 * this file, causing a build-time "Buffer is not defined" crash in Edge mode.
 *
 * Fix: Use the global `atob()` function which is available in:
 *   - Node.js 16+  (added as a Web-compatible global in Node 16.0.0)
 *   - All modern browsers
 *   - Next.js Edge runtime
 * No polyfill or import is required when targeting Node 18+ (as this project does).
 */
export function decodeTokenExpiry(token: string): number | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3 || !parts[1]) return null;

    // Convert base64url encoding to standard base64:
    // 1. Replace URL-safe characters with standard base64 characters.
    // 2. Pad with "=" to make the length a multiple of 4.
    let b64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    while (b64.length % 4 !== 0) b64 += "=";

    // atob decodes a base64 string to a binary string.
    // JSON.parse then parses the UTF-8 payload.
    const jsonStr = atob(b64);
    const json = JSON.parse(jsonStr) as Record<string, unknown>;

    // `exp` is in seconds (Unix epoch) — convert to milliseconds for Date / setTimeout.
    return typeof json["exp"] === "number" ? json["exp"] * 1000 : null;
  } catch {
    return null;
  }
}
