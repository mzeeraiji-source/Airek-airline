import React from 'react';
import Link from 'next/link';
import { AppShell } from '@/components/shared/AppShell';
import { AeriqSpatialStudio } from '@/components/three/AeriqSpatialStudio';
import { getDb } from '@/lib/store';
import { formatMoney, usdToKes } from '@/lib/money';

export const dynamic = 'force-dynamic';

function getDefaultTravelDate(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Nairobi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(Date.now() + 2 * 86_400_000));
}

export default function ExplorePage() {
  const db = getDb();
  const minByDest: Record<string, { price: number; currency: 'KES' | 'USD' }> = {};
  for (const tpl of db.templates) {
    const prev = minByDest[tpl.dest];
    if (!prev || tpl.basePrice < prev.price) {
      minByDest[tpl.dest] = { price: tpl.basePrice, currency: tpl.currency };
    }
  }

  const defaultDate = getDefaultTravelDate();

  return (
    <AppShell>
      <div className="mx-auto max-w-7xl space-y-7 px-4 py-6 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <h1 className="font-display text-2xl font-bold sm:text-3xl">Explore Kenya & Beyond</h1>
          <p className="mt-1.5 text-sm text-[var(--muted)]">
            Interactive 3D route network, aircraft fleet inspector, live weather, and entry visa guidance for Kenyan travelers.
          </p>
        </div>

        <AeriqSpatialStudio
          airports={db.airports}
          airlines={db.airlines}
          minFareByDest={minByDest}
          defaultDate={defaultDate}
        />

        <div>
          <h2 className="font-display text-lg font-bold sm:text-xl">Destination Directory</h2>
          <div className="mt-4 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {db.destinations.map((dest) => {
              const ap = db.airports.find((a) => a.iata === dest.iata);
              const min = minByDest[dest.iata];
              return (
                <Link
                  key={dest.iata}
                  href={`/explore/${dest.iata}`}
                  className="group overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--card)] transition active:scale-[0.99] hover:border-[#1E9BFF]"
                >
                  <div className="relative h-48 bg-[#12315C]">
                    {dest.imageUrl ? (
                      <img
                        src={dest.imageUrl}
                        alt={ap?.city || dest.iata}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex h-full w-full items-end bg-gradient-to-br from-[#12315C] to-[#0B1F3A] p-5">
                        <span className="font-mono-code text-3xl font-bold text-white/90">
                          {dest.iata}
                        </span>
                      </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                    <div className="absolute bottom-3 left-4 right-4 flex items-end justify-between text-white">
                      <div>
                        <p className="text-lg font-bold">{ap?.city || dest.iata}</p>
                        <p className="text-xs text-slate-200">{ap?.name}</p>
                      </div>
                      {min && (
                        <div className="text-right">
                          <span className="text-sm font-bold tabular-nums text-[#F5B301]">
                            {formatMoney(min.price, min.currency)}
                          </span>
                          {min.currency === 'USD' && (
                            <span className="block text-[11px] text-slate-200 tabular-nums">
                              ≈ {formatMoney(usdToKes(min.price, db.fxRate.rate), 'KES')}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="p-5">
                    <h3 className="text-base font-semibold">{dest.headline}</h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-[var(--muted)]">{dest.blurb}</p>
                    <p className="mt-3 text-xs font-medium text-[#1E9BFF]">
                      {dest.highlights.join(' · ')}
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
