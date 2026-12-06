import { NextResponse } from 'next/server';
import { getDb } from '@/lib/store';

export async function GET() {
  const db = getDb();
  // Compute lowest template starting fare per destination for Explore/Home rails
  const minFareByDest: Record<string, { price: number; currency: 'KES' | 'USD' }> = {};
  for (const tpl of db.templates) {
    if (!tpl.active) continue;
    const existing = minFareByDest[tpl.dest];
    if (!existing || tpl.basePrice < existing.price) {
      minFareByDest[tpl.dest] = { price: tpl.basePrice, currency: tpl.currency };
    }
  }

  return NextResponse.json({
    success: true,
    data: {
      airports: db.airports,
      airlines: db.airlines,
      destinations: db.destinations,
      addons: db.addons.filter((a) => a.active),
      fxRate: db.fxRate,
      minFareByDest,
    },
    error: null,
    code: 'OK',
  });
}
