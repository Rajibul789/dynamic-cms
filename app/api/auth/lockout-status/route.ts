import { NextRequest, NextResponse } from "next/server";
import { loginRateLimiter } from "@/lib/auth/rate-limiter";

export async function GET(request: NextRequest): Promise<NextResponse> {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const key = `ip:${ip}`;

  try {
    const res = await loginRateLimiter.get(key);
    if (!res || res.remainingPoints > 0) {
      return NextResponse.json({ locked: false, remainingAttempts: res?.remainingPoints ?? 5 });
    }
    const lockedUntil = Date.now() + (res.msBeforeNextReset ?? 0);
    return NextResponse.json({ locked: true, lockedUntil });
  } catch {
    // On any internal error, allow the attempt through
    return NextResponse.json({ locked: false, remainingAttempts: 5 });
  }
}
