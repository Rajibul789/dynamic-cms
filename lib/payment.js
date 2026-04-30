/**
 * Payment Integration — Razorpay
 *
 * ACTIVATION:
 *
 * Option A — .env.local (Recommended — secret never touches the database):
 *   RAZORPAY_KEY_ID=rzp_live_xxxxxxxxxx
 *   RAZORPAY_KEY_SECRET=xxxxxxxxxx
 *   NEXT_PUBLIC_PAYMENT_ENABLED=true
 *
 * Option B — Admin Panel → Settings → Payment Settings
 *   Fill in Key ID, Key Secret, Merchant Name, Support Email
 *   Set NEXT_PUBLIC_PAYMENT_ENABLED=true in .env.local
 *
 * Option A takes priority over Option B when both are set.
 */

export const PAYMENT_CONFIG = {
  enabled:            process.env.NEXT_PUBLIC_PAYMENT_ENABLED === 'true',
  provider:           'razorpay',
  currency:           'INR',
  symbol:             '₹',
  platformFeePercent: 10,
  minimumAmountPaise: 100,
};

// ─── Price calculation ─────────────────────────────────────────────────────────

export function calculateBookingPrice(pricePerHour, estimatedHours, distanceSurchargePercent = 0) {
  const base        = parseFloat((pricePerHour * estimatedHours).toFixed(2));
  const distanceFee = parseFloat((base * distanceSurchargePercent / 100).toFixed(2));
  const subtotal    = base + distanceFee;
  const platformFee = parseFloat((subtotal * PAYMENT_CONFIG.platformFeePercent / 100).toFixed(2));
  const total       = parseFloat((subtotal + platformFee).toFixed(2));
  const workerGets  = parseFloat((subtotal - platformFee).toFixed(2));

  return {
    baseAmount:     base,
    distanceFee,
    platformFee,
    totalAmount:    total,
    workerReceives: workerGets,
    currency:       PAYMENT_CONFIG.currency,
    amountInPaise:  Math.round(total * 100),
  };
}

export function formatPrice(amount) {
  if (amount === undefined || amount === null) return '₹0';
  return `₹${Number(amount).toLocaleString('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

// ─── Create order ──────────────────────────────────────────────────────────────

export async function createPaymentOrder({ bookingId, amountInPaise }) {
  const res = await fetch('/api/payments/create-order', {
    method:      'POST',
    headers:     { 'Content-Type': 'application/json' },
    credentials: 'include',
    body:        JSON.stringify({ bookingId, amountInPaise }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.message ?? 'Failed to create payment order.');
  }
  return res.json();
}

// ─── Razorpay checkout ─────────────────────────────────────────────────────────

export async function openRazorpayCheckout(options) {
  await new Promise((resolve, reject) => {
    if (window.Razorpay) { resolve(); return; }
    const script     = document.createElement('script');
    script.src       = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload    = resolve;
    script.onerror   = () => reject(new Error('Failed to load Razorpay checkout.'));
    document.body.appendChild(script);
  });

  const rzp = new window.Razorpay({
    key:         options.keyId,
    amount:      options.amountInPaise,
    currency:    PAYMENT_CONFIG.currency,
    order_id:    options.orderId,
    name:        options.merchantName || 'HYS Services',
    description: options.description,
    prefill: {
      name:  options.customerName,
      email: options.customerEmail,
    },
    theme: { color: '#2563eb' },
    handler: (response) => {
      options.onSuccess({
        paymentId: response.razorpay_payment_id,
        orderId:   response.razorpay_order_id,
        signature: response.razorpay_signature,
      });
    },
    modal: { ondismiss: options.onDismiss },
  });

  rzp.open();
}

export async function verifyPayment({ paymentId, orderId, signature, bookingId }) {
  const res = await fetch('/api/payments/verify', {
    method:      'POST',
    headers:     { 'Content-Type': 'application/json' },
    credentials: 'include',
    body:        JSON.stringify({ paymentId, orderId, signature, bookingId }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.message ?? 'Payment verification failed.');
  }
}