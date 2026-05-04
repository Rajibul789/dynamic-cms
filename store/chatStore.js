import { create } from 'zustand';

/**
 * Chat ID is deterministic: sort both UIDs alphabetically and join with '_'.
 * This means the same two users always share one conversation.
 * @param {string} uid1
 * @param {string} uid2
 * @returns {string}
 */
export function getChatId(uid1, uid2) {
  return [uid1, uid2].sort().join('_');
}

const ts = (v) => v?.toDate?.()?.toISOString?.() ?? v ?? null;

function normalizeMsg(docSnap) {
  const d = docSnap.data();
  return {
    id:            docSnap.id,
    senderId:      d.senderId      ?? '',
    senderName:    d.senderName    ?? '',
    senderRole:    d.senderRole    ?? 'customer',
    text:          d.text          ?? '',
    type:          d.type          ?? 'text',
    // type options: 'text' | 'price_proposal' | 'price_accepted' | 'system' | 'booking_created'
    proposedPrice: d.proposedPrice ?? null,
    isRead:        d.isRead        ?? false,
    createdAt:     ts(d.createdAt),
  };
}

function normalizeChat(docSnap) {
  const d = docSnap.data();
  return {
    id:                    docSnap.id,
    customerId:            d.customerId            ?? '',
    workerId:              d.workerId              ?? '',
    customerName:          d.customerName          ?? '',
    workerName:            d.workerName            ?? '',
    workerCategoryName:    d.workerCategoryName    ?? '',
    workerProfileImageUrl: d.workerProfileImageUrl ?? '',
    status:                d.status                ?? 'active',
    // status: 'active' | 'price_proposed' | 'price_confirmed' | 'booked' | 'closed'
    confirmedPrice:        d.confirmedPrice        ?? null,
    lastMessage:           d.lastMessage           ?? '',
    lastMessageAt:         ts(d.lastMessageAt),
    lastReadAt:            d.lastReadAt            ?? {},
    createdAt:             ts(d.createdAt),
    updatedAt:             ts(d.updatedAt),
  };
}

export const useChatStore = create((set, get) => ({
  // Currently open chat
  activeChatId: null,
  activeChat:   null,
  messages:     [],
  msgsLoading:  false,

  // Chat list (sidebar / pages)
  chats:        [],
  chatsLoading: false,
  totalUnread:  0,

  _unsubMsgs:  null,
  _unsubChat:  null,
  _unsubChats: null,

  // ── Open a chat ───────────────────────────────────────────────────────────

  /**
   * Opens a real-time chat session between self and peer.
   * Creates the Firestore chat doc lazily on first message send.
   *
   * @param {{ selfUid, selfName, selfRole, peerUid, peerName, peerRole,
   *            peerCategoryName, peerProfileImageUrl }} params
   */
  async openChat({
    selfUid, selfName, selfRole,
    peerUid, peerName, peerRole,
    peerCategoryName    = '',
    peerProfileImageUrl = '',
  }) {
    const chatId = getChatId(selfUid, peerUid);

    // Clean up old listeners
    get()._unsubMsgs?.();
    get()._unsubChat?.();

    set({
      activeChatId: chatId,
      activeChat:   null,
      messages:     [],
      msgsLoading:  true,
    });

    const { db } = await import('@/lib/firebase/config');
    const {
      doc, collection, query, orderBy, onSnapshot, limit,
    } = await import('firebase/firestore');

    // Subscribe to the chat document (status, confirmedPrice, etc.)
    const chatUnsub = onSnapshot(
      doc(db, 'chats', chatId),
      (snap) => {
        if (snap.exists()) set({ activeChat: normalizeChat(snap) });
      },
      (err) => console.warn('[chatStore] chat doc sub:', err.message),
    );

    // Subscribe to messages
    const msgsUnsub = onSnapshot(
      query(
        collection(db, 'chats', chatId, 'messages'),
        orderBy('createdAt', 'asc'),
        limit(200),
      ),
      (snap) => {
        set({
          messages:    snap.docs.map(normalizeMsg),
          msgsLoading: false,
        });
        // Mark as read (non-blocking)
        get().markRead(chatId, selfUid);
      },
      (err) => {
        console.error('[chatStore] messages sub:', err.message);
        set({ msgsLoading: false });
      },
    );

    set({
      _unsubMsgs:  () => { msgsUnsub(); chatUnsub(); },
      _unsubChat:  null, // merged into _unsubMsgs above
    });
  },

  closeChat() {
    get()._unsubMsgs?.();
    get()._unsubChat?.();
    set({
      activeChatId: null,
      activeChat:   null,
      messages:     [],
      msgsLoading:  false,
      _unsubMsgs:   null,
      _unsubChat:   null,
    });
  },

  // ── Send message ──────────────────────────────────────────────────────────

  async sendMessage({
    chatId,
    self,  // { uid, name, role }
    peer,  // { uid, name, categoryName?, profileImageUrl? }
    text,
    type          = 'text',
    proposedPrice = null,
  }) {
    const { db } = await import('@/lib/firebase/config');
    const {
      doc, getDoc, setDoc, addDoc, updateDoc,
      collection, Timestamp,
    } = await import('firebase/firestore');

    const now     = Timestamp.now();
    const chatRef = doc(db, 'chats', chatId);
    const snap    = await getDoc(chatRef);

    const isCustomer = self.role === 'customer';

    if (!snap.exists()) {
      // Create chat document on first message
      await setDoc(chatRef, {
        customerId:            isCustomer ? self.uid : peer.uid,
        workerId:              isCustomer ? peer.uid : self.uid,
        customerName:          isCustomer ? self.name : peer.name,
        workerName:            isCustomer ? peer.name : self.name,
        workerCategoryName:    peer.categoryName    ?? '',
        workerProfileImageUrl: peer.profileImageUrl ?? '',
        status:                'active',
        confirmedPrice:        null,
        lastMessage:           text,
        lastMessageAt:         now,
        lastReadAt:            { [self.uid]: now },
        createdAt:             now,
        updatedAt:             now,
      });
    } else {
      await updateDoc(chatRef, {
        lastMessage:              text,
        lastMessageAt:            now,
        updatedAt:                now,
        [`lastReadAt.${self.uid}`]: now,
      });
    }

    // Write the message
    await addDoc(collection(db, 'chats', chatId, 'messages'), {
      senderId:      self.uid,
      senderName:    self.name,
      senderRole:    self.role,
      text,
      type,
      proposedPrice: proposedPrice ?? null,
      isRead:        false,
      createdAt:     now,
    });
  },

  // ── Worker: propose a price ───────────────────────────────────────────────

  async proposePrice({ chatId, self, peer, price }) {
    const priceNum = parseFloat(price);
    if (!priceNum || priceNum <= 0) return;

    const text = `I'm proposing ₹${priceNum.toLocaleString('en-IN')} for this job.`;

    await get().sendMessage({
      chatId, self, peer,
      text,
      type:          'price_proposal',
      proposedPrice: priceNum,
    });

    const { db }                        = await import('@/lib/firebase/config');
    const { doc, updateDoc, Timestamp } = await import('firebase/firestore');
    await updateDoc(doc(db, 'chats', chatId), {
      status:    'price_proposed',
      updatedAt: Timestamp.now(),
    });
  },

  // ── Customer: accept a proposed price ────────────────────────────────────

  async acceptPrice({ chatId, self, peer, price }) {
    const { db } = await import('@/lib/firebase/config');
    const {
      doc, updateDoc, addDoc, collection, Timestamp,
    } = await import('firebase/firestore');

    const now  = Timestamp.now();
    const text = `I accept ₹${price.toLocaleString('en-IN')}. Ready to book!`;

    await addDoc(collection(db, 'chats', chatId, 'messages'), {
      senderId:      self.uid,
      senderName:    self.name,
      senderRole:    self.role,
      text,
      type:          'price_accepted',
      proposedPrice: price,
      isRead:        false,
      createdAt:     now,
    });

    await updateDoc(doc(db, 'chats', chatId), {
      status:            'price_confirmed',
      confirmedPrice:    price,
      lastMessage:       text,
      lastMessageAt:     now,
      updatedAt:         now,
      [`lastReadAt.${self.uid}`]: now,
    });
  },

  // ── Mark chat as read ─────────────────────────────────────────────────────

  async markRead(chatId, userId) {
    try {
      const { db }                        = await import('@/lib/firebase/config');
      const { doc, updateDoc, Timestamp } = await import('firebase/firestore');
      await updateDoc(doc(db, 'chats', chatId), {
        [`lastReadAt.${userId}`]: Timestamp.now(),
      });
    } catch {
      // Non-blocking — never crash for read tracking
    }
  },

  // ── Update chat status after booking ─────────────────────────────────────

  async markChatBooked(chatId) {
    try {
      const { db }                        = await import('@/lib/firebase/config');
      const { doc, updateDoc, addDoc, collection, Timestamp } =
        await import('firebase/firestore');

      const now = Timestamp.now();

      await addDoc(collection(db, 'chats', chatId, 'messages'), {
        senderId:      'system',
        senderName:    'System',
        senderRole:    'system',
        text:          'Booking confirmed! Contact details will be shared after payment.',
        type:          'booking_created',
        proposedPrice: null,
        isRead:        false,
        createdAt:     now,
      });

      await updateDoc(doc(db, 'chats', chatId), {
        status:    'booked',
        updatedAt: now,
      });
    } catch (err) {
      console.warn('[chatStore] markChatBooked:', err.message);
    }
  },

  // ── Subscribe to user's chat list ─────────────────────────────────────────

  async subscribeChats(userId, role) {
    get()._unsubChats?.();
    set({ chatsLoading: true });

    const { db } = await import('@/lib/firebase/config');
    const {
      collection, query, where, orderBy, onSnapshot,
    } = await import('firebase/firestore');

    const field = role === 'worker' ? 'workerId' : 'customerId';

    const unsub = onSnapshot(
      query(
        collection(db, 'chats'),
        where(field, '==', userId),
        orderBy('lastMessageAt', 'desc'),
      ),
      (snap) => {
        const chats = snap.docs.map(normalizeChat);

        // Unread = chats where lastMessage is newer than lastReadAt for this user
        const totalUnread = chats.reduce((sum, chat) => {
          const lastRead = chat.lastReadAt?.[userId];
          const lastMsg  = chat.lastMessageAt;
          if (!lastRead || !lastMsg) return sum + 1;
          return new Date(lastMsg) > new Date(lastRead) ? sum + 1 : sum;
        }, 0);

        set({ chats, totalUnread, chatsLoading: false });
      },
      (err) => {
        console.error('[chatStore] subscribeChats:', err.message);
        set({ chatsLoading: false });
      },
    );

    set({ _unsubChats: () => { unsub(); } });
  },

  unsubscribeChats() {
    get()._unsubChats?.();
    set({ _unsubChats: null, chats: [], totalUnread: 0 });
  },
}));