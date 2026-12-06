import { NextRequest, NextResponse } from 'next/server';
import { getSessionProfile } from '@/lib/auth';
import { holdSeatInStore } from '@/lib/store';

export async function POST(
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
    const body = (await req.json()) as { flightId?: string; seat?: string };
    if (!body.flightId || !body.seat) {
      return NextResponse.json(
        { success: false, data: null, error: 'Flight ID and seat code are required.', code: 'VALIDATION_ERROR' },
        { status: 400 }
      );
    }
    const result = holdSeatInStore({
      bookingId: id,
      flightId: body.flightId,
      seat: body.seat.toUpperCase(),
      userId: profile.id,
      isAdmin: profile.role === 'admin',
      minutes: 10,
    });
    return NextResponse.json({
      success: true,
      data: result,
      error: null,
      code: 'HELD',
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to hold seat';
    const status = msg === 'SEAT_TAKEN' || msg === 'SEAT_HELD' ? 409 : 400;
    return NextResponse.json(
      { success: false, data: null, error: msg, code: msg },
      { status }
    );
  }
}
