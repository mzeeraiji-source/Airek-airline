import { NextRequest, NextResponse } from 'next/server';
import { getDb, getMinFareByDay, searchFlightsInStore } from '@/lib/store';
import type { CabinClass } from '@/lib/types';

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const origin = (searchParams.get('origin') || 'NBO').toUpperCase();
  const dest = (searchParams.get('dest') || 'MBA').toUpperCase();
  const date =
    searchParams.get('date') ||
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Nairobi' }).format(
      new Date(Date.now() + 2 * 86_400_000)
    );
  const cabin = (searchParams.get('cabin') || 'economy') as CabinClass;
  const filter = (searchParams.get('filter') || 'cheapest') as
    | 'all'
    | 'cheapest'
    | 'fastest'
    | 'nonstop'
    | 'morning';

  const db = getDb();
  const results = searchFlightsInStore({ origin, dest, date, cabin, filter });
  const dateStrip = getMinFareByDay({ origin, dest, centerDate: date, cabin });

  return NextResponse.json({
    success: true,
    data: {
      origin,
      dest,
      date,
      cabin,
      filter,
      fxRate: db.fxRate.rate,
      dateStrip,
      results,
    },
    error: null,
    code: 'OK',
  });
}
