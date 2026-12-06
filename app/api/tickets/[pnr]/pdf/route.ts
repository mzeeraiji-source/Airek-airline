import { NextRequest, NextResponse } from 'next/server';
import { getSessionProfile } from '@/lib/auth';
import { getDb, getFlightWithDetails } from '@/lib/store';
import { buildBoardingPassPdf } from '@/lib/pnr';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ pnr: string }> }
) {
  const profile = await getSessionProfile();
  if (!profile) {
    return NextResponse.json(
      { success: false, data: null, error: 'Sign in required.', code: 'UNAUTHORIZED' },
      { status: 401 }
    );
  }
  const { pnr } = await context.params;
  const db = getDb();
  const booking = db.bookings.find((b) => b.pnr.toUpperCase() === pnr.toUpperCase());
  if (!booking) {
    return NextResponse.json(
      { success: false, data: null, error: 'Ticket not found.', code: 'NOT_FOUND' },
      { status: 404 }
    );
  }
  if (profile.role !== 'admin' && booking.userId !== profile.id) {
    return NextResponse.json(
      { success: false, data: null, error: 'Forbidden.', code: 'FORBIDDEN' },
      { status: 403 }
    );
  }
  const details = getFlightWithDetails(booking.flightId);
  if (!details) {
    return NextResponse.json(
      { success: false, data: null, error: 'Flight missing.', code: 'NOT_FOUND' },
      { status: 404 }
    );
  }

  const pdfBuffer = buildBoardingPassPdf({
    booking,
    flight: details.flight,
    airline: details.airline,
    origin: details.origin,
    dest: details.dest,
  });

  return new NextResponse(new Uint8Array(pdfBuffer), {
    status: 200,
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="AERIQ-${booking.pnr}.pdf"`,
      'Cache-Control': 'no-store',
    },
  });
}
