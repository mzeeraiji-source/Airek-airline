import { NextRequest, NextResponse } from 'next/server';
import { getDb, getMinFareByDay, recordSearchLog, searchFlightsInStore } from '@/lib/store';
import type { CabinClass, TripScope } from '@/lib/types';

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
  const paxCount = Math.max(
    1,
    Number(searchParams.get('adults') || 1) + Number(searchParams.get('children') || 0)
  );
  const sourceParam = searchParams.get('source');
  const source: 'manual' | 'ai' | 'explore_3d' =
    sourceParam === 'ai' || sourceParam === 'explore_3d' ? sourceParam : 'manual';

  const db = getDb();
  const results = searchFlightsInStore({ origin, dest, date, cabin, filter });
  const dateStrip = getMinFareByDay({ origin, dest, centerDate: date, cabin });

  const originAp = db.airports.find((a) => a.iata === origin);
  const destAp = db.airports.find((a) => a.iata === dest);
  const scope: TripScope =
    originAp?.countryCode === 'KE' && destAp?.countryCode === 'KE' ? 'domestic' : 'international';

  recordSearchLog({
    origin,
    dest,
    travelDate: date,
    cabin,
    scope,
    passengersCount: paxCount,
    source,
    resultsCount: results.length,
  });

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
