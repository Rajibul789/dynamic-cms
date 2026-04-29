export const dynamic = 'force-dynamic';

import { NextResponse }                                    from 'next/server';
import { requireAuthOrRespond, enforceSameOrigin }         from '@/lib/auth/middleware';

export async function POST(req) {
  const corsErr = enforceSameOrigin(req);
  if (corsErr) return corsErr;

  const guard = await requireAuthOrRespond(req);
  if (guard) return guard;

  let body;
  try { body = await req.json(); }
  catch { return NextResponse.json({ message: 'Invalid JSON body.' }, { status: 400 }); }

  const { paymentId, orderId, signature, bookingId } = body;

  if (!paymentId || !orderId || !signature || !bookingId) {
    return NextResponse.json(
      { message: 'paymentId, orderId, signature, and bookingId are all required.' },
      { status: 422 },
    );
  }

  // Stub mode — payment disabled, trust the client
  if (process.env.NEXT_PUBLIC_PAYMENT_ENABLED !== 'true') {
    return NextResponse.json({ verified: true, stub: true });
  }

  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keySecret) {
    return NextResponse.json(
      { message: 'RAZORPAY_KEY_SECRET not configured.' },
      { status: 500 },
    );
  }

  // Verify: HMAC-SHA256(orderId + '|' + paymentId, keySecret) must equal signature
  const crypto   = await import('crypto');
  const expected = crypto
    .createHmac('sha256', keySecret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');

  if (expected !== signature) {
    console.error('[payments/verify] Signature mismatch', {
      expected: expected.slice(0, 8) + '...',
      received: signature.slice(0, 8) + '...',
    });
    return NextResponse.json(
      { message: 'Payment signature verification failed. Do not mark this booking as paid.' },
      { status: 400 },
    );
  }

  return NextResponse.json({ verified: true });
}