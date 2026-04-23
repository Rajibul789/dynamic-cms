import { auth, db } from '@/lib/firebase/config';
import {
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
} from 'firebase/auth';
import {
  collection as col,
  doc,
  getDoc,
  getDocs,
  addDoc,
  updateDoc,
  setDoc,
  query,
  where,
  orderBy,
  onSnapshot,
  Timestamp,
  deleteDoc,
} from 'firebase/firestore';

const IS_PROD      = process.env.NODE_ENV === 'production';
const CLOUD_URL    = process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_URL;
const CLOUD_PRESET = process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET;
const CLOUD_FOLDER = process.env.NEXT_PUBLIC_CLOUDINARY_FOLDER;

const SOFT_DELETE_COLS = new Set(['pages', 'media']);

// ─── Data cleaning ────────────────────────────────────────────────────────────
/**
 * BUG FIX: Section objects from @dnd-kit and React state can contain
 * non-serializable values (Symbol keys, undefined values, circular refs).
 * Firestore rejects these with "FirebaseError: Function addDoc() called with
 * invalid data. Unsupported field value: undefined".
 *
 * This function deeply cleans any object before writing to Firestore.
 */
function cleanForFirestore(value) {
  if (value === null || value === undefined) return null;
  if (value instanceof Timestamp) return value;
  if (Array.isArray(value)) {
    return value
      .map(cleanForFirestore)
      .filter((v) => v !== undefined);
  }
  if (typeof value === 'object') {
    const cleaned = {};
    for (const [k, v] of Object.entries(value)) {
      // Skip Symbol keys, functions, and undefined values
      if (typeof k === 'symbol') continue;
      if (typeof v === 'function') continue;
      const cleanedVal = cleanForFirestore(v);
      if (cleanedVal !== undefined) {
        cleaned[k] = cleanedVal;
      }
    }
    return cleaned;
  }
  if (typeof value === 'number' && !isFinite(value)) return null;
  return value;
}

/**
 * Serializes sections array specifically — strips DnD kit internal fields
 * and ensures all section fields are plain JSON-safe values.
 */
function serializeSections(sections) {
  if (!Array.isArray(sections)) return [];
  return sections.map((section) => {
    // Only keep known fields — this explicitly strips any DnD kit internals
    const base = {
      id:   section.id   ?? crypto.randomUUID(),
      type: section.type ?? 'text',
    };

    switch (section.type) {
      case 'hero':
        return {
          ...base,
          heading:            String(section.heading            ?? ''),
          subheading:         String(section.subheading         ?? ''),
          backgroundImageUrl: String(section.backgroundImageUrl ?? ''),
          ctaText:            String(section.ctaText            ?? ''),
          ctaLink:            String(section.ctaLink            ?? ''),
        };
      case 'text':
        return {
          ...base,
          heading: String(section.heading ?? ''),
          body:    String(section.body    ?? ''),
        };
      case 'gallery':
        return {
          ...base,
          images: Array.isArray(section.images)
            ? section.images.map((img) => ({
                url:     String(img.url     ?? ''),
                caption: String(img.caption ?? ''),
              }))
            : [],
        };
      case 'contact':
        return {
          ...base,
          email:   String(section.email   ?? ''),
          phone:   String(section.phone   ?? ''),
          address: String(section.address ?? ''),
        };
      case 'custom':
        return {
          ...base,
          html: String(section.html ?? ''),
        };
      default:
        return cleanForFirestore(section);
    }
  });
}

// ─── Internal helpers ─────────────────────────────────────────────────────────

function setSessionCookie(token) {
  if (typeof document === 'undefined') return;
  const secure = IS_PROD ? '; Secure' : '';
  if (token) {
    document.cookie = `firebase_session=${token}; Max-Age=3600; path=/; SameSite=Lax${secure}`;
  } else {
    document.cookie = 'firebase_session=; Max-Age=0; path=/';
  }
}

async function requireAdminDoc(uid) {
  const snap = await getDoc(doc(db, 'admins', uid));
  if (!snap.exists()) throw new Error('Unauthorized: no admin record for this account.');
  return snap.data();
}

function normalizeValue(v) {
  if (v instanceof Timestamp) return v.toDate().toISOString();
  return v;
}

function normalizeDates(data) {
  if (!data || typeof data !== 'object') return data;
  return Object.fromEntries(
    Object.entries(data).map(([k, v]) => [k, normalizeValue(v)])
  );
}

function snapToItem(snap) {
  return { id: snap.id, ...normalizeDates(snap.data() ?? {}) };
}

async function writeAuditLog(action, collectionName, documentId, before, after) {
  const user = auth.currentUser;
  if (!user) return;
  try {
    await addDoc(col(db, 'audit_logs'), {
      adminId:    user.uid,
      action,
      collection: collectionName,
      documentId,
      before:     before ?? null,
      after:      after  ?? null,
      timestamp:  Timestamp.now(),
    });
  } catch (err) {
    console.error('[firebase-adapter] audit log write failed (non-fatal):', err.message);
  }
}

function buildQuery(collectionName) {
  if (SOFT_DELETE_COLS.has(collectionName)) {
    return query(col(db, collectionName), where('deletedAt', '==', null));
  }
  return col(db, collectionName);
}

function sortByCreatedAtDesc(items) {
  return [...items].sort(
    (a, b) => new Date(b.createdAt ?? 0) - new Date(a.createdAt ?? 0)
  );
}

// ─── Adapter ──────────────────────────────────────────────────────────────────

/** @type {import('./types').BackendAdapter} */
export const firebaseAdapter = {

  // ── AUTH ────────────────────────────────────────────────────────────────────

  async login(email, password) {
    const cred      = await signInWithEmailAndPassword(auth, email, password);
    const adminData = await requireAdminDoc(cred.user.uid);
    await updateDoc(doc(db, 'admins', cred.user.uid), { lastLogin: Timestamp.now() });
    const accessToken = await cred.user.getIdToken();
    setSessionCookie(accessToken);
    return {
      uid:   cred.user.uid,
      email: adminData.email,
      name:  adminData.name,
      role:  adminData.role,
      accessToken,
    };
  },

  async logout() {
    setSessionCookie(null);
    await signOut(auth);
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' }).catch(() => {});
  },

  async getSession() {
    return new Promise((resolve) => {
      const unsub = onAuthStateChanged(auth, async (user) => {
        unsub();
        if (!user) { resolve(null); return; }
        try {
          const adminData = await requireAdminDoc(user.uid);
          resolve({ uid: user.uid, email: adminData.email, name: adminData.name, role: adminData.role });
        } catch {
          resolve(null);
        }
      });
    });
  },

  // ── CONTENT ─────────────────────────────────────────────────────────────────

  async getAll(collectionName) {
    if (collectionName === 'settings') {
      const snap = await getDoc(doc(db, 'settings', 'global'));
      return snap.exists() ? [snapToItem(snap)] : [];
    }
    // Categories use their own ordering
    if (collectionName === 'categories') {
      const snap = await getDocs(
        query(col(db, 'categories'), orderBy('name', 'asc'))
      );
      return snap.docs.map(snapToItem);
    }

    const q    = buildQuery(collectionName);
    const snap = await getDocs(q);
    return sortByCreatedAtDesc(snap.docs.map(snapToItem));
  },

  async getById(collectionName, id) {
    const realId = collectionName === 'settings' ? 'global' : id;
    const snap   = await getDoc(doc(db, collectionName, realId));
    if (!snap.exists()) throw new Error(`${collectionName}/${realId} not found.`);
    return snapToItem(snap);
  },

  async create(collectionName, data) {
    const now = Timestamp.now();

    if (collectionName === 'settings') {
      const payload = cleanForFirestore({
        ...data,
        updatedAt:    now,
        _backendMode: process.env.NEXT_PUBLIC_BACKEND_MODE,
      });
      await setDoc(doc(db, 'settings', 'global'), payload);
      return { id: 'global', ...normalizeDates(payload) };
    }

    // ── BUG FIX: Serialize sections before writing ──────────────────────────
    const cleanData = { ...data };
    if (cleanData.sections) {
      cleanData.sections = serializeSections(cleanData.sections);
    }

    const payload = cleanForFirestore({
      ...cleanData,
      createdAt: now,
      updatedAt: now,
      deletedAt: SOFT_DELETE_COLS.has(collectionName) ? null : undefined,
    });

    const ref = await addDoc(col(db, collectionName), payload);
    await writeAuditLog('create', collectionName, ref.id, null, cleanData);
    return { id: ref.id, ...normalizeDates(payload) };
  },

  async update(collectionName, id, data) {
    const realId = collectionName === 'settings' ? 'global' : id;
    const ref    = doc(db, collectionName, realId);

    const beforeSnap = await getDoc(ref);
    const before     = beforeSnap.exists() ? beforeSnap.data() : null;

    // ── BUG FIX: Serialize sections before writing ──────────────────────────
    const cleanData = { ...data };
    if (cleanData.sections) {
      cleanData.sections = serializeSections(cleanData.sections);
    }
    // Remove internal stale-check field before writing
    delete cleanData._loadedUpdatedAt;

    const now     = Timestamp.now();
    const payload = cleanForFirestore({
      ...cleanData,
      updatedAt: now,
      ...(collectionName === 'settings'
        ? { _backendMode: process.env.NEXT_PUBLIC_BACKEND_MODE }
        : {}),
    });

    if (beforeSnap.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, payload);
    }

    await writeAuditLog('update', collectionName, realId, before, cleanData);
    const afterSnap = await getDoc(ref);
    return snapToItem(afterSnap);
  },

  async softDelete(collectionName, id) {
    const ref        = doc(db, collectionName, id);
    const beforeSnap = await getDoc(ref);
    const before     = beforeSnap.exists() ? beforeSnap.data() : null;
    await updateDoc(ref, { deletedAt: Timestamp.now(), updatedAt: Timestamp.now() });
    await writeAuditLog('delete', collectionName, id, before, null);
  },

  /**
   * Hard delete for categories (not soft-deleted).
   */
  async hardDelete(collectionName, id) {
    const ref = doc(db, collectionName, id);
    await deleteDoc(ref);
    await writeAuditLog('hard_delete', collectionName, id, null, null);
  },

  // ── MEDIA ───────────────────────────────────────────────────────────────────

  async uploadFile(file) {
    const formData = new FormData();
    formData.append('file',          file);
    formData.append('upload_preset', CLOUD_PRESET);
    formData.append('folder',        CLOUD_FOLDER);

    let res;
    try {
      res = await fetch(CLOUD_URL, { method: 'POST', body: formData });
    } catch (networkErr) {
      throw new Error(`Network error during upload: ${networkErr.message}`);
    }

    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody?.error?.message ?? `Cloudinary upload failed (HTTP ${res.status})`);
    }

    const data = await res.json();
    return {
      url:       data.secure_url,
      filename:  file.name,
      mimeType:  file.type,
      sizeBytes: file.size,
    };
  },

  async deleteFile(url) {
    try {
      const user  = auth.currentUser;
      const token = user ? await user.getIdToken() : null;
      await fetch(
        `/api/media?deleteUrl=${encodeURIComponent(url)}`,
        {
          method:      'DELETE',
          credentials: 'include',
          headers:     token ? { Authorization: `Bearer ${token}` } : {},
        },
      );
    } catch (err) {
      console.warn('[firebase-adapter] deleteFile failed (non-fatal):', err.message);
    }
  },

  // ── REAL-TIME ───────────────────────────────────────────────────────────────

  subscribe(collectionName, callback) {
    // Settings uses a single document subscription
    if (collectionName === 'settings') {
      return onSnapshot(doc(db, 'settings', 'global'), (snap) => {
        callback(snap.exists() ? [snapToItem(snap)] : []);
      });
    }

    // Categories: order by name
    if (collectionName === 'categories') {
      const q = query(col(db, 'categories'), orderBy('name', 'asc'));
      return onSnapshot(q, (snapshot) => {
        callback(snapshot.docs.map(snapToItem));
      });
    }

    const q = buildQuery(collectionName);
    return onSnapshot(q, (snapshot) => {
      const items = snapshot.docs.map(snapToItem);
      callback(sortByCreatedAtDesc(items));
    });
  },
};