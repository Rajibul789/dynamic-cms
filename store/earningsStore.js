/**
 * earningsStore.js — Part 7: Worker Earnings System
 *
 * Subscribes to the workerEarnings collection in real-time and provides:
 *   - totalEarnings      — lifetime sum of all paid earnings
 *   - availableBalance   — sum of earnings with status 'available' (OTP verified, not yet withdrawn)
 *   - pendingWithdrawal  — sum of earnings currently in a withdrawal request
 *   - completedWithdrawals — sum of all successfully withdrawn amounts
 *   - earningsList       — individual earning entries for history display
 *
 * Earnings status lifecycle:
 *   locked → (OTP verified) → available → (withdrawal requested) →
 *   pending_withdrawal → (admin approves) → withdrawn
 */

import { create } from 'zustand';

function normalizeEarning(docSnap) {
  const d = docSnap.data();
  return {
    id:           docSnap.id,
    workerId:     d.workerId     ?? '',
    bookingId:    d.bookingId    ?? '',
    customerId:   d.customerId   ?? '',
    customerName: d.customerName ?? '',
    categoryName: d.categoryName ?? '',
    baseAmount:   d.baseAmount   ?? 0,   // amount worker receives
    platformFee:  d.platformFee  ?? 0,
    gstAmount:    d.gstAmount    ?? 0,
    totalPaid:    d.totalPaid    ?? 0,   // total customer paid
    status:       d.status       ?? 'locked',  // locked | available | pending_withdrawal | withdrawn
    paymentRef:   d.paymentRef   ?? null,
    paidAt:       d.paidAt?.toDate?.()?.toISOString()    ?? d.paidAt    ?? null,
    unlockedAt:   d.unlockedAt?.toDate?.()?.toISOString?.() ?? d.unlockedAt ?? null,
    createdAt:    d.createdAt?.toDate?.()?.toISOString?.() ?? d.createdAt ?? null,
  };
}

export const useEarningsStore = create((set, get) => ({
  // ── State ─────────────────────────────────────────────────────────────────
  earningsList:          [],
  earningsLoading:       false,
  earningsError:         null,
  _unsubEarnings:        null,

  // ── Computed getters ───────────────────────────────────────────────────────

  get totalEarnings() {
    return get().earningsList
      .filter((e) => e.status !== 'locked')
      .reduce((sum, e) => sum + (e.baseAmount ?? 0), 0);
  },

  get availableBalance() {
    return get().earningsList
      .filter((e) => e.status === 'available')
      .reduce((sum, e) => sum + (e.baseAmount ?? 0), 0);
  },

  get pendingWithdrawal() {
    return get().earningsList
      .filter((e) => e.status === 'pending_withdrawal')
      .reduce((sum, e) => sum + (e.baseAmount ?? 0), 0);
  },

  get completedWithdrawals() {
    return get().earningsList
      .filter((e) => e.status === 'withdrawn')
      .reduce((sum, e) => sum + (e.baseAmount ?? 0), 0);
  },

  get lockedBalance() {
    return get().earningsList
      .filter((e) => e.status === 'locked')
      .reduce((sum, e) => sum + (e.baseAmount ?? 0), 0);
  },

  // ── Subscribe to worker's earnings ────────────────────────────────────────

  async subscribeEarnings(workerId) {
    if (!workerId) return;

    // Tear down existing listener
    get()._unsubEarnings?.();
    set({ earningsLoading: true, earningsError: null });

    const { db }    = await import('@/lib/firebase/config');
    const {
      collection, query, where, orderBy, onSnapshot,
    } = await import('firebase/firestore');

    const safetyTimer = setTimeout(
      () => set({ earningsLoading: false }),
      6000,
    );

    const unsub = onSnapshot(
      query(
        collection(db, 'workerEarnings'),
        where('workerId', '==', workerId),
        orderBy('createdAt', 'desc'),
      ),
      (snap) => {
        clearTimeout(safetyTimer);
        set({
          earningsList:    snap.docs.map(normalizeEarning),
          earningsLoading: false,
          earningsError:   null,
        });
      },
      (err) => {
        clearTimeout(safetyTimer);
        console.error('[earningsStore] subscribeEarnings:', err.message);
        set({ earningsLoading: false, earningsError: err.message });
      },
    );

    set({ _unsubEarnings: () => { unsub(); clearTimeout(safetyTimer); } });
  },

  unsubscribeEarnings() {
    get()._unsubEarnings?.();
    set({ _unsubEarnings: null, earningsList: [], earningsError: null });
  },

  // ── Helpers ────────────────────────────────────────────────────────────────

  /**
   * Returns earnings grouped by month for the history chart.
   * Only includes 'available' and 'withdrawn' entries (OTP-verified jobs).
   * @param {number} [months=6]
   */
  getMonthlyHistory(months = 6) {
    const list   = get().earningsList;
    const map    = new Map();

    list
      .filter((e) => e.status === 'available' || e.status === 'withdrawn')
      .forEach((e) => {
        const dt    = new Date(e.unlockedAt ?? e.paidAt ?? e.createdAt);
        const key   = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
        const label = dt.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
        map.set(key, {
          label,
          amount: (map.get(key)?.amount ?? 0) + (e.baseAmount ?? 0),
          count:  (map.get(key)?.count  ?? 0) + 1,
        });
      });

    return [...map.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-months)
      .map(([, v]) => v);
  },
}));
