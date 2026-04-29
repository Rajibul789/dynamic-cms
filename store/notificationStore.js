import { create }               from 'zustand';
import {
  subscribeNotifications,
  markAsRead,
  markAllAsRead,
} from '@/lib/notifications';

export const useNotificationStore = create((set, get) => ({
  notifications: [],
  unreadCount:   0,
  isLoading:     true,
  _unsub:        null,

  /**
   * Starts a real-time subscription for the given user.
   * Call this immediately after successful login.
   *
   * @param {string} userId
   */
  subscribe(userId) {
    // Tear down any existing subscription
    get()._unsub?.();
    set({ isLoading: true });

    const unsub = subscribeNotifications(userId, (notifications) => {
      set({
        notifications,
        unreadCount: notifications.filter((n) => !n.isRead).length,
        isLoading:   false,
      });
    });

    set({ _unsub: unsub });
  },

  /**
   * Stops the real-time subscription.
   * Call this on logout or when the component unmounts.
   */
  unsubscribe() {
    get()._unsub?.();
    set({
      _unsub:        null,
      notifications: [],
      unreadCount:   0,
      isLoading:     false,
    });
  },

  /**
   * Marks a single notification as read.
   * Optimistically updates local state before Firestore confirms.
   * @param {string} notificationId
   */
  async markRead(notificationId) {
    // Optimistic update
    set((s) => ({
      notifications: s.notifications.map((n) =>
        n.id === notificationId ? { ...n, isRead: true } : n,
      ),
      unreadCount: Math.max(0, s.unreadCount - 1),
    }));
    // Persist to Firestore
    await markAsRead(notificationId);
  },

  /**
   * Marks all notifications as read for the given user.
   * Optimistic update + batch Firestore write.
   * @param {string} userId
   */
  async markAllRead(userId) {
    // Optimistic update
    set((s) => ({
      notifications: s.notifications.map((n) => ({ ...n, isRead: true })),
      unreadCount:   0,
    }));
    // Batch Firestore write
    await markAllAsRead(userId);
  },
}));