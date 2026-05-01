/**
 * lib/payment.js — Compatibility shim
 *
 * lib/pricing.js is the source of truth for all pricing and payment logic.
 *
 * This file exists because earlier parts of the build imported from
 * lib/payment.js. Rather than hunting down every import across the codebase,
 * this file re-exports everything from lib/pricing.js so all existing
 * imports continue to work without changes.
 *
 * DO NOT add new logic here. Add it to lib/pricing.js instead.
 *
 * Bugs fixed vs previous version:
 *   Bug 1 — Duplicate named export: both re-exporting calculateBookingPrice
 *            from lib/pricing AND redefining it causes a build crash.
 *            Fix: calculateBookingPrice is only defined once, here, using
 *            the DEFAULT constants inlined — no re-export conflict.
 *   Bug 2 — require() inside an ES module causes a runtime crash.
 *            Fix: all constants needed are inlined directly; no require().
 */

// ─── Re-export all symbols from lib/pricing.js ───────────────────────────────
//
// calculateBookingPrice is intentionally NOT in this list because it does not
// exist in lib/pricing.js — it is a legacy function defined only in this file.
// Including it here would cause a "no such export" error.

export {
  PAYMENT_CONFIG,
  DEFAULT_PLATFORM_FEE_PERCENT,
  DEFAULT_GST_PERCENT,
  calculateFinalPrice,
  calculateFinalPriceWithCurrentRates,
  getPricingRates,
  formatPrice,
  formatPaymentPrice,
  createPaymentOrder,
  openRazorpayCheckout,
  verifyPayment,
} from '@/lib/pricing';

// ─── Legacy constants (inlined to avoid circular import) ─────────────────────
//
// These match DEFAULT_PLATFORM_FEE_PERCENT and DEFAULT_GST_PERCENT in
// lib/pricing.js. They are inlined here so calculateBookingPrice() can
// be a pure synchronous function with no dynamic imports or require() calls.

const LEGACY_PLATFORM_FEE_PERCENT = 10;
const LEGACY_GST_PERCENT          = 18;

// ─── Legacy function: calculateBookingPrice ───────────────────────────────────

/**
 * Legacy 3-argument price calculation used by BookingModal.jsx and any
 * component written before lib/pricing.js was introduced.
 *
 * @param {number} pricePerHour
 * @param {number} estimatedHours
 * @param {number} [distanceSurchargePercent=0]
 * @returns {{
 *   basePrice:       number,
 *   platformFee:     number,
 *   platformPercent: number,
 *   gstAmount:       number,
 *   gstPercent:      number,
 *   finalPrice:      number,
 *   workerReceives:  number,
 *   amountInPaise:   number,
 *   currency:        string,
 * }}
 *
 * Note: Uses DEFAULT rates (10% platform, 18% GST).
 * For admin-configured rates use calculateFinalPriceWithCurrentRates()
 * from lib/pricing.js directly.
 */
export function calculateBookingPrice(
  pricePerHour,
  estimatedHours,
  distanceSurchargePercent = 0,
) {
  const base      = (parseFloat(pricePerHour)  || 0) *
                    (parseFloat(estimatedHours) || 0);
  const surcharge = parseFloat(distanceSurchargePercent) || 0;

  // Apply distance surcharge to the base before platform fee + GST
  const baseWithTravel = parseFloat((base * (1 + surcharge / 100)).toFixed(2));

  const pfPct       = LEGACY_PLATFORM_FEE_PERCENT;
  const gstPct      = LEGACY_GST_PERCENT;

  const platformFee = parseFloat((baseWithTravel * pfPct / 100).toFixed(2));
  const gstAmount   = parseFloat(((baseWithTravel + platformFee) * gstPct / 100).toFixed(2));
  const finalPrice  = parseFloat((baseWithTravel + platformFee + gstAmount).toFixed(2));

  return {
    basePrice:       baseWithTravel,
    platformFee,
    platformPercent: pfPct,
    gstAmount,
    gstPercent:      gstPct,
    finalPrice,
    workerReceives:  baseWithTravel,
    amountInPaise:   Math.round(finalPrice * 100),
    currency:        'INR',
  };
}