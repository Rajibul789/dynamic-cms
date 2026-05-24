/**
 * Pricing Module — Quote-Based Booking System
 *
 * FORMULA:
 *   PLATFORM_FEE = BASE_PRICE × PLATFORM_FEE_PERCENT / 100
 *   GST          = PLATFORM_FEE × GST_PERCENT / 100   ← GST ONLY on platform fee
 *   FINAL_PRICE  = BASE_PRICE + PLATFORM_FEE + GST
 *
 * GST is NEVER applied on the worker's agreed price (BASE_PRICE).
 * GST applies ONLY to the platform fee.
 *
 * Example: Agreed ₹1000, Platform fee 10% = ₹100, GST 18% on ₹100 = ₹18 → Total ₹1118
 *
 * The worker receives BASE_PRICE.
 * The customer pays FINAL_PRICE (always shown inclusive of all charges).
 */

// ─── Defaults (overridden by Firestore settings) ──────────────────────────────

export const DEFAULT_PLATFORM_FEE_PERCENT = 10;
export const DEFAULT_PLATFORM_FEE_FIXED   = 0;    // flat ₹ when feeType='fixed'
export const DEFAULT_PLATFORM_FEE_TYPE    = 'percent'; // 'percent' | 'fixed'
export const DEFAULT_GST_PERCENT          = 18;

// ─── Core calculation ─────────────────────────────────────────────────────────

/**
 * Calculates the complete price breakdown from a worker's base quote.
 *
 * @param {number} basePrice         — Worker's quoted base price (₹)
 * @param {number} [platformPercent] — Platform fee % (default: 10)
 * @param {number} [gstPercent]      — GST % applied ONLY on platform fee
 * @returns {{
 *   basePrice:       number,   — What worker quoted (worker receives this)
 *   platformFee:     number,   — Platform commission
 *   platformPercent: number,   — % used for display
 *   gstAmount:       number,   — GST amount
 *   gstPercent:      number,   — % used for display
 *   finalPrice:      number,   — What customer pays (ALWAYS show this)
 *   workerReceives:  number,   — Same as basePrice — for clarity
 * }}
 */
export function calculateFinalPrice(
  basePrice,
  platformPercent = DEFAULT_PLATFORM_FEE_PERCENT,
  gstPercent      = DEFAULT_GST_PERCENT,
  platformFeeType = DEFAULT_PLATFORM_FEE_TYPE,
  platformFixed   = DEFAULT_PLATFORM_FEE_FIXED,
) {
  const base        = Math.max(0, parseFloat(basePrice) || 0);
  const pfPct       = Math.max(0, parseFloat(platformPercent) || 0);
  const gstPct      = Math.max(0, parseFloat(gstPercent)      || 0);

  // Platform fee: % of base OR flat fixed amount (admin-configured)
  const platformFee = platformFeeType === 'fixed'
    ? parseFloat((Math.max(0, parseFloat(platformFixed) || 0)).toFixed(2))
    : parseFloat((base * pfPct / 100).toFixed(2));
  // GST applies ONLY on platform fee — never on the worker's agreed price
  const gstAmount   = parseFloat((platformFee * gstPct / 100).toFixed(2));
  const finalPrice  = parseFloat((base + platformFee + gstAmount).toFixed(2));

  return {
    basePrice:       base,
    platformFee,
    platformPercent: pfPct,
    platformFeeType,
    platformFixed:   Math.max(0, parseFloat(platformFixed) || 0),
    gstAmount,
    gstPercent:      gstPct,
    finalPrice,
    workerReceives:  base,  // Explicit alias for UI clarity
  };
}

/**
 * Fetches current platform fee % and GST % from Firestore.
 * Uses a module-level cache so we don't read Firestore on every calculation.
 * Cache TTL: 60 seconds.
 *
 * @returns {Promise<{ platformFeePercent: number, gstPercent: number }>}
 */
const ratesCache = { data: null, expiresAt: 0 };

/**
 * Invalidates the pricing rates cache.
 * Call this after admin saves settings so new fee rates apply immediately.
 */
export function invalidatePricingCache() {
  ratesCache.data      = null;
  ratesCache.expiresAt = 0;
}

export async function getPricingRates() {
  const now = Date.now();

  if (ratesCache.data && now < ratesCache.expiresAt) {
    return ratesCache.data;
  }

  try {
    const { db }          = await import('@/lib/firebase/config');
    const { doc, getDoc } = await import('firebase/firestore');

    const snap = await getDoc(doc(db, 'settings', 'global'));
    const data = snap.exists() ? snap.data() : {};

    const rates = {
      platformFeePercent: data.platformFeePercent ?? DEFAULT_PLATFORM_FEE_PERCENT,
      platformFeeType:    data.platformFeeType    ?? DEFAULT_PLATFORM_FEE_TYPE,
      platformFixed:      data.platformFixed      ?? DEFAULT_PLATFORM_FEE_FIXED,
      gstPercent:         data.gstPercent         ?? DEFAULT_GST_PERCENT,
    };

    ratesCache.data      = rates;
    ratesCache.expiresAt = now + 60_000; // 60-second cache

    return rates;
  } catch (err) {
    console.warn('[pricing] Failed to fetch rates from Firestore, using defaults:', err.message);
    return {
      platformFeePercent: DEFAULT_PLATFORM_FEE_PERCENT,
      platformFeeType:    DEFAULT_PLATFORM_FEE_TYPE,
      platformFixed:      DEFAULT_PLATFORM_FEE_FIXED,
      gstPercent:         DEFAULT_GST_PERCENT,
    };
  }
}

/**
 * Convenience: fetches current rates from Firestore and calculates breakdown.
 * Use this when creating a quote.
 *
 * @param {number} basePrice
 * @returns {Promise<ReturnType<typeof calculateFinalPrice>>}
 */
export async function calculateFinalPriceWithCurrentRates(basePrice) {
  const { platformFeePercent, platformFeeType, platformFixed, gstPercent } = await getPricingRates();
  return calculateFinalPrice(basePrice, platformFeePercent, gstPercent, platformFeeType, platformFixed);
}

/**
 * Formats a ₹ amount for display (Indian number formatting).
 * @param {number} amount
 * @returns {string}
 */
export function formatPrice(amount) {
  if (amount === undefined || amount === null || isNaN(amount)) return '₹0';
  return `₹${Number(amount).toLocaleString('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

// Re-export for existing code that imports from lib/payment.js
export { formatPrice as formatPaymentPrice };

// ─── Payment integration (Razorpay) ──────────────────────────────────────────

export const PAYMENT_CONFIG = {
  enabled:  process.env.NEXT_PUBLIC_PAYMENT_ENABLED === 'true',
  currency: 'INR',
  symbol:   '₹',
};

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
    theme:   { color: '#2563eb' },
    handler: (response) => options.onSuccess({
      paymentId: response.razorpay_payment_id,
      orderId:   response.razorpay_order_id,
      signature: response.razorpay_signature,
    }),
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