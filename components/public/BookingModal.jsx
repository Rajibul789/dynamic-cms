'use client';

import { useState, useEffect }     from 'react';
import { useForm }                 from 'react-hook-form';
import { zodResolver }             from '@hookform/resolvers/zod';
import { useRouter }               from 'next/navigation';
import { useBookingStore }         from '@/store/bookingStore';
import { usePublicAuthStore }      from '@/store/publicAuthStore';
import { useToast }                from '@/components/shared/Toast';
import { bookingSchema }           from '@/lib/validators/schemas';
import {
  PAYMENT_CONFIG,
  calculateBookingPrice,
  formatPrice,
  createPaymentOrder,
  openRazorpayCheckout,
  verifyPayment,
}                                  from '@/lib/payment';
import { formatDistance }          from '@/lib/location';

function Stars({ rating }) {
  return (
    <div className="flex items-center gap-0.5">
      {[1,2,3,4,5].map((s) => (
        <svg key={s}
             className={`w-4 h-4 ${s <= Math.round(rating ?? 0) ? 'text-amber-400' : 'text-gray-200'}`}
             fill="currentColor" viewBox="0 0 20 20">
          <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
        </svg>
      ))}
    </div>
  );
}

/**
 * @param {{
 *   worker:  object | null,
 *   onClose: function,
 * }} props
 */
export default function BookingModal({ worker, onClose }) {
  const router   = useRouter();
  const { user } = usePublicAuthStore();
  const { createBooking, markBookingPaid } = useBookingStore();
  const toast    = useToast((s) => s.show);

  const [step,       setStep]       = useState('form');
  const [submitting, setSubmitting] = useState(false);
  const [bookingId,  setBookingId]  = useState(null);
  const [hours,      setHours]      = useState(2);
  const [pricing,    setPricing]    = useState(null);

  const { register, handleSubmit, watch, formState: { errors } } = useForm({
    resolver: zodResolver(bookingSchema),
    defaultValues: {
      workerId:    worker?.id        ?? '',
      categoryId:  worker?.categoryId ?? '',
      description: '',
      scheduledAt: '',
      address:     '',
    },
  });

  const description = watch('description');
  const scheduledAt = watch('scheduledAt');
  const address     = watch('address');

  // Recalculate pricing when hours or worker changes
  useEffect(() => {
    if (!worker?.pricePerHour) { setPricing(null); return; }
    const surcharge = isFinite(worker.distance) && worker.distance > 5
      ? worker.distance > 30 ? 20 : worker.distance > 15 ? 10 : 5
      : 0;
    setPricing(calculateBookingPrice(worker.pricePerHour, hours, surcharge));
  }, [hours, worker]);

  async function onFormSubmit() {
    if (!user) {
      router.push('/auth/login?redirect=/services');
      return;
    }
    setStep('confirm');
  }

  async function confirmBooking() {
    setSubmitting(true);
    try {
      const id = await createBooking({
        customerId:   user.uid,
        customerName: user.name,
        workerId:     worker.id,
        workerName:   worker.name,
        categoryId:   worker.categoryId,
        categoryName: worker.categoryName,
        description,
        scheduledAt,
        address,
        priceQuoted:  pricing?.totalAmount ?? 0,
      });
      setBookingId(id);

      if (PAYMENT_CONFIG.enabled && pricing?.amountInPaise >= 100) {
        setStep('payment');
      } else {
        setStep('success');
      }
    } catch (err) {
      toast(err.message ?? 'Booking failed. Please try again.', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function handlePayment() {
    setSubmitting(true);
    try {
      const order = await createPaymentOrder({
        bookingId,
        amountInPaise: pricing.amountInPaise,
      });

      if (order.stub) {
        // Payment disabled — treat as success
        setStep('success');
        return;
      }

      await openRazorpayCheckout({
        orderId:       order.orderId,
        amountInPaise: order.amountInPaise,
        keyId:         order.keyId,
        customerName:  user.name,
        customerEmail: user.email,
        description:   `${worker.categoryName} — ${worker.name}`,
        onSuccess: async ({ paymentId, orderId, signature }) => {
          try {
            await verifyPayment({ paymentId, orderId, signature, bookingId });
            await markBookingPaid(bookingId, paymentId);
            setStep('success');
          } catch (err) {
            toast('Payment received but verification failed. Contact support.', 'error');
          }
        },
        onDismiss: () => {
          toast('Payment cancelled. Your booking is saved — you can pay later.', 'info');
          setStep('success');
        },
      });
    } catch (err) {
      toast(err.message ?? 'Payment failed.', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  if (!worker) return null;

  const inputCls =
    'w-full px-4 py-3 rounded-xl border border-gray-200 text-gray-900 text-sm ' +
    'focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent ' +
    'placeholder-gray-400 transition-colors';

  const stepTitles = {
    form:    'Book Service',
    confirm: 'Confirm Booking',
    payment: 'Complete Payment',
    success: 'Booking Confirmed! 🎉',
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm
                 flex items-end sm:items-center justify-center
                 p-0 sm:p-4 animate-fade-in"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="bg-white w-full sm:max-w-lg sm:rounded-2xl shadow-2xl
                      overflow-hidden max-h-[95vh] flex flex-col animate-slide-in">

        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
          <h2 className="font-bold text-gray-900 text-lg">{stepTitles[step]}</h2>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-gray-400 hover:text-gray-600
                       hover:bg-gray-100 transition-colors"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24"
                 stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Worker summary (form + confirm) */}
        {(step === 'form' || step === 'confirm') && (
          <div className="flex items-center gap-4 px-5 py-4 bg-gray-50 border-b border-gray-100">
            <div className="w-14 h-14 rounded-2xl overflow-hidden bg-gray-200 shrink-0">
              {worker.profileImageUrl ? (
                <img src={worker.profileImageUrl} alt={worker.name}
                     className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-3xl">👷</div>
              )}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <p className="font-bold text-gray-900">{worker.name}</p>
                {worker.isVerified && (
                  <span className="text-[10px] font-bold text-blue-600 bg-blue-50
                                   px-1.5 py-0.5 rounded">✓</span>
                )}
              </div>
              <p className="text-gray-500 text-sm">{worker.categoryName}</p>
              <div className="flex items-center gap-2 mt-0.5">
                <Stars rating={worker.rating ?? 0} />
                <span className="text-xs text-gray-400">({worker.reviewCount ?? 0})</span>
                {isFinite(worker.distance) && (
                  <span className="text-xs text-blue-600 font-medium">
                    📍 {formatDistance(worker.distance)}
                  </span>
                )}
              </div>
            </div>
            <div className="text-right shrink-0">
              <p className="font-bold text-gray-900">{formatPrice(worker.pricePerHour)}</p>
              <p className="text-xs text-gray-400">/hour</p>
            </div>
          </div>
        )}

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto">

          {/* ── Form step ──────────────────────────────────────────────── */}
          {step === 'form' && (
            <form id="booking-form" onSubmit={handleSubmit(onFormSubmit)}
                  noValidate className="p-5 space-y-4">
              <input type="hidden" {...register('workerId')} />
              <input type="hidden" {...register('categoryId')} />

              {/* Description */}
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1.5">
                  Describe what you need *
                </label>
                <textarea
                  {...register('description')}
                  placeholder="e.g. Leaking pipe under the kitchen sink. Tried basic repairs but water is still coming through."
                  className={`${inputCls} min-h-[80px] resize-none`}
                  rows={3}
                />
                <p className="text-right text-xs text-gray-300 mt-1">
                  {description?.length ?? 0}/500
                </p>
                {errors.description && (
                  <p className="mt-1 text-xs text-red-500">{errors.description.message}</p>
                )}
              </div>

              {/* Estimated hours */}
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1.5">
                  Estimated Hours
                </label>
                <div className="flex items-center gap-4">
                  <button type="button"
                          onClick={() => setHours((h) => Math.max(1, h - 1))}
                          className="w-10 h-10 rounded-xl border-2 border-gray-200 font-bold
                                     text-gray-600 hover:border-gray-400 transition-colors">
                    −
                  </button>
                  <span className="text-2xl font-bold text-gray-900 w-8 text-center">
                    {hours}
                  </span>
                  <button type="button"
                          onClick={() => setHours((h) => Math.min(12, h + 1))}
                          className="w-10 h-10 rounded-xl border-2 border-gray-200 font-bold
                                     text-gray-600 hover:border-gray-400 transition-colors">
                    +
                  </button>
                  <span className="text-gray-400 text-sm">
                    hour{hours !== 1 ? 's' : ''}
                  </span>
                </div>
              </div>

              {/* Scheduled date */}
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1.5">
                  Preferred Date & Time *
                </label>
                <input
                  type="datetime-local"
                  {...register('scheduledAt')}
                  min={new Date().toISOString().slice(0, 16)}
                  className={inputCls}
                />
                {errors.scheduledAt && (
                  <p className="mt-1 text-xs text-red-500">{errors.scheduledAt.message}</p>
                )}
              </div>

              {/* Address */}
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1.5">
                  Your Address *
                </label>
                <input
                  {...register('address')}
                  placeholder="Full address where the work will be done"
                  className={inputCls}
                />
                {errors.address && (
                  <p className="mt-1 text-xs text-red-500">{errors.address.message}</p>
                )}
              </div>

              {/* Price preview */}
              {pricing && (
                <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 space-y-1.5">
                  <p className="font-semibold text-blue-900 text-sm">Estimated Cost</p>
                  {[
                    {
                      label: `${formatPrice(worker.pricePerHour)} × ${hours}hr`,
                      value: formatPrice(pricing.baseAmount),
                    },
                    pricing.distanceFee > 0 && {
                      label: 'Travel surcharge',
                      value: `+${formatPrice(pricing.distanceFee)}`,
                    },
                    {
                      label: `Platform fee (${PAYMENT_CONFIG.platformFeePercent}%)`,
                      value: `+${formatPrice(pricing.platformFee)}`,
                    },
                  ]
                    .filter(Boolean)
                    .map(({ label, value }) => (
                      <div key={label} className="flex justify-between text-sm text-blue-700">
                        <span>{label}</span>
                        <span>{value}</span>
                      </div>
                    ))}
                  <div className="flex justify-between font-bold text-blue-900 pt-1
                                  border-t border-blue-200 text-sm">
                    <span>Total</span>
                    <span>{formatPrice(pricing.totalAmount)}</span>
                  </div>
                </div>
              )}
            </form>
          )}

          {/* ── Confirm step ───────────────────────────────────────────── */}
          {step === 'confirm' && (
            <div className="p-5 space-y-4">
              <div className="space-y-3 text-sm">
                {[
                  { label: 'Service',    value: worker.categoryName },
                  {
                    label: 'Date/Time',
                    value: scheduledAt
                      ? new Date(scheduledAt).toLocaleString('en-IN', {
                          dateStyle: 'medium', timeStyle: 'short',
                        })
                      : '—',
                  },
                  { label: 'Address',     value: address },
                  { label: 'Duration',    value: `${hours} hour${hours !== 1 ? 's' : ''}` },
                  { label: 'Description', value: description },
                ].map(({ label, value }) => (
                  <div key={label} className="flex gap-4">
                    <span className="text-gray-400 font-medium w-24 shrink-0">{label}</span>
                    <span className="text-gray-900">{value}</span>
                  </div>
                ))}
              </div>

              {pricing && (
                <div className="bg-gray-50 rounded-xl p-4">
                  <div className="flex justify-between items-center">
                    <span className="font-semibold text-gray-700">Total Amount</span>
                    <span className="text-2xl font-bold text-gray-900">
                      {formatPrice(pricing.totalAmount)}
                    </span>
                  </div>
                  <p className="text-xs text-gray-400 mt-1">
                    {PAYMENT_CONFIG.enabled
                      ? 'Payment will be processed after confirmation.'
                      : 'Pay directly to the worker. Online payment coming soon.'}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* ── Payment step ───────────────────────────────────────────── */}
          {step === 'payment' && (
            <div className="p-5 text-center space-y-4">
              <p className="text-5xl">💳</p>
              <p className="font-semibold text-gray-900">Complete your payment</p>
              <p className="text-gray-500 text-sm">
                Secure payment of{' '}
                <strong>{pricing && formatPrice(pricing.totalAmount)}</strong>{' '}
                via Razorpay. UPI, cards, net banking accepted.
              </p>
            </div>
          )}

          {/* ── Success step ───────────────────────────────────────────── */}
          {step === 'success' && (
            <div className="p-8 text-center space-y-4">
              <p className="text-6xl animate-bounce-in">🎉</p>
              <h3 className="text-xl font-bold text-gray-900">Booking Confirmed!</h3>
              <p className="text-gray-500 text-sm leading-relaxed">
                Your request has been sent to{' '}
                <strong>{worker.name}</strong>.
                You will be notified when they accept.
              </p>
              <div className="bg-gray-50 rounded-xl p-4 text-sm text-left space-y-2">
                {[
                  { label: 'Worker',  value: worker.name         },
                  { label: 'Service', value: worker.categoryName },
                  { label: 'Status',  value: '⏳ Pending acceptance' },
                ].map(({ label, value }) => (
                  <div key={label} className="flex justify-between">
                    <span className="text-gray-400">{label}</span>
                    <span className="font-medium text-gray-800">{value}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer actions */}
        <div className="px-5 py-4 border-t border-gray-100 flex gap-3">
          {step === 'form' && (
            <>
              <button onClick={onClose}
                      className="flex-1 py-3 border-2 border-gray-200 text-gray-600
                                 font-semibold rounded-xl hover:border-gray-300 transition-colors">
                Cancel
              </button>
              <button type="submit" form="booking-form"
                      className="flex-1 py-3 bg-blue-600 hover:bg-blue-700 text-white
                                 font-bold rounded-xl transition-colors">
                Review Booking →
              </button>
            </>
          )}

          {step === 'confirm' && (
            <>
              <button onClick={() => setStep('form')}
                      className="flex-1 py-3 border-2 border-gray-200 text-gray-600
                                 font-semibold rounded-xl hover:border-gray-300 transition-colors">
                ← Edit
              </button>
              <button onClick={confirmBooking} disabled={submitting}
                      className="flex-1 py-3 bg-blue-600 hover:bg-blue-700 text-white
                                 font-bold rounded-xl transition-colors disabled:opacity-50
                                 flex items-center justify-center gap-2">
                {submitting ? (
                  <span className="w-4 h-4 border-2 border-white/30 border-t-white
                                   rounded-full animate-spin" />
                ) : 'Confirm Booking'}
              </button>
            </>
          )}

          {step === 'payment' && (
            <>
              <button onClick={() => setStep('success')}
                      className="flex-1 py-3 border-2 border-gray-200 text-gray-500
                                 font-medium rounded-xl text-sm hover:border-gray-300 transition-colors">
                Pay later (cash)
              </button>
              <button onClick={handlePayment} disabled={submitting}
                      className="flex-1 py-3 bg-green-600 hover:bg-green-700 text-white
                                 font-bold rounded-xl transition-colors disabled:opacity-50
                                 flex items-center justify-center gap-2">
                {submitting
                  ? <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  : <>Pay {pricing && formatPrice(pricing.totalAmount)}</>}
              </button>
            </>
          )}

          {step === 'success' && (
            <button
              onClick={() => { onClose(); router.push('/customer-bookings'); }}
              className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white
                         font-bold rounded-xl transition-colors"
            >
              View My Bookings →
            </button>
          )}
        </div>
      </div>
    </div>
  );
}