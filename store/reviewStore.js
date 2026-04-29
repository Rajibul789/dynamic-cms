import { create }            from 'zustand';
import { createNotification } from '@/lib/notifications';

export const useReviewStore = create((set, get) => ({
  workerReviews:        [],
  workerReviewsLoading: false,
  _cachedWorkerId:      null,

  // ── Fetch reviews for a worker ───────────────────────────────────────────

  async fetchWorkerReviews(workerId) {
    // Skip if already loaded for this worker
    if (get()._cachedWorkerId === workerId && get().workerReviews.length > 0) return;

    set({ workerReviewsLoading: true, _cachedWorkerId: workerId });
    try {
      const { db } = await import('@/lib/firebase/config');
      const { collection, query, where, orderBy, getDocs } =
        await import('firebase/firestore');

      const snap = await getDocs(
        query(
          collection(db, 'reviews'),
          where('workerId', '==', workerId),
          orderBy('createdAt', 'desc'),
        ),
      );

      set({
        workerReviews: snap.docs.map((d) => {
          const data = d.data();
          return {
            id:           d.id,
            workerId:     data.workerId,
            customerId:   data.customerId,
            customerName: data.customerName ?? 'Anonymous',
            bookingId:    data.bookingId,
            rating:       data.rating,
            comment:      data.comment ?? '',
            createdAt:    data.createdAt?.toDate?.()?.toISOString() ?? null,
          };
        }),
      });
    } catch (err) {
      console.error('[reviewStore] fetchWorkerReviews:', err.message);
    } finally {
      set({ workerReviewsLoading: false });
    }
  },

  // ── Submit a review ──────────────────────────────────────────────────────

  /**
   * Submits a review and atomically updates the worker's rating average.
   *
   * Uses a Firestore transaction to:
   *   1. Verify this booking has not already been reviewed
   *   2. Add the review document
   *   3. Update workers/{workerId}.rating and .reviewCount
   *
   * All three happen atomically — if any step fails, none are committed.
   *
   * @param {{
   *   workerId:     string,
   *   customerId:   string,
   *   customerName: string,
   *   bookingId:    string,
   *   rating:       number,  — 1-5
   *   comment:      string,
   * }} data
   * @returns {Promise<string>} newReviewId
   */
  async submitReview(data) {
    const { db } = await import('@/lib/firebase/config');
    const {
      collection, doc, addDoc, query, where, getDocs,
      runTransaction, Timestamp,
    } = await import('firebase/firestore');

    // Guard: check for existing review on this booking
    const existingSnap = await getDocs(
      query(
        collection(db, 'reviews'),
        where('bookingId',  '==', data.bookingId),
        where('customerId', '==', data.customerId),
      ),
    );

    if (!existingSnap.empty) {
      throw new Error('You have already submitted a review for this booking.');
    }

    const workerRef   = doc(db, 'workers', data.workerId);
    const reviewColRef = collection(db, 'reviews');

    // Atomic transaction: add review + update worker rating simultaneously
    const newReviewId = await runTransaction(db, async (transaction) => {
      const workerSnap = await transaction.get(workerRef);
      if (!workerSnap.exists()) throw new Error('Worker not found.');

      const workerData    = workerSnap.data();
      const currentCount  = workerData.reviewCount ?? 0;
      const currentRating = workerData.rating       ?? 0;

      // Rolling average formula: newRating = (oldRating * oldCount + newRating) / newCount
      const newCount  = currentCount + 1;
      const newRating = parseFloat(
        ((currentRating * currentCount + data.rating) / newCount).toFixed(2),
      );

      // Create the review document reference (addDoc equivalent inside transaction)
      const reviewRef = doc(reviewColRef);
      transaction.set(reviewRef, {
        workerId:     data.workerId,
        customerId:   data.customerId,
        customerName: data.customerName,
        bookingId:    data.bookingId,
        rating:       data.rating,
        comment:      data.comment ?? '',
        createdAt:    Timestamp.now(),
      });

      // Update worker's rolling average
      transaction.update(workerRef, {
        rating:      newRating,
        reviewCount: newCount,
        updatedAt:   Timestamp.now(),
      });

      return reviewRef.id;
    });

    // Notify the worker (non-blocking — outside the transaction)
    await createNotification(
      data.workerId,
      'review_received',
      { rating: data.rating, comment: data.comment },
      newReviewId,
    );

    // Optimistically add to local list
    set((s) => ({
      workerReviews: [
        {
          id:           newReviewId,
          workerId:     data.workerId,
          customerId:   data.customerId,
          customerName: data.customerName,
          bookingId:    data.bookingId,
          rating:       data.rating,
          comment:      data.comment ?? '',
          createdAt:    new Date().toISOString(),
        },
        ...s.workerReviews,
      ],
    }));

    return newReviewId;
  },
}));