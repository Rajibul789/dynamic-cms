/**
 * Notification types used across the platform.
 *
 * @typedef {'welcome'|'booking_new'|'booking_accepted'|'booking_completed'|
 *           'booking_cancelled'|'review_received'|'category_approved'|
 *           'worker_verified'|'payment_received'|'system'} NotificationType
 */

// ─── Content templates ────────────────────────────────────────────────────────

/**
 * Returns the title, body, and link for a given notification type and context.
 * This is the single source of truth for all notification copy.
 *
 * @param {NotificationType} type
 * @param {object} ctx
 * @returns {{ title: string, body: string, link: string|null }}
 */
export function buildNotificationContent(type, ctx = {}) {
  const templates = {
    welcome: {
      title: ctx.role === 'worker' ? 'Welcome to the platform! 🎉' : 'Welcome aboard! 🎉',
      body:  ctx.role === 'worker'
        ? 'Complete your profile and set your location to start receiving bookings.'
        : 'Browse available workers and book your first service.',
      link: ctx.role === 'worker' ? '/worker-profile' : '/services',
    },

    booking_new: {
      title: 'New Booking Request 📋',
      body:  `${ctx.customerName ?? 'A customer'} has requested your ${ctx.categoryName ?? 'service'}. Review and respond.`,
      link:  '/worker-dashboard',
    },

    booking_accepted: {
      title: 'Booking Accepted ✅',
      body:  `${ctx.workerName ?? 'Your worker'} has accepted your booking. They will arrive as scheduled.`,
      link:  '/customer-dashboard',
    },

    booking_completed: {
      title: 'Job Completed 🏆',
      body:  `Your booking with ${ctx.workerName ?? 'the worker'} is marked complete. Please leave a review!`,
      link:  '/customer-bookings',
    },

    booking_cancelled: {
      title: 'Booking Cancelled ❌',
      body:  ctx.cancelledByWorker
        ? `${ctx.workerName ?? 'The worker'} cancelled your booking. Please find another available worker.`
        : `Your booking for ${ctx.categoryName ?? 'the service'} has been cancelled.`,
      link: ctx.cancelledByWorker ? '/services' : '/customer-bookings',
    },

    review_received: {
      title: 'New Review ⭐',
      body:  `You received a ${ctx.rating ?? 5}-star review${ctx.comment ? `: "${ctx.comment.slice(0, 60)}"` : '.'}`,
      link:  '/worker-dashboard',
    },

    category_approved: {
      title: 'Category Approved ✅',
      body:  `Your suggested category "${ctx.categoryName ?? ''}" has been approved. You are now live!`,
      link:  '/worker-profile',
    },

    worker_verified: {
      title: 'Account Verified 🔵',
      body:  'Your worker account has been verified by our team. Your profile now shows a verified badge.',
      link:  '/worker-dashboard',
    },

    payment_received: {
      title: 'Payment Received 💰',
      body:  `You received a payment of ₹${ctx.amount ?? 0} for ${ctx.categoryName ?? 'your service'}.`,
      link:  '/worker-dashboard',
    },

    system: {
      title: ctx.title ?? 'System Notification',
      body:  ctx.body  ?? '',
      link:  ctx.link  ?? null,
    },
  };

  return templates[type] ?? templates.system;
}

// ─── Create notification ───────────────────────────────────────────────────────

/**
 * Creates a notification document in Firestore for the specified user.
 * Non-blocking — failures are logged but never thrown.
 *
 * @param {string}           userId    — Recipient UID
 * @param {NotificationType} type
 * @param {object}           ctx       — Context for building the message
 * @param {string|null}      relatedId — Optional related entity ID
 */
export async function createNotification(userId, type, ctx = {}, relatedId = null) {
  try {
    const { db }                    = await import('@/lib/firebase/config');
    const { collection, addDoc, Timestamp } = await import('firebase/firestore');

    const content = buildNotificationContent(type, ctx);

    await addDoc(collection(db, 'notifications'), {
      userId,
      type,
      title:     content.title,
      body:      content.body,
      isRead:    false,
      link:      content.link ?? null,
      relatedId: relatedId    ?? null,
      createdAt: Timestamp.now(),
    });
  } catch (err) {
    // Notifications must never crash the main booking/review flow
    console.warn(`[notifications] Failed to create "${type}" for ${userId}:`, err.message);
  }
}

// ─── Real-time subscription ────────────────────────────────────────────────────

/**
 * Subscribes to a user's notifications in real-time.
 * Fires callback immediately with existing notifications, then on every change.
 * Returns an unsubscribe function.
 *
 * @param {string}   userId
 * @param {function} callback  — Receives an array of notification objects
 * @param {number}   [maxItems=30]
 * @returns {function} unsubscribe
 */
export function subscribeNotifications(userId, callback, maxItems = 30) {
  let cleanup = () => {};

  import('@/lib/firebase/config').then(({ db }) => {
    import('firebase/firestore').then(({
      collection, query, where, orderBy, limit, onSnapshot, Timestamp,
    }) => {
      const q = query(
        collection(db, 'notifications'),
        where('userId', '==', userId),
        orderBy('createdAt', 'desc'),
        limit(maxItems),
      );

      const unsub = onSnapshot(q, (snap) => {
        const notifications = snap.docs.map((d) => {
          const data = d.data();
          return {
            id:        d.id,
            userId:    data.userId,
            type:      data.type,
            title:     data.title,
            body:      data.body,
            isRead:    data.isRead    ?? false,
            link:      data.link      ?? null,
            relatedId: data.relatedId ?? null,
            createdAt: data.createdAt instanceof Timestamp
              ? data.createdAt.toDate().toISOString()
              : data.createdAt ?? null,
          };
        });
        callback(notifications);
      });

      cleanup = unsub;
    });
  });

  return () => cleanup();
}

// ─── Mark as read ──────────────────────────────────────────────────────────────

/**
 * Marks a single notification as read.
 * @param {string} notificationId
 */
export async function markAsRead(notificationId) {
  try {
    const { db }             = await import('@/lib/firebase/config');
    const { doc, updateDoc } = await import('firebase/firestore');
    await updateDoc(doc(db, 'notifications', notificationId), { isRead: true });
  } catch (err) {
    console.warn('[notifications] markAsRead failed:', err.message);
  }
}

/**
 * Marks ALL unread notifications as read for a user.
 * Uses a batch write for efficiency — one round-trip regardless of count.
 * @param {string} userId
 */
export async function markAllAsRead(userId) {
  try {
    const { db } = await import('@/lib/firebase/config');
    const {
      collection, query, where, getDocs, writeBatch, doc,
    } = await import('firebase/firestore');

    const q    = query(
      collection(db, 'notifications'),
      where('userId', '==', userId),
      where('isRead', '==', false),
    );
    const snap = await getDocs(q);
    if (snap.empty) return;

    const batch = writeBatch(db);
    snap.docs.forEach((d) =>
      batch.update(doc(db, 'notifications', d.id), { isRead: true }),
    );
    await batch.commit();
  } catch (err) {
    console.warn('[notifications] markAllAsRead failed:', err.message);
  }
}