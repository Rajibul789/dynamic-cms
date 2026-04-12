import { getApps, initializeApp, type FirebaseApp } from "firebase/app";
import { getAuth, type Auth } from "firebase/auth";
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from "firebase/firestore";
import { getStorage, type FirebaseStorage } from "firebase/storage";

// ── Client-side Firebase config ───────────────────────────────────────────────
// NEXT_PUBLIC_ vars are safe to expose — Firestore Security Rules (Part 5)
// enforce access control; these keys are not secrets.

const clientConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY!,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN!,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID!,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET!,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID!,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID!,
};

// ── App singleton ─────────────────────────────────────────────────────────────
// Guard against double-initialisation caused by Next.js hot reload and
// React Strict Mode double-invoking module-level code in development.

let app: FirebaseApp;
if (!getApps().length) {
  app = initializeApp(clientConfig);
} else {
  app = getApps()[0]!;
}

export const firebaseApp: FirebaseApp = app;

// ── Auth ──────────────────────────────────────────────────────────────────────

export const firebaseAuth: Auth = getAuth(app);

// ── Firestore ─────────────────────────────────────────────────────────────────
// `enableMultiTabIndexedDbPersistence` was deprecated in Firebase 9.8.0 and is
// absent from the Firebase 10 modular API. The replacement is `initializeFirestore`
// with a `persistentLocalCache` option, which must only run in the browser.
//
// On the server (SSR / API routes) we call `getFirestore` directly — no cache
// needed there since every server render fetches fresh data.

let _firestore: Firestore;

if (typeof window !== "undefined") {
  // Browser: enable multi-tab IndexedDB persistence.
  // `initializeFirestore` must be called exactly once per app instance and
  // BEFORE any `getFirestore(app)` calls, so we guard with the module singleton.
  try {
    _firestore = initializeFirestore(app, {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
      }),
    });
  } catch {
    // The app was already initialized (e.g., HMR re-execution).
    // Fall back to the already-configured instance.
    _firestore = getFirestore(app);
  }
} else {
  // Server / Edge: plain Firestore, no persistence.
  _firestore = getFirestore(app);
}

export const firestore: Firestore = _firestore;

// ── Storage ───────────────────────────────────────────────────────────────────

export const firebaseStorage: FirebaseStorage = getStorage(app);

// ── Admin SDK (server-side only) ──────────────────────────────────────────────
// Dynamically imported so the firebase-admin bundle is NEVER included in any
// client chunk. Always call this only from API routes or Server Components.

let _adminFirestore: import("firebase-admin/firestore").Firestore | null = null;

export async function getAdminFirestore(): Promise
  import("firebase-admin/firestore").Firestore
> {
  if (_adminFirestore) return _adminFirestore;

  const { initializeApp: initAdmin, getApps: getAdminApps, cert } =
    await import("firebase-admin/app");
  const { getFirestore: getAdminDb } = await import("firebase-admin/firestore");

  const existingApps = getAdminApps();
  const adminApp =
    existingApps.length > 0
      ? existingApps[0]!
      : initAdmin({
          credential: cert({
            projectId: process.env.FIREBASE_ADMIN_PROJECT_ID!,
            clientEmail: process.env.FIREBASE_ADMIN_CLIENT_EMAIL!,
            // Some CI/CD environments escape newlines in private keys.
            privateKey: process.env.FIREBASE_ADMIN_PRIVATE_KEY!.replace(
              /\\n/g,
              "\n"
            ),
          }),
        });

  _adminFirestore = getAdminDb(adminApp);
  return _adminFirestore;
}

// ── Collection name constants ─────────────────────────────────────────────────
// Centralised here so a typo in a collection name is a compile-time error,
// not a silent runtime miss.

export const COLLECTIONS = {
  ADMINS: "admins",
  PAGES: "pages",
  MEDIA: "media",
  SETTINGS: "settings",
  AUDIT_LOGS: "audit_logs",
} as const;

export type CollectionName = (typeof COLLECTIONS)[keyof typeof COLLECTIONS];
