'use client';

import { useEffect, useState }   from 'react';
import Link                      from 'next/link';
import { usePublicAuthStore }    from '@/store/publicAuthStore';
import { useChatStore }          from '@/store/chatStore';
import ChatModal                 from '@/components/public/ChatModal';
import LoadingSpinner            from '@/components/shared/LoadingSpinner';

function timeAgo(iso) {
  if (!iso) return '';
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60_000);
  if (mins < 1)  return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs  < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

const STATUS_LABELS = {
  active:           { label: 'Active',           cls: 'bg-blue-100   text-blue-700'   },
  price_proposed:   { label: 'Price Proposed',   cls: 'bg-amber-100  text-amber-700'  },
  price_confirmed:  { label: 'Price Confirmed',  cls: 'bg-green-100  text-green-700'  },
  booked:           { label: 'Booked',           cls: 'bg-purple-100 text-purple-700' },
  closed:           { label: 'Closed',           cls: 'bg-gray-100   text-gray-500'   },
};

export default function CustomerChatsPage() {
  const { user }                                        = usePublicAuthStore();
  const { chats, chatsLoading, subscribeChats, unsubscribeChats } = useChatStore();
  const [selectedChat, setSelectedChat]                = useState(null);

  useEffect(() => {
    if (user?.uid) subscribeChats(user.uid, 'customer');
    return () => unsubscribeChats();
  }, [user?.uid]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 py-8 space-y-6">

      <div>
        <Link href="/customer-dashboard"
              className="text-sm text-gray-400 hover:text-gray-600 mb-2 inline-block">
          ← Dashboard
        </Link>
        <h1 className="text-2xl font-bold text-gray-900">My Chats</h1>
        <p className="text-gray-400 text-sm mt-0.5">
          {chats.length} conversation{chats.length !== 1 ? 's' : ''}
        </p>
      </div>

      {chatsLoading ? (
        <div className="flex justify-center py-16">
          <LoadingSpinner size="lg" label="Loading chats…" />
        </div>
      ) : chats.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm
                        p-12 text-center">
          <svg className="w-12 h-12 text-gray-200 mx-auto mb-3" fill="none"
               viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
            <path strokeLinecap="round" strokeLinejoin="round"
              d="M8.625 12a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0H8.25m4.125 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0H12m4.125 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0h-.375M21 12c0 4.556-4.03 8.25-9 8.25a9.764 9.764 0 01-2.555-.337..." />
          </svg>
          <p className="font-semibold text-gray-500">No chats yet</p>
          <p className="text-gray-400 text-sm mt-1">
            Start a conversation by clicking "Chat" on a worker's profile.
          </p>
          <Link href="/services"
                className="mt-4 inline-block px-5 py-2.5 bg-blue-600 text-white
                           font-semibold text-sm rounded-xl hover:bg-blue-700 transition-colors">
            Browse Workers
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {chats.map((chat) => {
            const isUnread =
              chat.lastReadAt?.[user.uid] &&
              chat.lastMessageAt &&
              new Date(chat.lastMessageAt) > new Date(chat.lastReadAt[user.uid]);

            const statusInfo = STATUS_LABELS[chat.status] ?? STATUS_LABELS.active;

            // Build peer object for ChatModal
            const peerForModal = {
              uid:             chat.workerId,
              id:              chat.workerId,
              name:            chat.workerName,
              categoryName:    chat.workerCategoryName,
              profileImageUrl: chat.workerProfileImageUrl,
            };

            return (
              <button
                key={chat.id}
                onClick={() => setSelectedChat(peerForModal)}
                className="w-full bg-white rounded-2xl border border-gray-100 shadow-sm
                           p-4 flex items-center gap-4 text-left hover:shadow-md
                           hover:border-blue-200 transition-all duration-150"
              >
                {/* Avatar */}
                <div className="w-12 h-12 rounded-xl overflow-hidden bg-gray-100 shrink-0">
                  {chat.workerProfileImageUrl ? (
                    <img src={chat.workerProfileImageUrl} alt={chat.workerName}
                         className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center
                                    bg-blue-50 text-blue-600 font-bold">
                      {(chat.workerName || 'W')[0].toUpperCase()}
                    </div>
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-0.5">
                    <p className={`font-semibold truncate ${isUnread ? 'text-gray-900' : 'text-gray-700'}`}>
                      {chat.workerName}
                    </p>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold
                                      shrink-0 ${statusInfo.cls}`}>
                      {statusInfo.label}
                    </span>
                  </div>
                  <p className="text-gray-400 text-xs">{chat.workerCategoryName}</p>
                  {chat.lastMessage && (
                    <p className={`text-sm truncate mt-0.5
                                   ${isUnread ? 'text-gray-800 font-medium' : 'text-gray-400'}`}>
                      {chat.lastMessage}
                    </p>
                  )}
                </div>

                <div className="flex flex-col items-end gap-1 shrink-0">
                  <p className="text-gray-300 text-xs">{timeAgo(chat.lastMessageAt)}</p>
                  {isUnread && (
                    <span className="w-2.5 h-2.5 rounded-full bg-blue-500" />
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Chat modal */}
      {selectedChat && (
        <ChatModal
          peer={selectedChat}
          onClose={() => setSelectedChat(null)}
        />
      )}
    </div>
  );
}