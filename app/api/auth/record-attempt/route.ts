import { NextRequest, NextResponse } from "next/server";
import { loginRateLimiter, getLockoutMs } from "@/lib/auth/rate-limiter";

export async function POST(request: NextRequest): Promise<NextResponse> {
  if (process.env.NEXT_PUBLIC_BACKEND_MODE !== "firebase") {
    return NextResponse.json({ ok: true }, { status: 200 }); // no-op in server mode
  }

  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const key = `ip:${ip}`;

  try {
    await loginRateLimiter.consume(key);
    return NextResponse.json({ ok: true, locked: false }, { status: 200 });
  } catch (rlErr) {
    const lockMs = getLockoutMs(rlErr);
    const lockedUntil = Date.now() + lockMs;
    return NextResponse.json(
      { ok: true, locked: true, lockedUntil },
      { status: 200 } // 200 so the client can read the body; it handles the UX
    );
  }
}
