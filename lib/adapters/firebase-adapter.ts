import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  query,
  where,
  orderBy,
  limit,
  onSnapshot,
  type Unsubscribe as FirestoreUnsubscribe,
} from "firebase/firestore";
import {
  ref,
  uploadBytes,
  getDownloadURL,
  deleteObject,
} from "firebase/storage";
import { v4 as uuidv4 } from "uuid";
import DOMPurify from "isomorphic-dompurify";

import { firestore, firebaseStorage, COLLECTIONS } from "@/lib/firebase/config";
import {
  type BackendAdapter,
  AdapterError,
  AuthError,
  NotFoundError,
  ConflictError,
  LockoutError,
  ValidationError,
} from "./types";
import type {
  AdminUser,
  AuditAction,
  AuditLog,
  AuthResult,
  ContentItem,
  DashboardStats,
  MediaItem,
  Page,
  Section,
  SiteSettings,
  Unsubscribe,
  UploadResult,
} from "@/types";

// ── Constants ──────────────────────────────────────────────────────────────────

const ALLOWED_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
  "image/svg+xml",
  "application/pdf",
];

const SANITIZE_OPTIONS: Parameters<typeof DOMPurify.sanitize>[1] = {
  ALLOWED_TAGS: [
    "p", "br", "strong", "em", "u", "s",
    "h1", "h2", "h3", "h4", "h5", "h6",
    "ul", "ol", "li",
    "a", "img",
    "table", "thead", "tbody", "tfoot", "tr", "th", "td",
    "blockquote", "code", "pre",
    "hr", "div", "span", "figure", "figcaption",
  ],
  ALLOWED_ATTR: [
    "href", "src", "alt", "class", "id", "style",
    "target", "rel", "width", "height",
    "colspan", "rowspan", "scope",
  ],
  FORCE_BODY: true,
};

// Detects script tags, inline event handlers, and javascript: URIs
const XSS_PATTERN =
  /<script[\s\S]*?>[\s\S]*?<\/script>|on\w+\s*=\s*(?:["']|[^\s>])|javascript\s*:/gi;

// ── Local helpers ──────────────────────────────────────────────────────────────

function now(): string {
  return new Date().toISOString();
}

interface SanitizeResult {
  sections: Section[];
  xssDetected: boolean;
  xssDetails: Array<{ sectionIndex: number; truncatedOriginal: string }>;
}

/**
 * FIX (Issue #2): Now returns SanitizeResult instead of Section[].
 * The adapter's create() and update() methods check xssDetected and write
 * an xss_attempt audit entry to Firestore when dangerous content was found.
 */
function sanitizeSections(sections: Section[]): SanitizeResult {
  const xssDetails: Array<{
    sectionIndex: number;
    truncatedOriginal: string;
  }> = [];

  const sanitized = sections.map((section, index) => {
    if (section.type !== "custom") return section;

    XSS_PATTERN.lastIndex = 0;
    const hadDangerousContent = XSS_PATTERN.test(section.html);
    XSS_PATTERN.lastIndex = 0;

    if (hadDangerousContent) {
      xssDetails.push({
        sectionIndex: index,
        truncatedOriginal: section.html.slice(0, 500),
      });
    }

    return {
      ...section,
      html: DOMPurify.sanitize(section.html, SANITIZE_OPTIONS),
    };
  });

  return {
    sections: sanitized,
    xssDetected: xssDetails.length > 0,
    xssDetails,
  };
}

// ── Adapter ───────────────────────────────────────────────────────────────────

export class FirebaseAdapter implements BackendAdapter {

  // ── AUTH ────────────────────────────────────────────────────────────────────

  async login(email: string, password: string): Promise<AuthResult> {
    try {
      const lockoutData = await fetch("/api/auth/lockout-status").then(
        (r) => r.json()
      ) as { locked: boolean; lockedUntil?: number };
      if (lockoutData.locked && lockoutData.lockedUntil) {
        throw new LockoutError(lockoutData.lockedUntil);
      }
    } catch (err) {
      if (err instanceof LockoutError) throw err;
    }

    const { signInWithEmailAndPassword } = await import("firebase/auth");
    const { firebaseAuth } = await import("@/lib/firebase/config");

    let userCredential: import("firebase/auth").UserCredential;

    try {
      userCredential = await signInWithEmailAndPassword(
        firebaseAuth,
        email,
        password
      );
    } catch (firebaseError: unknown) {
      fetch("/api/auth/record-attempt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      }).catch(() => {});

      const code = (firebaseError as { code?: string }).code;
      if (
        code === "auth/user-not-found" ||
        code === "auth/wrong-password" ||
        code === "auth/invalid-credential" ||
        code === "auth/invalid-email"
      ) {
        throw new AuthError("Invalid email or password.");
      }
      if (code === "auth/too-many-requests") {
        throw new AuthError(
          "Account temporarily locked by the auth provider. Try again later."
        );
      }
      throw new AuthError(
        (firebaseError as Error).message ?? "Authentication failed."
      );
    }

    const idToken = await userCredential.user.getIdToken();
    const firebaseRefreshToken = userCredential.user.refreshToken;

    const sessionRes = await fetch("/api/auth/session", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken }),
    });

    const sessionData = (await sessionRes.json()) as {
      ok: boolean;
      data?: { user: AdminUser; accessToken: string; sessionExpiresAt: number };
      error?: string;
      code?: string;
      lockedUntil?: number;
    };

    if (!sessionData.ok) {
      if (sessionData.code === "ACCOUNT_LOCKED" && sessionData.lockedUntil) {
        throw new LockoutError(sessionData.lockedUntil);
      }
      throw new AuthError(sessionData.error ?? "Session creation failed.");
    }

    return {
      user: sessionData.data!.user,
      accessToken: idToken,
      refreshToken: firebaseRefreshToken,
      sessionExpiresAt: sessionData.data!.sessionExpiresAt,
    };
  }

  async logout(): Promise<void> {
    const { signOut } = await import("firebase/auth");
    const { firebaseAuth } = await import("@/lib/firebase/config");
    await Promise.allSettled([
      signOut(firebaseAuth),
      fetch("/api/auth/logout", { method: "POST", credentials: "include" }),
    ]);
  }

  async getSession(): Promise<AdminUser | null> {
    const { firebaseAuth } = await import("@/lib/firebase/config");
    if (!firebaseAuth.currentUser) return null;
    try {
      const res = await fetch("/api/auth/me", { credentials: "include" });
      const data = (await res.json()) as {
        ok: boolean;
        data?: { user: AdminUser };
      };
      return data.ok ? (data.data?.user ?? null) : null;
    } catch {
      return null;
    }
  }

  async refreshAccessToken(
    _token: string
  ): Promise<{ accessToken: string; sessionExpiresAt: number } | null> {
    const { firebaseAuth } = await import("@/lib/firebase/config");
    const { getIdToken } = await import("firebase/auth");
    const currentUser = firebaseAuth.currentUser;
    if (!currentUser) return null;
    try {
      const newIdToken = await getIdToken(currentUser, true);
      const res = await fetch("/api/auth/session", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken: newIdToken }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        data?: { sessionExpiresAt: number };
      };
      if (!data.ok) return null;
      return { accessToken: newIdToken, sessionExpiresAt: data.data!.sessionExpiresAt };
    } catch {
      return null;
    }
  }

  // ── CONTENT CRUD ─────────────────────────────────────────────────────────────

  async getAll(collectionName: string): Promise<ContentItem[]> {
    const q = query(
      collection(firestore, collectionName),
      where("deletedAt", "==", null),
      orderBy("createdAt", "desc")
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...d.data(), id: d.id }) as ContentItem);
  }

  async getById(collectionName: string, id: string): Promise<ContentItem> {
    const docRef = doc(firestore, collectionName, id);
    const snap = await getDoc(docRef);
    if (!snap.exists() || snap.data()?.["deletedAt"] !== null) {
      throw new NotFoundError(collectionName, id);
    }
    return { ...snap.data(), id: snap.id } as ContentItem;
  }

  async create(
    collectionName: string,
    data: Partial<ContentItem>,
    adminId: string
  ): Promise<ContentItem> {
    if (collectionName === COLLECTIONS.PAGES) {
      const slug = (data as Partial<Page>).slug;
      if (slug) {
        const existing = await getDocs(
          query(
            collection(firestore, COLLECTIONS.PAGES),
            where("slug", "==", slug),
            where("deletedAt", "==", null),
            limit(1)
          )
        );
        if (!existing.empty) {
          throw new ValidationError(`Slug "${slug}" is already in use.`);
        }
      }
    }

    let processedData = { ...data };

    // FIX (Issue #2): Detect and log XSS attempts in custom sections
    if (
      collectionName === COLLECTIONS.PAGES &&
      Array.isArray((data as Partial<Page>).sections)
    ) {
      const sanitizeResult = sanitizeSections(
        (data as Partial<Page>).sections!
      );
      (processedData as Partial<Page>).sections = sanitizeResult.sections;

      if (sanitizeResult.xssDetected) {
        // Write the audit entry after create() so we have the document ID.
        // We store the XSS details in a temp variable and write it below.
        (processedData as Record<string, unknown>).__xssDetails =
          sanitizeResult.xssDetails;
      }
    }

    const docRef = doc(collection(firestore, collectionName));
    const id = docRef.id;
    const timestamp = now();

    // Extract __xssDetails before persisting the document
    const xssDetails = (processedData as Record<string, unknown>).__xssDetails;
    const { __xssDetails: _removed, ...cleanData } = processedData as Record<string, unknown>;

    const fullDoc = {
      ...cleanData,
      id,
      createdAt: timestamp,
      updatedAt: timestamp,
      deletedAt: null,
    };

    await setDoc(docRef, fullDoc);

    await this.writeAuditLog(adminId, "create", collectionName, id, null, fullDoc as Record<string, unknown>);

    // FIX (Issue #2): Write XSS audit entry with the now-known document ID
    if (xssDetails) {
      await this.writeAuditLog(adminId, "xss_attempt", collectionName, id, null, {
        message: "Script tags or inline event handlers were stripped during page creation.",
        details: xssDetails,
      });
    }

    return fullDoc as ContentItem;
  }

  async update(
    collectionName: string,
    id: string,
    data: Partial<ContentItem>,
    adminId: string,
    clientUpdatedAt?: string
  ): Promise<ContentItem> {
    const docRef = doc(firestore, collectionName, id);
    const snap = await getDoc(docRef);

    if (!snap.exists() || snap.data()?.["deletedAt"] !== null) {
      throw new NotFoundError(collectionName, id);
    }

    const existing = snap.data();

    if (
      clientUpdatedAt &&
      existing["updatedAt"] &&
      existing["updatedAt"] !== clientUpdatedAt
    ) {
      throw new ConflictError(
        existing["updatedAt"] as string,
        (existing["lastModifiedBy"] as string) ?? "another user"
      );
    }

    if (collectionName === COLLECTIONS.PAGES) {
      const newSlug = (data as Partial<Page>).slug;
      if (newSlug && newSlug !== existing["slug"]) {
        const conflictSnap = await getDocs(
          query(
            collection(firestore, COLLECTIONS.PAGES),
            where("slug", "==", newSlug),
            where("deletedAt", "==", null),
            limit(1)
          )
        );
        if (!conflictSnap.empty && conflictSnap.docs[0]!.id !== id) {
          throw new ValidationError(`Slug "${newSlug}" is already in use.`);
        }
      }
    }

    let processedData = { ...data };
    let xssDetails: unknown = null;

    // FIX (Issue #2): Detect and log XSS attempts in custom sections
    if (
      collectionName === COLLECTIONS.PAGES &&
      Array.isArray((data as Partial<Page>).sections)
    ) {
      const sanitizeResult = sanitizeSections(
        (data as Partial<Page>).sections!
      );
      (processedData as Partial<Page>).sections = sanitizeResult.sections;

      if (sanitizeResult.xssDetected) {
        xssDetails = sanitizeResult.xssDetails;
      }
    }

    const timestamp = now();
    const updates = {
      ...processedData,
      updatedAt: timestamp,
      lastModifiedBy: adminId,
    };

    await updateDoc(docRef, updates);

    const auditAction: AuditAction =
      (data as Partial<Page>).isPublished !== undefined &&
      (data as Partial<Page>).isPublished !== existing["isPublished"]
        ? (data as Partial<Page>).isPublished
          ? "publish"
          : "unpublish"
        : "update";

    await this.writeAuditLog(
      adminId,
      auditAction,
      collectionName,
      id,
      existing as Record<string, unknown>,
      updates as Record<string, unknown>
    );

    // FIX (Issue #2)
    if (xssDetails) {
      await this.writeAuditLog(adminId, "xss_attempt", collectionName, id, null, {
        message: "Script tags or inline event handlers were stripped during page update.",
        details: xssDetails,
      });
    }

    return { ...existing, ...updates, id } as ContentItem;
  }

  async softDelete(
    collectionName: string,
    id: string,
    adminId: string
  ): Promise<void> {
    const docRef = doc(firestore, collectionName, id);
    const snap = await getDoc(docRef);
    if (!snap.exists() || snap.data()?.["deletedAt"] !== null) {
      throw new NotFoundError(collectionName, id);
    }
    const timestamp = now();
    await updateDoc(docRef, { deletedAt: timestamp, updatedAt: timestamp });
    await this.writeAuditLog(
      adminId, "delete", collectionName, id,
      snap.data() as Record<string, unknown>, null
    );
  }

  async restore(
    collectionName: string,
    id: string,
    adminId: string
  ): Promise<ContentItem> {
    const docRef = doc(firestore, collectionName, id);
    const snap = await getDoc(docRef);
    if (!snap.exists()) throw new NotFoundError(collectionName, id);
    const data = snap.data();
    if (!data["deletedAt"]) throw new ValidationError("Document is not deleted.");

    const deletedAt = new Date(data["deletedAt"] as string).getTime();
    if (Date.now() - deletedAt > 30 * 24 * 60 * 60 * 1000) {
      throw new ValidationError(
        "Document cannot be restored — deleted more than 30 days ago."
      );
    }

    const timestamp = now();
    await updateDoc(docRef, { deletedAt: null, updatedAt: timestamp });
    await this.writeAuditLog(
      adminId, "restore", collectionName, id,
      data as Record<string, unknown>,
      { ...data, deletedAt: null }
    );
    return { ...data, id, deletedAt: null } as ContentItem;
  }

  // ── SETTINGS ─────────────────────────────────────────────────────────────────

  async getSettings(): Promise<ContentItem> {
    const docRef = doc(firestore, COLLECTIONS.SETTINGS, "global");
    const snap = await getDoc(docRef);
    if (!snap.exists()) {
      const defaults: SiteSettings = {
        siteName: "My Website",
        logoUrl: "",
        primaryColor: "#3B82F6",
        socialLinks: { facebook: "", twitter: "", instagram: "" },
        contactEmail: "",
        footerText: "",
        updatedAt: now(),
      };
      await setDoc(docRef, defaults);
      return defaults as ContentItem;
    }
    return snap.data() as ContentItem;
  }

  async updateSettings(
    data: Partial<ContentItem>,
    adminId: string
  ): Promise<ContentItem> {
    const docRef = doc(firestore, COLLECTIONS.SETTINGS, "global");
    const existing = await getDoc(docRef);
    const before = existing.exists() ? existing.data() : null;
    const updated = { ...data, updatedAt: now() };
    await setDoc(docRef, updated, { merge: true });
    await this.writeAuditLog(
      adminId, "update", COLLECTIONS.SETTINGS, "global",
      before as Record<string, unknown> | null,
      updated as Record<string, unknown>
    );
    const fresh = await getDoc(docRef);
    return fresh.data() as ContentItem;
  }

  // ── MEDIA ─────────────────────────────────────────────────────────────────────

  async uploadFile(
    file: File,
    path: string,
    adminId: string
  ): Promise<UploadResult> {
    if (file.size > 5 * 1024 * 1024) {
      throw new ValidationError("File must be under 5 MB.");
    }
    if (!ALLOWED_MIME_TYPES.includes(file.type)) {
      throw new ValidationError(`File type "${file.type}" is not allowed.`);
    }

    const ext = file.name.split(".").pop() ?? "bin";
    const storageName = `${uuidv4()}.${ext}`;
    const storageRef = ref(firebaseStorage, `${path}/${storageName}`);

    let uploadResult: import("firebase/storage").UploadResult;
    try {
      uploadResult = await uploadBytes(storageRef, file, {
        contentType: file.type,
      });
    } catch {
      throw new AdapterError("File upload to storage failed.", "UPLOAD_ERROR", 500);
    }

    const url = await getDownloadURL(uploadResult.ref);
    const storagePath = uploadResult.ref.fullPath;

    const docRef = doc(collection(firestore, COLLECTIONS.MEDIA));
    const id = docRef.id;
    const mediaDoc: MediaItem = {
      id,
      filename: file.name,
      url,
      storagePath,
      mimeType: file.type,
      sizeBytes: file.size,
      uploadedBy: adminId,
      createdAt: now(),
      deletedAt: null,
    };

    try {
      await setDoc(docRef, mediaDoc);
    } catch {
      await deleteObject(storageRef).catch(() => {});
      throw new AdapterError("Failed to save media record.", "DB_ERROR", 500);
    }

    await this.writeAuditLog(
      adminId, "create", COLLECTIONS.MEDIA, id, null,
      mediaDoc as unknown as Record<string, unknown>
    );

    return {
      url,
      storagePath,
      filename: file.name,
      mimeType: file.type,
      sizeBytes: file.size,
    };
  }

  async deleteFile(
    storagePath: string,
    mediaId: string,
    adminId: string
  ): Promise<void> {
    const docRef = doc(firestore, COLLECTIONS.MEDIA, mediaId);
    const snap = await getDoc(docRef);
    if (!snap.exists()) throw new NotFoundError(COLLECTIONS.MEDIA, mediaId);

    const timestamp = now();
    await updateDoc(docRef, { deletedAt: timestamp, updatedAt: timestamp });
    await this.writeAuditLog(
      adminId, "delete", COLLECTIONS.MEDIA, mediaId,
      snap.data() as Record<string, unknown>, null
    );

    try {
      const storageRef = ref(firebaseStorage, storagePath);
      await deleteObject(storageRef);
    } catch {
      // Non-fatal
    }
  }

  // ── AUDIT ─────────────────────────────────────────────────────────────────────

  async writeAuditLog(
    adminId: string,
    action: AuditAction,
    collectionName: string,
    documentId: string,
    before: Record<string, unknown> | null,
    after: Record<string, unknown> | null
  ): Promise<void> {
    const docRef = doc(collection(firestore, COLLECTIONS.AUDIT_LOGS));
    const logDoc: AuditLog = {
      id: docRef.id,
      adminId,
      action,
      collection: collectionName,
      documentId,
      before,
      after,
      timestamp: now(),
    };
    await setDoc(docRef, logDoc);
  }

  // ── DASHBOARD ─────────────────────────────────────────────────────────────────

  async getDashboardStats(): Promise<DashboardStats> {
    const [pagesSnap, publishedSnap, mediaSnap, logsSnap] = await Promise.all([
      getDocs(query(collection(firestore, COLLECTIONS.PAGES), where("deletedAt", "==", null))),
      getDocs(query(collection(firestore, COLLECTIONS.PAGES), where("deletedAt", "==", null), where("isPublished", "==", true))),
      getDocs(query(collection(firestore, COLLECTIONS.MEDIA), where("deletedAt", "==", null))),
      getDocs(query(collection(firestore, COLLECTIONS.AUDIT_LOGS), orderBy("timestamp", "desc"), limit(5))),
    ]);

    return {
      totalPages: pagesSnap.size,
      publishedPages: publishedSnap.size,
      mediaCount: mediaSnap.size,
      recentActivity: logsSnap.docs.map(
        (d) => ({ ...d.data(), id: d.id }) as AuditLog
      ),
    };
  }

  // ── REAL-TIME ─────────────────────────────────────────────────────────────────

  subscribe(
    collectionName: string,
    callback: (data: ContentItem[]) => void
  ): Unsubscribe {
    const q = query(
      collection(firestore, collectionName),
      where("deletedAt", "==", null),
      orderBy("createdAt", "desc")
    );

    const unsub: FirestoreUnsubscribe = onSnapshot(q, (snap) => {
      const items = snap.docs.map(
        (d) => ({ ...d.data(), id: d.id }) as ContentItem
      );
      callback(items);
    });

    return unsub;
  }
}
