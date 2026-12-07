import { NextRequest, NextResponse } from 'next/server';
import { getSessionProfile } from '@/lib/auth';
import { getDb, persistDb } from '@/lib/store';
import { usdToKes } from '@/lib/money';
import { initiateMpesaStkPush } from '@/lib/mpesa';
import { getAppBaseUrl } from '@/lib/env';
import { MpesaStkSchema, normalizeKenyanPhone } from '@/lib/validators';

export async function POST(req: NextRequest) {
  const profile = await getSessionProfile();
  if (!profile) {
    return NextResponse.json(
      { success: false, data: null, error: 'Sign in required.', code: 'UNAUTHORIZED' },
      { status: 401 }
    );
  }
  try {
    const body = await req.json();
    const parsed = MpesaStkSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          data: null,
          error: parsed.error.issues[0]?.message || 'Invalid M-Pesa phone',
          code: 'VALIDATION_ERROR',
        },
        { status: 400 }
      );
    }

    const db = getDb();
    const booking = db.bookings.find((b) => b.id === parsed.data.bookingId);
    if (!booking) {
      return NextResponse.json(
        { success: false, data: null, error: 'Booking not found.', code: 'NOT_FOUND' },
        { status: 404 }
      );
    }
    if (profile.role !== 'admin' && booking.userId !== profile.id) {
      return NextResponse.json(
        { success: false, data: null, error: 'Forbidden.', code: 'FORBIDDEN' },
        { status: 403 }
      );
    }

    const amountKes =
      booking.currency === 'USD'
        ? usdToKes(booking.total, db.fxRate.rate)
        : Math.round(booking.total);
    const phone = normalizeKenyanPhone(parsed.data.phone)!;
    const appUrl = getAppBaseUrl(req.nextUrl.origin);
    const callbackUrl = `${appUrl}/api/payments/mpesa/callback`;

    const stk = await initiateMpesaStkPush({
      phone,
      amountKes,
      pnr: booking.pnr,
      callbackUrl,
    });

    booking.status = 'pending_payment';
    db.payments.unshift({
      id: `pay-${Date.now()}`,
      bookingId: booking.id,
      method: 'mpesa',
      status: 'pending',
      amount: amountKes,
      currency: 'KES',
      phone,
      mpesaCheckoutId: stk.checkoutRequestId,
      createdAt: new Date().toISOString(),
    });
    persistDb(db);

    return NextResponse.json({
      success: true,
      data: {
        ...stk,
        amountKes,
        bookingId: booking.id,
      },
      error: null,
      code: 'STK_INITIATED',
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to send M-Pesa prompt';
    return NextResponse.json(
      { success: false, data: null, error: msg, code: 'MPESA_ERROR' },
      { status: 400 }
    );
  }
}
