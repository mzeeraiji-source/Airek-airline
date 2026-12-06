import { NextRequest, NextResponse } from 'next/server';
import { getFlightWithDetails, getSeatMapForFlight } from '@/lib/store';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const bookingId = new URL(req.url).searchParams.get('bookingId') ?? undefined;
  const details = getFlightWithDetails(id);
  const rows = getSeatMapForFlight(id, bookingId);
  if (!details || !rows) {
    return NextResponse.json(
      { success: false, data: null, error: 'Flight not found.', code: 'NOT_FOUND' },
      { status: 404 }
    );
  }

  return NextResponse.json({
    success: true,
    data: {
      flight: details.flight,
      aircraft: details.aircraft,
      rows,
    },
    error: null,
    code: 'OK',
  });
}
