import { create } from 'zustand';

const IS_PROD = process.env.NODE_ENV === 'production';

// ─── Cookie helpers ──────────────────────────────────────────────────────────

function setAuthCookies(role, token) {
  if (typeof document === 'undefined') return;
  const secure = IS_PROD ? '; Secure' : '';
  const maxAge = 3600;
  document.cookie = `firebase_session=${token}; Max-Age=${maxAge}; path=/; SameSite=Lax${secure}`;
  document.cookie = `user_role=${role}; Max-Age=${maxAge}; path=/; SameSite=Lax${secure}`;
}

function clearAuthCookies() {
  if (typeof document === 'undefined') return;
  document.cookie = 'firebase_session=; Max-Age=0; path=/';
  document.cookie = 'user_role=; Max-Age=0; path=/';
}

export const ROLE_REDIRECTS = {
  superadmin: '/dashboard',
  editor:     '/dashboard',
  admin:      '/dashboard',
  customer:   '/customer-dashboard',
  worker:     '/worker-dashboard',
};

// ─── Store ────────────────────────────────────────────────────────────────────

export const usePublicAuthStore = create((set, get) => ({
  user:      null,
  isLoading: true,

  // ── Initialize ─────────────────────────────────────────────────────────────

  async initialize() {
    if (get().user && !get().isLoading) return;
    set({ isLoading: true });

    return new Promise((resolve) => {
      Promise.all([
        import('@/lib/firebase/config'),
        import('firebase/auth'),
        import('firebase/firestore'),
      ]).then(([{ auth, db }, { onAuthStateChanged }, { doc, getDoc }]) => {
        const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
          unsub();
          if (!firebaseUser) {
            set({ user: null, isLoading: false });
            resolve(null);
            return;
          }
          try {
            const user = await resolveUserDoc(db, firebaseUser, { doc, getDoc });
            if (user) {
              const token = await firebaseUser.getIdToken();
              setAuthCookies(user.role, token);
              set({ user, isLoading: false });
              resolve(user);
            } else {
              set({ user: null, isLoading: false });
              resolve(null);
            }
          } catch (err) {
            console.error('[publicAuthStore] initialize error:', err.message);
            set({ user: null, isLoading: false });
            resolve(null);
          }
        });
      });
    });
  },

  // ── Login ──────────────────────────────────────────────────────────────────

  /**
   * BUG FIX: The previous login() had multiple failure paths that silently
   * prevented workers from logging in:
   *
   * 1. If users/{uid} doc was missing, it threw "Account not found"
   *    instead of trying to recover from workers/{uid}
   * 2. It never handled the case where Timestamp serialization failed
   * 3. isActive was checked implicitly by downstream code
   *
   * This version:
   * - Tries admins → users → workers (fallback) in order
   * - NEVER blocks login based on isActive, isVerified, or ordersCompleted
   * - Normalizes role to lowercase to prevent case mismatch bugs
   * - Returns a clear error only when Firebase Auth itself fails
   */
  async login(email, password) {
    const { auth, db }                          = await import('@/lib/firebase/config');
    const { signInWithEmailAndPassword }         = await import('firebase/auth');
    const { doc, getDoc, updateDoc, Timestamp } = await import('firebase/firestore');

    // Step 1 — Firebase Auth (always the first gate)
    let cred;
    try {
      cred = await signInWithEmailAndPassword(auth, email, password);
    } catch (firebaseErr) {
      // Map Firebase error codes to readable messages
      throw new Error(mapAuthError(firebaseErr.code));
    }

    const uid = cred.user.uid;

    // Step 2 — Resolve user identity from Firestore
    const user = await resolveUserDoc(db, cred.user, { doc, getDoc });

    if (!user) {
      // Firebase Auth account exists but no Firestore doc at all
      // This can happen if signup partially failed
      // Sign them out so they're not in a broken state
      const { signOut } = await import('firebase/auth');
      await signOut(auth);
      throw new Error(
        'Account setup is incomplete. Please sign up again or contact support.'
      );
    }

    // Step 3 — Set cookies and update lastLogin (non-blocking)
    const token = await cred.user.getIdToken();
    setAuthCookies(user.role, token);

    // Update lastLogin in whichever collection owns this user
    const collectionName = ['admin', 'superadmin', 'editor'].includes(user.role)
      ? 'admins'
      : 'users';
    updateDoc(doc(db, collectionName, uid), { lastLogin: Timestamp.now() }).catch(() => {});

    set({ user });
    return user;
  },

  // ── Signup ─────────────────────────────────────────────────────────────────

  async signup({ email, password, name, role, categoryId = '', categoryName = '' }) {
    const { auth, db }                          = await import('@/lib/firebase/config');
    const { createUserWithEmailAndPassword }     = await import('firebase/auth');
    const { doc, setDoc, addDoc, collection, Timestamp } = await import('firebase/firestore');

    let cred;
    try {
      cred = await createUserWithEmailAndPassword(auth, email, password);
    } catch (firebaseErr) {
      throw new Error(mapAuthError(firebaseErr.code));
    }

    const uid = cred.user.uid;
    const now = Timestamp.now();

    // Resolve pending category for workers who typed "Other"
    let resolvedCategoryId   = categoryId;
    let resolvedCategoryName = categoryName;

    if (role === 'worker' && categoryId.startsWith('pending-')) {
      try {
        const catRef = await addDoc(collection(db, 'categories'), {
          name:        categoryName || 'Other',
          description: '',
          icon:        'wrench',
          status:      'pending',
          submittedBy: uid,
          createdAt:   now,
          updatedAt:   now,
        });
        resolvedCategoryId   = catRef.id;
        resolvedCategoryName = categoryName || 'Other';
      } catch (err) {
        console.error('[signup] Failed to create pending category:', err.message);
      }
    }

    // Write users/{uid} — this is the primary auth document
    const userData = {
      uid,
      email,
      name,
      role,
      phone:     '',
      avatarUrl: '',
      isActive:  true,
      createdAt: now,
      lastLogin: now,
    };

    await setDoc(doc(db, 'users', uid), userData);

    // Write workers/{uid} for worker role
    if (role === 'worker') {
      await setDoc(doc(db, 'workers', uid), {
        uid,
        userId:          uid,
        name,
        email,
        categoryId:      resolvedCategoryId,
        categoryName:    resolvedCategoryName,
        bio:             '',
        skills:          [],
        location:        null,
        rating:          0,
        reviewCount:     0,
        ordersCompleted: 0,       // ← Auto-verification counter
        isAvailable:     false,
        isVerified:      false,   // ← Trust badge only, NEVER blocks login
        pricePerHour:    0,
        profileImageUrl: '',
        createdAt:       now,
        updatedAt:       now,
      });
    }

    const token = await cred.user.getIdToken();
    setAuthCookies(role, token);

    const user = { uid, ...userData };
    set({ user });
    return user;
  },


// Add to the existing publicAuthStore — locate the store definition and
// insert this method alongside logout, signup, etc.

// ── Update customer location ──────────────────────────────────────────────────

/**
 * Saves the customer's location to their Firestore user document.
 * Called automatically when location is detected on the services page.
 *
 * @param {number}       lat
 * @param {number}       lng
 * @param {string|null}  address  — human-readable address or city name
 */
async updateUserLocation(lat, lng, address = null) {
  const user = get().user;
  if (!user?.uid) return;

  try {
    const { db }                        = await import('@/lib/firebase/config');
    const { doc, updateDoc, Timestamp } = await import('firebase/firestore');

    const location = { lat, lng, address: address ?? null, updatedAt: Timestamp.now() };

    // Update Firestore
    const collection = user.role === 'worker' ? 'workers' : 'users';
    await updateDoc(doc(db, collection, user.uid), { location });

    // Update local state so it's immediately available
    set((s) => ({
      user: s.user ? { ...s.user, location } : null,
    }));
  } catch (err) {
    // Non-critical — location save failure should never break the user session
    console.warn('[publicAuthStore] updateUserLocation:', err.message);
  }
},
  // ── Logout ─────────────────────────────────────────────────────────────────

  async logout() {
    clearAuthCookies();
    set({ user: null });
    try {
      const { auth }    = await import('@/lib/firebase/config');
      const { signOut } = await import('firebase/auth');
      await signOut(auth);
    } catch (err) {
      console.error('[publicAuthStore] logout error:', err.message);
    }
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' }).catch(() => {});
  },

  async refreshToken() {
    const { user } = get();
    if (!user) return;
    try {
      const { auth }       = await import('@/lib/firebase/config');
      const { getIdToken } = await import('firebase/auth');
      if (auth.currentUser) {
        const token = await getIdToken(auth.currentUser, true);
        setAuthCookies(user.role, token);
      }
    } catch (err) {
      console.error('[publicAuthStore] refreshToken error:', err.message);
    }
  },
}));

// ─── Shared helpers ───────────────────────────────────────────────────────────

/**
 * Resolves the full user object from Firestore for a Firebase Auth user.
 * Tries in order: admins → users → workers (fallback for edge cases)
 * NEVER filters by isActive, isVerified, or any other field.
 * Login gate = Firebase Auth only.
 *
 * @param db
 * @param firebaseUser
 * @param {{ doc, getDoc }} helpers
 * @returns {Promise<object|null>}
 */
async function resolveUserDoc(db, firebaseUser, { doc, getDoc }) {
  const uid = firebaseUser.uid;

  // 1. Check admins collection
  try {
    const adminSnap = await getDoc(doc(db, 'admins', uid));
    if (adminSnap.exists()) {
      const d = adminSnap.data();
      return {
        uid,
        email:    d.email     ?? firebaseUser.email ?? '',
        name:     d.name      ?? '',
        role:     normalizeRole(d.role) ?? 'admin',
        isActive: true,
      };
    }
  } catch (err) {
    console.warn('[resolveUserDoc] admins read failed:', err.message);
  }

  // 2. Check users collection (customers and workers)
  try {
    const userSnap = await getDoc(doc(db, 'users', uid));
    if (userSnap.exists()) {
      const d = userSnap.data();
      return {
        uid,
        email:    d.email     ?? firebaseUser.email ?? '',
        name:     d.name      ?? '',
        role:     normalizeRole(d.role),
        phone:    d.phone     ?? '',
        avatarUrl: d.avatarUrl ?? '',
        isActive: d.isActive  ?? true,
      };
    }
  } catch (err) {
    console.warn('[resolveUserDoc] users read failed:', err.message);
  }

  // 3. Fallback — check workers collection directly
  //    This handles the edge case where signup wrote workers/{uid}
  //    but failed before writing users/{uid}
  try {
    const workerSnap = await getDoc(doc(db, 'workers', uid));
    if (workerSnap.exists()) {
      const d = workerSnap.data();
      console.warn(
        '[resolveUserDoc] Worker found in workers/ but missing from users/ — ' +
        'this indicates a partial signup failure. uid:', uid
      );
      return {
        uid,
        email:    d.email ?? firebaseUser.email ?? '',
        name:     d.name  ?? '',
        role:     'worker',
        isActive: true,
      };
    }
  } catch (err) {
    console.warn('[resolveUserDoc] workers fallback read failed:', err.message);
  }

  return null;
}

/**
 * Normalizes role strings to lowercase.
 * Prevents case mismatch bugs like 'Worker' !== 'worker'.
 */
function normalizeRole(role) {
  if (!role || typeof role !== 'string') return 'customer';
  return role.toLowerCase().trim();
}

/**
 * Maps Firebase Auth error codes to user-friendly messages.
 */
function mapAuthError(code) {
  const map = {
    'auth/invalid-credential':      'Incorrect email or password.',
    'auth/wrong-password':          'Incorrect password.',
    'auth/user-not-found':          'No account found with this email.',
    'auth/invalid-email':           'The email address is not valid.',
    'auth/user-disabled':           'This account has been disabled. Please contact support.',
    'auth/too-many-requests':       'Too many failed attempts. Please wait a few minutes and try again.',
    'auth/network-request-failed':  'Network error. Please check your connection.',
    'auth/email-already-in-use':    'An account with this email already exists.',
    'auth/weak-password':           'Password must be at least 8 characters.',
    'auth/operation-not-allowed':   'This sign-in method is not enabled.',
    'auth/requires-recent-login':   'Please sign in again to continue.',
    'auth/popup-closed-by-user':    'Sign-in popup was closed before completing.',
  };
  return map[code] ?? `Authentication failed (${code ?? 'unknown error'}).`;
}