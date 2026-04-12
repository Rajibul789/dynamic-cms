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

// ── Client config ─────────────────────────────────────────────────────────────

const clientConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY!,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN!,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID!,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET!,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID!,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID!,
};

// ── App singleton ─────────────────────────────────────────────────────────────

let app: FirebaseApp;
if (!getApps().length) {
  app = initializeApp(clientConfig);
} else {
  app = getApps()[0]!;
}

export const firebaseApp: FirebaseApp = app;
export const firebaseAuth: Auth = getAuth(app);

// ── Firestore (with offline persistence in browser) ───────────────────────────

let _firestore: Firestore;

if (typeof window !== "undefined") {
  try {
    _firestore = initializeFirestore(app, {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
      }),
    });
  } catch {
    // Already initialised (HMR re-execution) — reuse existing instance.
    _firestore = getFirestore(app);
  }
} else {
  _firestore = getFirestore(app);
}

export const firestore: Firestore = _firestore;

// ── Storage ───────────────────────────────────────────────────────────────────

export const firebaseStorage: FirebaseStorage = getStorage(app);

// ── Admin SDK (server-side only) ──────────────────────────────────────────────

type AdminApp = import("firebase-admin/app").App;
type AdminFirestore = import("firebase-admin/firestore").Firestore;
type AdminAuth = import("firebase-admin/auth").Auth;

let _adminApp: AdminApp | null = null;
let _adminFirestore: AdminFirestore | null = null;
let _adminAuth: AdminAuth | null = null;

async function initAdminApp(): Promise<AdminApp> {
  if (_adminApp) return _adminApp;

  const { initializeApp: initAdmin, getApps: getAdminApps, cert } =
    await import("firebase-admin/app");

  const existing = getAdminApps();
  if (existing.length > 0) {
    _adminApp = existing[0]!;
    return _adminApp;
  }

  _adminApp = initAdmin({
    credential: cert({
      projectId: process.env.FIREBASE_ADMIN_PROJECT_ID!,
      clientEmail: process.env.FIREBASE_ADMIN_CLIENT_EMAIL!,
      privateKey: process.env.FIREBASE_ADMIN_PRIVATE_KEY!.replace(/\\n/g, "\n"),
    }),
  });

  return _adminApp;
}

export async function getAdminFirestore(): Promise<AdminFirestore> {
  if (_adminFirestore) return _adminFirestore;
  const adminApp = await initAdminApp();
  const { getFirestore: getAdminDb } = await import("firebase-admin/firestore");
  _adminFirestore = getAdminDb(adminApp);
  return _adminFirestore;
}

export async function getAdminAuth(): Promise<AdminAuth> {
  if (_adminAuth) return _adminAuth;
  await initAdminApp(); // ensures the app is initialised before getAuth()
  const { getAuth: getAdminAuthFn } = await import("firebase-admin/auth");
  _adminAuth = getAdminAuthFn();
  return _adminAuth;
}

// ── Collection constants ──────────────────────────────────────────────────────

export const COLLECTIONS = {
  ADMINS: "admins",
  PAGES: "pages",
  MEDIA: "media",
  SETTINGS: "settings",
  AUDIT_LOGS: "audit_logs",
} as const;

export type CollectionName = (typeof COLLECTIONS)[keyof typeof COLLECTIONS];
