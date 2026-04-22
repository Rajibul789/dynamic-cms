/** @type {import('next').NextConfig} */

// Content Security Policy.
// Notes on intentional choices:
//
// script-src 'unsafe-inline':
//   Required by Next.js App Router for its own inline hydration scripts.
//   A nonce-based CSP would be stricter but requires custom server setup
//   outside the scope of this project. Remove 'unsafe-inline' only if you
//   configure a custom Next.js server with per-request nonce injection.
//
// script-src 'unsafe-eval':
//   Required in development by Next.js fast-refresh. Automatically absent
//   in production via the NODE_ENV guard below.
//
// style-src 'unsafe-inline':
//   Required by Tailwind CSS, which injects styles as inline <style> blocks
//   during both development and production builds.
//
// connect-src wss://*.firebaseio.com:
//   Required for Firestore onSnapshot real-time subscriptions in firebase mode.

const isDev = process.env.NODE_ENV !== 'production';

const CSP_DIRECTIVES = [
  "default-src 'self'",

  // Scripts
  isDev
    ? "script-src 'self' 'unsafe-inline' 'unsafe-eval'"
    : "script-src 'self' 'unsafe-inline'",

  // Styles — Tailwind requires unsafe-inline
  "style-src 'self' 'unsafe-inline'",

  // Images — allow self, data URIs, blobs, and Cloudinary
  "img-src 'self' data: blob: https://res.cloudinary.com",

  // Fonts
  "font-src 'self' data:",

  // Connections — Firebase, Firestore real-time (WSS), Cloudinary upload
  [
    "connect-src 'self'",
    'https://*.googleapis.com',
    'https://*.firebaseio.com',
    'wss://*.firebaseio.com',
    'https://api.cloudinary.com',
    'https://firestore.googleapis.com',
    'https://identitytoolkit.googleapis.com',
  ].join(' '),

  // Media (audio/video) — restrict to self
  "media-src 'self'",

  // Workers
  "worker-src 'self' blob:",

  // No plugins (Flash, Java, etc.)
  "object-src 'none'",

  // Prevent this site from being embedded in frames on other origins
  "frame-ancestors 'none'",

  // Allow form submissions only to same origin
  "form-action 'self'",
].join('; ');

const SECURITY_HEADERS = [
  // Force HTTPS for 2 years; include subdomains; submit to browser preload list
  {
    key:   'Strict-Transport-Security',
    value: 'max-age=63072000; includeSubDomains; preload',
  },
  // Prevent MIME-type sniffing
  {
    key:   'X-Content-Type-Options',
    value: 'nosniff',
  },
  // Prevent clickjacking — disallow embedding in iframes on other origins
  {
    key:   'X-Frame-Options',
    value: 'SAMEORIGIN',
  },
  // Limit referrer information sent to third-party origins
  {
    key:   'Referrer-Policy',
    value: 'strict-origin-when-cross-origin',
  },
  // Disable browser features not used by this app
  {
    key:   'Permissions-Policy',
    value: 'camera=(), microphone=(), geolocation=(), interest-cohort=()',
  },
  // Enable XSS auditor in older browsers (belt-and-suspenders; CSP is the real guard)
  {
    key:   'X-XSS-Protection',
    value: '1; mode=block',
  },
  // Content Security Policy
  {
    key:   'Content-Security-Policy',
    value: CSP_DIRECTIVES,
  },
];

const nextConfig = {
  // Allow Next.js <Image> to serve images from Cloudinary
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname:  'res.cloudinary.com',
        pathname:  '/headlinex/**',
      },
    ],
  },

  // Prevent bcrypt, sharp, and multer from being bundled for the browser.
  // These are Node.js-only and are used exclusively in API routes.
  experimental: {
    serverComponentsExternalPackages: ['bcrypt', 'sharp', 'multer', 'firebase-admin', '@prisma/client', 'prisma'],
  },

  // Apply security headers to all routes
  async headers() {
    return [
      {
        // Match all routes
        source:  '/:path*',
        headers: SECURITY_HEADERS,
      },
    ];
  },

  // Redirect bare / to /home (belt-and-suspenders alongside app/page.jsx)
  async redirects() {
    return [
      {
        source:      '/',
        destination: '/home',
        permanent:   false,
      },
    ];
  },
};

module.exports = nextConfig;