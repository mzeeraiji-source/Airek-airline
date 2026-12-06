import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getSessionProfile } from '@/lib/auth';
import { confirmBookingPayment, getDb } from '@/lib/store';
import type { PayMethod } from '@/lib/types';

export async function POST(req: NextRequest) {
  const profile = await getSessionProfile();
  if (!profile) {
    return NextResponse.json(
      { success: false, data: null, error: 'Sign in required.', code: 'UNAUTHORIZED' },
      { status: 401 }
    );
  }

  try {
    const body = (await req.json()) as {
      bookingId?: string;
      method?: PayMethod;
      reference?: string;
      phone?: string;
    };

    if (!body.bookingId || !body.method) {
      return NextResponse.json(
        { success: false, data: null, error: 'Booking ID and payment method required.', code: 'VALIDATION_ERROR' },
        { status: 400 }
      );
    }

    const db = getDb();
    const booking = db.bookings.find((b) => b.id === body.bookingId);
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

    if (body.method === 'bank' && (!body.reference || body.reference.trim().length < 4)) {
      return NextResponse.json(
        {
          success: false,
          data: null,
          error: 'Enter your PesaLink / Bank transfer reference number.',
          code: 'VALIDATION_ERROR',
        },
        { status: 400 }
      );
    }

    const ref =
      body.reference?.trim() ||
      `${body.method.toUpperCase()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

    const confirmed = confirmBookingPayment({
      bookingId: booking.id,
      method: body.method,
      amount: booking.total,
      currency: booking.currency,
      phone: body.phone || booking.contactPhone,
      providerRef: ref,
    });

    return NextResponse.json({
      success: true,
      data: { booking: confirmed, reference: ref },
      error: null,
      code: 'TICKETED',
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to process payment';
    return NextResponse.json(
      { success: false, data: null, error: msg, code: 'PAYMENT_ERROR' },
      { status: 400 }
    );
  }
}
