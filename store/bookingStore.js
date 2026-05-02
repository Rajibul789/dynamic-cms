import { create }             from 'zustand';
import { createNotification } from '@/lib/notifications';

const ts = (v) => v?.toDate?.()?.toISOString?.() ?? v ?? null;

function normalizeBooking(docSnap) {
  const d = docSnap.data();
  return {
    id:            docSnap.id,
    customerId:    d.customerId    ?? '',
    customerName:  d.customerName  ?? '',
    workerId:      d.workerId      ?? '',
    workerName:    d.workerName    ?? '',
    categoryId:    d.categoryId    ?? '',
    categoryName:  d.categoryName  ?? '',
    description:   d.description   ?? '',
    scheduledAt:   ts(d.scheduledAt),
    address:       d.address       ?? '',
    priceQuoted:   d.priceQuoted   ?? 0,
    basePrice:     d.basePrice     ?? 0,
    platformFee:   d.platformFee   ?? 0,
    gstAmount:     d.gstAmount     ?? 0,
    jobRequestId:  d.jobRequestId  ?? null,
    quoteId:       d.quoteId       ?? null,
    status:        d.status        ?? 'pending',
    paymentStatus: d.paymentStatus ?? 'unpaid',
    paymentRef:    d.paymentRef    ?? null,
    createdAt:     ts(d.createdAt),
    updatedAt:     ts(d.updatedAt),
  };
}

export const useBookingStore = create((set, get) => ({
  // Customer
  customerBookings:        [],
  customerBookingsLoading: false,

  // Worker
  workerBookings:          [],
  workerBookingsLoading:   false,

  // Admin
  allBookings:             [],
  allBookingsLoading:      false,

  _unsubCustomer: null,
  _unsubWorker:   null,

  // ── Customer: subscribe to own bookings ─────────────────────────────────────

  async subscribeCustomerBookings(customerId) {
    get()._unsubCustomer?.();
    set({ customerBookingsLoading: true });

    const { db } = await import('@/lib/firebase/config');
    const { collection, query, where, orderBy, onSnapshot } =
      await import('firebase/firestore');

    const q = query(
      collection(db, 'bookings'),
      where('customerId', '==', customerId),
      orderBy('createdAt', 'desc'),
    );

    const safetyTimer = setTimeout(
      () => set({ customerBookingsLoading: false }),
      5000,
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        clearTimeout(safetyTimer);
        set({
          customerBookings:        snap.docs.map(normalizeBooking),
          customerBookingsLoading: false,
        });
      },
      (err) => {
        clearTimeout(safetyTimer);
        console.error('[bookingStore] subscribeCustomerBookings:', err.message);
        set({ customerBookingsLoading: false });
      },
    );

    set({ _unsubCustomer: () => { unsub(); clearTimeout(safetyTimer); } });
  },

  unsubscribeCustomerBookings() {
    get()._unsubCustomer?.();
    set({ _unsubCustomer: null });
  },

  // ── Worker: subscribe to incoming bookings ───────────────────────────────────

  async subscribeWorkerBookings(workerId) {
    get()._unsubWorker?.();
    set({ workerBookingsLoading: true });

    const { db } = await import('@/lib/firebase/config');
    const { collection, query, where, orderBy, onSnapshot } =
      await import('firebase/firestore');

    const q = query(
      collection(db, 'bookings'),
      where('workerId', '==', workerId),
      orderBy('createdAt', 'desc'),
    );

    const safetyTimer = setTimeout(
      () => set({ workerBookingsLoading: false }),
      5000,
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        clearTimeout(safetyTimer);
        set({
          workerBookings:        snap.docs.map(normalizeBooking),
          workerBookingsLoading: false,
        });
      },
      (err) => {
        clearTimeout(safetyTimer);
        console.error('[bookingStore] subscribeWorkerBookings:', err.message);
        set({ workerBookingsLoading: false });
      },
    );

    set({ _unsubWorker: () => { unsub(); clearTimeout(safetyTimer); } });
  },

  unsubscribeWorkerBookings() {
    get()._unsubWorker?.();
    set({ _unsubWorker: null });
  },

  // ── Admin: fetch all bookings ────────────────────────────────────────────────

  async fetchAllBookings() {
    set({ allBookingsLoading: true });
    try {
      const { db } = await import('@/lib/firebase/config');
      const { collection, query, orderBy, getDocs } = await import('firebase/firestore');
      const snap = await getDocs(
        query(collection(db, 'bookings'), orderBy('createdAt', 'desc')),
      );
      set({ allBookings: snap.docs.map(normalizeBooking) });
    } catch (err) {
      console.error('[bookingStore] fetchAllBookings:', err.message);
    } finally {
      set({ allBookingsLoading: false });
    }
  },

  // ── Create booking (customer direct-book, not quote-based) ──────────────────

  async createBooking(data) {
    const { db }                      = await import('@/lib/firebase/config');
    const { collection, addDoc, Timestamp } = await import('firebase/firestore');

    const now    = Timestamp.now();
    const docRef = await addDoc(collection(db, 'bookings'), {
      customerId:    data.customerId,
      customerName:  data.customerName,
      workerId:      data.workerId,
      workerName:    data.workerName,
      categoryId:    data.categoryId,
      categoryName:  data.categoryName,
      description:   data.description,
      scheduledAt:   Timestamp.fromDate(new Date(data.scheduledAt)),
      address:       data.address,
      priceQuoted:   data.priceQuoted,
      basePrice:     data.basePrice     ?? data.priceQuoted,
      platformFee:   data.platformFee   ?? 0,
      gstAmount:     data.gstAmount     ?? 0,
      jobRequestId:  data.jobRequestId  ?? null,
      quoteId:       data.quoteId       ?? null,
      status:        'pending',
      paymentStatus: 'unpaid',
      paymentRef:    null,
      createdAt:     now,
      updatedAt:     now,
    });

    // Notify the worker of a new booking request
    await createNotification(
      data.workerId,
      'booking_new',
      { customerName: data.customerName, categoryName: data.categoryName },
      docRef.id,
    );

    return docRef.id;
  },

  // ── Accept (worker) ──────────────────────────────────────────────────────────

  async acceptBooking(bookingId, booking) {
    const { db }                        = await import('@/lib/firebase/config');
    const { doc, updateDoc, Timestamp } = await import('firebase/firestore');

    await updateDoc(doc(db, 'bookings', bookingId), {
      status:    'accepted',
      updatedAt: Timestamp.now(),
    });

    await createNotification(
      booking.customerId,
      'booking_accepted',
      { workerName: booking.workerName },
      bookingId,
    );
  },

  // ── Reject / decline (worker) ────────────────────────────────────────────────

  async rejectBooking(bookingId, booking) {
    const { db }                        = await import('@/lib/firebase/config');
    const { doc, updateDoc, Timestamp } = await import('firebase/firestore');

    await updateDoc(doc(db, 'bookings', bookingId), {
      status:    'cancelled',
      updatedAt: Timestamp.now(),
    });

    await createNotification(
      booking.customerId,
      'booking_cancelled',
      {
        workerName:        booking.workerName,
        categoryName:      booking.categoryName,
        cancelledByWorker: true,
      },
      bookingId,
    );
  },

  // ── Complete (worker) — with auto-verification at 999 orders ─────────────────

  async completeBooking(bookingId, booking) {
    const { db }                              = await import('@/lib/firebase/config');
    const { doc, updateDoc, runTransaction, Timestamp } =
      await import('firebase/firestore');

    // Mark the booking itself as completed
    await updateDoc(doc(db, 'bookings', bookingId), {
      status:    'completed',
      updatedAt: Timestamp.now(),
    });

    // Atomically increment ordersCompleted and auto-verify if threshold is met
    const workerRef = doc(db, 'workers', booking.workerId);

    await runTransaction(db, async (transaction) => {
      const workerSnap = await transaction.get(workerRef);
      if (!workerSnap.exists()) return;

      const data         = workerSnap.data();
      const currentCount = data.ordersCompleted ?? 0;
      const newCount     = currentCount + 1;

      const AUTO_VERIFY_AT   = 999;
      const shouldAutoVerify = newCount >= AUTO_VERIFY_AT && !data.isVerified;

      const update = {
        ordersCompleted: newCount,
        updatedAt:       Timestamp.now(),
      };

      if (shouldAutoVerify) {
        update.isVerified = true;
        console.info(
          `[auto-verify] Worker ${booking.workerId} auto-verified after ${newCount} orders.`,
        );
      }

      transaction.update(workerRef, update);
    });

    // Notify the customer — non-blocking
    await createNotification(
      booking.customerId,
      'booking_completed',
      { workerName: booking.workerName },
      bookingId,
    );
  },

  // ── Cancel (customer) ────────────────────────────────────────────────────────

  async cancelBooking(bookingId, booking) {
    const { db }                        = await import('@/lib/firebase/config');
    const { doc, updateDoc, Timestamp } = await import('firebase/firestore');

    await updateDoc(doc(db, 'bookings', bookingId), {
      status:    'cancelled',
      updatedAt: Timestamp.now(),
    });

    await createNotification(
      booking.workerId,
      'booking_cancelled',
      {
        categoryName:      booking.categoryName,
        cancelledByWorker: false,
      },
      bookingId,
    );
  },

  // ── Mark as paid (after payment verification) ────────────────────────────────

  async markBookingPaid(bookingId, paymentRef) {
    const { db }                        = await import('@/lib/firebase/config');
    const { doc, updateDoc, Timestamp } = await import('firebase/firestore');

    await updateDoc(doc(db, 'bookings', bookingId), {
      paymentStatus: 'paid',
      paymentRef,
      updatedAt:     Timestamp.now(),
    });
  },
}));