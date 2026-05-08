/** @type {import('next').NextConfig} */
const nextConfig = {

  // ── External packages (server-only) ───────────────────────────────────────
  // Moved out of experimental — this is the correct top-level key in Next.js 14.1+.
  // Prevents these Node.js-only packages from being bundled into the client
  // or Edge runtime, which would cause "Module not found" build errors.
  serverExternalPackages: [
    'bcrypt',
    'sharp',
    'multer',
    'firebase-admin',
    '@prisma/client',
    'prisma',
  ],

  // ── Experimental ──────────────────────────────────────────────────────────
  experimental: {
    // Reduces bundle size by only importing the specific functions used
    // from large packages instead of the entire library.
    // Before: import { doc } from 'firebase/firestore' → whole Firestore bundle
    // After:  only the `doc` function is included
    //
    // Note: 'firebase/storage' removed from this list — it is aliased to false
    // in the webpack config below, so optimizing it here is redundant and could
    // cause a conflict.
    optimizePackageImports: [
      'firebase/app',
      'firebase/auth',
      'firebase/firestore',
      'react-hook-form',
      '@hookform/resolvers',
      'zod',
      'zustand',
      '@dnd-kit/core',
      '@dnd-kit/sortable',
      '@dnd-kit/utilities',
      'lucide-react',
    ],
  },

  // ── Image optimization ─────────────────────────────────────────────────────
  images: {
    formats: ['image/avif', 'image/webp'],
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'res.cloudinary.com',
        pathname: `/${process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME}/**`,
      },
    ],
    // Avoid generating too many size variants — just what the UI uses
    deviceSizes: [640, 750, 1080, 1200],
    imageSizes:  [16, 32, 48, 64, 128, 256],
  },

  // ── Security headers ───────────────────────────────────────────────────────
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff'                          },
          { key: 'X-Frame-Options',         value: 'SAMEORIGIN'                      },
          { key: 'X-XSS-Protection',        value: '1; mode=block'                  },
          { key: 'Referrer-Policy',         value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy',      value: 'camera=(), microphone=(), geolocation=(self)' },
        ],
      },
      {
        // Aggressive cache for static assets
        source: '/(_next/static|favicon)(.*)',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' },
        ],
      },
    ];
  },

  // ── Webpack optimizations ──────────────────────────────────────────────────
  webpack(config, { isServer }) {
    // Alias unused Firebase client-side services to false so they are excluded
    // from the browser bundle entirely. Only applied to the client build —
    // the server build must not alias these in case any SSR code references them.
    if (!isServer) {
      config.resolve.alias = {
        ...config.resolve.alias,
        // Using Cloudinary instead of Firebase Storage
        'firebase/storage':        false,
        // Analytics not used
        'firebase/analytics':      false,
        // Using Firestore — not Realtime Database
        'firebase/database':       false,
        // Remote Config not used
        'firebase/remote-config':  false,
        // Performance Monitoring not used
        'firebase/performance':    false,
      };
    }
    return config;
  },

  // ── Compiler options ───────────────────────────────────────────────────────
  compiler: {
    // Strip all console calls in production except error and warn.
    // console.debug and console.log in login forms are removed automatically.
    removeConsole: process.env.NODE_ENV === 'production'
      ? { exclude: ['error', 'warn'] }
      : false,
  },
};

module.exports = nextConfig;