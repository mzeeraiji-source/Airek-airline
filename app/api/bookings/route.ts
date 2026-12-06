import { NextRequest, NextResponse } from 'next/server';
import { getSessionProfile } from '@/lib/auth';
import { createDraftBooking, expireHoldsInStore, getDb, getFlightWithDetails } from '@/lib/store';
import { CreateBookingSchema, normalizeKenyanPhone } from '@/lib/validators';

export async function GET() {
  expireHoldsInStore();
  const profile = await getSessionProfile();
  if (!profile) {
    return NextResponse.json(
      { success: false, data: null, error: 'Sign in required.', code: 'UNAUTHORIZED' },
      { status: 401 }
    );
  }
  const db = getDb();
  const mine = db.bookings
    .filter((b) => b.userId === profile.id)
    .map((b) => ({
      booking: b,
      flightDetails: getFlightWithDetails(b.flightId),
    }));

  return NextResponse.json({ success: true, data: { bookings: mine }, error: null, code: 'OK' });
}

export async function POST(req: NextRequest) {
  const profile = await getSessionProfile();
  if (!profile) {
    return NextResponse.json(
      { success: false, data: null, error: 'Please sign in to start your booking.', code: 'UNAUTHORIZED' },
      { status: 401 }
    );
  }

  try {
    const body = await req.json();
    const parsed = CreateBookingSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          data: null,
          error: parsed.error.issues[0]?.message || 'Invalid booking parameters',
          code: 'VALIDATION_ERROR',
        },
        { status: 400 }
      );
    }

    const contactEmail = parsed.data.contactEmail || profile.email;
    const contactPhone =
      (parsed.data.contactPhone && normalizeKenyanPhone(parsed.data.contactPhone)) ||
      profile.phone ||
      '254781037456';

    const booking = createDraftBooking({
      userId: profile.id,
      flightId: parsed.data.flightId,
      cabin: parsed.data.cabin,
      adults: parsed.data.adults,
      children: parsed.data.children,
      infants: parsed.data.infants,
      addonCodes: parsed.data.addonCodes,
      contactEmail,
      contactPhone,
    });

    return NextResponse.json(
      { success: true, data: { booking }, error: null, code: 'CREATED' },
      { status: 201 }
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to create booking';
    return NextResponse.json(
      { success: false, data: null, error: msg, code: 'BOOKING_ERROR' },
      { status: 400 }
    );
  }
}
