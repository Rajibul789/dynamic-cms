/**
 * Hashes a token string with SHA-256 for secure storage.
 *
 * Why not bcrypt?
 * bcrypt silently truncates inputs beyond 72 bytes. JWTs are always >200 bytes.
 * Two different JWTs sharing the same first 72 bytes would have identical hashes.
 *
 * Why SHA-256 and not bcrypt for tokens?
 * Refresh tokens are already high-entropy random values (signed JWTs with a
 * 64-byte HMAC secret). bcrypt's purpose is to slow down brute-force attacks on
 * LOW-entropy secrets like passwords. For high-entropy tokens, SHA-256 provides
 * breach detection (DB leak doesn't expose the raw token) without the 72-byte
 * truncation hazard or artificial compute overhead.
 *
 * Web Crypto API is available globally in:
 * - Node.js 18+ (as globalThis.crypto)
 * - All modern browsers
 * - Next.js Edge runtime
 * No import required.
 */

export async function hashToken(rawToken: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(rawToken);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Constant-time comparison of a raw token against its stored SHA-256 hash.
 * Uses a manual constant-time loop to prevent timing-based attacks.
 */
export async function verifyTokenHash(
  rawToken: string,
  storedHash: string
): Promise<boolean> {
  const computedHash = await hashToken(rawToken);

  if (computedHash.length !== storedHash.length) return false;

  // Constant-time comparison — prevent timing oracle attacks.
  let mismatch = 0;
  for (let i = 0; i < computedHash.length; i++) {
    mismatch |= computedHash.charCodeAt(i) ^ storedHash.charCodeAt(i);
  }
  return mismatch === 0;
}
