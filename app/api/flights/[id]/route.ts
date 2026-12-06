import { NextRequest, NextResponse } from 'next/server';
import { getDb, getFlightWithDetails } from '@/lib/store';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const details = getFlightWithDetails(id);
  if (!details) {
    return NextResponse.json(
      { success: false, data: null, error: 'Flight not found.', code: 'NOT_FOUND' },
      { status: 404 }
    );
  }
  const db = getDb();
  const destination = db.destinations.find((d) => d.iata === details.dest.iata) ?? null;
  return NextResponse.json({
    success: true,
    data: {
      ...details,
      destination,
      addons: db.addons.filter((a) => a.active),
      fxRate: db.fxRate.rate,
    },
    error: null,
    code: 'OK',
  });
}
