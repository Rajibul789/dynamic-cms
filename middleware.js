import { NextResponse } from 'next/server';

// ─── Module-level maintenance cache (30s TTL) ─────────────────────────────────

const maintenanceCache = {
  mode:      false,
  message:   '',
  expiresAt: 0,
};

const MAINTENANCE_CACHE_TTL_MS = 30_000;

async function getMaintenanceStatus(origin) {
  const now = Date.now();
  if (now < maintenanceCache.expiresAt) {
    return { mode: maintenanceCache.mode, message: maintenanceCache.message };
  }

  try {
    const res = await fetch(`${origin}/api/system/status`, {
      headers: { 'x-internal-check': '1' },
    });
    if (res.ok) {
      const data = await res.json();
      maintenanceCache.mode      = data.maintenanceMode    ?? false;
      maintenanceCache.message   = data.maintenanceMessage ?? '';
      maintenanceCache.expiresAt = now + MAINTENANCE_CACHE_TTL_MS;
      return { mode: maintenanceCache.mode, message: maintenanceCache.message };
    }
  } catch {
    // Fail open — never block traffic if status check fails
  }

  return { mode: maintenanceCache.mode, message: maintenanceCache.message };
}

// ─── Route classification ─────────────────────────────────────────────────────

const ADMIN_PREFIXES = [
  '/dashboard',
  '/pages',
  '/media',
  '/settings',
  '/categories',
  '/users',
  '/workers-admin',
  '/bookings',
  '/admin-job-requests', // Admin view of all job requests
];

const CUSTOMER_PREFIXES = [
  '/customer-dashboard',
  '/customer-bookings',
  '/job-requests',      // Customer job request board ← FIXED
  '/jobs',
];

const WORKER_PREFIXES = [
  '/worker-dashboard',
  '/worker-profile',
  '/job-board',         // Worker job board ← FIXED (was /worker/job-board)
];

const MAINTENANCE_BYPASS_PREFIXES = [
  '/_next',
  '/favicon',
  '/maintenance',
  '/api/system',
  '/api/auth',
  '/admin/login',
  '/auth/forgot-password',
  ...ADMIN_PREFIXES,
];

const ROLE_HOME = {
  superadmin: '/dashboard',
  editor:     '/dashboard',
  admin:      '/dashboard',
  customer:   '/customer-dashboard',
  worker:     '/worker-dashboard',
};

// ─── Middleware ───────────────────────────────────────────────────────────────

export async function middleware(req) {
  const { pathname } = req.nextUrl;
  const mode         = process.env.NEXT_PUBLIC_BACKEND_MODE;

  if (/\.[a-z0-9]+$/i.test(pathname)) return NextResponse.next();

  const shouldBypassMaintenance =
    MAINTENANCE_BYPASS_PREFIXES.some((p) => pathname.startsWith(p));

  if (!shouldBypassMaintenance) {
    const { mode: isMaintenance } = await getMaintenanceStatus(req.nextUrl.origin);

    if (isMaintenance) {
      if (pathname.startsWith('/api/')) {
        return NextResponse.json(
          { status: 'maintenance', message: 'App is under maintenance. Please try again later.' },
          { status: 503 },
        );
      }
      return NextResponse.redirect(new URL('/maintenance', req.url));
    }
  }

  const isAdminRoute    = ADMIN_PREFIXES.some((p)    => pathname.startsWith(p));
  const isCustomerRoute = CUSTOMER_PREFIXES.some((p) => pathname.startsWith(p));
  const isWorkerRoute   = WORKER_PREFIXES.some((p)   => pathname.startsWith(p));
  const isProtected     = isAdminRoute || isCustomerRoute || isWorkerRoute;

  if (!isProtected) return NextResponse.next();

  const loginUrl = new URL('/auth/login', req.url);
  loginUrl.searchParams.set('redirect', pathname);

  if (mode === 'firebase') {
    const sessionCookie = req.cookies.get('firebase_session')?.value;
    const userRole      = req.cookies.get('user_role')?.value;

    if (!sessionCookie || !userRole) {
      if (isAdminRoute)  return NextResponse.redirect(new URL('/admin/login', req.url));
      if (isWorkerRoute) return NextResponse.redirect(new URL('/worker/login', req.url));
      return NextResponse.redirect(loginUrl);
    }

    const isAdminRole    = ['admin', 'superadmin', 'editor'].includes(userRole);
    const isCustomerRole = userRole === 'customer';
    const isWorkerRole   = userRole === 'worker';

    if (isAdminRoute    && !isAdminRole)    return NextResponse.redirect(new URL(ROLE_HOME[userRole] ?? '/auth/login', req.url));
    if (isCustomerRoute && !isCustomerRole) return NextResponse.redirect(new URL(ROLE_HOME[userRole] ?? '/auth/login', req.url));
    if (isWorkerRoute   && !isWorkerRole)   return NextResponse.redirect(new URL(ROLE_HOME[userRole] ?? '/auth/login', req.url));

    return NextResponse.next();
  }

  if (mode === 'server') {
    const { verifyAccessToken } = await import('@/lib/auth/jwt');
    const accessToken = req.cookies.get('access_token')?.value;

    if (!accessToken) {
      if (req.cookies.has('refresh_token')) loginUrl.searchParams.set('refresh', '1');
      return NextResponse.redirect(loginUrl);
    }

    const payload = await verifyAccessToken(accessToken);
    if (!payload) {
      loginUrl.searchParams.set('refresh', '1');
      return NextResponse.redirect(loginUrl);
    }

    const role        = String(payload.role ?? 'customer').toLowerCase();
    const isAdminRole = ['admin', 'superadmin', 'editor'].includes(role);

    if (isAdminRoute    && !isAdminRole)       return NextResponse.redirect(new URL(ROLE_HOME[role] ?? '/auth/login', req.url));
    if (isCustomerRoute && role !== 'customer') return NextResponse.redirect(new URL(ROLE_HOME[role] ?? '/auth/login', req.url));
    if (isWorkerRoute   && role !== 'worker')   return NextResponse.redirect(new URL(ROLE_HOME[role] ?? '/auth/login', req.url));

    const forwarded = new Headers(req.headers);
    forwarded.set('x-user-uid',   String(payload.uid));
    forwarded.set('x-user-email', String(payload.email));
    forwarded.set('x-user-role',  String(payload.role));

    return NextResponse.next({ request: { headers: forwarded } });
  }

  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: [
    // Admin routes
    '/dashboard/:path*',
    '/pages/:path*',
    '/media/:path*',
    '/settings/:path*',
    '/categories/:path*',
    '/users/:path*',
    '/workers-admin/:path*',
    '/bookings/:path*',
    '/admin-job-requests/:path*',
    // Customer routes
    '/customer-dashboard/:path*',
    '/customer-bookings/:path*',
    '/job-requests/:path*',
    '/jobs/:path*',           // ← NEW
    '/service',               // ← NEW (public, but include for maintenance check)
    // Worker routes
    '/worker-dashboard/:path*',
    '/worker-profile/:path*',
    '/job-board/:path*',          // ← FIXED: was /worker/job-board/:path*
    // Public routes that need middleware
    '/api/:path*',
    '/home',
    '/services',
    '/auth/:path*',
    '/worker/login',
  ],
};