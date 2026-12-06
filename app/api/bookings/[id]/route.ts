import { NextRequest, NextResponse } from 'next/server';
import { getSessionProfile } from '@/lib/auth';
import {
  cancelBookingInStore,
  expireHoldsInStore,
  getDb,
  getFlightWithDetails,
  updateBookingPassengers,
} from '@/lib/store';
import { normalizeKenyanPhone, UpdatePassengersSchema } from '@/lib/validators';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  expireHoldsInStore();
  const profile = await getSessionProfile();
  if (!profile) {
    return NextResponse.json(
      { success: false, data: null, error: 'Sign in required.', code: 'UNAUTHORIZED' },
      { status: 401 }
    );
  }

  const { id } = await context.params;
  const db = getDb();
  const booking = db.bookings.find((b) => b.id === id || b.pnr.toUpperCase() === id.toUpperCase());
  if (!booking) {
    return NextResponse.json(
      { success: false, data: null, error: 'Booking not found.', code: 'NOT_FOUND' },
      { status: 404 }
    );
  }
  if (profile.role !== 'admin' && booking.userId !== profile.id) {
    return NextResponse.json(
      { success: false, data: null, error: 'Access denied.', code: 'FORBIDDEN' },
      { status: 403 }
    );
  }

  const flightDetails = getFlightWithDetails(booking.flightId);
  return NextResponse.json({
    success: true,
    data: {
      booking,
      flightDetails,
      fxRate: db.fxRate.rate,
    },
    error: null,
    code: 'OK',
  });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const profile = await getSessionProfile();
  if (!profile) {
    return NextResponse.json(
      { success: false, data: null, error: 'Sign in required.', code: 'UNAUTHORIZED' },
      { status: 401 }
    );
  }

  const { id } = await context.params;
  try {
    const body = await req.json();
    const parsed = UpdatePassengersSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          data: null,
          error: parsed.error.issues[0]?.message || 'Check passenger fields',
          code: 'VALIDATION_ERROR',
        },
        { status: 400 }
      );
    }

    const normalizedPhone = normalizeKenyanPhone(parsed.data.contactPhone)!;
    const updated = updateBookingPassengers({
      bookingId: id,
      userId: profile.id,
      isAdmin: profile.role === 'admin',
      contactEmail: parsed.data.contactEmail,
      contactPhone: normalizedPhone,
      passengers: parsed.data.passengers,
    });

    return NextResponse.json({
      success: true,
      data: { booking: updated },
      error: null,
      code: 'OK',
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to save passengers';
    return NextResponse.json(
      { success: false, data: null, error: msg, code: 'UPDATE_ERROR' },
      { status: 400 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const profile = await getSessionProfile();
  if (!profile) {
    return NextResponse.json(
      { success: false, data: null, error: 'Sign in required.', code: 'UNAUTHORIZED' },
      { status: 401 }
    );
  }
  const { id } = await context.params;
  try {
    const result = cancelBookingInStore({
      bookingId: id,
      userId: profile.id,
      isAdmin: profile.role === 'admin',
    });
    return NextResponse.json({
      success: true,
      data: result,
      error: null,
      code: 'CANCELLED',
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to cancel booking';
    return NextResponse.json(
      { success: false, data: null, error: msg, code: 'CANCEL_ERROR' },
      { status: 400 }
    );
  }
}
