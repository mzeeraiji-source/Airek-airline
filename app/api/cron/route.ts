import { NextRequest, NextResponse } from 'next/server';
import {
  expandTemplatesToFlights,
  expireHoldsInStore,
  getDb,
  persistDb,
  refreshFxRateInStore,
} from '@/lib/store';

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const authHeader = req.headers.get('authorization');
  if (secret && authHeader !== `Bearer ${secret}`) {
    return NextResponse.json(
      { success: false, data: null, error: 'Unauthorized cron trigger', code: 'UNAUTHORIZED' },
      { status: 401 }
    );
  }

  const db = getDb();
  const expiredCount = expireHoldsInStore();
  const fx = await refreshFxRateInStore();
  const expanded = expandTemplatesToFlights(db.templates, db.flights, db.fares, 90);
  db.flights = expanded.flights;
  db.fares = expanded.fares;
  db.lastGeneratedAt = new Date().toISOString();
  persistDb(db);

  return NextResponse.json({
    success: true,
    data: {
      expiredHolds: expiredCount,
      fxRate: fx.rate,
      totalFlights: db.flights.length,
      generatedAt: db.lastGeneratedAt,
    },
    error: null,
    code: 'OK',
  });
}
