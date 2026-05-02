import { create } from 'zustand';

const ts = (v) => v?.toDate?.()?.toISOString?.() ?? v ?? null;

function normalizeWorker(docSnap) {
  const d = docSnap.data();
  return {
    id:              docSnap.id,
    uid:             d.uid             ?? docSnap.id,
    name:            d.name            ?? '',
    email:           d.email           ?? '',
    categoryId:      d.categoryId      ?? '',
    categoryName:    d.categoryName    ?? '',
    bio:             d.bio             ?? '',
    skills:          d.skills          ?? [],
    location:        d.location        ?? null,
    rating:          d.rating          ?? 0,
    reviewCount:     d.reviewCount     ?? 0,
    ordersCompleted: d.ordersCompleted  ?? 0,
    isAvailable:     d.isAvailable     ?? false,
    isVerified:      d.isVerified      ?? false,
    pricePerHour:    d.pricePerHour    ?? 0,
    profileImageUrl: d.profileImageUrl ?? '',
    createdAt:       ts(d.createdAt),
    updatedAt:       ts(d.updatedAt),
  };
}

function normalizeUser(docSnap) {
  const d = docSnap.data();
  return {
    id:        docSnap.id,
    uid:       d.uid       ?? docSnap.id,
    email:     d.email     ?? '',
    name:      d.name      ?? '',
    role:      d.role      ?? 'customer',
    phone:     d.phone     ?? '',
    avatarUrl: d.avatarUrl ?? '',
    isActive:  d.isActive  ?? true,
    createdAt: ts(d.createdAt),
    lastLogin: ts(d.lastLogin),
    // NOTE: Passwords are NEVER stored in Firestore — Firebase Auth owns them.
  };
}

export const useUserStore = create((set, get) => ({
  // Public-facing available workers (real-time)
  publicWorkers:        [],
  publicWorkersLoading: false,

  // Admin: all workers
  allWorkers:        [],
  allWorkersLoading: false,

  // Admin: all users
  allUsers:        [],
  allUsersLoading: false,

  _unsubPublicWorkers: null,

  // ── Public: subscribe to available workers ──────────────────────────────────

  async subscribePublicWorkers() {
  get()._unsubPublicWorkers?.();
  set({ publicWorkersLoading: true });

  const { db } = await import('@/lib/firebase/config');
  const {
    collection, query, where, orderBy, onSnapshot, getDocs,
  } = await import('firebase/firestore');

  const safetyTimer = setTimeout(
    () => set({ publicWorkersLoading: false }),
    5000,
  );

  /**
   * BUG FIX — Part 5: Workers not visible
   *
   * The query `where('isAvailable','==',true) + orderBy('rating','desc')`
   * requires a composite Firestore index.
   *
   * If the index has not been deployed yet, Firestore throws:
   *   "The query requires an index. You can create it here: ..."
   *
   * The onSnapshot error callback was silent — no error was shown to the
   * developer, workers appeared empty.
   *
   * Fix:
   * 1. Log the real error with the Firestore console link to create the index.
   * 2. Fall back to a simpler query (where only, no orderBy) so workers
   *    still appear while the index is being built.
   * 3. Sort client-side by rating as a fallback.
   */
  const primaryQuery = query(
    collection(db, 'workers'),
    where('isAvailable', '==', true),
    orderBy('rating', 'desc'),
  );

  function normalize(snap) {
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id:              d.id,
        uid:             data.uid             ?? d.id,
        name:            data.name            ?? '',
        email:           data.email           ?? '',
        categoryId:      data.categoryId      ?? '',
        categoryName:    data.categoryName    ?? '',
        bio:             data.bio             ?? '',
        skills:          data.skills          ?? [],
        location:        data.location        ?? null,
        rating:          data.rating          ?? 0,
        reviewCount:     data.reviewCount     ?? 0,
        ordersCompleted: data.ordersCompleted  ?? 0,
        isAvailable:     data.isAvailable     ?? false,
        isVerified:      data.isVerified      ?? false,
        pricePerHour:    data.pricePerHour    ?? 0,
        profileImageUrl: data.profileImageUrl ?? '',
        createdAt:       data.createdAt?.toDate?.()?.toISOString() ?? null,
        updatedAt:       data.updatedAt?.toDate?.()?.toISOString() ?? null,
      };
    });
  }

  let usedFallback = false;

  const unsub = onSnapshot(
    primaryQuery,
    (snap) => {
      clearTimeout(safetyTimer);
      if (!usedFallback) {
        set({ publicWorkers: normalize(snap), publicWorkersLoading: false });
      }
    },
    async (err) => {
      clearTimeout(safetyTimer);
      console.error(
        '[userStore] subscribePublicWorkers — composite index missing or query failed.\n' +
        'Fix: run `firebase deploy --only firestore:indexes` or visit the link in this error:\n',
        err.message,
      );

      // Fallback: query without orderBy (no composite index needed)
      usedFallback = true;
      try {
        const fallbackQuery = query(
          collection(db, 'workers'),
          where('isAvailable', '==', true),
        );
        const snap = await getDocs(fallbackQuery);
        const workers = normalize(snap)
          .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
        set({ publicWorkers: workers, publicWorkersLoading: false });
      } catch (fallbackErr) {
        console.error('[userStore] Fallback query also failed:', fallbackErr.message);
        set({ publicWorkersLoading: false });
      }
    },
  );

  set({
    _unsubPublicWorkers: () => {
      unsub();
      clearTimeout(safetyTimer);
    },
  });
},

  // ── Admin: fetch all workers ────────────────────────────────────────────────

  async fetchAllWorkers() {
    set({ allWorkersLoading: true });
    try {
      const { db } = await import('@/lib/firebase/config');
      const { collection, query, orderBy, getDocs } = await import('firebase/firestore');
      const snap = await getDocs(
        query(collection(db, 'workers'), orderBy('createdAt', 'desc')),
      );
      set({ allWorkers: snap.docs.map(normalizeWorker) });
    } catch (err) {
      console.error('[userStore] fetchAllWorkers:', err.message);
    } finally {
      set({ allWorkersLoading: false });
    }
  },

  // ── Admin: manually verify a worker ─────────────────────────────────────────

  /**
   * Grants the verified badge to a worker.
   * Verification = trust/credibility badge ONLY.
   * Does NOT affect login access, availability, or booking ability.
   * Auto-verification also happens after 999 completed orders (bookingStore).
   */
  async verifyWorker(workerId) {
    const { db }                        = await import('@/lib/firebase/config');
    const { doc, updateDoc, Timestamp } = await import('firebase/firestore');

    await updateDoc(doc(db, 'workers', workerId), {
      isVerified: true,
      updatedAt:  Timestamp.now(),
    });

    set((s) => ({
      allWorkers: s.allWorkers.map((w) =>
        w.id === workerId ? { ...w, isVerified: true } : w,
      ),
    }));

    // Notify the worker their account is now verified
    const { createNotification } = await import('@/lib/notifications');
    await createNotification(workerId, 'worker_verified', {}, workerId);
  },

  // ── Admin: toggle worker availability ───────────────────────────────────────

  async setWorkerAvailability(workerId, isAvailable) {
    const { db }                        = await import('@/lib/firebase/config');
    const { doc, updateDoc, Timestamp } = await import('firebase/firestore');

    await updateDoc(doc(db, 'workers', workerId), {
      isAvailable,
      updatedAt: Timestamp.now(),
    });

    set((s) => ({
      allWorkers: s.allWorkers.map((w) =>
        w.id === workerId ? { ...w, isAvailable } : w,
      ),
      // Remove from public list immediately if made unavailable
      publicWorkers: isAvailable
        ? s.publicWorkers
        : s.publicWorkers.filter((w) => w.id !== workerId),
    }));
  },

  // ── Admin: fetch all users ──────────────────────────────────────────────────

  async fetchAllUsers() {
    set({ allUsersLoading: true });
    try {
      const { db } = await import('@/lib/firebase/config');
      const { collection, query, orderBy, getDocs } = await import('firebase/firestore');
      const snap = await getDocs(
        query(collection(db, 'users'), orderBy('createdAt', 'desc')),
      );
      set({ allUsers: snap.docs.map(normalizeUser) });
    } catch (err) {
      console.error('[userStore] fetchAllUsers:', err.message);
    } finally {
      set({ allUsersLoading: false });
    }
  },

  // ── Admin: enable / disable user account ────────────────────────────────────

  async setUserActive(userId, isActive) {
    const { db }             = await import('@/lib/firebase/config');
    const { doc, updateDoc } = await import('firebase/firestore');

    await updateDoc(doc(db, 'users', userId), { isActive });

    set((s) => ({
      allUsers: s.allUsers.map((u) =>
        u.id === userId ? { ...u, isActive } : u,
      ),
    }));
  },

  // ── Worker: update own profile ──────────────────────────────────────────────

  async updateWorkerProfile(workerId, data) {
    const { db }                        = await import('@/lib/firebase/config');
    const { doc, updateDoc, Timestamp } = await import('firebase/firestore');

    // Never allow uid / userId / email to be changed through this method
    const { uid, userId, email, ...safeData } = data;

    await updateDoc(doc(db, 'workers', workerId), {
      ...safeData,
      updatedAt: Timestamp.now(),
    });
  },

  // ── Worker: read own profile ────────────────────────────────────────────────

  async getWorkerProfile(workerId) {
    const { db }              = await import('@/lib/firebase/config');
    const { doc, getDoc }     = await import('firebase/firestore');

    const snap = await getDoc(doc(db, 'workers', workerId));
    if (!snap.exists()) return null;
    return normalizeWorker(snap);
  },
}));