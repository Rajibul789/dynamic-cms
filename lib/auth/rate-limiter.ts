import { RateLimiterMemory, RateLimiterRes } from "rate-limiter-flexible";

export const MAX_ATTEMPTS = parseInt(
  process.env.LOGIN_MAX_ATTEMPTS ?? "5",
  10
);
export const LOCKOUT_SECONDS =
  parseInt(process.env.LOGIN_LOCKOUT_MINUTES ?? "15", 10) * 60;

// ── In-memory limiter (Firebase mode + server mode development) ───────────────
//
// Firebase mode: Vercel runs each serverless function as a single-process
// invocation, so in-memory state is not shared across requests anyway.
// Firebase Auth also provides its own brute-force protection.
//
// Server mode development: single PM2 worker, in-memory is sufficient.

const _memoryLimiter = new RateLimiterMemory({
  keyPrefix: "login",
  points: MAX_ATTEMPTS,
  duration: LOCKOUT_SECONDS,
  blockDuration: LOCKOUT_SECONDS,
});

// ── DB-backed limiter (server mode + production) ──────────────────────────────
//
// PM2 cluster mode runs one Node.js process per CPU core. Each worker has its
// own heap, so RateLimiterMemory state is NOT shared between workers.
// A user could theoretically make MAX_ATTEMPTS × num_workers requests by
// always hitting a different worker — completely bypassing the lockout.
//
// FIX: In server mode production, use the LoginAttempt table (Prisma/MySQL) as
// the rate-limit store. All PM2 workers share the same MySQL instance, so the
// failure count is always accurate across processes.
//
// This requires zero new dependencies — LoginAttempt is already in the schema.
//
// Reset semantics: after a successful login, the login route inserts a
// LoginAttempt record with success=true. The counter query below only counts
// failures AFTER the most recent success, which is identical to calling
// memoryLimiter.delete() on success.

const USE_DB_LIMITER =
  process.env.NEXT_PUBLIC_BACKEND_MODE === "server" &&
  process.env.NODE_ENV === "production";

async function _dbConsume(email: string): Promise<void> {
  const { prisma } = await import("@/lib/prisma/client");
  const windowStart = new Date(Date.now() - LOCKOUT_SECONDS * 1000);

  // Find the most recent successful login — this acts as the natural reset point
  const lastSuccess = await prisma.loginAttempt.findFirst({
    where: { email, success: true },
    orderBy: { attemptedAt: "desc" },
  });

  // Count failures in the sliding window, but only after the last success.
  // This mirrors memoryLimiter.delete() semantics on successful login.
  const countAfter =
    lastSuccess && lastSuccess.attemptedAt > windowStart
      ? lastSuccess.attemptedAt
      : windowStart;

  const failCount = await prisma.loginAttempt.count({
    where: {
      email,
      success: false,
      attemptedAt: { gt: countAfter },
    },
  });

  if (failCount >= MAX_ATTEMPTS) {
    // Find the oldest failure in this run to calculate when the lockout expires
    const oldest = await prisma.loginAttempt.findFirst({
      where: {
        email,
        success: false,
        attemptedAt: { gt: countAfter },
      },
      orderBy: { attemptedAt: "asc" },
    });

    const expiryMs = oldest
      ? oldest.attemptedAt.getTime() + LOCKOUT_SECONDS * 1000
      : Date.now() + LOCKOUT_SECONDS * 1000;

    const msRemaining = Math.max(0, expiryMs - Date.now());

    // Throw RateLimiterRes so getLockoutMs() and all existing callers work
    // without modification — they all catch this specific type.
    throw new RateLimiterRes(0, msRemaining, failCount, null);
  }
}

async function _dbDelete(_email: string): Promise<void> {
  // Intentional no-op: reset is handled implicitly.
  // The login route inserts a success=true LoginAttempt record after a valid
  // login. The next _dbConsume() call finds that record and only counts failures
  // AFTER it — giving a fresh counter without needing to delete any rows.
  // Deleting rows would break the audit trail and is unnecessary.
}

async function _dbGet(
  email: string
): Promise<{ remainingPoints: number; msBeforeNextReset: number } | null> {
  const { prisma } = await import("@/lib/prisma/client");
  const windowStart = new Date(Date.now() - LOCKOUT_SECONDS * 1000);

  const lastSuccess = await prisma.loginAttempt.findFirst({
    where: { email, success: true },
    orderBy: { attemptedAt: "desc" },
  });

  const countAfter =
    lastSuccess && lastSuccess.attemptedAt > windowStart
      ? lastSuccess.attemptedAt
      : windowStart;

  const failCount = await prisma.loginAttempt.count({
    where: {
      email,
      success: false,
      attemptedAt: { gt: countAfter },
    },
  });

  if (failCount === 0) return null;

  return {
    remainingPoints: Math.max(0, MAX_ATTEMPTS - failCount),
    msBeforeNextReset: LOCKOUT_SECONDS * 1000,
  };
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function extractEmail(key: string): string {
  // Keys are either "email:user@example.com" or "ip:1.2.3.4"
  return key.replace(/^(?:email|ip):/, "");
}

// ── Unified export ────────────────────────────────────────────────────────────
//
// All callers (login route, session route, record-attempt route, lockout-status
// route) use loginRateLimiter.consume() / .delete() / .get() without knowing
// which implementation is active. The object shape is identical to the subset
// of RateLimiterMemory's interface used across the codebase.

export const loginRateLimiter = {
  async consume(key: string): Promise<void> {
    if (USE_DB_LIMITER) {
      await _dbConsume(extractEmail(key));
    } else {
      await _memoryLimiter.consume(key);
    }
  },

  async delete(key: string): Promise<void> {
    if (USE_DB_LIMITER) {
      await _dbDelete(extractEmail(key));
    } else {
      await _memoryLimiter.delete(key);
    }
  },

  async get(
    key: string
  ): Promise<{ remainingPoints: number; msBeforeNextReset: number } | null> {
    if (USE_DB_LIMITER) {
      return _dbGet(extractEmail(key));
    } else {
      return _memoryLimiter.get(key);
    }
  },
};

// ── Error utility ─────────────────────────────────────────────────────────────

/**
 * Extracts the lockout duration in milliseconds from a caught RateLimiterRes.
 * Works for both the memory and DB implementations since both throw RateLimiterRes.
 */
export function getLockoutMs(caughtValue: unknown): number {
  if (
    caughtValue instanceof RateLimiterRes &&
    typeof caughtValue.msBeforeNextReset === "number"
  ) {
    return caughtValue.msBeforeNextReset;
  }
  // Conservative fallback — full lockout if the error shape is unexpected
  return LOCKOUT_SECONDS * 1000;
}
