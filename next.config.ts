import type { NextConfig } from "next";
import { getSecurityHeaders } from "./lib/security-headers";

const isDev = process.env.NODE_ENV !== "production";

const nextConfig: NextConfig = {
  reactStrictMode: true,

  // Prevents Webpack from bundling native-addon packages
  serverExternalPackages: ["sharp", "firebase-admin", "bcryptjs"],

  // ── Security Headers ────────────────────────────────────────────────────────
  async headers() {
    const securityHeaders = getSecurityHeaders(isDev);

    return [
      // Apply to all routes
      {
        source: "/(.*)",
        headers: securityHeaders,
      },

      // Immutable cache for Next.js static assets (hashed filenames)
      {
        source: "/_next/static/(.*)",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },

      // Long cache for user-uploaded files (served from /public/uploads)
      {
        source: "/uploads/(.*)",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=2592000, stale-while-revalidate=86400",
          },
        ],
      },

      // CORS for public API reads (public pages + settings) — allow any origin
      // Admin API routes are protected by JWT + same-origin cookie; they must
      // NOT have an open CORS policy. The middleware enforces origin checking.
      {
        source: "/api/pages",
        headers: [
          { key: "Access-Control-Allow-Origin", value: "*" },
          { key: "Access-Control-Allow-Methods", value: "GET, OPTIONS" },
        ],
      },
      {
        source: "/api/settings",
        headers: [
          { key: "Access-Control-Allow-Origin", value: "*" },
          { key: "Access-Control-Allow-Methods", value: "GET, OPTIONS" },
        ],
      },
    ];
  },

  // ── Image Optimisation ─────────────────────────────────────────────────────
  images: {
    remotePatterns: [
      // Firebase Storage
      {
        protocol: "https",
        hostname: "firebasestorage.googleapis.com",
        pathname: "/**",
      },
      // Local dev uploads
      {
        protocol: "http",
        hostname: "localhost",
        port: "3000",
        pathname: "/uploads/**",
      },
    ],
    formats: ["image/webp", "image/avif"],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
    minimumCacheTTL: 60,
  },

  // ── Redirects ──────────────────────────────────────────────────────────────
  async redirects() {
    return [
      // Redirect bare domain to /home
      {
        source: "/",
        destination: "/home",
        permanent: false, // 307 — allows this to change without hurting SEO
      },
    ];
  },

  // ── Webpack ────────────────────────────────────────────────────────────────
  webpack(config) {
    // Suppress punycode deprecation from firebase-admin dependency tree
    config.ignoreWarnings = [
      { module: /node_modules\/punycode/ },
    ];
    return config;
  },
};

export default nextConfig;
