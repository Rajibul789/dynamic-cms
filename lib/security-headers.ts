/**
 * Builds the Content-Security-Policy header value.
 *
 * Philosophy:
 *  - Be as strict as possible while actually working in production.
 *  - 'unsafe-inline' for scripts is required by Next.js 14 App Router's
 *    inline hydration scripts. Removing it requires nonce-based CSP
 *    (see the upgrade note at the bottom of this file).
 *  - 'unsafe-inline' for styles is required because Tailwind CSS and
 *    Next.js both inject inline <style> blocks.
 *  - 'unsafe-eval' is NOT included — it is only needed in development
 *    (React DevTools). next.config.ts strips it in production.
 */
export function buildCsp(isDev: boolean): string {
  const directives: Record<string, string[]> = {
    "default-src": ["'self'"],

    "script-src": [
      "'self'",
      "'unsafe-inline'", // Required by Next.js App Router hydration scripts
      ...(isDev ? ["'unsafe-eval'"] : []), // React DevTools — dev only
      // Firebase Auth popup/redirect flows
      "https://apis.google.com",
      "https://www.gstatic.com",
    ],

    "style-src": [
      "'self'",
      "'unsafe-inline'", // Required by Tailwind + Next.js inline styles
      "https://fonts.googleapis.com",
    ],

    "font-src": [
      "'self'",
      "https://fonts.gstatic.com",
      "data:",
    ],

    "img-src": [
      "'self'",
      "data:",
      "blob:",
      // Firebase Storage public CDN
      "https://firebasestorage.googleapis.com",
      "https://*.googleusercontent.com",
      // Allow any HTTPS image source for user-provided media URLs in pages
      "https:",
    ],

    "connect-src": [
      "'self'",
      // Firebase Firestore (REST + WebSocket)
      "https://*.googleapis.com",
      "https://*.firebase.com",
      "https://*.firebaseio.com",
      "wss://*.firebaseio.com",
      // Firebase Auth token endpoint
      "https://identitytoolkit.googleapis.com",
      "https://securetoken.googleapis.com",
      // Firebase Storage
      "https://firebasestorage.googleapis.com",
      ...(isDev ? ["ws://localhost:*", "http://localhost:*"] : []),
    ],

    "frame-src": [
      // Firebase Auth popup domain
      "https://*.firebaseapp.com",
    ],

    "frame-ancestors": ["'none'"],  // Equivalent to X-Frame-Options: DENY
    "object-src":      ["'none'"],
    "base-uri":        ["'self'"],
    "form-action":     ["'self'"],

    "upgrade-insecure-requests": isDev ? [] : [""],
  };

  return Object.entries(directives)
    .filter(([, values]) => values.length > 0)
    .map(([key, values]) =>
      values[0] === "" ? key : `${key} ${values.join(" ")}`
    )
    .join("; ");
}

/**
 * Returns the full array of security headers for next.config.ts headers().
 * Strict-Transport-Security is only applied in production (HTTPS required).
 */
export function getSecurityHeaders(isDev: boolean) {
  return [
    // Prevent MIME-type sniffing — always on
    { key: "X-Content-Type-Options", value: "nosniff" },

    // Deny all framing — defence against clickjacking
    // Also enforced via CSP frame-ancestors above
    { key: "X-Frame-Options", value: "DENY" },

    // Enable browser DNS prefetching for performance while maintaining security
    { key: "X-DNS-Prefetch-Control", value: "on" },

    // Limit referrer information sent to third parties
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },

    // Disable browser features that this CMS doesn't use
    {
      key: "Permissions-Policy",
      value: [
        "camera=()",
        "microphone=()",
        "geolocation=()",
        "interest-cohort=()", // Disable FLoC
        "payment=()",
        "usb=()",
      ].join(", "),
    },

    // HSTS — production only (HTTPS required)
    ...(isDev
      ? []
      : [
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains; preload",
          },
        ]),

    // Content Security Policy
    {
      key: "Content-Security-Policy",
      value: buildCsp(isDev),
    },
  ];
}

/*
 * ── Upgrading to Nonce-Based CSP (removes 'unsafe-inline') ──────────────────
 *
 * To eliminate 'unsafe-inline' from script-src, implement a nonce:
 *
 * 1. In middleware.ts: generate a nonce with crypto.randomUUID() and store
 *    it in a request header (x-nonce) and a response header.
 *
 * 2. In app/layout.tsx: read the nonce from headers() and pass it to
 *    Next.js via the `nonce` prop on the root layout.
 *
 * 3. Replace 'unsafe-inline' in script-src with 'nonce-{nonce}'.
 *
 * 4. Every <Script> and <script> element must carry the nonce attribute.
 *
 * See: https://nextjs.org/docs/app/building-your-application/configuring/
 *      content-security-policy
 */
