'use client';

import { useEffect, useState }         from 'react';
import { useNotificationStore }        from '@/store/notificationStore';
import { usePublicAuthStore }          from '@/store/publicAuthStore';

// Time-ago formatter
function timeAgo(iso) {
  if (!iso) return '';
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60_000);
  if (mins < 1)   return 'just now';
  if (mins < 60)  return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24)   return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

const TYPE_ICONS = {
  welcome:           '👋',
  booking_new:       '📋',
  booking_accepted:  '✅',
  booking_completed: '🏆',
  booking_cancelled: '❌',
  review_received:   '⭐',
  category_approved: '✅',
  worker_verified:   '🔵',
  payment_received:  '💰',
  system:            'ℹ️',
};

export default function NotificationBell() {
  const { user }  = usePublicAuthStore();
  const {
    notifications, unreadCount,
    subscribe, unsubscribe,
    markRead, markAllRead,
  } = useNotificationStore();

  const [open, setOpen] = useState(false);

  // Subscribe when user logs in, unsubscribe on logout
  useEffect(() => {
    if (user?.uid) {
      subscribe(user.uid);
    } else {
      unsubscribe();
    }
    return () => unsubscribe();
  }, [user?.uid]); // eslint-disable-line react-hooks/exhaustive-deps

  // Close dropdown when clicking outside
  useEffect(() => {
    if (!open) return;
    const handler = (e) => {
      if (!e.target.closest('[data-notification-bell]')) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  if (!user) return null;

  return (
    <div className="relative" data-notification-bell>

      {/* Bell button */}
      <button
        onClick={() => setOpen((o) => !o)}
        className="relative p-2.5 rounded-xl text-gray-500 hover:text-gray-700
                   hover:bg-gray-100 transition-colors"
        aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ''}`}
      >
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24"
             stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round"
            d="M14.857 17.082a23.848 23.848 0 005.454-1.31A8.967 8.967 0 0118 9.75v-.7V9A6 6 0 006 9v.75a8.967 8.967 0 01-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 01-5.714 0m5.714 0a3 3 0 11-5.714 0" />
        </svg>

        {/* Unread count badge */}
        {unreadCount > 0 && (
          <span className="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1
                           bg-red-500 text-white text-[10px] font-bold rounded-full
                           flex items-center justify-center animate-bounce-in">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {/* Dropdown */}
      {open && (
        <div
          className="absolute right-0 top-full mt-2 w-80 bg-white border border-gray-100
                     rounded-2xl shadow-2xl z-50 overflow-hidden animate-fade-in-up"
        >
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3.5 border-b border-gray-100">
            <h3 className="font-bold text-gray-900 text-sm">Notifications</h3>
            {unreadCount > 0 && (
              <button
                onClick={() => markAllRead(user.uid)}
                className="text-xs font-semibold text-blue-600 hover:text-blue-800 transition-colors"
              >
                Mark all as read
              </button>
            )}
          </div>

          {/* Notification list */}
          <div className="max-h-80 overflow-y-auto">
            {notifications.length === 0 ? (
              <div className="px-4 py-10 text-center">
                <p className="text-4xl mb-2">🔔</p>
                <p className="text-gray-400 text-sm">No notifications yet</p>
              </div>
            ) : (
              notifications.map((n) => (
                <button
                  key={n.id}
                  onClick={() => {
                    if (!n.isRead) markRead(n.id);
                    if (n.link) window.location.href = n.link;
                    setOpen(false);
                  }}
                  className={`w-full text-left flex items-start gap-3 px-4 py-3.5
                              border-b border-gray-50 last:border-0 transition-colors
                              ${!n.isRead
                                ? 'bg-blue-50 hover:bg-blue-100'
                                : 'hover:bg-gray-50'}`}
                >
                  {/* Type icon */}
                  <span className="text-xl shrink-0 mt-0.5">
                    {TYPE_ICONS[n.type] ?? '🔔'}
                  </span>

                  {/* Content */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <p className={`text-sm font-semibold leading-snug
                                     ${!n.isRead ? 'text-blue-900' : 'text-gray-800'}`}>
                        {n.title}
                      </p>
                      {!n.isRead && (
                        <span className="w-2 h-2 rounded-full bg-blue-500 shrink-0 mt-1" />
                      )}
                    </div>
                    <p className="text-gray-500 text-xs mt-0.5 leading-relaxed line-clamp-2">
                      {n.body}
                    </p>
                    <p className="text-gray-300 text-[10px] mt-1">
                      {timeAgo(n.createdAt)}
                    </p>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}