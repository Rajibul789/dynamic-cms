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
  onSnapshot,
  Timestamp,
} from 'firebase/firestore';

const IS_PROD    = process.env.NODE_ENV === 'production';
const CLOUD_URL  = process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_URL;
const CLOUD_PRESET = process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET;
const CLOUD_FOLDER = process.env.NEXT_PUBLIC_CLOUDINARY_FOLDER;

// Collections that support soft delete and require deletedAt===null filtering
const SOFT_DELETE_COLS = new Set(['pages', 'media']);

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
  if (!snap.exists()) throw new Error('Unauthorized: no admin record for this Firebase account.');
  return snap.data();
}

/** Converts a Firestore Timestamp to an ISO string; passes other values through. */
function normalizeValue(v) {
  return v instanceof Timestamp ? v.toDate().toISOString() : v;
}

/** Converts all Timestamp fields in a plain object to ISO strings. */
function normalizeDates(data) {
  if (!data || typeof data !== 'object') return data;
  return Object.fromEntries(
    Object.entries(data).map(([k, v]) => [k, normalizeValue(v)])
  );
}

/** Converts a Firestore DocumentSnapshot to a ContentItem. */
function snapToItem(snap) {
  return { id: snap.id, ...normalizeDates(snap.data() ?? {}) };
}

/** Writes one entry to the audit_logs Firestore collection. Non-fatal on failure. */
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
      after:      after ?? null,
      timestamp:  Timestamp.now(),
    });
  } catch (err) {
    console.error('[firebase-adapter] audit log write failed (non-fatal):', err.message);
  }
}

/** Builds a Firestore query for a collection, applying soft-delete filter where needed. */
function buildQuery(collectionName) {
  if (SOFT_DELETE_COLS.has(collectionName)) {
    return query(col(db, collectionName), where('deletedAt', '==', null));
  }
  return col(db, collectionName);
}

/** Sorts an array of ContentItems by createdAt descending (client-side, avoids composite index). */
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
    // Ask the server to clear any httpOnly session cookies as well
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

    const q    = buildQuery(collectionName);
    const snap = await getDocs(q);
    return sortByCreatedAtDesc(snap.docs.map(snapToItem));
  },

  async getById(collectionName, id) {
    const realId = collectionName === 'settings' ? 'global' : id;
    const snap   = await getDoc(doc(db, collectionName, realId));
    if (!snap.exists()) {
      throw new Error(`[firebase-adapter] ${collectionName}/${realId} not found.`);
    }
    return snapToItem(snap);
  },

  async create(collectionName, data) {
    const now = Timestamp.now();

    if (collectionName === 'settings') {
      const payload = {
        ...data,
        updatedAt:    now,
        _backendMode: process.env.NEXT_PUBLIC_BACKEND_MODE,
      };
      await setDoc(doc(db, 'settings', 'global'), payload);
      return { id: 'global', ...normalizeDates(payload) };
    }

    const payload = { ...data, createdAt: now, updatedAt: now, deletedAt: null };
    const ref     = await addDoc(col(db, collectionName), payload);
    await writeAuditLog('create', collectionName, ref.id, null, data);
    return { id: ref.id, ...normalizeDates(payload) };
  },

  async update(collectionName, id, data) {
    const realId = collectionName === 'settings' ? 'global' : id;
    const ref    = doc(db, collectionName, realId);

    // Capture before state for the audit log
    const beforeSnap = await getDoc(ref);
    const before     = beforeSnap.exists() ? beforeSnap.data() : null;

    const now     = Timestamp.now();
    const payload = {
      ...data,
      updatedAt: now,
      ...(collectionName === 'settings'
        ? { _backendMode: process.env.NEXT_PUBLIC_BACKEND_MODE }
        : {}),
    };

    if (beforeSnap.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, payload);
    }

    await writeAuditLog('update', collectionName, realId, before, data);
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

  // ── MEDIA ───────────────────────────────────────────────────────────────────

  /**
   * Uploads a file directly to Cloudinary using an unsigned upload preset.
   * NO Cloudinary SDK used — plain fetch() only, as specified.
   * On any failure, throws immediately so the caller does NOT save a Firestore record.
   *
   * @param {File} file
   * @returns {Promise<import('./types').UploadResult>}
   */
  async uploadFile(file) {
    const formData = new FormData();
    formData.append('file',          file);
    formData.append('upload_preset', CLOUD_PRESET);
    formData.append('folder',        CLOUD_FOLDER);

    let res;
    try {
      res = await fetch(CLOUD_URL, { method: 'POST', body: formData });
    } catch (networkErr) {
      // Network failure — throw so caller shows retry button and does NOT write to Firestore
      throw new Error(`Network error during upload: ${networkErr.message}`);
    }

    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(
        errBody?.error?.message ?? `Cloudinary upload failed (HTTP ${res.status})`
      );
    }

    const data = await res.json();

    return {
      url:       data.secure_url,
      filename:  file.name,
      mimeType:  file.type,
      sizeBytes: file.size,
    };
  },

  /**
   * Requests server-side Cloudinary asset deletion.
   * Requires CLOUDINARY_API_KEY + CLOUDINARY_API_SECRET on the server.
   * Non-fatal: if the server-side deletion fails, the Firestore record is
   * still soft-deleted by the caller via softDelete('media', id).
   *
   * @param {string} url — The Cloudinary secure_url stored in Firestore
   */
  async deleteFile(url) {
    try {
      const user = auth.currentUser;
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
      console.warn('[firebase-adapter] deleteFile: server-side removal failed (non-fatal):', err.message);
    }
  },

  // ── REAL-TIME ───────────────────────────────────────────────────────────────

  /**
   * Subscribes to a Firestore collection with real-time updates.
   * Returns an unsubscribe function.
   *
   * @param {string} collectionName
   * @param {function(import('./types').ContentItem[]): void} callback
   * @returns {import('./types').Unsubscribe}
   */
  subscribe(collectionName, callback) {
    if (collectionName === 'settings') {
      return onSnapshot(doc(db, 'settings', 'global'), (snap) => {
        callback(snap.exists() ? [snapToItem(snap)] : []);
      });
    }

    const q = buildQuery(collectionName);
    return onSnapshot(q, (snapshot) => {
      const items = snapshot.docs.map(snapToItem);
      callback(sortByCreatedAtDesc(items));
    });
  },
};