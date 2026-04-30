export const dynamic = 'force-dynamic';

import { NextResponse }                                from 'next/server';
import { requireAuthOrRespond, enforceSameOrigin }     from '@/lib/auth/middleware';

/**
 * Reads the Razorpay Key ID from:
 * 1. Environment variable RAZORPAY_KEY_ID (Option A — recommended)
 * 2. Firestore settings/global.razorpayKeyId (Option B — admin panel)
 *
 * Option A always takes priority.
 */
async function getRazorpayCredentials() {
  // Option A — environment variables (recommended)
  if (process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET) {
    return {
      keyId:        process.env.RAZORPAY_KEY_ID,
      keySecret:    process.env.RAZORPAY_KEY_SECRET,
      merchantName: process.env.RAZORPAY_MERCHANT_NAME || 'HYS Services',
      source:       'env',
    };
  }

  // Option B — Firestore admin panel settings
  const mode = process.env.NEXT_PUBLIC_BACKEND_MODE;
  if (mode === 'firebase') {
    try {
      const { getFirestore } = await import('firebase-admin/firestore');
      const snap = await getFirestore().doc('settings/global').get();
      if (snap.exists) {
        const data = snap.data();
        if (data.razorpayKeyId && data.razorpayKeySecret) {
          return {
            keyId:        data.razorpayKeyId,
            keySecret:    data.razorpayKeySecret,
            merchantName: data.razorpayMerchantName || 'HYS Services',
            source:       'firestore',
          };
        }
      }
    } catch (err) {
      console.error('[payments] Failed to read Razorpay credentials from Firestore:', err.message);
    }
  }

  return null;
}

export async function POST(req) {
  const corsErr = enforceSameOrigin(req);
  if (corsErr) return corsErr;

  const guard = await requireAuthOrRespond(req);
  if (guard) return guard;

  let body;
  try { body = await req.json(); }
  catch { return NextResponse.json({ message: 'Invalid JSON body.' }, { status: 400 }); }

  const { bookingId, amountInPaise } = body;

  if (!bookingId) {
    return NextResponse.json({ message: 'bookingId is required.' }, { status: 422 });
  }

  // Stub mode — payment not enabled
  if (process.env.NEXT_PUBLIC_PAYMENT_ENABLED !== 'true') {
    return NextResponse.json({
      orderId:       `stub_${Date.now()}`,
      keyId:         'not_configured',
      amountInPaise: amountInPaise ?? 0,
      merchantName:  'HYS Services',
      stub:          true,
    });
  }

  const creds = await getRazorpayCredentials();

  if (!creds) {
    return NextResponse.json(
      {
        message:
          'Razorpay credentials not configured. ' +
          'Option A: Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET to .env.local. ' +
          'Option B: Go to Admin Panel → Settings → Payment Settings.',
      },
      { status: 500 },
    );
  }

  if (!amountInPaise || amountInPaise < 100) {
    return NextResponse.json(
      { message: 'Amount must be at least ₹1 (100 paise).' },
      { status: 422 },
    );
  }

  const credentials = Buffer.from(`${creds.keyId}:${creds.keySecret}`).toString('base64');

  let rzpRes;
  try {
    rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
      method:  'POST',
      headers: {
        'Content-Type':  'application/json',
        'Authorization': `Basic ${credentials}`,
      },
      body: JSON.stringify({
        amount:   amountInPaise,
        currency: 'INR',
        receipt:  `booking_${bookingId}`,
        notes:    { bookingId },
      }),
    });
  } catch (networkErr) {
    return NextResponse.json(
      { message: `Network error connecting to Razorpay: ${networkErr.message}` },
      { status: 502 },
    );
  }

  if (!rzpRes.ok) {
    const err = await rzpRes.json().catch(() => ({}));
    console.error('[payments/create-order] Razorpay error:', err);
    return NextResponse.json({ message: 'Failed to create Razorpay order.' }, { status: 502 });
  }

  const order = await rzpRes.json();

  return NextResponse.json({
    orderId:       order.id,
    keyId:         creds.keyId,
    merchantName:  creds.merchantName,
    amountInPaise: order.amount,
  });
}