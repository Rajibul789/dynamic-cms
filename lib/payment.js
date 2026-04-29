/**
 * Payment Integration — Razorpay (Indian marketplace context)
 *
 * STATUS: Structure complete. Activates automatically when env vars are set.
 *
 * To activate:
 *   1. Create account at razorpay.com
 *   2. Add to Vercel env vars:
 *        RAZORPAY_KEY_ID=rzp_live_xxxx
 *        RAZORPAY_KEY_SECRET=xxxx
 *        NEXT_PUBLIC_PAYMENT_ENABLED=true
 *
 * Why Razorpay:
 *   - Native UPI, Paytm, PhonePe, net banking, cards
 *   - ₹ currency — no conversion fees
 *   - Free account for testing
 */

// ─── Configuration ────────────────────────────────────────────────────────────

export const PAYMENT_CONFIG = {
  /**
   * Master switch. When false, booking flow skips payment entirely.
   * Bookings are still created — workers are notified — payment is collected in person.
   */
  enabled: process.env.NEXT_PUBLIC_PAYMENT_ENABLED === 'true',

  provider:  'razorpay',
  currency:  'INR',
  symbol:    '₹',

  /**
   * Platform commission taken from each booking.
   * Set to 0 during launch, increase as the platform grows.
   */
  platformFeePercent: 10,

  /** Razorpay minimum: ₹1 = 100 paise */
  minimumAmountPaise: 100,
};

// ─── Price calculation ─────────────────────────────────────────────────────────

/**
 * Calculates the full pricing breakdown for a booking.
 *
 * @param {number} pricePerHour
 * @param {number} estimatedHours
 * @param {number} [distanceSurchargePercent=0]  — from calculateDistancePricing()
 * @returns {{
 *   baseAmount:       number,   — pricePerHour × estimatedHours
 *   distanceFee:      number,   — travel surcharge in ₹
 *   platformFee:      number,   — platform commission in ₹
 *   totalAmount:      number,   — what customer pays
 *   workerReceives:   number,   — what worker gets after commission
 *   currency:         string,
 *   amountInPaise:    number,   — for Razorpay (must be in paise)
 * }}
 */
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

/**
 * Formats a ₹ amount for display.
 * @param {number} amount
 * @returns {string}
 */
export function formatPrice(amount) {
  if (amount === undefined || amount === null) return '₹0';
  return `₹${Number(amount).toLocaleString('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

// ─── Create Razorpay order (client → server → Razorpay) ─────────────────────

/**
 * Calls the server-side /api/payments/create-order route to create a
 * Razorpay order. The secret key never touches the client.
 *
 * @param {{ bookingId: string, amountInPaise: number }} params
 * @returns {Promise<{ orderId: string, keyId: string, amountInPaise: number, stub?: boolean }>}
 */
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

// ─── Open Razorpay checkout modal ─────────────────────────────────────────────

/**
 * Dynamically loads the Razorpay checkout.js script and opens the
 * payment modal. Only runs in the browser.
 *
 * @param {{
 *   orderId:       string,
 *   amountInPaise: number,
 *   keyId:         string,
 *   customerName:  string,
 *   customerEmail: string,
 *   description:   string,
 *   onSuccess:     function({ paymentId, orderId, signature }): void,
 *   onDismiss:     function(): void,
 * }} options
 */
export async function openRazorpayCheckout(options) {
  // Load Razorpay script on demand — not in the main bundle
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
    name:        'Service Marketplace',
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
    modal: {
      ondismiss: options.onDismiss,
    },
  });

  rzp.open();
}

// ─── Verify payment (client → server) ─────────────────────────────────────────

/**
 * Verifies a Razorpay payment signature server-side.
 * Always call this before marking a booking as paid.
 *
 * @param {{ paymentId, orderId, signature, bookingId }} params
 */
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