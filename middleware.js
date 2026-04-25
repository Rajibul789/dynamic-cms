import { NextResponse } from 'next/server';
import { verifyAccessToken } from '@/lib/auth/jwt';

/**
 * URL prefixes that require authentication.
 * These match the actual URL paths produced by the (admin) route group
 * (route group names never appear in URLs).
 */
const PROTECTED = ['/dashboard', '/pages', '/media', '/settings', '/categories'];

/**
 * URL prefixes that are always public — even if they happen to share
 * a prefix character with a protected path.
 */
const ALWAYS_PUBLIC = ['/auth', '/api', '/_next', '/favicon.ico'];

export async function middleware(req) {
  const { pathname } = req.nextUrl;
  const mode         = process.env.NEXT_PUBLIC_BACKEND_MODE;

  // 1. Pass through public paths without any token check
  if (ALWAYS_PUBLIC.some((p) => pathname.startsWith(p))) {
    return NextResponse.next();
  }

  // 2. Only gate protected admin paths
  const isProtected = PROTECTED.some((p) => pathname.startsWith(p));
  if (!isProtected) return NextResponse.next();

  const loginUrl = new URL('/auth/login', req.url);
  loginUrl.searchParams.set('redirect', pathname);

  // ── Firebase mode ─────────────────────────────────────────────────────────
  // firebase_session is a non-httpOnly presence cookie set by the Firebase
  // adapter client-side. Middleware uses it only for routing — not as a
  // security proof. The real auth gate is Firebase Auth in the client.
  if (mode === 'firebase') {
    const session = req.cookies.get('firebase_session');
    if (!session?.value) return NextResponse.redirect(loginUrl);
    return NextResponse.next();
  }

  // ── Server mode ───────────────────────────────────────────────────────────
  if (mode === 'server') {
    const accessToken = req.cookies.get('access_token')?.value;

    if (!accessToken) {
      // Hint the login page if a refresh token exists — it can trigger
      // a silent refresh via the auth store on mount
      if (req.cookies.has('refresh_token')) {
        loginUrl.searchParams.set('refresh', '1');
      }
      return NextResponse.redirect(loginUrl);
    }

    const payload = await verifyAccessToken(accessToken);
    if (!payload) {
      // Token present but invalid/expired — let the login page handle refresh
      loginUrl.searchParams.set('refresh', '1');
      return NextResponse.redirect(loginUrl);
    }

    // Forward verified identity to server components via request headers.
    // Read these with headers() from 'next/headers' in server components.
    const forwarded = new Headers(req.headers);
    forwarded.set('x-user-uid',   String(payload.uid));
    forwarded.set('x-user-email', String(payload.email));
    forwarded.set('x-user-name',  String(payload.name));
    forwarded.set('x-user-role',  String(payload.role));

    return NextResponse.next({ request: { headers: forwarded } });
  }

  // Unknown mode — deny by default
  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: [
    '/dashboard/:path*',
    '/pages/:path*',
    '/media/:path*',
    '/settings/:path*',
    '/categories/:path*',
  ],
};

// In ADMIN_PREFIXES:
const ADMIN_PREFIXES = ['/dashboard', '/pages', '/media', '/settings', '/categories'];
