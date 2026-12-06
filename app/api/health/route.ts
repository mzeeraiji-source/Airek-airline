import { NextResponse } from 'next/server';
import { getDb } from '@/lib/store';

export async function GET() {
  const db = getDb();
  return NextResponse.json({
    success: true,
    data: {
      status: 'ok',
      flightsCount: db.flights.length,
      fxRate: db.fxRate.rate,
      timestamp: new Date().toISOString(),
    },
    error: null,
    code: 'OK',
  });
}
