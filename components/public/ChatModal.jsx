'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { useChatStore, getChatId }                  from '@/store/chatStore';
import { usePublicAuthStore }                        from '@/store/publicAuthStore';
import { validateChatMessage }                       from '@/lib/piiFilter';
import { useToast }                                  from '@/components/shared/Toast';
import { formatPrice }                               from '@/lib/pricing';
import BookingModal                                  from '@/components/public/BookingModal';
import {
  CloseIcon, SpinnerIcon, CheckIcon, WarningIcon,
}                                                    from '@/components/icons';

// ── Helpers ───────────────────────────────────────────────────────────────────
function timeStr(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleTimeString('en-IN', {
    hour: '2-digit', minute: '2-digit',
  });
}

// ── Message bubble ────────────────────────────────────────────────────────────
function Bubble({ msg, isSelf }) {
  const time = timeStr(msg.createdAt);

  // System messages (centered)
  if (msg.type === 'system' || msg.type === 'booking_created') {
    return (
      <div className="flex justify-center my-3">
        <span className="px-4 py-1.5 bg-gray-100 text-gray-500 text-xs rounded-full
                         max-w-[85%] text-center leading-relaxed">
          {msg.text}
        </span>
      </div>
    );
  }

  // Price proposal
  if (msg.type === 'price_proposal') {
    return (
      <div className={`flex ${isSelf ? 'justify-end' : 'justify-start'} mb-3`}>
        <div
          className={`max-w-[80%] rounded-2xl px-4 py-3 space-y-1.5
                      ${isSelf
                        ? 'bg-blue-600 text-white rounded-br-sm'
                        : 'bg-white border-2 border-blue-200 rounded-bl-sm'}`}
        >
          <p className={`text-xs font-semibold uppercase tracking-wide
                         ${isSelf ? 'text-blue-200' : 'text-blue-500'}`}>
            Price Proposal
          </p>
          <p className={`text-2xl font-extrabold ${isSelf ? 'text-white' : 'text-blue-700'}`}>
            {formatPrice(msg.proposedPrice ?? 0)}
          </p>
          <p className={`text-xs ${isSelf ? 'text-blue-300' : 'text-gray-400'}`}>
            {msg.text}
          </p>
          <p className={`text-[10px] text-right ${isSelf ? 'text-blue-300' : 'text-gray-300'}`}>
            {time}
          </p>
        </div>
      </div>
    );
  }

  // Price accepted
  if (msg.type === 'price_accepted') {
    return (
      <div className={`flex ${isSelf ? 'justify-end' : 'justify-start'} mb-3`}>
        <div
          className={`max-w-[80%] rounded-2xl px-4 py-3 space-y-1
                      ${isSelf
                        ? 'bg-green-600 text-white rounded-br-sm'
                        : 'bg-green-50 border-2 border-green-300 rounded-bl-sm'}`}
        >
          <div className="flex items-center gap-1.5">
            <CheckIcon className={`w-4 h-4 ${isSelf ? 'text-green-200' : 'text-green-600'}`} />
            <p className={`text-xs font-semibold ${isSelf ? 'text-green-200' : 'text-green-600'}`}>
              Price Accepted
            </p>
          </div>
          <p className={`text-2xl font-extrabold ${isSelf ? 'text-white' : 'text-green-700'}`}>
            {formatPrice(msg.proposedPrice ?? 0)}
          </p>
          <p className={`text-[10px] text-right ${isSelf ? 'text-green-300' : 'text-gray-300'}`}>
            {time}
          </p>
        </div>
      </div>
    );
  }

  // Normal text
  return (
    <div className={`flex ${isSelf ? 'justify-end' : 'justify-start'} mb-2`}>
      <div
        className={`max-w-[80%] rounded-2xl px-4 py-2.5
                    ${isSelf
                      ? 'bg-blue-600 text-white rounded-br-sm'
                      : 'bg-white border border-gray-100 text-gray-900 shadow-sm rounded-bl-sm'}`}
      >
        <p className="text-sm leading-relaxed">{msg.text}</p>
        <p className={`text-[10px] mt-0.5 text-right
                       ${isSelf ? 'text-blue-300' : 'text-gray-300'}`}>
          {time}
        </p>
      </div>
    </div>
  );
}

// ── Main ChatModal ─────────────────────────────────────────────────────────────
/**
 * @param {{
 *   peer:    object   — the worker (when customer opens) or customer (when worker opens)
 *   onClose: () => void
 * }} props
 */
export default function ChatModal({ peer, onClose }) {
  const { user }    = usePublicAuthStore();
  const {
    activeChatId, activeChat, messages, msgsLoading,
    openChat, closeChat, sendMessage, proposePrice, acceptPrice, markChatBooked,
  }                 = useChatStore();
  const toast       = useToast((s) => s.show);

  const [text,            setText]           = useState('');
  const [sending,         setSending]        = useState(false);
  const [piiWarning,      setPIIWarning]     = useState('');
  const [showPriceInput,  setShowPriceInput] = useState(false);
  const [priceInput,      setPriceInput]     = useState('');
  const [showBooking,     setShowBooking]    = useState(false);

  const msgsEndRef = useRef(null);
  const textRef    = useRef(null);

  const isWorker   = user?.role === 'worker';
  const isCustomer = user?.role === 'customer';
  const chatId     = user && peer ? getChatId(user.uid, peer.uid ?? peer.id) : null;

  // Open chat session
  useEffect(() => {
    if (!user || !peer) return;
    openChat({
      selfUid:             user.uid,
      selfName:            user.name,
      selfRole:            user.role,
      peerUid:             peer.uid ?? peer.id,
      peerName:            peer.name,
      peerRole:            isWorker ? 'customer' : 'worker',
      peerCategoryName:    peer.categoryName    ?? '',
      peerProfileImageUrl: peer.profileImageUrl ?? '',
    });
    return () => closeChat();
  }, [user?.uid, peer?.uid ?? peer?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Scroll to bottom on new messages
  useEffect(() => {
    msgsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Focus input
  useEffect(() => {
    setTimeout(() => textRef.current?.focus(), 300);
  }, []);

  const self = user
    ? { uid: user.uid, name: user.name, role: user.role }
    : null;

  const peerObj = peer
    ? {
        uid:             peer.uid ?? peer.id,
        name:            peer.name,
        categoryName:    peer.categoryName    ?? '',
        profileImageUrl: peer.profileImageUrl ?? '',
      }
    : null;

  async function handleSend() {
    const trimmed = text.trim();
    if (!trimmed || sending || !chatId || !self || !peerObj) return;

    // ── PII check — message is BLOCKED before it reaches Firestore ──────────
    const { safe, warning } = validateChatMessage(trimmed);
    if (!safe) {
      setPIIWarning(warning ?? 'Personal information is not allowed before booking.');
      setTimeout(() => setPIIWarning(''), 6000);
      return;
    }

    setPIIWarning('');
    setSending(true);

    try {
      await sendMessage({ chatId, self, peer: peerObj, text: trimmed, type: 'text' });
      setText('');
    } catch (err) {
      toast(err.message ?? 'Message failed to send.', 'error');
    } finally {
      setSending(false);
    }
  }

  async function handleProposePrice() {
    const price = parseFloat(priceInput);
    if (!price || price <= 0 || !chatId || !self || !peerObj) return;

    setSending(true);
    try {
      await proposePrice({ chatId, self, peer: peerObj, price });
      setShowPriceInput(false);
      setPriceInput('');
    } catch (err) {
      toast(err.message ?? 'Failed to propose price.', 'error');
    } finally {
      setSending(false);
    }
  }

  async function handleAcceptPrice(price) {
    if (!chatId || !self || !peerObj) return;
    setSending(true);
    try {
      await acceptPrice({ chatId, self, peer: peerObj, price });
    } catch (err) {
      toast(err.message ?? 'Failed to accept price.', 'error');
    } finally {
      setSending(false);
    }
  }

  function handleKeyDown(e) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  }

  // Latest pending price proposal
  const latestProposal = [...messages]
    .reverse()
    .find((m) => m.type === 'price_proposal');

  const chatStatus    = activeChat?.status    ?? 'active';
  const confirmedPrice = activeChat?.confirmedPrice;

  // Worker object for BookingModal (with confirmed price)
  const workerForBooking = peer
    ? {
        ...peer,
        id:           peer.uid ?? peer.id,
        startingPrice: confirmedPrice ?? peer.startingPrice ?? peer.pricePerHour ?? 0,
      }
    : null;

  if (!user || !peer) return null;

  return (
    <>
      <div
        className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm
                   flex items-end sm:items-center justify-center p-0 sm:p-4"
        onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      >
        <div className="bg-white w-full sm:max-w-lg sm:rounded-2xl shadow-2xl
                        flex flex-col h-[90vh] sm:h-[600px] overflow-hidden">

          {/* ── Header ──────────────────────────────────────────────── */}
          <div className="flex items-center gap-3 px-4 py-3.5 border-b border-gray-100
                          bg-white shrink-0">
            <div className="w-10 h-10 rounded-xl overflow-hidden bg-gray-100 shrink-0">
              {peer.profileImageUrl ? (
                <img src={peer.profileImageUrl} alt={peer.name}
                     className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full flex items-center justify-center
                                bg-blue-50 text-blue-600 font-bold text-sm">
                  {(peer.name || 'P')[0].toUpperCase()}
                </div>
              )}
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-bold text-gray-900 truncate">{peer.name}</p>
              <p className="text-gray-400 text-xs">{peer.categoryName}</p>
            </div>

            {/* Chat status */}
            {chatStatus === 'price_confirmed' && (
              <span className="px-2.5 py-0.5 rounded-full bg-green-100 text-green-700
                               text-xs font-semibold shrink-0">
                Price Agreed
              </span>
            )}
            {chatStatus === 'booked' && (
              <span className="px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-700
                               text-xs font-semibold shrink-0">
                Booked
              </span>
            )}

            <button
              onClick={onClose}
              className="p-2 rounded-xl text-gray-400 hover:bg-gray-100 transition-colors"
            >
              <CloseIcon className="w-5 h-5" />
            </button>
          </div>

          {/* ── PII warning ──────────────────────────────────────────── */}
          {piiWarning && (
            <div className="px-4 py-2.5 bg-red-50 border-b border-red-100
                            flex items-start gap-2 shrink-0 animate-fade-in">
              <WarningIcon className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
              <p className="text-red-700 text-xs leading-relaxed">{piiWarning}</p>
            </div>
          )}

          {/* ── Privacy notice ───────────────────────────────────────── */}
          <div className="px-4 py-2 bg-amber-50 border-b border-amber-100 shrink-0">
            <p className="text-amber-700 text-[11px] leading-relaxed">
              Personal contact info (phone, email, documents) is blocked until
              booking is confirmed and payment is made.
            </p>
          </div>

          {/* ── Messages ─────────────────────────────────────────────── */}
          <div className="flex-1 overflow-y-auto px-4 py-4 bg-gray-50">
            {msgsLoading ? (
              <div className="flex justify-center pt-10">
                <SpinnerIcon className="w-6 h-6 text-gray-300" />
              </div>
            ) : messages.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full text-center">
                <div className="w-16 h-16 bg-blue-50 rounded-2xl flex items-center
                                justify-center mb-3">
                  <svg className="w-8 h-8 text-blue-300" fill="none"
                       viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                    <path strokeLinecap="round" strokeLinejoin="round"
                      d="M8.625 12a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0H8.25m4.125 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0H12m4.125 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0h-.375M21 12c0 4.556-4.03 8.25-9 8.25a9.764 9.764 0 01-2.555-.337A5.972 5.972 0 015.41 20.97a5.969 5.969 0 01-.474-.065 4.48 4.48 0 00.978-2.025c.09-.457-.133-.901-.467-1.226C3.93 16.178 3 14.189 3 12c0-4.556 4.03-8.25 9-8.25s9 3.694 9 8.25z" />
                  </svg>
                </div>
                <p className="font-semibold text-gray-500">Start the conversation</p>
                <p className="text-gray-400 text-sm mt-1 max-w-xs leading-relaxed">
                  {isCustomer
                    ? 'Describe your job and discuss the price before booking.'
                    : 'Ask about the job details, then propose your price.'}
                </p>
              </div>
            ) : (
              messages.map((msg) => (
                <Bubble
                  key={msg.id}
                  msg={msg}
                  isSelf={msg.senderId === user.uid}
                />
              ))
            )}

            {/* ── Accept price prompt (customer, when price is proposed) ── */}
            {isCustomer &&
              latestProposal &&
              chatStatus === 'price_proposed' && (
                <div className="bg-blue-50 border border-blue-200 rounded-2xl p-4
                                space-y-3 mt-3">
                  <div>
                    <p className="font-bold text-blue-900 text-sm">
                      Price Proposed by {peer.name}
                    </p>
                    <p className="text-3xl font-extrabold text-blue-700">
                      {formatPrice(latestProposal.proposedPrice ?? 0)}
                    </p>
                  </div>
                  <button
                    onClick={() =>
                      handleAcceptPrice(latestProposal.proposedPrice ?? 0)
                    }
                    disabled={sending}
                    className="w-full py-3 bg-green-600 hover:bg-green-700 text-white
                               font-bold rounded-xl transition-colors disabled:opacity-50
                               flex items-center justify-center gap-2"
                  >
                    <CheckIcon className="w-4 h-4" />
                    Accept Price
                  </button>
                </div>
              )}

            {/* ── Book with confirmed price (customer) ─────────────────── */}
            {isCustomer &&
              chatStatus === 'price_confirmed' &&
              confirmedPrice && (
                <div className="bg-green-50 border border-green-300 rounded-2xl p-4
                                space-y-3 mt-3">
                  <div>
                    <p className="font-bold text-green-900 text-sm">
                      Price Agreed!
                    </p>
                    <p className="text-3xl font-extrabold text-green-700">
                      {formatPrice(confirmedPrice)}
                    </p>
                    <p className="text-green-600 text-xs mt-0.5">
                      You and {peer.name} have agreed on this amount.
                    </p>
                  </div>
                  <button
                    onClick={() => setShowBooking(true)}
                    className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white
                               font-bold rounded-xl transition-colors flex items-center
                               justify-center gap-2"
                  >
                    Book Now — {formatPrice(confirmedPrice)}
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24"
                         stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round"
                        d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" />
                    </svg>
                  </button>
                </div>
              )}

            <div ref={msgsEndRef} />
          </div>

          {/* ── Price proposal input (worker) ────────────────────────── */}
          {isWorker && showPriceInput && (
            <div className="px-4 py-3 bg-blue-50 border-t border-blue-100
                            flex items-center gap-2 shrink-0">
              <div className="flex-1 flex items-center gap-2 bg-white border
                              border-blue-200 rounded-xl px-3 py-2">
                <span className="text-gray-500 font-semibold">₹</span>
                <input
                  type="number"
                  value={priceInput}
                  onChange={(e) => setPriceInput(e.target.value)}
                  placeholder="Enter your price"
                  className="flex-1 text-sm outline-none text-gray-900"
                  autoFocus
                  min="1"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleProposePrice();
                  }}
                />
              </div>
              <button
                onClick={handleProposePrice}
                disabled={!priceInput || sending}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white
                           font-semibold text-sm rounded-xl transition-colors
                           disabled:opacity-50"
              >
                {sending ? '…' : 'Propose'}
              </button>
              <button
                onClick={() => { setShowPriceInput(false); setPriceInput(''); }}
                className="p-2 text-gray-400 hover:text-gray-600"
              >
                <CloseIcon className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* ── Input area ───────────────────────────────────────────── */}
          <div className="px-4 py-3 border-t border-gray-100 bg-white shrink-0 space-y-2">

            {/* Worker: propose price button */}
            {isWorker &&
              !showPriceInput &&
              chatStatus !== 'price_confirmed' &&
              chatStatus !== 'booked' && (
                <button
                  onClick={() => setShowPriceInput(true)}
                  className="w-full py-2 border-2 border-blue-200 text-blue-600 text-sm
                             font-semibold rounded-xl hover:bg-blue-50 transition-colors
                             flex items-center justify-center gap-2"
                >
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24"
                       stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round"
                      d="M12 6v12m-3-2.818l.879.659c1.171.879 3.07.879 4.242 0 1.172-.879 1.172-2.303 0-3.182C13.536 12.219 12.768 12 12 12c-.725 0-1.45-.22-2.003-.659-1.106-.879-1.106-2.303 0-3.182s2.9-.879 4.006 0l.415.33M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  Propose a Price
                </button>
              )}

            {/* Text input row */}
            <div className="flex items-end gap-2">
              <textarea
                ref={textRef}
                value={text}
                onChange={(e) => { setText(e.target.value); setPIIWarning(''); }}
                onKeyDown={handleKeyDown}
                placeholder={
                  chatStatus === 'booked'
                    ? 'Booking confirmed — contact details shared after payment.'
                    : 'Type a message…'
                }
                className="flex-1 resize-none rounded-xl border border-gray-200
                           px-4 py-2.5 text-sm text-gray-900 placeholder-gray-400
                           focus:outline-none focus:ring-2 focus:ring-blue-500
                           max-h-24"
                rows={1}
                disabled={chatStatus === 'booked'}
              />
              <button
                onClick={handleSend}
                disabled={!text.trim() || sending || chatStatus === 'booked'}
                className="p-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl
                           transition-colors disabled:opacity-40 shrink-0"
                aria-label="Send"
              >
                {sending ? (
                  <SpinnerIcon className="w-5 h-5" />
                ) : (
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24"
                       stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round"
                      d="M6 12L3.269 3.126A59.768 59.768 0 0121.485 12 59.77 59.77 0 013.269 20.876L5.999 12zm0 0h7.5" />
                  </svg>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Booking modal opened from chat with confirmed price */}
      {showBooking && workerForBooking && confirmedPrice && (
        <BookingModal
          worker={workerForBooking}
          confirmedPrice={confirmedPrice}
          onClose={async () => {
            setShowBooking(false);
            // Mark the chat as booked after booking is confirmed
            if (chatId) await markChatBooked(chatId);
            onClose();
          }}
        />
      )}
    </>
  );
}