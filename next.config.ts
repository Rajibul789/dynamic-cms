import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,

  // Stable API in Next.js 14.1+ (was experimental.serverComponentsExternalPackages).
  // Prevents Webpack from trying to bundle native-addon packages that must run in Node.
  serverExternalPackages: ["sharp", "firebase-admin", "bcryptjs"],

  images: {
    remotePatterns: [
      // Firebase Storage
      {
        protocol: "https",
        hostname: "firebasestorage.googleapis.com",
        pathname: "/**",
      },
      // Local dev server-mode uploads served from /public/uploads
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
  },

  // Suppress noisy punycode deprecation originating from firebase-admin's dependency tree.
  webpack(config) {
    config.ignoreWarnings = [
      { module: /node_modules\/punycode/ },
    ];
    return config;
  },
};

export default nextConfig;
