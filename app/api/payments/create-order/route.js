export const dynamic = 'force-dynamic';

import { NextResponse }                                        from 'next/server';
import { requireAuthOrRespond, enforceSameOrigin }             from '@/lib/auth/middleware';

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

  // When payment is disabled — return a stub so the UI still works
  if (process.env.NEXT_PUBLIC_PAYMENT_ENABLED !== 'true') {
    return NextResponse.json({
      orderId:       `stub_${Date.now()}`,
      keyId:         'not_configured',
      amountInPaise: amountInPaise ?? 0,
      stub:          true,
    });
  }

  const keyId     = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;

  if (!keyId || !keySecret) {
    return NextResponse.json(
      { message: 'Razorpay credentials not configured. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET.' },
      { status: 500 },
    );
  }

  if (!amountInPaise || amountInPaise < 100) {
    return NextResponse.json(
      { message: 'Amount must be at least ₹1 (100 paise).' },
      { status: 422 },
    );
  }

  // Call Razorpay REST API — secret key stays on the server
  const credentials = Buffer.from(`${keyId}:${keySecret}`).toString('base64');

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
    keyId,
    amountInPaise: order.amount,
  });
}