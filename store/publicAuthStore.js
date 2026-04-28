import { create } from 'zustand';

const IS_PROD = process.env.NODE_ENV === 'production';

// ─── Cookie helpers ────────────────────────────────────────────────────────

/**
 * Sets firebase_session and user_role cookies.
 * user_role is read by middleware to route users to the correct dashboard.
 * Both are non-httpOnly because they are set client-side.
 */
function setAuthCookies(role, token) {
  if (typeof document === 'undefined') return;
  const secure = IS_PROD ? '; Secure' : '';
  const maxAge = 3600; // 1 hour — matches Firebase ID token lifetime
  document.cookie = `firebase_session=${token}; Max-Age=${maxAge}; path=/; SameSite=Lax${secure}`;
  document.cookie = `user_role=${role}; Max-Age=${maxAge}; path=/; SameSite=Lax${secure}`;
}

function clearAuthCookies() {
  if (typeof document === 'undefined') return;
  document.cookie = 'firebase_session=; Max-Age=0; path=/';
  document.cookie = 'user_role=; Max-Age=0; path=/';
}

// ─── Role → redirect map ───────────────────────────────────────────────────

export const ROLE_REDIRECTS = {
  superadmin: '/dashboard',
  editor:     '/dashboard',
  admin:      '/dashboard',
  customer:   '/customer-dashboard',
  worker:     '/worker-dashboard',
};

// ─── Store ─────────────────────────────────────────────────────────────────

export const usePublicAuthStore = create((set, get) => ({
  /** @type {{ uid, email, name, role } | null} */
  user:      null,
  isLoading: true,

  // ── Initialize (call once on public layout mount) ──────────────────────

  async initialize() {
    if (get().user && !get().isLoading) return; // Already initialized
    set({ isLoading: true });

    return new Promise((resolve) => {
      import('@/lib/firebase/config').then(({ auth, db }) => {
        const { onAuthStateChanged }                = require('firebase/auth');
        const { doc, getDoc, updateDoc, Timestamp } = require('firebase/firestore');

        const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
          unsub();

          if (!firebaseUser) {
            set({ user: null, isLoading: false });
            resolve(null);
            return;
          }

          try {
            // Check admins collection first
            const adminSnap = await getDoc(doc(db, 'admins', firebaseUser.uid));
            if (adminSnap.exists()) {
              const d     = adminSnap.data();
              const token = await firebaseUser.getIdToken();
              setAuthCookies(d.role ?? 'admin', token);
              const user = { uid: firebaseUser.uid, email: d.email, name: d.name, role: d.role ?? 'superadmin' };
              set({ user, isLoading: false });
              resolve(user);
              return;
            }

            // Check regular users collection
            const userSnap = await getDoc(doc(db, 'users', firebaseUser.uid));
            if (userSnap.exists()) {
              const d     = userSnap.data();
              const token = await firebaseUser.getIdToken();
              setAuthCookies(d.role, token);
              const user = { uid: firebaseUser.uid, ...d };
              set({ user, isLoading: false });
              resolve(user);
              return;
            }

            // No Firestore doc — sign out
            set({ user: null, isLoading: false });
            resolve(null);
          } catch (err) {
            console.error('[publicAuthStore] initialize:', err.message);
            set({ user: null, isLoading: false });
            resolve(null);
          }
        });
      });
    });
  },

  // ── Login ──────────────────────────────────────────────────────────────

  /**
   * Authenticates with Firebase, reads the user's role from Firestore,
   * sets role cookies for middleware routing.
   * Throws a user-friendly error on failure.
   *
   * @param {string} email
   * @param {string} password
   * @returns {Promise<{ uid, email, name, role }>}
   */
  async login(email, password) {
    const { auth, db }                          = await import('@/lib/firebase/config');
    const { signInWithEmailAndPassword }         = await import('firebase/auth');
    const { doc, getDoc, updateDoc, Timestamp } = await import('firebase/firestore');

    const cred = await signInWithEmailAndPassword(auth, email, password);
    const uid  = cred.user.uid;

    // Priority 1: admin
    const adminSnap = await getDoc(doc(db, 'admins', uid));
    if (adminSnap.exists()) {
      const d     = adminSnap.data();
      const token = await cred.user.getIdToken();
      setAuthCookies(d.role ?? 'admin', token);
      await updateDoc(doc(db, 'admins', uid), { lastLogin: Timestamp.now() });
      const user = { uid, email: d.email, name: d.name, role: d.role ?? 'superadmin' };
      set({ user });
      return user;
    }

    // Priority 2: regular user
    const userSnap = await getDoc(doc(db, 'users', uid));
    if (userSnap.exists()) {
      const d     = userSnap.data();
      const token = await cred.user.getIdToken();
      setAuthCookies(d.role, token);
      await updateDoc(doc(db, 'users', uid), { lastLogin: Timestamp.now() });
      const user = { uid, ...d };
      set({ user });
      return user;
    }

    // Firebase Auth account exists but no Firestore document
    const { signOut } = await import('firebase/auth');
    await signOut(auth);
    throw new Error('Account not found. Please sign up first.');
  },

  // ── Signup ─────────────────────────────────────────────────────────────

  /**
   * Creates a new Firebase Auth account, writes the Firestore user document,
   * and for workers also writes the workers document.
   *
   * If categoryId starts with 'pending-', it means the worker typed a new
   * category name. This function creates the pending category document in
   * Firestore and uses its real ID in the worker document.
   *
   * @param {{ email, password, name, role, categoryId, categoryName }} data
   * @returns {Promise<{ uid, email, name, role }>}
   */
  async signup({ email, password, name, role, categoryId = '', categoryName = '' }) {
    const { auth, db }                       = await import('@/lib/firebase/config');
    const { createUserWithEmailAndPassword } = await import('firebase/auth');
    const { doc, setDoc, addDoc, collection, Timestamp } = await import('firebase/firestore');

    const cred = await createUserWithEmailAndPassword(auth, email, password);
    const uid  = cred.user.uid;
    const now  = Timestamp.now();

    // Resolve "Other" category: create a pending Firestore document
    let resolvedCategoryId   = categoryId;
    let resolvedCategoryName = categoryName;

    if (role === 'worker' && categoryId.startsWith('pending-')) {
      const catRef = await addDoc(collection(db, 'categories'), {
        name:        categoryName || 'Other',
        description: '',
        icon:        '🔧',
        status:      'pending',    // Admin must approve
        submittedBy: uid,
        createdAt:   now,
        updatedAt:   now,
      });
      resolvedCategoryId   = catRef.id;
      resolvedCategoryName = categoryName || 'Other';
    }

    // Write users/{uid}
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
        location:        null,     // Set in profile settings
        rating:          0,
        reviewCount:     0,
        isAvailable:     false,   // Worker sets to true after profile completion
        isVerified:      false,   // Admin verifies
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

  // ── Logout ─────────────────────────────────────────────────────────────

  async logout() {
    clearAuthCookies();
    set({ user: null });
    try {
      const { auth }    = await import('@/lib/firebase/config');
      const { signOut } = await import('firebase/auth');
      await signOut(auth);
    } catch (err) {
      console.error('[publicAuthStore] logout:', err.message);
    }
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' }).catch(() => {});
  },

  // ── Refresh token ──────────────────────────────────────────────────────

  async refreshToken() {
    const { user } = get();
    if (!user) return;
    try {
      const { auth }       = await import('@/lib/firebase/config');
      const { getIdToken } = await import('firebase/auth');
      const token = await getIdToken(auth.currentUser, true);
      setAuthCookies(user.role, token);
    } catch (err) {
      console.error('[publicAuthStore] refreshToken:', err.message);
    }
  },
}));