import React, { Suspense } from 'react';
import { getDb } from '@/lib/store';
import { AppShell } from '@/components/shared/AppShell';
import { HomeClient } from '@/components/home/HomeClient';
import { SplashOverlay } from '@/components/home/SplashOverlay';

export const dynamic = 'force-dynamic';

export default function HomePage() {
  const db = getDb();
  const minFareByDest: Record<string, { price: number; currency: 'KES' | 'USD' }> = {};
  for (const tpl of db.templates) {
    if (!tpl.active) continue;
    const prev = minFareByDest[tpl.dest];
    if (!prev || tpl.basePrice < prev.price) {
      minFareByDest[tpl.dest] = { price: tpl.basePrice, currency: tpl.currency };
    }
  }

  return (
    <AppShell>
      <Suspense fallback={null}>
        <SplashOverlay />
      </Suspense>
      <HomeClient
        airports={db.airports}
        airlines={db.airlines}
        destinations={db.destinations}
        minFareByDest={minFareByDest}
        fxRate={db.fxRate.rate}
      />
    </AppShell>
  );
}
