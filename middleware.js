import { NextResponse }     from 'next/server';
import { verifyAccessToken } from '@/lib/auth/jwt';

// ─── Route classification ──────────────────────────────────────────────────

const ADMIN_PREFIXES = [
  '/dashboard', '/pages', '/media', '/settings',
  '/categories', '/users', '/workers-admin', '/bookings',
];

const CUSTOMER_PREFIXES = ['/customer-dashboard', '/customer-bookings'];
const WORKER_PREFIXES   = ['/worker-dashboard', '/worker-profile'];

// These paths are always public — never intercepted
const PUBLIC_PREFIXES = [
  '/auth',
  '/admin/login',
  '/worker/login',
  '/api',
  '/_next',
  '/favicon',
  '/home',
  '/services',
];

// Where each role lands after login (used for wrong-role redirects)
const ROLE_HOME = {
  superadmin: '/dashboard',
  editor:     '/dashboard',
  admin:      '/dashboard',
  customer:   '/customer-dashboard',
  worker:     '/worker-dashboard',
};

// ─── Middleware ────────────────────────────────────────────────────────────

export async function middleware(req) {
  const { pathname } = req.nextUrl;
  const mode         = process.env.NEXT_PUBLIC_BACKEND_MODE;

  // Always allow public paths and static assets
  if (PUBLIC_PREFIXES.some((p) => pathname.startsWith(p))) {
    return NextResponse.next();
  }
  // Allow any path that has a file extension (images, fonts, etc.)
  if (/\.[a-z0-9]+$/i.test(pathname)) {
    return NextResponse.next();
  }

  const isAdminRoute    = ADMIN_PREFIXES.some((p)    => pathname.startsWith(p));
  const isCustomerRoute = CUSTOMER_PREFIXES.some((p) => pathname.startsWith(p));
  const isWorkerRoute   = WORKER_PREFIXES.some((p)   => pathname.startsWith(p));
  const isProtected     = isAdminRoute || isCustomerRoute || isWorkerRoute;

  if (!isProtected) return NextResponse.next();

  // Build login URL with redirect param
  const loginUrl = new URL('/auth/login', req.url);
  loginUrl.searchParams.set('redirect', pathname);

  // ── Firebase mode ──────────────────────────────────────────────────────
  if (mode === 'firebase') {
    const sessionCookie = req.cookies.get('firebase_session')?.value;
    const userRole      = req.cookies.get('user_role')?.value;

    if (!sessionCookie || !userRole) {
      return NextResponse.redirect(loginUrl);
    }

    const isAdminRole    = ['admin', 'superadmin', 'editor'].includes(userRole);
    const isCustomerRole = userRole === 'customer';
    const isWorkerRole   = userRole === 'worker';

    // Wrong role → redirect to their own home
    if (isAdminRoute    && !isAdminRole) {
      return NextResponse.redirect(new URL(ROLE_HOME[userRole] ?? '/auth/login', req.url));
    }
    if (isCustomerRoute && !isCustomerRole) {
      return NextResponse.redirect(new URL(ROLE_HOME[userRole] ?? '/auth/login', req.url));
    }
    if (isWorkerRoute   && !isWorkerRole) {
      return NextResponse.redirect(new URL(ROLE_HOME[userRole] ?? '/auth/login', req.url));
    }

    return NextResponse.next();
  }

  // ── Server mode ────────────────────────────────────────────────────────
  if (mode === 'server') {
    const accessToken = req.cookies.get('access_token')?.value;

    if (!accessToken) {
      if (req.cookies.has('refresh_token')) {
        loginUrl.searchParams.set('refresh', '1');
      }
      return NextResponse.redirect(loginUrl);
    }

    const payload = await verifyAccessToken(accessToken);
    if (!payload) {
      loginUrl.searchParams.set('refresh', '1');
      return NextResponse.redirect(loginUrl);
    }

    const role        = String(payload.role ?? 'customer');
    const isAdminRole = ['admin', 'superadmin', 'editor'].includes(role);

    if (isAdminRoute    && !isAdminRole) {
      return NextResponse.redirect(new URL(ROLE_HOME[role] ?? '/auth/login', req.url));
    }
    if (isCustomerRoute && role !== 'customer') {
      return NextResponse.redirect(new URL(ROLE_HOME[role] ?? '/auth/login', req.url));
    }
    if (isWorkerRoute   && role !== 'worker') {
      return NextResponse.redirect(new URL(ROLE_HOME[role] ?? '/auth/login', req.url));
    }

    // Forward verified identity headers to server components
    const forwarded = new Headers(req.headers);
    forwarded.set('x-user-uid',   String(payload.uid));
    forwarded.set('x-user-email', String(payload.email));
    forwarded.set('x-user-name',  String(payload.name));
    forwarded.set('x-user-role',  String(payload.role));

    return NextResponse.next({ request: { headers: forwarded } });
  }

  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: [
    '/dashboard/:path*',
    '/pages/:path*',
    '/media/:path*',
    '/settings/:path*',
    '/categories/:path*',
    '/users/:path*',
    '/workers-admin/:path*',
    '/bookings/:path*',
    '/customer-dashboard/:path*',
    '/customer-bookings/:path*',
    '/worker-dashboard/:path*',
    '/worker-profile/:path*',
  ],
};