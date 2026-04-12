import { RateLimiterMemory, RateLimiterRes } from "rate-limiter-flexible";

const MAX_ATTEMPTS = parseInt(process.env.LOGIN_MAX_ATTEMPTS ?? "5", 10);
const LOCKOUT_SECONDS =
  parseInt(process.env.LOGIN_LOCKOUT_MINUTES ?? "15", 10) * 60;

/**
 * Consume one point. Throws RateLimiterRes when the limit is exceeded.
 * Key convention:
 *   - Server mode:  `email:${email}` — per-account tracking
 *   - Firebase mode: `ip:${ip}`     — per-IP tracking (prevents email DoS)
 */
export const loginRateLimiter = new RateLimiterMemory({
  keyPrefix: "login",
  points: MAX_ATTEMPTS,
  duration: LOCKOUT_SECONDS,       // sliding window in seconds
  blockDuration: LOCKOUT_SECONDS,  // block for the full lockout period after exhaustion
});

/**
 * Extracts the ms-before-unlock from a RateLimiterRes catch value.
 * Always call this in the catch block to compute `lockedUntil`.
 */
export function getLockoutMs(caughtValue: unknown): number {
  if (
    caughtValue instanceof RateLimiterRes &&
    typeof caughtValue.msBeforeNextReset === "number"
  ) {
    return caughtValue.msBeforeNextReset;
  }
  // Conservative fallback — full lockout duration
  return LOCKOUT_SECONDS * 1000;
}

export { MAX_ATTEMPTS, LOCKOUT_SECONDS };
