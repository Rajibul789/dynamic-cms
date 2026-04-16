/**
 * Run before deploying:
 *   npx tsx scripts/verify-env.ts
 *
 * Exits with code 1 if any required variable is missing or malformed.
 */

// Load .env.local in development
import { existsSync, readFileSync } from "fs";
import { resolve } from "path";

if (process.env.NODE_ENV !== "production") {
  const envPath = resolve(process.cwd(), ".env.local");
  if (existsSync(envPath)) {
    const lines = readFileSync(envPath, "utf-8").split("\n");
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const [key, ...rest] = trimmed.split("=");
      if (key && !process.env[key]) {
        process.env[key] = rest.join("=").replace(/^["']|["']$/g, "");
      }
    }
  }
}

type CheckResult = { ok: boolean; message: string };

function check(
  name: string,
  required: boolean,
  validator?: (val: string) => string | null
): CheckResult {
  const val = process.env[name];
  if (!val || val.trim() === "") {
    if (required) {
      return { ok: false, message: `  ✗ ${name}: MISSING (required)` };
    }
    return { ok: true, message: `  ○ ${name}: not set (optional)` };
  }
  if (validator) {
    const error = validator(val);
    if (error) {
      return { ok: false, message: `  ✗ ${name}: ${error}` };
    }
  }
  // Mask secrets in output
  const masked =
    name.includes("SECRET") ||
    name.includes("KEY") ||
    name.includes("PASSWORD") ||
    name.includes("HASH")
      ? `${val.slice(0, 4)}${"*".repeat(Math.min(val.length - 4, 20))}`
      : val.length > 60
      ? `${val.slice(0, 60)}…`
      : val;
  return { ok: true, message: `  ✓ ${name}: ${masked}` };
}

function isUrl(val: string): string | null {
  try {
    new URL(val);
    return null;
  } catch {
    return "not a valid URL";
  }
}

function isHex64(val: string): string | null {
  return /^[0-9a-f]{64,}$/i.test(val)
    ? null
    : "should be a 64+ character hex string (run: node -e \"console.log(require('crypto').randomBytes(64).toString('hex'))\")";
}

// ─────────────────────────────────────────────────────────────────────────────

const mode = process.env.NEXT_PUBLIC_BACKEND_MODE;
const errors: string[] = [];

console.log("\n🔍 Dynamic CMS — Environment Validation\n");
console.log(`Mode: ${mode ?? "(not set)"}\n`);

// ── Always required ────────────────────────────────────────────────────────

console.log("── Core ──────────────────────────────────────────");
const coreChecks = [
  check("NEXT_PUBLIC_BACKEND_MODE", true, (v) =>
    v === "firebase" || v === "server"
      ? null
      : 'must be "firebase" or "server"'
  ),
  check("NEXT_PUBLIC_APP_URL", true, isUrl),
];
coreChecks.forEach((r) => {
  console.log(r.message);
  if (!r.ok) errors.push(r.message);
});

// ── Firebase mode ────────────────────────────────────────────────────────

if (mode === "firebase" || !mode) {
  console.log("\n── Firebase Client SDK ───────────────────────────");
  const firebaseChecks = [
    check("NEXT_PUBLIC_FIREBASE_API_KEY", mode === "firebase"),
    check("NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN", mode === "firebase", isUrl),
    check("NEXT_PUBLIC_FIREBASE_PROJECT_ID", mode === "firebase"),
    check("NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET", mode === "firebase"),
    check("NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID", mode === "firebase"),
    check("NEXT_PUBLIC_FIREBASE_APP_ID", mode === "firebase"),
  ];
  firebaseChecks.forEach((r) => {
    console.log(r.message);
    if (!r.ok) errors.push(r.message);
  });

  console.log("\n── Firebase Admin SDK ────────────────────────────");
  const adminChecks = [
    check("FIREBASE_ADMIN_PROJECT_ID", mode === "firebase"),
    check("FIREBASE_ADMIN_CLIENT_EMAIL", mode === "firebase", (v) =>
      v.includes("@") ? null : "should be a service account email"
    ),
    check("FIREBASE_ADMIN_PRIVATE_KEY", mode === "firebase", (v) =>
      v.includes("BEGIN PRIVATE KEY")
        ? null
        : "should contain the full PEM private key"
    ),
  ];
  adminChecks.forEach((r) => {
    console.log(r.message);
    if (!r.ok) errors.push(r.message);
  });
}

// ── Server mode ────────────────────────────────────────────────────────────

if (mode === "server") {
  console.log("\n── MySQL / Prisma ────────────────────────────────");
  const dbChecks = [
    check("DATABASE_URL", true, (v) =>
      v.startsWith("mysql://") ? null : 'must start with "mysql://"'
    ),
  ];
  dbChecks.forEach((r) => {
    console.log(r.message);
    if (!r.ok) errors.push(r.message);
  });

  console.log("\n── JWT Secrets ───────────────────────────────────");
  const jwtChecks = [
    check("JWT_ACCESS_SECRET", true, isHex64),
    check("JWT_REFRESH_SECRET", true, isHex64),
    check("JWT_ACCESS_EXPIRES_IN", false),
    check("JWT_REFRESH_EXPIRES_IN", false),
  ];
  jwtChecks.forEach((r) => {
    console.log(r.message);
    if (!r.ok) errors.push(r.message);
  });
}

// ── Optional but recommended ───────────────────────────────────────────────

console.log("\n── Optional ──────────────────────────────────────");
const optionalChecks = [
  check("MAX_FILE_SIZE_BYTES", false),
  check("LOGIN_MAX_ATTEMPTS", false),
  check("LOGIN_LOCKOUT_MINUTES", false),
];
optionalChecks.forEach((r) => console.log(r.message));

// ── Summary ────────────────────────────────────────────────────────────────

console.log("\n─────────────────────────────────────────────────");
if (errors.length === 0) {
  console.log("✅ All required environment variables are set.\n");
  process.exit(0);
} else {
  console.log(`\n❌ ${errors.length} error(s) found:\n`);
  errors.forEach((e) => console.log(e));
  console.log(
    "\nCopy .env.example to .env.local and fill in the missing values.\n"
  );
  process.exit(1);
}
