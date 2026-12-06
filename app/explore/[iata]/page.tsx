'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, CloudSun, Plane, ShieldAlert, Wind } from 'lucide-react';
import { AppShell } from '@/components/shared/AppShell';
import { formatMoney, usdToKes } from '@/lib/money';
import { lookupVisaRule } from '@/lib/visa';
import type { Airport, Destination } from '@/lib/types';

export default function DestinationDetailPage() {
  const params = useParams<{ iata: string }>();
  const iata = (params.iata || 'MBA').toUpperCase();

  const [airport, setAirport] = useState<Airport | null>(null);
  const [dest, setDest] = useState<Destination | null>(null);
  const [minFare, setMinFare] = useState<{ price: number; currency: 'KES' | 'USD' } | null>(null);
  const [fxRate, setFxRate] = useState(129);
  const [weather, setWeather] = useState<{ tempC: number; condition: string; windKmh: number } | null>(
    null
  );

  useEffect(() => {
    fetch('/api/catalog')
      .then((r) => r.json())
      .then((json) => {
        if (json.success && json.data) {
          const ap = json.data.airports.find((a: Airport) => a.iata === iata) ?? null;
          const d = json.data.destinations.find((x: Destination) => x.iata === iata) ?? null;
          setAirport(ap);
          setDest(d);
          setMinFare(json.data.minFareByDest?.[iata] ?? null);
          setFxRate(json.data.fxRate?.rate ?? 129);
        }
      });

    fetch(`/api/weather/${iata}`)
      .then((r) => r.json())
      .then((json) => {
        if (json.success) setWeather(json.data);
      })
      .catch(() => undefined);
  }, [iata]);

  const [tomorrow] = useState(() =>
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Africa/Nairobi',
    }).format(new Date(Date.now() + 2 * 86_400_000))
  );

  const visa = airport ? lookupVisaRule('KE', airport.countryCode) : null;
  const originIata = iata === 'NYK' ? 'WIL' : iata === 'UKA' || iata === 'LAU' ? 'WIL' : 'NBO';
  const scope = airport?.scope || 'domestic';

  return (
    <AppShell>
      <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6">
        <Link
          href="/explore"
          className="inline-flex min-h-[44px] items-center gap-2 text-xs font-semibold text-[var(--muted)] hover:text-[var(--text)]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>All destinations</span>
        </Link>

        <div className="mt-3 overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--card)]">
          <div className="relative h-64 bg-[#0B1F3A] sm:h-80">
            {dest?.imageUrl ? (
              <img
                src={dest.imageUrl}
                alt={airport?.city || iata}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#12315C] to-[#0B1F3A]">
                <span className="font-mono-code text-5xl font-bold text-white/30">{iata}</span>
              </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
            <div className="absolute bottom-5 left-6 right-6 flex flex-wrap items-end justify-between gap-4 text-white">
              <div>
                <p className="font-mono-code text-xs text-[#F5B301]">
                  {iata} · {airport?.name}
                </p>
                <h1 className="font-display mt-1 text-3xl font-bold">
                  {airport?.city || iata}
                </h1>
              </div>
              {minFare && (
                <div className="text-right">
                  <span className="text-xs text-slate-200">Flights from</span>
                  <p className="text-2xl font-bold tabular-nums text-[#F5B301]">
                    {formatMoney(minFare.price, minFare.currency)}
                  </p>
                  {minFare.currency === 'USD' && (
                    <p className="text-xs text-slate-200 tabular-nums">
                      ≈ {formatMoney(usdToKes(minFare.price, fxRate), 'KES')}
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="space-y-6 p-6">
            <div>
              <h2 className="text-lg font-bold">{dest?.headline || `Fly to ${airport?.city || iata}`}</h2>
              <p className="mt-2 text-sm leading-relaxed text-[var(--muted)]">
                {dest?.blurb || `Scheduled domestic and regional connections into ${airport?.name || iata}.`}
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-[var(--border)] p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#1E9BFF]">
                  <CloudSun className="h-4 w-4" />
                  <span>Current Weather</span>
                </div>
                {weather ? (
                  <div className="mt-2 flex items-baseline justify-between">
                    <span className="text-2xl font-bold tabular-nums">{weather.tempC}°C</span>
                    <span className="text-xs text-[var(--muted)]">
                      {weather.condition} · <Wind className="inline h-3.5 w-3.5" /> {weather.windKmh} km/h
                    </span>
                  </div>
                ) : (
                  <p className="mt-2 text-xs text-[var(--muted)]">Loading Open-Meteo weather...</p>
                )}
              </div>

              {visa && (
                <div className="rounded-xl border border-[var(--border)] p-4">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#F5B301]">
                    <ShieldAlert className="h-4 w-4" />
                    <span>Entry & Visa Guidance (Kenyan Citizens)</span>
                  </div>
                  <p className="mt-2 text-sm font-semibold">{visa.requirement}</p>
                  <p className="mt-1 text-xs text-[var(--muted)]">{visa.note}</p>
                </div>
              )}
            </div>

            {dest?.highlights && (
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">
                  Top Highlights
                </h3>
                <p className="mt-2 text-sm font-medium">{dest.highlights.join(' · ')}</p>
              </div>
            )}

            <Link
              href={`/search?origin=${originIata}&dest=${iata}&date=${tomorrow}&cabin=economy&adults=1&scope=${scope}`}
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#0B1F3A] px-6 text-sm font-semibold text-white transition hover:bg-[#12315C] dark:bg-[#1E9BFF] dark:text-slate-950"
            >
              <Plane className="h-4 w-4" />
              <span>Search flights to {airport?.city || iata}</span>
            </Link>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
